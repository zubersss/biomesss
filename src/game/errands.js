// A villager's day (the owner, 2026-12-07: "give the villagers better tasks and daily things to do make them seme
// alive"). When nothing is the matter a person of a village goes about one errand after another, each a few steps
// with a purpose, instead of pottering to a random spot and standing there:
//   water   to the well (or the nearest bank of open water), stoops at it a few seconds, carries the bucket (the jar,
//           in the desert) home and sets it down at the door;
//   field   out to one of the village's fields or gardens, hoes along a row, a few metres between bouts;
//   wood    to the nearest tree, chops at it, carries the firewood home;
//   talk    meets another of the village, the two face each other and talk with their hands (one asks the other:
//           both are given the meeting);
//   home    back to the door of its own house, stands there a while;
//   visit   to a neighbour's door, then back to the middle;
//   stock   out to the village's animals, stands watching over them;
//   watch   (the armed) walks the village's edge, stopping to look out over the land;
//   play    (children) dashes from spot to spot round the middle, hopping; follow: trails after a grown-up; hop.
// planErrand only plans; folk.js follows the plan (Folk._day) and drops it whenever something frightens them.
// A step: { x, z } where to go (window m); carry: what is carried on the way (a CHORE pose, 0 none); work: the pose
// once there (0: just standing) or alt: poses taken in turn every ALT s; dur: seconds there; fx, fz: what it faces
// there; near: how close counts as there (m); run: hurries; follow: a creature to keep near (ox, oz from it).

// how often each errand is chosen (weights), by who
export const ERRAND_W = {
  adult: { water: 3, field: 4, wood: 2, talk: 3, home: 2, visit: 1, stock: 1 },
  child: { play: 5, follow: 3, hop: 2, water: 1 },
  armed: { watch: 5, talk: 2, home: 1 },
};
export const ALT = 2.6;                   // a talker's gestures change every this many seconds
// how far out each is looked for (m): open water when there is no well, a tree to cut, a mate to talk with
export const REACH = { water: 140, tree: 80, mate: 45 };

const pickW = (w, r) => { let t = 0; for (const k in w) t += w[k]; let x = r() * t; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return Object.keys(w)[0]; };
const rr = (r, a, b) => a + (b - a) * r();
const pick = (a, r) => a[Math.floor(r() * a.length) % a.length];
// the spot just outside a house on the side toward (x, z)
export function doorOf(h, x, z, m = 1.3) {
  const dx = x - h.x, dz = z - h.z, d = Math.sqrt(dx * dx + dz * dz) || 1, k = (h.rad || 3) + m;
  return [h.x + dx / d * k, h.z + dz / d * k];
}
// a point within a field (its own frame: u along yaw's x, v across), u and v as shares of its half-sizes
export function inField(f, u, v) {
  const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0), a = u * f.hl, b = v * f.hw;
  return [f.x + c * a - s * b, f.z + s * a + c * b];
}

