/* 雪夜来信 · 声音导演
   - 双 <audio> 交叉淡化：tier1/2/3 → arrival → finale
   - 首次手势解锁；若被浏览器自动播放策略拦截，tick 不重试刷屏，
     而是显示轻量提示，用户任意轻触后从当前时间点对齐接入。
   - Web Audio 只合成少量很轻的冰晶/碎裂音效；没有音乐也可以工作。
*/
(function () {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function normalizeTrack(t, key) {
    if (!t) return null;
    const out = Object.assign({}, t);
    out.file = t.file || (key + '.mp3');
    if (!/^([a-z]+:)?\/?assets\//i.test(out.file) && !out.file.startsWith('http')) {
      out.file = 'assets/audio/' + out.file.replace(/^\.?\//, '');
    }
    out.volume = typeof t.volume === 'number' ? t.volume : ({
      tier1: 0.78, tier2: 0.86, tier3: 0.9, arrival: 0.72, finale: 0.92
    }[key] || 0.8);
    if (typeof out.duration !== 'number') out.duration = 60;
    return out;
  }

  function normalizeManifest(raw) {
    const src = (raw && raw.tracks) || raw || {};
    const tracks = {};
    ['tier1', 'tier2', 'tier3', 'arrival', 'finale'].forEach((k) => {
      tracks[k] = normalizeTrack(src[k] || src[k.replace('tier', 'tier')], k);
    });
    if (tracks.arrival && typeof tracks.arrival.bloom !== 'number') tracks.arrival.bloom = 3.3;
    if (tracks.finale && !Array.isArray(tracks.finale.revealBeats)) tracks.finale.revealBeats = [0.75, 1.7, 2.65, 4.25];
    return { version: raw.version || 1, tracks };
  }

  class AudioDirector {
    constructor() {
      this.manifest = null;
      this.players = [new Audio(), new Audio()];
      this.players.forEach((p) => {
        p.preload = 'auto';
        p.playsInline = true;
        p.setAttribute('playsinline', '');
        p.crossOrigin = 'anonymous';
      });
      this.cue = null;
      this.activeIdx = 0;
      this.preloaded = null;
      this.unlocked = false;
      this.muted = false;
      this._gestureSeen = false;
      this._autoplayTriedFor = null;
      this._lastTimeline = 0;
      this._outgoing = [];
      this._errorCues = {};
      this._playToken = 0;
      this._primed = false;
      this._state = 'locked';
      this.onState = null;
      this.sfx = null;
      this.sfxMaster = 0.42;

      this.players.forEach((p, idx) => {
        p.addEventListener('ended', () => {
          if (!this.cue || this.cue.playerIndex !== idx) return;
          const tr = this.cue.track;
          const loopStart = tr.loopStart != null ? Number(tr.loopStart) : null;
          if (loopStart != null && loopStart >= 0) {
            try {
              p.currentTime = loopStart;
              p.play().catch(() => {});
            } catch (e) { /* ignore */ }
          } else {
            if (this.cue) this.cue.ended = true;
            this._emit();
          }
        });
        p.addEventListener('error', () => {
          const cue = this.cue;
          const name = p.dataset.cue;
          if (name) this._errorCues[name] = true;
          if (cue && cue.playerIndex === idx && cue.started) {
            this.unlocked = false;
            cue.started = false;
            this._emit('error');
          }
        });
      });

      this._unlockBound = (e) => {
        const t = e.target;
        if (t && t.closest && t.closest('#sound-btn')) return;
        if (this._state === 'locked' || this._state === 'error') this.unlockFromGesture();
      };
      this._keyBound = (e) => {
        const t = e.target;
        if (t && t.closest && t.closest('#sound-btn')) return;
        if (e.key !== 'Tab' && e.key !== 'Shift' && e.key !== 'Escape') {
          if (this._state === 'locked' || this._state === 'error') this.unlockFromGesture();
        }
      };
      document.addEventListener('pointerdown', this._unlockBound, { capture: true, passive: true });
      document.addEventListener('keydown', this._keyBound, { capture: true, passive: true });
    }

    async init() {
      const fallback = normalizeManifest(window.SNOW.FALLBACK_MANIFEST);
      try {
        const res = await fetch('assets/audio/manifest.json', { cache: 'no-store' });
        if (!res.ok) throw new Error('manifest http ' + res.status);
        const raw = await res.json();
        this.manifest = normalizeManifest(raw);
      } catch (err) {
        this.manifest = fallback;
        this.manifestFallback = true;
      }
      // Fill missing durations/bloom/beats defensively.
      const M = this.manifest.tracks;
      const F = fallback.tracks;
      ['tier1', 'tier2', 'tier3'].forEach((k) => {
        if (!M[k]) M[k] = F[k];
        if (typeof M[k].drop !== 'number') M[k].drop = F[k].drop;
      });
      if (!M.arrival) M.arrival = F.arrival;
      if (!M.finale) M.finale = F.finale;
      if (!M.arrival.loopStart && M.arrival.loopStart !== 0) M.arrival.loopStart = null;
      return this.manifest;
    }

    attach(onState) {
      this.onState = onState;
      this._emit('init');
    }

    _emit(force) {
      let state;
      if (this._errorCues && this.cue && this._errorCues[this.cue.name] && !this.cue.started) state = 'error';
      else if (this.muted && this.unlocked) state = 'muted';
      else if (this.cue && this.cue.started && !this.cue.starting && !this.cue.paused && !this.cue.ended) state = 'playing';
      else if (this.unlocked) state = 'waiting';
      else state = 'locked';
      this._state = state;
      if (this.onState && (force || state !== this._lastEmitted)) {
        this._lastEmitted = state;
        this.onState(state, this);
      }
    }

    get state() { return this._state; }

    _trackFor(name) {
      if (!this.manifest) return null;
      return this.manifest.tracks[name] || null;
    }

    _urlFor(track) {
      try { return new URL(track.file, document.baseURI).href; } catch (e) { return track.file; }
    }

    seekTimeline(t) { this._lastTimeline = t; }

    setCue(name, opts) {
      opts = opts || {};
      const track = this._trackFor(name);
      if (!track) return;
      if (this.cue && this.cue.name === name && !opts.restart) return;
      const now = performance.now();
      const oldCue = this.cue;
      // fade out current active player if it was playing
      if (this.cue && this.cue.started) {
        const old = this.cue;
        const pOld = this.players[old.playerIndex];
        if (!pOld.paused) {
          this._outgoing.push({ idx: old.playerIndex, from: pOld.volume, start: now, dur: opts.crossfade != null ? opts.crossfade : 0.55 });
        }
      }
      let idx;
      if (this.preloaded && this.preloaded.name === name) idx = this.preloaded.idx;
      else if (this.cue && this.cue.playerIndex === 0) idx = 1;
      else if (this.cue && this.cue.playerIndex === 1) idx = 0;
      else idx = this.activeIdx || 0;
      // if chosen idx is still fading out, use the other
      if (this._outgoing.some((o) => o.idx === idx && this.players[idx].dataset.cue !== name)) {
        idx = 1 - idx;
      }
      const p = this.players[idx];
      if (oldCue && oldCue.playerIndex === idx && oldCue.starting) {
        try { p.pause(); p.muted = false; p.currentTime = 0; } catch (e) {}
      }
      if (oldCue && oldCue.playerIndex !== idx && oldCue.starting) {
        const oldP = this.players[oldCue.playerIndex];
        try { oldP.pause(); oldP.muted = false; oldP.currentTime = 0; } catch (e) {}
      }
      const url = this._urlFor(track);
      const wasPreloaded = p.dataset.cue === name && p.dataset.preload === '1';
      if (!wasPreloaded || p.src !== url) {
        p.pause();
        p.dataset.cue = name;
        p.dataset.preload = '';
        p.src = url;
        p.load();
      }
      p.dataset.preload = '';
      p.muted = false;
      try { p.currentTime = 0; } catch (e) { /* not ready yet */ }
      p.volume = 0;
      this._errorCues[name] = false;
      this.activeIdx = idx;
      this.preloaded = null;
      this.cue = {
        name,
        track,
        playerIndex: idx,
        startAt: opts.startAt != null ? opts.startAt : this._lastTimeline,
        started: false,
        starting: false,
        paused: false,
        ended: false,
        fadeStart: 0,
        fadeDur: opts.fadeIn != null ? opts.fadeIn : 0.35,
        offsetAtStart: 0,
        token: ++this._playToken
      };
      this._autoplayTriedFor = null;
      this._primed = false;
      this._emit();
      this.tick(this._lastTimeline);
    }

    preload(name) {
      if (!this.manifest) return;
      const track = this._trackFor(name);
      if (!track) return;
      // If already active, nothing to do.
      if (this.cue && this.cue.name === name) return;
      const idx = this.cue ? 1 - this.cue.playerIndex : 0;
      const outIdx = this._outgoing.findIndex((o) => o.idx === idx);
      if (outIdx >= 0) {
        try { this.players[idx].pause(); this.players[idx].currentTime = 0; } catch (e) {}
        this._outgoing.splice(outIdx, 1);
      }
      const p = this.players[idx];
      const url = this._urlFor(track);
      if (p.dataset.cue !== name || p.src !== url) {
        try { p.pause(); } catch (e) {}
        p.dataset.cue = name;
        p.src = url;
        p.load();
      }
      p.dataset.preload = '1';
      this.preloaded = { name, idx };
    }

    stopCue(fade) {
      if (this.cue && this.cue.starting) {
        const p = this.players[this.cue.playerIndex];
        try { p.pause(); p.muted = false; p.currentTime = 0; } catch (e) {}
      }
      if (this.cue && this.cue.started) {
        const p = this.players[this.cue.playerIndex];
        if (!p.paused) this._outgoing.push({ idx: this.cue.playerIndex, from: p.volume, start: performance.now(), dur: fade != null ? fade : 0.5 });
      }
      this.cue = null;
      this._emit();
    }

    tick(timelineNow) {
      this._lastTimeline = timelineNow;
      const now = performance.now();

      // outgoing fades
      for (let i = this._outgoing.length - 1; i >= 0; i--) {
        const o = this._outgoing[i];
        const p = this.players[o.idx];
        const u = clamp((now - o.start) / (o.dur * 1000), 0, 1);
        if (this.cue && this.cue.playerIndex === o.idx) {
          // reused player; drop outgoing fade
          this._outgoing.splice(i, 1);
          continue;
        }
        try { p.volume = clamp(o.from * (1 - u * u), 0, 1); } catch (e) {}
        if (u >= 1) {
          try { p.pause(); p.currentTime = 0; } catch (e) {}
          this._outgoing.splice(i, 1);
        }
      }

      const cue = this.cue;
      if (!cue) { this._emit(); return; }
      const p = this.players[cue.playerIndex];
      const tr = cue.track;

      if (!cue.started && !cue.starting) {
        if (timelineNow >= cue.startAt - 0.02) {
          const off = timelineNow - cue.startAt;
          if (off < tr.duration - 0.12 && this._autoplayTriedFor !== cue.token) {
            this._autoplayTriedFor = cue.token;
            this._playCurrent(Math.max(0, off));
          }
        } else if (this.unlocked && !this._primed) {
          this._primePlayer(p);
        }
      }

      if (cue.started && !cue.starting) {
        // volume fade in / mute
        const dt = (now - cue.fadeStart) / 1000;
        const fin = clamp(dt / Math.max(0.02, cue.fadeDur), 0, 1);
        const target = this.muted ? 0 : (cue.track.volume || 0.8);
        const v = target * (fin < 1 ? fin * fin * (3 - 2 * fin) : 1);
        if (!Number.isNaN(v)) { try { p.volume = clamp(v, 0, 1); } catch (e) {} }
      } else {
        // ensure player stays silent while waiting
        try { if (!p.paused) p.volume = 0; } catch (e) {}
      }
      this._emit();
    }

    _primePlayer(p) {
      this._primed = true;
      try {
        p.volume = 0;
        p.muted = true;
        if (p.readyState >= 1) p.currentTime = 0;
        const pr = p.play();
        if (pr && pr.then) {
          pr.then(() => {
            if (this.cue && !this.cue.started) {
              try { p.pause(); p.currentTime = 0; } catch (e) {}
            }
            p.muted = false;
            p.volume = 0;
          }).catch(() => { p.muted = false; this._primed = false; });
        }
      } catch (e) {
        p.muted = false;
        this._primed = false;
      }
    }

    _playCurrent(offset) {
      const cue = this.cue;
      if (!cue || cue.starting) return;
      const p = this.players[cue.playerIndex];
      const tr = cue.track;
      const token = cue.token;
      p.muted = false;
      try { p.currentTime = clamp(offset, 0, Math.max(0, (p.duration || tr.duration) - 0.25)); } catch (e) {}
      p.volume = 0;
      cue.starting = true;
      cue.paused = false;
      cue.ended = false;
      const pr = p.play();
      if (pr && pr.then) {
        pr.then(() => {
          if (!this.cue || this.cue.token !== token) return;
          this.unlocked = true;
          this.cue.started = true;
          this.cue.starting = false;
          this.cue.paused = false;
          this.cue.fadeStart = performance.now();
          this._emit('playing');
        }).catch((err) => {
          if (!this.cue || this.cue.token !== token) return;
          cue.started = false;
          cue.starting = false;
          if (err && err.name === 'NotAllowedError') {
            this.unlocked = false;
            this._emit('locked');
          } else {
            this._errorCues[cue.name] = true;
            this.unlocked = false;
            this._emit('error');
          }
        });
      } else {
        cue.starting = false;
        cue.started = true;
        cue.fadeStart = performance.now();
        this.unlocked = true;
        this._emit('playing');
      }
    }

    unlockFromGesture() {
      this._gestureSeen = true;
      this._ensureSfx();
      if (this._errorCues && this.cue && this._errorCues[this.cue.name] && !this.cue.started) {
        // retry loading/playing once
        this._errorCues[this.cue.name] = false;
        try { this.players[this.cue.playerIndex].load(); } catch (e) {}
        this._primed = false;
      }
      if (!this.unlocked) {
        this.unlocked = true;
        this._emit();
      }
      const cue = this.cue;
      if (!cue) return;
      if (!cue.started && !cue.starting) {
        if (this._lastTimeline >= cue.startAt - 0.02) {
          const off = Math.max(0, this._lastTimeline - cue.startAt);
          if (off < cue.track.duration - 0.1) this._playCurrent(off);
        } else if (!this._primed) {
          this._primePlayer(this.players[cue.playerIndex]);
        }
      } else if (cue.started && this.players[cue.playerIndex].paused && !cue.ended) {
        this.players[cue.playerIndex].play().catch(() => {});
      }
    }

    toggleMute() {
      if (!this.unlocked) { this.unlockFromGesture(); return; }
      this.setMuted(!this.muted);
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.cue && this.cue.started && !this.muted) {
        // volume fades back in via tick
        this.cue.fadeStart = performance.now();
        this.cue.fadeDur = 0.3;
      }
      this._emit();
    }

    /* ----- tiny Web Audio SFX (冰晶轻响 / 柔碎裂 / 定格泛音) ----- */

    _ensureSfx() {
      try {
        if (!this.sfx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const ctx = new AC();
          const master = ctx.createGain();
          master.gain.value = this.sfxMaster;
          master.connect(ctx.destination);
          this.sfx = { ctx, master };
        }
        if (this.sfx.ctx.state === 'suspended') this.sfx.ctx.resume().catch(() => {});
      } catch (e) { /* SFX is optional */ }
    }

    _tone(freq, delay, dur, gain, type, slideTo) {
      if (!this.sfx || this.muted || !this.unlocked) return;
      try {
        const { ctx, master } = this.sfx;
        const t0 = ctx.currentTime + delay;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + dur + 0.03);
      } catch (e) {}
    }

    _noise(delay, dur, gain, filterFreq, q) {
      if (!this.sfx || this.muted || !this.unlocked) return;
      try {
        const { ctx, master } = this.sfx;
        const t0 = ctx.currentTime + delay;
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = q || 0.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0);
      } catch (e) {}
    }

    sfxChime(step) {
      const base = [1046.5, 1174.7, 1318.5][step] || 1318.5;
      this._tone(base, 0, 1.8, 0.065, 'sine');
      this._tone(base * 1.5, 0.035, 1.5, 0.032, 'sine');
      this._tone(base * 2, 0.09, 1.2, 0.017, 'triangle');
      this._noise(0, 0.16, 0.02, 5200, 1.4);
    }

    sfxGentleBreak() {
      this._tone(392, 0, 0.42, 0.028, 'sine', 261.6);
      this._tone(523.3, 0.03, 0.5, 0.018, 'triangle', 349.2);
      this._noise(0.02, 0.34, 0.024, 1400, 0.7);
    }

    sfxMelt(tier) {
      const p = tier === 3 ? 1.25 : tier === 2 ? 1.0 : 0.78;
      this._tone(tier === 3 ? 70 : 82, 0, 0.5 + 0.15 * p, 0.09 * p, 'sine', 42);
      this._noise(0, 0.7, 0.05 * p, 1100, 0.55);
      this._noise(0.04, 0.45, 0.028 * p, 4600, 1.6);
      const arp = tier === 3 ? [1318.5, 1568, 1975.5, 2637] : tier === 2 ? [1174.7, 1480, 1760] : [1046.5, 1318.5];
      arp.forEach((f, i) => this._tone(f, 0.08 + i * 0.055, 1.5, 0.022 * p, 'sine'));
    }

    sfxComplete() {
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
        this._tone(f, 0.03 + i * 0.1, 2.6, 0.042 - i * 0.005, 'sine');
        this._tone(f * 2, 0.03 + i * 0.1, 1.2, 0.012, 'triangle');
      });
      this._noise(0.02, 1.8, 0.016, 6200, 1.8);
    }
  }

  window.SnowAudio = { AudioDirector };
})();
