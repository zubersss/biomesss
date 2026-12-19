// The ball of water the Gather makes of the clouds (the owner, 2026-12-07: "when I use gather to gather the clouds
// the clouds should all gather to that point and turn into a waterball that I can control and send out or expand
// back into clouds"). The Gather aimed at the clouds draws in those inside its ring (gpu/cloudbodies.js), they merge
// into one dark cloud, and held on, that is squeezed into a ball of water (CloudBodies hands it over: `formed`). From
// then on it is the game's, here:
//   held: it hangs at the aim and follows it; more clouds the Gather still brings in swell it;
//   slid (the pad held and then slid, as any send): it flies off that way, steered while the thumb stays down, falls
//     in an arc and bursts where it lands, a flood and a ring of force (game/cloudpush.js lays them);
//   let go: it breaks back into clouds where it is, flung out round it (CloudBodies.expand, game/cloudpush.js).
// Drawn by gpu/waterball.js. All places in the window's metres (the game's), y the height (m).

// The ball's size by the clouds in it (n; a fair cloud is 1): first + per x cube root of n, never over most (m).
const WBM = [0, 0];                // (a move through the bends: one array, rewritten)
export const WATER_BALL = { r: [6, 10, 40], follow: 3.5, grow: 0.6, speed: [35, 80], toss: 6, fall: 9.8, steer: 2.5, life: 30, wobble: [0.35, 1.0],
  keep: 3, freeze: 1, boil: 0.3, puff: 0.3, blow: 0.5 };
