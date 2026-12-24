"""Deterministic sample-based mastering. Run from any working directory.

python3 tools/mastering.py          Rebuild the five masters and measured report.
python3 tools/mastering.py --check  Rebuild privately, verify and compare, never write outputs.

The input directory is immutable. No asset is ever used as its own source.
FFmpeg (libmp3lame, ffprobe), NumPy and SciPy are required for this audio pass.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from fractions import Fraction
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
import scipy
from scipy import fft, ndimage, signal

HOME = Path(__file__).resolve().parent.parent
SOURCE = HOME.parent / "research/redesign/real-assets"
RATE = 44100
RATCHET = "sfx/screw_ratchet_out.mp3"
BOX = "sfx/screw_box_complete.mp3"
HEART = "sfx/rescue_heartbeat.mp3"
CHIME = "sfx/combo_chime_c5.mp3"
MUSIC = "bgm/bgm_action_rush.mp3"
QUALITY = {RATCHET: "3", BOX: "3", HEART: "4", CHIME: "4", MUSIC: "5.5"}
MASTERED = frozenset(QUALITY)
MAIN = {HEART, CHIME, MUSIC}
REPORT = "qa/masters-2.2.json"
FLOOR = 1e-12
OVERSAMPLE = 8
INTERPOLATOR = signal.firwin(513, 1 / OVERSAMPLE, window=("kaiser", 9))


def require(condition, description):
    if not condition:
        raise ValueError(description)


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def command(args, pcm=None):
    return subprocess.run(args, input=pcm, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)


def media(args, pcm=None):
    return command(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *args], pcm)


def decode(path):
    meta = command(["ffprobe", "-v", "error", "-select_streams", "a:0",
                    "-show_entries", "stream=channels,sample_rate,codec_name", "-of", "json", path])
    info = json.loads(meta.stdout)["streams"][0]
    require(info["codec_name"] == "mp3" and int(info["sample_rate"]) == RATE and info["channels"] == 1,
            f"Expected mono 44.1 kHz MP3: {path}")
    data = media(["-i", path, "-f", "f32le", "pipe:1"]).stdout
    pcm = np.frombuffer(data, dtype="<f4").astype(np.float64)
    require(np.isfinite(pcm).all() and pcm.size > 441 and np.max(abs(pcm)) > 0.001,
            f"Empty or invalid recording: {path}")
    return pcm


def encode(x, target, quality, independent=False):
    # A seekable output is necessary for the gapless delay/padding fields.
    media(["-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
           "-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", quality,
           "-reservoir", "0" if independent else "1", "-write_xing", "1",
           "-id3v2_version", "0", target], x.astype("<f4").tobytes())


def db(value):
    return 20 * math.log10(max(float(value), FLOOR))


def rms(x):
    return float(np.mean(x * x) ** 0.5)


def level(layer, reference, amount):
    return layer * (rms(reference) * amount / max(rms(layer), FLOOR))


def true_peak(x, loop=False):
    # Evaluate interpolated peaks on the *decoded* waveform, with the actual
    # end-to-start neighbourhood for the looping track, not zero padding.
    y = signal.resample_poly(x, OVERSAMPLE, 1, window=INTERPOLATOR,
                             padtype="wrap" if loop else "constant")
    return float(np.max(np.abs(y)))


def band(x, low, high):
    sos = signal.butter(3, (low, high), btype="bandpass", fs=RATE, output="sos")
    return signal.sosfiltfilt(sos, x)


def tune_screw(x):
    # Zero-phase 3.6 dB high shelf. The small margin covers codec variation.
    kernel = signal.firwin2(451, [0, 5500, 5940, RATE / 2],
                            [1, 1, 10 ** (-3.6 / 20), 10 ** (-3.6 / 20)], fs=RATE)
    return signal.fftconvolve(x, kernel, mode="same"), {
        "shelf_db": -3.6, "transition_hz": [5500, 5940], "phase": "symmetric FIR, 451 taps",
    }


def low_layer(x):
    return signal.fftconvolve(x, signal.firwin(733, 465, fs=RATE), mode="same")


def tune_chime(x):
    lower = low_layer(x)
    glass = x - lower
    ratio = Fraction(2 ** (-1 / 12)).limit_denominator(1200)
    anchor = int(np.flatnonzero(np.abs(x) > 0.1 * np.max(np.abs(x)))[0])
    correction = round(anchor * (1 - float(ratio)))
    pitched = signal.resample_poly(lower, ratio.numerator, ratio.denominator, window=("kaiser", 8))
    pitched = np.pad(pitched, (correction, len(x) - correction - len(pitched)))
    return glass + pitched, {
        "low_filter_hz": 465, "attack_anchor_sample": anchor,
        "low_resample": [ratio.numerator, ratio.denominator],
        "applied_low_semitones": -12 * math.log2(float(ratio)), "upper_semitones": 0,
        "note": "Recorded low partial retains the source's small tuning offset from equal temperament.",
    }


def spectrum(x):
    # Zero padding gives a finer search grid, not finer physical resolution.
    n = max(262144, fft.next_fast_len(len(x), real=True))
    f = fft.rfftfreq(n, 1 / RATE)
    power = np.abs(fft.rfft(x, n)) ** 2 * (2 / (n * len(x)))
    power[0] *= 0.5
    if n % 2 == 0:
        power[-1] *= 0.5
    return f, power


def dominant(spec, low, high):
    f, power = spec
    i, j = np.searchsorted(f, [low, high])
    k = i + int(np.argmax(power[i:j]))
    a, b, c = np.log(power[k - 1:k + 2] + 1e-30)
    den = a - 2 * b + c
    offset = np.clip(0.5 * (a - c) / den, -0.5, 0.5) if den else 0
    return float((k + offset) * f[1])


def attacks(x):
    hits = []
    length = len(x) // 3
    for start in (0, length):
        pulse = x[start:start + length]
        at = np.flatnonzero(np.abs(pulse) > 0.12 * np.max(np.abs(pulse)))
        require(at.size > 0, "Missing heartbeat")
        hits.append(int(at[0] + start))
    return hits


def tune_heartbeat(x):
    # Complex frequency translation of the recorded heartbeat. Each new
    # band retains its original envelope, timing and local pitch variation.
    # The carrier is never mixed into the output. Silence stays silent.
    driver = band(x, 54, 78)
    base = dominant(spectrum(driver), 55, 78)
    analytic = signal.hilbert(driver)
    t = np.arange(len(x)) * (2 * math.pi / RATE)
    y = x.copy()
    targets = [(130, 0.54, 4), (195, 0.46, 5), (260, 0.325, 5)]
    for hz, relative, phase in targets:
        partial = np.real(analytic * np.exp(1j * ((hz - base) * t + phase * math.pi / 4)))
        y += level(partial, x, relative)
    y += level(band(x, 330, 1050), x, 0.168)
    # Fold real attack material from 303-905 Hz up fivefold. This recovers
    # a phone-audible click without adding a synthetic click or white noise.
    upper = band(x, 303, 905)
    grains = np.zeros_like(x)
    hits = attacks(x)
    for at in hits:
        grain = signal.resample_poly(upper[at - 185:at + 5292], 1, 5, window=("kaiser", 9))
        grain *= signal.windows.tukey(len(grain), alpha=0.145)
        grains[at:at + len(grain)] += grain
    y += level(grains, x, 0.23)
    return np.tanh(y * 1.1), {
        "recorded_driver_hz": base, "driver_band_hz": [54, 78],
        "partials_hz_rms_ratio_phase_pi_over_4": targets,
        "attack_source_hz": [303, 905], "attack_speed": 5,
        "attack_samples": hits, "attack_rms_ratio": 0.23, "body_rms_ratio": 0.168,
        "soft_saturation_drive": 1.1,
    }


def repair_wrap(x):
    # Match real zero crossings with the same direction. A cubic time map
    # eases their offset to zero at the two edges. The odd extensions have
    # continuous slope at the crossing. A complementary raised-cosine blend
    # modifies exactly 10 ms each side, preserving the sample/beat count.
    half = RATE // 100
    tail, head = x[-half:], x[:half]
    original = db(rms(np.r_[tail, head]))
    q = (np.arange(half) + 0.5) / half
    ease = q ** 2 * (3 - 2 * q)
    weight = np.sin(np.linspace(0, math.pi / 2, 2 * half)) ** 2
    grid = np.arange(half)
    choices = []
    a = np.flatnonzero(np.diff(np.signbit(tail)))
    b = np.flatnonzero(np.diff(np.signbit(head)))
    for i in a[a > half * 0.60]:
        for j in b[b < half * 0.40]:
            da, dbs = tail[i + 1] - tail[i], head[j + 1] - head[j]
            if da * dbs <= 0:
                continue
            end = i - tail[i] / da
            start = j - head[j] / dbs
            left = ndimage.map_coordinates(tail, [grid + ease * (end - half + 0.5)], order=3, mode="nearest")
            right = ndimage.map_coordinates(head, [grid + ease[::-1] * (start + 0.5)], order=3, mode="nearest")
            blend = np.r_[left, -left[::-1]] * (1 - weight) + np.r_[-right[::-1], right] * weight
            score = abs(original - db(rms(blend))) + 0.003 * (half - end + start) + abs(da - dbs)
            choices.append((score, blend, (float(end - half), float(start))))
    require(choices, "No matching zero crossings at loop boundary")
    _, cross, pair = min(choices, key=lambda item: item[0])
    # Ease just the central 1.29 ms each side to absorb codec pre-echo.
    ramp = np.sin(np.linspace(0, math.pi / 2, 57)) ** 2
    cross[half - 57:half] *= ramp[::-1]
    cross[half:half + 57] *= ramp
    y = x.copy()
    y[-half:], y[:half] = cross[:half], cross[half:]
    return y, {"blend_samples": 2 * half, "blend_ms": 20, "crossing_offsets_samples": pair,
               "slope_ease_samples_each_side": 57}


def frames(data):
    """Split untagged 44.1 kHz mono MPEG-1 Layer III into complete frames."""
    scales = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0)
    pos = 0
    packets = []
    while pos < len(data):
        header = data[pos:pos + 4]
        require(len(header) == 4 and header[:2] == b'\xff\xfb' and not header[2] & 12
                and header[3] >> 6 == 3, f"Unexpected MP3 frame at {pos}")
        bitrate = scales[header[2] >> 4]
        require(bitrate > 0, "Free format or invalid MP3 rate")
        size = 144000 * bitrate // RATE + ((header[2] >> 1) & 1)
        packets.append(data[pos:pos + size])
        require(len(packets[-1]) == size, "Short MP3 packet")
        pos += size
    require(packets[0][21:25] in (b'Xing', b'Info') and packets[0][28] & 3 == 3,
            "Missing gapless Xing frame/byte counts")
    return packets


def remaster_loop(src, x, dest, quality):
    y, params = repair_wrap(x)
    encoded = dest.with_name("independent.mp3")
    joint = dest.with_name("join.mp3")
    encode(y, encoded, quality, independent=True)
    old, new = frames(src.read_bytes()), frames(encoded.read_bytes())
    require(len(old) == len(new), "MP3 packet count changed")
    # A copied packet can depend on earlier main data. Resume copying at
    # the first zero-reservoir boundary. The outgoing patch is independent.
    def independent(p):
        return p[4] == 0 and p[5] < 128
    i = next(k for k in range(3, len(old) - 5) if independent(old[k]))
    j = len(old) - 5
    require(independent(new[j]), "Tail is not independently decodable")
    chunk = bytearray(b"".join(old[:1] + new[1:i] + old[i:j] + new[j:]))
    chunk[33:37] = len(chunk).to_bytes(4, "big")
    joint.write_bytes(chunk)
    # Rebuild the seek table and header CRC with the real packet sizes.
    media(["-i", joint, "-map_metadata", "-1", "-c:a", "copy", "-write_xing", "1",
           "-id3v2_version", "0", dest])
    packed = frames(dest.read_bytes())
    require(packed[i:j] == old[i:j] and len(old) == len(packed), "Unchanged MP3 body did not survive muxing")
    params.update(copied_audio_packets=j - i, total_audio_packets=len(old) - 1,
                  copied_packet_indices_excluding_xing=[i - 1, j - 2],
                  body_sha256=sha(b"".join(old[i:j])))
    return params


def ffmpeg_meter(path, sample_count):
    msg = command(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", path, "-af",
                   "ebur128=peak=true:framelog=verbose", "-f", "null", "-"]).stderr.decode()
    def field(pattern):
        return float(re.findall(pattern, msg)[-1])
    return {
        "ffmpeg_true_peak_dbtp": field(r"Peak:\s+([-+.\d]+) dBFS"),
        "integrated_lufs": field(r"\bI:\s+([-+.\d]+) LUFS") if sample_count >= RATE * .4 else None,
    }


def measure(name, path, x):
    spec = spectrum(x)
    f, power = spec
    def energy(lo, hi):
        a, b = np.searchsorted(f, [lo, hi])
        return float(np.sum(power[a:b]))
    def band_level(lo, hi):
        return db(math.sqrt(energy(lo, hi)))
    def percent(a, b):
        return 100 * energy(a, b) / total
    total = float(np.sum(power))
    dynamics = np.sqrt(np.mean(x[:x.size // 441 * 441].reshape(-1, 441) ** 2, axis=1))
    active = dynamics[dynamics > np.max(dynamics) * 10 ** (-45 / 20)]
    low, high = np.percentile(active, (10, 95))
    peak = db(true_peak(x, name == MUSIC))
    summary = {
        "sha256": sha(path.read_bytes()), "bytes": path.stat().st_size, "samples": x.size,
        "seconds": x.size / RATE, "sample_peak_dbfs": db(np.max(np.abs(x))),
        "samples_at_or_over_full_scale": int(np.sum(np.abs(x) >= 1)),
        "true_peak_dbtp": peak, "rms_dbfs": db(rms(x)), "crest_db": peak - db(rms(x)),
        "active_10ms_range_p95_p10_db": db(high) - db(low),
        "fft_bin_hz": float(f[1]),
        "energy_pct": {f"{a}_{b}": percent(a, b) for a, b in
                       [(0, 110), (110, 300), (300, 1500), (1500, 4500), (4500, 6000), (6000, 22051)]},
        "hf_dbfs": band_level(6000, 22051),
        "hf_to_lower_db": band_level(6000, 22051) - band_level(0, 6000),
        **ffmpeg_meter(path, x.size),
    }
    if name == CHIME:
        lower = dominant(spec, 220, 300)
        summary.update(low_peak_hz=lower, nearest_note="B3" if lower < 254.18 else "C4",
                       low_midi=69 + 12 * math.log2(lower / 440),
                       glass_peaks_hz=[dominant(spec, 2035, 2073), dominant(spec, 2074, 2125)])
    if name == HEART:
        phone = band(x, 300, 6000)
        click = band(x, 1500, 4500)
        def sweep(cutoff):
            filtered = signal.sosfilt(signal.butter(2, cutoff, btype="lowpass", fs=RATE, output="sos"), x)
            return {"phone_dbfs": db(rms(band(filtered, 300, 6000))),
                    "transient_band_dbfs": db(rms(band(filtered, 1500, 4500)))}
        summary.update(harmonics={str(h): {"peak_hz": dominant(spec, h - 5, h + 5),
                                           "within_5hz_dbfs": band_level(h - 5, h + 5)}
                                  for h in (130, 195, 260)},
                       above_300_pct=percent(300, 22051), phone_band_dbfs=db(rms(phone)),
                       transient_band_dbfs=db(rms(click)),
                       attack_25ms_dbfs=[db(rms(click[i:i + 1102])) for i in attacks(x)],
                       lowpass_probe={str(cutoff): sweep(cutoff) for cutoff in (450, 5000)})
    if name == MUSIC:
        seam = np.r_[x[-441:], x[:441]]
        summary.update(first_last_samples=[x[0], x[-1]], seam_step=abs(x[0] - x[-1]),
                       seam_step_dbfs=db(abs(x[0] - x[-1])), seam_20ms_rms_dbfs=db(rms(seam)),
                       seam_20ms_max_step=float(np.max(np.abs(np.diff(seam)))),
                       seam_step_p99=float(np.percentile(np.abs(np.diff(seam)), 99)))
    return summary


def evaluate(name, x, y, source, output, params):
    before, after = measure(name, source, x), measure(name, output, y)
    changes = {key: after[key] - before[key] for key in
               ("bytes", "true_peak_dbtp", "rms_dbfs", "hf_dbfs", "hf_to_lower_db")}
    checks = {
        "sample_count_unchanged": before["samples"] == after["samples"],
        "decoded_true_peak": max(after["true_peak_dbtp"], after["ffmpeg_true_peak_dbtp"]) <= -1.5,
        "zero_clipped_samples": after["samples_at_or_over_full_scale"] == 0,
        "retains_transients": after["crest_db"] >= 8 and abs(changes["rms_dbfs"]) <= 4,
    }
    if name in (BOX, RATCHET):
        checks.update(shelf_relative=changes["hf_to_lower_db"] <= -3,
                      shelf_absolute=changes["hf_dbfs"] <= -3,
                      screw_headroom=after["true_peak_dbtp"] <= -1.85)
    if name == HEART:
        gains = {}
        for h, reading in after["harmonics"].items():
            gains[h] = reading["within_5hz_dbfs"] - before["harmonics"][h]["within_5hz_dbfs"]
            checks[f"harmonic_{h}"] = abs(reading["peak_hz"] - int(h)) <= 2 and gains[h] >= 2
        opened, closed = after["lowpass_probe"]["5000"], after["lowpass_probe"]["450"]
        changes.update(harmonic_db=gains,
                       phone_db=after["phone_band_dbfs"] - before["phone_band_dbfs"],
                       opening_transient_db=opened["transient_band_dbfs"] - closed["transient_band_dbfs"])
        checks.update(both_beat_attacks=min(after["attack_25ms_dbfs"]) > -40,
                      clear_mobile_band=after["above_300_pct"] > 4 and changes["phone_db"] > 6,
                      sweep_opens_click=changes["opening_transient_db"] > 16)
    if name == CHIME:
        a, b = x - low_layer(x), y - low_layer(y)
        changes.update(measured_low_semitones=after["low_midi"] - before["low_midi"],
                       c4_error_cents=100 * (after["low_midi"] - 60),
                       upper_correlation=float(np.corrcoef(a, b)[0, 1]))
        checks.update(low_only_shift=abs(changes["measured_low_semitones"] - 1) < .04,
                      nearest_c4=after["nearest_note"] == "C4" and abs(changes["c4_error_cents"]) < 30,
                      glass_unshifted=max(abs(a - b) for a, b in
                                          zip(before["glass_peaks_hz"], after["glass_peaks_hz"])) < 1.5
                      and changes["upper_correlation"] > .975)
    if name == MUSIC:
        i, j = params["copied_packet_indices_excluding_xing"]
        # Exclude two complete frames on each side for filterbank overlap.
        begin, end = (i + 2) * 1152, (j - 2) * 1152
        delta = x - y
        changes.update(seam_reduction_db=before["seam_step_dbfs"] - after["seam_step_dbfs"],
                       seam_rms_db=after["seam_20ms_rms_dbfs"] - before["seam_20ms_rms_dbfs"],
                       interior_max_error=float(np.max(np.abs(delta[begin:end]))),
                       splice_rms_errors_dbfs=[db(rms(delta[(k - 2) * 1152:(k + 2) * 1152])) for k in (i, j)],
                       copied_packet_pct=100 * params["copied_audio_packets"] / params["total_audio_packets"])
        checks.update(decoded_wrap_step=after["seam_step"] < .005 and changes["seam_reduction_db"] >= 32,
                      zero_crossing=max(abs(y[0]), abs(y[-1])) < .004 and y[0] * y[-1] <= 0,
                      no_silent_notch=abs(changes["seam_rms_db"]) < 3,
                      splice_integrity=max(changes["splice_rms_errors_dbfs"]) < -30,
                      central_audio_preserved=changes["copied_packet_pct"] > 95 and changes["interior_max_error"] < 1e-7,
                      music_loudness_preserved=abs(after["integrated_lufs"] - before["integrated_lufs"]) <= .2)
    return {"asset": "assets/" + name, "source": "research/redesign/real-assets/" + name,
            "preset": {"encoder": "libmp3lame", "vbr_quality": QUALITY[name], **params},
            "before": before, "after": after, "changes": changes, "checks": checks}


def rounded(value):
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [rounded(v) for v in value]
    if isinstance(value, (float, np.floating)):
        return round(float(value), 9)
    if isinstance(value, np.generic):
        return value.item()
    return value


def produce(work):
    rows = {}
    for name, quality in QUALITY.items():
        source = SOURCE / name
        out = work / Path(name).name
        x = decode(source)
        if name == MUSIC:
            params = remaster_loop(source, x, out, quality)
        else:
            process = {CHIME: tune_chime, HEART: tune_heartbeat}.get(name, tune_screw)
            signal_in, params = process(x)
            target = -2.52
            gain = min(0.0, target - db(true_peak(signal_in)))
            encode(signal_in * (10 ** (gain / 20)), out, quality)
            params.update(trim_db=gain, pre_encode_ceiling_dbtp=target)
        y = decode(out)
        rows[Path(name).stem] = evaluate(name, x, y, source, out, params)
    main_delta = sum(rows[Path(key).stem]["changes"]["bytes"] for key in MAIN)
    total_delta = sum(row["changes"]["bytes"] for row in rows.values())
    passed = main_delta <= 3000 and all(all(row["checks"].values()) for row in rows.values())
    return rounded({
        "pass": passed, "main_delta_bytes": main_delta, "all_delta_bytes": total_delta,
        "main_limit_bytes": 3000, "main": sorted(MAIN),
        "tools": {"ffmpeg": command(["ffmpeg", "-version"]).stdout.decode().splitlines()[0],
                  "numpy": np.__version__, "scipy": scipy.__version__},
        "measurement": {
            "samples": "FFmpeg gapless MP3 decode to mono 44100 Hz float32; analysis in float64.",
            "true_peak": "8x polyphase interpolation, 513-tap Kaiser beta=9; wrap padding on BGM. FFmpeg EBU R128 cross-check.",
            "loudness": "EBU R128 integrated LUFS only when at least one 400 ms block fits.",
            "dynamics": "Crest = true peak - RMS; p95 - p10 of 10ms RMS frames within 45 dB of the strongest.",
            "spectrum": "One-sided Parseval FFT, rectangular window on entire decoded samples, zero-padded. Peak via log-parabola.",
            "hf_to_lower_db": "10 log10 of 6 kHz-to-Nyquist power divided by power below 6 kHz.",
            "heartbeat": "Two real beats. 3rd-order zero-phase Butterworth band meters. 2nd-order low-pass endpoint probes, no runtime gain.",
            "loop": "20 ms total matched crossings, 10 ms on each side. Packet indices are zero-based and inclusive, excluding Xing.",
            "delta": "After minus before. Changes are measured on files, before any live gain, duck or limiting.",
        },
        "files": rows,
    })


def run(check=False, root=HOME):
    """Prepare and validate all files before publishing any of the five."""
    with TemporaryDirectory(prefix="ju-masters-") as td:
        work = Path(td)
        report = produce(work)
        for name, row in report["files"].items():
            failed = [k for k, v in row["checks"].items() if not v]
            print(f"{name}: {row['before']['true_peak_dbtp']:.3f} -> {row['after']['true_peak_dbtp']:.3f} dBTP",
                  f"{row['changes']['bytes']:+} B", failed or "OK")
        print(f"Main delta {report['main_delta_bytes']:+} B, five assets {report['all_delta_bytes']:+} B")
        require(report["pass"], "Mastering QC failed. No outputs written.")
        artifacts = {root / "assets" / name: (work / Path(name).name).read_bytes() for name in QUALITY}
        artifacts[root / REPORT] = (json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()
        for path, data in artifacts.items():
            if check:
                require(path.is_file() and path.read_bytes() == data, f"Stale master or audit: {path}")
            elif not path.exists() or path.read_bytes() != data:
                path.parent.mkdir(exist_ok=True, parents=True)
                path.write_bytes(data)
        print("Verified" if check else "Generated", REPORT)
        return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="recompute and verify without modifying assets or report")
    run(check=parser.parse_args().check)
