// Sun elevation moves along the bake's fixed bearing. The chromatic
// response at the two ends is computed once per map. Reuse the same sky
// and direction arrays so all the simulation stages see the transition.
const keys=['sunColor','skyTop','skyMid','skyHorizon','fog'];
const low=.075;
const tint=[[1,1,1,.78],[.21,.33,.54],[.45,.44,.56],[.92,.59,.48],[.45,.44,.56]];
export class Daylight {
  constructor(sky,setSun,dusk=false){
    this.sky=sky;
    this.high=Math.asin(Math.min(1,sky.sunDir[1]));
    this.azimuth=Math.atan2(sky.sunDir[0],-sky.sunDir[2]);
    this.original=keys.map(key=>sky[key].slice());
    // skyMid may be a shared array from the map definition.
    sky.skyMid=sky.skyMid.slice();
    setSun(low);
    this.dusk=keys.map((key,i)=>sky[key].map((v,j)=>v*(tint[i][j]??1)));
    this.value=this.target=+dusk;
    this.apply();
  }
  toggle(){this.target=1-this.target;}
  update(dt){
    const gap=this.target-this.value;
    if(!gap||dt<=0)return;
    this.value+=Math.sign(gap)*Math.min(Math.abs(gap),dt/5);
    this.apply();
  }
  apply(){
    const k=this.value*this.value*(3-2*this.value),s=this.sky;
    const el=this.high+(low-this.high)*k;
    s.sunDir[0]=Math.sin(this.azimuth)*Math.cos(el);s.sunDir[1]=Math.sin(el);
    s.sunDir[2]=-Math.cos(this.azimuth)*Math.cos(el);
    for(let i=0;i<keys.length;i++){
      const dst=s[keys[i]],a=this.original[i],b=this.dusk[i];
      for(let j=0;j<a.length;j++)dst[j]=a[j]+k*(b[j]-a[j]);
    }
  }
}
