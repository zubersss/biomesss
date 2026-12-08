// The clouds as bodies (gpu/cloudbodies.js): taken off the grid by a force, pushed, coasting, standing, thinning out;
// the Gather's thunderhead; nothing at all when no force acts.   node tools/tests/cloud-bodies.test.mjs
const root = process.env.CLOUD_ROOT || new URL('../../', import.meta.url).pathname;
const { CloudSeeds, SEED_COUNT, SEED_FLOATS, SEED_PERIOD, SEED_CELL, FREE_MAX } = await import(root + 'src/gpu/cloudseeds.js');
const { CloudBodies, FORCE_FLOATS, FORCE_MAX, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_LIFT, F_CHARGE, F_WET, F_COLD, F_TIME, F_CUT, F_HEAT, F_BODY, REACH, HEAD, FLYER, GATHER_OUT, reachOf } = await import(root + 'src/gpu/cloudbodies.js');

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL: " + m); } else if (process.env.V) console.log("PASS " + m); };
const make = () => { const sd = new CloudSeeds({ cover: 0.44, type: 0.58 }); sd.all(); return { sd, bd: new CloudBodies(sd) }; };
const F = new Float32Array(FORCE_MAX * FORCE_FLOATS);
const put = (i, kind, x, z, r, k, dx = 0, dz = 0, m = 0) => { const o = i * FORCE_FLOATS; F[o] = kind; F[o + 1] = x; F[o + 2] = z; F[o + 3] = r; F[o + 4] = k; F[o + 5] = dx; F[o + 6] = dz; F[o + 7] = m; };
const standing = sd => { let n = 0; for (let q = 0; q < SEED_COUNT; q++) if (sd.data[q * SEED_FLOATS + 4] >= 0.3) n++; return n; };
const body = (sd, k) => { const o = (SEED_COUNT + k) * SEED_FLOATS; return { x: sd.data[o], z: sd.data[o + 1], r: sd.data[o + 2], h: sd.data[o + 3], s: sd.data[o + 4], base: sd.data[o + 5] }; };
const run = (bd, secs, n, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) bd.step(dt, F, n); };
const X = 8000, Z = 9000;
// (the cloud standing nearest a spot: a force now takes hold of the clouds over its own circle only (REACH), so a
// narrow one is aimed at a cloud, as the player aims it)
const onCloud = (sd, x, z) => { let bx = x, bz = z, best = 1e9; for (let q = 0; q < SEED_COUNT; q++) { const o = q * SEED_FLOATS; if (sd.data[o + 4] < 0.3) continue; const d = Math.hypot(sd.data[o] - x, sd.data[o + 1] - z); if (d < best) { best = d; bx = sd.data[o]; bz = sd.data[o + 1]; } } return [bx, bz]; };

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
  const { sd, bd } = make(), n0 = standing(sd), [cx, cz] = onCloud(sd, X, Z);
  put(0, F_STREAM, cx - 40, cz, 60, 0.55, 1, 0);
  bd.step(1 / 30, F, 1);
  ok(bd.n >= 2, 'stream: clouds taken off the grid (' + bd.n + ')');
  ok(standing(sd) + bd.n === n0, 'stream: each body is a cloud the grid no longer holds (' + standing(sd) + ' + ' + bd.n + ' = ' + n0 + ')');
  ok(sd.touched.length === bd.n, 'stream: the emptied cells are sent');
  ok(bd.quick > 0 && bd.moved, 'stream: the volume follows fast');
  // (the one nearest the stream's middle: followed by the cell it left, since a body's slot changes as others go)
  let k0 = 0, best = 1e9; for (let k = 0; k < bd.n; k++) { const b = body(sd, k), d = Math.hypot(b.x - cx, b.z - cz); if (d < best) { best = d; k0 = k; } }
  const home = bd.home[k0], slot = () => sd.freed[home] - 1, nTaken = bd.n;
  const a = body(sd, k0);
  run(bd, 1, 1);
  ok(Math.hypot(bd.vx[slot()], bd.vz[slot()]) > 45, 'stream: up to speed within a second (' + Math.hypot(bd.vx[slot()], bd.vz[slot()]).toFixed(0) + ' m/s)');
  run(bd, 2, 1);
  const b = body(sd, slot());
  ok(b.x - a.x > 120 && Math.abs(b.z - a.z) < 40, 'stream: 120 m and more down the wind in three seconds (' + (b.x - a.x).toFixed(0) + ' m)');
  { let torn = 0, puffs = 0; for (let k = 0; k < bd.n; k++) { if (bd.isP[k]) puffs++; else if (bd.home[k] < 0) torn++; } ok(torn === 0, 'a moderate stream tears none (' + torn + ')'); ok(puffs >= 2 && puffs <= 14, 'clouds driven fast shed puffs, not too many (' + puffs + ')'); }
  ok(b.s >= 0.99 && b.r > 0.85 * a.r, 'stream: as solid as it was, and nearly as wide (' + a.r.toFixed(0) + ' to ' + b.r.toFixed(0) + ')');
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

