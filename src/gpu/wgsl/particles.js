import { FRAME, SKY } from './common.js';
import {fineDust,longDrift,clearLight} from '../../core/mobile.js';
import { particleSightline } from './powder.js';
import { scatter, meadow, wideLight, orbit, grains, packing, particleCarry, dense, swarm, surge, fastCast } from '../../core/mobile.js';
import { grainList, grainCollect, grainDraw, cardList, cardDetail, compactCards, markCard, limitOverlap, CARD_COMMAND } from './grain-draw.js';
import { PARTICLE_STRUCT, GLASS_GRIT, SAND_MOTION, PLANT_MOTION } from './sim.js';
// Draws every particle as a small card facing the eye (rain as a streak along its fall).
// One pipeline for all kinds: colours are multiplied by their alpha, so alpha 0 with colour means "glow".
// The look of each card (its colour, lit and seen through the air, its size and the way it faces) does not depend on
// which corner is drawn, so it is worked out once per particle (PARTICLE_LOOK, a compute pass after the clouds'
// picture of the frame and the particles' step) and left in a buffer of cards; the drawing only places the corners.
// In a whole-map storm the pool is full, and each of the four corners used to run the whole look: the kind's colour,
// the haze, the mist's banks and the clouds between (four and more texture reads).

// One particle's card, as the look leaves it for the drawing (PART_CARD_BYTES each, indexed like the particles):
// side: the card's half-width as a vector in the world (the way it faces, tumbles or streaks, times its size), and
// the shape the pixel stage cuts from it; rise: its half-height the same way, and 1 when it is not drawn at all (dead,
// faded out, or wholly behind cloud; the drawing then reads nothing else of it); color: its colour with the light and
// the air between it and the eye laid over (alpha 0: a glow, as above).
export const PART_CARD_BYTES = 48;
const PART_CARD = /* wgsl */`
struct PartCard { side : vec4f, rise : vec4f, color : vec4f }
`;

