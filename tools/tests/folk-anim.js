// Pictures of the people's poses and animations (src/gpu/folkpose.js, PEOPLE in src/gpu/wgsl/folk.js), set out by
// hand in line-ups: standing about, a walk and a run through their cycles, the actions, the chores, the fights,
// knocked over and getting up, faces close up, and the same people from 60, 150 and 300 m.
// node tools/phys.cjs tools/tests/folk-anim.js --url "?place=prairie&nogov&sets=idle,walk" --out shots/anim.png --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const F = g.engine.folk;
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const Y = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const sets = (prm.get('sets') || 'idle,walk,run,acts,chores,fight,down,faces,far').split(',');
const ground = (x, z) => g.map.solidAt(x, z);
const fx = Math.sin(Y), fz = -Math.cos(Y), rx = Math.cos(Y), rz = Math.sin(Y);
const wp = g.engine.worldPos, w0 = [wp[0], wp[1]];
const at = (side, ahead) => [sx + w0[0] - wp[0] + rx * side + fx * ahead, sz + w0[1] - wp[1] + rz * side + fz * ahead];
const out = {};
g.pause(true); await h.run(6);
F.hold = true;
g.engine.parts.figure = false; g.engine.parts.plants = false;
const face = Y + Math.PI, side = Y + Math.PI / 2;

function creature(i, o) {
  const a = F.creatures, k = i * 24;
  a.fill(0, k, k + 24);
  const gy = ground(o.x, o.z);
  a[k] = o.x; a[k + 1] = gy + (o.up || 0); a[k + 2] = o.z; a[k + 3] = o.yaw ?? face;
  a[k + 4] = o.kind || 0; a[k + 5] = o.phase ?? 0; a[k + 6] = o.speed || 0; a[k + 7] = o.seed ?? ((i * 0.618 + 0.11) % 1);
  a[k + 8] = o.tilt || 0; a[k + 9] = o.tumble || 0; a[k + 10] = o.act || 0; a[k + 11] = o.at || 0; a[k + 12] = o.look || 0;
  a[k + 13] = o.heat || 0; a[k + 14] = o.char || 0; a[k + 15] = o.chore || 0; a[k + 16] = o.frozen || 0; a[k + 17] = o.wet || 0; a[k + 18] = o.hurt || 0;
  a[k + 19] = o.mark || 0; a[k + 20] = o.scale || (o.kind === 1 ? 0.65 : 1); a[k + 21] = o.weapon || 0; a[k + 22] = gy; a[k + 23] = 0;
}
function line(list, gap, ahead = 0) {
  list.forEach((o, i) => { const [x, z] = at((i - (list.length - 1) / 2) * gap, ahead); creature(i, { x, z, ...o }); });
  F.nCreatures = list.length; F.nHouses = 0; F.nShots = 0;
}
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) {
    g.player.y = ground(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  }
  await h.run(1);
  await h.shot(name);
  out[name] = { tris: g.engine.counts.tris };
}
const seeds = [0.11, 0.73, 0.35, 0.92, 0.52, 0.27, 0.64, 0.05];

