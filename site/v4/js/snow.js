/* 雪夜来信 v4 · 多层景深落雪
   贴图来自预渲染冰晶图集；远景微尘 / 中景冰晶 / 近景柔焦雪片，三层不同速度与景深。 */
(function () {
  'use strict';
  const U = window.SnowUtil;
  const { clamp, lerp, mulberry32, loadImage, makeCanvas, TAU, pickDeviceDpr } = U;

  function normalizeCells(meta) {
    const raw = Array.isArray(meta) ? meta : (meta && (meta.cells || meta.sprites || meta.frames || meta.flakes)) || [];
    return raw.map((c) => ({
      name: String(c.name || ''),
      type: String(c.type || 'crystal'),
      x: Number(c.x) || 0,
      y: Number(c.y) || 0,
      size: Number(c.size || c.w || 128) || 128
    }));
  }

  // 备用图集：只有图集加载失败时才启用，保证页面不空白。
  function fallbackAtlas() {
    const S = 128, N = 4, C = 512;
    const c = makeCanvas(C, C);
    const x = c.getContext('2d');
    const cells = [];
    const names = ['stellar-1', 'plate-1', 'ice-dust', 'soft-bokeh'];
    const types = ['crystal', 'crystal', 'dust', 'bokeh'];
    for (let i = 0; i < N; i++) {
      const ox = i * S, oy = 0;
      const cx = ox + S / 2, cy = S / 2;
      cells.push({ name: names[i], type: types[i], x: ox, y: oy, size: S });
      if (i < 2) {
        x.save(); x.translate(cx, cy);
        const g = x.createLinearGradient(-50, -50, 50, 50);
        g.addColorStop(0, 'rgba(253,254,255,.96)');
        g.addColorStop(0.55, 'rgba(211,235,255,.85)');
        g.addColorStop(1, 'rgba(139,190,236,.62)');
        x.strokeStyle = g; x.fillStyle = g; x.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          x.save(); x.rotate(k * Math.PI / 3);
          x.lineWidth = 2.0;
          x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -44); x.stroke();
          for (const u of [0.42, 0.68, 0.86]) {
            x.lineWidth = u > 0.8 ? 1.0 : 1.5;
            x.beginPath();
            x.moveTo(0, -u * 44);
            x.lineTo(-(1 - u + 0.28) * 27, -u * 44 - 8);
            x.moveTo(0, -u * 44);
            x.lineTo((1 - u + 0.28) * 27, -u * 44 - 8);
            x.stroke();
          }
          if (i === 0) {
            x.beginPath(); x.arc(0, -34, 3.2, 0, TAU); x.fill();
          }
          x.restore();
        }
        x.globalAlpha = 0.9; x.beginPath(); x.arc(0, 0, 4.2, 0, TAU); x.fill();
        x.restore();
      } else if (i === 2) {
        const g = x.createRadialGradient(cx, cy, 1, cx, cy, 45);
        g.addColorStop(0, 'rgba(248,253,255,.95)');
        g.addColorStop(0.25, 'rgba(205,233,255,.6)');
        g.addColorStop(1, 'rgba(150,200,245,0)');
        x.fillStyle = g; x.fillRect(ox, 0, S, S);
      } else {
        const g = x.createRadialGradient(cx, cy, 2, cx, cy, 58);
        g.addColorStop(0, 'rgba(224,242,255,.55)');
        g.addColorStop(0.45, 'rgba(170,210,248,.24)');
        g.addColorStop(1, 'rgba(120,170,230,0)');
        x.fillStyle = g; x.fillRect(ox, 0, S, S);
      }
    }
    return { atlas: c, cells };
  }

  class SnowField {
    constructor(opts) {
      this.backCanvas = opts.backCanvas;
      this.frontCanvas = opts.frontCanvas;
      this.backCtx = this.backCanvas.getContext('2d');
      this.frontCtx = this.frontCanvas.getContext('2d');
      this.reduced = !!opts.reduced;
      this.mode = 'miss';
      this.intensity = 0.85;
      this.targetIntensity = 0.85;
      this.presence = 0;
      this.time = 0;
      this.w = 0; this.h = 0;
      this.dprBack = 1; this.dprFront = 1;
      this.far = []; this.mid = []; this.near = [];
      this.atlas = null; this.cells = [];
      this.groups = { crystals: [], dust: [], soft: [] };
      this.attractor = null;
      this.ready = false;
      this.debug = { calls: 0, lastDrawMs: 0 };
    }

    async load(atlasUrl, metaUrl, fallback) {
      let atlas = null, cells = [];
      try {
        const [img, res] = await Promise.all([loadImage(atlasUrl, 4500), fetch(metaUrl, { cache: 'no-store' })]);
        if (!res.ok) throw new Error('atlas meta ' + res.status);
        const meta = await res.json();
        cells = normalizeCells(meta);
        if (!cells.length) throw new Error('atlas meta empty');
        atlas = img;
      } catch (err) {
        const fb = fallbackAtlas();
        atlas = fb.atlas; cells = fb.cells;
        this.loadWarning = String(err && err.message || err);
      }
      if (fallback && !atlas) { const fb = fallbackAtlas(); atlas = fb.atlas; cells = fb.cells; }
      this.atlas = atlas;
      this.cells = cells;
      this.groups.soft = [];
      this.groups.dust = [];
      this.groups.crystals = [];
      this.groups.fine = [];
      this.groups.plates = [];
      cells.forEach((c, i) => {
        const t = (c.type + ' ' + c.name).toLowerCase();
        if (/bokeh|soft|glow|haze/.test(t)) this.groups.soft.push(i);
        else if (/dust|speck|grain/.test(t)) this.groups.dust.push(i);
        else {
          this.groups.crystals.push(i);
          if (/plate|disk|disc|hex/.test(t)) this.groups.plates.push(i);
          else this.groups.fine.push(i);
        }
      });
      if (!this.groups.crystals.length) this.groups.crystals = cells.map((_, i) => i);
      if (!this.groups.fine.length) this.groups.fine = this.groups.crystals.slice();
      if (!this.groups.plates.length) this.groups.plates = this.groups.fine.slice();
      if (!this.groups.dust.length) this.groups.dust = this.groups.crystals.slice();
      if (!this.groups.soft.length) this.groups.soft = this.groups.crystals.slice();
      // 保存给 LetterStage / MoundStage 时，保持 fine/plates 等分组也可见。
      this.ready = true;
      this.resize(true);
      return this;
    }

    resize(force) {
      const w = window.innerWidth, h = window.innerHeight;
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const db = pickDeviceDpr(coarse ? SNOW_DBS.coarse : SNOW_DBS.fine);
      const df = pickDeviceDpr(SNOW_DBS.front);
      if (!force && w === this.w && h === this.h && db === this.dprBack && df === this.dprFront) return;
      this.w = w; this.h = h; this.dprBack = db; this.dprFront = df;
      this.backCanvas.width = Math.round(w * db);
      this.backCanvas.height = Math.round(h * db);
      this.frontCanvas.width = Math.round(w * df);
      this.frontCanvas.height = Math.round(h * df);
      this._seed();
    }

    _seed() {
      const w = this.w, h = this.h;
      if (!w || !h || !this.cells.length) return;
      this.far = []; this.mid = []; this.near = [];
      const area = w * h;
      const factor = clamp(area / 360000, 0.72, 2.1);
      const tone = this.mode === 'love' ? 1.14 : 1;
      const rm = this.reduced ? 0.46 : 1;
      let farN = Math.round(96 * factor * tone * rm);
      let midN = Math.round(60 * factor * tone * rm);
      const nearN = Math.round(11 * clamp(factor, 0.82, 1.7) * tone * (this.reduced ? 0.5 : 1));
      const cap = SNOW_DBS.max;
      const total = farN + midN;
      if (total > cap) { const k = cap / total; farN = Math.floor(farN * k); midN = Math.floor(midN * k); }
      const seedBase = this.mode === 'love' ? 0x10e5a2026 : 0x905a2026;
      const R = mulberry32(seedBase);
      const G = this.groups;
      const fine = G.fine && G.fine.length ? G.fine : G.crystals;
      const plates = G.plates && G.plates.length ? G.plates : fine;
      const pick = (arr) => arr[Math.floor(R() * arr.length) % arr.length];
      const farScale = clamp(Math.min(w / 390, h / 720), 0.8, 1.35);
      for (let i = 0; i < farN; i++) {
        const dust = R() < 0.74;
        const ci = dust ? pick(G.dust) : (R() < 0.55 ? pick(fine) : pick(plates));
        this.far.push({
          layer: 'far', cell: ci,
          x: R() * (w + 40) - 20, y: R() * (h + 20) - 10,
          size: (dust ? 3.2 + Math.pow(R(), 1.6) * 5.2 : 4.5 + Math.pow(R(), 1.4) * 6.5) * farScale,
          alpha: dust ? 0.22 + R() * 0.32 : 0.2 + R() * 0.34,
          vy: (12 + R() * 18) * farScale, vx: (R() - 0.5) * 8,
          wind: 0.45 + R() * 0.4,
          rot: R() * TAU, vr: (R() - 0.5) * 0.55,
          sway: 3 + R() * 9, swayRate: 0.35 + R() * 0.6, swayPhase: R() * TAU,
          twinkle: R() < 0.3 ? 0.25 + R() * 0.35 : 0, twRate: 0.7 + R() * 1.5, twPhase: R() * TAU
        });
      }
      for (let i = 0; i < midN; i++) {
        const usePlate = R() < 0.12;
        const ci = usePlate ? pick(plates) : pick(fine);
        const big = !usePlate && R() < 0.12;
        this.mid.push({
          layer: 'mid', cell: ci,
          x: R() * (w + 80) - 40, y: R() * (h + 60) - 30,
          size: (usePlate ? 7 + R() * 7 : big ? 24 + R() * 11 : 9 + Math.pow(R(), 1.35) * 16) * farScale,
          alpha: usePlate ? 0.22 + R() * 0.20 : big ? 0.38 + R() * 0.24 : 0.34 + R() * 0.44,
          vy: (28 + R() * 28) * farScale, vx: (R() - 0.5) * 10,
          wind: 0.75 + R() * 0.45,
          rot: R() * TAU, vr: (R() - 0.5) * 0.9,
          sway: 8 + R() * 20, swayRate: 0.4 + R() * 0.7, swayPhase: R() * TAU,
          twinkle: R() < 0.42 ? 0.28 + R() * 0.5 : 0, twRate: 0.7 + R() * 2.0, twPhase: R() * TAU
        });
      }
      for (let i = 0; i < nearN; i++) {
        const soft = R() < (this.mode === 'love' ? 0.5 : 0.58);
        const ci = soft ? pick(G.soft) : pick(fine);
        this.near.push({
          layer: 'near', cell: ci,
          x: R() * (w + 150) - 75, y: R() * (h + 100) - 50,
          size: soft ? 52 + R() * (w < 500 ? 46 : 82) : 30 + R() * 30,
          alpha: soft ? 0.16 + R() * 0.17 : 0.34 + R() * 0.24,
          vy: (62 + R() * 38) * clamp(farScale, 0.88, 1.18), vx: (R() - 0.5) * 14,
          wind: 1.0 + R() * 0.55,
          rot: R() * TAU, vr: (R() - 0.5) * 0.42,
          sway: 16 + R() * 28, swayRate: 0.28 + R() * 0.42, swayPhase: R() * TAU,
          twinkle: soft ? 0 : (R() < 0.4 ? 0.3 : 0), twRate: 0.5 + R() * 1.1, twPhase: R() * TAU
        });
      }
      for (const p of this.near) {
        if (this.mode === 'love' && p.alpha < 0.35) p.alpha *= 1.12;
      }
    }

    setMode(mode) {
      if (mode !== 'love' && mode !== 'miss') return;
      if (this.mode === mode && this.far.length) return;
      this.mode = mode;
      this._seed();
    }

    resetPresence() { this.presence = 0; }
    setIntensity(v) { this.targetIntensity = clamp(v, 0.3, 1.7); }
    setAttractor(a) { this.attractor = a || null; }
    getCounts() { return { far: this.far.length, mid: this.mid.length, near: this.near.length, total: this.far.length + this.mid.length + this.near.length }; }

    update(dt, t) {
      dt = Math.min(Math.max(dt, 0), 0.05);
      this.time = t;
      this.intensity += (this.targetIntensity - this.intensity) * (1 - Math.exp(-dt * 1.5));
      this.presence = Math.min(1, this.presence + dt / (this.reduced ? 0.5 : 1.25));
      const w = this.w, h = this.h;
      const love = this.mode === 'love';
      const gust = love
        ? 9 + Math.sin(t * 0.24 + 0.6) * 5 + Math.sin(t * 0.67 + 1.1) * 2.6
        : 13 + Math.sin(t * 0.23 + 0.3) * 8.5 + Math.sin(t * 0.61 + 0.8) * 3.4;
      const inten = this.intensity;
      const at = this.attractor;
      const move = (p) => {
        const sp = 0.82 + 0.18 * inten;
        p.x += (p.vx + gust * p.wind + Math.sin(t * p.swayRate + p.swayPhase) * p.sway) * dt * sp;
        p.y += p.vy * dt * sp;
        p.rot += p.vr * dt;
        if (at && p.layer !== 'near') {
          if (p.y > at.y - at.ry && p.y < at.y + at.ry * 0.66 && Math.abs(p.x - at.x) < at.rx) {
            const k = 1 - clamp(Math.abs(p.x - at.x) / at.rx, 0, 1);
            p.x += (at.x - p.x) * (0.45 + 0.35 * k) * dt * (p.layer === 'mid' ? 1.25 : 0.7);
          }
        }
        const m = p.size + 14;
        if (p.y > h + m) {
          p.y = -m - Math.random() * 24;
          p.x = Math.random() * (w + 80) - 40;
        }
        if (p.x > w + m) p.x = -m - Math.random() * 12;
        else if (p.x < -m) p.x = w + m + Math.random() * 12;
      };
      for (let i = 0; i < this.far.length; i++) move(this.far[i]);
      for (let i = 0; i < this.mid.length; i++) move(this.mid[i]);
      for (let i = 0; i < this.near.length; i++) move(this.near[i]);
    }

    _drawGroup(ctx, arr, dpr, t, alphaMul, blend) {
      const atlas = this.atlas, cells = this.cells, present = this.presence;
      if (blend) ctx.globalCompositeOperation = blend;
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        const c = cells[p.cell];
        let a = p.alpha * present * alphaMul;
        if (p.twinkle) a *= 1 + p.twinkle * (0.38 * Math.sin(t * p.twRate + p.twPhase) + 0.12 * Math.sin(t * p.twRate * 2.31 + 1.7));
        if (a <= 0.008) continue;
        if (a > 1) a = 1;
        const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
        ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = a;
        const s = p.size;
        ctx.drawImage(atlas, c.x, c.y, c.size, c.size, -s / 2, -s / 2, s, s);
      }
    }

    draw() {
      if (!this.ready) return;
      const t0 = performance.now();
      const ctx = this.backCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, this.backCanvas.width, this.backCanvas.height);
      const inten = 1 + (this.intensity - 1) * 0.18;
      this._drawGroup(ctx, this.far, this.dprBack, this.time, 0.95 * inten, 'source-over');
      this._drawGroup(ctx, this.mid, this.dprBack, this.time, 1.0 * inten, 'source-over');
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      const fctx = this.frontCtx;
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.globalAlpha = 1;
      fctx.globalCompositeOperation = 'source-over';
      fctx.clearRect(0, 0, this.frontCanvas.width, this.frontCanvas.height);
      this._drawGroup(fctx, this.near, this.dprFront, this.time, 1.0, 'screen');
      fctx.globalAlpha = 1;
      fctx.globalCompositeOperation = 'source-over';
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      this.debug.calls++;
      this.debug.lastDrawMs = performance.now() - t0;
    }
  }

  // 从 config 读取后注入的 DPR 上限；允许 SnowField 独立使用。
  const SNOW_DBS = {
    coarse: 1.5, fine: 1.75, front: 1.25, max: 320,
    init() { try { const s = window.SNOW.SNOW; this.coarse = s.dprCap.coarse; this.fine = s.dprCap.fine; this.front = s.frontDprCap; this.max = s.maxBackFlakes; } catch (e) {} }
  };
  SNOW_DBS.init();

  window.SnowV4 = { SnowField, fallbackAtlas };
})();
