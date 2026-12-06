// The clouds as bodies (gpu/cloudbodies.js): taken off the grid by a force, pushed, coasting, standing, thinning out;
// the Gather's thunderhead; nothing at all when no force acts.   node tools/tests/cloud-bodies.test.mjs
const root = process.env.CLOUD_ROOT || new URL('../../', import.meta.url).pathname;
const { CloudSeeds, SEED_COUNT, SEED_FLOATS, SEED_PERIOD, SEED_CELL, FREE_MAX } = await import(root + 'src/gpu/cloudseeds.js');
const { CloudBodies, FORCE_FLOATS, FORCE_MAX, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_LIFT, reachOf } = await import(root + 'src/gpu/cloudbodies.js');

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL: ' + m); } };
const make = () => { const sd = new CloudSeeds({ cover: 0.44, type: 0.58 }); sd.all(); return { sd, bd: new CloudBodies(sd) }; };
const F = new Float32Array(FORCE_MAX * FORCE_FLOATS);
const put = (i, kind, x, z, r, k, dx = 0, dz = 0, m = 0) => { const o = i * FORCE_FLOATS; F[o] = kind; F[o + 1] = x; F[o + 2] = z; F[o + 3] = r; F[o + 4] = k; F[o + 5] = dx; F[o + 6] = dz; F[o + 7] = m; };
const standing = sd => { let n = 0; for (let q = 0; q < SEED_COUNT; q++) if (sd.data[q * SEED_FLOATS + 4] >= 0.3) n++; return n; };
const body = (sd, k) => { const o = (SEED_COUNT + k) * SEED_FLOATS; return { x: sd.data[o], z: sd.data[o + 1], r: sd.data[o + 2], h: sd.data[o + 3], s: sd.data[o + 4], base: sd.data[o + 5] }; };
const run = (bd, secs, n, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) bd.step(dt, F, n); };
const X = 8000, Z = 9000;

// ---- nothing acts: nothing happens, and nothing is kept
{
  const { sd, bd } = make(), before = sd.data.slice();
  run(bd, 1, 0);
  ok(bd.n === 0 && sd.nFree === 0 && bd.quick === 0 && !bd.moved, 'idle: no body, not quick, nothing to send');
  let same = true; for (let i = 0; i < before.length; i++) if (before[i] !== sd.data[i]) same = false;
  ok(same, 'idle: the seeds are untouched');
  ok(sd.touched.length === 0, 'idle: no seed sent out of turn');
}

// ---- a stream of wind: the clouds in it leave the grid at once and are carried along
{
  const { sd, bd } = make(), n0 = standing(sd);
  put(0, F_STREAM, X, Z, 60, 1, 1, 0);
  bd.step(1 / 30, F, 1);
  ok(bd.n >= 2, 'stream: clouds taken off the grid (' + bd.n + ')');
  ok(standing(sd) + bd.n === n0, 'stream: each body is a cloud the grid no longer holds (' + standing(sd) + ' + ' + bd.n + ' = ' + n0 + ')');
  ok(sd.touched.length === bd.n, 'stream: the emptied cells are sent');
  ok(bd.quick > 0 && bd.moved, 'stream: the volume follows fast');
  // (the one nearest the stream's middle: followed by the cell it left, since a body's slot changes as others go)
  let k0 = 0, best = 1e9; for (let k = 0; k < bd.n; k++) { const b = body(sd, k), d = Math.hypot(b.x - X, b.z - Z); if (d < best) { best = d; k0 = k; } }
  const home = bd.home[k0], slot = () => sd.freed[home] - 1;
  const a = body(sd, k0);
  run(bd, 1, 1);
  ok(Math.hypot(bd.vx[slot()], bd.vz[slot()]) > 60, 'stream: up to speed within a second (' + Math.hypot(bd.vx[slot()], bd.vz[slot()]).toFixed(0) + ' m/s)');
  run(bd, 2, 1);
  const b = body(sd, slot());
  ok(b.x - a.x > 150 && Math.abs(b.z - a.z) < 40, 'stream: 150 m and more down the wind in three seconds (' + (b.x - a.x).toFixed(0) + ' m)');
  ok(b.s >= 0.99 && Math.abs(b.r - a.r) < 1, 'stream: as solid and as wide as it was');
  // let go: it coasts, slows and stands; the sky's drift carries it as it does every seed (its place is the frame's)
  run(bd, 0.5, 0);
  ok(Math.hypot(bd.vx[slot()], bd.vz[slot()]) > 30, 'let go: it coasts on');
  run(bd, 12, 0);
  ok(Math.hypot(bd.vx[slot()], bd.vz[slot()]) < 1.5 && bd.rest[slot()] > 1, 'let go: it has come to rest in 12 s');
  const c = body(sd, slot());
  ok(c.s >= 0.99, 'at rest: still a solid cloud');
  run(bd, 4, 0);
  ok(bd.quick === 0 && !bd.moved, 'at rest: the volume is no longer hurried, nothing is sent');
  // after standing its while it thins out and is gone; the cell it left is empty as a burnt one
  run(bd, 95, 0, 1 / 10);
  ok(bd.n === 0 && sd.nFree === 0, 'after its while: every body gone (' + bd.n + ' left)');
  ok(sd.freed[home] === 0 && sd.burn[home] > 0.5, 'the cell it left is free again and empty for now');
  let clean = true; for (let i = SEED_COUNT * SEED_FLOATS; i < sd.data.length; i++) if (sd.data[i] !== 0) clean = false;
  ok(clean, 'no numbers left after the grid');
}

