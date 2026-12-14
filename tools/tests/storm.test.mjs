// The storms on their way to the sky, without a GPU: what the engine keeps of them for whatever draws the clouds
// (skyFx.storms, world metres) and the one tower the present cloud shaders draw (skyFx.storm), fed by the powers'
// own list. Run: node tools/tests/storm.test.mjs
import { Engine, STORMS, STORM_FLOATS, STORM_GUST } from '../../src/gpu/engine.js';
import { Powers, STORM, STORM_FLOATS as P_FLOATS, STORM_SLOTS, GUST, LIGHTNING, WIND } from '../../src/game/powers.js';
import { SIM_FLOATS, SIM_STORMS, SIM_FALLS, SIM_FAR, SIM_SPLASH, SIM_CFD, SIM_WHIRLGO, SIM_CRATER } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;

check('the engine and the powers agree on the storms: how many slots (the storms and the Water\'s rain), how many numbers each, the mark of a storm\'s gusts', STORMS === STORM_SLOTS && STORM.most === STORM_SLOTS - 1 && STORM_FLOATS === P_FLOATS && STORM_GUST === GUST, { STORMS, STORM_FLOATS, STORM_GUST });
check('the simulation\'s uniforms end with the four rain slots and their falls (then the far grass, the splashes, the turn of the baked wind, how the whirls go and the crater)', SIM_STORMS + 16 === SIM_FALLS && SIM_FALLS + 4 === SIM_FAR && SIM_FAR + 16 === SIM_SPLASH && SIM_SPLASH + 8 === SIM_CFD && SIM_CFD + 4 === SIM_WHIRLGO && SIM_WHIRLGO + 16 === SIM_CRATER && SIM_CRATER + 8 === SIM_FLOATS && SIM_FLOATS % 4 === 0, { SIM_STORMS, SIM_FALLS, SIM_FLOATS });

// the powers, fed thumbs; the engine's sky part, fed the powers' storms (the window's corner at 9000, 7000 in the world)
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 1500, z: 1500 }, aim = { x: 1500, y: 3, z: 1440 };
const input = { sel: LIGHTNING, area: 0.4, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const fx = { storm: new Float32Array(4), storms: new Float32Array(STORMS * STORM_FLOATS) };
const E = { skyFx: fx, worldPos: [9000, 7000, 0], cloudDrift: [0, 0] };
const world = { brushes, dt: 1 / 30, wind: [5, 1], windBase: [5, 1], whirls: null, cam: { x: 1500, z: 1500 }, sky: { rainCall: 0, rainX: 0, rainZ: 0, rainRadius: 90, storms: P.storms } };
const sky = () => Engine.prototype._skyPowers.call(E, world);
const step = () => { P.update(1 / 30, input, player, aim, 0, 3072); sky(); };
const idle = n => { for (let i = 0; i < n; i++) step(); };
const press = (area, sel = LIGHTNING) => { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; step(); c.pressed = false; };
const keep = ms => { const c = input.cast, t0 = c.heldMs; for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; step(); } };
const letGo = () => { const c = input.cast; c.down = false; c.released = true; step(); c.released = false; };
const tower = () => Array.from(fx.storm).map(v => +v.toFixed(3));
const A = r => 0.95 * Math.log(r / 4) / Math.log(1500 / 4);      // the place on the slider for a radius

// one storm, held
press(A(50)); keep(8000);
{ const t = tower(), s = Array.from(fx.storms.slice(0, 12));
  check('a storm held: the sky is told of it in world metres (x, z, radius, strength, grown, age, life left, life left s, held, whole map, rain, kind)', near(s[0], 1500 + 9000, 0.01) && near(s[1], 1440 + 7000, 0.01) && near(s[2], 50, 0.5) && s[3] === 1 && s[4] === 1 && s[5] > 7 && s[6] === 1 && s[7] === 120 && s[8] === 1 && s[9] === 0 && near(s[10], 0.35 + 0.65 * 46 / 296, 0.01) && s[11] === 0 && fx.storms.slice(12).every(v => v === 0), s);
  check('... the clouds\' tower stands over it, wider than its ring (1000 m + 1.6 x), and has grown an eighth a second toward its height (a 50 m storm: 0.54 of a wide one\'s)', near(t[0], 10500, 0.01) && near(t[1], 8440, 0.01) && near(t[2], 1080, 1) && near(t[3], 0.5 + 0.5 * 0.0694, 0.02), t); }
