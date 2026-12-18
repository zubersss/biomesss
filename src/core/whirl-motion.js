// The walking pulse can move between slots 0 and 3 when the player
// starts a new Whirl. Match against both old centres before writing them.
// A teleport or world-window shift must never drag distant debris along.
export function whirlMotion(u, prev, next, out) {
  for (let s=0; s<=12; s+=12) {
    let x=0,z=0,limit=16;
    if (next[s+3]>0) {
      for (let p=prev; p<=prev+12; p+=12) {
        if (u[p+3]<=0) continue;
        const dx=next[s]-u[p],dz=next[s+1]-u[p+1],d=dx*dx+dz*dz;
        if (d<limit) { x=dx; z=dz; limit=d; }
      }
    }
    u[out++]=x;
    u[out++]=z;
  }
}
