// Wild's swept throw adapted to the original moving world and its two
// moving brush slots. One sweep per packed ball, independent of grain count.
import {clamp} from '../core/math.js';

function intersects(pw,x,y,z,r){
  return y-r<=pw._height(x,z)+Math.max(0,pw.waterAt(x,z))||pw.strata?.block(x,y,z,r);
}

export function sweepMass(pw,keep,folk,boss,x,y,z,dx,dy,dz,r,out){
  const size=pw.map.size;
  let end=1,kind='';
  if(x<0||z<0||x>size||z>size){out.x=x;out.y=y;out.z=z;return 'exit';}
  if(dx>0)end=Math.min(end,(size-x)/dx);
  if(dx<0)end=Math.min(end,-x/dx);
  if(dz>0)end=Math.min(end,(size-z)/dz);
  if(dz<0)end=Math.min(end,-z/dz);
  if(end<1)kind='exit';
  const wall=keep?.hitStructure(x,y,z,dx,dy,dz,r,folk)??1;
  if(wall<end){end=wall;kind='wall';}
  if(boss?.hp>0){
    // Expanded upright cylinder, including the ends. A grazing head hit
    // mustn't be missed just because a guardian is tall.
    const sx=x-boss.x,sz=z-boss.z,rr=r+boss.radius;
    const a=dx*dx+dz*dz,b=sx*dx+sz*dz,c=sx*sx+sz*sz-rr*rr;
    const det=b*b-a*c;
    if(det>=0&&(a>0||c<=0)){
      let lo=a?Math.max(0,(-b-Math.sqrt(det))/a):0;
      let hi=a?Math.min(end,(-b+Math.sqrt(det))/a):end;
      const bot=boss.y-r-y,top=boss.y+boss.height+r-y;
      if(dy){lo=Math.max(lo,(dy>0?bot:top)/dy);hi=Math.min(hi,(dy>0?top:bot)/dy);}
      else if(bot>0||top<0)hi=-1;
      if(lo<=hi){end=lo;kind='guardian';}
    }
  }
  const span=pw.strata?.visible.length?Math.hypot(dx,dy,dz):Math.hypot(dx,dz);
  const steps=Math.max(1,Math.ceil(span*end/.25));
  let previous=0;
  for(let i=0;i<=steps;i++){
    let t=end*i/steps;
    if(!intersects(pw,x+dx*t,y+dy*t,z+dz*t,r)){previous=t;continue;}
    if(i)for(let j=0;j<6;j++){
      const m=(previous+t)*.5;
      if(intersects(pw,x+dx*m,y+dy*m,z+dz*m,r))t=m;
      else previous=m;
    }
    end=t;kind=pw.strata?.block(x+dx*t,y+dy*t,z+dz*t,r)?'roof':pw.waterAt(x+dx*t,z+dz*t)>.1?'water':'ground';break;
  }
  out.x=x+dx*end;out.y=y+dy*end;out.z=z+dz*end;
  return kind;
}

export class MassFlight {
  constructor(keep,folk,encounters){
    this.keep=keep;this.folk=folk;this.encounters=encounters;
    this.out={x:0,y:0,z:0};
    this.hits={ground:0,water:0,wall:0,guardian:0,roof:0};
  }
  launch(pw,p){
    const a=p.args,b=pw.particleBall?.data;
    const held=b&&b[3]>0&&Math.hypot(b[0]-a[0],b[2]-a[1])<b[3]+2;
    p.radius=held?b[3]:clamp(.205*a[2],.88,6);
    const floor=pw._height(a[0],a[1])+pw.waterAt(a[0],a[1]);
    p.cy=Math.max(floor+p.radius+.22,held?b[1]:a[8]+p.radius*1.52+.62);
    p.vy=4.8+4.8*clamp(a[9],0,1);
    p.contact='';
  }
  advance(pw,p,t){
    if(t<=0)return;
    const a=p.args,r=p.radius,en=this.encounters,o=this.out;
    const dy=(p.vy-4.905*t)*t;
    const kind=sweepMass(pw,this.keep,this.folk,en?.active?en.boss:null,
      a[0],p.cy,a[1],p.vx*t,dy,p.vz*t,r,o);
    p.vy-=9.81*t;
    a[0]=o.x;a[1]=o.z;p.cy=o.y;
    if(!kind&&p.t>t)return;
    // A missile leaving the window or expiring over a ravine simply
    // sheds its grains. Never strike a clamped map edge or the valley below.
    p.t=0;p.contact=kind||'exit';
    const wind=pw._tagged('throwWind');
    if(wind){wind.t=0;pw._clear(wind.slot);}
    if(p.contact==='exit')return;
    this.hits[kind]++;
    const force=clamp(.24+.48*a[9]+Math.hypot(p.vx,p.vz)*.007,.3,1);
    a[8]=pw._height(o.x,o.z);
    if(kind==='wall')this.keep.hitByMass(o.x,o.y,o.z,r+.25,force,this.folk);
    if(kind==='guardian')en.strike(o.x,o.y,o.z,r*1.45,38*force);
    if(kind==='roof')pw.groundImpact?.(o.x,o.y,o.z,2.2+r*1.5,force,'throw');
    if(kind==='ground'||kind==='water')
      pw.groundImpact?.(o.x,a[8],o.z,2.2+r*2.1,force,'throw');
  }
}
