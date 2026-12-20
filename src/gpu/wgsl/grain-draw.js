import {swarm} from '../../core/mobile.js';

// One GPU-written drawIndirect command followed by a compact list of
// visible source indices. Share the existing lighting and particle pass.
// Each source already has a trajectory, lifetime, field and terrain tests.
export const GRAIN_BATCH=9, GRAIN_LIMIT=2048;
// The optional second indirect draw follows the fine-grain source list.
// Four command words, a screen coverage counter, then one id per live card.
export const CARD_COMMAND=5+GRAIN_LIMIT;
export function grainBuffer(device,capacity=0) {
  const usage=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC|GPUBufferUsage.INDIRECT;
  const b=device.createBuffer({label:'Particle draws',size:4*(CARD_COMMAND+(capacity?5+capacity+(swarm?1:0):0)),usage});
  // Four vertices per instance. Starting at vertex four lets the shared
  // vertex entry point recognize the additional instances.
  device.queue.writeBuffer(b,0,new Uint32Array([4,0,4,0]));
  if(capacity)device.queue.writeBuffer(b,4*CARD_COMMAND,new Uint32Array([4,0,0,0]));
  return b;
}
export const grainList=/* wgsl */`
@group(1) @binding(2) var<storage,read_write> extraGrains:array<atomic<u32>>;
`;
// The particle look pass has already determined which cards are visible.
// A bit per lane gives a stable order within each group and one reservation
// per occupied group. Empty lanes still reach both workgroup barriers.
export const cardList=/* wgsl */`
@group(1) @binding(3) var<storage,read> particleCounts:array<u32>;
var<workgroup> visibleMask:array<atomic<u32>,2>;
var<workgroup> cardPixels:atomic<u32>;
${swarm?'var<workgroup> tufts:atomic<u32>;':''}
var<workgroup> listStart:u32;
`;
export const markCard=/* wgsl */`
  atomicOr(&visibleMask[(ii>>5u)&1u],1u<<(ii&31u));
  ${swarm?'if(shape==9.){atomicAdd(&tufts,1u);}':''}
  let area=4.*size.x*size.y/max(1e-10,px*px);
  atomicAdd(&cardPixels,u32(round(area*F.viewport.z*F.viewport.w*1048576.)));
`;
export const compactCards=/* wgsl */`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u, @builtin(local_invocation_index) lane:u32){
  prepareCard(gid.x);
  workgroupBarrier();
  let lo=atomicLoad(&visibleMask[0]);
  let hi=atomicLoad(&visibleMask[1]);
  if(lane==0u && (lo|hi)!=0u){
    listStart=atomicAdd(&extraGrains[${CARD_COMMAND+1}u],countOneBits(lo)+countOneBits(hi));
    atomicAdd(&extraGrains[${CARD_COMMAND+4}u],atomicLoad(&cardPixels));
    ${swarm?'if(atomicLoad(&tufts)>0u){atomicAdd(&extraGrains[arrayLength(&extraGrains)-1u],atomicLoad(&tufts));}':''}
  }
  workgroupBarrier();
  let mask=select(lo,hi,lane>=32u);
  let bit=1u<<(lane&31u);
  if((mask&bit)!=0u){
    let index=countOneBits(mask&(bit-1u))+select(0u,countOneBits(lo),lane>=32u);
    atomicStore(&extraGrains[${CARD_COMMAND+5}u+listStart+index],gid.x);
  }
}
`;

