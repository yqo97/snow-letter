"""Procedural snow-laden fir trees for the snow-confess key art.

Each tree is drawn with supersampled Pillow strokes into two masks (body / snow caps),
then composited onto the canvas with a moon-side lighting gradient, rim light and haze.
No external assets; deterministic from a numpy Generator.
"""
import math
import numpy as np
from PIL import Image, ImageDraw


def _bez(p0, p1, p2, t):
    u = 1.0 - t
    return (u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
            u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1])


def _lerp(a, b, t):
    return a + (b - a) * t


def render_fir(height_px, rng, snow=0.75, width=0.30, ss=2, detail=1.0):
    """Render one fir. Returns (body_mask, snow_mask, base_cx, base_cy) float32 arrays."""
    H = float(height_px) * ss
    Wt = int(round(H * 1.40)) + 4
    Ht = int(round(H * 1.14)) + 4
    cx = Wt * 0.5
    by = Ht - H * 0.05

    body = Image.new('L', (Wt, Ht), 0)
    db = ImageDraw.Draw(body)
    snowm = Image.new('L', (Wt, Ht), 0)
    ds = ImageDraw.Draw(snowm)

    def P(xu, tu):
        return (cx + xu * H, by - tu * H)

    small = height_px < 72.0
    tiny = height_px < 42.0
    lean = float(rng.uniform(-0.028, 0.028))
    asym = float(rng.uniform(-0.10, 0.10))

    # ---- trunk with root flare
    if not tiny:
        nseg = 10
        for k in range(nseg):
            ta = k / nseg
            tb = (k + 1) / nseg
            tm = 0.5 * (ta + tb)
            w = max(1, int(round(0.020 * H * (1.0 - 0.86 * tm))))
            db.line([P(lean * ta * ta, ta * 0.94), P(lean * tb * tb, tb * 0.94)], fill=255, width=w)
        for s in (-1, 1):
            db.line([P(0.0, 0.050), P(s * 0.038, -0.012)], fill=255, width=max(1, int(round(0.013 * H))))
        # a few bare lower twigs near the base
        for _ in range(2):
            t0 = rng.uniform(0.05, 0.13)
            s = rng.choice([-1, 1])
            L = rng.uniform(0.06, 0.11)
            db.line([P(0, t0), P(s * L * 0.55, t0 - 0.01), P(s * L, t0 - 0.05)], fill=230,
                    width=max(1, int(round(0.006 * H))))
    else:
        db.line([P(0, 0.0), P(lean, 0.92)], fill=255, width=max(1, int(round(0.030 * H))))

    # ---- whorls of drooping, snow-laden boughs
    nt = int(np.clip((12.0 + height_px / 42.0) * detail, 7, 30))
    nt = max(5, int(round(nt * rng.uniform(0.92, 1.1))))
    tier_shift = rng.uniform(0.0, 0.5)

    for i in range(nt):
        u = (i + tier_shift * (0.3 if i < 2 else 1.0)) / (nt - 1.0 + 0.2)
        u = min(1.0, u)
        t0 = 0.075 + 0.875 * (u ** 1.04) + float(rng.uniform(-0.018, 0.018)) * (1 - u * 0.6)
        # main length profile: widest around the lower third, short at top
        lprof = ((1.0 - t0) ** 0.72) * (0.72 + 0.40 * math.sin(min(1.0, u * 1.35 + 0.22) * math.pi * 0.62))
        for s in (-1, 1):
            if rng.random() < (0.10 + 0.10 * u):
                continue
            jitter_len = rng.uniform(0.62, 1.22)
            side_bias = 1.0 + (asym if s > 0 else -asym)
            L = width * lprof * jitter_len * side_bias * 1.02
            if L < 0.012:
                continue
            droop = L * rng.uniform(0.28, 0.58) * (0.85 + 0.30 * (1 - u))
            upturn = L * rng.uniform(0.03, 0.16) * (0.55 + 0.6 * u)
            p0 = P(lean * t0 * t0, t0)
            p1 = P(s * L * 0.40, t0 + upturn)
            ty = max(0.012, t0 - droop + 0.10 * L)
            p2 = P(s * L, ty)
            K = 9 if small else 13
            pts = [_bez(p0, p1, p2, j / K) for j in range(K + 1)]

            # main bough: thin tapered core
            for j in range(K):
                w = max(1, int(round(0.0125 * H * (1.0 - 0.78 * j / K))))
                db.line([pts[j], pts[j + 1]], fill=255, width=w)

            # sub-branches (twigs) first, then needles over everything
            twigs = []
            if not small:
                n_tw = 6
                for _ in range(n_tw):
                    fpos = rng.uniform(0.16, 0.96)
                    bx, byy = _bez(p0, p1, p2, fpos)
                    jj = min(K - 1, int(fpos * K))
                    ang = math.atan2(pts[jj + 1][1] - pts[jj][1], pts[jj + 1][0] - pts[jj][0])
                    ln = L * H * rng.uniform(0.14, 0.34) * (1.0 - 0.25 * fpos)
                    a2 = ang + s * rng.uniform(0.30, 1.25)
                    ex = bx + math.cos(a2) * ln
                    ey = byy + math.sin(a2) * ln + 0.34 * ln
                    ex2 = bx + (ex - bx) * 0.55
                    ey2 = byy + (ey - byy) * 0.55 + 0.02 * ln
                    db.line([(bx, byy), (ex2, ey2), (ex, ey)], fill=255,
                            width=max(1, int(round(0.0052 * H))), joint='curve')
                    twigs.append((bx, byy, ex, ey, ln))

            # needle sprays along the bough: fine, feathery, pointing down / outward
            if not small:
                n_spray = 6 if not tiny else 3
                for j in range(1, K):
                    px, py = pts[j]
                    for _ in range(n_spray):
                        aa = rng.uniform(0.18, 2.45)
                        ln = H * rng.uniform(0.010, 0.030) * (1.0 - 0.42 * j / K)
                        dx = (1 if s > 0 else -1) * abs(math.cos(aa)) * ln * rng.uniform(0.35, 1.0)
                        dy = abs(math.sin(aa)) * ln
                        db.line([(px, py), (px + dx, py + dy)], fill=240,
                                width=max(1, int(round(0.0024 * H))))
                        if rng.random() < 0.45:
                            db.line([(px + dx * 0.35, py + dy * 0.35), (px + dx * 1.15, py + dy * 0.95)], fill=215,
                                    width=max(1, int(round(0.0018 * H))))
                # needle fans on twigs
                for (bx, byy, ex, ey, ln) in twigs:
                    for q in range(1, 7):
                        fq = q / 6.0
                        qx = bx + (ex - bx) * fq
                        qy = byy + (ey - byy) * fq + 0.10 * ln * (fq * fq)
                        for _ in range(3):
                            aa = rng.uniform(0.30, 2.35)
                            ln2 = H * rng.uniform(0.008, 0.022) * (0.7 + 0.5 * rng.random())
                            db.line([(qx, qy), (qx + (1 if s > 0 else -1) * abs(math.cos(aa)) * ln2 * 0.8,
                                                qy + abs(math.sin(aa)) * ln2)], fill=232,
                                    width=max(1, int(round(0.0022 * H))))

            # splinter sprigs at the branch tip for a feathered outline
            if not small:
                ex, ey = pts[K]
                for _ in range(4):
                    aa = rng.uniform(0.1, 1.5)
                    ln = H * rng.uniform(0.010, 0.028)
                    db.line([(ex, ey), (ex + s * abs(math.cos(aa)) * ln, ey + abs(math.sin(aa)) * ln)], fill=238,
                            width=max(1, int(round(0.0022 * H))))

            # ---- snow "pillows" lying along the top edge of the bough
            if rng.random() < snow * (0.98 - 0.18 * u):
                f_start = rng.uniform(0.10, 0.34)
                f_end = rng.uniform(0.82, 1.0)
                # local density of snow cover; some parts bare
                f = f_start
                seg_len_px = max(4.0, L * H * 0.9)
                while f < f_end:
                    prog = (f - f_start) / max(1e-4, f_end - f_start)
                    env = math.sin(min(1.0, prog * 1.25) * math.pi * 0.62) * (1.0 - 0.35 * f)
                    rad = H * rng.uniform(0.0038, 0.0105) * (0.55 + 0.75 * env) * (0.7 + 0.5 * snow)
                    px, py = _bez(p0, p1, p2, f)
                    # top edge: offset upward (and slightly outward) by the blob radius
                    ox = px + s * rad * 0.35
                    oy = py - rad * 0.62
                    # elongated ellipse roughly along branch tangent
                    jj = min(K - 1, int(f * K))
                    tx = pts[jj + 1][0] - pts[jj][0]
                    tyv = pts[jj + 1][1] - pts[jj][1]
                    angd = math.degrees(math.atan2(tyv, tx))
                    # draw as a small rotated polygon blob (ellipse via bbox is axis aligned: acceptable since boughs are near horizontal)
                    ds.ellipse([ox - rad * 1.55, oy - rad * 0.95, ox + rad * 1.55, oy + rad * 0.85], fill=255)
                    # tiny peak lobe
                    if rng.random() < 0.35:
                        rr = rad * rng.uniform(0.5, 0.9)
                        ds.ellipse([ox - rr, oy - rr * 1.35, ox + rr, oy + rr * 0.45], fill=255)
                    f += (rad * rng.uniform(0.9, 2.2)) / seg_len_px
                    if rng.random() < 0.05:
                        f += rng.uniform(0.025, 0.075)   # a gap where snow has slipped off
                # small snow dabs on twigs
                for (bx, byy, ex, ey, ln) in twigs:
                    if rng.random() < snow * 0.55:
                        fq = rng.uniform(0.45, 0.95)
                        qx = bx + (ex - bx) * fq
                        qy = byy + (ey - byy) * fq
                        rr = H * rng.uniform(0.0035, 0.0085) * (0.7 + 0.5 * snow)
                        ds.ellipse([qx - rr * 1.7, qy - rr * 1.1, qx + rr * 1.7, qy + rr * 0.5], fill=255)

    # ---- tip snow cap
    tip = P(lean, 0.982)
    r = max(1.0, 0.0095 * H)
    ds.ellipse([tip[0] - r * 0.8, tip[1] - r * 1.2, tip[0] + r * 0.8, tip[1] + r * 1.3], fill=255)
    db.line([P(lean * 0.85, 0.90), P(lean, 0.995)], fill=255, width=max(1, int(round(0.008 * H))))

    fw, fh = int(round(Wt / ss)), int(round(Ht / ss))
    body_s = np.asarray(body.resize((fw, fh), Image.LANCZOS), dtype=np.float32) / 255.0
    snow_s = np.asarray(snowm.resize((fw, fh), Image.LANCZOS), dtype=np.float32) / 255.0
    return body_s, snow_s, cx / ss, by / ss


