// The Sword made seen (sword-show, DESIGN.md 8.1-8.3, 8.5): the sword in the figure's hand (realm I) and floating at
// the shoulder (realm II), each swing at its middle in both realms, the realm-II signature at -0.2, 0 and 0.3 s, the
// sword light (a One Line slash, the Heaven Splitter's phantom blade, the Crescent's white arc, the Leveller's gold arc,
// ring and sparks, Ten-Thousand Swords, a portal cut in two), the rift with its seam (from two headings: the band
// follows the line) and the time cut's grey half and sheet. The Sword here is a plain object with the fields of
// sword-common.txt section 2, driven by hand (until sword-core lands), and every frame is drawn by hand (no frame
// loop: nothing else writes the Sword's fields). Returns the counts and the sword light's bytes per view.
// node tools/phys.cjs tools/tests/sword-show.js --url "?place=prairie&nogov&nofolk&views=idle1,idle2" --out shots/ss.png --w 1204 --h 540
// (?views=: any of the names below; none: all of them, which takes a long while in software)
const prm = new URLSearchParams(location.search), only = (prm.get('views') || '').split(',').filter(Boolean);
const E = g.engine, st = g.map.meta.start, yaw0 = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const sw = g.world.sword && g.world.sword.pose ? g.world.sword : {
  clock: 0, realm: 1, ability: 0, active: true, warm: 0, records: new Float32Array(512 * 16), count: 0, gen: 0, mitre: new Float32Array(1024),
  events: new Float32Array(16 * 24), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity, fx: new Float32Array(64 * 16), nFx: 0,
  pose: new Float32Array([1, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]), cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2) };
