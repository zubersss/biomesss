// Whom the folk blame, without the game: made-up creatures on a made-up map (flat land, one ridge, one village), fed
// what the powers would write. Awareness (who sees and hears the player), proof (what makes a person know the player
// has powers), how the knowing spreads and lasts, blame (who turns on the player, and for what), the animals, the one
// door for the Sword and the powers.
// Run: node tools/tests/folk-blame.test.mjs
// (the village life's chance is Math.random, taken when its file is loaded: a fixed sequence is put in its place first)
let seed = 4242; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk, VILLAGER, CHILD, SPEAR, ARCHER, DEER, WOLF, BISON } = await import('../../src/game/folk.js');
const { Powers, FIRE, MIST, LIGHTNING } = await import('../../src/game/powers.js');
const { FOLK_OUT } = await import('../../src/gpu/wgsl/sim.js');
const STRIDE = FOLK_OUT * 4;      // (numbers the simulation answers per creature, house or shot)

const size = 3072, cell = 3, n = size / cell, RIDGE = 1800;
// flat land at 20 m, and a ridge 14 m high running north-south at x = 1800
const height = (x, z) => 20 + 14 * Math.exp(-(((x - RIDGE) / 14) ** 2));
const makeMap = () => ({ meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: height, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null });
// what the powers write and the folk read (the fields named in folk.js), made by hand
const fakePowers = () => ({ b: new Float32Array(96), thunder: [], fogs: new Float32Array(32), fogRise: new Float32Array(8), portals: new Float32Array(8), blink: null,
  hole: { on: false, x: 0, z: 0, reach: 46, pull: 0 }, tapped: -1, reticle: { x: 0, z: 0, r: 10 }, charge: 0, sky: { rain: 0, rainX: 0, rainZ: 0, radius: 90 },
  timeAt: () => ({ scale: 1, rewind: 0 }), throughPortal: () => null });
const yawTo = (dx, dz) => Math.atan2(dx, -dz);

let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };

// A world for one scene: the home village woken, its own people and animals sent away, no herds; the scene then
// puts its made-up creatures where it wants them.
function world() {
  const map = makeMap(), F = new Folk(map), P = fakePowers();
  const sim = { resetGen: 0, folkGot: -1, folkSeq: 0, folkData: new Float32Array(400 * STRIDE), folkPoints: new Float32Array(400 * 4), folkN: 0, addFuel() {} };
  const player = { x: 1500, y: 20, z: 1500, vx: 0, vy: 0, vz: 0, flying: false, yaw: 0 };
  const ctx = { dt: 1 / 30, player, cam: { x: 1500, y: 23, z: 1506 }, powers: P, sim, world: { sunDir: [0.5, 0.6, 0.5] }, leap: { how: '', x: 0, y: 0, z: 0 } };
  const news = [], pins = [];
  F._roam = () => {};                                   // (no herds wandering in)
  const w = { map, F, P, sim, player, ctx, news,
    // the made-up creatures stay where they are put, facing the way they are put, unless the scene lets them go
    put(kind, x, z, facing, o = {}) { const c = F.spawn(kind, x, z, { village: o.wild ? null : w.v, ...o }); c.x = x; c.z = z; c.y = height(x, z); c.yaw = facing; c.chore = 0; c.action = 0; if (!o.wild) w.v.people.push(c); if (!o.free) pins.push([c, x, z, facing]); return c; },
    free(c) { const i = pins.findIndex(p => p[0] === c); if (i >= 0) pins.splice(i, 1); },
    stand(x, z, up = 0) { player.x = x; player.z = z; player.y = height(x, z) + up; player.flying = up > 0; },
    run(secs, each) {
      for (let i = 0, k = Math.round(secs * 30); i < k; i++) {
        for (const [c, x, z, f] of pins) if (c.state === 'calm' || c.state === 'confused') { c.x = x; c.z = z; c.gx = x; c.gz = z; c.vx = c.vz = 0; c.yaw = f; c.t = Math.max(c.t, 5); }
        if (each) each(i);
        F.update(ctx); ctx.leap.how = ''; P.thunder.length = 0; P.tapped = -1;
        for (const t of F.news) news.push(t);
      }
    },
    // a bolt out of the sky at (x, z): what the lightning power writes on the frame it strikes
    bolt(x, z) { P.thunder.push({ x, z, power: 1 }); },
    brush(i, o) { const b = P.b, k = i * 12; b[k] = o.x; b[k + 1] = o.z; b[k + 2] = o.r || 10; b[k + 3] = o.kind; b[k + 4] = o.dx || 0; b[k + 5] = o.dz || 0; b[k + 6] = o.s === undefined ? 1 : o.s; b[k + 7] = o.mode || 0; b[k + 8] = o.x0 === undefined ? o.x : o.x0; b[k + 9] = o.z0 === undefined ? o.z : o.z0; b[k + 11] = o.last === undefined ? 1 : o.last; },
    states() { const o = {}; for (const c of F.creatures) o[c.state + (c.hidden ? '(hid)' : '')] = (o[c.state + (c.hidden ? '(hid)' : '')] || 0) + 1; return o; },
  };
  for (let i = 0; i < 3; i++) F.update(ctx);
  w.v = F.villages.find(v => v.on);
  for (const c of w.v.people) c.gone = true; w.v.people = [];
  F.update(ctx); F.news.length = 0;
  return w;
}
// an open spot well away from the village's houses and the ridge, where the scenes are played
const OX = 1300, OZ = 1500;

