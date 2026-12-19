import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'screenshots', 'dev');
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text()); });
await page.goto('http://127.0.0.1:8765/?demo=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
await page.click('#demo-fab');
await page.click('[data-demo="puzzle"]');
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(OUT, '20-success-puzzle.png') });
const info = await page.evaluate(() => {
  const a = window.SnowApp;
  return {
    view: a.state.view, phase: a.state.phase, progress: a.progress,
    charms: a.charms.map(c => ({ id: c.cfg.id, char: c.cfg.char, x: Math.round(c.x), y: Math.round(c.y), w: c.width, h: c.height, mode: c.mode })),
    anchors: a.getAnchorCenters(), hint: a.dom.loveHint.textContent, hintCls: a.dom.loveHint.className
  };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: path.join(OUT, '21-success-hint.png') });

async function dragCharm(id, targetX, targetY) {
  const box = await page.evaluate((id) => {
    const a = window.SnowApp; const c = a.charmById(id);
    return { x: c.x, y: c.y };
  }, id);
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.waitForTimeout(80);
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(box.x + (targetX - box.x) * i / steps, box.y + (targetY - box.y) * i / steps);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(100);
  await page.mouse.up();
}

// wrong drag: 我 -> anchor 1
const anchors = info.anchors;
await dragCharm('wo', anchors[1].x, anchors[1].y);
await page.waitForTimeout(380);
await page.screenshot({ path: path.join(OUT, '22-success-wrong.png') });
console.log('after wrong:', JSON.stringify(await page.evaluate(() => ({ progress: window.SnowApp.progress, hint: window.SnowApp.dom.loveHint.textContent, woMode: window.SnowApp.charmById('wo').mode }))));
await page.waitForTimeout(900);

// correct 1
await dragCharm('wo', anchors[0].x, anchors[0].y);
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, '23-success-first.png') });
console.log('after 1:', JSON.stringify(await page.evaluate(() => ({ progress: window.SnowApp.progress, hint: window.SnowApp.dom.loveHint.textContent }))));
// correct 2
await dragCharm('like', anchors[1].x, anchors[1].y);
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, '24-success-second.png') });
console.log('after 2:', JSON.stringify(await page.evaluate(() => ({ progress: window.SnowApp.progress, hint: window.SnowApp.dom.loveHint.textContent }))));
// correct 3
await dragCharm('ni', anchors[2].x, anchors[2].y);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '25-success-lit-wo.png') });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '26-success-lit-like.png') });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, '27-success-lit-ni.png') });
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(OUT, '28-success-whisper.png') });
await page.waitForTimeout(2400);
await page.screenshot({ path: path.join(OUT, '29-success-complete.png') });
console.log('after 3:', JSON.stringify(await page.evaluate(() => {
  const a = window.SnowApp; return { progress: a.progress, finalRunning: a.finalRunning, finalComplete: a.finalComplete, stage: a.finalStage, phase: a.state.phase, beats: a.revealBeats, audio: a.audio.state, cue: a.audio.cue && { name: a.audio.cue.name, started: a.audio.cue.started, time: a.audio.players[a.audio.cue.playerIndex].currentTime }, whisper: [...a.dom.whisperChars].map(e => e.className), comma: a.dom.loveComma.className, replayHidden: a.dom.replayBtn.hidden, replayCls: a.dom.replayBtn.className };
}), null, 2));
await browser.close();