// c: the person ({ x, z, kind }); X: what it knows of its village:
//   v ({ lx, lz } its middle), R its radius (m), home (its house or null), houses, well (or null), fields ([{ x, z,
//   yaw, hl, hw, kind }], window m), stock (its animals), mates (others of its village it might talk with or follow:
//   { x, z, state, plan, kind, gone }), child, armed, P (the poses: { HOE, CHOP, GATHER, FOLD, HIPS, BACK, WAVE, HOP }),
//   carry (what water is carried in here), logs (what firewood is), wet(x, z) (water depth there), waterNear(x, z)
//   ([x, z] on the bank nearest, or null), treeNear(x, z) ([x, z] of a tree near, or null), give(mate, steps) (hands a
//   mate its side of a meeting), hoe (field kinds that are worked: a set)
// r: a random source 0..1. Returns { kind, steps }.
export function planErrand(c, X, r) {
  const P = X.P, v = X.v, steps = [];
  const w = X.armed ? ERRAND_W.armed : X.child ? ERRAND_W.child : ERRAND_W.adult;
  let kind = pickW(w, r);
  const homeDoor = () => X.home ? doorOf(X.home, v.lx, v.lz) : [v.lx + rr(r, -6, 6), v.lz + rr(r, -6, 6)];
  for (let tries = 0; tries < 3 && !steps.length; tries++) {
    if (tries) kind = pickW(w, r);
    if (kind === 'water') {
      let at = null, face = null;
      if (X.well) { at = doorOf(X.well, c.x, c.z, 0.7); face = [X.well.x, X.well.z]; }
      else { const b = X.waterNear(c.x, c.z); if (b) { at = b.bank; face = b.water; } }
      if (!at) continue;
      steps.push({ x: at[0], z: at[1], work: P.GATHER, dur: rr(r, 4, 8), fx: face[0], fz: face[1] });
      const d = homeDoor(); steps.push({ x: d[0], z: d[1], carry: X.carry, work: P.FOLD, dur: rr(r, 2, 4), fx: X.home ? X.home.x : v.lx, fz: X.home ? X.home.z : v.lz });
    } else if (kind === 'field') {
      const fs = X.fields.filter(f => X.hoe.has(f.kind)); if (!fs.length) continue;
      const f = pick(fs, r), n = 2 + Math.floor(r() * 3), along = r() < 0.5 ? 1 : -1;
      let u = rr(r, -0.75, 0.25) * along, vv = rr(r, -0.7, 0.7);
      for (let k = 0; k < n; k++) {
        const p = inField(f, u, vv); if (X.wet(p[0], p[1]) > 0.1) break;
        const q = inField(f, u + 0.1 * along, vv);
        steps.push({ x: p[0], z: p[1], work: P.HOE, dur: rr(r, 7, 14), fx: q[0], fz: q[1], near: 0.6 });
        u += along * Math.min(0.5, 3 / Math.max(f.hl, 1));
      }
    } else if (kind === 'wood') {
      if (!P.CHOP) continue;
      const t = X.treeNear(c.x, c.z); if (!t) continue;
      const dx = c.x - t[0], dz = c.z - t[1], d = Math.sqrt(dx * dx + dz * dz) || 1;
      steps.push({ x: t[0] + dx / d * 1.6, z: t[1] + dz / d * 1.6, work: P.CHOP, dur: rr(r, 9, 16), fx: t[0], fz: t[1] });
      const hd = homeDoor(); steps.push({ x: hd[0], z: hd[1], carry: X.logs, work: P.FOLD, dur: rr(r, 2, 3) });
    } else if (kind === 'talk') {
      const ms = X.mates.filter(m => !m.gone && m.state === 'calm' && !m.talking && (X.armed || !X.child ? m.kind !== 1 : true));
      if (!ms.length) continue;
      const m = pick(ms, r);
      // (they meet halfway, a little over a metre apart, facing each other)
      const mx = (c.x + m.x) / 2, mz = (c.z + m.z) / 2, dx = c.x - m.x, dz = c.z - m.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
      const ox = dx / d * 0.65, oz = dz / d * 0.65, dur = rr(r, 9, 18);
      if (X.wet(mx, mz) > 0.1) continue;
      const talk = [P.HIPS, P.FOLD, P.WAVE, P.BACK], a = Math.floor(r() * 4);
      steps.push({ x: mx + ox, z: mz + oz, alt: [talk[a], talk[(a + 2) % 4], 0], dur, fx: mx - ox, fz: mz - oz, talk: true });
      X.give(m, [{ x: mx - ox, z: mz - oz, alt: [0, talk[(a + 1) % 4], talk[(a + 3) % 4]], dur: dur + 1, fx: mx + ox, fz: mz + oz, talk: true }]);
    } else if (kind === 'home') {
      const d = homeDoor(); steps.push({ x: d[0], z: d[1], work: pick([P.FOLD, P.BACK, 0], r), dur: rr(r, 6, 12), fx: v.lx, fz: v.lz });
    } else if (kind === 'visit') {
      const hs = X.houses.filter(h => h !== X.home && h !== X.well); if (!hs.length) continue;
      const h = pick(hs, r), d = doorOf(h, v.lx, v.lz);
      steps.push({ x: d[0], z: d[1], work: pick([P.HIPS, P.WAVE, 0], r), dur: rr(r, 4, 8), fx: h.x, fz: h.z });
      steps.push({ x: v.lx + rr(r, -5, 5), z: v.lz + rr(r, -5, 5), work: 0, dur: rr(r, 2, 4) });
    } else if (kind === 'stock') {
      const st = X.stock.filter(a => !a.gone); if (!st.length) continue;
      const a = pick(st, r), ang = r() * 6.283;
      steps.push({ x: a.x + Math.cos(ang) * 4, z: a.z + Math.sin(ang) * 4, work: pick([P.BACK, P.HIPS], r), dur: rr(r, 8, 16), fx: a.x, fz: a.z, near: 1.5 });
    } else if (kind === 'watch') {
      // the edge: three or four stops round it, each looking out
      const R = X.R + 6, a0 = r() * 6.283, dir = r() < 0.5 ? 1 : -1, n = 3 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const a = a0 + dir * k * rr(r, 0.6, 1.0), x = v.lx + Math.cos(a) * R, z = v.lz + Math.sin(a) * R;
        if (X.wet(x, z) > 0.1) continue;
        steps.push({ x, z, work: pick([P.BACK, P.HIPS, 0], r), dur: rr(r, 4, 8), fx: v.lx + Math.cos(a) * (R + 40), fz: v.lz + Math.sin(a) * (R + 40) });
      }
    } else if (kind === 'play') {
      const n = 4 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const a = r() * 6.283, d = rr(r, 3, 12), x = v.lx + Math.cos(a) * d, z = v.lz + Math.sin(a) * d;
        if (X.wet(x, z) > 0.1) continue;
        steps.push({ x, z, work: P.HOP, dur: rr(r, 0.8, 2.2), run: true });
      }
    } else if (kind === 'follow') {
      const ms = X.mates.filter(m => !m.gone && m.state === 'calm' && m.kind === 0); if (!ms.length) continue;
      const m = pick(ms, r), a = r() * 6.283;
      steps.push({ follow: m, ox: Math.cos(a) * 1.8, oz: Math.sin(a) * 1.8, x: m.x, z: m.z, dur: rr(r, 12, 22), work: 0 });
    } else if (kind === 'hop') {
      steps.push({ x: c.x, z: c.z, work: P.HOP, dur: rr(r, 3, 6) });
    }
  }
  // (nothing to be done of what was chosen: a stroll near the middle, and stand a while)
  if (!steps.length) { kind = 'stroll'; steps.push({ x: v.lx + rr(r, -10, 10), z: v.lz + rr(r, -10, 10), work: pick([0, P.FOLD, P.HIPS], r), dur: rr(r, 3, 7) }); }
  return { kind, steps };
}
