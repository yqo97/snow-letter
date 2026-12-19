/* 雪夜来信 · 总导演
   入口判定 / 三档失败页时间轴 / 中奖保底过渡 / 表白页拖拽与显现 / 验收台
*/
(function () {
  'use strict';

  const S = window.SNOW;
  const U = window.SnowUtil;
  const { clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, easeOutQuint } = U;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const NS = 'http://www.w3.org/2000/svg';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pad2 = (n) => String(n).padStart(2, '0');

  /* ---------------- safe local storage ---------------- */

  const memoryStore = new Map();
  const storage = {
    get(key) {
      try { return window.localStorage.getItem(key); } catch (e) { return memoryStore.has(key) ? memoryStore.get(key) : null; }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, value); } catch (e) { memoryStore.set(key, value); }
    },
    remove(key) {
      try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
      memoryStore.delete(key);
    }
  };

  /* ---------------- ice charm SVG foundry ---------------- */

  function snowStar(cx, cy, ro, ri, points) {
    const n = points || 6;
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 === 0 ? ro : ri;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return 'M' + pts.join(' L') + ' Z';
  }

  const SHAPES = {
    square: {
      vb: '0 0 200 220', cx: 100, top: 52,
      path: 'M62 52 H138 Q168 52 168 82 V166 Q168 196 138 196 H62 Q32 196 32 166 V82 Q32 52 62 52 Z',
      stars: [[100, 73, 6.2, 1.9], [100, 177, 4.4, 1.3]],
      sheen: 'M45 91 C47 72 62 62 82 60',
      lowlight: 'M155 176 C152 185 143 189 133 190',
      inner: { cx: 100, cy: 124, s: 0.9 },
      glint: { cx: 73, cy: 83, rx: 38, ry: 27, rot: -28 }
    },
    wide: {
      vb: '0 0 280 220', cx: 140, top: 54,
      path: 'M58 54 H222 Q256 54 256 88 V150 Q256 184 222 184 H58 Q24 184 24 150 V88 Q24 54 58 54 Z',
      stars: [[140, 75, 6.0, 1.9], [140, 165, 4.4, 1.3]],
      sheen: 'M40 94 C42 76 56 67 77 65',
      lowlight: 'M239 164 C236 174 227 178 217 179',
      inner: { cx: 140, cy: 119, s: 0.925 },
      glint: { cx: 86, cy: 82, rx: 54, ry: 24, rot: -18 }
    },
    heart: {
      vb: '0 0 220 232', cx: 110, top: 52,
      path: 'M110 204 C91 185 30 146 30 102 C30 69 54 52 80 52 C96 52 106 59 110 71 C114 59 124 52 140 52 C166 52 190 69 190 102 C190 146 129 185 110 204 Z',
      stars: [[110, 83, 5.0, 1.55], [110, 181, 4.2, 1.3]],
      sheen: 'M55 106 C57 83 74 66 93 63',
      lowlight: 'M164 136 C160 154 149 167 135 177',
      inner: { cx: 110, cy: 128, s: 0.88 },
      glint: { cx: 82, cy: 92, rx: 40, ry: 28, rot: -30 }
    },
    leaf: {
      vb: '0 0 200 236', cx: 100, top: 52,
      path: 'M100 52 C128 80 165 110 164 150 C163 186 128 204 100 214 C72 204 37 186 36 150 C35 110 72 80 100 52 Z',
      stars: [[100, 80, 5.0, 1.55], [100, 184, 4.0, 1.25]],
      sheen: 'M100 68 C81 86 60 107 52 132',
      lowlight: 'M147 146 C144 166 127 181 110 189',
      inner: { cx: 100, cy: 132, s: 0.86 },
      glint: { cx: 76, cy: 108, rx: 30, ry: 36, rot: 28 }
    },
    hex: {
      vb: '0 0 200 222', cx: 100, top: 52,
      path: 'M100 52 L158 84 Q164 87 164 94 V148 Q164 155 158 158 L100 190 L42 158 Q36 155 36 148 V94 Q36 87 42 84 Z',
      stars: [[100, 77, 6.0, 1.85], [100, 168, 4.3, 1.3]],
      sheen: 'M48 96 C52 84 62 78 74 74',
      lowlight: 'M152 156 C146 163 137 167 128 170',
      inner: { cx: 100, cy: 122, s: 0.9 },
      glint: { cx: 73, cy: 86, rx: 30, ry: 32, rot: -26 }
    },
    round: {
      vb: '0 0 220 224', cx: 110, top: 56,
      path: 'M110 56 a68 68 0 1 0 0.02 0 Z',
      stars: [[110, 82, 5.8, 1.8], [110, 169, 4.3, 1.3]],
      sheen: 'M58 116 C59 92 76 72 99 66',
      lowlight: 'M160 138 C157 156 146 169 132 177',
      inner: { cx: 110, cy: 123, s: 0.9 },
      glint: { cx: 84, cy: 90, rx: 36, ry: 32, rot: -30 }
    }
  };

  function makeBail(shape) {
    const cx = shape.cx, top = shape.top;
    return `
      <circle cx="${cx}" cy="26" r="8.2" fill="none" stroke="url(#sg-silver)" stroke-width="2.7"/>
      <circle cx="${cx}" cy="26" r="8.2" fill="none" stroke="rgba(255,255,255,.55)" stroke-width=".8" stroke-dasharray="11 9"/>
      <path d="M${cx - 6.4} 33 L${cx + 6.4} 33 L${cx + 9.6} ${top + 4} Q${cx} ${top + 8} ${cx - 9.6} ${top + 4} Z" fill="url(#sg-silver)" stroke="rgba(235,250,255,.6)" stroke-width=".8"/>
      <ellipse cx="${cx - 2.2}" cy="${top - 1}" rx="2.1" ry="1.2" fill="rgba(255,255,255,.8)"/>
    `;
  }

  function buildCharmSVG(cfg, shape) {
    const vb = shape.vb.split(' ').map(Number);
    const vw = vb[2], vh = vb[3];
    const clipId = 'clip-charm-' + cfg.id;
    const stars = shape.stars.map(([x, y, ro, ri]) => `<path d="${snowStar(x, y, ro, ri, 6)}" fill="rgba(248,253,255,.72)" stroke="rgba(255,255,255,.35)" stroke-width=".45"/>`).join('');
    const g = shape.glint;
    return `
    <svg class="charm__base" viewBox="${shape.vb}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs><clipPath id="${clipId}"><path d="${shape.path}"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <path d="${shape.path}" fill="url(#sg-ice)"/>
        <rect x="0" y="0" width="${vw}" height="${vh}" fill="url(#sg-depth)"/>
        <image href="assets/img/frost-noise.png" x="0" y="0" width="${vw}" height="${vh}" preserveAspectRatio="none" opacity=".72"/>
        <ellipse cx="${g.cx}" cy="${g.cy}" rx="${g.rx}" ry="${g.ry}" fill="url(#sg-sheen)" transform="rotate(${g.rot} ${g.cx} ${g.cy})"/>
        <path d="${shape.path}" transform="translate(${shape.inner.cx} ${shape.inner.cy}) scale(${shape.inner.s}) translate(${-shape.inner.cx} ${-shape.inner.cy})" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1"/>
        <path d="${shape.sheen}" fill="none" stroke="rgba(255,255,255,.68)" stroke-width="2" stroke-linecap="round"/>
        <path d="${shape.lowlight}" fill="none" stroke="rgba(232,248,255,.34)" stroke-width="1.2" stroke-linecap="round"/>
        <g>${stars}</g>
      </g>
      <path d="${shape.path}" fill="none" stroke="rgba(9,31,54,.3)" stroke-width="4.6" opacity=".65"/>
      <path d="${shape.path}" fill="none" stroke="url(#sg-edge)" stroke-width="1.7"/>
      ${makeBail(shape)}
    </svg>`;
  }

  function injectSvgDefs() {
    const defs = `
    <svg id="svg-defs" aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden">
      <defs>
        <linearGradient id="sg-ice" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#edfaff" stop-opacity=".94"/>
          <stop offset=".16" stop-color="#c4e6fa" stop-opacity=".84"/>
          <stop offset=".44" stop-color="#80b7dc" stop-opacity=".7"/>
          <stop offset=".68" stop-color="#a1d0ed" stop-opacity=".7"/>
          <stop offset="1" stop-color="#e6f6ff" stop-opacity=".92"/>
        </linearGradient>
        <linearGradient id="sg-depth" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff" stop-opacity=".34"/>
          <stop offset=".3" stop-color="#ffffff" stop-opacity="0"/>
          <stop offset=".72" stop-color="#0b2d4c" stop-opacity=".05"/>
          <stop offset="1" stop-color="#06213b" stop-opacity=".36"/>
        </linearGradient>
        <radialGradient id="sg-sheen" cx=".3" cy=".22" r=".8">
          <stop offset="0" stop-color="#ffffff" stop-opacity=".56"/>
          <stop offset=".35" stop-color="#ffffff" stop-opacity=".14"/>
          <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="sg-silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f9fdff"/>
          <stop offset=".25" stop-color="#a9c9df"/>
          <stop offset=".52" stop-color="#f2faff"/>
          <stop offset=".76" stop-color="#7697b2"/>
          <stop offset="1" stop-color="#e0f1fc"/>
        </linearGradient>
        <linearGradient id="sg-edge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff" stop-opacity=".98"/>
          <stop offset=".36" stop-color="#d6f0ff" stop-opacity=".55"/>
          <stop offset=".66" stop-color="#9bc9e7" stop-opacity=".24"/>
          <stop offset="1" stop-color="#f8feff" stop-opacity=".95"/>
        </linearGradient>
      </defs>
    </svg>`;
    document.body.insertAdjacentHTML('beforeend', defs);
  }

  /* ---------------- App ---------------- */

  class SnowApp {
    constructor() {
      this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.state = {
        view: 'boot', phase: 'boot', tier: 0, reason: null,
        timeline: 0, successT: 0
      };
      this.sceneToken = 0;
      this.busy = false;
      this.ctaBusy = false;
      this.interactive = false;
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.progress = 0;
      this.lockBusy = false;
      this.draggedCharm = null;
      this.dragPointer = null;
      this.timers = new Set();
      this.timeline = null;
      this.swayTime = 0;
      this.phaseTime = 0;
      this.lastFrame = 0;
      this.currentT = 0;
      this.bgKind = '';
      this.bgWaiters = {};
      this.bgToken = 0;
      this._hintEpoch = 0;
      this.snapFx = null;
      this._bound = {};

      this.cacheDom();
      injectSvgDefs();
      this.audio = new window.SnowAudio.AudioDirector();
      this.fx = new window.SnowFX.EffectsStage(this.dom.fxCanvas);
      this.mound = new window.SnowMound.MoundRenderer(this.dom.pileCanvas, this.dom.pileAnchor);
      this.letterFX = new window.SnowLetters.LetterFX(this.dom.letterCanvas);
      this.trFX = new window.SnowTransition.TransitionFX(this.dom.transitionCanvas);

      this.buildCharms();
      this.bindGlobal();
      this.audio.attach((state) => this.updateSoundUI(state));
    }

    cacheDom() {
      const d = this.dom = {};
      d.app = $('#app');
      d.bgLayer = $('#bg-layer');
      d.bgPortrait = $('#bg-portrait');
      d.bgLandscape = $('#bg-landscape');
      d.fxCanvas = $('#fx-canvas');
      d.topbar = $('#topbar');
      d.soundBtn = $('#sound-btn');
      d.soundLabel = $('#sound-label');
      d.stageRoot = $('#stage-root');
      d.missScene = $('#miss-scene');
      d.successScene = $('#success-scene');
      d.letterCanvas = $('#letter-canvas');
      d.pileCanvas = $('#pile-canvas');
      d.pileAnchor = $('#pile-anchor');
      d.ctaWrap = $('#cta-wrap');
      d.refreshCta = $('#refresh-cta');
      d.ctaText = $('#cta-text');
      d.ctaFoot = $('#cta-foot');
      d.threads = $('#threads');
      d.threadPaths = $('#thread-paths');
      d.threadSparks = $('#thread-sparks');
      d.loveStage = $('#love-stage');
      d.anchorEls = $$('.anchor', d.successScene);
      d.connectorEls = $$('.connector', d.successScene);
      d.charmLayer = $('#charm-layer');
      d.loveHint = $('#love-hint');
      d.loveFinal = $('#love-final');
      d.loveComma = $('#love-comma');
      d.loveWhisper = $('#love-whisper');
      d.whisperChars = $$('.whisper-char', d.loveWhisper);
      d.loveFooter = $('#love-footer');
      d.replayBtn = $('#replay-btn');
      d.veil = $('#veil');
      d.transitionEl = $('#transition');
      d.transitionCanvas = $('#transition-canvas');
      d.demoRoot = $('#demo-root');
      d.demoFab = $('#demo-fab');
      d.demoPanel = $('#demo-panel');
      d.demoState = $('#demo-state');
      d.srLive = $('#sr-live');
    }

    async boot() {
      this.bindUI();
      const demo = /[?&]demo=1(?:&|$)/.test(location.search) || new URLSearchParams(location.search).get('demo') === '1';
      this.demoMode = demo;
      if (demo) this.setupDemo();

      this.audio.attach((state) => this.updateSoundUI(state));
      const manifestPromise = this.audio.init().catch(() => null);
      const fontsPromise = this.waitForFonts();
      await Promise.all([manifestPromise, fontsPromise]);
      this.applyManifest();
      this.preloadAssets();
      this.lastFrame = performance.now();
      this._frameBound = this._frame.bind(this);
      this.rafId = requestAnimationFrame(this._frameBound);
      this.enterInitial();
    }

    waitForFonts() {
      if (!document.fonts || !document.fonts.load) return Promise.resolve();
      const loads = [];
      try {
        loads.push(document.fonts.load('600 64px "Cormorant Garamond"', 'NOT YET CLOSER ALMOST ABC'));
        loads.push(document.fonts.load('500 24px "Cormorant Garamond"', 'SNOW LETTER'));
        loads.push(document.fonts.load('400 16px "Noto Serif SC"', '我喜欢你仅可见'));
        loads.push(document.fonts.load('600 16px "Noto Serif SC"', '我喜欢你仅可见'));
        loads.push(document.fonts.load('400 48px "Ma Shan Zheng"', '仅你可见'));
      } catch (e) { /* ignore */ }
      return Promise.race([Promise.all(loads).catch(() => {}), sleep(1600)]);
    }

    applyManifest() {
      this.M = this.audio.manifest ? this.audio.manifest.tracks : S.FALLBACK_MANIFEST.tracks;
    }

    preloadAssets() {
      // Warm the success background + finale track while the first scene plays.
      ['assets/img/bg-love-portrait.webp', 'assets/img/bg-love-landscape.webp'].forEach((src) => {
        const i = new Image(); i.decoding = 'async'; i.src = src;
      });
    }

    /* ----- timers ----- */
    later(fn, ms) {
      const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
      this.timers.add(id);
      return id;
    }
    clearTimers() {
      for (const id of this.timers) clearTimeout(id);
      this.timers.clear();
    }

    /* ----- storage / entry ----- */
    readMiss() {
      const raw = storage.get(S.KEYS.miss);
      const n = parseInt(raw == null ? '0' : raw, 10);
      return clamp(Number.isFinite(n) ? n : 0, 0, 3);
    }
    readReached() { return storage.get(S.KEYS.reached) === 'true'; }
    readDone() { return storage.get(S.KEYS.done) === 'true'; }

    enterInitial() {
      if (this.readReached()) {
        const done = this.readDone();
        return this.showSuccessDirect({ done, covered: true });
      }
      const miss = this.readMiss();
      if (miss >= 3) return this.beginSuccessFlow('guaranteed', { covered: true });
      if (Math.random() < S.PROBABILITY) return this.beginSuccessFlow('random', { covered: true });
      const next = Math.min(3, miss + 1);
      storage.set(S.KEYS.miss, String(next));
      return this.startMiss(next, { covered: true });
    }

    async enterAfterCta() {
      const miss = this.readMiss();
      if (miss >= 3) return this.beginSuccessFlow('guaranteed', { covered: true });
      if (Math.random() < S.PROBABILITY) return this.beginSuccessFlow('random', { covered: true });
      const next = Math.min(3, miss + 1);
      storage.set(S.KEYS.miss, String(next));
      return this.startMiss(next, { covered: true });
    }

    /* ----- background ----- */
    loadBgImage(el, src, maxWait) {
      return new Promise((resolve) => {
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          el.onload = null; el.onerror = null;
          if (ok) {
            el.classList.add('is-loaded');
            resolve(true);
          } else {
            el.classList.remove('is-loaded');
            resolve(false);
          }
        };
        el.classList.remove('is-loaded');
        el.dataset.src = src;
        el.onload = () => finish(true);
        el.onerror = () => finish(false);
        el.src = src;
        setTimeout(() => {
          // Don't cancel onload: on slow networks the image may still paint
          // once it arrives; we just stop waiting for it before entering.
          if (!settled) {
            settled = true;
            resolve(el.complete && el.naturalWidth > 0);
          }
        }, maxWait || 1200);
      });
    }

    async setBackground(kind, maxWait) {
      if (this.bgKind === kind && this.dom.bgPortrait.classList.contains('is-loaded') && this.dom.bgLandscape.classList.contains('is-loaded')) return true;
      this.bgKind = kind;
      document.body.dataset.kind = kind;
      const p = this.loadBgImage(this.dom.bgPortrait, `assets/img/bg-${kind}-portrait.webp`, maxWait || 1200);
      const l = this.loadBgImage(this.dom.bgLandscape, `assets/img/bg-${kind}-landscape.webp`, maxWait || 1200);
      await Promise.race([Promise.all([p, l]), sleep((maxWait || 1200) + 80)]);
      return true;
    }

    /* ----- veil ----- */
    async coverVeil(ms) {
      this.dom.veil.classList.add('is-covering');
      await sleep(ms == null ? 420 : ms);
    }
    uncoverVeil() { this.dom.veil.classList.remove('is-covering'); }

    /* =====================================================================
       MISS SCENE
       ===================================================================== */

    async startMiss(tier, opts) {
      opts = opts || {};
      const token = ++this.sceneToken;
      this.clearTimers();
      this.cancelDrag();
      this.interactive = false;
      this.busy = true;
      this.ctaBusy = false;
      this.draggedCharm = null;
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.state.view = 'idle';
      this.state.phase = 'loading';
      if (!opts.covered) {
        await this.coverVeil(S.TIMELINE.veilIn * 1000);
        if (token !== this.sceneToken) return;
      }
      await Promise.all([
        this.mound.prepare(tier).catch(() => null),
        this.setBackground('miss', 1150).catch(() => null)
      ]);
      if (token !== this.sceneToken) return;

      this.letterFX.stop();
      this.trFX.stop();
      this.audio.stopCue(0.12);
      this.prepareMissDOM(tier);
      this.dom.missScene.hidden = false;
      this.dom.successScene.hidden = true;
      this.dom.transitionEl.hidden = true;
      this.dom.transitionEl.classList.remove('is-leaving', 'is-blooming', 'is-strong');
      this.fx.begin('miss', tier, this.reduced);
      this.letterFX.init(tier, this.reduced);
      this.mound.setState({ grow: 0, alpha: 0, charge: 0, melt: 0, pulse: 0, shakeX: 0, shakeY: 0, visible: false });
      this.mound.clear();
      this.timeline = this.buildTierTimeline(tier);
      this.sceneStartPerf = performance.now();
      this.lastFrame = this.sceneStartPerf;
      this.lastEdgeEmit = -1;
      this.burstFired = false;
      this.ctaShown = false;
      this.afterglowOn = false;
      this.state.view = 'miss';
      this.state.phase = 'playing';
      this.state.tier = tier;
      this.state.timeline = 0;
      document.body.dataset.view = 'miss';
      document.body.dataset.kind = 'miss';

      this.audio.seekTimeline(0);
      this.audio.setCue('tier' + tier, {
        startAt: S.TIMELINE.musicIn, fadeIn: 0.32, restart: true, crossfade: 0.35
      });
      this.audio.tick(0);
      this.srAnnounce(S.SR.miss[tier]);
      this.updateDemoState();
      // let the scene render one frame under the veil, then fade it away
      requestAnimationFrame(() => {
        if (token !== this.sceneToken) return;
        this.uncoverVeil();
        this.busy = false;
        this.ctaBusy = false;
      });
    }

    buildTierTimeline(tier) {
      const track = this.M['tier' + tier] || S.FALLBACK_MANIFEST.tracks['tier' + tier];
      const drop = S.TIMELINE.musicIn + (track.drop != null ? track.drop : 12);
      return {
        drop,
        growEnd: Math.max(S.TIMELINE.pileStart + 2.0, drop - S.TIMELINE.growLead),
        chargeStart: drop - S.TIMELINE.chargeLead,
        ctaAt: drop + (S.TIMELINE.ctaDelay[tier] || 2.0)
      };
    }

    prepareMissDOM(tier) {
      const cfg = S.TIERS[tier];
      this.dom.missScene.dataset.tier = String(tier);
      this.dom.missScene.classList.remove('is-afterglow', 'is-bursting');
      this.dom.ctaWrap.dataset.tier = String(tier);
      this.dom.ctaWrap.classList.remove('is-visible', 'is-leaving');
      this.dom.ctaText.textContent = cfg.cta;
      this.dom.ctaFoot.textContent = cfg.en;
      this.dom.refreshCta.tabIndex = -1;
      this.dom.refreshCta.disabled = false;
      this.dom.missScene.hidden = false;
      this.dom.ctaWrap.style.pointerEvents = '';
    }

    frameMiss(now, dt) {
      const tier = this.state.tier;
      const T = S.TIMELINE;
      const tl = this.timeline;
      const cfg = S.TIERS[tier].burst;
      const t = (now - this.sceneStartPerf) / 1000;
      this.currentT = t;
      this.state.timeline = t;

      // letters / word / stardust
      this.letterFX.draw(t);

      // mound envelope
      let grow = 0;
      if (t >= T.pileStart) grow = clamp((t - T.pileStart) / (tl.growEnd - T.pileStart), 0, 1);
      let charge = 0, melt = 0, pulse = 0, shakeX = 0, shakeY = 0;
      if (t >= tl.chargeStart) {
        const cp = clamp((t - tl.chargeStart) / Math.max(0.2, tl.drop - tl.chargeStart), 0, 1);
        charge = cp;
        pulse = 0.5 + 0.5 * Math.sin((t - tl.chargeStart) * (tier === 3 ? 12.5 : 8.8));
        if (!this.reduced) {
          const ramp = 0.18 + 0.82 * cp * cp;
          shakeX = Math.sin(t * 46.5) * cfg.shake * ramp;
          shakeY = Math.sin(t * 59.0 + 1.1) * cfg.shake * 0.62 * ramp + Math.sin(t * 2.7) * (tier === 3 ? 2.0 : 1.1) * cp;
        }
      }
      if (t >= tl.drop) {
        const since = t - tl.drop;
        melt = clamp(since / cfg.meltDur, 0, 1);
        charge = Math.max(0, 1 - since / 0.32) * 0.92;
        const keep = Math.max(0, 1 - since / 0.28);
        shakeX *= keep; shakeY *= keep;
        if (!this.burstFired) {
          this.burstFired = true;
          const rect = this.mound.getDisplayRect();
          this.fx.burst(t, {
            tier,
            rect,
            samples: this.mound.getSamples(),
            baseY: Math.min(rect.baseY, rect.y + rect.h - 2)
          });
          this.audio.sfxMelt(tier);
          this.dom.missScene.classList.add('is-bursting');
        }
      }
      const pileAlpha = t >= T.pileStart ? smoothstep(0, 0.14, grow) : 0;
      const pileVisible = t >= T.pileStart && melt < 1;
      this.mound.setState({
        grow, alpha: pileAlpha, charge, melt, pulse: clamp(pulse, 0, 1),
        shakeX, shakeY, visible: pileVisible
      });
      this.mound.render(t);

      // snow density: none before dissolve; ramps; surges at drop
      let snow = 0;
      if (t >= T.dissolveStart) snow = easeOutCubic(clamp((t - T.dissolveStart) / 2.85, 0, 1));
      if (t >= tl.chargeStart && t < tl.drop) snow = 0.9 + 0.14 * charge;
      if (t >= tl.drop) snow = tier === 3 ? 1.55 : tier === 2 ? 1.24 : 1.04;
      this.fx.setSnow(snow);

      // charge: flakes peel off the edges
      if (t >= tl.chargeStart && t < tl.drop) {
        if (this.lastEdgeEmit < 0 || t - this.lastEdgeEmit > 0.07) {
          this.lastEdgeEmit = t;
          this.fx.emitEdge(t, this.mound.getDisplayRect(), this.mound.getSamples(), charge);
        }
      }
      this.fx.update(dt, t);
      this.fx.draw(t);

      if (!this.ctaShown && t >= tl.ctaAt) {
        this.ctaShown = true;
        this.dom.missScene.classList.add('is-afterglow');
        this.dom.ctaWrap.classList.add('is-visible');
        this.dom.refreshCta.tabIndex = 0;
        this.srAnnounce(`${S.SR.snowFalls} ${S.TIERS[tier].cta}。`);
        this.updateDemoState();
      }

      this.audio.tick(t);
    }

    async nextEntry() {
      if (this.ctaBusy || this.state.view !== 'miss' || !this.ctaShown) return;
      this.ctaBusy = true;
      this.interactive = false;
      this.audio.sfxChime(0);
      this.dom.refreshCta.tabIndex = -1;
      this.dom.ctaWrap.classList.add('is-leaving');
      const token = ++this.sceneToken;
      await this.coverVeil(S.TIMELINE.veilOut * 1000);
      if (token !== this.sceneToken) return;
      this.state.view = 'idle';
      this.state.phase = 'between';
      await this.enterAfterCta();
    }

    /* =====================================================================
       SUCCESS TRANSITION
       ===================================================================== */

    async beginSuccessFlow(reason, opts) {
      opts = opts || {};
      const token = ++this.sceneToken;
      this.clearTimers();
      this.cancelDrag();
      this.interactive = false;
      this.busy = true;
      this.ctaBusy = false;
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.progress = 0;
      this.lockBusy = false;
      this.state.view = 'idle';
      this.state.phase = 'loading';
      storage.set(S.KEYS.reached, 'true');
      storage.set(S.KEYS.miss, '0');
      storage.remove(S.KEYS.done);

      if (!opts.covered) {
        await this.coverVeil(S.TIMELINE.veilIn * 1000);
        if (token !== this.sceneToken) return;
      }
      this.letterFX.stop();
      this.mound.setState({ visible: false });
      this.mound.clear();
      this.fx.stop();
      this.trFX.stop();
      this.audio.stopCue(0.15);
      await this.setBackground('love', 1200);
      if (token !== this.sceneToken) return;

      // Success page sits just under the opaque transition overlay.
      this.dom.missScene.hidden = true;
      this.dom.successScene.hidden = false;
      this.dom.transitionEl.hidden = false;
      this.dom.transitionEl.classList.remove('is-leaving', 'is-blooming');
      this.dom.transitionEl.classList.toggle('is-strong', reason === 'guaranteed');
      this.dom.transitionEl.setAttribute('aria-hidden', 'true');

      this.prepareSuccessDOM({ final: false });
      this.fx.begin('love', 3, this.reduced);
      this.fx.setSnow(0.7);

      const tr = this.M.arrival || S.FALLBACK_MANIFEST.tracks.arrival;
      const bloom = typeof tr.bloom === 'number' && tr.bloom > 1.5 ? tr.bloom : 3.3;
      this.transitionBloom = bloom;
      this.trFX.init({ reason, bloom, hush: tr.hush, reduced: this.reduced });
      this.state.view = 'transition';
      this.state.phase = 'transition';
      this.state.reason = reason;
      this.state.tier = 0;
      this.state.successT = 0;
      this.successStartPerf = performance.now();
      this.lastFrame = this.successStartPerf;
      this.revealStarted = false;
      this.transitionFinished = false;
      this.revealRunning = false;
      document.body.dataset.view = 'transition';
      document.body.dataset.kind = 'love';

      this.audio.seekTimeline(0);
      this.audio.setCue('arrival', { startAt: 0, fadeIn: 0.34, restart: true, crossfade: 0.55 });
      this.audio.preload('finale');
      this.audio.tick(0);
      this.uncoverVeil();
      this.updateDemoState();
      return true;
    }

    revealSuccessAtBloom() {
      this.dom.successScene.classList.add('is-ready');
      this.layoutSuccess(false);
      this.swayTime = 0;
    }

    frameTransition(now, dt) {
      const st = (now - this.successStartPerf) / 1000;
      this.currentT = st;
      this.state.successT = st;
      this.state.timeline = st;
      this.swayTime += dt;

      this.fx.setSnow(1);
      this.fx.update(dt, st);
      this.fx.draw(st);
      this.trFX.draw(st);
      this.audio.tick(st);
      if (this.charms) this.updateCharms(now, dt);

      const bloom = this.transitionBloom;
      if (!this.revealStarted && st >= bloom) {
        this.revealStarted = true;
        this.dom.transitionEl.classList.add('is-leaving');
        this.dom.transitionEl.classList.add('is-blooming');
        this.revealSuccessAtBloom();
      }
      if (st >= bloom + 1.06 && !this.transitionFinished) {
        this.transitionFinished = true;
        this.dom.transitionEl.hidden = true;
        this.dom.transitionEl.classList.remove('is-leaving', 'is-blooming', 'is-strong');
        this.trFX.stop();
        this.state.view = 'success';
        this.state.phase = 'puzzle';
        this.state.timeline = st;
        document.body.dataset.view = 'success';
        this.interactive = true;
        this.busy = false;
        this.setCharmsFocusable(true);
        this.srAnnounce(S.SR.success);
        this.updateDemoState();
        const token = this.sceneToken;
        this.later(() => {
          if (token === this.sceneToken && this.state.view === 'success' && !this.finalRunning && this.progress === 0) this.showInitialHint();
        }, 520);
      }
    }

    /* =====================================================================
       SUCCESS PAGE
       ===================================================================== */

    async showSuccessDirect(opts) {
      opts = opts || {};
      const token = ++this.sceneToken;
      this.clearTimers();
      this.cancelDrag();
      this.interactive = false;
      this.busy = true;
      this.ctaBusy = false;
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.progress = 0;
      this.lockBusy = false;
      this.state.view = 'idle';
      this.state.phase = 'loading';
      if (!opts.covered) {
        await this.coverVeil(S.TIMELINE.veilIn * 1000);
        if (token !== this.sceneToken) return;
      }
      this.letterFX.stop();
      this.mound.setState({ visible: false });
      this.mound.clear();
      this.fx.stop();
      this.trFX.stop();
      this.audio.stopCue(0.12);
      await this.setBackground('love', 1200);
      if (token !== this.sceneToken) return;

      this.dom.missScene.hidden = true;
      this.dom.transitionEl.hidden = true;
      this.dom.transitionEl.classList.remove('is-leaving', 'is-blooming', 'is-strong');
      this.dom.successScene.hidden = false;
      this.fx.begin('love', 3, this.reduced);
      this.fx.setSnow(1);
      const final = !!opts.done;
      this.prepareSuccessDOM({ final });
      this.dom.successScene.classList.add('is-ready');
      if (final) this.dom.successScene.classList.add('is-complete');
      document.body.dataset.view = 'success';
      document.body.dataset.kind = 'love';
      this.state.view = 'success';
      this.state.tier = 0;
      this.state.successT = 0;
      this.state.timeline = 0;
      this.state.phase = final ? 'complete' : 'puzzle';
      this.successStartPerf = performance.now();
      this.lastFrame = this.successStartPerf;
      this.swayTime = 0;
      this.busy = false;

      this.audio.seekTimeline(0);
      this.audio.setCue(final ? 'finale' : 'arrival', { startAt: 0, fadeIn: 0.42, restart: true, crossfade: 0.3 });
      if (!final) this.audio.preload('finale');
      this.audio.tick(0);

      this.updateDemoState();
      requestAnimationFrame(() => {
        if (token !== this.sceneToken) return;
        this.uncoverVeil();
      });
      if (final) {
        this.finalRunning = true;
        this.finalComplete = true;
        this.finalStage = 3;
        this.interactive = false;
        this.srAnnounce(S.SR.complete);
      } else {
        this.interactive = true;
        this.setCharmsFocusable(true);
        this.srAnnounce(S.SR.success);
        this.later(() => {
          if (token === this.sceneToken && this.state.view === 'success' && !this.finalRunning && this.progress === 0) this.showInitialHint();
        }, 650);
      }
    }

    prepareSuccessDOM(opts) {
      const final = !!(opts && opts.final);
      this.clearTimers();
      this.cancelDrag();
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.progress = 0;
      this.lockBusy = false;
      this.interactive = false;
      this._hintEpoch++;
      this.state.phase = 'idle';
      this.dom.successScene.classList.remove('is-ready', 'is-revealing', 'is-complete', 'is-bursting');
      this.hideHint(true);
      this.dom.loveComma.classList.remove('is-on');
      this.dom.loveWhisper.classList.remove('is-on');
      this.dom.whisperChars.forEach((el) => { el.classList.remove('is-on'); el.style.transitionDelay = ''; });
      this.dom.loveFooter.classList.remove('is-on');
      this.dom.replayBtn.classList.remove('is-on');
      this.dom.replayBtn.hidden = true;
      this.dom.replayBtn.tabIndex = -1;
      this.dom.charmLayer.classList.remove('is-frozen');
      this.dom.connectorEls.forEach((el) => el.classList.remove('is-on', 'is-growing'));
      this.dom.anchorEls.forEach((el) => el.classList.remove('is-active', 'is-over', 'is-done', 'is-refusing'));
      if (this.snapFx) { this.snapFx.el.remove(); this.snapFx = null; }

      this.charms.forEach((ch) => {
        ch.mode = 'home';
        ch.anim = null;
        ch.rot = 0;
        ch.el.disabled = false;
        ch.el.classList.remove('is-dragging', 'is-returning', 'is-locking', 'is-placed', 'is-lit', 'is-lit-strong');
        ch.el.removeAttribute('aria-disabled');
        ch.el.tabIndex = -1;
        if (ch.mainPath) ch.mainPath.setAttribute('class', 'thread');
        if (ch.softPath) ch.softPath.setAttribute('class', 'thread thread--soft');
        if (ch.spark) ch.spark.classList.remove('is-on');
      });

      // scene must be visible to measure widths/anchors
      this.measureCharms();
      this.layoutSuccess(true);

      if (final) {
        const anchors = this.getAnchorCenters();
        const ids = S.ORDER;
        for (let i = 0; i < 3; i++) {
          const ch = this.charmById(ids[i]);
          ch.mode = 'placed';
          ch.x = anchors[i].x; ch.y = anchors[i].y; ch.rot = 0;
          ch.el.classList.add('is-placed', 'is-lit');
          ch.el.disabled = true;
          ch.el.tabIndex = -1;
          ch.el.setAttribute('aria-disabled', 'true');
          if (ch.mainPath) ch.mainPath.setAttribute('class', 'thread is-locked is-lit');
          if (ch.softPath) ch.softPath.setAttribute('class', 'thread thread--soft is-lit');
          this.dom.anchorEls[i].classList.add('is-done');
        }
        this.progress = 3;
        this.dom.connectorEls.forEach((el) => el.classList.add('is-on'));
        this.dom.loveComma.classList.add('is-on');
        this.dom.whisperChars.forEach((el) => el.classList.add('is-on'));
        this.dom.loveWhisper.classList.add('is-on');
        this.dom.loveFooter.classList.add('is-on');
        this.dom.replayBtn.hidden = false;
        this.dom.replayBtn.classList.add('is-on');
        this.dom.replayBtn.tabIndex = 0;
        this.finalRunning = true;
        this.finalComplete = true;
        this.finalStage = 3;
        this.state.phase = 'complete';
        this.positionComma();
        this.applyAllTransforms();
        this.updateThreads();
      } else {
        this.dom.anchorEls[0].classList.add('is-active');
        this.updateConnectors();
      }
    }

    measureCharms() {
      this.charms.forEach((ch) => {
        ch.width = ch.el.offsetWidth || 68;
        ch.height = ch.el.offsetHeight || 74;
      });
    }

    chooseLayout() {
      const vw = window.innerWidth, vh = window.innerHeight;
      if (vh < 620 && vw > vh) return S.LAYOUTS.compact;
      if (vw >= 760 && vh >= 560) return S.LAYOUTS.desktop;
      return S.LAYOUTS.portrait;
    }

    layoutSuccess(resetHome) {
      if (!this.charms) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      this.dom.threads.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      const layout = this.chooseLayout();
      this.measureCharms();
      this.charms.forEach((ch, i) => {
        ch.homeX = layout[i % 6][0] * vw;
        ch.homeY = layout[i % 6][1] * vh;
        if (resetHome && ch.mode !== 'dragging') {
          ch.x = ch.homeX; ch.y = ch.homeY; ch.rot = 0;
        }
      });
      const anchors = this.getAnchorCenters();
      this.anchorCenters = anchors;
      if (anchors.length === 3) {
        this.charms.forEach((ch) => {
          if (ch.mode === 'placed' || ch.mode === 'locking') {
            const idx = ch.cfg.correct;
            if (idx >= 0 && anchors[idx]) {
              ch.x = anchors[idx].x; ch.y = anchors[idx].y;
              if (ch.mode === 'placed') ch.rot = 0;
            }
          }
        });
      }
      this.positionComma();
      this.applyAllTransforms();
      this.updateThreads();
    }

    applyAllTransforms() {
      this.charms.forEach((ch) => {
        if (!ch.width) return;
        ch.el.style.transform = `translate3d(${(ch.x - ch.width / 2).toFixed(2)}px, ${(ch.y - ch.height / 2).toFixed(2)}px, 0) rotate(${(ch.rot || 0).toFixed(2)}deg)`;
      });
    }

    positionComma() {
      if (!this.dom.loveComma || !this.dom.anchorEls.length) return;
      const idx = 2;
      let ax = 0, ay = 0;
      const ch = this.charmById(S.ORDER[idx]);
      const anchors = this.anchorCenters && this.anchorCenters.length === 3 ? this.anchorCenters : this.getAnchorCenters();
      ax = anchors[idx] ? anchors[idx].x : window.innerWidth * 0.81;
      ay = anchors[idx] ? anchors[idx].y : window.innerHeight * 0.64;
      const cw = this.dom.loveComma.offsetWidth || 22;
      const chw = ch && ch.width ? ch.width : 72;
      let left = ax + chw / 2 + 7 + cw / 2;
      const maxLeft = window.innerWidth - cw / 2 - 8;
      if (left > maxLeft) left = maxLeft;
      this.dom.loveComma.style.left = `${left.toFixed(1)}px`;
      this.dom.loveComma.style.top = `${(ay + 3).toFixed(1)}px`;
    }

    getAnchorCenters() {
      return this.dom.anchorEls.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    }

    getTotalProgress() { return this.progress; }

    /* ----- hints ----- */
    showHint(text, gentle) {
      const el = this.dom.loveHint;
      el.textContent = text;
      el.classList.toggle('is-gentle', !!gentle);
      el.classList.add('is-on');
    }
    hideHint(immediate) {
      const el = this.dom.loveHint;
      el.classList.remove('is-on', 'is-gentle');
      if (immediate) el.textContent = '';
    }
    showInitialHint() {
      if (!this.interactive || this.finalRunning) return;
      if (this.progress === 0) this.showHint(S.HINTS.start);
      else if (this.progress === 1) this.showHint(S.HINTS.after1);
      else if (this.progress === 2) this.showHint(S.HINTS.after2);
    }
    currentHint() {
      return [S.HINTS.start, S.HINTS.after1, S.HINTS.after2][this.progress] || '';
    }

    /* ----- little particles for wrong drop ----- */
    emitSoftPuff(x, y, size) {
      if (this.fx && this.fx.mode !== 'idle') this.fx.emitPuff(this.currentT, x, y, size);
    }

    showSnapThread(from, to, now) {
      if (this.snapFx) this.snapFx.el.remove();
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('class', 'thread-snap');
      el.setAttribute('fill', 'none');
      this.dom.threads.appendChild(el);
      this.snapFx = { el, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, start: now, dur: 640 };
    }

    updateSnapFx(now) {
      if (!this.snapFx) return;
      const sf = this.snapFx;
      const u = clamp((now - sf.start) / sf.dur, 0, 1);
      if (u >= 1) { sf.el.remove(); this.snapFx = null; return; }
      const from = sf.from, to = sf.to;
      const dx = to.x - from.x, dy = to.y - from.y;
      const midX = (from.x + to.x) / 2 + dx * 0.06;
      const midY = (from.y + to.y) / 2 + Math.min(42, 16 + Math.hypot(dx, dy) * 0.07);
      const e = easeInOutCubic(clamp((u - 0.16) / 0.78, 0, 1));
      const gapK = 1 - 0.76 * e;
      const lx = lerp(from.x, midX, gapK) + dx * 0.02 * e;
      const ly = lerp(from.y, midY, gapK) + 20 * e * e;
      const rx = lerp(to.x, midX, gapK) - dx * 0.02 * e;
      const ry = lerp(to.y, midY, gapK) + 16 * e * e;
      const c1x = from.x + dx * 0.12, c1y = from.y + (midY - from.y) * 0.85;
      const c2x = to.x - dx * 0.12, c2y = to.y + (midY - to.y) * 0.85;
      sf.el.setAttribute('d', `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)} M ${to.x.toFixed(1)} ${to.y.toFixed(1)} Q ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${rx.toFixed(1)} ${ry.toFixed(1)}`);
      sf.el.style.opacity = String(Math.pow(1 - u, 1.1));
    }

    /* ----- charms: idle sway & threads ----- */
    updateCharms(now, dt) {
      if (!this.charms || !this.charms.length) return;
      this.swayTime += dt;
      const anchors = this.anchorCenters && this.anchorCenters.length === 3 ? this.anchorCenters : null;
      const reduce = this.reduced ? 0.25 : 1;
      for (const ch of this.charms) {
        if (ch.anim) {
          const u = clamp((now - ch.anim.start) / ch.anim.dur, 0, 1);
          const e = ch.anim.ease ? ch.anim.ease(u) : easeOutCubic(u);
          ch.x = lerp(ch.anim.fromX, ch.anim.toX, e);
          ch.y = lerp(ch.anim.fromY, ch.anim.toY, e);
          ch.rot = lerp(ch.anim.fromRot, ch.anim.toRot, e);
          if (u >= 1) {
            const done = ch.anim.onDone;
            ch.anim = null;
            if (done) done();
          }
        } else if (ch.mode === 'placed') {
          if (anchors && ch.cfg.correct >= 0 && anchors[ch.cfg.correct]) {
            ch.x = anchors[ch.cfg.correct].x; ch.y = anchors[ch.cfg.correct].y; ch.rot = 0;
          }
        } else if (ch.mode === 'drag') {
          // x/y are set by pointermove
        } else if (ch.mode === 'home' || ch.mode === 'locking') {
          // home sway; a locking charm is driven by anim (handled above)
          if (ch.mode === 'home') {
            const amp = (window.innerWidth < 760 ? 2.8 : 4.2) * reduce;
            const ts = this.swayTime;
            ch.x = ch.homeX + Math.sin(ts * 0.72 + ch.phase) * amp;
            ch.y = ch.homeY + Math.sin(ts * 0.99 + ch.phase * 1.3) * amp * 0.55;
            ch.rot = Math.sin(ts * 0.63 + ch.phase + 0.7) * (amp * 0.36) + (Math.sin(ts * 1.1 + ch.phase) * 0.2 * reduce);
          }
        }
        if (ch.width) {
          ch.el.style.transform = `translate3d(${(ch.x - ch.width / 2).toFixed(2)}px, ${(ch.y - ch.height / 2).toFixed(2)}px, 0) rotate(${(ch.rot || 0).toFixed(2)}deg)`;
        }
      }
      this.updateThreads();
      this.updateSnapFx(now);
    }

    updateThreads() {
      if (!this.charms || !this.dom.threads) return;
      const st = this.swayTime;
      for (const ch of this.charms) {
        if (!ch.mainPath || !ch.width) continue;
        const topX = ch.homeX + Math.sin(st * 0.42 + ch.phase * 0.7) * (window.innerWidth < 760 ? 1.6 : 2.4);
        const topY = -12;
        const endX = ch.x;
        const endY = ch.y - ch.height * 0.385;
        const dy = Math.max(34, endY - topY);
        const c1x = topX + (endX - topX) * 0.07;
        const c1y = topY + dy * 0.46;
        const c2x = endX + (topX - endX) * 0.055;
        const c2y = endY - dy * 0.27;
        const d = `M ${topX.toFixed(1)} ${topY.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
        ch.mainPath.setAttribute('d', d);
        ch.softPath.setAttribute('d', d);
        const active = ch.mode === 'drag' || ch.mode === 'locking' || ch.mode === 'placed';
        const lit = ch.el.classList.contains('is-lit');
        ch.mainPath.setAttribute('class', 'thread' + (ch.mode === 'drag' ? ' is-dragging' : '') + (ch.mode === 'locking' || ch.mode === 'placed' ? ' is-locked' : '') + (lit ? ' is-lit' : ''));
        ch.softPath.setAttribute('class', 'thread thread--soft' + (lit ? ' is-lit' : ''));
        if (ch.spark) {
          ch.spark.classList.toggle('is-on', active);
          if (active) {
            // cubic bezier at t = .9
            const t = 0.9, mt = 1 - t;
            const px = mt * mt * mt * topX + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * endX;
            const py = mt * mt * mt * topY + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * endY;
            ch.spark.setAttribute('cx', px.toFixed(1));
            ch.spark.setAttribute('cy', py.toFixed(1));
          }
        }
      }
    }

    updateConnectors() {
      const c = this.dom.connectorEls;
      c.forEach((el) => el.classList.remove('is-on', 'is-growing'));
      if (this.progress >= 2) c[0].classList.add('is-on'); else if (this.progress === 1) c[0].classList.add('is-growing');
      if (this.progress >= 3) c[1].classList.add('is-on'); else if (this.progress === 2) c[1].classList.add('is-growing');
    }

    /* ----- pointer & keyboard interaction ----- */
    bindCharmEvents(ch) {
      const el = ch.el;
      el.addEventListener('pointerdown', (e) => this.onCharmPointerDown(ch, e));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          if (!this.interactive || this.finalRunning || this.lockBusy || ch.mode === 'placed' || ch.mode === 'drag' || ch.anim) return;
          e.preventDefault();
          this.onCharmKeyboardPlace(ch);
        }
      });
      el.addEventListener('dragstart', (e) => e.preventDefault());
    }

    canStartInteraction() {
      return this.state.view === 'success' && this.interactive && !this.finalRunning && !this.lockBusy;
    }

    onCharmPointerDown(ch, e) {
      if (e.button != null && e.button !== 0) return;
      if (!this.canStartInteraction()) return;
      if (ch.mode === 'placed' || ch.anim) return;
      if (this.draggedCharm) return;
      e.preventDefault();
      this._hintEpoch++;
      this.hideHint();
      this.dom.anchorEls.forEach((el) => el.classList.remove('is-over'));
      ch.anim = null;
      ch.mode = 'drag';
      ch.el.classList.remove('is-returning', 'is-locking');
      ch.el.classList.add('is-dragging');
      this.draggedCharm = ch;
      this.dragPointer = e.pointerId;
      ch.grabDX = e.clientX - ch.x;
      ch.grabDY = e.clientY - ch.y;
      ch.lastPX = e.clientX; ch.lastPY = e.clientY;
      ch.velX = 0; ch.velY = 0;
      ch.el.style.zIndex = '30';
      try { ch.el.setPointerCapture(e.pointerId); } catch (err) {}
    }

    onWindowPointerMove(e) {
      const ch = this.draggedCharm;
      if (!ch || e.pointerId !== this.dragPointer) return;
      e.preventDefault();
      const vw = window.innerWidth, vh = window.innerHeight;
      const nx = clamp(e.clientX - ch.grabDX, ch.width * 0.35, vw - ch.width * 0.35);
      const ny = clamp(e.clientY - ch.grabDY, 0, vh - 6);
      ch.velX = nx - ch.x; ch.velY = ny - ch.y;
      ch.x = nx; ch.y = ny;
      ch.rot = clamp(ch.velX * 0.22, -5, 5);
      // highlight the current target anchor while hovering near it
      const anchors = this.getAnchorCenters();
      const target = anchors[this.progress];
      if (target) {
        const d = Math.hypot(ch.x - target.x, ch.y - target.y);
        const r = this.lockRadius();
        this.dom.anchorEls.forEach((el, i) => el.classList.toggle('is-over', i === this.progress && d <= r));
      }
    }

    onWindowPointerUp(e) {
      const ch = this.draggedCharm;
      if (!ch || e.pointerId !== this.dragPointer) return;
      this.finishDrag(ch, e.clientX, e.clientY);
    }

    onWindowPointerCancel(e) {
      const ch = this.draggedCharm;
      if (!ch || e.pointerId !== this.dragPointer) return;
      this.releaseDragged(ch, true);
    }

    lockRadius() {
      return clamp(window.innerWidth * 0.25, 88, 132);
    }

    releaseDragged(ch, soft) {
      if (this.draggedCharm === ch) this.draggedCharm = null;
      const pid = this.dragPointer;
      this.dragPointer = null;
      try { if (pid != null && ch.el.hasPointerCapture && ch.el.hasPointerCapture(pid)) ch.el.releasePointerCapture(pid); } catch (err) {}
      ch.el.classList.remove('is-dragging');
      ch.el.style.zIndex = '';
      this.dom.anchorEls.forEach((el) => el.classList.remove('is-over'));
      ch.rot = 0;
      if (soft) {
        ch.mode = 'home';
      }
    }

    finishDrag(ch, clientX, clientY) {
      // release capture + clean dragged state before deciding
      if (this.draggedCharm === ch) this.draggedCharm = null;
      const pid = this.dragPointer;
      this.dragPointer = null;
      try { if (pid != null && ch.el.hasPointerCapture && ch.el.hasPointerCapture(pid)) ch.el.releasePointerCapture(pid); } catch (err) {}
      ch.el.classList.remove('is-dragging');
      ch.el.style.zIndex = '';
      this.dom.anchorEls.forEach((el) => el.classList.remove('is-over'));
      ch.rot = 0;
      if (!this.canStartInteraction() || ch.mode !== 'drag') { ch.mode = 'home'; return; }
      const anchors = this.getAnchorCenters();
      const r = this.lockRadius();
      let nearest = -1, best = Infinity;
      anchors.forEach((a, i) => {
        const d = Math.hypot(ch.x - a.x, ch.y - a.y);
        if (d < best) { best = d; nearest = i; }
      });
      const now = performance.now();
      if (nearest >= 0 && best <= r) {
        if (nearest === this.progress && ch.cfg.correct === this.progress) {
          this.beginCorrectPlacement(ch, nearest, now);
        } else {
          this.handleWrongDrop(ch, nearest, now);
        }
      } else {
        // dropped in empty sky/snow: simply float home, no error.
        this.beginReturn(ch, now, 0.64, true);
        this.later(() => {
          if (this.interactive && !this.finalRunning && !this.draggedCharm) this.showInitialHint();
        }, 700);
      }
    }

    beginReturn(ch, now, swing, gentle) {
      ch.mode = 'returning';
      ch.el.classList.add('is-returning');
      const fromX = ch.x, fromY = ch.y, fromRot = ch.rot || 0;
      ch.anim = {
        start: now, dur: 690,
        fromX, fromY, toX: ch.homeX, toY: ch.homeY,
        fromRot, toRot: swing ? 0 : 0,
        ease: (u) => easeOutCubic(u),
        onDone: () => {
          ch.el.classList.remove('is-returning');
          ch.mode = 'home';
          ch.rot = 0;
        }
      };
    }

    handleWrongDrop(ch, nearest, now) {
      this.lockBusy = false;
      const targetEl = this.dom.anchorEls[this.progress];
      const targetCenter = this.getAnchorCenters()[this.progress];
      if (targetEl) {
        targetEl.classList.add('is-refusing');
        this.later(() => targetEl.classList.remove('is-refusing'), 620);
      }
      this.showSnapThread(targetCenter, { x: ch.x, y: ch.y }, now);
      this.emitSoftPuff(ch.x, ch.y, ch.width);
      this.audio.sfxGentleBreak();
      this.srAnnounce(S.SR.wrong);
      this.beginReturn(ch, now, 0, true);
      const epoch = ++this._hintEpoch;
      this.showHint(S.HINTS.gentle, true);
      this.later(() => {
        if (epoch !== this._hintEpoch) return;
        if (this.interactive && !this.finalRunning && !this.draggedCharm) this.showInitialHint();
      }, 1850);
    }

    onCharmKeyboardPlace(ch) {
      if (!this.canStartInteraction() || this.progress >= 3) return;
      const now = performance.now();
      if (ch.cfg.correct === this.progress) {
        // glide from current sway position to the active anchor
        const anchors = this.getAnchorCenters();
        const target = anchors[this.progress];
        const from = { x: ch.x, y: ch.y, rot: ch.rot || 0 };
        ch.mode = 'locking';
        ch.el.classList.add('is-locking');
        ch.anim = {
          start: now, dur: 440,
          fromX: from.x, fromY: from.y, fromRot: from.rot,
          toX: target.x, toY: target.y, toRot: 0,
          ease: easeOutCubic,
          onDone: () => this.finalizeCorrectPlacement(ch, this.progress)
        };
        this.hideHint();
        this.audio.sfxChime(this.progress);
        this.lockBusy = true;
      } else {
        const targetCenter = this.getAnchorCenters()[this.progress];
        this.showSnapThread(targetCenter, { x: ch.x, y: ch.y }, now);
        this.emitSoftPuff(ch.x, ch.y, ch.width);
        this.audio.sfxGentleBreak();
        this.srAnnounce(S.SR.wrong);
        const targetEl = this.dom.anchorEls[this.progress];
        if (targetEl) {
          targetEl.classList.add('is-refusing');
          this.later(() => targetEl.classList.remove('is-refusing'), 620);
        }
        this.beginReturn(ch, now, 0, true);
        const epoch = ++this._hintEpoch;
        this.showHint(S.HINTS.gentle, true);
        this.later(() => {
          if (epoch !== this._hintEpoch) return;
          if (this.interactive && !this.finalRunning && !this.draggedCharm) this.showInitialHint();
        }, 1850);
      }
    }

    beginCorrectPlacement(ch, anchorIdx, now) {
      this.lockBusy = true;
      this._hintEpoch++;
      this.hideHint();
      const target = this.getAnchorCenters()[anchorIdx];
      ch.mode = 'locking';
      ch.el.classList.add('is-locking');
      ch.anim = {
        start: now, dur: 430,
        fromX: ch.x, fromY: ch.y, fromRot: ch.rot || 0,
        toX: target.x, toY: target.y, toRot: 0,
        ease: easeOutCubic,
        onDone: () => this.finalizeCorrectPlacement(ch, anchorIdx)
      };
      this.audio.sfxChime(anchorIdx);
      if (this.dom.anchorEls[anchorIdx]) this.dom.anchorEls[anchorIdx].classList.remove('is-over');
    }

    finalizeCorrectPlacement(ch, anchorIdx) {
      if (this.state.view !== 'success' && this.state.view !== 'transition') return;
      const anchors = this.getAnchorCenters();
      ch.mode = 'placed';
      ch.x = anchors[anchorIdx].x; ch.y = anchors[anchorIdx].y; ch.rot = 0;
      ch.el.classList.remove('is-locking');
      ch.el.classList.add('is-placed');
      ch.el.disabled = true;
      ch.el.tabIndex = -1;
      ch.el.setAttribute('aria-disabled', 'true');
      if (ch.mainPath) ch.mainPath.setAttribute('class', 'thread is-locked');
      if (ch.softPath) ch.softPath.setAttribute('class', 'thread thread--soft');
      this.dom.anchorEls[anchorIdx].classList.remove('is-active', 'is-over');
      this.dom.anchorEls[anchorIdx].classList.add('is-done');
      this.progress = anchorIdx + 1;
      this.anchorCenters = anchors;
      this.updateConnectors();
      this.srAnnounce(S.SR.placed[anchorIdx]);
      if (this.progress < 3) {
        this.dom.anchorEls.forEach((el, i) => el.classList.toggle('is-active', i === this.progress));
        this.lockBusy = false;
        // re-enable pointer on remaining buttons (none were disabled); focus next currently remains on placed disabled button possibly
        this.later(() => {
          if (this.interactive && !this.finalRunning && !this.draggedCharm) {
            this.showHint([S.HINTS.after1, S.HINTS.after2][this.progress - 1] || S.HINTS.start);
          }
        }, 280);
        this.positionComma();
      } else {
        this.lockBusy = true;
        this.beginFinaleSequence(performance.now());
      }
      this.updateDemoState();
    }

    /* ----- finale reveal ----- */
    getFinaleBeats() {
      const tr = this.M.finale || S.FALLBACK_MANIFEST.tracks.finale;
      const src = Array.isArray(tr.revealBeats) ? tr.revealBeats.slice(0, 4).map(Number) : [0.75, 1.7, 2.65, 4.25];
      const d = [0.75, 1.7, 2.65, 4.25];
      const out = [];
      for (let i = 0; i < 4; i++) {
        let v = Number.isFinite(src[i]) ? src[i] : d[i];
        if (i > 0) v = Math.max(v, out[i - 1] + 0.3);
        out.push(v);
      }
      return out;
    }

    beginFinaleSequence(now) {
      if (this.finalRunning) return;
      this.finalRunning = true;
      this.revealRunning = true;
      this.revealComplete = false;
      this.finalStage = -1;
      this.interactive = false;
      this.lockBusy = true;
      this._hintEpoch++;
      this.hideHint();
      this.dom.charmLayer.classList.add('is-frozen');
      this.charms.forEach((ch) => { ch.el.tabIndex = -1; });
      this.dom.successScene.classList.add('is-revealing');
      this.dom.anchorEls[2].classList.remove('is-active');
      this.dom.connectorEls.forEach((el) => el.classList.add('is-on'));
      const ni = this.charmById(S.ORDER[2]);
      if (ni) { ni.mainPath.setAttribute('class', 'thread is-locked'); }
      this.positionComma();
      this.revealStartT = this.state.successT;
      this.revealBeats = this.getFinaleBeats();
      this.audio.seekTimeline(this.state.successT);
      this.audio.setCue('finale', { startAt: this.state.successT, fadeIn: 0.06, crossfade: 0.6, restart: true });
      this.audio.tick(this.state.successT);
      this.state.phase = 'finale';
      this.updateDemoState();
    }

    checkRevealStages(t) {
      if (!this.revealRunning || this.finalComplete) return;
      const rt = t - this.revealStartT;
      const beats = this.revealBeats || this.getFinaleBeats();
      while (this.finalStage < 3 && rt >= beats[this.finalStage + 1]) {
        const next = this.finalStage + 1;
        this.finalStage = next;
        this.applyRevealStage(next, rt);
      }
    }

    applyRevealStage(stage, rt) {
      const order = S.ORDER;
      if (stage >= 0 && stage <= 2) {
        const ch = this.charmById(order[stage]);
        if (ch) {
          ch.el.classList.add('is-lit');
          if (ch.mainPath) ch.mainPath.setAttribute('class', 'thread is-locked is-lit');
          if (ch.softPath) ch.softPath.setAttribute('class', 'thread thread--soft is-lit');
        }
        this.audio.sfxChime(stage);
        return;
      }
      if (stage === 3) {
        // Only now: comma + 「仅你可见」, never before the three charms.
        this.dom.loveComma.classList.add('is-on');
        this.audio.sfxComplete();
        const timings = [0, 120, 240, 360];
        this.dom.whisperChars.forEach((el, i) => {
          this.later(() => {
            if (!this.finalRunning) return;
            el.classList.add('is-on');
          }, timings[i]);
        });
        this.later(() => {
          if (!this.finalRunning) return;
          this.dom.loveWhisper.classList.add('is-on');
          this.srAnnounce(S.SR.complete);
        }, 520);
        this.later(() => {
          if (!this.finalRunning) return;
          this.dom.loveFooter.classList.add('is-on');
          this.dom.successScene.classList.add('is-complete');
          storage.set(S.KEYS.done, 'true');
          this.revealComplete = true;
          this.state.phase = 'complete';
          this.updateDemoState();
        }, 1050);
        this.later(() => {
          if (!this.finalRunning) return;
          this.dom.replayBtn.hidden = false;
          this.dom.replayBtn.tabIndex = 0;
          requestAnimationFrame(() => this.dom.replayBtn.classList.add('is-on'));
          this.finalComplete = true;
          this.revealRunning = false;
        }, 1900);
      }
    }

    replay() {
      if (!this.finalRunning || !this.finalComplete) return;
      this.audio.sfxChime(0);
      this.finalRunning = false;
      this.finalComplete = false;
      this.revealRunning = false;
      this.finalStage = -1;
      this.progress = 0;
      this.lockBusy = false;
      this._hintEpoch++;
      storage.remove(S.KEYS.done);
      // fresh puzzle state
      this.prepareSuccessDOM({ final: false });
      this.dom.successScene.classList.add('is-ready');
      this.dom.successScene.classList.remove('is-complete', 'is-revealing');
      this.state.phase = 'puzzle';
      this.state.view = 'success';
      this.interactive = true;
      this.setCharmsFocusable(true);
      this.swayTime = 0;
      this.audio.seekTimeline(this.state.successT);
      this.audio.setCue('arrival', { startAt: this.state.successT, fadeIn: 0.45, restart: true, crossfade: 0.7 });
      this.audio.preload('finale');
      this.audio.tick(this.state.successT);
      this.srAnnounce(S.SR.replay);
      this.updateDemoState();
      this.showHint(S.HINTS.start);
    }

    setCharmsFocusable(on) {
      this.charms.forEach((ch) => {
        if (!ch.el.disabled && ch.mode !== 'placed') ch.el.tabIndex = on ? 0 : -1;
      });
    }

    cancelDrag() {
      const ch = this.draggedCharm;
      if (ch) {
        try {
          for (let id = 0; id < 10; id++) if (ch.el.hasPointerCapture && ch.el.hasPointerCapture(id)) ch.el.releasePointerCapture(id);
        } catch (e) {}
        ch.el.classList.remove('is-dragging');
        ch.el.style.zIndex = '';
        if (ch.mode === 'drag') ch.mode = 'home';
      }
      this.draggedCharm = null;
      this.dragPointer = null;
      this.dom.anchorEls.forEach((el) => el.classList.remove('is-over'));
    }

    /* ----- bind global ----- */
    bindGlobal() {
      this._frameBound = this._frame.bind(this);
      this._onMove = (e) => this.onWindowPointerMove(e);
      this._onUp = (e) => this.onWindowPointerUp(e);
      this._onCancel = (e) => this.onWindowPointerCancel(e);
      window.addEventListener('pointermove', this._onMove, { passive: false });
      window.addEventListener('pointerup', this._onUp, { passive: true });
      window.addEventListener('pointercancel', this._onCancel, { passive: true });
      window.addEventListener('blur', () => { if (this.draggedCharm) { this.releaseDragged(this.draggedCharm, true); this.beginReturn(this.draggedCharm, performance.now(), 0, true); } });

      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => this.onResize(), 80);
      });
      window.addEventListener('orientationchange', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => this.onResize(), 200);
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.lastFrame = performance.now();
      });
      const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq) {
        const h = () => { this.reduced = !!mq.matches; };
        if (mq.addEventListener) mq.addEventListener('change', h);
        else if (mq.addListener) mq.addListener(h);
      }
    }

    onResize() {
      this.fx.resize();
      this.mound.resize();
      this.letterFX.resize();
      this.trFX.resize();
      if (this.state.view === 'success' || this.state.view === 'transition') {
        const now = performance.now();
        this.layoutSuccess(this.state.view === 'success' && !this.draggedCharm);
        if (this.charms) this.updateCharms(now, 0);
        if (this.state.view === 'success') {
          this.dom.threads.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
        }
      } else if (this.state.view === 'miss' && this.currentT < 0.1) {
        // If we resized before the word began forming, rebuild the letter layout.
        this.letterFX.init(this.state.tier, this.reduced);
      }
    }

    /* ----- master frame loop ----- */
    _frame(now) {
      const dt = Math.min(0.05, Math.max(0, (now - (this.lastFrame || now)) / 1000));
      this.lastFrame = now;
      if (this.state.view === 'miss') this.frameMiss(now, dt);
      else if (this.state.view === 'transition') this.frameTransition(now, dt);
      else if (this.state.view === 'success') this.frameSuccess(now, dt);
      this.rafId = requestAnimationFrame(this._frameBound);
    }

    frameSuccess(now, dt) {
      const t = (now - this.successStartPerf) / 1000;
      this.currentT = t;
      this.state.successT = t;
      this.state.timeline = t;
      this.swayTime += dt;

      const targetSnow = this.state.phase === 'complete' ? 1.08 : this.finalRunning ? 1.24 : 1.0;
      this.fx.setSnow(targetSnow);
      this.fx.update(dt, t);
      this.fx.draw(t);
      this.audio.tick(t);
      this.updateCharms(now, dt);
      if (this.revealRunning && !this.finalComplete) this.checkRevealStages(t);
    }

    /* ----- sound button ----- */
    updateSoundUI(state) {
      const btn = this.dom.soundBtn;
      if (!btn) return;
      btn.classList.remove('is-locked', 'is-waiting', 'is-playing', 'is-muted', 'is-error');
      let label = '轻触开启声音', aria = '轻触开启声音', cls = 'is-locked';
      if (state === 'playing') { label = '雪夜有声'; aria = '音乐播放中，轻触静音'; cls = 'is-playing'; }
      else if (state === 'waiting') { label = '雪夜有声'; aria = '声音已开启，音乐将随雪而来；轻触静音'; cls = 'is-waiting'; }
      else if (state === 'muted') { label = '雪夜无声'; aria = '已静音，轻触恢复声音'; cls = 'is-muted'; }
      else if (state === 'error') { label = '声音未载入'; aria = '声音载入失败，轻触重试'; cls = 'is-error'; }
      btn.classList.add(cls);
      this.dom.soundLabel.textContent = label;
      btn.setAttribute('aria-label', aria);
      btn.setAttribute('aria-pressed', state === 'muted' ? 'true' : 'false');
    }

    /* ----- UI event binding ----- */
    bindUI() {
      this.dom.soundBtn.addEventListener('click', () => {
        const st = this.audio.state;
        if (st === 'locked' || st === 'error') this.audio.unlockFromGesture();
        else if (st === 'muted') this.audio.setMuted(false);
        else if (st === 'playing' || st === 'waiting') this.audio.setMuted(true);
        else this.audio.unlockFromGesture();
      });
      this.dom.refreshCta.addEventListener('click', () => { this.nextEntry(); });
      this.dom.replayBtn.addEventListener('click', () => { this.replay(); });
    }

    srAnnounce(text) {
      if (!this.dom.srLive) return;
      if (this.dom.srLive.textContent !== text) {
        this.dom.srLive.textContent = text;
      } else {
        this.dom.srLive.textContent = '';
        this.later(() => { this.dom.srLive.textContent = text; }, 40);
      }
    }

    /* ----- charms DOM ----- */
    charmById(id) { return this.charms.find((c) => c.cfg.id === id); }

    buildCharms() {
      const layer = this.dom.charmLayer;
      const softPaths = [], mainPaths = [];
      const frag = document.createDocumentFragment();
      S.CHARMS.forEach((cfg, index) => {
        const shape = SHAPES[cfg.shape];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'charm';
        btn.dataset.id = cfg.id;
        btn.dataset.char = cfg.char;
        btn.dataset.shape = cfg.shape;
        btn.dataset.correct = String(cfg.correct);
        btn.tabIndex = -1;
        btn.setAttribute('aria-label', `字牌「${cfg.char}」，拖到雪地；也可按回车放下`);
        btn.innerHTML = `<span class="charm__halo" aria-hidden="true"></span><span class="charm__inner">${buildCharmSVG(cfg, shape)}<span class="charm__glyph" aria-hidden="true">${cfg.char}</span></span>`;
        frag.appendChild(btn);
        const soft = document.createElementNS(NS, 'path');
        soft.setAttribute('class', 'thread thread--soft');
        const main = document.createElementNS(NS, 'path');
        main.setAttribute('class', 'thread');
        softPaths.push(soft); mainPaths.push(main);
        const spark = document.createElementNS(NS, 'circle');
        spark.setAttribute('class', 'thread-spark');
        spark.setAttribute('r', '1.6');
        this.dom.threadSparks.appendChild(spark);
        const ch = {
          cfg, el: btn, index,
          inner: btn.querySelector('.charm__inner'),
          softPath: soft, mainPath: main, spark,
          phase: index * 1.37 + 0.55,
          x: 0, y: 0, homeX: 0, homeY: 0, rot: 0,
          width: 0, height: 0,
          mode: 'home', anim: null,
          grabDX: 0, grabDY: 0, velX: 0, velY: 0
        };
        this.charms = this.charms || [];
        this.charms.push(ch);
        this.bindCharmEvents(ch);
      });
      softPaths.forEach((p) => this.dom.threadPaths.appendChild(p));
      mainPaths.forEach((p) => this.dom.threadPaths.appendChild(p));
      layer.appendChild(frag);
    }

    /* =====================================================================
       DEMO / ACCEPTANCE DRAWER
       ===================================================================== */

    setupDemo() {
      this.dom.demoRoot.hidden = false;
      const open = () => { this.updateDemoState(); this.dom.demoPanel.hidden = false; this.dom.demoFab.setAttribute('aria-expanded', 'true'); };
      const close = () => { this.dom.demoPanel.hidden = true; this.dom.demoFab.setAttribute('aria-expanded', 'false'); };
      this.dom.demoFab.addEventListener('click', open);
      $$('[data-demo-close]', this.dom.demoPanel).forEach((el) => el.addEventListener('click', close));
      this._demoClose = close;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !this.dom.demoPanel.hidden) close();
      });
      $$('[data-demo]', this.dom.demoPanel).forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.demo;
          close();
          this.handleDemoAction(action);
        });
      });
    }

    closeDemo() {
      if (this._demoClose) this._demoClose();
    }

    updateDemoState() {
      if (!this.demoMode || !this.dom.demoState) return;
      const miss = this.readMiss();
      const reached = this.readReached();
      const done = this.readDone();
      const viewLabel = this.state.view === 'miss' ? S.TIERS[this.state.tier].word
        : this.state.view === 'transition' ? '雪夜过渡' : this.state.view === 'success' ? (this.state.phase === 'complete' || (this.state.phase === 'finale' && this.finalComplete) ? '完成定格' : '表白页 · 待拼') : '准备中';
      const bits = [];
      bits.push(`连续未中 ${miss} 次`);
      bits.push(reached ? (done ? '已到达表白页 · 已拼成' : '已到达表白页') : '尚未到达表白页');
      bits.push(`当前画面：${viewLabel}`);
      if (this.state.view === 'success' && this.state.phase === 'finale') bits.push(`显现节拍 ${this.finalStage + 1}/4`);
      this.dom.demoState.textContent = bits.join(' · ');
    }

    async demoPrep() {
      this.closeDemo();
      this.clearTimers();
      this.cancelDrag();
      this.interactive = false;
      this.busy = true;
      this.ctaBusy = false;
      this.draggedCharm = null;
      this.finalRunning = false;
      this.revealRunning = false;
      this.sceneToken++;
      this.state.view = 'idle';
      this.state.phase = 'loading';
      this.audio.stopCue(0.25);
      this.trFX.stop();
      this.letterFX.stop();
      this.mound.setState({ visible: false });
      this.mound.clear();
      this.fx.stop();
      this.dom.veil.classList.add('is-covering');
      await sleep(410);
    }

    async handleDemoAction(action) {
      if (action === 'reset') {
        storage.remove(S.KEYS.miss); storage.remove(S.KEYS.reached); storage.remove(S.KEYS.done);
        try { sessionStorage.clear(); } catch (e) {}
        const url = location.pathname + '?demo=1';
        location.replace(url);
        return;
      }
      this.audio.sfxChime(0);
      await this.demoPrep();
      if (action === 'miss1' || action === 'miss2' || action === 'miss3') {
        const n = Number(action.slice(-1));
        storage.remove(S.KEYS.reached); storage.remove(S.KEYS.done); storage.set(S.KEYS.miss, String(n));
        await this.startMiss(n, { covered: true });
      } else if (action === 'hit') {
        storage.remove(S.KEYS.done); storage.set(S.KEYS.miss, '0');
        await this.beginSuccessFlow('random', { covered: true });
      } else if (action === 'guarantee') {
        storage.remove(S.KEYS.done); storage.set(S.KEYS.miss, '3');
        await this.beginSuccessFlow('guaranteed', { covered: true });
      } else if (action === 'puzzle') {
        storage.set(S.KEYS.reached, 'true'); storage.set(S.KEYS.miss, '0'); storage.remove(S.KEYS.done);
        await this.showSuccessDirect({ done: false, covered: true });
      } else if (action === 'final') {
        storage.set(S.KEYS.reached, 'true'); storage.set(S.KEYS.miss, '0'); storage.set(S.KEYS.done, 'true');
        await this.showSuccessDirect({ done: true, covered: true });
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const app = new SnowApp();
    window.SnowApp = app;
    app.boot().catch((err) => {
      // Last-resort recovery: if boot failed before the first scene, start a miss tier.
      console.error('[snow-letter] boot failed', err);
      try {
        app.dom.veil.classList.remove('is-covering');
        app.startMiss(1, { covered: true });
      } catch (e) {}
    });
  });
})();
