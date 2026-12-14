// A map with trees for tests without the game: map.plants laid out as the map builder lays it (world/scatter.js):
// (x, z, size, own) by kind, each kind in chunks of 96 m. list: [{ name, x, z, size = 1, own = 0 }]
export function plantsOf(list, size = 3072) {
  const CH = 96, per = Math.ceil(size / CH), names = [...new Set(list.map(t => t.name))], all = [], kinds = [];
  for (const name of names) {
    const b = new Map();
    for (const t of list) if (t.name === name) { const c = Math.floor(t.z / CH) * per + Math.floor(t.x / CH); if (!b.has(c)) b.set(c, []); b.get(c).push(t.x, t.z, t.size ?? 1, t.own ?? 0); }
    const chunks = [];
    for (const [c, v] of [...b.entries()].sort((p, q) => p[0] - q[0])) { chunks.push(all.length / 4, v.length / 4, ((c % per) + 0.5) * CH, (Math.floor(c / per) + 0.5) * CH); all.push(...v); }
    kinds.push({ name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds, chunk: CH };
}
export const mapOf = (list, ground = () => 0, size = 3072) => ({ size, cell: 3, n: size / 3, solidAt: ground, plants: plantsOf(list, size) });
