"""Fit a beat grid (period + phase) to an onset envelope inside a source window.

Usage: python tools/audio/beatgrid.py <key> <start> <end> [bpm_min=60] [bpm_max=180]

Prints the fitted period, phase, beat times with flux/low-band/RMS, and the
mean accent strength folded by beat index modulo 4 (to locate the downbeat).
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import decode_mono, onset_envelope, rms_db, source_path

SR = 22050
DT = 0.01


def grid_score(flux, t, a, b, period, ph):
    grid = a + ph + np.arange(max(0, int((b - a - ph) / period)) + 1) * period
    idx = np.clip(np.round((grid - t[0]) / DT).astype(int), 0, len(flux) - 1)
    return float(flux[idx].sum()), grid


def main():
    key, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    lo = float(sys.argv[4]) if len(sys.argv) > 4 else 60
    hi = float(sys.argv[5]) if len(sys.argv) > 5 else 180
    y = decode_mono(source_path(key), SR, start=max(0, a - 1.0), dur=(b - a) + 2.0)
    off = max(0, a - 1.0)
    oe = onset_envelope(y, SR, nfft=2048, hop=220)
    t = oe["t"] + off
    flux = oe["flux_norm"]
    tt, edb = rms_db(y, SR, hop_s=0.01, smooth_s=0.02)
    tt = tt + off
    m = (t >= a) & (t <= b)
    x = flux[m] - flux[m].mean()
    ac = np.correlate(x, x, mode="full")[len(x) - 1:]
    lag_lo = max(2, int(round(60.0 / hi / DT)))
    lag_hi = int(round(60.0 / lo / DT))
    # candidate lags: local maxima of ac inside range
    cand = [l for l in range(lag_lo, lag_hi + 1) if ac[l] >= ac[l - 1] and ac[l] >= ac[l + 1]]
    cand = sorted(cand, key=lambda l: -ac[l])[:8]
    best = None
    # coarse period sweep using integer-sample folding
    for lag in range(lag_lo, lag_hi + 1):
        period = lag * DT
        bestph = None
        for ph in np.arange(0, period, DT):
            s, _ = grid_score(flux, t, a, b, period, ph)
            if bestph is None or s > bestph[0]:
                bestph = (s, ph)
        if best is None or bestph[0] > best[0]:
            best = (bestph[0], period, bestph[1])
    s, period, ph = best
    # refine period & phase on a fine grid
    for _ in range(3):
        improved = False
        for dp in (-0.004, -0.002, -0.001, -0.0005, -0.0002, -0.0001, 0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.004):
            p2 = period + dp
            if p2 <= 0.2:
                continue
            for dph in (-0.004, -0.002, -0.001, -0.0005, 0, 0.0005, 0.001, 0.002, 0.004):
                s2, _ = grid_score(flux, t, a, b, p2, ph + dph)
                if s2 > s + 1e-9:
                    s, period, ph, improved = s2, p2, ph + dph, True
        if not improved:
            break
    ph = ph % period
    s, grid = grid_score(flux, t, a, b, period, ph)
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"# beat grid {key} {a}-{b}: period={period:.4f}s  bpm={60/period:.2f}  phase={ph:.3f}  score={s:.1f}")
    acc = np.zeros(4)
    acc_low = np.zeros(4)
    for k, gt in enumerate(grid):
        idx = int(round((gt - t[0]) / DT))
        i0, i1 = max(0, idx - 3), min(len(flux), idx + 4)
        mg = (tt >= gt - 0.03) & (tt < gt + 0.25)
        rms = 10 * np.log10(np.mean(10 ** (edb[mg] / 10)) + 1e-12) if mg.any() else float("nan")
        seg = oe["low_db"][max(0, idx - 1): idx + 4]
        low = float(np.max(seg)) if len(seg) else float("nan")
        acc[k % 4] += flux[i0:i1].max()
        acc_low[k % 4] += low
        print(f"  k={k:2d}  t={gt:8.3f}  flux={flux[i0:i1].max():.2f}  low={low:5.1f}  rms={rms:6.1f}")
    print("  folded accent by beat mod 4 (flux / low):",
          " | ".join(f"{k}: {acc[k]:.2f}/{acc_low[k]:.1f}" for k in range(4)))
    print(f"  => strongest 4-beat slot (flux): {int(np.argmax(acc))}; (low): {int(np.argmax(acc_low))}")


if __name__ == "__main__":
    main()
