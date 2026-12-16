// Time-dependent flow on a 3 km patch. The pilot, rain and wake
// sample the same travelling gusts as the wind solver on the ground.
const plane=64*64*4,step=plane*6,bank=step*16;
const heights=[5,20,50,100,200,300];
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
export const FRONT_BYTES=2*bank;
export const SURFACE_OFFSET=3*512*512*4;
export const CYCLE=24;

export class Front {
  constructor(bytes){
    if(bytes.length!==FRONT_BYTES)throw Error('Incorrect front data length');
    this.bytes=bytes;
    this.a=new Float32Array(4);this.b=new Float32Array(4);
    this.surface=new Uint8Array(plane);
    this.last=-Infinity;this.setTime(0);
  }
  // Linear phase interpolation keeps the wind travelling across the
  // last-to-first boundary without pausing at those two keyframes.
  setTime(time){
    const tick=time*(16/CYCLE),index=Math.floor(tick);
    this.lo=(index&15)*step;this.hi=((index+1)&15)*step;
    this.frac=tick-index;
  }
  frame(out,base,p,u,v,h){
    const src=this.bytes;
    for(let c=0;c<4;c++){
      const i=base+p+c,j=i+plane;
      const low=mix(mix(src[i],src[i+4],u),mix(src[i+256],src[i+260],u),v);
      const high=mix(mix(src[j],src[j+4],u),mix(src[j+256],src[j+260],u),v);
      out[c]=mix(low,high,h);
    }
  }
  sample(out,x,z,y,storm){
    const u=Math.max(0,Math.min(63,x/48-.5));
    const v=Math.max(0,Math.min(63,z/48-.5));
    const i=Math.min(62,u|0),j=Math.min(62,v|0);
    let layer=0;
    while(layer<4&&y>heights[layer+1])layer++;
    const h=clamp((y-heights[layer])/(heights[layer+1]-heights[layer]));
    const pos=4*(j*64+i)+layer*plane;
    for(let k=storm>=1?1:0;k<=1;k++){
      const offset=pos+k*bank;
      this.frame(this.a,this.lo,offset,u-i,v-j,h);
      this.frame(this.b,this.hi,offset,u-i,v-j,h);
      for(let c=0;c<4;c++){
        const raw=mix(this.a[c],this.b[c],this.frac);
        const value=c===3?raw/255:(raw-128)/(c===2?12:6);
        out[c]=k&&storm<1?mix(out[c],value,storm):value;
      }
      if(storm<=0)break;
    }
    return out;
  }
  // The ground solver has a 2.5 s relaxation time. Feed it a 16 KiB
  // field at 5 Hz, with a quicker response to sudden weather changes.
  prepare(time,weather){
    this.setTime(time);
    if(Math.abs(time-this.last)<.2 && Math.abs(weather-this.wet)<.04)return false;
    this.last=time;this.wet=weather;
    const a=this.bytes,f=this.frac,field=this.surface,w=clamp(weather);
    const start=w>=1?bank:0,lo=start+this.lo,hi=start+this.hi;
    if(w===1||w===0){
      for(let i=0;i<plane;i++)field[i]=mix(a[lo+i],a[hi+i],f)+.5;
    }else{
      for(let i=0;i<plane;i++){
        const calm=mix(a[lo+i],a[hi+i],f);
        const squall=mix(a[bank+lo+i],a[bank+hi+i],f);
        field[i]=mix(calm,squall,w)+.5;
      }
    }
    return true;
  }
  extend(src){
    if(src.byteLength!==SURFACE_OFFSET)throw Error('Unexpected wind grid');
    const ptr=new Uint8Array(SURFACE_OFFSET+plane);
    ptr.set(src);this.prepare(0,0);ptr.set(this.surface,SURFACE_OFFSET);
    return new Uint32Array(ptr.buffer);
  }
}