// ---------------------------------------------------------------- awareness
{
  const w = world(), { F, P } = w;
  const eyeOf = c => { w.run(0.1); return c.eye; };
  w.stand(OX, OZ);
  const facing = w.put(VILLAGER, OX + 15, OZ, yawTo(-1, 0));          // across a street, looking at the player
  check('a villager facing the player across a street sees them', eyeOf(facing) === 2, facing.eye);
  const back60 = w.put(VILLAGER, OX + 60, OZ + 5, yawTo(1, 0));       // 60 m off, back turned
  check('one with their back turned 60 m off does not', eyeOf(back60) === 0, back60.eye);
  const back8 = w.put(VILLAGER, OX, OZ + 8, yawTo(0, 1));             // 8 m off, back turned: hears
  check('... but one 8 m off with their back turned hears them', eyeOf(back8) === 1, back8.eye);
  const side = w.put(VILLAGER, OX - 30, OZ, yawTo(0, 1));             // side on (90 degrees): outside the arc
  check('a person does not see what is square to their side 30 m off', eyeOf(side) === 0, side.eye);
  const deer = w.put(DEER, OX - 50, OZ - 5, yawTo(0, 1), { wild: true });
  check('a deer does (its eyes are on the sides of its head)', eyeOf(deer) === 2, deer.eye);
  const far = w.put(VILLAGER, OX + 100, OZ - 5, yawTo(-1, 0));
  check('a walker 100 m off is too far to make out', eyeOf(far) === 0, far.eye);
  w.stand(OX, OZ, 10);
  check('... a flyer 100 m off is seen against the sky', eyeOf(far) === 2, far.eye);
  w.stand(OX, OZ);
  // mist between: a thick puff over the villager across the street
  P.fogs.set([OX + 15, OZ, 12, 1], 0);
  check('thick mist over them: the one across the street no longer sees the player', eyeOf(facing) === 0, facing.eye);
  w.stand(OX + 9, OZ);
  check('... until the player is a few steps away', eyeOf(facing) >= 1, facing.eye);
  P.fogs.fill(0); w.stand(OX, OZ);
  // dulled: knocked out, frozen, on fire
  facing.out = 10; check('knocked out, they perceive nothing', eyeOf(facing) === 0, facing.eye); facing.out = 0; facing.state = 'calm';
  facing.frozen = 1; check('frozen hard, nothing', eyeOf(facing) === 0, facing.eye); facing.frozen = 0;
  // the dark (the game has no night yet; the folk are ready for one)
  w.ctx.world.sunDir = [0.6, -0.2, 0.6];
  const mid = w.put(VILLAGER, OX + 40, OZ + 3, yawTo(-1, 0));
  check('in the dark, sight is short: 40 m is too far', eyeOf(mid) === 0, mid.eye);
  w.ctx.world.sunDir = [0.5, 0.6, 0.5];
  check('... and in daylight it is not', eyeOf(mid) === 2, mid.eye);
}
{
  // behind a hill, behind a house
  const w = world();
  const hill = w.put(VILLAGER, RIDGE - 30, 1500, yawTo(1, 0));         // looking east at the ridge
  w.stand(RIDGE + 30, 1500); w.run(0.1);
  check('a villager facing the player with a hill between does not see them', hill.eye === 0, hill.eye);
  w.stand(RIDGE, 1500); w.run(0.1);
  check('... and does once the player stands on its crest', hill.eye === 2, hill.eye);
  const h = w.v.houses.filter(h => h.style !== 4)[0];
  const behind = w.put(VILLAGER, h.x - h.rad - 4, h.z, yawTo(1, 0));
  w.stand(h.x + h.rad + 14, h.z); w.run(0.1);
  check('a house between hides the player', behind.eye === 0, { eye: behind.eye, rad: h.rad });
  w.stand(h.x + h.rad + 14, h.z + 3 * h.rad + 8); w.run(0.1); behind.yaw = yawTo(w.player.x - behind.x, w.player.z - behind.z);
  w.free(behind); w.run(0.04);
  check('... round its corner they are seen', behind.eye === 2, behind.eye);
  // hiding in a house: it looks out of it, close by; not far
  behind.hidden = true; behind.inside = h; w.run(0.1);
  check('one hiding in a house sees out of it close by', behind.eye === 2, behind.eye);
  w.stand(h.x + 45, h.z + 10); w.run(0.1);
  check('... not 45 m off', behind.eye === 0, behind.eye);
}

// ---------------------------------------------------------------- proof: flying; knowing spreads
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), b = w.put(VILLAGER, OX + 30, OZ + 10, yawTo(1, 0)), c = w.put(CHILD, OX + 34, OZ - 8, yawTo(1, 0));
  const lone = w.put(SPEAR, RIDGE + 40, 1500, yawTo(1, 0)), d = w.put(VILLAGER, OX + 28, OZ + 2, yawTo(1, 0));
  w.run(2);
  check('a stranger on foot proves nothing', !a.knows && !F.count().know && w.news.length === 0, w.news);
  w.stand(OX, OZ, 6); w.run(1.2);
  check('a villager who sees the player fly knows what they are', a.knows === true && a.state === 'confused', { knows: a.knows, state: a.state });
  check('... those with their backs turned do not, yet', !b.knows && !c.knows && !lone.knows, [b.knows, c.knows, lone.knows]);
  check('... and one witness is not yet the village', !w.v.knows && w.news.length === 0, w.news);
  w.run(3);
  check('the witness tells those near: they know within seconds', b.knows && c.knows && d.knows, [b.knows, c.knows, d.knows]);
  check('the village knows, the far ones with it, and the game says so once', w.v.knows && lone.knows && w.news.length === 1 && w.news[0] === 'They saw you fly. This village knows what you are.', w.news);
  w.run(4); w.stand(OX, OZ); w.run(2);
  check('it is not said again', w.news.length === 1, w.news);
  check('knowing alone angers no one', w.v.angry === 0 && !F.creatures.some(q => q.state === 'hostile'), w.states());
  // it lasts: put away and woken again, the village still knows; Reset forgets
  F._sleep(w.v); F._wake(w.v, w.v.lx, w.v.lz);
  check('a village put away and woken still knows', w.v.knows && w.v.people.filter(q => q.K.person).every(q => q.knows), w.v.knows);
  F.reset(); for (let i = 0; i < 3; i++) F.update(w.ctx);
  const v2 = F.villages.find(v => v.on);
  check('Reset forgets', v2 && !v2.knows && !F.creatures.some(q => q.knows), v2 && v2.knows);
}
{
  // unseen flight proves nothing; a lone witness is the village's once the player has been away
  const w = world(), { F } = w;
  const hill = w.put(VILLAGER, RIDGE - 30, 1500, yawTo(1, 0)), back = w.put(VILLAGER, RIDGE + 90, 1500, yawTo(1, 0));
  w.stand(RIDGE + 30, 1500, 3); w.run(3);
  check('flying behind a hill, and behind their backs, proves nothing', !hill.knows && !back.knows && w.news.length === 0, [hill.knows, back.knows]);
  w.stand(RIDGE + 30, 1500, 30); w.run(1.5);
  check('... flying up over the hill does: the one behind it sees', hill.knows && !back.knows, [hill.knows, back.knows]);
  w.stand(RIDGE + 30, 1500); w.run(4);
  check('a lone witness with no one near is not yet the village', !w.v.knows && w.news.length === 0, w.news);
  const st = F.state.get(w.v.id);
  F._sleep(w.v); w.stand(w.v.x + 400, w.v.z); F._wake(w.v, w.v.lx, w.v.lz); w.run(1.2);
  check('... but while the player is away the word goes round', w.v.knows && st.knows && w.news.length === 0, { knows: w.v.knows, news: w.news });
  w.stand(w.v.lx + 60, w.v.lz); w.run(1.2);
  check('... and the game says so when the player comes back', w.news.length === 1 && /^Word has gone round/.test(w.news[0]), w.news);
}

