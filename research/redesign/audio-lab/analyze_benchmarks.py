#!/usr/bin/env python3
"""
Quantitative Neuro-Acoustic & Spectral Analyzer for Viral Game Ad MP4s vs Sprint MP3 Cues.
Analyzes:
  1. Integrated LUFS, LRA, True Peak (dBTP) via FFmpeg EBU R128 filter
  2. Sample Peak, Overall & Active RMS (dBFS), Crest Factor, First-3s Hook Density & Latency
  3. 3-Band (Low/Mid/High) & 5-Band Phone-Speaker Psychoacoustic Energy Breakdown
  4. Spectral Centroid, 85% Roll-off, Wiener Spectral Flatness
  5. Multi-band Onset Flux -> Tempo BPM, Event Density (hits/s), Rapid Burst IOI (ms)
  6. Short-Time Harmonic Pitch Tracking -> Combo Pitch Escalation Episodes
"""

from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
import numpy as np
from scipy.signal import ShortTimeFFT, find_peaks, welch
from scipy.signal.windows import hann

ROOT = Path("/home/egdon/workspace/game/wechat-game")
VIDEOS_DIR = ROOT / "research/refs/videos"
SPRINT_ASSETS = ROOT / "sprint/assets"
OUT_DIR = ROOT / "research/redesign/audio-lab"
SR = 44100

CORE_VIDEOS = [
    ("Last Z (256d 数字门射爆)", "01_gate_last-z_256d_1207851160902491.mp4"),
    ("Count Masters (人海过门升调)", "01_gate_count-masters_1425305742388202.mp4"),
    ("Bus Jam (高密连点挪车)", "04_bus_bus-jam_2274122020048844.mp4"),
    ("Screw Jam 3D (22d 立体拆螺丝)", "05_screw_screw-jam_22d_1012174578572016.mp4"),
    ("Whiteout Survival (165d 旋风割草堆叠)", "06_juice_whiteout-survival_165d_1486941569752362.mp4"),
    ("Royal Match (47d 滚石危机救援)", "06_juice_royal-match_47d_1309645668892427.mp4"),
]

BONUS_CN_VIDEOS = [
    ("向僵尸开炮 (微信买量割草参考)", "07_cn_gate_xiangjiangshikaipao_BV1ct42137sg.mp4"),
    ("抓大鹅 (微信3D解压实机参考)", "07_cn_viral_zhuadae_BV1xp421U7a2.mp4"),
]


def setup_cjk_font() -> None:
    candidates = [
        "/usr/share/fonts/fandol/FandolHei-Regular.otf",
        "/usr/share/fonts/fandol/FandolFang-Regular.otf",
    ]
    for path in candidates:
        if Path(path).exists():
            font_manager.fontManager.addfont(path)
            prop = font_manager.FontProperties(fname=path)
            plt.rcParams["font.sans-serif"] = [prop.get_name(), "DejaVu Sans"]
            plt.rcParams["axes.unicode_minus"] = False
            return


def decode_mono_pcm(path: Path, sr: int = SR) -> np.ndarray:
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(path),
        "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "pipe:1",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
    samples = np.frombuffer(proc.stdout, dtype="<f4").copy()
    return samples


