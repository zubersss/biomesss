// Layout check at a phone's shape: start screen and in-game pictures, and where the controls sit (the test server on 8080).
// node tools/tests/phone-layout.cjs <name> <w> <h> <ios 0|1> <safe area "l,t,r,b"> [query]     pictures: $OUT/<name>-start.png, -game.png (OUT defaults to /tmp)
//   the iPhone 18 Pro:  iphone 874 402 1 "62,0,62,21"     the Samsung S23 Ultra:  samsung 823 384 0 "40,0,0,0" (its safe area must read 0: only html.ios keeps one)
// (the iPhone is played by an iPhone's user agent and a safe area set through the debugger; it is still Chromium, not Safari)
const { chromium } = require('playwright');
const [name, w, h, ios, ins, query] = process.argv.slice(2);
const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...(+ios ? { userAgent: UA_IOS } : {}) });
  const p = await ctx.newPage();
  const logs = []; p.on('console', m => logs.push('[' + m.type() + '] ' + m.text().slice(0, 300))); p.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  const [l, t, r, bo] = ins.split(',').map(Number);
  let how = 'cdp';
  try { const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: t, left: l, bottom: bo, right: r } }); }
  catch (e) { how = 'css (' + e.message.slice(0, 60) + ')'; }
  if (+ios) await p.addInitScript(() => { Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }); });
  await p.goto('http://localhost:8080/?fs=1' + (query || ''));
  if (how !== 'cdp' && (l || t || r || bo)) await p.addStyleTag({ content: `:root.ios { --sal: ${l}px !important; --sat: ${t}px !important; --sar: ${r}px !important; --sab: ${bo}px !important; }` });
  await p.waitForFunction(() => window.__game);
  await p.waitForTimeout(400);
  const out = `${process.env.OUT || '/tmp'}/${name}`;
  await p.screenshot({ path: out + '-start.png' });
  const start = await p.evaluate(() => { const c = getComputedStyle(document.getElementById('safe')); const tip = document.getElementById('fsTip'); return { ios: document.documentElement.classList.contains('ios'), safe: [c.paddingLeft, c.paddingTop, c.paddingRight, c.paddingBottom].join(' '), tip: tip.style.display, tipText: tip.textContent.slice(0, 80), startPad: getComputedStyle(document.getElementById('start')).padding, scrollable: (e => e.scrollHeight - e.clientHeight)(document.getElementById('start')) }; });
  // the iPhone's Safari (html.swipe): the page scrolls a little, the tip shows until it has been swiped up, and the game's layers stay put
  const swipe = await p.evaluate(async () => {
    const d = document.documentElement, tip = () => document.getElementById('fsTip').style.display + ' "' + document.getElementById('fsTip').textContent + '"';
    const o = { swipe: d.classList.contains('swipe'), canScroll: d.scrollHeight - innerHeight, htmlPosition: getComputedStyle(d).position, tipBefore: tip() };
    window.scrollTo(0, 150); await new Promise(r => setTimeout(r, 300));
    o.scrolledTo = Math.round(scrollY); o.tipAfter = tip(); o.startTop = Math.round(document.getElementById('start').getBoundingClientRect().top);
    return o;
  });
  await p.screenshot({ path: out + '-swiped.png' });
  await p.evaluate(() => window.__game.play('prairie'));
  await p.waitForFunction(() => { const g = window.__game; return g && g.gpu && (g.gpu.framesShown || 0) >= 1; }, null, { timeout: 180000 });
  await p.evaluate(() => { window.__game.pause(false); window.dispatchEvent(new Event('resize')); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '-game.png' });
  const game = await p.evaluate(() => { const g = window.__game, T = g.touch; const r = id => { const e = document.getElementById(id).getBoundingClientRect(); return [Math.round(e.left), Math.round(e.top), Math.round(e.right), Math.round(e.bottom)]; };
    return { W: innerWidth, H: innerHeight, safe: T && T.safe, s: T && +T.s.toFixed(3), buttons: T && T.buttons.map(q => q.kind + ':' + Math.round(q.cx - q.r) + ',' + Math.round(q.cy - q.r) + '-' + Math.round(q.cx + q.r) + ',' + Math.round(q.cy + q.r)).join('  '), size: T && Object.values(T.size).map(Math.round).join(','), menuBtn: r('menuBtn'), ver: r('ver'), canvas: g.engine.cw + 'x' + g.engine.ch, errors: g.gpu.errors }; });
  console.log(JSON.stringify({ name, how, start, swipe, game }, null, 1));
  const bad = logs.filter(x => /error/i.test(x)); if (bad.length) console.log(bad.slice(0, 10).join('\n'));
  await b.close();
})();
