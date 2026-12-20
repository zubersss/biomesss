// The march adds a quarter-cycle per quadrant, then a global rotation
// from the high bits of a multiplicative hash. The history still visits
// all four positions. Counterrotate just the depth sample so a stationary
// ray no longer jumps between opposite ends of a long interval.
// In SUB_ORDER the offsets are 0, .5, .25 and .75. These small frame
// indices place the hash within .0004 of their additive inverses.
const counter=[0,1220,3804,2584];
export const depthPhase=frame=>counter[frame&3];
export const depthSample=(byte,range=.46)=>Math.round(127.5+(byte-127.5)*range);

// Pair neighbouring rays at roughly 1/3 and 2/3 of a step. Every 2x2
// footprint contains two of each. Retain a little blue noise to break up
// depth bands, keeping the same depth while the four pixel positions cycle.
export function pairedDepth(byte,x,y) {
  return depthSample(byte,.09) + (((x ^ y) & 1) ? 41 : -41);
}

// Landscape is the playable view on touch devices. Size the long side
// for that view even when loading starts behind the rotation prompt.
// Borrow unused rows of the history (also home to the square shadow map)
// to fit the same number of rays after the browser bars move.
export function skyCapacity(target, width, height, scale, shadowSize) {
  const x=Math.ceil(Math.max(width,height)*scale);
  const y=Math.ceil(Math.min(width,height)*scale);
  target.halfW=x; target.halfH=y;
  target.cloudW=Math.ceil(x/2);
  target.skyCapacityY=Math.max(y,Math.min(shadowSize,Math.ceil(x*.625)));
  target.cloudH=Math.ceil(target.skyCapacityY/2);
  target.rayArea=x*y;
}
export function fitSky(target,w,h,scale=1) {
  const fit=Math.min(.5,target.halfW/w,target.skyCapacityY/h,Math.sqrt(target.rayArea/(w*h))*scale);
  target.skyCols=Math.max(1,Math.round(fit*w));
  target.skyRows=Math.max(1,Math.round(fit*h));
}

// Catch sustained GPU misses, including a climb after the last particles
// have settled. Keep the scene at the governor's chosen pixel density.
// Reuse the cloud history and its previous viewport transform. No resize.
export class SkyBudget {
  frames=0; misses=0; work=0; cool=0; level=0; peak=0;
  update(scene) {
    const budget=scene.frameTarget;
    if(budget>0 && scene.workSeconds>0){
      this.work+=Math.min(1.6,scene.workSeconds/budget);
      if(scene.playerDt>(scene.lateAt || budget*1.25))this.misses++;
      if(++this.frames===24){
        const used=this.work/this.frames;
        if(this.misses>=3 && used>.88){
          this.level=Math.min(2,this.level+1);
          this.peak=Math.max(this.level,this.peak);
        }
        this.cool=this.level && !this.misses && used<.78 ? this.cool+1 : 0;
        if(this.cool>=5){this.level--;this.cool=0;}
        this.frames=this.work=this.misses=0;
      }
    }
    return this.level===0?1:this.level===1?.84:.73;
  }
}

// The history looks up the previous position of a point in the air.
// The world window and a parcel of cloud both move between the frames.
export function reprojectCloud(r, shiftX, shiftZ, dx, dz, move) {
  r[20]=shiftX-dx;
  r[21]=shiftZ-dz;
  // During fast turns prefer the latest samples. Leave the uncontaminated
  // still view on its longer average. The march handles lightning itself.
  const u=Math.max(0,Math.min(1,(move-.35)/6));
  r[22]=.06+.075*u*u*(3-2*u);
}
