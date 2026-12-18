// Pictures of the animals alone (src/gpu/folk.js, BEASTS and SMALL in src/gpu/wgsl/folk.js), set out by hand:
// every kind close up from the side, one kind in each of its gaits, what they do (grazing, alert, startled, an
// attack, resting, lying, getting up, thrown), the birds and rabbits, then herds seen across the plain and from the
// air. The game's own behaviour is held off (see folk-act.js and beasts-act.js for that).
// node tools/phys.cjs tools/tests/beasts-look.js --url "?place=prairie&nogov" --out shots/beasts.png --w 1204 --h 540
// (?sets=kinds,gaits,acts,small,herd,air picks the pictures; ?kind=15 the kind for the gaits; ?at=x,z where;
// ?yaw=0.8 the way it looks)
const prm = new URLSearchParams(location.search);
const F = g.engine.folk;
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const Y = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const sets = (prm.get('sets') || 'kinds,gaits,acts,small,herd,air').split(',');
const ground = (x, z) => g.map.solidAt(x, z);
const fx = Math.sin(Y), fz = -Math.cos(Y), rx = Math.cos(Y), rz = Math.sin(Y);
const wp = g.engine.worldPos, w0 = [wp[0], wp[1]];
let ox = 0, oz = 0;
const at = (side, ahead) => [sx + ox + w0[0] - wp[0] + rx * side + fx * ahead, sz + oz + w0[1] - wp[1] + rz * side + fz * ahead];
const out = {};
g.pause(true); await h.run(10);
F.hold = true;
g.engine.parts.figure = false;
// the flattest dry ground near the start, for the herds
function flattest(R) {
  let best = [0, 0], score = 1e9;
  for (let a = -R; a <= R; a += 20) for (let b = -R; b <= R; b += 20) {
    const cx = sx + a, cz = sz + b;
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
[ox, oz] = flattest(200);

function creature(i, o) {
  const a = F.creatures, k = i * 24;
  a.fill(0, k, k + 24);
  const gy = ground(o.x, o.z);
  a[k] = o.x; a[k + 1] = gy + (o.up || 0); a[k + 2] = o.z; a[k + 3] = o.yaw ?? Y + Math.PI;
  a[k + 4] = o.kind; a[k + 5] = o.phase ?? 1.0; a[k + 6] = o.speed || 0; a[k + 7] = o.seed ?? ((i * 0.618 + 0.11) % 1);
  a[k + 8] = o.tilt || 0; a[k + 9] = o.tumble || 0; a[k + 10] = o.act || 0; a[k + 11] = o.at || 0; a[k + 12] = o.look || 0;
  a[k + 13] = o.heat || 0; a[k + 14] = o.char || 0; a[k + 15] = o.rise || 0; a[k + 16] = o.frozen || 0; a[k + 17] = o.wet || 0;
  a[k + 18] = o.hurt || 0; a[k + 19] = o.mark || 0; a[k + 20] = o.scale || 1; a[k + 21] = 0; a[k + 22] = gy; a[k + 23] = o.limp || 0;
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
function line(list, gap, ahead = 0) {
  list.forEach((o, i) => { const [x, z] = at((i - (list.length - 1) / 2) * gap, ahead); creature(i, { x, z, ...o }); });
  F.nCreatures = list.length;
}
const side = Y + Math.PI / 2;     // facing right across the picture
g.engine.parts.plants = false;
const TROT = { 10: 2.2, 11: 2.5, 12: 2.0, 13: 2.6, 14: 2.8, 15: 3.5, 17: 2.5, 19: 1.8 };

if (sets.includes('kinds')) {
  clear();
  line([{ kind: 10, seed: 0.1 }, { kind: 11 }, { kind: 12, seed: 0.2 }, { kind: 19, seed: 0.3 }].map(o => ({ yaw: side - 0.25, ...o })), 1.9, 1);
  await view('kinds1', ...at(0, 0), Y, 0.08, 6.5);
  clear();
  line([{ kind: 15, seed: 0.3 }, { kind: 14 }, { kind: 13 }, { kind: 17 }].map(o => ({ yaw: side - 0.25, ...o })), 3.2, 2);
  await view('kinds2', ...at(0, 0), Y, 0.08, 10);
}
if (sets.includes('kin')) {
  clear();
  line([{ kind: 12, seed: 0.2 }, { kind: 19, seed: 0.3 }, { kind: 20, seed: 0.4 }].map(o => ({ yaw: side - 0.35, ...o })), 1.65, 1);
  await view('kin', ...at(0, 0), Y, 0.18, 4.3);
}
if (sets.includes('gaits')) {
  const k = +(prm.get('kind') || 15), tv = TROT[k] || 2.5, L = { 10: 1.7, 11: 1.4, 12: 1.3, 13: 2.6, 14: 2.8, 15: 2.4, 17: 2.0, 19: 1.4 }[k] || 2;
  for (const ph of (prm.get('phases') || '0.5,2.4').split(',').map(Number)) {
    clear();
    line([0, 0.4, 1.1, 1.9, 3.2].map((r, i) => ({ kind: k, yaw: side, speed: r * tv, phase: ph + i * 0.37, seed: 0.3 })), L, 1);
    await view('gaits-' + ph, ...at(0, 0), Y, 0.06, L * 3.6);
  }
}
if (sets.includes('acts')) {
  const k = +(prm.get('kind') || 15), L = 2.6;
  clear();
  line([
    { kind: k, yaw: side, act: 1, at: 0.4 },
    { kind: k, yaw: side, act: 4, at: 0.5, look: 0.6 },
    { kind: k, yaw: side, act: 3, at: 0.4 },
    { kind: k, yaw: side, act: 2, at: 0.42 },
    { kind: k, yaw: side, act: 5, at: 0.5 },
  ], L, 1);
  await view('acts1-' + k, ...at(0, 0), Y, 0.1, L * 3.4);
  clear();
  line([
    { kind: k, yaw: side, tilt: 1, mark: 4 },
    { kind: k, yaw: side, rise: 0.7 },
    { kind: k, yaw: side, rise: 0.3 },
    { kind: k, yaw: side, up: 2.0, tumble: 0.8, limp: 1 },
    { kind: k, yaw: side, up: 2.0, tumble: 0.3 },
  ], L, 1);
  await view('acts2-' + k, ...at(0, 0), Y, 0.1, L * 3.4);
}
if (sets.includes('small')) {
  clear();
  line([
    { kind: 18, yaw: side },
    { kind: 18, yaw: side, up: 1.2, speed: 6, phase: 1.5 },
    { kind: 18, yaw: side, up: 1.5, speed: 6, phase: 4.0, seed: 0.8 },
    { kind: 16, yaw: side },
    { kind: 16, yaw: side, speed: 3, phase: 1.6 },
    { kind: 16, yaw: side, speed: 6, phase: 3.6 },
    { kind: 16, yaw: side, act: 3, at: 0.5 },
    { kind: 18, yaw: side, act: 1, at: 0.5, seed: 0.9 },
  ], 0.8, 1);
  await view('small', ...at(0, 0), Y, 0.2, 4.5);
}
// herds: bison grazing and walking, horses trotting, deer bounding, wolves loping, birds over them, about 150 m out
function herds() {
  clear();
  let n = 0;
  const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const put = (kind, cx, cz, num, spread, o) => { for (let i = 0; i < num; i++) { const [x, z] = at(cx + (rnd() - 0.5) * spread, cz + (rnd() - 0.5) * spread); creature(n++, { x, z, kind, yaw: side + (rnd() - 0.5) * 0.6, phase: rnd() * 6, seed: rnd(), ...o(i) }); } };
  // (each place's own: the prairie's bison, horses, deer and wolves; the desert's camels, goats and jackals; the
  // snow's deer, goats, wolves and a bear)
  const id = g.map.meta.id, K = id === 'desert' ? [13, 12, 12, 11] : id === 'snow' ? [10, 12, 17, 11] : [14, 15, 10, 11];
  put(K[0], -20, 150, 14, 40, i => (i % 3 ? { act: 1, at: 0.3 + 0.05 * i } : { speed: 1.1 }));
  put(K[1], 40, 120, 7, 25, () => ({ speed: 4.5 }));
  put(K[2], -60, 100, 6, 20, () => ({ speed: 9 }));
  put(K[3], 70, 170, 4, 15, () => ({ speed: 6, yaw: side + Math.PI }));
  put(18, 0, 130, 6, 30, () => ({ up: 25, speed: 8 }));
  F.nCreatures = n;
}
if (sets.includes('herd')) {
  herds();
  await view('herd-ground', ...at(0, 0), Y, 0.02, 5);
  await view('herd-60m', ...at(0, 30), Y, 0.35, 8, 60);
}
if (sets.includes('air')) {
  herds();
  await view('herd-300m', ...at(0, -150), Y, 0.75, 8, 300);
  await view('herd-1000m', ...at(0, -600), Y, 0.95, 8, 1000);
}
return out;