export function particleLookShader(hasFx = false, fluidV2 = false) {
return /* wgsl */`
${FRAME}
${PARTICLE_STRUCT}
${SKY}
${PART_CARD}
${particleSightline}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
@group(1) @binding(1) var<storage, read_write> cards : array<PartCard>;
${grains ? grainList : ''}
${dense ? cardList : ''}
${swarm?`fn inWhirl(pos:vec2f,col:vec4f)->bool {
  let d=pos-col.xy;
  return col.w>1. && dot(d,d)<2.4*col.z*col.z;
}`:''}
// How far a particle moves in a frame where it is, against everywhere else: under 1 in the Time power's slowed or
// stopped bubbles (there it hangs in the air with its speed kept, so its streak must shrink with it).
fn paceAt(xz : vec2f) -> f32 {
  var p = 1.0;
  for (var i = 0; i < 4; i++) {
    let t = F.times[i]; if (t.w <= 0.0) { continue; }
    let d = distance(xz, t.xy) / max(t.z, 0.5);
    let what = i32(floor(t.w));
    if (d < 1.0 && (what == 1 || what == 4)) { p *= 1.0 - fract(t.w) * (1.0 - smoothstep(0.6, 1.0, d)); }
  }
  return clamp(p, 0.0, 1.0);
}
${dense?'fn prepareCard(ii:u32){':`@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid : vec3u) {
  let ii = gid.x;`}
  if (ii >= arrayLength(&parts)) { return; }
  ${particleCarry?`var pt=parts[ii];
  let carried=pt.life>=16.;
  if(carried){pt.life-=16.;}`:'let pt=parts[ii]; let carried=false;'}
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  ${fastCast?`// Before projection, reject only ranks guaranteed to miss
  // even the largest near-camera budget. Incoming streams stay intact.
  if(carried && (kind<=3 || kind==11 || kind==14 || kind==15) && fract(f32(ii)*.41421356)*f32(particleCounts[0])*(1.-.32*F.misc.z)>5610.){return;}`:''}
  let hidden = vec4f(0.0, 0.0, 0.0, 1.0);
  if (pt.life <= 0.0 || kind < 1) { cards[ii].rise = hidden; return; }
  let centre = toClip(pt.pos);
  ${scatter ? `// Leave generous margins for billboards, streaks and steam.
  // A bent lane may pull a corner back into the frame.
  if (F.worldx[3].w <= 0.0) {
    let cloudlet = kind == 9 || kind == 10 || kind > 15;
    let margin = select(0.29,0.68,cloudlet) * max(0.0,centre.w) * max(1.0,F.viewport.y*F.viewport.z);
    if (centre.w <= 0.0 || max(abs(centre.x),abs(centre.y)) > centre.w+margin) {
      cards[ii].rise=hidden; return;
    }
  }` : ''}
  ${dense ? cardDetail : ''}
  ${surge?'let dune=kind==1 && own>=.85 && own<.9;':''}
  var col = vec4f(1.0); var shape = 0.0; var lit = 1.0; var fxPhase = 0.0;
  var fade = smoothstep(0.0, 0.4, pt.life);
  switch kind {
    case 1 { col = vec4f(F.pal[11].rgb, 0.55); shape = 4.0;              // (dust is the colour of the place's storms)
             ${SAND_MOTION ? `// A mix of darker grains and sun-catching flecks, stable for the life of each grain.
             col = vec4f(col.rgb * (0.48 + 1.22 * fract(own * 23.0)), 0.68);` : ''}
             ${surge?`// A patch averages many grains. Leave the bright and dark
             // accents on the individual specks around its edges.
             if(dune && tuft){col=vec4f(F.pal[11].rgb,.68);}`:''}
             // glass grit (broken glass the wind carries, sim.js GLASS_GRIT): clear sea-green flakes, tumbling, each
             // flashing white now and then as a face turns to the sun
             if (own > ${GLASS_GRIT}) {
               let tw = pow(max(sin(F.cam.w * (7.0 + own * 40.0) + own * 300.0), 0.0), 12.0);
               col = vec4f(mix(vec3f(0.36, 0.78, 0.70), vec3f(0.62, 0.95, 0.90), fract(own * 37.0)) * (1.0 + 3.5 * tw) + vec3f(1.6) * tw, 0.85); shape = 1.0;
             } }
    case 2 { col = vec4f(0.92, 0.94, 0.97, 0.85);
      ${packing ? `// The rotating snow's tangent and latitude give a soft
      // normal without a density lookup. Keep some blue sky in shadow.
      if ((pt.life>9. && pt.life<11.) || carried) {
        let up=grainLatitude(own);
        let n=vec3f(pt.vel.z,0.,-pt.vel.x)/max(.06,length(pt.vel.xz))*sqrt(max(0.,1.-up*up))+vec3f(0.,up,0.);
        let sun=clamp(.45+.61*dot(n,F.sunDir.xyz),0.,1.);
        col=vec4f(mix(vec3f(.39,.57,.81),vec3f(1.,.985,.94),sun),.97);
      }` : ''} }
    case 3 { shape = 1.0;
             // (the place gives the leaves their colour: autumn reds and golds in a forest, green and straw from palms)
             col = vec4f(mix(F.leaf.rgb, mix(mix(vec3f(0.80, 0.28, 0.06), vec3f(0.90, 0.62, 0.10), fract(own * 7.3)), vec3f(0.55, 0.16, 0.05), step(0.7, own)), F.leaf.a) * (0.75 + 0.5 * fract(own * 3.1)), 1.0); }
    case 4 { col = vec4f(0.55, 0.62, 0.72, 0.38); shape = 2.0; }
    case 5 { col = vec4f(1.6, 0.34, 0.03, 0.0); lit = 0.0; }
    case 6 { col = vec4f(0.85, 0.88, 0.92, 0.30); }
    case 7 { col = vec4f(0.30, 0.52, 0.66, 0.75); shape = 3.0; }
    // a flame is a plain small glow: yellow when new, orange, then red as it dies (many together make the fire)
    // (round 2: yellow-white (2.0, 1.0, 0.22) new and 0.16 of it until then: a crowd of them added up to one flat
    // yellow-white sheet over a grass fire. Now orange-yellow new and 0.13 of it, so that the crowd reads orange with
    // a yellow heart where it is thickest)
    case 8 { let age = clamp(pt.life / 0.8, 0.0, 1.0);
             col = vec4f(mix(mix(vec3f(0.95, 0.10, 0.008), vec3f(1.7, 0.45, 0.04), smoothstep(0.1, 0.45, age)), vec3f(1.95, 0.78, 0.15), smoothstep(0.55, 0.98, age)) * 0.13, 0.0); lit = 0.0;
             fade = smoothstep(0.0, 0.15, pt.life); }
    // smoke: a grass or brush fire's is white to grey (it is mostly steam and fine ash); only a crown fire's, where whole
    // trees burn, is dark (its own number, 0.5 and over; sim.js PARTICLES). (Near black for every fire until round 2:
    // (0.05, 0.05, 0.055) read as black blobs over a grass fire.)
    case 9 { col = select(vec4f(0.56, 0.56, 0.55, 0.42), vec4f(0.17, 0.16, 0.16, 0.45), own >= 0.5);
             col = vec4f(col.rgb * (0.9 + 0.2 * fract(own * 7.7)), col.a); }
    // a petal: one of the place's three flower colours (its own number says which), a little lighter or darker each
    case 11 { shape = 5.0; let ci = i32(floor(own * 6.0)); let r = fract(own * 6.0);
              var pc = F.flora[min(ci, 2)].rgb;
              if (ci == 3) { pc = vec3f(0.95, 0.96, 0.98); shape = 6.0; }            // a dandelion's seed: a tuft of white down
              else if (ci == 4) { pc = vec3f(0.99, 0.99, 0.96); }                    // a daisy's petal
              else if (ci >= 5) { pc = vec3f(1.0, 0.76, 0.06); }                     // a sunflower's
              col = vec4f(pc * (0.82 + 0.36 * fract(r * 7.3)), select(1.0, 0.85, ci == 3)); }
    // a spark of a bolt (blue-white), a mote of bloom (green-gold) or a glint at the rim of a hole of space (violet): glows
    case 12 { lit = 0.0; col = select(vec4f(0.45, 0.95, 0.20, 0.0) * 0.5, vec4f(1.3, 1.5, 2.6, 0.0) * 0.8, own < 0.33);
              if (own > 0.66) { col = vec4f(1.0, 0.55, 2.2, 0.0) * 0.6; }
              fade = smoothstep(0.0, 0.25, pt.life);
              if (own >= .33 && own <= .66) {
                // Gradual emergence and decay for Bloom. Bolt sparks still flash instantly.
                fade = smoothstep(0.,.24,bloomLife(own)-pt.life) * smoothstep(0.,.58,pt.life);
              } }
    // a chunk of rock; a red-hot one glows, darker as it cools
    case 13 { shape = 1.0; if (own < 0.5) { col = vec4f(0.20, 0.18, 0.16, 1.0); } else { lit = 0.0; col = vec4f(mix(vec3f(0.6, 0.08, 0.01), vec3f(2.2, 0.7, 0.12), clamp(pt.life / 3.0, 0.0, 1.0)), 0.0) * 0.7; } }
    // a droplet of a raindrop's splash (from build 1058; a geyser's drop until then, which nothing made any more)
    case 14 { col = vec4f(0.80, 0.86, 0.92, 0.6); shape = 3.0; }
    // a blade of grass the wind has torn loose: the place's grass, green or straw, tumbling
    case 15 { shape = 1.0; col = vec4f(mix(F.grass[0].rgb, F.grass[1].rgb, fract(own * 5.7)) * (0.8 + 0.4 * fract(own * 13.1)), 1.0); }
    default { col = vec4f(0.80, 0.82, 0.86, 0.24); }
  }
  // sizes come from the rule shared with the count of what the particles cover: at least a pixel or two wide,
  // and never more than a set share of the picture, however near
  var lk = particleLook(kind, pt.life${PLANT_MOTION ? ', own' : ''});
  if (kind == 1 && own > ${GLASS_GRIT}) { lk.size = vec2f(0.05, 0.065); lk.minPx = 2.0; }
  // (where what the wind tears loose is dry grass, not leaves, it is a thin blade, not a flake)
  ${PLANT_MOTION ? `if (kind == 3) {
    if (own > 0.98) {
      shape = 7.0; col = vec4f(vec3f(0.21, 0.10, 0.036) * (0.7 + 0.6 * fract(own * 370.0)), 1.0);
    } else if (own < 0.5 && F.leaf.a < 0.5) {
      lk.size = vec2f(0.025, 0.18); lk.minPx = 1.4;
    } else { shape = 8.0; }
  }` : 'if (kind == 3 && F.leaf.a < 0.5) { lk.size = vec2f(0.025, 0.18); lk.minPx = 1.4; }'}
  // Keep water spray (kind 6) as crisp shimmering liquid spray droplets, NOT smoke puffs!
  if (kind == 6) { shape = 3.0; lk.size = vec2f(0.07 + 0.05 * own); col = vec4f(0.86, 0.92, 0.97, 0.48); }
  ${hasFx ? `// Colab 3D Navier-Stokes 64-Frame Volumetric Fluid Flipbooks:
  //   - Layer 0: Turbulent blackbody wildfire flames (kind 8)
  //   - Layer 1: Wispy feathered fire smoke plumes (kind 9)
  //   - Layer 3: Airy translucent rising steam vapor (kind 10)
  //   (Blown sand kind 1 and water spray kind 6 stay crisp physical particles — zero cotton-ball puffs!)
  if (kind == 8) {
    shape = 10.0;
    fxPhase = fract(clamp(1.0 - pt.life / 0.90, 0.0, 0.99) * 0.68 + own * 0.71);
    lk.size *= vec2f(1.55, 1.85); lk.maxFrac = 0.045;
  } else if (kind == 9) {
    shape = 11.0;
    fxPhase = 0.25 + 0.74 * clamp(1.0 - pt.life / 9.0, 0.0, 1.0);
  } else if (kind == 10 || kind > 15) {
    shape = 13.0;
    fxPhase = 0.25 + 0.74 * clamp(1.0 - pt.life / 5.5, 0.0, 1.0);
    col.a *= 0.85;
  }` : ''}
  let px = centre.w * F.misc.w;                 // size of one pixel in metres at this distance
  var size = clamp(lk.size, vec2f(lk.minPx * px), vec2f(px * F.viewport.y * lk.maxFrac));
  ${packing?'if (kind==2 && pt.life>9. && pt.life<11.) { size*=1.28; }':''}
  ${orbit?`// A petal's full face is visible at rest. In fast flow, the
  // curled edge and its changing orientation reduce projected area.
  if(kind==3 || kind==11 || kind==15){
    let v2=dot(pt.vel,pt.vel);
    let k=smoothstep(9.,144.,v2);
    size*=1.-k*(.15+.28*fract(own*47.3));
    fade*=1.-.2*k;
  }`:''}
  ${meadow ? `// A fraction of the released material is finer, slower pollen.
  if (kind == 11 && shape != 6.0 && fract(own*6.0)<0.12) {
    shape = 0.0; size=vec2f(max(0.009,px*1.04));
    col=vec4f(1.32,0.87,0.32,0.78);
  }` : ''}
  ${clearLight?`// A minimum pixel size keeps loose petals visible, but it must
  // not make distant or landed fragments as opaque as a nearby blossom.
  let chaff=kind==3 || kind==11 || kind==15;
  if(!carried && (chaff || kind==1 || kind==2)){
    fade*=particleSightline(pt.pos);
    if(chaff${swarm?' && !tuft':''}){
      let moving=smoothstep(.015,.8,dot(pt.vel,pt.vel));
      let detail=smoothstep(.28,1.85,min(lk.size.x,lk.size.y)/max(.0001,px));
      fade*=mix(.40,1.,moving)*mix(.40,1.,detail);
    }
  }
  if(kind==12 && own>=.33 && own<=.66){
    // Give Bloom's glow a softer shoulder on the same four corners.
    size*=1.24;
    fade*=.79;
  }` : ''}
  ${scatter ? `let pressure=F.misc.z;
  if (pressure > 0.001) {
    // Reduce the area of overlapping soft effects first. Keep the
    // size of individual close petals and droplets.
    let soft=kind == 6 || kind == 8 || kind == 9 || kind == 10 || kind > 15;
    if (soft) { size *= 1.0 - pressure*0.26; }
    if (!soft && kind!=11) {
      let spare = smoothstep(4.0,32.0,centre.w)*pressure;
      size *= 1.0 - spare*0.20;
      fade *= 1.0 - spare*0.28;
    }
  }` : ''}
  // big soft puffs fade out right in front of the eye instead of filling the picture
  if (kind == 6 || (kind >= 8 && kind != 11)) { fade *= smoothstep(1.0, 4.0, centre.w); }
  if (kind == 1) { fade *= smoothstep(0.8, 2.5, centre.w); }                // and blown sand does not streak across the lens
  // (blown sand far off is a haze of grains, as falling snow is, below: round 2, the sand round the Tornado's foot read
  // as large flakes; to a half by 60 m, glass grit as it was)
  if (kind == 1 && own <= ${GLASS_GRIT}) { fade *= ${SAND_MOTION ? 'mix(1.0, 0.26, smoothstep(10.0, 48.0, centre.w))' : 'mix(1.0, 0.5, smoothstep(15.0, 60.0, centre.w))'}; }
  ${surge?`// Keep the airborne sand wall legible as the tornado pulls away.
  // Individual drifting specks still fade at the ordinary distance.
  if(dune && tuft && inWind){fade*=1.+1.95*smoothstep(16.,48.,centre.w);}`:''}
  // falling snow far off is a soft veil, not flakes: from about 8 m a flake fades, to a tenth by 35 m (a pixel or two
  // each, densest toward the horizon, they read as screen static at full strength), and past 200-320 m it is not
  // drawn at all (the haze has it); near flakes are as they were
  // (to a third by 50 m since build 937, flakes a half larger: the owner could barely see a freeze's snow)
  if (kind == 2) { fade *= mix(1.0, 0.33, smoothstep(12.0, 50.0, centre.w)) * (1.0 - smoothstep(200.0, 320.0, centre.w)); }
  ${fluidV2 ? `// Rain and snowfall enter 8-25 m above the eye. Hide the birth
  // plane and leave distant precipitation to the storm haze. Ground
  // impacts and snow torn from the ground keep their immediate response.
  if (!carried && (${packing ? '(kind == 2 && pt.life<=9.)' : 'kind == 2'} || kind == 4)) {
    let rain=kind==4;
    let birth=select(9.,4.,rain)-pt.life;
    fade *= smoothstep(0.,select(.86,.42,rain),birth);
    fade *= 1.-smoothstep(14.,select(74.,54.,rain),centre.w);
    size *= 1.-.38*smoothstep(8.,39.,centre.w);
    if(fade<.008){cards[ii].rise=hidden;return;}
  }` : ''}
  ${dense ? 'fade*=visibility;' : ''}
  // Cards near the dispatch boundary retire before their slots are
  // dropped. The reverse transition brings them back at zero opacity.
  let poolEdge = F.flora[6].w;
  if (poolEdge > 0.) { fade *= 1. - smoothstep(.8*poolEdge,poolEdge,f32(ii)); }
  if (!carried) { fade *= 1. - smoothstep(98.,120.,distance(pt.pos.xz,F.cam.xz)); }
  col.a *= fade; if (lit < 0.5) { col = vec4f(col.rgb * fade, 0.0); }
  if (fade <= 0.0) { cards[ii].rise = hidden; return; }
  var right = F.camRight.xyz; var up = F.camUp.xyz;
  // A fast spark, ember or drop is drawn as long as the way it goes in one frame across the view: a streak along its
  // path, not a dot that jumps from frame to frame (at 30 frames a second a bolt's spark crosses 0.8 m a frame, sixteen
  // times its size). Its card turns along its path and grows to half of one frame's travel each way; the light (a glow)
  // or the cover (a drop) is shared over the longer card by the square root, so a streak reads as bright as the dot,
  // not as its whole travel's worth. Slow ones are round, so the change from dot to streak is smooth. At most a twentieth
  // of the picture and 2.5 m each way. (From build 1050; before, every one was a round dot whatever its speed.)
  var streak = 0.0;
  if (kind == 5 || kind == 6 || kind == 12 || kind == 7 || kind == 14) {
    let te = F.cam.xyz - pt.pos; let tl = length(te);
    let vd = pt.vel - dot(pt.vel, te) / max(tl * tl, 1e-4) * te;     // its speed across the view
    let sp = length(vd);
    if (tl > 0.05 && sp > 0.05) {
      let half = 0.5 * sp * clamp(F.misc.y, 0.0, 0.05) * paceAt(pt.pos.xz);
      streak = max(size.y, min(half, min(px * F.viewport.y * 0.05, 2.5)));
      ${longDrift?'if(kind==5 || kind==12){streak=min(streak,max(size.y,px*3.25));}':''}
      // (turned along its path as it starts to stretch, its upper side kept up, so that a drop's glint stays where
      // the light falls on it)
      let path = vd / sp * select(1.0, -1.0, dot(vd, F.camUp.xyz) < 0.0);
      up = normalize(mix(F.camUp.xyz, path, smoothstep(1.0, 1.6, streak / size.y))); right = normalize(cross(up, te));
      let k = sqrt(size.y / streak);
      if (lit < 0.5) { col = vec4f(col.rgb * k, 0.0); } else { col.a *= k; }
      size.y = streak;
    }
  }
  if (streak > 0.0${fastCast?' || (tuft && shape==4.)':''}) { // Sand groups get their own axes below.
  } else if (shape == 2.0) {                           // a streak along the way it falls
    up = normalize(pt.vel + vec3f(0.0, -0.001, 0.0));
    right = normalize(cross(up, F.cam.xyz - pt.pos));
  } else if (shape == 4.0) {                    // blown sand: a short streak along the way it flies, longer the faster
    let sp = length(pt.vel);
    if (sp > 1.5) {
      up = pt.vel / sp; right = normalize(cross(up, F.cam.xyz - pt.pos));
      size.y = min(min(size.y * (1.0 + sp * 0.45), 0.5), px * F.viewport.y * 0.018);      // (0.035 of the picture until round 2: flakes close by)
      ${surge?'if(dune){size.y=min(size.y,2.35*size.x);}':''}
      ${longDrift?'size.y=min(size.y,max(size.x*1.75,px*2.75));':''}
    }
    shape = 0.0;
  } else if (shape == 1.0 || shape == 5.0${PLANT_MOTION ? ' || shape == 7.0 || shape == 8.0' : ''}) {    // tumbling
    ${clearLight ? `// An absolute time multiplied by a speed cutoff used to jump
    // the face to a different angle whenever a leaf touched the ground.
    let spin=${PLANT_MOTION?'select(own,fract(own*391.),shape==7.)':'own'};
    let turn=F.cam.w*(2.+spin*5.)+spin*9.;
    let flutter=.98*sin(turn)+.48*sin(.71*turn);
    let a=spin*40.+flutter*smoothstep(.008,.53,dot(pt.vel,pt.vel));` :
    PLANT_MOTION ? `let spin = select(own, fract(own * 391.0), shape == 7.0);
    let a = F.cam.w * (2.0 + spin * 5.0) * step(0.2, length(pt.vel)) + spin * 40.0;` :
    'let a = F.cam.w * (2.0 + own * 5.0) * step(0.2, length(pt.vel)) + own * 40.0;'}
    let c = cos(a); let s = sin(a);
    let r2 = right * c + up * s; up = (up * c - right * s) * (0.35 + 0.65 * abs(cos(a * 0.7 + own * 9.0))); right = r2;
    ${PLANT_MOTION ? `if (shape == 8.0 || shape == 5.0) {
      // The turned face darkens, then catches the light as it rolls over.
      col = vec4f(col.rgb * (0.81 + c * 0.27), col.a);
    }` : ''}
  }
  // lit by the sun and the sky like everything else (a glow is its own light)
  var light = mix(vec3f(1.0), F.sunColor.rgb * F.sunColor.a * 0.55 + F.skyTop.rgb * 0.7 + F.skyHorizon.rgb * 0.3, lit);
  ${particleCarry?`// The lower half of a packed ball is shaded by the layers above.
  // Use the same latitude as the simulation so steering doesn't flip the light.
  if(carried && (kind==1 || kind==3 || kind==11 || kind==15)){
    let top=smoothstep(-.83,.91,grainLatitude(own));
    light*=mix(vec3f(.21,.26,.34),vec3f(.99,.97,.91),top);
  }`:''}
  // (in a cloud's shadow the sun's share of a lit one's light is gone, and in a storm's gloom most of the sky's too, as
  // for the plants and the figure (airBetween): until round 2 a storm's gusts blew sand that stood out as sunlit specks
  // on the storm-dark ground. One read of the shadow map, once per lit particle, in this pass.)
  // (a fair heap's shade at 0.38 of the light, as the land and plants under it since build 1065, common.js airBetween)
  if (lit > 0.5) { let cs = cloudShadowQuick(pt.pos); light *= mix(mix(0.38, 0.18, 1.0 - smoothstep(0.08, 0.34, cs)), 1.0, cs); }
  if (kind == 11) { light += F.sunColor.rgb * F.sunColor.a * 0.35 * pow(max(dot(normalize(pt.pos - F.cam.xyz), F.sunDir.xyz), 0.0), 3.0); }      // the sun shines through a petal
  ${wideLight?`if(lit>.5 && anyLight()){
    let fill=lampFill(pt.pos);
    light+=fill/(1.+fill.x*.28);
  }`:''}
  var shown = vec4f(col.rgb * light, col.a);
  // the air between the eye and it, as for everything else (smoke seen from afar fades into the haze with the land
  // behind it; a glow only dims)
  let toEye = F.cam.xyz - pt.pos; let de = max(length(toEye), 0.01);
  if (de > 60.0) {
    if (lit < 0.5) { shown = vec4f(shown.rgb * hazeThrough(airTau(pt.pos.y, de)), shown.a); }
    else { shown = vec4f(hazeOver(shown.rgb, pt.pos, toEye / de, de), shown.a); }
  }
  // and the mist's fog between (puffs and banks): a lit one goes the fog's colour as the land behind it does, a glow
  // only dims (one call: what the fog adds over black is its colour times how much it hides)
  if (F.fx.z > 0.0) {
    let fogC = F.sunColor.rgb * F.sunColor.a * 0.30 + F.skyHorizon.rgb * 0.55 + F.skyTop.rgb * 0.15;
    let over = fogBanks(vec3f(0.0), toEye / de, de);
    let left = clamp(1.0 - dot(over, vec3f(1.0)) / max(dot(fogC, vec3f(1.0)), 1e-3), 0.0, 1.0);
    shown = vec4f(select(shown.rgb * left, shown.rgb * left + over, lit >= 0.5), shown.a);
  }
  // and the clouds between: seen from over a deck or from inside a cloud, smoke and sparks below are hidden as much
  // as the land behind them (the picture there already carries the cloud's own light). A lit particle has its
  // see-through scaled (the pixel stage multiplies its colour by it); a glow its light. (One that is wholly hidden
  // is dropped: at see-through 0 it would read as a glow.)
  let cb = cloudsBetween(pt.pos, de);
  if (cb.a > 0.0) {
    if (lit < 0.5) { shown = vec4f(shown.rgb * (1.0 - cb.a), 0.0); }
    else {
      let ca = shown.a * (1.0 - cb.a);
      if (ca < 0.002) { cards[ii].rise = hidden; return; }
      shown.a = ca;
    }
  }
  ${dense ? limitOverlap : ''}
  ${swarm?`if(tuft){
    // The same material tint, directional shading and fog as its parent.
    // Constrain projected area even when a throw crosses the camera.
    let a=own*73.2+F.cam.w*(1.3+1.7*own);
    let cs=cos(a);let sn=sin(a);
    right=F.camRight.xyz*cs+F.camUp.xyz*sn;
    up=F.camUp.xyz*cs-F.camRight.xyz*sn;
    shape=9.;
    fxPhase=select(select(4.,2.,kind==11 || kind==3),0.,kind==15)+f32(ii&1u);
    let close=1.-smoothstep(5.,15.,centre.w);
    let budget=(.46+.24*close-.13*F.misc.z)*F.viewport.x*F.viewport.y/(visibleTarget*.69);
    let halfPx=.5*sqrt(budget)*(.77+.43*fract(own*73.));
    let width=select(.31,.37,inWind);
    size=vec2f(min(halfPx*px,width))*select(vec2f(1.),vec2f(.62,1.17),inWind);
    shown.a=min(1.,shown.a*select(1.24,select(.87,1.32,kind==1),inWind));
    ${surge?`if(dune){
      fxPhase=6.+f32(ii&1u);
      // Grain streaks roll in short, ragged sheets. The denser texture
      // integrates ten times the grains on the same projected area.
      size*=vec2f(.84,1.19)${fineDust?'*.61':''};
      let tint=fract(own*997.);
      shown=vec4f(shown.rgb*mix(vec3f(.81,.57,.39),vec3f(1.22,1.,.73),tint),min(1.,shown.a*1.54));
    }`:''}
    ${clearLight?'shown.a=shown.a/(1.+.32*shown.a);':''}
  }`:''}
  cards[ii] = PartCard(vec4f(right * size.x, shape), vec4f(up * size.y, -fxPhase), shown);
  ${dense ? markCard : ''}
  ${grains ? grainCollect(dense).replace('$GRIT',String(GLASS_GRIT)) : ''}
}
${dense ? compactCards : ''}
`;
}
export const PARTICLE_LOOK = particleLookShader(false);

