// Numbered test links retain earlier defaults after the next preview goes up.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const through = Number(q.get('phase')) || Infinity;
export const phaseOn = (step, flag) => through >= step && q.get(flag) !== '0';
export const terrainDetail = phaseOn(2,'terrain');
export const lowLod = q.get('lod') === 'low';
const phone = typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints>0);
// The small canvas must not inherit quality steps tuned for three megapixels.
// This correction also applies to older phase links still open on phones.
export const crisp = q.has('crisp') ? q.get('crisp') !== '0' : phone;
export const film = phaseOn(5,'pp');
export const bypass = q.get('pp') === '0';
export const phoneScales = [1,.96,.92,.87,.82,.75,.68];
// Same-build comparison for flight views, independent of the canvas scale.
export const aerial = phaseOn(6,'aerial');
