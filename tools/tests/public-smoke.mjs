#!/usr/bin/env node
/* 雪夜来信 · 公开 GitHub Pages 冒烟验收
   Run: node tools/tests/public-smoke.mjs   （或 npm run test:public）
   真实访问公开 HTTPS URL，不拦截请求、不注入测试随机数；网络超时放宽。
   输出：tools/tests/public-smoke-report.json、screenshots/deploy/public-smoke-*.png
   覆盖：正常入口、公开域 localStorage 到达态、真实拖拽三牌、完整定格的刷新保持、请求 / 外链 / 报错统计。
*/
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'deploy');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = process.env.SNOW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.SNOW_URL || 'https://yqo97.github.io/snow-letter';
const started = Date.now();
const stages = [];
let page;
const responses = [];
const failures = [];
const pageErrors = [];
const consoleErrors = [];
const ext = [];
const log = (...a) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s]`, ...a);

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
page = await ctx.newPage();
page.setDefaultTimeout(180000);
page.setDefaultNavigationTimeout(180000);
page.on('response', (r) => {
  const u = r.url();
  if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) ext.push(u);
  responses.push({ url: u.replace(BASE, ''), status: r.status(), ct: r.headers()['content-type'] || '' });
});
page.on('requestfailed', (r) => failures.push({ url: r.url().replace(BASE, ''), err: r.failure()?.errorText || 'failed' }));
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

async function stage(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    stages.push({ name, ok: true, ms: Date.now() - t, ...(detail || {}) });
    log(`PASS ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  } catch (e) {
    stages.push({ name, ok: false, ms: Date.now() - t, error: e.message });
    log(`FAIL ${name}: ${e.message}`);
    throw e;
  }
}
async function waitFn(fn, arg, timeout = 120000) {
  await page.waitForFunction(fn, arg, { timeout });
}
async function dragCharm(id, tx, ty) {
  const p = await page.evaluate((id) => { const c = window.SnowApp.charmById(id); return { x: c.x, y: c.y }; }, id);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.waitForTimeout(40);
  for (let i = 1; i <= 14; i++) { await page.mouse.move(p.x + (tx - p.x) * i / 14, p.y + (ty - p.y) * i / 14); await page.waitForTimeout(12); }
  await page.waitForTimeout(90);
  await page.mouse.up();
}

