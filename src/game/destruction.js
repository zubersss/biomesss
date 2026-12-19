import { ImpactTerrain } from '../world/impact.js';
import { MassFlight } from './mass-flight.js';
import { sandboxV2 } from '../core/mobile.js';

// Shared by the existing pad, spellbook, and guardian attacks. Resolve the
// medium at the redirected contact point, before displacing any material.
export function connectImpacts(map,sim,collision,stream,pw,magic,folk,splashes){
  const land=new ImpactTerrain(map,sim,collision,stream);
  const keep=magic?.keep;
  if(keep){
    keep.splash=(x,z,speed,size)=>splashes.add(x,z,speed,size);
    keep.onHotLand=(x,z,heat)=>pw.igniteAt?.(x,z,heat);
  }
  pw.onIceShatter=(x,y,z,r,force)=>keep?.fractureIce?.(map,x,y,z,r,force)??0;
  pw.onWetBolt=(x,y,z,power)=>magic?.chainWater?.(x,y,z,power,pw,map,folk)??0;
  if(folk&&keep)folk.keep=keep;
  pw.massFlight=new MassFlight(keep,folk,magic?.encounters);
  function shatterIceAt(x,z,r){
    if(!map.ice)return 0;
    const c=map.cell,n=map.n;
    const i0=Math.max(0,Math.floor((x-r)/c)),i1=Math.min(n-1,Math.floor((x+r)/c));
    const j0=Math.max(0,Math.floor((z-r)/c)),j1=Math.min(n-1,Math.floor((z+r)/c));
    const r2=r*r; let maxIce=0;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const ux=(i+.5)*c-x,uz=(j+.5)*c-z;
      if(ux*ux+uz*uz>r2)continue;
      const k=j*n+i,v=map.ice[k];
      if(v>maxIce)maxIce=v;
      if(v>0)map.ice[k]=0;
    }
    return maxIce;
  }
  function hit(x,y,z,r,force,kind,dx=0,dz=0,grade=0){
    if(!map.inside(x,z)||!(r>0&&force>0)||!Number.isFinite(x+y+z+r+force+dx+dz))return false;
    const floor=map.solidAt(x,z),depth=pw.waterAt(x,z);
    r=Math.min(26,r);force=Math.min(1,force);
    if(land.strata.visible.length&&land.strata.breakAt(x,y,z,r)){
      land.shards+=keep?.fractureGround(map,x,floor,z,r,force)??0;
      if(y-floor>r){
        if(depth<=.1)magic?.dust?.(map,x,y,z,r,force);
        return true;
      }
    }
    if(y-floor-depth>r)return false;
    // Shatter frozen lake/glacier ice sheets on impact into buoyant translucent shards.
    const iceHit=map.ice&&map.inside(x,z)?shatterIceAt(x,z,r*.85):0;
    if(iceHit>.04){
      land.shards+=keep?.fractureIce?.(map,x,floor+depth+iceHit,z,r*.85,force)??0;
    }
    if(depth>.1){
      splashes.add(x,z,6+13*force,.7+Math.min(1.2,r/8));
      land.splashes++;
      if(sandboxV2&&(kind==='fireball'||kind==='lightning'||kind==='sunfall'||kind==='collapse')){
        pw.steamDetonation?.(x,z,r,force,depth);
      }
      if(!sandboxV2&&kind!=='bore')return false;
      // Water cushions the blast instead of making riverbeds and dam rims indestructible,
      // allowing heavy strikes and bores to breach lakes and unleash valley floods.
      y=floor;
      force*=kind==='bore'?.8:Math.exp(-depth*.28);
    }
    if(kind==='bore'){
      const steps=Math.max(1,Math.min(4,Math.ceil(Math.hypot(dx,dz)/Math.max(4,r))));
      for(let s=0;s<=steps;s++){
        const t=s/steps;
        const bx=x+dx*t,by=y+grade*t,bz=z+dz*t;
        keep?.hitByMass(bx,by,bz,r*.67,force,folk);
        folk?.breakFencesAt?.(bx,bz,r*.9,keep);
      }
    }else if(kind==='fireball'||kind==='crush'||kind==='slam'||kind==='collapse'||kind==='lightning'||kind==='throw'||kind==='boss'||kind==='wave'||kind==='shear'||kind==='sunfall'){
      keep?.hitByMass(x,y,z,r*.67,force,folk);
    }
    const alt=Math.max(0,(y-floor)/r);
    force*=Math.max(0,1-alt*alt);
    if(force*r<.6)return false;
    folk?.breakFencesAt?.(x,z,r*1.08,keep);
    if(depth<=.1)magic?.dust?.(map,x,floor,z,r,force);
    land.shards+=keep?.fractureGround(map,x,y,z,r,force)??0;
    const cutOk=land.cut(x,z,r,force,dx,dz,kind==='bore'?floor:null,grade);
    if(cutOk)pw.onTreeUproot?.(x,z,r,force,dx,dz);
    return cutOk;
  }
  pw.groundImpact=hit;
  pw.strata=land.strata;
  if(collision)collision.strata=land.strata;
  if(magic){
    magic.strata=land.strata;
    magic.groundImpact=hit;
    magic.bore=(x,y,z,dx,dy,dz,r,q)=>{
      const length=6+24*q;
      // A rising ray exits the hillside as soon as the bit clears the
      // ground. Vertical casts dig in place, without inventing a tunnel.
      let reach=0;
      for(let d=0;d<=length;d+=1){
        const px=x+dx*d,pz=z+dz*d;
        if(!map.inside(px,pz)||y+dy*d>map.solidAt(px,pz)+r+pw.waterAt(px,pz))break;
        reach=d;
      }
      const grade=Math.max(-.14,Math.min(.14,dy*.24))*reach;
      return hit(x,y,z,r,.52+.48*q,'bore',dx*reach,dz*reach,grade)?reach:0;
    };
  }
  return land;
}