// ---------------------------------------------------------------- proof: a blink, a portal, a power from the hand
{
  const w = world();
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), b = w.put(VILLAGER, OX + 320, OZ, yawTo(-1, 0)), c = w.put(VILLAGER, OX + 20, OZ + 20, yawTo(0, 1));
  w.run(0.5);
  // the player blinks 300 m east: gone from before a's eyes, there before b's
  w.ctx.leap.how = 'blink'; w.ctx.leap.x = OX; w.ctx.leap.y = 20; w.ctx.leap.z = OZ; w.stand(OX + 300, OZ); w.run(0.1);
  check('one who sees the player vanish knows; one who sees them appear knows', a.knows && b.knows, [a.knows, b.knows]);
  check('... one looking the other way does not', !c.knows, c.knows);
  w.run(3);
  check('the game says what they saw', w.news[0] === 'They saw you vanish into thin air. This village knows what you are.', w.news);
}
{
  const w = world();
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), a2 = w.put(VILLAGER, OX + 24, OZ + 4, yawTo(-1, 0));
  w.run(0.5);
  w.ctx.leap.how = 'portal'; w.ctx.leap.x = OX; w.ctx.leap.y = 20; w.ctx.leap.z = OZ; w.stand(OX + 500, OZ); w.run(1.5);
  check('a step through a portal in plain view is proof', a.knows && a2.knows && w.news[0] === 'They saw you step through a doorway in the air. This village knows what you are.', w.news);
}
{
  // with the real powers: what counts as let loose from where the player stands
  const tryCast = (sel, area, dir, ahead, tap) => {
    const w = world(), map = w.map, P = new Powers(new Float32Array(96)); P.setMap(map); w.ctx.powers = P;
    w.stand(OX, OZ);
    const a = w.put(VILLAGER, OX + 14, OZ + 16, yawTo(-14, -16)), a2 = w.put(VILLAGER, OX + 18, OZ + 18, yawTo(-18, -18));
    const input = { sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: 1, peak: 1 } };
    const aim = { x: OX, y: 20, z: OZ - ahead, hit: true }, c = input.cast;
    const frames = tap ? 4 : 50;
    for (let i = 0; i <= frames + 90; i++) {
      c.pressed = i === 0; c.down = i < frames; c.released = i === frames; if (i <= frames) c.heldMs = i * 33.3;
      P.update(1 / 30, input, w.player, aim, 0, size);
      w.P = P; w.F.update(w.ctx); for (const t of w.F.news) w.news.push(t);
      if (a.state === 'calm' || a.state === 'confused') { a.x = OX + 14; a.z = OZ + 16; a.yaw = yawTo(-14, -16); a.t = 5; }
      if (a2.state === 'calm' || a2.state === 'confused') { a2.x = OX + 18; a2.z = OZ + 18; a2.yaw = yawTo(-18, -18); a2.t = 5; }
    }
    return { knows: a.knows, news: w.news.filter(t => /knows/.test(t)), form: P.form };
  };
  let r;
  r = tryCast(FIRE, 0.2, null, 8, true); check('a flame tapped 8 m ahead of the player, seen from 20 m: they know', r.knows && r.news[0] === 'They saw it come from your hands. This village knows what you are.', r);
  r = tryCast(FIRE, 0.2, [0, 1], 8, false); check('a fire driven away from where the player stands: they know', r.knows, r);
  r = tryCast(FIRE, 0.2, null, 45, true); check('a flame tapped 45 m off: nobody can say whose it is', !r.knows && r.news.length === 0, r);
  r = tryCast(FIRE, 0.2, null, 8, false); check('heat that grows at the player\'s feet (held still): not proof', !r.knows, r);
  r = tryCast(LIGHTNING, 0.2, null, 8, true); check('a bolt at the player\'s feet: not proof (lightning is not theirs)', !r.knows, r);
  r = tryCast(LIGHTNING, 0.2, [0, 1], 8, false); check('lightning sent away from the player: not proof either', !r.knows, r);
  r = tryCast(MIST, 0.2, null, 8, false); check('mist rising round the player: not proof', !r.knows, r);
  r = tryCast(3, 0.2, [0, -1], 8, false); check('a crush let loose from where the player stands: they know', r.knows, r);
  r = tryCast(3, 0.2, [0, 1], 8, false); check('a lift (the player rises with it): not proof', !r.knows, r);
  r = tryCast(4, 0.3, [0, 1], 8, false); check('an ice wall sent from where the player stands: they know', r.knows, r);
  r = tryCast(4, 0.3, null, 8, false); check('a freeze (held still): not proof', !r.knows, r);
  r = tryCast(2, 0.2, [0, 1], 8, false); check('a surge of water sent from where the player stands: they know', r.knows, r);
  r = tryCast(2, 0.2, null, 8, false); check('rain pouring (held still): not proof', !r.knows, r);
}

