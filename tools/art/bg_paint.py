"""Snow-confess key art painter.

Pure numpy + Pillow procedural matte painting for the four backgrounds:
  bg-miss-portrait / bg-miss-landscape / bg-love-portrait / bg-love-landscape
Deep-blue winter night: moon, thin clouds, stars, faint aurora, layered snowy mountains,
a frozen lake, wind-sculpted snow plain and feathery snow-laden firs (no geometric cones).
All art is generated from code; deterministic seeds.

Usage:
  python bg_paint.py                       # all four, final
  python bg_paint.py --only miss-portrait  # one
  python bg_paint.py --tag draft           # write draft-named files only
"""
import argparse
import math
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from paint_lib import (smoothstep, lerp, col, screen, noise2, fbm, noise1d, noise1d_c,
                       warp, blur, blur_xy, splat_gauss, to_u8, save_rgb)
from fir_tree import render_fir, stamp_fir

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
EXPORT_DIR = os.path.join(HERE, 'exports')
PREVIEW_DIR = os.path.join(ROOT, 'screenshots', 'art')
SITE_IMG_DIR = os.path.join(ROOT, 'site', 'assets', 'img')


# ============================================================================
# specs
# ============================================================================
SPECS = {
    'miss-portrait': dict(variant='miss', orient='portrait', W=1440, H=2560, horizon=0.672, lake=0.072,
                          moon_x=0.735, moon_y=0.170, seed=1101),
    'miss-landscape': dict(variant='miss', orient='landscape', W=2560, H=1440, horizon=0.640, lake=0.075,
                           moon_x=0.775, moon_y=0.165, seed=1201),
    'love-portrait': dict(variant='love', orient='portrait', W=1440, H=2560, horizon=0.560, lake=0.084,
                          moon_x=0.742, moon_y=0.158, seed=2101),
    'love-landscape': dict(variant='love', orient='landscape', W=2560, H=1440, horizon=0.560, lake=0.082,
                           moon_x=0.782, moon_y=0.155, seed=2201),
}


def C(h):
    return col(h)


def palette(variant):
    if variant == 'miss':
        return dict(
            sky_stops=[(0.0, '#030813'), (0.26, '#061428'), (0.55, '#0a1d3a'), (0.80, '#122f50'), (1.0, '#1f405f')],
            hglow=C('#4a7a9e'), hglow_str=0.50, warm_hglow=None,
            moon_core=C('#e6effa'), moon_halo=C('#6f9ec6'), moon_r=0.0185, moon_bright=0.86,
            moon_halo_k=0.86,
            star_k=2100.0, star_int=0.95, aurora_str=0.44, aurora_teal=C('#348c8c'), aurora_indigo=C('#425da0'),
            aurora_warm=None,
            cloud_dark=C('#34495f'), cloud_light=C('#a7c2da'), cloud_op=0.60, cloud_veil=0.55,
            mtns=[
                dict(peaks=[(0.055, 0.105, 0.048), (0.195, 0.118, 0.080), (0.315, 0.062, 0.040),
                            (0.515, 0.100, 0.032), (0.695, 0.068, 0.046), (0.860, 0.100, 0.086), (0.99, 0.07, 0.055)],
                     rough=0.30, shadow=C('#243d5a'), lit=C('#49698a'), snow=C('#98b4cd'), rim=C('#c9dcee'),
                     haze=C('#2c5274'), haze0=0.36, snow_th=(0.20, 0.52), rim_k=0.30, seed=11),
                dict(peaks=[(0.02, 0.10, 0.032), (0.135, 0.078, 0.055), (0.27, 0.070, 0.034), (0.445, 0.085, 0.024),
                            (0.63, 0.070, 0.038), (0.805, 0.078, 0.062), (0.94, 0.075, 0.048)],
                     rough=0.24, shadow=C('#112840'), lit=C('#2b4f6e'), snow=C('#769bb9'), rim=C('#b3cfe3'),
                     haze=C('#295072'), haze0=0.22, snow_th=(0.14, 0.46), rim_k=0.26, seed=23),
                dict(peaks=[(0.08, 0.17, 0.020), (0.30, 0.14, 0.025), (0.56, 0.18, 0.014), (0.77, 0.15, 0.030),
                            (0.95, 0.10, 0.022)],
                     rough=0.16, shadow=C('#0a1c30'), lit=C('#1b3854'), snow=C('#5b83a3'), rim=C('#9dbdd6'),
                     haze=C('#21486a'), haze0=0.12, snow_th=(0.10, 0.42), rim_k=0.20, seed=37),
            ],
            lake_base=C('#06162a'), lake_refl=0.64, lake_tint=C('#0b233c'), moon_col=C('#b6d2e8'), moonpath=0.52,
            ice_crack=0.55,
            snow_sh=C('#0f233b'), snow_mid=C('#22405e'), snow_hi=C('#4b6f90'), snow_warm=None,
            snow_mist=C('#3d6688'), snow_sheen=0.42, wind=1.0,
            tree_dark=C('#04101f'), tree_mid=C('#0e2439'), tree_snow=C('#7ea2c0'), tree_haze=C('#214363'),
            tree_snow_tint=None,
            fg_warm=C('#e9cda6'),
            protect=dict(cy=0.35, sx=0.36, sy=0.185, k=0.43),
            snow_n=dict(tiny=1900, mid=165, bokeh=17, streak=0.9),
            grain=0.0085,
        )
    else:
        return dict(
            sky_stops=[(0.0, '#050f20'), (0.28, '#0a1d39'), (0.58, '#102e50'), (0.82, '#1b4265'), (1.0, '#2f5876')],
            hglow=C('#8cb3c8'), hglow_str=0.62, warm_hglow=C('#e0bb8c'), warm_hglow_str=0.30,
            moon_core=C('#fff3d8'), moon_halo=C('#b9b7ae'), moon_r=0.0205, moon_bright=0.98,
            moon_halo_k=1.15,
            star_k=2500.0, star_int=1.05, aurora_str=0.74, aurora_teal=C('#3a9fa2'), aurora_indigo=C('#5169b8'),
            aurora_warm=C('#d8b78b'),
            cloud_dark=C('#3b526c'), cloud_light=C('#d2d6d6'), cloud_op=0.64, cloud_veil=0.42,
            mtns=[
                dict(peaks=[(0.055, 0.105, 0.046), (0.195, 0.118, 0.078), (0.315, 0.062, 0.036),
                            (0.515, 0.100, 0.026), (0.695, 0.068, 0.042), (0.860, 0.100, 0.082), (0.99, 0.07, 0.052)],
                     rough=0.30, shadow=C('#2a4a6b'), lit=C('#6086a7'), snow=C('#c4d7e6'), rim=C('#f0e6d2'),
                     haze=C('#4a7396'), haze0=0.36, snow_th=(0.18, 0.50), rim_k=0.36, seed=11),
                dict(peaks=[(0.02, 0.10, 0.032), (0.135, 0.078, 0.055), (0.27, 0.070, 0.034), (0.445, 0.085, 0.024),
                            (0.63, 0.070, 0.038), (0.805, 0.078, 0.062), (0.94, 0.075, 0.048)],
                     rough=0.24, shadow=C('#17334f'), lit=C('#3a5f80'), snow=C('#9bb9d0'), rim=C('#e0d9cd'),
                     haze=C('#3e6789'), haze0=0.22, snow_th=(0.12, 0.44), rim_k=0.30, seed=23),
                dict(peaks=[(0.08, 0.17, 0.020), (0.30, 0.14, 0.025), (0.56, 0.18, 0.014), (0.77, 0.15, 0.030),
                            (0.95, 0.10, 0.022)],
                     rough=0.16, shadow=C('#0e2540'), lit=C('#274865'), snow=C('#7da3c0'), rim=C('#c7d7de'),
                     haze=C('#325e80'), haze0=0.10, snow_th=(0.08, 0.40), rim_k=0.24, seed=37),
            ],
            lake_base=C('#0c2844'), lake_refl=0.70, lake_tint=C('#113457'), moon_col=C('#f0dcc0'), moonpath=0.62,
            ice_crack=0.5,
            snow_sh=C('#1c3b59'), snow_mid=C('#3e6284'), snow_hi=C('#90acc3'), snow_warm=C('#e8c7a2'),
            snow_mist=C('#6a91ad'), snow_sheen=0.72, wind=0.55,
            tree_dark=C('#061727'), tree_mid=C('#16344d'), tree_snow=C('#b1c9db'), tree_haze=C('#3a6584'),
            tree_snow_tint=C('#efd9b8'),
            fg_warm=C('#f3d8ad'),
            protect=dict(cy=0.265, sx=0.43, sy=0.175, k=0.30),
            snow_n=dict(tiny=2400, mid=200, bokeh=26, streak=0.25),
            grain=0.0075,
        )


