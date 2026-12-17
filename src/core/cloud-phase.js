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
export function fitSky(target,w,h) {
  const fit=Math.min(.5,target.halfW/w,target.skyCapacityY/h,Math.sqrt(target.rayArea/(w*h)));
  target.skyCols=Math.max(1,Math.round(fit*w));
  target.skyRows=Math.max(1,Math.round(fit*h));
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