// Weight the card sizes by the number of particles in this frame's
// field. Leave a few large, legible petals in front of the finer ones.
export const limitOverlap=/* wgsl */`
  if(carried || (debris && (fieldCount>0u || particleCounts[u32(kind)]>1200u))){
    let share=select(.77,3.1,fract(f32(ii)*.7548777)<.10);
    let budget=share*(1.-.45*F.misc.z)*F.viewport.x*F.viewport.y/max(8300.,visibleTarget);
    let limit=budget*px*px;
    let area=4.*size.x*size.y;
    if(area>limit){
      let amount=select(max(fieldWeight, smoothstep(1200.,2200.,f32(particleCounts[u32(kind)]))),1.,carried);
      size*=mix(1.,sqrt(limit/area),amount);
    }
  }
`;
// Camera-stable thinning. All the hidden grains still orbit, follow a
// throw and separate. A close pass shows more individual trajectories.
export const cardDetail=/* wgsl */`
  let fieldCount=particleCounts[0];
  let fieldWeight=smoothstep(0.,1300.,f32(fieldCount));
  let debris=kind<=3 || kind==11 || kind==15;
  ${swarm?`let inWind=debris && (inWhirl(pt.pos.xz,F.whirls[0]) || inWhirl(pt.pos.xz,F.whirls[3]));
  let grouped=(debris || kind==14) && (carried || inWind);
  let tuft=grouped && fract(f32(ii)*.7548777)<.69;`:''}
  let packedDetail=1.-smoothstep(8.,31.,centre.w);
  let speed2=dot(pt.vel,pt.vel);
  let flying=smoothstep(180.,550.,speed2);
  var visibleTarget=12000.;
  var visibility=1.;
  if(carried || debris){
    let n=max(fieldCount,particleCounts[1]+particleCounts[2]+particleCounts[3]+particleCounts[11]+particleCounts[15]);
    visibleTarget=select(14200.,5600.+8700.*packedDetail+1300.*flying,carried)*(1.-.35*F.misc.z);
    // Keep the incoming streams legible against the dense core.
    let stream=(ii&7u)==6u && ii<24576u && !carried;
    let feed=smoothstep(5400.,9400.,f32(fieldCount));
    ${swarm?`// ScatterBudget has already shortened this dispatch under
    // pressure. Account for it once and keep a fixed screen budget.
    let prefix=1.-.32*F.misc.z;
    visibleTarget=select(5300.+1700.*packedDetail,3700.+1400.*packedDetail,grouped)*(1.-.23*F.misc.z);
    let baseRatio=visibleTarget/max(1.,f32(n)*prefix);
    let ratio=mix(baseRatio,max(baseRatio,.83),select(0.,feed,stream && !grouped));`:
    'let baseRatio=visibleTarget/max(1.,f32(n)); let ratio=mix(baseRatio,max(baseRatio,.88),select(0.,feed,stream));'}
    let rank=fract(f32(ii)*.41421356);
    visibility=1.-smoothstep(ratio*.9,ratio*1.1,rank);
    if(visibility<.025){return;}
  }
`;
export const grainCollect=(dense)=>/* wgsl */`
  // Do not spawn another sheet of storm rain, smoke or fire. Fine
  // particles are useful only close enough to resolve the space between.
  let powder = kind==2 || (kind==1 && own<=$GRIT);
  let plant = kind==11 || kind==15 || (kind==3 && own<.98);
  if (${swarm?'!tuft && ':''}(powder || plant) && centre.w>1. && centre.w<64. && shown.a>.047) {
    let rank=fract(f32(ii)*.618034);
    let pressure=clamp(F.misc.z,0.,1.);
    let reach=select(45.,64.,plant);
    var lod=(1.-smoothstep(19.,reach,centre.w))*(1.-pressure*.87);
    ${dense?`// Resolve the core with real particles. Use the finer spray
    // on the moving edge and the wake, away from the camera.
    ${swarm?`if(grouped){
      lod=(1.-smoothstep(19.,reach,centre.w))*(.088-.032*pressure);
    }else{
      // Avoid erasing the fine debris across the entire scene when the
      // very first grain enters a Whirl or Gather.
      let crowd=max(fieldWeight,smoothstep(450.,1150.,f32(particleCounts[u32(kind)])));
      lod*=mix(1.,.047,crowd);
    }`:'if(carried){lod*=mix(.045,.16,flying);}'}
    lod*=smoothstep(3.,12.,centre.w);`:''}
    if (rank<lod && max(abs(centre.x),abs(centre.y)) < 1.08*centre.w) {
      let first=atomicAdd(&extraGrains[1],${GRAIN_BATCH}u);
      if(first<${GRAIN_LIMIT*GRAIN_BATCH}u) {
        // Store the fade beside the source index, so all nine children
        // vanish smoothly at the distance and load cutoffs.
        let weight = 1.-smoothstep(.76*lod,lod,rank);
        atomicStore(&extraGrains[5u+first/${GRAIN_BATCH}u],ii | (u32(weight*255.+.5)<<24u));
        // Projected area estimate in the existing counter's units.
        let diam=clamp(size.x/max(px,.0001)*.8,1.5,5.3);
        let copies=select(9.,6.,plant);
        let petals=select(0.,${swarm?'select(3.,11.,carried)':'3.'}*size.x*size.y/max(px*px,.000001),plant);
        atomicAdd(&extraGrains[4],u32(round((diam*diam*copies+petals)*65536.*F.viewport.z*F.viewport.w)));
      } else {
        atomicMin(&extraGrains[1],${GRAIN_LIMIT*GRAIN_BATCH}u);
      }
    }
  }
`;

