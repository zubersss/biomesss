// Runs the quick benchmark headless and prints its report (numbers from here mean nothing; this checks that it works).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 802, height: 319 }, deviceScaleFactor: 1, hasTouch: true })).newPage();
  const logs = [];
  p.on('console', m => { const t = m.text(); if (!/ReadPixels/.test(t)) logs.push('[' + m.type() + '] ' + t.slice(0, 500)); });
  p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await p.goto('http://localhost:8080/' + (process.argv[2] || '?bench=quick&place=lab'));
  const r = await p.waitForFunction(() => window.__benchReport || (document.getElementById('message').style.display === 'flex' && 'PROBLEM: ' + document.getElementById('msgDetail').textContent), null, { timeout: 900000 }).then(h => h.jsonValue()).catch(e => 'timeout ' + e.message);
  console.log(r);
  await p.screenshot({ path: process.argv[3] || '/tmp/bench.png' });
  if (logs.length) console.log(logs.slice(0, 20).join('\n'));
  await b.close();
})();
