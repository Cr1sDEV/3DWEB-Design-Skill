// Run from a local project with Playwright. No clicks, purchases or form submissions.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const [target,folder,channel]=process.argv.slice(2);
if(!target||!folder||channel&&!['chrome','msedge'].includes(channel)){
  console.error('node review_site.mjs index.html|http://localhost:PORT carpeta-nueva [chrome|msedge]');
  process.exit(1);
}
const url=/^https?:\/\//i.test(target)?new URL(target):pathToFileURL(resolve(target));
if(url.protocol!=='file:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
  throw Error('Usa una página local de desarrollo');
}
const {chromium}=createRequire(resolve('package.json'))('playwright');
const browser=await chromium.launch({channel});
try{
  await mkdir(folder);
  for(const [label,width,height] of [['escritorio',1440,960],['movil',390,844],['sin-webgl',360,800]]){
    const phone=width<600;
    const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,
      reducedMotion:phone?'reduce':'no-preference',serviceWorkers:'block'});
    if(label==='sin-webgl')await page.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return /webgl/i.test(type)?null:get.call(this,type,...args);
      };
    });
    const errors=new Set();
    page.on('pageerror',e=>errors.add(e.message.slice(0,130)));
    page.on('console',m=>{if(m.type()==='error')errors.add(m.text().slice(0,130))});
    page.on('response',r=>{if(r.status()>=400)errors.add(r.status()+' '+r.request().resourceType())});
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    await page.evaluate(()=>Promise.race([document.fonts.ready.then(()=>true),new Promise(r=>setTimeout(r,3500))]));
    await page.waitForTimeout(1450);
    const stats=await page.evaluate(()=>{
      const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
      const visible=query=>[...document.querySelectorAll(query)].filter(shown);
      const unnamed=visible('button,a[href],[role="button"]').filter(e=>
        !e.innerText.trim()&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&
        !e.title&&!e.querySelector('img[alt]:not([alt=""])'));
      return {
        width:innerWidth,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
        canvas:visible('canvas').length,
        broken:visible('img').filter(i=>i.complete&&!i.naturalWidth).length,
        unnamed:unnamed.length
      };
    });
    const image=await page.screenshot({animations:'disabled',timeout:12000});
    await writeFile(join(folder,label+'.png'),image,{flag:'wx'});
    console.log(label,JSON.stringify({...stats,errors:[...errors].slice(0,3)}));
    if(stats.overflow>1||stats.broken||errors.size)process.exitCode=2;
    await page.close();
  }
}finally{await browser.close()}
