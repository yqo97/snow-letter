/* 雪夜来信 v4 · 自然环境雪声
   Web Audio 解码无缝循环；首次手势解锁；极轻的冰晶反馈音（仅交互，不是音乐/鼓点）。 */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class AmbientAudio {
    constructor(opts) {
      opts = opts || {};
      this.url = opts.url || 'assets/v4/audio/snow-hush.mp3';
      this.volume = opts.volume != null ? opts.volume : 0.62;
      this.enabled = true;
      this.state = 'idle';       // idle | loading | ready | locked | playing | muted | unavailable
      this.ctx = null;
      this.buffer = null;
      this.source = null;
      this.gain = null;
      this.master = null;
      this.el = null;
      this._listeners = [];
      this._fadeTimer = null;
      this._noise = null;
      this._unlockHooked = false;
      this.debug = { decoded: false, fetches: 0, started: 0, sfx: [] };
    }

    onState(cb) { if (typeof cb === 'function') this._listeners.push(cb); return () => { this._listeners = this._listeners.filter(f => f !== cb); }; }
    _set(state) { this.state = state; for (const cb of this._listeners) { try { cb(this.getState()); } catch (e) {} } }
    getState() { return { state: this.state, enabled: this.enabled, volume: this.volume, duration: this.buffer ? this.buffer.duration : 0, decoded: !!this.buffer, usingFallback: !!this.el }; }

    async init() {
      this._set('loading');
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('WebAudio unavailable');
        this.ctx = new AC();
        this.debug.fetches++;
        const res = await fetch(this.url, { cache: 'no-store' });
        if (!res.ok) throw new Error('ambient audio HTTP ' + res.status);
        const ab = await res.arrayBuffer();
        this.buffer = await new Promise((resolve, reject) => {
          // 回调与 Promise 两种签名都兼容。
          let settled = false;
          const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
          const bad = (e) => { if (!settled) { settled = true; reject(e || new Error('decode failed')); } };
          try {
            const ret = this.ctx.decodeAudioData(ab, ok, bad);
            if (ret && typeof ret.then === 'function') ret.then(ok, bad);
          } catch (e) { bad(e); }
        });
        if (!this.buffer || !this.buffer.length) throw new Error('empty audio buffer');
        this.debug.decoded = true;

        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        this.master = this.ctx.createGain();
        this.master.gain.value = 1;
        this.gain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this._set('ready');
        // 若浏览器允许无手势自动播放，就轻轻开始；否则等首次手势。
        this._attemptAutoplay();
        return this;
      } catch (err) {
        this.error = String(err && err.message || err);
        this._initFallback();
        return this;
      }
    }

    _initFallback() {
      try {
        this.el = new Audio(this.url);
        this.el.loop = true;
        this.el.preload = 'auto';
        this.el.volume = 0.5;
        this.el.addEventListener('error', () => this._set('unavailable'));
        this._set('ready');
        this._attemptAutoplay();
      } catch (e) {
        this._set('unavailable');
      }
    }

    async _attemptAutoplay() {
      if (!this.enabled) { this._set('muted'); return; }
      if (this.ctx) {
        try {
          if (this.ctx.state === 'suspended') {
            // 不 await：某些浏览器会把手势前的 resume 挂起直到用户操作。
            this.ctx.resume().then(() => { if (this.enabled && this.ctx && this.ctx.state === 'running' && !this.source) this._startLoop(); }).catch(() => {});
          }
          await new Promise(r => setTimeout(r, 90));
          if (this.ctx && this.ctx.state === 'running' && this.enabled) {
            this._startLoop();
          } else {
            this._set('locked');
          }
        } catch (e) { this._set('locked'); }
      } else if (this.el) {
        try {
          const p = this.el.play();
          if (p && p.then) {
            const r = await Promise.race([
              p.then(() => 'ok').catch(() => 'blocked'),
              new Promise(res => setTimeout(() => res('timeout'), 240))
            ]);
            if (r === 'ok') this._set('playing'); else this._set('locked');
          } else {
            await new Promise(r => setTimeout(r, 120));
            this._set(this.el.paused ? 'locked' : 'playing');
          }
        } catch (e) { this._set('locked'); }
      } else this._set('unavailable');
    }

    _startLoop() {
      if (!this.ctx || !this.buffer || !this.enabled || this.source) return;
      try {
        if (this.ctx.state !== 'running') return;
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffer;
        src.loop = true;
        src.connect(this.gain);
        const t = this.ctx.currentTime;
        this.gain.gain.cancelScheduledValues(t);
        this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), t);
        this.gain.gain.linearRampToValueAtTime(this.volume, t + 1.15);
        src.start(0);
        this.source = src;
        this.debug.started++;
        this._set('playing');
      } catch (e) {
        this.error = String(e && e.message || e);
        this._set('unavailable');
      }
    }

    // 静音只是把增益降到 0，循环源仍在走；再次开启时把增益柔和拉回来，不重新起播。
    _resumeGain() {
      if (!this.ctx || !this.gain) return;
      try {
        const t = this.ctx.currentTime;
        const g = this.gain.gain;
        const cur = Math.max(0.0001, g.value);
        g.cancelScheduledValues(t);
        g.setValueAtTime(cur, t);
        g.linearRampToValueAtTime(this.volume, t + 0.85);
      } catch (e) {}
    }

    // 首次点击 / 触摸 / 按键调用；必须在用户手势调用栈里同步执行 resume。
    async unlock() {
      if (!this.enabled) { this._set('muted'); return false; }
      if (this.ctx) {
        try {
          if (this.ctx.state === 'suspended') await this.ctx.resume();
          if (this.ctx.state === 'running') {
            if (this.source) { this._resumeGain(); this._set('playing'); return true; }
            this._startLoop();
            return true;
          }
          this._set('locked');
          return false;
        } catch (e) { this._set('locked'); return false; }
      }
      if (this.el) {
        try {
          await this.el.play();
          this._set('playing');
          return true;
        } catch (e) { this._set('locked'); return false; }
      }
      return false;
    }

    mute() {
      if (this.ctx && this.gain) {
        const t = this.ctx.currentTime;
        try {
          this.gain.gain.cancelScheduledValues(t);
          this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), t);
          this.gain.gain.linearRampToValueAtTime(0, t + 0.35);
        } catch (e) {}
      }
      if (this.el) { try { this.el.pause(); } catch (e) {} }
    }

    async enableAndPlay() {
      this.enabled = true;
      if (this.state === 'unavailable') { this._set('unavailable'); return; }
      if (this.ctx) { await this.unlock(); return; }
      if (this.el) {
        try { await this.el.play(); this._set('playing'); } catch (e) { this._set('locked'); }
      }
    }

    async toggle() {
      if (this.state === 'unavailable') return this.state;
      if (!this.enabled) {
        await this.enableAndPlay();
        return this.state;
      }
      // 当前开启：如果没有真正播放（被自动播放策略挡住），这次点击用于解锁，而不是关掉。
      if (this.state === 'locked' || this.state === 'ready' || this.state === 'loading') {
        if (this.state === 'loading') { this.enabled = false; this._set('muted'); return this.state; }
        await this.unlock();
        return this.state;
      }
      if (this.state === 'playing') {
        this.enabled = false;
        this.mute();
        this._set('muted');
        return this.state;
      }
      if (this.state === 'muted') {
        this.enabled = false; this._set('muted'); return this.state;
      }
      return this.state;
    }

    // 简洁的冰晶反馈音（很轻、非节拍、非旋律；只用于确认雪光接上）。
    sfx(kind) {
      if (!this.ctx || !this.enabled || this.state !== 'playing' || this.ctx.state !== 'running') return;
      try {
        const ctx = this.ctx, t = ctx.currentTime + 0.01;
        this.debug.sfx.push(kind);
        if (this.debug.sfx.length > 20) this.debug.sfx.shift();
        const note = (freq, start, dur, level, type) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type || 'sine'; o.frequency.setValueAtTime(freq, start);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(level, start + 0.014);
          g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
          o.connect(g); g.connect(this.master);
          o.start(start); o.stop(start + dur + 0.02);
        };
        if (kind === 'connect') {
          // 每次落位略升一个音高，像冰晶被轻轻敲亮。
          const base = 740 * Math.pow(2, (this._connectCount || 0) * 2 / 12);
          this._connectCount = ((this._connectCount || 0) + 1) % 3;
          note(base, t, 0.55, 0.032, 'sine');
          note(base * 2.01, t + 0.012, 0.38, 0.015, 'sine');
          note(base * 2.99, t + 0.02, 0.24, 0.007, 'sine');
        } else if (kind === 'wrong') {
          // 一小撮雪落回原处：用短噪声气流代替刺耳提示音。
          if (!this._noise) {
            const len = Math.floor(ctx.sampleRate * 0.32);
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
            this._noise = buf;
          }
          const s = ctx.createBufferSource(); s.buffer = this._noise;
          const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = 0.65;
          const g = ctx.createGain(); g.gain.value = 0.05;
          s.connect(f); f.connect(g); g.connect(this.master);
          s.start(t);
        } else if (kind === 'complete') {
          const fs = [587.33, 783.99, 987.77, 1318.51];
          fs.forEach((f, i) => { note(f, t + i * 0.13, 1.55, 0.026 - i * 0.003, 'sine'); note(f * 2, t + i * 0.13 + .01, .8, .008, 'sine'); });
        }
      } catch (e) {}
    }
  }

  window.SnowV4 = window.SnowV4 || {};
  window.SnowV4.AmbientAudio = AmbientAudio;
})();
