/* 雪夜来信 v4 · 失败页的英文信笺
   无规则坠落的字母 → 失重聚拢 → 成词停留 → 像素级碎裂 / 冷光上浮 / 雪雾 */
(function () {
  'use strict';
  const U = window.SnowUtil;
  const {
    TAU, clamp, lerp, smoothstep, easeOutCubic, easeInCubic, easeInOutCubic,
    easeOutQuint, easeInOutQuint, mulberry32, makeCanvas, radialSprite, hash
  } = U;

  function makeGlint(size) {
    size = size || 64;
    const c = makeCanvas(size, size);
    const x = c.getContext('2d');
    const h = size / 2;
    // 四芒星：十字光 + 星核，预热一次，绘制时只做加法。
    x.globalCompositeOperation = 'lighter';
    const drawRay = (len, thick, alpha) => {
      const g = x.createLinearGradient(h, h - len, h, h + len);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(245,252,255,' + alpha + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(h - thick, h); x.lineTo(h, h - len); x.lineTo(h + thick, h); x.lineTo(h, h + len);
      x.closePath(); x.fill();
    };
    drawRay(h * 0.96, h * 0.055, 0.75);
    x.save(); x.translate(h, h); x.rotate(Math.PI / 4); x.translate(-h, -h);
    drawRay(h * 0.46, h * 0.032, 0.5);
    x.restore();
    const g = x.createRadialGradient(h, h, 0, h, h, h * 0.23);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.3, 'rgba(222,244,255,.72)');
    g.addColorStop(1, 'rgba(160,214,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return c;
  }

  function samplePalette(R) {
    const pal = [
      [249, 253, 255], [249, 253, 255], [226, 243, 255],
      [197, 227, 255], [158, 207, 247], [255, 248, 237]
    ];
    return pal[Math.floor(R() * pal.length) % pal.length];
  }

  class LetterStage {
    constructor(canvas, opts) {
      opts = opts || {};
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.reduced = !!opts.reduced;
      this.w = 0; this.h = 0; this.dpr = 1;
      this.tier = 0;
      this.ready = false;
      this.baseWord = null;
      this.wordCanvas = null;
      this.wordImage = null;
      this.box = null;
      this.glint = makeGlint(64);
      this.glow = radialSprite(256, [
        [0, 'rgba(168,214,255,.36)'], [0.42, 'rgba(108,172,238,.16)'],
        [0.74, 'rgba(72,134,218,.055)'], [1, 'rgba(42,92,180,0)']
      ]);
      this.fallbackMist = radialSprite(256, [
        [0, 'rgba(214,238,255,.34)'], [0.38, 'rgba(172,216,252,.19)'],
        [0.72, 'rgba(135,189,242,.06)'], [1, 'rgba(100,160,230,0)']
      ]);
      this.atlas = opts.atlas || null;
      this.cells = opts.cells || [];
      this.groups = opts.groups || { crystals: [], dust: [], soft: [] };
      this.mistImg = opts.mistImg || null;
      this.kind = 'boot';
      this._dissolveInit = false;
      this._cleared = false;
      this.debug = { particles: 0, drawMs: 0, atlas: !!this.atlas };
    }

    setAssets(assets) {
      if (!assets) return;
      this.atlas = assets.atlas || this.atlas;
      this.cells = assets.cells || this.cells;
      this.groups = assets.groups || this.groups;
      this.mistImg = assets.mist || this.mistImg;
      this.debug.atlas = !!this.atlas;
    }

    start(tierIndex) {
      this.tier = clamp(tierIndex | 0, 0, 2);
      this._dissolveInit = false;
      this._cleared = false;
      this.kind = 'word';
      this._layout();
    }

    resize() {
      if (!this.ready) return;
      const oldTier = this.tier;
      this._layout();
      this.tier = oldTier;
    }

    _layout() {
      const w = window.innerWidth, h = window.innerHeight;
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const dpr = U.pickDeviceDpr(coarse ? 1.5 : SNOW_FX_DBS.fx);
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);

      const tierCfg = window.SNOW.TIERS[this.tier] || window.SNOW.TIERS[0];
      const word = tierCfg.word;
      const compact = h < 540 && w > h;
      const centerY = h * (compact ? 0.305 : 0.342);
      const maxW = Math.min(w * 0.82, 940);
      let fontSize = clamp(Math.min(w * 0.155, h * 0.13), 60, 148);
      const ss = dpr * 1.3;      // 精灵超采样倍率
      const measureCanvas = makeCanvas(8, 8).getContext('2d');
      const setFont = (ctx, size) => {
        ctx.font = '600 ' + size + 'px "Cormorant Garamond", "Times New Roman", Georgia, serif';
      };
      setFont(measureCanvas, fontSize);
      let total = 0, tracking = fontSize * 0.072;
      const tmpWidths = [];
      for (let i = 0; i < word.length; i++) {
        if (word[i] === ' ') { tmpWidths.push(fontSize * 0.30); total += fontSize * 0.30; continue; }
        const mw = measureCanvas.measureText(word[i]).width;
        tmpWidths.push(mw); total += mw;
      }
      total += tracking * Math.max(0, word.length - 1);
      if (total > maxW) {
        const k = maxW / total;
        fontSize = Math.max(42, fontSize * k);
        tracking = fontSize * 0.072;
        setFont(measureCanvas, fontSize);
        total = 0;
        for (let i = 0; i < word.length; i++) {
          if (word[i] === ' ') { tmpWidths[i] = fontSize * 0.30; total += tmpWidths[i]; continue; }
          tmpWidths[i] = measureCanvas.measureText(word[i]).width;
          total += tmpWidths[i];
        }
        total += tracking * Math.max(0, word.length - 1);
      }
      setFont(measureCanvas, fontSize);

      // 每个字独立预渲染成精灵（冰白→淡蓝渐变、极轻的冷光晕、细微内亮）。
      const makeSprite = (ch) => {
        const m = measureCanvas.measureText(ch);
        const asc = Math.ceil(m.actualBoundingBoxAscent || fontSize * 0.72);
        const desc = Math.ceil(Math.max(0, m.actualBoundingBoxDescent || 0));
        const adv = m.width;
        const pad = 14;
        const cw = Math.ceil(adv * ss + pad * 2);
        const chh = Math.ceil((asc + desc) * ss + pad * 2);
        const c = makeCanvas(cw, chh);
        const x = c.getContext('2d');
        x.scale(ss, ss);
        x.font = '600 ' + fontSize + 'px "Cormorant Garamond", "Times New Roman", Georgia, serif';
        x.textAlign = 'center';
        x.textBaseline = 'alphabetic';
        const px = pad + adv / 2;
        const py = pad + asc;
        // 冷光晕（先在离屏画，不影响之后清晰层）
        x.save();
        x.shadowColor = 'rgba(142,199,255,.50)';
        x.shadowBlur = Math.max(7, fontSize * 0.15);
        x.fillStyle = 'rgba(215,237,255,.9)';
        x.fillText(ch, px, py);
        x.restore();
        const g = x.createLinearGradient(0, py - asc, 0, py + desc + 2);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.36, '#f2f9ff');
        g.addColorStop(0.72, '#c7e2f8');
        g.addColorStop(1, '#8db9e1');
        x.fillStyle = g;
        x.fillText(ch, px, py);
        // 顶部一丝更亮的霜线
        x.save();
        x.beginPath(); x.rect(px - adv / 2, py - asc, adv, asc * 0.42); x.clip();
        x.fillStyle = 'rgba(255,255,255,.23)';
        x.fillText(ch, px, py);
        x.restore();
        return {
          canvas: c, ss, adv, asc, desc, pad,
          cssW: cw / ss, cssH: chh / ss,
          centerLeft: cw / 2 / ss,
          centerTop: (pad + (asc - desc) / 2) * 1,
          fontSize
        };
      };

      const unique = Array.from(new Set(word.replace(/ /g, '').split(''))).concat(
        'WSHVKMRF'.split('').filter((c) => !word.includes(c)).slice(0, 3)
      );
      const sprites = {};
      for (const ch of unique) sprites[ch] = makeSprite(ch);
      this.sprites = sprites;
      this.fontSize = fontSize;

      // 目标字位：按词宽居中排开。
      let cursor = (w - total) / 2;
      const metrics = measureCanvas.measureText('H');
      const ascAll = Math.ceil(metrics.actualBoundingBoxAscent || fontSize * 0.72);
      const descAll = Math.ceil(Math.max(0, metrics.actualBoundingBoxDescent || 0));
      const baselineY = centerY + (ascAll - descAll) / 2;
      const slots = [];
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        if (ch === ' ') { cursor += tmpWidths[i] + tracking; continue; }
        const spr = sprites[ch];
        const cx = cursor + tmpWidths[i] / 2;
        const cy = baselineY - (spr.asc - spr.desc) / 2;
        slots.push({ char: ch, cx, cy, sprite: spr, index: i });
        cursor += tmpWidths[i] + tracking;
      }
      this.layout = { word, fontSize, tracking, centerY, baselineY, slots, total };

      const pad = 18;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const s of slots) {
        const sp = s.sprite;
        minX = Math.min(minX, s.cx - sp.cssW / 2);
        maxX = Math.max(maxX, s.cx + sp.cssW / 2);
        minY = Math.min(minY, s.cy - sp.centerTop);
        maxY = Math.max(maxY, s.cy + (sp.cssH - sp.centerTop));
      }
      const box = {
        left: Math.floor(minX - pad), top: Math.floor(minY - pad),
        right: Math.ceil(maxX + pad), bottom: Math.ceil(maxY + pad)
      };
      box.w = box.right - box.left; box.h = box.bottom - box.top;
      this.box = box;
      this.visual = { left: minX, right: maxX, top: minY, bottom: maxY, cy: centerY };

      // 预渲染整词（停留时直接贴图；消融时用其像素做 alpha 侵蚀）。
      const wc = makeCanvas(Math.ceil(box.w * dpr), Math.ceil(box.h * dpr));
      const wx = wc.getContext('2d');
      wx.setTransform(dpr, 0, 0, dpr, -box.left * dpr, -box.top * dpr);
      for (const s of slots) {
        const sp = s.sprite;
        wx.drawImage(sp.canvas, s.cx - sp.cssW / 2, s.cy - sp.centerTop, sp.cssW, sp.cssH);
      }
      this.baseWord = wc;
      this.wordCanvas = makeCanvas(wc.width, wc.height);
      this.wordCtx = this.wordCanvas.getContext('2d', { willReadFrequently: true });
      this.wordCtx.clearRect(0, 0, this.wordCanvas.width, this.wordCanvas.height);
      this.wordCtx.drawImage(wc, 0, 0);
      const baseImage = this.wordCtx.getImageData(0, 0, this.wordCanvas.width, this.wordCanvas.height);
      this.wordImageData = baseImage;
      this.wordImage = {
        data: baseImage.data,
        width: baseImage.width,
        height: baseImage.height,
        active: [],
        thresholds: null
      };
      this._buildErosionMap();

      // v4 字母编排：反弧 + 一高一低。
      // 六个目标字母先落进一条两端高、中央低的谷形反弧（∪），但不再被按在同一条
      // 水平线上：从左到右逐个高/低交错，像被风拨了一下的六颗星，也像一场还没
      // 停住的雪。每个字只跟反弧的切线轻斜，随后按中段先行、两端随后的节奏收拢。
      const compactArc = h < 540 && w > h;
      const arcHalf = Math.min(w * (compactArc ? 0.36 : 0.40), 480) * 0.985;
      const lift = fontSize * (compactArc ? 0.38 : 0.66);
      const sag = fontSize * (compactArc ? 0.70 : 1.38);
      const alt = fontSize * (compactArc ? 0.24 : 0.50);
      const power = 1.65;
      // 谷形反弧：u=±1（两端）在 centerY-lift 的高处，u=0（中央）落到 centerY-lift+sag。
      const arcY = (u) => centerY - lift + sag * (1 - Math.pow(Math.abs(u), power));
      const pts = [];
      for (let k = 0; k <= 48; k++) {
        const u = -1 + (2 * k) / 48;
        pts.push({ x: w / 2 + u * arcHalf, y: arcY(u) });
      }
      this.arc = {
        half: arcHalf, centerY, lift, sag, alt, power, pts, compact: compactArc,
        centerX: w / 2, reversed: true,
        rimY: centerY - lift, bottomY: centerY - lift + sag
      };
      const targets = [];
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        // 等距的 u：六枚字母按 0.4 的步长排开（-1,-.6,-.2,.2,.6,1）。
        // 偶数位（N/T/E）在反弧之上，奇数位（O/Y/T）落在反弧之下：一高一低，
        // 不是一条齐平的横线；整体仍是一条中间低、两端高的谷形反弧。
        const u = slots.length > 1 ? -1 + (2 * i) / (slots.length - 1) : 0;
        const baseY = arcY(u);
        const offset = (i % 2 === 0 ? -1 : 1) * alt;
        const x0 = w / 2 + u * arcHalf;
        targets.push({
          char: s.char, sprite: s.sprite, u, idx: i,
          x0, y0: baseY + offset, baseY, alt: offset,
          rot0: -u * (compactArc ? 0.10 : 0.115),
          tx: s.cx, ty: s.cy,
          delay: Math.abs(u) * 0.10,
          inDelay: i * 0.062
        });
      }
      this.targets = targets;
      this.particles = targets;

      // 幽灵字母：左右各两枚，悬在谷形反弧上方的夜空里（反弧让出了中央的空位），
      // 像远处被风吹散、还没落定的回声；始终很淡，不参与阅读。
      this.ghosts = [];
      if (!compactArc) {
        const pool = 'WHKMFX'.split('').filter((c) => !word.includes(c));
        const specs = [
          [-0.64, -1.52, -0.11, 0.32],
          [-0.30, -1.92, 0.08, 0.26],
          [0.30, -1.92, -0.08, 0.27],
          [0.64, -1.52, 0.11, 0.34]
        ];
        for (let i = 0; i < specs.length; i++) {
          const sp = specs[i];
          const ch = pool[i % pool.length] || 'W';
          const spr = sprites[ch] || makeSprite(ch);
          sprites[ch] = spr;
          this.ghosts.push({
            sprite: spr, x: w / 2 + sp[0] * arcHalf, y: centerY + fontSize * sp[1],
            rot: sp[2], scale: sp[3], phase: i * 1.7 + 0.4
          });
        }
      }
      this.wordMotes = [];
      this.wordMist = [];
      this._dissolveInit = false;
      this._cleared = false;
      this.ready = true;
    }

    _buildErosionMap() {
      const im = this.wordImage;
      if (!im) return;
      const { data, width: W, height: H } = im;
      // 平滑 value noise（两档）——让碎裂成簇，而不是均匀粉化。
      const R = mulberry32(0x51f0a + this.tier * 17 + W * 3 + H);
      const makeGrid = (n) => {
        const g = new Float32Array((n + 1) * (n + 1));
        for (let i = 0; i < g.length; i++) g[i] = R();
        return { g, n };
      };
      const g1 = makeGrid(14), g2 = makeGrid(38);
      const sample = (G, u, v) => {
        const x = clamp(u, 0, 0.9999) * G.n, y = clamp(v, 0, 0.9999) * G.n;
        const i = Math.floor(x), j = Math.floor(y);
        let fx = x - i, fy = y - j;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const A = G.g[j * (G.n + 1) + i], B = G.g[j * (G.n + 1) + i + 1];
        const Cc = G.g[(j + 1) * (G.n + 1) + i], D = G.g[(j + 1) * (G.n + 1) + i + 1];
        return lerp(lerp(A, B, fx), lerp(Cc, D, fx), fy);
      };
      const active = [];
      const thresholds = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const a = data[i + 3];
          if (a < 4) continue;
          const u = x / W, v = y / H;
          // 从字的中心 / 中上部先开始，向两端和上下蔓延
          const dx = (u - 0.5) / 0.5, dy = (v - 0.48) / 0.55;
          const radial = clamp(Math.sqrt(dx * dx + dy * dy) / 1.2, 0, 1);
          const clump = sample(g1, u, v) * 0.62 + sample(g2, u, v) * 0.38;
          const thr = clamp(0.04 + 0.66 * clump + 0.26 * radial + 0.05 * R(), 0.02, 0.985);
          thresholds[y * W + x] = thr;
          active.push({ idx: i, a, thr });
        }
      }
      im.active = active;
      im.thresholds = thresholds;
    }

    startDissolve(t) {
      if (this._dissolveInit) return;
      this._dissolveInit = true;
      const R = mulberry32(0xface + this.tier * 131 + Math.round(this.w));
      const im = this.wordImage;
      const dpr = this.dpr, box = this.box;
      const dense = this.reduced ? 0.5 : 1;
      const tierCfg = window.SNOW.TIERS[this.tier] || window.SNOW.TIERS[0];
      const density = tierCfg.density || 1;
      const W = im.width, H = im.height;
      // 从字形像素里取点：让每一粒光都真的是从字母上碎下来的。
      const active = im.active;
      const count = Math.round(560 * density * dense * clamp((W * H) / 42000, 0.72, 1.45));
      const motes = [];
      const G = this.groups;
      const cellCrystal = G.crystals && G.crystals.length ? G.crystals : null;
      const cellDust = G.dust && G.dust.length ? G.dust : null;
      for (let i = 0; i < count; i++) {
        const a = active[Math.floor(R() * active.length) % active.length];
        const px = (a.idx / 4) % W, py = Math.floor((a.idx / 4) / W);
        const thrN = clamp((a.thr - 0.04) / 0.94, 0, 1);
        const emitT = 0.02 + thrN * 0.70 + R() * 0.12;
        const cx = box.left + (px + R() - 0.5) / dpr;
        const cy = box.top + (py + R() - 0.5) / dpr;
        const side = R();
        const r = R();
        let kind = 'mote';
        if (r < 0.13) kind = 'glint';
        else if (r < 0.36) kind = 'crystal';
        const sizeBase = kind === 'glint' ? 6 + R() * 9 : kind === 'crystal' ? 4 + R() * 8 : 1.8 + R() * 3.6;
        const ang = -Math.PI / 2 + (R() - 0.5) * 1.9;
        const speed = 16 + R() * 58;
        motes.push({
          x0: cx, y0: cy, emitT, life: 0.95 + R() * 1.45,
          vx: Math.cos(ang) * speed + (side < 0.3 ? -10 : 6) + (cx - this.w / 2) * 0.055,
          vy: Math.sin(ang) * speed - (8 + R() * 18),
          sway: 5 + R() * 16, swayRate: 1.1 + R() * 1.9, phase: R() * TAU,
          size: sizeBase, kind, alpha: 0.45 + R() * 0.5,
          rot: R() * TAU, vr: (R() - 0.5) * 2.8,
          cell: kind === 'crystal' ? (cellCrystal ? cellCrystal[Math.floor(R() * cellCrystal.length) % cellCrystal.length] : -1)
            : kind === 'mote' ? (R() < 0.5 && cellDust ? cellDust[Math.floor(R() * cellDust.length) % cellDust.length] : (cellCrystal ? cellCrystal[Math.floor(R() * cellCrystal.length) % cellCrystal.length] : -1)) : -1,
          twRate: 2 + R() * 3, twPhase: R() * TAU,
          color: samplePalette(R)
        });
      }
      this.wordMotes = motes;
      const mistCount = Math.round(22 * density * dense);
      const mists = [];
      for (let i = 0; i < mistCount; i++) {
        const a = active[Math.floor(R() * active.length) % active.length];
        const px = (a.idx / 4) % W, py = Math.floor((a.idx / 4) / W);
        const thrN = clamp((a.thr - 0.04) / 0.94, 0, 1);
        const emitT = 0.10 + thrN * 0.5 + R() * 0.2;
        mists.push({
          x0: box.left + px / dpr + (R() - 0.5) * 18,
          y0: box.top + py / dpr + (R() - 0.5) * 14,
          emitT, life: 1.35 + R() * 1.3,
          vx: (R() - 0.42) * 26, vy: -(10 + R() * 22),
          size: this.fontSize * (0.55 + R() * 0.9),
          grow: 0.8 + R() * 0.85, alpha: 0.13 + R() * 0.13,
          phase: R() * TAU, rot: R() * TAU, vr: (R() - 0.5) * 0.2
        });
      }
      this.wordMist = mists;
      this._dissolveStartT = t;
    }

    _drawArcOrnament(t, tl) {
      const ctx = this.ctx, dpr = this.dpr, a = this.arc, l = this.layout;
      if (!a) return;
      const fallStart = 0.12, gs = tl.gatherStart;
      const appear = smoothstep(0.34, 1.10, t);
      const leave = 1 - smoothstep(gs + 0.08, gs + 0.92, t);
      const op = appear * leave;
      if (op <= 0.008) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      const pts = a.pts;
      const g = ctx.createLinearGradient(pts[0].x, 0, pts[pts.length - 1].x, 0);
      g.addColorStop(0, 'rgba(184,216,246,0)');
      g.addColorStop(0.16, 'rgba(190,221,249,' + (0.24 * op).toFixed(3) + ')');
      g.addColorStop(0.5, 'rgba(228,243,255,' + (0.48 * op).toFixed(3) + ')');
      g.addColorStop(0.84, 'rgba(190,221,249,' + (0.24 * op).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(184,216,246,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      // 反弧谷心的细雪芒：只一颗，落在 T 与 Y 之间那点空隙里，像整条弧的落款。
      const glY = a.rimY + a.sag * 0.56;
      const tw = 0.62 + 0.38 * Math.sin(t * 2.05 - 0.5);
      const gs2 = l.fontSize * (0.22 + 0.035 * tw);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = op * (0.42 + 0.30 * tw);
      ctx.drawImage(this.glint, a.centerX - gs2 / 2, glY - gs2 / 2, gs2, gs2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // 弧的左右两端各一颗小霜点。
      ctx.fillStyle = 'rgba(211,235,255,' + (0.46 * op).toFixed(3) + ')';
      for (const idx of [0, pts.length - 1]) {
        ctx.beginPath();
        ctx.arc(pts[idx].x, pts[idx].y, 1.25, 0, TAU);
        ctx.fill();
      }
    }

    _gather(t) {
      const fallStart = 0.12, gs = 1.72, ge = 3.30;
      const ctx = this.ctx, dpr = this.dpr;
      this._drawArcOrnament(t, window.SNOW.FALLBACK.timeline);

      // 1) 弧上方的幽灵字母：安静地浮着，收词之前先退场。
      for (let i = 0; i < this.ghosts.length; i++) {
        const g = this.ghosts[i];
        const inA = smoothstep(0.35 + i * 0.06, 1.10 + i * 0.06, t);
        const outA = 1 - smoothstep(gs - 0.15, gs + 0.72, t);
        const alpha = inA * outA * 0.30;
        if (alpha <= 0.004) continue;
        const x = g.x + Math.sin(t * 0.48 + g.phase) * 4.2;
        const y = g.y - (t - 0.3) * 5.0 + Math.cos(t * 0.37 + g.phase) * 2.6;
        const rot = g.rot + Math.sin(t * 0.32 + g.phase) * 0.045;
        this._drawGlyph(ctx, dpr, g.sprite, x, y, rot, g.scale, g.scale, alpha);
      }

      // 2) 六枚目标字母：先落到雪弧上（错落如一笔写完），再收拢成词。
      for (let i = 0; i < this.targets.length; i++) {
        const p = this.targets[i];
        let x, y, rot, sx = 1, sy = 1, alpha = 1;
        if (t < gs) {
          const q = clamp((t - fallStart - p.inDelay) / 0.66, 0, 1);
          if (q <= 0) continue;
          const e = easeOutCubic(q);
          x = p.x0 + Math.sin(q * 2.6 + i * 0.5) * 6 * (1 - q);
          y = p.y0 - this.fontSize * 0.46 * (1 - e);
          rot = p.rot0 * (1.55 - 0.55 * e);
          // 落位时略压扁一点再托起，像一片雪实际落在雪面上。
          sy = 0.94 + 0.06 * e;
          sx = 0.985 + 0.015 * e;
          alpha = smoothstep(0, 0.42, q);
        } else if (t < ge) {
          const dur = ge - gs - p.delay;
          const u = clamp((t - gs - p.delay) / Math.max(0.4, dur), 0, 1);
          const e = easeInOutQuint(u);
          x = lerp(p.x0, p.tx, e);
          y = lerp(p.y0, p.ty, e);
          rot = p.rot0 * (1 - e);
          // 收拢途中极轻的呼吸感：中段略收 1.5%，落定时回到 1。
          const br = 1 - 0.015 * Math.sin(Math.PI * u);
          sx = br; sy = br;
        } else {
          continue;
        }
        if (alpha <= 0.004) continue;
        this._drawGlyph(ctx, dpr, p.sprite, x, y, rot, sx, sy, alpha);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    _drawGlyph(ctx, dpr, spr, x, y, rot, sx, sy, alpha) {
      const c = Math.cos(rot), s = Math.sin(rot);
      ctx.setTransform(dpr * c * sx, dpr * s * sx, -dpr * s * sy, dpr * c * sy, x * dpr, y * dpr);
      ctx.globalAlpha = alpha;
      ctx.drawImage(spr.canvas, -spr.cssW / 2, -spr.centerTop, spr.cssW, spr.cssH);
    }

    _drawHold(t, tl) {
      const ctx = this.ctx, dpr = this.dpr, w = this.w;
      const l = this.layout, v = this.visual, box = this.box;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.55 + 0.16 * Math.sin(t * 1.15);
      const gw = Math.max(l.total * 1.65, 360), gh = gw * 0.68;
      ctx.drawImage(this.glow, w / 2 - gw / 2, l.centerY - gh * 0.54, gw, gh);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // 停留末端的轻微屏息：细微位移，不改变清晰度。
      const charge = smoothstep(tl.holdEnd - 0.42, tl.holdEnd, t);
      const dx = Math.sin(t * 39) * 0.35 * charge;
      const dy = Math.cos(t * 31) * 0.22 * charge;
      const sc = 1 + 0.012 * charge;
      ctx.save();
      ctx.translate(w / 2 + dx, l.centerY + dy);
      ctx.scale(sc, sc);
      ctx.translate(-w / 2, -l.centerY);
      ctx.drawImage(this.baseWord, box.left, box.top, box.w, box.h);
      // 很淡的横向流光，只在字上扫过（用 source-atop 限制在字形内）
      if (charge > 0.01) {
        ctx.globalCompositeOperation = 'source-atop';
        const g = ctx.createLinearGradient(box.left, 0, box.right, 0);
        const pos = 0.32 + 0.36 * charge;
        g.addColorStop(0, 'rgba(225,245,255,0)');
        g.addColorStop(Math.max(0, pos - 0.16), 'rgba(225,245,255,0)');
        g.addColorStop(pos, 'rgba(255,255,255,.20)');
        g.addColorStop(Math.min(1, pos + 0.16), 'rgba(225,245,255,0)');
        g.addColorStop(1, 'rgba(225,245,255,0)');
        ctx.globalAlpha = charge;
        ctx.fillStyle = g;
        ctx.fillRect(box.left, box.top, box.w, box.h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();

      // 细霜线与菱形雪芒：给词一个克制的落款。
      const op = easeOutCubic(clamp((t - tl.gatherEnd + 0.12) / 0.75, 0, 1));
      if (op > 0) {
        const y = v.bottom + l.fontSize * 0.25;
        const half = l.total * 0.34 * op;
        const g = ctx.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
        g.addColorStop(0, 'rgba(208,235,255,0)');
        g.addColorStop(0.32, 'rgba(208,235,255,.34)');
        g.addColorStop(0.5, 'rgba(240,250,255,.68)');
        g.addColorStop(0.68, 'rgba(208,235,255,.34)');
        g.addColorStop(1, 'rgba(208,235,255,0)');
        ctx.globalAlpha = op;
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(w / 2 - half, y); ctx.lineTo(w / 2 + half, y); ctx.stroke();
        // 中央菱形小芒
        const tw = 0.64 + 0.36 * Math.sin(t * 2.1);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = op * (0.55 + 0.3 * tw);
        ctx.drawImage(this.glint, w / 2 - l.fontSize * 0.22, y - l.fontSize * 0.22, l.fontSize * 0.44, l.fontSize * 0.44);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      // 在字角偶尔闪一下的小星芒（很克制，数量极少）。
      const glints = [
        [v.left + l.total * 0.07, v.top + l.fontSize * 0.12, 0.0, 0.32],
        [v.right - l.total * 0.05, v.bottom - l.fontSize * 0.20, 1.7, 0.38],
        [v.left + l.total * 0.58, v.top + l.fontSize * 0.02, 3.1, 0.26]
      ];
      ctx.globalCompositeOperation = 'lighter';
      for (const [gx, gy, ph, maxA] of glints) {
        const a = Math.max(0, Math.sin(t * 1.35 + ph)) * maxA;
        if (a <= 0.01) continue;
        const gs = l.fontSize * (0.34 + 0.18 * a);
        ctx.globalAlpha = a;
        ctx.drawImage(this.glint, gx - gs / 2, gy - gs / 2, gs, gs);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    _drawDissolve(t, tl) {
      const ctx = this.ctx, dpr = this.dpr, box = this.box, l = this.layout;
      const span = Math.max(0.6, tl.dissolveEnd - tl.holdEnd);
      const p = clamp((t - tl.holdEnd) / span, 0, 1);
      this.startDissolve(t);
      if (p < 1) {
        // 像素级侵蚀：alpha 沿着噪声阈值一点点化开，不是整体淡出。
        const im = this.wordImage, data = im.data, active = im.active;
        const e = p * 1.26;
        for (let k = 0; k < active.length; k++) {
          const a = active[k];
          const local = e - a.thr;
          let keep;
          if (local <= 0) keep = 1;
          else if (local >= 0.17) keep = 0;
          else {
            const u = local / 0.17;
            keep = 1 - u * u * (3 - 2 * u);
          }
          data[a.idx + 3] = Math.round(a.a * keep);
        }
        this.wordCtx.putImageData(this.wordImageData, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = (1 - p) * (0.32 + 0.30 * p);
        const gw = Math.max(l.total * 1.75, 360), gh = gw * 0.74;
        ctx.drawImage(this.glow, this.w / 2 - gw / 2, l.centerY - gh * 0.55, gw, gh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.drawImage(this.wordCanvas, box.left, box.top, box.w, box.h);
      }
      this._drawWordParticles(t, tl);
    }

    _drawWordParticles(t, tl) {
      const ctx = this.ctx, dpr = this.dpr;
      const t0 = tl.holdEnd;
      const mist = this.wordMist;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < mist.length; i++) {
        const m = mist[i];
        const age = t - t0 - m.emitT;
        if (age <= 0 || age >= m.life) continue;
        const u = age / m.life;
        const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.85);
        const a = m.alpha * env;
        if (a <= 0.005) continue;
        const x = m.x0 + m.vx * age + Math.sin(age * 0.8 + m.phase) * 8;
        const y = m.y0 + m.vy * age - 3 * age * age;
        const size = m.size * (0.55 + m.grow * u);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(m.rot + m.vr * age);
        const img = this.mistImg || this.fallbackMist;
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      const motes = this.wordMotes;
      const cells = this.cells, atlas = this.atlas;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const age = t - t0 - m.emitT;
        if (age <= 0 || age >= m.life) continue;
        const u = age / m.life;
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.72);
        if (env <= 0.004) continue;
        // 初段向外 + 上浮，随后被风带散；轻微摆动。
        const drag = 1 - 0.38 * u;
        const x = m.x0 + m.vx * age * drag + Math.sin(age * m.swayRate + m.phase) * m.sway * Math.pow(u, 0.8) + 7 * age * u;
        const y = m.y0 + m.vy * age * drag - 11 * age * age * 0.55 + Math.cos(age * m.swayRate * 0.8 + m.phase) * 4 * u;
        const alpha = m.alpha * env;
        let size = m.size;
        if (m.kind === 'mote') size *= 0.72 + 0.58 * u;
        else if (m.kind === 'crystal') size *= 0.78 + 0.2 * u;
        else size *= 0.75 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.1));
        if (m.kind === 'crystal' && atlas && m.cell >= 0) {
          const c = cells[m.cell];
          const cos = Math.cos(m.rot + m.vr * age), sin = Math.sin(m.rot + m.vr * age);
          ctx.globalCompositeOperation = 'lighter';
          ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos, x * dpr, y * dpr);
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.drawImage(atlas, c.x, c.y, c.size, c.size, -size / 2, -size / 2, size, size);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        } else if (m.kind === 'mote' && atlas && m.cell >= 0 && m.size > 2.9) {
          const c = cells[m.cell];
          const cos = Math.cos(m.rot + m.vr * age * 0.4), sin = Math.sin(m.rot + m.vr * age * 0.4);
          ctx.globalCompositeOperation = 'lighter';
          ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos, x * dpr, y * dpr);
          ctx.globalAlpha = Math.min(1, alpha * 0.84);
          const s2 = Math.max(2.5, size);
          ctx.drawImage(atlas, c.x, c.y, c.size, c.size, -s2 / 2, -s2 / 2, s2, s2);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        } else if (m.kind === 'glint') {
          const gs = size;
          const tw = 0.65 + 0.35 * Math.sin(age * m.twRate + m.twPhase);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, alpha * tw);
          ctx.setTransform(dpr, dpr * 0, 0, dpr, 0, 0);
          ctx.drawImage(this.glint, x - gs / 2, y - gs / 2, gs, gs);
        } else {
          // 细冰尘：预渲染 radial 亮核，避免每个粒子建 gradient。
          if (!this._dot) this._dot = radialSprite(32, [[0, 'rgba(255,255,255,.95)'], [0.3, 'rgba(215,239,255,.7)'], [1, 'rgba(160,210,255,0)']]);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.drawImage(this._dot, x - size, y - size, size * 2, size * 2);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    draw(t, tl) {
      if (!this.ready) return;
      const t0 = performance.now();
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      if (t >= 0.06 && t < tl.gatherEnd) {
        this._gather(t);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        this.debug.particles = this.particles.length;
      } else if (t >= tl.gatherEnd && t < tl.holdEnd) {
        this._drawHold(t, tl);
        this.debug.particles = 0;
      } else if (t >= tl.holdEnd) {
        const endAll = tl.holdEnd + Math.max(0.65, tl.dissolveEnd - tl.holdEnd) + 2.7;
        if (t < endAll) {
          this._drawDissolve(t, tl);
          this.debug.particles = this.wordMotes.length;
        } else if (!this._cleared) {
          this._cleared = true;
          this.wordMotes = []; this.wordMist = [];
          this.debug.particles = 0;
        }
      }
      this.debug.drawMs = performance.now() - t0;
    }
  }

  const SNOW_FX_DBS = { fx: 1.5, init() { try { this.fx = window.SNOW.SNOW.fxDprCap; } catch (e) {} } };
  SNOW_FX_DBS.init();

  window.SnowV4 = window.SnowV4 || {};
  window.SnowV4.LetterStage = LetterStage;
})();
