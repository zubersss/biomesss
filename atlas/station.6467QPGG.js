import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  LatheGeometry,
  MathUtils,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshToonMaterial,
  OctahedronGeometry,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  RedFormat,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  ultra
} from "./chunk.MCAGYXDS.js";

// src/atlas/travel.js
var BIOMES = [
  { id: "prairie", label: "Prairie", color: 5963735 },
  { id: "desert", label: "Desert", color: 16759637 },
  { id: "snow", label: "Snow", color: 8834815 },
  { id: "jungle", label: "Jungle", color: 11796320 }
];
var spawn = () => ({ x: 1.3, z: 1.93, yaw: 0.231, pitch: 0.048, steps: 0 });
var obstacles = [
  [-4.59, 4.57, 3.91, 5.96],
  // south furniture
  [-4.99, -2.82, -5.89, -3.21],
  [2.82, 4.99, -5.89, -3.21],
  [-2.99, -1.43, -4.56, -2.84],
  [1.43, 2.99, -4.56, -2.84],
  [10.41, 12.09, -2.49, -1.05],
  // telescope
  [5.41, 11.34, -5.1, -3.6],
  [5.41, 11.34, 3.6, 5.1]
];
function walkable(x, z) {
  const inside = Math.abs(x) < 4.56 && Math.abs(z) < 5.61 || x < 0 && x > -10.58 && Math.abs(z) < (x < -5.48 ? 2.57 : 1.52) || x > 0 && x < 12.52 && Math.abs(z) < (x < 5.35 ? 4.55 : 4.48);
  if (!inside) return false;
  if (Math.abs(x - 4.86) < 0.39 && Math.abs(Math.abs(z) - 3) < 0.39) return false;
  return !obstacles.some(([l, r, n, s]) => x >= l && x <= r && z >= n && z <= s);
}
function move(p, strafe, forward, dt) {
  const a = Math.sin(p.yaw), b = Math.cos(p.yaw);
  const mag = Math.hypot(strafe, forward), step = dt * 3.62 / Math.max(1, mag);
  const dx = step * (strafe * b - forward * a), dz = step * (-strafe * a - forward * b);
  const x = p.x, z = p.z;
  if (walkable(p.x + dx, p.z)) p.x += dx;
  if (walkable(p.x, p.z + dz)) p.z += dz;
  const dist = Math.hypot(x - p.x, z - p.z);
  p.steps += dist * 2.38;
  return dist;
}
function reachable(p, x, z) {
  for (let i = 1; i <= 32; i++) if (!walkable(p.x + (x - p.x) * i / 32, p.z + (z - p.z) * i / 32)) return false;
  return true;
}
function target(p) {
  const dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
  const dot = dx * -p.x + dz * (-3.59 - p.z);
  if (dot > 1.25 && dot < 8 && Math.abs(dz * p.x - dx * (3.59 + p.z)) < 1.66 && reachable(p, 0, -3.59))
    return { x: 0, z: -3.59, yaw: dz < 0 ? 0 : Math.PI, large: true };
  let best = null;
  for (let i = 1; i <= 40; i++) {
    const x = p.x + i * 0.1 * dx, z = p.z + i * 0.1 * dz;
    if (!walkable(x, z)) break;
    if (i > 10 && walkable(x + dz * 0.79, z - dx * 0.79) && walkable(x - dz * 0.79, z + dx * 0.79))
      best = { x, z, yaw: p.yaw, large: false };
  }
  return best;
}
function crossing(p, gate) {
  const a = Math.sin(gate.yaw), b = Math.cos(gate.yaw), dx = p.x - gate.x, dz = p.z - gate.z;
  return Math.abs(a * dx + b * dz) < 0.38 && Math.abs(b * dx - a * dz) < (gate.large ? 1.48 : 0.91);
}

// src/atlas/hud.js
var paths = [
  '<path d="M12 20V8m-3 3Q2 10 3 4q7-1 7 7Zm3 5q0-10 9-10 0 9-9 10Z"/>',
  '<circle cx="16" cy="6" r="3"/><path d="M2 18 9 8l7 10m-4 0 5-6 5 6M2 20h20"/>',
  '<path d="M12 2v20M3.3 7 20.7 17M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M3 14l4 1-1 4m15-9-4-1 1-4"/>',
  '<path d="M7 21Q1 18 4 11T20 3q2 15-5 17-4 2-8 1ZM4 22 16 8m-4 5v-3m-4 7h5"/>'
];
function icon(path) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>";
}
var vortex = icon('<path d="M12 12a2 2 0 0 0-3 2c1 4 9 3 10-3 1-7-10-11-15-4M3 7l.5 4L7 9M21 12c0 8-11 13-17 4m16 1 .5-5-4 2"/>');
var arrow = icon('<path d="M3 12h15m-5-5 5 5-5 5M12 3h9v18h-9"/>');
var voice = icon('<path d="M3 9h4l6-5v16l-6-5H3ZM17 9q3 3 0 6m2-10q7 7 0 14"/>');
var quiet = icon('<path d="M3 9h4l6-5v16l-6-5H3ZM17 10l5 5m0-5-5 5"/>');
function controls() {
  const el = document.createElement("section");
  el.id = "atlas";
  el.innerHTML = `<style>
#atlas{--mint:#5affd7;--navy:rgba(12,33,37,.86);--cream:#fff4d2;--gap:clamp(12px,3.6vh,28px);--u:clamp(38px,9.3vh,60px);
position:fixed;inset:0;z-index:28;touch-action:none;color:var(--cream);user-select:none;overflow:hidden;font:600 clamp(12px,2.7vh,17px)/1.15 system-ui,sans-serif}
#atlas canvas,#atlas .shade,#atlas .flash{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}
#atlas canvas{cursor:grab}#atlas canvas:active{cursor:grabbing}
#atlas .shade,#atlas .flash{pointer-events:none}
#atlas .shade{background:linear-gradient(#16132661,transparent 23%,transparent 75%,#0a111f59),radial-gradient(ellipse at center,transparent 57%,#08142936)}
#atlas .flash{opacity:0;background:radial-gradient(ellipse,#fffae6 2%,var(--mint) 34%,#15404c 88%);transition:opacity .36s;z-index:10}
#atlas .flash.in{opacity:1}
#atlas svg{height:1.56em;width:1.56em;display:block;flex:none}
#atlas button{display:flex;align-items:center;justify-content:center;cursor:pointer;color:inherit;border:none;font:inherit;background:transparent;padding:0;line-height:1;box-sizing:border-box;touch-action:none}
#atlas button:active{transform:scale(.94)}
#atlas .brand{position:absolute;top:var(--gap);left:max(env(safe-area-inset-left),var(--gap));display:flex;align-items:center;gap:.7em;height:var(--u);text-shadow:0 2px 4px #101024,0 1px 8px #151c26;pointer-events:none}
#atlas .brand svg{width:2.6em;height:2.6em;filter:drop-shadow(0px 2px 4px #161225aa)}
#atlas .brand strong,#atlas .brand small{display:block}
#atlas .brand small{letter-spacing:.24em;font-size:.72em;color:#ffe4a6;font-weight:750}
#atlas .brand strong{margin-top:.11em;font-size:1.2em;font-weight:680}
#atlas nav,#atlas .sound,#atlas .close,#atlas .hint{background:var(--navy);border:1px solid #fff3c55c;box-shadow:0 3px 9px #0c142b47;border-radius:50vh}
#atlas nav{box-sizing:border-box;position:absolute;top:var(--gap);left:50%;transform:translateX(-50%);height:var(--u);display:flex;padding:3px}
#atlas nav button{height:100%;min-width:calc(var(--u) + 2px);border-radius:50vh}
#atlas nav button b{display:none}
#atlas nav button[aria-pressed=true]{color:#113338;background:var(--mint);padding:0 1em 0 .85em;gap:.52em}
#atlas nav button[aria-pressed=true] b{display:inline;font-weight:750}
#atlas .sound,#atlas .close{position:absolute;right:max(env(safe-area-inset-right),var(--gap));top:var(--gap);height:var(--u);width:var(--u)}
#atlas .close{display:none;top:auto;bottom:calc(33% + var(--gap));right:4.5vw}
#atlas.active .close{display:flex}
#atlas .aim{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);border-radius:50%;width:4px;height:4px;background:white;box-shadow:0 0 2px 1px #162a2c9c;pointer-events:none}
#atlas .aim:after{content:'';position:absolute;inset:-7px;border-radius:50%;border:1.4px solid #fff9e299;box-shadow:0 0 2px #0d263566}
#atlas .pad,#atlas .fire{width:clamp(78px,20.5vh,138px);aspect-ratio:1;position:absolute;bottom:7.8%;border-radius:50%}
#atlas .pad{left:5%;pointer-events:none;background:#08232945;box-shadow:0 0 0 1.5px #fff6d49c,inset 0 0 10px #11202166;display:grid;place-items:center}
#atlas .pad i{display:block;border-radius:100%;width:45%;height:45%;background:#fffcdf8a;border:2px solid #ffffefd9;box-shadow:0 2px 11px #08172058}
#atlas .fire{width:clamp(66px,16.4vh,112px);right:3.7%;bottom:9%;background:var(--mint);color:#103938;border:3px solid #153337;box-shadow:0 0 0 1.5px #fff1bd,0 4px 12px #18163085,inset 0 0 0 3px #fff6;flex-direction:column;gap:.2em;font-weight:750}
#atlas .fire svg{height:2.22em;width:2.22em}
#atlas .hint{max-width:54%;font-weight:540;position:absolute;bottom:5.6%;left:50%;transform:translateX(-50%);padding:.65em 1.14em;text-align:center;pointer-events:none;transition:opacity .25s}
@media(max-aspect-ratio:3/2),(max-width:625px){#atlas .brand{display:none}#atlas nav{left:var(--gap);transform:none}#atlas .hint{max-width:41%}}
@media(pointer:fine){#atlas .pad{display:none}}
</style>
<canvas aria-label="Explore Atlas Station"></canvas><div class="shade"></div>
<div class="brand">${icon('<path d="m12 1 2.8 8.2L23 12l-8.2 2.8L12 23l-2.8-8.2L1 12l8.2-2.8Z" stroke-width="1.3"/><circle cx="12" cy="12" r="8.4" stroke-width="1"/><circle cx="12" cy="12" r="1"/>')}<div><small>BIOMES</small><strong>Atlas Station</strong></div></div>
<nav aria-label="Choose portal destination">${BIOMES.map((b, i) => '<button title="' + b.label + " (" + (i + 1) + ')" aria-label="' + b.label + '">' + icon(paths[i]) + "<b>" + b.label + "</b></button>").join("")}</nav>
<button class="sound" aria-label="Toggle sound"></button><div class="aim"></div><div class="pad"><i></i></div>
<button class="close" aria-label="Close portal">${icon('<path d="M6 6l12 12M6 18 18 6"/>')}</button>
<button class="fire"></button><div class="hint" role="status"></div><div class="flash"></div>`;
  const get = (s) => el.querySelector(s);
  const tabs = Array.from(el.querySelectorAll("nav button"));
  function select(i) {
    el.style.setProperty("--mint", "#" + BIOMES[i].color.toString(16).padStart(6, "0"));
    tabs.forEach((btn, j) => btn.setAttribute("aria-pressed", String(i === j)));
  }
  function action(ready) {
    el.classList.toggle("active", ready);
    get(".fire").innerHTML = ready ? arrow + "Enter" : vortex + "Cast";
  }
  function volume(enabled) {
    get(".sound").innerHTML = enabled ? voice : quiet;
    get(".sound").setAttribute("aria-pressed", String(enabled));
  }
  return { el, get, tabs, select, action, volume };
}

