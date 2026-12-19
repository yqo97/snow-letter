"""Pass 1 — map the four source songs: energy, band energy, onsets, tempo.

Outputs:
  tools/audio/analysis/source_<key>.json   (10 ms onset curve + 50 ms energy curve + peaks)
  tools/audio/analysis/source_summary.txt  (human readable; also printed)

Usage:  python tools/audio/analyze_sources.py [tier1 tier2 tier3 golden]
"""
from __future__ import annotations

import sys
import time

import numpy as np

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from audio_common import (ANALYSIS, SOURCE_LABEL, decode_mono, estimate_tempo,
                          moving_avg, onset_envelope, pick_peaks, rms_db,
                          source_path, write_json)

SR = 22050


def analyse(key: str):
    t0 = time.time()
    p = source_path(key)
    y = decode_mono(p, SR)
    dur = len(y) / SR
    oe = onset_envelope(y, SR, nfft=2048, hop=220)      # 10 ms hop
    t = oe["t"]
    flux = oe["flux_norm"]
    tt, edb = rms_db(y, SR, hop_s=0.05, smooth_s=0.10)

    # tempo (global + sliding 24 s windows to catch sections with clearer pulse)
    bpm, period, score = estimate_tempo(flux, t)
    win = int(24 / 0.01)
    local = []
    for s in range(0, max(1, len(flux) - win), win // 2):
        seg = flux[s:s + win]
        if seg.std() < 1e-4:
            continue
        b, pr, sc = estimate_tempo(seg, t[: len(seg)])
        local.append({"t": round(s * 0.01, 2), "bpm": round(b, 2), "score": round(sc, 4)})

    # peaks on flux (>= 60 ms apart, above 75th percentile)
    pk = pick_peaks(flux, min_distance=6, threshold=float(np.percentile(flux, 78)))
    peaks = [{"t": round(float(t[i]), 3), "s": round(float(flux[i]), 3)} for i in pk]

    # energy rise candidates: mean(dB) after vs before, over 1.2 s windows
    cand = []
    for i in range(0, len(tt), 2):
        tc = float(tt[i])
        a = edb[(tt >= tc - 1.6) & (tt < tc - 0.2)]
        b = edb[(tt >= tc + 0.15) & (tt < tc + 1.55)]
        c = edb[(tt >= tc + 1.6) & (tt < tc + 3.6)]
        if len(a) < 4 or len(b) < 4 or len(c) < 4:
            continue
        pa, pb, pc = 10 ** (a.mean() / 10), 10 ** (b.mean() / 10), 10 ** (c.mean() / 10)
        cand.append((float(tc), float(10 * np.log10((pb + 1e-12) / (pa + 1e-12))), float(10 * np.log10((pc + 1e-12) / (pa + 1e-12)))))
    cand = np.array(cand)
    top = []
    order = np.argsort(-cand[:, 1])
    used = np.zeros(len(cand), dtype=bool)
    for j in order:
        tc = cand[j, 0]
        if used[np.abs(cand[:, 0] - tc) < 2.5].any():
            continue
        used[np.abs(cand[:, 0] - tc) < 2.5] = True
        top.append({"t": round(tc, 2), "rise1_2s": round(float(cand[j, 1]), 2), "rise3_6s": round(float(cand[j, 2]), 2)})
        if len(top) >= 14:
            break

    # loudest 3 s windows (by mean power)
    pwr = 10 ** (edb / 10)
    cs = np.cumsum(np.insert(pwr, 0, 0.0))
    w = 60  # 3 s
    m3 = (cs[w:] - cs[:-w]) / w
    loud = []
    for i in np.argsort(-m3)[:400]:
        tc = float(tt[i])
        if any(abs(tc - x["t"]) < 3 for x in loud):
            continue
        loud.append({"t": round(tc, 2), "db": round(float(10 * np.log10(m3[i] + 1e-12)), 2)})
        if len(loud) >= 8:
            break

    # 1-second energy table for quick reading
    sec = []
    for s in range(0, int(np.ceil(dur))):
        m = (tt >= s) & (tt < s + 1)
        if m.any():
            sec.append(round(float(10 * np.log10(pwr[m].mean() + 1e-12)), 1))
        else:
            sec.append(None)

    out = {
        "key": key, "label": SOURCE_LABEL[key], "file": str(p), "duration": round(dur, 3),
        "sr_analysis": SR,
        "tempo_global": {"bpm": round(bpm, 2), "period_s": round(period, 4), "score": round(score, 4)},
        "tempo_local": local,
        "energy_rise_candidates": top,
        "loudest_3s": loud,
        "per_second_db": sec,
        "onset_peaks": peaks,
        "series": {
            "t_flux": [round(float(v), 3) for v in t[::2]],            # 20 ms
            "flux": [round(float(v), 3) for v in flux[::2]],
            "t_edb": [round(float(v), 3) for v in tt],
            "edb": [round(float(v), 2) for v in edb],
            "low_db": [round(float(v), 2) for v in oe["low_db"][::2]],
            "high_db": [round(float(v), 2) for v in oe["high_db"][::2]],
        },
    }
    write_json(ANALYSIS / f"source_{key}.json", out)

    lines = []
    lines.append(f"== {key} | {SOURCE_LABEL[key]} | dur {dur:.2f}s | analysed in {time.time()-t0:.1f}s")
    lines.append(f"   tempo global: {bpm:.2f} BPM (period {period:.4f}s, score {score:.4f})")
    lines.append("   local tempo: " + ", ".join(f"{x['t']:.0f}s:{x['bpm']:.1f}" for x in local[::2]))
    lines.append("   energy-rise candidates (t, +1.2s dB, +3.6s dB):")
    lines.append("     " + " | ".join(f"{x['t']:.1f}s:{x['rise1_2s']:+.1f}/{x['rise3_6s']:+.1f}" for x in top))
    lines.append("   loudest 3s windows: " + ", ".join(f"{x['t']:.1f}s({x['db']:.1f}dB)" for x in loud))
    lines.append("   per-second RMS dB:")
    for i in range(0, len(sec), 30):
        lines.append("     " + " ".join(f"{s:>5.1f}" for s in sec[i:i + 30]))
    return "\n".join(lines)


if __name__ == "__main__":
    keys = sys.argv[1:] or ["tier1", "tier2", "tier3", "golden"]
    text = "\n\n".join(analyse(k) for k in keys)
    ANALYSIS.mkdir(parents=True, exist_ok=True)
    (ANALYSIS / "source_summary.txt").write_text(text + "\n", encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(text)
