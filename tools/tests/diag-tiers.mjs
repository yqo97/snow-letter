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

async function shootAt(tier, marks) {
  await page.click('#demo-fab');
  await page.click(`[data-demo="miss${tier}"]`);
  await page.waitForFunction((t) => window.SnowApp && window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === t, tier, { timeout: 15000 });
  for (const [sec, name] of marks) {
    await page.waitForFunction(({ sec, tier }) => { const a = window.SnowApp; return a.state.view !== 'miss' || a.state.tier !== tier || a.state.timeline >= sec; }, { sec, tier }, { timeout: 40000 });
    const st = await page.evaluate(() => { const a = window.SnowApp; return { t: +a.state.timeline.toFixed(2), view: a.state.view, cta: a.ctaShown, rect: a.mound.getDisplayRect(), grow: +a.mound.state.grow.toFixed(2), melt: +a.mound.state.melt.toFixed(2), charge: +a.mound.state.charge.toFixed(2), dust: a.fx.dust.length, glints: a.fx.glints.length, shards: a.fx.shards.length, run: a.finalRunning }; });
    await page.screenshot({ path: path.join(OUT, name) });
    const st2 = await page.evaluate(() => { const a = window.SnowApp; return { t: +a.state.timeline.toFixed(2), melt: +a.mound.state.melt.toFixed(2), cta: a.ctaShown }; });
    console.log(name, JSON.stringify({ before: st, after: st2 }));
  }
  await page.waitForTimeout(900);
}
await shootAt(2, [[14.8, '50-tier2-full.png'], [17.8, '51-tier2-charge.png'], [18.78, '52-tier2-drop.png'], [19.2, '53-tier2-melt-a.png'], [19.7, '54-tier2-melt-b.png'], [20.95, '55-tier2-cta.png']]);
await shootAt(3, [[15.8, '60-tier3-full.png'], [18.05, '61-tier3-charge.png'], [19.15, '62-tier3-drop.png'], [19.55, '63-tier3-melt-a.png'], [20.0, '64-tier3-melt-b.png'], [21.05, '65-tier3-cta.png']]);
await browser.close();
