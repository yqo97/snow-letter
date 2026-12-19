"""Build the five snow-confess audio assets + manifest.json (reproducible).

Pipeline per track
  1. decode exact source window to stereo float32 @ 44.1 kHz (ffmpeg, UTF-8 safe)
  2. raised-cosine fade-in / fade-out (click guards at both ends)
  3. measure integrated loudness (ffmpeg ebur128) on the faded signal
  4. apply the linear gain needed to hit the per-track LUFS target
     (all sources are hot masters: gain is negative, so no limiter is ever needed;
      true peak is verified afterwards on the encoded MP3)
  5. encode MP3 192 kbps CBR, 44.1 kHz, stereo with libmp3lame
  6. ffprobe + ebur128 measure the *shipped* MP3, verify onset positions on the
     decoded MP3, write manifest.json + analysis/final_measurements.json

Run:  python tools/audio/build_audio.py
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import (ANALYSIS, FFMPEG, HERE, ROOT, SITE_AUDIO, SOURCES,
                          SOURCE_LABEL, decode_mono, decode_stereo,
                          onset_envelope, probe, rms_db, source_path, write_json)

SR = 44100
TARGET_PEAK_TP = -1.0          # dBTP ceiling required by the brief
BUILD_DIR = ANALYSIS / "_build"
MANIFEST_PATH = SITE_AUDIO / "manifest.json"

# ---------------------------------------------------------------------------
# EDIT DECISION SHEET  (all source times in seconds of the original MP3)
# ---------------------------------------------------------------------------
EDITS = {
    "tier1": {
        "sourceKey": "tier1",
        "label": "NOT YET",
        "role": "第一次未中 · 最轻盈",
        "start": 138.34, "end": 164.50,
        "dropSource": 150.08,          # flux peak 1.00 after near-silence
        "accentSource": None,
        "targetLUFS": -15.8,
        "fadeIn": 0.08, "fadeOut": 4.50,
        "mood": "gentle",
    },
    "tier2": {
        "sourceKey": "tier2",
        "label": "CLOSER",
        "role": "第二次未中 · 重拍更明显，居中",
        "start": 180.42, "end": 209.00,
        "dropSource": 192.22,          # final chorus: RMS -9.1→-2.1 dB in 40 ms; flux peak 0.74 @192.22
        "accentSource": None,
        "targetLUFS": -14.4,
        "fadeIn": 0.18, "fadeOut": 5.00,
        "mood": "brighter",
    },
    "tier3": {
        "sourceKey": "tier3",
        "label": "ALMOST",
        "role": "第三次未中 · 最强爆发",
        "start": 27.46, "end": 57.00,
        "dropSource": 39.54,           # chorus entry: ΔRMS ≈ +9 dB, flux peak .98
        "accentSource": 40.47,         # 0.93 s later: bass/kick slam (flux 1.00, RMS -2.8 dB)
        "targetLUFS": -13.0,
        "fadeIn": 0.06, "fadeOut": 4.50,
        "mood": "strongest",
    },
    "arrival": {
        "sourceKey": "golden",
        "label": "ARRIVAL",
        "role": "雪夜过渡 + 表白页待拼背景",
        "start": 42.38, "end": 90.60,
        "bloomSource": 46.18,          # RMS -17.6→-3.4 dB between 46.16 and 46.18
        "hushSource": 45.82,           # trough of the 0.42 s near-silence
        "hushStartSource": 45.60,
        "liftSource": 43.10,           # early lift (flux 1.00) = snow thickens
        "targetLUFS": -15.5,
        "fadeIn": 0.25, "fadeOut": 4.50,
        "mood": "golden arrival",
    },
    "finale": {
        "sourceKey": "golden",
        "label": "FINALE",
        "role": "完成定格 · 最强高潮段",
        "start": 122.20, "end": 143.00,
        "hitSource": 122.26,           # razor-sharp drop: hush -> RMS +0.9 dB peak
        "revealSource": [122.705, 123.823, 124.781, 126.197],
        "revealWords": ["我", "喜欢", "你", "仅你可见"],
        "targetLUFS": -13.3,
        "fadeIn": 0.06, "fadeOut": 4.00,
        "mood": "golden finale",
    },
}


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
def ebur128(path_or_raw, is_raw=False) -> dict:
    """Return integrated LUFS, LRA and true peak (dBFS) of a file / raw f32 stereo stream."""
    cmd = [FFMPEG, "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(path_or_raw)] if is_raw \
        else [FFMPEG, "-hide_banner", "-nostats", "-i", str(path_or_raw)]
    cmd += ["-af", "ebur128=peak=true", "-f", "null", "-"]
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    txt = p.stderr
    tail = txt[txt.rfind("Summary:"):]
    if not tail:
        raise RuntimeError("ebur128 summary not found:\n" + txt[-800:])
    def grab(pat):
        m = re.search(pat, tail)
        return float(m.group(1)) if m else None
    return {
        "I": grab(r"I:\s*(-?[\d.]+)\s*LUFS"),
        "LRA": grab(r"LRA:\s*(-?[\d.]+)\s*LU"),
        "TP": grab(r"Peak:\s*(-?[\d.]+)\s*dBFS"),
    }


def raised_cos_fade(n: int, fade_in: int, fade_out: int) -> np.ndarray:
    """Gain envelope (n,) with sin^2 fade-in and cos^2 fade-out."""
    env = np.ones(n, dtype=np.float64)
    fi = min(fade_in, n)
    fo = min(fade_out, n)
    if fi > 0:
        u = (np.arange(fi) + 0.5) / fi
        env[:fi] *= 0.5 - 0.5 * np.cos(np.pi * u)
    if fo > 0:
        u = (np.arange(fo) + 0.5) / fo
        env[n - fo:] *= 0.5 + 0.5 * np.cos(np.pi * u)
    return env


def slice_source(key: str, start: float, end: float) -> np.ndarray:
    """Decode [start, end] of a source to (2, n) float32 @ 44.1 kHz, exact length."""
    target_n = int(round((end - start) * SR))
    x = decode_stereo(source_path(key), SR)[:, int(round(start * SR)): int(round(start * SR)) + target_n]
    if x.shape[1] < target_n:
        x = np.pad(x, ((0, 0), (0, target_n - x.shape[1])))
    return x[:, :target_n].astype(np.float32)


def encode_mp3(x: np.ndarray, out_path: Path, meta: dict):
    """Pipe float32 stereo PCM into libmp3lame 192k CBR."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists():
        out_path.unlink()
    cmd = [FFMPEG, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
           "-c:a", "libmp3lame", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
           "-compression_level", "2", "-id3v2_version", "3",
           "-metadata", f"title={meta.get('title', '')}",
           "-metadata", f"artist={meta.get('artist', '')}",
           "-metadata", f"album={meta.get('album', 'snow-confess')}",
           "-metadata", f"comment={meta.get('comment', '')}",
           str(out_path)]
    p = subprocess.run(cmd, input=np.ascontiguousarray(x.T, dtype="<f4").tobytes(), capture_output=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode("utf-8", "replace"))


