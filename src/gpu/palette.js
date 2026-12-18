import {softGrade} from '../core/mobile.js';

// Inputs are display colours after tone mapping. The phone samples this
// table once, with hardware trilinear interpolation. Keep the scene in
// that space through the look, before the HUD and hit feedback.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const byte=x=>Math.round(255*clamp(x));

// Regrade the private, decoded cube in place. Its X, Y and Z coordinates
// are ungraded red, green and blue. Keep some of the biome's original look
// while recovering colour separation lost at channel saturation.
export function gradePalette(lut,n,biome){
  if(n!==32 || lut?.length!==4*n*n*n)return false;
  const forest=biome==='jungle', cold=biome==='snow';
  const old=biome==='desert' ? .48 : .34;
  const step=(1-old)/(n-1);
  for(let b=0,i=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++,i+=4){
    const red=r*step+old*lut[i]/255;
    const green=g*step+old*lut[i+1]/255;
    const blue=b*step+old*lut[i+2]/255;
    const y=.2126*red+.7152*green+.0722*blue;
    const range=Math.max(red,green,blue)-Math.min(red,green,blue);
    // Distinguish lime from golden petals, sand and warm skin. Ease into
    // the adjustment at both edges so a slow dusk never changes hue abruptly.
    const leaf=ease((green-red+.018)/.19)*ease((green-blue)/.26);
    const vivid=ease((range-.19)/.58);
    const dark=1-ease((y-.14)/.31);
    const chroma=1-.12*vivid-.18*dark-leaf*(forest ? .19 : .16);
    const shoulder=ease((y-.72)/.28);
    const middle=y*(1-y);
    // Adapt the decoded lookup once. Preserve black, the toe of night
    // shadows and peak white while easing back the sunlit midtones.
    const trim=softGrade ? .147*ease((y-.075)/.34) : 0;
    const tone=y+middle*(.115*(2*y-1)-leaf*(forest ? .24 : .21)-.055*shoulder+.12*dark-trim);
    const cool=middle*(1-ease((y-.16)/.39));
    const warm=middle*ease((y-.35)/.39)*(1-shoulder)*(cold ? .48 : .62+.38*ease(range/.14));
    const shade=leaf*middle*(1-ease((y-.38)/.4));
    // Cool shade under the canopy, warm grazing light on exposed tips.
    lut[i]=byte(tone+(red-y)*chroma+.063*warm-.029*cool-.075*shade);
    lut[i+1]=byte(tone+(green-y)*chroma+.011*warm+.007*cool);
    lut[i+2]=byte(tone+(blue-y)*chroma-.052*warm+.061*cool+.104*shade);
  }
  return true;
}
