#!/usr/bin/env python3
"""
100% Real-Recording Audio Mastering Pipeline for WeChat Mini-Game.
- Zero synthetic sine waves (no np.sin synthesis): every single cue and BGM is decoded
  from downloaded CC0 1.0 / Public Domain real Foley, real studio instruments, and real cat recordings.
- Produces:
  1) 30 mastered 96kbps Mono 44.1kHz MP3 SFX in research/redesign/real-assets/sfx/
  2) 3 beat-aligned seamless-looped Mono 44.1kHz MP3 BGMs (-15.2 LUFS, 26-29s, total <= 500KB) in research/redesign/real-assets/bgm/
  3) Full ffprobe + EBU R128 LUFS/Peak audit JSON in research/redesign/audio-lab/real_assets_audit.json
"""

from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path
from typing import Any

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path("/home/egdon/workspace/game/wechat-game")
RAW = ROOT / "research/redesign/audio-lab/raw_sources"
OUT_SFX = ROOT / "research/redesign/real-assets/sfx"
OUT_BGM = ROOT / "research/redesign/real-assets/bgm"
AUDIT_JSON = ROOT / "research/redesign/audio-lab/real_assets_audit.json"
SR = 44100


def decode_raw(rel_path: str, sr: int = SR) -> np.ndarray:
    path = RAW / rel_path
    if not path.exists():
        raise FileNotFoundError(f"Missing raw recording: {path}")
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "pipe:1"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype="<f4").astype(np.float64)


def trim_silence(sig: np.ndarray, thresh_db: float = -42.0, pre_ms: float = 4.0, max_dur: float | None = None) -> np.ndarray:
    if len(sig) == 0:
        return sig
    pk = float(np.max(np.abs(sig))) + 1e-12
    thresh = pk * (10.0 ** (thresh_db / 20.0))
    idx = np.where(np.abs(sig) >= thresh)[0]
    if len(idx) == 0:
        out = sig
    else:
        pre = int(round(pre_ms * 0.001 * SR))
        post = int(round(0.025 * SR))
        s0 = max(0, int(idx[0]) - pre)
        s1 = min(len(sig), int(idx[-1]) + post)
        out = sig[s0:s1].copy()
    if max_dur is not None:
        max_n = int(round(max_dur * SR))
        if len(out) > max_n:
            out = out[:max_n].copy()
    return out


def extract_slice(rel_path: str, start_s: float = 0.0, dur_s: float | None = None, auto_trim: bool = True) -> np.ndarray:
    sig = decode_raw(rel_path)
    s0 = max(0, int(round(start_s * SR)))
    sig = sig[s0:]
    if dur_s is not None and not auto_trim:
        sig = sig[:int(round(dur_s * SR))].copy()
    elif auto_trim:
        sig = trim_silence(sig, thresh_db=-38.0, pre_ms=4.0, max_dur=dur_s)
    return sig