// src/atlas/workshop.js
function workshop(parent) {
  const PI = Math.PI, tau2 = PI * 2;
  let seed = 931;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const walnut = 6699564, dark2 = 4269619, oak = 11032884, maple = 14058567;
  const brass = 15707464, bright = 16767618, ivory = 16769959, teal2 = 1332825;
  const books = [2644839, 11746359, 12155179, 6312570, 4490347, 13326648, 7812169];
  const leaves = [5151037, 9288003, 4626785, 1996631, 11587161, 2388044];
  const materials = /* @__PURE__ */ new Map(), cube = new BoxGeometry(), globe = new SphereGeometry(1, 8, 5);
  function add(p, child, x, y, z, yaw = 0) {
    child.position.set(x, y, z);
    child.rotation.y = yaw;
    p.add(child);
    return child;
  }
  function group(p, x, y, z, yaw) {
    return add(p, new Group(), x, y, z, yaw);
  }
  function put(p, geometry, color, x, y, z) {
    if (!materials.has(color)) materials.set(color, new MeshLambertMaterial({ color }));
    return add(p, new Mesh(geometry, materials.get(color)), x, y, z);
  }
  function box(p, x, y, z, w, h, d, color) {
    const m = put(p, cube, color, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function bead(p, x, y, z, w, h, d, color) {
    const m = put(p, globe, color, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function lathe(p, x, y, z, bottom, top, h, color, n = 10) {
    return put(p, new CylinderGeometry(top, bottom, h, n), color, x, y, z);
  }
  const up = new Vector3(0, 1, 0);
  function rod(p, a, b, r, color, n = 6) {
    const diff = new Vector3(...b).sub(new Vector3(...a));
    const m = lathe(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, r, diff.length(), color, n);
    m.quaternion.setFromUnitVectors(up, diff.normalize());
    return m;
  }
  function print(p, x, y, z, w, h, W, H, draw) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    draw(c.getContext("2d"));
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return add(p, new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map })), x, y, z);
  }
  const blade = new BufferGeometry();
  blade.setAttribute("position", new Float32BufferAttribute([
    0,
    0,
    0,
    -0.5,
    0.14,
    0.32,
    0,
    0.27,
    0.37,
    0.5,
    0.14,
    0.32,
    -0.34,
    0.1,
    0.72,
    0,
    0.2,
    0.73,
    0.34,
    0.1,
    0.72,
    0,
    0,
    1
  ], 3));
  const tri = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 3, 3, 5, 6, 4, 7, 5, 5, 7, 6];
  const points = blade.getAttribute("position");
  blade.setAttribute("position", new Float32BufferAttribute([...points.array, ...points.array], 3));
  blade.setIndex([...tri, ...tri.slice().reverse().map((i) => i + 8)]);
  blade.setAttribute("uv", new Float32BufferAttribute(new Float32Array(32), 2));
  blade.computeVertexNormals();
  function leaf(p, x, y, z, angle, tilt, length, w, color = pick(leaves)) {
    const m = put(p, blade, color, x, y, z);
    m.rotation.set(-tilt, angle, random() * 0.5 - 0.25, "YXZ");
    m.scale.set(w, length, length);
  }
  function pot(p, x, y, z, r, color, tall = false) {
    const q = group(p, x, y, z);
    q.scale.set(r, r, y === 0 ? 0.23 : r);
    lathe(q, 0, 0.64, 0, 0.68, 1, 1.28, color);
    lathe(q, 0, 1.2, 0, 1.08, 1.08, 0.21, color);
    lathe(q, 0, 1.04, 0, 0.96, 1, 0.08, brass);
    lathe(q, 0, 1.31, 0, 0.95, 0.95, 0.03, dark2);
    for (let i = 0; i < 16; i++) {
      const t = i / 16, a = i * 2.4;
      leaf(q, 0, 1.3, 0, a, -0.17 + t * 1.65, 1.45 + random() * 0.45 + (tall ? 2 * t : 0), 0.62 + random() * 0.45);
    }
    if (tall) {
      for (let i = 0; i < 4; i++) {
        const a = i * 2.4, u = Math.cos(a) * 0.7, v2 = Math.sin(a) * 0.7, h = 4 + random() * 1.9;
        rod(q, [0, 1, 0], [u, h, v2], 0.045, 3766589, 5);
        leaf(q, u * 0.8, h * 0.8, v2 * 0.8, a, 0.38, 1.25, 0.55);
        for (let j = 0; j < 5; j++) leaf(q, u, h, v2, j * tau2 / 5, 0.27, 0.66, 0.48, i % 2 ? 16744771 : 15286592);
        bead(q, u, h + 0.23, v2, 0.22, 0.19, 0.22, bright);
      }
    }
  }
  function vine(p, x, y, z, len, side) {
    let last = [x, y, z - 0.14];
    const n = Math.ceil(len / 0.16);
    for (let i = 0; i <= n; i++) {
      const base = [x + 0.09 * Math.sin(i * 0.91) + side * 0.035 * i, y - len * i / n, z + 0.04 * Math.sin(i)];
      rod(p, last, base, 0.016, 4285241, 4);
      for (let s of [-1, 1]) leaf(p, ...base, 1.3 * s + random() * 0.44, -0.28 - random() * 0.6, 0.19 + random() * 0.22, 0.14 + random() * 0.07);
      last = base;
    }
  }
  function bottle(p, x, y, z, h, color) {
    const q = group(p, x, y, z);
    q.scale.setScalar(h);
    lathe(q, 0, 0.25, 0, 0.23, 0.24, 0.5, color);
    lathe(q, 0, 0.59, 0, 0.24, 0.1, 0.18, color);
    lathe(q, 0, 0.79, 0, 0.1, 0.1, 0.26, color);
    lathe(q, 0, 0.87, 0, 0.135, 0.135, 0.08, brass);
    lathe(q, 0, 0.95, 0, 0.09, 0.11, 0.1, maple);
    lathe(q, 0, 0.29, 0, 0.241, 0.249, 0.22, ivory);
    box(q, 0, 0.29, 0.246, 0.106, 0.106, 0.012, 10236978).rotation.z = 0.785;
    box(q, -0.092, 0.46, 0.224, 0.041, 0.11, 0.018, 16773063);
  }
  function volume(p, x, y, z, w, h, color) {
    box(p, x, y + h / 2, z, w, h, 0.32, color);
    for (const a of [0.11, 0.86]) box(p, x, y + a * h, z + 0.163, w * 0.97, 0.014, 0.013, brass);
    box(p, x, y + h * 0.63, z + 0.164, w * 0.72, 0.035, 0.012, ivory);
  }
  function row(p, x, y, z, span, h) {
    while (span > 0.084) {
      const w = Math.min(span, 0.075 + random() * 0.105);
      volume(p, x + w / 2, y, z, w - 6e-3, h * (0.67 + 0.32 * random()), pick(books));
      x += w;
      span -= w;
    }
  }
  function drawer(p, x, y, z, w, h) {
    box(p, x, y, z, w - 0.035, h - 0.03, 0.072, random() < 0.35 ? 10177328 : oak);
    box(p, x, y + 0.02, z + 0.042, 0.18, 0.085, 0.013, brass);
    box(p, x, y + 0.023, z + 0.05, 0.144, 0.048, 0.012, ivory);
    box(p, x, y - 0.048, z + 0.085, 0.127, 0.031, 0.085, 12813621);
  }
  function cabinet(p, x, w, depth, n, tiers) {
    box(p, x, 0.46, depth / 2, w, 0.89, depth, walnut);
    box(p, x, 0.09, depth / 2, w + 0.08, 0.15, depth + 0.06, dark2);
    for (let i = 0; i < n; i++) for (let j = 0; j < tiers; j++)
      drawer(p, x + w * ((i + 0.5) / n - 0.5), 0.16 + (j + 0.5) * 0.72 / tiers, depth, w / n, 0.72 / tiers);
    box(p, x, 0.915, depth / 2, w + 0.13, 0.055, depth + 0.12, brass);
    box(p, x, 0.97, depth / 2, w + 0.17, 0.084, depth + 0.17, maple);
  }
  const back = group(parent, -11.98, 0, 0, PI / 2);
  const north = group(parent, -8.5, 0, -3.98);
  const south = group(parent, -8.5, 0, 3.98, PI);
  for (const s of [-1, 1]) {
    const x = s * 2.52;
    box(back, x, 1.78, 0.125, 1.9, 3.52, 0.25, 3350311);
    cabinet(back, x, 1.87, 0.73, 3, 2);
    for (const dx of [-0.9, 0.9]) {
      box(back, x + dx, 2.38, 0.39, 0.135, 2.84, 0.62, walnut);
      box(back, x + dx, 2.38, 0.71, 0.073, 2.84, 0.05, maple);
      for (const y of [1.14, 3.58]) box(back, x + dx, y, 0.705, 0.145, 0.085, 0.09, brass);
    }
    for (let i = 0; i < 4; i++) {
      const y = 1.012 + i * 0.65;
      if (i === (s === 1 ? 1 : 2)) {
        for (let j = -2; j <= 2; j++) bottle(back, x + j * 0.31, y, 0.49, 0.33 + random() * 0.26, pick([2525561, 4489627, 12018472, 10044236]));
      } else {
        row(back, x - 0.81, y, 0.453, 1.615, 0.56);
      }
      box(back, x, y + 0.607, 0.33, 1.85, 0.086, 0.655, oak);
      box(back, x, y + 0.61, 0.67, 1.84, 0.024, 0.027, maple);
    }
    box(back, x, 3.665, 0.37, 2.02, 0.13, 0.75, walnut);
    box(back, x, 3.74, 0.37, 2.13, 0.05, 0.81, maple);
    pot(back, x + s * 0.42, 3.765, 0.43, 0.158, teal2);
    vine(back, x + s * 0.54, 3.87, 0.8, 0.98, s);
    vine(back, x - s * 0.66, 3.8, 0.81, 1.62, -s);
  }
  cabinet(back, 0, 2.97, 0.83, 5, 3);
  box(back, 0, 2.59, 0.08, 2.94, 2.44, 0.15, walnut);
  box(back, 0, 2.59, 0.162, 2.82, 2.32, 0.045, brass);
  print(back, 0, 2.59, 0.188, 2.75, 2.25, 990, 810, herbarium);
  const dial = group(back, 0.69, 1.015, 0.53, -0.24);
  lathe(dial, 0, 0.045, 0, 0.36, 0.29, 0.09, walnut, 18);
  lathe(dial, 0, 0.1, 0, 0.3, 0.25, 0.045, brass, 18);
  lathe(dial, 0, 0.19, 0, 0.18, 0.064, 0.15, teal2);
  const orb = group(dial, 0, 0.73, 0);
  orb.rotation.z = -0.38;
  for (const [r, a, b, c] of [[0.492, 0, 0, brass], [0.429, 0, PI / 2, bright], [0.409, 1.57, 0.02, brass], [0.354, 1.21, 0.16, 16748613]]) {
    const m = put(orb, new TorusGeometry(r, 0.021, 5, 36), c, 0, 0, 0);
    m.rotation.set(a, b, 0);
  }
  rod(orb, [0, -0.51, 0], [0, 0.55, 0], 0.012, brass);
  bead(orb, 0, 0, 0, 0.153, 0.153, 0.153, 16750909);
  bead(orb, 0, 0.56, 0, 0.047, 0.047, 0.047, bright);
  for (let i = 0; i < 4; i++) bead(orb, 0.41 * Math.cos(i * 1.7), 0, 0.41 * Math.sin(i * 1.7), 0.049, 0.049, 0.049, i % 2 ? 6018760 : 15693392);
  pot(back, -1.15, 1.012, 0.42, 0.22, teal2, true);
  bottle(back, -0.49, 1.012, 0.36, 0.54, 3713156);
  bottle(back, -0.24, 1.012, 0.5, 0.33, 11288887);
  for (let j = 0; j < 3; j++) {
    const pile = group(back, -0.85, 1.012 + j * 0.087, 0.728, 0.16 * (j - 1));
    box(pile, 0, 0.04, 0, 0.53, 0.086, 0.27, books[2 * j]);
    box(pile, 0, 0.04, 0.14, 0.49, 0.046, 0.014, ivory);
  }
  cabinet(north, -0.15, 3.91, 0.76, 5, 2);
  const scope = group(north, 0.585, 1.012, 0.531, 1.3);
  for (let i = 0; i < 3; i++) {
    const a = tau2 * i / 3;
    rod(scope, [0.4 * Math.sin(a), 0, 0.4 * Math.cos(a)], [0, 0.61, 0], 0.037, oak, 8);
    rod(scope, [0.36 * Math.sin(a), 0.063, 0.36 * Math.cos(a)], [0, 0.2, 0], 0.013, brass);
  }
  bead(scope, 0, 0.64, 0, 0.096, 0.104, 0.096, brass);
  const tube = group(scope, 0, 0.775, 0);
  tube.rotation.x = -0.36;
  for (const [a, b, r, color] of [
    [-0.79, -0.51, 0.064, brass],
    [-0.82, -0.73, 0.09, dark2],
    [-0.55, -0.2, 0.097, 9983779],
    [-0.52, -0.45, 0.111, bright],
    [-0.29, 0.64, 0.135, teal2],
    [-0.32, -0.245, 0.146, brass],
    [0.01, 0.071, 0.143, brass],
    [0.48, 0.6, 0.151, brass],
    [0.597, 0.802, 0.173, brass],
    [0.805, 0.809, 0.14, 4952718]
  ]) rod(tube, [0, 0, a], [0, 0, b], r, color, 14);
  pot(north, -1.71, 1.012, 0.43, 0.196, 13261113, true);
  row(north, -1.32, 1.012, 0.39, 0.67, 0.38);
  bottle(north, -0.57, 1.012, 0.652, 0.27, 1471089);
  bottle(north, -0.79, 1.012, 0.617, 0.32, 5137029);
  pot(north, 1.51, 1.012, 0.38, 0.18, teal2);
  pot(north, 2.57, 0, 0.59, 0.387, 13721917, true);
  for (const x of [-2.16, 2.16]) {
    box(north, x, 3.016, 0.23, 0.39, 1.72, 0.22, 9582129);
    for (let j = 0; j < 4; j++) box(north, x + (j - 1.5) * 0.11, 3.02, 0.33, 0.067, 1.75, 0.072, j % 2 ? 13718584 : 11353899);
    box(north, x, 2.37, 0.34, 0.45, 0.109, 0.13, brass);
    vine(north, x, 3.99, 0.52, 1.36, Math.sign(x));
  }
  rod(north, [-2.65, 3.94, 0.248], [2.65, 3.94, 0.248], 0.04, brass, 10);
  for (const s of [-1, 1]) bead(north, s * 2.65, 3.94, 0.248, 0.114, 0.114, 0.114, bright);
  cabinet(south, 0.29, 4.83, 0.823, 7, 2);
  box(south, 0.24, 2.421, 0.077, 4.73, 2.48, 0.135, walnut);
  box(south, 0.24, 2.421, 0.155, 4.56, 2.32, 0.053, oak);
  print(south, 0.24, 2.421, 0.19, 4.41, 2.179, 1350, 668, atlas);
  box(south, 0.24, 3.753, 0.303, 5.19, 0.124, 0.59, oak);
  box(south, 0.24, 3.75, 0.608, 5.214, 0.055, 0.056, brass);
  for (const s of [-1, 1]) {
    vine(south, 0.23 + s * 2.08, 3.84, 0.72, 1.48, s);
    pot(south, 0.23 + s * 2.06, 3.815, 0.34, 0.142, teal2);
  }
  for (let j = -2; j <= 2; j++) {
    const x = 0.25 + j * 0.37;
    box(south, x, 3.989, 0.266, 0.345, 0.349, 0.438, j % 2 ? 9855286 : 7812659);
    box(south, x, 3.997, 0.493, 0.182, 0.07, 0.027, ivory);
  }
  row(south, 1.4, 1.012, 0.452, 0.638, 0.49);
  pot(south, 2.262, 1.012, 0.496, 0.218, 2581369, true);
  for (let j = 0; j < 4; j++) bottle(south, -1.867 + j * 0.235, 1.012, 0.5, 0.25 + random() * 0.26, pick([13924663, teal2, 7752816]));
  const lamp = group(south, 0.969, 1.012, 0.57);
  lathe(lamp, 0, 0.053, 0, 0.252, 0.172, 0.106, teal2);
  lathe(lamp, 0, 0.129, 0, 0.174, 0.082, 0.053, brass);
  rod(lamp, [0, 0.118, 0], [0.149, 0.58, 0], 0.03, brass);
  rod(lamp, [0.149, 0.58, 0], [-0.316, 0.94, 0.02], 0.027, brass);
  bead(lamp, 0.149, 0.58, 0, 0.074, 0.074, 0.074, teal2);
  lathe(lamp, -0.316, 0.798, 0.02, 0.304, 0.093, 0.247, 3183471, 16);
  lathe(lamp, -0.316, 0.675, 0.02, 0.312, 0.31, 0.027, bright, 16);
  bead(lamp, -0.316, 0.65, 0.02, 0.159, 0.099, 0.159, 16773055);
  for (let i = 0; i < 3; i++) {
    const x = -0.52 + i * 0.165;
    rod(south, [x, 1.102, 0.282], [x + 0.071, 1.102, 0.816], 0.091, i % 2 ? 16764808 : ivory, 12);
    rod(south, [x + 0.03, 1.102, 0.5], [x + 0.035, 1.102, 0.544], 0.097, 9187378, 12);
    rod(south, [x + 0.071, 1.102, 0.816], [x + 0.072, 1.102, 0.824], 0.039, walnut, 10);
  }
  pot(south, -2.679, 0, 0.551, 0.353, teal2, true);
  const mat = print(parent, -8.322, 0.022, 0, 4.14, 5.02, 704, 856, rug);
  mat.rotation.x = -PI / 2;
}
var parchment = "#ffe0a0";
var ink = "#372c30";
var gold = "#f7c967";
var turquoise = "#186563";
function rect(c, x, y, w, h, fill) {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}
function text(c, label, x, y, size, color, style = "bold") {
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = style + " " + size + "px Georgia, serif";
  c.fillText(label, x, y);
}
function oval(c, x, y, w, h, fill, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function line(c, color, w, ...points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function diamond(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - w, y);
  c.lineTo(x, y - h);
  c.lineTo(x + w, y);
  c.lineTo(x, y + h);
  c.closePath();
  c.fill();
}
function sprig(c, x, y, angle, scale, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  line(c, color, 6, 0, 4, 0, -224);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
    const k = 1.1 - i * 0.107;
    oval(c, s * 43 * k, -42 - i * 29, 52 * k, 13 * k, color, -0.58 * s);
    line(c, parchment, 1.8, s * 16 * k, -24 - i * 29, s * 77 * k, -64 - i * 29);
  }
  oval(c, 0, -224, 10, 29, color);
  c.restore();
}
function blossom(c, x, y, r) {
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9 + layer * 0.26;
    const len = (0.59 - 0.2 * layer) * r;
    oval(c, x + Math.cos(angle) * len, y + Math.sin(angle) * len, len * 0.83, len * 0.34, layer ? "#ff8351" : "#c5372b", angle);
  }
  oval(c, x, y, r * 0.254, r * 0.254, ink);
  oval(c, x, y, r * 0.173, r * 0.173, gold);
}
function herbarium(c) {
  rect(c, 0, 0, 990, 810, turquoise);
  rect(c, 14, 14, 962, 782, gold);
  rect(c, 20, 20, 950, 770, "#103939");
  text(c, "THE HERBARIUM", 495, 126, 84, parchment);
  line(c, gold, 3, 60, 159, 930, 159);
  rect(c, 45, 181, 900, 583, parchment);
  oval(c, 495, 452, 228, 228, "#dda43e");
  oval(c, 495, 452, 221, 221, "#f6bb5b");
  for (let i = 0; i < 64; i++) {
    const a = i * Math.PI / 32, r = i % 4 === 0 ? 255 : 241;
    line(c, "#9f583a", 2, 495 + Math.cos(a) * 232, 452 + Math.sin(a) * 232, 495 + Math.cos(a) * r, 452 + Math.sin(a) * r);
  }
  text(c, "I", 170, 284, 40, ink);
  text(c, "II", 825, 284, 40, ink);
  sprig(c, 138, 546, 0.24, 0.92, turquoise);
  blossom(c, 821, 427, 84);
  text(c, "Frond", 164, 605, 36, ink, "italic");
  text(c, "Bloom", 817, 605, 36, ink, "italic");
  sprig(c, 493, 676, -0.76, 1.08, turquoise);
  sprig(c, 494, 677, 0.74, 1.12, "#43724b");
  line(c, "#174740", 12, 494, 676, 507, 542, 487, 457, 490, 391);
  sprig(c, 500, 511, -0.87, 0.76, "#276156");
  sprig(c, 500, 481, 0.93, 0.74, "#215847");
  blossom(c, 491, 369, 123);
  blossom(c, 626, 456, 47);
  blossom(c, 361, 454, 51);
  text(c, "F L O R A    \u2022    P R A I R I E", 495, 740, 32, ink);
}
function atlas(c) {
  rect(c, 0, 0, 1350, 668, "#714435");
  for (let i = 0; i < 5; i++) rect(c, 0, i * 134, 1350, 3, "#552e24");
  function page(x, y, w, h, angle, draw) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    rect(c, 6, 8, w, h, ink);
    rect(c, 0, 0, w, h, parchment);
    draw();
    for (const u of [24, w - 24]) {
      oval(c, u, 19, 10, 10, ink);
      oval(c, u - 1, 17, 8, 8, "#b3392c");
    }
    c.restore();
  }
  page(35, 56, 726, 570, -0.032, () => {
    rect(c, 16, 16, 694, 537, "#83bbb0");
    for (let i = 1; i < 8; i++) line(c, "#47857d", 1.3, 16 + i * 86, 16, 16 + i * 86, 553);
    for (let j = 1; j < 6; j++) line(c, "#47857d", 1.3, 16, 16 + j * 90, 710, 16 + j * 90);
    for (const [x, y, r] of [[204, 200, 111], [435, 246, 114], [284, 414, 98], [554, 431, 84]]) {
      c.beginPath();
      for (let j = 0; j < 100; j++) {
        const a = j * Math.PI / 50;
        const d = r * (0.874 + 0.129 * Math.cos(a * 5 + y) + 0.115 * Math.sin(a * 3 + x) + 0.05 * Math.cos(a * 17));
        c.lineTo(x + d * Math.cos(a) * 1.12, y + d * Math.sin(a) * 0.891);
      }
      c.closePath();
      c.strokeStyle = "#3d5947";
      c.lineWidth = 8;
      c.stroke();
      c.strokeStyle = parchment;
      c.lineWidth = 5;
      c.stroke();
      c.fillStyle = y === 431 ? "#e0a345" : "#b5bf61";
      c.fill();
      for (let j = 0; j < 3; j++) {
        const u = x - 37 + j * 29, v2 = y - 12 + j % 2 * 11;
        line(c, ink, 4, u - 17, v2, u, v2 - 25, u + 17, v2);
      }
    }
    c.setLineDash([9, 8]);
    line(c, "#b9422f", 5, 204, 241, 280, 318, 443, 302, 512, 342, 551, 464);
    c.setLineDash([]);
    rect(c, 49, 29, 429, 64, parchment);
    text(c, "The Four Lands", 263, 76, 50, ink);
    text(c, "Prairie", 206, 232, 33, ink, "italic");
    text(c, "Jungle", 433, 276, 32, ink, "italic");
    text(c, "Snow", 284, 444, 32, ink, "italic");
    text(c, "Dunes", 551, 456, 32, ink, "italic");
    text(c, "N", 618, 64, 28, ink);
    diamond(c, 618, 133, 13, 59, ink);
    diamond(c, 618, 133, 49, 9, ink);
    diamond(c, 618, 133, 22, 22, "#cd4a30");
    diamond(c, 618, 133, 14, 14, parchment);
  });
  page(811, 24, 510, 322, 0.033, () => {
    text(c, "The survey glass", 255, 64, 39, ink, "italic");
    line(c, ink, 6, 226, 155, 154, 267, 226, 244, 304, 267, 226, 155, 226, 259);
    c.save();
    c.translate(226, 155);
    c.rotate(-0.296);
    rect(c, -124, -12, 113, 24, ink);
    rect(c, -113, -7, 96, 14, gold);
    rect(c, -42, -24, 214, 48, ink);
    rect(c, -36, -19, 204, 38, "#c88236");
    for (const x of [-25, 37, 147]) rect(c, x, -24, 12, 48, ink);
    oval(c, 171, 0, 9, 24, ink);
    oval(c, 171, 0, 6, 19, "#67ab9e");
    c.restore();
    line(c, ink, 2, 362, 119, 405, 158, 472, 158);
    text(c, "Lens", 425, 191, 27, ink, "italic");
    line(c, ink, 2, 126, 198, 71, 221, 32, 221);
    text(c, "Eye", 67, 252, 25, ink, "italic");
  });
  page(812, 394, 208, 247, -0.062, () => {
    sprig(c, 68, 192, 0.374, 0.61, turquoise);
    text(c, "Fern", 104, 224, 30, ink, "italic");
  });
  page(1053, 380, 243, 248, 0.046, () => {
    blossom(c, 121, 111, 78);
    text(c, "Sun star", 121, 223, 29, ink, "italic");
  });
}
function rug(c) {
  for (const [a, col] of [[0, "#693129"], [12, "#ca5739"], [28, "#e39349"], [34, "#822f30"], [80, "#394846"], [87, "#e49b4b"], [94, "#155054"]])
    rect(c, a, a, 704 - 2 * a, 856 - 2 * a, col);
  for (const x of [57, 647]) for (let y = 58; y < 840; y += 46) diamond(c, x, y, 16, 19, parchment);
  for (const y of [57, 799]) for (let x = 101; x < 644; x += 46) diamond(c, x, y, 18, 14, gold);
  for (let i = 0; i < 5; i++) {
    const w = 246 - i * 32;
    diamond(c, 352, 428, w, w * 1.24, [gold, "#be4538", "#e87938", "#be4538", "#153d41"][i]);
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    sprig(c, 352 + 220 * s, 428 + 275 * t, -s * 0.54 + (t < 0 ? Math.PI : 0), 0.69, "#df9d57");
  }
  blossom(c, 352, 428, 79);
  for (let y = 1; y < 856; y += 4) rect(c, 0, y, 704, 2, "rgba(52,22,10,.09)");
}

