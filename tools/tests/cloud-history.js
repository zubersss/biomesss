// Reads back the clouds' history after it has settled on a still view: how many marches each pixel holds (layer 1 .w,
// see CLOUD_RESOLVE), as a histogram. A pixel whose history is kept counts up to 16; one that keeps losing it stays at 0-1.
// node tools/phys.cjs tools/tests/cloud-history.js --url "?place=prairie&nogov&clouds=2" --out shots/hist.png
const e = g.engine, dev = e.device;
g.pause(true); await h.run(10);
const [sx, sz] = g.map.meta.start;
h.look(sx, sz, (g.map.meta.startYaw || 0) + 0.8, 0.05, 24);
g.player.y = g.map.solidAt(sx, sz) + 300; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
await h.run(2);
await h.show(40);
const t = e.cloudHist[1 - e.cloudCur];          // (the history the last frame wrote)
const W = e.histW, H = e.histH, bpr = Math.ceil(W * 8 / 256) * 256;
const buf = dev.createBuffer({ size: bpr * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const enc = dev.createCommandEncoder();
enc.copyTextureToBuffer({ texture: t, origin: [0, 0, 1] }, { buffer: buf, bytesPerRow: bpr }, [W, H, 1]);
dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
const u16 = new Uint16Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
const half = x => { const s = x >> 15, ex = (x >> 10) & 31, m = x & 1023; return (s ? -1 : 1) * (ex === 0 ? m / 1024 * 2 ** -14 : ex === 31 ? NaN : (1 + m / 1024) * 2 ** (ex - 15)); };
const hw = e.frameUBO.data[384] * W | 0, hh = e.frameUBO.data[385] * H | 0;
const hist = new Array(18).fill(0); let z = 0, dyn = 0;
for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const o = y * bpr / 2 + x * 4; const n = half(u16[o + 3]); hist[Math.min(17, Math.max(0, Math.round(n)))]++; dyn += half(u16[o + 2]); z++; }
await h.shot('view');
return { used: [hw, hh], counts: hist.map(v => Math.round(v / z * 1000) / 10), meanDyn: dyn / z };