let report = { base: BASE, startedAt: new Date().toISOString(), stages, ok: false };
try {
  await stage('normal entry loads over HTTPS from GitHub Pages', async () => {
    const t0 = Date.now();
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await waitFn(() => window.SnowApp && window.SnowApp.state && ['miss', 'transition', 'success'].includes(window.SnowApp.state.view), null, 120000);
    const st = await page.evaluate(() => ({ origin: location.origin, pathname: location.pathname, title: document.title, view: window.SnowApp.state.view, lang: document.documentElement.lang }));
    assert.equal(st.title, '雪夜来信');
    assert.equal(st.origin, 'https://yqo97.github.io');
    assert.equal(st.pathname, '/snow-letter/');
    assert.ok(['miss', 'transition', 'success'].includes(st.view));
    // Let background image/font/audio preloads finish before deliberately navigating away.
    await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
    return { navigationMs: Date.now() - t0, ...st };
  });

  await stage('reached state persists on public origin and shows puzzle', async () => {
    await page.evaluate(() => { localStorage.setItem('snow_confess_reached_v1', 'true'); localStorage.setItem('snow_confess_miss_count_v1', '0'); localStorage.removeItem('snow_confess_done_v1'); });
    await page.goto(BASE + '/?demo=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await waitFn(() => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, 180000);
    const st = await page.evaluate(() => ({
      origin: location.origin, view: window.SnowApp.state.view, phase: window.SnowApp.state.phase,
      reached: localStorage.getItem('snow_confess_reached_v1'), miss: localStorage.getItem('snow_confess_miss_count_v1'), done: localStorage.getItem('snow_confess_done_v1'),
      charms: window.SnowApp.charms.length, demoVisible: !window.SnowApp.dom.demoRoot.hidden,
      anchors: window.SnowApp.getAnchorCenters(), bg: getComputedStyle(document.querySelector('#bg-portrait')).backgroundImage || document.querySelector('#bg-portrait').currentSrc || document.querySelector('#bg-portrait').src,
    }));
    assert.equal(st.origin, 'https://yqo97.github.io');
    assert.equal(st.view, 'success');
    assert.equal(st.phase, 'puzzle');
    assert.equal(st.reached, 'true');
    assert.equal(st.charms, 6);
    assert.equal(st.demoVisible, true);
    assert.equal(st.anchors.length, 3);
    return st;
  });

  await stage('drag 我 → 喜欢 → 你 completes 我喜欢你，仅你可见 on public site', async () => {
    await page.waitForTimeout(900);
    const anchors = await page.evaluate(() => window.SnowApp.getAnchorCenters());
    const ids = ['wo', 'like', 'ni'];
    for (let i = 0; i < 3; i++) {
      await dragCharm(ids[i], anchors[i].x, anchors[i].y);
      await waitFn((n) => window.SnowApp.progress >= n && (window.SnowApp.finalRunning || !window.SnowApp.lockBusy), i + 1, 30000);
      log(`  placed ${ids[i]} (progress=${await page.evaluate(() => window.SnowApp.progress)})`);
      await page.waitForTimeout(250);
    }
    await waitFn(() => window.SnowApp.finalComplete && window.SnowApp.dom.replayBtn.classList.contains('is-on'), null, 120000);
    const fin = await page.evaluate(() => ({
      progress: window.SnowApp.progress, phase: window.SnowApp.state.phase, finalComplete: window.SnowApp.finalComplete,
      done: localStorage.getItem('snow_confess_done_v1'), lit: window.SnowApp.charms.filter((c) => c.el.classList.contains('is-lit')).map((c) => c.cfg.id),
      whisperOn: [...window.SnowApp.dom.whisperChars].filter((e) => e.classList.contains('is-on')).length,
      comma: window.SnowApp.dom.loveComma.classList.contains('is-on'), footer: window.SnowApp.dom.loveFooter.classList.contains('is-on'),
      finalText: (document.querySelector('#love-stage')?.innerText || '').replace(/\s+/g, ' ').trim(),
      bodyText: document.body.innerText.replace(/\s+/g, ' '),
    }));
    assert.equal(fin.progress, 3);
    assert.equal(fin.phase, 'complete');
    assert.equal(fin.finalComplete, true);
    assert.equal(fin.done, 'true');
    assert.equal(fin.whisperOn, 4);
    assert.equal(fin.comma, true);
    assert.equal(fin.footer, true);
    assert.ok(fin.bodyText.includes('仅') && fin.bodyText.includes('见'), 'whisper visible in page text');
    await page.screenshot({ path: path.join(OUT, 'public-smoke-complete.png') });
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
    return fin;
  });

  await stage('reload keeps completed success state', async () => {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await waitFn(() => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, 180000);
    const st = await page.evaluate(() => ({ view: window.SnowApp.state.view, phase: window.SnowApp.state.phase, finalComplete: window.SnowApp.finalComplete, done: localStorage.getItem('snow_confess_done_v1'), demoHidden: document.querySelector('#demo-root').hidden }));
    assert.equal(st.view, 'success');
    assert.equal(st.phase, 'complete');
    assert.equal(st.finalComplete, true);
    assert.equal(st.done, 'true');
    assert.equal(st.demoHidden, true);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, 'public-smoke-reload-complete.png') });
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
    return st;
  });

  await stage('all live requests succeeded, same-origin only, no page errors', async () => {
    const counts = { total: responses.length, sameOrigin200: responses.filter((r) => r.status === 200).length, failed: failures.length, external: ext.length, pageErrors: pageErrors.length, consoleErrors: consoleErrors.length };
    const bad = responses.filter((r) => r.status >= 400);
    assert.equal(bad.length, 0, 'HTTP errors: ' + JSON.stringify(bad.slice(0, 5)));
    assert.equal(failures.length, 0, 'request failures: ' + JSON.stringify(failures.slice(0, 5)));
    assert.equal(ext.length, 0, 'external requests: ' + JSON.stringify(ext.slice(0, 5)));
    assert.equal(pageErrors.length, 0, 'page errors: ' + JSON.stringify(pageErrors.slice(0, 5)));
    return counts;
  });

  report.ok = true;
} catch (e) {
  report.error = e.message;
  try { await page.screenshot({ path: path.join(OUT, 'public-smoke-failure.png') }); } catch {}
} finally {
  report.finishedAt = new Date().toISOString();
  report.elapsedSec = Math.round((Date.now() - started) / 1000);
  report.responses = responses;
  report.failures = failures;
  report.external = ext;
  report.pageErrors = pageErrors;
  report.consoleErrors = consoleErrors;
  fs.writeFileSync(path.join(ROOT, 'tools', 'tests', 'public-smoke-report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
const summary = { ok: report.ok, elapsedSec: report.elapsedSec, stages: stages.map((s) => ({ name: s.name, ok: s.ok, ms: s.ms })), responses: responses.length, failures: failures.length, pageErrors: pageErrors.length };
console.log('PUBLIC_SMOKE_RESULT ' + JSON.stringify(summary));
process.exit(report.ok ? 0 : 1);
