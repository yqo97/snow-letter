// Clean hero screenshots without the acceptance FAB. Seeds localStorage via addInitScript.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'final');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://127.0.0.1:8765';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];

async function makePage(vp, { storage = {}, roll = 0.99 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'zh-CN' });
  await ctx.addInitScript(({ storage, roll }) => {
    try { Error.stackTraceLimit = 40; } catch (e) {}
    window.__testRolls = [roll];
    const orig = Math.random.bind(Math);
    Math.random = () => {
      const st = (new Error()).stack || '';
      if (/enterInitial|enterAfterCta/.test(st) && window.__testRolls.length) return window.__testRolls.shift();
      return orig();
    };
    for (const [k, v] of Object.entries(storage)) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  }, { storage, roll });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page };
}

async function shot(vp, name, opts, setup) {
  const { ctx, page } = await makePage(vp, opts);
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.SnowApp && window.SnowApp.state.view !== 'boot' && window.SnowApp.state.view !== 'idle', null, { timeout: 15000 });
  await setup(page);
  await page.screenshot({ path: path.join(OUT, name) });
  console.log('shot', name);
  await ctx.close();
}

const mobile = { w: 390, h: 844, dpr: 2, mobile: true };
const desktop = { w: 1440, h: 900, dpr: 1, mobile: false };
const tablet = { w: 768, h: 1024, dpr: 1, mobile: true };

// ---- mobile ----
await shot(mobile, '01-mobile-miss-word.png', { storage: { snow_confess_miss_count_v1: '2' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - 6.15 * 1000; });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.SnowApp.state.view = 'idle'; });
  await page.waitForTimeout(80);
});
await shot(mobile, '02-mobile-miss-burst.png', { storage: { snow_confess_miss_count_v1: '2' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - (a.timeline.drop + 0.34) * 1000; });
  await page.waitForFunction(() => window.SnowApp.burstFired, null, { timeout: 5000 });
  await page.waitForTimeout(70);
  await page.evaluate(() => { window.SnowApp.state.view = 'idle'; });
  await page.waitForTimeout(60);
});
await shot(mobile, '03-mobile-miss-cta.png', { storage: { snow_confess_miss_count_v1: '2' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - (a.timeline.ctaAt + 0.2) * 1000; });
  await page.waitForFunction(() => window.SnowApp.ctaShown, null, { timeout: 6000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.SnowApp.state.view = 'idle'; });
  await page.waitForTimeout(60);
});
await shot(mobile, '04-mobile-success-puzzle.png', { storage: { snow_confess_reached_v1: 'true', snow_confess_miss_count_v1: '0' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, { timeout: 15000 });
  await page.waitForTimeout(1600);
});
await shot(mobile, '05-mobile-success-complete.png', { storage: { snow_confess_reached_v1: 'true', snow_confess_done_v1: 'true', snow_confess_miss_count_v1: '0' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, { timeout: 15000 });
  await page.waitForTimeout(1900);
});

// ---- tablet ----
await shot(tablet, '06-tablet-success-complete.png', { storage: { snow_confess_reached_v1: 'true', snow_confess_done_v1: 'true', snow_confess_miss_count_v1: '0' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, { timeout: 15000 });
  await page.waitForTimeout(1800);
});

// ---- desktop ----
await shot(desktop, '07-desktop-miss-word.png', { storage: { snow_confess_miss_count_v1: '2' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - 6.15 * 1000; });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.SnowApp.state.view = 'idle'; });
  await page.waitForTimeout(80);
});
await shot(desktop, '08-desktop-miss-cta.png', { storage: { snow_confess_miss_count_v1: '2' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.SnowApp; a.sceneStartPerf = performance.now() - (a.timeline.ctaAt + 0.2) * 1000; });
  await page.waitForFunction(() => window.SnowApp.ctaShown, null, { timeout: 6000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.SnowApp.state.view = 'idle'; });
  await page.waitForTimeout(80);
});
await shot(desktop, '09-desktop-success-puzzle.png', { storage: { snow_confess_reached_v1: 'true', snow_confess_miss_count_v1: '0' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, { timeout: 15000 });
  await page.waitForTimeout(1700);
});
await shot(desktop, '10-desktop-success-complete.png', { storage: { snow_confess_reached_v1: 'true', snow_confess_done_v1: 'true', snow_confess_miss_count_v1: '0' } }, async (page) => {
  await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.state.phase === 'complete', null, { timeout: 15000 });
  await page.waitForTimeout(1900);
});
console.log('ERRORS', errors.length, errors.join('\n'));
await browser.close();