def measure_ebur128(path: Path) -> dict[str, float | None]:
    cmd = [
        "ffmpeg", "-nostats", "-i", str(path),
        "-vn", "-af", "ebur128=peak=true", "-f", "null", "-",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    stderr = proc.stderr
    # Parse final Summary block
    i_match = re.findall(r"I:\s*([-\d.]+)\s*LUFS", stderr)
    lra_match = re.findall(r"LRA:\s*([-\d.]+)\s*LU", stderr)
    tp_match = re.findall(r"Peak:\s*([-\d.]+)\s*dBFS", stderr)
    lufs_val = float(i_match[-1]) if i_match else None
    if lufs_val is not None and lufs_val <= -69.9:
        lufs_val = None  # <400ms short cue gated by ITU-R BS.1770 block size
    return {
        "lufs_i": lufs_val,
        "lra_lu": float(lra_match[-1]) if lra_match else None,
        "true_peak_dbtp": float(tp_match[-1]) if tp_match else None,
    }


def db(val: float, floor: float = -120.0) -> float:
    if val <= 1e-12:
        return floor
    return float(20.0 * math.log10(val))


def a_weighting_power_gain(f: np.ndarray) -> np.ndarray:
    """IEC 61672-1 A-weighting power transfer function (normalized to 1.0 at 1000 Hz)."""
    f2 = np.maximum(f, 1.0) ** 2
    num = (12194.0 ** 2) * (f2 ** 2)
    den = (
        (f2 + 20.6 ** 2)
        * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2))
        * (f2 + 12194.0 ** 2)
    )
    ra = num / np.maximum(den, 1e-30)
    # 1000 Hz reference
    f1k = 1000.0 ** 2
    ra_1k = ((12194.0 ** 2) * (f1k ** 2)) / (
        (f1k + 20.6 ** 2) * math.sqrt((f1k + 107.7 ** 2) * (f1k + 737.9 ** 2)) * (f1k + 12194.0 ** 2)
    )
    return (ra / ra_1k) ** 2


def band_energy_fractions(samples: np.ndarray, sr: int = SR) -> dict[str, Any]:
    nperseg = min(len(samples), 4096)
    if nperseg < 256:
        nperseg = len(samples)
    freqs, psd = welch(samples, fs=sr, window="hann", nperseg=nperseg, scaling="density")
    df = freqs[1] - freqs[0] if len(freqs) > 1 else 1.0
    psd_a = psd * a_weighting_power_gain(freqs)

    def pwr(arr: np.ndarray, f_lo: float, f_hi: float) -> float:
        mask = (freqs >= f_lo) & (freqs < f_hi)
        return float(np.sum(arr[mask]) * df)

    total = pwr(psd, 20.0, 16000.0) + 1e-18
    total_a = pwr(psd_a, 20.0, 16000.0) + 1e-18
    bands_5 = {
        "sub_20_120_pct": round(100.0 * pwr(psd, 20, 120) / total, 2),
        "punch_120_300_pct": round(100.0 * pwr(psd, 120, 300) / total, 2),
        "mid_300_2000_pct": round(100.0 * pwr(psd, 300, 2000) / total, 2),
        "presence_2k_6k_pct": round(100.0 * pwr(psd, 2000, 6000) / total, 2),
        "air_6k_16k_pct": round(100.0 * pwr(psd, 6000, 16000) / total, 2),
        "a_sub_20_120_pct": round(100.0 * pwr(psd_a, 20, 120) / total_a, 2),
        "a_punch_120_300_pct": round(100.0 * pwr(psd_a, 120, 300) / total_a, 2),
        "a_mid_300_2000_pct": round(100.0 * pwr(psd_a, 300, 2000) / total_a, 2),
        "a_presence_2k_6k_pct": round(100.0 * pwr(psd_a, 2000, 6000) / total_a, 2),
        "a_air_6k_16k_pct": round(100.0 * pwr(psd_a, 6000, 16000) / total_a, 2),
    }
    bands_3 = {
        "low_20_250_pct": round(100.0 * pwr(psd, 20, 250) / total, 2),
        "mid_250_2000_pct": round(100.0 * pwr(psd, 250, 2000) / total, 2),
        "high_2k_16k_pct": round(100.0 * pwr(psd, 2000, 16000) / total, 2),
    }

    valid = (freqs >= 20.0) & (freqs <= 16000.0)
    f_v = freqs[valid]
    p_v = np.maximum(psd[valid], 1e-20)
    centroid_hz = float(np.sum(f_v * p_v) / np.sum(p_v))
    cumsum = np.cumsum(p_v)
    rolloff85_idx = int(np.searchsorted(cumsum, 0.85 * cumsum[-1]))
    rolloff85_hz = float(f_v[min(rolloff85_idx, len(f_v) - 1)])
    flatness = float(np.exp(np.mean(np.log(p_v))) / np.mean(p_v))

    return {
        **bands_3,
        **bands_5,
        "centroid_hz": round(centroid_hz, 1),
        "rolloff85_hz": round(rolloff85_hz, 1),
        "spectral_flatness": round(flatness, 5),
    }