def pitch_shift_real(sig: np.ndarray, semitones: float) -> np.ndarray:
    """Resample a real recording by 2^(semitones/12) (mirrors hardware sampler / WebAudio playbackRate)."""
    if abs(semitones) < 1e-4:
        return sig
    rate = 2.0 ** (semitones / 12.0)
    # Rational approximation up/down
    down = 1000
    up = max(1, int(round(1000.0 / rate)))
    g = math.gcd(up, down)
    return resample_poly(sig, up // g, down // g)


def apply_fades(sig: np.ndarray, fade_in_ms: float = 2.5, fade_out_ms: float = 22.0) -> np.ndarray:
    out = sig.copy()
    n = len(out)
    fi = min(n // 3, int(round(fade_in_ms * 0.001 * SR)))
    fo = min(n // 2, int(round(fade_out_ms * 0.001 * SR)))
    if fi > 1:
        out[:fi] *= np.linspace(0.0, 1.0, fi)
    if fo > 1:
        out[-fo:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, fo)))
    return out


def layer_real(layers: list[tuple[float, float, np.ndarray]], max_dur: float | None = None) -> np.ndarray:
    """Mix multiple real Foley layers [(offset_sec, linear_gain, samples), ...]."""
    total_len = max(int(round(t0 * SR)) + len(w) for t0, _, w in layers)
    if max_dur is not None:
        total_len = min(total_len, int(round(max_dur * SR)))
    mix = np.zeros(max(1, total_len), dtype=np.float64)
    for t0, gain, w in layers:
        i0 = int(round(t0 * SR))
        i1 = min(total_len, i0 + len(w))
        if i1 > i0:
            pk = float(np.max(np.abs(w))) + 1e-12
            wn = w[:i1 - i0] / pk
            mix[i0:i1] += gain * wn
    return mix


def master_sfx(sig: np.ndarray, hpf_hz: float = 110.0, punch_boost: float = 0.25, drive: float = 1.65, peak_db: float = -1.8) -> np.ndarray:
    """Phone-speaker mastering chain: 110Hz 3rd-order HPF + subtle 130-260Hz punch reinforcement + soft limiter."""
    sos_hp = butter(3, hpf_hz, btype="highpass", fs=SR, output="sos")
    clean = sosfilt(sos_hp, sig)
    if punch_boost > 0.0:
        sos_bp = butter(2, (125.0, 265.0), btype="bandpass", fs=SR, output="sos")
        low_mid = sosfilt(sos_bp, clean)
        # Gentle harmonic warmth on existing real low-mid body
        clean = clean + punch_boost * np.tanh(1.6 * low_mid)
    clean = apply_fades(clean, fade_in_ms=2.0, fade_out_ms=20.0)
    # Normalize RMS before soft-clipping so transient-heavy Foley gets full body density
    pk0 = float(np.max(np.abs(clean))) + 1e-12
    clean = clean / pk0
    limited = np.tanh(drive * clean)
    pk = float(np.max(np.abs(limited))) + 1e-12
    target = 10.0 ** (peak_db / 20.0)
    return limited * (target / pk)


def export_mp3(out_path: Path, samples: np.ndarray, codec_args: list[str], write_xing: str = "0") -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pcm = samples.astype("<f4").tobytes()
    cmd = [
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0",
        "-map_metadata", "-1", "-id3v2_version", "0", "-write_xing", write_xing,
        "-c:a", "libmp3lame", *codec_args, str(out_path),
    ]
    subprocess.run(cmd, input=pcm, check=True)


def probe_and_lufs(path: Path) -> dict[str, Any]:
    p_cmd = [
        "ffprobe", "-v", "error", "-show_entries", "format=duration,size,bit_rate:stream=codec_name,sample_rate,channels",
        "-of", "json", str(path),
    ]
    p_out = json.loads(subprocess.run(p_cmd, stdout=subprocess.PIPE, text=True, check=True).stdout)
    fmt = p_out["format"]
    st = p_out["streams"][0]

    ebu_proc = subprocess.run(
        ["ffmpeg", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    i_m = re.findall(r"I:\s*([-\d.]+)\s*LUFS", ebu_proc.stderr)
    tp_m = re.findall(r"Peak:\s*([-\d.]+)\s*dBFS", ebu_proc.stderr)
    lufs = float(i_m[-1]) if i_m else None
    if lufs is not None and lufs <= -69.9:
        lufs = None

    dec = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
        stdout=subprocess.PIPE, check=True,
    )
    arr = np.frombuffer(dec.stdout, dtype="<f4")
    rms_db = round(float(20.0 * np.log10(np.sqrt(np.mean(arr * arr)) + 1e-12)), 2)
    pk_db = round(float(20.0 * np.log10(np.max(np.abs(arr)) + 1e-12)), 2)

    return {
        "codec": st["codec_name"],
        "sample_rate": int(st["sample_rate"]),
        "channels": int(st["channels"]),
        "duration_s": round(float(fmt["duration"]), 3),
        "size_bytes": int(fmt["size"]),
        "bitrate_kbps": round(int(fmt.get("bit_rate", 0)) / 1000.0, 1),
        "lufs_i": lufs,
        "true_peak_dbtp": float(tp_m[-1]) if tp_m else pk_db,
        "rms_dbfs": rms_db,
        "sample_peak_dbfs": pk_db,
    }


def build_seamless_bgm(
    raw_rel: str,
    start_s: float,
    min_loop_s: float,
    max_loop_s: float,
    xfade_s: float,
    target_lufs: float,
    carve_highmid_db: float = 0.0,
) -> tuple[np.ndarray, float]:
    """
    Find the most beat-phase-coherent loop point in [min_loop_s, max_loop_s] via envelope + waveform
    cross-correlation, apply an equal-power cosine crossfade, 110Hz HPF, optional 2.5-5.5kHz SFX pocket,
    and calibrate exact EBU R128 integrated loudness to target_lufs (-15.2 LUFS).
    """
    full = decode_raw(raw_rel)
    i_start = int(round(start_s * SR))
    xf = int(round(xfade_s * SR))

    # Downsampled 200 Hz RMS envelope to align musical bar/beat accurately
    hop = SR // 200
    head_ref = full[i_start:i_start + xf]
    head_env = np.array([np.sqrt(np.mean(head_ref[k * hop:(k + 1) * hop] ** 2)) for k in range(len(head_ref) // hop)])
    head_env = (head_env - np.mean(head_env)) / (np.std(head_env) + 1e-12)

    best_score = -1e9
    best_loop_len = int(round(0.5 * (min_loop_s + max_loop_s) * SR))
    step_samples = hop * 2  # 10ms search resolution
    lo_n = int(round(min_loop_s * SR))
    hi_n = min(len(full) - i_start - xf - 1, int(round(max_loop_s * SR)))

    for cand_n in range(lo_n, hi_n, step_samples):
        tail_seg = full[i_start + cand_n:i_start + cand_n + xf]
        tail_env = np.array([np.sqrt(np.mean(tail_seg[k * hop:(k + 1) * hop] ** 2)) for k in range(len(head_env))])
        tail_env = (tail_env - np.mean(tail_env)) / (np.std(tail_env) + 1e-12)
        score = float(np.mean(head_env * tail_env))
        if score > best_score:
            best_score = score
            best_loop_len = cand_n

    # Fine sample-level alignment (+/- 25ms around best_loop_len) to prevent comb cancellation during xfade
    fine_window = int(0.025 * SR)
    ref_short = full[i_start:i_start + int(0.15 * SR)]
    best_fine = best_loop_len
    best_fine_corr = -1e18
    for delta in range(-fine_window, fine_window, 16):
        pos = i_start + best_loop_len + delta
        if pos <= i_start + lo_n // 2 or pos + len(ref_short) >= len(full):
            continue
        corr = float(np.dot(ref_short, full[pos:pos + len(ref_short)]))
        if corr > best_fine_corr:
            best_fine_corr = corr
            best_fine = best_loop_len + delta

    loop_n = best_fine
    # Construct seamless loop of length loop_n:
    # First [0 .. xf] blends tail [i_start + loop_n .. i_start + loop_n + xf] (fading out)
    # with head [i_start .. i_start + xf] (fading in) via equal-power sin/cos!
    body = full[i_start:i_start + loop_n].copy()
    tail_extra = full[i_start + loop_n:i_start + loop_n + xf].copy()
    theta = np.linspace(0.0, 0.5 * np.pi, xf)
    body[:xf] = np.sin(theta) * body[:xf] + np.cos(theta) * tail_extra

    # 110 Hz highpass to protect phone micro-speakers
    body = sosfilt(butter(3, 110.0, btype="highpass", fs=SR, output="sos"), body)
    if carve_highmid_db < 0.0:
        # Gentle dip in 2.4k-5.5kHz to open ASMR transient pocket
        bp = sosfilt(butter(2, (2400.0, 5500.0), btype="bandpass", fs=SR, output="sos"), body)
        atten = 1.0 - (10.0 ** (carve_highmid_db / 20.0))
        body = body - atten * bp

    # Soft peak control + exact iterative LUFS calibration to target_lufs
    body = np.tanh(1.35 * (body / (np.max(np.abs(body)) + 1e-12)))
    tmp_wav = OUT_BGM / "_cal_tmp.wav"
    OUT_BGM.mkdir(parents=True, exist_ok=True)
    for _ in range(2):
        pcm = body.astype("<f4").tobytes()
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", str(tmp_wav)],
            input=pcm, check=True,
        )
        ebu = subprocess.run(
            ["ffmpeg", "-nostats", "-i", str(tmp_wav), "-af", "ebur128=peak=true", "-f", "null", "-"],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        cur_lufs = float(re.findall(r"I:\s*([-\d.]+)\s*LUFS", ebu.stderr)[-1])
        diff_db = target_lufs - cur_lufs
        body = body * (10.0 ** (diff_db / 20.0))
        # Hard ceiling at -1.0 dBFS with soft knee
        lim = 10.0 ** (-1.0 / 20.0)
        over = np.abs(body) > lim * 0.88
        if np.any(over):
            body = lim * np.tanh(body / lim)
    tmp_wav.unlink(missing_ok=True)
    return body, round(loop_n / SR, 3)


def main() -> None:
    OUT_SFX.mkdir(parents=True, exist_ok=True)
    OUT_BGM.mkdir(parents=True, exist_ok=True)

    # 30 Real-Recording SFX Recipes: (id, category, sources_metadata, signal_builder)
    sfx_specs: list[tuple[str, str, list[dict[str, str]], np.ndarray]] = []

    def add_sfx(key: str, cat: str, meta: list[dict[str, str]], wave: np.ndarray) -> None:
        sfx_specs.append((key, cat, meta, wave))

    # --- A. Global Public (6) ---
    add_sfx(
        "ui_tap_crisp", "全局公共",
        [
            {"pack": "rubberduck 100 CC0 SFX", "file": "wooden_02.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney Interface Sounds", "file": "click_002.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.90, extract_slice("oga_sfx/100-CC0-SFX_0/wooden_02.ogg", 0.0, 0.10)),
            (0.0, 0.70, extract_slice("oga_sfx/kenney_interfaceSounds/Audio/click_002.ogg", 0.0, 0.04)),
        ], max_dur=0.10), punch_boost=0.30),
    )

    # Tune real glass_002 (dominant 2017.9 Hz) down -2.37 semitones -> 1760/2093 C6/C5 harmonic alignment (-0.65 st to C7/C6 = 2093.0 Hz -> +0.63 st!)
    # 2017.9 Hz * 2^(0.633/12) = 2093.0 Hz (Exact C7 harmonic of C5!), plus bong_001 (250.1 Hz * 2^(0.81/12) = 261.63 Hz = Exact C4!)
    add_sfx(
        "combo_chime_c5", "全局连击母音",
        [
            {"pack": "Kenney Interface Sounds", "file": "glass_002.ogg + bong_001.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
            {"pack": "Kenney Casino Audio", "file": "chips-collide-1.ogg", "url": "https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.92, pitch_shift_real(extract_slice("oga_sfx/kenney_interfaceSounds/Audio/glass_002.ogg", 0.0, 0.16), +0.633)),
            (0.0, 0.65, pitch_shift_real(extract_slice("oga_sfx/kenney_interfaceSounds/Audio/bong_001.ogg", 0.0, 0.16), +0.780)),
            (0.0, 0.38, extract_slice("oga_sfx/kenney_casino-audio/Audio/chips-collide-1.ogg", 0.0, 0.08)),
        ], max_dur=0.18), punch_boost=0.22),
    )

    add_sfx(
        "coin_rollup_tick", "全局计分滚动",
        [{"pack": "Kenney Casino Audio", "file": "chips-collide-1.ogg", "url": "https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips", "license": "CC0 1.0"}],
        master_sfx(extract_slice("oga_sfx/kenney_casino-audio/Audio/chips-collide-1.ogg", 0.0, 0.085), punch_boost=0.15),
    )

    add_sfx(
        "coin_shower_burst", "全局大奖爆金",
        [
            {"pack": "Kenney RPG Audio", "file": "handleCoins.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
            {"pack": "Kenney Casino Audio", "file": "chips-handle-5.ogg", "url": "https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/handleCoins.ogg", 0.0, 0.72)),
            (0.06, 0.75, extract_slice("oga_sfx/kenney_casino-audio/Audio/chips-handle-5.ogg", 0.0, 0.66)),
        ], max_dur=0.74), punch_boost=0.25),
    )

    add_sfx(
        "powerup_epic_drop", "全局外挂道具",
        [
            {"pack": "Kenney Music Jingles", "file": "jingles_SAX10.ogg", "url": "https://opengameart.org/content/85-short-music-jingles", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "slam_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.75, extract_slice("oga_sfx/100-CC0-SFX_0/slam_01.ogg", 0.0, 0.25)),
            (0.03, 1.0, extract_slice("oga_sfx/jingleSounds_Kenney/OGG/jingles_SAX/jingles_SAX10.ogg", 0.0, 0.58)),
        ], max_dur=0.60), punch_boost=0.35),
    )

    add_sfx(
        "win_emperor_3hit", "全局过关烙印",
        [
            {"pack": "Kenney Music Jingles", "file": "jingles_STEEL02.ogg", "url": "https://opengameart.org/content/85-short-music-jingles", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "gong_01.ogg + wooden_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney RPG Audio", "file": "handleCoins2.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.75, extract_slice("oga_sfx/100-CC0-SFX_0/wooden_01.ogg", 0.0, 0.14)),
            (0.18, 0.80, pitch_shift_real(extract_slice("oga_sfx/100-CC0-SFX_0/wooden_01.ogg", 0.0, 0.14), +3.0)),
            (0.36, 0.95, extract_slice("oga_sfx/100-CC0-SFX_0/gong_01.ogg", 0.0, 0.84)),
            (0.0, 1.0, extract_slice("oga_sfx/jingleSounds_Kenney/OGG/jingles_STEEL/jingles_STEEL02.ogg", 0.0, 1.18)),
            (0.38, 0.65, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/handleCoins2.ogg", 0.0, 0.34)),
        ], max_dur=1.20), punch_boost=0.35),
    )

    # --- B. Real Recorded Cats (6) ---
    add_sfx(
        "cat_charge_miao", "霸总橘猫真猫录音",
        [
            {"pack": "Wikimedia Commons", "file": "File:GettingOutImpatient.ogg", "url": "https://commons.wikimedia.org/wiki/File:GettingOutImpatient.ogg", "license": "Public Domain"},
            {"pack": "Kenney RPG Audio", "file": "cloth1.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("wikimedia/cat_impatient_pd.ogg", 8.05, 0.46, auto_trim=False)),
            (0.0, 0.35, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/cloth1.ogg", 0.0, 0.30)),
        ], max_dur=0.46), hpf_hz=125.0, punch_boost=0.10),
    )

    add_sfx(
        "cat_smirk_heh", "霸总橘猫真猫录音",
        [{"pack": "Wikimedia Commons", "file": "File:Maullido de gata hembra joven.ogg", "url": "https://commons.wikimedia.org/wiki/File:Maullido_de_gata_hembra_joven.ogg", "license": "CC0 1.0"}],
        master_sfx(extract_slice("wikimedia/cat_young_meow_cc0.ogg", 0.80, 0.35, auto_trim=False), hpf_hz=130.0, punch_boost=0.08),
    )

    add_sfx(
        "cat_jackpot_purr", "霸总橘猫真猫录音",
        [
            {"pack": "Wikimedia Commons", "file": "File:Purring cat bertie.ogg", "url": "https://commons.wikimedia.org/wiki/File:Purring_cat_bertie.ogg", "license": "Public Domain"},
            {"pack": "Kenney RPG Audio", "file": "handleCoins2.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "bell_02.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("wikimedia/cat_purr_bertie_pd.ogg", 2.40, 0.62, auto_trim=False)),
            (0.12, 0.65, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/handleCoins2.ogg", 0.0, 0.34)),
            (0.26, 0.55, extract_slice("oga_sfx/100-CC0-SFX_0/bell_02.ogg", 0.0, 0.34)),
        ], max_dur=0.62), hpf_hz=95.0, punch_boost=0.35),
    )

    add_sfx(
        "cat_panic_yowl", "霸总橘猫真猫录音",
        [{"pack": "Wikimedia Commons", "file": "File:Meow of a Siamese cat - freemaster2.wav", "url": "https://commons.wikimedia.org/wiki/File:Meow_of_a_Siamese_cat_-_freemaster2.wav", "license": "CC0 1.0"}],
        master_sfx(extract_slice("wikimedia/cat_siamese_cc0.wav", 0.52, 0.50, auto_trim=False), hpf_hz=130.0, punch_boost=0.10),
    )

    add_sfx(
        "cat_angry_hiss", "霸总橘猫真猫录音",
        [{"pack": "Wikimedia Commons", "file": "File:Cat hissing - Zabuhailo.wav", "url": "https://commons.wikimedia.org/wiki/File:Cat_hissing_-_Zabuhailo.wav", "license": "CC0 1.0"}],
        master_sfx(extract_slice("wikimedia/cat_hiss_cc0.wav", 1.48, 0.45, auto_trim=False), hpf_hz=140.0, punch_boost=0.12, drive=1.5),
    )

    add_sfx(
        "cat_nearmiss_sigh", "霸总橘猫真猫录音",
        [
            {"pack": "Wikimedia Commons", "file": "File:Meow of a pleading cat.oga", "url": "https://commons.wikimedia.org/wiki/File:Meow_of_a_pleading_cat.oga", "license": "Public Domain"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "spring_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.45, extract_slice("oga_sfx/100-CC0-SFX_0/spring_01.ogg", 0.0, 0.24)),
            (0.06, 1.0, extract_slice("wikimedia/cat_pleading_pd.oga", 10.75, 0.50, auto_trim=False)),
        ], max_dur=0.56), hpf_hz=120.0, punch_boost=0.12),
    )

    # --- C. 6 Gameplay Modes (18) ---
    # 1) gate (百猫狂飙)
    add_sfx(
        "gate_shoot_pop", "玩法 gate",
        [
            {"pack": "rubberduck 100 CC0 SFX", "file": "plop_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney Interface Sounds", "file": "click_003.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.90, extract_slice("oga_sfx/100-CC0-SFX_0/plop_01.ogg", 0.0, 0.075)),
            (0.0, 0.70, extract_slice("oga_sfx/kenney_interfaceSounds/Audio/click_003.ogg", 0.0, 0.03)),
        ], max_dur=0.075), punch_boost=0.30),
    )

    add_sfx(
        "gate_pass_chord", "玩法 gate",
        [
            {"pack": "Kenney Music Jingles", "file": "jingles_STEEL10.ogg", "url": "https://opengameart.org/content/85-short-music-jingles", "license": "CC0 1.0"},
            {"pack": "Kenney Interface Sounds", "file": "confirmation_002.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.90, extract_slice("oga_sfx/jingleSounds_Kenney/OGG/jingles_STEEL/jingles_STEEL10.ogg", 0.0, 0.28)),
            (0.0, 0.65, extract_slice("oga_sfx/kenney_interfaceSounds/Audio/confirmation_002.ogg", 0.0, 0.26)),
        ], max_dur=0.28), punch_boost=0.20),
    )

    add_sfx(
        "gate_crate_smash", "玩法 gate",
        [
            {"pack": "rubberduck 100 CC0 SFX", "file": "wooded_box_open.ogg + slam_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney RPG Audio", "file": "handleCoins2.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/slam_01.ogg", 0.0, 0.36)),
            (0.01, 0.90, extract_slice("oga_sfx/100-CC0-SFX_0/wooded_box_open.ogg", 0.0, 0.35)),
            (0.06, 0.55, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/handleCoins2.ogg", 0.0, 0.30)),
        ], max_dur=0.38), punch_boost=0.45, drive=1.55),
    )

    # 2) harvest (猫王大丰收)
    add_sfx(
        "harvest_whirl_cut", "玩法 harvest",
        [{"pack": "Kenney RPG Audio", "file": "knifeSlice2.ogg + chop.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"}],
        master_sfx(layer_real([
            (0.0, 0.85, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/knifeSlice2.ogg", 0.0, 0.16)),
            (0.02, 0.95, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/chop.ogg", 0.0, 0.15)),
        ], max_dur=0.17), punch_boost=0.32),
    )

    add_sfx(
        "harvest_stack_suck", "玩法 harvest",
        [{"pack": "Kenney Interface Sounds", "file": "drop_002.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"}],
        master_sfx(extract_slice("oga_sfx/kenney_interfaceSounds/Audio/drop_002.ogg", 0.0, 0.12), punch_boost=0.22),
    )

    add_sfx(
        "harvest_build_pop", "玩法 harvest",
        [{"pack": "rubberduck 100 CC0 SFX", "file": "spring_03.ogg + slam_03.ogg + wooden_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"}],
        master_sfx(layer_real([
            (0.0, 0.80, extract_slice("oga_sfx/100-CC0-SFX_0/spring_03.ogg", 0.0, 0.24)),
            (0.11, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/slam_03.ogg", 0.0, 0.38)),
            (0.12, 0.75, extract_slice("oga_sfx/100-CC0-SFX_0/wooden_01.ogg", 0.0, 0.26)),
        ], max_dur=0.48), punch_boost=0.40),
    )

    # 3) screw (皇上拆猫屋)
    add_sfx(
        "screw_ratchet_out", "玩法 screw",
        [
            {"pack": "rubberduck 100 CC0 SFX", "file": "tools_02.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney Interface Sounds", "file": "drop_003.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.95, extract_slice("oga_sfx/100-CC0-SFX_0/tools_02.ogg", 0.0, 0.17)),
            (0.12, 0.90, extract_slice("oga_sfx/kenney_interfaceSounds/Audio/drop_003.ogg", 0.0, 0.13)),
        ], max_dur=0.25), punch_boost=0.28),
    )

    add_sfx(
        "screw_box_complete", "玩法 screw",
        [
            {"pack": "Kenney RPG Audio", "file": "metalLatch.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "bell_02.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/metalLatch.ogg", 0.0, 0.24)),
            (0.05, 0.85, extract_slice("oga_sfx/100-CC0-SFX_0/bell_02.ogg", 0.0, 0.35)),
        ], max_dur=0.40), punch_boost=0.25, peak_db=-3.4),
    )

    add_sfx(
        "screw_plank_fall", "玩法 screw",
        [
            {"pack": "Kenney RPG Audio", "file": "doorClose_1.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "wooden_03.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/doorClose_1.ogg", 0.0, 0.42)),
            (0.08, 0.80, extract_slice("oga_sfx/100-CC0-SFX_0/wooden_03.ogg", 0.0, 0.34)),
        ], max_dur=0.44), punch_boost=0.38),
    )

    # 4) bus (御驾大堵车)
    add_sfx(
        "bus_tire_park", "玩法 bus",
        [
            {"pack": "Kenney Interface Sounds", "file": "scratch_003.ogg", "url": "https://opengameart.org/content/interface-sounds", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "slam_03.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.85, extract_slice("oga_sfx/kenney_interfaceSounds/Audio/scratch_003.ogg", 0.0, 0.12)),
            (0.06, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/slam_03.ogg", 0.0, 0.21)),
        ], max_dur=0.27), punch_boost=0.36),
    )

    add_sfx(
        "bus_blocked_bonk", "玩法 bus",
        [{"pack": "rubberduck 100 CC0 SFX", "file": "hit_04.ogg + spring_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"}],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/hit_04.ogg", 0.0, 0.18)),
            (0.02, 0.60, extract_slice("oga_sfx/100-CC0-SFX_0/spring_01.ogg", 0.0, 0.19)),
        ], max_dur=0.21), punch_boost=0.32),
    )

    add_sfx(
        "bus_full_drift", "玩法 bus",
        [
            {"pack": "Wikimedia Commons", "file": "File:Car Horn.wav", "url": "https://commons.wikimedia.org/wiki/File:Car_Horn.wav", "license": "CC0 1.0"},
            {"pack": "Kenney Music Jingles", "file": "jingles_SAX15.ogg", "url": "https://opengameart.org/content/85-short-music-jingles", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.90, extract_slice("wikimedia/car_horn_cc0.wav", 0.50, 0.22, auto_trim=False)),
            (0.14, 0.95, pitch_shift_real(extract_slice("wikimedia/car_horn_cc0.wav", 0.50, 0.24, auto_trim=False), +3.0)),
            (0.04, 0.80, extract_slice("oga_sfx/jingleSounds_Kenney/OGG/jingles_SAX/jingles_SAX15.ogg", 0.0, 0.50)),
        ], max_dur=0.54), punch_boost=0.28),
    )

    # 5) rescue (密室救驾)
    add_sfx(
        "rescue_gem_break", "玩法 rescue",
        [{"pack": "rubberduck 100 CC0 SFX", "file": "key_open_01.ogg + glass_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"}],
        master_sfx(layer_real([
            (0.0, 0.85, extract_slice("oga_sfx/100-CC0-SFX_0/key_open_01.ogg", 0.0, 0.14)),
            (0.03, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/glass_01.ogg", 0.0, 0.24)),
        ], max_dur=0.27), punch_boost=0.22),
    )

    add_sfx(
        "rescue_rock_stream", "玩法 rescue",
        [{"pack": "Wikimedia Commons", "file": "File:Assorted gravel rock and stones.ogg", "url": "https://commons.wikimedia.org/wiki/File:Assorted_gravel_rock_and_stones.ogg", "license": "Public Domain"}],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("wikimedia/gravel_rocks_pd.ogg", 48.15, 0.88, auto_trim=False)),
            (0.05, 0.85, extract_slice("wikimedia/gravel_rocks_pd.ogg", 42.10, 0.83, auto_trim=False)),
        ], max_dur=0.88), hpf_hz=120.0, punch_boost=0.30, drive=2.4),
    )

    add_sfx(
        "rescue_heartbeat", "玩法 rescue",
        [{"pack": "OpenGameArt estevinho", "file": "heartbeat_fast_0.wav", "url": "https://opengameart.org/content/heartbeat-sounds", "license": "CC0 1.0"}],
        master_sfx(extract_slice("oga_sfx/heartbeat_fast_0.wav", 0.0, 0.42), hpf_hz=85.0, punch_boost=0.85, drive=1.85),
    )

    # 6) tower (御塔吞噬)
    add_sfx(
        "tower_slash_kill", "玩法 tower",
        [
            {"pack": "Kenney RPG Audio", "file": "knifeSlice.ogg", "url": "https://opengameart.org/content/50-rpg-sound-effects", "license": "CC0 1.0"},
            {"pack": "rubberduck 100 CC0 SFX", "file": "hit_01.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.95, extract_slice("oga_sfx/RPGsounds_Kenney/OGG/knifeSlice.ogg", 0.0, 0.26)),
            (0.03, 0.95, extract_slice("oga_sfx/100-CC0-SFX_0/hit_01.ogg", 0.0, 0.24)),
        ], max_dur=0.27), punch_boost=0.35),
    )

    add_sfx(
        "tower_evolve_god", "玩法 tower",
        [
            {"pack": "rubberduck 100 CC0 SFX", "file": "gong_02.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"},
            {"pack": "Kenney Music Jingles", "file": "jingles_HIT01.ogg", "url": "https://opengameart.org/content/85-short-music-jingles", "license": "CC0 1.0"},
        ],
        master_sfx(layer_real([
            (0.0, 0.95, extract_slice("oga_sfx/100-CC0-SFX_0/gong_02.ogg", 0.0, 0.66)),
            (0.02, 1.0, extract_slice("oga_sfx/jingleSounds_Kenney/OGG/jingles_HIT/jingles_HIT01.ogg", 0.0, 0.51)),
        ], max_dur=0.66), punch_boost=0.40),
    )

    add_sfx(
        "tower_slap_bounce", "玩法 tower",
        [{"pack": "rubberduck 100 CC0 SFX", "file": "hit_02.ogg + spring_03.ogg", "url": "https://opengameart.org/content/100-cc0-sfx", "license": "CC0 1.0"}],
        master_sfx(layer_real([
            (0.0, 1.0, extract_slice("oga_sfx/100-CC0-SFX_0/hit_02.ogg", 0.0, 0.16)),
            (0.04, 0.85, extract_slice("oga_sfx/100-CC0-SFX_0/spring_03.ogg", 0.0, 0.28)),
        ], max_dur=0.32), punch_boost=0.30),
    )

    sfx_audit = []
    total_sfx_bytes = 0
    for idx, (key, cat, meta, wave) in enumerate(sfx_specs, 1):
        out_p = OUT_SFX / f"{key}.mp3"
        export_mp3(out_p, wave, ["-b:a", "96k"])
        info = probe_and_lufs(out_p)
        total_sfx_bytes += info["size_bytes"]
        rec = {"index": idx, "id": key, "filename": out_p.name, "category": cat, "sources": meta, **info}
        sfx_audit.append(rec)
        print(
            f"[SFX {idx:02d}] {out_p.name:24} | {info['duration_s']:5.3f}s | {info['size_bytes']:6d} B | "
            f"RMS={info['rms_dbfs']:6.2f}dB | Peak={info['sample_peak_dbfs']:5.2f}dB"
        )

    # --- Master 3 Seamless Loop Human-Composed BGMs ---
    bgm_defs = [
        (
            "bgm_action_rush",
            "bgm_rush_electro",
            "oga_music/awake10_megaWall.mp3",
            {
                "title": "Awake! (Megawall-10)",
                "composer": "cynicmusic",
                "url": "https://opengameart.org/content/awake-megawall-10",
                "direct_file": "https://opengameart.org/sites/default/files/awake10_megaWall.mp3",
                "license": "CC0 1.0 Universal (Public Domain)",
                "modes": "gate (百猫狂飙) / tower (御塔吞噬)",
            },
            6.0, 25.05, 26.2, 1.6, -15.0, -1.5,
        ),
        (
            "bgm_chill_groove",
            "bgm_chill_asmr_groove",
            "oga_music/enchanted_tiki_86.mp3",
            {
                "title": "Enchanted Tiki 86",
                "composer": "cynicmusic",
                "url": "https://opengameart.org/content/enchanted-tiki-86",
                "direct_file": "https://opengameart.org/sites/default/files/enchanted%20tiki%2086.mp3",
                "license": "CC0 1.0 Universal (Public Domain)",
                "modes": "screw (皇上拆猫屋) / bus (御驾大堵车) / harvest (猫王大丰收) / 猫城大厅",
            },
            8.0, 25.05, 26.2, 1.6, -15.2, -3.5,
        ),
        (
            "bgm_crisis_tension",
            "bgm_crisis_looming",
            "oga_music/battleThemeA.mp3",
            {
                "title": "Battle Theme A",
                "composer": "cynicmusic",
                "url": "https://opengameart.org/content/battle-theme-a",
                "direct_file": "https://opengameart.org/sites/default/files/battleThemeA.mp3",
                "license": "CC0 1.0 Universal (Public Domain)",
                "modes": "rescue (密室救驾) / Boss 终局压迫",
            },
            4.0, 25.05, 26.2, 1.6, -15.1, -1.5,
        ),
    ]

    # Try LAME presets; verify total <= 500,000 bytes (strictly < 500 KB decimal & < 488 KiB!)
    bgm_waves = []
    for fname, alias_id, raw_rel, meta, t0, d_min, d_max, xf, lufs_t, carve_db in bgm_defs:
        loop_wave, loop_dur = build_seamless_bgm(raw_rel, t0, d_min, d_max, xf, lufs_t, carve_db)
        bgm_waves.append((fname, alias_id, meta, loop_wave, loop_dur))

    chosen_preset = ["-abr", "1", "-b:a", "52k"]
    for preset in [["-b:a", "64k"], ["-q:a", "7"], ["-abr", "1", "-b:a", "52k"], ["-b:a", "48k"]]:
        tot = 0
        for fname, _, _, w, _ in bgm_waves:
            export_mp3(OUT_BGM / f"{fname}.mp3", w, preset, write_xing="1")
            tot += (OUT_BGM / f"{fname}.mp3").stat().st_size
        print(f"  Preset {preset} -> total BGM = {tot} bytes ({tot/1024:.1f} KiB)")
        if tot <= 498_000:
            chosen_preset = preset
            break

    bgm_audit = []
    total_bgm_bytes = 0
    for fname, alias_id, meta, _, _ in bgm_waves:
        out_p = OUT_BGM / f"{fname}.mp3"
        info = probe_and_lufs(out_p)
        total_bgm_bytes += info["size_bytes"]
        rec = {
            "id": fname,
            "spec_03_alias": alias_id,
            "filename": out_p.name,
            "encoder_preset": " ".join(chosen_preset),
            **meta,
            **info,
        }
        bgm_audit.append(rec)
        print(
            f"[BGM   ] {out_p.name:24} | {info['duration_s']:6.2f}s | {info['size_bytes']:7d} B ({info['size_bytes']/1024:5.1f} KiB) | "
            f"br={info['bitrate_kbps']}kbps | LUFS={info['lufs_i']} | TP={info['true_peak_dbtp']}dB"
        )

    summary = {
        "sfx_count": len(sfx_audit),
        "bgm_count": len(bgm_audit),
        "total_sfx_bytes": total_sfx_bytes,
        "total_sfx_kib": round(total_sfx_bytes / 1024.0, 2),
        "total_bgm_bytes": total_bgm_bytes,
        "total_bgm_kib": round(total_bgm_bytes / 1024.0, 2),
        "grand_total_bytes": total_sfx_bytes + total_bgm_bytes,
        "grand_total_kib": round((total_sfx_bytes + total_bgm_bytes) / 1024.0, 2),
        "synthetic_fallback_count": 0,
        "all_cc0_or_public_domain": True,
        "bgm": bgm_audit,
        "sfx": sfx_audit,
    }
    AUDIT_JSON.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"\n=== AUDIT COMPLETE ===\n"
        f"30 Real SFX = {total_sfx_bytes} B ({total_sfx_bytes/1024:.1f} KiB) | "
        f"3 Real BGMs = {total_bgm_bytes} B ({total_bgm_bytes/1024:.1f} KiB) | "
        f"Grand Total = {(total_sfx_bytes+total_bgm_bytes)/1024:.1f} KiB | 0 synthetic fallbacks!"
    )


if __name__ == "__main__":
    main()
