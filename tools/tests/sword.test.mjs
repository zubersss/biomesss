// The Sword's core, without the game (DESIGN.md 12): records, events, the shared geometry, floors, the gesture, the
// ten abilities' records, the stop and its pending cuts, the full list, shift and reset, and no garbage per frame.
// Run: node tools/tests/sword.test.mjs   (it runs itself with --expose-gc for the garbage checks)
import { Powers, SWORD, FIRE } from '../../src/game/powers.js';
import { Player } from '../../src/game/player.js';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// (the garbage checks need --expose-gc: without it the file runs itself again with it, so they are never skipped:
// review core-01)
if (!global.gc) { const r = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url)], { stdio: 'inherit' }); process.exit(r.status === null ? 1 : r.status); }
import {
  REC, EV, MAX_RECORDS, K_LINE, K_LEVEL, K_SHAFT, K_VOID, F_CARVED, F_RELEASED, F_REALM2, F_INFINITE, F_PENDING, F_JOIN_A, F_JOIN_B,
  F_SEAM, F_RAY, F_FOLDED, E_CUT, E_RELEASE, E_SEAL, E_THING, R_X0, R_Z0, R_X1, R_Z1, R_HALF, R_DEPTH, R_Y, R_KIND, R_FLAGS, R_BORN,
  R_HOLD, R_A0, R_A1, R_GOLD, R_HEAL, R_ID, V_TYPE, V_KIND, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_DEPTH, V_Y, V_REACH, V_PX, V_PY, V_PZ,
  V_DELAY, V_NX, V_NY, V_NZ, V_A0, V_A1, V_FLAGS, SWORD_WHOLE, swordSlider, swordAreaFor, CUT_DEPTH, cutDepthAt, cutDepthArea, endsOf, eventHits, eventPlane, ABILITY_NAMES,
  taperAt, BLOW_FROM } from '../../src/game/sword.js';

let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

// a mock map: gentle ground, and (for the floor's cap) a ridge across x = 1500..1900
let ridge = false;
const map = { size: 3072, cell: 3, solidAt: (x, z) => (ridge && x > 1500 && x < 1900 ? 400 * Math.sin((x - 1500) / 400 * Math.PI) : 0) + 2 + 0.002 * x };
const brushes = new Float32Array(96), P = new Powers(brushes); P.setMap(map);
const S = P.sword;
const player = { x: 1000, y: 4, z: 1000, flying: false, yaw: 0 };
const cam = { yaw: 0, x: 1000, y: 6, z: 1006, dx: 0, dy: -0.2, dz: -1 };
const aim = { x: 1000, y: 4, z: 980, hit: true };
const input = { sel: SWORD, area: 0.5, realm: 1, ability: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 0, peak: 0, cancelled: false } };
const setAim = (x, z) => { aim.x = x; aim.z = z; aim.y = map.solidAt(x, z); };
const frame = () => P.update(1 / 30, input, player, aim, cam.yaw, 3072, cam);
const idle = n => { for (let i = 0; i < n; i++) frame(); };
// press at A, turn the view to B over `ms`, let go there
function stroke(realm, ability, area, A, B, ms = 600, cancelled = false) {
  input.sel = SWORD; input.realm = realm; input.ability = ability; input.area = area; const c = input.cast;
  setAim(A[0], A[1]); c.down = true; c.pressed = true; c.heldMs = 0; c.cancelled = false; frame(); c.pressed = false;
  const n = Math.max(2, Math.round(ms / 33.3));
  for (let k = 1; k <= n; k++) { c.heldMs = k * 33.3; setAim(A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n); frame(); }
  c.down = false; c.released = true; c.cancelled = cancelled; const hint = frame(); c.released = false; c.cancelled = false;
  return hint;
}
function tap(realm, ability, area) {
  input.sel = SWORD; input.realm = realm; input.ability = ability; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; frame(); c.pressed = false; c.heldMs = 100; c.down = false; c.released = true; const h = frame(); c.released = false; return h;
}
const rec = i => { const r = S.records, o = i * REC; return { x0: r[o + R_X0], z0: r[o + R_Z0], x1: r[o + R_X1], z1: r[o + R_Z1], half: r[o + R_HALF], depth: r[o + R_DEPTH], y: r[o + R_Y], kind: r[o + R_KIND], flags: r[o + R_FLAGS] | 0, born: r[o + R_BORN], hold: r[o + R_HOLD], a0: r[o + R_A0], a1: r[o + R_A1], gold: r[o + R_GOLD], heal: r[o + R_HEAL], id: r[o + R_ID] }; };
const fresh = () => { P.reset(); brushes.fill(0); player.x = 1000; player.z = 1000; cam.yaw = 0; idle(2); };
const sawEvents = [];
const collect = () => { for (let k = 0; k < S.nEvents; k++) sawEvents.push(S.events.slice(k * EV, k * EV + EV)); };

// ---- the layout, the sliders
check('record and event layout', REC === 16 && EV === 24 && MAX_RECORDS === 512 && R_ID === 15 && V_FLAGS === 23 && F_RAY === 256 && F_FOLDED === 512, null);
check('endsOf: segment, whole line, ray', endsOf(0) === 0 && endsOf(F_INFINITE) === 1 && endsOf(F_RAY) === 2 && endsOf(F_RAY | F_REALM2) === 2, null);
{ const L = (r, a, x) => swordSlider(r, a, x).label;
  check('slider labels at the ends and the middle', L(1, 0, 0) === 'depth 2 m' && L(1, 0, 1) === 'depth 40 m' && L(1, 1, 0) === 'reach 3 m' && L(1, 1, 1) === 'reach 150 m' &&
    L(1, 3, 1) === 'dash 500 m' && L(2, 0, 0) === 'length 4 m' && L(2, 2, 1) === 'depth 60 m' && L(2, 3, 0) === 'length 40 m' && L(2, 3, 1) === 'length 600 m',
    [L(1, 0, 0), L(1, 0, 0.5), L(1, 0, 1), L(2, 0, 0.5), L(2, 3, 1)]);
  check('whole map from 0.95: Heaven Splitter, the Leveller and the Time Cut, and only they',
    [0, 1, 4].every(a => L(2, a, SWORD_WHOLE) === 'whole map' && L(2, a, 0.94) !== 'whole map') && [2, 3].every(a => L(2, a, 1) !== 'whole map') && [0, 1, 2, 3, 4].every(a => L(1, a, 1) !== 'whole map'),
    [0, 1, 4].map(a => [L(2, a, 0.94), L(2, a, 0.95)]));
  check("the defaults' places give the defaults (the Time Cut's: the whole map)", near(swordSlider(1, 0, swordAreaFor(1, 0, 12)).value, 12, 0.05) && near(swordSlider(2, 0, swordAreaFor(2, 0, 600)).value, 600, 1) &&
    swordSlider(2, 4, swordAreaFor(2, 4, Infinity)).value === Infinity, [swordAreaFor(1, 0, 12), swordAreaFor(2, 4, Infinity)]);
  check('ten abilities named', ABILITY_NAMES[0].length === 5 && ABILITY_NAMES[1][3] === 'Space Cut' && ABILITY_NAMES[1][4] === 'Time Cut', ABILITY_NAMES); }

