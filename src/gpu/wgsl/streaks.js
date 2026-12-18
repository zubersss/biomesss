import { FRAME, SKY } from './common.js';
import { PORTAL_TALL, PORTAL_SINK } from '../../game/powers.js';
import { riftSegments, riftOutline } from '../../game/rift-shape.js';
import { BOLT, PLAIN, ORB } from '../../game/powers.js';
// Bolts of lightning, ball lightning and the rims of the holes of space: bright streaks drawn as ribbons that face the
// eye, added to the picture. Every instance is one triangle strip of 2 x (SEG + 1) corners.
// Instances 0..47: the eight bolts (game/powers.js BOLT, PLAIN, GIANT), six each: its channel's core (white, thin) and
// glow (blue, wide), and four branches. A bolt in the old look (a tap's, the Chain's, a storm's, the giant's) is the
// core and the glow alone, a jagged line struck at once that flickers out. One in the new look (the volley's) comes as
// a leader that forks as it feels its way down, faint (the first BOLT.lead of its flash), then the stroke, which
// flickers out; the first two of its branches end on the things it branched out onto, if it did. 48, 49: the rims of the way in (violet) and the way out (teal), an upright oval standing on the
// ground, facing its way; 50, 51: their wide soft glow. 52, 53: ball lightning's core and glow, discs that face the
// eye (a fan: the middle corner and the rim); 54: its arc now, 55..57: the crackle round it.
export const STREAK_SEG = riftSegments, STREAK_N = 58;
export const STREAKS = /* wgsl */`
${FRAME}
${SKY}
${riftOutline}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) across : f32 }
const SEG = ${STREAK_SEG};
const LEAD = ${BOLT.lead.toFixed(3)};
fn h1(n : f32) -> f32 { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
fn boltAt(i : u32) -> vec4f { if (i < 4u) { return F.bolts[i]; } return F.bolts2[i - 4u]; }
// the kinks of a channel at its n-th corner (whole numbers, so that each corner and its neighbour agree), sideways
fn kinkAt(seed : f32, n : f32) -> vec2f { return vec2f(h1(seed + n * 3.71) - 0.5, h1(seed + n * 5.13 + 9.0) - 0.5); }
// a channel from top to end at corner n (0..SEG, whole): jagged at every corner and wandering every fourth, its kinks
// as large as it is long, none at its two ends
fn chanN(top : vec3f, end : vec3f, seed : f32, n : f32, amp : f32) -> vec3f {
  let k = n / f32(SEG);
  let c = n * 0.25; let c0 = floor(c);
  let wander = mix(kinkAt(seed + 50.0, c0), kinkAt(seed + 50.0, c0 + 1.0), c - c0);
  let L = distance(top, end);
  let off = (kinkAt(seed, n) * 0.55 + wander * 1.3) * L * amp * (1.0 - 0.6 * k);
  // (and up and down: nothing much on a bolt, which runs that way, but an arc running level is jagged too)
  let up = (h1(seed + n * 2.39 + 31.0) - 0.5) * L * amp * 0.9;
  let e = select(1.0, 0.0, n < 0.5 || n > f32(SEG) - 0.5);
  return mix(top, end, k) + vec3f(off.x, up, off.y) * e;
}
// and between corners (x: 0..SEG, any)
fn chan(top : vec3f, end : vec3f, seed : f32, x : f32, amp : f32) -> vec3f {
  let n0 = min(floor(x), f32(SEG) - 1.0);
  return mix(chanN(top, end, seed, n0, amp), chanN(top, end, seed, n0 + 1.0, amp), clamp(x - n0, 0.0, 1.0));
}

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.color = vec3f(0.0); o.across = 0.0;
  let k = f32(vi / 2u) / f32(SEG);                       // 0 at the top (or a meteor's head), 1 at the ground (or its tail's end)
  let side = f32(vi & 1u) * 2.0 - 1.0;
  var p = vec3f(0.0); var tang = vec3f(0.0, -1.0, 0.0); var width = 0.0; var col = vec3f(0.0);
  if (ii < 48u) {
    let bi = ii / 6u; let part = ii % 6u;
    let b = boltAt(bi);
    if (b.w <= 0.0 || b.w >= 1.0) { return o; }
    let X0 = F.boltx[bi * 3u];
    // (a flash inside a cloud, game/powers.js SHEET, has no channel: its top is 0; the clouds' march lights it)
    if (X0.y < 0.5) { return o; }
    let size = max(X0.x, 1.0); let seed = X0.w * 0.173 + f32(bi) * 0.031;
    if (F.boltx[bi * 3u + 1u].w < 0.5) {
      // the old look (as before build 937): a jagged line from a cloud straight down to where it strikes, there at
      // once, flickering out (bright, dim, bright again, then gone); its kinks and how far its top stands off grow
      // with how high it comes from (the giant's)
      if (part >= 2u) { return o; }
      let H = max(X0.y, 1.0); let sc = H / ${PLAIN.top.toFixed(1)};
      let top = vec3f(b.x + (h1(seed) - 0.5) * 30.0 * sc, b.y + H, b.z + (h1(seed + 1.0) - 0.5) * 30.0 * sc);
      let kink = (1.0 - k * 0.8) * 9.0 * sc;
      let jit = vec3f(h1(seed + k * 37.0) - 0.5, 0.0, h1(seed + k * 53.0 + 9.0) - 0.5) * kink * step(0.01, k) * step(k, 0.99);
      p = mix(top, b.xyz, k) + jit;
      let kn = min(k + 1.0 / f32(SEG), 1.0);
      let jn = vec3f(h1(seed + kn * 37.0) - 0.5, 0.0, h1(seed + kn * 53.0 + 9.0) - 0.5) * (1.0 - kn * 0.8) * 9.0 * sc * step(kn, 0.99);
      tang = normalize(mix(top, b.xyz, kn) + jn - p + vec3f(0.0, -0.01, 0.0));
      let flick = (1.0 - b.w) * (0.55 + 0.45 * step(0.5, fract(b.w * 6.0 + 0.2)));
      if (part == 0u) { width = 0.35 * size; col = vec3f(2.4, 2.5, 3.0) * 6.0 * flick * (1.0 + 0.4 * (size - 1.0)); }
      else { width = 3.2 * size; col = vec3f(0.55, 0.65, 1.3) * 1.6 * flick * (1.0 + 0.3 * (size - 1.0)); }
    } else {
    let top = vec3f(b.x + (h1(seed) - 0.5) * 0.2 * X0.y, b.y + X0.y, b.z + (h1(seed + 1.0) - 0.5) * 0.2 * X0.y);
    let base = b.xyz;
    // the leader comes down (front: how far, 0..1), then the stroke (s: how far through it)
    let front = clamp(b.w / LEAD, 0.0, 1.0);
    let s = clamp((b.w - LEAD) / (1.0 - LEAD), 0.0, 1.0);
    let struck = b.w >= LEAD;
    // it flickers: bright, dim, bright again, then gone (the giant's strokes come again and again)
    let flick = (1.0 - s) * (0.55 + 0.45 * step(0.5, fract(s * select(3.0, 5.0, size > 1.5) + 0.2)));
    var x = 0.0; var xn = 0.0; var a = vec3f(0.0); var e = vec3f(0.0); var sd = 0.0; var amp = 0.07; var bright = 0.0;
    let n = f32(vi / 2u);
    if (part < 2u) {
      // the channel, down as far as the leader has come
      a = top; e = base; sd = seed; x = min(n, front * f32(SEG)); xn = min(n + 1.0, front * f32(SEG) + 0.01);
      bright = select(0.22 * (0.5 + 0.5 * front), flick, struck);
      if (part == 0u) { width = 0.35 * size; col = vec3f(2.4, 2.5, 3.0) * 6.0 * bright * (1.0 + 0.4 * (size - 1.0)); }
      else { width = 3.2 * size; col = vec3f(0.55, 0.65, 1.3) * 1.6 * bright * (1.0 + 0.3 * (size - 1.0)); }
    } else {
      // a branch: off the channel at some way down, forking out and down; the first two end on the things it
      // branched out onto, if it did (struck with the stroke, as bright as it), the rest die out in the air
      let j = part - 2u;
      let onto = f32(j) < X0.z;
      let at = 0.12 + 0.5 * h1(seed + f32(j) * 7.7 + 3.0);
      if (front < at) { return o; }
      let L = distance(top, base);
      a = chanN(top, base, seed, round(at * f32(SEG)), 0.07);
      if (onto) { let Xs = F.boltx[bi * 3u + 1u + j]; e = Xs.xyz; }
      else {
        let ang = h1(seed + f32(j) * 3.3 + 5.0) * 6.2831853; let len = L * (1.0 - at) * (0.25 + 0.3 * h1(seed + f32(j) * 1.9));
        e = a + vec3f(cos(ang) * 0.75, -1.0, sin(ang) * 0.75) * len;
        e.y = max(e.y, base.y + 0.35 * (a.y - base.y));
      }
      sd = seed + 17.0 + f32(j) * 23.0; amp = 0.09;
      // (it grows as the leader comes on past where it forks off)
      let bf = clamp((front - at) / max(1.0 - at, 0.05) * 1.5, 0.0, 1.0);
      x = min(n, bf * f32(SEG)); xn = min(n + 1.0, bf * f32(SEG) + 0.01);
      if (onto) { bright = select(0.16, flick * 0.85, struck); width = 0.3 * size; }
      else { bright = select(0.16, 0.5 * (1.0 - s) * (1.0 - s), struck); width = 0.25 * size * (1.0 - 0.7 * k); }
      col = vec3f(1.9, 2.1, 3.0) * 4.0 * bright;
    }
    p = chan(a, e, sd, x, amp);
    tang = normalize(chan(a, e, sd, xn, amp) - p + vec3f(0.0, -0.01, 0.0));
    }
  } else {
    // a doorway of space: a ring of light round its upright oval (its foot sunk a little into the ground), turning
    // slowly, brighter where it is linked to the other
    if (ii >= 52u) {
      // ball lightning: a disc that faces the eye (its middle corner, then the rim, round), its core white and
      // trembling, its glow wide and violet-blue; then its arc, and the crackle that plays round it
      let ob = F.orb[0];
      if (ob.w <= 0.0) { return o; }
      let q = ii - 52u; let t = F.cam.w;
      if (q < 2u) {
        let ang = k * 6.2831853; let tremble = 1.0 + 0.18 * sin(t * 37.0 + ang * 3.0) * h1(floor(t * 20.0) + f32(q));
        let rad = select(${(ORB.r * 4.5).toFixed(3)}, ${(ORB.r * 0.85).toFixed(3)}, q == 0u) * tremble;
        let rim = (F.camRight.xyz * cos(ang) + F.camUp.xyz * sin(ang)) * rad;
        p = ob.xyz + select(vec3f(0.0), rim, side > 0.0);
        col = select(vec3f(0.6, 0.7, 1.9) * 2.2, vec3f(2.6, 2.8, 3.6) * 7.0, q == 0u) * ob.w * (0.8 + 0.2 * sin(t * 23.0));
        o.pos = F.viewProj * vec4f(p, 1.0);
        let cb = cloudsBetween(p, distance(F.cam.xyz, p));
        o.color = col * (1.0 - cb.a); o.across = select(0.0, 1.0, side > 0.0);
        return o;
      }
      var a = ob.xyz; var e = F.orb[1].xyz; var bright = F.orb[1].w; var sd = floor(t * 25.0) * 0.37;
      if (q > 2u) {
        // the crackle: short forks off its skin, a new one every few hundredths of a second
        sd = floor(t * 18.0 + f32(q) * 0.33) * 1.37 + f32(q) * 11.0;
        let dir = normalize(vec3f(h1(sd) - 0.5, h1(sd + 1.0) - 0.5, h1(sd + 2.0) - 0.5) + vec3f(0.0, 0.0001, 0.0));
        a = ob.xyz + dir * ${(ORB.r * 0.5).toFixed(3)}; e = a + dir * (0.8 + 1.8 * h1(sd + 3.0));
        bright = ob.w * step(0.35, h1(sd + 4.0));
      }
      if (bright <= 0.0) { return o; }
      let n = f32(vi / 2u);
      p = chan(a, e, sd, n, 0.2);
      tang = normalize(chan(a, e, sd, min(n + 1.0, f32(SEG)), 0.2) - p + vec3f(0.0, -0.001, 0.0));
      width = select(0.08, 0.11, q == 2u) * (1.0 - 0.6 * k);
      col = vec3f(1.9, 2.1, 3.4) * 5.0 * bright;
    } else {
    let w = ii - 48u; let h = F.portals[w % 2u];
    if (h.w <= 0.0) { return o; }
    let yaw = select(F.worldx[1].x, F.worldx[1].y, (w % 2u) == 1u);
    let across0 = vec3f(cos(yaw), 0.0, sin(yaw)); let H = ${PORTAL_TALL} * h.w;
    let mid = vec3f(h.x, h.y + ${(0.5 - PORTAL_SINK).toFixed(3)} * H, h.z);
    let i=vi/2u;
    let rim=seamCorner(i);
    p=mid+across0*rim.x*h.w+vec3f(0.,rim.y*.5*H,0.);
    let slope=seamCorner((i+1u)%u32(SEG))-seamCorner((i+u32(SEG)-1u)%u32(SEG));
    tang=normalize(across0*slope.x+vec3f(0.,slope.y*1.1,0.));
    let glint=.5+.5*sin(k*31.41593-F.cam.w*3.5);
    let px=distance(F.cam.xyz,p)*F.misc.w;
    let core=max(.016*h.w,1.25*px);
    let hue=select(vec3f(.27,.67,1.),vec3f(.23,.92,.85),(w%2u)==1u);
    let light=(.66+.34*F.fx.y)*(.54+1.6*glint*glint);
    if(w<2u){width=core;col=(hue+vec3f(.52))*light*3.;}
    else{width=max(4.*core,.126*h.w);col=hue*.47*light;}
    }
  }
  // (a bolt far off is no thinner than 0.9 pixel for its core and branches and 2.6 for its glow, half widths, dimmed
  // by the square root of how much wider that is than it is: the owner on build 950 ("actually lighting coming out of
  // them"), when a storm a kilometre or two off drew its 0.35 m core at a fifth of a pixel, and its glow at under two,
  // so its bolts were near enough unseen. Until build 950 they kept their metres whatever the distance. No more
  // corners nor fragments to speak of: the same two strips, a pixel or two wider far off. A core is 0.35 m times the
  // bolt's size, the giant's 1.2 m; a glow 3.2 m times it at least: 2 m tells them apart)
  if (ii < 48u) {
    let pxW = distance(F.cam.xyz, p) * F.misc.w; let w0 = width;
    width = max(w0, select(2.6, 0.9, w0 < 2.0) * pxW);
    col *= sqrt(w0 / max(width, 1e-4));
  }
  let toEye = normalize(F.cam.xyz - p);
  let across = normalize(cross(tang, toEye));
  o.pos = F.viewProj * vec4f(p + across * side * width, 1.0);
  // (behind a cloud, or seen from inside one, a bolt is hidden as much as the land behind it: per corner)
  let cb = cloudsBetween(p, distance(F.cam.xyz, p));
  o.color = col * (1.0 - cb.a); o.across = side;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let a = 1.0 - abs(v.across);
  return vec4f(v.color * a * a, 0.0);
}
`;
