// Plants that stand on the land: palms, scrub and tufts of grass. Each is a small mesh drawn many times.
// Where they stand is fixed when the map is built; everything else they take from the simulation's fields at
// their own foot, in the vertex shader: the height of the ground (they ride the sand as it comes and goes),
// the wind (they lean and flutter with it), fuel, canopy and char (they burn down and stay burnt), fire (they
// glow), and the land's shadow. The fragment shader only hands the colour on: plants cost almost nothing to fill.
// Vertex: position (3), normal (3), how far it moves with the wind 0..1, part + tone (part 0 trunk, 1 frond,
// 2 scrub, 3 grass; the fraction is a tone of its own). Instance: x, z, size, a number of its own 0..1.
import { L, layout, bindGroup, renderPipeline, computePipeline } from './util.js';
import { steadyTrees, clearLight } from '../core/mobile.js';
import { CROWN_CAP, CrownBatch } from './crown-batch.js';
import { FRAME, FIELD_READ, SKY } from './wgsl/common.js';
import { Sim } from './sim.js';
import { village, blockTrees, boughs, canopyMist, lantern, shoots, sprigs, leafy } from '../core/mobile.js';
import { plantModel } from './village-models.js';
import { firCrown, firClose } from './pine.js';
import { EV, E_CUT, E_THING, K_LEVEL, F_PENDING, endsOf, eventHits, eventPlane,
  V_TYPE, V_KIND, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_Y, V_REACH, V_DELAY, V_A1, V_FLAGS } from '../game/sword.js';

const CROWN = [1.05, 9.6, 0];          // tall curved coconut/date palm crown center (size 1)
const LEAN_CROWN = [3.60, 7.2, 0];     // dramatic sweeping leaning oasis palm crown center (size 1)
const JUNGLE_CROWN = [0.75, 10.8, 0];  // tall slender tropical rainforest palm crown center (size 1)

const jit = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
// 10 floats/vert (40 B): pos(3), nrm(3), wind, part+tone, cardU (-1 = opaque solid, 0..1 = cutout base->tip), cardV (0..1 across)
function meshBuilder() {
  const v = [], idx = [];
  return {
    v, idx,
    vert(x, y, z, nx, ny, nz, wind, part, u = -1, vv = 0) { const l = Math.hypot(nx, ny, nz) || 1; v.push(x, y, z, nx / l, ny / l, nz / l, wind, part, u, vv); return v.length / 10 - 1; },
    tri(a, b, c) { idx.push(a, b, c); },
    quad(a, b, c, d) { idx.push(a, b, c, a, c, d); },
  };
}
// SpeedTree / UE5 cupped 3D alpha-cutout branch spray card (7 verts, 6 tris): arched in length & cupped across width
// so it NEVER reads as a flat paper plane from ground, side, or overhead; smooth transferred crown normals eliminate
// flat card seams! `flipV` mirrors cardV for natural organic variety across neighboring branches.
function branchCard(m, root, dir, width, len, droop, cup, crownC, crownR, part, wind0, wind1, roll = 0, flipV = false, upBias = 0.18) {
  let dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const fx = dir[0] / dl, fy = dir[1] / dl, fz = dir[2] / dl;
  let sx = -fz, sy = 0, sz = fx;
  let sl = Math.hypot(sx, sz);
  if (sl < 1e-4) { sx = 1; sy = 0; sz = 0; sl = 1; }
  sx /= sl; sz /= sl;
  let ux = sy * fz - sz * fy, uy = sz * fx - sx * fz, uz = sx * fy - sy * fx;
  if (roll) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const nsx = sx * cr + ux * sr, nsy = sy * cr + uy * sr, nsz = sz * cr + uz * sr;
    const nux = ux * cr - sx * sr, nuy = uy * cr - sy * sr, nuz = uz * cr - sz * sr;
    sx = nsx; sy = nsy; sz = nsz; ux = nux; uy = nuy; uz = nuz;
  }
  const v0 = flipV ? 1 : 0, v1 = flipV ? 0 : 1, hw = width * 0.5;
  const cn = (px, py, pz) => {
    const dx = (px - crownC[0]) / crownR[0], dy = (py - crownC[1]) / crownR[1], dz = (pz - crownC[2]) / crownR[2];
    const cl = Math.hypot(dx, dy, dz) || 1;
    // SpeedTree normal transfer: 72% smooth dome/cone crown normal + 28% branch arch normal -> ZERO flat card seams!
    return [dx / cl * 0.72 + ux * 0.28, dy / cl * 0.72 + uy * 0.28 + upBias, dz / cl * 0.72 + uz * 0.28];
  };
  const pt = (u, sNorm, archK, cupK, w) => {
    const aOff = (archK * 4 * u * (1 - u) - droop * u * u) * len;
    const cOff = cupK * cup * hw;
    const px = root[0] + fx * (u * len) + sx * (sNorm * hw) + ux * (aOff + cOff);
    const py = root[1] + fy * (u * len) + sy * (sNorm * hw) + uy * (aOff + cOff);
    const pz = root[2] + fz * (u * len) + sz * (sNorm * hw) + uz * (aOff + cOff);
    const n = cn(px, py, pz);
    const vv = v0 + (v1 - v0) * (sNorm * 0.5 + 0.5);
    return m.vert(px, py, pz, n[0], n[1], n[2], w, part, u, vv);
  };
  const wm = wind0 + (wind1 - wind0) * 0.52;
  const baseCup=shoots && [7,11,13,23,25].includes(Math.floor(part)) ? 0 : -.32;
  const bL = pt(0.0, -0.78, 0.08, baseCup, wind0);
  const bR = pt(0.0,  0.78, 0.08, baseCup, wind0);
  const mL = pt(0.52, -1.0, 0.14, -0.40, wm);
  const mM = pt(0.52,  0.0, 0.14,  0.44, wm);
  const mR = pt(0.52,  1.0, 0.14, -0.40, wm);
  const tL = pt(1.0, -0.82, 0.04, -0.34, wind1);
  const tR = pt(1.0,  0.82, 0.04, -0.34, wind1);
  m.tri(bL, bR, mM); m.tri(bL, mM, mL); m.tri(bR, mR, mM);
  m.tri(mL, mM, tL); m.tri(mM, mR, tR); m.tri(mM, tR, tL);
}
// Project each branch's direction into the crown. The coarse mesh
// retains the same main attachments. Both sides of a root edge have
// identical wind weight, so its midpoint stays at the wood endpoint.
// A side twig: a flat card of leaves that starts on another card, `from` along it, not on wood (so its picture begins a
// little above the stalk, where the shader's root edge is not).
function twig(m,root,dir,len,crown,radii,part,wind0,wind1,flip) {
  const l=Math.hypot(...dir)||1, [fx,fy,fz]=dir.map(x=>x/l);
  let sx=-fz,sz=fx;const h=Math.hypot(sx,sz)||1;sx/=h;sz/=h;
  // (turned about its own axis by up to a third of a right angle, so no two lie in one plane)
  const r=.5*jit(part*31.7+len*7,3), ux=-sz*fy, uy=sz*fx-sx*fz, uz=sx*fy, c=Math.cos(r), n=Math.sin(r);
  const ax=sx*c+ux*n, ay=uy*n, az=sz*c+uz*n, qx=ux*c-sx*n, qy=uy*c, qz=uz*c-sz*n;
  const at=(u,side)=>{
    const y=.96*side*len*.5, px=root[0]+fx*u*len+ax*y, py=root[1]+fy*u*len+ay*y-.10*len*u*u, pz=root[2]+fz*u*len+az*y;
    const a=(px-crown[0])/radii[0], b=(py-crown[1])/radii[1], d=(pz-crown[2])/radii[2], k=.72/(Math.hypot(a,b,d)||1);
    return m.vert(px,py,pz,a*k+.28*qx,b*k+.28*qy+.26,d*k+.28*qz,wind0+(wind1-wind0)*u,part,.08+.92*u,flip?.5-.5*side:.5+.5*side);
  };
  m.quad(at(0,-1),at(0,1),at(1,1),at(1,-1));
}
function spray(m,root,parent,part,weight,length,count,salt,crown,radii,far=false) {
  // From build 1240 a spray of large cards is one of smaller cards with side twigs: as much leaf to draw, but a crown
  // with an uneven edge and sky in it, where two or three great plates stood on every limb.
  if(leafy)length*=far ? .80 : .84;
  const az=Math.atan2(root[2]-parent[2],root[0]-parent[0]);
  const thorn=part===7, birch=part===23;
  // Follow the twig's elevation as well as its bearing. A leading
  // shoot continues it, then lateral sprays alternate around the axis.
  // Keep the same joints and first three directions in both mesh levels.
  const tilt=Math.atan2(root[1]-parent[1],Math.hypot(root[0]-parent[0],root[2]-parent[2]));
  const heading=Math.cos(az),side=Math.sin(az);
  const incline=thorn ? .18 : Math.min(1.31,Math.max(.09,tilt*.82+.11));
  for(let j=0;j<count;j++){
    if(sprigs){
      const angle=.38*jit(salt,10)+(j-1)*(thorn ? Math.PI : 2.39996323);
      const spread=j===0 ? .09 : (thorn ? 1.08 : .92)+.14*jit(salt,5+j);
      const lateral=Math.cos(angle)*Math.sin(spread);
      const vertical=Math.sin(angle)*Math.sin(spread)*(thorn ? .25 : 1);
      const along=Math.cos(spread)*Math.cos(incline)-vertical*Math.sin(incline);
      const lift=Math.cos(spread)*Math.sin(incline)+vertical*Math.cos(incline);
      const len=length*((j===0?1.11:.95)+.08*jit(salt+31,j));
      const roll=(thorn ? .27 : .64)*Math.cos(angle)+.13*jit(salt+9,j);
      const tip=Math.min(1,weight+.33+.15*Math.abs(jit(salt+7,j)));
      branchCard(m,root,[heading*along-side*lateral,lift,side*along+heading*lateral],
        len*(birch?.87:.99),len,thorn?.085:birch?.36:.16,.23,crown,radii,
        part+.53+.27*jit(salt+2,j),weight,tip,roll,lateral<0,.26);
      if(leafy)for(let k=0;k<(far&&j%2?1:2);k++){
        const f=.40+.16*k+.08*jit(salt+j,21+k), turn=(k?-1:1)*(.95+.25*jit(salt+3*j,k+5));
        const dx=heading*along-side*lateral, dz=side*along+heading*lateral;
        const c=Math.cos(turn), n=Math.sin(turn), rise=lift*(thorn?.4:.55)+(thorn?.05:.24)*jit(salt+k,j+9)+(birch?-.12:.04);
        twig(m,[root[0]+dx*len*f,root[1]+(lift*f-(birch?.10:.03))*len,root[2]+dz*len*f],[dx*c-dz*n,rise,dx*n+dz*c],
          len*(.62+.08*jit(salt+j,k)),crown,radii,part+.50+.30*Math.abs(jit(salt+5,j+k)),weight+(tip-weight)*f,Math.min(1,tip+.06),k===0);
      }
      continue;
    }
    const k=j%3, turn=(k===0?0:k===1?-1.15:1.21)+(j>=3?2.53:0);
    const a=az+turn+.29*jit(salt,j);
    const pitch=(thorn ? .21:k===0 ? .69:k===1 ? .13:.44)+.24*jit(salt+12,j);
    const v=Math.cos(pitch),len=length*(.97+.14*jit(salt+31,j));
    const roll=(thorn ? .31:k===0 ? .87:.52)*((j+salt)%2>1?1:-1)+.26*jit(salt+9,j);
    const tip=Math.min(1,weight+.33+.15*Math.abs(jit(salt+7,j)));
    branchCard(m,root,[Math.cos(a)*v,Math.sin(pitch),Math.sin(a)*v],len*(birch ? .87:.99),
      len,thorn ? .085:birch ? .36:.16,.23,crown,radii,part+.53+.27*jit(salt+2,j),
      weight,tip,roll,((salt+j)&1)===1,.26);
  }
}
function speedCluster(m, c, rx, ry, count, crownC, crownR, part, wind, salt, spread = 1.0, upBias = 0.20) {
  for (let i = 0; i < count; i++) {
    const az = i * 2.39996 + salt * 1.7 + 0.28 * jit(salt + i, 1);
    const ca = Math.cos(az), sa = Math.sin(az);
    const layer = i % 3; // 0: overhanging outer bough, 1: steeply-rolled vertical side-fill spray, 2: sunlit upper crown spray
    const pitch = layer === 0 ? -0.14 + 0.22 * jit(i, salt + 2) : layer === 1 ? 0.16 + 0.26 * jit(i, salt + 3) : 0.46 + 0.22 * jit(i, salt + 4);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rOff = (layer === 2 ? 0.14 : 0.24) * (0.75 + 0.40 * Math.abs(jit(i, salt + 5)));
    const root = [c[0] - ca * rx * rOff, c[1] + (layer === 2 ? 0.20 : layer === 0 ? -0.22 : 0.0) * ry, c[2] - sa * rx * rOff];
    const len = rx * spread * (layer === 2 ? 1.18 : 1.38) * (0.86 + 0.28 * Math.abs(jit(i, salt + 6)));
    const w = rx * spread * (layer === 1 ? 1.30 : layer === 2 ? 1.14 : 1.26) * (0.86 + 0.26 * Math.abs(jit(i, salt + 7)));
    // Steep crossed roll on layer 1 (+-62 deg) gives full sculpted volume from eye-level horizontal views (zero flat pancakes!)
    const roll = layer === 1 ? ((i & 1) ? 1.08 : -1.08) + 0.14 * jit(i, salt + 8)
      : layer === 0 ? ((i & 1) ? 0.50 : -0.50) + 0.16 * jit(i, salt + 8)
      : 0.36 * jit(i, salt + 8);
    const tone = part + 0.20 + 0.74 * ((i * 0.37 + salt * 0.19) % 1);
    branchCard(m, root, [ca * cp, sp, sa * cp], w, len, layer === 0 ? 0.34 : 0.16, 0.40, crownC, crownR, tone, wind * 0.68, wind, roll, (i & 1) === 1, upBias);
  }
}
// Solid 3D opaque tapering central rachis/midrib spine (u = -1 -> NEVER alpha-discarded!).
// Physically welds every palm frond, tree fern frond, banana leaf, and sword fern directly into the crownshaft!
function solidRachis(m, pts, r0, r1, az, part, wind0, wind1, frac = 0.85, stride = 1) {
  const ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
  const maxIdx = Math.max(1, Math.round((pts.length - 1) * frac));
  const picks = [];
  for (let s = 0; s < maxIdx; s += stride) picks.push(s);
  if (picks[picks.length - 1] !== maxIdx) picks.push(maxIdx);
  const first = m.v.length / 10, nP = picks.length;
  for (let k = 0; k < nP; k++) {
    const u = k / Math.max(nP - 1, 1);
    const [px, py, pz, pitch] = pts[picks[k]];
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const ux = -sp * ca, uy = cp, uz = -sp * sa;
    const r = r0 + (r1 - r0) * Math.pow(u, 0.72);
    const w = wind0 + (wind1 - wind0) * u;
    m.vert(px + ux * r * 0.7, py + uy * r * 0.7, pz + uz * r * 0.7, ux, uy, uz, w, part);
    m.vert(px + sx * r, py - uy * r * 0.45, pz + sz * r, sx * 0.85 - ux * 0.4, -uy * 0.4, sz * 0.85 - uz * 0.4, w, part);
    m.vert(px - sx * r, py - uy * r * 0.45, pz - sz * r, -sx * 0.85 - ux * 0.4, -uy * 0.4, -sz * 0.85 - uz * 0.4, w, part);
  }
  for (let k = 0; k < nP - 1; k++) {
    const a = first + k * 3, b = a + 3;
    m.quad(a, b, b + 1, a + 1);
    m.quad(a + 1, b + 1, b + 2, a + 2);
    m.quad(a + 2, b + 2, b, a);
  }
}
// Lush 3D crossed hanging leafy jungle vine / liana curtain (part 35 -> folLayer 10 in PLANTS!).
// Hangs straight down from rainforest limbs and sways gently in the tropical breeze.
function vineCurtain(m, anchor, len, width, wind0, wind1, salt) {
  const segs = 4;
  for (let p = 0; p < 2; p++) {
    const az = salt * 2.1 + p * 1.48;
    const sx = Math.cos(az) * width * 0.5, sz = Math.sin(az) * width * 0.5;
    const nx = -Math.sin(az), nz = Math.cos(az);
    const first = m.v.length / 10;
    const tone = 35 + 0.22 + 0.68 * ((salt * 0.37 + p * 0.29) % 1);
    const flip = (p & 1) === 1;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const swayX = Math.sin(u * 4.4 + salt * 3.1) * 0.14 * (0.3 + u);
      const swayZ = Math.cos(u * 3.9 + salt * 2.3) * 0.14 * (0.3 + u);
      const px = anchor[0] + swayX, py = anchor[1] - u * len, pz = anchor[2] + swayZ;
      const w = wind0 + (wind1 - wind0) * u;
      const taper = 1.0 - 0.18 * u;
      // u=0 at bottom of card (anchor) or u=1 at top? In PLANTS cardUV = vec2f(vv, 1 - u), so u=0 -> cardUV.y=1 (bottom), u=1 -> cardUV.y=0 (top).
      // For hanging vines, anchor at top (cardUV.y = 0 -> u = 1) and hanging tip at bottom (cardUV.y = 1 -> u = 0)!
      const cu = 1.0 - u;
      m.vert(px - sx * taper, py, pz - sz * taper, nx, 0.18, nz, w, tone, cu, flip ? 1 : 0);
      m.vert(px + sx * taper, py, pz + sz * taper, -nx, 0.18, -nz, w, tone, cu, flip ? 0 : 1);
    }
    for (let s = 0; s < segs; s++) {
      const a = first + s * 2;
      m.quad(a, a + 2, a + 3, a + 1);
    }
  }
}
// Sculpted conifer tier shell (used ONLY for ultra-fast FAR LOD meshes; near conifers are pure 3D limbs + SpeedTree boughs!).
function pineTierCore(m, yBot, yTop, rBot, rTop, seg, part, wind0, wind1, salt) {
  const topI = m.v.length / 10;
  for (let i = 0; i < seg; i++) {
    const a = (i + 0.5) / seg * Math.PI * 2 + salt * 0.7;
    const k = 1 + 0.14 * jit(salt + i, 11);
    m.vert(Math.cos(a) * rTop * k, yTop, Math.sin(a) * rTop * k, Math.cos(a) * 0.45, 0.88, Math.sin(a) * 0.45, wind1, part + 0.62 + 0.24 * ((i * 0.31) % 1));
  }
  const midI = m.v.length / 10;
  for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2 + salt * 0.7;
    const lobe = (i & 1) ? 1.18 : 0.74;
    const k = lobe * (0.94 + 0.16 * jit(salt + i, 13));
    const sag = (i & 1) ? -0.26 * Math.min(rBot, 1.8) : 0.08;
    const nx = Math.cos(a), nz = Math.sin(a);
    m.vert(nx * rBot * k, yBot + sag, nz * rBot * k, nx * 0.62, 0.72, nz * 0.62, wind0, part + 0.46 + 0.36 * ((i & 1) ? 0.9 : 0.25));
  }
  const botC = m.vert(0, yBot + (yTop - yBot) * 0.18, 0, 0, -1, 0, wind0 * 0.65, part + 0.08);
  for (let i = 0; i < seg; i++) {
    const ni = (i + 1) % seg;
    m.quad(topI + i, midI + i, midI + ni, topI + ni);
    m.tri(botC, midI + ni, midI + i);
  }
}

const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- 1. PALMS (Tall Curved Coconut/Date Palm, Dramatic Sweeping Leaning Oasis Palm, Tall Tropical Rainforest Palm) ----
// Every single frond originates at the EXACT CENTER of the solid bulbous crownshaft & coconut cluster and carries a
// SOLID OPAQUE 3D tapering central rachis spine fused straight into the crownshaft (ZERO floating fronds from ANY angle!).
const PALM_GREEN = 16, PALM_DEAD = 3;
const PALM_FRONDS = (() => {
  const f = [];
  for (let i = 0; i < PALM_GREEN; i++) {
    const age = Math.pow(i / (PALM_GREEN - 1), 0.78);
    f.push({ az: i * 2.39996 + 0.25, age, dead: false,
      pitch: 1.08 - 1.38 * age + 0.10 * jit(i, 1),
      droop: 0.55 + 1.08 * age + 0.14 * jit(i, 2),
      len: 3.3 + 1.45 * smooth01(0.0, 0.55, age) + 0.22 * jit(i, 3),
      half: 0.64 + 0.08 * jit(i, 4), y: 0.24 - 0.52 * age });
  }
  for (let i = 0; i < PALM_DEAD; i++) {
    f.push({ az: i / PALM_DEAD * Math.PI * 2 + 0.8 + 0.35 * jit(i, 5), age: 1, dead: true,
      pitch: -1.08 - 0.18 * jit(i, 6), droop: 0.20, len: 2.6 + 0.35 * jit(i, 7), half: 0.34, y: -0.34 - 0.10 * Math.abs(jit(i, 8)) });
  }
  return f;
})();
const FAR_FROND_W = 1.22;
const PALM_FAR = [...PALM_FRONDS.keys()].filter(i => PALM_FRONDS[i].dead ? (i - PALM_GREEN) % 2 === 0 : i % 2 === 0);

function frondPathAt(crown, fr, segs, lenScale = 1.0) {
  const ca = Math.cos(fr.az), sa = Math.sin(fr.az), pts = [];
  // Start at the EXACT crownshaft centerline (0.0 outward offset -> physically welded inside the crownshaft!)
  let px = crown[0], py = crown[1] + fr.y, pz = crown[2], pitch = fr.pitch;
  const L = fr.len * lenScale;
  for (let s = 0; s <= segs; s++) {
    pts.push([px, py, pz, pitch]);
    const u = (s + 0.5) / segs, step = L / segs, cp = Math.cos(pitch);
    px += cp * ca * step; py += Math.sin(pitch) * step; pz += cp * sa * step;
    pitch -= fr.droop / segs * (0.45 + 1.15 * u);
  }
  return pts;
}
const frondPath = (fr, segs) => frondPathAt(CROWN, fr, segs, 1.0);
// Full feathery profile right from the crownshaft out to a sweeping pointed tip (wide enough near u=0 so cards connect solidly!)
const frondHalf = (fr, u) => fr.half * (0.20 + 0.80 * smooth01(0.02, 0.22, u)) * (1 - 0.86 * Math.pow(u, 1.65));

function buildPalm(cfg, far = false) {
  const m = meshBuilder();
  const { crown, partT, partF, rBase, rTop, curve, lenScale = 1.0, deadCount = PALM_DEAD, coconuts = 5 } = cfg;
  const ts = far ? [0, 0.33, 0.67, 1.0] : [0, 0.05, 0.14, 0.27, 0.42, 0.58, 0.74, 0.88, 1.0];
  const sides = far ? 5 : 8;
  ts.forEach((t, j) => {
    const c = curve(t);
    const flare = (rBase - rTop) * Math.pow(Math.max(0, 1 - t * 5.2), 2.1);
    const collar = 0.08 * smooth01(0.86, 1.0, t);
    // Subtle 3D annular palm trunk ring ridges along the length!
    const ring = far ? 0 : ((j & 1) ? 0.012 : -0.008) * (1 - Math.max(0, 1 - t * 6));
    const r = rTop + (rBase * 0.48 - rTop) * (1 - t) + flare + collar + ring;
    const w = t * t * 0.30;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0.14, Math.sin(a), w, partT + ((j & 1) ? 0.68 : 0.34));
    }
  });
  for (let j = 0; j < ts.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  // Solid bulbous fibrous crownshaft capping the exact top of the trunk so every frond springs out of solid mass!
  const csRings = far
    ? [[-0.30, rTop * 1.15], [0.10, rTop * 1.40], [0.42, 0.06]]
    : [[-0.45, rTop * 1.10], [-0.15, rTop * 1.48], [0.15, rTop * 1.42], [0.42, rTop * 0.65], [0.58, 0.04]];
  const csFirst = m.v.length / 10, csSides = far ? 5 : 8;
  csRings.forEach(([dy, r], j) => {
    for (let i = 0; i < csSides; i++) {
      const a = i / csSides * Math.PI * 2;
      m.vert(crown[0] + Math.cos(a) * r, crown[1] + dy, crown[2] + Math.sin(a) * r, Math.cos(a) * 0.85, 0.45, Math.sin(a) * 0.85, 0.30, partT + 0.22 + 0.12 * (j & 1));
    }
  });
  for (let j = 0; j < csRings.length - 1; j++) for (let i = 0; i < csSides; i++) {
    const a = csFirst + j * csSides + i, b = csFirst + j * csSides + (i + 1) % csSides;
    m.quad(a, a + csSides, b + csSides, b);
  }
  // Flared root strands underground (visible when uprooted or cut)
  for (let r = 0; r < (far ? 0 : 5); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.18 + sx * 0.12, 0.14, sa * 0.18 + sz * 0.12, ca, 0.3, sa, 0, partT + 0.12);
    const b = m.vert(ca * 0.18 - sx * 0.12, 0.14, sa * 0.18 - sz * 0.12, ca, 0.3, sa, 0, partT + 0.12);
    const c = m.vert(ca * 0.65, -0.55, sa * 0.65, ca, 0.3, sa, 0, partT + 0.12);
    const d = m.vert(ca * (1.05 + 0.2 * (r % 2)), -1.25 - 0.2 * (r % 3), sa * (1.05 + 0.2 * (r % 2)), ca, 0.3, sa, 0, partT + 0.12);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  m.trunk = m.idx.length;
  // Tucked coconut / date cluster clasping snugly right under the crownshaft (near only)
  for (let k = 0; k < (far ? 0 : coconuts); k++) {
    const az = k / coconuts * Math.PI * 2 + 0.6, ca = Math.cos(az), sa = Math.sin(az);
    const cx = crown[0] + ca * (rTop * 1.25), cy = crown[1] - 0.32 - 0.08 * (k & 1), cz = crown[2] + sa * (rTop * 1.25);
    const r = 0.14 + 0.03 * (k % 2);
    const top = m.vert(cx, cy + r, cz, 0, 1, 0, 0.32, partF + 0.08);
    const mid = m.v.length / 10;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      m.vert(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r, Math.cos(a), 0.0, Math.sin(a), 0.33, partF + 0.08);
    }
    const bot = m.vert(cx, cy - r * 1.1, cz, 0, -1, 0, 0.34, partF + 0.08);
    for (let i = 0; i < 5; i++) { m.tri(top, mid + (i + 1) % 5, mid + i); m.tri(bot, mid + i, mid + (i + 1) % 5); }
  }
  // Fronds: SOLID 3D fused opaque central rachis spine + V-folded feathered alpha-cutout leaflet blades!
  const list = far ? PALM_FAR : PALM_FRONDS.map((_, i) => i).filter(i => i < PALM_GREEN + deadCount);
  for (const fi of list) {
    const fr = PALM_FRONDS[fi], segs = far ? (fr.dead ? 2 : 3) : (fr.dead ? 3 : 5);
    const ca = Math.cos(fr.az), sa = Math.sin(fr.az), sx = -sa, sz = ca;
    const tone = fr.dead ? 0.02 + 0.03 * ((fi * 0.37) % 1) : 0.14 + 0.82 * ((fi * 0.61 + 0.2) % 1);
    const pts = frondPathAt(crown, fr, segs, lenScale);
    const w0 = 0.30 * (fr.dead ? 0.45 : 1), w1 = 1.0 * (fr.dead ? 0.45 : 1);
    // 1) Solid opaque 3D curving rachis/midrib welded directly into crownshaft center (NEVER alpha-discarded!)
    if (!far) solidRachis(m, pts, fr.dead ? 0.028 : 0.046, 0.009, fr.az, partF + (fr.dead ? 0.04 : 0.42), w0, w1, 0.82, 2);
    // 2) Dual V-folded feathery leaflet blades attached seamlessly along the exact same spine!
    const first = m.v.length / 10, flipF = (fi & 1) === 1;
    pts.forEach(([px, py, pz, pitch], s) => {
      const u = s / segs, half = frondHalf(fr, u) * lenScale * (far ? FAR_FROND_W : (s & 1 ? 0.95 : 1.04));
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const ux = -sp * ca, uy = cp, uz = -sp * sa;
      const fold = half * (fr.dead ? 0.68 : 0.46), w = (0.30 + 0.70 * u) * (fr.dead ? 0.45 : 1), part = partF + tone * 0.99;
      const cu = far ? -1 : u;
      m.vert(px + sx * half - ux * fold, py - uy * fold, pz + sz * half - uz * fold, ux + sx * 0.45, uy, uz + sz * 0.45, w, part, cu, flipF ? 1 : 0);
      m.vert(px, py + 0.015, pz, ux, uy, uz, w, part, cu, 0.5);
      m.vert(px - sx * half - ux * fold, py - uy * fold, pz - sz * half - uz * fold, ux - sx * 0.45, uy, uz - sz * 0.45, w, part, cu, flipF ? 0 : 1);
    });
    for (let s = 0; s < segs; s++) {
      const a = first + s * 3;
      m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2);
    }
  }
  return m;
}

function palm(far = false) {
  return buildPalm({
    crown: CROWN, partT: 0, partF: 1, rBase: 0.40, rTop: 0.16, lenScale: 1.0, deadCount: 3, coconuts: 5,
    curve: t => [CROWN[0] * t * t, CROWN[1] * t, 0],
  }, far);
}
function leanpalm(far = false) {
  // Dramatic sweeping arched oasis beach palm (cubic Bezier swooping low over sand/water then curving up into the crown!)
  return buildPalm({
    crown: LEAN_CROWN, partT: 28, partF: 29, rBase: 0.38, rTop: 0.15, lenScale: 0.95, deadCount: 2, coconuts: 5,
    curve: t => {
      const mt = 1 - t;
      const x = 3 * mt * mt * t * 1.85 + 3 * mt * t * t * 3.55 + t * t * t * LEAN_CROWN[0];
      const y = 3 * mt * mt * t * 0.85 + 3 * mt * t * t * 3.15 + t * t * t * LEAN_CROWN[1];
      return [x, y, 0];
    },
  }, far);
}
function junglepalm(far = false) {
  // Tall slender emerald tropical rainforest palm rising above lakeshores & clearings
  return buildPalm({
    crown: JUNGLE_CROWN, partT: 30, partF: 31, rBase: 0.36, rTop: 0.15, lenScale: 1.08, deadCount: 1, coconuts: 4,
    curve: t => [JUNGLE_CROWN[0] * Math.sin(t * Math.PI * 0.55), JUNGLE_CROWN[1] * t, 0.18 * Math.sin(t * Math.PI)],
  }, far);
}

// ---- Geometry Helpers for Trunks, Curved Limbs, Roots, and Far Silhouettes ----
function tube(m, pts, sides, part, wind) {
  const first = m.v.length / 10;
  pts.forEach((p, j) => {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2 + j * 0.4;
      m.vert(p[0] + Math.cos(a) * p[3], p[1], p[2] + Math.sin(a) * p[3], Math.cos(a), 0.12, Math.sin(a), wind(j / Math.max(pts.length - 1, 1)), part + ((j & 1) ? 0.68 : 0.32));
    }
  });
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = first + j * sides + i, b = first + j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  return first;
}
function limb(m, from, to, r, part, w0, w1, sides = 4) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], l = Math.hypot(dx, dy, dz) || 1;
  let ax = -dz, az = dx; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
  const bx = dy * az / l, by = (dz * ax - dx * az) / l, bz = -dy * ax / l;
  const first = m.v.length / 10;
  for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    m.vert(from[0] + (ax * c + bx * sn) * r, from[1] + by * sn * r, from[2] + (az * c + bz * sn) * r, ax * c + bx * sn, by * sn + 0.2, az * c + bz * sn, w0, part + 0.55);
  }
  const tip = m.vert(to[0], to[1], to[2], dx / l, dy / l, dz / l, w1, part + 0.78);
  for (let i = 0; i < sides; i++) m.tri(first + i, tip, first + (i + 1) % sides);
}
// Sculpted organic clump (ONLY used for ultra-cheap FAR LOD meshes; NEVER used inside near hero trees!)
// Keep three sheets of the original leaf spray at middle distance. One
// faces up, one fills the side and one droops over the branch. Their UVs
// feed the same cutout pipeline and mip chain as the close-up foliage.
function bough(m,c,rx,ry,part,wind,salt,crown,radii,segments){
  if(boughs){
    speedCluster(m,c,rx,ry,3,crown,radii,part,wind,salt,1.32,.26);
  }else clump(m,c,rx,ry,part,wind,2,segments,salt,part===23||part===25 ? .28 : part===11 ? .25 : .24);
}
function clump(m, c, rx, ry, part, wind, rings, seg, salt, rag = 0.24) {
  const top = m.vert(c[0], c[1] + ry, c[2], 0, 1, 0, wind, part + 0.85);
  const first = m.v.length / 10;
  for (let j = 1; j <= rings; j++) {
    const v = j / (rings + 1), el = Math.PI * (0.5 - v), cy = Math.sin(el), cr = Math.cos(el);
    for (let i = 0; i < seg; i++) {
      const a = (i + 0.5 * (j & 1)) / seg * Math.PI * 2, k = 1 + rag * jit(salt + i, j);
      const nx = Math.cos(a) * cr, nz = Math.sin(a) * cr;
      const y = cy < 0 ? cy * 0.55 : cy;
      m.vert(c[0] + nx * rx * k, c[1] + y * ry * k, c[2] + nz * rx * k, nx, cy * 1.2 + 0.2, nz, wind * (0.7 + 0.3 * k), part + 0.15 + 0.8 * ((i * 0.37 + j * 0.23 + salt * 0.11) % 1));
    }
  }
  const bot = m.vert(c[0], c[1] - ry * 0.5, c[2], 0, -1, 0, wind * 0.8, part + 0.1);
  for (let i = 0; i < seg; i++) m.tri(top, first + i, first + (i + 1) % seg);
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
    const a = first + j * seg + i, b = first + j * seg + (i + 1) % seg;
    m.quad(a, a + seg, b + seg, b);
  }
  const last = first + (rings - 1) * seg;
  for (let i = 0; i < seg; i++) m.tri(bot, last + (i + 1) % seg, last + i);
}
const roots5 = (m, part, spread = 1) => {
  for (let r = 0; r < 5; r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.16 + sx * 0.12, 0.20, sa * 0.16 + sz * 0.12, ca, 0.3, sa, 0, part + 0.1);
    const b = m.vert(ca * 0.16 - sx * 0.12, 0.20, sa * 0.16 - sz * 0.12, ca, 0.3, sa, 0, part + 0.1);
    const c = m.vert(ca * 0.72 * spread, -0.5, sa * 0.72 * spread, ca, 0.3, sa, 0, part + 0.1);
    const d = m.vert(ca * 1.22 * spread, -1.1 - 0.2 * (r % 3), sa * 1.22 * spread, ca, 0.3, sa, 0, part + 0.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
};

// ---- 2. SNOW / ALPINE CONIFERS (Norway Spruce, Towering Douglas Fir / Redwood Giant, Alpine Golden Larch) ----

// Alpine Norway Spruce (Rebuilt from Scratch!): matches real Norway Spruce & RDR2 mountain spruce references!
// Visible dark tapering trunk + 12 drooping woody limbs + 9 irregular ragged whorls of 44 cupped spruce bough cards
// sweeping nearly to the ground (y = 1.0 m) up to a feathered natural spire tip (ZERO geometric cone core on near!).
function pine(far = false) {
  const m = meshBuilder(), H = 11.4, sides = far ? 4 : 8;
  const rings = far
    ? [[0, 0.26, 0], [0.50, 0.14, 0.24], [0.92, 0.03, 0.58]]
    : [[0, 0.34, 0], [0.08, 0.26, 0.03], [0.22, 0.21, 0.11], [0.44, 0.16, 0.24], [0.68, 0.10, 0.44], [0.88, 0.048, 0.64], [0.98, 0.018, 0.78]];
  rings.forEach(([fr, r, w], j) => {
    const cx = Math.sin(fr * 2.5) * 0.05, cz = Math.cos(fr * 2.1) * 0.04;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(cx + Math.cos(a) * r, fr * H, cz + Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), w, 4 + ((j & 1) ? 0.55 : 0.25));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  if (!far) roots5(m, 4, 1.0);
  m.trunk = m.idx.length;
  if (far) {
    for (let t = 0; t < 5; t++) {
      const u0 = t / 5, u1 = (t + 1) / 5;
      pineTierCore(m, 1.1 + u0 * 8.4, Math.min(11.3, 3.1 + u0 * 8.4), 2.75 - u0 * 2.15, Math.max(0.12, 2.4 - u1 * 2.2), 6, 5, 0.2 + 0.5 * u0, 0.3 + 0.55 * u1, t * 2.7 + 1.1);
    }
    return m;
  }
  // Real dark woody drooping boughs peeking out between evergreen needle skirts
  for (let k = 0; k < 12; k++) {
    const u = k / 12, y = 1.15 + u * 6.4, az = k * 2.39996 + 0.5, rad = (2.15 - u * 1.45) * (0.88 + 0.24 * Math.abs(jit(k, 9)));
    limb(m, [0, y, 0], [Math.cos(az) * rad, y - 0.34 * (1 - u * 0.65), Math.sin(az) * rad], 0.052 * (1 - 0.45 * u), 4, 0.12 + 0.35 * u, 0.38 + 0.45 * u);
  }
  // 9 dense irregular ragged whorls (44 cupped drooping spruce bough cards) from y = 0.85 m all the way to spire tip!
  const cC = [0, 4.4, 0], cR = [2.9, 6.8, 2.9];
  const nWhorls = 9;
  for (let t = 0; t < nWhorls; t++) {
    const u = t / (nWhorls - 1);
    const y0 = 0.85 + u * 8.85;
    // Slight wide skirt at base, natural ragged star silhouette tapering gracefully to a sharp leader tip
    const rad = (2.88 * Math.pow(1 - u * 0.86, 0.88)) + 0.18;
    const perW = t >= 7 ? 3 : t >= 5 ? 4 : t >= 2 ? 5 : 6;
    for (let i = 0; i < perW; i++) {
      const az = i / perW * Math.PI * 2 + t * 1.37 + 0.24 * jit(t * 11 + i, 3);
      const ca = Math.cos(az), sa = Math.sin(az);
      const steep = ((i + t) & 1) === 1;
      const pitch = (-0.34 + u * 0.82) + 0.12 * jit(i, t + 9);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const bLen = rad * (0.88 + 0.30 * Math.abs(jit(t * 7 + i, 2)));
      const bW = bLen * (0.98 + 0.20 * (1 - u));
      const roll = steep ? (((i >> 1) & 1) ? 0.94 : -0.94) + 0.16 * jit(i, t + 4) : 0.34 * jit(i, t + 4);
      const tone = 5 + 0.24 + 0.70 * ((i * 0.37 + t * 0.23) % 1);
      branchCard(m, [ca * 0.08, y0 + 0.34 * jit(i, t), sa * 0.08], [ca * cp, sp, sa * cp],
        bW, bLen, 0.56 * (1 - 0.58 * u), 0.44, cC, cR, tone, 0.20 + 0.50 * u, 0.42 + 0.58 * u,
        roll, ((i + t) & 1) === 1, 0.30);
    }
  }
  // Feathered upper leader tip sprays (3 steep angled boughs completing the classic pointed Norway Spruce spire!)
  for (let i = 0; i < 3; i++) {
    const az = i * 2.094 + 0.4, ca = Math.cos(az), sa = Math.sin(az);
    branchCard(m, [ca * 0.04, 9.75, sa * 0.04], [ca * 0.32, 0.94, sa * 0.32], 0.92, 1.95, 0.08, 0.28, cC, cR, 5 + 0.65 + 0.2 * (i / 3), 0.78, 1.0, 0.15, (i & 1) === 1, 0.35);
  }
  return m;
}

// Towering Redwood / Douglas Fir Giant (parts 18/19, H = 19.5 m): matches UE5 Redwood & RDR2 Tall Trees cathedral photos!
// Massive deeply-furrowed flared reddish-brown trunk rising cleanly 7.4 m with gnarled broken lower branch stubs,
// crowned by heavy spreading limbs and 40 layered stately ragged conifer bough clusters!
function douglas(far = false) {
  const m = meshBuilder(), H = 19.4, sides = far ? 5 : 9;
  const rings = far
    ? [[0, 0.65, 0], [0.45, 0.38, 0.12], [0.92, 0.06, 0.42]]
    : [[0, 0.80, 0], [0.05, 0.58, 0.01], [0.14, 0.46, 0.04], [0.30, 0.38, 0.10], [0.50, 0.30, 0.18], [0.70, 0.20, 0.30], [0.86, 0.10, 0.44], [0.97, 0.03, 0.58]];
  rings.forEach(([fr, r, w], j) => {
    const cx = Math.sin(fr * 1.9) * 0.08, cz = Math.cos(fr * 1.7) * 0.06;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      // Fluted root buttress ribs near the base (like giant coastal redwoods!)
      const flute = fr < 0.15 ? 1 + 0.18 * Math.cos(a * 5) * (1 - fr / 0.15) : 1;
      m.vert(cx + Math.cos(a) * r * flute, fr * H, cz + Math.sin(a) * r * flute, Math.cos(a), 0.08, Math.sin(a), w, 18 + ((j & 1) ? 0.62 : 0.28));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  if (!far) roots5(m, 18, 1.55);
  m.trunk = m.idx.length;
  if (far) {
    for (let t = 0; t < 5; t++) {
      const u0 = t / 5, u1 = (t + 1) / 5;
      pineTierCore(m, 7.2 + u0 * 10.6, Math.min(19.6, 9.8 + u0 * 10.6), 3.6 - u0 * 2.7, Math.max(0.18, 3.1 - u1 * 2.8), 6, 19, 0.2 + 0.4 * u0, 0.3 + 0.5 * u1, t * 3.1 + 2.3);
    }
    return m;
  }
  // Gnarled broken dead lower stubs along the tall cathedral lower trunk (y = 3.2..7.2 m)
  for (let s = 0; s < 5; s++) {
    const az = s * 2.39996 + 1.1, y = 3.4 + s * 0.85, rad = 0.75 + 0.45 * Math.abs(jit(s, 3));
    limb(m, [0, y, 0], [Math.cos(az) * rad, y - 0.18, Math.sin(az) * rad], 0.075, 18, 0.08, 0.14);
  }
  // Heavy dark upper canopy limbs + 40 layered ragged long-needle Douglas Fir boughs (y = 7.4..19.6 m)
  const cC = [0, 12.6, 0], cR = [4.0, 6.8, 4.0];
  const nWhorls = 8;
  for (let t = 0; t < nWhorls; t++) {
    const u = t / (nWhorls - 1);
    const y0 = 7.4 + u * 10.4;
    const rad = (3.85 * Math.pow(1 - u * 0.82, 0.78)) + 0.35;
    const perW = t >= 6 ? 3 : t >= 4 ? 4 : 5;
    for (let i = 0; i < perW; i++) {
      const az = i / perW * Math.PI * 2 + t * 1.48 + 0.26 * jit(t * 9 + i, 5);
      const ca = Math.cos(az), sa = Math.sin(az);
      if (t < 5 && (i & 1) === 0) limb(m, [0, y0, 0], [ca * rad * 0.72, y0 - 0.22 * (1 - u), sa * rad * 0.72], 0.11 * (1 - 0.45 * u), 18, 0.18 + 0.25 * u, 0.32 + 0.38 * u);
      const steep = ((i + t) & 1) === 1;
      const pitch = (-0.24 + u * 0.60) + 0.12 * jit(i, t + 7);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const bLen = rad * (0.90 + 0.26 * Math.abs(jit(t * 5 + i, 4)));
      const bW = bLen * (1.00 + 0.18 * (1 - u));
      const roll = steep ? (((i >> 1) & 1) ? 0.90 : -0.90) + 0.16 * jit(i, t + 2) : 0.34 * jit(i, t + 2);
      const tone = 19 + 0.22 + 0.72 * ((i * 0.41 + t * 0.29) % 1);
      branchCard(m, [ca * 0.16, y0 + 0.45 * jit(i, t), sa * 0.16], [ca * cp, sp, sa * cp],
        bW, bLen, 0.44 * (1 - 0.48 * u), 0.42, cC, cR, tone, 0.22 + 0.42 * u, 0.38 + 0.54 * u,
        roll, ((i + t) & 1) === 1, 0.26);
    }
  }
  for (let i = 0; i < 3; i++) {
    const az = i * 2.094 + 0.8, ca = Math.cos(az), sa = Math.sin(az);
    branchCard(m, [ca * 0.06, 17.6, sa * 0.06], [ca * 0.34, 0.94, sa * 0.34], 1.25, 2.35, 0.08, 0.26, cC, cR, 19 + 0.68 + 0.2 * (i / 3), 0.66, 0.92, 0.16, (i & 1) === 1, 0.34);
  }
  return m;
}

// Alpine Mountain Larch (parts 20/21, H = 13.0 m): slender graceful feathery bright yellow-green conifer
// creating gorgeous golden-lime alpine contrast alongside dark Norway Spruces & Douglas Firs!
function larch(far = false) {
  const m = meshBuilder(), H = 13.0, sides = far ? 4 : 7;
  const rings = far
    ? [[0, 0.22, 0], [0.5, 0.12, 0.25], [0.92, 0.03, 0.62]]
    : [[0, 0.27, 0], [0.10, 0.20, 0.04], [0.30, 0.15, 0.16], [0.55, 0.10, 0.34], [0.78, 0.06, 0.55], [0.97, 0.018, 0.80]];
  rings.forEach(([fr, r, w], j) => {
    const cx = Math.sin(fr * 2.8) * 0.07, cz = Math.cos(fr * 2.2) * 0.05;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(cx + Math.cos(a) * r, fr * H, cz + Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), w, 20 + ((j & 1) ? 0.6 : 0.3));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  if (!far) roots5(m, 20, 0.85);
  m.trunk = m.idx.length;
  if (far) {
    for (let t = 0; t < 4; t++) {
      const u0 = t / 4, u1 = (t + 1) / 4;
      pineTierCore(m, 2.0 + u0 * 9.0, Math.min(13.0, 4.8 + u0 * 9.0), 1.95 - u0 * 1.45, Math.max(0.10, 1.65 - u1 * 1.5), 5, 21, 0.2 + 0.5 * u0, 0.35 + 0.55 * u1, t * 2.9 + 4.1);
    }
    return m;
  }
  for (let k = 0; k < 8; k++) {
    const u = k / 8, y = 2.2 + u * 6.8, az = k * 2.39996 + 0.9, rad = 1.45 - u * 0.85;
    limb(m, [0, y, 0], [Math.cos(az) * rad, y - 0.12 + 0.25 * u, Math.sin(az) * rad], 0.042 * (1 - 0.45 * u), 20, 0.15 + 0.35 * u, 0.40 + 0.45 * u);
  }
  const cC = [0, 6.2, 0], cR = [2.1, 6.0, 2.1];
  const nWhorls = 8;
  for (let t = 0; t < nWhorls; t++) {
    const u = t / (nWhorls - 1);
    const y0 = 1.65 + u * 9.55;
    const rad = (2.15 * Math.pow(1 - u * 0.84, 0.82)) + 0.20;
    const perW = t >= 6 ? 3 : t >= 4 ? 4 : 5;
    for (let i = 0; i < perW; i++) {
      const az = i / perW * Math.PI * 2 + t * 1.52 + 0.26 * jit(t * 7 + i, 8);
      const ca = Math.cos(az), sa = Math.sin(az);
      const steep = ((i + t) & 1) === 1;
      const pitch = (-0.20 + u * 0.70) + 0.12 * jit(i, t + 5);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const bLen = rad * (0.88 + 0.26 * Math.abs(jit(t * 5 + i, 6)));
      const roll = steep ? (((i >> 1) & 1) ? 0.94 : -0.94) + 0.16 * jit(i, t + 3) : 0.36 * jit(i, t + 3);
      const tone = 21 + 0.24 + 0.72 * ((i * 0.37 + t * 0.29) % 1);
      branchCard(m, [ca * 0.08, y0 + 0.36 * jit(i, t), sa * 0.08], [ca * cp, sp, sa * cp],
        bLen * 1.04, bLen, 0.48 * (1 - 0.50 * u), 0.40, cC, cR, tone, 0.22 + 0.48 * u, 0.45 + 0.55 * u,
        roll, ((i + t) & 1) === 1, 0.28);
    }
  }
  for (let i = 0; i < 3; i++) {
    const az = i * 2.094 + 0.2, ca = Math.cos(az), sa = Math.sin(az);
    branchCard(m, [ca * 0.03, 11.3, sa * 0.03], [ca * 0.28, 0.96, sa * 0.28], 0.72, 1.85, 0.06, 0.26, cC, cR, 21 + 0.72, 0.80, 1.0, 0.14, (i & 1) === 1, 0.34);
  }
  return m;
}

// ---- 3. PRAIRIE / TEMPERATE WOODLAND TREES (Silver Birch/Aspen, Woodland Oak, Prairie Ponderosa Pine) ----

// Silver Birch / Quaking Aspen (parts 22/23, H = 13.4 m): matches RDR2 Birch woodland reference!
// Tall slender sinuous chalky-white black-knotted trunk splitting high into fine delicate ascending white limbs & forks,
// clothed in airy widely-spaced backlit golden-green leaf clusters so trunks & sky shine right through!
function birch(far = false) {
  const m = meshBuilder(), sides = far ? 4 : 7;
  tube(m, [
    [0, 0, 0, 0.28], [0.06, 1.8, 0.02, 0.20], [0.16, 4.4, -0.04, 0.16],
    [0.10, 7.2, 0.06, 0.12], [0.18, 9.8, 0.02, 0.075], [0.12, 12.2, -0.02, 0.03]
  ], sides, 22, t => 0.32 * t * t);
  if (!far) roots5(m, 22, 0.85);
  m.trunk = m.idx.length;
  const limbs = [
    [[0.14, 4.6, -0.03], [1.95, 7.2, 0.85], [2.75, 8.8, 1.20]],
    [[0.12, 5.4, 0.02], [-1.70, 7.8, 1.15], [-2.55, 9.4, 1.60]],
    [[0.11, 6.2, 0.04], [-0.85, 8.6, -1.75], [-1.35, 10.2, -2.50]],
    [[0.12, 7.0, 0.05], [1.25, 9.5, -1.55], [1.85, 11.1, -2.15]],
    [[0.15, 8.0, 0.04], [1.55, 10.6, 1.30], [2.10, 12.1, 1.75]],
    [[0.16, 8.6, 0.03], [-1.50, 11.2, -0.70], [-2.05, 12.6, -0.95]],
    [[0.15, 9.6, 0.01], [0.25, 11.8, 1.15], [0.40, 13.1, 1.45]],
  ];
  const cC = [0.12, 9.6, 0.0], cR = [3.6, 4.0, 3.6];
  if(shoots){
    const trunk=[.12,12.2,-.02];
    limbs.forEach(([a,mid,tip],i)=>{
      if(far && i%2)return;
      if(far)limb(m,a,tip,.095,22,.18,.55);
      else{
        tube(m,[[...a,.086],[...mid,.048],[...tip,.019]],4,22,t=>.18+.44*t);
        const az=Math.atan2(tip[2]-a[2],tip[0]-a[0])+(i%2?-.78:.78);
        const sub=[mid[0]+Math.cos(az),mid[1]+.65,mid[2]+Math.sin(az)];
        limb(m,mid,sub,.038,22,.40,.59);
        spray(m,sub,mid,23,.59,1.87,2,15+i,cC,cR);
        // (low on the limb too, or the inside of the crown stands bare)
        if(leafy)spray(m,mid,a,23,.40,1.55,2,71+i,cC,cR);
      }
      spray(m,tip,mid,23,far ? .55:.62,far?2.64:2.12,3,19+i,cC,cR,far);
    });
    spray(m,trunk,[.15,9,.35],23,.32,2.1,far?3:5,43,cC,cR,far);
    return m;
  }
  if (far) {
    limbs.slice(0, 4).forEach(L => limb(m, L[0], L[2], 0.09, 22, 0.25, 0.55));
    [[1.8, 8.6, 0.8, 1.8, 1.6], [-1.6, 9.2, 1.1, 1.9, 1.7], [-0.9, 10.0, -1.7, 1.8, 1.6], [1.2, 10.8, -1.3, 1.9, 1.7], [0.1, 12.0, 0.2, 2.2, 1.8]].forEach((c, i) =>
      bough(m, c, c[3], c[4], 23, 0.65 + 0.05 * i, 12 + i * 2.7, cC, cR, 5));
    return m;
  }
  limbs.forEach(([a, mid, tip], i) => {
    tube(m, [[a[0], a[1], a[2], 0.085], [mid[0], mid[1], mid[2], 0.052], [tip[0], tip[1], tip[2], 0.024]], 4, 22, u => 0.28 + 0.42 * u);
    const az = Math.atan2(tip[2] - a[2], tip[0] - a[0]);
    limb(m, mid, [mid[0] + Math.cos(az + 0.65) * 1.15, mid[1] + 1.05, mid[2] + Math.sin(az + 0.65) * 1.15], 0.032, 22, 0.42, 0.68);
    // Mid-limb + tip airy backlit birch leaf sprays (full graceful silver-birch crown while keeping white lower trunk visible!)
    if (i < 5) speedCluster(m, mid, 1.32, 1.16, 2, cC, cR, 23, 0.54 + 0.04 * i, 29 + i * 2.7, 1.04, 0.20);
    speedCluster(m, tip, 1.54, 1.32, 4, cC, cR, 23, 0.68 + 0.04 * i, 14 + i * 3.1, 1.06, 0.22);
  });
  speedCluster(m, [0.14, 12.2, 0.0], 1.72, 1.40, 5, cC, cR, 23, 0.94, 41.2, 1.04, 0.26);
  return m;
}

// Woodland Oak / Hardwood (parts 24/25, H = 13.8 m): matches RDR2 Roanoke Ridge hardwood references!
// Sturdy gnarled dark-barked trunk with organic S-lean + 5 thick crooked multi-segment primary limbs + 10 forked
// secondary limbs + 42 layered cupped oak bough sprays with visible sunlit branch gaps (ZERO blobby balls!).
function oak(far = false) {
  const m = meshBuilder(), sides = far ? 5 : 8;
  tube(m, [
    [0, 0, 0, 0.62], [0.08, 0.9, 0.03, 0.46], [0.22, 2.4, 0.08, 0.39], [0.16, 4.1, 0.04, 0.34]
  ], sides, 24, t => 0.12 * t * t);
  if (!far) roots5(m, 24, 1.25);
  m.trunk = m.idx.length;
  const fork = [0.16, 4.0, 0.04];
  const branches = [
    [[2.4, 6.8, 0.6], [4.5, 9.2, 1.2], 2.5, 1.7],
    [[-2.0, 7.1, 1.7], [-3.8, 9.6, 3.1], 2.5, 1.8],
    [[-1.2, 6.6, -2.3], [-2.4, 8.9, -4.1], 2.4, 1.6],
    [[1.6, 7.5, -1.7], [3.1, 10.3, -3.2], 2.4, 1.7],
    [[0.2, 8.4, 0.4], [0.5, 11.4, 0.7], 2.7, 1.8],
  ];
  const cC = [0.2, 9.8, 0.0], cR = [5.8, 3.6, 5.8];
  if(shoots){
    branches.forEach(([mid,tip,rx],i)=>{
      if(far)limb(m,fork,tip,.22,24,.12,.42);
      else{
        tube(m,[[...fork,.26],[...mid,.18],[...tip,.086]],5,24,t=>.12+.30*t);
        const az=Math.atan2(tip[2]-fork[2],tip[0]-fork[0]);
        for(const s of [-1,1]){
          const a=az+s*.83;
          const sub=[mid[0]+Math.cos(a)*1.92,mid[1]+.74+.46*s,mid[2]+Math.sin(a)*1.92];
          limb(m,mid,sub,.095,24,.27,.48);
          spray(m,sub,mid,25,.48,rx*1.18,3,35+3*i+s,cC,cR);
        }
      }
      spray(m,tip,mid,25,.42,rx*(far?1.70:1.39),far?3:4,13+i,cC,cR,far);
    });
    return m;
  }
  if (far) {
    branches.forEach(([, tip]) => limb(m, fork, tip, 0.22, 24, 0.12, 0.40));
    branches.forEach(([, tip, rx, ry], i) => bough(m, [tip[0], tip[1] + 0.6, tip[2]], rx * 1.15, ry * 1.10, 25, 0.64 + 0.05 * i, 22 + i * 2.9, cC, cR, 6));
    return m;
  }
  branches.forEach(([mid, tip, rx, ry], i) => {
    tube(m, [[fork[0], fork[1], fork[2], 0.26], [mid[0], mid[1], mid[2], 0.18], [tip[0], tip[1], tip[2], 0.10]], 5, 24, u => 0.12 + 0.30 * u);
    const az = Math.atan2(tip[2] - fork[2], tip[0] - fork[0]);
    for (const da of [-0.66, 0.62]) {
      const sub = [mid[0] + Math.cos(az + da) * 2.25, mid[1] + 1.65, mid[2] + Math.sin(az + da) * 2.25];
      limb(m, mid, sub, 0.095, 24, 0.26, 0.48);
      speedCluster(m, [sub[0], sub[1] + 0.25, sub[2]], rx * 0.76, ry * 0.72, 3, cC, cR, 25, 0.64 + 0.04 * i, 31 + i * 5.3 + da * 4, 1.02, 0.20);
    }
    speedCluster(m, [tip[0], tip[1] + 0.45, tip[2]], rx * 0.96, ry * 0.88, 3, cC, cR, 25, 0.72 + 0.05 * i, 19 + i * 3.7, 1.04, 0.22);
  });
  return m;
}

// Prairie Ridge Ponderosa Pine (parts 26/27, H = 15.2 m): tall reddish-cinnamon trunk rising cleanly 5 m into
// broad crooked western pine limbs & irregular layered long-needle pine boughs anchoring rocky bluffs & hills!
// A pine bough: a card of needle tufts with one or two smaller ones forking from it, up and to the sides
function needleBough(m, root, dir, reach, droop, crown, radii, part, wind0, wind1, roll, flip, forks) {
  const len = reach * .86, az = Math.atan2(dir[2], dir[0]);
  branchCard(m, root, dir, len * .92, len, droop, .34, crown, radii, part, wind0, wind1, roll, flip, .26);
  for (let k = 0; k < forks; k++) {
    const f = .46 + .14 * k, a = az + ((k ^ flip) & 1 ? -.86 : .86), up = dir[1] + .30 + .16 * jit(part * 13 + k, 4);
    twig(m, [root[0] + dir[0] * len * f, root[1] + (dir[1] * f - droop * f * f) * len, root[2] + dir[2] * len * f], [Math.cos(a), up, Math.sin(a)],
      len * (.62 - .08 * k), crown, radii, part, wind0 + (wind1 - wind0) * f, wind1, k === 0);
  }
}
function ponderosa(far = false) {
  const m = meshBuilder(), H = 15.0, sides = far ? 4 : 8;
  const rings = far
    ? [[0, 0.40, 0], [0.50, 0.24, 0.18], [0.92, 0.06, 0.48]]
    : [[0, 0.48, 0], [0.08, 0.36, 0.02], [0.24, 0.30, 0.08], [0.46, 0.24, 0.18], [0.68, 0.16, 0.32], [0.86, 0.08, 0.48], [0.96, 0.03, 0.60]];
  rings.forEach(([fr, r, w], j) => {
    const cx = Math.sin(fr * 2.4) * 0.14, cz = Math.cos(fr * 1.9) * 0.10;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(cx + Math.cos(a) * r, fr * H, cz + Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), w, 26 + ((j & 1) ? 0.6 : 0.3));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  if (!far) roots5(m, 26, 1.15);
  m.trunk = m.idx.length;
  if (far && leafy) {
    // The near tree's boughs, fewer and larger, in place of four closed cones: needles against the sky in both, and
    // the same outline as you walk up.
    const cC = [0.05, 10.6, 0], cR = [3.6, 5.0, 3.6];
    for (let t = 0; t < 4; t++) {
      const u = t / 3, y0 = 5.5 + u * 7.2, rad = 3.55 * (1.0 - 0.50 * u * u), n = t < 3 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const az = (i / n + t * .137) * Math.PI * 2 + .3 * jit(t * 5 + i, 3), pitch = -.10 + u * .62 + .16 * jit(i, t + 6);
        const ca = Math.cos(az), sa = Math.sin(az), cp = Math.cos(pitch);
        needleBough(m, [ca * .15, y0 + .5 * jit(i, t), sa * .15], [ca * cp, Math.sin(pitch), sa * cp], rad, .26 * (1 - .5 * u), cC, cR,
          27.24 + .70 * ((i * .37 + t * .31) % 1), .24 + .42 * u, .42 + .54 * u, (i & 1 ? .74 : -.62) + .2 * jit(i, t + 1), ((i + t) & 1) === 1, t < 3 ? 1 : 0);
      }
    }
    branchCard(m, [0, 12.6, 0], [.08, 1, .05], 2.0, 2.5, .05, .2, cC, cR, 27.8, .74, .98, .3, false, .3);
    return m;
  }
  if (far) {
    for (let t = 0; t < 4; t++) {
      const u0 = t / 4, u1 = (t + 1) / 4;
      pineTierCore(m, 5.2 + u0 * 8.2, Math.min(15.2, 8.2 + u0 * 8.2), 3.2 - u0 * 2.1, Math.max(0.25, 2.7 - u1 * 2.2), 6, 27, 0.25 + 0.4 * u0, 0.35 + 0.5 * u1, t * 3.3 + 5.1);
    }
    return m;
  }
  const cC = [0.05, 10.6, 0], cR = [3.6, 5.0, 3.6];
  const nWhorls = 7;
  for (let t = 0; t < nWhorls; t++) {
    const u = t / (nWhorls - 1);
    const y0 = 5.2 + u * 8.4;
    const rad = (3.15 * (1.0 - 0.56 * u * u)) * (0.90 + 0.22 * Math.abs(jit(t, 4)));
    const perW = t >= 5 ? 4 : 5;
    for (let i = 0; i < perW; i++) {
      const az = i / perW * Math.PI * 2 + t * 1.41 + 0.28 * jit(t * 9 + i, 2);
      const ca = Math.cos(az), sa = Math.sin(az);
      if (i < 2 || t < 4) limb(m, [0, y0, 0], [ca * rad * 0.78, y0 + 0.15 * (u - 0.3), sa * rad * 0.78], 0.095 * (1 - 0.45 * u), 26, 0.18 + 0.25 * u, 0.35 + 0.40 * u);
      const steep = ((i + t) & 1) === 1;
      const pitch = (-0.14 + u * 0.48) + 0.12 * jit(i, t + 6);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const bLen = rad * (0.90 + 0.24 * Math.abs(jit(t * 7 + i, 5)));
      const roll = steep ? (((i >> 1) & 1) ? 0.88 : -0.88) + 0.16 * jit(i, t + 1) : 0.34 * jit(i, t + 1);
      const tone = 27 + 0.22 + 0.72 * ((i * 0.37 + t * 0.31) % 1);
      if (leafy) {
        needleBough(m, [ca * 0.22, y0 + 0.38 * jit(i, t), sa * 0.22], [ca * cp, sp, sa * cp], bLen, 0.34 * (1 - 0.42 * u), cC, cR,
          tone, 0.24 + 0.42 * u, 0.42 + 0.54 * u, roll, ((i + t) & 1) === 1, t < 5 ? 2 : 1);
        continue;
      }
      branchCard(m, [ca * 0.22, y0 + 0.38 * jit(i, t), sa * 0.22], [ca * cp, sp, sa * cp],
        bLen * 1.06, bLen, 0.34 * (1 - 0.42 * u), 0.40, cC, cR, tone, 0.24 + 0.42 * u, 0.42 + 0.54 * u,
        roll, ((i + t) & 1) === 1, 0.26);
    }
  }
  for (let i = 0; i < 3; i++) {
    const az = i * 2.094 + 0.5, ca = Math.cos(az), sa = Math.sin(az);
    branchCard(m, [ca * 0.08, 13.3, sa * 0.08], [ca * 0.42, 0.90, sa * 0.42], 1.28, 2.05, 0.10, 0.30, cC, cR, 27 + 0.66 + 0.2 * (i / 3), 0.72, 0.96, 0.22, (i & 1) === 1, 0.32);
  }
  return m;
}

// ---- 4. DESERT ACACIA / MESQUITE (Rebuilt from Scratch — ZERO blobby balls!) ----
const THORN_PADS = [
  [3.05, 5.15, 0.85, 1.85, 0.75], [1.05, 5.45, 2.75, 1.70, 0.80], [-1.65, 5.05, 2.60, 1.85, 0.72],
  [-2.95, 5.40, 0.15, 1.65, 0.78], [-1.50, 5.15, -2.55, 1.80, 0.75], [1.45, 5.50, -2.35, 1.70, 0.80],
  [0.75, 5.85, 0.45, 1.95, 0.80], [-0.85, 5.75, -0.40, 1.80, 0.76],
  [2.05, 4.45, -1.05, 1.35, 0.55], [-2.25, 4.55, 1.65, 1.25, 0.52]];
const THORN_OUTER = 6;
function thorn(far = false) {
  const m = meshBuilder();
  // Gnarled low-forking desert acacia trunk with crooked multi-stem silhouette
  const fork = [0.35, 1.85, 0.10];
  tube(m, [[0, 0, 0, 0.30], [0.14, 0.90, 0.04, 0.24], [fork[0], fork[1], fork[2], 0.20]], far ? 4 : 6, 6, t => 0.10 * t * t);
  if (!far) roots5(m, 6, 0.95);
  m.trunk = m.idx.length;
  const L = THORN_PADS.filter((_, i) => i < THORN_OUTER || i >= 8).map(([x, y, z]) => [x * 0.82, y - 0.35, z * 0.82]);
  for (const end of L) {
    const az = Math.atan2(end[2], end[0]);
    const mid = [fork[0] + (end[0] - fork[0]) * 0.40, fork[1] + (end[1] - fork[1]) * 0.64, fork[2] + (end[2] - fork[2]) * 0.40];
    if (far) { limb(m, fork, end, 0.13, 6, 0.12, 0.42); continue; }
    tube(m, [[fork[0], fork[1], fork[2], 0.14], [mid[0], mid[1], mid[2], 0.095], [end[0], end[1], end[2], 0.055]], 4, 6, t => 0.12 + 0.30 * t);
    for (const tw of [-0.58, 0.52]) {
      const ta = az + tw;
      limb(m, end, [end[0] + Math.cos(ta) * 1.35, end[1] + 0.48, end[2] + Math.sin(ta) * 1.35], 0.038, 6, shoots ? .42 : .40, .62);
    }
  }
  const cC = [0, 5.25, 0], cR = [4.9, 1.30, 4.9];
  if(shoots){
    L.forEach((end,i)=>{
      const az=Math.atan2(end[2],end[0]);
      spray(m,end,fork,7,.42,far?3.65:2.95,far?3:2,22+i,cC,cR,far);
      if(!far)for(const tw of [-.58,.52]){
        const bud=[end[0]+Math.cos(az+tw)*1.35,end[1]+.48,end[2]+Math.sin(az+tw)*1.35];
        spray(m,bud,end,7,.62,2.12,1,41+i+tw,cC,cR);
      }
    });
    return m;
  }
  THORN_PADS.forEach(([x, y, z, rx, ry], i) => {
    const wPad = i >= 8 ? 0.80 : i >= THORN_OUTER ? 0.75 : 0.90;
    if (far) {
      if (i < 8) bough(m, [x, y, z], rx * 1.02, ry * 0.84, 7, wPad, i * 3.1 + 1.1, cC, cR, 6);
      return;
    }
    // Pure airy wide horizontal feathery acacia umbrella sprays (NO blobby geometric clump core!)
    const nCards = i < 6 ? 4 : 3;
    for (let k = 0; k < nCards; k++) {
      const az = Math.atan2(z, x) + (k - 1.5) * 1.15 + 0.24 * jit(i * 5 + k, 3);
      const ca = Math.cos(az), sa = Math.sin(az);
      const pitch = 0.01 + 0.14 * jit(k, i + 7);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const root = [x - ca * rx * 0.42, y - ry * 0.12 + (k % 2 ? 0.18 : -0.06) * ry, z - sa * rx * 0.42];
      const tone = 7 + 0.22 + 0.72 * ((i * 0.29 + k * 0.41) % 1);
      branchCard(m, root, [ca * cp, sp, sa * cp], rx * 1.52, rx * 1.48, 0.06, 0.18,
        cC, cR, tone, wPad * 0.72, wPad, 0.16 * jit(i, k + 2), ((i + k) & 1) === 1, 0.28);
    }
  });
  return m;
}

// ---- 5. RAINFOREST TREES + HANGING VINES (Mahogany/Fig Canopy Tree, Emergent Kapok Giant, Tree Fern, Banana) ----

// Rainforest Mahogany / Fig Canopy Tree (parts 10/11 + 35 hanging leafy vines, H = 15.5 m):
// Tall mossy-base trunk rising cleanly into rich multi-tiered dome-layered broccoli canopy + lush hanging vine curtains!
// ZERO blobby clump() balls on near mesh!
function broadleaf(far = false) {
  const m = meshBuilder(), sides = far ? 4 : 8;
  tube(m, [[0, 0, 0, 0.66], [0.05, 1.4, 0.02, 0.46], [0.14, 4.4, 0.06, 0.37], [0.22, 7.6, 0.09, 0.30]], sides, 10, t => 0.14 * t * t);
  if (!far) roots5(m, 10, 1.25);
  m.trunk = m.idx.length;
  const fork = [0.22, 7.2, 0.09];
  const tips = [[3.6, 10.9, 0.8], [-2.8, 11.2, 2.3], [-1.6, 10.6, -3.2], [2.0, 11.8, -1.7], [0.3, 12.6, 0.5]];
  tips.forEach((t, i) => {
    const mid = [fork[0] + (t[0] - fork[0]) * 0.52, fork[1] + (t[1] - fork[1]) * 0.56, fork[2] + (t[2] - fork[2]) * 0.52];
    if (!far) {
      tube(m, [[fork[0], fork[1], fork[2], 0.24], [mid[0], mid[1], mid[2], 0.17], [t[0], t[1], t[2], 0.10]], 5, 10, u => 0.14 + 0.28 * u);
      const az = Math.atan2(t[2], t[0]);
      for (const da of [-0.62, 0.60]) {
        const sub=[mid[0]+Math.cos(az+da)*2.2,mid[1]+1.55,mid[2]+Math.sin(az+da)*2.2];
        limb(m,mid,sub,.09,10,shoots ? .28 : .30,.52);
        if(shoots)spray(m,sub,mid,11,.52,3.12,2,51+i+da,[.3,12,0],[6,3.2,6]);
      }
    } else if (i < 4 || shoots) limb(m, fork, t, 0.22, 10, 0.14, 0.42);
  });
  const cC = [0.3, 12.0, 0.0], cR = [6.0, 3.2, 6.0];
  const cl = [
    [3.3, 11.6, 0.8, 3.0, 1.9], [-2.7, 11.9, 2.2, 3.1, 2.0], [-1.5, 11.4, -3.0, 2.9, 1.9],
    [1.8, 12.6, -1.5, 2.9, 1.9], [0.3, 13.6, 0.3, 3.2, 2.0], [0.8, 11.2, 2.8, 2.5, 1.6],
    [-3.2, 10.9, -0.7, 2.5, 1.5], [2.3, 10.2, -2.3, 2.3, 1.4], [-1.6, 10.1, 3.1, 2.3, 1.4]
  ];
  if (far) {
    if(shoots)tips.forEach((p,i)=>spray(m,p,fork,11,.42,5.08,3,3+i,cC,cR,true));
    else cl.slice(0, 6).forEach((c, i) => bough(m, c, c[3] * 1.06, c[4] * 1.02, 11, 0.68 + 0.05 * i, i * 3.1 + 1.0, cC, cR, 6));
    return m;
  }
  if(shoots)tips.forEach((p,i)=>spray(m,p,fork,11,.42,3.96,4,3+i,cC,cR));
  else cl.forEach((c, i) => speedCluster(m, c, c[3] * 0.98, c[4] * 0.96, i < 5 ? 5 : 4, cC, cR, 11, 0.70 + 0.05 * i, i * 3.1 + 1.0, 1.02, 0.22));
  // 5 draping 3D Leafy Jungle Vine Curtains hanging from the lower canopy limbs!
  const vines = [[2.8, 10.1, 0.6, 6.2], [-2.2, 10.3, 1.8, 7.2], [-1.1, 9.8, -2.4, 5.4], [1.4, 10.8, -1.2, 7.6], [-2.7, 9.9, -0.4, 5.8]];
  vines.forEach(([vx, vy, vz, vl], i) => vineCurtain(m, [vx, vy, vz], vl, 0.68, 0.35, 0.92, i * 2.3 + 1.1));
  return m;
}

// Colossal Pale-Barked Emergent Kapok Giant (parts 12/13 + 15 fork epiphyte fern + 35 draping leafy vines, H = 29.5 m):
// Matches user's iconic towering pale Kapok emergent photo! Massive fluted buttresses + smooth pale cream-grey trunk +
// lush mossy epiphyte fern clump right in the main fork + sweeping sinuous pale limbs + wide lacy umbrella + hanging vines!
function kapok(far = false) {
  const m = meshBuilder(), sides = far ? 5 : 8;
  tube(m, [[0, 0, 0, 0.96], [0, 3.0, 0, 0.68], [0.1, 10.5, 0.05, 0.56], [0.22, 18.0, 0.1, 0.48], [0.32, 23.0, 0.12, 0.40]], sides, 12, t => 0.08 * t * t);
  for (let b = 0; b < (far ? 0 : 6); b++) {
    const az = b / 6 * Math.PI * 2 + 0.4, ca = Math.cos(az), sa = Math.sin(az), sx = -sa * 0.11, sz = ca * 0.11;
    const top = [ca * 0.56, 5.2 + 0.6 * (b % 2), sa * 0.56], out = [ca * (3.1 + 0.45 * (b % 3)), -0.25, sa * (3.1 + 0.45 * (b % 3))], foot = [ca * 0.44, -0.35, sa * 0.44];
    const p = [top, out, foot].map(q => [m.vert(q[0] + sx, q[1], q[2] + sz, -sa, 0.2, ca, 0, 12.2), m.vert(q[0] - sx, q[1], q[2] - sz, sa, 0.2, -ca, 0, 12.4)]);
    m.tri(p[0][0], p[1][0], p[2][0]); m.tri(p[0][1], p[2][1], p[1][1]);
    m.quad(p[0][0], p[0][1], p[1][1], p[1][0]);
  }
  m.trunk = m.idx.length;
  const fork = [0.28, 21.6, 0.10];
  const tips = [[7.4, 26.2, 1.2], [-5.8, 26.6, 4.8], [-3.4, 25.8, -6.4], [4.4, 27.0, -5.0], [0.6, 27.8, 6.2], [-4.8, 25.4, -1.6]];
  tips.forEach((t,i) => {
    const mid = [fork[0] + (t[0] - fork[0]) * 0.55, fork[1] + (t[1] - fork[1]) * 0.62, fork[2] + (t[2] - fork[2]) * 0.55];
    if (far) { limb(m, fork, t, 0.34, 12, 0.08, 0.30); return; }
    tube(m, [[fork[0], fork[1], fork[2], 0.34], [mid[0], mid[1], mid[2], 0.22], [t[0], t[1], t[2], 0.12]], 5, 12, u => 0.08 + 0.26 * u);
    const az = Math.atan2(t[2], t[0]);
    for(const da of [.72,-.72]){
      const sub=[mid[0]+Math.cos(az+da)*3.4,mid[1]+(da>0?1.4:1.2),mid[2]+Math.sin(az+da)*3.4];
      limb(m,mid,sub,.14,12,shoots ? .21 : .22,.42);
      if(shoots)spray(m,sub,mid,13,.42,4.79,2,46+i+da,[.3,27.8,0],[10.6,2.8,10.6]);
    }
  });
  const cC = [0.3, 27.8, 0.0], cR = [10.6, 2.8, 10.6];
  const cl = [
    [7.2, 26.8, 1.2, 4.3, 1.6], [-5.6, 27.2, 4.7, 4.4, 1.7], [-3.3, 26.4, -6.2, 4.1, 1.6],
    [4.2, 27.6, -4.8, 4.2, 1.6], [0.6, 28.4, 6.0, 4.0, 1.5], [-4.6, 26.2, -1.6, 3.8, 1.5], [0.3, 29.2, 0.0, 5.2, 1.9]
  ];
  if (far) {
    if(shoots)tips.forEach((p,i)=>spray(m,p,fork,13,.30,6.90,3,21+i,cC,cR,true));
    else cl.forEach((c, i) => bough(m, c, c[3] * 1.05, c[4] * 1.02, 13, 0.60 + 0.05 * i, 7 + i * 2.3, cC, cR, 6));
    return m;
  }
  if(shoots)tips.forEach((p,i)=>spray(m,p,fork,13,.34,5.92,3,21+i,cC,cR));
  else cl.forEach((c, i) => speedCluster(m, c, c[3] * 0.98, c[4] * 1.02, i === 6 ? 8 : 6, cC, cR, 13, 0.60 + 0.05 * i, 7 + i * 2.3, 1.04, 0.24));
  // Signature mossy fork epiphyte fern clump bursting right out of the main fork (y = 21.4 m, matching Kapok reference!)
  for (let e = 0; e < 7; e++) {
    const az = e / 7 * Math.PI * 2 + 0.4, ca = Math.cos(az), sa = Math.sin(az);
    branchCard(m, [fork[0] + ca * 0.25, fork[1] + 0.1, fork[2] + sa * 0.25], [ca * 0.82, 0.56, sa * 0.82], 1.55, 2.45, 0.35, 0.28, [fork[0], fork[1] + 0.8, fork[2]], [2.4, 1.8, 2.4], 15 + 0.3 + 0.5 * (e / 7), 0.16, 0.45, 0.18 * jit(e, 2), (e & 1) === 1, 0.24);
  }
  // 8 long draping 3D Leafy Jungle Vine Curtains hanging down from the colossal Kapok limbs!
  const kv = [[5.2, 24.8, 0.9, 10.5], [-4.2, 25.1, 3.4, 11.8], [-2.4, 24.4, -4.6, 9.5], [3.2, 25.5, -3.5, 11.2], [0.4, 25.8, 4.4, 9.0], [-3.4, 24.2, -1.2, 10.0], [2.4, 23.6, 2.1, 8.8], [-1.8, 23.8, 2.5, 9.6]];
  kv.forEach(([vx, vy, vz, vl], i) => vineCurtain(m, [vx, vy, vz], vl, 0.85, 0.28, 0.88, i * 3.1 + 5.7));
  return m;
}

// Giant Rainforest Tree Fern (parts 14/15, H = 4.6 m) — with SOLID 3D fused opaque frond ribs!
function fern(fronds = 11, segs = 4) {
  const m = meshBuilder(), far = segs <= 2;
  tube(m, [[0, 0, 0, 0.18], [0.08, 1.8, 0, 0.14], [0.15, 3.5, 0.05, 0.12]], 5, 14, t => 0.25 * t * t);
  m.trunk = m.idx.length;
  const cx = 0.15, cy = 3.5, cz = 0.05;
  for (let f = 0; f < fronds; f++) {
    const az = f / fronds * Math.PI * 2 + (f % 2) * 0.25, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    let pitch = f % 3 === 0 ? 1.02 : 0.62; const len = 2.45 + 0.42 * (f % 3);
    const pts = []; let px = cx, py = cy, pz = cz;
    for (let s = 0; s <= segs; s++) {
      pts.push([px, py, pz, pitch]);
      const u = s / segs, st = len / segs, cp = Math.cos(pitch), sp = Math.sin(pitch);
      px += cp * ca * st; py += sp * st; pz += cp * sa * st;
      pitch -= 1.88 / segs * (0.5 + u);
    }
    if (!far) solidRachis(m, pts, 0.026, 0.006, az, 15 + 0.35, 0.30, 0.92, 0.80, 2);
    const first = m.v.length / 10, flipF = (f & 1) === 1;
    pts.forEach(([x, y, z, pt], s) => {
      const u = s / segs, cu = far ? -1 : u, half = 0.58 * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.06, w = 0.3 + 0.7 * u, part = 15 + 0.15 + 0.78 * ((f * 0.37) % 1);
      const cp = Math.cos(pt), sp = Math.sin(pt), ux = -sp * ca, uy = cp, uz = -sp * sa;
      m.vert(x + sx * half - ux * 0.12, y - uy * 0.12 * half, z + sz * half - uz * 0.12, ux, uy, uz, w, part, cu, flipF ? 1 : 0);
      m.vert(x, y + 0.03, z, ux, uy, uz, w, part, cu, 0.5);
      m.vert(x - sx * half - ux * 0.12, y - uy * 0.12 * half, z - sz * half - uz * 0.12, ux, uy, uz, w, part, cu, flipF ? 0 : 1);
    });
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}

// Tropical Banana Cluster (parts 16/17, H = 4.2 m) — with SOLID 3D fused pale midribs!
function banana(leaves = 9, segs = 4) {
  const m = meshBuilder(), far = segs <= 2;
  tube(m, [[0, 0, 0, 0.18], [0, 1.4, 0, 0.15], [0.03, 2.5, 0, 0.12]], 5, 16, t => 0.2 * t);
  m.trunk = m.idx.length;
  for (let f = 0; f < leaves; f++) {
    const az = f / leaves * Math.PI * 2 * 1.618, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    let pitch = 1.25 - 0.08 * (f % 4); const len = 2.25 + 0.26 * (f % 3);
    const pts = []; let px = 0.03, py = 2.32 + 0.08 * (f % 3), pz = 0;
    for (let s = 0; s <= segs; s++) {
      pts.push([px, py, pz, pitch]);
      const u = s / segs, st = len / segs, cp = Math.cos(pitch), sp = Math.sin(pitch);
      px += cp * ca * st; py += sp * st; pz += cp * sa * st;
      pitch -= 1.35 / segs * (0.4 + u);
    }
    if (!far) solidRachis(m, pts, 0.032, 0.008, az, 17 + 0.45, 0.20, 0.90, 0.82, 2);
    const first = m.v.length / 10, flipF = (f & 1) === 1;
    pts.forEach(([x, y, z, pt], s) => {
      const u = s / segs, cu = far ? -1 : u, half = (0.07 + 0.50 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.6)) * (f % 3 === 1 && s % 2 ? 0.74 : 1);
      const w = 0.2 + 0.8 * u, part = 17 + 0.12 + 0.80 * ((f * 0.29) % 1), cp = Math.cos(pt), sp = Math.sin(pt), ux = -sp * ca, uy = cp, uz = -sp * sa;
      m.vert(x + sx * half - ux * 0.08, y - uy * 0.08, z + sz * half - uz * 0.08, ux + sx * 0.3, uy, uz + sz * 0.3, w, part, cu, flipF ? 1 : 0);
      m.vert(x, y + 0.015, z, ux, uy, uz, w, part, cu, 0.5);
      m.vert(x - sx * half - ux * 0.08, y - uy * 0.08, z - sz * half - uz * 0.08, ux - sx * 0.3, uy, uz - sz * 0.3, w, part, cu, flipF ? 0 : 1);
    });
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}

// ---- 6. UNDERGROWTH PLANTS (Leafy Woodland Bush, Forest Floor Sword Fern, Alpine Juniper Shrub, Desert Scrub, Aloe, Reed, Grass) ----

// Dense Woodland & Tropical Leafy Bush (part 32, kind = 2, folLayer 11): 4 woody twigs + 7 lush leafy sprays (~58 tris!)
function bush(compact=false) {
  const m = meshBuilder();
  const cC = [0, 0.72, 0], cR = [1.18, 0.85, 1.18];
  for (let b = 0; b < (compact?2:4); b++) {
    const az = b * 1.5708 + 0.35 * (b & 1), el = 0.54 + 0.20 * (b & 1), len = 0.72 + 0.16 * (b & 1);
    limb(m, [0, 0.02, 0], [Math.cos(az) * Math.cos(el) * len, Math.sin(el) * len, Math.sin(az) * Math.cos(el) * len], 0.036, 32 + 0.02, 0.0, 0.30);
  }
  for (let i = 0; i < (compact?4:7); i++) {
    const tier = i < (compact?3:5) ? 0 : 1;
    const az = i * 2.39996 + 0.4, pitch = tier === 0 ? 0.14 + 0.16 * (i % 3) : 0.56 + 0.16 * (i % 2);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const len = tier === 0 ? 1.28 + 0.22 * (i % 3) : 0.96 + 0.16 * (i % 2);
    const tone = 32 + 0.24 + 0.72 * ((i * 0.37 + 0.15) % 1);
    branchCard(m, [Math.cos(az) * 0.08, 0.14 + tier * 0.26, Math.sin(az) * 0.08], [Math.cos(az) * cp, sp, Math.sin(az) * cp],
      len * 1.02, len, 0.26, 0.32, cC, cR, tone, 0.14 + tier * 0.18, 0.85, 0.26 * jit(i, 7), (i & 1) === 1, 0.22);
  }
  return m;
}

// Forest Floor Sword Fern Cluster (part 33, kind = 2, folLayer 3): 6 lush arching solid-ribbed ferns (~56 tris, 2.5x lighter!)
function woodfern() {
  const m = meshBuilder();
  const fronds = 6, segs = 2;
  for (let f = 0; f < fronds; f++) {
    const inner = f >= 4;
    const az = f * 2.39996 + 0.15, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    let pitch = inner ? 1.00 + 0.12 * (f & 1) : 0.56 + 0.14 * (f % 3);
    const len = inner ? 0.92 + 0.12 * (f & 1) : 1.32 + 0.20 * (f % 3);
    const pts = []; let px = ca * 0.04, py = 0.04, pz = sa * 0.04;
    for (let s = 0; s <= segs; s++) {
      pts.push([px, py, pz, pitch]);
      const u = s / segs, st = len / segs, cp = Math.cos(pitch), sp = Math.sin(pitch);
      px += cp * ca * st; py += sp * st; pz += cp * sa * st;
      pitch -= (inner ? 1.02 : 1.30) / segs * (0.45 + u);
    }
    solidRachis(m, pts, 0.014, 0.004, az, 33 + 0.32, 0.10, 0.78, 0.72, 2);
    const first = m.v.length / 10, flipF = (f & 1) === 1;
    pts.forEach(([x, y, z, pt], s) => {
      const u = s / segs, half = 0.42 * Math.sin(Math.PI * Math.pow(u, 0.68)) + 0.05, w = 0.15 + 0.85 * u;
      const part = 33 + 0.20 + 0.75 * ((f * 0.37) % 1);
      const cp = Math.cos(pt), sp = Math.sin(pt), ux = -sp * ca, uy = cp, uz = -sp * sa;
      m.vert(x + sx * half - ux * 0.06, y - uy * 0.06, z + sz * half - uz * 0.06, ux, uy, uz, w, part, u, flipF ? 1 : 0);
      m.vert(x, y + 0.02, z, ux, uy, uz, w, part, u, 0.5);
      m.vert(x - sx * half - ux * 0.06, y - uy * 0.06, z - sz * half - uz * 0.06, ux, uy, uz, w, part, u, flipF ? 0 : 1);
    });
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}

// Alpine Mountain Juniper Shrub (part 9, kind = 2, folLayer 1): 4 gnarled stems + 7 snow-catching needle sprays (~58 tris!)
function shrub(compact=false) {
  const m = meshBuilder();
  const cC = [0, 0.38, 0], cR = [1.05, 0.54, 1.05];
  for (let b = 0; b < (compact?2:4); b++) {
    const az = b * 1.5708 + 0.25, el = 0.36 + 0.18 * (b & 1), len = 0.52 + 0.12 * (b & 1);
    limb(m, [0, 0.02, 0], [Math.cos(az) * Math.cos(el) * len, Math.sin(el) * len, Math.sin(az) * Math.cos(el) * len], 0.032, 9 + 0.02, 0.0, 0.28);
  }
  for (let i = 0; i < (compact?4:7); i++) {
    const tier = i < (compact?3:5) ? 0 : 1;
    const az = i * 2.39996 + 0.3, pitch = tier === 0 ? 0.08 + 0.12 * (i % 2) : 0.46 + 0.16 * (i % 2);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const len = tier === 0 ? 1.04 + 0.14 * (i % 3) : 0.74 + 0.12 * (i % 2);
    const tone = 9 + 0.24 + 0.70 * ((i * 0.37) % 1);
    branchCard(m, [Math.cos(az) * 0.06, 0.08 + tier * 0.18, Math.sin(az) * 0.06], [Math.cos(az) * cp, sp, Math.sin(az) * cp],
      len * 1.02, len, 0.22, 0.28, cC, cR, tone, 0.22 + tier * 0.18, 0.75 + tier * 0.22, 0.22 * jit(i, 5), (i & 1) === 1, 0.32);
  }
  return m;
}

// Desert Wadi Dry Scrub Bush (part 2, kind = 2, folLayer 4): 4 woody desert twigs + 6 feathery sage/dry-olive sprays (~52 tris!)
function scrub() {
  const m = meshBuilder();
  const cC = [0, 0.52, 0], cR = [0.88, 0.58, 0.88];
  for (let b = 0; b < 4; b++) {
    const az = b * 1.5708 + 0.3 * (b & 1), el = 0.56 + 0.18 * (b & 1), len = 0.52 + 0.12 * (b & 1);
    limb(m, [0, 0.02, 0], [Math.cos(az) * Math.cos(el) * len, Math.sin(el) * len, Math.sin(az) * Math.cos(el) * len], 0.032, 2 + 0.02, 0.0, 0.35);
  }
  for (let b = 0; b < 6; b++) {
    const az = b * 2.39996 + 0.2, pitch = 0.22 + 0.44 * ((b * 3) % 4) / 3, len = 0.90 + 0.18 * (b % 3);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const tone = 2 + 0.14 + 0.82 * ((b * 0.29 + 0.11) % 1);
    branchCard(m, [Math.cos(az) * 0.06, 0.12 + 0.12 * (b % 3), Math.sin(az) * 0.06], [Math.cos(az) * cp, sp, Math.sin(az) * cp],
      0.86, len, 0.22, 0.28, cC, cR, tone, 0.12, 1.0, (b % 2 ? 0.36 : -0.36), (b & 1) === 1);
  }
  return m;
}

const turn = az => ((az / (Math.PI * 2)) % 1 + 1) % 1;
const EDGE = 0.35;
function grass() {
  const m = meshBuilder();
  const blades = 13;
  for (let b = 0; b < blades; b++) {
    const az = b * 2.39996 + 0.3, out = 0.06 + ((b * 5) % 4) * 0.048, len = 0.22 + ((b * 3) % 5) * 0.06;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.02 + ((b * 7) % 3) * 0.006, tone = 3 + turn(az) * 0.99;
    const bx = dx * (0.025 + ((b * 11) % 5) * 0.028), bz = dz * (0.025 + ((b * 11) % 5) * 0.028);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3 - sx * EDGE, 0.9, -dz * 0.3 - sz * EDGE, 0, tone);
    const bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3 + sx * EDGE, 0.9, -dz * 0.3 + sz * EDGE, 0, tone);
    const e = m.vert(bx + dx * out * 0.9 - sx * w * 0.65, len * 0.56, bz + dz * out * 0.9 - sz * w * 0.65, -dx * 0.45 - sx * EDGE, 0.86, -dz * 0.45 - sz * EDGE, 0.52, tone);
    const f = m.vert(bx + dx * out * 0.9 + sx * w * 0.65, len * 0.56, bz + dz * out * 0.9 + sz * w * 0.65, -dx * 0.45 + sx * EDGE, 0.86, -dz * 0.45 + sz * EDGE, 0.52, tone);
    const t = m.vert(bx + dx * out * 2.5, len * 0.96, bz + dz * out * 2.5, -dx * 0.65, 0.76, -dz * 0.65, 1, tone);
    m.tri(a, bb, f); m.tri(a, f, e); m.tri(e, f, t);
  }
  return m;
}
function aloe() {
  const m = meshBuilder();
  const leaves = 10;
  for (let b = 0; b < leaves; b++) {
    const az = b / leaves * Math.PI * 2 + (b % 2) * 0.3, el = 0.45 + ((b * 7) % 5) * 0.2, len = 0.42 + ((b * 3) % 4) * 0.08;
    const dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el), sx = -Math.sin(az), sz = Math.cos(az);
    const tone = 8 + turn(az) * 0.99, w0 = 0.05, w1 = 0.07;
    const a = m.vert(-sx * w0, 0, -sz * w0, -dx * 0.3 - sx * EDGE, 0.8, -dz * 0.3 - sz * EDGE, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, -dx * 0.3 + sx * EDGE, 0.8, -dz * 0.3 + sz * EDGE, 0, tone);
    const mx = dx * len * 0.45, my = dy * len * 0.45, mz = dz * len * 0.45;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4 + sx * EDGE, 0.8, -dz * 0.4 + sz * EDGE, 0.15, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4 - sx * EDGE, 0.8, -dz * 0.4 - sz * EDGE, 0.15, tone);
    const t = m.vert(dx * len, dy * len * 1.05, dz * len, 0, 1, 0, 0.4, tone);
    m.quad(a, bq, c, d); m.tri(d, c, t);
  }
  return m;
}
function reed() {
  const m = meshBuilder();
  const blades = 8;
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + (b % 2) * 0.5, len = 0.95 + ((b * 3) % 5) * 0.16, out = 0.05 + ((b * 5) % 4) * 0.035;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.022, tone = 3 + turn(az) * 0.99;
    const bx = dx * (0.04 + ((b * 11) % 5) * 0.045), bz = dz * (0.04 + ((b * 11) % 5) * 0.045);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3 - sx * EDGE, 0.9, -dz * 0.3 - sz * EDGE, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3 + sx * EDGE, 0.9, -dz * 0.3 + sz * EDGE, 0, tone);
    const tx = bx + dx * out * len * 2.4, tz = bz + dz * out * len * 2.4;
    const t = m.vert(tx, len, tz, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
    if (b % 3 === 0) {
      const hx = bx + dx * out * len * 2.0, hz = bz + dz * out * len * 2.0, hy = len * 0.86;
      const p = m.vert(hx - sx * 0.035, hy, hz - sz * 0.035, 0, 1, 0, 0.9, 3.05), q = m.vert(hx + sx * 0.035, hy, hz + sz * 0.035, 0, 1, 0, 0.9, 3.05);
      m.tri(p, q, m.vert(hx, hy + 0.2, hz, 0, 1, 0, 1, 3.05)); m.tri(q, p, m.vert(hx, hy - 0.1, hz, 0, 1, 0, 0.85, 3.05));
    }
  }
  return m;
}

const BUILD = {
  palm: () => palm(false), pine: () => pine(false), thorn: () => thorn(false),
  broadleaf: () => broadleaf(false), kapok: () => kapok(false), fern: () => fern(11, 4), banana: () => banana(9, 4),
  douglas: () => douglas(false), larch: () => larch(false), birch: () => birch(false), oak: () => oak(false),
  ponderosa: () => ponderosa(false), leanpalm: () => leanpalm(false), junglepalm: () => junglepalm(false),
  bush, woodfern, shrub, scrub, aloe, reed, grass,
};
// Far-LOD 100% opaque streamlined 3D meshes (drawn in pSolid BEFORE terrain -> FULL Adreno LRZ & 5x fewer tris!)
const FAR = {
  palm: { build: () => palm(true), beyond: 66 }, leanpalm: { build: () => leanpalm(true), beyond: 66 },
  junglepalm: { build: () => junglepalm(true), beyond: 72 }, thorn: { build: () => thorn(true), beyond: 70 },
  pine: { build: () => pine(true), beyond: 78 }, douglas: { build: () => douglas(true), beyond: 105 },
  larch: { build: () => larch(true), beyond: 78 }, birch: { build: () => birch(true), beyond: 78 },
  oak: { build: () => oak(true), beyond: 84 }, ponderosa: { build: () => ponderosa(true), beyond: 86 },
  broadleaf: { build: () => broadleaf(true), beyond: 82 }, kapok: { build: () => kapok(true), beyond: 145 },
  fern: { build: () => fern(6, 2), beyond: 38 }, banana: { build: () => banana(5, 2), beyond: 38 },
};
// How far each kind is drawn (m). Undergrowth stays rich in foreground/midground while eliminating sub-pixel alpha-discard!
const REACH = {
  palm: 3200, pine: 3200, thorn: 3200, broadleaf: 3200, kapok: 3200, fern: 3200, banana: 3200,
  douglas: 3200, larch: 3200, birch: 3200, oak: 3200, ponderosa: 3200, leanpalm: 3200, junglepalm: 3200,
  bush: 92, woodfern: 54, shrub: 105, scrub: 110, aloe: 85, reed: 95, grass: 85,
};
const CROWN_STYLE = { snow: 1, prairie: 2, desert: 3, jungle: 2 };
// Reference height (m, at size 1) for screen-pixel LOD & impostor handover
export const TREE_TALL = {
  palm: 10, pine: 11, thorn: 7, broadleaf: 15, kapok: 29, fern: 5, banana: 4,
  douglas: 19, larch: 13, birch: 13, oak: 14, ponderosa: 15, leanpalm: 9, junglepalm: 12,
};
// 14 species indices shared by TREE_SHADOWS, TREE_FAR, and Colab 8x8 Hemispherical Octahedral Impostors!
export const SHADOW_SP = {
  palm: 0, pine: 1, thorn: 2, broadleaf: 3, kapok: 4, fern: 5, banana: 6,
  douglas: 7, larch: 8, birch: 9, oak: 10, ponderosa: 11, leanpalm: 12, junglepalm: 13,
};
// The 12 hero tree species baked into tree_impostors_v1.bin (layers 0..11; fern/banana use fast procedural cards)
export const IMPOSTOR_SPECIES = [
  'palm', 'pine', 'thorn', 'broadleaf', 'kapok', 'douglas', 'larch', 'birch', 'oak', 'ponderosa', 'leanpalm', 'junglepalm'
];
const IMP_LAYER_OF_SP = [0, 1, 2, 3, 4, -1, -1, 5, 6, 7, 8, 9, 10, 11];
// Exact unit-size bounding spheres (cx, cy, cz, R) computed directly from each hero mesh above y >= -0.05!
// Shared 1:1 between WebGPU TREE_FAR octahedral impostor quads AND tools/colab/bake_forest_mega.ipynb!
function meshSphere(m) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < m.v.length; i += 10) {
    const x = m.v[i], y = m.v[i + 1], z = m.v[i + 2];
    if (y < -0.08) continue; // ignore buried underground roots
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  let r2 = 0;
  for (let i = 0; i < m.v.length; i += 10) {
    const y = m.v[i + 1]; if (y < -0.08) continue;
    const dx = m.v[i] - cx, dy = y - cy, dz = m.v[i + 2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) r2 = d2;
  }
  return [cx, cy, cz, Math.sqrt(r2) * 1.04];
}
export const TREE_SPHERES = (() => {
  const out = {};
  for (const name of Object.keys(SHADOW_SP)) out[name] = meshSphere(BUILD[name]());
  return out;
})();
export const TREE_MESHES = { BUILD, FAR, TREE_SPHERES, IMPOSTOR_SPECIES };
const FAR_PX = { min: 1.4, lo: 7.5, hi: 11.5 };
const FAR_PX_IMP = { min: 1.4, lo: 14.5, hi: 20.5 }; // Colab 8x8 Octahedral Impostors hand over cleanly at ~110-150 m!
// The 64 px projections can take over a little earlier. Use one pair
// of thresholds in the CPU bounds, the solid and leaf draws and the cards.
const CANOPY_PX = { min: 1.2, lo: 20.0, hi: 27.0 };
const FAR_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('treefar') === '0');
// ?edge=1: chunks of trees near the eye are let in by the box their crowns fill, not by their square of ground alone
// (Plants.draw, "room at the edges"). Off unless asked for: it mends a small fault and costs the forest 6 % more
// triangles; see there.
const EDGE_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('edge') === '1';
// (?facts=0: every corner of a plant reads the fields at the plant's foot itself, as until build 1135: PLANT_FACTS)
const FACTS_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('facts') === '0');
// (?nearfirst=0: the solid plants in their stored order, as until build 1135: Plants.prepare)
const NEAR_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('nearfirst') === '0');
// (beyond this many metres the solid runs of neighbouring chunks are joined again, as with ?nearfirst=0: what is that far
// covers few pixels whichever order it comes in, and each chunk drawn on its own is a draw call more; 340 against 242
// draws 300 m up in the Jungle when none were joined)
const NEAR_JOIN = 250;
// (?cover=0: the leaf cards in one pass, each pixel lit before the depth test can know it is hidden, as until build 1135)
const COVER_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('cover') === '0');
// (?farflat=0: a far tree's card works out its colours, its air and its view cell at all four corners, as until build 1135)
const FARFLAT_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('farflat') === '0');
const HOT_K = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hot') === '0') ? '0.0' : '1.0';
const HOT_WGSL = /* wgsl */`fn hotSpot(view : vec3f, sunDir : vec3f) -> f32 { let o = max(dot(view, sunDir), 0.0); let o2 = o * o; return 1.0 + (pow(o, 48.0) * 0.30 + o2 * o2 * o2 * 0.07) * ${HOT_K}; }`;

const PALM_VARY = /* wgsl */`
fn palmVary(own : f32) -> vec3f { return vec3f(0.84 + 0.34 * fract(own * 13.71), 0.35 + 1.35 * fract(own * 29.31), (fract(own * 5.71) - 0.5) * 1.1); }
fn palmCrownOf(part : i32) -> vec3f {
  if (part == 28 || part == 29) { return vec3f(${LEAN_CROWN[0].toFixed(2)}, ${LEAN_CROWN[1].toFixed(2)}, 0.0); }
  if (part == 30 || part == 31) { return vec3f(${JUNGLE_CROWN[0].toFixed(2)}, ${JUNGLE_CROWN[1].toFixed(2)}, 0.0); }
  return vec3f(${CROWN[0].toFixed(2)}, ${CROWN[1].toFixed(2)}, 0.0);
}
`;
const PALM_FORM = { cy: 8.9, R: 5.0, ry: 3.6 };
const THORN_FORM = { cy: 5.3, R: 4.8, ry: 1.25 };
// The trees' colours, shared by PLANTS and TREE_FAR
const TREE_COLOUR = /* wgsl */`
${PALM_VARY}
fn gustPcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn gustHash(i : vec2i) -> f32 { return f32(gustPcg((u32(i.x) * 1597334677u) ^ (u32(i.y) * 3812015801u)) >> 8u) / 16777216.0; }
fn gustNoise(q : vec2f) -> f32 {
  let f = floor(q); let i = vec2i(f); let u0 = q - f; let u = u0 * u0 * (3.0 - 2.0 * u0);
  return mix(mix(gustHash(i), gustHash(i + vec2i(1, 0)), u.x), mix(gustHash(i + vec2i(0, 1)), gustHash(i + vec2i(1, 1)), u.x), u.y);
}
fn isPalmPart(part : i32) -> bool { return part <= 1 || part == 28 || part == 29 || part == 30 || part == 31; }
fn isConiferPart(part : i32) -> bool { return part == 4 || part == 5 || part == 18 || part == 19 || part == 20 || part == 21 || part == 26 || part == 27; }
fn isTreePart(part : i32) -> bool { return part <= 1 || (part >= 4 && part <= 7) || (part >= 10 && part <= 31) || part == 35; }
// Authentic RDR2 / Unreal Engine 5 natural palettes for all 12 tree species + hanging vines + tree ferns + bananas
fn treeAlbedo(part : i32, kind : i32, tone : f32, ny : f32, ax : f32, own : f32, alive : f32, S : vec4f, X : vec4f) -> vec3f {
  let palmP = isPalmPart(part);
  let conf = isConiferPart(part);
  let coldK = 1.0 - smoothstep(-3.0, 1.2, S.y);
  var c = vec3f(0.45);
  if (part == 4 || part == 5) {
    // Alpine Norway Spruce: dark craggy bark, deep Nordic spruce evergreen needles + crisp snow on upward ridges
    if (kind == 0) { c = mix(vec3f(0.11, 0.075, 0.055), vec3f(0.22, 0.145, 0.098), tone); }
    else {
      c = mix(mix(vec3f(0.016, 0.048, 0.026), vec3f(0.046, 0.096, 0.044), tone), vec3f(0.24, 0.16, 0.08), 1.0 - alive) * (0.82 + 0.28 * own);
      let topSnow = smoothstep(0.16, 0.62, ny + 0.16 * (tone - 0.5) + 0.10 * ax) * coldK * alive;
      c = mix(c, vec3f(0.84, 0.88, 0.94), topSnow * 0.90);
    }
  } else if (part == 18 || part == 19) {
    // Towering Redwood / Douglas Fir Giant: deep furrowed cinnamon-umber trunk, cathedral dark fir canopy + snow
    if (kind == 0) { c = mix(vec3f(0.17, 0.088, 0.056), vec3f(0.31, 0.160, 0.096), tone); }
    else {
      c = mix(mix(vec3f(0.015, 0.045, 0.024), vec3f(0.042, 0.088, 0.038), tone), vec3f(0.24, 0.16, 0.08), 1.0 - alive) * (0.82 + 0.28 * own);
      let topSnow = smoothstep(0.20, 0.65, ny + 0.15 * (tone - 0.5)) * coldK * alive;
      c = mix(c, vec3f(0.84, 0.88, 0.94), topSnow * 0.86);
    }
  } else if (part == 20 || part == 21) {
    // Alpine Mountain Larch: reddish-grey slender trunk, feathery bright golden-olive/chartreuse alpine needles
    if (kind == 0) { c = mix(vec3f(0.18, 0.125, 0.095), vec3f(0.30, 0.215, 0.155), tone); }
    else {
      c = mix(mix(vec3f(0.082, 0.132, 0.028), vec3f(0.220, 0.255, 0.048), tone), vec3f(0.28, 0.19, 0.08), 1.0 - alive) * (0.84 + 0.28 * own);
      let topSnow = smoothstep(0.26, 0.72, ny + 0.12 * (tone - 0.5)) * coldK * alive;
      c = mix(c, vec3f(0.84, 0.88, 0.94), topSnow * 0.76);
    }
  } else if (part == 22 || part == 23) {
    // Silver Birch / Quaking Aspen: chalky silver-white bark + luminous backlit golden-green woodland leaves
    if (kind == 0) { c = mix(vec3f(0.56, 0.54, 0.49), vec3f(0.80, 0.78, 0.73), tone); }
    else { c = mix(mix(vec3f(0.056, 0.122, 0.028), vec3f(0.148, 0.205, 0.046), tone), vec3f(0.34, 0.24, 0.08), 1.0 - alive) * (0.84 + 0.30 * own) * (0.72 + 0.38 * clamp(ny, 0.0, 1.0)); }
  } else if (part == 24 || part == 25) {
    // Woodland Oak / Hardwood: craggy dark grey-brown bark + rich RDR2 temperate oak foliage
    if (kind == 0) { c = mix(vec3f(0.13, 0.105, 0.082), vec3f(0.25, 0.205, 0.160), tone); }
    else { c = mix(mix(vec3f(0.032, 0.082, 0.022), vec3f(0.095, 0.148, 0.036), tone), vec3f(0.28, 0.19, 0.08), 1.0 - alive) * (0.82 + 0.30 * own) * (0.68 + 0.42 * clamp(ny, 0.0, 1.0)); }
  } else if (part == 26 || part == 27) {
    // Prairie Ridge Ponderosa Pine: warm cinnamon-brown furrowed trunk + deep western long-needle pine green
    if (kind == 0) { c = mix(vec3f(0.22, 0.120, 0.068), vec3f(0.38, 0.205, 0.112), tone); }
    else {
      c = mix(mix(vec3f(0.026, 0.064, 0.026), vec3f(0.066, 0.115, 0.042), tone), vec3f(0.25, 0.17, 0.08), 1.0 - alive) * (0.82 + 0.28 * own);
      let topSnow = smoothstep(0.22, 0.66, ny) * coldK * alive;
      c = mix(c, vec3f(0.84, 0.88, 0.94), topSnow * 0.85);
    }
  } else if (part == 10 || part == 11) {
    // Rainforest Mahogany / Fig Canopy Tree: dark mossy bark + lush undulating emerald rainforest canopy
    if (kind == 0) { c = mix(vec3f(0.10, 0.092, 0.068), vec3f(0.20, 0.19, 0.135), tone); }
    else { c = mix(mix(vec3f(0.018, 0.062, 0.018), vec3f(0.062, 0.132, 0.034), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.82 + 0.30 * own) * (0.66 + 0.44 * clamp(ny, 0.0, 1.0)); }
  } else if (part == 12 || part == 13) {
    // Colossal Rainforest Emergent Kapok: smooth pale cream-grey bark + sunlit tropical umbrella canopy
    if (kind == 0) { c = mix(vec3f(0.30, 0.285, 0.235), vec3f(0.46, 0.44, 0.365), tone); }
    else { c = mix(mix(vec3f(0.036, 0.092, 0.024), vec3f(0.102, 0.165, 0.044), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.84 + 0.30 * own) * (0.68 + 0.42 * clamp(ny, 0.0, 1.0)); }
  } else if (part == 14 || part == 15) {
    // Giant Rainforest Tree Fern & Kapok Fork Epiphyte Fern
    if (kind == 0) { c = mix(vec3f(0.08, 0.055, 0.04), vec3f(0.15, 0.105, 0.065), tone); }
    else { c = mix(mix(vec3f(0.030, 0.096, 0.026), vec3f(0.082, 0.160, 0.040), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.84 + 0.28 * own); }
  } else if (part == 16 || part == 17) {
    // Tropical Banana Cluster
    if (kind == 0) { c = mix(vec3f(0.15, 0.21, 0.075), vec3f(0.24, 0.29, 0.11), tone); }
    else { c = mix(mix(vec3f(0.048, 0.122, 0.030), vec3f(0.115, 0.190, 0.048), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.84 + 0.28 * own); }
  } else if (part == 35) {
    // Draping 3D Leafy Jungle Vines / Liana Curtains
    c = mix(mix(vec3f(0.026, 0.078, 0.024), vec3f(0.072, 0.145, 0.038), tone), vec3f(0.24, 0.18, 0.08), 1.0 - alive) * (0.80 + 0.30 * own);
  } else if (part == 6 || part == 7) {
    // Gnarled Desert Acacia / Mesquite: dark sun-baked desert bark + airy dusty olive-sage umbrella foliage
    if (kind == 0) { c = mix(vec3f(0.14, 0.105, 0.078), vec3f(0.27, 0.205, 0.148), tone); }
    else { c = mix(mix(vec3f(0.044, 0.080, 0.032), vec3f(0.116, 0.156, 0.058), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.82 + 0.30 * own) * (0.70 + 0.40 * clamp(ny, 0.0, 1.0)); }
  } else if (palmP) {
    // Coconut / Date / Leaning Oasis Palms & Tropical Rainforest Palm
    let isJungleP = (part == 30 || part == 31);
    if (kind == 0) {
      c = select(mix(vec3f(0.26, 0.22, 0.17), vec3f(0.42, 0.37, 0.29), tone),
                 mix(vec3f(0.19, 0.175, 0.13), vec3f(0.32, 0.295, 0.22), tone), isJungleP);
    } else {
      let gLo = select(vec3f(0.044, 0.104, 0.028), vec3f(0.028, 0.094, 0.024), isJungleP);
      let gHi = select(vec3f(0.122, 0.172, 0.044), vec3f(0.088, 0.162, 0.038), isJungleP);
      c = mix(mix(gLo, gHi, tone * tone), vec3f(0.28, 0.20, 0.09), 1.0 - alive) * (0.72 + 0.30 * ax) * (0.85 + 0.28 * own);
      if (tone < 0.10) { c = select(mix(vec3f(0.18, 0.13, 0.075), vec3f(0.32, 0.24, 0.13), ax * 1.8), vec3f(0.22, 0.12, 0.045), tone >= 0.06) * (0.85 + 0.28 * own); }
    }
  }
  if (kind == 1) {
    c = mix(c, vec3f(0.40, 0.29, 0.12) * (0.8 + 0.3 * own), smoothstep(45.0, 120.0, S.y) * 0.85);
    if (!conf) { c = mix(c, vec3f(0.86, 0.90, 0.95), (1.0 - smoothstep(-7.0, -0.5, S.y)) * (0.45 + 0.4 * clamp(ny, 0.0, 1.0)) * alive); }
    c *= 1.0 - 0.2 * clamp(S.x, 0.0, 1.0);
  }
  if (kind == 1 && isTreePart(part)) { let hu = fract(own * 7.31) - 0.5; c *= vec3f(1.0 + 0.22 * hu, 1.0 + 0.05 * hu, 1.0 - 0.24 * hu); }
  if (kind == 0 && isTreePart(part)) { let tv = fract(own * 3.71); c *= (0.86 + 0.28 * tv) * vec3f(1.0 + 0.06 * (tv - 0.5), 1.0, 1.0 - 0.06 * (tv - 0.5)); }
  c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0) * select(1.0, 1.0 - 0.6 * ax * alive, kind == 1));
  return c;
}
${HOT_WGSL}
`;

// cover: the cutout form also holds fsCover, the leaf cards' first pass (plantsCover), and its place is @invariant,
// worked out the same to the bit in both the pipelines that draw from it.
function plantsShader(farLo = FAR_PX.lo, farHi = FAR_PX.hi, mode = 'cutout', folMode = 0, facts = false, cover = false, pine = false) {
  // Use the same UV and layer in both passes. Middle cards carry a +2
  // offset in their across coordinate, outside the normal [0,1] range.
  const card = pine ? `if (part == 5) {
        let mid = a.w >= 2.0;
        o.leaf.y = a.w - select(0.0, ${pine.canopy ? 'select(2.0, 4.0, a.w >= 4.0)' : '2.0'}, mid);
        o.leaf.z = select(5.0, 2.0, mid);
      }${pine.canopy ? ` else if ((part == 19 || part == 21) && a.w >= 6.0) {
        // (a near bough, see firClose in pine.js; the quarter tells the fragment a larch from a fir)
        let top = a.w >= 8.0;
        o.leaf.y = a.w - select(6.0, 8.0, top);
        o.leaf.z = select(5.0, 2.0, top) + select(0.0, 0.25, part == 21);
      } else if ((part == 19 || part == 21) && a.w >= 2.0) {
        o.leaf.y = a.w - select(2.0, 4.0, a.w >= 4.0);
        o.leaf.z = 4.0;
      }` : ''}` : '';
  const solid = mode === 'solid';
  const procVineWGSL = /* wgsl */`
struct FolSample { rgb : vec3f, alpha : f32, nx : f32, nz : f32, ao : f32, sss : f32, twig : f32 }
fn procVineCard(uv : vec2f) -> FolSample {
  let px = uv.x * 2.0 - 1.0; let py = 1.0 - uv.y;
  let s1 = px - 0.18 * sin(py * 7.5 + 0.4);
  let s2 = px + 0.24 * cos(py * 6.2 - 1.1) - 0.22;
  let s3 = px - 0.22 * cos(py * 5.8 + 1.9) + 0.26;
  let stem = max(smoothstep(0.042, 0.016, abs(s1)), max(smoothstep(0.032, 0.012, abs(s2)), smoothstep(0.030, 0.012, abs(s3))));
  let gy = py * 14.0; let iy = floor(gy); let fy = fract(gy) - 0.5;
  let side = select(-1.0, 1.0, (i32(iy) & 1) == 0);
  let l1 = smoothstep(0.32, 0.16, length(vec2f((s1 - side * 0.20) * 1.15, fy * 0.95)));
  let l2 = smoothstep(0.28, 0.14, length(vec2f((s2 + side * 0.16) * 1.20, (fract(gy + 0.45) - 0.5) * 0.95)));
  let l3 = smoothstep(0.26, 0.13, length(vec2f((s3 - side * 0.15) * 1.25, (fract(gy + 0.72) - 0.5) * 0.95)));
  let lf = max(l1, max(l2, l3)) * smoothstep(0.0, 0.08, py) * smoothstep(1.0, 0.92, py);
  let alpha = max(stem * smoothstep(0.0, 0.06, py), lf);
  let twig = stem * (1.0 - lf * 0.85);
  let tone = 0.78 + 0.38 * lh(vec2f(iy, side));
  return FolSample(mix(vec3f(tone), vec3f(0.22, 0.15, 0.095), twig), alpha, side * 0.45, fy * 0.8, 0.66 + 0.36 * py, 0.76 * (1.0 - twig), twig);
}`;
const out = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tPaint : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tE : texture_2d<f32>;         // marks: cracked, pressed down, flattened 0..1
@group(1) @binding(9) var tM : texture_2d<f32>;         // z: how high what has been lifted hangs here (m)
@group(1) @binding(10) var tBarkAlb : texture_2d_array<f32>; // Colab 6-Species Forest Bark PBR (or 12-layer WorldArt fallback)
@group(1) @binding(11) var tBarkNrm : texture_2d_array<f32>; // Colab Bark Marigold Normal XZ, AO, Height
@group(1) @binding(12) var sArt : sampler;                   // Repeating hardware trilinear sampler
@group(1) @binding(13) var tFolAlb : texture_2d_array<f32>;  // Colab 12-Species SpeedTree Foliage/Vine/Bush (RGB + Cutout Alpha)
@group(1) @binding(14) var tFolNrm : texture_2d_array<f32>;  // Colab SpeedTree Foliage (Marigold Nx, Nz, AO, Translucency)
@group(1) @binding(15) var sFol : sampler;                   // Clamp-to-edge hardware trilinear sampler
${FIELD_READ}
${SKY}
${solid ? `struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f }` : `struct VOut { @builtin(position)${cover ? ' @invariant' : ''} pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f }`}
const CROWN = vec3f(${CROWN[0]}, ${CROWN[1]}, ${CROWN[2].toFixed(1)});
const HAND_FAR = ${FAR_ON};${cover ? '\noverride COVER_ONLY : bool = false;' : ''}

${TREE_COLOUR}
fn crownForm(part : i32, q : vec3f) -> vec4f {
  if (part == 5 || part == 19 || part == 21 || part == 27) {
    let y0 = select(select(select(1.0, 7.2, part == 19), 2.0, part == 21), 5.0, part == 27);
    let hS = select(select(select(10.4, 12.2, part == 19), 11.0, part == 21), 10.0, part == 27);
    let rB = select(select(select(2.9, 3.9, part == 19), 2.1, part == 21), 3.3, part == 27);
    let r = length(q.xz); let dir = q.xz / max(r, 1e-3);
    let u = clamp((q.y - y0) / hS, 0.0, 1.0);
    let inside = 1.0 - clamp(r / max(rB * (1.0 - 0.8 * u) + 0.15, 0.15), 0.0, 1.0);
    let rad = dir * 0.84 * smoothstep(0.0, 0.5, r);
    return vec4f(rad.x, 0.54, rad.y, (1.0 - 0.45 * inside) * mix(0.74, 1.0, u));
  }
  var c = vec3f(0.3, 12.0, 0.0); var R = 6.0; var ry = 3.2;
  if (part == 1) { c = vec3f(${CROWN[0].toFixed(2)}, ${PALM_FORM.cy.toFixed(2)}, 0.0); R = ${PALM_FORM.R.toFixed(2)}; ry = ${PALM_FORM.ry.toFixed(2)}; }
  else if (part == 29) { c = vec3f(${LEAN_CROWN[0].toFixed(2)}, ${(LEAN_CROWN[1] - 0.4).toFixed(2)}, 0.0); R = 4.6; ry = 3.4; }
  else if (part == 31) { c = vec3f(${JUNGLE_CROWN[0].toFixed(2)}, ${(JUNGLE_CROWN[1] - 0.5).toFixed(2)}, 0.0); R = 5.2; ry = 3.8; }
  else if (part == 7) { c = vec3f(0.0, ${THORN_FORM.cy.toFixed(2)}, 0.0); R = ${THORN_FORM.R.toFixed(2)}; ry = ${THORN_FORM.ry.toFixed(2)}; }
  else if (part == 13) { c = vec3f(0.3, 27.8, 0.0); R = 10.6; ry = 2.8; }
  else if (part == 15) { c = vec3f(0.15, 3.0, 0.05); R = 2.8; ry = 1.4; }
  else if (part == 17) { c = vec3f(0.03, 2.6, 0.0); R = 2.4; ry = 1.6; }
  else if (part == 23) { c = vec3f(0.12, 9.6, 0.0); R = 3.6; ry = 4.0; }
  else if (part == 25) { c = vec3f(0.2, 9.8, 0.0); R = 5.8; ry = 3.6; }
  else if (part == 35) { return vec4f(normalize(vec3f(q.x, 0.2, q.z) + vec3f(1e-4)), 0.72); }
  let d = q - c;
  let e = length(vec3f(d.x / R, d.y / ry, d.z / R));
  let nf = vec3f(d.x / (R * R), d.y / (ry * ry), d.z / (R * R));
  return vec4f(nf / max(length(nf), 1e-6), mix(0.58, 1.0, smoothstep(0.3, 1.0, e)) * mix(0.74, 1.0, smoothstep(-1.0, 0.5, d.y / ry)));
}
fn treeTallOf(part : i32) -> f32 {
  if (part <= 1) { return ${TREE_TALL.palm.toFixed(1)}; }
  if (part == 4 || part == 5) { return ${TREE_TALL.pine.toFixed(1)}; }
  if (part == 6 || part == 7) { return ${TREE_TALL.thorn.toFixed(1)}; }
  if (part == 10 || part == 11) { return ${TREE_TALL.broadleaf.toFixed(1)}; }
  if (part == 12 || part == 13) { return ${TREE_TALL.kapok.toFixed(1)}; }
  if (part == 14 || part == 15) { return ${TREE_TALL.fern.toFixed(1)}; }
  if (part == 16 || part == 17) { return ${TREE_TALL.banana.toFixed(1)}; }
  if (part == 18 || part == 19) { return ${TREE_TALL.douglas.toFixed(1)}; }
  if (part == 20 || part == 21) { return ${TREE_TALL.larch.toFixed(1)}; }
  if (part == 22 || part == 23) { return ${TREE_TALL.birch.toFixed(1)}; }
  if (part == 24 || part == 25) { return ${TREE_TALL.oak.toFixed(1)}; }
  if (part == 26 || part == 27) { return ${TREE_TALL.ponderosa.toFixed(1)}; }
  if (part == 28 || part == 29) { return ${TREE_TALL.leanpalm.toFixed(1)}; }
  if (part == 30 || part == 31) { return ${TREE_TALL.junglepalm.toFixed(1)}; }
  if (part == 35) { return 15.0; }
  return 7.0;
}
fn smallReachOf(part : i32) -> f32 {
  if (part == 3) { return ${REACH.grass.toFixed(1)}; }
  if (part == 33) { return ${REACH.woodfern.toFixed(1)}; }
  if (part == 32) { return ${REACH.bush.toFixed(1)}; }
  if (part == 9) { return ${REACH.shrub.toFixed(1)}; }
  if (part == 8) { return ${REACH.aloe.toFixed(1)}; }
  return ${REACH.scrub.toFixed(1)};
}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) a : vec4f, @location(3) inst : vec4f${facts ? `,
  @location(4) fS : vec4f, @location(5) fXs : vec4f, @location(6) fGp : vec4f, @location(7) fHw : vec4f, @location(8) fE : vec4f` : ''}) -> VOut {
  let base = inst.xy; let size = inst.z; let own = inst.w;
  let part = i32(floor(a.y)); let tone = fract(a.y);
  let palmP = isPalmPart(part);
  let conf = isConiferPart(part);
  let treeP = isTreePart(part);
  let straight = treeP && !palmP;
  var kind = 2;
  if (part == 3) { kind = 3; }
  else if (treeP) { kind = part & 1; }
  let uv = base / F.map.x;
  ${facts ? `// (the fields at the plant's foot: read once a plant by PLANT_FACTS and handed to every corner of it)
  let h = fHw.x;` : `let h = fieldBilinear(tH, base).r;`}
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  var reach = 1.0e9;
  if (kind >= 2) { reach = smallReachOf(part) * F.air.w; }
  let tallK = select(1.2, treeTallOf(part), kind <= 1);
  let pxSize = tallK * size / max(toCam * F.misc.w * select(1.0, max(F.fine.w, 1.0), kind <= 1), 1e-4);
  let shown = select(smoothstep(2.5, 5.0, pxSize), step(mix(${farLo.toFixed(1)}, ${farHi.toFixed(1)}, fract(own * 17.17)), pxSize), kind <= 1 && HAND_FAR);
  if (toCam > reach || shown <= 0.0) { var gone : VOut; gone.pos = vec4f(2.0, 2.0, 2.0, 1.0); return gone; }
  ${facts ? `let S = fS;
  let X = vec4f(fXs.x, fXs.y, 0.0, 0.0);
  let Sh = vec4f(fXs.z, 0.0, 0.0, fXs.w);
  var wnd = fHw.yz;` : `let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  var wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy;`}
  var Sx = vec2f(0.0); var Fx = 0.0;
  for (var i = 0; i < 4; i++) {
    let s4 = F.streams[i * 2]; if (s4.w <= 0.0) { continue; }
    let f = 1.0 - smoothstep(0.5, 1.0, distance(base, s4.xy) / max(s4.z, 0.01));
    Sx += F.streams[i * 2 + 1].xy * (s4.w * f); Fx += f;
  }
  if (Fx > 0.0) { wnd = mix(wnd, Sx / Fx, min(Fx, 1.0)); }
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = base - w.xy; let d = length(r); let f = 1.0 - smoothstep(0.5, 1.0, d / max(w.z, 0.01));
    if (f <= 0.0) { continue; }
    let rn = r / max(d, 0.3); let x = d / max(w.z * 0.33, 0.5); let swirl = w.w * x / (0.5 + 0.5 * x * x);
    wnd += (vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4) * f;
  }
  ${facts ? `let marks = vec4f(0.0, 0.0, fE.x, fE.y);` : `let marks = textureSampleLevel(tE, sLin, uv, 0.0);`}
  let flat = marks.z; let taken = marks.w;
  ${facts ? `let P = vec4f(0.0, 0.0, 0.0, fGp.w);` : `let P = textureSampleLevel(tPaint, sLin, uv, 0.0);`}
  var p = p0; var o : VOut;
  ${pine?.canopy ? `// The overhead view stays inside the branches when seen from
  // the side. Open it only as the camera sees down between boughs.
  if (conf && a.w >= 4.0 && a.w < 6.0) {
    let overhead = smoothstep(0.24, 0.82, (F.cam.y - h) / max(toCam, 0.01));
    p.x *= overhead; p.z *= overhead;
  }` : ''}
  let pCr = palmCrownOf(part);

  var alive = 1.0;
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  if (kind >= 2) {
    alive = smoothstep(0.012, 0.10, S.z);
    p.y *= (0.22 + 0.78 * alive) * (1.0 - 0.9 * smoothstep(0.5, 1.0, X.x) * (1.0 - alive));
  } else if (kind == 1) {
    alive = clamp(max(X.y * 3.5, smoothstep(0.010, 0.034, X.y) * (1.0 - smoothstep(0.05, 0.45, X.x))), 0.0, 1.0);
    if (straight) {
      let k = mix(0.18, 1.0, alive) * (1.0 - burnt);
      p = vec3f(p.x * k, p.y * mix(1.0, 0.10, burnt), p.z * k);
    } else {
      let crown = vec3f(pCr.x * (1.0 - burnt), pCr.y * mix(1.0, 0.10, burnt), 0.0);
      p = crown + (p - pCr) * mix(0.30, 1.0, alive) * (1.0 - burnt) - vec3f(0.0, (1.0 - alive) * a.x * 1.2 * (1.0 - burnt), 0.0);
    }
  } else if (p.y > 0.0) {
    let tt = clamp(p.y / max(pCr.y, 1.0), 0.0, 1.0);
    p = vec3f(p.x - pCr.x * tt * tt * burnt * select(1.0, 0.0, straight), p.y * mix(1.0, 0.10, burnt), p.z);
  }
  // Heat wilts a crown before it burns
  if (kind == 1) {
    let wilt = smoothstep(40.0, 110.0, S.y) * alive;
    p = vec3f(p.x * (1.0 + 0.12 * wilt * a.x), p.y - wilt * a.x * a.x * 0.9, p.z * (1.0 + 0.12 * wilt * a.x));
  }
  // Individual palm height, lean & frond-hang variation (leanpalm stays dramatically curved!)
  if (palmP) {
    var pv = palmVary(own);
    if (part == 28 || part == 29) { pv.y = 0.78 + 0.44 * fract(own * 29.31); }
    let mb = mix(1.0, 0.10, burnt);
    if (kind == 0) {
      let tt = clamp(p0.y / max(pCr.y, 1.0), 0.0, 1.0);
      p = vec3f(p.x + pCr.x * (pv.y - 1.0) * tt * tt * (1.0 - burnt), p.y * pv.x, p.z);
    } else {
      p = vec3f(p.x + pCr.x * (pv.y - 1.0) * (1.0 - burnt), p.y + (pv.x - 1.0) * pCr.y * mb - pv.z * a.x * a.x * mix(0.30, 1.0, alive) * (1.0 - burnt), p.z);
    }
  }
  p *= size * (1.0 - smoothstep(reach * 0.72, reach, toCam)) * shown;
  // Natural per-tree height/girth & subtle lean variation across ALL non-palm trees (matches TREE_SHADOWS & TREE_FAR!)
  if (straight) {
    let hv = select(0.84 + 0.36 * fract(own * 13.71), 0.88 + 0.26 * fract(own * 13.71), conf);
    let wv = 1.0 / sqrt(hv);
    let lkScale = select(select(0.16, 0.30, part == 6 || part == 7), 0.06, conf);
    let lk = (fract(own * 29.31) - 0.5) * lkScale;
    p = vec3f(p.x * wv + p.y * hv * lk, p.y * hv, p.z * wv);
  }
  if (part == 6 || part == 7) {
    let tf = clamp(p0.y / 1.85, 0.0, 1.0);
    let b1 = (fract(own * 5.13) - 0.5) * 0.9; let b2 = (fract(own * 8.71) - 0.5) * 0.7;
    p = vec3f(p.x + b1 * sin(tf * 3.1416) * size, p.y, p.z + b2 * sin(tf * 6.2832) * size);
  }
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);
  ${facts ? `let gr = vec4f(fGp.x, fGp.y, 0.0, fGp.z);` : `let gr = textureSampleLevel(tGrav, sLin, uv, 0.0);`}
  let felled = smoothstep(0.5, 1.0, flat);
  let hang = ${facts ? `fHw.w` : `textureSampleLevel(tM, sLin, uv, 0.0).z`} * select(smoothstep(0.05, 0.5, flat), felled, kind <= 1) * (0.25 + 0.45 * fract(own * 7.3));
  let afloat = clamp(hang / 1.5, 0.0, 1.0);
  if (flat > 0.01) {
    if (kind <= 1) {
      let fall = felled * (1.0 - 0.75 * afloat) * 1.42; let cf = cos(fall); let sf = sin(fall);
      let along = ca * p.x + sa * p.z; let across = -sa * p.x + ca * p.z;
      let a2 = along * cf + p.y * sf; let y2 = max(p.y * cf - along * sf, 0.05 * a.x) * (1.0 - 0.5 * felled * a.x);
      p = vec3f(ca * a2 - sa * across, y2, sa * a2 + ca * across);
    } else { p = vec3f(p.x * (1.0 + 0.6 * flat), p.y * (1.0 - 0.9 * flat), p.z * (1.0 + 0.6 * flat)); }
  }
  var n = vec3f(ca * n0.x - sa * n0.z, n0.y, sa * n0.x + ca * n0.z);
  var formK = 0.0; var formAO = 1.0;
  let isCard = a.z >= -0.5;
  if (kind == 1 && treeP) {
    let cf = crownForm(part, p0);
    formK = smoothstep(0.025, 0.14, toCam * F.misc.w);
    let nf = vec3f(ca * cf.x - sa * cf.z, cf.y, sa * cf.x + ca * cf.z);
    n = mix(n, nf * max(length(n), 0.5), formK);
    formAO = mix(0.58 + 0.42 * cf.w, cf.w, formK);
    if (part == 7) { formAO *= mix(mix(0.62, 1.0, smoothstep(-0.7, 0.45, n0.y)), 1.0, formK); }
    if (conf) { formAO *= mix(0.58, 1.05, smoothstep(-0.55, 0.45, n0.y)); }
  }

  let sp = length(wnd);
  let t = F.cam.w;
  let flutter = sin(t * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(t * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, sp));
  var limp = 0.5;
  if (straight) { limp = select(1.3, 0.6, kind == 0) * size; } else if (part == 8) { limp = 0.12 * size; } else if (palmP && kind == 0) { limp = 1.1 * size; } else if (palmP && kind == 1) { limp = 2.4 * size; } else if (kind == 2) { limp = 0.5 * size; } else { limp = 0.42 * size; }
  var gust = 1.0;
  ${shoots?`let sprayLeaf = isCard && (part==7 || part==11 || part==13 || part==23 || part==25);
  if(sprayLeaf){limp=mix(1.3,.68,a.z)*size;}`:''}
  if (kind <= 1 || straight) {
    let gq = (base + F.world.xy - F.drift.xy - wnd / max(sp, 0.01) * a.x * 6.0) / 38.0;
    let gn = gustNoise(gq) * 0.7 + gustNoise(gq * 2.3 + vec2f(5.1, 1.7)) * 0.3;
    gust = mix(1.0, 0.45 + 1.25 * smoothstep(0.25, 0.85, gn), clamp(F.wind.w * 1.6 + 0.35, 0.0, 1.0));
  }
  let wf = (1.0 - exp(-sp * gust * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter * gust);
  var bend = limp * a.x * a.x;
  if (palmP && kind == 0) { bend = size * clamp(a.x / 0.3, 0.0, 1.0); limp = size; }
  if (palmP && kind == 1) { bend = size + limp * max(a.x * a.x - 0.09, 0.0); }
  let lean = wf * bend;
  let dirW = wnd / max(sp, 0.01);
  p = vec3f(p.x + dirW.x * lean, p.y - lean * lean / max(2.0 * limp, 0.2) * a.x, p.z + dirW.y * lean);
  if (kind == 1) { p.y += sin(t * 2.6 + own * 31.0 + tone * 20.0) * 0.03 * (0.3 + sp * 0.12 * gust) * a.x * size${shoots?' * select(1.,a.z,sprayLeaf)':''}; }
  if (palmP && kind == 1) {
    let rel = p0.xz - pCr.xz; let fd = rel / max(length(rel), 1e-3);
    let fdw = vec2f(ca * fd.x - sa * fd.y, sa * fd.x + ca * fd.y);
    let fside = vec2f(-fdw.y, fdw.x);
    let ws = (1.0 - exp(-sp * gust * 0.07)) * a.x * a.x * size;
    let toss = sin(t * (2.3 + 0.9 * fract(tone * 13.7)) + tone * 41.0 + own * 17.0) * (0.25 + 0.75 * gust);
    let upw = max(-dot(fdw, dirW), 0.0);
    let sw = fside * toss * 0.55 * ws;
    p = vec3f(p.x + sw.x + dirW.x * upw * 0.9 * ws, p.y + (upw * 0.9 + 0.25 * toss) * ws, p.z + sw.y + dirW.y * upw * 0.9 * ws);
  }
  let give = bend;
  p = vec3f(p.x + gr.y * 0.05 * give, max(p.y + clamp(1.0 - gr.x, -3.0, 2.5) * 0.35 * give, 0.02 * a.x), p.z + gr.w * 0.05 * give);
  var shove = vec2f(0.0);
  for (var i = 0; i < 4; i++) {
    let rg = F.rings[i]; if (rg.w <= 0.0) { continue; }
    let d = base - rg.xy; let dl = length(d); let at = dl - rg.z;
    let bh = max(-at, 0.0);
    let ring = select(exp(-at * at / 40.0), exp(-bh / select(9.0, 14.0, palmP)) * cos(bh * select(0.5, 0.33, palmP)), at < 0.0);
    shove += d / max(dl, 0.5) * ring * rg.w;
  }
  for (var i = 0; i < 8; i++) {
    let bo = select(F.bolts2[max(i - 4, 0)], F.bolts[min(i, 3)], i < 4);
    if (bo.w <= 0.0 || F.boltx[i * 3].y < 0.5) { continue; }
    let d = base - bo.xz; let dl = length(d);
    shove += d / max(dl, 0.5) * (1.0 - smoothstep(4.0, 24.0, dl)) * (1.0 - bo.w) * exp(-bo.w * 2.5) * cos(bo.w * select(19.0, 13.0, palmP)) * 0.95;
  }
  if (dot(shove, shove) > 1e-6) {
    let wob = 1.0 + 0.35 * sin(t * 16.0 + own * 40.0 + dot(base, vec2f(0.3, 0.2)));
    let sv = clamp(shove, vec2f(-1.5), vec2f(1.5)) * bend * 0.9 * wob;
    p = vec3f(p.x + sv.x, max(p.y - dot(sv, sv) * 0.15, 0.02 * a.x), p.z + sv.y);
  }

  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8 + own * 30.0) * 0.25 * afloat, h + p.y + hang, base.y + p.z + cos(F.cam.w * 0.7 + own * 17.0) * 0.25 * afloat);
  if (taken > 0.0) {
    let k = taken * taken;
    let inHole = F.hole.w > 0.001 && distance(base, F.hole.xz) < F.hole2.y * 1.15;
    world = mix(world, mix(vec3f(base.x, h, base.y), F.hole.xyz, select(0.0, 1.0, inHole)), k);
    world = mix(world, vec3f(base.x, h, base.y), select(1.0, 0.0, inHole) * step(0.999, taken));
    if (taken >= 0.999) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  }
  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));
${cover ? `  if (COVER_ONLY) {
    // (the leaf cards' first pass, plantsCover: the place, which leaf picture and where in it, and how far: no colour,
    // no air, no clouds. The place above is the same arithmetic in both pipelines, and @invariant)
    if (isCard) {
      var folL = 0;
      if (part == 5 || part == 9) { folL = 1; }
      else if (palmP) { folL = 2; }
      else if (part == 15 || part == 33) { folL = 3; }
      else if (part == 7 || part == 2) { folL = 4; }
      else if (part == 17) { folL = 5; }
      else if (part == 23) { folL = 6; }
      else if (part == 19 || part == 27) { folL = 7; }
      else if (part == 21) { folL = 8; }
      else if (part == 11 || part == 13) { folL = 9; }
      else if (part == 35) { folL = 10; }
      else if (part == 32) { folL = 11; }
      o.leaf = vec4f(a.z, a.w, f32(folL), 100.0);
      ${card}
      o.airA = vec4f(0.0, 0.0, 0.0, distance(F.cam.xyz, world));
    }
    return o;
  }
` : ''}
  // ---- colour
  var c = vec3f(0.5);
  let foot = 0.55 + 0.45 * a.x;
  let hu = fract(own * 7.31) - 0.5; let th = fract(tone * 7.77 + 0.13);
  if (treeP) { c = treeAlbedo(part, kind, tone, n0.y, a.x, own, alive, S, X); }
  else if (part == 8) {
    c = mix(vec3f(0.16, 0.30, 0.20), vec3f(0.34, 0.47, 0.30), th) * (0.7 + 0.3 * a.x + 0.25 * foot) * (0.85 + 0.3 * own);
    c = mix(c, vec3f(0.40, 0.23, 0.15) * (0.8 + 0.3 * th), smoothstep(0.55, 0.95, fract(own * 5.37)) * (0.2 + 0.55 * smoothstep(0.1, 0.4, a.x)));
  } else if (part == 9) {
    if (tone < 0.06) { c = vec3f(0.14, 0.10, 0.072); }
    else {
      c = mix(vec3f(0.022, 0.058, 0.030), vec3f(0.060, 0.108, 0.048), tone) * (0.82 + 0.28 * own) * foot;
      c *= vec3f(1.0 + 0.12 * hu, 1.0 + 0.02 * hu, 1.0 - 0.06 * hu + 0.18 * max(-hu, 0.0));
      c = mix(c, vec3f(0.84, 0.88, 0.94), smoothstep(0.24, 0.68, n0.y + 0.15 * (tone - 0.5)) * (1.0 - smoothstep(-3.0, 1.2, S.y)) * alive * 0.88);
    }
  } else if (part == 32) {
    // Dense Woodland & Tropical Leafy Bush (twigs when tone < 0.06, rich natural olive-forest leaves otherwise)
    if (tone < 0.06) { c = vec3f(0.14, 0.10, 0.068); }
    else {
      c = mix(vec3f(0.032, 0.088, 0.024), vec3f(0.102, 0.158, 0.040), tone) * (0.82 + 0.30 * own) * foot;
      c *= vec3f(1.0 + 0.18 * hu, 1.0 + 0.04 * hu, 1.0 - 0.18 * hu);
      let coldK = 1.0 - smoothstep(-3.0, 1.2, S.y);
      c = mix(c, vec3f(0.84, 0.88, 0.94), smoothstep(0.32, 0.72, n0.y) * coldK * alive * 0.78);
    }
  } else if (part == 33) {
    // Forest Floor Sword Fern Cluster: rich mossy emerald-green sword ferns
    c = mix(vec3f(0.034, 0.102, 0.026), vec3f(0.095, 0.172, 0.042), tone) * (0.82 + 0.30 * own) * foot;
    c *= vec3f(1.0 + 0.14 * hu, 1.0 + 0.04 * hu, 1.0 - 0.14 * hu);
  } else if (kind == 2) {
    if (tone < 0.06) { c = vec3f(0.14, 0.10, 0.068); }
    else {
      c = mix(mix(vec3f(0.24, 0.19, 0.11), vec3f(0.36, 0.30, 0.17), tone), vec3f(0.11, 0.18, 0.058), clamp(P.a * 0.6 + hu * 0.3, 0.0, 1.0)) * foot;
      c *= vec3f(1.0 + 0.08 * hu, 1.0, 1.0 - 0.12 * hu) * (0.9 + 0.2 * fract(own * 3.71));
      c = mix(vec3f(0.13, 0.095, 0.065) * (0.8 + 0.4 * tone), c, smoothstep(0.08, 0.42, a.x));
    }
  } else {
    c = mix(vec3f(0.40, 0.33, 0.15), vec3f(0.095, 0.19, 0.052), clamp(P.a * 1.15 + hu * 0.3, 0.0, 1.0)) * (0.78 + 0.40 * th) * foot;
    c *= vec3f(1.0 + 0.10 * hu, 1.0 + 0.03 * hu, 1.0 - 0.14 * hu);
    c = mix(c, vec3f(0.46, 0.39, 0.22) * (0.85 + 0.3 * th), smoothstep(0.55, 1.0, a.x) * (0.15 + 0.45 * (1.0 - clamp(P.a, 0.0, 1.0))) * (0.5 + fract(own * 3.31)));
    if (n0.y > 0.99) { c = mix(vec3f(0.18, 0.11, 0.055), vec3f(0.28, 0.18, 0.095), th) * (0.85 + 0.3 * own); }
  }
  ${pine?.canopy ? `if (isCard && a.w >= 2.0 && !(a.w >= 6.0 && a.w < 8.0) && conf) {
    // A whole projected bough needs one weather state across the card.
    // Its per-needle slope is in the packed map, independent of the fold.
    c = vec3f((1.0 - smoothstep(-3.0, 1.2, S.y)) * alive, clamp(X.x * 1.3, 0.0, 1.0), f32(part == 21));
    formAO = 1.0;
  }` : ''}
  if (!treeP) {
    c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0));
    c *= 1.0 - 0.3 * clamp(S.x, 0.0, 1.0) * f32(kind >= 2);
  }

  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - world);
  var lit = 1.0 - smoothstep(0.0, 1.4, Sh.x - world.y);
  if (kind >= 2) { lit *= 1.0 - 0.5 * smoothstep(0.0, 1.5, Sh.w - world.y); }
  let distW = distance(F.cam.xyz, world);
  let cb = cloudsBetween(world, distW);
  let cloudVis = 1.0 - cb.a;
  ${solid ? '' : `let tau = airTau(world.y, distW);
  let T = hazeThrough(tau);
  let hz = airTint(view, 1.0 - exp(-(tau.x + tau.y + tau.z))) * (1.0 - T);
  let cs = mix(0.48, 1.0, cloudShadowQuick(world));
  o.wnrm = vec4f(normalize(n), lit);
  o.airM = vec4f(cs * T * cloudVis, formAO);
  o.airA = vec4f(hz * cloudVis + cb.rgb, distW);
  o.wpos = world;

  if (isCard) {
    // 12-Species UE5 SpeedTree Cutout Layer Mapping:
    // 0:Oak, 1:Spruce/Juniper, 2:Palm, 3:Fern/SwordFern, 4:Acacia/Scrub, 5:Banana,
    // 6:Birch, 7:Douglas/Ponderosa, 8:Larch, 9:Rainforest Kapok/Mahogany, 10:Hanging Vine, 11:Woodland Bush
    var folL = 0;
    if (part == 5 || part == 9) { folL = 1; }
    else if (palmP) { folL = 2; }
    else if (part == 15 || part == 33) { folL = 3; }
    else if (part == 7 || part == 2) { folL = 4; }
    else if (part == 17) { folL = 5; }
    else if (part == 23) { folL = 6; }
    else if (part == 19 || part == 27) { folL = 7; }
    else if (part == 21) { folL = 8; }
    else if (part == 11 || part == 13) { folL = 9; }
    else if (part == 35) { folL = 10; }
    else if (part == 32) { folL = 11; }
    let fireG = clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);
    o.color = c;
    o.leaf = vec4f(a.z, a.w, f32(folL), 100.0 + fireG);
    ${card}
    return o;
  }`}

  // (the light on the corner itself, for all that is not a leaf card: worked out here, after the cards have left with
  // their own colour; above them until build 1131, where every card's corner paid for it and threw it away)
  var nl = dot(n, sunDir);
  if (kind >= 1) { nl = mix(abs(nl) * 0.7 + 0.3, clamp(dot(normalize(n), sunDir) * 0.64 + 0.40, 0.05, 1.0), formK); } else { nl = clamp(nl * 0.8 + 0.2, 0.0, 1.0); }
  let through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.7 * f32(kind >= 1);
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  var col = c * (sunC * (nl + through) * lit * hotSpot(view, sunDir) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10) * formAO;
  col += vec3f(3.2, 1.0, 0.18) * clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);
  ${lantern?'col=localLit(col,c*formAO,localSkyAt(world.xz),n.y);':''}
  o.color = airBetweenWith(col+c*lampFill(world), world, view, distW, cb);
  // Species bark encoding (negative w) or opaque FAR-LOD crown/blade detail (positive w):
  // Bark species codes: 0:Birch(white+knots), 1:Redwood/Douglas/Ponderosa/Larch, 2:Oak/Spruce/Acacia,
  //                     3:Ringed Palm, 4:Smooth Pale Kapok, 5:Mossy Rainforest Mahogany, 6:TreeFern/Banana
  var barkSp = -1;
  if (part == 22) { barkSp = 0; }
  else if (part == 18 || part == 26 || part == 20) { barkSp = 1; }
  else if (part == 4 || part == 24 || part == 6) { barkSp = 2; }
  else if (palmP && kind == 0) { barkSp = 3; }
  else if (part == 12) { barkSp = 4; }
  else if (part == 10) { barkSp = 5; }
  else if (part == 14 || part == 16) { barkSp = 6; }
  var lf = vec4f(0.0);
  if (barkSp >= 0 && kind == 0) {
    lf = vec4f(n0.x, n0.z, p0.y * size, -(f32(barkSp) * 2.0 + 0.01 + (1.0 - smoothstep(22.0, 68.0, toCam)) * cloudVis * 0.98));
  } else if (treeP && kind == 1) {
    let crSp = select(select(3, 1, conf), 0, palmP);
    let sh = (1.0 - smoothstep(35.0, 140.0, toCam)) * alive * cloudVis;
    lf = vec4f(p0 * size, f32(crSp) * 2.0 + sh * 0.98);
  } else if (part == 3 || part == 8) {
    let az = fract(a.y) / 0.99 * 6.2832; let sd = vec3f(-sin(az), 0.0, cos(az));
    let near = select(vec2f(5.0, 16.0), vec2f(7.0, 24.0), part == 8);
    let sh = (1.0 - smoothstep(near.x, near.y, toCam)) * alive * cloudVis * step(n0.y, 0.99);
    lf = vec4f(select(a.x, a.x / 0.4, part == 8), dot(n0, sd) / ${EDGE.toFixed(2)}, fract(own * 13.1) * 9.0 + 0.1 * size, select(16.0, 18.0, part == 8) + sh * 0.98);
  }
  o.leaf = lf;
  return o;
}
fn lh(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn ln2(p : vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lh(i), lh(i + vec2f(1.0, 0.0)), u.x), mix(lh(i + vec2f(0.0, 1.0)), lh(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn h22(p : vec2f) -> vec2f { return fract(sin(vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)))) * 43758.5453); }
fn rn(uu : f32, n : f32, k : f32, y : f32) -> f32 {
  return mix(ln2(vec2f(uu * k, y)), ln2(vec2f((uu - n) * k, y)), smoothstep(0.8, 1.0, uu / n));
}
fn artBark(c : vec3f, uv : vec2f, layer : i32, pxUV : f32, albW : f32, nrmW : f32) -> vec3f {
  let dim = textureDimensions(tBarkAlb).x;
  if (dim < 32u) { return c; }
  let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
  let ta = textureSampleLevel(tBarkAlb, sArt, uv, layer, lod);
  let tn = textureSampleLevel(tBarkNrm, sArt, uv, layer, lod);
  let aLin = ta.rgb * ta.rgb;
  let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
  let cLum = max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
  let pTint = c * clamp(aLum * 2.8, 0.42, 1.42);
  let pMatch = aLin * clamp((cLum / aLum) * 0.75 + 0.30, 0.35, 1.55);
  var out = mix(c, mix(pTint, pMatch, 0.55), albW);
  let nx = (tn.r * 2.0 - 1.0); let nz = (tn.g * 2.0 - 1.0);
  let sunKick = clamp(nx * F.sunDir.x + nz * F.sunDir.z, -0.75, 0.75) * nrmW;
  let ao = mix(0.42, 1.06, tn.b);
  return out * clamp((1.0 + sunKick) * ao, 0.30, 1.48);
}
fn barkC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f) -> vec3f {
  let w = -l.w; let spc = i32(floor(w * 0.5 + 0.001)); let s = clamp((w - 0.01 - 2.0 * f32(spc)) / 0.98, 0.0, 1.0);
  if (s <= 0.0) { return c; }
  let r2 = max(dot(l.xy, l.xy), 1e-4);
  let dA = (abs(l.x * dX.y - l.y * dX.x) + abs(l.x * dY.y - l.y * dY.x)) / r2;
  let dH = abs(dX.z) + abs(dY.z);
  let u01 = atan2(l.y, l.x) / 6.2832 + 0.5; let y = l.z;
  let numL = textureNumLayers(tBarkAlb);
  // Dedicated 6-species Colab Megascans Bark Pack (forest_bark_v1.bin, 6 layers)!
  if (textureDimensions(tBarkAlb).x >= 32u && numL == 6u) {
    let bLayer = clamp(spc, 0, 5);
    let bUv = vec2f(u01 * select(2.0, 1.6, bLayer == 3 || bLayer == 0), y * select(0.50, 0.70, bLayer == 3));
    let pxB = max(dA / 3.1416, dH * 0.6);
    var colB = artBark(c, bUv, bLayer, pxB, s * 0.92, s * 0.65);
    if (bLayer == 3) {
      let fineY = 1.0 - smoothstep(0.08, 0.24, dH);
      let ring = abs(fract(y / 0.20 + 0.05 * sin(u01 * 37.699)) - 0.5) * 2.0;
      colB *= mix(1.0, mix(0.62, 1.12, smoothstep(0.10, 0.48, ring)), fineY * s);
    }
    if (bLayer == 5) { let moss = (1.0 - smoothstep(0.4, 3.8, y)) * 0.55; colB = mix(colB, vec3f(0.08, 0.15, 0.045), moss * s); }
    return colB;
  }
  // Procedural + WorldArt fallback (instant realistic Birch white lenticels, Palm rings, Redwood furrows, Mossy Mahogany!)
  var col = c;
  let N = select(8.0, 6.0, spc == 3 || spc == 0);
  let uu = u01 * N; let du = dA / 6.2832 * N;
  let fineU = 1.0 - smoothstep(0.25, 0.55, du); let fineY = 1.0 - smoothstep(0.08, 0.22, dH);
  if (spc == 0) {
    // Silver Birch chalky white papery bark with dark horizontal lenticel streaks & black basal bark fissures!
    let lent = smoothstep(0.66, 0.84, rn(uu, N, 0.6, y * 14.0)) * smoothstep(0.42, 0.68, ln2(vec2f(u01 * 5.0, y * 3.2)));
    let knot = smoothstep(0.76, 0.88, rn(uu, N, 1.1, y * 1.4));
    let baseDark = (1.0 - smoothstep(0.3, 1.8, y)) * smoothstep(0.32, 0.65, rn(uu, N, 2.2, y * 2.0));
    col = mix(col, vec3f(0.08, 0.075, 0.07), clamp(lent * 0.72 + knot * 0.85 + baseDark * 0.80, 0.0, 0.92) * fineU);
  } else if (spc == 3) {
    // Coconut / Date Palm crisp annular frond-scar rings + fibrous vertical grain
    let r = abs(fract(y / 0.20 + 0.06 * sin(uu * 6.2832)) - 0.5) * 2.0;
    let fib = 0.92 + 0.16 * rn(uu, N, 3.0, y * 9.0);
    col = col * mix(1.0, mix(0.56, 1.12, smoothstep(0.12, 0.52, r)), fineY) * mix(1.0, fib, fineU);
  } else {
    let bLayer = select(0, 1, spc == 4 || spc == 6);
    if (textureDimensions(tBarkAlb).x >= 32u) {
      let bUv = vec2f(u01 * 2.0, y * 0.55);
      col = artBark(c, bUv, bLayer, max(dA / 3.1416, dH * 0.6), s * 0.86, s * 0.55);
    } else {
      let fu = abs(fract(uu + 0.4 * rn(uu, N, 0.6, y * 1.4)) - 0.5) * 2.0;
      col = c * mix(1.0, mix(0.44, 1.14, smoothstep(0.15, 0.55, fu)), fineU * mix(0.6, 1.0, fineY));
    }
    if (spc == 5 || spc == 1) {
      let mossH = select(2.6, 4.0, spc == 5);
      let moss = (1.0 - smoothstep(0.3, mossH, y)) * smoothstep(0.35, 0.68, rn(uu, N, 0.7, y * 0.9 + 3.0));
      col = mix(col, vec3f(0.08, 0.15, 0.045), moss * select(0.45, 0.75, spc == 5));
    }
  }
  return mix(c, col, s);
}
fn smallC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f, spc : i32, s : f32) -> vec3f {
  let al = l.x;
  let rest = max(select(1.0 - al, 1.0 - clamp((al - 0.375) / 0.625, 0.0, 1.0), spc == 9), 0.05);
  let ac = clamp(abs(l.y) / rest, 0.0, 1.0);
  let fine = 1.0 - smoothstep(0.25, 0.6, (abs(dX.y) + abs(dY.y)) / rest);
  var col = c;
  if (spc == 8) {
    let keel = 1.0 - smoothstep(0.0, 0.22, ac);
    let vein = 0.94 + 0.06 * smoothstep(0.3, 0.7, abs(fract(ac * 2.5 + 0.25) - 0.5) * 2.0);
    col = c * mix(1.0, (1.0 + 0.14 * keel) * (1.0 - 0.18 * smoothstep(0.7, 1.0, ac)) * vein, fine);
    col = mix(col, c * vec3f(1.25, 1.15, 0.8) + vec3f(0.05, 0.04, 0.02), smoothstep(0.86, 1.0, al) * 0.55);
  } else {
    let g = vec2f(al * 15.0 + 0.5 * ln2(vec2f(ac * 3.0, l.z)), ac * 3.2 + step(0.0, l.y) * 7.0 + l.z);
    let h = h22(floor(g) + vec2f(l.z * 3.1, 0.0)); let d = fract(g) - 0.5 - (h - 0.5) * 0.4;
    let band = smoothstep(0.35, 0.6, ln2(vec2f(al * 6.0, l.z * 2.0)));
    let fleck = (1.0 - smoothstep(0.18, 0.3, length(d * vec2f(1.0, 1.6)))) * step(0.3, h.x) * band;
    let dA = max(abs(dX.x), abs(dY.x));
    col = mix(c, c * 1.35 + vec3f(0.07, 0.08, 0.06), fleck * (1.0 - smoothstep(0.02, 0.05, dA)) * fine * 0.8);
    let tooth = smoothstep(0.84, 0.93, ac) * step(fract(al * 24.0 + h.y * 0.3), 0.35) * (1.0 - smoothstep(0.012, 0.03, dA));
    col = mix(col, vec3f(0.62, 0.55, 0.36), tooth * 0.7);
    col = mix(col, vec3f(0.36, 0.24, 0.14), smoothstep(0.80, 0.97, al) * 0.85);
  }
  return mix(c, col, s);
}
fn leafC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f) -> vec3f {
  if (abs(l.w) < 0.005) { return c; }
  if (l.w < 0.0) { return barkC(c, l, dX, dY); }
  let spc = i32(floor(l.w * 0.5 + 0.001)); let s = clamp((l.w - 2.0 * f32(spc)) / 0.98, 0.0, 1.0);
  if (s <= 0.0) { return c; }
  if (spc >= 8) { return smallC(c, l, dX, dY, spc, s); }
  let q = l.xz + vec2f(l.y * 0.73, -l.y * 0.41);
  let a = ln2(q * 2.3); let b = ln2(q * 5.9 + 17.0);
  let k = mix(0.66, 1.20, smoothstep(0.25, 0.75, a * 0.6 + b * 0.4)) * mix(1.0, 0.60, smoothstep(0.30, 0.12, b));
  return c * mix(1.0, k, s);
}

${solid ? `
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let dX = dpdx(v.leaf.xyz); let dY = dpdy(v.leaf.xyz);
  return vec4f(leafC(v.color, v.leaf, dX, dY), 1.0);
}
` : `${folMode === 2 ? '' : folMode === 1 ? procVineWGSL : `
// High-detail procedural SpeedTree botanical branch/frond/vine card synthesizer (compiled ONLY when ?aaa=0 / no foliage pack!)
struct FolSample { rgb : vec3f, alpha : f32, nx : f32, nz : f32, ao : f32, sss : f32, twig : f32 }
fn leafOval(p : vec2f, c : vec2f, dir : vec2f, len : f32, wid : f32) -> vec3f {
  let d = p - c;
  let u = dot(d, dir) / len;
  let s = (d.x * -dir.y + d.y * dir.x) / wid;
  if (u < 0.0 || u > 1.0) { return vec3f(0.0); }
  let env = sin(u * 3.14159) * (0.82 + 0.30 * (1.0 - u));
  let inside = smoothstep(env + 0.06, env - 0.06, abs(s));
  let vein = 0.5 + 0.5 * sin((u * 8.0 - abs(s) * 2.4) * 3.14159);
  return vec3f(inside, clamp(s / max(env, 0.08), -1.0, 1.0), vein);
}
fn procFolCard(uv : vec2f, layer : i32) -> FolSample {
  let px = uv.x * 2.0 - 1.0; let py = 1.0 - uv.y;
  let p = vec2f(px, py); let ax = abs(px);
  var alpha = 0.0; var nx = 0.0; var nz = 0.0; var ao = 1.0; var sss = 0.72; var twig = 0.0; var tone = 1.0;
  if (layer == 10) {
    let s1 = px - 0.18 * sin(py * 7.5 + 0.4);
    let s2 = px + 0.24 * cos(py * 6.2 - 1.1) - 0.22;
    let s3 = px - 0.22 * cos(py * 5.8 + 1.9) + 0.26;
    let stem = max(smoothstep(0.042, 0.016, abs(s1)), max(smoothstep(0.032, 0.012, abs(s2)), smoothstep(0.030, 0.012, abs(s3))));
    let gy = py * 14.0; let iy = floor(gy); let fy = fract(gy) - 0.5;
    let side = select(-1.0, 1.0, (i32(iy) & 1) == 0);
    let l1 = smoothstep(0.32, 0.16, length(vec2f((s1 - side * 0.20) * 1.15, fy * 0.95)));
    let l2 = smoothstep(0.28, 0.14, length(vec2f((s2 + side * 0.16) * 1.20, (fract(gy + 0.45) - 0.5) * 0.95)));
    let l3 = smoothstep(0.26, 0.13, length(vec2f((s3 - side * 0.15) * 1.25, (fract(gy + 0.72) - 0.5) * 0.95)));
    let lf = max(l1, max(l2, l3)) * smoothstep(0.0, 0.08, py) * smoothstep(1.0, 0.92, py);
    alpha = max(stem * smoothstep(0.0, 0.06, py), lf);
    twig = stem * (1.0 - lf * 0.85);
    nx = side * 0.45; nz = fy * 0.8; tone = 0.78 + 0.38 * lh(vec2f(iy, side)); ao = 0.66 + 0.36 * py; sss = 0.76 * (1.0 - twig);
  } else if (layer == 2) {
    let env = smoothstep(0.0, 0.10, py) * (1.0 - 0.84 * pow(py, 1.75));
    let rib = smoothstep(0.060 * (1.0 - 0.55 * py), 0.025 * (1.0 - 0.55 * py), ax) * step(py, 0.97);
    let t = py * 36.0 + ax * 1.55; let f = fract(t);
    let rag = ln2(vec2f(floor(t) * 0.73, step(0.0, px) * 5.0 + 1.3));
    let reach = env * (0.98 - 0.22 * rag);
    let lf = smoothstep(0.22, 0.38, f) * smoothstep(0.96, 0.82, f) * smoothstep(reach + 0.04, reach - 0.04, ax);
    alpha = max(rib, lf);
    nx = (f - 0.5) * 0.9 * lf; nz = sign(px) * 0.35;
    tone = select(0.84 + 0.32 * sin(f * 3.1416), 1.18, rib > 0.5);
    ao = mix(0.72, 1.05, smoothstep(0.0, 0.55, ax)); sss = select(0.78, 0.15, rib > 0.5); twig = rib * 0.5;
  } else if (layer == 3) {
    let env = sin(pow(clamp(py, 0.0, 1.0), 0.72) * 3.14159);
    let rib = smoothstep(0.040 * (1.0 - 0.65 * py), 0.018 * (1.0 - 0.65 * py), ax) * step(py, 0.96);
    let t = py * 24.0 + ax * 1.15; let f = fract(t);
    let sub = 0.62 + 0.38 * sin(ax * 26.0);
    let pin = smoothstep(0.18, 0.34, f) * smoothstep(0.94, 0.78, f) * smoothstep(env * 0.96 + 0.04, env * 0.96 - 0.05, ax) * smoothstep(0.22, 0.55, sub + 0.35 * (1.0 - abs(f - 0.56) * 2.0));
    alpha = max(rib, pin);
    nx = (f - 0.5) * 0.8; nz = (sub - 0.5) * 0.5;
    tone = 0.88 + 0.28 * sub; ao = 0.75 + 0.28 * py; sss = 0.88; twig = rib * 0.6;
  } else if (layer == 5) {
    let env = 0.94 * pow(sin(clamp(py, 0.001, 0.999) * 3.14159), 0.58);
    let blade = smoothstep(env + 0.04, env - 0.04, ax);
    let rib = smoothstep(0.055, 0.02, ax);
    let v = py * 28.0 + ax * 1.1; let fv = fract(v);
    let tear = step(0.68, lh(vec2f(floor(v) * 1.37, step(0.0, px) * 7.0))) * step(0.20, ax) * smoothstep(0.24, 0.10, fv);
    alpha = max(rib, blade * (1.0 - tear));
    nx = sin(fv * 6.2832) * 0.35; nz = sign(px) * 0.25;
    tone = select(0.92 + 0.14 * sin(fv * 6.2832), 1.30, rib > 0.5);
    ao = 0.85 + 0.18 * ax; sss = select(0.85, 0.25, rib > 0.5);
  } else if (layer == 1 || layer == 7 || layer == 8) {
    let stem = smoothstep(0.048 * (1.0 - 0.68 * py), 0.018 * (1.0 - 0.68 * py), ax) * step(py, 0.93);
    let d1 = abs((ax - 0.03) * 0.72 - (py - 0.18) * 0.69);
    let d2 = abs((ax - 0.03) * 0.66 - (py - 0.44) * 0.75);
    let bough = max(stem, max(smoothstep(0.028, 0.010, d1) * step(0.16, py) * step(py, 0.74),
                              smoothstep(0.025, 0.009, d2) * step(0.42, py) * step(py, 0.88)));
    let env = smoothstep(0.02, 0.18, py) * smoothstep(1.0, 0.86, py) * (0.98 - 0.24 * py * py);
    let n1 = 0.5 + 0.5 * sin((py * 54.0 - ax * 22.0) * 3.14159);
    let n2 = 0.5 + 0.5 * sin((py * 35.0 - ax * 30.0 + 1.4) * 3.14159);
    let n3 = ln2(vec2f(px * 9.0, py * 11.0));
    let lobeW = env * (0.76 + 0.26 * n3 + 0.14 * max(n1, n2));
    let subFork1 = smoothstep(0.22 + 0.06 * n1, 0.12, d1) * step(0.14, py) * step(py, 0.82);
    let subFork2 = smoothstep(0.19 + 0.05 * n2, 0.10, d2) * step(0.38, py) * step(py, 0.92);
    let coreNeedle = smoothstep(lobeW + 0.06, lobeW - 0.06, ax) * smoothstep(0.24, 0.56, max(n1, n2) * 0.6 + n3 * 0.4 + 0.44 * (1.0 - ax / max(lobeW, 0.12)));
    let needles = max(coreNeedle, max(subFork1, subFork2) * smoothstep(0.18, 0.48, max(n1, n2) + 0.30));
    alpha = max(bough, needles);
    twig = bough * (1.0 - needles * 0.35);
    nx = (n1 - 0.5) * 0.95; nz = (n2 - 0.5) * 0.85;
    tone = 0.72 + 0.42 * (0.55 * max(n1, n2) + 0.45 * n3);
    ao = mix(0.56, 1.08, clamp(ax / max(env, 0.14) * 0.55 + py * 0.45, 0.0, 1.0)); sss = 0.38 * (1.0 - twig);
  } else if (layer == 4) {
    let t0 = smoothstep(0.028 * (1.0 - 0.6 * py), 0.010, ax) * step(py, 0.78);
    let tL = smoothstep(0.022, 0.008, abs((px + 0.04) * 0.78 + (py - 0.24) * 0.62)) * step(0.22, py) * step(py, 0.82) * step(px, 0.02);
    let tR = smoothstep(0.022, 0.008, abs((px - 0.04) * 0.78 - (py - 0.30) * 0.62)) * step(0.28, py) * step(py, 0.86) * step(-0.02, px);
    twig = max(t0, max(tL, tR));
    let env = smoothstep(0.06, 0.26, py) * smoothstep(1.0, 0.78, py) * smoothstep(0.99, 0.44, ax);
    let cl1 = ln2(vec2f(px * 6.5, py * 7.5)); let cl2 = ln2(vec2f(px * 19.0 + 4.1, py * 21.0 - 2.3));
    let pin = smoothstep(0.40, 0.56, cl1 * 0.55 + cl2 * 0.45 + env * 0.42 - 0.14);
    alpha = max(twig, pin * smoothstep(0.04, 0.20, env));
    nx = (cl2 - 0.5) * 1.1; nz = (cl1 - 0.5) * 0.9;
    tone = 0.76 + 0.40 * cl2; ao = 0.64 + 0.38 * cl1; sss = 0.55 * (1.0 - twig);
  } else {
    let stem = smoothstep(0.032 * (1.0 - 0.68 * py), 0.012, ax) * step(py, 0.84);
    let fL = smoothstep(0.022, 0.008, abs((px + 0.03) * 0.74 + (py - 0.26) * 0.67)) * step(0.24, py) * step(py, 0.72) * step(px, 0.0);
    let fR = smoothstep(0.022, 0.008, abs((px - 0.03) * 0.74 - (py - 0.30) * 0.67)) * step(0.28, py) * step(py, 0.76) * step(0.0, px);
    let wood = max(stem, max(fL, fR));
    var lA = 0.0; var lV = 0.5; var lS = 0.0; var lT = 1.0; var lDepth = 0.6;
    var LP = array<vec4f, 18>(
      vec4f( 0.00, 0.66,  0.03, 0.99), vec4f(-0.08, 0.58, -0.52, 0.85), vec4f( 0.08, 0.60,  0.50, 0.86),
      vec4f(-0.05, 0.42, -0.78, 0.62), vec4f( 0.05, 0.44,  0.76, 0.64), vec4f(-0.04, 0.24, -0.86, 0.50),
      vec4f( 0.04, 0.26,  0.86, 0.50), vec4f(-0.34, 0.52, -0.42, 0.90), vec4f( 0.34, 0.54,  0.42, 0.90),
      vec4f(-0.36, 0.32, -0.72, 0.69), vec4f( 0.36, 0.34,  0.72, 0.69), vec4f(-0.24, 0.16, -0.82, 0.56),
      vec4f( 0.24, 0.18,  0.82, 0.56), vec4f(-0.48, 0.42, -0.66, 0.75), vec4f( 0.48, 0.44,  0.66, 0.75),
      vec4f(-0.18, 0.64, -0.32, 0.94), vec4f( 0.18, 0.65,  0.32, 0.94), vec4f( 0.00, 0.36,  0.05, 0.99)
    );
    let scL = select(1.0, 0.82, layer == 6);
    for (var i = 0; i < 18; i++) {
      let d4 = LP[i];
      let len = select(0.36, 0.44, i < 7) * scL; let wid = select(0.18, 0.22, i < 7) * scL;
      let hit = leafOval(p, d4.xy, normalize(d4.zw), len, wid);
      if (hit.x > lA) {
        lA = hit.x; lS = hit.y; lV = hit.z;
        let fi = f32(i) / 18.0;
        lT = 0.76 + 0.36 * fract(fi * 4.3 + 0.2);
        lDepth = 0.56 + 0.46 * (1.0 - fi * 0.65);
      }
    }
    alpha = max(wood, lA);
    twig = wood * (1.0 - lA * 0.85);
    nx = lS * 0.78 + (lV - 0.5) * 0.35; nz = (lV - 0.5) * 0.55;
    tone = lT; ao = lDepth; sss = 0.72 * (1.0 - twig);
  }
  let baseTint = mix(vec3f(tone), vec3f(0.22, 0.15, 0.095), twig);
  return FolSample(baseTint, alpha, nx, nz, ao, sss, twig);
}`}

${LEAF_GAP}fn shadePlant(v : VOut) -> vec4f {
  let dX = dpdx(v.leaf.xyz); let dY = dpdy(v.leaf.xyz);
  let isCard = v.leaf.w >= 50.0;
  if (!isCard) {
    return vec4f(leafC(v.color, v.leaf, dX, dY), 1.0);
  }
  let cardUV = vec2f(v.leaf.y, 1.0 - v.leaf.x);
  let rawLayer = clamp(i32(v.leaf.z + 0.5), 0, 11);
  let distW = v.airA.w;
  ${leafy ? 'var' : 'let'} cut = mix(0.46, 0.32, smoothstep(55.0, 200.0, distW));
  let dim = textureDimensions(tFolAlb).x;
  var layer = rawLayer;
  ${folMode === 2 ? '' : `if (textureNumLayers(tFolAlb) < 12u) {
    if (rawLayer == 6 || rawLayer == 9 || rawLayer == 11) { layer = 0; }
    else if (rawLayer == 7 || rawLayer == 8) { layer = 1; }
  }`}
  var alb = v.color; var nx = 0.0; var nz = 0.0; var microAO = 1.0; var sssMask = 0.62;
  ${folMode === 2 ? `
  ${LEAF_PX}
  let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, ${foliageLod(pine)});
  let ta = textureSampleLevel(tFolAlb, sFol, cardUV, layer, lod);
  if (ta.a < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
  let tn = textureSampleLevel(tFolNrm, sFol, cardUV, layer, lod);
  let aLin = ta.rgb * ta.rgb;
  let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.018);
  let cLum = max(dot(v.color, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
  let isLeaf = smoothstep(0.012, 0.11, ta.g - max(ta.r, ta.b) * 0.80);
  ${LEAF_TONE} * clamp((cLum / aLum) * 0.72 + 0.35, 0.38, 1.55);
  let leafAlb = mix(v.color * clamp(aLum * 2.5, 0.42, 1.40), pMatch, 0.62);
  alb = mix(aLin * 0.90, leafAlb, isLeaf);
  let snowish = smoothstep(0.48, 0.80, min(v.color.r, min(v.color.g, v.color.b)));
  alb = mix(alb, v.color, snowish * 0.86);
  nx = tn.r * 2.0 - 1.0; nz = tn.g * 2.0 - 1.0;
  microAO = mix(0.44, 1.06, tn.b);
  sssMask = tn.a * isLeaf;` : folMode === 1 ? `
  if (rawLayer == 10) {
    let pf = procVineCard(cardUV);
    if (pf.alpha < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    alb = mix(v.color * pf.rgb, pf.rgb, pf.twig * 0.88);
    nx = pf.nx; nz = pf.nz; microAO = pf.ao; sssMask = pf.sss;
  } else {
    ${LEAF_PX}
    let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
    let ta = textureSampleLevel(tFolAlb, sFol, cardUV, layer, lod);
    if (ta.a < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    let tn = textureSampleLevel(tFolNrm, sFol, cardUV, layer, lod);
    let aLin = ta.rgb * ta.rgb;
    let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.018);
    let cLum = max(dot(v.color, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
    let isLeaf = smoothstep(0.012, 0.11, ta.g - max(ta.r, ta.b) * 0.80);
    ${LEAF_TONE} * clamp((cLum / aLum) * 0.72 + 0.35, 0.38, 1.55);
    let leafAlb = mix(v.color * clamp(aLum * 2.5, 0.42, 1.40), pMatch, 0.62);
    alb = mix(aLin * 0.90, leafAlb, isLeaf);
    let snowish = smoothstep(0.48, 0.80, min(v.color.r, min(v.color.g, v.color.b)));
    alb = mix(alb, v.color, snowish * 0.86);
    nx = tn.r * 2.0 - 1.0; nz = tn.g * 2.0 - 1.0;
    microAO = mix(0.44, 1.06, tn.b);
    sssMask = tn.a * isLeaf;
  }` : `
  let useTex = (dim >= 32u) && (textureNumLayers(tFolAlb) >= 12u || rawLayer != 10);
  if (useTex) {
    ${LEAF_PX}
    let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
    let ta = textureSampleLevel(tFolAlb, sFol, cardUV, layer, lod);
    if (ta.a < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    let tn = textureSampleLevel(tFolNrm, sFol, cardUV, layer, lod);
    let aLin = ta.rgb * ta.rgb;
    let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.018);
    let cLum = max(dot(v.color, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
    let isLeaf = smoothstep(0.012, 0.11, ta.g - max(ta.r, ta.b) * 0.80);
    ${LEAF_TONE} * clamp((cLum / aLum) * 0.72 + 0.35, 0.38, 1.55);
    let leafAlb = mix(v.color * clamp(aLum * 2.5, 0.42, 1.40), pMatch, 0.62);
    alb = mix(aLin * 0.90, leafAlb, isLeaf);
    let snowish = smoothstep(0.48, 0.80, min(v.color.r, min(v.color.g, v.color.b)));
    alb = mix(alb, v.color, snowish * 0.86);
    nx = tn.r * 2.0 - 1.0; nz = tn.g * 2.0 - 1.0;
    microAO = mix(0.44, 1.06, tn.b);
    sssMask = tn.a * isLeaf;
  } else {
    let pf = procFolCard(cardUV, rawLayer);
    if (pf.alpha < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    alb = mix(v.color * pf.rgb, pf.rgb, pf.twig * 0.88);
    nx = pf.nx; nz = pf.nz; microAO = pf.ao; sssMask = pf.sss;
  }`}

  let wn0 = normalize(v.wnrm.xyz);
  let refUp = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(wn0.y) > 0.92);
  let tg = normalize(cross(refUp, wn0)); let bt = cross(wn0, tg);
  let nrmFade = 1.0 - smoothstep(45.0, 150.0, distW);
  let N = normalize(wn0 + (tg * nx + bt * nz) * 0.62 * nrmFade);

  ${pine?.canopy ? `// (snow lies on top of a bough: from beneath one sees its needles)
  let under = mix(0.42, 1.0, smoothstep(-0.55, 0.10, normalize(F.cam.xyz - v.wpos).y));
  if (rawLayer == 2 || rawLayer == 4) {
    let green = mix(vec3f(.017,.036,.026),vec3f(.049,.069,.019),v.color.b);
    let exposed = smoothstep(.18,.81,tn.a);
    let tips = (green + ta.rgb * ta.rgb * .56) * (.49 + .87 * exposed);
    // (as much snow as the near boughs carry: see frosting below. Lighter, a tree turned from green to white as you walked up)
    let frost = v.color.r * (.05 + .42 * exposed * exposed) * microAO * under;
    alb = mix(mix(tips,vec3f(.76,.83,.92),frost),vec3f(.035,.03,.028),v.color.g);
    sssMask = .33;
  } else ` : ''}${pine ? `if (rawLayer == 2 || rawLayer == 5) {
    // Keep the lower needles in shade. Snow gathers on upward-facing
    // tufts, leaving the branch structure visible in the middle views.
    let cover = smoothstep(0.12,0.67,min(v.color.r,min(v.color.g,v.color.b)));
    let frosting = cover*smoothstep(0.22,0.85,N.y+0.18*(ta.a-0.72))${pine.canopy ? ' * (0.06 + 0.46 * microAO) * under' : ''};
    let needles = mix(vec3f(0.012,0.040,0.024), ta.rgb*ta.rgb*vec3f(.46,.55,.80), .64)${pine.canopy ? '*select(vec3f(1.), vec3f(2.5,1.8,.75), fract(v.leaf.z + .1) > .2)' : ''};
    let scorch = smoothstep(.01,.08,v.color.r-v.color.g);
    alb = mix(mix(needles, v.color, scorch),vec3f(.77,.82,.91),frosting*.89);
  } else ` : ''}if (rawLayer == 1 || rawLayer == 7 || rawLayer == 8) {
    let snowAmt = smoothstep(0.35, 0.78, min(v.color.r, min(v.color.g, v.color.b)));
    if (snowAmt > 0.02) {
      let ridgeSnow = smoothstep(0.14, 0.62, N.y + 0.15 * (microAO - 0.75)) * snowAmt;
      let darkNeedles = select(vec3f(0.024, 0.060, 0.034), vec3f(0.095, 0.145, 0.034), rawLayer == 8);
      alb = mix(darkNeedles * (0.75 + 0.45 * microAO), vec3f(0.84, 0.88, 0.94), ridgeSnow);
    }
  }

  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - v.wpos);
  let lit = v.wnrm.w;
  let formAO = v.airM.w;
  let nl = clamp(dot(N, sunDir) * 0.74 + 0.28, 0.04, 1.0);
  let bDot = clamp(dot(-view, sunDir), 0.0, 1.0);
  let back = bDot * bDot * bDot * 0.68 + max(dot(-N, sunDir), 0.0) * 0.14;
  let sss = vec3f(0.82, 0.98, 0.36) * (back * sssMask * lit);
  let H = normalize(sunDir + view);
  let nh = max(dot(N, H), 0.0); let nh4 = nh * nh * nh * nh;
  let spec = nh4 * nh4 * nh4 * nh4 * 0.14 * lit * (0.25 + 0.75 * sssMask) * nrmFade;
  let skyL = mix(F.pal[5].rgb * 0.18 + F.skyHorizon.rgb * 0.12, F.skyTop.rgb * 0.88 + F.skyHorizon.rgb * 0.20, 0.5 + 0.5 * N.y);
  let bounce = sunC * vec3f(0.65, 0.44, 0.24) * 0.07 * (0.6 + 0.4 * (1.0 - max(N.y, 0.0)));
  var col = (alb * (sunC * (nl * lit * hotSpot(view, sunDir) + sss) + skyL + bounce) + sunC * spec) * (formAO * microAO);
  ${clearLight?`// Diffuse skylight reaches sheltered foliage. Transmitted light
  // warms only the outer, directly illuminated surface of the leaf.
  let reach=clamp(nl*lit,0.,1.);
  let leafDay=clearDay()*sssMask;
  col*=vec3f(1.)+leafDay*mix(vec3f(-.19,-.085,.17),vec3f(.07,.032,-.078),reach);
  col+=alb*sunC*vec3f(.28,.19,.05)*(leafDay*back*lit*formAO*microAO);`:''}
  ${lantern?'col=localLit(col,alb*formAO*microAO,localSkyAt(v.wpos.xz),N.y);':''}
  col += sunLamp(v.wpos,N,alb,false)*microAO;
  let fireG = max(v.leaf.w - 100.0, 0.0);
  col += vec3f(3.2, 1.0, 0.18) * fireG;
  if (F.fx.w > 0.0) { col = timeTint(col, v.wpos.xz); }
  col = col * v.airM.rgb + v.airA.rgb;
  if (F.fx.z > 0.0) { col = fogBanks(col, view, distW); }
  return vec4f(col, 1.0);
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let r = shadePlant(v);
  if (r.a < 0.5) { discard; }
  return vec4f(r.rgb, 1.0);
}
${cover ? plantsCover(folMode, pine) : ''}`}
`;
  // (with cover the leaf cards' second pass decides nothing: the depth tested for equal keeps the pixels the first
  // pass kept, and a shader without discard is tested before it runs, on any driver; Qualcomm's guide to the
  // Snapdragon has early depth rejection off for any shader with a discard. So shadePlant does not drop the clear
  // part of the picture there, and fs lights what it is given)
  if (!cover || solid) return out;
  const cutAt = 'if (ta.a < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }', cutPf = 'if (pf.alpha < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }';
  const n = out.split(cutAt).length + out.split(cutPf).length - 2;
  if (n !== (folMode === 2 ? 1 : 2)) throw new Error('plants cover: expected the leaf cut-offs in shadePlant, found ' + n);
  const fsOld = `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let r = shadePlant(v);
  if (r.a < 0.5) { discard; }
  return vec4f(r.rgb, 1.0);
}`;
  if (out.split(fsOld).length !== 2) throw new Error('plants cover: expected one fs');
  return out.split(cutAt).join('').split(cutPf).join('').replace(fsOld, () => `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  return vec4f(shadePlant(v).rgb, 1.0);
}`);
}

// The leaf cards' first pass (?cover=0: none). A leaf card is cut out of its picture: a pixel where the picture is
// clear is thrown away (discard), and a shader that may throw a pixel away and writes depth is, on the phone's GPU,
// run to its end before the depth test is made (Adreno: early LRZ, late Z), so every leaf pixel was lit whether a
// nearer leaf hid it or not: 2.07 million lit for 254 thousand seen, on the ground in the Jungle (tools/tests/
// frag-census.js, build 1134). Now the cards are drawn twice. First with fsCover (and the vertex shader stopped at the
// place, COVER_ONLY): whether the pixel is leaf, decided by the same reads and the same numbers as shadePlant decided
// it, and the depth of the nearest leaf written, no colour. Then with fs, depth tested for equal and not written, and
// no discard (plantsShader, cover): a shader that cannot throw a pixel away is tested before it runs on any driver,
// so only the pixel seen is lit. The same picture: the place is @invariant in both, so the depths agree to the bit,
// and the pixel lit is the nearest leaf's, as before. Where a leaf is at exactly the depth of something drawn before
// it (the land, a trunk) or of another leaf, the leaf drawn last now wins the pixel; before, the first drawn.
// pCover writes depth with its colour masked off, which on Adreno ends the coarse depth's writes for the rest of the
// pass: nothing after it writes depth but the far cards, which discard and so never wrote it. Keep it after every
// opaque part that writes depth.
// How much of a leaf card one pixel spans. A card seen at a slant is squeezed one way only: taken by its longer side, as
// until build 1240, it drew from pictures several steps too coarse and its leaves ran together into one plate.
// (made small, a spray's leaves run together into one slab with a toothed edge, and a pine's needles into something like
// a maple leaf: so the gaps between them are kept by cutting deeper here and there, at the size of a few pixels)
const LEAF_PX = leafy ? `let pxUV = 0.84 * sqrt(max(length(dX.xy) * length(dY.xy), 1e-12));
    cut += leafGap(cardUV, pxUV * f32(dim), rawLayer);` : 'let pxUV = max(length(dX.xy), length(dY.xy));';
// (the banana's picture is a far purer green than any other leaf's: a stand of them glowed out of a dark forest)
const LEAF_TONE = leafy ? 'let pMatch = mix(aLin, vec3f(aLum) * vec3f(0.82, 1.10, 0.42), select(0.0, 0.42, rawLayer == 5))' : 'let pMatch = aLin';
const LEAF_GAP = leafy ? /* wgsl */`
fn gapHash(p : vec2f) -> f32 { var q = fract(p * vec2f(0.1031, 0.1130)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x); }
fn leafGap(uv : vec2f, texels : f32, layer : i32) -> f32 {
  let k = smoothstep(1.1, 3.2, texels) * (1.0 - smoothstep(12.0, 26.0, texels));
  if (k <= 0.0 || layer == 2 || layer == 3 || layer == 5 || layer == 10) { return 0.0; }
  let needles = layer == 1 || layer == 7 || layer == 8;
  let p = uv * select(vec2f(300.0, 300.0), vec2f(330.0, 120.0), needles) * exp2(-ceil(log2(texels) - 0.5));
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  let n = mix(mix(gapHash(i), gapHash(i + vec2f(1.0, 0.0)), u.x), mix(gapHash(i + vec2f(0.0, 1.0)), gapHash(i + vec2f(1.0, 1.0)), u.x), u.y);
  return k * (n - 0.42) * select(0.95, 1.25, needles);
}
` : '';
function foliageLod(pine) {
  if (pine?.canopy) return 'select(8.0, 4.0, rawLayer == 2 || rawLayer == 4)';
  return pine ? 'select(8.0, 4.0, rawLayer == 2)' : '8.0';
}
function plantsCover(folMode, pine) {
  const tex = `${LEAF_PX}
    let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, ${foliageLod(pine)});
    let ta = textureSampleLevel(tFolAlb, sFol, cardUV, layer, lod);
    if (ta.a < cut) { discard; }`;
  return `@fragment fn fsCover(v : VOut) -> @location(0) vec4f {
  let dX = dpdx(v.leaf.xyz); let dY = dpdy(v.leaf.xyz);
  if (v.leaf.w >= 50.0) {
    let cardUV = vec2f(v.leaf.y, 1.0 - v.leaf.x);
    let rawLayer = clamp(i32(v.leaf.z + 0.5), 0, 11);
    let distW = v.airA.w;
    ${leafy ? 'var' : 'let'} cut = mix(0.46, 0.32, smoothstep(55.0, 200.0, distW));
    let dim = textureDimensions(tFolAlb).x;
    var layer = rawLayer;
    ${folMode === 2 ? '' : `if (textureNumLayers(tFolAlb) < 12u) {
      if (rawLayer == 6 || rawLayer == 9 || rawLayer == 11) { layer = 0; }
      else if (rawLayer == 7 || rawLayer == 8) { layer = 1; }
    }`}
    ${folMode === 2 ? tex : folMode === 1 ? `if (rawLayer == 10) {
      let pf = procVineCard(cardUV);
      if (pf.alpha < cut) { discard; }
    } else {
    ${tex}
    }` : `let useTex = (dim >= 32u) && (textureNumLayers(tFolAlb) >= 12u || rawLayer != 10);
    if (useTex) {
    ${tex}
    } else {
      let pf = procFolCard(cardUV, rawLayer);
      if (pf.alpha < cut) { discard; }
    }`}
  }
  return vec4f(0.0);
}
`;
}
export const PLANTS = plantsShader(FAR_PX.lo, FAR_PX.hi, 'cutout', 0);

// ---- The fields at a plant's foot, read once a plant (build 1135) -----------------------------------------------
// Every corner of a plant read the same twelve texels: the ground's height under its foot (four), its soil, its
// fire and life, the shade over it, the wind, the paint, gravity, the marks, what hangs. A far broadleaf is 184
// triangles, a near one 500; in the Jungle the phone held 1.3 million triangles of plants in a frame at its lowest
// levels (build 1133's Costs report: 22 ms of its 33 for the picture do not shrink with the picture's size), each
// corner of them reading the same thing as its neighbour. Now a compute pass before the picture reads them once
// for each plant that will be drawn, into a row of 24 numbers, and the plants' pipelines take that row as the
// instance's attributes in place of the bare place (x, z, size, own). The numbers are the same numbers (the same
// reads at the same spot, carried as 32-bit floats), and every line of the vertex shader after them is unchanged.
// Which plants: Plants.prepare gives every run it will draw a stretch of rows (`runs`: first place, count, first
// row); a row finds its run by halving. Row 0 of `runs`: how many runs, how many rows.
export const FACT_FLOATS = 24;
export const PLANT_FACTS = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tPaint : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tE : texture_2d<f32>;
@group(1) @binding(9) var tM : texture_2d<f32>;
struct PlantFact { inst : vec4f, S : vec4f, xs : vec4f, gp : vec4f, hw : vec4f, e : vec4f }
@group(1) @binding(10) var<storage, read> places : array<vec4f>;
@group(1) @binding(11) var<storage, read> runs : array<vec4u>;
@group(1) @binding(12) var<storage, read_write> facts : array<PlantFact>;
${FIELD_READ}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u) {
  let s = id.x; let head = runs[0];
  if (s >= head.y) { return; }
  // (the last run that starts at or before this row)
  var lo = 0u; var hi = head.x;
  for (var i = 0; i < 16; i++) {
    if (hi - lo <= 1u) { break; }
    let mid = (lo + hi) / 2u;
    if (runs[mid + 1u].z <= s) { lo = mid; } else { hi = mid; }
  }
  let run = runs[lo + 1u];
  let inst = places[run.x + (s - run.z)];
  let base = inst.xy;
  let uv = base / F.map.x;
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let gr = textureSampleLevel(tGrav, sLin, uv, 0.0);
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  var f : PlantFact;
  f.inst = inst;
  f.S = textureSampleLevel(tS, sLin, uv, 0.0);
  f.xs = vec4f(X.x, X.y, Sh.x, Sh.w);
  f.gp = vec4f(gr.x, gr.y, gr.w, textureSampleLevel(tPaint, sLin, uv, 0.0).a);
  f.hw = vec4f(fieldBilinear(tH, base).r, textureSampleLevel(tWind, sLin, uv, 0.0).xy, textureSampleLevel(tM, sLin, uv, 0.0).z);
  f.e = vec4f(marks.z, marks.w, 0.0, 0.0);
  facts[s] = f;
}
`;
const MAX_FACT_RUNS = 4096;

// ---- Trees' shadows on the ground (all 14 tree species 0..13) ----
export const TREE_SHADOWS = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(8) var tE : texture_2d<f32>;
${FIELD_READ}
${SKY}
${PALM_VARY}
struct TOut { @builtin(position) pos : vec4f, @location(0) q : vec2f,
  @location(1) @interpolate(flat) c : vec4f,
  @location(2) @interpolate(flat) r : vec4f,
  @location(3) @interpolate(flat) t : vec4f,
  @location(4) @interpolate(flat) s : vec4f }
// 14 species: palm, pine, thorn, broadleaf, kapok, fern, banana, douglas, larch, birch, oak, ponderosa, leanpalm, junglepalm
const SP = array<vec4f, 28>(
  vec4f(${CROWN[1].toFixed(2)}, 0.22, 7.6, 11.2), vec4f(4.6, 4.2, 14.0, 0.62),
  vec4f(1.2, 0.18, 1.1, 11.4), vec4f(2.7, 0.12, 0.0, 0.88),
  vec4f(4.7, 0.17, 4.4, 6.4), vec4f(4.6, 4.3, 0.0, 0.76),
  vec4f(8.2, 0.32, 8.8, 15.2), vec4f(5.4, 4.6, 0.0, 0.88),
  vec4f(23.0, 0.52, 24.4, 30.2), vec4f(9.8, 8.8, 0.0, 0.84),
  vec4f(3.4, 0.10, 3.1, 4.5), vec4f(2.7, 2.5, 9.0, 0.60),
  vec4f(2.4, 0.12, 2.3, 4.3), vec4f(2.4, 2.1, 8.0, 0.66),
  vec4f(7.6, 0.48, 7.4, 19.6), vec4f(3.8, 0.22, 0.0, 0.88),
  vec4f(2.2, 0.15, 2.0, 13.0), vec4f(2.0, 0.12, 0.0, 0.80),
  vec4f(6.2, 0.16, 6.2, 13.4), vec4f(3.2, 2.5, 0.0, 0.72),
  vec4f(5.2, 0.36, 6.2, 13.8), vec4f(5.2, 4.4, 0.0, 0.86),
  vec4f(5.4, 0.30, 5.2, 15.2), vec4f(3.2, 1.6, 0.0, 0.84),
  vec4f(${LEAN_CROWN[1].toFixed(2)}, 0.20, 5.6, 9.2), vec4f(4.4, 4.0, 14.0, 0.60),
  vec4f(${JUNGLE_CROWN[1].toFixed(2)}, 0.20, 8.8, 12.6), vec4f(5.0, 4.5, 14.0, 0.64));
const TALL = array<f32, 14>(
  ${TREE_TALL.palm.toFixed(1)}, ${TREE_TALL.pine.toFixed(1)}, ${TREE_TALL.thorn.toFixed(1)}, ${TREE_TALL.broadleaf.toFixed(1)},
  ${TREE_TALL.kapok.toFixed(1)}, ${TREE_TALL.fern.toFixed(1)}, ${TREE_TALL.banana.toFixed(1)}, ${TREE_TALL.douglas.toFixed(1)},
  ${TREE_TALL.larch.toFixed(1)}, ${TREE_TALL.birch.toFixed(1)}, ${TREE_TALL.oak.toFixed(1)}, ${TREE_TALL.ponderosa.toFixed(1)},
  ${TREE_TALL.leanpalm.toFixed(1)}, ${TREE_TALL.junglepalm.toFixed(1)});
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) inst : vec4f) -> TOut {
  var o : TOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let sp = min(i32(vid / 4u), 13); let cr = vid % 4u;
  let base = inst.xy; let size = inst.z; let own = inst.w;
  let sd = F.sunDir.xyz;
  let sunUp = smoothstep(0.04, 0.22, sd.y);
  if (sunUp <= 0.0 || size <= 0.0) { return o; }
  let h = fieldBilinear(tH, base).r;
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  let mpp = toCam * F.misc.w * max(F.fine.w, 1.0);
  let shown = smoothstep(${FAR_ON ? FAR_PX.min.toFixed(1) : '2.5'}, ${FAR_ON ? (FAR_PX.min + 1).toFixed(1) : '5.0'}, TALL[sp] * size / max(mpp, 1e-4));
  if (shown <= 0.0) { return o; }
  let uv = base / F.map.x;
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  if (marks.w > 0.01) { return o; }
  let standing = 1.0 - smoothstep(0.05, 0.5, marks.z);
  let alive = clamp(max(X.y * 3.5, smoothstep(0.010, 0.034, X.y) * (1.0 - smoothstep(0.05, 0.45, X.x))), 0.0, 1.0);
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  let A = SP[sp * 2]; let B = SP[sp * 2 + 1];
  let isPalm = (sp == 0 || sp == 12 || sp == 13);
  let isConf = (sp == 1 || sp == 7 || sp == 8 || sp == 11);
  var hv = 1.0; var lk = 0.0;
  if (!isPalm) {
    hv = select(0.84 + 0.36 * fract(own * 13.71), 0.88 + 0.26 * fract(own * 13.71), isConf);
    lk = (fract(own * 29.31) - 0.5) * select(select(0.16, 0.30, sp == 2), 0.06, isConf);
  }
  let wv = 1.0 / sqrt(hv);
  let ys = size * hv * mix(1.0, 0.10, burnt);
  let cw = size * wv * mix(0.30, 1.0, alive) * (1.0 - burnt);
  let ang = own * 6.2832; let ax = vec2f(cos(ang), sin(ang));
  let hl = length(sd.xz); let away = select(vec2f(1.0, 0.0), -sd.xz / max(hl, 1e-4), hl > 1e-3);
  let cot = min(hl / max(sd.y, 0.05), 2.6);
  var pv = vec3f(1.0);
  var pCx = 0.0; var pCy = 1.0;
  if (isPalm) {
    pv = palmVary(own);
    if (sp == 12) { pv.y = 0.78 + 0.44 * fract(own * 29.31); pCx = ${LEAN_CROWN[0].toFixed(2)}; pCy = ${LEAN_CROWN[1].toFixed(2)}; }
    else if (sp == 13) { pCx = ${JUNGLE_CROWN[0].toFixed(2)}; pCy = ${JUNGLE_CROWN[1].toFixed(2)}; }
    else { pCx = ${CROWN[0].toFixed(2)}; pCy = ${CROWN[1].toFixed(2)}; }
  }
  let pal = select(0.0, pCx / (pCy * pCy), isPalm) * pv.y;
  let yT = A.x * ys * pv.x; let y0 = A.z * ys * pv.x; let y1 = A.w * ys * pv.x;
  let T1 = ax * (yT * hv * lk + pal * A.x * A.x * size) + away * yT * cot;
  let C0 = ax * (y0 * hv * lk + pal * A.z * A.z * size) + away * y0 * cot;
  let C1 = ax * (y1 * hv * lk + pal * A.w * A.w * size) + away * y1 * cot;
  let r0 = B.x * cw; let r1 = B.y * cw; let wt = A.y * size * wv;
  let soft = 0.18 + 0.05 * (y0 + y1) * 0.5 * (1.0 + cot);
  let side = vec2f(-away.y, away.x);
  let rm = max(r0, r1) + soft;
  let u0 = min(min(0.0, dot(T1, away)) - wt, min(dot(C0, away), dot(C1, away)) - rm) - soft;
  let u1 = max(max(0.0, dot(T1, away)) + wt, max(dot(C0, away), dot(C1, away)) + rm) + soft;
  let v0 = min(min(0.0, dot(T1, side)) - wt, min(dot(C0, side), dot(C1, side)) - rm) - soft;
  let v1 = max(max(0.0, dot(T1, side)) + wt, max(dot(C0, side), dot(C1, side)) + rm) + soft;
  let mid = base + (C0 + C1) * 0.5;
  let Sh = textureSampleLevel(tSh, sLin, mid / F.map.x, 0.0);
  let g = Sh.x - Sh.y;
  let leafy = smoothstep(0.0, 2.5, Sh.w - g) * (1.0 - smoothstep(0.7, 1.8, mpp));
  let midPos = vec3f(mid.x, g, mid.y);
  // (first without the clouds: under a closed roof (leafy 1), at night and for a tree not shown the shadow is nought
  // whatever they say, and the two reads of them, at each of the four corners, were made to be multiplied by nought.
  // Both of the clouds' factors are 1 at most: half the least shadow drawn leaves room for all rounding. Build 1132)
  if (0.64 * sunUp * shown * standing * (1.0 - smoothstep(0.08, 1.5, Sh.y)) * (1.0 - leafy) < 0.005) { return o; }
  let dark = 0.64 * sunUp * shown * standing * (1.0 - smoothstep(0.08, 1.5, Sh.y)) * cloudShadowQuick(midPos) * (1.0 - leafy) * (1.0 - cloudsBetween(midPos, distance(F.cam.xyz, midPos)).a);
  if (dark < 0.01) { return o; }
  var off = array<vec2f, 4>(vec2f(1.0, 0.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
  let k = off[cr];
  let rel = away * mix(u0, u1, k.x) + side * mix(v0, v1, k.y);
  let xz = base + rel;
  let span = max(u1 - u0, v1 - v0);
  o.pos = toClip(vec3f(xz.x, fieldBilinear(tH, xz).r + 0.06 + 0.012 * span, xz.y));
  o.pos.z *= 1.004;
  o.q = rel; o.c = vec4f(C0, C1); o.r = vec4f(r0, r1, wt, dark); o.t = vec4f(T1, soft, B.z * alive * (1.0 - burnt)); o.s = vec4f(own * 6.2832, B.w * mix(0.55, 1.0, alive), 0.0, 0.0);
  return o;
}
fn capsule(q : vec2f, a : vec2f, b : vec2f, ra : f32, rb : f32) -> f32 {
  let ba = b - a; let t = clamp(dot(q - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(q - a - ba * t) - mix(ra, rb, t);
}
@fragment fn fs(v : TOut) -> @location(0) vec4f {
  let px = max(length(fwidth(v.q)), 0.01);
  let soft = v.t.z + px;
  var dc = capsule(v.q, v.c.xy, v.c.zw, v.r.x, v.r.y);
  if (v.t.w > 0.5) {
    let m = (v.c.xy + v.c.zw) * 0.5; let L = v.c.zw - v.c.xy; let ll = length(L);
    var d = v.q - m;
    if (ll > 1e-3) { let dl = L / ll; let al = dot(d, dl); d -= dl * al * (ll * 0.5 / (v.r.x + ll * 0.5)); }
    let th = atan2(d.y, d.x) - v.s.x;
    let lobe = pow(abs(cos(th * v.t.w * 0.5)), 1.6);
    let k = mix(0.38 + 0.62 * lobe, 0.8, smoothstep(0.15, 0.6, px / max(v.r.x, 0.1) * 4.0));
    dc = length(d) - v.r.x * k;
  }
  let kc = (1.0 - smoothstep(-soft, soft, dc)) * v.s.y;
  let dt = capsule(v.q, vec2f(0.0), v.t.xy, v.r.z, v.r.z * 0.6);
  let kt = (1.0 - smoothstep(-px * 0.5, px * 0.5 + 0.04, dt)) * clamp(v.r.z * 2.5 / px, 0.0, 1.0) * 0.85;
  let a = v.r.w * max(kc, kt);
  return vec4f(0.0, 0.0, 0.0, a);
}
`;

// ---- Trees from afar: Colab GPU-Baked 8x8 Hemispherical Octahedral 3D Impostors + 14-Species Procedural Fallback ----
const CARD_SEGS = 4;
const PALM_CARD = (() => {
  const fronds = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const fi of PALM_FAR) {
    const fr = PALM_FRONDS[fi], pts = [];
    frondPath(fr, CARD_SEGS).forEach(([x, y, z], s) => {
      const p = [x - CROWN[0], y - CROWN[1], z - CROWN[2]];
      pts.push([...p, frondHalf(fr, s / CARD_SEGS) * FAR_FROND_W * (fr.dead ? -1 : 1)]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    });
    const c = [0, 1, 2].map(k => (Math.min(...pts.map(p => p[k])) + Math.max(...pts.map(p => p[k]))) / 2);
    const r = Math.max(...pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + Math.abs(p[3])));
    fronds.push({ side: [-Math.sin(fr.az), Math.cos(fr.az)], pts, ball: [...c, r] });
  }
  const mid = lo.map((l, k) => (l + hi[k]) / 2);
  const rb = Math.max(...fronds.flatMap(f => f.pts.map(p => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]) + Math.abs(p[3]))));
  return { fronds, mid, rb };
})();
const THORN_CARD = (() => {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const pads = THORN_PADS.map(([x, y, z, rx, ry]) => [x, y + 0.225 * ry, z, rx, 0.775 * ry]);
  for (const [x, y, z, rx, ry] of pads) { const r = [rx, ry, rx], c = [x, y, z]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k] - r[k]); hi[k] = Math.max(hi[k], c[k] + r[k]); } }
  const mid = lo.map((l, k) => (l + hi[k]) / 2);
  const rb = Math.max(...pads.map(([x, y, z, rx, ry]) => Math.hypot(x - mid[0], y - mid[1], z - mid[2]) + Math.max(rx, ry)));
  return { pads, mid, rb };
})();
const f3 = v => v.map(x => x.toFixed(3)).join(', ');
const SP_NAMES_14 = ['palm', 'pine', 'thorn', 'broadleaf', 'kapok', 'fern', 'banana', 'douglas', 'larch', 'birch', 'oak', 'ponderosa', 'leanpalm', 'junglepalm'];
const CARD_WGSL = /* wgsl */`
struct FCtx { q : vec2f, oq : vec2f, rl : vec3f, ul : vec3f, dl : vec3f, sc : f32, px : f32, dv : f32, wv : vec2f }
struct FHit { z : f32, dir : vec3f, side : vec3f, u : f32, dead : f32, p : vec3f }
fn ribSeg(h : ptr<function, FHit>, k : FCtx, a : vec4f, b : vec4f, wa : f32, wb : f32, ua : f32, ub : f32, side : vec3f, app : f32) {
  let ea = max(wa * wa - 0.09, 0.0); let eb = max(wb * wb - 0.09, 0.0);
  let a3 = vec3f(a.x + k.wv.x * ea, a.y - k.dv * wa * wa, a.z + k.wv.y * ea); let b3 = vec3f(b.x + k.wv.x * eb, b.y - k.dv * wb * wb, b.z + k.wv.y * eb);
  let a2 = k.oq + vec2f(dot(a3, k.rl), dot(a3, k.ul)); let b2 = k.oq + vec2f(dot(b3, k.rl), dot(b3, k.ul));
  let ba = b2 - a2; let t = clamp(dot(k.q - a2, ba) / max(dot(ba, ba), 1e-10), 0.0, 1.0);
  let d = length(k.q - a2 - ba * t);
  let hw = max(mix(abs(a.w), abs(b.w), t) * k.sc * app, 0.5 * k.px);
  if (d >= hw) { return; }
  let p = mix(a3, b3, t); let z = dot(p, k.dl);
  if (z <= (*h).z) { return; }
  (*h).z = z; (*h).dir = b3 - a3; (*h).side = side; (*h).u = mix(ua, ub, t); (*h).dead = select(0.0, 1.0, a.w < 0.0); (*h).p = p;
}
fn frond(h : ptr<function, FHit>, k : FCtx, s2 : vec2f, ball : vec4f, p0 : vec4f, p1 : vec4f, p2 : vec4f, p3 : vec4f, p4 : vec4f) {
  let c2 = k.oq + vec2f(dot(ball.xyz, k.rl), dot(ball.xyz, k.ul));
  if (distance(k.q, c2) > (ball.w + abs(k.dv) + length(k.wv)) * k.sc + k.px) { return; }
  let side = vec3f(s2.x, 0.0, s2.y); let sd = dot(side, k.dl);
  let app = max(sqrt(max(1.0 - sd * sd, 0.0)), 0.35);
  let wk = select(1.0, 0.45, p0.w < 0.0);
  ribSeg(h, k, p0, p1, 0.3 * wk, 0.475 * wk, 0.0, 0.25, side, app);
  ribSeg(h, k, p1, p2, 0.475 * wk, 0.65 * wk, 0.25, 0.5, side, app);
  ribSeg(h, k, p2, p3, 0.65 * wk, 0.825 * wk, 0.5, 0.75, side, app);
  ribSeg(h, k, p3, p4, 0.825 * wk, 1.0 * wk, 0.75, 1.0, side, app);
}
fn palmCrown(h : ptr<function, FHit>, k : FCtx) {
${PALM_CARD.fronds.map(f => `  frond(h, k, vec2f(${f.side.map(x => x.toFixed(4)).join(', ')}), vec4f(${f3(f.ball)}), ${f.pts.map(p => `vec4f(${f3(p)})`).join(', ')});`).join('\n')}
}
struct PHit { t : f32, n : vec3f }
fn pad(h : ptr<function, PHit>, P : vec3f, d : vec3f, sH : f32, sV : f32, lk : f32, c : vec4f, ry : f32) {
  let cen = vec3f(c.x * sH + c.y * sV * lk, c.y * sV, c.z * sH);
  let rad = vec3f(c.w * sH, ry * sV, c.w * sH);
  let a = (P - cen) / rad; let b = d / rad;
  let bb = dot(b, b); let ab = dot(a, b); let disc = ab * ab - bb * (dot(a, a) - 1.0);
  if (disc < 0.0) { return; }
  let t = (-ab + sqrt(disc)) / bb;
  if (t <= (*h).t) { return; }
  (*h).t = t; (*h).n = normalize((a + b * t) / rad);
}
fn thornCrown(h : ptr<function, PHit>, P : vec3f, d : vec3f, sH : f32, sV : f32, lk : f32) {
${THORN_CARD.pads.map(([x, y, z, rx, ry]) => `  pad(h, P, d, sH, sV, lk, vec4f(${f3([x, y, z, rx])}), ${ry.toFixed(3)});`).join('\n')}
}
`;

// Exact bounding spheres used when baking site/assets/aaa/tree_impostors_v1.bin (keeps impostor feet planted 1:1!)
const IMP_BAKED_SPHERES = {
  palm: [0.833, 6.330, -0.176, 6.916],
  pine: [0.113, 5.753, -0.307, 6.591],
  thorn: [0.166, 3.240, 0.032, 5.891],
  broadleaf: [-0.324, 7.917, -0.201, 8.810],
  kapok: [0.937, 16.071, -0.526, 19.417],
  douglas: [-0.198, 9.878, -0.106, 10.363],
  larch: [0.154, 6.524, 0.001, 6.844],
  birch: [0.135, 7.024, -0.447, 7.598],
  oak: [0.253, 6.650, -0.193, 8.964],
  ponderosa: [0.291, 7.200, -0.141, 7.541],
  leanpalm: [3.393, 5.060, -0.167, 6.587],
  junglepalm: [0.515, 7.042, -0.190, 7.673],
};

// flat: corner 3 of the strip stops once its place is known (below, "the fourth corner")
function treeFarShader(farLo = FAR_PX.lo, farHi = FAR_PX.hi, useImp = false, flat = FARFLAT_ON, canopy = false, understorey = false, fit = false) {
  const veil=canopyMist && useImp;
  const viewCell=`let dL = normalize(vec3f(ax.x * D.x + ax.y * D.z, max(D.y, 0.001), -ax.y * D.x + ax.x * D.z));
    let oct = clamp(hemiOctEncode(dL), vec2f(0.0), vec2f(0.999));
    let cell = floor(oct * 8.0);`;
  const layer=IMP_LAYER_OF_SP.slice();
  if(understorey){layer[5]=1;layer[6]=5;layer[1]=layer[7]=-1;}
  const minPx = canopy || (boughs && useImp) ? CANOPY_PX.min : FAR_PX.min;
// The fourth corner. The card is a strip of four corners, two triangles, and a value marked flat is taken from a
// triangle's first corner. Which corner is first in the second triangle is read two ways: Vulkan's (the phone's)
// provoking vertex is corner 1 (the triangle is (1, 3, 2)); the WebGPU spec's text writes it (2, 1, 3). Corner 3 is
// first in neither, and in no triangle: what it works out besides its place is thrown away (the tree's colours, its
// light, the air between it and the eye: the sky's picture and the clouds read again, its view cell). With flat it
// stops there (corners 2 too would save twice as much, on the phone, but trees could come out wrong on a browser
// that takes the spec's reading), and the soil (tS) and shade (tSh) are read only where they are used. The same
// picture to the bit: the place is worked out as before, and the values kept come from the same corners.
const stop = flat ? 'if (cr == 3u) { return o; }' : '';
const lateS = flat ? '' : 'let S = textureSampleLevel(tS, sLin, uv, 0.0);';
const earlySh = flat ? '' : 'let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);';
const readS = flat ? 'let S = textureSampleLevel(tS, sLin, uv, 0.0);' : '';
const readSh = flat ? 'let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);' : '';
return /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tE : texture_2d<f32>;
@group(1) @binding(7) var tImpAlb : texture_2d_array<f32>; // Colab 12-Species 8x8 Hemispherical Octahedral Impostor RGB+Alpha
@group(1) @binding(8) var tImpNrm : texture_2d_array<f32>; // Colab Impostor Local-Space Normal XYZ + Baked Multi-Bounce Canopy AO
@group(1) @binding(9) var sImp : sampler;
${fit?'@group(1) @binding(10) var<storage,read> viewBounds:array<u32>;':''}
${FIELD_READ}
${SKY}
${TREE_COLOUR}
${CARD_WGSL}
struct FOut { @builtin(position) pos : vec4f, @location(0) q : vec2f,
  @location(1) @interpolate(flat) cA : vec4f,
  @location(2) @interpolate(flat) sL : vec4f,
  @location(3) @interpolate(flat) fA : vec4f,
  @location(4) @interpolate(flat) fB : vec4f,
  @location(5) @interpolate(flat) eD : vec4f,
  @location(6) @interpolate(flat) tr : vec4f,
  @location(7) @interpolate(flat) tw : vec4f,
  @location(8) @interpolate(flat) tc : vec4f,
  @location(9) @interpolate(flat) lR : vec4f,
  @location(10) @interpolate(flat) lU : vec4f,
  @location(11) @interpolate(flat) lD : vec4f,
  @location(12) @interpolate(flat) lS : vec4f,
  @location(13) @interpolate(flat) cB : vec4f
  ${veil?', @location(14) veil : vec4f':''} }
// 14 species procedural far shapes (palm, pine, thorn, broadleaf, kapok, fern, banana, douglas, larch, birch, oak, ponderosa, leanpalm, junglepalm)
const FT = array<vec4f, 28>(
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(${CROWN[1].toFixed(2)}, 0.22, 0.0, 0.0),
  vec4f(0.0, 1.1, 2.85, 11.5), vec4f(1.4, 0.18, 0.0, 0.0),
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(4.7, 0.17, 0.0, 0.0),
  vec4f(0.3, 12.0, 6.0, 3.2), vec4f(8.2, 0.32, 0.0, 0.0),
  vec4f(0.3, 27.8, 10.6, 2.8), vec4f(23.0, 0.52, 0.0, 0.0),
  vec4f(0.15, 3.0, 2.8, 1.4), vec4f(3.4, 0.10, 0.0, 0.0),
  vec4f(0.03, 2.6, 2.4, 1.6), vec4f(2.4, 0.12, 0.0, 0.0),
  vec4f(0.0, 7.2, 3.9, 19.6), vec4f(7.6, 0.48, 0.0, 0.0),
  vec4f(0.0, 2.0, 2.1, 13.0), vec4f(2.2, 0.15, 0.0, 0.0),
  vec4f(0.12, 9.6, 3.6, 4.0), vec4f(6.2, 0.16, 0.0, 0.0),
  vec4f(0.20, 9.8, 5.8, 3.6), vec4f(5.2, 0.36, 0.0, 0.0),
  vec4f(0.05, 5.2, 3.3, 15.2), vec4f(5.4, 0.30, 0.0, 0.0),
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(${LEAN_CROWN[1].toFixed(2)}, 0.20, 0.0, 0.0),
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(${JUNGLE_CROWN[1].toFixed(2)}, 0.20, 0.0, 0.0));
const TALL = array<f32, 14>(
  ${TREE_TALL.palm.toFixed(1)}, ${TREE_TALL.pine.toFixed(1)}, ${TREE_TALL.thorn.toFixed(1)}, ${TREE_TALL.broadleaf.toFixed(1)},
  ${TREE_TALL.kapok.toFixed(1)}, ${TREE_TALL.fern.toFixed(1)}, ${TREE_TALL.banana.toFixed(1)}, ${TREE_TALL.douglas.toFixed(1)},
  ${TREE_TALL.larch.toFixed(1)}, ${TREE_TALL.birch.toFixed(1)}, ${TREE_TALL.oak.toFixed(1)}, ${TREE_TALL.ponderosa.toFixed(1)},
  ${TREE_TALL.leanpalm.toFixed(1)}, ${TREE_TALL.junglepalm.toFixed(1)});
const TRUNK = array<i32, 14>(0, 4, 6, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30);
const IMP_LAYER = array<i32, 14>(${layer.join(', ')});
const IMP_SPHERE = array<vec4f, 14>(
${SP_NAMES_14.map(n => `  vec4f(${(IMP_BAKED_SPHERES[n] || TREE_SPHERES[n]).map(v => v.toFixed(3)).join(', ')})`).join(',\n')}
);
const USE_IMP = ${useImp};
const PALM_MID = vec3f(${f3(PALM_CARD.mid)});
const THORN_MID = vec3f(${f3(THORN_CARD.mid)});
fn hemiOctEncode(v : vec3f) -> vec2f {
  let s = v / (abs(v.x) + abs(v.y) + abs(v.z) + 1e-6);
  return vec2f(s.x + s.z, s.x - s.z) * 0.5 + 0.5;
}
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) inst : vec4f) -> FOut {
  var o : FOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let sp = min(i32(vid / 4u), 13); let cr = vid % 4u;
  let base = inst.xy; let size = inst.z; let own = inst.w;
  if (size <= 0.0) { return o; }
  let h = fieldBilinear(tH, base).r;
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  let pxSize = TALL[sp] * size / max(toCam * F.misc.w * max(F.fine.w, 1.0), 1e-4);
  if (pxSize >= mix(${farLo.toFixed(1)}, ${farHi.toFixed(1)}, fract(own * 17.17)) || pxSize < ${minPx.toFixed(1)}) { return o; }
  let fade = mix(0.55, 1.0, smoothstep(${minPx.toFixed(1)}, ${(minPx + 1).toFixed(1)}, pxSize));
  let uv = base / F.map.x;
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  if (marks.w > 0.01 || marks.z > 0.3) { return o; }
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  ${lateS}
  let alive = clamp(max(X.y * 3.5, smoothstep(0.010, 0.034, X.y) * (1.0 - smoothstep(0.05, 0.45, X.x))), 0.0, 1.0);
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  let isPalm = (sp == 0 || sp == 12 || sp == 13);
  let isConf = (sp == 1 || sp == 7 || sp == 8 || sp == 11);
  let ang = own * 6.2832; let ax = vec2f(cos(ang), sin(ang));
  let foot = vec3f(base.x, h, base.y);
  let wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy; let wsp = length(wnd); let wdir = wnd / max(wsp, 0.01);
  let gq = (base + F.world.xy - F.drift.xy - wdir * 4.8) / 38.0;
  let gn = gustNoise(gq) * 0.7 + gustNoise(gq * 2.3 + vec2f(5.1, 1.7)) * 0.3;
  let gust = mix(1.0, 0.45 + 1.25 * smoothstep(0.25, 0.85, gn), clamp(F.wind.w * 1.6 + 0.35, 0.0, 1.0));
  let tm = F.cam.w;
  let flutter = sin(tm * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(tm * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, wsp));
  let wl = size * fade * (1.0 - exp(-wsp * gust * 0.05)) * (1.0 + 0.30 * flutter * gust);
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  ${earlySh}

  // ---- PATH A: Colab GPU-Baked 8x8 Hemispherical Octahedral 3D Tree Impostor (2 triangles/tree, RDR2 silhouette!) ----
  let impL = IMP_LAYER[sp];
  if (USE_IMP && impL >= 0 && burnt < 0.5) {
    let sph = IMP_SPHERE[sp];
    var hv = 1.0;
    if (!isPalm) { hv = select(0.84 + 0.36 * fract(own * 13.71), 0.88 + 0.26 * fract(own * 13.71), isConf); }
    else { hv = palmVary(own).x; }
    let sc = size * fade * (0.5 + 0.5 * hv);
    let cenL = sph.xyz * sc;
    let C = foot + vec3f(ax.x * cenL.x - ax.y * cenL.z + wdir.x * wl * 0.7, cenL.y, ax.y * cenL.x + ax.x * cenL.z + wdir.y * wl * 0.7);
    let D = normalize(F.cam.xyz - C);
    let R = normalize(vec3f(D.z + 1e-4, 0.0, -D.x));
    let U = cross(D, R);
    let rad = sph.w * sc;
    var off = array<vec2f, 4>(vec2f(1.0, 0.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
    ${fit?`${viewCell}
    let pack=viewBounds[u32(impL)*64u+u32(cell.y)*8u+u32(cell.x)];
    let box=vec4f(vec4u(pack,pack>>8u,pack>>16u,pack>>24u)&vec4u(255u))*(1./128.);
    // Clip only transparent margins. Position and UV use the same
    // corners so the visible leaves stay at their exact world size.
    let k=mix(box.xy,box.zw,off[cr]);`:'let k = off[cr];'}
    let q = (k * 2.0 - 1.0) * rad;
    o.pos = toClipWhole(C + R * q.x + U * q.y, foot);
    o.q = k; // 0..1 quad UV inside impostor cell!
    ${veil?`// Each corner sees its own part of the cloud sheet. Only the
    // sheet varies across this quad. Keep local light and haze flat.
    let above=F.cam.y>C.y+45. && F.fx.z<=0. && F.portals[0].w<=0.;
    if(above){
      let corner=C+R*q.x+U*q.y;
      o.veil=cloudLayer(corner,distance(F.cam.xyz,corner),true);
    }`:''}
    ${stop}
    ${readS} ${readSh}
    // Camera direction in tree's rotated local frame -> 8x8 hemispherical octahedral cell (gx, gy)
    ${fit?'':viewCell}
    let dist = distance(F.cam.xyz, C);
    let litC = 1.0 - smoothstep(0.0, 1.4, Sh.x - C.y);
    let hot = hotSpot(D, sunDir);
    let through = pow(max(dot(-D, sunDir), 0.0), 3.0) * 0.55;
    ${veil?`var layer=vec4f(0.);
    if(!above){layer=cloudsBetween(C,dist);}else{o.cB=vec4f(dist,-D.y,pxSize,0.);}
    let hzP=airPairWithLayer(C,D,dist,layer);`:'let hzP = airBetweenPair(C, D, dist);'}
    let hz0 = hzP.zero; let hz1 = hzP.one - hz0;
    let hu = fract(own * 7.31) - 0.5;
    let tint = vec3f(1.0 + 0.18 * hu, 1.0 + 0.04 * hu, 1.0 - 0.20 * hu) * (0.86 + 0.28 * own);
    let coldSnow = select(0.0, (1.0 - smoothstep(-3.0, 1.2, S.y)) * alive, isConf);
    o.cA = vec4f(tint, -(f32(impL) + 1.0)); // negative cA.w flags impostor mode & encodes layer 0..11!
    o.sL = vec4f(sunC * litC * hot, through);
    o.fA = vec4f(hz0, cell.x); o.fB = vec4f(hz1, cell.y);
    o.eD = vec4f(ax.x, ax.y, alive, coldSnow);
    o.tr = vec4f(S.x, smoothstep(45.0, 120.0, S.y), clamp(X.x * 1.3, 0.0, 1.0), ${leafy ? 'select(0.0, f32(sp) - 4.0, sp == 5 || sp == 6)' : '0.'});
    // The trunk geometry uses tw only in the procedural path. Carry all
    // three light channels here so a cool cast stays cool on distant leaves.
    o.tw = vec4f(lampFill(C), 0.);
    ${lantern?'o.cB.w=localSkyAt(C.xz);':''}
    return o;
  }

  // ---- PATH B: 14-Species Procedural Distant Silhouette Fallback (when impostor pack not loaded yet) ----
  ${readS}
  let A = FT[sp * 2]; let B = FT[sp * 2 + 1];
  var hv = 1.0; var lk = 0.0; var pv = vec3f(1.0, 1.0, 0.0);
  if (!isPalm) {
    hv = select(0.84 + 0.36 * fract(own * 13.71), 0.88 + 0.26 * fract(own * 13.71), isConf);
    lk = (fract(own * 29.31) - 0.5) * select(select(0.16, 0.30, sp == 2), 0.06, isConf);
  } else {
    pv = palmVary(own);
    if (sp == 12) { pv.y = 0.78 + 0.44 * fract(own * 29.31); }
  }
  let wv = 1.0 / sqrt(hv);
  let mb = mix(1.0, 0.10, burnt);
  let ys = size * hv * mb * fade;
  let cw = size * wv * mix(0.30, 1.0, alive) * (1.0 - burnt) * fade;
  var C = vec3f(0.0); var T = vec3f(0.0); var Cl = vec3f(0.0); var sc = 0.0;
  let tH0 = B.x * ys * pv.x;
  let pCx = select(select(${CROWN[0].toFixed(2)}, ${JUNGLE_CROWN[0].toFixed(2)}, sp == 13), ${LEAN_CROWN[0].toFixed(2)}, sp == 12);
  if (isPalm) {
    sc = mix(0.30, 1.0, alive) * (1.0 - burnt) * size * fade;
    let Ol = vec3f(pCx * pv.y * (1.0 - burnt) * size * fade, tH0, 0.0);
    Cl = Ol + PALM_MID * sc;
    T = foot + vec3f(ax.x * Ol.x, Ol.y, ax.y * Ol.x);
  } else if (sp == 2) {
    Cl = vec3f(THORN_MID.x * cw + THORN_MID.y * ys * lk, THORN_MID.y * ys, THORN_MID.z * cw);
    T = foot + vec3f(ax.x * tH0 * lk, tH0, ax.y * tH0 * lk);
  } else {
    let cy = A.y * ys;
    Cl = vec3f(A.x * size * wv * fade + cy * lk, cy, 0.0);
    let lean = cy * lk / max(A.y * ys, 1e-3) * tH0;
    T = foot + vec3f(ax.x * lean, tH0, ax.y * lean);
  }
  C = foot + vec3f(ax.x * Cl.x - ax.y * Cl.z, Cl.y, ax.y * Cl.x + ax.x * Cl.z);
  let wC = wl * select(select(1.3, 0.85, sp == 2), 1.0, isPalm);
  let wT = wl * select(select(1.0, 0.45, sp == 2), 1.0, isPalm);
  let wvL = vec2f(ax.x * wdir.x + ax.y * wdir.y, -ax.y * wdir.x + ax.x * wdir.y) * 2.4 * wl / max(sc, 1e-3);
  C += vec3f(wdir.x * wC, -0.05 * wC * wC, wdir.y * wC); T += vec3f(wdir.x * wT, -0.05 * wT * wT, wdir.y * wT);
  let D = normalize(F.cam.xyz - C);
  let R = normalize(vec3f(D.z + 1e-4, 0.0, -D.x));
  let U = cross(D, R);
  var Rw = A.z * cw; var ry = A.w * ys; var hu = 0.0; var hd = 0.0; var pc = 0.0;
  if (isPalm || sp == 2) {
    let kc = max(mix(0.30, 1.0, alive) * (1.0 - burnt), 0.05);
    pv.z = select(pv.z, pv.z + ((1.0 - alive) * 1.2 * (1.0 - burnt) + 0.9 * smoothstep(40.0, 110.0, S.y) * alive) / kc, isPalm);
    Rw = select(${THORN_CARD.rb.toFixed(3)} * max(cw, ys) + wC, (${PALM_CARD.rb.toFixed(3)} + abs(pv.z) + 0.91 * length(wvL)) * sc, isPalm); hu = Rw; hd = Rw;
  } else if (isConf) {
    ry = (A.w - A.y) * ys;
    let hor = sqrt(max(1.0 - U.y * U.y, 0.0));
    hu = max(ry * U.y, Rw * hor); hd = Rw * hor; pc = 0.42 * ry * U.y;
  } else {
    let e = sqrt(Rw * Rw * (1.0 - U.y * U.y) + ry * ry * U.y * U.y);
    hu = e; hd = e;
  }
  let f2 = vec2f(dot(foot - C, R), dot(foot - C, U)); let t2 = vec2f(dot(T - C, R), dot(T - C, U));
  let wt = B.y * size * wv * fade;
  let mpx = toCam * F.misc.w;
  let u0 = min(-Rw, min(f2.x, t2.x) - wt) - mpx; let u1 = max(Rw, max(f2.x, t2.x) + wt) + mpx;
  let v0 = min(-hd, min(f2.y, t2.y) - wt) - mpx; let v1 = max(hu, max(f2.y, t2.y) + wt) + mpx;
  var off = array<vec2f, 4>(vec2f(1.0, 0.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
  let k = off[cr];
  let q = vec2f(mix(u0, u1, k.x), mix(v0, v1, k.y));
  o.pos = toClipWhole(C + R * q.x + U * q.y, foot);
  o.q = q;
  ${stop}
  ${readSh}
  let cp = TRUNK[sp] + 1;
  let cc = 0.5 * (treeAlbedo(cp, 1, 0.25, 0.35, 0.6, own, alive, S, X) + treeAlbedo(cp, 1, 0.8, 0.85, 0.9, own, alive, S, X));
  let ct = treeAlbedo(TRUNK[sp], 0, 0.5, 0.0, 0.0, own, alive, S, X);
  let litC = 1.0 - smoothstep(0.0, 1.4, Sh.x - (C.y + select(0.0, 0.4 * ry, isConf)));
  let litT = 1.0 - smoothstep(0.0, 1.4, Sh.x - (h + 0.5 * tH0));
  let through = pow(max(dot(-D, sunDir), 0.0), 3.0) * 0.7;
  let dist = distance(F.cam.xyz, C);
  let hzP = airBetweenPair(C, D, dist); let hz0 = hzP.zero; let hz1 = hzP.one - hz0;
  let skyT = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * 0.55;
  let hot = hotSpot(D, sunDir);
  let sh2 = sunDir.xz; let dh2 = normalize(D.xz + vec2f(1e-5, 0.0));
  let lamT = length(sh2) * (0.08 + 0.62 * smoothstep(-1.0, 1.0, dot(dh2, sh2 / max(length(sh2), 1e-4))));
  let trunkC = ct * (sunC * lamT * litT * hot + skyT + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  o.cA = vec4f(cc, f32(sp)); o.sL = vec4f(sunC * litC * hot, through);
  o.fA = vec4f(hz0, select(Rw, 0.0, Rw < 0.02 * size)); o.fB = vec4f(hz1, ry);
  o.eD = vec4f(D, R.x); o.tr = vec4f(f2, t2); o.tw = vec4f(wt, R.z, pc, 0.0);
  o.tc = vec4f(hz0 + hz1 * trunkC, 0.0);
  let Rl = vec3f(ax.x * R.x + ax.y * R.z, R.y, -ax.y * R.x + ax.x * R.z);
  let Ul = vec3f(ax.x * U.x + ax.y * U.z, U.y, -ax.y * U.x + ax.x * U.z);
  let Dl = vec3f(ax.x * D.x + ax.y * D.z, D.y, -ax.y * D.x + ax.x * D.z);
  let Sl = vec3f(ax.x * sunDir.x + ax.y * sunDir.z, sunDir.y, -ax.y * sunDir.x + ax.x * sunDir.z);
  if (isPalm) {
    o.lR = vec4f(Rl * sc, t2.x); o.lU = vec4f(Ul * sc, t2.y); o.lD = vec4f(Dl, sc); o.lS = vec4f(Sl, pv.z);
    o.cB = vec4f(treeAlbedo(cp, 1, 0.03, 0.3, 0.3, own, alive, S, X), wvL.x); o.tw.w = wvL.y;
  } else {
    o.lR = vec4f(Rl, 0.0); o.lU = vec4f(Ul, 0.0); o.lD = vec4f(Dl, cw); o.lS = vec4f(Sl, ys); o.cB = vec4f(Cl, lk);
  }
  return o;
}
fn formOf(sp : i32, p : vec3f) -> vec4f {
  var c = vec3f(0.0, ${(PALM_FORM.cy - CROWN[1]).toFixed(2)}, 0.0); var Rr = ${PALM_FORM.R.toFixed(2)}; var rr = ${PALM_FORM.ry.toFixed(2)};
  if (sp == 2) { c = vec3f(0.0, ${THORN_FORM.cy.toFixed(2)}, 0.0); Rr = ${THORN_FORM.R.toFixed(2)}; rr = ${THORN_FORM.ry.toFixed(2)}; }
  let d = p - c;
  let e = length(vec3f(d.x / Rr, d.y / rr, d.z / Rr));
  let nf = vec3f(d.x / (Rr * Rr), d.y / (rr * rr), d.z / (Rr * Rr));
  return vec4f(nf / max(length(nf), 1e-6), mix(0.55, 1.0, smoothstep(0.3, 1.0, e)) * mix(0.72, 1.0, smoothstep(-1.0, 0.5, d.y / rr)));
}
@fragment fn fs(v : FOut) -> @location(0) vec4f {
  let dX = dpdx(v.q); let dY = dpdy(v.q);
  // ---- PATH A: Colab 8x8 Hemispherical Octahedral 3D Impostor Fragment ----
  if (v.cA.w < -0.5) {
    let impL = clamp(i32(-v.cA.w - 0.5), 0, 11);
    let dim = f32(textureDimensions(tImpAlb).x);
    let cell = vec2f(v.fA.w, v.fB.w);
    let uv = (cell + clamp(vec2f(v.q.x, 1.0 - v.q.y), vec2f(0.015), vec2f(0.985))) / 8.0;
    let pxUV = max(length(dX), length(dY)) / 8.0;
    let lod = clamp(log2(max(pxUV * dim, 1.0)), 0.0, 3.0);
    let ta = textureSampleLevel(tImpAlb, sImp, uv, impL, lod);
    if (ta.a < ${canopy || boughs ? '0.36' : '0.42'}) { discard; }
    let tn = textureSampleLevel(tImpNrm, sImp, uv, impL, lod);
    let nLoc = normalize(tn.rgb * 2.0 - 1.0);
    let ax = v.eD.xy;
    let N = normalize(vec3f(ax.x * nLoc.x - ax.y * nLoc.z, nLoc.y, ax.y * nLoc.x + ax.x * nLoc.z));
    let ao = mix(0.45, 1.06, tn.a);
    var alb = (ta.rgb * ta.rgb) * v.cA.rgb;
    ${leafy ? `// (the tree fern's and the banana's pictures were baked with tan trunks and, the banana's, an emerald leaf three times
    // as bright as the plant's: they take the colours the plants have close by, and keep their own light and dark)
    if (v.tr.w > 0.5) {
      let fern = v.tr.w < 1.5; let wood = smoothstep(-0.03, 0.05, ta.r - ta.g);
      let own = dot(ta.rgb * ta.rgb, vec3f(0.2126, 0.7152, 0.0722)) / select(0.31, 0.13, fern);
      let leaf = select(vec3f(0.074, 0.138, 0.036), vec3f(0.050, 0.118, 0.032), fern) * clamp(own, 0.40, 1.45);
      let stem = select(vec3f(0.135, 0.180, 0.066), vec3f(0.095, 0.068, 0.048), fern);
      alb = mix(leaf, stem, wood) * v.cA.rgb * 0.88;
    }` : ''}
    alb = mix(alb, vec3f(0.26, 0.19, 0.09), (1.0 - v.eD.z) * 0.85);
    alb = mix(alb, vec3f(0.40, 0.29, 0.12), v.tr.y * 0.80);
    if (v.eD.w > 0.02) {
      ${canopy ? `// At distance normals average toward straight up. Use the
      // baked exposure to keep snow on tips and shade inside the crown.
      let tips = smoothstep(0.59, 0.94, tn.a);
      let snow = smoothstep(0.20, 0.95, N.y) * (0.06 + 0.47 * tips) * v.eD.w;
      alb = mix(alb, vec3f(0.76, 0.83, 0.92), snow);` : `let topSnow = smoothstep(0.18, 0.62, N.y) * v.eD.w;
      alb = mix(alb, vec3f(0.84, 0.88, 0.94), topSnow * 0.86);`}
    }
    alb *= 1.0 - 0.20 * clamp(v.tr.x, 0.0, 1.0);
    alb = mix(alb, vec3f(0.035, 0.03, 0.028), v.tr.z);
    let sunC = F.sunColor.rgb * F.sunColor.a;
    let nl = clamp(dot(N, F.sunDir.xyz) * 0.70 + 0.34, 0.06, 1.0);
    let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * N.y);
    ${lantern?`${clearLight?`// Match distant leaves to the same cool sky and lit tips.
    let leafDay=clearDay()*(1.-v.eD.w);
    let exposed=clamp(nl*v.sL.g*.38,0.,1.);
    let crown=alb*(v.sL.rgb*(nl+v.sL.w*.55)+skyL+sunC*vec3f(.08,.046,.024))*
      (vec3f(1.)+leafDay*mix(vec3f(-.16,-.048,.16),vec3f(.2,.10,-.042),exposed));`:
    'let crown=alb*(v.sL.rgb*(nl+v.sL.w*.55)+skyL+sunC*vec3f(.08,.046,.024));'}
    let col=(localLit(crown,alb,v.cB.w,N.y)+alb*v.tw.rgb)*ao;`:`
    let col = alb * (v.sL.rgb * (nl + v.sL.w * 0.55) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10 + v.tw.rgb) * ao;`}
    ${veil?`// Refine visible edges only. Flat regions and tiny trees
    // keep the interpolated colour, saving the fragment texture reads.
    var sheet=v.veil;
    if(v.cB.z>4. && sheet.a>.001 && sheet.a<.999){
      let coord=min(v.pos.xy*F.viewport.zw*F.sky[0].xy,F.sky[0].zw);
      sheet=cloudSheet(coord,v.cB.x,v.cB.y,true);
    }
    return vec4f((v.fA.rgb + v.fB.rgb * col)*(1.-sheet.a)+sheet.rgb, 1.0);`:
      'return vec4f(v.fA.rgb + v.fB.rgb * col, 1.0);'}
  }

  // ---- PATH B: 14-Species Procedural Distant Silhouette Fallback ----
  let px = max(length(abs(dX) + abs(dY)), 1e-3);
  let sp = i32(v.cA.w + 0.5);
  let isPalm = (sp == 0 || sp == 12 || sp == 13);
  let isConf = (sp == 1 || sp == 7 || sp == 8 || sp == 11);
  let D = v.eD.xyz; let R = vec3f(v.eD.w, 0.0, v.tw.y); let U = cross(D, R);
  let Rw = v.fA.w; let ry = v.fB.w; let q = v.q;
  var inC = false; var n = vec3f(0.0, 1.0, 0.0); var ao = 1.0; var alb = v.cA.rgb;
  var sunL = F.sunDir.xyz;
  if (Rw > 0.0 && isPalm) {
    var k : FCtx; k.q = q; k.oq = vec2f(v.lR.w, v.lU.w); k.rl = v.lR.xyz; k.ul = v.lU.xyz; k.dl = v.lD.xyz; k.sc = v.lD.w; k.px = px; k.dv = v.lS.w; k.wv = vec2f(v.cB.w, v.tw.w);
    var hh : FHit; hh.z = -1e9;
    palmCrown(&hh, k);
    if (hh.z > -1e8) {
      inC = true; sunL = v.lS.xyz;
      var nr = normalize(cross(hh.side, hh.dir) + vec3f(0.0, 1e-4, 0.0));
      nr = select(nr, -nr, dot(nr, k.dl) < 0.0);
      let cf = formOf(0, hh.p);
      n = normalize(mix(cf.xyz, nr, 0.3)); ao = cf.w * mix(0.78, 1.0, hh.u);
      alb = select(v.cA.rgb * (0.79 + 0.21 * hh.u) * 1.22, v.cB.rgb, hh.dead > 0.5);
    }
  } else if (Rw > 0.0 && sp == 2) {
    let P = v.cB.xyz + v.lR.xyz * q.x + v.lU.xyz * q.y;
    var hh : PHit; hh.t = -1e9;
    thornCrown(&hh, P, v.lD.xyz, v.lD.w, v.lS.w, v.cB.w);
    if (hh.t > -1e8) {
      inC = true; sunL = v.lS.xyz;
      let hp = P + v.lD.xyz * hh.t;
      let cf = formOf(2, vec3f(hp.x / max(v.lD.w, 1e-3), hp.y / max(v.lS.w, 1e-3), hp.z / max(v.lD.w, 1e-3)));
      n = normalize(mix(cf.xyz, hh.n, 0.3)); ao = cf.w * mix(0.7, 1.0, smoothstep(-0.6, 0.4, hh.n.y)) * 0.85;
    }
  } else if (Rw > 0.0) {
    var rw = Rw; var rh = ry; var qc = q;
    if (isConf) { rw = Rw * 0.85; rh = ry * 0.55; qc = q - vec2f(0.0, v.tw.z); }
    let sc = vec3f(1.0 / rw, 1.0 / rh, 1.0 / rw);
    let a = (R * qc.x + U * qc.y) * sc; let b = D * sc;
    let bb = dot(b, b); let ab = dot(a, b);
    let disc = ab * ab - bb * (dot(a, a) - 1.0);
    let hit = select(normalize(a + vec3f(0.0, 1e-5, 0.0)), a + b * ((-ab + sqrt(max(disc, 0.0))) / bb), disc >= 0.0);
    if (isConf) {
      let hor = sqrt(max(1.0 - U.y * U.y, 0.0));
      let vap = ry * U.y;
      let e = (q.x * q.x) / (Rw * Rw) + (q.y * q.y) / max(Rw * Rw * hor * hor, px * px);
      let t = q.y / max(vap, 1e-3);
      inC = e <= 1.0 || (vap > px && t >= 0.0 && t <= 1.0 && abs(q.x) <= Rw * (1.0 - t));
      let rd = normalize(vec2f(hit.x, hit.z) + vec2f(1e-4, 0.0)) * smoothstep(0.0, 0.25, length(hit.xz));
      n = normalize(vec3f(rd.x * 0.86, 0.52, rd.y * 0.86));
      ao = mix(0.78, 1.0, clamp(0.42 + 0.55 * hit.y, 0.0, 1.0));
    } else {
      inC = disc >= 0.0;
      n = normalize(hit * vec3f(1.0 / rw, 1.0 / rh, 1.0 / rw));
      ao = mix(0.72, 1.0, smoothstep(-1.0, 0.5, hit.y));
    }
  }
  if (inC) {
    let sunC = F.sunColor.rgb * F.sunColor.a;
    let nl = clamp(dot(n, sunL) * 0.64 + 0.40, 0.05, 1.0);
    let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
    let col = alb * (v.sL.rgb * (nl + v.sL.w) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10) * ao;
    return vec4f(v.fA.rgb + v.fB.rgb * col, 1.0);
  }
  let wt = v.tw.x;
  let ba = v.tr.zw - v.tr.xy;
  let tt = clamp(dot(q - v.tr.xy, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  let dt = length(q - v.tr.xy - ba * tt);
  if (wt > 0.2 * px && dt < max(wt * mix(1.0, 0.6, tt), 0.5 * px)) { return vec4f(v.tc.rgb, 1.0); }
  discard;
  return vec4f(0.0);
}
`;
}
export const TREE_FAR = treeFarShader(FAR_PX.lo, FAR_PX.hi, false);

// ---- Far groves: the silhouettes of forests far off.
// Past where trees are drawn one by one, the ground paints a forest's crowns (wgsl/painted.js), but paint cannot rise
// over the skyline or a ridge. So along the edges of the world's forests, on ridges, and here and there inside them,
// a card stands: three tree tops side by side (pointed for pines, rounded for broad-leaved trees, tufts on stalks for
// palms), turned to face the eye, the colour of the crowns painted under it. They are placed once, from the coarse
// world, in world metres (so they stay put as the window moves). Inside the window they show only where the trees
// themselves have been let go, and only as long as the live canopy there stands (a burnt wood loses them).
// Instance: world x, z; the height of the ground there (coarse; the card reaches below it); canopy 0..1 + 2 x (0 edge,
// 1 ridge, 2 inside).
// (The cards are bucketed in squares of GROVE_CHUNK m, and drawGroves hands over only the squares in reach and in view.
// 3072 until build 1130, a square as wide as the window: 49 in the world, and the eye's own and its neighbours' are
// always "in view", so the Jungle sent 127 to 141 thousand cards (1.2 million triangles) every frame, wherever the eye
// looked (tools/tests/frame-census.js), a fifth to a quarter of them behind it or beside it. At 768 m a square is
// small beside the view's width where the cards are many, far off: 105 to 109 thousand cards now, all in the view's
// wedge. The squares are stored row by row, so a row's part in view is one draw: 28 rows at most, 15 to 26 draws.)
const GROVE_CHUNK = 768;
function buildGroves(coarse, least = 0.3) {
  const n = coarse.n, cell = coarse.size / n, data = coarse.data, f = new Float32Array(data.buffer, data.byteOffset, data.length);
  const can = k => (data[k * 4 + 2] >>> 24) / 255;
  const hash = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const per = Math.ceil(coarse.size / GROVE_CHUNK), buckets = new Map();
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
    const k = j * n + i, c = can(k);
    if (c < least) continue;
    const mn = Math.min(can(k - 1), can(k + 1), can(k - n), can(k + n)) / least * 0.3;
    const h = f[k * 4], hm = (f[(k - 2) * 4] + f[(k + 2) * 4] + f[(k - 2 * n) * 4] + f[(k + 2 * n) * 4]) / 4;
    // (the edges of a wood and its ridges carry its outline; inside, one card in three for the grain of its top)
    const what = mn < 0.15 ? 0 : h - hm > 2.0 ? 1 : 2;
    if (what === 2 && hash(i, j, 3) > 0.34) continue;
    const x = (i + 0.2 + 0.6 * hash(i, j, 1)) * cell, z = (j + 0.2 + 0.6 * hash(i, j, 2)) * cell;
    const b = Math.floor(z / GROVE_CHUNK) * per + Math.floor(x / GROVE_CHUNK);
    let a = buckets.get(b); if (!a) { a = []; buckets.set(b, a); }
    a.push(x, z, coarseHeightAt(coarse, x, z), Math.min(c, 0.999) + 2 * what);
  }
  const all = [], chunks = [];
  for (const [b, a] of [...buckets.entries()].sort((p, q) => p[0] - q[0])) {
    chunks.push(all.length / 4, a.length / 4, ((b % per) + 0.5) * GROVE_CHUNK, (Math.floor(b / per) + 0.5) * GROVE_CHUNK);
    for (const v of a) all.push(v);
  }
  return { data: new Float32Array(all), chunks };
}
function coarseHeightAt(cw, x, z) {
  const n = cw.n, c = cw.size / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer, cw.data.byteOffset, cw.data.length));
  let fx = x / c - 0.5, fz = z / c - 0.5;
  fx = Math.max(0, Math.min(n - 1.001, fx)); fz = Math.max(0, Math.min(n - 1.001, fz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * n + i) * 4;
  const a = f[k], b = f[k + 4], cc = f[k + n * 4], d = f[k + n * 4 + 4];
  return a + (b - a) * u + (cc - a + (d - cc - b + a) * u) * v;
}
// The card: 4 feet (0-3) and three crowns of a left shoulder, a top and a right shoulder (4 + 3c ...). 9 triangles.
const EDGE_NEAR = 200;
const GROVE_INDEX = [];
for (let c = 0; c < 3; c++) { const ls = 4 + 3 * c, p = ls + 1, rs = ls + 2; GROVE_INDEX.push(c, c + 1, rs, c, rs, ls, ls, rs, p); }

export const GROVES = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tSh : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
${FIELD_READ}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
fn gHash(i : u32) -> vec4f {
  var h = i * 747796405u + 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; h = (h >> 22u) ^ h;
  return unpack4x8unorm(h);
}
${HOT_WGSL}
@vertex fn vs(@builtin(vertex_index) vi : u32, @location(0) inst : vec4f) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let base = inst.xy - F.world.xy;                       // in the window's metres
  let style = F.crown.w;
  if (style < 0.5) { return o; }
  let canopy = fract(inst.w);
  let hs = gHash(u32(inst.x * 7.0) * 92821u + u32(inst.y * 7.0));
  var tall = 11.0; if (style > 2.5) { tall = 10.0; } else if (style > 1.5) { tall = 8.0; }
  tall *= 0.85 + 0.35 * hs.x;
  // (first what costs nothing to know, so that most cards, too near, too far or looked down on, are let go at once)
  let o0 = max(max(-base.x, base.x - F.map.x), max(-base.y, base.y - F.map.x));
  let inside = o0 < -48.0;
  let toEye0 = F.cam.xyz - vec3f(base.x, inst.z, base.y);
  let dist0 = length(toEye0);
  // (where the trees themselves are drawn, the card is not: it grows in as they are let go, at the same size on the
  // screen that a tree is let go at)
  // (and as much sooner as the governor lets the trees go: F.fine.w, 1 or more)
  let letgo = select(1.0, 1.0 - smoothstep(${FAR_ON ? '1.2, 2.4' : '3.0, 6.0'}, 7.0 / max(dist0 * F.misc.w * max(F.fine.w, 1.0), 1e-4)), inside);
  // (looked down on from high, the painted crowns are the forest; a card would stand on edge)
  let steep = 1.0 - smoothstep(0.7, 0.92, toEye0.y / dist0);
  // (a little taller the further off: a wood kilometres away is a line of a pixel or two, and lost)
  tall *= 1.0 + 0.5 * smoothstep(1500.0, 6000.0, dist0);
  // (too small to see: not drawn at all)
  let px = tall / max(dist0 * F.misc.w, 1e-4);
  // (and as far as the governor lets the groves reach, F.camUp.w m: over the last of it they sink into the ground)
  let reachK = 1.0 - smoothstep(0.85 * F.camUp.w, F.camUp.w, length(base - F.cam.xz));
  var k = letgo * steep * reachK * smoothstep(0.6, 1.4, px) * mix(0.75, 1.0, smoothstep(0.3, 0.7, canopy));
  if (k <= 0.01) { return o; }
  // the ground: inside the window its own, beyond the coarse world's; and inside, only while the wood stands
  var ground = inst.z;
  if (inside) {
    ground = fieldBilinear(tH, base).r;
    k *= smoothstep(0.08, 0.35, textureSampleLevel(tX, sLin, base / F.map.x, 0.0).y);
    if (k <= 0.01) { return o; }
  }
  let toEye = F.cam.xyz - vec3f(base.x, ground, base.y);
  // the card's own shape
  var u = 0.0; var y = 0.0; var nx = 0.0; var ny = 1.0; var shade = 1.0;
  let width = 21.0 * (0.95 + 0.4 * hs.y) * mix(0.8, 1.15, canopy);
  if (vi < 4u) {
    u = f32(vi) / 3.0 - 0.5; y = -0.45;
    if (style > 2.5) { u *= 0.45; }                         // (palms: slender stems under their tufts)
    shade = 0.35;
  } else {
    let c = (vi - 4u) / 3u; let part = (vi - 4u) % 3u;
    let hc = gHash(u32(hs.z * 65535.0) + c * 7u + 1u);
    let mid = (f32(c) + 0.5) / 3.0 - 0.5 + (hc.x - 0.5) * 0.12;
    let peak = 0.72 + 0.38 * hc.y;
    var shoulder = 0.28 + 0.12 * hc.z;                       // pines: tall cones
    var hw = 0.5 / 3.0;
    if (style > 2.5) { shoulder = 0.62 + 0.1 * hc.z; hw *= 0.9; } else if (style > 1.5) { shoulder = 0.5 + 0.12 * hc.z; }
    if (part == 1u) { u = mid; y = peak; nx = (hc.w - 0.5) * 0.4; }
    else { let sd = select(1.0, -1.0, part == 0u); u = mid + sd * hw * (0.9 + 0.2 * hc.w); y = shoulder * peak; nx = sd * 0.8; ny = 0.6; shade = 0.8; }
  }
  // facing the eye, on its own spot
  let fwd = normalize(vec2f(toEye.x, toEye.z) + vec2f(1e-4, 0.0)); let right = vec2f(-fwd.y, fwd.x);
  let world = vec3f(base.x + right.x * u * width, ground + y * tall * k, base.y + right.y * u * width);
  o.pos = toClipWhole(world, vec3f(base.x, ground, base.y));
  // colour: the crowns' as painted, the sunny side lit, the shaded side and the feet dark; snow on cold pines' tops
  let n = normalize(vec3f(right.x * nx, ny, right.y * nx) + vec3f(fwd.x, 0.0, fwd.y) * 0.35);
  var leaf = F.crown.rgb * (0.80 + 0.40 * hs.w) * shade;
  if (style > 1.5 && style < 2.5) { leaf *= mix(vec3f(1.12, 1.06, 0.82), vec3f(0.88, 1.0, 1.10), hs.z); }
  var cold = 0.0;
  if (inside) { cold = 1.0 - smoothstep(-3.0, 1.0, textureSampleLevel(tS, sLin, base / F.map.x, 0.0).y); }
  else { cold = step(0.5, F.farMat.y) * 0.6; }
  leaf = mix(leaf, vec3f(0.80, 0.84, 0.90), cold * step(style, 1.5) * step(0.5, y) * 0.35);
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  var lit = 1.0;
  if (inside) { lit = 1.0 - smoothstep(0.0, 1.4, textureSampleLevel(tSh, sLin, base / F.map.x, 0.0).x - world.y); }
  let nl = max(dot(n, sunDir), 0.0) * 0.8 + 0.2;
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  let view = normalize(F.cam.xyz - world);
  let col = leaf * (sunC * nl * lit * hotSpot(view, sunDir) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`;

// ---- Trees the Sword cut (sword-things; DESIGN.md 9.5). A cut tree's instance is given size 0 (it draws nothing);
// in its place this twin of PLANTS draws its two pieces: the stump and the top for a level or tilted cut (the top
// falling about the cut's low edge), the two halves for an upright cut (each falling away from the plane about its own
// foot edge). Instance: x, z, size, own (as PLANTS) | the plane (the tree's own frame: metres from its foot, turned its
// own way; it keeps n.p + w < 0) | the fall: axis angle, angle now, the pivot's height, how far it has dropped | a
// second plane (0: none) | the crown's life at the cut, a push x, z, -. Wind does not move a cut piece; the inside of
// the trunk where the cut opens it is painted as a cut face: pale wood in rings, bark at the rim.
function mustP(text, from, to) {
  if (text.split(from).length !== 2) throw new Error('plants cut twin: expected one "' + from.slice(0, 60) + '"');
  return text.replace(from, () => to);
}
function plantsCut(t) {
  t = mustP(t, `struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f }`,
    `struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f,
  @location(6) cutp : vec3f, @location(7) @interpolate(flat) cut : vec4f, @location(8) @interpolate(flat) cut2 : vec4f,
  @location(9) @interpolate(flat) ring : vec4f, @location(10) face : f32, @location(11) @interpolate(flat) cutN : vec3f }`);
  t = mustP(t, `@location(3) inst : vec4f) -> VOut {`, `@location(3) inst : vec4f, @location(4) cutA : vec4f, @location(5) fallA : vec4f, @location(6) cutB : vec4f, @location(7) moreA : vec4f) -> VOut {`);
  t = mustP(t, `    alive = clamp(max(X.y * 3.5, smoothstep(0.010, 0.034, X.y) * (1.0 - smoothstep(0.05, 0.45, X.x))), 0.0, 1.0);`, `    alive = moreA.x;`);
  t = mustP(t, `const HAND_FAR = ${FAR_ON};`, `const HAND_FAR = false;`);
  t = mustP(t, `  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);\n`, `  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);\n  let cutp = p;\n`);
  t = mustP(t, `  let wf = (1.0 - exp(-sp * gust * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter * gust);`, `  let wf = 0.0;`);
  t = mustP(t, `    let ws = (1.0 - exp(-sp * gust * 0.07)) * a.x * a.x * size;`, `    let ws = 0.0;`);
  t = mustP(t, `  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8`, `  // the piece's fall: turned about its pivot by the fall's angle, dropped and pushed
  let fax = vec3f(cos(fallA.x), 0.0, sin(fallA.x)); let ff = vec3f(-sin(fallA.x), 0.0, cos(fallA.x));
  let piv = ff * (0.16 * size) + vec3f(0.0, fallA.z, 0.0);
  let fc = cos(fallA.y); let fs = sin(fallA.y); let rr = p - piv;
  p = piv + rr * fc + cross(fax, rr) * fs + fax * dot(fax, rr) * (1.0 - fc) + vec3f(moreA.y, -fallA.w, moreA.z);
  n = n * fc + cross(fax, n) * fs + fax * dot(fax, n) * (1.0 - fc);
  let cn = cutA.xyz * fc + cross(fax, cutA.xyz) * fs + fax * dot(fax, cutA.xyz) * (1.0 - fc);
  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8`);
  t = mustP(t, `  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));\n\n  // ---- colour`, `  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));
  o.cutp = cutp; o.cut = cutA; o.cut2 = cutB; o.ring = vec4f(size, f32(kind), 0.0, 0.0);
  o.face = dot(n, F.cam.xyz - world); o.cutN = cn;

  // ---- colour`);
  t = mustP(t, `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let r = shadePlant(v);
  if (r.a < 0.5) { discard; }
  return vec4f(r.rgb, 1.0);
}`, `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  // (the leaves and bark first: their derivatives must be taken before any pixel leaves)
  let r = shadePlant(v);
  let cd1 = dot(v.cut.xyz, v.cutp) + v.cut.w;
  let cd2 = select(-1.0, dot(v.cut2.xyz, v.cutp) + v.cut2.w, dot(v.cut2, v.cut2) > 0.0);
  if (r.a < 0.5 || cd1 > 0.0 || cd2 > 0.0) { discard; }
  // the inside of a trunk, seen through the cut: the cut face (rings from the trunk's axis, bark at the rim)
  if (v.ring.y < 0.5 && v.face < 0.0) {
    let rd = length(v.cutp.xz) / max(0.24 * v.ring.x, 0.02);
    var c = mix(vec3f(0.80, 0.66, 0.46), vec3f(0.66, 0.50, 0.32), 0.5 + 0.5 * sin(rd * 26.0));
    c = mix(c, vec3f(0.30, 0.21, 0.14), smoothstep(0.78, 0.92, rd));
    let N = normalize(v.cutN);
    let sunC = F.sunColor.rgb * F.sunColor.a;
    let col = c * (sunC * clamp(dot(N, F.sunDir.xyz) * 0.8 + 0.2, 0.0, 1.0) + (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * N.y));
    return vec4f(col, 1.0);
  }
  return vec4f(r.rgb, 1.0);
}`);
  return t;
}
export const PLANTS_CUT = plantsCut(PLANTS);
const MAX_CUT_TREES = 1024, MAX_STUMPS = 4096, MAX_HIDDEN = 8192, NEW_A_FRAME = 256, QUEUE = 16384, Q = 14, PIECE = 20;
// Bloom (round 3; the numbers are game/powers.js REVIVE and GIANTS, copied: this file does not reach the game's).
// A cut tree brought back grows out of its stump over REGROW_S s (bloom) or REWOUND_S s (rewind), where it popped up
// whole until round 3; REGROW_MOST at once. Giant trees: GIANT places (world metres) where a Giant trees brush (a bloom
// brush of mode 5) has been held, each with how far its trees have grown (f: 1 as the map made them, up to G_MOST);
// the trees within G_R m of it are G_MOST times their size nearest the middle, less toward its rim; at most G_WRITES
// sizes are written a frame.
const REGROW_S = 1.5, REWOUND_S = 0.6, REGROW_MOST = 64, REVIVE_FAST = 2;
const G_PLACES = 32, G_R = 14, G_MOST = 3, G_RATE = 0.25, G_SHRINK = 0.5, G_WRITES = 48;
// (at most this many trees standing at other than the map's size have that size kept by their place in the world:
// see _keep)
const KEEP_MOST = 8192;
// (the plants' search and the hits taken get at most these milliseconds a frame between them; the rest waits)
const SEARCH_MS = 0.5, TAKE_MS = 0.4;
// (and at most this many plants tested and chunks passed over a frame, whatever the clock says: a first run, before
// the code is warm, is several times slower than the clock's box allows for)
const SEARCH_MOST = 1500, TAKE_MOST = 64;
const FALL = 1.48, FALL_T = 1.6;
const newCutTree = () => ({ on: false, born: 0, ki: 0, i: -1, ax: 0, az: 0, y: 0, size: 1, own: 0, alive: 1, mask: 3,
  pl: new Float64Array(4), pl2: [new Float64Array(4), new Float64Array(4)], fa: new Float64Array(2), yp: new Float64Array(2),
  t: 0, delay: 0, tx: new Float64Array(2), tz: new Float64Array(2), kt: new Float64Array(2), kx: new Float64Array(2), kz: new Float64Array(2),
  vx: new Float64Array(2), vy: new Float64Array(2), vz: new Float64Array(2),
  falls: new Uint8Array(2), drop: new Float64Array(2), rw: 0, bl: 0, still: false });
const hypP = (a, b) => Math.sqrt(a * a + b * b);

export class Plants {
  constructor(engine) { this.engine = engine; this.kinds = []; this.count = 0; this.draws = 0; this.tris = 0; this.groves = null; this.cutDraws = 0; }

  // The far groves (see above): built once from the coarse world, drawn chunk by chunk.
  async loadGroves(map, hdrFormat, depthState) {
    const W = map.world; if (!W || !W.coarse) return;
    const { device, sim, lFrame, sLin } = this.engine;
    // (palms stand thin round their water: the coarse world's canopy there is a fifth or less)
    const g = buildGroves({ n: W.coarse.n, size: W.size, data: W.coarse.data }, this.engine.farView && this.engine.farView[3] > 2.5 ? 0.12 : 0.3);
    if (!g.data.length) return;
    const inst = device.createBuffer({ label: 'far groves', size: g.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(inst, 0, g.data);
    const ix = new Uint16Array(GROVE_INDEX.length + (GROVE_INDEX.length & 1)); ix.set(GROVE_INDEX);
    const ib = device.createBuffer({ label: 'far groves index', size: ix.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(ib, 0, ix);
    const lay = layout(device, 'far groves', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.samp(4, 'v')]);
    const groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) groups.push(bindGroup(device, `far groves ${k}.${c}`, lay,
      [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('Sh', c, k), sLin]));
    const pipeline = await renderPipeline(device, 'far groves', [lFrame, lay], GROVES, {
      buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    this.groves = { inst, ib, groups, pipeline, chunks: g.chunks, count: g.data.length / 4 };
  }

  // The governor's reaches, eased: how far the far groves reach (m) and how soon the trees are let go (1 or more) move to
  // what it asks over about a second, so that a step of its knobs is seen as woods sinking away, not as a pop. Read by
  // the engine into the frame's uniforms (F.camUp.w, F.fine.w), and by drawGroves for which chunks to draw.
  // target: plantReach x groveReach (each 1 or less); letGo: the trees' let-go scale.
  glide(target, letGo, dt) {
    const R = 16000 * Math.min(1, target * 1.2), k = this.groveR ? Math.min(1, dt * 3) : 1;
    this.groveR = (this.groveR || R) + (R - (this.groveR || R)) * k;
    if (Math.abs(R - this.groveR) < 1) this.groveR = R;
    this.letGo = (this.letGo || letGo) + (letGo - (this.letGo || letGo)) * k;
    if (Math.abs(letGo - this.letGo) < 0.002) this.letGo = letGo;
    if(steadyTrees && this.engine.renderH) {
      // Ease in projected units so a resolution step doesn't swap a
      // whole ring of trees for billboards on one frame.
      const h=this.engine.renderH, goal=letGo/h;
      this._treeRatio=(this._treeRatio || goal)+(goal-(this._treeRatio || goal))*Math.min(1,dt*2);
      this.letGo=Math.max(1,this._treeRatio*h);
    }
  }

  // The far groves in reach and in view, contiguous chunks joined into one draw (cards are packed chunk by chunk).
  drawGroves(pass, cam, seen) {
    const G = this.groves; if (!G) return;
    const wp = this.engine.worldPos, half = GROVE_CHUNK / 2, ch = G.chunks, sim = this.engine.sim;
    // (as far as the air lets anything be seen, about, or nearer when the governor draws plants or groves less far; the
    // cards themselves give up where they are under a pixel, and sink away over the last of the reach)
    // (and no further than the tallest card of this place is still 0.6 of a pixel tall: under that the cards' own
    // shader lets them go, px in GROVES' vs; the tallest stands 1.2 x 1.5 times its kind's height. On the phone's small
    // picture that is nearer than the reach: 12 km of the Jungle's 16. A fifth of a hundredth more, for rounding)
    const st = this.engine.farView ? this.engine.farView[3] : 0, mpp = this.engine.frameUBO.data[75];
    const seenTo = mpp > 0 ? (st > 2.5 ? 10 : st > 1.5 ? 8 : 11) * 1.8 / (0.6 * mpp) * 1.002 : Infinity;
    const far = Math.min(this.groveR || 16000, seenTo) + half * 1.42;
    pass.setPipeline(G.pipeline); pass.setBindGroup(1, G.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, G.inst); pass.setIndexBuffer(G.ib, 'uint16');
    let draws = 0, n = 0, first = 0, count = 0;
    for (let i = 0; i < ch.length; i += 4) {
      const x = ch[i + 2] - wp[0], z = ch[i + 3] - wp[1], dx = x - cam.x, dz = z - cam.z;
      if (dx * dx + dz * dz > far * far) continue;
      if (!seen(x - half, z - half, half * 2)) continue;
      if (count && ch[i] === first + count) count += ch[i + 1];
      else { if (count) { pass.drawIndexed(GROVE_INDEX.length, count, 0, 0, first); draws++; } first = ch[i]; count = ch[i + 1]; }
      n += ch[i + 1];
    }
    if (count) { pass.drawIndexed(GROVE_INDEX.length, count, 0, 0, first); draws++; }
    this.draws += draws; this.tris += n * 9; this.groveDraws = draws; this.groveCards = n;
  }

  static prewarm(device, lFrame, hdrFormat, depthState, aaa = {}) {
    const snowPine = aaa.pine;
    const canopy = !!snowPine?.canopy;
    const hasImp = !!aaa.hasImpostors;
    const folMode = aaa.hasFoliage ? (aaa.folVer >= 3 ? 2 : 1) : 0;
    const pixels = canopy || (hasImp && boughs) ? CANOPY_PX : hasImp ? FAR_PX_IMP : FAR_PX;
    const pLay = layout(device, 'plants', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'v'), L.tex(8, 'v'), L.tex(9, 'v'), L.tex(10, 'f', 'float', '2d-array'), L.tex(11, 'f', 'float', '2d-array'), L.samp(12, 'f'), L.tex(13, 'f', 'float', '2d-array'), L.tex(14, 'f', 'float', '2d-array'), L.samp(15, 'f')]);
    const facts = FACTS_ON, cover = COVER_ON;
    const pSolidSrc = plantsShader(pixels.lo, pixels.hi, 'solid', 0, facts);
    const pCutoutSrc = plantsShader(pixels.lo, pixels.hi, 'cutout', folMode, facts, cover, snowPine);
    const plantBufs = [
      { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
      facts ? { arrayStride: FACT_FLOATS * 4, stepMode: 'instance', attributes: [3, 4, 5, 6, 7, 8].map((l, k) => ({ shaderLocation: l, offset: k * 16, format: 'float32x4' })) }
        : { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] }];
    const coverDepth = { ...depthState, depthWriteEnabled: false, depthCompare: 'equal' };
    const darken = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const groveLay = layout(device, 'far groves', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.samp(4, 'v')]);
    const jobs = [
      renderPipeline(device, 'plants solid', [lFrame, pLay], pSolidSrc, { buffers: plantBufs, targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'plants cutout', [lFrame, pLay], pCutoutSrc, { buffers: plantBufs, targets: [{ format: hdrFormat }], depth: cover ? coverDepth : depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'tree shadows', [lFrame, pLay], TREE_SHADOWS, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat, blend: darken }], depth: { ...depthState, depthWriteEnabled: false }, cullMode: 'none', topology: 'triangle-strip' }).catch(() => {}),
      renderPipeline(device, 'far groves', [lFrame, groveLay], GROVES, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' }).catch(() => {}),
    ];
    if (cover) jobs.push(renderPipeline(device, 'plants cover', [lFrame, pLay], pCutoutSrc, { buffers: plantBufs, targets: [{ format: hdrFormat, writeMask: 0 }], depth: depthState, cullMode: 'none', fs: 'fsCover', constants: { COVER_ONLY: true } }).catch(() => {}));
    if (facts) {
      const fFrameLay = layout(device, 'plant facts frame', [L.ubo(0, 'c')]);
      const fLay = layout(device, 'plant facts', [L.tex(0, 'c', 'unfilterable-float'), L.tex(1, 'c'), L.tex(2, 'c'), L.tex(3, 'c'), L.tex(4, 'c'), L.samp(5, 'c'), L.tex(6, 'c'), L.tex(7, 'c'), L.tex(8, 'c'), L.tex(9, 'c'),
        L.buf(10, 'c', true), L.buf(11, 'c', true), L.buf(12, 'c')]);
      jobs.push(computePipeline(device, 'plant facts', [fFrameLay, fLay], PLANT_FACTS).catch(() => {}));
    }
    if (FAR_ON) {
      const fit = !!(hasImp && aaa.impBounds);
      const farLay = layout(device, 'trees from afar', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'f', 'float', '2d-array'), L.tex(8, 'f', 'float', '2d-array'), L.samp(9, 'f'), ...(fit?[L.buf(10,'v',true)]:[])]);
      const fSrc = hasImp ? treeFarShader(pixels.lo, pixels.hi, true, FARFLAT_ON, canopy, aaa.understorey, fit) : TREE_FAR;
      jobs.push(renderPipeline(device, 'trees from afar', [lFrame, farLay], fSrc, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none', topology: 'triangle-strip' }).catch(() => {}));
    }
    return Promise.all(jobs);
  }

  async load(map, hdrFormat, depthState, opts = null) {
    const deferWave2 = !!(opts && opts.deferWave2);
    const { device, sim, lFrame, sLin, paintTex } = this.engine;
    // the kind of tree whose crowns the ground paints from afar (the crown colour's w: 1 pines, 2 broad-leaved, 3 palms;
    // 0 where no trees grow is left as the engine set it)
    if (this.engine.farView && this.engine.farView[3] > 0.5) this.engine.farView[3] = CROWN_STYLE[map.meta.id] || 2;
    const pl = map.plants;
    if (!pl || !pl.data.length) return false;
    // Partition every mesh into opaque triangles (drawn BEFORE terrain in pSolid for full Adreno LRZ!) and alpha-cutout
    // triangles (drawn AFTER terrain+shadows in pCutout so Early-Z rejects every hidden leaf/bush/fern!).
    // Preserves [0..trunkCount) untouched for Sword stumps. Small undergrowth with cards runs as 1 cutout draw to avoid splitting draws.
    const partitionMesh = (m, isTree) => {
      const v = m.v, id = m.idx, tEnd = m.trunk || 0;
      let hasCard = false;
      for (let i = 0; i < id.length; i++) if (v[id[i] * 10 + 8] >= -0.5) { hasCard = true; break; }
      if (!hasCard) return { idx: id, opaqueCount: id.length, cutoutCount: 0, trunkCount: tEnd || id.length };
      if (!isTree) return { idx: id, opaqueCount: 0, cutoutCount: id.length, trunkCount: id.length };
      const op = id.slice(0, tEnd), cut = [];
      for (let i = tEnd; i < id.length; i += 3) {
        const a = id[i], b = id[i + 1], c = id[i + 2];
        if (v[a * 10 + 8] >= -0.5 || v[b * 10 + 8] >= -0.5 || v[c * 10 + 8] >= -0.5) cut.push(a, b, c);
        else op.push(a, b, c);
      }
      return { idx: op.concat(cut), opaqueCount: op.length, cutoutCount: cut.length, trunkCount: tEnd || op.length };
    };
    const verts = [], idx = [];
    const snowPine = this.engine.aaa?.pine;
    const canopy = !!snowPine?.canopy;
    for (const k of pl.kinds) {
      const trial = k.name === 'pine' && snowPine;
      // A shrub with four flexible sprays and two stems takes 32 triangles.
      // Counting the cover and colour draws it fits the old 64-triangle cost.
      const sprays = this.engine.aaa?.forestLight && this.engine.aaa?.folVer===3 &&
        (k.name==='bush'||k.name==='shrub');
      const m = (trial && trial.close) || (canopy && snowPine.close && (k.name === 'douglas' || k.name === 'larch') && firClose(BUILD[k.name](), snowPine.close, k.name === 'larch')) || (sprays && BUILD[k.name](true)) ||
        ((TREE_TALL[k.name] ? blockTrees : village) && plantModel(k.name)) || BUILD[k.name]();
      if (!m) continue;
      const isTree = (REACH[k.name] || 0) > 1000;
      const pm = partitionMesh(m, isTree);
      const kind = { name: k.name, chunks: k.chunks, firstIndex: idx.length, indexCount: pm.idx.length, opaqueCount: pm.opaqueCount, cutoutFirst: idx.length + pm.opaqueCount, cutoutCount: pm.cutoutCount, trunkCount: pm.trunkCount, baseVertex: verts.length / 10, reach: REACH[k.name], far: null, tall: (TREE_TALL[k.name] || 7) / 7, shadow: SHADOW_SP[k.name] };
      this.kinds.push(kind);
      // (how far the mesh reaches sideways from its foot and how high, at size 1: the room draw() leaves at a chunk's edge)
      kind.wide = 0; kind.high = 0;
      const extent = v => { for (let i = 0; i < v.length; i += 10) { kind.wide = Math.max(kind.wide, Math.hypot(v[i], v[i + 2])); kind.high = Math.max(kind.high, v[i + 1]); } };
      extent(m.v);
      for (const x of m.v) verts.push(x); for (const i of pm.idx) idx.push(i);
      if (FAR[k.name]) {
        const f = trial ? trial.mid : FAR[k.name].build();
        const fir = canopy && (k.name === 'douglas' || k.name === 'larch');
        if (fir) firCrown(f, snowPine.mid, k.name === 'larch');
        extent(f.v);
        const pf = partitionMesh(f, isTree);
        kind.far = { firstIndex: idx.length, indexCount: pf.idx.length, opaqueCount: pf.opaqueCount, cutoutFirst: idx.length + pf.opaqueCount, cutoutCount: pf.cutoutCount, baseVertex: verts.length / 10, beyond: FAR[k.name].beyond };
        if (boughs && isTree) kind.far.byHeight=true;
        if (trial) { kind.far.beyond = 40; kind.far.byHeight = true; }
        if (fir) { kind.far.beyond = k.name === 'douglas' ? 54 : 42; kind.far.byHeight = true; }
        for (const x of f.v) verts.push(x); for (const i of pf.idx) idx.push(i);
      }
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(idx.length + (idx.length & 1)); ib.set(idx);
    this.vb = device.createBuffer({ label: 'plants', size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: 'plants index', size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.ib, 0, ib);
    this.crowns=steadyTrees?new CrownBatch(pl.data):null;
    this.inst = device.createBuffer({ label: 'plants places', size: Math.max(pl.data.byteLength, 16)+(this.crowns?16*CROWN_CAP:0), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE }); device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4; this.half = pl.chunk / 2; this._chunkSizes(pl.data);
    const aaa = this.engine.aaa || {};
    const hasImp = !!aaa.hasImpostors;
    const folMode = aaa.hasFoliage ? (aaa.folVer >= 3 ? 2 : 1) : 0;
    const pixels = canopy || (hasImp && boughs) ? CANOPY_PX : hasImp ? FAR_PX_IMP : FAR_PX;
    this._farLo = pixels.lo;
    this._farHi = pixels.hi;
    this._farMin = pixels.min;
    const barkAlb = (aaa.barkAlbTex || aaa.artAlbTex).view;
    const barkNrm = (aaa.barkNrmTex || aaa.artNrmTex).view;
    this.layout = layout(device, 'plants', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'v'), L.tex(8, 'v'), L.tex(9, 'v'), L.tex(10, 'f', 'float', '2d-array'), L.tex(11, 'f', 'float', '2d-array'), L.samp(12, 'f'), L.tex(13, 'f', 'float', '2d-array'), L.tex(14, 'f', 'float', '2d-array'), L.samp(15, 'f')]);
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.groups.push(bindGroup(device, `plants ${k}.${c}`, this.layout,
      [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('wind', c, k), sim.viewAt('Sh', c, k), sLin, paintTex.view, sim.viewAt('grav', c, k), sim.viewAt('E', c, k), sim.viewAt('M', c, k), barkAlb, barkNrm, this.engine.sTri, aaa.folAlbTex.view, aaa.folNrmTex.view, this.engine.sFol]));
    // (the fields at each plant's foot, read once a plant: PLANT_FACTS. The cut trees' pieces keep the form that reads
    // them at the corner: they are few, and their rows are their own)
    const facts = this.facts = FACTS_ON;
    const pSolidSrc = plantsShader(this._farLo, this._farHi, 'solid', 0, facts);
    const cover = this.cover = COVER_ON;
    const pCutoutSrc = plantsShader(this._farLo, this._farHi, 'cutout', folMode, facts, cover, snowPine);
    const pCutSrc = plantsCut(facts || cover ? plantsShader(this._farLo, this._farHi, 'cutout', folMode, false, false, snowPine) : pCutoutSrc);
    const plantBufs = [
      { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
      facts ? { arrayStride: FACT_FLOATS * 4, stepMode: 'instance', attributes: [3, 4, 5, 6, 7, 8].map((l, k) => ({ shaderLocation: l, offset: k * 16, format: 'float32x4' })) }
        : { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] }];
    this._solidRuns = new Int32Array(5 * 4096); this._nSolidRuns = 0; this._solidD = new Float64Array(4096); this._solidOrder = new Int32Array(4096);
    let pFactsP = null;
    if (facts) {
      this.factFrameLayout = layout(device, 'plant facts frame', [L.ubo(0, 'c')]);
      this.factFrameGroup = bindGroup(device, 'plant facts frame', this.factFrameLayout, [this.engine.frameUBO]);
      this.factLayout = layout(device, 'plant facts', [L.tex(0, 'c', 'unfilterable-float'), L.tex(1, 'c'), L.tex(2, 'c'), L.tex(3, 'c'), L.tex(4, 'c'), L.samp(5, 'c'), L.tex(6, 'c'), L.tex(7, 'c'), L.tex(8, 'c'), L.tex(9, 'c'),
        L.buf(10, 'c', true), L.buf(11, 'c', true), L.buf(12, 'c')]);
      this._factViews = (c, k) => [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('wind', c, k), sim.viewAt('Sh', c, k), sLin, paintTex.view, sim.viewAt('grav', c, k), sim.viewAt('E', c, k), sim.viewAt('M', c, k)];
      this._runTab = new Uint32Array((MAX_FACT_RUNS + 1) * 4); this._nFactRuns = 0; this._nFactRows = 0;
      this.runBuf = device.createBuffer({ label: 'plant fact runs', size: this._runTab.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      this._factRoom(8192);
      pFactsP = computePipeline(device, 'plant facts', [this.factFrameLayout, this.factLayout], PLANT_FACTS);
    }
    const coverDepth = { ...depthState, depthWriteEnabled: false, depthCompare: 'equal' };
    const darken = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    let pFarP = null;
    if (FAR_ON) {
      const impAlb = (aaa.impAlbTex || aaa.folAlbTex).view;
      const impNrm = (aaa.impNrmTex || aaa.folNrmTex).view;
      const fit=!!(hasImp && aaa.impBounds);
      this.farLayout = layout(device, 'trees from afar', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'f', 'float', '2d-array'), L.tex(8, 'f', 'float', '2d-array'), L.samp(9, 'f'), ...(fit?[L.buf(10,'v',true)]:[])]);
      this.farGroups = [];
      for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.farGroups.push(bindGroup(device, `trees far ${k}.${c}`, this.farLayout,
        [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('wind', c, k), sim.viewAt('Sh', c, k), sLin, sim.viewAt('E', c, k), impAlb, impNrm, this.engine.sFol, ...(fit?[aaa.impBounds]:[])]));
      const fSrc = hasImp ? treeFarShader(this._farLo, this._farHi, true, FARFLAT_ON, canopy, aaa.understorey, fit) : TREE_FAR;
      pFarP = renderPipeline(device, 'trees from afar', [lFrame, this.farLayout], fSrc, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none', topology: 'triangle-strip' });
      this._farRuns = new Int32Array(3 * 4096); this._nFarRuns = 0;
    }
    this._cutRuns = new Int32Array(5 * 4096); this._nCutRuns = 0;
    this._shadowRuns = new Int32Array(3 * 4096); this._nShadowRuns = 0;
    this._loadCuts(pl);
    const pCutDesc = {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
        { arrayStride: PIECE * 4, stepMode: 'instance', attributes: [3, 4, 5, 6, 7].map((l, k) => ({ shaderLocation: l, offset: k * 16, format: 'float32x4' })) }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' };
    this._cutWave2 = deferWave2 ? { device, lFrame, layout: this.layout, pCutSrc, pCutDesc } : null;
    [this.pFacts, this.pSolid, this.pipeline, this.pCover, this.pCut, this.pShadow, this.pFar] = await Promise.all([
      pFactsP,
      renderPipeline(device, 'plants solid', [lFrame, this.layout], pSolidSrc, { buffers: plantBufs, targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'plants cutout', [lFrame, this.layout], pCutoutSrc, { buffers: plantBufs, targets: [{ format: hdrFormat }], depth: cover ? coverDepth : depthState, cullMode: 'none' }),
      cover ? renderPipeline(device, 'plants cover', [lFrame, this.layout], pCutoutSrc, { buffers: plantBufs, targets: [{ format: hdrFormat, writeMask: 0 }], depth: depthState, cullMode: 'none', fs: 'fsCover', constants: { COVER_ONLY: true } }) : null,
      deferWave2 ? Promise.resolve(null) : renderPipeline(device, 'plants cut', [lFrame, this.layout], pCutSrc, pCutDesc),
      renderPipeline(device, 'tree shadows', [lFrame, this.layout], TREE_SHADOWS, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat, blend: darken }], depth: { ...depthState, depthWriteEnabled: false }, cullMode: 'none', topology: 'triangle-strip' }),
      pFarP,
      this.loadGroves(map, hdrFormat, depthState),
    ]);
    return true;
  }
  async loadWave2() {
    const c = this._cutWave2;
    if (!c || this._destroyed) return;
    this._cutWave2 = null;
    const p = await renderPipeline(c.device, 'plants cut', [c.lFrame, c.layout], c.pCutSrc, c.pCutDesc);
    if (!this._destroyed) this.pCut = p;
  }

  // The window has moved: its plants are new (pl: as map.plants). The places are written again (into a bigger
  // buffer when they no longer fit), and each kind takes its new chunks.
  // A large jungle window can contain over 750,000 plants. Prepare its
  // size and lookup tables off the move frame, never editing the live ones.
  prepareReload(pl,until) {
    if(!this.pipeline || !this.pCut || !pl || EDGE_ON)return true;
    if(this._incoming?.pl!==pl){
      this._incoming={pl,work:this._indexPlants(pl),ready:null};
    }
    const job=this._incoming;
    if(job.ready)return true;
    do{
      const step=job.work.next();
      if(step.done){job.ready=step.value;job.work=null;break;}
    }while(performance.now()<until);
    return !!job.ready;
  }
  *_indexPlants(pl){
    const n=pl.data.length/4, step=pl.chunk||64;
    if(!this._spareSizes || this._spareSizes.length<n)this._spareSizes=new Float32Array(Math.ceil(n*1.05));
    const sizes=this._spareSizes, index=new Map();
    // Include dormant kinds too, even when that mesh wasn't loaded.
    for(let a=0;a<n;a+=16384){
      const end=Math.min(a+16384,n);
      for(let i=a;i<end;i++)sizes[i]=pl.data[4*i+2];
      yield;
    }
    let count=0;
    for(const kind of this.kinds){
      const ch=pl.kinds.find(k=>k.name===kind.name)?.chunks;
      const length=ch ? ch.length/4 : 0, grid=new Map();
      const big=new Float32Array(length), small=new Float32Array(length);
      for(let c=0;c<length;c++){
        const a=ch[c*4],end=a+ch[c*4+1];
        let hi=0,lo=1e9;
        if(kind.reach>1000)for(let i=a;i<end;i++){
          const v=sizes[i];
          hi=Math.max(hi,v);if(v>0)lo=Math.min(lo,v);
        }
        big[c]=hi;small[c]=lo<1e9?lo:0;
        grid.set(Math.floor(ch[c*4+2]/step)*100003+Math.floor(ch[c*4+3]/step),c);
        count+=end-a;
        if(count>=8192){count=0;yield;}
      }
      index.set(kind.name,{big,small,grid});
    }
    return {sizes,index};
  }
  reload(pl) {
    if (!this.pipeline || !pl) return;
    const { device } = this.engine;
    this.crowns?.reset(pl.data);
    const extra=this.crowns?16*CROWN_CAP:0;
    if (pl.data.byteLength+extra > this.inst.size) {
      this.inst.destroy();
      this.inst = device.createBuffer({ label: 'plants places', size: Math.ceil(pl.data.byteLength * 1.25 / 16) * 16+extra, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE });
      if (this.facts) this._factGroups();
    }
    if (pl.data.byteLength) device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4;
    for (const k of this.kinds) { const nk = pl.kinds.find(q => q.name === k.name); k.chunks = nk ? nk.chunks : new Float32Array(0); }
    const ready=this._incoming?.pl===pl ? this._incoming.ready : null;
    this._incoming=null;
    if(ready)for(const k of this.kinds){
      const info=ready.index.get(k.name);
      k.big=info.big;k.small=info.small;k.ext=null;
    }
    else this._chunkSizes(pl.data);
    this._pl = pl;
    this.reapplyCuts(ready);
  }

  // The biggest plant in each chunk of each kind (for letting a whole chunk of trees go at once)
  _chunkSizes(data) {
    for (const k of this.kinds) {
      const ch = k.chunks, big = k.big = new Float32Array(ch.length / 4), small = k.small = new Float32Array(ch.length / 4);
      if (k.reach <= 1000) continue;
      // (and, with ?edge=1, the box its trees' crowns fill on the ground, which stands out over the chunk's square
      // wherever a tree grows near its edge: each tree's own reach sideways at its size, 15 % more for girth and
      // lean, and 1 m. For draw()'s "room at the edges")
      for (let c = 0; c < big.length; c++) {
        let m = 0, l = 1e9; const a = ch[c * 4], e = a + ch[c * 4 + 1];
        for (let i = a; i < e; i++) { const z = data[i * 4 + 2]; m = Math.max(m, z); if (z > 0) l = Math.min(l, z); }
        big[c] = m; small[c] = l < 1e9 ? l : 0;
      }
      if (!EDGE_ON) { k.ext = null; continue; }
      const ext = k.ext = new Float32Array(ch.length), wide = (k.wide || 0) * 1.15;
      for (let c = 0; c < big.length; c++) {
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        for (let i = ch[c * 4], e = i + ch[c * 4 + 1]; i < e; i++) {
          const z = data[i * 4 + 2]; if (!(z > 0)) continue;
          const r = wide * z + 1, x = data[i * 4], y = data[i * 4 + 1];
          if (x - r < x0) x0 = x - r; if (x + r > x1) x1 = x + r; if (y - r < z0) z0 = y - r; if (y + r > z1) z1 = y + r;
        }
        ext[c * 4] = x0; ext[c * 4 + 1] = z0; ext[c * 4 + 2] = x1; ext[c * 4 + 3] = z1;
      }
    }
  }

  // Whether the crowns of a chunk of trees reach into the view although its square of ground does not (draw(), "room
  // at the edges"): their own box on the ground (k.ext, _chunkSizes), over the world's whole height, against the
  // view's four side planes as the land's pieces are tested; (sx, sz) stretches it, for the shadows. Asked only for
  // chunks near the eye that the square's test has left out, so it lets in the few that hold such a tree and no others.
  _rim(k, c, sx = 0, sz = 0) {
    const e = k.ext, lod = this.engine.lod, p = lod._planes; if (!e || !p) return false;
    let x0 = e[c * 4], z0 = e[c * 4 + 1], x1 = e[c * 4 + 2], z1 = e[c * 4 + 3]; if (!(x1 >= x0)) return false;
    if (sx < 0) x0 += sx; else x1 += sx;
    if (sz < 0) z0 += sz; else z1 += sz;
    const y0 = lod.yMin, y1 = lod.yMax;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], q = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + q * (q > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }

  // Pass 1 (BEFORE terrain, ZERO alpha-discard -> preserves 100% Adreno 740 hardware LRZ Early-Z for terrain!):
  // Draws all 100% opaque trunks, limbs, solid palm rachises, grass, reeds, aloe, opaque FAR tree shells, and far groves,
  // while queuing alpha-cutout leaf cards, bushes, ferns, and distant TREE_FAR billboards for drawCutout() AFTER terrain.
  //
  // prepare() decides, before the picture's pass is begun; draw() then only hands the solid runs over. In between
  // the engine runs encodeFacts: the fields at the foot of every plant about to be drawn, read once a plant
  // (PLANT_FACTS), which as a pass of its own cannot stand inside the picture's. Each run drawn gets a stretch of
  // rows there (its solid and its cutout draw share it) and is drawn from its first row, not its first place.
  // The solid runs are handed over nearest first (a chunk at a time, by its middle, within NEAR_JOIN m; farther
  // runs of neighbouring chunks are joined, and placed by their first chunk; ?nearfirst=0: all in stored order, joined,
  // as until build 1135). Nothing solid discards, so the depth test takes what a
  // nearer trunk already covers before it is shaded: the same picture, whichever came first.
  prepare(cam, seen, scale = 1, above = 0, parts = null) {
    this._nSolidRuns = 0; this._nFactRuns = 0; this._nFactRows = 0;
    if (!this.pSolid) return;
    const half = this.half, u = this.engine.frameUBO.data;
    const noTrees = parts && parts.trees === false;
    const crowns=this.crowns;
    crowns?.begin();
    const farLo = this._farLo || FAR_PX.lo, farHi = this._farHi || FAR_PX.hi;
    const mpp = Math.max(u[75] * Math.max(u[87], 1), 1e-9);
    const letGo = 7 / ((FAR_ON ? farLo : 2.5) * mpp), letFar = 7 / ((this._farMin || FAR_PX.min) * mpp);
    let draws = 0, tris = 0;
    const so = this._solidRuns, sd = this._solidD; let nso = 0;
    const facts = this.facts, rt = this._runTab; let nr = 0, rows = 0;
    const sr = this._shadowRuns; let ns = 0;
    const note = (k, first, count) => {
      if (k.shadow === undefined || !sr) return;
      if (ns && sr[ns * 3 - 3] === k.shadow && sr[ns * 3 - 2] + sr[ns * 3 - 1] === first) { sr[ns * 3 - 1] += count; return; }
      if (ns * 3 + 3 > sr.length) return;
      sr[ns * 3] = k.shadow; sr[ns * 3 + 1] = first; sr[ns * 3 + 2] = count; ns++;
    };
    const fr = this.pFar ? this._farRuns : null; let nf = 0;
    const noteFar = (k, first, count) => {
      if (k.shadow === undefined || !fr) return;
      if (nf && fr[nf * 3 - 3] === k.shadow && fr[nf * 3 - 2] + fr[nf * 3 - 1] === first) { fr[nf * 3 - 1] += count; return; }
      if (nf * 3 + 3 > fr.length) return;
      fr[nf * 3] = k.shadow; fr[nf * 3 + 1] = first; fr[nf * 3 + 2] = count; nf++;
    };
    const cr = this._cutRuns; let nc = 0;
    // (with the leaf cards left out by the Costs run, a run of nothing else is not handed over at all: no rows)
    const noCards = parts && parts.leafCards === false;
    const emitRun = (run, k, tree, first, count, d2) => {
      if (tree) note(k, first, count);
      if (noCards && !run.opaqueCount) return;
      // (its rows of facts; where the list of runs is full, 4096, the run is not drawn, as a cutout run past its list)
      let at = first;
      if (facts) {
        if (nr >= MAX_FACT_RUNS) return;
        const o = (nr + 1) * 4; rt[o] = first; rt[o + 1] = count; rt[o + 2] = rows; rt[o + 3] = 0; nr++;
        at = rows; rows += count;
      }
      if (run.opaqueCount && nso * 5 + 5 <= so.length) {
        const o = nso * 5; so[o] = run.opaqueCount; so[o + 1] = run.firstIndex; so[o + 2] = run.baseVertex; so[o + 3] = at; so[o + 4] = count; sd[nso] = d2; nso++;
        draws++; tris += (run.opaqueCount / 3) * count;
      }
      // (a cutout run goes on from the last when it is the same mesh and its rows, or places, follow on: the chunks
      // near-first leaves apart are not drawn apart where it gains nothing, for the leaf cards are not sorted)
      if (run.cutoutCount && cr && !noCards) {
        const q = (nc - 1) * 5;
        if (nc && cr[q] === run.cutoutFirst && cr[q + 1] === run.cutoutCount && cr[q + 2] === run.baseVertex && cr[q + 3] + cr[q + 4] === at) cr[q + 4] += count;
        else if (nc * 5 + 5 <= cr.length) {
          cr[nc * 5] = run.cutoutFirst; cr[nc * 5 + 1] = run.cutoutCount; cr[nc * 5 + 2] = run.baseVertex;
          cr[nc * 5 + 3] = at; cr[nc * 5 + 4] = count; nc++;
        }
      }
    };
    // Room at the edges (?edge=1; off otherwise). A chunk is a square of ground, but what grows in it stands out over
    // its edges: a broadleaf's crown 10 m from its foot, a kapok's 16, a shadow at evening several times a tree's
    // height. Tested as the bare square, the crown of a tree in the corner of a chunk that is itself just out of
    // view is missing from the picture's edge and comes in whole as the view turns on: a hole of sky in the forest's
    // wall, then leaves. Measured in the Jungle's thickest forest (tools/tests/edge-crowns.js, build 1133): of 3,101
    // trees within 200 m, 31 are left out at some heading of a whole turn while a point of their crown lies in the
    // picture, each for a few degrees; of the five worst, one shows in the picture at all (372 pixels of 650,160 at
    // its rim), the others are hidden by nearer crowns. With the switch, a chunk of trees near the eye (EDGE_NEAR m)
    // that fails the square's test is asked again with the box its crowns really fill (_rim), and one still out
    // hands over its shadows alone where they may fall into view (the box stretched away from the sun by the tallest
    // tree's shadow, as TREE_SHADOWS lays it: the sun's cotangent, 2.6 at most). That mends 30 of the 31. But a
    // chunk of that forest holds a hundred broadleaves, so its crowns' box is the square and 11.6 m on every side:
    // three or four more chunks are let in at a heading, 350 trees for the one that shows, 6.4 % more triangles in
    // the frame. Not worth it while every tree handed over costs its corners whether it shows or not; it is when
    // trees are let go one by one before their corners are worked (a per-tree pass), or sorted within their chunk.
    const sdx = u[36], sdy = u[37], sdz = u[38], shl = Math.hypot(sdx, sdz);
    const cot = EDGE_ON && sdy > 0.04 && shl > 1e-3 ? Math.min(shl / Math.max(sdy, 0.05), 2.6) : 0;
    const awx = cot ? -sdx / shl : 0, awz = cot ? -sdz / shl : 0;
    const shadowOnly = (k, c, i) => {
      if (!cot || k.shadow === undefined) return;
      const L = k.high * 1.3 * k.big[c] * cot;
      if (this._rim(k, c, awx * L, awz * L)) note(k, k.chunks[i], k.chunks[i + 1]);
    };
    for (const k of this.kinds) {
      const tree = k.reach > 1000; if (tree && noTrees) continue;
      const ch = k.chunks, far = k.reach * (tree ? 1 : scale) + half * 1.42, big = k.big;
      // Retain the mid crown below a climbing camera. Include that height
      // in the conservative far-card test, too. The GPU selects per tree.
      const rise = k.far?.byHeight ? above : 0;
      const midAt = k.far ? k.far.beyond * k.far.beyond - rise*rise : Infinity;
      const split=tree && k.far && crowns;
      const front=split?crowns.front:0, back=split?crowns.back:0;
      const band=split?k.far.beyond*1.07+3+half*1.42:0;
      let run = null, first = 0, count = 0, runD = 0;
      for (let i = 0, c = 0; i < ch.length; i += 4, c++) {
        const dx = ch[i + 2] - cam.x, dz = ch[i + 3] - cam.z, d2 = dx * dx + dz * dz;
        if (d2 + (tree ? 0 : above * above) > far * far) continue;
        const rim = EDGE_ON && tree && big && d2 < EDGE_NEAR * EDGE_NEAR;
        const pad=tree && crowns && big ? k.wide*big[c]*1.15+1 : 0;
        const ext=half+pad;
        if (tree && big && fr) {
          const gF = big[c] * letFar * k.tall + half * 1.42; if (d2 > gF * gF) continue;
          if (!seen(ch[i + 2] - ext, ch[i + 3] - ext, ext * 2) && !(rim && this._rim(k, c))) { if (rim) shadowOnly(k, c, i); continue; }
          if (k.small[c] * 7 * k.tall / ((Math.sqrt(d2) + half * 1.42 + rise) * mpp) < farHi) noteFar(k, ch[i], ch[i + 1]);
          const g = big[c] * letGo * k.tall + half * 1.42;
          if (d2 > g * g) { note(k, ch[i], ch[i + 1]); continue; }
        } else {
          if (tree && big) { const g = big[c] * letGo * k.tall + half * 1.42; if (d2 > g * g) continue; }
          if (!seen(ch[i + 2] - ext, ch[i + 3] - ext, ext * 2) && !(rim && this._rim(k, c))) { if (rim) shadowOnly(k, c, i); continue; }
        }
        if(split && d2+rise*rise<=band*band && ch[i+1]<=crowns.back-crowns.front){
          note(k,ch[i],ch[i+1]); // Off-screen trees can still cast shadows.
          crowns.add(ch[i],ch[i+1],cam,rise,k.far.beyond,k.wide*1.15,seen);
          continue;
        }
        const m = d2 > midAt ? k.far : k;
        if (count && m === run && ch[i] === first + count && (!NEAR_ON || (d2 > NEAR_JOIN * NEAR_JOIN && runD > NEAR_JOIN * NEAR_JOIN))) count += ch[i + 1];
        else {
          if (count) emitRun(run, k, tree, first, count, runD);
          run = m; first = ch[i]; count = ch[i + 1]; runD = d2;
        }
      }
      if (count) emitRun(run, k, tree, first, count, runD);
      if(split){
        if(crowns.front>front)emitRun(k,k,false,this.count+front,crowns.front-front,0);
        if(crowns.back<back)emitRun(k.far,k,false,this.count+crowns.back,back-crowns.back,band*band);
      }
    }
    crowns?.upload(this.engine.device.queue,this.inst,this.count);
    this._nCutRuns = nc; this._nFarRuns = nf; this._nShadowRuns = ns; this._nSolidRuns = nso;
    this.draws = draws; this.tris = tris;
    const ord = this._solidOrder;
    for (let j = 0; j < nso; j++) ord[j] = j;
    if (NEAR_ON && nso > 1) ord.subarray(0, nso).sort((a, b) => sd[a] - sd[b] || a - b);
    if (facts) {
      this._nFactRuns = nr; this._nFactRows = rows;
      if (rows) {
        this._factRoom(rows);
        rt[0] = nr; rt[1] = rows; rt[2] = 0; rt[3] = 0;
        this.engine.device.queue.writeBuffer(this.runBuf, 0, rt, 0, (nr + 1) * 4);
      }
    }
  }

  // The plants' facts for this frame (PLANT_FACTS), as a compute pass of its own before the picture's.
  // desc: a function that gives the pass's stopwatch, asked only when the pass is really run.
  encodeFacts(enc, desc) {
    if (!this.facts || !this._nFactRows) return false;
    const sim = this.engine.sim, cp = enc.beginComputePass(desc ? desc() : undefined);
    cp.setPipeline(this.pFacts); cp.setBindGroup(0, this.factFrameGroup); cp.setBindGroup(1, this.factGroups[sim.schedule * Sim.CYCLE + sim.phase]);
    cp.dispatchWorkgroups(Math.ceil(this._nFactRows / 64)); cp.end();
    return true;
  }

  // Room for so many rows of facts (doubling: a frame draws a few thousand plants, ten at most)
  _factRoom(rows) {
    if (this.factBuf && rows <= this.factRows) return;
    let cap = this.factRows || 8192; while (cap < rows) cap *= 2;
    if (this.factBuf) this.factBuf.destroy();
    this.factBuf = this.engine.device.createBuffer({ label: 'plant facts', size: cap * FACT_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX });
    this.factRows = cap; this._factGroups();
  }
  _factGroups() {
    const { device } = this.engine; this.factGroups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.factGroups.push(bindGroup(device, `plant facts ${k}.${c}`, this.factLayout,
      [...this._factViews(c, k), this.inst, this.runBuf, this.factBuf]));
  }

  // The solid runs prepare() chose, then the far groves.
  draw(pass, cam, seen, parts = null) {
    if (!this.pSolid) return;
    const sim = this.engine.sim, n = this._nSolidRuns;
    pass.setPipeline(this.pSolid); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.facts ? this.factBuf : this.inst); pass.setIndexBuffer(this.ib, 'uint16');
    const so = this._solidRuns, ord = this._solidOrder;
    for (let j = 0; j < n; j++) { const o = ord[j] * 5; pass.drawIndexed(so[o], so[o + 4], so[o + 1], so[o + 2], so[o + 3]); }
    if (!(parts && parts.groves === false)) this.drawGroves(pass, cam, seen);
  }

  // Pass 2 (AFTER terrain + shadows, BEFORE sky): draws alpha-cutout leaf cards, bushes, ferns, vines, and TREE_FAR
  // billboards with full hardware Early-Z rejection against hills, ridges, trunks, houses, and terrain!
  // (parts.leafCards, parts.farTrees === false: the Costs run leaves one of the two out to weigh it, benchscript.js)
  drawCutout(pass, c, parts) {
    const sim = this.engine.sim;
    let draws = 0, tris = 0;
    const nc = parts && parts.leafCards === false ? 0 : this._nCutRuns;
    if (this.pipeline && nc) {
      const cr = this._cutRuns;
      pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
      pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.facts ? this.factBuf : this.inst); pass.setIndexBuffer(this.ib, 'uint16');
      // (with cover: first the nearest leaf's depth, then its colour, plantsCover)
      for (const p of this.pCover ? [this.pCover, this.pipeline] : [this.pipeline]) {
        pass.setPipeline(p);
        for (let i = 0; i < nc; i++) {
          const o = i * 5;
          pass.drawIndexed(cr[o + 1], cr[o + 4], cr[o], cr[o + 2], cr[o + 3]);
          draws++; tris += (cr[o + 1] / 3) * cr[o + 4];
        }
      }
    }
    let farTrees = 0;
    const nf = parts && parts.farTrees === false ? 0 : this._nFarRuns;
    if (this.pFar && nf) {
      const fr = this._farRuns;
      pass.setPipeline(this.pFar); pass.setBindGroup(1, this.farGroups[sim.schedule * Sim.CYCLE + sim.phase]); pass.setVertexBuffer(0, this.inst);
      for (let i = 0; i < nf; i++) { pass.draw(4, fr[i * 3 + 2], fr[i * 3] * 4, fr[i * 3 + 1]); farTrees += fr[i * 3 + 2]; }
      draws += nf; tris += farTrees * 2;
    }
    this.farTrees = farTrees;
    if (c) { c.draws += draws; c.tris += tris; }
  }

  // The trees' shadows (after the land, before the sky): one quad per tree drawn this frame, kind by kind (the first
  // vertex picks the kind's shape: 6 x its number in TREE_SHADOWS' table).
  drawShadows(pass, c) {
    const n = this._nShadowRuns; if (!this.pShadow || !n) return;
    const sim = this.engine.sim, sr = this._shadowRuns;
    pass.setPipeline(this.pShadow); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.inst);
    let trees = 0;
    for (let i = 0; i < n; i++) { pass.draw(4, sr[i * 3 + 2], sr[i * 3] * 4, sr[i * 3 + 1]); trees += sr[i * 3 + 2]; }
    c.draws += n; c.tris += trees * 2; this.shadowTrees = trees;
  }

  destroy() { this._destroyed = true; this._cutWave2 = null; this.vb?.destroy(); this.ib?.destroy(); this.inst?.destroy(); this.groves?.inst.destroy(); this.groves?.ib.destroy(); this.cutBuf?.destroy(); this.factBuf?.destroy(); this.runBuf?.destroy(); }

  // ---------------------------------------------------------------------------------------------------------------
  // Trees the Sword cut (see PLANTS_CUT). Made once at load: the size shadow (a copy of the places, where cut ones are
  // given size 0 and uploaded a chunk's changed range at a time), the queue of hits waiting their turn (at most 256 are
  // taken a frame), the cut trees (each two pieces), the stumps left when the pool was full, the hidden small plants.
  _loadCuts(pl) {
    const { device } = this.engine;
    this.cutBuf = device.createBuffer({ label: 'plants cut', size: (MAX_CUT_TREES * 2 + MAX_STUMPS + 1) * PIECE * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this._stage = new Float32Array((MAX_CUT_TREES * 2 + MAX_STUMPS + 1) * PIECE);
    this.cutTreesList = []; for (let i = 0; i < MAX_CUT_TREES; i++) this.cutTreesList.push(newCutTree());
    this._stumpAbs = new Float64Array(MAX_STUMPS * 2); this._stumpRow = new Float32Array(MAX_STUMPS * PIECE); this._stumpKi = new Int16Array(MAX_STUMPS); this._stumpI = new Int32Array(MAX_STUMPS);
    this._stumpT = new Float32Array(MAX_STUMPS * 2); this.nStumps = 0; this._stumpHead = 0; this._stumpSize = new Float32Array(MAX_STUMPS); this._stumpSize0 = new Float32Array(MAX_STUMPS);
    this._hidAbs = new Float64Array(MAX_HIDDEN * 2); this._hidKi = new Int16Array(MAX_HIDDEN); this._hidI = new Int32Array(MAX_HIDDEN); this._hidT = new Float32Array(MAX_HIDDEN * 2);
    this.nHidden = 0; this._hidHead = 0; this._hidSize = new Float32Array(MAX_HIDDEN);
    this._queue = new Float32Array(QUEUE * Q); this._qHead = 0; this._qN = 0;
    this._scans = []; for (let i = 0; i < 16; i++) this._scans.push({ ev: new Float32Array(EV), ki: 0, c: 0, on: false, wx: 0, wz: 0, i: -1 }); this._scanHead = 0;
    this._first = new Int32Array(32); this._countK = new Int32Array(32); this._nPieces = 0;
    this._firstS = new Int32Array(32); this._countS = new Int32Array(32); this._firstF = new Int32Array(32); this._countF = new Int32Array(32); this._nStumpRows = 0; this._stumpsDirty = false; this._treeHead = 0;
    this._pl3 = new Float64Array(4); this._pl4 = new Float64Array(4); this._serial = 0; this._clock = 0; this._last = 0; this._stageDirty = true; this._wp0 = NaN; this._wp1 = NaN;
    this.cutStats = { hits: 0, hidden: 0, uploads: 0, queued: 0, restored: 0 };
    this._pl = pl;
    this._shadow(pl);
  }
  // the places as drawn (sizes zeroed where cut), each kind's chunks by where they are, and which ranges to upload
  _shadow(pl,ready) {
    // (the places themselves carry the zeroes, so that the Sword's aim (sword.aimAt) passes through cut trunks; the
    // sizes as the map has them are kept aside, for standing them up again)
    this._data = pl.data; const n4 = pl.data.length >> 2;
    if(ready){
      this._spareSizes=this._size0;this._size0=ready.sizes;
    }else{
      if (!this._size0 || this._size0.length < n4) this._size0 = new Float32Array(n4);
      for (let i = 0; i < n4; i++) this._size0[i] = pl.data[i * 4 + 2];
    }
    // (which places have their map size kept by _keep: none yet, in these new places)
    if (!this._keptAt || this._keptAt.length < n4) this._keptAt = new Uint32Array(n4); else this._keptAt.fill(0);
    if (!this._kept) this._kept = [];
    let n = 0; for (const k of this.kinds) { k.chunkBase = n; n += k.chunks.length / 4; }
    this._dirtyLo = new Int32Array(n).fill(-1); this._dirtyHi = new Int32Array(n); this._dirtyList = new Int32Array(n); this._nDirty = 0;
    this._chunkStep = pl.chunk || 64;
    for (const k of this.kinds) {
      if(ready){k.grid=ready.index.get(k.name).grid;continue;}
      const m = k.grid = new Map(), ch = k.chunks, st = this._chunkStep;
      for (let c = 0; c < ch.length / 4; c++) m.set(Math.floor(ch[c * 4 + 2] / st) * 100003 + Math.floor(ch[c * 4 + 3] / st), c);
    }
  }
  _dirty(ki, c, i) {
    const id = this.kinds[ki].chunkBase + c;
    if (this._dirtyLo[id] < 0) { this._dirtyLo[id] = i; this._dirtyHi[id] = i; this._dirtyList[this._nDirty++] = id; }
    else { if (i < this._dirtyLo[id]) this._dirtyLo[id] = i; if (i > this._dirtyHi[id]) this._dirtyHi[id] = i; }
  }
  _setSize(ki, c, i, size) {
    if (i < 0 || i * 4 + 2 >= this._data.length) return; this._data[i * 4 + 2] = size; this._dirty(ki, c, i);
    // (a chunk's smallest tree, for the trees from afar: one growing back or made smaller must not fall between them)
    const sm = this.kinds[ki] && this.kinds[ki].small; if (sm && size > 0 && c >= 0 && c < sm.length && size < sm[c]) sm[c] = size;
  }
  // the chunk of kind ki holding window point (x, z), or -1
  _chunkAt(ki, x, z) { const k = this.kinds[ki], st = this._chunkStep, c = k.grid ? k.grid.get(Math.floor(x / st) * 100003 + Math.floor(z / st)) : undefined; return c === undefined ? -1 : c; }
  // the instance of kind ki at window point (x, z) (within 0.5 m), or -1; its chunk in this._foundC
  _find(ki, x, z) {
    const k = this.kinds[ki], ch = k.chunks, D = this._pl ? this._pl.data : this._data;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this._chunkAt(ki, x + dx * 0.5, z + dz * 0.5); if (c < 0) continue;
      const a = ch[c * 4], e = a + ch[c * 4 + 1];
      for (let i = a; i < e; i++) { const ex = D[i * 4] - x, ez = D[i * 4 + 1] - z; if (ex * ex + ez * ez < 0.25) { this._foundC = c; return i; } }
    }
    return -1;
  }

  // Once a frame, before drawing (sword-ground's hook): the Sword's events this frame find the trees and small plants
  // they cut; queued hits are taken (256 a frame); pieces fall; changed chunks are uploaded.
  cutTrees(sword, map, step, searchOnly) {
    if (!this.pCut || !this._data) return;
    this._sw = sword || null;
    // (the game's time, as the engine counts it frame by frame; a test may give the step itself)
    const now = this.engine.time || 0, dt = step !== undefined ? step : Math.min(0.1, Math.max(0, now - this._last)); this._last = now;
    if (sword) {
      const ev = sword.events, n = Math.min(sword.nEvents | 0, ev ? (ev.length / EV) | 0 : 0);
      for (let k = 0; k < n; k++) {
        const o = k * EV, type = ev[o + V_TYPE];
        if (type !== E_CUT && type !== E_THING) continue;
        if (type === E_CUT && ((ev[o + V_FLAGS] | 0) & F_PENDING)) continue;
        this._knockPieces(ev, k);
        // (the search for what it cut is spread over frames: a copy of the event, scanned a few thousand plants a frame)
        const S = this._scans[this._scanHead]; this._scanHead = (this._scanHead + 1) % this._scans.length;
        for (let j = 0; j < EV; j++) S.ev[j] = ev[o + j];
        S.ki = 0; S.c = 0; S.i = -1; S.on = true; S.wx = (this.engine.worldPos || [0, 0])[0]; S.wz = (this.engine.worldPos || [0, 0])[1];
      }
    }
    // (behind the loading screen, while the Sword warms up: the search run once on a stroke that can cut nothing, its
    // top far under the land, so that the first real stroke finds the code ready rather than slow and cold)
    if (sword && sword.warm > 0 && !this._searchWarm) {
      this._searchWarm = true;
      const S = this._warmScan || (this._warmScan = { ev: new Float32Array(EV), ki: 0, c: 0, on: true, wx: 0, wz: 0, i: -1 }), e = S.ev, M = map.size || 2048;
      e.fill(0); e[V_TYPE] = E_CUT; e[V_X0] = 0; e[V_Z0] = 0; e[V_X1] = M; e[V_Z1] = M; e[V_HALF] = 1; e[V_Y] = -1e6;
      const wp = this.engine.worldPos; S.wx = wp ? wp[0] : 0; S.wz = wp ? wp[1] : 0; S.ki = 0; S.c = 0; S.i = -1; S.on = true;
      this._deadline = performance.now() + 50; this._work = 1e9;
      this._findHits(S, map, 1e9); this._knockPieces(e, 0); S.on = false;
    }
    this._scan(map);
    if (searchOnly) return;                 // (tests: only the search, so that hits wait in the queue)
    this._takeQueue(map);
    if (sword) this._comeBack(sword, dt);
    this._regrowTick(dt);
    if (sword) this._giantTick(sword, dt);
    this._fall(sword, dt, map);
    // (one writeBuffer per changed chunk)
    const D = this._data, q = this.engine.device.queue;
    for (let j = 0; j < this._nDirty; j++) {
      const id = this._dirtyList[j], lo = this._dirtyLo[id], hi = this._dirtyHi[id];
      q.writeBuffer(this.inst, lo * 16, D, lo * 4, (hi - lo + 1) * 4); this._dirtyLo[id] = -1; this.cutStats.uploads++;
    }
    this._nDirty = 0;
    this._stageCuts(sword);
  }
  // how far the event's shape is from (x, z), less its half-width (m)
  _away(ev, k, x, z) {
    const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
    if (type === E_CUT && (kind === K_LEVEL || kind === 2)) return hypP(x - ev[o + V_X0], z - ev[o + V_Z0]) - ev[o + V_HALF];
    const ax = ev[o + V_X0], az = ev[o + V_Z0], dx = ev[o + V_X1] - ax, dz = ev[o + V_Z1] - az, L2 = dx * dx + dz * dz, ends = type === E_THING ? 0 : endsOf(ev[o + V_FLAGS]);
    let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
    if (ends === 0) t = Math.max(0, Math.min(1, t)); else if (ends === 2) t = Math.max(t, 0);
    return hypP(ax + dx * t - x, az + dz * t - z) - (type === E_THING ? ev[o + V_REACH] : ev[o + V_HALF]);
  }
  // the events' searches, oldest first, SCAN_A_FRAME plants (and chunks passed over) a frame
  _scan(map) {
    const wp = this.engine.worldPos || [0, 0];
    this._deadline = performance.now() + SEARCH_MS; this._work = SEARCH_MOST;
    for (let n = 0; n < this._scans.length; n++) {
      const S = this._scans[(this._scanHead + n) % this._scans.length]; if (!S.on) continue;
      // (the window moved since it began: its event moves with it, and it starts over on the new places; what it
      // already found is in the queue, which keeps world places)
      if (S.wx !== wp[0] || S.wz !== wp[1]) {
        const dx = wp[0] - S.wx, dz = wp[1] - S.wz, e = S.ev;
        e[V_X0] -= dx; e[V_Z0] -= dz; e[V_X1] -= dx; e[V_Z1] -= dz; e[12] -= dx; e[14] -= dz;
        S.wx = wp[0]; S.wz = wp[1]; S.ki = 0; S.c = 0; S.i = -1;
      }
      if (this._findHits(S, map, 1e9) <= 0) return;
    }
  }
  // goes on with the search S from where it stopped; returns the budget left (S.on false once done)
  _findHits(S, map, budget) {
    const ev = S.ev, k = 0, o = 0, type = ev[V_TYPE], kind = ev[V_KIND], half = ev[V_HALF], level = type === E_CUT && kind === K_LEVEL;
    const bushes = type === E_CUT && !level && half >= 0.6, D = this._data, reach = this.half * 1.42 + 12, Qu = this._queue;
    for (let ki = S.ki; ki < this.kinds.length; ki++, S.c = 0) {
      S.ki = ki;
      const K = this.kinds[ki], tree = K.reach > 1000; if (!tree && !bushes) continue;
      const ch = K.chunks;
      for (let c = S.c; c < ch.length / 4; c++) {
        if (--this._work <= 0 || performance.now() > this._deadline) { S.c = c; return 0; }
        if (this._away(ev, k, ch[c * 4 + 2], ch[c * 4 + 3]) > reach) continue;
        const a = ch[c * 4], e = a + ch[c * 4 + 1];
        // (a big chunk of small plants is searched in parts: S.i is where it stopped)
        if (S.i < a || S.i > e) S.i = a;
        for (let i = S.i; i < e; i++) {
          if (--this._work <= 0 || (((i - a) & 31) === 31 && performance.now() > this._deadline)) { S.c = c; S.i = i; return 0; }
          const size = D[i * 4 + 2]; if (size <= 0) continue;
          const x = D[i * 4], z = D[i * 4 + 1];
          if (tree) {
            const g = map.solidAt(x, z);
            if (!eventHits(ev, k, x, g, g + 6 * size, z, 0.12 * size)) continue;
            if (level && g >= ev[o + V_Y] - 0.05) continue;     // (wholly above a level cut: it rides the planed ground down)
          } else {
            const g = map.solidAt(x, z);
            if (!eventHits(ev, k, x, g, g + 1, z, 0)) continue;
          }
          if (this._qN >= QUEUE) { S.on = false; return budget; }
          const j = ((this._qHead + this._qN++) % QUEUE) * Q;
          Qu[j] = ki; Qu[j + 1] = i; Qu[j + 2] = tree ? 0 : 1; Qu[j + 3] = c; Qu[j + 12] = x + S.wx; Qu[j + 13] = z + S.wz;
          if (tree) {
            const g = map.solidAt(x, z), pl = this._pl3;
            eventPlane(ev, k, x, g + 1.2, z, D[i * 4 + 3], pl);
            // (the plane must cross the trunk: through it, as it was, where it passes beside it)
            const dc = pl[0] * x + pl[1] * (g + 1.2) + pl[2] * z + pl[3];
            if (Math.abs(pl[1]) < 0.7 && Math.abs(dc) > 0.15 * size) pl[3] -= dc;
            Qu[j + 4] = pl[0]; Qu[j + 5] = pl[1]; Qu[j + 6] = pl[2]; Qu[j + 7] = pl[3] + pl[0] * x + pl[1] * g + pl[2] * z;   // (the tree's frame: from its foot)
            let dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
            if (level) { const an = Math.atan2(z - ev[o + V_Z0], x - ev[o + V_X0]), sg = ev[o + V_A1] < 0 ? -1 : 1; dx = -Math.sin(an) * sg; dz = Math.cos(an) * sg; }
            const l = hypP(dx, dz) || 1; Qu[j + 8] = dx / l; Qu[j + 9] = dz / l; Qu[j + 10] = ev[o + V_DELAY]; Qu[j + 11] = g;
          }
          this.cutStats.queued++;
        }
        S.i = -1;
      }
    }
    S.on = false;
    return budget;
  }
  // queued hits, at most NEW_A_FRAME a frame
  _takeQueue(map) {
    const Qu = this._queue, D = this._data, wp = this.engine.worldPos || [0, 0];
    let taken = 0; const until = performance.now() + TAKE_MS;
    while (this._qN > 0 && taken < Math.min(NEW_A_FRAME, TAKE_MOST) && performance.now() < until) {
      const j = this._qHead * Q; this._qHead = (this._qHead + 1) % QUEUE; this._qN--;
      const ki = Qu[j]; let i = Qu[j + 1], c = Qu[j + 3];
      // (found before the window moved: found again by its place in the world)
      const qx = Qu[j + 12] - wp[0], qz = Qu[j + 13] - wp[1];
      if (i * 4 + 2 >= D.length || Math.abs(D[i * 4] - qx) > 0.05 || Math.abs(D[i * 4 + 1] - qz) > 0.05) { i = this._find(ki, qx, qz); if (i < 0) continue; c = this._foundC; }
      if (D[i * 4 + 2] <= 0) continue;
      taken++;
      const x = D[i * 4], z = D[i * 4 + 1], size = D[i * 4 + 2];
      if (Qu[j + 2] === 1) {
        // a small plant in a slot: hidden
        const h = this._hidHead; this._hidHead = (h + 1) % MAX_HIDDEN;
        if (this.nHidden < MAX_HIDDEN) this.nHidden++;            // (full: the oldest is forgotten, and stays hidden)
        this._hidAbs[h * 2] = x + wp[0]; this._hidAbs[h * 2 + 1] = z + wp[1]; this._hidKi[h] = ki; this._hidI[h] = i; this._hidT[h * 2] = 0; this._hidT[h * 2 + 1] = 0; this._hidSize[h] = size;
        this._setSize(ki, c, i, 0); this.cutStats.hidden++;
        continue;
      }
      const T = this._takeTree();
      // (every cut tree still falling: this hit waits in the queue for one to come to rest)
      if (!T) { this._qHead = (this._qHead + QUEUE - 1) % QUEUE; this._qN++; taken--; break; }
      T.on = true; T.born = ++this._serial; T.ki = ki; T.i = i; T.ax = x + wp[0]; T.az = z + wp[1]; T.y = Qu[j + 11]; T.size = size; T.own = D[i * 4 + 3];
      T.size0 = this._size0[i] || size;            // (as the map made it: a giant is cut as a giant, and stands again as itself)
      const can0 = map.soil && map.inside(x, z) ? map._bilinear(map.soil, x, z, 4, 3) : 1;
      T.alive = can0 >= 0.034 ? 1 : Math.min(1, Math.max(0.2, can0 * 3.5));
      let nx = Qu[j + 4], ny = Qu[j + 5], nz = Qu[j + 6], d = Qu[j + 7];
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; d = -d; }          // (the top on the side the normal points to)
      T.pl[0] = nx; T.pl[1] = ny; T.pl[2] = nz; T.pl[3] = d; T.pl2[0].fill(0); T.pl2[1].fill(0);
      T.t = 0; T.delay = 0.25 + Qu[j + 10]; T.mask = 3; T.rw = 0; T.bl = 0; T.still = false;
      for (let p = 0; p < 2; p++) { T.tx[p] = 0; T.tz[p] = 0; T.kt[p] = -1; T.drop[p] = 0; T.vx[p] = 0; T.vy[p] = 0; T.vz[p] = 0; }
      const r = 0.16 * size;
      if (ny <= 0.3) {
        // upright: both halves fall away from the plane, each about its own foot edge
        const l = hypP(nx, nz) || 1;
        T.fa[0] = Math.atan2(nx / l, -nz / l); T.fa[1] = Math.atan2(-nx / l, nz / l); T.yp[0] = 0; T.yp[1] = 0; T.falls[0] = 1; T.falls[1] = 1;
      } else {
        // level or tilted: the stump stands; the top falls along the stroke (down the cut where it is tilted)
        let fx = Qu[j + 8], fz = Qu[j + 9];
        if (ny < 0.7) { const l = hypP(nx, nz) || 1; fx = nx / l; fz = nz / l; }
        T.fa[1] = Math.atan2(-fx, fz); T.fa[0] = 0; T.falls[0] = 0; T.falls[1] = 1; T.yp[0] = 0;
        const px = fx * r, pz = fz * r; T.yp[1] = -(nx * px + nz * pz + d) / ny;
      }
      this._setSize(ki, c, i, 0); this.cutStats.hits++;
    }
    if (taken) this._stageDirty = true;
  }
  _takeTree() {
    // (given out in turn: the next free one after the last, or, all taken, the one given out longest ago)
    const L = this.cutTreesList;
    for (let k = 0; k < L.length; k++) { const j = (this._treeHead + k) % L.length; if (!L[j].on) { this._treeHead = (j + 1) % L.length; return L[j]; } }
    // (the pool is full: the oldest goes once it has come to rest; its first piece, a stump or a lying half where it
    // fell, joins the stumps, and its top goes. Until then none is taken.)
    const best = L[this._treeHead];
    if (!this._resting(best)) return null;
    this._treeHead = (this._treeHead + 1) % L.length;
    if (best.mask & 1) this._addStump(best);
    best.on = false;
    return best;
  }
  _resting(T) { return T.still || (T.t >= T.delay + FALL_T + 0.1 && !(T.kt[0] >= 0 && T.kt[0] < 0.4) && !(T.kt[1] >= 0 && T.kt[1] < 0.4)); }
  _addStump(T) {
    const s = this._stumpHead; this._stumpHead = (s + 1) % MAX_STUMPS;
    if (this.nStumps < MAX_STUMPS) this.nStumps++;              // (full: the oldest stump's row goes; its tree stays cut)
    this._stumpAbs[s * 2] = T.ax; this._stumpAbs[s * 2 + 1] = T.az; this._stumpKi[s] = T.ki; this._stumpI[s] = T.i; this._stumpT[s * 2] = 0; this._stumpT[s * 2 + 1] = 0; this._stumpSize[s] = T.size; this._stumpSize0[s] = T.size0 || T.size;
    this._rowOf(T, 0, this._stumpRow, s * PIECE, 0, 0);
    this._stumpsDirty = true;
  }
  // a piece's row (window x, z as given)
  _rowOf(T, p, R, o, x, z) {
    R[o] = x; R[o + 1] = z; R[o + 2] = T.size; R[o + 3] = T.own;
    const sg = p === 0 ? 1 : -1;
    R[o + 4] = T.pl[0] * sg; R[o + 5] = T.pl[1] * sg; R[o + 6] = T.pl[2] * sg; R[o + 7] = T.pl[3] * sg;
    const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
    R[o + 8] = T.fa[p]; R[o + 9] = th; R[o + 10] = T.yp[p]; R[o + 11] = T.drop[p];
    const P2 = T.pl2[p]; R[o + 12] = P2[0]; R[o + 13] = P2[1]; R[o + 14] = P2[2]; R[o + 15] = P2[3];
    const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, k = e * e * (3 - 2 * e);
    R[o + 16] = T.alive; R[o + 17] = T.tx[p] + T.kx[p] * k; R[o + 18] = T.tz[p] + T.kz[p] * k; R[o + 19] = 0;
  }
  // Explosions, craters and shockwaves physically uproot and topple standing trees outward
  // instead of silently erasing them in the ground mask.
  uprootAt(x, z, r, force, dirX = 0, dirZ = 0, map = null) {
    if (!this.pCut || !this._data || !(r > 0) || !(force > 0)) return 0;
    const D = this._data, st = this._chunkStep || 128, wp = this.engine.worldPos || [0, 0];
    const rad = Math.min(28, r * 1.12), rad2 = rad * rad;
    let felled = 0; const MAX_PER_BLAST = 14;
    for (let ki = 0; ki < this.kinds.length && felled < MAX_PER_BLAST; ki++) {
      const K = this.kinds[ki]; if (K.reach <= 1000) continue;
      const ch = K.chunks;
      for (let cz = Math.floor((z - rad) / st); cz <= Math.floor((z + rad) / st) && felled < MAX_PER_BLAST; cz++) {
        for (let cx = Math.floor((x - rad) / st); cx <= Math.floor((x + rad) / st) && felled < MAX_PER_BLAST; cx++) {
          const c = this._chunkAt(ki, cx * st + 1, cz * st + 1); if (c < 0) continue;
          const a = ch[c * 4], e = a + ch[c * 4 + 1];
          for (let i = a; i < e && felled < MAX_PER_BLAST; i++) {
            const size = D[i * 4 + 2]; if (size <= 0) continue;
            const tx = D[i * 4], tz = D[i * 4 + 1];
            const rx = tx - x, rz = tz - z, d2 = rx * rx + rz * rz;
            if (d2 > rad2) continue;
            const T = this._takeTree(); if (!T) { felled = MAX_PER_BLAST; break; }
            const d = Math.sqrt(d2);
            let fx = d > 0.2 ? rx / d : Math.cos(D[i * 4 + 3] * 6.283);
            let fz = d > 0.2 ? rz / d : Math.sin(D[i * 4 + 3] * 6.283);
            const dl = hypP(dirX, dirZ);
            if (dl > 0.5) { fx = fx * 0.65 + (dirX / dl) * 0.35; fz = fz * 0.65 + (dirZ / dl) * 0.35; const fl = hypP(fx, fz) || 1; fx /= fl; fz /= fl; }
            T.on = true; T.born = ++this._serial; T.ki = ki; T.i = i;
            T.ax = tx + wp[0]; T.az = tz + wp[1];
            T.y = map ? map.solidAt(tx, tz) : 0;
            T.size = size; T.size0 = this._size0[i] || size; T.own = D[i * 4 + 3];
            const can0 = map?.soil && map.inside(tx, tz) ? map._bilinear(map.soil, tx, tz, 4, 3) : 1;
            T.alive = can0 >= 0.034 ? 1 : Math.min(1, Math.max(0.2, can0 * 3.5));
            // Keep the whole tree (root to canopy) as piece 1, toppling radially outward.
            T.pl[0] = 0; T.pl[1] = 1; T.pl[2] = 0; T.pl[3] = -0.02;
            T.pl2[0].fill(0); T.pl2[1].fill(0);
            T.t = 0; T.delay = Math.min(0.18, (d / Math.max(rad, 1)) * 0.14);
            T.mask = 2; T.rw = 0; T.bl = 0; T.still = false;
            for (let p = 0; p < 2; p++) { T.tx[p] = 0; T.tz[p] = 0; T.kt[p] = -1; T.kx[p] = 0; T.kz[p] = 0; T.drop[p] = 0; T.vx[p] = 0; T.vy[p] = 0; T.vz[p] = 0; }
            T.fa[0] = 0; T.fa[1] = Math.atan2(-fx, fz);
            T.yp[0] = 0; T.yp[1] = 0.12;
            T.falls[0] = 0; T.falls[1] = 1;
            const kick = Math.min(9, (1.8 + 4.5 * force) * (1 - 0.55 * (d / Math.max(rad, 1))));
            T.vx[1] = fx * kick; T.vz[1] = fz * kick; T.vy[1] = Math.min(6.5, 1.8 + 3.2 * force);
            this._setSize(ki, c, i, 0);
            this.cutStats.hits++; felled++;
          }
        }
      }
    }
    if (felled > 0) this._stageDirty = true;
    return felled;
  }
  // pieces fall (by the time where they are), and active tornadoes, gravity gathers,
  // shockwaves and black holes can loft, spin and hurl felled trunks through the air!
  _fall(sw, dt, map) {
    let bent = false, forceOn = false;
    const pw = sw && sw.powers, b = pw && pw.b;
    if (b) for (let k = 0; k < 8; k++) {
      const kd = b[k * 12 + 3], s = b[k * 12 + 6];
      if (s <= 0) continue;
      if (kd === 16) bent = true;
      if ((kd === 1 && s > 24) || kd === 4 || kd === 15) forceOn = true;
    }
    const hole = pw && pw.hole && pw.hole.on ? pw.hole : null;
    if (hole) forceOn = true;
    const wp = this.engine.worldPos || this._wp00 || (this._wp00 = new Float64Array(2));
    for (const T of this.cutTreesList) {
      if (!T.on) continue;
      if (T.still && !forceOn) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      const sc = bent ? Math.max(0, Math.min(12, sw.timeAt(x, z).scale)) : 1, d = dt * sc;
      if (d <= 1e-5) continue;
      const before = T.t; T.t += d;
      let moving = false;
      for (let p = 0; p < 2; p++) {
        if (!(T.mask & (1 << p))) continue;
        if (T.falls[p]) {
          const u = Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2));
          if (u < 1 || T.t - d < T.delay + FALL_T) moving = true;
          const cx = x + T.tx[p], cz = z + T.tz[p];
          const baseWant = Math.max(0, T.yp[p] - 0.35 * T.size) * Math.min(1, Math.max(0, (u - 0.6) / 0.4));
          const groundShift = map && map.inside(cx, cz) ? Math.max(-4, Math.min(20, T.y - map.solidAt(cx, cz))) : 0;
          const restDrop = baseWant + groundShift;
          // Active Tornadoes, Gravity Gather/Lift, Shockwaves & Black Hole loft/hurl felled trunks!
          if (forceOn && u > 0.15) {
            if (b) for (let k = 0; k < 8; k++) {
              const o = k * 12, kd = b[o + 3], s = b[o + 6], rad = b[o + 2];
              if (s <= 0 || rad <= 0) continue;
              const rx = b[o] - cx, rz = b[o + 1] - cz, dist = hypP(rx, rz);
              if (dist >= rad) continue;
              const f = 1 - dist / rad;
              if (kd === 1 && s > 24) {
                const whirl = b[o + 7] > 0.5;
                const inv = dist > 0.2 ? 1 / dist : 0;
                const gain = d * f * Math.min(34, s) * 0.42;
                if (whirl) {
                  T.vx[p] += (rx * inv * 0.45 + rz * inv) * gain;
                  T.vz[p] += (rz * inv * 0.45 - rx * inv) * gain;
                  T.vy[p] += gain * 0.55;
                  T.fa[p] += d * f * 2.4;
                } else {
                  T.vx[p] += b[o + 4] * gain; T.vz[p] += b[o + 5] * gain;
                  if (s > 36) T.vy[p] += gain * 0.22;
                }
                moving = true;
              } else if (kd === 4) {
                const mode = Math.round(b[o + 7]), gain = d * f * Math.min(34, Math.abs(s));
                if (mode === 2) {
                  const inv = dist > 0.2 ? 1 / dist : 0;
                  T.vx[p] += rx * inv * gain * 0.55; T.vz[p] += rz * inv * gain * 0.55;
                  T.vy[p] += gain * 0.45; T.fa[p] += d * f * 1.4;
                  moving = true;
                } else if (mode === 0) {
                  T.vy[p] += gain * 0.6; moving = true;
                }
              } else if (kd === 15) {
                const band = 1 - Math.abs(dist - b[o + 7]) / Math.max(2, 0.14 * rad);
                if (band > 0) {
                  const inv = dist > 0.2 ? 1 / dist : 0, blast = d * band * s * 24;
                  T.vx[p] -= rx * inv * blast; T.vz[p] -= rz * inv * blast; T.vy[p] += blast * 0.45;
                  moving = true;
                }
              }
            }
            if (hole && hole.reach > 0) {
              const rx = hole.x - cx, rz = hole.z - cz, dist = hypP(rx, rz);
              if (dist < hole.reach) {
                const inv = dist > 0.2 ? 1 / dist : 0, pull = d * hole.pull * 36 * (1 - dist / hole.reach);
                T.vx[p] += (rx * inv + 0.35 * rz * inv) * pull;
                T.vz[p] += (rz * inv - 0.35 * rx * inv) * pull;
                T.vy[p] += pull * 0.4; T.fa[p] += d * 3.0;
                moving = true;
              }
            }
          }
          const hasVel = Math.abs(T.vx[p]) + Math.abs(T.vy[p]) + Math.abs(T.vz[p]) > 0.06;
          const airborne = T.drop[p] < restDrop - 0.05;
          if (hasVel || airborne) {
            T.vy[p] -= 12.5 * d;
            T.tx[p] += T.vx[p] * d; T.tz[p] += T.vz[p] * d;
            T.drop[p] -= T.vy[p] * d;
            if (T.drop[p] >= restDrop) {
              T.drop[p] = restDrop;
              if (T.vy[p] < 0) T.vy[p] = Math.abs(T.vy[p]) > 3 ? -T.vy[p] * 0.18 : 0;
              const drag = Math.exp(-d * 6.5);
              T.vx[p] *= drag; T.vz[p] *= drag;
            } else {
              const airDrag = Math.exp(-d * 0.8);
              T.vx[p] *= airDrag; T.vz[p] *= airDrag;
              T.fa[p] += d * 0.7;
            }
            T.drop[p] = Math.max(-28, T.drop[p]);
            moving = true;
          } else if (Math.abs(T.drop[p] - restDrop) > 0.01) {
            T.drop[p] = restDrop; moving = true;
          }
        }
        if (T.kt[p] >= 0 && T.kt[p] < 0.4) { T.kt[p] += d; moving = true; }
      }
      if (moving || before === 0) { T.still = false; this._stageDirty = true; }
      else T.still = true;
    }
  }
  // A stroke through a lying top or a stump: knocked 2 m along its normal; with its second plane free, split once more
  _knockPieces(ev, k) {
    const wp = this.engine.worldPos || [0, 0], pl = this._pl3, made = this._serial;
    for (const T of this.cutTreesList) {
      if (!T.on || T.t <= 0 || T.born > made) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      if (this._away(ev, k, x, z) > 6 * T.size + 4) continue;       // (far from the stroke: not reached)
      for (let p = 0; p < 2; p++) {
        if (!(T.mask & (1 << p))) continue;
        // (where the piece is: the stump at its foot, a fallen top out along its fall)
        const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
        const fx = -Math.sin(T.fa[p]), fz = Math.cos(T.fa[p]), along = p === 1 || T.falls[p] ? 3 * T.size * Math.sin(th) : 0;
        const cx = x + fx * along + T.tx[p], cz = z + fz * along + T.tz[p], cy = T.y + (p === 0 && !T.falls[p] ? 0.5 : 0.6);
        if (!eventHits(ev, k, cx, cy - 1, cy + 1.5, cz, 0.5 * T.size)) continue;
        eventPlane(ev, k, cx, cy, cz, 0.5, pl);
        const side = pl[0] * cx + pl[1] * cy + pl[2] * cz + pl[3] >= 0 ? 1 : -1, l = hypP(pl[0], pl[2]) || 1;
        // (bake the old push; a new one of 2 m)
        const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, kk = e * e * (3 - 2 * e);
        T.tx[p] += T.kx[p] * kk; T.tz[p] += T.kz[p] * kk;
        T.kx[p] = pl[0] / l * 2 * side; T.kz[p] = pl[2] / l * 2 * side; T.kt[p] = 0; T.still = false;
        const P2 = T.pl2[p];
        if (P2[0] === 0 && P2[1] === 0 && P2[2] === 0) {
          // (cut once more: the stroke's plane carried into the piece's own frame, as it lies now; it keeps the side its
          // push goes to, and the other side becomes a piece of its own, pushed the other way, where there is room)
          const t = this._treePlane(T, p, pl, x, z, this._pl4);
          const N = this._freeTree();
          if (N && N !== T) {
            this._copyTree(N, T); N.mask = 1 << p; N.born = ++this._serial;
            const Q2 = N.pl2[p]; Q2[0] = t[0] * side; Q2[1] = t[1] * side; Q2[2] = t[2] * side; Q2[3] = t[3] * side;
            N.kx[p] = -T.kx[p]; N.kz[p] = -T.kz[p];
          }
          P2[0] = -t[0] * side; P2[1] = -t[1] * side; P2[2] = -t[2] * side; P2[3] = -t[3] * side;
        }
        this._stageDirty = true;
      }
    }
  }
  // The world plane pl in piece p's own frame (from its foot, before its fall), as it lies now, into out
  _treePlane(T, p, pl, x, z, out) {
    const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
    const ax = Math.cos(T.fa[p]), az = Math.sin(T.fa[p]), r = 0.16 * T.size;
    const pvx = -az * r, pvy = T.yp[p], pvz = ax * r;                       // (the pivot: the fall's own edge)
    const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, kk = e * e * (3 - 2 * e);
    const tx = T.tx[p] + T.kx[p] * kk, ty = -T.drop[p], tz = T.tz[p] + T.kz[p] * kk;
    // n turned back by the fall: about (ax, 0, az) by -th
    const nx = pl[0], ny = pl[1], nz = pl[2], c = Math.cos(-th), sn = Math.sin(-th), dot = ax * nx + az * nz;
    const cx = 0 * nz - az * ny, cy = az * nx - ax * nz, cz = ax * ny - 0 * nx;  // (axis x n)
    const mx = nx * c + cx * sn + ax * dot * (1 - c), my = ny * c + cy * sn, mz = nz * c + cz * sn + az * dot * (1 - c);
    out[0] = mx; out[1] = my; out[2] = mz;
    out[3] = nx * (x + pvx + tx) + ny * (T.y + pvy + ty) + nz * (z + pvz + tz) + pl[3] - (mx * pvx + my * pvy + mz * pvz);
    return out;
  }
  _freeTree() { for (const T of this.cutTreesList) if (!T.on) return T; return null; }
  _copyTree(N, T) {
    N.on = true; N.ki = T.ki; N.i = T.i; N.ax = T.ax; N.az = T.az; N.y = T.y; N.size = T.size; N.size0 = T.size0; N.own = T.own; N.alive = T.alive; N.mask = T.mask;
    N.pl.set(T.pl); N.pl2[0].set(T.pl2[0]); N.pl2[1].set(T.pl2[1]); N.fa.set(T.fa); N.yp.set(T.yp); N.t = T.t; N.delay = T.delay;
    N.tx.set(T.tx); N.tz.set(T.tz); N.kt.set(T.kt); N.kx.set(T.kx); N.kz.set(T.kz); N.vx.set(T.vx); N.vy.set(T.vy); N.vz.set(T.vz); N.falls.set(T.falls); N.drop.set(T.drop); N.rw = 0; N.bl = 0; N.still = false;
  }
  // Rewind (0.5 or more for a second) or bloom (two seconds) at its foot: it stands whole again
  _comeBack(sw, dt) {
    const b = sw.powers && sw.powers.b; if (!b) return;
    let rw = false, bl = false;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 6] <= 0) continue; if (b[o + 3] === 16 && Math.round(b[o + 7]) === 2) rw = true; if (b[o + 3] === 9) bl = true; }
    if (!rw && !bl) { if (this._timing) { for (const T of this.cutTreesList) { T.rw = 0; T.bl = 0; } this._stumpT.fill(0); this._hidT.fill(0); this._timing = false; } return; }
    this._timing = true;
    const wp = this.engine.worldPos || [0, 0];
    for (const T of this.cutTreesList) {
      if (!T.on) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      const tb = bl ? this._bloomAt(b, x, z) : 0;
      T.rw = rw && sw.timeAt(x, z).rewind >= 0.5 ? T.rw + dt : 0; T.bl = tb > 0 ? T.bl + dt * tb : 0;
      if (T.rw >= 1 || T.bl >= 2) { this._restore(T.ki, T.i, T.ax, T.az, T.size0 || T.size, T.size0 || T.size, T.rw >= 1 ? REWOUND_S : REGROW_S); T.on = false; this._stageDirty = true; this.cutStats.restored++; }
    }
    for (let s = 0; s < this.nStumps; s++) {
      if (this._stumpKi[s] < 0) continue;
      const x = this._stumpAbs[s * 2] - wp[0], z = this._stumpAbs[s * 2 + 1] - wp[1];
      const sb = bl ? this._bloomAt(b, x, z) : 0;
      this._stumpT[s * 2] = rw && sw.timeAt(x, z).rewind >= 0.5 ? this._stumpT[s * 2] + dt : 0; this._stumpT[s * 2 + 1] = sb > 0 ? this._stumpT[s * 2 + 1] + dt * sb : 0;
      if (this._stumpT[s * 2] >= 1 || this._stumpT[s * 2 + 1] >= 2) { this._restoreStump(s, this._stumpT[s * 2] >= 1 ? REWOUND_S : REGROW_S); this._stageDirty = true; }
    }
    for (let h = 0; h < this.nHidden; h++) {
      if (this._hidKi[h] < 0) continue;
      const x = this._hidAbs[h * 2] - wp[0], z = this._hidAbs[h * 2 + 1] - wp[1];
      const hb = bl ? this._bloomAt(b, x, z) : 0;
      this._hidT[h * 2] = rw && sw.timeAt(x, z).rewind >= 0.5 ? this._hidT[h * 2] + dt : 0; this._hidT[h * 2 + 1] = hb > 0 ? this._hidT[h * 2 + 1] + dt * hb : 0;
      if (this._hidT[h * 2] >= 1 || this._hidT[h * 2 + 1] >= 2) this._restoreHidden(h);
    }
  }
  // how fast bloom at (x, z) brings a cut tree back: 0 none, 1 any bloom (two seconds), REVIVE_FAST Bloom's Revive
  // (mode 4: one second)
  _bloomAt(b, x, z) {
    let f = 0;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 3] === 9 && b[o + 6] > 0 && hypP(x - b[o], z - b[o + 1]) < b[o + 2]) f = Math.max(f, Math.round(b[o + 7]) === 4 ? REVIVE_FAST : 1); }
    return f;
  }
  // its size back, as the map has it (by its place in the world: the window may have moved since); size0: its size as
  // the map made it (a giant's own); secs: grown back over so long (0: at once)
  _restore(ki, i, ax, az, size, size0 = size, secs = 0) {
    const wp = this.engine.worldPos || [0, 0], x = ax - wp[0], z = az - wp[1], D = this._data;
    if (i >= 0 && i * 4 + 2 < D.length && Math.abs(D[i * 4] - x) < 0.5 && Math.abs(D[i * 4 + 1] - z) < 0.5) {
      const c = this._chunkAt(ki, x, z); if (c < 0) return;
      this._size0[i] = size0;
      if (secs > 0 || Math.abs(size - size0) > 0.005 * size0) this._keep(ki, i);
      if (secs > 0 && this._regrowAdd(ki, i, ax, az, size, secs)) this._setSize(ki, c, i, size * 0.12);
      else this._setSize(ki, c, i, size);
    }
  }
  // ---- a tree growing back out of its stump (Bloom, rewind): its size rises to `size` over `secs` s, eased
  _regrowAdd(ki, i, ax, az, size, secs) {
    const L = this._regrow || (this._regrow = []);
    let e = null; for (const q of L) if (!q.on) { e = q; break; }
    if (!e) { if (L.length >= REGROW_MOST) return false; e = {}; L.push(e); }
    e.on = true; e.ki = ki; e.i = i; e.ax = ax; e.az = az; e.size = size; e.t = 0; e.T = secs; this._regrowing = true;
    return true;
  }
  _regrowTick(dt) {
    if (!this._regrowing) return;
    const wp = this.engine.worldPos || [0, 0], D = this._data; let any = false;
    for (const e of this._regrow) {
      if (!e.on) continue;
      e.t += dt; const k = Math.min(1, e.t / e.T), f = 0.12 + 0.88 * k * k * (3 - 2 * k);
      const x = e.ax - wp[0], z = e.az - wp[1];
      let i = e.i, c;
      if (i < 0 || i * 4 + 2 >= D.length || Math.abs(D[i * 4] - x) > 0.5 || Math.abs(D[i * 4 + 1] - z) > 0.5) { i = e.i = this._find(e.ki, x, z); c = this._foundC; } else c = this._chunkAt(e.ki, x, z);
      if (i < 0 || c < 0) { e.on = false; continue; }
      this._setSize(e.ki, c, i, e.size * f);
      if (k >= 1) e.on = false; else any = true;
    }
    this._regrowing = any;
  }
  // ---- giant trees (Bloom's fourth ability: game/powers.js GIANTS). A Giant trees brush (bloom, mode 5) held grows
  // the place under it (one within 8 m of it, or a new one); rewind (0.5 or more) over a place takes it back down.
  // A place whose growth has changed since its sizes were last written has them written again: each tree within G_R
  // of it is its own size (as the map made it) times 1 + (f - 1) w, w 1 within 0.4 G_R of the middle, easing to 0
  // at G_R. Trees cut (size 0) are left alone. At most G_WRITES a frame; what is left waits for the next.
  _giantTick(sw, dt) {
    const b = sw.powers && sw.powers.b; if (!b) return;
    const G = this._giants || (this._giants = []), wp = this.engine.worldPos || [0, 0];
    for (let k = 0; k < 8; k++) {
      const o = k * 12; if (b[o + 3] !== 9 || b[o + 6] <= 0 || Math.round(b[o + 7]) !== 5) continue;
      const ax = b[o] + wp[0], az = b[o + 1] + wp[1];
      let g = null; for (const q of G) if (q.on && hypP(q.ax - ax, q.az - az) < 8) { g = q; break; }
      if (!g) {
        for (const q of G) if (!q.on) { g = q; break; }
        if (!g && G.length < G_PLACES) { g = {}; G.push(g); }
        if (!g) { g = G[0]; for (const q of G) if (q.t0 < g.t0) g = q; }        // (all taken: the oldest gives way)
        g.on = true; g.ax = ax; g.az = az; g.f = 1; g.fw = 0; g.t0 = this.engine.time || 0;
      }
      g.f = Math.min(G_MOST, g.f + dt * G_RATE * Math.min(1, b[o + 6]));
    }
    let budget = G_WRITES;
    for (const g of G) {
      if (!g.on) continue;
      const x = g.ax - wp[0], z = g.az - wp[1];
      if (sw.timeAt && sw.timeAt(x, z).rewind >= 0.5) g.f = Math.max(1, g.f - dt * G_SHRINK);
      if (Math.abs(g.f - g.fw) < 0.01 || budget <= 0) continue;
      budget = this._giantWrite(g, x, z, budget);
      if (budget > 0) { g.fw = g.f; if (g.f <= 1.0001) g.on = false; }
    }
  }
  _giantWrite(g, x, z, budget) {
    const D = this._data, S0 = this._size0, st = this._chunkStep;
    for (let ki = 0; ki < this.kinds.length; ki++) {
      const K = this.kinds[ki]; if (K.reach <= 1000) continue;
      const ch = K.chunks;
      for (let cz = Math.floor((z - G_R) / st); cz <= Math.floor((z + G_R) / st); cz++) for (let cx = Math.floor((x - G_R) / st); cx <= Math.floor((x + G_R) / st); cx++) {
        const c = this._chunkAt(ki, cx * st + 1, cz * st + 1); if (c < 0) continue;
        const a = ch[c * 4], e = a + ch[c * 4 + 1];
        for (let i = a; i < e; i++) {
          const d = hypP(D[i * 4] - x, D[i * 4 + 1] - z); if (d >= G_R) continue;
          const now = D[i * 4 + 2]; if (now <= 0) continue;
          const u = Math.min(1, Math.max(0, (G_R - d) / (0.6 * G_R))), w = u * u * (3 - 2 * u), want = S0[i] * (1 + (g.f - 1) * w);
          if (Math.abs(now - want) <= 0.01 * want) continue;
          if (budget <= 0) return 0;
          this._keep(ki, i); this._setSize(ki, c, i, want); budget--;
          if (K.big && want > K.big[c]) K.big[c] = want;      // (the chunk's biggest, by which a whole far chunk is let go)
        }
      }
    }
    return budget;
  }
  // A tree about to stand at other than the map's size (grown giant, or growing back) has that size kept by its place
  // in the world, once: a move of the window carries the sizes as they stand into the new places, and reapplyCuts
  // puts the kept one back as the tree's own. Let go when the tree leaves the window or stands at its own size again.
  _keep(ki, i) {
    if (this._keptAt[i]) return;
    const L = this._kept, D = this._data;
    if (L.length >= KEEP_MOST) {
      // (full: those standing at their own size again are let go first)
      const A = this._keptAt; let n = 0;
      for (const r of L) { A[r.i] = 0; if (Math.abs(D[r.i * 4 + 2] - r.s0) <= 0.005 * r.s0) continue; L[n++] = r; A[r.i] = n; }
      L.length = n; if (n >= KEEP_MOST) return;
    }
    const wp = this.engine.worldPos || [0, 0];
    L.push({ ki, i, ax: D[i * 4] + wp[0], az: D[i * 4 + 1] + wp[1], s0: this._size0[i] }); this._keptAt[i] = L.length;
  }
  _restoreStump(s, secs = 0) { if (this._stumpKi[s] >= 0) this._restore(this._stumpKi[s], this._stumpI[s], this._stumpAbs[s * 2], this._stumpAbs[s * 2 + 1], this._stumpSize[s], this._stumpSize0[s] || this._stumpSize[s], secs); this._stumpKi[s] = -1; this._stumpsDirty = true; }
  _restoreHidden(h) { if (this._hidKi[h] >= 0) this._restore(this._hidKi[h], this._hidI[h], this._hidAbs[h * 2], this._hidAbs[h * 2 + 1], this._hidSize[h]); this._hidKi[h] = -1; }

  // the pieces' rows, by kind (one draw per kind), when anything about them changed; one discarded while warming up
  _stageCuts(sw) {
    const wp = this.engine.worldPos || [0, 0];
    if (wp[0] !== this._wp0 || wp[1] !== this._wp1) { this._wp0 = wp[0]; this._wp1 = wp[1]; this._stageDirty = true; this._stumpsDirty = true; }
    const warm = !!(sw && sw.warm > 0), R = this._stage, q = this.engine.device.queue;
    // the stumps (they move only with the window): their own part of the rows, written only when they change
    if (this._stumpsDirty) {
      const FS = this._firstS, NS = this._countS, base = MAX_CUT_TREES * 2;
      let n = 0;
      for (let ki = 0; ki < this.kinds.length; ki++) {
        FS[ki] = base + n; NS[ki] = 0; this._firstF[ki] = base + n; this._countF[ki] = 0;
        if (this.kinds[ki].reach <= 1000) continue;
        // (stumps cut level first: only their trunk is drawn; then the rest, lying halves, whole)
        for (let pass = 0; pass < 2; pass++) {
          if (pass === 1) { NS[ki] = n - (FS[ki] - base); this._firstF[ki] = base + n; }
          for (let s = 0; s < this.nStumps; s++) {
            if (this._stumpKi[s] !== ki || (this._stumpRow[s * PIECE + 5] > 0.3) !== (pass === 0)) continue;
            const o = (base + n) * PIECE; for (let k = 0; k < PIECE; k++) R[o + k] = this._stumpRow[s * PIECE + k];
            R[o] = this._stumpAbs[s * 2] - wp[0]; R[o + 1] = this._stumpAbs[s * 2 + 1] - wp[1]; n++;
          }
        }
        this._countF[ki] = base + n - this._firstF[ki];
      }
      if (n) q.writeBuffer(this.cutBuf, base * PIECE * 4, R, base * PIECE, n * PIECE);
      this._nStumpRows = n; this._stumpsDirty = false;
    }
    if (!this._stageDirty && !warm && !this._warmed) return;
    const F = this._first, N = this._countK;
    let n = 0;
    for (let ki = 0; ki < this.kinds.length; ki++) { F[ki] = 0; N[ki] = 0; }
    for (let ki = 0; ki < this.kinds.length; ki++) {
      F[ki] = n;
      if (this.kinds[ki].reach <= 1000) continue;
      for (const T of this.cutTreesList) {
        if (!T.on || T.ki !== ki) continue;
        for (let p = 0; p < 2; p++) if (T.mask & (1 << p)) { this._rowOf(T, p, R, n * PIECE, T.ax - wp[0], T.az - wp[1]); n++; }
      }
      N[ki] = n - F[ki];
    }
    this._warmed = false;
    if (!n && warm) {
      // (one piece in front of the eye, its plane discarding everything: the twin is drawn once while warming up)
      const ki = this.kinds.findIndex(k => k.reach > 1000);
      if (ki >= 0) { const u = this.engine.frameUBO.data; R.fill(0, 0, PIECE); R[0] = u[32] + 3; R[1] = u[34] + 3; R[2] = 1; R[7] = 1; R[16] = 1; F[ki] = 0; N[ki] = 1; n = 1; this._warmed = true; }
    }
    if (n) q.writeBuffer(this.cutBuf, 0, R, 0, n * PIECE);
    this._nPieces = n + (this._nStumpRows || 0); this._stageDirty = false;
  }

  // In the main pass after the folk (sword-ground's hook): one draw per kind with cut pieces
  drawCut(pass, c) {
    this.cutDraws = 0;
    if (!this.pCut || !this._nPieces) return;
    const sim = this.engine.sim;
    pass.setPipeline(this.pCut); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.cutBuf); pass.setIndexBuffer(this.ib, 'uint16');
    for (let ki = 0; ki < this.kinds.length; ki++) {
      const K = this.kinds[ki];
      for (let part = 0; part < 3; part++) {
        const n = part === 0 ? this._countK[ki] : part === 1 ? this._countS[ki] : this._countF[ki]; if (!n) continue;
        const count = part === 1 ? K.trunkCount : K.indexCount;
        pass.drawIndexed(count, n, K.firstIndex, K.baseVertex, part === 0 ? this._first[ki] : part === 1 ? this._firstS[ki] : this._firstF[ki]); this.cutDraws++;
        if (c) { c.draws++; c.tris += count / 3 * n; }
      }
    }
  }
  // After the window moved (reload): the cut ones are found again in the new places (within 0.5 m) and zeroed
  reapplyCuts(ready) {
    if (!this.pCut || !this._pl) return;
    this._shadow(this._pl,ready);
    const wp = this.engine.worldPos || [0, 0];
    // (the new places came over with the sizes as they stand, which _shadow took for the map's own: where a tree's
    // own was kept (a giant, or one growing back), it is put back. Without this, every move of the window grew the
    // giants 3x again from the size they had: the owner's "the tree keeps on growing", build 1043.)
    if (this._kept.length) {
      const L = this._kept, D = this._data; let n = 0;
      for (const r of L) {
        const i = this._find(r.ki, r.ax - wp[0], r.az - wp[1]);
        // (gone from the window (it comes back as the map has it), or standing at its own size again: let go)
        if (i < 0 || Math.abs(D[i * 4 + 2] - r.s0) <= 0.005 * r.s0) continue;
        this._size0[i] = r.s0; r.i = i; L[n++] = r; this._keptAt[i] = n;
      }
      L.length = n;
    }
    if (this._giants) for (const g of this._giants) g.fw = 0;      // (the giants' sizes are written afresh into the new places)
    // (the new places carry the zeroes over from the old: each record keeps the size it had as built, and gives it
    // back to the sizes kept aside, for Reset and rewind)
    for (const T of this.cutTreesList) if (T.on) T.i = this._again(T.ki, T.ax, T.az, T.size0 || T.size, wp);
    for (let s = 0; s < this.nStumps; s++) if (this._stumpKi[s] >= 0) this._stumpI[s] = this._again(this._stumpKi[s], this._stumpAbs[s * 2], this._stumpAbs[s * 2 + 1], this._stumpSize0[s] || this._stumpSize[s], wp);
    for (let h = 0; h < this.nHidden; h++) if (this._hidKi[h] >= 0) this._hidI[h] = this._again(this._hidKi[h], this._hidAbs[h * 2], this._hidAbs[h * 2 + 1], this._hidSize[h], wp);
    // (queued hits keep their places in the world and are found again when taken; searches move with the window)
    const D = this._data, q = this.engine.device.queue;
    for (let j = 0; j < this._nDirty; j++) { const id = this._dirtyList[j], lo = this._dirtyLo[id], hi = this._dirtyHi[id]; q.writeBuffer(this.inst, lo * 16, D, lo * 4, (hi - lo + 1) * 4); this._dirtyLo[id] = -1; }
    this._nDirty = 0; this._stageDirty = true;
  }
  _again(ki, ax, az, size, wp) { const i = this._find(ki, ax - wp[0], az - wp[1]); if (i >= 0) { this._setSize(ki, this._foundC, i, 0); this._size0[i] = size; } return i; }
  // Reset: every plant stands as the map has it; nothing is cut
  clearCuts() {
    if (!this.pCut || !this._pl) return;
    // (each record's own size first, where its plant still is: the sizes kept aside may have come zeroed with a move)
    for (const T of this.cutTreesList) if (T.on) this._restore(T.ki, T.i, T.ax, T.az, T.size0 || T.size);
    for (let s = 0; s < this.nStumps; s++) this._restoreStump(s);
    if (this._regrow) for (const e of this._regrow) e.on = false;
    if (this._giants) for (const g of this._giants) g.on = false;
    for (let h = 0; h < this.nHidden; h++) this._restoreHidden(h);
    for (const T of this.cutTreesList) T.on = false;
    this.nStumps = 0; this._stumpHead = 0; this._stumpKi.fill(-1); this.nHidden = 0; this._hidHead = 0; this._hidKi.fill(-1); this._qN = 0; this._qHead = 0; for (const S of this._scans) S.on = false;
    for (let i = 0, n = this._data.length >> 2; i < n; i++) this._data[i * 4 + 2] = this._size0[i];
    this._kept.length = 0; this._keptAt.fill(0);
    if (this._pl.data.byteLength) this.engine.device.queue.writeBuffer(this.inst, 0, this._pl.data);
    for (let j = 0; j < this._nDirty; j++) this._dirtyLo[this._dirtyList[j]] = -1;
    this._nDirty = 0; this._stageDirty = true; this._stumpsDirty = true;
  }
}
