// Drives the real touch controls with touch events and checks the powers respond. Usage: node tools/touch-test.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 802, height: 319 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const logs = [];
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:8080/?place=lab&nogov');
  await p.waitForFunction(() => window.__game && window.__game.gpu && (window.__game.gpu.framesShown || 0) >= 2, null, { timeout: 120000 });
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i })) });
  const btn = await p.evaluate(() => window.__game.touch.buttons.map(b => ({ kind: b.kind, x: b.cx, y: b.cy })));
  const state = () => p.evaluate(() => { const g = window.__game, b = g.brushes; const out = { hint: g.powers.hint, move: [+g.touch.moveX.toFixed(2), +g.touch.moveY.toFixed(2)], sprint: g.touch.sprint, yaw: +g.camera.yaw.toFixed(3), slots: [] };
    for (let i = 0; i < 8; i++) if (b[i * 12 + 3] > 0) out.slots.push({ slot: i, kind: b[i * 12 + 3], mode: b[i * 12 + 7], r: +b[i * 12 + 2].toFixed(1), s: +b[i * 12 + 6].toFixed(1) }); return out; });
  const res = {};
  const of = k => btn.find(x => x.kind === k);
  // hold wind for 1.2 s -> a stream; keep holding still -> a whirl
  await touch('touchStart', [[of(0).x, of(0).y, 1]]); await p.waitForTimeout(1200); res.windHeld = await state();
  await p.waitForTimeout(2600); res.windStill = await state();
  await touch('touchEnd', []); await p.waitForTimeout(400); res.windReleased = await state();
  // tap fire
  await touch('touchStart', [[of(1).x, of(1).y, 1]]); await p.waitForTimeout(60); await touch('touchEnd', []); await p.waitForTimeout(300); res.fireTap = await state();
  // stick: push up and to the rim, while the right thumb drags to look
  await touch('touchStart', [[150, 200, 1]]); await touch('touchMove', [[150, 150, 1]]); await touch('touchMove', [[150, 120, 1]]); await p.waitForTimeout(300); res.stickUp = await state();
  await touch('touchStart', [[150, 120, 1], [500, 150, 2]]); await touch('touchMove', [[150, 120, 1], [560, 150, 2]]); await p.waitForTimeout(600); res.lookDrag = await state();
  // a power held by a second thumb while moving
  await touch('touchEnd', [[150, 120, 1]]); await touch('touchStart', [[150, 120, 1], [of(2).x, of(2).y, 3]]); await p.waitForTimeout(900); res.waterWhileMoving = await state();
  await touch('touchEnd', []); await p.waitForTimeout(300); res.allUp = await state();
  // the menu button must be reachable
  await p.touchscreen.tap(27, 25); await p.waitForTimeout(300);
  res.menuOpen = await p.evaluate(() => document.getElementById('menu').style.display);
  console.log(JSON.stringify(res, null, 1));
  await p.screenshot({ path: process.argv[2] || '/tmp/touch.png' });
  if (logs.length) console.log(logs.join('\n'));
  await b.close();
})();
