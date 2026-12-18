// Run from anywhere with Node 22+ using node tools/audio/bake.mjs.
// Add --check to reproduce and verify the shipped PCM without writing it.
// CPU adaptation of Stage 4 in tools/colab/bake_all_aaa.ipynb. No downloads.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { buildView } from '../../src/world/build.js';
import * as desert from '../../src/world/places/desert.js';
import * as prairie from '../../src/world/places/prairie.js';
import * as snow from '../../src/world/places/snow.js';
import * as jungle from '../../src/world/places/jungle.js';

const output = new URL('../../site/assets/aaa/audiopack_v1.bin.gz',import.meta.url);
const sr = 22050, irFrames = Math.round(sr * 0.4), frames = 4 * sr, rays = 12288;
const tau = 2*Math.PI, rms = a => Math.sqrt(a.reduce((sum,x)=>sum+x*x,0)/a.length);
let seed = 0xBAA501;
function random() {
  seed ^= seed<<13; seed ^= seed>>>17; seed ^= seed<<5;
  return (seed>>>0)/4294967296;
}
const noise = () => random()*2 - 1;
const bed = () => Float64Array.from({length:frames},noise);

// Filtering a periodic buffer twice leaves the filter in its steady state
// across the wrap. No explicit fades or silences in either ambience loop.
function low(a, hz) {
  const b = new Float64Array(a.length), k = 1-Math.exp(-tau*hz/sr);
  let v = 0;
  for (let pass=0;pass<2;pass++) for (let i=0;i<a.length;i++) {
    v += (a[i]-v)*k; b[i]=v;
  }
  return b;
}
function band(a, lo, hi) {
  const filtered = low(a,hi), base = low(filtered,lo);
  return filtered.map((x,i)=>x-base[i]);
}
function normal(a, peak) {
  const m = a.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
  assert.ok(Number.isFinite(m) && m>0);
  return a.map(x=>x*peak/m);
}

