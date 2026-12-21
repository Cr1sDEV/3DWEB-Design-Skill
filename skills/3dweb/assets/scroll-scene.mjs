// One clock for the native scroll track, the camera and a reversible inspection.
export const unit=x=>Math.max(0,Math.min(1,x));
export function phase(p,start,end){
  const x=unit((p-start)/(end-start));
  return x*x*x*(10+x*(6*x-15));
}
// Exact critically damped step. The velocity survives a direction change.
export function follow(state,goal,dt,rate=25){
  const d=state.x-goal, c=state.v+rate*d, f=Math.exp(-rate*dt);
  const next=goal+(d+c*dt)*f;
  state.v=(state.v-rate*c*dt)*f;
  state.x=unit(next);
  if(Math.abs(state.x-goal)<.00014&&Math.abs(state.v)<.004){
    state.v=0;state.x=goal;
  }
}
export function scrollScene(track,panel,render){
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const pos={x:0,v:0};
  let frame=0,manual=0,paused=false,last='',time=0,first=true;
  let focus=null,wanted=null,mix=0,origin=0;
  let top=0,length=0,width=0,height=0,dirty=true;
  function measure(){
    top=parseFloat(getComputedStyle(panel).top)||0;
    width=panel.clientWidth;height=panel.clientHeight;
    length=Math.max(0,track.offsetHeight-panel.offsetHeight);
    dirty=false;
  }
  function update(now){
    frame=0;
    if(document.hidden||paused)return;
    if(dirty)measure();
    const rect=track.getBoundingClientRect(),start=rect.top-top;
    const reduced=motion.matches||!length;
    const raw=reduced?manual:unit(-start/length);
    const visible=rect.bottom>0&&start<innerHeight;
    const past=start < -length-height*.15;
    const dt=time?Math.min(.08,Math.max(.001,(now-time)/1000)):1/60;
    time=now;
    if(past||!visible||Math.abs(scrollY-origin)>16)wanted=null;
    // PageDown and fast swipes should still traverse the visible camera path.
    const snap=first||reduced||past||!visible;
    first=false;
    if(snap){pos.x=raw;pos.v=0}
    else if(!wanted)follow(pos,raw,dt);
    if(!focus)focus=wanted;
    if(snap){focus=wanted;mix=focus?1:0}
    else if(focus){
      mix=unit(mix+dt*(focus===wanted?1/.88:-1/.62));
      if(!mix)focus=wanted;
    }
    const key=[pos.x,visible,past,reduced,width,height,mix].join('/');
    const moving=(!wanted&&(pos.x!==raw||pos.v!==0))||focus!==wanted||mix!==(wanted?1:0);
    if(moving)schedule();else time=0;
    if(key===last)return;
    last=key;
    render(pos.x,{reduced,visible,past,focus,amount:phase(mix,0,1),closing:focus!==wanted,moving});
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  function refresh(){last='';schedule()}
  function resize(){dirty=true;refresh()}
  function go(p){
    wanted=null;manual=unit(p);if(dirty)measure();
    const start=track.getBoundingClientRect().top-top;
    if(length)window.scrollBy({top:start+manual*length,behavior:motion.matches?'instant':'smooth'});
    refresh();
  }
  function inspect(selection){
    wanted=selection;origin=scrollY;pos.v=0;refresh();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(track);observer.observe(panel);
  const controller=new AbortController(),options={passive:true,signal:controller.signal};
  window.addEventListener('scroll',schedule,options);
  window.addEventListener('pageshow',resize,options);
  window.addEventListener('resize',resize,options);
  document.addEventListener('visibilitychange',resize,options);
  motion.addEventListener('change',resize,options);
  refresh();
  return {go,inspect,refresh,pause(value){paused=value;time=0;refresh()},
    destroy(){controller.abort();observer.disconnect();cancelAnimationFrame(frame)}};
}
