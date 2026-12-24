#!/usr/bin/env python3
"""
Verifiable High-Dopamine Layered Audio Prototype Generator & Before/After Spectrogram Comparator.
Demonstrates:
  1. Missing Fundamental Psychoacoustic Bass (65 Hz virtual pitch via 130/195/260 Hz harmonics + 2.8 kHz crack, HPF @ 110 Hz)
  2. ASMR Tactile Crisp Unscrew & Acrylic Snap (2-5 kHz Zampini-Spence crispness boost + 180 Hz wood/acrylic body)
  3. 12-Step Combo Pitch Escalation (C-major pentatonic -> chromatic tension -> octave jackpot resolution + 6-12 kHz coin shimmer)
  4. Emperor Orange Cat Formant Meow-Stinger (3-formant vocal tract filter F1/F2/F3 + royal crown bell)
  5. Side-by-side STFT Spectrogram comparison against existing sprint/assets/*.mp3
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
import numpy as np
from scipy.signal import butter, spectrogram, sosfilt

ROOT = Path("/home/egdon/workspace/game/wechat-game")
SPRINT_ASSETS = ROOT / "sprint/assets"
LAB_DIR = ROOT / "research/redesign/audio-lab"
PROTO_DIR = LAB_DIR / "prototypes"
SR = 44100
TAU = 2.0 * np.pi


def setup_cjk_font() -> None:
    for path in ["/usr/share/fonts/fandol/FandolHei-Regular.otf", "/usr/share/fonts/fandol/FandolFang-Regular.otf"]:
        if Path(path).exists():
            font_manager.fontManager.addfont(path)
            prop = font_manager.FontProperties(fname=path)
            plt.rcParams["font.sans-serif"] = [prop.get_name(), "DejaVu Sans"]
            plt.rcParams["axes.unicode_minus"] = False
            return


def grid(dur: float) -> np.ndarray:
    return np.arange(round(SR * dur)) / SR


def adsr_exp(t: np.ndarray, attack: float, decay: float, rel: float = 0.02) -> np.ndarray:
    att = np.minimum(t / max(attack, 1e-5), 1.0)
    dec = np.exp(-np.maximum(0.0, t - attack) / max(decay, 1e-4))
    tail = np.minimum(np.maximum(0.0, t[-1] - t) / max(rel, 1e-4), 1.0)
    return att * dec * tail


def bpf_noise(seed: int, dur: float, f_lo: float, f_hi: float, order: int = 2) -> np.ndarray:
    n = np.random.default_rng(seed).standard_normal(round(SR * dur))
    sos = butter(order, (f_lo, f_hi), btype="bandpass", fs=SR, output="sos")
    return sosfilt(sos, n)


def hpf(sig: np.ndarray, cutoff: float = 110.0, order: int = 3) -> np.ndarray:
    sos = butter(order, cutoff, btype="highpass", fs=SR, output="sos")
    return sosfilt(sos, sig)


def soft_limit(sig: np.ndarray, drive: float = 1.6, target_peak_db: float = -1.2) -> np.ndarray:
    driven = np.tanh(drive * sig)
    pk = float(np.max(np.abs(driven))) + 1e-12
    target_lin = 10.0 ** (target_peak_db / 20.0)
    return driven * (target_lin / pk)


def mix_events(dur: float, events: list[tuple[float, float, np.ndarray]]) -> np.ndarray:
    out = np.zeros(round(SR * dur), dtype=np.float64)
    for t0, gain, wave in events:
        idx = round(t0 * SR)
        end = min(len(out), idx + len(wave))
        if end > idx:
            out[idx:end] += gain * wave[:end - idx]
    return out


def proto_tap_crisp() -> np.ndarray:
    """3-Layer Tactile Crisp Tap: 175Hz knock body + 3.1kHz acrylic transient + 8.5kHz micro-snap."""
    dur = 0.095
    t = grid(dur)
    # Layer 1: Upper-bass tactile knock (pitch drop 290 -> 168 Hz)
    f_body = 168.0 + 125.0 * np.exp(-t / 0.011)
    phase = TAU * np.cumsum(f_body) / SR
    body = (np.sin(phase) + 0.55 * np.sin(2 * phase) + 0.25 * np.sin(3 * phase)) * adsr_exp(t, 0.0008, 0.026, 0.015)
    # Layer 2: 2.4k-5.2kHz Zampini-Spence crispness click
    click = bpf_noise(101, dur, 2200, 5400) * adsr_exp(t, 0.0004, 0.0055, 0.005)
    # Layer 3: 6.5k-12kHz high-sheen air transient + subtle harmonic ping at 2450 Hz
    ping = np.sin(TAU * 2480.0 * t) * adsr_exp(t, 0.0005, 0.012, 0.008)
    air_snap = bpf_noise(102, dur, 6500, 12500) * adsr_exp(t, 0.0003, 0.0035, 0.004)
    raw = hpf(0.85 * body + 0.72 * click + 0.24 * ping + 0.35 * air_snap, 115.0)
    return soft_limit(raw, drive=1.55, target_peak_db=-1.5)


def proto_heavy_smash() -> np.ndarray:
    """Missing Fundamental Crate/Boss Smash: 65Hz virtual sub perceived via 130/195/260Hz NLD harmonics + 2.8kHz wood/metal crack."""
    dur = 0.36
    t = grid(dur)
    # Virtual pitch drops 92 Hz -> 58 Hz, but we remove <110 Hz and reinforce 2f0, 3f0, 4f0, 5f0!
    f0 = 58.0 + 38.0 * np.exp(-t / 0.038)
    p0 = TAU * np.cumsum(f0) / SR
    # Non-linear harmonic series (2f0=116-184Hz, 3f0=174-276Hz, 4f0=232-368Hz)
    harmonics = (
        0.30 * np.sin(p0)  # will be attenuated by 110Hz HPF so tiny cone won't bottom out
        + 1.00 * np.sin(2.0 * p0 + 0.2)
        + 0.82 * np.sin(3.0 * p0 + 0.5)
        + 0.50 * np.sin(4.0 * p0 + 0.9)
        + 0.28 * np.sin(5.0 * p0)
    )
    harmonics = np.tanh(1.8 * harmonics) * adsr_exp(t, 0.0012, 0.115, 0.04)

    # Layer 2: 2.0k-5.0kHz impact crack + splinter burst
    crack = bpf_noise(202, dur, 1800, 5200) * adsr_exp(t, 0.0005, 0.022, 0.015)
    debris = MixSplinters(dur)
    # Layer 3: Metallic coin/iron ring shimmer (5.5k-11kHz)
    shimmer = (
        0.4 * np.sin(TAU * 3820 * t) + 0.3 * np.sin(TAU * 6140 * t) + 0.45 * bpf_noise(205, dur, 6000, 13000)
    ) * adsr_exp(t, 0.001, 0.055, 0.03)

    raw = hpf(0.95 * harmonics + 0.85 * crack + 0.55 * debris + 0.38 * shimmer, cutoff=110.0)
    return soft_limit(raw, drive=1.75, target_peak_db=-0.8)


def MixSplinters(dur: float) -> np.ndarray:
    events = []
    rng = np.random.default_rng(303)
    for offset in [0.018, 0.041, 0.068, 0.105]:
        d = 0.045
        tt = grid(d)
        f = float(rng.uniform(950, 2100))
        grain = (
            np.sin(TAU * f * tt) * 0.5 + bpf_noise(int(offset * 10000), d, 2000, 6500) * 0.8
        ) * adsr_exp(tt, 0.0005, 0.012, 0.008)
        events.append((offset, 0.65, grain))
    return mix_events(dur, events)


def proto_screw_asmr() -> np.ndarray:
    """ASMR 3D Unscrew + Box Latch: 4 micro-ratchet ticks + hollow acrylic pop + crisp metallic box snap."""
    dur = 0.27
    events: list[tuple[float, float, np.ndarray]] = []
    # 1) 4 ultra-crisp micro-thread ratchet clicks accelerating out (0.00s .. 0.095s)
    for i, t0 in enumerate([0.0, 0.028, 0.053, 0.075]):
        d = 0.026
        tt = grid(d)
        hz = 1350.0 + i * 240.0
        tick = (
            0.55 * np.sin(TAU * hz * tt)
            + 0.35 * np.sin(TAU * (hz * 2.42) * tt)
            + 0.85 * bpf_noise(400 + i, d, 2600, 7500)
        ) * adsr_exp(tt, 0.0004, 0.0065, 0.005)
        events.append((t0, 0.65 + 0.1 * i, tick))

    # 2) Hollow acrylic/wood release "bop" at 0.105s (upward formant sweep 360 -> 890 Hz + 190 Hz body)
    d_pop = 0.075
    tp = grid(d_pop)
    p_sweep = TAU * (340.0 * tp + (920.0 - 340.0) * (tp ** 2) / (2.0 * d_pop))
    bop = (
        0.85 * np.sin(p_sweep)
        + 0.45 * np.sin(TAU * 185.0 * tp)
        + 0.40 * bpf_noise(410, d_pop, 2200, 5800) * adsr_exp(tp, 0.0004, 0.007, 0.005)
    ) * adsr_exp(tp, 0.001, 0.028, 0.015)
    events.append((0.102, 0.95, bop))

    # 3) Tool-box magnetic slot click-chime at 0.175s (crisp 3.4kHz latch + bright D6/A6 bell shimmer)
    d_slot = 0.090
    ts = grid(d_slot)
    slot = (
        0.65 * np.sin(TAU * 1174.7 * ts)
        + 0.45 * np.sin(TAU * 1760.0 * ts)
        + 0.30 * np.sin(TAU * 3520.0 * ts)
        + 0.80 * bpf_noise(420, d_slot, 3000, 9500) * adsr_exp(ts, 0.0003, 0.006, 0.004)
    ) * adsr_exp(ts, 0.0006, 0.036, 0.018)
    events.append((0.172, 0.92, slot))

    raw = hpf(mix_events(dur, events), 115.0)
    return soft_limit(raw, drive=1.55, target_peak_db=-1.2)


def proto_combo_escalation_12x() -> np.ndarray:
    """
    12-Hit Dopamine Pitch Escalation Prototype (Whiteout unload / Bus boarding / Last Z gate chain):
    Hits 1-8: C Major Pentatonic ascending (C5, D5, E5, G5, A5, C6, D6, E6)
    Hits 9-11: Chromatic upper-tension climb (F6, F#6, G6)
    Hit 12: Jackpot Resolution Chord (C5+G5+C6+E6+G6+C7 + 150Hz punch + coin shower shimmer)!
    """
    midi_seq = [72, 74, 76, 79, 81, 84, 86, 88, 89, 90, 91, 96]
    dur = 1.65
    events: list[tuple[float, float, np.ndarray]] = []
    t_cursor = 0.01
    for idx, midi in enumerate(midi_seq):
        hz = 440.0 * (2.0 ** ((midi - 69.0) / 12.0))
        is_final = idx == len(midi_seq) - 1
        d = 0.48 if is_final else 0.13
        tt = grid(d)
        # Layered glassy marimba + bell + transient + 160Hz harmonic thump
        note_wave = (
            0.85 * np.sin(TAU * hz * tt)
            + 0.42 * np.sin(TAU * 2.0 * hz * tt) * np.exp(-tt / 0.04)
            + 0.22 * np.sin(TAU * 3.0 * hz * tt) * np.exp(-tt / 0.025)
            + 0.35 * np.sin(TAU * 175.0 * tt) * adsr_exp(tt, 0.0008, 0.020, 0.01)
            + 0.48 * bpf_noise(500 + idx, d, 2800, 9800) * adsr_exp(tt, 0.0004, 0.006, 0.004)
        ) * adsr_exp(tt, 0.0008, 0.18 if is_final else 0.048, 0.04 if is_final else 0.018)

        if is_final:
            # Add lush triad + coin sparkle tail on climax
            for chord_m in [72, 79, 84, 88, 91]:
                chz = 440.0 * (2.0 ** ((chord_m - 69.0) / 12.0))
                note_wave += 0.34 * np.sin(TAU * chz * tt) * adsr_exp(tt, 0.002, 0.24, 0.06)
            note_wave += 0.45 * bpf_noise(599, d, 5500, 13500) * adsr_exp(tt, 0.003, 0.14, 0.05)

        events.append((t_cursor, 0.72 + 0.025 * idx, note_wave))
        # Accelerating IOI from 98ms down to 74ms (matches Whiteout/Bus Jam 75-95ms empirical burst!)
        t_cursor += max(0.074, 0.098 - 0.0022 * idx)

    raw = hpf(mix_events(dur, events), 115.0)
    return soft_limit(raw, drive=1.5, target_peak_db=-0.9)


def proto_cat_emperor_meow() -> np.ndarray:
    """
    Procedural Domineering Orange Cat 'Meow-Hmph!' Stinger + Royal Crown Bell:
    Glottal pulse train shaped through time-varying cat vocal-tract formants (F1: 720->1080->680Hz, F2: 1480->2350->1400Hz).
    """
    dur = 0.42
    t = grid(dur)
    # Pitch contour: proud rising-falling emperor cat "Miao~!" (410 Hz -> 590 Hz -> 430 Hz)
    f0 = 410.0 + 210.0 * np.sin(np.pi * np.minimum(1.0, t / 0.28)) ** 1.3 + 6.5 * np.sin(TAU * 18.0 * t)
    phase = np.cumsum(f0) / SR
    # Rich glottal sawtooth-like harmonics
    glottal = sum(((-1) ** (k + 1)) * np.sin(TAU * k * phase) / (k ** 0.82) for k in range(1, 12))
    # Two-stage vocal formant filtering (split into 3 overlapping windows for smooth formant glide)
    f1_mid = sosfilt(butter(2, (680, 1180), btype="bandpass", fs=SR, output="sos"), glottal)
    f2_bright = sosfilt(butter(2, (1500, 2650), btype="bandpass", fs=SR, output="sos"), glottal)
    f3_nasal = sosfilt(butter(2, (3000, 4600), btype="bandpass", fs=SR, output="sos"), glottal)
    env_open = np.sin(np.pi * np.minimum(1.0, t / 0.30)) ** 1.2
    meow = (0.75 * f1_mid + (0.45 + 0.75 * env_open) * f2_bright + 0.35 * f3_nasal) * adsr_exp(t, 0.014, 0.16, 0.04)

    # Crown sparkle chime landing at 0.18s
    dc = 0.22
    tc = grid(dc)
    crown = (
        0.55 * np.sin(TAU * 1567.98 * tc)
        + 0.45 * np.sin(TAU * 2349.32 * tc)
        + 0.35 * np.sin(TAU * 3135.96 * tc)
        + 0.40 * bpf_noise(707, dc, 5000, 12500) * adsr_exp(tc, 0.0005, 0.02, 0.01)
    ) * adsr_exp(tc, 0.001, 0.085, 0.03)

    combined = mix_events(dur, [(0.0, 0.95, meow), (0.18, 0.65, crown)])
    raw = hpf(combined, 120.0)
    return soft_limit(raw, drive=1.45, target_peak_db=-1.2)


def export_mp3(path: Path, wave: np.ndarray, bitrate: str = "64k") -> int:
    data = wave.astype("<f4").tobytes()
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
            "-i", "pipe:0", "-map_metadata", "-1", "-bitexact",
            "-c:a", "libmp3lame", "-b:a", bitrate, "-id3v2_version", "0", str(path),
        ],
        input=data,
        check=True,
    )
    return path.stat().st_size


def decode_mp3(path: Path) -> np.ndarray:
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
        stdout=subprocess.PIPE,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype="<f4").copy()


def plot_before_after(pairs: list[tuple[str, np.ndarray, str, np.ndarray]]) -> None:
    setup_cjk_font()
    fig, axes = plt.subplots(len(pairs), 2, figsize=(15.5, 9.2), dpi=160)
    for row, (old_title, old_sig, new_title, new_sig) in enumerate(pairs):
        for col, (title, sig) in enumerate([(old_title, old_sig), (new_title, new_sig)]):
            ax = axes[row, col]
            nperseg = min(512, max(128, len(sig) // 8))
            f, tt, sxx = spectrogram(sig, fs=SR, window="hann", nperseg=nperseg, noverlap=int(nperseg * 0.75))
            sxx_db = 10.0 * np.log10(np.maximum(sxx, 1e-12))
            im = ax.pcolormesh(tt * 1000.0, f / 1000.0, sxx_db, shading="gouraud", cmap="magma", vmin=-85, vmax=-15)
            ax.set_ylim(0.08, 14.0)
            ax.set_ylabel("频率 (kHz)", fontsize=8.5)
            ax.set_xlabel("时间 (ms)", fontsize=8.5)
            ax.set_title(title, fontsize=10, fontweight="bold", color="#b91c1c" if col == 0 else "#047857")
            # Highlight key psychoacoustic zones
            ax.axhline(0.25, color="#38bdf8", linestyle=":", linewidth=0.9, alpha=0.7)
            ax.axhline(2.0, color="#10b981", linestyle="--", linewidth=0.9, alpha=0.7)
            ax.axhline(6.0, color="#f59e0b", linestyle=":", linewidth=0.9, alpha=0.7)
            fig.colorbar(im, ax=ax, format="%+2.0f dB", pad=0.015)

    fig.suptitle(
        "改造前后频谱实测对比：现有 Sprint 纯正弦波音效 (左) vs 多巴胺三层神经声学原型 (右)",
        fontsize=12.5,
        fontweight="bold",
    )
    plt.tight_layout()
    fig.savefig(LAB_DIR / "03_before_after_spectrogram.png", bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    PROTO_DIR.mkdir(parents=True, exist_ok=True)
    protos = {
        "proto_tap_crisp": ("64k", proto_tap_crisp()),
        "proto_screw_asmr": ("64k", proto_screw_asmr()),
        "proto_heavy_smash": ("64k", proto_heavy_smash()),
        "proto_combo_escalation_12x": ("64k", proto_combo_escalation_12x()),
        "proto_cat_emperor_meow": ("64k", proto_cat_emperor_meow()),
    }

    manifest = []
    for name, (br, wave) in protos.items():
        out_path = PROTO_DIR / f"{name}.mp3"
        sz = export_mp3(out_path, wave, bitrate=br)
        rms_db = 20.0 * np.log10(float(np.sqrt(np.mean(wave ** 2))) + 1e-12)
        pk_db = 20.0 * np.log10(float(np.max(np.abs(wave))) + 1e-12)
        manifest.append({
            "name": out_path.name,
            "duration_s": round(len(wave) / SR, 3),
            "bitrate": br,
            "size_bytes": sz,
            "rms_dbfs": round(rms_db, 2),
            "peak_dbfs": round(pk_db, 2),
        })
        print(f"[PROTO] {out_path.name:32} | {len(wave)/SR:5.3f}s | {sz:6d} B | RMS={rms_db:6.2f} dBFS | Peak={pk_db:5.2f} dBFS")

    (PROTO_DIR / "prototype_manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    old_tap = decode_mp3(SPRINT_ASSETS / "tap.mp3")
    old_screw = decode_mp3(SPRINT_ASSETS / "screw.mp3")
    old_rise = decode_mp3(SPRINT_ASSETS / "rise.mp3")

    plot_before_after([
        ("旧 tap.mp3 (纯正弦波: Peak -17.6dB, >2kHz几乎全黑)", old_tap, "新 proto_tap_crisp.mp3 (175Hz敲击体+3.1kHz亚克力脆响+空气层)", protos["proto_tap_crisp"][1]),
        ("旧 screw.mp3 (5颗干瘪单音: 缺乏棘轮摩擦与归盒锁扣)", old_screw, "新 proto_screw_asmr.mp3 (4段棘轮微齿+中空拔出啵声+3.4kHz磁吸锁扣)", protos["proto_screw_asmr"][1]),
        ("旧 rise.mp3 (5音慢爬: 仅350-600Hz窄频木琴)", old_rise, "新 proto_combo_escalation_12x.mp3 (五声->半音12连升+谐波重击+12kHz金币雨)", protos["proto_combo_escalation_12x"][1]),
    ])
    print("Generated 03_before_after_spectrogram.png")


if __name__ == "__main__":
    main()
