// Trees under wind load (physics round W7; ?treeload=0 for the build before). Read by the plants' facts (their sway)
// and the ground stage (what the wind fells); tools/tests/treeload.test.mjs checks the numbers.
//
// The load on a crown is F = 1/2 rho Cd A U2, but a crown streamlines: its leaves fold and its branches bend back, so
// Cd A falls as the wind rises, as U^b with b the Vogel exponent, -0.5 to -1 for broadleaf crowns (Vogel 1989;
// Rudnicki et al. 2004 measured some -0.7 for conifers). So the load, and the lean of the stem, which goes as the load
// while it bends elastically, grows as U^(2 + b) = U^1.3 rather than U2. The lean is set to what the trees showed
// before at a fresh breeze (uRef 8 m/s: 1 - exp(-0.05 x 8) = 0.33 of how far it bends) and grows from there; it may
// stand at no more than leanMax while the tree holds.
//
// It fails (snaps or is uprooted) when the turning moment at its foot passes what the stem or the roots hold, as the
// ForestGALES and HWIND models have it: U_crit = sqrt(2 M_crit / (rho Cd A z G)). The ground stage knows a cell's
// crowns, not their kinds, so one mature tree stands for them all: uprooting (which usually comes before the stem
// snaps) at M_crit = C_reg x stem mass = 120 Nm/kg x 1700 kg = 204 kNm (Nicoll et al. 2006 give C_reg of 100 to 160
// for conifers on mineral soils), Cd A = 25 m2 at that speed (the streamlining already in it), the centre of the
// load z = 13 m up, and G = 1.4 for the gusts and the swaying that add to the mean moment. That gives some 27 m/s at
// the crowns: within the 20 to 35 m/s these models give for mature trees. The grid's wind is the wind 10 m above the
// forest's displacement (round W9, game/shear.js); the ground stage takes it to the crowns, 13 m, by the log law.
// Over it the trees go down within seconds, at `rate` x ((U / U_crit)2 - 1) of the way a second; under it never. The weather alone does not reach it (the places' winds, even at their squalls, stay
// under 20 m/s); a held Wind stream (to 45 m/s), a Tornado and a Storm's downburst (its outflow to 34 m/s) do, and
// fell the trees in their path. A Storm's own gusts (25 m/s at most) do not, but for where the crowns stand high over
// rough land: over the jungle the log law takes 25 m/s at 10 m to 27.8 at the crowns (canFell).
export const TREELOAD = typeof location === 'undefined' || new URLSearchParams(location.search).get('treeload') !== '0';
export const TREE = { rho: 1.2, uRef: 8, leanRef: 1 - Math.exp(-0.05 * 8), vogel: -0.7, leanMax: 1.2,
  mCrit: 204e3, cdA: 25, z: 13, G: 1.4, rate: 1.5 };
export const uCrit = (T = TREE) => Math.sqrt(2 * T.mCrit / (T.rho * T.cdA * T.z * T.G));
// The lean a steady wind U (m/s) holds a tree at, as a share of how far it bends (the facts' spring is pulled to it)
export const leanAt = (U, T = TREE) => Math.min(T.leanRef * Math.pow(Math.max(U, 0) / T.uRef, 2 + T.vogel), T.leanMax);
// How far a cell's trees go down in dt s in a wind U (the ground stage's 'flat' mark: 0.5 on they lie)
export const fellStep = (U, dt, T = TREE) => dt * T.rate * Math.max((U / uCrit(T)) ** 2 - 1, 0);

// Can anything the powers drive fell a tree now (so the ground's marks must be awake: gpu/sim.js)? The fastest each
// can make the air at the crowns, 13 m over a forest of roughness z0 (the ground stage's own log law from the grid's
// 10 m), against U_crit: a stream within its area is its own speed; a downburst its outflow at 13 m; a whirl its
// swirl with the inflow across it (sqrt(1 + 0.4^2)) and, one that walks, its ground speed over the weather's wind; and
// the weather's wind as well, on all but a stream, which holds the air to its own. b: the brushes (12 numbers each);
// wl, go: the whirls and how they go (world.whirls, world.whirlGo); w: the weather's wind (x, z).
export function canFell(b, wl, go, w, z0, inflow, burstAt13, T = TREE) {
  const cf = Math.log(13 / z0) / Math.log(10 / z0), uc = uCrit(T), ww = Math.hypot(w[0], w[1]);
  for (let i = 0; i < b.length / 12; i++) {
    const k = i * 12; if (b[k + 3] !== 1 || !(b[k + 6] > 0)) continue;
    const s = b[k + 6], burst = burstAt13 && b[k + 7] === burstAt13.mode;
    if ((burst ? burstAt13.share(Math.max(b[k + 10], 1)) * s + ww : s) * cf > uc) return true;
  }
  if (wl) for (let i = 0; i < 4; i++) {
    const s = wl[i * 4 + 3]; if (!(s > 0)) continue;
    const carry = go && go[i * 4 + 2] > 0 ? Math.hypot(go[i * 4] - w[0], go[i * 4 + 1] - w[1]) : 0;
    if ((s * Math.sqrt(1 + inflow * inflow) + carry + ww) * cf > uc) return true;
  }
  return false;
}
