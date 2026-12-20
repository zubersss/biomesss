// Sun elevation moves along the bake's fixed bearing. The chromatic
// response at each stop is computed once per map. Reuse the same sky
// and direction arrays so all the simulation stages see the transition.
import {clearLight} from '../core/mobile.js';
const keys=['sunColor','skyTop','skyMid','skyHorizon','fog'];
// Direct radiance, then the low air in each biome. Keep the sun on
// the bearing used to bake the terrain shadows. Colour distant ridges
// with light from the sky and leave the foreground clear.
const daylightProfiles = {
  prairie: [[1.0,.903,.723,3.05],[.42,.65,.88,.000112]],
  jungle:  [[1.0,.88,.65,3.03],[.32,.64,.68,.000215]],
  snow:    [[1.0,.905,.78,2.43],[.49,.69,.94,.00016]],
  desert:  [[1.0,.81,.56,2.72],[.86,.57,.365,.000124]],
};
const low=.075;
const tint=[[1,1,1,.78],[.21,.33,.54],[.45,.44,.56],[.92,.59,.48],[.45,.44,.56]];
// Skylight still reaches the floor under dark tropical foliage. Keep the
// sunset warm, or ease into moonlight for the night start.
const evening=[[.94,.71,.51,1],[.062,.12,.265],[.18,.22,.335],[.60,.36,.26],[.20,.23,.31]];
const moon=[[.54,.69,1,.74],[.042,.079,.18],[.075,.123,.212],[.22,.207,.298],[.095,.134,.22]];
const BIOME_DUSK = {
  desert:  [[1.06,.94,.82,1],[1.10,.96,.88],[1.15,.95,.84],[1.18,.94,.78],[1.14,.96,.82]],
  snow:    [[.96,.95,1.08,1],[.92,1.02,1.18],[1.06,.96,1.12],[1.12,.92,1.08],[.96,1.02,1.14]],
  jungle:  [[1.02,.96,.86,1],[.86,1.08,1.04],[.92,1.06,1.00],[1.06,.98,.86],[.88,1.08,.98]],
  prairie: [[1.04,.99,.90,1],[.98,1.00,1.04],[1.04,.98,.94],[1.08,.98,.88],[1.02,.99,.94]],
};
const BIOME_MOON = {
  desert:  [[1.04,.98,.92,1],[1.02,.98,.94],[1.04,.98,.92],[1.08,.98,.90],[1.04,.98,.92]],
  snow:    [[.96,1.04,1.12,1],[.95,1.06,1.15],[.98,1.06,1.14],[1.00,1.08,1.16],[.98,1.06,1.14]],
  jungle:  [[.92,1.04,1.00,1],[.88,1.08,1.02],[.90,1.08,1.00],[.92,1.06,.96],[.90,1.08,.98]],
  prairie: [[1.00,1.00,1.00,1],[1.00,1.00,1.00],[1.00,1.00,1.00],[1.00,1.00,1.00],[1.00,1.00,1.00]],
};
export class Daylight {
  constructor(sky,setSun,dusk=false,blue=false,night=false,biome=''){
    this.sky=sky;
    this.high=Math.asin(Math.min(1,sky.sunDir[1]));
    this.azimuth=Math.atan2(sky.sunDir[0],-sky.sunDir[2]);
    this.original=keys.map(key=>sky[key].slice());
    this.dayProfile=clearLight && daylightProfiles[biome];
    // skyMid may be a shared array from the map definition.
    sky.skyMid=sky.skyMid.slice();
    setSun(low);
    const bd=BIOME_DUSK[biome], bm=BIOME_MOON[biome];
    this.dusk=keys.map((key,i)=>sky[key].map((v,j)=>v*(tint[i][j]??1)*(bd?(bd[i][j]??1):1)));
    this.moon=moon.map((row,i)=>row.map((v,j)=>v*(bm?(bm[i][j]??1):1)));
    this.blue=blue;
    if(blue)for(let i=0;i<keys.length;i++){
      const b=this.dusk[i], end=evening[i];
      for(let j=0;j<end.length;j++)b[j]+=(end[j]-b[j])*(i===0 ? .36 : .72);
    }
    this.value=this.target=blue && night ? 2 : +dusk;
    this.apply();
  }
  useScattering(light){
    this.indirect=light;
    this.apply();
  }
  toggle(){this.target=(this.target+1)%(this.blue?3:2);}
  update(dt){
    const gap=this.target-this.value;
    if(!gap||dt<=0)return;
    this.value+=Math.sign(gap)*Math.min(Math.abs(gap),dt/5);
    this.apply();
  }
  apply(){
    const dark=this.value>1,x=dark?this.value-1:this.value;
    const k=x*x*(3-2*x),s=this.sky;
    const el=dark?low+(.355-low)*k:this.high+(low-this.high)*k;
    s.twilight=dark ? .65+.35*k : this.blue ? .65*k : 0;
    s.sunDir[0]=Math.sin(this.azimuth)*Math.cos(el);s.sunDir[1]=Math.sin(el);
    s.sunDir[2]=-Math.cos(this.azimuth)*Math.cos(el);
    for(let i=0;i<keys.length;i++){
      const dst=s[keys[i]],a=dark?this.dusk[i]:this.original[i],b=dark?this.moon[i]:this.dusk[i];
      // Fog carries its map-specific density in a fourth channel.
      for(let j=0;j<a.length;j++)dst[j]=a[j]+k*((b[j]??a[j])-a[j]);
    }
    // Blend from the same baseline on every evaluation. Night, sunset
    // and the scattering data retain their calibrated values.
    if(this.dayProfile && !dark){
      for(let j=0;j<4;j++){
        s.sunColor[j]+=(this.dayProfile[0][j]-this.original[0][j])*(1-k);
        s.fog[j]+=(this.dayProfile[1][j]-this.original[4][j])*(1-k);
      }
    }
    // Match the 17 scattering samples used by the sky shader. Apply on
    // clock changes only, through existing ambient and haze uniforms.
    // Keep noon and the direct sun (including its shadows) unchanged.
    const light=this.indirect;
    if(light && s.twilight>.28){
      const pos=dark?k*16:0,idx=Math.min(15,Math.floor(pos)),w=pos-idx;
      const f=Math.min(1,(s.twilight-.28)/.37);
      const gain=f*f*(3-2*f)*(.67+pos*.043);
      for(let c=0;c<3;c++){
        const j=idx*6+c;
        const up=(light[j]*(1-w)+light[j+6]*w)*gain;
        const side=(light[j+3]*(1-w)+light[j+9]*w)*gain;
        s.skyTop[c]+=up;
        s.skyMid[c]+=.45*(up+side);
        s.skyHorizon[c]+=.64*side;
        s.fog[c]+=.28*side;
      }
    }
  }
}

// The shared inverse is only used to get directions in the sky and cloud
// shaders. Form its rotation and inverse projection directly. Subtracting
// two points 75 cm apart after translating both by kilometres loses bits.
// Portal cameras keep their own oblique projection.
export function skyRays(out,cam){
  const v=cam.view,p=cam.proj;
  for(let i=0;i<3;i++){
    out[16+i]=v[4*i]/p[0];
    out[20+i]=v[4*i+1]/p[5];
    out[24+i]=0;
    out[28+i]=-v[4*i+2];
  }
  out[19]=out[23]=0;
  out[27]=1/p[14];out[31]=p[10]/p[14];
}
