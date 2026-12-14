// Smoke that matters (physics round L7): the air box's smoke (wgsl/sim.js CLOUDS, C.z) is a mass of fine particles,
// mg of PM2.5 in a cubic metre, from the fuel the fire burns times what each kg of it gives off. It dims the sun by
// Beer and Lambert's law with the mass extinction of fresh smoke, more in the blue than in the red (the sun turns
// orange under a big fire's smoke), and the fire's own water (what burning makes, and the fuel's moisture) goes up
// with it, so a big fire's column can grow a cap of cloud where it rises past the height its vapour condenses at.
// The sky map's .w (SKY2D, K.w) is the column's whole aerosol optical depth at 550 nm, smoke and dust together.
// ?smoke=0: as it was (smoke in the box's own unit, a second of a burning cell's fire per unit, dimming the light at
// 0.72 a unit per 110 m step; no water from the fire; K.w the column's smoke in that unit).
import { reaction, plumeSource, PLUME, FUELS } from './fire.js';
import { esat } from './wet.js';
export const SMOKE = typeof location === 'undefined' || new URLSearchParams(location.search).get('smoke') !== '0';

export const AERO = {
  // kJ per kg of dry fuel burnt: Anderson's 8000 BTU/lb (game/fire.js FUELS), 8000 x 2.326
  heat: FUELS[0].heat * 2.326,
  // g of PM2.5 a kg of dry fuel burnt gives off (Andreae 2019, Atmos. Chem. Phys. 19, 8523, Table 1, mean of the field
  // data): savanna and grassland 6.7 +- 3.3 (the tall grass model, wherever it burns); under the trees, the place's
  // forest: tropical 8.3 +- 3.3 (the jungle), boreal 18.7 +- 15.9 (the snow forest), temperate 18.5 +- 14.4 (the rest)
  ef: { grass: 6.7, tropical: 8.3, boreal: 18.7, temperate: 18.5 },
  // m2 per g at 550 nm: fresh biomass smoke 3.5 to 4.5 (Reid et al. 2005, Atmos. Chem. Phys. 5, 827), and mineral dust
  // about 0.6 (Tegen and Lacis 1996, J. Geophys. Res. 101, 19237: a few microns across)
  mee: 4.0, dustMee: 0.6,
  // the Angstrom exponent of fresh smoke, 1.5 to 2 (Eck et al. 1999, J. Geophys. Res. 104, 31333): tau(l) = tau550 (l / 550)^-a
  angstrom: 1.8,
  // kg of water per kg of dry fuel burnt, besides the fuel's own moisture: cellulose, C6H10O5 + 6 O2 -> 6 CO2 + 5 H2O,
  // 90 / 162 (Byram 1959: 0.56)
  water: 5 * 18.015 / 162.14,
  // the box's bottom layer (m, wgsl/sim.js CLOUD_COMMON LAYER), and the step its light law takes toward the sun (m)
  layer: 80, step: 110,
  // the old smoke's unit in mg/m3: the box dimmed the light by exp(-0.9 x 0.8) a unit per 110 m step, and smoke of
  // the same dimming is 0.9 x 0.8 / 110 / mee g/m3. Its lift (smoke rises: it is hot) and the cloud body's murk keep
  // their old reading per unit through it.
  get oldUnit() { return 0.9 * 0.8 / this.step / this.mee * 1000; },
  // the most the box holds, mg/m3 (the old clamp was 6 units, about 10: thick smoke in a big fire's column is tens)
  most: 50,
};
// which forest a place's trees burn as (its id; see AERO.ef)
export function forestEF(place) { return place === 'jungle' ? AERO.ef.tropical : place === 'snow' ? AERO.ef.boreal : AERO.ef.temperate; }

// The fuel a burning patch consumes, kg/m2/s: Rothermel's reaction intensity over the fuel's heat content, times how
// much of it is alight. (Fuel past its moisture of extinction that burns all the same is the Fire power's own fuel,
// game/fire.js POWER_FUEL: it burns at the power's set release, PLUME.power / PLUME.convective.)
export function burnRate(model, m, fire) {
  const f = Math.min(Math.max(fire, 0), 1); let ir = reaction(model, m);
  if (!(ir > 0)) ir = PLUME.power / PLUME.convective;
  const r = f * ir / AERO.heat;
  return Number.isFinite(r) ? r : 0;
}
// What it puts into the air, per m2 of ground and second: PM2.5 (g) and water (kg)
export function smokeFlux(model, m, fire, efForest) { return burnRate(model, m, fire) * (model === 1 ? efForest : AERO.ef.grass); }
export function waterFlux(model, m, fire) { return burnRate(model, m, fire) * (AERO.water + Math.max(m, 0)); }

// Water vapour air saturated at t C holds, g/m3: e_sat / (R_v T) (Tetens, as game/wet.js esat)
export function rhoSat(t) { return esat(t) * 1000 / (461.5 * (t + 273.15)) * 1000; }
// The box's vapour is in its own unit, saturation at sea level = 1 (its holds(y)); the fire's water is put into that
// unit at the place's sea-level air temperature (holds() stays as it was: the weather without a fire is the same).
export function vapourUnits(gPerM3, tSea) { return gPerM3 / rhoSat(tSea); }
// What a column's bottom layer gains in a second from a flux spread over it (per m2 of ground): g/m2/s -> g/m3/s
export const intoLayer = flux => flux / AERO.layer;

