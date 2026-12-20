export const BIOMES=[
  {id:'prairie',label:'Prairie',color:0x5affd7},
  {id:'desert',label:'Desert',color:0xffbb55},
  {id:'snow',label:'Snow',color:0x86ceff},
  {id:'jungle',label:'Jungle',color:0xb3ff60}
];
export const spawn=()=>({x:1.3,z:1.93,yaw:.231,pitch:.048,steps:0});
const obstacles=[
  [-4.59,4.57,3.91,5.96],              // south furniture
  [-4.99,-2.82,-5.89,-3.21], [2.82,4.99,-5.89,-3.21],
  [-2.99,-1.43,-4.56,-2.84], [1.43,2.99,-4.56,-2.84],
  [10.41,12.09,-2.49,-1.05],           // telescope
  [5.41,11.34,-5.1,-3.6], [5.41,11.34,3.6,5.1]
];
export function walkable(x,z){
  const inside=(Math.abs(x)<4.56 && Math.abs(z)<5.61) ||
      (x<0 && x>-10.58 && Math.abs(z)<(x<-5.48?2.57:1.52)) ||
      (x>0 && x<12.52 && Math.abs(z)<(x<5.35?4.55:4.48));
  if(!inside)return false;
  if(Math.abs(x-4.86)<.39&&Math.abs(Math.abs(z)-3)<.39)return false;
  return !obstacles.some(([l,r,n,s])=>x>=l && x<=r && z>=n && z<=s);
}
export function move(p,strafe,forward,dt) {
  const a=Math.sin(p.yaw),b=Math.cos(p.yaw);
  const mag=Math.hypot(strafe,forward),step=dt*3.62/Math.max(1,mag);
  const dx=step*(strafe*b-forward*a),dz=step*(-strafe*a-forward*b);
  const x=p.x,z=p.z;
  if(walkable(p.x+dx,p.z))p.x+=dx;
  if(walkable(p.x,p.z+dz))p.z+=dz;
  const dist=Math.hypot(x-p.x,z-p.z);
  p.steps+=dist*2.38;
  return dist;
}
function reachable(p,x,z) {
  for(let i=1;i<=32;i++)if(!walkable(p.x+(x-p.x)*i/32,p.z+(z-p.z)*i/32))return false;
  return true;
}
// A shot locks onto the brass machine when aimed through it. Everywhere
// else it stops just before the first solid object, facing the player.
export function target(p) {
  const dx=-Math.sin(p.yaw),dz=-Math.cos(p.yaw);
  const dot=dx*-p.x+dz*(-3.59-p.z);
  if(dot>1.25 && dot<8 && Math.abs(dz*p.x-dx*(3.59+p.z))<1.66 && reachable(p,0,-3.59))
    return {x:0,z:-3.59,yaw:dz<0?0:Math.PI,large:true};
  let best=null;
  for(let i=1;i<=40;i++){
    const x=p.x+i*.1*dx,z=p.z+i*.1*dz;
    if(!walkable(x,z))break;
    if(i>10 && walkable(x+dz*.79,z-dx*.79)&&walkable(x-dz*.79,z+dx*.79))
      best={x,z,yaw:p.yaw,large:false};
  }
  return best;
}
export function crossing(p,gate) {
  const a=Math.sin(gate.yaw), b=Math.cos(gate.yaw), dx=p.x-gate.x,dz=p.z-gate.z;
  return Math.abs(a*dx+b*dz)<.38 && Math.abs(b*dx-a*dz)<(gate.large?1.48:.91);
}