// ---- the Gather: the clouds inside its ring, and a few a little past it (no others), come in and down, and merge into
// one thunderhead (until build 950 its ring and no further: the owner on 950, "unless its something powerful like
// gravity then some clouds a little bit further away can also be pulled in not the whole map just a little bit")
{
  const { sd, bd } = make();
  put(0, F_GATHER, X, Z, 400, 1, 0, 0, 1);
  const R = reachOf(F, 0);
  ok(R > 400 + 60 && R <= 400 + GATHER_OUT.most, 'gather: it reaches a little past its ring, no further (' + R + ' m for a ring of 400)');
  put(0, F_GATHER, X, Z, 20, 0.3, 0, 0, 0);
  ok(reachOf(F, 0) <= 150, 'gather: a small ring reaches little (' + reachOf(F, 0) + ')');
  put(0, F_GATHER, X, Z, 400, 1, 0, 0, 1);
  run(bd, 2, 1);
  ok(bd.n >= 4, 'gather: the clouds in its ring on their way (' + bd.n + ')');
  let far = 0, past = 0; for (let k = 0; k < bd.n; k++) if (bd.home[k] >= 0) { const q = bd.home[k], o = q * SEED_FLOATS, i = q % 96, j = (q / 96) | 0; const dx = (i + 0.5) * SEED_CELL - X, dz = (j + 0.5) * SEED_CELL - Z, dd = Math.hypot(dx, dz); if (dd > R + 1.5 * SEED_CELL) far++; if (dd > 400 + 0.75 * SEED_CELL) past++; }
  ok(far === 0, 'gather: none taken from beyond its reach (' + far + ')');
  ok(past >= 1, 'gather: some taken from a little past its ring (' + past + ')');
  let down = 0; for (let k = 0; k < bd.n; k++) if (bd.y[k] < -10) down++;
  ok(down >= 2, 'gather: they come down (' + down + ')');
  run(bd, 2.5, 1);
  const H = bd.head, o = {};
  ok(H.on && H.n >= 2, 'gather: a thunderhead of several clouds (' + H.n.toFixed(1) + ')');
  let t = body(sd, H.k);
  ok(t.r > 70 && t.r <= HEAD.r[2] && t.h > 100 && t.h <= HEAD.h[2] && t.s > 1.4, 'thunderhead: compact, tall and heavy, and no wider than ' + HEAD.r[2] + ' m (r ' + t.r.toFixed(0) + ', h ' + t.h.toFixed(0) + ', s ' + t.s.toFixed(2) + ')');
  bd.headAt(o);
  ok(o.on && o.k > 0.05 && Math.hypot(o.x - X, o.z - Z) < 30, 'thunderhead: dark, over the point (' + o.k.toFixed(2) + ')');
  ok(bd.n <= FREE_MAX, 'never more bodies than there is room for');
  // held on with nothing new coming: squeezed into a ball, handed over as a ball of water
  let squeezed = null, sec = 0, n0 = H.n;
  for (; sec < 25 && H.on; sec += 1 / 30) {
    bd.step(1 / 30, F, 1); bd.headAt(o);
    if (o.on && o.sq > 0.95 && !squeezed) squeezed = { ...body(sd, H.k) };
  }
  ok(squeezed && squeezed.r < 0.55 * HEAD.r[2] && squeezed.r < t.r && squeezed.s > 1.9, 'held on: squeezed into a dark ball (r ' + (squeezed ? squeezed.r.toFixed(0) : '-') + ' of ' + t.r.toFixed(0) + ')');
  ok(!H.on && bd.formed.length === 1, 'squeezed all the way it is handed over as water (' + sec.toFixed(1) + ' s)');
  const fo = bd.formed[0] || {};
  ok(Math.hypot(fo.x - X, fo.z - Z) < 40 && fo.n >= n0, 'the ball is at the point, all of it (' + (fo.n || 0).toFixed(1) + ' clouds)');
  // the ball held: what the Gather still brings in swells it, no new thunderhead
  bd.formed.length = 0; bd.ballHeld = true;
  put(0, F_GATHER, X, Z, 400, 1, 0, 0, 1);
  const m0 = bd.n;
  run(bd, 6, 1);
  ok(!H.on, 'while a ball is held no new thunderhead forms');
  // let go: it is clouds again, flung out round where it was
  bd.ballHeld = false; const nb = bd.n, made = bd.expand(X, Z, 4);
  ok(made >= 3 && bd.n === nb + made, 'let go: the ball is clouds again (' + made + ')');
  run(bd, 2, 0);
  let out = 0; for (let k = nb; k < bd.n; k++) { const b = body(sd, k); if (Math.hypot(b.x - X, b.z - Z) > 50 && b.s > 0.9) out++; }
  ok(out >= 3, 'they are flung out round it, solid clouds (' + out + ')');
}
// ---- a wide ring keeps clouds coming for a long while: the head is squeezed into a ball all the same, within a few
// seconds of the held time (HEAD.wait), not only once nothing new comes (the owner held it and it never became one)
{
  const { sd, bd } = make();
  put(0, F_GATHER, X, Z, 600, 1, 0, 0, 1);
  const H = bd.head; let sec = 0, came = 0, formedAt = -1, n0 = 0;
  for (; sec < HEAD.wait + HEAD.squeeze + 8; sec += 1 / 30) {
    n0 = bd.n; bd.step(1 / 30, F, 1);
    if (H.on && H.idle < 0.1 && H.age > 1) came++;
    if (bd.formed.length && formedAt < 0) { formedAt = sec; break; }
  }
  ok(came > 0, 'wide ring: clouds still coming in while it is held (' + came + ' steps with a new one)');
  ok(formedAt > 0 && formedAt < HEAD.wait + HEAD.squeeze + 5, 'wide ring: a ball of water all the same, after ' + formedAt.toFixed(1) + ' s');
}