// Beer and Lambert: the optical depth at 550 nm of smoke rho mg/m3 over a path of len m, and the share of light through
export const smokeTau = (rho, len) => AERO.mee * Math.max(rho, 0) / 1000 * len;
export const through = tau => Math.exp(-Math.max(tau, 0));
// The column's aerosol optical depth at 550 nm (K.w): smoke and dust columns in g/m2
export const aod = (smokeG, dustG) => AERO.mee * Math.max(smokeG, 0) + AERO.dustMee * Math.max(dustG, 0);
// The sun's colour through it, red green blue (650, 550, 450 nm), red kept at what the sky map's .y lets through
// (its 550 nm share) and green and blue taken down by their extra depth over red's: exp(-tau m ((l/550)^-a - (650/550)^-a)),
// m the air mass 1 / sin(the sun's height). Never more than 1 in any colour.
export const WAVES = [650, 550, 450];
export function angstromRatio(l) { return Math.pow(l / 550, -AERO.angstrom); }
export function smokeTint(tau550, sunUp) {
  const m = 1 / Math.max(sunUp, 0.15), r = angstromRatio(650);
  return WAVES.map(l => { const v = Math.exp(-Math.max(tau550, 0) * m * (angstromRatio(l) - r)); return Number.isFinite(v) ? Math.min(v, 1) : 1; });
}

// ---- the CPU twin of a column of the box (wgsl/sim.js CLOUDS, vertical only): what a fire under it does to its
// vapour, cloud and smoke. Layers of AERO.layer m from the ground; the air rises over the fire by its plume (game/fire.js
// plumeSource of its heat), inside growing cloud and in smoke as the box has it; vapour past holds(y) condenses.
export const holds = y => Math.exp(-y / 520);
export class Column {
  constructor(humid, tSea, layers = 24) {
    this.n = layers; this.tSea = tSea; this.humid = humid;
    this.vap = Float64Array.from({ length: layers }, (_, k) => holds((k + 0.5) * AERO.layer) * humid);
    this.cloud = new Float64Array(layers); this.smoke = new Float64Array(layers);
  }
  // one step of dt s with a share `burning` of the column's ground alight (fuel model, moisture m), the old law if !smoke
  step(dt, burning, model, m, efForest, smoke = true, tAir = this.tSea) {
    const L = AERO.layer, n = this.n;
    const heat = PLUME.convective * Math.max(reaction(model, m), 0) * burning;
    const w0 = plumeSource(heat, tAir);
    const rise = k => {
      const y = (k + 0.5) * L, hag = y;
      const s = smoke ? this.smoke[k] / AERO.oldUnit : this.smoke[k];
      return w0 * Math.exp(-hag / 260) + this.cloud[k] * 2.2 * smooth(1700, 1100, y) + Math.min(s, 2) * 1.6 * smooth(1500, 800, y);
    };
    // upwind (from below) semi-Lagrangian, linear between layers, as the box's sampler
    const back = (arr, k) => { const y = (k + 0.5) - rise(k) * dt / L - 0.5; const i = Math.floor(y), f = y - i; const at = j => arr[Math.min(Math.max(j, 0), n - 1)]; return at(i) * (1 - f) + at(i + 1) * f; };
    const v = new Float64Array(n), c = new Float64Array(n), sm = new Float64Array(n);
    for (let k = 0; k < n; k++) { v[k] = back(this.vap, k); c[k] = back(this.cloud, k); sm[k] = back(this.smoke, k) * Math.exp(-dt * 0.03); }
    for (let k = 0; k < n; k++) {
      const y = (k + 0.5) * L, h = holds(y), kd = Math.min(dt / 240, 1);
      v[k] += (h * this.humid - v[k]) * kd; c[k] -= c[k] * kd; sm[k] -= sm[k] * kd;
    }
    if (smoke) {
      sm[0] += dt * intoLayer(smokeFlux(model, m, burning, efForest)) * 1000;
      v[0] += dt * vapourUnits(intoLayer(waterFlux(model, m, burning) * 1000), this.tSea);
    } else sm[0] += dt * burning;
    for (let k = 0; k < n; k++) {
      const cap = holds((k + 0.5) * L);
      if (v[k] > cap) { const q = (v[k] - cap) * Math.min(dt * 0.6, 1); v[k] -= q; c[k] += q; }
      else { const q = Math.min(c[k], (cap - v[k]) * Math.min(dt * 0.05, 1)); c[k] -= q; v[k] += q; }
      c[k] -= Math.max(c[k] - 0.55, 0) * Math.min(dt * 0.25, 1);
      this.vap[k] = Math.max(v[k], 0); this.cloud[k] = Math.min(Math.max(c[k], 0), 4); this.smoke[k] = Math.min(Math.max(sm[k], 0), smoke ? AERO.most : 6);
    }
  }
  // the sun at the ground straight under (K.y's smoke share at sun height sunUp) and the column's optical depth (K.w)
  sky(sunUp, smoke = true) {
    let cloud = 0, tau = 0, col = 0;
    for (let k = 0; k < this.n; k++) { cloud += this.cloud[k] * 1.6; col += this.smoke[k]; tau += smoke ? smokeTau(this.smoke[k], AERO.layer / Math.max(sunUp, 0.15)) : 0; }
    return smoke ? { light: Math.exp(-cloud * 0.55 - tau), aod: aod(col * AERO.layer / 1000, 0), cloudTop: this.top() }
      : { light: Math.exp(-(cloud + col * 0.8) * 0.55), aod: col, cloudTop: this.top() };
  }
  // the most cloud in any layer above the lowest, and how high it stands
  top() { let most = 0, at = 0; for (let k = 1; k < this.n; k++) if (this.cloud[k] > most) { most = this.cloud[k]; at = (k + 0.5) * AERO.layer; } return { most, at }; }
}
function smooth(a, b, x) { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
