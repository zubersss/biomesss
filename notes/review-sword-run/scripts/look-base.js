// look-base: one normal view, no Sword used (the start, a fixed camera)
const st = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
h.look(st[0] + 20, st[1] + 10, yaw + 0.4, 0.25, 8);
await h.show(4);
await h.shot('normal');
return { build: document.title, sel: g.touch.sel, swordCount: g.powers.sword ? g.powers.sword.count : 'none' };
