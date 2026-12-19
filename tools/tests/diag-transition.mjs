import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'dev');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message, e.stack));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto('http://127.0.0.1:8765/?demo=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(700);
await page.click('#demo-fab');
await page.click('[data-demo="hit"]');
await page.waitForFunction(() => window.SnowApp && window.SnowApp.state.view === 'transition', null, { timeout: 15000 });
const t0 = Date.now();
const waitT = async (sec) => {
  await page.waitForFunction((s) => window.SnowApp.state.successT >= s || window.SnowApp.state.view === 'success', sec, { timeout: 12000 });
};
const snap = async (name) => {
  await page.screenshot({ path: path.join(OUT, name) });
  const d = await page.evaluate(() => {
    const a = window.SnowApp;
    return { view: a.state.view, t: +a.state.successT.toFixed(2), phase: a.state.phase, interactive: a.interactive, transitionHidden: a.dom.transitionEl.hidden, trCls: a.dom.transitionEl.className, audio: a.audio.state, cue: a.audio.cue && { n: a.audio.cue.name, started: a.audio.cue.started, ct: +a.audio.players[a.audio.cue.playerIndex].currentTime.toFixed(2) }, hint: a.dom.loveHint.className, srReady: a.dom.successScene.classList.contains('is-ready') };
  });
  console.log(name, JSON.stringify(d));
};
await waitT(1.1); await snap('40-transition-1.png');
await waitT(2.4); await snap('41-transition-2.png');
await waitT(3.3); await snap('42-transition-hush.png');
await waitT(3.85); await snap('43-transition-bloom.png');
await waitT(4.25); await snap('44-transition-fade.png');
await page.waitForFunction(() => window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, { timeout: 5000 });
await page.waitForTimeout(500); await snap('45-success-after-transition.png');
await page.waitForTimeout(900); await snap('46-success-hint.png');
await browser.close();