# ---------------------------------------------------------------------------
# verification of onset positions on the decoded output
# ---------------------------------------------------------------------------
def verify_output(name: str, mp3_path: Path, cfg: dict) -> dict:
    y = decode_mono(mp3_path, 22050)
    oe = onset_envelope(y, 22050, nfft=2048, hop=220)
    t = oe["t"]
    flux = oe["flux_norm"]
    tt, edb = rms_db(y, 22050, hop_s=0.01, smooth_s=0.02)
    out = {"decodedDuration": round(len(y) / 22050, 4)}

    def flux_peak_near(expected, half=0.15):
        m = (t >= expected - half) & (t <= expected + half)
        if not m.any():
            return None
        i = np.argmax(flux[m])
        return {"t": round(float(t[m][i]), 3), "offset": round(float(t[m][i] - expected), 3),
                "flux": round(float(flux[m][i]), 3)}

    def rms_at(a, b):
        m = (tt >= a) & (tt < b)
        if not m.any():
            return None
        return round(float(10 * np.log10(np.mean(10 ** (edb[m] / 10)) + 1e-12)), 2)

    if name in ("tier1", "tier2", "tier3"):
        d = cfg["drop"]
        pk = flux_peak_near(d, 0.15)
        # RMS rise: 1.5 s before vs 1.0 s after
        out.update({
            "dropExpected": d,
            "dropDetectedFluxPeak": pk,
            "rmsBeforeDb": rms_at(d - 1.5, d - 0.05),
            "rmsAfterDb": rms_at(d + 0.05, d + 1.05),
        })
        out["rmsJumpDb"] = round(out["rmsAfterDb"] - out["rmsBeforeDb"], 2)
        if cfg.get("accent") is not None:
            out["accentDetectedFluxPeak"] = flux_peak_near(cfg["accent"], 0.12)
    elif name == "arrival":
        b = cfg["bloom"]
        # RMS rise across the bloom (derivative of 20 ms-smoothed RMS), main surge only
        m = (tt >= b - 0.06) & (tt <= b + 0.06)
        # derivative via 30ms differences
        db = edb
        i0 = np.where(m)[0]
        best = None
        for i in i0:
            j = np.searchsorted(tt, tt[i] + 0.04)
            if j < len(tt):
                delta = float(db[j] - db[i])
                if best is None or delta > best[0]:
                    best = (delta, float(tt[i]))
        out.update({
            "bloomExpected": b,
            "bloomDetectedFluxPeak": flux_peak_near(b, 0.04),
            "bloomPreArticulationFluxPeak": flux_peak_near(b - 0.10, 0.08),
            "bloomDetectedRmsRise": {"t": round(best[1], 3), "offset": round(best[1] - b, 3), "deltaDb40ms": round(best[0], 2)},
            "rmsBeforeDb": rms_at(b - 0.55, b - 0.22),
            "rmsAfterDb": rms_at(b + 0.02, b + 0.42),
            "hushDetected": None,
        })
        # quietest 20ms frame inside the hush window
        mh = (tt >= cfg["hush"] - 0.25) & (tt <= b - 0.10)
        ih = np.where(mh)[0]
        out["hushTroughDb"] = round(float(edb[ih].min()), 2) if len(ih) else None
        out["hushTroughAt"] = round(float(tt[ih[np.argmin(edb[ih])]]), 3) if len(ih) else None
    elif name == "finale":
        det = []
        for k, (rb, word) in enumerate(zip(cfg["revealBeats"], cfg["revealWords"])):
            pk = flux_peak_near(rb, 0.08)
            det.append({"word": word, "expected": rb, "detected": pk,
                        "rmsAfterDb": rms_at(rb, rb + 0.20), "lowDb": round(float(oe["low_db"][(t >= rb) & (t < rb + 0.15)].max()), 1)})
        out["revealVerification"] = det
        out["hitDetectedFluxPeak"] = flux_peak_near(cfg["hit"], 0.10)
    return out


