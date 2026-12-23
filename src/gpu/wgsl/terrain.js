import { FRAME, FIELD_READ, SKY, MARK, DITHER } from './common.js';
import { GRID, LOD_WGSL } from '../terrainlod.js';
import { CLOUD_SAMPLE } from './clouds.js';
import { twilight, nightAir, lantern, clearLight, softCloud } from '../../core/mobile.js';

// The ground and the water on it are one surface, drawn plainly: grey land, and each material in its own flat
// colour so the physics can be seen. Shading is from the true shape of the triangles (no normal maps yet).
export const TERRAIN = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;        // height of the solid surface: ground + sand + snow + ice (32-bit, read by hand)
@group(1) @binding(1) var tD : texture_2d<f32>;        // water depth (32-bit, read by hand)
@group(1) @binding(2) var tL : texture_2d<f32>;        // sand, snow, leaves, ash (depths, m)
@group(1) @binding(10) var tV : texture_2d<f32>;       // water velocity x, z, ice, depth
@group(1) @binding(3) var tS : texture_2d<f32>;        // wetness, temperature, fuel, fire
@group(1) @binding(4) var tX : texture_2d<f32>;        // char, canopy, glass, embers
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tK : texture_2d<f32>;        // sky map: rain, sunlight reaching the ground, cloud, smoke
@group(1) @binding(8) var tFi : texture_2d<f32>;       // the fine window: trodden, ripple height, ripple speed, brushed
@group(1) @binding(9) var sRep : sampler;
@group(1) @binding(16) var tE : texture_2d<f32>;       // marks: cracked 0..1, pressed down (m), flattened 0..1
${FIELD_READ}
${LOD_WGSL}
${SKY}
${MARK}
${CLOUD_SAMPLE}

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) water : f32,        // water depth at this vertex
}

fn surfaceAt(xz : vec2f) -> vec2f {     // x: height of the top surface, y: water depth
  let depth = fieldBilinear(tD, xz).r;
  return vec2f(fieldBilinear(tH, xz).r + depth, depth);
}