g.world.sword = sw; g.powers.sword = sw;
g.pause(true); await new Promise(r => setTimeout(r, 300));
const pl = g.player, out = {};
const frame = async (n = 1) => { for (let i = 0; i < n; i++) { g.scene.dt = 1 / 30; E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); } };
// the view: the player at the start, the eye behind at yaw, the figure turned by `turn` (a side view of the swing)
let yaw = yaw0;
const view = (y, pitch, dist, turn = 0, x = st[0], z = st[1]) => {
  yaw = y; h.look(x, z, y, pitch, dist); pl.yaw = y + turn;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, pl, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
};
const fwd = () => [Math.sin(yaw), -Math.cos(yaw)], right = () => [Math.cos(yaw), Math.sin(yaw)];
const ahead = (d, side = 0) => { const f = fwd(), r = right(), x = pl.x + f[0] * d + r[0] * side, z = pl.z + f[1] * d + r[1] * side; return [x, g.map.solidAt(x, z), z]; };
const clear = () => { sw.nFx = 0; sw.fx.fill(0); sw.post.set([1, 0, 0, 0, 0, 0, 0, 0]); sw.pose.set([1, 0, 0, 1]); sw.nStamps = 0; if (g.scene.fx) g.scene.fx.flash = 0; };
const fx = (kind, age, realm, width, p0, p1 = [0, 0, 0], p2 = [0, 0, 0], seed = 0.3) => {
  const o = sw.nFx++ * 16, f = sw.fx; f[o] = kind; f[o + 1] = age; f[o + 2] = realm; f[o + 3] = width;
  f[o + 4] = p0[0]; f[o + 5] = p0[1]; f[o + 6] = p0[2]; f[o + 8] = p1[0]; f[o + 9] = p1[1]; f[o + 10] = p1[2]; f[o + 12] = p2[0]; f[o + 13] = p2[1]; f[o + 14] = p2[2]; f[o + 15] = seed;
};
const FX_SLASH = 0, FX_PHANTOM = 1, FX_RING = 2, FX_FLYING = 3, FX_RIFT = 4, FX_TIME = 5, FX_HALFRIM = 6, FX_SPARKS = 8, FX_ARC = 9;
const shot = async name => { await window.__shot(name); out[name] = { draws: E.counts.draws, tris: E.counts.tris, light: E.swordfx.count, bytes: E.swordfx.bytes }; };
// a swing: the phase run up to `mid` over 6 frames (so the tip's trail shows its arc), then the picture
const swing = async (realm, kind, mid, from = mid - 0.2) => {
  sw.realm = realm;
  for (let k = 0; k <= 6; k++) { sw.pose.set([1, from + (mid - from) * k / 6, kind, realm]); await frame(1); }
};
const V = {
  async idle1() { clear(); view(yaw0, 0.15, 4.5, 1.2); sw.pose.set([1, 0, 0, 1]); await frame(4); await shot('idle1'); },
  async idle2() { clear(); view(yaw0, 0.15, 4.5, 1.2); sw.pose.set([1, 0, 0, 2]); await frame(4); await shot('idle2'); },
  async swings1() {
    clear(); view(yaw0, 0.15, 4.8, 1.3);
    for (const [k, mid] of [[1, 0.5], [2, 0.5], [3, 0.5], [4, 0.5], [5, 0.5], [6, 0.3], [7, 0.5]]) { await swing(1, k, mid); await shot('r1-swing' + k); }
  },
  async swings2() {
    clear(); view(yaw0, 0.15, 5.2, 1.3);
    for (const [k, mid] of [[1, 0.5], [2, 0.5], [3, 0.5], [7, 0.5], [9, 0.6], [10, 0.45], [10, 0.85]]) { await swing(2, k, mid, k === 10 && mid > 0.6 ? 0.6 : mid - 0.2); await shot('r2-swing' + k + (k === 10 && mid > 0.6 ? 'b' : '')); }
  },
  async oneline() {
    clear(); view(yaw0, 0.2, 5, 0.25);
    const a = ahead(2, -4), b = ahead(12, 6); a[1] += 1.2; b[1] += 0.2;
    fx(FX_SLASH, 0.18, 1, 0.3, a, b);
    await swing(1, 1, 0.55); await shot('oneline');
  },
  // the realm-II signature on a Heaven Splitter (the super chop): intent, strike, return
  async signature() {
    clear(); view(yaw0, 0.12, 6, 0.4);
    const a = ahead(30, -60), b = ahead(150, 200); a[1] += 1; b[1] += 1;
    sw.post.set([0.55, 0.25, 0, 0, 0, 0, 0, 0]); await swing(2, 1, 0.17, 0.0); await shot('sig-m0.2');
    sw.post.set([1, 0, 0, 0, 0, 0, 0, 0]); if (g.scene.fx) g.scene.fx.flash = 0.8;
    sw.nFx = 0; fx(FX_PHANTOM, 0.45, 2, 2.5, a, b); fx(FX_SLASH, 0.05, 2, 1.5, a, b); await swing(2, 1, 0.5, 0.4); await shot('sig-0');
    if (g.scene.fx) g.scene.fx.flash = 0;
    sw.nFx = 0; fx(FX_PHANTOM, 0.9, 2, 0, a, b); fx(FX_SLASH, 0.55, 2, 1.5, a, b); await swing(2, 1, 0.75, 0.6); await shot('sig-0.3');
  },
  async phantom() {
    clear(); view(yaw0, 0.05, 7, 0.4);
    const a = ahead(40, -150), b = ahead(250, 450); a[1] += 1; b[1] += 1;
    fx(FX_PHANTOM, 0.42, 2, 0, a, b); fx(FX_SLASH, 0.3, 2, 1.5, a, b);
    await swing(2, 1, 0.45); await shot('phantom');
  },
  async arcs() {
    clear(); view(yaw0, 0.35, 7, 0.2);
    const c = [pl.x, pl.y + 1.1, pl.z], b0 = Math.atan2(fwd()[1], fwd()[0]);
    fx(FX_ARC, 0.32, 1, 0.5, c, [8, b0 - 1.4, 2.8], [0.5, 0, 0]);
    await swing(1, 2, 0.55); await shot('crescent');
    clear(); view(yaw0, 1.0, 30, 0.2);
    const c2 = [pl.x, pl.y + 12, pl.z];
    fx(FX_ARC, 0.5, 2, 3, c2, [30, b0 - 2.2, 4.4], [3, 0, 0]);
    fx(FX_RING, 0.45, 2, 1.5, [pl.x, pl.y + 12, pl.z], [30, 0, 0]);
    const f = fwd(), r = right();
    fx(FX_SPARKS, 0.3, 2, 3, [pl.x + f[0] * 30 - r[0] * 20, pl.y + 12, pl.z + f[1] * 30 - r[1] * 20], [pl.x + f[0] * 30 + r[0] * 20, pl.y + 12, pl.z + f[1] * 30 + r[1] * 20], [0, 0, 0], 0.7);
    await swing(2, 2, 0.55); await shot('leveller');
  },
  // twelve gold swords in a turning ring 12 m round a point that runs across 40 m ahead
  async swords() {
    clear(); view(yaw0, 0.1, 8, 0.2);
    for (let k = 0; k <= 12; k++) {
      sw.nFx = 0;
      const c = ahead(28, -20 + k * 2.5), t = k / 30 * 1.5 * Math.PI * 2;
      for (let i = 0; i < 12; i++) {
        const a = t + i / 12 * Math.PI * 2, x = c[0] + Math.cos(a) * 12, z = c[2] + Math.sin(a) * 12, y = g.map.solidAt(x, z) + 7;
        fx(FX_FLYING, 0.5, 2, 0, [x, y, z], [x, y - 2, z + 0.01]);
      }
      sw.pose.set([1, 0.5, 7, 2]); await frame(1);
    }
    await shot('swords');
  },
  // the rift across the view 50 m ahead, 120 m long, its seam shearing the picture in its band; then the eye turned
  async rift() {
    for (const [name, dy] of [['rift', 0], ['rift-turned', 0.45]]) {
      clear(); view(yaw0, 0.1, 6, 0.3);
      const a = ahead(50, -60), b = ahead(50, 60), y = ahead(50)[1];
      fx(FX_RIFT, 0.2, 2, 5, [a[0], y, a[2]], [b[0], y, b[2]], [0, 40, 0]);
      sw.post.set([1, 0, a[0], a[2], b[0], b[2], 0.02, y]);
      if (dy) { g.camera.yaw += dy; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, pl, innerWidth / innerHeight, (p, q) => g.map.solidAt(p, q)); }
      await swing(2, 9, 0.6); await shot(name);
    }
  },
  async time() {
    clear(); view(yaw0, 0.12, 6, 0.3);
    const a = ahead(30, -80), b = ahead(30, 80), y = ahead(30)[1];
    fx(FX_TIME, 0.25, 2, 0, [a[0], y, a[2]], [b[0], y, b[2]]);
    sw.post.set([1, 0.65, a[0], a[2], b[0], b[2], 0, y]);
    await swing(2, 10, 0.45); await shot('time');
    g.camera.yaw += 0.6; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, pl, innerWidth / innerHeight, (p, q) => g.map.solidAt(p, q));
    await frame(2); await shot('time-turned');
  },
  // a portal cut in two along the view: its halves slide apart along the cut and fold shut
  async portal() {
    clear(); view(yaw0, 0.25, 6, 0.3);
    // (as sword-core writes them: p1 - p0 the unit way off the cut, the cut's normal; p2 the radius and the cut's way)
    const c = ahead(14), f = fwd(), r = right();
    fx(FX_HALFRIM, 0.35, 1, 0.5, c, [c[0] + r[0], c[1], c[2] + r[1]], [5, f[0], f[1]], 1);
    fx(FX_HALFRIM, 0.35, 1, 0.5, c, [c[0] - r[0], c[1], c[2] - r[1]], [5, f[0], f[1]], 0);
    const a = ahead(6), b = ahead(24); a[1] += 1; b[1] += 1; fx(FX_SLASH, 0.3, 1, 0.3, a, b);
    await swing(1, 1, 0.6); await shot('portal');
  },
  // the costs: the GPU's own stopwatch on the picture and the post pass ('to screen'), alternating rounds of ?n frames
  // (default 16): no Sword at all; the Sword idle (sword in the hand, no light); a rift's seam with the grey; and
  // twenty instances of light with the seam. And the counts of each (passes, draws: idle must add none).
  async cost() {
    const T = E.timer, names = T ? T.names || [] : [], iP = names.indexOf('pass: picture'), iF = names.indexOf('pass: to screen');
    const n = +(prm.get('n') || 16), rounds = +(prm.get('rounds') || 3), acc = {};
    view(yaw0, 0.15, 6, 0.3);
    const a = ahead(50, -60), b = ahead(50, 60), y = (a[1] + b[1]) / 2;
    const setups = {
      none() { g.world.sword = undefined; },
      idle() { g.world.sword = sw; clear(); },
      seam() { g.world.sword = sw; clear(); sw.post.set([0.8, 0.65, a[0], a[2], b[0], b[2], 0.02, y]); },
      light() {
        g.world.sword = sw; clear(); sw.post.set([1, 0, a[0], a[2], b[0], b[2], 0.02, y]);
        for (let k = 0; k < 20; k++) fx(k % 10 === 7 ? 0 : k % 10, 0.3, 2, 1, ahead(20 + k, -10), ahead(40 + k, 10), [5, 30, 0], k / 20);
      },
    };
    const onR = T ? T.onResult : null;
    for (let r = 0; r < rounds; r++) for (const [name, set] of Object.entries(setups)) {
      set(); await frame(3);
      const c = acc[name] ??= { pic: 0, post: 0, k: 0, passes: 0, draws: 0 };
      if (T) T.onResult = (f, ms) => { c.pic += ms[iP] || 0; c.post += ms[iF] || 0; c.k++; };
      await frame(n); await new Promise(r2 => setTimeout(r2, 300));
      if (T) T.onResult = onR;
      c.passes = E.counts.passes; c.draws = E.counts.draws;
    }
    g.world.sword = sw;
    out.cost = Object.fromEntries(Object.entries(acc).map(([k, c]) => [k, { picture: +(c.pic / Math.max(c.k, 1)).toFixed(3), post: +(c.post / Math.max(c.k, 1)).toFixed(4), frames: c.k, passes: c.passes, draws: c.draws }]));
    out.cost.timer = !!T;
  },
  // with no Sword object at all: the counts (the picture is still-ab's to compare)
  async none() { clear(); g.world.sword = undefined; view(yaw0, 0.15, 4.5, 1.2); await frame(3); await shot('none'); g.world.sword = sw; },
};
for (const [name, fn] of Object.entries(V)) { if (only.length && !only.includes(name)) continue; await fn(); }
clear();
return out;