// ---------------------------------------------------------------- blame: lightning with no proof, and after it
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const spear = w.put(SPEAR, OX + 18, OZ, yawTo(-1, 0)), vill = w.put(VILLAGER, OX + 24, OZ + 6, yawTo(-1, 0)), brave = w.put(VILLAGER, OX + 22, OZ - 6, yawTo(-1, 0), { brave: true });
  const archer = w.put(ARCHER, OX + 40, OZ, yawTo(-1, 0));
  w.run(0.5);
  const hp0 = spear.hp;
  w.bolt(spear.x + 1, spear.z); w.run(0.2);
  check('lightning with no proof: the spearman it fell on is hurt', spear.hp < hp0, spear.hp);
  check('... and nobody turns on the player: the village is afraid, not angry', w.v.angry === 0 && w.v.fear > 0 && !F.creatures.some(c => c.state === 'hostile'), { angry: w.v.angry, fear: w.v.fear, states: w.states() });
  check('... they run from it', vill.state === 'flee' && brave.state === 'flee' && archer.state === 'flee', [vill.state, brave.state, archer.state]);
  for (let i = 0; i < 6; i++) { w.bolt(OX + 20 + i, OZ + (i % 3) * 3 - 3); w.run(0.5); }
  w.run(3);
  check('a whole storm of it, the player standing by in plain view: still no one blames them', w.v.angry === 0 && !F.creatures.some(c => c.state === 'hostile') && F.shots.length === 0 && !w.news.some(t => /fighting/.test(t)), { angry: w.v.angry, states: w.states(), news: w.news });
  check('... and nobody has learnt anything', F.count().know === 0 && !w.v.knows, F.count().know);
}
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const spear = w.put(SPEAR, OX + 18, OZ, yawTo(-1, 0)), vill = w.put(VILLAGER, OX + 24, OZ + 6, yawTo(-1, 0)), archer = w.put(ARCHER, OX + 40, OZ, yawTo(-1, 0));
  w.stand(OX, OZ, 5); w.run(4); w.stand(OX, OZ); w.run(4);
  check('(the village has seen the player fly)', w.v.knows && w.v.angry === 0, w.v.knows);
  // harm near them but not on them: afraid, not angry
  w.bolt(OX + 18, OZ + 45); w.run(0.3);
  check('lightning after proof, 45 m from anyone: they run, and still do not fight', w.v.angry === 0 && !F.creatures.some(c => c.state === 'hostile'), { angry: w.v.angry, states: w.states() });
  w.run(14); for (const c of [spear, vill, archer]) { c.state = 'calm'; c.hidden = false; c.inside = null; c.hid = false; c.t = 5; }
  w.run(1);
  w.bolt(spear.x + 1, spear.z); w.run(0.3);
  check('lightning after proof, on one of them, the player in view: the village is angry at the player', w.v.angry > 0, w.v.angry);
  w.run(1.5);
  check('... its armed turn on them, and the game says so', (spear.state === 'hostile' || spear.state === 'down') && archer.state === 'hostile' && w.news.some(t => t === 'The villagers are fighting back!'), { spear: spear.state, archer: archer.state, news: w.news });
  check('... the unarmed keep running', vill.state === 'flee' || vill.hidden, vill.state);
}
{
  // after proof, but the player out of everyone's sight: not theirs
  const w = world(), { F } = w;
  const spear = w.put(SPEAR, RIDGE - 30, 1500, yawTo(1, 0)), vill = w.put(VILLAGER, RIDGE - 36, 1506, yawTo(1, 0));
  w.stand(RIDGE + 30, 1500, 30); w.run(4);
  check('(the two behind the hill have seen the player fly over it)', w.v.knows, w.v.knows);
  w.stand(RIDGE + 30, 1500); w.run(5);
  w.bolt(spear.x + 1, spear.z); w.run(2);
  check('lightning after proof with the player behind the hill, unseen: no blame', w.v.angry === 0 && !F.creatures.some(c => c.state === 'hostile'), { angry: w.v.angry, states: w.states() });
}
{
  // a house set alight: with no proof the village is only afraid; knowing, with the player in view, it is angry
  for (const knows of [false, true]) {
    const w = world(), { F } = w;
    const h = w.v.houses.filter(h => h.style !== 4)[0];
    w.stand(h.x + h.rad + 25, h.z);
    const watcher = w.put(SPEAR, h.x + h.rad + 8, h.z + 3, yawTo(1, 0));
    if (knows) { w.stand(h.x + h.rad + 25, h.z, 5); w.run(4); w.stand(h.x + h.rad + 25, h.z); w.run(1); }
    else w.run(1);
    // the simulation's answer for the house: fire in it
    const sim = w.sim; sim.folkGot = 1e9; const o = h.slot * STRIDE; sim.folkData[o + 3] = 1; sim.folkData[o + 19] = 1;
    for (const c of F.creatures) { const k = c.slot * STRIDE; sim.folkData[k] = height(c.x, c.z); sim.folkData[k + 4] = 10; sim.folkData[k + 8] = 1; }
    w.run(1.5);
    check(knows ? 'a house of a village that knows burns, the player in view: the village is angry at them' : 'a house burns and no one knows what the player is: the village is afraid, not angry',
      knows ? w.v.angry > 0 && watcher.state === 'hostile' : w.v.angry === 0 && w.v.fear > 0 && watcher.state !== 'hostile', { fire: h.fire, angry: w.v.angry, fear: w.v.fear, watcher: watcher.state });
  }
}

