// Offline airflow from 25, 100 and 300 m above local terrain, in fair
// weather and a turning squall. Samples at the map's world coordinates,
// independent of the current sliding simulation window. All scratch is
// allocated once. The ground simulation owns the lowest layer.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>x*x*(3-2*x);
const mix=(a,b,k)=>a+(b-a)*k;
const layer=256*256*4;
export function squallWeight(world){
  return clamp(Math.max(world?.sky?.squall||0,(world?.rain||0)*1300));
}
export class ValleyWind {
  constructor(data,front=null){
    if(data.length!==6*layer)throw Error('Wind layer count');
    this.data=data;
    this.front=front;
    this.gust=new Float32Array(4);
    this.fair=new Float32Array(4);
    this.wet=new Float32Array(4);
    this.pilot=new Float32Array(4);
    this.plume=new Float32Array(4);
    this.weather=new Float32Array(4);
  }
  read(out,offset,x,z,t,v,h){
    const a=this.data,i=offset+4*(z*256+x),j=i+layer;
    for(let c=0;c<4;c++){
      const p=i+c,q=j+c;
      const low=mix(mix(a[p],a[p+4],t),mix(a[p+1024],a[p+1028],t),v);
      const high=mix(mix(a[q],a[q+4],t),mix(a[q+1024],a[q+1028],t),v);
      out[c]=mix(low,high,h);
    }
  }
  sample(out,x,z,height,weather=0){
    const edge=Math.min(x,z,3072-x,3072-z);
    if(edge<=0||height<=5||height>=520){out.fill(0);return 0;}
    const u=Math.min(254.9999,Math.max(0,x/12-.5)),v=Math.min(254.9999,Math.max(0,z/12-.5));
    const a=height>100?layer:0;
    const h=ease(clamp(a?(height-100)/200:(height-25)/75));
    const ix=u|0,iz=v|0,storm=clamp(weather);
    this.read(this.fair,a,ix,iz,u-ix,v-iz,h);
    if(storm>0)this.read(this.wet,a+3*layer,ix,iz,u-ix,v-iz,h);
    for(let c=0;c<4;c++){
      const n=mix(this.fair[c],this.wet[c],storm)/255;
      out[c]=c===3?n:(n-.5)*(c===2?20:48);
    }
    if(this.front){
      const wind=this.front.sample(this.gust,x,z,height,storm);
      const weight=.56+.26*wind[3];
      out[0]=mix(out[0],wind[0],weight);
      out[1]=mix(out[1],wind[1],weight);
      out[2]=mix(out[2],wind[2],weight);
      out[3]=Math.max(out[3]*.61,wind[3]);
    }
    return ease(clamp(edge/150))*ease(clamp((height-5)/20))*ease(clamp((520-height)/220));
  }
  // Preserve active local gusts at low altitude. In cruise, crosswind, lift
  // and sink from the valley replace the surface sample under the flyer.
  flight(p,around,world,origin){
    const a=this.pilot;
    if(this.front)this.front.setTime(world.time);
    const k=this.sample(a,p.x+origin[0]-9216,p.z+origin[1]-9216,p.altitude,squallWeight(world));
    around.thermal=0;
    if(k<=0)return;
    const phase=.034*(p.x+origin[0])+.017*(p.z+origin[1])+world.time*1.8;
    const flutter=Math.sin(phase)*.63+Math.sin(phase*1.76)*.37;
    const gust=1+(this.front ? .11 : .32)*flutter*a[3];
    around.windX=mix(around.windX,a[0]*gust,k);
    around.windZ=mix(around.windZ,a[1]*gust,k);
    // A relaxed grip still holds altitude. Momentum in forward flight
    // makes rising and sinking air more apparent than at a hover.
    around.thermal=k*Math.max(-2.8,Math.min(3.6,a[2]+a[3]*flutter*.85));
  }
  windAt(out,x,z,height,base,storm,origin){
    const k=this.sample(out,x+origin[0]-9216,z+origin[1]-9216,height,storm);
    out[0]=mix(base[0],out[0],k);
    out[1]=mix(base[1],out[1],k);
    out[2]*=k;out[3]*=k;
  }
}
