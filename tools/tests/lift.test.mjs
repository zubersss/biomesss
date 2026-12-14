// Round "lift": the air's own rise and fall, deep snow under the feet, the heat snow takes to melt (game/lift.js), at
// different frame rates. node --test tools/tests/lift.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Player, JUMP, G, AIR_K, WALK } from '../../src/game/player.js';
import { airUp, ridgeUp, slopeUp, rainEdge, EDGE_WAYS, thawStep, meltHeat, LATENT_ICE, convective, thermalUp, plumeUp, rainDown, downSpeed, rainOutflow, snowSink, snowStand, snowPace, snowJump, meltStep, flameFlux, LATENT, MELT, AIR } from '../../src/game/lift.js';

const still = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false };
const flat = (h, o = {}) => ({ solid: h, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, heightAt: () => h, top: 1400, ...o });
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('the laws: ridge lift is V.grad h at the ground and fades over the hill, thermals and downdrafts as stated', () => {
  // a uniform slope reads the same across every baseline: all of it at the ground, fading over the coarsest
  near(ridgeUp([3.6, 3.6, 3.6], 0), 3.6, 1e-12, 'ridge at the ground');
  near(ridgeUp([3.6, 3.6, 3.6], 192), 0.9, 1e-12, 'a quarter one coarse baseline up');
  assert.ok(ridgeUp([-2, -2, -2], 30) < 0, 'sinking in the lee');
  // a 9 m wall (steep at 6 m, nothing at 48 m): its lift stays near it (the review: 5.5 m/s at 30 m with one 100 m fade)
  const wall = [slopeUp(12, 0, 1.5, 0), 0, 0];
  assert.ok(ridgeUp(wall, 30) < 0.4, 'a small steep step lifts the air only near it: ' + ridgeUp(wall, 30));
  // a mountain's flank, the same slope at every baseline: at 300 m it keeps (192/492)^2 of its lift
  assert.ok(ridgeUp([4, 4, 4], 300) > 0.5, 'a big slope lifts far up: ' + ridgeUp([4, 4, 4], 300));
  // never more than the wind however steep: V . grad h / sqrt(1 + |grad h|^2)
  near(slopeUp(12, 0, 0.3, 0), 12 * 0.3 / Math.sqrt(1.09), 1e-12, 'a gentle slope');
  assert.ok(slopeUp(12, 0, Math.tan(70 * Math.PI / 180), 0) < 12, 'a 70 degree face: less than the wind');
  assert.equal(slopeUp(NaN, 0, 1, 0), 0);
  // w* over ground 10 K warmer than air at 12 C: (9.81 / 285.15 x 10 x 10 / 1206 x 1000)^(1/3) = 1.42 m/s
  near(convective(10, 12), Math.cbrt(9.81 / 285.15 * 10 * 10 / 1206 * 1000), 1e-12, 'w*');
  near(convective(10, 12), 1.42, 0.01, 'w* in m/s');
  assert.equal(convective(0, 12), 0); assert.equal(convective(-5, 12), 0);
  assert.equal(convective(500, 12), convective(AIR.warmMost, 12), 'burning ground is the plume, not the thermal');
  assert.equal(thermalUp(1.4, 0), 0); assert.equal(thermalUp(1.4, 1200), 0);
  near(thermalUp(1, 100), 1.34 * Math.cbrt(0.1) * 0.92, 1e-12, 'Lenschow at z = zi / 10');
  near(plumeUp(10, AIR.plume), 10 / Math.E, 1e-12, 'plume');
  near(rainDown(0, 300), 0, 0, 'no rain, no downdraft');
  // the game's rain read as real rain (1/36): a power's storm, 1 mm/s in the game, is a 100 mm an hour cloudburst
  near(rainDown(1e-3, 300), -Math.sqrt(2 * 9.81 * 1000 * 3 / 285), 1e-9, 'a cloudburst downdraft');
  near(rainDown(1e-3, 150), rainDown(1e-3, 300) / 2, 1e-9, 'slowing over the lowest 300 m');
  const ordinary = downSpeed(10 / 3.6e6 / AIR.rainScale);       // (10 mm an hour of real rain)
  assert.ok(ordinary > 2 && ordinary < 6, 'ordinary rain: ' + ordinary);
  assert.ok(downSpeed(2 / 3.6e6 / AIR.rainScale) >= 2 - 1e-9 && downSpeed(1e-3) > 10, 'light rain 2 m/s, a storm over 10');
  // the gust front: out from under the rain, as fast as the air came down where the rain's edge is sharp
  // the gust front, from the rain as the probe reads it (the body and 150 m away in eight ways, rainEdge): at the edge of
  // a shaft, whichever way the edge runs, as fast as the air came down; none under its middle
  const o = [0, 0], shaft = (x, z) => (Math.hypot(x, z) < 400 ? 1e-3 : 0);
  const probe = (x, z) => { rainEdge(shaft(x, z), EDGE_WAYS.map(([dx, dz]) => shaft(x + dx * AIR.edge, z + dz * AIR.edge)), o);
    let most = shaft(x, z); for (const [dx, dz] of EDGE_WAYS) most = Math.max(most, shaft(x + dx * AIR.edge, z + dz * AIR.edge)); return most; };
  for (const [x, z] of [[350, 0], [0, 350], [250, 250], [-350, 0]]) {
    const most = probe(x, z), out = [0, 0]; rainOutflow(most, o[0], o[1], 0, out);
    near(Math.hypot(out[0], out[1]), downSpeed(1e-3), 1e-9, `gust front at the edge (${x}, ${z})`);
    assert.ok(out[0] * x + out[1] * z > 0, 'running out from under the shaft');
  }
  probe(0, 0); rainOutflow(1e-3, o[0], o[1], 0, o); near(Math.hypot(o[0], o[1]), 0, 0, 'none under the middle of the shaft');
  // out past the edge it runs on, as far as the probe reads (150 m); beyond, nothing
  { const most = probe(450, 0), out = [0, 0]; rainOutflow(most, o[0], o[1], 0, out); near(out[0], downSpeed(1e-3), 1e-9, 'past the edge'); }
  { const most = probe(600, 0), out = [0, 0]; rainOutflow(most, o[0], o[1], 0, out); near(Math.hypot(out[0], out[1]), 0, 0, 'far out'); }
  probe(350, 0); rainOutflow(1e-3, o[0], o[1], 300, o); near(o[0], 0, 0, 'none 300 m up');
  rainOutflow(NaN, NaN, 1, 0, o); assert.ok(Number.isFinite(o[0]) && Number.isFinite(o[1]), 'never NaN');
  near(rainDown(1, 0), 0, 0, 'it cannot flow into the ground');
  for (const v of [NaN, Infinity, -Infinity, undefined]) assert.ok(Number.isFinite(airUp(v, v, v, v, v, v)), 'never NaN: ' + v);
});

