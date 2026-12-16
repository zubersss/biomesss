// The march adds a quarter-cycle per quadrant, then a global rotation
// from the high bits of a multiplicative hash. The history still visits
// all four positions. Counterrotate just the depth sample so a stationary
// ray no longer jumps between opposite ends of a long interval.
// In SUB_ORDER the offsets are 0, .5, .25 and .75. These small frame
// indices place the hash within .0004 of their additive inverses.
const counter=[0,1220,3804,2584];
export const depthPhase=frame=>counter[frame&3];
export const depthSample=byte=>Math.round(127.5+(byte-127.5)*.46);