export const grainDraw=(dense)=>/* wgsl */`
@group(1) @binding(4) var<storage,read> grainIds:array<u32>;
fn grainVertex(vi:u32, instance:u32) -> VOut {
  let entry=grainIds[5u+instance/${GRAIN_BATCH}u];
  let parent=entry&0xffffffu;
  let opacity=f32(entry>>24u)/255.;
  let j=instance%${GRAIN_BATCH}u;
  let pt=parts[parent];
  let card=cards[parent];
  let kind=i32(pt.kind);
  let seed=fract(pt.kind);
  let rnd=fract(vec3f(.131,.739,.547)*f32(j+1u) + vec3f(7.1,17.73,5.17)*seed);
  let offset=2.*rnd-1.;
  let plant=kind>2;
  let packed=pt.life>=16. || (kind==2 && pt.life>9. && pt.life<11.);
  // Move each mote in world space. A tighter separation under compression
  // gives way to differential settling and slip in the loose spray.
  let speed=min(dot(pt.vel,pt.vel)*.004,1.);
  let extent=select(.26+.16*speed,.62+.50*speed,plant);
  let spread=select(extent,${swarm?'select(.19,.49,plant)':'.16'},packed);
  let drift=fract(select(pt.life,pt.life-16.,pt.life>=16.)*.57+seed);
  let curve=4.*drift*(1.-drift);
  let rel=vec3f(offset.x+curve*offset.z*.43,offset.y*(.72+.28*curve),offset.z-curve*offset.x*.43);
  ${dense?`let wake=select(0.,smoothstep(180.,550.,dot(pt.vel,pt.vel)),packed);
  let lag=mix((rnd.x-.23)*select(.024,.004,packed),.008+.116*rnd.x*rnd.x,wake);
  // Lag is visual only. Clamp it to the parent tuft even if a guide
  // moves across many metres in a single step. Keep all nine samples.
  let tail=pt.vel*lag;
  let limit=select(.62,1.12,plant);
  let follow=tail*min(1.,limit*inverseSqrt(max(.00001,dot(tail,tail))));
  let pos=pt.pos+rel*(spread+.32*wake)-follow;`:'let pos=pt.pos+rel*spread-pt.vel*((rnd.x-.23)*select(.024,.004,packed));'}
  let corner = vec2f(f32(vi&1u)*2.-1.,f32((vi>>1u)&1u)*2.-1.);
  let px=max(.001,distance(F.cam.xyz,pos)*F.misc.w);
  let minHalf=px*select(.70,.86,plant || packed);
  let halfSize=clamp(length(card.side.xyz)*(.26+.28*rnd.y),minHalf,px*2.65);
  var side=F.camRight.xyz*halfSize;
  var up=F.camUp.xyz*halfSize;
  var shape=0.;
  if (plant && j<3u && card.side.w!=0.) {
    side=card.side.xyz*(.34+.32*rnd.y);
    up=card.rise.xyz*(.39+.3*rnd.z);
    ${swarm?'if(packed){side*=1.8;up*=2.1;}':''}
    shape=card.side.w;
  }
  let tint=mix(.72,1.28,rnd.z);
  let alpha=card.color.a*opacity*select(.71,.54,plant${swarm?' && !packed':''})*(1.-smoothstep(29.,64.,distance(F.cam.xyz,pos)));
  var o:VOut;
  o.pos=toClip(pos+side*corner.x+up*corner.y);
  o.uv=corner;
  o.color=vec4f(card.color.rgb*tint,max(.0001,alpha));
  o.shape=shape;
  o.phase=0.;
  return o;
}
`;
