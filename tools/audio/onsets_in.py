"""List onset peaks (spectral flux) + low-band strength inside a source window.

Usage: python tools/audio/onsets_in.py <key> <start> <end> [min_strength=0.25] [min_gap_s=0.12]
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import decode_mono, onset_envelope, pick_peaks, source_path

SR = 22050


def main():
    key, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    min_s = float(sys.argv[4]) if len(sys.argv) > 4 else 0.25
    gap = float(sys.argv[5]) if len(sys.argv) > 5 else 0.12
    y = decode_mono(source_path(key), SR, start=max(0, a - 0.3), dur=(b - a) + 0.6)
    off = max(0, a - 0.3)
    oe = onset_envelope(y, SR, nfft=2048, hop=220)
    t = oe["t"] + off
    flux = oe["flux_norm"]
    m = (t >= a) & (t <= b)
    idx = np.where(m)[0]
    pk = pick_peaks(flux[idx], min_distance=max(1, int(gap / 0.01)), threshold=min_s)
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"# onset peaks {key} {a:.2f}-{b:.2f} (strength>={min_s}, gap {gap}s): t | flux | low(dB)")
    for p in pk:
        i = idx[p]
        print(f"{t[i]:9.3f} | {flux[i]:.2f} | {oe['low_db'][i]:5.1f}")


if __name__ == "__main__":
    main()
