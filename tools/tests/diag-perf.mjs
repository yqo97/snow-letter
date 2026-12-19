import { chromium } from 'playwright-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const cases = [
  ['default', { headless: true, args: [] }],
  ['d3d11-headless', { headless: true, args: ['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--enable-webgl'] }],
  ['default-new-headless', { headless: true, channel: 'chromium', args: ['--headless=new'] }],
  ['headed', { headless: false, args: ['--window-position=-2000,-2000','--window-size=440,900'] }],
];
for (const [name, opts] of cases) {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: EDGE, ...opts });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => console.log(name, 'PAGEERR', e.message));
    await page.goto('http://127.0.0.1:8765/?demo=1', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(700);
    await page.click('#demo-fab');
    await page.click('[data-demo="puzzle"]');
    await page.waitForFunction(() => window.SnowApp && window.SnowApp.interactive && window.SnowApp.state.view === 'success', null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => new Promise((resolve) => {
      let n = 0; const t0 = performance.now();
      const gl = window.SnowApp.mound.gl;
      const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'no-webgl';
      function tick() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else resolve({ fps: +(n / 2).toFixed(1), renderer, t0: Math.round(t0) }); }
      requestAnimationFrame(tick);
    }));
    console.log(name, JSON.stringify(res));
  } catch (e) { console.log(name, 'ERR', e.message.split('\n')[0]); }
  if (browser) await browser.close();
}
