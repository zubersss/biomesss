// node tools/tests/errands.test.mjs: a villager's day (game/errands.js planErrand; the owner, 2026-12-07: "give the
// villagers better tasks and daily things to do make them seme alive"). Plans for a grown-up, a child and a guard
// in a mock village with a well, a field, a tree, a pond and animals: every step lies at a real place (the well's
// side, inside the field, by the tree, on the dry bank, round the edge), water is carried home, a talk hands the mate
// its side facing back, and over many plans each kind of errand comes up.
import { planErrand, ERRAND_W, doorOf, inField } from '../../src/game/errands.js';
let fails = 0; const ok = (c, m, x) => { if (!c) { fails++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } else console.log('ok  ', m); };
const P = { HOE: 1, CHOP: 2, GATHER: 3, FOLD: 7, HIPS: 8, BACK: 9, WAVE: 10, HOP: 11 };
const v = { lx: 500, lz: 500 };
const home = { x: 510, z: 500, rad: 4, style: 2 }, well = { x: 500, z: 500, rad: 1.2, style: 4 }, other = { x: 488, z: 506, rad: 4, style: 2 };
const field = { x: 540, z: 470, yaw: 0.3, hl: 12, hw: 8, kind: 1 };
const tree = [450, 520], pond = { x: 560, z: 560, r: 12 };
const wet = (x, z) => Math.hypot(x - pond.x, z - pond.z) < pond.r ? 1 : 0;
let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mate = { x: 505, z: 512, state: 'calm', kind: 0, gone: false }, kid = { x: 498, z: 495, state: 'calm', kind: 1, gone: false };
const sheep = { x: 470, z: 460, gone: false };
let given = null;
const X = (o = {}) => ({ v, R: 20, home, houses: [home, well, other], well, fields: [field], stock: [sheep], mates: [mate, kid], child: false, armed: false, P, carry: 5, logs: 6,
  hoe: new Set([1, 2, 3, 5, 8]), wet, waterNear: () => ({ bank: [545, 549], water: [552, 554] }), treeNear: () => tree, give: (m, s) => { given = { m, s }; }, ...o });
const c = { x: 505, z: 495, kind: 0 };
const seen = new Set(), bad = [];
for (let i = 0; i < 400; i++) {
  given = null; const p = planErrand(c, X(), r); seen.add(p.kind);
  if (!p.steps.length) bad.push(['empty', p.kind]);
  for (const s of p.steps) if (!s.follow && !(Number.isFinite(s.x) && Number.isFinite(s.z) && s.dur > 0)) bad.push(['step', p.kind, s]);
  if (p.kind === 'water') { const a = p.steps[0], b = p.steps[1]; if (!(Math.hypot(a.x - well.x, a.z - well.z) < 2.5 && a.work === P.GATHER && b.carry === 5 && Math.hypot(b.x - home.x, b.z - home.z) < home.rad + 2)) bad.push(['water', p.steps]); }
  if (p.kind === 'field') for (const s of p.steps) { const c0 = Math.cos(field.yaw), s0 = Math.sin(field.yaw), dx = s.x - field.x, dz = s.z - field.z, u = c0 * dx + s0 * dz, w = -s0 * dx + c0 * dz; if (Math.abs(u) > field.hl + 0.01 || Math.abs(w) > field.hw + 0.01 || s.work !== P.HOE) bad.push(['field', s, u, w]); }
  if (p.kind === 'wood') { const a = p.steps[0]; if (!(Math.hypot(a.x - tree[0], a.z - tree[1]) < 2 && a.work === P.CHOP && p.steps[1].carry === 6)) bad.push(['wood', p.steps]); }
  if (p.kind === 'talk') { const a = p.steps[0]; if (!given || given.m.kind === 1 || !(Math.hypot(a.x - given.s[0].x, a.z - given.s[0].z) > 1 && Math.hypot(a.x - given.s[0].x, a.z - given.s[0].z) < 1.6) || Math.hypot(a.fx - given.s[0].x, a.fz - given.s[0].z) > 0.01 || Math.hypot(given.s[0].fx - a.x, given.s[0].fz - a.z) > 0.01) bad.push(['talk', p.steps, given && given.s]); }
}
ok(!bad.length, 'every grown-up\'s plan is sound: water from the well carried home, hoeing inside the field, chopping by the tree, a talk face to face (never with a child)', bad.slice(0, 3));
ok(['water', 'field', 'wood', 'talk', 'home', 'visit', 'stock'].every(k => seen.has(k)), 'over many plans a grown-up does every kind of errand', [...seen]);
// no well: the nearest bank, never in the water
{ let n = 0, wrong = 0; for (let i = 0; i < 200; i++) { const p = planErrand(c, X({ well: null, houses: [home, other] }), r); if (p.kind !== 'water') continue; n++; const a = p.steps[0]; if (wet(a.x, a.z) || Math.hypot(a.x - 545, a.z - 549) > 0.01) wrong++; }
  ok(n > 0 && !wrong, `with no well, water is fetched from the bank of the pond (${n} times), not from in it`); }
// a child: plays, follows a grown-up (never another child), hops
{ const kinds = new Set(); let wrong = 0; for (let i = 0; i < 300; i++) { const p = planErrand({ x: 500, z: 500, kind: 1 }, X({ child: true }), r); kinds.add(p.kind); if (p.kind === 'follow' && p.steps[0].follow !== mate) wrong++; if (p.kind === 'play' && p.steps.some(s => !s.run || s.work !== P.HOP)) wrong++; }
  ok(kinds.has('play') && kinds.has('follow') && !wrong, 'a child plays (runs and hops), follows a grown-up, hops', [...kinds]); }
// a guard: walks the edge, looking out
{ let wrong = 0, n = 0; for (let i = 0; i < 200; i++) { const p = planErrand({ x: 500, z: 500, kind: 2 }, X({ armed: true }), r); if (p.kind !== 'watch') continue; n++;
    for (const s of p.steps) { const d = Math.hypot(s.x - v.lx, s.z - v.lz), out = (s.fx - s.x) * (s.x - v.lx) + (s.fz - s.z) * (s.z - v.lz); if (Math.abs(d - 26) > 0.01 || out <= 0) wrong++; } }
  ok(n > 50 && !wrong, `a guard walks the village's edge, stopping to look outward (${n} rounds)`); }
// nothing at hand: still a plan
{ const p = planErrand(c, X({ well: null, waterNear: () => null, treeNear: () => null, fields: [], stock: [], mates: [], houses: [], home: null }), r);
  ok(p.steps.length > 0, 'with nothing about it, a villager still strolls and stands about: ' + p.kind); }
ok(Math.hypot(...doorOf(home, 500, 500).map((q, i) => q - [500, 500][i])) < Math.hypot(home.x - 500, home.z - 500), 'a door is on the side toward where one comes from');
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
