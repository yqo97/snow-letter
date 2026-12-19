"""Procedural painting helpers for the snow-confess key art.

Pure numpy + Pillow (no scipy). Everything works in float32 sRGB-ish [0,1].
"""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


# ----------------------------------------------------------------------------
# basic math
# ----------------------------------------------------------------------------
def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def col(hexstr):
    hexstr = hexstr.lstrip('#')
    return np.array([int(hexstr[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def screen(a, b):
    return 1.0 - (1.0 - a) * (1.0 - b)


# ----------------------------------------------------------------------------
# noise
# ----------------------------------------------------------------------------
def noise2(shape, cells, rng, resample=Image.BICUBIC):
    """Smooth value noise, `cells` = (cells_x, cells_y). Returns [0,1]."""
    h, w = int(shape[0]), int(shape[1])
    cx = max(1, int(round(cells[0])))
    cy = max(1, int(round(cells[1])))
    g = rng.random((cy + 1, cx + 1)).astype(np.float32)
    im = Image.fromarray(g, mode='F').resize((w, h), resample)
    return np.clip(np.asarray(im, dtype=np.float32), 0.0, 1.0)


def fbm(shape, cells, rng, octaves=5, gain=0.52, lac=2.0, ridged=False):
    """Fractal noise normalised to ~[0,1]."""
    total = np.zeros((int(shape[0]), int(shape[1])), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    cx, cy = float(cells[0]), float(cells[1])
    for _ in range(octaves):
        n = noise2(shape, (cx, cy), rng)
        if ridged:
            n = 1.0 - np.abs(2.0 * n - 1.0)
        total += amp * n
        norm += amp
        amp *= gain
        cx *= lac
        cy *= lac
    return total / norm


def noise1d(n, cells, rng):
    """Smooth 1D value noise in [0,1], cosine interpolated."""
    cells = max(1, int(cells))
    g = rng.random(cells + 3).astype(np.float32)
    xs = np.linspace(0.0, cells, n, dtype=np.float32)
    i = np.floor(xs).astype(np.int32)
    f = xs - i
    f = f * f * (3 - 2 * f)
    return g[i] * (1 - f) + g[i + 1] * f


def noise1d_c(n, cells, rng):
    """Zero-centred 1D noise in [-1,1]."""
    return (noise1d(n, cells, rng) - 0.5) * 2.0


def warp(arr, dx, dy):
    """Bilinear sample arr at (x+dx, y+dy). dx/dy in pixels, same shape as arr."""
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xs = xx + dx
    ys = yy + dy
    xs = np.clip(xs, 0, w - 1.001)
    ys = np.clip(ys, 0, h - 1.001)
    x0 = np.floor(xs).astype(np.int32)
    y0 = np.floor(ys).astype(np.int32)
    fx = (xs - x0).astype(np.float32)
    fy = (ys - y0).astype(np.float32)
    if arr.ndim == 3:
        fx = fx[..., None]
        fy = fy[..., None]
    a = arr[y0, x0]
    b = arr[y0, x0 + 1]
    c = arr[y0 + 1, x0]
    d = arr[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


# ----------------------------------------------------------------------------
# blur (Pillow F-mode blur is unsupported, so: separable box passes in numpy)
# ----------------------------------------------------------------------------
def _box1d(a, r, axis):
    if r <= 0:
        return a
    n = a.shape[axis]
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r, r)
    ap = np.pad(a, pad, mode='edge')
    cs = np.cumsum(ap, axis=axis, dtype=np.float64)
    zshape = list(a.shape)
    zshape[axis] = 1
    cs = np.concatenate([np.zeros(zshape, dtype=np.float64), cs], axis=axis)
    hi_sl = [slice(None)] * a.ndim
    lo_sl = [slice(None)] * a.ndim
    hi_sl[axis] = slice(2 * r + 1, 2 * r + 1 + n)
    lo_sl[axis] = slice(0, n)
    out = (cs[tuple(hi_sl)] - cs[tuple(lo_sl)]) / float(2 * r + 1)
    return out.astype(np.float32)


def _resize_f(a, size, resample=Image.BILINEAR):
    if a.ndim == 2:
        return np.asarray(Image.fromarray(np.ascontiguousarray(a, dtype=np.float32), mode='F').resize(size, resample),
                          dtype=np.float32)
    return np.stack([_resize_f(a[..., c], size, resample) for c in range(a.shape[2])], axis=-1)


def blur_xy(a, sx, sy, passes=3):
    """Approximate gaussian blur with separate x/y sigma (pixels)."""
    a = np.asarray(a, dtype=np.float32)
    h, w = a.shape[:2]
    rx = int(round(sx)) if sx > 0 else 0
    ry = int(round(sy)) if sy > 0 else 0
    if rx == 0 and ry == 0:
        return a
    # large kernels: downsample first for speed
    f = 1
    big = max(rx, ry)
    if big > 10:
        f = min(8, max(2, int(big // 6)))
        sw, sh = max(2, w // f), max(2, h // f)
        a = _resize_f(a, (sw, sh), Image.BILINEAR)
        rx = int(round(rx / f))
        ry = int(round(ry / f))
    for _ in range(passes):
        if ry > 0:
            a = _box1d(a, ry, 0)
        if rx > 0:
            a = _box1d(a, rx, 1)
    if f > 1:
        a = _resize_f(a, (w, h), Image.BICUBIC)
    return np.clip(a, 0.0, 1.0) if False else a


def blur(a, sigma, passes=3):
    return blur_xy(a, sigma, sigma, passes)


# ----------------------------------------------------------------------------
# stars / splats
# ----------------------------------------------------------------------------
def splat_gauss(layer, xs, ys, sigma, weights, color, clip=True):
    """Add gaussian splats into RGB layer. sigma scalar, weights (n,), color (3,)."""
    h, w = layer.shape[:2]
    rad = int(math.ceil(3.0 * sigma))
    ky, kx = np.mgrid[-rad:rad + 1, -rad:rad + 1].astype(np.float32)
    k = np.exp(-(kx * kx + ky * ky) / (2.0 * sigma * sigma))
    for x, y, wt in zip(xs, ys, weights):
        ix, iy = int(round(float(x))), int(round(float(y)))
        x0, x1 = ix - rad, ix + rad + 1
        y0, y1 = iy - rad, iy + rad + 1
        if x1 <= 0 or y1 <= 0 or x0 >= w or y0 >= h:
            continue
        sx0, sy0 = max(0, -x0), max(0, -y0)
        sx1, sy1 = k.shape[1] - max(0, x1 - w), k.shape[0] - max(0, y1 - h)
        if sx1 <= sx0 or sy1 <= sy0:
            continue
        layer[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] += (
            k[sy0:sy1, sx0:sx1, None] * wt * color[None, None, :])
    return layer


# ----------------------------------------------------------------------------
# 8-bit <-> float srgb-ish
# ----------------------------------------------------------------------------
def to_u8(img, rng=None):
    x = np.clip(img, 0.0, 1.0) * 255.0
    if rng is not None:
        x = x + rng.uniform(-0.5, 0.5, size=x.shape).astype(np.float32)
    return np.clip(np.rint(x), 0, 255).astype(np.uint8)


def save_rgb(img, path, **kw):
    u8 = to_u8(img)
    Image.fromarray(u8, 'RGB').save(path, **kw)
