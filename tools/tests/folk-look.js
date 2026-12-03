// Pictures of the villagers, animals, houses and thrown weapons (src/gpu/folk.js), set out by hand: a line-up of
// every kind in its states, a little village in every style and state, arrows, spears and stones in flight and stuck,
// then the lot seen from 40 m and from 250 m up.
// node tools/phys.cjs tools/tests/folk-look.js --url "?place=prairie&nogov" --out shots/folk.png --w 1204 --h 540
// (?sets=people,animals,... picks the pictures; ?at=x,z where; ?yaw=0.8 the way it looks; ?grass keeps the plants on
// in the close pictures)
const prm = new URLSearchParams(location.search);
const F = g.engine.folk;
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const Y = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const sets = (prm.get('sets') || 'people,states,animals,beasts,beasts2,small,village,damaged,ruins,fire,burnt,snowy,shots,mid,high').split(',');
const ground = (x, z) => g.map.solidAt(x, z);
// the way the eye looks, and its right
const fx = Math.sin(Y), fz = -Math.cos(Y), rx = Math.cos(Y), rz = Math.sin(Y);
// (in a world the window moves under the player now and then: positions are kept where they were in the world)
const wp = g.engine.worldPos, w0 = [wp[0], wp[1]];
const at = (side, ahead) => [sx + w0[0] - wp[0] + rx * side + fx * ahead, sz + w0[1] - wp[1] + rz * side + fz * ahead];
const out = {};
g.pause(true); await h.run(10);
F.hold = true;
g.engine.parts.figure = false;

function creature(i, o) {
  const a = F.creatures, k = i * 24;
  a.fill(0, k, k + 24);
  const gy = ground(o.x, o.z);
  a[k] = o.x; a[k + 1] = gy + (o.up || 0); a[k + 2] = o.z; a[k + 3] = o.yaw ?? Y + Math.PI;
  a[k + 4] = o.kind; a[k + 5] = o.phase ?? 1.0; a[k + 6] = o.speed || 0; a[k + 7] = o.seed ?? ((i * 0.618 + 0.11) % 1);
  a[k + 8] = o.tilt || 0; a[k + 9] = o.tumble || 0; a[k + 10] = o.act || 0; a[k + 11] = o.at || 0; a[k + 12] = o.look || 0;
  a[k + 13] = o.heat || 0; a[k + 14] = o.char || 0; a[k + 16] = o.frozen || 0; a[k + 17] = o.wet || 0; a[k + 18] = o.hurt || 0;
  a[k + 19] = o.mark || 0; a[k + 20] = o.scale || (o.kind === 1 ? 0.65 : 1); a[k + 21] = o.weapon || 0; a[k + 22] = gy;
}
function house(i, o) {
  const a = F.houses, k = i * 16;
  a.fill(0, k, k + 16);
  const DIMS = [[6, 5, 3.0], [6, 5, 2.4], [7, 5.5, 2.8], [9, 12, 4.0], [1.8, 1.8, 0.8], [5.5, 5.5, 1.7]][o.style];
  a[k] = o.x; a[k + 1] = ground(o.x, o.z); a[k + 2] = o.z; a[k + 3] = o.yaw ?? Y + Math.PI;
  a[k + 4] = o.w || DIMS[0]; a[k + 5] = o.d || DIMS[1]; a[k + 6] = o.h || DIMS[2]; a[k + 7] = o.style; a[k + 8] = o.seed ?? ((i * 0.37 + 0.2) % 1);
  a[k + 9] = o.damage || 0; a[k + 10] = o.char || 0; a[k + 11] = o.burning || 0; a[k + 12] = o.frozen || 0; a[k + 13] = o.snow || 0; a[k + 14] = 1.5;
}
function shot(i, o) {
  const a = F.shots, k = i * 8, l = Math.hypot(...o.dir);
  a[k] = o.x; a[k + 1] = o.y; a[k + 2] = o.z; a[k + 3] = o.kind; a[k + 4] = o.dir[0] / l; a[k + 5] = o.dir[1] / l; a[k + 6] = o.dir[2] / l; a[k + 7] = o.vis ?? 1;
}
function clear() { F.nCreatures = 0; F.nHouses = 0; F.nShots = 0; }
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) {
    g.player.y = ground(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  }
  await h.run(2);
  await h.shot(name);
  out[name] = { tris: g.engine.counts.tris, draws: g.engine.counts.draws };
}
// a line of creatures across the view, `gap` apart, `ahead` metres in front of the focus
function line(list, gap, ahead = 0) {
  list.forEach((o, i) => { const [x, z] = at((i - (list.length - 1) / 2) * gap, ahead); creature(i, { x, z, ...o }); });
  F.nCreatures = list.length;
}
const side = Y + Math.PI / 2;     // facing right across the picture
const close = !prm.has('grass');