// ---------------------------------------------------------------- animals
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const herd = { kind: WOLF, x: OX + 40, z: OZ, gx: OX + 40, gz: OZ, t: 100, members: [], scared: 0, mode: 'graze', alive: 3, gap: 2, spread: 6 };
  const wolf = w.put(WOLF, OX + 40, OZ, yawTo(-1, 0), { wild: true, herd, free: true }), wolf2 = w.put(WOLF, OX + 44, OZ + 3, yawTo(-1, 0), { wild: true, herd, free: true });
  herd.members.push(wolf, wolf2); F.herds.push(herd);
  const bison = w.put(BISON, OX + 30, OZ + 40, yawTo(-30, -40), { wild: true, free: true });
  w.run(0.3);
  w.bolt(wolf.x + 12, wolf.z); w.run(0.3);
  check('a bolt near a pack of wolves, the player 40 m off in plain view: they run, they do not come at the player', wolf.state === 'flee' && wolf2.state === 'flee', [wolf.state, wolf2.state]);
  F._hurt(bison, 0.3, true); w.run(0.2);
  check('a bison hurt by who knows what, the player 50 m off: it runs', bison.state === 'flee', bison.state);
  w.run(25); bison.state = 'calm'; bison.startle = 0;
  // the door: the player plainly strikes the bison
  const res = F.happened({ x: bison.x, z: bison.z, r: 2, kind: 'sword', harm: 1, fromPlayer: true, hurt: [bison], x0: w.player.x, z0: w.player.z });
  check('a bison the player plainly strikes charges them', bison.state === 'hostile' && res.blamed >= 1 && res.learned === 0, { state: bison.state, res: { ...res }, eye: bison.eye });
  // hunters: the player walks up to a wolf
  wolf.state = 'calm'; wolf2.state = 'calm'; herd.scared = 0; herd.tx = undefined;
  w.stand(wolf.x - 6, wolf.z); w.run(0.3);
  check('a wolf still comes at one who walks up to it', wolf.state === 'hostile', wolf.state);
  w.stand(wolf.x - 300, wolf.z); w.run(30);
  check('... and forgets once they are gone', wolf.state !== 'hostile' && wolf.foeT <= 0, wolf.state);
}

// ---------------------------------------------------------------- the door: a stroke of the Sword
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const victim = w.put(VILLAGER, OX + 6, OZ, yawTo(1, 0)), witness = w.put(SPEAR, OX + 25, OZ + 4, yawTo(-1, 0)), away = w.put(VILLAGER, OX + 60, OZ + 30, yawTo(1, 0));
  w.run(0.5);
  F._hurt(victim, 0.5, true);                             // (the Sword's own function does the cutting)
  const res = { ...F.happened({ x: victim.x, z: victim.z, r: 1.5, kind: 'sword', harm: 1, fromPlayer: true, hurt: [victim], x0: OX, z0: OZ }) };
  check('a stroke that cuts a villager down in front of a spearman: seen, learned and blamed at once, no earlier proof', res.seen >= 2 && res.learned >= 2 && res.blamed >= 1 && witness.knows && w.v.angry > 0, { res, angry: w.v.angry });
  check('... the one 65 m off with their back turned saw nothing of whose it was', !away.knows, away.knows);
  w.run(4);      // (one line at a time, some seconds apart)
  check('... the spearman comes at the player; the game says what they saw, then that they fight', witness.state === 'hostile' && w.news[0] === 'They saw your blade cut. This village knows what you are.' && w.news.includes('The villagers are fighting back!') || (console.log(w.news), false), { st: witness.state, news: w.news });
}
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const victim = w.put(VILLAGER, OX + 80, OZ, yawTo(1, 0)), other = w.put(SPEAR, OX + 90, OZ + 4, yawTo(1, 0));
  w.run(0.5);
  const res = { ...F.happened({ x: victim.x, z: victim.z, r: 1.5, kind: 'sword', harm: 1, fromPlayer: true, hurt: [victim], x0: OX, z0: OZ }) };
  w.run(1);
  check('a stroke from 80 m behind their backs: they run from it, nobody knows whose it was, nobody blames', res.seen >= 2 && res.learned === 0 && res.blamed === 0 && w.v.angry === 0 && other.state === 'flee' && !other.knows, { res, angry: w.v.angry, other: other.state });
  const res2 = { ...F.happened({ x: OX + 3, z: OZ, r: 1, kind: 'sword', harm: 0, fromPlayer: true }) };
  check('a harmless flourish no one is near enough to see: nothing', res2.seen === 0 && res2.learned === 0, res2);
}
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0));
  w.run(0.5);
  const res = { ...F.happened({ x: OX + 4, z: OZ, r: 1, kind: 'sword', harm: 0, fromPlayer: true }) };
  check('a harmless stroke of the Sword in plain view: they know, and blame nothing', res.learned === 1 && res.blamed === 0 && a.knows && w.v.angry === 0, res);
}

// ---------------------------------------------------------------- losing the player; the wary; weather over all the land
{
  const w = world(), { F } = w;
  const spear = w.put(SPEAR, RIDGE - 40, 1500, yawTo(1, 0), { free: true });
  w.stand(RIDGE - 20, 1500, 5); w.run(1.5); w.stand(RIDGE - 20, 1500); w.run(0.2);
  w.bolt(spear.x + 1, spear.z); w.run(0.3); spear.out = 0; if (spear.state === 'down') { spear.state = 'calm'; spear.t = 0; }
  w.run(1);
  check('(a spearman who knows, struck with the player in view, fights)', spear.state === 'hostile', spear.state);
  w.stand(RIDGE + 60, 1500); w.run(12);
  check('the player gone behind the hill: after some seconds the spearman gives up', spear.state !== 'hostile', spear.state);
}
{
  const w = world();
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 6, OZ, yawTo(1, 0), { free: true });
  a.seed = 0.9; a.greeted = false; w.run(1.5);
  check('a stranger walking up is turned to (and may be waved at)', Math.abs(Math.atan2(Math.sin(a.yaw - yawTo(-1, 0)), Math.cos(a.yaw - yawTo(-1, 0)))) < 0.3, a.yaw);
  a.knows = true; a.chore = 10; a.choreT = 3; w.run(0.5);
  check('one who only knows what the stranger is (nothing done to them) still greets them', a.action === 6 || a.chore === 10, [a.chore, a.action]);
  w.v.wronged = true; a.chore = 10; a.choreT = 3; w.run(0.5);
  check('one of a village the player has wronged does not wave', a.chore !== 10 && a.action === 0, [a.chore, a.action]);
}
{
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), deer = w.put(DEER, OX + 70, OZ + 60, yawTo(1, 0), { wild: true, free: true });
  w.run(0.5);
  w.brush(0, { kind: 1, x: size / 2, z: size / 2, r: 1e5, s: 40, dx: 1, dz: 0 }); w.run(1);
  check('a storm wind over the whole map: people take shelter; the deer does not bolt from it; nobody is blamed', a.state === 'flee' && deer.state === 'calm' && w.v.angry === 0, { a: a.state, deer: deer.state, angry: w.v.angry });
  w.brush(0, { kind: 0, x: 0, z: 0, s: 0 }); w.run(11);    // (they stay in shelter for a while after the gale)
  check('... and come out again some seconds after it ends', w.v.fear === 0, w.v.fear);
  w.brush(1, { kind: 3, x: size / 2, z: size / 2, r: 1e5, s: 0.01 }); a.state = 'calm'; a.hidden = false; a.inside = null; a.t = 5; w.run(1);
  check('rain over the whole map: weather, nobody stares at it', a.state === 'calm', a.state);
  w.brush(1, { kind: 16, x: OX + 20, z: OZ + 10, r: 12, s: 0.5 }); w.run(0.5);
  check('time bent beside them: the strange is stared at', a.state === 'confused', a.state);
}