// src/atlas/architecture.js
var tau = Math.PI * 2;
var wood = 8078644;
var dark = 4402480;
var panel = 2315866;
var teal = 3306612;
var gold2 = 14916679;
var glint = 16767618;
var paint = 16242593;
var copper = 12082742;
var black = 1978422;
var V = (x, y, z) => new Vector3(x, y, z);
function batch(parent) {
  parent.updateMatrixWorld(true);
  const parts = [];
  let count = 0, size = 0;
  parent.traverse((m) => {
    if (!m.isMesh || !m.material.isMeshLambertMaterial || m.material.map || m.material.transparent || m.material.emissive.getHex()) return;
    parts.push(m);
    const g = m.geometry;
    count += g.attributes.position.count;
    size += g.index?.count ?? g.attributes.position.count;
  });
  if (!count) return;
  const p = new Float32Array(3 * count), n = new Float32Array(3 * count), c = new Float32Array(3 * count), idx = new (count > 65535 ? Uint32Array : Uint16Array)(size);
  const v2 = new Vector3(), normal = new Matrix3();
  let offset = 0, k = 0;
  for (const m of parts) {
    const g = m.geometry, a = g.attributes, l = a.position.count;
    normal.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < l; i++) {
      const j = (i + offset) * 3;
      v2.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld).toArray(p, j);
      const occlusion = 0.68 + 0.32 * Math.min(1, Math.max(0, v2.y) * 2.5);
      v2.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal).toArray(n, j);
      const shade = occlusion * (1 + 0.15 * Math.min(0, v2.y));
      const col = m.material.color;
      c[j] = shade * col.r;
      c[j + 1] = shade * col.g;
      c[j + 2] = shade * col.b;
    }
    for (let i = 0; i < (g.index?.count ?? l); i++) idx[k++] = offset + (g.index ? g.index.array[i] : i);
    offset += l;
    m.removeFromParent();
  }
  const geo = new BufferGeometry();
  geo.setIndex(new BufferAttribute(idx, 1));
  for (const [name, buf] of [["position", p], ["normal", n], ["color", c]]) geo.setAttribute(name, new BufferAttribute(buf, 3));
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}
function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function architecture(scene) {
  let seed = 263;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const fixed = new Group();
  scene.add(fixed);
  const block = new BoxGeometry(), ball = new SphereGeometry(1, 8, 5), rod = new CylinderGeometry(1, 1, 1, 12);
  const mats = /* @__PURE__ */ new Map();
  function mesh(g, c, x, y, z, a = 1, b = 1, d = 1, root = fixed) {
    if (!c.isMaterial && !mats.has(c)) mats.set(c, new MeshLambertMaterial({ color: c }));
    const m = new Mesh(g, c.isMaterial ? c : mats.get(c));
    m.position.set(x, y, z);
    m.scale.set(a, b, d);
    root.add(m);
    return m;
  }
  const box = (x, y, z, a, b, d, c, r) => mesh(block, c, x, y, z, a, b, d, r);
  const orb = (x, y, z, a, b, d, c, r) => mesh(ball, c, x, y, z, a, b, d, r);
  const cyl = (x, y, z, a, b, c, r) => mesh(rod, c, x, y, z, a, b, a, r);
  function bar(a, b, r, c, root) {
    const m = cyl((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, a.distanceTo(b), c, root);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    return m;
  }
  const ring = (x, y, z, a, r, c, root = fixed) => mesh(new TorusGeometry(a, r, 7, 64), c, x, y, z, 1, 1, 1, root);
  const glow = new MeshBasicMaterial({ color: 16774588 });
  const haloMap = texture(128, 128, (g) => {
    const l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [s, a] of [[0, 1], [0.2, 0.5], [0.55, 0.12], [1, 0]]) l.addColorStop(s, "rgba(255,255,255," + a + ")");
    g.fillStyle = l;
    g.fillRect(0, 0, 128, 128);
  });
  const haloMat = new SpriteMaterial({ map: haloMap, color: 16756042, opacity: 0.52, blending: AdditiveBlending, depthWrite: false });
  function lamp(x, y, z, h) {
    cyl(x, (y + h) / 2, z, 0.018, h - y, black);
    cyl(x, y, z, 0.108, 0.36, glow);
    for (const j of [-1, 1]) cyl(x, y + j * 0.19, z, 0.145, 0.06, gold2);
    mesh(new CylinderGeometry(0.11, 0.305, 0.19, 12), panel, x, y + 0.27, z);
    cyl(x, y + 0.18, z, 0.307, 0.027, gold2);
    orb(x, y - 0.24, z, 0.075, 0.11, 0.075, copper);
    for (let a = 0; a < tau; a += tau / 4) cyl(x + Math.sin(a) * 0.117, y, z + Math.cos(a) * 0.117, 0.013, 0.39, dark);
    const s = new Sprite(haloMat);
    s.position.set(x, y, z + 0.11);
    s.scale.setScalar(1.7);
    fixed.add(s);
  }
  const occlusion = new MeshBasicMaterial({ map: haloMap, color: 2887957, transparent: true, depthWrite: false, opacity: 0.85 });
  function ao(x, z, w, d, y = 0.014) {
    mesh(new PlaneGeometry(w, d), occlusion, x, y, z).rotation.x = -Math.PI / 2;
  }
  function print(x, y, z, w, h, ang, draw) {
    const tex = texture(768, Math.round(768 * h / w), draw);
    const m = mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map: tex }), x, y, z);
    m.rotation.y = ang;
    m.receiveShadow = true;
  }
  function sign(x, y, z, w, h, ang, label) {
    box(x, y, z, w + 0.1, h + 0.1, 0.085, dark).rotation.y = ang;
    print(x + 0.05 * Math.sin(ang), y, z + 0.05 * Math.cos(ang), w, h, ang, (g, W, H) => {
      g.fillStyle = "#103941";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#db9f50";
      g.lineWidth = 5;
      g.strokeRect(5, 5, W - 10, H - 10);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#ffe3a8";
      g.font = "bold " + Math.min(H * 0.6, W / label.length * 1.15) + "px Georgia,serif";
      g.fillText(label, W / 2, H * 0.53, W * 0.87);
    });
  }
  function plant(x, y, z, s, flowers = false) {
    mesh(new CylinderGeometry(0.34, 0.235, 0.55, 12), copper, x, y + 0.275 * s, z, s, s, s);
    for (const [v2, r, col] of [[0.47, 0.37, dark], [0.51, 0.37, gold2], [0.15, 0.291, paint], [0.06, 0.27, wood]])
      cyl(x, y + v2 * s, z, r * s, 0.045 * s, col);
    cyl(x, y + 0.555 * s, z, 0.318 * s, 0.01 * s, dark);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = (0.44 + random() * 0.38) * s, b = (0.55 + random()) * s * (1 - i / 20);
      const p = V(x, y + 0.52 * s, z), q = V(x + Math.sin(a) * r, y + 0.52 * s + b, z + Math.cos(a) * r);
      const m = orb(
        (x + q.x) / 2,
        (p.y + q.y) / 2,
        (z + q.z) / 2,
        0.144 * s,
        p.distanceTo(q) * 0.53,
        0.048 * s,
        [2651488, 5543745, 10078536, 2126947, 9681222][i % 5]
      );
      m.rotation.order = "YXZ";
      m.rotation.y = a;
      m.rotation.x = Math.atan2(r, b);
      if (flowers && i % 3 === 0) {
        bar(p, q, 0.014 * s, 7768383);
        for (let j = 0; j < 5; j++) orb(q.x + 0.078 * s * Math.sin(j * tau / 5), q.y + 0.075 * s * Math.cos(j * tau / 5), q.z, 0.068 * s, 0.065 * s, 0.045 * s, i % 2 ? 16737604 : 16761170);
        orb(q.x, q.y, q.z + 0.05 * s, 0.053 * s, 0.052 * s, 0.04 * s, glint);
      }
    }
    ao(x, z, 1.6 * s, 1.4 * s, y + 0.012);
  }
  function floor(x, z, w, d) {
    box(x, -0.14, z, w, 0.19, d, dark);
    const planks = [11430209, 12023370, 11298106, 12351307, 13535571, 11957069, 12681041];
    const n = Math.round(d / 0.355);
    for (let i = 0; i < n; i++) {
      let left = x - w / 2;
      while (left < x + w / 2 - 1e-3) {
        const width = Math.min(x + w / 2 - left, 2.15 + random() * 2.4);
        box(left + width / 2, -0.03, z - d / 2 + (i + 0.5) * d / n, width - 0.012, 0.06, d / n - 9e-3, planks[Math.floor(random() * planks.length)]);
        left += width;
      }
    }
  }
  floor(0, 0, 10, 12);
  floor(-8.5, 0, 7, 8);
  floor(9, 0, 8, 10);
  for (const s of [-1, 1]) {
    box(4.59 * s, 6e-3, 0, 0.095, 0.012, 11.9, dark);
    box(4.48 * s, 6e-3, 0, 0.033, 0.012, 11.9, gold2);
    box(0, 6e-3, 5.67 * s, 9.2, 0.012, 0.08, dark);
    box(0, 6e-3, 5.56 * s, 9, 0.012, 0.04, gold2);
    const z = s * 6.08;
    for (const [y, h, c] of [[0.42, 0.84, panel], [0.14, 0.24, dark], [0.79, 0.16, wood], [0.885, 0.03, glint], [4.49, 0.23, panel], [4.33, 0.22, dark], [4.21, 0.05, gold2]])
      box(0, y, z, 10, h, 0.28, c);
    for (let j = -4; j <= 4; j++) {
      box(j, 2.57, z, 0.084, 3.52, 0.136, j % 2 ? panel : wood);
      box(j, 0.47, z - 0.15 * s, 0.055, 0.59, 0.044, teal);
    }
    for (const y of [1.31, 3.65]) box(0, y, z, 10, 0.074, 0.14, wood);
    for (const x of [-4.5, 4.5]) box(x, 2.59, z, 1.04, 3.46, 0.18, teal);
    for (let i = -4; i < 4; i++) {
      const x = i + 0.5;
      for (const j of [-1, 1]) bar(V(x, 3.65, z), V(x + j * 0.47, 4.14, z), 0.027, gold2);
    }
    const pitch = Math.atan(0.52);
    for (const zz of [-5.94, -3, 0, 3, 5.94]) {
      box(s * 2.5, 5.63, zz, 5.75, 0.205, 0.175, wood).rotation.z = -pitch * s;
      box(s * 2.5, 5.49, zz, 5.75, 0.045, 0.18, gold2).rotation.z = -pitch * s;
      if (zz === 0) continue;
      box(s * 4.86, 2.23, zz, 0.255, 4.46, 0.255, panel);
      for (const [v2, b, col] of [[0.3, 0.6, dark], [0.63, 0.07, gold2], [3.57, 0.12, gold2], [4.15, 0.36, wood]]) box(s * 4.86, v2, zz, 0.367, b, 0.36, col);
      box(s * 4.12, 4.03, zz, 2.08, 0.155, 0.19, wood).rotation.z = -0.72 * s;
    }
    for (let i = 1; i < 5; i++) box(s * i, 6.91 - i * 0.52, 0, 0.074, 0.09, 12, wood);
    if (s === 1) for (const zz of [-6, 6]) {
      const g = new Shape();
      g.moveTo(-5, 4.37);
      g.lineTo(0, 6.93);
      g.lineTo(5, 4.37);
      const face = mesh(new ShapeGeometry(g), panel, 0, 0, zz);
      face.rotation.y = zz === 6 ? Math.PI : 0;
      for (let x = -4; x <= 4; x++) box(x, 5.57 - 0.26 * Math.abs(x), zz - 0.05 * Math.sign(zz), 0.07, 2.47 - 0.52 * Math.abs(x), 0.1, teal);
    }
    box(s * 4.89, 4.36, 0, 0.29, 0.25, 12, wood);
  }
  box(0, 6.88, 0, 0.19, 0.23, 12, dark);
  box(-12.125, 2.2, 0, 0.25, 4.4, 8, 15119999);
  box(-8.5, 4.48, 0, 7, 0.16, 8, paint);
  box(-8.5, 2.2, 4.115, 7, 4.4, 0.23, 15119999);
  for (const [y, h] of [[0.625, 1.25], [4.14, 0.52]]) box(-8.5, y, -4.1, 7, h, 0.2, panel);
  for (const x of [-11.28, -5.72]) box(x, 2.2, -4.1, 1.45, 4.4, 0.2, panel);
  for (const y of [1.29, 3.84]) box(-8.5, y, -4, 4.37, 0.135, 0.28, wood);
  for (const x of [-10.5, -9.5, -8.5, -7.5, -6.5]) box(x, 2.55, -4, 0.09, 2.68, 0.14, wood);
  for (let i = -11; i <= -6; i++) box(i, 4.34, 0, 0.145, 0.165, 8, wood);
  for (const s of [-1, 1]) {
    box(-5.11, 2.2, 4 * s, 0.22, 4.4, 4, panel);
    box(-4.98, 2.13, 2.03 * s, 0.245, 4.25, 0.26, wood);
    box(-4.84, 2.13, 2.03 * s, 0.041, 4.25, 0.047, gold2);
    box(-4.94, 3.21, 1.49 * s, 0.24, 0.178, 1.54, dark).rotation.x = 0.72 * s;
    box(5, 2.21, 5.52 * s, 0.17, 4.42, 1.04, panel);
  }
  box(-5, 3.965, 0, 0.3, 0.76, 4, wood);
  sign(-4.8, 3.93, 0, 3, 0.48, Math.PI / 2, "HERBARIUM");
  lamp(-7.9, 3, 0, 4.4);
  lamp(-10.6, 2.84, 1, 4.4);
  const west = new Group();
  fixed.add(west);
  workshop(west);
  const Z = -3.62, Y = 1.91;
  for (const [r, b, z, c] of [[1.98, 0.13, 0, dark], [1.99, 0.088, 0.09, gold2], [1.875, 0.04, 0.085, glint], [1.82, 0.051, 0, teal], [2.16, 0.034, 0, gold2]]) ring(0, Y, Z + z, r, b, c);
  for (let i = 0; i < 64; i++) {
    const a = i * tau / 64, x = Math.sin(a), y = Math.cos(a), big = i % 4 === 0;
    box(x * 2.005, Y + y * 2.005, Z + 0.185, big ? 0.066 : 0.032, big ? 0.238 : 0.105, 0.044, big ? glint : wood).rotation.z = -a;
    if (i % 8 === 0) {
      orb(x * 2.13, Y + y * 2.13, Z + 0.03, 0.163, 0.163, 0.144, panel);
      orb(x * 2.13, Y + y * 2.13, Z + 0.16, 0.104, 0.104, 0.06, glint);
    }
  }
  for (const s of [-1, 1]) {
    const x = 2.36 * s;
    box(x, 0.19, Z, 0.88, 0.38, 0.99, dark);
    box(x, 0.38, Z, 0.81, 0.094, 0.93, gold2);
    box(x, 1.2, Z, 0.57, 1.62, 0.66, panel);
    for (const [y, r, h, c] of [[0.49, 0.42, 0.11, copper], [1.86, 0.432, 0.23, wood], [2.02, 0.448, 0.12, gold2], [2.43, 0.237, 0.84, glow], [2.85, 0.361, 0.13, gold2], [2.99, 0.316, 0.18, panel], [3.11, 0.208, 0.11, copper], [3.25, 0.053, 0.25, gold2]]) cyl(x, y, Z, r, h, c);
    for (let i = 0; i < 6; i++) cyl(x + 0.282 * Math.cos(i * tau / 6), 2.45, Z + 0.282 * Math.sin(i * tau / 6), 0.025, 0.8, black);
    for (let i = 0; i < 7; i++) box(x, 0.71 + 0.082 * i, Z + 0.34, 0.42, 0.035, 0.032, black);
    ring(x, 1.55, Z + 0.35, 0.174, 0.031, gold2);
    cyl(x, 1.55, Z + 0.35, 0.163, 0.04, paint).rotation.x = Math.PI / 2;
    box(x, 1.55, Z + 0.387, 0.022, 0.252, 0.024, black).rotation.z = 0.71 * s;
    bar(V(x, 1.03, Z), V(x * 1.61, 1.03, Z - 0.52), 0.092, copper);
    cyl(x * 1.61, 0.52, Z - 0.52, 0.091, 1.05, copper);
    orb(x * 1.61, 1.03, Z - 0.52, 0.12, 0.12, 0.12, gold2);
    ao(x, Z, 2.3, 2);
    plant(s * 3.94, 0, -4.92, 1.47, true);
    plant(s * 3.35, 0, -3.71, 0.82);
    lamp(s * 3.46, 3.26, -2.97, 5.1);
    lamp(s * 3.43, 3.1, 3, 5.1);
    const bx = 3.43 * s;
    const banner = texture(256, 704, (g, W, H) => {
      g.fillStyle = "#165664";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#edb960";
      g.lineWidth = 6;
      g.strokeRect(13, 0, W - 26, H - 25);
      g.translate(128, 291);
      g.beginPath();
      g.arc(0, 0, 81, 0, tau);
      g.stroke();
      g.fillStyle = "#ffdd85";
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        g.moveTo(0, -106);
        g.lineTo(-12, -48);
        g.lineTo(0, -10);
        g.lineTo(12, -48);
        g.fill();
        g.rotate(tau / 8);
      }
      for (let j = 0; j < 5; j++) {
        g.beginPath();
        g.arc(0, 145 + j * 37, 9 - j, 0, tau);
        g.fill();
      }
    });
    mesh(new PlaneGeometry(0.78, 2.15), new MeshLambertMaterial({ map: banner, side: DoubleSide }), bx, 3.08, -5.51);
    bar(V(bx - 0.52, 4.19, -5.51), V(bx + 0.52, 4.19, -5.51), 0.055, gold2);
  }
  const dial = texture(1024, 1024, (g) => {
    g.translate(512, 512);
    g.fillStyle = "#1b4a50";
    g.beginPath();
    g.arc(0, 0, 510, 0, tau);
    g.fill();
    for (const [r, w, c] of [[502, 11, "#a2422f"], [483, 17, "#e8a851"], [412, 6, "#fbbf63"], [383, 3, "#b4874e"], [278, 7, "#42807a"], [92, 10, "#ffc772"]]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, tau);
      g.stroke();
    }
    for (let i = 0; i < 96; i++) {
      g.fillStyle = i % 4 ? "#b98e5a" : "#ffcc72";
      g.fillRect(-3, 425, 6, i % 4 ? 17 : 37);
      g.rotate(tau / 96);
    }
    for (let i = 0; i < 16; i++) {
      for (const s of [-1, 1]) {
        g.fillStyle = s > 0 ? "#bd653d" : "#ffcc72";
        g.beginPath();
        g.moveTo(0, 48);
        g.lineTo(s * 47, 115);
        g.lineTo(0, i % 2 ? 213 : 362);
        g.fill();
      }
      g.rotate(tau / 16);
    }
  });
  const mat = new MeshLambertMaterial({ map: dial, alphaTest: 0.4 });
  const carpet = mesh(new PlaneGeometry(4.93, 4.93), mat, 0, 0.012, -2.59);
  carpet.rotation.x = -Math.PI / 2;
  carpet.receiveShadow = true;
  box(-2.45, 0.265, 4.88, 3.54, 0.53, 1.16, wood);
  box(-2.45, 0.87, 5.39, 3.48, 0.91, 0.28, panel);
  for (let i = 0; i < 3; i++) {
    const x = -3.54 + i * 1.09;
    box(x, 0.58, 4.8, 1.06, 0.245, 0.966, 4165512);
    box(x, 0.997, 5.195, 1.06, 0.71, 0.216, teal).rotation.x = 0.167;
    if (i !== 1) {
      const cushion = box(x, 1, 4.91, 0.616, 0.605, 0.22, i === 0 ? 16038994 : 15690052);
      cushion.rotation.set(-0.21, 0, i ? 0.27 : -0.23);
      box(x, 1, 4.8, 0.21, 0.21, 0.051, paint).rotation.z = 0.785;
    }
  }
  for (const x of [-4.16, -0.74]) box(x, 0.54, 4.88, 0.163, 0.752, 1.22, panel);
  ao(-2.45, 4.87, 5.5, 2.74);
  plant(0.16, 0, 5.2, 1.11);
  for (const x of [1.36, 4.04]) for (const z of [4.59, 5.35]) box(x, 0.45, z, 0.13, 0.9, 0.13, dark);
  box(2.72, 0.85, 4.99, 3.01, 0.155, 1.08, wood);
  box(2.72, 0.907, 4.99, 3.06, 0.053, 1.111, gold2);
  cyl(3.35, 0.995, 4.99, 0.234, 0.137, dark);
  cyl(3.35, 1.112, 4.99, 0.046, 0.166, gold2);
  ring(3.35, 1.584, 4.99, 0.46, 0.025, gold2);
  orb(3.35, 1.584, 4.99, 0.393, 0.393, 0.393, 3903902);
  for (let j = 0; j < 5; j++) ring(3.35, 1.584, 4.99, 0.397, 7e-3, glint).rotation.set(0.32, j * 0.628, 0.14);
  for (let i = 0; i < 16; i++) {
    const a = 2.4 * i, b = 1.48 * Math.sin(4 * i);
    orb(3.35 + 0.338 * Math.sin(a) * Math.cos(b), 1.584 + 0.338 * Math.sin(b), 4.99 + 0.338 * Math.cos(a) * Math.cos(b), 0.116, 0.106, 0.119, 9284693);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 0.41;
    box(2, 1.011 + 0.106 * i, 4.99, 0.6, 0.095, 0.47, [wood, teal, copper, dark][i]).rotation.y = a;
    box(2, 1.011 + 0.106 * i, 4.99, 0.615, 0.055, 0.46, paint).rotation.y = a;
  }
  plant(4.04, 0.94, 4.95, 0.48, true);
  ao(2.7, 4.98, 4.65, 2.11);
  for (const s of [-1, 1]) {
    for (let x = 5; x < 13.2; x += 2) box(x, 0.48, 4.87 * s, 0.157, 0.96, 0.157, teal);
    for (const y of [0.26, 0.89]) box(9, y, 4.87 * s, 8.19, 0.088, 0.17, y > 0.8 ? wood : gold2);
    for (let i = 0; i < 3; i++) plant(6 + i * 2.24, 0, 4.18 * s, 0.79 + i * 0.13, true);
  }
  for (let z = -4.87; z < 5; z += 1.948) box(12.9, 0.48, z, 0.157, 0.96, 0.157, panel);
  for (const y of [0.26, 0.89]) box(12.9, y, 0, 0.15, 0.088, 9.91, y > 0.8 ? wood : gold2);
  const joint = V(11.23, 1.53, -1.76), aim = V(0.89, 0.34, -0.26).normalize();
  for (let i = 0; i < 3; i++) bar(joint, V(joint.x + 0.65 * Math.cos(i * tau / 3), 0, joint.z + 0.65 * Math.sin(i * tau / 3)), 0.056, wood);
  for (const [a, b, r, c] of [[-0.69, -0.4, 0.077, black], [-0.42, 0.09, 0.128, gold2], [0, 0.83, 0.157, panel], [0.79, 0.94, 0.19, gold2], [0.941, 0.96, 0.155, black], [-0.46, -0.38, 0.149, copper], [0.4, 0.47, 0.169, gold2]]) {
    bar(joint.clone().addScaledVector(aim, a), joint.clone().addScaledVector(aim, b), r, c);
  }
  const east = new Group(), south = new Group();
  for (const m of [...fixed.children]) {
    if (m === west) continue;
    if (m.position.x > 5.25) east.add(m);
    else if (m.position.z > 3.8) south.add(m);
  }
  west.removeFromParent();
  for (const wing of [east, south, west]) {
    scene.add(wing);
    batch(wing);
  }
  batch(fixed);
}

