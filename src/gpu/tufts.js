// At phone scale many individual blades, chips or grains project into
// a single pixel. Pre-integrate small groups once, then let each group's
// world-space particle supply its trajectory, light, colour and lifetime.
import {surge} from '../core/mobile.js';
export const FLECKS = 192, SAND_FLECKS = FLECKS*10;
const SIDE=128, LAYERS=surge?8:6;

export function tuftPixels() {
  let state=773;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const data=new Uint8Array(SIDE*SIDE*LAYERS*4);
  for(let layer=0;layer<LAYERS;layer++){
    const grass=layer<2, petal=layer>=2 && layer<4;
    // A few long, readable fragments among much finer material. Bias
    // the stems to a common axis, with ragged edges and open pockets.
    const sand=layer>=6;
    for(let i=0;i<(sand?SAND_FLECKS:FLECKS);i++){
      const a=random()*Math.PI*2, d=Math.sqrt(random())*(sand?57:47);
      const y=64+Math.sin(a)*d;
      const x=64+Math.cos(a)*d*(grass?.73:sand?.74:.97)+(sand?8*Math.sin(y*.067+layer):0);
      const turn=grass?(random()-.5)*1.62+.009*(x-64):random()*Math.PI;
      const c=Math.cos(turn),s=Math.sin(turn);
      const length=(grass?15:petal?8:sand?1.86:4)*(.38+.66*random())*(i%11===0?1.45:1);
      const width=length*(grass?.116:petal?.45:.85);
      const tone=92+random()*163, warm=random();
      const r=Math.ceil(length+1);
      for(let v=Math.max(0,Math.floor(y)-r);v<=Math.min(SIDE-1,y+r);v++){
        for(let u=Math.max(0,Math.floor(x)-r);u<=Math.min(SIDE-1,x+r);u++){
          const t=((v-y)*c+(u-x)*s)/length;
          const b=((u-x)*c-(v-y)*s)/width-(grass?t*t*.74:0);
          if(t*t+b*b>=1)continue;
          const k=((layer*SIDE+v)*SIDE+u)*4;
          const bright=tone*(b<0?.78:1);
          data[k]=bright*(.78+.22*warm);
          data[k+1]=bright*(1-.11*warm);
          data[k+2]=bright*(1-.26*warm);
          data[k+3]=255;
        }
      }
    }
  }
  return data;
}

export function tuftView(device) {
  const texture=device.createTexture({label:'Chaff, petals and grit',size:[SIDE,SIDE,LAYERS],
    format:'rgba8unorm',mipLevelCount:8,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  // Premultiplied area averages. Downsample in place, including the
  // transparent texels, so the integrated coverage survives in flight.
  const data=tuftPixels();
  for(let w=SIDE,m=0;w;w>>=1,m++){
    device.queue.writeTexture({texture,mipLevel:m},data.subarray(0,4*w*w*LAYERS),
      {bytesPerRow:4*w,rowsPerImage:w},[w,w,LAYERS]);
    let k=0;
    for(let y=0;y<w*LAYERS && w>1;y+=2){
      for(let x=0;x<w;x+=2){
        for(let j=4*(y*w+x),end=j+4;j<end;j++){
          data[k++]=(data[j]+data[j+4]+data[j+w*4]+data[j+w*4+4]+2)>>2;
        }
      }
    }
  }
  const view=texture.createView({dimension:'2d-array'});
  if(view)view.texture=texture;
  return view;
}