{
  // the Storm package's list (12 numbers a slot): a storm's rain dulls sight; an empty slot is nothing
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 70, OZ, yawTo(-1, 0));
  w.P.storms = new Float32Array(48); w.run(0.2);
  check('an empty storm list: seen at 70 m', a.eye === 2, a.eye);
  const st = w.P.storms; st[0] = OX + 30; st[1] = OZ; st[2] = 200; st[3] = 1; st[10] = 1; w.run(0.2);
  check('inside a storm\'s rain: not seen at 70 m', a.eye === 0, a.eye);
  st[3] = 0; w.run(0.2);
  check('its slot emptied (strength 0): seen again', a.eye === 2, a.eye);
}

{
  // a house set alight before anyone knew goes on burning after they learn: it does not become the player's
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), b = w.put(VILLAGER, OX + 22, OZ + 4, yawTo(-1, 0));
  const hs = w.v.houses[0]; w.run(0.3);
  hs.fire = 1; w.run(0.2);                        // (it caught, nobody knows anything)
  w.stand(OX, OZ, 6); w.run(1.5); w.stand(OX, OZ);  // (now they see the player fly)
  for (let i = 0; i < 20; i++) { hs.fire = 1; hs.damage = Math.min(1, hs.damage + 0.05); w.run(0.1); }
  check('a fire that caught before they knew, burning on after: not blamed', w.v.knows && w.v.angry === 0, { knows: w.v.knows, angry: w.v.angry });
  a.heat = 1; a.burnBlamed = false; a.state = 'calm'; w.run(1);     // (caught alight before they knew: burning on)
  check('... nor does someone burning on from it', w.v.angry === 0, w.v.angry);
  a.heat = 0;
  hs.fire = 0; w.run(2); hs.fire = 1; w.run(0.2);      // (out for good, then alight again)
  check('... one that catches once they know, with the player in view: blamed', w.v.angry > 0, w.v.angry);
}

{
  // one who knows (the village not yet) watches the player as a house of theirs catches fire: that is enough
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const hs = w.v.houses[0];
  w.stand(hs.x + 15, hs.z + 15);
  const a = w.put(VILLAGER, hs.x + 20, hs.z, yawTo(-1, 0.2)), b = w.put(VILLAGER, hs.x + 60, hs.z + 40, yawTo(1, 0)), c = w.put(VILLAGER, hs.x + 70, hs.z + 50, yawTo(1, 0));
  w.run(0.3); a.knows = true; w.run(0.3);
  hs.fire = 1; w.run(0.2);
  check('a house catches fire before the eyes of one who knows: the village is angry', !w.v.knows && w.v.angry > 0, { knows: w.v.knows, angry: w.v.angry });
}

