import { BIOMES, spawn, target, crossing, move } from './travel.js';
import { ultra } from '../core/mobile.js';
import { controls } from './hud.js';
import { stationScene } from './scene.js';

const clamp=(n,lo,hi)=>Math.min(Math.max(n,lo),hi);
const intro=()=>matchMedia('(pointer:coarse)').matches?'Move on the left · Drag to look · Cast a portal':'WASD to walk · Drag to look · Click to cast';

export function station(sound,previous,enter) {
  const {el,get,tabs,select,action,volume}=controls(), canvas=get('canvas');
  const scene=stationScene(canvas);
  const p=spawn(), keys=new Set(), events=new AbortController();
  const listen=(obj,ev,fn)=>obj.addEventListener(ev,fn,{signal:events.signal});
  let t=0, stride=0, recoil=0, gate=null, crossingAt=null, selected=Math.max(0,BIOMES.findIndex(b=>b.id===previous));
  let depart=null;
  let expires=0, pointer=null, stick=null, side=0, forward=0, turn=0, tilt=0, lastStep=0;
  let lastTime=0, due=0, scale=1, slow=0, good=0, frames=0;
  const hint=get('.hint'),pad=get('.pad'),knob=get('.pad i'),locationTitle=get('.brand strong');
  const resize=()=>scene.resize(innerWidth,innerHeight,scale);
  function tip(text,duration=4) {
    hint.textContent=text;
    expires=t+duration;hint.style.opacity=1;
  }
  function listenForAudio() {
    if(sound.enabled){sound.start(); sound.pause(false); sound.nudge();}
  }
  function cancel() {
    if(crossingAt!==null)return;
    gate=null;scene.gate.reset();action(false);
    tip('Aim at open floor and cast',2.5);
  }
  function choose(i) {
    if(crossingAt!==null||i===selected)return;
    selected=i;select(i);sound.thud();recoil=.25;
    tip(BIOMES[i].label+(gate?' · Walk through or tap Enter':' · Tap Cast to open a portal'),3);
  }
  function arrive() {
    if(crossingAt!==null)return;
    crossingAt=t;
    sound.whoosh(.78);
    // Glide to the rim for the touch shortcut. Close crossings stay brief.
    const dist=Math.hypot(gate.x-p.x,gate.z-p.z);
    const aim=Math.atan2(p.x-gate.x,p.z-gate.z)-p.yaw;
    depart={x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,turn:Math.atan2(Math.sin(aim),Math.cos(aim)),
      duration:dist>1.5 && Math.cos(aim)>.76 ? .72 : .38};
    if(depart.duration<.4)get('.flash').classList.add('in');
  }
  function shoot() {
    if(crossingAt!==null)return;
    if(gate){arrive();return;}
    gate=target(p);
    if(!gate){tip('Face a clear stretch of floor to cast',2.5);return;}
    scene.gate.place(gate.x,gate.z,gate.yaw,gate.large);
    recoil=1; sound.whoosh(.6);
    action(true);
    tip('Walk through or tap Enter',6);
  }
  function release() {
    keys.clear();
    pointer=stick=null;side=forward=0;
    pad.style.left=pad.style.top=knob.style.transform='';
  }
  listen(window,'blur',release);
  listen(window,'resize',resize);
  listen(document,'visibilitychange',()=>{
    lastTime=due=0;release();sound.pause(document.hidden);
  });
  listen(el,'pointerdown',listenForAudio);
  listen(get('.sound'),'click',()=>{
    sound.setEnabled(!sound.enabled);
    volume(sound.enabled);listenForAudio();
  });
  listen(get('.fire'),'click',shoot);
  listen(get('.close'),'click',cancel);
  tabs.forEach((tab,i)=>listen(tab,'click',()=>choose(i)));
  listen(canvas,'contextmenu',e=>e.preventDefault());
  listen(canvas,'pointerdown',e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    const state={id:e.pointerId,x:e.clientX,y:e.clientY,time:t,dist:0};
    if(e.pointerType!=='mouse'&&e.clientX<innerWidth*.39&&!stick){
      stick=state;
      const r=pad.offsetWidth/2;
      pad.style.left=(stick.x-r)+'px';pad.style.top=(stick.y-r)+'px';
    }else if(!pointer)pointer=state;
  });
  listen(canvas,'pointermove',e=>{
    if(e.pointerId===stick?.id){
      const dx=e.clientX-stick.x,dy=e.clientY-stick.y;
      const radius=pad.offsetWidth*.36,dist=Math.max(radius,Math.hypot(dx,dy));
      side=dx/dist;forward=-dy/dist;
      knob.style.transform='translate('+side*radius+'px,'+(-forward)*radius+'px)';
    }else if(e.pointerId===pointer?.id){
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      pointer.dist+=Math.hypot(dx,dy);pointer.x=e.clientX;pointer.y=e.clientY;
      turn-=dx*2.56/innerHeight;tilt-=dy*1.97/innerHeight;
    }
  });
  function end(e) {
    if(e.pointerId===stick?.id){
      stick=null;forward=side=0;
      pad.style.left=pad.style.top=knob.style.transform='';
    }
    if(e.pointerId===pointer?.id){
      if(pointer.dist<7 && t-pointer.time<.45 && e.type==='pointerup')shoot();
      pointer=null;
    }
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,ev,end);
  listen(window,'keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const code=e.code;
    if(code==='Space'||code==='Enter') e.preventDefault();
    if(e.repeat)return;
    keys.add(code);listenForAudio();
    if(code==='Escape')cancel();
    if(['Space','Enter','KeyE'].includes(code))shoot();
    if(/^Digit[1-4]$/.test(code))choose(Number(code.at(-1))-1);
  });
  listen(window,'keyup',e=>keys.delete(e.code));
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  function update(dt) {
    t+=dt;
    if(crossingAt!==null){
      const u=Math.min(1,(t-crossingAt)/depart.duration);
      if(depart.duration>.4) {
        const k=u*u*.985;
        p.x=depart.x+(gate.x-depart.x)*k;
        p.z=depart.z+(gate.z-depart.z)*k;
        p.yaw=depart.yaw+depart.turn*Math.min(1,2*u);
        p.pitch=depart.pitch*(1-u);
        if(u>.55)get('.flash').classList.add('in');
      }
      if(u>=1){
        events.abort();el.remove();scene.dispose();
        enter(BIOMES[selected].id);
        return false;
      }
    }else{
      turn+=axis('ArrowLeft','ArrowRight')*dt*2.05;
      tilt+=axis('ArrowUp','ArrowDown')*dt*1.7;
      p.yaw+=turn;p.pitch=clamp(p.pitch+tilt,-1.3,1.34);
      const moved=move(p,side+axis('KeyD','KeyA'),forward+axis('KeyW','KeyS'),dt);
      stride+=((moved>.001?1:0)-stride)*Math.min(1,dt*12);
      if(p.steps-lastStep>2.51){sound.footstep('wood',.47);lastStep=p.steps;}
      if(gate && crossing(p,gate))arrive();
    }
    const room=p.x<-5?'Herbarium':p.x>5?'Sky Terrace':'Atlas Station';
    if(locationTitle.textContent!==room)locationTitle.textContent=room;
    if(t>expires && hint.style.opacity!=='0')hint.style.opacity=0;
    recoil*=Math.exp(-dt*6);
    scene.draw(p,t,dt,stride,recoil,BIOMES[selected],turn,tilt);
    turn=tilt=0;frames++;
    return true;
  }
  // Phase-locked pacing prevents a 60 Hz refresh with slight jitter from
  // falling to every third frame. Back off resolution on sustained misses.
  function frame(now) {
    if(document.hidden||now<due-2){requestAnimationFrame(frame);return;}
    const elapsed=lastTime?now-lastTime:33.33;
    lastTime=now;
    due=due&&now-due<32?due+1000/30:now+1000/30;
    if(elapsed>42){slow+=1;good=0;}
    else {slow=Math.max(0,slow-.25);good++;}
    if(!ultra&&slow>4&&scale>.61){scale=Math.max(.6,scale-.1);resize();slow=good=0;}
    else if(good>155&&scale<.99){scale=Math.min(1,scale+.05);resize();slow=good=0;}
    if(update(Math.min(.066,elapsed/1000)))requestAnimationFrame(frame);
  }
  action(false);volume(sound.enabled);select(selected);tip(intro(),8);
  document.body.appendChild(el);resize();requestAnimationFrame(frame);
  return {p,get frames(){return frames;},get scale(){return scale;},get portal(){return gate;},get biome(){return BIOMES[selected].id;}};
}
