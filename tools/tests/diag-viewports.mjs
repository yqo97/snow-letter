// Visual QA across target viewports. Uses ?demo=1 only to jump to states.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'viewports');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.SNOW_URL || 'http://127.0.0.1:8765';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];

const VIEWPORTS = [
  { name: '390x844', w: 390, h: 844, mobile: true, dpr: 2, modes: ['word', 'pile3', 'cta3', 'puzzle', 'final'] },
  { name: '360x740', w: 360, h: 740, mobile: true, dpr: 2, modes: ['cta3', 'puzzle', 'final'] },
  { name: '320x640', w: 320, h: 640, mobile: true, dpr: 2, modes: ['cta3', 'puzzle', 'final'] },
  { name: '1440x900', w: 1440, h: 900, mobile: false, dpr: 1, modes: ['word', 'pile3', 'cta3', 'puzzle', 'final'] },
  { name: '1920x1080', w: 1920, h: 1080, mobile: false, dpr: 1, modes: ['cta3', 'puzzle', 'final'] },
  { name: '768x1024', w: 768, h: 1024, mobile: true, dpr: 1, modes: ['puzzle', 'final'] },
  { name: '844x390', w: 844, h: 390, mobile: true, dpr: 2, modes: ['word', 'cta3', 'puzzle', 'final'] }
];

const jump = async (page, tier, sec) => {
  await page.evaluate(({ tier, sec }) => {
    const a = window.SnowApp;
    a.sceneStartPerf = performance.now() - sec * 1000;
  }, { tier, sec });
};

async function capture(vp, mode) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'zh-CN' });
  await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(vp.name + '/' + mode + ' PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(vp.name + '/' + mode + ' CONSOLE ' + m.text()); });
  const file = path.join(OUT, `${vp.name}-${mode}.png`);
  try {
    await page.goto(BASE + '/?demo=1', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(650);
    if (mode === 'puzzle' || mode === 'final') {
      await page.click('#demo-fab');
      await page.click(`[data-demo="${mode}"]`);
      await page.waitForFunction(() => window.SnowApp && window.SnowApp.state.view === 'success' && (window.SnowApp.state.phase === 'complete' || window.SnowApp.interactive), null, { timeout: 15000 });
      await page.waitForTimeout(1300);
    } else {
      await page.click('#demo-fab');
      await page.click('[data-demo="miss3"]');
      await page.waitForFunction(() => window.SnowApp && window.SnowApp.state.view === 'miss' && window.SnowApp.state.tier === 3, null, { timeout: 15000 });
      const tl = await page.evaluate(() => ({ drop: window.SnowApp.timeline.drop, cta: window.SnowApp.timeline.ctaAt }));
      if (mode === 'word') { await jump(page, 3, 6.15); await page.waitForTimeout(420); }
      else if (mode === 'pile3') { await jump(page, 3, tl.drop - 0.55); await page.waitForTimeout(350); }
      else if (mode === 'cta3') { await jump(page, 3, tl.cta + 0.15); await page.waitForTimeout(1650); }
    }
    await page.waitForTimeout(120);
    await page.screenshot({ path: file });
    const diag = await page.evaluate(() => {
      const a = window.SnowApp;
      const get = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
      const out = { view: a.state.view, phase: a.state.phase, tier: a.state.tier, vw: innerWidth, vh: innerHeight, overflowX: document.documentElement.scrollWidth - innerWidth, overflowY: document.documentElement.scrollHeight - innerHeight };
      if (a.charms) {
        out.charms = a.charms.map(c => ({ id: c.cfg.id, mode: c.mode, rect: c.width ? [Math.round(c.x - c.width / 2), Math.round(c.y - c.height / 2), Math.round(c.x + c.width / 2), Math.round(c.y + c.height / 2)] : get(c.el) }));
        out.anchors = a.getAnchorCenters().map(p => [Math.round(p.x), Math.round(p.y)]);
        out.hint = { on: a.dom.loveHint.classList.contains('is-on'), rect: get(a.dom.loveHint), text: a.dom.loveHint.textContent };
        out.whisper = get(a.dom.loveWhisper);
        out.footer = get(a.dom.loveFooter);
        out.replay = get(a.dom.replayBtn);
        out.topbar = get(a.dom.topbar);
        out.sound = get(a.dom.soundBtn);
      }
      if (a.state.view === 'miss') { out.cta = { on: a.ctaShown, cls: a.dom.ctaWrap.className, rect: get(a.dom.ctaWrap), btnRect: get(a.dom.refreshCta) }; out.pile = a.mound.getDisplayRect(); }
      return out;
    });
    console.log(vp.name, mode, JSON.stringify(diag));
  } catch (e) {
    console.log(vp.name, mode, 'ERROR', e.message.split('\n')[0]);
    errors.push(vp.name + '/' + mode + ' ' + e.message.split('\n')[0]);
  }
  await ctx.close();
}

const only = process.argv[2];
for (const vp of VIEWPORTS) {
  if (only && vp.name !== only) continue;
  for (const mode of vp.modes) await capture(vp, mode);
}
console.log('ERRORS', errors.length, errors.join('\n'));
await browser.close();
