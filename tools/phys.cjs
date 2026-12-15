// Physics test rig: opens the game headless, runs a test script inside the page, prints what it returns and
// saves a screenshot. Usage: node tools/phys.cjs tools/tests/<name>.js [--out shot.png] [--url "?place=test&nogov"] [--init file.js]
// The test script is the body of an async function with `g` (window.__game) and `h` (helpers) in scope.
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
(async () => {
  const body = fs.readFileSync(process.argv[2], 'utf8');
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +arg('w', 802), height: +arg('h', 319) }, deviceScaleFactor: +arg('dpr', 1), hasTouch: true });
  // (--init file.js: a script run in the page before the game's own, e.g. tools/tests/keep-pipelines.init.js)
  if (arg('init')) await ctx.addInitScript({ path: arg('init') });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/GPU stall due to ReadPixels/.test(t)) logs.push('[' + m.type() + '] ' + t.slice(0, 800)); if (process.env.LIVE && /^row /.test(t)) console.log(t); });
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:' + arg('port', '8080') + '/' + arg('url', '?place=test&nogov'));
  const state = await p.waitForFunction(() => {
    const g = window.__game; const msg = document.getElementById('message');
    if (msg && msg.style.display === 'flex') return 'problem';
    if (document.getElementById('loading').style.display === 'flex') return false;
    return g && g.gpu && (g.gpu.readback ? g.gpu.framesShown : g.engine?.frameNo) >= 1 ? 'ok' : false;
  }, null, { timeout: 180000 }).then(h => h.jsonValue()).catch(() => 'timeout');
  if (state !== 'ok') { console.log('start failed:', state, await p.evaluate(() => document.getElementById('msgDetail').textContent.slice(0, 2000))); console.log(logs.join('\n')); await b.close(); process.exit(1); }
  const t0 = Date.now();
  if (arg('trace')) await b.startTracing(p, { path: arg('trace'), categories: ['blink.user_timing', 'devtools.timeline', 'gpu'] });
  const shots = [];
  await p.exposeFunction('__shot', async name => { const f = arg('out', '/tmp/phys.png').replace(/\.png$/, (name ? '-' + name : '') + '.png'); await p.screenshot({ path: f }); shots.push(f); });
  let result;
  try {
    result = await p.evaluate(async src => {
      const g = window.__game;
      const h = {
        // run n steps of the simulation without drawing
        async run(n) { g.pause(true); await g.engine.simulate(n, g.world); },
        // draw k frames and wait until they are on screen
        async show(k = 2) {
          const count = () => (g.gpu.readback ? g.gpu.framesShown : g.engine.frameNo) || 0;
          const start = count(); g.pause(false);
          await new Promise(r => { const t = setInterval(() => { if (count() >= start + k) { clearInterval(t); r(); } }, 50); });
          g.pause(true);
          if (!g.gpu.readback) await g.gpu.device.queue.onSubmittedWorkDone();
        },
        async shot(name) { await h.show(2); await window.__shot(name || ''); },
        look(x, z, yaw, pitch = 0.3, dist) { g.player.x = x; g.player.z = z; g.player.y = g.map.solidAt(x, z); g.player.vx = g.player.vz = g.player.vy = 0; g.player.onGround = true; g.camera._fx = undefined; g.camera.yaw = yaw; g.camera.pitch = pitch; if (dist) g.camera.dist = dist;
          g.engine.sim.jumpTo(x, z);
          // the eye moves at once too (particles are born round where it looks)
          g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); },
        // the same, and waits until what the simulation reports about that spot has come back (a few steps)
        async stand(x, z, yaw, pitch, dist) { h.look(x, z, yaw, pitch, dist); await h.run(4); await new Promise(r => setTimeout(r, 60)); g.player.y = g.engine.sim.probe[0]; },
        brush(i, o) { const b = g.brushes, k = i * 12; b[k] = o.x; b[k + 1] = o.z; b[k + 2] = o.r || 10; b[k + 3] = o.kind; b[k + 4] = o.dx || 0; b[k + 5] = o.dz || 0; b[k + 6] = o.s || 1; b[k + 7] = o.mode || 0; b[k + 8] = o.x0 === undefined ? o.x : o.x0; b[k + 9] = o.z0 === undefined ? o.z : o.z0; b[k + 10] = o.y || 0; b[k + 11] = o.last === undefined ? 1 : o.last; },
        clearBrushes() { g.brushes.fill(0); },
        // a whole field as plain numbers: 4 per cell, except 'D' (water depth) and 'H' (solid height): 1 per cell
        read: async name => (await g.engine.sim.read(name)).data,
        cell(x, z) { const n = g.map.n; return Math.floor(z / g.map.cell) * n + Math.floor(x / g.map.cell); },
        // sum of one channel over the map times the cell area (a volume, m3)
        volume(arr, ch = 0) { let s = 0; for (let k = ch; k < arr.length; k += 4) s += arr[k]; return s * g.map.cell * g.map.cell; },
      };
      const fn = new Function('g', 'h', 'return (async () => {' + src + '\n})()');
      return await fn(g, h);
    }, body);
  } catch (e) { result = 'TEST THREW: ' + e.message; }
  if (arg('trace')) await b.stopTracing();
  console.log(JSON.stringify(result, null, 1));
  console.log('took', ((Date.now() - t0) / 1000).toFixed(1), 's; shots:', shots.join(' '));
  if (logs.length) console.log(logs.slice(0, 30).join('\n'));
  await b.close();
})();
