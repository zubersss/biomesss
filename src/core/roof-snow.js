import { clamp } from './math.js';

// Use the house probe. Cold alone cannot replace snow removed by a gust.
export function roofSnow(depth,dt,temp,wind,shock,g,snow,fire) {
  const cold=clamp((1.5-temp)*.45,0,1);
  const source=clamp(snow*5,0,1);
  const catchRate=.27*source*cold*clamp(1.5-wind/16,0,1);
  const melt=.058*clamp(temp,0,12)+fire;
  const strip=.031*Math.max(wind-12,0)+Math.max(0,.45-g)*.84+shock*.52;
  return clamp(depth+dt*(catchRate*(1-depth)-melt-strip*depth),0,1);
}
