import { chromium } from 'playwright-core';
import path from 'node:path';
const OUT='G:\\dsh-workspace\\default-workspace\\snow-confess\\screenshots\\dev';
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:EDGE,headless:true,args:['--use-angle=d3d11','--enable-gpu','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const page=await (await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'zh-CN'})).newPage();
page.on('pageerror',e=>console.log('PAGEERR',e.message));
await page.goto('http://127.0.0.1:8765/?demo=1',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(700);
// hide demo fab for cleaner visual review
await page.evaluate(()=>{ const a=window.SnowApp; a.audio.manifest.tracks.arrival.bloom=7.0; a.audio.manifest.tracks.arrival.hush=6.35; a.dom.demoFab.style.display='none'; });
await page.click('#demo-fab',{force:true}).catch(()=>{});
await page.evaluate(()=>{ window.SnowApp.dom.demoPanel.hidden=false; });
await page.locator('[data-demo="hit"]').click({force:true});
await page.waitForFunction(()=>window.SnowApp&&window.SnowApp.state.view==='transition',null,{timeout:15000});
async function shotAt(sec,name){ await page.waitForFunction(s=>{const a=window.SnowApp; return a.state.view==='success'||a.state.successT>=s;},sec,{timeout:20000}); const t=await page.evaluate(()=>+window.SnowApp.state.successT.toFixed(2)); await page.screenshot({path:path.join(OUT,name)}); console.log(name,'requested',sec,'actual~',t); }
await shotAt(1.4,'80-tr-slow-1.4.png');
await shotAt(3.2,'81-tr-slow-3.2.png');
await shotAt(5.4,'82-tr-slow-5.4.png');
await shotAt(6.5,'83-tr-slow-hush.png');
await shotAt(7.03,'84-tr-slow-bloom.png');
await shotAt(7.5,'85-tr-slow-recede.png');
await shotAt(8.4,'86-tr-slow-end.png');
await browser.close();
