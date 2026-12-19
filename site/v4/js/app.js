/* 雪夜来信 v4 · 页面编排
   每次进入 / 刷新独立按 25% 判定，不读不写连续失败 / reached。
   失败页：字母 → 拼词 → 化雪 → 雪堆 → 蓄力 → 消融 → 雪地印记与刷新指引。
   表白页：六个无边框字灵，拖「我 → 喜欢 → 你」，再浮现「仅你可见」，最后合成平衡的一行。 */
(function () {
  'use strict';
  const S = window.SNOW;
  const U = window.SnowUtil;
  const V = window.SnowV4;
  const { clamp, lerp, smoothstep, hash, mulberry32, TAU } = U;

  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const normText = (s) => (s || '').replace(/\s+/g, '');

  class SnowApp {
    constructor() {
      this.mode = null;
      this.demo = false;
      this.previewKey = null;
      this.preview = null;
      this.speed = 1;
      this.reduced = false;
      this.elapsed = 0;
      this.lastFrame = 0;
      this.raf = 0;
      this.state = { mode: null, tier: null, phase: 'boot', guideReady: false };
      this.progress = 0;
      this.finale = false;
      this.finalStarted = false;
      this.locking = false;
      this.dragged = null;
      this._hintToken = 0;
      this._hintTimer = 0;
      this._finalTimers = [];
      this._guideShown = false;
      this._wordSrDone = false;
      this._abort = false;
      this._ready = false;
    }

    cacheDom() {
      const d = this.dom = {};
      d.snowCanvas = $('snow-canvas');
      d.snowFront = $('snow-front-canvas');
      d.fxCanvas = $('fx-canvas');
      d.moundCanvas = $('mound-canvas');
      d.missScene = $('miss-scene');
      d.loveScene = $('love-scene');
      d.missEyebrow = $('miss-eyebrow');
      d.missSr = $('miss-sr');
      d.retryGuide = $('retry-guide');
      d.retryLine = $('retry-line');
      d.retryHint = $('retry-hint');
      d.slotEls = Array.from(document.querySelectorAll('.slot'));
      d.linkGroups = Array.from(document.querySelectorAll('.link-group'));
      d.charmEls = Array.from(document.querySelectorAll('.charm'));
      d.loveHint = $('love-hint');
      d.finalLine = $('final-line');
      d.finalWords = Array.from(document.querySelectorAll('.final-word'));
      d.finalComma = document.querySelector('.final-comma');
      d.finalWhisper = document.querySelector('.final-whisper');
      d.fwChars = Array.from(document.querySelectorAll('.fw-char'));
      d.loveFoot = $('love-foot');
      d.loveSr = $('love-sr');
      d.soundBtn = $('sound-btn');
      d.soundLabel = $('sound-label');
      d.srLive = $('sr-live');
      d.demoRoot = $('demo-root');
      d.demoFab = $('demo-fab');
      d.demoPanel = $('demo-panel');
      d.demoState = $('demo-state');
      d.threadGlowGroup = $('thread-glow-group');
      d.threadLineGroup = $('thread-line-group');
    }

    parseQuery() {
      const params = new URLSearchParams(location.search);
      this.demo = params.get('demo') === '1';
      const pkey = this.demo ? params.get('preview') : null;
      this.previewKey = pkey && Object.prototype.hasOwnProperty.call(S.PREVIEWS, pkey) ? pkey : null;
      this.preview = this.previewKey ? S.PREVIEWS[this.previewKey] : null;
      if (this.demo) {
        const n = parseFloat(params.get('speed'));
        if (Number.isFinite(n) && n > 0) this.speed = clamp(n, 0.25, 8);
      }
    }

    bindGlobal() {
      window.addEventListener('resize', () => {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => this.onResize(), 130);
      }, { passive: true });
      window.addEventListener('orientationchange', () => {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => this.onResize(), 240);
      }, { passive: true });
      document.addEventListener('visibilitychange', () => {
        this.lastFrame = performance.now();
        if (document.hidden) {
          this._resumeAudioOnVisible = false;
        } else if (this.audio && this.audio.ctx && this.audio.ctx.state === 'suspended' && this.audio.enabled && this.audio.source) {
          try { this.audio.ctx.resume().catch(() => {}); } catch (e) {}
        }
      });

      // 首次点击 / 触摸 / 按键：解锁浏览器音频（若声音已开启且尚未播放）。
      const unlockOnGesture = (e) => {
        if (!this.audio || !this.audio.enabled) return;
        const t = e.target && e.target.closest ? e.target : null;
        if (t && t.closest('#sound-btn')) return; // 声音按钮自己的 click 处理
        if (this.audio.state === 'locked' || this.audio.state === 'ready') this.audio.unlock();
      };
      window.addEventListener('pointerdown', unlockOnGesture, { capture: true, passive: true });
      window.addEventListener('keydown', unlockOnGesture, { capture: true });

      this.dom.soundBtn.addEventListener('click', () => {
        if (!this.audio) return;
        if (this.audio.state === 'loading') return;
        this.audio.toggle().then(() => this.updateSoundUI(this.audio.getState())).catch(() => {});
      });

      this.dom.retryGuide.addEventListener('click', () => this.onRetryClick());

      this.dom.demoRoot.addEventListener('click', (e) => {
        if (e.target.closest('[data-demo-close]')) { this.closeDemo(); return; }
        if (e.target.closest('#demo-fab')) { this.openDemo(); return; }
        if (e.target.closest('[data-demo="state"]')) { this.updateDemoState(true); }
      });
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.demo && !this.dom.demoPanel.hidden) this.closeDemo();
      });
      this.bindLoveEvents();
    }

    openDemo() {
      this.dom.demoPanel.hidden = false;
      this.updateDemoState(true);
    }
    closeDemo() { this.dom.demoPanel.hidden = true; }

    initAudio() {
      this.audio = new V.AmbientAudio({ url: 'assets/v4/audio/snow-hush.mp3', volume: 0.62 });
      this.audio.onState((st) => this.updateSoundUI(st));
      this.updateSoundUI(this.audio.getState());
      return this.audio.init().catch((err) => { this.audio.error = String(err); });
    }

    updateSoundUI(st) {
      if (!this.dom || !this.dom.soundBtn) return;
      const btn = this.dom.soundBtn, label = this.dom.soundLabel;
      btn.dataset.state = st.state;
      const playing = st.state === 'playing';
      const labels = {
        loading: '听雪', ready: '听雪', locked: '轻触听雪',
        playing: '雪夜有声', muted: '声音已关', unavailable: '雪夜无声'
      };
      const aria = {
        loading: '雪声加载中', ready: '开启雪声', locked: '轻触开启雪声',
        playing: '关闭雪声', muted: '开启雪声', unavailable: '雪声不可用'
      };
      label.textContent = labels[st.state] || '听雪';
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.setAttribute('aria-label', aria[st.state] || '雪声开关');
      btn.title = aria[st.state] || '';
      this.updateDemoState(false);
    }

    async waitFonts() {
      try {
        const jobs = [
          document.fonts.load('600 96px "Cormorant Garamond"').catch(() => {}),
          document.fonts.load('600 48px "Noto Serif SC"').catch(() => {}),
          document.fonts.load('400 16px "Noto Serif SC"').catch(() => {})
        ];
        await Promise.race([Promise.all(jobs), sleep(1900)]);
        await Promise.race([document.fonts.ready, sleep(700)]);
      } catch (e) {}
    }

    _bgPath(kind) {
      const portrait = window.innerHeight >= window.innerWidth * 0.92;
      return 'assets/v4/img/bg-' + kind + (portrait ? '-portrait' : '-landscape') + '.webp';
    }

    async preloadBackdrops() {
      try {
        await Promise.race([
          Promise.all([U.loadImage(this._bgPath('miss'), 5000), U.loadImage(this._bgPath('love'), 5000)]),
          sleep(3000)
        ]);
      } catch (e) {}
    }

    async initSnow() {
      this.snow = new V.SnowField({
        backCanvas: this.dom.snowCanvas, frontCanvas: this.dom.snowFront, reduced: this.reduced
      });
      await this.snow.load('assets/v4/fx/flakes.webp', 'assets/v4/fx/flakes.json', true);
      try { this.mistImg = await U.loadImage('assets/v4/fx/mist.webp', 3200); }
      catch (e) { this.mistImg = null; }
      this.snowAssets = {
        atlas: this.snow.atlas, cells: this.snow.cells, groups: this.snow.groups,
        snow: this.snow, mist: this.mistImg
      };
    }

    setupDemo() {
      if (!this.demo) return;
      document.body.classList.add('is-demo');
      this.dom.demoRoot.hidden = false;
      this.dom.demoRoot.classList.add('is-on');
      this.dom.demoState.textContent = '读取状态中…';
    }

    async boot() {
      this.cacheDom();
      this.parseQuery();
      this.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (mq && mq.addEventListener) mq.addEventListener('change', (e) => { this.reduced = !!e.matches; if (this.snow) this.snow.reduced = this.reduced; if (this.letters) this.letters.reduced = this.reduced; if (this.mound) this.mound.reduced = this.reduced; });
      this.setupDemo();
      this.initLoveDom();
      this.bindGlobal();

      window.__snowV4 = {
    version: '4.1.0',
        getState: () => this.getState(),
        audio: () => (this.audio ? this.audio.getState() : null)
      };
      if (this.demo) {
        window.__snowV4.debug = {
          getState: () => this.getState(),
          layers: () => this.getLayerStats(),
          retry: () => this.onRetryClick(),
          lettersInfo: () => {
            const L = this.letters;
            if (!L) return null;
            return {
              arc: L.arc ? { half: +L.arc.half.toFixed(1), centerY: +L.arc.centerY.toFixed(1), lift: +L.arc.lift.toFixed(1), sag: +L.arc.sag.toFixed(1), alt: +L.arc.alt.toFixed(1), power: L.arc.power, compact: L.arc.compact, reversed: !!L.arc.reversed, rimY: +L.arc.rimY.toFixed(1), bottomY: +L.arc.bottomY.toFixed(1) } : null,
              targets: (L.targets || []).map((p) => ({ char: p.char, u: +p.u.toFixed(3), x0: +p.x0.toFixed(1), y0: +p.y0.toFixed(1), baseY: +p.baseY.toFixed(1), alt: +p.alt.toFixed(1), rot0: +p.rot0.toFixed(3), tx: +p.tx.toFixed(1), ty: +p.ty.toFixed(1), delay: +p.delay.toFixed(3), inDelay: +p.inDelay.toFixed(3) })),
              ghosts: (L.ghosts || []).map((g) => ({ x: +g.x.toFixed(1), y: +g.y.toFixed(1), scale: g.scale }))
            };
          }
        };
      }

      const audioPromise = this.initAudio();
      await Promise.all([
        this.waitFonts(),
        this.initSnow(),
        this.preloadBackdrops(),
        Promise.race([audioPromise, sleep(1700)])
      ]);

      // 独立判定：演示强制预览只在 ?demo=1 下生效；正式访问永远只掷一次。
      let decision;
      if (this.preview) {
        decision = { mode: this.preview.mode, tier: this.preview.tier != null ? this.preview.tier : 0, finale: !!this.preview.finale };
      } else {
        const outcome = S.rollOutcome(Math.random);
        if (outcome === 'love') decision = { mode: 'love', tier: 0, finale: false };
        else decision = { mode: 'miss', tier: pickTier(), finale: false };
      }
      this.decision = decision;
      if (decision.mode === 'love') await this.enterLove(decision);
      else await this.enterMiss(decision);

      this.dom.audio = this.audio;
      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame((now) => this.frame(now));
      // 让背景、场景和帘幕在同一帧开始过渡；is-ready 由下面的 rAF 置上。
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.body.classList.add('is-ready');
        this._ready = true;
        this.updateDemoState(true);
      }));
    }

    setPhase(phase) {
      if (this.state.phase === phase) return;
      this.state.phase = phase;
      document.body.dataset.phase = phase;
      this.updateDemoState(false);
    }

    // ------------------------------------------------------------------ MISS
    async enterMiss(decision) {
      this.mode = 'miss';
      this.state = { mode: 'miss', tier: decision.tier, phase: 'letters', guideReady: false };
      document.body.dataset.mode = 'miss';
      document.body.dataset.phase = 'letters';
      this.dom.loveScene.hidden = true;
      this.dom.missScene.hidden = false;
      this.dom.missScene.classList.remove('is-entered');
      this.dom.retryGuide.hidden = true;
      this.dom.retryGuide.classList.remove('is-visible', 'is-ready');
      this.dom.retryGuide.disabled = true;
      this._guideShown = false;
      this._wordSrDone = false;
      this.elapsed = 0;
      this.timeline = S.makeTimeline(decision.tier);
      const T = S.TIERS[decision.tier];
      this.dom.retryLine.textContent = T.copy;
      this.dom.retryHint.textContent = T.hint;
      this.dom.retryGuide.setAttribute('aria-label', T.copy + '。' + T.hint);
      this.setGuideY();
      this.dom.missSr.textContent = '';
      this.dom.srLive.textContent = '';

      this.snow.setMode('miss');
      this.snow.resetPresence();
      this.snow.setIntensity(0.84);
      this.snow.setAttractor(null);

      this.letters = new V.LetterStage(this.dom.fxCanvas, Object.assign({ reduced: this.reduced }, this.snowAssets));
      this.letters.start(decision.tier);
      this.mound = new V.MoundStage(this.dom.moundCanvas, Object.assign({ reduced: this.reduced }, this.snowAssets));
      // 等雪堆素材就绪再开镜头；失败时 MoundStage 自己会退到备用画法。
      await this.mound.load(decision.tier);
      this.mound.setAssets(this.snowAssets);
    }

    setGuideY() {
      const w = window.innerWidth, h = window.innerHeight;
      const type = this.layoutTypeFor(w, h);
      const L = S.LAYOUTS[type];
      const y = type === 'compact' ? (L.sealY + 0.035) : (L.sealY - 0.015);
      this.dom.missScene.style.setProperty('--guide-y', (y * 100).toFixed(2) + '%');
    }

    _revealGuide() {
      if (this._guideShown) return;
      this._guideShown = true;
      const g = this.dom.retryGuide;
      g.hidden = false;
      g.disabled = true;
      void g.offsetWidth;
      requestAnimationFrame(() => {
        if (!this._guideShown) return;
        g.classList.add('is-visible');
      });
      this.updateDemoState(false);
    }

    _armGuide() {
      if (this.state.guideReady) return;
      this.state.guideReady = true;
      const g = this.dom.retryGuide;
      g.disabled = false;
      g.classList.add('is-ready');
      const T = S.TIERS[this.state.tier] || S.TIERS[0];
      this.dom.missSr.textContent = T.sr;
      this.dom.srLive.textContent = '雪消散了。' + T.copy + '。' + T.hint + '。';
      this.setPhase('guide-ready');
    }

    onRetryClick() {
      if (this.mode !== 'miss' || !this.state.guideReady) return;
      const g = this.dom.retryGuide;
      if (g.disabled) return;
      g.disabled = true;
      if (this.demo && this.previewKey) {
        // 强制预览下点击不是“重试同一档”，而是回到 ?demo=1 重新独立掷骰。
        const u = new URL(location.href);
        u.searchParams.delete('preview');
        u.searchParams.delete('speed');
        location.href = u.pathname + (u.search ? u.search : '');
      } else {
        // 正式访问：刷新当前地址 = 重新进入 = 一次全新的独立判定。
        location.reload();
      }
    }

    _updateSnowMiss(t) {
      const tl = this.timeline;
      let target = 0.84;
      if (t >= tl.gatherStart && t < tl.holdEnd) target = 0.94;
      else if (t >= tl.holdEnd && t < tl.moundStart) target = 1.07;
      else if (t >= tl.moundStart && t < tl.chargeStart) target = 1.12;
      else if (t >= tl.chargeStart && t < tl.meltStart) target = 1.02;
      else if (t >= tl.meltStart && t < tl.meltEnd) target = 1.28;
      else if (t >= tl.meltEnd) target = 1.06;
      this.snow.setIntensity(target);
      if (t >= tl.moundStart - 0.35 && t <= tl.meltEnd) {
        const r = this.mound && this.mound.getRect();
        if (r) this.snow.setAttractor({ x: r.baseX, y: r.top + r.height * 0.36, rx: r.width * 0.62, ry: r.height * 0.72 });
        else this.snow.setAttractor(null);
      } else this.snow.setAttractor(null);
    }

    _updateMiss(t) {
      const tl = this.timeline;
      let phase = 'letters';
      if (t >= tl.gatherStart) phase = 'gather';
      if (t >= tl.gatherEnd) phase = 'word';
      if (t >= tl.holdEnd) phase = 'dissolve';
      if (t >= tl.moundStart) phase = 'mound';
      if (t >= tl.chargeStart) phase = 'charge';
      if (t >= tl.meltStart) phase = 'melt';
      if (t >= tl.guideStart) phase = 'guide';

      if (!this._wordSrDone && t >= tl.gatherEnd) {
        this._wordSrDone = true;
        const T = S.TIERS[this.state.tier] || S.TIERS[0];
        this.dom.missSr.textContent = T.sr;
        this.dom.srLive.textContent = T.sr;
      }
      if (!this._guideShown && t >= tl.guideStart) this._revealGuide();
      if (!this.state.guideReady && t >= tl.guideReady) this._armGuide();
      if (this.state.guideReady) phase = 'guide-ready';
      if (phase !== this.state.phase) this.setPhase(phase);
      this._updateSnowMiss(t);
      if (this.letters) this.letters.draw(t, tl);
      if (this.mound) this.mound.draw(t, tl);
    }

    // ------------------------------------------------------------------ LOVE
    initLoveDom() {
      const d = this.dom;
      const rots = [-3.8, 3.2, -2.4, 2.8, -1.2, 3.4];
      const phases = [0.35, 1.8, 2.9, 4.2, 5.1, 0.9];
      this.charms = d.charmEls.map((el, i) => {
        const id = el.dataset.charm;
        const cfg = S.CHARMS.find(c => c.id === id) || { id, text: el.textContent.trim(), correct: -1 };
        return {
          id, cfg, el, glyph: el.querySelector('.charm__glyph'), i,
          correct: cfg.correct,
          w: 0, h: 0, homeX: 0, homeY: 0, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0,
          targetSlot: -1, state: 'home', phase: phases[i] || i, baseRot: rots[i] || 0,
          vxPos: 0, vyPos: 0, pointerId: null, grabDX: 0, grabDY: 0,
          downX: 0, downY: 0, moved: false
        };
      });
      this.charmsById = {};
      for (const c of this.charms) this.charmsById[c.id] = c;
      this.threads = this.charms.map(() => {
        const glow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        glow.setAttribute('class', 'thread-glow');
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('class', 'thread');
        d.threadGlowGroup.appendChild(glow);
        d.threadLineGroup.appendChild(line);
        return { glow, line };
      });
      this.loveThreads = d.threadGlowGroup.parentNode;
      this.loveLinks = $('love-links');
    }

    bindLoveEvents() {
      for (const c of this.charms) {
        c.el.addEventListener('pointerdown', (e) => this.onCharmDown(e, c));
        c.el.addEventListener('click', (e) => this.onCharmClick(e, c));
        c.el.addEventListener('dragstart', (e) => e.preventDefault());
      }
      window.addEventListener('pointermove', (e) => this.onPointerMove(e), { passive: false });
      window.addEventListener('pointerup', (e) => this.onPointerUp(e, false));
      window.addEventListener('pointercancel', (e) => this.onPointerUp(e, true));
      window.addEventListener('blur', () => { if (this.dragged) this._abortDrag(); });
    }

    layoutTypeFor(w, h) {
      const compact = h < 540 && w > h;
      if (compact) return 'compact';
      if (w >= 900 && w > h * 1.08) return 'desktop';
      return 'portrait';
    }

    layoutLove() {
      const w = window.innerWidth, h = window.innerHeight;
      const type = this.layoutTypeFor(w, h);
      const L = S.LAYOUTS[type];
      this.layoutType = type;
      this.loveLayout = L;
      const glyphSize = type === 'desktop' ? clamp(w * 0.05, 50, 74)
        : type === 'compact' ? clamp(h * 0.122, 34, 48) : clamp(w * 0.123, 44, 72);
      const slotSize = type === 'desktop' ? clamp(w * 0.062, 80, 96)
        : type === 'compact' ? clamp(h * 0.18, 58, 70) : clamp(w * 0.20, 68, 92);
      const sc = this.dom.loveScene;
      sc.style.setProperty('--glyph-size', glyphSize.toFixed(2) + 'px');
      sc.style.setProperty('--slot-size', slotSize.toFixed(2) + 'px');
      sc.style.setProperty('--hint-y', (L.hintY * h).toFixed(1) + 'px');
      sc.style.setProperty('--final-y', (L.finalY * h).toFixed(1) + 'px');
      sc.style.setProperty('--slot-y', (L.slotsY * h).toFixed(1) + 'px');
      this.glyphSize = glyphSize; this.slotSize = slotSize;
      this.slotCenters = L.slotsX.map((x, i) => ({ x: x * w, y: L.slotsY * h }));
      this.dom.slotEls.forEach((el, i) => {
        el.style.left = this.slotCenters[i].x.toFixed(1) + 'px';
        el.style.top = this.slotCenters[i].y.toFixed(1) + 'px';
      });
      for (const c of this.charms) {
        c.homeX = L.homes[c.id][0] * w;
        c.homeY = L.homes[c.id][1] * h;
        // 先赋字体大小再量尺寸。
        c.w = c.el.offsetWidth;
        c.h = c.el.offsetHeight;
        if (c.state === 'home' || c.state === 'returning') {
          c.state = 'home'; c.x = c.homeX; c.y = c.homeY; c.tx = c.x; c.ty = c.y; c.vx = 0; c.vy = 0;
          c.el.classList.remove('is-returning');
        } else if (c.state === 'locking' || c.state === 'placed') {
          const s = this.slotCenters[c.targetSlot] || this.slotCenters[0];
          c.x = s.x; c.y = s.y; c.tx = s.x; c.ty = s.y; c.vx = 0; c.vy = 0;
        }
      }
      if (this.finalStarted) {
        for (const c of this.charms) c.el.classList.add('is-hidden');
        this.syncLinks(true);
      } else {
        this.refreshBoard();
        this.syncLinks(true);
      }
    }

    resetLoveState() {
      this.clearFinalTimers();
      this._hintToken++;
      clearTimeout(this._hintTimer);
      this.progress = 0; this.finale = false; this.finalStarted = false; this.locking = false; this.dragged = null;
      const d = this.dom, sc = d.loveScene;
      sc.classList.remove('is-finale', 'is-dragging', 'finale-start');
      document.body.classList.remove('is-finale');
      for (const c of this.charms) {
        c.state = 'home'; c.targetSlot = -1; c.vx = 0; c.vy = 0; c.tx = c.homeX; c.ty = c.homeY;
        c.el.classList.remove('is-dragging', 'is-locking', 'is-placed', 'is-returning', 'is-hidden', 'is-nudged', 'is-leaving');
        c.el.disabled = false;
        c.el.removeAttribute('aria-disabled');
        c.el.removeAttribute('tabindex');
      }
      for (const el of d.slotEls) el.classList.remove('is-filled', 'is-next', 'is-near', 'is-broken', 'is-done');
      for (const g of d.linkGroups) {
        g.classList.remove('is-on');
        g.querySelectorAll('.link').forEach((p) => p.removeAttribute('d'));
      }
      d.finalLine.classList.remove('is-visible', 'is-static');
      d.finalLine.setAttribute('aria-hidden', 'true');
      for (const el of d.finalWords) { el.style.opacity = ''; el.style.transform = ''; el.style.transformOrigin = ''; }
      d.finalComma.classList.remove('is-visible');
      d.finalWhisper.classList.remove('is-lighting');
      d.finalWhisper.style.transition = '';
      for (const el of d.fwChars) {
        el.classList.remove('is-on');
        el.style.transition = ''; el.style.opacity = ''; el.style.transform = '';
      }
      d.loveFoot.classList.remove('is-visible');
      d.loveHint.classList.remove('is-hidden', 'is-quiet');
      d.srLive.textContent = '';
      d.loveSr.textContent = '';
    }

    async enterLove(decision) {
      this.mode = 'love';
      this.state = { mode: 'love', tier: null, phase: 'puzzle', guideReady: false };
      document.body.dataset.mode = 'love';
      document.body.dataset.phase = 'puzzle';
      this.dom.missScene.hidden = true;
      this.dom.loveScene.hidden = false;
      this.elapsed = 0;
      this.snow.setMode('love');
      this.snow.resetPresence();
      this.snow.setIntensity(1.14);
      this.snow.setAttractor(null);
      this.resetLoveState();
      this.layoutLove();
      this.setHint(S.HINTS.start, { immediate: true });
      this.refreshBoard();
      this.syncLinks(true);
      this.dom.loveSr.textContent = S.SR.start;
      this.dom.srLive.textContent = S.SR.start;
      if (decision.finale) {
        this.showFinaleStatic();
      } else {
        this.setPhase('puzzle');
      }
      // 让进入后的第一帧就能拿到正确坐标（字体/布局已稳定）。
      this._loveEnteredAt = performance.now();
    }

    showFinaleStatic() {
      this.progress = 3;
      this.finalStarted = true; this.finale = true; this.locking = false; this.dragged = null;
      const d = this.dom, sc = d.loveScene;
      sc.classList.add('is-finale');
      document.body.classList.add('is-finale');
      for (const c of this.charms) {
        c.state = 'placed'; c.targetSlot = c.cfg.correct;
        c.el.classList.add('is-hidden'); c.el.disabled = true;
      }
      d.slotEls.forEach((el) => { el.classList.remove('is-next', 'is-near', 'is-broken'); el.classList.add('is-filled', 'is-done'); });
      for (const g of d.linkGroups) g.classList.remove('is-on');
      d.finalLine.classList.add('is-visible');
      d.finalLine.classList.add('is-static');
      d.finalLine.setAttribute('aria-hidden', 'false');
      for (const el of d.finalWords) { el.style.opacity = '1'; el.style.transform = 'none'; }
      d.finalComma.classList.add('is-visible');
      d.finalWhisper.style.transition = 'none';
      for (const el of d.fwChars) { el.style.transition = 'none'; el.style.opacity = '1'; el.style.transform = 'none'; }
      d.finalWhisper.classList.add('is-lighting');
      d.loveFoot.classList.add('is-visible');
      d.loveHint.classList.add('is-hidden');
      d.loveSr.textContent = S.SR.complete;
      d.srLive.textContent = S.SR.complete;
      this.setPhase('complete');
    }

    // ---------------------------------------------------------------- hints
    _progressHint() {
      if (this.progress === 0) return S.HINTS.start;
      if (this.progress === 1) return S.HINTS.after1;
      if (this.progress === 2) return S.HINTS.after2;
      return '';
    }
    _orderHint() {
      const n = S.ORDER[this.progress] ? (S.CHARMS.find(c => c.id === S.ORDER[this.progress]) || {}).text : '';
      return n ? '雪光还在等「' + n + '」轻轻落下' : S.HINTS.wrong;
    }
    setHint(text, opts) {
      opts = opts || {};
      const el = this.dom.loveHint;
      this._hintToken++;
      const tok = this._hintToken;
      clearTimeout(this._hintTimer);
      el.classList.remove('is-hidden', 'is-quiet');
      if (!text) {
        el.textContent = '';
        el.classList.add('is-hidden');
        return;
      }
      el.textContent = text;
      if (opts.tempMs) {
        this._hintTimer = setTimeout(() => {
          if (tok !== this._hintToken || this.finalStarted) return;
          const next = this._progressHint();
          if (next) { el.textContent = next; el.classList.remove('is-hidden'); }
          else el.classList.add('is-hidden');
        }, opts.tempMs);
      }
    }
    _wrongHintFor(c, nearSlot) {
      if (c.correct < 0) return S.HINTS.wrong;
      if (c.correct !== this.progress || (nearSlot >= 0 && nearSlot !== c.correct)) return this._orderHint();
      return S.HINTS.wrong;
    }

    // -------------------------------------------------------------- char drag
    onCharmDown(e, c) {
      if (this.mode !== 'love' || this.finalStarted || this.locking || this.dragged) return;
      if (c.state !== 'home') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const r = c.el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      this.dragged = c;
      c.pointerId = e.pointerId;
      c.grabDX = e.clientX - cx; c.grabDY = e.clientY - cy;
      c.downX = e.clientX; c.downY = e.clientY; c.moved = false;
      c.x = cx; c.y = cy; c.tx = cx; c.ty = cy; c.vx = 0; c.vy = 0;
      c.state = 'drag';
      c.el.classList.add('is-dragging');
      this.dom.loveScene.classList.add('is-dragging');
      try { c.el.setPointerCapture(e.pointerId); } catch (err) {}
      // 一下轻触也让下一格雪印进入“被看见”的状态。
      this.refreshBoard();
      const exp = this.dom.slotEls[this.progress];
      if (exp && c.correct === this.progress) exp.classList.add('is-next');
    }

    onPointerMove(e) {
      const c = this.dragged;
      if (!c || e.pointerId !== c.pointerId) return;
      const w = window.innerWidth, h = window.innerHeight;
      const dx = e.clientX - c.downX, dy = e.clientY - c.downY;
      if (!c.moved && dx * dx + dy * dy > 16) c.moved = true;
      if (!c.moved) return;
      e.preventDefault();
      c.tx = clamp(e.clientX - c.grabDX, c.w * 0.44, w - c.w * 0.44);
      c.ty = clamp(e.clientY - c.grabDY, c.h * 0.60 + 10, h - c.h * 0.36);
    }

    onPointerUp(e, cancelled) {
      const c = this.dragged;
      if (!c || e.pointerId !== c.pointerId) return;
      this.dragged = null;
      try { c.el.releasePointerCapture(e.pointerId); } catch (err) {}
      c.el.classList.remove('is-dragging');
      this.dom.loveScene.classList.remove('is-dragging');
      this.dom.slotEls.forEach((el) => el.classList.remove('is-near'));
      if (cancelled || !c.moved) {
        if (!cancelled) this._handleTap(c);
        else this._returnCharm(c, c.x, c.y, -1, true);
        return;
      }
      // 命中用拖拽的目标位置（tx/ty），而不是被阻尼滞后了一点点的视觉位置：
      // 快速甩到雪印再松手也能落定；磁吸仍然由视觉弹簧衔接。
      const near = this._nearestSlot(c.tx, c.ty, this.slotSize * 1.04);
      if (near === this.progress && c.correct === this.progress) {
        const s = this.slotCenters[this.progress];
        c.x = s.x; c.y = s.y;
        c.state = 'home';
        this.beginLock(c, this.progress);
      } else {
        this._returnCharm(c, c.tx, c.ty, near, false);
      }
    }

    onCharmClick(e, c) {
      // 指针来源的点击已在 pointerup 处理；这里只接键盘激活（Enter / Space）。
      if (e.detail > 0) return;
      if (this.mode !== 'love' || this.finalStarted || this.locking || this.dragged) return;
      if (c.state !== 'home') return;
      this._handleTap(c);
    }

    _handleTap(c) {
      if (c.state !== 'home' || this.finalStarted || this.locking) return;
      if (c.correct === this.progress) {
        const s = this.slotCenters[this.progress];
        this._spawnDust(c.x, c.y + c.h * 0.22, 4, 18);
        c.x = s.x; c.y = s.y;
        this.beginLock(c, this.progress);
      } else {
        c.el.classList.add('is-nudged');
        setTimeout(() => c.el.classList.remove('is-nudged'), 700);
        this._spawnDust(c.x, c.y + c.h * 0.32, 7, 26);
        this._audioSfx('wrong');
        const msg = c.correct < 0 ? S.HINTS.wrong : this._orderHint();
        this.setHint(msg, { tempMs: 1700 });
        this.dom.loveSr.textContent = msg;
      }
    }

    _nearestSlot(x, y, maxDist) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < this.slotCenters.length; i++) {
        const s = this.slotCenters[i];
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < bd) { bd = d; best = i; }
      }
      return bd <= maxDist ? best : -1;
    }

    _returnCharm(c, x, y, nearSlot, silent) {
      c.state = 'returning';
      c.vx = 0; c.vy = 0;
      c.el.classList.remove('is-dragging');
      c.el.classList.add('is-returning');
      if (!silent) {
        this._spawnDust(x, y, nearSlot >= 0 ? 12 : 6, nearSlot >= 0 ? 44 : 24);
        const msg = this._wrongHintFor(c, nearSlot);
        this.setHint(msg, { tempMs: 1800 });
        this.dom.loveSr.textContent = msg;
        this._audioSfx('wrong');
        if (nearSlot >= 0) {
          const sl = this.dom.slotEls[nearSlot];
          sl.classList.remove('is-broken'); void sl.offsetWidth; sl.classList.add('is-broken');
          setTimeout(() => sl.classList.remove('is-broken'), 720);
        }
      }
    }

    beginLock(c, idx) {
      if (c.state !== 'home' || this.progress !== idx || c.correct !== idx || this.locking || this.finalStarted) return;
      const s = this.slotCenters[idx];
      c.state = 'locking'; c.targetSlot = idx;
      c.tx = s.x; c.ty = s.y;
      c.vx = 0; c.vy = 0;
      c.el.classList.remove('is-nudged', 'is-returning');
      c.el.classList.add('is-locking');
      c.el.disabled = true;
      c.el.setAttribute('aria-disabled', 'true');
      c.el.tabIndex = -1;
      this.locking = true;
      this.dragged = null;
      this.progress = idx + 1;
      this.dom.slotEls.forEach((el) => el.classList.remove('is-near'));
      this._spawnDust(s.x, s.y - 2, 7 + idx * 2, 26);
      this._audioSfx('connect');
      this.dom.loveSr.textContent = S.SR.placed[idx] || '';
      if (idx < 2) {
        this.setHint(idx === 0 ? S.HINTS.after1 : S.HINTS.after2);
      } else {
        this._hintToken++;
        clearTimeout(this._hintTimer);
        this.dom.loveHint.classList.add('is-hidden');
      }
      this.refreshBoard();
      this.syncLinks(false);
    }

    _finishLock(c, idx) {
      if (c.state !== 'locking') return;
      const s = this.slotCenters[idx];
      c.state = 'placed'; c.targetSlot = idx;
      c.x = s.x; c.y = s.y; c.tx = s.x; c.ty = s.y; c.vx = 0; c.vy = 0;
      c.el.classList.remove('is-locking');
      c.el.classList.add('is-placed');
      this.locking = false;
      if (idx === 2 && !this.finalStarted) {
        this.startFinal();
      }
    }

    refreshBoard() {
      const done = this.finalStarted;
      this.dom.slotEls.forEach((el, i) => {
        el.classList.toggle('is-filled', i < this.progress);
        el.classList.toggle('is-next', !done && i === this.progress);
        if (done || i !== this.progress) el.classList.remove('is-near');
      });
    }

    syncLinks(instant) {
      const on = !this.finalStarted;
      for (let k = 0; k < this.dom.linkGroups.length; k++) {
        const g = this.dom.linkGroups[k];
        const active = on && this.progress >= k + 2 && this.slotCenters && this.slotCenters[k + 1];
        if (active) {
          const a = this.slotCenters[k], b = this.slotCenters[k + 1];
          const dx = b.x - a.x;
          const d = 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
            ' C ' + (a.x + dx * 0.28).toFixed(1) + ' ' + (a.y - 14).toFixed(1) + ', ' +
            (b.x - dx * 0.28).toFixed(1) + ' ' + (b.y - 14).toFixed(1) + ', ' +
            b.x.toFixed(1) + ' ' + b.y.toFixed(1);
          g.querySelectorAll('.link').forEach((p) => p.setAttribute('d', d));
          if (instant) {
            g.querySelectorAll('.link--base,.link--glow').forEach((p) => { p.style.transition = 'none'; p.style.strokeDashoffset = '0'; });
            void g.getBoundingClientRect();
            g.querySelectorAll('.link--base,.link--glow').forEach((p) => { p.style.transition = ''; p.style.strokeDashoffset = ''; });
          }
          g.classList.add('is-on');
        } else {
          g.classList.remove('is-on');
          if (!this.slotCenters || !on) g.querySelectorAll('.link').forEach((p) => p.removeAttribute('d'));
        }
      }
    }

    _spawnDust(x, y, count, spread) {
      if (!this.dom || !this.dom.loveScene) return;
      const R = Math.random;
      for (let i = 0; i < count; i++) {
        const el = document.createElement('span');
        el.className = 'puff';
        el.style.left = x.toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
        const ang = R() * TAU, dist = 12 + R() * spread;
        el.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
        el.style.setProperty('--dy', (Math.sin(ang) * dist - 7 - R() * 10).toFixed(1) + 'px');
        el.style.setProperty('--s', (2.2 + R() * 4.0).toFixed(1) + 'px');
        el.style.setProperty('--dur', (0.62 + R() * 0.42).toFixed(2) + 's');
        this.dom.loveScene.appendChild(el);
        setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1250);
      }
    }

    _audioSfx(kind) {
      if (this.audio && typeof this.audio.sfx === 'function') this.audio.sfx(kind);
    }

    // ------------------------------------------------------------- final line
    startFinal() {
      if (this.finalStarted) return;
      this.finalStarted = true; this.finale = true; this.locking = false; this.dragged = null;
      this._hintToken++; clearTimeout(this._hintTimer);
      const d = this.dom, sc = d.loveScene;
      this.setPhase('reveal');
      d.loveHint.classList.add('is-hidden');
      sc.classList.add('is-finale');
      document.body.classList.add('is-finale');
      sc.classList.remove('is-dragging');
      this.dom.slotEls.forEach((el) => { el.classList.remove('is-next', 'is-near', 'is-broken'); el.classList.add('is-filled', 'is-done'); });
      for (const g of d.linkGroups) g.classList.remove('is-on');

      const placed = S.ORDER.map((id) => this.charmsById[id]);
      const oldRects = placed.map((c) => c.el.getBoundingClientRect());
      // 多余的字灵在定格的同一刻悄悄退场，只留句子本身。
      for (const c of this.charms) {
        if (!placed.includes(c)) { c.el.classList.add('is-leaving'); c.el.disabled = true; }
      }
      d.finalLine.classList.add('is-visible');
      d.finalLine.classList.remove('is-static');
      d.finalLine.setAttribute('aria-hidden', 'true');
      const toRects = d.finalWords.map((el) => el.getBoundingClientRect());
      // 字灵先藏起来，FLIP 由定格句的三个词接手，位置连续不跳。
      placed.forEach((c) => { c.el.classList.add('is-hidden'); c.el.disabled = true; });
      d.loveHint.textContent = '';
      this._finalTimer(() => {
        for (const c of this.charms) {
          if (!placed.includes(c)) { c.el.classList.remove('is-leaving'); c.el.classList.add('is-hidden'); }
        }
      }, 1250);

      const baseDelay = 130, dur = 1040, stagger = 150;
      d.finalWords.forEach((el, i) => {
        const oldR = oldRects[i], toR = toRects[i];
        const dx = (oldR.left + oldR.width / 2) - (toR.left + toR.width / 2);
        const dy = (oldR.top + oldR.height / 2) - (toR.top + toR.height / 2);
        const s0 = clamp(oldR.width / Math.max(1, toR.width), 0.45, 2.2);
        el.style.opacity = '1';
        el.style.transformOrigin = '50% 50%';
        try {
          const anim = el.animate([
            { transform: 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px) scale(' + s0.toFixed(4) + ')', opacity: 1, offset: 0 },
            { transform: 'translate(' + (dx * 0.20).toFixed(2) + 'px,' + (dy * 0.20 - 8).toFixed(2) + 'px) scale(' + ((s0 + 1) * 0.5 + 0.035).toFixed(4) + ')', opacity: 1, offset: 0.62 },
            { transform: 'translate(0px,0px) scale(1)', opacity: 1, offset: 1 }
          ], { duration: dur, delay: baseDelay + i * stagger, easing: 'cubic-bezier(.2,.72,.2,1)', fill: 'both' });
          anim.finished.then(() => {
            if (this.finalStarted) { el.style.transform = 'none'; el.style.opacity = '1'; }
          }).catch(() => {});
        } catch (e) {
          el.style.transform = 'none'; el.style.opacity = '1';
        }
      });

      const commaAt = baseDelay + 2 * stagger + dur - 220;
      this._finalTimer(() => d.finalComma.classList.add('is-visible'), commaAt);
      const whisperAt = baseDelay + 2 * stagger + dur + 270;
      this._finalTimer(() => d.finalWhisper.classList.add('is-lighting'), whisperAt);
      this._finalTimer(() => {
        if (!this.finalStarted) return;
        this.setPhase('complete');
        d.finalLine.setAttribute('aria-hidden', 'false');
        d.loveFoot.classList.add('is-visible');
        d.loveSr.textContent = S.SR.complete;
        d.srLive.textContent = S.SR.complete;
        this._audioSfx('complete');
      }, whisperAt + 1280);
    }

    _finalTimer(fn, ms) {
      const id = setTimeout(() => {
        this._finalTimers = this._finalTimers.filter(x => x !== id);
        fn();
      }, ms);
      this._finalTimers.push(id);
    }
    clearFinalTimers() {
      for (const id of this._finalTimers) clearTimeout(id);
      this._finalTimers = [];
    }

    _renderLove(t, dt) {
      const d = this.dom;
      // 1) 物理：拖动阻尼 / 回位 / 落位弹簧（子步积分，移动端稳）。
      if (!this.finalStarted) {
        const steps = Math.max(1, Math.ceil(dt / 0.0167));
        const sdt = dt / steps;
        for (const c of this.charms) {
          if (c.state === 'drag') {
            const k = 1 - Math.exp(-dt * 19);
            c.x += (c.tx - c.x) * k;
            c.y += (c.ty - c.y) * k;
            // 轻微吸附：正确字靠近当前雪印时，被丝滑地牵过去一点。
            const s = this.slotCenters[this.progress];
            if (s && c.correct === this.progress && Math.hypot(c.tx - s.x, c.ty - s.y) < this.slotSize * 1.12) {
              const kk = 1 - Math.exp(-dt * 11);
              c.x += (s.x - c.x) * kk;
              c.y += (s.y - c.y) * kk;
            }
          } else if (c.state === 'locking' || c.state === 'returning') {
            const targetX = c.state === 'locking' ? c.tx : c.homeX;
            const targetY = c.state === 'locking' ? c.ty : c.homeY;
            const K = c.state === 'locking' ? 330 : 150;
            const D = c.state === 'locking' ? 28 : 18.5;
            for (let i = 0; i < steps; i++) {
              c.vx += ((targetX - c.x) * K - c.vx * D) * sdt;
              c.vy += ((targetY - c.y) * K - c.vy * D) * sdt;
              c.x += c.vx * sdt;
              c.y += c.vy * sdt;
            }
            if (c.state === 'locking') {
              if (Math.hypot(targetX - c.x, targetY - c.y) < 0.85 && Math.hypot(c.vx, c.vy) < 28) {
                this._finishLock(c, c.targetSlot);
              }
            } else if (Math.hypot(c.homeX - c.x, c.homeY - c.y) < 0.8 && Math.hypot(c.vx, c.vy) < 16) {
              c.state = 'home'; c.x = c.homeX; c.y = c.homeY; c.vx = 0; c.vy = 0;
              c.el.classList.remove('is-returning');
            }
          }
        }
      }

      // 2) 槽位的吸附提示（只在拖动对的那个字时亮起）。
      const expSlot = (!this.finalStarted && this.dragged && this.dragged.correct === this.progress) ? this.dom.slotEls[this.progress] : null;
      if (expSlot && this.dragged) {
        const s = this.slotCenters[this.progress];
        const near = Math.hypot(this.dragged.tx - s.x, this.dragged.ty - s.y) < this.slotSize * 1.12;
        expSlot.classList.toggle('is-near', near);
      } else {
        this.dom.slotEls.forEach((el) => el.classList.remove('is-near'));
      }

      // 3) 渲染字灵 + 冰丝线。
      for (const c of this.charms) {
        if (this.finalStarted) {
          if (this.threads[c.i]) { this.threads[c.i].glow.style.opacity = '0'; this.threads[c.i].line.style.opacity = '0'; }
          continue;
        }
        let x, y, rot, scale;
        if (c.state === 'home') {
          x = c.homeX + Math.sin(t * 0.46 + c.phase) * 2.3;
          y = c.homeY + Math.sin(t * 0.63 + c.phase * 1.72) * 2.9;
          rot = c.baseRot * 0.46 + Math.sin(t * 0.5 + c.phase) * 1.35;
          scale = 1;
        } else if (c.state === 'drag') {
          x = c.x; y = c.y;
          rot = c.baseRot * 0.25 + clamp((c.x - c.homeX) / 90, -4.5, 4.5);
          scale = 1.055;
        } else if (c.state === 'locking') {
          x = c.x; y = c.y;
          const s = this.slotCenters[c.targetSlot];
          const e = s ? clamp(1 - Math.hypot(s.x - c.x, s.y - c.y) / Math.max(1, this.slotSize * 2), 0, 1) : 1;
          rot = c.baseRot * 0.25 * (1 - e);
          scale = lerp(1.055, 1, e);
        } else if (c.state === 'placed') {
          x = c.x; y = c.y; rot = 0; scale = 1;
        } else { // returning
          x = c.x; y = c.y;
          rot = c.baseRot * 0.5 + c.vx * 0.024;
          scale = 1.012;
        }
        c.vxPos = x; c.vyPos = y;
        c.el.style.transform = 'translate3d(' + (x - c.w / 2).toFixed(2) + 'px,' + (y - c.h / 2).toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + scale.toFixed(3) + ')';
        const th = this.threads[c.i];
        if (th) {
          const visible = c.state !== 'locking' && c.state !== 'placed';
          const op = visible ? (c.state === 'drag' ? '1' : '0.9') : '0';
          if (th.line.style.opacity !== op) { th.line.style.opacity = op; th.glow.style.opacity = op; }
          if (visible) {
            const ax = c.homeX + Math.sin(t * 0.32 + c.phase * 2.1) * 3.2;
            const ay = -12;
            const bx = x;
            const by = y - c.h * 0.41;
            const dx = bx - ax, dy = by - ay;
            const dd = 'M ' + ax.toFixed(1) + ' ' + ay.toFixed(1) +
              ' C ' + (ax + dx * 0.07 + 8).toFixed(1) + ' ' + (ay + dy * 0.32).toFixed(1) + ', ' +
              (bx - dx * 0.055).toFixed(1) + ' ' + (ay + dy * 0.70).toFixed(1) + ', ' +
              bx.toFixed(1) + ' ' + by.toFixed(1);
            th.line.setAttribute('d', dd);
            th.glow.setAttribute('d', dd);
          }
        }
      }
    }

    onResize() {
      if (!this.snow) return;
      this.snow.resize();
      if (this.mode === 'miss') {
        if (this.letters) this.letters.resize();
        if (this.mound) this.mound.resize();
        this.setGuideY();
      } else if (this.mode === 'love') {
        if (this.dragged) this._abortDrag();
        this.layoutLove();
      }
    }

    _abortDrag() {
      const c = this.dragged;
      if (!c) return;
      this.dragged = null;
      try { c.el.releasePointerCapture(c.pointerId); } catch (e) {}
      c.el.classList.remove('is-dragging');
      c.state = 'returning'; c.vx = 0; c.vy = 0;
      c.el.classList.add('is-returning');
      this.dom.loveScene.classList.remove('is-dragging');
      this.dom.slotEls.forEach((el) => el.classList.remove('is-near'));
    }

    getLayerStats() {
      const o = {};
      if (this.snow) o.snow = Object.assign(this.snow.getCounts(), {
        intensity: +this.snow.intensity.toFixed(2), target: +this.snow.targetIntensity.toFixed(2),
        presence: +this.snow.presence.toFixed(2), dprBack: this.snow.dprBack, dprFront: this.snow.dprFront
      });
      if (this.letters) o.letters = Object.assign({}, this.letters.debug, { dpr: this.letters.dpr });
      if (this.mound) o.mound = this.mound.getDebug();
      if (this.audio) o.audio = Object.assign({}, this.audio.getState(), { debug: this.audio.debug });
      return o;
    }

    getState() {
      const base = {
    version: '4.1.0',
        demo: this.demo,
        preview: this.previewKey,
        mode: this.mode,
        tier: this.state.tier,
        word: this.mode === 'miss' ? (S.TIERS[this.state.tier] || {}).word : null,
        phase: this.state.phase,
        elapsed: +this.elapsed.toFixed(2),
        guideReady: !!this.state.guideReady,
        progress: this.progress,
        finale: !!this.finalStarted,
        hint: this.dom ? this.dom.loveHint.textContent : '',
        audio: this.audio ? this.audio.getState() : null
      };
      if (this.mode === 'miss' && this.timeline) base.timings = this.timeline;
      if (this.snow) base.snowCounts = this.snow.getCounts();
      return base;
    }

    updateDemoState(force) {
      if (!this.demo || !this.dom || !this.dom.demoState) return;
      const st = this.getState();
      const parts = [
        '模式 ' + (st.mode || '—') + (st.word ? ' · ' + st.word : ''),
        '阶段 ' + st.phase,
        't=' + st.elapsed.toFixed(1) + 's'
      ];
      if (st.mode === 'love') parts.push('已落定 ' + st.progress + '/3');
      if (st.mode === 'miss') parts.push('指引 ' + (st.guideReady ? '就绪' : (this._guideShown ? '浮现中' : '未到')));
      if (st.snowCounts) parts.push('雪粒 ' + st.snowCounts.total);
      if (this.audio) parts.push('雪声 ' + this.audio.getState().state);
      const prefix = this.previewKey ? '强制预览 [' + this.previewKey + '] · ' : '正式独立判定 · ';
      this.dom.demoState.textContent = prefix + parts.join(' ｜ ');
    }

    frame(now) {
      this.raf = requestAnimationFrame((n) => this.frame(n));
      const dtReal = clamp((now - this.lastFrame) / 1000, 0, 0.05);
      this.lastFrame = now;
      if (document.hidden || !this.mode) return;
      const dt = dtReal * this.speed;
      this.elapsed += dt;
      const t = this.elapsed;
      if (this.mode === 'miss') this._updateMiss(t);
      else this._renderLove(t, dt);
      this.snow.update(dt, t);
      this.snow.draw();
    }
  }

  // 三档雪境等概率随机取一个；只影响失败页的氛围，不是进度，也不是强制命中。
  function pickTier() {
    return Math.min(2, Math.floor(Math.random() * 3));
  }

  function start() {
    const begin = () => {
      const app = new SnowApp();
      app.boot().catch((err) => {
        // 任何启动异常都不应留下白屏：至少让场景可见，并把错误写进控制台。
        console.error('[SnowLetter v4] boot error', err);
        document.body.classList.add('is-ready');
        document.documentElement.classList.add('is-ready');
      });
    };
    // 有暗语门时，等输入正确的四位暗语（或同标签页已解锁）后再启动应用与声音。
    if (window.SnowGate && typeof window.SnowGate.whenUnlocked === 'function') {
      window.SnowGate.whenUnlocked(begin);
    } else {
      begin();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
