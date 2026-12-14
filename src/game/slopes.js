// SLOPES THAT HOLD AND SLIP (physics round G3). Loose ground stands no steeper than its angle of rest: dry sand some
// 34 degrees (rise over run 0.67; the sand's slides hold 0.66, 0.51 once running), snow 38..50 by how it binds (0.84
// at rest, 0.34 running), gravel and broken ground 38..40 (0.8), damp sand far steeper (the grip, GROUND's hold).
// The sand and snow have long slumped (GRANULAR's slides). The earth the powers move did not: two craters one in the
// other, a black hole's bowl, a crush's hollow kept walls of any steepness. Now it slumps to TAN_EARTH, pair by pair
// of cells, what one gives the other takes (worked out by both from the same old values). Only loose ground moves:
// what a power raised (a mark below nought) slides off, and a hole it dug (a mark above nought) takes in its walls, no
// further than to fill it back to the land as it was. The excess is counted over the steeper of the angle of rest and
// the land's own relief there, so that a built face steeper than 0.8 is no excess to slide: where the marks are nought
// nothing moves. A twentieth of the excess a step (at most a fifth a run, whatever the schedule).
// This is the CPU twin of the ground state's slide (wgsl/sim.js GROUND, round G3), cell for cell.
export const SLOPES = { tan: 0.8, share: 0.25, rate: 0.05 };

// One step on an n x n grid of `cell` m: ground0 the land as built, down how far a power has moved it down (below
// nought: raised), the stage's period (steps a run). Returns the new marks.
export function slumpStep(ground0, down, n, cell, period = 4) {
  const out = Float32Array.from(down), rate = Math.min(SLOPES.rate * period, 0.2), lim = cell * SLOPES.tan;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, hC = ground0[k] - down[k];
    let slid = 0;
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const ii = Math.min(Math.max(i + di, 0), n - 1), jj = Math.min(Math.max(j + dj, 0), n - 1), m = jj * n + ii;
      const dh = hC - (ground0[m] - down[m]), excess = Math.max(Math.abs(dh) - Math.max(lim, Math.abs(ground0[k] - ground0[m])), 0);
      const loose = dh > 0 ? Math.max(-down[k], 0) + Math.max(down[m], 0) : Math.max(-down[m], 0) + Math.max(down[k], 0);
      slid += Math.min(excess * rate, loose * SLOPES.share) * Math.sign(dh);
    }
    out[k] = down[k] + slid;
  }
  return out;
}
