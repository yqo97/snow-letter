// Quick developer smoke: open ?demo=1, enter tier 1, capture frames and console errors.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'dev');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = process.env.SNOW_URL || 'http://127.0.0.1:8765';

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-webgl', '--hide-scrollbars']
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN'
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push('PAGEERROR: ' + e.message); console.log('PAGEERROR:', e.message); });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text()); });
page.on('requestfailed', (r) => console.log('REQFAIL', r.url(), r.failure()?.errorText));

await page.goto(URL + '/?demo=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, '00-boot.png') });
await page.click('#demo-fab');
await page.waitForTimeout(250);
await page.screenshot({ path: path.join(OUT, '01-demo-panel.png') });
await page.click('[data-demo="miss1"]');
const t0 = Date.now();
const at = async (sec, name) => {
  const wait = sec * 1000 - (Date.now() - t0);
  if (wait > 0) await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(OUT, name) });
  const st = await page.evaluate(() => {
    const a = window.SnowApp;
    return a ? { view: a.state.view, phase: a.state.phase, tier: a.state.tier, t: a.state.timeline, audio: a.audio.state, dt: a.audio.cue ? { name: a.audio.cue.name, started: a.audio.cue.started, starting: a.audio.cue.starting, startAt: a.audio.cue.startAt, time: a.audio.players[a.audio.cue.playerIndex].currentTime.toFixed(2), paused: a.audio.players[a.audio.cue.playerIndex].paused } : null } : null;
  });
  console.log(name, JSON.stringify(st));
};
await at(2.0, '02-letters-2s.png');
await at(4.7, '03-word-forming.png');
await at(6.2, '04-word-hold.png');
await at(8.2, '05-dissolve.png');
await at(14.0, '06-snow-pile.png');
await at(18.0, '07-charge.png');
await at(18.9, '08-melt.png');
await at(20.2, '09-melt-peak.png');
await at(22.2, '10-cta.png');
console.log('ERRORS:', errors.length, errors.join('\n'));
await browser.close();
