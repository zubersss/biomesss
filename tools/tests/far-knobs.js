// The governor's far reaches stepped while flying: plants at their cheapest (plantReach 0.36, trees let go at twice
// the size), far at its cheapest (groves 0.35, far folk 2), then back. The reaches must ease over about a second
// (woods sink away, houses and people shrink) instead of popping: pictures before, during and after, and per frame the
// eased reaches and what is drawn.
// node tools/phys.cjs tools/tests/far-knobs.js --url "?place=prairie&nogov" --out shots/fk.png --w 1204 --h 540
// (?h=300 the height; ?yaw= the way it looks)
const prm = new URLSearchParams(location.search);
const E = g.engine, F = E.folk;
const [sx, sz] = g.map.meta.start; const H = +(prm.get('h') || 300), yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0);
g.pause(true); await h.run(4);
h.look(sx, sz, yaw, 0.25, 24);
g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true;
g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
await h.run(2);
const rec = () => ({ groveR: Math.round(E.plants.groveR), letGo: +E.plants.letGo.toFixed(3), houses: Math.round(F.reachHouses), animals: Math.round(F.reachAnimals),
  people: Math.round(F.reachPeople), groveCards: E.plants.groveCards, groveDraws: E.plants.groveDraws, nFar: F._v[0], nGround: F._v[1], draws: E.counts.draws });
const out = { full: null, steps: [], back: null };
await h.shot('0-full'); out.full = rec();
const set = cheap => { E.plantReach = cheap ? 0.36 : 1; E.treeLetGo = cheap ? 2 : 1; E.groveReach = cheap ? 0.35 : 1; E.farFolk = cheap ? 2 : 0; };
set(true);
for (let i = 1; i <= 40; i++) { await h.show(1); if (i === 5) await h.shot('1-easing'); if (i % 5 === 0) out.steps.push(rec()); }
await h.shot('2-cheap');
set(false);
for (let i = 0; i < 40; i++) await h.show(1);
await h.shot('3-back'); out.back = rec();
return out;
