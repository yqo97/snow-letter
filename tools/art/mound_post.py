"""Pillow/numpy post for the Blender snow mounds.

  python mound_post.py --mound 3 --tag preview
  python mound_post.py --all --tag final

Reads   tools/art/exports/_mound-{k}-{tag}.png  (RGBA render, transparent film)
Writes  exports/mound-{k}[-tag].png, site/assets/img/mound-{k}.png (final only),
        screenshots/art/preview-mound-{k}.jpg + incontext composite.

Post steps: bottom feather + inner ice-blue glow, crystalline sparkles / 4-point glints,
blown snow powder around the base & crest, soft bloom, alpha-trim + 48px padding,
downscale to the tier target width.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from paint_lib import smoothstep, blur, blur_xy, splat_gauss, to_u8

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
EXPORT_DIR = os.path.join(HERE, 'exports')
SITE_IMG_DIR = os.path.join(ROOT, 'site', 'assets', 'img')
PREVIEW_DIR = os.path.join(ROOT, 'screenshots', 'art')

TARGET_W = {1: 800, 2: 1140, 3: 1480}
PADX_FRAC = 0.028      # transparent margin on each side -> content fills ~94.6% of the canvas width
PADY = 26
CANVAS_M = 86          # working margin for the scattered powder


def load_rgba(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im, dtype=np.float32) / 255.0
    return a[..., :3].copy(), a[..., 3].copy()


def post_mound(k, tag, seed=None):
    rng = np.random.default_rng(9000 + k if seed is None else seed)
    src = os.path.join(EXPORT_DIR, f'_mound-{k}-{tag}.png')
    rgb, alpha = load_rgba(src)
    H, W = alpha.shape
    print(f'[mound {k}] source {W}x{H}, alpha coverage {float((alpha>0.05).mean()):.2%}')

    # ---------------------------------------------------------------- 1) crop to alpha bbox (+ small margin)
    ys, xs = np.where(alpha > 0.012)
    x0, x1 = max(0, xs.min() - 24), min(W, xs.max() + 25)
    y0, y1 = max(0, ys.min() - 24), min(H, ys.max() + 25)
    rgb = rgb[y0:y1, x0:x1]
    alpha = alpha[y0:y1, x0:x1]
    H, W = alpha.shape

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    xn = xx / W
    yn = yy / H

    # ---------------------------------------------------------------- 2) grade the render gently
    # add a slightly cool grade + lift the ice-blue shadows a touch
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    rgb = (rgb - 0.36) * 1.045 + 0.36          # very mild contrast
    rgb = np.clip(rgb, 0, None)
    # lush blue in the shadows (never grey), keep highlights clean cold-white
    sh = np.clip(1.0 - lum / 0.55, 0, 1)[..., None] ** 1.5
    rgb = rgb * (1 - sh * 0.10) + np.array([0.22, 0.38, 0.62], np.float32) * (sh * 0.10) + sh * np.array([0.004, 0.012, 0.03], np.float32)
    # warm champagne kiss on the brightest right-hand rim
    hi = np.clip((lum - 0.62) / 0.34, 0, 1)[..., None] ** 1.4
    warm_side = smoothstep(0.42, 0.95, xn)[..., None]
    rgb = rgb + hi * warm_side * np.array([0.045, 0.020, -0.025], np.float32)
    rgb = np.clip(rgb, 0, 1)

    # ---------------------------------------------------------------- 3) alpha shaping: bottom feather + inner glow
    # find the bottom of the alpha silhouette per column
    has = alpha > 0.05
    bottom = np.where(has.any(axis=0), H - 1 - np.argmax(has[::-1, :], axis=0), 0).astype(np.float32)
    # a soft, slightly irregular feather of the lowest ~8% so the foot dissolves into the snow field
    feather_px = max(12.0, H * 0.080)
    dn_raw = np.random.default_rng(577).random((1, 22)).astype(np.float32)
    depth_n = np.asarray(Image.fromarray(dn_raw, mode='F').resize((W, 1), Image.BICUBIC), dtype=np.float32)[0]
    depth_n = 0.62 + 0.85 * np.clip(depth_n, 0, 1)
    dist_from_bottom = (bottom[None, :] - yy) / depth_n[None, :]
    feather = smoothstep(0.0, feather_px, dist_from_bottom)
    # keep full alpha above, and kill the very last row
    alpha = alpha * (0.02 + 0.98 * feather)
    # feather far-left/right foot corners a little too (alpha only, no hard cut)
    edge_soft = 0.72 + 0.28 * smoothstep(0.0, 0.05, xn) * smoothstep(1.0, 0.95, xn)
    alpha *= edge_soft

    # inner ice-blue glow at the foot: screen a soft cool gradient inside the lower mass
    foot_glow = np.exp(-0.5 * ((yn - 0.885) / 0.075) ** 2) * np.exp(-0.5 * ((xn - 0.50) / 0.34) ** 2)
    foot_glow *= np.clip(alpha * 1.4, 0, 1) * 0.34
    rgb = 1 - (1 - rgb) * (1 - np.array([0.42, 0.62, 0.86], np.float32)[None, None, :] * foot_glow[..., None])

    # local contrast / clarity: subtle unsharp mask for crisp snow crystals
    blurry = blur(rgb, 2.2)
    rgb = np.clip(rgb + (rgb - blurry) * 0.28, 0, 1)

    # bloom highlights (inside the alpha)
    hl = np.clip((lum - 0.66) / 0.34, 0, 1) ** 1.6
    bsrc = rgb * hl[..., None]
    bloom = blur(bsrc, 9.0) * 0.22 + blur(bsrc, 30.0) * 0.16
    rgb = 1 - (1 - rgb) * (1 - np.clip(bloom, 0, 1))

    rgba = np.dstack([rgb, alpha]).astype(np.float32)

    # ---------------------------------------------------------------- 4) alpha-trim, scale to target content width
    a8 = np.clip(rgba[..., 3], 0, 1)
    ys, xs = np.where(a8 > 0.02)
    bx0, bx1 = xs.min(), xs.max() + 1
    by0, by1 = ys.min(), ys.max() + 1
    cw, ch = bx1 - bx0, by1 - by0
    tw = TARGET_W[k]
    scale = tw / float(cw)
    new_w, new_h = tw, int(round(ch * scale))

    def resize_float(arr, size):
        if arr.ndim == 2:
            return np.asarray(Image.fromarray(arr.astype(np.float32), mode='F').resize(size, Image.LANCZOS), dtype=np.float32)
        return np.stack([resize_float(arr[..., c], size) for c in range(arr.shape[2])], -1)

    cropped = rgba[by0:by1, bx0:bx1].copy()
    # premultiplied resize to avoid dark fringes
    pm = np.dstack([cropped[..., :3] * cropped[..., 3:4], cropped[..., 3:4]])
    pm_r = np.clip(resize_float(pm, (new_w, new_h)), 0, 1)
    a_r = np.clip(pm_r[..., 3], 1e-4, 1)
    rgb_r = np.clip(pm_r[..., :3] / a_r[..., None], 0, 1)
    a_r = pm_r[..., 3]
    Hf, Wf = new_h, new_w
    print(f'[mound {k}] content {Wf}x{Hf} scale {scale:.3f}')

    # ---------------------------------------------------------------- 5) sparkle & glints at final resolution
    yy, xx = np.mgrid[0:Hf, 0:Wf].astype(np.float32)
    lumf = rgb_r @ np.array([0.2126, 0.7152, 0.0722], np.float32)

    # ---- fine crystalline sparkles: tiny hard points, denser on bright snow
    n_sp = int(0.00055 * Wf * Hf)
    sy = rng.integers(0, Hf, size=n_sp)
    sx = rng.integers(0, Wf, size=n_sp)
    ok = (a_r[sy, sx] > 0.55) & (lumf[sy, sx] > 0.38) & (rng.random(n_sp) < (0.25 + 0.75 * lumf[sy, sx]))
    sx, sy = sx[ok], sy[ok]
    sp = np.zeros((Hf, Wf, 3), np.float32)
    if len(sx):
        wt = (0.22 + 0.72 * rng.random(len(sx)) ** 2.2)
        # pale cool white, occasionally champagne
        warm = rng.random(len(sx)) < 0.24
        for is_warm in (False, True):
            mm = warm == is_warm
            if mm.any():
                colr = np.array([1.0, 0.93, 0.80], np.float32) if is_warm else np.array([0.86, 0.94, 1.0], np.float32)
                splat_gauss(sp, sx[mm].astype(np.float32), sy[mm].astype(np.float32), 0.72, wt[mm], colr)

    # ---- 4-point star glints (a few dozen, strongest on the crest/rim)
    n_gl = int(20 + 14 * k)
    cand = np.where((a_r > 0.72) & (lumf > 0.52))
    if len(cand[0]) > 0:
        pick = rng.choice(len(cand[0]), size=min(n_gl * 3, len(cand[0])), replace=False)
        px, py = cand[1][pick].astype(np.float32), cand[0][pick].astype(np.float32)
        # prefer the upper half and moon-side rim
        score = lumf[py.astype(int), px.astype(int)] + 0.25 * (1 - py / Hf) + 0.12 * (1 - px / Wf) + 0.25 * rng.random(len(px))
        sel = np.argsort(-score)[:n_gl]
        for i in sel:
            cx0, cy0 = float(px[i]), float(py[i])
            arm = float(rng.uniform(3.5, 11.0) * (0.6 + 0.4 * k))
            thick = rng.uniform(0.65, 1.15)
            inten = rng.uniform(0.35, 0.95)
            rad = int(arm * 2.2 + 4)
            xa, xb = max(0, int(cx0) - rad), min(Wf, int(cx0) + rad + 1)
            ya, yb = max(0, int(cy0) - rad), min(Hf, int(cy0) + rad + 1)
            dx = np.abs(xx[ya:yb, xa:xb] - cx0)
            dy = np.abs(yy[ya:yb, xa:xb] - cy0)
            core = np.exp(-(dx * dx + dy * dy) / (2 * (thick * 1.5) ** 2)) * 1.0
            arms = (np.exp(-dx / (arm * 0.42)) * np.exp(-(dy / thick) ** 2) +
                    np.exp(-dy / (arm * 0.42)) * np.exp(-(dx / thick) ** 2)) * 0.55
            # slight diagonal secondary rays
            d1 = np.abs(dx - dy) * 0.7071
            d2 = np.abs(dx + dy) * 0.7071
            arms2 = (np.exp(-d2 / (arm * 0.20)) * np.exp(-(d1 / (thick * 1.1)) ** 2) +
                     np.exp(-d1 / (arm * 0.20)) * np.exp(-(d2 / (thick * 1.1)) ** 2)) * 0.20
            gl = (core + arms + arms2) * inten
            colr = np.array([1.0, 0.94, 0.83], np.float32) if rng.random() < 0.3 else np.array([0.88, 0.95, 1.0], np.float32)
            sp[ya:yb, xa:xb] += gl[..., None] * colr * (a_r[ya:yb, xa:xb] > 0.35)[..., None]

    rgb_r = 1 - (1 - rgb_r) * (1 - np.clip(sp, 0, 1))

    # ---------------------------------------------------------------- 6) powder & airborne crystals around the rim
    PM = CANVAS_M
    Hc, Wc = Hf + PM * 2, Wf + PM * 2
    out = np.zeros((Hc, Wc, 4), np.float32)
    out[PM:PM + Hf, PM:PM + Wf, :3] = rgb_r
    out[PM:PM + Hf, PM:PM + Wf, 3] = a_r

    # edge points: alpha band 0.05..0.8, more weight near the base and the windward crest
    ab = blur(a_r, 1.2)
    gy, gx = np.gradient(ab)
    edge = (a_r > 0.035) & (a_r < 0.82)
    ey, ex = np.where(edge)
    if len(ex) > 0:
        # outward normal = -grad(alpha) normalized
        nx = -gx[ey, ex]
        ny = -gy[ey, ex]
        nn = np.sqrt(nx * nx + ny * ny) + 1e-6
        nx, ny = nx / nn, ny / nn
        # wind drifts dust toward the right/up on the crest; base dust clings close to the ground
        n_p = 150
        pick = rng.choice(len(ex), size=n_p, replace=True)
        fx = ex[pick].astype(np.float32) + PM
        fy = ey[pick].astype(np.float32) + PM
        base_w = (fy > (PM + Hf * 0.68)).astype(np.float32)
        off = rng.uniform(2.0, 24.0, size=n_p).astype(np.float32) * (0.45 + 0.85 * base_w) * rng.random(n_p).astype(np.float32)
        px = fx + nx[pick] * off * 0.6 + rng.uniform(-14, 22, n_p).astype(np.float32) * (0.3 + 0.7 * rng.random(n_p).astype(np.float32))
        py = fy + ny[pick] * off * 0.5 + rng.uniform(-10, 8, n_p).astype(np.float32) * rng.random(n_p).astype(np.float32) - 8.0 * rng.random(n_p).astype(np.float32)
        col = np.zeros((Hc, Wc, 3), np.float32)
        a_dust = np.zeros((Hc, Wc), np.float32)
        for _ in range(n_p):
            pass
        # vectorised-ish: group by sigma (3 classes)
        cls = rng.choice(3, size=n_p, p=[0.55, 0.33, 0.12])
        for ci, (sg, amp_lo, amp_hi, wy) in enumerate([(0.75, 0.25, 0.85, 0.0), (1.5, 0.14, 0.55, 0.0), (3.4, 0.05, 0.20, 0.0)]):
            mm = cls == ci
            if not mm.any():
                continue
            lay = np.zeros((Hc, Wc, 3), np.float32)
            splat_gauss(lay, px[mm], py[mm], sg, rng.uniform(amp_lo, amp_hi, mm.sum()), np.array([0.86, 0.93, 1.0], np.float32))
            # alpha footprint of the dust (from the cool layer's max channel)
            col += lay
        # bigger out-of-focus crystals, sparse
        for _ in range(7 + 2 * k):
            idx = rng.integers(len(ex))
            ang = rng.uniform(0, 2 * np.pi)
            dd = rng.uniform(8, 46)
            cx0 = ex[idx] + PM + np.cos(ang) * dd + 10
            cy0 = ey[idx] + PM + np.sin(ang) * dd * 0.6 - 6
            sg = rng.uniform(2.2, 5.5)
            lay = np.zeros((Hc, Wc, 3), np.float32)
            splat_gauss(lay, np.array([cx0]), np.array([cy0]), sg, np.array([rng.uniform(0.05, 0.16)]), np.array([0.82, 0.91, 1.0], np.float32))
            col += lay
        mx_ = np.clip(col.max(axis=-1), 1e-4, None)
        dust_a = np.clip(mx_ * 1.30, 0, 1) * 0.92
        # dust colour must be normalised (otherwise faint specks read as dark grey on the snow)
        dust_rgb = np.array([0.87, 0.94, 1.0], np.float32)[None, None, :] * (0.80 + 0.20 * np.clip(col / mx_[..., None], 0, 1))
        old_a = out[..., 3:4]
        new_a = old_a + dust_a[..., None] * (1 - old_a)
        out[..., :3] = (out[..., :3] * old_a + dust_rgb * dust_a[..., None] * (1 - old_a)) / np.maximum(new_a, 1e-4)
        out[..., 3] = new_a[..., 0]

    # soft outer glow hugging the silhouette (very subtle, cold light spill)
    halo = blur(out[..., 3], 7.0)
    halo = np.clip(halo - out[..., 3], 0, 1) * 0.45
    halo_rgb = np.array([0.55, 0.72, 0.92], np.float32)
    # premultiplied "over" halo behind? just place halo where alpha low
    out[..., :3] = out[..., :3] * (1 - (halo * (out[..., 3] < 0.4))[..., None]) + halo_rgb[None, None, :] * (halo * (out[..., 3] < 0.4))[..., None]
    out[..., 3] = np.clip(out[..., 3] + halo * (1 - out[..., 3]) * 0.8, 0, 1)

    # final trim & add a small consistent transparent margin (content ~94-95% of canvas width)
    a_fin = out[..., 3]
    ys, xs = np.where(a_fin > 0.012)
    padx = int(round(Wf * PADX_FRAC))
    pad_y = max(PADY, int(round(Hf * 0.045)))
    tx0, tx1 = max(0, xs.min() - padx), min(Wc, xs.max() + padx + 1)
    ty0, ty1 = max(0, ys.min() - pad_y), min(Hc, ys.max() + pad_y + 1)
    final = out[ty0:ty1, tx0:tx1].copy()
    # report effective content ratio (alpha above 0.02)
    aa_chk = final[..., 3] > 0.02
    rys, rxs = np.where(aa_chk)
    print(f'[mound {k}] content fills {100*(rxs.max()-rxs.min()+1)/final.shape[1]:.1f}% of width, {100*(rys.max()-rys.min()+1)/final.shape[0]:.1f}% of height')
    # re-normalise RGB in transparent pixels to avoid dark/edge halos when filtered
    aa = final[..., 3:4]
    final[..., :3] = np.where(aa > 0.004, np.clip(final[..., :3], 0, 1), np.array([0.80, 0.88, 0.97], np.float32))

    # quantise with dither
    u8 = to_u8(final, rng)
    im = Image.fromarray(u8, 'RGBA')
    print(f'[mound {k}] final {im.size[0]}x{im.size[1]}')

    suffix = '' if tag == 'final' else f'-{tag}'
    exp_out = os.path.join(EXPORT_DIR, f'mound-{k}{suffix}.png')
    im.save(exp_out)
    pv = im
    if tag == 'final':
        os.makedirs(SITE_IMG_DIR, exist_ok=True)
        site_out = os.path.join(SITE_IMG_DIR, f'mound-{k}.png')
        im.save(site_out, optimize=True)
        print(f'  wrote {site_out} ({os.path.getsize(site_out)//1024} KB)')

    # ---- previews: on a dark-blue card + in context over the miss background
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    card_w = 1000
    card_h = int(im.size[1] / im.size[0] * card_w) + 40
    card = Image.new('RGB', (card_w, card_h), (10, 26, 46))
    sc = min(1.0, (card_w - 40) / im.size[0])
    sm = im.resize((int(im.size[0] * sc), int(im.size[1] * sc)), Image.LANCZOS)
    card.paste(sm, ((card_w - sm.size[0]) // 2, (card_h - sm.size[1]) // 2), sm)
    pv_name = f'draft-mound-{k}.jpg' if tag != 'final' else f'preview-mound-{k}.jpg'
    card.save(os.path.join(PREVIEW_DIR, pv_name), quality=92)

    bg_path = os.path.join(EXPORT_DIR, 'bg-miss-portrait.png')
    if not os.path.exists(bg_path):
        bg_path = os.path.join(EXPORT_DIR, 'bg-miss-portrait-draft.png')
    if os.path.exists(bg_path):
        bg = Image.open(bg_path).convert('RGBA')
        bw, bh = bg.size
        # real front-end sizing on a 390px-wide phone: widths 172 / 258 / 312 CSS px, bottom anchored at 91.5% vh
        tier_w_css = {1: 172, 2: 258, 3: 312}[k]
        show_w = int(round(bw * tier_w_css / 390.0))
        s2 = show_w / im.size[0]
        mm = im.resize((show_w, int(im.size[1] * s2)), Image.LANCZOS)
        bottom_margin = int(bh * 0.085)
        bg.alpha_composite(mm, ((bw - mm.size[0]) // 2, bh - mm.size[1] - bottom_margin))
        ctx = bg.convert('RGB')
        ctx = ctx.resize((720, 1280), Image.LANCZOS)
        ctx.save(os.path.join(PREVIEW_DIR, f'draft-context-mound-{k}.jpg' if tag != 'final' else f'preview-context-mound-{k}.jpg'), quality=92)

    return exp_out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mound', type=int, default=0)
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--tag', default='preview')
    a = ap.parse_args()
    ks = [1, 2, 3] if a.all else [a.mound]
    for k in ks:
        post_mound(k, a.tag)


if __name__ == '__main__':
    main()
