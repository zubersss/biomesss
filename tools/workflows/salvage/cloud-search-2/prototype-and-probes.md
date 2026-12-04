# cloud-search-2: the session's prototype edits and probe scripts, recovered verbatim

Recovered by the salvage from the stopped session's transcript (2026-12-04). These are the commands the session itself ran, in time order, copied exactly as it sent them. They built a scratch copy of the game (a copy of src/ at commit 690c639, kept outside the repository at /tmp/claude-0/s/542532690382/scratchpad/proto in the session's own container) and the probes that drew and measured it. That container is gone: none of these paths exist any more, and nothing here has been re-run by the salvage. The variants were switched by a URL word (`&cv=clamp,clip,fine,dmip,shape,count,box9`). Note: the `clamp` variant is the mean ± 1.5 standard deviations box of nine samples, the form the session later found is patented (US 10,116,916 / 10,362,289); `box9` is the plain least-and-greatest box it meant to use instead, coded at 03:21 but never measured to completion. Results are not included here (see REPORT.md section 6 and the salvage notes there). The scratch copy was made at 02:25 by copying src/, site/, tools/ and package.json; every edit made to it afterwards, and every probe and measuring script, is below. The first block (gs.py) is the session's GitHub search script, kept because it holds the first batch of its search queries (the later batches were run the same way and are not all listed here).


## 2026-12-04T02:10:18Z: Run the first batch of public repository searches for cloud renderers

