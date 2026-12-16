// Local mobile material bake. Run with node tools/woodlights.mjs.
// One layer at a time, with the WebP codec from the model toolchain.
// Light reaches bark along the surface horizon. On leaves, measure
// openness around the branch at three scales, confined to its own view.
import sharp from 'sharp';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readAtlas} from '../src/gpu/forest-light.js';

sharp.concurrency(1);
sharp.cache(false);
const folder=new URL('../site/assets/aaa/',import.meta.url);
const files={};
function record(name,data){
  files[name]=createHash('sha256').update(data).digest('hex');
  console.log(name,data.length,files[name].slice(0,12));
}
const n=512;
const pack=async (name,dest,type)=>{
  const input=readFileSync(new URL(name,folder));
  const count=input.readUInt32LE(16),size=input.readUInt32LE(12);
  const layers=readAtlas(input,input.readUInt32LE(0),input.readUInt32LE(4),count,size);
  if(!layers)throw Error('Invalid atlas '+name);
  const head=Buffer.from(input.subarray(0,64+12*count));
  head.writeUInt32LE(n,12);
  const body=[head];
  for(let layer=0;layer<count;layer++){
    const channels=await Promise.all(layers[layer].map(a=>sharp(a).removeAlpha().resize(n,n).raw().toBuffer()));
    const stage=bake(channels,type,type==='tree' && count===15 && layer===4);
    for(let k=0;k<3;k++){
      const raw=stage[k];
      const stream=await sharp(raw,{raw:{width:n,height:n,channels:3}})
        .webp({quality:k===2?96:92,smartSubsample:true,effort:4}).toBuffer();
      head.writeUInt32LE(stream.length,64+12*layer+4*k);
      body.push(stream);
    }
  }
  const result=Buffer.concat(body);
  writeFileSync(new URL(dest,folder),result);
  record(dest,result);
};
const byte=n=>Math.min(255,Math.max(0,Math.round(n)));
const rays=[1,0,1,1,0,1,-1,1,-1,0,-1,-1,0,-1,1,-1];
function bake(channels,type,kapok){
  const [base,norm,extra]=channels;
  const [color,nrm,aux]=channels.map(ch=>Buffer.from(ch));
  const bark=type==='bark',far=type==='tree',cell=far?64:n;
  const sizes=far?[1,3,6]:[1,4,13];
  const cyclic=bark?n-1:0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=3*(x+n*y);
    if(!bark&&!kapok&&extra[i]<22)continue;
    const h=extra[i];
    let occ=0,sum=0,total=0;
    for(let k=0;k<16;k+=2){
      let slope=0;
      for(let l=0;l<3;l++){
        const r=sizes[l];
        let u=x+r*rays[k],v=y+r*rays[k+1];
        if(cyclic){u&=cyclic;v&=cyclic;}
        else if(((u^x)|(v^y))&~(cell-1))continue;
        const p=3*(u+n*v);
        const mask=bark?1:extra[p]/255;
        const weight=mask/(l+1);
        total+=weight;
        sum+=weight*(base[p]*.24+base[p+1]*.66+base[p+2]*.1);
        if(bark)slope=Math.max(slope,(extra[p]-h)/(21*r));
        else occ+=mask/24;
      }
      if(bark)occ+=slope/Math.sqrt(1+slope*slope)/8;
    }
    const luma=base[i]*.24+base[i+1]*.66+base[i+2]*.1;
    const detail=Math.max(-25,Math.min(25,luma-sum/Math.max(total,1)));
    if(bark){
      const slopeX=(extra[3*((x-1&511)+y*n)]-extra[3*((x+1&511)+y*n)])/2;
      const slopeY=(extra[3*(x+(y-1&511)*n)]-extra[3*(x+(y+1&511)*n)])/2;
      nrm[i]=byte(128+(norm[i]-128)*1.10+.72*slopeX);
      nrm[i+1]=byte(128+(norm[i+1]-128)*1.10+.72*slopeY);
      nrm[i+2]=byte(norm[i+2]*(1-.72*occ));
      for(let j=0;j<3;j++)color[i+j]=byte(base[i+j]*(1.06-.25*occ)+detail*.48);
    }else{
      const shade=(far?extra[i+1]:norm[i+2])/255;
      const open=1-occ;
      const value=Math.min(1,.78*shade+.36*open);
      const gain=.83+.29*value+.13*open;
      const green=Math.min(1,Math.max(0,(base[i+1]-base[i])/32));
      // Keep the inner canopy cooler. The outward tips catch warm
      // skylight. Wood, snow and brown dry stems stay neutral.
      color[i]=byte(base[i]*gain+detail*.68+green*(12*open+3));
      color[i+1]=byte(base[i+1]*gain+detail*.6-green*3);
      color[i+2]=byte(base[i+2]*gain+detail*.55+green*(10*occ+3));
      if(kapok){
        // Pale buttresses and the colour padding below them used to
        // turn into white patches from above. Keep the bark separate
        // from foliage before the phone filters the tiny tree views.
        const stem=Math.max(0,Math.min(1,(base[i]-84)/48))*(1-green);
        color[i]=byte(color[i]*(1-.48*stem));
        color[i+1]=byte(color[i+1]*(1-.55*stem));
        color[i+2]=byte(color[i+2]*(1-.61*stem));
      }
      const ao=byte(255*(.52*shade+.48*value));
      if(far)aux[i+1]=ao;
      else{
        nrm[i+2]=ao;
        aux[i+1]=byte(.82*extra[i+1]+62*open);
      }
      aux[i]=byte(extra[i]*(1+(far?.105:.065)*open));
    }
  }
  return [color,nrm,aux];
}
for(const place of ['prairie','desert','snow','jungle']){
  const name='atmosphere_'+place+'.bin';
  record(name,readFileSync(new URL(name,folder)));
}
await pack('forest_light.bin','forest_light_v2.bin','tree');
await pack('fronds.bin','fronds_v2.bin','tree');
await pack('forest_bark_v1.bin','forest_bark_mobile.bin','bark');
await pack('forest_foliage_v3.bin','forest_foliage_mobile.bin','leaf');
writeFileSync(new URL('./woodlights.json',import.meta.url),JSON.stringify(files,null,2)+'\n');
