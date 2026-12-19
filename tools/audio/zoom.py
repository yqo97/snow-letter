"""Fine 20 ms zoom on RMS / low-band / flux for a short source window.

Usage: python tools/audio/zoom.py <key> <start> <end> [step=0.02]
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import decode_mono, onset_envelope, rms_db, source_path

SR = 22050


def main():
    key, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    step = float(sys.argv[4]) if len(sys.argv) > 4 else 0.02
    y = decode_mono(source_path(key), SR, start=max(0, a - 0.4), dur=(b - a) + 0.8)
    off = max(0, a - 0.4)
    oe = onset_envelope(y, SR, nfft=2048, hop=220)
    tt, edb = rms_db(y, SR, hop_s=0.01, smooth_s=0.02)
    tt = tt + off
    t = oe["t"] + off
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"# {key} {a:.2f}-{b:.2f} (step {step*1000:.0f} ms): t | rms(dB) | low | mid | high | flux")
    x = a
    while x < b - 1e-9:
        m = (tt >= x) & (tt < x + step)
        me = (t >= x - 0.01) & (t < x + step - 0.01)
        rms = 10 * np.log10(np.mean(10 ** (edb[m] / 10)) + 1e-12) if m.any() else float("nan")
        lo = np.mean(oe["low_db"][me]) if me.any() else float("nan")
        mi = np.mean(oe["mid_db"][me]) if me.any() else float("nan")
        hi = np.mean(oe["high_db"][me]) if me.any() else float("nan")
        fl = float(np.max(oe["flux_norm"][me])) if me.any() else float("nan")
        bar = "#" * int(max(0, (rms + 45) / 1.5))
        print(f"{x:8.2f} | {rms:6.1f} | {lo:5.1f} | {mi:5.1f} | {hi:5.1f} | {fl:.2f} {bar}")
        x += step


if __name__ == "__main__":
    main()