test('a fall into rising air is slowed, against the air, the same at 20, 30 and 60 fps', () => {
  const fall = (fps, up) => { const p = new Player(); p.place(0, 9000, 0); p.onGround = false; const a = flat(0, { airUp: up });
    for (let i = 0; i < fps * 60; i++) p.update(1 / fps, still, 0, a); return p.vy; };
  for (const fps of [20, 30, 60]) {
    near(fall(fps, 0), -55, 0.3, 'still air, ' + fps + ' fps');      // (the step's own lag: g dt / 2 under at 20 fps)
    // (terminal: the drag against the air, k |v - w| (v - w), balances gravity: v = w - 55)
    near(fall(fps, 10), 10 - 55, 0.3, '10 m/s rising air, ' + fps + ' fps');
  }
  const v = [20, 30, 60].map(f => fall(f, 6)); assert.ok(Math.max(...v) - Math.min(...v) < 0.3, v.join(' '));
  assert.ok(AIR_K > 0);
});

test('a flyer hovering in rising air is carried up by the same share of the air as the wind, at 20, 30, 60 fps', () => {
  const hover = (fps, wind, up, secs = 10) => { const p = new Player(); p.place(0, 100, 0); p.takeOff(); p.vy = 0;
    const a = flat(0, { windX: wind, airUp: up });
    for (let i = 0; i < fps * secs; i++) p.update(1 / fps, still, 0, a, 0); return p; };
  // still air: holds its height
  near(hover(30, 0, 0).vy, 0, 1e-6, 'still air');
  // 12 m/s up a slope with 3.6 m/s of lift there: the share is 0.015 |(12, 3.6)| = 0.188, so it rises at 0.68 m/s
  const share = Math.min(0.6, 0.015 * Math.hypot(12, 3.6));
  const climbs = [20, 30, 60].map(f => hover(f, 12, 3.6).vy);
  for (const c of climbs) near(c, 3.6 * share, 0.01, 'climb in ridge lift');
  // a hover over warm ground in a calm: lifted, if gently (the convection's speed, by its own share of it)
  const w = thermalUp(convective(12, 20), 100); assert.ok(w > 0.5, 'thermal at 100 m ' + w);
  assert.ok(hover(30, 0, w).vy > 0, 'a calm thermal lifts a hovering flyer');
  // heavy rain under a storm cloud presses a flyer down
  assert.ok(hover(30, 0, rainDown(1e-3, 400)).vy < -1, 'a downdraft');
});

