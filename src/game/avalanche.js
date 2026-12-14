// AVALANCHES (physics round G6). A loaded snow slope releases a slab when the load on its weak layer, and what a trigger
// adds, outgrows the layer's strength, and the slab runs down as a dense flow.
// RELEASE (Foehn 1987's stability index): S = tau_p / (tau + dtau), with tau = rho g h sin(theta) cos(theta) the load of
// a slab h m deep on a slope theta (rho = SNOW_RHO), tau_p the weak layer's shear strength (0.5..3 kPa for buried
// faceted or new snow, Schweizer & Jamieson 2003: 1.5 kPa here) and dtau what a trigger adds at the layer. Only between
// 30 and 50 degrees (flatter, it does not run; steeper, it does not load: it sluffs as it falls) and over 0.3 m of snow.
// A slab with S < 1 releases.
// FLOW (Voellmy-Salm, depth-averaged): a flow h m deep at u m/s on a slope theta gains g (sin(theta) - mu cos(theta))
// and loses g u^2 / (xi h), so on a long slope it runs at u = sqrt(xi h (sin(theta) - mu cos(theta))): with mu 0.2 and
// xi 1500 m/s2 (dense flow, Salm 1993; SLF's 0.15..0.3 and 1000..2000), 1 m deep on 35 degrees, 24.8 m/s. It carries its
// speed out onto the flat, slowing by g (mu cos(theta) - sin(theta)) + g u^2 / (xi h), and lays its snow down where it
// stops: the run-out (an alpha angle from the release's top of some 20..25 degrees: Lied & Bakkehoi 1980).
// The flowing mass is the cell's snow; the speed rides with it, mass-weighted where flows meet.
import { SNOW_RHO } from './drift.js';
// (foot: what a person on it adds at the weak layer, Pa; blast: a ring of force's or a bolt's at its full; umax: the
// most M.y holds, 2 + u / umax, m/s)
export const AVAL = { tauP: 1500, minDepth: 0.3, minSlope: 30, maxSlope: 50, mu: 0.2, xi: 1500, g: 9.81, rho: SNOW_RHO, stopU: 0.5, foot: 300, blast: 2000, umax: 60 };

// The stability index of a slab h m deep on a slope of tan t (rise over run), with dtau Pa added by a trigger.
export function stability(h, t, dtau = 0) {
  const th = Math.atan(Math.abs(t)), deg = th * 180 / Math.PI;
  if (!(h > AVAL.minDepth) || deg < AVAL.minSlope || deg > AVAL.maxSlope) return Infinity;
  return AVAL.tauP / (AVAL.rho * AVAL.g * h * Math.sin(th) * Math.cos(th) + Math.max(dtau, 0));
}
// The terminal speed of a flow h m deep on a slope theta (radians); 0 where it cannot run.
export function terminalSpeed(h, th) { const a = Math.sin(th) - AVAL.mu * Math.cos(th); return a > 0 && h > 0 ? Math.sqrt(AVAL.xi * h * a) : 0; }
// The speed after dt s from u, for a flow h deep on a slope theta (going down: theta > 0); never below nought.
export function speedStep(u, h, th, dt) {
  if (!(h > 1e-4)) return 0;
  const acc = AVAL.g * (Math.sin(th) - AVAL.mu * Math.cos(th)), drag = AVAL.g / (AVAL.xi * h);
  // (exact over the step where it accelerates toward its terminal speed: u' = acc - drag u^2)
  if (acc > 0) { const ut = Math.sqrt(acc / drag), k = Math.sqrt(acc * drag) * dt; const r = Math.tanh(k); return ut * (u + ut * r) / (ut + u * r); }
  // (slowing on the flat or uphill: friction and drag both against it; implicit in the drag, so it cannot overshoot)
  const v = u + acc * dt; return v > 0 ? v / (1 + drag * v * dt) : 0;
}

// A strip of cells down a slope (the CPU twin of the stage's flow, 1-D): ground g (m), snow h (m), speed u (m/s, of the
// snow moving out of each cell), running flags run (0/1). Moves running snow down to the lower neighbour at its speed
// (no more than a quarter of a cell's snow a step), the speed going with the mass. Returns nothing; changes the arrays.
export function flowStep(g, h, u, run, dt, cell) {
  const n = g.length, out = new Float64Array(n), inM = new Float64Array(n), inP = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) {
    if (!run[i] || !(h[i] > 1e-4)) continue;
    const drop = (g[i] + h[i]) - (g[i + 1] + h[i + 1]), th = Math.atan2(drop, cell);
    u[i] = speedStep(u[i], h[i], th, dt);
    // (it stops where it cannot gather speed and has slowed to a crawl)
    if (u[i] < AVAL.stopU && Math.sin(th) <= AVAL.mu * Math.cos(th)) { u[i] = 0; continue; }
    const m = Math.min(h[i] * u[i] * Math.cos(th) * dt / cell, 0.25 * h[i]);       // (as the stage: u cos(theta) across the side, a quarter of the snow at most: four sides never send out more than it holds)
    out[i] += m; inM[i + 1] += m; inP[i + 1] += m * u[i];
  }
  for (let i = 0; i < n; i++) {
    const keep = h[i] - out[i];
    // (the speed of what is in the cell after: its own moving snow's and what came in, weighted by mass; snow at rest
    // that it runs over is taken into the flow: entrained)
    const mass = keep + inM[i];
    if (inM[i] > 0) { u[i] = mass > 1e-9 ? (u[i] * (run[i] ? keep : 0) + inP[i]) / mass : 0; run[i] = 1; }
    h[i] = mass;
    if (run[i] && u[i] === 0) run[i] = 0;
  }
}