@vertex fn vs(@location(0) grid : vec2f, @location(1) inst : vec4f) -> VOut {
  var xz = inst.xy + grid * inst.z;
  // slide the in-between vertices onto the coarser grid as this level reaches the end of its range
  let k = lodMorph(grid, inst, xz);
  xz -= fract(grid * 0.5) * 2.0 * inst.z * k;
  let s = surfaceAt(xz);
  var o : VOut;
  o.world = vec3f(xz.x, s.x, xz.y);
  o.water = s.y;
  o.pos = toClip(o.world);
  // (cloud and smoke in front of the ground come from the clouds' picture, in airBetween)
  return o;
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  if (n.y < 0.0) { n = -n; }
  let xz = v.world.xz;
  // near the player: footprints and ripples from the fine window tilt the surface a little
  let fuv = xz / F.fine.x;
  let near = 1.0 - smoothstep(0.36, 0.47, max(abs(xz.x - F.fine.y), abs(xz.y - F.fine.z)) / F.fine.x);
  var tread = 0.0;
  if (near > 0.0) {
    let e = 0.25 / F.fine.x;
    let f0 = textureSampleLevel(tFi, sRep, fuv, 0.0);
    let fx = textureSampleLevel(tFi, sRep, fuv + vec2f(e, 0.0), 0.0);
    let fz = textureSampleLevel(tFi, sRep, fuv + vec2f(0.0, e), 0.0);
    tread = f0.x * near;
    let d = vec2f(fx.x - f0.x, fz.x - f0.x) * -0.5 + vec2f(fx.y - f0.y, fz.y - f0.y) * 5.0;
    n = normalize(n + vec3f(-d.x, 0.0, -d.y) * near);
  }
  let uv = xz / F.map.x;
  let L = textureSampleLevel(tL, sLin, uv, 0.0);
  let Vw = textureSampleLevel(tV, sLin, uv, 0.0);
  let W = vec4f(Vw.w, Vw.x, Vw.y, Vw.z);                 // depth, velocity x, velocity z, ice
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);

  // what is on top, from the ground up
  var c = vec3f(0.36, 0.37, 0.39);                                   // bare grey ground
  // a measuring grid on the test ground: a line every 12 m, a bolder one every 96 m
  let gw = fwidth(xz);
  let g12 = abs(fract(xz / 12.0 + 0.5) - 0.5) * 12.0 / max(gw, vec2f(1e-4));
  let g96 = abs(fract(xz / 96.0 + 0.5) - 0.5) * 96.0 / max(gw, vec2f(1e-4));
  let fade12 = clamp(1.0 - max(gw.x, gw.y) / 3.0, 0.0, 1.0);
  let fade96 = clamp(1.0 - max(gw.x, gw.y) / 24.0, 0.0, 1.0);
  c *= 1.0 - 0.16 * fade12 * (1.0 - clamp(min(g12.x, g12.y), 0.0, 1.0)) - 0.22 * fade96 * (1.0 - clamp(min(g96.x, g96.y) * 0.6, 0.0, 1.0));
  let E = textureSampleLevel(tE, sLin, uv, 0.0);
  c *= 1.0 - 0.4 * clamp(E.x, 0.0, 1.0) - 0.15 * clamp(E.y * 0.6, 0.0, 1.0);     // cracked and pressed by heavy gravity
  c = mix(c, vec3f(0.42, 0.43, 0.30), clamp(S.z, 0.0, 1.0) * 0.8);   // dry grass and other fuel
  c = mix(c, vec3f(0.07, 0.065, 0.06), clamp(X.x, 0.0, 1.0));        // char
  c = mix(c, vec3f(0.80, 0.66, 0.42), smoothstep(0.0, 0.25, L.x));   // sand
  c = mix(c, vec3f(0.35, 0.62, 0.58), clamp(X.z, 0.0, 1.0) * smoothstep(0.0, 0.1, L.x));   // glass
  c = mix(c, vec3f(0.62, 0.30, 0.10), smoothstep(0.0, 0.04, L.z));   // fallen leaves
  c = mix(c, vec3f(0.30, 0.29, 0.28), smoothstep(0.0, 0.03, L.w));   // ash
  c = mix(c, vec3f(0.93, 0.95, 0.98), smoothstep(0.0, 0.12, L.y));   // snow
  c *= 1.0 - 0.3 * tread * clamp((L.x + L.y) * 8.0 + S.x, 0.0, 1.0);  // footprints show in sand, snow and wet ground
  c *= 1.0 - 0.45 * clamp(S.x, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.1, L.y));   // wet is darker
  c = mix(c, vec3f(0.72, 0.86, 0.94), smoothstep(0.0, 0.08, W.a));   // ice

  let skyMap = cloudSky(textureSampleLevel(tK, sLin, xz / (2.0 * F.map.x) + 0.25, 0.0), v.world);
  let sun = max(dot(n, F.sunDir.xyz), 0.0) * (0.3 + 0.7 * skyMap.y);        // clouds cast shadows
  let sky = 0.5 + 0.5 * n.y;
  let skyGrey = mix(F.skyTop.rgb, vec3f(dot(F.skyTop.rgb, vec3f(0.33))), 0.55) * 1.5;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), skyGrey, sky) * 0.55);

  // water: deeper is bluer and darker; the sky shows on it at a glancing angle
  let view = normalize(F.cam.xyz - v.world);
  if (W.r > 0.002) {
    let depth = W.r;
    let through = exp(-depth * vec3f(0.9, 0.35, 0.22));
    var wc = col * through + vec3f(0.02, 0.10, 0.14) * (1.0 - through.b) * (0.4 + 0.6 * sun);
    let fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
    let refl = skyColor(reflect(-view, n));
    wc = mix(wc, refl, fres);
    let speed = length(W.yz);
    wc += vec3f(0.9) * smoothstep(1.5, 5.0, speed) * 0.35;           // fast water shows white
    col = mix(col, wc, smoothstep(0.002, 0.03, depth));
  }
  // fire glows (orange-red, as wgsl/painted.js: (4.0, 1.3, 0.25) until round 2, a flat yellow-white sheet)
  col += vec3f(2.8, 0.7, 0.1) * clamp(S.w, 0.0, 2.0) * 0.9;
  col += vec3f(1.2, 0.25, 0.05) * smoothstep(250.0, 900.0, S.y) * 0.6;   // hot ground
  col += vec3f(2.6, 2.0, 1.1) * smoothstep(2500.0, 9000.0, S.y);         // white-hot ground (the fire power held at full: sim.js, the heat's ceiling)

  // air in between, and the clouds
  let dist = distance(F.cam.xyz, v.world);
  col = airBetween(col, v.world, view, dist);
  let mark = groundMark(xz, gw.x + gw.y);
  col = mix(col, mark.rgb, mark.a);
  return vec4f(col, 1.0);
}
`;

export function skyPass(scattering=false,edgeLight=false){return /* wgsl */`
${FRAME}
${SKY}
${DITHER}
${scattering?'@group(1) @binding(0) var tAtmos:texture_3d<f32>;':''}
${edgeLight ? `@group(1) @binding(1) var tBillow:texture_3d<f32>;
@group(1) @binding(2) var sBillow:sampler;
// Carry the smaller lobes within the footprint of the cloud march. Use
// the existing v4 density and gradient volume. Directions stay fixed
// through camera turns and the offset follows the same moving air.
fn billows(c:vec4f,dir:vec3f) -> vec4f {
  let a=clamp(1.-c.a,0.,1.);
  if(a<.005 || dir.y < -.04){return c;}
  let wind=F.cam.xz+F.world.xy-F.sky[2].xy;
  ${clearLight ? `// Match the repeat of the 32 km wind offset. Keep the two scales
  // attached to the same drifting volume through camera and window moves.
  let strength=clearDay()*smoothstep(-.025,.08,dir.y);
  if(strength<.001){return c;}
  let p=dir*1.94+vec3f(wind.x,F.cam.y,wind.y)/1024.;
  let body=textureSampleLevel(tBillow,sBillow,p,.45);
  let folds=textureSampleLevel(tBillow,sBillow,p.zxy*2.+vec3f(.31,.57,.15),.88);
  // Vary the boundary at full image resolution without creating a new
  // cloud where the volume is empty or punching holes in an opaque core.
  let rim=a*(1.-a);
  let density=clamp((body.r-.49)*4.12+(folds.r-.5)*2.32,-1.05,1.05);
  let edge=a+rim*(density-.09);
  let alpha=mix(a,smoothstep(.055,.91,edge),.89*strength);
  let slope=.72*(1.-2.*body.gba)+.28*(1.-2.*folds.bag);
  let lightSide=clamp(dot(slope,F.sunDir.xyz)*1.25+.17*density,-.45,.36);
  let radiance=dot(c.rgb,vec3f(.25,.65,.10))/a;
  let shade=1.-smoothstep(.57,3.25,radiance);
  let belly=(1.-smoothstep(.02,.6,dir.y))*a;
  let forward=max(dot(dir,F.sunDir.xyz),0.);
  let silver=rim*(.31+.95*forward*forward*forward);
  ${softCloud ? `// Shade a fold by its brightness and cool it only slightly. Taking red and
  // green away on their own left the folds of low heaps navy blue, darker
  // than the sky behind them: a cloud's dark side is grey, lit by its own.
  let value=1.+lightSide*(1.-.45*shade)+silver-.10*shade-.20*belly;
  let cool=mix(vec3f(1.),vec3f(.94,.98,1.035),clamp(.6*shade+.6*belly,0.,1.));
  let source=cool*max(value,.62);` :
  'let source=vec3f(1.+lightSide+silver)-shade*vec3f(.20,.105,.025)-belly*vec3f(.43,.31,.16);'}
  let tint=mix(vec3f(1.),max(source,vec3f(.18))/(1.+.21*max(radiance-1.85,0.)),strength);
  return vec4f(c.rgb*(alpha/a)*tint,1.-alpha);` : `
  let p=dir*3.36+vec3f(wind.x,F.cam.y,wind.y)/512.;
  let b=textureSampleLevel(tBillow,sBillow,p,1.);
  let k=smoothstep(-.04,.16,dir.y)*(1.-.48*F.skyTop.w);
  let rim=a*(1.-a);
  let density=clamp((b.r-.49)*3.1,-.72,.72);
  let opacity=mix(a,smoothstep(.035,.945,a+rim*density),k*.85);
  let face=dot(1.-2.*b.gba,F.sunDir.xyz);
  let glint=clamp(face*.49+.083*density,-.19,.21);
  let luma=dot(c.rgb,vec3f(.27,.62,.11))/a;
  let shadow=1.-smoothstep(.77,1.84,luma);
  let light=1.+k*(glint*(.86+.5*rim)+.36*rim-.026-shadow*vec3f(.147,.085,.018));
  return vec4f(c.rgb*(opacity/a)*light,1.-opacity);`}
}` : ''}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);          // depth 0 = the far end (reversed depth)
}
// Time bent over a wide area: the sky takes its look too, as the land in it does (timeTint in common.js: slowed cold
// and pale, sped up warm, turned back like an old photograph, stopped almost grey). F.mist[6].x: which, and how
// strongly as the part after the point.
fn timeSky(col : vec3f) -> vec3f {
  let w = F.mist[6].x;
  if (w <= 0.0) { return col; }
  let what = i32(floor(w)); let shown = fract(w);
  let grey = vec3f(dot(col, vec3f(0.30, 0.59, 0.11)));
  if (what == 1) { return mix(col, grey * vec3f(0.80, 0.94, 1.20), shown * 0.6); }
  if (what == 2) { return mix(col, col * vec3f(1.20, 1.04, 0.76), shown * 0.6); }
  if (what == 3) { return mix(col, grey * vec3f(1.16, 0.96, 0.70), shown * 0.75); }
  return mix(col, grey * vec3f(0.92, 0.96, 1.06), min(shown * 1.4, 0.9));
}
// A direction fixed in the world stays on the same star as the eye turns.
// Stereographic coordinates have no wrap seam above the horizon. The
// footprint follows the pixel angle so distant pinpricks don't blink.
${twilight?`
fn nightSky(rd:vec3f)->vec3f {
  ${lantern?`let zone=localSkyAt(F.cam.xz)*smoothstep(-0.05,0.45,rd.y)*0.72;
  let amount=mix(F.sunDir.w,select(1.,0.,zone>0.),abs(zone));
  if(amount<=0. && zone==0.){return skyColor(rd);}`:`
  let amount=F.sunDir.w;
  if(amount<=0.){return skyColor(rd);}
  `}
  let night=smoothstep(.65,1.,amount);
  let s=clamp(dot(rd,F.sunDir.xyz),0.,1.);
  let radius=${nightAir?'.033':'.025'};
  let r2=2.*(1.-s)/(radius*radius);
  let pixel=max(.02,F.misc.w/radius);
  var light=skyBase(rd)*(.95-${nightAir?'.35':'.19'}*night);
  ${lantern?`if(zone!=0.){
    let blue=mix(vec3f(.735,.854,.978),vec3f(.064,.235,.627),sqrt(max(0.,rd.y)));
    let dark=mix(vec3f(.108,.13,.209),vec3f(.017,.036,.095),sqrt(max(0.,rd.y)));
    light=mix(light,select(dark,blue,zone>0.),abs(zone));
  }`:''}
  ${scattering?`// One sample in the existing sky draw. Ground haze and
  // portal views keep their original projection.
  if(amount>.28 && rd.y>0.){
    let h=normalize(rd.xz+vec2f(.00001));
    let sun=normalize(F.sunDir.xz+vec2f(.00001));
    let az=acos(clamp(dot(h,sun),-1.,1.))*.318309886;
    let phase=clamp((amount-.65)/.35,0.,1.);
    let uvw=(vec3f(az,sqrt(rd.y),phase)*vec3f(79.,47.,16.)+.5)/vec3f(80.,48.,17.);
    let a=textureSampleLevel(tAtmos,sSkyPic,uvw,0.);
    let lit=a.rgb*a.rgb*(1.-.58*F.skyTop.w);
    let mixIn=smoothstep(.28,.65,amount)*smoothstep(0.,.105,rd.y);
    light=mix(light,lit,mixIn*(.54+.14*night));
  }`:''}
  if(night<1.){
    let disc=1.-smoothstep(.75,1.,(1.-s)/.00018);
    // The solar disc must set before the moon fills in at this bearing.
    light+=F.sunColor.rgb*(disc*24.+pow(s,900.)*1.35)*${scattering?'(1.-smoothstep(.65,.762,amount))':'(1.-night)'};
  }
  if(night>0.){
    let halo=${nightAir?'.58/(1.+r2*.24)+.052/(1.+r2*.006)':'.34/(1.+r2*.11)+.038/(1.+r2*.002)'};
    light+=vec3f(.52,.72,1.)*halo*night;
    if(r2<1.+3.*pixel){
      let right=normalize(vec3f(-F.sunDir.z,0.,F.sunDir.x));
      let uv=vec2f(dot(rd,right),dot(rd,cross(right,F.sunDir.xyz)))/radius;
      let face=normalize(vec3f(uv,sqrt(max(.001,1.-r2))));
      let side=dot(face,vec3f(${nightAir?'-.54,.23,.81':'-.79,.29,.54'}));
      ${scattering?`// Large dark plains on the light side and a faint earthlit limb.
      // The disc spans about 30 pixels on a phone. Fade fine relief
      // with the angular pixel size to avoid a sparkling terminator.
      let sharp=1.-smoothstep(.055,.144,pixel);
      let crest=sin(13.*uv.x+18.*uv.y+1.85*sin(13.*uv.y));
      let ripple=.55*crest+.45*sin(17.*uv.x-12.*uv.y+1.7*crest);
      let shape=uv+.035*vec2f(sin(11.*uv.y),sin(15.*uv.x))+.041*sharp*ripple;
      let mare=min(length((shape-vec2f(-.32,.31))*vec2f(2.6,3.45)),
                   length((shape-vec2f(-.54,-.09))*vec2f(4.3,2.55)));
      let east=min(length((shape-vec2f(.105,.02))*vec2f(3.9,4.8)),
                   length((shape-vec2f(.33,.235))*vec2f(5.,4.4)));
      let edge=.14+3.*pixel;
      let basin=1.-smoothstep(1.-edge,1.+edge,min(mare,east));
      let rim=length(uv-vec2f(-.07,-.525));
      let crater=smoothstep(.095,.18,rim)*(1.-smoothstep(.19,.265,rim));
      let albedo=1.-.56*basin+.115*sharp*ripple+.24*crater;
      let earth=vec3f(.095,.147,.246)*(.74+.32*albedo);
      let halfLight=smoothstep(-pixel,.25+pixel,side);
      let lit=earth+vec3f(1.08,1.04,.98)*albedo*(1.17+1.26*max(0.,side))*halfLight;`:
      `let maria=.88+.065*sin(7.*uv.x+sin(5.*uv.y))*cos(9.*uv.y);
      let lit=vec3f(1.02,1.07,1.16)*maria*(.13+3.4*smoothstep(-.08,.44,side));`}
      let phaseLight=${scattering?'smoothstep(.752,.95,amount)':'night'};
      light=mix(light,lit,phaseLight*(1.-smoothstep(1.-1.8*pixel,1.+1.8*pixel,r2)));
    }
  }
  if(rd.y>.025 && r2>2.){
    let uv=rd.xz*(${nightAir?'56.':'38.'}/(1.+rd.y));
    let id=vec2u(vec2i(floor(uv))+vec2i(64));
    var h=id.x*124914721u+id.y*29943829u;
    h=(h^(h>>16u))*2246822519u;h^=h>>13u;
    let lane=1.-smoothstep(.04,.45,abs(dot(rd,vec3f(-.42,.46,.78))));
    let fade=smoothstep(.025,.38,rd.y)*amount*amount;
    if((h&255u)<u32(${nightAir?'18.+68.':'17.+34.'}*lane)){
      let p=fract(uv)-.5-(vec2f(f32((h>>8u)&255u),f32((h>>16u)&255u))/255.-.5)*.62;
      let w=clamp(F.misc.w*${nightAir?'47.':'28.'}/(1.+rd.y),.023,${nightAir?'.119':'.095'});
      let b=f32(h>>24u)/255.;
      ${nightAir?`let p2=dot(p,p)/(w*w);
      let star=.9/(1.+2.3*p2*p2)+.1/(1.+p2*.62);`:
      'let star=1.-smoothstep(0.,w*(1.2+.72*b),length(p));'}
      light+=mix(vec3f(.66,.81,1.),vec3f(1.,.85,.73),f32(h&4095u)/4095.)*star*(.15+1.2*b*b*b)*fade;
    }
    ${nightAir?`// A broad dust lane and wisps share a stationary frame
    // with the stars. They fade with elevation and cloud transmission.
    let along=dot(rd,vec3f(.74,.67,0.));
    let across=dot(rd,vec3f(-.42,.46,.78));
    let fold=across+.043*sin(9.*along)+.025*sin(47.*across+33.*along);
    let haze=1.-smoothstep(.03,.26,abs(fold));
    let veil=smoothstep(.0,.096,abs(fold+.015));
    let ribbon=lane*lane*(.4+.6*veil)*(.18+.82*haze);
    light+=vec3f(.042,.047,.089)*ribbon*fade;`:'light+=vec3f(.012,.014,.031)*lane*lane*fade;'}
  }
  return light;
}
`:''}
// The sky where nothing stands in front of it, and the clouds over it (from the clouds' picture).
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let dir = normalize(b.xyz / b.w - a.xyz / a.w);
  let uv = min(vec2f(v.ndc.x * 0.5 + 0.5, 0.5 - v.ndc.y * 0.5) * F.sky[0].xy, F.sky[0].zw);
  var cl = skyPicSmooth(uv, 0);
  // (the near heaps' outlines crisper, as over the land: cloudCrisp; where the cloud starts, how settled the history is
  // and how much of it moves on its own, from one plain read)
  let A = 1.0 - cl.a;
  if (A > 0.003) { let d = textureSampleLevel(tSkyPic, sSkyPic, uv, 1, 0.0); cl = cloudCrisp(cl, d.x / A * 1000.0, d); }
  // (mist over a wide area is a blanket on the ground: fogBanks ends a climbing line of sight at the fog's top itself,
  // so from inside the sky is hidden toward the horizon and thins out overhead, and the small puffs keep their 2500 m)
  ${edgeLight ? 'cl=billows(cl,dir);' : ''}
  cl=cloudTone(cl,dir.y);
  ${lantern?`let k=localSkyAt(F.cam.xz)*smoothstep(-0.05,0.45,dir.y)*0.72;
  if(k!=0.){cl=vec4f(localLit(cl.rgb,vec3f(.52,.57,.66)*(1.-cl.a),k,.75),cl.a);}`:''}
  ${nightAir?`// The lunar disc is occulted by the same column that
  // scatters its halo. Thin veils glow, dense banks absorb the light.
  if(F.sunDir.w>.65 && cl.a<.998){
    let separation=max(0.,1.-dot(dir,F.sunDir.xyz));
    let rim=(1.-cl.a)*(.21+.79*cl.a);
    let halo=.52/(1.+separation*220.)+.067/(1.+separation*37.);
    let silver=smoothstep(.65,1.,F.sunDir.w)*rim*halo;
    cl=vec4f(cl.rgb+vec3f(.76,.84,1.)*silver,cl.a);
  }`:''}
  ${edgeLight && clearLight ? `// Fine upper ice streaks ride a separate plane far above the
  // cumulus layer. Stretch existing volume detail along the upper wind.
  // Keep the wisps behind the 3D weather, with no per-frame random terms.
  var skyColour=${twilight?'nightSky':'skyColor'}(dir);
  let high=clearDay()*cl.a*smoothstep(.04,.23,dir.y);
  if(high>.035){
    let pos=F.world.xy+F.cam.xz-F.sky[2].xy+dir.xz*(max(1.,7600.-F.cam.y)/(dir.y+.16));
    // Patchy moisture bends and breaks up the high layer. Both spatial
    // periods divide the wind wrap, so a long flight stays continuous.
    let vapour=textureSampleLevel(tBillow,sBillow,vec3f(pos/16384.,.685),1.52).r;
    let jet=vec3f(pos.x/16384.,pos.y/4096.+.13*vapour,.37+.32*vapour);
    let ice=textureSampleLevel(tBillow,sBillow,jet,.84);
    let thin=smoothstep(.46,.86,ice.r)*smoothstep(.23,.69,vapour)*(.062+.072*ice.b);
    let sunlight=vec3f(1.48,1.59,1.82)+.25*max(dot(dir,F.sunDir.xyz),0.);
    skyColour=mix(skyColour,sunlight,thin*high);
  }
  let col=fogBanks(timeSky(skyColour*cl.a+cl.rgb),-dir,2500.);` :
  `let col = fogBanks(timeSky(${twilight?'nightSky':'skyColor'}(dir) * cl.a + cl.rgb), -dir, 2500.0);`}
  // (dithered against banding: the picture holds some six bits a channel, and a storm's grey sky showed them as
  // contours; picDitherHdr in common.js)
  return vec4f(col * picDitherHdr(v.pos.xy), 1.0);
}
`;
}
export const SKY_PASS=skyPass();
export { GRID };
