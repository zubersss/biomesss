// The ball of water (game/waterball.js) under the other powers: Ice freezes it and, let go, it falls as a block that
// lands as ice; Fire thaws it and boils it away into clouds; a driven Wind carries it.   node tools/tests/waterball.test.mjs
const root = process.env.CLOUD_ROOT || new URL('../../', import.meta.url).pathname;
const { WaterBalls, WATER_BALL } = await import(root + 'src/game/waterball.js');

let fails = 0;
const ok = (c, m, d) => { if (!c) { fails++; console.log('FAIL: ' + m, d === undefined ? '' : JSON.stringify(d)); } else if (process.env.V) console.log('PASS ' + m); };
// (a stand-in for the powers: eight brushes of 12 numbers, the sky brush, and no bends of space)
const powers = () => {
  const P = { b: new Float32Array(8 * 12), skyB: new Float32Array(12) };
  P.bendMove = (x, z, dx, dz, o) => { o[0] = dx; o[1] = dz; return o; };
  P.put = (slot, x, z, r, kind, dx, dz, s, mode) => { const k = slot * 12; P.b.set([x, z, r, kind, dx, dz, s, mode, x, z, 0, 0], k); };
  return P;
};
const ground = () => 0;
const run = (wb, P, secs, aim = null, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) wb.update(dt, aim, ground, 4000, P); };

// ---- nothing acts: it hangs as it was
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3);
  run(wb, P, 2);
  ok(b.ice === 0 && Math.abs(b.n - 3) < 1e-6 && wb.list.length === 1 && wb.expands.length === 0, 'nothing acts: the ball is as it was', b); }

// ---- Ice on it: frozen within about a second at full charge; let go, it falls and lands as ice
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3);
  P.put(0, 1010, 1000, 20, 5, 0, 0, 1, 1);
  run(wb, P, 0.5);
  ok(b.ice > 0.3 && b.ice < 0.7, 'Ice: half frozen at half a second', b.ice);
  run(wb, P, 0.6);
  ok(b.ice >= 0.99, '... frozen through by about a second', b.ice);
  P.b.fill(0);
  wb.release();
  ok(!wb.hand && wb.list.length === 1 && b.sent && wb.expands.length === 0, 'let go frozen: not clouds again but a falling block', { list: wb.list.length, ex: wb.expands.length });
  let t = 0, burst = null; while (wb.list.length && t < 20) { wb.update(1 / 30, null, ground, 4000, P); if (wb.bursts.length) burst = wb.bursts[0]; t += 1 / 30; }
  ok(burst && burst.ice >= 0.99 && Math.abs(burst.x - 1000) < 1 && t < 9, 'it falls straight down and bursts as ice', { burst, t }); }

// ---- Ice far from it does nothing
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3);
  P.put(0, 1200, 1000, 20, 5, 0, 0, 1, 1); run(wb, P, 2);
  ok(b.ice === 0, 'Ice 200 m off: nothing', b.ice); }

// ---- Fire: thaws a frozen one first, then boils it away, the steam clouds again
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3); b.ice = 1;
  P.put(0, 1000, 1000, 15, 2, 0, 0, 3500, 1);
  run(wb, P, 0.5);
  ok(b.ice > 0 && b.ice < 0.5 && Math.abs(b.n - 3) < 1e-6, 'Fire on ice: it thaws first, nothing boiled yet', b);
  run(wb, P, 2);
  ok(b.ice === 0 && b.n < 2.4 && wb.expands.length >= 1, 'then it boils away, puffs of cloud rising from it', { n: b.n, ex: wb.expands.length });
  const puffed = wb.expands.reduce((a, u) => a + u.n, 0);
  ok(Math.abs(puffed + b.n + b.boiled - 3) < 1e-6, 'what boiled off is all clouds again', { puffed, n: b.n });
  run(wb, P, 20);
  ok(wb.list.length === 0 && Math.abs(wb.expands.reduce((a, u) => a + u.n, 0) - 3) < 1e-6, 'held long, it is all boiled away', { list: wb.list.length }); }

// ---- Fire out (mode 3) does not boil it
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3);
  P.put(0, 1000, 1000, 15, 2, 0, 0, 1, 3); run(wb, P, 2);
  ok(Math.abs(b.n - 3) < 1e-6, 'Fire out: the ball is left alone', b.n); }

// ---- Wind: carries a flying one along, and a hanging one a little
{ const wb = new WaterBalls(), P = powers(); const b = wb.form(1000, 300, 1000, 3);
  wb.send(0, -1, 0); const vx0 = b.vx;
  P.put(0, 1000, 1000, 400, 1, 1, 0, 30, 0); run(wb, P, 1);
  ok(b.vx - vx0 > 10, 'a driven wind across its flight pushes it sideways', { vx: b.vx });
  const wb2 = new WaterBalls(), b2 = wb2.form(1000, 300, 1000, 3), P2 = powers();
  P2.put(0, 1000, 1000, 400, 1, 1, 0, 30, 0); run(wb2, P2, 1);
  ok(b2.x > 1003 && b2.x < 1020, 'a hanging one drifts with it', b2.x); }

// ---- the keep
ok(WATER_BALL.keep >= 2 && WATER_BALL.keep <= 5, 'another power chosen, the ball waits some seconds', WATER_BALL.keep);

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
