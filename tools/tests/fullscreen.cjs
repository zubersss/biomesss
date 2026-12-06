// Full screen always: a tap takes the whole screen, and the next tap takes it back after it was left; the old on/off
// switch is gone and an old "off" kept by the phone is forgotten. node tools/tests/fullscreen.cjs (the test server on 8080)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 823, height: 384 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const logs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); }); p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  // an old "off" kept by the phone must be forgotten
  await p.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('biomes.fs', '0'); sessionStorage.setItem('seeded', '1'); } } catch (e) {} });
  await p.goto('http://localhost:8080/?fs=1');
  await p.waitForFunction(() => window.__game);
  const fs = () => p.evaluate(() => !!document.fullscreenElement);
  const out = {};
  out.oldSwitchGone = await p.evaluate(() => !document.getElementById('fsBtn'));
  out.keptOffForgotten = await p.evaluate(() => localStorage.getItem('biomes.fs'));
  out.before = await fs();
  await p.touchscreen.tap(400, 30); await p.waitForTimeout(600);          // a tap on the start screen's heading: nothing but the ask
  out.afterFirstTap = await fs();
  await p.evaluate(() => document.exitFullscreen()); await p.waitForTimeout(400);
  out.afterLeaving = await fs();
  await p.touchscreen.tap(400, 30); await p.waitForTimeout(600);
  out.afterNextTap = await fs();
  out.tip = await p.evaluate(() => document.getElementById('fsTip').style.display);
  console.log(JSON.stringify(out)); if (logs.length) console.log(logs.join('\n'));
  await b.close();
})();
