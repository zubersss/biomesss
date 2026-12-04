// Pictures of the Sword's interface and its mark (sword-core): the Sword chosen in realm I and realm II with the
// abilities, the realm switch and the slider's label; a long line being drawn (the mark A -> B, the field of view
// narrowed); the toast. Run: node tools/phys.cjs tools/tests/sword-core-ui.js --url "?place=prairie&nogov" --out x.png --w 1204 --h 540
const t = g.touch, s = g.powers.sword, out = {};
const p = g.player;
h.look(p.x, p.z, g.camera.yaw, 0.07);
await h.show(3);
// realm I, One Line
t.setSword(true); t.setRealm(1); t.setAbility(0);
await h.shot('realm1');
out.realm1 = { sel: t.sel, label: t.elSizeLabel.textContent, buttons: t.elSel.map(e => e.className), page: t.elPage.textContent, toast: document.getElementById('toast').textContent };
// realm II, Heaven Splitter at 600 m
t.setRealm(2); t.setAbility(0); t.setArea(0.82);
await h.shot('realm2');
out.realm2 = { label: t.elSizeLabel.textContent, buttons: t.elSel.map(e => e.className), page: t.elPage.textContent, toast: document.getElementById('toast').textContent };
// a long line being drawn: press, turn the view, hold (the mark from A to the aim; the view narrows)
const now = performance.now();
t._castBegin(now, t.buttons.find(b => b.kind === 'pad').cx, t.buttons.find(b => b.kind === 'pad').cy);
t.cast.moved = true;
g.pause(false);
for (let k = 0; k < 14; k++) { g.camera.yaw += 0.03; g.camera.pitch = 0.07; await h.show(1); g.pause(false); }
await h.shot('drawing');
out.drawing = { held: s.held, fov: s.cam[0], meter: s.meter, reticle: Array.from(g.scene.reticle).map(v => +v.toFixed(1)), A: [s._s.ax, s._s.az], B: [s._s.bx, s._s.bz] };
// let go: the strike (a record exactly A -> B after the intent)
t._castEnd(performance.now() + 600);
await h.show(14);
out.after = { count: s.count, rec: Array.from(s.records.slice(0, 16)).map(v => +v.toFixed(2)), events: s.nEvents };
await h.shot('struck');
return out;
