// The aim in the air (game/airaim.js): a cloud near the start found from the seeds, then pictures with the aim on it:
// from the ground looking up at it, and flying beside it; and open sky. Reports the air point each time.
// node tools/phys.cjs tools/tests/air-aim.js --url "?place=prairie&nogov&nofolk" --out shots/aa.png --w 1204 --h 540
// (?views=up,fly,sky picks some)
const prm = new URLSearchParams(location.search), E = g.engine, out = {}, views = (prm.get('views') || 'up,fly,sky').split(',');
g.pause(true); await h.run(20);
const sd = E.cloudSeeds, d = sd.data, dr = E.cloudDrift, wp = E.worldPos || [0, 0], P = 21504;
const [sx, sz] = g.map.meta.start;
// the nearest well-standing cloud (in window metres) within 2 km of the start
let best = null, standing = 0;
for (let q = 0; q < d.length / 8; q++) {
  const o = q * 8; if (d[o + 4] < 0.15 || d[o + 2] < 80) continue; standing++;
  let x = d[o] + dr[0] - wp[0], z = d[o + 1] + dr[1] - wp[1];
  x -= P * Math.round((x - sx) / P); z -= P * Math.round((z - sz) / P);
  const dist = Math.hypot(x - sx, z - sz);
  if (dist > 300 && dist < 4000 && (!best || dist < best.dist)) best = { x, z, r: d[o + 2], h: d[o + 3], base: E.cloudBase + d[o + 5], dist };
}
out.cloud = best && { x: +best.x.toFixed(0), z: +best.z.toFixed(0), r: +best.r.toFixed(0), h: +best.h.toFixed(0), base: +best.base.toFixed(0), dist: +best.dist.toFixed(0) };
out.standing = standing; out.band = E.cloudBand.map(v => +v.toFixed(0)); out.cloudBase = +E.cloudBase.toFixed(0);
const ap = () => { const a = g.airPoint; return { on: a.on, cloud: a.cloud, x: +a.x.toFixed(0), y: +a.y.toFixed(0), z: +a.z.toFixed(0), dist: +a.dist.toFixed(0) }; };
const look = (fx, fy, fz, tx, ty, tz) => { const dx = tx - fx, dz = tz - fz, yaw = Math.atan2(dx, -dz), pitch = -Math.atan2(ty - fy, Math.hypot(dx, dz)); return [yaw, pitch]; };
const still = async name => { await h.show(6); await h.shot(name); };
if (best && views.includes('up')) {
  // standing 300 m short of the cloud's middle, looking up at its underside
  const k = 300 / best.dist, px = best.x + (sx - best.x) * k, pz = best.z + (sz - best.z) * k;
  const [yaw, pitch] = look(px, g.map.solidAt(px, pz) + 3, pz, best.x, best.base + 20, best.z);
  await h.stand(px, pz, yaw, Math.max(-1.0, pitch), 7); await still('up'); out.up = ap();
}
if (best && views.includes('fly')) {
  // flying at the cloud's middle height, 250 m beyond its rim, looking at it
  const y = best.base + best.h * 0.4, k = (best.r + 250) / best.dist, px = best.x + (sx - best.x) * k, pz = best.z + (sz - best.z) * k;
  const [yaw] = look(px, y, pz, best.x, y, best.z);
  await h.stand(px, pz, yaw, 0.0, 7); g.player.flying = true; g.player.y = y; g.player.vy = 0; await h.run(3); g.player.y = y; g.camera.pitch = 0.0;
  await still('fly'); out.fly = ap(); g.player.flying = false;
}
if (views.includes('sky')) {
  // open sky: at the start looking up steeply away from the cloud
  const yaw = best ? look(sx, 0, sz, best.x, 0, best.z)[0] + Math.PI : 0;
  await h.stand(sx, sz, yaw, -0.9, 7); await still('sky'); out.sky = ap();
}
// stage 2: a power held through the touch pad with the aim on the cloud's underside (from the 'up' place): the seeds'
// burn and gather marks summed before and after, the black hole's place, and a picture
// (the powers' marks on the clouds live in the clouds' edit map: how much burn and gather it holds, engine.cloudEdit)
const marks = () => { const ed = E.cloudEdit; return { burn: +(ed.bx || 0).toFixed(3), gather: +(ed.by || 0).toFixed(3), live: !!ed.live }; };
const t = g.touch, pad = () => t.buttons.find(b => b.kind === 'pad');
const hold = async (sel, area, frames) => {
  t.setSel(sel); t.setArea(area); await h.show(1);
  const p = pad(); t._castBegin(performance.now(), p.cx, p.cy);
  for (let k = 0; k < frames; k++) await h.show(1);
  t._castEnd(performance.now()); await h.show(2);
};
for (const [name, sel, area, frames] of [['fire', 1, 0.35, 60], ['mist', 6, 0.35, 60], ['hole', 3, 0.0, 80]]) {
  if (!best || !views.includes(name)) continue;
  const k = 300 / best.dist, px = best.x + (sx - best.x) * k, pz = best.z + (sz - best.z) * k;
  const [yaw, pitch] = look(px, g.map.solidAt(px, pz) + 3, pz, best.x, best.base + 20, best.z);
  await h.stand(px, pz, yaw, Math.max(-1.0, pitch), 7); await h.show(2);
  const m0 = marks(), a0 = ap();
  await hold(sel, area, frames);
  const P2 = g.powers, hl = P2.hole;
  out[name] = { air: a0, before: m0, after: marks(), form: P2.form, hole: hl.on ? { x: +hl.x.toFixed(0), y: +hl.y.toFixed(0), z: +hl.z.toFixed(0) } : null };
  await still(name);
}
// stage 3: the Sword aimed at the cloud's underside from the 'up' place: a Heaven Splitter stroke (button 1: the
// stamps it leaves on the clouds, no new record in the ground), then an Iaido tap (button 0: where the player ends)
if (best && (views.includes('split') || views.includes('iaido'))) {
  const sw = g.powers.sword;
  const k = 300 / best.dist, px = best.x + (sx - best.x) * k, pz = best.z + (sz - best.z) * k;
  const [yaw, pitch] = look(px, g.map.solidAt(px, pz) + 3, pz, best.x, best.base + 20, best.z);
  await h.stand(px, pz, yaw, Math.max(-1.0, pitch), 7); await h.show(2);
  t.setSword(true);
  // (the Sword's own frames, not presents: a present can come without a game frame)
  const ticks = async n => { const f0 = sw._frame; let guard = 0; while (sw._frame < f0 + n && guard++ < n * 6 + 6) await h.show(1); };
  const waitHeld = async () => { let k = 0; while (!sw.held && k++ < 8) await h.show(1); };
  if (views.includes('split')) {
    t.setAbility(1); t.setArea(0.4); await h.show(2);
    const r0 = sw.count, m0 = marks(), p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await waitHeld();
    for (let i = 0; i < 6; i++) { g.camera.yaw += 0.08; await ticks(1); }
    t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await ticks(16); out.splitStampsSoon = sw.nStamps;
    out.split = { air: ap(), recordsBefore: r0, recordsAfter: sw.count, stamps: sw.nStamps, before: m0, after: marks() };
    await still('split');
  }
  if (views.includes('iaido')) {
    g.camera.yaw -= 0.48; t.setAbility(0); t.setArea(1.0); await h.show(3);
    const y0 = g.player.y, x0 = g.player.x, a0 = ap(), p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await waitHeld(); t._castEnd(t.cast.since + 100);
    out.iaidoDebug = { airAimFlag: sw._airAim, due: { air: sw._due.air, tap: sw._due.tap, ay: sw._due.ay, by: sw._due.by, realm: sw._due.realm, ab: sw._due.ab }, dash: { on: sw.dash.on, air: sw.dash.air, y0: sw.dash.y0, y1: sw.dash.y1 }, sel: t.sel, sword: t.sword, airOn: g.airPoint.on };
    await ticks(10); out.iaidoMoved = +Math.hypot(g.player.x - x0, g.player.z - pz).toFixed(1);
    out.iaido = { air: a0, y0: +y0.toFixed(1), y1: +g.player.y.toFixed(1), flying: g.player.flying, ground: +g.map.solidAt(g.player.x, g.player.z).toFixed(1) };
    await still('iaido');
  }
  t.setSword(false);
}
return out;