// ---- a storm first (the owner on build 950: "the clouds I gather should first make a storm cloud since im gathering
// them before becoming a waterball holding it is what makes it"): dark within a few seconds of the hold whatever it
// holds, not squeezed for HEAD.brew s; only holding on past that makes the ball
{
  const { sd, bd } = make(), H = bd.head, o = {};
  put(0, F_GATHER, X, Z, 300, 1, 0, 0, 0);
  let t = 0, k3 = 0, n3 = 0, sq5 = 1, formedAt = -1, first = -1;
  for (; t < HEAD.wait + HEAD.squeeze + 4; t += 1 / 30) {
    bd.step(1 / 30, F, 1); bd.headAt(o);
    if (H.on && first < 0) first = t;
    if (first >= 0 && t - first < 3.05 && t - first > 2.95) { k3 = o.k; n3 = H.n; }
    if (first >= 0 && t - first < 4.9) sq5 = Math.min(sq5, 1 - (o.sq || 0));
    if (bd.formed.length && formedAt < 0) { formedAt = t - first; break; }
  }
  ok(first >= 0 && k3 >= 0.9, 'storm first: 3 s into the hold the thunderhead is a full storm cloud (k ' + k3.toFixed(2) + ', it holds ' + n3.toFixed(1) + ' clouds)');
  ok(sq5 === 1, 'storm first: not squeezed at all for its first ' + HEAD.brew + ' s');
  ok(formedAt >= HEAD.brew + HEAD.squeeze - 0.1 && formedAt <= HEAD.wait + HEAD.squeeze + 2, 'held on: a ball of water after ' + formedAt.toFixed(1) + ' s');
  // let go while it brews: it stays a storm cloud, and is no ball
  const b2 = make(), H2 = b2.bd.head;
  put(0, F_GATHER, X, Z, 300, 1, 0, 0, 0);
  for (let s = 0; s < 4.5; s += 1 / 30) b2.bd.step(1 / 30, F, 1);
  run(b2.bd, 8, 0); b2.bd.headAt(o);
  ok(H2.on && !H2.held && o.k > 0.9 && H2.sq === 0 && b2.bd.formed.length === 0, 'let go while it brews: a storm cloud that lives on (k ' + (o.k || 0).toFixed(2) + ')');
}

// ---- let go before it is squeezed all the way: it swells back, lives on, then goes
{
  const { sd, bd } = make(), H = bd.head;
  put(0, F_GATHER, X, Z, 400, 1, 0, 0, 1);
  for (let t = 0; t < 15 && !(H.on && H.sq > 0.2); t += 1 / 30) bd.step(1 / 30, F, 1);
  const sq = H.sq;
  run(bd, 1, 0);
  ok(sq > 0.1 && H.on && !H.held && H.left > 25, 'let go: it lives on (' + H.left.toFixed(0) + ' s, squeezed ' + sq.toFixed(2) + ')');
  run(bd, 5, 0);
  ok(H.sq === 0 && bd.formed.length === 0, 'let go: it swells back, no ball');
  run(bd, 20, 0, 1 / 10);
  ok(H.on && body(sd, H.k).s > 1.2, 'twenty seconds on: still dark');
  run(bd, 250, 0, 1 / 10);
  ok(!H.on && bd.n === 0, 'in the end it is gone, and every body with it (' + bd.n + ')');
}

