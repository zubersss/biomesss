// The prairie (which has the city), the desert (which has none), and the prairie again, in one page through
// __game.play: no errors, the city planned afresh each time the prairie is entered and absent in the desert, the
// villages the same both times. The short check of what the city added to a change of place; the whole of it
// (every place, the old engine freed, the memory) is tools/tests/place-change.js, twenty minutes on a slow rig.
// node tools/phys.cjs tools/tests/city-place-change.js --port 8091 --url "?place=prairie&nogov" --w 600 --h 300
const out = { errors: [] };
addEventListener('error', e => out.errors.push('error: ' + e.message));
addEventListener('unhandledrejection', e => out.errors.push('rejection: ' + (e.reason && e.reason.message || e.reason)));
const snap = () => {
  const F = g.folk, C = F && F.city;
  return { place: g.map.meta.id || g.map.id, villages: F ? F.villages.filter(v => v.quarter === undefined).length : -1, quarters: F ? F.villages.filter(v => v.quarter !== undefined).length : -1,
    city: C ? { pieces: C.plan.pieces.length, on: C.on } : null, awake: F ? F.villages.filter(v => v.on).length : -1, people: F ? F.count().people : -1 };
};
await h.show(3); out.first = snap();
await g.play('desert'); await h.show(3); out.desert = snap();
await g.play('prairie'); await h.show(3); out.back = snap();
out.same = out.first.villages === out.back.villages && out.first.quarters === out.back.quarters && !!out.back.city && !out.desert.city;
return out;
