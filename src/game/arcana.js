import { FX_RING, FX_SLASH, FX_SPARKS } from './sword.js';
import { Keep } from './keep.js';

const TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const DELAY = {guard:3.8,door:.28,loop:.75,keep:1.5,shear:1.3,sun:2.4,bolt:1.9,lance:.39,wave:2.1};
export const SIGIL=0, SHIELD=1, STAR=2, RUPTURE=3, FLARE=4;
const WARM=0, BLUE=1, CRIMSON=2;
const gesture={guard:3,door:9,loop:9,keep:7,shear:4,sun:11,bolt:5,lance:8,wave:1};
// Held casts share this neutral input with Powers. Existing fields, time,
// particles and sword events keep advancing without a second pad press.
const idle={sel:0,area:.35,cast:{pressed:false,down:false,released:false,heldMs:0,mag:0,dx:0,dy:0,peak:0,cancelled:false}};
export const ordinaryInput=input=>input.spell?idle:input;

export class Arcana {
  constructor(encounters,sound) {
    this.encounters=encounters; this.sound=sound;
    this.keep=new Keep();
    this.cool={}; this.effects=Array.from({length:20},()=>({}));
    this.loop={}; this.sun={}; this.aim={}; this.wave={}; this.burst={};
    this.reset();
  }
  reset() {
    this.keep.reset();this.encounters.reset();
    for(const k in DELAY)this.cool[k]=0;
    this.key=''; this.held=''; this.charge=0; this.count=0;
    this.loop.life=this.sun.life=this.wave.life=this.burst.life=this.time=0;
    this.message='';this.feedback=0;this.warped=false;this.tap=-1;this.quick=false;
  }
  shift(dx,dz) {
    this.encounters.shift(dx,dz);this.keep.shift(dx,dz);
    for(const q of [this.loop,this.sun,this.wave,this.burst])if(q.life>0){q.x-=dx;q.z-=dz;}
    if(this.sun.life>0){this.sun.ax-=dx;this.sun.az-=dz;}
  }
  _show(type,x,y,z,r,tint,alpha=1,flat=true) {
    if(this.count===this.effects.length)return;
    const o=this.effects[this.count++];
    o.type=type;o.x=x;o.y=y;o.z=z;o.r=r;o.tint=tint;o.alpha=alpha;o.flat=flat;
  }
  _say(msg){ this.message=msg;this.feedback=1.45; }
  _sound(key,q=1) {this.sound?.spell(key,q,0);}
  // Use the sight ray for masonry. A bounded cone around the reticle
  // accommodates the difference between the chase camera and the hand.
  _target(key,p,c,m,pw,folk,plants,area) {
    const a=this.aim, en=this.encounters,b=en.boss;
    const free=key==='door'||key==='keep'||key==='loop';
    const t=free?c.aim:pw.sword.aimAt(c,m,folk,plants);
    const max=key==='door'?260:key==='loop'?48:key==='keep'?64:150;
    const len=Math.hypot(c.dx,c.dz)||1;
    const range=t?.hit?Math.hypot(t.x-p.x,t.z-p.z):Infinity;
    const reach=Number.isFinite(range)?clamp(range,4,max):key==='loop'?7:key==='keep'?18:35;
    a.x=clamp(p.x+c.dx/len*reach,12,m.size-12);
    a.z=clamp(p.z+c.dz/len*reach,12,m.size-12);
    a.y=m.solidAt(a.x,a.z);
    a.ux=c.dx/len;a.uz=c.dz/len;
    if(free)return;
    if(t.hit&&range<=max){a.x=t.x;a.y=t.y;a.z=t.z;}
    const hit=this.keep.ray(c,Math.min(max,t.hit?t.dist+.1:max));
    if(hit){
      a.x=c.x+hit*c.dx;a.y=c.y+hit*c.dy;a.z=c.z+hit*c.dz;
      return;
    }
    if(en.active){
      const x=b.x-c.x,z=b.z-c.z, y=b.y+b.height*.52-c.y;
      const along=x*c.dx+z*c.dz+y*c.dy,across=Math.abs(x*a.uz-z*a.ux);
      if(along>0&&along<max&&across<b.radius+1.3+along*.105&&
        Math.abs(y-along*c.dy)<b.height+along*.22&&(!t.hit||t.dist>along-b.radius-3)){
        a.x=b.x;a.y=b.y+b.height*.5;a.z=b.z;
      }
    }
  }
  _rift(p,pw,m,a,area) {
    const list=pw._ends;
    if(list.length===2)list.length=0;
    let x=a.x,z=a.z,di=0,dj=0;
    const size=m.cell||1;
    if(list.length){
      const entry=list[0];
      di=Math.round((x-entry.x)/size);dj=Math.round((z-entry.z)/size);
      if(Math.hypot(di,dj)*size<6){this._say('Aim further from the first gate');return;}
      x=entry.x+di*size;z=entry.z+dj*size;
    }else pw._pr=1.8+2.5*area;
    const yaw=Math.atan2(p.x-x,z-p.z);
    list.push({x,z,yaw,open:0,di,dj});
    pw._plife=45;pw.portalGen++;pw._portals(0);
    this._say(list.length===1?'Aim at the exit and cast again':'Rift linked · walk through');
  }
  _fracture(x,y,z,r,blade,pw,m,folk) {
    const stones=this.keep.breakAt(x,y,z,r,blade);
    const ground=m.solidAt(x,z);
    // Use the same cut records as the sword for buildings, trees and props.
    let cut=blade;
    if(!cut&&folk)for(const h of folk.houses){
      if(h.damage<.7&&Math.hypot(h.x-x,h.z-z)<r+h.rad&&Math.abs(h.y-y)<r+h.hh){cut=true;break;}
    }
    if(cut)pw.sword._level(x,z,r,ground+clamp(y-ground,.95,3),0,TAU,0,1,1,0);
    if(stones||cut)this._sound('shatter',Math.min(1,.35+stones/75));
  }
  _impact(pw,m,folk,x,y,z,r,power,sky) {
    const floor=m.solidAt(x,z);
    this.encounters.strike(x,y,z,r,power*(sky?44:56));
    if(sky)pw._strike(x,z,power,0,.45,power>.8?'giant':null);
    else {
      pw._pulse(1.45,x,z,r,2,0,0,5200*power,1,floor,1);
      pw._pulse(.65,x,z,r*1.8,15,0,0,.65*power,0,floor,0,undefined,undefined,34);
    }
    this._fracture(x,y,z,r,false,pw,m,folk);
    pw.sword._fxAdd(FX_RING,.57,sky?1:2,1.2,x,floor+.45,z,1.7*r,0,0);
    pw.sword._fxAdd(FX_SPARKS,.65,2,1.2,x,y,z,x,y+r,z);
    Object.assign(this.burst,{x,y:Math.max(y,floor+.8),z,r,life:.56,sky});
    this._sound('impact',power);
  }
  _cast(key,p,pw,m,folk,area,q) {
    const a=this.aim,x=a.x,y=a.y,z=a.z,sw=pw.sword, en=this.encounters;
    this.cool[key]=DELAY[key];this.tap=gesture[key];this._sound(key,q);
    if(key==='guard'){en.guard=1.5;return;}
    if(key==='door'){this._rift(p,pw,m,a,area);return;}
    if(key==='loop'){
      Object.assign(this.loop,{life:30,x,y,z,r:1.6+area*1.45,top:y+8+8*area});
      this._say('Walk into the blue seal · steer out to escape');return;
    }
    if(key==='keep'){
      if(Math.hypot(p.x-x,p.z-z)<6||Math.abs(m.solidAt(x+2,z)-m.solidAt(x-2,z))>3){
        this._say('Aim at open ground at least 6 m away');this.cool.keep=0;return;
      }
      this.keep.raise(m,x,z,Math.atan2(-a.ux,-a.uz));return;
    }
    if(key==='sun'){
      Object.assign(this.sun,{ax:p.x+a.ux*5-a.uz*3,ay:p.y+4,az:p.z+a.uz*5+a.ux*3,x,y,z,
        power:q,r:4+q*5+area*2,life:.76});
    }else if(key==='bolt'){
      this._impact(pw,m,folk,x,y,z,3+4*q+2*area,q,true);
    }else if(key==='wave'){
      Object.assign(this.wave,{life:1.45,x:p.x,y:p.y,z:p.z,ux:a.ux,uz:a.uz,hit:false,area});
    }else if(key==='shear'){
      const r=4+area*5;
      sw._fxAdd(FX_SLASH,.36,2,.65,x-a.uz*r,y-1,z+a.ux*r,x+a.uz*r,y+1,z-a.ux*r);
      sw._fxAdd(FX_SPARKS,.48,2,.9,x-a.uz*r,y,z+a.ux*r,x+a.uz*r,y,z-a.ux*r);
      this._fracture(x,y,z,r,true,pw,m,folk);
      en.strike(x,y,z,r,21);
    }else if(key==='lance'){
      sw._fxAdd(FX_SLASH,.26,1,.33,p.x-a.uz*.39,p.y+1.35,p.z+a.ux*.39,x,y,z);
      sw._fxAdd(FX_SPARKS,.3,1,.6,x,y,z,x,y+1,z);
      en.strike(x,y,z,1.5+area,9);
      this.keep.breakAt(x,y,z,1.2,true);
      pw._pulse(.2,x,z,1.4,6,0,0,.28,0,y,1);
    }
  }
  _travel(dt,p,pw,m,folk) {
    const s=this.sun,w=this.wave,l=this.loop,b=this.burst;
    if(b.life>0){
      b.life-=dt;const k=Math.max(0,b.life/.56);
      this._show(FLARE,b.x,b.y,b.z,b.r*(1.12-k*.7),b.sky?BLUE:WARM,k*k,false);
    }
    if(s.life>0){
      s.life-=dt;const k=Math.min(1,1-s.life/.76);
      const x=s.ax+(s.x-s.ax)*k,y=s.ay+(s.y-s.ay)*k+24*k*(1-k),z=s.az+(s.z-s.az)*k;
      this._show(STAR,x,y,z,.34*s.r,WARM,1,false);
      if(s.life<=0)this._impact(pw,m,folk,x,y,z,s.r,s.power,false);
    }
    if(w.life>0){
      w.life-=dt;const r=2.6+(1.45-w.life)*(1.6+1.5*w.area);
      w.x+=dt*w.ux*21;w.z+=dt*w.uz*21;w.y=m.solidAt(w.x,w.z);
      if(!w.hit)w.hit=this.encounters.strike(w.x,w.y+1.6,w.z,r,32)>0;
      for(let j=-1;j<=1;j++){
        const x=w.x+j*w.uz*r*.84,z=w.z-j*w.ux*r*.84;
        this._show(FLARE,x,m.solidAt(x,z)+.75,z,r*.62,WARM,.72,false);
      }
      for(let j=7;j>0;j--)if(!pw.b[j*12+3]){
        pw._set(j,w.x,w.z,r,2,0,0,5800,1,w.x,w.z,w.y,1);break;
      }
    }
    if(l.life>0){
      l.life=Math.max(0,l.life-dt);
      const alpha=Math.min(1,l.life*2);
      this._show(RUPTURE,l.x,l.y+.23,l.z,l.r,BLUE,alpha);
      this._show(RUPTURE,l.x,l.top,l.z,l.r,BLUE,alpha);
      // Tall prairie blades can hide the floor. A second, thin seal above
      // the blades and falling sparks mark the entrance from eye level.
      this._show(SIGIL,l.x,l.y+1.25,l.z,l.r*1.02,BLUE,alpha*.8);
      for(let j=0;j<8;j++){
        const k=(this.time*.55+j*.375)%1,angle=j*2.4+k*1.6;
        const x=l.x+Math.cos(angle)*l.r*.9,z=l.z+Math.sin(angle)*l.r*.9;
        this._show(FLARE,x,l.y+1.2+(1-k*k)*(l.top-l.y-1.2),z,.12+.11*k,BLUE,alpha,false);
      }
      if(!p.flying&&p.vy<=0&&(p.x-l.x)**2+(p.z-l.z)**2<l.r*l.r&&p.y<=l.y+.53&&p.y>=l.y-1){
        p.y=l.top-.14;p.vy=clamp(p.vy,-27,-2);p.onGround=false;
        this.warped=true;this._sound('loop',.48);
      }
    }
  }
  update(dt,input,p,c,m,pw,folk,plants) {
    const key=input.spell||'',pad=input.cast,en=this.encounters;
    this.count=0;this.time+=dt;this.feedback-=dt;this.warped=false;this.tap=-1;
    for(const k in this.cool)if(this.cool[k]>0)this.cool[k]=Math.max(0,this.cool[k]-dt);
    en.guard=Math.max(0,en.guard-dt);
    if(this.quick && !this.cool.guard && en.active)this._cast('guard',p,pw,m,folk,0,1);
    this.quick=false;
    if(this.key!==key||pad.cancelled){this.held='';this.charge=0;this.key=key;this.feedback=0;}
    if(key&&DELAY[key]&&!pad.cancelled){
      const area=clamp(input.area??.5,0,1);
      if((pad.pressed||(key==='lance'&&pad.down))&&!this.cool[key])this.held=key;
      if(this.held){
        this._target(key,p,c,m,pw,folk,plants,area);
        const charged=key==='sun'||key==='bolt';
        if(charged&&pad.down&&!pad.released){
          this.charge=Math.min(1,this.charge+dt/1.6);
          const a=this.aim;
          this._show(SIGIL,a.x,m.solidAt(a.x,a.z)+.35,a.z,2.8+this.charge*4,key==='bolt'?BLUE:WARM);
          if(key==='sun')this._show(STAR,p.x+a.ux*5-a.uz*3,p.y+3.8,p.z+a.uz*5+a.ux*3,.7+this.charge*1.85,WARM,1,false);
          else this._show(SIGIL,a.x,a.y+7,a.z,2+this.charge*3,BLUE);
        }else{
          this._cast(key,p,pw,m,folk,area,charged?.4+.6*this.charge:1);
          this.held='';this.charge=0;
        }
      }
    }
    this._travel(dt,p,pw,m,folk);
    this.keep.step(dt,m,this.loop,p,pw);
    en.update(dt,p,m,pw);
    if(en.guard>0)this._show(SHIELD,p.x,p.y+1,p.z,1.6,WARM,Math.min(1,en.guard*4),false);
    if(en.parry){
      const b=en.boss,y=b.y+b.height*.54;
      for(let i=-1;i<=1;i+=2)pw.sword._fxAdd(FX_SLASH,.43,2,.85,b.x+3*c.dz,y+3*i,b.z-3*c.dx,b.x-3*c.dz,y-3*i,b.z+3*c.dx);
      this._say('Counter');this._sound('parry');en.guard=0;
    }
    if(en.active){
      const b=en.boss,w=en.warning;
      if(w.active){
        this._show(SIGIL,w.x,w.y+.25,w.z,Math.min(9,w.r),CRIMSON,.55+.4*w.progress);
        if(b.index===2){
          // Counter-rotating foci surround the astral, leaving its eyes visible.
          for(let i=0;i<3;i++){
            const angle=i*TAU/3+this.time*.7;
            this._show(SIGIL,b.x+Math.cos(angle)*5,b.y+3+Math.sin(angle)*4,b.z+Math.sin(angle)*2,1.4,CRIMSON,.85,false);
          }
        }
      }
      if(b.action==='attack'&&w.kind==='meteor')this._show(STAR,w.x,w.y+10*(1-b.progress*b.progress),w.z,2,CRIMSON,1,false);
      if(en.impact)this.keep.breakAt(w.x,w.y,w.z,w.r);
    }
    return this.feedback>0?this.message:'';
  }
  get pose(){return this.held?gesture[this.held]:-1;}
}