test('deep snow: the feet go down into it, walking is slower and jumps lower, as the laws say, at 20, 30, 60 fps', () => {
  near(snowSink(0.3), 0.09, 1e-12, '0.3 of 0.3 m (350 to 500 kg/m3)'); near(snowSink(1.5), 0.35, 1e-12, 'no deeper than 0.35 m');
  near(snowSink(1, 0.2), 0.1, 1e-12, 'trodden snow: only the rest is work'); near(snowSink(1, 0.5), 0, 0, 'a trodden path: none');
  // a path trodden 0.3 S deep: the feet stand as deep as in fresh snow, and break no new snow
  near(snowStand(0.6, 0.18), snowStand(0.6, 0), 1e-12, 'a path stands as deep as fresh snow'); near(snowSink(0.6, 0.18), 0, 1e-12, 'with no work');
  near(snowSink(0.6, 0), 0.18, 1e-12, 'fresh snow: all of it is work'); near(snowStand(0.6, 0.3), 0.3, 1e-12, 'a deeper print: down to its floor');
  near(snowStand(0.2, 0.5), 0.2, 1e-12, 'never deeper than the snow');
  assert.equal(snowSink(0), 0); assert.equal(snowSink(NaN), 0);
  for (const fps of [20, 30, 60]) {
    const dt = 1 / fps;
    // standing: the body stands on the snow minus the sink
    const p = new Player(); p.place(0, 10.5, 0); const a = flat(10.5, { snow: 0.5 });
    for (let i = 0; i < fps; i++) p.update(dt, still, 0, a);
    near(p.y, 10.5 - 0.15, 1e-9, 'feet in 0.5 m of snow, ' + fps + ' fps'); assert.ok(p.onGround);
    // walking (the stick fully forward short of a run: WALK): the pace falls as 1 / (1 + sink / 0.25)
    const walk = { ...still, moveY: 0.55 };
    const q = new Player(); q.place(0, 10.5, 0);
    for (let i = 0; i < fps * 3; i++) q.update(dt, walk, 0, a);
    near(q.speed, WALK * snowPace(0.15), 0.01, 'pace in deep snow, ' + fps + ' fps');
    near(snowPace(0.15), 1 / 1.6, 1e-12, 'the law');
    // a jump out of it: take-off speed sqrt(0.4 / (0.4 + sink)) of a jump from firm ground
    const r = new Player(); r.place(0, 10.2, 0); r.update(dt, still, 0, a);
    r.update(dt, { ...still, jumpPressed: true }, 0, a);
    let top = r.y; for (let i = 0; i < fps * 2; i++) { r.update(dt, still, 0, a); top = Math.max(top, r.y); }
    const v = JUMP * snowJump(0.15), ideal = v * v / (2 * G);
    near(top - (10.5 - 0.15), ideal, ideal * 0.015, 'jump out of deep snow, ' + fps + ' fps');
  }
  // bare ground: as before
  const p = new Player(); p.place(0, 0, 0); p.update(1 / 30, still, 0, flat(0, { snow: 0 })); assert.equal(p.y, 0);
});

