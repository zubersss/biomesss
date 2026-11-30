// Runs the probe page in headless Chromium (software GPU) and prints its report. Usage: node tools/probe-test.cjs [quick|full]
const { chromium } = require('playwright');
(async () => {
  const quick = process.argv[2] !== 'full';
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 802, height: 319 }, deviceScaleFactor: quick ? 1 : 3.5 });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console.' + m.type() + '] ' + m.text().slice(0, 400)); });
  p.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await p.goto('http://localhost:8080/probe/?auto' + (quick ? '&quick' : ''));
  await p.waitForFunction(() => window.__probeDone === true, null, { timeout: 600000 });
  console.log(await p.evaluate(() => document.getElementById('out').value));
  await p.screenshot({ path: process.env.SHOT || '/tmp/probe.png' });
  await b.close();
})();
