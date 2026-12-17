// One GPU-written drawIndirect command followed by a compact list of
// visible source indices. Share the existing lighting and particle pass.
// Each source already has a trajectory, lifetime, field and terrain tests.
export const GRAIN_BATCH=9, GRAIN_LIMIT=2048;
export function grainBuffer(device) {
  const usage=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC|GPUBufferUsage.INDIRECT;
  const b=device.createBuffer({label:'Loose grains',size:20+4*GRAIN_LIMIT,usage});
  // Four vertices per instance. Starting at vertex four lets the shared
  // vertex entry point recognize the additional instances.
  device.queue.writeBuffer(b,0,new Uint32Array([4,0,4,0]));
  return b;
}
export const grainList=/* wgsl */`
@group(1) @binding(2) var<storage,read_write> extraGrains:array<atomic<u32>>;
`;
export const grainCollect=/* wgsl */`
  // Do not spawn another sheet of storm rain, smoke or fire. Fine
  // particles are useful only close enough to resolve the space between.
  let powder = kind==2 || (kind==1 && own<=$GRIT);
  let plant = kind==11 || kind==15 || (kind==3 && own<.98);
  if ((powder || plant) && centre.w>1. && centre.w<64. && shown.a>.047) {
    let rank=fract(f32(ii)*.618034);
    let pressure=clamp(F.misc.z,0.,1.);
    let reach=select(45.,64.,plant);
    let lod=(1.-smoothstep(19.,reach,centre.w))*(1.-pressure*.87);
    if (rank<lod && max(abs(centre.x),abs(centre.y)) < 1.08*centre.w) {
      let first=atomicAdd(&extraGrains[1],${GRAIN_BATCH}u);
      if(first<${GRAIN_LIMIT*GRAIN_BATCH}u) {
        atomicStore(&extraGrains[5u+first/${GRAIN_BATCH}u],ii);
        // Projected area estimate in the existing counter's units.
        let diam=clamp(size.x/max(px,.0001)*.8,1.5,5.3);
        let copies=select(9.,6.,plant);
        let petals=select(0.,3.*size.x*size.y/max(px*px,.000001),plant);
        atomicAdd(&extraGrains[4],u32(round((diam*diam*copies+petals)*65536.*F.viewport.z*F.viewport.w)));
      } else {
        atomicMin(&extraGrains[1],${GRAIN_LIMIT*GRAIN_BATCH}u);
      }
    }
  }
`;

export const grainDraw=/* wgsl */`
@group(1) @binding(4) var<storage,read> grainIds:array<u32>;
fn grainVertex(vi:u32, instance:u32) -> VOut {
  let parent=grainIds[5u+instance/${GRAIN_BATCH}u];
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
  let spread=select(extent,.16,packed);
  let drift=fract(select(pt.life,pt.life-16.,pt.life>=16.)*.57+seed);
  let curve=4.*drift*(1.-drift);
  let rel=vec3f(offset.x+curve*offset.z*.43,offset.y*(.72+.28*curve),offset.z-curve*offset.x*.43);
  let pos=pt.pos+rel*spread-pt.vel*((rnd.x-.23)*select(.024,.004,packed));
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
    shape=card.side.w;
  }
  let tint=mix(.72,1.28,rnd.z);
  let alpha=card.color.a*select(.71,.54,plant)*(1.-smoothstep(29.,64.,distance(F.cam.xyz,pos)));
  var o:VOut;
  o.pos=toClip(pos+side*corner.x+up*corner.y);
  o.uv=corner;
  o.color=vec4f(card.color.rgb*tint,max(.0001,alpha));
  o.shape=shape;
  o.phase=0.;
  return o;
}
`;