// ../biomesss/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js
function mergeGeometries(geometries, useGroups = false) {
  const isIndexed = geometries[0].index !== null;
  const attributesUsed = new Set(Object.keys(geometries[0].attributes));
  const morphAttributesUsed = new Set(Object.keys(geometries[0].morphAttributes));
  const attributes = {};
  const morphAttributes = {};
  const morphTargetsRelative = geometries[0].morphTargetsRelative;
  const mergedGeometry = new BufferGeometry();
  mergedGeometry.morphTargetsRelative = morphTargetsRelative;
  let offset = 0;
  for (let i = 0; i < geometries.length; ++i) {
    const geometry = geometries[i];
    let attributesCount = 0;
    let morphAttributesCount = 0;
    if (isIndexed !== (geometry.index !== null)) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.");
      return null;
    }
    for (const name in geometry.attributes) {
      if (!attributesUsed.has(name)) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + '. All geometries must have compatible attributes; make sure "' + name + '" attribute exists among all geometries, or in none of them.');
        return null;
      }
      if (attributes[name] === void 0) attributes[name] = [];
      attributes[name].push(geometry.attributes[name]);
      attributesCount++;
    }
    if (attributesCount !== attributesUsed.size) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". Make sure all geometries have the same number of attributes.");
      return null;
    }
    if (morphTargetsRelative !== geometry.morphTargetsRelative) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". .morphTargetsRelative must be consistent throughout all geometries.");
      return null;
    }
    for (const name in geometry.morphAttributes) {
      if (!morphAttributesUsed.has(name)) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ".  .morphAttributes must be consistent throughout all geometries.");
        return null;
      }
      if (geometry.morphAttributes[name].length !== geometries[0].morphAttributes[name].length) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + '. All geometries must have the same number of morph targets for the "' + name + '" morph attribute.');
        return null;
      }
      if (morphAttributes[name] === void 0) morphAttributes[name] = [];
      morphAttributes[name].push(geometry.morphAttributes[name]);
      morphAttributesCount++;
    }
    if (morphAttributesCount !== morphAttributesUsed.size) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". Make sure all geometries have the same number of morph attributes.");
      return null;
    }
    if (useGroups) {
      let count;
      if (isIndexed) {
        count = geometry.index.count;
      } else if (geometry.attributes.position !== void 0) {
        count = geometry.attributes.position.count;
      } else {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + i + ". The geometry must have either an index or a position attribute");
        return null;
      }
      mergedGeometry.addGroup(offset, count, i);
      offset += count;
    }
  }
  if (isIndexed) {
    let indexOffset = 0;
    const mergedIndex = [];
    for (let i = 0; i < geometries.length; ++i) {
      const index = geometries[i].index;
      for (let j = 0; j < index.count; ++j) {
        mergedIndex.push(index.getX(j) + indexOffset);
      }
      indexOffset += geometries[i].attributes.position.count;
    }
    mergedGeometry.setIndex(mergedIndex);
  }
  for (const name in attributes) {
    const mergedAttribute = mergeAttributes(attributes[name]);
    if (!mergedAttribute) {
      console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + name + " attribute.");
      return null;
    }
    mergedGeometry.setAttribute(name, mergedAttribute);
  }
  for (const name in morphAttributes) {
    const numMorphTargets = morphAttributes[name][0].length;
    if (numMorphTargets === 0) continue;
    mergedGeometry.morphAttributes = mergedGeometry.morphAttributes || {};
    mergedGeometry.morphAttributes[name] = [];
    for (let i = 0; i < numMorphTargets; ++i) {
      const morphAttributesToMerge = [];
      for (let j = 0; j < morphAttributes[name].length; ++j) {
        morphAttributesToMerge.push(morphAttributes[name][j][i]);
      }
      const mergedMorphAttribute = mergeAttributes(morphAttributesToMerge);
      if (!mergedMorphAttribute) {
        console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + name + " morphAttribute.");
        return null;
      }
      mergedGeometry.morphAttributes[name].push(mergedMorphAttribute);
    }
  }
  return mergedGeometry;
}
function mergeAttributes(attributes) {
  let TypedArray;
  let itemSize;
  let normalized;
  let gpuType = -1;
  let arrayLength = 0;
  for (let i = 0; i < attributes.length; ++i) {
    const attribute = attributes[i];
    if (TypedArray === void 0) TypedArray = attribute.array.constructor;
    if (TypedArray !== attribute.array.constructor) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.");
      return null;
    }
    if (itemSize === void 0) itemSize = attribute.itemSize;
    if (itemSize !== attribute.itemSize) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.");
      return null;
    }
    if (normalized === void 0) normalized = attribute.normalized;
    if (normalized !== attribute.normalized) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.");
      return null;
    }
    if (gpuType === -1) gpuType = attribute.gpuType;
    if (gpuType !== attribute.gpuType) {
      console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.");
      return null;
    }
    arrayLength += attribute.count * itemSize;
  }
  const array = new TypedArray(arrayLength);
  const result = new BufferAttribute(array, itemSize, normalized);
  let offset = 0;
  for (let i = 0; i < attributes.length; ++i) {
    const attribute = attributes[i];
    if (attribute.isInterleavedBufferAttribute) {
      const tupleOffset = offset / itemSize;
      for (let j = 0, l = attribute.count; j < l; j++) {
        for (let c = 0; c < itemSize; c++) {
          const value = attribute.getComponent(j, c);
          result.setComponent(j + tupleOffset, c, value);
        }
      }
    } else {
      array.set(attribute.array, offset);
    }
    offset += attribute.count * itemSize;
  }
  if (gpuType !== void 0) {
    result.gpuType = gpuType;
  }
  return result;
}