letGo(); idle(30 * 80);
{ const t0 = tower(); idle(30 * 20); const t = tower(), s = fx.storms[3];
  check('... let go, the tower follows its storm as that weakens', s > 0.3 && s < 0.5 && t[3] < t0[3] && near(t[3], s * (0.5 + 0.5 * 0.0694), 0.03), { t0, t, s }); }
idle(30 * 30);
check('... and is gone a little after the storm is', fx.storms.every(v => v === 0) && tower()[3] < 0.06, { t: tower() });
idle(30 * 5); P.reset(); fx.storm.fill(0); sky();

// two storms: the tower shows the one that counts most for the eye, and changes over by sinking and rising
player.x = 1500; aim.x = 1500; aim.z = 1440; press(A(50)); keep(6000); letGo();
world.cam.x = player.x = 2300; aim.x = 2300; press(A(50)); keep(6000); letGo(); idle(60);
{ const t = tower();
  check('two storms let go: the tower stands over the one the eye is at', near(t[0], 2300 + 9000, 30) && t[3] > 0.3 && fx.storms[3] > 0 && fx.storms[12 + 3] > 0, { t, storms: Array.from(fx.storms) });
  world.cam.x = player.x = 1500; aim.x = 1500;
  let low = 9, moved = -1; for (let i = 0; i < 30 * 12; i++) { step(); low = Math.min(low, fx.storm[3]); if (moved < 0 && near(fx.storm[0], 1500 + 9000, 30)) moved = i / 30; }
  const t2 = tower();
  check('... the eye goes to the other: the tower sinks (in a second or two), then rises there', low < 0.011 && moved > 0.5 && moved < 2.5 && near(t2[0], 1500 + 9000, 30) && t2[3] > 0.3, { low, moved, t2 }); }
P.reset(); fx.storm.fill(0); sky();

// the whole map's storm
world.cam.x = player.x = 1500; aim.x = 1500; press(1.0); keep(9000);
{ const t = tower(), s = Array.from(fx.storms.slice(0, 12));
  check('the whole map\'s storm: the tower is a bounded one round the eye (2600 m, 0.6 grown: the clouds\' base is not lowered over the whole sky)', s[9] === 1 && s[10] === 1 && s[2] === 1e5 && near(t[0], world.cam.x + 9000, 0.01) && near(t[1], world.cam.z + 7000, 0.01) && t[2] === 2600 && near(t[3], 0.6, 0.03), { s, t });
  letGo(); aim.x = 1560; press(A(50)); keep(3000);
  check('... a small storm held in it does not take the tower from it', tower()[2] === 2600 && fx.storms[12 + 3] > 0, { t: tower(), storms: Array.from(fx.storms) });
  letGo(); }
P.reset(); fx.storm.fill(0); sky(); aim.x = 1500;

// the sky's one rain call, when another power makes it: the tower as it was before the storms
world.sky.rainCall = 1; world.sky.rainX = 700; world.sky.rainZ = 800; idle(30 * 9);
{ const t = tower();
  check('the sky\'s one rain call still builds the tower as before (over the call, 2600 m, to full)', near(t[0], 9700, 0.01) && near(t[1], 7800, 0.01) && t[2] === 2600 && near(t[3], 1, 0.01), t); }
world.sky.rainCall = 0; idle(30 * 41);
check('... and it dies away over forty seconds', tower()[3] === 0, tower());

// a storm's gusts are a driven wind marked GUST (the cloud body does not let them carry the clouds: Sim.writeUniforms
// marks their stream, wgsl/cloudbody.js skips it); a wind sent by the player is not
press(A(50)); keep(3000);
{ const g = brushes[3] === 1 && brushes[7] === GUST;
  check('a storm\'s own gusts are a driven wind marked as gusts', g, { g });
  letGo(); idle(5);
  press(0.3, WIND); input.cast.hasDir = true; input.cast.dx = 1; input.cast.dy = 0; keep(2000);
  check('... a wind sent over the land is not marked so (the first driven wind is the held one)', brushes[3] === 1 && brushes[7] === 0, Array.from(brushes.slice(0, 12)));
  input.cast.hasDir = false; letGo(); }

