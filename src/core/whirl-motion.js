// The walking pulse can move between slots 0 and 3 when the player
// starts a new Whirl. Match against both old centres before writing them.
// A teleport or world-window shift must never drag distant debris along.
export function whirlMotion(u, prev, next, out) {
  let matches=0;
  for (let s=0; s<=12; s+=12) {
    let x=0,z=0,limit=16,source=0;
    if (next[s+3]>0) {
      for (let p=prev; p<=prev+12; p+=12) {
        if (u[p+3]<=0) continue;
        const dx=next[s]-u[p],dz=next[s+1]-u[p+1],d=dx*dx+dz*dz;
        if (d<limit) { x=dx; z=dz; limit=d; source=p===prev?1:2; }
      }
    }
    u[out++]=x;
    u[out++]=z;
    matches|=source<<(s===0?0:2);
  }
  return matches;
}
