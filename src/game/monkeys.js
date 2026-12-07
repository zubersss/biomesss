// Monkeys (the owner, 2026-12-07: "have monkeys that climb some of the trees"). A troop keeps together in the forest
// as any herd does (folk.js), but a monkey lives in the trees: now and then one makes for a tree near it (one of the
// map's own canopy trees or giant emergents, gpu/plants.js broadleaf and kapok), climbs its trunk hand over hand,
// pulls itself up onto the fork, turns and goes out along a bough, and sits there a while; then back to the trunk and
// down again. Frightened, one with a tree near runs to it and up it, fast, and stays up until it is calm again,
// where a deer would bolt.
// c.climb (null on the ground): { x, z: the trunk's foot (window m), r: its radius, top: how high it sits (m over the
//   foot), bough: how far out along its bough (m from the trunk's middle), a: the side of the trunk it climbs (angle),
//   h: how high it is now (m over the foot), u: how far through going out onto its bough (0 on the trunk's face .. 1
//   sitting out on it), v: how upright it is (1 against the trunk), mode: 'to' (on the ground, on its way to the
//   foot), 'up', 'out', 'sit', 'in', 'down'; t: time left in the mode, dur: what the sit was given, scared, since }
// The drawing (folk.js fill): on the trunk it is turned nose up against it (action 6, its time how upright: the
// BEASTS shader); sitting out on its bough it rests, its legs folded (action 5).

// the trees it climbs: their height (m, size 1), how far up their trunk it goes, the trunk's radius there, how far
// out along a bough it sits (as gpu/plants.js builds them: the canopy tree forks at 7 m, the emergent's limbs spread
// level from about 20 m)
export const MONKEY_TREES = {
  broadleaf: { tall: 14, climb: 0.5, r: 0.3, bough: 2.2 },
  kapok: { tall: 28, climb: 0.72, r: 0.4, bough: 3.6 },
};
// up: how fast it climbs (m/s), scared: frightened, down: coming down, out: along its bough; reach: how far it looks
// for a tree when calm (m), flee: when frightened; sit: how long it sits [fewest, most] (s); every: the chance, when
// a calm one next makes up its mind, that it goes up a tree; give: how long it tries to reach the foot (s)
export const CLIMB = { up: 1.3, scared: 3.2, down: 1.5, out: 0.8, reach: 26, flee: 24, sit: [14, 42], every: 0.4, give: 25 };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const yawTo = (dx, dz) => Math.atan2(dx, -dz);

// The nearest tree it can climb to (x, z) within `reach` m, from the map's plants ({ data, kinds: [{ name, chunks }],
// chunk }): { x, z, r, top, bough } or null
export function treeNear(plants, x, z, reach) {
  if (!plants || !plants.kinds) return null;
  let best = -1, bd = reach * reach, bT = null;
  const D = plants.data, half = (plants.chunk || 96) / 2 + reach;
  for (const k of plants.kinds) {
    const T = MONKEY_TREES[k.name]; if (!T) continue;
    const ch = k.chunks;
    for (let i = 0; i < ch.length; i += 4) {
      if (Math.abs(ch[i + 2] - x) > half || Math.abs(ch[i + 3] - z) > half) continue;
      for (let j = ch[i], e = ch[i] + ch[i + 1]; j < e; j++) {
        const dx = D[j * 4] - x, dz = D[j * 4 + 1] - z, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; best = j; bT = T; }
      }
    }
  }
  if (best < 0) return null;
  const s = D[best * 4 + 2];
  return { x: D[best * 4], z: D[best * 4 + 1], r: bT.r * s, top: bT.tall * s * bT.climb, bough: bT.bough * s };
}

// Sets off for a tree (or returns false when there is none near)
export function makeFor(c, plants, reach, scared) {
  const t = treeNear(plants, c.x, c.z, reach); if (!t) return false;
  c.climb = { ...t, a: 0, h: 0, u: 0, v: 0, mode: 'to', t: CLIMB.give, dur: 1, scared, since: 0 };
  return true;
}

