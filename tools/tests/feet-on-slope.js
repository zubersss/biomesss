// Sprints the player up and down the lab's hill on the real frame loop and measures how far the feet are from the
// land the GPU holds (its solid height H, read back at the end, bilinear as the probe reads it). Before build 1139 the
// floor was the GPU's answer for where the player stood a frame or more ago, so the feet sank climbing and hovered
// going down by about speed x lag x slope. Repeat with &body=0 for the old floor.
// node tools/phys.cjs tools/tests/feet-on-slope.js --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
const { player, camera, map, touch, engine } = g;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const runs = [], n = map.n, c = map.cell;
const solid = (H, x, z) => {
  let fx = x / c - 0.5, fz = z / c - 0.5; const i = Math.floor(fx), j = Math.floor(fz); fx -= i; fz -= j;
  const k = j * n + i;
  return H[k] * (1 - fx) * (1 - fz) + H[k + 1] * fx * (1 - fz) + H[k + n] * (1 - fx) * fz + H[k + n + 1] * fx * fz;
};
async function leg(name, x, z, yaw, frames) {
  await h.stand(x, z, 0, 0.3, 6);
  camera.yaw = yaw;
  touch.moveX = 0; touch.moveY = 1; touch.sprint = true;
  const rec = [];
  g.pause(false);
  for (let i = 0; i < frames; i++) {
    await h.show(1);
    if (i < 8 || !player.onGround || player.flying || player.inWater >= 0.05) continue;
    // (the land as the GPU holds it this frame: loose sand and snow slide on a face this steep, so a read at the end
    // would not be the land the feet stood on)
    g.pause(true);
    const at = [player.x, player.z, player.y, player.speed], H = await h.read('H');
    rec.push([...at, solid(H, at[0], at[1]), (solid(H, at[0], at[1] - 1) - solid(H, at[0], at[1] + 1)) / 2]);
    g.pause(false);
  }
  g.pause(true);
  touch.moveY = 0; touch.sprint = false;
  runs.push([name, rec]);
}
// up the south face of the hill (toward -z), then back down it
await leg('up', 384, 262, 0, 50);
await leg('down', 384, 215, Math.PI, 50);
const out = {};
for (const [name, rec] of runs) {
  let worst = 0, sum = 0, sunk = 0, hover = 0, speed = 0, slope = 0;
  for (const [x, z, y, s, hs, sl] of rec) {
    const e = y - hs; worst = Math.max(worst, Math.abs(e)); sum += Math.abs(e); speed += s;
    sunk = Math.min(sunk, e); hover = Math.max(hover, e); slope += Math.abs(sl);
  }
  out[name] = { frames: rec.length, meanErr: +(sum / Math.max(1, rec.length)).toFixed(3), worst: +worst.toFixed(3), sunk: +sunk.toFixed(3), hover: +hover.toFixed(3),
    meanSpeed: +(speed / Math.max(1, rec.length)).toFixed(2), meanSlope: +(slope / Math.max(1, rec.length)).toFixed(3) };
}
const pass = !g.gpu.errors && Object.values(out).every(r => r.frames > 20 && r.meanErr < 0.06 && r.worst < 0.2);
return { pass, ...out, errors: g.gpu.errors };