def detect_onsets_and_bpm(samples: np.ndarray, sr: int = SR) -> tuple[np.ndarray, dict[str, Any]]:
    hop = 441  # 10 ms hop at 44.1 kHz
    n_fft = 2048
    if len(samples) < n_fft:
        padded = np.pad(samples, (0, n_fft - len(samples)))
    else:
        padded = samples

    win = hann(n_fft, sym=False)
    stft = ShortTimeFFT(win, hop=hop, fs=sr, mfft=n_fft, scale_to="magnitude")
    mag = np.abs(stft.stft(padded))
    freqs = stft.f

    # Multi-band log compression onset flux (100-300Hz, 300-2000Hz, 2000-8000Hz)
    flux_total = np.zeros(mag.shape[1])
    for f_lo, f_hi, weight in [(90, 320, 1.0), (320, 2200, 1.1), (2200, 9000, 1.35)]:
        mask = (freqs >= f_lo) & (freqs < f_hi)
        if not np.any(mask):
            continue
        log_mag = np.log1p(80.0 * mag[mask, :])
        diff = np.diff(log_mag, axis=1, prepend=log_mag[:, :1])
        flux_total += weight * np.mean(np.maximum(0.0, diff), axis=0)

    # Local adaptive threshold
    kernel_len = max(1, min(35, len(flux_total)))  # up to 350 ms window
    local_mean = np.convolve(flux_total, np.ones(kernel_len) / kernel_len, mode="same")
    if len(local_mean) > len(flux_total):
        local_mean = local_mean[:len(flux_total)]
    std_flux = float(np.std(flux_total)) + 1e-9
    novelty = np.maximum(0.0, flux_total - local_mean)

    min_dist_frames = 6  # >= 60ms between distinct discrete events
    prominence = max(0.38 * std_flux, 0.04)
    peaks, _ = find_peaks(novelty, distance=min_dist_frames, prominence=prominence)

    # Filter out peaks in near-silence
    valid_peaks = []
    for p in peaks:
        s0 = max(0, p * hop - 220)
        s1 = min(len(samples), p * hop + 1323)
        seg = samples[s0:s1]
        if len(seg) > 0 and db(float(np.sqrt(np.mean(seg * seg)))) > -42.0:
            valid_peaks.append(p)
    onset_times = np.array(valid_peaks, dtype=float) * (hop / sr)

    duration = len(samples) / sr
    # BPM estimation via autocorrelation on novelty curve (for clips >= 4s)
    bpm = None
    if duration >= 4.0 and len(novelty) > 250:
        env = novelty - np.mean(novelty)
        ac = np.correlate(env, env, mode="full")[len(env) - 1:]
        fps = sr / hop  # 100 Hz
        min_lag = int(round(fps * 60.0 / 185.0))  # 185 BPM
        max_lag = min(len(ac) - 1, int(round(fps * 60.0 / 84.0)))  # 84 BPM
        if max_lag > min_lag:
            # Perceptual tempo prior centered around 125 BPM (Gaussian in log-BPM)
            lags = np.arange(min_lag, max_lag + 1)
            bpms = 60.0 * fps / lags
            prior = np.exp(-0.5 * ((np.log2(bpms / 126.0)) / 0.42) ** 2)
            # Enhance harmonic lags (1x + 0.5 * 2x lag)
            scored = np.zeros_like(bpms)
            for idx, lag in enumerate(lags):
                val = ac[lag]
                if 2 * lag < len(ac):
                    val += 0.45 * ac[2 * lag]
                scored[idx] = val * prior[idx]
            best_idx = int(np.argmax(scored))
            bpm = round(float(bpms[best_idx]), 1)

    iois_ms = np.diff(onset_times) * 1000.0 if len(onset_times) >= 2 else np.array([])
    fast_iois = iois_ms[iois_ms <= 500.0] if len(iois_ms) else np.array([])

    # Max 1.0s sliding window burst count
    max_burst_1s = 0
    if len(onset_times) > 0:
        right = 0
        for left in range(len(onset_times)):
            while right < len(onset_times) and onset_times[right] - onset_times[left] <= 1.0:
                right += 1
            max_burst_1s = max(max_burst_1s, right - left)

    stats = {
        "bpm": bpm,
        "onset_count": int(len(onset_times)),
        "onsets_per_sec": round(float(len(onset_times) / max(duration, 1e-6)), 2),
        "max_burst_onsets_1s": int(max_burst_1s),
        "median_ioi_ms": round(float(np.median(iois_ms)), 1) if len(iois_ms) else None,
        "fast_p25_ioi_ms": round(float(np.percentile(fast_iois, 25)), 1) if len(fast_iois) >= 3 else (
            round(float(np.min(iois_ms)), 1) if len(iois_ms) else None
        ),
    }
    return onset_times, stats


