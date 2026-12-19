/* 雪夜来信 · 无规则字母 → 目标词 → 碎为光点
   - 不使用任何中文拒绝文案；失败页只出现 NOT YET / CLOSER / ALMOST
   - 状态全部由时间 t 闭式计算，保证与音乐重拍严格对齐、可重放
*/
(function () {
  'use strict';

  const U = window.SnowUtil;
  const { clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, TAU, mulberry32 } = U;

  const RANDOM_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const FONT = '"Cormorant Garamond", "Times New Roman", Georgia, serif';

  class LetterFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.active = false;
      this.tier = 1;
      this.reduced = false;
      this.targets = [];
      this.randoms = [];
      this.motes = [];
      this.fs = 64;
      this.cy = 300;
      this.layoutKey = '';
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

    init(tier, reduced) {
      this.tier = tier;
      this.reduced = !!reduced;
      this.active = true;
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this.resize();
      const word = window.SNOW.TIERS[tier].word;
      const T = window.SNOW.TIMELINE;
      const A = T.assembleStart;
      const D = T.dissolveStart;
      const R = mulberry32(0xd1ce0000 + tier * 733 + 91);
      const compact = this.vh < 600 && this.vw > this.vh;

      const fs = Math.round(clamp(Math.min(this.vw * 0.134, this.vh * 0.132), 43, 116));
      const cy = Math.round(this.vh * (compact ? 0.345 : 0.36));
      this.fs = fs;
      this.cy = cy;

      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `600 ${fs}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      const tracking = fs * 0.12;
      const spaceW = fs * 0.27;
      const chars = word.split('');
      const widths = chars.map((c) => (c === ' ' ? spaceW : ctx.measureText(c).width));
      const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
      let cursor = this.vw / 2 - totalW / 2;
      const targetPositions = [];
      let ti = 0;
      chars.forEach((ch, i) => {
        const cw = widths[i];
        if (ch !== ' ') {
          targetPositions.push({
            ch,
            x: cursor + cw / 2,
            y: cy,
            index: ti
          });
          ti++;
        }
        cursor += cw + tracking;
      });

      this.targets = [];
      this.randoms = [];
      this.motes = [];

      // ---- target letters: drift among random letters, then gather ----
      targetPositions.forEach((tp, i) => {
        const spawn = 1.45 + R() * 0.72;
        const x0 = tp.x + (R() - 0.5) * fs * 2.1;
        const vy = 125 + R() * 72 + (fs > 80 ? 26 : 0);
        const vx = (tp.x - x0) / 1.35 + (R() - 0.5) * 46;
        const y0 = -fs * (0.8 + R() * 0.32);
        const rot0 = (R() - 0.5) * 0.5;
        const vr = (R() - 0.5) * 0.5;
        const s0 = 0.72 + R() * 0.19;
        const phase = R() * TAU;
        const drag = 1.38;
        const eAtA = A - spawn;
        const disp = (e) => e - (1 - Math.exp(-drag * Math.max(0, e))) / drag;
        const dA = disp(eAtA);
        const ay = y0 + vy * dA + 6 * eAtA;
        const ax = x0 + vx * dA + Math.sin(eAtA * 1.9 + phase) * 15;
        const arot = rot0 + vr * eAtA;
        const delay = i * 0.038 + R() * 0.035;
        this.targets.push({
          ch: tp.ch, tx: tp.x, ty: tp.y, index: i,
          spawn, x0, y0, vx, vy, rot0, vr, s0, phase, drag,
          ax, ay, arot, delay,
          arriveDur: 1.03,
          dissolveDelay: i * 0.024 + R() * 0.03
        });
      });

      // ---- noise: random mixed-case letters falling / drifting ----
      const randCount = this.reduced ? 32 : 64;
      for (let i = 0; i < randCount; i++) {
        const spawn = -1.75 + R() * 5.45;
        const x0 = R() * (this.vw + 100) - 50;
        const y0 = -fs * (0.62 + R() * 0.75);
        const vy = 95 + R() * 92 + fs * 0.15;
        const vx = (R() - 0.5) * (70 + fs * 0.55);
        const life = 2.65 + R() * 2.2;
        this.randoms.push({
          ch: RANDOM_CHARS[(R() * RANDOM_CHARS.length) | 0],
          spawn, x0, y0, vy, vx, life,
          rot0: (R() - 0.5) * 1.25,
          vr: (R() - 0.5) * 1.05,
          scale: 0.52 + R() * 0.5,
          alpha: 0.28 + R() * 0.46,
          italic: R() < 0.28,
          weight: R() < 0.3 ? 500 : 600,
          phase: R() * TAU,
          drag: 0.85 + R() * 0.7,
          drift: 10 + R() * 20
        });
      }

      // ---- light motes when letters turn into snow ----
      const per = this.reduced ? 7 : 16;
      this.targets.forEach((tg) => {
        for (let k = 0; k < per; k++) {
          const angle = R() * TAU;
          const dx = (R() - 0.5) * fs * 0.92;
          const dy = (R() - 0.5) * fs * 0.84;
          const up = R();
          this.motes.push({
            x: tg.tx + dx,
            y: tg.ty + dy - fs * 0.14,
            vx: Math.cos(angle) * (12 + R() * 36) + (R() - 0.5) * 18,
            vy: -14 - up * (44 + R() * 50) + Math.sin(angle) * 10,
            ay: -(3 + R() * 8),
            born: D + tg.dissolveDelay + R() * 0.22,
            life: 1.1 + R() * 1.2,
            size: 1.2 + R() * 2.8,
            tw: R() * TAU,
            star: R() < 0.25,
            warm: R() < 0.15
          });
        }
      });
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
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      const T = window.SNOW.TIMELINE;
      const A = T.assembleStart;
      const AE = T.assembleEnd;
      const D = T.dissolveStart;
      const fs = this.fs;

      // Random letters — normal blend, drifting, then thinning quickly as the word forms.
      const vanish = 1 - smoothstep(A - 0.04, A + 0.5, t);
      if (vanish > 0.005 && t < A + 0.6) {
        for (const r of this.randoms) {
          const e = t - r.spawn;
          if (e < 0 || e > r.life) continue;
          const d = e - (1 - Math.exp(-r.drag * e)) / r.drag;
          const x = r.x0 + r.vx * d + Math.sin(e * 1.6 + r.phase) * r.drift;
          const y = r.y0 + r.vy * d + 7 * e;
          if (y > this.vh + fs || x < -fs * 2 || x > this.vw + fs * 2) continue;
          const aIn = smoothstep(0, 0.35, e);
          const aOut = 1 - smoothstep(r.life - 0.55, r.life, e);
          const alpha = r.alpha * aIn * aOut * vanish * (0.86 + 0.14 * Math.sin(e * 2.2 + r.phase));
          if (alpha < 0.01) continue;
          const sz = fs * r.scale;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(r.rot0 + r.vr * e);
          ctx.font = `${r.italic ? 'italic ' : ''}${r.weight} ${sz}px ${FONT}`;
          ctx.fillStyle = `rgba(214, 237, 255, ${alpha.toFixed(3)})`;
          ctx.shadowColor = 'rgba(136, 198, 235, .34)';
          ctx.shadowBlur = 8;
          ctx.fillText(r.ch, 0, 0);
          ctx.restore();
        }
      }

      // A soft breathing halo behind the assembled word.
      if (t >= A && t < D + 1.2) {
        const appear = smoothstep(A + 0.2, AE + 0.35, t);
        const fadeOut = 1 - smoothstep(D, D + 1.1, t);
        const pulse = 0.85 + 0.15 * Math.sin(t * 1.5);
        const rx = Math.min(this.vw * 0.46, fs * 5.0);
        const ry = fs * 1.2;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createRadialGradient(this.vw / 2, this.cy - fs * 0.25, 0, this.vw / 2, this.cy - fs * 0.25, rx);
        g.addColorStop(0, `rgba(130, 199, 238, ${0.085 * appear * fadeOut * pulse})`);
        g.addColorStop(0.45, `rgba(99, 167, 210, ${0.04 * appear * fadeOut * pulse})`);
        g.addColorStop(1, 'rgba(85, 145, 190, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(this.vw / 2, this.cy - fs * 0.25, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // Target letters.
      const assembleU = clamp((t - A) / (AE - A), 0, 1);
      const outEase = easeInOutCubic(assembleU);
      const dissolveUAll = clamp((t - D) / 1.26, 0, 1);
      if (t >= 0.8 && dissolveUAll < 1) {
        for (const tg of this.targets) {
          if (t < tg.spawn) continue;
          let x, y, rot, size, alpha;
          const pre = t < A;
          if (pre) {
            const e = t - tg.spawn;
            const d = e - (1 - Math.exp(-tg.drag * e)) / tg.drag;
            x = tg.x0 + tg.vx * d + Math.sin(e * 1.9 + tg.phase) * 15;
            y = tg.y0 + tg.vy * d + 6 * e;
            rot = tg.rot0 + tg.vr * e;
            const growIn = smoothstep(0, 0.32, e);
            size = fs * lerp(tg.s0 * 0.9, tg.s0 + 0.1, clamp(e / (A - tg.spawn), 0, 1));
            alpha = growIn * (0.78 + 0.22 * clamp(e / 1.2, 0, 1));
            // small overlap fade when entering assembly
            alpha *= 1 - smoothstep(A - 0.1, A + 0.04, t) * 0.55;
          } else {
            // gather into the exact word
            const local = easeInOutCubic(clamp((t - A - tg.delay * 0.3) / tg.arriveDur, 0, 1));
            const arc = Math.sin(local * Math.PI);
            x = lerp(tg.ax, tg.tx, local) + Math.sin(tg.index * 2.1) * fs * 0.035 * arc;
            y = lerp(tg.ay, tg.ty, local) - arc * fs * (0.1 + (tg.index % 3) * 0.035);
            rot = lerp(tg.arot, 0, easeOutCubic(local));
            size = lerp(fs * tg.s0, fs, easeOutCubic(local));
            alpha = 0.45 + 0.55 * smoothstep(0, 0.36, local);
            // gentle hold float / breathing
            if (assembleU >= 1) {
              y += Math.sin(t * 1.35 + tg.index * 0.9) * fs * 0.008;
              size = fs * (1 + 0.006 * Math.sin(t * 1.7));
              alpha = 1;
            }
            // dissolve into light
            if (t > D) {
              const du = clamp((t - D - tg.dissolveDelay) / 1.08, 0, 1);
              const e = easeInOutCubic(du);
              y -= fs * 0.24 * e;
              size *= 1 + 0.085 * e;
              rot += (tg.index % 2 === 0 ? 1 : -1) * 0.035 * e;
              x += Math.sin(tg.index * 1.8) * fs * 0.035 * e;
              alpha *= 1 - easeInOutCubic(clamp(du * 1.06, 0, 1));
            }
          }
          if (alpha <= 0.004) continue;

          const settled = t >= AE + 0.35;
          const glowAmount = settled && t >= A ? 1 : 0.55;

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.font = `600 ${size}px ${FONT}`;
          // soft outer bloom
          ctx.shadowColor = `rgba(142, 209, 247, ${(0.56 * glowAmount).toFixed(3)})`;
          ctx.shadowBlur = size * 0.34;
          const grad = ctx.createLinearGradient(0, -size * 0.8, 0, size * 0.18);
          grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.38, `rgba(232, 246, 255, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.72, `rgba(188, 225, 247, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(147, 198, 231, ${alpha.toFixed(3)})`);
          ctx.fillStyle = grad;
          ctx.fillText(tg.ch, 0, 0);
          // tiny travelling frost highlight when the word is settled
          if (settled && t < D) {
            const shimmer = 0.5 + 0.5 * Math.sin(t * 1.9 - tg.index * 0.6);
            ctx.shadowBlur = 0;
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.15 + 0.2 * shimmer) * alpha * (1 - dissolveUAll)})`;
            ctx.fillText(tg.ch, 0, 0);
          }
          ctx.restore();
        }
      }

      // Motes / stardust from dissolving glyphs + a quick expanding breath.
      if (t >= D && t < D + 2.9) {
        const bu = clamp((t - D) / 0.85, 0, 1);
        if (bu < 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const rr = fs * (1.8 + 1.8 * easeOutCubic(bu));
          const g = ctx.createRadialGradient(this.vw / 2, this.cy - fs * 0.24, fs * 0.2, this.vw / 2, this.cy - fs * 0.24, rr);
          g.addColorStop(0, `rgba(190, 230, 255, ${0.22 * (1 - bu)})`);
          g.addColorStop(0.5, `rgba(140, 204, 242, ${0.1 * (1 - bu)})`);
          g.addColorStop(1, 'rgba(110, 170, 210, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(this.vw / 2, this.cy - fs * 0.24, rr, rr * 0.52, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        for (const m of this.motes) {
          const age = t - m.born;
          if (age < 0 || age >= m.life) continue;
          const u = age / m.life;
          const k = (1 - Math.exp(-1.1 * age)) / 1.1;
          const x = m.x + m.vx * k + Math.sin(age * 2.2 + m.tw) * 5 * u;
          const y = m.y + m.vy * k + m.ay * age * age * 0.34;
          const fade = smoothstep(0, 0.1, age) * Math.pow(1 - u, 1.5);
          const tw = 0.68 + 0.32 * Math.sin(age * 9 + m.tw);
          const a = fade * tw;
          if (a < 0.01) continue;
          const col = m.warm ? '255,238,210' : '208,239,255';
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = a;
          const sz = m.size * (0.75 + 0.6 * Math.min(1, age * 1.6));
          const g = ctx.createRadialGradient(x, y, 0, x, y, sz * 3.2);
          g.addColorStop(0, `rgba(255,255,255,${0.92})`);
          g.addColorStop(0.28, `rgba(${col},.6)`);
          g.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - sz * 3.2, y - sz * 3.2, sz * 6.4, sz * 6.4);
          if (m.star) {
            ctx.strokeStyle = `rgba(${col},.75)`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(x - sz * 3.6, y); ctx.lineTo(x + sz * 3.6, y);
            ctx.moveTo(x, y - sz * 3.6); ctx.lineTo(x, y + sz * 3.6);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
  }

  window.SnowLetters = { LetterFX };
})();
