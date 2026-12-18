// Run with a WebGPU device in the browser. Exercises both game HDR formats.
import { layout,L } from '../../src/gpu/util.js';
import { BossDraw } from '../../src/gpu/boss.js';
import { ArcanaDraw } from '../../src/gpu/arcana.js';
import { BOSSES } from '../../src/game/encounters.js';
export default async function test(device){
  const lFrame=layout(device,'frame',[L.ubo(0,'vf'),L.tex(1,'vf','float','2d-array'),L.samp(2,'vf')]);
  const out={};
  const depth={format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'};
  const formats=['rgba16float'];
  if(device.features.has('rg11b10ufloat-renderable'))formats.push('rg11b10ufloat');
  for(const format of formats){
    const bossDraw=new BossDraw({device,lFrame}),magic=new ArcanaDraw({device,lFrame});
    try{
      await bossDraw.load(format,depth);
      await magic.load(format,depth);
      const cam={x:0,y:2,z:22,dx:0,dy:0,dz:-1};
      for(const bosses of Object.values(BOSSES))for(const def of bosses){
        const boss={...def,action:'windup',attack:'meteor',hp:def.maxHp,phase:2,hurt:0,progress:.57,speed:0,x:0,y:0,z:0,yaw:0};
        bossDraw.prepare({boss,active:true},cam,1/30);
        if(!bossDraw.ubo.data.every(Number.isFinite))throw Error('pose '+def.name);
        out[def.id]=bossDraw.count/3;
      }
      await device.queue.onSubmittedWorkDone();
    }finally{bossDraw.destroy();magic.destroy();}
  }
  return {formats,triangles:out};
}
