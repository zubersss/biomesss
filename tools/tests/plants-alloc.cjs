// Bytes the page allocates per frame (garbage the phone's collector must clear), by V8's sampling heap profiler over
// a run of frames of the live game, with the functions that allocate most. Standing at the start (or ?at=), or
// flying at --height metres.
// (frames are first run --warm times unmeasured, so that the code is compiled as it is in a long game)
// node tools/tests/plants-alloc.cjs [--url "?place=prairie&nogov"] [--frames 300] [--warm 60] [--height 0] [--port 8080] [--top 15]
const { chromium } = require('playwright');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +arg('w', 1204), height: +arg('h', 540) }, hasTouch: true });
  const p = await ctx.newPage();
  const logs = []; p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:' + arg('port', '8080') + '/' + arg('url', '?place=prairie&nogov'));
  const ok = await p.waitForFunction(() => { const g = window.__game; return document.getElementById('loading').style.display !== 'flex' && g && g.gpu && (g.gpu.framesShown || 0) >= 1; }, null, { timeout: 240000 }).then(() => true).catch(() => false);
  if (!ok) { console.log('start failed'); console.log(logs.join('\n')); await b.close(); process.exit(1); }
  const height = +arg('height', 0), frames = +arg('frames', 300);
  // stand (or hover) still, the game running: the frames drawn are what is measured
  await p.evaluate(async ([H, W]) => {
    const g = window.__game;
    if (H > 0) { g.player.y = g.map.solidAt(g.player.x, g.player.z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
    g.pause(false);
    const f0 = g.engine.frameNo; await new Promise(r => { const t = setInterval(() => { if (g.engine.frameNo >= f0 + W) { clearInterval(t); r(); } }, 20); });
  }, [height, +arg('warm', 60)]);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  const f0 = await p.evaluate(() => window.__game.engine.frameNo);
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: +arg('interval', 2048), includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await p.evaluate(async n => { const g = window.__game, f0 = g.engine.frameNo; await new Promise(r => { const t = setInterval(() => { if (g.engine.frameNo >= f0 + n) { clearInterval(t); r(); } }, 10); }); }, frames);
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  const f1 = await p.evaluate(() => window.__game.engine.frameNo);
  const n = Math.max(1, f1 - f0);
  // self bytes per function (name and place), summed over the tree
  const by = new Map(); let total = 0;
  const walk = node => {
    const cf = node.callFrame, key = `${cf.functionName || '(anon)'} ${(cf.url || '').split('/').pop()}:${cf.lineNumber + 1}`;
    by.set(key, (by.get(key) || 0) + node.selfSize); total += node.selfSize;
    for (const c of node.children) walk(c);
  };
  walk(profile.head);
  const top = [...by.entries()].sort((a, c) => c[1] - a[1]).slice(0, +arg('top', 15));
  console.log(JSON.stringify({ frames: n, bytesPerFrame: Math.round(total / n), kBPerFrame: +(total / n / 1024).toFixed(1),
    top: top.map(([k, v]) => `${(v / n / 1024).toFixed(1)} kB  ${k}`) }, null, 1));
  if (logs.length) console.log(logs.join('\n'));
  await b.close();
})();
