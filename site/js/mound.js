/* 雪夜来信 · 雪堆渲染
   优先用 WebGL 对高美术雪堆贴图做「从内部碎裂 → 发光边缘 → 升华」的溶解；
   不支持 WebGL 或图片缺失时退回 2D 贴图 + 程序化占位雪堆，流程不中断。
*/
(function () {
  'use strict';

  const U = window.SnowUtil;
  const { clamp, lerp, easeOutCubic, easeInOutCubic, mulberry32 } = U;

  const VERT = `
    attribute vec2 aPos;
    uniform vec2 uViewport;
    uniform vec4 uRect;
    varying vec2 vUv;
    void main() {
      vec2 px = mix(uRect.xy, uRect.zw, aPos);
      vec2 clip = vec2(px.x / uViewport.x * 2.0 - 1.0, 1.0 - px.y / uViewport.y * 2.0);
      gl_Position = vec4(clip, 0.0, 1.0);
      vUv = aPos;
    }
  `;

  const FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform float uProgress;
    uniform float uCharge;
    uniform float uTime;
    uniform float uAlpha;
    uniform float uAspect;
    uniform float uPulse;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.03 + vec2(11.7, 7.3);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec4 tex = texture2D(uTex, vUv);
      float alpha = tex.a;
      if (alpha < 0.008) discard;

      // p.y points up: 0 is bottom of the pile.
      vec2 p = vec2(vUv.x, 1.0 - vUv.y);
      float asp = max(0.35, uAspect);

      float coreDist = length((p - vec2(0.5, 0.36)) * vec2(asp, 1.0));
      float core = 1.0 - smoothstep(0.08, 0.62, coreDist);
      float breath = 0.5 + 0.5 * sin(uTime * 7.0 + p.y * 8.0 + p.x * 3.0);
      float shimmer = 0.5 + 0.5 * sin(uTime * 4.6 + p.y * 17.0 + p.x * 11.0);

      // Centre-out crystal erosion. The noise breaks the front into facets.
      float distN = length((p - vec2(0.5, 0.42)) * vec2(asp * 0.86, 1.0));
      float n1 = fbm(p * vec2(4.4 * asp, 4.4) + vec2(3.7, 1.1));
      float n2 = fbm(p * vec2(12.5 * asp, 12.5) - vec2(uTime * 0.12, 0.7));
      float n3 = fbm(p * vec2(26.0 * asp, 26.0) + vec2(8.0, uTime * 0.2));
      // Noise dominates so the pile crumbles into many small facets of varied
      // brightness rather than leaving one flat bright core; the radial term
      // only biases the erosion so the inside breaks open first.
      float field = 0.60 * n1 + 0.24 * n2 + 0.12 * n3 + 0.17 * (1.0 - smoothstep(0.10, 0.78, distN));
      // Bottom snow survives a little longer, edges peel afterwards.
      field += (p.y - 0.52) * 0.09;

      float threshold = mix(-0.30, 0.98, uProgress);
      float survive = smoothstep(threshold - 0.05, threshold + 0.045, field);
      if (survive < 0.006) discard;

      float rim = field - threshold;
      float rimGlow = smoothstep(0.0, 0.065, rim) * (1.0 - smoothstep(0.065, 0.19, rim));
      float rimTight = smoothstep(0.0, 0.022, rim) * (1.0 - smoothstep(0.022, 0.06, rim));

      // During charge: inner translucency + pulse, stronger toward the heart.
      float glow = uCharge * (0.13 + core * 0.64 + breath * 0.11 + shimmer * core * 0.09);
      vec3 iceGlow = vec3(0.64, 0.86, 1.0);
      vec3 warmGlow = vec3(1.0, 0.91, 0.77);
      vec3 col = tex.rgb * mix(0.82, 1.0, 1.0 - uProgress);
      col += iceGlow * (glow * 0.46) * (0.72 + 0.28 * uPulse);
      col += warmGlow * (core * 0.11 * uCharge * uPulse);
      float rimPower = 0.13 + 0.34 * uCharge + 0.1 * uProgress;
      col += iceGlow * rimGlow * rimPower;
      col += warmGlow * rimTight * (0.06 + 0.2 * uCharge + 0.06 * uProgress);
      col *= 1.0 + uCharge * 0.1 + core * shimmer * 0.045 * uCharge;

      float a = alpha * uAlpha * survive;
      a *= 1.0 - smoothstep(0.8, 1.0, uProgress) * 0.4;
      gl_FragColor = vec4(col, a);
    }
  `;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image load failed: ' + src));
      img.src = src;
    });
  }

  /* A reasonable in-code placeholder so the flow can still be tested if an
     art asset is absent. Real renders in assets/img replace it automatically. */
  function fallbackMound(tier) {
    const R = mulberry32(0x5f0a + tier * 97);
    const W = 1200;
    const H = tier === 1 ? 590 : tier === 2 ? 700 : 820;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const baseY = H - 28;
    const halfW = tier === 1 ? W * 0.3 : tier === 2 ? W * 0.39 : W * 0.455;
    const peak = tier === 1 ? 215 : tier === 2 ? 330 : 470;
    const cx = W / 2;

    const profile = (u) => {
      // asymmetric, wind-swept pillow silhouette
      const x = u - 0.5;
      const asym = x < 0 ? 1.04 : 0.9;
      const hump = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x * 2) * asym, 2.1)), 0.72);
      return baseY - peak * hump;
    };

    // layered soft volumes
    for (let pass = 0; pass < 4; pass++) {
      ctx.save();
      ctx.filter = pass === 0 ? 'blur(10px)' : 'none';
      const count = 170 + tier * 40;
      for (let i = 0; i < count; i++) {
        const u = 0.08 + R() * 0.84;
        const top = profile(u);
        const y = lerp(top, baseY, Math.pow(R(), 0.72));
        const spread = halfW * 0.12 * (0.5 + (1 - (baseY - y) / peak) * 0.6);
        const x = cx + (u - 0.5) * halfW * 2 + (R() - 0.5) * 150 + (R() - 0.5) * spread;
        const r = 27 + R() * (tier === 1 ? 50 : 70);
        const g = ctx.createRadialGradient(x - r * 0.22, y - r * 0.28, r * 0.04, x, y, r);
        const tone = 0.86 + R() * 0.14;
        g.addColorStop(0, `rgba(${240 * tone | 0},${249 * tone | 0},255,${0.17 + R() * 0.22})`);
        g.addColorStop(0.48, `rgba(${160 * tone | 0},${207 * tone | 0},${238 * tone | 0},${0.11 + R() * 0.14})`);
        g.addColorStop(1, 'rgba(108,159,205,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // rim light along crest
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 42; i++) {
      const u = 0.14 + R() * 0.72;
      const x = cx + (u - 0.5) * halfW * 2;
      const y = profile(u) + R() * 36 + 4;
      const r = 20 + R() * 48;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(224,246,255,.26)');
      g.addColorStop(1, 'rgba(190,230,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
    // sparkles & grains
    for (let i = 0; i < 130 + tier * 50; i++) {
      const u = 0.08 + R() * 0.84;
      const top = profile(u);
      const y = top + 6 + Math.pow(R(), 0.75) * (baseY - top - 12);
      const x = cx + (u - 0.5) * halfW * 2 + (R() - 0.5) * 40;
      const r = 0.7 + R() * 2.6;
      ctx.fillStyle = `rgba(245,252,255,${0.35 + R() * 0.62})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (R() < 0.12) {
        ctx.strokeStyle = 'rgba(240,251,255,.65)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - r * 2.8, y); ctx.lineTo(x + r * 2.8, y);
        ctx.moveTo(x, y - r * 2.8); ctx.lineTo(x, y + r * 2.8);
        ctx.stroke();
      }
    }
    return c;
  }

  class MoundRenderer {
    constructor(canvas, anchorEl) {
      this.canvas = canvas;
      this.anchorEl = anchorEl;
      this.gl = null;
      this.ctx2d = null;
      this.mode = 'webgl';
      this.program = null;
      this.uniforms = {};
      this.texture = null;
      this.source = null;
      this.sourceW = 0;
      this.sourceH = 0;
      this.aspect = 2;
      this.tier = 1;
      this.samples = [];
      this.sampleData = [];
      this.fallbackImage = null;
      this.fallbackCanvas2d = null;
      this.ready = false;
      this.state = {
        grow: 0, alpha: 0, charge: 0, melt: 0, pulse: 0,
        shakeX: 0, shakeY: 0, visible: false
      };
      this._dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._initGL();
      this.resize();
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
    }

    _initGL() {
      try {
        const gl = this.canvas.getContext('webgl', {
          alpha: true,
          antialias: true,
          premultipliedAlpha: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance'
        }) || this.canvas.getContext('experimental-webgl');
        if (!gl) throw new Error('no webgl');
        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(sh) || 'shader compile error');
          }
          return sh;
        };
        const vs = compile(gl.VERTEX_SHADER, VERT);
        const fs = compile(gl.FRAGMENT_SHADER, FRAG);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(prog) || 'program link error');
        }
        this.gl = gl;
        this.program = prog;
        gl.useProgram(prog);
        this.buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(prog, 'aPos');
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        this.uniforms = {};
        ['uViewport', 'uRect', 'uTex', 'uProgress', 'uCharge', 'uTime', 'uAlpha', 'uAspect', 'uPulse'].forEach((n) => {
          this.uniforms[n] = gl.getUniformLocation(prog, n);
        });
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        this.texture = gl.createTexture();
      } catch (err) {
        this.gl = null;
        this.mode = '2d';
        this.ctx2d = this.canvas.getContext('2d');
        this.fallbackCanvas2d = null;
      }
    }

    resize() {
      this.vw = window.innerWidth;
      this.vh = window.innerHeight;
      this._dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.vw * this._dpr);
      this.canvas.height = Math.round(this.vh * this._dpr);
      if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    _readAnchorBase() {
      if (this.anchorEl) {
        const r = this.anchorEl.getBoundingClientRect();
        if (r && r.bottom) return r.bottom;
      }
      return this.vh - clamp(this.vh * 0.1, 62, 112);
    }

    async prepare(tier) {
      this.tier = tier || 1;
      if (this.ready && this.tier === tier) return this.info();
      this.ready = false;
      let img = null;
      const sources = [
        `assets/img/mound-${tier}.png`,
        `assets/img/mound-${tier}.webp`
      ];
      for (const src of sources) {
        try {
          img = await loadImage(src);
          break;
        } catch (err) { /* try next */ }
      }
      if (!img) img = fallbackMound(tier);
      this.source = img;
      this.sourceW = img.naturalWidth || img.width;
      this.sourceH = img.naturalHeight || img.height;
      this.aspect = this.sourceW / Math.max(1, this.sourceH);
      this._extractSamples(img, this.sourceW, this.sourceH);
      if (this.gl) {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      } else {
        this.fallbackCanvas2d = makeCanvas(this.vw, this.vh);
      }
      this.ready = true;
      return this.info();
    }

    _extractSamples(img, w, h) {
      try {
        const sw = Math.min(300, w);
        const sh = Math.max(1, Math.round((sw * h) / w));
        const c = makeCanvas(sw, sh);
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, sw, sh);
        const data = x.getImageData(0, 0, sw, sh).data;
        const list = [];
        for (let py = 0; py < sh; py += 2) {
          for (let px = 0; px < sw; px += 2) {
            const i = (py * sw + px) * 4;
            const a = data[i + 3];
            if (a < 60) continue;
            const lum = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255;
            const weight = a * (0.4 + lum * 0.6);
            list.push({
              u: (px + 0.5) / sw,
              v: (py + 0.5) / sh,
              b: lum,
              w: weight
            });
          }
        }
        // Weighted reservoir-ish sampling into a compact set.
        const target = 900;
        this.samples = [];
        if (list.length <= target) {
          this.samples = list;
        } else {
          const total = list.reduce((s, p) => s + p.w, 0);
          for (let k = 0; k < target; k++) {
            let r = Math.random() * total;
            let idx = 0;
            while (idx < list.length - 1 && r > list[idx].w) { r -= list[idx].w; idx++; }
            this.samples.push(list[idx]);
          }
        }
      } catch (err) {
        this.samples = [];
      }
    }

    getSamples() { return this.samples; }

    getWidthForTier(tier) {
      const vw = this.vw;
      if (tier === 1) return clamp(vw * 0.435, 172, 365);
      if (tier === 2) return clamp(vw * 0.66, 258, 555);
      return clamp(vw * 0.875, 312, 770);
    }

    getBaseY() { return this._readAnchorBase(); }

    getDisplayRect() {
      const st = this.state;
      const vw = this.vw, vh = this.vh;
      const baseY = this._readAnchorBase();
      const fullW = this.getWidthForTier(this.tier);
      const growEase = easeOutCubic(clamp(st.grow, 0, 1));
      // A tiny settle bounce after it reaches full size.
      const scale = 0.3 + 0.7 * growEase;
      const w = fullW * scale;
      const h = w / this.aspect;
      const left = (vw - w) / 2 + (st.shakeX || 0);
      const top = baseY - h + (st.shakeY || 0);
      return { x: left, y: top, w, h, baseY, cx: left + w / 2, fullW };
    }

    setState(patch) {
      Object.assign(this.state, patch);
    }

    clear() {
      if (this.gl) {
        const gl = this.gl;
        gl.clear(gl.COLOR_BUFFER_BIT);
      } else if (this.ctx2d) {
        this.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx2d.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    render(t) {
      if (!this.ready) { this.clear(); return; }
      const st = this.state;
      if (!st.visible) { this.clear(); return; }
      const rect = this.getDisplayRect();
      if (rect.w < 2 || rect.h < 2) { this.clear(); return; }

      if (this.gl) {
        const gl = this.gl;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(this.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.uniform1i(this.uniforms.uTex, 0);
        gl.uniform2f(this.uniforms.uViewport, this.vw, this.vh);
        gl.uniform4f(this.uniforms.uRect, rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
        gl.uniform1f(this.uniforms.uProgress, clamp(st.melt, 0, 1));
        gl.uniform1f(this.uniforms.uCharge, clamp(st.charge, 0, 1.6));
        gl.uniform1f(this.uniforms.uTime, t);
        gl.uniform1f(this.uniforms.uAlpha, clamp(st.alpha, 0, 1));
        gl.uniform1f(this.uniforms.uAspect, this.aspect);
        gl.uniform1f(this.uniforms.uPulse, clamp(st.pulse || 0, 0, 1.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        // 2D fallback: simple fade/scale, particle burst carries the drama.
        const ctx = this.ctx2d;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
        ctx.globalAlpha = clamp(st.alpha * (1 - st.melt), 0, 1);
        ctx.drawImage(this.source, rect.x, rect.y, rect.w, rect.h);
        ctx.globalAlpha = 1;
      }
    }

    info() {
      return {
        tier: this.tier,
        aspect: this.aspect,
        width: this.sourceW,
        height: this.sourceH,
        mode: this.mode,
        samples: this.samples.length
      };
    }
  }

  window.SnowMound = { MoundRenderer };
})();
