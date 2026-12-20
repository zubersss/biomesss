// WGSL shared by the drawing shaders.
import { BENDW } from '../../game/bendwarp.js';
import { lightPower, castShadow, wideLight, classicClouds, smoothClouds, twilight, nightAir, lantern, grainFlow, sandboxV2 } from '../../core/mobile.js';
import { LANTERN } from './lantern.js';
import { clearLight } from '../../core/mobile.js';
import { CASTER, SHADOW_FLOATS } from '../lamp-shadow.js';
export const GRAIN_FRAME = lantern ? 868 : lightPower ? 864 : 608;
export const DYN_FRAME = GRAIN_FRAME + (grainFlow ? 32 : 0);
export const FRAME_FLOATS = DYN_FRAME + (sandboxV2 ? 64 : 0) + (castShadow ? SHADOW_FLOATS : 0);
// How much crisper the near clouds' outlines are drawn (cloudCrisp, below): 1 in the game; a test may set it from the
// page's address, ?cl_crisp=, to compare (as the cloud body's own figures, cloudbody.js knob).
const QS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const CRISP = (() => { const v = QS && QS.get('cl_crisp'); return (v !== null && v !== '' && isFinite(+v) ? +v : 1).toFixed(3); })();
// Whether the picture is dithered against banding (DITHER, below): 1 in the game; ?dither=0 turns it off, so that two
// pictures can be compared.
const DITHER_K = (() => { const v = QS && QS.get('dither'); return (v !== null && v !== '' && isFinite(+v) ? +v : 1) > 0 ? '1.0' : '0.0'; })();
// The clouds' shadow map's texels a side (wgsl/clouds.js passes it on to the engine). cloudShadow keeps its reads within them.
export const SHADOW_N = 256;
// (a puff of fog that is steam has this added to its floor height in the frame's fogY, main.js; fogBanks draws it white)
export const STEAM_TAG = 65536;
// How high the clouds stand is CLOUD_BASE in wgsl/cloudbody.js (over the ground they stand over, cloudground.js). The
// readers of the clouds' shadow find the floor of the band they stand in as F.sky[3].x less CLOUD_DIP (the engine adds
// it), less more under the middle of the storm's one tower (CLOUD_STORM_DIP) and round a black hole (CLOUD_HOLE_DIP).
export const CLOUD_DIP = 190, CLOUD_STORM_DIP = 260, CLOUD_HOLE_DIP = 160;
// The Space power's bend's shape (game/bendwarp.js), written into bendRaw below.
const BENDW_EDGE = BENDW.edge.toFixed(4), BENDW_KNEE = BENDW.knee.toFixed(4), BENDW_RUN = BENDW.run.toFixed(4), BENDW_KNEEF = BENDW.kneeF.toFixed(4);
const BENDW_SIDE = BENDW.side.toFixed(4), BENDW_SIDEMOST = BENDW.sideMost.toFixed(4);
export const FRAME = /* wgsl */`
struct Frame {
  viewProj : mat4x4f,
  invViewProj : mat4x4f,
  cam : vec4f,          // eye xyz, time
  sunDir : vec4f,       // toward the key light, twilight amount (0 noon, .65 dusk, 1 night)
  sunColor : vec4f,     // rgb, strength
  skyTop : vec4f,       // rgb; w: how deep in a storm's gloom the eye stands 0..1 (engine.js _stormGloom)
  skyHorizon : vec4f,
  fog : vec4f,          // rgb, density per metre
  map : vec4f,          // size m, cell m, cells per side, sea level
  viewport : vec4f,     // w, h, 1/w, 1/h of the picture being drawn
  lod : vec4f,          // range of finest level, morph start fraction, the height the levels are chosen by (terrainlod.js), how far the view moved this frame (half-size pixels of the clouds' history, eased: cloudCrisp)
  player : vec4f,       // xyz, facing
  misc : vec4f,         // frame number, dt, particle pressure, metres per pixel at one metre away
  camRight : vec4f,
  camUp : vec4f,
  fine : vec4f,         // the fine window: width in metres, centre x, centre z, -
  wind : vec4f,         // the prevailing wind: direction x, z; speed (m/s); gustiness
  air : vec4f,          // dust around the eye 0..1 (a storm); height over which the haze thins (m); height where it is thickest; how far small plants are drawn (1 = full)
  skyMid : vec4f,       // the sky a little above the horizon (between skyHorizon and skyTop); w: how far the deep air lets one see (m)
  whirls : array<vec4f, 4>,   // whirls (the wind power's and dust devils): x, z, radius, speed of the air (0: none)
  reticle : vec4f,      // the mark on the ground for the chosen power: x, z, radius of its area (0: the whole map), power 1..4 (0: no mark)
  reticle2 : vec4f,     // the way it is sent: x, z; length of the arrow (0: none); how brightly the mark shows 0..1
  whirlY : vec4f,       // height of the ground under each whirl
  whirlOn : vec4f,      // integer surface type, fractional cloud and spin data (spinWord)
  leaf : vec4f,         // the colour of leaves torn loose here (rgb); how much they vary toward yellow and brown 0..1
  streams : array<vec4f, 8>,  // winds a power drives, two entries each: x, z, radius, speed (0: none) | direction x, z, -, -
  hole : vec4f,         // the black hole: x, y, z, how hard it pulls 0..1 (0: none)
  hole2 : vec4f,        // its radius of no return (m), how far it pulls (m), how far through its life 0..1, its last flash 0..1
  // the colours of this place's bare land: 0 rock dark (w: how strongly it is banded), 1 rock light, 2 rock pale,
  // 3 earth dark, 4 earth light, 5 sand dark, 6 sand light, 7 gravel dark, 8 gravel light, 9 turf dry, 10 turf green,
  // 11 dust in a storm
  pal : array<vec4f, 12>,
  // this place's flowers: 0, 1, 2: the three colours of their petals (0.w: 1 if any grow here; 1.w: how upright the
  // petals stand, 0 open like a daisy .. 1 a cup; 2.w: half the width of a flower's head, m); 3: the colour of the
  // head's middle (w: how tall they stand, m); 4: the stems and leaves (w: -); 5: where the flowers drawn one by one
  // stand: middle of their square x, z; half its width (m), beyond which they are painted on the ground instead; -
  // 6: the same for the giant flowers' wider square; 7: and for the tall grass's
  flora : array<vec4f, 8>,
  // this place's tall grass: 0: green (w: prairie blade lighting), 1: dry (w: 1 if any grows here)
  grass : array<vec4f, 2>,
  // the newer powers: bolts of lightning (x, y, z where they strike, how far through their flash 0..1; 0: none);
  // puffs of mist (x, z, radius, how thick 0..1) and the height of each one's floor (the ground under it, raised by
  // as far as the lift has carried it); fx: x the flash of a bolt 0..1, y 1 when the two holes of space are linked,
  // z 1 when there is any mist; rings of force (x, z, how far out the ring has run (m), how hard 0..1); the holes
  // of space (x, y, z, radius; 0: none; the first is the way in); time bent (x, z, radius, what: 1 slowed, 2 sped up,
  // 3 turned back, 4 stopped, and how strongly it shows as the part after the point; 0: none)
  bolts : array<vec4f, 4>,
  fogs : array<vec4f, 8>,
  fogY : array<vec4f, 2>,
  fx : vec4f,
  rings : array<vec4f, 4>,
  portals : array<vec4f, 2>,
  times : array<vec4f, 4>,
  drift : vec4f,        // how far the waves over grass and water have travelled (x, z, m) | how far the wind has blown (x, z, m)
  crown : vec4f,        // the colour of this place's tree crowns seen from afar (rgb); 1 if any trees grow here
  farLand : vec4f,      // the land beyond the map's edge: its height (m), how high its hills rise (m), how wide they are (m),
                        // how sharp their crests 0..1 (0 height: none, the map's edge goes on as it is)
  farMat : vec4f,       // what lies on the land beyond: sand (m), snow (m, off the steep faces), how much grows 0..1, how much
                        // of the map's forest is borrowed (mirrored out from the edge) 0..1
  world : vec4f,        // the window the simulation holds, in the world: its corner x, z (world m); the world's size (m) (0: the
                        // place is one map, not a world); 1 when the window can move
  sky : array<vec4f, 8>,     // the clouds and sky (slots 384..415, see the list at the top of wgsl/clouds.js)
  worldx : array<vec4f, 4>,  // the far world: [0].x the far shape (1: in full; 0: worldShape skipped beyond the window, the far knob's top step), slot 416;
                             // [1].xy the doorways of space's facings (yaw; slots 420, 421); [2], [3] the Space power's
                             // bend (slots 424..431, game/bendwarp.js): a.x, a.z, u.x, u.z | length, k, half width, on (0: none)
  // mist over a wide area (slots 432..459; Powers.wideFog fills them): banks of fog and the clearings other powers
  // make in them. 0, 1: a bank: its middle x, z; radius (m); how much it hides a metre (0: none). 2: for each bank, how
  // many times thicker than a plain round bank it grows toward its middle before it is levelled off (1: not
  // levelled), and the radius inside which it is level (m). 3, 4: a clearing: x, z, radius, how much less the fog
  // hides a metre at its middle. 5: x, y for each bank, the share of a line of sight to the ground that runs above
  // its fog (0: the eye is in it, or level with it); z, w for each bank, how far its top stands over the eye (m; 0:
  // the eye is above it). 6: x time bent over a wide area, for the sky's look (which, and how strongly as the part
  // after the point, as in times; 0: none); y, z for each bank the height of its fog's top near the eye (m; far
  // below when none). (A bank is always in slot 0 before one is in slot 1.)
  mist : array<vec4f, 7>,
  picVP : mat4x4f,           // the main eye's viewProj, through which the clouds' picture is read (slots 460..475): the
                             // same as viewProj, but in the picture seen through a doorway, drawn from another eye
  // lightning, more (game/powers.js BOLT, ORB): bolts 4..7 as bolts (slots 476..491); for each of the eight, three:
  // its size (1; the giant's more), how high over where it strikes it comes from (m), how many things it branches out
  // onto (0..2), its seed | the first thing's x, y (its top), z, - | the second's (slots 492..587); ball lightning:
  // x, y, z, how bright 0..1 (0: none) | its arc now: x, y, z where it leaps to, how bright 0..1 (slots 588..595)
  bolts2 : array<vec4f, 4>,
  boltx : array<vec4f, 24>,
  orb : array<vec4f, 2>,
  raySun : vec4f,    // baked sun xyz and presence
  lamp : vec4f,      // world position, strength
  lampInfo : vec4f,  // radius, charge, age, first instance
  ${lightPower?'lampMask : array<vec4u,64>,':''}
  ${lantern?'zone : vec4f,':''}
  ${grainFlow?'grainStep : array<vec4f,4>, whirlStep : array<vec4f,4>,':''}
  ${sandboxV2?'dynPos : array<vec4f,8>, dynCol : array<vec4f,8>,':''}
  ${castShadow?'caster : array<vec4f,9>,':''}
}
@group(0) @binding(0) var<uniform> F : Frame;
${clearLight?`// Fade to the existing storm and dusk palettes before nightfall.
fn clearDay()->f32{
  return (1.-smoothstep(0.,.62,F.sunDir.w))*(1.-smoothstep(.0,.68,F.skyTop.w));
}`:''}
fn anyLight()->bool{
  return F.lamp.w>0.${sandboxV2?' || F.dynPos[0].w>0.':''};
}
${sandboxV2?`// Unified 8-slot colored dynamic world lights (fireballs, firenados, arcana, lightning, rifts, molten craters).
// Zero extra texture slots; fast early-out when slot 0 is inactive.
// Use the same finite source and smooth cutoff for materials and scatter.
// The orb owns the single terrain shadow grid whenever it is active.
fn dynFalloff(i:i32,d:vec3f,d2:f32,u:f32)->f32{
  let edge=1.-u;
  var att=edge*edge/(1.+2.*u+.078*d2);
  ${lantern?`if(i==0 && F.lamp.w<=0. && d2<lampGrid*lampGrid){
    att*=lampBounce(lampMaskAt(d),d2);
  }`:''}
  return att;
}
fn dynLightsAt(world:vec3f, normal:vec3f, base:vec3f)->vec3f{
  if(F.dynPos[0].w<=0.){return vec3f(0.);}
  var acc=vec3f(0.);
  let vdir=normalize(F.cam.xyz-world+vec3f(0.,1e-4,0.));
  for(var i=0;i<8;i++){
    let lp=F.dynPos[i];
    if(lp.w<=0.){break;}
    let d=lp.xyz-world;
    let d2=dot(d,d);
    let u=d2*lp.w*lp.w;
    if(u>=1.){continue;}
    let lc=F.dynCol[i];
    let att=lc.w*dynFalloff(i,d,d2,u);
    let dir=d*inverseSqrt(max(d2,.04));
    let ndl=clamp(dot(dir,normal)*.78+.22,0.,1.);
    let hv=normalize(dir+vdir+.0001);
    let nh=max(0.,dot(normal,hv));
    let nh4=nh*nh*nh*nh;
    acc+=(base*(.16+.84*ndl)+vec3f(.018*nh4*nh4))*lc.rgb*att;
  }
  return acc/(1.+.22*max(acc.r,max(acc.g,acc.b)));
}
fn dynLightsFill(world:vec3f)->vec3f{
  if(F.dynPos[0].w<=0.){return vec3f(0.);}
  var acc=vec3f(0.);
  for(var i=0;i<8;i++){
    let lp=F.dynPos[i];
    if(lp.w<=0.){break;}
    let d=lp.xyz-world;
    let d2=dot(d,d);
    let u=d2*lp.w*lp.w;
    if(u>=1.){continue;}
    let lc=F.dynCol[i];
    acc+=lc.rgb*(lc.w*dynFalloff(i,d,d2,u));
  }
  return acc/(1.+.28*max(acc.r,max(acc.g,acc.b)));
}
fn dynLightsMirror(world:vec3f, ray:vec3f, fres:f32)->vec3f{
  if(F.dynPos[0].w<=0.){return vec3f(0.);}
  var acc=vec3f(0.);
  for(var i=0;i<8;i++){
    let lp=F.dynPos[i];
    if(lp.w<=0.){break;}
    let d=lp.xyz-world;
    let d2=dot(d,d);
    let u=d2*lp.w*lp.w;
    if(u>=1.||d.y<=0.){continue;}
    let t=max(0.,dot(d,ray));
    let miss=d-ray*t;
    let w=0.8+0.12*t;
    let sp=1./(1.+dot(miss,miss)/(w*w));
    let lc=F.dynCol[i];
    acc+=lc.rgb*(lc.w*dynFalloff(i,d,d2,u)*sp*sp*(.18+.82*fres)*1.4);
  }
  return acc/(1.+.25*max(acc.r,max(acc.g,acc.b)));
}`:`
fn dynLightsAt(world:vec3f, normal:vec3f, base:vec3f)->vec3f{return vec3f(0.);}
fn dynLightsFill(world:vec3f)->vec3f{return vec3f(0.);}
fn dynLightsMirror(world:vec3f, ray:vec3f, fres:f32)->vec3f{return vec3f(0.);}
`}
${castShadow?CASTER:''}
${lantern?LANTERN:`
// The size control sets the lit radius. Widen the soft centre as the
// radius grows so a large cast still lights the edges of the clearing.
fn lampFalloff(d2:f32,r:f32)->f32{
  let edge=max(0.,1.-d2/(r*r));
  let core=1.8+.185*r;
  return 5.6*F.lamp.w*edge*edge/(1.+d2/(core*core));
}
fn lampFill(world:vec3f)->vec3f{
  var acc = dynLightsFill(world);
  ${wideLight?`if(F.lamp.w>0.){
    let d=world-F.lamp.xyz;
    acc += vec3f(1.,.57,.225)*lampFalloff(dot(d,d),F.lampInfo.x)*.61;
  }`:''}
  return acc;
}
// Keep shadow lookup off pixels outside the local light. A finite area
// source avoids an infinite hot spot at contact. The last metre fades out.
fn sunLamp(world:vec3f, normal:vec3f, base:vec3f, surface:bool)->vec3f{
  var out = dynLightsAt(world, normal, base);
  ${lightPower?`
  let d=F.lamp.xyz-world;
  let d2=dot(d,d);
  let r=F.lampInfo.x;
  if(F.lamp.w>0. && d2<r*r){
  let dir=d*inverseSqrt(max(d2,.001));
  var vis=1.;
  if(surface){
    let local=clamp(8.-d.xz*(8./r),vec2f(0.),vec2f(15.999));
    let i=vec2u(local);
    let packed=F.lampMask[i.y*4u+i.x/4u][i.x%4u];
    let a=unpack4x8unorm(packed);
    let w=fract(local);
    vis=.12+.88*mix(mix(a.x,a.y,w.x),mix(a.z,a.w,w.x),w.y);
    ${castShadow?'vis*=travellerShade(-dir,sqrt(max(.001,d2)));':''}
  }
  let edge=1.-d2/(r*r);
  let direct=max(0.,dot(dir,normal)*.85+.15);
  let diffuse=${wideLight?'(.36+.72*direct)*vis':'(.13+direct)*vis'};
  let hv=normalize(dir+normalize(F.cam.xyz-world)+.0001);
  let nh=max(0.,dot(normal,hv));
  let nh4=nh*nh*nh*nh;
  let spec=nh4*nh4*nh4*.083*vis;
  let tint=mix(vec3f(1.,.39,.09),vec3f(1.,.63,.245),F.lampInfo.y);
  let glow=(base*diffuse+spec)*tint*${wideLight?'lampFalloff(d2,r)':'(F.lamp.w*edge*edge*(23.+r*.76)/(d2+3.))'};
  // Keep shape on white fabric and ice under a fully charged lamp.
  out += glow${wideLight?'/(1.+.28*max(glow.r,glow.g))':''};
  }`:''}
  return out;
}
`}
// The Space power's bend (game/bendwarp.js, where the shape is told; this is the same sum): how far a point of the
// world is drawn moved along the lane (as a move in x, z). bendWarp: where a point is drawn, the player's own move
// taken off (so the player and the eye stay put and the world is bent round them). toClip: a point of the world onto
// the screen, bent. Everything drawn in the world goes through toClip; what it is shaded by (its place for the
// textures, the fields, the shadows, the fog) is where it truly is.
fn bendH(x : f32, e : f32) -> f32 { return select(select((x + e) * (x + e) / (4.0 * e), x, x >= e), 0.0, x <= -e); }
fn bendRaw(xz : vec2f) -> vec2f {
  let A = F.worldx[2]; let B = F.worldx[3];
  let r2 = xz - A.xy; let t = dot(r2, A.zw); let s = abs(r2.x * A.w - r2.y * A.z);
  let L = B.x; let r = 1.0 / B.y - 1.0; let D = L * r;
  let w0 = B.z * (1.0 - ${BENDW_EDGE}); let w1 = max(B.z, w0 + min(${BENDW_SIDEMOST}, ${BENDW_SIDE} * abs(D)));
  if (s >= w1) { return vec2f(0.0); }
  let Fr = max(L, ${BENDW_RUN} * abs(D)); let q = D / Fr;
  let e = min(${BENDW_KNEE}, 0.25 * L); let eF = ${BENDW_KNEEF} * Fr;
  if (t <= -e || t >= L + Fr + eF) { return vec2f(0.0); }
  let G = (1.0 - smoothstep(w0, w1, s)) * B.w;
  let o = r * bendH(t, e) - (r + q) * bendH(t - L, e) + q * bendH(t - L - Fr, eF);
  return A.zw * (G * o);
}
fn bendWarp(p : vec3f) -> vec3f {
  if (F.worldx[3].w <= 0.0) { return p; }
  let o = bendRaw(p.xz) - bendRaw(F.player.xz);
  return vec3f(p.x + o.x, p.y, p.z + o.y);
}
fn toClip(p : vec3f) -> vec4f { return F.viewProj * vec4f(bendWarp(p), 1.0); }
// toClipWhole: a body small beside the bend (the player, a person, an animal, a house, a tree) is moved whole by the
// bend at its root, not bent point by point. (Round 3: in a fold of 10 the player's own figure, standing on the bend's
// knee, was drawn a tenth as thick along the lane, a flat dark blob, and trees and people were sheared across it.
// The same two bendRaw sums a vertex as toClip, only at the root: no cost.)
fn toClipWhole(p : vec3f, root : vec3f) -> vec4f { return F.viewProj * vec4f(p + bendWarp(root) - root, 1.0); }
// The clouds' picture, made before the main picture (see wgsl/clouds.js), at a quarter of its size: layer 0 the light
// the clouds add (rgb) and how much of what is behind them still shows (a); layer 1 how far off they are (where they
// start, their mean distance, km, both times how much they hide); layer 2 their shadow on the land (a map round the eye).
@group(0) @binding(1) var tSkyPic : texture_2d_array<f32>;
@group(0) @binding(2) var sSkyPic : sampler;
`;

