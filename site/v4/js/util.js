/* 雪夜来信 v4 · 轻量数学与 Canvas 工具 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1e-9), 0, 1);
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a || 1e-9), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5);
  const easeInOutQuint = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
  };
  const easeOutBack = (t) => {
    t = clamp(t, 0, 1);
    const c1 = 1.20158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const mix = (a, b, t) => a * (1 - t) + b * t;
  const fract = (x) => x - Math.floor(x);
  const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function loadImage(src, timeoutMs) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      let done = false;
      const timer = timeoutMs ? setTimeout(() => { if (!done) { done = true; reject(new Error('image timeout: ' + src)); } }, timeoutMs) : null;
      img.onload = () => {
        if (done) return; done = true;
        if (timer) clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        if (done) return; done = true;
        if (timer) clearTimeout(timer);
        reject(new Error('image failed: ' + src));
      };
      img.src = src;
    });
  }

  // 在离屏画布上缓存径向渐变（糖霜光、雾、水光等），避免每帧新建大量 gradient。
  function radialSprite(size, stops, inner) {
    const c = makeCanvas(size, size);
    const x = c.getContext('2d');
    const r = size / 2;
    const g = x.createRadialGradient(r, r, inner != null ? inner : 0, r, r, r);
    for (const s of stops) g.addColorStop(s[0], s[1]);
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  }

  function pickDeviceDpr(cap) {
    const raw = window.devicePixelRatio || 1;
    return Math.min(raw, cap || 2);
  }

  window.SnowUtil = {
    TAU, clamp, lerp, invLerp, smoothstep, easeOutCubic, easeInCubic, easeInOutCubic,
    easeOutQuint, easeInOutQuint, easeOutBack, mix, fract, hash, mulberry32,
    makeCanvas, loadImage, radialSprite, pickDeviceDpr
  };
})();
