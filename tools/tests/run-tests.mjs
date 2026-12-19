#!/usr/bin/env node
/* 雪夜来信 · 自动化验收
   Run: node tools/tests/run-tests.mjs
   Requires: local static server on 127.0.0.1:8765 (npm run serve) and Edge.
*/
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'qa');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = process.env.SNOW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.SNOW_URL || 'http://127.0.0.1:8765';
const KEYS = { miss: 'snow_confess_miss_count_v1', reached: 'snow_confess_reached_v1', done: 'snow_confess_done_v1' };

const browser = await chromium.launch({
  executablePath: EDGE, headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist']
});

const results = [];
let currentSuite = '';
function check(cond, msg, extra) {
  if (!cond) {
    const err = new Error('CHECK FAILED: ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : ''));
    err.isCheck = true;
    throw err;
  }
}
function eq(actual, expected, msg) {
  if (actual !== expected) {
    const err = new Error(`CHECK FAILED: ${msg} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    err.isCheck = true;
    throw err;
  }
}
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (err) {
    results.push({ name, ok: false, ms: Date.now() - t0, error: err.message });
    console.log(`  ✗ ${name}: ${err.message.split('\n')[0]}`);
    if (!err.isCheck) console.log(err.stack);
  }
}
function suite(name) { currentSuite = name; console.log('\n' + name); }

// Test hooks injected before page scripts:
// - only Math.random calls made from entry decision functions are controllable,
//   so particles stay genuinely random.
// - optional gesture-gated media.play() to emulate strict autoplay policy.
async function makeContext(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    deviceScaleFactor: opts.dpr || 2,
    isMobile: opts.mobile !== undefined ? opts.mobile : true,
    hasTouch: opts.mobile !== undefined ? opts.mobile : true,
    locale: 'zh-CN',
    reducedMotion: opts.reducedMotion || 'no-preference'
  });
  await ctx.addInitScript(({ rolls, blockAudio, seedStorage }) => {
    try { Error.stackTraceLimit = 40; } catch (e) {}
    window.__testRolls = Array.isArray(rolls) ? rolls.slice() : [];
    const orig = Math.random.bind(Math);
    Math.random = function () {
      const st = (new Error()).stack || '';
      if (/enterInitial|enterAfterCta/.test(st) && window.__testRolls.length) {
        return window.__testRolls.shift();
      }
      return orig();
    };
    if (seedStorage) {
      try {
        for (const [k, v] of Object.entries(seedStorage)) {
          if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v));
        }
      } catch (e) {}
    }
    if (blockAudio) {
      window.__allowAudio = false;
      document.addEventListener('pointerdown', () => { window.__allowAudio = true; }, true);
      document.addEventListener('keydown', () => { window.__allowAudio = true; }, true);
      const origPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (!window.__allowAudio) return Promise.reject(new DOMException('Autoplay blocked for test', 'NotAllowedError'));
        return origPlay.apply(this, arguments);
      };
    }
  }, { rolls: opts.rolls || [], blockAudio: !!opts.blockAudio, seedStorage: opts.storage || null });
  return ctx;
}

async function waitFor(page, fn, arg, timeout = 15000) {
  await page.waitForFunction(fn, arg, { timeout });
}

async function jumpToCta(page) {
  await page.evaluate(() => {
    const a = window.SnowApp;
    a.sceneStartPerf = performance.now() - (a.timeline.ctaAt - 0.14) * 1000;
  });
  await waitFor(page, () => {
    const a = window.SnowApp;
    return a && a.state.view === 'miss' && a.ctaShown && a.dom.ctaWrap.classList.contains('is-visible');
  });
  await page.waitForTimeout(1150);
}

async function dragCharm(page, id, tx, ty) {
  const p = await page.evaluate((id) => {
    const c = window.SnowApp.charmById(id);
    return { x: c.x, y: c.y };
  }, id);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.waitForTimeout(40);
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(p.x + (tx - p.x) * i / steps, p.y + (ty - p.y) * i / steps);
    await page.waitForTimeout(12);
  }
  await page.waitForTimeout(90);
  await page.mouse.up();
}

async function waitPlaced(page, n, timeout = 5000) {
  await waitFor(page, (n) => window.SnowApp.progress >= n && !window.SnowApp.lockBusy || window.SnowApp.progress >= n && window.SnowApp.finalRunning, n, timeout);
}

async function snap(page, name) {
  await page.screenshot({ path: path.join(OUT, name) });
}

/* =========================================================================
   SUITE 1 · 概率边界与本地键
   ========================================================================= */
suite('1 · 入口概率、localStorage 键与保底');

await test('Math.random = 0.2499 → 命中表白页；键名/值正确', async () => {
  const ctx = await makeContext({ rolls: [0.2499] });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => {
    const a = window.SnowApp;
    return a && (a.state.view === 'transition' || a.state.view === 'success' || a.state.view === 'miss');
  });
  const st = await page.evaluate(() => ({ view: window.SnowApp.state.view, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), done: localStorage.getItem('snow_confess_done_v1') }));
  eq(st.reached, 'true', 'reached flag should be true');
  eq(st.miss, '0', 'miss_count should reset to 0');
  eq(st.done, null, 'done flag should not be set before puzzle completes');
  check(st.view === 'transition' || st.view === 'success', 'should head to success (transition or success page)', st);
  await ctx.close();
});

await test('Math.random = 0.25 → 不中第 1 档（< 0.25 才是命中）', async () => {
  const ctx = await makeContext({ rolls: [0.25] });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'miss');
  const st = await page.evaluate(() => ({ view: window.SnowApp.state.view, tier: window.SnowApp.state.tier, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), sr: document.querySelector('#sr-live').textContent }));
  eq(st.reached, null, 'reached should stay unset');
  eq(st.miss, '1', 'miss_count should become 1');
  eq(st.tier, 1, 'tier 1');
  check(st.sr.includes('NOT YET'), 'screen-reader announces NOT YET');
  await ctx.close();
});

await test('连续 3 次不中递增 1→2→3，手动刷新第 4 次必中并保持表白页', async () => {
  const ctx = await makeContext({ rolls: [0.99, 0.99, 0.99, 0.99, 0.99] });
  const page = await ctx.newPage();
  let errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  for (const tier of [1, 2, 3]) {
    if (tier === 1) await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    else await page.reload({ waitUntil: 'domcontentloaded' });
    await waitFor(page, (tier) => window.SnowApp && window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === tier, tier, 15000);
    const st = await page.evaluate(() => ({ miss: localStorage.getItem('snow_confess_miss_count_v1'), reached: localStorage.getItem('snow_confess_reached_v1'), sr: document.querySelector('#sr-live').textContent, cta: window.SnowApp.dom.ctaText.textContent }));
    eq(st.miss, String(tier), `miss_count after ${tier} misses`);
    eq(st.reached, null, 'not reached yet');
    const word = ['NOT YET', 'CLOSER', 'ALMOST'][tier - 1];
    check(st.sr.includes(word), `tier ${tier} word appears (${word})`, st.sr);
    eq(st.cta, ['刷新，再等一场雪', '再刷新一次，雪更近了', '最后刷新一次，有些话藏不住了'][tier - 1], `tier ${tier} CTA copy`);
  }
  // 4th entry: roll is 0.99 but count is 3 => guaranteed, with transition
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(page, () => {
    const a = window.SnowApp;
    return a && (a.state.view === 'transition' || (a.state.view === 'success' && a.state.reason === 'guaranteed'));
  }, null, 15000);
  const g = await page.evaluate(() => ({ view: window.SnowApp.state.view, reason: window.SnowApp.state.reason, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), transitionHidden: document.querySelector('#transition').hidden, strong: document.querySelector('#transition').classList.contains('is-strong') }));
  eq(g.reason, 'guaranteed', '4th entry must be guaranteed');
  eq(g.reached, 'true', 'reached true at guarantee');
  eq(g.miss, '0', 'miss_count reset to 0');
  check(g.view === 'transition' || g.view === 'success', 'must enter via transition, not direct failure/success');
  check(g.transitionHidden === false || g.view === 'success', 'transition overlay was shown (not a hard cut)');
  await waitFor(page, () => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 10000);
  await snap(page, '01-guaranteed-to-success.png');
  // manual refresh after reaching: stays on success, no draw
  const before = await page.evaluate(() => localStorage.getItem('snow_confess_miss_count_v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success', null, 15000);
  const after = await page.evaluate(() => ({ view: window.SnowApp.state.view, phase: window.SnowApp.state.phase, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), hidden: document.querySelector('#success-scene').hidden }));
  eq(after.view, 'success', 'refresh at reached keeps success page');
  eq(after.phase, 'puzzle', 'fresh success page shows puzzle');
  eq(after.reached, 'true', 'reached remains true');
  eq(after.miss, '0', 'miss_count remains 0');
  eq(after.hidden, false, 'success scene visible');
  eq(before, '0', 'miss_count was already 0 before refresh');
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

await test('点击刷新指引连续重判：NOT YET → CLOSER → ALMOST → 第 4 次保底过渡', async () => {
  const ctx = await makeContext({ rolls: [0.99, 0.99, 0.99, 0.99] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 1);
  eq(await page.evaluate(() => localStorage.getItem('snow_confess_miss_count_v1')), '1', 'after initial miss 1');

  // tier1 CTA → tier2
  await jumpToCta(page);
  await snap(page, '02-tier1-cta.png');
  await page.click('#refresh-cta');
  await waitFor(page, () => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 2, null, 8000);
  eq(await page.evaluate(() => localStorage.getItem('snow_confess_miss_count_v1')), '2', 'CTA from tier1 → miss_count 2');
  check((await page.evaluate(() => document.querySelector('#sr-live').textContent)).includes('CLOSER'), 'tier 2 shows CLOSER');

  // tier2 CTA → tier3
  await jumpToCta(page);
  await page.click('#refresh-cta');
  await waitFor(page, () => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, 8000);
  eq(await page.evaluate(() => localStorage.getItem('snow_confess_miss_count_v1')), '3', 'CTA from tier2 → miss_count 3');
  check((await page.evaluate(() => document.querySelector('#sr-live').textContent)).includes('ALMOST'), 'tier 3 shows ALMOST');

  // tier3 CTA → guaranteed transition
  await jumpToCta(page);
  await page.click('#refresh-cta');
  await waitFor(page, () => {
    const a = window.SnowApp;
    return a.state.view === 'transition' && a.state.reason === 'guaranteed';
  }, null, 8000);
  const keys = await page.evaluate(() => ({ reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), transition: !document.querySelector('#transition').hidden, strong: document.querySelector('#transition').classList.contains('is-strong') }));
  eq(keys.reached, 'true', 'reach set on guarantee');
  eq(keys.miss, '0', 'miss_count reset');
  check(keys.transition, 'transition overlay is visible');
  check(keys.strong, 'guarantee uses the strong transition style');
  await waitFor(page, () => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 10000);
  await snap(page, '03-cta-guaranteed-success.png');
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

/* =========================================================================
   SUITE 2 · 表白页 6 吊牌 / 拖拽 / 错误处理 / 严格显现 / 持久化 / 重玩
   ========================================================================= */
suite('2 · 表白页交互、严格显现与持久化');

await test('6 块吊牌完整、布局不溢出、无验收痕迹', async () => {
  const ctx = await makeContext({ storage: { [KEYS.reached]: 'true', [KEYS.miss]: '0' } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 15000);
  await page.waitForTimeout(800);
  const d = await page.evaluate(() => {
    const a = window.SnowApp;
    return {
      demoHidden: document.querySelector('#demo-root').hidden,
      chars: a.charms.map((c) => c.cfg.char),
      shapes: a.charms.map((c) => c.cfg.shape),
      anchors: a.getAnchorCenters(),
      rects: a.charms.map((c) => [c.x - c.width / 2, c.y - c.height / 2, c.x + c.width / 2, c.y + c.height / 2]),
      overflowX: document.documentElement.scrollWidth - innerWidth,
      overflowY: document.documentElement.scrollHeight - innerHeight,
      hint: a.dom.loveHint.textContent,
      hintOn: a.dom.loveHint.classList.contains('is-on'),
      bodyText: document.body.innerText
    };
  });
  eq(d.demoHidden, true, 'demo root hidden on normal URL');
  eq(d.chars.length, 6, 'six charms');
  eq(JSON.stringify(d.chars.slice().sort()), JSON.stringify(['喜欢', '你', '我', '灯', '等', '雪'].sort()), 'three correct + three distractors 等/雪/灯');
  eq(new Set(d.shapes).size, 6, 'six distinct shapes');
  eq(d.overflowX, 0, 'no horizontal overflow');
  eq(d.overflowY, 0, 'no vertical overflow');
  check(d.hintOn && d.hint.includes('轻轻拖动字牌'), 'initial hint visible');
  for (const r of d.rects) {
    check(r[0] >= 0 && r[1] >= 50 && r[2] <= 390 && r[3] <= 844, 'charm fully inside viewport', r);
  }
  check(d.anchors.every((p) => p.x > 30 && p.x < 360 && p.y > 480 && p.y < 620), 'anchors within snowfield', d.anchors);
  check(!/不是你|失败了|抽奖失败|谢谢参与/.test(d.bodyText), 'no blunt rejection copy visible');
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await snap(page, '04-success-puzzle-initial.png');
  await ctx.close();
});

await test('错牌/错序/远投均不推进，轻柔提示后回位；正确拖拽 我→喜欢→你 完成显现', async () => {
  const ctx = await makeContext({ storage: { [KEYS.reached]: 'true', [KEYS.miss]: '0' } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 15000);
  await page.waitForTimeout(900);
  const anchors = await page.evaluate(() => window.SnowApp.getAnchorCenters());

  // Distractor to target anchor
  await dragCharm(page, 'deng', anchors[0].x, anchors[0].y);
  await waitFor(page, () => window.SnowApp.progress === 0 && window.SnowApp.charmById('deng').mode === 'returning', null, 2500);
  let st = await page.evaluate(() => ({ hint: window.SnowApp.dom.loveHint.textContent, gentle: window.SnowApp.dom.loveHint.classList.contains('is-gentle'), anchorRefuse: window.SnowApp.dom.anchorEls[0].classList.contains('is-refusing'), progress: window.SnowApp.progress }));
  eq(st.progress, 0, 'distractor does not progress');
  check(st.gentle && st.hint === '没关系，雪会再等你一次', 'gentle retry hint (no harsh error)', st.hint);
  check(st.anchorRefuse, 'anchor softly refuses');
  await waitFor(page, () => window.SnowApp.charmById('deng').mode === 'home', null, 3000);

  // Wrong order: 喜欢 onto first anchor
  await dragCharm(page, 'like', anchors[0].x, anchors[0].y);
  await waitFor(page, () => window.SnowApp.charmById('like').mode === 'returning', null, 2500);
  eq(await page.evaluate(() => window.SnowApp.progress), 0, 'wrong order does not progress');
  await waitFor(page, () => window.SnowApp.charmById('like').mode === 'home', null, 3000);

  // Far drop outside anchor radius: quietly returns
  await dragCharm(page, 'deng2', 200, 390);
  await waitFor(page, () => window.SnowApp.charmById('deng2').mode === 'returning', null, 2500);
  eq(await page.evaluate(() => window.SnowApp.progress), 0, 'far drop does not progress');
  await waitFor(page, () => window.SnowApp.charmById('deng2').mode === 'home', null, 3000);

  // Reset hint state time
  await page.waitForTimeout(500);
  // Observe reveal order
  await page.evaluate(() => {
    const a = window.SnowApp;
    window.__revealLog = [];
    const rec = (kind, detail) => window.__revealLog.push({ kind, detail, perf: performance.now(), stateT: a.state.successT, audioCT: a.audio.cue ? a.audio.players[a.audio.cue.playerIndex].currentTime : null });
    a.charms.forEach((c) => new MutationObserver(() => { if (c.el.classList.contains('is-lit')) rec('lit', c.cfg.id); }).observe(c.el, { attributes: true, attributeFilter: ['class'] }));
    a.dom.whisperChars.forEach((el, i) => new MutationObserver(() => { if (el.classList.contains('is-on')) rec('whisper', i); }).observe(el, { attributes: true, attributeFilter: ['class'] }));
    new MutationObserver(() => { if (a.dom.loveComma.classList.contains('is-on')) rec('comma', ''); }).observe(a.dom.loveComma, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { if (a.dom.loveFooter.classList.contains('is-on')) rec('footer', ''); }).observe(a.dom.loveFooter, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { if (a.dom.replayBtn.classList.contains('is-on')) rec('replay', ''); }).observe(a.dom.replayBtn, { attributes: true, attributeFilter: ['class'] });
  });

  // Correct drops
  await dragCharm(page, 'wo', anchors[0].x, anchors[0].y);
  await waitPlaced(page, 1);
  await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ progress: window.SnowApp.progress, hint: window.SnowApp.dom.loveHint.textContent, mode: window.SnowApp.charmById('wo').mode, anchorDone: window.SnowApp.dom.anchorEls[0].classList.contains('is-done'), hintCls: window.SnowApp.dom.loveHint.className }));
  eq(st.progress, 1, 'first placed');
  eq(st.mode, 'placed', 'wo placed');
  check(st.anchorDone, 'anchor 0 done');
  check(st.hint.includes('雪光连起来了'), 'hint after 1 updates', st.hint);
  await snap(page, '05-success-after-first.png');

  await dragCharm(page, 'like', anchors[1].x, anchors[1].y);
  await waitPlaced(page, 2);
  await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ progress: window.SnowApp.progress, hint: window.SnowApp.dom.loveHint.textContent, connector: window.SnowApp.dom.connectorEls[0].className }));
  eq(st.progress, 2, 'second placed');
  check(st.hint.includes('还差一枚'), 'hint after 2 updates', st.hint);
  check(st.connector.includes('is-on'), 'connector 0 lit');
  await snap(page, '06-success-after-second.png');

  // Third: capture the strict reveal sequence
  await dragCharm(page, 'ni', anchors[2].x, anchors[2].y);
  await waitFor(page, () => window.SnowApp.progress === 3 && window.SnowApp.finalRunning, null, 4000);
  await waitFor(page, () => window.SnowApp.finalComplete && window.SnowApp.dom.replayBtn.classList.contains('is-on'), null, 8000);
  const fin = await page.evaluate(() => {
    const a = window.SnowApp;
    return {
      log: window.__revealLog,
      revealStartT: a.revealStartT,
      beats: a.revealBeats,
      whisper: [...a.dom.whisperChars].map((e) => e.classList.contains('is-on')),
      comma: a.dom.loveComma.classList.contains('is-on'),
      footer: a.dom.loveFooter.classList.contains('is-on'),
      replayHidden: a.dom.replayBtn.hidden,
      done: localStorage.getItem('snow_confess_done_v1'),
      lit: a.charms.filter((c) => c.el.classList.contains('is-lit')).map((c) => c.cfg.id),
      placed: a.charms.filter((c) => c.mode === 'placed').length,
      connectors: [...a.dom.connectorEls].map((e) => e.classList.contains('is-on')),
      sr: document.querySelector('#sr-live').textContent,
      finalStage: a.finalStage,
      phase: a.state.phase,
      cue: a.audio.cue && { name: a.audio.cue.name, started: a.audio.cue.started }
    };
  });
  const L = fin.log;
  const find = (kind, detail) => L.findIndex((e) => e.kind === kind && (detail === undefined || e.detail === detail));
  const iWo = find('lit', 'wo'), iLike = find('lit', 'like'), iNi = find('lit', 'ni'), iComma = find('comma'), iW0 = find('whisper', 0), iW3 = find('whisper', 3), iFooter = find('footer'), iReplay = find('replay');
  check(iWo >= 0 && iLike > iWo && iNi > iLike, 'lighting order is 我 → 喜欢 → 你', L.map((e) => e.kind + ':' + e.detail));
  check(iComma > iNi, 'comma appears only after 你', L.map((e) => e.kind + ':' + e.detail));
  check(iW0 > iNi && iW3 > iW0, '仅你可见 only after 你, char by char', L.map((e) => e.kind + ':' + e.detail));
  check(iFooter > iW3 && iReplay > iFooter, 'footer then replay', L.map((e) => e.kind + ':' + e.detail));
  // beat alignment (class time relative to revealStart should be near manifest beats)
  const litIdx = [iWo, iLike, iNi, iW0];
  for (let i = 0; i < 4; i++) {
    const e = L[litIdx[i]];
    const delta = e.stateT - fin.revealStartT - fin.beats[i];
    check(Math.abs(delta) < 0.16, `beat ${i + 1} aligned (δ=${delta.toFixed(3)}s)`, { beat: fin.beats[i], stateT: e.stateT, start: fin.revealStartT });
    if (e.audioCT != null && fin.cue && fin.cue.started) {
      check(Math.abs(e.audioCT - fin.beats[i]) < 0.22, `audio beat ${i + 1} aligned (δ=${(e.audioCT - fin.beats[i]).toFixed(3)}s)`, { audioCT: e.audioCT, beat: fin.beats[i] });
    }
  }
  eq(JSON.stringify(fin.lit.slice().sort()), JSON.stringify(['like', 'ni', 'wo'].sort()), 'only 我/喜欢/你 are lit');
  eq(fin.placed, 3, 'three tags placed');
  eq(fin.whisper.filter(Boolean).length, 4, 'all four whisper chars visible');
  check(fin.comma && fin.footer && !fin.replayHidden, 'comma, footer and replay visible');
  eq(fin.done, 'true', 'done persisted');
  eq(fin.phase, 'complete', 'phase complete');
  check(fin.connectors.every(Boolean), 'both connectors on');
  eq(fin.cue && fin.cue.name, 'finale', 'finale cue');
  check(fin.sr.includes('我喜欢你，仅你可见'), 'screen reader gets the complete phrase', fin.sr);
  await snap(page, '07-success-complete.png');
  await ctx.close();
});

await test('完成态刷新保持 + 再拼一次 + 键盘放置可用 + 无外部请求', async () => {
  const ctx = await makeContext({ storage: { [KEYS.reached]: 'true', [KEYS.done]: 'true', [KEYS.miss]: '0' } });
  const page = await ctx.newPage();
  const errs = [];
  const ext = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) ext.push(u); });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, 15000);
  await page.waitForTimeout(900);
  let st = await page.evaluate(() => ({ phase: window.SnowApp.state.phase, whisper: [...window.SnowApp.dom.whisperChars].every((e) => e.classList.contains('is-on')), replay: window.SnowApp.dom.replayBtn.classList.contains('is-on') && !window.SnowApp.dom.replayBtn.hidden, placed: window.SnowApp.charms.filter((c) => c.mode === 'placed').length, done: localStorage.getItem('snow_confess_done_v1') }));
  eq(st.phase, 'complete', 'reload keeps completed state');
  check(st.whisper && st.replay && st.placed === 3, 'final tableau restored', st);
  eq(st.done, 'true', 'done stays true');
  await snap(page, '08-complete-after-reload.png');

  // replay
  await page.click('#replay-btn');
  await waitFor(page, () => window.SnowApp.progress === 0 && window.SnowApp.interactive && window.SnowApp.state.phase === 'puzzle', null, 5000);
  st = await page.evaluate(() => ({ done: localStorage.getItem('snow_confess_done_v1'), whisper: [...window.SnowApp.dom.whisperChars].filter((e) => e.classList.contains('is-on')).length, placed: window.SnowApp.charms.filter((c) => c.mode === 'placed').length, hintOn: window.SnowApp.dom.loveHint.classList.contains('is-on'), hint: window.SnowApp.dom.loveHint.textContent }));
  eq(st.done, null, 'done cleared on replay');
  eq(st.whisper, 0, 'whisper hidden after replay');
  eq(st.placed, 0, 'tags return home');
  check(st.hintOn && st.hint.includes('轻轻拖动字牌'), 'hint restored after replay', st.hint);

  // keyboard placement: 我 then 喜欢 then 你
  for (const [id, n] of [['wo', 1], ['like', 2], ['ni', 3]]) {
    await page.evaluate((id) => { const a = window.SnowApp; const c = a.charmById(id); c.el.focus(); }, id);
    await page.keyboard.press('Enter');
    await waitFor(page, (n) => window.SnowApp.progress >= n, n, 5000);
  }
  await waitFor(page, () => window.SnowApp.finalComplete, null, 8000);
  eq(await page.evaluate(() => localStorage.getItem('snow_confess_done_v1')), 'true', 'keyboard completion persists done');
  eq(ext.length, 0, 'no external network requests: ' + ext.join(', '));
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

/* =========================================================================
   SUITE 3 · 音频：自动播放受阻提示、点击解锁、提示文案与静音
   ========================================================================= */
suite('3 · 音频解锁与播放对齐');

await test('自动播放被拦截 → 轻触「开启声音」后从当前时间点对齐播放；可静音/恢复', async () => {
  const ctx = await makeContext({ blockAudio: true, rolls: [0.99] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'miss');
  await page.waitForTimeout(1700);
  // jump audio timeline to 8.6s so the auto attempt + rejection happens quickly (music cue at 6.8s)
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - 8.6 * 1000; });
  await waitFor(page, () => window.SnowApp.audio.state === 'locked' && window.SnowApp.audio._autoplayTriedFor === 1, null, 6000);
  let st = await page.evaluate(() => ({ state: window.SnowApp.audio.state, label: window.SnowApp.dom.soundLabel.textContent, aria: window.SnowApp.dom.soundBtn.getAttribute('aria-label'), unlocked: window.SnowApp.audio.unlocked }));
  eq(st.state, 'locked', 'blocked autoplay shows locked state, not an error');
  eq(st.label, '轻触开启声音', 'lightweight sound hint label');
  check(/开启声音/.test(st.aria), 'accessible label explains sound unlock');
  await snap(page, '09-autoplay-blocked-hint.png');

  await page.locator('#sound-btn').click();
  await waitFor(page, () => window.SnowApp.audio.state === 'playing' && window.SnowApp.audio.cue.started, null, 5000);
  await page.waitForTimeout(500);
  st = await page.evaluate(() => { const a = window.SnowApp; const p = a.audio.players[a.audio.cue.playerIndex]; return { state: a.audio.state, label: a.dom.soundLabel.textContent, unlocked: a.audio.unlocked, ct: p.currentTime, t: a.state.timeline, paused: p.paused, vol: p.volume }; });
  eq(st.unlocked, true, 'gesture unlocks audio');
  eq(st.paused, false, 'audio playing');
  check(st.label === '雪夜有声', 'label switches to playing', st.label);
  check(Math.abs(st.ct - (st.t - 6.8)) < 0.5, 'audio joins at the aligned offset (not from 0)', { ct: st.ct, timeline: st.t });

  await page.locator('#sound-btn').click();
  await page.waitForTimeout(450);
  st = await page.evaluate(() => ({ state: window.SnowApp.audio.state, label: window.SnowApp.dom.soundLabel.textContent, vol: window.SnowApp.audio.players[window.SnowApp.audio.cue.playerIndex].volume }));
  eq(st.state, 'muted', 'mute toggles state');
  eq(st.label, '雪夜无声', 'mute label');
  check(st.vol < 0.05, 'volume lowered when muted');
  await page.locator('#sound-btn').click();
  await page.waitForTimeout(650);
  st = await page.evaluate(() => ({ state: window.SnowApp.audio.state, label: window.SnowApp.dom.soundLabel.textContent, vol: window.SnowApp.audio.players[window.SnowApp.audio.cue.playerIndex].volume }));
  eq(st.state, 'playing', 'unmute restores playing');
  eq(st.label, '雪夜有声', 'unmute label');
  check(st.vol > 0.2, 'volume restored after unmute', st.vol);
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

await test('声音锁定状态下点击刷新指引即可解锁，进入下一档时保持解锁（同文档重入）', async () => {
  const ctx = await makeContext({ blockAudio: true, rolls: [0.99, 0.1] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 1);
  await page.waitForTimeout(1600);
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - 8.4 * 1000; });
  await waitFor(page, () => window.SnowApp.audio.state === 'locked', null, 5000);
  await jumpToCta(page);
  await page.click('#refresh-cta');
  // roll 0.1 => hit: transition with arrival music
  await waitFor(page, () => window.SnowApp.state.view === 'transition' && window.SnowApp.audio.cue && window.SnowApp.audio.cue.name === 'arrival', null, 8000);
  await waitFor(page, () => window.SnowApp.audio.cue.started && window.SnowApp.audio.state === 'playing', null, 5000);
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => { const a = window.SnowApp; return { unlocked: a.audio.unlocked, state: a.audio.state, label: a.dom.soundLabel.textContent, cue: a.audio.cue.name, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), ct: a.audio.players[a.audio.cue.playerIndex].currentTime }; });
  eq(st.unlocked, true, 'clicking refresh guidance unlocks audio for the next entry');
  eq(st.state, 'playing', 'arrival music playing');
  eq(st.label, '雪夜有声', 'playing label');
  eq(st.cue, 'arrival', 'arrival cue');
  eq(st.reached, 'true', 'reached set');
  eq(st.miss, '0', 'miss reset');
  check(st.ct > 0.05 && st.ct < 3.5, 'arrival clip started near its beginning', st.ct);
  await waitFor(page, () => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 10000);
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

/* =========================================================================
   SUITE 4 · 过渡 / 验收台 / 纯静态约束
   ========================================================================= */
suite('4 · 过渡、验收台与静态约束');

await test('演示台「模拟中奖」走雪夜过渡；「第 4 次保底」用更强过渡；正常链接无验收入口', async () => {
  // First roll lands on tier1 so demo actions start from a clean miss page;
  // the second roll (after demo reset reload) deterministically misses again.
  const ctx = await makeContext({ rolls: [0.5, 0.99, 0.99, 0.99] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/?demo=1', { waitUntil: 'domcontentloaded' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'miss' || window.SnowApp.state.view === 'transition' || window.SnowApp.state.view === 'success');
  check(await page.evaluate(() => !document.querySelector('#demo-root').hidden), 'demo root visible with ?demo=1');
  await page.waitForTimeout(500);
  await page.click('#demo-fab');
  await page.click('[data-demo="hit"]');
  await waitFor(page, () => window.SnowApp.state.view === 'transition' && window.SnowApp.state.reason === 'random', null, 10000);
  let st = await page.evaluate(() => ({ reason: window.SnowApp.state.reason, hidden: document.querySelector('#transition').hidden, strong: document.querySelector('#transition').classList.contains('is-strong'), bloom: window.SnowApp.transitionBloom, reached: localStorage.getItem('snow_confess_reached_v1') }));
  eq(st.reason, 'random', 'random hit reason');
  eq(st.hidden, false, 'transition overlay visible');
  eq(st.strong, false, 'random transition not the strong variant');
  check(st.bloom >= 2.6 && st.bloom <= 4.2, 'bloom follows manifest', st.bloom);
  eq(st.reached, 'true', 'hit sets reached');
  await waitFor(page, () => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 10000);
  // now guarantee via demo panel
  await page.click('#demo-fab');
  await page.click('[data-demo="guarantee"]');
  await waitFor(page, () => window.SnowApp.state.view === 'transition' && window.SnowApp.state.reason === 'guaranteed', null, 10000);
  st = await page.evaluate(() => ({ reason: window.SnowApp.state.reason, strong: document.querySelector('#transition').classList.contains('is-strong'), hidden: document.querySelector('#transition').hidden, reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1') }));
  eq(st.reason, 'guaranteed', 'guarantee reason');
  eq(st.strong, true, 'guarantee uses stronger transition');
  eq(st.hidden, false, 'transition visible');
  eq(st.miss, '0', 'miss reset');
  eq(st.reached, 'true', 'reached true');
  await waitFor(page, () => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 10000);
  await snap(page, '10-demo-success-after-guarantee.png');

  // reset → reload with cleared storage
  await page.click('#demo-fab');
  await page.click('[data-demo="reset"]');
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view !== 'boot' && window.SnowApp.state.view !== 'idle', null, 10000);
  const cleared = await page.evaluate(() => ({ reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), done: localStorage.getItem('snow_confess_done_v1') }));
  eq(cleared.reached, null, 'reset clears reached');
  eq(cleared.done, null, 'reset clears done');
  eq(cleared.miss, '1', 'reset lets a fresh entry happen (forced miss → count 1)', cleared);

  // normal link has no demo UI
  const ctx2 = await makeContext({ rolls: [0.99] });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitFor(p2, () => window.SnowApp && window.SnowApp.state.view !== 'boot' && window.SnowApp.state.view !== 'idle', null, 10000);
  const normal = await p2.evaluate(() => ({ demoHidden: document.querySelector('#demo-root').hidden, demoFabVisible: getComputedStyle(document.querySelector('#demo-fab')).display !== 'none' && !document.querySelector('#demo-root').hidden }));
  eq(normal.demoHidden, true, 'normal URL has no acceptance drawer');
  eq(normal.demoFabVisible, false, 'normal URL has no acceptance FAB');
  await ctx2.close();
  eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await ctx.close();
});

await test('字体与图片资源全量自托管；无外链、无 404；标题/页面不包含现实个人信息', async () => {
  const ctx = await makeContext({ storage: { [KEYS.reached]: 'true', [KEYS.miss]: '0' } });
  const page = await ctx.newPage();
  const failed = [];
  const bad = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', (r) => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 15000);
  await page.waitForTimeout(700);
  const audit = await page.evaluate(async () => {
    const fonts = [...document.fonts].map((f) => ({ family: f.family, weight: f.weight, status: f.status }));
    const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src'), loaded: i.complete && i.naturalWidth > 0 }));
    const links = [...document.querySelectorAll('link[href], script[src], img[src]')].map((e) => e.getAttribute('href') || e.getAttribute('src')).filter((u) => /^https?:|^\/\//.test(u || ''));
    const text = document.body.innerText;
    return { fonts, imgs, links, text, title: document.title };
  });
  check(audit.fonts.filter((f) => f.status === 'loaded').length >= 4, 'self-hosted fonts loaded', audit.fonts);
  check(audit.imgs.every((i) => i.loaded), 'all visible images loaded', audit.imgs.filter((i) => !i.loaded));
  eq(audit.links.length, 0, 'no external script/style/img URLs in DOM');
  check(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(audit.text), 'no email-like personal info');
  check(!/(粉丝|粉丝数|年龄|岁|城市|微信号|电话|手机号)/.test(audit.text), 'no age/city/fans/contact fields');
  eq(bad.length, 0, 'no 4xx/5xx responses: ' + bad.join(' | '));
  eq(failed.length, 0, 'no failed requests: ' + failed.join(' | '));
  await ctx.close();
});

/* =========================================================================
   SUITE 5 · 关键视口布局断言（不靠截图肉眼）
   ========================================================================= */
suite('5 · 视口布局断言');

const vpList = [
  { name: '390x844', width: 390, height: 844, dpr: 2, mobile: true },
  { name: '360x740', width: 360, height: 740, dpr: 2, mobile: true },
  { name: '320x640', width: 320, height: 640, dpr: 2, mobile: true },
  { name: '1440x900', width: 1440, height: 900, dpr: 1, mobile: false },
  { name: '1920x1080', width: 1920, height: 1080, dpr: 1, mobile: false },
  { name: '844x390', width: 844, height: 390, dpr: 2, mobile: true }
];

for (const vp of vpList) {
  await test(`布局 ${vp.name}：6 吊牌/锚点/最全完成句均不出界、不重叠关键控件`, async () => {
    const ctx = await makeContext({ viewport: { width: vp.width, height: vp.height }, dpr: vp.dpr, mobile: vp.mobile, storage: { [KEYS.reached]: 'true', [KEYS.done]: 'true', [KEYS.miss]: '0' } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await waitFor(page, () => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, 15000);
    await page.waitForTimeout(500);
    const d = await page.evaluate(() => {
      const a = window.SnowApp;
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const overlaps = (p, q) => !(p.r <= q.x + 1 || q.r <= p.x + 1 || p.b <= q.y + 1 || q.b <= p.y + 1);
      const visCharms = a.charms.filter((c) => c.el.offsetParent !== null).map((c) => ({ id: c.cfg.id, ...rect(c.el) }));
      const topbar = rect(a.dom.topbar), sound = rect(a.dom.soundBtn), brand = rect(document.querySelector('.brand').getBoundingClientRect ? document.querySelector('.brand') : a.dom.topbar);
      const whisper = rect(a.dom.loveWhisper), footer = rect(a.dom.loveFooter), replay = rect(a.dom.replayBtn);
      const placed = a.charms.filter((c) => c.mode === 'placed').map((c) => ({ id: c.cfg.id, ...rect(c.el) }));
      const hit = (p, q) => overlaps(p, q);
      return {
        vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth, overflowY: document.documentElement.scrollHeight - innerHeight,
        visCharms, sound, brand, whisper, footer, replay, placed, topbar,
        charmOverlaps: visCharms.filter((c, i) => visCharms.slice(i + 1).some((o) => hit(c, o) && !(c.id === 'like' && o.id === 'wo'))).map((c) => c.id),
        whisperOff: whisper.x < 0 || whisper.r > innerWidth || whisper.b > innerHeight,
        placedOverlapWhisper: placed.some((p) => hit(p, whisper)),
        footerOverlapReplay: hit(footer, replay),
        clippedCharms: visCharms.filter((c) => c.x < -0.5 || c.y < -0.5 || c.r > innerWidth + 0.5 || c.b > innerHeight + 0.5).map((c) => c.id),
        soundOverBrand: hit(sound, brand),
        textClippedEls: ['.love-whisper', '.love-footer', '#replay-btn', '#sound-btn', '#cta-wrap'].map((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = rect(el); return { sel, x: r.x, r: r.r, y: r.y, b: r.b }; }).filter(Boolean)
      };
    });
    eq(d.overflowX, 0, 'no horizontal document overflow');
    eq(d.overflowY, 0, 'no vertical document overflow');
    eq(d.visCharms.length, 6, 'six visible charms');
    eq(d.clippedCharms.length, 0, 'no charm clipped: ' + d.clippedCharms.join(','));
    eq(d.whisperOff, false, 'whisper phrase fully inside viewport');
    eq(d.placedOverlapWhisper, false, 'placed tags do not cover 仅你可见');
    eq(d.footerOverlapReplay, false, 'footer does not overlap replay button');
    eq(d.soundOverBrand, false, 'sound control does not overlap brand');
    for (const p of d.placed) check(p.x >= 0 && p.r <= d.vw && p.y >= 0 && p.b <= d.vh, 'placed tag within viewport', p);
    check(d.visCharms.every((c) => c.w >= 56 && c.h >= 65), 'touch targets adequately sized');
    // non-key overlaps between home charms tolerated only if small; assert none
    eq(d.charmOverlaps.length, 0, 'home charms do not overlap each other: ' + d.charmOverlaps.join(','));
    eq(errs.length, 0, 'no page errors: ' + errs.join(' | '));
    await ctx.close();
  });
}

/* =========================================================================
   SUMMARY
   ========================================================================= */
console.log('\n============================================');
const failed = results.filter((r) => !r.ok);
console.log(`RESULT: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  for (const f of failed) console.log('  FAILED:', f.name, '—', f.error);
} else {
  console.log('ALL TESTS PASSED');
}
const report = { at: new Date().toISOString(), base: BASE, total: results.length, passed: results.length - failed.length, failed: failed.length, results };
fs.writeFileSync(path.join(ROOT, 'tools', 'tests', 'last-report.json'), JSON.stringify(report, null, 2));
await browser.close();
process.exit(failed.length ? 1 : 0);
