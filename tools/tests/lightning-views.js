// Pictures of the lightning made more (game/powers.js BOLT, PLAIN, GIANT, VOLLEY, ORB; the owner on build 933, and
// after build 949): a plain bolt in the old look; one of a volley's, in the new look, that branches out onto the tall
// things round it (its leader coming down, then its stroke); the giant bolt, in the old look; the volley; and ball
// lightning. Best on a place with trees.
// node tools/phys.cjs tools/tests/lightning-views.js --url "?place=jungle&nogov" --out shots/bolts.png --w 1204 --h 540
// (?views=branch,orb picks some of them; ?d: how far ahead the bolts strike, m, default 70; ?up: the eye that many
// metres over the ground, flying)
const P = g.powers, out = {}, prm = new URLSearchParams(location.search);
const only = (prm.get('views') || '').split(',').filter(Boolean), D = +(prm.get('d') || 70), UP = +(prm.get('up') || 0);
const idle = { sel: 5, area: 0.3, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
const ahead = d => [sx + Math.sin(yaw) * d, sz - Math.cos(yaw) * d];
const aim = { x: 0, y: 0, z: 0 };
const step = async n => { for (let i = 0; i < n; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); } };
// a picture taken while the powers stand still (the frames it takes to draw it would otherwise age a bolt away)
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
// (a bolt's age, as drawn, 0..1: the newest's)
const age = () => P.bolts[3];
g.pause(true);
const look = async (pitch, dist = 7) => { await h.stand(sx, sz, yaw, pitch, dist); if (UP) { g.player.flying = true; g.player.y += UP; } await h.run(2); };
await look(-0.16); await h.run(30);
const views = {
  async plain() { const [x, z] = ahead(D); P.reset(); P._strike(x, z, 1, 25); await step(1); out.plainAge = +age().toFixed(3); await still('plain'); },
  async branch() {
    // a volley's bolt struck alone until one branches out onto something (a few tries), then its leader and its stroke
    const [x, z] = ahead(D); let n = 0;
    for (let k = 0; k < 12 && !n; k++) { P.reset(); P._strike(x, z, 1, 25, 1, 'quiet'); n = P._bolts.length ? P._bolts[P._bolts.length - 1].n : 0; }
    out.branched = n; await step(2); out.leaderAge = +age().toFixed(3); await still('leader');
    while (age() < 0.3) await step(1); out.strokeAge = +age().toFixed(3); await still('branch');
  },
  async giant() { const [x, z] = ahead(D); P.reset(); P._strike(x, z, 1, 6, 1, 'giant'); await step(2); out.giantAge = +age().toFixed(3); await still('giant'); },
  async volley() {
    const [x, z] = ahead(D + 40); P.reset(); P._volley = { x, z, R: 100, left: 24, wait: 0, every: 1.6 / 24, power: 1 };
    await step(12); let drawn = 0; for (let q = 0; q < 4; q++) drawn += (P.bolts[q * 4 + 3] > 0) + (P.bolts2[q * 4 + 3] > 0); out.volleyDrawn = drawn; await still('volley');
  },
  async orb() {
    const [x, z] = ahead(14); P.reset(); await h.stand(sx, sz, yaw, 0.04, 7); await h.run(2); P._orbAt(x, z, g.map.solidAt(x, z), 0, false);
    await step(20); out.orb = Array.from(P.orbF).map(v => +v.toFixed(2)); await still('orb');
    await look(-0.16);
  },
};
for (const [k, f] of Object.entries(views)) if (!only.length || only.includes(k)) { try { await f(); } catch (e) { out[k + 'Error'] = String(e && e.stack || e); } }
P.reset();
return out;
