// The water pack's pictures (v2 against v1, its optics on and off): finds the deepest open water within 400 m of the
// start (else the nearest anywhere in the window) in any place and looks at it from its bank (6 m off, looking down a
// little) and from 40 m up.
// node tools/phys.cjs tools/tests/water-pack-ab.js --url "?place=jungle&nofolk&nogov" --out shots/wp.png --w 800 --h 450
// (add &waterpack=1 for v1, &optics=0 for v2's waves and caustics with the water's own colours)
g.pause(true); await h.run(8);
const { map } = g, n = map.n, cell = map.cell, px = g.player.x, pz = g.player.z;
const D = await h.read('D'), H = await h.read('H');
let best = -1, bx = px, bz = pz;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - px, z - pz) > 400) continue;
  const d = D[j * n + i]; if (d > 0.6 && d < 4 && d > best) { best = d; bx = x; bz = z; }
}
// (none so near, as on the snow mountain: the nearest such water anywhere in the simulation's window)
if (best < 0) {
  let near = Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, d = D[j * n + i], r = Math.hypot(x - px, z - pz);
    if (d > 0.6 && d < 4 && r < near) { near = r; best = d; bx = x; bz = z; }
  }
}
if (best < 0) return { pass: false, note: 'no open water 0.6 to 4 m deep in the window' };
// the bank: walk out from the water until dry, then stand 6 m back over it looking at the water
let ex = bx, ez = bz, ang = 0, found = false;
for (let a = 0; a < 16 && !found; a++) { const t = a / 16 * 2 * Math.PI; for (let r = 3; r < 120; r += 1.5) { const x = bx + Math.cos(t) * r, z = bz + Math.sin(t) * r, i = Math.floor(x / cell), j = Math.floor(z / cell); if (i < 0 || j < 0 || i >= n || j >= n) break; if (D[j * n + i] < 0.01) { ex = x; ez = z; ang = t; found = true; break; } } }
const yaw = Math.atan2(bx - ex, -(bz - ez));
const out = { water: [Math.round(bx), Math.round(bz), +best.toFixed(2)], bank: [Math.round(ex), Math.round(ez)], tag: document.body.innerText.match(/build[^\n]*/)?.[0] || '' };
await h.stand(ex, ez, yaw, 0.32, 6.2); await h.run(2); await h.shot('bank');
h.look(bx, bz, yaw, 0.9, 24); g.player.y = map.solidAt(bx, bz) + 40; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => map.solidAt(a, b));
await h.run(2); await h.shot('above');
out.errors = g.gpu.errors || 0; out.waterVer = g.engine.aaa?.waterVer;
out.pass = !out.errors;
return out;