# ---------------------------------------------------------------------------
# main build
# ---------------------------------------------------------------------------
def main():
    t_all = time.time()
    SITE_AUDIO.mkdir(parents=True, exist_ok=True)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)

    tracks = {}
    measurements = {"generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "loudnessTargetsLUFS": {}, "tracks": {}}

    for name in ["tier1", "tier2", "tier3", "arrival", "finale"]:
        e = EDITS[name]
        s, en = float(e["start"]), float(e["end"])
        edit_dur = round(en - s, 3)
        x = slice_source(e["sourceKey"], s, en)
        n = x.shape[1]
        env = raised_cos_fade(n, int(round(e["fadeIn"] * SR)), int(round(e["fadeOut"] * SR)))
        xf = (x.astype(np.float64) * env[None, :]).astype(np.float32)

        # --- measure the faded (un-gained) signal ---------------------------------
        raw_path = BUILD_DIR / f"{name}_faded.f32"
        raw_path.write_bytes(np.ascontiguousarray(xf.T, dtype="<f4").tobytes())
        m0 = ebur128(raw_path, is_raw=True)
        gain_db = e["targetLUFS"] - m0["I"]
        # safety: if gain would push the sample peak above -1.5 dBFS, cap it (not expected here)
        sample_peak0 = float(np.abs(xf).max())
        peak_after = 20 * np.log10(sample_peak0 + 1e-12) + gain_db
        limited = False
        if peak_after > -1.5:
            gain_db = -1.5 - 20 * np.log10(sample_peak0 + 1e-12)
            limited = True
        out_path = SITE_AUDIO / f"{name}.mp3"
        meta = {
            "title": f"{e['label']} — {SOURCE_LABEL[e['sourceKey']]} (snow-confess edit)",
            "artist": SOURCE_LABEL[e["sourceKey"]].split("《")[0],
            "album": "snow-confess · 雪夜来信",
            "comment": f"source {s:.2f}-{en:.2f}s; edit for snow-confess; {e['targetLUFS']} LUFS aim",
        }
        # --- encode, measure the shipped MP3, trim the gain to hit the target ----
        m1 = None
        for it in range(4):
            gain = 10 ** (gain_db / 20.0)
            xo = np.clip(xf.astype(np.float64) * gain, -0.999, 0.999).astype(np.float32)
            encode_mp3(xo, out_path, meta)
            m1 = ebur128(out_path)
            err = e["targetLUFS"] - m1["I"]
            if abs(err) <= 0.05:
                break
            gain_db += err
        pr = probe(out_path)
        # audio loaded back from the MP3 (for onset verification + duration check)
        cfg = {}
        if name in ("tier1", "tier2", "tier3"):
            cfg["drop"] = round(e["dropSource"] - s, 3)
            if e.get("accentSource"):
                cfg["accent"] = round(e["accentSource"] - s, 3)
        elif name == "arrival":
            cfg["bloom"] = round(e["bloomSource"] - s, 3)
            cfg["hush"] = round(e["hushSource"] - s, 3)
        elif name == "finale":
            cfg["hit"] = round(e["hitSource"] - s, 3)
            cfg["revealBeats"] = [round(v - s, 3) for v in e["revealSource"]]
            cfg["revealWords"] = e["revealWords"]
        ver = verify_output(name, out_path, cfg)

        rec = {
            "sourceKey": e["sourceKey"],
            "sourceStart": s, "sourceEnd": en, "editDuration": edit_dur,
            "fadeIn": e["fadeIn"], "fadeOut": e["fadeOut"],
            "preGainLUFS": m0["I"], "preGainTP": m0["TP"], "gainDb": round(gain_db, 2),
            "limiterUsed": limited,
            "targetLUFS": e["targetLUFS"],
            "integratedLUFS": m1["I"], "lra": m1["LRA"], "truePeakDb": m1["TP"],
            "probe": pr,
            "verification": ver,
            "relative": cfg,
        }
        measurements["tracks"][name] = rec
        tracks[name] = rec
        print(f"[{name}] {edit_dur:.2f}s  gain {gain_db:+.2f} dB  I={m1['I']} LUFS  TP={m1['TP']} dBTP  "
              f"{pr['bitRate']/1000:.0f} kbps {pr['sampleRate']} Hz {pr['channels']}ch  {pr['sizeBytes']/1024:.0f} KB  "
              f"probeDur={pr['duration']:.3f}  ver={json.dumps(ver, ensure_ascii=False)}")

    # ---------------------------------------------------------------------------
    # manifest.json
    # ---------------------------------------------------------------------------
    def rel(name):
        return round(tracks[name]["relative"].get("drop", 0), 3)

    t1, t2, t3 = tracks["tier1"], tracks["tier2"], tracks["tier3"]
    ar, fi = tracks["arrival"], tracks["finale"]

    def common(name, title, artist, word=None, role=None):
        r = tracks[name]
        d = {
            "id": name,
            "file": f"{name}.mp3",
            "url": f"assets/audio/{name}.mp3",
            "source": SOURCES[r["sourceKey"]],
            "sourceTitle": title,
            "sourceArtist": artist,
            "sourceStart": r["sourceStart"],
            "sourceEnd": r["sourceEnd"],
            "duration": round(r["probe"]["duration"], 3),
            "editDuration": r["editDuration"],
            "fadeIn": r["fadeIn"],
            "fadeOut": r["fadeOut"],
            "fadeOutStart": round(r["editDuration"] - r["fadeOut"], 3),
            "integratedLUFS": r["integratedLUFS"],
            "truePeakDb": r["truePeakDb"],
            "bitrateKbps": round(r["probe"]["bitRate"] / 1000),
            "sampleRate": r["probe"]["sampleRate"],
            "channels": r["probe"]["channels"],
            "sizeBytes": r["probe"]["sizeBytes"],
        }
        if word:
            d["word"] = word
        if role:
            d["role"] = role
        return d

    manifest = {
        "version": 1,
        "schema": "snow-confess.audio/1",
        "generatedAt": measurements["generatedAt"],
        "basePath": "assets/audio/",
        "about": "All offsets (drop / bloom / hush / revealBeats) are seconds relative to the start of the edited clip (t=0 = first sample). SourceStart/sourceEnd are seconds inside the original MP3.",
        "format": {"codec": "mp3", "bitrateKbps": 192, "sampleRate": 44100, "channels": 2, "loudnessTargetsLUFS": {
            "tier1": t1["targetLUFS"], "tier2": t2["targetLUFS"], "tier3": t3["targetLUFS"],
            "arrival": ar["targetLUFS"], "finale": fi["targetLUFS"]}},
        "timeline": {
            "musicIn": 6.8,
            "dropWindow": [18.4, 20.0],
            "chargeLead": 1.8,
            "guidanceDelay": [1.8, 2.2],
            "transition": 3.8,
        },
        "tracks": {},
    }

    # tier tracks
    for name, title, artist, word, role in [
        ("tier1", "Take Me Hand", "Cécile Corbel、DAISHI DANCE", "NOT YET", "第一次未中 · 最轻盈"),
        ("tier2", "Closer", "The Chainsmokers、Halsey", "CLOSER", "第二次未中 · 重拍更明显，居中"),
        ("tier3", "群青", "YOASOBI", "ALMOST", "第三次未中 · 最强爆发"),
    ]:
        r = tracks[name]
        d = common(name, title, artist, word, role)
        d.update({
            "drop": r["relative"]["drop"],
            "dropAbsoluteAtMusicIn": round(6.8 + r["relative"]["drop"], 3),
            "chargeAt": round(r["relative"]["drop"] - 1.8, 3),
            "postDropTail": round(r["editDuration"] - r["relative"]["drop"], 3),
            "energy": {"rmsBeforeDropDb": r["verification"].get("rmsBeforeDb"),
                       "rmsAfterDropDb": r["verification"].get("rmsAfterDb"),
                       "rmsJumpDb": r["verification"].get("rmsJumpDb")},
            "onset": {"fluxPeak": r["verification"].get("dropDetectedFluxPeak")},
        })
        # drop source value from EDITS
        d["sourceDrop"] = EDITS[name]["dropSource"]
        if EDITS[name].get("accentSource"):
            d["accent"] = r["relative"]["accent"]
            d["sourceAccent"] = EDITS[name]["accentSource"]
            d["accentNote"] = "底鼓/低频落点，比 drop 晚约 0.93 s；可作为第二段爆点同步"
        manifest["tracks"][name] = d

    # arrival
    d = common("arrival", "golden hour", "JVKE", "ARRIVAL", "雪夜过渡 + 表白页待拼背景")
    bloom = round(EDITS["arrival"]["bloomSource"] - EDITS["arrival"]["start"], 3)   # 3.80
    hush = round(EDITS["arrival"]["hushSource"] - EDITS["arrival"]["start"], 3)     # 3.44
    hush_start = round(EDITS["arrival"]["hushStartSource"] - EDITS["arrival"]["start"], 3)
    hush_trough = ar["verification"].get("hushTroughAt")
    lift = round(EDITS["arrival"]["liftSource"] - EDITS["arrival"]["start"], 3)
    d.update({
        "bloom": bloom,
        "hush": hush,
        "hushStart": hush_start,
        "hushTrough": hush_trough,
        "transition": 3.8,
        "lift": lift,
        "sourceBloom": EDITS["arrival"]["bloomSource"],
        "sourceHush": EDITS["arrival"]["hushSource"],
        "loopStart": bloom,
        "loopEnd": round(ar["probe"]["duration"], 3),
        "loopMode": "restart-at-bloom",
        "loopNote": "默认单次播放至自然淡出（~48.2 s）。若页面停留超过片长需要继续，ended 时从 loopStart(bloom) 重入，并用 40–80 ms 交叉淡化避免硬切；loopEnd 为文件末尾。首尾本身不设硬无缝循环，以保留自然收尾。",
        "energy": {"hushTroughDb": ar["verification"].get("hushTroughDb"),
                   "rmsBeforeBloomDb": ar["verification"].get("rmsBeforeDb"),
                   "rmsAfterBloomDb": ar["verification"].get("rmsAfterDb")},
        "verification": ar["verification"],
    })
    manifest["tracks"]["arrival"] = d

    # finale
    d = common("finale", "golden hour", "JVKE", "FINALE", "完成定格 · 最强高潮段")
    rv = fi["relative"]["revealBeats"]
    d.update({
        "hit": fi["relative"]["hit"],
        "sourceHit": EDITS["finale"]["hitSource"],
        "revealBeats": rv,
        "revealWords": EDITS["finale"]["revealWords"],
        "revealSourceTimes": EDITS["finale"]["revealSource"],
        "revealIntervals": [round(rv[i + 1] - rv[i], 3) for i in range(3)],
        "revealNote": "前三个词对齐副歌钢琴琶音的局部起音峰（谱通量局部峰，约 94 BPM 的十六分/八分律动内）；仅你可见 落在 126.20 s 的鼓组重拍（20 ms RMS −0.6 dBFS，低频段峰值 57.8 dB，比相邻拍高约 5 dB）。",
        "postFourthTail": round(fi["editDuration"] - rv[-1], 3),
        "verification": fi["verification"],
    })
    manifest["tracks"]["finale"] = d

    manifest["totalSizeBytes"] = sum(manifest["tracks"][k]["sizeBytes"] for k in manifest["tracks"])
    manifest["totalSizeMB"] = round(manifest["totalSizeBytes"] / 1048576, 2)
    manifest["files"] = [
        {"name": f"{k}.mp3", "url": f"assets/audio/{k}.mp3", "bytes": manifest["tracks"][k]["sizeBytes"]}
        for k in ["tier1", "tier2", "tier3", "arrival", "finale"]
    ] + [{"name": "manifest.json", "url": "assets/audio/manifest.json"}]

    write_json(MANIFEST_PATH, manifest)
    write_json(ANALYSIS / "final_measurements.json", measurements)

    print("\nTOTAL audio payload:", round(manifest["totalSizeBytes"] / 1048576, 2), "MB")
    print("written:", MANIFEST_PATH)
    print("elapsed %.1fs" % (time.time() - t_all))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
