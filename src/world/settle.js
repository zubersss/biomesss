// Making a new map agree with the simulation before the game opens, so that nothing on it starts to move by itself.
//   settle: loose sand or snow brought to rest at the slope it stands at
//   drain:  a stream's bed that water can run all the way down

// Loose stuff comes to rest: the simulation's own rule, that a cell's loose layer may stand no more than tan x cell
// above any of its four neighbours (the tops of ground + sand + snow), applied until nothing is too steep. What is
// too steep is taken off. Only the neighbours of a cell that was lowered are looked at again (a list of cells to
// visit), so it costs about one sweep of the map, not hundreds.
//   layers: n*n*4 (sand, snow, leaves, water); which: 0 sand, 1 snow; tan: rise over run it may stand at.
// Returns how many cells were lowered and how much was taken off (m3).
export function settle(n, cell, ground, layers, which, tan) {
  const N = n * n, T = tan * cell, list = new Int32Array(N), queued = new Uint8Array(N);
  let head = 0, count = 0, lowered = 0, taken = 0;
  const add = k => { if (queued[k] || layers[k * 4 + which] <= 0) return; queued[k] = 1; list[(head + count) % N] = k; count++; };
  for (let k = 0; k < N; k++) add(k);
  while (count > 0) {
    const k = list[head]; head = (head + 1) % N; count--; queued[k] = 0;
    const i = k % n, j = (k - i) / n, own = layers[k * 4 + which];
    // (the edge of the map holds: nothing slides off it)
    let low = Infinity;
    if (i > 0) low = Math.min(low, ground[k - 1] + layers[k * 4 - 4] + layers[k * 4 - 3]);
    if (i < n - 1) low = Math.min(low, ground[k + 1] + layers[k * 4 + 4] + layers[k * 4 + 5]);
    if (j > 0) low = Math.min(low, ground[k - n] + layers[(k - n) * 4] + layers[(k - n) * 4 + 1]);
    if (j < n - 1) low = Math.min(low, ground[k + n] + layers[(k + n) * 4] + layers[(k + n) * 4 + 1]);
    const most = low + T - (ground[k] + layers[k * 4] + layers[k * 4 + 1] - own);
    if (own <= most + 1e-4) continue;
    const now = Math.max(0, most);
    layers[k * 4 + which] = now; lowered++; taken += (own - now) * cell * cell;
    if (i > 0) add(k - 1); if (i < n - 1) add(k + 1); if (j > 0) add(k - n); if (j < n - 1) add(k + n);
  }
  return { lowered, taken };
}

// Water can run all the way down a bed: every hollow along it is filled to its sill (the ground raised, as if with
// gravel washed in), working up from where the bed ends, with a tiny fall from each cell to the next so that
// nothing lies dead level. bed[k]: 1 a cell of the bed, 2 where the water leaves it (the map's edge, a pan, a pond).
// The height that counts is what the water runs on: ground, sand, snow and ice (and where it leaves, the water
// standing there: a pond's surface). Returns { raised, filled (m3), stranded: bed cells that no way down reaches }.
export function drain(n, cell, ground, layers, ice, bed, fall = 0.001) {
  const top = k => ground[k] + layers[k * 4] + layers[k * 4 + 1] + (ice ? ice[k] : 0) + (bed[k] === 2 ? layers[k * 4 + 3] : 0);
  // a heap of cells, lowest first
  let size = 0, cap = 4096, hk = new Int32Array(cap), hv = new Float64Array(cap);
  const push = (v, k) => {
    if (size === cap) { cap *= 2; const a = new Int32Array(cap); a.set(hk); hk = a; const b = new Float64Array(cap); b.set(hv); hv = b; }
    let c = size++;
    while (c > 0) { const p = (c - 1) >> 1; if (hv[p] <= v) break; hk[c] = hk[p]; hv[c] = hv[p]; c = p; }
    hk[c] = k; hv[c] = v;
  };
  const pop = () => {
    const k = hk[0], ek = hk[--size], ev = hv[size];
    let c = 0;
    for (;;) { const l = 2 * c + 1, r = l + 1; let s = -1, sv = ev; if (l < size && hv[l] < sv) { s = l; sv = hv[l]; } if (r < size && hv[r] < sv) { s = r; } if (s < 0) break; hk[c] = hk[s]; hv[c] = hv[s]; c = s; }
    hk[c] = ek; hv[c] = ev;
    return k;
  };
  const seen = new Uint8Array(n * n);
  let raised = 0, filled = 0, total = 0;
  for (let k = 0; k < n * n; k++) { if (bed[k] === 2) { seen[k] = 1; push(top(k), k); } else if (bed[k] === 1) total++; }
  let reached = 0;
  while (size > 0) {
    const k = pop(), h = top(k) + fall, i = k % n;
    const nb = [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k >= n ? k - n : -1, k < n * n - n ? k + n : -1];
    for (const q of nb) {
      if (q < 0 || seen[q] || bed[q] !== 1) continue;
      seen[q] = 1; reached++;
      const t = top(q);
      if (t < h) { ground[q] += h - t; raised++; filled += (h - t) * cell * cell; }
      push(top(q), q);
    }
  }
  return { raised, filled, stranded: total - reached };
}