// The ground's skin under a snowfield in the sun, stepped as GROUND and GRANULAR step it (wgsl/sim.js): the skin comes
// to the sun's warmth (Tsun) at 0.25 a second, the melt of the step is taken from the snow (GRANULAR) and its heat from
// the skin (GROUND). `old`: the rule until this round (the skin pulled to 0 C at 2.5 a second, the melt from the rate
// law alone). Returns the snow left and the skin's mean temperature.
function snowfield(Tsun, snow0, secs, dt, old = false) {
  let T = 0, snow = snow0, Tsum = 0, n = 0;
  for (let t = 0; t < secs; t += dt) {
    const T0 = T;
    T += (Tsun - T) * (1 - Math.exp(-dt * 0.25));
    const m = old ? Math.min(snow, (0.00004 * Math.max(T0, 0) + 0.0000004 * Math.max(T0, 0) ** 2) * dt) : meltStep(snow, T0, dt);
    if (old) { if (snow >= 0.02 && T > 0) T -= T * Math.min(dt * 2.5, 1); }
    else T -= m * LATENT;
    snow -= m; Tsum += T; n++;
  }
  return { snow, T: Tsum / n };
}
test('melting snow takes its heat: slower, paid for, the ground held near 0 C, the same at every step', () => {
  near(LATENT, 350 * 334000 / 160, 1e-6, 'K per m of snow (730,625)');
  // a snowfield in sun 10.9 K over freezing (the lab's 12 C air, snow's albedo): an hour
  const runs = [1 / 60, 1 / 30, 2 / 30, 4 / 30, 4 / 20].map(dt => snowfield(10.9, 1, 3600, dt));
  const melted = runs.map(r => 1 - r.snow);
  assert.ok(Math.max(...melted) - Math.min(...melted) < 0.06 * Math.min(...melted), 'same melt at every step: ' + melted.map(m => (m * 100).toFixed(2)).join(' ') + ' cm');
  for (const r of runs) assert.ok(r.T > 0 && r.T < 1.2, 'the ground held near 0 C: ' + r.T);
  // the heat paid: 0.25 x 160 x (Tsun - T) W/m2 into the skin, all of it to melting while the skin stays put
  const paid = 0.25 * MELT.skin * (10.9 - runs[1].T) * 3600 / (MELT.rhoSnow * MELT.fusion);
  near(melted[1], paid, paid * 0.05, 'melt = heat in / (rho L)');
  const old = snowfield(10.9, 1, 3600, 1 / 30, true);
  assert.ok(1 - old.snow > 5 * melted[1], `the old melt was far more than the heat could pay for: ${((1 - old.snow) * 100).toFixed(1)} cm against ${(melted[1] * 100).toFixed(1)} cm an hour`);
  // never below 0 C from the melt itself, whatever the step
  for (const dt of [1 / 60, 4 / 20, 1]) { let T = 50; const m = meltStep(1, T, dt); T -= m * LATENT; assert.ok(T >= -1e-9, 'no overshoot at dt ' + dt + ': ' + T); }
  // when the snow is gone the ground warms
  const thin = snowfield(10.9, 0.002, 3600, 1 / 30); assert.equal(thin.snow, 0);
});

