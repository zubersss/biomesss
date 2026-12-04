// Drives the real touch controls with touch events and checks the powers respond: choose a power, set its size,
// cast it, slide the thumb to send it one way, tap. Usage: node tools/touch-test.cjs [out.png] [url]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 802, height: 319 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const logs = [];
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  const out = process.argv[2] || '/tmp/touch.png';
  await p.goto('http://localhost:8080/' + (process.argv[3] || '?place=lab&nogov&look=desert'));
  await p.waitForFunction(() => window.__game && window.__game.gpu && (window.__game.gpu.framesShown || 0) >= 2 && document.getElementById('loading').style.display !== 'flex', null, { timeout: 180000 });
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i })) });
  const lay = await p.evaluate(() => { const t = window.__game.touch; return { btn: t.buttons.map(b => ({ kind: b.kind, x: b.cx, y: b.cy, r: b.r })), size: t.size, padR: t.padR, W: t.W, H: t.H }; });
  const of = k => lay.btn.find(x => x.kind === k);
  const frames = async n => { const s = await p.evaluate(() => window.__game.gpu.framesShown); await p.waitForFunction(v => window.__game.gpu.framesShown >= v, s + n, { timeout: 180000 }); };
  const state = () => p.evaluate(() => { const g = window.__game, b = g.brushes, t = g.touch; const o = { sel: t.sel, area: +t.area.toFixed(2), label: t.elSizeLabel.textContent, hint: g.powers.hint, form: g.powers.form, charge: +g.powers.charge.toFixed(2),
      cast: { down: t.cast.down, hasDir: t.cast.hasDir, mag: +t.cast.mag.toFixed(2), dx: +t.cast.dx.toFixed(2), dy: +t.cast.dy.toFixed(2) }, move: [+t.moveX.toFixed(2), +t.moveY.toFixed(2)], yaw: +g.camera.yaw.toFixed(3), reticle: Array.from(g.scene.reticle).map(v => +v.toFixed(1)), slots: [] };
    for (let i = 0; i < 8; i++) if (b[i * 12 + 3] > 0) o.slots.push({ slot: i, kind: b[i * 12 + 3], mode: b[i * 12 + 7], r: +b[i * 12 + 2].toFixed(1), s: +b[i * 12 + 6].toFixed(2), dir: [+b[i * 12 + 4].toFixed(2), +b[i * 12 + 5].toFixed(2)] }); return o; });
  // waits until the game shows a form by name (frames are slow in the software browser: waiting a fixed time is not enough)
  const form = name => p.waitForFunction(n => window.__game.powers.form === n && window.__game.powers.charge > 0, name, { timeout: 30000 }).catch(() => {});
  const res = {}; const fails = [];
  const want = (name, cond) => { if (!cond) fails.push(name); };
  res.layout = { page: [lay.W, lay.H], buttons: lay.btn.map(q => `${q.kind}@${Math.round(q.x)},${Math.round(q.y)} r${Math.round(q.r)}`), slider: [lay.size.x, lay.size.y, lay.size.w, lay.size.h].map(Math.round) };
  // nothing overlaps
  for (let i = 0; i < lay.btn.length; i++) for (let j = i + 1; j < lay.btn.length; j++) { const A = lay.btn[i], B = lay.btn[j]; want(`buttons ${A.kind} and ${B.kind} apart`, Math.hypot(A.x - B.x, A.y - B.y) > A.r + B.r + 2); }
  for (const q of lay.btn) want(`button ${q.kind} on the page`, q.x - q.r >= 0 && q.x + q.r <= lay.W && q.y - q.r >= 0 && q.y + q.r <= lay.H);
  // choose fire
  await touch('touchStart', [[of(1).x, of(1).y, 1]]); await touch('touchEnd', []); await frames(1); res.choseFire = await state(); want('fire chosen', res.choseFire.sel === 1);
  // slide the size up to about two thirds, then to the top (the whole map), then back to small
  const sz = lay.size, sx = sz.x + sz.w / 2;
  await touch('touchStart', [[sx, sz.y + sz.h * 0.8, 1]]); await touch('touchMove', [[sx, sz.y + sz.h * 0.4, 1]]); await frames(1); res.sizeMid = await state();
  await touch('touchMove', [[sx, sz.y + 2, 1]]); await frames(1); res.sizeTop = await state(); want('fire: the top of the slider is 50 m', res.sizeTop.label === '50 m');
  await touch('touchMove', [[sx, sz.y + sz.h * 0.72, 1]]); await touch('touchEnd', []); await frames(1); res.sizeSmall = await state(); want('size came back down', res.sizeSmall.area < 0.4 && res.sizeSmall.area > 0.1);
  // choose wind; hold the pad without sliding -> a whirl; slide up-right -> a stream that way
  await touch('touchStart', [[of(0).x, of(0).y, 1]]); await touch('touchEnd', []);
  // (the wind alone reaches the whole map at the top of its slider)
  await touch('touchStart', [[sx, sz.y + 2, 1]]); await touch('touchEnd', []); await frames(1); res.windTop = await state();
  want('wind: the top of the slider is the whole map', res.windTop.label === 'whole map', res.windTop.label);
  await touch('touchStart', [[sx, sz.y + sz.h * 0.72, 1]]); await touch('touchEnd', []); await frames(1);
  const pad = of('pad');
  await touch('touchStart', [[pad.x + 6, pad.y - 4, 1]]); await p.waitForTimeout(600); await form('Whirl'); res.windHeldStill = await state();
  want('held still: a whirl', res.windHeldStill.form === 'Whirl' && res.windHeldStill.slots.some(s => s.kind === 1 && s.mode === 1));
  await touch('touchMove', [[pad.x + 6 + lay.padR * 0.5, pad.y - 4 - lay.padR * 0.5, 1]]); await form('Wind'); res.windSlid = await state();
  want('slid up and right: a stream', res.windSlid.form === 'Wind' && res.windSlid.cast.hasDir && res.windSlid.cast.dx > 0.5 && res.windSlid.cast.dy > 0.5 && res.windSlid.slots.some(s => s.kind === 1 && s.mode === 0));
  want('the ring and arrow are on the ground', res.windSlid.reticle[3] === 1 && res.windSlid.reticle[6] > 0 && res.windSlid.reticle[7] > 0.5);
  await p.screenshot({ path: out.replace(/\.png$/, '-casting.png') });
  // the meter: how far the thumb has slid is how much of the power is used
  // (waits for the meter to stop moving: the same over three frames in a row)
  const settle = async () => { let last = -1, same = 0; for (let i = 0; i < 80 && same < 3; i++) { const c = await p.evaluate(() => window.__game.powers.charge); same = Math.abs(c - last) < 0.003 ? same + 1 : 0; last = c; await frames(1); } };
  await settle(); res.meterMid = await state(); res.meterMid.text = await p.evaluate(() => window.__game.touch.elMeter.textContent);
  want('slid part of the way: that much of the power', res.meterMid.charge > 0.25 && res.meterMid.charge < 0.55 && /%$/.test(res.meterMid.text));
  await touch('touchMove', [[pad.x + 6 + lay.padR * 0.45, pad.y - 4, 1]]); await frames(1); await settle(); res.meterLow = await state();
  want('slid a little: a breath of wind', res.meterLow.form === 'Wind' && res.meterLow.charge < 0.25 && res.meterLow.slots.some(s => s.slot === 0 && s.kind === 1 && s.s < 12));
  await touch('touchMove', [[pad.x + 6 - lay.padR * 1.36, pad.y - 4, 1]]); await frames(1); await settle(); res.meterFull = await state(); res.meterFull.text = await p.evaluate(() => window.__game.touch.elMeter.textContent);
  want('slid to the end: all of it', res.meterFull.charge > 0.95 && res.meterFull.text === '100%' && res.meterFull.slots.some(s => s.slot === 0 && s.kind === 1 && s.s > 43));
  await touch('touchMove', [[pad.x + 6 + lay.padR * 0.5, pad.y - 4 - lay.padR * 0.5, 1]]); await frames(1);
  // the left thumb walks and a third finger looks while the pad is held
  await touch('touchStart', [[pad.x + 6 + lay.padR * 0.5, pad.y - 4 - lay.padR * 0.5, 1], [150, 200, 2]]); await touch('touchMove', [[pad.x + 6 + lay.padR * 0.5, pad.y - 4 - lay.padR * 0.5, 1], [150, 150, 2]]);
  await frames(1); res.walkingWhileCasting = await state(); want('can walk while casting', res.walkingWhileCasting.move[1] > 0.3 && res.walkingWhileCasting.cast.down);
  await touch('touchEnd', []); await frames(2); res.released = await state(); want('released: nothing held', !res.released.cast.down && !res.released.slots.some(s => s.slot === 0));
  // tap the pad with gravity chosen -> a slam
  await touch('touchStart', [[of(3).x, of(3).y, 1]]); await touch('touchEnd', []);
  await touch('touchStart', [[pad.x, pad.y, 1]]); await p.waitForTimeout(60); await touch('touchEnd', []); await frames(2); res.gravityTap = await state();
  want('gravity tapped: a slam', res.gravityTap.sel === 3 && res.gravityTap.slots.some(s => s.kind === 4 && s.mode === 1));
  // the fifth power: ice
  await touch('touchStart', [[of(4).x, of(4).y, 1]]); await touch('touchEnd', []);
  await touch('touchStart', [[pad.x, pad.y, 1]]); await p.waitForTimeout(600); await form('Freeze'); res.iceHeld = await state();
  want('ice chosen and held: it freezes', res.iceHeld.sel === 4 && res.iceHeld.form === 'Freeze' && res.iceHeld.slots.some(s => s.kind === 5));
  await touch('touchEnd', []); await frames(2);
  // dragging on the open picture still looks around
  const yaw0 = res.gravityTap.yaw;
  await touch('touchStart', [[480, 120, 1]]); await touch('touchMove', [[540, 120, 1]]); await frames(1); await touch('touchEnd', []); res.looked = await state(); want('drag on the picture looks', Math.abs(res.looked.yaw - yaw0) > 0.05);
  // the page button turns to the next five powers: the first button there is the storm (its picture is still named
  // lightning); its slider runs on to the whole map, as the wind's does
  const pg = lay.btn.find(q => q.kind === 'page');
  want('there is a page button', !!pg, lay.btn.map(q => q.kind));
  if (pg) {
    await touch('touchStart', [[pg.x, pg.y, 1]]); await touch('touchEnd', []); await frames(1);
    await touch('touchStart', [[of(0).x, of(0).y, 1]]); await touch('touchEnd', []); await frames(1);
    res.page2 = await p.evaluate(() => ({ page: window.__game.touch.page, sel: window.__game.touch.sel, icon: window.__game.touch.elSel[0].className }));
    want('page two, first button: the storm', res.page2.page === 1 && res.page2.sel === 5 && /lightning/.test(res.page2.icon), res.page2);
    const sz2 = lay.size;
    await touch('touchStart', [[sz2.x + sz2.w / 2, sz2.y + 2, 1]]); await touch('touchEnd', []); await frames(1);
    res.boltTop = await p.evaluate(() => window.__game.touch.elSizeLabel.textContent);
    want('the storm: the slider tops out at the whole map', res.boltTop === 'whole map', res.boltTop);
    res.page2icons = await p.evaluate(() => window.__game.touch.elSel.map(e => e.className));
    want('page two holds the storm, mist, bloom, time and space', ['lightning', 'mist', 'growth', 'time', 'space'].every((k, i) => new RegExp(k).test(res.page2icons[i] || '')), res.page2icons);
    await touch('touchStart', [[pg.x, pg.y, 1]]); await touch('touchEnd', []); await frames(1);
    res.page0 = await p.evaluate(() => window.__game.touch.page); want('two pages: back to the first', res.page0 === 0, res.page0);
  }
  // ---- the Sword: its button, the abilities and the realm switch, a stroke drawn by turning the view, the edge turn,
  // the resting cancel, a pass over the button, and leaving
  const swb = lay.btn.find(q => q.kind === 'sword');
  want('there is a Sword button', !!swb, lay.btn.map(q => q.kind));
  if (swb && pg) {
    const sw = () => p.evaluate(() => { const g = window.__game, t = g.touch, s = g.powers.sword; return { sel: t.sel, sword: t.sword, realm: t.realm, ability: t.ability, count: s.count, hint: g.powers.hint, yaw: +g.camera.yaw.toFixed(3), hasDir: t.cast.hasDir,
      cls: t.elSel.map(e => e.className), icons: t.elSel.map(e => e.innerHTML.length + ':' + e.innerHTML.slice(40, 90)), page: t.elPage.innerHTML, btn: t.elSword.className, label: t.elSizeLabel.textContent }; });
    const tapAt = async q => { await touch('touchStart', [[q.x, q.y, 1]]); await touch('touchEnd', []); await frames(1); };
    const lastSel = (await state()).sel;
    await tapAt(swb); res.sword1 = await sw();
    want('the Sword chosen: sel 10, five ability buttons of realm I, none with the halo', res.sword1.sword && res.sword1.sel === 10 && res.sword1.cls.every(c => /tc-ab/.test(c) && /tc-r1/.test(c) && !/tc-super/.test(c)) && /on-sword/.test(res.sword1.btn), res.sword1);
    await p.screenshot({ path: out.replace(/\.png$/, '-sword1.png') });
    await tapAt(pg); res.sword2 = await sw();
    want('the page button switches to realm II: the halo on 1 to 3 only, 4 and 5 their own icons', res.sword2.realm === 2 && res.sword2.cls.map(c => /tc-super/.test(c)).join() === 'true,true,true,false,false' &&
      res.sword2.icons[3] !== res.sword1.icons[3] && res.sword2.icons[4] !== res.sword1.icons[4] && res.sword2.icons[0] === res.sword1.icons[0] && /II/.test(res.sword2.page), res.sword2);
    await p.screenshot({ path: out.replace(/\.png$/, '-sword2.png') });
    await tapAt(pg); await tapAt(of(0));
    // a stroke: the pad's thumb turns the view (no direction), letting go strikes one record
    const n0 = (await sw()).count, y0 = (await sw()).yaw;
    await touch('touchStart', [[pad.x, pad.y, 1]]); await frames(1);
    for (let k = 1; k <= 6; k++) { await touch('touchMove', [[pad.x - k * 12, pad.y - k * 3, 1]]); await frames(1); }
    res.swordDraw = await sw();
    await touch('touchEnd', []); await frames(2); res.swordStroke = await sw();
    want('drawing turns the view and gives no direction; letting go makes one record', Math.abs(res.swordDraw.yaw - y0) > 0.05 && !res.swordDraw.hasDir && res.swordStroke.count === n0 + 1, { draw: res.swordDraw, after: res.swordStroke.count, n0 });
    // the edge turn: the thumb held at the right edge keeps turning the view right
    const y1 = (await sw()).yaw;
    await touch('touchStart', [[pad.x, pad.y, 1]]); await frames(1); await touch('touchMove', [[lay.W - 3, pad.y, 1]]); await frames(12);
    res.swordEdge = await sw(); await touch('touchEnd', []); await frames(2); res.swordEdgeAfter = await sw();
    want('the edge turn: a thumb at the right edge turns the view right, and the stroke strikes', res.swordEdge.yaw - y1 > 0.3 && res.swordEdgeAfter.count === res.swordStroke.count + 1, { yaw0: y1, yaw: res.swordEdge.yaw, count: res.swordEdgeAfter.count });
    // the resting cancel: rest on the lit Sword button for 0.3 s and let go there: no record
    const n1 = (await sw()).count;
    await touch('touchStart', [[pad.x, pad.y, 1]]); await frames(1); await touch('touchMove', [[(pad.x + swb.x) / 2, (pad.y + swb.y) / 2, 1]]); await frames(1);
    await touch('touchMove', [[swb.x, swb.y, 1]]); await p.waitForTimeout(450); await frames(2);
    res.swordArmed = await sw(); await touch('touchEnd', []); await frames(2); res.swordCancel = await sw();
    want('resting on the Sword button turns it red, and letting go there cancels', /cancel/.test(res.swordArmed.btn) && res.swordCancel.count === n1, { btn: res.swordArmed.btn, count: res.swordCancel.count, n1 });
    // passing over it on a long drag does nothing: the stroke strikes
    await touch('touchStart', [[pad.x, pad.y, 1]]); await frames(1); await touch('touchMove', [[swb.x, swb.y, 1]]); await touch('touchMove', [[swb.x - 60, swb.y - 30, 1]]); await frames(2);
    await touch('touchEnd', []); await frames(2); res.swordPass = await sw();
    want('a pass over the Sword button does not cancel', res.swordPass.count === n1 + 1, res.swordPass.count);
    await tapAt(swb); res.swordLeft = await sw();
    want('leaving the Sword brings the last power back', !res.swordLeft.sword && res.swordLeft.sel === lastSel && /tc-dots/.test(res.swordLeft.page), res.swordLeft);
  }
  // the menu button must be reachable
  await p.touchscreen.tap(27, 25); await p.waitForTimeout(300);
  res.menuOpen = await p.evaluate(() => document.getElementById('menu').style.display); want('menu opens', res.menuOpen === 'flex');
  console.log(JSON.stringify(res, null, 1));
  console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'ALL PASS');
  await p.screenshot({ path: out });
  if (logs.length) console.log(logs.join('\n'));
  await b.close();
  process.exit(fails.length ? 1 : 0);
})();
