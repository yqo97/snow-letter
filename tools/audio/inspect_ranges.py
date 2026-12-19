"""Zoomed inspection: print 0.25 s grid (RMS, low/mid/high band, flux) for chosen ranges.

Usage: python tools/audio/inspect_ranges.py <key> <start> <end> [> out.txt]
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import ANALYSIS, decode_mono, onset_envelope, rms_db, source_path, write_json

SR = 22050


def main():
    key, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    y = decode_mono(source_path(key), SR, start=max(0, a - 0.5), dur=(b - a) + 1.0)
    off = max(0, a - 0.5)
    oe = onset_envelope(y, SR, nfft=2048, hop=220)
    tt, edb = rms_db(y, SR, hop_s=0.025, smooth_s=0.04)
    tt = tt + off
    t = oe["t"] + off
    step = 0.25
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"# {key} {a:.2f}-{b:.2f}: t | rms | low | mid | high | fluxMax | fluxAt")
    k = 0
    x = a
    while x < b - 1e-9:
        m = (tt >= x) & (tt < x + step)
        me = (t >= x) & (t < x + step)
        if not m.any():
            x += step
            continue
        rms = 10 * np.log10(np.mean(10 ** (edb[m] / 10)) + 1e-12)
        low = np.mean(oe["low_db"][me])
        mid = np.mean(oe["mid_db"][me])
        hi = np.mean(oe["high_db"][me])
        fl = oe["flux_norm"][me]
        j = int(np.argmax(fl))
        ft = t[me][j]
        print(f"{x:7.2f} | {rms:6.1f} | {low:6.1f} | {mid:6.1f} | {hi:6.1f} | {fl[j]:.2f} @{ft:.2f}")
        x += step


if __name__ == "__main__":
    main()
