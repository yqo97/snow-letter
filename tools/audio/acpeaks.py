"""Print autocorrelation tempo peaks for source windows (exploration helper)."""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import decode_mono, onset_envelope, source_path

key = sys.argv[1]
for ab in sys.argv[2:]:
    a, b = map(float, ab.split("-"))
    y = decode_mono(source_path(key), 22050, start=max(0, a - 1.0), dur=(b - a) + 2.0)
    off = max(0, a - 1.0)
    oe = onset_envelope(y, 22050, nfft=2048, hop=220)
    t = oe["t"] + off
    m = (t >= a) & (t <= b)
    x = oe["flux"][m] - oe["flux"][m].mean()
    ac = np.correlate(x, x, "full")[len(x) - 1:]
    ac = ac / ac[0]
    dt = 0.01
    lags = np.arange(15, 150)
    pk = [l for l in lags if (l in (15, 149) or (ac[l] >= ac[l - 1] and ac[l] >= ac[l + 1]))]
    pk = sorted(pk, key=lambda l: -ac[l])[:9]
    print(f"{a}-{b}: " + ", ".join(f"{l*dt:.3f}s({60/(l*dt):.1f}bpm,ac={ac[l]:.3f})" for l in pk))