// What the other powers do to a ball (round 3; until build 1016 nothing could: choosing another power let the held
// one go at once, and one in flight read only the bends of space). Chosen another power, the held one hangs where it
// is for `keep` s (then it is let go as before; Gravity held again takes it back), so it can be worked on. Within an
// Ice brush it freezes, through in `freeze` s at full charge (white, still: let go, it falls as a block of ice and
// lands as ice: its flood with an Ice burst over the middle of it, game/powers.js _waterBalls); within Fire it thaws first, then boils away `boil` of itself a second at full heat, the
// steam a cloud again (a puff each `puff` of a cloud boiled off); in a driven Wind it is carried, `blow` of the
// wind's speed a second.
// Its burst: water poured over a disc `wide` times its radius (within the two figures, m) for `secs` seconds at `rate`
// + `per` a cloud in it, m a second (at most `most`), and a ring of force `ring` strong.
export const WATER_BURST = { wide: 2.2, r: [25, 80], secs: 1.6, rate: 0.9, per: 0.12, most: 5, ring: 0.6 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const ballRadius = n => Math.min(WATER_BALL.r[0] + WATER_BALL.r[1] * Math.cbrt(Math.max(n, 0.1)), WATER_BALL.r[2]);
// One brush (the 12 numbers of q from k) on a ball: Ice freezes it, Fire thaws then boils it, a driven Wind carries it.
// (Math.hypot builds an arguments list on every call: plain roots here, on the per-frame path)
function brushOn(b, dt, q, k) {
  const kind = q[k + 3], s = q[k + 6], mode = q[k + 7];
  if (!(s > 0) || (kind !== 1 && kind !== 2 && kind !== 5)) return;
  const ox = q[k] - b.x, oz = q[k + 1] - b.z, reach = q[k + 2] + b.r;
  if (ox * ox + oz * oz > reach * reach) return;
  if (kind === 5) b.ice = Math.min(1, b.ice + dt * (0.4 + 0.6 * clamp(mode, 0, 1)) / WATER_BALL.freeze);
  else if (kind === 2 && mode < 2.5) {
    // (Fire's strength is its heat rate, 40 to 3500: a tenth of the way is a fair flame)
    const f = clamp(0.25 + s / 1500, 0, 1);
    if (b.ice > 0) b.ice = Math.max(0, b.ice - dt * 1.5 * f);
    else { const n = Math.min(b.n, WATER_BALL.boil * b.n * dt * f); b.n -= n; b.boiled += n; }
  } else if (kind === 1 && mode < 0.5) {
    const dx = q[k + 4], dz = q[k + 5], L = Math.sqrt(dx * dx + dz * dz); if (L < 1e-3) return;
    const a = WATER_BALL.blow * s * dt / L;
    if (b.held) { b.x += dx * a * 0.5; b.z += dz * a * 0.5; } else { b.vx += dx * a; b.vz += dz * a; }
  }
}

export class WaterBalls {
  constructor() {
    this.list = [];          // every ball out: { x, y, z, r, n, wob, form, vx, vy, vz, held, sent, age }
    this.hand = null;        // the one held at the aim (also in the list)
    this.bursts = [];        // balls that came down this frame: { x, z, y, r, n } (game/cloudpush.js lays the flood)
    this.expands = [];       // balls let go this frame: { x, y, z, n } (game/cloudpush.js turns them back into clouds)
    this.last = null;        // the last burst (tests)
  }
  reset() { this.list.length = 0; this.hand = null; this.bursts.length = 0; this.expands.length = 0; this.last = null; }

  // A ball squeezed out of the clouds at x, y, z, of n clouds: in the hand (one at a time: a second joins the first).
  form(x, y, z, n) {
    if (this.hand) { this.hand.n += n; return this.hand; }
    const b = { x, y, z, r: ballRadius(n), n, wob: WATER_BALL.wobble[1], form: 0, vx: 0, vy: 0, vz: 0, held: true, sent: false, age: 0, steer: null, ice: 0, boiled: 0 };
    this.list.push(b); this.hand = b;
    return b;
  }
  // More cloud brought in to the one held.
  feed(n) { if (this.hand && n > 0) { this.hand.n += n; this.hand.wob = Math.max(this.hand.wob, 0.8); } }
  // The held one sent off the way dx, dz (a unit, on the ground), slid `slid` of the way (0..1).
  send(dx, dz, slid) {
    const b = this.hand; if (!b) return null;
    const v = WATER_BALL.speed[0] + (WATER_BALL.speed[1] - WATER_BALL.speed[0]) * clamp(slid, 0, 1);
    b.vx = dx * v; b.vz = dz * v; b.vy = WATER_BALL.toss; b.held = false; b.sent = true; b.wob = WATER_BALL.wobble[1]; b.steer = null;
    this.hand = null;
    return b;
  }
  // While the thumb stays down after a send: the way it is steered (null: left to fly).
  steer(b, dx, dz, slid) { if (b) b.steer = dx === null ? null : { dx, dz, v: WATER_BALL.speed[0] + (WATER_BALL.speed[1] - WATER_BALL.speed[0]) * clamp(slid, 0, 1) }; }
  // The held one let go: back into clouds. (Frozen: it falls where it hangs, a block of ice, and bursts as ice.)
  release() {
    const b = this.hand; if (!b) return;
    if (b.ice >= 0.5) { b.held = false; b.sent = true; b.vx = b.vz = b.vy = 0; b.steer = null; this.hand = null; return; }
    this.expands.push({ x: b.x, y: b.y, z: b.z, n: b.n });
    this._drop(b);
  }
  // The powers' brushes on one ball (P: the powers; P.b, the eight brushes and lasting things, 12 numbers each: x, z,
  // radius, kind, dx, dz, strength, mode ..., as wgsl/sim.js reads them; P.skyB the one aimed at the air). A brush
  // stands as a column: the ball is in it when its middle is within the brush's radius and its own across.
  // (brushOn, below, a plain function: no closure made for each ball each frame)
  _powersOn(b, dt, P) {
    if (P.b) for (let k = 0; k + 11 < P.b.length; k += 12) brushOn(b, dt, P.b, k);
    if (P.skyB) brushOn(b, dt, P.skyB, 0);
    if (b.boiled >= WATER_BALL.puff || (b.boiled > 0 && b.n < 0.05)) { this.expands.push({ x: b.x, y: b.y + b.r, z: b.z, n: b.boiled }); b.boiled = 0; }
  }
  _drop(b) { const k = this.list.indexOf(b); if (k >= 0) this.list.splice(k, 1); if (this.hand === b) this.hand = null; }

  // One step. aim: where the held one hangs ({ x, y, z } or null: it stays); ground(x, z): the height of the land or
  // the water there; size: the window's width (a ball that leaves it bursts at its rim).
  // (bends: the powers, whose bends of space carry a ball in flight: Powers.bendMove)
  update(dt, aim, ground, size = 0, bends = null) {
    this.bursts.length = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.age += dt;
      b.form = Math.min(1, b.form + dt / WATER_BALL.grow);
      const R = ballRadius(b.n); b.r += (R - b.r) * Math.min(1, dt * 2);
      b.wob += (WATER_BALL.wobble[b.sent ? 1 : 0] * (b.sent ? 0.8 : 1) - b.wob) * Math.min(1, dt * 1.2);
      if (bends) { this._powersOn(b, dt, bends); if (b.n < 0.05) { this.expands.push({ x: b.x, y: b.y + b.r, z: b.z, n: b.n }); this._drop(b); continue; } }
      if (b.held) {
        // (hanging at the aim: it follows it, never into the land)
        if (aim) {
          const a = 1 - Math.exp(-dt * WATER_BALL.follow), floor = ground(aim.x, aim.z) + b.r + 4;
          b.vx = (aim.x - b.x) * a / Math.max(dt, 1e-3); b.vz = (aim.z - b.z) * a / Math.max(dt, 1e-3);
          b.x += (aim.x - b.x) * a; b.z += (aim.z - b.z) * a; b.y += (Math.max(aim.y, floor) - b.y) * a;
        }
        continue;
      }
      // flying: steered while the thumb stays down, falling in an arc
      if (b.steer) { const k = Math.min(1, dt * WATER_BALL.steer); b.vx += (b.steer.dx * b.steer.v - b.vx) * k; b.vz += (b.steer.dz * b.steer.v - b.vz) * k; }
      // Black Hole spirals flying water/ice balls inward toward its accretion ring!
      const hole = bends?.hole;
      if (hole?.on && hole.reach > 0) {
        const hx = hole.x - b.x, hz = hole.z - b.z, hd = Math.hypot(hx, hz);
        if (hd < hole.reach) {
          const pull = dt * 65 * hole.pull * (1 - hd / hole.reach) / Math.max(2, hd);
          b.vx += (hx + 0.35 * hz) * pull; b.vz += (hz - 0.35 * hx) * pull;
          b.vy += (hole.y - b.y) * pull * 0.4;
          if (hd < hole.eventR + b.r * 0.6) { this._drop(b); continue; }
        }
      }
      b.vy -= WATER_BALL.fall * dt;
      const sx = b.x, sz = b.z;
      if (bends) { bends.bendMove(b.x, b.z, b.vx * dt, b.vz * dt, WBM); b.x += WBM[0]; b.z += WBM[1]; } else { b.x += b.vx * dt; b.z += b.vz * dt; }
      b.y += b.vy * dt;
      // Space Portals: flying water/ice balls pass cleanly through linked doorways!
      if (bends?.portalSide && bends.portals?.[7] > 0 && (b.warps || 0) < 2) {
        for (let pk = 0; pk < 2; pk++) {
          const s0 = bends.portalSide(pk, sx, sz), s1 = bends.portalSide(pk, b.x, b.z);
          if (!bends.portalCross(pk, s0, s1, b.x, b.y, b.z)) continue;
          const tr = bends.portalCarry(pk, b.x, b.y, b.z, b.vx, b.vz);
          b.x = tr.x; b.y = Math.max(ground(tr.x, tr.z) + b.r, tr.y); b.z = tr.z;
          b.vx = tr.vx; b.vz = tr.vz; b.warps = (b.warps || 0) + 1;
          break;
        }
      }
      const g = ground(b.x, b.z), out = size > 0 && (b.x < 0 || b.z < 0 || b.x > size || b.z > size);
      if (b.y - 0.5 * b.r <= g || out || b.age > WATER_BALL.life) {
        const bu = { x: clamp(b.x, 1, size > 0 ? size - 1 : 1e9), z: clamp(b.z, 1, size > 0 ? size - 1 : 1e9), y: g, r: b.r, n: b.n, ice: b.ice };
        this.bursts.push(bu); this.last = bu;
        this._drop(b);
      }
    }
  }
}
