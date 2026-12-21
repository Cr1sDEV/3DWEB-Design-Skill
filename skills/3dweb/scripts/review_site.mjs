// Run from a local project with Playwright. No purchases or form submissions.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,readFile,writeFile} from 'node:fs/promises';

const rawArgs=process.argv.slice(2),pos=[];
let statesMode=false,comparePath=null;
for(let i=0;i<rawArgs.length;i++){
  if(rawArgs[i]==='--states')statesMode=true;
  else if(rawArgs[i]==='--compare'&&rawArgs[i+1])comparePath=rawArgs[++i];
  else pos.push(rawArgs[i]);
}
const [target,folder,channel]=pos;
if(!target||!folder||channel&&!['chrome','msedge'].includes(channel)){
  console.error('node review_site.mjs index.html|http://localhost:PORT carpeta-nueva [chrome|msedge] [--states] [--compare prev/report.json]');
  process.exit(1);
}
const url=/^https?:\/\//i.test(target)?new URL(target):pathToFileURL(resolve(target));
if(url.protocol!=='file:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
  throw Error('Usa una página local de desarrollo');
}

async function isCanvasBlank(page){
  const loc=page.locator('canvas:visible').first();
  if(!await loc.count())return false;
  const png=await loc.screenshot({animations:'disabled',timeout:8000});
  const b64=png.toString('base64');
  return page.evaluate(async data=>{
    const blob=await (await fetch('data:image/png;base64,'+data)).blob();
    const bmp=await createImageBitmap(blob);
    const c=document.createElement('canvas');c.width=32;c.height=32;
    const g=c.getContext('2d');g.drawImage(bmp,0,0,32,32);bmp.close();
    const px=g.getImageData(0,0,32,32).data;
    let diff=0;
    for(let i=4;i<px.length;i+=4){
      if(Math.abs(px[i]-px[0])+Math.abs(px[i+1]-px[1])+Math.abs(px[i+2]-px[2])>12)diff++;
    }
    return diff<16;
  },b64);
}

const {chromium}=createRequire(resolve('package.json'))('playwright');
const browser=await chromium.launch({channel});
const report={target:url.href,views:{},states:null};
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
    const canvasBlank=label!=='sin-webgl'&&stats.canvas?await isCanvasBlank(page):false;
    const image=await page.screenshot({animations:'disabled',timeout:12000});
    await writeFile(join(folder,label+'.png'),image,{flag:'wx'});
    const entry={...stats,canvasBlank,errors:[...errors].slice(0,3)};
    report.views[label]=entry;
    console.log(label,JSON.stringify(entry));
    if(stats.overflow>1||stats.broken||canvasBlank||errors.size)process.exitCode=2;

    if(statesMode&&label==='escritorio'){
      const ctrl=page.locator('[data-step]:not([aria-current="step"]),[data-chapter]:not([aria-current="true"]),input[type="radio"][name="finish"]:not(:checked)').first();
      if(await ctrl.count()){
        const canvasLoc=page.locator('canvas:visible').first();
        const before=await canvasLoc.count()?await canvasLoc.screenshot({animations:'disabled',timeout:8000}):null;
        await ctrl.click({force:true});
        await page.waitForTimeout(950);
        const after=await canvasLoc.count()?await canvasLoc.screenshot({animations:'disabled',timeout:8000}):null;
        const shot=await page.screenshot({animations:'disabled',timeout:12000});
        await writeFile(join(folder,'estados.png'),shot,{flag:'wx'});
        const ov=await page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth));
        const changed=before&&after?Buffer.compare(before,after)!==0:true;
        report.states={tested:true,changed,overflow:ov,errors:[...errors].slice(0,3)};
        console.log('estados',JSON.stringify(report.states));
        if(ov>1||!changed||errors.size)process.exitCode=2;
      }else{
        report.states={tested:false};
      }
    }
    await page.close();
  }
  await writeFile(join(folder,'report.json'),JSON.stringify(report,null,2));
  if(comparePath){
    const prev=JSON.parse(await readFile(resolve(comparePath),'utf8'));
    const regressions=[];
    for(const [k,cur] of Object.entries(report.views)){
      const old=prev.views?.[k];if(!old)continue;
      if(cur.errors.length>old.errors.length)regressions.push(`${k}: +${cur.errors.length-old.errors.length} errores`);
      if(cur.overflow>old.overflow+1)regressions.push(`${k}: overflow ${old.overflow}->${cur.overflow}`);
      if(cur.canvasBlank&&!old.canvasBlank)regressions.push(`${k}: canvas vacío`);
      if(cur.broken>old.broken)regressions.push(`${k}: +${cur.broken-old.broken} img rotas`);
      if(cur.unnamed>old.unnamed)regressions.push(`${k}: +${cur.unnamed-old.unnamed} controles sin nombre`);
    }
    console.log('comparacion',JSON.stringify({regressions}));
    if(regressions.length)process.exitCode=2;
  }
}finally{await browser.close()}
