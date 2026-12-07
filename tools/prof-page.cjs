// Where the page's own time goes (its JavaScript, on the main thread), in a scene a test script sets up: the
// browser's CPU profiler runs while the game draws ?frames frames, and the functions are listed by the time spent in
// them (self) and under them (total).
// node tools/prof-page.cjs tools/tests/heavy-setup.js --port 8098 --url "?place=prairie&nogov" [--frames 12] [--top 40]
const { chromium } = require('playwright');
const fs = require('fs');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
(async () => {
  const body = fs.readFileSync(process.argv[2], 'utf8');
  const frames = +arg('frames', 12), top = +arg('top', 40);
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +arg('w', 640), height: +arg('h', 288) }, deviceScaleFactor: 1, hasTouch: true });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', m => logs.push('[' + m.type() + '] ' + m.text().slice(0, 300)));
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:' + arg('port', '8080') + '/' + arg('url', '?place=test&nogov'));
  await p.waitForFunction(() => { const g = window.__game; return g && g.gpu && (g.gpu.framesShown || 0) >= 1; }, null, { timeout: 600000, polling: 500 });
  const setup = await p.evaluate(async src => {
    const g = window.__game;
    const h = {
      async run(n) { g.pause(true); await g.engine.simulate(n, g.world); },
      async show(k = 2) { g.pause(false); const start = g.gpu.framesShown || 0; await new Promise(r => { const t = setInterval(() => { if ((g.gpu.framesShown || 0) >= start + k) { clearInterval(t); r(); } }, 50); }); g.pause(true); },
      look(x, z, yaw, pitch = 0.3) { g.player.x = x; g.player.z = z; g.player.y = g.map.solidAt(x, z); g.player.vx = g.player.vz = g.player.vy = 0; g.player.onGround = true; g.camera._fx = undefined; g.camera.yaw = yaw; g.camera.pitch = pitch; g.engine.sim.jumpTo(x, z); },
    };
    return await new Function('g', 'h', 'return (async () => {' + src + '\n})()')(g, h);
  }, body);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await p.evaluate(async k => { const g = window.__game; g.pause(false); const s = g.gpu.framesShown || 0; await new Promise(r => { const t = setInterval(() => { if ((g.gpu.framesShown || 0) >= s + k) { clearInterval(t); r(); } }, 20); }); g.pause(true); }, frames);
  const { profile } = await cdp.send('Profiler.stop');
  // self time per node, then per function (name + file + line); total time through the call tree
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const dt = profile.timeDeltas, samples = profile.samples, self = new Map();
  for (let i = 0; i < samples.length; i++) self.set(samples[i], (self.get(samples[i]) || 0) + (dt[i] || 0));
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const key = n => { const f = n.callFrame; return `${f.functionName || '(anon)'} ${(f.url || '').split('/').pop()}:${f.lineNumber + 1}`; };
  const fSelf = new Map(), fTotal = new Map();
  for (const [id, t] of self) {
    const n = byId.get(id); fSelf.set(key(n), (fSelf.get(key(n)) || 0) + t);
    const seen = new Set(); let cur = id;
    while (cur !== undefined) { const k = key(byId.get(cur)); if (!seen.has(k)) { seen.add(k); fTotal.set(k, (fTotal.get(k) || 0) + t); } cur = parent.get(cur); }
  }
  const ms = t => (t / 1000 / frames).toFixed(3);
  const idle = [...fSelf].filter(([k]) => /^\((idle|program|garbage collector)\)/.test(k)).map(([k, t]) => `${k} ${ms(t)}`);
  console.log(JSON.stringify(setup));
  console.log(`per frame (ms), over ${frames} frames; ${idle.join(', ')}`);
  console.log('-- self --');
  for (const [k, t] of [...fSelf].filter(([k]) => !/^\(/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(ms(t).padStart(8), k);
  console.log('-- total --');
  for (const [k, t] of [...fTotal].filter(([k]) => !/^\(/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(ms(t).padStart(8), k);
  if (logs.some(l => /error/i.test(l))) console.log(logs.filter(l => /error/i.test(l)).slice(0, 10).join('\n'));
  await b.close();
})();
