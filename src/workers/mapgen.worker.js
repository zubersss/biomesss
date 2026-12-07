// Builds a part of a place away from the main thread and hands the arrays over without copying.
// Message: { id, seed, view: { x0, z0, n, cell } (world metres; none: the place's whole map, or its home window),
//            margin: cells built round the view and cut off again (so that what works over the whole of a view,
//            settling and draining, does not see the view's own edge), coarse: the whole world at a coarse grain }
import * as test from '../world/places/test.js';
import * as lab from '../world/places/lab.js';
import * as desert from '../world/places/desert.js';
import * as snow from '../world/places/snow.js';
import * as prairie from '../world/places/prairie.js';
import * as jungle from '../world/places/jungle.js';
import * as proto from '../world/places/proto.js';
import { buildView } from '../world/build.js';
const places = { test, lab, desert, snow, prairie, proto, jungle };

self.onmessage = e => {
  const { id, seed = 7, view = null, coarse = false, tag = null } = e.data;
  const place = places[id];
  if (!place) { self.postMessage({ error: 'unknown place ' + id, tag }); return; }
  // (a place that is a world is built with a margin round the view, unless told otherwise)
  const margin = e.data.margin !== undefined ? e.data.margin : place.meta.world && !coarse ? 64 : 0;
  // (the whole world, coarsely, of a place that is not a world: there is none)
  if (coarse && !place.meta.world) { self.postMessage({ done: true, none: true, tag, meta: place.meta }); return; }
  try {
    const t0 = performance.now();
    const out = buildView(place, view, seed, margin, coarse, f => self.postMessage({ progress: f, tag }));
    const ms = performance.now() - t0;
    const transfer = [];
    for (const k of ['ground', 'layers', 'soil', 'paint', 'ice', 'bloom', 'bloomKind', 'tall', 'damp']) if (out[k]) transfer.push(out[k].buffer);
    if (out.plants) transfer.push(out.plants.data.buffer);
    self.postMessage({ done: true, tag, meta: place.meta, ms, ...out }, transfer);
  } catch (err) {
    self.postMessage({ error: String(err && err.stack || err), tag });
  }
};
