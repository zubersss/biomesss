// Garbage per frame on the cast path (the lead, after the sword's swing keys boxed 67-95 bytes a frame): TravellerMotion
// .step with its Cast and Hands and the cloth in a 6 m/s wind (H9), standing idle, casting every power (held, let go, followed through), and with the
// sword drawn. The aim is the sword's <= 4 bytes a frame; the path is not there yet (the original traveller made
// 50-160; the hands and casts took it to 3-5 kB), so CAP holds each case at what it makes now, a cap that may only
// come down. Measured as the young generation's growth between collections, with it made large enough that no
// scavenge lands in a window (one did, and hid the garbage), after warming up.
// node tools/tests/cast-garbage.test.mjs   (it runs itself again with --expose-gc and a 64 MB young generation)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import v8 from 'node:v8';
if (!process.execArgv.includes('--max-semi-space-size=64')) {
  try { execFileSync(process.execPath, ['--expose-gc', '--min-semi-space-size=64', '--max-semi-space-size=64', new URL(import.meta.url).pathname], { stdio: 'inherit' }); }
  catch { process.exit(1); }
  process.exit(0);
}
const { gunzipSync } = await import('node:zlib');
const { TravellerMotion, TRAVELLER_FLOATS, warmCasts } = await import('../../src/game/traveller.js');
const { figTip } = await import('../../src/gpu/figure.js');

const { ABILITIES } = await import('../../src/game/powers.js');

// (review 6: capped on the WORST of five windows, not the best: a min hid a path that made 717 bytes one run in five.
// `power N` cycles that power's abilities and forms, sent and slid, a ball held, strikes, taps, walking while casting)
// (worst windows seen over eleven runs: idle 243, casting 499, sword 206; powers 574 598 595 468 518 515 427 454 446 464;
// the worst of five runs about 15 % over the best: the JIT)
const CAP = { idle: 280, casting: 560, sword: 300, 'power 0': 660, 'power 1': 690, 'power 2': 690, 'power 3': 520, 'power 4': 580, 'power 5': 640, 'power 6': 480, 'power 7': 510, 'power 8': 510, 'power 9': 530 };
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const young = () => v8.getHeapSpaceStatistics().find(x => x.space_name === 'new_space').space_used_size;
const FORMS = ['', 'Surge', 'Chain', 'Field: heavy', 'Field: crushing', 'Field: weightless', 'Rewind', 'Slow', 'Fast'];
const out = {}, spread = {};
const modes = ['idle', 'casting', 'sword']; for (let k = 0; k < 10; k++) modes.push('power ' + k);
for (const mode of modes) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  warmCasts(m, ABILITIES);   // (as the game does at load: gpu/traveller.js)
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), palm = new Float32Array(11), bladeOf = palm.subarray(6, 9), clock = [0];
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castLetGoAbility: '', castLetGoTap: false, castAbility: '', castForm: '', castSent: false, castBall: false, castStrike: false,
    castStrikeAt: new Float64Array([4, 0, -10]), castThrown: 0, castAim: new Float64Array([3, 0, -12]), castDir: new Float64Array(3),
    heroAir: { wx: 6, wz: -2, w: .5, pullX: 0, pullY: 0, pullZ: 0, gravity: 1 }, heroFire: null };   // (a wind: the cloth's drag runs, H9)
  const cam = { yaw: 0, pitch: 0 }, cast = mode === 'casting', sword = mode === 'sword', one = mode.startsWith('power') ? +mode.slice(6) : -1;
  const abs = one >= 0 ? ABILITIES[one].map(a => a.key || '') : [''], sends = one >= 0 ? ABILITIES[one].map(a => a.on === 'send') : [false];
  // (one plain loop, as sword-show's: closures in the harness would box numbers themselves)
  const frames = (from, n) => {
    for (let i = from; i < from + n; i++) {
      const c = i % 120, cyc = (i / 120) | 0;
      if (one >= 0) {
        const ab = cyc % abs.length, tap = cyc % 5 === 4, walk = (cyc >> 1) % 2 === 1;
        w.castKind = !tap && c < 60 ? one : -1; w.castAbility = abs[ab]; w.castForm = FORMS[cyc % FORMS.length]; w.castCharge = c / 60;
        w.castSent = !tap && sends[ab] && c >= 30 && c < 60; w.castBall = one === 2 && cyc % 3 === 1 && c < 60; w.castStrike = one === 5 && c % 20 === 10;
        w.castDir[0] = .6; w.castDir[1] = -.8; w.castDir[2] = cyc % 2 ? .7 : 0;   // (slid every other cast)
        w.castTap = tap && c === 0 ? one : -1; w.castLetGo = (tap ? c === 0 : c === 60) ? one : -1; w.castLetGoTap = tap; w.castLetGoAbility = abs[ab]; w.castThrown = c === 60 ? 3000 : 0;
        pl.speed = walk ? 2.5 : 0; pl.x += walk ? 2.5 / 30 : 0;
      } else {
        const kind = cyc % 10;
        w.castKind = cast && c < 60 ? kind : -1; w.castCharge = c / 60; w.castLetGo = cast && c === 60 ? kind : -1; w.castThrown = cast && c === 60 ? 3000 : 0;
      }
      w.castAim[0] = 3 + (i % 7); pl.yaw = (i % 360) * .01;
      fu[8] = sword ? 1 : 0; fu[9] = (i % 30) / 30; fu[10] = 1; fu[11] = 1;
      const att = sword && figTip(fu, clock, palm, null);
      m.blade = att ? bladeOf : null;
      m.step(1 / 30, pl, fu, w, cam, u, att ? palm : null);
    }
  };
  const warm = one >= 0 ? 12000 : 60000, win = one >= 0 ? 2400 : 12000;
  frames(0, warm);
  const got = [];
  for (let k = 0; k < 5; k++) { gc(); const h0 = young(); frames(warm + k * win, win); got.push((young() - h0) / win); }
  got.sort((a, b) => a - b);
  out[mode] = got[4]; spread[mode] = got.map(x => x.toFixed(0)).join('/');
}
console.log('bytes per frame, the worst of five windows (TravellerMotion, Cast, Hands): ' + Object.entries(out).map(([k, v]) => k + ' ' + v.toFixed(0) + ' (' + spread[k] + ')').join(', '));
for (const k in out) { const cap = CAP[k]; if (out[k] > cap) { console.log('FAIL: ' + k + ' makes ' + out[k].toFixed(0) + ' bytes a frame (cap ' + cap + ')'); process.exit(1); } }
console.log('cast-garbage: all passed (the target is <= 4 a frame)');
