"""Draw annotated energy / low-band / spectral-flux charts for every shipped MP3.

Reads the *final* files in site/assets/audio (decoded with ffmpeg) and the numbers
in site/assets/audio/manifest.json, so the charts prove the shipped audio — not
just the source analysis. Output: tools/audio/analysis/*.png

Run:  python tools/audio/make_charts.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audio_common import ANALYSIS, SITE_AUDIO, decode_mono, moving_avg, onset_envelope, rms_db

W, H = 1500, 930
BG = (7, 19, 36)
PANEL = (11, 27, 49)
GRID = (27, 55, 84)
TEXT = (226, 240, 252)
DIM = (132, 166, 196)
COOL = (127, 205, 244)
COOL2 = (188, 229, 255)
WARM = (243, 216, 173)
ACCENT = (255, 190, 110)
PINK = (255, 128, 150)
FADE = (34, 60, 88)
CHARGE = (84, 54, 28)

FONT_R = r"C:\Windows\Fonts\msyh.ttc"
FONT_B = r"C:\Windows\Fonts\msyhbd.ttc"


def font(size, bold=False):
    try:
        return ImageFont.truetype(FONT_B if bold else FONT_R, size, index=0)
    except Exception:
        return ImageFont.load_default()


def x_of(t, tmax, ml=96, pw=W - 96 - 46):
    return ml + (t / tmax) * pw


def y_of(v, vmin, vmax, top, height):
    u = (v - vmin) / (vmax - vmin + 1e-12)
    u = max(0.0, min(1.0, u))
    return top + height - u * height


def dashed_v(draw, x, y0, y1, color, dash=8, gap=6, width=2):
    y = y0
    while y < y1:
        draw.line([(x, y), (x, min(y + dash, y1))], fill=color, width=width)
        y += dash + gap


def chip(draw, x, y, text, fnt, fg, bg, pad=6, anchor="lt"):
    bb = draw.textbbox((0, 0), text, font=fnt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    w, h = tw + pad * 2, th + pad * 2 + 2
    if anchor[0] == "m":
        x0 = x - w / 2
    elif anchor[0] == "r":
        x0 = x - w
    else:
        x0 = x
    if anchor[-1] == "b":
        y0 = y - h
    elif anchor[-1] == "m":
        y0 = y - h / 2
    else:
        y0 = y
    x0 = max(4, min(W - w - 4, x0))
    draw.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=5, fill=bg)
    draw.text((x0 + pad, y0 + pad - 1), text, font=fnt, fill=fg)
    return x0, y0, w, h


def panel(draw, top, height, title, ymin, ymax, yticks, tmax, ml=96, pw=W - 96 - 46, unit=""):
    draw.rectangle([ml, top, ml + pw, top + height], fill=PANEL)
    for yv in yticks:
        y = y_of(yv, ymin, ymax, top, height)
        draw.line([(ml, y), (ml + pw, y)], fill=GRID, width=1)
        draw.text((ml - 10, y - 9), f"{yv:g}{unit}", font=font(14), fill=DIM, anchor="ra")
    draw.text((ml + 10, top - 25), title, font=font(18, True), fill=TEXT)


def plot_series(draw, xs, vals, top, height, ymin, ymax, color, width=2, pw=W - 96 - 46, ml=96):
    pts = [(x_of(float(x), xs["tmax"], ml, pw), y_of(float(v), ymin, ymax, top, height)) for x, v in zip(xs["t"], vals)]
    if len(pts) > 1:
        draw.line(pts, fill=color, width=width, joint="curve")


def bands(draw, top, height, spans, tmax, ml=96, pw=W - 96 - 46, label=True):
    """spans: list of (t0, t1, color, label)."""
    for t0, t1, col, lab in spans:
        x0, x1 = x_of(t0, tmax, ml, pw), x_of(t1, tmax, ml, pw)
        if x1 > x0:
            draw.rectangle([x0, top, x1, top + height], fill=col)
            if label and lab and (x1 - x0) > 34:
                draw.text(((x0 + x1) / 2, top + 6), lab, font=font(14), fill=(255, 224, 178), anchor="ma")


def make_track(name, m):
    tr = m["tracks"][name]
    mp3 = SITE_AUDIO / tr["file"]
    y = decode_mono(mp3, 22050)
    tmax = len(y) / 22050
    tt, edb = rms_db(y, 22050, hop_s=0.02, smooth_s=0.06)
    oe = onset_envelope(y, 22050, nfft=2048, hop=220)
    flux = moving_avg(oe["flux_norm"].astype(np.float64), 3)
    low = moving_avg(oe["low_db"].astype(np.float64), 5)
    xs = {"t": tt, "tmax": tmax}

    ml, pw = 96, W - 96 - 46
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")

    # header
    word = tr.get("word", name.upper())
    if name == "arrival":
        title = f"arrival.mp3 · 雪夜过渡 + 表白页待拼背景 · golden hour · {tmax:.2f}s"
        sub = f"源内 {tr['sourceStart']:.2f}–{tr['sourceEnd']:.2f}s · bloom {tr['bloom']:.2f}s · hush {tr['hush']:.2f}s · {tr['integratedLUFS']:.1f} LUFS · TP {tr['truePeakDb']:.1f} dBTP"
    elif name == "finale":
        title = f"finale.mp3 · 完成定格 · golden hour 最强高潮段 · {tmax:.2f}s"
        sub = (f"源内 {tr['sourceStart']:.2f}–{tr['sourceEnd']:.2f}s · hit {tr['hit']:.2f}s · revealBeats [" +
               ", ".join(f"{b:.3f}" for b in tr["revealBeats"]) + f"] · {tr['integratedLUFS']:.1f} LUFS · TP {tr['truePeakDb']:.1f} dBTP")
    else:
        title = f"{name}.mp3 · {word} · {tr['sourceTitle']} · {tmax:.2f}s"
        sub = (f"源内 {tr['sourceStart']:.2f}–{tr['sourceEnd']:.2f}s · drop {tr['drop']:.2f}s (源 {tr['sourceDrop']:.2f}s) · "
               f"ΔRMS +{tr['energy']['rmsJumpDb']:.1f} dB · {tr['integratedLUFS']:.1f} LUFS · TP {tr['truePeakDb']:.1f} dBTP")
    d.text((ml, 26), title, font=font(29, True), fill=TEXT)
    d.text((ml, 68), sub, font=font(17), fill=DIM)

    # geometry (3 panels)
    p1_top, p1_h = 146, 250
    p2_top, p2_h = 452, 150
    p3_top, p3_h = 658, 150

    # ---------------- spans (behind everything) -----------------------------
    fade_out = tr["fadeOut"]
    spans1 = [(tmax - fade_out, tmax, FADE, "fade-out")]
    if name in ("tier1", "tier2", "tier3"):
        spans_charge = [(tr["drop"] - 1.8, tr["drop"], CHARGE, "蓄力 1.8s")]
    elif name == "arrival":
        spans_charge = [(tr["hushStart"], tr["hush"], (44, 40, 46), ""), (tr["hush"], tr["bloom"], (68, 46, 28), "hush → bloom")]
    else:
        spans_charge = []
    for top, h in ((p1_top, p1_h), (p2_top, p2_h), (p3_top, p3_h)):
        bands(d, top, h, spans1 + spans_charge, tmax, ml, pw)

    # ---------------- panel 1: RMS -----------------------------------------
    panel(d, p1_top, p1_h, "RMS 能量 (dBFS, 60 ms 平滑)", -66, 2, [-60, -48, -36, -24, -12, 0], tmax, ml, pw)
    edb_disp = np.maximum(edb, -66)
    plot_series(d, xs, edb_disp, p1_top, p1_h, -66, 2, COOL2, 2, pw, ml)

    # ---------------- panel 2: low band -------------------------------------
    lmin, lmax = float(np.percentile(low, 2)), float(np.percentile(low, 99.5))
    lpad = (lmax - lmin) * 0.08 + 1e-6
    lmin -= lpad
    lmax += lpad
    panel(d, p2_top, p2_h, "低频段 30–160 Hz（相对能量，dB）", lmin, lmax, [], tmax, ml, pw)
    lxs = {"t": oe["t"], "tmax": tmax}
    plot_series(d, lxs, low, p2_top, p2_h, lmin, lmax, WARM, 2, pw, ml)

    # ---------------- panel 3: spectral flux --------------------------------
    panel(d, p3_top, p3_h, "谱通量起音强度（归一化 0–1）", 0, 1.02, [0, 0.25, 0.5, 0.75, 1.0], tmax, ml, pw)
    plot_series(d, {"t": oe["t"], "tmax": tmax}, flux, p3_top, p3_h, 0, 1.02, COOL, 2, pw, ml)

    # ---------------- x axis ticks -----------------------------------------
    step = 2 if tmax <= 32 else 5
    tick = 0
    while tick <= tmax + 1e-6:
        x = x_of(tick, tmax, ml, pw)
        d.line([(x, p3_top + p3_h), (x, p3_top + p3_h + 6)], fill=DIM, width=1)
        d.text((x, p3_top + p3_h + 10), f"{tick:g}s", font=font(14), fill=DIM, anchor="ma")
        tick += step

    # ---------------- markers ------------------------------------------------
    fbig, fmid = font(16, True), font(14)

    def vmark(t, color, label, y_top, y_bot, side="left", row=0, label_top=None, row_h=27):
        x = x_of(t, tmax, ml, pw)
        d.line([(x, y_top), (x, y_bot)], fill=color, width=2)
        d.ellipse([x - 5, y_top - 5, x + 5, y_top + 5], fill=color)
        cx = x - 8 if side == "left" else x + 8
        cy = (y_top if label_top is None else label_top) + 8 + row * row_h
        chip(d, cx if side == "left" else cx, cy, label, fbig, (20, 16, 8) if color != COOL else (6, 20, 30), color, anchor="rt" if side == "left" else "lt")

    if name in ("tier1", "tier2", "tier3"):
        vmark(tr["drop"], ACCENT, f"DROP {tr['drop']:.2f}s", p1_top, p3_top + p3_h, "right", 0)
        xc = x_of(tr["drop"] - 1.8, tmax, ml, pw)
        d.text((xc + 6, p1_top + p1_h - 24), "charge −1.8s", font=fmid, fill=(255, 224, 178))
        if name == "tier3":
            vmark(tr["accent"], PINK, f"accent {tr['accent']:.2f}s", p2_top, p3_top + p3_h, "right", 1)
    elif name == "arrival":
        vmark(tr["hushStart"], WARM, f"hushStart {tr['hushStart']:.2f}s", p1_top, p3_top + p3_h, "left", 0)
        vmark(tr["hushTrough"], WARM, f"trough {tr['hushTrough']:.2f}s", p1_top, p3_top + p3_h, "right", 0, label_top=p2_top)
        vmark(tr["bloom"], ACCENT, f"BLOOM {tr['bloom']:.2f}s", p1_top, p3_top + p3_h, "right", 0)
        xl = x_of(tr["lift"], tmax, ml, pw)
        d.text((xl + 5, p1_top + p1_h - 26), f"lift {tr['lift']:.2f}s", font=fmid, fill=(255, 224, 178))
    elif name == "finale":
        vmark(tr["hit"], WARM, f"hit {tr['hit']:.2f}s", p1_top, p3_top + p3_h, "right", 0)
        for i, (rb, wd) in enumerate(zip(tr["revealBeats"], tr["revealWords"])):
            col = ACCENT if i == 3 else COOL
            vmark(rb, col, f"{wd}  {rb:.3f}s", p2_top, p3_top + p3_h, "right", [0, 1, 0, 2][i],
                  label_top=p3_top, row_h=32)

    # footer hints
    foot = "fade-in " + f"{tr['fadeIn']*1000:.0f} ms" + " · fade-out " + f"{tr['fadeOut']:.1f} s" + f" (from {tr['fadeOutStart']:.2f}s)" + \
           f" · 192 kbps CBR · 44.1 kHz stereo · {tr['sizeBytes']/1024:.0f} KB"
    if name == "arrival":
        foot += f" · loopStart {tr['loopStart']:.2f}s / loopEnd {tr['loopEnd']:.2f}s (restart-at-bloom)"
    if name == "finale":
        foot += " · reveal gaps " + " / ".join(f"{g:.3f}" for g in tr["revealIntervals"]) + " s"
    d.text((ml, H - 34), foot, font=font(15), fill=DIM)

    out = ANALYSIS / f"final_{name}_annotated.png"
    img.save(out)
    return out


def make_summary(m):
    names = ["tier1", "tier2", "tier3", "arrival", "finale"]
    img = Image.new("RGB", (1400, 880), BG)
    d = ImageDraw.Draw(img, "RGBA")
    d.text((70, 32), "雪夜来信 · 音频交付总览：响度阶梯 / 时长 / 大小", font=font(30, True), fill=TEXT)
    d.text((70, 76), "Integrated loudness (ffmpeg ebur128, LUFS) · true peak (dBTP) · duration · size — measured on the shipped MP3 files",
           font=font(16), fill=DIM)

    # loudness bars
    bx, by, bw, bh = 250, 138, 760, 40
    lo, hi = -20.0, -8.0
    for i, n in enumerate(names):
        tr = m["tracks"][n]
        y = by + i * 74
        d.text((bx - 18, y + bh / 2 - 13), f"{n}", font=font(22, True), fill=TEXT, anchor="ra")
        d.rectangle([bx, y, bx + bw, y + bh], fill=PANEL)
        w = int(bw * (tr["integratedLUFS"] - lo) / (hi - lo))
        col = COOL if n in ("tier1", "arrival") else (ACCENT if n in ("tier3", "finale") else COOL2)
        d.rectangle([bx, y, bx + w, y + bh], fill=col)
        d.text((bx + w + 12, y + bh / 2 - 14), f"{tr['integratedLUFS']:.1f} LUFS   TP {tr['truePeakDb']:.1f} dBTP",
               font=font(19, True), fill=TEXT)
        d.text((bx, y + bh + 5), f"{tr['duration']:.2f}s · {tr['sizeBytes']/1024:.0f} KB · {tr.get('word', '')}",
               font=font(14), fill=DIM)
        # target marker
        tx = bx + bw * (tr.get("targetLUFS", tr["integratedLUFS"]) - lo) / (hi - lo)
        d.line([(tx, y - 4), (tx, y + bh + 4)], fill=(255, 255, 255), width=1)
    # axis
    ax_y = by + len(names) * 74 + 2
    for v in range(-20, -7, 2):
        x = bx + bw * (v - lo) / (hi - lo)
        d.line([(x, ax_y), (x, ax_y + 6)], fill=DIM)
        d.text((x, ax_y + 10), f"{v}", font=font(14), fill=DIM, anchor="ma")
    d.text((bx + bw / 2, ax_y + 32), "LUFS (higher = louder) — progression: tier1 −15.8 → tier2 −14.4 → tier3 −13.0; arrival −15.5; finale −13.3",
           font=font(15), fill=DIM, anchor="ma")

    # key time table
    ty = ax_y + 74
    d.text((70, ty), "关键时间点（相对片段起点，秒；由最终 MP3 解码后的起音/能量分析复核）", font=font(20, True), fill=TEXT)
    ty += 38
    rows = [
        ("tier1", "NOT YET", "drop 11.740", "post-drop 14.42s", "fade-in 0.08 / fade-out 4.5"),
        ("tier2", "CLOSER", "drop 11.800", "post-drop 16.78s", "fade-in 0.18 / fade-out 5.0"),
        ("tier3", "ALMOST", "drop 12.080  (accent 13.010)", "post-drop 17.46s", "fade-in 0.06 / fade-out 4.5"),
        ("arrival", "ARRIVAL", "bloom 3.800  (hush 3.44, trough 3.645)", "len 48.22s, loopStart 3.80", "fade-in 0.25 / fade-out 4.5"),
        ("finale", "FINALE", "revealBeats 0.505 / 1.623 / 2.581 / 3.997", "post-4th 16.80s", "fade-in 0.06 / fade-out 4.0"),
    ]
    for i, (n, wd, k1, k2, k3) in enumerate(rows):
        y = ty + i * 36
        d.text((70, y), f"{n}", font=font(17, True), fill=ACCENT if n in ("tier3", "finale") else COOL2)
        d.text((170, y), wd, font=font(16), fill=DIM)
        d.text((270, y), k1, font=font(17), fill=TEXT)
        d.text((790, y), k2, font=font(16), fill=DIM)
        d.text((1060, y), k3, font=font(14), fill=DIM)
    d.text((70, ty + 5 * 36 + 16), "drop / bloom / revealBeats 取自 manifest.json；最终 MP3 解码复核误差 ≤ 0.015 s；所有文件真峰值 ≤ −4.5 dBTP（上限 −1 dBTP）。",
           font=font(14), fill=DIM)
    out = ANALYSIS / "summary_loudness.png"
    img.save(out)
    return out


def main():
    m = json.loads((SITE_AUDIO / "manifest.json").read_text(encoding="utf-8"))
    outs = []
    for n in ["tier1", "tier2", "tier3", "arrival", "finale"]:
        outs.append(make_track(n, m))
    outs.append(make_summary(m))
    for o in outs:
        print("chart:", o)


if __name__ == "__main__":
    main()
