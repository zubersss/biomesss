// Pictures of mist and time over a wide area: every form (held still, slid, tapped) at 50 m, 300 m, 1500 m and the
// whole map, on whatever place is open.
// node tools/phys.cjs tools/tests/wide-views.js --url "?place=prairie&nogov&views=mist-held,time" --out shots/wide.png --w 1204 --h 540
// (?views= picks some of: mist-held, mist-low, mist-slid, mist-tap, mist-meets, time; ?sizes=50,300,1500,whole the
// sizes; ?yaw= the way the eye looks; ?fly=200 takes each picture from so many metres up as well)
const prm = new URLSearchParams(location.search);
const P = g.powers, out = {};
const only = (prm.get('views') || '').split(',').filter(Boolean);
const sizes = (prm.get('sizes') || '50,300,1500,whole').split(',');
const fly = +(prm.get('fly') || 0);
const WIND = 0, FIRE = 1, ICE = 4, MIST = 6, TIME = 8;
const areaFor = s => s === 'whole' ? 1 : 0.95 * Math.min(Math.log(+s / 4) / Math.log(375), 0.999);   // (1500 m: just under the whole map)
const [sx, sz] = g.map.meta.start, yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0.785);
const aim = { x: sx + Math.sin(yaw) * 40, y: 0, z: sz - Math.cos(yaw) * 40 }; aim.y = g.map.solidAt(aim.x, aim.z);
const idle = { sel: 0, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
const step = input => P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
// the powers alone, frame by frame (mist over a wide area lives on the page's side and bent time shows by the brushes:
// the simulation need not step for a picture of either)
const press = (sel, area, dir, str = 1) => {
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  step(input); input.cast.pressed = false; return input;
};
const keep = (input, ms) => { const t0 = input.cast.heldMs; for (let t = 33.3; t <= ms; t += 33.3) { input.cast.heldMs = t0 + t; step(input); } };
const letGo = input => { input.cast.down = false; input.cast.released = true; step(input); input.cast.released = false; };
const tap = (sel, area, dir) => { const input = press(sel, area, dir); input.cast.heldMs = 120; letGo(input); };
const wait = s => { for (let i = 0; i < Math.round(s * 30); i++) step(idle); };
// a picture taken while the powers stand still; from the ground, and from the air if asked
const eye = up => {
  h.look(sx, sz, yaw, up ? 0.45 : 0.10, up ? 24 : 9);
  if (up) { g.player.y = g.map.solidAt(sx, sz) + up; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  else g.player.flying = false;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
};
const still = async name => {
  const u = P.update; P.update = () => P.hint;
  try {
    eye(0); await h.shot(name);
    if (fly) { eye(fly); await h.shot(name + '-air'); eye(0); }
  } finally { P.update = u; }
  out[name] = { banks: Array.from(P.banks).map(v => +v.toFixed(2)), clears: Array.from(P.clears).map(v => +v.toFixed(2)), pace: +P.clock.pace.toFixed(3), look: +P.clock.look.toFixed(3), hint: P.hint };
};
g.pause(true); await h.run(30);
g.world.fogs = P.fogs; g.world.fogRise = P.fogRise; g.world.fogWide = P.wide;
const fresh = () => { P.reset(); step(idle); };
const views = {
  // held still, at full: fog lies over the area; let go, it is still there twenty seconds on, thinning
  async 'mist-held'() {
    for (const s of sizes) { fresh(); const i = press(MIST, areaFor(s)); keep(i, 3200); await still('mist-held-' + s); letGo(i); if (s === '300') { wait(22); await still('mist-held-300-after22s'); } }
  },
  // the low end: barely slid, a thin mist over the whole map
  async 'mist-low'() { fresh(); const i = press(MIST, 1, null, 1); keep(i, 600); letGo(i); wait(1); await still('mist-low-whole'); },
  // slid: a bank that rolls the way it is sent (here to the right, then away)
  async 'mist-slid'() {
    for (const s of sizes) {
      fresh(); const i = press(MIST, areaFor(s), [1, 0]); keep(i, 2000); await still(`mist-slid-${s}-2s`); keep(i, 5000); await still(`mist-slid-${s}-7s`); letGo(i); wait(8); await still(`mist-slid-${s}-let-go-8s`);
    }
  },
  // tapped: a fog that comes and goes
  async 'mist-tap'() {
    for (const s of sizes) { fresh(); tap(MIST, areaFor(s)); wait(1.2); await still(`mist-tap-${s}-1s`); wait(6.5); await still(`mist-tap-${s}-8s`); }
  },
  // the other powers in a wide bank: heat burns a clearing, a gale blows a lane, ice freezes it out
  async 'mist-meets'() {
    fresh(); let i = press(MIST, 1); keep(i, 3200); letGo(i);
    i = press(FIRE, 0.6); keep(i, 2500); await still('mist-whole-heat-clearing'); letGo(i); wait(3); await still('mist-whole-heat-closed-3s');
    i = press(WIND, 0.45, [0, 1]); keep(i, 2500); await still('mist-whole-gale-lane'); letGo(i);
    fresh(); i = press(MIST, 1); keep(i, 3200); letGo(i);
    i = press(WIND, 1, [1, 0]); keep(i, 1500); await still('mist-whole-gale-whole-1.5s'); letGo(i);
  },
  // time: stopped (tapped), slow (held still), fast forward (slid away), rewind (slid toward the eye)
  async time() {
    for (const s of sizes) {
      fresh(); tap(TIME, areaFor(s)); wait(0.5); await still(`time-stopped-${s}`);
      fresh(); let i = press(TIME, areaFor(s)); keep(i, 2600); await still(`time-slow-${s}`); letGo(i);
      fresh(); i = press(TIME, areaFor(s), [0, 1]); keep(i, 1500); await still(`time-fast-${s}`); letGo(i);
      fresh(); i = press(TIME, areaFor(s), [0, -1]); keep(i, 1500); await still(`time-rewind-${s}`); letGo(i);
    }
  },
};
for (const [name, fn] of Object.entries(views)) { if (only.length && !only.includes(name)) continue; await fn(); }
P.reset();
return out;