test('snow under a flame melts at the flame\'s radiation and convection, and never faster than its heat', () => {
  // q = 0.9 sigma (T^4 - 273^4) + 25 (T - 273): about 70 kW/m2 at 1000 K, 0.86 MW at 2000 K, 4.2 MW at 3000 K
  near(flameFlux(1000 - 273.15), 0.9 * 5.670e-8 * (1000 ** 4 - 273.15 ** 4) + 25 * (1000 - 273.15), 1e-6, 'q(1000 K)');
  const rhoL = MELT.rhoSnow * MELT.fusion;
  for (const TK of [800, 1200, 2000, 3000]) {
    const t = TK - 273.15, per10 = dt => { let m = 0; for (let s = 0; s < 10 - 1e-9; s += dt) m += meltStep(10, t, dt); return m; };
    const m = per10(1 / 30), flame = flameFlux(t) * 10 / rhoL, held = MELT.skin * t / MELT.hold * 10 / rhoL;
    // the skin pinned at T gives the snow the more of the flame's flux and its own heat handed over in 0.4 s
    near(m, Math.max(flame, held), 0.02 * Math.max(flame, held), `${TK} K, cm per 10 s`);
    // (at white heat a step of 4/30 s can pass on no more than all the heat the skin holds: within a quarter)
    assert.ok(per10(4 / 30) > 0.75 * m, TK + ' K at the slowest schedule');
  }
  assert.ok(per10Cm(3000) > 30, 'white heat melts deep snow fast');
  function per10Cm(TK) { let m = 0; for (let s = 0; s < 10 - 1e-9; s += 1 / 30) m += meltStep(10, TK - 273.15, 1 / 30); return m * 100; }
});

test('ice thaws paid for too, with what the snow on it leaves; and the ground never ends below 0 C', () => {
  near(LATENT_ICE, 917 * 334000 / 160, 1e-6, 'K per m of ice');
  // ice in sun 10.9 K over freezing for an hour, the skin stepped as GROUND steps it: the old rate thawed some 4 m an hour
  let T = 0, ice = 1; const dt = 1 / 30;
  for (let t = 0; t < 3600; t += dt) { const T0 = T; T += (10.9 - T) * (1 - Math.exp(-dt * 0.25)); const m = thawStep(ice, 0, T0, dt); T -= m * LATENT_ICE; ice -= m; }
  assert.ok(1 - ice < 0.01 && 1 - ice > 0.002, 'ice thawed in an hour of sun: ' + ((1 - ice) * 100).toFixed(2) + ' cm');
  // snow and ice on one cell share the heat: never more than it has
  for (const t0 of [1, 50, 500, 2000]) for (const dt2 of [1 / 30, 4 / 30]) {
    const used = meltStep(1, t0, dt2) * LATENT + thawStep(1, 1, t0, dt2) * LATENT_ICE;
    assert.ok(used <= meltHeat(t0, dt2) * (1 + 1e-9) && used <= t0 + 1e-9, `heat used ${used} at ${t0} C`);
  }
  // GROUND's order (the review's case: schedule 2, a snowy cell at 212 C and 500 C, cooled after by the sun): taken first
  // from the step's own temperature, the melt cannot drive it below 0 C
  for (const t0 of [212, 500]) { const dt2 = 4 / 30; let T2 = t0 - meltStep(1, t0, dt2) * LATENT; assert.ok(T2 >= -1e-9, t0 + ' C -> ' + T2);
    T2 += (-2 - T2) * (1 - Math.exp(-dt2 * 0.25)); assert.ok(T2 > -2, 'then cooled toward the sun only'); }
});
test('the feet in deep snow are not in water', () => {
  const p = new Player(); p.place(0, 10.5, 0); const a = flat(10.5, { snow: 0.6 });
  for (let i = 0; i < 30; i++) p.update(1 / 30, still, 0, a);
  assert.ok(p.y < 10.5 - 0.15, 'sunk'); assert.equal(p.inWater, 0, 'and dry');
});
