// One tap per gesture. Do not block native scroll, pinch zoom or browser controls.
export function onTap(element, action, tolerance=8){
  const events=new AbortController(), options={passive:true,signal:events.signal};
  let start=null;
  const cancel=()=>{start=null};
  const valid=e=>start&&e.pointerId===start.id&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<=tolerance;
  element.addEventListener('pointerdown',e=>{
    start=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  },options);
  element.addEventListener('pointermove',e=>{if(start&&!valid(e))cancel()},options);
  element.addEventListener('pointerup',e=>{
    const tapped=valid(e);cancel();
    if(tapped)action(e);
  },options);
  for(const type of ['pointercancel','pointerleave','lostpointercapture'])
    element.addEventListener(type,cancel,options);
  return ()=>events.abort();
}

// Pass the project's THREE namespace. Return the actual hit including instanceId.
export function partPicker(THREE,canvas,camera,root){
  const ray=new THREE.Raycaster(),point=new THREE.Vector2();
  return (x,y)=>{
    const r=canvas.getBoundingClientRect();
    if(!r.width||!r.height||x<r.left||x>r.right||y<r.top||y>r.bottom)return null;
    point.set(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height);
    ray.layers.mask=camera.layers.mask;
    ray.setFromCamera(point,camera);
    return ray.intersectObject(root,true).find(({object,face})=>{
      for(let n=object;n;n=n.parent)if(!n.visible||n.userData.skipPick)return false;
      const m=Array.isArray(object.material)?object.material[face?.materialIndex??0]:object.material;
      return m?.visible!==false&&m?.opacity!==0;
    })??null;
  };
}

// Positive camera distance or orthographic width. Pass an already eased blend.
export const zoomSpan=(from,to,amount)=>from*Math.pow(to/from,amount);
export const arc=(from,to,amount)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*amount;
