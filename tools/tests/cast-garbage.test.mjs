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
const { TravellerMotion, TRAVELLER_FLOATS } = await import('../../src/game/traveller.js');
const { figTip } = await import('../../src/gpu/figure.js');

const CAP = { idle: 250, casting: 600, sword: 300 };   // (bytes a frame, now: 112-176, 376-467, 186-218: the same code differs run to run by the JIT)
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const young = () => v8.getHeapSpaceStatistics().find(x => x.space_name === 'new_space').space_used_size;
const out = {};
for (const mode of ['idle', 'casting', 'sword']) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), palm = new Float32Array(11), bladeOf = palm.subarray(6, 9), clock = [0];
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castLetGoAbility: '', castAbility: '', castThrown: 0, castAim: new Float64Array([3, 0, -12]), castDir: new Float64Array(3),
    heroAir: { wx: 6, wz: -2, w: .5, pullX: 0, pullY: 0, pullZ: 0, gravity: 1 }, heroFire: null };   // (a wind: the cloth's drag runs, H9)
  const cam = { yaw: 0, pitch: 0 }, cast = mode === 'casting', sword = mode === 'sword';
  // (one plain loop, as sword-show's: closures in the harness would box numbers themselves)
  const frames = (from, n) => {
    for (let i = from; i < from + n; i++) {
      const c = i % 120, kind = ((i / 120) | 0) % 10;
      w.castKind = cast && c < 60 ? kind : -1; w.castCharge = c / 60; w.castLetGo = cast && c === 60 ? kind : -1; w.castThrown = cast && c === 60 ? 3000 : 0;
      w.castAim[0] = 3 + (i % 7); pl.yaw = (i % 360) * .01;
      fu[8] = sword ? 1 : 0; fu[9] = (i % 30) / 30; fu[10] = 1; fu[11] = 1;
      const att = sword && figTip(fu, clock, palm, null);
      m.blade = att ? bladeOf : null;
      m.step(1 / 30, pl, fu, w, cam, u, att ? palm : null);
    }
  };
  frames(0, 60000);
  let b = Infinity;
  for (let k = 0; k < 3; k++) { gc(); const h0 = young(); frames(60000 + k * 12000, 12000); b = Math.min(b, (young() - h0) / 12000); }
  out[mode] = b;
}
console.log('bytes per frame (TravellerMotion, Cast, Hands): ' + Object.entries(out).map(([k, v]) => k + ' ' + v.toFixed(0) + ' (cap ' + CAP[k] + ')').join(', '));
for (const k in out) if (out[k] > CAP[k]) { console.log('FAIL: ' + k + ' makes ' + out[k].toFixed(0) + ' bytes a frame'); process.exit(1); }
console.log('cast-garbage: all passed (the target is <= 4 a frame)');
