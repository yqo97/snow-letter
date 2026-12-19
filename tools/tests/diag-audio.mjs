import { chromium } from 'playwright-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, locale: 'zh-CN' });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
page.on('request', r => { if (r.url().endsWith('.mp3')) console.log('REQ', r.url().split('/').pop()); });
await page.goto('http://127.0.0.1:8765/?demo=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
await page.click('#demo-fab');
await page.click('[data-demo="puzzle"]');
await page.waitForFunction(() => window.SnowApp && window.SnowApp.state.view === 'success' && window.SnowApp.interactive, null, { timeout: 15000 });
await page.waitForTimeout(900);
const dump = async (label) => {
  const d = await page.evaluate(() => {
    const a = window.SnowApp; const au = a.audio;
    return {
      view: a.state.view, t: a.state.successT.toFixed(2), phase: a.state.phase, progress: a.progress, stage: a.finalStage, finalRunning: a.finalRunning, finalComplete: a.finalComplete,
      audio: { state: au.state, unlocked: au.unlocked, lastT: au._lastTimeline, autoplay: au._autoplayTriedFor, token: au._playToken,
        cue: au.cue && { name: au.cue.name, startAt: au.cue.startAt, started: au.cue.started, starting: au.cue.starting, token: au.cue.token, idx: au.cue.playerIndex },
        outgoing: au._outgoing.map(o => ({ idx: o.idx, dur: o.dur })),
        players: au.players.map((p, i) => ({ i, ds: p.dataset.cue, pre: p.dataset.preload, src: p.src.split('/').pop(), paused: p.paused, rs: p.readyState, ns: p.networkState, dur: p.duration, ct: +p.currentTime.toFixed(2), vol: +p.volume.toFixed(2), err: p.error && p.error.code, muted: p.muted }))
      },
      classes: [...a.dom.whisperChars].map(e => e.className), comma: a.dom.loveComma.className, replayHidden: a.dom.replayBtn.hidden
    };
  });
  console.log('\n==', label, '==\n', JSON.stringify(d, null, 1));
};
await dump('puzzle ready');
for (const id of ['wo', 'like', 'ni']) {
  await page.locator(`.charm[data-id="${id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  await dump('after ' + id);
}
await page.waitForTimeout(2000);
await dump('+2s');
await page.waitForTimeout(2000);
await dump('+4s');
await browser.close();
