// The action radius and speed of game powers are in metres and m/s.
// A small persistent pool carries the offline volumes through the live map.
// Keep the ordinary grains, droplets, petals and sparks in the GPU simulation.
import {orbit,columns,flightTrails} from './mobile.js';
import {readColumn,shelter} from './columns.js';
import {columnAir,carryArc} from './orbit.js';
export const MAX_WAKES = 48;
export const STRIDE = 12;
const GROUND = 0, VAPOUR = 1, SPRAY = 2, LIFT = 3;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));

export class WindWake {
  constructor(map, sim = null, extra = 0) {
    this.map = map;
    this.sim = sim;
    this.snow = map.meta.id === 'snow';
    this.desert = map.meta.id === 'desert';
    // Vector lookups and stream data are reused each frame.
    this.wind = new Float32Array(2);
    this.column=new Float32Array(7);
    this.pressure=new Float32Array(4);
    this.gravity=new Float32Array(6);
    this.arc=new Float32Array(4);
    this.data = new Float32Array(4 + STRIDE * MAX_WAKES + extra);
    this.puffs = Array.from({length: MAX_WAKES}, () => ({
      x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:0,size:0,alpha:0,spin:0,kind:0,side:0
    }));
    this.reset();
  }
  reset() {
    this.count = this.next = this.air = this.skirt = this.power = 0;
    this.seed = 0x6d2b79f5;
    for (const puff of this.puffs) puff.life = 0;
    this.lastX = this.lastY = this.lastZ = NaN;
  }
  shift(dx,dz) {
    for (const puff of this.puffs) {
      puff.x -= dx; puff.z -= dz;
    }
    this.lastX -= dx; this.lastZ -= dz;
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  emit(x,y,z,vx,vy,vz,life,size,opacity,kind,side=0) {
    const puff = this.puffs[this.next];
    this.next = (this.next + 1) % MAX_WAKES;
    puff.x=x; puff.y=y; puff.z=z;
    puff.vx=vx; puff.vy=vy; puff.vz=vz;
    puff.life=life; puff.age=0;
    puff.size=size; puff.alpha=opacity; puff.kind=kind; puff.side=side;
    puff.spin=(this.random()-.5)*.78;
  }
  // Sample ground cover once at birth. Loose material over water becomes spray.
  ground(x,z,vx,vz,up,radius,opacity,lift=false) {
    const m=this.map;
    if(!m.inside(x,z,1)) return;
    const water=this.sim?.coverFresh ? m._coarse(this.sim.coverWater,this.sim.coverN,x,z) : m._bilinear(m.layers,x,z,4,3);
    const wet=water>.12 && !this.snow;
    const y=m.solidAt(x,z)+(wet?water:0);
    const canopy=m._bilinear(m.soil,x,z,4,3);
    const opacityHere=opacity*(1-.55*clamp(canopy));
    this.emit(x,y+radius*.13,z,vx,up,vz,lift?1.65:1.1+this.random()*.82,
      radius,opacityHere,wet?SPRAY:lift?LIFT:GROUND);
  }
  // Follow an actual stream, funnel, or force ring. Only the closest
  // energetic source within the active area gets extra resolved spray.
  source(p,whirls,streams,rings) {
    let best=0, wx=0,wz=0,r=0,speed=0,mode=0,dirX=0,dirZ=0;
    for(let i=0;i<4;i++) for(let j=0;j<3;j++){
      const src=j===0?whirls:j===1?streams:rings;
      if(!src)continue;
      const k=i*(j===1?8:4),s=src[k+3]*(j===2?34:1);
      if(!(s>5))continue;
      const x=src[k],z=src[k+1],rad=src[k+2];
      const range=Math.hypot(x-p.x,z-p.z);
      if(range>140+Math.min(120,rad) || rad<.4) continue;
      const w=Math.min(s,60)/(range+12);
      if(w>best){
        best=w; wx=x; wz=z; r=Math.min(85,rad); speed=Math.min(s,44);mode=j;
        if(j===1){dirX=src[k+4];dirZ=src[k+5];}
      }
    }
    const field=this.gravity;
    if(columns && field[3]>0){
      const range=Math.hypot(field[0]-p.x,field[1]-p.z);
      if(range<140+field[2] && field[3]/(range+12)>best){
        wx=field[0];wz=field[1];r=Math.min(85,field[2]);
        speed=field[3];mode=3;best=1;
      }
    }
    if(!best)return;
    const a=this.random()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
    const w=clamp(speed/30,.25,1.3);
    if(mode===3){
      const pull=field[4]===2;
      const radius=r*(pull?.58+this.random()*.38:.22+this.random()*.47);
      const radial=speed*(pull?-.27:field[4]===0?-.08:.24);
      const turn=pull?speed*.19:0;
      this.ground(wx+dx*radius,wz+dz*radius,dx*radial-dz*turn,dz*radial+dx*turn,
        (field[4]===1?1.2:3.2)*w,clamp(.16*r,.75,3),.38*w,true);
    }else if(mode===1){
      const length=Math.max(.01,Math.hypot(dirX,dirZ));
      const along=(this.random()-.6)*1.52*r,across=(this.random()-.5)*r;
      this.ground(wx+(dirX*along-dirZ*across)/length,wz+(dirZ*along+dirX*across)/length,
        dirX*speed*.60/length,dirZ*speed*.60/length,1.3*w,clamp(.30*r,1.25,4.8),.66*w);
    }else if(mode===0){
      const ring=r*(.21+this.random()*.45);
      this.ground(wx+dx*ring,wz+dz*ring,-dz*speed*.35,dx*speed*.35,
        1.85*w,clamp(r*(.38+.17*this.random()),1.6,6),.59*w,true);
    }else{
      this.ground(wx+r*dx,wz+r*dz,dx*speed*.42,dz*speed*.42,1.9*w,clamp(r*.21,1.1,4.8),.73*w);
    }
  }
  advance(a,dt,breeze,whirls) {
    const aloft=a.kind===VAPOUR;
    let wx=breeze[0],wz=breeze[1];
    if(aloft && this.valley){
      const v=this.valley.plume;
      this.valley.windAt(v,a.x,a.z,a.y-this.map.solidAt(a.x,a.z),breeze,this.squall,this.sim.worldPos);
      wx=v[0];wz=v[1];
      a.vy+=(v[2]-a.vy)*(1-Math.exp(-1.65*dt));
      a.spin+=v[3]*dt*(a.side<0?-1:1);
    }
    if(!aloft && this.sim?.coverFresh){
      this.sim.windAt(a.x,a.z,this.wind);
      wx=.25*wx+.75*this.wind[0]; wz=.25*wz+.75*this.wind[1];
    }
    const floor=aloft&&!columns?-Infinity:this.map.solidAt(a.x,a.z);
    let pull=0;
    if(whirls&&(!aloft||columns)&&orbit){
      const col=columnAir(whirls,a.x,a.z,a.y-floor,this.column,this.map);
      pull=col[6];
      if(pull>0){
        wx=wx*(1-.87*pull)+col[0];
        wz=wz*(1-.87*pull)+col[1];
        a.vy+=(col[2]-a.vy)*pull*(1-Math.exp(-6*dt));
        a.spin+=dt*1.4*pull;
      }
    }else if(whirls&&!aloft)for(let i=0;i<16;i+=4){
      const s=whirls[i+3],r=whirls[i+2];
      if(s<=0||r<=0)continue;
      const dx=a.x-whirls[i],dz=a.z-whirls[i+1];
      const d=Math.hypot(dx,dz);
      if(d>=r*1.15)continue;
      // Match funnel() in the grain solver. A narrow rotating core grows
      // with height. The coarse wind grid cannot resolve its pressure ring.
      const edge=clamp(2-2*d/(r*1.15));
      const f=edge*edge*(3-2*edge);
      const h=clamp((a.y-floor)/clamp(r*2.6,16,260),0,1.2);
      const ring=r*.33*(.5+2.1*h);
      const speed=Math.min(s,45);
      const turn=speed*Math.min(d/Math.max(ring,.3),ring/Math.max(d,.3));
      const radial=clamp((ring-d)*3,-speed*.7,speed*.7);
      if(a.kind===LIFT && d>.05){
        // A tangent step alone throws fast tracers out of a small core.
        // Use the arc's chord over dt to retain the correct orbital radius.
        const angle=turn*dt/Math.max(d,.3);
        const scale=Math.max(.01,d+radial*dt)/d;
        const c=scale*Math.cos(angle),sine=scale*Math.sin(angle);
        wx=wx*(1-.90*f)+f*((c-1)*dx-sine*dz)/dt;
        wz=wz*(1-.90*f)+f*((c-1)*dz+sine*dx)/dt;
      }else{
        const weight=f/Math.max(.2,d);
        wx+=(dx*radial-dz*turn)*weight;
        wz+=(dz*radial+dx*turn)*weight;
      }
      const lift=speed*.42*(1-.75*clamp((h-.7)/.45));
      a.vy+=(lift-a.vy)*f*Math.min(1,dt*5);
      pull=Math.max(pull,f);
    }
    const g=this.gravity;
    if(columns&&g[3]>0){
      const dx=a.x-g[0],dz=a.z-g[1],d=Math.sqrt(dx*dx+dz*dz);
      const r=d/g[2],h=Math.max(0,a.y-floor)/g[2],gather=g[4]===2;
      const intensity=clamp((gather?1.25:1.05)-r,0,.45)/.45*clamp((2.4-h)*1.6);
      if(intensity>pull){
        const m=readColumn(this.pressure,gather?1:2,r,h,g[5]);
        const v=g[3],inv=1/Math.max(.08,d),w=intensity*clamp(v/16);
        const inward=gather?clamp((.22*g[2]-d)*3.6,-.7*v,.48*v)+m[0]*v*.17:
          (g[4]===0?-1:1)*v*(.095+.39*m[0]);
        const tangent=gather?Math.min(d*4.1,v*(.26+.35*m[1])):0;
        wx+=((dx*inward-dz*tangent)*inv-wx)*w;
        wz+=((dz*inward+dx*tangent)*inv-wz)*w;
        const up=gather?clamp((.32*g[2]+.09*g[2]*m[2]-a.y+floor)*2.5,-5,9):
          (g[4]===0?1:-1)*v*(.21+.27*Math.abs(m[2]));
        a.vy+=(up-a.vy)*w*(1-Math.exp(-6.2*dt));
        if(gather){this.column[4]=dx;this.column[5]=dz;pull=w;}
      }
    }
    const drag=1-Math.exp(-dt*((aloft?1.85:a.kind===LIFT?3.8:1.45)+9*pull));
    const response=a.kind===LIFT?Math.max(pull,drag):drag;
    a.vx+=(wx-a.vx)*response; a.vz+=(wz-a.vz)*response;
    a.vy+=((a.kind===SPRAY?-2.4:aloft?.16:-.48)-a.vy*.65)*dt;
    if(orbit&&pull>0){
      const col=this.column,move=carryArc(this.arc,col[4],col[5],a.vx,a.vz,dt,pull);
      a.x+=move[0];a.z+=move[1];a.vx=move[2];a.vz=move[3];
    }else{a.x+=a.vx*dt;a.z+=a.vz*dt;}
    a.y+=a.vy*dt;
    if(!aloft){
      if(!this.map.inside(a.x,a.z,1)){a.life=0;return;}
      const next=this.map.solidAt(a.x,a.z);
      if(next-floor>2.2){a.life=0;return;}
      if(a.y<next+.035){
        a.y=next+.035;a.vy=Math.max(0,a.vy);
        const grip=Math.exp(-1.85*dt);
        a.vx*=grip; a.vz*=grip;
      }
    }
    a.age+=dt;
    if(a.age>=a.life)a.life=0;
  }
  // Wingtip condensation and terrain downwash start at different heights.
  // Give the ground two outward jets that diverge in the slipstream.
  fly(p,speed) {
    const n=Math.hypot(p.vx,p.vz);
    const dx=n>.1?p.vx/n:Math.sin(p.yaw),dz=n>.1?p.vz/n:-Math.cos(p.yaw);
    const down=clamp(1-p.altitude/12);
    for(let side=-1;side<=1;side+=2){
      const rx=-dz*side,rz=dx*side;
      const x=p.x+rx*.83,z=p.z+rz*.83;
      const spread=.95+speed*1.9;
      if(flightTrails)this.emit(x,p.y+.92+.09*this.random(),z,p.vx*.23+rx*spread,p.vy*.19+.15,
        p.vz*.23+rz*spread,.66,.17+.21*speed,.65*speed,VAPOUR,side);
      if(down>0){
        const out=2+4.5*speed;
        this.ground(x,z,rx*out+p.vx*.09,rz*out+p.vz*.09,.9+1.3*speed,
          1.5+1.95*speed,(.48+.48*speed)*down);
      }
    }
  }
  gust(p,breeze,wet) {
    // Loose surface snow and sand travel in short sheets near the ground.
    const len=Math.hypot(breeze[0],breeze[1]);
    if(len<.01)return;
    const dx=breeze[0]/len,dz=breeze[1]/len;
    const along=18*this.random()-14,across=(this.random()-.5)*45;
    const drift=.6+this.random()*.3;
    this.ground(p.x+along*dx-across*dz,p.z+along*dz+across*dx,
      breeze[0]*drift,breeze[1]*drift,.38+.53*this.random(),2.6+this.random()*2.6,
      (.32+.32*wet)*(.8+.2*this.random()));
  }
  update(seconds,p,breeze,wet,scale,whirls,streams,rings,squall=0,brushes=null) {
    this.squall=squall;
    if(Math.abs(p.x-this.lastX)>60 || Math.abs(p.z-this.lastZ)>60 ||
       Math.abs(p.y-this.lastY)>60)this.reset();
    this.lastX=p.x; this.lastY=p.y; this.lastZ=p.z;
    const dt=clamp(seconds,0,.0667);
    if(columns){
      // Share the existing 48 slots between all sources. Choose the
      // most influential gravity field near the viewer once per frame.
      const field=this.gravity;
      field[3]=0;
      let best=0;
      if(brushes)for(let j=0;j<96;j+=12){
        if(brushes[j+3]!==4 || brushes[j+6]<=0)continue;
        const direction=brushes[j+11],held=brushes[j+7]>2.5;
        if(held && !direction)continue;
        const mode=held?(direction>0?1:0):brushes[j+7];
        const x=brushes[j],z=brushes[j+1],r=Math.max(.5,brushes[j+2]);
        const strength=Math.min(42,brushes[j+6]*(held?Math.abs(direction)*9:mode===2?1:10));
        const dist=Math.hypot(x-p.x,z-p.z);
        const score=strength/(12+dist);
        if(dist>160+r || score<=best)continue;
        best=score;
        field[0]=x;field[1]=z;field[2]=r;field[3]=strength;
        field[4]=mode;field[5]=shelter(this.map,x,z);
      }
    }
    const speed=p.flying && (flightTrails || p.altitude<12)?clamp((p.airSpeed-6)/24):0;
    if(speed>0){
      this.air+=(7+6*speed)*scale*dt;
      if(this.air>=1){this.air--;this.fly(p,speed);}
    }
    if((this.snow||this.desert) && p.altitude<38){
      const strength=Math.max(wet,clamp((Math.hypot(breeze[0],breeze[1])-5.5)*.3));
      this.skirt+=strength*10*scale*dt;
      if(this.skirt>=1){this.skirt--;this.gust(p,breeze,wet);}
    }
    this.power+=14*scale*dt;
    if(this.power>=1){this.power--;this.source(p,whirls,streams,rings);}
    const u=this.data;
    u[1]=breeze[0]; u[2]=breeze[1]; u[3]=this.snow?1:0;
    if(this.valley && p.altitude>5){
      const v=this.valley.weather;
      this.valley.windAt(v,p.x,p.z,p.altitude,breeze,squall,this.sim.worldPos);
      u[1]=v[0];u[2]=v[1];
    }
    let count=0,left=0,right=0;
    // Emit oldest first, so the newest curls sit over their wake.
    for(let i=0;i<MAX_WAKES;i++){
      const a=this.puffs[(this.next+i)%MAX_WAKES];
      if(a.life<=0)continue;
      if(dt>0)this.advance(a,dt,breeze,whirls);
      if(a.life<=0)continue;
      const age=a.age/a.life, v=a.kind===VAPOUR;
      const k=4+STRIDE*count++;
      u[k]=a.x; u[k+1]=a.y; u[k+2]=a.z;
      u[k+3]=v?a.size:a.size*(.52+.86*Math.sqrt(age));
      u[k+4]=age;
      u[k+5]=a.spin*(.38+age);
      u[k+6]=a.alpha*(v?1:Math.min(1,age*6)*clamp((1-age)*1.8))*(.7+.3*scale);
      u[k+7]=a.kind;
      if(v){
        const prev=a.side<0?left:right;
        if(prev)this.link(prev,a.x,a.y,a.z,age);
        if(a.side<0)left=k;else right=k;
      }
    }
    if(left||right){
      const n=Math.hypot(p.vx,p.vz);
      const rx=(n>.1?-p.vz/n:Math.cos(p.yaw))*.83;
      const rz=(n>.1?p.vx/n:Math.sin(p.yaw))*.83;
      if(left)this.link(left,p.x-rx,p.y+.92,p.z-rz,0);
      if(right)this.link(right,p.x+rx,p.y+.92,p.z+rz,0);
      // Cut the ribbon on landing instead of pinning it to a stationary player.
      if(speed===0){
        if(left)u[left+6]=0;
        if(right)u[right+6]=0;
      }
    }
    this.count=count;
    return count;
  }
  link(k,x,y,z,age){
    const u=this.data;
    u[k+8]=x;u[k+9]=y;u[k+10]=z;u[k+11]=age;
  }
}
