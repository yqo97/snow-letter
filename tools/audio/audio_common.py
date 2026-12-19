"""Shared helpers for the snow-confess audio pipeline.

Only numpy + Pillow + the system ffmpeg/ffprobe are required.
All paths are resolved from this file so the scripts are reproducible from
any working directory (UTF-8 safe for the Chinese source filenames).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent                      # snow-confess/
SITE_AUDIO = ROOT / "site" / "assets" / "audio"
ANALYSIS = HERE / "analysis"
DOCS = ROOT / "docs"
MUSIC_DIR = Path(os.environ.get("SNOW_MUSIC_DIR", r"G:\MUSIC2"))

# --- tools -----------------------------------------------------------------
_DEFAULT_FF = r"C:\Users\YQ\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe"


def _find_tool(name: str) -> str:
    env = os.environ.get("SNOW_" + name.upper())
    if env and Path(env).exists():
        return env
    on_path = shutil.which(name)
    if on_path:
        return on_path
    guess = _DEFAULT_FF.replace("ffmpeg.exe", name + ".exe")
    if Path(guess).exists():
        return guess
    raise FileNotFoundError(f"{name} not found on PATH")


FFMPEG = _find_tool("ffmpeg")
FFPROBE = _find_tool("ffprobe")

# --- sources ---------------------------------------------------------------
SOURCES = {
    "tier1": "Cécile Corbel、DAISHI DANCE - Take Me Hand.mp3",
    "tier2": "The Chainsmokers、Halsey - Closer.mp3",
    "tier3": "YOASOBI - 群青.mp3",
    "golden": "JVKE - golden hour.mp3",
}
SOURCE_LABEL = {
    "tier1": "Cécile Corbel、DAISHI DANCE《Take Me Hand》",
    "tier2": "The Chainsmokers、Halsey《Closer》",
    "tier3": "YOASOBI《群青》",
    "golden": "JVKE《golden hour》",
}


def source_path(key: str) -> Path:
    p = MUSIC_DIR / SOURCES[key]
    if not p.exists():
        raise FileNotFoundError(p)
    return p


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, **kw)


def probe(path) -> dict:
    """ffprobe a file -> flat dict (duration, bitrate, stream info)."""
    out = subprocess.run(
        [FFPROBE, "-v", "error", "-show_entries",
         "format=duration,bit_rate,size,format_name:stream=codec_name,sample_rate,channels,bit_rate,channel_layout",
         "-of", "json", str(path)],
        check=True, capture_output=True).stdout.decode("utf-8")
    d = json.loads(out)
    fmt = d.get("format", {})
    st = next((s for s in d.get("streams", []) if s.get("codec_name") == "mp3"), d.get("streams", [{}])[0])
    return {
        "duration": float(fmt.get("duration", 0)),
        "sizeBytes": int(fmt.get("size", os.path.getsize(path))),
        "bitRate": int(fmt.get("bit_rate", 0)),
        "codec": st.get("codec_name"),
        "sampleRate": int(st.get("sample_rate", 0)),
        "channels": int(st.get("channels", 0)),
        "channelLayout": st.get("channel_layout"),
        "streamBitRate": int(st.get("bit_rate", 0) or 0),
    }


def decode_mono(path, sr=22050, start=None, dur=None) -> np.ndarray:
    cmd = [FFMPEG, "-v", "error", "-nostdin"]
    if start is not None:
        cmd += ["-ss", f"{start:.6f}"]
    if dur is not None:
        cmd += ["-t", f"{dur:.6f}"]
    cmd += ["-i", str(path), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def decode_stereo(path, sr=44100) -> np.ndarray:
    """Decode to float32 stereo, shape (2, n)."""
    cmd = [FFMPEG, "-v", "error", "-nostdin", "-i", str(path),
           "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()


# --- analysis --------------------------------------------------------------
def stft_mag(y: np.ndarray, sr: int, nfft: int = 2048, hop: int = 220) -> np.ndarray:
    """Magnitude STFT, shape (frames, nfft//2+1). Frame k centred at k*hop."""
    y = np.asarray(y, dtype=np.float32)
    pad = nfft // 2
    yp = np.pad(y, (pad, pad + hop), mode="constant")
    n_frames = 1 + (len(y) + hop - 1) // hop
    idx = np.arange(nfft)[None, :] + hop * np.arange(n_frames)[:, None]
    frames = yp[idx] * np.hanning(nfft).astype(np.float32)
    return np.abs(np.fft.rfft(frames, axis=1)).astype(np.float32)


def rms_db(y: np.ndarray, sr: int, hop_s: float = 0.05, smooth_s: float = 0.0):
    """Short-time RMS in dBFS. Returns (times_at_frame_start, db)."""
    hop = max(1, int(round(hop_s * sr)))
    n = len(y) // hop
    if n == 0:
        return np.zeros(0), np.zeros(0)
    fr = y[: n * hop].reshape(n, hop).astype(np.float64)
    p = (fr ** 2).mean(axis=1)
    if smooth_s > 0:
        k = max(1, int(round(smooth_s / hop_s)))
        p = np.convolve(p, np.ones(k) / k, mode="same")
    db = 10 * np.log10(p + 1e-12)
    t = (np.arange(n) + 0.5) * hop_s
    return t, db


def onset_envelope(y: np.ndarray, sr: int, nfft: int = 2048, hop: int = 220):
    """Spectral-flux onset strength (log-magnitude, positive diff), plus band curves.

    Returns dict: t (frame centres, s), flux (normalised 0..1), low_db, mid_db, high_db
    """
    S = stft_mag(y, sr, nfft=nfft, hop=hop)
    eps = 1e-6
    logS = np.log1p(50.0 * S)
    diff = np.diff(logS, axis=0)
    diff = np.maximum(diff, 0)
    flux = diff.mean(axis=1)
    flux = np.concatenate([[0.0], flux])
    # light smoothing (3 frames = 30 ms) for peak picking
    k = np.array([0.25, 0.5, 0.25], dtype=np.float32)
    flux_s = np.convolve(flux, k, mode="same")
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    bands = {
        "low": (freqs >= 30) & (freqs < 160),      # kick / bass
        "mid": (freqs >= 160) & (freqs < 2000),    # vocal / chords
        "high": (freqs >= 2000) & (freqs < 9000),  # hats / air
    }
    out = {"t": (np.arange(len(flux)) * hop + nfft // 2) / sr}
    out["flux_raw"] = flux
    out["flux"] = flux_s
    mx = float(flux_s.max()) or 1.0
    out["flux_norm"] = flux_s / mx
    for name, m in bands.items():
        e = (S[:, m] ** 2).sum(axis=1)
        db = 10 * np.log10(e + 1e-9)
        out[name + "_db"] = np.concatenate([[db[0]], db])[: len(flux)] if len(db) == len(flux) - 1 else db[: len(flux)]
    return out


def pick_peaks(x: np.ndarray, min_distance: int, threshold: float | None = None):
    """Simple greedy local-maximum picker. Returns indices sorted by time."""
    x = np.asarray(x)
    if len(x) < 3:
        return np.array([], dtype=int)
    cand = np.where((x[1:-1] > x[:-2]) & (x[1:-1] >= x[2:]))[0] + 1
    if threshold is None:
        threshold = float(np.percentile(x, 60))
    cand = cand[x[cand] >= threshold]
    order = cand[np.argsort(-x[cand])]
    taken = np.zeros(len(x), dtype=bool)
    keep = []
    for i in order:
        if taken[max(0, i - min_distance): i + min_distance + 1].any():
            continue
        keep.append(i)
        taken[i] = True
    return np.array(sorted(keep), dtype=int)


def moving_avg(x, k: int):
    k = max(1, int(k))
    if k == 1:
        return x
    return np.convolve(x, np.ones(k) / k, mode="same")


def estimate_tempo(flux: np.ndarray, t: np.ndarray, bpm_lo=60, bpm_hi=180):
    """Autocorrelation tempo estimate from onset envelope. Returns (bpm, period_s, score)."""
    x = flux - flux.mean()
    ac = np.correlate(x, x, mode="full")[len(x) - 1:]
    dt = float(t[1] - t[0])
    lags = np.arange(int(round(60.0 / bpm_hi / dt)), int(round(60.0 / bpm_lo / dt)) + 1)
    if len(lags) == 0:
        return None
    # compensate for 1/lag bias a little
    vals = ac[lags] / (len(x) - lags)
    best = int(lags[np.argmax(vals)])
    # parabolic refine
    if 1 <= best < len(ac) - 1:
        a, b, c = ac[best - 1], ac[best], ac[best + 1]
        denom = (a - 2 * b + c)
        delta = 0.5 * (a - c) / denom if abs(denom) > 1e-12 else 0.0
    else:
        delta = 0.0
    period = (best + delta) * dt
    return 60.0 / period, period, float(vals.max())


def db(x):
    return float(10 * np.log10(np.mean(np.square(x)) + 1e-12))


def write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    print("ffmpeg:", FFMPEG)
    print("ffprobe:", FFPROBE)
    print("root:", ROOT)
    print("music:", MUSIC_DIR)
