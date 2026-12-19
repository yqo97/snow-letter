import { chromium } from 'playwright-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--enable-webgl'] });
const page = await (await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'zh-CN'})).newPage();
page.on('pageerror', e=>console.log('PAGEERROR', e.message, e.stack));
page.on('console', m=>{ if(m.type()==='error') console.log('CONSOLE', m.text()); });
await page.goto('http://127.0.0.1:8765/?demo=1', {waitUntil:'domcontentloaded'});
await page.waitForTimeout(700);
await page.click('#demo-fab'); await page.click('[data-demo="puzzle"]');
await page.waitForFunction(()=>window.SnowApp && window.SnowApp.interactive && window.SnowApp.state.view==='success', null, {timeout:15000});
await page.waitForTimeout(700);
const snap = async (label) => console.log(label, JSON.stringify(await page.evaluate(()=>{const a=window.SnowApp; return {t:+a.state.successT.toFixed(2), progress:a.progress, lock:a.lockBusy, finalRun:a.finalRunning, finalComplete:a.finalComplete, stage:a.finalStage, audio:a.audio.state, cue:a.audio.cue&&{n:a.audio.cue.name,started:a.audio.cue.started,ct:+a.audio.players[a.audio.cue.playerIndex].currentTime.toFixed(2),paused:a.audio.players[a.audio.cue.playerIndex].paused}, whisper:[...a.dom.whisperChars].map(e=>e.classList.contains('is-on')?'1':'0').join(''), comma:a.dom.loveComma.classList.contains('is-on'), footer:a.dom.loveFooter.classList.contains('is-on'), replay:!a.dom.replayBtn.hidden&&a.dom.replayBtn.classList.contains('is-on')}})));
for (const [id, n] of [['wo',1],['like',2],['ni',3]]) {
  await page.evaluate((id)=>document.querySelector(`.charm[data-id="${id}"]`).focus(), id);
  await page.keyboard.press('Enter');
  await page.waitForFunction((n)=>window.SnowApp.progress>=n, n, {timeout:6000});
  await snap('placed '+id);
}
for (let i=0;i<10;i++){ await page.waitForTimeout(300); await snap('t'+i); }
await browser.close();
