// A loaded map on the main thread: the arrays from the worker plus quick look-ups for the player and camera.
// For a place that is a world, the map is the window the simulation holds (see stream.js), and `world` is
// { size, x0, z0: the window's corner in it, coarse: the whole world coarsely, packed }.
import { packWorld, coarseHeight } from './stream.js';
import { WORLD } from './region.js';
import { fields } from '../core/mobile.js';

// Home, the coarse horizon and every strip we stream in must grow the same meadow.
export function mapWorker() {
  const url = new URL(__WORKERS__.mapgen, import.meta.url);
  if (fields) url.searchParams.set('fields', '1');
  return new Worker(url, { type: 'module' });
}
export class GameMap {
  constructor(data) {
    this.meta = data.meta; this.n = data.meta.n; this.size = data.meta.size; this.cell = this.size / this.n;
    this.ground = data.ground;       // Float32Array n*n, metres
    this.layers = data.layers;       // Float32Array n*n*4: sand, snow, leaves, water
    this.soil = data.soil;           // Float32Array n*n*4: fuel, rock, moisture, canopy
    this.sources = data.sources || [];
    this.plants = data.plants || null;   // { data: Float32Array (x, z, size, own number), kinds: [{ name, chunks }], chunk }
    this.ice = data.ice || null;         // Float32Array n*n: ice lying on the ground as the place opens (m), or none
    this.bloom = data.bloom || null;     // Uint8Array n*n: how thickly flowers grow (none: no flowers here)
    this.bloomKind = data.bloomKind || null;   // Uint8Array n*n: which kind grows there: 0 the place's small flowers, 1 giant dandelions, 2 giant daisies, 3 sunflowers
    this.tall = data.tall || null;       // Uint8Array n*n: how tall grass grows (the prairie's; none: no tall grass here)
    this.damp = data.damp || null;       // Uint8Array n*n: the water table, the least wetness each cell keeps (0..255 = 0..1; none: dries out freely)
    this.paint = data.paint || null; // Uint8Array n*n*4 for the picture: rock, gravel, cracked mud, how green (none: plain ground)
    // Height of whatever lies on the ground as the game started (sand + snow); the live value comes from the GPU.
    this.cover = new Float32Array(this.n * this.n);
    for (let k = 0; k < this.cover.length; k++) this.cover[k] = this.layers[k * 4] + this.layers[k * 4 + 1] + (this.ice ? this.ice[k] : 0);
    this.live = null; this.liveN = 0;       // what lies on the ground now, coarsely, read back from the GPU
    this.world = null;
  }
  // Takes over the latest read-back of what lies on the ground (a coarse grid of sand + snow + ice depths).
  setLive(cover, n) { this.live = cover; this.liveN = n; }
  _coarse(a, n, x, z) {
    let fx = x / this.size * n - 0.5, fz = z / this.size * n - 0.5;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + n] - a[k] + (a[k + n + 1] - a[k + n] - a[k + 1] + a[k]) * u) * v;
  }
  _bilinear(a, x, z, stride = 1, off = 0) {
    const n = this.n; let fx = x / this.cell - 0.5, fz = z / this.cell - 0.5;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    const a00 = a[k * stride + off], a10 = a[(k + 1) * stride + off], a01 = a[(k + n) * stride + off], a11 = a[(k + n + 1) * stride + off];
    return a00 + (a10 - a00) * u + (a01 - a00 + (a11 - a01 - a10 + a00) * u) * v;
  }
  groundAt(x, z) { return this._bilinear(this.ground, x, z); }
  // Transfer only the local height correction from the delayed GPU sample.
  // Never drag it across a teleport, a streaming edge or an entire hillside.
  probeCorrection(x,z,sim) {
    if(!sim.probeReady || !Number.isFinite(sim.probeX))return 0;
    const d=Math.hypot(x-sim.probeX,z-sim.probeZ);
    return d>=this.cell?0:(sim.probe[0]-this.solidAt(sim.probeX,sim.probeZ))*(1-d/this.cell);
  }
  // Solid surface: ground plus sand and snow (as last read back from the GPU; as built until the first read-back).
  // Beyond the window of a world: the world's, coarsely.
  solidAt(x, z) {
    if (this.world && (x < 0 || z < 0 || x > this.size || z > this.size)) return coarseHeight(this.world.coarse, x + this.world.x0, z + this.world.z0);
    return this._bilinear(this.ground, x, z) + (this.live ? this._coarse(this.live, this.liveN, x, z) : this._bilinear(this.cover, x, z));
  }
  inside(x, z, margin = 0) { return x >= margin && z >= margin && x <= this.size - margin && z <= this.size - margin; }
}

// Builds a place in workers: its map (for a world, the window round its home), and for a world, the whole of it
// coarsely, side by side. corner: for a game that opens elsewhere in a world than at its home (?at=city), the corner
// of the window to build instead, in world m, on the grid the window moves by.
export function loadMap(id, onProgress, corner = null) {
  const build = (msg, report) => new Promise((resolve, reject) => {
    const w = mapWorker();
    w.onmessage = e => {
      const d = e.data;
      if (d.error) { w.terminate(); reject(new Error(d.error)); }
      else if (d.progress !== undefined) report && report(d.progress);
      else if (d.done) { w.terminate(); resolve(d); }
    };
    w.onerror = e => { w.terminate(); reject(new Error('map builder failed: ' + (e.message || 'unknown'))); };
    w.postMessage(msg);
  });
  return Promise.all([build(corner ? { id, view: { x0: corner[0], z0: corner[1], n: 1024, cell: 3 } } : { id }, onProgress), build({ id, coarse: true, view: { x0: 0, z0: 0, n: 1024, cell: WORLD / 1024 } })]).then(([d, c]) => {
    const map = new GameMap(d);
    if (!c.none) { const h = corner || d.meta.home || [0, 0]; map.world = { size: d.meta.world, x0: h[0], z0: h[1], coarse: packWorld(c) }; }
    return map;
  });
}