// ---- the shared geometry
{ const ev = new Float32Array(EV * 4), set = (k, o) => { ev.fill(0, k * EV, k * EV + EV); for (const [i, v] of Object.entries(o)) ev[k * EV + +i] = v; };
  set(0, { [V_TYPE]: E_CUT, [V_KIND]: K_LINE, [V_X0]: 0, [V_Z0]: 0, [V_X1]: 10, [V_Z1]: 0, [V_HALF]: 0.15, [V_Y]: 50 });
  const out = new Float32Array(4);
  check('a vertical line through a capsule hits it; one 2 m off does not', eventHits(ev, 0, 5, 0, 1.7, 0.2, 0.3) && !eventHits(ev, 0, 5, 0, 1.7, 2, 0.3) && !eventHits(ev, 0, 12, 0, 1.7, 0, 0.3), null);
  eventPlane(ev, 0, 5, 1, 0.2, 0.5, out);
  check('... by the vertical plane through its centreline', near(out[0], 0) && near(Math.abs(out[2]), 1) && near(out[1], 0) && near(out[3], 0), [...out]);
  set(1, { [V_TYPE]: E_CUT, [V_KIND]: K_LEVEL, [V_X0]: 0, [V_Z0]: 0, [V_HALF]: 8, [V_Y]: 1.1, [V_A0]: 0, [V_A1]: Math.PI / 2 });
  check('a level plane at 1.1 m cuts a person in its sector, not one outside it', eventHits(ev, 1, 3, 0, 1.74, 3, 0.3) && !eventHits(ev, 1, -3, 0, 1.74, -3, 0.3) && !eventHits(ev, 1, 12, 0, 1.74, 0, 0.3), null);
  eventPlane(ev, 1, 3, 1, 3, 0.5, out);
  check('... horizontally at 1.1 m', near(out[1], 1) && near(out[3], -1.1), [...out]);
  check('a thing wholly above a level plane is hit (the ground under it is cut away), with the plane under its feet', eventHits(ev, 1, 3, 5, 6.7, 3, 0.3) && eventPlane(ev, 1, 3, 5.8, 3, 0.5, out) && out[1] * 5 + out[3] > 0, [...out]);
  check('a sector edge: just inside the sweep (padded by r / d), not beyond it', eventHits(ev, 1, 5, 0, 2, -0.2, 0.3) && !eventHits(ev, 1, 5, 0, 2, -2, 0.3), null);
  set(2, { [V_TYPE]: E_CUT, [V_KIND]: K_LINE, [V_X0]: 0, [V_Z0]: 0, [V_X1]: 10, [V_Z1]: 0, [V_HALF]: 0.5, [V_Y]: 1e4, [V_FLAGS]: F_INFINITE });
  check('an infinite line hits far past both ends', eventHits(ev, 2, 900, 0, 2, 0.2, 0.3) && eventHits(ev, 2, -900, 0, 2, 0.2, 0.3), null);
  set(3, { [V_TYPE]: E_CUT, [V_KIND]: K_LINE, [V_X0]: 0, [V_Z0]: 0, [V_X1]: 10, [V_Z1]: 0, [V_HALF]: 0.5, [V_Y]: 1e4, [V_FLAGS]: F_RAY });
  check('an F_RAY line hits past B, never behind A', eventHits(ev, 3, 900, 0, 2, 0.2, 0.3) && !eventHits(ev, 3, -5, 0, 2, 0.2, 0.3), null);
  set(3, { [V_TYPE]: E_CUT, [V_KIND]: K_LINE, [V_X0]: 0, [V_Z0]: 0, [V_X1]: 100, [V_Z1]: 0, [V_HALF]: 12, [V_Y]: 1e4 });
  eventPlane(ev, 3, 50, 1, 4, 0.9, out);
  check('rule 2: inside a wide kerf the plane goes through the thing\'s middle, turned by its seed', near(out[0] * 50 + out[2] * 4 + out[3], 0, 1e-3) && Math.abs(out[0]) > 0.3, [...out]);
  set(0, { [V_TYPE]: E_THING, [V_X0]: 0, [V_Z0]: 0, [V_X1]: 20, [V_Z1]: 0, [V_REACH]: 2, [V_PX]: 10, [V_PY]: 1.1, [V_PZ]: 0, [V_NX]: 0, [V_NY]: 0.906, [V_NZ]: -0.423 });
  check('a THING cuts within its reach where its plane passes between feet and head', eventHits(ev, 0, 10, 0, 1.74, 1, 0.3) && !eventHits(ev, 0, 10, 0, 1.74, 4, 0.3) && !eventHits(ev, 0, 10, 3, 4.7, 0, 0.3), null); }

// ---- strokes make records exactly A -> B
fresh();
{ const A = [1003.37, 968.21], B = [1041.05, 951.77];
  stroke(1, 0, 0.5, A, B); const r = rec(0);
  check('One Line: a press-turn-release makes one LINE exactly A -> B (1 cm)', S.count === 1 && r.kind === K_LINE && near(r.x0, A[0]) && near(r.z0, A[1]) && near(r.x1, B[0]) && near(r.z1, B[1]) && near(r.half, 0.15) && near(r.depth, swordSlider(1, 0, 0.5).value, 0.01) && r.hold === 1 && r.a0 === 1e4 && !(r.flags & F_CARVED), r);
  fresh(); stroke(1, 0, 0.5, A, [A[0] + 1, A[1]], 600);
  check('bringing the aim back within 1.5 m of A cancels', S.count === 0, S.count);
  fresh(); stroke(1, 0, 0.5, A, B, 600, true);
  check('a cancelled release never cuts', S.count === 0, S.count);
  fresh(); stroke(2, 0, 0.6, A, [1400.4, 700.9]); idle(15); const h = rec(0), L = Math.hypot(1400.4 - A[0], 700.9 - A[1]);
  check('Heaven Splitter: exactly A -> B, no stretch, kerf |AB| / 10, the chosen depth (none given: CUT_DEPTH.def) and no cap, gold, realm II, 1 s hold', S.count === 1 && near(h.x0, A[0]) && near(h.z0, A[1]) && near(h.x1, 1400.4) && near(h.z1, 700.9) &&
    near(h.half, Math.min(15, L / 10) / 2) && h.depth === CUT_DEPTH.def && h.y === 1e4 && h.gold === 1 && (h.flags & F_REALM2) && h.hold === 1 && h.a0 === 1e4 && !(h.flags & (F_INFINITE | F_RAY)), h);
  fresh(); stroke(2, 3, 0.5, A, B); idle(15); const v = rec(0);
  check('Space Cut: a VOID exactly A -> B, half 2.5, bottomless, after its intent', S.count === 1 && v.kind === K_VOID && near(v.x0, A[0]) && near(v.z0, A[1]) && near(v.x1, B[0]) && near(v.z1, B[1]) && v.half === 2.5 && v.depth === 1e4, v);
  check('... its two ends become the portal pair', P._ends.length === 2 && near(P._ends[0].x, A[0]) && P._plife > 5, P._ends);
  fresh(); stroke(1, 1, 0.5, [1010, 1000], [1000, 990]); const c = rec(0);
  check('Crescent: a LEVEL about the player at A\'s height, from A\'s bearing, sweeping toward B\'s', S.count === 1 && c.kind === K_LEVEL && near(c.x0, 1000) && near(c.z0, 1000) && near(c.y, map.solidAt(1010, 1000)) && near(c.a0, 0, 0.01) && near(c.a1, -Math.PI / 2, 0.05), c);
  fresh(); stroke(2, 1, SWORD_WHOLE, [1010, 1000], [1000, 990]); idle(15); const lv = rec(0);
  check('the Leveller reaches the whole map (radius 1e5)', lv.kind === K_LEVEL && lv.half === 1e5 && lv.gold === 1, lv); }

