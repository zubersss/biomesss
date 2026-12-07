// The clouds as bodies in the game (gpu/cloudbodies.js, game/cloudpush.js; notes/clouds-small.md): each cast goes
// through the real Powers.update with the clouds' forces read after it as the game's loop does, and is pictured
// from the play camera looking a little up (the power is aimed at the clouds: the aim in the air, at their base
// `ahead` metres on) before the cast and at set moments of it.
// node tools/phys.cjs tools/tests/cloud-push.js --port 8080 --url "?place=prairie&nogov&clouds=3&fx=wind" --out shots/push.png --w 1204 --h 540
//   fx=<casts>     which (see CASTS), comma separated; the world is Reset between two
//   at=<s,...>     the moments pictured, seconds from the press (0 is always pictured first)      (1.5,4)
//   after=<s,...>  more pictures this long after the power is let go                              (none)
//   views=<list>   g the play camera pitched up (pitch: up=), s from 500 m to the side, a from 150 m up looking down
//   ahead=<m>      how far ahead the aim is (300)          air=0: the aim on the ground instead
//   up=<rad>       the play camera's pitch for the pictures (-0.12)
//   rest=1         the stages of the simulation the sky does not read rest (a run in a third of the time)
//   send=1         a held cast is slid away from the eye for a moment before it is let go (the Gather's ball of water is sent)
// Returns, a cast: at each picture the bodies (how many, the fastest, how far the first has gone), the thunderhead,
// the forces read; and whether the GPU reported an error.
const prm = new URLSearchParams(location.search);
const rows = (prm.get('fx') || 'wind').split(',').filter(Boolean);
const AT = (prm.get('at') || '1.5,4').split(',').map(Number), AFTER = (prm.get('after') || '').split(',').filter(Boolean).map(Number);
const views = (prm.get('views') || 'g').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 6), AHEAD = +(prm.get('ahead') || 300), AIR = prm.get('air') !== '0', DRAW = +(prm.get('draw') || 5), UP = +(prm.get('up') || -0.12);
const P = g.powers, E = g.engine, C = g.cloudPush, out = { rows: {} };
const [sx, sz] = g.map.meta.start, yaw = (g.map.meta.startYaw || 0) + (+(prm.get('yaw') || 0));
const WIND = 0, GRAVITY = 3, LIGHTNING = 5;
const wide = r => 0.95 * Math.log(r / 4) / Math.log(1500 / 4), narrow = r => Math.log(r / 4) / Math.log(50 / 4);
const ahead = (d, side = 0) => [sx + Math.sin(yaw) * d + Math.cos(yaw) * side, sz - Math.cos(yaw) * d + Math.sin(yaw) * side];
const CASTS = {
  wind: { sel: WIND, area: wide(100), dir: [1, 0] },          // a stream across the view
  away: { sel: WIND, area: wide(100), dir: [0, 1] },          // a stream away from the eye
  toward: { sel: WIND, area: wide(100), dir: [0, -1] },       // and toward it: the clouds are pulled to the player
  gust: { sel: WIND, area: wide(100), tap: 1, dir: [1, 0] },
  whirl: { sel: WIND, area: wide(80) },
  gather: { sel: GRAVITY, area: narrow(40) },
  slam: { sel: GRAVITY, area: narrow(40), tap: 1 },
  crush: { sel: GRAVITY, area: narrow(40), dir: [0, -1] },
  lift: { sel: GRAVITY, area: narrow(40), dir: [0, 1] },
  hole: { sel: GRAVITY, area: 0, hole: 1 },
  gale: { sel: WIND, area: wide(160), dir: [1, 0] },            // a full stream: it tears the clouds in two
  storm: { sel: LIGHTNING, area: wide(300) },                    // a storm held over the clouds: storm clouds
};
let steps = 0;
const T0 = performance.now();
if (prm.get('rest') === '1') for (const st of ['sand and snow', 'ground state', 'water depth', 'water flux', 'flowers', 'fine detail']) E.sim.off.add(st);
// frames drawn with the powers standing still (the game's loop would let the cast go)
const drawn = async k => {
  const u = P.update, f = C.update; P.update = () => P.hint; C.update = () => { };
  const rc = g.world.sky.rainCall;
  try { await h.show(k); g.world.sky.rainCall = rc; } finally { P.update = u; C.update = f; }
};
const tick = async (input, aim) => {
  if (AIR) { const a = g.airPoint, [x, z] = ahead(AHEAD); a.on = true; a.cloud = true; a.x = x; a.z = z; a.y = (E.cloudBaseHere || E.cloudBase || 900) + 20; a.dist = AHEAD; }
  P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size, g.camera);
  input.cast.pressed = false; input.cast.released = false;
  const sk = g.world.sky; sk.rainCall = P.sky.rain; sk.rainX = P.sky.rainX; sk.rainZ = P.sky.rainZ; sk.rainRadius = P.sky.radius || 90;
  const hl = g.forced.hole || P.hole, wh = g.world.hole; wh[0] = hl.x; wh[1] = hl.z; wh[2] = hl.reach; wh[3] = hl.pull; wh[4] = hl.eventR; wh[5] = hl.y; wh[6] = Math.min(1, hl.age / 7.5); wh[7] = hl.deep;
  C.update(1 / 30, P, g.world, E, g.camera, 6);
  if (++steps % DRAW === 0) await drawn(1); else await h.run(1);
};
let first = null;
const state = () => {
  const sd = E.cloudSeeds, bd = sd.bodies, o = { bodies: bd.n, forces: E.cloudForceN, kinds: Array.from(E.cloudForces.subarray(0, E.cloudForceN * 8)).filter((v, i) => i % 8 === 0).join(''), quick: +bd.quick.toFixed(1) };
  let fast = 0; for (let k = 0; k < bd.n; k++) fast = Math.max(fast, Math.hypot(bd.vx[k], bd.vz[k]));
  o.fastest = +fast.toFixed(0);
  if (bd.n && first === null) first = bd.home[0];
  if (first !== null && first >= 0 && sd.freed[first]) { const k = sd.freed[first] - 1, f = (sd.data.length / 8 - 48 + k) * 8; o.first = [Math.round(sd.data[f]), Math.round(sd.data[f + 1]), Math.round(bd.y[k])]; }
  const H = bd.head; if (H.on) o.head = { n: +H.n.toFixed(1), r: Math.round(sd.data[(sd.data.length / 8 - 48 + H.k) * 8 + 2]), h: Math.round(sd.data[(sd.data.length / 8 - 48 + H.k) * 8 + 3]), s: +sd.data[(sd.data.length / 8 - 48 + H.k) * 8 + 4].toFixed(2), held: H.held, left: Math.round(H.left) };
  o.fall = +P.falls[3].toFixed(5); o.bolts = P.thunder.length; o.hint = P.form || '';
  let torn = 0, charged = 0, puffs = 0; for (let k = 0; k < bd.n; k++) { if (bd.isP[k]) puffs++; else if (bd.home[k] < 0 && k !== bd.head.k) torn++; if (bd.ch[k] > 0.5) charged++; }
  o.torn = torn; o.charged = charged; o.puffs = puffs; if (bd.head.on) o.sq = +bd.head.sq.toFixed(2);
  // (the ball of water: game/waterball.js)
  const wb = P.wb; if (wb.list.length) o.balls = wb.list.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), z: Math.round(b.z), r: +b.r.toFixed(1), n: +b.n.toFixed(1), held: b.held, sent: b.sent }));
  if (wb.last) o.burst = { x: Math.round(wb.last.x), z: Math.round(wb.last.z), r: Math.round(wb.last.r), n: +wb.last.n.toFixed(1) };
  return o;
};
const fly = (x, z, H, yw, pitch) => {
  h.look(x, z, yw, pitch, 6.2);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
};
const ground = () => { g.player.flying = false; h.look(sx, sz, yaw, UP, 6.2); };
const pics = async (name, tag) => {
  if (views.includes('s')) { const [x, z] = ahead(AHEAD, 500); fly(x, z, 12, yaw - Math.PI / 2, -0.14); await drawn(frames); await h.shot(`${name}-s${tag}`); }
  if (views.includes('a')) { const [x, z] = ahead(AHEAD - 350); fly(x, z, 260, yaw, 0.5); await drawn(frames); await h.shot(`${name}-a${tag}`); }
  ground();
  if (views.includes('g')) { await drawn(frames); await h.shot(`${name}-g${tag}`); }
  return state();
};
g.pause(true);
for (const name of rows) {
  const c = CASTS[name]; if (!c) { out.rows[name] = 'no such cast'; continue; }
  document.querySelector('#menu [data-act="reset"]').click(); g.pause(true);
  g.airPoint.on = false; await h.stand(sx, sz, yaw, UP, 6.2); await h.run(20); await drawn(4);
  first = null;
  const [ax, az] = ahead(AIR ? 60 : AHEAD), aim = { x: ax, y: g.map.solidAt(ax, az), z: az, hit: true };
  const r = out.rows[name] = {};
  r.t0 = await pics(name, '0');
  const input = { sel: c.sel, area: c.area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: c.dir ? c.dir[0] : 0, dy: c.dir ? c.dir[1] : 0, hasDir: !!c.dir, mag: 1, peak: 1 } };
  let t = 0, held = 0;
  const hold = async () => { input.cast.heldMs = held; await tick(input, aim); held += 1000 / 30; };
  const free = async () => { input.cast.down = false; await tick(input, aim); };
  const letGo = async () => { input.cast.down = false; input.cast.released = true; input.cast.heldMs = held; await tick(input, aim); };
  if (c.tap) {
    for (let i = 0; i < 3; i++) await hold();
    await letGo(); r.hint = P.form || '';
    for (const T of AT) { for (; t < T; t += 1 / 30) await free(); r['at' + T] = await pics(name, String(T).replace('.', '_')); }
  } else {
    if (c.hole) { for (let i = 0; i < 400 && !P.hole.on; i++) await hold(); r.born = +(held / 1000).toFixed(1); }
    for (const T of AT) { for (; t < T; t += 1 / 30) await hold(); r['at' + T] = await pics(name, String(T).replace('.', '_')); }
    if (prm.get('send') === '1') { input.cast.hasDir = true; input.cast.dx = 0; input.cast.dy = 1; input.cast.mag = 0.6; for (let i = 0; i < 8; i++) await hold(); r.sent = state(); }
    await letGo();
    t = 0; for (const T of AFTER) { for (; t < T; t += 1 / 30) await free(); r['after' + T] = await pics(name, 'r' + String(T).replace('.', '_')); }
  }
}
E.sim.off.clear(); out.secs = Math.round((performance.now() - T0) / 1000);
out.errors = g.gpu.errors; out.cloudBand = E.cloudBand; out.base = E.cloudBase; out.baseHere = E.cloudBaseHere;
return out;
