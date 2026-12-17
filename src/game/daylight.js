// Sun elevation moves along the bake's fixed bearing. The chromatic
// response at each stop is computed once per map. Reuse the same sky
// and direction arrays so all the simulation stages see the transition.
const keys=['sunColor','skyTop','skyMid','skyHorizon','fog'];
const low=.075;
const tint=[[1,1,1,.78],[.21,.33,.54],[.45,.44,.56],[.92,.59,.48],[.45,.44,.56]];
// Skylight still reaches the floor under dark tropical foliage. Keep the
// sunset warm, or ease into moonlight for the night start.
const evening=[[.94,.71,.51,1],[.062,.12,.265],[.18,.22,.335],[.60,.36,.26],[.20,.23,.31]];
const moon=[[.54,.69,1,.74],[.042,.079,.18],[.075,.123,.212],[.22,.207,.298],[.095,.134,.22]];
export class Daylight {
  constructor(sky,setSun,dusk=false,blue=false,night=false){
    this.sky=sky;
    this.high=Math.asin(Math.min(1,sky.sunDir[1]));
    this.azimuth=Math.atan2(sky.sunDir[0],-sky.sunDir[2]);
    this.original=keys.map(key=>sky[key].slice());
    // skyMid may be a shared array from the map definition.
    sky.skyMid=sky.skyMid.slice();
    setSun(low);
    this.dusk=keys.map((key,i)=>sky[key].map((v,j)=>v*(tint[i][j]??1)));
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
      const dst=s[keys[i]],a=dark?this.dusk[i]:this.original[i],b=dark?moon[i]:this.dusk[i];
      // Fog carries its map-specific density in a fourth channel.
      for(let j=0;j<a.length;j++)dst[j]=a[j]+k*((b[j]??a[j])-a[j]);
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