def estimate_onset_pitches(samples: np.ndarray, onset_times: np.ndarray, sr: int = SR) -> list[dict[str, float]]:
    """Estimate dominant tonal frequency (350-3400 Hz) in an 80ms window right after each onset."""
    win_len = int(0.080 * sr)
    n_fft = 8192
    window = hann(win_len, sym=False)
    freqs = np.fft.rfftfreq(n_fft, 1.0 / sr)
    band_mask = (freqs >= 340.0) & (freqs <= 3500.0)
    band_idx = np.where(band_mask)[0]

    pitched_events: list[dict[str, float]] = []
    for t in onset_times:
        s0 = int(round(t * sr)) + int(0.004 * sr)  # skip 4ms broadband click transient
        if s0 + win_len > len(samples):
            continue
        seg = samples[s0:s0 + win_len] * window
        spec = np.abs(np.fft.rfft(seg, n=n_fft))
        sub_spec = spec[band_idx]
        peak_local = int(np.argmax(sub_spec))
        peak_val = float(sub_spec[peak_local])
        med_val = float(np.median(sub_spec)) + 1e-12
        tonality_ratio = peak_val / med_val
        # Require clear tonal peak above local noise floor
        if tonality_ratio < 5.2:
            continue
        k = int(band_idx[peak_local])
        # Parabolic interpolation
        if 1 <= k < len(spec) - 1:
            alpha, beta, gamma = np.log(spec[k - 1] + 1e-12), np.log(spec[k] + 1e-12), np.log(spec[k + 1] + 1e-12)
            denom = alpha - 2 * beta + gamma
            delta = 0.5 * (alpha - gamma) / denom if abs(denom) > 1e-12 else 0.0
            hz = float((k + np.clip(delta, -0.5, 0.5)) * sr / n_fft)
        else:
            hz = float(freqs[k])
        midi = 69.0 + 12.0 * math.log2(hz / 440.0)
        pitched_events.append({
            "t": round(float(t), 3),
            "hz": round(hz, 1),
            "midi": round(midi, 2),
            "tonality": round(tonality_ratio, 2),
        })
    return pitched_events


def find_pitch_escalations(pitched_events: list[dict[str, float]]) -> list[dict[str, Any]]:
    """Find rapid ascending pitch runs (combo pitch escalation sequences)."""
    runs: list[dict[str, Any]] = []
    n = len(pitched_events)
    i = 0
    while i < n - 2:
        best_j = i
        non_dec = 0
        steps = 0
        for j in range(i + 1, n):
            dt = pitched_events[j]["t"] - pitched_events[j - 1]["t"]
            d_st = pitched_events[j]["midi"] - pitched_events[j - 1]["midi"]
            # Combo steps occur within 0.06s ~ 0.85s, allowing tiny jitter (-0.6 st) while trending up
            if dt > 0.85 or d_st < -0.75 or d_st > 14.0:
                break
            steps += 1
            if d_st >= 0.15:
                non_dec += 1
            best_j = j

        span_hits = best_j - i + 1
        total_st = pitched_events[best_j]["midi"] - pitched_events[i]["midi"]
        if span_hits >= 3 and total_st >= 2.5 and non_dec >= max(2, int(0.7 * steps)):
            seq = pitched_events[i:best_j + 1]
            iois = [1000.0 * (seq[k]["t"] - seq[k - 1]["t"]) for k in range(1, len(seq))]
            runs.append({
                "start_s": seq[0]["t"],
                "end_s": seq[-1]["t"],
                "hits": span_hits,
                "start_hz": seq[0]["hz"],
                "end_hz": seq[-1]["hz"],
                "gain_semitones": round(total_st, 2),
                "avg_step_semitones": round(total_st / (span_hits - 1), 2),
                "avg_ioi_ms": round(float(np.mean(iois)), 1),
                "pitches_hz": [e["hz"] for e in seq],
                "times_s": [e["t"] for e in seq],
            })
            i = best_j + 1
        else:
            i += 1

    # Sort by (hits * gain_semitones) descending
    runs.sort(key=lambda r: (r["hits"], r["gain_semitones"]), reverse=True)
    return runs