// ---- taps
fresh();
{ tap(1, 0, 0.5); const r = rec(0);
  check('a tap of One Line: 12 m along the view, from 1 m ahead of the feet', S.count === 1 && near(r.x0, 1000) && near(r.z0, 999) && near(r.x1, 1000) && near(r.z1, 987), r);
  fresh(); tap(2, 0, swordAreaFor(2, 0, 600)); idle(15); const h = rec(0), half = 15 / 2;
  check('a tap of Heaven Splitter: from half + 4 m ahead, the slider\'s length', S.count === 1 && near(h.x0, 1000) && near(h.z0, 1000 - (half + 4), 0.02) && near(Math.hypot(h.x1 - h.x0, h.z1 - h.z0), 600, 1), h);
  fresh(); tap(2, 3, swordAreaFor(2, 3, 120)); idle(15); const v = rec(0);
  check('a tap of Space Cut: from 6.5 m ahead, the slider\'s length', near(v.z0, 1000 - 6.5, 0.02) && near(Math.hypot(v.x1 - v.x0, v.z1 - v.z0), 120, 0.5), v);
  fresh(); tap(1, 2, 0.5); const b = rec(0);
  check('a tap of the Flying Sword: the Piercing Bore, a SHAFT of 1.2 m at the aim', b.kind === K_SHAFT && near(b.half, 1.2) && near(b.x0, aim.x) && near(b.z0, aim.z), b);
  fresh(); tap(2, 2, 0.5); idle(15); const sp = rec(0);
  check('a tap of Ten-Thousand Swords: the Sky Piercer, a carved SHAFT 15 m round and 150 m deep', sp.kind === K_SHAFT && sp.half === 15 && sp.depth === 150 && (sp.flags & F_CARVED), sp); }

// ---- never under the feet
{ const feetIn = () => { for (let i = 0; i < S.count; i++) { const r = rec(i); if (r.kind !== K_LINE) continue; const dx = r.x1 - r.x0, dz = r.z1 - r.z0, L = Math.hypot(dx, dz), e = endsOf(r.flags);
    let t = ((player.x - r.x0) * dx + (player.z - r.z0) * dz) / (L * L); if (e === 0) t = Math.max(0, Math.min(1, t)); else if (e === 2) t = Math.max(0, t);
    if (Math.hypot(r.x0 + dx * t - player.x, r.z0 + dz * t - player.z) <= r.half + 3) return true; } return false; };
  fresh(); tap(2, 0, 0.5); idle(15); const a = feetIn();
  fresh(); tap(2, 0, 1); idle(15); const b = feetIn() || !(rec(0).flags & F_RAY);
  // a whole-map drag whose ends both lie far from the feet, but whose line runs on through them
  fresh(); stroke(2, 0, 1, [1000, 960], [1000, 900]); idle(15); const c = feetIn() || !(rec(0).flags & F_RAY);
  fresh(); stroke(2, 0, 1, [960, 900], [1040, 900]); idle(15); const d = !(rec(0).flags & F_INFINITE);
  check('never under the feet: a tap, a whole-map tap (a ray), a whole-map drag aimed through the feet (a ray from the near end)', !a && !b && !c && !d, [a, b, c, d, rec(0)]); }

// ---- the depth (the owner, 2026-12-07: "dont make the cut infinitely deep let me decide from 1 meter to 100 meters")
{ ridge = true; input.cutDepth = 7; fresh(); stroke(2, 0, 0.6, [1300, 1000], [2100, 1000]); idle(15); const r = rec(0);
  const fl = S.floorAt(1700, 1000, map.solidAt(1700, 1000), true);
  check('a mountain on the line: the cut is the chosen depth under the ground there too (7 m), not down to the lowest ground on the line', r.depth === 7 && r.a0 === 1e4 && near(fl, map.solidAt(1700, 1000) - 7, 0.01), { a0: r.a0, depth: r.depth, fl });
  input.cutDepth = 500; fresh(); stroke(2, 0, 0.6, [1300, 1000], [2100, 1000]); idle(15);
  check('never deeper than 100 m, nor shallower than 1 m', rec(0).depth === 100 && (input.cutDepth = 0.2, fresh(), stroke(2, 0, 0.6, [1300, 1000], [2100, 1000]), idle(15), rec(0).depth === 1), rec(0).depth);
  check('the slider: 1 m at the bottom, 100 m at the top, its default in between', near(cutDepthAt(0), 1, 1e-9) && near(cutDepthAt(1), 100, 1e-6) && near(cutDepthAt(cutDepthArea(CUT_DEPTH.def)), CUT_DEPTH.def, 1e-6));
  delete input.cutDepth;
  ridge = false; }