// ../biomesss/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js
var _tempNormal = new Vector3();
function getUv(faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength) {
  const totArcLength = 2 * Math.PI * radius / 4;
  const centerLength = Math.max(sideLength - 2 * radius, 0);
  const halfArc = Math.PI / 4;
  _tempNormal.copy(normal);
  _tempNormal[projectionAxis] = 0;
  _tempNormal.normalize();
  const arcUvRatio = 0.5 * totArcLength / (totArcLength + centerLength);
  const arcAngleRatio = 1 - _tempNormal.angleTo(faceDirVector) / halfArc;
  if (Math.sign(_tempNormal[uvAxis]) === 1) {
    return arcAngleRatio * arcUvRatio;
  } else {
    const lenUv = centerLength / (totArcLength + centerLength);
    return lenUv + arcUvRatio + arcUvRatio * (1 - arcAngleRatio);
  }
}
var RoundedBoxGeometry = class _RoundedBoxGeometry extends BoxGeometry {
  /**
   * Constructs a new rounded box geometry.
   *
   * @param {number} [width=1] - The width. That is, the length of the edges parallel to the X axis.
   * @param {number} [height=1] - The height. That is, the length of the edges parallel to the Y axis.
   * @param {number} [depth=1] - The depth. That is, the length of the edges parallel to the Z axis.
   * @param {number} [segments=2] - Number of segments that form the rounded corners.
   * @param {number} [radius=0.1] - The radius of the rounded corners.
   */
  constructor(width = 1, height = 1, depth = 1, segments = 2, radius = 0.1) {
    const totalSegments = segments * 2 + 1;
    radius = Math.min(width / 2, height / 2, depth / 2, radius);
    super(1, 1, 1, totalSegments, totalSegments, totalSegments);
    this.type = "RoundedBoxGeometry";
    this.parameters = {
      width,
      height,
      depth,
      segments,
      radius
    };
    if (totalSegments === 1) return;
    const geometry2 = this.toNonIndexed();
    this.index = null;
    this.attributes.position = geometry2.attributes.position;
    this.attributes.normal = geometry2.attributes.normal;
    this.attributes.uv = geometry2.attributes.uv;
    const position = new Vector3();
    const normal = new Vector3();
    const box = new Vector3(width, height, depth).divideScalar(2).subScalar(radius);
    const positions = this.attributes.position.array;
    const normals = this.attributes.normal.array;
    const uvs = this.attributes.uv.array;
    const faceTris = positions.length / 6;
    const faceDirVector = new Vector3();
    const halfSegmentSize = 0.5 / totalSegments;
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      position.fromArray(positions, i);
      normal.copy(position);
      normal.x -= Math.sign(normal.x) * halfSegmentSize;
      normal.y -= Math.sign(normal.y) * halfSegmentSize;
      normal.z -= Math.sign(normal.z) * halfSegmentSize;
      normal.normalize();
      positions[i + 0] = box.x * Math.sign(position.x) + normal.x * radius;
      positions[i + 1] = box.y * Math.sign(position.y) + normal.y * radius;
      positions[i + 2] = box.z * Math.sign(position.z) + normal.z * radius;
      normals[i + 0] = normal.x;
      normals[i + 1] = normal.y;
      normals[i + 2] = normal.z;
      const side = Math.floor(i / faceTris);
      switch (side) {
        case 0:
          faceDirVector.set(1, 0, 0);
          uvs[j + 0] = getUv(faceDirVector, normal, "z", "y", radius, depth);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "z", radius, height);
          break;
        case 1:
          faceDirVector.set(-1, 0, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "z", "y", radius, depth);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "z", radius, height);
          break;
        case 2:
          faceDirVector.set(0, 1, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "z", radius, width);
          uvs[j + 1] = getUv(faceDirVector, normal, "z", "x", radius, depth);
          break;
        case 3:
          faceDirVector.set(0, -1, 0);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "z", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "z", "x", radius, depth);
          break;
        case 4:
          faceDirVector.set(0, 0, 1);
          uvs[j + 0] = 1 - getUv(faceDirVector, normal, "x", "y", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "x", radius, height);
          break;
        case 5:
          faceDirVector.set(0, 0, -1);
          uvs[j + 0] = getUv(faceDirVector, normal, "x", "y", radius, width);
          uvs[j + 1] = 1 - getUv(faceDirVector, normal, "y", "x", radius, height);
          break;
      }
    }
  }
  /**
   * Factory method for creating an instance of this class from the given
   * JSON object.
   *
   * @param {Object} data - A JSON object representing the serialized geometry.
   * @returns {RoundedBoxGeometry} A new instance.
   */
  static fromJSON(data) {
    return new _RoundedBoxGeometry(
      data.width,
      data.height,
      data.depth,
      data.segments,
      data.radius
    );
  }
};

// src/atlas/device.js
var pi = Math.PI;
var turn = 2 * pi;
var ink2 = 1058615;
var gasket = 1654603;
var petrol = 1402741;
var lagoon = 2399128;
var jade = 9102022;
var cream = 16773575;
var gold3 = 14983485;
var honey = 16764266;
var copper2 = 11098924;
var white = 16776687;
var v = (x, y, z) => new Vector3(x, y, z);
function makeBatch(parent, materials) {
  const groups = /* @__PURE__ */ new Map();
  function put(geo, color, finish = "paint") {
    geo.deleteAttribute("uv");
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    const colors = new Float32Array(3 * n), tint = new Color(color);
    for (let i = 0; i < n; ++i) tint.toArray(colors, 3 * i);
    geo.setAttribute("color", new BufferAttribute(colors, 3));
    if (!groups.has(finish)) groups.set(finish, []);
    groups.get(finish).push(geo);
  }
  function bake() {
    for (const [key, pieces] of groups) {
      const geo = mergeGeometries(pieces, false);
      parent.add(new Mesh(geo, materials[key]));
      for (const piece of pieces) piece.dispose();
    }
    groups.clear();
  }
  return { put, bake };
}
function createDevice() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 2, 0.08, 8);
  const body = new Group();
  scene.add(body);
  scene.add(new HemisphereLight(14940927, 13544640, 1.4));
  const key = new DirectionalLight(16773331, 2.56);
  key.position.set(-4, 5, 3);
  const edge = new DirectionalLight(10680575, 1.66);
  edge.position.set(3, 3, -4);
  scene.add(key, edge);
  const ramp = new DataTexture(new Uint8Array([7, 7, 7, 13, 90, 142, 180, 252]), 8, 1, RedFormat);
  ramp.needsUpdate = true;
  const materials = {
    paint: new MeshToonMaterial({ vertexColors: true, gradientMap: ramp }),
    brass: new MeshPhongMaterial({ vertexColors: true, specular: 16768134, shininess: 32 }),
    line: new MeshBasicMaterial({ vertexColors: true }),
    halo: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    shell: new MeshBasicMaterial({ vertexColors: true, side: BackSide })
  };
  const { put, bake } = makeBatch(body, materials);
  function roll(z0, z1, r, b, color, finish = "paint", cap = false, outline = false, x = 0, y = 0, n = 32) {
    b = Math.min(b, (z1 - z0) * 0.45);
    const points = b ? [[r - b, z0], [r, z0 + b], [r, z1 - b], [r - b, z1]] : [[r, z0], [r, z1]];
    const g = new LatheGeometry(points.map((p) => new Vector2(...p)), n).rotateX(pi / 2);
    if (outline) {
      const s = 1 + 0.011 / r;
      put(g.clone().scale(s, s, 1).translate(x, y, 0), ink2, "shell");
    }
    put(g.translate(x, y, 0), color, finish);
    if (cap) put(new CircleGeometry(r - b, n).translate(x, y, z1), color, finish);
  }
  function band(z, r, width, color, finish = "brass") {
    roll(z - width * 0.5, z + width * 0.5, r, 5e-3, color, finish, true);
  }
  function hoop(x, y, z, r, tube, color, finish = "brass", start = 0, arc = turn) {
    put(new TorusGeometry(r, tube, 6, 32, arc).rotateZ(start).translate(x, y, z), color, finish);
  }
  function box(x, y, z, w, h, d, angle, color, finish = "paint", bevel = 0) {
    const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new BoxGeometry(w, h, d);
    put(g.rotateZ(angle).translate(x, y, z), color, finish);
  }
  function panel2(a, r, z, w, h, d, color, finish = "paint", bevel = 0) {
    box(Math.cos(a) * r, Math.sin(a) * r, z, w, h, d, a - pi / 2, color, finish, bevel);
  }
  function oval2(p, s, color, finish = "paint", angle = 0, outline = 0) {
    const g = new SphereGeometry(1, 12, 8);
    if (outline) put(g.clone().scale(...s.map((t) => t + outline)).rotateZ(angle).translate(...p), ink2, "shell");
    put(g.scale(...s).rotateZ(angle).translate(...p), color, finish);
  }
  function pipe(points, r, color, finish = "paint", n = 12) {
    const curve = new CatmullRomCurve3(points.map((p) => v(...p)));
    put(new TubeGeometry(curve, n, r, 7, false), color, finish);
  }
  function stud(x, y, z, r, angle) {
    roll(z, z + 0.014, r, 4e-3, honey, "brass", true, false, x, y, 8);
    box(x, y, z + 0.015, r * 1.32, 6e-3, 3e-3, angle, ink2, "line");
  }
  roll(-2.31, -1.76, 0.225, 0.027, gasket, "paint", true, true);
  roll(-2.28, -2.08, 0.259, 0.026, petrol, "paint", true, true);
  band(-2.25, 0.269, 0.041, gold3);
  band(-2.16, 0.264, 0.016, honey);
  band(-2.07, 0.25, 0.036, ink2, "line");
  band(-2.035, 0.244, 0.042, white, "halo");
  roll(-2, -1.73, 0.231, 0.018, copper2, "brass");
  for (let i = 0; i < 16; ++i) {
    const a = i * turn / 16;
    panel2(a, 0.229, -1.873, 0.058, 0.013, 0.213, ink2, "line");
    panel2(a + 0.17, 0.243, -1.873, 0.033, 0.03, 0.217, honey, "brass");
  }
  band(-2, 0.259, 0.032, gold3);
  band(-1.756, 0.263, 0.054, gold3);
  roll(-1.74, -1.53, 0.257, 0.028, jade, "paint", true, true);
  band(-1.685, 0.26, 0.019, cream, "line");
  band(-1.552, 0.263, 0.032, ink2, "line");
  roll(-1.56, -0.52, 0.226, 0.021, petrol, "paint", true, true);
  for (const a of [0.62, 2.82]) {
    panel2(a, 0.229, -1.075, 0.116, 0.039, 0.947, gasket, "paint", 0.017);
    panel2(a, 0.257, -1.075, 0.057, 0.018, 0.881, white, "halo", 8e-3);
    for (const z of [-1.46, -1.35, -0.78, -0.67])
      panel2(a, 0.256, z, 0.129, 0.043, 0.032, gold3, "brass", 7e-3);
  }
  band(-1.477, 0.238, 0.026, gold3);
  band(-0.683, 0.248, 0.036, copper2);
  band(-0.645, 0.251, 0.05, white, "halo");
  roll(-0.618, -0.035, 0.321, 0.043, cream, "paint", true, true);
  band(-0.584, 0.319, 0.042, gasket, "line");
  band(-0.542, 0.332, 0.042, gold3);
  band(-0.491, 0.326, 0.019, lagoon, "paint");
  band(-0.168, 0.328, 0.013, ink2, "line");
  roll(-0.151, 0.052, 0.338, 0.031, petrol, "paint", true, true);
  band(-0.123, 0.34, 0.02, jade, "paint");
  band(-0.075, 0.344, 0.024, ink2, "line");
  band(-0.036, 0.345, 0.043, gold3);
  band(4e-3, 0.341, 0.019, honey);
  for (let i = 0; i < 7; ++i) {
    const a = 1.02 + i * 0.296;
    panel2(a, 0.32, -0.325, 0.052, 0.021, 0.198, ink2, "line", 0.01);
    panel2(a, 0.33, -0.315, 0.021, 0.01, 0.142, lagoon, "paint");
  }
  for (const a of [0.59, 3.22]) {
    panel2(a, 0.321, -0.354, 0.116, 0.055, 0.301, petrol, "paint", 0.026);
    panel2(a, 0.353, -0.35, 0.046, 0.017, 0.225, honey, "brass", 8e-3);
  }
  const gx = -0.064, gy = 0.064;
  roll(0.043, 0.067, 0.296, 0.01, gasket, "paint", true);
  hoop(0, 0, 0.065, 0.295, 8e-3, jade, "paint");
  roll(0.064, 0.097, 0.207, 0.012, ink2, "line", true, false, gx, gy);
  roll(0.083, 0.123, 0.195, 0.012, honey, "brass", true, false, gx, gy);
  hoop(gx, gy, 0.123, 0.177, 0.012, gold3);
  roll(0.122, 0.128, 0.166, 0, 1127494, "line", true, false, gx, gy);
  hoop(gx, gy, 0.13, 0.147, 6e-3, jade, "line", 0.02 * pi, 0.96 * pi);
  hoop(gx, gy, 0.131, 0.148, 9e-3, white, "halo", 0.49 * pi, 0.51 * pi);
  hoop(gx, gy, 0.131, 0.147, 7e-3, 16740412, "line", -0.19 * pi, 0.2 * pi);
  for (let i = 0; i <= 18; ++i) {
    const a = pi * (1.2 - 1.4 * i / 18), major = i % 3 === 0;
    box(
      gx + 0.121 * Math.cos(a),
      gy + 0.121 * Math.sin(a),
      0.132,
      major ? 0.028 : 0.015,
      major ? 9e-3 : 6e-3,
      5e-3,
      a,
      major ? cream : jade,
      "line"
    );
  }
  roll(0.138, 0.16, 0.028, 5e-3, honey, "brass", true, false, gx, gy, 16);
  const needle = new Group();
  needle.position.set(gx, gy, 0.139);
  const arrow2 = new Mesh(
    new ConeGeometry(0.014, 0.16, 5).rotateZ(-pi / 2).translate(0.048, 0, 0),
    new MeshBasicMaterial({ color: 16745290 })
  );
  needle.add(arrow2);
  body.add(needle);
  for (const a of [0.24, 1.24, 1.91, 2.58, 3.32])
    stud(0.274 * Math.cos(a), 0.274 * Math.sin(a), 0.067, 0.016, a + 0.6);
  box(0.205, -0.053, 0.076, 0.079, 0.151, 0.049, -0.23, ink2, "line", 0.018);
  for (let i = -1; i <= 1; i++) box(
    0.205 + 9e-3 * i,
    -0.053 + 0.041 * i,
    0.104,
    0.047,
    0.019,
    0.016,
    -0.23,
    i === -1 ? copper2 : white,
    i === -1 ? "brass" : "halo"
  );
  for (const s of [-1, 1]) oval2(
    [gx + 0.025 * s, gy - 0.072, 0.132],
    [0.014, 0.035, 5e-3],
    jade,
    "line",
    -0.81 * s
  );
  const cx = -0.118, cy = 0.373, cz = -1.08;
  box(-0.077, 0.212, cz, 0.209, 0.092, 0.43, 0.34, ink2, "line", 0.027);
  box(-0.083, 0.244, cz, 0.19, 0.053, 0.399, 0.34, lagoon, "paint", 0.024);
  for (const dz of [-0.218, 0.218]) {
    pipe([
      [-0.249, 0.013, cz + dz],
      [-0.256, 0.145, cz + dz],
      [-0.185, 0.23, cz + dz],
      [-0.041, 0.271, cz + dz],
      [0.123, 0.199, cz + dz]
    ], 0.022, gold3, "brass");
  }
  hoop(cx, cy, cz - 0.156, 0.198, 0.015, copper2);
  hoop(cx, cy, cz - 0.143, 0.198, 8e-3, honey);
  hoop(cx, cy, cz - 0.139, 0.168, 9e-3, white, "halo", -0.14 * pi, 1.18 * pi);
  for (const s of [-1, 1]) {
    const x = cx + s * 0.191;
    pipe([
      [x, cy, cz - 0.17],
      [x, cy, cz + 0.021],
      [x - 0.015 * s, cy - 0.032, cz + 0.119],
      [x - 0.05 * s, cy - 0.121, cz + 0.165]
    ], 0.014, honey, "brass");
    stud(x, cy, cz + 0.028, 0.024, 0.24 * s);
  }
  const heart = new Group();
  heart.position.set(cx, cy, cz);
  body.add(heart);
  const sprout = makeBatch(heart, materials);
  sprout.put(new OctahedronGeometry(0.087, 1).scale(0.87, 1.31, 0.87), white, "halo");
  sprout.put(new OctahedronGeometry(0.096, 1).scale(0.87, 1.31, 0.87), ink2, "shell");
  for (let i = 0; i < 4; ++i) {
    const a = i * pi * 0.5;
    sprout.put(new SphereGeometry(1, 8, 6).scale(0.027, 0.105, 0.048).rotateZ(-0.79).translate(0.079, -0.042, 0).rotateY(a), i % 2 ? jade : lagoon);
    sprout.put(new SphereGeometry(1, 6, 4).scale(8e-3, 0.082, 9e-3).rotateZ(-0.79).translate(0.096, -0.046, 0).rotateY(a), honey, "brass");
    sprout.put(new OctahedronGeometry(0.016).scale(0.75, 1.6, 0.75).translate(0.125, 0.065 + i % 2 * 0.046, 0).rotateY(a), white, "halo");
  }
  sprout.put(new TorusGeometry(0.125, 6e-3, 5, 28).rotateX(1.28).rotateZ(0.32), white, "halo");
  sprout.bake();
  const wrist = v(-0.352, -0.285, -1.156), axis = v(0.3, 0.81, -0.49).normalize();
  const align = new Quaternion().setFromUnitVectors(v(0, 1, 0), axis);
  function cuff(a, b, r0, r1, tint, finish = "paint") {
    const p = wrist.clone().addScaledVector(axis, (a + b) * 0.5);
    const geo = new CylinderGeometry(r1, r0, b - a, 18).applyQuaternion(align);
    put(geo.translate(p.x, p.y, p.z), tint, finish);
  }
  cuff(-0.87, -0.228, 0.247, 0.178, petrol);
  cuff(-0.318, -0.25, 0.194, 0.21, gasket);
  cuff(-0.252, -0.195, 0.21, 0.177, lagoon);
  cuff(-0.197, -0.171, 0.182, 0.181, ink2, "line");
  cuff(-0.178, -0.087, 0.181, 0.172, jade);
  cuff(-0.104, -0.064, 0.178, 0.174, gold3, "brass");
  cuff(-0.066, 6e-3, 0.16, 0.141, ink2, "line");
  cuff(6e-3, 0.083, 0.141, 0.146, 9127475);
  oval2([-0.282, -0.165, -1.273], [0.161, 0.168, 0.219], 10704951, "paint", -0.62, 9e-3);
  oval2([-0.335, -0.145, -1.293], [0.123, 0.141, 0.174], 13334593, "paint", -0.43, 7e-3);
  for (let i = 0; i < 3; ++i) {
    const z = -1.456 + i * 0.102;
    oval2([-0.239, -0.121, z], [0.09, 0.143, 0.065], 7814192, "paint", -0.53, 6e-3);
  }
  pipe([
    [-0.381, -0.146, -1.292],
    [-0.358, -0.077, -1.25],
    [-0.313, 0.024, -1.151],
    [-0.287, 0.06, -1.04]
  ], 0.081, 7750197);
  oval2([-0.293, 0.041, -1.072], [0.081, 0.084, 0.124], 13137992, "paint", -0.2, 7e-3);
  oval2([-0.354, 0.061, -1.065], [0.032, 0.048, 0.085], 5584433, "paint", -0.21);
  pipe(
    [[-0.421, -0.149, -1.378], [-0.445, -0.111, -1.302], [-0.426, -0.092, -1.235]],
    9e-3,
    15976067,
    "paint",
    6
  );
  bake();
  let swayX = 0, swayY = 0, lastAspect = 0, walk = 0;
  function update(t, dt, aspect, stride = 0, recoil = 0, color = 5963735, yawDelta = 0, pitchDelta = 0) {
    if (aspect > 0 && lastAspect !== aspect) {
      lastAspect = aspect;
      camera.zoom = Math.min(1.075, aspect * 0.515);
      camera.setViewOffset(aspect, 1, 0.25 * (2 * camera.zoom - aspect), 0.38 * (camera.zoom - 1), aspect, 1);
    }
    const delta = Math.min(0.07, Math.max(dt, 0)), damp = Math.exp(-11 * delta);
    swayX = MathUtils.clamp(swayX * damp - yawDelta * 0.26, -0.042, 0.042);
    swayY = MathUtils.clamp(swayY * damp + pitchDelta * 0.22, -0.04, 0.04);
    walk += delta * (6 + stride * 3.5);
    body.position.set(
      0.965 + swayX + 0.017 * Math.sin(walk) * stride,
      -0.823 + swayY + 8e-3 * Math.sin(t * 2.3) + 0.018 * Math.sin(walk * 2) * stride,
      -2.52 + 0.072 * recoil
    );
    body.rotation.set(
      0.073 + 0.081 * recoil - 0.26 * swayY,
      0.036 - 0.24 * swayX,
      -0.019 * stride * Math.cos(walk) + swayX * 0.52
    );
    heart.rotation.set(Math.sin(t * 1.8) * 0.19, t * 1.83 + recoil * 0.47, 0.21 * Math.cos(t * 1.7));
    heart.position.y = cy + 0.013 * Math.sin(t * 3.6) + 0.018 * recoil;
    heart.scale.setScalar(0.965 + 0.05 * Math.sin(t * 4.1) + 0.1 * recoil);
    materials.halo.color.setHex(color).multiplyScalar(1.13 + 0.15 * Math.sin(t * 4.1) + 0.7 * recoil);
    needle.rotation.z = 1.96 + Math.sin(t * 3.4) * 0.055 - stride * 0.13 - recoil * 1.94;
  }
  update(0, 0, 2);
  return { scene, camera, update };
}