def analyze_file(label: str, path: Path, is_video: bool = True) -> dict[str, Any]:
    samples = decode_mono_pcm(path, SR)
    duration = len(samples) / SR
    ebu = measure_ebur128(path)

    peak = float(np.max(np.abs(samples))) if len(samples) else 0.0
    rms_all = float(np.sqrt(np.mean(samples * samples))) if len(samples) else 0.0

    # Active 50ms frame RMS (> -45 dBFS)
    frame_len = int(0.050 * SR)
    n_frames = max(1, len(samples) // frame_len)
    trimmed = samples[:n_frames * frame_len].reshape(n_frames, frame_len)
    frame_rms = np.sqrt(np.mean(trimmed * trimmed, axis=1))
    frame_db = np.array([db(float(r)) for r in frame_rms])
    active_mask = frame_db > -45.0
    active_rms_db = db(float(np.sqrt(np.mean(frame_rms[active_mask] ** 2)))) if np.any(active_mask) else db(rms_all)
    silence_pct = round(100.0 * float(np.mean(~active_mask)), 1)

    # First audible frame latency (> -38 dBFS in 10ms steps)
    hop10 = int(0.010 * SR)
    first_audible_ms = round(duration * 1000.0, 1)
    for idx in range(0, len(samples) - hop10, hop10):
        seg = samples[idx:idx + hop10]
        if db(float(np.sqrt(np.mean(seg * seg)))) > -38.0:
            first_audible_ms = round(1000.0 * idx / SR, 1)
            break

    # First 3s hook stats
    s3 = samples[:min(len(samples), 3 * SR)]
    rms_3s_db = db(float(np.sqrt(np.mean(s3 * s3)))) if len(s3) else -120.0

    bands = band_energy_fractions(samples, SR)
    onset_times, onset_stats = detect_onsets_and_bpm(samples, SR)
    onsets_first_3s = int(np.sum(onset_times <= 3.0))

    pitched_events = estimate_onset_pitches(samples, onset_times, SR)
    escalations = find_pitch_escalations(pitched_events)

    peak_db = round(db(peak), 2)
    rms_db = round(db(rms_all), 2)
    active_db = round(active_rms_db, 2)

    return {
        "label": label,
        "filename": path.name,
        "size_bytes": path.stat().st_size,
        "duration_s": round(duration, 2),
        "lufs_i": ebu["lufs_i"],
        "lra_lu": ebu["lra_lu"],
        "true_peak_dbtp": ebu["true_peak_dbtp"],
        "sample_peak_dbfs": peak_db,
        "rms_dbfs": rms_db,
        "active_rms_dbfs": active_db,
        "crest_factor_db": round(peak_db - active_db, 2),
        "silence_ratio_pct": silence_pct,
        "first_audible_ms": first_audible_ms,
        "first_3s_rms_dbfs": round(rms_3s_db, 2),
        "first_3s_onsets": onsets_first_3s,
        **bands,
        **onset_stats,
        "pitched_onset_count": len(pitched_events),
        "escalation_run_count": len(escalations),
        "top_escalations": escalations[:4],
        "_pitched_events": pitched_events if is_video else [],
    }


def render_charts(core_results: list[dict[str, Any]], sprint_results: list[dict[str, Any]]) -> None:
    setup_cjk_font()
    music_item = next(r for r in sprint_results if r["filename"] == "music.mp3")
    win_item = next(r for r in sprint_results if r["filename"] == "win.mp3")
    tap_item = next(r for r in sprint_results if r["filename"] == "tap.mp3")
    screw_item = next(r for r in sprint_results if r["filename"] == "screw.mp3")

    compare_items = core_results + [
        {**music_item, "label": "Sprint 现有 BGM (music.mp3)"},
        {**win_item, "label": "Sprint 现有胜利音 (win.mp3)"},
        {**screw_item, "label": "Sprint 现有拧螺丝 (screw.mp3)"},
        {**tap_item, "label": "Sprint 现有点击音 (tap.mp3)"},
    ]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 7.2), dpi=160)
    labels = [r["label"] for r in compare_items][::-1]
    y = np.arange(len(labels))

    # Left panel: Active RMS (dBFS) & Sample Peak (dBFS)
    rms_vals = [r["active_rms_dbfs"] for r in compare_items][::-1]
    peak_vals = [r["sample_peak_dbfs"] for r in compare_items][::-1]
    colors_bar = ["#ef4444" if "Sprint" in lbl else "#f59e0b" for lbl in labels]

    ax1.barh(y - 0.18, rms_vals, height=0.35, color=colors_bar, alpha=0.92, label="活跃帧均方根响度 Active RMS (dBFS)")
    ax1.barh(y + 0.18, peak_vals, height=0.35, color="#38bdf8", alpha=0.85, label="采样峰值 Sample Peak (dBFS)")
    ax1.axvline(-14.0, color="#10b981", linestyle="--", linewidth=1.4, label="爆款外放黄金目标 (-14 dBFS)")
    ax1.set_yticks(y)
    ax1.set_yticklabels(labels, fontsize=9.5)
    ax1.set_xlim(-34, 1)
    ax1.set_xlabel("电平 dBFS (越接近 0 越响亮饱满)", fontsize=10)
    ax1.set_title("① 爆款原片 vs 现有 Sprint 资产：响度与峰值对比", fontsize=11.5, fontweight="bold")
    ax1.grid(axis="x", alpha=0.25)
    ax1.legend(loc="lower left", fontsize=8.5)

    # Right panel: 5-Band A-Weighted Perceptual Phone-Speaker Energy Distribution
    b_sub = np.array([r["a_sub_20_120_pct"] for r in compare_items][::-1])
    b_punch = np.array([r["a_punch_120_300_pct"] for r in compare_items][::-1])
    b_mid = np.array([r["a_mid_300_2000_pct"] for r in compare_items][::-1])
    b_pres = np.array([r["a_presence_2k_6k_pct"] for r in compare_items][::-1])
    b_air = np.array([r["a_air_6k_16k_pct"] for r in compare_items][::-1])

    left = np.zeros(len(labels))
    for arr, name, col in [
        (b_sub, "20-120Hz 超低频(手机喇叭盲区)", "#475569"),
        (b_punch, "120-300Hz 缺失基频拳击谐波区", "#f97316"),
        (b_mid, "300-2kHz 核心中频基体", "#eab308"),
        (b_pres, "2k-6kHz 耳道敏感瞬态脆响区", "#10b981"),
        (b_air, "6k-16kHz 金属空气闪烁感", "#3b82f6"),
    ]:
        ax2.barh(y, arr, left=left, height=0.58, label=name, color=col)
        left += arr

    ax2.set_yticks(y)
    ax2.set_yticklabels(["" for _ in labels])
    ax2.set_xlim(0, 100)
    ax2.set_xlabel("A计权人耳感知声能占比 (%)", fontsize=10)
    ax2.set_title("② 人耳感知五频段能量分布 (A-Weighted：Sprint 缺乏2k-16kHz脆响与闪烁)", fontsize=11.5, fontweight="bold")
    ax2.legend(loc="lower center", bbox_to_anchor=(0.5, -0.24), ncol=2, fontsize=8.5)

    plt.tight_layout()
    fig.savefig(OUT_DIR / "01_loudness_and_bands.png", bbox_inches="tight")
    plt.close(fig)

    # Chart 2: Pitch Escalation Trajectories in the 6 Core Benchmark Videos
    fig, axes = plt.subplots(2, 3, figsize=(16, 8.5), dpi=160)
    axes_flat = axes.flatten()
    for idx, res in enumerate(core_results):
        ax = axes_flat[idx]
        pe = res["_pitched_events"]
        if pe:
            ax.scatter([e["t"] for e in pe], [e["hz"] for e in pe], s=14, color="#94a3b8", alpha=0.55, label="音调瞬态点")
        for r_idx, run in enumerate(res["top_escalations"][:3]):
            col = ["#ef4444", "#f59e0b", "#10b981"][r_idx % 3]
            ax.plot(
                run["times_s"],
                run["pitches_hz"],
                marker="o",
                 markersize=4.5,
                linewidth=2.2,
                color=col,
                label=f"{run['start_s']:.1f}s: +{run['gain_semitones']:.1f}半音 ({run['hits']}连击)",
            )
        ax.set_title(res["label"], fontsize=10, fontweight="bold")
        ax.set_xlabel("时间 (s)", fontsize=8.5)
        ax.set_ylabel("主音高频率 (Hz)", fontsize=8.5)
        ax.set_ylim(300, 3600)
        ax.grid(alpha=0.25)
        if res["top_escalations"]:
            ax.legend(loc="upper right", fontsize=7.5)

    fig.suptitle("6 大爆款原片实测：连续触发事件音高爬升（Pitch Escalation）轨迹提取", fontsize=13, fontweight="bold")
    plt.tight_layout()
    fig.savefig(OUT_DIR / "02_pitch_escalation_tracks.png", bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    core_results = []
    for label, fname in CORE_VIDEOS:
        res = analyze_file(label, VIDEOS_DIR / fname, is_video=True)
        core_results.append(res)
        print(
            f"[CORE] {fname:48} | LUFS={res['lufs_i']} | ActRMS={res['active_rms_dbfs']}dB | "
            f"Peak={res['sample_peak_dbfs']}dB | BPM={res['bpm']} | Onsets/s={res['onsets_per_sec']} | "
            f"120-300Hz={res['punch_120_300_pct']}% | 2k-6k={res['presence_2k_6k_pct']}% | 6k+={res['air_6k_16k_pct']}% | "
            f"EscRuns={res['escalation_run_count']}"
        )

    bonus_results = []
    for label, fname in BONUS_CN_VIDEOS:
        p = VIDEOS_DIR / fname
        if p.exists():
            res = analyze_file(label, p, is_video=True)
            bonus_results.append(res)
            print(f"[CN  ] {fname:48} | LUFS={res['lufs_i']} | ActRMS={res['active_rms_dbfs']}dB | BPM={res['bpm']}")

    sprint_results = []
    for mp3 in sorted(SPRINT_ASSETS.glob("*.mp3")):
        res = analyze_file(f"sprint/{mp3.name}", mp3, is_video=False)
        sprint_results.append(res)
        print(
            f"[MP3 ] {mp3.name:16} ({res['size_bytes']:6d} B, {res['duration_s']:5.2f}s) | "
            f"LUFS={res['lufs_i']} | ActRMS={res['active_rms_dbfs']}dB | Peak={res['sample_peak_dbfs']}dB | "
            f"120-300Hz={res['punch_120_300_pct']}% | 2k-6k={res['presence_2k_6k_pct']}% | 6k+={res['air_6k_16k_pct']}%"
        )

    render_charts(core_results, sprint_results)

    # Strip internal _pitched_events before saving JSON
    clean_core = [{k: v for k, v in r.items() if not k.startswith("_")} for r in core_results]
    clean_bonus = [{k: v for k, v in r.items() if not k.startswith("_")} for r in bonus_results]
    clean_sprint = [{k: v for k, v in r.items() if not k.startswith("_")} for r in sprint_results]

    payload = {
        "sample_rate_hz": SR,
        "core_6_benchmarks": clean_core,
        "bonus_cn_benchmarks": clean_bonus,
        "sprint_existing_mp3s": clean_sprint,
    }
    (OUT_DIR / "benchmark_metrics.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nSaved JSON and PNG charts to {OUT_DIR}")


if __name__ == "__main__":
    main()
