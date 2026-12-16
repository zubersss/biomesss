// One conservative rectangle per kind of power in local metres. Compute
// it from the same compacted lists the shaders see, after any map shift.
// Cover the longest tail of the force, including the downburst's rim,
// long-range draw of gathered debris, the widening updraft and a small hole's vertical lift.
function cover(target,j,x,z,r){
  r+=.02;
  target[j]=Math.min(target[j],x-r);
  target[j+1]=Math.min(target[j+1],z-r);
  target[j+2]=Math.max(target[j+2],x+r);
  target[j+3]=Math.max(target[j+3],z+r);
}
export function powerReach(out,base,brushes,whirls,streams,hole){
  for(let i=base;i<base+12;i+=4){
    out[i]=out[i+1]=1e9;out[i+2]=out[i+3]=-1e9;
  }
  for(let i=0;i<96;i+=12){
    if(brushes[i+3]===4){
      const r=Math.max(1,brushes[i+2]);
      cover(out,base,brushes[i],brushes[i+1],r*2.6*(brushes[i+7]>=1.5&&brushes[i+7]<=2.5?2:1));
    }
  }
  if(hole?.[3]>0)cover(out,base,hole[0],hole[1],Math.max(11.5,hole[2]));
  for(let i=0;i<16;i+=4){
    if(whirls?.[i+3]>0)cover(out,base+4,whirls[i],whirls[i+1],Math.max(.5,whirls[i+2]*1.15));
    const j=i*2;
    if(streams[j+3]>0)cover(out,base+8,streams[j],streams[j+1],Math.max(.5,streams[j+2]));
  }
}
