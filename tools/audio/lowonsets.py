"""Kick / low-band onset peaks and a low-band beat-grid fit (exploration helper).

Usage: python tools/audio/lowonsets.py <key> <start> <end> [bpm_lo=60] [bpm_hi=140]
"""
from __future__ import annotations

import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import decode_mono, stft_mag, source_path

SR = 22050

key, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
lo_bpm = float(sys.argv[4]) if len(sys.argv) > 4 else 60
hi_bpm = float(sys.argv[5]) if len(sys.argv) > 5 else 140
y = decode_mono(source_path(key), SR, start=max(0, a - 1.0), dur=(b - a) + 2.0)
off = max(0, a - 1.0)
nfft, hop = 2048, 220
S = stft_mag(y, SR, nfft=nfft, hop=hop)
freqs = np.fft.rfftfreq(nfft, 1.0 / SR)
bands = {"sub": (25, 90), "kick": (40, 150), "snare": (150, 400), "all": (25, 150)}
t = off + (np.arange(S.shape[0]) * hop + nfft // 2) / SR
for name, (f1, f2) in bands.items():
    m = (freqs >= f1) & (freqs < f2)
    e = np.log1p(20.0 * S[:, m])
    d = np.maximum(np.diff(e, axis=0), 0).mean(axis=1)
    d = np.concatenate([[0.0], d])
    w = (t >= a) & (t <= b)
    dd = d[w]
    tt = t[w]
    # smooth 3 frames
    ds = np.convolve(dd, [0.25, 0.5, 0.25], mode="same")
    pk = [i for i in range(2, len(ds) - 2) if ds[i] >= ds[i - 1] and ds[i] > ds[i + 1] and ds[i] > np.percentile(ds, 80)]
    # enforce 100ms gap
    pk2 = []
    for i in sorted(pk, key=lambda i: -ds[i]):
        if all(abs(tt[i] - tt[j]) > 0.10 for j in pk2):
            pk2.append(i)
    pk2 = sorted(pk2)
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"# low-band onsets [{name}] {f1}-{f2}Hz, {key} {a}-{b}: n={len(pk2)}")
    print("  " + "  ".join(f"{tt[i]:.2f}({ds[i]/ds.max():.2f})" for i in pk2))
    # comb fit on low-band flux
    best = None
    x = ds
    for lag in range(int(60 / hi_bpm / 0.01), int(60 / lo_bpm / 0.01) + 1):
        period = lag * 0.01
        # fold
        for ph in np.arange(0, period, 0.005):
            grid = a + ph + np.arange(int((b - a - ph) / period) + 1) * period
            idx = np.clip(np.round((grid - a) / 0.01).astype(int), 0, len(x) - 1)
            sc = x[idx].sum()
            if best is None or sc > best[0]:
                best = (sc, period, ph)
    sc, period, ph = best
    grid = a + ph + np.arange(int((b - a - ph) / period) + 1) * period
    idx = np.clip(np.round((grid - a) / 0.01).astype(int), 0, len(x) - 1)
    print(f"  low-band grid: period={period:.4f}s bpm={60/period:.2f} phase={ph:.3f}")
    print("   " + " ".join(f"{g:.3f}({x[i]/ds.max():.2f})" for g, i in zip(grid, idx)))