// Bilinear read of a field that the GPU cannot filter itself (32-bit float textures), in map metres.
export const FIELD_READ = /* wgsl */`
fn fieldBilinear(t : texture_2d<f32>, xz : vec2f) -> vec4f {
  let m = vec2i(i32(F.map.z) - 1);
  let f = xz / F.map.y - 0.5;
  let fl = floor(f);
  let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0);
  let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0);
  let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

// The mark the chosen power leaves on the ground: the rim of its area, its middle, and an arrow for the way it is
// sent. Returns the colour and how much of it to lay over the ground. px: metres a pixel spans there.
export const MARK = /* wgsl */`
fn groundMark(xz : vec2f, px : f32) -> vec4f {
  let kind = i32(F.reticle.w);
  if (kind == 0) { return vec4f(0.0); }
  var c = vec3f(0.56, 0.89, 0.82);
  if (kind == 2) { c = vec3f(1.0, 0.60, 0.29); } else if (kind == 3) { c = vec3f(0.43, 0.71, 1.0); } else if (kind == 4) { c = vec3f(0.73, 0.60, 1.0); } else if (kind == 5) { c = vec3f(0.84, 0.96, 1.0); }
  else if (kind == 6) { c = vec3f(1.0, 0.95, 0.48); } else if (kind == 7) { c = vec3f(0.86, 0.91, 0.96); } else if (kind == 8) { c = vec3f(0.50, 0.88, 0.42); }
  else if (kind == 9) { c = vec3f(1.0, 0.82, 0.45); } else if (kind == 10) { c = vec3f(0.62, 0.52, 1.0); }
  else if (kind == 12) { c=vec3f(1.,.75,.29)*select(1.,.12,F.lamp.w>0.); }
  let glow = F.reticle2.w;
  let o = xz - F.reticle.xy; let d = length(o); let R = F.reticle.z;
  let w = max(px * 1.1, min(R, 80.0) * 0.004);         // half the width of its lines: never thinner than about a pixel
  var a = 1.0 - smoothstep(w * 1.5, w * 3.0, d);       // the middle
  if (R > 0.0) {
    a = max(a, 1.0 - smoothstep(w, w * 2.0, abs(d - R)));                              // the rim
    a = max(a, (1.0 - smoothstep(R * 0.5, R, d)) * 0.09 * smoothstep(0.3, 1.0, glow));  // a wash inside while it is at work
  }
  let L = F.reticle2.z;
  if (L > 0.0) {
    let dir = F.reticle2.xy;
    let along = dot(o, dir); let across = dot(o, vec2f(-dir.y, dir.x));
    let shaft = (1.0 - smoothstep(w, w * 2.0, abs(across))) * step(0.0, along) * step(along, L);
    let tx = along - L; let ty = abs(across);
    let head = (1.0 - smoothstep(w, w * 2.0, abs(tx + ty) * 0.7071)) * step(-L * 0.32, tx) * step(tx, w);
    a = max(a, max(shaft, head));
  }
  // (where a pixel spans far more ground than the mark's own lines, on the edge of a hill against the sky or at the
  // horizon, its lines would widen to hundreds of metres: a bright jagged line along the horizon through a wide fog.
  // There it fades out instead)
  let Rf = max(R, 20.0);
  a *= 1.0 - smoothstep(min(0.06 * Rf, 30.0), min(0.2 * Rf, 120.0), px);
  return vec4f(c * (0.9 + 0.9 * glow), a * (0.10 + 0.90 * glow));
}
`;

export const FULLSCREEN_VS = /* wgsl */`
struct FsOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> FsOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return FsOut(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
`;

// A dither against banding: a storm's grey sky, mist, haze, the undersides of clouds and dark water fall so gently
// that the steps between the levels a picture can hold showed as contours. picDither: a number -1..1 for a pixel (px:
// its place on the picture, @builtin(position)), most often near 0 (two numbers 0..1 from an integer hash of the
// pixel, summed, less 1: a triangle); the same every frame, so a still picture stays the same and nothing crawls.
// picDitherHdr: the factor for a colour about to be stored in the picture (rg11b10: six bits after the point for red
// and green, five for blue, so a step is 1/128 to 1/64 of the value, twice that for blue): half a step to a step each
// way at most. The last pass adds its own of one level each way (POST). (Both nothing with ?dither=0.)
export const DITHER = /* wgsl */`
fn picDither(px : vec2f) -> f32 {
  let p = vec2u(max(px, vec2f(0.0)));
  var h = p.x + (p.y << 16u);
  h = (h ^ (h >> 16u)) * 2146121005u; h = (h ^ (h >> 15u)) * 2221713035u; h = h ^ (h >> 16u);
  return ((f32(h & 0xffffu) + f32(h >> 16u)) / 65535.0 - 1.0) * ${DITHER_K};
}
fn picDitherHdr(px : vec2f) -> vec3f { return 1.0 + picDither(px) * vec3f(1.0 / 128.0, 1.0 / 128.0, 1.0 / 64.0); }
`;

// Sky colour for a view direction: a soft gradient from the place's three colours, the glow round the sun, and when
// the sun is low a warm band along the horizon under it and the earth's cool shadow rising opposite. Shared by the
// sky, the water and the air.
export const SKY = /* wgsl */`
fn ${clearLight?'skyGradient(dir : vec3f, openSky : bool)':'skyBase(dir : vec3f)'} -> vec3f {
  // the higher the eye, the further below level the land fades into the haze: the horizon's band sinks with it
  // (so that from high up the sky's haze meets the land's where the land is lost, not a grey strip above it)
  let dip = clamp((F.cam.y - F.air.z) / 24000.0, 0.0, 0.06);
  let up = clamp(dir.y + dip, -0.2, 1.0);
  // (the falls with height, exp(-u0 * k) for k = 5, 6, 7, 9 and 14, are all powers of one exp(-u0), and the sun's
  // glows pow(s, 3), pow(s, 12) and pow(s, 70) products of squares: the same numbers to float rounding, at two exps)
  let u0 = max(up, 0.0);
  let e1 = exp(-u0); let e2 = e1 * e1; let e4 = e2 * e2; let e5 = e4 * e1; let e7 = e5 * e2;
  // three colours, so that a warm horizon under a blue sky passes through light, not through grey
  var c = mix(mix(F.skyHorizon.rgb, F.skyMid.rgb, 1.0 - e5 * e4), F.skyTop.rgb, 1.0 - exp(-u0 * 2.6));
  // below the horizon: the haze lying over the land, as thick as it gets (the same colour the far land fades into),
  // between the horizon's colour and the place's haze colour, and eased in (a sharp change here is a line round the
  // world); the glow toward the sun and the cool away from it below act on it as on the sky
  c = mix(c, mix(F.skyHorizon.rgb, F.fog.rgb, 0.6), smoothstep(0.03, -0.10, up));
  let hz = normalize(dir.xz + vec2f(1e-5)); let sz = normalize(F.sunDir.xz + vec2f(1e-5));
  let toward = 0.5 + 0.5 * dot(hz, sz);
  // the haze low down glows warm toward the sun (it throws the light on forward) and stays cooler and bluer away
  // from it, at any height of the sun
  let band = e7;
  ${clearLight?`// A luminous blue horizon grades into deeper blue overhead.
  // Keep the air on the ground and the forward solar glow separate.
  if(openSky){
    let daylight=clearDay()*smoothstep(-.05,.045,up);
    let clear=mix(vec3f(.43,.90,1.50),vec3f(.046,.305,.98),1.-e5);
    c=mix(c,clear,daylight*(.89-.18*band*toward*toward));
  }`:''}
  c *= mix(vec3f(1.0), mix(vec3f(0.86, 0.93, 1.05), vec3f(1.10, 1.02, 0.90), toward * toward), band * 0.8);
  // the sun low: the horizon toward it glows, the far side darkens and cools (the earth's shadow and the band above it)
  let low = 1.0 - smoothstep(0.0, 0.32, F.sunDir.y);
  if (low > 0.0) {
    let band6 = e4 * e2;
    c += F.sunColor.rgb * low * band6 * toward * toward * 0.30;
    let away = (1.0 - toward) * low;
    c = mix(c, c * vec3f(0.66, 0.64, 0.82), away * (e7 * e7) * 0.8);
    c += vec3f(0.10, 0.05, 0.07) * away * smoothstep(0.0, 0.08, u0) * e5 * low;
  }
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  let s2 = s * s; let s4 = s2 * s2; let s8 = s4 * s4; let s16 = s8 * s8; let s64 = (s16 * s16) * (s16 * s16);
  // a big soft sun: a wide warm glow low in the sky, a nearer bright one, wider when the sun is low
  let source=F.sunColor.rgb${twilight?'*(1.-.85*smoothstep(.65,1.,F.sunDir.w))':''};
  c += source * ((s2 * s) * (0.10 + 0.14 * low) * (1.0 - smoothstep(0.0, 0.6, up)) + (s8 * s4) * (0.16 + 0.10 * low) + (s64 * s4 * s2) * 0.5);
  return c;
}
${clearLight?'fn skyBase(dir : vec3f) -> vec3f { return skyGradient(dir,true); }':''}
fn skyColor(dir : vec3f) -> vec3f {
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  // the disc, darker toward its rim, and a tight halo round it
  let x = clamp((1.0 - s) / (1.0 - 0.99982), 0.0, 1.0);
  let disc = (1.0 - smoothstep(0.75, 1.0, x)) * (0.55 + 0.45 * sqrt(1.0 - x * x));
  return skyBase(dir) + F.sunColor.rgb * (disc * 34.0 + pow(s, 900.0) * 1.5);
}
// Time bent by the power: inside a bubble everything takes its look (slowed cold and pale, stopped almost grey, sped
// up warm, turned back like an old photograph), fading out toward its rim.
fn timeTint(col : vec3f, xz : vec2f) -> vec3f {
  var c = col;
  for (var i = 0; i < 4; i++) {
    let t = F.times[i]; if (t.w <= 0.0) { continue; }
    let d = distance(xz, t.xy) / max(t.z, 0.5);
    if (d >= 1.0) { continue; }
    let what = i32(floor(t.w)); let shown = fract(t.w) * (1.0 - smoothstep(0.6, 1.0, d));
    let grey = vec3f(dot(c, vec3f(0.30, 0.59, 0.11)));
    if (what == 1) { c = mix(c, grey * vec3f(0.80, 0.94, 1.20), shown * 0.6); }
    else if (what == 2) { c = mix(c, c * vec3f(1.20, 1.04, 0.76), shown * 0.6); }
    else if (what == 3) { c = mix(c, grey * vec3f(1.16, 0.96, 0.70), shown * 0.75); }
    else { c = mix(c, grey * vec3f(0.92, 0.96, 1.06), min(shown * 1.4, 0.9)); }
  }
  return c;
}
// The haze of the air over a stretch of the given length ending at height y: 0..1. Two parts: the haze lying low
// (thickest at the place's haze floor, thinning with height over F.air.y metres; summed along the slant of the
// stretch, so that valleys and the low land fill with it and the eye above it sees through), and the deep air of the
// whole sky, which takes little within a few kilometres but has hidden everything by the far end of the land
// (F.skyMid.w: the distance at which it has taken about two thirds), so the land meets the sky in haze, not at an edge.
fn airTau(y : f32, dist : f32) -> vec3f {      // the haze lying low; the clear air's blue; the deep air's haze
  let H = max(F.air.y, 1.0);
  let k = (y - F.cam.y) / H;
  var f = 1.0 - k * 0.5;
  if (abs(k) > 0.01) { f = (1.0 - exp(-k)) / k; }
  let low = F.fog.a * dist * exp(-max(F.cam.y - F.air.z, -H) / H) * f * (1.0 + 14.0 * F.air.x);
  let D = max(F.skyMid.w, 2000.0); let r = dist / D;
  // (a little from the first kilometre on, so that ridge behind ridge steps back paler and bluer; then quickly more)
  let thin = exp(-max(0.5 * (y + F.cam.y) - F.air.z, 0.0) / 6000.0);
  return vec3f(low, 0.35 * r * thin, r * r * r * thin);
}
// How much of what lies at a point still shows through the haze, per colour (the clear air takes the blue most, the
// red least: what stands far off turns blue before it turns pale).
fn hazeThrough(t : vec3f) -> vec3f { return exp(-(vec3f(t.x + t.z) + t.y * vec3f(0.55, 1.0, 1.8))); }
// The haze alone laid over a colour (no clouds): for the ground, plants, people (through airBetween) and specks.
fn hazeOver(col : vec3f, world : vec3f, view : vec3f, dist : f32) -> vec3f {
  let t = airTau(world.y, dist);
  let T = hazeThrough(t);
  var out = col * T + airTint(view, 1.0 - exp(-(t.x + t.y + t.z))) * (1.0 - T);
  ${sandboxV2 ? `// World-space cloud-shadow aerial shafts along mid-range sunlit views (0 extra texture slots).
  if (dist > 55.0 && F.sunDir.w < 0.85) {
    let fwd = pow(max(dot(-view, F.sunDir.xyz), 0.0), 4.0);
    let sunAmt = (1.0 - smoothstep(0.55, 0.85, F.sunDir.w)) * smoothstep(0.02, 0.25, F.sunDir.y);
    if (fwd * sunAmt > 0.015) {
      let s1 = cloudShadowQuick(mix(F.cam.xyz, world, 0.36));
      let s2 = cloudShadowQuick(mix(F.cam.xyz, world, 0.72));
      let shaft = (0.5 * (s1 + s2)) * smoothstep(55.0, 260.0, dist) * (1.0 - smoothstep(1400.0, 4200.0, dist));
      out += F.sunColor.rgb * (F.sunColor.a * shaft * fwd * sunAmt * 0.11 * (1.0 - 0.6 * F.skyTop.w));
    }
  }` : ''}
  return out;
}
fn airAmt(y : f32, dist : f32) -> f32 {
  let t = airTau(y, dist);
  return 1.0 - exp(-(t.x + t.y + t.z));
}
// The colour of that haze when it hides everything behind it, seen along a direction (view: from the point back toward
// the eye): the sky's own colour there, so that the far land and the sky beyond it are one.
// (the dust a storm's gusts raise: lit by the sun and the sky, and under a storm's own gloom (F.skyTop.w, engine.js
// _stormGloom) grey, not sunlit, its sand's colour mostly gone: until build 981 the full sun and the sand's own colour,
// and the gloom under a storm was a pale sunlit brown. One dot product more for each haze colour.)
fn airColor(view : vec3f) -> vec3f {
  let sand = mix(F.pal[11].rgb, vec3f(dot(F.pal[11].rgb, vec3f(0.30, 0.59, 0.11))), 0.6 * F.skyTop.w);
  let dust = (F.sunColor.rgb * F.sunColor.a * 0.5 * (1.0 - 0.7 * F.skyTop.w) + F.skyHorizon.rgb * 0.5) * sand;
  return mix(${clearLight?'skyGradient(-view,false)':'skyBase(-view)'}, dust, F.air.x);
}
// The colour of a given amount (a) of it: a thin veil is the blue of the sky scattered toward the eye, given the hue
// of the place's own haze (the far ridges step back paler and bluer in clear air, dustier in the desert's), a thick
// one the pale haze of the horizon.
fn airTint(view : vec3f, a : f32) -> vec3f {
  let full = airColor(view);
  let lum = dot(full, vec3f(0.30, 0.59, 0.11));
  let hue = F.skyMid.rgb + F.fog.rgb * 0.8;
  // (toward the sun even a thin veil shines: it throws the light forward, so the land against a low sun stands in a
  // glow, not as a dark strip; a thick one is the sky there, which has that glow already)
  let fwd = pow(max(dot(-view, F.sunDir.xyz), 0.0), 6.0);
  let blue = hue / max(dot(hue, vec3f(0.30, 0.59, 0.11)), 0.05) * lum * 0.92 + F.sunColor.rgb * lum * fwd * 1.3;
  return mix(mix(blue, full, F.air.x), full, a * a);
}
// Four bilinear reads. Use the same footprint for cloud light and depth.
fn skyPicSmooth(uv : vec2f, layer : i32) -> vec4f {
  let size = vec2f(textureDimensions(tSkyPic).xy);
  let x = uv * size - 0.5; let i = floor(x); let f = x - i;
  ${smoothClouds ? `// The two depths alternate every two history texels. Suppress the
  // repeating fringe with a sliding three-texel mean on each axis.
  // Weights are (1-f, 1, 1, f)/3, keeping the centre at the requested uv.
  let g0 = (2.0 - f) / 3.0; let g1 = (1.0 + f) / 3.0;
  let w1 = vec2f(1.0 / 3.0); let w3 = f / 3.0;` : `// Cubic B-spline.
  let f2 = f * f; let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; let w3 = f3 / 6.0;
  let g0 = w0 + w1; let g1 = w2 + w3;`}
  let a = min((i + w1 / g0 - 0.5) / size, F.sky[0].zw); let b = min((i + 1.5 + w3 / g1) / size, F.sky[0].zw);
  return (textureSampleLevel(tSkyPic, sSkyPic, a, layer, 0.0) * g0.x + textureSampleLevel(tSkyPic, sSkyPic, vec2f(b.x, a.y), layer, 0.0) * g1.x) * g0.y
       + (textureSampleLevel(tSkyPic, sSkyPic, vec2f(a.x, b.y), layer, 0.0) * g0.x + textureSampleLevel(tSkyPic, sSkyPic, b, layer, 0.0) * g1.x) * g1.y;
}
// The clouds' picture made crisper where it is read (c: light, share let through; d0: where the cloud starts, m).
// A heap's outline in the picture is soft over two or three of the march's pixels (the march is a quarter of the
// picture's size, and blurred a little to settle its grain), and read so it was a fuzzy fringe round every cloud: the
// owner found them "not dense enough" and "glitchy and patchy". So the share a cloud hides is put through a curve
// that steepens the middle of a rim and fills the last of a body: an outline as smooth, but narrower, and a body that
// is solid. Only the near clouds, the heaps within some kilometres: the far sky's veils and the cirrus keep their
// soft shares. (?cl_crisp= sets how much, 0 none.)
// (Only where the picture there is settled: the curve steepens whatever the rim holds, so where the history is young
// (a turn, a fresh view: d.w, the frames it holds) or the cloud moves on its own (a pushed body: d.z), the march's
// grain and its pixels' steps came out as see-through holes and solid specks along every edge. The owner's pictures
// of builds 933 and 946: "the clouds still look patchy". There the rim keeps its soft share. Nor does the curve take
// a thin rim to nothing any more (0.08 until build 949): a wisp fades, it is not punched out.)
// (Nor while the view moves (F.lod.w: half-size pixels a frame, engine.js _skyUniforms): the frames a pixel holds
// count up through a turn or a flight, so until build 1016 the curve ran on the moving picture, whose history holds
// fewer frames' worth of the march, and punched its rims' grain into blocks a march pixel across, the crumbly rims of
// the owner's recordings, "patchy abd static like" (the investigator "gravity and clouds", round 3: with the curve off
// while turning, the rim on the rig was clean and soft). Back within a few frames of stopping.)
// The same light on both sides of the horizon. Compress the radiance of
// the cloud itself before applying coverage so the low-opacity rim stays soft.
fn cloudTone(c:vec4f,up:f32)->vec4f {
  ${twilight?`if(F.sunDir.w>0.){
    let a=max(1.-c.a,.035);
    let energy=dot(c.rgb,vec3f(.27,.65,.08));
    let low=smoothstep(0.,.65,F.sunDir.w);
    ${nightAir?`// Through a longer path, the sky behind a thin cloud and
    // the light scattered from it converge. This also keeps distant
    // patches near the horizon from standing out as black squares.
    let moon=smoothstep(.65,1.,F.sunDir.w);
    let dusk=mix(vec3f(1.06,.97,.94),vec3f(.129,.165,.223),moon);
    let l=c.rgb*dusk/(1.+(.54+.24*moon)*energy/a);
    let edge=1.-smoothstep(.008,.157,abs(up));
    let cover=max(0.,1.-c.a);
    let horizon=mix(F.skyMid.rgb,F.skyHorizon.rgb,.47)*cover;
    let bounce=(F.skyTop.rgb*.095+F.skyMid.rgb*.088)*cover;
    let lit=mix(l+bounce,horizon,edge*mix(.48,.72,moon));
    return vec4f(mix(c.rgb,lit,low),c.a);`:`
    let tint=mix(vec3f(1.),vec3f(.207,.239,.286),smoothstep(.65,1.,F.sunDir.w));
    return vec4f(c.rgb*mix(vec3f(1.),tint/(1.+.52*energy/a),low),c.a);`}
  }`:''}
  return c;
}
fn cloudCrisp(c : vec4f, d0 : f32, d : vec4f) -> vec4f {
  let A = 1.0 - c.a;
  ${smoothClouds ? `// Keep the same shape when the camera starts and stops.
  // Rescale premultiplied light and coverage together. Thin rims pass
  // more sky in moonlight, while a fully dense column stays solid.
  let moon=smoothstep(.65,1.,F.sunDir.w);
  let gain=clamp(${CRISP},0.,1.)*(1.-smoothstep(4600.,10500.,d0));
  ${clearLight?`// Narrow the translucent fringe while keeping the core solid.
  // Coverage and scattered radiance share a single continuous scale.
  let clearRim=clearDay()*smoothstep(40.,150.,d0)*(.97*A-.53);`:''}
  let scale=1.+gain*(1.-A)*(.75*A-.42-.33*moon${clearLight?'+clearRim':''});
  // Roll off bright sunlit folds before the final tone curve clips them.
  let peak=max(0.,c.g-1.6*A);
  return vec4f(c.rgb*(scale/(1.+.12*peak)),1.-A*scale);` : !classicClouds ? `// Match the edge response in flight and at rest. The old
  // hard knee magnified a small opacity change into a flashing patch.
  let gain=${CRISP}*.66*(1.-smoothstep(4600.,10500.,d0));
  let opacity=min(1.,A*(1.+gain*A*(1.-A))+.06*smoothstep(.7,.96,A));
  return vec4f(c.rgb*(opacity/max(A,.0001)),1.-opacity);` : `
  let settled = smoothstep(6.0, 14.0, d.w) * (1.0 - smoothstep(0.05, 0.4, d.z)) * (1.0 - smoothstep(3.0, 10.0, F.lod.w));
  let k = ${CRISP} * (1.0 - smoothstep(4000.0, 9000.0, d0)) * settled;
  // Dense cloud cores (>= 55% opaque) seal fully to 100% opaque even while flying/turning so houses, trees & roads
  // below never ghost through solid clouds, while soft outer rims (< 50%) stay smooth and anti-aliased.
  let solidCore = smoothstep(0.44, 0.78, A);
  let A2 = max(mix(A, smoothstep(0.0, 0.72, A), k), solidCore);
  return vec4f(c.rgb * (A2 / max(A, 1e-4)), 1.0 - A2);`}
}
// The clouds between the eye and a point dist metres off (from the clouds' picture): what they add, and how much
// they hide of it (a). Their picture knows where along the line of sight the cloud starts and how deep its mass
// lies; a point in front of the cloud gets none, one behind all of it, one inside it a part.
// (Read smoothly, as the sky reads it (skyPicSmooth): with one plain read the picture's pixels showed as soft squares
// along every cloud's edge laid over the land, which from 250 m up, looking down on the heaps, was most of their
// outline: the owner's "glitchy and patchy". The distances only where there is cloud.)
fn cloudsBetween(world : vec3f, dist : f32) -> vec4f {
  return cloudLayer(world,dist,false);
}
fn cloudLayer(world : vec3f, dist : f32, corner:bool) -> vec4f {
  let clip = F.picVP * vec4f(bendWarp(world), 1.0);      // (where it is drawn: the Space power's bend)
  if (clip.w <= 0.0) { return vec4f(0.0); }
  let ndc = clip.xy / clip.w;
  // A crown can straddle the edge of the image. Extend the edge
  // sample over its offscreen corner to keep the visible rim covered.
  if (max(abs(ndc.x), abs(ndc.y)) > select(1.02,1.6,corner)) { return vec4f(0.0); }
  let uv = clamp(vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5) * F.sky[0].xy, vec2f(0.0), F.sky[0].zw);
  return cloudSheet(uv,dist,(world.y-F.cam.y)/max(dist,.01),corner);
}
fn cloudSheet(uv:vec2f,dist:f32,up:f32,quick:bool)->vec4f{
  var c0:vec4f;
  if(quick){c0=textureSampleLevel(tSkyPic,sSkyPic,uv,0,0.);}else{c0=skyPicSmooth(uv,0);}
  let A0 = 1.0 - c0.a;
  if (A0 < 0.003) { return vec4f(0.0); }
  var d:vec4f;
  if(quick){d=textureSampleLevel(tSkyPic,sSkyPic,uv,1,0.);}else{d=skyPicSmooth(uv,1);}
  let d0 = d.x / A0 * 1000.0; let d1 = max(d.y / A0 * 1000.0, d0);
  let c = cloudTone(cloudCrisp(c0,d0,d),up);
  // Seal behind dense cloud cores over 1.15x half-thickness (capped at 140 m) so objects sitting just underneath a
  // cloud's base are cleanly hidden instead of bleeding through a 2x stretched ramp.
  let span = min(max(1.15 * (d1 - d0), 24.0), 140.0);
  let f = clamp((dist - d0) / span, 0.0, 1.0);
  return vec4f(c.rgb * f, (1.0 - c.a) * f);
}
fn cloudsOver(col : vec3f, world : vec3f, dist : f32) -> vec3f {
  let c = cloudsBetween(world, dist);
  return col * (1.0 - c.a) + c.rgb;
}
// Where the sun's ray up from a point meets the floor of the band the clouds stand in, on the clouds' shadow map (uv
// of the picture's layer 2; the map is its first SHADOW_N texels each way).
fn cloudShadowUV(world : vec3f) -> vec2f {
  let sd = F.sunDir.xyz;
  let xz = world.xz + sd.xz / max(sd.y, 0.12) * max(F.sky[3].x - ${CLOUD_DIP}.0 - max(${CLOUD_STORM_DIP}.0 * F.sky[4].w, ${CLOUD_HOLE_DIP}.0 * F.hole.w) - world.y, 0.0);     // (where it meets the layer's floor)
  return (xz + F.world.xy - F.sky[1].xy) * F.sky[1].zw;
}
// Sunlight left at a point after the clouds above it toward the sun, 0..1 (from the clouds' shadow map).
// (Read smoothly: a cubic B-spline from four reads over the map's 90 m texels, as the sky reads the clouds' picture,
// skyPicSmooth. One plain read drew each shadow's rim in straight facets, a checker of diamonds on the land seen from
// the air. A broad shadow is as dark as before and stands where it stood. Each read is kept within the map's own
// texels, so a rim at its edge does not take in the cleared layer beyond it; past its edge the sky is clear, over the
// same texel as one plain read faded it.)
fn cloudShadow(world : vec3f) -> f32 {
  let far = smoothstep(9500.0, 11000.0, distance(world.xz, F.cam.xz));
  if (far >= 1.0) { return 1.0; }
  let size = vec2f(textureDimensions(tSkyPic).xy);
  let x = cloudShadowUV(world) * size - 0.5; let i = floor(x); let f = x - i;
  let f2 = f * f; let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; let w3 = f3 / 6.0;
  let g0 = w0 + w1; let g1 = w2 + w3;
  let lo = 0.5 / size; let hi = (${SHADOW_N}.0 - 0.5) / size;
  let a = clamp((i + w1 / g0 - 0.5) / size, lo, hi); let b = clamp((i + 1.5 + w3 / g1) / size, lo, hi);
  let s = (textureSampleLevel(tSkyPic, sSkyPic, a, 2, 0.0).r * g0.x + textureSampleLevel(tSkyPic, sSkyPic, vec2f(b.x, a.y), 2, 0.0).r * g1.x) * g0.y
        + (textureSampleLevel(tSkyPic, sSkyPic, vec2f(a.x, b.y), 2, 0.0).r * g0.x + textureSampleLevel(tSkyPic, sSkyPic, b, 2, 0.0).r * g1.x) * g1.y;
  // (how far past the middle of the map's edge texels, in texels: 0 inside, 1 a texel out)
  let past = max(max(-x.x, x.x - ${SHADOW_N - 1}.0), max(-x.y, x.y - ${SHADOW_N - 1}.0));
  return mix(mix(s, 1.0, clamp(past, 0.0, 1.0)), 1.0, far);
}
// The same from one plain read, for what is lit corner by corner (the trees, people and the figure, in airBetween):
// their corners are metres apart, finer than the map's texels, and four reads at every corner of every tree would cost
// more than the smoothness could show.
fn cloudShadowQuick(world : vec3f) -> f32 {
  let s = textureSampleLevel(tSkyPic, sSkyPic, cloudShadowUV(world), 2, 0.0).r;
  return mix(s, 1.0, smoothstep(9500.0, 11000.0, distance(world.xz, F.cam.xz)));
}
// The sky map's sunlight (box clouds) with the shadow of the cloud layer worked in, for the ground's own lighting.
// (Anything that lights itself this way is not darkened again by airBetween.)
var<private> skyShadeDone : bool = false;
// (and the cloud layer's shadow alone, as cloudSky last found it: under SHADE_FLOOR, down to STORM_FLOOR, only beneath
// a storm (see wgsl/clouds.js), where the sky map's sunlight is dimmed by smoke and steam too; the ground's gloom comes
// only where this one says a storm stands over it, where rain falls, or while the eye stands in a storm's gloom,
// painted.js)
var<private> layerShade : f32 = 1.0;
fn cloudSky(k : vec4f, world : vec3f) -> vec4f {
  skyShadeDone = true;
  let bo = -0.5 * F.map.x; let bs = 2.0 * F.map.x;
  let inBox = all(world.xz > vec2f(bo)) && all(world.xz < vec2f(bo + bs));
  layerShade = cloudShadow(world);
  return vec4f(k.x, select(1.0, k.y, inBox) * layerShade, k.z, k.w);
}
fn airBetween(col0 : vec3f, world : vec3f, view : vec3f, dist : f32) -> vec3f {
  var col = col0;
  if (F.fx.w > 0.0) { col = timeTint(col, world.xz); }
  // (plants, flowers, the figure: in a cloud's shadow the sun's share of their light is gone; in a storm's gloom (its
  // shadow under SHADE_FLOOR, see wgsl/clouds.js STORM_FLOOR) most of the sky's too, as the land's (painted.js))
  // (a fair heap's shade at 0.38 of the light, not 0.48 as until build 1064: as dark as the land's under it, painted.js)
  if (!skyShadeDone) { let s = cloudShadowQuick(world); col *= mix(mix(0.38, 0.18, 1.0 - smoothstep(0.08, 0.34, s)), 1.0, s); }
  col = hazeOver(col, world, view, dist);
  col = cloudsOver(col, world, dist);
  return fogBanks(col, view, dist);
}
// The same, for one who has read the clouds between already (cb: cloudsBetween(world, dist), the very call airBetween
// makes): a tree's every corner asked the clouds' picture twice, four to eight reads each time (plants.js).
fn airBetweenWith(col0 : vec3f, world : vec3f, view : vec3f, dist : f32, cb : vec4f) -> vec3f {
  var col = col0;
  if (F.fx.w > 0.0) { col = timeTint(col, world.xz); }
  if (!skyShadeDone) { let s = cloudShadowQuick(world); col *= mix(mix(0.38, 0.18, 1.0 - smoothstep(0.08, 0.34, s)), 1.0, s); }
  col = hazeOver(col, world, view, dist);
  col = col * (1.0 - cb.a) + cb.rgb;
  return fogBanks(col, view, dist);
}
// airBetween of black (zero) and of white (one) at one point, from one set of reads: what lies between is the same for
// both. For what is coloured pixel by pixel and takes from its corners only how much of a colour the air leaves and
// what it adds (the trees from afar: two airBetween calls at every corner were ten to eighteen reads, now five to nine).
struct AirPair { zero : vec3f, one : vec3f }
fn airBetweenPair(world : vec3f, view : vec3f, dist : f32) -> AirPair {
  return airPairWithLayer(world,view,dist,cloudsBetween(world,dist));
}
fn airPairWithLayer(world : vec3f, view : vec3f, dist : f32, cb:vec4f) -> AirPair {
  var c0 = vec3f(0.0); var c1 = vec3f(1.0);
  if (F.fx.w > 0.0) { c0 = timeTint(c0, world.xz); c1 = timeTint(c1, world.xz); }
  if (!skyShadeDone) { let s = cloudShadowQuick(world); let k = mix(mix(0.38, 0.18, 1.0 - smoothstep(0.08, 0.34, s)), 1.0, s); c0 *= k; c1 *= k; }
  c0 = hazeOver(c0, world, view, dist); c1 = hazeOver(c1, world, view, dist);
  c0 = c0 * (1.0 - cb.a) + cb.rgb; c1 = c1 * (1.0 - cb.a) + cb.rgb;
  return AirPair(fogBanks(c0, view, dist), fogBanks(c1, view, dist));
}
// The length of the stretch ta..tb of a line of sight that lies in a round bank of fog (seen from above), each metre
// counted by how thick the bank is there: 1 in its middle, falling to nothing at its rim as 1 - (distance from the
// middle / radius)^2. oc: where the line starts, from the bank's middle; d: its direction (both on the ground);
// a: dot(d, d). A line that misses the bank gets 0. (No branches; the cubes' difference is taken as a product, which
// keeps its digits where the line is nearly upright and the two are huge.)
fn bankPath(oc : vec2f, d : vec2f, a : f32, r : f32, ta : f32, tb : f32) -> f32 {
  let r2 = max(r * r, 1.0); let b = dot(oc, d); let c = dot(oc, oc);
  let sq = sqrt(max(b * b - a * (c - r2), 0.0));
  let t0 = clamp((-b - sq) / a, ta, tb); let t1 = clamp((-b + sq) / a, ta, tb);
  let tc = -b / a; let e0 = t0 - tc; let e1 = t1 - tc;
  return max((t1 - t0) * (1.0 - (max(c - b * b / a, 0.0) + a * (e1 * e1 + e1 * e0 + e0 * e0) / 3.0) / r2), 0.0);
}
// Fog the mist power has laid: banks lying on the ground about fifteen metres deep. How much of the way from the eye
// to a point runs through each bank (its round shape seen from above, and only the part low enough) dims what is
// behind it to the fog's own colour, lit by the sun and the sky.
fn fogBanks(col : vec3f, view : vec3f, dist : f32) -> vec3f {
  if (F.fx.z <= 0.0) { return col; }
  let ro = F.cam.xyz; let rd = -view;
  var tau = 0.0; var tauS = 0.0;
  for (var i = 0; i < 8; i++) {
    let f = F.fogs[i]; if (f.w <= 0.0) { continue; }
    let oc = ro.xz - f.xy; let a = max(dot(rd.xz, rd.xz), 1e-5); let b = dot(oc, rd.xz); let c = dot(oc, oc) - f.z * f.z;
    let disc = b * b - a * c; if (disc <= 0.0) { continue; }
    let sq = sqrt(disc); let t0 = max((-b - sq) / a, 0.0); let t1 = min((-b + sq) / a, dist);
    if (t1 <= t0) { continue; }
    // a puff on the ground is a bank about fifteen metres deep; one the lift has carried up is a cloud with a floor
    // (a puff of steam carries ${STEAM_TAG} on its floor: main.js)
    let fy = F.fogY[i / 4][i % 4]; let isSteam = step(${STEAM_TAG / 2}.0, fy);
    let floor = fy - ${STEAM_TAG}.0 * isSteam;
    let ymid = ro.y + rd.y * 0.5 * (t0 + t1) - floor;
    // thickest in its middle, thinning to nothing at its rim (so that it has no hard edge): the thickness
    // 1 - (distance from the middle / radius)^2, summed along the part of the ray inside it
    let tc = -b / a; let r2 = f.z * f.z; let h2 = max(dot(oc, oc) - b * b / a, 0.0);
    let e0 = t0 - tc; let e1 = t1 - tc;
    let along = (1.0 - h2 / r2) * (t1 - t0) - a * (e1 * e1 * e1 - e0 * e0 * e0) / (3.0 * r2);
    let tp = max(along, 0.0) * f.w * 0.22 * (1.0 - smoothstep(6.0, 20.0, ymid)) * smoothstep(-10.0, -2.0, ymid);
    tau += tp; tauS += tp * isSteam;
  }
  // Mist over a wide area (F.mist): a blanket of fog some tens of metres deep that follows the ground. The line of
  // sight is taken to come down evenly from the eye's height over the ground to the ground where it ends, so the fog
  // fills its last part (all of it when the eye is in the fog). Each bank is round, level over its middle and thinning
  // over its rim (a plain round bank made K times thicker, less K - 1 times the bank inside which that would pass
  // level); a clearing is a round bank taken out again.
  if (F.mist[0].w > 0.0) {
    // (a line of sight that climbs leaves the fog once it has risen past the fog's top over the eye, F.mist[5].z, .w:
    // so a far ridge seen through a bank is hazed as the sky above it is, not cut out white; the sky's own line ends so)
    // (and from above the fog, a line coming down enters it no sooner than it has sunk to the fog's top, F.mist[6].y,
    // .z: a flyer, a bird or smoke over a fogged valley is not fogged as if it stood on the ground. Each start is kept
    // at most its end: clamp with its low end over its high end is not the same on every GPU)
    let a = max(dot(rd.xz, rd.xz), 1e-5); let k = F.mist[2];
    let up = 1.0 / max(rd.y, 0.02); let down = 1.0 / max(-rd.y, 1e-3);
    let ta0 = max(F.mist[5].x * dist, select(0.0, (ro.y - F.mist[6].y) * down, rd.y < 0.0));
    let tb0 = max(F.mist[5].y * dist, select(0.0, (ro.y - F.mist[6].z) * down, rd.y < 0.0));
    let ea = select(dist, min(dist, max(F.mist[5].z, 0.0) * up), rd.y > 0.0); let eb = select(dist, min(dist, max(F.mist[5].w, 0.0) * up), rd.y > 0.0);
    let ta = min(ta0, ea); let tb = min(tb0, eb);
    let o0 = ro.xz - F.mist[0].xy; let o1 = ro.xz - F.mist[1].xy;
    // (the level part only where a bank has one: K is 1 for the whole map's, and that part would be worked out only to
    // be multiplied by nought. K comes from the uniforms, so the test is the same for every pixel)
    var w0 = k.x * bankPath(o0, rd.xz, a, F.mist[0].z, ta, ea);
    if (k.x > 1.0) { w0 -= (k.x - 1.0) * bankPath(o0, rd.xz, a, k.y, ta, ea); }
    var wide = w0 * F.mist[0].w;
    if (F.mist[1].w > 0.0) {
      var w1 = k.z * bankPath(o1, rd.xz, a, F.mist[1].z, tb, eb);
      if (k.z > 1.0) { w1 -= (k.z - 1.0) * bankPath(o1, rd.xz, a, k.w, tb, eb); }
      wide += w1 * F.mist[1].w;
    }
    if (F.mist[3].w + F.mist[4].w > 0.0) {
      let tc = min(ta, tb); let ec = max(ea, eb);   // (a clearing may lie in either bank: the widest stretch of the two)
      wide -= bankPath(ro.xz - F.mist[3].xy, rd.xz, a, F.mist[3].z, tc, ec) * F.mist[3].w + bankPath(ro.xz - F.mist[4].xy, rd.xz, a, F.mist[4].z, tc, ec) * F.mist[4].w;
    }
    tau += max(wide, 0.0);
  }
  let dynFog = dynLightsFill(ro + rd * min(dist * 0.5, 45.0)) * 0.65;
  let fogC = F.sunColor.rgb * F.sunColor.a * 0.30 + F.skyHorizon.rgb * 0.55 + F.skyTop.rgb * 0.15 + dynFog;
  // (steam is white as a cloud is, a touch cool, as bright as the mist would be: in the mist's colour, which takes the
  // horizon's, it stood tan over a desert pond (round 2, team B's notes))
  let steamC = vec3f(dot(fogC, vec3f(0.30, 0.59, 0.11))) * vec3f(1.04, 1.06, 1.10) + dynFog * 0.5;
  return mix(mix(fogC, steamC, tauS / max(tau, 1e-5)), col, exp(-tau));
}
`;