// Early reflections from a seed-7 patch of the real terrain at each start.
// These are approximate single-return paths. The diffuse tail approximates
// further bounces and high frequency absorption without a long mobile IR.
function response(place, absorption, decay, cutoff) {
  const {home,start,startYaw,id}=place.meta;
  const n=64, cell=3, size=n*cell;
  const x0=home[0]+Math.floor(start[0]/cell)*cell-size/2;
  const z0=home[1]+Math.floor(start[1]/cell)*cell-size/2;
  const {ground,layers,soil,ice}=buildView(place,{x0,z0,n,cell,size},7,64);
  const surface = ground.map((h,i)=>h+layers[4*i]+layers[4*i+1]+layers[4*i+3]+(ice?.[i] || 0));
  const out = new Float64Array(irFrames*2);
  const x = (home[0]+start[0]-x0)/cell-0.5, z=(home[1]+start[1]-z0)/cell-0.5;
  function height(u,v) {
    const k=(v|0)*n+(u|0), dx=u%1, dz=v%1;
    return (surface[k]*(1-dx)+surface[k+1]*dx)*(1-dz)
         + (surface[k+n]*(1-dx)+surface[k+n+1]*dx)*dz;
  }
  const h = height(x,z)+1.7;
  let hits=0;
  for (let i=0;i<rays;i++) {
    const yaw=tau*(i+random())/rays, pitch=random()*0.61-0.34;
    const dx=Math.sin(yaw)*Math.cos(pitch)/cell, dz=-Math.cos(yaw)*Math.cos(pitch)/cell;
    const dy=Math.sin(pitch), pan=0.85*Math.sin(yaw-startYaw);
    // Stop at the last audible return. Never pile distant samples on the
    // final tap. Jitter the step to avoid a comb of equal-distance echoes.
    for (let d=2+random()*1.5;d<68;d+=1.5) {
      const u=x+dx*d, v=z+dz*d, k=(Math.round(v)*n+Math.round(u))*4;
      const clearance=h+d*dy-height(u,v), canopy=soil[k+3];
      if (clearance>0 && (clearance>9 || random()>canopy*0.06)) continue;
      const arrival=2*d/343+random()*0.0015;
      const rock=soil[k+1], gain=(1-absorption+0.14*rock)*(clearance>0?0.37:1);
      const reflection=(random()<0.5?-1:1)*gain*Math.exp(-d*0.024)/(1+d*0.056);
      for(let ear=0;ear<2;ear++){
        const side=ear===0?-pan:pan;
        const tap=Math.round(sr*(arrival-side*0.00028));
        out[2*tap+ear]+=reflection*Math.sqrt(0.5+0.5*side);
      }
      hits++;
      break;
    }
  }
  assert.ok(hits>0,id+' has no terrain returns');
  for(let ear=0;ear<2;ear++) {
    let tail=0, filtered=0;
    const k=1-Math.exp(-tau*cutoff/sr);
    for(let i=0;i<irFrames;i++){
      const t=i/sr, j=2*i+ear;
      tail+=0.34*(noise()-tail);
      const env=Math.min(1,Math.max(0,(t-0.01)/0.02))*Math.exp(-6.91*t/decay);
      filtered+=k*(out[j]+tail*env*0.16-filtered);
      out[j]=filtered*Math.min(1,(irFrames-1-i)/(0.03*sr));
    }
  }
  console.log(id, hits, 'terrain and canopy returns from',rays,'rays');
  return normal(out,0.77);
}
function thunder() {
  // Irregular sections of a lightning channel reach the listener at
  // different delays. Later arrivals spread and lose their sharp edges.
  const body=new Float64Array(frames), crack=new Float64Array(frames);
  for(let j=0;j<36;j++) {
    const p=j/36, t0=Math.floor(sr*(0.01+2.35*p**1.6));
    const k=(1-0.58*p)*(0.4+0.6*random()), width=0.05+p*0.26;
    for(let i=t0;i<frames;i++){
      const t=(i-t0)/sr;
      body[i]+=noise()*k*Math.exp(-t/width);
      crack[i]+=noise()*k*Math.exp(-t/(width*0.38)-7*p);
    }
  }
  const roll=band(body,29,177), snap=band(crack,230,3200);
  return normal(roll.map((x,i)=>(x+0.13*snap[i])*Math.min(1,i/150,(frames-1-i)/(sr*0.61))),0.89);
}
function wind() {
  const a=bed(), pressure=band(a,34,220), shear=band(a,220,1750);
  const gust=normal(low(bed(),1.2),0.21);
  return normal(pressure.map((x,i)=>(x+0.31*shear[i])*(1+gust[i])),0.72);
}
function stream() {
  // Minnaert approximation from Stage 4, radii in mm. Every burst wraps
  // through the seam and decays into the turbulence underneath.
  const bubbles=new Float64Array(frames);
  for(let j=0;j<6000;j++) {
    const start=Math.floor(random()*frames), r=0.6*(5/0.6)**random();
    const f0=3260/r, amp=(r/5)**1.15;
    for(let i=0;i<800;i++){
      const t=i/sr;
      const env=Math.exp(-t*f0*0.115)*(1-Math.exp(-t*5400))*(1-i/800);
      bubbles[(start+i)%frames]+=amp*env*Math.sin(tau*f0*t*(1+1.7*t));
    }
  }
  const rush=normal(band(bed(),170,2450),0.48);
  return normal(normal(bubbles,0.52).map((x,i)=>x+rush[i]),0.83);
}

const signals = [
  response(desert,0.15,0.54,5000), response(prairie,0.37,0.32,3500),
  response(snow,0.46,0.48,2300), response(jungle,0.51,0.29,3100),
  thunder(), wind(), stream(),
];
const raw = Buffer.alloc(64+irFrames*4*4+frames*2*3);
raw.write('BMAU');
[1,1,sr,irFrames,4,frames,3].forEach((v,i)=>raw.writeUInt32LE(v,4+i*4));
let pos=64;
for (const [k,a] of signals.entries()) {
  const avg=rms(a);
  assert.ok(avg>0.001 && avg<0.4,'signal level');
  if(k<4) {
    assert.ok(a[0]===0 && a[1]===0 && a.at(-1)===0 && a.at(-2)===0);
    assert.ok(a.some((v,i)=>!(i%2) && Math.abs(v-a[i+1])>0.05),'stereo spread');
  } else if(k>4) {
    const delta=rms(a.map((v,i)=>v-a[(i+1)%a.length]));
    assert.ok(Math.abs(a[0]-a.at(-1))<4*delta,'loop seam');
  }
  for (const x of a) raw.writeInt16LE(Math.round(x*32767),pos),pos+=2;
}
assert.equal(pos,raw.length);
const check=process.argv.includes('--check');
const packed = check ? readFileSync(output) : gzipSync(raw,{level:9});
assert.ok(packed.length<1_000_000);
assert.ok(gunzipSync(packed).equals(raw),'BMAU payload mismatch');
if(!check) writeFileSync(output,packed);
console.log(check?'Verified':'Wrote',packed.length,'gzip bytes,',raw.length,'unpacked');
console.log('SHA-256',createHash('sha256').update(packed).digest('hex'));
