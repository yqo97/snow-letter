import { chromium } from 'playwright-core';
import path from 'node:path';
const OUT='G:\\dsh-workspace\\default-workspace\\snow-confess\\screenshots\\dev';
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:EDGE,headless:true,args:['--use-angle=d3d11','--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'zh-CN'});
await ctx.addInitScript(()=>{
  window.__allowAudio=false;
  document.addEventListener('pointerdown',()=>{window.__allowAudio=true;},true);
  document.addEventListener('keydown',()=>{window.__allowAudio=true;},true);
  const orig=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    if(!window.__allowAudio) return Promise.reject(new DOMException('Autoplay blocked for test','NotAllowedError'));
    return orig.apply(this,arguments);
  };
  const R=Math.random.bind(Math); let n=0; Math.random=()=> (n++===0?0.99:R());
});
const page=await ctx.newPage();
page.on('pageerror',e=>console.log('PAGEERR',e.message));
page.on('console',m=>{if(m.type()==='error') console.log('CONSOLE',m.text());});
await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
await page.waitForFunction(()=>window.SnowApp&&window.SnowApp.state.view==='miss',null,{timeout:15000});
const snap=async(label)=>console.log(label,JSON.stringify(await page.evaluate(()=>{const a=window.SnowApp,au=a.audio,p=au.players[au.cue?au.cue.playerIndex:0];return{t:+a.state.timeline.toFixed(2),st:au.state,unlocked:au.unlocked,label:a.dom.soundLabel.textContent,cls:a.dom.soundBtn.className,cue:au.cue&&{n:au.cue.name,started:au.cue.started,starting:au.cue.starting,ct:+p.currentTime.toFixed(2),paused:p.paused,vol:+p.volume.toFixed(2)},tried:au._autoplayTriedFor,allow:window.__allowAudio}})));
await page.waitForTimeout(8300);
await snap('at 8.3s no gesture'); await page.screenshot({path:path.join(OUT,'72-autoplay-blocked.png')});
await page.locator('#sound-btn').click();
await page.waitForTimeout(800);
await snap('after sound button'); await page.screenshot({path:path.join(OUT,'73-autoplay-recovered.png')});
await browser.close();
