// Numbered test links retain earlier defaults after the next preview goes up.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const through = Number(q.get('phase')) || Infinity;
export const phaseOn = (step, flag) => through >= step && q.get(flag) !== '0';
export const terrainDetail = phaseOn(2,'terrain');
export const lowLod = q.get('lod') === 'low';
const phone = typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints>0);
export const cappedDisplay = phone;
// Compare resolution handling alone. The old vegetation shaders were removed.
export const protectResolution = phone && q.get('restore') !== '0';
// Before the mobile changes the browser scaled the presented scene once at
// low resolution. Keep the current DPR ceiling even with that path restored.
export const directPicture = phone && q.get('direct') !== '0';
export const wildlife = q.get('wild') !== '0';
export const pilot = q.get('pilot') !== '0';
export const closeFlight = pilot && q.get('chase') === '1';
// On a phone, limit automatic reductions to the first two small steps.
// Explicit bench sweeps still sample every level.
export const clarity = directPicture && protectResolution && q.get('clarity') !== '0';
export const lightSky = phone && q.get('budget') === '1';
export const village = q.get('village') !== '0';
export const homes = village && q.get('homes') !== '0';
export const meadow = q.get('meadow') !== '0';
export const scatter = q.get('scatter') !== '0';
export const blockTrees = village && q.get('trees') === 'block';
export const film = phaseOn(5,'pp');
export const bypass = q.get('pp') === '0';
export const phoneScales = [1,.96,.92,.87,.82,.75,.68];
