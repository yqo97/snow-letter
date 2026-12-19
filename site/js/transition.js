/* 雪夜来信 · 中奖 / 第 4 次保底前的过渡
   夜空白场 → 雪由少到密 → 雪光汇聚、短暂雪停 → 绽放 → 淡入表白页
   音乐 bloom 秒由 manifest 提供，canvas 的绽放与它对齐。
*/
(function () {
  'use strict';

  const U = window.SnowUtil;
  const { clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, easeOutQuint, TAU, mulberry32 } = U;

  class TransitionFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sprites = window.SnowFX.createSprites();
      this.active = false;
      this.flakes = [];
      this.glints = [];
      this.stars = [];
      this.arcs = [];
      this.bloom = 3.3;
      this.hush = 2.95;
      this.reason = 'random';
      this.reduced = false;
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = 1;
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
    }

    resize() {
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.vw * this.dpr);
      this.canvas.height = Math.round(this.vh * this.dpr);
    }

    init({ reason, bloom, hush, reduced }) {
      this.reason = reason || 'random';
      this.reduced = !!reduced;
      this.bloom = Math.max(2.2, bloom || 3.3);
      this.hush = hush != null ? clamp(hush, 1.8, this.bloom - 0.12) : Math.max(1.6, this.bloom - 0.36);
      this.active = true;
      this.resize();
      const R = mulberry32(0x7a0f + (this.reason === 'guaranteed' ? 91 : 13));
      const strong = this.reason === 'guaranteed';
      const baseUnit = Math.min(this.vw * 0.66, this.vh * 0.92);
      const cx = this.vw * 0.5;
      const cy = this.vh * (this.vh < 600 && this.vw > this.vh ? 0.46 : 0.47);
      this.cx = cx; this.cy = cy; this.unit = baseUnit;

      this.stars = [];
      const starN = Math.round(clamp((this.vw * this.vh) / 9000, 36, 110));
      for (let i = 0; i < starN; i++) {
        this.stars.push({
          x: R() * this.vw, y: R() * this.vh * 0.72,
          r: 0.45 + R() * 1.5, a: 0.16 + R() * 0.52,
          tw: R() * TAU, sp: 0.5 + R() * 1.4
        });
      }

      this.arcs = [];
      for (let i = 0; i < 22; i++) {
        this.arcs.push({
          r: baseUnit * (0.17 + R() * 0.34),
          sq: 0.65 + R() * 0.55,
          a0: R() * TAU,
          len: 0.16 + R() * 0.46,
          sp: (R() < 0.5 ? -1 : 1) * (0.22 + R() * 0.52),
          off: R() * TAU,
          w: 0.6 + R() * 0.9
        });
      }

      this.flakes = [];
      const count = Math.round(clamp((this.vw * this.vh) / 2400, 100, 240) * (strong ? 1.32 : 1) * (this.reduced ? 0.55 : 1));
      for (let i = 0; i < count; i++) {
        const act = Math.pow(R(), 0.92) * 0.56;
        const layer = R() < 0.66 ? 0 : 1;
        const a0 = R() * TAU;
        const orbit = baseUnit * (0.14 + Math.pow(R(), 0.62) * 0.44) * (layer ? 1.08 : 0.72);
        this.flakes.push({
          act,
          layer, a0, orbit,
          x0: R() * this.vw,
          y0: -20 - R() * this.vh * 0.42,
          spin: (0.32 + R() * 0.75) * (R() < 0.2 ? -1 : 1),
          swirl: 0.25 + R() * 0.55,
          size: layer ? 6 + R() * 9 : 1.4 + R() * 2.7,
          alpha: layer ? 0.45 + R() * 0.42 : 0.35 + R() * 0.45,
          rot: R() * TAU,
          vr: (R() - 0.5) * 0.9,
          sprite: layer ? this.sprites.crisp[(R() * 4) | 0] : (R() < 0.24 ? this.sprites.farStars[(R() * 4) | 0] : this.sprites.soft),
          reach: 0.74 + R() * 0.42,
          warm: R() < 0.08,
          phase: R() * TAU
        });
      }

      this.glints = [];
      const glintN = Math.round((strong ? 120 : 76) * (this.reduced ? 0.6 : 1));
      for (let i = 0; i < glintN; i++) {
        const a = R() * TAU;
        this.glints.push({
          a,
          r0: baseUnit * (0.08 + R() * 0.16),
          speed: baseUnit * (0.38 + R() * 1.05),
          size: 2.4 + R() * 5.6,
          life: 0.85 + R() * 1.25,
          delay: R() * 0.18,
          tw: R() * TAU,
          warm: R() < 0.2,
          star: R() < 0.45,
          sprite: R() < 0.45 ? this.sprites.crisp[(R() * 4) | 0] : this.sprites.soft
        });
      }
    }

    stop() {
      this.active = false;
      this.clear();
    }

    clear() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    draw(t) {
      if (!this.active) return;
      const ctx = this.ctx;
      const vw = this.vw, vh = this.vh;
      const bloom = this.bloom, hush = this.hush;
      const strong = this.reason === 'guaranteed';
      const R = this.reduced ? 0.55 : 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const after = t - bloom;
      const k = clamp(t / bloom, 0, 1);
      const hushK = smoothstep(hush, bloom, t);
      const preFade = 1 - smoothstep(0, 0.45, t);
      const cx = this.cx, cy = this.cy, unit = this.unit;

      // ---- night sky backdrop ----
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(vw, vh) * 0.85);
      bg.addColorStop(0, strong ? '#143758' : '#102d4b');
      bg.addColorStop(0.3, strong ? '#0b223e' : '#091c34');
      bg.addColorStop(0.64, '#040d1c');
      bg.addColorStop(1, '#01040a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, vw, vh);

      // star field: begins very dim, wakes as snow gathers
      for (const s of this.stars) {
        const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.tw);
        const alpha = s.a * tw * (0.35 + 0.65 * smoothstep(0, bloom * 0.8, t));
        ctx.fillStyle = `rgba(226, 244, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }

      // faint distant horizon glow
      const horizon = ctx.createRadialGradient(cx, vh * 0.79, 0, cx, vh * 0.79, vw * 0.7);
      horizon.addColorStop(0, `rgba(104, 180, 226, ${(0.13 + 0.13 * k).toFixed(3)})`);
      horizon.addColorStop(0.5, `rgba(71, 141, 191, ${(0.05 + 0.07 * k).toFixed(3)})`);
      horizon.addColorStop(1, 'rgba(30, 80, 130, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, vw, vh);
      ctx.restore();

      // ---- gathering light: halo arcs ----
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const a of this.arcs) {
        const show = smoothstep(0.12, 0.72, k) * (1 - smoothstep(bloom - 0.06, bloom + 0.22, t) * 0.9);
        if (show < 0.01) continue;
        const rot = a.off + a.sp * t * (1 - 0.6 * hushK);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, a.sq);
        ctx.strokeStyle = `rgba(${strong ? '238,225,208' : '198,234,255'}, ${(0.11 + 0.22 * hushK) * show})`;
        ctx.lineWidth = a.w;
        ctx.beginPath();
        ctx.arc(0, 0, a.r * lerp(1.18, 0.88, easeInOutCubic(k)), rot, rot + a.len);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // ---- flake field: gather → hush → burst ----
      for (const f of this.flakes) {
        const kk = clamp((k - f.act) / Math.max(0.12, 0.9 - f.act), 0, 1);
        if (t < bloom) {
          if (kk <= 0) continue;
          const gather = easeInOutCubic(clamp(kk * 1.08, 0, 1));
          // integrated angular progression; slows into the hush
          const ang = f.a0 + f.spin * t * (1 - 0.62 * hushK) + f.swirl * gather;
          const spiral = lerp(1.34, 1.0, gather);
          const rr = f.orbit * spiral * (1 - 0.22 * hushK * (0.7 + 0.3 * Math.sin(f.phase)));
          const ox = cx + Math.cos(ang) * rr;
          const oy = cy + Math.sin(ang) * rr * 0.72;
          const e = gather;
          const x = lerp(f.x0, ox, e);
          const y = lerp(f.y0, oy, e) - Math.sin(e * Math.PI) * 16;
          let alpha = f.alpha * smoothstep(0, 0.2, kk) * (0.8 + 0.2 * Math.sin(t * 2 + f.phase));
          // near-hush: slightly brighter, held in the light
          alpha *= 1 + hushK * 0.42;
          if (alpha < 0.008) continue;
          this._drawFlake(ctx, f, x, y, f.size * (1 + hushK * 0.16), f.rot + f.vr * t, alpha, f.warm);
        } else {
          // burst outward from the halo; then keep drifting down
          const u = clamp((after - f.phase * 0.06) / (1.25 + f.phase * 0.25), 0, 1.25);
          if (u >= 1.25) continue;
          const aB = f.a0 + f.spin * bloom * 0.38 + f.swirl;
          const rB = f.orbit * 0.78;
          const angleDrift = aB + (f.spin * 0.2 + 0.2) * after;
          const rOut = rB + f.reach * unit * 0.74 * easeOutQuint(clamp(u, 0, 1));
          const x = cx + Math.cos(angleDrift) * rOut;
          const y = cy + Math.sin(angleDrift) * rOut * 0.72 + 26 * after * after * 0.3 + after * 12;
          const fade = 1 - smoothstep(0.72, 1.2, u);
          const alpha = f.alpha * fade * (1 + 0.35 * (1 - clamp(u, 0, 1)));
          if (alpha < 0.008) continue;
          this._drawFlake(ctx, f, x, y, f.size * (1.15 + 0.55 * easeOutCubic(clamp(u, 0, 1))), f.rot + f.vr * after + after * 0.4, alpha, f.warm);
        }
      }

      // ---- central light orb / bloom ----
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (t < bloom) {
        const e = easeInOutCubic(k);
        const rad = unit * lerp(0.075, 0.24, e) * (1 - 0.16 * hushK);
        const glow = (0.28 + 0.72 * Math.pow(k, 1.8) + 0.3 * hushK) * (strong ? 1.22 : 1);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 2.6);
        const warmMix = strong ? 0.5 : 0.26;
        g.addColorStop(0, `rgba(255, 252, 243, ${clamp(0.82 * glow, 0, 1)})`);
        g.addColorStop(0.16, `rgba(231, 247, 255, ${clamp(0.62 * glow, 0, 1)})`);
        g.addColorStop(0.42, `rgba(${strong ? '246,225,196' : '155,214,247'}, ${clamp(warmMix * glow, 0, 1)})`);
        g.addColorStop(1, 'rgba(110, 170, 214, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rad * 2.6, rad * 1.75, 0, 0, TAU);
        ctx.fill();
        // bright inner filament
        ctx.globalAlpha = clamp(0.2 + 0.78 * Math.pow(k, 2.4) + 0.2 * hushK, 0, 1);
        ctx.drawImage(this.sprites.soft, cx - rad * 0.95, cy - rad * 0.95, rad * 1.9, rad * 1.9);
        ctx.globalAlpha = 1;
        // hush: tiny vertical sparkle star that swells
        if (hushK > 0.02) {
          const len = unit * (0.11 + 0.26 * hushK);
          const a = hushK * 0.68;
          ctx.strokeStyle = `rgba(242, 252, 255, ${a})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cx - len, cy); ctx.lineTo(cx + len, cy);
          ctx.moveTo(cx, cy - len * 0.66); ctx.lineTo(cx, cy + len * 0.66);
          ctx.stroke();
        }
      } else {
        // flash & expanding rings behind the burst
        const u = clamp(after / 1.35, 0, 1);
        const flash = Math.pow(1 - u, 2.3);
        const rad = Math.min(vw, vh) * (0.42 + 0.9 * easeOutCubic(u));
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, `rgba(255, 252, 243, ${clamp(0.82 * flash, 0, 1)})`);
        g.addColorStop(0.18, `rgba(230, 246, 255, ${clamp(0.58 * flash, 0, 1)})`);
        g.addColorStop(0.5, `rgba(${strong ? '245,223,192' : '147,204,238'}, ${clamp((strong ? 0.32 : 0.21) * flash, 0, 1)})`);
        g.addColorStop(1, 'rgba(90, 148, 192, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, vw, vh);

        for (let r = 0; r < 3; r++) {
          const ru = clamp((after - r * 0.1) / (1.12 + r * 0.16), 0, 1);
          if (ru <= 0 || ru >= 1) continue;
          const rr = unit * (0.13 + 1.32 * easeOutCubic(ru)) * (1 + r * 0.18);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, 0.74);
          ctx.strokeStyle = `rgba(${strong ? '255,237,211' : '214,242,255'}, ${(1 - ru) * (1 - ru) * 0.62})`;
          ctx.lineWidth = 1.5 - r * 0.3;
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
        // warm cross flare
        const fl = Math.max(0, 1 - after / 0.85);
        if (fl > 0.01) {
          const len = unit * (0.36 + 0.56 * easeOutCubic(clamp(after / 0.8, 0, 1)));
          const grad = ctx.createLinearGradient(cx - len, 0, cx + len, 0);
          grad.addColorStop(0, 'rgba(232,243,255,0)');
          grad.addColorStop(0.5, `rgba(255, 249, 237, ${0.6 * fl})`);
          grad.addColorStop(1, 'rgba(232,243,255,0)');
          ctx.strokeStyle = grad; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(cx - len, cy); ctx.lineTo(cx + len, cy); ctx.stroke();
          const grad2 = ctx.createLinearGradient(0, cy - len * 0.64, 0, cy + len * 0.64);
          grad2.addColorStop(0, 'rgba(232,243,255,0)');
          grad2.addColorStop(0.5, `rgba(255, 249, 237, ${0.48 * fl})`);
          grad2.addColorStop(1, 'rgba(232,243,255,0)');
          ctx.strokeStyle = grad2;
          ctx.beginPath(); ctx.moveTo(cx, cy - len * 0.64); ctx.lineTo(cx, cy + len * 0.64); ctx.stroke();
        }
      }
      ctx.restore();

      // ---- post-bloom glitter that flies outward ----
      if (after >= 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const g of this.glints) {
          const age = after - g.delay;
          if (age < 0 || age >= g.life) continue;
          const u = age / g.life;
          const r = g.r0 + g.speed * easeOutQuint(u);
          const a = g.a + Math.sin(g.tw) * 0.16 + age * 0.1;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r * 0.72 - 10 * u;
          const alpha = smoothstep(0, 0.06, u) * Math.pow(1 - u, 1.55) * (0.55 + 0.45 * Math.sin(age * 10 + g.tw) * 0.5 + 0.225);
          if (alpha < 0.01) continue;
          const sz = g.size * (0.65 + 0.7 * Math.sin(Math.min(1, u * 2) * Math.PI * 0.5));
          ctx.globalAlpha = clamp(alpha, 0, 1);
          if (g.sprite === this.sprites.soft) {
            ctx.drawImage(g.sprite, x - sz * 2, y - sz * 2, sz * 4, sz * 4);
          } else {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(age * 0.6 + g.tw);
            ctx.drawImage(g.sprite, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
          }
          if (g.star) {
            ctx.globalAlpha = clamp(alpha * 0.45, 0, 1);
            ctx.strokeStyle = g.warm ? 'rgba(255,237,211,.9)' : 'rgba(220,243,255,.9)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(x - sz * 2.2, y); ctx.lineTo(x + sz * 2.2, y);
            ctx.moveTo(x, y - sz * 2.2); ctx.lineTo(x, y + sz * 2.2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // opening / closing soft fade from the scene edges
      if (preFade > 0.01) {
        ctx.fillStyle = `rgba(1,4,10,${0.8 * preFade})`;
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    _drawFlake(ctx, f, x, y, size, rot, alpha, warm) {
      const s = f.sprite;
      if (s === this.sprites.soft) {
        const sz = size * 5.8;
        ctx.globalAlpha = alpha * 0.86;
        ctx.drawImage(s, x - sz / 2, y - sz / 2, sz, sz);
        return;
      }
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(rot);
      if (s === this.sprites.crisp[0] || s === this.sprites.crisp[1] || s === this.sprites.crisp[2] || s === this.sprites.crisp[3]) {
        ctx.shadowColor = warm ? 'rgba(255,236,206,.65)' : 'rgba(186,229,255,.55)';
        ctx.shadowBlur = size * 0.35;
      }
      ctx.drawImage(s, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  window.SnowTransition = { TransitionFX };
})();