// ---- a strong wind tears clouds in two, which fly apart
{
  const { sd, bd } = make(), [cx, cz] = onCloud(sd, X, Z);
  put(0, F_STREAM, cx - 40, cz, 150, 1.1, 1, 0);      // (a gale as wide as a cloud)
  bd.step(1 / 30, F, 1); const n0 = bd.n;
  run(bd, 3, 1);
  let small = 0; for (let k = 0; k < bd.n; k++) if (bd.home[k] < 0 && !bd.isP[k]) small++;
  ok(bd.n > n0 && small >= 2, 'a gale: torn clouds (' + n0 + ' taken, ' + bd.n + ' now, ' + small + ' torn halves)');
  let least = 1e9; for (let k = 0; k < bd.n; k++) if (!bd.isP[k]) least = Math.min(least, bd.r0[k]);
  ok(least > 50, 'never torn smaller than a few tens of metres (' + least.toFixed(0) + ')');
  run(bd, 120, 0, 1 / 10);
  ok(bd.n === 0, 'the torn halves thin out and go in the end (' + bd.n + ')');
}

// ---- lightning poured into clouds: storm clouds, dark and towering, which keep it a while
{
  const { sd, bd } = make();
  put(0, F_CHARGE, X, Z, 300, 1);
  bd.step(1 / 30, F, 1);
  let k0 = 0, best = 1e9; for (let k = 0; k < bd.n; k++) { const q = body(sd, k), dd = Math.hypot(q.x - X, q.z - Z); if (dd < best && bd.s0[k] > 0.95) { best = dd; k0 = k; } }
  const home = bd.home[k0], a = body(sd, k0);
  ok(bd.n >= 2, 'charge: clouds under the storm taken (' + bd.n + ')');
  run(bd, 6, 1);
  const k = sd.freed[home] - 1, b = body(sd, k);
  ok(bd.ch[k] > 0.9 && b.s > 1.6 && b.h > 1.8 * a.h, 'charged: heavy and towering (s ' + b.s.toFixed(2) + ', h ' + a.h.toFixed(0) + ' to ' + b.h.toFixed(0) + ')');
  run(bd, 60, 0, 1 / 10);
  ok(bd.n > 0 && bd.ch[sd.freed[home] - 1] > 0.9, 'the storm gone, they keep their charge a while');
  run(bd, 400, 0, 1 / 10);
  ok(bd.n === 0, 'in the end they are gone (' + bd.n + ')');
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

// ---- water swells them grey; ice freezes them flat and still; bent time; a Sword's cut
{
  const nearest = (sd, bd) => { let k0 = 0, best = 1e9; for (let k = 0; k < bd.n; k++) { const q = body(sd, k), dd = Math.hypot(q.x - X, q.z - Z); if (dd < best && bd.s0[k] > 0.95) { best = dd; k0 = k; } } return k0; };
  {
    const { sd, bd } = make();
    put(0, F_WET, X, Z, 120, 1); bd.step(1 / 30, F, 1);
    const k0 = nearest(sd, bd), home = bd.home[k0], a = body(sd, k0);
    run(bd, 4, 1);
    const b = body(sd, sd.freed[home] - 1);
    ok(b.s > 1.4 && b.r > 1.15 * a.r, 'water: the cloud swells, heavy (s ' + b.s.toFixed(2) + ', r ' + a.r.toFixed(0) + ' to ' + b.r.toFixed(0) + ')');
    // (the owner on build 950: "where the water touches the clouds should be much more denser"): heavy as a storm's in
    // two seconds, and drawn in toward where the water falls
    ok(b.s >= 1.9, 'water: soaked as heavy as a storm cloud (s ' + b.s.toFixed(2) + ')');
    ok(Math.hypot(b.x - X, b.z - Z) < Math.hypot(a.x - X, a.z - Z) - 5 || Math.hypot(a.x - X, a.z - Z) < 15, 'water: drawn in toward where it falls (' + Math.hypot(a.x - X, a.z - Z).toFixed(0) + ' to ' + Math.hypot(b.x - X, b.z - Z).toFixed(0) + ' m)');
  }
  {
    const { sd, bd } = make();
    put(0, F_STREAM, X, Z, 60, 0.55, 1, 0); put(1, F_COLD, X, Z, 120, 1); bd.step(1 / 30, F, 2);
    const k0 = nearest(sd, bd), home = bd.home[k0], a = body(sd, k0);
    run(bd, 4, 2);
    const k = sd.freed[home] - 1, b = body(sd, k);
    ok(bd.ice[k] > 0.9 && b.h < 0.5 * a.h && b.r > 1.2 * a.r && Math.hypot(bd.vx[k], bd.vz[k]) < 8, 'ice: frozen flat, wide and still in a wind (h ' + a.h.toFixed(0) + ' to ' + b.h.toFixed(0) + ', ' + Math.hypot(bd.vx[k], bd.vz[k]).toFixed(1) + ' m/s)');
  }
  {
    const { sd, bd } = make();
    put(0, F_STREAM, X, Z, 60, 0.55, 1, 0); bd.step(1 / 30, F, 1); run(bd, 2, 1);
    const k0 = nearest(sd, bd), home = bd.home[k0], a = body(sd, k0);
    put(1, F_TIME, X, Z, 200, 0.98, 0, 0, 3); run(bd, 2, 2);
    const b = body(sd, sd.freed[home] - 1);
    ok(Math.hypot(b.x - a.x, b.z - a.z) < 6, 'time stopped: the clouds stand still in the wind (' + Math.hypot(b.x - a.x, b.z - a.z).toFixed(1) + ' m in 2 s)');
    put(1, F_TIME, X, Z, 200, 1, 0, 0, 2); run(bd, 0.2, 2);
    ok(sd.freed[home] === 0 && sd.data[home * SEED_FLOATS + 4] > 0.3, 'time rewound: the cloud is back in its place');
  }
  {
    // a cloud blown far off and left standing, then rewound: the volume follows fast where it is put back, not only
    // where the body stood (HOT; until build 950 the whole box followed fast while any body moved)
    const { sd, bd } = make();
    put(0, F_STREAM, X, Z, 60, 1.2, 1, 0); bd.step(1 / 30, F, 1);
    const home = bd.home[0], ho = home * SEED_FLOATS;
    for (let t = 0; t < 12; t += 1 / 30) { const k = sd.freed[home] - 1; if (k < 0) break; const b = body(sd, k); put(0, F_STREAM, b.x - 40, b.z, 60, 1.2, 1, 0); bd.step(1 / 30, F, 1); }
    run(bd, 20, 0);
    const b = body(sd, sd.freed[home] - 1), far = Math.hypot(b.x - sd.data[ho], b.z - sd.data[ho + 1]);
    put(0, F_TIME, b.x, b.z, 200, 1, 0, 0, 2); run(bd, 0.2, 1);
    const live = [0, 1].filter(i => bd.hot[i * 4 + 3] > 0);
    ok(far > 800 && sd.freed[home] === 0 && live.some(i => Math.hypot(sd.data[ho] - bd.hot[i * 4], sd.data[ho + 1] - bd.hot[i * 4 + 1]) < bd.hot[i * 4 + 2]), 'blown ' + far.toFixed(0) + ' m off, left and rewound: back in its cell, and the volume follows fast there');
  }
  {
    const { sd, bd } = make();
    put(0, F_CUT, X - 400, Z, 800, 1, 1, 0, 6); bd.step(1 / 30, F, 1);
    const n0 = bd.n; run(bd, 3, 1);
    let halves = 0; for (let k = 0; k < bd.n; k++) if (bd.home[k] < 0) halves++;
    ok(n0 >= 1 && halves >= 1 && bd.n > n0, 'a Sword cut: the clouds on its line in halves (' + n0 + ' cut, ' + bd.n + ' now)');
    put(0, F_CUT, X - 400, Z, 800, 0, 1, 0, 6); const n1 = bd.n; run(bd, 3, 1);
    ok(bd.n === n1, 'an old cut cuts no more');
  }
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
// ---- only where the power is (the owner on build 946: the clouds should react "where they only need to be"), and hard
{
  // a narrow power where no cloud stands over it takes none (until build 946 one took the clouds 150 to 300 m round it)
  const { sd, bd } = make();
  let gx = X, gz = Z, far = 0;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const x = 6000 + i * 25, z = 7000 + j * 25, [cx, cz] = onCloud(sd, x, z), d = Math.hypot(cx - x, cz - z); if (d > far) { far = d; gx = x; gz = z; } }
  for (const kind of [F_STREAM, F_WHIRL, F_BURST, F_TIME, F_HEAT, F_WET]) {
    put(0, kind, gx, gz, 10, 1, 1, 0, 1); bd.step(1 / 30, F, 1);
  }
  ok(far > 180 && bd.n === 0, 'a power 10 m wide, ' + far.toFixed(0) + ' m from the nearest cloud, takes none (' + bd.n + ')');
  ok(reachOf(F, 0) <= 10 + REACH.margin + 1, 'its reach is its own circle and a margin (' + reachOf((put(0, F_TIME, 0, 0, 10, 1), F), 0) + ' m)');
}
{
  // heat under a cloud: it boils up, taller and wider, its base barely lifted
  // (until build 950 its base had to rise over 40 m (it rose 110 m, and narrowed to a spire): the owner on build 950
  // asked for "a natural cumulus tower, not a straight column"; a heap the heat feeds keeps its flat base and swells
  // up and out, see BOIL in cloudbodies.js)
  const { sd, bd } = make(), [cx, cz] = onCloud(sd, X, Z);
  put(0, F_HEAT, cx, cz, 60, 1); bd.step(1 / 30, F, 1);
  const k = 0, h0 = bd.h0[k], r0 = body(sd, k).r; run(bd, 4, 1);
  const b = body(sd, k);
  ok(bd.n >= 1 && bd.y[k] > 5 && bd.y[k] < 60 && b.h > 1.4 * h0 && b.r > 1.05 * r0, 'heat under a cloud: its base lifts a little (' + bd.y[k].toFixed(0) + ' m), it boils up taller (' + h0.toFixed(0) + ' to ' + b.h.toFixed(0) + ' m) and wider (' + r0.toFixed(0) + ' to ' + b.r.toFixed(0) + ' m)');
  // (and the heat gone under rewound time, the step's seconds under 0: it settles as it would, it does not swell on)
  const boiled = bd.boil[k]; for (let i = 0; i < 150; i++) bd.step(-1 / 30, F, 0);
  ok(bd.n === 0 || (bd.boil[k] < boiled && body(sd, k).r <= b.r), 'heat gone under rewound time: it settles (boil ' + boiled.toFixed(2) + ' to ' + (bd.n ? bd.boil[k].toFixed(2) : '-') + ')');
}
{
  // flying through a cloud: shoved aside; fast and through its middle, split in two
  // (gently since build 950, the owner: "they dont keep a consistent shape whenever im flying around them": at 12 m/s
  // it was shoved over 3 m in a second at over 5 m/s; now at a third of the flying speed, see FLYER)
  const { sd, bd } = make(), [cx, cz] = onCloud(sd, X, Z);
  put(0, F_BODY, cx - 20, cz + 15, 30, 0.3, 1, 0, 12); bd.step(1 / 30, F, 1); run(bd, 1, 1);
  const k = 0, side = body(sd, k).z - cz;
  ok(bd.n === 1 && side < -1.2 && Math.hypot(bd.vx[k], bd.vz[k]) > 2, 'flown through slowly, off its middle (the flyer on its +z side): it is shoved aside, away from the line of flight (' + side.toFixed(1) + ' m)');
  const b2 = make(), [ex, ez] = onCloud(b2.sd, X, Z);
  put(0, F_BODY, ex - 10, ez, 30, 1, 1, 0, 40); b2.bd.step(1 / 30, F, 1); run(b2.bd, 2.5, 1);
  let halves = 0; for (let j = 0; j < b2.bd.n; j++) if (b2.bd.home[j] < 0 && !b2.bd.isP[j]) halves++;
  ok(halves >= 1, 'flown straight through at 40 m/s: it splits in two (' + halves + ' torn off)');
  let puffs = 0; for (let j = 0; j < b2.bd.n; j++) puffs += b2.bd.isP[j];
  ok(puffs === 0 && halves <= 1, 'the flyer sheds no puffs, and splits a cloud once (' + puffs + ' puffs, ' + halves + ' halves)');
}
{
  // the owner on build 950: "they dont keep a consistent shape whenever im flying around them they change shape by
  // themselves". The flyer moves only a cloud it is IN: at its height, inside its width there; never one it flies
  // over or under; and never faster than FLYER.most counts.
  const seedNear = (sd, x, z) => { let best = 1e9, q0 = -1; for (let q = 0; q < SEED_COUNT; q++) { const o = q * SEED_FLOATS; if (sd.data[o + 4] < 0.3) continue; const d = Math.hypot(sd.data[o] - x, sd.data[o + 1] - z); if (d < best) { best = d; q0 = q; } } return q0 * SEED_FLOATS; };
  const pass = (y, sp, off = 0) => {
    const m = make(), o = seedNear(m.sd, X, Z), cx = m.sd.data[o], cz = m.sd.data[o + 1];
    m.bd.flyY = y(m.sd.data[o + 5], m.sd.data[o + 3]);
    let x = cx - 500, n = 0, fast = 0;
    for (let t = 0; t < 1000 / sp + 6; t += 1 / 30) {
      const on = x < cx + 500; if (on) { put(0, F_BODY, x, cz + off, 30, Math.min(sp / 40, 1), 1, 0, sp); x += sp / 30; }
      m.bd.step(1 / 30, F, on ? 1 : 0); n = Math.max(n, m.bd.n);
      for (let j = 0; j < m.bd.n; j++) fast = Math.max(fast, Math.hypot(m.bd.vx[j], m.bd.vz[j]));
    }
    let puffs = 0; for (let j = 0; j < m.bd.n; j++) puffs += m.bd.isP[j];
    return { n, fast, puffs, bd: m.bd, sd: m.sd, o };
  };
  const over = pass((b, h) => b + h + 60, 40), under = pass((b, h) => b - 40, 40), mid = pass((b, h) => b + 0.5 * h, 40);
  ok(over.n === 0, 'flown 60 m over its top at 40 m/s: the cloud is not touched (' + over.n + ' bodies)');
  ok(under.n === 0, 'flown 40 m under its base at 40 m/s: the cloud is not touched (' + under.n + ' bodies)');
  const most = FLYER.side * FLYER.most + FLYER.push + 1;
  ok(mid.n >= 1 && mid.fast <= most && mid.puffs === 0, 'flown through it at its height at 40 m/s: it is moved, no faster than ' + most + ' m/s (' + mid.fast.toFixed(1) + '), no puffs (' + mid.puffs + ')');
  const fast = pass((b, h) => b + 0.5 * h, 250);
  ok(fast.fast <= most && fast.puffs === 0, 'fast flight (250 m/s) through it: counted as ' + FLYER.most + ' m/s at most (' + fast.fast.toFixed(1) + ' m/s), no puffs');
  // (and once the flyer has gone, a cloud only the flyer moved drifts back to the cell it left and is the grid's own
  // cloud again: it does not stand and thin out, leaving its cell empty for minutes)
  const g2 = pass((b, h) => b + 0.5 * h, 12, 50), before = g2.bd.n;
  run(g2.bd, 90, 0, 1 / 10);
  ok(before >= 1 && g2.bd.n === 0 && !(g2.sd.burn[g2.o / SEED_FLOATS] > 0) && g2.sd.data[g2.o + 4] >= 0.3, 'nudged by the flyer and left: back on the grid within 90 s, its cell not emptied (' + before + ' to ' + g2.bd.n + ' bodies)');
}
{
  // the volume follows fast only round the bodies that move (HOT), not over the whole sky (the investigator "stable"
  // on build 950: one moving cloud set every cloud of the 6 km box relaxing to its seed's shape in 0.6 s)
  const { sd, bd } = make(), [cx, cz] = onCloud(sd, X, Z);
  put(0, F_STREAM, cx - 40, cz, 60, 0.55, 1, 0); run(bd, 1, 1);
  const c = bd.hot, live = [0, 1].filter(i => c[i * 4 + 3] > 0), inC = (x, z) => live.some(i => Math.hypot(x - c[i * 4], z - c[i * 4 + 1]) < c[i * 4 + 2]);
  ok(bd.quick > 0 && live.length >= 1 && inC(cx, cz), 'a stream on a cloud: the volume follows fast round it');
  ok(!inC(cx + 2500, cz) && !inC(cx, cz + 2500), 'and not 2.5 km off (' + live.map(i => c[i * 4 + 2].toFixed(0)).join(', ') + ' m round)');
  ok(bd.hotP[0] === 0 && bd.hotP[1] === 0, 'a cloud the wind moves: the floor stays round it (it is not pulled down)');
  run(bd, 30, 0, 1 / 10);
  ok(bd.quick === 0 && bd.hot[3] === 0 && bd.hot[7] === 0 && bd.hotP[0] === 0 && bd.hotP[1] === 0, 'at rest: nowhere');
  // (a cloud only the flyer has nudged: the volume follows it fast, but its floor stays (FLOOR): its base over a
  // crest did not drop for the few seconds he was in it)
  const m = make(), [fx, fz] = onCloud(m.sd, X, Z); m.bd.flyY = NaN;
  put(0, F_BODY, fx - 10, fz + 20, 30, 1, 1, 0, 30); run(m.bd, 0.5, 1);
  const fl = [0, 1].filter(i => m.bd.hot[i * 4 + 3] > 0);
  ok(m.bd.n >= 1 && fl.length >= 1 && m.bd.hotP[0] === 0 && m.bd.hotP[1] === 0, 'the flyer in a cloud: the volume follows fast round it (' + fl.length + ' circles) but the floor stays');
  // (the floor comes down only round a cloud a power pulls DOWN: "unless I pull the clouds down", the owner on build
  // 950: a Slam's, yes; heat boiling one up, no)
  const sl = make(), [sx2, sz2] = onCloud(sl.sd, X, Z);
  put(0, F_BURST, sx2 + 30, sz2, 60, 1); run(sl.bd, 0.5, 1);
  ok(sl.bd.n >= 1 && (sl.bd.hotP[0] > 0 || sl.bd.hotP[1] > 0), 'a Slam on a cloud: it is pulled down, the floor comes down round it');
  const ht = make(), [hx, hz] = onCloud(ht.sd, X, Z);
  put(0, F_HEAT, hx, hz, 60, 1); run(ht.bd, 2, 1);
  ok(ht.bd.n >= 1 && ht.bd.hot[3] + ht.bd.hot[7] > 0 && ht.bd.hotP[0] === 0 && ht.bd.hotP[1] === 0, 'heat boiling a cloud up: the volume follows fast round it, the floor stays');
  // (and under rewound time, the step's seconds under 0: the circles still cool, and are gone QUICK s after)
  const r = make(); r.bd._heat(500, 500, 300);
  for (let i = 0; i < 120; i++) r.bd.step(-1 / 30, F, 0);
  ok(r.bd.hot[3] === 0 && r.bd.hot[7] === 0 && r.bd.hotP[0] === 0 && r.bd.quick === 0, 'rewound time: the circles still cool (' + r.bd.hot[3].toFixed(1) + ' s left)');
}
{
  // fast forward over a cloud: it races on ahead of the sky's drift; stopped, it stands still over the land
  const { sd, bd } = make(), [cx, cz] = onCloud(sd, X, Z); bd.driftV = [2, 0];
  put(0, F_TIME, cx, cz, 60, 11, 0, 0, 1); bd.step(1 / 30, F, 1); const a = body(sd, 0); run(bd, 3, 1);
  const ran = body(sd, 0).x - a.x;
  ok(ran > 50, 'fast forward (12 times): it runs on ahead of the others with the wind (' + ran.toFixed(0) + ' m in 3 s, the sky drifting 6)');
  const s2 = make(), [qx, qz] = onCloud(s2.sd, X, Z); s2.bd.driftV = [2, 0];
  put(0, F_TIME, qx, qz, 60, 1, 0, 0, 3); s2.bd.step(1 / 30, F, 1); const b0 = body(s2.sd, 0); run(s2.bd, 3, 1);
  const lag = body(s2.sd, 0).x - b0.x;
  ok(lag < -5, 'stopped: it falls behind the drifting sky, standing over the land (' + lag.toFixed(1) + ' m against the frame)');
}
{
  // the Water's rain over the whole map soaks the weather's clouds (cloudseeds.js SOAK; the owner on build 950: "when I
  // fill the clouds with rain and fly high above it the whole sky is a square of cloud make it natural cloud shapes"):
  // taller, heavier heaps, a few more of them, not every seed stacked into one ceiling as a storm does; a rain over a
  // circle soaks only the clouds over it; the soaking fades after the rain
  const stats = sd => { let n = 0, h = 0, s = 0; for (let q = 0; q < SEED_COUNT; q++) { const o = q * SEED_FLOATS, w = sd.data[o + 4]; if (w > 0.05) { n++; h += sd.data[o + 3]; s += w; } } return { n, h: h / Math.max(n, 1), s: s / Math.max(n, 1) }; };
  const rainOver = (x, z, r, s) => { const L = new Float32Array(4 * 12), o = 36; L[o] = x; L[o + 1] = z; L[o + 2] = r; L[o + 3] = s; L[o + 9] = r >= 5e4 ? 1 : 0; L[o + 11] = 1; return L; };
  const { sd } = make(), a = stats(sd);
  sd.setStorms(rainOver(0, 0, 1e5, 0.8)); sd.all(); const b = stats(sd);
  ok(b.h > 1.6 * a.h && b.h < 480 && b.s > 1.3 * a.s && b.n > a.n && b.n < 1.25 * a.n, 'rain over the whole map: heaps taller (' + a.h.toFixed(0) + ' to ' + b.h.toFixed(0) + ' m, under 480) and heavier (' + a.s.toFixed(2) + ' to ' + b.s.toFixed(2) + '), a few more of them (' + a.n + ' to ' + b.n + ')');
  const c = make().sd, c0 = Array.from(c.data); c.setStorms(rainOver(5000, 5000, 600, 1)); c.all();
  let inside = 0, outside = 0;
  for (let q = 0; q < SEED_COUNT; q++) { const o = q * SEED_FLOATS; if (c.data[o + 3] === c0[o + 3]) continue; const d = Math.hypot(c.data[o] - 5000, c.data[o + 1] - 5000); if (d < 600 + 250 + SEED_CELL) inside++; else outside++; }
  ok(inside > 10 && outside === 0, 'rain over a circle 600 m wide soaks only the clouds over it (' + inside + ' changed in it, ' + outside + ' outside)');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