````bash
mkdir -p /tmp/claude-0/s/542532690382/scratchpad/search && cd /tmp/claude-0/s/542532690382/scratchpad/search && cat > ../gs.py <<'EOF'
import sys, json, urllib.request, urllib.parse, time, os, ssl
# public repository search; results appended to a JSON-lines file, keyed by full_name
out = sys.argv[1]
queries = sys.argv[2:]
seen = {}
if os.path.exists(out):
    for line in open(out):
        r = json.loads(line); seen[r['full_name']] = r
ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
proxy = urllib.request.ProxyHandler({'https': os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')})
op = urllib.request.build_opener(proxy, urllib.request.HTTPSHandler(context=ctx))
for q in queries:
    url = 'https://api.github.com/search/repositories?' + urllib.parse.urlencode({'q': q, 'per_page': 30, 'sort': 'stars', 'order': 'desc'})
    for attempt in range(3):
        try:
            d = json.load(op.open(urllib.request.Request(url, headers={'User-Agent': 'research-client', 'Accept': 'application/vnd.github+json'}), timeout=40))
            break
        except Exception as e:
            d = {'items': [], 'err': str(e)}; time.sleep(8)
    n = 0
    for r in d.get('items', []):
        k = r['full_name']
        rec = {'full_name': k, 'stars': r['stargazers_count'], 'pushed': r['pushed_at'][:10], 'created': r['created_at'][:10], 'license': (r.get('license') or {}).get('spdx_id'), 'lang': r.get('language'), 'desc': (r.get('description') or '')[:160], 'fork': r.get('fork'), 'archived': r.get('archived'), 'q': [q], 'topics': r.get('topics', [])[:8], 'size': r.get('size')}
        if k in seen: seen[k]['q'] = sorted(set(seen[k]['q'] + [q]))
        else: seen[k] = rec; n += 1
    print(f"{q!r}: total {d.get('total_count')} new {n} {d.get('err','')}")
    time.sleep(2.3)
with open(out, 'w') as f:
    for r in seen.values(): f.write(json.dumps(r) + '\n')
EOF
python3 -I ../gs.py repos.jsonl "volumetric clouds" "volumetric clouds wgsl" "volumetric clouds webgl" "volumetric clouds mobile" "clouds shader stylized" "stylized clouds" "cloud shader godot" "volumetric clouds godot" "volumetric clouds unity mobile" "clouds raymarching glsl" "nubis clouds" "horizon zero dawn clouds" "cloud impostor" "cloud billboard particles" "skybox clouds procedural shader" "procedural sky clouds shader" 2>&1 | tail -20
````


## 2026-12-04T02:24:29Z: Simulate the history clamp at a cloud rim under several rules

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && cat > clampsim.mjs <<'EOF'
// A still view; one history pixel at a cloud rim where the true cover is p. Each frame the march gives fresh,
// nearly binary samples (cloud or sky) around it. The game's rule (clouds.js CLOUD_RESOLVE): history clamped to the
// min/max of the 4 nearest march samples (pad 35 % of the range + 0.004), then blended: own pixel (every 4th frame)
// at max(0.18, 1/(n+1)), the others at 0.03 toward the smooth read.
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function run(p, mode, soft) {
  // soft: the source's own spread: 0 = binary samples; else samples are p +- soft (uniform), clamped
  const samp = () => soft ? Math.min(1, Math.max(0, p + (rnd() * 2 - 1) * soft)) : (rnd() < p ? 1 : 0);
  let h = p, n = 8, s = 0, s2 = 0, N = 0, flips = 0, last = h;
  const wx = 0.25, wy = 0.75;
  for (let f = 0; f < 200000; f++) {
    const own = (f & 3) === 0;
    const a = [samp(), samp(), samp(), samp()];
    const cur = own ? a[0] : (a[0] * (1 - wx) + a[1] * wx) * (1 - wy) + (a[2] * (1 - wx) + a[3] * wx) * wy;
    let lo, hi;
    if (mode === 'minmax4') { lo = Math.min(...a); hi = Math.max(...a); const pad = (hi - lo) * 0.35 + 0.004; lo -= pad; hi += pad; }
    else if (mode === 'var9' || mode === 'var9slow') { const b = a.concat([samp(), samp(), samp(), samp(), samp()]); const m = b.reduce((x, y) => x + y) / 9; const v = Math.sqrt(b.reduce((x, y) => x + (y - m) * (y - m), 0) / 9); lo = m - 1.5 * v - 0.03; hi = m + 1.5 * v + 0.03; }
    else { lo = -9; hi = 9; }
    h = Math.min(hi, Math.max(lo, h));
    const kOwn = mode === 'var9slow' || mode === 'noneslow' ? 0.08 : 0.18;
    const k = own ? Math.max(kOwn, 1 / (n + 1)) : 0.03;
    h = h + (cur - h) * k;
    if (f > 1000) { s += h; s2 += h * h; N++; if (Math.abs(h - last) > 0.25) flips++; }
    last = h;
  }
  const m = s / N; return { mean: m.toFixed(3), sd: Math.sqrt(s2 / N - m * m).toFixed(3), jumps: (flips / N * 100).toFixed(1) + '%' };
}
for (const p of [0.05, 0.2, 0.5, 0.8]) {
  console.log('true cover', p);
  for (const [mode, soft, name] of [['minmax4', 0, 'today: min/max of 4'], ['none', 0, 'no clamp'], ['var9', 0, 'mean +-1.5 sd of 9'], ['var9slow', 0, 'mean +-1.5 sd of 9, own 0.08'], ['minmax4', 0.2, 'today, soft source (+-0.2)'], ['var9slow', 0.2, 'var 9 + own 0.08, soft source']])
    console.log('  ', name.padEnd(34), JSON.stringify(run(p, mode, soft)));
}
EOF
node clampsim.mjs
````


## 2026-12-04T02:25:14Z: Make a scratch copy of the game for trying cures off the repository

````bash
mkdir -p /tmp/claude-0/s/542532690382/scratchpad/proto && cd /home/user/biomesss && cp -r src site tools package.json /tmp/claude-0/s/542532690382/scratchpad/proto/ && ln -s /home/user/biomesss/node_modules /tmp/claude-0/s/542532690382/scratchpad/proto/node_modules && sed -n 30,60p tools/build.mjs | cut -c1-220 && du -sh /tmp/claude-0/s/542532690382/scratchpad/proto
````


## 2026-12-04T02:25:22Z: Prepare the scratch copy's build and check for picture tools

````bash
python3 -I -c "import PIL, numpy; print(PIL.__version__, numpy.__version__)" 2>&1; cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
import re
p='tools/build.mjs'; s=open(p).read()
s=s.replace("const count = +sh('git rev-list --count HEAD');","const count = 999;").replace("const dirty = sh('git status --porcelain -- src site tools').length > 0;","const dirty = false;").replace("sha: sh('git rev-parse --short HEAD') + (dirty ? '+' : ''),","sha: 'proto',")
open(p,'w').write(s)
EOF
grep -n "count =\|dirty =\|sha:" tools/build.mjs | head; tail -2 /tmp/claude-0/s/542532690382/scratchpad/shots/desert.log; ls /tmp/claude-0/s/542532690382/scratchpad/shots/
````


## 2026-12-04T02:25:35Z: Write a scratch probe that takes two still pictures of the desert sky

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && cat > sky-probe.js <<'EOF'
// (scratch test, not part of the game) the desert sky as in the owner's picture: toward the sun's side, from the
// ground; two pictures four frames apart of the same still view, for the grain that changes from frame to frame.
const prm = new URLSearchParams(location.search);
const frames = +(prm.get('frames') || 24);
const [sx, sz] = g.map.meta.start;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
g.pause(true); await h.run(20);
const u = g.engine.frameUBO.data;
const out = { base: u[396], thick: u[397], cover: u[394], kind: u[395], steps: u[399], slab: [g.engine.cloudUBO.data[36], g.engine.cloudUBO.data[37]], ground: g.map.solidAt(sx, sz), sun: Array.from(sd), render: [g.engine.renderW, g.engine.renderH] };
await h.stand(sx, sz, sunYaw + (+(prm.get('dyaw') || 0.35)), +(prm.get('pitch') || -0.16), 7);
await h.show(frames); await h.shot('a');
await h.show(4); await h.shot('b');
return out;
EOF
tail -3 shots/desert.log; ls shots
````


## 2026-12-04T02:27:29Z: Add a switchable history-clamp variant to the scratch copy and build it

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
p='src/gpu/engine.js'; s=open(p).read()
a="this.halfW = Math.ceil(this.cw * RES_STEPS[2] / 2); this.halfH = Math.ceil(this.ch * RES_STEPS[2] / 2);"
assert a in s
s=s.replace(a,"const capK = new URLSearchParams(location.search).has('cap1') ? 1 : RES_STEPS[2]; this.halfW = Math.ceil(this.cw * capK / 2); this.halfH = Math.ceil(this.ch * capK / 2);")
a="r[22] = 0.18;"
assert a in s
s=s.replace(a,"r[22] = (globalThis.__CV && globalThis.__CV.has('clamp')) ? 0.08 : 0.18;")
open(p,'w').write(s)

p='src/gpu/wgsl/clouds.js'; s=open(p).read()
a="import { FRAME, SKY } from './common.js';"
assert a in s
s=s.replace(a, a+"\nconst CV = new Set((new URLSearchParams(globalThis.location?.search ?? '').get('cv') || '').split(',').filter(Boolean)); globalThis.__CV = CV;\n")
# resolve: variance clip over the 3x3 march samples round the pixel instead of min/max of 4
a="""  let lo = min(min(a00, a10), min(a01, a11)); let hi = max(max(a00, a10), max(a01, a11));
  let pad = (hi - lo) * 0.35 + 0.004;"""
assert a in s
b="""${CV.has('clamp') ? `
  let cq = clamp(vec2i(floor(f + 0.5)), vec2i(0), mx);
  var m1 = vec4f(0.0); var m2 = vec4f(0.0);
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let s = textureLoad(tMarch, clamp(cq + vec2i(i, j), vec2i(0), mx), 0, 0);
    m1 += s; m2 += s * s;
  } }
  m1 = m1 / 9.0; let sdv = sqrt(max(m2 / 9.0 - m1 * m1, vec4f(0.0)));
  let lo = m1 - 1.5 * sdv; let hi = m1 + 1.5 * sdv;
  let pad = vec4f(0.03);` : `
  let lo = min(min(a00, a10), min(a01, a11)); let hi = max(max(a00, a10), max(a01, a11));
  let pad = (hi - lo) * 0.35 + 0.004;`}"""
s=s.replace(a,b)
a="o.depth = vec4f(mix(hd.xyz, curD.xyz, k), select(n, min(n + 1.0, 8.0), own));"
assert a in s
s=s.replace(a,"o.depth = vec4f(mix(hd.xyz, curD.xyz, k), select(n, min(n + 1.0, ${CV.has('clamp') ? '16.0' : '8.0'}), own));")
open(p,'w').write(s)
EOF
grep -n "CV.has" src/gpu/wgsl/clouds.js | cut -c1-120; DIST=/tmp/claude-0/s/542532690382/scratchpad/dist-proto node tools/build.mjs 2>&1 | tail -2
````


## 2026-12-04T02:27:51Z: Write a small script that measures cloud grain in two pictures

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && cat > grain.py <<'EOF'
# grain of the sky in two pictures of one still view: python3 -I grain.py a.png b.png [top share of the picture]
import sys
from PIL import Image, ImageFilter
import numpy as np
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
top = float(sys.argv[3]) if len(sys.argv) > 3 else 0.42
def lum(im): x = np.asarray(im, dtype=np.float32); return x[..., 0] * 0.30 + x[..., 1] * 0.59 + x[..., 2] * 0.11
w, h = a.size; rows = int(h * top)
la = lum(a)[:rows]; lb = lum(b)[:rows]
r = max(2, round(w / 340))            # about one march pixel
blur = np.asarray(Image.fromarray(la).filter(ImageFilter.GaussianBlur(r * 1.5)), dtype=np.float32)
det = la - blur
# where there is cloud edge or cloud at all: local contrast over a wider window
wide = np.asarray(Image.fromarray(la).filter(ImageFilter.GaussianBlur(r * 6)), dtype=np.float32)
edge = np.abs(blur - wide) > 3.0
d = (la - lb)
print('size %dx%d, sky rows %d, edge share %.1f%%' % (w, h, rows, 100 * edge.mean()))
print('still grain (rms of fine detail, of 255): all sky %.2f | near cloud edges %.2f' % (np.sqrt((det ** 2).mean()), np.sqrt((det[edge] ** 2).mean()) if edge.any() else 0))
print('frame-to-frame (rms of a-b / sqrt2): all sky %.2f | near cloud edges %.2f | pixels changing by > 12: %.2f%%' % (np.sqrt((d ** 2).mean() / 2), np.sqrt((d[edge] ** 2).mean() / 2) if edge.any() else 0, 100 * (np.abs(d) > 12).mean()))
print('cloud brightness: share of sky pixels over 235: %.1f%%, 200-235: %.1f%%, 150-200: %.1f%%' % (100 * (la > 235).mean(), 100 * ((la > 200) & (la <= 235)).mean(), 100 * ((la > 150) & (la <= 200)).mean()))
EOF
echo ok
````


## 2026-12-04T02:28:28Z: Write a runner for the sky probe variants

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && cat > run.sh <<'EOF'
#!/bin/bash
# run.sh name "extra url params" : the desert sky probe on the scratch build at the phone's cloud sizes
name=$1; extra=$2; S=/tmp/claude-0/s/542532690382/scratchpad
cd /home/user/biomesss
timeout 900 node tools/phys.cjs $S/sky-probe.js --port 8138 --url "?place=desert&nogov&cap1&res=0${extra}" --out $S/shots/$name.png --w 1373 --h 546 > $S/shots/$name.log 2>&1
tail -c 400 $S/shots/$name.log | tr '\n' ' '; echo
python3 -I $S/grain.py $S/shots/$name-a.png $S/shots/$name-b.png 2>&1
EOF
chmod +x run.sh; echo ready
````


## 2026-12-04T02:31:12Z: Add clipped-sampling and shape variants to the scratch copy

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
p='src/gpu/wgsl/clouds.js'; s=open(p).read()
# --- variant 'clip': each step's sample is put inside the part of the step that lies within the column's own cloud interval
a="""const cloudMarch = marks => /* wgsl */`"""
assert a in s
# add columnSpan to the march text (after cloudField include): insert before 'struct SOut' in cloudMarch only
a2="""${cloudField(marks)}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut"""
assert a2 in s
b2="""${cloudField(marks)}
// (proto) the heights between which cloud may stand over a spot: the weather's own cloud and the storm's
fn columnSpan(pxz : vec2f, lod : f32) -> vec2f {
  let q = cloudMove(pxz);
  let wp = q + F.world.xy - F.sky[2].xy;
  let wm = textureSampleLevel(tWeather, sRep, wp / WTILE, lod * 0.5);
  let st = stormAt(pxz);
  var hk = 0.0;
  if (F.hole.w > 0.0) {
    let f = clamp(1.0 - distance(pxz, F.hole.xz) / 2400.0, 0.0, 1.0);
    hk = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z) * f * f * (3.0 - 2.0 * f);
  }
  let C0 = mix(mix(F.sky[2].z, 0.92, st.near), 0.85, hk * 0.7);
  let w = weatherAt(wm, C0);
  let towers = smoothstep(0.55, 1.0, w.kind);
  let thickC = mix(F.sky[3].y * (0.25 + 0.75 * w.cov * w.cov) * mix(HEAP_LO, HEAP_HI, smoothstep(0.3, 0.7, w.kind)), 2600.0 * (0.35 + 0.65 * w.cov), towers);
  let thickD = 230.0 + 220.0 * smoothstep(0.3, 0.9, w.field);
  let thick = mix(thickC, thickD, w.deck);
  let base = F.sky[3].x - (w.reg - 0.5) * 260.0 + (wm.a - 0.5) * 50.0 - 120.0 * w.deck - 260.0 * hk;
  var lo = 1e9; var hi = -1e9;
  if (w.cov > 0.0) { lo = base - 0.16 * thick; hi = base + thick; }
  if (st.cov + st.anvil > 0.0) { lo = min(lo, st.base - 0.16 * (st.top - st.base)); hi = max(hi, st.top); }
  return vec2f(lo, hi);
}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut"""
s=s.replace(a2,b2)
a3="""      marchStep(&r, prev + ds * jit, ds);
      prev = tn;"""
assert a3 in s
b3="""      ${CV.has('clip') ? `
      if (isBox) { marchStep(&r, prev + ds * jit, ds); }
      else {
        let tmid = prev + ds * 0.5;
        let pm = ro + rd * tmid;
        let sp = columnSpan(pm.xz, log2(max(max(ds, tmid * r.pix) / 64.0, 1.0)));
        let ya = ro.y + rd.y * prev; let yb = ro.y + rd.y * tn;
        let lo2 = max(min(ya, yb), sp.x); let hi2 = min(max(ya, yb), sp.y);
        if (hi2 > lo2) {
          var ta = prev; var tb = tn;
          if (abs(yb - ya) > 0.5) {
            let u0 = (lo2 - ya) / (yb - ya); let u1 = (hi2 - ya) / (yb - ya);
            ta = prev + ds * min(u0, u1); tb = prev + ds * max(u0, u1);
          }
          marchStep(&r, ta + (tb - ta) * jit, tb - ta);
        }
      }` : `marchStep(&r, prev + ds * jit, ds);`}
      prev = tn;"""
s=s.replace(a3,b3)
# --- variant 'shape': billows half the size, heaps deeper, kind varied from cloud to cloud
a4="const STILE = 4096.0;       // the shape noise"
assert a4 in s
s=s.replace(a4,"const STILE = ${CV.has('shape') ? '2048.0' : '4096.0'};       // the shape noise\nconst HEAP_LO = ${CV.has('shape') ? '0.8' : '0.4'}; const HEAP_HI = ${CV.has('shape') ? '1.5' : '1.0'};")
a5="let thickC = mix(F.sky[3].y * (0.25 + 0.75 * cov * cov) * mix(0.4, 1.0, smoothstep(0.3, 0.7, kind)), 2600.0 * (0.35 + 0.65 * cov), towers);"
assert a5 in s
s=s.replace(a5,"let thickC = mix(F.sky[3].y * (0.25 + 0.75 * cov * cov) * mix(HEAP_LO, HEAP_HI, smoothstep(0.3, 0.7, kind)), 2600.0 * (0.35 + 0.65 * cov), towers);")
a6="o.kind = clamp(F.sky[2].w + (wm.g - 0.5) * 0.8, 0.0, 1.0);"
assert a6 in s
s=s.replace(a6,"o.kind = clamp(F.sky[2].w + (wm.g - 0.5) * 0.8${CV.has('shape') ? ' + (wm.a - 0.5) * 0.5' : ''}, 0.0, 1.0);")
open(p,'w').write(s)
EOF
grep -n "HEAP_LO\|CV.has" src/gpu/wgsl/clouds.js | cut -c1-140; echo; echo "(build after the current probes: the server reads the files live)"
````


## 2026-12-04T02:31:23Z: Build the new variants into a second scratch folder and check the probe queue

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && DIST=/tmp/claude-0/s/542532690382/scratchpad/dist-proto2 node tools/build.mjs 2>&1 | tail -2 && (nohup node /home/user/biomesss/tools/serve.mjs 8139 /tmp/claude-0/s/542532690382/scratchpad/dist-proto2 > /tmp/claude-0/s/542532690382/scratchpad/serve3.log 2>&1 &) ; sleep 1; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8139/index.html; sed -i 's/--port 8138/--port ${PORT:-8138}/' /tmp/claude-0/s/542532690382/scratchpad/run.sh; grep -n "port" /tmp/claude-0/s/542532690382/scratchpad/run.sh | cut -c1-120; cat /tmp/claude-0/-home-user-biomesss/4ebbb3eb-5ab7-58cd-9d39-665360ffb1b0/tasks/b5od84knp.output | cut -c1-600
````


## 2026-12-04T02:38:19Z: Write a probe for a slowly turning view and check the queue

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && sed -n '/async stand/,/},/p' /home/user/biomesss/tools/phys.cjs | cut -c1-400 | head -12; cat > sky-move.js <<'EOF'
// (scratch test) the same desert view while the eye turns slowly, as a player's does: no time to settle.
const prm = new URLSearchParams(location.search);
const [sx, sz] = g.map.meta.start;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
g.pause(true); await h.run(20);
await h.stand(sx, sz, sunYaw + 0.35, -0.16, 7);
await h.show(16);
const step = +(prm.get('turn') || 0.004);
for (let i = 0; i < 14; i++) { g.camera.yaw += step; await h.show(1); }
await window.__shot('turn');
const y1 = g.camera.yaw;
for (let i = 0; i < 3; i++) { await h.show(1); }
await window.__shot('turn3');
return { yaw: y1, steps: g.engine.frameUBO.data[399] };
EOF
cat /tmp/claude-0/-home-user-biomesss/4ebbb3eb-5ab7-58cd-9d39-665360ffb1b0/tasks/b5od84knp.output | grep -v "^ \|Traceback\|ValueError" | cut -c1-200 | tail -6
````


## 2026-12-04T02:43:05Z: Queue a third batch: turning views and flight views, baseline against the cures

````bash
S=/tmp/claude-0/s/542532690382/scratchpad; cat > $S/run2.sh <<'EOF'
#!/bin/bash
# run2.sh name script "extra url params": any scratch test on the scratch build (port 8139) at the phone's cloud sizes
name=$1; script=$2; extra=$3; S=/tmp/claude-0/s/542532690382/scratchpad
cd /home/user/biomesss
timeout 1200 node tools/phys.cjs $script --port 8139 --url "?place=desert&nogov&cap1&res=0${extra}" --out $S/shots/$name.png --w 1373 --h 546 > $S/shots/$name.log 2>&1
tail -c 300 $S/shots/$name.log | tr '\n' ' '; echo
EOF
chmod +x $S/run2.sh
until grep -q "== shape30" /tmp/claude-0/-home-user-biomesss/4ebbb3eb-5ab7-58cd-9d39-665360ffb1b0/tasks/b2usmbr55.output 2>/dev/null && ! pgrep -f "sky-probe.js" >/dev/null; do sleep 5; done; sleep 2
for v in "turn-base10 &clouds=3" "turn-cc10 &clouds=3&cv=clip,clamp"; do set -- $v; echo "== $1 ($2)"; $S/run2.sh $1 $S/sky-move.js "$2"; done
for v in "fly-base10 &clouds=3&views=a300,above,inside&top=1700" "fly-cc10 &clouds=3&cv=clip,clamp&views=a300,above,inside&top=1700"; do set -- $v; echo "== $1 ($2)"; $S/run2.sh $1 /home/user/biomesss/tools/tests/views-sky.js "$2"; done; date
````


## 2026-12-04T02:59:16Z: Add a finer-steps-inside-cloud variant and a detail-noise variant to the scratch copy

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
p='src/gpu/wgsl/clouds.js'; s=open(p).read()
a="""          marchStep(&r, ta + (tb - ta) * jit, tb - ta);
        }
      }` : `marchStep(&r, prev + ds * jit, ds);`}"""
assert a in s
b="""          ${CV.has('fine') ? `
          // (proto) the part of the step inside the column is taken in up to four finer steps, about 45 m each at least
          let kf = clamp(i32(ceil((tb - ta) / 45.0)), 1, 4);
          let dsf = (tb - ta) / f32(kf);
          for (var j = 0; j < kf; j++) {
            marchStep(&r, ta + dsf * (f32(j) + jit), dsf);
            if (r.T < 0.01) { break; }
          }` : `marchStep(&r, ta + (tb - ta) * jit, tb - ta);`}
        }
      }` : `marchStep(&r, prev + ds * jit, ds);`}"""
s=s.replace(a,b)
# --- variant 'dmip': the fine noise read at its own texel size (20 m), and none where a step is too long to resolve it
a="    let n = textureSampleLevel(tDetail, sRep, dp, lod);"
assert a in s
s=s.replace(a,"    let n = textureSampleLevel(tDetail, sRep, dp, lod${CV.has('dmip') ? ' + 1.7' : ''});")
open(p,'w').write(s)
EOF
grep -n "CV.has" src/gpu/wgsl/clouds.js | cut -c1-110; DIST=/tmp/claude-0/s/542532690382/scratchpad/dist-proto3 node tools/build.mjs 2>&1 | tail -1; (nohup node /home/user/biomesss/tools/serve.mjs 8140 /tmp/claude-0/s/542532690382/scratchpad/dist-proto3 > /tmp/claude-0/s/542532690382/scratchpad/serve4.log 2>&1 &); sleep 1; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8140/index.html
````


## 2026-12-04T03:05:09Z: Add read counters to the scratch march and a probe that reads them back

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
import re
p='src/gpu/wgsl/clouds.js'; s=open(p).read()
# count texture reads (2D, 3D) in the march when cv has 'count'
lines=s.split('\n'); out=[]; n2=n3=0
for ln in lines:
    if 'textureSampleLevel(tWeather' in ln and ln.rstrip().endswith(';') and 'tMarch' not in ln:
        ln=ln+" ${CV.has('count') ? 'rd2 += 1.0;' : ''}"; n2+=1
    elif ('textureSampleLevel(tShape' in ln or 'textureSampleLevel(tDetail' in ln or 'textureSampleLevel(tC,' in ln) and ln.rstrip().endswith(';'):
        ln=ln+" ${CV.has('count') ? 'rd3 += 1.0;' : ''}"; n3+=1
    out.append(ln)
s='\n'.join(out)
a="fn rot2(v : vec2f, a : f32) -> vec2f {"
assert a in s
s=s.replace(a,"${CV.has('count') ? 'var<private> rd2 : f32 = 0.0; var<private> rd3 : f32 = 0.0;' : ''}\n"+a,1)
a="o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, clamp(r.dyn / max(A, 1e-4), 0.0, 1.0), 0.0);"
assert a in s
s=s.replace(a,"o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, ${CV.has('count') ? 'rd2, rd3' : 'clamp(r.dyn / max(A, 1e-4), 0.0, 1.0), 0.0'});")
open(p,'w').write(s)
print('sites 2D',n2,'3D',n3)
EOF
grep -n "rd2 += \|rd3 += " src/gpu/wgsl/clouds.js | cut -c1-90; DIST=/tmp/claude-0/s/542532690382/scratchpad/dist-proto4 node tools/build.mjs 2>&1 | tail -1; (nohup node /home/user/biomesss/tools/serve.mjs 8141 /tmp/claude-0/s/542532690382/scratchpad/dist-proto4 > /tmp/claude-0/s/542532690382/scratchpad/serve5.log 2>&1 &); cat > /tmp/claude-0/s/542532690382/scratchpad/count-probe.js <<'EOF'
// (scratch test) how many texture reads the cloud march takes per ray, read back from the march's spare channels
const e = g.engine, dev = e.device;
const [sx, sz] = g.map.meta.start;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
g.pause(true); await h.run(20);
await h.stand(sx, sz, sunYaw + 0.35, -0.16, 7);
await h.show(6);
const t = e.cloudMarch; const W = e.cloudW, H = e.cloudH, bpr = Math.ceil(W * 8 / 256) * 256;
const buf = dev.createBuffer({ size: bpr * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const enc = dev.createCommandEncoder();
enc.copyTextureToBuffer({ texture: t, origin: [0, 0, 1] }, { buffer: buf, bytesPerRow: bpr }, [W, H, 1]);
dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
const u16 = new Uint16Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
const half = x => { const s = x >> 15, ex = (x >> 10) & 31, m = x & 1023; return (s ? -1 : 1) * (ex === 0 ? m / 1024 * 2 ** -14 : ex === 31 ? NaN : (1 + m / 1024) * 2 ** (ex - 15)); };
const cw = Math.ceil(Math.ceil(e.renderW / 2) / 2), ch = Math.ceil(Math.ceil(e.renderH / 2) / 2);
let a2 = 0, a3 = 0, z = 0, s2 = 0, s3 = 0, zs = 0, mx = 0, cl2 = 0, cl3 = 0, zc = 0;
for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
  const o = y * bpr / 2 + x * 4; const r2 = half(u16[o + 2]), r3 = half(u16[o + 3]);
  a2 += r2; a3 += r3; z++; mx = Math.max(mx, r2 + 2 * r3);
  if (y < ch * 0.5) { s2 += r2; s3 += r3; zs++; if (r3 > 0) { cl2 += r2; cl3 += r3; zc++; } }
}
const f = v => Math.round(v * 100) / 100;
return { march: [cw, ch], steps: e.frameUBO.data[399], all: { reads2D: f(a2 / z), reads3D: f(a3 / z), equiv: f((a2 + 2 * a3) / z) }, skyHalf: { reads2D: f(s2 / zs), reads3D: f(s3 / zs), equiv: f((s2 + 2 * s3) / zs) }, cloudyRays: { share: f(zc / zs), reads2D: f(cl2 / zc), reads3D: f(cl3 / zc), equiv: f((cl2 + 2 * cl3) / zc) }, worstRay: f(mx) };
EOF
sleep 1; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8141/index.html
````


## 2026-12-04T03:21:26Z: Add the plain nine-sample min/max history rule to the scratch copy and check the queue

````bash
cd /tmp/claude-0/s/542532690382/scratchpad/proto && python3 -I - <<'EOF'
p='src/gpu/wgsl/clouds.js'; s=open(p).read()
a="""  let lo = m1 - 1.5 * sdv; let hi = m1 + 1.5 * sdv;
  let pad = vec4f(0.03);` : `"""
assert a in s
b="""  let lo = m1 - 1.5 * sdv; let hi = m1 + 1.5 * sdv;
  let pad = vec4f(0.03);` : CV.has('box9') ? `
  // (proto) the plain min/max box (Karis 2014), but of the nine march samples round the pixel, not the four nearest
  let cq = clamp(vec2i(floor(f + 0.5)), vec2i(0), mx);
  var lo = vec4f(1e9); var hi = vec4f(-1e9);
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let s = textureLoad(tMarch, clamp(cq + vec2i(i, j), vec2i(0), mx), 0, 0);
    lo = min(lo, s); hi = max(hi, s);
  } }
  let pad = (hi - lo) * 0.35 + 0.004;` : `"""
s=s.replace(a,b)
a="select(n, min(n + 1.0, ${CV.has('clamp') ? '16.0' : '8.0'}), own)"
assert a in s
s=s.replace(a,"select(n, min(n + 1.0, ${CV.has('clamp') || CV.has('box9') ? '16.0' : '8.0'}), own)")
open(p,'w').write(s)
p='src/gpu/engine.js'; s=open(p).read()
a="r[22] = (globalThis.__CV && globalThis.__CV.has('clamp')) ? 0.08 : 0.18;"
assert a in s
s=s.replace(a,"r[22] = (globalThis.__CV && (globalThis.__CV.has('clamp') || globalThis.__CV.has('box9'))) ? 0.08 : 0.18;")
open(p,'w').write(s)
EOF
DIST=/tmp/claude-0/s/542532690382/scratchpad/dist-proto5 node tools/build.mjs 2>&1 | tail -1; (nohup node /home/user/biomesss/tools/serve.mjs 8142 /tmp/claude-0/s/542532690382/scratchpad/dist-proto5 > /tmp/claude-0/s/542532690382/scratchpad/serve6.log 2>&1 &); sleep 1; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8142/index.html; cat /tmp/claude-0/-home-user-biomesss/4ebbb3eb-5ab7-58cd-9d39-665360ffb1b0/tasks/bzthc75as.output | grep "==\|frame-to-frame\|speckle\|yaw" | tail -5 | cut -c1-200; cat /tmp/claude-0/-home-user-biomesss/4ebbb3eb-5ab7-58cd-9d39-665360ffb1b0/tasks/btxfmr1u2.output | sed 's/took.*//' | tail -2 | cut -c1-420
````


## 2026-12-04T03:30:07Z: Measure speckle in the turning-view pictures

````bash
cd /tmp/claude-0/s/542532690382/scratchpad && cat > speck1.py <<'EOF'
# speckle of one picture (rms of picture minus its 7x7 median, where there is cloud): python3 -I speck1.py a.png ...
import sys
from PIL import Image, ImageFilter
import numpy as np
for f in sys.argv[1:]:
    a = Image.open(f).convert('L'); w, h = a.size; rows = int(h * 0.42)
    gl = a.crop((0, 0, w, rows)); la = np.asarray(gl, dtype=np.float32)
    med = np.asarray(gl.filter(ImageFilter.MedianFilter(7)), dtype=np.float32)
    wide = np.asarray(gl.filter(ImageFilter.GaussianBlur(max(2, round(w / 340)) * 6)), dtype=np.float32)
    sp = la - med; cloud = wide > 150
    print('%-28s speckle where cloud %.2f | pixels off by > 8: %.2f%%' % (f.split('/')[-1], np.sqrt((sp[cloud] ** 2).mean()), 100 * (np.abs(sp) > 8).mean()))
EOF
python3 -I speck1.py shots/base10-a.png shots/turn-base10-turn.png shots/turn-base10-turn3.png shots/fcd10-a.png $(ls shots/turn-fcd10-turn*.png 2>/dev/null); python3 -I -c "
from PIL import Image
im=Image.open('/tmp/claude-0/s/542532690382/scratchpad/shots/turn-base10-turn.png')
im.crop((380,60,880,300)).resize((1000,480),Image.NEAREST).save('/tmp/claude-0/s/542532690382/scratchpad/shots/turn-base10-crop.png')
"
````