// ---------------------------------------------------------------- the coordinator's review (each reproduced first)
{
  // 1. knocked out by bolts while the player was out of sight: getting up later with the player in view is no blame
  const w = world(), { F } = w;
  const spear = w.put(SPEAR, RIDGE - 40, 1500, yawTo(1, 0), { free: true });
  w.v.knows = true; F.state.get(w.v.id).knows = true; spear.knows = true;
  w.stand(RIDGE + 60, 1500); w.run(4);                        // (behind the ridge: unseen)
  for (let i = 0; i < 4; i++) { w.bolt(spear.x + 0.5, spear.z); w.run(0.2); }
  check('(the spearman is out)', spear.out > 0 || spear.state === 'down', [spear.state, spear.out]);
  w.stand(RIDGE - 20, 1500);                                  // (now in plain view of a villager by it, as it lies there)
  w.put(VILLAGER, RIDGE - 35, 1504, yawTo(1, 0));
  spear.out = Math.min(spear.out, 1); spear.heat = 0; w.run(8);
  check('1. knocked out unseen, it gets up with the player in view: no blame, no fight', spear.state !== 'hostile' && w.v.angry === 0 && !w.news.some(t => /fighting/.test(t)), { st: spear.state, angry: w.v.angry, news: w.news });
}
{
  // 2. a bolt beside a villager of a village that knows, hurting nobody, the player in view: no blame
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(SPEAR, OX + 20, OZ, yawTo(-1, 0));
  w.v.knows = true; F.state.get(w.v.id).knows = true; a.knows = true; w.run(0.5);
  const hp0 = a.hp;
  w.bolt(a.x + 8, a.z); w.brush(1, { kind: 6, x: a.x + 8, z: a.z, r: 4, s: 1, last: 1 }); w.brush(2, { kind: 15, x: a.x + 8, z: a.z, r: 7, s: 0.35, last: 0 }); w.run(0.1);
  w.brush(1, { kind: 0, x: 0, z: 0, s: 0 }); w.brush(2, { kind: 0, x: 0, z: 0, s: 0 }); w.run(1);
  check('2. a bolt 8 m off, hurting nobody, the player in view, the village knowing: nobody blames them', a.hp === hp0 && w.v.angry === 0 && a.state !== 'hostile', { hp: a.hp, angry: w.v.angry, st: a.state });
}
{
  // 3. a storm over the whole land: people out in the open make for the nearest house and hide in it
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const hs = w.v.houses.filter(h => h.style !== 4 && h.damage < 0.4)[0];
  // (two spots 20 m or more from the wall of every house, within 60 m of one)
  const spots = [];
  for (let rr = 26; rr < 56 && spots.length < 2; rr += 3) for (let k = 0; k < 24 && spots.length < 2; k++) {
    const x = hs.x + Math.cos(k / 24 * 6.283) * rr, z = hs.z + Math.sin(k / 24 * 6.283) * rr;
    if (w.v.houses.every(h => Math.hypot(h.x - x, h.z - z) - h.rad > 20) && !spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 15)) spots.push([x, z]);
  }
  const a = w.put(VILLAGER, spots[0][0], spots[0][1], yawTo(1, 0), { free: true }), b = w.put(VILLAGER, spots[1][0], spots[1][1], yawTo(0, 1), { free: true });
  w.run(0.3);
  w.brush(0, { kind: 1, x: size / 2, z: size / 2, r: 1e5, s: 40, dx: 0, dz: 0 }); w.run(12);
  check('3. a whole-land storm: people 20+ m from a house end up in one', a.hidden && b.hidden, { a: [a.state, a.hidden, Math.round(Math.hypot(a.x - hs.x, a.z - hs.z))], b: [b.state, b.hidden] });
  // 4. ... it ends; the fright passes; a house then catches fire: they run from the house, not from where they stand
  w.brush(0, { kind: 0, x: 0, z: 0, s: 0 }); w.run(12);
  check('4. after it the shelter is over', !w.v.shelter && w.v.fear === 0, { shelter: w.v.shelter, fear: w.v.fear });
  for (const c of [a, b]) { c.hidden = false; c.inside = null; c.state = 'calm'; c.x = hs.x + 15; c.z = hs.z + 3; c.t = 5; }
  const h2 = w.v.houses.filter(h => h !== hs && h.style !== 4)[0]; h2.fire = 1; w.run(0.5);
  check('... a house fire then: they flee from the house', a.state === 'flee' && Math.hypot(a.threatX - h2.x, a.threatZ - h2.z) < 1, { st: a.state, threat: [a.threatX - h2.x, a.threatZ - h2.z] });
}
{
  // the door's answer is not overwritten by the frame's own happenings; Reset forgets the lines said once
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 10, OZ, yawTo(-1, 0)); w.run(0.3);
  const res = F.happened({ x: OX + 3, z: OZ, r: 1, kind: 'sword', harm: 0, fromPlayer: true });
  const seen = res.seen;
  w.bolt(OX + 40, OZ); w.run(0.1);
  check('the door\'s result stands through the next frame', res.seen === seen && seen >= 1, { seen, now: res.seen });
  F.seen.fight = true; F.reset();
  check('Reset forgets the lines said once', F.seen.fight === false, F.seen);
}

// ---------------------------------------------------------------- weather from the storm and the wide powers
{
  // 1. a small storm's gusts (a wind brush of mode GUST 0.25, under 60 m, over 22 m/s): weather, not an aimed harm
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const a = w.put(SPEAR, OX + 20, OZ, yawTo(-1, 0));
  w.v.knows = true; F.state.get(w.v.id).knows = true; a.knows = true; w.run(0.5);
  w.brush(1, { kind: 1, x: a.x, z: a.z, r: 45, s: 25, dx: 1, dz: 0, mode: 0.25, last: 0.3 }); w.run(1);
  w.brush(1, { kind: 0, x: 0, z: 0, s: 0 }); w.run(0.5);
  check('a storm\'s gust over a knowing village, the player in view: weather, nobody blames them', w.v.angry === 0 && a.state !== 'hostile', { angry: w.v.angry, st: a.state });
}
{
  // 2. a freeze: frozen where the simulation's ice grows at their spot, at any size; not where it makes only frost
  const w = world(), { F, sim } = w;
  w.stand(OX, OZ);
  const a = w.put(VILLAGER, OX + 20, OZ, yawTo(-1, 0)), b = w.put(VILLAGER, OX + 30, OZ + 8, yawTo(-1, 0));
  w.v.knows = true; F.state.get(w.v.id).knows = true; a.knows = true; b.knows = true; w.run(0.5);
  // (what the simulation answers for each spot: the ground, the ice there (growing at a's spot, none at b's), the air)
  let iceA = 0;
  const answer = () => { sim.folkGot = F._seq + 1e6; for (const [c, ice] of [[a, iceA], [b, 0]]) { const o = c.slot * STRIDE; sim.folkData[o] = height(c.x, c.z); sim.folkData[o + 2] = ice; sim.folkData[o + 4] = -6; } };
  w.brush(0, { kind: 5, x: size / 2, z: size / 2, r: 1e5, s: 1, mode: 1 });           // (over the whole map)
  w.run(1, () => { iceA += 0.004; answer(); });
  check('2. a whole-map freeze: one where ice grows round it is frozen in place', a.state === 'frozen' && a.frozen > 0.5, [a.state, a.frozen]);
  check('... one where it only chills the air (no ice) is not', b.state !== 'frozen' && b.frozen === 0, [b.state, b.frozen]);
  w.brush(0, { kind: 5, x: b.x, z: b.z, r: 100, s: 1, mode: 0.1 }); w.run(1, () => answer());
  check('... nor under a 100 m frost that makes no ice there', b.state !== 'frozen' && b.frozen === 0, [b.state, b.frozen]);
  check('... and a wide freeze is weather: nobody blames the player for it', w.v.angry === 0 && !F.creatures.some(c => c.state === 'hostile'), w.v.angry);
  w.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
}
{
  // 3. the Water's rain from the sky (kind 7): people take shelter; it proves nothing
  const w = world(), { F } = w;
  w.stand(OX, OZ);
  const hs = w.v.houses.filter(h => h.style !== 4 && h.damage < 0.4)[0];
  const a = w.put(VILLAGER, hs.x + hs.rad + 6, hs.z, yawTo(1, 0), { free: true });
  w.run(0.3);
  w.brush(0, { kind: 7, x: size / 2, z: size / 2, r: 1e5, s: 0.02, last: 1 }); w.run(6);
  check('3. wide rain over the village: people take shelter in a house; nobody learns anything', a.hidden && !a.knows && F.count().know === 0, { st: a.state, hidden: a.hidden, know: F.count().know });
  w.brush(0, { kind: 0, x: 0, z: 0, s: 0 });
}

