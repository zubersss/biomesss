// Offline quadrature for the Penumbra sky, using the local coordinate
// system and transfer curve of tools/airpath.mjs. Preintegrate the second
// scattering event over the sphere at a set of altitudes. The renderer
// still uses one filtered lookup in its existing sky draw.
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const radius=6371,top=82,W=80,H=48,D=17;
const steps=40, lightSteps=20, heights=33, directions=72;
const gas=[.0058,.01356,.0331],ozone=[.00065,.00188,.000085],dust=[.86,1,1.12];
const settings={
  desert:[.0071,.49,.47,.325,.14],snow:[.0021,1.15,.76,.8,.88],
  prairie:[.004,.34,.135,.186,.052],jungle:[.006,.065,.062,.115,.039],
};
const path=(r,mu)=>{
  const a=r*mu;
  return Math.sqrt(a*a+(radius+top)**2-r*r)-a;
};
const midpoint=(r,mu,d)=>Math.sqrt(r*r+d*d+2*r*mu*d);
const clamp=x=>Math.max(0,Math.min(1,x));
function bake(parameters){
  const [mist,floor,...ground]=parameters;
  const air=new Float64Array(3),attenuation=new Float64Array(3);
  const second=new Float64Array(heights*3),pixel=new Float64Array(3);
  const field=new Float64Array(3*W*H*D);
  let paths=0,sunRays=0,groundHits=0;
  // Slant optical depth, including the shadow of the solid planet.
  function beam(r,mu) {
    if(mu<0 && r*r*(1-mu*mu)<radius*radius)return false;
    const limit=path(r,mu);
    let begin=0,m=0,a=0,o=0;
    for(let i=1;i<=lightSteps;i++){
      const end=limit*i*i/(lightSteps*lightSteps);
      const h=midpoint(r,mu,(begin+end)*.5)-radius,span=end-begin;
      m+=Math.exp(-h/8.1)*span;
      a+=Math.exp(-h/1.34)*span;
      o+=Math.max(0,1-Math.abs(h-24)/14)*span;
      begin=end;
    }
    for(let ch=0;ch<3;ch++)air[ch]=Math.exp(-m*gas[ch]-a*mist*dust[ch]-o*ozone[ch]);
    sunRays++;
    return true;
  }
  function march(eye,up,az,el,primary){
    paths++;
    const horizon=eye*eye*(1-up*up);
    const hits=up<0 && horizon<radius*radius;
    const limit=hits ? -eye*up-Math.sqrt(radius*radius-horizon) : path(eye,up);
    const mu=up*el+Math.sqrt(Math.max(0,(1-up*up)*(1-el*el)))*az;
    const phaseR=.0596831*(1+mu*mu);
    const phaseM=.0795775*(1-.78**2)/Math.pow(1+.78**2-1.56*mu,1.5);
    let begin=0;
    pixel.fill(0);
    attenuation.fill(1);
    for(let k=1;k<=steps;k++){
      const end=limit*k*k/(steps*steps),s=(begin+end)*.5,ds=end-begin;
      begin=end;
      const r=midpoint(eye,up,s),h=Math.max(0,r-radius);
      const m=Math.exp(-h/8.1),a=Math.exp(-h/1.34)*mist,o=Math.max(0,1-Math.abs(h-24)/14);
      const lit=beam(r,(eye*el+s*mu)/r);
      const layer=Math.sqrt(h/top)*(heights-1),lo=Math.min(Math.floor(layer),heights-2),t=layer-lo;
      for(let ch=0;ch<3;ch++){
        const ray=m*gas[ch],haze=a*dust[ch],scattered=ray+haze*.92;
        const sigma=ray+haze+o*ozone[ch];
        const tr=Math.exp(-ds*sigma);
        const integrated=attenuation[ch]*(1-tr)/Math.max(1e-12,sigma);
        const pos=lo*3+ch;
        const ambient=primary ? second[pos]*(1-t)+second[pos+3]*t : 0;
        const direct=lit ? air[ch]*(phaseR*ray+phaseM*haze*.92) : 0;
        pixel[ch]+=integrated*(direct+ambient*scattered);
        attenuation[ch]*=tr;
      }
    }
    if(hits){
      groundHits++;
      const cosine=(eye*el+limit*mu)/radius;
      if(cosine>0 && beam(radius,cosine)){
        for(let ch=0;ch<3;ch++)pixel[ch]+=ground[ch]*attenuation[ch]*air[ch]*cosine/Math.PI;
      }
    }
  }
  for(let z=0;z<D;z++){
    const phase=z/(D-1);
    for(let moon=0;moon<2;moon++){
      const energy=moon ? .49*phase : 4.8*(1-.86*phase);
      if(!energy)continue;
      const el=Math.sin(moon?.075+.28*phase:.075-.246*phase);
      const spectrum=moon?[.61,.745,1]:[1,.944,.86];
      second.fill(0);
      for(let j=0;j<heights;j++){
        const eye=radius+Math.max(.005,top*(j/(heights-1))**2);
        // Pair azimuths with their reflections to keep the field smooth
        // as the light passes the horizon.
        for(let i=0;i<directions;i++){
          const up=2*((i%12)+.5)/12-1,az=Math.cos((Math.floor(i/12)+.5)*Math.PI/6);
          march(eye,up,az,el,false);
          for(let ch=0;ch<3;ch++)second[3*j+ch]+=pixel[ch]/directions;
        }
      }
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const up=(j/(H-1))**2,az=Math.cos(i*Math.PI/(W-1));
        march(radius+floor,up,az,el,true);
        const p=((z*H+j)*W+i)*3;
        for(let ch=0;ch<3;ch++)field[p+ch]+=pixel[ch]*spectrum[ch]*energy;
      }
    }
  }
  const bytes=Buffer.alloc(32+W*H*D*4);
  bytes.write('BMAS');
  [1,W,H,D].forEach((n,i)=>bytes.writeUInt32LE(n,4+i*4));
  const brightness=[];
  for(let z=0;z<D;z++){
    const phase=z/(D-1);
    let lum=0;
    for(let i=0;i<H*W;i++){
      const k=(z*H*W+i)*3;
      lum+=field[k]*.2126+field[k+1]*.7152+field[k+2]*.0722;
    }
    lum/=H*W;
    assert(Number.isFinite(lum)&&lum>0);
    const gain=Math.max(.28,Math.min(9.5,(.185*Math.exp(-phase*5.5)+.034)/lum));
    brightness.push(+(lum*gain).toFixed(5));
    for(let i=0;i<H*W;i++){
      const p=z*H*W+i,src=p*3,dst=32+p*4;
      const highlight=Math.max(field[src],field[src+1],field[src+2]);
      for(let ch=0;ch<3;ch++){
        const adapted=field[src+ch]*gain/(1+.84*highlight*gain);
        bytes[dst+ch]=Math.round(Math.sqrt(clamp(adapted))*255);
      }
      bytes[dst+3]=255;
    }
  }
  return [bytes,{backend:'CPU quadrature',samples:steps,lightSteps,directions,paths,sunRays,groundHits,brightness}];
}
export function skies(folder){
  const stats={};
  for(const [name,inputs] of Object.entries(settings)){
    const [bytes,result]=bake(inputs);
    writeFileSync(resolve(folder,'atmosphere_'+name+'.bin'),bytes);
    stats[name]=result;
    console.log(name,result.paths,'view and bounce paths',result.sunRays,'light paths',result.brightness[0],result.brightness.at(-1));
  }
  return stats;
}
