import { ImpactTerrain } from '../world/impact.js';
import { MassFlight } from './mass-flight.js';

// Shared by the existing pad, spellbook, and guardian attacks. Resolve the
// medium at the redirected contact point, before displacing any material.
export function connectImpacts(map,sim,collision,stream,pw,magic,folk,splashes){
  const land=new ImpactTerrain(map,sim,collision,stream);
  const keep=magic?.keep;
  if(keep)keep.splash=(x,z,speed,size)=>splashes.add(x,z,speed,size);
  pw.massFlight=new MassFlight(keep,folk,magic?.encounters);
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
    if(depth>.1){
      splashes.add(x,z,6+13*force,.7+Math.min(1.2,r/8));
      land.splashes++;
      if(kind!=='bore')return false;
      // A piercing ray can breach the bank from the water side as well.
      // Water limits penetration and cushions the flying stone.
      y=floor;force*=.8;
    }
    if(kind==='fireball'||kind==='crush'||kind==='slam'||kind==='collapse'||kind==='lightning')
      keep?.hitByMass(x,y,z,r*.67,force,folk);
    const alt=Math.max(0,(y-floor)/r);
    force*=Math.max(0,1-alt*alt);
    if(force*r<.6)return false;
    if(depth<=.1)magic?.dust?.(map,x,floor,z,r,force);
    land.shards+=keep?.fractureGround(map,x,y,z,r,force)??0;
    return land.cut(x,z,r,force,dx,dz,kind==='bore'?floor:null,grade);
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