{
  // touch: the player's body (the owner on build 933: "if I run into them they'll get pushed based on my speed")
  const w = world(), { F, player } = w;
  const near = (sp, kind = VILLAGER) => {
    w.stand(OX, OZ); player.vx = 0; player.vz = sp;
    const c = w.put(kind, OX, OZ + 0.45, 0, { free: true, wild: kind !== VILLAGER }); c.vx = c.vz = 0;
    w.run(1 / 30); const r = { air: c.air, vz: c.vz, vy: c.vy, d: Math.hypot(c.x - OX, c.z - OZ), st: c.state, sc: c.scale };
    c.gone = true; return r;
  };
  const still = near(0), walk = near(1.9), run = near(4.8), sprint = near(8), bison = near(8, BISON);
  player.vz = 0;
  check('touch: standing, it is only put out of the body; walking into it, it staggers away; running, it is knocked down; sprinting, thrown harder; a bison, heavier, less',
    !still.air && still.d > 0.42 + 0.3 * still.sc - 0.01 && walk.air && walk.vz > 0.5 && run.air && run.st === 'down' && sprint.vz > run.vz + 2 && sprint.vy > run.vy && bison.vz < sprint.vz * 0.7,
    { still, walk, run, sprint, bison });
}

{
  // ball lightning (game/powers.js ORB; the owner on build 933: "lightning ball that floats doesnt kill but stuns and
  // electries everything near")
  const { ORB } = await import('../../src/game/powers.js');
  const w = world(), { F, P } = w;
  w.stand(OX - 60, OZ);
  const a = w.put(VILLAGER, OX + 4, OZ, 0, { free: true }), b = w.put(VILLAGER, OX + 30, OZ, 0, { free: true }), hp0 = a.hp;
  P.orb = { on: true, x: OX, y: a.y + 2.4, z: OZ, near: null, nearAt: { x: 0, y: 0, z: 0 } };
  w.run(1);
  check('ball lightning: a person within ' + ORB.stun + ' m of it is stunned (down, crackling), not hurt, and its arc may leap to them; one 30 m off is not',
    a.state === 'down' && a.zap > 0.5 && a.hp === hp0 && b.state !== 'down' && !b.zap && P.orb.near && Math.abs(P.orb.near.x - a.x) < 0.01, { a: [a.state, a.zap, a.hp, hp0], b: [b.state, b.zap], near: P.orb.near });
  P.orb.on = false; P.orb.near = null; w.run(ORB.stunS + 8);
  check('... once it has gone, they get up', a.state !== 'down' && a.hp === hp0, [a.state, a.hp]);
}

{
  // a bolt into water (round 2, folk.js WET_BOLT): the water carries it to whoever swims or wades in it, far beyond the
  // 4.5 m a bolt on land reaches; one on dry land as far off is not touched
  const { WET_BOLT } = await import('../../src/game/folk.js');
  const w = world(), { F, P } = w;
  w.stand(OX - 80, OZ);
  const swimmer = w.put(VILLAGER, OX + 15, OZ, 0, { free: true }), dry = w.put(VILLAGER, OX - 15, OZ, 0, { free: true }), far = w.put(VILLAGER, OX, OZ + 30, 0, { free: true });
  const wet = () => { swimmer.swim = true; far.swim = true; };
  P.thunder.push({ x: OX, z: OZ, power: 1, wet: true }); w.run(0.3, wet);
  check('a bolt into water: a swimmer 15 m off is struck (down, hurt); a person on dry land 15 m off is not; a swimmer ' + (WET_BOLT.swim + 5) + ' m off is not',
    swimmer.state === 'down' && swimmer.hp < 1 && dry.state !== 'down' && dry.hp === 1 && far.state !== 'down' && far.hp === 1,
    { swimmer: [swimmer.state, swimmer.hp], dry: [dry.state, dry.hp], far: [far.state, far.hp] });
  const w2 = world();
  const sw2 = w2.put(VILLAGER, OX + 15, OZ, 0, { free: true });
  w2.P.thunder.push({ x: OX, z: OZ, power: 1 }); w2.run(0.3, () => { sw2.swim = true; });
  check('... a bolt on land as far from a swimmer does nothing to it', sw2.state !== 'down' && sw2.hp === 1, [sw2.state, sw2.hp]);
}

// ---------------------------------------------------------------- Bloom's Revive (round 3: game/powers.js REVIVE)
{
  const revive = on => {
    const w = world(), { F, P } = w;
    P.reviveAt = Powers.prototype.reviveAt; P.reviveSpot = Powers.prototype.reviveSpot;     // (the game's own, on the made-up brushes)
    w.stand(OX - 40, OZ);
    const down = w.put(VILLAGER, OX, OZ, 0, { free: true }), gone = w.put(VILLAGER, OX + 6, OZ + 4, 0, { free: true });
    F._hurt(down, 99, false); F._swallowed(gone);
    w.run(0.5);
    const was = { down: down.state === 'down' && down.out > 0, lost: (F.lost || []).filter(e => e.on).length };
    if (on) w.brush(0, { x: OX, z: OZ, r: 30, kind: 9, mode: 4, s: 1 });
    w.run(3.5);
    const back = F.creatures.filter(c => !c.gone && c.revived && c !== down && c.kind === VILLAGER);
    return { was, up: down.state !== 'down' && !(down.out > 0) && down.hp > 0, back: back.length, inVillage: back.length > 0 && w.v.people.includes(back[0]), lost: (F.lost || []).filter(e => e.on).length };
  };
  const a = revive(true), b = revive(false);
  check('Revive held over a knocked-out villager and one the black hole took: within 3.5 s the one is up and the other walks back into its village',
    a.was.down && a.was.lost === 1 && a.up && a.back === 1 && a.inVillage && a.lost === 0, a);
  check('... without it the one stays down and the other stays lost', b.was.down && !b.up && b.back === 0 && b.lost === 1, b);
}

console.log(ok ? '\nall passed' : '\nFAILED');
process.exit(ok ? 0 : 1);
