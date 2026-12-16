// Validate every WebP span before handing any of them to the decoder.
export function readAtlas(buf,magic,version,n,size=512){
  let off=64+n*12;
  if(!buf||buf.length<off)return null;
  const v=new DataView(buf.buffer,buf.byteOffset,buf.length);
  if(v.getUint32(0,true)!==magic||v.getUint32(4,true)!==version||
      v.getUint32(12,true)!==size||v.getUint32(16,true)!==n||
      (n===15&&v.getUint32(20,true)!==8))return null;
  const layers=[];
  for(let t=0;t<n;t++){
    const row=[];
    for(let i=0;i<3;i++){
      const n=v.getUint32(64+12*t+i*4,true);
      if(n<16||off+n>buf.length||v.getUint32(off,true)!==0x46464952||
         v.getUint32(off+8,true)!==0x50424557)return null;
      row.push(buf.subarray(off,off+n));off+=n;
    }
    layers.push(row);
  }
  return off===buf.length?layers:null;
}
export const frondLayers=buf=>readAtlas(buf,0x4e464d42,1,2);

// Merge the visible rectangle for every mip actually sent to the phone.
// A trilinear sample can only reach the cut (0.36) if one of its eight
// texels reaches it. Include the row outside each cell for filtering,
// allow a half texel for the linear footprint, and pad the clamped edge.
// Each word holds u0,v0,u1,v1 in 1/128ths in bottom-up quad coordinates.
export function includeTreeMip(boxes,layer,rgba,side){
  const n=side/8, half=64/n;
  for(let cell=0;cell<64;cell++){
    const x0=(cell&7)*n, y0=(cell>>3)*n;
    const left=Math.max(x0-1,0), right=Math.min(x0+n,side-1);
    let xMin=n+1, xMax=-2, yMin=n+1, yMax=-2;
    for(let y=Math.max(0,y0-1);y<=Math.min(side-1,y0+n);y++){
      const row=y*side*4+3;
      let a=left,b=right;
      while(a<=b && rgba[row+a*4]<90)a++;
      if(a>b)continue;
      while(b>a && rgba[row+b*4]<90)b--;
      xMin=Math.min(xMin,a-x0);xMax=Math.max(xMax,b-x0);
      yMin=Math.min(yMin,y-y0);yMax=y-y0;
    }
    if(xMax<xMin)continue;
    const index=layer*64+cell, old=boxes[index];
    const u0=Math.min(old ? old&255 : 128,(2*xMin-1)*half);
    const v0=Math.min(old ? (old>>>8)&255 : 128,128-(2*yMax+3)*half);
    const u1=Math.max((old>>>16)&255,(2*xMax+3)*half);
    const v1=Math.max(old>>>24,128-(2*yMin-1)*half);
    boxes[index]=(u0<=2?0:u0)|((v0<=2?0:v0)<<8)|((u1>=126?128:u1)<<16)|((v1>=126?128:v1)<<24);
  }
}
// Fifteen inputs but only twelve resident layers. Preserve the previous
// species order so the same instances, damage states and LODs survive.
export function forestLayers(buf,snow=false){
  const layers=readAtlas(buf,0x4d494d42,2,15);
  if(!layers)return null;
  if(snow){layers[1]=layers[12];layers[5]=layers[13];layers[6]=layers[14];}
  return layers.slice(0,12);
}
