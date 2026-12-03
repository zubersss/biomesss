// A map of the clouds over the whole world, from above: the weather map read back from the GPU and worked through
// the same rules as weatherAt() and cloudAt() in src/gpu/wgsl/clouds.js (keep the two alike). Each pixel is coloured
// by the cloud that stands there: none (dark land green), heaped cloud (grey, lighter the higher its top), deck
// (blue-grey), towers (warm). White lines: the simulation window; the red dot: where the player stands.
// It also returns the share of the world under each kind, and how much of it has cloud reaching over 1400 m.
// node tools/phys.cjs tools/tests/cloud-map.js --url "?place=prairie&nogov" --out shots/cloudmap.png --w 900 --h 900
const prm = new URLSearchParams(location.search);
if (prm.has('cloudy')) g.world.sky.cloudiness = +prm.get('cloudy');
g.pause(true); await h.run(4); await h.show(1);
const e = g.engine, dev = e.device, u = e.frameUBO.data;
const tex = e.cloudNoise.weather, N = 256;
const buf = dev.createBuffer({ size: N * N * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const enc = dev.createCommandEncoder();
enc.copyTextureToBuffer({ texture: tex, mipLevel: 0 }, { buffer: buf, bytesPerRow: N * 4 }, [N, N]);
dev.queue.submit([enc.finish()]);
await buf.mapAsync(GPUMapMode.READ);
const W = new Uint8Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
const WTILE = 32768;
const samp = (x, z) => {        // bilinear, repeating
  const fx = ((x / WTILE) % 1 + 1) % 1 * N - 0.5, fz = ((z / WTILE) % 1 + 1) % 1 * N - 0.5;
  const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz, o = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const px = ((ix + (k & 1)) % N + N) % N, pz = ((iz + (k >> 1)) % N + N) % N, w = ((k & 1) ? ax : 1 - ax) * ((k >> 1) ? az : 1 - az);
    for (let c = 0; c < 4; c++) o[c] += W[(pz * N + px) * 4 + c] / 255 * w;
  }
  return o;
};
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C0 = u[394], K0 = u[395], B0 = u[396], T0 = u[397], dr = [u[392], u[393]];
// the same rules as weatherAt() and the heights in cloudAt()
const cloud = (x, z) => {
  const wm = samp(x - dr[0], z - dr[1]);
  const C = Math.min(1, Math.max(0, C0 + (wm[2] - 0.5) * 1.15));
  const kind = Math.min(1, Math.max(0, K0 + (wm[1] - 0.5) * 0.8));
  const deck = ss(0.58, 0.88, C) * (1 - ss(0.55, 0.85, kind));
  const field = wm[0] * 0.9 + (wm[3] - 0.5) * 0.3;
  const Cc = Math.min(C, 0.66);
  let cov = ss(0.95 - Cc, 1.22 - Cc, field);
  cov = cov + (0.80 + 0.20 * ss(0.2, 0.7, field) - cov) * deck;
  const towers = ss(0.55, 1.0, kind);
  const thickC = T0 * (0.25 + 0.75 * cov * cov) * (0.4 + 0.6 * ss(0.3, 0.7, kind)) * (1 - towers) + 2600 * (0.35 + 0.65 * cov) * towers;
  const thickD = 230 + 220 * ss(0.3, 0.9, field);
  const thick = thickC + (thickD - thickC) * deck;
  const base = B0 - (wm[2] - 0.5) * 260 + (wm[3] - 0.5) * 50 - 120 * deck;
  return { cov, deck, towers, base, top: base + thick * Math.min(1, cov * 2) };
};
const S = Math.min(innerWidth, innerHeight), cv = document.createElement('canvas'); cv.width = cv.height = S;
cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:' + S + 'px;height:' + S + 'px';
document.body.appendChild(cv);
const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
const size = g.map.world ? u[382] || 21504 : g.map.size, m = size / S;
const n = { clear: 0, heaped: 0, deck: 0, towers: 0, over1400: 0, all: 0 };
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const c = cloud((i + 0.5) * m, (j + 0.5) * m), k = (j * S + i) * 4;
  let r = 40, gg = 70, b = 35;
  if (c.cov > 0.15) {
    const v = Math.min(1, Math.max(0, (c.top - B0) / 2600));
    if (c.deck > 0.5) { r = 110; gg = 125; b = 160; n.deck++; }
    else if (c.towers > 0.5) { r = 170 + 85 * v; gg = 120 + 80 * v; b = 90 + 60 * v; n.towers++; }
    else { r = gg = b = 120 + 135 * v; n.heaped++; }
    if (c.top > 1400) n.over1400++;
    const a = Math.min(1, c.cov * 1.3); r = 40 + (r - 40) * a; gg = 70 + (gg - 70) * a; b = 35 + (b - 35) * a;
  } else n.clear++;
  n.all++;
  img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = 255;
}
ctx.putImageData(img, 0, 0);
const wx = u[380], wz = u[381], ws = g.map.size;
ctx.strokeStyle = '#fff'; ctx.strokeRect(wx / m, wz / m, ws / m, ws / m);
ctx.fillStyle = '#f00'; ctx.beginPath(); ctx.arc((g.player.x + wx) / m, (g.player.z + wz) / m, 4, 0, 7); ctx.fill();
await h.shot('map');
const pc = x => Math.round(x / n.all * 1000) / 10;
return { cover: C0, kind: K0, base: B0, thick: T0, clear: pc(n.clear), heaped: pc(n.heaped), deck: pc(n.deck), towers: pc(n.towers), over1400: pc(n.over1400), atPlayer: cloud(g.player.x + wx, g.player.z + wz) };
