/* 雪夜来信 v4 · 塌没雪堆与消融
   起堆：鼓起的雪包从底部沿柔边被落雪“堆”起来；
   塌没：堆到一处后，中间先陷下去、两侧向下垮塌，落成一摊窝下去的雪盆（rise → collapsed）；
   消融：蓄力透光 → 像素级从内向外侵蚀 → 冰晶光粒上浮 / 雪雾弥散 / 雪水微光与涟漪 → 残雪褪去。 */
(function () {
  'use strict';
  const U = window.SnowUtil;
  const {
    TAU, clamp, lerp, smoothstep, easeOutCubic, easeInCubic, easeInOutCubic, easeOutQuint,
    mulberry32, makeCanvas, loadImage, radialSprite
  } = U;

  function makeGlint(size) {
    const c = makeCanvas(size, size), x = c.getContext('2d'), h = size / 2;
    x.globalCompositeOperation = 'lighter';
    const ray = (len, thick, alpha) => {
      const g = x.createLinearGradient(h, h - len, h, h + len);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(243,251,255,' + alpha + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath(); x.moveTo(h - thick, h); x.lineTo(h, h - len); x.lineTo(h + thick, h); x.lineTo(h, h + len); x.closePath(); x.fill();
    };
    ray(h * .96, h * .052, .75);
    x.save(); x.translate(h, h); x.rotate(Math.PI / 4); x.translate(-h, -h); ray(h * .44, h * .03, .46); x.restore();
    const g = x.createRadialGradient(h, h, 0, h, h, h * .24);
    g.addColorStop(0, 'rgba(255,255,255,.98)'); g.addColorStop(.3, 'rgba(225,244,255,.68)'); g.addColorStop(1, 'rgba(160,214,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return c;
  }

  function fallbackMound(tier) {
    const W = 1400, H = 560;
    const c = makeCanvas(W, H), x = c.getContext('2d');
    const cx = W / 2, baseY = H - 30;
    const half = [480, 580, 660][tier], peak = [210, 280, 350][tier];
    const g = x.createRadialGradient(cx - 90, baseY - peak * .62, 20, cx, baseY, half * 1.25);
    g.addColorStop(0, 'rgba(248,253,255,1)');
    g.addColorStop(.38, 'rgba(205,230,248,.98)');
    g.addColorStop(.72, 'rgba(128,175,220,.95)');
    g.addColorStop(1, 'rgba(74,122,178,0)');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(cx - half, baseY);
    x.bezierCurveTo(cx - half * .55, baseY - peak * .12, cx - half * .32, baseY - peak * .92, cx - half * .04, baseY - peak);
    x.bezierCurveTo(cx + half * .22, baseY - peak * 1.04, cx + half * .4, baseY - peak * .42, cx + half, baseY);
    x.closePath(); x.fill();
    return c;
  }

  class MoundStage {
    constructor(canvas, opts) {
      opts = opts || {};
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.reduced = !!opts.reduced;
      this.w = 0; this.h = 0; this.dpr = 1;
      this.tier = 0;
      this.ready = false;
      this.img = null;
      this.sprite = null;
      this.groups = { crystals: [], dust: [], soft: [] };
      this.atlas = opts.atlas || null;
      this.cells = opts.cells || [];
      this.mistImg = opts.mistImg || null;
      this.glint = makeGlint(64);
      this.fallbackDot = radialSprite(32, [[0, 'rgba(255,255,255,.95)'], [.32, 'rgba(215,239,255,.66)'], [1, 'rgba(160,210,255,0)']]);
      this.fallbackMist = radialSprite(256, [[0, 'rgba(222,242,255,.34)'], [.4, 'rgba(180,220,252,.16)'], [1, 'rgba(130,185,240,0)']]);
      this.groundGlow = radialSprite(256, [[0, 'rgba(142,176,210,.24)'], [.42, 'rgba(86,124,164,.11)'], [1, 'rgba(52,88,130,0)']]);
      // 接触阴影：雪堆不是漂在画上，而是压住了底下的一小片雪地。
      this.groundShadow = radialSprite(256, [[0, 'rgba(3,12,24,.74)'], [.36, 'rgba(4,15,28,.48)'], [.68, 'rgba(5,18,34,.16)'], [1, 'rgba(6,20,36,0)']]);
      this._fxInit = false;
      this._cleared = false;
      this.rect = null;
      this.debug = { motes: 0, mists: 0, drawMs: 0, tier: 0, status: 'idle' };
    }

    setAssets(assets) {
      if (!assets) return;
      this.atlas = assets.atlas || this.atlas;
      this.cells = assets.cells || this.cells;
      this.groups = assets.groups || this.groups;
      this.mistImg = assets.mist || this.mistImg;
    }

    async load(tierIndex) {
      this.tier = clamp(tierIndex | 0, 0, 2);
      const src = 'assets/v4/img/mound-' + (this.tier + 1) + '.webp';
      const srcRise = 'assets/v4/img/mound-' + (this.tier + 1) + '-rise.webp';
      try {
        this.img = await loadImage(src, 5000);
        try {
          this.riseImg = await loadImage(srcRise, 5000);
        } catch (eRise) {
          // 缺 rise 素材时退化为单态塌雪盆：先显 collapsed，再做下沉；不影响主流程。
          this.riseImg = this.img;
          this.riseWarning = String(eRise && eRise.message || eRise);
        }
      } catch (e) {
        const fb = fallbackMound(this.tier);
        this.img = fb;
        this.riseImg = fb;
        this.loadWarning = String(e && e.message || e);
      }
      this.resize(true);
      return this;
    }

    _computeLayout() {
      const w = window.innerWidth, h = window.innerHeight;
      const compact = h < 540 && w > h;
      let width;
      if (compact) width = Math.min(w * [0.48, 0.56, 0.64][this.tier], h * [1.05, 1.22, 1.36][this.tier]);
      else if (w >= 900 && w > h * 1.08) width = Math.min(w * [0.42, 0.48, 0.54][this.tier], [620, 700, 780][this.tier]);
      // v4：雪堆素材的可见 alpha 只占 1400 画幅的约 50–68%，所以画布显示宽度比 v3 大约 1.7–1.9 倍，
      // 才能让 rise 的可见宽度接近 v3 的雪垄、collapsed 再向两侧摊开到 300–380 CSS px。
      else width = Math.min(w * [1.28, 1.38, 1.44][this.tier], [500, 560, 610][this.tier]);
      width = Math.max(160, width);
      const aspect = this.img && this.img.naturalWidth ? this.img.naturalWidth / this.img.naturalHeight : (this.img.width / this.img.height || 2.2);
      const height = width / aspect;
      const baseY = h * (compact ? 0.878 : (w >= 900 && w > h * 1.08 ? 0.892 : 0.868));
      const baseX = w / 2;
      return { w, h, compact, baseX, baseY, width, height, left: baseX - width / 2, top: baseY - height, aspect };
    }

    resize(force) {
      if (!this.img) return;
      const w = window.innerWidth, h = window.innerHeight;
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const dpr = U.pickDeviceDpr(coarse ? 1.4 : SNOW_M_DBS.mound);
      if (!force && w === this.w && h === this.h && dpr === this.dpr && this.rect) return;
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.rect = this._computeLayout();
      this.debug.tier = this.tier;
      const r = this.rect;
      const sw = Math.max(2, Math.round(r.width * dpr)), sh = Math.max(2, Math.round(r.height * dpr));
      this.sprite = makeCanvas(sw, sh);
      const sx = this.sprite.getContext('2d');
      sx.imageSmoothingEnabled = true;
      sx.imageSmoothingQuality = 'high';
      sx.drawImage(this.img, 0, 0, sw, sh);
      // 塌没前的鼓起态。与 collapsed 同画幅、同基线，只在这里多一次缩放绘制。
      this.riseSprite = makeCanvas(sw, sh);
      const rsx = this.riseSprite.getContext('2d');
      rsx.imageSmoothingEnabled = true;
      rsx.imageSmoothingQuality = 'high';
      rsx.drawImage(this.riseImg, 0, 0, sw, sh);
      // v4 的雪堆是手绘 2D 素材，颜色已在离线绘制时按背景月光校准；
      // 不再经过 v2 的提亮/降饱和像素变换（那会把新的雪色再次拉成冷蓝冰）。
      this.sw = sw; this.sh = sh;
      this._buildMaskCanvas();
      this._buildSamples();
      this._fxInit = false;
      this._cleared = false;
      this._crumbs = [];
      this._motes = [];
      this._mists = [];
      this._embers = [];
      this._twinkles = [];
      this._builtTier = this.tier;
      this.ready = true;
    }

    _buildMaskCanvas() {
      const sw = this.sw, sh = this.sh;
      this.work = makeCanvas(sw, sh);
      this.workCtx = this.work.getContext('2d');
      // 侵蚀工作画布用较低分辨率，足以承载颗粒状边界，同时保证移动端每帧计算量。
      let ew = Math.min(sw, 700);
      if (this.reduced) ew = Math.min(ew, 480);
      const eh = Math.max(2, Math.round(sh * ew / sw));
      this.erodeCanvas = makeCanvas(ew, eh);
      this.erodeCtx = this.erodeCanvas.getContext('2d', { willReadFrequently: true });
      this.erodeCtx.drawImage(this.sprite, 0, 0, ew, eh);
      const base = this.erodeCtx.getImageData(0, 0, ew, eh);
      this.erodeBase = {
        data: new Uint8ClampedArray(base.data),
        width: ew, height: eh, active: []
      };
      this.erodeOut = this.erodeCtx.createImageData(ew, eh);
      this.erodeOut.data.set(base.data);
      this.ew = ew; this.eh = eh;
      const R = mulberry32(0x9e0d + this.tier * 331);
      const makeGrid = (n) => { const g = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < g.length; i++) g[i] = R(); return { g, n }; };
      const g1 = makeGrid(8), g2 = makeGrid(23);
      const sample = (G, u, v) => {
        const x = clamp(u, 0, 0.9999) * G.n, y = clamp(v, 0, 0.9999) * G.n;
        const i = Math.floor(x), j = Math.floor(y);
        let fx = x - i, fy = y - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const A = G.g[j * (G.n + 1) + i], B = G.g[j * (G.n + 1) + i + 1];
        const C = G.g[(j + 1) * (G.n + 1) + i], D = G.g[(j + 1) * (G.n + 1) + i + 1];
        return lerp(lerp(A, B, fx), lerp(C, D, fx), fy);
      };
      const active = this.erodeBase.active;
      for (let y = 0; y < eh; y++) {
        for (let x = 0; x < ew; x++) {
          const idx = (y * ew + x) * 4;
          const a = base.data[idx + 3];
          if (a < 6) continue;
          const u = x / ew, v = y / eh;
          // 核心在雪堆偏下中央：从内向外，边缘最晚化开。
          const dx = (u - 0.5) / 0.5, dy = (v - 0.60) / 0.50;
          const radial = clamp(Math.sqrt(dx * dx + dy * dy) / 1.35, 0, 1);
          const clump = sample(g1, u, v) * 0.64 + sample(g2, u, v) * 0.36;
          const thr = clamp(0.03 + 0.68 * (0.52 * clump + 0.48 * radial) + 0.04 * R(), 0.02, 0.985);
          active.push({ idx, a, thr, u, v });
        }
      }
    }

    _buildSamples() {
      const base = this.erodeBase, W = base.width, H = base.height;
      const list = [];
      const active = base.active;
      const step = Math.max(1, Math.floor(active.length / 1400));
      for (let i = 0; i < active.length; i += step) {
        const p = active[i];
        list.push({ u: p.u, v: p.v, thr: p.thr, a: p.a });
      }
      this.samples = list;
      // 预生成残雪微光的固定位置（落在原地面的椭圆上）。
      const R = mulberry32(0x71a2 + this.tier * 51);
      const tw = [];
      const n = this.reduced ? 6 : 10 + this.tier * 3;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, rr = 0.2 + R() * 0.62;
        tw.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.25, size: 0.55 + R() * 0.9, phase: R() * TAU, rate: 0.8 + R() * 1.8 });
      }
      this._twinkles = tw;
    }

    _ensureFx(tl) {
      if (this._fxInit) return;
      this._fxInit = true;
      const r = this.rect, tierCfg = window.SNOW.TIERS[this.tier] || window.SNOW.TIERS[0];
      const density = tierCfg.density || 1;
      const dense = this.reduced ? 0.48 : 1;
      const R = mulberry32(0x5e1f + this.tier * 907 + Math.round(r.width));
      const samples = this.samples;
      const pickSample = () => samples[Math.floor(R() * samples.length) % samples.length] || { u: .5, v: .5, thr: .5 };
      const toXY = (s) => ({ x: r.left + s.u * r.width, y: r.top + s.v * r.height });
      const dur = tierCfg.meltDur;
      const meltStart = tl.meltStart, meltEnd = tl.meltEnd;
      const G = this.groups;
      const cellCrystal = G.crystals && G.crystals.length ? G.crystals : null;
      const cellDust = G.dust && G.dust.length ? G.dust : null;

      // 蓄力时从雪堆上沿崩落的细雪（time-based 预排）。
      const crumbs = [];
      const crumbN = Math.round((this.reduced ? 12 : 44 + this.tier * 14) * dense);
      const topSamples = samples.filter(s => s.v < 0.52);
      for (let i = 0; i < crumbN; i++) {
        const src = topSamples.length ? topSamples[Math.floor(R() * topSamples.length) % topSamples.length] : pickSample();
        const pt = toXY(src);
        crumbs.push({
          t0: tl.chargeStart + R() * (tl.meltStart - tl.chargeStart + 0.18),
          x0: pt.x + (R() - .5) * r.width * .1, y0: pt.y - 2 + R() * r.height * .16,
          vx: (R() - .5) * 22, vy: 10 + R() * 26, ay: 34 + R() * 30,
          life: 1.1 + R() * 1.1, size: 1.8 + R() * 3.2,
          phase: R() * TAU, sway: 4 + R() * 8, color: R()
        });
      }
      this._crumbs = crumbs;

      // 消融高峰粒子：冰晶碎粒 + 冷光点上浮，从被侵蚀的像素位置出生。
      let count = Math.round(Math.min(1000, 500 * density * dense * clamp(r.width / 340, 0.82, 1.5) * (this.reduced ? 0.55 : 1)));
      const motes = [];
      for (let i = 0; i < count; i++) {
        const s = pickSample();
        const pt = toXY(s);
        const radial = clamp(Math.sqrt(Math.pow((s.u - .5) / .5, 2) + Math.pow((s.v - .60) / .5, 2)) / 1.35, 0, 1);
        const delayN = clamp((s.thr * 0.95 + R() * 0.10), 0, 1);
        const t0 = meltStart + delayN * dur * 0.78;
        const rr = R();
        let kind = 'mote';
        if (rr < 0.11) kind = 'glint';
        else if (rr < 0.35) kind = 'crystal';
        const fall = R() < 0.16 + radial * 0.10;
        const ang = fall ? Math.PI / 2 + (R() - .5) * 1.1 : -Math.PI / 2 + (R() - .5) * 1.85;
        const speed = (fall ? 18 + R() * 42 : 20 + R() * 94) * (1 + 0.10 * this.tier);
        const sizeBase = kind === 'glint' ? 6 + R() * 10 : kind === 'crystal' ? 3 + R() * 8 : 1.8 + R() * 3.2;
        motes.push({
          kind, t0, life: 0.95 + R() * 1.55,
          x0: pt.x + (R() - .5) * 6, y0: pt.y + (R() - .5) * 5,
          vx: Math.cos(ang) * speed + (R() - .5) * 28 + (pt.x - r.baseX) * 0.10,
          vy: Math.sin(ang) * speed - (fall ? 0 : 12 + R() * 30),
          ay: fall ? 34 + R() * 26 : -(5 + R() * 15),
          sway: 4 + R() * 15, swayRate: 1.0 + R() * 1.9, phase: R() * TAU,
          size: sizeBase, alpha: 0.38 + R() * 0.56,
          rot: R() * TAU, vr: (R() - .5) * 2.6,
          cell: kind === 'glint' ? -1 : (kind === 'crystal' ? (cellCrystal ? cellCrystal[Math.floor(R() * cellCrystal.length) % cellCrystal.length] : -1)
            : (R() < 0.48 && cellDust ? cellDust[Math.floor(R() * cellDust.length) % cellDust.length] : (cellCrystal ? cellCrystal[Math.floor(R() * cellCrystal.length) % cellCrystal.length] : -1))),
          twRate: 2 + R() * 3, twPhase: R() * TAU
        });
      }
      this._motes = motes;

      // 雪雾：从雪堆内部升起的软雾团，向外铺开后消散。
      const mists = [];
      const mistCount = Math.round((this.reduced ? 10 : 28 + this.tier * 7) * clamp(r.width / 340, .85, 1.35));
      for (let i = 0; i < mistCount; i++) {
        const s = pickSample();
        const pt = toXY(s);
        mists.push({
          t0: meltStart + R() * dur * 0.58,
          life: 1.45 + R() * 1.35,
          x0: pt.x + (R() - .5) * r.width * .08, y0: pt.y + (R() - .5) * r.height * .14,
          vx: (R() - .42) * 36, vy: -(8 + R() * 34),
          ay: -(2 + R() * 6),
          size: (48 + R() * 98) * clamp(r.width / 360, .85, 1.35),
          grow: 0.8 + R() * 0.9, alpha: .075 + R() * .115,
          rot: R() * TAU, vr: (R() - .5) * .28, phase: R() * TAU
        });
      }
      this._mists = mists;

      // 较慢、较亮的上浮冰晶光点（只做加法，避免过曝）。
      const embers = [];
      const emberCount = this.reduced ? 8 : 22 + this.tier * 8;
      for (let i = 0; i < emberCount; i++) {
        const s = pickSample();
        const pt = toXY(s);
        embers.push({
          t0: meltStart + R() * dur * 0.62,
          life: 1.5 + R() * 1.55,
          x0: pt.x + (R() - .5) * r.width * .2, y0: pt.y + (R() - .5) * r.height * .28,
          vx: (R() - .5) * 26, vy: -(24 + R() * 46),
          sway: 5 + R() * 14, swayRate: .7 + R() * 1.0, phase: R() * TAU,
          size: 4 + R() * 9, alpha: .28 + R() * .36,
          twRate: 1.6 + R() * 2.6, twPhase: R() * TAU
        });
      }
      this._embers = embers;
    }

    getRect() {
      return this.rect ? { left: this.rect.left, top: this.rect.top, width: this.rect.width, height: this.rect.height, baseX: this.rect.baseX, baseY: this.rect.baseY } : null;
    }

    getDebug() {
      return Object.assign({}, this.debug, {
        rect: this.rect && { left: this.rect.left, top: this.rect.top, width: this.rect.width, height: this.rect.height },
        warning: this.loadWarning || null,
        riseWarning: this.riseWarning || null,
        hasRise: !!(this.riseSprite && this.riseImg && this.riseImg !== this.img),
        states: ['rise', 'collapsed']
      });
    }

    _drawGround(t, tl) {
      const ctx = this.ctx, r = this.rect;
      const grow = clamp((t - tl.moundStart) / Math.max(0.01, tl.moundGrowEnd - tl.moundStart), 0, 1);
      const charge = smoothstep(tl.chargeStart, tl.meltStart, t);
      const meltP = clamp((t - tl.meltStart) / Math.max(0.01, tl.meltEnd - tl.meltStart), 0, 1);
      const post = clamp((t - tl.meltEnd) / Math.max(0.01, tl.residueEnd - tl.meltEnd), 0, 1);
      if (t < tl.moundStart - 0.5) return;
      const appear = smoothstep(tl.moundStart - 0.45, tl.moundStart + 0.9, t);
      // 接触阴影：落雪堆起时压暗底部，消融后先淡去，让雪地回到原来的亮度。
      const shadowIn = smoothstep(tl.moundStart - 0.25, tl.moundStart + 1.7, t);
      const shadowOut = 1 - smoothstep(0.34, 0.88, meltP);
      const shadowA = shadowIn * shadowOut;
      if (shadowA > 0.005) {
        const shw = r.width * (0.95 + 0.12 * grow);
        const shh = Math.max(34, r.height * 0.43);
        ctx.globalAlpha = 0.86 * shadowA;
        ctx.drawImage(this.groundShadow, r.baseX - shw * 0.52, r.baseY - shh * 0.52, shw, shh);
        ctx.globalAlpha = 1;
      }
      let glowA = appear * (0.18 + 0.10 * charge) * (1 - smoothstep(0.25, 0.95, meltP) * 0.55);
      if (t > tl.meltEnd) glowA *= (1 - post) * .75 + .12;
      const gw = r.width * (1.28 + 0.13 * grow), gh = Math.max(64, r.height * 0.34);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = glowA;
      ctx.drawImage(this.groundGlow, r.baseX - gw / 2, r.baseY - gh * 0.53, gw, gh);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // 蓄力时的外缘月晕：雪堆自身像在缓慢吸一口气，光从内部涨起来。
      if (charge > 0.005 && meltP <= 0) {
        const aw = r.width * 1.24, ah = r.height * 1.64;
        const pulse = 0.78 + 0.22 * Math.sin(t * 2.35 - 0.6);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = charge * 0.30 * pulse;
        ctx.drawImage(this.groundGlow, r.baseX - aw / 2, r.baseY - r.height * 0.93, aw, ah);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      // 消融 / 余韵：雪水微光 + 同心涟漪。涟漪在雪堆底部向周围雪地扩散。
      const sheen = smoothstep(0.14, 0.72, meltP) * (1 - smoothstep(0.72, 1, post) * 0.86);
      if (t >= tl.meltStart) {
        const sw = r.width * (1.06 + 0.20 * meltP), sh = Math.max(40, r.height * 0.25);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = sheen * .42;
        ctx.drawImage(this.groundGlow, r.baseX - sw / 2, r.baseY - sh * .5, sw, sh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      if (t >= tl.meltStart - 0.15) {
        ctx.globalCompositeOperation = 'screen';
        const n = (window.SNOW.TIERS[this.tier] || {}).ripples || 2;
        const y0 = r.baseY - Math.max(4, r.height * .015);
        for (let k = 0; k < n; k++) {
          const start = tl.meltStart + 0.10 + k * 0.32;
          const rt = t - start;
          const dur = 2.05 + k * 0.12;
          if (rt <= 0 || rt >= dur) continue;
          const u = rt / dur;
          const ease = easeOutCubic(u);
          const rx = r.width * (0.18 + 0.49 * ease) * (0.92 + k * 0.03);
          const ry = Math.max(10, rx * 0.205);
          const a = Math.pow(1 - u, 1.55) * (0.44 - k * 0.05);
          ctx.globalAlpha = a;
          ctx.strokeStyle = 'rgba(205,236,255,.92)';
          ctx.lineWidth = 1.15;
          ctx.beginPath(); ctx.ellipse(r.baseX, y0, rx, ry, 0, 0, TAU); ctx.stroke();
          ctx.globalAlpha = a * .38;
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.ellipse(r.baseX, y0, rx * 1.006, ry * 1.008, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
          ctx.globalAlpha = a * .22;
          ctx.lineWidth = .9;
          ctx.beginPath(); ctx.ellipse(r.baseX, y0, rx * .83, ry * .83, 0, 0, TAU); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      // 残雪微光：水光上零星的晶亮闪点，随后随余韵退场。
      if (t > tl.meltEnd - 0.25) {
        const twA = smoothstep(tl.meltEnd - 0.25, tl.meltEnd + 0.45, t) * (1 - smoothstep(0.35, 1, post));
        if (twA > 0.005) {
          const y0 = r.baseY - Math.max(3, r.height * .01);
          ctx.globalCompositeOperation = 'lighter';
          for (const tw of this._twinkles) {
            const a = twA * (0.22 + 0.38 * Math.max(0, Math.sin(t * tw.rate + tw.phase)));
            if (a <= 0.01) continue;
            const gs = Math.max(5, r.width * .028 * tw.size);
            ctx.globalAlpha = a;
            ctx.drawImage(this.glint, r.baseX + tw.x * r.width - gs / 2, y0 + tw.y * r.height - gs / 2, gs, gs);
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
      }
    }

    _drawMound(t, tl) {
      const ctx = this.ctx, r = this.rect;
      if (t < tl.moundStart) return;
      const cs = tl.collapseStart != null ? tl.collapseStart : tl.moundGrowEnd - 0.95;
      const ce = tl.collapseEnd != null ? tl.collapseEnd : tl.moundGrowEnd;
      const rise = clamp((t - tl.moundStart) / Math.max(.01, cs - tl.moundStart), 0, 1);
      const collapse = clamp((t - cs) / Math.max(.01, ce - cs), 0, 1);
      const charge = smoothstep(tl.chargeStart, tl.meltStart, t);
      const meltP = clamp((t - tl.meltStart) / Math.max(.01, tl.meltEnd - tl.meltStart), 0, 1);

      if (meltP <= 0) {
        if (t < cs) {
          // ---- 1) 起堆：鼓起的雪包被落雪从底部一寸寸堆起来。 ----
          const wc = this.workCtx;
          wc.setTransform(1, 0, 0, 1, 0, 0);
          wc.globalCompositeOperation = 'source-over';
          wc.globalAlpha = 1;
          wc.clearRect(0, 0, this.sw, this.sh);
          wc.drawImage(this.riseSprite, 0, 0);
          // 柔边垂直揭幕：雪堆从底部被新雪逐渐“堆”到全高。
          const reveal = 0.025 + 0.975 * smoothstep(0, 1, rise);
          const topY = this.sh * (1 - reveal);
          const soft = this.sh * 0.18;
          wc.globalCompositeOperation = 'destination-in';
          const mg = wc.createLinearGradient(0, topY - soft, 0, topY + soft);
          mg.addColorStop(0, 'rgba(0,0,0,0)');
          mg.addColorStop(1, 'rgba(0,0,0,1)');
          wc.fillStyle = mg;
          wc.fillRect(0, 0, this.sw, this.sh);
          wc.globalCompositeOperation = 'source-over';
          wc.globalAlpha = 1;
          // 底部稍横向收拢 -> 逐渐向两侧铺开，看起来像流动聚拢。
          const rEase = easeOutCubic(rise);
          const scl = 0.84 + 0.16 * rEase;
          const destW = r.width * scl;
          const destH = r.height * (0.82 + 0.18 * rEase);
          ctx.drawImage(this.work, 0, 0, this.sw, this.sh, r.baseX - destW / 2, r.baseY - destH, destW, destH);
        } else if (collapse < 1) {
          // ---- 2) 塌没：collapsed 雪盆在下淡入；rise 中心先陷空，整团向下矮下去。 ----
          const c = collapse;
          const ec = easeInOutCubic(c);
          ctx.save();
          ctx.globalAlpha = smoothstep(0.015, 0.72, c);
          const csx = 0.88 + 0.12 * easeOutCubic(c);
          const csy = 1.10 - 0.10 * easeOutCubic(c);
          ctx.translate(r.baseX, r.baseY);
          ctx.scale(csx, csy);
          ctx.drawImage(this.sprite, -r.width / 2, -r.height, r.width, r.height);
          ctx.restore();

          // 起堆态整张先画进 work，再用一个不断扩大的径向“空洞”把雪堆中心削去。
          const wc = this.workCtx;
          wc.setTransform(1, 0, 0, 1, 0, 0);
          wc.globalCompositeOperation = 'source-over';
          wc.globalAlpha = 1;
          wc.clearRect(0, 0, this.sw, this.sh);
          wc.drawImage(this.riseSprite, 0, 0);
          const hole = easeInCubic(c);
          const hx = this.sw * 0.50, hy = this.sh * 0.52;
          const rad = Math.max(2, this.sw * (0.075 + 0.70 * hole));
          const holeA = Math.min(1, c * 2.4);
          const rg = wc.createRadialGradient(hx, hy, rad * 0.16, hx, hy, rad);
          rg.addColorStop(0, 'rgba(0,0,0,' + (0.98 * holeA).toFixed(3) + ')');
          rg.addColorStop(0.52, 'rgba(0,0,0,' + (0.82 * holeA).toFixed(3) + ')');
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          wc.globalCompositeOperation = 'destination-out';
          wc.fillStyle = rg;
          wc.fillRect(0, 0, this.sw, this.sh);
          wc.globalCompositeOperation = 'source-over';
          wc.globalAlpha = 1;
          const fall = easeInCubic(c);
          const sy = 1 - 0.36 * fall;
          const sx = 1 + 0.10 * fall;
          const dw = r.width * sx, dh = r.height * sy;
          ctx.globalAlpha = 1 - smoothstep(0.60, 0.99, c);
          ctx.drawImage(this.work, 0, 0, this.sw, this.sh, r.baseX - dw / 2, r.baseY - dh, dw, dh);
          ctx.globalAlpha = 1;
          this._drawCollapseDust(t, cs, ce);
        } else {
          // ---- 3) 塌定后：雪盆静卧，开始蓄力透光。 ----
          if (charge <= 0.005) {
            ctx.drawImage(this.sprite, r.left, r.top, r.width, r.height);
          } else {
            const wc = this.workCtx;
            wc.setTransform(1, 0, 0, 1, 0, 0);
            wc.globalCompositeOperation = 'source-over';
            wc.globalAlpha = 1;
            wc.clearRect(0, 0, this.sw, this.sh);
            wc.drawImage(this.sprite, 0, 0);
            // 内部透亮：只作用在雪盆的 alpha 内；凹陷的中心先亮起，像一口盛着月光的雪窝。
            wc.globalCompositeOperation = 'source-atop';
            const wake = 0.80 + 0.20 * Math.sin(t * 2.35 - 0.6);
            const g = wc.createRadialGradient(this.sw * .50, this.sh * .58, this.sh * .03, this.sw * .50, this.sh * .56, this.sw * .48);
            g.addColorStop(0, 'rgba(228,239,250,' + (0.46 * charge * wake).toFixed(3) + ')');
            g.addColorStop(0.32, 'rgba(158,193,226,' + (0.31 * charge * wake).toFixed(3) + ')');
            g.addColorStop(0.70, 'rgba(97,145,193,' + (0.13 * charge).toFixed(3) + ')');
            g.addColorStop(1, 'rgba(60,110,160,0)');
            wc.fillStyle = g;
            wc.fillRect(0, 0, this.sw, this.sh);
            // 斜向扫过的光带，像积雪凹处缓缓移动的月光。
            const sweep = (t * 0.19) % 1.4 - 0.2;
            const lg = wc.createLinearGradient(this.sw * (sweep - 0.18), 0, this.sw * (sweep + 0.34), this.sh);
            lg.addColorStop(0, 'rgba(235,250,255,0)');
            lg.addColorStop(0.45, 'rgba(230,240,251,' + (0.27 * charge).toFixed(3) + ')');
            lg.addColorStop(1, 'rgba(235,250,255,0)');
            wc.fillStyle = lg;
            wc.fillRect(0, 0, this.sw, this.sh);
            wc.globalCompositeOperation = 'source-over';
            wc.globalAlpha = 1;
            // 蓄力时雪盆轻轻呼吸、沉下去的那口气又鼓回来一点。
            const s = 1 + 0.012 * charge + 0.004 * charge * Math.sin(t * 4.3);
            const dw = r.width * s, dh = r.height * s;
            ctx.drawImage(this.work, 0, 0, this.sw, this.sh, r.baseX - dw / 2, r.baseY - dh, dw, dh);
          }
        }
      } else if (meltP < 1) {
        // 从内向外侵蚀。
        this._ensureFx(tl);
        const base = this.erodeBase, active = base.active, data = this.erodeOut.data;
        const e = meltP * 1.30;
        for (let k = 0; k < active.length; k++) {
          const a = active[k];
          const local = e - a.thr;
          let keep;
          if (local <= 0) keep = 1;
          else if (local >= 0.19) keep = 0;
          else { const u = local / 0.19; keep = 1 - u * u * (3 - 2 * u); }
          data[a.idx + 3] = Math.round(a.a * keep);
        }
        this.erodeCtx.putImageData(this.erodeOut, 0, 0);
        const s = 1 + 0.012 + 0.012 * Math.sin(meltP * Math.PI);
        const destW = r.width * s, destH = r.height * s;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(this.erodeCanvas, 0, 0, this.ew, this.eh, r.baseX - destW / 2, r.baseY - destH, destW, destH);
      }
    }

    _drawCollapseDust(t, cs, ce) {
      const ctx = this.ctx, r = this.rect;
      if (t < cs - 0.02 || t > ce + 0.7) return;
      const n = this.reduced ? 10 : 24;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < n; i++) {
        const a1 = (i * 0.6180339887) % 1;
        const a2 = (i * 0.371 + 0.12) % 1;
        const a3 = (i * 0.231 + 0.37) % 1;
        const t0 = cs + a1 * 0.46;
        const age = (t - t0) / 0.78;
        if (age <= 0 || age >= 1) continue;
        const side = i % 2 ? 1 : -1;
        const x0 = r.baseX + side * r.width * (0.18 + 0.24 * a2);
        const y0 = r.baseY - r.height * (0.18 + 0.28 * a3);
        const x = lerp(x0, r.baseX + side * r.width * (0.08 + 0.16 * a2), easeOutCubic(age));
        const y = lerp(y0, r.baseY - r.height * (0.03 + 0.05 * a3), easeInCubic(age));
        const env = Math.sin(Math.PI * age);
        ctx.globalAlpha = env * (0.14 + 0.15 * a3) * (this.tier > 0 ? 1 : 0.85);
        const s = (12 + 24 * a2) * (0.8 + 0.3 * age) * (r.width / 300);
        ctx.drawImage(this.fallbackMist, x - s / 2, y - s / 2, s, s);
        if (i % 3 === 0) {
          ctx.globalAlpha = env * 0.42;
          const ds = 2 + 2 * a3;
          ctx.drawImage(this.fallbackDot, x - ds / 2, y - ds / 2, ds, ds);
        }
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    _drawFx(t, tl) {
      const ctx = this.ctx, r = this.rect, atlas = this.atlas, cells = this.cells;
      const tierCfg = window.SNOW.TIERS[this.tier] || window.SNOW.TIERS[0];
      const density = tierCfg.density || 1;
      const post = clamp((t - tl.meltEnd) / Math.max(.01, tl.residueEnd - tl.meltEnd), 0, 1);

      // 1) 细雾（screen 叠加，彼此叠出一层冷光雪雾）。
      if (this._mists && this._mists.length) {
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < this._mists.length; i++) {
          const m = this._mists[i];
          const age = t - m.t0;
          if (age <= 0 || age >= m.life) continue;
          const u = age / m.life;
          const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.8);
          const a = m.alpha * env * (1 - post * 0.4);
          if (a <= 0.004) continue;
          const x = m.x0 + m.vx * age + Math.sin(age * .75 + m.phase) * 9;
          const y = m.y0 + m.vy * age + m.ay * age * age;
          const size = m.size * (0.6 + m.grow * u);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          ctx.globalAlpha = a;
          ctx.save(); ctx.translate(x, y); ctx.rotate(m.rot + m.vr * age);
          ctx.drawImage(this.mistImg || this.fallbackMist, -size / 2, -size / 2, size, size);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      // 2) 细雪碎屑、冰晶颗粒、冷光点。
      const motes = this._motes || [];
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const age = t - m.t0;
        if (age <= 0 || age >= m.life) continue;
        const u = age / m.life;
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.72);
        if (env <= .004) continue;
        const drag = 1 - .34 * u;
        const x = m.x0 + m.vx * age * drag + Math.sin(age * m.swayRate + m.phase) * m.sway * Math.pow(u, 0.8) + 8 * age * u;
        const y = m.y0 + m.vy * age * drag + m.ay * age * age;
        const alpha = m.alpha * env;
        let size = m.size;
        if (m.kind === 'mote') size *= .68 + .64 * u;
        else if (m.kind === 'crystal') size *= .8 + .22 * u;
        else size *= .72 + .46 * Math.sin(Math.PI * Math.min(1, u * 1.1));
        if (m.kind === 'crystal' && atlas && m.cell >= 0) {
          const c = cells[m.cell];
          const cos = Math.cos(m.rot + m.vr * age), sin = Math.sin(m.rot + m.vr * age);
          ctx.globalCompositeOperation = 'lighter';
          ctx.setTransform(this.dpr * cos, this.dpr * sin, -this.dpr * sin, this.dpr * cos, x * this.dpr, y * this.dpr);
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.drawImage(atlas, c.x, c.y, c.size, c.size, -size / 2, -size / 2, size, size);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        } else if (m.kind === 'mote' && atlas && m.cell >= 0 && m.size > 2.55) {
          const c = cells[m.cell];
          const cos = Math.cos(m.rot + m.vr * age * .4), sin = Math.sin(m.rot + m.vr * age * .4);
          ctx.globalCompositeOperation = 'lighter';
          ctx.setTransform(this.dpr * cos, this.dpr * sin, -this.dpr * sin, this.dpr * cos, x * this.dpr, y * this.dpr);
          ctx.globalAlpha = Math.min(1, alpha * .86);
          const s2 = Math.max(2.5, size);
          ctx.drawImage(atlas, c.x, c.y, c.size, c.size, -s2 / 2, -s2 / 2, s2, s2);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        } else if (m.kind === 'glint') {
          const tw = .65 + .35 * Math.sin(age * m.twRate + m.twPhase);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, alpha * tw);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          ctx.drawImage(this.glint, x - size / 2, y - size / 2, size, size);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          ctx.drawImage(this.fallbackDot, x - size, y - size, size * 2, size * 2);
        }
      }
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // 3) 慢速上浮的大冰晶光点。
      ctx.globalCompositeOperation = 'lighter';
      const embers = this._embers || [];
      for (let i = 0; i < embers.length; i++) {
        const e = embers[i];
        const age = t - e.t0;
        if (age <= 0 || age >= e.life) continue;
        const u = age / e.life;
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, .74)), .85);
        const x = e.x0 + e.vx * age + Math.sin(age * e.swayRate + e.phase) * e.sway * Math.pow(u, .8);
        const y = e.y0 + e.vy * age * (1 - .32 * u) - 7 * age * age;
        const tw = .62 + .38 * Math.sin(age * e.twRate + e.twPhase);
        const a = e.alpha * env * tw * (1 - post * .3);
        if (a <= .004) continue;
        const gs = e.size * (0.8 + .35 * Math.sin(Math.PI * Math.min(1, u * 1.1)));
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(this.glint, x - gs / 2, y - gs / 2, gs, gs);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // 4) 蓄力时崩落的边缘细雪。
      const crumbs = this._crumbs || [];
      for (let i = 0; i < crumbs.length; i++) {
        const c = crumbs[i];
        const age = t - c.t0;
        if (age <= 0 || age >= c.life) continue;
        const u = age / c.life;
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, .72)), .8);
        const x = c.x0 + c.vx * age + Math.sin(age * 2.1 + c.phase) * c.sway * u;
        const y = c.y0 + c.vy * age + .5 * c.ay * age * age;
        // v3：蓄力时只落很细的碎雪，不再用一圈高亮光球糊在雪面上。
        const a = env * (0.26 + (c.color > .7 ? .16 : 0));
        if (a <= .005) continue;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, a);
        const gs = c.size * 1.45;
        ctx.drawImage(this.fallbackDot, x - gs / 2, y - gs / 2, gs, gs);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }

    draw(t, tl) {
      if (!this.ready || !this.rect) return;
      const t0 = performance.now();
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (t < tl.moundStart - 0.5) { this.debug.status = 'idle'; this.debug.drawMs = performance.now() - t0; return; }
      this._ensureFx(tl);
      const meltP = clamp((t - tl.meltStart) / Math.max(.01, tl.meltEnd - tl.meltStart), 0, 1);
      const cs = tl.collapseStart != null ? tl.collapseStart : tl.moundGrowEnd - 0.95;
      this.debug.status = t < tl.meltStart
        ? (t < cs ? 'rise' : (t < tl.collapseEnd ? 'collapse' : 'charge'))
        : (meltP < 1 ? 'melt' : (t < tl.residueEnd + 0.2 ? 'residue' : 'settled'));
      // 顺序：地面接触阴影/微光/涟漪 → 雪堆 → 雪雾/粒子/细雪。
      this._drawGround(t, tl);
      this._drawMound(t, tl);
      this._drawFx(t, tl);
      // 结束后及时释放粒子，防内存滞留。
      const doneAt = tl.residueEnd + 0.4;
      if (t > doneAt) {
        if (!this._cleared) {
          this._cleared = true;
          this._motes = []; this._mists = []; this._embers = []; this._crumbs = [];
        }
        this.debug.status = 'settled';
        this.debug.motes = 0; this.debug.mists = 0;
      } else {
        this.debug.motes = (this._motes || []).length;
        this.debug.mists = (this._mists || []).length;
      }
      this.debug.drawMs = performance.now() - t0;
    }
  }

  const SNOW_M_DBS = { mound: 1.5, init() { try { this.mound = window.SNOW.SNOW.moundDprCap; } catch (e) {} } };
  SNOW_M_DBS.init();

  window.SnowV4 = window.SnowV4 || {};
  window.SnowV4.MoundStage = MoundStage;
})();
