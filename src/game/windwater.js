// Wind pushes water (physics round W8; ?windwater=0 for the build before). Read by the water stage (WATER_FLUX) and by
// whatever floats; tools/tests/windwater.test.mjs checks the numbers.
//
// The wind's stress on water is tau = rho_a Cd U2, with the drag coefficient over water rising with the wind as the
// sea roughens: Cd = (0.8 + 0.065 U) 1e-3 (Wu 1982; 1.3e-3 at 7 m/s, 2.1e-3 at 20, 3.4e-3 at 40; Large & Pond 1981
// agree within some 15 % above 11 m/s). The water stage pushes each face's flux by tau / rho_w x the face (the
// depth-integrated momentum: d(q)/dt = tau / rho_w), so a closed pond leans by tau L / (rho_w g h): honest, the weather
// barely moves a pond (7 m/s over 60 m of 4 m deep water: 0.1 mm) and a gale piles a big lake a few millimetres. Until
// W8 the weather's push was some 130 times that, so that a breeze was seen to drift the water: what is seen to drift
// is the top centimetres (surfaceDrift) while the pond's mass stays put.
// The Wind power's stream is not air that nature makes: it presses the water kStream (Kp) = 40 times as hard as a
// wind of its speed would (the game's own factor; honest it would be 1), so that a 40 m/s stream across a 60 m pond
// 4 m deep shoves it some 0.4 m to one side, plainly seen.
// Until W8 its push was a flat 6e-3 x U2, about 1500 times honest at 40 m/s: limited only by what the flux could
// carry. The same law, the same mass-conserving path through the lips: only the factor is the power's.
export const WINDWATER = typeof location === 'undefined' || new URLSearchParams(location.search).get('windwater') !== '0';
export const WW = { rhoRatio: 1.2 / 1000, kStream: 40 };
export const cdWu = U => (0.8 + 0.065 * Math.max(U, 0)) * 1e-3;
// tau / rho_w (m2/s2) for a wind U (m/s); hold: how much of it is a power's stream 0..1
export const stressOf = (U, hold = 0) => WW.rhoRatio * cdWu(U) * U * U * (1 + (WW.kStream - 1) * hold);
// The water's own wind-driven current at its surface (m/s, the wind's way): the top centimetres run with the wind at
// some 3 % of it while the pond's mass stays put (a closed pond's depth-mean current is nought; its surface runs down
// wind and the deeper water back). It goes as the water's friction velocity, sqrt(tau / rho_w) (Wu 1975: some 0.55
// times the air's; set here to 2.5 % at 10 m/s, the Stokes drift of the short waves and the Ekman surface current
// together, within the 2 to 4 % measured), so under a Wind stream, whose stress is kStream
// times, it is sqrt(kStream) times the honest drift; held to DRIFT.most, about what
// the short steep waves such a wind raises let the surface carry. hold: how much of it is a stream.
// (The wind-driven current of the thin surface layer only: the water grid's current is depth-averaged, and under the
// honest stress it is near nought, so this layer is in no grid. The fine helper's driftStep calls it for what floats
// and adds its own leeway on top, 1.5 % of the wind for a leaf and 1 % for a twig: in all some 4.1 % of the wind for
// a leaf and 3.4 % for a twig (fine's twin). Never use it for the grid's own current.)
export const DRIFT = { atTen: 0.025, most: 1.5 };
const DRIFT_K = DRIFT.atTen * 10 / Math.sqrt(1.2e-3 * (0.8 + 0.65) * 1e-3 * 100);
export function surfaceDrift(wx, wz, hold = 0, out = [0, 0]) {
  const U = Math.hypot(wx, wz), d = Math.min(DRIFT_K * Math.sqrt(stressOf(U, hold)), DRIFT.most), f = U > 1e-6 ? d / U : 0;
  out[0] = wx * f; out[1] = wz * f; return out;
}