// ---- the Gather: clouds from far round come in and down, and merge into one thunderhead
{
  const { sd, bd } = make();
  put(0, F_GATHER, X, Z, 50, 1, 0, 0, 1);
  ok(Math.abs(reachOf(F, 0) - 1000) < 1, 'gather: a kilometre of reach at full charge and might');
  put(0, F_GATHER, X, Z, 50, 0.3, 0, 0, 0);
  ok(reachOf(F, 0) < 320, 'gather: a short reach when weak');
  put(0, F_GATHER, X, Z, 50, 1, 0, 0, 1);
  run(bd, 2, 1);
  ok(bd.n >= 8, 'gather: many clouds on their way (' + bd.n + ')');
  let down = 0; for (let k = 0; k < bd.n; k++) if (bd.y[k] < -10) down++;
  ok(down >= 4, 'gather: they come down (' + down + ')');
  run(bd, 14, 1);
  const H = bd.head, o = {};
  ok(H.on && H.n >= 4, 'gather: a thunderhead of several clouds (' + H.n.toFixed(1) + ')');
  const t = body(sd, H.k); bd.headAt(o);
  ok(t.r > 240 && t.h > 350 && t.s > 1.4, 'thunderhead: wide, tall and heavy (r ' + t.r.toFixed(0) + ', h ' + t.h.toFixed(0) + ', s ' + t.s.toFixed(2) + ')');
  ok(o.on && o.k > 0.4 && Math.hypot(o.x - X, o.z - Z) < 30, 'thunderhead: dark, over the point (' + o.k.toFixed(2) + ')');
  ok(bd.n <= FREE_MAX, 'never more bodies than there is room for');
  // let go: it lives on, then goes
  run(bd, 1, 0);
  ok(H.on && !H.held && H.left > 25, 'let go: it lives on (' + H.left.toFixed(0) + ' s)');
  run(bd, 20, 0, 1 / 10);
  ok(H.on && body(sd, H.k).s > 1.2, 'twenty seconds on: still dark');
  run(bd, 250, 0, 1 / 10);
  ok(!H.on && bd.n === 0, 'in the end it is gone, and every body with it (' + bd.n + ')');
}

// ---- a whirl: round it and in to a ring; a tornado ropes them down
{
  const { sd, bd } = make();
  put(0, F_WHIRL, X, Z, 80, 1.4);
  run(bd, 6, 1);
  ok(bd.n >= 3, 'whirl: clouds taken (' + bd.n + ')');
  let turn = 0, low = 0;
  for (let k = 0; k < bd.n; k++) { const b = body(sd, k), bx = b.x - X, bz = b.z - Z; turn += bx * bd.vz[k] - bz * bd.vx[k]; if (bd.y[k] < -20) low++; }
  ok(turn > 0, 'whirl: they go round one way');
  ok(low >= 1, 'tornado: the near ones are roped down (' + low + ')');
  put(0, F_WHIRL, X, Z, 80, 0.8);
  const { sd: s2, bd: b2 } = make(); run(b2, 6, 1);
  let low2 = 0; for (let k = 0; k < b2.n; k++) if (b2.y[k] < -20) low2++;
  ok(low2 === 0, 'a plain whirl ropes none down');
}

// ---- a Slam throws them out and down; a Lift up; the black hole takes them
{
  const { sd, bd } = make();
  put(0, F_BURST, X, Z, 60, 1);
  run(bd, 0.6, 1);
  let out = 0, down = 0; for (let k = 0; k < bd.n; k++) { const b = body(sd, k); if ((b.x - X) * bd.vx[k] + (b.z - Z) * bd.vz[k] > 0) out++; if (bd.y[k] < -5) down++; }
  ok(bd.n >= 1 && out === bd.n && down >= 1, 'slam: outward and down (' + out + ' of ' + bd.n + ')');
  const { sd: s2, bd: b2 } = make();
  put(0, F_LIFT, X, Z, 60, 1);
  run(b2, 3, 1);
  let up = 0; for (let k = 0; k < b2.n; k++) if (b2.y[k] > 60) up++;
  ok(up >= 1, 'lift: up (' + up + ')');
  const { sd: s3, bd: b3 } = make();
  put(0, F_HOLE, X, Z, 20, 1, 0, 0, 120);
  run(b3, 3, 1); const had = b3.n;
  run(b3, 40, 1, 1 / 15);
  let near = 0; for (let k = 0; k < b3.n; k++) { const b = body(s3, k); if (Math.hypot(b.x - X, b.z - Z) < 100 && b.s > 0.5) near++; }
  ok(had >= 6 && near <= 2, 'black hole: what comes in is swallowed (' + had + ' taken, ' + near + ' whole ones at its heart)');
  // Reset: all of it gone
  s3.reset();
  ok(b3.n === 0 && s3.nFree === 0 && s3.freed.every(v => v === 0), 'reset: no bodies, no cell kept empty');
}

// ---- the cost of a step with the list full
{
  const { sd, bd } = make();
  put(0, F_GATHER, X, Z, 50, 1, 0, 0, 1); put(1, F_STREAM, X + 3000, Z, 200, 1, 0, 1); put(2, F_WHIRL, X - 3000, Z, 100, 1);
  run(bd, 2, 3);
  const t0 = performance.now(); for (let i = 0; i < 200; i++) bd.step(1 / 30, F, 3); const ms = (performance.now() - t0) / 200;
  ok(ms < 1, 'a step with three forces and ' + bd.n + ' bodies: ' + ms.toFixed(3) + ' ms');
  const { sd: s2, bd: b2 } = make();
  const t1 = performance.now(); for (let i = 0; i < 2000; i++) b2.step(1 / 30, F, 0); const idle = (performance.now() - t1) / 2000;
  ok(idle < 0.01, 'an idle step: ' + idle.toFixed(5) + ' ms');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
