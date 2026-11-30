// Water at rest must lie flat: pour a modest amount into the hollow, wait, and measure the surface.
const n = g.map.n, cell = g.map.cell, CX = 200, CZ = 200;
const solid = k => g.map.ground[k] + g.map.layers[k * 4] + g.map.layers[k * 4 + 1];
h.brush(0, { kind: 3, x: CX, z: CZ, r: 12, s: 5 });
await h.run(90);
h.clearBrushes();
const out = [];
for (const wait of [150, 300, 450]) {
  await h.run(wait);
  const w = await h.read('D'); const v = await h.read('V'); const H = await h.read('H');
  let surf = [], vmax = 0, vol = 0;
  for (let j = Math.floor((CZ - 60) / cell); j < Math.floor((CZ + 60) / cell); j++) for (let i = Math.floor((CX - 60) / cell); i < Math.floor((CX + 60) / cell); i++) {
    const k = j * n + i, d = w[k]; vol += d * cell * cell;
    if (d > 0.2) { surf.push(H[k] + d); vmax = Math.max(vmax, Math.hypot(v[k * 4], v[k * 4 + 1])); }
  }
  surf.sort((a, b) => a - b);
  out.push({ afterSteps: wait, cells: surf.length, spread_m: +(surf[Math.floor(surf.length * 0.98)] - surf[Math.floor(surf.length * 0.02)]).toFixed(3), fastest_ms: +vmax.toFixed(2), volume_m3: Math.round(vol) });
}
return out;
