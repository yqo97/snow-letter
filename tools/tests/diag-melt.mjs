import { chromium } from 'playwright-core';
import path from 'node:path'; import fs from 'node:fs';
const ROOT = 'G:\\dsh-workspace\\default-workspace\\snow-confess';
const OUT = path.join(ROOT,'screenshots','dev'); fs.mkdirSync(OUT,{recursive:true});
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:EDGE,headless:true,args:['--use-angle=d3d11','--enable-gpu','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const page=await (await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true})).newPage();
page.on('pageerror',e=>console.log('PAGEERR',e.message));
await page.goto('http://127.0.0.1:8765/?demo=1',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(600);
for (const tier of [1,3]) {
  await page.click('#demo-fab'); await page.click(`[data-demo="miss${tier}"]`);
  await page.waitForFunction((t)=>window.SnowApp&&window.SnowApp.state.view==='miss'&&window.SnowApp.state.tier===t, tier, {timeout:15000});
  await page.waitForFunction(()=>window.SnowApp.state.timeline>=15.5,null,{timeout:25000});
  await page.evaluate(()=>{ const a=window.SnowApp; a.state.view='idle'; a.dom.ctaWrap.classList.remove('is-visible'); a.dom.ctaWrap.style.display='none'; a.fx.clear(); });
  for (const p of [0.0,0.25,0.42,0.58,0.74,0.9]) {
    await page.evaluate((p)=>{ const a=window.SnowApp; a.mound.setState({grow:1,alpha:1,charge:p>0?0.25:0,pulse:.5,melt:p,visible:true,shakeX:0,shakeY:0}); a.mound.render(2.0); },p);
    await page.waitForTimeout(60);
    await page.screenshot({path:path.join(OUT,`melt-t${tier}-p${String(Math.round(p*100)).padStart(2,'0')}.png`)});
  }
  await page.evaluate(()=>{ window.SnowApp.dom.ctaWrap.style.display=''; });
  await page.waitForTimeout(300);
}
await browser.close();