# ============================================================================
# sky pieces
# ============================================================================
def paint_sky(W, H, HZ, pal, rng, mx, my, k):
    yn = (np.arange(H, dtype=np.float32) / H)[:, None]
    yn = np.broadcast_to(yn, (H, W))
    t = np.clip(yn / (HZ / H), 0.0, 1.0)
    stops = [s[0] for s in pal['sky_stops']]
    cols = np.stack([col(s[1]) for s in pal['sky_stops']], 0)
    sky = np.empty((H, W, 3), np.float32)
    for c in range(3):
        sky[..., c] = np.interp(t, stops, cols[:, c])
    xn = np.arange(W, dtype=np.float32)[None, :] / W

    # gentle horizontal luminosity swell toward the moon side
    sky *= (0.90 + 0.20 * smoothstep(0.15, 0.95, xn))[..., None]

    # broad horizon glow (cool), strongest around the moon's azimuth
    d_h = np.exp(-0.5 * ((xn - mx / W) / 0.42) ** 2) * np.exp(-np.clip((HZ / H - yn + 0.03) / 0.13, 0, None) ** 1.6)
    sky += pal['hglow'][None, None, :] * (d_h * pal['hglow_str'])[..., None]
    if pal.get('warm_hglow') is not None:
        d_w = np.exp(-0.5 * ((xn - 0.50) / 0.34) ** 2) * np.exp(-np.clip((HZ / H - yn + 0.015) / 0.085, 0, None) ** 2)
        sky += pal['warm_hglow'][None, None, :] * (d_w * pal['warm_hglow_str'])[..., None]
    return sky, yn, xn