// ---- floorAt and pushOut
fresh();
{ // a carved LINE (half 7.5), a drawn One Line, a shaft, a level
  const mk = (k, x0, z0, x1, z1, half, depth, y, flags, a0 = 1e4, a1 = 0) => S._add(k, x0, z0, x1, z1, half, depth, y, flags, 3, a0, a1, 0, 0, 0);
  const iL = mk(K_LINE, 500, 500, 700, 500, 7.5, 30, 1e4, F_CARVED);
  mk(K_LINE, 500, 600, 520, 600, 0.15, 12, 50, 0);
  mk(K_SHAFT, 800, 800, 0, 0, 3, 20, 50, 0);
  mk(K_LEVEL, 1200, 1200, 0, 0, 40, 0, 1.5, F_CARVED, 0, Math.PI);
  S.clock += 5;            // (well past the strike: the probe would carry the carved core)
  const g = x => map.solidAt(x, 0);
  check('in the 4.25 m band of a carved record: the record\'s floor, never the rim', near(S.floorAt(600, 506, g(600), false), g(600) - 30) && near(S.floorAt(600, 500, g(600), true), g(600) - 30), [S.floorAt(600, 506, g(600), false)]);
  check('... in its core, with the probe (all = false), after 2 s: the ground given', S.floorAt(600, 500, 1.234, false) === 1.234, S.floorAt(600, 500, 1.234, false));
  check('past an end cap: not counted', S.floorAt(495, 500, g(495), true) === g(495) && S.floorAt(705, 500, g(705), true) === g(705), null);
  check('a slot narrower than 1.2 m is never counted', S.floorAt(510, 600, g(510), true) === g(510), null);
  check('a shaft: its floor inside its radius', near(S.floorAt(801, 800, g(801), true), g(801) - 20) && S.floorAt(804, 800, g(804), true) === g(804), null);
  check('a level: y in its sector when all, not in the other half, and with the probe after 2 s no longer', near(S.floorAt(1210, 1210, 9, true), 1.5) && S.floorAt(1210, 1190, 9, true) === 9 && S.floorAt(1210, 1210, 9, false) === 9, null);
  // the blade's shape: in section a V (the face halfway out lies at half the depth; a body's own floor is the bottom
  // line all the way across), in plan a lens (15 m from a closed end of this 200 m cut the taper leaves 0.4375 of the
  // width and of the depth; nothing past the point)
  check('a line is a V in section: halfway out to the rim its face lies at half the depth; a body\'s floor is the bottom line', near(S.floorAt(600, 503.75, g(600), true), g(600) - 15, 0.01) && near(S.floorAt(600, 503.75, g(600), false), g(600) - 30, 0.01), [S.floorAt(600, 503.75, g(600), true) - g(600)]);
  check('a line runs to a point: 15 m from its end 0.4375 of the depth and of the width; its rim there is the ground', near(taperAt(15, 200, 7.5, 0), 0.4375, 1e-6) && near(S.floorAt(515, 500, g(515), true), g(515) - 30 * 0.4375, 0.01) && S.floorAt(515, 500 + 7.5 * 0.4375 + 0.05, g(515), true) === g(515) && S.floorAt(515, 500 + 7.5 * 0.4375 - 0.05, g(515), true) < g(515), [S.floorAt(515, 500, g(515), true) - g(515)]);
  check('the taper: nothing at a closed end, all of it along the middle; a joined end, an open end and an endless line keep their width',
    taperAt(0, 600, 7.5, 0) === 0 && taperAt(600, 600, 7.5, 0) === 0 && taperAt(150, 600, 7.5, 0) === 1 && taperAt(300, 600, 7.5, 0) === 1 && near(taperAt(75, 600, 7.5, 0), 0.75, 1e-6) &&
    taperAt(0, 600, 7.5, F_JOIN_A) === 1 && taperAt(600, 600, 7.5, F_JOIN_A) === 0 && taperAt(600, 600, 7.5, F_JOIN_B) === 1 && taperAt(0, 600, 7.5, F_INFINITE) === 1 && taperAt(600, 600, 7.5, F_RAY) === 1 && taperAt(0, 600, 7.5, F_RAY) === 0 &&
    near(taperAt(1, 4, 0.75, 0), 0.75, 1e-6) && taperAt(2, 4, 0.75, 0) === 1, null);
  S.records[iL * REC + R_HEAL] = 0.5; S.gen++;
  check('healed halfway: halfway back to the ground', near(S.floorAt(600, 500, g(600), true), g(600) - 15), S.floorAt(600, 500, g(600), true));
  S.records[iL * REC + R_HEAL] = 0; S.gen++;
  // random records, random points: the buckets agree with the plain loop
  let rs = 12345; const rnd = () => (rs = (rs * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let n = 0; n < 120; n++) { const x = rnd() * 3072, z = rnd() * 3072, a = rnd() * 6.28, L = 5 + rnd() * 300, k = n % 3 === 0 ? K_SHAFT : n % 7 === 0 ? K_LEVEL : K_LINE;
    mk(k, x, z, x + Math.cos(a) * L, z + Math.sin(a) * L, 1 + rnd() * 10, 5 + rnd() * 40, 1e4, (n % 5 === 0 ? F_INFINITE : n % 11 === 0 ? F_RAY : 0), 1e4, rnd() * 6); }
  let bad = 0; for (let n = 0; n < 10000; n++) { const x = rnd() * 3072, z = rnd() * 3072, g0 = map.solidAt(x, z); for (const all of [true, false]) if (S.floorAt(x, z, g0, all) !== S.floorAtAll(x, z, g0, all)) bad++; }
  check('the buckets give the plain loop\'s answers on 10000 random points', bad === 0, bad);
  fresh(); mk(K_LINE, 500, 500, 700, 500, 7.5, 30, 1e4, F_CARVED);
  const pushed = S.pushOut(600, 506.5, g(600) - 5, 1.5), py = S.push[1];
  // (5 m under the rim of a 30 m V the faces stand 7.5 x 25 / 30 = 6.25 m from the middle: a body of 1.5 m is kept 4.75 m out)
  check('pushOut keeps a body r inside a cut\'s leaning faces at its height, below the rim', pushed === 1 && near(py, -(6.5 - (7.5 * 25 / 30 - 1.5)), 0.01) && S.pushOut(600, 506.5, g(600) + 1, 1.5) === 0, { pushed, py }); }

// ---- tick runs without the Sword chosen
fresh();
{ stroke(1, 0, 0.5, [1000, 990], [1020, 970]); input.sel = FIRE; sawEvents.length = 0;
  let first = -1, rel = -1; const born = rec(0).born;
  for (let f = 0; f < 120; f++) { frame(); collect(); if (f === 0) first = S.nEvents; for (let k = 0; k < S.nEvents; k++) if (S.events[k * EV + V_TYPE] === E_RELEASE && rel < 0) rel = S.clock; }
  check('tick runs while another power is chosen: no events left over, the release arrives at born + hold', first === 0 && near(rel - born, 1, 0.05) && (rec(0).flags & F_RELEASED), { first, rel, born }); }

// ---- the Time Cut
fresh();
{ stroke(2, 4, swordAreaFor(2, 4, Infinity), [960, 950], [1040, 950]); idle(15);
  const stopB = [0, 1, 2, 3, 4, 5, 6, 7].map(k => brushes.slice(k * 12, k * 12 + 12)).find(b => b[3] === 16 && Math.round(b[7]) === 3);
  check('a stroke stops time beyond the line: a half-plane brush whose dx, dz points away from the player, the whole map', !!stopB && near(stopB[4], 0, 1e-3) && near(stopB[5], -1, 1e-3) && stopB[2] >= 1e5 - 1, stopB && [...stopB]);
  check('... the player\'s side runs, the far side is stopped', near(P.timeAt(1000, 1100).scale, 1, 1e-6) && P.timeAt(1000, 800).scale < 0.05 && S.timeAt(1000, 800).scale < 0.05, [P.timeAt(1000, 1100), P.timeAt(1000, 800)]);
  check('... the post greys the far half along the line', S.post[1] > 0.3 && S.post[2] !== 0, [...S.post]);
  stroke(2, 4, 0.5, [900, 900], [960, 880]); stroke(2, 4, 0.5, [1050, 900], [1100, 860]);
  const pend = [0, 1].map(rec);
  check('two severing strokes make two pending LINEs exactly A -> B', S.count === 2 && pend.every(r => r.flags & F_PENDING) && near(pend[0].x0, 900) && near(pend[1].z1, 860), pend);
  const h = stroke(2, 4, 0.5, [900, 1050], [960, 1060]);
  check('a stroke on the running side is refused ("beyond the line")', S.count === 2 && h === 'beyond the line', { h, count: S.count });
  sawEvents.length = 0; tap(2, 4, 0.5); collect();
  const cuts = sawEvents.filter(e => e[V_TYPE] === E_CUT).length;
  check('a tap lets them all land in one frame and resumes', cuts === 2 && [0, 1].every(i => !(rec(i).flags & F_PENDING)) && P.timeAt(1000, 800).scale > 0.9, { cuts });
  fresh(); stroke(2, 4, swordAreaFor(2, 4, Infinity), [960, 950], [1040, 950]); idle(15); stroke(2, 4, 0.5, [900, 900], [960, 880]);
  input.sel = FIRE; sawEvents.length = 0; for (let f = 0; f < 260; f++) { frame(); collect(); }
  check('a stop ends by itself at 8 s and its pending cut lands, the Sword not chosen', !S._stop.on && sawEvents.some(e => e[V_TYPE] === E_CUT) && !(rec(0).flags & F_PENDING), { on: S._stop.on, n: sawEvents.length }); }

// ---- review fixes: an angled stop resumes on a tap; the rift's seal spares newer portals; V_REC through a removal
fresh();
{ stroke(2, 4, swordAreaFor(2, 4, Infinity), [960, 990], [1040, 910]); idle(15);
  const frozen = P.timeAt(900, 850).scale; tap(2, 4, 0.5); idle(1);
  check('a Time Cut drawn at an angle: a tap lets time run again beyond the line', frozen < 0.05 && P.timeAt(900, 850).scale > 0.9, { frozen, after: P.timeAt(900, 850) });
  fresh(); stroke(2, 3, 0.5, [1000, 980], [1030, 950]); idle(15);
  const mine = [{ x: 900, z: 900, open: 0 }, { x: 960, z: 900, open: 0 }]; P._ends.length = 0; P._ends.push(...mine); P._plife = 45;
  input.sel = FIRE; idle(200);
  check('a rift sealing leaves the portals the player opened since', P._ends.length === 2 && P._ends[0] === mine[0], P._ends.length);
  fresh(); input.sel = SWORD;
  const a = S._add(K_LINE, 100, 100, 120, 100, 0.3, 6, 50, 0, 3, 1e4, 0, 0, 0, 0), b = S._add(K_LINE, 200, 100, 220, 100, 0.3, 6, 50, 0, 3, 1e4, 0, 0, 0, 0);
  S._recEvent(E_CUT, b); S._send(); const at = S.nEvents - 1; S._remove(a);
  check('an event keeps pointing at its record when another is removed', S.events[at * EV + 1] === 0 && S.records[0 * REC + R_X0] === 200, S.events[at * EV + 1]); }

// ---- the swing's blow (phase 0.5) lands on the cut (realm I's played from BLOW_FROM: its raise shows, review 6)
fresh();
{ tap(1, 0, 0.5); const w1 = S._swing, p1 = w1.t / w1.T;
  fresh(); tap(2, 0, swordAreaFor(2, 0, 600)); let k0 = S._swing.kind, at = -1, same = true;
  for (let f = 0; f < 20 && at < 0; f++) { const n = S.count; frame(); if (S._swing.kind !== k0) same = false; if (S.count > n) at = S._swing.t / S._swing.T; }
  check('the swing\'s blow lands with the cut: realm I from BLOW_FROM, its raise showing first; realm II\'s intent swing reaches 0.5 at the strike, never restarted', near(p1, BLOW_FROM, 0.01) && near(at, 0.5, 0.15) && same, { p1, at, same }); }

// ---- the rift seals
fresh();
{ stroke(2, 3, 0.5, [1000, 980], [1030, 950]); sawEvents.length = 0; input.sel = FIRE; for (let f = 0; f < 220; f++) { frame(); collect(); }
  const r = rec(0);
  check('the rift seals at 6 s: E_SEAL, and a hairline seam LINE', sawEvents.some(e => e[V_TYPE] === E_SEAL) && r.kind === K_LINE && (r.flags & F_SEAM) && near(r.half, 0.15) && P._ends.length === 0, r); }

// ---- Iaido: one THING, still for 0.6 s
fresh();
{ sawEvents.length = 0; tap(1, 3, swordAreaFor(1, 3, 20)); collect();
  const e = sawEvents.find(v => v[V_TYPE] === E_THING);
  check('Iaido: one E_THING along the dash, V_DELAY 0.6, reach 2, its plane rising 25 degrees to the right, no record', !!e && e[V_DELAY] > 0.59 && e[V_REACH] === 2 && near(e[V_NY], Math.cos(25 * Math.PI / 180), 1e-3) && S.count === 0 && S.dash.on, e && [...e]); }

// ---- realm switch mid-stroke does nothing to the stroke
fresh();
{ input.realm = 1; input.ability = 0; const c = input.cast; setAim(1000, 990); c.down = true; c.pressed = true; c.heldMs = 0; frame(); c.pressed = false;
  input.realm = 2; input.ability = 3; for (let k = 1; k < 10; k++) { c.heldMs = k * 40; setAim(1000 + k * 3, 990); frame(); }
  check('the Sword is busy while a stroke is held (the realm switch is refused)', S.busy(), null);
  c.down = false; c.released = true; frame(); c.released = false;
  check('... and the stroke strikes as it was begun (realm I, One Line)', S.count === 1 && rec(0).kind === K_LINE && near(rec(0).half, 0.15), rec(0)); input.realm = 1; input.ability = 0; }

// ---- the full list: merge, fold
fresh();
{ for (let n = 0; n < 520; n++) S._add(n % 2 ? K_LEVEL : K_LINE, 10 + n, 10, 20 + n, 10, n % 2 ? 5 : 0.3, 3, 50, 0, 3, 1e4, 6.28, 0, 0, 0);
  const folded = Array.from({ length: S.count }, (_, i) => rec(i)).filter(r => r.flags & F_FOLDED).length;
  check('a full list folds its oldest records (levels too) and never passes 512', S.count <= MAX_RECORDS && folded > 0, { count: S.count, folded });
  idle(1); const after = Array.from({ length: S.count }, (_, i) => rec(i)).filter(r => r.flags & F_FOLDED).length;
  check('... folded records leave on the next frame', after === 0 && S.count < MAX_RECORDS, { count: S.count, after });
  fresh(); let prev = -1;
  for (let n = 0; n < 600; n++) { const i = S._add(K_LINE, 100 + n * 4, 100, 104 + n * 4, 100, 0.3, 6, 50, 0, 3, 1e4, 0, 0, 0, 0); if (prev >= 0 && i >= 0) S._join(prev, i); prev = i; if (S._fly) S._fly.last = -1; }
  const recs = Array.from({ length: S.count }, (_, i) => rec(i)), longest = Math.max(...recs.map(r => Math.hypot(r.x1 - r.x0, r.z1 - r.z0)));
  check('a straight joined path past 512 records: straight runs merge, nothing is folded', S.count < MAX_RECORDS && !recs.some(r => r.flags & F_FOLDED) && longest > 100, { count: S.count, longest }); }

// ---- review 1 (tools/workflows/sword/review-1/core.json)
// core-13: with the list nearly full, a held Flying Sword (and the Swarm) keeps every joint of its groove
for (const realm of [1, 2]) {
  fresh(); for (let n = 0; n < 490; n++) S._add(K_LEVEL, 100 + (n % 40) * 60, 2600 + Math.floor(n / 40) * 30, 0, 0, 5, 0, 50, 0, 0, 0, 6.28, 0, 0, 0);
  input.sel = SWORD; input.realm = realm; input.ability = 2; input.area = 0.5; const c = input.cast;
  setAim(900, 980); c.down = true; c.pressed = true; c.heldMs = 0; c.cancelled = false; frame(); c.pressed = false;
  let lo = 1e9, hi = 0;
  for (let k = 0; k < 170; k++) { c.heldMs += 33.3; setAim(900 + k, 980 + 15 * Math.sin(k / 20)); frame(); lo = Math.min(lo, S.count); hi = Math.max(hi, S.count); }
  c.down = false; c.released = true; frame(); c.released = false;
  const half = realm === 2 ? 12 : 0.3, gr = []; for (let i = 0; i < S.count; i++) { const r = rec(i); if (r.kind === K_LINE && near(r.half, half)) gr.push(r); }
  let joints = 0, lost = 0;
  for (const a of gr) for (const b of gr) if (a !== b && Math.abs(a.x1 - b.x0) < 1e-3 && Math.abs(a.z1 - b.z0) < 1e-3) { joints++; if (!(a.flags & F_JOIN_B) || !(b.flags & F_JOIN_A)) lost++; }
  check('core-13: a held ' + (realm === 2 ? 'Swarm' : 'Flying Sword') + ' with the list nearly full keeps every joint of its groove', joints > 3 && lost === 0, { realm, joints, lost, grooves: gr.length, list: [lo, hi] });
}
// core-10: a released record and a fresh one in line do not merge (the fresh span keeps its own release)
fresh();
{ const a = S._add(K_LINE, 100, 100, 104, 100, 0.3, 6, 50, F_RELEASED, 3, 1e4, 0, 0, 0, 0); idle(1);
  const b = S._add(K_LINE, 104, 100, 108, 100, 0.3, 6, 60, 0, 3, 1e4, 0, 0, 0, 0); S._join(a, b);
  const c2 = S._add(K_LINE, 108, 100, 112, 100, 0.3, 6, 70, 0, 3, 1e4, 0, 0, 0, 0); S._join(b, c2);
  for (let n = 0; n < 520 && S.count < 497; n++) S._add(K_LEVEL, 100 + (n % 40) * 60, 2600 + Math.floor(n / 40) * 30, 0, 0, 5, 0, 50, 0, 0, 0, 6.28, 0, 0, 0);
  const lines = Array.from({ length: S.count }, (_, i) => rec(i)).filter(r => r.kind === K_LINE && near(r.half, 0.3));
  const rel = lines.filter(r => r.flags & F_RELEASED), freshL = lines.filter(r => !(r.flags & F_RELEASED));
  check('core-10: a released record does not swallow a fresh one in line; fresh ones merge, at the higher top', rel.length === 1 && near(rel[0].x1, 104) && freshL.length === 1 && near(freshL[0].x0, 104) && near(freshL[0].x1, 112) && near(freshL[0].y, 70), lines.map(r => [r.x0, r.x1, r.flags, r.y])); }
// core-05: a body walking along a cleft's bottom line toward its points stays between its faces while it is under
// the rim, is never lifted faster than the bottom line rises (no pop up to the rim), and walks out at the point
for (const [half, flags, speed] of [[4, 0, 5], [4, 0, 20], [4, 0, 60], [8, F_CARVED, 5], [8, F_CARVED, 25]]) {
  fresh(); S._add(K_LINE, 1000, 1500, 1080, 1500, half, 60, 1e4, flags, 3, 1e4, 0, 0, 0, 0);
  const T = Math.min(40, Math.max(20, 8 * half)), steep = 2 * 60 / T;      // (the bottom line's steepest rise, at the point)
  let x = 1040, z = 1500 + half * 0.3, y = S.floorAt(x, z, map.solidAt(x, z), false), wide = 0, jump = 0, deep = 0, ends = 0;
  for (let k = 0; k < 120; k++) {
    const x0 = x;
    x += (k < 60 ? -speed : speed) / 30;                                    // toward A for 1 s, then toward B
    if (S.pushOut(x, z, y, 0.35)) { x += S.push[0]; z += S.push[1]; }
    const g2 = map.solidAt(x, z), fl = S.floorAt(x, z, g2, false), u = x - 1000;
    if (y < g2 - 0.5 && u > 0 && u < 80) wide = Math.max(wide, Math.abs(z - 1500) - half * taperAt(u, 80, half, 0));
    jump = Math.max(jump, fl - y - steep * Math.abs(x - x0));
    y = fl;                                                                  // (a body's floor where it stands: the bottom line)
    deep = Math.max(deep, g2 - y); if ((u <= 0 || u >= 80) && y >= g2 - 1e-6) ends++;
  }
  check('core-05: walking at ' + speed + ' m/s along a ' + (flags ? 'carved' : 'drawn') + ' cleft into its points: between its faces, up its bottom line, never popped to the rim', wide < 1e-3 && jump < 0.02 && deep > 50 && (speed < 40 || ends > 0), { half, speed, wide: +wide.toFixed(3), jump: +jump.toFixed(3), deep: +deep.toFixed(1), ends });
}
// core-05: a body in a hollow beside a cleft (not at its depth) is left alone
fresh(); S._add(K_LINE, 1000, 1500, 1080, 1500, 4, 60, 1e4, 0, 3, 1e4, 0, 0, 0, 0);
check('core-05: a body 1 m down in a hollow 3 m beyond a cleft\'s end is not pulled into it', !S.pushOut(997, 1500, map.solidAt(997, 1500) - 1, 0.35), Array.from(S.push));
// show-2: the Sky Piercer's twelve swords dive from 300 m onto the aim in 0.3 s
fresh(); setAim(1000, 980);
{ tap(2, 2, 0.5); const ys = [];
  for (let k = 0; k < 20; k++) { frame(); const f = []; for (let i = 0; i < S.nFx; i++) if (S.fx[i * 16] === 3) f.push(S.fx[i * 16 + 5]); if (f.length) ys.push([f.length, Math.max(...f), Math.min(...f)]); }
  const g = map.solidAt(1000, 980);
  check('show-2: twelve Sky Piercer swords written every frame, falling from about 300 m to the ground', ys.length >= 6 && ys.every(v => v[0] === 12) && ys[0][1] > g + 200 && ys[ys.length - 1][1] < g + 40 && ys.every((v, i) => !i || v[1] <= ys[i - 1][1] + 1e-3), ys.map(v => v.map(n => +n.toFixed(0)))); }

// spec-1: the Crescent's ring is round the player; a drawn Crescent reaches what was pressed on (a trunk 20 m ahead)
fresh();
{ const m = P.reticle; input.sel = SWORD; input.realm = 1; input.ability = 1; input.area = swordAreaFor(1, 1, 8); setAim(1000, 980); frame();
  const before = { x: m.x, z: m.z, r: m.r };
  stroke(1, 1, swordAreaFor(1, 1, 8), [1000, 980], [1012, 985]); const r0 = rec(0), ev = S.events, hitTrunk = [];
  check('spec-1: before the press the Crescent\'s ring is round the player, the slider\'s 8 m', near(before.x, 1000) && near(before.z, 1000) && near(before.r, 8, 0.05), before);
  check('spec-1: a drawn Crescent reaches out past what was pressed on, round the player', r0.kind === K_LEVEL && near(r0.x0, 1000) && near(r0.z0, 1000) && r0.half >= 21.9, r0);
  fresh(); input.realm = 1; input.ability = 1; input.area = swordAreaFor(1, 1, 8); const c = input.cast; setAim(1000, 980); c.down = true; c.pressed = true; c.heldMs = 0; frame(); c.pressed = false;
  for (let k = 1; k <= 12; k++) { c.heldMs = k * 33; setAim(1000 + k, 980 + k * 0.4); frame(); }
  check('spec-1: while held the ring is round the player out past A, the arrow along B\'s bearing', near(m.x, 1000) && near(m.z, 1000) && m.r > 21.9 && m.arrow > 21.9 && m.dz < 0, { x: m.x, z: m.z, r: m.r, arrow: m.arrow, dx: m.dx, dz: m.dz });
  c.down = false; c.released = true; frame(); c.released = false; collect();
  const e = sawEvents.length - 1, se = sawEvents[e], ex = new Float32Array(24); ex.set(se);
  check('spec-1: ... and its cut takes the trunk it was pressed on', eventHits(ex, 0, 1000, map.solidAt(1000, 980), map.solidAt(1000, 980) + 8, 980, 0.3), Array.from(se.slice(0, 12))); }
// spec-7: realm II's mark before a press is at the Sword's own aim, 300 m out, not the 150 m reticle
fresh();
{ input.sel = SWORD; input.realm = 2; input.ability = 0; input.area = 0.5; setAim(1000, 700); frame();
  check('spec-7: realm II\'s mark before a press sits at the aim (300 m), not 150 m', near(P.reticle.z, 700, 0.5) && near(P.reticle.x, 1000, 0.5), { x: P.reticle.x, z: P.reticle.z }); }
// core-11: floorAt beyond the grid uses the edge bucket and still counts a whole line
fresh();
{ S._add(K_LINE, -500, 1500, 3500, 1500, 7.5, 60, 1e4, F_INFINITE | F_CARVED, 20, 1e4, 0, 0, 0, 0);
  const g = map.solidAt(3300, 1500), f = S.floorAt(3300, 1500, g, true), f2 = S.floorAt(3300, 1600, map.solidAt(3300, 1600), true);
  check('core-11: floorAt beyond the window still counts a whole line there, and nothing beside it', f < g - 50 && near(f2, map.solidAt(3300, 1600)), { f, g, f2 }); }

// ---- shift, reset
fresh();
{ stroke(1, 0, 0.5, [1000, 990], [1020, 970]); const a = rec(0); S.shift(100, -50); const b = rec(0);
  check('shift moves the records with the window', near(b.x0, a.x0 - 100) && near(b.z0, a.z0 + 50) && near(b.x1, a.x1 - 100), [a, b]);
  S.warm = 2; S.realm = 2; S.ability = 3; S.reset();
  check('reset empties, and keeps warm, the realm and the ability', S.count === 0 && S.nEvents === 0 && S.warm === 2 && S.realm === 2 && S.ability === 3, { c: S.count, w: S.warm }); }

// ---- no garbage per frame (each the least of several windows: the heap's own noise on a busy machine is as large as
// the bounds; garbage made every frame shows in every window: review core-01)
{
  const heap = () => { global.gc(); global.gc(); return process.memoryUsage().heapUsed; };
  const least = (n, setup, run) => { let b = Infinity; for (let k = 0; k < n; k++) { setup(); const a = heap(); run(); b = Math.min(b, heap() - a); } return b; };
  const c = input.cast;
  const fly = least(3, () => {
    fresh(); input.sel = SWORD; input.realm = 1; input.ability = 2; input.area = 0.5;
    setAim(1000, 980); c.down = true; c.pressed = true; c.heldMs = 0; frame(); c.pressed = false;
    for (let k = 0; k < 60; k++) { c.heldMs += 33; setAim(1000 + 20 * Math.sin(k / 9), 980 - k * 0.2); frame(); }
  }, () => { for (let k = 0; k < 600; k++) { c.heldMs += 33; setAim(1000 + 30 * Math.sin(k / 15), 970 + 20 * Math.cos(k / 21)); frame(); } });
  c.down = false; c.released = true; frame(); c.released = false;
  check('no garbage: 600 frames of a held Flying Sword (records made along the way; the least of 3)', fly < 64 * 1024, { kb: (fly / 1024).toFixed(1), records: S.count });
  const heal = least(3, () => {
    fresh(); for (let n = 0; n < 100; n++) S._add(K_LINE, 500 + n * 5, 500, 520 + n * 5, 540, 1.5, 10, 50, 0, 3, 1e4, 0, 0, 0, 0);
    input.sel = FIRE; P._pulse(60, 750, 520, 400, 16, 0, 0, 0.01, 2, 0, 1, undefined, undefined, 0, true); idle(30);
  }, () => idle(600));
  check('no garbage: 600 frames with 100 records under a rewind brush (the heal; the least of 3)', heal < 64 * 1024, { kb: (heal / 1024).toFixed(1), healed: rec(0).heal });
  input.sel = SWORD;
  // nothing made at all by the Sword's own per-frame calls (no GC inside a window: heapUsed counts what is allocated)
  fresh(); input.sel = SWORD; input.realm = 1; input.ability = 0; input.area = 0.5;
  const folkMock = { creatures: Array.from({ length: 40 }, (_, k) => ({ x: 1000 + k, y: 3, z: 950, kind: k % 2 ? 0 : 15, scale: 1, yaw: 0.4, K: { h: k % 2 ? 1.74 : 1.7 } })), houses: Array.from({ length: 40 }, (_, k) => ({ x: 900 + k * 9, y: 3, z: 940, yaw: 0.3, w: 6, d: 5, hh: 3, damage: k % 3 ? 0 : 0.6 })) };
  const camA = { x: 1000, y: 6, z: 1006, dx: 0, dy: -0.15, dz: -0.99, _d: 6 }, c0 = input.cast; c0.down = false; c0.pressed = false; c0.released = false;
  const step = n => { for (let k = 0; k < n; k++) { S.tick(1 / 30, player, cam); S.cast(1 / 30, input, player, aim, cam, 3072); S.aimAt(camA, map, folkMock, null); } };
  // (long enough for the engine to optimise them: unoptimised code boxes every number it works out, which the game's frames soon leave behind)
  step(30000);
  let m = Infinity; for (let k = 0; k < 5; k++) { global.gc(); const m0 = process.memoryUsage().heapUsed; step(2000); m = Math.min(m, process.memoryUsage().heapUsed - m0); }
  check('no allocation at all: 2000 frames of tick, cast (the Sword chosen, idle) and aimAt over 40 folk and 40 houses (the least of 5)', m < 16 * 1024, { bytes: m });
}

// (these two use maps of their own: after the garbage checks, whose code they would make see more than one map)
// spec-2: the aim meets a far mountain on foot (616 m), not a point in the air 160 m out
{ const far = { size: 3072, cell: 3, solidAt: (x, z) => z < 400 ? 2 + Math.min(300, (400 - z) * 2) : 2 };     // a wall rising from z 400, 300 m high
  const P2 = new Powers(new Float32Array(96)); P2.setMap(far); const S2 = P2.sword;
  const c2 = { x: 1000, y: 5, z: 1016, dx: 0, dy: 0.004, dz: -1, _d: 0 }, l = Math.hypot(c2.dx, c2.dy, c2.dz); c2.dx /= l; c2.dy /= l; c2.dz /= l;
  const a = S2.aimAt(c2, far, null, null);
  check('spec-2: on foot the aim meets the mountain 616 m away', a.hit && a.z < 400 && a.z > 380 && a.dist > 600, { hit: a.hit, z: a.z, y: a.y, dist: a.dist });
  c2.dy = 0.6; const b = S2.aimAt(c2, far, null, null);
  check('spec-2: an aim at the sky meets nothing (and the cast puts it on the ground)', !b.hit, { hit: b.hit }); }
// core-06: flight's floor is the cut floor: main.js hands the player the Sword's floorAt, and a flyer skims a levelled
// hill's new plain rather than the hill that was there
{ const src = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  const wired = /const heightAt = \(x, z\) => sword\.floorAt\(x, z, map\.solidAt\(x, z\), true\);/.test(src) && /around\.heightAt = heightAt;/.test(src);
  const hill = { size: 3072, cell: 3, solidAt: (x, z) => 2 + Math.max(0, 100 - Math.hypot(x - 1500, z - 1500)) };
  const P3 = new Powers(new Float32Array(96)); P3.setMap(hill); const S3 = P3.sword;
  S3._add(K_LEVEL, 1500, 1500, 0, 0, 120, 0, 10, F_CARVED, 0, 0, 6.283185307179586, 0, 0, 0);
  const heightAt = (x, z) => S3.floorAt(x, z, hill.solidAt(x, z), true), pl = new Player();
  pl.x = 1500; pl.z = 1500; pl.y = 110; pl.flying = true; pl.onGround = false;
  const around = () => ({ solid: heightAt(pl.x, pl.z), water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX: 0, flowZ: 0, shockX: 0, shockZ: 0, heightAt, top: 1400 });
  let lowest = 1e9; for (let k = 0; k < 300; k++) { pl.update(1 / 30, { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: true }, 0, around(), -0.6); lowest = Math.min(lowest, pl.y); }
  check('core-06: main.js gives flight the cut floor, and a flyer comes down onto a levelled hill\'s plain (10 m), well below its old top (102 m: a flyer over the old floor never comes under 102.6)', wired && lowest < 60, { wired, lowest: +lowest.toFixed(1), flying: pl.flying }); }

// ---- Iaido: as far as 500 m (last: its long strokes ahead of the allocation check above left it a number a frame; the owner on build 933: "the laido dash stops at 145m make it up to 500 meters")
fresh();
{ stroke(1, 3, swordAreaFor(1, 3, 500), [1000, 990], [1000, 550]);
  const D = S.dash, L1 = Math.hypot(D.x1 - D.x0, D.z1 - D.z0);
  fresh(); aim.hit = false; stroke(1, 3, swordAreaFor(1, 3, 500), [1000, 990], [1090, 880]); aim.hit = true;
  const L2 = Math.hypot(S.dash.x1 - S.dash.x0, S.dash.z1 - S.dash.z0);
  fresh(); stroke(1, 3, swordAreaFor(1, 3, 100), [1000, 990], [1000, 550]);
  const L3 = Math.hypot(S.dash.x1 - S.dash.x0, S.dash.z1 - S.dash.z0);
  check('Iaido: aimed at the ground 450 m off it dashes 450 m; at the sky as far as the slider (500 m); the slider at 100 m holds it there', near(L1, 450, 2) && near(L2, 500, 3) && near(L3, 100, 3), { L1, L2, L3 }); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
