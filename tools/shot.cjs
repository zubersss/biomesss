// Opens the game in headless Chromium (software GPU), lets it run, and saves screenshots at the phone's shape.
// Usage: node tools/shot.cjs [--url "?place=test"] [--out file.png] [--frames 3] [--dpr 1] [--eval "js"] [--w 802 --h 319]
const { chromium } = require('playwright');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
(async () => {
  const url = 'http://localhost:8080/' + arg('url', '?place=test');
  const out = arg('out', '/tmp/shot.png');
  const frames = +arg('frames', 3);
  const dpr = +arg('dpr', 1);
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +arg('w', 802), height: +arg('h', 319) }, deviceScaleFactor: dpr, hasTouch: true });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/GPU stall due to ReadPixels/.test(t)) logs.push('[' + m.type() + '] ' + t.slice(0, 600)); });
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto(url);
  const t0 = Date.now();
  const ok = await p.waitForFunction(n => {
    const g = window.__game; const msg = document.getElementById('message');
    if (msg && msg.style.display === 'flex') return 'problem';
    if (document.getElementById('loading').style.display === 'flex') return false;
    return g && g.gpu && (g.gpu.framesShown || 0) >= n ? 'ok' : false;
  }, frames, { timeout: +arg('timeout', 180000) }).then(h => h.jsonValue()).catch(e => 'timeout');
  const pre = arg('eval', '');
  if (pre) { try { console.log('eval:', JSON.stringify(await p.evaluate(pre))); } catch (e) { console.log('eval failed: ' + e.message); } }
  const more = +arg('more', 0);
  if (more) { const start = await p.evaluate(() => window.__game.gpu.framesShown); await p.waitForFunction(n => window.__game.gpu.framesShown >= n, start + more, { timeout: 180000 }).catch(() => {}); }
  await p.screenshot({ path: out });
  const info = await p.evaluate(() => { const g = window.__game; if (!g || !g.engine) return null; const e = g.engine;
    return { frames: e.frameNo, shown: g.gpu.framesShown, render: e.renderW + 'x' + e.renderH, counts: e.counts, js: +g.stat.js.mean(20).toFixed(2), total: +g.stat.total.mean(20).toFixed(1),
      player: [g.player.x, g.player.y, g.player.z].map(v => +v.toFixed(1)), problem: document.getElementById('msgDetail').textContent.slice(0, 1500) }; });
  console.log(ok, 'in', Date.now() - t0, 'ms', JSON.stringify(info));
  if (logs.length) console.log(logs.slice(0, 25).join('\n'));
  await b.close();
})();