if (sets.includes('idle')) {
  line(seeds.map((s, i) => ({ kind: i === 6 ? 1 : 0, seed: s, yaw: face + (i - 3.5) * 0.18, chore: [0, 7, 0, 8, 0, 9, 0, 0][i], act: [0, 6, 0, 6, 0, 6, 0, 0][i] })), 0.95);
  await view('idle', ...at(0, 0), Y, 0.1, 6.5);
  line([{ kind: 2, weapon: 1 }, { kind: 3, weapon: 2 }, { kind: 0, seed: 0.42, weapon: 3 }, { kind: 1, seed: 0.3 }, { kind: 1, seed: 0.81 }, { kind: 0, seed: 0.2 }], 1.0);
  await view('idle2', ...at(0, 0), Y, 0.1, 5.5);
}
if (sets.includes('walk')) {
  line(Array.from({ length: 8 }, (_, i) => ({ seed: 0.11, yaw: side, speed: 1.3, phase: i / 8 * Math.PI * 2 })), 0.9);
  await view('walk', ...at(0, 0), Y, 0.08, 6.5);
}
if (sets.includes('run')) {
  line(Array.from({ length: 8 }, (_, i) => ({ seed: 0.73, yaw: side, speed: 5, phase: i / 8 * Math.PI * 2 })), 0.95);
  await view('run', ...at(0, 0), Y, 0.08, 6.8);
}
if (sets.includes('acts')) {
  line([{ act: 1, speed: 4.5, phase: 1, yaw: side }, { act: 1, heat: 1, speed: 3, phase: 2 }, { act: 3 }, { act: 4, at: 0.1, seed: 0.73 }, { act: 4, seed: 0.35, kind: 0 },
    { act: 6, chore: 10, seed: 0.92 }, { act: 1, seed: 0.27 }, { hurt: 1, seed: 0.64 }], 1.0);
  await view('acts', ...at(0, 0), Y, 0.1, 6.5);
}
if (sets.includes('puzzle')) {
  // puzzled (looking about, scratching the head, shrugging: its own cycle of 5.2 s, see folkpose.js), and cowering;
  // the clock is set so each shows the part of its cycle wanted
  const T = 100, seedAt = c => ((((c - T / 5.2) / 3) % 1) + 1) % 1;
  g.engine.time = T;
  line([{ act: 4, seed: seedAt(0.15) }, { act: 4, seed: seedAt(0.56) }, { act: 4, seed: seedAt(0.88) }, { act: 4, seed: seedAt(0.6), kind: 2, weapon: 1 }, { act: 3, yaw: face + 0.6 }, { act: 3, kind: 1, yaw: face - 0.5 }], 1.0);
  await view('puzzle', ...at(0, 0), Y, 0.15, 4.6);
}
if (sets.includes('chores')) {
  line([{ act: 6, chore: 1, yaw: side }, { act: 6, chore: 2, yaw: side, seed: 0.73 }, { act: 6, chore: 3, yaw: side, seed: 0.35 }, { chore: 4, speed: 1.3, phase: 1, yaw: side, seed: 0.52 },
    { chore: 5, speed: 1.2, phase: 2, seed: 0.92 }, { chore: 6, speed: 1.2, phase: 3, yaw: side, seed: 0.27 }, { act: 6, chore: 11, kind: 1, seed: 0.3 }], 1.15);
  await view('chores', ...at(0, 0), Y, 0.1, 6.5);
}
if (sets.includes('fight')) {
  line([0.1, 0.3, 0.45, 0.55, 0.8].map(a => ({ kind: 2, weapon: 1, act: 2, at: a, yaw: side })).concat([0.2, 0.45, 0.6, 0.7].map(a => ({ kind: 3, weapon: 2, act: 2, at: a, yaw: side }))), 1.0);
  await view('fight', ...at(0, 0), Y, 0.1, 7);
  line([0.2, 0.42, 0.5, 0.56, 0.75].map(a => ({ kind: 0, act: 2, at: a, yaw: side, seed: 0.35 })).concat([0.3, 0.5].map(a => ({ kind: 2, weapon: 1, act: 2, at: a, chore: 1, yaw: side }))), 1.05);
  await view('throw', ...at(0, 0), Y, 0.1, 6.5);
  line([{ kind: 3, weapon: 2, act: 2, at: 0.55 }], 1);
  await view('bow-close', ...at(0, 0), Y + 0.5, 0.15, 2.6);
}
if (sets.includes('down')) {
  line([{ tilt: 0.3 }, { tilt: 0.6 }, { tilt: 1, mark: 4 }, { act: 5, at: 0.2, tilt: 1 }, { act: 5, at: 0.45, tilt: 0.7 }, { act: 5, at: 0.7, tilt: 0.3 }, { act: 5, at: 0.9 },
    { up: 1.6, tumble: 1.3 }], 1.2);
  await view('down', ...at(0, 0), Y + 0.35, 0.2, 7);
}
if (sets.includes('faces')) {
  line(seeds.slice(0, 5).map((s, i) => ({ kind: i === 4 ? 1 : 0, seed: s })), 0.42);
  await view('faces', ...at(0, 0), Y, 0.02, 1.9);
}
if (sets.includes('far')) {
  // villagers walking about in a little crowd, seen from further and further away
  const list = [];
  for (let i = 0; i < 12; i++) list.push({ seed: (i * 0.377) % 1, kind: i % 5 === 4 ? 1 : i % 6 === 2 ? 2 : 0, weapon: i % 6 === 2 ? 1 : 0, speed: i % 3 ? 1.3 : 0, phase: i, yaw: i * 1.3 });
  list.forEach((o, i) => { const [x, z] = at((i % 4 - 1.5) * 2.4, Math.floor(i / 4) * 2.2); creature(i, { x, z, ...o }); });
  F.nCreatures = list.length; F.nHouses = 0; F.nShots = 0;
  g.engine.parts.plants = true;
  await view('far-60', ...at(0, 2), Y, 0.12, 60);
  await view('far-150', ...at(0, 2), Y, 0.25, 150);
  await view('far-300', ...at(0, 2), Y, 0.45, 300);
}
return out;
