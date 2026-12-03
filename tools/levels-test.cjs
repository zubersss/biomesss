// Runs the game at awkward page sizes (odd widths and heights, like the phone's 2809-pixel canvas) and steps through
// every level of every quality knob, drawing a few frames at each. Any graphics error fails the test.
// The software test browser has an even-sized page by default, which is how a one-pixel overshoot got to the phone.
// Usage: node tools/levels-test.cjs [place]      (place: lab, the default, or prairie, desert, snow, test)
const { chromium } = require('playwright');
const place = process.argv[2] || 'lab';
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  const sizes = [[749, 298], [751, 299], [802, 319], [397, 211]];
  for (const [w, h] of place === 'lab' ? sizes : sizes.slice(1, 3)) {      // (a heavy place: two sizes, odd and even)
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true })).newPage();
    const warnings = [];
    p.on('console', m => { const t = m.text(); if (m.type() !== 'log' && !/ReadPixels/.test(t)) warnings.push(t.slice(0, 300)); });
    p.on('pageerror', e => warnings.push('pageerror ' + e.message));
    await p.goto('http://localhost:' + (process.env.PORT || 8080) + '/?place=' + place + '&nogov');
    await p.waitForFunction(() => window.__game && window.__game.gpu && (window.__game.gpu.framesShown || 0) >= 2, null, { timeout: 120000 }).catch(() => {});
    const res = await p.evaluate(async () => {
      if (!window.__game.governor) return ['ERROR the game did not start'];
      const g = window.__game, gov = g.governor, out = [];
      const frames = async n => { const f0 = g.gpu.framesShown || 0; const t0 = performance.now(); while ((g.gpu.framesShown || 0) < f0 + n && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 50)); };
      const problem = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 300) : '';
      for (const k of gov.knobs) for (let l = 0; l < k.levels; l++) {
        gov.force(k.name, l); await frames(k.name === 'simulation' ? 10 : 3);
        const e = g.engine; out.push(`${k.name} ${l}: picture ${e.renderW}x${e.renderH} of ${e.cw}x${e.ch}` + (problem() ? ' ERROR ' + problem() : ''));
        if (problem()) return out;
      }
      for (const k of gov.knobs) gov.force(k.name, 0);
      g.engine.loadUnits = 3; await frames(3); g.engine.loadUnits = 0;
      out.push('load units: ' + (problem() ? 'ERROR ' + problem() : 'ok'));
      return out;
    });
    const errs = res.filter(l => l.includes('ERROR')).concat(warnings);
    console.log(`${place} ${w}x${h}: ${errs.length ? 'FAIL' : 'ok'}  (${res.length} settings tried; full size ${res[0]})`);
    for (const e of errs.slice(0, 4)) console.log('   ' + e);
    bad += errs.length;
    await p.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
