import { chromium } from 'playwright-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({viewport:{width:390,height:844}})).newPage();
page.on('pageerror', e=>console.log('PAGEERROR', e.message, e.stack));
page.on('console', m=>{ if(m.type()==='error'||m.type()==='warning') console.log('CONSOLE', m.type(), m.text()); });
await page.goto('http://127.0.0.1:8765/?demo=1', {waitUntil:'domcontentloaded'});
await page.waitForTimeout(800);
await page.click('#demo-fab'); await page.click('[data-demo="puzzle"]');
await page.waitForFunction(()=>window.SnowApp && window.SnowApp.interactive && window.SnowApp.state.view==='success', null, {timeout:15000});
await page.waitForTimeout(700);
const snap = async (label) => console.log(label, JSON.stringify(await page.evaluate(()=>{const a=window.SnowApp; return {view:a.state.view, phase:a.state.phase, t:+a.state.successT.toFixed(3), raf:a.rafId, progress:a.progress, lock:a.lockBusy, mode:a.charmById('wo').mode, anim:!!a.charmById('wo').anim, interactions:a.interactive, finalRun:a.finalRunning, now:+performance.now().toFixed(0)}})));
await snap('before');
await page.evaluate(()=>document.querySelector('.charm[data-id="wo"]').focus());
await page.keyboard.press('Enter');
await snap('after enter');
for(let i=0;i<5;i++){ await page.waitForTimeout(250); await snap('wait'+i); }
await browser.close();