def stamp_fir(canvas, height_px, rng, base_x, base_y, pal, moon_x, snow=0.75, width=0.30,
              haze=0.15, haze_col=None, ss=2, detail=1.0, alpha=1.0, soft=0.0, contact=True,
              shadow_size=None):
    """Render + composite one fir onto canvas (float RGB, HxWx3)."""
    from paint_lib import blur_xy
    Hc, Wc = canvas.shape[:2]
    body, snowm, bcx, bcy = render_fir(height_px, rng, snow=snow, width=width, ss=ss, detail=detail)

    th, tw = body.shape
    # soften + feather the snow mask a little so it reads as powder rather than paint
    sm_soft = blur_xy(snowm, max(0.6, 0.85), max(0.6, 0.85))
    body_soft = blur_xy(body, max(0.35, 0.45), max(0.35, 0.45))
    if soft > 0:
        body_soft = blur_xy(body_soft, soft, soft)
        snowm = blur_xy(snowm, soft, soft)
    snowm = np.clip(snowm * 0.62 + sm_soft * 0.55, 0, 1)
    body = np.clip(body * 0.55 + body_soft * 0.55, 0, 1)

    x0 = int(round(base_x - bcx))
    y0 = int(round(base_y - bcy))

    yy = np.arange(th, dtype=np.float32)[:, None]
    fx = (np.arange(tw, dtype=np.float32) / max(1, tw - 1))[None, :]
    side = 1.0 if moon_x >= base_x else -1.0
    lf = np.clip(0.5 + 1.25 * side * (fx - 0.5), 0.0, 1.0)
    lf = np.clip(lf, 0.0, 1.0) ** 1.15

    dark, mid, snowc = pal['dark'], pal['mid'], pal['snow']
    body_rgb = dark[None, None, :] + (mid - dark)[None, None, :] * (lf[..., None] * 0.95 + 0.05)

    # moon-facing silhouette rim light on the body
    dsh = max(1, int(round(height_px * 0.012)))
    if side > 0:
        shifted = np.concatenate([body[:, dsh:], np.zeros((th, dsh), np.float32)], axis=1)
    else:
        shifted = np.concatenate([np.zeros((th, dsh), np.float32), body[:, :-dsh]], axis=1)
    edge = np.clip(body - shifted, 0, 1) * (0.35 + 0.65 * lf)
    rim = (mid * 0.55 + snowc * 0.45)
    body_rgb = body_rgb + rim[None, None, :] * (edge[..., None] * 0.80)

    # snow colour varies with clump thickness and light side
    clump = np.clip(snowm * 1.2, 0, 1)
    snow_rgb = snowc[None, None, :] * (0.50 + 0.50 * lf[..., None]) * (0.82 + 0.18 * clump[..., None])
    if pal.get('snow_tint') is not None:
        snow_rgb = snow_rgb * (1 - 0.22 * lf[..., None]) + pal['snow_tint'][None, None, :] * (0.22 * lf[..., None])

    a_body = np.clip(body, 0, 1)
    a_snow = np.clip(snowm, 0, 1) * 0.93
    # body first, snow over it (snow occludes body)
    rgb = body_rgb * a_body[..., None] * (1 - a_snow[..., None]) + snow_rgb * a_snow[..., None]
    a = np.clip(a_body + a_snow * (1 - a_body) * 0.9, 0, 1)

    if haze > 0 and haze_col is not None:
        rgb = rgb * (1 - haze) + haze_col[None, None, :] * a[..., None] * haze

    cx0, cx1 = max(0, x0), min(Wc, x0 + tw)
    cy0, cy1 = max(0, y0), min(Hc, y0 + th)
    if cx1 <= cx0 or cy1 <= cy0:
        return
    sx0, sy0 = cx0 - x0, cy0 - y0
    sx1, sy1 = sx0 + (cx1 - cx0), sy0 + (cy1 - cy0)
    roi = canvas[cy0:cy1, cx0:cx1]
    aa = (a[sy0:sy1, sx0:sx1] * alpha)[..., None]
    canvas[cy0:cy1, cx0:cx1] = roi * (1 - aa) + rgb[sy0:sy1, sx0:sx1] * alpha

    # soft contact shadow / snow glow at the base so the tree sits in the snow
    if contact and height_px >= 60:
        sw = shadow_size if shadow_size else height_px * 0.42
        sh = max(3.0, height_px * 0.075)
        gy0, gy1 = int(base_y - sh * 0.4), int(base_y + sh * 1.1)
        gx0, gx1 = int(base_x - sw * 1.2), int(base_x + sw * 1.2)
        gy0c, gy1c = max(0, gy0), min(Hc, gy1)
        gx0c, gx1c = max(0, gx0), min(Wc, gx1)
        if gy1c > gy0c and gx1c > gx0c:
            gy, gx = np.mgrid[gy0c:gy1c, gx0c:gx1c].astype(np.float32)
            dd = ((gx - base_x) / sw) ** 2 + ((gy - (base_y - sh * 0.15)) / sh) ** 2
            m = np.exp(-dd * 1.4) * 0.42
            roi = canvas[gy0c:gy1c, gx0c:gx1c]
            canvas[gy0c:gy1c, gx0c:gx1c] = roi * (1.0 - m[..., None] * 0.55)
