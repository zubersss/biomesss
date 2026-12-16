import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {Front, FRONT_BYTES, SURFACE_OFFSET, CYCLE} from '../../src/core/front.js';
import {ValleyWind} from '../../src/core/valley.js';
import {readRadiance} from '../../src/gpu/radiance.js';

const diff=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
const f=new Uint8Array(FRONT_BYTES);
const h=[5,20,50,100,200,300];
for(let w=0;w<2;w++)for(let t=0;t<16;t++)for(let y=0;y<6;y++){
  const off=(((w*16+t)*6+y)*64**2)*4;
  for(let j=0;j<64;j++)for(let i=0;i<64;i++)f.set([128+t*2+i,128+16*w-j,128+y*10,80*w],off+(j*64+i)*4);
}
const fixture=new Front(f),v=new Float32Array(4);
fixture.prepare(.75,.25);
fixture.sample(v,11*48,8*48,75,.25);
assert.ok(diff(v,[11.5/6,-3.5/6,25/12,20/255])<1e-5);
assert.deepEqual([...fixture.surface.subarray(0,4)],[129,132,128,20]);
assert.ok(!fixture.prepare(.8,.25));
assert.ok(fixture.prepare(.81,.9));
assert.throws(()=>new Front(new Uint8Array(32)));
assert.throws(()=>fixture.extend(new Uint8Array(5)));
assert.ok(fixture.sample(v,3072,3072,300,1).every(Number.isFinite));
if(!process.argv.includes('--fixture')){
  const js=JSON.parse(readFileSync('tools/colab/results/front.json'));
  assert.equal(js.steps,16);
  assert.deepEqual(js.heights,h);
  for(const name of ['snow','prairie','desert','jungle']){
    const fname='front_'+name+'.bin';
    const get=p=>gunzipSync(readFileSync('site/assets/aaa/'+p+'.gz'));
    const src=get(fname);
    assert.equal(createHash('sha256').update(src).digest('hex'),js.sha256[fname]);
    assert.equal(src.length,FRONT_BYTES);
    const air=new Front(src),old=readRadiance(get('radiance_'+name+'.bin'),name);
    const wind=new ValleyWind(old.aloft,air);
    const data=air.extend(old.windRaw);
    assert.equal(data.byteLength,SURFACE_OFFSET+64*64*4);
    const a=new Float32Array(4),b=new Float32Array(4);
    let changing=0;
    for(let k=0;k<2;k++)for(const y of js.heights)for(let t=0;t<16;t++){
      const time=t*CYCLE/16;
      const u=5+(t*11)%54, v=5+(t*17)%54;
      const pos=(((k*16+t)*6+js.heights.indexOf(y))*64*64+v*64+u)*4;
      const x=(u+.5)*48,z=(v+.5)*48;
      air.setTime(time);air.sample(a,x,z,y,k);
      assert.ok(diff(a,[(src[pos]-128)/6,(src[pos+1]-128)/6,(src[pos+2]-128)/12,src[pos+3]/255])<.00001);
      air.setTime(time+CYCLE);
      air.sample(b,x,z,y,k);assert.ok(diff(a,b)<.00001);
      air.setTime(time-.0001);air.sample(b,x,z,y,k);assert.ok(diff(a,b)<.005);
      air.setTime(time+.38);air.sample(b,x,z,y,k);
      changing+=diff(a,b);
      const blend=wind.sample(a,x,z,y,.55);
      assert.ok(blend>=0&&blend<=1&&a.every(Number.isFinite));
      air.prepare(time,k);
      if(y===5)assert.deepEqual([...air.surface.slice((v*64+u)*4,(v*64+u)*4+4)],Array.from(src.subarray(pos,pos+4)));
    }
    assert.ok(changing>0);
    const t0=performance.now();for(let i=0;i<600;i++)air.prepare(i*.25,.45);
    const avg=(performance.now()-t0)/600;
    assert.ok(!air.prepare(599*.25+.02,.45));
    assert.ok(wind.sample(a,-1,2,150,.1)===0 && a.every(v=>v===0));
    const around={windX:0,windZ:0},player={x:800,z:1700,altitude:220},world={time:13.3,rain:.001};
    wind.flight(player,around,world,[9216,9216]);
    const prev={...around};player.z-=384;
    wind.flight(player,around,world,[9216,9600]);
    assert.deepEqual(around,prev);
    console.log(name,'change',changing.toFixed(2),'surface ms per refresh',avg.toFixed(3));
  }
}
