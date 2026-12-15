// Numbered test links retain earlier defaults after the next preview goes up.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const through = Number(q.get('phase')) || Infinity;
export const phaseOn = (step, flag) => through >= step && q.get(flag) !== '0';
export const terrainDetail = phaseOn(2,'terrain');
export const lowLod = q.get('lod') === 'low';