// the benchmark ends the storms: the sky's tower and list go at once (the marks stay to fade)
press(A(50)); keep(3000); letGo(); idle(30);
{ const before = tower()[3]; const E2 = { skyFx: fx }; Engine.prototype.endStorms.call(E2);
  check('the benchmark\'s end of the storms clears the tower and the list at once', before > 0.1 && fx.storm.every(v => v === 0) && fx.storms.every(v => v === 0), { before }); }
P.reset();

// the green deep in a big storm the Water's rain has fed (the owner on build 950: "that green hue when its a big storm
// thats been infused with the storm and rain"): a storm 400 m wide under the Water's rain greens over half a minute,
// keeps it a while once the rain stops and loses it over two minutes; a storm the rain does not reach, none
{ const fxG = { storm: new Float32Array(4), storms: new Float32Array(STORMS * STORM_FLOATS), green: new Float32Array(4) };
  const EG = { skyFx: fxG, worldPos: [9000, 7000, 0], cloudDrift: [0, 0] }, list = new Float32Array(STORMS * STORM_FLOATS);
  const wG = { brushes, dt: 1 / 30, wind: [5, 1], windBase: [5, 1], whirls: null, cam: { x: 1500, z: 1500 }, sky: { rainCall: 0, storms: list } };
  const set = (k, x, z, r, s, rain) => { const o = k * STORM_FLOATS; list.fill(0, o, o + STORM_FLOATS); list[o] = x; list[o + 1] = z; list[o + 2] = r; list[o + 3] = s; list[o + 6] = 1; list[o + 11] = rain ? 1 : 0; };
  const run = secs => { for (let t = 0; t < secs; t += 1 / 30) Engine.prototype._skyPowers.call(EG, wG); };
  set(0, 1500, 1500, 400, 1, false); set(3, 3800, 1500, 300, 0.8, true); run(30);
  const apart = fxG.green[3];
  set(3, 1600, 1450, 300, 0.8, true); run(30);
  const fed = fxG.green[3], where = [fxG.green[0], fxG.green[1], fxG.green[2]];
  set(3, 0, 0, 0, 0, true); run(20); const after20 = fxG.green[3]; run(120); const after140 = fxG.green[3];
  check('a big storm the Water\'s rain falls on greens over half a minute, over the storm, and loses it slowly once the rain stops; one the rain does not reach stays as it was',
    apart === 0 && fed > 0.55 && fed < 0.75 && near(where[0], 10500, 1) && near(where[1], 8500, 1) && near(where[2], 400, 1) && after20 > 0.8 * fed && after140 < 0.35 * fed && after140 > 0,
    { apart, fed, where, after20, after140 }); }
// (and under rewound time, the clock's pace at -1.5: the green fades and grows as it does forward, never past 1 nor
// under 0; it sank toward 0 while fed and grew without end once the rain stopped, past 1 within half a minute)
{ const fxG = { storm: new Float32Array(4), storms: new Float32Array(STORMS * STORM_FLOATS), green: new Float32Array(4) };
  const EG = { skyFx: fxG, worldPos: [9000, 7000, 0], cloudDrift: [0, 0] }, list = new Float32Array(STORMS * STORM_FLOATS);
  const wG = { brushes, dt: 1 / 30, pace: 1, wind: [5, 1], windBase: [5, 1], whirls: null, cam: { x: 1500, z: 1500 }, sky: { rainCall: 0, storms: list } };
  const set = (k, x, z, r, s, rain) => { const o = k * STORM_FLOATS; list.fill(0, o, o + STORM_FLOATS); list[o] = x; list[o + 1] = z; list[o + 2] = r; list[o + 3] = s; list[o + 6] = 1; list[o + 11] = rain ? 1 : 0; };
  let lo = 1, hi = 0; const run = secs => { for (let t = 0; t < secs; t += 1 / 30) { Engine.prototype._skyPowers.call(EG, wG); lo = Math.min(lo, fxG.green[3]); hi = Math.max(hi, fxG.green[3]); } };
  set(0, 1500, 1500, 400, 1, false); set(3, 1600, 1450, 300, 0.8, true); run(30); const fed = fxG.green[3];
  wG.pace = -1.5; run(20); const fedBack = fxG.green[3];
  set(3, 0, 0, 0, 0, true); run(120); const goneBack = fxG.green[3];
  check('under rewound time the storm\'s green still grows while the rain feeds it and fades once it stops, within 0 and 1',
    fed > 0.5 && fedBack >= fed && goneBack < 0.5 * fedBack && lo >= 0 && hi <= 1, { fed, fedBack, goneBack, lo, hi }); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
