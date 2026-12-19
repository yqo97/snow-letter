"""Builds review sheets for the snow-confess art deliverables.

  python contact_sheet.py

Outputs (screenshots/art/):
  preview-mound-tiers-390.jpg   real 390x844 phone layout: tier widths 172/258/312 CSS px on bg-miss-portrait
  preview-mound-sheet.jpg       three mounds at their true relative widths, bottom aligned, on dark blue
  preview-bg-contact.jpg        2x2 contact sheet of the four final backgrounds
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
IMG = os.path.join(ROOT, 'site', 'assets', 'img')
EXP = os.path.join(HERE, 'exports')
OUT = os.path.join(ROOT, 'screenshots', 'art')
os.makedirs(OUT, exist_ok=True)


def tier_comp():
    bg = Image.open(os.path.join(IMG, 'bg-miss-portrait.webp')).convert('RGBA')
    vw, vh = 390, 844
    target_w, target_h = vw * 2, vh * 2
    s = max(target_w / bg.size[0], target_h / bg.size[1])
    nw, nh = int(round(bg.size[0] * s)), int(round(bg.size[1] * s))
    bg = bg.resize((nw, nh), Image.LANCZOS)
    left, top = (nw - target_w) // 2, (nh - target_h) // 2
    bg = bg.crop((left, top, left + target_w, top + target_h))
    base_y = int(target_h * 0.915)
    for k, cssw in [(1, 172), (2, 258), (3, 312)]:
        m = Image.open(os.path.join(IMG, f'mound-{k}.png')).convert('RGBA')
        w = cssw * 2
        h = int(round(m.size[1] * w / m.size[0]))
        m2 = m.resize((w, h), Image.LANCZOS)
        bg.alpha_composite(m2, ((vw * 2 - w) // 2, base_y - h))
    bg.convert('RGB').save(os.path.join(OUT, 'preview-mound-tiers-390.jpg'), quality=92)


def mound_sheet():
    W, H = 1480, 760
    # dark-blue gradient card
    sheet = Image.new('RGB', (W, H), (9, 22, 40))
    px = sheet.load()
    for y in range(H):
        t = y / H
        c = (int(11 + 12 * t), int(26 + 20 * t), int(46 + 26 * t))
        for x in range(W):
            px[x, y] = c
    base_y = H - 70
    gap = 44
    ims = [Image.open(os.path.join(IMG, f'mound-{k}.png')).convert('RGBA') for k in (1, 2, 3)]
    # scale relative widths 800 / 1140 / 1480 to fit 1480 - gaps
    total = 800 + 1140 + 1480
    avail = W - 2 * gap - 2 * 40
    sc = avail / total
    x = 40
    for k, im in enumerate(ims, 1):
        w = int(round([800, 1140, 1480][k - 1] * sc))
        h = int(round(im.size[1] * w / im.size[0]))
        m = im.resize((w, h), Image.LANCZOS)
        sheet.paste(m, (x, base_y - h), m)
        x += w + gap
    d = ImageDraw.Draw(sheet)
    f_y = base_y + 14
    d.text((44, f_y), 'mound-1  content 800px', fill=(170, 195, 220))
    d.text((44 + int(800 * sc) + gap, f_y), 'mound-2  content 1140px', fill=(170, 195, 220))
    d.text((44 + int((800 + 1140) * sc) + 2 * gap, f_y), 'mound-3  content 1480px', fill=(170, 195, 220))
    sheet.save(os.path.join(OUT, 'preview-mound-sheet.jpg'), quality=92)


def bg_contact():
    names = ['miss-portrait', 'love-portrait', 'miss-landscape', 'love-landscape']
    cell_w, cell_h = 620, 800
    sheet = Image.new('RGB', (cell_w * 2 + 60, cell_h * 2 + 90), (8, 16, 30))
    d = ImageDraw.Draw(sheet)
    pos = [(20, 20), (cell_w + 40, 20), (20, cell_h + 60), (cell_w + 40, cell_h + 60)]
    for n, (px_, py_) in zip(names, pos):
        im = Image.open(os.path.join(OUT, f'preview-bg-{n}.jpg')).convert('RGB')
        im.thumbnail((cell_w, cell_h), Image.LANCZOS)
        tile = Image.new('RGB', (cell_w, cell_h), (6, 12, 24))
        tile.paste(im, ((cell_w - im.size[0]) // 2, (cell_h - im.size[1]) // 2))
        sheet.paste(tile, (px_, py_))
        d.text((px_ + 4, py_ - 16), f'bg-{n}', fill=(190, 210, 230))
    sheet.save(os.path.join(OUT, 'preview-bg-contact.jpg'), quality=90)


if __name__ == '__main__':
    tier_comp()
    mound_sheet()
    bg_contact()
    print('contact sheets written')