export function particleDrawShader(hasFx = false, fluidV2 = false) {
return /* wgsl */`
${FRAME}
${PARTICLE_STRUCT}
${PART_CARD}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
@group(1) @binding(1) var tFluidFx : texture_2d_array<f32>;
@group(1) @binding(2) var sFol : sampler;
@group(1) @binding(3) var<storage, read> cards : array<PartCard>;
${swarm?'@group(1) @binding(5) var tTufts:texture_2d_array<f32>;':''}
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) color : vec4f, @location(2) @interpolate(flat) shape : f32, @location(3) @interpolate(flat) phase : f32 }

${grains ? grainDraw(dense) : ''}
// (the card's look is made already, PARTICLE_LOOK: here only its corner is placed)
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  ${grains ? 'if(vi>=4u) { return grainVertex(vi,ii); }' : ''}
  var o : VOut;
  let id=${dense?`grainIds[${CARD_COMMAND+5}u+ii]`:'ii'};
  let rise = cards[id].rise;
  if (rise.w > 0.5) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let side = cards[id].side;
  let p = parts[id].pos;
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  o.pos = toClip(p + side.xyz * corner.x + rise.xyz * corner.y);
  o.uv = corner;
  o.color = cards[id].color;
  o.shape = side.w;
  o.phase = -rise.w;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  // how far the card's own coordinates move across one pixel, taken first, while every pixel of the card still runs
  // together: the hard rims of the leaf and the petal are blended over about a pixel of it, not cut with a step
  // (a small leaf or petal tumbling across the pixel grid twinkled as whole pixels came and went at its edge)
  let fw = fwidth(v.uv);
  let sh = i32(v.shape + 0.5);
  ${swarm?`if(sh==9){
    let lod=max(0.,log2(max(fw.x,fw.y)*64.)${clearLight?'+.18':'-.99'});
    let flecks=textureSampleLevel(tTufts,sFol,v.uv*.5+.5,i32(v.phase),lod);
    ${clearLight?`// Each mip already contains area-averaged, premultiplied
    // flecks. Filter at their actual footprint and taper coarse quad edges.
    let wisp=1.-smoothstep(.43,1.,dot(v.uv,v.uv));
    return vec4f(v.color.rgb*flecks.rgb*1.64,flecks.a)*(v.color.a*wisp);`:
    'return vec4f(v.color.rgb*flecks.rgb*1.72,flecks.a)*v.color.a;'}
  }`:''}
  ${hasFx ? `if (sh >= 10) {
    let layer = clamp(sh - 10, 0, 3);
    let fr = u32(clamp(v.phase, 0.0, 0.999) * 63.99);
    let c01 = v.uv * 0.5 + 0.5;
    let dim = f32(textureDimensions(tFluidFx).x);
    let lod = clamp(log2(max(max(fw.x, fw.y) * 0.0625 * dim, 1.0)), 0.0, 2.0);
    let border = ${fluidV2 ? '4.0 * exp2(ceil(lod)) / dim' : '0.015'};
    let uv = (vec2f(f32(fr & 7u), f32(fr >> 3u)) + clamp(vec2f(c01.x, 1.0 - c01.y), vec2f(border), vec2f(1.0-border))) * 0.125;
    let fx = textureSampleLevel(tFluidFx, sFol, uv, layer, lod);
    if (layer == 0) {
      let lum = max(v.color.r, max(v.color.g, v.color.b));
      let fireC = (fx.rgb * fx.rgb * 1.45 + fx.rgb * 0.35) * (lum * 2.15);
      ${fluidV2 ? `// The integration encoded both emission and absorption. Absorb a
      // little of the background so a flame also reads against bright snow.
      let absorption = fx.a * min(0.36, 1.25 * lum);
      return vec4f(fireC * vec3f(1.12,0.92,0.72), absorption);` : 'return vec4f(fireC, 0.0);'}
    }
    let sR = dot(F.sunDir.xyz, F.camRight.xyz);
    let sU = dot(F.sunDir.xyz, F.camUp.xyz);
    let dirL = (fx.r - 0.5) * sR + (fx.g - 0.5) * sU;
    let r2 = dot(v.uv, v.uv);
    let feather = smoothstep(1.0, 0.08, r2);
    let wisp = fx.a * sqrt(fx.a) * feather;
    let shadeLo = select(0.58, 0.82, layer == 3);
    let shadeMix = select(0.34, 0.16, layer == 3);
    let volShade = clamp(shadeLo + (1.0 - shadeLo) * fx.b + dirL * shadeMix, shadeLo * 0.90, 1.18);
    let fa = v.color.a * wisp;
    return vec4f(v.color.rgb * volShade * fa, fa);
  }` : ''}
  var a = 1.0;
  let r = length(v.uv);
  ${clearLight?'let fineCoverage=1.-.44*smoothstep(.53,1.35,max(fw.x,fw.y));':''}
  if (sh == 1) {                                // a leaf, a blade or a chunk: a diamond
    let d = 1.5 * abs(v.uv.x) + abs(v.uv.y);
    a = clamp((1.0 - d) / max(1.5 * fw.x + fw.y, 1e-4) + 0.5, 0.0, 1.0);
  }
  else if (sh == 5) {                           // a petal: broad at one end
    ${meadow ? `let k = 1.0;
    let axis = v.uv.x + 0.19 * (1.0-v.uv.y*v.uv.y);
    let q = axis*axis*(1.35+0.86*v.uv.y)+v.uv.y*v.uv.y;` : `let k = 0.75 + 0.5 * step(0.0, v.uv.y);
    let q = v.uv.x * v.uv.x + v.uv.y * v.uv.y * k;`}
    a = clamp((1.0 - q) / max(2.0 * (abs(v.uv.x) * fw.x + abs(v.uv.y) * k * fw.y), 1e-4) + 0.5, 0.0, 1.0);
    ${clearLight && meadow?'a*=fineCoverage;':''}
    ${meadow ? 'return vec4f(v.color.rgb * (0.80 + 0.18*smoothstep(0.0,0.42,abs(axis)) - 0.16*v.uv.y) * v.color.a * a, v.color.a * a);' : ''}
  }
  // a dandelion's seed: a soft round tuft with a thin stalk hanging from it
  else if (sh == 6) { ${clearLight?`let width=max(.025,.5*fw.x);
    let stem=1.-smoothstep(.07-width,.07+width,abs(v.uv.x));
    let tip=1.-smoothstep(.25,.62,length(v.uv-vec2f(0.,.32)));
    a=max(tip,stem*.8*clamp(.07/width,0.,1.)*smoothstep(-.95,-.63,v.uv.y)*(1.-smoothstep(.14,.3,v.uv.y)));`:
    'a = max(smoothstep(0.62, 0.25, length(v.uv - vec2f(0.0, 0.32))), step(abs(v.uv.x), 0.07) * step(v.uv.y, 0.3) * step(-0.95, v.uv.y) * 0.8);'} }
  ${PLANT_MOTION ? `else if (sh == 7) { // a snapped fork with a tapered stem
    let x = v.uv.x; let y = v.uv.y;
    let stem = abs(x + 0.33 * max(y, 0.0)) - (0.195 - 0.08 * y);
    let fork = max(abs(x - (y + 0.18) * 1.1) - 0.13, abs(y - 0.15) - 0.35);
    a = clamp(0.5 - min(stem, fork) / max(fw.x + fw.y, 1e-4), 0.0, 1.0);
  } else if (sh == 8) { // pointed at both ends, bent a little to one side
    let y2 = v.uv.y * v.uv.y;
    let edge = abs(v.uv.x + 0.22 * y2) + 0.8 * y2;
    a = clamp(0.5 + (0.78 - edge) / max(fw.x + 1.6 * abs(v.uv.y) * fw.y, 1e-4), 0.0, 1.0);
  }` : ''}
  else if (sh == 2) { a = (1.0 - abs(v.uv.x)) * (1.0 - v.uv.y * v.uv.y); }
  else if (sh == 3) { a = smoothstep(1.0, 0.75, r) * (0.75 + 0.5 * smoothstep(0.9, 0.2, distance(v.uv, vec2f(-0.3, 0.35)))); }
  else { ${clearLight?'let soft=max(0.,1.-r*r); a=soft*soft;':'a = smoothstep(1.0, 0.35, r);'} }
  ${clearLight?'if(v.color.a>0. && sh!=2){a*=fineCoverage;}':''}
  if (v.color.a == 0.0) { return vec4f(v.color.rgb * a, 0.0); }        // glow: adds light
  return vec4f(v.color.rgb * v.color.a * a, v.color.a * a);
}
`;
}
export const PARTICLE_DRAW = particleDrawShader(false);