// src/atlas/vista.js
var TAU = 2 * Math.PI;
var { sin, cos, sqrt, max, min, abs } = Math;
var clamp = (x) => min(1, max(0, x));
function randomSequence(s) {
  return () => {
    s = Math.imul(1664525, s) + 1013904223 >>> 0;
    return s / 4294967296;
  };
}
function sky(parent) {
  const dome = new Mesh(new SphereGeometry(246, 36, 20), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: (
      /* glsl */
      `
      varying vec3 vRay;
      void main(){
        vRay = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
      }
    `
    ),
    fragmentShader: (
      /* glsl */
      `
      varying vec3 vRay;
      void main(){
        vec3 d = normalize(vRay);
        float sun = max(dot(d,normalize(vec3(9.,7.,-4.))),0.);
        float elev = max(0., d.y);
        vec3 sky = mix(vec3(1.,.896,.69), vec3(.12,.645,.87), smoothstep(-.065, .38,elev));
        sky = mix(sky,vec3(.018,.19,.58),smoothstep(.27,1.03,elev));
        sky = mix(sky,vec3(.38,.79,.88),smoothstep(.0,.47,-d.y));
        sky += vec3(.49,.23,.082)*pow(sun,9.);
        sky += vec3(.62,.47,.21)*pow(sun,87.);
        sky += vec3(1.,1.,.69)*smoothstep(.9984,.99895,sun);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }
    `
    )
  }));
  dome.name = "Sunlit sky";
  dome.frustumCulled = false;
  dome.renderOrder = 999;
  parent.add(dome);
}
function brush(parent) {
  const colors = /* @__PURE__ */ new Map();
  const rgb = (value) => {
    if (value.isColor) return value;
    if (!colors.has(value)) colors.set(value, new Color(value));
    return colors.get(value);
  };
  const blend = (a, b, t) => rgb(a).clone().lerp(rgb(b), clamp(t));
  let positions = [], shades = [], indices = [];
  function point(x, y, z, c) {
    const { r, g, b } = rgb(c);
    shades.push(r, g, b);
    return positions.push(x, y, z) / 3 - 1;
  }
  function tri(a, b, c) {
    indices.push(a, b, c);
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, c, d, a);
  }
  function mesh(name, group = parent) {
    const geo = new BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new Float32BufferAttribute(shades, 3));
    const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
    const obj = new Mesh(geo, mat);
    obj.name = name;
    group.add(obj);
    positions = [];
    shades = [];
    indices = [];
    return obj;
  }
  return { blend, point, quad, tri, mesh };
}
function ridges(draw) {
  const { blend, point, quad, mesh } = draw;
  const profiles = [
    [172, 0.091, 0.196, 9289173, 16773078, 16777199],
    [129, 0.022, 0.137, 6790851, 16117207, 16775647],
    [97, -0.08, 0.17, 5476017, 14741466, 12049113],
    [69, -0.25, 0.18, 3767701, 10803405, 9357489]
  ];
  profiles.forEach(([d, y, amp, cPeak, cFoot, cSun], layer) => {
    const count = 300;
    let prev;
    for (let i = 0; i <= count; i++) {
      const a = TAU * i / count, p = a + layer * 2.0123;
      const u = sin(p * 5) + 0.54 * sin(p * 14 + 1.4) + 0.29 * sin(p * 33 + 0.43) + 0.15 * sin(p * 78 + 1.7) + 0.09 * sin(p * 113);
      const h = d * (y + amp * u * 0.54), r = d * (1 + 0.076 * sin(p * 8) + 0.02 * sin(p * 53));
      const tilt = sin(a + 0.42), lit = (0.66 - 0.29 * tilt) * (0.42 + 0.25 * sin(p * 29 + 1.2) + 0.22 * sin(p * 62));
      const shade = blend(cPeak, cSun, lit * 0.43);
      const snow = layer < 2 && h > d * (0.17 + 0.012 * sin(p * 52));
      const color = snow ? blend(11654368, 16775643, lit * 1.6) : shade;
      const drift = 0.042 * sin(p * 10) + 0.012 * sin(p * 23);
      const summit = point(r * cos(a), h, r * sin(a), color);
      const mid = point((r - 1) * cos(a + drift * 0.32), h - d * (snow ? 0.045 : 0.018), (r - 1) * sin(a + drift * 0.32), color);
      const lower = point((r - 2) * cos(a + drift * 0.36), h - d * (snow ? 0.047 : 0.022), (r - 2) * sin(a + drift * 0.36), shade);
      const base = point((r - 8) * cos(a + drift), h * 0.35 - d * 0.17, (r - 8) * sin(a + drift), blend(shade, cFoot, 0.48));
      const toe = point((r - 11) * cos(a), -d * (0.47 + 0.16 * layer), (r - 11) * sin(a), cFoot);
      if (prev) {
        quad(prev[0], summit, mid, prev[1]);
        quad(prev[1], mid, lower, prev[2]);
        quad(prev[2], lower, base, prev[3]);
        quad(prev[3], base, toe, prev[4]);
      }
      prev = [summit, mid, lower, base, toe];
    }
  });
  mesh("Blue ridgelines");
}
function clouds(draw, rand) {
  const { blend, point, quad, mesh } = draw;
  function bank(a, r, h, w, H, count) {
    const puffs = [];
    for (let j = 0; j < count; j++) {
      const x = (j + 0.5) / count;
      const size = (0.66 + 0.52 * rand()) * (1 - 0.96 * abs(2 * x - 1));
      puffs.push([x, min(x, 1 - x, (0.81 + rand() * 0.86) / count), size]);
    }
    let prev;
    const n = count * 7;
    const sun = 0.5 + 0.5 * cos(a + 0.42);
    const shadow = blend(9553891, 16767928, sun * 0.52);
    const light = blend(15399423, 16775391, sun);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      let peak = 0;
      for (const [x2, b, s] of puffs) peak = max(peak, s * sqrt(max(0, 1 - ((u - x2) / b) ** 2)));
      const y = h + 0.027 * H * sin(32 * u + 4 * a), X = w * (u - 0.5);
      const x = r * cos(a) - sin(a) * X, z = r * sin(a) + cos(a) * X;
      const depth = H * peak;
      const row = [
        point(x, y + depth, z, 16776687),
        point(x, y + depth * 0.84, z, light),
        point(x, y + depth * (0.27 + 0.07 * sin(u * 24) + 0.08 * sin(u * 56)), z, blend(light, shadow, 0.25)),
        point(x, y + depth * (0.22 + 0.07 * sin(u * 24) + 0.08 * sin(u * 56)), z, blend(shadow, light, 0.38)),
        point(x, y - depth * 0.092, z, shadow)
      ];
      if (prev) for (let k = 0; k < 4; k++) quad(prev[k], row[k], row[k + 1], prev[k + 1]);
      prev = row;
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = TAU * (i + 0.12) / 12;
    bank(a, 134, 24 + rand() * 20, 43 + rand() * 49, 10 + rand() * 16, 9);
    bank(a + 0.23, 123, 19 + rand() * 33, 21 + rand() * 41, 0.9 + rand() * 3, 4);
    if (i % 2 === 0) bank(a - 0.52, 103, 54 + rand() * 24, 31 + rand() * 50, 8 + rand() * 12, 6);
    bank(a + 0.14, 49, -10 - rand() * 11, 18 + rand() * 15, 3 + rand() * 5, 7);
  }
  mesh("Painted cloud banks");
}
function islands(draw, rand, falls, rotors) {
  const { blend, point, tri, quad, mesh } = draw;
  const sunflower = 16757831, clay = 14181957, slate = 3557990, bark = 6901836, chalk = 16772817;
  const sunAngle = -Math.atan2(4, 9);
  function island(x, y, z, r, style) {
    const main = style === "mill", haveWater = main || style === "brook";
    const n = r > 5 ? 22 : 13, direction = Math.atan2(-z, -x);
    const mist = clamp((Math.hypot(x, z) - 28) * 68e-4);
    const paint2 = (c) => blend(c, 10145243, mist);
    const grass = paint2(12440660);
    function stack(X, Y, Z, rings, steps = 7, angle = 0.18) {
      let prev2;
      for (const [height, radius, c, dx = 0, dz = 0] of rings) {
        const row = [];
        for (let i = 0; i < steps; i++) {
          const a = angle + i * TAU / steps;
          const shadow = 0.01 + 0.33 * clamp(0.5 - 0.53 * cos(a - sunAngle));
          const color = paint2(blend(c, 2307671, shadow));
          row.push(point(X + radius * cos(a) + dx, Y + height, Z + radius * sin(a) + dz, color));
        }
        if (prev2) for (let i = 0; i < steps; i++) {
          const j = (i + 1) % steps;
          quad(prev2[i], prev2[j], row[j], row[i]);
        }
        prev2 = row;
      }
    }
    const samples = Array.from({ length: n }, () => [0.92 + 0.17 * rand(), rand(), rand()]);
    let prev;
    for (const [height, radius, variance, c1, c2] of [
      [-1.52, 0.024, 0.45, 5731471, 8166568],
      [-0.89, 0.55, 0.23, 3554915, 10320499],
      [-0.53, 0.84, 0.14, 4212328, 13073760],
      [-0.14, 0.96, 0.052, 7426658, 15838827],
      [-0.055, 1, 0.042, 6126660, 12630342],
      [0, 1, 0.039, 8625219, 14999385],
      [0.058, 0.52, 0.058, 11849562, 14538068],
      [0.096, 0, 0, 12440660, 12440660]
    ]) {
      const row = [];
      for (let i = 0; i < n; i++) {
        const a = direction + TAU * i / n;
        const [scale, jitter, tint] = samples[i];
        const f = r * scale * radius;
        const lit = clamp(0.45 + 0.34 * cos(a - sunAngle) + 0.64 * (tint - 0.45));
        const X = x + f * cos(a) + r * height * 0.083;
        const Y = y + r * (height + variance * jitter);
        const Z = z + f * sin(a) + r * height * 0.047;
        row.push(point(X, Y, Z, paint2(blend(c1, c2, lit))));
      }
      if (prev) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        quad(prev[i], prev[j], row[j], row[i]);
      }
      prev = row;
    }
    for (let i = 0; i < n; i++) {
      const a = direction + TAU * i / n;
      if (haveWater && (i === 0 || i === 1 || i === n - 1)) continue;
      const X = x + cos(a) * r * samples[i][0], Z = z + sin(a) * r * samples[i][0];
      if (rand() < 0.79) {
        const h = (0.22 + 0.42 * rand()) * r;
        stack(X, -0.085 * r + y, Z, [[-h, 6e-3 * r, 4807289], [-h * 0.61, 0.066 * r, 5723501], [-h * 0.19, 0.121 * r, 9989210], [0, 0.112 * r, 4293178], [0.104 * r, 4e-3 * r, 11192897]], 4);
      }
      for (let j = 0; j < 3; j++) {
        const u = (j - 1) * 0.025 * r, h = (0.12 + rand() * 0.51) * r;
        const p = X + cos(a) * r * 0.045 - sin(a) * u, q = Z + sin(a) * r * 0.045 + cos(a) * u;
        tri(
          point(p, y + r * 0.013, q, grass),
          point(p + sin(a) * 0.033 * r, y, q - cos(a) * 0.033 * r, grass),
          point(p + u, y - h, q + u, paint2(3632735))
        );
      }
    }
    function tree(X, Y, Z, h, round) {
      stack(X, Y, Z, [[0, h * 0.051, bark], [h * 0.7, 0.017 * h, bark, h * 0.11]], 4);
      if (round) {
        const amber = rand() > 0.53;
        const top = amber ? 16763971 : 12113713, shade = amber ? 15489841 : 1605962;
        for (let j = 0; j < 3; j++) {
          const scale = h * (j === 0 ? 0.37 : 0.27), dy = h * (j === 0 ? 0.72 : 0.6);
          const dx = j === 0 ? 0.1 : j === 1 ? -0.16 : 0.3;
          stack(
            X + h * dx,
            Y + dy,
            Z + h * sin(j * 4) * 0.075,
            [[-scale * 0.73, scale * 0.19, 2254693], [-scale * 0.27, scale, shade], [scale * 0.53, scale * 0.83, top], [scale * 0.88, 0, top]],
            6,
            j
          );
        }
      } else {
        const bright = rand() > 0.58;
        const light = bright ? 9091641 : 5022839, shadow = bright ? 2455130 : 1988962;
        for (let j = 0; j < 3; j++) {
          const width = h * (0.23 - 0.039 * j);
          stack(
            X,
            Y + h * (0.21 + 0.19 * j),
            Z,
            [[0, width * 0.42, 1460314], [width * 0.19, width, shadow], [h * 0.49, 0, light, h * 0.043]],
            5,
            j
          );
        }
      }
    }
    const count = main ? 26 : r > 5 ? 23 : 7;
    for (let i = 0; i < count; i++) {
      const a = direction + 0.43 + rand() * (TAU - 0.86), rad = r * (0.46 + rand() * 0.45);
      const h = r * (0.16 + rand() * 0.46);
      tree(x + cos(a) * rad, y + 0.025 * r, z + sin(a) * rad, h, rand() > 0.56);
    }
    if (haveWater) {
      for (let i = 0; i < 38; i++) {
        const a = direction + 0.19 + rand() * (TAU - 0.38), s = r * (0.035 + rand() * 0.083);
        const rad = r * (0.57 + 0.46 * rand());
        const X = x + cos(a) * rad, Z = z + sin(a) * rad;
        const Y = y + r * (0.07 - 0.031 * rad / r);
        const rock = rand() > 0.68;
        stack(X, Y, Z, [[-s * 0.4, 0, 3621989], [0, s, rock ? 7692372 : 4355636], [s * 0.59, s * 0.76, rock ? 14193252 : 8236850], [s, 0.12 * s, rock ? 16762500 : 12967730]], 4, a);
      }
      for (let i = 0; i < 11; i++) {
        const a = direction + rand() * TAU, s = r * (0.02 + rand() * 0.056);
        const rad = r * (0.54 + 0.72 * rand());
        const X = x + cos(a) * rad, Z = z + sin(a) * rad;
        const Y = y - r * (0.49 + rand() * 0.76);
        stack(X, Y, Z, [[-1.6 * s, 0, 3621989], [0, s, 5723501], [0.44 * s, 0.7 * s, 8872553], [1.1 * s, 0, 13076846]], 4, a);
      }
    }
    if (main) {
      const h = r * 0.82;
      const Y = y + r * 0.076;
      stack(x, Y, z, [
        [0, h * 0.29, 11963251],
        [h * 0.16, h * 0.24, 16773045],
        [h * 0.73, h * 0.19, chalk],
        [h * 0.78, h * 0.225, slate],
        [h * 0.84, h * 0.21, clay],
        [h * 1.08, 0.027 * h, 16421977],
        [h * 1.23, 0, slate]
      ], 10);
      stack(x, Y, z, [[h * 0.34, h * 0.248, slate], [h * 0.388, h * 0.257, clay], [h * 0.4, h * 0.21, chalk]], 10);
      for (let j = 0; j < 7; j++) {
        const a = direction + j * TAU / 7;
        stack(x + 0.214 * h * cos(a), Y + h * 0.49, z + 0.214 * h * sin(a), [[0, h * 0.039, 3620183], [h * 0.13, h * 0.031, 4356484]], 4);
      }
      const axis = direction + 0.18;
      rotors.push({ x: x + 0.32 * h * cos(axis), y: Y + 0.73 * h, z: z + 0.32 * h * sin(axis), h, axis });
      for (let j = -1; j <= 1; j++) {
        const a = direction + j * 0.4;
        const X = x + cos(a) * r * 0.46, Z = z + sin(a) * r * 0.46;
        const s = h * (j === 0 ? 0.19 : 0.14);
        stack(X, Y - 0.025 * r, Z, [[0, s, chalk], [s * 1.1, s, chalk], [s * 1.15, s * 1.33, 12599864], [s * 2, 0, sunflower]], 4, a + 0.785);
        stack(X + 0.69 * s * cos(a), Y - 0.025 * r, Z + 0.69 * s * sin(a), [[0, s * 0.23, slate], [s * 0.71, s * 0.2, bark]], 4, a);
        for (const side of [-1, 1]) {
          const Xw = X + 0.71 * s * cos(a) - side * 0.44 * s * sin(a), Zw = Z + 0.71 * s * sin(a) + side * 0.44 * s * cos(a);
          stack(Xw, Y + s * 0.23, Zw, [[0, s * 0.114, 4675682], [s * 0.25, s * 0.114, 1729630]], 4, a);
        }
      }
    }
    if (haveWater) {
      const dx = cos(direction), dz = sin(direction);
      const length = 1.16 * r, width = r * 0.095;
      if (!main) {
        const pond = point(x, y + 0.139 * r, z, 4902119);
        for (let i = 0; i < 15; i++) {
          const v2 = (a) => point(x + 0.2 * r * cos(a), y + 0.139 * r, z + 0.184 * r * sin(a), 9430766);
          tri(pond, v2(i * TAU / 15), v2((i + 1) * TAU / 15));
        }
      }
      let last;
      for (let j = 0; j <= 9; j++) {
        const u = j / 9;
        const X = x + length * dx * u, Z = z + length * dz * u;
        const Y = y + r * (0.139 - 0.093 * u);
        const row = [];
        for (let k = -2; k <= 2; k++) {
          const du = (k * 0.5 + 0.27 * sin(u * TAU)) * width;
          row.push(point(X - dz * du, Y, Z + dx * du, abs(k) === 2 ? 15466495 : 4511977));
        }
        if (last) for (let i = 0; i < 4; i++) quad(last[i], last[i + 1], row[i + 1], row[i]);
        last = row;
      }
      falls.push({ x: x + length * dx, y: y + 0.046 * r, z: z + length * dz, dx, dz, width, r });
    }
  }
  island(45, -2.7, -13, 9.4, "mill");
  island(32, -5.1, 12, 6.5, "brook");
  island(61, 10, 21, 4.3);
  island(28, 7.3, -26, 3.1);
  island(7, -4.3, -26, 5.3, "brook");
  island(-13, -1.4, -43, 8.5, "mill");
  island(-29, 5, -17, 3);
  island(-39, -5, 5, 7.1, "brook");
  island(-23, 4, 28, 4.3);
  island(-3, -4.4, 32, 7.7, "mill");
  island(13, 8, 48, 4.8);
  island(26, -3.8, 33, 3.3);
  mesh("Sky orchards");
}
function windmills(draw, rotors) {
  const { point, quad, tri, mesh } = draw;
  return rotors.map(({ x, y, z, h, axis }) => {
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4;
      const put = (s, t, d, color) => point(h * (s * cos(a) - t * sin(a)), h * (s * sin(a) + t * cos(a)), h * d, color);
      const wood2 = 6043970;
      quad(put(0, 0.015, 0.01, wood2), put(0.68, 0.019, 0.01, wood2), put(0.68, -0.018, 0.01, wood2), put(0, -0.016, 0.01, wood2));
      for (let j = 0; j < 5; j++) {
        const l = 0.17 + 0.103 * j, r = l + 0.093, c = j === 4 ? 14969669 : 16772540;
        quad(put(l, 0.016, 0, c), put(r, 0.016, 0, c), put(r, 0.142, -0.033, c), put(l, 0.142, -0.033, 16766845));
      }
      tri(put(0.068, 0, 0.02, 12937788), put(0, 0.068, 0.02, 12937788), put(0, 0, 0.078, 16761697));
    }
    const fan = mesh("Windmill sails");
    fan.position.set(x, y, z);
    fan.rotation.set(0, Math.PI / 2 - axis, 0, "YXZ");
    return fan;
  });
}
function curtains(parent, falls, clock) {
  const pos = [], uv = [], indices = [];
  for (const { x, y, z, r, width, dx, dz } of falls) {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const u = r * t * 0.56;
      const depth = r * 3.9 * t * t;
      for (const side of [-1, 1]) {
        const w = side * (1 + t * t * 0.67) * width;
        pos.push(x + dx * u - dz * w, y - depth, z + dz * u + dx * w);
        uv.push(side, t * t);
      }
      const k = pos.length / 3 - 2;
      if (i) indices.push(k - 2, k - 1, k, k + 1, k, k - 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  const mat = new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: { clock },
    vertexShader: (
      /* glsl */
      `
      varying vec2 stream;
      void main() {
        stream=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `
    ),
    fragmentShader: (
      /* glsl */
      `
      uniform float clock;
      varying vec2 stream;
      void main(){
        float x=stream.x, y=stream.y;
        float flow=y*.84-clock*.29;
        float line=sin(7.*x+flow*7.)*.3+sin(18.*x+flow*11.)*.34+sin(33.*x+sin(flow*27.))*.23;
        float foam=smoothstep(.22,.44,line)+smoothstep(.28,.91,abs(x))+.7*(1.-smoothstep(.0,.04,y));
        vec3 water=mix(vec3(.165,.82,.89),vec3(.98,1.,1.),min(1.,foam));
        float alpha=(1.-smoothstep(.12,.95,y))*(.82+line*.28);
        alpha*=1.-smoothstep(.72,1.0,abs(x)+.06*line);
        gl_FragColor=vec4(water,alpha);
        #include <colorspace_fragment>
      }
    `
    )
  });
  const fallsMesh = new Mesh(geo, mat);
  fallsMesh.name = "Cloudfall";
  parent.add(fallsMesh);
}
function swifts(parent, rand, clock) {
  const pos = [], flocks = [], idx = [];
  for (let i = 0; i < 24; i++) {
    const group = Math.floor(i / 6), k = i % 6;
    const id = [group * TAU / 4 + 0.052 * k, 19 + rand() * 3 + k * 0.47, 3 + group * 1.59 + k * 0.27, rand() * TAU];
    for (const side of [-1, 1]) {
      const n = pos.length / 3;
      pos.push(0, 0, -0.21, 0, 0.04, 0.14, 0.29 * side, 0.12, 0.06, 0.58 * side, 0.028, -0.1);
      for (let j = 0; j < 4; j++) flocks.push(...id);
      idx.push(n, n + 1, n + 2, n + 2, n + 3, n);
    }
  }
  const geo = new BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("path", new Float32BufferAttribute(flocks, 4));
  const mat = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { clock },
    vertexShader: (
      /* glsl */
      `
      uniform float clock;
      attribute vec4 path;
      void main() {
        float a=path.x+clock*.107;
        float flap=sin(clock*6.9+path.w)*smoothstep(-.4,.3,sin(clock*.84+path.x*3.));
        float r=path.y+.66*cos(clock*.64+path.w)+position.x;
        float y=path.z+position.y+abs(position.x)*flap*.57+.56*sin(4.*a);
        vec3 p=vec3(cos(a)*r-position.z*sin(a),y,sin(a)*r+position.z*cos(a));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `
    ),
    fragmentShader: (
      /* glsl */
      `
      void main(){
        gl_FragColor=vec4(.043,.092,.142,1.);
        #include <colorspace_fragment>
      }
    `
    )
  });
  const flock = new Mesh(geo, mat);
  flock.frustumCulled = false;
  flock.name = "Swifts";
  parent.add(flock);
}
function vista(parent) {
  const clock = { value: 0 }, rand = randomSequence(27802), draw = brush(parent);
  const falls = [], rotors = [];
  sky(parent);
  ridges(draw);
  clouds(draw, rand);
  islands(draw, rand, falls, rotors);
  const sails = windmills(draw, rotors);
  curtains(parent, falls, clock);
  swifts(parent, rand, clock);
  return (t) => {
    clock.value = t;
    for (let i = 0; i < sails.length; i++) sails[i].rotation.z = t * (0.51 + 0.074 * i) + i + 0.2;
  };
}

