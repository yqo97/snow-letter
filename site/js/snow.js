/* 雪夜来信 · 轻量 2D 粒子与飘雪（无依赖）
   - 贴图在启动时用 canvas 现画：六出冰晶、虚焦雪片、柔光粒子
   - 同一张 fx-canvas 负责：飘雪、雪堆边缘碎雪、卡点崩解粒子、水光涟漪、残光
*/
(function () {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5);
  const TAU = Math.PI * 2;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  /* ---------- Snowflake sprite foundry ---------- */

  function drawCrystal(ctx, S, kind, rnd) {
    const R = S * 0.43;
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(244, 251, 255, 0.96)';
    ctx.fillStyle = 'rgba(242, 251, 255, 0.9)';
    ctx.shadowColor = 'rgba(196, 234, 255, 0.75)';
    ctx.shadowBlur = S * 0.045;

    if (kind === 0) {
      // Six-fold fern dendrite.
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 3);
        ctx.lineWidth = S * 0.036;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -R);
        ctx.stroke();
        const nodes = [0.34, 0.56, 0.75, 0.9];
        nodes.forEach((u, i) => {
          const y = -R * u;
          const bl = R * (0.34 - i * 0.055);
          ctx.lineWidth = S * (0.026 - i * 0.003);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(bl * 0.86, y - bl * 0.6);
          ctx.moveTo(0, y);
          ctx.lineTo(-bl * 0.86, y - bl * 0.6);
          ctx.stroke();
          if (i < 2) {
            ctx.beginPath();
            ctx.moveTo(bl * 0.86, y - bl * 0.6);
            ctx.lineTo(bl * 1.15, y - bl * 0.96);
            ctx.moveTo(-bl * 0.86, y - bl * 0.6);
            ctx.lineTo(-bl * 1.15, y - bl * 0.96);
            ctx.stroke();
          }
        });
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.045, 0, TAU);
      ctx.fill();
    } else if (kind === 1) {
      // Hex plate with radiating facets.
      ctx.lineWidth = S * 0.022;
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.34);
        ctx.lineTo(0, -R);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(R * 0.24, -R * 0.42);
        ctx.lineTo(R * 0.24, -R * 0.92);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.92);
        ctx.lineTo(-R * 0.24, -R * 0.68);
        ctx.lineTo(-R * 0.24, -R * 0.42);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const r = R * 0.36;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.lineWidth = S * 0.026;
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7, S * 0.03, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 2) {
      // Feather crystal: twisted arms + tiny beads.
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 3 + 0.12);
        ctx.lineWidth = S * 0.03;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(R * 0.08, -R * 0.56, 0, -R);
        ctx.stroke();
        for (let j = 0; j < 3; j++) {
          const y = -R * (0.38 + j * 0.2);
          const bl = R * (0.25 - j * 0.04);
          ctx.lineWidth = S * 0.024;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.quadraticCurveTo(bl * 0.55, y - bl * 0.2, bl, y - bl * 0.85);
          ctx.moveTo(0, y);
          ctx.quadraticCurveTo(-bl * 0.55, y - bl * 0.2, -bl, y - bl * 0.85);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(bl, y - bl * 0.85, S * 0.028, 0, TAU);
          ctx.arc(-bl, y - bl * 0.85, S * 0.028, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.06, 0, TAU);
      ctx.fill();
    } else {
      // Delicate four-point ice star with a warm-white core.
      ctx.rotate(rnd() * 0.6);
      ctx.lineWidth = S * 0.025;
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.1);
        ctx.lineTo(0, -R);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.55);
        ctx.lineTo(R * 0.18, -R * 0.72);
        ctx.moveTo(0, -R * 0.55);
        ctx.lineTo(-R * 0.18, -R * 0.72);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, S * 0.065, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSoft(ctx, S, rgb, stops) {
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(stops[0], `rgba(${rgb},.58)`);
    g.addColorStop(stops[1], `rgba(${rgb},.14)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  function drawBokeh(ctx, S) {
    const c = S / 2;
    const g = ctx.createRadialGradient(c, c, S * 0.05, c, c, S * 0.48);
    g.addColorStop(0, 'rgba(235,248,255,.2)');
    g.addColorStop(0.62, 'rgba(219,242,255,.24)');
    g.addColorStop(0.88, 'rgba(217,241,255,.42)');
    g.addColorStop(0.96, 'rgba(226,246,255,.12)');
    g.addColorStop(1, 'rgba(226,246,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, S * 0.48, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235,250,255,.14)';
    ctx.lineWidth = S * 0.015;
    ctx.beginPath();
    ctx.arc(c, c, S * 0.38, 0, TAU);
    ctx.stroke();
  }

  function blurCopy(src, px) {
    const c = makeCanvas(src.width, src.height);
    const x = c.getContext('2d');
    x.filter = `blur(${px}px)`;
    x.drawImage(src, 0, 0);
    x.filter = 'none';
    return c;
  }

  function createSprites() {
    const R = mulberry32(0x5a0f2026);
    const crisp = [], nearCrystals = [], farStars = [];
    for (let i = 0; i < 4; i++) {
      const c = makeCanvas(160, 160);
      drawCrystal(c.getContext('2d'), 160, i, R);
      crisp.push(c);
      farStars.push(c);
    }
    for (let i = 0; i < 3; i++) nearCrystals.push(blurCopy(crisp[i], 2.6));

    const soft = makeCanvas(96, 96);
    drawSoft(soft.getContext('2d'), 96, '240,250,255', [0.36, 0.7]);
    const softWarm = makeCanvas(96, 96);
    drawSoft(softWarm.getContext('2d'), 96, '255,239,214', [0.36, 0.7]);
    const softGold = makeCanvas(96, 96);
    drawSoft(softGold.getContext('2d'), 96, '255,226,178', [0.32, 0.68]);

    const bokeh = makeCanvas(192, 192);
    drawBokeh(bokeh.getContext('2d'), 192);

    return { crisp, nearCrystals, farStars, soft, softWarm, softGold, bokeh };
  }

  /* ---------- Main 2D stage ---------- */

  class EffectsStage {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.dpr = 1;
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.sprites = createSprites();
      this.reduced = false;
      this.mode = 'idle';
      this.tier = 1;
      this.flakes = [];
      this.dust = [];
      this.shards = [];
      this.puffs = [];
      this.glints = [];
      this.rings = [];
      this.streaks = [];
      this.drop = null;
      this.intensity = 0;
      this.targetIntensity = 0;
      this.windKick = 0;
      this.edgeLevel = 0;
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
      this.resize();
    }

    resize() {
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.vw * this.dpr);
      this.canvas.height = Math.round(this.vh * this.dpr);
    }

    begin(mode, tier, reduced) {
      this.mode = mode;
      this.tier = tier || 1;
      this.reduced = !!reduced;
      this.flakes = [];
      this.dust = [];
      this.shards = [];
      this.puffs = [];
      this.glints = [];
      this.rings = [];
      this.streaks = [];
      this.drop = null;
      this.intensity = mode === 'love' ? 1 : 0;
      this.targetIntensity = mode === 'love' ? 1 : 0;
      this.windKick = 0;
      this.edgeLevel = 0;
      this.resize();
      const baseCount = Math.round(clamp((this.vw * this.vh) / 1720, 118, 330));
      const count = Math.round(baseCount * (mode === 'love' ? 1.24 : 1) * (this.reduced ? 0.52 : 1));
      this.seedFlakes(count);
    }

    stop() {
      this.mode = 'idle';
      this.targetIntensity = 0;
      this.flakes = [];
      this.dust = [];
      this.shards = [];
      this.puffs = [];
      this.glints = [];
      this.rings = [];
      this.streaks = [];
      this.drop = null;
      this.clear();
    }

    clear() {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    seedFlakes(count) {
      const R = mulberry32(this.mode === 'love' ? 0x10e5e2026 : 0x905a2026);
      const love = this.mode === 'love';
      const s = this.sprites;
      for (let i = 0; i < count; i++) {
        const dr = R();
        let layer;
        if (dr < 0.66) layer = 0;
        else if (dr < 0.93) layer = 1;
        else layer = 2;

        const f = {
          layer,
          bx: R() * (this.vw + 120) - 60,
          y: R() * (this.vh + 100) - 60,
          phase: R() * TAU,
          sway: 0,
          freq: 0.5 + R() * 0.9,
          rot: R() * TAU,
          vr: 0,
          vy: 0,
          vs: 1,
          size: 4,
          alpha: 0.5,
          sprite: s.soft,
          threshold: 0,
          tw: R() * TAU
        };

        if (layer === 0) {
          f.size = 0.95 + R() * 1.9;
          f.vy = 18 + R() * 24;
          f.sway = 5 + R() * 13;
          f.alpha = 0.3 + R() * 0.38;
          f.sprite = R() < 0.8 ? s.soft : s.farStars[(R() * 4) | 0];
          f.vr = (R() - 0.5) * 0.4;
          f.threshold = love ? R() * 0.2 : R() * 0.94;
        } else if (layer === 1) {
          f.size = 5.8 + R() * 8.2;
          f.vy = 33 + R() * 34;
          f.sway = 10 + R() * 22;
          f.alpha = 0.34 + R() * 0.38;
          f.sprite = s.crisp[(R() * 4) | 0];
          f.vr = (R() - 0.5) * 0.65;
          f.threshold = love ? R() * 0.22 : R() * 0.92;
        } else {
          f.size = 13 + R() * 19;
          f.vy = (48 + R() * 44) * (love ? 0.92 : 1.05);
          f.sway = 14 + R() * 24;
          f.alpha = 0.07 + R() * 0.13;
          f.sprite = R() < 0.22 ? s.bokeh : s.nearCrystals[(R() * 3) | 0];
          f.vr = (R() - 0.5) * 0.28;
          f.threshold = love ? R() * 0.25 : R() * 0.9;
        }
        f.freq = 0.28 + R() * 0.72;
        f.tw = R() * TAU;
        this.flakes.push(f);
      }
      // Low thresholds first so density ramps naturally.
      this.flakes.sort((a, b) => a.threshold - b.threshold);
    }

    setSnow(v) { this.targetIntensity = v; }

    resetBurst() {
      this.dust.length = 0;
      this.shards.length = 0;
      this.puffs.length = 0;
      this.glints.length = 0;
      this.rings.length = 0;
      this.streaks.length = 0;
      this.drop = null;
      this.windKick = 0;
    }

    /* 卡点：雪堆内部碎裂、边缘剥落、反重力冰晶、水光涟漪 */
    burst(t, opts) {
      const tier = opts.tier || this.tier;
      const cfg = window.SNOW.TIERS[tier].burst;
      const rect = opts.rect;
      const samples = opts.samples || [];
      const R = Math.random;
      const reduced = this.reduced;
      const power = cfg.dustPower;
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.58;
      const baseY = opts.baseY != null ? opts.baseY : rect.y + rect.h - 4;
      const s = this.sprites;
      const scale = reduced ? 0.6 : 1;

      this.resetBurst();
      this.windKick = (tier === 1 ? 16 : tier === 2 ? 28 : 48) * (reduced ? 0.4 : 1);
      this.drop = { born: t, cx, baseY, power, tier, width: rect.w, height: rect.h };

      const pick = () => {
        if (samples.length) return samples[(R() * samples.length) | 0];
        return {
          u: clamp(0.5 + (R() - 0.5) * 0.62 + (R() - 0.5) * 0.22, 0, 1),
          v: clamp(0.62 + (R() - 0.5) * 0.55, 0.15, 1),
          b: 0.65 + R() * 0.35
        };
      };

      // 1. fine snow dust / ice powder
      const dustCount = Math.round(cfg.dust * scale);
      for (let i = 0; i < dustCount; i++) {
        const p = pick();
        const x = rect.x + p.u * rect.w + (R() - 0.5) * 8;
        const y = rect.y + p.v * rect.h + (R() - 0.5) * 8;
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy * 1.25) + 16;
        const nx = dx / d, ny = dy / d;
        const radial = (0.35 + R() * 1.25) * (42 + 105 * power);
        const buoyant = R() < 0.38 + power * 0.12;
        const vx = nx * radial + (R() - 0.5) * 46 + 8 * power;
        const vy = ny * radial * 0.52 - (18 + R() * 100 * power) - (buoyant ? 24 + R() * 55 * power : 0);
        const life = (1.0 + R() * 1.65) * (buoyant ? 1.25 : 0.95);
        const warm = R() < 0.07;
        this.dust.push({
          born: t + R() * 0.14,
          x, y, vx, vy,
          ay: buoyant ? -(8 + R() * 26) : 22 + R() * 82 * power,
          drag: 1.05 + R() * 1.15,
          size: (1.3 + R() * 3.4) * (0.82 + power * 0.34),
          life,
          alpha: (0.42 + R() * 0.46) * (0.8 + power * 0.22),
          tw: R() * TAU,
          sprite: warm ? (R() < 0.5 ? s.softWarm : s.softGold) : (R() < 0.2 && R() < power ? s.softGold : s.soft),
          warm
        });
      }

      // 2. brighter glints and drifting ice crystals (anti-gravity)
      const glintCount = Math.round(cfg.sparkles * (reduced ? 0.65 : 1.2));
      for (let i = 0; i < glintCount; i++) {
        const p = pick();
        const x = rect.x + p.u * rect.w + (R() - 0.5) * 22;
        const y = rect.y + p.v * rect.h + (R() - 0.5) * 18;
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy) + 18;
        const radial = (0.55 + R() * 1.15) * (46 + 110 * power);
        const buoyant = R() < 0.6;
        const life = 1.1 + R() * 1.7;
        this.glints.push({
          born: t + R() * 0.24,
          x, y,
          vx: (dx / d) * radial + (R() - 0.5) * 28,
          vy: (dy / d) * radial * 0.45 - (20 + R() * 72 * power) - (buoyant ? 26 + R() * 50 * power : 0),
          ay: buoyant ? -(10 + R() * 22) : 14 + R() * 45,
          drag: 0.95 + R() * 0.75,
          size: 4.2 + R() * (6 + power * 8.5),
          life,
          delay: R() * 0.18,
          tw: R() * TAU,
          warm: R() < 0.2,
          sprite: R() < 0.52 ? s.crisp[(R() * 4) | 0] : (R() < 0.3 ? s.farStars[(R() * 4) | 0] : s.soft)
        });
      }

      // 3. irregular ice shards
      const shardCount = Math.round(cfg.shards * (reduced ? 0.5 : 1));
      for (let i = 0; i < shardCount; i++) {
        const p = pick();
        const x = rect.x + p.u * rect.w;
        const y = rect.y + p.v * rect.h;
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy * 1.1) + 14;
        const radial = (0.42 + R() * 1.35) * (46 + 112 * power);
        const n = 3 + ((R() * 3) | 0);
        const pts = [];
        const rr = (1.4 + R() * 2.4) * (0.85 + power * 0.56);
        for (let j = 0; j < n; j++) {
          const a = (j / n) * TAU + (R() - 0.5) * 0.8;
          const r = rr * (0.58 + R() * 0.72);
          pts.push([Math.cos(a) * r, Math.sin(a) * r * (0.62 + R() * 0.5)]);
        }
        this.shards.push({
          born: t + R() * 0.09,
          x, y,
          vx: (dx / d) * radial + (R() - 0.5) * 52,
          vy: (dy / d) * radial * 0.4 - (24 + R() * 96 * power),
          ay: 80 + R() * 95,
          drag: 0.55 + R() * 0.6,
          rot: R() * TAU,
          vr: (R() - 0.5) * 8.5,
          life: 0.9 + R() * 1.15,
          alpha: 0.5 + R() * 0.42,
          pts,
          warm: R() < 0.14
        });
      }

      // 4. soft luminous puffs (the "sublimation" cloud)
      const puffCount = Math.round(cfg.puffs * (reduced ? 0.6 : 1));
      for (let i = 0; i < puffCount; i++) {
        const p = pick();
        const x = rect.x + p.u * rect.w;
        const y = rect.y + p.v * rect.h;
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy) + 12;
        this.puffs.push({
          born: t + R() * 0.25,
          x, y,
          vx: (dx / d) * (12 + R() * 28) + (R() - 0.5) * 12,
          vy: (dy / d) * (8 + R() * 16) - (8 + R() * 26 * power),
          r0: 16 + R() * 26,
          r1: (70 + R() * 110) * (0.74 + power * 0.36),
          life: 1.3 + R() * 1.35,
          alpha: 0.1 + R() * 0.16,
          warm: R() < 0.22,
          sprite: R() < 0.22 ? s.softWarm : s.soft
        });
      }

      // 5. water-light ripples spreading over the snow base
      const ringCount = Math.round(cfg.rings * (reduced ? 0.7 : 1) + (tier === 3 ? 1 : 0));
      for (let i = 0; i < ringCount; i++) {
        const k = i / Math.max(1, ringCount - 1);
        this.rings.push({
          born: t + i * 0.075,
          cx: cx + (R() - 0.5) * 22,
          cy: baseY + 2 + R() * 5,
          maxR: cfg.ringMax * (0.58 + k * 0.45) * (0.92 + R() * 0.16),
          life: 1.2 + R() * 0.7,
          width: 1 + R() * 1.35,
          warm: i === ringCount - 1 && tier === 3
        });
      }

      // 6. tier 3: driven gusts across the whole viewport
      if (tier === 3) {
        const n = Math.round(cfg.streak * (reduced ? 0.4 : 1));
        for (let i = 0; i < n; i++) {
          this.streaks.push({
            born: t + R() * 0.58,
            x: -this.vw * 0.15 + R() * this.vw * 1.1,
            y: this.vh * (0.12 + R() * 0.78),
            vx: this.vw * (0.9 + R() * 1.15),
            vy: (R() - 0.35) * 170,
            len: 26 + R() * 138,
            life: 0.36 + R() * 0.55,
            width: 0.55 + R() * 1.05,
            alpha: 0.12 + R() * 0.26,
            warm: R() < 0.18
          });
        }
      }
    }

    /* 蓄力阶段：雪堆边缘不断有细雪剥落 */
    emitEdge(t, rect, samples, power) {
      if (!samples || !samples.length) return;
      const R = Math.random;
      const count = this.reduced ? 1 : 2 + ((power * 3) | 0);
      const s = this.sprites;
      for (let i = 0; i < count; i++) {
        // bias to upper / side edges
        let p = samples[(R() * samples.length) | 0];
        for (let k = 0; k < 2; k++) {
          const q = samples[(R() * samples.length) | 0];
          if (q.v < p.v) p = q;
        }
        const x = rect.x + p.u * rect.w + (R() - 0.5) * 16;
        const y = rect.y + p.v * rect.h + (R() - 0.5) * 8;
        const side = p.u < 0.5 ? -1 : 1;
        this.dust.push({
          born: t,
          x, y,
          vx: side * (4 + R() * 16) * (0.8 + power) + (R() - 0.5) * 8,
          vy: -(6 + R() * 22) * (0.6 + power * 0.6) + R() * 8,
          ay: 20 + R() * 30,
          drag: 1.1 + R() * 0.8,
          size: 1.6 + R() * 3.6,
          life: 1.1 + R() * 1.25,
          alpha: 0.24 + R() * 0.36,
          tw: R() * TAU,
          sprite: R() < 0.15 ? s.softWarm : s.soft,
          warm: false
        });
      }
    }

    pushWind(amount) { this.windKick += amount; }

    /* A tiny soft puff of snow when a thread gently breaks / a charm drifts home. */
    emitPuff(t, x, y, size, count) {
      const R = Math.random;
      const s = this.sprites;
      const n = count || (this.reduced ? 6 : 14);
      for (let i = 0; i < n; i++) {
        const a = R() * TAU;
        const sp = 10 + R() * 40;
        this.dust.push({
          born: t + R() * 0.05,
          x: x + (R() - 0.5) * (size || 20) * 0.7,
          y: y + (R() - 0.5) * (size || 20) * 0.55,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.58 - 8 - R() * 20,
          ay: 28 + R() * 32,
          drag: 1.7 + R() * 1.1,
          size: 1.6 + R() * 3.2,
          life: 0.8 + R() * 0.85,
          alpha: 0.28 + R() * 0.32,
          tw: R() * TAU,
          sprite: R() < 0.2 ? s.softWarm : s.soft,
          warm: false
        });
      }
    }

    update(dt, t) {
      if (this.mode === 'idle') return;
      dt = Math.min(dt, 0.05);
      this.intensity += (this.targetIntensity - this.intensity) * (1 - Math.exp(-2.6 * dt));
      if (Math.abs(this.intensity - this.targetIntensity) < 0.002) this.intensity = this.targetIntensity;
      this.windKick *= Math.exp(-1.25 * dt);

      const love = this.mode === 'love';
      const tier = this.tier;
      const gust = Math.sin(t * 0.38 + 0.8) * (love ? 5 : 10 + tier * 2.2) + Math.sin(t * 1.13) * (love ? 2 : 5);
      const wind = (love ? 5 : -7 - tier * 2.2) + gust + this.windKick;
      const speedMul = 0.86 + 0.2 * this.intensity + (love ? 0 : 0.04 * tier);

      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        const depth = f.layer === 0 ? 0.6 : f.layer === 1 ? 0.9 : 1.25;
        f.bx += wind * depth * dt;
        f.y += f.vy * speedMul * dt;
        f.rot += f.vr * dt;
        f.phase += f.freq * dt;
        if (f.bx < -80) f.bx += this.vw + 160;
        if (f.bx > this.vw + 80) f.bx -= this.vw + 160;
        if (f.y > this.vh + f.size * 2) {
          f.y = -f.size * 2 - Math.random() * 60;
          f.bx = Math.random() * (this.vw + 120) - 60;
        }
      }

      // Drop long-dead particles occasionally (draw already skips them).
      if (this.dust.length > 1800) this.dust = this.dust.filter((p) => t - p.born < p.life + 0.5);
      if (this.drop && t - this.drop.born > 7.5) this.drop = null;
      if (this.rings.length && t - this.rings[this.rings.length - 1].born > 4) this.rings = this.rings.filter((r) => t - r.born < r.life + 0.5);
    }

    drawFlake(ctx, f, t) {
      const aFactor = smoothstep(f.threshold - 0.14, f.threshold + 0.08, this.intensity);
      if (aFactor <= 0.005) return;
      const tw = 0.82 + 0.18 * Math.sin(t * (0.8 + f.freq) + f.tw);
      const alpha = clamp(f.alpha * aFactor * tw * (f.layer === 0 ? 0.95 : 1), 0, 1);
      if (alpha < 0.01) return;
      const x = f.bx + Math.sin(f.phase + f.tw * 0.15) * f.sway;
      const s = f.size;
      ctx.globalAlpha = alpha;
      if (f.layer === 1) {
        ctx.save();
        ctx.translate(x, f.y);
        ctx.rotate(f.rot);
        ctx.drawImage(f.sprite, -s / 2, -s / 2, s, s);
        ctx.restore();
      } else if (f.layer === 2) {
        ctx.save();
        ctx.translate(x, f.y);
        ctx.rotate(f.rot * 0.5);
        ctx.drawImage(f.sprite, -s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        const s2 = f.sprite === this.sprites.soft ? s * 4.4 : s * 1.9;
        ctx.drawImage(f.sprite, x - s2 / 2, f.y - s2 / 2, s2, s2);
      }
    }

    draw(t) {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const s = this.sprites;

      // ---- residual water-light under everything ----
      if (this.drop) {
        const age = t - this.drop.born;
        if (age >= 0 && age < 6.2) {
          const k = clamp(age / 6.2, 0, 1);
          const envelope = Math.pow(1 - k, 1.4) * easeOutCubic(clamp(age / 0.5, 0, 1));
          const w = this.drop.width * (0.74 + 0.42 * easeOutCubic(clamp(age / 2, 0, 1)));
          const h = Math.max(54, this.drop.height * 0.56);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.36 * envelope * (0.7 + this.drop.power * 0.4);
          ctx.drawImage(s.soft, this.drop.cx - w / 2, this.drop.baseY - h * 0.48, w, h);
          ctx.globalAlpha = 0.22 * envelope * this.drop.power;
          ctx.drawImage(s.softWarm, this.drop.cx - w * 0.22, this.drop.baseY - h * 0.15, w * 0.44, h * 0.3);
          ctx.restore();
        }
      }

      // ---- snow layers ----
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < this.flakes.length; i++) {
          const f = this.flakes[i];
          if (f.layer === layer) this.drawFlake(ctx, f, t);
        }
      }
      ctx.restore();

      // ---- waves / ripples on the snow base ----
      for (const r of this.rings) {
        const age = t - r.born;
        if (age < 0 || age > r.life) continue;
        const u = age / r.life;
        const rr = r.maxR * (0.16 + 0.84 * easeOutCubic(u));
        const alpha = Math.pow(1 - u, 1.65) * 0.78;
        if (alpha < 0.01) continue;
        ctx.save();
        ctx.translate(r.cx, r.cy);
        ctx.scale(1, 0.26);
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.strokeStyle = r.warm ? `rgba(255,235,204,${alpha})` : `rgba(205,238,255,${alpha})`;
        ctx.lineWidth = r.width * (1.1 - u * 0.5);
        ctx.shadowColor = r.warm ? 'rgba(255,227,185,.7)' : 'rgba(154,219,250,.8)';
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.restore();
      }

      // ---- shimmering micro sparkles emitted during afterglow ----
      for (const g of this.glints) {
        const age = t - g.born - (g.delay || 0);
        if (age < 0 || age >= g.life) continue;
        const u = age / g.life;
        const k = (1 - Math.exp(-g.drag * age)) / g.drag;
        const x = g.x + g.vx * k;
        const y = g.y + g.vy * k + g.ay * age * age * 0.33;
        const fade = smoothstep(0, 0.08, age) * Math.pow(1 - u, 1.35);
        const tw = 0.72 + 0.28 * Math.sin(age * 10 + g.tw);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(fade * tw, 0, 1);
        if (g.sprite === s.soft) {
          ctx.globalAlpha *= 0.72;
          ctx.drawImage(s.soft, x - g.size * 1.6, y - g.size * 1.6, g.size * 3.2, g.size * 3.2);
        } else {
          ctx.translate(x, y);
          ctx.rotate(age * 0.9 + g.tw);
          ctx.drawImage(g.sprite, -g.size / 2, -g.size / 2, g.size, g.size);
        }
        ctx.restore();
      }

      // ---- soft puffs (sublimation vapour) ----
      for (const p of this.puffs) {
        const age = t - p.born;
        if (age < 0 || age > p.life) continue;
        const u = age / p.life;
        const e = easeOutCubic(u);
        const r = lerp(p.r0, p.r1, e);
        const x = p.x + p.vx * age;
        const y = p.y + p.vy * age;
        const alpha = p.alpha * Math.pow(1 - u, 1.2) * smoothstep(0, 0.12, u);
        if (alpha < 0.003) continue;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = alpha * 2.1;
        ctx.drawImage(p.sprite, x - r, y - r * 0.72, r * 2, r * 1.44);
        ctx.restore();
      }

      // ---- ice shards ----
      for (const sh of this.shards) {
        const age = t - sh.born;
        if (age < 0 || age >= sh.life) continue;
        const u = age / sh.life;
        const k = (1 - Math.exp(-sh.drag * age)) / sh.drag;
        const x = sh.x + sh.vx * k;
        const y = sh.y + sh.vy * k + sh.ay * age * age * 0.36;
        const fade = Math.pow(1 - u, 1.15) * smoothstep(0, 0.06, age);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(sh.rot + sh.vr * age);
        ctx.globalAlpha = clamp(sh.alpha * fade, 0, 1);
        ctx.beginPath();
        for (let j = 0; j < sh.pts.length; j++) {
          const [px, py] = sh.pts[j];
          if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = sh.warm ? 'rgba(255,239,214,.9)' : 'rgba(205,236,255,.86)';
        ctx.fill();
        ctx.strokeStyle = sh.warm ? 'rgba(255,248,232,.9)' : 'rgba(246,253,255,.92)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }

      // ---- anti-gravity snow dust ----
      for (const p of this.dust) {
        const age = t - p.born;
        if (age < 0 || age >= p.life) continue;
        const u = age / p.life;
        const k = (1 - Math.exp(-p.drag * age)) / p.drag;
        const x = p.x + p.vx * k + Math.sin(age * 2.3 + p.tw) * 5 * u;
        const y = p.y + p.vy * k + p.ay * age * age * 0.3;
        const fade = Math.pow(1 - u, 1.3) * smoothstep(0, 0.07, age);
        const tw = 0.76 + 0.24 * Math.sin(age * 7.5 + p.tw);
        const alpha = p.alpha * fade * tw;
        if (alpha < 0.006) continue;
        const sz = p.size * (0.68 + 0.62 * Math.min(1, age * 1.6));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(p.sprite, x - sz * 1.35, y - sz * 1.35, sz * 2.7, sz * 2.7);
        ctx.restore();
      }

      // ---- tier 3 cross-screen wind streaks ----
      for (const st of this.streaks) {
        const age = t - st.born;
        if (age < 0 || age > st.life) continue;
        const u = age / st.life;
        const x = st.x + st.vx * age;
        const y = st.y + st.vy * age;
        const alpha = st.alpha * Math.sin(Math.PI * Math.min(1, u)) * (1 - u * 0.35);
        if (alpha < 0.008) continue;
        const dx = x - st.x, dy = y - st.y;
        const len = Math.hypot(dx, dy) || 1;
        const ex = x - (dx / len) * st.len;
        const ey = y - (dy / len) * st.len;
        const grad = ctx.createLinearGradient(ex, ey, x, y);
        const c = st.warm ? '255,236,206' : '215,242,255';
        grad.addColorStop(0, `rgba(${c},0)`);
        grad.addColorStop(1, `rgba(${c},${alpha})`);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = grad;
        ctx.lineWidth = st.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }

      // ---- central flash glow at burst ----
      if (this.drop) {
        const age = t - this.drop.born;
        if (age >= 0 && age < 1.2) {
          const u = age / 1.2;
          const size = this.drop.width * (0.9 + 0.6 * easeOutCubic(u));
          const alpha = Math.pow(1 - u, 2.2) * (0.34 + this.drop.power * 0.28);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha;
          ctx.drawImage(this.drop.tier === 3 ? s.softGold : s.softWarm, this.drop.cx - size / 2, this.drop.baseY - size * 0.6, size, size * 1.1);
          ctx.restore();
        }
      }
    }
  }

  window.SnowUtil = {
    clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, easeOutQuint, TAU, mulberry32
  };
  window.SnowFX = { EffectsStage, createSprites };
})();