if (sets.includes('people')) {
  clear(); g.engine.parts.plants = !close;
  line([
    { kind: 0, speed: 1.3, phase: 1.2, look: 0.4 },
    { kind: 1, speed: 3.2, phase: 2.0 },
    { kind: 2, weapon: 1 },
    { kind: 2, weapon: 1, act: 2, at: 0.5 },
    { kind: 3, weapon: 2 },
    { kind: 3, weapon: 2, act: 2, at: 0.55 },
    { kind: 0, act: 1, at: 0.5, speed: 3.5, phase: 0.5 },
    { kind: 0, act: 2, at: 0.35 },
    { kind: 0, act: 3, at: 0.5 },
    { kind: 0, act: 4, at: 0.5, weapon: 3, seed: 0.9 },
    { kind: 0, weapon: 3, seed: 0.42 },
  ], 1.15);
  await view('people', ...at(0, 0), Y, 0.12, 8.5);
  await view('people-side', ...at(0, 0), Y + 0.9, 0.2, 7);
}
if (sets.includes('states')) {
  clear(); g.engine.parts.plants = !close;
  line([
    { kind: 0, tilt: 1, mark: 4 },
    { kind: 0, up: 1.6, tumble: 1.3, tilt: 0.3 },
    { kind: 0, heat: 1, act: 1, at: 0.5 },
    { kind: 0, char: 1 },
    { kind: 0, frozen: 1, speed: 1.3, phase: 1.0 },
    { kind: 0, wet: 1 },
    { kind: 0, hurt: 1 },
    { kind: 0, mark: 1 },
    { kind: 0, mark: 2 },
    { kind: 2, weapon: 1, mark: 3 },
    { kind: 0, mark: 1.5, tilt: 0.5 },
  ], 1.25);
  await view('states', ...at(0, 0), Y, 0.15, 9);
}
if (sets.includes('animals')) {
  clear(); g.engine.parts.plants = !close;
  const list = [[10, 0.1], [10, 0.9], [11], [12], [13], [14], [15], [16], [17], [18], [19, 0.2], [19, 0.7]];
  const gaps = [2.2, 2.2, 1.8, 1.6, 2.8, 3.0, 2.6, 1.0, 2.4, 1.2, 1.6, 1.6];
  let s = -gaps.reduce((a, b) => a + b, 0) / 2;
  list.forEach(([kind, seed], i) => { s += gaps[i] / 2; const [x, z] = at(s, 2); creature(i, { x, z, kind, seed: seed ?? 0.3, yaw: side }); s += gaps[i] / 2; });
  F.nCreatures = list.length;
  await view('animals', ...at(0, 0), Y, 0.12, 22);
}
if (sets.includes('beasts')) {
  clear(); g.engine.parts.plants = !close;
  line([
    { kind: 15, yaw: side, speed: 1.6, phase: 0.8 },
    { kind: 15, yaw: side, speed: 4.5, phase: 2.0, seed: 0.5 },
    { kind: 15, yaw: side, speed: 11, phase: 1.0, seed: 0.85 },
    { kind: 15, yaw: side, act: 3, at: 0.4, seed: 0.62 },
  ], 2.6, 1);
  await view('horses', ...at(0, 0), Y, 0.1, 10);
}
if (sets.includes('beasts2')) {
  clear(); g.engine.parts.plants = !close;
  line([
    { kind: 10, yaw: side, act: 1, at: 0.5, seed: 0.1 },
    { kind: 11, yaw: side, act: 2, at: 0.42 },
    { kind: 14, yaw: side, tilt: 1, mark: 4 },
    { kind: 17, yaw: side, heat: 1 },
    { kind: 11, yaw: side, frozen: 1, speed: 2, phase: 1 },
    { kind: 12, yaw: side, act: 2, at: 0.5 },
    { kind: 19, yaw: side, wet: 1, act: 1, at: 0.5, seed: 0.2 },
    { kind: 13, yaw: side, speed: 2.4, phase: 2.2 },
  ], 2.6, 1);
  await view('beasts', ...at(0, 0), Y, 0.12, 13);
}
if (sets.includes('small')) {
  clear(); g.engine.parts.plants = !close;
  line([
    { kind: 18, yaw: side },
    { kind: 18, yaw: side, up: 1.2, speed: 6, phase: 1.5 },
    { kind: 18, yaw: side, up: 1.5, speed: 6, phase: 4.0, seed: 0.8 },
    { kind: 16, yaw: side },
    { kind: 16, yaw: side, speed: 3, phase: 1.6 },
    { kind: 16, yaw: side, act: 3, at: 0.5 },
    { kind: 18, yaw: side, act: 1, at: 0.5, seed: 0.9 },
  ], 0.8, 1);
  await view('small', ...at(0, 0), Y, 0.25, 4.5);
}
if (sets.includes('zoo')) {
  clear(); g.engine.parts.plants = !close;
  line([{ kind: 14, yaw: side + 0.5 }, { kind: 17, yaw: side + 0.5 }, { kind: 10, yaw: side + 0.5, seed: 0.1 }, { kind: 11, yaw: side + 0.5 }, { kind: 12, yaw: side + 0.5 }, { kind: 19, yaw: side + 0.5, seed: 0.7 }], 2.4, 1);
  await view('zoo', ...at(-2.4, 0), Y, 0.1, 5.5);
  await view('zoo2', ...at(3.6, 0), Y, 0.1, 5.5);
}
if (sets.includes('folk')) {
  clear(); g.engine.parts.plants = !close;
  line([{ kind: 0, seed: 0.42, weapon: 3, yaw: Y + 2.6 }, { kind: 0, seed: 0.05, yaw: Y + 2.6 }, { kind: 3, weapon: 2, act: 2, at: 0.55, yaw: Y + 2.2 }, { kind: 2, weapon: 1, act: 2, at: 0.5, yaw: Y + 2.2 }], 1.0, 1);
  await view('folk', ...at(0, 0), Y, 0.05, 3.2);
}
// a little village: one house of each style in a row (two rows of three), the camera in front
async function village(name, opt, dist = 30, pitch = 0.3) {
  clear(); g.engine.parts.plants = true;
  const spots = [[-14, 8], [0, 8], [14, 8], [-14, 24], [-2, 26], [14, 24]];
  [0, 1, 2, 4, 5, 3].forEach((style, i) => { const [x, z] = at(spots[i][0], spots[i][1]); house(i, { x, z, style, ...(opt(style, i) || {}) }); });
  F.nHouses = 6;
  await view(name, ...at(0, 6), Y, pitch, dist);
}
if (sets.includes('village')) await village('village', () => ({}));
if (sets.includes('damaged')) await village('damaged', () => ({ damage: 0.5 }), 26);
if (sets.includes('ruins')) await village('ruins', () => ({ damage: 1 }), 26);
if (sets.includes('fire')) await village('fire', () => ({ burning: 1, char: 0.4, damage: 0.15 }), 26);
if (sets.includes('burnt')) await village('burnt', (s, i) => ({ char: 1, damage: i % 2 ? 0.55 : 1 }), 26);
if (sets.includes('snowy')) await village('snowy', (s, i) => ({ snow: 1, frozen: i === 1 || i === 4 ? 1 : 0 }), 26);
if (sets.includes('shots')) {
  clear(); g.engine.parts.plants = !close;
  line([{ kind: 3, weapon: 2, act: 2, at: 0.55, yaw: side }, { kind: 0, act: 3, at: 0.5, yaw: side - Math.PI }], 6, 2);
  const [x0, z0] = at(-3, 2), gy = ground(x0, z0);
  let n = 0;
  // in flight: arrows, a burning arrow, spears, stones
  for (const [k, s, a, y] of [[0, -1.5, 0.1, 1.6], [0, 0.0, -0.05, 1.8], [3, 1.2, 0.05, 1.5], [1, -0.5, 0.2, 2.4], [2, 0.8, 0, 2.2], [2, 2.0, 0, 1.3]]) {
    const [x, z] = at(s, 3.5); shot(n++, { x, y: ground(x, z) + y, z, kind: k, dir: [rx, Math.sin(a), rz] });
  }
  // stuck in the ground
  for (const [k, s, f] of [[0, 1.5, 0.5], [0, 2.0, 1.2], [1, -1.0, 0.8], [3, 0.5, 0.2], [2, -2.2, 0.6]]) {
    const [x, z] = at(s, 2 + f); const gyy = ground(x, z);
    shot(n++, k === 2 ? { x, y: gyy + 0.05, z, kind: 2, dir: [1, 0, 0] } : { x, y: gyy + (k === 1 ? 1.0 : 0.3), z, kind: k, dir: [rx * 0.5, -1, rz * 0.5] });
  }
  F.nShots = n;
  await view('shots', ...at(0, 0), Y, 0.18, 6);
}
// everything at once, from further off: on the flattest dry ground near the start
function flattest() {
  const [bx, bz] = at(0, 0);
  let best = [0, 0], score = 1e9;
  for (let a = -240; a <= 240; a += 20) for (let b = -240; b <= 240; b += 20) {
    const [cx, cz] = [bx + a, bz + b];
    let lo = 1e9, hi = -1e9, wet = 0;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const x = cx + i * 12, z = cz + j * 12, y = ground(x, z);
      lo = Math.min(lo, y); hi = Math.max(hi, y); wet = Math.max(wet, g.map._bilinear(g.map.layers, x, z, 4, 3));
    }
    const s = hi - lo + (wet > 0.02 ? 100 : 0) + Math.hypot(a, b) * 0.01;
    if (s < score) { score = s; best = [a, b]; }
  }
  return best;
}
let ox = 0, oz = 0;      // (the scene's offset from the start)
const atS = (s, a) => { const p = at(s, a); return [p[0] + ox, p[1] + oz]; };
function scene() {
  clear();
  [ox, oz] = flattest();
  const styles = [0, 1, 2, 4, 5, 3, 2, 1];
  const spots = [[-16, 10], [0, 8], [16, 12], [-6, 22], [10, 26], [-22, 30], [24, 34], [2, 40]];
  styles.forEach((style, i) => { const [x, z] = atS(spots[i][0], spots[i][1]); house(i, { x, z, style, yaw: Y + Math.PI + (i - 3) * 0.3, damage: i === 6 ? 1 : i === 2 ? 0.5 : 0, burning: i === 3 ? 1 : 0, char: i === 3 ? 0.4 : 0 }); });
  F.nHouses = styles.length;
  let n = 0;
  for (let i = 0; i < 14; i++) { const [x, z] = atS(-12 + (i * 7.3) % 26, 14 + (i * 5.1) % 18); creature(n++, { x, z, kind: i % 4, weapon: i % 4 === 2 ? 1 : i % 4 === 3 ? 2 : i % 5 === 0 ? 3 : 0, yaw: i * 1.7, speed: i % 3 ? 1.3 : 0, phase: i, mark: i === 4 ? 2 : i === 9 ? 1 : 0, act: i === 6 ? 1 : 0, at: 0.5 }); }
  for (let i = 0; i < 6; i++) { const [x, z] = atS(-30 + i * 3.2, 50 + (i % 2) * 3); creature(n++, { x, z, kind: 14, yaw: side + 0.2 * i, speed: 1.0, phase: i * 1.3, act: i % 3 === 0 ? 1 : 0, at: 0.5 }); }
  for (let i = 0; i < 5; i++) { const [x, z] = atS(20 + i * 2.5, 6 + (i % 2) * 2.5); creature(n++, { x, z, kind: 19, yaw: side - 0.4 * i, act: 1, at: 0.5, seed: i * 0.21 }); }
  for (let i = 0; i < 3; i++) { const [x, z] = atS(-28 + i * 3, 18 + i); creature(n++, { x, z, kind: 15, yaw: side + 0.3, speed: 6, phase: i * 2 }); }
  for (let i = 0; i < 3; i++) { const [x, z] = atS(32 + i * 2, 28 - i * 2); creature(n++, { x, z, kind: 11, yaw: side + Math.PI, speed: 5, phase: i * 2.2 }); }
  for (let i = 0; i < 5; i++) { const [x, z] = atS(-5 + i * 3, 20); creature(n++, { x, z, kind: 18, up: 10 + i * 1.3, yaw: side, speed: 8, phase: i * 1.7 }); }
  F.nCreatures = n;
}
if (sets.includes('mid')) { scene(); g.engine.parts.plants = true; await view('mid-40m', ...atS(0, 22), Y, 0.4, 42); }
if (sets.includes('high')) { scene(); g.engine.parts.plants = true; await view('high-250m', ...atS(0, 20 - 200), Y, 0.85, 24, 250); }
return out;