// src/atlas/rift.js
function postcard(id) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 640;
  const g = canvas.getContext("2d");
  let seed = 77;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const dry = id === "desert", cold = id === "snow", wet = id === "jungle";
  function gradient(y, end, ...colors) {
    const grad = g.createLinearGradient(0, y, 0, end);
    colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
    return grad;
  }
  function ellipse(x, y, w, h, color, a = 0) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, a, 0, Math.PI * 2);
    g.fill();
  }
  function poly(color, ...p) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.fill();
  }
  g.fillStyle = gradient(0, 366, ...dry ? ["#b95765", "#ffa557", "#ffd889"] : ["#1166bd", "#58ccf4", "#fff4c3"]);
  g.fillRect(0, 0, 640, 640);
  for (let i = 0; i < 18; i++) {
    let x = rand() * 640, y = 108 + rand() * 160;
    for (let j = 0; j < 4; j++) ellipse(x + rand() * 95, y - j * 4, 30 + rand() * 54, 6 + rand() * 13, "#fffbeac4");
  }
  ellipse(375, 205, 48, 48, "#fffcd8");
  for (let i = 0; i < 9; i++) {
    const x = i * 92 - 42, y = (cold ? 83 : 196) + rand() * 133;
    poly(dry ? "#df7351" : "#638db6", x - 180, 395, x - 67, y + 75, x - 35, y + 68, x, y, x + 183, 395);
    poly(dry ? "#ffc47b" : "#a0c6d6", x + 165, 395, x, y, x + 212, 395);
    if (!dry) poly("#f4f8ef", x - 68, y + 76, x - 38, y + 66, x, y, x + 58, y + 58, x + 11, y + 40, x - 8, y + 60, x - 24, y + 51);
  }
  const palette = dry ? ["#e06b38", "#faad46", "#ca5231", "#ffbc65", "#cb6337"] : cold ? ["#376891", "#84c5da", "#e5f8f9", "#a5d6f7", "#fffaff"] : wet ? ["#539674", "#3aa489", "#3fbbac", "#477a3f", "#0d543c"] : ["#699a6b", "#b5d85f", "#7ea73c", "#ffcc53", "#77a934"];
  for (let i = 0; i < 5; i++) {
    let edge = (x) => 324 + i * 47 + Math.sin(x * 0.011 + i * 4) * 25 + Math.cos(x * 0.019 + i * 0.6) * 11;
    let points = [0, 640];
    for (let x = 0; x <= 640; x += 4) points.push(x, edge(x));
    poly(palette[i], ...points, 640, 640);
    if (!dry && (i === 0 || i === 1 || i === 3)) {
      for (let j = 0; j < 36; j++) {
        const x = rand() * 640, y = edge(x) + 8, h = 12 + rand() * (i === 3 ? 119 : 45) * (wet ? 1.8 : 1);
        if (i > 0 && x > 210 && x < 420) continue;
        g.fillStyle = "#49342e";
        g.fillRect(x - h * 0.039, y - h, h * 0.078, h);
        if (cold) {
          for (let k = 0; k < 3; k++) poly(k % 2 ? "#29617a" : "#144663", x - h * (0.26 - k * 0.05), y - h * (0.14 + k * 0.21), x, y - h * (0.73 + k * 0.19), x + h * (0.26 - k * 0.05), y - h * (0.14 + k * 0.21));
        } else {
          ellipse(x, y - h, h * 0.48, h * 0.47, i === 0 ? "#437566" : wet ? "#0d5741" : "#42733f");
          ellipse(x + h * 0.066, y - 1.12 * h, h * 0.406, h * 0.31, i === 0 ? "#6a9757" : wet ? "#20875c" : "#679b46");
        }
      }
    }
  }
  if (dry) {
    for (const x of [174, 468, 523]) {
      g.fillStyle = "#693733";
      g.fillRect(x - 6, 285, 12, 130);
      for (let j = -3; j <= 3; j++) ellipse(x + j * 13, 269 + Math.abs(j) * 6, 39, 10, "#355945", j * 0.37);
    }
  }
  for (let i = 0; i < 280; i++) {
    let x = rand() * 640, y = 447 + rand() * 150, r = 1 + rand() * 5;
    ellipse(x, y, r * (dry ? 4 : 1), r, dry ? "#ffd36a" : cold ? "#fff" : i % 2 ? "#ff9c28" : "#fff5c7");
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
function createRift(scene) {
  const maps = /* @__PURE__ */ new Map();
  const clock = { value: 0 }, glow = { value: new Color() }, view = { value: null }, power = { value: 0 }, turn2 = { value: new Vector2() };
  const mat = new ShaderMaterial({
    uniforms: { clock, glow, view, power, turn: turn2 },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 coords;
      void main(){coords=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec2 coords;
      uniform sampler2D view;
      uniform vec3 glow;
      uniform vec2 turn;
      uniform float clock,power;
      void main(){
        vec2 q=(coords-.5)*2.6;
        float theta=atan(q.y,q.x);
        float r=length(q);
        float a=theta*3.-clock*2.7+r*10.;
        float s=sin(a+1.1*sin(theta*5.+clock*2.+r*8.));
        float d=r+.022*s+.012*cos(9.*theta+clock+r*9.);
        float band=cos(64.*d-5.*theta+clock*6.+1.7*s);
        float edge=abs(d-.913);
        vec2 uv=.5+(q*.469+turn*.115)*(1.+.044*s*r*r);
        vec3 land=texture2D(view,uv).rgb;
        float filament=smoothstep(.63,.99,band)*smoothstep(.43,.91,r);
        vec3 ink=mix(land,glow*.08,smoothstep(.63,.985,r));
        vec3 col=mix(ink,glow*.18,smoothstep(.91,1.02,d));
        col+=glow*(.023/(.027+edge*edge*13.)+.73*filament+.14*(s+1.)*r)
          +vec3(.98,1.,.81)*(1.-smoothstep(.012,.036,edge))*1.48;
        float alpha=1.-smoothstep(.945,1.19+.028*band,d);
        gl_FragColor=vec4(col,alpha*power);
        #include <colorspace_fragment>
      }`
  });
  const disc = new Mesh(new PlaneGeometry(2.6, 2.6), mat);
  disc.renderOrder = 4;
  scene.add(disc);
  const light = new PointLight(16777215, 5, 5);
  scene.add(light);
  const stars = new BufferGeometry();
  const xyz = new Float32Array(156 * 3);
  stars.setAttribute("position", new BufferAttribute(xyz, 3));
  const spark = new Points(stars, new PointsMaterial({ color: 16777215, size: 0.037, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  spark.frustumCulled = false;
  disc.add(spark);
  let age = 0, active = false, full = false;
  const ray = new Group(), origin = new Vector3(), mid = new Vector3();
  const beam = new CylinderGeometry(1, 1, 1, 8);
  for (const width of [0.017, 0.059]) {
    const mesh = new Mesh(beam, new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false }));
    mesh.scale.set(width, 1, width);
    ray.add(mesh);
  }
  scene.add(ray);
  const up = new Vector3(0, 1, 0);
  function place(x, z, yaw, large) {
    disc.position.set(x, large ? 1.9 : 1.44, z);
    disc.rotation.y = yaw;
    age = 0;
    active = true;
    full = large;
  }
  function update(t, dt, camera, biome) {
    age += dt;
    if (!maps.has(biome.id)) maps.set(biome.id, postcard(biome.id));
    view.value = maps.get(biome.id);
    clock.value = t;
    glow.value.setHex(biome.color);
    ray.visible = active && age < 0.26;
    if (ray.visible) {
      if (age === dt) {
        camera.updateMatrixWorld();
        origin.set(0.22, -0.19, -0.87).applyMatrix4(camera.matrixWorld);
      }
      const v2 = Math.min(1, age / 0.15);
      mid.lerpVectors(origin, disc.position, v2);
      ray.position.lerpVectors(origin, mid, 0.5);
      ray.scale.y = mid.distanceTo(origin);
      ray.quaternion.setFromUnitVectors(up, mid.sub(origin).normalize());
      ray.children[1].material.color.copy(glow.value);
      ray.children[0].material.opacity = Math.min(1, 2.6 - age * 10);
      ray.children[1].material.opacity = 0.55 * ray.children[0].material.opacity;
    }
    const u = Math.max(0, Math.min(1, (age - (active ? 0.115 : 0)) * 2.35));
    const grow = 1 - (1 - u) ** 3;
    if (!active) {
      disc.position.set(0, 1.91 + Math.sin(t * 1.71) * 0.065, -3.57);
      disc.rotation.y = 0;
    }
    const size = (active ? full ? 1.85 : 1.49 : 1.08) * Math.max(1e-4, grow);
    disc.scale.set(size * (active && !full ? 0.75 : 1), size, 1);
    const dx = camera.position.x - disc.position.x, dz = camera.position.z - disc.position.z;
    turn2.value.set(Math.sin(Math.atan2(dx, dz) - disc.rotation.y), 0.12 * Math.cos(t * 0.77));
    power.value = grow;
    light.color.copy(glow.value);
    light.position.copy(disc.position);
    light.intensity = (active ? 11 : 5) * grow * (1 + 0.13 * Math.sin(t * 3));
    spark.material.color.copy(glow.value).multiplyScalar(1.65);
    for (let i = 0; i < xyz.length; i += 3) {
      const a = i * 2.42 + t * (0.43 + i % 5 * 0.073), r = 0.91 + 0.34 * (0.5 + 0.5 * Math.sin(i * 11.12 + t * 1.9));
      xyz[i] = Math.cos(a) * r;
      xyz[i + 1] = Math.sin(a) * r;
      xyz[i + 2] = 0.1 + 0.07 * Math.sin(a * 6);
    }
    stars.attributes.position.needsUpdate = true;
  }
  return { update, place, reset() {
    active = false;
    age = 0;
  }, dispose() {
    for (const m of maps.values()) m.dispose();
  } };
}

// src/atlas/scene.js
function stationScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const scene = new Scene(), camera = new PerspectiveCamera(64, 2, 0.04, 300);
  scene.fog = new FogExp2(16771275, 0.01);
  scene.background = new Color(8376063);
  const sun = new DirectionalLight(16769709, 2.56);
  sun.position.set(18, 14, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(ultra ? 2048 : 1536);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -12, near: 3, far: 47 });
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -35e-5;
  sun.shadow.radius = 1.6;
  scene.add(sun, new HemisphereLight(16773870, 16761754, 1.93));
  const cool = new DirectionalLight(11788799, 0.89);
  cool.position.set(-3, 5, 3);
  scene.add(cool);
  architecture(scene);
  const sky2 = vista(scene), device = createDevice(), gate = createRift(scene);
  const dust = new Float32Array(3 * 310);
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = Math.random() * 19 - 10;
    dust[i + 1] = Math.random() * 4;
    dust[i + 2] = Math.random() * 11 - 5.5;
  }
  const motes = new Points(
    new BufferGeometry().setAttribute("position", new BufferAttribute(dust, 3)),
    new PointsMaterial({ size: 0.013, color: 16772514, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending })
  );
  scene.add(motes);
  let w, h;
  function resize(width, height, scale) {
    camera.aspect = width / height;
    camera.fov = 64;
    camera.updateProjectionMatrix();
    const dpr = Math.min(devicePixelRatio, Math.sqrt((ultra ? 3e6 : 134e4) / (width * height))) * scale;
    w = Math.round(width * dpr);
    h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
  }
  function draw(p, t, dt, stride, recoil, biome, dyaw, dpitch) {
    camera.position.set(p.x, 1.62 + Math.sin(p.steps * 2) * stride * 0.026, p.z);
    camera.rotation.set(p.pitch, p.yaw, 5e-3 * stride * Math.cos(p.steps), "YXZ");
    motes.position.set(Math.sin(t * 0.26) * 0.6, 0.3 * Math.cos(0.31 * t), 0.24 * Math.sin(0.41 * t));
    sky2(t);
    gate.update(t, dt, camera, biome);
    device.update(t, dt, camera.aspect, stride, recoil, biome.color, dyaw, dpitch);
    renderer.info.reset();
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(device.scene, device.camera);
  }
  function dispose() {
    for (const root of [scene, device.scene]) root.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.gradientMap?.dispose();
      o.material?.dispose();
      o.shadow?.dispose();
    });
    gate.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { dispose, draw, gate, resize, info: renderer.info };
}

// src/atlas/station.js
var clamp2 = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
var intro = () => matchMedia("(pointer:coarse)").matches ? "Move on the left \xB7 Drag to look \xB7 Cast a portal" : "WASD to walk \xB7 Drag to look \xB7 Click to cast";
function station(sound, previous, enter) {
  const { el, get, tabs, select, action, volume } = controls(), canvas = get("canvas");
  const scene = stationScene(canvas);
  const p = spawn(), keys = /* @__PURE__ */ new Set(), events = new AbortController();
  const listen = (obj, ev, fn) => obj.addEventListener(ev, fn, { signal: events.signal });
  let t = 0, stride = 0, recoil = 0, gate = null, crossingAt = null, selected = Math.max(0, BIOMES.findIndex((b) => b.id === previous));
  let depart = null;
  let expires = 0, pointer = null, stick = null, side = 0, forward = 0, turn2 = 0, tilt = 0, lastStep = 0;
  let lastTime = 0, due = 0, scale = 1, slow = 0, good = 0, frames = 0;
  const hint = get(".hint"), pad = get(".pad"), knob = get(".pad i"), locationTitle = get(".brand strong");
  const resize = () => scene.resize(innerWidth, innerHeight, scale);
  function tip(text2, duration = 4) {
    hint.textContent = text2;
    expires = t + duration;
    hint.style.opacity = 1;
  }
  function listenForAudio() {
    if (sound.enabled) {
      sound.start();
      sound.pause(false);
      sound.nudge();
    }
  }
  function cancel() {
    if (crossingAt !== null) return;
    gate = null;
    scene.gate.reset();
    action(false);
    tip("Aim at open floor and cast", 2.5);
  }
  function choose(i) {
    if (crossingAt !== null || i === selected) return;
    selected = i;
    select(i);
    sound.thud();
    recoil = 0.25;
    tip(BIOMES[i].label + (gate ? " \xB7 Walk through or tap Enter" : " \xB7 Tap Cast to open a portal"), 3);
  }
  function arrive() {
    if (crossingAt !== null) return;
    crossingAt = t;
    sound.whoosh(0.78);
    const dist = Math.hypot(gate.x - p.x, gate.z - p.z);
    const aim = Math.atan2(p.x - gate.x, p.z - gate.z) - p.yaw;
    depart = {
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      turn: Math.atan2(Math.sin(aim), Math.cos(aim)),
      duration: dist > 1.5 && Math.cos(aim) > 0.76 ? 0.72 : 0.38
    };
    if (depart.duration < 0.4) get(".flash").classList.add("in");
  }
  function shoot() {
    if (crossingAt !== null) return;
    if (gate) {
      arrive();
      return;
    }
    gate = target(p);
    if (!gate) {
      tip("Face a clear stretch of floor to cast", 2.5);
      return;
    }
    scene.gate.place(gate.x, gate.z, gate.yaw, gate.large);
    recoil = 1;
    sound.whoosh(0.6);
    action(true);
    tip("Walk through or tap Enter", 6);
  }
  function release() {
    keys.clear();
    pointer = stick = null;
    side = forward = 0;
    pad.style.left = pad.style.top = knob.style.transform = "";
  }
  listen(window, "blur", release);
  listen(window, "resize", resize);
  listen(document, "visibilitychange", () => {
    lastTime = due = 0;
    release();
    sound.pause(document.hidden);
  });
  listen(el, "pointerdown", listenForAudio);
  listen(get(".sound"), "click", () => {
    sound.setEnabled(!sound.enabled);
    volume(sound.enabled);
    listenForAudio();
  });
  listen(get(".fire"), "click", shoot);
  listen(get(".close"), "click", cancel);
  tabs.forEach((tab, i) => listen(tab, "click", () => choose(i)));
  listen(canvas, "contextmenu", (e) => e.preventDefault());
  listen(canvas, "pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const state = { id: e.pointerId, x: e.clientX, y: e.clientY, time: t, dist: 0 };
    if (e.pointerType !== "mouse" && e.clientX < innerWidth * 0.39 && !stick) {
      stick = state;
      const r = pad.offsetWidth / 2;
      pad.style.left = stick.x - r + "px";
      pad.style.top = stick.y - r + "px";
    } else if (!pointer) pointer = state;
  });
  listen(canvas, "pointermove", (e) => {
    if (e.pointerId === stick?.id) {
      const dx = e.clientX - stick.x, dy = e.clientY - stick.y;
      const radius = pad.offsetWidth * 0.36, dist = Math.max(radius, Math.hypot(dx, dy));
      side = dx / dist;
      forward = -dy / dist;
      knob.style.transform = "translate(" + side * radius + "px," + -forward * radius + "px)";
    } else if (e.pointerId === pointer?.id) {
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      pointer.dist += Math.hypot(dx, dy);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      turn2 -= dx * 2.56 / innerHeight;
      tilt -= dy * 1.97 / innerHeight;
    }
  });
  function end(e) {
    if (e.pointerId === stick?.id) {
      stick = null;
      forward = side = 0;
      pad.style.left = pad.style.top = knob.style.transform = "";
    }
    if (e.pointerId === pointer?.id) {
      if (pointer.dist < 7 && t - pointer.time < 0.45 && e.type === "pointerup") shoot();
      pointer = null;
    }
  }
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) listen(canvas, ev, end);
  listen(window, "keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const code = e.code;
    if (code === "Space" || code === "Enter") e.preventDefault();
    if (e.repeat) return;
    keys.add(code);
    listenForAudio();
    if (code === "Escape") cancel();
    if (["Space", "Enter", "KeyE"].includes(code)) shoot();
    if (/^Digit[1-4]$/.test(code)) choose(Number(code.at(-1)) - 1);
  });
  listen(window, "keyup", (e) => keys.delete(e.code));
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  function update(dt) {
    t += dt;
    if (crossingAt !== null) {
      const u = Math.min(1, (t - crossingAt) / depart.duration);
      if (depart.duration > 0.4) {
        const k = u * u * 0.985;
        p.x = depart.x + (gate.x - depart.x) * k;
        p.z = depart.z + (gate.z - depart.z) * k;
        p.yaw = depart.yaw + depart.turn * Math.min(1, 2 * u);
        p.pitch = depart.pitch * (1 - u);
        if (u > 0.55) get(".flash").classList.add("in");
      }
      if (u >= 1) {
        events.abort();
        el.remove();
        scene.dispose();
        enter(BIOMES[selected].id);
        return false;
      }
    } else {
      turn2 += axis("ArrowLeft", "ArrowRight") * dt * 2.05;
      tilt += axis("ArrowUp", "ArrowDown") * dt * 1.7;
      p.yaw += turn2;
      p.pitch = clamp2(p.pitch + tilt, -1.3, 1.34);
      const moved = move(p, side + axis("KeyD", "KeyA"), forward + axis("KeyW", "KeyS"), dt);
      stride += ((moved > 1e-3 ? 1 : 0) - stride) * Math.min(1, dt * 12);
      if (p.steps - lastStep > 2.51) {
        sound.footstep("wood", 0.47);
        lastStep = p.steps;
      }
      if (gate && crossing(p, gate)) arrive();
    }
    const room = p.x < -5 ? "Herbarium" : p.x > 5 ? "Sky Terrace" : "Atlas Station";
    if (locationTitle.textContent !== room) locationTitle.textContent = room;
    if (t > expires && hint.style.opacity !== "0") hint.style.opacity = 0;
    recoil *= Math.exp(-dt * 6);
    scene.draw(p, t, dt, stride, recoil, BIOMES[selected], turn2, tilt);
    turn2 = tilt = 0;
    frames++;
    return true;
  }
  function frame(now) {
    if (document.hidden || now < due - 2) {
      requestAnimationFrame(frame);
      return;
    }
    const elapsed = lastTime ? now - lastTime : 33.33;
    lastTime = now;
    due = due && now - due < 32 ? due + 1e3 / 30 : now + 1e3 / 30;
    if (elapsed > 42) {
      slow += 1;
      good = 0;
    } else {
      slow = Math.max(0, slow - 0.25);
      good++;
    }
    if (!ultra && slow > 4 && scale > 0.61) {
      scale = Math.max(0.6, scale - 0.1);
      resize();
      slow = good = 0;
    } else if (good > 155 && scale < 0.99) {
      scale = Math.min(1, scale + 0.05);
      resize();
      slow = good = 0;
    }
    if (update(Math.min(0.066, elapsed / 1e3))) requestAnimationFrame(frame);
  }
  action(false);
  volume(sound.enabled);
  select(selected);
  tip(intro(), 8);
  document.body.appendChild(el);
  resize();
  requestAnimationFrame(frame);
  return { p, get frames() {
    return frames;
  }, get scale() {
    return scale;
  }, get portal() {
    return gate;
  }, get biome() {
    return BIOMES[selected].id;
  } };
}
export {
  station
};
