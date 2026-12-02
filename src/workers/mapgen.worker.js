// Builds a map away from the main thread and hands the arrays over without copying.
import * as test from '../world/places/test.js';
import * as lab from '../world/places/lab.js';
import * as desert from '../world/places/desert.js';
import * as snow from '../world/places/snow.js';
import * as prairie from '../world/places/prairie.js';
const places = { test, lab, desert, snow, prairie };

self.onmessage = e => {
  const { id, seed = 7 } = e.data;
  const place = places[id];
  if (!place) { self.postMessage({ error: 'unknown place ' + id }); return; }
  const { n, size } = place.meta;
  const t0 = performance.now();
  const out = place.generate(n, size, seed, f => self.postMessage({ progress: f }));
  self.postMessage({ done: true, meta: place.meta, ms: performance.now() - t0, ...out },
    [out.ground.buffer, out.layers.buffer, out.soil.buffer, ...(out.paint ? [out.paint.buffer] : []), ...(out.plants ? [out.plants.data.buffer] : []), ...(out.ice ? [out.ice.buffer] : []), ...(out.bloom ? [out.bloom.buffer] : []), ...(out.bloomKind ? [out.bloomKind.buffer] : []), ...(out.tall ? [out.tall.buffer] : []), ...(out.damp ? [out.damp.buffer] : [])]);
};
