// Runs the whole ten-minute benchmark script in fast motion, without drawing, to check that the route, the
// casts and the report all work from start to end. (It measures nothing: this is a rehearsal of the script.)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 802, height: 319 }, deviceScaleFactor: 1, hasTouch: true })).newPage();
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/ReadPixels/.test(t)) logs.push('[' + m.type() + '] ' + t.slice(0, 400)); });
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:' + (process.env.PORT || 8080) + '/?nogov' + (process.argv[3] || ''));      // e.g. node tools/bench-dry.cjs check "&benchplace=desert"
  await p.waitForFunction(() => window.__game);
  const out = await p.evaluate(async kind => {
    const g = window.__game;
    await g.startBenchmark(kind);
    const e = g.engine, sim = e.sim;
    // no drawing: a frame only counts itself and says the GPU finished at once
    e.frame = function () { this.frameNo++; const no = this.frameNo; Promise.resolve().then(() => this.onGpuDone && this.onGpuDone(no, 5)); };
    sim.probeReady = false;
    g.pacer.stop();
    let vt = performance.now(), frames = 0;
    g.setClock(() => vt);
    const seen = {}, forms = new Set(), places = [];
    let lastSeg = -1, maxKinds = new Set();
    while (!window.__benchReport && frames < 40000) {
      vt += 33.3333; frames++;
      g.pacer.onFrame(vt, 33.3333);
      const bn = g.bench;
      if (bn) {
        if (bn.segIndex !== lastSeg) { lastSeg = bn.segIndex; places.push([bn.script[lastSeg] ? bn.script[lastSeg].name : 'end', Math.round(g.player.x), Math.round(g.player.z), Math.round(bn.elapsed)]); }
        if (g.powers.hint) forms.add(g.powers.hint);
        for (let i = 0; i < 8; i++) if (g.brushes[i * 12 + 3] > 0) maxKinds.add(g.brushes[i * 12 + 3] + ':' + g.brushes[i * 12 + 7]);
      }
      if (frames % 400 === 0) await new Promise(r => setTimeout(r, 0));
    }
    return { frames, forms: [...forms], brushKinds: [...maxKinds].sort(), places, report: window.__benchReport || 'NO REPORT' };
  }, process.argv[2] || 'full');
  console.log('frames', out.frames, '\nforms used:', out.forms.join(', '), '\nbrush kind:mode seen:', out.brushKinds.join(' '));
  console.log('route:'); for (const q of out.places) console.log('  ', q[3] + ' s', q[0], 'player at', q[1], q[2]);
  console.log(out.report);
  console.log(`virtual time: ${(out.frames / 30 / 60).toFixed(2)} min`);
  if ((process.argv[2] || 'full') === 'costs') {
    // the Costs report must hold every part in the ground and 300 m legs, the eight of the heavy leg (under the
    // whole map's storm) and the sharpness sweep, in at most 6 minutes
    const legs = out.report.split('\n-- ').slice(1).filter(b => / everything on: /.test(b.split('\n')[0]));
    const rows = legs.map(b => b.split('\n').slice(1).filter(l => /^  \S.*: \S+ ± /.test(l)).length);
    // (the Jungle weighs its forest's three layers too in the two calm legs: benchscript.js FOREST_PARTS, 48 s more)
    const jungle = /place=jungle/.test(process.argv[3] || '');
    const sweep = /\n-- sharpness, on the ground/.test(out.report), ok = legs.length === 3 && rows.join() === (jungle ? '15,15,8' : '12,12,8') && sweep && out.frames <= (jungle ? 7 : 6) * 60 * 30;
    console.log(`costs check: ${ok ? 'ok' : 'FAILED'} (legs ${legs.length}, parts per leg ${rows.join('/')}, sweep ${sweep ? 'yes' : 'no'}, ${out.frames} frames)`);
  }
  if (logs.length) console.log(logs.slice(0, 20).join('\n'));
  await b.close();
})();
