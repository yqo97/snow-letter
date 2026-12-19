import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto('http://127.0.0.1:8765/?demo=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
await page.click('#demo-fab');
await page.click('[data-demo="miss1"]');
await page.waitForTimeout(15500);
const info = await page.evaluate(() => {
  const a = window.SnowApp;
  const m = a.mound;
  return {
    state: m.state, info: m.info(), gl: !!m.gl, mode: m.mode, ctx2d: !!m.ctx2d, srcW: m.sourceW, srcH: m.sourceH,
    rect: m.getDisplayRect(),
    canvas: { w: a.dom.pileCanvas.width, h: a.dom.pileCanvas.height, cs: getComputedStyle(a.dom.pileCanvas).cssText },
    glErr: m.gl ? m.gl.getError() : null,
    fallback: !!m.source, isCanvas: m.source && m.source.tagName,
    fxMode: a.fx.mode, flakeCount: a.fx.flakes.length, intensity: a.fx.intensity,
    t: a.currentT, tl: a.timeline,
    pileClass: a.dom.pileCanvas.className
  };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: path.join(ROOT, 'screenshots', 'dev', 'diag-15.png') });
await browser.close();