// On its way to the foot (on the ground, from folk.js _beast): the way it wants to go (m/s), or [0, 0] once it has
// reached the trunk and begun to climb
export function towardTree(c, dt, run, walk) {
  const C = c.climb, dx = C.x - c.x, dz = C.z - c.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-3;
  C.t -= dt;
  if (C.t <= 0) { c.climb = null; return [0, 0]; }
  if (d < C.r + 0.7) {
    // at the foot: on the near face of the trunk, facing it, and up
    C.a = Math.atan2(-dz, -dx); C.mode = 'up'; C.v = 0; C.h = 0;
    c.vx = 0; c.vz = 0;
    return [0, 0];
  }
  const sp = C.scared ? run : walk * (d > 12 ? 1.6 : 1);
  return [dx / d * sp, dz / d * sp];
}

// Up the tree (from folk.js _creature, in place of walking): where it is, how it faces, how fast its limbs go
// (c.climbSp, for the gait). ground: the land at the trunk's foot. rnd: a random source. Returns false once it is
// down again (c.climb is null then).
export function climbStep(c, dt, ground, rnd) {
  const C = c.climb, scared = c.state === 'flee' || c.state === 'hostile';
  // (its fright wears off up here as on the ground)
  c.t -= dt; if (scared && c.t <= 0) { c.state = 'calm'; c.t = 2 + rnd() * 3; }
  C.t -= dt; C.since += dt;
  let sp = 0;
  if (C.mode === 'up') {
    const v = C.scared ? CLIMB.scared : CLIMB.up;
    C.h = Math.min(C.top, C.h + v * dt); C.v = Math.min(1, C.v + dt * 2.5); sp = v;
    if (C.h >= C.top) { C.mode = 'out'; C.u = 0; }
  } else if (C.mode === 'out' || C.mode === 'in') {
    // (pulled up onto the fork, turned round on it, then out along the bough; the same back, the other way)
    const k = dt * CLIMB.out / Math.max(C.bough, 1);
    C.u = C.mode === 'out' ? Math.min(1, C.u + k) : Math.max(0, C.u - k);
    sp = smooth(0.55, 0.6, C.u) * (1 - smooth(0.95, 1, C.u)) * CLIMB.out + (C.u < 0.3 ? CLIMB.up * 0.6 : 0);
    if (C.mode === 'out' && C.u >= 1) { C.mode = 'sit'; C.dur = C.t = CLIMB.sit[0] + rnd() * (CLIMB.sit[1] - CLIMB.sit[0]); }
    else if (C.mode === 'in' && C.u <= 0) { C.mode = 'down'; C.scared = false; }
  } else if (C.mode === 'sit') {
    // (frightened, it stays up: the time it has sat is kept, so the drawing's pose does not jump)
    if (scared && C.t < 6) { C.dur += 6 - C.t; C.t = 6; }
    if (C.t <= 0) C.mode = 'in';
  } else if (C.mode === 'down') {
    if (scared) { C.mode = 'up'; C.scared = true; }
    else {
      C.h = Math.max(0, C.h - CLIMB.down * dt); sp = CLIMB.down;
      if (C.h <= 0) {
        // down: off the trunk, turned away from it
        const ax = Math.cos(C.a), az = Math.sin(C.a);
        c.x = C.x + ax * (C.r + 0.4); c.z = C.z + az * (C.r + 0.4); c.y = ground; c.yaw = yawTo(ax, az);
        c.climb = null; c.action = 0; c.actionT = 0; c.t = 2 + rnd() * 3; c.climbSp = 0;
        return false;
      }
    }
  }
  // upright against the trunk until it pulls itself onto the fork
  C.v = C.mode === 'up' || C.mode === 'down' ? C.v : 1 - smooth(0.0, 0.3, C.u);
  // where it is: on the trunk's face, then over the fork (turning round), then out along the bough on its own side
  const ax = Math.cos(C.a), az = Math.sin(C.a);
  const out = C.r * (1 - smooth(0.0, 0.3, C.u)) + C.bough * smooth(0.6, 1.0, C.u);
  c.x = C.x + ax * out; c.z = C.z + az * out;
  c.y = ground + C.h + 0.3 * smooth(0.0, 0.3, C.u);
  c.yaw = yawTo(-ax, -az) + Math.PI * smooth(0.3, 0.55, C.u);
  c.vx = 0; c.vz = 0; c.vy = 0;
  c.climbSp = sp;
  return true;
}

// what the drawing is given for it in the tree: [action, its time]
export function climbPose(c) {
  const C = c.climb;
  if (C.mode === 'sit') return [5, Math.min(1, Math.max(0, 1 - C.t / Math.max(C.dur, 1e-3)))];
  return [6, C.v];
}