def paint_stars(canvas, rng, H, W, HZ, mx, my, mr, k, pal):
    yn_max = (HZ / H) * 0.985
    n = int(pal['star_k'] * (H * W) / (1440.0 * 2560.0) * 2.2)
    n = max(700, n)
    ys = (rng.random(n) ** 1.25) * yn_max * H
    xs = rng.random(n) * W
    # brightness distribution: most faint, few bright
    base = 0.10 + 0.90 * rng.random(n) ** 5.0
    fade_h = 1.0 - smoothstep(0.72, 1.0, ys / HZ)
    d = np.sqrt((xs - mx) ** 2 + (ys - my) ** 2)
    fade_m = 0.22 + 0.78 * smoothstep(mr * 1.4, mr * 10.0, d)
    w = base * fade_h * fade_m * pal['star_int']
    layer = np.zeros((H, W, 3), np.float32)
    # tint pools
    tint_pool = np.array([[0.82, 0.90, 1.00], [1.00, 0.92, 0.80], [0.68, 0.83, 1.00], [0.94, 0.96, 1.00]], np.float32)
    tint_idx = rng.choice(len(tint_pool), size=n, p=[0.44, 0.17, 0.21, 0.18])

    # split into 3 sigma classes
    cls = rng.choice(3, size=n, p=[0.62, 0.29, 0.09])
    sigmas = [max(0.55, 0.62 * k), max(0.8, 1.05 * k), max(1.2, 1.75 * k)]
    gain = [1.0, 0.95, 0.9]
    for ci, sg in enumerate(sigmas):
        m = cls == ci
        if not m.any():
            continue
        for tint in range(len(tint_pool)):
            mm = m & (tint_idx == tint)
            if not mm.any():
                continue
            splat_gauss(layer, xs[mm], ys[mm], sg, w[mm] * gain[ci], tint_pool[tint])

    # tiny diffraction cross for the very brightest few
    idx = np.argsort(-w)[: max(6, n // 110)]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    for i in idx:
        sx, sy = float(xs[i]), float(ys[i])
        r = int(22 * k + 4)
        x0, x1 = max(0, int(sx) - r), min(W, int(sx) + r + 1)
        y0, y1 = max(0, int(sy) - r), min(H, int(sy) + r + 1)
        if x1 <= x0 or y1 <= y0:
            continue
        gx = np.abs(xx[y0:y1, x0:x1] - sx) / (10.0 * k + 2)
        gy = np.abs(yy[y0:y1, x0:x1] - sy) / (10.0 * k + 2)
        glint = (np.exp(-gx * 2.6) * np.exp(-(gy * 38.0) ** 2) + np.exp(-gy * 2.6) * np.exp(-(gx * 38.0) ** 2)) * 0.30
        layer[y0:y1, x0:x1] += glint[..., None] * tint_pool[tint_idx[i]] * min(1.0, float(w[i]) * 1.5)
    # soft star haze
    haze = blur_xy(layer, 4.0 * k, 4.0 * k)
    canvas += layer * 0.95 + haze * 0.55

    # very faint galactic dust band (adds atmosphere, never muddy)
    band_c = 0.30 + 0.13 * (noise1d(W, 3, rng) - 0.5)
    band = np.exp(-0.5 * ((yn_y := np.arange(H, dtype=np.float32)[:, None] / H) - band_c[None, :]) ** 2 / (0.075 ** 2))
    n1 = fbm((H, W), (4.5, 3.0), rng, octaves=5, gain=0.56)
    n2 = fbm((H, W), (11.0, 6.0), rng, octaves=4, gain=0.55, ridged=True)
    dust = smoothstep(0.42, 0.85, 0.65 * n1 + 0.35 * n2) * band * (1 - yn_y / (HZ / H) * 0.9)
    dust = np.clip(dust, 0, 1)
    canvas += dust[..., None] * np.array([0.050, 0.068, 0.105], np.float32)[None, None, :] * pal['star_int'] * 0.9


def paint_aurora(canvas, rng, H, W, HZ, k, pal, variant, orient):
    strength = pal['aurora_str']
    if strength <= 0:
        return
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x1 = np.arange(W, dtype=np.float32)

    def curtain(base_frac, lift, arch, height, ray_cells, phase_seed_seed, color_lo, color_hi, col_mask_center, col_mask_w, inten):
        r = np.random.default_rng(phase_seed_seed)
        wob = (noise1d(W, 3, r) - 0.5) * 2.0
        wob2 = (noise1d(W, 9, r) - 0.5) * 2.0
        yb = HZ * base_frac + wob * arch * H + wob2 * 0.015 * H
        # bow the curtain: arcs lift up in the middle of their span
        span = np.exp(-0.5 * ((x1 - col_mask_center * W) / (col_mask_w * W)) ** 2)
        yb = yb - span * lift * H
        t = (yb[None, :] - yy) / (height * H)       # >0 above the lower curtain edge
        env = smoothstep(-0.07, 0.045, t) * np.exp(-np.clip(t, 0, None) * 2.3) * (1.0 - smoothstep(0.72, 1.05, t))
        env2 = smoothstep(-0.02, 0.02, t) * (1 - smoothstep(0.0, 0.22, t)) * 0.35   # bright hem
        # vertical ray striation (noise stretched strongly along y)
        def rays(cx, cy, rr):
            g = rr.random((max(2, int(round(cy))) + 1, cx + 1)).astype(np.float32)
            im = Image.fromarray(g, mode='F').resize((W, H), Image.BICUBIC)
            return np.clip(np.asarray(im, dtype=np.float32), 0, 1)
        r1 = noise2((H, W), (ray_cells, 1.15), r)
        r2 = noise2((H, W), (ray_cells * 2.6, 1.6), r)
        ray = 0.42 + 0.58 * (0.55 * r1 + 0.45 * r2) ** 1.35
        maskx = 0.30 + 0.70 * np.exp(-0.5 * ((xx - col_mask_center * W) / (col_mask_w * 1.15 * W)) ** 2)
        inten_map = env * ray * maskx + env2 * ray * maskx * 0.5
        tv = np.clip(t, 0, 1)
        rgb = color_lo[None, None, :] * (1 - tv[..., None]) + color_hi[None, None, :] * tv[..., None]
        lay = rgb * (inten_map * inten)[..., None]
        lay = blur_xy(lay, 4.2 * k, 1.9 * k)
        return lay

    if orient == 'portrait':
        spans = [dict(base_frac=1.0, lift=0.150, arch=0.055, height=0.19, ray_cells=42, seed=71,
                      cm=0.26, cw=0.28, inten=0.95),
                 dict(base_frac=1.0, lift=0.135, arch=0.040, height=0.15, ray_cells=56, seed=83,
                      cm=0.80, cw=0.22, inten=0.62)]
    else:
        spans = [dict(base_frac=1.0, lift=0.165, arch=0.045, height=0.24, ray_cells=64, seed=71,
                      cm=0.24, cw=0.20, inten=0.95),
                 dict(base_frac=1.0, lift=0.140, arch=0.035, height=0.18, ray_cells=84, seed=83,
                      cm=0.74, cw=0.17, inten=0.60)]
    for i, sp in enumerate(spans):
        lay = curtain(sp['base_frac'], sp['lift'], sp['arch'], sp['height'], sp['ray_cells'], sp['seed'],
                      pal['aurora_teal'], pal['aurora_indigo'], sp['cm'], sp['cw'], sp['inten'])
        canvas += lay * strength
    if pal.get('aurora_warm') is not None:
        lay = curtain(1.0, 0.075, 0.035, 0.085, 48, 97, pal['aurora_warm'], pal['aurora_warm'] * 0.7 + pal['aurora_teal'] * 0.3,
                      0.50, 0.32, 0.30)
        canvas += lay * strength * 0.9


def paint_moon(canvas, rng, H, W, mx, my, mr, k, pal, variant):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt((xx - mx) ** 2 + (yy - my) ** 2)
    r = mr
    # halo (three scales) -- additive in linear-ish space
    dd = np.clip(d - r * 0.85, 0, None)
    halo = 0.34 * np.exp(-dd / (r * 1.0)) + 0.20 * np.exp(-dd / (r * 3.8)) + 0.11 * np.exp(-dd / (r * 13.0))
    halo = halo * (pal['moon_halo_k'] / 0.86)
    hcol = pal['moon_halo']
    canvas[:] = screen(canvas, (hcol[None, None, :] * (halo * 0.62)[..., None]))
    # faint 22-degree style ice halo ring
    ring = np.exp(-0.5 * ((d - r * 8.2) / (r * 1.7)) ** 2) * 0.045 * pal['moon_halo_k']
    canvas += (hcol * 0.55 + 0.25)[None, None, :] * ring[..., None]

    # lunar disc
    edge = 1.0 - smoothstep(r * 0.94, r * 1.045, d)
    # maria texture (cheap local noise via fbm on a small tile)
    tx = np.clip(((xx - (mx - r * 1.2)) / (r * 2.4) * 150).astype(np.int32), 0, 149)
    ty = np.clip(((yy - (my - r * 1.2)) / (r * 2.4) * 150).astype(np.int32), 0, 149)
    rt = np.random.default_rng(404 + (11 if variant == 'love' else 3))
    mare = blur(np.random.default_rng(rt.integers(1 << 30)).random((150, 150)).astype(np.float32), 6)
    mare = (mare - mare.min()) / (mare.max() - mare.min() + 1e-6)
    mare2 = blur(np.random.default_rng(rt.integers(1 << 30)).random((150, 150)).astype(np.float32), 14)
    mare2 = (mare2 - mare2.min()) / (mare2.max() - mare2.min() + 1e-6)
    mtex = 0.55 * mare[ty, tx] + 0.45 * mare2[ty, tx]
    limb = np.clip(d / r, 0, 1)
    disc_l = (0.86 + 0.14 * (1 - limb ** 2.4)) * (0.86 + 0.22 * mtex)
    disc = pal['moon_core'][None, None, :] * (disc_l * pal['moon_bright'])[..., None]
    canvas[:] = canvas * (1 - edge[..., None] * 0.96) + disc * (edge[..., None] * 0.98)
    # bright limb + soft bloom
    limbline = np.exp(-0.5 * ((d - r * 0.97) / (r * 0.055)) ** 2) * 0.22
    canvas += pal['moon_core'][None, None, :] * limbline[..., None]
    return d


def paint_clouds(canvas, rng, H, W, HZ, mx, my, mr, k, pal, variant, orient):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    yn = yy / H
    xn = xx / W

    # ---- high cirrus streaks (anisotropic fbm, domain-warped)
    c1 = fbm((H, W), (2.0, 11.0), rng, octaves=5, gain=0.56)
    w1 = fbm((H, W), (2.2, 4.5), rng, octaves=3, gain=0.5) - 0.5
    w2 = fbm((H, W), (2.2, 4.5), rng, octaves=3, gain=0.5) - 0.5
    c = warp(c1, w1 * W * 0.10, w2 * H * 0.06)
    c = np.clip(c, 0, 1)

    # band envelopes: a long diagonal veil high in the sky + lower streaks near horizon
    if orient == 'portrait':
        yc = (0.155 + 0.10 * (noise1d(W, 3, rng) - 0.5) * 2 + 0.10 * (xn - 0.5)) * H
        band1 = np.exp(-0.5 * ((yn * H - yc) / (0.075 * H)) ** 2)
        yc2 = (0.455 + 0.09 * (noise1d(W, 4, rng) - 0.5) * 2 - 0.05 * (xn - 0.5)) * H
        band2 = np.exp(-0.5 * ((yn * H - yc2) / (0.060 * H)) ** 2)
    else:
        yc = (0.115 + 0.075 * (noise1d(W, 3, rng) - 0.5) * 2 + 0.13 * (xn - 0.5)) * H
        band1 = np.exp(-0.5 * ((yn * H - yc) / (0.085 * H)) ** 2)
        yc2 = (0.40 + 0.07 * (noise1d(W, 4, rng) - 0.5) * 2 - 0.06 * (xn - 0.5)) * H
        band2 = np.exp(-0.5 * ((yn * H - yc2) / (0.065 * H)) ** 2)

    fine = fbm((H, W), (7.0, 46.0), rng, octaves=4, gain=0.55, ridged=True)
    c_s = smoothstep(0.46, 0.80, c) * (0.45 + 0.75 * fine)
    dens = np.clip(c_s * (band1 * 1.0 + band2 * 0.55), 0, 1.2)
    # do not let clouds sit below the horizon
    dens *= (1 - smoothstep(0.93 * HZ, 1.0 * HZ, yy)) * 0.92 + 0.08
    dens = dens * (1 - smoothstep(HZ + 0.01 * H, HZ + 0.05 * H, yy))

    # moon illumination of the cloud deck
    dm = np.sqrt((xx - mx) ** 2 + (yy - my) ** 2)
    mlight = np.exp(-0.5 * (dm / (0.20 * H)) ** 2)
    hlight = smoothstep(0.45 * HZ, 1.0 * HZ, yy) * 0.55
    lit = np.clip(0.20 + 0.95 * mlight + hlight, 0, 1.2)
    cl = pal['cloud_dark'][None, None, :] * (1 - np.clip(lit, 0, 1)[..., None]) + \
         pal['cloud_light'][None, None, :] * np.clip(lit, 0, 1)[..., None]
    op = np.clip(dens * pal['cloud_op'], 0, 1)[..., None]
    canvas[:] = canvas * (1 - op) + cl * op
    # silver lining add
    glow = np.clip(dens * mlight * 0.55 + dens * hlight * 0.25, 0, 1)
    canvas += pal['cloud_light'][None, None, :] * (glow * 0.42)[..., None]

    # ---- wispy veil crossing the moon
    v = smoothstep(0.40, 0.70, c)
    veil = np.exp(-0.5 * ((xx - (mx - 0.02 * W)) / (0.16 * W)) ** 2 - 0.5 * ((yy - (my + 0.018 * H)) / (0.035 * H)) ** 2)
    veil *= v * pal['cloud_veil']
    cveil = pal['cloud_light'] * 0.9
    canvas[:] = canvas * (1 - veil[..., None] * 0.72) + (cveil[None, None, :] * (0.72 + 0.28 * mlight)[..., None]) * (veil[..., None] * 0.72)

    # ---- low horizontal mist bands near the horizon
    low = fbm((H, W), (2.2, 26.0), rng, octaves=4, gain=0.55)
    low_band = np.exp(-0.5 * ((yy - (HZ - 0.022 * H)) / (0.028 * H)) ** 2) * (1 - smoothstep(HZ, HZ + 0.03 * H, yy) * 0.5)
    lowd = smoothstep(0.40, 0.82, low) * low_band
    lowcol = pal['hglow'] * 0.92 + 0.10
    lo_alpha = np.clip(lowd * 0.52, 0, 1)[..., None]
    canvas[:] = canvas * (1 - lo_alpha) + lowcol[None, None, :] * lo_alpha


# ============================================================================
# mountains
# ============================================================================
def ridge_profile(W, rng, peaks, rough):
    x = np.linspace(0.0, 1.0, W, dtype=np.float32)
    hp = np.zeros(W, np.float32)
    for c, s, h in peaks:
        hp += h * np.exp(-0.5 * np.abs((x - c) / s) ** 1.55)
    mx_ = hp.max() + 1e-6
    for cells, amp in [(5, 0.32), (11, 0.26), (23, 0.17), (47, 0.085), (97, 0.035)]:
        n = noise1d_c(W, cells, rng)
        hp += n * amp * rough * 0.085 * (0.25 + 1.25 * hp / mx_)
    return np.maximum(hp, 0.0)


def paint_mountain(canvas, rng, hp, H, W, HZ, mx, k, cfg):
    ridge = HZ - hp * H
    y0 = int(max(0, np.floor(ridge.min()) - 3))
    y1 = int(min(H, HZ + 0.02 * H))
    if y1 <= y0:
        return
    R = y1 - y0
    row_y = np.arange(y0, y1, dtype=np.float32)[:, None]
    ridge_r = ridge[None, :]
    a = np.clip(row_y - ridge_r + 0.5, 0.0, 1.0)

    # smooth the ridge before computing the face normal: avoids light/dark "barcode" stripes
    hp_s = blur_xy((hp * H)[None, :], 26.0 * k, 0)[0]
    slope = np.gradient(hp_s)
    xw = np.arange(W, dtype=np.float32)
    lx = (mx - xw) / np.sqrt((mx - xw) ** 2 + (0.10 * W) ** 2)
    lit = np.clip(-slope * lx / 0.85, -1.0, 1.0)[None, :]

    r2 = np.random.default_rng(cfg['seed'] + 1000)
    t1 = fbm((R, W), (5.5, 4.0), r2, octaves=4, gain=0.55)                 # broad snow / rock patches
    t2 = fbm((R, W), (26.0, 16.0), r2, octaves=4, gain=0.55, ridged=True)  # crags, organic
    t3 = fbm((R, W), (9.0, 9.0), r2, octaves=3, gain=0.50)                 # soft blotches
    litmap = np.clip(lit * (0.42 + 0.95 * t1) + (t2 - 0.5) * 0.55 + (t3 - 0.5) * 0.50, -1.3, 1.3)
    litmap = blur_xy(litmap, 1.2 * k, 1.2 * k)

    hfrac = np.clip((HZ - row_y) / (H * max(1e-5, hp.max())), 0, 1.3)
    sth0, sth1 = cfg['snow_th']
    snow = smoothstep(sth0, sth1, hfrac * 0.88 + (t1 - 0.5) * 0.40 + 0.22 * litmap + (t2 - 0.5) * 0.35 + 0.04)
    # crag shadows break the snow
    snow *= (1 - 0.45 * smoothstep(0.62, 0.95, 1.0 - t2))

    b = np.clip(0.5 + 0.5 * litmap, 0, 1)
    rgb = cfg['shadow'][None, None, :] * (1 - b[..., None]) + cfg['lit'][None, None, :] * b[..., None]
    snowcol = cfg['snow'][None, None, :] * (0.48 + 0.62 * b[..., None])
    rgb = rgb * (1 - snow[..., None] * 0.82) + snowcol * (snow[..., None] * 0.82)
    rgb *= (0.89 + 0.20 * t2 + 0.14 * (t1 - 0.5))[..., None]

    # lit ridge rim (thin bright snowline along the top edge on the moon-facing flank)
    rim = np.exp(-np.clip(row_y - ridge_r, 0, None) / (0.009 * H)) * np.clip(lit * 1.25 + 0.10, 0, 1)
    rgb += cfg['rim'][None, None, :] * (rim * cfg['rim_k'])[..., None]

    # haze: more toward the base, plus a floor of aerial perspective
    hb = smoothstep(0.50, 1.0, row_y / HZ) * (0.5 + 0.5 * smoothstep(0.0, 0.35, np.clip((row_y - ridge_r) / (0.25 * H), 0, 1)))
    haze_amt = np.clip(cfg['haze0'] + 0.50 * hb, 0, 0.90)
    haze_col = cfg['haze'] * (0.92 + 0.16 * t1[..., None])
    rgb = rgb * (1 - haze_amt[..., None]) + haze_col[None, :, :] * haze_amt[..., None]

    roi = canvas[y0:y1]
    canvas[y0:y1] = roi * (1 - a[..., None]) + rgb * a[..., None]

    # ---- subtle snow-detail modulation inside the mass
    detail = (t2 - 0.5) * a * 0.05
    canvas[y0:y1] += detail[..., None] * (cfg['snow'] + 0.05)[None, None, :] * 0.55


# ============================================================================
# lake
# ============================================================================
def paint_lake(canvas, above, rng, H, W, HZ, LH, mx, k, pal, variant):
    y0 = int(round(HZ))
    y1 = int(round(HZ + LH))
    R = y1 - y0
    ys = np.arange(y0, y1, dtype=np.float32)
    t = ((ys - HZ) / LH)[:, None]
    src_y = np.clip(HZ - (ys - HZ) * 0.88, 0, HZ - 2).astype(np.int32)
    refl = above[src_y].copy()
    refl = blur_xy(refl, 2.0 * k, 4.0 * k)

    xw = np.arange(W, dtype=np.float32)[None, :]
    # broad, slow horizontal undulation (glassy ice, not a striped water surface)
    wav = noise2((R, W), (5.0, max(2, int(R / 16))), rng)
    wav = 0.72 * wav + 0.28 * noise2((R, W), (14, max(2, int(R / 9))), rng)

    lake = pal['lake_base'][None, None, :] * 0.48 + refl * pal['lake_refl']
    lake *= (0.88 + 0.20 * wav)[..., None]
    lake *= (1.10 - 0.18 * t)[..., None]

    # cool tint to unify
    lake = lake * 0.82 + pal['lake_tint'][None, None, :] * 0.18

    # reflection of the far horizon glow
    hg = np.exp(-np.clip(t, 0, None) * 5.0) * 0.20
    lake += (pal['hglow'] * 0.8 + 0.06)[None, None, :] * hg[..., None] * (0.60 + 0.40 * wav[..., None])

    # moon path / glitter column
    dx = (xw - mx) / W
    width = 0.010 + 0.070 * np.clip(t, 0, 1)
    path = np.exp(-0.5 * (dx / width) ** 2)
    glint_n = noise2((R, W), (9, max(4, int(R / 5))), rng)
    glint = smoothstep(0.30, 0.80, glint_n)
    path = path * (0.52 + 0.62 * glint) * (0.28 + 0.72 * smoothstep(0.0, 0.40, t))
    lake += pal['moon_col'][None, None, :] * (path * pal['moonpath'])[..., None]

    # frost veins / ice cracks
    cr = fbm((R, W), (5.0, max(2.0, R / 30.0)), rng, octaves=4, gain=0.55, ridged=True)
    crack = smoothstep(0.965, 0.997, cr) * smoothstep(0.10, 0.50, t) * pal['ice_crack']
    lake += (pal['hglow'] * 0.7 + 0.16)[None, None, :] * (crack * 0.17)[..., None]

    # thin bright far edge (shore ice / mist line)
    farline = np.exp(-0.5 * ((ys - HZ - 0.003 * H) / (0.003 * H)) ** 2)[:, None]
    lake += (pal['hglow'] * 0.55 + 0.22)[None, None, :] * (farline * 0.22)[..., None]

    canvas[y0:y1] = lake


# ============================================================================
# snowfield
# ============================================================================
def paint_snowfield(canvas, rng, H, W, HZ, LH, shore_curve, mx, k, pal, variant):
    y0 = int(round(HZ + LH * 0.35))
    R = H - y0
    wy = np.arange(y0, H, dtype=np.float32)[:, None]
    xw = np.arange(W, dtype=np.float32)[None, :]
    top = shore_curve[None, :]
    a_top = np.clip((wy - top) / (0.014 * H), 0, 1)
    a_top = a_top * a_top * (3 - 2 * a_top)
    # also never paint snow above the horizon
    a_top *= np.clip((wy - HZ) / (0.006 * H), 0, 1)

    xn = xw / W
    yn = wy / H
    # calm, clean snow zone at the bottom centre (the mound stage)
    calmm = np.exp(-((xn - 0.5) / 0.30) ** 2) * smoothstep(0.765, 0.895, yn)

    # ---- wind-sculpted, long soft drifts (perspective: quieter & flatter in the near centre)
    h = (0.56 * fbm((R, W), (2.6, 2.2), rng, octaves=4, gain=0.52)
         + 0.22 * fbm((R, W), (6.0, 4.5), rng, octaves=3, gain=0.50)
         + 0.24 * fbm((R, W), (2.2, 4.6), rng, octaves=3, gain=0.48, ridged=True)
         + 0.035 * fbm((R, W), (22.0, 16.0), rng, octaves=2, gain=0.50))
    h = blur(h, 2.4 * k)
    gy, gx = np.gradient(h)
    gx = gx / (gx.std() + 1e-6)
    gy = gy / (gy.std() + 1e-6)
    lx = (mx - xw) / np.sqrt((mx - xw) ** 2 + (0.11 * W) ** 2)   # smooth light direction
    shade = gx * lx * 0.95 - gy * 0.62
    if variant == 'love':
        shade = np.tanh(shade * 0.58) * (1.0 - 0.72 * calmm)
    else:
        shade = np.tanh(shade * 0.68) * (1.0 - 0.58 * calmm)
    shade = blur(shade, 2.0 * k)

    tb = 0.5 + 0.5 * shade  # 0..1
    w1 = smoothstep(0.16, 0.56, tb)[..., None]
    w2 = smoothstep(0.58, 0.94, tb)[..., None]
    rgb = pal['snow_sh'][None, None, :] * (1 - w1) + pal['snow_mid'][None, None, :] * w1
    if pal.get('snow_warm') is not None:
        hi = pal['snow_hi'][None, None, :] * 0.76 + pal['snow_warm'][None, None, :] * 0.24
    else:
        hi = pal['snow_hi'][None, None, :]
    rgb = rgb * (1 - w2) + hi * w2

    ty = np.clip((wy - top) / (H - HZ - LH), 0, 1)
    # distance sheen: far snow catches the sky; deepen toward the foreground
    if variant == 'love':
        df = 1.12 - 0.24 * smoothstep(0.0, 0.58, ty)
    else:
        df = 1.16 - 0.34 * smoothstep(0.0, 0.58, ty)
    df = df * (1.0 + 0.10 * calmm)
    rgb *= df[..., None]

    # light mist near the far shore (soft, never a hard bright stripe)
    mist = np.exp(-ty / 0.11) * 0.40
    rgb = rgb * (1 - mist[..., None]) + pal['snow_mist'][None, None, :] * mist[..., None]

    # wide moon sheen on the plain
    sheen = np.exp(-0.5 * ((xw - mx) / (0.22 * W)) ** 2) * (0.32 + 0.68 * smoothstep(0.0, 0.45, ty) * (1 - 0.30 * ty))
    if pal.get('snow_warm') is not None:
        sheencol = pal['snow_warm'] * 0.50 + pal['moon_col'] * 0.50
    else:
        sheencol = pal['moon_col']
    rgb += sheencol[None, None, :] * (sheen * 0.15 * pal['snow_sheen'] * (1 - 0.35 * calmm))[..., None]

    # wind-blown snow streaks (long, thin, soft)
    st = fbm((R, W), (2.0, 22.0), rng, octaves=4, gain=0.56, ridged=False)
    st = smoothstep(0.60, 0.82, st) * smoothstep(0.03, 0.28, ty) * (0.55 + 0.45 * noise2((R, W), (2, 3), rng))
    st *= (1 - 0.55 * calmm)
    rgb += (pal['snow_hi'] * 0.85 + 0.08)[None, None, :] * (st * 0.085 * pal['wind'])[..., None]

    # fine crystalline grain
    grain = fbm((R, W), (90.0, 60.0), rng, octaves=2, gain=0.5) - 0.5
    rgb *= (1.0 + 0.075 * grain)[..., None]

    # frosty rim right where the snow meets the lake
    rimm = np.exp(-0.5 * ((wy - top) / (0.0050 * H)) ** 2) * (0.55 + 0.45 * noise1d(W, 40, rng)[None, :])
    rgb += (pal['hglow'] * 0.6 + 0.28)[None, None, :] * (rimm * 0.16)[..., None]

    roi = canvas[y0:H]
    a = a_top[..., None]
    canvas[y0:H] = roi * (1 - a) + rgb * a

    # ---- snow sparkles (tiny hard glints, denser on the moon-facing crests)
    ns = int(0.00042 * W * R)
    sy = rng.integers(0, R, size=ns)
    sx = rng.integers(0, W, size=ns)
    tb_s = tb[sy, sx]
    calm_s = calmm[sy, sx]
    prob = smoothstep(0.42, 0.82, tb_s) * rng.random(ns) * (1 - 0.62 * calm_s)
    keep = prob > 0.55
    sy, sx, tb_s = sy[keep], sx[keep], tb_s[keep]
    if len(sx) > 0:
        wt = (0.20 + 0.75 * rng.random(len(sx)) ** 2) * (0.6 + 0.4 * tb_s) * 0.85
        col_s = np.where(rng.random(len(sx))[:, None] < 0.3, np.array([1.0, 0.93, 0.82], np.float32),
                         np.array([0.85, 0.94, 1.0], np.float32))
        lay = np.zeros((H, W, 3), np.float32)
        sig = max(0.6, 0.82 * k)
        for tinti in range(2):
            mm = (col_s[:, 0] > 0.95) if tinti == 0 else (col_s[:, 0] <= 0.95)
            if mm.any():
                splat_gauss(lay, sx[mm].astype(np.float32), (sy[mm] + y0).astype(np.float32), sig, wt[mm], col_s[mm][0])
        # a few brighter 4-point glints
        idx = np.argsort(-wt)[:max(10, len(wt) // 40)]
        yy_s = np.arange(H, dtype=np.float32)[:, None]
        xx_s = np.arange(W, dtype=np.float32)[None, :]
        for i in idx:
            cx0, cy0 = float(sx[i]), float(sy[i] + y0)
            rad = int(9 * k + 3)
            xa, xb = max(0, int(cx0) - rad), min(W, int(cx0) + rad + 1)
            ya, yb = max(0, int(cy0) - rad), min(H, int(cy0) + rad + 2)
            ddx = np.abs(xx_s[:, xa:xb] - cx0) / (5.5 * k + 1.5)
            ddy = np.abs(yy_s[ya:yb] - cy0) / (5.5 * k + 1.5)
            gl = (np.exp(-ddx * 2.8) * np.exp(-(ddy * 30.0) ** 2) + np.exp(-ddy * 2.8) * np.exp(-(ddx * 30.0) ** 2)) * 0.32
            lay[ya:yb, xa:xb] += gl[..., None] * col_s[i] * min(1.0, wt[i] * 1.7)
        canvas += lay * 0.95

    # ---- thin ground mist hugging the shore & tree base line
    ym = np.arange(H, dtype=np.float32)[:, None]
    mband = np.exp(-0.5 * ((ym - (top + 0.004 * H)) / (0.018 * H)) ** 2)
    mn = fbm((H, W), (5.0, 14.0), rng, octaves=3, gain=0.55)
    mistd = mband * (0.35 + 0.65 * mn) * 0.34
    mcol = pal['snow_mist'] * 0.9 + 0.10
    canvas[:] = screen(canvas, mcol[None, None, :] * mistd[..., None])


# ============================================================================
# trees
# ============================================================================
def tree_pal(pal):
    return dict(dark=pal['tree_dark'], mid=pal['tree_mid'], snow=pal['tree_snow'],
                snow_tint=pal.get('tree_snow_tint'))


def far_treeline(canvas, rng, H, W, HZ, mx, k, pal, clusters, hmin, hmax, haze, snow=0.62, density=1.0,
                 base_offset=0.0):
    """Serrated far-shore treeline. clusters: [(center_x_frac, width_frac, weight)]."""
    tp = tree_pal(pal)
    x = -0.015
    items = []
    while x < 1.02:
        env = 0.20
        for c, w, wt in clusters:
            env = max(env, wt * math.exp(-0.5 * ((x - c) / w) ** 2))
        step = rng.uniform(0.006, 0.024) / max(0.25, density * (0.55 + 0.75 * env))
        x += step
        if rng.random() > (0.42 + 0.58 * min(1.0, env)):
            continue
        h = (hmin + (hmax - hmin) * min(1.0, env) ** 1.15) * rng.uniform(0.55, 1.12) * H
        items.append((x, h, rng.uniform(0, 1)))
    # draw small ones first, larger ones last (they sit "in front")
    items.sort(key=lambda it: it[1])
    for x, h, r in items:
        if h < 6:
            continue
        base_x = x * W
        base_y = HZ + 0.004 * H + base_offset * H + rng.uniform(-0.003, 0.004) * H
        hfac = 0.62 + 0.55 * math.exp(-0.5 * ((x - (mx / W)) / 0.25) ** 2) * 0
        stamp_fir(canvas, h, rng, base_x, base_y, tp, mx, snow=snow * rng.uniform(0.75, 1.05),
                  width=rng.uniform(0.24, 0.32), haze=haze * rng.uniform(0.82, 1.08),
                  haze_col=pal['tree_haze'], ss=2, detail=1.0, soft=0.45 * k, contact=False)


def mid_trees(canvas, rng, H, W, shore_curve, mx, k, pal, trees, variant):
    """trees: list of dict(x, h, dy, snow, haze, width, contact). Stamped in the given order."""
    tp = tree_pal(pal)
    for t in trees:
        xi = int(np.clip(t['x'] * W, 0, W - 1))
        base_x = t['x'] * W + t.get('dx', 0.0) * H
        base_y = float(shore_curve[xi]) + t.get('dy', 0.010) * H
        h = t['h'] * H
        stamp_fir(canvas, h, rng, base_x, base_y, tp, mx, snow=t.get('snow', 0.78),
                  width=t.get('width', 0.30), haze=t.get('haze', 0.15), haze_col=pal['tree_haze'],
                  ss=2, detail=t.get('detail', 1.0), soft=t.get('soft', 0.0), contact=t.get('contact', True),
                  shadow_size=t.get('shadow', h * 0.40))


# ============================================================================
# falling snow
# ============================================================================
def paint_falling_snow(canvas, rng, H, W, k, pal, variant, protect=None):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cfg = pal['snow_n']
    wind = cfg['streak']
    dirx = -0.0016 * W if variant == 'miss' else 0.0004 * W
    layer_cool = np.zeros((H, W, 3), np.float32)

    # ---- fine sharp flakes
    n = int(cfg['tiny'] * W * H / (1440.0 * 2560.0) * 1.9)
    xs = rng.random(n) * W
    ys = rng.random(n) * H
    if wind > 0.3:
        # wind-driven: a mix of short soft streaks and round motes
        im = Image.new('L', (W, H), 0)
        dr = ImageDraw.Draw(im)
        for i in range(n):
            x, y = float(xs[i]), float(ys[i])
            if rng.random() < 0.46:
                ln = rng.uniform(1.8, 6.5) * k * (0.65 + 0.5 * wind)
                dr.line([x, y, x + dirx * (ln / (10 * k + 1e-6)), y + ln], fill=int(rng.uniform(45, 150)), width=1)
            else:
                rr = rng.uniform(0.45, 1.25) * k
                dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=int(rng.uniform(55, 175)))
        arr = blur(np.asarray(im, dtype=np.float32) / 255.0, 0.62 * k)
        layer_cool += arr[..., None] * np.array([0.86, 0.92, 1.0], np.float32) * 0.60
    else:
        cls = rng.choice(2, size=n, p=[0.72, 0.28])
        for ci, sg in enumerate([max(0.55, 0.7 * k), max(0.9, 1.25 * k)]):
            mm = cls == ci
            splat_gauss(layer_cool, xs[mm], ys[mm], sg, rng.uniform(0.18, 0.80, mm.sum()) ** 1.4 * 0.8,
                        np.array([0.86, 0.92, 1.0], np.float32))

    # dim flakes inside the letter zone a little
    if protect is not None:
        pm = 1 - protect['k'] * 1.15 * np.exp(-((np.arange(W, dtype=np.float32)[None, :] / W - 0.5) / protect['sx']) ** 2
                                                - ((np.arange(H, dtype=np.float32)[:, None] / H - protect['cy']) / protect['sy']) ** 2)
        layer_cool *= np.clip(pm, 0.35, 1.0)[..., None]

    # ---- soft mid-size flakes (out-of-focus, varied)
    n = int(cfg['mid'] * W * H / (1440.0 * 2560.0) * 2.0)
    for _ in range(n):
        x = rng.random() * W
        y = rng.random() * H
        # bias a little away from the central letter block
        sig = rng.uniform(1.2, 4.2) * k
        wt = rng.uniform(0.08, 0.34)
        c = np.array([0.84, 0.91, 1.0], np.float32) if rng.random() < 0.75 else np.array([1.0, 0.93, 0.82], np.float32)
        splat_gauss(layer_cool, np.array([x]), np.array([y]), sig, np.array([wt]), c)

    canvas += layer_cool

    # ---- big foreground bokeh (very soft discs)
    nb = int(cfg['bokeh'] * W * H / (1440.0 * 2560.0) * 2.0)
    lay_b = np.zeros((H, W, 3), np.float32)
    for _ in range(nb):
        # mostly lower half / edges
        if rng.random() < 0.72:
            x = rng.random() * W
            y = rng.uniform(0.42, 1.02) * H
        else:
            x = rng.random() * W
            y = rng.random() * H
        rr = rng.uniform(6, 26) * k * (1.5 if rng.random() < 0.2 else 1.0)
        wt = rng.uniform(0.025, 0.085)
        warm = (rng.random() < (0.42 if variant == 'love' else 0.12))
        c = pal['fg_warm'] if warm else np.array([0.80, 0.89, 1.0], np.float32)
        # bokeh: gaussian-ish disc (flat-ish top) -> use exp(-d^6) shape
        rad = int(rr * 1.9) + 2
        ix, iy = int(x), int(y)
        xa, xb = max(0, ix - rad), min(W, ix + rad + 1)
        ya, yb = max(0, iy - rad), min(H, iy + rad + 1)
        if xb <= xa or yb <= ya:
            continue
        ddx = (xx[ya:yb, xa:xb] - x) / rr
        ddy = (yy[ya:yb, xa:xb] - y) / rr
        dd = ddx * ddx + ddy * ddy
        prof = np.exp(-(dd ** 1.6)) * (0.86 + 0.14 * np.exp(-((np.sqrt(dd) - 0.92) / 0.09) ** 2))  # faint rim
        lay_b[ya:yb, xa:xb] += prof[..., None] * (wt * c)
    canvas += lay_b
    return canvas


# ============================================================================
# finishing
# ============================================================================
def finalize(img, rng, H, W, k, pal, variant, orient, spec):
    lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # ---- bloom (protect highlights from clipping)
    hi = np.clip((lum - 0.56) / 0.44, 0, 1) ** 1.6
    bsrc = img * hi[..., None]
    b1 = blur(bsrc, 6.5 * k)
    b2 = blur(bsrc, 26.0 * k)
    b3 = blur(bsrc, 70.0 * k)
    img = screen(img, b1 * 0.30 + b2 * 0.22 + b3 * 0.14)

    # ---- light grade: gentle contrast, cool shadows, (warm highlights for love)
    lum = np.clip(img @ np.array([0.2126, 0.7152, 0.0722], np.float32), 0, 1)
    pivot = 0.36
    con = 1.075 if variant == 'miss' else 1.055
    img = (img - pivot) * con + pivot
    # saturation
    lum2 = (img @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    sat = 1.10 if variant == 'miss' else 1.06
    img = lum2 + (img - lum2) * sat
    # cool shadow lift (deep blue, never grey)
    sh = np.clip(1 - lum2 / 0.30, 0, 1) ** 1.4
    if variant == 'miss':
        img += sh * np.array([0.004, 0.010, 0.024], np.float32)
    else:
        img += sh * np.array([0.005, 0.011, 0.025], np.float32)
    # split-tone: warm champagne in the highlights for love
    if variant == 'love':
        w = np.clip((lum2 - 0.50) / 0.45, 0, 1) ** 1.3
        img *= (1 + w * np.array([0.035, 0.004, -0.050], np.float32))
    else:
        # keep miss clearly cooler: a touch of blue in mids
        m = np.clip(1 - np.abs(lum2 - 0.30) / 0.30, 0, 1)
        img += m * np.array([-0.008, 0.001, 0.018], np.float32)

    # ---- vignette (keeps the bottom centre clean & bright enough for the mound)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    xn = xx / W
    yn = yy / H
    cy = 0.50 if orient == 'portrait' else 0.48
    rx = 0.60 if orient == 'portrait' else 0.60
    ry = 0.58 if orient == 'portrait' else 0.62
    r = np.sqrt(((xn - 0.5) / rx) ** 2 + ((yn - cy) / ry) ** 2)
    vig = 1.0 - (0.40 if orient == 'portrait' else 0.44) * smoothstep(0.50, 1.28, r)
    # lighten the very bottom-centre a hair so the snow ground is not a black hole
    bc = np.exp(-((xn - 0.5) / 0.34) ** 2 - ((yn - 0.94) / 0.10) ** 2)
    vig = vig * (1.0 + 0.12 * bc)
    img *= vig[..., None]

    # ---- final soft shoulder to avoid hard clipping
    img = np.clip(img, 0, None)
    over = np.clip(img - 0.86, 0, None)
    img = np.where(img > 0.86, 0.86 + 0.14 * (1 - np.exp(-over / 0.14)), img)

    # ---- film grain (luma-weighted, very fine) + dither
    g = rng.normal(0, 1, (H, W)).astype(np.float32)
    g = blur(g, 0.6)
    g = g / (g.std() + 1e-6)
    amp = pal['grain'] * (0.55 + 0.55 * (1 - np.clip(lum, 0, 1)))
    img += (g * amp)[..., None]
    # slight chroma grain for tooth
    cg = rng.normal(0, 1, (H, W, 3)).astype(np.float32)
    cg = blur(cg, 0.8)
    img += cg * (pal['grain'] * 0.22)
    return np.clip(img, 0, 1)


# ============================================================================
# composition
# ============================================================================
def build(name, tag=''):
    spec = SPECS[name]
    variant = spec['variant']
    orient = spec['orient']
    W, H = spec['W'], spec['H']
    t_start = time.time()
    rng = np.random.default_rng(spec['seed'])
    pal = palette(variant)
    k = H / 2560.0 if orient == 'portrait' else H / 1440.0
    k = max(k, 0.5)
    HZ = spec['horizon'] * H
    LH = spec['lake'] * H
    SHORE = HZ + LH
    mx = spec['moon_x'] * W
    my = spec['moon_y'] * H
    mr = pal['moon_r'] * H
    protect = pal['protect']

    print(f'[{name}] {W}x{H} horizon={HZ:.0f} shore={SHORE:.0f} moon=({mx:.0f},{my:.0f}) r={mr:.1f}', flush=True)

    # 1. sky
    canvas, yn, xn = paint_sky(W, H, HZ, pal, rng, mx, my, k)
    print('  sky', round(time.time() - t_start, 1), flush=True)

    # 2. stars, aurora, moon
    paint_stars(canvas, rng, H, W, HZ, mx, my, mr, k, pal)
    paint_aurora(canvas, rng, H, W, HZ, k, pal, variant, orient)
    print('  stars+aurora', round(time.time() - t_start, 1), flush=True)
    paint_moon(canvas, rng, H, W, mx, my, mr, k, pal, variant)

    # 3. clouds (veil the moon)
    paint_clouds(canvas, rng, H, W, HZ, mx, my, mr, k, pal, variant, orient)
    print('  moon+clouds', round(time.time() - t_start, 1), flush=True)

    # letter-zone protection darkening in the sky (before mountains)
    yy = np.arange(H, dtype=np.float32)[:, None]
    xx = np.arange(W, dtype=np.float32)[None, :]
    pm = 1.0 - protect['k'] * np.exp(-((xx / W - 0.5) / protect['sx']) ** 2 - ((yy / H - protect['cy']) / protect['sy']) ** 2)
    canvas *= pm[..., None]

    # 4. mountains
    rng_m = np.random.default_rng(spec['seed'] + 500)
    for i, mc in enumerate(pal['mtns']):
        hp = ridge_profile(W, np.random.default_rng(mc['seed'] + 100), mc['peaks'], mc['rough'])
        paint_mountain(canvas, rng, hp, H, W, HZ, mx, k, mc)
    print('  mountains', round(time.time() - t_start, 1), flush=True)

    # 5. horizon mist band
    hband = np.exp(-0.5 * ((yy - (HZ - 0.004 * H)) / (0.016 * H)) ** 2) * (0.55 + 0.45 * noise2((H, 1), (1, 1), rng)) * 0.52
    hcol = (pal['hglow'] * 0.85 + 0.10) if variant == 'miss' else (pal['hglow'] * 0.75 + pal['warm_hglow'] * 0.25 + 0.10)
    canvas[:] = screen(canvas, hcol[None, None, :] * hband[..., None] * 0.62)

    # 6. far-shore treeline
    if orient == 'portrait':
        if variant == 'miss':
            clusters = [(0.06, 0.10, 1.0), (0.21, 0.09, 0.80), (0.37, 0.06, 0.30), (0.63, 0.06, 0.26),
                        (0.80, 0.09, 0.85), (0.94, 0.08, 1.0)]
        else:
            clusters = [(0.06, 0.10, 0.95), (0.23, 0.08, 0.70), (0.35, 0.055, 0.42), (0.64, 0.055, 0.32),
                        (0.79, 0.085, 0.82), (0.94, 0.08, 0.95)]
        hmin, hmax = 0.022, 0.060
    else:
        clusters = [(0.04, 0.07, 1.0), (0.17, 0.075, 0.86), (0.33, 0.055, 0.42), (0.52, 0.05, 0.22),
                    (0.68, 0.06, 0.40), (0.84, 0.075, 0.90), (0.97, 0.05, 1.0)]
        hmin, hmax = 0.046, 0.096
    far_treeline(canvas, rng, H, W, HZ, mx, k, pal, clusters, hmin, hmax,
                 haze=0.46, snow=0.62, density=1.20, base_offset=0.004)
    print('  far trees', round(time.time() - t_start, 1), flush=True)

    above = canvas.copy()

    # 7. lake
    paint_lake(canvas, above, rng, H, W, HZ, LH, mx, k, pal, variant)
    print('  lake', round(time.time() - t_start, 1), flush=True)

    # 8. shoreline curve (shared with tree placement)
    xn1 = np.arange(W, dtype=np.float32) / W
    edge = smoothstep(0.27, -0.04, xn1) + smoothstep(0.73, 1.04, xn1)
    wave = (noise1d(W, 5, rng) - 0.5) * 0.015 * H + (noise1d(W, 13, rng) - 0.5) * 0.0045 * H
    shore_curve = SHORE + wave - edge * 0.058 * H
    if orient == 'landscape':
        # small bay shape: the near bank reaches further in on the right
        shore_curve += (smoothstep(0.68, 1.0, xn1) * 0.012 * H - smoothstep(0.30, 0.0, xn1) * 0.008 * H)

    # 9. snowfield
    paint_snowfield(canvas, rng, H, W, HZ, LH, shore_curve, mx, k, pal, variant)
    print('  snowfield', round(time.time() - t_start, 1), flush=True)

    # 10. mid-ground firs
    trees = build_tree_list(variant, orient)
    # back-to-front: low haze first
    mid_trees(canvas, rng, H, W, shore_curve, mx, k, pal, trees, variant)
    print('  mid trees', round(time.time() - t_start, 1), flush=True)

    # 11. ground fog in front of the trunks
    yn2 = yy / H
    fogband = np.exp(-0.5 * ((yy - (SHORE + 0.010 * H)) / (0.020 * H)) ** 2) * (0.35 + 0.65 * noise2((H, W), (4.0, 9.0), rng))
    fcol = pal['snow_mist'] * 0.85 + 0.10
    canvas[:] = screen(canvas, fcol[None, None, :] * (fogband * 0.20)[..., None])

    # 12. falling snow
    protect_for_snow = dict(k=0.22 if orient == 'portrait' else 0.0, cy=protect['cy'], sx=protect['sx'], sy=protect['sy'])
    paint_falling_snow(canvas, rng, H, W, k, pal, variant, protect_for_snow)
    print('  snow', round(time.time() - t_start, 1), flush=True)

    # 13. finish
    img = finalize(canvas, rng, H, W, k, pal, variant, orient, spec)
    print('  finalize', round(time.time() - t_start, 1), flush=True)

    # ---- stats
    lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    def region(x0, x1, y0, y1):
        r = lum[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
        return float(r.mean()), float(np.percentile(r, 95)), float(r.max())
    print('  LUM sky-letter zone mean/p95/max: %.3f %.3f %.3f' % region(0.14, 0.86, protect['cy'] - protect['sy'] * 0.8, protect['cy'] + protect['sy'] * 0.8))
    print('  LUM bottom-centre mean: %.3f' % region(0.30, 0.70, 0.84, 0.99)[0])
    print('  LUM whole mean: %.3f' % float(lum.mean()))

    # ---- outputs
    os.makedirs(EXPORT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    os.makedirs(SITE_IMG_DIR, exist_ok=True)
    suffix = f'-{tag}' if tag else ''
    exp_path = os.path.join(EXPORT_DIR, f'bg-{name}{suffix}.png')
    save_rgb(img, exp_path, optimize=False)
    # small preview jpg
    from PIL import Image as _I
    pv = _I.fromarray(to_u8(img), 'RGB')
    if orient == 'portrait':
        pv.thumbnail((760, 1400), _I.LANCZOS)
    else:
        pv.thumbnail((1280, 760), _I.LANCZOS)
    pv_path = os.path.join(PREVIEW_DIR, f'preview-bg-{name}{suffix}.jpg')
    pv.save(pv_path, quality=92, subsampling=1)
    if not tag:
        webp_path = os.path.join(SITE_IMG_DIR, f'bg-{name}.webp')
        _I.fromarray(to_u8(img), 'RGB').save(webp_path, 'WEBP', quality=91, method=6)
        print(f'  wrote {exp_path} ({os.path.getsize(exp_path)//1024} KB), {webp_path} ({os.path.getsize(webp_path)//1024} KB), {pv_path}', flush=True)
    else:
        print(f'  wrote {exp_path}, {pv_path}', flush=True)
    print(f'[{name}] done in {time.time() - t_start:.1f}s', flush=True)


def build_tree_list(variant, orient):
    """Mid-ground framing firs. Positions are fractions of W/H; bases are snapped to the shore curve."""
    if orient == 'portrait':
        # left & right masses stay within the central 75% width while still bleeding to the edges
        if variant == 'miss':
            trees = [
                # far-ish / smaller
                dict(x=0.030, h=0.115, dy=0.030, haze=0.38, snow=0.72, width=0.27),
                dict(x=0.215, h=0.095, dy=0.022, haze=0.40, snow=0.68, width=0.26),
                dict(x=0.795, h=0.100, dy=0.024, haze=0.40, snow=0.68, width=0.26),
                dict(x=0.965, h=0.125, dy=0.032, haze=0.36, snow=0.74, width=0.27),
                # main cluster left
                dict(x=0.108, h=0.190, dy=0.018, haze=0.22, snow=0.80, width=0.30),
                dict(x=0.178, h=0.152, dy=0.040, haze=0.27, snow=0.78, width=0.29),
                dict(x=0.060, h=0.232, dy=0.044, haze=0.16, snow=0.84, width=0.315),
                dict(x=0.145, h=0.205, dy=0.062, haze=0.13, snow=0.86, width=0.305),
                dict(x=0.008, h=0.250, dy=0.060, haze=0.12, snow=0.82, width=0.30),
                # main cluster right
                dict(x=0.878, h=0.185, dy=0.020, haze=0.23, snow=0.80, width=0.30),
                dict(x=0.812, h=0.148, dy=0.042, haze=0.28, snow=0.78, width=0.29),
                dict(x=0.940, h=0.228, dy=0.046, haze=0.15, snow=0.84, width=0.31),
                dict(x=0.858, h=0.238, dy=0.066, haze=0.11, snow=0.86, width=0.30),
                dict(x=0.992, h=0.262, dy=0.058, haze=0.11, snow=0.82, width=0.30),
            ]
        else:
            trees = [
                dict(x=0.028, h=0.125, dy=0.030, haze=0.36, snow=0.78, width=0.27),
                dict(x=0.218, h=0.100, dy=0.024, haze=0.38, snow=0.74, width=0.26),
                dict(x=0.792, h=0.102, dy=0.024, haze=0.38, snow=0.74, width=0.26),
                dict(x=0.968, h=0.130, dy=0.032, haze=0.34, snow=0.78, width=0.27),
                dict(x=0.110, h=0.200, dy=0.020, haze=0.20, snow=0.86, width=0.30),
                dict(x=0.175, h=0.160, dy=0.042, haze=0.25, snow=0.84, width=0.29),
                dict(x=0.058, h=0.245, dy=0.046, haze=0.14, snow=0.90, width=0.31),
                dict(x=0.142, h=0.212, dy=0.064, haze=0.11, snow=0.92, width=0.30),
                dict(x=0.006, h=0.262, dy=0.062, haze=0.10, snow=0.88, width=0.30),
                dict(x=0.880, h=0.195, dy=0.020, haze=0.21, snow=0.86, width=0.30),
                dict(x=0.808, h=0.152, dy=0.042, haze=0.26, snow=0.84, width=0.29),
                dict(x=0.942, h=0.240, dy=0.048, haze=0.13, snow=0.90, width=0.31),
                dict(x=0.860, h=0.248, dy=0.066, haze=0.10, snow=0.92, width=0.30),
                dict(x=0.994, h=0.272, dy=0.060, haze=0.10, snow=0.88, width=0.30),
            ]
    else:
        if variant == 'miss':
            trees = [
                dict(x=0.030, h=0.190, dy=0.052, haze=0.34, snow=0.72, width=0.28),
                dict(x=0.175, h=0.215, dy=0.036, haze=0.30, snow=0.74, width=0.29),
                dict(x=0.245, h=0.160, dy=0.050, haze=0.34, snow=0.72, width=0.28),
                dict(x=0.100, h=0.300, dy=0.030, haze=0.20, snow=0.80, width=0.31),
                dict(x=0.048, h=0.370, dy=0.048, haze=0.14, snow=0.84, width=0.32),
                dict(x=0.145, h=0.335, dy=0.066, haze=0.12, snow=0.85, width=0.31),
                dict(x=0.008, h=0.415, dy=0.062, haze=0.10, snow=0.82, width=0.31),
                dict(x=0.820, h=0.200, dy=0.046, haze=0.32, snow=0.72, width=0.28),
                dict(x=0.915, h=0.235, dy=0.038, haze=0.29, snow=0.74, width=0.29),
                dict(x=0.968, h=0.175, dy=0.052, haze=0.33, snow=0.72, width=0.28),
                dict(x=0.878, h=0.320, dy=0.030, haze=0.19, snow=0.80, width=0.31),
                dict(x=0.948, h=0.380, dy=0.050, haze=0.13, snow=0.84, width=0.32),
                dict(x=0.842, h=0.350, dy=0.068, haze=0.11, snow=0.85, width=0.31),
                dict(x=0.995, h=0.420, dy=0.062, haze=0.10, snow=0.82, width=0.31),
            ]
        else:
            trees = [
                dict(x=0.030, h=0.200, dy=0.052, haze=0.32, snow=0.80, width=0.28),
                dict(x=0.175, h=0.225, dy=0.036, haze=0.28, snow=0.82, width=0.29),
                dict(x=0.245, h=0.168, dy=0.050, haze=0.32, snow=0.80, width=0.28),
                dict(x=0.100, h=0.312, dy=0.030, haze=0.18, snow=0.88, width=0.31),
                dict(x=0.048, h=0.382, dy=0.048, haze=0.12, snow=0.92, width=0.32),
                dict(x=0.145, h=0.345, dy=0.066, haze=0.10, snow=0.93, width=0.31),
                dict(x=0.008, h=0.425, dy=0.062, haze=0.085, snow=0.90, width=0.31),
                dict(x=0.820, h=0.210, dy=0.046, haze=0.30, snow=0.80, width=0.28),
                dict(x=0.915, h=0.245, dy=0.038, haze=0.27, snow=0.82, width=0.29),
                dict(x=0.968, h=0.185, dy=0.052, haze=0.31, snow=0.80, width=0.28),
                dict(x=0.878, h=0.332, dy=0.030, haze=0.17, snow=0.88, width=0.31),
                dict(x=0.948, h=0.392, dy=0.050, haze=0.11, snow=0.92, width=0.32),
                dict(x=0.842, h=0.360, dy=0.068, haze=0.09, snow=0.93, width=0.31),
                dict(x=0.995, h=0.432, dy=0.062, haze=0.085, snow=0.90, width=0.31),
            ]
    return trees


# ============================================================================
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--tag', default='')
    args = ap.parse_args()
    names = [n.strip() for n in args.only.split(',') if n.strip()] or list(SPECS.keys())
    for n in names:
        build(n, args.tag)


if __name__ == '__main__':
    main()
