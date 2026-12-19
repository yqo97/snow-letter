"""Independent acceptance checks for the snow-confess audio deliverables.

Run after build_audio.py:   python tools/audio/verify_audio.py
Exit code 0 = all checks passed. Re-measures the shipped MP3 files with
ffprobe / ffmpeg ebur128 and re-runs onset detection on decoded audio, so it
does not trust build_audio.py's numbers.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import (FFMPEG, ROOT, SITE_AUDIO, decode_mono, moving_avg,
                          onset_envelope, probe, rms_db)

MANIFEST = SITE_AUDIO / "manifest.json"
ORDER = ["tier1", "tier2", "tier3", "arrival", "finale"]

fails = []
warns = []


def check(cond, msg):
    if cond:
        print("  PASS  " + msg)
    else:
        print("  FAIL  " + msg)
        fails.append(msg)


def measure(path):
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    tail = p.stderr[p.stderr.rfind("Summary:"):]
    def g(pat):
        m = re.search(pat, tail)
        return float(m.group(1)) if m else None
    return g(r"I:\s*(-?[\d.]+)\s*LUFS"), g(r"LRA:\s*(-?[\d.]+)\s*LU"), g(r"Peak:\s*(-?[\d.]+)\s*dBFS")


def flux_peak_near(t, flux, expected, half):
    m = (t >= expected - half) & (t <= expected + half)
    i = np.argmax(flux[m])
    return float(t[m][i]), float(flux[m][i])


def main():
    print("== manifest ==")
    check(MANIFEST.exists(), f"manifest exists: {MANIFEST}")
    m = json.loads(MANIFEST.read_text(encoding="utf-8"))
    tr = m.get("tracks", {})
    for k in ORDER:
        check(k in tr, f"tracks.{k} present")
    check(m.get("basePath") == "assets/audio/", "basePath == assets/audio/")

    print("== files / ffprobe / loudness ==")
    total = 0
    meas = {}
    for k in ORDER:
        t = tr[k]
        f = SITE_AUDIO / t["file"]
        check(f.exists(), f"{t['file']} exists")
        check((ROOT / "site" / t["url"]).resolve() == f.resolve(), f"{k}.url -> {t['url']} resolves to the file")
        pr = probe(f)
        mI, mLRA, mTP = measure(f)
        meas[k] = (mI, mLRA, mTP)
        total += f.stat().st_size
        check(pr["codec"] == "mp3", f"{k}: codec mp3 ({pr['codec']})")
        check(pr["sampleRate"] == 44100, f"{k}: 44100 Hz ({pr['sampleRate']})")
        check(pr["channels"] == 2, f"{k}: stereo ({pr['channels']} ch)")
        check(180 <= pr["bitRate"] / 1000 <= 200, f"{k}: bitrate ~192 kbps ({pr['bitRate']/1000:.1f})")
        check(abs(pr["duration"] - t["duration"]) <= 0.06, f"{k}: ffprobe duration {pr['duration']:.3f}s vs manifest {t['duration']:.3f}s")
        check(abs(pr["duration"] - t["editDuration"]) <= 0.06, f"{k}: duration ≈ edit window {t['editDuration']:.2f}s")
        check(abs(pr["sizeBytes"] - t["sizeBytes"]) <= 8, f"{k}: sizeBytes matches disk ({pr['sizeBytes']})")
        check(mI is not None and abs(mI - t["integratedLUFS"]) <= 0.15, f"{k}: integrated {mI} LUFS vs manifest {t['integratedLUFS']} (Δ≤0.15)")
        check(mTP is not None and mTP <= -1.0, f"{k}: true peak {mTP} dBTP ≤ -1.0")
        check(abs(mTP - t["truePeakDb"]) <= 0.25, f"{k}: truePeak manifest {t['truePeakDb']} vs measured {mTP}")
        print(f"        [{k}] dur={pr['duration']:.3f}s  {pr['bitRate']/1000:.1f}kbps  I={mI} LUFS  LRA={mLRA}  TP={mTP} dBTP  {pr['sizeBytes']/1024:.0f} KB")

    check(total <= 18 * 1024 * 1024, f"total audio payload {total/1048576:.2f} MB ≤ 18 MB")
    # loudness progression + no jumps
    check(meas["tier1"][0] < meas["tier2"][0] < meas["tier3"][0], "tier loudness rises: tier1 < tier2 < tier3")
    check(abs(meas["tier2"][0] - meas["tier1"][0]) <= 2.0 and abs(meas["tier3"][0] - meas["tier2"][0]) <= 2.0,
          "tier steps ≤ 2.0 LU (no volume jump)")
    check(abs(meas["arrival"][0] - meas["tier1"][0]) <= 1.0, "arrival sits in the same band as tier1 (±1 LU)")
    check(abs(meas["finale"][0] - meas["tier3"][0]) <= 1.0, "finale sits in the same band as tier3 (±1 LU)")
    check(max(v[0] for v in meas.values()) - min(v[0] for v in meas.values()) <= 3.0, "all five tracks inside a 3 LU window")
    check(all(v[2] <= -1.0 for v in meas.values()), "all true peaks ≤ -1 dBTP")

    print("== timeline / manifest constraints ==")
    for k in ["tier1", "tier2", "tier3"]:
        t = tr[k]
        check(11.4 <= t["drop"] <= 13.2, f"{k}: drop {t['drop']} ∈ [11.4, 13.2]")
        check(18.4 <= 6.8 + t["drop"] <= 20.0, f"{k}: 6.8 + drop = {6.8 + t['drop']:.2f} ∈ [18.4, 20.0]")
        check(t["editDuration"] - t["drop"] >= 8.0, f"{k}: post-drop tail {t['editDuration']-t['drop']:.2f}s ≥ 8s")
        check(t["sourceStart"] < t["sourceDrop"] < t["sourceEnd"], f"{k}: sourceStart < sourceDrop < sourceEnd")
        check(abs((t["sourceDrop"] - t["sourceStart"]) - t["drop"]) <= 0.002, f"{k}: drop == sourceDrop-sourceStart")
        check(t["fadeOutStart"] <= t["editDuration"] - 0.5, f"{k}: fade-out starts at {t['fadeOutStart']} (after drop)")

    a = tr["arrival"]
    check(45 <= a["duration"] <= 60, f"arrival duration {a['duration']:.2f}s ∈ [45, 60]")
    check(2.6 <= a["bloom"] <= 4.2, f"arrival bloom {a['bloom']} ∈ [2.6, 4.2]")
    check(a["hush"] < a["bloom"] and a["hush"] >= 1.8, f"arrival hush {a['hush']} ∈ [1.8, bloom)")
    check(abs(a["bloom"] - 3.8) <= 0.05, "arrival bloom aligns with the 3.8 s snow transition")
    check(abs((a["sourceBloom"] - a["sourceStart"]) - a["bloom"]) <= 0.002, "arrival bloom == sourceBloom-sourceStart")
    check(a["bloom"] + 8 < a["duration"], "arrival continues ≥8s after bloom")
    check(abs(a["loopStart"] - a["bloom"]) <= 0.001 and a["loopEnd"] <= a["duration"] + 0.001, "arrival loopStart/loopEnd valid")
    check(a["sourceEnd"] <= 209.26, "arrival sourceEnd inside source")

    f = tr["finale"]
    rb = f["revealBeats"]
    check(18 <= f["duration"] <= 24, f"finale duration {f['duration']:.2f}s ∈ [18, 24]")
    check(len(rb) == 4 and all(rb[i] < rb[i + 1] for i in range(3)), f"revealBeats strictly increasing: {rb}")
    check(rb[0] >= 0.45, f"t1 {rb[0]} ≥ 0.45")
    g1, g2, g3 = rb[1] - rb[0], rb[2] - rb[1], rb[3] - rb[2]
    check(0.8 <= g1 <= 1.3, f"gap 1→2 = {g1:.3f}s ∈ [0.8, 1.3]")
    check(0.8 <= g2 <= 1.3, f"gap 2→3 = {g2:.3f}s ∈ [0.8, 1.3]")
    check(1.2 <= g3 <= 1.8, f"gap 3→4 = {g3:.3f}s ∈ [1.2, 1.8]")
    check(f["editDuration"] - rb[3] >= 8.0, f"finale continues {f['editDuration']-rb[3]:.2f}s after 仅你可见 (≥8s)")
    check(f["revealWords"] == ["我", "喜欢", "你", "仅你可见"], "revealWords order")
    check(all(abs(rb[i] - (f["revealSourceTimes"][i] - f["sourceStart"])) <= 0.002 for i in range(4)), "revealBeats == revealSourceTimes - sourceStart")
    check(f["hit"] <= 0.15 and f["sourceHit"] == round(f["sourceStart"] + f["hit"], 3), "finale hit recorded at the opening downbeat")

    print("== onset / energy re-verification on decoded shipped MP3s ==")
    for k in ORDER:
        t = tr[k]
        mp3 = SITE_AUDIO / t["file"]
        y = decode_mono(mp3, 22050)
        oe = onset_envelope(y, 22050, nfft=2048, hop=220)
        tt, edb = rms_db(y, 22050, hop_s=0.01, smooth_s=0.02)
        flux = moving_avg(oe["flux_norm"].astype(np.float64), 3)
        T = len(y) / 22050
        if k in ("tier1", "tier2", "tier3"):
            det, val = flux_peak_near(oe["t"], flux, t["drop"], 0.10)
            check(abs(det - t["drop"]) <= 0.03, f"{k}: drop flux peak on final MP3 at {det:.3f}s (Δ {det-t['drop']:+.3f})")
            pre = 10 * np.log10(np.mean(10 ** (edb[(tt >= t["drop"] - 1.5) & (tt < t["drop"] - 0.05)] / 10)) + 1e-12)
            post = 10 * np.log10(np.mean(10 ** (edb[(tt >= t["drop"] + 0.05) & (tt < t["drop"] + 1.05)] / 10)) + 1e-12)
            check(post - pre >= 2.0, f"{k}: RMS after − before drop = {post-pre:+.1f} dB (>{2.0})")
            if k == "tier3":
                det2, _ = flux_peak_near(oe["t"], flux, t["accent"], 0.10)
                check(abs(det2 - t["accent"]) <= 0.03, f"tier3: secondary accent flux peak at {det2:.3f}s (Δ {det2-t['accent']:+.3f})")
        elif k == "arrival":
            # main RMS surge within ±60 ms of bloom
            i0 = np.where((tt >= t["bloom"] - 0.06) & (tt <= t["bloom"] + 0.06))[0]
            best = max(((edb[np.searchsorted(tt, tt[i] + 0.04)] - edb[i]), tt[i]) for i in i0)
            check(abs(best[1] - t["bloom"]) <= 0.03, f"arrival: 40ms RMS surge at {best[1]:.3f}s ({best[0]:+.1f} dB) Δ {best[1]-t['bloom']:+.3f}")
            det, _ = flux_peak_near(oe["t"], flux, t["bloom"], 0.04)
            check(abs(det - t["bloom"]) <= 0.03, f"arrival: flux peak at {det:.3f}s (Δ {det-t['bloom']:+.3f})")
            # hush is really quiet before the bloom
            mh = (tt >= t["hushTrough"] - 0.03) & (tt <= t["hushTrough"] + 0.03)
            trough_db = 10 * np.log10(np.mean(10 ** (edb[mh] / 10)) + 1e-12)
            check(trough_db <= -35, f"arrival: hush trough {trough_db:.1f} dBFS around {t['hushTrough']}s (≤ -35)")
            # sanity: bloom is loud
            post = 10 * np.log10(np.mean(10 ** (edb[(tt >= t["bloom"] + 0.02) & (tt < t["bloom"] + 0.42)] / 10)) + 1e-12)
            check(post >= -25, f"arrival: post-bloom RMS {post:.1f} dBFS (≥ -25)")
        elif k == "finale":
            offs = []
            for i, b in enumerate(rb):
                det, val = flux_peak_near(oe["t"], flux, b, 0.08)
                offs.append(det - b)
                check(abs(det - b) <= 0.03, f"finale: reveal[{i}] '{f['revealWords'][i]}' flux peak {det:.3f}s (Δ {det-b:+.3f})")
            # 4th reveal is a real accent: RMS in the 60 ms after it vs 300 ms before it
            b4 = rb[3]
            after = 10 * np.log10(np.mean(10 ** (edb[(tt >= b4) & (tt < b4 + 0.07)] / 10)) + 1e-12)
            before = 10 * np.log10(np.mean(10 ** (edb[(tt >= b4 - 0.30) & (tt < b4 - 0.03)] / 10)) + 1e-12)
            check(after - before >= 3.0, f"finale: 4th reveal accent jumps {after-before:+.1f} dB (≥ +3 dB) at {b4}s")
            det_hit, _ = flux_peak_near(oe["t"], flux, t["hit"], 0.10)
            check(abs(det_hit - t["hit"]) <= 0.03, f"finale: opening hit flux peak {det_hit:.3f}s (Δ {det_hit-t['hit']:+.3f})")
            check(abs(T - f["duration"]) <= 0.06, f"finale decoded duration {T:.3f}s matches manifest")

    print("== edge safety (click guards) / fades ==")
    for k in ORDER:
        t = tr[k]
        y = decode_mono(SITE_AUDIO / t["file"], 22050)
        head = 20 * np.log10(np.sqrt(np.mean(y[: int(0.004 * 22050)] ** 2)) + 1e-12)
        tail = 20 * np.log10(np.sqrt(np.mean(y[-int(0.06 * 22050):] ** 2)) + 1e-12)
        peak = 20 * np.log10(np.abs(y).max() + 1e-12)
        check(head <= -35, f"{k}: first 4 ms RMS {head:.1f} dBFS (≤ -35, soft fade-in edge)")
        check(tail <= -30, f"{k}: last 60 ms RMS {tail:.1f} dBFS (≤ -30, soft fade-out edge)")
        check(peak <= -2.0, f"{k}: decoded mono sample peak {peak:.1f} dBFS (≤ -2, no clipping)")
        check(t["fadeIn"] >= 0.02 and t["fadeIn"] <= 0.30, f"{k}: fade-in {t['fadeIn']*1000:.0f} ms")
        check(t["fadeOut"] >= 1.0, f"{k}: fade-out {t['fadeOut']:.1f} s")

    print("\n== SUMMARY ==")
    print(f"  {len(fails)} failed checks, total payload {total/1048576:.2f} MB")
    if fails:
        print("FAILED:")
        for x in fails:
            print("   -", x)
        sys.exit(1)
    print("  ALL CHECKS PASSED")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
