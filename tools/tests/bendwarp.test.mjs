// The Space power's bend's shape (src/game/bendwarp.js): where the land along a lane is drawn, and how long a metre
// of it is drawn (what the moves through it go by).
import { bendParams, bendAtPoint, bendMost, bendUnwarp, bendWarpXZ, BENDW } from '../../src/game/bendwarp.js';

let failed = 0;
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(info))); if (!ok) failed++; };
const near = (a, b, e) => Math.abs(a - b) <= e;
const P = new Float32Array(8), R = new Float32Array(3);
const lane = (L, k, w = 30, on = 1) => bendParams({ ax: 0, az: 0, bx: L, bz: 0, k, w, on }, P);
const at = (t, s = 0) => { bendAtPoint(P, t, s, R); return { o: R[0], dl: R[1], G: R[2] }; };

lane(100, 10);
check('folded ten times: the aim (100 m) is drawn 10 m off (a little more: the knee there is rounded)', near(100 + at(100).o, 10, 3), at(100));
check('... a metre along the middle of the lane is drawn as a tenth', near(at(50).dl, 0.1, 1e-4), at(50));
check('... behind where it was cast, nothing', at(-10).o === 0 && at(-10).dl === 1, at(-10));
const F = Math.max(100, BENDW.run * 90), end = 100 + F * (1 + BENDW.kneeF);
check('... beyond the aim the land gives it back, and past that run nothing', at(end + 1).o === 0 && at(150).dl > 1 && at(150).o < 0, { end, at150: at(150) });
check('... across the lane: whole in the middle, nothing at the half width', near(at(50, 5).o, at(50).o, 1e-4) && at(50, 30).o === 0 && Math.abs(at(50, 25).o) < Math.abs(at(50).o), { mid: at(50, 25) });
check('... the most anything is moved: 90 m', near(bendMost(P), 90, 1e-3), bendMost(P));

function walk(L, k) {
  lane(L, k); let prev = -50 + at(-50).o, ok = true, worst = 0;
  for (let t = -50; t < L * 30; t += 0.25) {
    const a = at(t), b = at(t + 0.25), drawn = t + 0.25 + b.o;
    if (drawn <= prev) ok = false;
    prev = drawn;
    // (the drawn length of a metre is the slope of where things are drawn)
    worst = Math.max(worst, Math.abs((b.o - a.o) / 0.25 + 1 - (a.dl + b.dl) / 2));
  }
  return { ok, worst };
}
for (const [L, k] of [[100, 10], [300, 10], [20, 10], [100, 0.1], [300, 0.25], [8, 0.1], [100, 1.5]]) {
  const r = walk(L, k);
  check(`a lane of ${L} m, k ${k}: the land keeps its order along it, and a metre is drawn as long as where things are drawn says`, r.ok && r.worst < 0.02, r);
}
lane(100, 0.1);
check('stretched ten times: the aim (100 m) is drawn 1 km off (a little less: the knee)', near(100 + at(100).o, 1000, 20), at(100));
lane(100, 10, 30, 0.5);
check('half on: half of it', near(at(50).o, -22.5, 0.01), at(50));
check('too short, or not on: none', bendParams({ ax: 0, az: 0, bx: 0.5, bz: 0, k: 10, w: 4, on: 1 }, P) === null && bendParams({ ax: 0, az: 0, bx: 50, bz: 0, k: 10, w: 4, on: 0 }, P) === null, null);

{ // drawn and back: the same place (the player 40 m into a fold, so the picture is bent round them)
  bendParams({ ax: 10, az: 20, bx: 10 + 120 * 0.6, bz: 20 - 120 * 0.8, k: 10, w: 40, on: 1 }, P);
  const o = [0, 0], back = [0, 0], px = 10 + 40 * 0.6, pz = 20 - 40 * 0.8;
  let worst = 0;
  for (const [x, z] of [[px, pz], [30, -30], [60, -80], [10, 20], [80, -200], [45, -60], [200, 50], [-30, 40]]) {
    bendWarpXZ(P, px, pz, x, z, o); bendUnwarp(P, px, pz, o[0], o[1], back);
    worst = Math.max(worst, Math.hypot(back[0] - x, back[1] - z));
  }
  bendWarpXZ(P, px, pz, px, pz, o);
  check('a place drawn, then found again from where it is drawn: the same place; the player is drawn where they are', worst < 1e-3 && near(o[0], px, 1e-9) && near(o[1], pz, 1e-9), { worst, o });
  lane(100, 0.1); bendWarpXZ(P, 0, 0, 100, 0, o); bendUnwarp(P, 0, 0, o[0], o[1], back);
  check('... and in a stretch', near(back[0], 100, 1e-3) && near(back[1], 0, 1e-6), { o, back });
}

console.log(failed ? 'SOME FAILED' : 'ALL PASS');
if (failed) process.exitCode = 1;
