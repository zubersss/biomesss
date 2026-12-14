// The far sky's map (seen from over the clouds; clouds.js farScan). Past the cloud body the far sky is drawn from the
// seed map alone, and a ray going down from over the clouds runs kilometres through the slab the far clouds can stand
// in: over land the clouds follow up and down (the snow world: 300 m down its valleys, 150 m up its slopes) that slab
// is 600 m and more thick, against heaps 60 to 130 m thick. This map says, for each block of the seed map, between
// which heights its cloud stands, so that the far sky's reads go only where a ray's heights meet it.
//   CF (FAR_MAP_N^2, rgba16float, in the seed map's own drifting frame and wrapping as it does): x the lowest base,
//   y the highest top (m against the layer's base, as the seed map's y and y + z) of the texels of the block and the
//   one round it that hold cloud (x at least FAR_MAP_THR; the seed map is read bilinearly, so a spot in the block is a
//   blend of those); none: x 1e4, y -1e4. Made from the seed map's copy as it is finished (sim.js): 100 loads a
//   texel, 1024 texels, once in 4 frames.
import { SEEDMAP_N, knob } from './cloudbody.js';
export const FAR_MAP_N = 32, FAR_MAP_B = SEEDMAP_N / FAR_MAP_N;
const FAR_MAP_THR = knob('farthr', 0.05);
export const CLOUD_FAR_MAP = /* wgsl */`
@group(1) @binding(0) var tM : texture_2d<f32>;
@group(1) @binding(1) var oF : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let b = vec2i(id.xy);
  if (b.x >= ${FAR_MAP_N} || b.y >= ${FAR_MAP_N}) { return; }
  var lo = 1e4; var hi = -1e4;
  let c0 = b * ${FAR_MAP_B} - vec2i(1);
  for (var j = 0; j < ${FAR_MAP_B + 2}; j++) {
    for (var i = 0; i < ${FAR_MAP_B + 2}; i++) {
      let m = textureLoad(tM, (c0 + vec2i(i, j)) & vec2i(${SEEDMAP_N - 1}), 0);
      if (m.x >= ${FAR_MAP_THR}) { lo = min(lo, m.y); hi = max(hi, m.y + m.z); }
    }
  }
  textureStore(oF, b, vec4f(lo, hi, 0.0, 0.0));
}
`;
