"""Measure integrated loudness / true peak / sample stats of candidate source windows."""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import FFMPEG, decode_stereo, source_path

WINDOWS = [
    ("tier1", 138.0, 164.3), ("tier1", 78.0, 104.0),
    ("tier2", 180.25, 209.0), ("tier2", 88.3, 114.5),
    ("tier3", 27.5, 57.0), ("tier3", 120.0, 150.0),
    ("golden", 42.4, 90.5), ("golden", 162.0, 186.3), ("golden", 166.4, 188.6), ("golden", 117.8, 142.0),
]


def measure(path, a, b):
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-ss", f"{a}", "-t", f"{b-a}", "-i", str(path),
                        "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    txt = p.stderr
    tail = txt[txt.rfind("Summary:"):]
    I = re.search(r"I:\s*(-?[\d.]+)\s*LUFS", tail)
    LRA = re.search(r"LRA:\s*(-?[\d.]+)\s*LU", tail)
    TP = re.search(r"Peak:\s*(-?[\d.]+)\s*dBFS", tail)
    return (float(I.group(1)) if I else None, float(LRA.group(1)) if LRA else None, float(TP.group(1)) if TP else None)


if __name__ == "__main__":
    for key, a, b in WINDOWS:
        I, LRA, TP = measure(source_path(key), a, b)
        x = decode_stereo(source_path(key), 44100)[:, int(a * 44100): int(b * 44100)]
        mx = float(np.abs(x).max())
        clip = float((np.abs(x) > 0.999).mean() * 100)
        rms = float(10 * np.log10(np.mean(x ** 2) + 1e-12))
        print(f"{key:6s} {a:7.2f}-{b:7.2f} ({b-a:5.1f}s): I={I} LUFS  LRA={LRA}  TP={TP} dBFS | rms={rms:.1f} dBFS samplePeak={20*np.log10(mx+1e-12):.2f} dBFS nearClip={clip:.3f}%")
