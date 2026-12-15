// One job is a copy of a small height tile. The live simulation arrays stay on the main thread.
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export function buildTile({heights, cell, side, x, z, generation}) {
  const positions = new Float32Array(heights.length * 3), indices = new Uint16Array(side * side * 6);
  let n = 0;
  for (let j = 0; j <= side; j++) for (let i = 0; i <= side; i++) {
    const k = j * (side + 1) + i;
    positions[3*k] = i * cell; positions[3*k+1] = heights[k]; positions[3*k+2] = j * cell;
    if (i === side || j === side) continue;
    const q = k + side + 1;
    indices[n++] = k; indices[n++] = q; indices[n++] = k+1;
    indices[n++] = q; indices[n++] = q+1; indices[n++] = k+1;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  const tree = new MeshBVH(geo);
  return {positions, data:MeshBVH.serialize(tree, {cloneBuffers:false}), x, z, generation};
}
if (typeof self !== 'undefined' && typeof document === 'undefined') self.onmessage = e => {
  const tile = buildTile(e.data);
  self.postMessage(tile, [tile.positions.buffer, tile.data.index.buffer, ...tile.data.roots]);
};
