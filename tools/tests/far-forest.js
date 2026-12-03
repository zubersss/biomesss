// Which layer draws the snow forest's dark "mat" seen from the air (look-9's lead; a diagnosis, nothing changed): the
// eye 300 m over the start looking out (as views-sky a300), the same still drawn with each layer that can draw a
// forest from afar left out in turn: the trees one by one (parts.trees), the far groves' cards (parts.groves), all
// the plants (parts.plants), and the crowns painted on the land (the crown wash in painted.js, which has no switch:
// F.crown.w, engine.farView[3], set to 0 for the still and put back after). For each still: how many pixels are
// dark green (the mat's colour), their mean colour, and how many pixels differ from the still with every layer.
// node tools/phys.cjs tools/tests/far-forest.js --url "?place=snow&nogov&res=6" --out shots/ff.png --w 1204 --h 540
// (?views=all,notrees,nogroves,noplants,nocrown,bare,again picks the stills (again: all once more, how much two
// stills differ by themselves: the clouds drift); ?frames=12 frames before each; ?at=x,z stands
// somewhere else; ?h=300 and ?pitch=0.12 the height and the look; ?yaw= the way it looks, default the start's)
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || 'all,notrees,nogroves,noplants,nocrown,bare,again').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 12), H = +(prm.get('h') || 300), pitch = +(prm.get('pitch') || 0.12);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const yaw0 = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0);
const E = g.engine, P = E.parts, crownW = E.farView[3];
const VARIANTS = {
  all: {}, notrees: { trees: false }, nogroves: { groves: false }, noplants: { plants: false },
  nocrown: { crown: false }, bare: { plants: false, crown: false }, again: {},
};
const fly = async () => {
  h.look(sx, sz, yaw0, pitch, 24);
  g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
// the picture on the screen as pixels (null if the canvas cannot be read back)
const grab = () => {
  try {
    const src = g.gpu.canvas || document.querySelector('canvas'), c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
    return x.getImageData(0, 0, c.width, c.height).data;
  } catch (e) { return null; }
};
// dark green: greener than red and blue, and dim (the mat as the audit's pictures show it)
const stats = (px, ref) => {
  if (!px) return null;
  let n = 0, r = 0, gr = 0, b = 0, diff = 0, all = 0;
  for (let k = 0; k < px.length; k += 4) {
    const R = px[k], G = px[k + 1], B = px[k + 2]; all++;
    if (G > R + 4 && G >= B && 0.3 * R + 0.59 * G + 0.11 * B < 90) { n++; r += R; gr += G; b += B; }
    if (ref && Math.abs(R - ref[k]) + Math.abs(G - ref[k + 1]) + Math.abs(B - ref[k + 2]) > 30) diff++;
  }
  return { darkGreen: +(100 * n / all).toFixed(2), meanRGB: n ? [Math.round(r / n), Math.round(gr / n), Math.round(b / n)] : null, differsFromAll: ref ? +(100 * diff / all).toFixed(2) : 0 };
};
const out = { at: [sx, sz], h: H, crownStyle: crownW };
g.pause(true); await h.run(20);
// (the camera eases toward where it is put over many frames: let it settle once, so every still is seen alike)
await fly(); await h.show(40);
let ref = null;
for (const name of only) {
  const v = VARIANTS[name]; if (!v) continue;
  P.trees = v.trees !== false; P.groves = v.groves !== false; P.plants = v.plants !== false; E.farView[3] = v.crown === false ? 0 : crownW;
  await fly(); await h.show(frames); await h.shot(name);
  const px = grab();
  if (name === 'all') ref = px;
  out[name] = { ...stats(px, name === 'all' ? null : ref), draws: E.counts.draws, tris: E.counts.tris, plants: E.plants.tris,
    eye: [g.player.x, g.player.y, g.player.z, g.camera.yaw, g.camera.pitch, g.camera.dist].map(q => +q.toFixed(2)) };
}
P.trees = true; P.groves = true; P.plants = true; E.farView[3] = crownW;
return out;
