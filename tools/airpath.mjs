// Small, deterministic build tool for dusk and moonlight. Run locally
// with node tools/airpath.mjs. Each texel integrates a ray over a curved
// planet. Store linear radiance with a square-root transfer for RGBA8.
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const radius=6371, top=82; // kilometres
const W=80,H=48,D=17,steps=36,lightSteps=18;
const molecular=[.0058,.0135,.0331],ozone=[.00062,.0018,.000085];
const assets=new URL('../site/assets/aaa/',import.meta.url);
const path=(r,cos)=>{
  const b=r*cos;
  return Math.sqrt(b*b+(radius+top)**2-r*r)-b;
};
const altitude=(r,cos,d)=>Math.sqrt(r*r+d*d+2*r*cos*d)-radius;
const haze=h=>Math.exp(-h/1.34);
const gas=h=>Math.exp(-h/8.1);
const band=h=>Math.max(0,1-Math.abs(h-24)/14);
const smooth=x=>x<0?0:x>1?1:x*x*(3-2*x);
const byte=x=>Math.round(Math.min(1,Math.max(0,x))*255);

// The solid planet occludes the sun after it dips below the horizon.
// Integrate from each view sample towards the light with finer steps
// in dense air. Return a separate optical depth for each component.
function incoming(r,dot,out){
  if(dot<0 && r*r*(1-dot*dot)<radius*radius)return false;
  const max=path(r,dot);
  let begin=0,a=0,b=0,c=0;
  for(let i=1;i<=lightSteps;i++){
    const end=max*i*i/(lightSteps*lightSteps);
    const span=end-begin,h=altitude(r,dot,(begin+end)*.5);
    a+=gas(h)*span;b+=haze(h)*span;c+=band(h)*span;
    begin=end;
  }
  out[0]=a;out[1]=b;out[2]=c;
  return true;
}
function bake(place,mist,floor){
  const field=new Float32Array(W*H*D*3);
  const out=Buffer.alloc(32+4*D*H*W),ray=new Float64Array(3);
  out.write('BMAS');
  [1,W,H,D].forEach((n,i)=>out.writeUInt32LE(n,4+i*4));
  let calls=0;
  for(let j=0;j<H;j++){
    const up=(j/(H-1))**2,side=Math.sqrt(1-up*up);
    const eye=radius+floor,limit=path(eye,up);
    let begin=0,dair=0,ddust=0,dozone=0;
    for(let k=1;k<=steps;k++){
      const end=limit*(k/steps)**2,s=(begin+end)*.5,ds=end-begin;
      begin=end;
      const h=altitude(eye,up,s),r=radius+h;
      const a=gas(h),b=haze(h),c=band(h);
      const distance=[dair+a*ds*.5,ddust+b*ds*.5,dozone+c*ds*.5];
      dair+=a*ds;ddust+=b*ds;dozone+=c*ds;
      for(let z=0;z<D;z++){
        const phase=z/(D-1);
        for(let src=0;src<2;src++){
          const angle=src?.075+.28*phase:.075-.245*phase;
          const el=Math.sin(angle),beam=side*Math.cos(angle);
          const intensity=src?smooth(phase)*.5:4.65*(1-phase*.72);
          if(!intensity)continue;
          for(let i=0;i<W;i++){
            const mu=up*el+beam*Math.cos(i*Math.PI/(W-1));
            const cos=(eye*el+s*mu)/r;
            if(!incoming(r,cos,ray))continue;
            calls++;
            const phaseR=.05968*(1+mu*mu);
            const phaseM=.0317/(1.58-1.52*mu)**1.5;
            for(let ch=0;ch<3;ch++){
              const loss=(ray[0]+distance[0])*molecular[ch]+(ray[1]+distance[1])*mist+(ray[2]+distance[2])*ozone[ch];
              const spec=src?.51+.245*ch:1-.051*ch;
              const scattering=phaseR*molecular[ch]*a+phaseM*mist*b*.91;
              field[((z*H+j)*W+i)*3+ch]+=scattering*ds*intensity*spec*Math.exp(-loss);
            }
          }
        }
      }
    }
  }
  // Add broad skylight and a small ground contribution. A low sky
  // slowly shifts from a peach horizon into the cool shadow band.
  for(let z=0;z<D;z++){
    const night=z/(D-1),base=z*H*W;
    let brightness=0;
    for(let k=0;k<W*H;k++)brightness+=field[3*(base+k)+1];
    const exposure=Math.min(7,(.016+.18*Math.exp(-6*night))/Math.max(1e-4,brightness/(W*H)));
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const up=(j/(H-1))**2,p=base+j*W+i;
      const rim=Math.exp(-up*9);
      for(let c=0;c<3;c++){
        const scatter=field[3*p+c]*exposure;
        const fill=(.004+.004*c*c)+rim*(.012+.036*(1-night)*(2-c));
        out[32+4*p+c]=byte(Math.sqrt(fill+scatter/(1+1.08*scatter)));
      }
      out[32+4*p+3]=255;
    }
  }
  const file='atmosphere_'+place+'.bin';
  writeFileSync(new URL(file,assets),out);
  const hash=createHash('sha256').update(out).digest('hex');
  console.log(file,calls,'light paths',hash);
}
for(const [name,mist,floor] of [['snow',.003,1.15],['jungle',.015,.065],['prairie',.008,.34],['desert',.022,.49]]){
  bake(name,mist,floor);
}
