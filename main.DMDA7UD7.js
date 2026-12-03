// <define:__WORKERS__>
var define_WORKERS_default = { mapgen: "mapgen.worker.TXV7AHMR.js" };

// src/ui/shell.js
var $ = (id) => document.getElementById(id);
var show = (id, on, mode = "flex") => {
  $(id).style.display = on ? mode : "none";
};
var PLACES = [
  { id: "desert", name: "Dune desert", line: "Sand, wind, a dry river, an oasis", cls: "c-desert" },
  { id: "snow", name: "Snow mountain", line: "Drifts, cornices, avalanches, a frozen lake", cls: "c-snow" },
  { id: "prairie", name: "Prairie", line: "Tall grass, wild flowers, giant blooms", cls: "c-prairie" },
  { id: "forest", name: "Autumn forest", line: "Leaves, swaying crowns, a brook", cls: "c-forest" },
  { id: "coast", name: "Tropical coast", line: "Surf, a waterfall, a lagoon, sudden rain", cls: "c-coast" },
  { id: "test", name: "Test ground", line: "Bare grey land for trying the physics", cls: "c-test" }
];
var Shell = class {
  constructor() {
    this.onChoose = null;
    this.onBenchmark = null;
    this.onMenu = null;
    this.fullscreen = false;
    this.meterOn = false;
    this._toastTimer = 0;
    this._meterText = "";
    $("benchBtn").addEventListener("click", () => this.onBenchmark && this.onBenchmark("full"));
    $("checkBtn").addEventListener("click", () => this.onBenchmark && this.onBenchmark("check"));
    $("fsBtn").addEventListener("click", () => {
      this.fullscreen = !this.fullscreen;
      $("fsBtn").textContent = "Full screen: " + (this.fullscreen ? "on" : "off");
    });
    $("menuBtn").addEventListener("click", () => this.openMenu(true));
    $("ver").addEventListener("click", () => this.setMeter(!this.meterOn));
    $("menu").addEventListener("click", (e) => {
      const act = e.target && e.target.dataset && e.target.dataset.act;
      if (!act) {
        if (e.target === $("menu")) {
          this.openMenu(false);
          this.onMenu && this.onMenu("resume");
        }
        return;
      }
      if (act === "meter") {
        this.setMeter(!this.meterOn);
        return;
      }
      if (act === "sound") {
        this.onMenu && this.onMenu("sound");
        return;
      }
      this.openMenu(false);
      this.onMenu && this.onMenu(act);
    });
    $("reportCopy").addEventListener("click", () => this._copy());
    $("reportClose").addEventListener("click", () => {
      show("report", false);
      this.onMenu && this.onMenu("quit");
    });
    const b = window.BUILD || {};
    $("ver").textContent = `build ${b.build} \xB7 ${b.sha}`;
  }
  // available: set of place ids that can be opened now.
  showStart(available) {
    const cards = $("cards");
    cards.textContent = "";
    for (const p of PLACES) {
      if (p.id === "test" && !available.has("test")) continue;
      const ok = available.has(p.id);
      const el = document.createElement("button");
      el.className = "card " + p.cls + (ok ? "" : " soon");
      el.innerHTML = `<b>${p.name}</b><span>${p.line}</span>`;
      if (ok) el.addEventListener("click", () => this.onChoose && this.onChoose(p.id));
      cards.appendChild(el);
    }
    cards.style.gridTemplateColumns = `repeat(${cards.children.length}, 1fr)`;
    show("start", true);
    show("hud", false, "block");
    show("touch", false, "block");
    show("loading", false);
    show("menu", false);
    show("report", false);
  }
  hideStart() {
    show("start", false);
  }
  loading(title, fraction, text) {
    show("loading", true);
    $("loadTitle").textContent = title;
    $("loadBar").style.width = Math.round(Math.max(0, Math.min(1, fraction)) * 100) + "%";
    $("loadText").textContent = text || "";
  }
  loaded() {
    show("loading", false);
  }
  inGame(on) {
    show("hud", on, "block");
    show("touch", on, "block");
  }
  openMenu(on) {
    show("menu", on);
    this.menuOpen = on;
    if (on && this.onMenu) this.onMenu("pause");
  }
  setMeter(on) {
    this.meterOn = on;
    $("meter").style.display = on ? "block" : "none";
    const b = document.querySelector('#menu [data-act="meter"]');
    if (b) b.textContent = on ? "Hide frame meter" : "Show frame meter";
  }
  // Called a few times a second at most; text is only assigned when it changed.
  meter(text) {
    if (this.meterOn && text !== this._meterText) {
      this._meterText = text;
      $("meter").textContent = text;
    }
  }
  setSoundLabel(on) {
    const b = document.querySelector('#menu [data-act="sound"]');
    if (b) b.textContent = on ? "Sound: on" : "Sound: off";
  }
  // The name of the power form in use, shown under the aim mark.
  hint(text) {
    const el = $("hint");
    el.textContent = text;
    el.style.opacity = text ? "1" : "0";
  }
  toast(text, ms = 2600) {
    const t = $("toast");
    t.textContent = text;
    t.style.opacity = "1";
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      t.style.opacity = "0";
    }, ms);
  }
  report(title, text) {
    $("reportTitle").textContent = title;
    $("reportText").value = text;
    $("reportNote").textContent = "";
    show("report", true);
    show("touch", false);
    show("hud", false);
  }
  async _copy() {
    const text = $("reportText").value;
    try {
      await navigator.clipboard.writeText(text);
      $("reportNote").textContent = "Copied. Now paste it into the chat.";
    } catch (e) {
      const ta = $("reportText");
      ta.focus();
      ta.select();
      try {
        document.execCommand("copy");
        $("reportNote").textContent = "Copied. Now paste it into the chat.";
      } catch (e2) {
        $("reportNote").textContent = "Press and hold the text, choose Select all, then Copy.";
      }
    }
  }
  async enterPlay() {
    if (this.fullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      } catch (e) {
      }
      try {
        await screen.orientation.lock("landscape");
      } catch (e) {
      }
    }
    try {
      this._wake = await navigator.wakeLock?.request("screen");
    } catch (e) {
    }
  }
  leavePlay() {
    try {
      this._wake?.release();
    } catch (e) {
    }
    this._wake = null;
    if (document.fullscreenElement) {
      try {
        document.exitFullscreen();
      } catch (e) {
      }
    }
  }
  // The screen lock is dropped by the browser when the page is hidden; take it again on return.
  async rewake() {
    if (this._wake !== void 0 && this._wake !== null && document.visibilityState === "visible") {
      try {
        this._wake = await navigator.wakeLock?.request("screen");
      } catch (e) {
      }
    }
  }
};

// src/core/math.js
var clamp = (x, a, b) => x < a ? a : x > b ? b : x;
var saturate = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var smoothstep = (a, b, x) => {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var TAU = Math.PI * 2;
var wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
var damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
var mat4 = () => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
function perspectiveZO(out, fovY, aspect, near, far, reversed = true) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[11] = -1;
  if (reversed) {
    out[10] = near / (far - near);
    out[14] = far * near / (far - near);
  } else {
    out[10] = far / (near - far);
    out[14] = far * near / (near - far);
  }
  return out;
}
function perspectiveNO(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = 2 * far * near / (near - far);
  return out;
}
function lookAt(out, ex, ey, ez, tx, ty, tz, ux = 0, uy = 1, uz = 0) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  let l = Math.hypot(zx, zy, zz) || 1;
  zx /= l;
  zy /= l;
  zz /= l;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
  l = Math.hypot(xx, xy, xz) || 1;
  xx /= l;
  xy /= l;
  xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}
function mul(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}
function invert(out, m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

// src/game/powers.js
var WIND = 0;
var FIRE = 1;
var WATER = 2;
var GRAVITY = 3;
var ICE = 4;
var LIGHTNING = 5;
var MIST = 6;
var BLOOM = 7;
var TIME = 8;
var SPACE = 9;
var NAMES = ["Wind", "Fire", "Water", "Gravity", "Ice", "Lightning", "Mist", "Bloom", "Time", "Space"];
var TAP_MS = 240;
var GROW_S = 2.2;
var REACH = 150;
var R_MIN = 4;
var R_MAX = 1500;
var LIMIT = 50;
var WHOLE = 0.95;
var CRUSH_REACH = 50;
var HOLE = { under: 5.2, after: 2.2, life: 7.5, reach: 46, deep: 7 };
function radiusOf(area, power = 0) {
  return power === 0 ? R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)) : R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1));
}
function sizeLabel(area, power = 0) {
  if (power === 0 && area >= WHOLE) return "whole map";
  const r = radiusOf(area, power);
  return r < 10 ? r.toFixed(0) + " m" : r < 100 ? Math.round(r / 5) * 5 + " m" : Math.round(r / 50) * 50 + " m";
}
var PULSE_SLOTS = [1, 2, 3, 4, 5, 6, 7];
var STRIKE_S = 0.2;
var RING_SPEED = 42;
var DRAWN = 40;
var FOG = { most: 8, every: 0.35, life: 30, tapLife: 10, widest: 90 };
var PORTAL = { most: 12, open: 0.6, life: 45, close: 1.5, edge: 10 };
var rnd = () => Math.random();
var areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
var Powers = class {
  constructor(brushes2) {
    this.b = brushes2;
    this.pulses = PULSE_SLOTS.map((slot) => ({ slot, t: 0, T: 1, grow: 0, keep: false, vx: 0, vz: 0, wob: 0, args: new Float32Array(12) }));
    this.active = -1;
    this.charge = 0;
    this.tapped = -1;
    this.form = "";
    this.hint = "";
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0, radius: 90 };
    this.reticle = { x: 0, z: 0, r: 10, kind: 1, dx: 0, dz: 0, arrow: 0, glow: 0.2 };
    this.hole = { on: false, x: 0, y: 0, z: 0, age: 0, charge: 0, pull: 0, flash: 0, eventR: 0, reach: HOLE.reach, deep: HOLE.deep, born: false };
    this.shake = 0;
    this.bolts = new Float32Array(16);
    this.flash = 0;
    this._bolts = [];
    this.thunder = [];
    this.fogs = new Float32Array(FOG.most * 4);
    this.fogRise = new Float32Array(FOG.most);
    this._fogs = [];
    this.windAt = () => [0, 0];
    this.portals = new Float32Array(8);
    this.portalCells = [0, 0];
    this._ends = [];
    this._pr = 0;
    this._plife = 0;
    this._hold = null;
    this.blink = null;
    this._next = 0;
    this._t = 0;
    this._rang = false;
    this._chain = null;
    this.map = null;
  }
  setMap(map2) {
    this.map = map2;
  }
  // The window the simulation holds has moved through the world by (dx, dz) m: everything held in its coordinates
  // moves the other way.
  shift(dx, dz) {
    const b = this.b;
    for (let i = 0; i < 8; i++) {
      const k = i * 12;
      b[k] -= dx;
      b[k + 1] -= dz;
      b[k + 8] -= dx;
      b[k + 9] -= dz;
    }
    for (const p of this.pulses) {
      p.args[0] -= dx;
      p.args[1] -= dz;
      p.args[10] -= dx;
      p.args[11] -= dz;
    }
    this.sky.rainX -= dx;
    this.sky.rainZ -= dz;
    this.reticle.x -= dx;
    this.reticle.z -= dz;
    this.hole.x -= dx;
    this.hole.z -= dz;
    for (let i = 0; i < 4; i++) {
      this.bolts[i * 4] -= dx;
      this.bolts[i * 4 + 2] -= dz;
    }
    for (let i = 0; i < this.fogs.length / 4; i++) {
      this.fogs[i * 4] -= dx;
      this.fogs[i * 4 + 1] -= dz;
    }
    this.portals[0] -= dx;
    this.portals[1] -= dz;
    this.portals[4] -= dx;
    this.portals[5] -= dz;
    for (const o of [...this._bolts, ...this._fogs, ...this._ends, ...this.thunder]) {
      o.x -= dx;
      o.z -= dz;
    }
    if (this._chain) {
      this._chain.x -= dx;
      this._chain.z -= dz;
    }
    if (this.blink) {
      this.blink.x -= dx;
      this.blink.z -= dz;
    }
  }
  reset() {
    this.b.fill(0);
    for (const p of this.pulses) {
      p.t = 0;
      p.vx = p.vz = 0;
    }
    this.active = -1;
    this._rang = false;
    this.charge = 0;
    this.hole.on = false;
    this.hole.charge = 0;
    this.hole.pull = 0;
    this._bolts.length = 0;
    this._fogs.length = 0;
    this._chain = null;
    this.flash = 0;
    this._ends.length = 0;
    this._pr = 0;
    this._plife = 0;
    this._hold = null;
    this.blink = null;
    this.bolts.fill(0);
    this.fogs.fill(0);
    this.fogRise.fill(0);
    this.portals.fill(0);
    this.portalCells[0] = this.portalCells[1] = 0;
  }
  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    const b = this.b, k = slot * 12;
    b[k] = x;
    b[k + 1] = z;
    b[k + 2] = r;
    b[k + 3] = kind;
    b[k + 4] = dx;
    b[k + 5] = dz;
    b[k + 6] = s;
    b[k + 7] = mode;
    b[k + 8] = x0;
    b[k + 9] = z0;
    b[k + 10] = y;
    b[k + 11] = last;
  }
  _clear(slot) {
    this.b[slot * 12 + 3] = 0;
    this.b[slot * 12 + 6] = 0;
  }
  // A pulse rings on for `seconds`, its strength fading over the second half (keep: it does not fade); grow: its
  // mode grows this much a second (a ring's radius). x0, z0: where a stroke starts (none: a round area).
  // It stays where it is put unless it is given a speed (p.vx, p.vz, m/s) after.
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last, x0, z0, grow = 0, keep = false) {
    let p = this.pulses[0];
    for (const q of this.pulses) if (q.t < p.t) p = q;
    p.t = seconds;
    p.T = seconds;
    p.grow = grow;
    p.keep = keep;
    p.vx = 0;
    p.vz = 0;
    p.wob = rnd() * 6.2832;
    const a = p.args;
    a[0] = x;
    a[1] = z;
    a[2] = r;
    a[3] = kind;
    a[4] = dx;
    a[5] = dz;
    a[6] = s;
    a[7] = mode;
    a[8] = y;
    a[9] = last;
    a[10] = x0 === void 0 ? x : x0;
    a[11] = z0 === void 0 ? z : z0;
    return p;
  }
  _height(x, z) {
    return this.map ? this.map.solidAt(x, z) : 0;
  }
  _cell() {
    return this.map && this.map.cell ? this.map.cell : 1;
  }
  // how thick the tree crowns are at a spot 0..1 (as the map was built: the CPU does not see them burn)
  _crown(x, z) {
    const m = this.map;
    if (!m || !m.soil || !m.n) return 0;
    const n = m.n, i = clamp(Math.floor(x / m.cell), 0, n - 1), j = clamp(Math.floor(z / m.cell), 0, n - 1);
    return m.soil[(j * n + i) * 4 + 3] || 0;
  }
  // How time runs at a spot, read from the time brushes as the simulation reads them: scale is its pace (1 as
  // usual, under 1 slowed, 0.02 stopped, over 1 fast forward); rewind 0..1 is how hard the spot is drawn back.
  timeAt(x, z) {
    let scale = 1, rewind = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf(Math.hypot(x - b[o], z - b[o + 1]), b[o + 2]);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + s * f);
      else if (mode === 2) rewind = Math.max(rewind, s * f);
      else scale *= 1 - s * f;
    }
    return { scale, rewind: Math.min(1, rewind) };
  }
  // Where something at (x, z) comes out if it has gone into the entrance (null: it has not). Only once both
  // portals are there and more than half open.
  throughPortal(x, z) {
    const p = this.portals;
    if (p[7] < 1 || p[3] <= 0.5 || Math.hypot(x - p[0], z - p[1]) >= p[2]) return null;
    const cell = this._cell();
    return [x + this.portalCells[0] * cell, z + this.portalCells[1] * cell];
  }
  // ---- lightning: a bolt strikes the tallest thing within `look` m of where it is aimed (a crown, a crest, a
  // rock). Forty spots are looked at, spread evenly over the reach (a spiral out from the aim), and a few more round
  // the best of them. Each counts by its height, a crown 9 m more, less a little for being further off (5 m off
  // costs a third of a metre, 20 m off nearly six).
  _strike(x, z, power, look = 6) {
    let bx = x, bz = z;
    if (this.map && look > 0) {
      const m = this.map, score = (px, pz) => m.solidAt(px, pz) + 9 * this._crown(px, pz) - ((px - x) ** 2 + (pz - z) ** 2) / 70;
      let best = score(x, z);
      const a0 = rnd() * 6.2832;
      for (let k = 0; k < 40; k++) {
        const d = Math.sqrt((k + 0.5) / 40) * look, a = a0 + k * 2.39996, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = score(px, pz);
        if (h > best) {
          best = h;
          bx = px;
          bz = pz;
        }
      }
      const near = 0.15 * look;
      for (let k = 0; k < 6; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * near, px = bx + Math.cos(a) * d, pz = bz + Math.sin(a) * d, h = score(px, pz);
        if (h > best) {
          best = h;
          bx = px;
          bz = pz;
        }
      }
    }
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] === 4 && b[o + 7] === 2 && b[o + 6] > 0 && Math.hypot(b[o] - bx, b[o + 1] - bz) < DRAWN) {
        bx = b[o];
        bz = b[o + 1];
        break;
      }
    }
    const hole = this.hole;
    if (hole.on && Math.hypot(hole.x - bx, hole.z - bz) < hole.reach) {
      bx = hole.x;
      bz = hole.z;
    }
    const out = this.throughPortal(bx, bz);
    if (out) {
      bx = out[0];
      bz = out[1];
    }
    const y = this._height(bx, bz);
    this._pulse(STRIKE_S, bx, bz, 2.2 + 2.6 * power, 6, 0, 0, power, 0, y, 1);
    this._pulse(0.4, bx, bz, 7, 15, 0, 0, 0.35 * power, 0, y, 0, void 0, void 0, RING_SPEED);
    this._bolts.push({ x: bx, y, z: bz, age: 0 });
    if (this._bolts.length > 4) this._bolts.shift();
    this.flash = Math.max(this.flash, 0.4 + 0.6 * power);
    this.thunder.push({ x: bx, z: bz, power });
    for (const p of this._fogs) if (Math.hypot(p.x - bx, p.z - bz) < p.r) p.d -= 0.1;
  }
  // ---- mist: a puff of fog (vx, vz: its own drift, m/s); a new one past the eighth takes the place of the oldest
  _puff(x, z, r, thick, life, vx, vz) {
    this._fogs.push({ x, z, r, d: thick, vx, vz, life, T: life, rise: 0 });
    if (this._fogs.length > FOG.most) this._fogs.shift();
  }
  // Each puff is carried by the wind and worked on by every power near it, then written out for the picture.
  _mist(dt) {
    const b = this.b, hole = this.hole;
    for (const p of this._fogs) {
      const t = this.timeAt(p.x, p.z), slow = Math.min(1, t.scale), fast = Math.max(1, t.scale), pace = slow * fast;
      const w = this.windAt(p.x, p.z) || [0, 0];
      let wx = w[0] || 0, wz = w[1] || 0;
      let gx = 0, gz = 0;
      let thin = 0, spread = 0, lift = 0, press = 0;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = Math.hypot(ox, oz);
        const at = areaOf(d, b[o + 2]);
        const over = areaOf(d, b[o + 2] + 0.5 * p.r);
        if (over <= 0) continue;
        if (kind === 1) {
          if (b[o + 7] < 0.5) {
            wx += b[o + 4] * s * at;
            wz += b[o + 5] * s * at;
          } else if (at > 0) {
            const nx = ox / Math.max(d, 0.3), nz = oz / Math.max(d, 0.3), q = d / Math.max(b[o + 2] * 0.33, 0.5);
            const v = s * q / (0.5 + 0.5 * q * q) * at;
            wx += (-nz - 0.15 * nx) * v;
            wz += (nx - 0.15 * nz) * v;
            const core = 1 - smoothstep(0.1, 0.6, d / Math.max(b[o + 2], 0.01));
            lift += 0.25 * s * core * at;
            thin += 0.02 * s * core * over;
          }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) {
            wx += b[o + 4] * 6 * at;
            wz += b[o + 5] * 6 * at;
          }
          if (s > 200) thin += 1.5 * over;
        } else if (kind === 4) {
          const mode = b[o + 7], up = b[o + 11];
          if (mode === 2) {
            if (d > 0.01) {
              gx -= ox / d * 6 * over;
              gz -= oz / d * 6 * over;
            }
          } else if (mode === 1) press += 6 * s * over;
          else if (mode > 2.5) {
            if (up < 0) {
              lift += 4 * s * Math.min(1, -up) * over;
              thin += 0.1 * over;
            } else if (up > 0) press += 6 * s * Math.min(1, up) * over;
            gx += b[o + 4] * 0.3 * over;
            gz += b[o + 5] * 0.3 * over;
          }
        } else if (kind === 5) thin += 0.6 * over;
      }
      if (hole.on) {
        const ox = hole.x - p.x, oz = hole.z - p.z, d = Math.hypot(ox, oz);
        if (d < hole.reach * 1.5 && d > 0.01) {
          const v = Math.min(15, d / Math.max(dt, 1e-3));
          gx += ox / d * v;
          gz += oz / d * v;
        }
        if (d < 10) thin += 0.5;
      }
      const u = Math.hypot(wx, wz);
      if (u > 8) {
        thin += (u - 8) * 0.02;
        spread += (u - 8) * 0.25;
      }
      if (p.rise < 1 && this.map) {
        const e = Math.max(3, p.r * 0.4), h = (x, z) => this.map.solidAt(x, z);
        const sx = (h(p.x + e, p.z) - h(p.x - e, p.z)) / (2 * e), sz = (h(p.x, p.z + e) - h(p.x, p.z - e)) / (2 * e);
        if (Number.isFinite(sx) && Number.isFinite(sz)) {
          gx -= clamp(sx * 8, -3, 3);
          gz -= clamp(sz * 8, -3, 3);
          const sl = Math.hypot(sx, sz), upw = wx * sx + wz * sz;
          if (upw > 0 && sl > 1e-4) {
            const k = clamp(upw / 3, 0, 0.8) * (1 - smoothstep(8, 16, u)), up = upw / sl;
            wx -= sx / sl * up * k;
            wz -= sz / sl * up * k;
          }
        }
      }
      const sdt = dt * slow;
      p.x += (0.8 * wx + p.vx + gx) * sdt;
      p.z += (0.8 * wz + p.vz + gz) * sdt;
      const grow = (0.4 * Math.max(0, p.d) + spread) * dt * pace, r1 = Math.min(FOG.widest, p.r + grow);
      if (r1 > p.r) {
        p.d *= (p.r / r1) ** 2;
        p.r = r1;
      }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * t.rewind);
      if (lift > 0) p.rise += lift * sdt;
      else p.rise = Math.max(0, p.rise - sdt);
      if (press > 0) p.rise = Math.max(0, p.rise - press * sdt);
      p.life -= dt * pace;
      const out = this.throughPortal(p.x, p.z);
      if (out) {
        p.x = out[0];
        p.z = out[1];
      }
    }
    this._fogs = this._fogs.filter((p) => p.d > 5e-3 && p.life > 0);
    this.fogs.fill(0);
    this.fogRise.fill(0);
    this._fogs.forEach((p, k) => {
      const o = k * 4;
      this.fogs[o] = p.x;
      this.fogs[o + 1] = p.z;
      this.fogs[o + 2] = p.r;
      this.fogs[o + 3] = Math.max(1e-3, clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)));
      this.fogRise[k] = p.rise;
    });
  }
  // ---- space: an end of a portal pair placed at (x, z) as near as can be on a whole number of map cells from
  // `from` (so that what goes through lands cell for cell), and kept a little inside the map
  _exit(e, from, x, z, size) {
    const cell = this._cell(), lo = PORTAL.edge, hi = (size || (this.map ? this.map.size : 1e9)) - PORTAL.edge;
    const snap = (a, want) => {
      let n = Math.round((clamp(want, lo, hi) - a) / cell);
      while (n > 0 && a + n * cell > hi) n--;
      while (n < 0 && a + n * cell < lo) n++;
      return n;
    };
    e.di = snap(from.x, x);
    e.dj = snap(from.z, z);
    e.x = from.x + e.di * cell;
    e.z = from.z + e.dj * cell;
  }
  // The portals open, last their time once let go (at the pace time runs at the way in), close over their last
  // moments, and are written out.
  _portals(dt) {
    const E = this._ends, P = this.portals;
    if (!this._hold && E.length) {
      this._plife -= dt * this.timeAt(E[0].x, E[0].z).scale;
      if (this._plife <= 0) E.length = 0;
    }
    if (!E.length) {
      P.fill(0);
      this.portalCells[0] = this.portalCells[1] = 0;
      return;
    }
    for (const e of E) e.open = Math.min(1, e.open + dt / PORTAL.open);
    const a = E[0], linked = E.length === 2, b = linked ? E[1] : a;
    const r = linked ? Math.min(this._pr, 0.45 * Math.hypot(b.x - a.x, b.z - a.z)) : this._pr;
    P[0] = a.x;
    P[1] = a.z;
    P[2] = r;
    P[3] = Math.min(a.open, b.open) * clamp(this._plife / PORTAL.close, 0, 1);
    P[4] = b.x;
    P[5] = b.z;
    P[6] = this._plife;
    P[7] = linked ? 1 : 0;
    this.portalCells[0] = linked ? b.di : 0;
    this.portalCells[1] = linked ? b.dj : 0;
  }
  // input: { sel: 0..9, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir, mag, peak } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player2, aim, camYaw, mapSize) {
    const c = input.cast, sel = input.sel, area = input.area;
    const pw = this.active >= 0 && !c.pressed ? this.active : sel;
    const whole = pw === WIND && area >= WHOLE;
    let ax = aim.x, az = aim.z;
    const ddx = ax - player2.x, ddz = az - player2.z, dist = Math.hypot(ddx, ddz);
    if (dist > REACH) {
      ax = player2.x + ddx / dist * REACH;
      az = player2.z + ddz / dist * REACH;
    }
    const ay = player2.flying && aim.hit === false ? this._height(ax, az) : aim.y;
    const R = whole ? 1e5 : radiusOf(area, pw), Rs = whole ? R_MAX : R;
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = sin, dz = -cos;
    const hasDir = !!c.hasDir;
    if (hasDir) {
      const wx = c.dx * cos + c.dy * sin, wz = c.dx * sin - c.dy * cos, l = Math.hypot(wx, wz) || 1;
      dx = wx / l;
      dz = wz / l;
    }
    let hint = "", ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1;
    this.sky.rain = 0;
    this.shake = 0;
    hole.born = false;
    this.blink = null;
    this.thunder.length = 0;
    let gathering = false;
    if (c.pressed) {
      this.active = sel;
      this.charge = 0;
      this.casts++;
      this._next = 0.15;
      this._hold = null;
      this.form = "";
      this._rang = false;
    }
    const i = this.active;
    if (i >= 0 && c.down && c.heldMs > TAP_MS) {
      const want = hasDir ? clamp(c.mag === void 0 ? 1 : c.mag, 0, 1) : clamp((c.heldMs - TAP_MS) / 1e3 / GROW_S, 0, 1);
      this.charge += (want - this.charge) * Math.min(1, dt * 10);
      const ch = this.charge, show2 = ch;
      if (i === WIND) {
        if (hasDir) {
          this.form = "Wind";
          this._set(0, mx, mz, R, 1, dx, dz, 3 + 42 * ch, 0, mx, mz, ay, show2);
        } else {
          this.form = "Whirl";
          this._set(0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, 6 + 44 * ch, 1, mx, mz, ay, show2);
        }
      } else if (i === FIRE) {
        const rate = (40 + 3460 * ch * ch) * Math.min(1, Math.sqrt(12 / Rs));
        this.form = hasDir ? "Driven fire" : "Heat";
        this._set(0, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, rate, 1, mx, mz, ay, show2);
      } else if (i === WATER) {
        const rate = (0.02 + 1.33 * Math.pow(ch, 1.5)) * Math.min(1, Math.pow(10 / Rs, 1.5));
        this.form = hasDir ? "Surge" : "Pour";
        this._set(0, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, rate, 0, mx, mz, ay, show2);
      } else if (i === GRAVITY) {
        const s = ch;
        if (hasDir) {
          const l = Math.hypot(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? py > 0 ? "Lift" : "Crush" : "Pull";
          if (crush) this.shake = clamp(1 - Math.hypot(ax - player2.x, az - player2.z) / (R + 30), 0, 1) * s;
          this._set(0, crush ? ax : mx, crush ? az : mz, R, 4, cos * px * 26 * s, sin * px * 26 * s, (py > 0 ? 3 : 5.5) * s, 3, mx, mz, ay, Math.abs(py) >= Math.abs(px) ? -py : 0);
          if (crush && s >= 0.3 && !this._rang) {
            this._rang = true;
            this._pulse(R * 1.5 / RING_SPEED + 0.25, ax, az, R * 2.4, 15, 0, 0, 0.55, R * 0.8, ay, 0, void 0, void 0, RING_SPEED);
          }
        } else if (hole.on) {
          this.form = "Black hole";
          this._clear(0);
        } else {
          this.form = "Gather";
          gathering = true;
          this._set(0, mx, mz, R, 4, 0, 0, 4 + 30 * ch, 2, mx, mz, ay, 0);
          if (R <= HOLE.under) {
            hole.charge += dt;
            if (hole.charge > HOLE.after * 0.4) this.form = "Gather: collapsing";
            if (hole.charge >= HOLE.after) {
              hole.on = true;
              hole.born = true;
              hole.age = 0;
              hole.x = mx;
              hole.z = mz;
              hole.y = ay + 4.5;
              hole.charge = 0;
              this._clear(0);
            }
          }
        }
      } else if (i === ICE) {
        const grow = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Rs)), tall = 0.12 + 0.88 * ch;
        if (hasDir) {
          const len = Math.min(R * 3, LIMIT), wide = Math.max(4.5, R * 0.3);
          this.form = "Ice wall";
          this._set(0, mx + dx * len, mz + dz * len, wide, 5, dx, dz, grow * 1.6, ch, mx, mz, ay, Math.min(clamp(R * 0.6, 2.5, 12), wide * 1.5) * tall);
        } else {
          this.form = "Freeze";
          this._set(0, mx, mz, R, 5, 0, 0, grow, ch, mx, mz, ay, clamp(R * 0.45, 1.2, 9) * tall);
        }
      } else if (i === LIGHTNING) {
        this._clear(0);
        if (hasDir) {
          this.form = "Chain lightning";
          if (!this._chain) this._chain = { x: mx, z: mz, d: 0, wait: 0 };
          const ch2 = this._chain;
          ch2.wait -= dt;
          if (ch2.wait <= 0 && ch2.d <= R * 2) {
            this._strike(ch2.x + dx * ch2.d, ch2.z + dz * ch2.d, 0.35 + 0.65 * ch, 4);
            ch2.d += 3 + 3 * ch;
            ch2.wait = 0.16 - 0.08 * ch;
          }
          if (ch2.d > R * 2) {
            ch2.d = 0;
            ch2.x = mx;
            ch2.z = mz;
            ch2.wait = 0.5;
          }
        } else {
          this.form = "Thunderstorm";
          this.sky.rain = 0.25 + 0.75 * ch;
          this.sky.rainX = mx;
          this.sky.rainZ = mz;
          this.sky.radius = Math.max(R, 12);
          this._next -= dt;
          if (this._next <= 0) {
            const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.9, pw2 = 0.4 + 0.6 * ch;
            this._strike(mx + Math.cos(a) * d, mz + Math.sin(a) * d, pw2, 14 + 22 * pw2);
            this._next = 2.4 - 2 * ch + rnd() * 0.5;
          }
          this._t += dt;
          const w = this.windAt(mx, mz) || [0, 0], wl = Math.hypot(w[0] || 0, w[1] || 0), ux = wl > 0.3 ? w[0] / wl : 1, uz = wl > 0.3 ? w[1] / wl : 0;
          const gust = 0.55 + 0.45 * Math.sin(this._t * 0.9) * Math.sin(this._t * 0.37 + 1);
          this._set(0, mx, mz, Math.max(R, 12) * 1.5, 1, ux, uz, 5 + (4 + 16 * ch) * gust, 0, mx, mz, ay, 0.3);
        }
      } else if (i === MIST) {
        this._clear(0);
        this.form = hasDir ? "Fog bank" : "Mist";
        this._next -= dt;
        if (this._next <= 0) {
          const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.8, v = hasDir ? 1.5 + 4 * ch : 0;
          this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, Math.max(4, R * 0.45), 0.4 + 0.8 * ch, FOG.life, dx * v, dz * v);
          this._next = FOG.every;
        }
      } else if (i === BLOOM) {
        if (hasDir) {
          const len = Math.min(R * 2, LIMIT);
          this.form = "Wild growth";
          this._set(0, mx + dx * len, mz + dz * len, Math.max(2, R * 0.35), 9, dx, dz, 0.1 + 0.9 * ch, 1, mx, mz, ay, show2);
        } else {
          this.form = "Bloom";
          this._set(0, mx, mz, R, 9, 0, 0, 0.1 + 0.9 * ch, 0, mx, mz, ay, show2);
        }
      } else if (i === TIME) {
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        let mode, s;
        if (back) {
          this.form = "Rewind";
          mode = 2;
          s = 0.2 + 0.8 * ch;
        } else if (hasDir) {
          this.form = "Fast forward";
          mode = 1;
          s = 7 * ch;
        } else {
          this.form = "Slow time";
          mode = 0;
          s = 0.45 + 0.5 * ch;
        }
        this._set(0, mx, mz, R, 16, 0, 0, s, mode, mx, mz, ay, 0.25 + 0.75 * ch);
      } else if (i === SPACE) {
        this._clear(0);
        if (hasDir) {
          this.form = "Portal pair";
          if (this._hold !== "pair") {
            this._ends = [{ x: mx, z: mz, open: 0 }, { x: mx, z: mz, open: 0 }];
            this._hold = "pair";
          }
          const a = this._ends[0], far = 15 + 135 * ch;
          a.x = mx;
          a.z = mz;
          this._exit(this._ends[1], a, mx + dx * far, mz + dz * far, mapSize);
          this._pr = Math.min(R, PORTAL.most);
        } else {
          this.form = "Portal";
          if (this._hold !== "one") {
            if (this._ends.length >= 2) this._ends.shift();
            this._ends.push({ x: mx, z: mz, open: 0 });
            this._hold = "one";
          }
          const e = this._ends[this._ends.length - 1];
          if (this._ends.length === 2) this._exit(e, this._ends[0], mx, mz, mapSize);
          else {
            e.x = mx;
            e.z = mz;
          }
          this._pr = Math.min(R, PORTAL.most) * (0.4 + 0.6 * ch);
          ringR = this._pr;
        }
        this._plife = PORTAL.life;
      }
      hint = this.form;
    }
    if (!gathering) hole.charge = 0;
    if (c.released && i >= 0) {
      this._clear(0);
      this._chain = null;
      this._hold = null;
      if (c.heldMs <= TAP_MS) {
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === void 0 ? 1 : c.peak, 0, 1) : 1;
        const fan = hasDir ? 0.3 : 0;
        if (i === WIND) {
          if (whole) this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1);
          else {
            const sp = 25 + 20 * f, run = Math.min(1.4 * R, 2.6 * sp), back = run / 2;
            const p = this._pulse(0.4 + run / sp, mx - dx * back, mz - dz * back, Math.max(4, R * 0.6), 1, dx, dz, 55 * f, 0, ay, 1);
            p.vx = dx * sp;
            p.vz = dz * sp;
            this._pulse(run / RING_SPEED + 0.2, mx - dx * back, mz - dz * back, Math.min(R * 1.8, run + 40), 15, dx, dz, 0.4 * f, 0, ay, 0.55, void 0, void 0, RING_SPEED);
          }
          hint = "Gust";
        } else if (i === FIRE) {
          this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9e3 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f);
          hint = "Flame";
          this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.3 * f, 0, ay, fan, void 0, void 0, RING_SPEED);
        } else if (i === WATER) {
          this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * Math.min(1, Math.pow(10 / Rs, 1.5)), 0, ay, 1);
          hint = "Burst";
          this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.25 * f, 0, ay, fan, void 0, void 0, RING_SPEED);
        } else if (i === GRAVITY) {
          const rr = Math.min(R, CRUSH_REACH);
          this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, 0);
          hint = "Slam";
          this.shake = clamp(1 - Math.hypot(ax - player2.x, az - player2.z) / (rr + 30), 0, 1) * f;
          this._pulse(rr * 1.5 / RING_SPEED + 0.25, ax, az, rr * 2.4, 15, 0, 0, 0.7 * f, rr * 0.8, ay, 0, void 0, void 0, RING_SPEED);
        } else if (i === ICE) {
          this._pulse(0.6, mx, mz, R, 5, 0, 0, 3 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, clamp(R * 0.45, 1.2, 9));
          hint = "Ice burst";
        } else if (i === LIGHTNING) {
          this._strike(mx, mz, 0.3 + 0.7 * f, Math.max(8, Math.min(R, 25)));
          hint = "Bolt";
        } else if (i === MIST) {
          this._puff(mx, mz, Math.max(4, R * 0.6), 0.9 * f, FOG.tapLife, hasDir ? dx * 3 : 0, hasDir ? dz * 3 : 0);
          hint = "Puff of mist";
        } else if (i === BLOOM) {
          this._pulse(0.7, mx, mz, R, 9, 0, 0, f, 2, ay, 1);
          hint = "Burst of bloom";
        } else if (i === TIME) {
          this._pulse(3, mx, mz, R, 16, 0, 0, 0.98, 3, ay, 1, void 0, void 0, 0, true);
          hint = "Stop time";
        } else {
          this.blink = { x: ax, z: az };
          this._pulse(6 / RING_SPEED + 0.25, ax, az, 6, 15, 0, 0, 0.5, 0, ay, 0, void 0, void 0, RING_SPEED);
          hint = "Blink";
        }
        this.tapped = i;
      } else if (i === WIND && this.charge > 0.15) {
        if (this.form === "Wind") this._pulse(8, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7);
        else this._pulse(6, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7);
      } else if (i === TIME && (this.form === "Slow time" || this.form === "Fast forward")) {
        const slow = this.form === "Slow time", s = slow ? 0.45 + 0.5 * this.charge : 7 * this.charge;
        if (s > 0.02) this._pulse(1, mx, mz, R, 16, 0, 0, s, slow ? 0 : 1, ay, 0.25 + 0.75 * this.charge);
      }
      this.active = -1;
      this.charge = 0;
    }
    for (const p of this.pulses) {
      if (p.t > 0) {
        const a = p.args, env = p.keep ? 1 : Math.min(1, p.t / (p.T * 0.5));
        const sdt = dt * (a[3] === 16 ? 1 : this.timeAt(a[0], a[1]).scale);
        if (p.vx || p.vz) {
          a[0] += p.vx * sdt;
          a[1] += p.vz * sdt;
        }
        if (a[3] === 1 && a[7] >= 0.5) {
          const w = this.windAt(a[0], a[1]) || [0, 0], age = p.T - p.t + p.wob;
          a[0] += (0.7 * (w[0] || 0) + 1.5 * Math.sin(age * 1.3)) * sdt;
          a[1] += (0.7 * (w[1] || 0) + 1.5 * Math.cos(age * 1.1)) * sdt;
        }
        a[7] += p.grow * sdt;
        this._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[10], a[11], a[8], a[9]);
        p.t -= sdt;
      } else this._clear(p.slot);
    }
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 1 || b[o + 7] < 0.5 || b[o + 6] <= 0) continue;
      let wx = 0, wz = 0;
      for (let j = 0; j < 8; j++) {
        const q = j * 12;
        if (j === k || b[q + 3] !== 1 || b[q + 7] > 0.5 || b[q + 6] <= 0) continue;
        const d = Math.hypot(b[o] - b[q], b[o + 1] - b[q + 1]) / Math.max(b[q + 2], 0.01), f = 1 - clamp((d - 0.5) / 0.5, 0, 1);
        wx += b[q + 4] * b[q + 6] * f;
        wz += b[q + 5] * b[q + 6] * f;
      }
      const w = Math.hypot(wx, wz);
      if (w <= 0) continue;
      b[o + 6] *= 1 - clamp(w / (b[o + 6] * 1.1), 0, 0.85);
      const p = this.pulses.find((q) => q.slot === k);
      if (p && p.t > 0) {
        p.args[0] += wx * dt * 0.6;
        p.args[1] += wz * dt * 0.6;
      }
    }
    if (hole.on) {
      hole.age += dt * this.timeAt(hole.x, hole.z).scale;
      const a = hole.age, L2 = HOLE.life;
      hole.pull = clamp(a / 0.8, 0, 1) * clamp((L2 - a) / 0.35, 0, 1);
      hole.flash = clamp(1 - (L2 - a) / 0.5, 0, 1);
      hole.eventR = 0.6 + 1.9 * clamp(a / 2.5, 0, 1);
      this.shake = Math.max(this.shake, clamp(1 - Math.hypot(hole.x - player2.x, hole.z - player2.z) / (HOLE.reach * 1.5), 0, 1) * (0.5 + 0.5 * hole.flash) * hole.pull);
      if (a >= L2) {
        hole.on = false;
        hole.pull = 0;
        hole.flash = 0;
      }
      if (!hint) hint = "Black hole";
    }
    this._portals(dt);
    for (const bt of this._bolts) bt.age += dt / 0.3 * this.timeAt(bt.x, bt.z).scale;
    this._bolts = this._bolts.filter((bt) => bt.age < 1);
    this.bolts.fill(0);
    this._bolts.forEach((bt, k) => this.bolts.set([bt.x, bt.y, bt.z, Math.max(bt.age, 1e-3)], k * 4));
    this.flash = Math.max(0, this.flash - dt * 4);
    this._mist(dt);
    const m = this.reticle, shown = i >= 0 ? i : sel;
    if (shown === SPACE && this._hold !== "one") ringR = Math.min(R, PORTAL.most);
    m.x = ax;
    m.z = az;
    m.r = ringR;
    m.kind = shown + 1;
    const showDir = hasDir && shown !== TIME && !(shown === GRAVITY && Math.abs(c.dy) > Math.abs(c.dx));
    m.dx = dx;
    m.dz = dz;
    m.arrow = showDir ? clamp(R * 0.8, 2.5, 30) : 0;
    m.glow = i >= 0 && c.down ? 0.55 + 0.45 * this.charge : 0.2;
    this.hint = hint;
    return hint;
  }
};

// src/ui/touch.js
var FULL = 1.35;
var POWERS = ["wind", "fire", "water", "gravity", "ice", "lightning", "mist", "growth", "time", "space"];
var PER_PAGE = 5;
var PAGES = POWERS.length / PER_PAGE;
var ICONS = {
  wind: '<path d="M4 9h11a3 3 0 1 0-3-3M4 14h15a3 3 0 1 1-3 3M4 19h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fire: '<path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="currentColor"/>',
  water: '<path d="M12 2.500c3 4.500 6 7.500 6 11.500a6 6 0 0 1-12 0c0-4 3-7 6-11.500z" fill="currentColor"/>',
  gravity: '<circle cx="12" cy="12" r="3.200" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.600 2.600M16.400 16.400L19 19M19 5l-2.600 2.600M7.600 16.400L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ice: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M12 5.500l-2.300-2M12 5.500l2.300-2M12 18.500l-2.300 2M12 18.500l2.300 2" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>',
  lightning: '<path d="M13.500 2L5 13.500h5.500L9 22l9-12.500h-5.500z" fill="currentColor"/>',
  growth: '<path d="M12 21V11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 12C12 7 8 4 3 4c0 5 3.500 8 9 8zM12 14c0-4 3-7 8-7 0 4-3 7-8 7z" fill="currentColor"/>',
  mist: '<path d="M3 7h13M6 11h15M3 15h14M7 19h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  time: '<path d="M6 3h12M6 21h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7.500 3c0 4.500 4.500 6 4.500 9s-4.500 4.500-4.500 9M16.500 3c0 4.500-4.500 6-4.500 9s4.500 4.500 4.500 9" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M9.400 6.500h5.200c-.6 1.600-2.600 2.400-2.600 3.800 0-1.400-2-2.200-2.600-3.800zM8.700 20.200c.8-2.600 3.300-3 3.300-5 0 2 2.500 2.400 3.300 5z" fill="currentColor"/>',
  space: '<circle cx="12" cy="12" r="8.600" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 6.800l1.300 3.900 3.900 1.300-3.900 1.300L12 17.200l-1.300-3.900L6.800 12l3.900-1.300z" fill="currentColor"/>',
  jump: '<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  // a wing: three feathers fanning up and out from the shoulder
  fly: '<path d="M3.500 18.500Q7.500 7 20.500 3.500Q17.500 12.500 3.500 18.500zM5 20Q12 12.500 21.500 10.500Q16.500 17 5 20zM7 21.500Q13 17.500 20 17Q14.500 21 7 21.500z" fill="currentColor"/>'
};
var MAX_POINTERS = 6;
var ROLE_NONE = 0;
var ROLE_STICK = 1;
var ROLE_LOOK = 2;
var ROLE_BUTTON = 3;
var ROLE_CAST = 4;
var ROLE_SIZE = 5;
var TouchControls = class {
  constructor(root) {
    this.root = root;
    this.enabled = true;
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
    this.lookDX = 0;
    this.lookDY = 0;
    this.jumpPressed = false;
    this.jumpHeld = false;
    this.flyPressed = false;
    this.descend = false;
    this.flying = false;
    this.sel = 0;
    this.page = 0;
    this.area = 0.2;
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 0, peak: 0 };
    this.sizeChangedAt = -1e9;
    this._castX = 0;
    this._castY = 0;
    this.anyTouch = false;
    this._id = new Int32Array(MAX_POINTERS).fill(-1);
    this._role = new Uint8Array(MAX_POINTERS);
    this._btn = new Int8Array(MAX_POINTERS).fill(-1);
    this._x = new Float32Array(MAX_POINTERS);
    this._y = new Float32Array(MAX_POINTERS);
    this._stickX = 0;
    this._stickY = 0;
    this._keys = /* @__PURE__ */ new Set();
    this._keyMove = false;
    this._build();
    this.layout();
    const opt = { passive: false };
    root.addEventListener("pointerdown", (e) => this._down(e), opt);
    root.addEventListener("pointermove", (e) => this._move(e), opt);
    root.addEventListener("pointerup", (e) => this._up(e), opt);
    root.addEventListener("pointercancel", (e) => this._up(e), opt);
    root.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("resize", () => this.layout());
    window.addEventListener("blur", () => this.releaseAll());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.releaseAll();
    });
    window.addEventListener("keydown", (e) => this._key(e, true));
    window.addEventListener("keyup", (e) => this._key(e, false));
  }
  _build() {
    const mk = (cls, html = "") => {
      const d = document.createElement("div");
      d.className = cls;
      d.innerHTML = html;
      this.root.appendChild(d);
      return d;
    };
    this.elStick = mk("tc-stick", '<div class="tc-knob"></div>');
    this.elKnob = this.elStick.firstChild;
    this.elAim = mk("tc-aim");
    const svg = (name) => `<svg viewBox="0 0 24 24" width="100%" height="100%">${ICONS[name]}</svg>`;
    this.elJump = mk("tc-btn tc-jump", svg("jump"));
    this.elFly = mk("tc-btn tc-fly", svg("fly"));
    this.elSel = [0, 1, 2, 3, 4].map((i) => mk("tc-btn tc-sel tc-" + POWERS[i], svg(POWERS[i])));
    this.elPage = mk("tc-btn tc-page", '<div class="tc-dots">' + "<i></i>".repeat(PAGES) + "</div>");
    this.elPad = mk("tc-pad tc-" + POWERS[this.sel], '<div class="tc-charge"></div><div class="tc-padarrow"></div><div class="tc-padknob"></div>');
    this.elPadArrow = this.elPad.children[1];
    this.elPadKnob = this.elPad.children[2];
    this.elMeter = mk("tc-meter");
    this.elSize = mk("tc-size", '<div class="tc-sizefill"></div><div class="tc-sizeknob"></div><div class="tc-sizelabel"></div>');
    this.elSizeFill = this.elSize.children[0];
    this.elSizeKnob = this.elSize.children[1];
    this.elSizeLabel = this.elSize.children[2];
    this._icons = POWERS.map((p) => svg(p));
    this.buttons = [];
  }
  // Places the buttons for the current page size (CSS pixels).
  layout() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    this.W = W;
    this.H = H;
    const s = Math.min(1.25, Math.max(0.8, H / 330));
    const rPad = 46 * s, rJ = 29 * s, rS = 19 * s, rF = 26 * s;
    const px = W - 20 * s - rPad, py = H - 16 * s - rPad;
    this.buttons.length = 0;
    const place = (el, cx, cy, r, kind) => {
      el.style.width = el.style.height = r * 2 + "px";
      el.style.left = cx - r + "px";
      el.style.top = cy - r + "px";
      this.buttons.push({ el, cx, cy, r, kind });
    };
    const arc = 100 * s, angles = [200, 224, 248, 272, 296];
    for (let i = 0; i < PER_PAGE; i++) {
      const a = angles[i] * Math.PI / 180;
      place(this.elSel[i], px + Math.cos(a) * arc, py + Math.sin(a) * arc, rS, i);
    }
    {
      const a = 236 * Math.PI / 180, rr = 138 * s;
      place(this.elPage, px + Math.cos(a) * rr, py + Math.sin(a) * rr, 15 * s, "page");
    }
    const jx = px - rPad - 16 * s - rJ;
    place(this.elJump, jx, H - 16 * s - rJ, rJ, "jump");
    place(this.elFly, jx - rJ - 12 * s - rF, H - 16 * s - rF, rF, "fly");
    place(this.elPad, px, py, rPad, "pad");
    this.elMeter.style.left = px - 30 + "px";
    this.elMeter.style.top = py - rPad - 24 * s + "px";
    this.padR = rPad;
    const sw = 30 * s, top = 14 * s, bottom = py + Math.sin(296 * Math.PI / 180) * arc - rS - 12 * s;
    this.size = { x: W - 14 * s - sw, y: top, w: sw, h: Math.max(60 * s, bottom - top) };
    const e = this.elSize.style;
    e.left = this.size.x + "px";
    e.top = this.size.y + "px";
    e.width = this.size.w + "px";
    e.height = this.size.h + "px";
    this.stickR = 58 * s;
    this.elStick.style.width = this.elStick.style.height = this.stickR * 2 + "px";
    this._showSel();
    this._showSize();
  }
  // Turns the page of power buttons (the chosen power stays chosen).
  setPage(p) {
    this.page = (p % PAGES + PAGES) % PAGES;
    this._showSel();
  }
  // Chooses a power (0..9).
  setSel(i) {
    if (i === this.sel) return;
    this.sel = i;
    this.sizeChangedAt = performance.now();
    this._showSel();
    this.elSize._q = -1;
    this._showSize();
  }
  setArea(a) {
    a = Math.max(0, Math.min(1, a));
    if (a === this.area) return;
    this.area = a;
    this.sizeChangedAt = performance.now();
    this._showSize();
  }
  _showSel() {
    for (let i = 0; i < PER_PAGE; i++) {
      const p = this.page * PER_PAGE + i, el = this.elSel[i];
      if (el._p !== p) {
        el._p = p;
        el.className = "tc-btn tc-sel tc-" + POWERS[p];
        el.innerHTML = this._icons[p];
      }
      el.classList.toggle("sel", p === this.sel);
    }
    const dots = this.elPage.firstChild.children;
    for (let i = 0; i < dots.length; i++) dots[i].className = i === this.page ? "on" : "";
    this.elPad.className = "tc-pad tc-" + POWERS[this.sel] + (this.cast.down ? " on" : "");
    this.elPadKnob.innerHTML = this._icons[this.sel];
  }
  _showSize() {
    const a = this.area, q = Math.round(a * 200);
    if (this.elSize._q === q) return;
    this.elSize._q = q;
    this.elSizeFill.style.height = 4 + a * 96 + "%";
    this.elSizeKnob.style.bottom = `calc(${(a * 100).toFixed(1)}% - ${(a * this.size.w).toFixed(1)}px)`;
    const label = sizeLabel(a, this.sel);
    if (this.elSizeLabel.textContent !== label) this.elSizeLabel.textContent = label;
    this.elSize.classList.toggle("whole", label === "whole map");
  }
  setEnabled(on) {
    this.enabled = on;
    this.root.style.visibility = on ? "visible" : "hidden";
    if (!on) this.releaseAll();
  }
  // The game says whether the player is flying: the fly button is lit while they are.
  setFlying(on) {
    on = !!on;
    if (on === this.flying) return;
    this.flying = on;
    this.elFly.classList.toggle("flying", on);
    if (this._keys.size) this._keyMoves();
  }
  releaseAll() {
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1) this._release(i, performance.now());
    this._keys.clear();
    this._keyMove = false;
    this.moveX = this.moveY = 0;
    this.sprint = false;
    this.jumpHeld = false;
    this.descend = false;
    if (this.cast.down) this._castEnd(performance.now());
  }
  // Call once per frame after reading: clears the per-frame parts.
  take(now) {
    this.lookDX = 0;
    this.lookDY = 0;
    this.jumpPressed = false;
    this.flyPressed = false;
    const c = this.cast;
    c.pressed = false;
    if (c.released) {
      c.released = false;
      c.hasDir = false;
    }
    if (c.down) c.heldMs = now - c.since;
  }
  _slot(id) {
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] === id) return i;
    return -1;
  }
  _hit(x, y) {
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i];
      const dx = x - b.cx, dy = y - b.cy;
      if (dx * dx + dy * dy < b.r * b.r * 1.3) return i;
    }
    return -1;
  }
  _inSize(x, y) {
    const z = this.size;
    return x > z.x - 12 && x < z.x + z.w + 14 && y > z.y - 10 && y < z.y + z.h + 10;
  }
  _sizeFrom(y) {
    const z = this.size, pad = z.w / 2;
    this.setArea(1 - (y - z.y - pad) / Math.max(1, z.h - 2 * pad));
  }
  _castBegin(now, x, y) {
    const c = this.cast;
    if (c.down) return;
    c.down = true;
    c.since = now;
    c.pressed = true;
    c.released = false;
    c.heldMs = 0;
    c.dx = 0;
    c.dy = 0;
    c.hasDir = false;
    c.mag = 0;
    c.peak = 0;
    this._castX = x;
    this._castY = y;
    this.elPad.classList.add("on");
    this._showPad(0, 0);
  }
  _castMove(x, y) {
    const c = this.cast, R = this.padR, ox = x - this._castX, oy = y - this._castY, d = Math.hypot(ox, oy);
    if (d > R * (c.hasDir ? 0.16 : 0.32)) {
      c.hasDir = true;
      c.dx = ox / d;
      c.dy = -oy / d;
      c.mag = Math.max(0, Math.min(1, (d / R - 0.32) / (FULL - 0.32)));
      c.peak = Math.max(c.peak, c.mag);
    } else {
      c.hasDir = false;
      c.mag = 0;
    }
    const k = (d > R * FULL ? R * FULL / d : 1) / FULL;
    this._showPad(ox * k, oy * k);
  }
  _castEnd(now) {
    const c = this.cast;
    if (!c.down) return;
    c.down = false;
    c.released = true;
    c.heldMs = now - c.since;
    this.elPad.classList.remove("on");
    this._showPad(0, 0);
    this.setCharge(0);
  }
  _showPad(ox, oy) {
    this.elPadKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    const c = this.cast;
    this.elPadArrow.style.opacity = c.down && c.hasDir ? "1" : "0";
    if (c.hasDir) this.elPadArrow.style.transform = `rotate(${(Math.atan2(c.dx, c.dy) * 180 / Math.PI).toFixed(0)}deg)`;
  }
  _down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const r = this.root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const s = this._slot(-1);
    if (s < 0) return;
    this._id[s] = e.pointerId;
    this._x[s] = x;
    this._y[s] = y;
    this._btn[s] = -1;
    this.anyTouch = true;
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch (err) {
    }
    const hit = this._hit(x, y);
    const now = performance.now();
    if (hit >= 0) {
      const b = this.buttons[hit];
      if (b.kind === "pad") {
        this._role[s] = this.cast.down ? ROLE_NONE : ROLE_CAST;
        this._castBegin(now, x, y);
        return;
      }
      this._role[s] = ROLE_BUTTON;
      this._btn[s] = hit;
      b.el.classList.add("on");
      if (b.kind === "jump") {
        this.jumpPressed = true;
        this.jumpHeld = true;
      } else if (b.kind === "fly") this.flyPressed = true;
      else if (b.kind === "page") this.setPage(this.page + 1);
      else this.setSel(this.page * PER_PAGE + b.kind);
    } else if (this._inSize(x, y)) {
      this._role[s] = ROLE_SIZE;
      this._sizeFrom(y);
    } else if (x < this.W * 0.42 && !this._hasRole(ROLE_STICK)) {
      this._role[s] = ROLE_STICK;
      this._stickX = x;
      this._stickY = y;
      this._showStick(x, y, 0, 0);
    } else {
      this._role[s] = ROLE_LOOK;
    }
  }
  _hasRole(role) {
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1 && this._role[i] === role) return true;
    return false;
  }
  _move(e) {
    const s = this._slot(e.pointerId);
    if (s < 0) return;
    e.preventDefault();
    const r = this.root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const dx = x - this._x[s], dy = y - this._y[s];
    this._x[s] = x;
    this._y[s] = y;
    const role = this._role[s];
    if (role === ROLE_STICK) {
      let ox = x - this._stickX, oy = y - this._stickY;
      const d = Math.hypot(ox, oy), R = this.stickR;
      if (d > R) {
        this._stickX += ox * (1 - R / d);
        this._stickY += oy * (1 - R / d);
        ox = x - this._stickX;
        oy = y - this._stickY;
      }
      const dead = 0.12;
      let m = Math.min(1, Math.hypot(ox, oy) / R);
      const k = m > dead ? (m - dead) / (1 - dead) / (m || 1) : 0;
      this.moveX = ox / R * k;
      this.moveY = -(oy / R) * k;
      this.sprint = m > 0.93;
      this._showStick(this._stickX, this._stickY, ox, oy);
    } else if (role === ROLE_LOOK) {
      this.lookDX += dx;
      this.lookDY += dy;
    } else if (role === ROLE_CAST) {
      this._castMove(x, y);
    } else if (role === ROLE_SIZE) {
      this._sizeFrom(y);
    }
  }
  _up(e) {
    const s = this._slot(e.pointerId);
    if (s < 0) return;
    e.preventDefault();
    this._release(s, performance.now());
  }
  _release(s, now) {
    const role = this._role[s];
    if (role === ROLE_STICK) {
      this.moveX = 0;
      this.moveY = 0;
      this.sprint = false;
      this.elStick.style.opacity = "0";
    } else if (role === ROLE_CAST) this._castEnd(now);
    else if (role === ROLE_BUTTON) {
      const b = this.buttons[this._btn[s]];
      b.el.classList.remove("on");
      if (b.kind === "jump") this.jumpHeld = false;
    }
    this._id[s] = -1;
    this._role[s] = ROLE_NONE;
    this._btn[s] = -1;
  }
  _showStick(bx, by, ox, oy) {
    const R = this.stickR;
    this.elStick.style.opacity = "1";
    this.elStick.style.transform = `translate(${(bx - R).toFixed(1)}px, ${(by - R).toFixed(1)}px)`;
    this.elKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    this.elStick.classList.toggle("sprint", this.sprint);
  }
  // The meter: a ring round the cast pad and a number over it, showing how much of the power is in use (0..1).
  setCharge(v) {
    const el = this.elPad.firstChild;
    const q = this.cast.down ? Math.max(1, Math.round(v * 40)) : 0;
    if (el._q !== q) {
      el._q = q;
      el.style.setProperty("--c", q * 9 + "deg");
      el.style.opacity = q ? "1" : "0";
      this.elMeter.textContent = q ? Math.round(q * 2.5) + "%" : "";
    }
  }
  // Keyboard stand-ins: WASD and shift to move, space to jump, 1-5 choose a power, [ and ] change the size,
  // E casts, and the arrow keys held with E send it that way. F takes off or stops flying; in flight space rises and
  // shift or C sinks.
  _key(e, down) {
    if (!this.enabled || e.repeat) return;
    const k = e.key.toLowerCase();
    const now = performance.now();
    if (down) this._keys.add(k);
    else this._keys.delete(k);
    const K = this._keys;
    if ("wasd".includes(k) || k === "shift" || k === "c") this._keyMoves();
    else if (k === " ") {
      if (down) this.jumpPressed = true;
      this.jumpHeld = down;
    } else if (k >= "1" && k <= "5") {
      if (down) this.setSel(this.page * PER_PAGE + (+k - 1));
    } else if (k === "tab" || k === "p") {
      if (down) this.setPage(this.page + 1);
    } else if (k === "[" || k === "]") {
      if (down) this.setArea(this.area + (k === "]" ? 0.05 : -0.05));
    } else if (k === "e") {
      if (down) this._castBegin(now, 0, 0);
      else this._castEnd(now);
    } else if (k === "f") {
      if (down) this.flyPressed = true;
    }
    if (k >= "6" && k <= "9" && down) this._keyMag = (+k - 5) / 4;
    if (k.startsWith("arrow") && this.cast.down) {
      const x = (K.has("arrowright") ? 1 : 0) - (K.has("arrowleft") ? 1 : 0), y = (K.has("arrowup") ? 1 : 0) - (K.has("arrowdown") ? 1 : 0), l = Math.hypot(x, y);
      const c = this.cast;
      c.hasDir = l > 0;
      if (l > 0) {
        c.dx = x / l;
        c.dy = y / l;
        c.mag = this._keyMag === void 0 ? 1 : this._keyMag;
        c.peak = Math.max(c.peak, c.mag);
      }
      this._showPad(c.hasDir ? c.dx * this.padR * 0.6 : 0, c.hasDir ? -c.dy * this.padR * 0.6 : 0);
    }
  }
  // WASD from the keys held; shift sprints on foot, and in flight shift (or C) sinks instead
  _keyMoves() {
    const K = this._keys;
    const x = (K.has("d") ? 1 : 0) - (K.has("a") ? 1 : 0), y = (K.has("w") ? 1 : 0) - (K.has("s") ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    this.moveX = x / l;
    this.moveY = y / l;
    this.sprint = !this.flying && K.has("shift") && (x !== 0 || y !== 0);
    this.descend = this.flying && (K.has("shift") || K.has("c"));
  }
};

// src/core/pacer.js
var Pacer = class {
  constructor() {
    this.refresh = 1e3 / 60;
    this.target = 1e3 / 30;
    this.running = false;
    this.onFrame = null;
    this.lastFrame = 0;
    this.frames = 0;
    this._tick = this._tick.bind(this);
  }
  // Measures the refresh period from a short run of animation frames.
  async calibrate(samples = 40) {
    const ts = [];
    for (let i = 0; i < samples; i++) ts.push(await new Promise((r) => requestAnimationFrame(r)));
    const d = [];
    for (let i = 5; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
    d.sort((a, b) => a - b);
    const m = d[d.length >> 1];
    if (m > 3 && m < 40) this.refresh = m;
    this.target = Math.max(1, Math.round(1e3 / 30 / this.refresh)) * this.refresh;
    return this.refresh;
  }
  start(onFrame) {
    this.onFrame = onFrame;
    this.lastFrame = 0;
    if (!this.running) {
      this.running = true;
      requestAnimationFrame(this._tick);
    }
  }
  stop() {
    this.running = false;
  }
  _tick(t) {
    if (!this.running) return;
    requestAnimationFrame(this._tick);
    if (this.lastFrame === 0) {
      this.lastFrame = t - this.target;
    }
    const interval = t - this.lastFrame;
    if (interval < this.target - this.refresh * 0.5) return;
    this.lastFrame = t;
    this.frames++;
    this.onFrame(t, interval);
  }
};

// src/core/stats.js
var Ring = class {
  constructor(n) {
    this.a = new Float32Array(n);
    this.n = n;
    this.i = 0;
    this.count = 0;
    this._scratch = new Float32Array(n);
  }
  push(v) {
    this.a[this.i] = v;
    this.i = (this.i + 1) % this.n;
    if (this.count < this.n) this.count++;
  }
  clear() {
    this.i = 0;
    this.count = 0;
  }
  last(k = 0) {
    return this.a[(this.i - 1 - k + this.n * 2) % this.n];
  }
  // Largest of the newest k values.
  max(k = this.count) {
    k = Math.min(k, this.count);
    let m = -Infinity;
    for (let j = 0; j < k; j++) {
      const v = this.last(j);
      if (v > m) m = v;
    }
    return k ? m : 0;
  }
  mean(k = this.count) {
    k = Math.min(k, this.count);
    let s = 0;
    for (let j = 0; j < k; j++) s += this.last(j);
    return k ? s / k : 0;
  }
  // q in 0..1 over the newest k values (sorts a scratch copy; no allocation).
  quantile(q, k = this.count) {
    k = Math.min(k, this.count);
    if (!k) return 0;
    const s = this._scratch.subarray(0, k);
    for (let j = 0; j < k; j++) s[j] = this.last(j);
    s.sort();
    return s[Math.min(k - 1, Math.floor(q * k))];
  }
};
var EventLog = class {
  constructor(n = 256) {
    this.t = new Float64Array(n);
    this.label = new Array(n).fill("");
    this.n = n;
    this.i = 0;
    this.count = 0;
  }
  mark(label, t = performance.now()) {
    this.t[this.i] = t;
    this.label[this.i] = label;
    this.i = (this.i + 1) % this.n;
    if (this.count < this.n) this.count++;
  }
  // Labels of events within `window` ms before time t.
  near(t, window2 = 250) {
    const out = [];
    for (let j = 0; j < this.count; j++) {
      const k = (this.i - 1 - j + this.n * 2) % this.n;
      const dt = t - this.t[k];
      if (dt >= -20 && dt <= window2) out.push(this.label[k]);
    }
    return out.reverse();
  }
};
function summarize(values) {
  const n = values.length;
  if (!n) return { n: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0, min: 0 };
  const s = Float64Array.from(values).sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i];
  const q = (p) => s[Math.min(n - 1, Math.floor(p * n))];
  return { n, mean: sum / n, min: s[0], p50: q(0.5), p95: q(0.95), p99: q(0.99), max: s[n - 1] };
}

// src/core/governor.js
var SETTLE = 8;
var MEASURE = 24;
var LATE_MEASURE = 120;
var Governor = class {
  constructor(opt = {}) {
    this.target = opt.target ?? 33.333;
    this.capCool = opt.cap ?? 11;
    this.cap = this.capCool;
    this.fill = opt.fill ?? 0.8;
    this.satUtil = opt.satUtil ?? 0.8;
    this.ref = 0;
    this.busy = new Ring(64);
    this.works = new Ring(64);
    this.lastRef = 0;
    this.clock = 0;
    this.work = 0;
    this.util = 0;
    this.utilLong = 0;
    this.limit = opt.limit ?? 30;
    this.budget = opt.budget ?? 27;
    this.comfort = opt.comfort ?? 24;
    this.plateau = 0;
    this.jsLimit = opt.jsLimit ?? 9;
    this.onChange = opt.onChange || (() => {
    });
    this.enabled = true;
    this.knobs = [];
    this.total = new Ring(128);
    this.js = new Ring(128);
    this.interval = new Ring(128);
    this.frame = 0;
    this.lastTrouble = -1e9;
    this.lateRecent = 0;
    this.lateHold = 0;
    this.outsideUntil = 0;
    this.lateBackoff = 300;
    this.lastSat = -1e9;
    this.wait = 0;
    this.trial = null;
    this.kindBlocked = { pixels: 0, work: 0, page: 0 };
    this.changes = 0;
    this.lastReason = "";
  }
  // levels: number of levels. loss: array (length levels-1) of visual loss for stepping from level i to i+1.
  // apply(level): makes it so, without allocating or compiling anything.
  // gain: first guess of what one step saves (ms of work at full clock; ms of finish time in the fallback).
  addKnob({ name, kind, levels, level = 0, loss, apply, gain = 1, min = 0 }) {
    const k = {
      name,
      kind,
      levels,
      level,
      min,
      loss: loss || new Array(levels - 1).fill(1),
      apply,
      gainMs: new Float32Array(Math.max(1, levels - 1)).fill(gain),
      gainKnown: new Uint8Array(Math.max(1, levels - 1)),
      blockedUntil: 0,
      backoff: 150,
      uselessUntil: 0,
      lastUp: -1e9
    };
    this.knobs.push(k);
    apply(level);
    return k;
  }
  knob(name) {
    return this.knobs.find((k) => k.name === name);
  }
  // Sets a knob directly (benchmark, or a fixed setting). The governor leaves trials alone meanwhile.
  force(name, level) {
    const k = this.knob(name);
    if (k && k.level !== level) {
      k.level = level;
      k.apply(level);
    }
    this.trial = null;
    this.wait = SETTLE;
  }
  // Forgets recent readings (after the benchmark has been adding load of its own) and waits for fresh ones.
  settle() {
    this.busy.clear();
    this.works.clear();
    this.trial = null;
    this.wait = 30;
    this.lastTrouble = this.frame;
  }
  // The time of the reference stage with the GPU at full clock (measured during a burst of load while loading).
  setReference(ms) {
    if (ms > 0) this.ref = ms;
  }
  // Call when the GPU's stopwatch reports a frame: how long it worked, and how long the reference stage took (0 if it did not run).
  // (The reference stage may run only every other frame; its last reading stands in between.)
  workSample(busy, refMs) {
    if (refMs > 0) {
      this.lastRef = this.lastRef > 0 ? this.lastRef * 0.7 + refMs * 0.3 : refMs;
    }
    if (!(busy > 0) || !(this.lastRef > 0) || !(this.ref > 0)) return;
    const clock2 = Math.min(1, this.ref / this.lastRef);
    if (this.lastRef < this.ref) this.ref += (this.lastRef - this.ref) * 0.02;
    this.busy.push(busy);
    this.works.push(busy * clock2);
    this.clock = clock2;
  }
  _work() {
    if (!(this.ref > 0) || this.works.count < 16) return false;
    this.util = this.busy.mean(16) / this.target;
    this.utilLong = this.busy.mean(32) / this.target;
    this.work = this.works.mean(24);
    return true;
  }
  // Call once per drawn frame. total may be from a few frames ago: only windows of it are used.
  update(interval, js, total, refresh = 16.667) {
    this.frame++;
    this.interval.push(interval);
    this.js.push(js);
    this.total.push(total);
    const late = interval > this.target + refresh * 0.5;
    this.lateRecent = this.lateRecent * (1 - 1 / 90) + (late ? 1 : 0);
    const byWork = this._work();
    if (!this.enabled || this.frame < 45) return;
    if (byWork) this._updateWork(late);
    else if (this.ref > 0) return;
    else this._updateTime(late || total > this.target);
  }
  // ---------------------------------------------------------------- steering on work
  _updateWork(late) {
    if (this.cap < this.capCool && this.frame - this.lastSat > 5400) this.cap = Math.min(this.capCool, this.cap + 5e-4);
    const saturated = this.util > this.satUtil && this.utilLong > this.satUtil;
    const lateOften = this.lateRecent >= 4;
    const outside = this.frame < this.outsideUntil;
    if (late && !outside || saturated) this.lastTrouble = this.frame;
    if (saturated) this.lastSat = this.frame;
    if (this.lateRecent < 0.5) this.lateBackoff = 300;
    if (this.trial) {
      this._trialWork(late, saturated);
      return;
    }
    if (this.wait > 0) {
      this.wait--;
      if (!saturated) return;
    }
    if (saturated) {
      this.cap = Math.max(3, Math.min(this.cap, this.work));
      this._stepDown("the GPU has no faster clock left", this.work, "gpu");
      return;
    }
    if (this.work > this.cap * 0.9) {
      this._stepDown("over the work ceiling", this.work, "gpu");
      return;
    }
    if (lateOften && this.frame >= this.lateHold) {
      const page = this.js.quantile(0.9, 24) > this.jsLimit;
      if (!this._stepDown(page ? "late frames, page work is slow" : "late frames", this.work, page ? "page" : "late")) this._lateGiveUp(!page);
      return;
    }
    if (this.frame - this.lastTrouble > 150 && (outside || this.lateRecent < 1)) this._stepUpWork();
  }
  _stepUpWork() {
    let best = null, bestLoss = -1;
    for (const k of this.knobs) {
      if (k.level <= k.min || k.kind === "page") continue;
      if (k.blockedUntil > this.frame) continue;
      if (this.work + k.gainMs[k.level - 1] * 1.2 > this.cap * this.fill) continue;
      const loss = k.loss[k.level - 1];
      if (loss > bestLoss) {
        best = k;
        bestLoss = loss;
      }
    }
    if (best) this._begin(best, best.level - 1, 1, "spare capacity", this.work);
    else this.wait = 30;
  }
  _trialWork(late, saturated) {
    const t = this.trial, k = t.knob, age = this.frame - t.start;
    if (age <= SETTLE) return;
    if (late) t.lateDuring++;
    const full = saturated || t.dir > 0 && age >= SETTLE + MEASURE && this.util > 0.78;
    if (t.dir > 0 && (t.lateDuring >= 2 + t.lateBefore * (age - SETTLE) / 90 * 1.5 || full)) {
      if (full) {
        this.cap = Math.max(3, Math.min(this.cap, Math.max(this.work, t.before / 0.88)));
        this.lastSat = this.frame;
      }
      k.level = t.from;
      k.apply(t.from);
      k.backoff = Math.min(7200, k.backoff * 2);
      k.blockedUntil = this.frame + k.backoff;
      this.onChange(k, t.to, t.from, "step up did not fit", { work: this.work });
      this.trial = null;
      this.wait = SETTLE + 10;
      this.changes++;
      return;
    }
    const byLate = t.dir < 0 && t.mode !== "gpu";
    if (age < SETTLE + (byLate ? LATE_MEASURE : MEASURE)) return;
    const after = this.work, idx = Math.min(t.from, t.to);
    if (byLate) {
      if (t.lateDuring > t.lateBefore * (LATE_MEASURE / 90) * 0.35) {
        k.level = t.from;
        k.apply(t.from);
        k.uselessUntil = this.frame + 1800;
        this.onChange(k, t.to, t.from, "late frames kept coming, put back", { late: t.lateDuring });
        this.changes++;
        if (this.lateBackoff > 300) this._lateGiveUp(true);
        else this.lateRecent = Math.max(this.lateRecent, 4);
      } else {
        this.onChange(k, t.from, t.to, "kept", { late: t.lateDuring });
      }
    } else if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.08, k.gainMs[idx] * 0.15)) {
        k.level = t.from;
        k.apply(t.from);
        k.uselessFor = Math.min(7200, (k.uselessFor || 450) * 2);
        k.uselessUntil = this.frame + k.uselessFor;
        this.onChange(k, t.to, t.from, "saved nothing, put back", { gain });
        this.changes++;
      } else {
        k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + gain * 0.5 : gain;
        k.gainKnown[idx] = 1;
        this.onChange(k, t.from, t.to, "kept", { gain });
      }
    } else {
      const cost = Math.max(0.05, after - t.before);
      k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + cost * 0.5 : cost;
      k.gainKnown[idx] = 1;
      this.onChange(k, t.from, t.to, "kept", { cost });
    }
    this.trial = null;
    this.wait = 6;
  }
  // Nothing cured the late frames: stop trying for a while, longer each time, and (unless the page's own work is
  // what is slow) take them as coming from outside the game meanwhile.
  _lateGiveUp(outside) {
    this.lateHold = this.frame + this.lateBackoff;
    if (outside) this.outsideUntil = this.lateHold;
    this.lateBackoff = Math.min(7200, this.lateBackoff * 2);
    for (const k of this.knobs) k.uselessUntil = 0;
  }
  // ---------------------------------------------------------------- steering on finish time (no stopwatch)
  _updateTime(late) {
    if (late) this.lastTrouble = this.frame;
    if (this.trial) {
      this._trialTime(late);
      return;
    }
    if (this.wait > 0) {
      this.wait--;
      if (!late) return;
    }
    if (this.total.count < 12) return;
    const budget = Math.min(this.target - 2, Math.max(this.budget, this.plateau + 2)), limit = Math.min(this.target - 1, Math.max(this.limit, this.plateau + 4));
    const busy = this.total.quantile(0.9, 24), peak = this.total.max(6);
    if (late || peak > limit || busy > budget) {
      this._stepDown(late ? "late frame" : peak > limit ? "near the limit" : "over budget", busy);
      return;
    }
    if (this.frame - this.lastTrouble > 150 && this.total.count >= 90) {
      const p95 = this.total.quantile(0.95, 90), comfort = Math.max(this.comfort, this.plateau + 0.5);
      if (p95 >= comfort) return;
      let best = null, bestLoss = -1;
      for (const k of this.knobs) {
        if (k.level <= k.min || k.blockedUntil > this.frame) continue;
        if (p95 + k.gainMs[k.level - 1] * 1.25 > budget - 1) continue;
        if (k.loss[k.level - 1] > bestLoss) {
          best = k;
          bestLoss = k.loss[k.level - 1];
        }
      }
      if (best) this._begin(best, best.level - 1, 1, "spare time", p95);
      else this.wait = 30;
    }
  }
  _trialTime(late) {
    const t = this.trial, k = t.knob, age = this.frame - t.start;
    if (age <= SETTLE) return;
    const v = this.total.last();
    if (v > t.peak) t.peak = v;
    if (late) t.lateDuring++;
    const limit = Math.min(this.target - 1, Math.max(this.limit, this.plateau + 4));
    if (t.dir > 0 && (t.lateDuring > 0 || t.peak > limit)) {
      k.level = t.from;
      k.apply(t.from);
      k.blockedUntil = this.frame + k.backoff;
      k.backoff = Math.min(3600, k.backoff * 2);
      this.onChange(k, t.to, t.from, "step up did not fit", { peak: t.peak });
      this.trial = null;
      this.wait = SETTLE + 10;
      this.changes++;
      return;
    }
    if (age < SETTLE + MEASURE) return;
    const after = this.total.quantile(0.9, MEASURE), idx = Math.min(t.from, t.to);
    if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.5, k.gainMs[idx] * 0.2)) {
        k.level = t.from;
        k.apply(t.from);
        k.uselessUntil = this.frame + 600;
        this.kindBlocked[k.kind] = this.frame + 300;
        this.plateau = Math.max(this.plateau, Math.min(t.before, this.target - 5));
        this.onChange(k, t.to, t.from, "saved nothing, put back", { gain });
        this.changes++;
      } else {
        k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + gain * 0.5 : gain;
        k.gainKnown[idx] = 1;
        this.onChange(k, t.from, t.to, "kept", { gain });
      }
    } else {
      const cost = Math.max(0, after - t.before);
      k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + cost * 0.5 : Math.max(cost, 0.3);
      k.gainKnown[idx] = 1;
      this.onChange(k, t.from, t.to, "kept", { cost });
    }
    this.trial = null;
    this.wait = 6;
  }
  // ---------------------------------------------------------------- shared
  _pageBound() {
    const js = this.js.quantile(0.9, 24), total = this.total.quantile(0.9, 24);
    return js > this.jsLimit && js > total * 0.4;
  }
  // cause: 'gpu' (too much GPU work: never page knobs), 'page' (only page knobs), 'late' (late frames with room on
  // the GPU: GPU knobs, judged by the late frames), or none (the fallback decides from the page's share of the time).
  // Returns false when there was nothing left to try.
  _stepDown(why, before = this.work, cause = "") {
    const pageBound = cause ? cause === "page" : this._pageBound();
    let best = null;
    for (const k of this.knobs) {
      if (k.level >= k.levels - 1) continue;
      if (pageBound !== (k.kind === "page")) continue;
      if (this.kindBlocked[k.kind] > this.frame) continue;
      if (k.uselessUntil > this.frame) continue;
      if (!best || k.loss[k.level] < best.loss[best.level]) best = k;
    }
    if (!best) {
      this.kindBlocked.pixels = this.kindBlocked.work = this.kindBlocked.page = 0;
      this.wait = 240;
      this.lastReason = why + ", nothing left to give up";
      return false;
    }
    if (this.frame - best.lastUp < 900) best.backoff = Math.min(7200, best.backoff * 2);
    else best.backoff = Math.max(150, best.backoff / 2);
    best.blockedUntil = this.frame + best.backoff;
    this._begin(best, best.level + 1, -1, why + (!cause && pageBound ? " (page work is slow)" : ""), before, cause);
    return true;
  }
  _begin(knob, to, dir, why, before, mode = "") {
    const from = knob.level;
    knob.level = to;
    knob.apply(to);
    if (dir > 0) knob.lastUp = this.frame;
    this.trial = { knob, from, to, dir, before, start: this.frame, why, mode, lateDuring: 0, lateBefore: this.lateRecent, peak: 0 };
    this.changes++;
    this.onChange(knob, from, to, why, null);
  }
  describe() {
    return this.knobs.map((k) => `${k.name}=${k.level}`).join(" ");
  }
};

// src/world/region.js
var WORLD = 21504;
var STEP = 384;
var view = (x0, z0, n, cell) => ({ x0, z0, n, cell, size: n * cell });

// src/world/scatter.js
var CHUNK = 96;

// src/world/stream.js
var TILE_CELLS = 128;
var MARGIN = 64;
var CH = { ground: 1, layers: 4, soil: 4, paint: 4, ice: 1, bloom: 1, bloomKind: 1, tall: 1, damp: 1 };
var WorldStream = class {
  // meta: the place's (it must be a world); home: the window's corner as loaded (world m); spawn(): a new map worker
  constructor(meta, x0, z0, spawn, seed = 7) {
    this.meta = meta;
    this.seed = seed;
    this.id = meta.id;
    this.n = meta.n;
    this.cell = meta.size / meta.n;
    this.size = meta.size;
    this.x0 = x0;
    this.z0 = z0;
    this.tiles = /* @__PURE__ */ new Map();
    this.workers = [];
    const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency || 4;
    const nw = Math.max(1, Math.min(3, cores - 3));
    for (let i = 0; i < nw; i++) {
      const w = spawn();
      w.busy = null;
      w.onmessage = (e) => this._done(w, e.data);
      w.onerror = (e) => {
        const t = w.busy;
        w.busy = null;
        if (t) {
          t.state = "wait";
          t.fails = (t.fails || 0) + 1;
        }
        this.error = "tile builder failed: " + (e.message || "unknown");
      };
      this.workers.push(w);
    }
    this.counter = 0;
    this.built = 0;
    this.buildMs = 0;
    this.moves = 0;
    this.error = null;
    this.maxTiles = 72;
  }
  destroy() {
    for (const w of this.workers) w.terminate();
    this.workers = [];
    this.tiles.clear();
  }
  // ---- where the window should be
  // The window's corner, in steps, so that the player (in window metres) is within a step of its middle; kept within the world.
  wanted(px, pz) {
    const half = this.size / 2, maxC = WORLD - this.size;
    let x0 = this.x0, z0 = this.z0;
    if (px - half > STEP) x0 += STEP;
    else if (half - px > STEP) x0 -= STEP;
    if (pz - half > STEP) z0 += STEP;
    else if (half - pz > STEP) z0 -= STEP;
    x0 = Math.max(0, Math.min(maxC, x0));
    z0 = Math.max(0, Math.min(maxC, z0));
    return [x0, z0];
  }
  // ---- tiles
  _key(ti, tj) {
    return ti + "," + tj;
  }
  tile(ti, tj) {
    return this.tiles.get(this._key(ti, tj));
  }
  // Asks for the tiles of a square of the world (in tiles), with a priority (lower first).
  want(ti0, tj0, ti1, tj1, pri) {
    const nt = WORLD / STEP;
    for (let tj = Math.max(0, tj0); tj <= Math.min(nt - 1, tj1); tj++) for (let ti = Math.max(0, ti0); ti <= Math.min(nt - 1, ti1); ti++) {
      const k = this._key(ti, tj);
      let t = this.tiles.get(k);
      if (!t) {
        t = { ti, tj, state: "wait", data: null, used: 0, pri };
        this.tiles.set(k, t);
      }
      t.pri = Math.min(t.pri, pri);
      t.used = this.counter;
    }
  }
  // Each frame: asks for the ring of tiles round the window (the side the player is nearest first), hands work to
  // idle workers, and forgets tiles no longer wanted.
  update(px, pz) {
    this.counter++;
    const T = this.n / TILE_CELLS, wi = this.x0 / STEP, wj = this.z0 / STEP;
    for (const t of this.tiles.values()) t.pri = 1e9;
    const near = (ti, tj) => Math.hypot((ti + 0.5) * STEP - (this.x0 + px), (tj + 0.5) * STEP - (this.z0 + pz));
    this.want(wi - 1, wj - 1, wi + T, wj - 1, 0);
    this.want(wi - 1, wj + T, wi + T, wj + T, 0);
    this.want(wi - 1, wj, wi - 1, wj + T - 1, 0);
    this.want(wi + T, wj, wi + T, wj + T - 1, 0);
    for (const t of this.tiles.values()) if (t.pri === 0) t.pri = near(t.ti, t.tj);
    if (this.tiles.size > this.maxTiles) {
      const old = [...this.tiles.values()].filter((t) => t.state !== "build" && t.pri === 1e9).sort((a, b) => a.used - b.used);
      for (let i = 0; i < old.length && this.tiles.size > this.maxTiles; i++) this.tiles.delete(this._key(old[i].ti, old[i].tj));
    }
    this._dispatch();
  }
  _dispatch() {
    for (const w of this.workers) {
      if (w.busy) continue;
      let best = null;
      for (const t of this.tiles.values()) if (t.state === "wait" && t.pri < 1e9 && (t.fails || 0) < 3 && (!best || t.pri < best.pri)) best = t;
      if (!best) return;
      best.state = "build";
      w.busy = best;
      best.t0 = performance.now();
      w.postMessage({ id: this.id, seed: this.seed, view: view(best.ti * STEP, best.tj * STEP, TILE_CELLS, this.cell), margin: MARGIN, tag: this._key(best.ti, best.tj) });
    }
  }
  _done(w, d) {
    if (d.progress !== void 0) return;
    const t = w.busy;
    w.busy = null;
    if (!t) return;
    if (d.error) {
      t.state = "wait";
      t.fails = (t.fails || 0) + 1;
      this.error = d.error;
    } else {
      t.state = "ready";
      t.data = {};
      for (const k of Object.keys(CH)) if (d[k]) t.data[k] = d[k];
      t.data.sources = d.sources || [];
      t.data.plants = d.plants || null;
      this.built++;
      this.buildMs += performance.now() - t.t0;
      if (!this.tiles.has(this._key(t.ti, t.tj))) this.tiles.set(this._key(t.ti, t.tj), t);
    }
    this._dispatch();
  }
  // Whether the tiles a move of the window to (x0, z0) brings in are all ready.
  ready(x0, z0) {
    return this._incoming(x0, z0).every(([ti, tj]) => {
      const t = this.tile(ti, tj);
      return t && t.state === "ready";
    });
  }
  _incoming(x0, z0) {
    const T = this.n / TILE_CELLS, out = [];
    const ai = x0 / STEP, aj = z0 / STEP, bi = this.x0 / STEP, bj = this.z0 / STEP;
    for (let tj = aj; tj < aj + T; tj++) for (let ti = ai; ti < ai + T; ti++) if (ti < bi || ti >= bi + T || tj < bj || tj >= bj + T) out.push([ti, tj]);
    return out;
  }
  // How many tiles are still to come before a move to (x0, z0) can be made (for the player's sake: a flyer far
  // ahead of the builders is slowed).
  missing(x0, z0) {
    let m = 0;
    for (const [ti, tj] of this._incoming(x0, z0)) {
      const t = this.tile(ti, tj);
      if (!t || t.state !== "ready") m++;
    }
    return m;
  }
  // ---- the move itself
  // Moves the window to (x0, z0) (one step along one or both axes): moves the map's arrays along, fills what comes in
  // from the tiles, and returns the move in metres [dx, dz] (what everyone holding window coordinates must take off).
  move(map2, x0, z0) {
    const n = this.n, di = (x0 - this.x0) / this.cell, dj = (z0 - this.z0) / this.cell;
    const inc = this._incoming(x0, z0);
    for (const [k, ch] of Object.entries(CH)) {
      const a = map2[k];
      if (a) shiftArray(a, n, ch, di, dj);
    }
    shiftArray(map2.cover, n, 1, di, dj);
    for (const [ti, tj] of inc) {
      const t = this.tile(ti, tj), d = t.data;
      const ci = (ti * STEP - x0) / this.cell, cj = (tj * STEP - z0) / this.cell;
      for (const [k, ch] of Object.entries(CH)) {
        const a = map2[k], b = d[k];
        if (!a || !b) continue;
        for (let j = 0; j < TILE_CELLS; j++) a.set(b.subarray(j * TILE_CELLS * ch, (j + 1) * TILE_CELLS * ch), ((cj + j) * n + ci) * ch);
      }
      for (let j = 0; j < TILE_CELLS; j++) for (let i = 0; i < TILE_CELLS; i++) {
        const k = (cj + j) * n + ci + i;
        map2.cover[k] = map2.layers[k * 4] + map2.layers[k * 4 + 1] + (map2.ice ? map2.ice[k] : 0);
      }
    }
    const dx = x0 - this.x0, dz = z0 - this.z0;
    const pre = this.prepared && this.prepared.x0 === x0 && this.prepared.z0 === z0 && this.prepared.from === map2.plants ? this.prepared : this.prepare(map2, x0, z0);
    map2.sources = pre.sources;
    if (map2.plants) map2.plants = pre.plants;
    this.prepared = null;
    this.x0 = x0;
    this.z0 = z0;
    this.moves++;
    return [dx, dz];
  }
  // The springs and plants the window will hold after a move to (x0, z0): they never change, so this is worked out
  // as soon as the tiles are ready, ahead of the move (it is the slow part).
  prepare(map2, x0, z0) {
    const dx = x0 - this.x0, dz = z0 - this.z0, inc = this._incoming(x0, z0);
    const sources = [];
    for (const s of map2.sources) {
      const x = s.x - dx, z = s.z - dz;
      if (x >= 0 && z >= 0 && x < this.size && z < this.size) sources.push({ ...s, x, z });
    }
    for (const [ti, tj] of inc) for (const s of this.tile(ti, tj).data.sources) sources.push({ ...s, x: s.x + ti * STEP - x0, z: s.z + tj * STEP - z0 });
    const plants = map2.plants ? movePlants(map2.plants, dx, dz, this.size, inc.map(([ti, tj]) => ({ pl: this.tile(ti, tj).data.plants, ox: ti * STEP - x0, oz: tj * STEP - z0 }))) : null;
    return this.prepared = { x0, z0, from: map2.plants, sources, plants };
  }
};
function shiftArray(a, n, ch, di, dj) {
  if (dj > 0) a.copyWithin(0, dj * n * ch, n * n * ch);
  else if (dj < 0) a.copyWithin(-dj * n * ch, 0, (n + dj) * n * ch);
  if (di > 0) for (let j = 0; j < n; j++) a.copyWithin(j * n * ch, (j * n + di) * ch, (j + 1) * n * ch);
  else if (di < 0) for (let j = 0; j < n; j++) a.copyWithin((j * n - di) * ch, j * n * ch, ((j + 1) * n + di) * ch);
}
function movePlants(pl, dx, dz, size, extra) {
  const perRow = Math.ceil(size / CHUNK), nc = perRow * perRow;
  const names = pl.kinds.map((k) => k.name);
  for (const e of extra) if (e.pl) {
    for (const k of e.pl.kinds) if (!names.includes(k.name)) names.push(k.name);
  }
  const srcs = [{ p: pl, ox: -dx, oz: -dz }, ...extra.map((e) => ({ p: e.pl, ox: e.ox, oz: e.oz }))];
  let total = 0;
  for (const s of srcs) if (s.p) total += s.p.data.length / 4;
  const out = new Float32Array(total * 4), kinds = [];
  const count = new Int32Array(nc), at = new Int32Array(nc);
  let first = 0;
  for (const name of names) {
    count.fill(0);
    const runs = [];
    for (const s of srcs) {
      if (!s.p) continue;
      const kd = s.p.kinds.find((k) => k.name === name);
      if (kd) runs.push([s, kd.chunks]);
    }
    const each = (fn) => {
      for (const [s, ch] of runs) {
        const d = s.p.data, ox = s.ox, oz = s.oz;
        for (let c = 0; c < ch.length; c += 4) for (let q = ch[c], e = ch[c] + ch[c + 1]; q < e; q++) {
          const x = d[q * 4] + ox, z = d[q * 4 + 1] + oz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          fn((z / CHUNK | 0) * perRow + (x / CHUNK | 0), x, z, d[q * 4 + 2], d[q * 4 + 3]);
        }
      }
    };
    each((c) => count[c]++);
    const chunks = [];
    let p = first;
    for (let c = 0; c < nc; c++) {
      at[c] = p;
      if (count[c]) {
        chunks.push(p, count[c], (c % perRow + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
        p += count[c];
      }
    }
    each((c, x, z, sz, o) => {
      const q = at[c]++ * 4;
      out[q] = x;
      out[q + 1] = z;
      out[q + 2] = sz;
      out[q + 3] = o;
    });
    first = p;
    kinds.push({ name, chunks: new Float32Array(chunks) });
  }
  return { data: out.subarray(0, first * 4), kinds, chunk: CHUNK };
}
function packWorld(d) {
  const n = Math.round(Math.sqrt(d.ground.length)), out = new Uint32Array(n * n * 4), f = new Float32Array(out.buffer);
  const b = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let k = 0; k < n * n; k++) {
    const L2 = d.layers, S = d.soil, P = d.paint;
    f[k * 4] = d.ground[k] + L2[k * 4] + L2[k * 4 + 1] + (d.ice ? d.ice[k] : 0);
    f[k * 4 + 1] = L2[k * 4 + 3];
    out[k * 4 + 2] = b(Math.min(1, L2[k * 4])) | b(Math.min(1, L2[k * 4 + 1] + (d.ice ? d.ice[k] : 0))) << 8 | b(Math.min(1, S[k * 4])) << 16 | b(Math.min(1, S[k * 4 + 3])) << 24;
    out[k * 4 + 3] = (P ? P[k * 4] | P[k * 4 + 1] << 8 | P[k * 4 + 3] << 24 : 0) | (d.tall ? d.tall[k] : 0) << 16;
  }
  return { n, data: out };
}
function coarseHeight(cw, x, z) {
  const n = cw.n, c = WORLD / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer));
  let fx2 = x / c - 0.5, fz = z / c - 0.5;
  fx2 = fx2 < 0 ? 0 : fx2 > n - 1.001 ? n - 1.001 : fx2;
  fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
  const i = fx2 | 0, j = fz | 0, u = fx2 - i, v = fz - j, k = (j * n + i) * 4;
  const a = f[k], b2 = f[k + 4], c2 = f[k + n * 4], d2 = f[k + n * 4 + 4];
  return a + (b2 - a) * u + (c2 - a + (d2 - c2 - b2 + a) * u) * v;
}

// src/world/map.js
var GameMap = class {
  constructor(data) {
    this.meta = data.meta;
    this.n = data.meta.n;
    this.size = data.meta.size;
    this.cell = this.size / this.n;
    this.ground = data.ground;
    this.layers = data.layers;
    this.soil = data.soil;
    this.sources = data.sources || [];
    this.plants = data.plants || null;
    this.ice = data.ice || null;
    this.bloom = data.bloom || null;
    this.bloomKind = data.bloomKind || null;
    this.tall = data.tall || null;
    this.damp = data.damp || null;
    this.paint = data.paint || null;
    this.cover = new Float32Array(this.n * this.n);
    for (let k = 0; k < this.cover.length; k++) this.cover[k] = this.layers[k * 4] + this.layers[k * 4 + 1] + (this.ice ? this.ice[k] : 0);
    this.live = null;
    this.liveN = 0;
    this.world = null;
  }
  // Takes over the latest read-back of what lies on the ground (a coarse grid of sand + snow + ice depths).
  setLive(cover, n) {
    this.live = cover;
    this.liveN = n;
  }
  _coarse(a, n, x, z) {
    let fx2 = x / this.size * n - 0.5, fz = z / this.size * n - 0.5;
    fx2 = fx2 < 0 ? 0 : fx2 > n - 1.001 ? n - 1.001 : fx2;
    fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx2 | 0, j = fz | 0, u = fx2 - i, v = fz - j, k = j * n + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + n] - a[k] + (a[k + n + 1] - a[k + n] - a[k + 1] + a[k]) * u) * v;
  }
  _bilinear(a, x, z, stride = 1, off = 0) {
    const n = this.n;
    let fx2 = x / this.cell - 0.5, fz = z / this.cell - 0.5;
    fx2 = fx2 < 0 ? 0 : fx2 > n - 1.001 ? n - 1.001 : fx2;
    fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx2 | 0, j = fz | 0, u = fx2 - i, v = fz - j, k = j * n + i;
    const a00 = a[k * stride + off], a10 = a[(k + 1) * stride + off], a01 = a[(k + n) * stride + off], a11 = a[(k + n + 1) * stride + off];
    return a00 + (a10 - a00) * u + (a01 - a00 + (a11 - a01 - a10 + a00) * u) * v;
  }
  groundAt(x, z) {
    return this._bilinear(this.ground, x, z);
  }
  // Solid surface: ground plus sand and snow (as last read back from the GPU; as built until the first read-back).
  // Beyond the window of a world: the world's, coarsely.
  solidAt(x, z) {
    if (this.world && (x < 0 || z < 0 || x > this.size || z > this.size)) return coarseHeight(this.world.coarse, x + this.world.x0, z + this.world.z0);
    return this._bilinear(this.ground, x, z) + (this.live ? this._coarse(this.live, this.liveN, x, z) : this._bilinear(this.cover, x, z));
  }
  inside(x, z, margin = 0) {
    return x >= margin && z >= margin && x <= this.size - margin && z <= this.size - margin;
  }
};
function loadMap(id, onProgress) {
  const build = (msg, report) => new Promise((resolve, reject) => {
    const w = new Worker(new URL(define_WORKERS_default.mapgen, import.meta.url), { type: "module" });
    w.onmessage = (e) => {
      const d = e.data;
      if (d.error) {
        w.terminate();
        reject(new Error(d.error));
      } else if (d.progress !== void 0) report && report(d.progress);
      else if (d.done) {
        w.terminate();
        resolve(d);
      }
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error("map builder failed: " + (e.message || "unknown")));
    };
    w.postMessage(msg);
  });
  return Promise.all([build({ id }, onProgress), build({ id, coarse: true, view: { x0: 0, z0: 0, n: 1024, cell: WORLD / 1024 } })]).then(([d, c]) => {
    const map2 = new GameMap(d);
    if (!c.none) {
      const h = d.meta.home || [0, 0];
      map2.world = { size: d.meta.world, x0: h[0], z0: h[1], coarse: packWorld(c) };
    }
    return map2;
  });
}

// src/game/player.js
var WALK = 1.9;
var RUN = 4.8;
var SPRINT = 8;
var JUMP = 5.4;
var G = 9.81;
var FLY = {
  takeOff: 7.5,
  // the leap up into flight, m/s (it slows to a hover about four metres up)
  boost: 1.6,
  // the stick pushed to its rim (or sprint) flies this many times faster
  respond: 1.6,
  // how quickly the flight answers the stick (the speed wanted is reached in a second or two)
  accel: 28,
  // ... but never changing speed by more than this, m/s each second
  low: 0.6,
  // the feet skim no lower than this over the ground, m
  level: 0.05,
  // the camera this close to level (radians) flies level, so holding a height is easy
  top: 1400
  // no higher than this, m (the game sets it for each map)
};
function flySpeed(h) {
  h = Math.max(0, h);
  return h < 100 ? 10 + 0.15 * h : Math.min(60, 25 + (h - 100) * 35 / 300);
}
var Player = class {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.onGround = true;
    this.speed = 0;
    this.gait = 0;
    this.inWater = 0;
    this.swimming = false;
    this.airTime = 0;
    this.stride = 0;
    this.landed = 0;
    this.flying = false;
    this.flyBlend = 0;
    this.altitude = 0;
    this.airSpeed = 0;
  }
  place(x, y, z, yaw = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.yaw = yaw;
    this.onGround = true;
    this.flying = false;
    this.altitude = 0;
  }
  // Takes off: a leap up into flight (from the ground, from the water, or in mid-air).
  takeOff() {
    this.flying = true;
    this.onGround = false;
    this.swimming = false;
    this.airTime = 0;
    this.vy = Math.max(this.vy, FLY.takeOff);
  }
  // Stops flying: the player falls as from a jump, keeping the way they were going.
  stopFlying() {
    this.flying = false;
    this.airTime = 0;
  }
  // input: { moveX, moveY, sprint, jumpPressed, jumpHeld, flyPressed, descend }     camYaw: direction the camera looks
  // camPitch: how far it looks down (radians; below 0 looks up). Only flying uses it.
  // around: { solid, water, windX, windZ, gravity, pullX, pullY, pullZ, ... }
  //   solid   height of the solid surface under the player (ground + sand + snow)
  //   water   depth of water there
  //   wind    m/s            gravity  multiple of normal gravity (1 normal, 0 weightless, negative lifts)
  //   pull    extra acceleration toward a gravity point, m/s2
  //   slopeX, slopeZ   how the ground rises toward +x and +z (rise over run)
  //   ice     thickness of ice underfoot, m
  //   flowX, flowZ     the water's current there, m/s (0 if not known)
  //   shockX, shockZ   the push of a ring of force running past: which way, by how hard (about 0..1; 0 if none)
  //   heightAt(x, z)   the solid surface anywhere (for flying: the ground under where the flight has just taken them)
  //   top     the highest a flyer may go, m
  update(dt, input, camYaw, around2, camPitch = 0) {
    if (input.flyPressed) {
      if (this.flying) this.stopFlying();
      else this.takeOff();
    }
    this.flyBlend = clamp(this.flyBlend + (this.flying ? dt : -dt) * 2, 0, 1);
    if (this.flying) {
      this._fly(dt, input, camYaw, camPitch, around2);
      return;
    }
    const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let wx = input.moveX * cos + input.moveY * sin, wz = input.moveX * sin - input.moveY * cos;
    const wl = Math.hypot(wx, wz) || 1;
    wx /= wl;
    wz /= wl;
    this.inWater = Math.max(0, around2.solid + around2.water - this.y);
    this.swimming = around2.water > 1.25 && this.y < around2.solid + around2.water - 1;
    let top = mag < 0.02 ? 0 : input.sprint ? SPRINT : mag < 0.55 ? WALK * (mag / 0.55) : WALK + (RUN - WALK) * ((mag - 0.55) / 0.38);
    top = Math.min(top, input.sprint ? SPRINT : RUN);
    if (around2.water > 0.25) top *= clamp(1.05 - around2.water * 0.55, 0.3, 1);
    if (this.swimming) top = Math.min(top, 1.7);
    if (this.onGround && !this.swimming) {
      const snow = around2.snow || 0, sand = around2.sand || 0;
      if (snow > 0.05) top /= 1 + 1.4 * Math.min(snow, 0.8);
      if (sand > 0.2) {
        const uphill = Math.max(0, wx * (around2.slopeX || 0) + wz * (around2.slopeZ || 0));
        top *= 1 - Math.min(0.45, uphill * 1.2);
      }
    }
    this.gait = top < 0.1 ? 0 : top <= WALK + 0.01 ? 1 : top <= RUN + 0.01 ? 2 : 3;
    const grip = (this.onGround ? around2.ice > 0.04 ? 1.4 : 11 : this.swimming ? 3 : 1.6) / (1 + Math.hypot(around2.pullX, around2.pullZ) * 0.2);
    const carry = this.inWater > 0.1 ? this.swimming ? 1 : 0.7 * clamp((this.inWater - 0.1) / 1.1, 0, 1) : 0;
    const fx2 = carry * (around2.flowX || 0), fz = carry * (around2.flowZ || 0);
    this.vx = damp(this.vx, wx * top + fx2, grip, dt);
    this.vz = damp(this.vz, wz * top + fz, grip, dt);
    const gx = around2.slopeX || 0, gz = around2.slopeZ || 0, steep = Math.hypot(gx, gz);
    if (this.onGround && steep > 1.05 && !this.swimming) {
      const ux = gx / steep, uz = gz / steep, up = this.vx * ux + this.vz * uz;
      if (up > 0) {
        this.vx -= ux * up;
        this.vz -= uz * up;
      }
      const slide = Math.min(1, (steep - 1.05) * 2) * 30 * dt;
      this.vx -= ux * slide;
      this.vz -= uz * slide;
    }
    const rx = around2.windX - this.vx, rz = around2.windZ - this.vz, rs = Math.hypot(rx, rz);
    const drag = (this.onGround ? 0.012 + 0.03 * clamp((rs - 18) / 22, 0, 1) : 0.06) * rs;
    this.vx += rx * drag * dt;
    this.vz += rz * drag * dt;
    const shx = around2.shockX || 0, shz = around2.shockZ || 0, sh = Math.hypot(shx, shz);
    if (sh > 0) {
      this.vx += shx * 20 * dt;
      this.vz += shz * 20 * dt;
      if (this.onGround && sh > 0.25 && !this.swimming) {
        this.vy = Math.max(this.vy, 3 * Math.min(sh, 1));
        this.onGround = false;
      }
    }
    this.vx += around2.pullX * dt;
    this.vz += around2.pullZ * dt;
    const g = G * around2.gravity;
    if (input.jumpPressed && (this.onGround || this.swimming)) {
      this.vy = JUMP;
      this.onGround = false;
    }
    this.vy += (-g + around2.pullY) * dt;
    if (this.swimming) {
      const surface = around2.solid + around2.water - 1.15;
      this.vy = damp(this.vy, (surface - this.y) * 4, 6, dt);
    }
    this.vy = clamp(this.vy, -55, 40);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.landed = 0;
    const floor = around2.solid;
    if (this.y <= floor) {
      if (!this.onGround && this.vy < -2) this.landed = -this.vy;
      this.y = floor;
      if (this.vy < 0) this.vy = 0;
      this.onGround = true;
      this.airTime = 0;
    } else if (this.y > floor + 0.08 || this.vy > 0.5) {
      if (this.onGround && this.vy <= 0 && this.y - floor < 0.45 && g > 2) {
        this.y = floor;
        this.vy = 0;
      } else {
        this.onGround = false;
        this.airTime += dt;
      }
    }
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed > 0.3) {
      const want = Math.atan2(this.vx, -this.vz);
      this.yaw += wrapAngle(want - this.yaw) * Math.min(1, dt * 10);
    }
    if (this.onGround) this.stride += this.speed * dt;
    this.altitude = Math.max(0, this.y - floor - Math.max(0, around2.water));
    this.airSpeed = Math.hypot(this.vx, this.vy, this.vz);
  }
  // Flying: no gravity. Forward on the stick flies the way the camera looks, up or down with it (look down and push
  // to dive, look up to climb); sideways goes sideways, level. The jump button held rises straight up (on a keyboard
  // Space rises, Shift or C sinks). Let go of everything and the flight slows to a hover. The ground cannot be flown
  // into (the flight slides along it), nor the sky above `top`. Water flown into ends the flight in a swim.
  // What pushes a walker pushes a flyer more: a strong wind carries them off, the powers' gravity lifts, crushes and
  // draws them in (near the ground: high above it the powers' gravity does not reach).
  _fly(dt, input, camYaw, camPitch, around2) {
    const solidHere = around2.heightAt ? around2.heightAt(this.x, this.z) : around2.solid;
    const water = Math.max(0, around2.water || 0);
    const h = this.y - solidHere - water, cruise = flySpeed(h);
    const top = around2.top === void 0 ? FLY.top : around2.top;
    const p = Math.sign(camPitch) * Math.max(0, Math.abs(camPitch) - FLY.level);
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw), sp = Math.sin(p), cp = Math.cos(p);
    const fx2 = sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = sy;
    const mx = clamp(input.moveX || 0, -1, 1), my = clamp(input.moveY || 0, -1, 1), mag = Math.hypot(mx, my), k = mag > 1 ? 1 / mag : 1;
    const go = cruise * (input.sprint ? FLY.boost : 1) * k;
    let wx = (my * fx2 + mx * rx) * go, wy = my * fy * go, wz = (my * fz + mx * rz) * go;
    const climb = Math.max(5, 0.6 * cruise);
    if (input.jumpHeld) wy += climb;
    if (input.descend) wy -= climb;
    wy = Math.min(wy, (top - this.y) * 1.5);
    const wind = Math.hypot(around2.windX, around2.windZ), carried = Math.min(0.6, wind * 0.015);
    wx += around2.windX * carried;
    wz += around2.windZ * carried;
    const a = 1 - Math.exp(-FLY.respond * dt);
    let ax = (wx - this.vx) * a, ay = (wy - this.vy) * a, az = (wz - this.vz) * a;
    const al = Math.hypot(ax, ay, az), lim = FLY.accel * dt;
    if (al > lim) {
      ax *= lim / al;
      ay *= lim / al;
      az *= lim / al;
    }
    this.vx += ax;
    this.vy += ay;
    this.vz += az;
    const near = 1 - smoothstep(30, 60, h);
    this.vx += (around2.pullX + 20 * (around2.shockX || 0)) * near * dt;
    this.vz += (around2.pullZ + 20 * (around2.shockZ || 0)) * near * dt;
    this.vy += (-G * (around2.gravity - 1) + around2.pullY) * near * dt;
    this.vx = clamp(this.vx, -150, 150);
    this.vy = clamp(this.vy, -120, 120);
    this.vz = clamp(this.vz, -150, 150);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    const solid = around2.heightAt ? around2.heightAt(this.x, this.z) : around2.solid, floor = solid + FLY.low;
    if (this.y < floor) {
      this.y = floor;
      let gx = around2.slopeX || 0, gz = around2.slopeZ || 0;
      if (around2.heightAt) {
        gx = (around2.heightAt(this.x + 0.7, this.z) - around2.heightAt(this.x - 0.7, this.z)) / 1.4;
        gz = (around2.heightAt(this.x, this.z + 0.7) - around2.heightAt(this.x, this.z - 0.7)) / 1.4;
      }
      const nl = Math.hypot(gx, 1, gz), nx = -gx / nl, ny = 1 / nl, nz = -gz / nl;
      const into = this.vx * nx + this.vy * ny + this.vz * nz;
      if (into < 0) {
        this.vx -= into * nx;
        this.vy -= into * ny;
        this.vz -= into * nz;
      }
    }
    if (this.y > top) {
      this.y = top;
      if (this.vy > 0) this.vy = 0;
    }
    this.onGround = false;
    this.landed = 0;
    this.airTime = 0;
    this.gait = 0;
    this.inWater = 0;
    this.swimming = false;
    this.speed = Math.hypot(this.vx, this.vz);
    this.airSpeed = Math.hypot(this.vx, this.vy, this.vz);
    this.altitude = Math.max(0, this.y - solid - water);
    const want = this.speed > 2 ? Math.atan2(this.vx, -this.vz) : camYaw;
    this.yaw += wrapAngle(want - this.yaw) * Math.min(1, dt * (this.speed > 2 ? 6 : 2));
    if (water > 0.3 && this.y < around2.solid + water - 0.25 && this.vy < 0.5) this.stopFlying();
  }
  // The rim of the map is a wall of storm: within `zone` metres of the edge the air closes in and the wind there pushes
  // back toward the middle, harder the further out. A flyer meets it head on: the air thickens against flying
  // outward, so even at full speed they are stopped short of the edge. Returns how far into the storm the player
  // is, 0..1.
  // (lo, hi: the square the player is kept in, [x0, z0] to [x1, z1]; a plain number: 0 to it each way)
  stormWall(dt, size, zone = 150, lo = null) {
    const x0 = lo ? lo[0] : 0, z0 = lo ? lo[1] : 0, x1 = lo ? lo[2] : size, z1 = lo ? lo[3] : size;
    const rim = Math.min(this.x - x0, this.z - z0, x1 - this.x, z1 - this.z), edge = Math.max(0, Math.min(1, 1 - rim / zone));
    if (edge > 0) {
      const cx = (x0 + x1) / 2 - this.x, cz = (z0 + z1) / 2 - this.z, cl = Math.hypot(cx, cz) || 1, push = edge * edge * 150 * dt;
      this.vx += cx / cl * push;
      this.vz += cz / cl * push;
      if (this.flying) {
        const out = -(this.vx * cx + this.vz * cz) / cl;
        if (out > 0) {
          const cut = out * (1 - Math.exp(-4 * edge * dt));
          this.vx += cx / cl * cut;
          this.vz += cz / cl * cut;
        }
      }
      this.x = Math.max(x0 + 6, Math.min(x1 - 6, this.x));
      this.z = Math.max(z0 + 6, Math.min(z1 - 6, this.z));
      if (this.flying) {
        if (this.x <= x0 + 6 && this.vx < 0 || this.x >= x1 - 6 && this.vx > 0) this.vx = 0;
        if (this.z <= z0 + 6 && this.vz < 0 || this.z >= z1 - 6 && this.vz > 0) this.vz = 0;
      }
    }
    return edge;
  }
};

// src/game/camera.js
var PITCH_DOWN = 1.25;
var PITCH_DOWN_FLYING = 1.55;
var PITCH_UP = -1.05;
var FollowCamera = class {
  constructor() {
    this.yaw = 0;
    this.pitch = 0.22;
    this.dist = 6.2;
    this.fov = 62 * Math.PI / 180;
    this.near = 0.25;
    this.far = 9e3;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.tx = 0;
    this.ty = 0;
    this.tz = 0;
    this.dx = 0;
    this.dy = 0;
    this.dz = -1;
    this.view = mat4();
    this.proj = mat4();
    this.viewProj = mat4();
    this.invViewProj = mat4();
    this.sens = 52e-4;
    this.aim = { x: 0, y: 0, z: 0, hit: false, dist: 0 };
    this._d = this.dist;
    this.zeroToOne = true;
    this.fly = 0;
    this.flyDist = 8;
    this.altitude = 0;
    this._flying = false;
    this._level = 0;
  }
  // The window moved through the world: the eye and what it looks at move with everything else.
  shift(dx, dz) {
    this.x -= dx;
    this.z -= dz;
    this.tx -= dx;
    this.tz -= dz;
    this.aim.x -= dx;
    this.aim.z -= dz;
    if (this._fx !== void 0) {
      this._fx -= dx;
      this._fz -= dz;
    }
  }
  snap(player2) {
    this.yaw = player2.yaw;
    this._fx = player2.x;
    this._fy = player2.y;
    this._fz = player2.z;
  }
  // heightAt(x, z): solid surface height, used to keep the eye out of the ground and to find the aim point.
  update(dt, lookDX, lookDY, player2, aspect, heightAt2) {
    const flying = !!player2.flying;
    if (flying && !this._flying && !(player2.flyBlend >= 1)) this._level = 1;
    this._flying = flying;
    if (this._level > 0) {
      this._level = flying ? this._level - dt : 0;
      if (lookDX === 0 && lookDY === 0 && this.pitch > 0) this.pitch = damp(this.pitch, 0, 3, dt);
      else this._level = 0;
    }
    this.fly = clamp(this.fly + (flying ? dt : -dt) * 1.5, 0, 1);
    this.yaw += lookDX * this.sens;
    const was = this.pitch;
    this.pitch = Math.max(PITCH_UP, this.pitch + lookDY * this.sens);
    if (flying) this.pitch = Math.min(this.pitch, PITCH_DOWN_FLYING);
    else if (this.pitch > PITCH_DOWN) this.pitch = was > PITCH_DOWN ? Math.max(PITCH_DOWN, Math.min(this.pitch, damp(was, PITCH_DOWN - 0.02, 3, dt))) : PITCH_DOWN;
    if (this._fx === void 0) {
      this._fx = player2.x;
      this._fy = player2.y;
      this._fz = player2.z;
    }
    const follow = 18 + 22 * this.fly;
    this._fx = damp(this._fx, player2.x, follow, dt);
    this._fz = damp(this._fz, player2.z, follow, dt);
    this._fy = damp(this._fy, player2.y, 9 + 31 * this.fly, dt);
    const k = (this.shake || 0) * 0.014, jy = (Math.random() - 0.5) * k, jp = (Math.random() - 0.5) * k;
    const sy = Math.sin(this.yaw + jy), cy = Math.cos(this.yaw + jy), sp = Math.sin(this.pitch + jp), cp = Math.cos(this.pitch + jp);
    const fx2 = sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = sy;
    this.dx = fx2;
    this.dy = fy;
    this.dz = fz;
    const speed = player2.airSpeed === void 0 ? player2.speed : player2.airSpeed;
    const far = clamp(0.55 * smoothstep(0, 300, player2.altitude || 0) + 0.45 * clamp(speed / 60, 0, 1), 0, 1);
    this.flyDist = damp(this.flyDist, 8 + 22 * far, 1.5, dt);
    const back = this.dist + (this.flyDist - this.dist) * this.fly;
    const shoulder = 0.55, lift = 0.12 * back * this.fly;
    this.tx = this._fx + rx * shoulder;
    this.ty = this._fy + 1.72 + lift;
    this.tz = this._fz + rz * shoulder;
    let want = back * (1 + Math.min(0.5, player2.speed * 0.02) * (1 - this.fly));
    let free = want;
    const steps = this.fly > 0 ? 16 : 8;
    for (let i = 1; i <= steps; i++) {
      const d = want * i / steps, ex = this.tx - fx2 * d, ey = this.ty - fy * d, ez = this.tz - fz * d;
      if (ey < heightAt2(ex, ez) + 0.35 + 0.4 * this.fly) {
        free = Math.max(0.8, want * (i - 1) / steps);
        break;
      }
    }
    this._d = free < this._d ? free : damp(this._d, free, 4, dt);
    this.x = this.tx - fx2 * this._d;
    this.y = this.ty - fy * this._d;
    this.z = this.tz - fz * this._d;
    const ground = heightAt2(this.x, this.z), floor = ground + 0.3 + 0.4 * this.fly;
    if (this.y < floor) this.y = floor;
    this.altitude = this.y - ground;
    lookAt(this.view, this.x, this.y, this.z, this.x + fx2, this.y + fy, this.z + fz, sy * sp, cp, -cy * sp);
    if (this.zeroToOne) perspectiveZO(this.proj, this.fov, aspect, this.near, this.far, true);
    else perspectiveNO(this.proj, this.fov, aspect, this.near, this.far);
    mul(this.viewProj, this.proj, this.view);
    invert(this.invViewProj, this.viewProj);
    this._findAim(heightAt2, flying ? this.altitude : 0);
  }
  // Where the middle of the picture meets the ground (or a point in the air if it meets none). Flying high, it looks
  // further (high: the eye's height over the ground): from a few hundred metres up the ground below is still found.
  _findAim(heightAt2, high = 0) {
    const a = this.aim, ox = this.x, oy = this.y, oz = this.z, dx = this.dx, dy = this.dy, dz = this.dz;
    const reach = high > 0 ? Math.min(4e3, high * 3 + 420) : 420, tries = high > 0 ? 110 : 72, halve = high > 0 ? 9 : 6;
    let t = this._d + 0.5, prev = t, step = 0.75;
    a.hit = false;
    for (let i = 0; i < tries && t < reach; i++) {
      const h = heightAt2(ox + dx * t, oz + dz * t);
      if (oy + dy * t < h) {
        let lo = prev, hi = t;
        for (let k = 0; k < halve; k++) {
          const m = (lo + hi) * 0.5;
          if (oy + dy * m < heightAt2(ox + dx * m, oz + dz * m)) hi = m;
          else lo = m;
        }
        t = hi;
        a.hit = true;
        break;
      }
      prev = t;
      t += step;
      step *= 1.07;
    }
    if (!a.hit) t = Math.min(t, 160);
    a.dist = t;
    a.x = ox + dx * t;
    a.y = oy + dy * t;
    a.z = oz + dz * t;
  }
};

// src/gpu/device.js
var Problem = class extends Error {
  constructor(title, text, detail) {
    super(text);
    this.title = title;
    this.detail = detail || "";
  }
};
var WANTED = ["float32-filterable", "timestamp-query", "rg11b10ufloat-renderable", "float32-blendable"];
async function initGPU(canvas2, opt = {}) {
  if (!navigator.gpu) {
    throw new Problem("This browser has no WebGPU", "The game needs WebGPU, which this browser does not offer. On the phone, use an up-to-date Chrome.");
  }
  let adapter = null;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  } catch (e) {
  }
  if (!adapter) throw new Problem("The graphics chip was not offered", "The browser has WebGPU but did not hand over the graphics chip. Closing other tabs and reloading sometimes helps.");
  const info = adapter.info || {};
  const features = WANTED.filter((f) => adapter.features.has(f));
  const lim = adapter.limits;
  const requiredLimits = {
    maxStorageTexturesPerShaderStage: Math.min(8, lim.maxStorageTexturesPerShaderStage),
    maxStorageBuffersPerShaderStage: Math.min(10, lim.maxStorageBuffersPerShaderStage),
    maxColorAttachmentBytesPerSample: Math.min(64, lim.maxColorAttachmentBytesPerSample),
    maxTextureDimension2D: Math.min(8192, lim.maxTextureDimension2D),
    maxBufferSize: Math.min(1 << 29, lim.maxBufferSize),
    maxStorageBufferBindingSize: Math.min(1 << 29, lim.maxStorageBufferBindingSize)
  };
  for (const k of Object.keys(requiredLimits)) if (!Number.isFinite(requiredLimits[k])) delete requiredLimits[k];
  let device;
  try {
    device = await adapter.requestDevice({ requiredFeatures: features, requiredLimits });
  } catch (e) {
    throw new Problem("The graphics chip refused to start", "WebGPU would not start on this device.", String(e && e.message || e));
  }
  const gpu2 = {
    adapter,
    device,
    info,
    features: new Set(features),
    limits: device.limits,
    software: info.architecture === "swiftshader" || !!adapter.isFallbackAdapter || !!info.isFallbackAdapter,
    canvas: canvas2,
    format: navigator.gpu.getPreferredCanvasFormat(),
    context: null,
    readback: null,
    lost: false,
    errors: 0,
    onError: opt.onError || (() => {
    }),
    describe() {
      return `${info.vendor || "?"} ${info.architecture || ""} ${info.device || ""} ${info.description || ""}`.replace(/\s+/g, " ").trim();
    }
  };
  device.lost.then((i) => {
    gpu2.lost = true;
    if (i.reason !== "destroyed" || !gpu2.closing) gpu2.onError("lost", "The graphics chip stopped answering (" + (i.reason || "unknown") + "). " + (i.message || ""));
  });
  device.addEventListener("uncapturederror", (e) => {
    gpu2.errors++;
    if (gpu2.errors <= 3) gpu2.onError("error", String(e.error && e.error.message || e.error));
  });
  const useReadback = opt.present === "readback" || opt.present !== "canvas" && gpu2.software;
  if (useReadback) {
    gpu2.readback = { ctx2d: canvas2.getContext("2d"), busy: false, buffer: null, image: null, w: 0, h: 0 };
    gpu2.format = "rgba8unorm";
  } else {
    gpu2.context = canvas2.getContext("webgpu");
    if (!gpu2.context) throw new Problem("The picture could not be set up", "The browser would not give the page a WebGPU picture.");
    gpu2.context.configure({ device, format: gpu2.format, alphaMode: "opaque" });
  }
  return gpu2;
}
function readbackPresent(gpu2, encoder, texture, w, h) {
  const rb = gpu2.readback;
  if (!rb || rb.busy) return null;
  const bpr = Math.ceil(w * 4 / 256) * 256;
  if (!rb.buffer || rb.w !== w || rb.h !== h) {
    rb.buffer?.destroy();
    rb.buffer = gpu2.device.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    rb.image = new ImageData(w, h);
    rb.w = w;
    rb.h = h;
  }
  encoder.copyTextureToBuffer({ texture }, { buffer: rb.buffer, bytesPerRow: bpr }, [w, h, 1]);
  rb.busy = true;
  return async () => {
    try {
      await rb.buffer.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(rb.buffer.getMappedRange()), dst = rb.image.data;
      for (let y = 0; y < h; y++) dst.set(src.subarray(y * bpr, y * bpr + w * 4), y * w * 4);
      rb.buffer.unmap();
      if (gpu2.canvas.width !== w || gpu2.canvas.height !== h) {
        gpu2.canvas.width = w;
        gpu2.canvas.height = h;
      }
      rb.ctx2d.putImageData(rb.image, 0, 0);
      gpu2.framesShown = (gpu2.framesShown || 0) + 1;
    } finally {
      rb.busy = false;
    }
  };
}

// src/gpu/util.js
var TU = () => GPUTextureUsage;
var BU = () => GPUBufferUsage;
function texture2D(device, label, w, h, format, usage) {
  const t = device.createTexture({ label, size: [w, h], format, usage });
  t.view = t.createView();
  return t;
}
var USE = {
  get sim() {
    return TU().STORAGE_BINDING | TU().TEXTURE_BINDING | TU().COPY_DST | TU().COPY_SRC;
  },
  get sampled() {
    return TU().TEXTURE_BINDING | TU().COPY_DST;
  },
  get still() {
    return TU().TEXTURE_BINDING | TU().COPY_DST | TU().COPY_SRC;
  },
  // a picture that is only moved along with the window
  get target() {
    return TU().RENDER_ATTACHMENT | TU().TEXTURE_BINDING;
  },
  get targetRead() {
    return TU().RENDER_ATTACHMENT | TU().TEXTURE_BINDING | TU().COPY_SRC;
  }
};
function uniformBuffer(device, label, floats) {
  const b = device.createBuffer({ label, size: Math.ceil(floats * 4 / 16) * 16, usage: BU().UNIFORM | BU().COPY_DST });
  b.data = new Float32Array(Math.ceil(floats / 4) * 4);
  b.u32 = new Uint32Array(b.data.buffer);
  return b;
}
var VIS = { v: 1, f: 2, c: 4, vf: 3 };
var L = {
  ubo: (binding, vis) => ({ binding, visibility: VIS[vis], buffer: { type: "uniform" } }),
  tex: (binding, vis, sampleType = "float", dim = "2d") => ({ binding, visibility: VIS[vis], texture: { sampleType, viewDimension: dim } }),
  samp: (binding, vis, type = "filtering") => ({ binding, visibility: VIS[vis], sampler: { type } }),
  store: (binding, format, dim = "2d", access = "write-only") => ({ binding, visibility: 4, storageTexture: { access, format, viewDimension: dim } }),
  buf: (binding, vis, readOnly = false) => ({ binding, visibility: VIS[vis], buffer: { type: readOnly ? "read-only-storage" : "storage" } })
};
var PHONE_LIMITS = { sampledTextures: 16, samplers: 16, storageTextures: 4, storageBuffers: 8, uniformBuffers: 12 };
function checkLayout(label, entries, limits = PHONE_LIMITS) {
  const stages = { 1: "vertex", 2: "fragment", 4: "compute" };
  for (const bit of [1, 2, 4]) {
    const c = { sampledTextures: 0, samplers: 0, storageTextures: 0, storageBuffers: 0, uniformBuffers: 0 };
    for (const e of entries) {
      if (!(e.visibility & bit)) continue;
      if (e.texture) c.sampledTextures++;
      else if (e.sampler) c.samplers++;
      else if (e.storageTexture) c.storageTextures++;
      else if (e.buffer) {
        if (e.buffer.type === "uniform") c.uniformBuffers++;
        else c.storageBuffers++;
      }
    }
    for (const k in c) if (c[k] > limits[k]) throw new Error(`"${label}" uses ${c[k]} ${k} in its ${stages[bit]} shader; the phone allows ${limits[k]}`);
  }
}
function layout(device, label, entries) {
  checkLayout(label, entries);
  const l = device.createBindGroupLayout({ label, entries });
  l.entries = entries;
  return l;
}
function bindGroup(device, label, layout2, resources) {
  return device.createBindGroup({ label, layout: layout2, entries: resources.map((r, i) => ({
    binding: layout2.entries[i].binding,
    resource: r instanceof GPUBuffer ? { buffer: r } : r
  })) });
}
async function shader(device, label, code) {
  const m = device.createShaderModule({ label, code });
  const info = await m.getCompilationInfo();
  const errs = info.messages.filter((x) => x.type === "error");
  if (errs.length) {
    const lines = code.split("\n");
    throw new Error(`shader "${label}": ` + errs.slice(0, 3).map((e) => `line ${e.lineNum}: ${e.message}
    ${(lines[e.lineNum - 1] || "").trim()}`).join("\n"));
  }
  return m;
}
async function computePipeline(device, label, layouts, code, entryPoint = "main") {
  const module = await shader(device, label, code);
  return device.createComputePipelineAsync({ label, layout: device.createPipelineLayout({ bindGroupLayouts: layouts }), compute: { module, entryPoint } });
}
async function renderPipeline(device, label, layouts, code, desc) {
  const module = await shader(device, label, code);
  return device.createRenderPipelineAsync({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module, entryPoint: "vs", buffers: desc.buffers || [] },
    fragment: desc.targets ? { module, entryPoint: "fs", targets: desc.targets } : void 0,
    primitive: { topology: desc.topology || "triangle-list", cullMode: desc.cullMode || "none", frontFace: "ccw" },
    depthStencil: desc.depth,
    multisample: desc.multisample
  });
}
var _f = new Float32Array(1);
var _u = new Uint32Array(_f.buffer);
function toHalf(v) {
  _f[0] = v;
  const x = _u[0];
  const sign = x >>> 16 & 32768;
  let exp = (x >>> 23 & 255) - 112;
  let man = x & 8388607;
  if (exp <= 0) {
    if (exp < -10) return sign;
    man = (man | 8388608) >> 1 - exp;
    return sign | man + 4096 >> 13;
  }
  if (exp >= 31) return sign | 31744;
  const h = sign | exp << 10 | man + 4096 >> 13;
  return h;
}

// src/gpu/terrainlod.js
var GRID = 16;
var LEAF = 16;
var LEVELS = 11;
var MAX_INST = 3072;
var TerrainLOD = class {
  // world: for a place that is a world, { size (m), x0, z0: the window's corner in it }; the land is then drawn over
  // the whole world (in window coordinates, which move with the window)
  constructor(map2, world2 = null) {
    this.levels = world2 ? LEVELS + 1 : LEVELS;
    const root = LEAF * (1 << this.levels - 1);
    this.rootX = map2.size / 2 - root / 2;
    this.rootZ = map2.size / 2 - root / 2;
    this.rootSize = root;
    if (world2) this.setWindow(world2.size, world2.x0, world2.z0);
    this.range0 = 44;
    this.inst = new Float32Array(MAX_INST * 4);
    this._tmp = new Float32Array(MAX_INST * 4);
    this._perLevel = new Int32Array(this.levels + 1);
    this.count = 0;
    this.yMin = -60;
    this.yMax = 520;
    this._stack = new Int32Array(64 * 4);
    this._planes = new Float32Array(16);
    this.tris = 0;
  }
  setDetail(range0) {
    this.range0 = range0;
  }
  // The root square centred on the world, in the coordinates of the window whose corner is at (x0, z0) in it.
  // (Every corner is a whole number of leaves: the window moves in steps of 384 m.)
  setWindow(worldSize, x0, z0) {
    const pad = (this.rootSize - worldSize) / 2;
    this.rootX = -x0 - pad;
    this.rootZ = -z0 - pad;
  }
  rangeOf(level) {
    return this.range0 * (1 << level);
  }
  _setPlanes(m) {
    const p = this._planes;
    const row = (i, s, o) => {
      p[o] = m[3] + s * m[i];
      p[o + 1] = m[7] + s * m[4 + i];
      p[o + 2] = m[11] + s * m[8 + i];
      p[o + 3] = m[15] + s * m[12 + i];
    };
    row(0, 1, 0);
    row(0, -1, 4);
    row(1, 1, 8);
    row(1, -1, 12);
  }
  _visible(x0, z0, s) {
    const p = this._planes, y0 = this.yMin, y1 = this.yMax, x1 = x0 + s, z1 = z0 + s;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }
  // Squared distance in the ground plane from the camera to a square.
  _dist2(x0, z0, s, cx, cz) {
    const dx = cx < x0 ? x0 - cx : cx > x0 + s ? cx - x0 - s : 0, dz = cz < z0 ? z0 - cz : cz > z0 + s ? cz - z0 - s : 0;
    return dx * dx + dz * dz;
  }
  _emit(x0, z0, s, level) {
    if (this.count >= MAX_INST) return;
    if (!this._visible(x0, z0, s)) return;
    const o = this.count++ * 4, inst = this._tmp;
    inst[o] = x0;
    inst[o + 1] = z0;
    inst[o + 2] = s / GRID;
    inst[o + 3] = level;
    this._perLevel[level + 1]++;
  }
  select(viewProj, cx, cz) {
    this._setPlanes(viewProj);
    this.count = 0;
    this._perLevel.fill(0);
    this._node(this.levels - 1, this.rootX, this.rootZ, cx, cz);
    const start = this._perLevel, tmp = this._tmp, inst = this.inst;
    for (let l = 1; l <= this.levels; l++) start[l] += start[l - 1];
    for (let i = 0; i < this.count; i++) {
      const o = i * 4, d = start[tmp[o + 3]]++ * 4;
      inst[d] = tmp[o];
      inst[d + 1] = tmp[o + 1];
      inst[d + 2] = tmp[o + 2];
      inst[d + 3] = tmp[o + 3];
    }
    this.tris = this.count * GRID * GRID * 2;
    return this.count;
  }
  // Returns false when the node lies wholly beyond this level's range (its parent must draw that area).
  _node(level, x0, z0, cx, cz) {
    const s = LEAF * (1 << level);
    const d2 = this._dist2(x0, z0, s, cx, cz);
    const r = this.rangeOf(level);
    if (d2 > r * r) return false;
    if (!this._visible(x0, z0, s)) return true;
    const h = s / 2;
    if (level === 0) {
      this._emit(x0, z0, h, 0);
      this._emit(x0 + h, z0, h, 0);
      this._emit(x0, z0 + h, h, 0);
      this._emit(x0 + h, z0 + h, h, 0);
      return true;
    }
    const rf = this.rangeOf(level - 1);
    if (d2 > rf * rf) {
      this._emit(x0, z0, h, level);
      this._emit(x0 + h, z0, h, level);
      this._emit(x0, z0 + h, h, level);
      this._emit(x0 + h, z0 + h, h, level);
      return true;
    }
    if (!this._node(level - 1, x0, z0, cx, cz)) this._emit(x0, z0, h, level);
    if (!this._node(level - 1, x0 + h, z0, cx, cz)) this._emit(x0 + h, z0, h, level);
    if (!this._node(level - 1, x0, z0 + h, cx, cz)) this._emit(x0, z0 + h, h, level);
    if (!this._node(level - 1, x0 + h, z0 + h, cx, cz)) this._emit(x0 + h, z0 + h, h, level);
    return true;
  }
};

// src/gpu/wgsl/sim.js
var SIM_HEAD = 48;
var FINE_N = 512;
var FINE_CELL = 0.25;
var SIM_FLOATS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32 + 12 + 32 + 4 + 8 + 4 + 4;
var SIM_FOGS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32 + 12;
var SIM_MORE = SIM_FOGS + 32;
var SIM_PORTAL = SIM_MORE + 4;
var SIM_DRIFT = SIM_PORTAL + 8;
var SIM_WORLD = SIM_DRIFT + 4;
var SIM_FLORA = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32;
var SIM_STREAMS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16;
var SIM_WHIRLS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16;
var SIM_EXTRA = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16;
var CENSUS_SLOTS = 32;
var PROBES = 4;
var PROBE_FLOATS = 16;
var SIM_COMMON = (
  /* wgsl */
  `
struct Brush {
  p : vec4f,      // x, z, radius, kind (0 none, 1 wind, 2 fire, 3 water, 4 gravity)
  d : vec4f,      // direction x, z, strength, mode
  e : vec4f,      // previous x, z (for strokes), height of the aim point, spare
}
struct Sim {
  a : vec4f,      // dt, time, cell size, cells per side
  b : vec4f,      // sea level, air temperature at sea level, cooling per metre of height, frame number
  wind : vec4f,   // prevailing wind x, z, gustiness, rain everywhere (m/s of water)
  sun : vec4f,    // direction to the sun xyz; 1 while a power is changing gravity somewhere
  sea : vec4f,    // tide offset (m), swell height (m), swell period (s), swell direction (radians)
  cam : vec4f,    // the eye: x, y, z; metres that one pixel spans at one metre away
  camDir : vec4f, // the way it looks: x, y, z; height of the picture in pixels
  sky : vec4f,    // how cloudy the weather is 0..1, humidity 0..1, rain being called down 0..1, its radius (m)
  rainAt : vec4f, // where rain is being called down: x, z; how freely small particles may be born 0..1; 1 while a power makes gravity heavy somewhere
  fine : vec4f,   // the fine window: its first cell x, z now, and where it was last step
  foot : vec4f,   // where the player's feet are: x, z; a foot just put down, how firmly (0 = none); how hard the player stirs water
  c1 : vec4f,     // 1 while the player is on the ground; the player's speed (m/s); how freely big puffs may be born 0..1; width of the picture in pixels
  brushes : array<Brush, 8>,
  sources : array<vec4f, 4>,     // springs: x, z, metres of water per second, radius
  probes : array<vec4f, 4>,      // places the game wants to know about: x, z
  viewProj : mat4x4f,            // the camera, for counting how much of the picture the particles cover
  extra : array<vec4f, 4>,       // [0]: the black hole: x, z, how far it pulls (m), strength 0..1; [1]: radius inside which things are gone,
                                 // its height, how far through its life 0..1, depth of the hole it leaves (m); [2]: the level each spring fills to (0: no limit); [3]: x how readily crowns shed leaves in a calm; y, z, w: 1 while there is a whirl / a driven wind / a lift anywhere
  whirls : array<vec4f, 4>,      // whirls (the wind power held still, and dust devils): x, z, radius, speed of the air (m/s; 0: none)
  streams : array<vec4f, 8>,     // winds a power drives, two entries each: x, z, radius, speed (0: none) | direction x, z, -, -
  flora : vec4f,                 // the flowers drawn one by one: first cell of their square x, z (in flower cells); size of a flower cell (m); half the width of the square they fade out within (m)
  flora2 : vec4f,                // the same for the giant flowers, which have a wider square of bigger cells
  flora3 : vec4f,                // and for the tall grass, which has the finest cells
  fogs : array<vec4f, 8>,        // puffs of fog the mist power has laid: x, z, radius, how thick 0..1 where it touches the ground (0: none)
  more : vec4f,                  // 1 while there is anywhere: x the time power, y a bolt or a ring of force, z bloom, w fog
  portal : array<vec4f, 2>,      // the space power's portals: entrance x, z, radius, how far open 0..1 | exit x, z; the exit's
                                 // offset from the entrance in whole cells x, z (what falls into the one comes out of the other)
  drift : vec4f,                 // how far the waves over grass and water have travelled (x, z, m) | how far the prevailing wind
                                 // has blown (x, z, m): summed a frame at a time, so a pattern carried by them moves smoothly
                                 // however the wind changes (a product of wind and clock jumps when the wind does)
  world : vec4f,                 // a place that is a world: the window's corner in it (x, z, m); patterns that must stay put
                                 // in the world (where flowers stand, their colours, the grass's) are worked out from x + world.xy
}
@group(0) @binding(0) var<uniform> U : Sim;

const G0 = 9.81;
// A stage that runs every 2nd or 4th frame advances its fields by that many steps at once.
const PERIOD = STAGE_PERIOD;
// How fast time runs at the cell (or particle) being worked on: 1 normally; the time power slows it, stops it or
// hurries it. Each stage sets it for its cell before anything else (see timeAt); what moves from one cell to the
// next is worked out at the side the two share instead, with baseDt, so that nothing is made or lost.
var<private> TS : f32 = 1.0;
fn stepDt() -> f32 { return U.a.x * PERIOD * TS; }
fn baseDt() -> f32 { return U.a.x * PERIOD; }
fn cellPos(p : vec2i) -> vec2f { return (vec2f(p) + 0.5) * U.a.z; }

// Distance from point q to the stroke of a brush (a segment from its previous to its present position).
fn strokeDist(b : Brush, q : vec2f) -> f32 {
  let a = b.e.xy; let ab = b.p.xy - a;
  let t = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return distance(q, a + ab * t);
}
fn falloff(d : f32, r : f32) -> f32 { let x = clamp(1.0 - d / max(r, 0.01), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
// How strongly a power acts at distance d from the middle of its area of radius r: full over the inner half,
// easing to nothing at the rim (so the ring drawn on the ground is where it ends).
fn areaOf(d : f32, r : f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, d / max(r, 0.01)); }
// A last guard: a value that is not a number (or is infinite) is replaced. (It tests the bits: a compiler may
// assume that a number always equals itself and drop a plainer test.)
fn finiteOr(x : f32, d : f32) -> f32 { return select(d, x, (bitcast<u32>(x) & 0x7f800000u) != 0x7f800000u); }
// A whirl's air at a spot. Most whirls are far too small for the wind's own grid (12 m to a cell) to hold, so
// everything that feels the wind adds this to it. Returns: sideways velocity x, z (round the middle, fastest a
// third of the way out, and drawing in); the updraft (m/s); how far inside the core 0..1.
// (drawIn: 1 to include the air drawn toward the middle, 0 for the turning alone, which neither piles the air up
// nor thins it, so that what the air carries can be moved by it without any being made or lost.)
fn oneWhirl(q : vec2f, c : vec2f, R : f32, speed : f32, drawIn : f32) -> vec4f {
  let r = q - c; let d = length(r); let f = areaOf(d, R);
  if (f <= 0.0) { return vec4f(0.0); }
  let rn = r / max(d, 0.3);
  let x = d / max(R * 0.33, 0.5);
  let swirl = speed * x / (0.5 + 0.5 * x * x);
  let core = (1.0 - smoothstep(0.1, 0.7, d / R)) * f;
  return vec4f((vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4 * drawIn) * f, speed * 0.5 * core, core * clamp(speed / 30.0, 0.0, 1.5));
}
fn whirlAt(q : vec2f, drawIn : f32) -> vec4f {
  var v = vec4f(0.0);
  if (U.extra[3].y <= 0.0) { return v; }          // (no whirl anywhere: nothing to work out)
  for (var i = 0; i < 4; i++) { let w = U.whirls[i]; if (w.w > 0.0) { v += oneWhirl(q, w.xy, w.z, w.w, drawIn); } }
  return v;
}
// The wind a power drives, at a spot (most such winds are far smaller than the wind grid's 12 m cells, so, like the
// whirls, they are worked out wherever wind is felt). Inside a stream's area the air is brought to the stream's speed
// and direction. Where streams overlap, each counts by how firmly it holds there; what they cancel of each other
// does not vanish: it goes up, and churns (a wall of rising air where two winds meet head on).
struct PWind { v : vec2f, up : f32, clash : f32 }
fn powerWind(q : vec2f, field : vec2f) -> PWind {
  if (U.extra[3].z <= 0.0) { return PWind(field, 0.0, 0.0); }      // (no driven wind anywhere)
  var S = vec2f(0.0); var F = 0.0; var M = 0.0;
  for (var i = 0; i < 4; i++) {
    let a = U.streams[i * 2]; if (a.w <= 0.0) { continue; }
    let f = areaOf(distance(q, a.xy), a.z);
    if (f <= 0.0) { continue; }
    S += U.streams[i * 2 + 1].xy * (a.w * f); F += f; M += a.w * f;
  }
  var o : PWind; o.v = field; o.up = 0.0; o.clash = 0.0;
  if (F > 0.0) {
    let hold = min(F, 1.0);
    // against the wind that is already there it has to fight too
    let mean = S / F; let ml = length(mean);
    let against = max(-dot(field, mean) / max(ml, 0.1), 0.0) * (1.0 - hold) * hold * 2.0;
    o.clash = ((M - length(S)) / F) * hold + against;
    o.v = mix(field, mean, hold);
    o.up = o.clash * 0.55;
    let t = U.a.y;
    o.v += vec2f(vnoise(q / 6.0 + vec2f(t * 1.7, 0.0)) - 0.5, vnoise(q / 6.0 + vec2f(3.1, t * 1.9)) - 0.5) * o.clash * 1.5;
  }
  return o;
}
// Gravity as the powers have it at a spot: x: how strong and which way up (1 normal, 0 weightless, below nought it
// lifts); y, w: a sideways pull x, z (m/s2). Worked out from the powers themselves.
fn gravityWant(q : vec2f) -> vec4f {
  var want = vec4f(1.0, 0.0, 0.0, 0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    let d = distance(q, b.p.xy); let f = areaOf(d, b.p.z);
    if (b.d.w > 2.5) {                                              // pulled one way: b.d.xy sideways (m/s2), b.e.w up (-) or down (+)
      want = vec4f(want.x + b.e.w * b.d.z * f, want.y + b.d.x * f, want.z, want.w + b.d.y * f);
      continue;
    }
    if (b.d.w < 0.5) { want.x -= b.d.z * f; }                       // lighter (enough of it lifts)
    else if (b.d.w < 1.5) { want.x += b.d.z * f; }                  // heavier
    else {
      // gathered to a point: all round, a hard pull along the ground toward the middle (strongest part-way in, and
      // dying away toward the middle, where the pulls from all sides meet and cancel). What arrives keeps its
      // weight, so it heaps up as loose stuff does: a cone at its own angle of rest, not a spire
      let r = b.p.xy - q;
      let ring = areaOf(d, b.p.z * 1.3) * smoothstep(0.05, 0.4, d / max(b.p.z, 0.01));
      let side = r / max(d, 0.5) * b.d.z * ring;
      want = vec4f(want.x, want.y + side.x, want.z, want.w + side.y);
    }
  }
  // the black hole: a pull toward it over its whole reach, far harder than any other, and gravity upside down near it
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let r = bh.xy - q; let d = length(r); let k = clamp(1.0 - d / bh.z, 0.0, 1.0);
    // (what falls in turns as it falls, faster the nearer: sand runs in spiral arms, water as a whirlpool)
    let side = (r + vec2f(r.y, -r.x) * 0.4 * smoothstep(0.15, 0.6, k)) / max(d, 0.5) * 65.0 * bh.w * pow(k, 1.3) * smoothstep(0.0, 4.0, d);
    want = vec4f(want.x - 3.2 * bh.w * smoothstep(0.75, 0.95, k), want.y + side.x, want.z, want.w + side.y);
  }
  return want;
}
// Gravity at a spot. While a power is changing it, it is worked out exactly here (the gravity field has 12 m cells:
// a lift or a gather a few metres wide fell between them and did nothing); otherwise the field's value stands
// (it carries the easing back to normal after a power is let go).
fn gravityAt(q : vec2f, field : vec4f) -> vec4f {
  if (U.sun.w > 0.5) { return gravityWant(q); }
  return field;
}
// How hard driven winds are clashing at a spot (m/s of wind that cancels), from the winds alone.
fn streamClash(q : vec2f) -> f32 {
  if (U.extra[3].z <= 0.0) { return 0.0; }
  var S = vec2f(0.0); var F = 0.0; var M = 0.0;
  for (var i = 0; i < 4; i++) {
    let a = U.streams[i * 2]; if (a.w <= 0.0) { continue; }
    let f = areaOf(distance(q, a.xy), a.z);
    S += U.streams[i * 2 + 1].xy * (a.w * f); F += f; M += a.w * f;
  }
  if (F <= 0.0) { return 0.0; }
  return (M - length(S)) / F * min(F, 1.0);
}
// Part of the water under clashing winds that is thrown up into the air this step.
fn clashLiftOf(q : vec2f) -> f32 { return clamp(streamClash(q) * stepDt() * 0.02, 0.0, 0.25); }
// Gravity turned upward by the lift: x: how hard it lifts here (g); y: how far the ground itself heaves up here (m):
// bedrock does not float, so only a little: a low swell over the area, under a metre, cracked (what is loose on it
// is what the lift carries up).
fn lightAt(q : vec2f) -> vec2f {
  var o = vec2f(0.0);
  if (U.extra[3].w <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 2.5 || b.e.w >= 0.0) { continue; }
    let R = max(b.p.z, 0.5); let x = distance(q, b.p.xy) / R;
    if (x >= 1.0) { continue; }
    let dome = (1.0 - x * x) * (1.0 - x * x);
    let cap = clamp(R * 0.05, 0.25, 0.8);
    o = max(o, vec2f(-b.e.w * b.d.z * (1.0 - smoothstep(0.5, 1.0, x)), cap * dome));
  }
  return o;
}
// Gravity made heavy by a power, read from the power itself (the gravity field is too coarse for a small crater):
// x: how hard it bears down here, in g beyond normal; y: the same just outside its rim (where the ground is pushed up).
fn heavyAt(q : vec2f) -> vec2f {
  var h = vec2f(0.0);
  if (U.rainAt.w <= 0.0) { return h; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    var s = 0.0;
    if (b.d.w > 0.5 && b.d.w < 1.5) { s = b.d.z; } else if (b.d.w > 2.5) { s = max(b.e.w, 0.0) * b.d.z; }
    if (s <= 0.0) { continue; }
    let d = distance(q, b.p.xy) / max(b.p.z, 0.01);
    h += vec2f(s * (1.0 - smoothstep(0.5, 1.0, d)), s * smoothstep(0.8, 1.05, d) * (1.0 - smoothstep(1.05, 1.5, d)));
  }
  return min(h, vec2f(5.5));          // (slams tapped one on another do not add up without end)
}
// Ice broken up by heavy gravity this step (m of ice): it lies where it was, as rubble.
// (a ring of force or a bolt breaks it too, and a lift prises it loose)
fn shatterOf(q : vec2f, ice : f32) -> f32 {
  if (ice <= 0.0) { return 0.0; }
  let hit = heavyAt(q).x - 0.8 + 3.0 * shockAt(q).z + 2.0 * strikeAt(q) + 0.5 * lightAt(q).x;
  return ice * clamp(hit * stepDt() * 2.5, 0.0, 0.6);
}
// The black hole: the share of whatever lies or stands at a spot that it swallows this step.
fn swallowOf(q : vec2f) -> f32 {
  let h = U.extra[0]; if (h.w <= 0.0) { return 0.0; }
  let r = U.extra[1].x * 3.0 + 3.0;
  return clamp(stepDt() * 5.0 * h.w * (1.0 - distance(q, h.xy) / r), 0.0, 0.5);
}
// Part of the water under a whirl that it draws up into the air this step (a waterspout).
fn spoutOf(q : vec2f) -> f32 { return clamp(whirlAt(q, 0.0).w * stepDt() * 0.5, 0.0, 0.3); }

// ---- the newer powers, read from the powers themselves wherever they act (like the lift and the crush)
// Time as the time power has it at a spot: x how fast it runs (1 normally; under 1 slowed or stopped, over 1
// hurried), y how hard the spot is being drawn back to how it was when the map was made (rewound) 0..1.
// (A brush's strength is how much it changes time, so that one fading away fades back to normal speed.)
fn timeAt(q : vec2f) -> vec2f {
  var o = vec2f(1.0, 0.0);
  if (U.more.x <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 16.0 || b.d.z <= 0.0) { continue; }
    let f = areaOf(distance(q, b.p.xy), b.p.z);
    if (f <= 0.0) { continue; }
    if (b.d.w < 0.5 || b.d.w > 2.5) { o.x *= 1.0 - min(b.d.z, 0.99) * f; }      // slowed, or stopped
    else if (b.d.w < 1.5) { o.x = max(o.x, 1.0 + b.d.z * f); }                 // hurried
    else { o.y = max(o.y, min(b.d.z, 1.0) * f); }                              // rewound
  }
  return o;
}
// The space power's portals: how far a spot is inside the entrance 0..1 (times how far it is open). What lies or
// flows there falls in; it comes out at the same place in the exit (the cell at the whole-cell offset).
fn portalIn(q : vec2f) -> f32 {
  let a = U.portal[0];
  if (a.w <= 0.0) { return 0.0; }
  return a.w * (1.0 - smoothstep(0.7, 1.0, distance(q, a.xy) / max(a.z, 0.5)));
}
// The cell of the entrance that comes out at cell p of the exit (p itself if p is not in the exit).
fn portalFrom(p : vec2i) -> vec2i { return p - vec2i(i32(U.portal[1].z), i32(U.portal[1].w)); }
// Part of what lies at a spot of the entrance that falls through this step (the same for every layer). Gently:
// about a sixth a second, so that what pours out of the exit can run off and spread instead of stacking.
fn portalTake(q : vec2f) -> f32 { return clamp(baseDt() * 1.1, 0.0, 0.25) * portalIn(q); }
// The air gravity powers move along the ground: heavy air pressed down by a crush or a slam spreads out from under
// it (a downburst); a lift is a rising column that draws air in toward its foot. m/s.
fn gravAir(q : vec2f) -> vec2f {
  if (U.rainAt.w <= 0.0 && U.extra[3].w <= 0.0) { return vec2f(0.0); }
  var v = vec2f(0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 0.5 || (b.d.w > 1.5 && b.d.w < 2.5)) { continue; }
    let s = select(b.d.z, b.e.w * b.d.z, b.d.w > 2.5); let r = q - b.p.xy; let d = length(r); let R = max(b.p.z, 1.0);
    // (the downburst is strong; the draw of a lift is a gentle breeze in, or it would sweep a dune into its middle)
    v += r / max(d, 0.5) * s * select(0.8, 3.0, s > 0.0) * smoothstep(0.3, 1.0, d / R) * (1.0 - smoothstep(1.0, 2.5, d / R));
  }
  return v;
}
// The air the two holes move: it rushes in at the way in (strongest at the rim) and blows out of the way out,
// carrying dust, leaves and spray with it, m/s.
fn portalWind(q : vec2f) -> vec2f {
  if (U.portal[0].w <= 0.0) { return vec2f(0.0); }
  let r = max(U.portal[0].z, 0.5);
  var v = vec2f(0.0);
  let a = q - U.portal[0].xy; let da = length(a);
  if (da < 2.0 * r && da > 0.01) { v -= a / da * 6.0 * smoothstep(0.0, 0.8, da / r) * (1.0 - smoothstep(1.0, 2.0, da / r)); }
  let b = q - (U.portal[0].xy + U.portal[1].zw * U.a.z); let db = length(b);
  if (db < 2.4 * r && db > 0.01) { v += b / db * 10.0 * smoothstep(0.0, 0.5, db / r) * (1.0 - smoothstep(1.1, 2.4, db / r)); }
  return v * U.portal[0].w;
}

// A bolt of lightning striking here, 0..1: its heat is what it does.// A bolt of lightning striking here, 0..1: its heat is what it does.
fn strikeAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.y <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let b = U.brushes[i]; if (b.p.w == 6.0) { o += b.d.z * (1.0 - smoothstep(0.0, b.p.z, distance(q, b.p.xy))); } }
  return o;
}
// Rings of force (a bolt's thunderclap, a blink's arrival): x, y the way they push here (outward) times
// how hard; z how hard the ring bears here 0..1+. A ring is a band about three metres wide running outward; it
// weakens as it goes. A cone covers only its own side.
fn shockAt(q : vec2f) -> vec3f {
  var o = vec3f(0.0);
  if (U.more.y <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 15.0 || b.d.z <= 0.0) { continue; }
    let rel = q - b.p.xy; let d = length(rel);
    var band = (1.0 - smoothstep(0.0, 3.2, abs(d - b.d.w))) * (1.0 - 0.6 * clamp(d / max(b.p.z, 1.0), 0.0, 1.0)) * (1.0 - smoothstep(b.p.z, b.p.z * 1.1, d)) * b.d.z;
    let away = rel / max(d, 0.3);
    if (b.e.w > 0.0) { band *= smoothstep(b.e.w - 0.12, b.e.w + 0.02, dot(away, b.d.xy)); }
    o += vec3f(away * band, band);
  }
  return o;
}
// Part of the water lying here that a ring of force throws up this step (the water stage takes exactly this, and the
// sand and snow stage puts it in the air: same function, same old values).
fn splashOf(q : vec2f) -> f32 {
  if (U.more.y <= 0.0) { return 0.0; }
  return clamp(shockAt(q).z * 0.8 * stepDt(), 0.0, 0.4);
}
// How hard bloom works here 0..1 (round over its area; run out a strip the way it is sent).
fn growAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.z <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let b = U.brushes[i]; if (b.p.w == 9.0) { o += b.d.z * areaOf(strokeDist(b, q), b.p.z); } }
  return min(o, 1.0);
}
// How thick the fog the mist power laid is here 0..1.
fn fogAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.w <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let f = U.fogs[i]; if (f.w > 0.0) { o += f.w * areaOf(distance(q, f.xy), f.z); } }
  return min(o, 1.0);
}

// ---- amounts that more than one stage needs (always from the old values)
// Snow that melts this step (m of snow).
fn meltOf(snow : f32, temp : f32) -> f32 { let t = max(temp, 0.0); return min(snow, (0.00004 * t + 0.0000004 * t * t) * stepDt()); }
// Water that soaks into the ground this step (m).
fn soakOf(depth : f32, wet : f32, sand : f32, ice : f32) -> f32 {
  let porous = 0.25 + 0.75 * clamp(sand * 2.0, 0.0, 1.0);
  // (soaked ground still passes water down, slowly: a pool on a dune sinks away over minutes, a flood loses some to its bed)
  return min(depth, (0.0016 * (1.0 - wet) + 0.00015) * porous * stepDt()) * step(ice, 0.02);
}
// Water that freezes (positive) or ice that thaws (negative) this step (m).
fn freezeOf(depth : f32, ice : f32, temp : f32, speed : f32) -> f32 {
  // (ice slows its own growth as it thickens, and running water hardly freezes)
  if (temp < 0.0) { return min(depth, -temp * 0.0025 / (1.0 + 12.0 * ice) * (1.0 - smoothstep(0.15, 0.6, speed)) * stepDt()); }
  return -min(ice, temp * 0.0012 * stepDt());
}
// Water that boils or dries off this step (m).
fn evapOf(depth : f32, temp : f32) -> f32 {
  let boil = max(temp - 100.0, 0.0) * 0.0012;
  let dry = max(temp, 0.0) * 0.0000012;
  return min(depth, (boil + dry) * stepDt());
}
// Leaves torn from the crowns this step (fraction of a full crown).
fn stripOf(canopy : f32, u : f32) -> f32 { return canopy * (0.0005 * U.extra[3].x + 0.012 * max(u - 8.0, 0.0)) * stepDt(); }
// Fallen leaves burnt this step (m).
fn burnLeavesOf(leaves : f32, fire : f32) -> f32 { return min(leaves, fire * 0.006 * stepDt()); }
// Part of what lies on the ground that a patch of reversed gravity lifts off this step (0..0.5).
fn liftOf(g : f32) -> f32 { return clamp(-g * stepDt() * 1.5, 0.0, 0.5); }
// Part of what hangs in the air that comes down this step, given how high it hangs.
fn settleOf(loft : f32) -> f32 { return (1.0 - smoothstep(0.3, 1.2, loft)) * clamp(stepDt() * 6.0, 0.0, 1.0); }
fn hash21(q : vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
fn pcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
// A random number 0..1 for a cell, different every step and for every k.
fn cellRand(p : vec2i, k : u32) -> f32 { return f32(pcg(u32(p.x) + u32(p.y) * 4099u + u32(U.b.w) * 12289u + k * 977u)) / 4294967296.0; }
// A 16-bit float cannot hold a millimetre added to ten metres: plain rounding would lose every small addition
// (rain, drifting sand). So values are rounded up or down at random, in proportion, and the additions add up
// on average. A value that has not changed is left exactly as it was.
fn dither16(x : f32, r : f32) -> f32 {
  if (x < 0.000062) { return max(x, 0.0); }
  let u = exp2(floor(log2(x)) - 10.0);
  return floor(x / u + r * 0.999) * u;
}
fn vnoise(q : vec2f) -> f32 {
  let i = floor(q); let f = q - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// Where a map position falls in the sky map (which spans twice the map's width).
fn skyUV(q : vec2f) -> vec2f { return q / (2.0 * U.a.z * U.a.w) + 0.25; }
// Height of the sea at a place and time: tide plus swell.
fn seaAt(q : vec2f) -> f32 {
  let dir = vec2f(cos(U.sea.w), sin(U.sea.w));
  let k = 6.2832 / 95.0;
  return U.b.x + U.sea.x + U.sea.y * sin(dot(q, dir) * k - U.a.y * 6.2832 / max(U.sea.z, 1.0));
}
`
);
var FLORA_GRID = 160;
var FLORA_TILE = 16;
var FLORA_CELL = 384 / 872;
var GIANT_GRID = 128;
var GIANT_TILE = 16;
var GIANT_CELL = 384 / 295;
var GIANT_TALL = [0, 2.6, 2.2, 4.2];
var GIANT_HEAD = [0, 0.48, 0.6, 0.72];
var GRASS_GRID = 176;
var GRASS_TILE = 16;
var GRASS_CELL = 384 / 872;
var GRASS_KIND = 4;
var FLORA = (
  /* wgsl */
  `
fn flPcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn flHash(i : vec2i, k : u32) -> f32 { return f32(flPcg((u32(i.x) * 1597334677u) ^ (u32(i.y) * 3812015801u) ^ (k * 2891336453u + 77u))) / 4294967296.0; }
fn flNoise(q : vec2f, k : u32) -> f32 {
  let f = floor(q); let i = vec2i(f); let u0 = q - f; let u = u0 * u0 * (3.0 - 2.0 * u0);
  return mix(mix(flHash(i, k), flHash(i + vec2i(1, 0), k), u.x), mix(flHash(i + vec2i(0, 1), k), flHash(i + vec2i(1, 1), k), u.x), u.y);
}
// Which colours grow where: broad drifts of one colour running into the next. Of a flower's own number 0..1,
// below x it is the first colour, below y the second, else the third.
fn floraTone(q : vec2f) -> vec2f {
  let a = flNoise(q / 17.0, 1u) * 0.6 + flNoise(q / 43.0, 2u) * 0.4;
  let first = 0.08 + 0.84 * smoothstep(0.32, 0.68, a);
  let second = (1.0 - first) * (0.12 + 0.76 * smoothstep(0.32, 0.68, flNoise(q / 25.0, 3u)));
  return vec2f(first, first + second);
}
// Which kind of flower grows at a spot (from the map): 0 the place's small flowers, 1 giant dandelion, 2 giant daisy, 3 sunflower.
// (This needs a picture called tKind where it is used.)
// What it takes to tear at each kind: x: the wind speed above which it loses petals (m/s); y: how fast per m/s over
// that (a dandelion's seeds go in a moderate wind, at once in a storm; a sunflower holds on longest); z: seconds to grow back.
fn floraHold(kind : i32) -> vec3f {
  if (kind == 1) { return vec3f(8.0, 0.06, 60.0); }
  if (kind == 3) { return vec3f(11.0, 0.010, 90.0); }
  return vec3f(9.0, 0.012, 80.0);
}
// How far over a flower leans (as a share of its height, x and z): the wind passes over a field in waves.
// (drift: how far the waves have travelled, summed a frame at a time by the game: one pattern that crosses the whole
// field at the speed of the gusts. Worked out from the local wind and the clock, neighbours drift apart as the game
// runs on, and after a few minutes the waves turn to shimmer.)
fn floraLean(q : vec2f, wnd : vec2f, drift : vec2f) -> vec2f {
  let sp = length(wnd); let dir = wnd / max(sp, 0.01);
  let wave = flNoise((q - drift) / 6.5, 4u) + 0.35 * flNoise((q - drift * 1.6) / 2.1, 5u);
  return dir * (1.0 - exp(-sp * 0.06)) * (0.22 + 0.95 * wave);
}
`
);
var NEIGH_T = (
  /* wgsl */
  `
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let tq = timeAt(cellPos(p)); TS = tq.x;
  let dt = stepDt(); let cell = U.a.z;
`
);
var NEIGH = (
  /* wgsl */
  `
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let dt = stepDt(); let cell = U.a.z;
`
);
var WATER_FLUX = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var sLin : sampler;
@group(1) @binding(7) var oF : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let d0 = textureLoad(tD, p, 0).r;
  if (d0 <= 0.0) { textureStore(oF, p, vec4f(0.0)); return; }
  let v0 = textureLoad(tV, p, 0);
  let dn = vec4f(textureLoad(tD, pL, 0).r, textureLoad(tD, pR, 0).r, textureLoad(tD, pD, 0).r, textureLoad(tD, pU, 0).r);
  let s0 = textureLoad(tH, p, 0).r;
  let sn = vec4f(textureLoad(tH, pL, 0).r, textureLoad(tH, pR, 0).r, textureLoad(tH, pD, 0).r, textureLoad(tH, pU, 0).r);
  let h0 = s0 + d0;
  let uv = (vec2f(p) + 0.5) / f32(n);
  let grav = gravityAt(cellPos(p), textureSampleLevel(tGrav, sLin, uv, 0.0));
  let wnd = powerWind(cellPos(p), textureSampleLevel(tWind, sLin, uv, 0.0).xy).v + whirlAt(cellPos(p), 1.0).xy;
  // (reversed gravity only gently mounds the water up; most of the lifting is water taken into the air)
  let g = G0 * select(grav.x * 0.2, grav.x, grav.x >= 0.0);
  let dh = vec4f(h0) - (sn + dn);
  // the part of this column that stands above the lip toward each neighbour (all of it when gravity is reversed)
  var dflow = clamp(vec4f(h0) - max(vec4f(s0), sn), vec4f(0.0), vec4f(d0));
  if (g < 0.0) { dflow = vec4f(d0); }
  // sideways pushes: the pull of a gravity point on the whole column, and the wind dragging on the surface
  var side = grav.yw * d0 + wnd * length(wnd) * 0.006;
  // the water power sends what it pours (and what is already there) the way it is pointed
  let q = cellPos(p);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 3.0 && dot(b.d.xy, b.d.xy) > 0.01) { side += b.d.xy * 24.0 * min(d0, 1.5) * areaOf(strokeDist(b, q), b.p.z * 1.6); }
    // poured water lands with speed: it spreads out from where it falls as a running sheet (and what comes out of
    // a portal rushes out of it)
    if (b.p.w == 3.0 && dot(b.d.xy, b.d.xy) <= 0.01) { let r = q - b.p.xy; let dr = length(r);
      side += r / max(dr, 0.5) * 9.0 * clamp(b.e.w, 0.3, 1.0) * min(d0, 1.0) * areaOf(dr, b.p.z * 1.3) * smoothstep(0.0, 0.4 * b.p.z, dr); }
    // heavy gravity presses the water out from under it
    if (b.p.w == 4.0 && ((b.d.w > 0.5 && b.d.w < 1.5) || (b.d.w > 2.5 && b.e.w > 0.0))) { let r = q - b.p.xy; side += r / max(length(r), 0.5) * b.d.z * 2.5 * min(d0, 1.5) * areaOf(length(r), b.p.z); }
  }
  if (U.portal[0].w > 0.0) {
    let ex = U.portal[0].xy + U.portal[1].zw * U.a.z; let r = q - ex; let dr = length(r);
    side += r / max(dr, 0.5) * 6.0 * U.portal[0].w * min(d0, 1.0) * (1.0 - smoothstep(0.6, 1.2, dr / max(U.portal[0].z, 0.5))) * smoothstep(0.0, 0.3, dr / max(U.portal[0].z, 0.5));
  }
  let push = vec4f(-side.x, side.x, -side.y, side.y) * cell;
  // friction: thin sheets of water drag on the ground, deep water hardly at all
  let speed = length(v0.xy);
  // (deeper water coasts on for many metres; a thin film still drags)
  let dmf = max(d0, 0.03);
  let fr = exp(-dt * (0.12 + 0.5 * (1.0 - smoothstep(0.02, 0.08, d0)) + 0.03 * speed / pow(dmf, 1.333)));
  // (slowed time: the water keeps its way and only goes slower; hurried time does not hurry it, it could not keep up)
  let tsw = select(1.0, clamp(timeAt(q).x, 0.0, 1.0), U.more.x > 0.0);
  var f = textureLoad(tF, p, 0) * pow(fr, tsw) + tsw * dt * (dflow * g * dh + push * step(0.002, d0));
  f = max(f, vec4f(0.0));
  // the edge of the map lets nothing through (the sea is held at its level in the next stage)
  if (p.x == 0) { f.x = 0.0; } if (p.x == n - 1) { f.y = 0.0; } if (p.y == 0) { f.z = 0.0; } if (p.y == n - 1) { f.w = 0.0; }
  // never send out more than there is (at the pace of this cell: what it sends this step is f * pace)
  let total = (f.x + f.y + f.z + f.w) * dt * tsw;
  let have = d0 * cell * cell;
  f *= min(1.0, 0.98 * have / max(total, 1e-9));
  textureStore(oF, p, min(f, vec4f(60000.0)));
}
`
);
var WATER_DEPTH = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;      // the new outflows
@group(1) @binding(4) var tL : texture_2d<f32>;
@group(1) @binding(5) var tS : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tK : texture_2d<f32>;
@group(1) @binding(9) var tL0 : texture_2d<f32>;      // as the map was built: sand, snow, water, ice (what rewind brings back)
@group(1) @binding(10) var sLin : sampler;
@group(1) @binding(11) var oD : texture_storage_2d<r32float, write>;
@group(1) @binding(12) var oV : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let d0 = textureLoad(tD, p, 0).r;
  let v0 = textureLoad(tV, p, 0);
  let f0 = textureLoad(tF, p, 0);
  var inL = textureLoad(tF, pL, 0).y; var inR = textureLoad(tF, pR, 0).x;
  var inD = textureLoad(tF, pD, 0).w; var inU = textureLoad(tF, pU, 0).z;
  if (p.x == 0) { inL = 0.0; } if (p.x == n - 1) { inR = 0.0; } if (p.y == 0) { inD = 0.0; } if (p.y == n - 1) { inU = 0.0; }
  let l = textureLoad(tL, p, 0);
  let s = textureLoad(tS, p, 0);
  let q = cellPos(p);
  // (each side's flow goes at the pace of the cell it leaves, the same number the sending cell works out)
  var ts4 = vec4f(1.0); var ts0 = 1.0;
  if (U.more.x > 0.0) {
    ts0 = clamp(timeAt(q).x, 0.0, 1.0);
    ts4 = clamp(vec4f(timeAt(cellPos(pL)).x, timeAt(cellPos(pR)).x, timeAt(cellPos(pD)).x, timeAt(cellPos(pU)).x), vec4f(0.0), vec4f(1.0));
    inL *= ts4.x; inR *= ts4.y; inD *= ts4.z; inU *= ts4.w;
  }
  let f0t = f0 * ts0;
  var d = d0 + dt * (inL + inR + inD + inU - f0t.x - f0t.y - f0t.z - f0t.w) / (cell * cell);
  d = max(d, 0.0);
  // speed of the water through the cell, from what crossed its sides
  let dm = max(0.5 * (d0 + d), 0.03);
  var vel = vec2f((inL - f0t.x) + (f0t.y - inR), (inD - f0t.z) + (f0t.w - inU)) * 0.5 / (cell * dm);
  let vmax = 0.45 * cell / dt;
  let vl = length(vel); if (vl > vmax) { vel *= vmax / vl; }
  if (d < 0.0015) { vel *= d / 0.0015; }

  // (what flowed in and out was worked out at the base step above; everything else here runs at the cell's own time)
  let tq = timeAt(q); TS = tq.x;
  // springs
  // (a spring with a level wells up only while the water over it stands below that level, as from a water table)
  for (var i = 0; i < 4; i++) {
    let src = U.sources[i]; if (src.w <= 0.0) { continue; }
    let f = falloff(distance(q, src.xy), src.w); if (f <= 0.0) { continue; }
    var open = 1.0; let lvl = U.extra[2][i];
    if (lvl != 0.0) { open = clamp((lvl - (textureLoad(tH, p, 0).r + d)) * 3.0, 0.0, 1.0); }
    d += src.z * stepDt() * f * open;
  }
  // the water power
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 3.0) { d += b.d.z * stepDt() * areaOf(strokeDist(b, q), b.p.z); }
  }
  // rain (when it is cold it falls as snow instead)
  let rainHere = textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w;
  if (s.y > 0.5) { d += rainHere * stepDt(); }
  // reversed gravity lifts water off; what was lifted comes back down when the lift ends
  let m0 = textureLoad(tM, p, 0);
  let g0 = gravityAt(q, textureSampleLevel(tGrav, sLin, (vec2f(p) + 0.5) / f32(n), 0.0)).x;
  d += m0.w * settleOf(m0.z) - d0 * liftOf(g0) - d0 * spoutOf(q) - d0 * clashLiftOf(q) - d0 * splashOf(q);
  // the space power: water at the entrance falls in, and pours out at the same place in the exit
  // (the two holes are joined at the bottom: water runs from the deeper side to the shallower, either way, until the
  // two stand alike; both cells of a pair work the same amount out from the same old depths)
  if (U.portal[0].w > 0.0) {
    let off = vec2i(i32(U.portal[1].z), i32(U.portal[1].w));
    let tk = portalTake(q); let pout = p + off;
    if (tk > 0.0 && all(pout == clamp(pout, vec2i(0), m))) { let dOut = textureLoad(tD, pout, 0).r; d -= clamp(0.5 * (d0 - dOut), -dOut, d0) * tk; }
    let pin = p - off; let tf = portalTake(cellPos(pin));
    if (tf > 0.0 && all(pin == clamp(pin, vec2i(0), m))) { let dIn = textureLoad(tD, pin, 0).r; d += clamp(0.5 * (dIn - d0), -d0, dIn) * tf; }
  }
  d = max(d, 0.0);
  // melting snow becomes water (snow is about a third as dense)
  d += meltOf(l.y, s.y) * 0.35;
  // soaking into the ground, drying, boiling
  d -= soakOf(d, s.x, l.x, v0.z);
  d -= evapOf(d, s.y);
  // freezing and thawing
  var ice = v0.z;
  let fz = freezeOf(d, ice, s.y, length(vel));
  d -= fz; ice += fz;
  // the ice power: ice grows out of the ground or over the water, up to a set height
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    // (it grows highest in the middle of the area and lower toward its rim: a mound or a ridge, not a box)
    // (water there freezes first, where it lies: a pond turns to ice at its own level; then ice grows on)
    if (b.p.w == 5.0) { let f = areaOf(strokeDist(b, q), b.p.z); if (f > 0.0) {
      let fzw = min(d, b.d.z * dt * f * 3.0); d -= fzw; ice += fzw;
      let cap = b.e.w * f; ice += b.d.z * dt * f * (1.0 - smoothstep(cap * 0.7, cap, ice)) * (1.0 - smoothstep(0.0, 0.05, d)); } }
  }
  if (ice > 0.0) {
    // warm air melts it slowly (a slab lasts minutes in the desert); heavy gravity breaks it up
    let warm = max(U.b.y - U.b.z * max(textureLoad(tH, p, 0).r, 0.0), 0.0);
    let melt = min(ice, warm * 0.00012 * dt);
    ice -= melt; d += melt;
    ice -= shatterOf(q, v0.z);
  }
  let eaten = swallowOf(q);
  d *= 1.0 - eaten; ice *= 1.0 - eaten;
  // rewind: the water and the ice go back to how they were when the map was made
  if (tq.y > 0.0) { let k = min(1.0, baseDt() * tq.y * 1.2); let l0 = textureLoad(tL0, p, 0); d = mix(d, l0.z, k); ice = mix(ice, l0.w, k); }
  d = max(finiteOr(d, d0), 0.0); ice = max(finiteOr(ice, v0.z), 0.0);

  // the rim of the map: the sea stands at its level, anything else drains away. (The rim of the window a world is
  // held through stays as the world was built there: a river that crosses it keeps flowing in, and what flows out
  // is gone on into the world beyond.)
  if (p.x == 0 || p.y == 0 || p.x == n - 1 || p.y == n - 1) {
    let solid = textureLoad(tH, p, 0).r;
    if (U.world.z > 0.0) { d = textureLoad(tL0, p, 0).z; }
    else if (solid < U.b.x) { d = max(seaAt(q) - solid, 0.0); } else { d *= 0.5; }
  }
  textureStore(oD, p, vec4f(d, 0.0, 0.0, 0.0));
  textureStore(oV, p, vec4f(vel, ice, d));
}
`
);
var GRANULAR = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tWind : texture_2d<f32>;
@group(1) @binding(8) var tGrav : texture_2d<f32>;
@group(1) @binding(9) var tK : texture_2d<f32>;
@group(1) @binding(10) var tL0 : texture_2d<f32>;       // as the map was built: sand, snow, water, ice (what rewind brings back)
@group(1) @binding(11) var tHs : texture_2d<f32>;       // the surface as it stood last step (for the wind's shelter and speed-up)
@group(1) @binding(12) var sLin : sampler;
@group(1) @binding(13) var oL : texture_storage_2d<rgba16float, write>;
@group(1) @binding(14) var oA : texture_storage_2d<rgba16float, write>;
@group(1) @binding(15) var oM : texture_storage_2d<rgba16float, write>;
@group(1) @binding(16) var oH : texture_storage_2d<r32float, write>;

// Steepest slope each material holds (as rise over run). "hold" is how firmly the ground state grips the sand
// (damp sand stands steep, glass does not move at all); "slide" is how much of it is already moving.
fn tanSand(hold : f32, slide : f32, g : f32) -> f32 {
  let base = mix(0.66, 0.57, slide);
  // (fused to glass it stands steep, but not as a pillar: sand dug out round it or blown onto it still slides)
  return min(base * (1.0 + 2.2 * min(hold, 1.0)) + max(hold - 1.0, 0.0) * 60.0, 2.5) / pow(clamp(g, 0.2, 5.0), 0.8);
}
fn tanSnow(slide : f32, g : f32) -> f32 { return mix(0.84, 0.34, slide) / pow(clamp(g, 0.2, 5.0), 0.8); }
fn slip(hc : f32, hn : f32, depth : f32, tanp : f32, rate : f32, cell : f32) -> f32 {
  return min(rate * max(hc - hn - cell * tanp, 0.0), depth * 0.24);
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH_T}
  let P = array<vec2i, 5>(p, pL, pR, pD, pU);
  let E = array<vec2f, 5>(vec2f(0.0), vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  // (every read is written out: reads inside a loop cost far more on the phone)
  let x0 = textureLoad(tX, p, 0);
  let gnd = array<f32, 5>(textureLoad(tGround, p, 0).r, textureLoad(tGround, pL, 0).r, textureLoad(tGround, pR, 0).r, textureLoad(tGround, pD, 0).r, textureLoad(tGround, pU, 0).r);
  let lay = array<vec4f, 5>(textureLoad(tL, p, 0), textureLoad(tL, pL, 0), textureLoad(tL, pR, 0), textureLoad(tL, pD, 0), textureLoad(tL, pU, 0));
  let mob = array<vec4f, 5>(textureLoad(tM, p, 0), textureLoad(tM, pL, 0), textureLoad(tM, pR, 0), textureLoad(tM, pD, 0), textureLoad(tM, pU, 0));
  let hold = array<f32, 5>(x0.w, textureLoad(tX, pL, 0).w, textureLoad(tX, pR, 0).w, textureLoad(tX, pD, 0).w, textureLoad(tX, pU, 0).w);
  let v0 = textureLoad(tV, p, 0);            // water here: velocity x, z, ice, depth
  let depth = v0.w;
  let s0 = textureLoad(tS, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let whirl = whirlAt(cellPos(p), 0.0);       // (the turning alone: see oneWhirl)
  let wField = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(cellPos(p), wField.xy);
  let wnd = vec4f(pw.v + whirl.xy + portalWind(cellPos(p)) + gravAir(cellPos(p)), wField.z, wField.w + pw.up);
  let grav = gravityAt(cellPos(p), textureSampleLevel(tGrav, sLin, uv, 0.0));
  let g0 = grav.x;                           // gravity here (read once; it changes too gently to matter between neighbours)
  let u = length(wnd.xy);

  var sand = lay[0].x; var snow = lay[0].y; var leaves = lay[0].z; var ash = lay[0].w;
  var moveSand = 0.0; var moveSnow = 0.0;
  // Where a power has changed gravity, each pair of cells reads it at the side they share, so that both work out
  // the same slide and no sand is made or lost. (Elsewhere gravity is the same for all and need not be read again.)
  var gF = array<vec4f, 5>(grav, grav, grav, grav, grav);
  if (abs(g0 - 1.0) > 0.02 || dot(grav.yw, grav.yw) > 0.0025) {
    let e = 0.5 / f32(n);
    let qc = cellPos(p); let hcg = 0.5 * cell;
    gF[1] = gravityAt(qc - vec2f(hcg, 0.0), textureSampleLevel(tGrav, sLin, uv - vec2f(e, 0.0), 0.0)); gF[2] = gravityAt(qc + vec2f(hcg, 0.0), textureSampleLevel(tGrav, sLin, uv + vec2f(e, 0.0), 0.0));
    gF[3] = gravityAt(qc - vec2f(0.0, hcg), textureSampleLevel(tGrav, sLin, uv - vec2f(0.0, e), 0.0)); gF[4] = gravityAt(qc + vec2f(0.0, hcg), textureSampleLevel(tGrav, sLin, uv + vec2f(0.0, e), 0.0));
  }
  let hs0 = gnd[0] + lay[0].x; let hn0 = hs0 + lay[0].y;
  let wetHere = step(0.05, depth);
  let drift = v0.xy * dt / cell;               // how far the water here moves this step, in cells
  // (what falls into a portal this step is not there to slide: each cell of a pair knows the other's share, so the
  // two agree exactly and nothing is made or lost)
  var keep = array<f32, 5>(1.0, 1.0, 1.0, 1.0, 1.0);
  if (U.portal[0].w > 0.0) { for (var j = 0; j < 5; j++) { keep[j] = 1.0 - portalTake(cellPos(P[j])); } }
  for (var i = 1; i < 5; i++) {
    if (all(P[i] == p)) { continue; }
    // sand slides on sand; the pair of cells agree on the angle, so what one loses the other gains
    let hsn = gnd[i] + lay[i].x;
    // (the player's foot on a slip face or a loaded slope sets it going: read at the side both cells share)
    var trig = 0.0;
    if (U.c1.x > 0.5) { trig = falloff(distance(cellPos(p) + E[i] * 0.5 * cell, U.foot.xy), 2.5) * clamp(U.c1.y / 3.0, 0.4, 1.0); }
    let sl = max(max(mob[0].x, mob[i].x), trig);
    let gi = gF[i];
    var tp = 0.5 * (tanSand(hold[0], sl, gi.x) + tanSand(hold[i], sl, gi.x));
    // (no more than a fifth of the difference a step: beyond a quarter the update overshoots, and a heap breaks up
    // into a checkerboard of towers when the simulation runs in turns of 2 or 4)
    var rs = min((0.05 + 0.10 * sl) * PERIOD, 0.2);
    // slowed or stopped time slows the slide: both cells read it at the side they share, so neither makes or loses sand
    // (hurried time does not hurry it: a cell cannot pass on more in a step than it does)
    var side = 1.0;
    if (U.more.x > 0.0) { side = min(timeAt(cellPos(p) + E[i] * 0.5 * cell).x, 1.0); rs *= side; }
    // (a sideways pull of gravity is the same to them as ground tilted that way; but however hard it pulls, loose
    // stuff can climb no slope much steeper than it can stand: it heaps, it does not build walls)
    let lean0 = cell * dot(gi.yw, E[i]) / (G0 * clamp(gi.x, 0.35, 5.0));
    let lean = clamp(lean0, -cell * (tp + 0.8), cell * (tp + 0.8));
    let outS = slip(hs0 + lean, hsn, lay[0].x * keep[0], tp, rs, cell); let inS = slip(hsn - lean, hs0, lay[i].x * keep[i], tp, rs, cell);
    sand += inS - outS; moveSand += inS + outS;
    // snow slides on whatever is under it; once moving it keeps going on much gentler slopes (an avalanche)
    let hnn = hsn + lay[i].y;
    let ss = max(max(mob[0].y, mob[i].y), trig * 0.5);
    let ts = tanSnow(ss, gi.x);
    let rn = min((0.04 + 0.19 * ss) * PERIOD, 0.2) * side;
    let leanN = clamp(lean0, -cell * (ts + 0.8), cell * (ts + 0.8));
    let outN = slip(hn0 + leanN, hnn, lay[0].y * keep[0], ts, rn, cell); let inN = slip(hnn - leanN, hn0, lay[i].y * keep[i], ts, rn, cell);
    snow += inN - outN; moveSnow += inN + outN;
    // leaves and ash on water drift with it
    let vf = dot(drift, E[i]);
    if (vf > 0.0) { leaves -= lay[0].z * wetHere * min(vf, 0.24); ash -= lay[0].w * wetHere * min(vf, 0.24); }
    else { leaves += lay[i].z * wetHere * min(-vf, 0.24); ash += lay[i].w * wetHere * min(-vf, 0.24); }
  }
  // what falls into the portal here (the exit's cell adds exactly this, read from the same old values)
  if (keep[0] < 1.0) { sand -= lay[0].x * (1.0 - keep[0]); snow -= lay[0].y * (1.0 - keep[0]); leaves -= lay[0].z * (1.0 - keep[0]); ash -= lay[0].w * (1.0 - keep[0]); }

  // ---- what the wind carries
  // It is moved from cell to cell by what crosses each side between them: what leaves one cell is exactly what
  // the next receives, so that nothing is made or lost however the winds run together or apart. (Moving it by
  // looking back up wind lost a fifth of what a storm lifted, and made sand out of nothing where two winds met.)
  // Only the wind moves what hangs in the air; what gravity gathers travels on the ground.
  // Nothing leaves a cell that is under water (there the sand rides the water), but it may be blown in.
  let aC = textureLoad(tA, p, 0);
  let aL = textureLoad(tA, pL, 0); let aR = textureLoad(tA, pR, 0); let aD = textureLoad(tA, pD, 0); let aU = textureLoad(tA, pU, 0);
  var a = aC;
  let dryC = step(depth, 0.05);
  if (dot(aC + aL + aR + aD + aU, vec4f(1.0)) > 0.02) {
    let q0 = cellPos(p); let e = 0.5 / f32(n); let hc = 0.5 * cell;
    // the wind at the middle of each side (both cells that share a side work it out at the same spot)
    var wL = textureSampleLevel(tWind, sLin, uv - vec2f(e, 0.0), 0.0).xy; var wR = textureSampleLevel(tWind, sLin, uv + vec2f(e, 0.0), 0.0).xy;
    var wD = textureSampleLevel(tWind, sLin, uv - vec2f(0.0, e), 0.0).xy; var wU = textureSampleLevel(tWind, sLin, uv + vec2f(0.0, e), 0.0).xy;
    if (U.streams[0].w + U.streams[2].w + U.streams[4].w + U.streams[6].w > 0.0) {
      wL = powerWind(q0 - vec2f(hc, 0.0), wL).v; wR = powerWind(q0 + vec2f(hc, 0.0), wR).v;
      wD = powerWind(q0 - vec2f(0.0, hc), wD).v; wU = powerWind(q0 + vec2f(0.0, hc), wU).v;
    }
    if (U.whirls[0].w + U.whirls[1].w + U.whirls[2].w + U.whirls[3].w > 0.0) {
      wL += whirlAt(q0 - vec2f(hc, 0.0), 0.0).xy; wR += whirlAt(q0 + vec2f(hc, 0.0), 0.0).xy;
      wD += whirlAt(q0 - vec2f(0.0, hc), 0.0).xy; wU += whirlAt(q0 + vec2f(0.0, hc), 0.0).xy;
    }
    if (U.portal[0].w + U.rainAt.w + U.extra[3].w > 0.0) {
      wL += portalWind(q0 - vec2f(hc, 0.0)) + gravAir(q0 - vec2f(hc, 0.0)); wR += portalWind(q0 + vec2f(hc, 0.0)) + gravAir(q0 + vec2f(hc, 0.0));
      wD += portalWind(q0 - vec2f(0.0, hc)) + gravAir(q0 - vec2f(0.0, hc)); wU += portalWind(q0 + vec2f(0.0, hc)) + gravAir(q0 + vec2f(0.0, hc));
    }
    // no more than 0.45 of a cell a step each way, so that a cell can never send out more than it has
    // (at each side the air moves at the time there: slowed time slows what it carries)
    // (by a portal's exit the air blows out on all four sides: there each side gets less, so that the four together
    // never send out more than the cell holds; both cells of a side work its limit out at the same spot)
    var limS = vec4f(0.45);
    if (U.portal[0].w > 0.0) {
      let ex = U.portal[0].xy + U.portal[1].zw * U.a.z; let rr = max(U.portal[0].z, 0.5);
      limS -= 0.21 * vec4f(1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(hc, 0.0), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(hc, 0.0), ex) / rr),
                           1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(0.0, hc), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(0.0, hc), ex) / rr));
    }
    let lim = limS * cell / baseDt(); let k = baseDt() / cell;
    var tsd = vec4f(1.0);
    if (U.more.x > 0.0) { tsd = min(vec4f(timeAt(q0 - vec2f(hc, 0.0)).x, timeAt(q0 + vec2f(hc, 0.0)).x, timeAt(q0 - vec2f(0.0, hc)).x, timeAt(q0 + vec2f(0.0, hc)).x), vec4f(1.0)); }
    let fL0 = clamp(wL.x, -lim.x, lim.x) * tsd.x; let fR0 = clamp(wR.x, -lim.y, lim.y) * tsd.y; let fD0 = clamp(wD.y, -lim.z, lim.z) * tsd.z; let fU0 = clamp(wU.y, -lim.w, lim.w) * tsd.w;
    // (what blows along near the ground cannot climb a cliff or a butte's wall: it piles against it into a ramp;
    // only what a whirl or a lift holds high goes over. Both cells of a side see the same two heights and lofts.)
    let hC = gnd[0] + lay[0].x + lay[0].y;
    let hN = vec4f(gnd[1] + lay[1].x + lay[1].y, gnd[2] + lay[2].x + lay[2].y, gnd[3] + lay[3].x + lay[3].y, gnd[4] + lay[4].x + lay[4].y);
    let lf4 = vec4f(max(mob[0].z, mob[1].z), max(mob[0].z, mob[2].z), max(mob[0].z, mob[3].z), max(mob[0].z, mob[4].z));
    let climb = vec4f((hC - hN.x) * sign(fL0), (hN.y - hC) * sign(fR0), (hC - hN.z) * sign(fD0), (hN.w - hC) * sign(fU0));
    let over = 1.0 - smoothstep(vec4f(0.8 * cell), vec4f(1.4 * cell), climb) * (1.0 - smoothstep(vec4f(2.0), vec4f(6.0), lf4));
    let fL = fL0 * over.x; let fR = fR0 * over.y; let fD = fD0 * over.z; let fU = fU0 * over.w;
    let dryN = vec4f(step(textureLoad(tV, pL, 0).w, 0.05), step(textureLoad(tV, pR, 0).w, 0.05), step(textureLoad(tV, pD, 0).w, 0.05), step(textureLoad(tV, pU, 0).w, 0.05));
    // (at the rim of the map nothing comes in and nothing goes out: what the wind brings to the rim stays there,
    // under the wall of storm, so that a long blow does not carry the map's sand and snow away)
    // (the rim of a world's window lets it out, on into the world beyond, where it is not followed)
    let inL = select(1.0, 0.0, p.x == 0); let inR = select(1.0, 0.0, p.x == n - 1); let inD = select(1.0, 0.0, p.y == 0); let inU = select(1.0, 0.0, p.y == n - 1);
    let wo = U.world.z > 0.0;
    let exL = select(inL, 1.0, wo); let exR = select(inR, 1.0, wo); let exD = select(inD, 1.0, wo); let exU = select(inU, 1.0, wo);
    a = aC + k * (max(fL, 0.0) * aL * dryN.x * inL + max(-fR, 0.0) * aR * dryN.y * inR + max(fD, 0.0) * aD * dryN.z * inD + max(-fU, 0.0) * aU * dryN.w * inU
                - (max(-fL, 0.0) * exL + max(fR, 0.0) * exR + max(-fD, 0.0) * exD + max(fU, 0.0) * exU) * aC * dryC);
  }
  // (how high things hang, and the water that has been lifted, drift with the wind the old way: looked up a step up wind)
  let mAdv = textureSampleLevel(tM, sLin, uv - wnd.xy * dt / U.a.z / f32(n), 0.0);
  var loft = mAdv.z; var wair = mAdv.w;
  if (g0 < 0.0) { loft = min(loft + (-g0) * dt * 9.0, 24.0); } else { loft = max(loft - dt * (1.5 + 9.0 * g0), 0.0); }
  // where winds clash, what they carry is thrown up
  if (pw.up > 1.5) { loft = max(loft, min(loft + pw.up * dt * 0.8 + dt * (1.5 + 9.0 * max(g0, 0.0)), 22.0)); }
  // a whirl carries what is in its air up its column
  if (whirl.w > 0.0) { loft = max(loft, mob[0].z); loft = max(loft, min(loft + whirl.z * dt * 0.9 + dt * (1.5 + 9.0 * max(g0, 0.0)) * min(whirl.w * 3.0, 1.0), 40.0 * min(whirl.w, 1.0))); }
  let low = 1.0 - smoothstep(0.3, 1.2, loft);                    // 1 when nothing is being held up here

  let bare = step(depth, 0.01);
  let dry = 1.0 - min(s0.x * 1.15, 0.97);
  // under water the sand in transport rides the water, not the wind
  let under = step(0.05, depth);
  let vw = v0.xy; let sw = length(vw);
  let aWater = textureSampleLevel(tA, sLin, uv - vw * dt / U.a.z / f32(n), 0.0).x;
  let carried = mix(a.x, aWater + (a.x - aC.x), under);
  // sand: picked up where the wind is strong and the sand is bare, dry and not glass; dropped where it slackens
  let openSand = bare * step(snow, 0.01) * step(x0.z, 0.5) * step(v0.z, 0.02);     // (not under snow, glass or ice)
  // (the shape of the ground: the wind speeds up climbing a windward face and drops in the lee of a crest or a wall
  // for several times its height; so the windward side is scoured and the lee fills: dunes walk, drifts build)
  var uS = u;
  if (u > 6.0 || dot(aC.xyz, vec3f(1.0)) > 0.01) {
    let wd = wnd.xy / max(u, 0.1); let upw = vec2i(i32(round(-wd.x)), i32(round(-wd.y)));
    let h0s = textureLoad(tHs, p, 0).r;
    let h1 = textureLoad(tHs, clamp(p + upw, vec2i(0), m), 0).r;
    let h3 = textureLoad(tHs, clamp(p + upw * 3, vec2i(0), m), 0).r;
    let hd = textureLoad(tHs, clamp(p - upw, vec2i(0), m), 0).r;
    let hd3 = textureLoad(tHs, clamp(p - upw * 3, vec2i(0), m), 0).r;
    // (only the slope too small for the 12 m wind grid to see: the grid already speeds the air up over hills)
    let riseFine = (hd - h1) / (2.0 * cell) - (hd3 - h3) / (6.0 * cell);
    let shade = max((h1 - h0s) / cell, (h3 - h0s) / (3.0 * cell)) - 0.12;
    uS = u * clamp(1.0 + 1.3 * riseFine, 0.75, 1.35) * (1.0 - 0.8 * clamp(shade * 3.5, 0.0, 1.0));
  }
  // (what counts for picking things up: the wind, or how hard winds are clashing here; a storm digs three times as fast)
  let uLift = max(uS, pw.clash * 0.9);
  var es = min(0.2 * pow(max(uLift - 7.0, 0.0), 2.0) * (1.0 + 2.0 * smoothstep(12.0, 25.0, uLift)) * dt * openSand * dry, sand * 400.0);
  // (what grows there holds the sand down: a bloomed patch stands while the bare dune round it blows away; burn it
  // and it moves again)
  es *= 1.0 - 0.85 * smoothstep(0.15, 0.6, s0.z);
  // (a heavy load cannot stay up: it is dumped close to where it was lifted, which is what builds a bank down wind)
  var ds = carried * clamp(dt * (0.10 + 1.8 * max(0.0, 1.0 - uS / 7.0) + min(carried / 30.0, 1.5) * max(0.0, 1.0 - uS / 26.0)), 0.0, 1.0) * low;
  if (under > 0.5) {      // running water: scours above about 0.7 m/s, drops its load below about 0.4 m/s
    es = min(14.0 * pow(max(sw - 0.7, 0.0), 2.0) * dt * step(x0.z, 0.5), sand * 400.0);
    ds = carried * clamp(dt * (0.05 + 2.5 * max(0.0, 1.0 - sw / 0.4)), 0.0, 1.0);
  }
  // snow
  // (snow that has lain a while is packed by the wind: a breeze that would lift fresh snow only smokes it off the
  // crests; a storm still strips it)
  var en = min(0.3 * pow(max(uLift - 6.0, 0.0), 2.0) * dt * bare, snow * 400.0);
  en *= (1.0 - smoothstep(-1.5, 0.0, s0.y)) * (1.0 - min(s0.x * 2.0, 1.0));     // (wet snow, near melting, sticks: it does not blow)
  let dn = a.y * clamp(dt * (0.06 + 1.2 * max(0.0, 1.0 - uS / 5.0)), 0.0, 1.0) * low;
  // leaves: off the ground when dry, and torn from the crowns
  let el = min(1.5 * max(uLift - 6.5, 0.0) * dt * bare * step(s0.x, 0.6), leaves * 400.0);
  let dl = a.z * clamp(dt * (0.25 + 2.0 * max(0.0, 1.0 - u / 6.5)), 0.0, 1.0) * low;
  let torn = stripOf(x0.y, u) * 60.0;
  // the player running through loose stuff kicks it up
  let kick = falloff(distance(cellPos(p), U.foot.xy), 2.6) * clamp(U.c1.y / 6.0, 0.0, 1.0) * U.c1.x * bare;
  let kl = min(leaves * 1000.0 * 0.3, kick * 6.0); let kn = min(snow * 400.0, kick * 1.5 * step(0.02, snow)); let ks = min(sand * 400.0, kick * 0.6 * openSand * dry);
  // reversed gravity lifts what lies on top
  let lf = liftOf(g0);
  let ls = sand * lf * openSand; let ln = snow * lf * bare; let ll = leaves * lf;
  sand += (ds - es - ks) * 0.001 - ls;
  snow += (dn - en - kn) * 0.001 - ln;
  leaves += (dl - el - kl) * 0.001 - ll;
  var air = vec4f(carried - ds + es + ks + ls * 1000.0, a.y - dn + en + kn + ln * 1000.0, a.z - dl + el + kl + torn + ll * 1000.0, a.w);
  // embers: thrown up by fire, carried on, dying out
  air.w = a.w * exp(-dt * 0.4) + s0.w * (0.3 + 0.12 * u) * dt * 6.0;
  // lifted water: taken from the water under it, and let down again when the lift ends
  // (what comes down is exactly what the water stage adds to the water under it: same amount, same old values)
  wair = max(wair - mob[0].w * settleOf(mob[0].z), 0.0) + depth * lf + depth * spoutOf(cellPos(p)) + depth * clashLiftOf(cellPos(p)) + depth * splashOf(cellPos(p));

  // ---- melting, burning, ash
  snow -= meltOf(lay[0].y, s0.y);
  let rainHere = textureSampleLevel(tK, sLin, skyUV(cellPos(p)), 0.0).x + U.wind.w;
  snow += rainHere * dt * 3.0 * step(s0.y, 0.5);               // snowfall when it is cold enough
  leaves -= burnLeavesOf(lay[0].z, s0.w);
  ash += s0.w * 0.0012 * dt;
  ash += a.w * 0.00006 * dt;                                    // soot falls out of the smoke down wind
  ash -= min(ash, 0.00002 * max(u - 6.0, 0.0) * dt * bare);

  // ice broken by heavy gravity lies where it was as rubble (counted with the snow)
  if (v0.z > 0.0) { snow += shatterOf(cellPos(p), v0.z) * 1.4; }     // (rubble takes more room than the slab it was)
  // ---- the newer powers
  let qc = cellPos(p);
  if (U.more.y + U.more.z + U.more.w > 0.0) {
    // a ring of force throws up what lies loose
    let sh = shockAt(qc).z;
    let blast = clamp(sh * dt * 3.0, 0.0, 0.6);
    if (blast > 0.0) {
      let bs = sand * blast * step(x0.z, 0.5); let bn = snow * blast; let bl = leaves * blast;
      sand -= bs; snow -= bn; leaves -= bl;
      air += vec4f(bs, bn, bl, 0.0) * 1000.0;
      loft = max(loft, min(sh * 2.5, 7.0));
    }
    // bloom: soot and dead leaves go back into the soil
    let gr = growAt(qc);
    ash -= ash * min(1.0, dt * gr * 0.6); leaves -= leaves * min(1.0, dt * gr * 0.08);
    // fog over freezing ground freezes out of the air and falls as snow
    snow += fogAt(qc) * 0.004 * dt * step(s0.y, -0.5);
  }
  // ---- the space power: what lies loose at the entrance falls in, and comes out at the same place in the exit
  // (the exit's cell reads what its entrance cell gives up: the same amount, from the same old values)
  if (U.portal[0].w > 0.0) {
    let tk = portalTake(qc);
    if (tk > 0.0) { air -= aC * tk; }          // (what lay on the ground here was taken out before the slides)
    let pin = portalFrom(p); let tf = portalTake(cellPos(pin));
    if (tf > 0.0 && all(pin == clamp(pin, vec2i(0), m))) {
      // (it is thrown out into the air, a few metres up, on the wind the hole blows: it lands spread round the exit;
      // right in the middle, where that wind is still, it is let down at once rather than piling up in the air)
      let lf2 = textureLoad(tL, pin, 0);
      air += (vec4f(lf2.xyz, 0.0) * 1000.0 + textureLoad(tA, pin, 0)) * tf; ash += lf2.w * tf;
      let dx = distance(qc, U.portal[0].xy + U.portal[1].zw * U.a.z) / max(U.portal[0].z, 0.5);
      loft = max(loft, 4.0 * smoothstep(0.15, 0.5, dx));
    }
  }
  // ---- rewind: sand, snow and what lay on the ground go back to how they were; what hung in the air is gone
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2); let l0 = textureLoad(tL0, p, 0);
    sand = mix(sand, l0.x, k); snow = mix(snow, l0.y, k); leaves *= 1.0 - k; ash *= 1.0 - k; air *= 1.0 - k; wair *= 1.0 - k; loft *= 1.0 - k;
  }
  // ---- the black hole swallows what lies near it, and what hangs in the air there
  let eaten = swallowOf(qc);
  if (eaten > 0.0) { sand *= 1.0 - eaten; snow *= 1.0 - eaten; leaves *= 1.0 - eaten; ash *= 1.0 - eaten; air *= 1.0 - eaten; wair *= 1.0 - eaten; }
  // ---- more than twenty metres hanging over one cell cannot stay up (and would not fit the 16-bit store): it comes down
  let spill = max(air.xyz - vec3f(20000.0), vec3f(0.0));
  air = vec4f(air.xyz - spill, air.w); sand += spill.x * 0.001; snow += spill.y * 0.001; leaves += spill.z * 0.001;
  sand = finiteOr(sand, lay[0].x); snow = finiteOr(snow, lay[0].y); leaves = finiteOr(leaves, lay[0].z); ash = finiteOr(ash, lay[0].w);
  air = vec4f(finiteOr(air.x, 0.0), finiteOr(air.y, 0.0), finiteOr(air.z, 0.0), finiteOr(air.w, 0.0));
  let slideS = max(mob[0].x * exp(-dt * 2.2), clamp(moveSand / 0.006, 0.0, 1.0));
  // (snow that is running throws up a cloud of powder: an avalanche smokes)
  let powder = min(max(snow, 0.0), moveSnow * 0.02 * step(0.3, mob[0].y));     // (a small share of the snow: the cloud is mostly air)
  if (powder > 0.0) { snow -= powder; air.y += powder * 1000.0; loft = max(loft, 3.0); }
  let slideN = max(mob[0].y * exp(-dt * 1.2), clamp(moveSnow / 0.004, 0.0, 1.0));
  // stored as 16-bit floats, rounded at random so that small changes are not lost (see dither16)
  let stored = vec4f(dither16(sand, cellRand(p, 1u)), dither16(snow, cellRand(p, 2u)), dither16(leaves, cellRand(p, 3u)), max(ash, 0.0));
  textureStore(oL, p, stored);
  // (what is in the air is stored as 16-bit floats too, rounded at random: a dune's worth hanging over one cell
  // would otherwise lose every small amount added to it)
  let airS = max(air, vec4f(0.0));
  textureStore(oA, p, vec4f(dither16(airS.x, cellRand(p, 4u)), dither16(airS.y, cellRand(p, 5u)), dither16(airS.z, cellRand(p, 6u)), airS.w));
  textureStore(oM, p, vec4f(slideS, slideN, loft, max(wair, 0.0)));
  // the solid surface everything else stands on, flows over and is drawn from
  textureStore(oH, p, vec4f(gnd[0] + stored.x + stored.y + v0.z, 0.0, 0.0, 0.0));
}
`
);
var GROUND = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tK : texture_2d<f32>;
@group(1) @binding(8) var tGround0 : texture_2d<f32>;   // the ground as the map was built
@group(1) @binding(9) var tE : texture_2d<f32>;         // marks: cracked 0..1, pressed down (m), flattened 0..1
@group(1) @binding(10) var tOrig : texture_2d<f32>;     // as the map was built: fuel, crowns, flowers, grass (what bloom and rewind bring back)
@group(1) @binding(11) var tM : texture_2d<f32>;        // how high what is in the air hangs (embers light only where they come down)
@group(1) @binding(12) var tKind : texture_2d<f32>;     // b: how damp the water under it keeps the ground (it never dries below that)
@group(1) @binding(13) var tSh : texture_2d<f32>;       // the land's shadow: y how far the top that shades a spot stands above it
@group(1) @binding(14) var sLin : sampler;
@group(1) @binding(15) var oS : texture_storage_2d<rgba16float, write>;
@group(1) @binding(16) var oX : texture_storage_2d<rgba16float, write>;
@group(1) @binding(17) var oG : texture_storage_2d<r32float, write>;      // the ground as it is now
@group(1) @binding(18) var oE : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH_T}
  let s0 = textureLoad(tS, p, 0);
  let sn = array<vec4f, 4>(textureLoad(tS, pL, 0), textureLoad(tS, pR, 0), textureLoad(tS, pD, 0), textureLoad(tS, pU, 0));
  let E = array<vec2f, 4>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  let PN = array<vec2i, 4>(pL, pR, pD, pU);
  let x0 = textureLoad(tX, p, 0);
  let l0 = textureLoad(tL, p, 0);
  let v0 = textureLoad(tV, p, 0);            // water here: velocity x, z, ice, depth
  let a0 = textureLoad(tA, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let q = cellPos(p);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let wnd = vec4f(powerWind(q, wF.xy).v + whirlAt(q, 1.0).xy + portalWind(q) + gravAir(q), wF.z, wF.w);
  let u = length(wnd.xy);
  // wind feeds a fire: fanned, it catches faster, burns hotter and eats its fuel sooner
  let fan = clamp(u / 14.0, 0.0, 2.0);
  let h0 = textureLoad(tH, p, 0).r;

  var wet = s0.x; var T = s0.y; var fuel = s0.z; var fire = s0.w;
  var char = x0.x; var canopy = x0.y; var glass = x0.z;
  let underWater = step(0.012, v0.w);
  let snowy = step(0.02, l0.y);
  let covered = max(underWater, snowy);

  // ---- heat: spreads a little by itself, much more from burning neighbours down the wind and up the slope
  let Tamb = max(U.b.y - U.b.z * max(h0, 0.0), -40.0);          // (no colder than -40 on the highest peaks of a world)
  let hN4 = vec4f(textureLoad(tH, pL, 0).r, textureLoad(tH, pR, 0).r, textureLoad(tH, pD, 0).r, textureLoad(tH, pU, 0).r);
  var heatIn = 0.0; var lap = 0.0;
  for (var i = 0; i < 4; i++) {
    lap += sn[i].y - T;
    let toMe = -E[i];
    let hn = hN4[i];
    let climb = max((h0 - hn) / cell, 0.0);
    heatIn += sn[i].w * (140.0 + 16.0 * max(dot(toMe, wnd.xy), 0.0) + 160.0 * climb);
  }
  // (fuel and damp differ from spot to spot, so a front runs on ragged, not as a diamond with straight edges; and
  // beside a front the corners catch too)
  heatIn *= 0.6 + 0.8 * hash21(vec2f(p) * 0.618 + 17.0);
  if (T > Tamb + 15.0) {
    heatIn += 45.0 * (textureLoad(tS, clamp(p + vec2i(-1, -1), vec2i(0), m), 0).w + textureLoad(tS, clamp(p + vec2i(1, -1), vec2i(0), m), 0).w
                    + textureLoad(tS, clamp(p + vec2i(-1, 1), vec2i(0), m), 0).w + textureLoad(tS, clamp(p + vec2i(1, 1), vec2i(0), m), 0).w);
  }
  // flames only get so hot: the nearer the ground is to flame heat, the less a fire next door adds
  let room = clamp(1.0 - T / (950.0 + 280.0 * min(fan, 1.25)), 0.0, 1.0);
  T += lap * 0.0015 * PERIOD + heatIn * dt * room;
  // ---- fire
  let litter = min(l0.z * 8.0, 1.0);
  let burnable = (fuel + litter + canopy * smoothstep(0.4, 0.8, fire)) * (1.0 - covered);
  let Tign = 280.0 + 600.0 * wet;
  if (T > Tign && burnable > 0.01) { fire += dt * 1.3 * (1.0 + 0.9 * fan) * (1.0 - fire) * min(burnable * 4.0, 1.0); }
  // (a hard wind blows a small flame out, but only makes a big one roar)
  fire -= dt * fire * (0.3 + 2.5 * step(burnable, 0.01) + 8.0 * covered + 3.0 * wet * wet + 0.25 * max(u - 22.0, 0.0) * (1.0 - smoothstep(0.2, 0.55, fire)));
  fire = clamp(fire, 0.0, 1.0);
  fuel = max(fuel - dt * 0.055 * (1.0 + 0.6 * fan) * fire, 0.0);
  canopy = max(canopy - dt * 0.18 * fire * smoothstep(0.4, 0.8, fire) - stripOf(canopy, u), 0.0);
  char = min(char + dt * fire * 0.3, 1.0);
  T += dt * fire * 220.0 * (1.0 + 0.5 * fan) * room;
  // burnt ground greens again over some minutes, faster where it is damp; the char weathers away as it does
  if (char > 0.02 && fire < 0.01 && T < Tamb + 20.0) {
    let o = textureLoad(tOrig, p, 0);
    fuel = min(fuel + max(o.x - fuel, 0.0) * dt / 240.0 * (0.4 + 0.6 * wet), max(o.x, fuel));
    char = max(char - dt / 600.0 * smoothstep(0.3, 0.8, fuel / max(o.x, 0.05)), 0.0);
  }
  // embers that come down on dry fuel start new fires
  T += a0.w * dt * 55.0 * (1.0 - wet) * min(fuel + litter, 1.0) * (1.0 - covered) * room * (1.0 - smoothstep(1.0, 6.0, textureLoad(tM, p, 0).z));
  // the fire power
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 2.0) { let f = areaOf(strokeDist(b, q), b.p.z); T += b.d.z * dt * f; char = min(char + f * dt * 0.00012 * b.d.z * (1.0 - covered), 1.0); }
    // the ice power: deep cold over its area, and no fire lives in it
    // (how cold, by how much of the power is used: a touch of it is a frost; all of it, the deepest cold there is)
    if (b.p.w == 5.0) { let f = areaOf(strokeDist(b, q), b.p.z * 1.25); let k = clamp(b.d.w, 0.0, 1.0); T = min(T, mix(T, mix(-4.0, -45.0, k), f * (1.0 - exp(-dt * (1.5 + 3.5 * k))))); fire = max(fire - fire * f * dt * (1.0 + 5.0 * k), 0.0); }
  }
  // the sun warms what it falls on, most on slopes that face it; the land's shadow, cloud and snow keep it cool
  let nrm = normalize(vec3f((hN4.x - hN4.y) / (2.0 * cell), 1.0, (hN4.z - hN4.w) / (2.0 * cell)));
  let sunOn = max(dot(nrm, normalize(U.sun.xyz)), 0.0) * (1.0 - smoothstep(0.3, 1.5, textureSampleLevel(tSh, sLin, uv, 0.0).y))
            * textureSampleLevel(tK, sLin, skyUV(q), 0.0).y;
  let Tsun = Tamb - 1.5 + 16.0 * sunOn * mix(0.8 - 0.4 * wet, 0.15, max(snowy, step(0.02, v0.z))) * (1.0 - 0.7 * underWater);
  // cooling toward the air (water keeps its heat far longer); water boils off heat, snow soaks it up while it melts
  T += (Tsun - T) * (1.0 - exp(-dt * (0.25 + 0.01 * u) * (1.0 - 0.9 * underWater)));
  // (a spring's water comes out of the ground at about four degrees, whatever the air)
  for (var i = 0; i < 4; i++) { let sp = U.sources[i]; if (sp.w > 0.0) { T = max(T, 4.0 * falloff(distance(q, sp.xy), sp.w * 1.5)); } }
  if (underWater > 0.5 && T > 100.0) { T -= (T - 100.0) * min(dt * 6.0, 1.0); }
  if (snowy > 0.5 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  if (v0.z > 0.02 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  // ---- the newer powers
  let newer = U.more.x + U.more.y + U.more.z + U.more.w + U.portal[0].w;
  var shock = 0.0; var grow = 0.0; var fogHere = 0.0;
  if (newer > 0.0) {
    // a bolt of lightning: a few thousand degrees for a moment (it sets alight, fuses sand to glass, boils water)
    let st = strikeAt(q);
    T += st * 26000.0 * dt; char = min(char + st * dt * 3.0 * (1.0 - covered), 1.0);
    if (st > 0.0) {
      fire = max(fire, min(st, 1.0) * smoothstep(0.1, 0.4, canopy) * (1.0 - covered));
      canopy = max(canopy - canopy * min(st * dt * 3.0, 1.0), 0.0);
    }
    shock = shockAt(q).z; grow = growAt(q); fogHere = fogAt(q);
    // a ring of force blows a small fire out (a big one it only fans), and strips leaves from the crowns
    fire = max(fire - fire * shock * dt * 7.0 * (1.0 - smoothstep(0.5, 0.9, fire)), 0.0);
    canopy = max(canopy - canopy * min(shock * dt * 5.0, 1.0), 0.0);
    // fog: everything it lies on is damp and cool, and fires gutter in it
    wet += (1.0 - wet) * fogHere * dt * 0.35;
    T = mix(T, min(T, Tamb - 3.0), fogHere * min(1.0, dt * 0.3));
    fire = max(fire - fire * fogHere * dt * 1.2, 0.0);
    // bloom: what grew here grows back, the crowns of burnt trees too, and char and soot weather away; the soil is
    // made rich (fuel: grass and flowers), wherever it is not under water or ice
    if (grow > 0.0) {
      let orig = textureLoad(tOrig, p, 0);
      let soil = (1.0 - underWater) * (1.0 - step(0.05, v0.z));
      let thrive = (0.6 + 0.8 * wet) * smoothstep(-8.0, 2.0, T) * (1.0 - smoothstep(50.0, 90.0, T)) * (1.0 - smoothstep(0.02, 0.1, fire));
      fuel = max(fuel, mix(fuel, max(orig.x, 0.7 * soil), min(1.0, dt * grow * 1.2 * thrive)));
      canopy = max(canopy, mix(canopy, orig.y, min(1.0, dt * grow * 0.7) * (1.0 - step(0.1, fire))));
      char = char * (1.0 - min(1.0, dt * grow * 0.9));
      wet = min(wet + grow * dt * 0.06, 1.0);
    }
    // the space power: heat and wet come through a portal (a fire by the entrance sets the exit's side alight)
    if (U.portal[0].w > 0.0) {
      let pin = portalFrom(p); let k = portalIn(cellPos(pin));
      if (k > 0.0) { let sf = textureLoad(tS, clamp(pin, vec2i(0), m), 0); T = mix(T, sf.y, 0.5 * k); wet = max(wet, sf.x * k); }
      // (and the other way: what is at the way out is felt at the way in)
      let kin = portalIn(q); let pout = p + vec2i(i32(U.portal[1].z), i32(U.portal[1].w));
      if (kin > 0.0) { let sx = textureLoad(tS, clamp(pout, vec2i(0), m), 0); T = mix(T, sx.y, 0.5 * kin); }
    }
  }
  T = clamp(T, -60.0, 1600.0);
  // sand that gets hot enough while dry fuses to glass
  if (T > 1000.0 && l0.x > 0.05 && wet < 0.25) { glass = min(glass + dt * (T - 1000.0) * 0.006, 1.0); }

  // ---- wetness: soaked under water and by rain or melt, dried by air, wind and heat
  wet += (1.0 - wet) * underWater * min(dt * 4.0, 1.0);
  let sky = textureSampleLevel(tK, sLin, skyUV(q), 0.0);
  wet += ((sky.x + U.wind.w) * 400.0 + meltOf(l0.y, s0.y) * 40.0) * dt * (1.0 - wet);
  wet -= wet * dt * (0.004 + 0.0006 * max(T, 0.0) + 0.0004 * u) * (1.0 - underWater) * mix(1.0, 0.25, smoothstep(0.1, 0.4, l0.x));
  wet -= dt * 0.00008 * max(T - 80.0, 0.0);
  // (where the water lies close under the ground, it stays damp however dry the air: an oasis's rim, a pond's
  // shore, a wet swale; strong heat still bakes it dry)
  wet = max(wet, textureLoad(tKind, p, 0).b * (1.0 - smoothstep(60.0, 160.0, T)));
  wet = clamp(wet, 0.0, 1.0);
  // grip on loose sand: damp sand stands, sand under water slumps, glass is solid
  // (roots hold it too: ground that grows something stands steeper)
  var hold = min(wet * (1.0 - underWater) + 0.5 * smoothstep(0.2, 0.7, fuel) * (1.0 - underWater), 1.0) + glass * 4.0;

  // ---- gravity made heavy bears down. Soft ground is pressed into a hollow, deeper the harder and longer it is
  // pressed; hard ground gives less and cracks; whatever grows there is flattened. All of it stays.
  // (Read from the power itself, not from the gravity field: that is too coarse for a small crater.)
  let hv = heavyAt(q); let heavy = hv.x;
  let e0 = textureLoad(tE, p, 0);
  let press = max(heavy - 0.6, 0.0);
  let soft = clamp(0.3 + l0.x * 1.2 + l0.y * 2.0, 0.3, 1.0);
  // (the second mark is how far down the ground has gone; where it was pushed up round a hollow, it is below nought)
  var down = e0.y;
  if (press > 0.0) { down = max(down, min(press * soft, down + dt * press * 1.3)); }
  else if (hv.y > 0.3 && down <= 0.02) { down = min(down, max(-hv.y * 0.3 * soft, down - dt * hv.y * 0.5)); }
  // glass breaks under the weight and is sand again (and in a ring of force)
  let broke = min(glass, dt * (max(heavy - 0.8, 0.0) * 1.6 + shock * 6.0));
  glass -= broke; hold = min(wet * (1.0 - underWater) + 0.5 * smoothstep(0.2, 0.7, fuel) * (1.0 - underWater), 1.0) + glass * 4.0;
  // the lift heaves the ground a little (and cracks it), and pulls what grows there out by the roots
  let lt = lightAt(q);
  if (lt.x > 0.0 && down > -lt.y) { down = max(-lt.y, down - dt * lt.x * 1.0); }
  var crack = min(e0.x + dt * (press * 0.5 * (1.25 - soft) + hv.y * 0.2 + lt.x * 0.12 + shock * 0.3) + broke, 1.0);
  // (the third mark: up to 0.45, loosened by a lift: small plants come out of the ground, trees stand; beyond a
  // half, flattened by heavy gravity: trees fall too)
  // (a quake at full strength, a ring of force, a meteor's strike and a chasm opening under them fell trees too)
  var flat = min(e0.z + dt * (max(heavy - 1.0, 0.0) * 0.9 + shock * 12.0), 1.0);
  if (lt.x > 0.0) { flat = max(flat, min(e0.z + dt * lt.x * 0.35, 0.45)); }
  canopy = min(canopy, 1.0 - 0.9 * smoothstep(0.5, 1.0, flat));
  // pressed flat, a fire has no air: it gutters out
  fire = max(fire - dt * fire * heavy * 1.5, 0.0);

  // the black hole: what grows in its reach is torn out (first near it, then further off) and what burns is put out;
  // under it the ground itself goes, deeper the longer it lasts: a wide hole is what it leaves
  var taken = e0.w;
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let dh = distance(q, bh.xy); let k = clamp(1.0 - dh / bh.z, 0.0, 1.0);
    let rip = bh.w * k * dt * 1.1;
    taken = min(taken + rip, 1.0);
    canopy = max(canopy - rip, 0.0); fuel = max(fuel - rip * 0.7, 0.0); fire = max(fire - rip * 2.0, 0.0);
    let bowl = 1.0 - smoothstep(0.0, 0.55, dh / bh.z);
    down = max(down, U.extra[1].w * bowl * bowl * U.extra[1].z);
  }
  // growth stands flattened plants up again and brings back trees the black hole tore out; cracks close over
  if (grow > 0.0) { let k = min(1.0, dt * grow * 0.8); flat *= 1.0 - k; taken *= 1.0 - k * 0.6; crack *= 1.0 - k * 0.4; }
  // ---- the ground pressed down or heaved up changes only so fast against its neighbours: no shaft one cell wide,
  // no spike (only what changed this step is held back, so this cannot swing to and fro)
  if (down != e0.y) {
    let eN = vec4f(textureLoad(tE, pL, 0).y, textureLoad(tE, pR, 0).y, textureLoad(tE, pD, 0).y, textureLoad(tE, pU, 0).y);
    let stepMax = 1.2 * cell;
    down = clamp(down, min(e0.y, max(max(eN.x, eN.y), max(eN.z, eN.w)) - stepMax), max(e0.y, min(min(eN.x, eN.y), min(eN.z, eN.w)) + stepMax));
  }
  down = finiteOr(down, e0.y);
  // ---- rewind: the spot goes back to how it was when the map was made (cracks close, hollows and domes level, burnt
  // trees stand again, char and glass are gone, the fire is out, the ground's heat is the air's)
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2); let orig = textureLoad(tOrig, p, 0);
    crack *= 1.0 - k; down *= 1.0 - k; flat *= 1.0 - k; taken *= 1.0 - k;
    fire *= 1.0 - k; char *= 1.0 - k; glass *= 1.0 - k; T = mix(T, Tamb, k);
    fuel = mix(fuel, orig.x, k); canopy = mix(canopy, orig.y, k);
  }
  textureStore(oS, p, vec4f(clamp(wet, 0.0, 1.0), T, fuel, fire));
  textureStore(oX, p, vec4f(char, canopy, glass, hold));
  // (lava set hard is rock: it is part of the ground now)
  textureStore(oG, p, vec4f(textureLoad(tGround0, p, 0).r - down, 0.0, 0.0, 0.0));
  textureStore(oE, p, vec4f(crack, down, flat, taken));
}
`
);
var WIND2 = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tWind : texture_2d<f32>;
@group(1) @binding(1) var tH : texture_2d<f32>;
@group(1) @binding(2) var tS : texture_2d<f32>;
@group(1) @binding(3) var tX : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var oWind : texture_storage_2d<rgba16float, write>;

const C2 = 2500.0;      // square of the speed at which pressure evens out (m2/s2)
fn heightAt(q : vec2f) -> f32 {      // solid surface at a map position (nearest cell)
  let n = i32(U.a.w);
  let c = clamp(vec2i(q / U.a.z), vec2i(0), vec2i(n - 1));
  return textureLoad(tH, c, 0).r;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let nw = i32(textureDimensions(tWind).x); let p = vec2i(id.xy);
  if (p.x >= nw || p.y >= nw) { return; }
  let m = vec2i(nw - 1);
  let dt = stepDt(); let size = U.a.z * U.a.w; let cw = size / f32(nw);
  let uv = (vec2f(p) + 0.5) / f32(nw);
  let q = uv * size;
  let c0 = textureLoad(tWind, p, 0);
  let cL = textureLoad(tWind, max(p + vec2i(-1, 0), vec2i(0)), 0); let cR = textureLoad(tWind, min(p + vec2i(1, 0), m), 0);
  let cD = textureLoad(tWind, max(p + vec2i(0, -1), vec2i(0)), 0); let cU = textureLoad(tWind, min(p + vec2i(0, 1), m), 0);
  // carried along by itself
  let adv = textureSampleLevel(tWind, sLin, uv - c0.xy * dt / size, 0.0);
  var v = adv.xy;
  // pressure keeps air from piling up: it pushes out of crowded cells, and the push spreads at speed sqrt(C2)
  // (the push may cross no more than half a cell in one step, or it would feed on itself: on a small map, or when
  // this stage takes its turn only every 2nd or 4th frame, it is slowed to that)
  let c2 = min(C2, 0.25 * cw * cw / (dt * dt));
  let div = (cR.x - cL.x + cU.y - cD.y) / (2.0 * cw);
  v -= dt * vec2f(cR.z - cL.z, cU.z - cD.z) / (2.0 * cw);
  var pr = (adv.z * 0.6 + 0.1 * (cL.z + cR.z + cD.z + cU.z)) * pow(0.985, PERIOD) - dt * c2 * div;
  v = mix(v, 0.25 * (cL.xy + cR.xy + cD.xy + cU.xy), 1.0 - pow(0.96, PERIOD));

  // the prevailing wind with gusts that travel along it
  let base = U.wind.xy;
  let bl = max(length(base), 0.01); let bd = base / bl;
  let gq = (q - U.drift.zw * 0.8) / 170.0;
  let gust = 1.0 + U.wind.z * (vnoise(gq) * 1.4 + vnoise(gq * 2.7 + 9.0) * 0.6 - 1.0);
  // the land: faster up the windward side and over the crest, slack in the lee
  let h0 = heightAt(q);
  let dv = v + bd * 0.5; let dirNow = dv / max(length(dv), 1e-3);
  let hUp1 = heightAt(q - dirNow * cw * 1.5); let hUp2 = heightAt(q - dirNow * cw * 4.0); let hUp3 = heightAt(q - dirNow * cw * 9.0);
  let hDn = heightAt(q + dirNow * cw * 1.5);
  let rise = (hDn - hUp1) / (3.0 * cw);                               // > 0 going uphill
  let shade = max(max((hUp1 - h0) / (1.5 * cw), (hUp2 - h0) / (4.0 * cw)), (hUp3 - h0) / (9.0 * cw)) - 0.10;
  let lee = clamp(shade * 3.5, 0.0, 1.0);
  // (air goes round high steep ground rather than over it, and is led along a valley by its walls: where the land
  // rises steeply across its way, the part of its way that runs uphill is turned aside)
  let perp = vec2f(-dirNow.y, dirNow.x);
  let grad = dirNow * rise + perp * (heightAt(q + perp * cw * 1.5) - heightAt(q - perp * cw * 1.5)) / (3.0 * cw);
  let gl = length(grad); var wd = bd;
  if (gl > 0.25) { let gn = grad / gl; let t = bd - gn * max(dot(bd, gn), 0.0) * smoothstep(0.25, 0.8, gl); wd = t / max(length(t), 1e-3); }
  // (faster up a hillside and over its crest, but against a cliff it stalls: it does not race up the face)
  let riseW = dot(wd, grad);
  let speedup = clamp(1.0 + 2.0 * riseW - 3.5 * max(riseW - 0.4, 0.0), 0.45, 1.6);
  let want = wd * bl * gust * speedup * (1.0 - 0.88 * lee);
  v += (want - v) * (1.0 - exp(-dt / 2.5));
  // trees slow the air
  let canopy = textureSampleLevel(tX, sLin, uv, 0.0).y;
  v *= exp(-dt * 0.9 * canopy);
  // fire: hot air rises and the air around is drawn in
  let Tc = textureSampleLevel(tS, sLin, uv, 0.0).y;
  let e = 1.0 / f32(nw);
  let gT = vec2f(textureSampleLevel(tS, sLin, uv + vec2f(e, 0.0), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(e, 0.0), 0.0).y,
                 textureSampleLevel(tS, sLin, uv + vec2f(0.0, e), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(0.0, e), 0.0).y);
  v += clamp(gT, vec2f(-600.0), vec2f(600.0)) * 0.02 * dt;
  var up = mix(adv.w, clamp((Tc - 60.0) * 0.02, 0.0, 14.0), 0.2);

  // the wind a power drives: the grid is brought to it over a moment (so that it carries on down wind, pushes the
  // clouds and dies away afterwards), with the same joining of overlapping streams as everywhere else
  let pw = powerWind(q, v);
  v = mix(v, pw.v, 1.0 - exp(-dt * 3.5));
  up += pw.up * dt * 3.0;
  // whirls: their turning air is worked out directly wherever it is needed (whirlAt); the grid only carries the
  // rising air over them (for smoke and cloud) and the air drawn in from further off
  for (var i = 0; i < 4; i++) {
    let w = U.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = q - w.xy; let d = length(r);
    up += w.w * 0.3 * areaOf(d, max(w.z, cw)) * dt;
    v -= r / max(d, 1.0) * w.w * 0.25 * areaOf(d, w.z * 2.5) * (1.0 - areaOf(d, w.z)) * (1.0 - exp(-dt * 2.0));
  }
  let sp = length(v); if (sp > 70.0) { v *= 70.0 / sp; }
  textureStore(oWind, p, vec4f(v, clamp(pr, -4000.0, 4000.0), up));
}
`
);
var GRAVITY2 = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tGrav : texture_2d<f32>;
@group(1) @binding(1) var oGrav : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let ng = i32(textureDimensions(tGrav).x); let p = vec2i(id.xy);
  if (p.x >= ng || p.y >= ng) { return; }
  let size = U.a.z * U.a.w;
  let q = (vec2f(p) + 0.5) / f32(ng) * size;
  let want = gravityWant(q);
  let prev = textureLoad(tGrav, p, 0);
  textureStore(oGrav, p, mix(prev, want, 1.0 - exp(-stepDt() * 7.0)));
}
`
);
var PROBE = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tL : texture_2d<f32>;
@group(1) @binding(4) var tS : texture_2d<f32>;
@group(1) @binding(5) var tM : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tA : texture_2d<f32>;
@group(1) @binding(9) var tK : texture_2d<f32>;
@group(1) @binding(10) var sLin : sampler;
@group(1) @binding(11) var<storage, read_write> outBuf : array<vec4f, 16>;
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(1) fn main() {
  let size = U.a.z * U.a.w;
  for (var i = 0; i < 3; i++) {
    let q = U.probes[i].xy; let uv = q / size;
    let solid = bil(tH, q).r; let depth = bil(tD, q).r;
    let l = textureSampleLevel(tL, sLin, uv, 0.0); let v = textureSampleLevel(tV, sLin, uv, 0.0);
    let s = textureSampleLevel(tS, sLin, uv, 0.0); let mm = textureSampleLevel(tM, sLin, uv, 0.0);
    let wh = whirlAt(q, 1.0);
    let wF = textureSampleLevel(tWind, sLin, uv, 0.0); let pw = powerWind(q, wF.xy);
    let wnd = vec4f(pw.v + wh.xy, wF.z, wF.w); let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
    outBuf[i * 4] = vec4f(solid, depth, v.z, s.y);
    outBuf[i * 4 + 1] = vec4f(wnd.x, wnd.y, gr.x, s.x);
    outBuf[i * 4 + 2] = vec4f(gr.y, gr.z + (wh.z + pw.up) * 1.4, gr.w, s.w);
    outBuf[i * 4 + 3] = vec4f(l.x, l.y, l.z, mm.z);
  }
  // The last place is used differently: it is the player's surroundings added up, for the sound.
  //   fire near, running water near, sliding sand and snow near, sand and snow in the air near | rain here, boiling near, -, -
  let c = U.probes[0].xy;
  var fire = 0.0; var water = 0.0; var slide = 0.0; var storm = 0.0; var boil = 0.0;
  for (var j = 0; j < 8; j++) { for (var i = 0; i < 8; i++) {
    let off = (vec2f(f32(i), f32(j)) - 3.5) * 9.0;
    let q = c + off; let uv = q / size;
    let near = 1.0 / (1.0 + dot(off, off) / 220.0);
    let s = textureSampleLevel(tS, sLin, uv, 0.0); let mm = textureSampleLevel(tM, sLin, uv, 0.0); let a = textureSampleLevel(tA, sLin, uv, 0.0);
    let w = textureSampleLevel(tV, sLin, uv, 0.0);
    fire += s.w * near; slide += (mm.x + mm.y) * near; storm += (a.x + a.y) * near;
    water += length(w.xy) * step(0.03, w.w) * near;
    boil += step(100.0, s.y) * step(0.01, w.w) * near;
  } }
  outBuf[12] = vec4f(fire, water, slide, storm) / 8.0;
  outBuf[13] = vec4f(textureSampleLevel(tK, sLin, skyUV(c), 0.0).x + U.wind.w, boil / 8.0, 0.0, 0.0);
  outBuf[14] = vec4f(textureSampleLevel(tV, sLin, U.probes[0].xy / size, 0.0).xy, shockAt(U.probes[0].xy).xy);
}
`
);
var PARTICLE_STRUCT = (
  /* wgsl */
  `
struct Particle { pos : vec3f, life : f32, vel : vec3f, kind : f32 }
// How big a particle of each kind is: half-size in metres, the fewest pixels it may be drawn at, and the most,
// as a share of the picture's height. Drawing and counting both use this, so they cannot disagree.
// The cap on size is what keeps a puff near the eye from covering the whole picture.
struct Look { size : vec2f, minPx : f32, maxFrac : f32 }
fn particleLook(kind : i32, life : f32) -> Look {
  switch kind {
    case 1 { return Look(vec2f(0.035), 1.6, 0.010); }
    case 2 { return Look(vec2f(0.035), 1.4, 0.010); }
    case 3 { return Look(vec2f(0.10, 0.14), 2.5, 0.03); }
    case 4 { return Look(vec2f(0.018, 0.40), 1.2, 0.05); }
    case 5 { return Look(vec2f(0.05), 1.6, 0.012); }
    case 6 { return Look(vec2f(0.20), 1.6, 0.05); }
    case 7 { return Look(vec2f(0.24), 1.6, 0.03); }
    case 8 { return Look(vec2f(0.10 + life * 0.26), 1.5, 0.02); }
    case 9 { return Look(vec2f(clamp(4.6 - life * 0.65, 1.0, 4.6)), 1.6, 0.11); }
    case 11 { return Look(vec2f(0.07, 0.10), 2.4, 0.022); }
    case 12 { return Look(vec2f(0.035), 1.6, 0.008); }
    case 13 { return Look(vec2f(0.11), 2.0, 0.02); }
    case 14 { return Look(vec2f(0.13), 1.6, 0.03); }
    case 15 { return Look(vec2f(0.022, 0.20), 1.4, 0.03); }
    default { return Look(vec2f(clamp(3.4 - life * 0.7, 0.8, 3.4)), 1.6, 0.10); }
  }
}
`
);
var PARTICLES = (
  /* wgsl */
  `
${SIM_COMMON}
${FLORA}
${PARTICLE_STRUCT}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tA : texture_2d<f32>;
@group(1) @binding(5) var tM : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tK : texture_2d<f32>;
@group(1) @binding(9) var tX : texture_2d<f32>;
@group(1) @binding(10) var tB : texture_2d<f32>;          // flowers: how thickly, petals left, scorched, frosted
@group(1) @binding(11) var tKind : texture_2d<f32>;       // which kind of flower grows where (from the map)
@group(1) @binding(12) var tGr : texture_2d<f32>;         // grass: how tall it stands (a hard wind mows it: the blades fly)
@group(1) @binding(13) var sLin : sampler;
@group(1) @binding(14) var<storage, read_write> parts : array<Particle>;
@group(1) @binding(15) var<storage, read_write> census : array<atomic<u32>, 32>;     // per kind: how many in view; share of the picture covered x 65536

fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// x: height of the top surface (ground, sand, snow, ice, water), y: water depth, zw: water velocity
fn surface(q : vec2f) -> vec4f {
  let depth = bil(tD, q).r;
  return vec4f(bil(tH, q).r + depth, depth, textureSampleLevel(tV, sLin, q / (U.a.z * U.a.w), 0.0).xy);
}

// A whirl as a particle feels it: drawn to the wall of a funnel (narrow at the ground, widening with height),
// carried round it, and up. q: where it is on the map; hag: how high above the ground.
// Returns its velocity sideways (x, z), upward, and how far inside the whirl it is.
fn funnel(q : vec2f, hag : f32) -> vec4f {
  var o = vec4f(0.0);
  if (U.extra[3].y <= 0.0) { return o; }
  for (var i = 0; i < 4; i++) {
    let w = U.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = q - w.xy; let d = length(r); let R = w.z;
    let f = areaOf(d, R * 1.15);
    if (f <= 0.0) { continue; }
    let t = clamp(hag / clamp(R * 2.6, 16.0, 260.0), 0.0, 1.2);
    let ring = R * 0.33 * (0.5 + 2.1 * t);
    let rn = r / max(d, 0.2);
    let round = w.w * min(d / max(ring, 0.3), ring / max(d, 0.3));
    let inout = clamp((ring - d) * 3.0, -w.w * 0.7, w.w * 0.7);
    let rise = w.w * 0.42 * (1.0 - 0.75 * smoothstep(0.7, 1.15, t));
    o += vec4f((vec2f(-rn.y, rn.x) * round + rn * inout) * f, rise * f, f);
  }
  return o;
}

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u) {
  let i = id.x;
  if (i >= arrayLength(&parts)) { return; }
  var pt = parts[i];
  var seed = pcg(i * 9781u + u32(U.b.w) * 6271u + 17u);
  let dt = stepDt(); let size = U.a.z * U.a.w; let cam = U.cam.xyz; let time = U.a.y;

  if (pt.life <= 0.0) {
    // ---- may be born: look at one random spot
    seed = pcg(seed); let r1 = f32(seed) / 4294967296.0; seed = pcg(seed); let r2 = f32(seed) / 4294967296.0;
    seed = pcg(seed); let r3 = f32(seed) / 4294967296.0; seed = pcg(seed); let r4 = f32(seed) / 4294967296.0;
    seed = pcg(seed); let r5 = f32(seed) / 4294967296.0; seed = pcg(seed); let r6 = f32(seed) / 4294967296.0;
    let nearby = r6 < 0.35;                                   // some look close to the eye, the rest further ahead
    var centre = cam.xz + U.camDir.xz * 26.0; var radius = 64.0;
    if (nearby) { centre = cam.xz + U.camDir.xz * 6.0; radius = 26.0; }
    let ang = r1 * 6.2832;
    let q = centre + vec2f(cos(ang), sin(ang)) * sqrt(r2) * radius;
    pt.life = 0.0; pt.kind = 0.0;
    if (q.x > 0.0 && q.y > 0.0 && q.x < size && q.y < size) {
      let uv = q / size;
      let a = textureSampleLevel(tA, sLin, uv, 0.0);
      let mm = textureSampleLevel(tM, sLin, uv, 0.0);
      let s = textureSampleLevel(tS, sLin, uv, 0.0);
      let wh0 = funnel(q, 0.3);
      let wF0 = textureSampleLevel(tWind, sLin, uv, 0.0); let pw0 = powerWind(q, wF0.xy);
      let wnd = vec4f(pw0.v + wh0.xy + portalWind(q) + gravAir(q), wF0.z, wF0.w + pw0.up + wh0.z);
      let sf = surface(q);
      let xx = textureSampleLevel(tX, sLin, uv, 0.0);          // char, crown, glass, grip
      let rainNow = (textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w) * 1300.0;
      let cold = step(s.y, 0.5);
      let fast = smoothstep(2.5, 7.0, length(sf.zw)) * step(0.05, sf.y);
      let boiling = step(100.0, s.y) * step(0.01, sf.y);
      // the powers show where they act, whatever the ground is: dust in a hard wind, flames, falling water, motes lifting
      var windy = 0.0; var flamy = 0.0; var flamyAll = 0.0; var pouring = 0.0; var splash = 0.0; var lifting = 0.0; var frosty = 0.0;
      var sparks = 0.0; var dusty = 0.0; var motes = 0.0; var glints = 0.0;
      // heavy gravity throws up dust (most at its rim); the black hole tears loose whatever is round it
      let hvy = heavyAt(q);
      let bh = U.extra[0];
      let torn = bh.w * clamp(1.0 - distance(q, bh.xy) / max(bh.z, 1.0), 0.0, 1.0);
      lifting += hvy.x * 0.5 + hvy.y * 2.0 + torn * 3.0;
      for (var k = 0; k < 8; k++) {
        let b = U.brushes[k];
        if (b.p.w == 0.0) { continue; }
        let f = areaOf(strokeDist(b, q), b.p.z);
        if (f <= 0.0) { continue; }
        if (b.p.w == 1.0) { windy += f * b.e.w * clamp((b.d.z - 9.0) / 30.0, 0.0, 1.0); }
        else if (b.p.w == 2.0) { let hot = smoothstep(0.06, 0.3, b.e.w); flamy += f * hot * (1.0 - step(0.01, sf.y)); flamyAll += f * hot; }      // (a touch of heat makes no flames: it only warms)
        else if (b.p.w == 3.0) { pouring += f * b.e.w; splash += f * b.e.w * step(b.p.z, 40.0); }
        else if (b.p.w == 5.0) { frosty += f * (0.25 + 0.75 * clamp(b.d.w, 0.0, 1.0)); }
        else if (b.p.w == 4.0 && (b.d.w < 0.5 || b.d.w > 1.5)) { lifting += f * select(1.0, max(-b.e.w, 0.0), b.d.w > 2.5); }
        // the newer powers show themselves: sparks where a bolt strikes (and all over water it strikes), motes of bloom
        else if (b.p.w == 6.0) { sparks += b.d.z * ((1.0 - smoothstep(0.0, b.p.z, distance(q, b.p.xy))) * 12.0 + step(0.05, sf.y) * areaOf(distance(q, b.p.xy), 28.0) * 2.5); }
        else if (b.p.w == 9.0) { motes += f * b.d.z * 0.1; }
      }
      // a ring of force raises dust as it runs; a portal glitters at its rim; a hard wind mows the grass (the blades fly)
      if (U.more.y > 0.0) { dusty += shockAt(q).z * 0.5; }
      if (U.portal[0].w > 0.0) {
        let ra = abs(distance(q, U.portal[0].xy) / max(U.portal[0].z, 0.5) - 0.92); let rb = abs(distance(q, U.portal[1].xy) / max(U.portal[0].z, 0.5) - 0.92);
        glints += U.portal[0].w * (1.0 - smoothstep(0.0, 0.06, min(ra, select(9.0, rb, U.portal[1].z != 0.0 || U.portal[1].w != 0.0)))) * 0.35;
      }
      let grassHere = textureSampleLevel(tGr, sLin, uv, 0.0).x;
      let blades = grassHere * max(length(wnd.xy) - 15.0, 0.0) * 0.06;
      var w : array<f32, 16>;
      var fkind = 0;            // the kind of flower at this spot, if a petal is born here
      if (i < ${512}u) {
        // one of the few that may become a big soft puff, and nothing else; the gate closes as the picture fills with them
        let gate = U.c1.z * 0.3;
        let gale = smoothstep(13.0, 30.0, length(wnd.xy));
        w[6] = (fast + splash * 0.35 + gale * 0.5 * step(0.05, sf.y)) * gate; 
        // smoke from what burns, and a thinner smoke from what is hot enough to smoulder but has not caught
        w[9] = (s.w * 0.12 + smoothstep(110.0, 250.0, s.y) * step(0.03, s.z) * (1.0 - step(0.02, s.w)) * (1.0 - step(0.01, sf.y)) * 0.07) * gate;
        let iceHere = textureSampleLevel(tV, sLin, uv, 0.0).z;
        w[10] = (boiling * 2.0 + smoothstep(60.0, 100.0, s.y) * step(0.01, sf.y) * 0.3 + flamyAll * step(0.05, iceHere) * 1.5) * gate;
      } else {
        let few = U.rainAt.z;       // closes as the small particles together cover more than a few screens' worth
        let onWater = step(0.05, sf.y);
        w[1] = (a.x * 0.25 + windy * 0.5 + lifting * 0.15 + mm.x * 0.3) * (1.0 - onWater) * few; w[2] = (a.y * 0.03 + mm.y * 0.4 + rainNow * cold + frosty * 0.0012 + hvy.x * (step(0.05, textureSampleLevel(tV, sLin, uv, 0.0).z) + step(0.3, xx.z)) * 2.0) * few; w[3] = a.z * 0.06 * few * (1.0 - smoothstep(60.0, 150.0, s.y)); w[4] = (rainNow * (1.0 - cold) + pouring * 0.4) * few;
        w[5] = a.w * 0.002 * few;
        w[1] += dusty * 0.5 * (1.0 - onWater) * few;
        w[12] = (sparks + motes + glints) * few;
        if (i >= 20000u) { w[15] = blades * few; }
        // flames have a thousand places of their own beyond the big soft kinds' five hundred (a fire is mostly flame)
        // flames are small plain particles, and there are many of them
        w[8] = (s.w * 0.4 + flamy * 0.3) * few;
        // petals: wherever flowers still have theirs and something is tearing at them (the same things, and as hard, as in
        // the flowers' own stage), and now and then one on the breeze. The first slots never become petals, so that a
        // field in a storm cannot use up every particle there is.
        if (i >= 20000u) {
          let fb = textureSampleLevel(tB, sLin, uv, 0.0);
          let bloom = fb.x * fb.y * (1.0 - smoothstep(0.3, 0.6, fb.z));
          if (bloom > 0.003) {
            let uw = length(wnd.xy);
            fkind = i32(textureLoad(tKind, clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1)), 0).r * 255.0 + 0.5);
            let hold = floraHold(fkind);
            let tearP = max(uw - hold.x, 0.0) * hold.y + pw0.clash * 0.05 + wh0.z * 0.03 + lightAt(q).x * 0.8 + max(hvy.x - 0.3, 0.0) * 0.7 + torn * 3.0;
            // (in a mere breeze only one now and then: they are natural flowers until something strong moves them)
            w[11] = bloom * (tearP * 1.6 + 0.00008 * smoothstep(3.0, 7.0, uw)) * few * (1.0 - smoothstep(60.0, 150.0, s.y));
          }
        }
        if (i < ${512 + 3072}u) { w[7] = (mm.w * 4.0 + (windy * 0.6 + lifting * 0.3) * onWater) * few; }
      }
      var total = 0.0;
      for (var k = 1; k < 16; k++) { total += w[k]; }
      if (r3 < total) {
        var pick = r4 * total; var kind = 1;
        for (var k = 1; k < 16; k++) { if (pick < w[k]) { kind = k; break; } pick -= w[k]; }
        let lofted = smoothstep(0.5, 2.0, mm.z);
        var hgt = 0.2; var life = 2.0; var v = vec3f(wnd.x, wnd.w, wnd.y);
        switch kind {
          case 1 { hgt = mix(0.05 + r5 * 0.9, mm.z * (0.4 + 0.8 * r5), lofted); life = 1.5 + 2.0 * r1; }
          case 2 { hgt = mix(0.1 + r5 * 1.6, mm.z * (0.4 + 0.8 * r5), lofted); life = 4.0 + 4.0 * r1; v.y += hvy.x * (2.0 + 5.0 * r4);       // (shards of shattered ice leap up)
                   if (r2 * w[2] < rainNow * cold * U.rainAt.z) { hgt = max(cam.y - sf.x, 0.0) + 9.0 + r5 * 16.0; v.y = -1.0; life = 9.0; } }     // falling from the sky
          case 3 { hgt = mix(0.2 + r5 * 3.0, mm.z * (0.4 + 0.8 * r5), lofted); life = 5.0 + 6.0 * r1; }
          case 4 { hgt = max(cam.y - sf.x, 0.0) + 8.0 + r5 * 16.0; life = 4.0; v = vec3f(wnd.x * 0.6, -9.0, wnd.y * 0.6); }
          case 5 { hgt = 0.3 + r5; life = 2.0 + 3.0 * r1; v.y += 2.5; }
          case 6 { hgt = 0.1; life = 0.6 + 0.6 * r1; v = vec3f(sf.z, 2.0 + 2.5 * r5, sf.w) + vec3f(r1 - 0.5, 0.0, r2 - 0.5) * 2.0; }
          case 7 { hgt = max(mm.z, 0.3) * (0.3 + 0.9 * r5); life = 1.2 + 1.5 * r1; v = vec3f(0.0); }
          // flames: most at the ground, some higher where the fire is fierce (what burns has height); they lean with the wind
          // (mostly at the ground; some higher where it is fierce; and up in the crown where a tree is burning)
          case 8 { hgt = 0.05 + r5 * 0.5 + step(0.8, r4) * r5 * 1.5 * clamp(s.w, 0.0, 1.0) + step(0.55, r2) * xx.y * r5 * 8.0; life = 0.4 + 0.5 * r1; v = vec3f(wnd.x * 0.45, 1.6 + 2.2 * r5, wnd.y * 0.45); }
          case 9 { hgt = 1.5 + r5 * 2.0; life = 3.0 + 3.0 * r1; v.y += 2.0; }
          // a petal leaves the flower's head and scatters: every one its own way to begin with, then with the wind
          // (from the head of a giant flower they start as high as it stands; a dandelion's seeds drift for longer)
          case 11 { var head = 0.12 + r5 * 0.35; if (fkind == 1) { head = ${GIANT_TALL[1]} * (0.85 + 0.3 * r5); } else if (fkind == 2) { head = ${GIANT_TALL[2]} * (0.85 + 0.25 * r5); } else if (fkind == 3) { head = ${GIANT_TALL[3]} * (0.85 + 0.25 * r5); }
                    hgt = mix(head, max(head, mm.z * (0.3 + 0.8 * r5)), lofted); life = select(5.0, 9.0, fkind == 1) + 6.0 * r1;
                    v = vec3f(wnd.x * 0.5, wnd.w + 0.4 + 2.2 * r2, wnd.y * 0.5) + vec3f(cos(r5 * 6.2832), 0.0, sin(r5 * 6.2832)) * (0.6 + 2.4 * r4); }
          // sparks of a bolt fly fast and die at once; motes of growth rise slowly and glow a while
          case 12 { if (r2 * w[12] < sparks * U.rainAt.z) { hgt = 0.2 + r5; life = 0.25 + 0.35 * r1; v = vec3f(cos(r5 * 6.28), 0.6 + r4, sin(r5 * 6.28)) * (4.0 + 7.0 * r1); }
                    else { hgt = 0.1 + r5 * 0.8; life = 2.0 + 2.0 * r1; v = vec3f(wnd.x * 0.2, 0.5 + 0.8 * r5, wnd.y * 0.2); } }
          // a blade of grass torn off by the wind: it flies off low and tumbles
          case 15 { hgt = 0.2 + r5 * 0.8; life = 4.0 + 4.0 * r1; v = vec3f(wnd.x * 0.6, 0.8 + 1.6 * r2, wnd.y * 0.6); }
          default { hgt = 0.2; life = 2.0 + 2.0 * r1; v.y += 1.5; }
        }
        if (wh0.w > 0.0 && (kind == 8 || kind == 5)) { life *= 2.6; }      // caught in a whirl, fire lives long enough to climb it
        pt.pos = vec3f(q.x, sf.x + hgt, q.y);
        pt.vel = v + vec3f(r4 - 0.5, 0.0, r5 - 0.5) * 0.6;
        var own = r6 * 0.98;
        // (a petal's own number says what it is: 0, 1, 2 the place's three flower colours; 3 a dandelion's seed, 4 a daisy's petal, 5 a sunflower's)
        if (kind == 11) { let tone = floraTone(q + U.world.xy); var ci = 2.0; if (r3 / max(total, 1e-6) < tone.x) { ci = 0.0; } else if (r3 / max(total, 1e-6) < tone.y) { ci = 1.0; }
          if (fkind > 0) { ci = f32(fkind) + 2.0; } own = (ci + r6 * 0.98) / 6.0; }
        // (a spark's own number says what made it: under a third a bolt, a third to two thirds bloom, above that a portal)
        if (kind == 12) { let pk = r2 * w[12]; own = select(select(0.67 + r6 * 0.32, 0.34 + r6 * 0.3, pk < (sparks + motes) * U.rainAt.z), r6 * 0.32, pk < sparks * U.rainAt.z); }
        pt.life = life; pt.kind = f32(kind) + own;
      }
    }
    parts[i] = pt;
    return;
  }

  // ---- alive: ride the wind and the gravity where it is
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  let q = pt.pos.xz; let uv = q / size;
  // the time where it is: slowed or stopped it hangs in the air; rewound it flies back the way it came and fades
  let tp = timeAt(q); TS = clamp(tp.x, 0.0, 4.0);
  let dtp = stepDt();
  let sf = surface(q);
  let hag = pt.pos.y - sf.x;
  var gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  // (a lift carries things up some twenty metres and holds them there: it does not fling them into the sky)
  if (gr.x < 1.0) { gr.x = mix(gr.x, 1.0, smoothstep(18.0, 28.0, hag)); }
  let wh = funnel(q, hag);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0); let pw = powerWind(q, wF.xy);
  let wnd = vec4f(pw.v + wh.xy + portalWind(q) + gravAir(q), wF.z, wF.w + pw.up + wh.z);
  var drag = 3.0; var fall = 1.0; var gusty = 0.5;
  switch kind {
    case 1 { drag = 5.0; fall = 1.6; gusty = 0.5; }
    case 2 { drag = 3.0; fall = 0.9; gusty = 0.7; }
    case 3 { drag = 2.6; fall = 1.1; gusty = 1.4; }
    case 4 { drag = 3.0; fall = 9.0; gusty = 0.0; }
    case 5 { drag = 2.0; fall = -1.2; gusty = 0.8; }
    case 6 { drag = 0.6; fall = 0.0; gusty = 0.0; }
    case 7 { drag = 3.0; fall = 0.0; gusty = 0.3; }
    case 8 { drag = 2.5; fall = -3.2; gusty = 0.6; }
    case 9 { drag = 1.5; fall = -1.7; gusty = 0.5; }
    case 11 { drag = 2.3; fall = 0.55; gusty = 1.9; if (own >= 0.5 && own < 0.6667) { drag = 1.5; fall = 0.10; gusty = 1.2; } }       // (a dandelion's seed hardly falls at all)
    case 12 { drag = select(1.2, 0.8, own < 0.33); fall = select(select(-0.3, -1.0, own > 0.66), 1.5, own < 0.33); gusty = 0.6; }
    case 13 { drag = 0.15; fall = 0.0; gusty = 0.0; }
    case 14 { drag = 0.2; fall = 0.0; gusty = 0.1; }
    case 15 { drag = 2.0; fall = 0.7; gusty = 1.6; }
    default { drag = 1.5; fall = -2.2; gusty = 0.5; }
  }
  let higher = 1.0 + min(max(hag, 0.0), 30.0) / 60.0;
  // (what rises of itself, flame and smoke and steam, leaps up where a power makes things light and is pressed flat
  // where it makes them heavy)
  var pullDown = fall * gr.x;
  if (fall < 0.0) { pullDown = fall * clamp(2.0 - gr.x, 0.15, 3.5); }
  var want = vec3f(wnd.x * higher, wnd.w - pullDown, wnd.y * higher);
  want += vec3f(sin(pt.pos.z * 0.31 + time * 1.7 + own * 6.28), sin(pt.pos.x * 0.27 + time * 1.3 + own * 12.6) * 0.5, cos(pt.pos.x * 0.33 - time * 1.9 + own * 3.1)) * gusty;
  // a petal in a storm is carried slower than the air itself moves (it tumbles and catches), is tossed up, and
  // swirls every which way: so a field's petals stay in the air, and in view, for a while
  if (kind == 11) {
    let ws = length(wnd.xy); let k = mix(1.0, 0.42, smoothstep(10.0, 40.0, ws));
    want = vec3f(want.x * k, want.y + smoothstep(8.0, 30.0, ws) * (1.2 + 2.2 * sin(time * 2.3 + own * 40.0 + pt.pos.x * 0.2)), want.z * k);
    want += vec3f(sin(time * 3.1 + own * 17.0 + pt.pos.z * 0.4), 0.0, cos(time * 2.7 + own * 29.0 + pt.pos.x * 0.4)) * min(ws * 0.12, 4.0);
  }
  // a fire's own plume: hot ground drives the air above it up, several metres a second over a big blaze; smoke,
  // embers and light things are drawn up it, and it bends over down wind as it climbs
  if (kind == 5 || kind == 8 || kind == 9 || kind == 10 || kind == 3 || kind == 11 || kind == 15) {
    let Tg = textureSampleLevel(tS, sLin, uv, 0.0).y;
    if (Tg > 90.0) { want.y += clamp((Tg - 90.0) * select(0.012, 0.005, kind == 8), 0.0, select(11.0, 4.0, kind == 8)) * exp(-max(hag, 0.0) / 30.0); }
  }
  // a ring of force throws what flies outward and up
  if (U.more.y > 0.0) { let sk = shockAt(q); want += vec3f(sk.x * 16.0, length(sk.xy) * 2.5, sk.y * 16.0); }
  // a sideways pull of gravity carries them along; inside a whirl they are held to its turning
  want += vec3f(gr.y, 0.0, gr.w) * 0.45;
  if (wh.w > 0.0) { drag = max(drag, 5.0); }
  // the black hole draws everything in its reach toward itself, faster the nearer, turning as it falls in
  var gone = false;
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let to = vec3f(bh.x, U.extra[1].y, bh.y) - pt.pos; let dist = length(to);
    if (dist < bh.z) {
      let k = 1.0 - dist / bh.z; let dirn = to / max(dist, 0.1);
      // falling in, faster the nearer; turning round it, ever faster close in: a disc that winds down into it
      let swirl = cross(vec3f(0.0, 1.0, 0.0), dirn);
      let vin = min(55.0, sqrt(18000.0 * max(1.0 / max(dist, 1.0) - 1.0 / bh.z, 0.0)));
      let vt = min(45.0, 250.0 / (dist + 3.0)) * smoothstep(0.0, 0.3, k);
      want = mix(want, dirn * (6.0 + 0.45 * vin) + swirl * vt, clamp(bh.w * (0.3 + k), 0.0, 1.0));
      drag = max(drag, 3.0 + 7.0 * k);
      gone = dist < U.extra[1].x * 1.3 + 0.4;
    }
  }
  var v = pt.vel + (want - pt.vel) * (1.0 - exp(-drag * dtp));
  if (kind == 6 || kind == 13 || kind == 14) { v.y -= G0 * gr.x * dtp; }
  // a petal that drifts into a fire, or over ground hot enough to burn it, shrivels and is gone
  var burntUp = false;
  // (leaves and dry grass likewise: over a fire they burn, they do not rise from it in a cloud)
  if (kind == 11 || kind == 3) { let s2 = textureSampleLevel(tS, sLin, uv, 0.0); burntUp = (s2.w > 0.12 || s2.y > 220.0) && hag < select(6.0, 14.0, kind == 3); }
  if (kind == 7) { let mm = textureSampleLevel(tM, sLin, uv, 0.0); v.y += ((sf.x + mm.z * (0.3 + 0.9 * own)) - pt.pos.y) * 5.0 * dtp - G0 * max(gr.x, 0.0) * dtp * step(mm.z, 0.5); }
  v += vec3f(gr.y, gr.z, gr.w) * dtp;
  var life = pt.life - dtp;
  // turned back, it goes back the way it came, at its old speed (smoke sinks into the fire, rain rises to the sky)
  var pos = pt.pos + v * dtp;
  if (tp.y > 0.3) { v = pt.vel; pos = pt.pos - pt.vel * baseDt() * min(tp.y, 1.0); life = pt.life - baseDt() * 1.5 * tp.y; }
  // through a portal: what comes near the ground at the entrance comes out at the exit, thrown up
  if (U.portal[0].w > 0.5 && (U.portal[1].z != 0.0 || U.portal[1].w != 0.0) && distance(pos.xz, U.portal[0].xy) < U.portal[0].z && pos.y < sf.x + 4.0) {
    pos = vec3f(pos.x + U.portal[1].z * U.a.z, 0.0, pos.z + U.portal[1].w * U.a.z);
    pos.y = surface(pos.xz).x + 0.6; v = vec3f(v.x * 0.5, abs(v.y) + 5.0, v.z * 0.5);
  }
  if (gone) { life = 0.0; }
  if (burntUp) { life = min(life, 0.25); }
  if (pos.y < sf.x + 0.02) {
    if (kind == 3 || kind == 11 || kind == 15) {      // a leaf, a petal or a blade lies where it lands, drifts on water, and is picked up again by a strong wind
      pos.y = sf.x + 0.03;
      if (length(wnd.xy) < 7.0) { v = vec3f(sf.z, 0.0, sf.w) * step(0.05, sf.y); } else { v.y = 1.2; }
    } else if (kind == 7 || kind >= 8 || kind == 5) { pos.y = sf.x + 0.03; v.y = max(v.y, 0.0); }
    else { life = 0.0; }
  }
  if (distance(pos.xz, cam.xz) > 120.0) { life = 0.0; }
  pt.pos = pos; pt.vel = v; pt.life = life;
  parts[i] = pt;
  // count it, and how much of the picture its card covers, if it is in view
  if (life > 0.0) {
    let clip = U.viewProj * vec4f(pos, 1.0);
    if (clip.w > 0.3 && abs(clip.x) < clip.w * 1.05 && abs(clip.y) < clip.w * 1.05) {
      let lk = particleLook(kind, life);
      let px = clamp(lk.size / (clip.w * U.cam.w), vec2f(lk.minPx), vec2f(lk.maxFrac * U.camDir.w));
      atomicAdd(&census[kind], 1u);
      atomicAdd(&census[16 + kind], u32(4.0 * px.x * px.y / (U.c1.w * U.camDir.w) * 65536.0));
    }
  }
}
`
);
var FLOWERS = (
  /* wgsl */
  `
${SIM_COMMON}
${FLORA}
@group(1) @binding(0) var tB : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tWind : texture_2d<f32>;
@group(1) @binding(3) var tGrav : texture_2d<f32>;
@group(1) @binding(4) var tV : texture_2d<f32>;
@group(1) @binding(5) var tH : texture_2d<f32>;
@group(1) @binding(6) var tKind : texture_2d<f32>;       // which kind of flower grows here (from the map)
@group(1) @binding(7) var tOrig : texture_2d<f32>;       // as the map was built: z how thickly flowers grew, w how tall the grass grew
@group(1) @binding(8) var tGr : texture_2d<f32>;         // grass: x how tall it stands now 0..1
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var oB : texture_storage_2d<rgba16float, write>;
@group(1) @binding(11) var oGr : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let q = cellPos(p);
  let b0 = textureLoad(tB, p, 0);
  let g0 = textureLoad(tGr, p, 0).x;
  let orig = textureLoad(tOrig, p, 0);
  // bloom grows flowers and grass wherever it is cast (on any ground but water, ice and bare rock)
  var bloom = 0.0;
  if (U.more.z > 0.0) { bloom = growAt(q); }
  let tq = timeAt(q); TS = tq.x;
  // (most of the map grows neither flowers nor grass, and nothing is making them grow there: nothing to work out)
  if (b0.x <= 0.004 && g0 <= 0.004 && bloom <= 0.0 && orig.w <= 0.0 && orig.z <= 0.0 && tq.y <= 0.0) { textureStore(oB, p, vec4f(0.0)); textureStore(oGr, p, vec4f(0.0)); return; }
  let dt = stepDt(); let uv = (vec2f(p) + 0.5) / f32(n);
  let s = textureLoad(tS, p, 0);            // wetness, temperature, fuel, fire
  let v = textureLoad(tV, p, 0);            // water velocity x, z, ice, depth
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let u = length(pw.v + wh.xy);
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  var grow = b0.x; var petals = b0.y; var scorch = b0.z; var frost = b0.w; var grass = g0;
  if (grow <= 0.004) { petals = 1.0; scorch = 0.0; frost = 0.0; }

  // ---- what tears petals off (share of a full head per second)
  let hold = floraHold(i32(textureLoad(tKind, p, 0).r * 255.0 + 0.5));
  var tear = max(u - hold.x, 0.0) * hold.y + pw.clash * 0.05 + wh.z * 0.03;
  tear += lightAt(q).x * 0.8 + max(heavyAt(q).x - 0.3, 0.0) * 0.7 + length(gr.yw) * 0.02;
  let bh = U.extra[0];
  var rip = 0.0;
  if (bh.w > 0.0) { rip = bh.w * clamp(1.0 - distance(q, bh.xy) / max(bh.z, 1.0), 0.0, 1.0); tear += rip * 3.0; }
  tear += s.w * 3.0 + smoothstep(0.2, 0.6, v.w) * (0.1 + length(v.xy) * 0.2);
  tear += smoothstep(0.6, 1.0, frost) * 0.06;                     // frost-bitten, they drop them one by one
  if (U.more.y > 0.0) { tear += shockAt(q).z * 3.0; }             // a ring of force
  petals = max(petals - tear * dt, 0.0);

  // ---- heat: hot air wilts and dries them (as far as a half); fire and flame heat char them
  if (scorch < 0.5) { scorch = min(scorch + smoothstep(55.0, 120.0, s.y) * dt * 0.25, 0.5); }
  scorch = min(scorch + (s.w * 1.6 + smoothstep(220.0, 420.0, s.y) * 0.8) * dt, 1.0);
  // ---- cold: they are hardened to their own climate, not to a power's cold
  let Tamb = max(U.b.y - U.b.z * max(textureLoad(tH, p, 0).r, 0.0), -40.0);
  let bite = min(0.5, Tamb - 8.0);
  frost = clamp(frost + (smoothstep(bite, bite - 14.0, s.y) * 0.9 - smoothstep(bite, bite + 4.0, s.y) * 0.07) * dt, 0.0, 1.0);
  frost = max(frost, smoothstep(0.03, 0.25, v.z));                // under ice

  // ---- left in peace they come back
  let calm = step(tear, 0.001) * (1.0 - smoothstep(0.25, 0.5, scorch)) * (1.0 - smoothstep(0.2, 0.5, frost));
  petals = min(petals + calm * dt / hold.z, 1.0);
  let cool = step(s.y, 50.0) * (1.0 - step(0.02, s.w));
  scorch = max(scorch - cool * dt * (0.05 * s.x + 0.004 * step(scorch, 0.5)), 0.0);
  // ---- a gale tears whole flowers out (they fly as petals); the black hole tears them out by the roots
  grow = max(grow - (rip * 1.1 + max(u - 30.0, 0.0) * 0.008) * dt, 0.0);

  // ---- grass: as tall as the map grew it, and it grows back toward that (slowly) when nothing is at it; a hard
  // wind mows it (the blades fly), fire burns it down, and the black hole tears it out
  let soil = (1.0 - smoothstep(0.05, 0.3, v.w + v.z)) * step(0.02, s.z + orig.w + bloom);
  grass -= (max(u - 15.0, 0.0) * 0.008 * (1.0 - 0.5 * s.x) + s.w * 0.6 + rip * 1.5) * dt;
  grass += (orig.w - grass) * step(grass, orig.w) * calm * soil * dt / 150.0;
  // (and the flowers the map grew come back too, as slowly)
  grow += (orig.z - grow) * step(grow, orig.z) * calm * soil * dt / 150.0;

  // ---- bloom: flowers spring up and open, thick, with all their petals; the grass grows tall and dense
  if (bloom > 0.0) {
    let thrive = (0.6 + 0.8 * s.x) * smoothstep(-8.0, 2.0, s.y) * (1.0 - smoothstep(50.0, 90.0, s.y)) * (1.0 - smoothstep(0.02, 0.1, s.w));
    let k = min(1.0, dt * bloom * 1.2 * thrive) * soil;
    grow = mix(grow, max(grow, max(orig.z, 0.85)), k);
    grass = mix(grass, max(grass, 1.0), k * 0.8);
    petals = mix(petals, 1.0, k); scorch = scorch * (1.0 - k); frost = frost * (1.0 - k);
  }
  // ---- rewind: flowers and grass go back to how they were when the map was made
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2);
    grow = mix(grow, orig.z, k); grass = mix(grass, orig.w, k);
    petals = mix(petals, 1.0, k); scorch *= 1.0 - k; frost *= 1.0 - k;
  }
  grass = clamp(grass, 0.0, 1.0);
  textureStore(oGr, p, vec4f(dither16(grass, cellRand(p, 64u)), 0.0, 0.0, 0.0));
  if (grow <= 0.004) { textureStore(oB, p, vec4f(0.0)); return; }
  textureStore(oB, p, vec4f(grow, dither16(petals, cellRand(p, 61u)), dither16(scorch, cellRand(p, 62u)), dither16(frost, cellRand(p, 63u))));
}
`
);
var flowersNear = (giant) => (
  /* wgsl */
  `
${SIM_COMMON}
${FLORA}
struct Flower { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tB : texture_2d<f32>;
@group(1) @binding(2) var tS : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tE : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tSh : texture_2d<f32>;
@group(1) @binding(8) var tV : texture_2d<f32>;
@group(1) @binding(9) var tKind : texture_2d<f32>;       // which kind of flower grows where (from the map)
@group(1) @binding(10) var tGr : texture_2d<f32>;        // grass: how tall it stands now (the grass stage's)
@group(1) @binding(11) var sLin : sampler;
@group(1) @binding(12) var<storage, read_write> flowers : array<Flower>;
const GRID = ${giant ? GIANT_GRID : FLORA_GRID};
const TILE = ${giant ? GIANT_TILE : FLORA_TILE};
const SEED = ${giant ? 20 : 0}u;
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let c = vec2i(id.xy);
  if (c.x >= GRID || c.y >= GRID) { return; }
  let slot = ((c.y / TILE) * (GRID / TILE) + c.x / TILE) * TILE * TILE + (c.y % TILE) * TILE + (c.x % TILE);
  var o : Flower; o.a = vec4f(0.0); o.b = vec4f(0.0); o.c = vec4f(0.0); o.d = vec4f(0.0);
  let sq = ${giant ? "U.flora2" : "U.flora"};
  let g = vec2i(i32(sq.x), i32(sq.y)) + c;                  // which cell of the whole map's lattice of flower cells
  let cs = sq.z; let size = U.a.z * U.a.w;
  let gw = g + vec2i(round(U.world.xy / cs));               // (the same cell of the world wherever the window is)
  let r1 = flHash(gw, 11u + SEED); let r2 = flHash(gw, 12u + SEED); let r3 = flHash(gw, 13u + SEED); let r4 = flHash(gw, 14u + SEED);
  let q = (vec2f(g) + vec2f(0.1 + 0.8 * r1, 0.1 + 0.8 * r2)) * cs;
  let uv = q / size;
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= size || q.y >= size) { flowers[slot] = o; return; }
  // this square is for the small flowers, or for the giants: the other kind is left to the other square
  let kind = i32(textureLoad(tKind, clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1)), 0).r * 255.0 + 0.5);
  if (${giant ? "kind == 0" : "kind != 0"}) { flowers[slot] = o; return; }
  let b = textureSampleLevel(tB, sLin, uv, 0.0);
  // the thicker they grow here, the likelier this cell has one (the giants: from about half thickness up, every cell;
  // the small flowers stay sparse even where they grow thickest, the grass between them shows)
  if (${giant ? "smoothstep(0.0, 0.45, b.x)" : "b.x * 0.5"} <= 0.01 + 0.98 * r3) { flowers[slot] = o; return; }
  let s = textureSampleLevel(tS, sLin, uv, 0.0);
  let e = textureSampleLevel(tE, sLin, uv, 0.0);
  let v = textureSampleLevel(tV, sLin, uv, 0.0);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let wnd = pw.v + wh.xy;
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  let mm = textureSampleLevel(tM, sLin, uv, 0.0);
  let sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let h = bil(tH, q).r;
  // they fade out toward the rim of the square (beyond it the picture paints them on the ground)
  let mid = (vec2f(f32(sq.x), f32(sq.y)) + f32(GRID) * 0.5) * cs;
  let rim = sq.w - max(abs(q.x - mid.x), abs(q.y - mid.y));
  var scale = (${giant ? "0.82 + 0.36" : "0.72 + 0.6"} * r4) * (0.6 + 0.4 * smoothstep(0.0, 0.6, b.x)) * smoothstep(${giant ? "0.5, 14.0" : "0.3, 7.0"}, rim);
  // (nothing stands on the face of a rock wall the earth power drew up, or down in a chasm it opened)
  scale *= 1.0 - smoothstep(1.5, 3.0, abs(e.y));
  scale *= (1.0 - e.w) * (1.0 - smoothstep(${giant ? "0.7, 1.8" : "0.08, 0.4"}, v.w + v.z));    // torn out; under water or ice
  if (scale <= 0.02) { flowers[slot] = o; return; }
  // pulled out by the lift, they hang at their own height; pressed by heavy gravity they lie flat while it lasts, and after
  let hang = mm.z * smoothstep(0.05, 0.5, e.z) * (0.2 + 0.5 * r4);
  let heavy = heavyAt(q).x;
  let flat = clamp(e.z + heavy * 0.7, 0.0, 1.0);
  // (a tall stem is stiffer for its height than a small flower's: a sunflower sways, it does not lie down in a breeze)
  var stiff = 1.0; if (kind == 1) { stiff = 0.62; } else if (kind == 2) { stiff = 0.55; } else if (kind == 3) { stiff = 0.34; }
  let lean = floraLean(q + U.world.xy, wnd, U.drift.xy) * stiff + vec2f(gr.y, gr.w) * 0.02;
  let y = h + hang;
  let lit = (1.0 - smoothstep(0.0, 1.4, sh.x - (y + ${giant ? "1.2" : "0.3"}))) * (1.0 - 0.5 * smoothstep(0.0, 1.5, sh.w - y));
  let tone = floraTone(q + U.world.xy);
  o.a = vec4f(q.x, y, q.y, scale);
  o.b = vec4f(lean, flat, lit);
  o.c = vec4f(b.y, b.z, b.w, s.w);
  o.d = vec4f(tone, f32(kind) + r4 * 0.99, clamp(1.0 - gr.x, -1.0, 2.5));         // (its kind, and after the point its own number)
  flowers[slot] = o;
}
`
);
var FLOWERS_NEAR = flowersNear(false);
var GIANTS_NEAR = flowersNear(true);
var GRASS_NEAR = (
  /* wgsl */
  `
${SIM_COMMON}
${FLORA}
struct Flower { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tE : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tSh : texture_2d<f32>;
@group(1) @binding(8) var tV : texture_2d<f32>;
@group(1) @binding(9) var tKind : texture_2d<f32>;       // x: kind of flower; y: how tall grass grows here 0..1 (from the map)
@group(1) @binding(10) var tGr : texture_2d<f32>;        // grass: how tall it stands now 0..1 (it grows, is mowed and burnt)
@group(1) @binding(11) var tFi : texture_2d<f32>;        // the fine window round the player: w where the grass has been brushed aside
@group(1) @binding(12) var sLin : sampler;
@group(1) @binding(13) var<storage, read_write> grass : array<Flower>;
const GRID = ${GRASS_GRID};
const TILE = ${GRASS_TILE};
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let c = vec2i(id.xy);
  if (c.x >= GRID || c.y >= GRID) { return; }
  let slot = ((c.y / TILE) * (GRID / TILE) + c.x / TILE) * TILE * TILE + (c.y % TILE) * TILE + (c.x % TILE);
  var o : Flower; o.a = vec4f(0.0); o.b = vec4f(0.0); o.c = vec4f(0.0); o.d = vec4f(0.0);
  let sq = U.flora3;
  let g = vec2i(i32(sq.x), i32(sq.y)) + c;
  let cs = sq.z; let size = U.a.z * U.a.w;
  let gw = g + vec2i(round(U.world.xy / cs));
  let r1 = flHash(gw, 51u); let r2 = flHash(gw, 52u); let r3 = flHash(gw, 53u); let r4 = flHash(gw, 54u);
  let q = (vec2f(g) + vec2f(r1, r2)) * cs;
  let uv = q / size;
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= size || q.y >= size) { grass[slot] = o; return; }
  let tallHere = textureSampleLevel(tGr, sLin, uv, 0.0).x;            // (the grass as it stands now: grown, mowed, burnt)
  // (thin only where it is very short: everywhere else every cell has its clump)
  if (smoothstep(0.02, 0.10, tallHere) <= r3) { grass[slot] = o; return; }
  let s = textureSampleLevel(tS, sLin, uv, 0.0);
  let x = textureSampleLevel(tX, sLin, uv, 0.0);
  let e = textureSampleLevel(tE, sLin, uv, 0.0);
  let v = textureSampleLevel(tV, sLin, uv, 0.0);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let wnd = pw.v + wh.xy;
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  let mm = textureSampleLevel(tM, sLin, uv, 0.0);
  let sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let h = bil(tH, q).r;
  let mid = (vec2f(f32(sq.x), f32(sq.y)) + f32(GRID) * 0.5) * cs;
  let rim = sq.w - max(abs(q.x - mid.x), abs(q.y - mid.y));
  // what the fire has left of it: burnt, it is stubble
  let alive = smoothstep(0.012, 0.10, s.z);
  var tall = (0.20 + 1.45 * tallHere) * (0.72 + 0.56 * r4) * (0.22 + 0.78 * alive) * smoothstep(0.3, 9.0, rim);
  tall *= 1.0 - smoothstep(1.5, 3.0, abs(e.y));
  tall *= (1.0 - e.w) * (1.0 - smoothstep(0.35, 1.1, v.w + v.z));   // torn out by the black hole; under water or ice
  if (tall <= 0.03) { grass[slot] = o; return; }
  let hang = mm.z * smoothstep(0.05, 0.5, e.z) * (0.2 + 0.5 * r4);
  var flat = clamp(e.z + heavyAt(q).x * 0.7, 0.0, 1.0);
  var lean = floraLean(q + U.world.xy, wnd, U.drift.xy) * 0.9 + vec2f(gr.y, gr.w) * 0.02;
  // round the player's feet it is pushed aside and trodden down a little
  let away = q - U.foot.xy; let da = length(away);
  if (da < 1.25) { let k = 1.0 - da / 1.25; lean += away / max(da, 0.05) * k * 0.9; flat = max(flat, k * 0.45); }
  // where the player has walked, it stays bent for a minute and more: a trail through the grass
  let fc = vec2i(floor(q / ${FINE_CELL})); let fo = vec2i(U.fine.xy);
  if (all(fc >= fo) && all(fc < fo + vec2i(${FINE_N}))) {
    let tr = textureLoad(tFi, ((fc % ${FINE_N}) + ${FINE_N}) % ${FINE_N}, 0).w;
    flat = max(flat, 0.6 * tr); lean *= 1.0 - 0.5 * tr;
  }
  let y = h + hang;
  let lit = (1.0 - smoothstep(0.0, 1.4, sh.x - (y + 0.5))) * (1.0 - 0.5 * smoothstep(0.0, 1.5, sh.w - y));
  // broad swathes of greener and of drier, straw-coloured grass
  // (golden on the crests, green down in the swales where the damp gathers)
  let gq = q + U.world.xy;
  let dry = clamp(0.42 + (flNoise(gq / 173.0, 57u) - 0.5) * 0.7 + (flNoise(gq / 31.0, 55u) - 0.5) * 0.30 + (flNoise(gq / 7.0, 56u) - 0.5) * 0.12 + (r3 - 0.5) * 0.25 + clamp((h - sh.z) * 0.08, -0.25, 0.25), 0.0, 1.0);   // (as the ground is painted: see painted.js)
  o.a = vec4f(q.x, y, q.y, tall);
  o.b = vec4f(lean, flat, lit);
  o.c = vec4f(1.0, clamp(x.x, 0.0, 1.0), 0.0, s.w);
  o.d = vec4f(dry, smoothstep(0.55, 0.95, tallHere), ${GRASS_KIND}.0 + r4 * 0.99, clamp(1.0 - gr.x, -1.0, 2.5));
  grass[slot] = o;
}
`
);
var CLOUD_COMMON = (
  /* wgsl */
  `
const LAYER = 80.0;        // metres per layer
const LAYERS = 24.0;
// Map position (metres) of a cell of the box.
fn boxOrigin() -> f32 { return -0.5 * U.a.z * U.a.w; }
fn boxSize() -> f32 { return 2.0 * U.a.z * U.a.w; }
// How much vapour the air can hold at a height (arbitrary units: 1 at sea level).
fn holds(y : f32) -> f32 { return exp(-y / 520.0); }
fn hash31(q : vec3f) -> f32 { return fract(sin(dot(q, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
fn vnoise3(q : vec3f) -> f32 {
  let i = floor(q); let f = q - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 0.0)), hash31(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y),
             mix(mix(hash31(i + vec3f(0.0, 0.0, 1.0)), hash31(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 1.0)), hash31(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
`
);
var CLOUDS = (
  /* wgsl */
  `
${SIM_COMMON}
${CLOUD_COMMON}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tH : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tWind : texture_2d<f32>;
@group(1) @binding(5) var tGrav : texture_2d<f32>;
@group(1) @binding(6) var sLin : sampler;
@group(1) @binding(7) var oC : texture_storage_3d<rgba16float, write>;

@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = vec3i(textureDimensions(tC));
  // The box is stepped a quarter at a time, one quarter each frame, into the copy that becomes current when
  // the fourth quarter is done: every frame carries the same load, and each cell still advances four steps at once.
  let quarter = (i32(U.b.w) + 7 - STAGE_PHASE) % 4;
  let p = vec3i(id) + vec3i(0, quarter * (dim.y / 4), 0);
  if (p.x >= dim.x || p.y >= dim.y || p.z >= dim.z) { return; }
  let size = U.a.z * U.a.w; let bs = boxSize(); let bo = boxOrigin();
  let cellH = bs / f32(dim.x);
  // where this cell is: x, z on the map (may be outside it), y up
  let pos = vec3f(bo + (f32(p.x) + 0.5) * cellH, (f32(p.z) + 0.5) * LAYER, bo + (f32(p.y) + 0.5) * cellH);
  // (time bent here: the air moves and changes as slowly, or as fast, as time runs)
  TS = timeAt(pos.xz).x;
  let dt = stepDt();
  let uvm = pos.xz / size;                                        // map uv (clamped by the samplers at the edge)
  let inMap = step(0.0, uvm.x) * step(uvm.x, 1.0) * step(0.0, uvm.y) * step(uvm.y, 1.0);
  let mc = clamp(vec2i(pos.xz / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
  let ground = max(textureLoad(tH, mc, 0).r, U.b.x);
  let hag = pos.y - ground;
  let wnd = textureSampleLevel(tWind, sLin, uvm, 0.0);
  let gr = textureSampleLevel(tGrav, sLin, uvm, 0.0);
  // the wind up here: the ground wind near the ground, the prevailing wind (stronger) higher up
  let aloft = smoothstep(150.0, 900.0, hag);
  var horiz = mix(wnd.xy * inMap + U.wind.xy * (1.0 - inMap), U.wind.xy * 1.6, aloft);
  // the powers' winds reach up into it: a driven wind (fading out with height), and a whirl's turning column, which
  // draws the air in at the bottom and carries it up its middle
  let low = 1.0 - smoothstep(300.0, 1400.0, hag);
  let pw = powerWind(pos.xz, horiz);
  horiz = mix(horiz, pw.v, low);
  let wh = whirlAt(pos.xz, 1.0);
  horiz += wh.xy * mix(0.5, 1.0, low);
  let old = textureLoad(tC, p, 0);
  // rising: over heat, inside growing cloud, in smoke (hot), up a whirl, where winds clash, where a lift raises the
  // air; sinking where gravity is heavy
  let lifted = lightAt(pos.xz).x;
  var rise = wnd.w * inMap * exp(-max(hag, 0.0) / 260.0) + old.y * 2.2 * smoothstep(1700.0, 1100.0, pos.y) - (gr.x - 1.0) * 3.0 * inMap * old.y
    + min(old.z, 2.0) * 1.6 * smoothstep(1500.0, 800.0, pos.y) + wh.z * smoothstep(1800.0, 900.0, pos.y) + pw.up * low
    + lifted * 7.0 * exp(-max(hag, 0.0) / 1200.0);
  // (wind pushed up a mountainside lifts the air with it: damp air cools into a cap of cloud on the windward side,
  // which may snow there; down the lee it sinks and clears)
  let hl = length(horiz);
  if (inMap > 0.5 && hl > 0.5 && hag < 900.0) {
    let upc = clamp(vec2i((pos.xz - horiz / hl * cellH) / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
    rise += hl * clamp((ground - max(textureLoad(tH, upc, 0).r, U.b.x)) / cellH, -0.5, 0.5) * exp(-max(hag, 0.0) / 350.0);
  }
  let back = pos - vec3f(horiz.x, rise, horiz.y) * dt;
  let buv = vec3f((back.x - bo) / bs, (back.z - bo) / bs, back.y / (LAYER * LAYERS));
  var c = textureSampleLevel(tC, sLin, buv, 0.0);
  // air that comes in over the edge of the box brings the weather with it
  let outside = max(max(-buv.x, buv.x - 1.0), max(-buv.y, buv.y - 1.0));
  let edge = smoothstep(-0.06, 0.0, outside);
  // (the weather's own cloud is drawn over the whole world by the sky, not held here: this air holds what the
  // land and the powers make)
  let humid = holds(pos.y) * U.sky.y;
  c = mix(c, vec4f(humid, 0.0, 0.0, 1.0), max(max(edge, dt / 240.0), step(U.b.w, 7.5)));     // (the first steps fill the whole box)

  var vap = c.x; var cloud = c.y; var smoke = c.z * exp(-dt * 0.03);
  if (hag < 0.0) { vap = 0.0; cloud = 0.0; smoke = 0.0; }
  // the layer just above the ground takes up vapour and smoke from it
  // (from all over the column's patch of ground, not its middle alone: a fire or a boiling pool is far smaller
  // than a column)
  if (hag >= 0.0 && hag < LAYER && inMap > 0.5) {
    var take = 0.0; var fume = 0.0;
    for (var j = 0; j < 4; j++) {
      for (var i = 0; i < 4; i++) {
        let q = pos.xz + (vec2f(f32(i), f32(j)) - 1.5) * cellH * 0.25;
        let qc = clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
        let s4 = textureLoad(tS, qc, 0);
        let open = step(0.01, textureLoad(tV, qc, 0).w);
        let boil = max(s4.y - 100.0, 0.0) * open;
        take += (open * 0.0012 + s4.x * 0.0004) * (1.0 + max(s4.y, 0.0) * 0.03) + boil * 0.004 + lifted * (open * 0.02 + 0.002);
        fume += s4.w;
      }
    }
    vap += dt * take / 16.0;
    smoke += dt * fume / 16.0;
  }
  // rain being called down: the air over that spot is loaded with water
  let call = U.sky.z * falloff(distance(pos.xz, U.rainAt.xy), U.sky.w) * smoothstep(350.0, 600.0, pos.y) * smoothstep(1500.0, 1100.0, pos.y);
  cloud += call * dt * 0.5;
  // vapour the air cannot hold turns to cloud; cloud in dry air turns back
  let cap = holds(pos.y);
  if (vap > cap) { let k = (vap - cap) * min(dt * 0.6, 1.0); vap -= k; cloud += k; }
  else { let k = min(cloud, (cap - vap) * min(dt * 0.05, 1.0)); cloud -= k; vap += k; }
  // heavy cloud rains out (the rain reaching the ground is added up by the next stage)
  let heavy = max(cloud - 0.55 * (1.0 - 0.6 * call), 0.0);
  cloud -= heavy * min(dt * 0.25, 1.0);
  // sunlight: how much gets here through the cloud and smoke toward the sun
  var through = 0.0;
  let sdir = vec3f(U.sun.x, U.sun.y, U.sun.z);
  for (var k = 1; k <= 4; k++) {
    let sp = pos + sdir * (f32(k) * 110.0);
    let s = textureSampleLevel(tC, sLin, vec3f((sp.x - bo) / bs, (sp.z - bo) / bs, sp.y / (LAYER * LAYERS)), 0.0);
    through += (s.y * 1.6 + s.z * 0.8) * step(sp.y, LAYER * LAYERS);
  }
  let light = exp(-through * 0.9);
  textureStore(oC, p, vec4f(max(vap, 0.0), clamp(cloud, 0.0, 4.0), clamp(smoke, 0.0, 6.0), light));
}
`
);
var SKY2D = (
  /* wgsl */
  `
${SIM_COMMON}
${CLOUD_COMMON}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var sLin : sampler;
@group(1) @binding(2) var oK : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = vec3i(textureDimensions(tC)); let p = vec2i(id.xy);
  if (p.x >= dim.x || p.y >= dim.y) { return; }
  let bs = boxSize(); let bo = boxOrigin();
  let pos = vec2f(bo + (f32(p.x) + 0.5) * bs / f32(dim.x), bo + (f32(p.y) + 0.5) * bs / f32(dim.y));
  var rain = 0.0; var cloud = 0.0; var smoke = 0.0; var shade = 0.0;
  let call = U.sky.z * falloff(distance(pos, U.rainAt.xy), U.sky.w);
  for (var k = 0; k < dim.z; k++) {
    let c = textureLoad(tC, vec3i(p, k), 0);
    cloud += c.y; smoke += c.z;
    rain += max(c.y - 0.55 * (1.0 - 0.6 * call), 0.0);
    // the shadow falls along the sun's rays, not straight down
    let y = (f32(k) + 0.5) * LAYER;
    let sp = vec3f(pos.x + U.sun.x / max(U.sun.y, 0.15) * y, y, pos.y + U.sun.z / max(U.sun.y, 0.15) * y);
    let s = textureSampleLevel(tC, sLin, vec3f((sp.x - bo) / bs, (sp.z - bo) / bs, sp.y / (LAYER * LAYERS)), 0.0);
    shade += s.y * 1.6 + s.z * 0.8;
  }
  textureStore(oK, p, vec4f(rain * 0.00016, exp(-shade * 0.55), cloud, smoke));
}
`
);
var FINE = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tFi : texture_2d<f32>;
@group(1) @binding(1) var tV : texture_2d<f32>;
@group(1) @binding(2) var tK : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var oFi : texture_storage_2d<rgba16float, write>;
const N = 512;
const CELL = 0.25;
fn wrap(v : vec2i) -> vec2i { return ((v % N) + N) % N; }
fn hashf(q : vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy);
  if (p.x >= N || p.y >= N) { return; }
  let dt = stepDt();
  let o = vec2i(U.fine.xy); let po = vec2i(U.fine.zw);
  let c = o + wrap(p - o);                               // which cell of the world this texel holds now
  if (c.x < po.x || c.y < po.y || c.x >= po.x + N || c.y >= po.y + N) { textureStore(oFi, p, vec4f(0.0)); return; }
  let q = (vec2f(c) + 0.5) * CELL;
  let size = U.a.z * U.a.w; let uv = q / size;
  let f0 = textureLoad(tFi, p, 0);
  let fL = textureLoad(tFi, wrap(p + vec2i(-1, 0)), 0); let fR = textureLoad(tFi, wrap(p + vec2i(1, 0)), 0);
  let fD = textureLoad(tFi, wrap(p + vec2i(0, -1)), 0); let fU = textureLoad(tFi, wrap(p + vec2i(0, 1)), 0);
  let vw = textureSampleLevel(tV, sLin, uv, 0.0);
  let water = vw.w * step(vw.z, 0.01);                 // (open water: none ripples under ice)
  let rain = textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w;
  let wnd2 = textureSampleLevel(tWind, sLin, uv, 0.0).xy; let wind = length(wnd2);

  // footprints: pressed in where a foot comes down; slowly filled by wind, rain and time
  var tread = f0.x * (1.0 - dt * (0.004 + 0.002 * max(wind - 5.0, 0.0) + rain * 300.0));
  if (U.foot.z > 0.0) { tread = max(tread, U.foot.z * falloff(distance(q, U.foot.xy), 0.24)); }
  // ripples: a small wave equation on the water, stirred by wading, by rain and by wind
  var hgt = f0.y; var vel = f0.z;
  if (water > 0.02) {
    vel += dt * 60.0 * (fL.y + fR.y + fD.y + fU.y - 4.0 * hgt);
    vel *= exp(-dt * 1.1);
    vel += U.foot.w * falloff(distance(q, U.foot.xy), 0.6) * dt * 14.0;
    let drop = step(1.0 - min(rain * 900.0, 0.2) * dt * 30.0, hashf(q + U.a.y * 7.13));
    vel -= drop * 0.9;
    // (the wind raises short crests that lie across it and run down wind, bigger over open water, not a random fizz)
    let crest = sin(dot(q - U.fine.xy * ${FINE_CELL}, wnd2 / max(wind, 0.1)) * 5.2 - U.a.y * 10.1 + 4.0 * vnoise(q * 0.45));
    vel += crest * smoothstep(1.5, 8.0, wind) * min(water / 0.2, 1.0) * dt * 1.2;
    hgt = clamp(hgt + dt * vel, -0.25, 0.25);
  } else { hgt *= 0.8; vel *= 0.8; }
  // grass and loose things brushed aside where the player passes
  // (grass brushed aside stays bent for a minute and more: a trail is left through tall grass)
  let brushed = max(f0.w * exp(-dt / 90.0), falloff(distance(q, U.foot.xy), 0.7) * U.c1.x);
  textureStore(oFi, p, vec4f(tread, hgt, vel, brushed));
}
`
);
var LIGHT = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tSh : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var sLin : sampler;
@group(1) @binding(4) var oSh : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let ns = i32(textureDimensions(tSh).x); let p = vec2i(id.xy);
  if (p.x >= ns || p.y >= ns) { return; }
  let n = i32(U.a.w); let k = n / ns; let c = p * k; let m = vec2i(n - 1);
  let h00 = textureLoad(tH, c, 0).r; let h10 = textureLoad(tH, min(c + vec2i(1, 0), m), 0).r;
  let h01 = textureLoad(tH, min(c + vec2i(0, 1), m), 0).r; let h11 = textureLoad(tH, min(c + vec2i(1, 1), m), 0).r;
  let h = 0.25 * (h00 + h10 + h01 + h11);
  let size = U.a.z * U.a.w; let cs = size / f32(ns);
  let uv = (vec2f(p) + 0.5) / f32(ns);
  let sd = normalize(U.sun.xyz);
  let hl = max(length(sd.xz), 0.001); let dir = sd.xz / hl; let climb = sd.y / hl;
  let d1 = cs * 1.0; let d2 = cs * 6.0;
  let v1 = textureSampleLevel(tSh, sLin, uv + dir * (d1 / size), 0.0);
  let v2 = textureSampleLevel(tSh, sLin, uv + dir * (d2 / size), 0.0);
  let s1 = v1.x - climb * d1; let s2 = v2.x - climb * d2;
  // (at the rim of the map nothing lies beyond to cast a shadow)
  let q = uv + dir * (d1 / size);
  let inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
  let top = max(h, max(s1, s2) * inside + (1.0 - inside) * -1000.0);
  let mm = vec2i(ns - 1);
  let blur = 0.25 * (textureLoad(tSh, max(p - vec2i(1, 0), vec2i(0)), 0).z + textureLoad(tSh, min(p + vec2i(1, 0), mm), 0).z
                   + textureLoad(tSh, max(p - vec2i(0, 1), vec2i(0)), 0).z + textureLoad(tSh, min(p + vec2i(0, 1), mm), 0).z);
  // tree crowns: their shade is handed on the same way, but kept apart (it is dappled, not solid)
  let crown = h + 8.5 * smoothstep(0.10, 0.35, textureLoad(tX, c, 0).y);
  let shade = max(crown, max(v1.w - climb * d1, v2.w - climb * d2) * inside + (1.0 - inside) * -1000.0);
  textureStore(oSh, p, vec4f(top, top - h, mix(blur, h, 0.07), shade));
}
`
);
var COVER = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tL : texture_2d<f32>;
@group(1) @binding(1) var tV : texture_2d<f32>;
@group(1) @binding(2) var tE : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;      // (the same coarse grid: the wind as it blows here, for the game to read back)
@group(1) @binding(4) var oCover : texture_storage_2d<rgba16float, write>;
// Four fixed reads per coarse cell (the phone's benchmark showed reads inside a counted loop cost many times more).
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let nc = i32(textureDimensions(oCover).x); let p = vec2i(id.xy);
  if (p.x >= nc || p.y >= nc) { return; }
  let k = i32(U.a.w) / nc; let h = k / 2; let q = p * k + vec2i(k / 4);
  let l = textureLoad(tL, q, 0) + textureLoad(tL, q + vec2i(h, 0), 0) + textureLoad(tL, q + vec2i(0, h), 0) + textureLoad(tL, q + vec2i(h, h), 0);
  let w = textureLoad(tV, q, 0) + textureLoad(tV, q + vec2i(h, 0), 0) + textureLoad(tV, q + vec2i(0, h), 0) + textureLoad(tV, q + vec2i(h, h), 0);
  let dent = textureLoad(tE, q, 0).y + textureLoad(tE, q + vec2i(h, 0), 0).y + textureLoad(tE, q + vec2i(0, h), 0).y + textureLoad(tE, q + vec2i(h, h), 0).y;
  let wd = textureLoad(tWind, p, 0).xy;
  textureStore(oCover, p, vec4f((l.x + l.y + w.z - dent) * 0.25, w.w * 0.25, wd.x, wd.y));
}
`
);
var CHANGES = (
  /* wgsl */
  `
@group(0) @binding(0) var tH : texture_2d<f32>;
@group(0) @binding(1) var tD : texture_2d<f32>;
@group(0) @binding(2) var tV : texture_2d<f32>;
@group(0) @binding(3) var tL : texture_2d<f32>;
@group(0) @binding(4) var tS : texture_2d<f32>;
@group(0) @binding(5) var tX : texture_2d<f32>;
@group(0) @binding(6) var tE : texture_2d<f32>;
@group(0) @binding(7) var tB : texture_2d<f32>;
@group(0) @binding(8) var tGr : texture_2d<f32>;
@group(0) @binding(9) var tG0 : texture_2d<f32>;     // the ground as built
@group(0) @binding(10) var tL0 : texture_2d<f32>;    // sand, snow, water, ice as built
@group(0) @binding(11) var tO : texture_2d<f32>;     // fuel, crowns, flowers, grass as built
@group(0) @binding(12) var<storage, read_write> tiles : array<atomic<u32>>;
@group(0) @binding(13) var<uniform> P : vec4u;       // cells across, cells across a piece, pieces across, stride
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy * P.w);
  if (p.x >= i32(P.x) || p.y >= i32(P.x)) { return; }
  let l0 = textureLoad(tL0, p, 0); let o = textureLoad(tO, p, 0);
  let built = textureLoad(tG0, p, 0).r + l0.x + l0.y + l0.w;
  let v = textureLoad(tV, p, 0); let s = textureLoad(tS, p, 0); let x = textureLoad(tX, p, 0); let e = textureLoad(tE, p, 0);
  let l = textureLoad(tL, p, 0); let b = textureLoad(tB, p, 0); let gr = textureLoad(tGr, p, 0);
  var c = abs(textureLoad(tH, p, 0).r - built) / 0.25;                 // raised, dug, drifted deep, frozen over
  c = max(c, abs(textureLoad(tD, p, 0).r - l0.z) / 0.3);               // flooded or drained
  c = max(c, abs(v.z - l0.w) / 0.2);                                   // ice
  c = max(c, max(max(o.r - s.z, 0.0) / 0.3, s.w / 0.05));               // burnt, or burning
  c = max(c, max(max(x.x / 0.2, x.z / 0.1), abs(o.g - x.y) / 0.3));     // charred, glass, leaves torn from the trees
  c = max(c, l.w / 0.05);                                              // ash
  c = max(c, max(abs(o.b - b.x) / 0.25, b.z / 0.3));                    // flowers torn out, grown, scorched
  c = max(c, abs(o.a - gr.x) / 0.25);                                  // grass mown, burnt, grown
  c = max(c, max(max(e.x / 0.2, e.y / 0.2), e.z / 0.3));               // cracked, pressed down, flattened
  if (c >= 1.0) { let t = vec2u(p) / P.y; atomicAdd(&tiles[t.y * P.z + t.x], 1u); }
}
`
);
var FOLK_POINTS = 384;
var FOLK_OUT = 5;
var FOLK_PROBE = (
  /* wgsl */
  `
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var tGrav : texture_2d<f32>;
@group(1) @binding(7) var tE : texture_2d<f32>;
@group(1) @binding(8) var tL : texture_2d<f32>;
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var<storage, read_write> pts : array<vec4f>;
@group(1) @binding(11) var<storage, read_write> outF : array<vec4f>;
fn at(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  return textureLoad(t, clamp(vec2i(floor(q / U.a.z)), vec2i(0), m), 0);
}
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) li : u32) {
  let n = u32(pts[0].x); let size = U.a.z * U.a.w;
  for (var i = li; i < n; i += 64u) {
    let P = pts[i + 1u]; let q = P.xy; let r = P.z; let uv = q / size;
    var ice = 0.0; var fire = 0.0; var temp = -100.0; var wet = 0.0; var chr = 0.0; var flat = 0.0; var fuel = 1.0;
    // (a house looks at five spots over its floor; anything else at one)
    let taps = select(1, 5, r > 1.5);
    for (var k = 0; k < taps; k++) {
      var o = vec2f(0.0);
      if (k == 1) { o = vec2f(r, 0.0); } else if (k == 2) { o = vec2f(-r, 0.0); } else if (k == 3) { o = vec2f(0.0, r); } else if (k == 4) { o = vec2f(0.0, -r); }
      let p = q + o * 0.7;
      let s = at(tS, p); let x = at(tX, p); let v = at(tV, p); let e = at(tE, p);
      ice = max(ice, v.z); fire = max(fire, s.w); temp = max(temp, s.y); wet = max(wet, s.x);
      chr = max(chr, x.x); flat = max(flat, e.z); fuel = min(fuel, s.z);
    }
    let solid = bil(tH, q).r; let depth = at(tD, q).r;
    let v = textureSampleLevel(tV, sLin, uv, 0.0);
    let wh = whirlAt(q, 1.0);
    let wF = textureSampleLevel(tWind, sLin, uv, 0.0); let pw = powerWind(q, wF.xy);
    let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
    let sh = shockAt(q);
    let b = i * ${FOLK_OUT}u;
    outF[b] = vec4f(solid, depth, ice, fire);
    outF[b + 1u] = vec4f(temp, wet, pw.v + wh.xy);
    outF[b + 2u] = vec4f(gr.x, gr.y, gr.z + (wh.z + pw.up) * 1.4, gr.w);
    outF[b + 3u] = vec4f(chr, flat, v.x, v.y);
    outF[b + 4u] = vec4f(sh.xy, at(tL, q).y, fuel);
  }
}
`
);
var FOLK_FUEL = (
  /* wgsl */
  `
@group(0) @binding(0) var tIn : texture_2d<f32>;
@group(0) @binding(1) var tOut : texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<storage, read> rects : array<vec4f>;     // cell x, cell z, cells wide, cells deep | fuel, which, -, -
// (which 0: the S field, its fuel raised and its damp dried; which 1: the L field, the snow on it cleared, for a house
// stands under its own roof, and snow on the ground there would keep it from burning)
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) lid : vec3u) {
  let r = rects[wg.x * 2u]; let f = rects[wg.x * 2u + 1u];
  if (f32(lid.x) >= r.z || f32(lid.y) >= r.w) { return; }
  let slot = vec2i(i32(wg.x % 8u), i32(wg.x / 8u)) * 8 + vec2i(lid.xy);
  var s = textureLoad(tIn, slot, 0);
  if (f.y < 0.5) { s.z = max(s.z, f.x); s.x = min(s.x, 0.15); } else { s.y = 0.0; }
  textureStore(tOut, vec2i(r.xy) + vec2i(lid.xy), s);
}
`
);

// src/gpu/sim.js
var F16 = "rgba16float";
var R32 = "r32float";
var BYTES = { rgba16float: 8, r32float: 4, rgba32float: 16 };
var KEEP = ["L", "D", "H", "V", "S", "X", "G", "E", "B", "Gr"];
var KEEP_MOST = 48;
var UNF = "unfilterable-float";
var MAX_BRUSHES = 8;
var CYCLE = 8;
var SHIFT_PARTICLES = (
  /* wgsl */
  `
struct Particle { pos : vec3f, life : f32, vel : vec3f, kind : f32 }
struct U { d : vec4f }
@group(0) @binding(0) var<uniform> u : U;
@group(0) @binding(1) var<storage, read_write> parts : array<Particle>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u) {
  let i = id.x; if (i >= arrayLength(&parts)) { return; }
  var p = parts[i];
  if (p.life <= 0.0) { return; }
  p.pos.x -= u.d.x; p.pos.z -= u.d.y;
  if (p.pos.x < 0.0 || p.pos.z < 0.0 || p.pos.x > u.d.z || p.pos.z > u.d.z) { p.life = 0.0; }
  parts[i] = p;
}
`
);
var ALWAYS = { "clouds": [4, 1], "rain and shadow": [4, 2], "cover": [4, 3], "flowers": [4, 3] };
var SCHEDULES = [
  { ...ALWAYS },
  { ...ALWAYS, "sand and snow": [2, 0], "water flux": [2, 1], "water depth": [2, 1], "ground state": [2, 1] },
  { ...ALWAYS, "sand and snow": [4, 0], "water flux": [2, 1], "water depth": [2, 1], "ground state": [4, 2] }
];
var SLABS = { "clouds": 4 };
var Field = class {
  // n: cells per side; depth > 1 makes it a box (a 3D texture)
  constructor(device, name, n, format, depth = 1) {
    this.name = name;
    this.n = n;
    this.depth = depth;
    this.format = format;
    this.dims = [n, n, depth];
    this.sched = SCHEDULES.map(() => [1, 0]);
    this.tex = [0, 1].map((i) => {
      const t = device.createTexture({ label: name + " " + "ab"[i], size: this.dims, dimension: depth > 1 ? "3d" : "2d", format, usage: USE.sim });
      t.view = t.createView();
      return t;
    });
  }
  // Index of the current copy at the start of step s, under schedule k.
  curAt(s, k) {
    const [period, phase] = this.sched[k];
    return s <= phase ? 0 : Math.ceil((s - phase) / period) & 1;
  }
  old(s, k) {
    return this.tex[this.curAt(s, k)];
  }
  target(s, k) {
    return this.tex[1 - this.curAt(s, k)];
  }
  // the copy a stage running at step s writes
  after(s, k) {
    return this.tex[this.curAt(s + 1, k)];
  }
  // the current copy once step s is done
};
var Sim = class _Sim {
  constructor(gpu2) {
    this.gpu = gpu2;
    this.device = gpu2.device;
    this.steps = 0;
    this.fields = {};
    this.specs = [];
    this.sets = [];
    this.stages = [];
    this.kept = /* @__PURE__ */ new Map();
    this.schedule = 0;
    this.wantSchedule = 0;
    this.off = /* @__PURE__ */ new Set();
  }
  field(name, n, format, depth = 1) {
    return this.fields[name] = new Field(this.device, name, n, format, depth);
  }
  // Declares a stage. inputs: list of { f: Field | texture, fresh?: bool, type? } ; outputs: list of Field.
  // "fresh" inputs are read as they are after this step (for stages that look at the result of others).
  declare(name, code, inputs, outputs, { samplers = 0, buffers = [] } = {}) {
    this.specs.push({ name, code, inputs, outputs, samplers, buffers });
  }
  // Compiles the stages and makes the bind groups for every schedule and every step of the cycle.
  async build(progress) {
    for (let k = 0; k < SCHEDULES.length; k++) for (const sp of this.specs) for (const o of sp.outputs) o.sched[k] = SCHEDULES[k][sp.name] || [1, 0];
    const pipes = /* @__PURE__ */ new Map();
    let done = 0;
    for (const sp of this.specs) {
      const entries = [];
      let b = 0;
      for (const i of sp.inputs) entries.push(L.tex(b++, "c", i.type || (i.f.format === F16 ? "float" : UNF), i.f.depth > 1 ? "3d" : "2d"));
      for (let k = 0; k < sp.samplers; k++) entries.push(L.samp(b++, "c"));
      for (const o of sp.outputs) entries.push(L.store(b++, o.format, o.depth > 1 ? "3d" : "2d"));
      for (const bf of sp.buffers) entries.push(L.buf(b++, "c"));
      sp.layout = layout(this.device, sp.name, entries);
      for (let k = 0; k < SCHEDULES.length; k++) {
        const [period, phase] = SCHEDULES[k][sp.name] || [1, 0], key = sp.name + "|" + period + "|" + phase;
        if (!pipes.has(key)) pipes.set(key, await computePipeline(
          this.device,
          sp.name + " x" + period,
          [this.lU, sp.layout],
          sp.code.replaceAll("STAGE_PERIOD", period.toFixed(1)).replaceAll("STAGE_PHASE", String(phase))
        ));
      }
      progress(++done / this.specs.length, "Preparing the world: " + sp.name);
    }
    for (let k = 0; k < SCHEDULES.length; k++) {
      const set = [];
      for (const sp of this.specs) {
        const [period, phase] = SCHEDULES[k][sp.name] || [1, 0];
        const groups = [];
        for (let s = 0; s < CYCLE; s++) {
          const res = [];
          for (const i of sp.inputs) res.push(i.f instanceof Field ? (i.fresh ? i.f.after(s, k) : i.f.old(s, k)).view : i.f.view);
          for (let j = 0; j < sp.samplers; j++) res.push(this.sLin);
          for (const o of sp.outputs) res.push(o.target(s, k).view);
          for (const bf of sp.buffers) res.push(bf);
          groups.push(bindGroup(this.device, `${sp.name} ${k}.${s}`, sp.layout, res));
        }
        const o0 = sp.outputs[0], slabs = SLABS[sp.name] || 0;
        set.push({
          name: sp.name,
          pipeline: pipes.get(sp.name + "|" + period + "|" + phase),
          groups,
          outputs: sp.outputs,
          period,
          phase,
          slabs,
          dispatch: !o0 ? [1, 1, 1] : o0.depth > 1 ? [Math.ceil(o0.n / 4), Math.ceil(o0.n / 4 / (slabs || 1)), Math.ceil(o0.depth / 4)] : [Math.ceil(o0.n / 8), Math.ceil(o0.n / 8), 1]
        });
      }
      this.sets.push(set);
    }
    this.stages = this.sets[0];
    this.particleStageName = "particles";
  }
  // Asks for a coarser or finer schedule; it takes over at the next step where all schedules agree on the copies.
  setSchedule(k) {
    this.wantSchedule = Math.max(0, Math.min(SCHEDULES.length - 1, k));
  }
  async load(map2, progress = () => {
  }) {
    const { device } = this;
    const n = map2.n;
    this.n = n;
    this.map = map2;
    this.sLin = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.tGround = texture2D(device, "ground", n, n, "r32float", USE.still);
    const Lf = this.field("L", n, F16), D = this.field("D", n, R32), H = this.field("H", n, R32), V = this.field("V", n, F16), F = this.field("F", n, F16);
    const S = this.field("S", n, F16), X = this.field("X", n, F16), A = this.field("A", n, F16), M = this.field("M", n, F16);
    const nw = Math.max(64, n >> 2);
    const Wind = this.field("wind", nw, F16), Grav = this.field("grav", nw, F16);
    const nc = n >= 1024 ? 96 : 48;
    const C2 = this.field("C", nc, F16, 24), K = this.field("K", nc, F16);
    const Fi = this.field("Fi", FINE_N, F16);
    const Cover = this.field("cover", nw, F16);
    const Sh = this.field("Sh", n >> 1, F16);
    const Gd = this.field("G", n, R32);
    const E = this.field("E", n, F16);
    const B = this.field("B", n, F16);
    const Gr = this.field("Gr", n, F16);
    this.tOrig = texture2D(device, "as built", n, n, "rgba8unorm", USE.still);
    const Orig = { f: this.tOrig, type: "float" };
    this.tL0 = texture2D(device, "layers as built", n, n, "rgba16float", USE.still);
    const L0 = { f: this.tL0, type: "float" };
    this.hasFlowers = true;
    this.floraOn = false;
    this.flora = new Float32Array(4);
    this.flowerBuf = device.createBuffer({ label: "flowers near", size: FLORA_GRID * FLORA_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX });
    this.giantsOn = false;
    this.flora2 = new Float32Array(4);
    this.giantBuf = device.createBuffer({ label: "giants near", size: GIANT_GRID * GIANT_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX });
    this.hasGrass = true;
    this.grassOn = false;
    this.flora3 = new Float32Array(4);
    this.grassBuf = device.createBuffer({ label: "grass near", size: GRASS_GRID * GRASS_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX });
    const kn = n;
    this.tKind = texture2D(device, "flower kinds, grass, damp", kn, kn, "rgba8unorm", USE.still);
    this.stills = [{ tex: this.tGround, name: "ground", bytes: 4 }, { tex: this.tOrig, name: "orig", bytes: 4 }, { tex: this.tL0, name: "L0", bytes: 8 }, { tex: this.tKind, name: "kind", bytes: 4 }];
    for (const st of this.stills) this.writeRect(st.tex, n, 1, st.bytes, this.makeRect(st.name, n, 1, { i0: 0, j0: 0, w: n, h: n }), { i0: 0, j0: 0, w: n, h: n });
    const Kind = { f: this.tKind, type: "float" };
    this.fineOrigin = [0, 0];
    this.finePrev = [0, 0];
    this.ubo = uniformBuffer(device, "sim", SIM_FLOATS);
    this.lU = layout(device, "sim uniforms", [L.ubo(0, "c")]);
    this.bgU = bindGroup(device, "sim uniforms", this.lU, [this.ubo]);
    const G3 = { f: this.tGround, type: UNF };
    const fresh = (f) => ({ f, fresh: true });
    this.maxParticles = 65536;
    this.particleCount = this.maxParticles;
    this.particleBuf = device.createBuffer({ label: "particles", size: this.maxParticles * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    this.censusBuf = device.createBuffer({ label: "particle census", size: CENSUS_SLOTS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.census = new Uint32Array(CENSUS_SLOTS);
    this.seeThrough = 0;
    this.puffs = 0;
    this.particleGate = 1;
    this.smallGate = 1;
    this.probeBuf = device.createBuffer({ label: "probe", size: PROBES * PROBE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.probeBytes = PROBES * PROBE_FLOATS * 4;
    this.probeRead = [0, 1, 2].map((i) => ({ buf: device.createBuffer({ label: "probe read " + i, size: this.probeBytes + CENSUS_SLOTS * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }));
    this.probe = new Float32Array(PROBES * PROBE_FLOATS);
    this.probePoints = new Float32Array(PROBES * 2);
    this.probeHold = 0;
    this.folkIn = device.createBuffer({ label: "folk points", size: (FOLK_POINTS + 1) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.folkOut = device.createBuffer({ label: "folk probe", size: FOLK_POINTS * FOLK_OUT * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.folkRead = [0, 1, 2].map((i) => ({ buf: device.createBuffer({ label: "folk read " + i, size: FOLK_POINTS * FOLK_OUT * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }));
    this.folkPoints = new Float32Array((FOLK_POINTS + 1) * 4);
    this.folkN = 0;
    this.folkData = new Float32Array(FOLK_POINTS * FOLK_OUT * 4);
    this.folkSeq = 0;
    this.folkGot = -1;
    this.folkGen = 0;
    this.streams = new Float32Array(32);
    this.coverRead = { buf: device.createBuffer({ label: "cover read", size: nw * nw * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false, pending: false };
    this.cover = new Float32Array(nw * nw);
    this.coverWater = new Float32Array(nw * nw);
    this.coverWind = new Float32Array(nw * nw * 2);
    this.coverN = nw;
    this.coverFresh = false;
    if (!_Sim.halfTable) {
      const t = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) {
        const sg = i & 32768 ? -1 : 1, e = i >> 10 & 31, m = i & 1023;
        t[i] = e === 0 ? sg * Math.pow(2, -14) * (m / 1024) : e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + m / 1024);
      }
      _Sim.halfTable = t;
    }
    this.declare("gravity", GRAVITY2, [{ f: Grav, type: UNF }], [Grav]);
    this.declare("wind", WIND2, [{ f: Wind }, { f: H }, { f: S }, { f: X }], [Wind], { samplers: 1 });
    this.declare("water flux", WATER_FLUX, [{ f: H }, { f: D }, { f: V }, { f: F }, { f: Grav }, { f: Wind }], [F], { samplers: 1 });
    this.declare("water depth", WATER_DEPTH, [{ f: H }, { f: D }, { f: V }, fresh(F), { f: Lf }, { f: S }, { f: M }, { f: Grav }, { f: K }, L0], [D, V], { samplers: 1 });
    this.declare("sand and snow", GRANULAR, [{ f: Gd }, { f: Lf }, { f: V }, { f: S }, { f: X }, { f: A }, { f: M }, { f: Wind }, { f: Grav }, { f: K }, L0, { f: H }], [Lf, A, M, H], { samplers: 1 });
    this.declare("ground state", GROUND, [{ f: H }, { f: Lf }, { f: V }, { f: S }, { f: X }, { f: A }, { f: Wind }, { f: K }, G3, { f: E }, Orig, { f: M }, Kind, { f: Sh }], [S, X, Gd, E], { samplers: 1 });
    this.declare("clouds", CLOUDS, [{ f: C2 }, { f: H }, { f: V }, { f: S }, { f: Wind }, { f: Grav }], [C2], { samplers: 1 });
    this.declare("rain and shadow", SKY2D, [{ f: C2 }], [K], { samplers: 1 });
    this.declare("fine detail", FINE, [{ f: Fi }, { f: V }, { f: K }, { f: Wind }], [Fi], { samplers: 1 });
    this.declare("cover", COVER, [fresh(Lf), fresh(V), fresh(E), fresh(Wind)], [Cover]);
    this.declare("light", LIGHT, [fresh(H), { f: Sh }, { f: X }], [Sh], { samplers: 1 });
    this.declare("flowers", FLOWERS, [{ f: B }, { f: S }, { f: Wind }, { f: Grav }, { f: V }, { f: H }, Kind, Orig, { f: Gr }], [B, Gr], { samplers: 1 });
    this.declare("flowers near", FLOWERS_NEAR, [fresh(H), fresh(B), fresh(S), fresh(Wind), fresh(Grav), fresh(E), fresh(M), { f: Sh }, fresh(V), Kind, fresh(Gr)], [], { samplers: 1, buffers: [this.flowerBuf] });
    this.declare("giants near", GIANTS_NEAR, [fresh(H), fresh(B), fresh(S), fresh(Wind), fresh(Grav), fresh(E), fresh(M), { f: Sh }, fresh(V), Kind, fresh(Gr)], [], { samplers: 1, buffers: [this.giantBuf] });
    this.declare("grass near", GRASS_NEAR, [fresh(H), fresh(S), fresh(X), fresh(Wind), fresh(Grav), fresh(E), fresh(M), { f: Sh }, fresh(V), Kind, fresh(Gr), fresh(Fi)], [], { samplers: 1, buffers: [this.grassBuf] });
    this.declare("particles", PARTICLES, [fresh(H), fresh(D), fresh(V), fresh(S), fresh(A), fresh(M), fresh(Wind), fresh(Grav), { f: K }, fresh(X), fresh(B), Kind, fresh(Gr)], [], { samplers: 1, buffers: [this.particleBuf, this.censusBuf] });
    this.declare("probe", PROBE, [fresh(H), fresh(D), fresh(V), fresh(Lf), fresh(S), fresh(M), fresh(Wind), fresh(Grav), fresh(A), { f: K }], [], { samplers: 1, buffers: [this.probeBuf] });
    this.declare("folk probe", FOLK_PROBE, [fresh(H), fresh(D), fresh(V), fresh(S), fresh(X), fresh(Wind), fresh(Grav), fresh(E), fresh(Lf)], [], { samplers: 1, buffers: [this.folkIn, this.folkOut] });
    await this.build(progress);
    this.reset();
  }
  // What a field (or a picture that never changes) holds as the map was built, over a rectangle of its cells
  // (r: { i0, j0, w, h }); f: the field's cells per side, depth its layers. Returns the data, or null for all zeros.
  makeRect(name, fn, depth, r) {
    const map2 = this.map, n = this.n, { i0, j0, w, h } = r, W = w * h;
    const lp = this.lapse, t0 = map2.meta.airTemp, cold = map2.meta.coldest === void 0 ? -40 : map2.meta.coldest;
    const each = (ch, Arr, fn2) => {
      const d = new Arr(W * ch);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) fn2(d, (j * w + i) * ch, (j0 + j) * n + i0 + i);
      return d;
    };
    const ly = map2.layers, so = map2.soil, ice = map2.ice, g = map2.ground, t = _Sim.halfTable;
    switch (name) {
      case "L":
        return each(4, Uint16Array, (d, o, k) => {
          d[o] = toHalf(ly[k * 4]);
          d[o + 1] = toHalf(ly[k * 4 + 1]);
          d[o + 2] = toHalf(ly[k * 4 + 2]);
        });
      case "D":
        return each(1, Float32Array, (d, o, k) => {
          d[o] = ly[k * 4 + 3];
        });
      // the solid surface must agree exactly with what the 16-bit sand and snow hold
      case "H":
        return each(1, Float32Array, (d, o, k) => {
          d[o] = g[k] + t[toHalf(ly[k * 4])] + t[toHalf(ly[k * 4 + 1])] + (ice ? t[toHalf(ice[k])] : 0);
        });
      case "V":
        return each(4, Uint16Array, (d, o, k) => {
          d[o + 3] = toHalf(ly[k * 4 + 3]);
          if (ice) d[o + 2] = toHalf(ice[k]);
        });
      // (the air cools with height; on the highest peaks of a world no colder than the place's coldest)
      case "S":
        return each(4, Uint16Array, (d, o, k) => {
          d[o] = toHalf(so[k * 4 + 2]);
          d[o + 1] = toHalf(Math.max(cold, t0 - Math.max(0, g[k]) * lp));
          d[o + 2] = toHalf(so[k * 4]);
        });
      case "X":
        return each(4, Uint16Array, (d, o, k) => {
          d[o + 1] = toHalf(so[k * 4 + 3]);
        });
      case "G":
      case "ground":
        return each(1, Float32Array, (d, o, k) => {
          d[o] = g[k];
        });
      // flowers: as thick as the map says, with all their petals
      case "B": {
        const bl = map2.bloom;
        if (!bl) return null;
        const one = toHalf(1);
        return each(4, Uint16Array, (d, o, k) => {
          if (bl[k]) {
            d[o] = toHalf(bl[k] / 255);
            d[o + 1] = one;
          }
        });
      }
      case "Gr": {
        const tl = map2.tall;
        if (!tl) return null;
        return each(4, Uint16Array, (d, o, k) => {
          if (tl[k]) d[o] = toHalf(tl[k] / 255);
        });
      }
      case "wind": {
        const d = new Uint16Array(W * 4), wx = toHalf(map2.meta.wind[0]), wz = toHalf(map2.meta.wind[1]);
        for (let q = 0; q < W; q++) {
          d[q * 4] = wx;
          d[q * 4 + 1] = wz;
        }
        return d;
      }
      case "grav": {
        const d = new Uint16Array(W * 4), one = toHalf(1);
        for (let q = 0; q < W; q++) d[q * 4] = one;
        return d;
      }
      // lit everywhere to begin with; the shadows grow in over the first frames
      case "Sh": {
        const s2 = n / fn, d = new Uint16Array(W * 4);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const c = (j0 + j) * s2 * n + (i0 + i) * s2, hh = toHalf(g[c] + ly[c * 4] + ly[c * 4 + 1]), o = (j * w + i) * 4;
          d[o] = hh;
          d[o + 2] = hh;
          d[o + 3] = hh;
        }
        return d;
      }
      // as built: fuel, crowns, flowers, grass (what bloom and rewind bring back)
      case "orig": {
        const bl = map2.bloom, tl = map2.tall;
        return each(4, Uint8Array, (d, o, k) => {
          d[o] = Math.round(255 * Math.min(1, so[k * 4]));
          d[o + 1] = Math.round(255 * Math.min(1, so[k * 4 + 3]));
          d[o + 2] = bl ? bl[k] : 0;
          d[o + 3] = tl ? tl[k] : 0;
        });
      }
      // ... and the sand, snow, water and ice as built (what turning time back brings back)
      case "L0":
        return each(4, Uint16Array, (d, o, k) => {
          d[o] = toHalf(ly[k * 4]);
          d[o + 1] = toHalf(ly[k * 4 + 1]);
          d[o + 2] = toHalf(ly[k * 4 + 3]);
          d[o + 3] = ice ? toHalf(ice[k]) : 0;
        });
      // which kind of flower grows here; how tall the grass grew; how damp the water under it keeps the ground
      case "kind": {
        const bk = map2.bloomKind, tl = map2.tall, dp = map2.damp;
        return each(4, Uint8Array, (d, o, k) => {
          if (bk) d[o] = bk[k];
          if (tl) d[o + 1] = tl[k];
          if (dp) d[o + 2] = dp[k];
        });
      }
    }
    return null;
  }
  writeRect(tex, fn, depth, bytes, data, r) {
    if (!data) data = this._zeros(r.w * r.h * depth * bytes);
    this.device.queue.writeTexture({ texture: tex, origin: [r.i0, r.j0, 0] }, data, { bytesPerRow: r.w * bytes, rowsPerImage: r.h }, [r.w, r.h, depth]);
  }
  _zeros(bytes) {
    if (!this._z || this._z.byteLength < bytes) this._z = new Uint8Array(bytes);
    return this._z.subarray(0, bytes);
  }
  // How many metres one cell of a field covers (the air box and its map on the ground are twice the map's width).
  _fieldCell(f) {
    return (f.name === "C" || f.name === "K" ? 2 : 1) * this.map.size / f.n;
  }
  // Puts every field back to how the map was built. One field at a time, so little memory is held at once.
  reset() {
    this.resetGen = (this.resetGen || 0) + 1;
    this.folkGen++;
    const { map: map2 } = this;
    this.kept.clear();
    this._keep = null;
    this.lapse = map2.meta.airTemp / map2.meta.snowLine;
    for (const f of Object.values(this.fields)) {
      const r = { i0: 0, j0: 0, w: f.n, h: f.n }, data = this.makeRect(f.name, f.n, f.depth, r);
      for (const t of f.tex) this.writeRect(t, f.n, f.depth, BYTES[f.format], data, r);
    }
    if (this.particleBuf) this.device.queue.writeBuffer(this.particleBuf, 0, new Float32Array(this.maxParticles * 8));
    this.steps = 0;
    this.probeReady = false;
    this.schedule = this.wantSchedule;
    this.stages = this.sets[this.schedule];
  }
  // The window has moved through the world by (dx, dz) metres (whole steps; the map's arrays are already moved
  // along and filled): every field is moved along with it on the GPU, and what comes in is set as the map has it,
  // as reset() would. Fields are moved within their own two copies (the current one into the other, shifted, then
  // back whole), the pictures that never change through a scratch picture of their own format.
  shift(dx, dz) {
    this.folkGen++;
    const { device } = this, n = this.n;
    const strips = (fn, cellM) => {
      const di = Math.round(dx / cellM), dj = Math.round(dz / cellM), out = [];
      if (di > 0) out.push({ i0: fn - di, j0: 0, w: di, h: fn });
      else if (di < 0) out.push({ i0: 0, j0: 0, w: -di, h: fn });
      if (dj > 0) out.push({ i0: 0, j0: fn - dj, w: fn, h: dj });
      else if (dj < 0) out.push({ i0: 0, j0: 0, w: fn, h: -dj });
      return { di, dj, out };
    };
    const moved = (enc, a, b, fn, depth, di, dj) => enc.copyTextureToTexture({ texture: a, origin: [Math.max(di, 0), Math.max(dj, 0), 0] }, { texture: b, origin: [Math.max(-di, 0), Math.max(-dj, 0), 0] }, [fn - Math.abs(di), fn - Math.abs(dj), depth]);
    const enc1 = device.createCommandEncoder({ label: "window moves 1" }), enc2 = device.createCommandEncoder({ label: "window moves 2" }), fills = [], othOf = {};
    const s = this.steps, k = this.schedule;
    for (const f of Object.values(this.fields)) {
      if (f.name === "Fi") continue;
      const { di, dj, out } = strips(f.n, this._fieldCell(f)), cur = f.tex[f.curAt(s, k)], oth = f.tex[1 - f.curAt(s, k)];
      moved(enc1, cur, oth, f.n, f.depth, di, dj);
      othOf[f.name] = oth;
      for (const r of out) fills.push([oth, f, r]);
      enc2.copyTextureToTexture({ texture: oth }, { texture: cur }, f.dims);
    }
    if (!this.scratch) this.scratch = {};
    const stillFills = [];
    for (const st of this.stills) {
      const fmt = st.tex.format;
      if (!this.scratch[fmt]) this.scratch[fmt] = device.createTexture({ label: "scratch " + fmt, size: [n, n], format: fmt, usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST });
      const { di, dj, out } = strips(n, this.map.cell);
      moved(enc1, st.tex, this.scratch[fmt], n, 1, di, dj);
      enc1.copyTextureToTexture({ texture: this.scratch[fmt] }, { texture: st.tex }, [n, n, 1]);
      for (const r of out) stillFills.push([st, r]);
    }
    device.queue.submit([enc1.finish()]);
    for (const [t, f, r] of fills) this.writeRect(t, f.n, f.depth, BYTES[f.format], this.makeRect(f.name, f.n, f.depth, r), r);
    for (const [st, r] of stillFills) this.writeRect(st.tex, n, 1, st.bytes, this.makeRect(st.name, n, 1, r), r);
    if (this.kept.size) this._restore(dx, dz, othOf);
    device.queue.submit([enc2.finish()]);
    this._shiftParticles(dx, dz);
    const fc = dx / FINE_CELL, fz = dz / FINE_CELL;
    this.fineOrigin[0] -= fc;
    this.fineOrigin[1] -= fz;
    this.finePrev[0] -= fc;
    this.finePrev[1] -= fz;
    const nw = this.coverN, ci = Math.round(dx / (this.map.size / nw)), cj = Math.round(dz / (this.map.size / nw));
    const mv = (a, ch) => {
      shiftArray(a, nw, ch, ci, cj);
    };
    mv(this.cover, 1);
    mv(this.coverWater, 1);
    mv(this.coverWind, 2);
    const m = this.map, cn = m.size / m.cell / nw;
    for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
      if (!(ci > 0 ? i >= nw - ci : ci < 0 ? i < -ci : false) && !(cj > 0 ? j >= nw - cj : cj < 0 ? j < -cj : false)) continue;
      const q = j * nw + i, mk = Math.floor((j + 0.5) * cn) * m.n + Math.floor((i + 0.5) * cn);
      this.cover[q] = m.cover[mk];
      this.coverWater[q] = 0;
      this.coverWind[q * 2] = m.meta.wind[0];
      this.coverWind[q * 2 + 1] = m.meta.wind[1];
    }
    this.coverGen = (this.coverGen || 0) + 1;
    this.probeReady = false;
    this.probeHold = 3;
  }
  _shiftParticles(dx, dz) {
    const { device } = this;
    if (!this.pShift) {
      this.shiftUBO = uniformBuffer(device, "particles move", 4);
      const lay = layout(device, "particles move", [L.ubo(0, "c"), L.buf(1, "c")]);
      this.bgShift = bindGroup(device, "particles move", lay, [this.shiftUBO, this.particleBuf]);
      this.pShift = device.createComputePipeline({ label: "particles move", layout: device.createPipelineLayout({ bindGroupLayouts: [lay] }), compute: { module: device.createShaderModule({ code: SHIFT_PARTICLES }), entryPoint: "main" } });
    }
    const u = this.shiftUBO.data;
    u[0] = dx;
    u[1] = dz;
    u[2] = this.map.size;
    device.queue.writeBuffer(this.shiftUBO, 0, u);
    const enc = device.createCommandEncoder({ label: "particles move" }), pass = enc.beginComputePass();
    pass.setPipeline(this.pShift);
    pass.setBindGroup(0, this.bgShift);
    pass.dispatchWorkgroups(Math.ceil(this.maxParticles / 64));
    pass.end();
    device.queue.submit([enc.finish()]);
  }
  // ---- What the player changed in a world: kept as the window leaves it, put back when the window returns ----
  // Before the window moves to (wx, wz) (its corner in the world): counts the changed cells of each piece, then
  // starts copying out the changed pieces that are about to leave (and forgets those that leave as built). True once
  // that is under way; until then the window waits (a frame or two).
  keepReady(wx, wz) {
    const w = this.map.world, from = w.x0 + "," + w.z0, key = from + ">" + wx + "," + wz, job = this._keep;
    if (job && job.key === key) return job.done;
    if (job && !job.done) return false;
    const mine = this._keep = { key, done: false };
    this._census().then((counts) => {
      if (this._keep !== mine) return;
      if (this.map.world.x0 + "," + this.map.world.z0 !== from) {
        this._keep = null;
        return;
      }
      const T = this.n / TILE_CELLS, step = TILE_CELLS * this.map.cell, ti = Math.round((wx - w.x0) / step), tj = Math.round((wz - w.z0) / step);
      const bx = w.x0 / step, bz = w.z0 / step;
      for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
        const leaves = (ti > 0 ? a < ti : ti < 0 ? a >= T + ti : false) || (tj > 0 ? b < tj : tj < 0 ? b >= T + tj : false);
        if (!leaves) continue;
        const name = bx + a + "," + (bz + b);
        if (counts[b * T + a] > 3) this._save(a, b, name);
        else this.kept.delete(name);
      }
      mine.done = true;
    }).catch((e) => {
      if (this._keep === mine) this._keep = null;
      console.warn("changes:", e);
    });
    return false;
  }
  // How many cells of each piece of the window differ from the world as built (every other cell counted).
  _census() {
    const run = () => this._census1();
    return this._cWait = this._cWait ? this._cWait.then(run, run) : run();
  }
  async _census1() {
    const { device } = this, n = this.n, T = n / TILE_CELLS, bytes = Math.max(16, T * T * 4);
    if (!this.cPipe) {
      const ents = [];
      for (let i = 0; i < 12; i++) ents.push({ binding: i, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: "unfilterable-float" } });
      ents.push({ binding: 12, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } }, { binding: 13, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } });
      this.cLay = device.createBindGroupLayout({ label: "changes", entries: ents });
      this.cPipe = device.createComputePipeline({ label: "changes", layout: device.createPipelineLayout({ bindGroupLayouts: [this.cLay] }), compute: { module: device.createShaderModule({ label: "changes", code: CHANGES }), entryPoint: "main" } });
      this.cBuf = device.createBuffer({ label: "changes", size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
      this.cRead = device.createBuffer({ label: "changes read", size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      this.cUBO = device.createBuffer({ label: "changes", size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(this.cUBO, 0, new Uint32Array([n, TILE_CELLS, T, 2]));
    }
    const views = ["H", "D", "V", "L", "S", "X", "E", "B", "Gr"].map((k) => this.view(k)).concat([this.tGround.view, this.tL0.view, this.tOrig.view]);
    const bg = device.createBindGroup({ label: "changes", layout: this.cLay, entries: views.map((v, i) => ({ binding: i, resource: v })).concat([{ binding: 12, resource: { buffer: this.cBuf } }, { binding: 13, resource: { buffer: this.cUBO } }]) });
    const enc = device.createCommandEncoder({ label: "changes" });
    enc.clearBuffer(this.cBuf);
    const pass = enc.beginComputePass();
    pass.setPipeline(this.cPipe);
    pass.setBindGroup(0, bg);
    const g = Math.ceil(n / 2 / 8);
    pass.dispatchWorkgroups(g, g);
    pass.end();
    enc.copyBufferToBuffer(this.cBuf, 0, this.cRead, 0, bytes);
    device.queue.submit([enc.finish()]);
    await this.cRead.mapAsync(GPUMapMode.READ);
    const counts = new Uint32Array(this.cRead.getMappedRange().slice(0));
    this.cRead.unmap();
    return counts;
  }
  // Copies piece (a, b) of the window out of the fields that hold a change, and keeps it as world piece `name`.
  _save(a, b, name) {
    const { device } = this, C2 = TILE_CELLS, parts = [];
    let size = 0;
    for (const k of KEEP) {
      const f = this.fields[k];
      if (!f) continue;
      const bytes = BYTES[f.format];
      parts.push({ k, f, off: size, len: C2 * C2 * bytes, bytes });
      size += C2 * C2 * bytes;
    }
    const buf = device.createBuffer({ label: "kept piece", size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder({ label: "keep piece" });
    for (const p of parts) enc.copyTextureToBuffer({ texture: p.f.tex[p.f.curAt(this.steps, this.schedule)], origin: [a * C2, b * C2, 0] }, { buffer: buf, offset: p.off, bytesPerRow: C2 * p.bytes, rowsPerImage: C2 }, [C2, C2, 1]);
    device.queue.submit([enc.finish()]);
    const entry = { data: null, at: performance.now() };
    this.kept.delete(name);
    this.kept.set(name, entry);
    while (this.kept.size > KEEP_MOST) this.kept.delete(this.kept.keys().next().value);
    buf.mapAsync(GPUMapMode.READ).then(() => {
      const all = buf.getMappedRange(), data = {};
      for (const p of parts) data[p.k] = new Uint8Array(all.slice(p.off, p.off + p.len));
      buf.unmap();
      buf.destroy();
      entry.data = data;
      this.keptBytes = (this.keptBytes || 0) + size;
    }).catch(() => buf.destroy());
  }
  // Puts back the kept pieces that the window (just moved by dx, dz; its new corner already in map.world) takes in
  // again, into the other copy of each field (copied over the current one after).
  _restore(dx, dz, othOf) {
    const C2 = TILE_CELLS, T = this.n / C2, step = C2 * this.map.cell, ti = Math.round(dx / step), tj = Math.round(dz / step);
    const w = this.map.world, bx = w.x0 / step, bz = w.z0 / step;
    for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
      const comes = (ti > 0 ? a >= T - ti : ti < 0 ? a < -ti : false) || (tj > 0 ? b >= T - tj : tj < 0 ? b < -tj : false);
      if (!comes) continue;
      const got = this.kept.get(bx + a + "," + (bz + b));
      if (!got || !got.data) continue;
      const r = { i0: a * C2, j0: b * C2, w: C2, h: C2 };
      for (const k of KEEP) {
        const f = this.fields[k];
        if (f && got.data[k]) this.writeRect(othOf[k], f.n, 1, BYTES[f.format], got.data[k], r);
      }
      this.restored = (this.restored || 0) + 1;
    }
  }
  destroy() {
    this.cBuf?.destroy();
    this.cRead?.destroy();
    this.cUBO?.destroy();
    for (const f of Object.values(this.fields)) for (const t of f.tex) t.destroy();
    this.tGround?.destroy();
    this.tKind?.destroy();
    this.tOrig?.destroy();
    this.tL0?.destroy();
    this.giantBuf?.destroy();
    this.grassBuf?.destroy();
    this.flowerBuf?.destroy();
    this.particleBuf?.destroy();
    this.probeBuf?.destroy();
    this.ubo?.destroy();
    this.censusBuf?.destroy();
    for (const r of this.probeRead || []) r.buf.destroy();
    for (const r of this.folkRead || []) r.buf.destroy();
    this.folkIn?.destroy();
    this.folkOut?.destroy();
    this.fuelTex?.destroy();
    this.fuelBuf?.destroy();
    this.fuelTexL?.destroy();
    this.fuelBufL?.destroy();
    this.coverRead?.buf.destroy();
  }
  // The current copy of a field once `steps` steps have been taken.
  view(name) {
    const f = this.fields[name];
    return f.tex[f.curAt(this.steps, this.schedule)].view;
  }
  // Index into per-cycle resources (for drawing bind groups) for the present state.
  get phase() {
    return this.steps % CYCLE;
  }
  static get CYCLE() {
    return CYCLE;
  }
  viewAt(name, s, k = 0) {
    const f = this.fields[name];
    return f.tex[f.curAt(s, k)].view;
  }
  static get SCHEDULES() {
    return SCHEDULES.length;
  }
  // world: { time, dt, brushes: Float32Array(8*12), wind:[x,z], gust, rain, sunDir, sea:{tide, swell, period, dir} }
  writeUniforms(world2) {
    const u = this.ubo.data, m = this.map.meta;
    u[0] = world2.dt;
    u[1] = world2.time;
    u[2] = this.map.cell;
    u[3] = this.n;
    u[4] = m.seaLevel;
    u[5] = m.airTemp;
    u[6] = this.lapse;
    u[7] = this.steps;
    u[8] = world2.wind[0];
    u[9] = world2.wind[1];
    u[10] = world2.gust || 0;
    u[11] = world2.rain || 0;
    u[12] = world2.sunDir[0];
    u[13] = world2.sunDir[1];
    u[14] = world2.sunDir[2];
    u[16] = world2.sea.tide;
    u[17] = world2.sea.swell;
    u[18] = world2.sea.period;
    u[19] = world2.sea.dir;
    const cam = world2.cam;
    u[20] = cam.x;
    u[21] = cam.y;
    u[22] = cam.z;
    u[24] = cam.dx;
    u[25] = cam.dy;
    u[26] = cam.dz;
    u[28] = world2.sky.cloudiness;
    u[29] = world2.sky.humidity;
    u[30] = world2.sky.rainCall;
    u[31] = world2.sky.rainRadius;
    u[32] = world2.sky.rainX;
    u[33] = world2.sky.rainZ;
    const pl = world2.player;
    this.finePrev[0] = this.fineOrigin[0];
    this.finePrev[1] = this.fineOrigin[1];
    this.fineOrigin[0] = Math.floor(pl.x / FINE_CELL) - FINE_N / 2;
    this.fineOrigin[1] = Math.floor(pl.z / FINE_CELL) - FINE_N / 2;
    if (this.steps === 0) {
      this.finePrev[0] = this.fineOrigin[0] + 2 * FINE_N;
    }
    u[36] = this.fineOrigin[0];
    u[37] = this.fineOrigin[1];
    u[38] = this.finePrev[0];
    u[39] = this.finePrev[1];
    u[40] = world2.footX;
    u[41] = world2.footZ;
    u[42] = world2.footDown;
    u[43] = world2.wade;
    u[44] = pl.onGround ? 1 : 0;
    u[45] = pl.speed;
    u[23] = world2.pxAt1m;
    u[27] = world2.viewH;
    u[46] = this.particleGate;
    u[47] = world2.viewW;
    u[34] = this.smallGate;
    u.set(cam.viewProj, SIM_HEAD + MAX_BRUSHES * 12 + 32);
    u.set(world2.brushes, SIM_HEAD);
    const src = this.map.sources;
    for (let i = 0; i < 4; i++) {
      const o = SIM_HEAD + MAX_BRUSHES * 12 + i * 4, s = src[i];
      if (s) {
        u[o] = s.x;
        u[o + 1] = s.z;
        u[o + 2] = s.rate;
        u[o + 3] = s.radius;
      } else {
        u[o + 3] = 0;
      }
      u[SIM_EXTRA + 8 + i] = s && s.level ? s.level : 0;
    }
    u[SIM_EXTRA + 12] = world2.shed === void 0 ? 1 : world2.shed;
    if (world2.whirls) u.set(world2.whirls, SIM_WHIRLS);
    const b = world2.brushes, st = this.streams;
    let ns = 0, heavy = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) {
      const k = i * 12, kind = b[k + 3], o = ns * 8;
      if (kind === 1 && b[k + 7] < 0.5 && b[k + 6] > 0 && ns < 4) {
        st[o] = b[k];
        st[o + 1] = b[k + 1];
        st[o + 2] = b[k + 2];
        st[o + 3] = b[k + 6];
        st[o + 4] = b[k + 4];
        st[o + 5] = b[k + 5];
        ns++;
      } else if (kind === 2 && (b[k + 4] !== 0 || b[k + 5] !== 0) && b[k + 6] > 0 && ns < 4) {
        st[o] = b[k];
        st[o + 1] = b[k + 1];
        st[o + 2] = b[k + 2] * 1.6;
        st[o + 3] = 13;
        st[o + 4] = b[k + 4];
        st[o + 5] = b[k + 5];
        ns++;
      } else if (kind === 4 && (b[k + 7] > 0.5 && b[k + 7] < 1.5 || b[k + 7] > 2.5 && b[k + 11] > 0) && b[k + 6] > 0) heavy = 1;
    }
    for (let i = ns; i < 4; i++) st[i * 8 + 3] = 0;
    let gravOn = world2.hole && world2.hole[3] > 0 ? 1 : 0;
    for (let i = 0; i < MAX_BRUSHES; i++) if (b[i * 12 + 3] === 4 && b[i * 12 + 6] > 0) gravOn = 1;
    u[15] = gravOn;
    let light = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) if (b[i * 12 + 3] === 4 && b[i * 12 + 7] > 2.5 && b[i * 12 + 11] < 0 && b[i * 12 + 6] > 0) light = 1;
    const wl = world2.whirls;
    u[SIM_EXTRA + 13] = wl && (wl[3] > 0 || wl[7] > 0 || wl[11] > 0 || wl[15] > 0) ? 1 : 0;
    u[SIM_EXTRA + 14] = ns > 0 ? 1 : 0;
    u[SIM_EXTRA + 15] = light;
    u.set(st, SIM_STREAMS);
    u.set(this.flora, SIM_FLORA);
    u.set(this.flora2, SIM_FLORA + 4);
    u.set(this.flora3, SIM_FLORA + 8);
    const fg = world2.fogs, fr = world2.fogRise;
    let anyFog = 0;
    for (let i = 0; i < 8; i++) {
      const o = SIM_FOGS + i * 4, have = fg && fg.length >= i * 4 + 4;
      const rise = fr && fr.length > i ? fr[i] : 0, t = Math.min(1, Math.max(0, (rise - 4) / 6)), d = have ? fg[i * 4 + 3] * (1 - t * t * (3 - 2 * t)) : 0;
      u[o] = have ? fg[i * 4] : 0;
      u[o + 1] = have ? fg[i * 4 + 1] : 0;
      u[o + 2] = have ? fg[i * 4 + 2] : 0;
      u[o + 3] = d > 0 ? d : 0;
      if (d > 0) anyFog = 1;
    }
    let mTime = 0, mStrike = 0, mBloom = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) {
      const kind = b[i * 12 + 3];
      if (b[i * 12 + 6] <= 0) continue;
      if (kind === 16) mTime = 1;
      else if (kind === 6 || kind === 15) mStrike = 1;
      else if (kind === 9) mBloom = 1;
    }
    u[SIM_MORE] = mTime;
    u[SIM_MORE + 1] = mStrike;
    u[SIM_MORE + 2] = mBloom;
    u[SIM_MORE + 3] = anyFog;
    const pt = world2.portals, cell = this.map.cell;
    if (pt && pt[3] > 0 && pt[7] > 0) {
      const di = Math.round((pt[4] - pt[0]) / cell), dj = Math.round((pt[5] - pt[1]) / cell);
      u[SIM_PORTAL] = pt[0];
      u[SIM_PORTAL + 1] = pt[1];
      u[SIM_PORTAL + 2] = pt[2];
      u[SIM_PORTAL + 3] = di || dj ? Math.min(1, pt[3]) : 0;
      u[SIM_PORTAL + 4] = pt[4];
      u[SIM_PORTAL + 5] = pt[5];
      u[SIM_PORTAL + 6] = di;
      u[SIM_PORTAL + 7] = dj;
    } else {
      for (let i = 0; i < 8; i++) u[SIM_PORTAL + i] = 0;
    }
    if (this.worldPos) {
      u[SIM_WORLD] = this.worldPos[0];
      u[SIM_WORLD + 1] = this.worldPos[1];
      u[SIM_WORLD + 2] = this.worldPos[2];
    }
    const dr = world2.drift;
    u[SIM_DRIFT] = dr ? dr[0] : 0;
    u[SIM_DRIFT + 1] = dr ? dr[1] : 0;
    u[SIM_DRIFT + 2] = dr ? dr[2] : 0;
    u[SIM_DRIFT + 3] = dr ? dr[3] : 0;
    u[35] = heavy;
    if (world2.hole) u.set(world2.hole, SIM_EXTRA);
    const po = SIM_HEAD + MAX_BRUSHES * 12 + 16;
    for (let i = 0; i < PROBES; i++) {
      u[po + i * 4] = this.probePoints[i * 2];
      u[po + i * 4 + 1] = this.probePoints[i * 2 + 1];
    }
    this.device.queue.writeBuffer(this.ubo, 0, u);
  }
  // Adds one step of the simulation to the frame's commands. Each stage is its own compute pass (a compute pass
  // costs nothing by itself, and this way the GPU can time each stage): timer.compute(i) gives its descriptor.
  step(enc, world2, timer = null) {
    this.writeUniforms(world2);
    const s = this.steps, c = s % CYCLE;
    if (this.wantSchedule !== this.schedule && c === 0) {
      this.schedule = this.wantSchedule;
      this.stages = this.sets[this.schedule];
    }
    const k = this.schedule;
    let n = 0;
    for (let i = 0; i < this.stages.length; i++) {
      const st = this.stages[i];
      if (!st.slabs && s % st.period !== st.phase) continue;
      if (st.name === "flowers" && !this.hasFlowers || st.name === "flowers near" && !(this.hasFlowers && this.floraOn) || st.name === "giants near" && !(this.hasFlowers && this.giantsOn) || st.name === "grass near" && !(this.hasGrass && this.grassOn) || st.name === "folk probe" && !this.folkN) continue;
      if (this.off.has(st.name)) {
        for (const o of st.outputs) enc.copyTextureToTexture({ texture: o.old(s, k) }, { texture: o.target(s, k) }, o.dims);
        continue;
      }
      if (st.name === "particles") enc.clearBuffer(this.censusBuf);
      if (st.name === "folk probe") {
        this.folkPoints[0] = this.folkN;
        this.device.queue.writeBuffer(this.folkIn, 0, this.folkPoints, 0, (this.folkN + 1) * 4);
      }
      const pass = enc.beginComputePass(timer ? timer.compute(i) : void 0);
      pass.setBindGroup(0, this.bgU);
      pass.setPipeline(st.pipeline);
      pass.setBindGroup(1, st.groups[c]);
      if (st.name === "particles") pass.dispatchWorkgroups(Math.ceil(this.particleCount / 64));
      else if (st.name === "flowers near") pass.dispatchWorkgroups(FLORA_GRID / 8, FLORA_GRID / 8, 1);
      else if (st.name === "giants near") pass.dispatchWorkgroups(GIANT_GRID / 8, GIANT_GRID / 8, 1);
      else if (st.name === "grass near") pass.dispatchWorkgroups(GRASS_GRID / 8, GRASS_GRID / 8, 1);
      else pass.dispatchWorkgroups(st.dispatch[0], st.dispatch[1], st.dispatch[2]);
      pass.end();
      n++;
    }
    this.steps++;
    this._pending = null;
    for (const r of this.probeRead) if (!r.busy) {
      enc.copyBufferToBuffer(this.probeBuf, 0, r.buf, 0, this.probeBytes);
      enc.copyBufferToBuffer(this.censusBuf, 0, r.buf, this.probeBytes, CENSUS_SLOTS * 4);
      this._pending = r;
      break;
    }
    this._folkPending = null;
    if (this.folkN && !this.off.has("folk probe")) {
      for (const r of this.folkRead) if (!r.busy) {
        enc.copyBufferToBuffer(this.folkOut, 0, r.buf, 0, this.folkN * FOLK_OUT * 16);
        r.n = this.folkN;
        r.seq = ++this.folkSeq;
        r.gen = this.folkGen;
        this._folkPending = r;
        break;
      }
    }
    const cr = this.coverRead;
    if (s % 16 === 3 && !cr.busy && !this.off.has("cover")) {
      const f = this.fields.cover;
      enc.copyTextureToBuffer({ texture: f.after(s, k) }, { buffer: cr.buf, bytesPerRow: f.n * 8 }, [f.n, f.n]);
      cr.pending = true;
      cr.gen = this.coverGen || 0;
    }
    return n;
  }
  // Call after the frame's commands were submitted: starts reading the probe values back (they arrive a frame or two later).
  afterSubmit() {
    const cr = this.coverRead;
    if (cr.pending) {
      cr.pending = false;
      cr.busy = true;
      cr.buf.mapAsync(GPUMapMode.READ).then(() => {
        const src = new Uint16Array(cr.buf.getMappedRange()), t = _Sim.halfTable, a = this.cover, b = this.coverWater, w = this.coverWind;
        if (cr.gen === (this.coverGen || 0)) for (let k = 0; k < a.length; k++) {
          a[k] = t[src[k * 4]];
          b[k] = t[src[k * 4 + 1]];
          w[k * 2] = t[src[k * 4 + 2]];
          w[k * 2 + 1] = t[src[k * 4 + 3]];
        }
        cr.buf.unmap();
        cr.busy = false;
        this.coverFresh = true;
      }, () => {
        cr.busy = false;
      });
    }
    const fr = this._folkPending;
    if (fr) {
      this._folkPending = null;
      fr.busy = true;
      fr.buf.mapAsync(GPUMapMode.READ, 0, fr.n * FOLK_OUT * 16).then(() => {
        if (fr.gen === this.folkGen && fr.seq > this.folkGot) {
          this.folkData.set(new Float32Array(fr.buf.getMappedRange(0, fr.n * FOLK_OUT * 16)));
          this.folkGot = fr.seq;
        }
        fr.buf.unmap();
        fr.busy = false;
      }, () => {
        fr.busy = false;
      });
    }
    const r = this._pending;
    if (!r) return;
    this._pending = null;
    r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => {
      const range = r.buf.getMappedRange();
      this.probe.set(new Float32Array(range, 0, this.probeBytes / 4));
      const c = this.census;
      c.set(new Uint32Array(range, this.probeBytes, CENSUS_SLOTS));
      r.buf.unmap();
      r.busy = false;
      if (this.probeHold > 0) this.probeHold--;
      else this.probeReady = true;
      let all = 0;
      for (let k = 17; k < 31; k++) all += c[k];
      this.seeThrough = all / 65536;
      this.puffs = (c[22] + c[24] + c[25] + c[26]) / 65536;
      this.particleGate = Math.max(0, Math.min(1, (2.2 - this.puffs) / 1.4));
      this.smallGate = Math.max(0, Math.min(1, (5 - (this.seeThrough - this.puffs)) / 2));
    }, () => {
      r.busy = false;
    });
  }
  // The wind at a spot as the simulation last reported it (about half a second old), m/s along x and z.
  windAt(x, z) {
    const nw = this.coverN, c = this.map.cell * (this.n / nw), w = this.coverWind;
    const i = Math.max(0, Math.min(nw - 1, Math.floor(x / c))), j = Math.max(0, Math.min(nw - 1, Math.floor(z / c))), k = (j * nw + i) * 2;
    return this.coverFresh ? [w[k], w[k + 1]] : [this.map.meta.wind[0], this.map.meta.wind[1]];
  }
  // Lays fuel over the floors of houses (so that fire takes them): rects of cells [i0, j0, wide, deep, fuel], each
  // at most 8 x 8 cells, at most 64 at a time. Never lowers what is there.
  addFuel(rects) {
    const { device } = this;
    if (!rects.length) return;
    if (!this.fuelPipe) {
      const atlas = (label) => device.createTexture({ label, size: [64, 64], format: "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      const buf = (label) => device.createBuffer({ label, size: 64 * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      this.fuelTex = atlas("fuel atlas");
      this.fuelTexL = atlas("fuel atlas (snow)");
      this.fuelBuf = buf("fuel rects");
      this.fuelBufL = buf("fuel rects (snow)");
      const mod = device.createShaderModule({ label: "house fuel", code: FOLK_FUEL });
      this.fuelPipe = device.createComputePipeline({ label: "house fuel", layout: "auto", compute: { module: mod, entryPoint: "main" } });
    }
    const n = this.n, list = rects.slice(0, 64), enc = device.createCommandEncoder({ label: "house fuel" });
    for (const [field, atlas, buffer, which] of [[this.fields.S, this.fuelTex, this.fuelBuf, 0], [this.fields.L, this.fuelTexL, this.fuelBufL, 1]]) {
      const cur = field.tex[field.curAt(this.steps, this.schedule)], data = new Float32Array(list.length * 8);
      list.forEach((r, k) => {
        const i0 = Math.max(0, Math.min(n - 1, r[0] | 0)), j0 = Math.max(0, Math.min(n - 1, r[1] | 0));
        const w = Math.max(1, Math.min(8, r[2] | 0, n - i0)), h = Math.max(1, Math.min(8, r[3] | 0, n - j0));
        data.set([i0, j0, w, h, r[4], which, 0, 0], k * 8);
        enc.copyTextureToTexture({ texture: cur, origin: [i0, j0, 0] }, { texture: atlas, origin: [k % 8 * 8, (k >> 3) * 8, 0] }, [w, h, 1]);
      });
      device.queue.writeBuffer(buffer, 0, data);
      const bg = device.createBindGroup({ layout: this.fuelPipe.getBindGroupLayout(0), entries: [
        { binding: 0, resource: atlas.createView() },
        { binding: 1, resource: cur.createView() },
        { binding: 2, resource: { buffer } }
      ] });
      const pass = enc.beginComputePass();
      pass.setPipeline(this.fuelPipe);
      pass.setBindGroup(0, bg);
      pass.dispatchWorkgroups(list.length);
      pass.end();
    }
    device.queue.submit([enc.finish()]);
  }
  // The player was moved somewhere else at a stroke: ask about the new spot, and distrust the answers already on their way.
  jumpTo(x, z) {
    for (let i = 0; i < PROBES; i++) {
      this.probePoints[i * 2] = x;
      this.probePoints[i * 2 + 1] = z;
    }
    this.probeReady = false;
    this.probeHold = 3;
  }
  // Reads a whole field back to the CPU as plain numbers (for tests; never during play).
  // Returns { data: Float32Array, ch: numbers per cell }.
  async read(name) {
    const f = this.fields[name];
    const n = f.n;
    const bytes = BYTES[f.format];
    if (f.depth > 1) throw new Error("read() is for flat fields");
    const buf = this.device.createBuffer({ size: n * n * bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = this.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: f.tex[f.curAt(this.steps, this.schedule)] }, { buffer: buf, bytesPerRow: n * bytes }, [n, n]);
    this.device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    let data;
    if (f.format === R32) data = new Float32Array(buf.getMappedRange().slice(0));
    else {
      const src = new Uint16Array(buf.getMappedRange()), t = _Sim.halfTable;
      data = new Float32Array(src.length);
      for (let i = 0; i < src.length; i++) data[i] = t[src[i]];
    }
    buf.unmap();
    buf.destroy();
    return { data, ch: f.format === R32 ? 1 : 4 };
  }
};

// src/gpu/wgsl/common.js
var FRAME_FLOATS = 432;
var FRAME = (
  /* wgsl */
  `
struct Frame {
  viewProj : mat4x4f,
  invViewProj : mat4x4f,
  cam : vec4f,          // eye xyz, time
  sunDir : vec4f,       // toward the sun
  sunColor : vec4f,     // rgb, strength
  skyTop : vec4f,
  skyHorizon : vec4f,
  fog : vec4f,          // rgb, density per metre
  map : vec4f,          // size m, cell m, cells per side, sea level
  viewport : vec4f,     // w, h, 1/w, 1/h of the picture being drawn
  lod : vec4f,          // range of finest level, morph start fraction, -, -
  player : vec4f,       // xyz, facing
  misc : vec4f,         // frame number, dt, exposure, metres per pixel at one metre away
  camRight : vec4f,
  camUp : vec4f,
  fine : vec4f,         // the fine window: width in metres, centre x, centre z, -
  wind : vec4f,         // the prevailing wind: direction x, z; speed (m/s); gustiness
  air : vec4f,          // dust around the eye 0..1 (a storm); height over which the haze thins (m); height where it is thickest; how far small plants are drawn (1 = full)
  skyMid : vec4f,       // the sky a little above the horizon (between skyHorizon and skyTop)
  whirls : array<vec4f, 4>,   // whirls (the wind power's and dust devils): x, z, radius, speed of the air (0: none)
  reticle : vec4f,      // the mark on the ground for the chosen power: x, z, radius of its area (0: the whole map), power 1..4 (0: no mark)
  reticle2 : vec4f,     // the way it is sent: x, z; length of the arrow (0: none); how brightly the mark shows 0..1
  whirlY : vec4f,       // height of the ground under each whirl
  whirlOn : vec4f,      // what each whirl stands on: 0 dry ground (dust), 1 water (spray), 2 fire
  leaf : vec4f,         // the colour of leaves torn loose here (rgb); how much they vary toward yellow and brown 0..1
  streams : array<vec4f, 8>,  // winds a power drives, two entries each: x, z, radius, speed (0: none) | direction x, z, -, -
  hole : vec4f,         // the black hole: x, y, z, how hard it pulls 0..1 (0: none)
  hole2 : vec4f,        // its radius of no return (m), how far it pulls (m), how far through its life 0..1, its last flash 0..1
  // the colours of this place's bare land: 0 rock dark (w: how strongly it is banded), 1 rock light, 2 rock pale,
  // 3 earth dark, 4 earth light, 5 sand dark, 6 sand light, 7 gravel dark, 8 gravel light, 9 turf dry, 10 turf green,
  // 11 dust in a storm
  pal : array<vec4f, 12>,
  // this place's flowers: 0, 1, 2: the three colours of their petals (0.w: 1 if any grow here; 1.w: how upright the
  // petals stand, 0 open like a daisy .. 1 a cup; 2.w: half the width of a flower's head, m); 3: the colour of the
  // head's middle (w: how tall they stand, m); 4: the stems and leaves (w: -); 5: where the flowers drawn one by one
  // stand: middle of their square x, z; half its width (m), beyond which they are painted on the ground instead; -
  // 6: the same for the giant flowers' wider square; 7: and for the tall grass's
  flora : array<vec4f, 8>,
  // this place's tall grass: 0: its colour where it is green (w: -); 1: where it is dry, and its tips (w: 1 if any grows here)
  grass : array<vec4f, 2>,
  // the newer powers: bolts of lightning (x, y, z where they strike, how far through their flash 0..1; 0: none);
  // puffs of mist (x, z, radius, how thick 0..1) and the height of each one's floor (the ground under it, raised by
  // as far as the lift has carried it); fx: x the flash of a bolt 0..1, y 1 when the two holes of space are linked,
  // z 1 when there is any mist; rings of force (x, z, how far out the ring has run (m), how hard 0..1); the holes
  // of space (x, y, z, radius; 0: none; the first is the way in); time bent (x, z, radius, what: 1 slowed, 2 sped up,
  // 3 turned back, 4 stopped, and how much as the part after the point; 0: none)
  bolts : array<vec4f, 4>,
  fogs : array<vec4f, 8>,
  fogY : array<vec4f, 2>,
  fx : vec4f,
  rings : array<vec4f, 4>,
  portals : array<vec4f, 2>,
  times : array<vec4f, 4>,
  drift : vec4f,        // how far the waves over grass and water have travelled (x, z, m) | how far the wind has blown (x, z, m)
  crown : vec4f,        // the colour of this place's tree crowns seen from afar (rgb); 1 if any trees grow here
  farLand : vec4f,      // the land beyond the map's edge: its height (m), how high its hills rise (m), how wide they are (m),
                        // how sharp their crests 0..1 (0 height: none, the map's edge goes on as it is)
  farMat : vec4f,       // what lies on the land beyond: sand (m), snow (m, off the steep faces), how much grows 0..1, how much
                        // of the map's forest is borrowed (mirrored out from the edge) 0..1
  world : vec4f,        // the window the simulation holds, in the world: its corner x, z (world m); the world's size (m) (0: the
                        // place is one map, not a world); 1 when the window can move
  sky : array<vec4f, 8>,     // the clouds and sky (slots 384..415, see the list at the top of wgsl/clouds.js)
  worldx : array<vec4f, 4>,  // the far world (slots 416..431)
}
@group(0) @binding(0) var<uniform> F : Frame;
// The clouds' picture, made before the main picture (see wgsl/clouds.js), at a quarter of its size: layer 0 the light
// the clouds add (rgb) and how much of what is behind them still shows (a); layer 1 how far off they are (where they
// start, their mean distance, km, both times how much they hide); layer 2 their shadow on the land (a map round the eye).
@group(0) @binding(1) var tSkyPic : texture_2d_array<f32>;
@group(0) @binding(2) var sSkyPic : sampler;
`
);
var FIELD_READ = (
  /* wgsl */
  `
fn fieldBilinear(t : texture_2d<f32>, xz : vec2f) -> vec4f {
  let m = vec2i(i32(F.map.z) - 1);
  let f = xz / F.map.y - 0.5;
  let fl = floor(f);
  let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0);
  let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0);
  let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`
);
var MARK = (
  /* wgsl */
  `
fn groundMark(xz : vec2f, px : f32) -> vec4f {
  let kind = i32(F.reticle.w);
  if (kind == 0) { return vec4f(0.0); }
  var c = vec3f(0.56, 0.89, 0.82);
  if (kind == 2) { c = vec3f(1.0, 0.60, 0.29); } else if (kind == 3) { c = vec3f(0.43, 0.71, 1.0); } else if (kind == 4) { c = vec3f(0.73, 0.60, 1.0); } else if (kind == 5) { c = vec3f(0.84, 0.96, 1.0); }
  else if (kind == 6) { c = vec3f(1.0, 0.95, 0.48); } else if (kind == 7) { c = vec3f(0.86, 0.91, 0.96); } else if (kind == 8) { c = vec3f(0.50, 0.88, 0.42); }
  else if (kind == 9) { c = vec3f(1.0, 0.82, 0.45); } else if (kind == 10) { c = vec3f(0.62, 0.52, 1.0); }
  let glow = F.reticle2.w;
  let o = xz - F.reticle.xy; let d = length(o); let R = F.reticle.z;
  let w = max(px * 1.1, min(R, 80.0) * 0.004);         // half the width of its lines: never thinner than about a pixel
  var a = 1.0 - smoothstep(w * 1.5, w * 3.0, d);       // the middle
  if (R > 0.0) {
    a = max(a, 1.0 - smoothstep(w, w * 2.0, abs(d - R)));                              // the rim
    a = max(a, (1.0 - smoothstep(R * 0.5, R, d)) * 0.09 * smoothstep(0.3, 1.0, glow));  // a wash inside while it is at work
  }
  let L = F.reticle2.z;
  if (L > 0.0) {
    let dir = F.reticle2.xy;
    let along = dot(o, dir); let across = dot(o, vec2f(-dir.y, dir.x));
    let shaft = (1.0 - smoothstep(w, w * 2.0, abs(across))) * step(0.0, along) * step(along, L);
    let tx = along - L; let ty = abs(across);
    let head = (1.0 - smoothstep(w, w * 2.0, abs(tx + ty) * 0.7071)) * step(-L * 0.32, tx) * step(tx, w);
    a = max(a, max(shaft, head));
  }
  return vec4f(c * (0.9 + 0.9 * glow), a * (0.10 + 0.90 * glow));
}
`
);
var FULLSCREEN_VS = (
  /* wgsl */
  `
struct FsOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> FsOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return FsOut(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
`
);
var SKY = (
  /* wgsl */
  `
fn skyBase(dir : vec3f) -> vec3f {       // without the sun's disc (for reflections and for air in front of things)
  let up = clamp(dir.y, -0.2, 1.0);
  // three colours, so that a warm horizon under a blue sky passes through light, not through grey
  let u0 = max(up, 0.0);
  var c = mix(mix(F.skyHorizon.rgb, F.skyMid.rgb, 1.0 - exp(-u0 * 9.0)), F.skyTop.rgb, 1.0 - exp(-u0 * 2.6));
  // the sun low: the horizon toward it glows, the far side darkens and cools (the earth's shadow and the band above it)
  let low = 1.0 - smoothstep(0.0, 0.32, F.sunDir.y);
  if (low > 0.0) {
    let hz = normalize(dir.xz + vec2f(1e-5)); let sz = normalize(F.sunDir.xz + vec2f(1e-5));
    let toward = 0.5 + 0.5 * dot(hz, sz);
    let band = exp(-u0 * 6.0);
    c += F.sunColor.rgb * low * band * toward * toward * 0.30;
    let away = (1.0 - toward) * low;
    c = mix(c, c * vec3f(0.66, 0.64, 0.82), away * exp(-u0 * 14.0) * 0.8);
    c += vec3f(0.10, 0.05, 0.07) * away * smoothstep(0.0, 0.08, u0) * exp(-u0 * 5.0) * low;
  }
  c = mix(c, F.fog.rgb, smoothstep(0.06, -0.04, up));
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  // a big soft sun: a wide warm glow low in the sky, a nearer bright one, wider when the sun is low
  c += F.sunColor.rgb * (pow(s, 3.0) * (0.10 + 0.14 * low) * (1.0 - smoothstep(0.0, 0.6, up)) + pow(s, 12.0) * (0.16 + 0.10 * low) + pow(s, 70.0) * 0.5);
  return c;
}
fn skyColor(dir : vec3f) -> vec3f {
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  // the disc, darker toward its rim, and a tight halo round it
  let x = clamp((1.0 - s) / (1.0 - 0.99982), 0.0, 1.0);
  let disc = (1.0 - smoothstep(0.75, 1.0, x)) * (0.55 + 0.45 * sqrt(1.0 - x * x));
  return skyBase(dir) + F.sunColor.rgb * (disc * 34.0 + pow(s, 900.0) * 1.5);
}
// Time bent by the power: inside a bubble everything takes its look (slowed cold and pale, stopped almost grey, sped
// up warm, turned back like an old photograph), fading out toward its rim.
fn timeTint(col : vec3f, xz : vec2f) -> vec3f {
  var c = col;
  for (var i = 0; i < 4; i++) {
    let t = F.times[i]; if (t.w <= 0.0) { continue; }
    let d = distance(xz, t.xy) / max(t.z, 0.5);
    if (d >= 1.0) { continue; }
    let what = i32(floor(t.w)); let shown = (0.35 + 0.65 * fract(t.w)) * (1.0 - smoothstep(0.6, 1.0, d));
    let grey = vec3f(dot(c, vec3f(0.30, 0.59, 0.11)));
    if (what == 1) { c = mix(c, grey * vec3f(0.80, 0.94, 1.20), shown * 0.6); }
    else if (what == 2) { c = mix(c, c * vec3f(1.20, 1.04, 0.76), shown * 0.6); }
    else if (what == 3) { c = mix(c, grey * vec3f(1.16, 0.96, 0.70), shown * 0.75); }
    else { c = mix(c, grey * vec3f(0.92, 0.96, 1.06), min(shown * 1.4, 0.9)); }
  }
  return c;
}
// The haze of the air over a stretch of the given length ending at height y: 0..1.
fn airAmt(y : f32, dist : f32) -> f32 {
  let H = max(F.air.y, 1.0);
  let k = (y - F.cam.y) / H;
  var f = 1.0 - k * 0.5;
  if (abs(k) > 0.01) { f = (1.0 - exp(-k)) / k; }
  let tau = F.fog.a * dist * exp(-max(F.cam.y - F.air.z, -H) / H) * f * (1.0 + 14.0 * F.air.x);
  return 1.0 - exp(-tau);
}
// The colour of that haze, seen along a direction (view: from the point back toward the eye).
fn airColor(view : vec3f) -> vec3f {
  let dust = (F.sunColor.rgb * F.sunColor.a * 0.5 + F.skyHorizon.rgb * 0.5) * F.pal[11].rgb;
  return mix(skyBase(-view) * 0.92 + F.fog.rgb * 0.08, dust, F.air.x);
}
// The clouds' picture read smoothly (a cubic B-spline from four reads; one read alone shows its quarter-size
// pixels as steps along the clouds' edges against the sky).
fn skyPicSmooth(uv : vec2f, layer : i32) -> vec4f {
  let size = vec2f(textureDimensions(tSkyPic).xy);
  let x = uv * size - 0.5; let i = floor(x); let f = x - i;
  let f2 = f * f; let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; let w3 = f3 / 6.0;
  let g0 = w0 + w1; let g1 = w2 + w3;
  let a = min((i + w1 / g0 - 0.5) / size, F.sky[0].zw); let b = min((i + 1.5 + w3 / g1) / size, F.sky[0].zw);
  return (textureSampleLevel(tSkyPic, sSkyPic, a, layer, 0.0) * g0.x + textureSampleLevel(tSkyPic, sSkyPic, vec2f(b.x, a.y), layer, 0.0) * g1.x) * g0.y
       + (textureSampleLevel(tSkyPic, sSkyPic, vec2f(a.x, b.y), layer, 0.0) * g0.x + textureSampleLevel(tSkyPic, sSkyPic, b, layer, 0.0) * g1.x) * g1.y;
}
// The clouds between the eye and a point dist metres off (from the clouds' picture): what they add, and how much
// they hide of it (a). Their picture knows where along the line of sight the cloud starts and how deep its mass
// lies; a point in front of the cloud gets none, one behind all of it, one inside it a part.
fn cloudsBetween(world : vec3f, dist : f32) -> vec4f {
  let clip = F.viewProj * vec4f(world, 1.0);
  if (clip.w <= 0.0) { return vec4f(0.0); }
  let ndc = clip.xy / clip.w;
  let uv = clamp(vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5) * F.sky[0].xy, vec2f(0.0), F.sky[0].zw);
  let c = textureSampleLevel(tSkyPic, sSkyPic, uv, 0, 0.0);
  let A = 1.0 - c.a;
  if (A < 0.003) { return vec4f(0.0); }
  let d = textureSampleLevel(tSkyPic, sSkyPic, uv, 1, 0.0);
  let d0 = d.x / A * 1000.0; let d1 = max(d.y / A * 1000.0, d0);
  let f = clamp((dist - d0) / max(2.0 * (d1 - d0), 30.0), 0.0, 1.0);
  return vec4f(c.rgb * f, A * f);
}
fn cloudsOver(col : vec3f, world : vec3f, dist : f32) -> vec3f {
  let c = cloudsBetween(world, dist);
  return col * (1.0 - c.a) + c.rgb;
}
// Sunlight left at a point after the clouds above it toward the sun, 0..1 (from the clouds' shadow map).
fn cloudShadow(world : vec3f) -> f32 {
  let sd = F.sunDir.xyz;
  let xz = world.xz + sd.xz / max(sd.y, 0.12) * max(F.sky[3].x - 280.0 - max(450.0 * F.sky[4].w, 260.0 * F.hole.w) - world.y, 0.0);     // (where it meets the layer's floor)
  let uv = (xz + F.world.xy - F.sky[1].xy) * F.sky[1].zw;
  let s = textureSampleLevel(tSkyPic, sSkyPic, uv, 2, 0.0).r;
  return mix(s, 1.0, smoothstep(9500.0, 11000.0, distance(world.xz, F.cam.xz)));
}
// The sky map's sunlight (box clouds) with the shadow of the cloud layer worked in, for the ground's own lighting.
// (Anything that lights itself this way is not darkened again by airBetween.)
var<private> skyShadeDone : bool = false;
fn cloudSky(k : vec4f, world : vec3f) -> vec4f {
  skyShadeDone = true;
  let bo = -0.5 * F.map.x; let bs = 2.0 * F.map.x;
  let inBox = all(world.xz > vec2f(bo)) && all(world.xz < vec2f(bo + bs));
  return vec4f(k.x, select(1.0, k.y, inBox) * cloudShadow(world), k.z, k.w);
}
fn airBetween(col0 : vec3f, world : vec3f, view : vec3f, dist : f32) -> vec3f {
  var col = col0;
  if (F.fx.w > 0.0) { col = timeTint(col, world.xz); }
  // (plants, flowers, the figure: in a cloud's shadow the sun's share of their light is gone)
  if (!skyShadeDone) { col *= mix(0.48, 1.0, cloudShadow(world)); }
  col = mix(col, airColor(view), airAmt(world.y, dist));
  col = cloudsOver(col, world, dist);
  return fogBanks(col, view, dist);
}
// Fog the mist power has laid: banks lying on the ground about fifteen metres deep. How much of the way from the eye
// to a point runs through each bank (its round shape seen from above, and only the part low enough) dims what is
// behind it to the fog's own colour, lit by the sun and the sky.
fn fogBanks(col : vec3f, view : vec3f, dist : f32) -> vec3f {
  if (F.fx.z <= 0.0) { return col; }
  let ro = F.cam.xyz; let rd = -view;
  var tau = 0.0;
  for (var i = 0; i < 8; i++) {
    let f = F.fogs[i]; if (f.w <= 0.0) { continue; }
    let oc = ro.xz - f.xy; let a = max(dot(rd.xz, rd.xz), 1e-5); let b = dot(oc, rd.xz); let c = dot(oc, oc) - f.z * f.z;
    let disc = b * b - a * c; if (disc <= 0.0) { continue; }
    let sq = sqrt(disc); let t0 = max((-b - sq) / a, 0.0); let t1 = min((-b + sq) / a, dist);
    if (t1 <= t0) { continue; }
    // a puff on the ground is a bank about fifteen metres deep; one the lift has carried up is a cloud with a floor
    let floor = F.fogY[i / 4][i % 4];
    let ymid = ro.y + rd.y * 0.5 * (t0 + t1) - floor;
    // thickest in its middle, thinning to nothing at its rim (so that it has no hard edge): the thickness
    // 1 - (distance from the middle / radius)^2, summed along the part of the ray inside it
    let tc = -b / a; let r2 = f.z * f.z; let h2 = max(dot(oc, oc) - b * b / a, 0.0);
    let e0 = t0 - tc; let e1 = t1 - tc;
    let along = (1.0 - h2 / r2) * (t1 - t0) - a * (e1 * e1 * e1 - e0 * e0 * e0) / (3.0 * r2);
    tau += max(along, 0.0) * f.w * 0.22 * (1.0 - smoothstep(6.0, 20.0, ymid)) * smoothstep(-10.0, -2.0, ymid);
  }
  let fogC = F.sunColor.rgb * F.sunColor.a * 0.30 + F.skyHorizon.rgb * 0.55 + F.skyTop.rgb * 0.15;
  return mix(fogC, col, exp(-tau));
}
`
);

// src/gpu/wgsl/clouds.js
var CLOUD_SAMPLE = (
  /* wgsl */
  `
const BOX_TOP = 1920.0;
fn boxUVW(p : vec3f) -> vec3f { let bs = 2.0 * F.map.x; return vec3f((p.x + 0.5 * F.map.x) / bs, (p.z + 0.5 * F.map.x) / bs, p.y / BOX_TOP); }
`
);
var CLOUD_FIELD = (
  /* wgsl */
  `
${CLOUD_SAMPLE}
const WTILE = 32768.0;      // the weather map spans this (m); the drift wraps round at it
const STILE = 4096.0;       // the shape noise
const DTILE = 512.0;        // the detail noise
fn rot2(v : vec2f, a : f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * v.x - s * v.y, s * v.x + c * v.y); }
fn remap01(x : f32, a : f32, b : f32) -> f32 { return clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0); }
// The highest any cloud may reach now (a storm's tower far higher than the rest).
fn cloudTopMax() -> f32 { return F.sky[3].x + 280.0 + max(max(F.sky[3].y, 2600.0 * smoothstep(0.6, 1.0, F.sky[2].w)), 600.0 + 3800.0 * F.sky[4].w) + 100.0; }
fn cloudFloor() -> f32 { return F.sky[3].x - 280.0 - max(450.0 * F.sky[4].w, 260.0 * F.hole.w); }

// Where the clouds seen at a spot have come from: the powers turn, draw in, push and hold back the clouds over them.
fn cloudMove(q0 : vec2f) -> vec2f {
  var q = q0;
  // whirls (the wind power held still): the clouds over them turn, and are drawn in toward the middle
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i];
    let k = clamp((w.w * w.z - 400.0) / 2500.0, 0.0, 1.0);      // (not a dust devil: too small to reach the clouds)
    if (k < 0.01) { continue; }
    let R = max(w.z * 2.5, 900.0);
    let r = q - w.xy; let d = length(r);
    if (d >= R) { continue; }
    let f = 1.0 - d / R; let f2 = f * f * (3.0 - 2.0 * f);
    q = w.xy + rot2(r, -F.sky[5][i] * f2 * k) * (1.0 + 0.45 * k * f2);
  }
  // the black hole: a spiral of cloud wound into it, tighter the longer it lives
  if (F.hole.w > 0.0) {
    let R = 2400.0; let r = q - F.hole.xz; let d = length(r);
    if (d < R) {
      let f = 1.0 - d / R; let f2 = f * f * (3.0 - 2.0 * f); let k = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z);
      q = F.hole.xz + rot2(r, -(2.0 + F.hole2.z * 9.0) * f2 * k) * (1.0 + 1.3 * k * f2);
    }
  }
  // driven winds push the clouds along
  for (var i = 0; i < 4; i++) {
    let s = F.streams[i * 2]; let push = F.sky[6][i];
    if (s.w <= 0.0 || push == 0.0) { continue; }
    let f = 1.0 - smoothstep(0.4, 1.0, distance(q, s.xy) / max(s.z * 1.5, 600.0));
    q -= F.streams[i * 2 + 1].xy * push * f * min(s.w / 6.0, 1.0);
  }
  // over bent time the clouds fall behind the wind (or run ahead, or back)
  if (F.fx.w > 0.0) {
    for (var i = 0; i < 4; i++) {
      let t = F.times[i]; let lag = F.sky[7][i];
      if (t.w <= 0.0 || lag == 0.0) { continue; }
      let f = 1.0 - smoothstep(0.35, 1.0, distance(q, t.xy) / max(t.z * 6.0, 320.0));
      q += F.wind.xy * lag * f;
    }
  }
  return q;
}

// The storm the lightning power builds: a tower over its area that rises as it grows and spreads out at the top
// into an anvil carried down wind; its base comes down low over the storm's middle, and the sky round it clouds over.
struct Storm { cov : f32, base : f32, top : f32, anvil : f32, near : f32 }
fn stormAt(p : vec2f) -> Storm {
  var o = Storm(0.0, 0.0, 1.0, 0.0, 0.0);
  let S = F.sky[4].w;
  if (S <= 0.002) { return o; }
  let R = F.sky[4].z;
  let rel = p - F.sky[4].xy;
  let d = length(rel) / R;
  o.cov = S * (1.0 - smoothstep(0.25, 0.7, d));
  o.near = S * (1.0 - smoothstep(0.6, 1.6, d));
  o.base = F.sky[3].x - 450.0 * S * (1.0 - smoothstep(0.0, 0.8, d));
  o.top = F.sky[3].x + 600.0 + 3800.0 * S;
  let ad = length(rel - F.wind.xy * R * 0.6) / (R * 1.5);
  o.anvil = smoothstep(0.45, 0.85, S) * (1.0 - smoothstep(0.45, 1.0, ad));
  return o;
}

// x: how dense (0..1, times F.sky[3].z per metre), y: how high in its cloud 0..1, z: how much of it is the storm,
// w: the shape noise there (for the box's own cloud). detail: how much the fine noise erodes it (0 far away).
fn cloudAt(p : vec3f, lod : f32, detail : f32) -> vec4f {
  var o = vec4f(0.0);
  let lo = cloudFloor(); let hi = cloudTopMax();
  if (p.y < lo || p.y > hi) { return o; }
  let q = cloudMove(p.xz);
  let wp = q + F.world.xy - F.sky[2].xy;
  // the weather: where clouds stand, and what kind
  let wm = textureSampleLevel(tWeather, sRep, wp / WTILE, lod * 0.5);
  let st = stormAt(p.xz);
  // (the black hole gathers cloud round itself and drags it down toward it as it winds it in)
  var hk = 0.0;
  if (F.hole.w > 0.0) {
    let f = clamp(1.0 - distance(p.xz, F.hole.xz) / 2400.0, 0.0, 1.0);
    hk = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z) * f * f * (3.0 - 2.0 * f);
  }
  let C = mix(mix(F.sky[2].z, 0.92, st.near), 0.85, hk * 0.7);
  let field = wm.r * 0.9 + (wm.b - 0.5) * 0.45 + (wm.a - 0.5) * 0.12;
  // (a cell's cover rises from its rim to its middle, so that the noise carves it into a heap, not a block)
  var cov = smoothstep(0.95 - C, 1.30 - C, field) * 0.95;
  cov = mix(cov, 1.0, smoothstep(0.72, 1.0, C) * 0.9);                      // overcast: a sheet
  let kind = clamp(F.sky[2].w + (wm.g - 0.5) * 0.5, 0.0, 1.0);
  // heights: a flat sheet (0), heaped cloud (0.5), towers (1); heaped clouds are domed (thicker where denser)
  let thick = mix(mix(280.0, F.sky[3].y, smoothstep(0.0, 0.5, kind)), 2600.0, smoothstep(0.5, 1.0, kind));
  let base = F.sky[3].x - (wm.b - 0.5) * 500.0 + (wm.a - 0.5) * 60.0 - 260.0 * hk;      // (lower in the cloudier regions, higher in the fair)
  let top = base + thick * (0.30 + 0.70 * sqrt(cov));
  let inW = p.y > base && p.y < top && cov > 0.0;
  let inS = st.cov + st.anvil > 0.0 && p.y > st.base && p.y < st.top;
  if (!inW && !inS) { return o; }
  // the shape: billows, leaning down wind with height (the wind is stronger up there), changing slowly
  let hw = (p.y - F.sky[3].x) / 1000.0;
  let sp = vec3f(wp.x + F.wind.x * hw * 180.0, p.y + F.cam.w * 0.4, wp.y + F.wind.y * hw * 180.0) / STILE;
  let s = textureSampleLevel(tShape, sRep, sp, lod);
  let fbm = s.g * 0.625 + s.b * 0.25 + s.a * 0.125;
  let shape = remap01(s.r, (1.0 - fbm) * 0.35, 1.0);
  var d = 0.0; var h = 0.0;
  if (inW) {
    h = (p.y - base) / max(top - base, 1.0);
    let flat = 1.0 - smoothstep(0.0, 0.45, kind);
    let prof = smoothstep(0.0, mix(0.10, 0.25, flat), h) * (1.0 - smoothstep(mix(0.35, 0.6, flat), 1.0, h));
    d = remap01(shape * prof, 1.0 - cov, 1.0) * cov;
  }
  if (inS) {
    let hs = (p.y - st.base) / max(st.top - st.base, 1.0);
    let prof = smoothstep(0.0, 0.05, hs) * (1.0 - smoothstep(0.86, 1.0, hs));
    let ds = remap01(shape * prof, 1.0 - st.cov, 1.0) * st.cov;
    let an = st.anvil * smoothstep(0.76, 0.84, hs) * (1.0 - smoothstep(0.93, 1.0, hs));
    let da = remap01(shape * (0.6 + 0.4 * an), 1.0 - an, 1.0) * an;
    let dd = max(ds * 1.4, da);
    if (dd > d) { d = dd; h = hs; o.z = 1.0; }
  }
  if (d <= 0.0) { o.w = shape; return o; }
  // the fine noise eats the edges: wisps at the base, cauliflower higher up
  if (detail > 0.01) {
    let dp = vec3f(wp.x, p.y - F.cam.w * 1.5, wp.y) / DTILE;
    let n = textureSampleLevel(tDetail, sRep, dp, lod);
    let nf = n.r * 0.625 + n.g * 0.25 + n.b * 0.125;
    let m = mix(nf, 1.0 - nf, clamp(h * 4.0, 0.0, 1.0));
    d = remap01(d, m * 0.38 * detail, 1.0);
  }
  return vec4f(d, h, o.z, shape);
}
`
);
var CLOUD_MARCH = (
  /* wgsl */
  `
${FRAME}
${SKY}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
${CLOUD_FIELD}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut { @location(0) light : vec4f, @location(1) depth : vec4f }
// The state of a march: light added, how much shows through, where the cloud starts, its mean distance.
struct Ray { o : vec3f, d : vec3f, C : vec3f, T : f32, d0 : f32, dsum : f32, wsum : f32, air : vec3f, cosT : f32, pix : f32 }
fn hg4(c : f32, g : f32) -> f32 { let g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }   // (x 4 pi: 1 = the same every way)
fn sunPhase(c : f32, k : f32) -> f32 { return mix(hg4(c, -0.15 * k), hg4(c, 0.80 * k), 0.55); }

// One step of the march, of length ds at distance t.
fn marchStep(r : ptr<function, Ray>, t : f32, ds : f32) {
  let p = (*r).o + (*r).d * t;
  let foot = max(ds, t * (*r).pix);
  let lod = log2(max(foot / 64.0, 1.0));
  let detail = 1.0 - smoothstep(2500.0, 9000.0, t);
  var cl = cloudAt(p, lod, detail);
  let sig0 = F.sky[3].z;
  var sigC = cl.x * sig0;
  var sigS = 0.0;               // smoke
  var sigR = 0.0;               // rain
  var boxLight = 1.0;
  // the air box: the cloud and smoke of the simulation, given the clouds' own shapes
  let uvw = boxUVW(p);
  if (all(uvw > vec3f(0.0)) && all(uvw < vec3f(1.0))) {
    let c = textureSampleLevel(tC, sLin, uvw, 0.0);
    if (c.y + c.z > 0.004) {
      var shape = cl.w;
      if (shape == 0.0) {
        let q = cloudMove(p.xz); let wp = q + F.world.xy - F.sky[2].xy;
        let s = textureSampleLevel(tShape, sRep, vec3f(wp.x, p.y + F.cam.w * 0.4, wp.y) / STILE, lod);
        shape = remap01(s.r, (1.0 - (s.g * 0.625 + s.b * 0.25 + s.a * 0.125)) * 0.35, 1.0);
      }
      let bc = clamp(c.y * 1.6 - (1.0 - shape) * 0.35, 0.0, 2.0);
      sigC += bc * 0.018;
      sigS = c.z * (0.3 + 0.9 * shape) * 0.006;
      boxLight = c.a;
      if (cl.x <= 0.0) { cl.y = 0.5; }
    }
  }
  // rain falling from the storm: grey curtains in streaks, under its base
  let st = stormAt(p.xz);
  if (st.cov > 0.05 && p.y < st.base + 50.0) {
    let rp = vec3f(p.x + F.world.x, p.y * 0.04 + F.cam.w * 3.0, p.z + F.world.y) / vec3f(90.0, 3.0, 90.0);
    let n = textureSampleLevel(tDetail, sRep, rp, 0.0);
    sigR = smoothstep(0.35, 0.95, st.cov) * (0.25 + 0.75 * smoothstep(0.35, 0.7, n.r)) * 0.0011 * (0.5 + 0.5 * smoothstep(st.base + 50.0, st.base - 300.0, p.y));
  }
  let sig = sigC + sigS + sigR;
  if (sig < 1e-6) { return; }
  // sunlight reaching this point: a few steps toward the sun through the clouds (and the box's own shadow)
  var od = 0.0;
  if (sigC > 0.0) {
    let sd = F.sunDir.xyz;
    let steps = select(2, 3, F.sky[3].w > 26.0);
    var dl = 70.0; var tl = 0.0;
    for (var k = 0; k < steps; k++) {
      tl += dl;
      let lp = p + sd * (tl - dl * 0.5);
      od += cloudAt(lp, lod + 0.5 + f32(k) * 0.7, 0.0).x * dl;
      dl *= 3.2;
    }
    od *= sig0;
  }
  let cosT = (*r).cosT;
  let sunL = F.sunColor.rgb * F.sunColor.a * boxLight;
  // light scattered many times inside cloud: weaker and less sharply forward each time, but it gets deeper in
  var sunS = 0.0; var a = 1.0; var b = 1.0; var g = 1.0;
  for (var k = 0; k < 3; k++) { sunS += a * exp(-od * b) * sunPhase(cosT, g); a *= 0.5; b *= 0.45; g *= 0.6; }
  // a cloud's edges toward the eye catch less of the light than its insides ("powder"), unless looking at the sun
  let powder = 1.0 - exp(-sigC * 260.0);
  sunS *= mix(1.0, 0.35 + 0.65 * powder, 0.75 * (0.5 - 0.5 * cosT));
  // light from the sky: blue from above at the tops, darker under the base; much darker in the storm
  let hgt = clamp(cl.y, 0.0, 1.0);
  let ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  let ambLow = (F.skyHorizon.rgb + F.skyTop.rgb) * 0.15 + F.fog.rgb * 0.06;
  let amb = mix(ambLow, ambTop, sqrt(hgt)) * (1.0 - 0.6 * cl.z) * (0.55 + 0.45 * exp(-sigC * 40.0));
  var Lc = (sunL * sunS * mix(1.0, 0.45, cl.z) + amb) * 0.95;
  // lightning lights the cloud from inside: each bolt a column of light from where it struck up into the cloud
  for (var i = 0; i < 4; i++) {
    let bo = F.bolts[i];
    if (bo.w <= 0.0 || bo.w >= 1.0) { continue; }
    let flick = (1.0 - bo.w) * (0.55 + 0.45 * step(0.5, fract(bo.w * 6.0 + 0.2)));
    let dxz = distance(p.xz, bo.xz);
    Lc += vec3f(0.75, 0.80, 1.0) * 9.0 * flick * exp(-dxz / 220.0) * smoothstep(bo.y, bo.y + 300.0, p.y) * exp(-max(p.y - bo.y - 900.0, 0.0) / 500.0);
  }
  Lc += vec3f(0.7, 0.75, 1.0) * 2.0 * F.fx.x * cl.z;
  let Ls = (sunL * 0.35 * (0.3 + 0.7 * hg4(cosT, 0.5)) + amb * 0.5) * vec3f(0.46, 0.42, 0.38);     // smoke: dark, brownish
  let Lr = amb * 0.75 + sunL * 0.04;
  let Lin = (Lc * sigC + Ls * sigS + Lr * sigR) / sig;
  let Ts = exp(-sig * ds);
  // the air between the eye and this point (and, far off, the whole depth of the air: clouds tens of kilometres
  // away fade into the sky at the horizon)
  let amt = max(airAmt(p.y, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
  let dA = (*r).T * (1.0 - Ts);
  (*r).C += dA * mix(Lin, (*r).air, amt);
  if ((*r).d0 < 0.0 && 1.0 - (*r).T * Ts > 0.03) { (*r).d0 = t; }
  (*r).dsum += t * dA; (*r).wsum += dA;
  (*r).T *= Ts;
}

const MAXD = 46000.0;
@fragment fn fs(v : SOut) -> MOut {
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  var r : Ray;
  r.o = F.cam.xyz; r.d = rd; r.C = vec3f(0.0); r.T = 1.0; r.d0 = -1.0; r.dsum = 0.0; r.wsum = 0.0;
  r.air = airColor(-rd); r.cosT = dot(rd, F.sunDir.xyz); r.pix = F.misc.w * 4.0;
  // a different start along the ray every frame and every pixel (interleaved gradient noise, turned by the golden ratio)
  let jit = fract(52.9829189 * fract(dot(floor(v.pos.xy), vec2f(0.06711056, 0.00583715))) + F.misc.x * 0.61803399);
  let ro = r.o;
  // the cloud layer: the stretch of the ray between its lowest base and its highest top
  let lo = cloudFloor(); let hi = cloudTopMax();
  var s0 = 0.0; var s1 = -1.0;
  if (abs(rd.y) > 1e-5) {
    let ta = (lo - ro.y) / rd.y; let tb = (hi - ro.y) / rd.y;
    s0 = max(min(ta, tb), 0.0); s1 = min(max(ta, tb), MAXD);
  } else if (ro.y > lo && ro.y < hi) { s0 = 0.0; s1 = MAXD; }
  // below the cloud layer, the box: smoke, steam, the rain of a storm (near: within 9 km)
  var b0 = 0.0; var b1 = -1.0;
  {
    let bo = -0.5 * F.map.x; let bs = 2.0 * F.map.x;
    let inv = 1.0 / (rd + vec3f(1e-6));
    let ta = (vec3f(bo, max(F.map.w, 0.0), bo) - ro) * inv; let tb = (vec3f(bo + bs, lo, bo + bs) - ro) * inv;
    let tn = min(ta, tb); let tf = max(ta, tb);
    b0 = max(max(max(tn.x, tn.y), tn.z), 0.0); b1 = min(min(min(tf.x, tf.y), tf.z), 9000.0);
  }
  let N = i32(F.sky[3].w);
  let boxFirst = b0 < s0;
  for (var seg = 0; seg < 2; seg++) {
    let isBox = (seg == 0) == boxFirst;
    let t0 = select(s0, b0, isBox); let t1 = select(s1, b1, isBox);
    if (t1 <= t0 || r.T < 0.01) { continue; }
    let n = select(N, 7, isBox);
    let len = t1 - t0;
    // long stretches (toward the horizon) are stepped finely near and coarsely far
    let curve = select(1.0, 1.8, len > 6000.0);
    var prev = t0;
    for (var i = 0; i < n; i++) {
      let x1 = pow((f32(i) + 1.0) / f32(n), curve);
      let tn = t0 + len * x1;
      let ds = tn - prev;
      marchStep(&r, prev + ds * jit, ds);
      prev = tn;
      if (r.T < 0.01) { break; }
    }
  }
  let A = 1.0 - r.T;
  var o : MOut;
  o.light = vec4f(r.C, r.T);
  let dm = select(30000.0, r.dsum / max(r.wsum, 1e-6), r.wsum > 1e-5);
  let d0 = select(dm, r.d0, r.d0 >= 0.0);
  o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, 0.0, 0.0);
  return o;
}
`
);
var CLOUD_RESOLVE = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tMarch : texture_2d_array<f32>;
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f }
// shift: the window's move since the last frame (x, z, m), how much of the new march to take, 1 if there is a history
// size: the history's size (w, h), the march's (w, h); shadow: the shadow map's corner (world x, z), metres per texel
@group(1) @binding(1) var<uniform> R : RU;
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct ROut { @location(0) light : vec4f, @location(1) depth : vec4f }
@fragment fn fs(v : SOut) -> ROut {
  let pix = vec2i(v.pos.xy);
  let mx = vec2i(R.size.zw) - 1;
  let cur = textureLoad(tMarch, pix, 0, 0);
  let curD = textureLoad(tMarch, pix, 1, 0);
  // what the new march finds around this pixel: its mean and spread
  var m1 = vec4f(0.0); var m2 = vec4f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let s = textureLoad(tMarch, clamp(pix + vec2i(x, y), vec2i(0), mx), 0, 0);
    m1 += s; m2 += s * s;
  } }
  m1 /= 9.0; let sd = sqrt(max(m2 / 9.0 - m1 * m1, vec4f(0.0)));
  var o : ROut; o.light = cur; o.depth = curD;
  if (R.shift.w < 0.5) { return o; }
  // where this pixel's cloud was seen last frame
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  let A = 1.0 - cur.a;
  let dist = select(30000.0, curD.y / A * 1000.0, A > 0.02);
  let pw = F.cam.xyz + rd * dist + vec3f(R.shift.x, 0.0, R.shift.y);
  let clip = R.prevViewProj * vec4f(pw, 1.0);
  if (clip.w <= 0.0) { return o; }
  let ndc = clip.xy / clip.w;
  let uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return o; }
  let huv = min(uv * R.prevCU.xy, R.prevCU.zw);
  var h = textureSampleLevel(tSkyPic, sSkyPic, huv, 0, 0.0);
  let hd = textureSampleLevel(tSkyPic, sSkyPic, huv, 1, 0.0);
  h = clamp(h, m1 - sd * 1.25 - 0.002, m1 + sd * 1.25 + 0.002);
  // (moving fast across the picture, the history counts for less)
  let moved = length((uv - (v.ndc * vec2f(0.5, -0.5) + 0.5)) * R.size.zw);
  let k = clamp(R.shift.z + moved * 0.04, R.shift.z, 1.0);
  o.light = mix(h, cur, k);
  o.depth = mix(hd, curD, k);
  return o;
}
`
);
var CLOUD_SHADOW = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(2) @binding(0) var tMarch : texture_2d_array<f32>;
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f }
@group(2) @binding(1) var<uniform> R : RU;
${CLOUD_FIELD}
struct SOut { @builtin(position) pos : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0));
}
struct ShOut { @location(2) shade : vec4f }
@fragment fn fs(v : SOut) -> ShOut {
  let xz = R.shadow.xy + v.pos.xy * R.shadow.z - F.world.xy;
  let sd = F.sunDir.xyz;
  let lo = cloudFloor(); let hi = cloudTopMax();
  let len = min((hi - lo) / max(sd.y, 0.12), 7000.0);
  var od = 0.0;
  let n = 8;
  for (var i = 0; i < n; i++) {
    let t = (f32(i) + 0.5) / f32(n) * len;
    od += cloudAt(vec3f(xz.x, lo + 1.0, xz.y) + sd * t, 1.0, 0.0).x;
  }
  let T = exp(-od * len / f32(n) * F.sky[3].z * 0.55);
  var o : ShOut; o.shade = vec4f(T, T, T, 1.0);
  return o;
}
`
);

// src/gpu/wgsl/terrain.js
var TERRAIN = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;        // height of the solid surface: ground + sand + snow + ice (32-bit, read by hand)
@group(1) @binding(1) var tD : texture_2d<f32>;        // water depth (32-bit, read by hand)
@group(1) @binding(2) var tL : texture_2d<f32>;        // sand, snow, leaves, ash (depths, m)
@group(1) @binding(10) var tV : texture_2d<f32>;       // water velocity x, z, ice, depth
@group(1) @binding(3) var tS : texture_2d<f32>;        // wetness, temperature, fuel, fire
@group(1) @binding(4) var tX : texture_2d<f32>;        // char, canopy, glass, embers
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tK : texture_2d<f32>;        // sky map: rain, sunlight reaching the ground, cloud, smoke
@group(1) @binding(7) var tC : texture_3d<f32>;        // the air box: vapour, cloud, smoke, sunlight
@group(1) @binding(8) var tFi : texture_2d<f32>;       // the fine window: trodden, ripple height, ripple speed, brushed
@group(1) @binding(9) var sRep : sampler;
@group(1) @binding(16) var tE : texture_2d<f32>;       // marks: cracked 0..1, pressed down (m), flattened 0..1
${FIELD_READ}
${SKY}
${MARK}
${CLOUD_SAMPLE}

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) water : f32,        // water depth at this vertex
  @location(2) haze : vec4f,       // cloud and smoke between the eye and here: light added (rgb), how much shows through (a)
}

fn surfaceAt(xz : vec2f) -> vec2f {     // x: height of the top surface, y: water depth
  let depth = fieldBilinear(tD, xz).r;
  return vec2f(fieldBilinear(tH, xz).r + depth, depth);
}

@vertex fn vs(@location(0) grid : vec2f, @location(1) inst : vec4f) -> VOut {
  var xz = inst.xy + grid * inst.z;
  // slide the in-between vertices onto the coarser grid as this level reaches the end of its range
  let range = F.lod.x * exp2(inst.w);
  let d = distance(xz, F.cam.xz);
  let k = clamp((d - range * F.lod.y) / (range * (1.0 - F.lod.y)), 0.0, 1.0);
  xz -= fract(grid * 0.5) * 2.0 * inst.z * k;
  let s = surfaceAt(xz);
  var o : VOut;
  o.world = vec3f(xz.x, s.x, xz.y);
  o.water = s.y;
  o.pos = F.viewProj * vec4f(o.world, 1.0);
  // (cloud and smoke in front of the ground come from the clouds' picture, in airBetween)
  o.haze = vec4f(0.0, 0.0, 0.0, 1.0);
  return o;
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  if (n.y < 0.0) { n = -n; }
  let xz = v.world.xz;
  // near the player: footprints and ripples from the fine window tilt the surface a little
  let fuv = xz / F.fine.x;
  let near = 1.0 - smoothstep(0.36, 0.47, max(abs(xz.x - F.fine.y), abs(xz.y - F.fine.z)) / F.fine.x);
  var tread = 0.0;
  if (near > 0.0) {
    let e = 0.25 / F.fine.x;
    let f0 = textureSampleLevel(tFi, sRep, fuv, 0.0);
    let fx = textureSampleLevel(tFi, sRep, fuv + vec2f(e, 0.0), 0.0);
    let fz = textureSampleLevel(tFi, sRep, fuv + vec2f(0.0, e), 0.0);
    tread = f0.x * near;
    let d = vec2f(fx.x - f0.x, fz.x - f0.x) * -0.5 + vec2f(fx.y - f0.y, fz.y - f0.y) * 5.0;
    n = normalize(n + vec3f(-d.x, 0.0, -d.y) * near);
  }
  let uv = xz / F.map.x;
  let L = textureSampleLevel(tL, sLin, uv, 0.0);
  let Vw = textureSampleLevel(tV, sLin, uv, 0.0);
  let W = vec4f(Vw.w, Vw.x, Vw.y, Vw.z);                 // depth, velocity x, velocity z, ice
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);

  // what is on top, from the ground up
  var c = vec3f(0.36, 0.37, 0.39);                                   // bare grey ground
  // a measuring grid on the test ground: a line every 12 m, a bolder one every 96 m
  let gw = fwidth(xz);
  let g12 = abs(fract(xz / 12.0 + 0.5) - 0.5) * 12.0 / max(gw, vec2f(1e-4));
  let g96 = abs(fract(xz / 96.0 + 0.5) - 0.5) * 96.0 / max(gw, vec2f(1e-4));
  let fade12 = clamp(1.0 - max(gw.x, gw.y) / 3.0, 0.0, 1.0);
  let fade96 = clamp(1.0 - max(gw.x, gw.y) / 24.0, 0.0, 1.0);
  c *= 1.0 - 0.16 * fade12 * (1.0 - clamp(min(g12.x, g12.y), 0.0, 1.0)) - 0.22 * fade96 * (1.0 - clamp(min(g96.x, g96.y) * 0.6, 0.0, 1.0));
  let E = textureSampleLevel(tE, sLin, uv, 0.0);
  c *= 1.0 - 0.4 * clamp(E.x, 0.0, 1.0) - 0.15 * clamp(E.y * 0.6, 0.0, 1.0);     // cracked and pressed by heavy gravity
  c = mix(c, vec3f(0.42, 0.43, 0.30), clamp(S.z, 0.0, 1.0) * 0.8);   // dry grass and other fuel
  c = mix(c, vec3f(0.07, 0.065, 0.06), clamp(X.x, 0.0, 1.0));        // char
  c = mix(c, vec3f(0.80, 0.66, 0.42), smoothstep(0.0, 0.25, L.x));   // sand
  c = mix(c, vec3f(0.35, 0.62, 0.58), clamp(X.z, 0.0, 1.0) * smoothstep(0.0, 0.1, L.x));   // glass
  c = mix(c, vec3f(0.62, 0.30, 0.10), smoothstep(0.0, 0.04, L.z));   // fallen leaves
  c = mix(c, vec3f(0.30, 0.29, 0.28), smoothstep(0.0, 0.03, L.w));   // ash
  c = mix(c, vec3f(0.93, 0.95, 0.98), smoothstep(0.0, 0.12, L.y));   // snow
  c *= 1.0 - 0.3 * tread * clamp((L.x + L.y) * 8.0 + S.x, 0.0, 1.0);  // footprints show in sand, snow and wet ground
  c *= 1.0 - 0.45 * clamp(S.x, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.1, L.y));   // wet is darker
  c = mix(c, vec3f(0.72, 0.86, 0.94), smoothstep(0.0, 0.08, W.a));   // ice

  let skyMap = cloudSky(textureSampleLevel(tK, sLin, xz / (2.0 * F.map.x) + 0.25, 0.0), v.world);
  let sun = max(dot(n, F.sunDir.xyz), 0.0) * (0.3 + 0.7 * skyMap.y);        // clouds cast shadows
  let sky = 0.5 + 0.5 * n.y;
  let skyGrey = mix(F.skyTop.rgb, vec3f(dot(F.skyTop.rgb, vec3f(0.33))), 0.55) * 1.5;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), skyGrey, sky) * 0.55);

  // water: deeper is bluer and darker; the sky shows on it at a glancing angle
  let view = normalize(F.cam.xyz - v.world);
  if (W.r > 0.002) {
    let depth = W.r;
    let through = exp(-depth * vec3f(0.9, 0.35, 0.22));
    var wc = col * through + vec3f(0.02, 0.10, 0.14) * (1.0 - through.b) * (0.4 + 0.6 * sun);
    let fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
    let refl = skyColor(reflect(-view, n));
    wc = mix(wc, refl, fres);
    let speed = length(W.yz);
    wc += vec3f(0.9) * smoothstep(1.5, 5.0, speed) * 0.35;           // fast water shows white
    col = mix(col, wc, smoothstep(0.002, 0.03, depth));
  }
  // fire glows
  col += vec3f(4.0, 1.3, 0.25) * clamp(S.w, 0.0, 2.0);
  col += vec3f(1.2, 0.25, 0.05) * smoothstep(250.0, 900.0, S.y) * 0.6;   // hot ground

  // air in between, and the clouds
  let dist = distance(F.cam.xyz, v.world);
  col = airBetween(col, v.world, view, dist);
  let mark = groundMark(xz, gw.x + gw.y);
  col = mix(col, mark.rgb, mark.a);
  return vec4f(col, 1.0);
}
`
);
var SKY_PASS = (
  /* wgsl */
  `
${FRAME}
${SKY}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);          // depth 0 = the far end (reversed depth)
}
// The sky where nothing stands in front of it, and the clouds over it (from the clouds' picture).
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let dir = normalize(b.xyz / b.w - a.xyz / a.w);
  let uv = min(vec2f(v.ndc.x * 0.5 + 0.5, 0.5 - v.ndc.y * 0.5) * F.sky[0].xy, F.sky[0].zw);
  let cl = skyPicSmooth(uv, 0);
  return vec4f(fogBanks(skyColor(dir) * cl.a + cl.rgb, -dir, 2500.0), 1.0);
}
`
);

// src/gpu/wgsl/painted.js
var TERRAIN_PAINTED = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;        // height of the solid surface: ground + sand + snow + ice (32-bit, read by hand)
@group(1) @binding(1) var tD : texture_2d<f32>;        // water depth (32-bit, read by hand)
@group(1) @binding(2) var tL : texture_2d<f32>;        // sand, snow, leaves, ash (depths, m)
@group(1) @binding(3) var tS : texture_2d<f32>;        // wetness, temperature, fuel, fire
@group(1) @binding(4) var tX : texture_2d<f32>;        // char, canopy, glass, grip
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tK : texture_2d<f32>;        // sky map: rain, sunlight reaching the ground, cloud, smoke
@group(1) @binding(7) var tC : texture_3d<f32>;        // the air box: vapour, cloud, smoke, sunlight
@group(1) @binding(8) var tFi : texture_2d<f32>;       // the fine window: trodden, ripple height, ripple speed, brushed
@group(1) @binding(9) var sRep : sampler;
@group(1) @binding(10) var tV : texture_2d<f32>;       // water velocity x, z, ice, depth
@group(1) @binding(11) var tSh : texture_2d<f32>;      // light: top of the shadow, its height above the ground, smoothed ground height
@group(1) @binding(12) var tPaint : texture_2d<f32>;   // what the bare ground is: rock, gravel, cracked mud, how green
@group(1) @binding(13) var tNoise : texture_2d<f32>;   // four tiling noises
@group(1) @binding(14) var sTri : sampler;
@group(1) @binding(15) var tWind : texture_2d<f32>;    // the wind near the ground: x, z (m/s)
@group(1) @binding(16) var tE : texture_2d<f32>;       // marks: cracked 0..1, pressed down (m), flattened 0..1
@group(1) @binding(17) var tB : texture_2d<f32>;       // flowers: how thickly they grow, petals left, scorched, frosted
@group(1) @binding(19) var tGr : texture_2d<f32>;      // grass: how tall it stands now 0..1 (grown, mowed by the wind, burnt)
@group(1) @binding(18) var tKind : texture_2d<f32>;    // which kind of flower grows where (from the map; read cell by cell)
@group(1) @binding(20) var tWorld : texture_2d<u32>;   // a place that is a world: the whole of it, coarsely (see stream.js packWorld)
${FIELD_READ}
${SKY}
${MARK}
${CLOUD_SAMPLE}
${FLORA}
// The wind at a spot as flowers feel it: the field's, with the winds and whirls a power drives worked in as the
// simulation works them in (they are too small for the wind's own grid).
fn flWind(base : vec2f, field : vec2f) -> vec2f {
  var wnd = field; var Sx = vec2f(0.0); var Fx = 0.0;
  for (var i = 0; i < 4; i++) {
    let s4 = F.streams[i * 2]; if (s4.w <= 0.0) { continue; }
    let f = 1.0 - smoothstep(0.5, 1.0, distance(base, s4.xy) / max(s4.z, 0.01));
    Sx += F.streams[i * 2 + 1].xy * (s4.w * f); Fx += f;
  }
  if (Fx > 0.0) { wnd = mix(wnd, Sx / Fx, min(Fx, 1.0)); }
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = base - w.xy; let d = length(r); let f = 1.0 - smoothstep(0.5, 1.0, d / max(w.z, 0.01));
    if (f <= 0.0) { continue; }
    let rn = r / max(d, 0.3); let x = d / max(w.z * 0.33, 0.5); let swirl = w.w * x / (0.5 + 0.5 * x * x);
    wnd += (vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4) * f;
  }
  return wnd;
}

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,        // of the solid ground (the water's own surface is worked out per pixel)
  @location(2) haze : vec4f,       // cloud and smoke between the eye and here: light added (rgb), how much shows through (a)
  @location(3) water : f32,        // water depth at this vertex
}

// Beyond the map's edge the land goes on to the horizon: hills of the place's own kind (low dunes and mesas past the
// desert, mountains round the snow, rolling ground round the prairie), from noise, rising out of the map's own edge
// over a few hundred metres. (Stretching the edge outward made a flat plain with straight seams running off it.)
fn outsideBy(xz : vec2f) -> f32 { return max(max(-xz.x, xz.x - F.map.x), max(-xz.y, xz.y - F.map.x)); }
fn farHeight(xz : vec2f) -> f32 {
  let q = xz / F.farLand.z;
  let a = textureSampleLevel(tNoise, sTri, q * 0.37 + vec2f(0.13, 0.71), 0.0);
  let b = textureSampleLevel(tNoise, sTri, q + vec2f(0.41, 0.27), 0.0);
  let c = textureSampleLevel(tNoise, sTri, q * 2.7 + vec2f(0.77, 0.05), 0.0);
  var n = a.r * 0.55 + b.g * 0.30 + c.b * 0.15;
  n = mix(n, 1.0 - abs(n * 2.0 - 1.0), F.farLand.w);
  return F.farLand.x + (n - 0.35) * F.farLand.y;
}
// A place that is a world: beyond the window the land is the world's own, from its coarse map (whole numbers, read
// by hand): x the height of the top of the land, y the water's depth, a: sand, snow, growth, canopy, b: rock, gravel,
// tall grass, how green. Over the window's last 64 m the window's own land runs into it.
struct Far { h : f32, water : f32, a : vec4f, b : vec4f }
fn worldCell(i : vec2i) -> vec4u { let m = i32(textureDimensions(tWorld).x) - 1; return textureLoad(tWorld, clamp(i, vec2i(0), vec2i(m)), 0); }
fn worldUV(xz : vec2f) -> vec3f {
  let f = (xz + F.world.xy) / (F.world.z / f32(textureDimensions(tWorld).x)) - 0.5;
  return vec3f(f, 0.0);
}
fn worldHeight(xz : vec2f) -> vec2f {
  let f = worldUV(xz).xy; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = worldCell(i); let b = worldCell(i + vec2i(1, 0)); let c = worldCell(i + vec2i(0, 1)); let d = worldCell(i + vec2i(1, 1));
  let ha = vec2f(bitcast<f32>(a.x), bitcast<f32>(a.y)); let hb = vec2f(bitcast<f32>(b.x), bitcast<f32>(b.y));
  let hc = vec2f(bitcast<f32>(c.x), bitcast<f32>(c.y)); let hd = vec2f(bitcast<f32>(d.x), bitcast<f32>(d.y));
  return mix(mix(ha, hb, u.x), mix(hc, hd, u.x), u.y);
}
fn worldAt(xz : vec2f) -> Far {
  let f = worldUV(xz).xy; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = worldCell(i); let b = worldCell(i + vec2i(1, 0)); let c = worldCell(i + vec2i(0, 1)); let d = worldCell(i + vec2i(1, 1));
  var o : Far;
  let hw = mix(mix(vec2f(bitcast<f32>(a.x), bitcast<f32>(a.y)), vec2f(bitcast<f32>(b.x), bitcast<f32>(b.y)), u.x),
               mix(vec2f(bitcast<f32>(c.x), bitcast<f32>(c.y)), vec2f(bitcast<f32>(d.x), bitcast<f32>(d.y)), u.x), u.y);
  o.h = hw.x; o.water = hw.y;
  o.a = mix(mix(unpack4x8unorm(a.z), unpack4x8unorm(b.z), u.x), mix(unpack4x8unorm(c.z), unpack4x8unorm(d.z), u.x), u.y);
  o.b = mix(mix(unpack4x8unorm(a.w), unpack4x8unorm(b.w), u.x), mix(unpack4x8unorm(c.w), unpack4x8unorm(d.w), u.x), u.y);
  return o;
}
// how far the world's own land has taken over from the window's: 0 inside, 1 at the window's edge and beyond
fn worldBlend(xz : vec2f) -> f32 { return select(0.0, smoothstep(-64.0, 0.0, outsideBy(xz)), F.world.z > 0.0); }
fn landAt(xz : vec2f) -> f32 {
  let o = outsideBy(xz);
  if (F.world.z > 0.0) {
    if (o < -64.0) { return fieldBilinear(tH, xz).r; }
    let wh = worldHeight(xz).x;
    if (o >= 0.0) { return wh; }
    return mix(fieldBilinear(tH, xz).r, wh, smoothstep(-64.0, 0.0, o));
  }
  let h = fieldBilinear(tH, xz).r;
  if (o <= 0.0 || F.farLand.z <= 0.0) { return h; }
  return mix(h, farHeight(xz), smoothstep(0.0, 400.0, o));
}
// (where the land beyond borrows what lies on it: the map's own ground, mirrored out from its edge)
// Where a tiling noise is read at a spot, at a scale (m): the same wherever the window is in the world (the window's
// corner is added as the fraction of a tile it is, so the numbers stay small and exact).
fn wuv(xz : vec2f, s : f32) -> vec2f { return xz / s + fract(F.world.xy / s); }
fn mirrorUV(uv : vec2f) -> vec2f { let t = fract(uv * 0.5) * 2.0; return select(t, 2.0 - t, t > vec2f(1.0)); }

@vertex fn vs(@location(0) grid : vec2f, @location(1) inst : vec4f) -> VOut {
  var xz = inst.xy + grid * inst.z;
  // slide the in-between vertices onto the coarser grid as this level reaches the end of its range
  let range = F.lod.x * exp2(inst.w);
  let d = distance(xz, F.cam.xz);
  let k = clamp((d - range * F.lod.y) / (range * (1.0 - F.lod.y)), 0.0, 1.0);
  xz -= fract(grid * 0.5) * 2.0 * inst.z * k;
  let h = landAt(xz);
  var depth = select(fieldBilinear(tD, xz).r, 0.0, outsideBy(xz) > 0.0 && F.farLand.z > 0.0);
  let wb = worldBlend(xz);
  if (wb > 0.0) { depth = mix(select(fieldBilinear(tD, xz).r, 0.0, outsideBy(xz) > 0.0), worldHeight(xz).y, wb); }
  // the lie of the land, from the heights a little way off on each side (further off where the pieces are coarse)
  let e = max(F.map.y, inst.z * (1.0 + k));
  let hx0 = landAt(xz - vec2f(e, 0.0)); let hx1 = landAt(xz + vec2f(e, 0.0));
  let hz0 = landAt(xz - vec2f(0.0, e)); let hz1 = landAt(xz + vec2f(0.0, e));
  var o : VOut;
  o.world = vec3f(xz.x, h + depth, xz.y);
  o.nrm = vec3f(hx0 - hx1, 2.0 * e, hz0 - hz1);
  o.water = depth;
  o.pos = F.viewProj * vec4f(o.world, 1.0);
  // (cloud and smoke in front of the ground come from the clouds' picture, in airBetween)
  o.haze = vec4f(0.0, 0.0, 0.0, 1.0);
  return o;
}

// Distance from p to the segment a-b.
fn segDist(p : vec2f, a : vec2f, b : vec2f) -> f32 {
  let ab = b - a; let t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return distance(p, a + ab * t);
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let xz = v.world.xz;
  let beyond = (F.farLand.z > 0.0 || F.world.z > 0.0) && outsideBy(xz) > 0.0;
  let uv = select(xz / F.map.x, mirrorUV(xz / F.map.x), beyond && F.world.z <= 0.0);
  let toEye = F.cam.xyz - v.world;
  let dist = length(toEye);
  let view = toEye / dist;
  var n = normalize(v.nrm);
  let slope = sqrt(max(1.0 - n.y * n.y, 0.0)) / max(n.y, 0.05);        // rise over run

  // ---- noise, at three sizes (read first: these need to know how big a pixel is on the ground)
  let nFar = textureSample(tNoise, sTri, wuv(xz, 331.0) + vec2f(0.37, 0.11));
  let nMid = textureSample(tNoise, sTri, wuv(xz, 41.0));
  let nNear = textureSample(tNoise, sTri, wuv(xz, 4.7));
  let wd = F.wind.xy;
  let along = dot(xz, wd);
  // sand ripples: big ones a couple of metres apart that show from afar, fine ones under the feet
  // (the ripples' phase from the window's corner, a whole number of ripples off: so they stay put as it moves)
  let ph1 = along / 2.7 + fract(dot(F.world.xy, wd) / 2.7) + nMid.r * 1.0 + nFar.b * 2.2;
  let ph2 = along / 0.21 + fract(dot(F.world.xy, wd) / 0.21) + nNear.r * 0.55 + nMid.g * 1.6;
  let aa1 = 1.0 - smoothstep(0.16, 0.45, fwidth(ph1));
  let aa2 = 1.0 - smoothstep(0.16, 0.45, fwidth(ph2));
  let px = fwidth(xz.x) + fwidth(xz.y);                                // metres a pixel spans on the ground, roughly

  // ---- the fields
  var L = textureSampleLevel(tL, sLin, uv, 0.0);
  var Vw = textureSampleLevel(tV, sLin, uv, 0.0);
  var S = textureSampleLevel(tS, sLin, uv, 0.0);
  var X = textureSampleLevel(tX, sLin, uv, 0.0);
  var P = textureSampleLevel(tPaint, sLin, uv, 0.0);
  if (F.farLand.z > 0.0) { P = mix(P, vec4f(0.0, 0.0, 0.0, P.a), smoothstep(-80.0, 40.0, outsideBy(xz))); }
  var Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let skyMap = cloudSky(textureSampleLevel(tK, sLin, xz / (2.0 * F.map.x) + 0.25, 0.0), v.world);
  var E = textureSampleLevel(tE, sLin, uv, 0.0);
  // (from afar thin snow lying cell by cell is seen as a whole: four reads spread over a few cells)
  // (spread wider the further off, and turned a different way at every spot: a fixed square of reads kept the cells'
  // shape, and the snow's edge showed as rows of scallops from high up)
  if (F.farMat.y > 0.0 && px > 0.12 && !beyond) {
    let rr = clamp(px / F.map.y * 0.7, 0.9, 2.6) / F.map.z;
    let an = nNear.r * 6.2832 + nMid.b * 3.0;
    let o1 = vec2f(cos(an), sin(an)) * rr; let o2 = vec2f(-o1.y, o1.x);
    L.y = 0.25 * (textureSampleLevel(tL, sLin, uv + o1, 0.0).y + textureSampleLevel(tL, sLin, uv - o1, 0.0).y
                + textureSampleLevel(tL, sLin, uv + o2, 0.0).y + textureSampleLevel(tL, sLin, uv - o2, 0.0).y);
  }
  // (beyond the edge: plain ground of the place's own kind, nothing that has happened, none of the map's landmarks;
  // across a band at the edge the map's own ground turns into it, so that no straight line shows where the map ends)
  let bk = select(0.0, smoothstep(-80.0, 40.0, outsideBy(xz)), F.farLand.z > 0.0);
  if (bk > 0.0) {
    L = mix(L, vec4f(F.farMat.x, F.farMat.y * (1.0 - smoothstep(0.8, 1.3, slope)), 0.0, 0.0), bk);
    S.z = mix(S.z, F.farMat.z, bk); X.y = mix(X.y, X.y * F.farMat.w, bk);
  }
  // (a world: what lies on the land beyond is the world's own, from its coarse map)
  // (everything else read from the fields there would be their edge smeared outward in straight stripes)
  let wk = worldBlend(xz);
  var farTall = 0.0;
  if (wk > 0.0) {
    let fw = worldAt(xz);
    L = mix(L, vec4f(fw.a.x, fw.a.y, 0.0, 0.0), wk);
    S = mix(S, vec4f(select(0.2, 1.0, fw.water > 0.01), S.y, fw.a.z, 0.0), wk); X = mix(X, vec4f(0.0, fw.a.w, 0.0, X.w), wk);
    P = mix(P, vec4f(fw.b.x, fw.b.y, 0.0, fw.b.w), wk);
    Vw = mix(Vw, vec4f(0.0, 0.0, 0.0, fw.water), wk);
    E = mix(E, vec4f(0.0), wk);
    farTall = fw.b.z;
  }
  if (beyond) { Vw = select(vec4f(0.0), Vw, F.world.z > 0.0); S = vec4f(S.x, 20.0, S.z, 0.0); X = vec4f(0.0, X.y, 0.0, X.w); E = vec4f(0.0); Sh = vec4f(v.world.y, 0.0, v.world.y, -1.0e6); }
  // (the land beyond is too far off for its smaller hills to be drawn as shapes: they are given by the light, dunes
  // lying across the wind beyond the desert, broken ground elsewhere)
  if (bk > 0.0) {
    n = normalize(n + (vec3f(nFar.g - 0.5, 0.0, nFar.b - 0.5) * 0.55 + vec3f(nMid.r - 0.5, 0.0, nMid.a - 0.5) * 0.12) * bk);
    let dune = sin(dot(xz, F.wind.xy) / 55.0 + nFar.r * 8.0 + nFar.a * 5.0);
    n = normalize(n + vec3f(F.wind.x, 0.0, F.wind.y) * dune * 0.28 * smoothstep(0.25, 0.75, nFar.a) * bk * step(0.5, F.farMat.x));
  }
  let depth = Vw.w;
  let ground = v.world.y - v.water;                                    // height of the solid surface here
  let wet = clamp(S.x, 0.0, 1.0);

  // near the player: footprints and ripples on water from the fine window
  let fuv = xz / F.fine.x;
  let nearWin = 1.0 - smoothstep(0.36, 0.47, max(abs(xz.x - F.fine.y), abs(xz.y - F.fine.z)) / F.fine.x);
  var tread = 0.0; var fineTilt = vec2f(0.0); var waveTilt = vec2f(0.0);
  if (nearWin > 0.0) {
    let e = 0.25 / F.fine.x;
    let f0 = textureSampleLevel(tFi, sRep, fuv, 0.0);
    let fx = textureSampleLevel(tFi, sRep, fuv + vec2f(e, 0.0), 0.0);
    let fz = textureSampleLevel(tFi, sRep, fuv + vec2f(0.0, e), 0.0);
    tread = f0.x * nearWin;
    fineTilt = vec2f(fx.x - f0.x, fz.x - f0.x) * -0.5 * nearWin;
    waveTilt = vec2f(fx.y - f0.y, fz.y - f0.y) * 5.0 * nearWin;
  }

  // ---- what the bare ground is
  let grain = nNear.b;
  // packed earth
  var c = mix(F.pal[3].rgb, F.pal[4].rgb, nMid.a) * (0.9 + 0.2 * grain);
  // gravel of the riverbed: pale and dark stones
  let pebble = smoothstep(0.42, 0.62, nNear.b) * (1.0 - smoothstep(0.02, 0.12, px));
  let gravel = mix(F.pal[7].rgb, F.pal[8].rgb, nMid.r) * (0.80 + 0.45 * pebble + 0.12 * (nNear.g - 0.5));
  c = mix(c, gravel, P.g);
  // the playa: pale mud dried into plates, with dark cracks between
  if (P.b > 0.01) {
    let lodC = log2(max(px * 256.0 / 1.9, 1.0));
    let k1 = textureSampleLevel(tNoise, sTri, wuv(xz, 1.9), lodC);
    let k2 = textureSampleLevel(tNoise, sTri, wuv(xz, 7.3) + vec2f(0.5, 0.2), lodC - 1.9);
    let crack = (1.0 - smoothstep(0.012, 0.05 + px * 0.25, abs(k1.r - k1.a))) * (1.0 - smoothstep(0.2, 0.6, px))
              + (1.0 - smoothstep(0.008, 0.03 + px * 0.06, abs(k2.g - k2.r))) * 0.7;
    var mud = mix(vec3f(0.66, 0.56, 0.44), vec3f(0.80, 0.72, 0.60), nMid.r) * (0.94 + 0.12 * k1.b);
    mud *= 1.0 - 0.55 * clamp(crack, 0.0, 1.0);
    c = mix(c, mud, P.b);
  }
  // rock: sandstone in level bands, darker seams between them, streaks down the steep faces
  // (and the ground the earth power drew up: fresh rock)
  let rockAmt = max(max(P.r, smoothstep(0.95, 1.3, slope) * (1.0 - P.b)), smoothstep(0.6, 2.6, -E.y) * 0.9);
  // streaks down the fall line of steep ground (the weathering of rock faces; the gullies snow keeps to on them),
  // read along whichever diagonal runs nearer the slope's contour (one alone runs along the contour on some faces,
  // and its streaks became stripes along the slope). In world metres.
  let lodS = log2(max(px * 256.0 / 9.0, 1.0));
  let contour = normalize(vec2f(-n.z, n.x) + vec2f(1e-4, 0.0));
  let sA = textureSampleLevel(tNoise, sTri, vec2f((xz.x + xz.y) / 9.0 + fract((F.world.x + F.world.y) / 9.0), ground / 70.0), lodS).a;
  let sB = textureSampleLevel(tNoise, sTri, vec2f((xz.x - xz.y) / 9.0 + fract((F.world.x - F.world.y) / 9.0), ground / 70.0 + 0.5), lodS).a;
  let streak = mix(sB, sA, smoothstep(0.35, 0.65, abs(dot(contour, vec2f(0.7071, 0.7071)))));
  if (rockAmt > 0.01) {
    let band = ground * 0.075 + nMid.g * 0.55 + nFar.r * 1.6;
    let bt = fract(band); let tone = fract(floor(band) * 0.618 + 0.3);
    // (the bands show on faces; level rock is weathered to one tone)
    let face = smoothstep(0.25, 0.75, slope);
    let rockMid = mix(F.pal[0].rgb, F.pal[1].rgb, 0.5);
    var rock = mix(rockMid, mix(F.pal[0].rgb, F.pal[1].rgb, tone), F.pal[0].w);
    rock = mix(rock, F.pal[2].rgb, smoothstep(0.75, 0.95, tone) * 0.6 * F.pal[0].w);
    rock *= 1.0 - 0.40 * smoothstep(0.80, 0.94, bt) * smoothstep(1.0, 0.94, bt) * F.pal[0].w;
    // (level rock is not smooth either: weathered paler and darker in patches, split by joints, spotted with lichen;
    // plain, it read as poured concrete)
    let lodJ = log2(max(px * 256.0 / 6.0, 1.0));
    let kj = textureSampleLevel(tNoise, sTri, wuv(xz, 6.0) + vec2f(0.37, 0.11), lodJ);
    let joint = (1.0 - smoothstep(0.004, 0.016 + px * 0.12, abs(kj.r - kj.g))) * (1.0 - smoothstep(0.2, 0.8, px)) * smoothstep(0.3, 0.6, kj.b);
    var flatRock = mix(rockMid * 0.80, rockMid * 1.14, smoothstep(0.2, 0.8, nFar.a * 0.5 + nMid.a * 0.3 + nNear.g * 0.2)) * (0.90 + 0.2 * grain);
    flatRock *= 1.0 - 0.32 * joint;
    let lichen = smoothstep(0.62, 0.74, nMid.b * 0.7 + nNear.r * 0.3) * (1.0 - joint);
    flatRock = mix(flatRock, flatRock * mix(vec3f(0.78, 0.80, 0.66), vec3f(1.12, 1.06, 0.84), nNear.a), lichen * 0.6);
    rock = mix(flatRock, rock, face);
    let steep = smoothstep(0.7, 1.6, slope);
    rock *= mix(1.0, 0.62 + 0.6 * streak, steep);
    rock *= 0.90 + 0.20 * nNear.r * face + 0.08 * grain;
    c = mix(c, rock, rockAmt);
    // craggy: the rock's face is not smooth
    n = normalize(n + (vec3f(nNear.g - 0.5, 0.0, nNear.a - 0.5) * 0.5 + vec3f(nMid.b - 0.5, 0.0, nMid.r - 0.5) * 0.5) * rockAmt * (0.25 + 0.75 * face));
  }
  // growth: the ground under grass and scrub, straw-dry or green
  let turf = mix(F.pal[9].rgb, F.pal[10].rgb, P.a) * (0.8 + 0.4 * nNear.g);
  c = mix(c, turf, clamp(S.z * 1.3, 0.0, 1.0) * (0.5 + 0.5 * P.a) * (1.0 - rockAmt));

  // ---- sand
  let sandCover = smoothstep(0.015, 0.20, L.x);
  // (from afar thin snow is a grey-white blend, mottled: a hard edge at a set depth turned the 3 m cells into specks)
  let farK = smoothstep(0.6, 2.5, px);
  // (and its edge is mottled, so that the 3 m cells under it do not show as steps where it thins out)
  // (the mottling only where there is some snow: on bare ground it must add none)
  // (on steep faces it keeps to the gullies down the fall line, crisply: blurred over half a metre of depth and
  // mottled in broad blobs, a snowy wall read from the air as grey smudges)
  let faceS = smoothstep(0.6, 1.0, slope);
  let snowCover = smoothstep(0.0, 0.12 * mix(1.0, mix(4.0, 1.5, faceS), farK), L.y + ((nMid.g - 0.5) * 0.12 * (1.0 - faceS) + (nNear.b - 0.5) * 0.05 + (streak - 0.5) * 0.32 * faceS) * smoothstep(0.0, 0.03, L.y)) * mix(1.0, mix(0.8 + 0.4 * nMid.g, 1.0, faceS), farK);
  let hollow = ground - Sh.z;                                          // above (+) or below (-) the land around
  var sand = mix(F.pal[5].rgb, F.pal[6].rgb, clamp(0.55 + hollow * 0.05 + (nFar.g - 0.5) * 0.9 + (nMid.a - 0.5) * 0.25, 0.0, 1.0));
  let smoothFace = smoothstep(0.50, 0.62, slope);                      // slip faces are swept smooth
  let ripple = sandCover * (1.0 - 0.85 * wet) * (1.0 - tread) * (1.0 - smoothFace) * (1.0 - clamp(X.z, 0.0, 1.0)) * (1.0 - smoothstep(0.0, 0.06, Vw.z));
  let r1 = sin(ph1 * 6.2832); let r2 = sin(ph2 * 6.2832);
  let t1 = cos(ph1 * 6.2832) * (1.0 + 0.6 * r1); let t2 = cos(ph2 * 6.2832) * (1.0 + 0.6 * r2);
  sand *= 1.0 + (r1 * 0.035 * aa1 + r2 * 0.06 * aa2) * ripple + (grain - 0.5) * 0.10;
  c = mix(c, sand, sandCover);
  // sand on the move: where the wind over open dry sand is strong enough to lift it, pale wisps of it skim the
  // ground the way the wind goes (two copies of the pattern take turns sliding, so it never has to jump back)
  let wv = textureSampleLevel(tWind, sLin, uv, 0.0).xy;
  let blowing = smoothstep(6.5, 14.0, length(wv)) * sandCover * (1.0 - wet) * (1.0 - clamp(X.z, 0.0, 1.0));
  if (blowing > 0.01) {
    let T = 2.6; let f0 = fract(F.cam.w / T); let f1 = fract(F.cam.w / T + 0.5);
    let go = wv * 0.5 * T;
    let lodB = log2(max(px * 256.0 / 6.5, 1.0));
    let n0 = textureSampleLevel(tNoise, sTri, (xz - go * (f0 - 0.5)) / 6.5 + fract(F.world.xy / 6.5), lodB).r + textureSampleLevel(tNoise, sTri, (xz - go * (f0 - 0.5) - wv * 0.12) / 6.5 + fract(F.world.xy / 6.5), lodB).r;
    let n1 = textureSampleLevel(tNoise, sTri, (xz - go * (f1 - 0.5)) / 6.5 + fract(F.world.xy / 6.5) + vec2f(0.37, 0.19), lodB).r + textureSampleLevel(tNoise, sTri, (xz - go * (f1 - 0.5) - wv * 0.12) / 6.5 + fract(F.world.xy / 6.5) + vec2f(0.37, 0.19), lodB).r;
    let w1 = abs(f0 * 2.0 - 1.0);
    let wisp = smoothstep(0.98, 1.36, mix(n0, n1, w1)) * blowing;
    c = mix(c, vec3f(0.88, 0.70, 0.48), wisp * 0.8);
  }
  // ---- tall grass (the prairie's, and wherever bloom grows it): from afar the ground is its colour, green or straw
  // in broad swathes, and the wind's waves pass over it as paler bands (the same waves the grass near the eye leans
  // in). Near the eye, where the clumps themselves are drawn, it is the shaded ground between them. Mowed by a hard
  // wind or burnt, it is gone (the char shows).
  {
    let gk = mix(textureSampleLevel(tGr, sLin, uv, 0.0).x, farTall, wk);
    if (gk > 0.02) {
      let alive = smoothstep(0.012, 0.10, S.z);
      let gw = xz + F.world.xy;
      // (broad swathes of green and gold a few hundred metres across, a little variety within them: patches of
      // the same size as the eye's distance to them read as blotches. Golden on the crests, green in the swales.)
      let dry = clamp(0.42 + (flNoise(gw / 173.0, 57u) - 0.5) * 0.7 + (flNoise(gw / 31.0, 55u) - 0.5) * 0.30 + (flNoise(gw / 7.0, 56u) - 0.5) * 0.12 + clamp(hollow * 0.08, -0.25, 0.25), 0.0, 1.0);
      var gc = mix(F.grass[0].rgb, F.grass[1].rgb, dry) * (0.84 + 0.32 * nNear.g) * (0.94 + 0.12 * nMid.r);
      gc *= 0.88 + 0.30 * min(length(floraLean(gw, flWind(xz, wv), F.drift.xy)), 1.0);
      let rim3 = F.flora[7].z - max(abs(xz.x - F.flora[7].x), abs(xz.y - F.flora[7].y));
      gc *= 1.0 - 0.42 * smoothstep(0.3, 9.0, rim3);
      c = mix(c, gc, smoothstep(0.02, 0.12, gk) * (0.2 + 0.8 * alive) * (1.0 - rockAmt) * (1.0 - sandCover) * (1.0 - smoothstep(0.7, 1.3, slope)) * (1.0 - smoothstep(1.5, 3.0, abs(E.y))));
    }
  }
  // (wind-packed snow has the big ripples too, fainter)
  let rippleSnow = snowCover * (1.0 - tread) * (1.0 - smoothFace) * (1.0 - smoothstep(0.0, 0.06, Vw.z)) * 0.6;
  n = normalize(n + vec3f(wd.x, 0.0, wd.y) * ((t1 * 0.085 * aa1 + t2 * 0.20 * aa2) * ripple + t1 * 0.085 * aa1 * rippleSnow) + vec3f(-fineTilt.x, 0.0, -fineTilt.y));

  // ---- pressed by heavy gravity: cracks that widen the harder it was pressed, packed and darkened ground
  if (E.x > 0.015) {
    let lodK = log2(max(px * 256.0 / 2.4, 1.0));
    let k1 = textureSampleLevel(tNoise, sTri, wuv(xz, 2.4) + vec2f(0.13, 0.71), lodK);
    let k2 = textureSampleLevel(tNoise, sTri, wuv(xz, 8.5) + vec2f(0.5, 0.2), lodK - 1.82);
    let wide = 0.02 + 0.10 * E.x;
    let lines = max((1.0 - smoothstep(wide * 0.4, wide + px * 0.2, abs(k1.r - k1.a))) * (1.0 - smoothstep(0.25, 0.8, px)),
                    1.0 - smoothstep(wide * 0.3, wide * 0.8 + px * 0.05, abs(k2.g - k2.r)));
    c *= 1.0 - 0.8 * lines * smoothstep(0.015, 0.3, E.x) * (1.0 - 0.6 * sandCover);
  }
  c *= 1.0 - 0.16 * clamp(E.y * 0.6, 0.0, 1.0);
  c *= mix(1.0, 0.28, smoothstep(1.5, 7.0, E.y));                       // a chasm's depths are dark
  // ---- what lies or has happened on top
  c = mix(c, vec3f(0.045, 0.04, 0.038), clamp(X.x, 0.0, 1.0));                                         // char
  let glass = clamp(X.z, 0.0, 1.0) * sandCover;
  c = mix(c, mix(vec3f(0.07, 0.15, 0.13), vec3f(0.24, 0.30, 0.19), nMid.a), glass);                    // sand fused to glass: dark, green-brown
  c = mix(c, mix(vec3f(0.62, 0.30, 0.10), vec3f(0.74, 0.50, 0.14), nNear.g), smoothstep(0.0, 0.04, L.z)); // fallen leaves
  // soot: a thin fall of it blackens whatever it lies on; where ash lies thick it is grey
  c = mix(c, vec3f(0.035, 0.032, 0.030), smoothstep(0.0, 0.003, L.w) * 0.8 * (1.0 - glass));
  c = mix(c, vec3f(0.30, 0.29, 0.28), smoothstep(0.012, 0.05, L.w) * 0.7);
  let snow = snowCover;
  c = mix(c, vec3f(0.92, 0.94, 0.98), snow);
  c *= 1.0 - 0.32 * tread * clamp((L.x + L.y) * 8.0 + wet, 0.0, 1.0);                                   // footprints
  c *= 1.0 - 0.52 * wet * (1.0 - snow);                                                                 // wet is darker
  // rime where the ground is bitterly cold
  c = mix(c, vec3f(0.86, 0.92, 0.98), (1.0 - smoothstep(-28.0, -3.0, S.y)) * 0.45 * (1.0 - snow));
  // ice: frost-white where it is thin, bluer the thicker it is, with pale veins and bubbles in it
  let ice = smoothstep(0.0, 0.06, Vw.z);
  if (ice > 0.0) {
    let lodI = log2(max(px * 256.0 / 3.3, 1.0));
    let ki = textureSampleLevel(tNoise, sTri, wuv(xz, 3.3) + vec2f(0.21, 0.63), lodI);
    let veins = (1.0 - smoothstep(0.012, 0.05 + px * 0.2, abs(ki.r - ki.g))) * (1.0 - smoothstep(0.3, 1.0, px));
    var iceC = mix(vec3f(0.78, 0.89, 0.96), vec3f(0.16, 0.44, 0.70), 1.0 - exp(-Vw.z * 0.5));
    iceC = mix(iceC, vec3f(0.92, 0.97, 1.0), veins * 0.65 + 0.10 * ki.b);
    c = mix(c, iceC, ice);
    // a dusting of snow on the ice lies in drifts
    c = mix(c, vec3f(0.92, 0.94, 0.98), snow * smoothstep(0.42, 0.68, nMid.r + (nNear.g - 0.5) * 0.2) * 0.85);
  }

  // ---- flowers. Near the eye they are drawn one by one; everywhere else they are painted here: each one a dab
  // of its colour where it stands (the same ones, by the same numbers, as those drawn one by one), running
  // together into strokes of colour further off and into a wash of the field's mixed colour far away. The dabs
  // lean with the wind as the flowers do, so a far field ripples as the wind passes over it. The giants (dandelion,
  // daisy, sunflower) are painted the same way, a metre to a flower, in their own colours.
  if (F.flora[0].w > 0.5) {
    var B = textureSampleLevel(tB, sLin, uv, 0.0);
    if (beyond) { B.x = 0.0; }
    B.x *= 1.0 - wk;
    if (B.x > 0.004) {
      // (looked up a cell at a time, a little off by a noise: else the rim of a field of giants is a stair of 3 m steps)
      let kind = i32(textureLoad(tKind, clamp(vec2i(uv * F.map.z + (nNear.ga - 0.5) * 1.4), vec2i(0), vec2i(i32(F.map.z) - 1)), 0).r * 255.0 + 0.5);
      var c0 = F.flora[0].rgb; var c1 = F.flora[1].rgb; var c2 = F.flora[2].rgb; var eye = F.flora[3].rgb; var eyeR = 0.0;
      var stems = F.flora[4].rgb * 0.8; var cs = ${FLORA_CELL}; var seed = 0u; var sq = F.flora[5];
      var headR = F.flora[2].w * 1.1 + 0.05; var tall = F.flora[3].w * 0.9; var band = 7.0;
      if (kind > 0) {
        cs = ${GIANT_CELL}; seed = 20u; sq = F.flora[6]; band = 14.0; stems = vec3f(0.14, 0.30, 0.09);
        if (kind == 1) { c0 = vec3f(0.90, 0.92, 0.95); headR = ${(GIANT_HEAD[1] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[1] * 0.45).toFixed(2)}; }
        else if (kind == 2) { c0 = vec3f(0.98, 0.98, 0.95); eye = vec3f(1.0, 0.76, 0.08); eyeR = 0.32; headR = ${(GIANT_HEAD[2] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[2] * 0.45).toFixed(2)}; }
        else { c0 = vec3f(1.0, 0.70, 0.03); eye = vec3f(0.22, 0.12, 0.04); eyeR = 0.6; headR = ${(GIANT_HEAD[3] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[3] * 0.4).toFixed(2)}; }
        c1 = c0; c2 = c0;
      }
      let big = cs / ${FLORA_CELL};                   // (a giant's dab is seen from that much further off)
      let fine = 1.0 - smoothstep(0.10 * big, 0.28 * big, px); let strokes = 1.0 - smoothstep(0.6 * big, 1.7 * big, px);
      // (in world metres: the same flowers, by the same numbers, wherever the window is)
      var q = xz + F.world.xy;
      if (strokes > 0.0) { q = q - floraLean(xz + F.world.xy, flWind(xz, wv), F.drift.xy) * tall; }
      let tone = floraTone(xz + F.world.xy);
      // far away: the colours mixed as they grow here; seen low across a field the heads hide the ground between them
      var fcol = c0 * tone.x + c1 * (tone.y - tone.x) + c2 * (1.0 - tone.y);
      if (kind > 1) { fcol = mix(fcol, eye, eyeR * eyeR * 0.8); }
      // (a field of giants seen from above is their heads and their leaves between them, not one colour: the heads
      // hide the leaves when looked at low across the field, a good half of them show from straight above)
      let headsShow = mix(0.88, 0.42, smoothstep(0.12, 0.8, view.y));
      if (kind > 0) { fcol = mix(stems * 0.8, fcol, headsShow) * (0.75 + 0.5 * nNear.r); }
      // (the small flowers are sparse over the grass: from a little way off a tint of colour, not a carpet)
      // (and their mixed colour is muted: three bright colours mixed read as a grey-violet stain from afar)
      if (kind == 0) { fcol = mix(vec3f(dot(fcol, vec3f(0.3, 0.5, 0.2))), fcol, 0.65); }
      var cover = (1.0 - exp(-0.55 * B.x / max(view.y, 0.14))) * select(0.24, 1.0, kind > 0);
      if (strokes > 0.0) {
        // nearer: strokes of single colours, about a metre across
        let k = smoothstep(0.22, 0.78, flNoise(q / (0.95 * big), 21u));
        var sc = c2; if (k < tone.x) { sc = c0; } else if (k < tone.y) { sc = c1; }
        sc *= select(0.84, 0.66, kind > 0) + select(0.32, 0.68, kind > 0) * flNoise(q / (0.31 * big), 23u);
        // (the small flowers' strokes are speckled, a colour leaning one way, not solid blots of one colour a metre
        // across: from above those read as camouflage)
        if (kind == 0) { sc = mix(fcol, sc, 0.5); }
        // (seen from above a daisy's or a sunflower's dark middle shows, and its leaves between the heads)
        if (kind > 1) { sc = mix(sc, eye, eyeR * eyeR * 0.7 * smoothstep(0.05, 0.6, view.y)); }
        // (the giants: heads here and there, their dark leaves between, so a field seen from the air has a grain)
        if (kind > 0) {
          let hn = flNoise(q / (0.45 * big), 24u) * 0.7 + flNoise(q / (1.4 * big), 25u) * 0.3;
          let head = smoothstep(-0.04, 0.04, 0.5 + (headsShow - 0.5) * 0.55 - hn);     // (the noise gathers round a half: this covers about headsShow of it)
          sc = mix(stems * (0.55 + 0.5 * flNoise(q / (0.8 * big), 26u)), sc, head);
        }
        // (looked at from above the heads cover only part of the ground, the green between them shows; low across a
        // field they hide it)
        // (softly: a hard cut where the field thins drew a hairy ring round the nearer part of a field, seen from the air.
        // On average as much as the wash further off covers, so that no ring shows where the one gives way to the other)
        let scov = smoothstep(-0.15, 0.45, B.x * 1.25 - flNoise(q / (0.6 * big), 22u) * 0.75 + 0.08) * (1.0 - exp(-0.55 * max(B.x, 0.25) / max(view.y, 0.14))) * 1.15;
        fcol = mix(fcol, sc, strokes); cover = mix(cover, scov * select(0.22, 1.0, kind > 0), strokes);
      }
      if (kind > 0) { cover *= mix(0.85, 0.6, smoothstep(0.1, 0.9, view.y)); }
      if (fine > 0.0) {
        // nearer still: every one its own dab (a daisy's or a sunflower's with its middle)
        let gq = q / cs; let g0 = vec2i(floor(gq - 0.5));
        var dcol = vec3f(0.0); var dcov = 0.0;
        for (var j = 0; j < 2; j++) { for (var i = 0; i < 2; i++) {
          let g = g0 + vec2i(i, j);
          if (select(B.x * 0.5, smoothstep(0.0, 0.45, B.x), kind > 0) <= 0.01 + 0.98 * flHash(g, 13u + seed)) { continue; }
          let r4 = flHash(g, 14u + seed);
          let mid = (vec2f(g) + vec2f(0.1 + 0.8 * flHash(g, 11u + seed), 0.1 + 0.8 * flHash(g, 12u + seed))) * cs;
          let rad = headR * (0.72 + 0.6 * r4);
          let dd = distance(q, mid);
          let a = 1.0 - smoothstep(rad * 0.7, rad, dd);
          if (a <= dcov) { continue; }
          let r = fract(r4 * 7.31 + 0.13);
          var dc = c2; if (r < tone.x) { dc = c0; } else if (r < tone.y) { dc = c1; }
          dcol = mix(dc * (0.80 + 0.30 * fract(r4 * 13.7)), eye, step(dd, rad * eyeR)); dcov = a;
        } }
        fcol = mix(fcol, dcol, fine * step(0.001, dcov)); cover = mix(cover, dcov, fine);
      }
      // their state: petals gone (stems and leaves are left), dried, charred, frosted
      // (where they are drawn one by one a dab is the plant's leaves on the ground, not its flowers: those stand above
      // it there. For the small flowers that is right at the feet; for the giants, wherever they stand tall)
      let rim = sq.z - max(abs(xz.x - sq.x), abs(xz.y - sq.y));
      let inSquare = smoothstep(select(0.3, 0.5, kind > 0), band, rim);
      let atFeet = inSquare * select(1.0 - smoothstep(5.0, 15.0, dist), 1.0, kind > 0);
      fcol = mix(fcol, stems * 0.9, atFeet); cover *= 1.0 - 0.35 * atFeet;
      fcol = mix(stems, fcol, smoothstep(0.0, 0.6, B.y)); cover *= 0.3 + 0.7 * B.y;
      fcol = mix(fcol, vec3f(0.40, 0.29, 0.12), smoothstep(0.05, 0.5, B.z) * 0.85);
      fcol = mix(fcol, vec3f(0.03, 0.028, 0.026), smoothstep(0.5, 0.95, B.z));
      fcol = mix(fcol, vec3f(0.82, 0.90, 1.0), B.w * 0.7);
      // less is painted under those drawn one by one (enough that the ground between them is never bare);
      // none under water or ice, or where they were torn out
      cover *= 1.0 - 0.5 * inSquare * select(1.0, 0.0, kind > 0);
      cover *= (1.0 - smoothstep(0.08, 0.4, depth + Vw.z)) * (1.0 - clamp(E.w, 0.0, 1.0));
      cover *= (1.0 - rockAmt) * (1.0 - smoothstep(0.7, 1.3, slope)) * (1.0 - smoothstep(1.5, 3.0, abs(E.y)));   // (none on rock, cliffs, fresh rock walls, chasms)
      c = mix(c, fcol, clamp(cover, 0.0, 1.0));
    }
  }

  // ---- tree crowns seen from afar: where the trees are too far off to draw one by one (a few pixels each), the
  // forest is painted as its crowns: clumps of the place's leaf colour, darker in the gaps between them
  if (F.crown.w > 0.5) {
    let farW = smoothstep(0.7, 1.8, dist * F.misc.w);
    // (four taps at a reach and a turn that wander, so that the forest's edge is soft over some metres; then cut
    // with noise, so that it runs ragged in and out instead of along the cells' straight lines)
    let an = nMid.a * 6.2832 + nNear.r * 2.0;
    let o1 = vec2f(cos(an), sin(an)) * (1.2 + 3.0 * nMid.b) / F.map.z; let o2 = vec2f(-o1.y, o1.x);
    var xb = 0.0;
    if (farW > 0.0) {
      xb = 0.25 * (textureSampleLevel(tX, sLin, uv + o1, 0.0).y + textureSampleLevel(tX, sLin, uv - o1, 0.0).y
                 + textureSampleLevel(tX, sLin, uv + o2, 0.0).y + textureSampleLevel(tX, sLin, uv - o2, 0.0).y);
      if (beyond) { xb = select(xb * F.farMat.w, X.y, F.world.z > 0.0); }
    }
    if (xb > 0.02) {
      let clump = smoothstep(0.35, 0.65, nMid.g * 0.6 + nNear.r * 0.4);
      let ragged = ((nMid.r - 0.5) * 0.5 + (nNear.g - 0.5) * 0.2) * (1.0 - smoothstep(0.6, 0.95, xb));
      let cover = smoothstep(0.04, 0.45, xb + ragged) * mix(0.6, 1.0, clump) * farW;
      c = mix(c, F.crown.rgb * (0.75 + 0.5 * nMid.b) * mix(0.7, 1.15, clump), cover);
      n = normalize(n + vec3f(nMid.r - 0.5, 0.0, nMid.a - 0.5) * 0.6 * cover);
    }
  }
  // ---- rings of force running out over the ground: a band of dust, pale, thrown up as it passes
  var ringDust = 0.0;
  for (var i = 0; i < 4; i++) { let r = F.rings[i]; if (r.w > 0.0) { ringDust += r.w * (1.0 - smoothstep(0.0, 3.0, abs(distance(xz, r.xy) - r.z))); } }
  c = mix(c, mix(F.pal[11].rgb, vec3f(0.85, 0.82, 0.76), 0.5), clamp(ringDust, 0.0, 0.8));

  // ---- light
  let sunDir = F.sunDir.xyz;
  let sunC = F.sunColor.rgb * F.sunColor.a;
  // the land's own shadow, the clouds', and the player's
  var lit = 1.0 - smoothstep(0.08, 1.5, Sh.y);
  lit *= 0.25 + 0.75 * skyMap.y;
  // under the palms: dappled shade that stirs a little (from afar the painted crowns carry the shade instead)
  let leafy = smoothstep(0.0, 2.5, Sh.w - ground) * (1.0 - smoothstep(0.7, 1.8, dist * F.misc.w));
  // (two scales of noise that do not line up: one alone repeats every few metres and tiles the shade into a lattice)
  if (leafy > 0.001) {
    let nL = textureSampleLevel(tNoise, sTri, wuv(xz, 11.3) + vec2f(0.29, 0.63), log2(max(px * 256.0 / 11.3, 1.0))).g;
    lit *= 1.0 - leafy * (0.28 + 0.42 * smoothstep(0.36, 0.64, nNear.r * 0.45 + nL * 0.55 + 0.05 * sin(F.cam.w * 1.7 + xz.x * 0.9 + xz.y * 0.6)));
  }
  let foot = F.player.xz - sunDir.xz / max(sunDir.y, 0.08) * max(F.player.y - ground, 0.0);
  let blob = segDist(xz, foot, foot - sunDir.xz / max(sunDir.y, 0.08) * 1.75);
  lit *= 1.0 - 0.85 * (1.0 - smoothstep(0.16, 0.42, blob)) * step(F.player.y - ground, 30.0);
  let nl = dot(n, sunDir);
  let soft = mix(0.0, 0.22, max(sandCover, snow));                     // sand and snow take light a little past the edge
  let direct = clamp((nl + soft) / (1.0 + soft), 0.0, 1.0) * lit;
  // open sky above, and warm light thrown back by sunlit ground around (strongest on sides and in hollows)
  let open = clamp(1.0 + hollow * 0.045, 0.55, 1.12);
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.30 + 0.70 * n.y);
  let bounce = sunC * vec3f(0.80, 0.46, 0.24) * (0.05 + 0.13 * (1.0 - n.y)) * (0.4 + 0.6 * skyMap.y);
  var col = c * (sunC * direct + (skyL + bounce) * open);
  // a sheen where the light skims the sand, glints off single grains near by, and a hard shine on wet ground and glass
  let hv = normalize(view + sunDir);
  let nh = max(dot(n, hv), 0.0);
  let glint = smoothstep(0.90, 0.98, nNear.b * (0.6 + 0.4 * nNear.a) + 0.35 * pow(nh, 24.0)) * (1.0 - smoothstep(6.0, 28.0, dist));
  col += sunC * lit * max(sandCover * (1.0 - wet), snow) * (pow(nh, 14.0) * 0.07 + glint * 0.5 * max(nl, 0.0));
  // (damp ground under grass is darker, not a mirror: only bare wet ground shines)
  var shine = max(max(wet * (1.0 - sandCover * 0.5) * 0.35 * (1.0 - smoothstep(0.08, 0.35, S.z)), glass * 0.9), ice * 0.85);
  col += sunC * lit * shine * pow(nh, 90.0) * 2.0 + skyColor(reflect(-view, n)) * shine * 0.10 * pow(1.0 - max(dot(n, view), 0.0), 3.0);
  // glass mirrors the sky at a glancing angle
  col = mix(col, skyBase(reflect(-view, n) * vec3f(1.0, -1.0, 1.0) * vec3f(1.0, sign(reflect(-view, n).y) * -1.0, 1.0)), glass * (0.06 + 0.6 * pow(1.0 - max(dot(n, view), 0.0), 3.0)));

  // ---- water: the ground shows through the shallows; deeper it turns blue-green; the sky lies on it
  if (depth > 0.002) {
    let flow = Vw.xy; let speed = length(flow);
    // ripples: two layers of noise sliding with the wind and the current, and the rings from the fine window
    let t = F.cam.w;
    let drift = wd * 0.35 + flow * 0.6;
    let lodW = log2(max(px * 256.0 / 3.1, 1.0));
    // (two copies of each layer take turns, each sliding for three seconds and fading out before it jumps back: the
    // current differs from place to place, and slid for the whole game the ripples of neighbours would drift apart)
    let ph = fract(t / 3.0); let ph2 = fract(t / 3.0 + 0.5); let wA = 1.0 - abs(2.0 * ph - 1.0);
    let w1 = mix(textureSampleLevel(tNoise, sTri, (xz - drift * ph2 * 3.0) / 3.1 + fract(F.world.xy / 3.1) + vec2f(0.31, 0.17), lodW).rg,
                 textureSampleLevel(tNoise, sTri, (xz - drift * ph * 3.0) / 3.1 + fract(F.world.xy / 3.1), lodW).rg, wA) - 0.5;
    let w2 = mix(textureSampleLevel(tNoise, sTri, (xz + drift.yx * vec2f(-0.6, 0.6) * ph2 * 3.0) / 1.3 + fract(F.world.xy / 1.3) + vec2f(0.71, 0.23), lodW + 1.25).ga,
                 textureSampleLevel(tNoise, sTri, (xz + drift.yx * vec2f(-0.6, 0.6) * ph * 3.0) / 1.3 + fract(F.world.xy / 1.3) + vec2f(0.4, 0.7), lodW + 1.25).ga, wA) - 0.5;
    let rough = 0.05 + 0.04 * F.wind.z * 0.2 + 0.13 * smoothstep(0.5, 5.0, speed);
    var wn = normalize(vec3f((w1.x + w2.x * 0.6) * rough - waveTilt.x, 1.0, (w1.y + w2.y * 0.6) * rough - waveTilt.y));
    let through = exp(-depth * vec3f(1.6, 0.42, 0.30));
    let deep = vec3f(0.01, 0.16, 0.19) * (sunC * (0.25 + 0.75 * lit) * 0.35 + skyL * 0.6);
    var wc = col * through + deep * (1.0 - through.g);
    let fres = 0.025 + 0.975 * pow(1.0 - max(dot(wn, view), 0.0), 5.0);
    let rdir = reflect(-view, wn);
    wc = mix(wc, skyBase(vec3f(rdir.x, abs(rdir.y), rdir.z)), fres);
    // the sun's glitter
    let wh = max(dot(wn, hv), 0.0);
    wc += sunC * lit * (pow(wh, 380.0) * 14.0 + pow(wh, 40.0) * 0.12);
    // white where it runs fast, and a thin line of foam at the edge
    let foamN = textureSampleLevel(tNoise, sTri, (xz - flow * t * 0.8) / 2.3 + fract(F.world.xy / 2.3), lodW).b;
    let foam = smoothstep(2.5, 7.0, speed) * 0.5 * smoothstep(0.45, 0.8, foamN) + (1.0 - smoothstep(0.012, 0.06, depth)) * smoothstep(0.45, 0.75, foamN) * 0.35 * smoothstep(0.05, 0.6, speed);
    // boiling: the surface seethes white
    let seethe = smoothstep(92.0, 108.0, S.y) * smoothstep(0.35, 0.65, textureSampleLevel(tNoise, sTri, wuv(xz, 0.9) + vec2f(sin(t * 7.0), cos(t * 6.1)) * 0.2, lodW + 1.5).b);
    wc = mix(wc, (sunC * (0.3 + 0.7 * lit) + skyL) * 0.85, clamp(foam + seethe * 0.8, 0.0, 1.0));
    col = mix(col, wc, smoothstep(0.002, 0.025, depth) * (1.0 - ice));
  }
  // fire glows, and ground hot enough glows too
  // (the glow of the fire on the ground flickers)
  col += vec3f(4.0, 1.3, 0.25) * clamp(S.w, 0.0, 2.0) * (0.72 + 0.5 * nNear.r * (0.6 + 0.4 * sin(F.cam.w * 13.0 + xz.x * 1.7 + xz.y * 1.3)));
  col += vec3f(1.2, 0.25, 0.05) * smoothstep(250.0, 900.0, S.y) * 0.6;
  // a bolt lights the ground round where it strikes, blue-white, for its moment
  for (var i = 0; i < 4; i++) { let bt = F.bolts[i]; if (bt.w > 0.0 && bt.w < 1.0) { let d2 = dot(xz - bt.xz, xz - bt.xz); col += c * vec3f(2.2, 2.4, 3.2) * (1.0 - bt.w) * (1.0 - bt.w) * 14.0 / (1.0 + d2 / 40.0); } }

  // ---- the holes of space and time bent: shown on the ground they lie on
  if (F.fx.w > 0.0) {
    for (var i = 0; i < 2; i++) {
      let h = F.portals[i]; if (h.w <= 0.0) { continue; }
      let o = xz - h.xz; let d = length(o) / h.w;
      if (d < 1.2) {
        // a hole: dark arms turning into it (the way in one way, the way out the other), a bright rim
        let spin = select(1.0, -1.0, i == 1);
        let arms = 0.5 + 0.5 * sin(atan2(o.y, o.x) * 3.0 + spin * F.cam.w * 2.5 + d * 9.0 * spin);
        let hue = select(vec3f(0.55, 0.30, 1.0), vec3f(0.20, 0.85, 0.80), i == 1);
        let inside = (1.0 - smoothstep(0.90, 1.0, d)) * (0.55 + 0.4 * F.fx.y);
        col = mix(col, mix(vec3f(0.012, 0.006, 0.024), hue * 0.45, arms * smoothstep(0.05, 0.95, d)), inside);
        col += hue * 1.6 * (1.0 - smoothstep(0.0, 0.05 + px / h.w, abs(d - 0.97)));
      }
    }
    for (var i = 0; i < 4; i++) {
      let t = F.times[i]; if (t.w <= 0.0) { continue; }
      let d = distance(xz, t.xy) / max(t.z, 0.5);
      if (d < 1.05) {
        // (the colour inside is the air's business: airBetween tints everything there, ground, plants and water alike)
        let what = i32(floor(t.w));
        var hue = vec3f(0.55, 0.80, 1.0);
        if (what == 2) { hue = vec3f(1.0, 0.80, 0.35); } else if (what == 3) { hue = vec3f(1.0, 0.62, 0.40); } else if (what == 4) { hue = vec3f(0.85, 0.90, 1.0); }
        // its rim: a thin ring of light in twelve ticks, like a clock's face
        let ang = atan2(xz.y - t.y, xz.x - t.x) * 1.9098593;
        let tick = 0.45 + 0.55 * (1.0 - smoothstep(0.08, 0.16, abs(fract(ang) - 0.5)));
        col += hue * (1.0 - smoothstep(0.0, 0.006 + 1.2 * px / t.z, abs(d - 1.0))) * tick * 1.1;
      }
    }
  }

  // ---- the air in between
  col = airBetween(col, v.world, view, dist);
  col = col * v.haze.a + v.haze.rgb;
  // the mark of the chosen power
  let mark = groundMark(xz, px);
  col = mix(col, mark.rgb, mark.a);
  return vec4f(col, 1.0);
}
`
);

// src/gpu/noisetex.js
function makeNoise(N2 = 256) {
  let seed = 12345;
  const rnd3 = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  const fade = (t) => t * t * (3 - 2 * t);
  const channel = (periods) => {
    const out = new Float32Array(N2 * N2);
    let amp = 1, total = 0;
    for (const P of periods) {
      const g = new Float32Array(P * P);
      for (let i = 0; i < g.length; i++) g[i] = rnd3();
      for (let y = 0; y < N2; y++) {
        const fy = y * P / N2, y0 = Math.floor(fy), v = fade(fy - y0), ya = y0 % P * P, yb = (y0 + 1) % P * P;
        for (let x = 0; x < N2; x++) {
          const fx2 = x * P / N2, x0 = Math.floor(fx2), u = fade(fx2 - x0), xa = x0 % P, xb = (x0 + 1) % P;
          const a = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * u, b = g[yb + xa] + (g[yb + xb] - g[yb + xa]) * u;
          out[y * N2 + x] += (a + (b - a) * v) * amp;
        }
      }
      total += amp;
      amp *= 0.55;
    }
    let lo = 1e9, hi = -1e9;
    for (const v of out) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
    return out;
  };
  const ch = [channel([4, 8, 16, 32, 64]), channel([4, 8, 16, 32, 64]), channel([32, 64, 128]), channel([8, 16, 32, 64])];
  const top = new Uint8Array(N2 * N2 * 4);
  for (let i = 0; i < N2 * N2; i++) for (let c = 0; c < 4; c++) top[i * 4 + c] = Math.round(ch[c][i] * 255);
  const levels = [top];
  for (let n = N2 >> 1; n >= 1; n >>= 1) {
    const src = levels[levels.length - 1], w = n * 2, dst = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++)
      dst[(y * n + x) * 4 + c] = src[(y * 2 * w + x * 2) * 4 + c] + src[(y * 2 * w + x * 2 + 1) * 4 + c] + src[((y * 2 + 1) * w + x * 2) * 4 + c] + src[((y * 2 + 1) * w + x * 2 + 1) * 4 + c] + 2 >> 2;
    levels.push(dst);
  }
  return levels;
}

// src/gpu/plants.js
var CROWN = [0.9, 8.2, 0];
function meshBuilder() {
  const v = [], idx = [];
  return {
    v,
    idx,
    vert(x, y, z, nx, ny, nz, wind, part) {
      const l = Math.hypot(nx, ny, nz) || 1;
      v.push(x, y, z, nx / l, ny / l, nz / l, wind, part);
      return v.length / 8 - 1;
    },
    tri(a, b, c) {
      idx.push(a, b, c);
    },
    quad(a, b, c, d) {
      idx.push(a, b, c, a, c, d);
    }
  };
}
function palm(rings = 7, sides = 6, fronds = 11, segs = 7, roots = true) {
  const m = meshBuilder();
  const at = (t) => [CROWN[0] * t * t, CROWN[1] * t, 0];
  for (let j = 0; j < rings; j++) {
    const t = j / (rings - 1), c = at(t), r = 0.25 - 0.1 * t + 0.1 * Math.max(0, 1 - t * 6);
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      m.vert(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), t * t * 0.3, 0 + (j & 1 ? 0.75 : 0.25));
    }
  }
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  for (let r = 0; r < (roots ? 5 : 0); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.1, 0.12, sa * 0.12 + sz * 0.1, ca, 0.3, sa, 0, 0.1), b = m.vert(ca * 0.12 - sx * 0.1, 0.12, sa * 0.12 - sz * 0.1, ca, 0.3, sa, 0, 0.1);
    const c = m.vert(ca * 0.55, -0.55, sa * 0.55, ca, 0.3, sa, 0, 0.1), d = m.vert(ca * (0.95 + 0.2 * (r % 2)), -1.25 - 0.2 * (r % 3), sa * (0.95 + 0.2 * (r % 2)), ca, 0.3, sa, 0, 0.1);
    m.tri(a, b, c);
    m.tri(a, c, d);
    m.tri(b, c, d);
  }
  for (let f = 0; f < fronds; f++) {
    const az = f / fronds * Math.PI * 2 + f % 3 * 0.21;
    const low = f % 3;
    let pitch = [1.05, 0.5, 0.05][low];
    const droop = [1.7, 1.75, 1.5][low], len = [3.5, 4, 3.6][low];
    const ca = Math.cos(az), sa = Math.sin(az), tone = f * 0.37 % 1;
    let px = CROWN[0], py = CROWN[1], pz = CROWN[2];
    const first = m.v.length / 8;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const half = (0.06 + 0.6 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.85)) * (s & 1 ? 0.84 : 1) * (u > 0.999 ? 0.05 : 1);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const ux = -sp * ca, uy = cp, uz = -sp * sa, sx = -sa, sz = ca;
      const fold = half * 0.42, w = 0.3 + 0.7 * u, part = 1 + tone * 0.99;
      m.vert(px + sx * half - ux * fold, py - uy * fold, pz + sz * half - uz * fold, ux + sx * 0.5, uy, uz + sz * 0.5, w, part);
      m.vert(px, py, pz, ux, uy, uz, w, part);
      m.vert(px - sx * half - ux * fold, py - uy * fold, pz - sz * half - uz * fold, ux - sx * 0.5, uy, uz - sz * 0.5, w, part);
      const step = len / segs;
      px += cp * ca * step;
      py += sp * step;
      pz += cp * sa * step;
      pitch -= droop / segs * (0.6 + 0.8 * u);
    }
    for (let s = 0; s < segs; s++) {
      const a = first + s * 3;
      m.quad(a, a + 3, a + 4, a + 1);
      m.quad(a + 1, a + 4, a + 5, a + 2);
    }
  }
  return m;
}
function scrub() {
  const m = meshBuilder();
  const branches = 9;
  for (let b = 0; b < branches; b++) {
    const az = b / branches * Math.PI * 2 + b % 2 * 0.4, el = 0.55 + b * 7 % 5 * 0.16, len = 0.75 + b * 3 % 4 * 0.13;
    const dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el), sx = -Math.sin(az), sz = Math.cos(az);
    const tone = 2 + b * 0.29 % 1 * 0.99, w0 = 0.035, w1 = 0.11;
    const a = m.vert(-sx * w0, 0, -sz * w0, dx * -0.3 + sx * 0.2, 0.6, dz * -0.3 + sz * 0.2, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, dx * -0.3 - sx * 0.2, 0.6, dz * -0.3 - sz * 0.2, 0, tone);
    const mx = dx * len * 0.55, my = dy * len * 0.55, mz = dz * len * 0.55;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4, 0.7, -dz * 0.4, 0.4, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4, 0.7, -dz * 0.4, 0.4, tone);
    const t1 = m.vert(dx * len + sx * w1 * 1.6, dy * len * 0.92, dz * len + sz * w1 * 1.6, 0, 1, 0, 1, tone), t2 = m.vert(dx * len * 1.05 - sx * w1 * 1.2, dy * len, dz * len * 1.05 - sz * w1 * 1.2, 0, 1, 0, 1, tone);
    m.quad(a, bq, c, d);
    m.tri(d, c, t1);
    m.tri(d, t1, t2);
  }
  return m;
}
function grass() {
  const m = meshBuilder();
  const blades = 9;
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + b % 2 * 0.6, out = 0.05 + b * 5 % 4 * 0.045, len = 0.22 + b * 3 % 5 * 0.055;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.02 + b * 7 % 3 * 6e-3, tone = 3 + b * 0.31 % 1 * 0.99;
    const bx = dx * (0.03 + b * 11 % 5 * 0.03), bz = dz * (0.03 + b * 11 % 5 * 0.03);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone);
    const t = m.vert(bx + dx * out * 2.2, len, bz + dz * out * 2.2, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
  }
  return m;
}
function pine(sides = 6, tiers = 5, seg = 7, roots = true) {
  const m = meshBuilder();
  const H = 9;
  for (let j = 0; j < 2; j++) for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, r = j ? 0.07 : 0.24, y = j ? H * 0.82 : 0;
    m.vert(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), j ? 0.5 : 0, 4.3);
  }
  for (let i = 0; i < sides; i++) m.quad(i, sides + i, sides + (i + 1) % sides, (i + 1) % sides);
  for (let r = 0; r < (roots ? 5 : 0); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.1, 0.12, sa * 0.12 + sz * 0.1, ca, 0.3, sa, 0, 4.1), b = m.vert(ca * 0.12 - sx * 0.1, 0.12, sa * 0.12 - sz * 0.1, ca, 0.3, sa, 0, 4.1);
    const c = m.vert(ca * 0.6, -0.5, sa * 0.6, ca, 0.3, sa, 0, 4.1), d = m.vert(ca * 1.1, -1.1 - 0.2 * (r % 3), sa * 1.1, ca, 0.3, sa, 0, 4.1);
    m.tri(a, b, c);
    m.tri(a, c, d);
    m.tri(b, c, d);
  }
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1), y0 = 1.5 + u * 5.4, y1 = y0 + 2.6 - u * 0.5, rad = 2.3 - u * 1.55, tw = t * 0.45;
    const tip = m.vert(0, y1, 0, 0, 1, 0, 0.35 + 0.65 * u, 5 + 0.12 + 0.18 * (t % 2));
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + tw, r = rad * (i % 2 ? 0.86 : 1);
      m.vert(Math.cos(a) * r, y0 - 0.35 * (i % 2 ? 0 : 1), Math.sin(a) * r, Math.cos(a) * 0.55, 0.83, Math.sin(a) * 0.55, 0.5 + 0.5 * u, 5 + 0.55 + 0.4 * ((i * 0.37 + t * 0.21) % 1));
    }
    for (let i = 0; i < seg; i++) m.tri(tip, first + i, first + (i + 1) % seg);
  }
  return m;
}
function thorn() {
  const m = meshBuilder();
  const sides = 5, fork = [0.35, 2.5, 0.1];
  const ring = (c, r, wind, tone) => {
    const first = m.v.length / 8;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      m.vert(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), wind, 6 + tone);
    }
    return first;
  };
  const tube2 = (a, b) => {
    for (let i = 0; i < sides; i++) m.quad(a + i, b + i, b + (i + 1) % sides, a + (i + 1) % sides);
  };
  const r0 = ring([0, 0, 0], 0.26, 0, 0.3), r1 = ring(fork, 0.17, 0.12, 0.6);
  tube2(r0, r1);
  for (let r = 0; r < 5; r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.1, 0.12, sa * 0.12 + sz * 0.1, ca, 0.3, sa, 0, 6.1), b = m.vert(ca * 0.12 - sx * 0.1, 0.12, sa * 0.12 - sz * 0.1, ca, 0.3, sa, 0, 6.1);
    const c = m.vert(ca * 0.6, -0.5, sa * 0.6, ca, 0.3, sa, 0, 6.1), d = m.vert(ca * 1.1, -1 - 0.2 * (r % 3), sa * 1.1, ca, 0.3, sa, 0, 6.1);
    m.tri(a, b, c);
    m.tri(a, c, d);
    m.tri(b, c, d);
  }
  const limbs = [[-1.5, 4.5, 0.5], [1.7, 4.7, -0.6], [0.3, 4.9, 1.6]];
  for (const e of limbs) {
    const tip = m.vert(e[0], e[1], e[2], 0, 1, 0, 0.4, 6.75);
    for (let i = 0; i < sides; i++) m.tri(r1 + i, tip, r1 + (i + 1) % sides);
  }
  const tops = [[-1.2, 4.6, 0.4, 2.3], [1.4, 4.8, -0.5, 2.5], [0.2, 5.4, 1, 2.9]];
  tops.forEach((c, t) => {
    const seg = 8, top = m.vert(c[0], c[1] + 0.55, c[2], 0, 1, 0, 0.6, 7.2 + 0.1 * t), under = m.vert(c[0], c[1] - 0.15, c[2], 0, -1, 0, 0.5, 7.05);
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + t * 0.5, r = c[3] * (i % 2 ? 0.8 : 1);
      m.vert(c[0] + Math.cos(a) * r, c[1] + (i % 2 ? 0.12 : -0.05), c[2] + Math.sin(a) * r, Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4, 1, 7 + 0.5 + 0.45 * ((i * 0.37 + t * 0.29) % 1));
    }
    for (let i = 0; i < seg; i++) {
      m.tri(top, first + i, first + (i + 1) % seg);
      m.tri(under, first + (i + 1) % seg, first + i);
    }
  });
  return m;
}
function aloe() {
  const m = meshBuilder();
  const leaves = 10;
  for (let b = 0; b < leaves; b++) {
    const az = b / leaves * Math.PI * 2 + b % 2 * 0.3, el = 0.45 + b * 7 % 5 * 0.2, len = 0.42 + b * 3 % 4 * 0.08;
    const dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el), sx = -Math.sin(az), sz = Math.cos(az);
    const tone = 8 + b * 0.29 % 1 * 0.99, w0 = 0.05, w1 = 0.07;
    const a = m.vert(-sx * w0, 0, -sz * w0, -dx * 0.3, 0.8, -dz * 0.3, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, -dx * 0.3, 0.8, -dz * 0.3, 0, tone);
    const mx = dx * len * 0.45, my = dy * len * 0.45, mz = dz * len * 0.45;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4, 0.8, -dz * 0.4, 0.15, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4, 0.8, -dz * 0.4, 0.15, tone);
    const t = m.vert(dx * len, dy * len * 1.05, dz * len, 0, 1, 0, 0.4, tone);
    m.quad(a, bq, c, d);
    m.tri(d, c, t);
  }
  return m;
}
function reed() {
  const m = meshBuilder();
  const blades = 8;
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + b % 2 * 0.5, len = 0.95 + b * 3 % 5 * 0.16, out = 0.05 + b * 5 % 4 * 0.035;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.022, tone = 3 + b * 0.31 % 1 * 0.99;
    const bx = dx * (0.04 + b * 11 % 5 * 0.045), bz = dz * (0.04 + b * 11 % 5 * 0.045);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone);
    const tx = bx + dx * out * len * 2.4, tz = bz + dz * out * len * 2.4;
    const t = m.vert(tx, len, tz, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
    if (b % 3 === 0) {
      const hx = bx + dx * out * len * 2, hz = bz + dz * out * len * 2, hy = len * 0.86;
      const p = m.vert(hx - sx * 0.035, hy, hz - sz * 0.035, 0, 1, 0, 0.9, 3.05), q = m.vert(hx + sx * 0.035, hy, hz + sz * 0.035, 0, 1, 0, 0.9, 3.05);
      m.tri(p, q, m.vert(hx, hy + 0.2, hz, 0, 1, 0, 1, 3.05));
      m.tri(q, p, m.vert(hx, hy - 0.1, hz, 0, 1, 0, 0.85, 3.05));
    }
  }
  return m;
}
function shrub() {
  const m = meshBuilder();
  const tiers = 3, seg = 6;
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1), y0 = 0.02 + u * 0.28, y1 = y0 + 0.42 - u * 0.1, rad = 0.85 - u * 0.5, cx = (t - 1) * 0.12, cz = t % 2 * 0.1;
    const tip = m.vert(cx, y1, cz, 0, 1, 0, 0.5 + 0.5 * u, 9 + 0.15 + 0.2 * (t % 2));
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + t * 0.6, r = rad * (i % 2 ? 0.78 : 1);
      m.vert(cx + Math.cos(a) * r, y0 * (i % 2 ? 1 : 0.4), cz + Math.sin(a) * r, Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6, 0.3 + 0.5 * u, 9 + 0.5 + 0.45 * ((i * 0.37 + t * 0.21) % 1));
    }
    for (let i = 0; i < seg; i++) m.tri(tip, first + i, first + (i + 1) % seg);
  }
  return m;
}
var BUILD = { palm, scrub, grass, pine, thorn, aloe, reed, shrub };
var FAR = { palm: { build: () => palm(4, 4, 8, 3, false), beyond: 90 }, pine: { build: () => pine(3, 3, 5, false), beyond: 200 } };
var REACH2 = { palm: 3200, scrub: 430, grass: 125, pine: 3200, thorn: 3200, aloe: 430, reed: 125, shrub: 430 };
var PLANTS = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tPaint : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tE : texture_2d<f32>;         // marks: cracked, pressed down, flattened 0..1
@group(1) @binding(9) var tM : texture_2d<f32>;         // z: how high what has been lifted hangs here (m)
${FIELD_READ}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
const CROWN = vec3f(${CROWN[0]}, ${CROWN[1]}, ${CROWN[2].toFixed(1)});

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) a : vec2f, @location(3) inst : vec4f) -> VOut {
  let base = inst.xy; let size = inst.z; let own = inst.w;
  // (a pine's trunk and needles, parts 4 and 5, behave as a palm's trunk and fronds, parts 0 and 1)
  let part = i32(floor(a.y)); let tone = fract(a.y);
  // (a thorn tree's trunk and crown, parts 6 and 7, likewise; aloes and shrubs, parts 8 and 9, behave as scrub, part 2)
  let pine = part == 4 || part == 5; let thorn = part == 6 || part == 7; let straight = pine || thorn;
  var kind = part; if (pine) { kind = part - 4; } else if (thorn) { kind = part - 6; } else if (part >= 8) { kind = 2; }
  let uv = base / F.map.x;
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  var wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy;
  // winds a power drives are worked out here as the simulation does: brought to the stream's speed inside its area
  var Sx = vec2f(0.0); var Fx = 0.0;
  for (var i = 0; i < 4; i++) {
    let s4 = F.streams[i * 2]; if (s4.w <= 0.0) { continue; }
    let f = 1.0 - smoothstep(0.5, 1.0, distance(base, s4.xy) / max(s4.z, 0.01));
    Sx += F.streams[i * 2 + 1].xy * (s4.w * f); Fx += f;
  }
  if (Fx > 0.0) { wnd = mix(wnd, Sx / Fx, min(Fx, 1.0)); }
  // whirls are too small for the wind's own grid: their turning air is worked out here (as the simulation does)
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = base - w.xy; let d = length(r); let f = 1.0 - smoothstep(0.5, 1.0, d / max(w.z, 0.01));
    if (f <= 0.0) { continue; }
    let rn = r / max(d, 0.3); let x = d / max(w.z * 0.33, 0.5); let swirl = w.w * x / (0.5 + 0.5 * x * x);
    wnd += (vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4) * f;
  }
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  let flat = marks.z; let taken = marks.w;        // flattened by heavy gravity; torn out by a black hole
  let P = textureSampleLevel(tPaint, sLin, uv, 0.0);
  let h = fieldBilinear(tH, base).r;
  // (how far it is from the eye, height and all: seen from high up a plant is far away however near it stands below)
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  var p = p0; var o : VOut;

  // ---- how much of it is left: grass and scrub by the fuel on the ground, a palm's fronds by its canopy
  var alive = 1.0; var reach = 1.0e9;
  // burnt down: where the ground is charred and nothing of the crown is left, the trunk is a stump and the rest is gone
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  if (kind >= 2) {
    alive = smoothstep(0.012, 0.10, S.z);
    p.y *= (0.22 + 0.78 * alive) * (1.0 - 0.9 * smoothstep(0.5, 1.0, X.x) * (1.0 - alive));
    reach = select(${REACH2.scrub.toFixed(1)}, ${REACH2.grass.toFixed(1)}, kind == 3) * F.air.w;
  } else if (kind == 1) {
    alive = clamp(X.y * 3.5, 0.0, 1.0);
    if (straight) {
      let k = mix(0.18, 1.0, alive) * (1.0 - burnt);
      p = vec3f(p.x * k, p.y * mix(1.0, 0.10, burnt), p.z * k);
    } else {
      let crown = vec3f(CROWN.x * (1.0 - burnt), CROWN.y * mix(1.0, 0.10, burnt), 0.0);
      p = crown + (p - CROWN) * mix(0.30, 1.0, alive) * (1.0 - burnt) - vec3f(0.0, (1.0 - alive) * a.x * 1.2 * (1.0 - burnt), 0.0);
    }
  } else if (p.y > 0.0) {
    let tt = clamp(p.y / CROWN.y, 0.0, 1.0);
    p = vec3f(p.x - CROWN.x * tt * tt * burnt * select(1.0, 0.0, straight), p.y * mix(1.0, 0.10, burnt), p.z);
  }
  // (a pine's boughs come down to head height: one that the eye is right under or inside draws its boughs in, so that
  // the forest, thick as it is now, does not fill the picture with a single tree)
  if (pine && kind == 1) { let open = smoothstep(2.5, 6.5, toCam); p = vec3f(p.x * open, p.y, p.z * open); }
  // (a tree too small to see as a tree, a few pixels across, is let go: the ground's painting shows the forest's crowns
  // from there, soft, where the tiny trees would only flicker into a crosshatch)
  let pxSize = select(1.2, 7.0, kind <= 1) * size / max(toCam * F.misc.w, 1e-4);
  let shown = smoothstep(2.5, 5.0, pxSize);
  p *= size * (1.0 - smoothstep(reach * 0.72, reach, toCam)) * shown;
  if (toCam > reach || shown <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  // each stands turned its own way
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);
  // lifted: where gravity is turned upward, everything that grows comes out of the ground and hangs at its own height
  let gr = textureSampleLevel(tGrav, sLin, uv, 0.0);
  // (only what has been pulled out hangs: where what is in the air hangs high, and the plant has come loose)
  // (a lift loosens small plants only: its mark goes no further than 0.45, and a tree stands until the mark is past a
  // half, which only heavy gravity brings it to)
  let felled = smoothstep(0.5, 1.0, flat);
  let hang = textureSampleLevel(tM, sLin, uv, 0.0).z * select(smoothstep(0.05, 0.5, flat), felled, kind <= 1) * (0.25 + 0.45 * fract(own * 7.3));
  let afloat = clamp(hang / 1.5, 0.0, 1.0);
  // flattened by heavy gravity, or pulled out by the lift and let fall: a palm lies the way it leaned, small plants lie flat
  if (flat > 0.01) {
    if (kind <= 1) {
      let fall = felled * (1.0 - 0.75 * afloat) * 1.42; let cf = cos(fall); let sf = sin(fall);
      let along = ca * p.x + sa * p.z; let across = -sa * p.x + ca * p.z;
      let a2 = along * cf + p.y * sf; let y2 = max(p.y * cf - along * sf, 0.05 * a.x) * (1.0 - 0.5 * felled * a.x);
      p = vec3f(ca * a2 - sa * across, y2, sa * a2 + ca * across);
    } else { p = vec3f(p.x * (1.0 + 0.6 * flat), p.y * (1.0 - 0.9 * flat), p.z * (1.0 + 0.6 * flat)); }
  }
  var n = vec3f(ca * n0.x - sa * n0.z, n0.y, sa * n0.x + ca * n0.z);

  // ---- the wind: a steady lean that cannot go past flat, and a flutter that quickens with it
  let sp = length(wnd);
  let t = F.cam.w;
  // (a flutter at its own steady pace, stronger as the wind rises: a pace that grew with the wind would, over the
  // minutes of a game, set each crown shaking at a rate of its own)
  let flutter = sin(t * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(t * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, sp));
  var limp = 0.5;                                         // metres the tip can be pushed over
  if (straight) { limp = select(1.3, 0.6, kind == 0) * size; } else if (part == 8) { limp = 0.12 * size; } else if (kind == 0) { limp = 1.1 * size; } else if (kind == 1) { limp = 2.4 * size; } else if (kind == 2) { limp = 0.5 * size; } else { limp = 0.42 * size; }
  let lean = limp * (1.0 - exp(-sp * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter) * a.x * a.x;
  let dirW = wnd / max(sp, 0.01);
  p = vec3f(p.x + dirW.x * lean, p.y - lean * lean / max(2.0 * limp, 0.2) * a.x, p.z + dirW.y * lean);
  if (kind == 1) { p.y += sin(t * 2.6 + own * 31.0 + tone * 20.0) * 0.03 * (0.3 + sp * 0.12) * a.x * size; }
  // gravity changed by a power: made lighter they float up, heavier they sag, and a sideways pull drags them over
  let give = limp * a.x * a.x;
  p = vec3f(p.x + gr.y * 0.05 * give, max(p.y + clamp(1.0 - gr.x, -3.0, 2.5) * 0.35 * give, 0.02 * a.x), p.z + gr.w * 0.05 * give);

  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8 + own * 30.0) * 0.25 * afloat, h + p.y + hang, base.y + p.z + cos(F.cam.w * 0.7 + own * 17.0) * 0.25 * afloat);
  // torn out by a black hole: it is drawn toward the hole, thinning as it goes, and does not come back
  if (taken > 0.0) {
    let k = taken * taken;
    world = mix(world, mix(vec3f(base.x, h, base.y), F.hole.xyz, step(0.001, F.hole.w)), k);
    world = mix(world, vec3f(base.x, h, base.y), step(F.hole.w, 0.001) * step(0.999, taken));
    if (taken >= 0.999) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  }
  o.pos = F.viewProj * vec4f(world, 1.0);

  // ---- colour
  var c = vec3f(0.5);
  let foot = 0.55 + 0.45 * a.x;                           // darker low down, where less light gets in
  if (pine) {
    if (kind == 0) { c = mix(vec3f(0.16, 0.11, 0.08), vec3f(0.28, 0.20, 0.14), tone); }
    else {
      // dark needles, and snow lying on the boughs where it is cold (most at their tips and on their upper sides)
      c = mix(mix(vec3f(0.035, 0.085, 0.045), vec3f(0.08, 0.15, 0.07), tone), vec3f(0.30, 0.20, 0.10), 1.0 - alive) * (0.8 + 0.3 * own);
      c = mix(c, vec3f(0.88, 0.91, 0.96), smoothstep(0.86, 1.08, tone + n0.y * 0.2) * (1.0 - smoothstep(-3.0, 1.0, S.y)) * alive * 0.8);
    }
  }
  else if (thorn) {
    if (kind == 0) { c = mix(vec3f(0.20, 0.15, 0.11), vec3f(0.36, 0.28, 0.20), tone); }
    // (a thorn tree's crown: olive and grey-green, paler on top)
    else { c = mix(mix(vec3f(0.10, 0.16, 0.05), vec3f(0.26, 0.31, 0.11), tone), vec3f(0.34, 0.25, 0.12), 1.0 - alive) * (0.8 + 0.3 * own) * (0.75 + 0.35 * clamp(n0.y, 0.0, 1.0)); }
  }
  else if (kind == 0) { c = mix(vec3f(0.30, 0.20, 0.13), vec3f(0.47, 0.35, 0.24), tone); }
  else if (kind == 1) { c = mix(mix(vec3f(0.07, 0.17, 0.045), vec3f(0.19, 0.27, 0.06), tone * tone), vec3f(0.36, 0.26, 0.12), 1.0 - alive) * (0.7 + 0.3 * a.x) * (0.85 + 0.3 * own); }
  else if (part == 8) { c = mix(vec3f(0.16, 0.30, 0.20), vec3f(0.34, 0.47, 0.30), tone) * (0.7 + 0.3 * a.x + 0.25 * foot) * (0.85 + 0.3 * own); }        // an aloe: blue-green
  else if (part == 9) {
    // a juniper: dark, and snow lies on it where it is cold
    c = mix(vec3f(0.04, 0.09, 0.05), vec3f(0.10, 0.17, 0.08), tone) * (0.8 + 0.3 * own) * foot;
    c = mix(c, vec3f(0.88, 0.91, 0.96), smoothstep(0.80, 1.05, tone + n0.y * 0.25) * (1.0 - smoothstep(-3.0, 1.0, S.y)) * alive * 0.85);
  }
  else if (kind == 2) { c = mix(mix(vec3f(0.34, 0.27, 0.16), vec3f(0.50, 0.43, 0.25), tone), vec3f(0.22, 0.32, 0.10), P.a * 0.6) * foot; }
  else { c = mix(vec3f(0.60, 0.50, 0.22), vec3f(0.20, 0.38, 0.08), clamp(P.a * 1.15, 0.0, 1.0)) * (0.78 + 0.44 * tone) * foot; }
  c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0) * select(1.0, 1.0 - 0.6 * a.x * alive, kind == 1));
  c *= 1.0 - 0.3 * clamp(S.x, 0.0, 1.0) * f32(kind >= 2);

  // ---- light: the sun (leaves let it through), the sky, the land's shadow
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - world);
  var nl = dot(n, sunDir);
  if (kind >= 1) { nl = abs(nl) * 0.7 + 0.3; } else { nl = clamp(nl * 0.8 + 0.2, 0.0, 1.0); }
  var lit = 1.0 - smoothstep(0.0, 1.4, Sh.x - world.y);
  if (kind >= 2) { lit *= 1.0 - 0.5 * smoothstep(0.0, 1.5, Sh.w - world.y); }          // in the shade of the palms
  let through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.7 * f32(kind >= 1);
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  var col = c * (sunC * (nl + through) * lit + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  col += vec3f(3.2, 1.0, 0.18) * clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);          // on fire
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`
);
var Plants = class {
  constructor(engine2) {
    this.engine = engine2;
    this.kinds = [];
    this.count = 0;
    this.draws = 0;
    this.tris = 0;
  }
  async load(map2, hdrFormat, depthState) {
    const { device, sim, lFrame, sLin, paintTex } = this.engine;
    const pl = map2.plants;
    if (!pl || !pl.data.length) return false;
    const verts = [], idx = [];
    for (const k of pl.kinds) {
      const m = BUILD[k.name]();
      if (!m) continue;
      const kind = { name: k.name, chunks: k.chunks, firstIndex: idx.length, indexCount: m.idx.length, baseVertex: verts.length / 8, reach: REACH2[k.name], far: null };
      this.kinds.push(kind);
      for (const x of m.v) verts.push(x);
      for (const i of m.idx) idx.push(i);
      if (FAR[k.name]) {
        const f = FAR[k.name].build();
        kind.far = { firstIndex: idx.length, indexCount: f.idx.length, baseVertex: verts.length / 8, beyond: FAR[k.name].beyond };
        for (const x of f.v) verts.push(x);
        for (const i of f.idx) idx.push(i);
      }
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(idx.length + (idx.length & 1));
    ib.set(idx);
    this.vb = device.createBuffer({ label: "plants", size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: "plants index", size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.ib, 0, ib);
    this.inst = device.createBuffer({ label: "plants places", size: pl.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4;
    this.half = pl.chunk / 2;
    this.layout = layout(device, "plants", [L.tex(0, "v", "unfilterable-float"), L.tex(1, "v"), L.tex(2, "v"), L.tex(3, "v"), L.tex(4, "v"), L.samp(5, "v"), L.tex(6, "v"), L.tex(7, "v"), L.tex(8, "v"), L.tex(9, "v")]);
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.groups.push(bindGroup(
      device,
      `plants ${k}.${c}`,
      this.layout,
      [sim.viewAt("H", c, k), sim.viewAt("S", c, k), sim.viewAt("X", c, k), sim.viewAt("wind", c, k), sim.viewAt("Sh", c, k), sLin, paintTex.view, sim.viewAt("grav", c, k), sim.viewAt("E", c, k), sim.viewAt("M", c, k)]
    ));
    this.pipeline = await renderPipeline(device, "plants", [lFrame, this.layout], PLANTS, {
      buffers: [
        { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x3" }, { shaderLocation: 2, offset: 24, format: "float32x2" }] },
        { arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 3, offset: 0, format: "float32x4" }] }
      ],
      targets: [{ format: hdrFormat }],
      depth: depthState,
      cullMode: "none"
    });
    return true;
  }
  // The window has moved: its plants are new (pl: as map.plants). The places are written again (into a bigger
  // buffer when they no longer fit), and each kind takes its new chunks.
  reload(pl) {
    if (!this.pipeline || !pl) return;
    const { device } = this.engine;
    if (pl.data.byteLength > this.inst.size) {
      this.inst.destroy();
      this.inst = device.createBuffer({ label: "plants places", size: Math.ceil(pl.data.byteLength * 1.25 / 16) * 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    }
    if (pl.data.byteLength) device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4;
    for (const k of this.kinds) {
      const nk = pl.kinds.find((q) => q.name === k.name);
      k.chunks = nk ? nk.chunks : new Float32Array(0);
    }
  }
  // Draws the chunks that are near enough and in view. `seen(x0, z0, size)` says whether a square of the map is in view.
  draw(pass, cam, seen, scale = 1, above = 0) {
    if (!this.pipeline) return;
    const sim = this.engine.sim, half = this.half;
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb);
    pass.setVertexBuffer(1, this.inst);
    pass.setIndexBuffer(this.ib, "uint16");
    let draws = 0, tris = 0;
    for (const k of this.kinds) {
      const ch = k.chunks, far = k.reach * (k.reach > 1e3 ? 1 : scale) + half * 1.42;
      for (let i = 0; i < ch.length; i += 4) {
        const dx = ch[i + 2] - cam.x, dz = ch[i + 3] - cam.z;
        if (dx * dx + dz * dz + (k.reach > 1e3 ? 0 : above * above) > far * far) continue;
        if (!seen(ch[i + 2] - half, ch[i + 3] - half, half * 2)) continue;
        const m = k.far && dx * dx + dz * dz > k.far.beyond * k.far.beyond ? k.far : k;
        pass.drawIndexed(m.indexCount, ch[i + 1], m.firstIndex, m.baseVertex, ch[i]);
        draws++;
        tris += m.indexCount / 3 * ch[i + 1];
      }
    }
    this.draws = draws;
    this.tris = tris;
  }
  destroy() {
    this.vb?.destroy();
    this.ib?.destroy();
    this.inst?.destroy();
  }
};

// src/gpu/flowers.js
var SMALL = { grid: FLORA_GRID, tile: FLORA_TILE, cell: FLORA_CELL, ahead: 15, near: 7, mid: 18 };
var GIANT = { grid: GIANT_GRID, tile: GIANT_TILE, cell: GIANT_CELL, ahead: 44, near: 18, mid: 40 };
var GRASS = { grid: GRASS_GRID, tile: GRASS_TILE, cell: GRASS_CELL, ahead: 22, near: 5.5, mid: 14 };
for (const q of [SMALL, GIANT, GRASS]) {
  q.tileM = q.tile * q.cell;
  q.tiles = q.grid / q.tile;
  q.half = q.tiles * q.tileM / 2;
}
function builder(kind) {
  const v = [], idx = [];
  const m = {
    v,
    idx,
    // ox, oz: metres from the foot; t: share of the stem's height; h: offset from the head's middle, in head radii
    vert(ox, t, oz, hx, hy, hz, part, order, flower, tone) {
      v.push(ox, t, oz, hx, hy, hz, part + 4 * kind, order, flower, tone);
      return v.length / 10 - 1;
    },
    tri(a, b, c) {
      idx.push(a, b, c);
    },
    // a stem: a three-sided column in two lengths (full), a flat strip, or one sliver
    stem(w, detail, flower = 0, ox = 0, oz = 0, top = 1) {
      if (detail === 2) {
        m.tri(m.vert(ox - w * 1.5, 0, oz, 0, 0, 0, 0, 0, flower, 0), m.vert(ox + w * 1.5, 0, oz, 0, 0, 0, 0, 0, flower, 0), m.vert(ox, top, oz, 0, 0, 0, 0, 0, flower, 1));
        return;
      }
      const rows = detail === 0 ? [0, 0.5 * top, top] : [0, top], sides = detail === 0 ? 3 : 2;
      const ring = rows.map((t) => {
        const o = [];
        for (let i = 0; i < sides; i++) {
          const a = i / sides * Math.PI * 2;
          o.push(m.vert(ox + Math.cos(a) * w, t, oz + Math.sin(a) * w, 0, 0, 0, 0, 0, flower, t / top));
        }
        return o;
      });
      for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < (sides === 2 ? 1 : sides); i++) {
        const a = ring[k][i], b = ring[k][(i + 1) % sides], c = ring[k + 1][(i + 1) % sides], d = ring[k + 1][i];
        m.tri(a, b, c);
        m.tri(a, c, d);
      }
    }
  };
  return m;
}
function small(detail) {
  const m = builder(0);
  if (detail === 2) {
    m.stem(0.013, 2, 0, 0, 0, 0.9);
    const rim = [0, 1, 2, 3, 4].map((j) => m.vert(0, 0.9, 0, Math.cos(j / 5 * Math.PI * 2) * 1.45, 0, Math.sin(j / 5 * Math.PI * 2) * 1.45, 1, j / 5, 0, 0.75));
    m.tri(rim[0], rim[1], rim[2]);
    m.tri(rim[0], rim[2], rim[3]);
    m.tri(rim[0], rim[3], rim[4]);
    return m;
  }
  const plain = detail === 1;
  const stand = plain ? [[0.02, -0.03, 1], [-0.09, 0.1, 0.8]] : [[0, 0, 1], [0.115, 0.06, 0.76], [-0.07, 0.125, 0.88]];
  stand.forEach(([ox, oz, hRel], f) => {
    const w = 0.011;
    if (plain) m.tri(m.vert(ox - w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), m.vert(ox + w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), m.vert(ox, hRel, oz, 0, 0, 0, 0, 0, f, 1));
    else {
      const rows = [0, 0.55 * hRel, hRel].map((t) => [m.vert(ox - w, t, oz, 0, 0, 0, 0, 0, f, t), m.vert(ox + w, t, oz, 0, 0, 0, 0, 0, f, t)]);
      for (let k = 0; k < 2; k++) {
        m.tri(rows[k][0], rows[k][1], rows[k + 1][1]);
        m.tri(rows[k][0], rows[k + 1][1], rows[k + 1][0]);
      }
    }
    for (let l = 0; l < (plain ? f === 0 ? 1 : 0 : 2); l++) {
      const a = f * 2.1 + l * 2.6 + 0.4, dx = Math.cos(a), dz = Math.sin(a);
      m.tri(m.vert(ox - dz * 0.016, 0.02, oz + dx * 0.016, 0, 0, 0, 3, 0, f, 0), m.vert(ox + dz * 0.016, 0.02, oz - dx * 0.016, 0, 0, 0, 3, 0, f, 0), m.vert(ox + dx * 0.11, 0.3 * hRel, oz + dz * 0.11, 0, 0, 0, 3, 0, f, 1));
    }
    for (let j = 0; j < 5; j++) {
      const a = j / 5 * Math.PI * 2 + f * 0.7;
      const at = (da, r, tone) => m.vert(ox, hRel, oz, Math.cos(a + da) * r, 0, Math.sin(a + da) * r, 1, j / 5, f, tone);
      if (plain) m.tri(at(0, 0.06, 0.1), at(-0.42, 0.95, 0.85), at(0.42, 0.95, 0.85));
      else {
        const c = at(0, 0.05, 0), l = at(-0.38, 0.6, 0.55), t = at(0, 1, 1), r = at(0.38, 0.6, 0.55);
        m.tri(c, l, t);
        m.tri(c, t, r);
      }
    }
    if (plain) m.tri(m.vert(ox, hRel, oz, 0.3, 0.06, 0, 2, 0, f, 0.5), m.vert(ox, hRel, oz, -0.15, 0.06, 0.26, 2, 0, f, 0.5), m.vert(ox, hRel, oz, -0.15, 0.06, -0.26, 2, 0, f, 0.5));
    else {
      const top = m.vert(ox, hRel, oz, 0, 0.12, 0, 2, 0, f, 1), rim = [0, 1, 2, 3].map((k) => m.vert(ox, hRel, oz, Math.cos(k * Math.PI / 2 + 0.6) * 0.3, 0.03, Math.sin(k * Math.PI / 2 + 0.6) * 0.3, 2, 0, f, 0.3));
      for (let k = 0; k < 4; k++) m.tri(top, rim[k], rim[(k + 1) % 4]);
    }
  });
  return m;
}
function ball(m, r, part, detail) {
  let P, T;
  if (detail === 0) {
    const t = (1 + Math.sqrt(5)) / 2;
    P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  } else {
    P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    T = [[2, 4, 0], [2, 0, 5], [2, 5, 1], [2, 1, 4], [3, 0, 4], [3, 5, 0], [3, 1, 5], [3, 4, 1]];
  }
  const ids = P.map((p, i) => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return m.vert(0, 1, 0, p[0] / l * r, p[1] / l * r, p[2] / l * r, part, (i * 0.618 + 0.11) % 1, 0, 0.5 + 0.5 * p[1] / l);
  });
  for (const t of T) m.tri(ids[t[0]], ids[t[1]], ids[t[2]]);
}
function dandelion(detail) {
  const m = builder(1);
  m.stem(0.022, detail);
  for (let l = 0; l < [6, 2, 0][detail]; l++) {
    const a = l / [6, 3, 1][detail] * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a), len = 0.42 + 0.12 * (l % 2);
    m.tri(m.vert(-dz * 0.07, 0.012, dx * 0.07, 0, 0, 0, 3, 0, 0, 0.2), m.vert(dz * 0.07, 0.012, -dx * 0.07, 0, 0, 0, 3, 0, 0, 0.2), m.vert(dx * len, 0.035, dz * len, 0, 0, 0, 3, 0, 0, 1));
  }
  if (detail === 0) ball(m, 0.2, 2, 1);
  ball(m, 1, 1, detail === 2 ? 1 : 0);
  return m;
}
function rays(m, count, inner, side, detail) {
  for (let j = 0; j < count; j++) {
    const a = j / count * Math.PI * 2, half = Math.PI / count;
    const at = (da, r, tone, y = 0) => m.vert(0, 1, 0, Math.cos(a + da) * r, y, Math.sin(a + da) * r, 1, j * 0.618 % 1, 0, tone);
    if (detail === 0) {
      const c = at(0, inner, 0.1, 0.02), l = at(-half * 0.82, side, 0.6), t = at(0, 1, 1, -0.03), r = at(half * 0.82, side, 0.6);
      m.tri(c, l, t);
      m.tri(c, t, r);
    } else m.tri(at(0, inner * 0.8, 0.2, 0.02), at(-half * 0.92, 0.97, 0.85), at(half * 0.92, 0.97, 0.85));
  }
}
function disc(m, r, rise, sides) {
  const top = m.vert(0, 1, 0, 0, rise, 0, 2, 0, 0, 0), rim = [];
  for (let k = 0; k < sides; k++) rim.push(m.vert(0, 1, 0, Math.cos(k / sides * Math.PI * 2 + 0.3) * r, 0.03, Math.sin(k / sides * Math.PI * 2 + 0.3) * r, 2, 0, 0, 1));
  for (let k = 0; k < sides; k++) m.tri(top, rim[k], rim[(k + 1) % sides]);
}
function stemLeaf(m, t, a, len, wide, lobes) {
  const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
  const base = m.vert(dx * 0.02, t, dz * 0.02, 0, 0, 0, 3, 0, 0, 0.2), tip = m.vert(dx * len, t + 0.02, dz * len, 0, 0, 0, 3, 0, 0, 1);
  if (!lobes) {
    m.tri(base, m.vert(dx * len * 0.45 + sx * wide, t + 0.04, dz * len * 0.45 + sz * wide, 0, 0, 0, 3, 0, 0, 0.6), tip);
    return;
  }
  const l = m.vert(dx * len * 0.4 + sx * wide, t + 0.05, dz * len * 0.4 + sz * wide, 0, 0, 0, 3, 0, 0, 0.6), r = m.vert(dx * len * 0.4 - sx * wide, t + 0.05, dz * len * 0.4 - sz * wide, 0, 0, 0, 3, 0, 0, 0.6);
  m.tri(base, l, tip);
  m.tri(base, tip, r);
}
function daisy(detail) {
  const m = builder(2);
  m.stem(0.024, detail);
  if (detail === 0) {
    stemLeaf(m, 0.22, 0.5, 0.34, 0.07, true);
    stemLeaf(m, 0.42, 3.4, 0.3, 0.06, true);
    stemLeaf(m, 0.6, 1.9, 0.22, 0.05, false);
  } else if (detail === 1) stemLeaf(m, 0.3, 0.5, 0.32, 0.08, false);
  rays(m, [13, 8, 5][detail], 0.24, 0.66, detail);
  disc(m, 0.31, [0.15, 0.12, 0.1][detail], [6, 4, 3][detail]);
  return m;
}
function sunflower(detail) {
  const m = builder(3);
  m.stem(0.05, detail);
  if (detail === 0) {
    stemLeaf(m, 0.28, 0.4, 0.62, 0.2, true);
    stemLeaf(m, 0.44, 3.3, 0.58, 0.19, true);
    stemLeaf(m, 0.6, 1.8, 0.5, 0.16, true);
    stemLeaf(m, 0.74, 4.9, 0.4, 0.13, true);
  } else if (detail === 1) {
    stemLeaf(m, 0.32, 0.4, 0.6, 0.2, false);
    stemLeaf(m, 0.56, 3.3, 0.52, 0.18, false);
  }
  rays(m, [16, 9, 6][detail], 0.56, 0.8, detail);
  disc(m, 0.62, [0.07, 0.06, 0.05][detail], [8, 5, 4][detail]);
  return m;
}
function grassClump(detail) {
  const m = builder(GRASS_KIND);
  const blades = [9, 7, 4][detail], wide = [0.026, 0.032, 0.062][detail];
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + b % 2 * 0.5, out = 0.13 + b * 5 % 4 * 0.07, len = 0.72 + b * 3 % 5 * 0.07;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx;
    const bx = dx * (0.03 + b * 11 % 5 * 0.03), bz = dz * (0.03 + b * 11 % 5 * 0.03);
    const a = m.vert(bx - sx * wide, 0, bz - sz * wide, 0, 0, 0, 0, 0, b, 0), c = m.vert(bx + sx * wide, 0, bz + sz * wide, 0, 0, 0, 0, 0, b, 0);
    const tip = m.vert(bx + dx * out * 2.4, len, bz + dz * out * 2.4, 0, 0, 0, 0, 0, b, 1);
    if (detail === 0) {
      const e = m.vert(bx + dx * out * 0.8 - sx * wide * 0.8, len * 0.55, bz + dz * out * 0.8 - sz * wide * 0.8, 0, 0, 0, 0, 0, b, 0.55), f = m.vert(bx + dx * out * 0.8 + sx * wide * 0.8, len * 0.55, bz + dz * out * 0.8 + sz * wide * 0.8, 0, 0, 0, 0, 0, b, 0.55);
      m.tri(a, c, f);
      m.tri(a, f, e);
      m.tri(e, f, tip);
    } else m.tri(a, c, tip);
  }
  return m;
}
var BUILD2 = [small, dandelion, daisy, sunflower, grassClump];
var FLOWER_DRAW = (
  /* wgsl */
  `
${FRAME}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
@vertex fn vs(@location(0) a0 : vec3f, @location(1) hl0 : vec3f, @location(2) a2 : vec4f,
              @location(3) i0 : vec4f, @location(4) i1 : vec4f, @location(5) i2 : vec4f, @location(6) i3 : vec4f) -> VOut {
  var o : VOut;
  let scale = i0.w;
  let code = i32(a2.x + 0.5); let part = code % 4;
  let kind = i32(floor(i3.z)); let own = fract(i3.z) / 0.99;
  // (nothing here, or this mesh is of another kind of flower than the one that stands here)
  if (scale <= 0.0 || code / 4 != kind) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let t = a0.y;
  let r = fract(own * 7.31 + a2.z * 0.37 + 0.13);                      // this flower's own number, and another
  let r2 = fract(own * 13.7 + a2.z * 0.61);
  // how tall it stands and how wide its head is: the place's own for its small flowers; the giants are what they are
  // (spread: stems and leaves are modelled for a plant about two metres tall, and widened for the giants)
  var tall = F.flora[3].w; var wide = F.flora[2].w; var spread = 1.15;
  // (a clump of grass is as tall as it was given, and spreads with its height)
  if (kind == ${GRASS_KIND}) { tall = 1.0; spread = 1.0; }
  if (kind == 1) { tall = ${GIANT_TALL[1]}; wide = ${GIANT_HEAD[1]}; spread = 1.4; } else if (kind == 2) { tall = ${GIANT_TALL[2]}; wide = ${GIANT_HEAD[2]}; spread = 1.4; } else if (kind == 3) { tall = ${GIANT_TALL[3]}; wide = ${GIANT_HEAD[3]}; spread = 1.4; }
  // it stands turned its own way
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  var foot = vec2f(ca * a0.x - sa * a0.z, sa * a0.x + ca * a0.z) * scale * spread;
  if (kind == ${GRASS_KIND}) { foot *= (0.55 + 0.45 * scale) / scale; }
  var hl = vec3f(ca * hl0.x - sa * hl0.z, hl0.y, sa * hl0.x + ca * hl0.z);
  let petals = i2.x; let scorch = i2.y; let frost = i2.z;
  let wilt = max(smoothstep(0.05, 0.5, scorch), frost * 0.8);
  let hgt = tall * scale * (0.82 + 0.36 * r) * (1.0 - 0.35 * wilt) * (1.0 + 0.12 * clamp(i3.w, -0.5, 2.5));
  // ---- the stem: it leans with the wind it was given (bending more toward the top), nods a little by itself,
  // and hangs its head its own way when wilted
  let time = F.cam.w;
  var lean = i1.xy;
  lean += vec2f(sin(time * (1.7 + r * 1.3) + r * 40.0), cos(time * (1.3 + r2) + r2 * 17.0)) * 0.03 * (1.0 + length(lean) * 3.0) * select(1.0, 0.5, kind > 0);
  lean += vec2f(cos(r * 6.2832), sin(r * 6.2832)) * wilt * 0.45;
  let l2 = min(dot(lean, lean), 1.3);
  var side = lean * hgt * t * t;
  var y = hgt * t * (1.0 - 0.42 * l2 * t);
  // flattened: it lies where it fell
  let flat = i1.z;
  side = mix(side, vec2f(cos(r * 6.2832 + 1.0), sin(r * 6.2832 + 1.0)) * hgt * t, flat); y *= 1.0 - 0.93 * flat;
  // ---- the head
  let head = wide * scale * (0.85 + 0.3 * r2);
  if (part == 1) {
    // each petal has its turn to go as they are torn off
    let keep = step(a2.y + r * 0.08, petals * 1.08 + 0.0005);
    if (kind == 1) {
      // a puffball: as its down goes the ball thins and draws in, a little unevenly, until only the knob is left
      hl *= (0.2 + 0.8 * pow(petals, 0.6)) * (1.0 - 0.4 * (1.0 - petals) * a2.y) * smoothstep(0.0, 0.06, petals) * (1.0 - 0.5 * smoothstep(0.3, 0.9, scorch));
    } else {
      // petals stand open or as a cup (and close in frost), droop when wilted, curl when scorched
      let rad = length(hl.xz);
      var cup = F.flora[1].w; if (kind > 0) { cup = 0.10; }
      cup = clamp(cup + frost * 0.5, 0.0, 1.0);
      hl = vec3f(hl.x * (1.0 - 0.5 * cup), hl.y + rad * (cup - wilt * 0.7), hl.z * (1.0 - 0.5 * cup)) * keep * (1.0 - 0.45 * smoothstep(0.3, 0.9, scorch));
    }
  }
  if ((part == 1 || part == 2) && kind >= 2) {
    // a sunflower's head faces the sun squarely, a daisy's a little, each a bit its own way; wilted, it hangs
    let sun2 = F.sunDir.xz / max(length(F.sunDir.xz), 0.01);
    let turn = (r2 - 0.5) * 0.7; let ct = cos(turn); let st = sin(turn);
    let f = vec2f(sun2.x * ct - sun2.y * st, sun2.x * st + sun2.y * ct);
    let tilt = select(0.45, 1.05, kind == 3) + wilt * 0.9;
    let al = dot(hl.xz, f); let ac = hl.xz - f * al;
    let al2 = al * cos(tilt) + hl.y * sin(tilt);
    hl = vec3f(ac.x + f.x * al2, hl.y * cos(tilt) - al * sin(tilt), ac.y + f.y * al2);
  }
  if (part == 1 || part == 2) { hl.y -= dot(hl.xz, lean) * 0.6 * (1.0 - flat); }          // the head turns the way it leans
  // a giant's head right in front of the eye draws in, so that walking among them does not fill the picture with one
  if ((part == 1 || part == 2) && kind >= 1 && kind <= 3) {
    hl *= smoothstep(1.1, 3.2, distance(vec3f(i0.x + foot.x + side.x, i0.y + y, i0.z + foot.y + side.y), F.cam.xyz));
  }
  let world = vec3f(i0.x + foot.x + side.x + hl.x * head, i0.y + y + hl.y * head, i0.z + foot.y + side.y + hl.z * head);
  o.pos = F.viewProj * vec4f(world, 1.0);

  // ---- colour
  var c = vec3f(0.5);
  if (kind == 0) {
    // the place's three flower colours, each flower one of them, every petal a little lighter at its tip
    c = F.flora[4].rgb * (0.62 + 0.5 * t + 0.25 * a2.w * f32(part == 3));
    if (part == 1) {
      var tint = F.flora[2].rgb; if (r < i3.x) { tint = F.flora[0].rgb; } else if (r < i3.y) { tint = F.flora[1].rgb; }
      c = tint * (0.80 + 0.30 * r2) * mix(0.68, 1.10, a2.w);
    } else if (part == 2) { c = F.flora[3].rgb * (0.85 + 0.3 * a2.w); }
  } else if (kind == ${GRASS_KIND}) {
    // grass: green or straw as the swathe it stands in is, darker at the foot, paler at the tips; where it grows
    // tallest the tips carry seed heads, paler still. The bent parts of a wave catch the light.
    let green = mix(F.grass[0].rgb, F.grass[1].rgb, i3.x);
    // (deep in the clump the blades shade each other; each clump a little greener or more golden than the next)
    c = green * (0.18 + 0.90 * t * (0.4 + 0.6 * t)) * (0.78 + 0.42 * r2) * mix(vec3f(0.92, 1.06, 0.95), vec3f(1.06, 1.02, 0.88), r);
    c = mix(c, F.grass[1].rgb * 1.15, smoothstep(0.84, 1.0, t) * i3.y * 0.4);
    c *= 1.0 + 0.25 * min(length(i1.xy), 1.0) * t;
  } else if (kind == 1) {
    // dandelion: a pale stem, dark leaves, white down (greyer underneath), a small pale knob when the down has gone
    if (part == 0) { c = vec3f(0.36, 0.50, 0.22) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.16, 0.38, 0.09) * (0.75 + 0.4 * a2.w); }
    else if (part == 1) { c = vec3f(0.94, 0.96, 0.98) * (0.66 + 0.38 * a2.w) * (0.92 + 0.12 * r2); }
    else { c = vec3f(0.66, 0.62, 0.42) * (0.7 + 0.4 * a2.w); }
  } else if (kind == 2) {
    // daisy: white rays, a yellow middle
    if (part == 0) { c = vec3f(0.22, 0.42, 0.14) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.17, 0.38, 0.11) * (0.75 + 0.4 * a2.w); }
    else if (part == 1) { c = vec3f(0.99, 0.99, 0.96) * mix(0.74, 1.04, a2.w); }
    else { c = mix(vec3f(1.0, 0.80, 0.10), vec3f(0.92, 0.56, 0.03), a2.w); }
  } else {
    // sunflower: deep yellow rays, a dark middle with a lighter ring
    if (part == 0) { c = vec3f(0.25, 0.40, 0.12) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.14, 0.33, 0.08) * (0.75 + 0.45 * a2.w); }
    else if (part == 1) { c = vec3f(1.0, 0.70, 0.03) * mix(0.78, 1.10, a2.w) * (0.92 + 0.14 * r2); }
    else { c = mix(vec3f(0.13, 0.07, 0.025), vec3f(0.44, 0.26, 0.07), a2.w * a2.w); }
  }
  c = mix(c, vec3f(0.40, 0.29, 0.12) * (0.7 + 0.3 * f32(part == 1)), smoothstep(0.05, 0.5, scorch) * 0.85);     // dried
  c = mix(c, vec3f(0.03, 0.028, 0.026), smoothstep(0.5, 0.95, scorch));                                          // charred
  c = mix(c, vec3f(0.82, 0.90, 1.0), frost * 0.7);                                                               // frosted
  // ---- light: the sun (petals let it through, and glow against it), the sky, the land's shadow
  let sunC = F.sunColor.rgb * F.sunColor.a; let sunDir = F.sunDir.xyz;
  let view = normalize(F.cam.xyz - world);
  // (petals let the sun through, and grass blades too: against a low sun their tips glow gold)
  var through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.6 * f32(part == 1);
  if (kind == ${GRASS_KIND}) { through = pow(max(dot(-view, sunDir), 0.0), 2.0) * 0.9 * t * t; }
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * select(1.0, 0.7, kind == ${GRASS_KIND});
  var col = c * (sunC * (0.55 + 0.35 * max(sunDir.y, 0.0) + through) * i1.w + skyL * (0.55 + 0.25 * f32(part == 1)) + sunC * vec3f(0.80, 0.46, 0.24) * 0.08);
  col += vec3f(3.2, 1.0, 0.18) * clamp(i2.w, 0.0, 1.5) * (0.3 + 0.7 * t);                 // on fire
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`
);
function inView(p, x0, z0, s, y0, y1) {
  const x1 = x0 + s, z1 = z0 + s;
  for (let i = 0; i < 16; i += 4) {
    const a = p[i], b = p[i + 1], c = p[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
  }
  return true;
}
var Flowers = class {
  constructor(engine2) {
    this.engine = engine2;
    this.count = 0;
    this.count2 = 0;
    this.draws = 0;
    this.tris = 0;
    this.mid = [0, 0];
    this.fade = SMALL.half;
    this.mid2 = [0, 0];
    this.fade2 = GIANT.half;
    this.mid3 = [0, 0];
    this.fade3 = GRASS.half;
    this.count3 = 0;
  }
  async load(map2, hdrFormat, depthState) {
    const { device, lFrame } = this.engine;
    this.map = map2;
    this.block = 12;
    this.nb = Math.ceil(map2.size / this.block);
    this.grown = new Uint8Array(this.nb * this.nb);
    const verts = [], all = [];
    this.mesh = [];
    for (let kind = 0; kind < BUILD2.length; kind++) for (let detail = 0; detail < 3; detail++) {
      const m = BUILD2[kind](detail);
      this.mesh.push({ first: all.length, count: m.idx.length, base: verts.length / 10 });
      for (const x of m.v) verts.push(x);
      for (const i of m.idx) all.push(i);
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(all.length + (all.length & 1));
    ib.set(all);
    this.vb = device.createBuffer({ label: "flowers", size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: "flowers index", size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.ib, 0, ib);
    this.pipeline = await renderPipeline(device, "flowers", [lFrame], FLOWER_DRAW, {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x3" }, { shaderLocation: 2, offset: 24, format: "float32x4" }] },
        { arrayStride: 64, stepMode: "instance", attributes: [
          { shaderLocation: 3, offset: 0, format: "float32x4" },
          { shaderLocation: 4, offset: 16, format: "float32x4" },
          { shaderLocation: 5, offset: 32, format: "float32x4" },
          { shaderLocation: 6, offset: 48, format: "float32x4" }
        ] }
      ],
      targets: [{ format: hdrFormat }],
      depth: depthState,
      cullMode: "none"
    });
    this.list = new Int32Array(SMALL.tiles * SMALL.tiles * 2);
    this.list2 = new Int32Array(GIANT.tiles * GIANT.tiles * 2 * 3);
    this.list3 = new Int32Array(GRASS.tiles * GRASS.tiles * 2);
    const most = Math.max(this.list.length, this.list2.length, this.list3.length);
    this._far = new Float32Array(most / 2);
    this._ord = new Uint32Array(most / 2);
    this._tmp = new Int32Array(most);
    return true;
  }
  // Which kinds of flower grow in this square of the map (as the map was built, and where bloom has grown them since):
  // one bit per kind (and one for tall grass).
  _kinds(x0, z0, s) {
    const m = this.map, n = m.n, bl = m.bloom, kd = m.bloomKind, c = m.cell;
    let bits = 0;
    const tl = m.tall;
    if (bl || tl) {
      const i0 = Math.max(0, Math.floor(x0 / c - 0.5)), i1 = Math.min(n - 1, Math.ceil((x0 + s) / c + 0.5));
      const j0 = Math.max(0, Math.floor(z0 / c - 0.5)), j1 = Math.min(n - 1, Math.ceil((z0 + s) / c + 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (bl && bl[j * n + i]) bits |= 1 << (kd ? kd[j * n + i] : 0);
        if (tl && tl[j * n + i] > 5) bits |= 1 << GRASS_KIND;
      }
    }
    if (this.anyGrown) {
      const B = this.block, nb = this.nb, g = this.grown;
      const a0 = Math.max(0, Math.floor(x0 / B)), a1 = Math.min(nb - 1, Math.floor((x0 + s) / B));
      const b0 = Math.max(0, Math.floor(z0 / B)), b1 = Math.min(nb - 1, Math.floor((z0 + s) / B));
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) bits |= g[j * nb + i];
    }
    return bits;
  }
  // Marks where the bloom power is at work (brushes of kind 9): flowers and grass may stand there from now on.
  markGrown(brushes2) {
    if (!this.grown) return;
    const B = this.block, nb = this.nb, g = this.grown, mark = 1 | 1 << GRASS_KIND;
    for (let k = 0; k < brushes2.length; k += 12) {
      if (brushes2[k + 3] !== 9 || brushes2[k + 6] <= 0) continue;
      const x = brushes2[k], z = brushes2[k + 1], r = brushes2[k + 2] + B;
      const x0 = brushes2[k + 8] || x, z0 = brushes2[k + 9] || z;
      const lo = [Math.min(x, x0) - r, Math.min(z, z0) - r], hi = [Math.max(x, x0) + r, Math.max(z, z0) + r];
      for (let j = Math.max(0, Math.floor(lo[1] / B)); j <= Math.min(nb - 1, Math.floor(hi[1] / B)); j++)
        for (let i = Math.max(0, Math.floor(lo[0] / B)); i <= Math.min(nb - 1, Math.floor(hi[0] / B)); i++) {
          const cx = (i + 0.5) * B, cz = (j + 0.5) * B;
          const sx = x - x0, sz = z - z0, l2 = sx * sx + sz * sz, t = l2 > 0 ? Math.max(0, Math.min(1, ((cx - x0) * sx + (cz - z0) * sz) / l2)) : 0;
          if (Math.hypot(cx - (x0 + sx * t), cz - (z0 + sz * t)) <= r) {
            g[j * nb + i] |= mark;
            this.anyGrown = true;
          }
        }
    }
  }
  // The window has moved by (dx, dz) m: so does where bloom has grown things (what comes in has none).
  shift(dx, dz) {
    if (!this.grown) return;
    const nb = this.nb, g = this.grown, di = Math.round(dx / this.block), dj = Math.round(dz / this.block), o = new Uint8Array(g.length);
    for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) {
      const si = i + di, sj = j + dj;
      if (si >= 0 && sj >= 0 && si < nb && sj < nb) o[j * nb + i] = g[sj * nb + si];
    }
    g.set(o);
  }
  // Back to the map as built (a new place, or the world reset).
  clearGrown() {
    if (this.grown) this.grown.fill(0);
    this.anyGrown = false;
  }
  // Places one square a little ahead of the eye and lists its tiles that grow something of its sort and are in view.
  _square(q, list, sort, cam, look, planes, fade, mid, simArr) {
    const giants = sort === 1, first = [0, 1, GRASS_KIND][sort], last = [0, 3, GRASS_KIND][sort];
    const hl = Math.hypot(look.dx, look.dz) || 1;
    const tx = Math.floor((cam.x + look.dx / hl * q.ahead) / q.tileM) - q.tiles / 2, tz = Math.floor((cam.z + look.dz / hl * q.ahead) / q.tileM) - q.tiles / 2;
    const mx = (tx + q.tiles / 2) * q.tileM, mz = (tz + q.tiles / 2) * q.tileM;
    mid[0] = mx;
    mid[1] = mz;
    simArr[0] = tx * q.tile;
    simArr[1] = tz * q.tile;
    simArr[2] = q.cell;
    simArr[3] = fade;
    let k = 0;
    for (let j = 0; j < q.tiles; j++) for (let i = 0; i < q.tiles; i++) {
      const x0 = (tx + i) * q.tileM, z0 = (tz + j) * q.tileM, cx = x0 + q.tileM / 2, cz = z0 + q.tileM / 2;
      if (Math.max(Math.abs(cx - mx), Math.abs(cz - mz)) - q.tileM / 2 > fade) continue;
      const bits = this._kinds(x0, z0, q.tileM) & [1, 14, 1 << GRASS_KIND][sort];
      if (!bits) continue;
      const g = this.map.solidAt(cx, cz);
      if (!inView(planes, x0, z0, q.tileM, g - 6, g + (giants ? 22 : 14))) continue;
      const far = Math.hypot(cx - cam.x, cz - cam.z), detail = far < q.near ? 0 : far < q.mid ? 1 : 2;
      for (let kind = first; kind <= last; kind++) if (bits & 1 << kind) {
        this._far[k / 2] = far;
        list[k++] = (j * q.tiles + i) * q.tile * q.tile;
        list[k++] = kind * 3 + detail;
      }
    }
    const nT = k / 2, ord = this._ord, tmp = this._tmp;
    for (let t = 0; t < nT; t++) ord[t] = t;
    ord.subarray(0, nT).sort((a, b) => this._far[a] - this._far[b]);
    for (let t = 0; t < nT; t++) {
      tmp[t * 2] = list[ord[t] * 2];
      tmp[t * 2 + 1] = list[ord[t] * 2 + 1];
    }
    list.set(tmp.subarray(0, nT * 2));
    return nT;
  }
  // Before the frame: places both squares, tells the simulation where they are (it works the flowers out), and
  // whether there is anything to work out at all. reach: 1 = the full squares; less draws smaller ones (the governor's knob).
  prepare(cam, look, planes, reach = 1) {
    this.count = 0;
    this.count2 = 0;
    this.count3 = 0;
    this.draws = 0;
    this.tris = 0;
    const sim = this.engine.sim;
    if (!this.pipeline) {
      sim.floraOn = false;
      sim.giantsOn = false;
      sim.grassOn = false;
      return;
    }
    const above = Math.max(0, cam.y - this.map.solidAt(cam.x, cam.z)), low = 1 - Math.min(1, Math.max(0, (above - 8) / 14));
    if (low <= 0) {
      sim.floraOn = false;
      sim.giantsOn = false;
      sim.grassOn = false;
      this.fade = 0;
      this.fade2 = 0;
      this.fade3 = 0;
      return;
    }
    reach *= low;
    this.fade = SMALL.half * reach;
    this.fade2 = GIANT.half * (0.4 + 0.6 * reach);
    this.fade3 = GRASS.half * reach;
    if (this.map.bloom || this.anyGrown) this.count = this._square(SMALL, this.list, 0, cam, look, planes, this.fade, this.mid, sim.flora);
    if (this.map.bloomKind) this.count2 = this._square(GIANT, this.list2, 1, cam, look, planes, this.fade2, this.mid2, sim.flora2);
    if (this.map.tall || this.anyGrown) this.count3 = this._square(GRASS, this.list3, 2, cam, look, planes, this.fade3, this.mid3, sim.flora3);
    sim.floraOn = this.count > 0;
    sim.giantsOn = this.count2 > 0;
    sim.grassOn = this.count3 > 0;
  }
  // show: { flowers, grass }: which sets to draw (the benchmark switches them off one at a time to see what each costs)
  draw(pass, show2 = { flowers: true, grass: true }) {
    this.draws = 0;
    this.tris = 0;
    if (!this.count && !this.count2 && !this.count3) return;
    pass.setPipeline(this.pipeline);
    pass.setVertexBuffer(0, this.vb);
    pass.setIndexBuffer(this.ib, "uint16");
    const sim = this.engine.sim;
    const sets = [[this.count, this.list, sim.flowerBuf, SMALL], [this.count2, this.list2, sim.giantBuf, GIANT], [this.count3, this.list3, sim.grassBuf, GRASS]];
    for (const [count, list, buf, q] of sets) {
      if (!count || !(q === GRASS ? show2.grass : show2.flowers)) continue;
      const per = q.tile * q.tile;
      pass.setVertexBuffer(1, buf);
      for (let k = 0; k < count; k++) {
        const m = this.mesh[list[k * 2 + 1]];
        pass.drawIndexed(m.count, per, m.first, m.base, list[k * 2]);
        this.tris += m.count / 3 * per;
      }
      this.draws += count;
    }
  }
  destroy() {
    this.vb?.destroy();
    this.ib?.destroy();
  }
};

// src/gpu/wgsl/devils.js
var DEVILS = (
  /* wgsl */
  `
${FRAME}
${SKY}
@group(1) @binding(0) var tNoise : texture_2d<f32>;
@group(1) @binding(1) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) world : vec3f, @location(2) str : f32, @location(3) on : f32 }
const LEVELS = 13u;
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let d = F.whirls[ii];                       // x, z, radius, speed of its air
  var o : VOut;
  if (d.w <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let str = clamp(d.w / 30.0, 0.0, 1.5);
  let R = min(d.z, 400.0);
  let t = f32(vi / 2u) / f32(LEVELS - 1u); let side = f32(vi & 1u) * 2.0 - 1.0;
  let height = clamp(R * 2.6, 16.0, 260.0) * (0.6 + 0.4 * min(str, 1.0));
  // the funnel the particles ride (see funnel() in the simulation): narrow at the foot, widening upward
  let width = R * 0.33 * (0.5 + 2.1 * t) * 1.25;
  let time = F.cam.w;
  let sway = vec2f(sin(time * 0.9 + t * 3.2 + f32(ii) * 2.0), cos(time * 0.7 + t * 2.7 + f32(ii))) * R * (0.03 + 0.30 * t * t);
  let centre = vec3f(d.x + sway.x, F.whirlY[ii] + t * height, d.y + sway.y);
  let toEye = normalize(vec2f(F.cam.x - centre.x, F.cam.z - centre.z));
  let world = centre + vec3f(-toEye.y, 0.0, toEye.x) * side * width;
  o.pos = F.viewProj * vec4f(world, 1.0);
  o.uv = vec2f(side, t); o.world = world; o.str = str; o.on = F.whirlOn[ii];
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let time = F.cam.w;
  // a turning column seen from the side: what is on its near face slides across, quickest in the middle
  let ang = asin(clamp(v.uv.x, -0.999, 0.999)) / 3.1416;
  let n1 = textureSample(tNoise, sTri, vec2f(ang * 0.8 + time * 0.30, v.uv.y * 1.3 - time * 0.16)).r;
  let n2 = textureSample(tNoise, sTri, vec2f(ang * 1.9 + time * 0.47 + 0.3, v.uv.y * 2.9 - time * 0.30)).g;
  let body = 1.0 - v.uv.x * v.uv.x;
  var a = body * (0.20 + 1.9 * n1 * n2);
  a *= smoothstep(0.0, 0.05, v.uv.y) * (1.0 - smoothstep(0.5, 1.0, v.uv.y));
  a = clamp(a * v.str * 0.8, 0.0, 0.6);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye);
  let sunC = F.sunColor.rgb * F.sunColor.a;
  // dust over dry ground, white spray over water, and over fire the column itself glows
  let light = sunC * (0.35 + 0.35 * n1) + F.skyTop.rgb * 0.6 + F.skyHorizon.rgb * 0.25;
  var col = mix(vec3f(0.78, 0.54, 0.32), vec3f(0.80, 0.86, 0.92), clamp(v.on, 0.0, 1.0)) * light;
  col = mix(col, vec3f(3.2, 1.1, 0.2) * (0.5 + n2) * (1.0 - v.uv.y * 0.7), clamp(v.on - 1.0, 0.0, 1.0));
  col = airBetween(col, v.world, toEye / dist, dist);
  return vec4f(col * a, a);
}
`
);
var HOLE2 = (
  /* wgsl */
  `
${FRAME}
@group(1) @binding(0) var tNoise : texture_2d<f32>;
@group(1) @binding(1) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f }
const SPAN = 7.0;                              // the card is this many radii of no return across, each way
@vertex fn vs(@builtin(vertex_index) vi : u32) -> VOut {
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  let half = F.hole2.x * SPAN * (1.0 + 2.5 * F.hole2.w);
  let world = F.hole.xyz + (F.camRight.xyz * corner.x + F.camUp.xyz * corner.y) * half;
  var o : VOut; o.pos = F.viewProj * vec4f(world, 1.0); o.uv = corner;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let flash = F.hole2.w; let pull = F.hole.w;
  let r = length(v.uv) * SPAN * (1.0 + 2.5 * flash);          // distance from the middle, in radii of no return
  let ang = atan2(v.uv.y, v.uv.x);
  let t = F.cam.w;
  // what falls in: streaks that wind inward, faster nearer
  let n = textureSample(tNoise, sTri, vec2f(ang * 0.4775 + t * 0.35 + 1.4 / max(r, 0.3), log(max(r, 0.2)) * 0.55 - t * 0.5));
  let disc = (1.0 - smoothstep(1.05, 4.6, r)) * smoothstep(1.0, 1.25, r);
  let glow = disc * (0.25 + 1.6 * n.r * n.g) * pull;
  let ring = exp(-pow((r - 1.12) / 0.07, 2.0)) * pull;
  var col = vec3f(4.2, 2.0, 0.7) * glow * (1.0 - smoothstep(1.2, 4.0, r) * 0.6) + vec3f(1.0, 0.5, 1.6) * glow * smoothstep(1.6, 4.4, r) + vec3f(9.0, 7.5, 6.0) * ring;
  col += vec3f(10.0, 9.0, 12.0) * flash * exp(-r * 0.6);
  let dark = (1.0 - smoothstep(0.98, 1.06, r)) * min(pull * 3.0, 1.0) * (1.0 - flash);
  return vec4f(col * (1.0 - dark), dark);
}
`
);

// src/gpu/wgsl/streaks.js
var STREAK_SEG = 28;
var STREAKS = (
  /* wgsl */
  `
${FRAME}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) across : f32 }
const SEG = ${STREAK_SEG};
fn h1(n : f32) -> f32 { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.color = vec3f(0.0); o.across = 0.0;
  let k = f32(vi / 2u) / f32(SEG);                       // 0 at the top (or a meteor's head), 1 at the ground (or its tail's end)
  let side = f32(vi & 1u) * 2.0 - 1.0;
  var p = vec3f(0.0); var tang = vec3f(0.0, -1.0, 0.0); var width = 0.0; var col = vec3f(0.0);
  if (ii < 8u) {
    let b = F.bolts[ii % 4u];
    if (b.w <= 0.0 || b.w >= 1.0) { return o; }
    // a jagged path from a cloud a hundred and forty metres up down to where it strikes; the kinks are its own
    let seed = b.x * 0.137 + b.z * 0.311;
    let top = vec3f(b.x + (h1(seed) - 0.5) * 30.0, b.y + 140.0, b.z + (h1(seed + 1.0) - 0.5) * 30.0);
    let base = vec3f(b.x, b.y, b.z);
    let kink = (1.0 - k * 0.8) * 9.0;
    let jit = vec3f(h1(seed + k * 37.0) - 0.5, 0.0, h1(seed + k * 53.0 + 9.0) - 0.5) * kink * step(0.01, k) * step(k, 0.99);
    p = mix(top, base, k) + jit;
    let kn = min(k + 1.0 / f32(SEG), 1.0);
    let jn = vec3f(h1(seed + kn * 37.0) - 0.5, 0.0, h1(seed + kn * 53.0 + 9.0) - 0.5) * (1.0 - kn * 0.8) * 9.0 * step(kn, 0.99);
    tang = normalize(mix(top, base, kn) + jn - p + vec3f(0.0, -0.01, 0.0));
    // it flickers: bright, dim, bright again, then gone
    let flick = (1.0 - b.w) * (0.55 + 0.45 * step(0.5, fract(b.w * 6.0 + 0.2)));
    if (ii < 4u) { width = 0.35; col = vec3f(2.4, 2.5, 3.0) * 6.0 * flick; }
    else { width = 3.2; col = vec3f(0.55, 0.65, 1.3) * 1.6 * flick; }
  } else {
    // a hole of space: a ring of light round its rim, turning slowly, brighter where it is linked to the other
    let w = ii - 8u; let h = F.portals[w % 2u];
    if (h.w <= 0.0) { return o; }
    let a = k * 6.2831853 + F.cam.w * select(0.7, -0.7, (w % 2u) == 1u);
    let wob = 1.0 + 0.04 * sin(a * 5.0 + F.cam.w * 3.0);
    p = vec3f(h.x + cos(a) * h.w * wob, h.y + 0.5 + 0.25 * sin(a * 3.0 + F.cam.w * 2.0), h.z + sin(a) * h.w * wob);
    tang = normalize(vec3f(-sin(a), 0.0, cos(a)));
    let linked = 0.55 + 0.45 * F.fx.y;
    let hue = select(vec3f(1.3, 0.75, 2.6), vec3f(0.45, 2.0, 1.9), (w % 2u) == 1u);
    if (w < 2u) { width = 0.22; col = (hue * 0.6 + vec3f(1.6)) * 2.2 * linked; }
    else { width = 1.6; col = hue * 0.9 * linked; }
  }
  let toEye = normalize(F.cam.xyz - p);
  let across = normalize(cross(tang, toEye));
  o.pos = F.viewProj * vec4f(p + across * side * width, 1.0);
  o.color = col; o.across = side;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let a = 1.0 - abs(v.across);
  return vec4f(v.color * a * a, 0.0);
}
`
);

// src/gpu/wgsl/post.js
var POST = (
  /* wgsl */
  `
${FULLSCREEN_VS}
struct P { scale : vec4f, grade : vec4f }     // uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), -, -
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
fn tonemap(x : vec3f) -> vec3f {        // filmic curve (ACES fit), then display gamma
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
@fragment fn fs(v : FsOut) -> @location(0) vec4f {
  let uv = min(v.uv * U.scale.xy, U.scale.zw);
  let c = textureSampleLevel(tColor, sLin, uv, 0.0).rgb * U.grade.x;
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  return vec4f(mix(tonemap(c), vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75), 1.0);
}
`
);

// src/gpu/figure.js
function capsule(out, idx, x, y0, y1, z, r0, r1, part, seg = 10, rings = 4) {
  const base = out.length / 7;
  const ring = (y, r, ny) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.sqrt(Math.max(0, 1 - ny * ny));
      out.push(x + c * r, y, z + s * r, c * k, ny, s * k, part);
    }
  };
  const rows = [];
  for (let k = rings; k >= 1; k--) {
    const t = k / rings * Math.PI / 2;
    rows.push([y0 - Math.sin(t) * r0, Math.cos(t) * r0, -Math.sin(t)]);
  }
  rows.push([y0, r0, 0]);
  rows.push([y1, r1, 0]);
  for (let k = 1; k <= rings; k++) {
    const t = k / rings * Math.PI / 2;
    rows.push([y1 + Math.sin(t) * r1, Math.cos(t) * r1, Math.sin(t)]);
  }
  for (const [y, r, ny] of rows) ring(y, r, ny);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
}
function buildFigure() {
  const v = [], idx = [];
  capsule(v, idx, 0, 0.98, 1.36, 0, 0.19, 0.23, 0);
  capsule(v, idx, 0, 1.63, 1.66, 0, 0.14, 0.14, 1, 10, 4);
  capsule(v, idx, -0.11, 0.1, 0.88, 0, 0.075, 0.1, 2, 8, 2);
  capsule(v, idx, 0.11, 0.1, 0.88, 0, 0.075, 0.1, 3, 8, 2);
  capsule(v, idx, -0.31, 0.86, 1.38, 0, 0.055, 0.07, 4, 8, 2);
  capsule(v, idx, 0.31, 0.86, 1.38, 0, 0.055, 0.07, 5, 8, 2);
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}
var FIGURE = (
  /* wgsl */
  `
${FRAME}
${SKY}
struct Fig { pos : vec4f, anim : vec4f }      // xyz + facing ; stride (m), speed (m/s), off the ground 0..1, flying 0..1
@group(1) @binding(0) var<uniform> O : Fig;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // light: the top of the land's shadow, and of the shade under crowns
@group(1) @binding(2) var sLin : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) nrm : vec3f, @location(2) part : f32 }

fn rotX(p : vec3f, pivotY : f32, a : f32) -> vec3f {
  let c = cos(a); let s = sin(a); let y = p.y - pivotY;
  return vec3f(p.x, pivotY + y * c - p.z * s, y * s + p.z * c);
}
@vertex fn vs(@location(0) p : vec3f, @location(1) nrm : vec3f, @location(2) part : f32) -> VOut {
  let fly = clamp(O.anim.w, 0.0, 1.0);
  let go = clamp(O.anim.y / 3.0, 0.0, 1.0) * (1.0 - fly);
  let ph = O.anim.x * 2.4;
  let swing = sin(ph) * (0.35 + 0.45 * clamp(O.anim.y / 8.0, 0.0, 1.0)) * go + O.anim.z * 0.25 * (1.0 - fly);
  // flying: hovering upright with the arms a little out and the legs hanging loose; faster, lying out along the way
  // it goes with the arms reaching ahead and the legs trailing (anim.y is then the speed through the air)
  let spd = clamp(O.anim.y / 30.0, 0.0, 1.0) * fly;
  let drift = sin(F.cam.w * 3.1) * 0.10 * fly;
  let legA = mix(swing, drift, fly); let armA = mix(-swing * 0.8, mix(0.45, 2.75, spd) + drift * 0.5, fly);
  var q = p; var nn = nrm;
  if (part > 1.5 && part < 2.5) { q = rotX(q, 0.92, legA); nn = rotX(nn, 0.0, legA); }
  else if (part > 2.5 && part < 3.5) { q = rotX(q, 0.92, -legA * mix(1.0, 0.6, fly)); nn = rotX(nn, 0.0, -legA * mix(1.0, 0.6, fly)); }
  else if (part > 3.5 && part < 4.5) { q = rotX(q, 1.40, armA); nn = rotX(nn, 0.0, armA); }
  else if (part > 4.5) { let a = mix(swing * 0.8, armA, fly); q = rotX(q, 1.40, a); nn = rotX(nn, 0.0, a); }
  // lean into the run, bob with the steps (in flight: lie along the way it goes, about the hips)
  let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
  q = rotX(q, 0.95 * fly, lean); nn = rotX(nn, 0.0, lean);
  q.y += abs(sin(ph)) * 0.05 * go;
  let c = cos(O.pos.w); let s = sin(O.pos.w);
  let w = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + O.pos.xyz;
  var o : VOut;
  o.world = w; o.nrm = vec3f(c * nn.x - s * nn.z, nn.y, s * nn.x + c * nn.z); o.part = part;
  o.pos = F.viewProj * vec4f(w, 1.0);
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let n = normalize(v.nrm);
  var c = vec3f(0.78, 0.30, 0.16);                        // jacket
  if (v.part > 0.5 && v.part < 1.5) { c = vec3f(0.86, 0.66, 0.52); }      // head
  else if (v.part > 1.5 && v.part < 3.5) { c = vec3f(0.16, 0.19, 0.26); } // legs
  // in the land's shadow or under the palms, the sun does not reach
  let Sh = textureSampleLevel(tSh, sLin, v.world.xz / F.map.x, 0.0);
  let lit = (1.0 - smoothstep(0.0, 1.2, Sh.x - v.world.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - v.world.y));
  let sun = max(dot(n, F.sunDir.xyz), 0.0) * lit;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * n.y) * 0.5);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let view = toEye / dist;
  col += F.skyHorizon.rgb * pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.25;   // a little rim light so it reads against anything
  return vec4f(airBetween(col, v.world, view, dist), 1.0);
}
`
);

// src/gpu/wgsl/folk.js
var HEAD = (
  /* wgsl */
  `
${FRAME}
${SKY}
${FIELD_READ}
// info: x the place (0 prairie, 1 desert, 2 snow), y how big its birds are, z, w -
// pal: the people's colours for this place (see PEOPLE_PALETTE in ../folk.js); kinds: 16 rows per animal kind 10..19
struct FolkU { info : vec4f, pal : array<vec4f, 40>, kinds : array<vec4f, 160> }
@group(1) @binding(0) var<uniform> U : FolkU;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // the land's shadow (and the shade under crowns)
@group(1) @binding(2) var sLin : sampler;
@group(1) @binding(3) var tH : texture_2d<f32>;       // the solid ground's height (for shadows lying on it)
const PI = 3.14159265;
fn hash1(x : f32) -> f32 { return fract(sin(x * 91.3458 + 1.7) * 47453.5453); }
fn hash3(p : vec3f) -> f32 { return fract(sin(dot(p, vec3f(12.9898, 78.233, 37.719))) * 43758.5453); }
// turns about x (positive: +y toward +z, a hanging limb swings forward), y (positive: forward toward -x, to the
// left) and z (positive: +x toward +y)
fn rotX(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
fn rotY(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
fn rotZ(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
// from a body's own frame (x right, y up, -z forward) to the world's, facing yaw (forward = (sin yaw, 0, -cos yaw))
fn toWorld(v : vec3f, yaw : f32) -> vec3f { let c = cos(yaw); let s = sin(yaw); return vec3f(c * v.x - s * v.z, v.y, s * v.x + c * v.z); }
fn toLocal(v : vec3f, yaw : f32) -> vec3f { let c = cos(yaw); let s = sin(yaw); return vec3f(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
fn hidden() -> vec4f { return vec4f(2.0, 2.0, 2.0, 1.0); }
// a limb's turn: swung forward, rolled outward (side: -1 left, 1 right), twisted about its own length
fn limbTurn(v : vec3f, swing : f32, roll : f32, tw : f32, side : f32) -> vec3f { return rotX(rotZ(rotY(v, tw * side), roll * side), swing); }
// in the land's shadow or under crowns the sun does not reach (as for the player's figure)
fn landLit(w : vec3f) -> f32 {
  let Sh = textureSampleLevel(tSh, sLin, w.xz / F.map.x, 0.0);
  return (1.0 - smoothstep(0.0, 1.2, Sh.x - w.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - w.y));
}
fn K(kind : i32, i : i32) -> vec4f { return U.kinds[(kind - 10) * 16 + i]; }
// Lit like the player's figure: the sun (a little wrapped, so the shade side is not flat), the sky from above,
// a rim of sky light, a highlight when wet, icy or metal, then the air between it and the eye.
fn shadeLit(albedo : vec3f, n : vec3f, world : vec3f, lit : f32, gloss : f32, glow : vec3f) -> vec3f {
  let L = F.sunDir.xyz;
  let toEye = F.cam.xyz - world; let dist = max(length(toEye), 0.001); let view = toEye / dist;
  let sun = clamp(dot(n, L) * 0.8 + 0.2, 0.0, 1.0) * lit;
  // the sky from above, and light thrown back up off the sunlit ground onto walls and flanks
  let amb = mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * n.y) * 0.85
          + F.sunColor.rgb * F.sunColor.a * max(F.sunDir.y, 0.0) * 0.12 * (1.0 - max(n.y, 0.0));
  var col = albedo * (F.sunColor.rgb * F.sunColor.a * sun + amb);
  col += F.skyHorizon.rgb * pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.2;
  let hv = normalize(L + view);
  col += F.sunColor.rgb * F.sunColor.a * pow(max(dot(n, hv), 0.0), 40.0) * gloss * 0.45 * lit;
  return airBetween(col + glow, world, view, dist);
}
`
);
var CREATURE_OUT = (
  /* wgsl */
  `
struct CVOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) loc : vec3f,                       // where on its part, at rest (for small marks: eyes)
  @location(3) @interpolate(flat) colA : vec3f,   // the part's colour ...
  @location(4) @interpolate(flat) colB : vec3f,   // ... and its second colour, where split > 0
  @location(5) split : f32,
  @location(6) @interpolate(flat) fx : vec4f,     // on fire, soot, ice, wet
  @location(7) @interpolate(flat) fx2 : vec4f,    // struck flash, gloss, its own number, part
  @location(8) lu : vec2f,                        // sunlit 0..1; how high up the body 0..1 (fire glows most there)
}
// Soot, wet, ice, fire and a struck flash over the part's own colour, then the light.
fn creatureShade(v : CVOut, base : vec3f) -> vec4f {
  var a = base;
  let ch = v.fx.y;
  a = mix(a, a * vec3f(0.50, 0.36, 0.24), smoothstep(0.0, 0.45, ch));
  a = mix(a, vec3f(0.032, 0.03, 0.028), smoothstep(0.3, 1.0, ch) * 0.93);
  a *= 1.0 - 0.38 * v.fx.w;
  a = mix(a, a * vec3f(0.55, 0.32, 0.16), v.fx.x * 0.7);
  a = mix(a, vec3f(0.70, 0.85, 0.98), v.fx.z * 0.72);
  let gloss = v.fx2.y + v.fx.w * 0.4 + v.fx.z * 1.1;
  let t = F.cam.w;
  let fl = 0.62 + 0.38 * sin(t * 19.0 + v.fx2.z * 50.0 + v.world.y * 7.0) * sin(t * 7.3 + v.fx2.z * 21.0 + v.world.x * 5.0);
  var glow = v.fx.x * vec3f(3.6, 1.2, 0.2) * (0.25 + 0.75 * v.lu.y) * fl;
  let hurt = clamp(v.fx2.x, 0.0, 1.0);
  glow += hurt * vec3f(2.2, 0.22, 0.14);
  a = mix(a, vec3f(1.0, 0.55, 0.5), hurt * 0.35);
  return vec4f(shadeLit(a, normalize(v.nrm), v.world, v.lu.x, gloss, glow), 1.0);
}
`
);
var PEOPLE = (
  /* wgsl */
  `
${HEAD}
${CREATURE_OUT}
struct Pose {
  lean : f32, twist : f32, hy : f32, hp : f32, drop : f32, level : f32, pull : f32, pad : f32,
  lL : vec3f, rL : vec3f,      // legs: swing forward, roll outward, knee (negative folds the shin back)
  lA : vec4f, rA : vec4f,      // arms: swing forward, roll outward, elbow (positive folds the forearm forward), twist
}
fn poseMix(a : Pose, b : Pose, k : f32) -> Pose {
  var r = a;
  r.lean = mix(a.lean, b.lean, k); r.twist = mix(a.twist, b.twist, k); r.hy = mix(a.hy, b.hy, k); r.hp = mix(a.hp, b.hp, k);
  r.drop = mix(a.drop, b.drop, k); r.level = mix(a.level, b.level, k); r.pull = mix(a.pull, b.pull, k);
  r.lL = mix(a.lL, b.lL, k); r.rL = mix(a.rL, b.rL, k); r.lA = mix(a.lA, b.lA, k); r.rA = mix(a.rA, b.rA, k);
  return r;
}
// A leg bent so that, with the hips lowered by drop, its foot stands fz along (negative: in front): thigh, knee.
fn legIK(drop : f32, fz : f32) -> vec2f {
  let a = 0.42; let b = 0.50;
  let hy = max(0.92 - drop, 0.15);
  let L = clamp(length(vec2f(hy, fz)), 0.12, a + b - 0.002);
  let phi = atan2(-fz, hy);
  let al = acos(clamp((a * a + L * L - b * b) / (2.0 * a * L), -1.0, 1.0));
  let kn = acos(clamp((a * a + b * b - L * L) / (2.0 * a * b), -1.0, 1.0));
  return vec2f(phi + al, -(PI - kn));
}
// A point of an arm, posed (in the torso's frame): the upper arm turns about the shoulder, the forearm about the elbow
// as well; wgt 0 upper arm, 1 forearm and hand, between: the elbow.
fn armPoint(v : vec3f, wgt : f32, side : f32, A : vec4f) -> vec3f {
  let S = vec3f(0.215 * side, 1.40, 0.0); let E = vec3f(0.225 * side, 1.11, 0.0);
  let up = S + limbTurn(v - S, A.x, A.y, A.w, side);
  let lo = S + limbTurn(E - S + rotX(v - E, A.z), A.x, A.y, A.w, side);
  return mix(up, lo, wgt);
}
fn armNormal(n : vec3f, wgt : f32, side : f32, A : vec4f) -> vec3f {
  return mix(limbTurn(n, A.x, A.y, A.w, side), limbTurn(rotX(n, A.z), A.x, A.y, A.w, side), wgt);
}
fn legPoint(v : vec3f, wgt : f32, side : f32, G : vec3f, drop : f32) -> vec3f {
  let Hp = vec3f(0.095 * side, 0.92, 0.0); let Kn = vec3f(0.095 * side, 0.50, 0.0);
  let up = Hp + limbTurn(v - Hp, G.x, G.y, 0.0, side);
  let lo = Hp + limbTurn(Kn - Hp + rotX(v - Kn, G.z), G.x, G.y, 0.0, side);
  return mix(up, lo, wgt) - vec3f(0.0, drop, 0.0);
}
fn legNormal(n : vec3f, wgt : f32, side : f32, G : vec3f) -> vec3f {
  return mix(limbTurn(n, G.x, G.y, 0.0, side), limbTurn(rotX(n, G.z), G.x, G.y, 0.0, side), wgt);
}
// the torso turns about the hips: twisted, leant forward, lowered; the head about the neck
fn torsoPoint(v : vec3f, P : Pose) -> vec3f { let pv = vec3f(0.0, 0.95, 0.0); return pv + rotX(rotY(v - pv, P.twist), -P.lean) - vec3f(0.0, P.drop, 0.0); }
fn torsoNormal(n : vec3f, P : Pose) -> vec3f { return rotX(rotY(n, P.twist), -P.lean); }
fn headPoint(v : vec3f, P : Pose) -> vec3f { let nk = vec3f(0.0, 1.50, 0.0); return nk + rotX(rotY(v - nk, P.hy), -P.hp); }
fn headNormal(n : vec3f, P : Pose) -> vec3f { return rotX(rotY(n, P.hy), -P.hp); }
// The cloth, fur hat, helmet, hood or bonnet: one dome over the head, reshaped.
// hat: 10 head cloth, 11 fur hat, 12 helmet, 13 hood, 14 bonnet
fn coverShape(p : vec3f, hat : i32) -> vec3f {
  var q = p;
  if (hat == 11 || hat == 12) {
    let puff = select(1.04, 1.16, hat == 11);
    q.y = max(q.y, select(1.625, 1.645, hat == 11));
    q = vec3f(q.x * puff, 1.62 + (q.y - 1.62) * puff, q.z * puff);
    if (hat == 12) { q.y += max(q.y - 1.70, 0.0) * 0.9; }
  } else {
    if (q.z < -0.04 && q.y < 1.68) { q.z = select(-0.035, -0.01, hat == 14); q.x *= 1.06; }
    if (q.z > 0.04 && q.y < 1.6 && hat != 14) { q = vec3f(q.x * 1.3, select(1.44, 1.38, hat == 13), q.z * 1.55); }
  }
  return q;
}

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) c0 : vec4f, @location(4) c1 : vec4f, @location(5) c2 : vec4f, @location(6) c3 : vec4f, @location(7) c4 : vec4f, @location(8) c5 : vec4f) -> CVOut {
  var o : CVOut;
  let part = i32(pw.x + 0.5); let wgt = pw.y;
  let kind = i32(c1.x + 0.5);
  let dist = distance(F.cam.xyz, c0.xyz);
  if (kind < 0 || kind > 3 || dist > 600.0) { o.pos = hidden(); return o; }
  let seed = c1.w; let spd = max(c1.z, 0.0); let ph = c1.y;
  let tilt = clamp(c2.x, 0.0, 1.0); let act = i32(c2.z + 0.5); let at = clamp(c2.w, 0.0, 1.0);
  let heat = clamp(c3.y, 0.0, 1.0); let frozen = clamp(c4.x, 0.0, 1.0);
  let scale = max(c5.x, 0.05); let weapon = i32(c5.y + 0.5);
  let biome = i32(U.info.x + 0.5);
  let t = F.cam.w;
  let live = 1.0 - smoothstep(0.1, 0.6, frozen);       // held stiff in ice: no idle sway, no flailing
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h3 = hash1(seed * 3.31 + 7.0);
  let h4 = hash1(seed * 23.9 + 11.0); let h5 = hash1(seed * 5.77 + 17.0);
  let guard = kind == 2 || kind == 3; let child = kind == 1;
  let fork = weapon == 3 && h4 < 0.6;

  // ---- what this one wears: a robe or coat (how low it reaches; 0 none), a hat, a scarf
  var robe = 0.0; var hat = 0; var scarf = false;      // hat: 1 straw, 2 felt, 10..14 see coverShape
  if (biome == 1) {
    robe = 0.10; hat = select(0, 10, h2 < 0.88 || guard); if (kind == 3) { hat = 13; }
  } else if (biome == 2) {
    robe = select(0.46, 0.30, h1 < 0.35); hat = select(0, 11, h2 < 0.85); if (kind == 2) { hat = 12; }
    scarf = h3 < 0.75;
  } else {
    let dress = h1 < 0.42 && !guard;
    robe = select(0.0, select(0.14, 0.30, child), dress);
    if (dress) { hat = select(0, 14, h2 < 0.45); } else { hat = select(0, select(2, 1, h2 < 0.6), h2 < 0.82); }
    if (kind == 2) { hat = 12; } if (kind == 3) { hat = 13; }
    scarf = !dress && h3 < 0.3;
  }
  if (child && hat != 11) { hat = select(0, hat, h2 < 0.3); }

  // ---- which parts show
  var show = true;
  if (part == 6) { show = hat == 1 || hat == 2; }
  else if (part == 7) { show = hat >= 10; }
  else if (part == 8) { show = robe > 0.0; }
  else if (part == 9) { show = scarf; }
  else if (part == 10) { show = weapon == 1; }
  else if (part >= 11 && part <= 13) { show = weapon == 2; }
  else if (part == 14) { show = fork; }
  else if (part == 15) { show = weapon == 3 && !fork; }
  else if (part == 16) { show = act == 2 && weapon == 0 && at > 0.02 && at < 0.55; }
  if (!show) { o.pos = hidden(); return o; }

  // ---- the pose: walking or running ...
  var g : Pose;
  let mv = smoothstep(0.05, 0.6, spd);
  let run = smoothstep(2.3, 3.6, spd / max(scale, 0.4));
  let s = sin(ph); let c = cos(ph);
  let amp = mix(0.40, 0.80, run) * mv;
  let kneeA = mix(0.55, 1.45, run);
  g.lL = vec3f(amp * s, 0.03, -mv * (0.08 + kneeA * max(c, 0.0)));
  g.rL = vec3f(-amp * s, 0.03, -mv * (0.08 + kneeA * max(-c, 0.0)));
  let elb = 0.12 + mv * mix(0.15, 1.3, run);
  g.lA = vec4f(-amp * s * 0.8, 0.08, elb, 0.0);
  g.rA = vec4f(amp * s * 0.8, 0.08, elb, 0.0);
  g.lean = mv * mix(0.04, 0.22, run);
  g.hp = -g.lean * 0.5;
  g.drop = 0.92 * (1.0 - cos(amp * s)) * (1.0 - 0.5 * run) + run * 0.05 * (0.5 + 0.5 * cos(2.0 * ph));
  let idle = (1.0 - mv) * live;
  g.drop += 0.004 * sin(t * 1.8 + seed * 40.0) * idle;
  g.lA.x += 0.04 * sin(t * 0.9 + seed * 10.0) * idle; g.rA.x += 0.04 * sin(t * 0.8 + seed * 12.0) * idle;
  g.hy = -clamp(c3.x, -1.0, 1.0) * 1.05 + 0.18 * sin(t * 0.37 + seed * 50.0) * idle;
  // (a weapon carried: the spear or fork upright in the right hand, the bow down in the left)
  if (weapon == 1 || fork) { g.rA = vec4f(0.35 + g.rA.x * 0.25, 0.06, 1.25, 0.0); }
  if (weapon == 2) { g.lA = vec4f(0.15 + g.lA.x * 0.25, 0.10, 0.35, 0.0); }

  // ... then what it is doing
  var a = g;
  let ease = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.92, 1.0, at));
  if (act == 1) {                // panic: arms flailing over the head, the head shaking
    let f = t * 13.0 + seed * 20.0;
    a.lA = vec4f(2.75 + 0.4 * sin(f) * live, 0.35 + 0.3 * sin(f * 0.83 + 1.0) * live, 0.6 + 0.5 * sin(f * 1.3) * live, 0.0);
    a.rA = vec4f(2.75 + 0.4 * sin(f + 2.1) * live, 0.35 + 0.3 * sin(f * 0.91 + 2.0) * live, 0.6 + 0.5 * sin(f * 1.2 + 1.0) * live, 0.0);
    a.hy = 0.45 * sin(t * 9.0 + seed * 7.0) * live; a.hp = -0.25; a.lean = g.lean * 0.6 - 0.04; a.level = 0.0;
  } else if (act == 2) {
    if (weapon == 2) {           // the bow: raised, drawn to the cheek, loosed
      let up = smoothstep(0.0, 0.18, at); let dr = smoothstep(0.16, 0.62, at); let gone = smoothstep(0.66, 0.71, at);
      a.twist = -0.5 * up; a.hy = 0.5 * up; a.hp = 0.0;
      a.lA = vec4f(1.5, 0.45, 0.05, 0.0);
      var r = mix(vec4f(1.45, -0.35, 0.15, 0.0), vec4f(0.25, 1.45, 2.3, 0.0), dr);
      a.rA = mix(r, vec4f(0.1, 1.65, 1.4, 0.0), gone);
      a.level = 1.0; a.pull = dr * (1.0 - gone);
      a.lL = vec3f(0.22, 0.08, -0.05); a.rL = vec3f(-0.18, 0.08, -0.05); a.drop = 0.02;
    } else if (weapon == 1 || fork) {   // spear or fork: drawn back, thrust, back
      let k1 = smoothstep(0.0, 0.35, at); let k2 = smoothstep(0.38, 0.52, at) * (1.0 - smoothstep(0.62, 0.92, at));
      a.level = 1.0;
      a.rA = mix(mix(g.rA, vec4f(0.2, 0.25, 1.75, 0.0), k1), vec4f(1.3, 0.1, 0.2, 0.0), k2);
      a.lA = mix(vec4f(0.95, -0.25, 0.9, 0.0), vec4f(1.35, -0.15, 0.3, 0.0), k2);
      a.lean = 0.08 + 0.28 * k2; a.twist = 0.25 * k1 * (1.0 - k2) - 0.15 * k2;
      a.lL = vec3f(0.30 + 0.25 * k2, 0.04, -0.15 - 0.2 * k2); a.rL = vec3f(-0.28 - 0.1 * k2, 0.03, -0.08);
      a.drop = 0.03 + 0.07 * k2;
    } else {                     // a stone thrown overarm (or a club brought down)
      let wind = smoothstep(0.0, 0.45, at); let thr = smoothstep(0.45, 0.58, at); let rec = smoothstep(0.66, 1.0, at);
      var r = mix(g.rA, vec4f(3.45, 0.3, 1.7, 0.0), wind);
      r = mix(r, vec4f(0.85, 0.1, 0.15, 0.0), thr);
      a.rA = mix(r, g.rA, rec);
      a.lA = mix(g.lA, vec4f(1.25, -0.1, 0.25, 0.0), wind * (1.0 - rec));
      a.lean = (-0.12 * wind * (1.0 - thr) + 0.35 * thr) * (1.0 - rec);
      a.twist = (0.45 * wind * (1.0 - thr) - 0.25 * thr) * (1.0 - rec);
      a.lL = vec3f(0.32 * wind * (1.0 - rec), 0.04, -0.1); a.rL = vec3f(-0.25 * wind * (1.0 - rec), 0.03, -0.1);
      a.drop = 0.04 * (wind + thr) * (1.0 - rec);
    }
  } else if (act == 3) {         // cowering: crouched, arms over the head, trembling
    let ik = legIK(0.40, -0.06);
    a.lL = vec3f(ik.x, 0.14, ik.y); a.rL = vec3f(ik.x, 0.14, ik.y);
    a.drop = 0.40 + 0.01 * sin(t * 37.0) * live; a.lean = 0.55 + 0.03 * sin(t * 29.0) * live;
    a.lA = vec4f(2.55, 0.25, 1.9, 1.3); a.rA = vec4f(2.55, 0.25, 1.9, 1.3);
    a.hp = 0.5; a.hy = 0.0; a.level = 0.0;
  } else if (act == 4) {         // looking about, puzzled: the head turning side to side, a hand scratching it
    a.hy = 0.8 * sin(t * 1.6 + seed * 30.0) * live - clamp(c3.x, -1.0, 1.0) * 0.5;
    a.hp = -0.12 + 0.1 * sin(t * 0.9 + seed * 9.0) * live;
    let scratch = vec4f(2.9, 0.6, 2.0 + 0.2 * sin(t * 15.0) * live, 1.57);
    if (weapon == 0 || weapon == 2) { a.rA = scratch; } else { a.lA = scratch; }
  }
  var P = poseMix(g, a, ease);
  // lying down (knocked over, or getting up): limbs loose, arms out
  var ko = P;
  ko.lA = vec4f(0.25, 1.2, 0.3, 0.0); ko.rA = vec4f(0.35, 1.35, 0.4, 0.0);
  ko.lL = vec3f(0.05, 0.2, -0.12); ko.rL = vec3f(0.12, 0.25, -0.2);
  ko.lean = 0.0; ko.drop = 0.0; ko.hy = select(-0.6, 0.6, h5 < 0.5); ko.hp = 0.0; ko.twist = 0.0; ko.level = 0.0; ko.pull = 0.0;
  P = poseMix(P, ko, smoothstep(0.15, 0.9, tilt));
  // thrown through the air: arms and legs flail
  let air = smoothstep(0.3, 1.2, c0.y - c5.z) * live;
  if (air > 0.0) {
    var fl = P; let f = t * 9.0 + seed * 30.0;
    fl.lA = vec4f(1.4 + 1.2 * sin(f), 1.2 + 0.4 * sin(f * 0.7), 0.9, 0.0); fl.rA = vec4f(1.4 + 1.2 * sin(f + 2.0), 1.2 + 0.4 * sin(f * 0.8 + 1.0), 0.9, 0.0);
    fl.lL = vec3f(0.5 * sin(f * 0.9), 0.3, -0.9); fl.rL = vec3f(0.5 * sin(f * 0.9 + 2.5), 0.3, -0.6);
    fl.drop = 0.0; fl.lean = 0.2;
    P = poseMix(P, fl, air);
  }

  // ---- reshaping: the hat, the robe's length, a child's bigger head, a shell of ice
  var q = p0; var nn = n0;
  if (part == 7) { q = coverShape(q, hat); }
  if (part == 8 && wgt > 0.5) { q = vec3f(q.x * mix(0.78, 1.0, (1.02 - robe) / 0.92), robe, q.z * mix(0.78, 1.0, (1.02 - robe) / 0.92)); }
  if (child && (part == 1 || part == 6 || part == 7)) { q = vec3f(0.0, 1.50, 0.0) + (q - vec3f(0.0, 1.50, 0.0)) * 1.2; }
  if (part < 10) { q += nn * frozen * 0.028; }

  // ---- the skeleton
  var lp : vec3f; var ln : vec3f;
  if (part == 2 || part == 3) {
    let side = select(1.0, -1.0, part == 2);
    let G = select(P.rL, P.lL, part == 2);
    lp = legPoint(q, wgt, side, G, P.drop); ln = legNormal(nn, wgt, side, G);
  } else if (part == 4 || part == 5) {
    let side = select(1.0, -1.0, part == 4);
    let A = select(P.rA, P.lA, part == 4);
    lp = torsoPoint(armPoint(q, wgt, side, A), P); ln = torsoNormal(armNormal(nn, wgt, side, A), P);
  } else if (part == 1 || part == 6 || part == 7) {
    lp = torsoPoint(headPoint(q, P), P); ln = torsoNormal(headNormal(nn, P), P);
  } else if (part >= 10 && part != 13) {
    // held things: each in its own frame (y along its length) at the hand that holds it
    let rh = armPoint(vec3f(0.235, 0.80, -0.005), 1.0, 1.0, P.rA);
    var grip = rh;
    // (levelled, it is held level whatever the lean of the body: aimed straight ahead)
    var ax = normalize(mix(vec3f(0.0, 1.0, -0.12), rotX(vec3f(0.0, 0.04, -1.0), P.lean), P.level));
    if (part == 11 || part == 12) {
      grip = armPoint(vec3f(-0.235, 0.80, -0.005), 1.0, -1.0, P.lA);
      ax = normalize(mix(vec3f(0.0, 0.94, -0.34), vec3f(0.06, 1.0, 0.0), P.level));
    } else if (part == 15 || part == 16) {
      ax = normalize(rh - armPoint(vec3f(0.225, 1.11, 0.0), 1.0, 1.0, P.rA));
    }
    let Z = normalize(cross(vec3f(1.0, 0.0, 0.0), ax)); let X = cross(ax, Z);
    // (thin shafts stay a pixel or two wide far off)
    let th = select(max(1.0, dist * F.misc.w * 0.8 / (0.022 * scale)), 1.0, part == 16);
    lp = grip + X * q.x * th + ax * q.y + Z * q.z * th;
    ln = X * nn.x + ax * nn.y + Z * nn.z;
    if (part == 12 && wgt > 0.5) { lp = mix(lp, rh, P.pull); }      // the string's middle comes back with the drawing hand
    lp = torsoPoint(lp, P); ln = torsoNormal(ln, P);
  } else {
    lp = torsoPoint(q, P); ln = torsoNormal(nn, P);
    if (part == 8) { lp.y = max(lp.y, 0.03); }      // a hem rests on the ground when crouching
  }
  // lying: onto the back, about the heels; tumbling through the air: about the middle
  let fall = tilt * 1.5708;
  let pvt = vec3f(0.0, 0.0, 0.12);
  lp = pvt + rotX(lp - pvt, fall); ln = rotX(ln, fall);
  let mid = vec3f(0.0, 0.9, 0.0);
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);
  var wpos = c0.xyz + toWorld(lp * scale, c0.w);
  let wn = toWorld(ln, c0.w);
  // flames: little tongues licking up off the upper body
  let upper = clamp((p0.y - 0.7) / 0.9, 0.0, 1.0) * select(1.0, 0.0, part >= 10);
  if (heat > 0.02) {
    let fl = 0.5 + 0.5 * sin(t * 13.0 + hash3(p0) * 40.0 + seed * 9.0);
    wpos.y += heat * 0.16 * scale * max(wn.y, 0.0) * max(wn.y, 0.0) * fl * upper;
  }

  // ---- colours (the place's palette: see PEOPLE_PALETTE)
  let skin = mix(U.pal[18].rgb, U.pal[19].rgb, h3);
  var hair = U.pal[20 + i32(h4 * 3.99)].rgb;
  var top = U.pal[i32(h5 * 5.99)].rgb;
  var bottom = U.pal[6 + i32(h2 * 3.99)].rgb;
  if (kind == 2) { top = U.pal[28].rgb; bottom = U.pal[29].rgb; }
  if (kind == 3) { top = U.pal[31].rgb; bottom = U.pal[29].rgb; }
  top *= 0.9 + 0.2 * h4;
  let robeC = select(top, U.pal[10 + i32(h4 * 3.99)].rgb, biome == 0);
  var hatC = U.pal[14 + i32(h1 * 3.99)].rgb;
  if (hat == 1) { hatC = U.pal[38].rgb; } else if (hat == 11) { hatC = U.pal[39].rgb * (0.8 + 0.3 * h1); } else if (hat == 12) { hatC = U.pal[36].rgb; } else if (hat == 13) { hatC = U.pal[32].rgb; } else if (hat == 14) { hatC = U.pal[17].rgb; }
  let scarfC = U.pal[24 + i32(h1 * 3.99)].rgb;
  let boots = select(U.pal[33].rgb, skin * 0.8, biome == 1);
  let leather = U.pal[34].rgb; let wood = U.pal[35].rgb; let metal = U.pal[36].rgb;
  if (h2 > 0.9 && !child) { hair = vec3f(0.62, 0.60, 0.58); }      // grey with age
  var cA = top; var cB = top; var sp = -1.0; var gloss = 0.04;
  switch (part) {
    case 0: { cA = select(top, robeC, robe > 0.0 && biome != 0); cB = select(bottom, robeC, robe > 0.0); sp = 0.955 - p0.y;
              if (biome == 1) { cB = scarfC; sp = 0.03 - abs(p0.y - 0.99); } }
    case 1: { cA = skin; cB = hair; sp = dot(p0 - vec3f(0.0, 1.615, 0.0), vec3f(0.0, 0.6, 0.8)) - 0.03; }
    case 2, 3: { cA = select(bottom, U.pal[6].rgb, biome == 1); cB = boots; sp = 0.14 - p0.y; }
    case 4, 5: { cA = select(top, robeC, robe > 0.0 && biome != 0); cB = select(skin, leather * 0.8, biome == 2); sp = 0.865 - p0.y; }
    case 6: { cA = hatC; cB = leather * 0.7; sp = (1.735 - p0.y) - abs(n0.y) * 0.5; }
    case 7: { cA = hatC; cB = hatC * 0.62; sp = select(-1.0, 1.66 - q.y, hat == 11 || hat == 12); if (hat == 10) { cB = scarfC; sp = 0.012 - abs(q.y - 1.71); } gloss = select(0.04, 0.8, hat == 12); }
    case 8: { cA = robeC; cB = select(robeC * 0.62, U.pal[39].rgb, biome == 2); sp = wgt - 0.86;
              if (biome == 0) { cB = U.pal[2].rgb; sp = -p0.z - 0.07 - wgt * 0.1; } }
    case 9: { cA = scarfC; cB = scarfC * 0.65; sp = p0.y - 1.48; }
    case 10: { cA = wood; cB = metal; sp = p0.y - 1.345; gloss = 0.3; }
    case 11: { cA = U.pal[37].rgb; cB = leather; sp = 0.07 - abs(p0.y); }
    case 12: { cA = vec3f(0.85, 0.82, 0.72); cB = cA; }
    case 13: { cA = leather; cB = select(vec3f(0.95, 0.93, 0.88), vec3f(0.80, 0.18, 0.12), h3 < 0.5); sp = p0.y - 1.40; }
    case 14: { cA = wood; cB = metal * 0.7; sp = p0.y - 0.985; gloss = 0.2; }
    case 15: { cA = wood * 0.75; cB = wood * 0.6; sp = p0.y - 0.45; }
    default: { cA = vec3f(0.46, 0.44, 0.41); cB = cA; }
  }
  o.pos = F.viewProj * vec4f(wpos, 1.0);
  o.world = wpos; o.nrm = wn; o.loc = p0;
  o.colA = cA; o.colB = cB; o.split = sp;
  o.fx = vec4f(heat, clamp(c3.z, 0.0, 1.0), frozen, clamp(c4.y, 0.0, 1.0));
  o.fx2 = vec4f(clamp(c4.z, 0.0, 1.0), gloss, seed, f32(part));
  o.lu = vec2f(landLit(wpos), upper);
  return o;
}
@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  // a belt
  if (v.fx2.w < 0.5 && abs(v.loc.y - 0.965) < 0.022 && U.info.x < 0.5) { base = vec3f(0.16, 0.11, 0.07); }
  // eyes
  if (v.fx2.w > 0.5 && v.fx2.w < 1.5 && v.loc.z < -0.07) {
    let e = vec2f(abs(v.loc.x) - 0.043, v.loc.y - 1.63);
    if (dot(e, e) < 0.00029) { base = vec3f(0.04, 0.035, 0.035); }
  }
  return creatureShade(v, base);
}
`
);
var BEASTS = (
  /* wgsl */
  `
${HEAD}
${CREATURE_OUT}
// the middle line of a neck bent evenly from angle a0 at its base to a1 at its tip (from upright toward forward)
fn neckLine(a0 : f32, a1 : f32, s : f32, L : f32) -> vec3f {
  let k = a1 - a0;
  if (abs(k) < 0.01) { return vec3f(0.0, cos(a0), -sin(a0)) * s * L; }
  let a = a0 + k * s;
  return vec3f(0.0, (sin(a) - sin(a0)) / k, (cos(a) - cos(a0)) / k) * L;
}
// a tail's: from level backward (0) to hanging straight down (PI/2), g0 at its root and g1 at its tip
fn tailLine(g0 : f32, g1 : f32, s : f32, L : f32) -> vec3f {
  let k = g1 - g0;
  if (abs(k) < 0.01) { return vec3f(0.0, -sin(g0), cos(g0)) * s * L; }
  let g = g0 + k * s;
  return vec3f(0.0, (cos(g) - cos(g0)) / k, (sin(g) - sin(g0)) / k) * L;
}

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) c0 : vec4f, @location(4) c1 : vec4f, @location(5) c2 : vec4f, @location(6) c3 : vec4f, @location(7) c4 : vec4f, @location(8) c5 : vec4f) -> CVOut {
  var o : CVOut;
  let part = i32(pw.x + 0.5); let wgt = pw.y;
  let kind = i32(c1.x + 0.5);
  let dist = distance(F.cam.xyz, c0.xyz);
  if (kind < 10 || kind > 19 || kind == 16 || kind == 18 || dist > 600.0) { o.pos = hidden(); return o; }
  let B = K(kind, 0);    // body: length, height, width, height of its middle
  let C = K(kind, 1);    // forequarters: z, y (from the body's middle), size (of the body's girth), length
  let NK = K(kind, 2);   // neck: base z, base y (from the body's middle), length, radius
  let NA = K(kind, 3);   // neck: angle at base, at tip (from upright toward forward), radius at tip, mane height
  let HD = K(kind, 4);   // head: length, radius, snout (radius at the nose, of the head's), pitch (nose down)
  let LG = K(kind, 5);   // legs: fore hip z, hind hip z, half the spread, thickness
  let LG2 = K(kind, 6);  // legs: fore hip y, hind hip y (from the body's middle), hind leg's bend, -
  let TL = K(kind, 7);   // tail: length, radius, droop at root, droop at tip
  let ER = K(kind, 8);   // ears: length, width, out, back
  let HN = K(kind, 9);   // horns: kind (1 antlers, 2 goat, 3 bison, 4 ram), length, -, -
  let C0 = K(kind, 10);  // coat; w: the speed it trots at (m/s)
  let C1 = K(kind, 11);  // second colour; w: pattern (1 pale belly and throat, 2 dark shaggy front, 3 dark points, 4 woolly)
  let C2 = K(kind, 12);  // dark (nose, hooves, horns, mane); w: hump height
  let MS = K(kind, 13);  // tail bushiness, beard, wool, rears up (1)
  let horn = i32(HN.x + 0.5); let pat = i32(C1.w + 0.5);
  let seed = c1.w; let spd = max(c1.z, 0.0); let ph = c1.y;
  let tilt = clamp(c2.x, 0.0, 1.0); let act = i32(c2.z + 0.5); let at = clamp(c2.w, 0.0, 1.0);
  let heat = clamp(c3.y, 0.0, 1.0); let frozen = clamp(c4.x, 0.0, 1.0);
  let scale = max(c5.x, 0.05);
  let t = F.cam.w;
  let live = 1.0 - smoothstep(0.1, 0.6, frozen);
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h3 = hash1(seed * 3.31 + 7.0);
  let h4 = hash1(seed * 23.9 + 11.0); let h5 = hash1(seed * 5.77 + 17.0);
  var show = true;
  if (part == 2) { show = C2.w > 0.0; }
  else if (part == 7) { show = horn == 1 && h2 < 0.6; }        // stags carry antlers
  else if (part == 8) { show = horn == 2; }
  else if (part == 9) { show = horn == 3; }
  else if (part == 10) { show = horn == 4 && h2 < 0.45; }      // rams
  else if (part == 11) { show = MS.y > 0.0; }
  else if (part == 12) { show = NA.w > 0.0; }
  if (!show) { o.pos = hidden(); return o; }

  // ---- the gait: walk, trot, gallop by speed (for its size)
  let trotV = C0.w * sqrt(scale);
  let mv = smoothstep(0.05, 0.3 * trotV, spd);
  let wT = smoothstep(0.55, 0.95, spd / trotV);
  let wG = smoothstep(1.5, 2.1, spd / trotV);
  let amp = mv * mix(mix(0.30, 0.45, wT), 0.68, wG);
  let fold = mv * mix(mix(0.55, 0.85, wT), 1.3, wG);
  var bodyY = mv * B.w * (mix(0.012, 0.03, wT) * cos(2.0 * ph) * (1.0 - wG) + wG * 0.06 * sin(ph + 1.0));
  var bodyPitch = wG * mv * 0.10 * cos(ph + 0.5);
  var bodyZ = 0.0; var rear = 0.0;
  var a0 = NA.x + mv * (0.05 * cos(2.0 * ph) * (1.0 - wG) + 0.1 * wG * cos(ph));
  var a1 = NA.y + mv * 0.05 * cos(2.0 * ph);
  var headPitch = HD.w; let lk = clamp(c3.x, -1.0, 1.0);
  var neckYaw = -lk * 0.45; var headYaw = -lk * 0.6;
  var jaw = 0.0; var earUp = 0.0; var earBack = 0.0;
  var foreSwing = 0.0; var foreFold = 0.0; var hindSwing = 0.0; var hindFold = 0.0;
  // standing about: the head moves a little, the ears flick
  let idle = (1.0 - mv) * live;
  neckYaw += 0.18 * sin(t * 0.31 + seed * 40.0) * idle;
  a0 += 0.05 * sin(t * 0.47 + seed * 20.0) * idle;
  let flick = pow(max(sin(t * 0.9 + seed * 30.0), 0.0), 12.0) * live;
  // ---- what it is doing
  let ease = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.92, 1.0, at));
  if (act == 1) {                // grazing: the muzzle down to the ground, chewing
    let hb = B.w + NK.y;
    let down = acos(clamp((hb - 0.04) / (NK.z + HD.x * 0.75), -1.0, 1.0));
    let ang = PI - down;
    a0 = mix(a0, ang - 0.12, ease); a1 = mix(a1, ang + 0.12, ease);
    headPitch = mix(headPitch, 1.3, ease);
    jaw = 0.12 * (0.5 + 0.5 * sin(t * 9.0 + seed * 20.0)) * ease * live;
    bodyPitch -= 0.05 * ease; neckYaw *= 1.0 - ease;
  } else if (act == 2) {
    if (kind == 11 || kind == 17) {              // wolf, bear: crouch, lunge, bite
      let crouch = smoothstep(0.0, 0.3, at) * (1.0 - smoothstep(0.35, 0.45, at));
      let lunge = smoothstep(0.32, 0.5, at) * (1.0 - smoothstep(0.65, 0.95, at));
      bodyZ = (0.12 * crouch - 0.45 * lunge) * B.x;
      bodyPitch += -0.12 * crouch + 0.12 * lunge; bodyY -= 0.08 * crouch * B.w;
      a0 = mix(a0, 1.4, ease); a1 = mix(a1, 1.45, ease); headPitch = mix(headPitch, -0.05, ease);
      jaw = 0.6 * smoothstep(0.25, 0.45, at) * (1.0 - smoothstep(0.5, 0.56, at)) + 0.35 * smoothstep(0.6, 0.68, at) * (1.0 - smoothstep(0.76, 0.86, at));
      earBack = ease; foreSwing = 0.5 * lunge; hindSwing = -0.4 * lunge; neckYaw = 0.0; headYaw = 0.0;
    } else if (kind == 12 || kind == 14 || kind == 19) {   // goat, bison, sheep: head down, charge, butt
      let low = smoothstep(0.0, 0.3, at) * ease;
      let ram = smoothstep(0.4, 0.55, at) * (1.0 - smoothstep(0.6, 0.9, at));
      a0 = mix(a0, 1.85, low); a1 = mix(a1, 1.95, low);
      headPitch = mix(headPitch, 1.2, low) - 0.8 * ram * smoothstep(0.52, 0.6, at);
      bodyZ = -0.35 * ram * B.x; bodyPitch -= 0.08 * low;
      foreSwing = -0.2 * low + 0.35 * ram; hindSwing = -0.35 * ram; earBack = 0.6 * low; neckYaw = 0.0; headYaw = 0.0;
    } else {                                      // horse, deer, camel: a kick with the hind legs
      let kk = smoothstep(0.3, 0.45, at) * (1.0 - smoothstep(0.55, 0.85, at));
      bodyPitch -= 0.25 * kk; hindSwing = -1.15 * kk; hindFold = 0.25 * kk;
      a0 += 0.5 * kk; headPitch += 0.25 * kk; earBack = ease;
    }
  } else if (act == 3) {         // startled: up on the hind legs, or the head flung up
    if (MS.w > 0.5) {
      let r = smoothstep(0.0, 0.25, at) * (1.0 - smoothstep(0.75, 1.0, at));
      rear = r * select(0.8, 1.25, kind == 17);
      foreFold = r; a0 = mix(a0, select(0.2, 0.9, kind == 17), r); a1 = mix(a1, 0.1, r); headPitch = mix(headPitch, select(0.45, 0.2, kind == 17), r);
    } else {
      a0 = mix(a0, 0.12, ease); a1 = mix(a1, 0.0, ease); headPitch = mix(headPitch, 0.15, ease);
      bodyY += 0.06 * B.w * sin(min(at * 10.0, PI)) * ease;
    }
    earUp = ease;
  } else if (act == 4) {         // looking about: the head up and turning
    a0 = mix(a0, a0 - 0.35, ease); a1 = mix(a1, a1 - 0.35, ease); headPitch = mix(headPitch, headPitch - 0.2, ease);
    neckYaw += 0.6 * sin(t * 1.3 + seed * 20.0) * ease * live; headYaw += 0.4 * sin(t * 1.3 + seed * 20.0 + 0.6) * ease * live;
    earUp = ease;
  }
  let air = smoothstep(0.3, 1.2, c0.y - c5.z) * live;   // thrown: the legs kick

  // ---- where the part goes, in the body's frame (origin on the ground under its middle)
  var q = p0; var nn = n0;
  var lp = vec3f(0.0); var ln = nn;
  let neckBase = vec3f(0.0, B.w + NK.y, NK.x);
  let tip = neckBase + rotY(neckLine(a0, a1, 1.0, NK.z), neckYaw);
  let hs = vec3f(2.0 * HD.y, 2.0 * HD.y, HD.x);                // the head's own size (it is built 1 long, 0.5 round)
  let hpiv = vec3f(0.0, 0.15, 0.32) * hs;
  let hyaw = neckYaw + headYaw;
  if (part == 0 || part == 1) {
    var sz = vec3f(B.z * 2.0, B.y * 2.0, B.x); var at0 = vec3f(0.0, B.w, 0.0);
    if (part == 1) { sz = vec3f(B.z * 2.0 * C.z, B.y * 2.0 * C.z, C.w); at0 = vec3f(0.0, B.w + C.y, C.x); }
    if (MS.z > 0.0) { q += nn * MS.z * 0.06 * (0.6 + 0.4 * sin(p0.x * 41.0 + p0.y * 37.0 + p0.z * 29.0)); }   // wool, in lumps
    lp = at0 + q * sz; ln = normalize(nn / sz);
  } else if (part == 2) {
    lp = vec3f(0.0, B.w + B.y * 0.32, -0.04 * B.x) + q * vec3f(B.z * 0.42, C2.w, B.x * 0.27); ln = normalize(nn / vec3f(B.z, C2.w * 2.0, B.x * 0.6));
  } else if (part == 3 || part == 12) {
    let sN = clamp(q.y, 0.0, 1.0); let r = mix(NK.w, NA.z, sN); let al = a0 + (a1 - a0) * sN;
    var off = vec3f(q.x * r, 0.0, q.z * r);
    if (part == 12) { off = vec3f(q.x * 0.03, 0.0, r * 0.75 + q.z * NA.w); }
    lp = neckBase + rotY(neckLine(a0, a1, sN, NK.z) + rotX(off, -al), neckYaw); ln = rotY(rotX(nn, -al), neckYaw);
  } else if (part == 13) {
    let sT = clamp(q.z, 0.0, 1.08);
    let swish = 0.3 * sin(t * 2.1 + seed * 9.0) * live * (1.0 - 0.5 * mv);
    let g0 = TL.z - 0.6 * wG * mv; let g1 = TL.w - 0.5 * wG * mv;
    let r = TL.y * (1.0 + MS.x * sin(PI * min(sT, 1.0))) * (1.0 - 0.45 * min(sT, 1.0));
    let gg = g0 + (g1 - g0) * min(sT, 1.0);
    let root = vec3f(0.0, B.w + B.y * 0.22, B.x * 0.47);
    lp = root + rotY(tailLine(g0, g1, min(sT, 1.0), TL.x) + rotX(vec3f(q.x * r, q.y * r, max(sT - 1.0, 0.0) * TL.x), gg), swish);
    ln = rotY(rotX(nn, gg), swish);
  } else if (part >= 20) {
    let li = part - 20; let fore = li < 2; let side = select(1.0, -1.0, li == 0 || li == 2);
    var offW = array<f32, 4>(0.25, 0.75, 0.0, 0.5); var offT = array<f32, 4>(0.0, 0.5, 0.5, 0.0); var offG = array<f32, 4>(0.55, 0.65, 0.0, 0.1);
    let off = mix(mix(offW[li], offT[li], wT), offG[li], wG);
    let phi = ph + off * 2.0 * PI;
    let bend = select(LG2.z, 0.0, fore);
    var swing = bend + amp * sin(phi);
    var knee = -2.0 * bend - fold * max(cos(phi), 0.0);
    var roll = 0.0;
    if (fore) { swing += foreSwing + foreFold * (0.8 + 0.3 * sin(t * 9.0 + seed * 5.0) * live); knee -= 1.7 * foreFold; }
    else { swing += hindSwing; knee += hindFold; }
    // thrown: kicking; lying: stiff, a little apart, twitching while it gets up
    swing += air * 0.6 * sin(t * 11.0 + f32(li) * 1.7); knee -= air * 0.5;
    let lie = smoothstep(0.2, 0.9, tilt);
    swing = mix(swing, select(-0.25, 0.3, fore) + 0.25 * sin(t * 7.0 + f32(li)) * (1.0 - lie) * select(0.0, 1.0, tilt > 0.05) * live, lie);
    knee = mix(knee, -0.15, lie); roll = 0.22 * lie;
    let hipY = B.w + select(LG2.y, LG2.x, fore);
    let hip = vec3f(side * LG.z, hipY, select(LG.y, LG.x, fore));
    let segL = hipY / (2.0 * cos(bend));
    let thick = LG.w * select(1.0, 1.25, fore && pat == 2);
    let rad = vec3f(q.x * thick, 0.0, q.z * thick);
    let up = rad + vec3f(0.0, q.y * 2.0 * segL, 0.0);
    let lo = vec3f(0.0, -segL, 0.0) + rotX(rad + vec3f(0.0, (q.y + 0.5) * 2.0 * segL, 0.0), knee);
    lp = hip + limbTurn(mix(up, lo, wgt), swing, roll, 0.0, side);
    ln = limbTurn(mix(nn, rotX(nn, knee), wgt), swing, roll, 0.0, side);
  } else {
    // the head and what grows on it, in the head's own frame (built 1 long, 0.5 round; the snout tapers)
    var hq = q;
    if (part == 4 || part == 5) {
      let tp = mix(1.0, HD.z, clamp((0.12 - q.z) / 0.62, 0.0, 1.0));
      hq = vec3f(q.x * tp, q.y * mix(1.0, tp, 0.7), q.z) * hs;
      if (part == 5) { let hinge = vec3f(0.0, -0.15, 0.05) * hs; hq = hinge + rotX(hq - hinge, -jaw); nn = rotX(nn, -jaw); }
    } else if (part == 6) {
      let side = wgt;
      var e = vec3f(q.x * ER.y, q.y * ER.x, q.z * ER.y * 0.5);
      var en = nn;
      let back = ER.w + earBack * 0.9 - earUp * 0.25 + flick * 0.3;
      let out = ER.z * (1.0 - 0.45 * earUp) + flick * 0.2;
      e = rotZ(rotX(e, back), -side * out); en = rotZ(rotX(en, back), -side * out);
      hq = vec3f(side * 0.30, 0.36, 0.26) * hs + e; nn = en;
    } else if (part >= 7 && part <= 10) {
      hq = vec3f(0.0, 0.40, 0.20) * hs + q * HN.y;
    } else {   // beard
      hq = q * hs;
    }
    lp = tip + rotY(rotX(hq - hpiv, -headPitch), hyaw); ln = rotY(rotX(nn, -headPitch), hyaw);
  }
  if (part < 7) { lp += ln * frozen * 0.03; }
  // the body's pose: pitched (nose up +) about its middle and, rearing, about its hind feet; lunging; bobbing
  let mid = vec3f(0.0, B.w, 0.0);
  lp = mid + rotX(lp - mid, bodyPitch); ln = rotX(ln, bodyPitch);
  let hf = vec3f(0.0, 0.0, LG.y);
  lp = hf + rotX(lp - hf, rear); ln = rotX(ln, rear);
  lp += vec3f(0.0, bodyY, bodyZ);
  // knocked over: onto its side (the spine stays over its place); tumbling: about its middle
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (B.w - B.z * 0.5) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);
  var wpos = c0.xyz + toWorld(lp * scale, c0.w);
  let wn = toWorld(ln, c0.w);
  let upper = clamp((lp.y / max(B.w + B.y * 0.5, 0.1) - 0.4) / 0.8, 0.0, 1.0);
  if (heat > 0.02) {
    let fl = 0.5 + 0.5 * sin(t * 13.0 + hash3(p0 + f32(part)) * 40.0 + seed * 9.0);
    wpos.y += heat * 0.14 * scale * max(wn.y, 0.0) * max(wn.y, 0.0) * fl * upper;
  }

  // ---- colours: the kind's coat, a shade of its own, its pattern
  var coat = C0.rgb * (0.88 + 0.24 * h3); var second = C1.rgb; var dark = C2.rgb;
  if (kind == 15) {          // horses: bay, chestnut, black, grey, palomino, dun
    var hc = array<vec3f, 6>(vec3f(0.42, 0.21, 0.10), vec3f(0.60, 0.30, 0.13), vec3f(0.09, 0.08, 0.08), vec3f(0.78, 0.77, 0.74), vec3f(0.84, 0.66, 0.38), vec3f(0.58, 0.47, 0.32));
    var hm = array<vec3f, 6>(vec3f(0.05, 0.04, 0.04), vec3f(0.50, 0.24, 0.10), vec3f(0.05, 0.05, 0.05), vec3f(0.92, 0.92, 0.90), vec3f(0.95, 0.92, 0.82), vec3f(0.12, 0.10, 0.08));
    let i = i32(h1 * 5.99);
    coat = hc[i] * (0.92 + 0.16 * h3); dark = hm[i];
  }
  if (kind == 19 && h4 < 0.35) { second = coat; }    // a white-faced sheep
  var cA = coat; var cB = second; var sp = -1.0; var gloss = 0.04;
  if (part == 0) {
    if (pat == 1) { sp = -(q.y + 0.08); } else if (pat == 2) { cB = second; sp = -(q.z + 0.12); }
  } else if (part == 1) {
    if (pat == 2) { cA = second; } else if (pat == 1) { sp = -(q.y + 0.1); }
  } else if (part == 2) { cB = coat * 0.82; sp = q.y - 0.7; }
  else if (part == 3) {
    if (pat == 2) { cA = second; } else if (pat == 1) { sp = -q.z - 0.35; }
  } else if (part == 4 || part == 5) {
    if (pat == 2 || kind == 19) { cA = second; }
    cB = dark; sp = -(q.z + 0.42);
    if (kind == 13 || kind == 10) { cB = mix(coat, dark, 0.6); }
  } else if (part == 6) { cA = select(coat, second, pat == 2 || kind == 19); cB = mix(dark, vec3f(0.55, 0.35, 0.32), 0.5); sp = -q.z - 0.04; }
  else if (part == 7) { cA = vec3f(0.50, 0.40, 0.28); cB = vec3f(0.86, 0.82, 0.70); sp = q.y - 0.75; gloss = 0.1; }
  else if (part >= 8 && part <= 10) { cA = select(dark, vec3f(0.62, 0.56, 0.45), part == 10); cB = cA * 0.7; gloss = 0.15; }
  else if (part == 11) { cA = select(dark, second, pat == 2); }
  else if (part == 12) { cA = dark; }
  else if (part == 13) {
    cA = select(coat, dark, kind == 15 || kind == 14); cB = select(dark, second, pat == 1); sp = q.z - 0.72;
    if (kind == 19) { cA = coat; }
  } else if (part >= 20) {
    cA = select(coat, second, pat == 2 && part < 22); cB = dark; sp = -(q.y + 0.88);
    if (kind == 15) { sp = -(q.y + 0.62); if (h4 < 0.3) { cB = vec3f(0.9, 0.88, 0.84); } }
    if (kind == 19) { cA = second; }
  }
  o.pos = F.viewProj * vec4f(wpos, 1.0);
  o.world = wpos; o.nrm = wn; o.loc = q;
  o.colA = cA; o.colB = cB; o.split = sp;
  o.fx = vec4f(heat, clamp(c3.z, 0.0, 1.0), frozen, clamp(c4.y, 0.0, 1.0));
  o.fx2 = vec4f(clamp(c4.z, 0.0, 1.0), gloss, seed, f32(part));
  o.lu = vec2f(landLit(wpos), upper);
  return o;
}
@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  if (v.fx2.w > 3.5 && v.fx2.w < 4.5) {          // eyes
    let e = vec2f(abs(v.loc.x) - 0.40, v.loc.y - 0.17);
    if (dot(e, e) < 0.006 && v.loc.z > -0.12 && v.loc.z < 0.1) { base = vec3f(0.03, 0.025, 0.02); }
  }
  return creatureShade(v, base);
}
`
);
var SMALL2 = (
  /* wgsl */
  `
${HEAD}
${CREATURE_OUT}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) c0 : vec4f, @location(4) c1 : vec4f, @location(5) c2 : vec4f, @location(6) c3 : vec4f, @location(7) c4 : vec4f, @location(8) c5 : vec4f) -> CVOut {
  var o : CVOut;
  let part = i32(pw.x + 0.5); let side = pw.y;
  let kind = i32(c1.x + 0.5);
  let dist = distance(F.cam.xyz, c0.xyz);
  let bird = kind == 18;
  if ((kind != 16 && kind != 18) || (bird != (part < 10)) || dist > 600.0) { o.pos = hidden(); return o; }
  let seed = c1.w; let spd = max(c1.z, 0.0); let ph = c1.y;
  let tilt = clamp(c2.x, 0.0, 1.0); let act = i32(c2.z + 0.5); let at = clamp(c2.w, 0.0, 1.0);
  let heat = clamp(c3.y, 0.0, 1.0); let frozen = clamp(c4.x, 0.0, 1.0);
  let biome = i32(U.info.x + 0.5);
  let t = F.cam.w;
  let live = 1.0 - smoothstep(0.1, 0.6, frozen);
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h5 = hash1(seed * 5.77 + 17.0);
  let ease = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.92, 1.0, at));
  let lk = clamp(c3.x, -1.0, 1.0);
  let above = c0.y - c5.z;
  var scale = max(c5.x, 0.05);
  // (a bird's kind by place: a raven in the snow, a vulture in the desert, a crow or a hawk on the prairie)
  let hawk = biome == 0 && h2 > 0.6;
  if (bird) { scale *= select(select(1.0, 1.2, hawk), select(1.3, 1.8, biome == 1), biome != 0); }
  var q = p0; var nn = n0;
  var lp = q; var ln = nn;
  var cA = vec3f(0.5); var cB = cA; var sp = -1.0; var gloss = 0.05;
  var mid = vec3f(0.0, 0.15, 0.0);
  if (bird) {
    let fly = max(smoothstep(0.15, 0.6, above), smoothstep(2.5, 4.0, spd) * (1.0 - smoothstep(0.0, 0.1, tilt)));
    // flapping, with spells of gliding (a vulture or hawk glides most of the time)
    let glideBias = select(select(0.0, 0.45, hawk || biome == 2), 0.75, biome == 1);
    let glide = clamp(smoothstep(-0.2, 0.6, sin(t * 0.45 + seed * 20.0)) + glideBias, 0.0, 1.0) * live;
    let flap = mix(1.05, 0.0, glide) * sin(ph) + mix(0.1, 0.16, glide);
    let outer = mix(0.55, 0.0, glide) * sin(ph - 0.8) - 0.03 * glide;
    let perch = 1.0 - fly;
    // on the ground: hopping along, pecking
    let hop = abs(sin(ph)) * 0.06 * smoothstep(0.05, 0.4, spd) * perch;
    var pitch = 0.0;
    if (act == 1) { pitch = -0.7 * ease * (0.5 + 0.5 * sin(t * 7.0 + seed * 9.0)) * perch; }
    if (part == 4 || part == 5) {
      let sh = vec3f(side * 0.045, 0.19, 0.0); let wr = vec3f(side * 0.25, 0.19, 0.0);
      var w = q;
      if (part == 5) { w = wr + rotZ(q - wr, side * outer * fly); nn = rotZ(nn, side * outer * fly); }
      w = sh + rotZ(w - sh, side * flap * fly);
      nn = rotZ(nn, side * flap * fly);
      // folded: swept back along the body
      let fw = sh + rotY(rotZ((w - sh) * vec3f(0.42, 1.0, 1.0), -side * 0.35), -side * 1.35);
      lp = mix(w, fw, perch); ln = normalize(mix(nn, rotY(rotZ(nn, -side * 0.35), -side * 1.35), perch));
      if (act == 3) { lp = mix(lp, sh + rotZ(w - sh, side * 0.9), ease * perch); }      // startled: wings up
    } else if (part == 6) {
      lp = vec3f(0.0, 0.11, 0.0) + rotX(q - vec3f(0.0, 0.11, 0.0), -1.4 * fly);
      ln = rotX(nn, -1.4 * fly);
    } else if (part == 1 || part == 2) {
      let hn = vec3f(0.0, 0.2, -0.13);
      lp = hn + rotY(q - hn, -lk * 0.7 + select(0.0, 0.6 * sin(t * 1.4 + seed * 9.0) * ease, act == 4));
      ln = rotY(nn, -lk * 0.7);
    }
    let pv = vec3f(0.0, 0.1, 0.0);
    lp = pv + rotX(lp - pv, pitch); ln = rotX(ln, pitch);
    lp.y += hop;
    mid = vec3f(0.0, 0.16, 0.0);
    // colours: raven black, vulture brown with a pale head, crow black, hawk brown with a pale breast
    var body = vec3f(0.07, 0.07, 0.085); var head = body; gloss = 0.35;
    if (biome == 1) { body = vec3f(0.30, 0.22, 0.16); head = vec3f(0.78, 0.60, 0.52); gloss = 0.05; }
    if (hawk) { body = vec3f(0.42, 0.28, 0.16); head = vec3f(0.48, 0.34, 0.20); gloss = 0.05; }
    cA = body;
    if (part == 1) { cA = head; }
    else if (part == 2) { cA = select(vec3f(0.12, 0.11, 0.1), vec3f(0.80, 0.70, 0.25), hawk || biome == 1); }
    else if (part == 6) { cA = select(vec3f(0.12, 0.11, 0.1), vec3f(0.75, 0.65, 0.30), hawk); }
    else if (part == 0 && hawk) { cB = vec3f(0.85, 0.78, 0.66); sp = -(q.y - 0.15); }
    else if (part == 5) { cB = body * 0.5; sp = abs(q.x) - 0.37; }
    else if (part == 3 && hawk) { cA = vec3f(0.62, 0.30, 0.16); }
  } else {
    // a rabbit: hopping (one hop a cycle), nibbling, sitting up, thumping
    let go = smoothstep(0.05, 0.4, spd);
    let s = sin(ph); let c = cos(ph);
    let up = max(s, 0.0) * go * clamp(spd / 3.0, 0.5, 1.4);
    var pitch = 0.3 * c * go;
    var sit = 0.0;
    if (act == 3 || act == 4) { sit = ease; }
    if (part == 14) {               // hind legs: pushed out back as it springs
      let hp = vec3f(0.0, 0.09, 0.09);
      lp = hp + rotX(q - hp, -0.9 * max(c, 0.0) * go + select(0.0, -0.5 * ease * step(0.5, fract(t * 3.0)), act == 2)); ln = nn;
    } else if (part == 13) {        // fore legs: reaching forward in the air
      let hp = vec3f(0.0, 0.14, -0.10);
      lp = hp + rotX(q - hp, 0.8 * up - 0.6 * sit); ln = nn;
    } else if (part == 11 || part == 12) {
      let hn = vec3f(0.0, 0.22, -0.12);
      var hq = q;
      if (part == 12) {             // ears: up, laid back when running
        let eb = vec3f(side * 0.025, 0.28, -0.12);
        hq = eb + rotZ(rotX(q - eb, 0.9 * go * smoothstep(1.5, 4.0, spd) + 0.2 - 0.3 * sit), -side * 0.15 * (1.0 + 0.5 * sin(t * 2.0 + seed * 9.0) * live));
      }
      var nod = 0.0;
      if (act == 1) { nod = 0.7 * ease; }
      lp = hn + rotY(rotX(hq - hn, nod), -lk * 0.6 + select(0.0, 0.7 * sin(t * 1.5 + seed * 9.0) * ease * live, act == 4)); ln = nn;
    }
    // sitting up on the hind legs, about the hind feet
    let hf = vec3f(0.0, 0.0, 0.12);
    lp = hf + rotX(lp - hf, pitch * (1.0 - sit) + 0.95 * sit + select(0.0, -0.25 * ease, act == 1)); ln = rotX(ln, pitch * (1.0 - sit) + 0.95 * sit);
    lp.y += up * 0.12;
    mid = vec3f(0.0, 0.17, 0.0);
    // white in the snow (black ear tips), sandy elsewhere with a white tail
    let coat = select(vec3f(0.60, 0.48, 0.34) * (0.9 + 0.2 * h1), vec3f(0.92, 0.92, 0.94), biome == 2);
    cA = coat;
    if (part == 15) { cA = vec3f(0.94, 0.93, 0.90); }
    else if (part == 12) { cB = select(vec3f(0.75, 0.55, 0.52), vec3f(0.05), biome == 2); sp = select(-q.z - 0.13, q.y - 0.385, biome == 2); }
    else if (part == 11) { cB = vec3f(0.3, 0.2, 0.2); sp = -(q.z + 0.225); }
    else if (part == 10 && biome != 2) { cB = vec3f(0.85, 0.80, 0.72); sp = -(q.y - 0.1); }
  }
  if (part != 4 && part != 5 && part != 3 && part != 12) { lp += ln * frozen * 0.015; }
  // knocked over: onto its side; tumbling about its middle
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (mid.y - 0.07) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);
  var wpos = c0.xyz + toWorld(lp * scale, c0.w);
  let wn = toWorld(ln, c0.w);
  if (heat > 0.02) { wpos.y += heat * 0.06 * scale * max(wn.y, 0.0) * (0.5 + 0.5 * sin(t * 13.0 + hash3(p0) * 40.0)); }
  // (far off a bird is drawn at least a few pixels across, so a flock still shows)
  if (bird) { let grow = max(1.0, dist * F.misc.w * 6.0 / (0.9 * scale)); wpos = c0.xyz + (wpos - c0.xyz) * grow; }
  o.pos = F.viewProj * vec4f(wpos, 1.0);
  o.world = wpos; o.nrm = wn; o.loc = q;
  o.colA = cA; o.colB = cB; o.split = sp;
  o.fx = vec4f(heat, clamp(c3.z, 0.0, 1.0), frozen, clamp(c4.y, 0.0, 1.0));
  o.fx2 = vec4f(clamp(c4.z, 0.0, 1.0), gloss, seed, f32(part));
  o.lu = vec2f(landLit(wpos), 0.6);
  return o;
}
@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  if (v.fx2.w > 10.5 && v.fx2.w < 11.5) {        // a rabbit's eyes
    let e = vec2f(abs(v.loc.x) - 0.042, v.loc.y - 0.245);
    if (dot(e, e) < 0.00018 && v.loc.z > -0.2) { base = vec3f(0.03); }
  }
  return creatureShade(v, base);
}
`
);
var HOUSES = (
  /* wgsl */
  `
${HEAD}
struct HOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) loc : vec3f,                       // where on the house, m, in its own frame (before damage)
  @location(2) @interpolate(flat) info : vec4f,   // style, part, its own number, damage
  @location(3) @interpolate(flat) fx : vec4f,     // soot, burning, ice, snow on the roof
  @location(4) @interpolate(flat) dims : vec4f,   // width, depth, wall height, yaw
  @location(5) lit : f32,
}
fn canon(style : i32) -> vec3f {
  switch (style) {
    case 0: { return vec3f(6.0, 5.0, 3.0); }
    case 1: { return vec3f(6.0, 5.0, 2.4); }
    case 2: { return vec3f(7.0, 5.5, 2.8); }
    case 3: { return vec3f(9.0, 12.0, 4.0); }
    case 4: { return vec3f(1.8, 1.8, 0.8); }
    default: { return vec3f(5.5, 5.5, 1.7); }
  }
}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) a : vec4f,
  @location(2) h0 : vec4f, @location(3) h1 : vec4f, @location(4) h2 : vec4f, @location(5) h3 : vec4f) -> HOut {
  var o : HOut;
  let style = i32(h1.w + 0.5); let own = i32(a.y + 100.5) - 100; let part = i32(a.x + 0.5); let zone = i32(a.z + 0.5);
  let dist = distance(F.cam.xyz, h0.xyz);
  if ((own >= 0 && own != style) || dist > 1500.0) { o.pos = hidden(); return o; }
  let W = max(h1.x, 0.5); let D = max(h1.y, 0.5); let Hw = max(h1.z, 0.3);
  let seed = h2.x; let dmg = clamp(h2.y, 0.0, 1.0);
  let d1 = smoothstep(0.05, 0.6, dmg); let d2 = smoothstep(0.5, 1.0, dmg);
  let cn = canon(style);
  let sx = W / cn.x; let sz = D / cn.y; let sy = Hw / cn.z;
  let rubble = own < 0;
  if (rubble && d2 < 0.01) { o.pos = hidden(); return o; }
  let roof = part == 1 || part == 2 || part == 12;      // (a gable or chimney stretched with the roof is still wall: it breaks)
  if (!rubble && roof && d2 > 0.9) { o.pos = hidden(); return o; }
  var q = vec3f(p0.x * sx, p0.y * sy, p0.z * sz);
  if (zone == 1) { q.y = -h3.z - 0.05; }
  else if (zone == 2) { q.y = Hw + (p0.y - cn.z) * sz; }
  else if (zone == 3) { q.y = Hw + (p0.y - cn.z) * sx; }
  else if (zone == 4) { q.y = p0.y; }
  else if (zone == 7) { q.y = Hw + (p0.y - cn.z); }
  let rnd = hash3(p0 * 3.7 + vec3f(seed * 17.0, select(f32(part), 0.0, part == 5), 0.0));     // (a gable breaks where its wall does)
  if (rubble) {
    // the heap, its planks and posts: as wide as the house, rising as it comes down
    let flip = select(-1.0, 1.0, seed > 0.5);
    q = vec3f(p0.x * W * flip, p0.y, p0.z * D);
    let heap = clamp(min(W, D) * 0.16, 0.4, 1.6) * d2;
    if (zone == 5) { q.y = p0.y * heap; } else if (zone == 6) { q.y = -h3.z - 0.1; } else { q.y = p0.y * Hw * 0.8 * d2; }
  }
  let loc = q;
  if (a.w > 0.5) { q.y += clamp(h3.y, 0.0, 1.0) * 0.14; }       // snow lying on the roof
  if (!rubble) {
    // damaged: the walls lean and crack, the roof sags in the middle; then all of it comes down to stumps
    let fx = clamp(2.0 * loc.x / W, -1.0, 1.0); let fz = clamp(2.0 * loc.z / D, -1.0, 1.0);
    q.x += d1 * (1.0 - d2) * 0.1 * select(-1.0, 1.0, seed > 0.5) * max(q.y, 0.0);
    if (roof) {
      let inner = (1.0 - fx * fx) * (1.0 - 0.6 * fz * fz);
      q.y = mix(q.y, min(q.y, Hw * (0.75 + 0.2 * rnd)), d1 * inner);
      q.y = mix(q.y, min(q.y, 0.4 + 0.8 * rnd), d2);
    } else if (q.y > 0.05) {
      q.y = mix(q.y, min(q.y, (0.12 + 0.6 * rnd) * min(Hw, 2.2)), d2);
    }
  }
  let wpos = h0.xyz + toWorld(q, h0.w);
  o.pos = F.viewProj * vec4f(wpos, 1.0);
  o.world = wpos; o.loc = loc;
  o.info = vec4f(f32(style), f32(part), seed, dmg);
  o.fx = vec4f(clamp(h2.z, 0.0, 1.0), clamp(h2.w, 0.0, 1.0), clamp(h3.x, 0.0, 1.0), clamp(h3.y, 0.0, 1.0));
  o.dims = vec4f(W, D, Hw, h0.w);
  o.lit = landLit(wpos);
  return o;
}
// a window: a dark pane in a frame (u across the wall, y up; centre, half width, sill, top); 1 frame, 2 glass
fn pane(u : f32, y : f32, cu : f32, hw : f32, y0 : f32, y1 : f32) -> f32 {
  let du = abs(u - cu); if (du > hw || y < y0 || y > y1) { return 0.0; }
  if (du > hw - 0.07 || y < y0 + 0.07 || y > y1 - 0.07) { return 1.0; }
  return 2.0;
}
@fragment fn fs(v : HOut) -> @location(0) vec4f {
  // the face's own (flat) normal, toward the eye
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  let toEye = F.cam.xyz - v.world;
  if (dot(n, toEye) < 0.0) { n = -n; }
  let style = i32(v.info.x + 0.5); let part = i32(v.info.y + 0.5); let seed = v.info.z; let dmg = v.info.w;
  let W = v.dims.x; let D = v.dims.y; let Hw = v.dims.z;
  let ln = toLocal(n, v.dims.w);
  let L = v.loc;
  let t = F.cam.w;
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0);
  // which wall: the front (-z, where the door is), back, or a side; u runs across it
  let frontish = abs(ln.z) > abs(ln.x);
  let u = select(L.z, L.x, frontish);
  let front = frontish && ln.z < 0.0;
  let wallish = abs(ln.y) < 0.5;
  var base = vec3f(0.6); var glowAt = 0.0; var gloss = 0.03;
  let doorU = select((h2 - 0.5) * W * 0.25, 0.0, style == 2);     // (the timber house's porch is over the middle)
  var win = 0.0;
  let stone = vec3f(0.47, 0.45, 0.42) * (0.85 + 0.3 * hash1(floor(L.y / 0.22) * 7.0 + floor(u / 0.35 + 0.5 * fract(L.y / 0.44)) * 3.0));
  if (part == 8 || part == 9 || part == 10) {
    // rubble: earth, broken planks, posts; embers glow in it while it burns
    var heap = vec3f(0.34, 0.27, 0.21);
    if (style == 0) { heap = vec3f(0.66, 0.50, 0.36); } else if (style == 4) { heap = vec3f(0.50, 0.48, 0.45); }
    else if (style == 5) { heap = select(vec3f(0.85, 0.82, 0.76), vec3f(0.20, 0.16, 0.14), U.info.x > 0.5 && U.info.x < 1.5); }
    base = heap * (0.8 + 0.4 * hash3(floor(L * 2.5)));
    if (part == 9) { base = select(vec3f(0.42, 0.30, 0.20), vec3f(0.70, 0.54, 0.38), style == 0); }
    if (part == 10) { base = vec3f(0.36, 0.25, 0.16); }
    glowAt = smoothstep(0.55, 0.9, hash3(floor(L * 3.0)));
  } else if (style == 0) {
    // adobe: plaster, mottled, darker low down; small dark windows; a wooden door, beams and awning
    base = vec3f(0.80, 0.62, 0.44) * (0.9 + 0.15 * h1) * (0.93 + 0.07 * sin(L.x * 2.1 + L.y * 1.3) * sin(L.z * 1.7 - L.y * 2.3));
    if (L.y < 0.35) { base *= 0.8; }
    if (part == 3) { base = vec3f(0.40, 0.27, 0.16); }
    else if (part == 0 && wallish) {
      if (front) {
        if (abs(u - doorU) < 0.5 && L.y < 1.95) { base = select(vec3f(0.30, 0.18, 0.10), vec3f(0.22, 0.13, 0.08), abs(u - doorU) > 0.43 || L.y > 1.88); glowAt = 0.6; }
        win = max(pane(u, L.y, -W * 0.3, 0.3, 1.25, 1.85), pane(u, L.y, W * 0.3, 0.3, 1.25, 1.85));
      } else { win = pane(u, L.y, 0.0, 0.28, 1.3, 1.85); }
      win = max(win, pane(u, L.y, 0.0, 0.25, Hw + 0.6, Hw + 1.1));
      if (win > 0.0) { base = select(vec3f(0.36, 0.24, 0.14), vec3f(0.05, 0.04, 0.035), win > 1.5); glowAt = 1.0; }
    }
  } else if (style == 1) {
    // log cabin: logs with dark seams (and a little roundness), a steep shingled roof, a stone chimney
    let f = fract(L.y / 0.27);
    base = vec3f(0.46, 0.31, 0.19) * (0.88 + 0.12 * h1) * (0.78 + 0.22 * sin(f * PI));
    if (f < 0.08) { base = vec3f(0.18, 0.12, 0.08); }
    if (part == 0 && wallish) {
      if (front && abs(u - doorU) < 0.45 && L.y < 1.9) { base = vec3f(0.34, 0.21, 0.12) * (0.85 + 0.15 * step(0.5, fract(u * 4.0))); glowAt = 0.6; }
      win = select(pane(u, L.y, 0.0, 0.35, 0.95, 1.6), max(pane(u, L.y, doorU - 1.3, 0.32, 0.95, 1.6), pane(u, L.y, doorU + 1.3, 0.32, 0.95, 1.6)), front);
      if (win > 0.0) { base = select(vec3f(0.55, 0.45, 0.32), vec3f(0.07, 0.08, 0.10), win > 1.5); glowAt = 1.0; }
    }
    if (part == 4) { base = stone; }
  } else if (style == 2) {
    // timber house: painted boards, a stone footing, white trim, a door, framed windows; shingles
    var paint = vec3f(0.86, 0.84, 0.78);
    let pk = i32(h1 * 3.99);
    if (pk == 1) { paint = vec3f(0.60, 0.68, 0.72); } else if (pk == 2) { paint = vec3f(0.84, 0.74, 0.46); } else if (pk == 3) { paint = vec3f(0.62, 0.30, 0.22); }
    base = paint * (0.9 + 0.1 * step(0.08, fract(L.y / 0.2)));
    if (part == 0 && wallish) {
      if (L.y < 0.35) { base = stone; }
      if (abs(u) > select(D, W, frontish) * 0.5 - 0.14) { base = vec3f(0.92, 0.91, 0.88); }
      if (front && abs(u - doorU) < 0.5 && L.y < 2.0) { base = select(vec3f(0.48, 0.22, 0.12), vec3f(0.92, 0.91, 0.88), abs(u - doorU) > 0.42 || L.y > 1.92); glowAt = 0.6; }
      win = select(pane(u, L.y, 0.0, 0.42, 1.0, 1.85), max(pane(u, L.y, doorU - W * 0.3, 0.42, 1.0, 1.85), pane(u, L.y, doorU + W * 0.3, 0.42, 1.0, 1.85)), frontish);
      if (win > 1.5 && (abs(u - round(u * 2.0) * 0.5) < 0.0 || abs(L.y - 1.43) < 0.03)) { win = 1.0; }
      if (win > 0.0) { base = select(vec3f(0.92, 0.91, 0.88), vec3f(0.10, 0.13, 0.17), win > 1.5); gloss = select(0.03, 0.5, win > 1.5); glowAt = 1.0; }
    }
    if (part == 5) { base = paint; win = pane(u, L.y, 0.0, 0.3, Hw + 0.5, Hw + 1.05); if (win > 0.0) { base = select(vec3f(0.92, 0.91, 0.88), vec3f(0.1, 0.12, 0.16), win > 1.5); glowAt = 1.0; } }
    if (part == 4) { base = vec3f(0.55, 0.26, 0.18) * (0.85 + 0.15 * step(0.12, fract(L.y / 0.18))); }
    if (part == 3) { base = vec3f(0.42, 0.28, 0.17); }
  } else if (style == 3) {
    // barn: red (or brown) upright boards, white trim, big doors with crossed braces, a loft door; dark roof
    let red = select(vec3f(0.62, 0.17, 0.12), vec3f(0.42, 0.27, 0.16), h1 > 0.7);
    base = red * (0.88 + 0.12 * step(0.06, fract(u / 0.3)));
    let white = vec3f(0.92, 0.90, 0.86);
    if ((part == 0 || part == 5) && wallish) {
      if (abs(u) > select(D, W, frontish) * 0.5 - 0.2) { base = white; }
      if (frontish) {
        let dw = W * 0.2; let dh = min(Hw * 0.78, 3.4);
        let du = abs(u); let ry = L.y;
        if (du < dw && ry < dh) {
          let x = du / dw; let y = ry / dh;
          let brace = min(abs(fract(x * 0.5 + 0.0) * 2.0 - y), abs(1.0 - fract(x * 0.5) * 2.0 - y));
          base = select(red * 0.85, white, du > dw - 0.15 || ry > dh - 0.15 || du < 0.05 || brace < 0.06);
          glowAt = 0.7;
        }
        let ly = Hw + 0.4;
        if (du < 0.75 && ry > ly && ry < ly + 1.5) { base = select(red * 0.7, white, du > 0.62 || ry < ly + 0.13 || ry > ly + 1.37); glowAt = 0.8; }
      }
    }
    if (part == 1 || part == 2) { base = select(vec3f(0.28, 0.29, 0.30), vec3f(0.36, 0.24, 0.18), h2 > 0.6); }
    if (part == 12) { base = white; }
  } else if (style == 4) {
    // well: a ring of stones, dark water, wooden posts and a little roof
    base = stone;
    if (part == 7) { base = vec3f(0.04, 0.08, 0.10); gloss = 0.8; }
    if (part == 3) { base = vec3f(0.40, 0.27, 0.16); }
  } else {
    // tent or yurt: felt (white in the snow, dark goat hair in the desert, canvas elsewhere), a bright band, ropes
    let place = i32(U.info.x + 0.5);
    var felt = vec3f(0.82, 0.78, 0.66);
    if (place == 2) { felt = vec3f(0.88, 0.86, 0.80); } else if (place == 1) { felt = vec3f(0.22, 0.17, 0.14) * (1.0 + 0.25 * step(0.5, fract(L.y * 2.2))); }
    base = felt;
    let band = select(vec3f(0.62, 0.12, 0.10), vec3f(0.12, 0.22, 0.50), h1 > 0.5);
    if (part == 0 && abs(L.y - Hw * 0.55) < 0.14) { base = band; }
    if (part == 0 && (abs(L.y - Hw * 0.2) < 0.025 || abs(L.y - Hw * 0.85) < 0.025)) { base = felt * 0.45; }
    if (part == 1 && fract(atan2(L.z, L.x) * 1.273) < 0.06) { base = felt * 0.55; }
    if (part == 6) { base = vec3f(0.75, 0.28, 0.10) * (0.9 + 0.1 * step(0.5, fract(L.y * 5.0))); glowAt = 0.6; }
    if (part == 12) { base = vec3f(0.42, 0.28, 0.17); }
  }
  // roofs: rows of shingles or boards
  if ((part == 1 || part == 2) && style != 0 && style != 5 && style != 4) {
    var rc = vec3f(0.34, 0.22, 0.17);
    if (style == 1) { rc = vec3f(0.30, 0.25, 0.21); } else if (style == 2 && h2 > 0.5) { rc = vec3f(0.33, 0.33, 0.35); }
    if (style != 3) { base = rc * (0.85 + 0.15 * step(0.12, fract(L.y / 0.2))); }
    if (part == 2) { base *= 0.7; }
  }
  if (style == 4 && part == 1) { base = vec3f(0.38, 0.27, 0.18) * (0.85 + 0.15 * step(0.12, fract(L.y / 0.15))); }
  // cracks in a damaged wall
  let d1 = smoothstep(0.05, 0.6, dmg);
  if (d1 > 0.0 && part != 8 && part != 9 && part != 10) {
    let cr = abs(sin(u * 2.3 + sin(L.y * 3.1 + seed * 20.0) * 1.4 + seed * 9.0));
    if (cr < 0.05 * d1 && fract(L.y * 0.7 + u * 0.13) < 0.7) { base *= 0.2; }
  }
  // soot (and a burning roof blackens), ice, snow on the roof
  let roofish = part == 1 || part == 2 || part == 12;
  let soot = clamp(v.fx.x + select(0.0, v.fx.y * 0.7, roofish), 0.0, 1.0);
  base = mix(base, base * vec3f(0.45, 0.33, 0.24), smoothstep(0.0, 0.5, soot));
  base = mix(base, vec3f(0.035, 0.03, 0.028), smoothstep(0.35, 1.0, soot) * 0.9);
  base = mix(base, vec3f(0.72, 0.85, 0.97), v.fx.z * 0.7); gloss += v.fx.z * 0.9;
  let snowy = v.fx.w * smoothstep(0.3, 0.6, n.y) * select(0.0, 1.0, roofish || (style == 0 && part != 8));
  base = mix(base, vec3f(0.92, 0.94, 0.97), clamp(snowy * (1.2 - 0.4 * hash3(floor(v.world * 2.0))), 0.0, 1.0));
  // burning: the windows and door glow orange and flicker; a heap's embers glow
  let fl = 0.6 + 0.4 * sin(t * 17.0 + seed * 30.0 + L.x * 2.0) * sin(t * 6.3 + L.y * 3.0);
  let glow = v.fx.y * glowAt * fl * vec3f(3.0, 1.1, 0.22);
  return vec4f(shadeLit(base, n, v.world, v.lit, gloss, glow), 1.0);
}
`
);
var SHOTS = (
  /* wgsl */
  `
${HEAD}
struct SOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) @interpolate(flat) col : vec4f,    // colour; w: 1 a flame (it glows, unlit)
  @location(3) @interpolate(flat) vis : f32,
}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f, @location(3) s0 : vec4f, @location(4) s1 : vec4f) -> SOut {
  var o : SOut;
  let part = i32(pw.x + 0.5); let kind = i32(s0.w + 0.5);
  let dist = distance(F.cam.xyz, s0.xyz);
  var show = s1.w >= 0.05 && dist < 400.0;
  if (kind == 2) { show = show && part == 3; } else { show = show && part != 3 && (part != 2 || kind != 1) && (part != 4 || kind == 3); }
  if (!show) { o.pos = hidden(); return o; }
  let spear = kind == 1;
  let px = dist * F.misc.w;
  var q = p0;
  var col = vec4f(0.55, 0.42, 0.28, 0.0);
  if (part == 3) {
    // a stone, turning as it goes (its turn follows where it is, so it stops when it lands)
    let spin = s0.x * 2.1 + s0.z * 1.7 + s0.y * 2.9;
    q = rotY(rotX(q, spin), spin * 0.7) * max(0.09, px * 1.5);
    col = vec4f(0.47, 0.44, 0.41, 0.0);
  } else {
    let len = select(1.0, 2.6, spear);
    let r = max(select(0.008, 0.022, spear), px * 0.9);
    q = vec3f(q.x * r, q.y * len, q.z * r);
    if (part == 1) { col = select(vec4f(0.26, 0.25, 0.24, 0.0), vec4f(0.42, 0.42, 0.44, 0.0), spear); }
    else if (part == 2) { col = vec4f(0.85, 0.22, 0.15, 0.0); q = vec3f(p0.x * max(0.008, px * 0.9), p0.y, p0.z * max(0.008, px * 0.9)); }
    else if (part == 4) {
      let fl = 0.8 + 0.3 * sin(F.cam.w * 23.0 + s0.x * 9.0);
      q = vec3f(p0.x, p0.y - 0.42, p0.z) * max(0.05, px * 2.0) * fl + vec3f(0.0, 0.40, 0.0);
      col = vec4f(3.0, 1.3, 0.3, 1.0);
    }
    if (spear && part == 0) { col = vec4f(0.45, 0.32, 0.20, 0.0); }
  }
  let Y = normalize(s1.xyz + vec3f(0.0, 1e-5, 0.0));
  let up = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(Y.y) > 0.95);
  let X = normalize(cross(Y, up)); let Z = cross(X, Y);
  let wpos = s0.xyz + X * q.x + Y * q.y + Z * q.z;
  o.pos = F.viewProj * vec4f(wpos, 1.0);
  o.world = wpos; o.nrm = X * n0.x + Y * n0.y + Z * n0.z;
  o.col = col; o.vis = s1.w;
  return o;
}
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  // fading out: fewer and fewer of its pixels are drawn
  if (v.vis < 0.999 && fract(sin(dot(floor(v.pos.xy), vec2f(12.9898, 78.233))) * 43758.5453) > v.vis) { discard; }
  if (v.col.w > 0.5) { return vec4f(v.col.rgb, 1.0); }
  return vec4f(shadeLit(v.col.rgb, normalize(v.nrm), v.world, landLit(v.world), 0.1, vec3f(0.0)), 1.0);
}
`
);
var SHADOWS = (
  /* wgsl */
  `
${HEAD}
struct BOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) @interpolate(flat) k : vec2f }
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) s0 : vec4f, @location(1) s1 : vec4f) -> BOut {
  var o : BOut;
  let qd = vid / 6u; let cr = vid % 6u;
  var off = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u));
  let ij = vec2u(qd % 3u, qd / 3u) + off[cr];
  let uv = vec2f(ij) / 3.0 * 2.0 - 1.0;
  let lx = uv.x * s1.y; let lz = uv.y * s1.x;
  let c = cos(s0.w); let s = sin(s0.w);
  let xz = vec2f(s0.x + c * lx - s * lz, s0.y + s * lx + c * lz);
  let gy = fieldBilinear(tH, xz).x;
  o.pos = F.viewProj * vec4f(xz.x, gy + 0.04, xz.y, 1.0);
  o.pos.z *= 1.004;            // (a little toward the eye, so the land's own triangles do not cut it)
  o.uv = uv; o.k = s1.zw;
  return o;
}
@fragment fn fs(v : BOut) -> @location(0) vec4f {
  var r = length(v.uv);
  if (v.k.y > 0.5) { let a = abs(v.uv); r = pow(pow(a.x, 4.0) + pow(a.y, 4.0), 0.25); }
  let k = 1.0 - smoothstep(select(0.15, 0.55, v.k.y > 0.5), 1.0, r);
  let a = v.k.x * k * k;
  return vec4f(0.0, 0.0, 0.0, a);
}
`
);
var MARKS = (
  /* wgsl */
  `
${HEAD}
struct MOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) @interpolate(flat) k : vec4f }
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) m0 : vec4f, @location(1) m1 : vec4f) -> MOut {
  var o : MOut;
  let card = vid / 6u; let cr = vid % 6u;
  let kind = i32(m1.x + 0.5);
  if (kind != 4 && card > 0u) { o.pos = hidden(); return o; }
  var off = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let uv = off[cr];
  var centre = m0.xyz; var sz = m0.w;
  if (kind == 4) {
    let ang = F.cam.w * 3.2 + f32(card) * 2.094 + m1.z * 6.28;
    centre += vec3f(cos(ang) * m1.w, 0.06 * sin(ang * 2.0), sin(ang) * m1.w);
    sz *= 0.42;
  }
  let p = centre + (F.camRight.xyz * uv.x + F.camUp.xyz * uv.y) * sz * 0.5;
  o.pos = F.viewProj * vec4f(p, 1.0);
  o.pos.z *= 1.002;
  o.uv = uv * vec2f(1.0, 1.0); o.k = vec4f(f32(kind), m1.y, 0.0, 0.0);
  return o;
}
fn seg(p : vec2f, a : vec2f, b : vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
fn star5(p0 : vec2f, r : f32, rf : f32) -> f32 {
  let k1 = vec2f(0.809016994375, -0.587785252292); let k2 = vec2f(-k1.x, k1.y);
  var p = vec2f(abs(p0.x), p0.y);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x); p.y -= r;
  let ba = rf * vec2f(-k1.y, k1.x) - vec2f(0.0, 1.0);
  let h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
@fragment fn fs(v : MOut) -> @location(0) vec4f {
  let kind = i32(v.k.x + 0.5); let p = v.uv;
  var d = 1.0; var col = vec3f(1.0);
  if (kind == 1) {
    // "?": a hook round to the right and down to the middle, and a dot
    let c = vec2f(0.0, 0.36); let q = p - c; let r = 0.30;
    let ang = atan2(q.y, q.x);
    var dh = abs(length(q) - r);
    if (ang < -0.9 && ang > -2.9) { dh = 1.0; }
    let e = c + r * vec2f(cos(-0.9), sin(-0.9));
    dh = min(dh, min(length(q - r * vec2f(cos(-2.9), sin(-2.9))), seg(p, e, vec2f(0.0, -0.18))));
    d = min(dh - 0.115, length(p - vec2f(0.0, -0.56)) - 0.14);
    col = vec3f(2.2, 1.75, 0.25);
  } else if (kind == 2 || kind == 3) {
    // "!": a bar and a dot
    d = min(seg(p, vec2f(0.0, -0.12), vec2f(0.0, 0.66)) - mix(0.10, 0.16, clamp((p.y + 0.12) / 0.78, 0.0, 1.0)), length(p - vec2f(0.0, -0.56)) - 0.15);
    col = select(vec3f(2.4, 2.4, 2.3), vec3f(2.6, 0.35, 0.22), kind == 3);
  } else {
    d = star5(p * 1.1, 0.75, 0.45) / 1.1;
    col = vec3f(2.4, 2.1, 0.6);
  }
  let w = max(fwidth(d), 0.02);
  let fill = 1.0 - smoothstep(-w, w, d);
  let rim = 1.0 - smoothstep(0.1 - w, 0.1 + w, d);
  let a = rim * clamp(v.k.y, 0.0, 1.0);
  let c = mix(vec3f(0.06, 0.05, 0.05), col, fill / max(rim, 0.001));
  return vec4f(c * a, a);
}
`
);

// src/gpu/folk.js
var MAX_CREATURES = 256;
var CREATURE_FLOATS = 24;
var MAX_HOUSES = 96;
var HOUSE_FLOATS = 16;
var MAX_SHOTS = 64;
var SHOT_FLOATS = 8;
var C = (r, g, b) => [r, g, b];
var SHARED = [C(0.42, 0.3, 0.18), C(0.25, 0.22, 0.18), C(0.5, 0.5, 0.5)];
var PEOPLE_PALETTE = {
  prairie: [
    C(0.3, 0.4, 0.62),
    C(0.62, 0.18, 0.14),
    C(0.86, 0.84, 0.78),
    C(0.48, 0.32, 0.2),
    C(0.3, 0.42, 0.26),
    C(0.74, 0.56, 0.22),
    C(0.2, 0.25, 0.4),
    C(0.36, 0.25, 0.16),
    C(0.54, 0.47, 0.34),
    C(0.22, 0.21, 0.2),
    C(0.34, 0.44, 0.66),
    C(0.62, 0.22, 0.2),
    C(0.36, 0.48, 0.32),
    C(0.52, 0.36, 0.24),
    C(0.38, 0.27, 0.18),
    C(0.13, 0.12, 0.11),
    C(0.46, 0.43, 0.4),
    C(0.9, 0.88, 0.82),
    C(0.9, 0.7, 0.56),
    C(0.55, 0.37, 0.26),
    C(0.3, 0.2, 0.12),
    C(0.12, 0.09, 0.07),
    C(0.72, 0.54, 0.28),
    C(0.52, 0.26, 0.12),
    C(0.72, 0.16, 0.12),
    C(0.2, 0.3, 0.62),
    C(0.82, 0.66, 0.2),
    C(0.24, 0.46, 0.26),
    ...SHARED,
    C(0.26, 0.38, 0.2),
    C(0.22, 0.32, 0.18),
    C(0.24, 0.16, 0.1),
    C(0.46, 0.31, 0.18),
    C(0.5, 0.36, 0.22),
    C(0.4, 0.41, 0.44),
    C(0.44, 0.27, 0.14),
    C(0.88, 0.76, 0.44),
    C(0.58, 0.47, 0.36)
  ],
  desert: [
    C(0.92, 0.9, 0.84),
    C(0.18, 0.22, 0.5),
    C(0.82, 0.71, 0.52),
    C(0.52, 0.64, 0.8),
    C(0.68, 0.36, 0.22),
    C(0.88, 0.82, 0.68),
    C(0.82, 0.77, 0.66),
    C(0.62, 0.52, 0.4),
    C(0.86, 0.82, 0.74),
    C(0.4, 0.34, 0.28),
    C(0.92, 0.9, 0.84),
    C(0.18, 0.22, 0.5),
    C(0.82, 0.71, 0.52),
    C(0.68, 0.36, 0.22),
    C(0.94, 0.92, 0.88),
    C(0.16, 0.2, 0.48),
    C(0.8, 0.7, 0.5),
    C(0.74, 0.26, 0.2),
    C(0.74, 0.53, 0.37),
    C(0.4, 0.26, 0.17),
    C(0.12, 0.09, 0.07),
    C(0.2, 0.14, 0.1),
    C(0.08, 0.07, 0.06),
    C(0.3, 0.2, 0.12),
    C(0.18, 0.24, 0.56),
    C(0.74, 0.22, 0.16),
    C(0.86, 0.66, 0.24),
    C(0.2, 0.44, 0.44),
    C(0.18, 0.22, 0.5),
    C(0.8, 0.74, 0.6),
    C(0.5, 0.5, 0.5),
    C(0.8, 0.68, 0.48),
    C(0.72, 0.62, 0.45),
    C(0.3, 0.2, 0.12),
    C(0.52, 0.35, 0.2),
    C(0.52, 0.38, 0.24),
    C(0.42, 0.42, 0.44),
    C(0.46, 0.28, 0.14),
    C(0.86, 0.74, 0.44),
    C(0.66, 0.54, 0.4)
  ],
  snow: [
    C(0.32, 0.23, 0.16),
    C(0.24, 0.24, 0.26),
    C(0.48, 0.15, 0.12),
    C(0.17, 0.21, 0.34),
    C(0.58, 0.44, 0.29),
    C(0.21, 0.3, 0.23),
    C(0.2, 0.18, 0.16),
    C(0.3, 0.23, 0.16),
    C(0.16, 0.16, 0.18),
    C(0.34, 0.29, 0.24),
    C(0.32, 0.23, 0.16),
    C(0.48, 0.15, 0.12),
    C(0.17, 0.21, 0.34),
    C(0.58, 0.44, 0.29),
    C(0.3, 0.22, 0.16),
    C(0.2, 0.2, 0.22),
    C(0.5, 0.38, 0.26),
    C(0.88, 0.86, 0.82),
    C(0.92, 0.76, 0.64),
    C(0.7, 0.52, 0.4),
    C(0.32, 0.22, 0.14),
    C(0.14, 0.11, 0.09),
    C(0.76, 0.62, 0.38),
    C(0.58, 0.3, 0.14),
    C(0.74, 0.14, 0.12),
    C(0.18, 0.32, 0.68),
    C(0.64, 0.1, 0.14),
    C(0.22, 0.42, 0.72),
    C(0.38, 0.31, 0.26),
    C(0.22, 0.2, 0.18),
    C(0.5, 0.5, 0.5),
    C(0.42, 0.35, 0.27),
    C(0.54, 0.45, 0.34),
    C(0.18, 0.13, 0.1),
    C(0.42, 0.3, 0.2),
    C(0.48, 0.35, 0.22),
    C(0.42, 0.43, 0.46),
    C(0.42, 0.26, 0.14),
    C(0.86, 0.74, 0.44),
    C(0.8, 0.74, 0.64)
  ]
};
var ANIMALS = {
  10: {
    // deer
    body: [1.15, 0.44, 0.36, 0.92],
    chest: [-0.28, 0.03, 1.08, 0.6],
    neck: [-0.48, 0.1, 0.5, 0.08],
    neckA: [0.5, 0.3, 0.06, 0],
    head: [0.34, 0.085, 0.5, 0.55],
    legs: [-0.4, 0.42, 0.1, 0.045],
    legs2: [-0.05, 0, 0.25, 0],
    tail: [0.15, 0.04, 0.45, 0.75],
    ears: [0.15, 0.085, 0.75, 0.3],
    horns: [1, 0.55, 0, 0],
    misc: [0, 0, 0, 1],
    coat: { all: [0.56, 0.4, 0.26] },
    trot: 2.2,
    second: [0.9, 0.86, 0.78],
    pattern: 1,
    dark: [0.12, 0.1, 0.08],
    hump: 0
  },
  11: {
    // wolf, jackal, coyote
    body: [0.95, 0.34, 0.26, 0.62],
    chest: [-0.24, 0.03, 1.18, 0.5],
    neck: [-0.38, 0.06, 0.26, 0.1],
    neckA: [0.95, 1.25, 0.08, 0],
    head: [0.3, 0.085, 0.42, 0.05],
    legs: [-0.32, 0.33, 0.08, 0.04],
    legs2: [-0.02, 0, 0.3, 0],
    tail: [0.42, 0.05, 0.85, 1.05],
    ears: [0.11, 0.065, 0.25, 0.1],
    horns: [0, 0, 0, 0],
    misc: [1, 0, 0, 0],
    coat: { snow: [0.56, 0.56, 0.56], desert: [0.74, 0.56, 0.34], prairie: [0.62, 0.5, 0.36] },
    trot: 2.5,
    second: { snow: [0.86, 0.85, 0.83], desert: [0.9, 0.82, 0.66], prairie: [0.86, 0.79, 0.66] },
    pattern: 1,
    dark: [0.1, 0.09, 0.08],
    hump: 0
  },
  12: {
    // goat
    body: [0.85, 0.4, 0.3, 0.55],
    chest: [-0.2, 0.02, 1.05, 0.45],
    neck: [-0.36, 0.08, 0.28, 0.07],
    neckA: [0.55, 0.45, 0.055, 0],
    head: [0.25, 0.075, 0.55, 0.75],
    legs: [-0.28, 0.3, 0.08, 0.04],
    legs2: [-0.02, 0, 0.25, 0],
    tail: [0.1, 0.03, -0.4, 0.1],
    ears: [0.1, 0.05, 1.15, 0.2],
    horns: [2, 0.3, 0, 0],
    misc: [0, 1, 0, 0],
    coat: { snow: [0.93, 0.92, 0.88], desert: [0.52, 0.36, 0.22], prairie: [0.62, 0.48, 0.34] },
    trot: 2,
    second: { snow: [0.93, 0.92, 0.88], desert: [0.84, 0.75, 0.6], prairie: [0.9, 0.88, 0.84] },
    pattern: { snow: 0, desert: 1, prairie: 1 },
    dark: { snow: [0.07, 0.07, 0.07], desert: [0.15, 0.1, 0.08], prairie: [0.15, 0.12, 0.1] },
    hump: 0,
    hornLen: { snow: 0.26, desert: 0.46, prairie: 0.32 }
  },
  13: {
    // camel
    body: [1.6, 0.66, 0.56, 1.55],
    chest: [-0.42, 0, 1, 0.6],
    neck: [-0.72, -0.05, 1, 0.12],
    neckA: [2.05, 0.1, 0.085, 0],
    head: [0.46, 0.11, 0.62, 0.05],
    legs: [-0.52, 0.55, 0.17, 0.075],
    legs2: [-0.05, 0, 0.15, 0],
    tail: [0.5, 0.03, 1.2, 1.4],
    ears: [0.07, 0.05, 0.6, 0.4],
    horns: [0, 0, 0, 0],
    misc: [0.3, 0, 0, 0],
    coat: { all: [0.78, 0.62, 0.42] },
    trot: 2.6,
    second: [0.7, 0.55, 0.37],
    pattern: 0,
    dark: [0.32, 0.24, 0.16],
    hump: 0.5
  },
  14: {
    // bison
    body: [1.8, 0.95, 0.8, 1.05],
    chest: [-0.45, 0.12, 1.25, 0.9],
    neck: [-0.85, -0.05, 0.3, 0.28],
    neckA: [1.85, 2.05, 0.24, 0],
    head: [0.55, 0.25, 0.75, 1],
    legs: [-0.55, 0.62, 0.2, 0.085],
    legs2: [-0.15, -0.05, 0.2, 0],
    tail: [0.5, 0.04, 1.3, 1.45],
    ears: [0.1, 0.07, 1.3, 0.3],
    horns: [3, 0.38, 0, 0],
    misc: [0.8, 1, 0, 0],
    coat: { all: [0.38, 0.25, 0.15] },
    trot: 2.8,
    second: [0.17, 0.12, 0.08],
    pattern: 2,
    dark: [0.07, 0.06, 0.05],
    hump: 0.35
  },
  15: {
    // horse
    body: [1.55, 0.62, 0.48, 1.18],
    chest: [-0.38, 0.03, 1.05, 0.7],
    neck: [-0.66, 0.12, 0.78, 0.13],
    neckA: [0.6, 0.8, 0.09, 0.14],
    head: [0.58, 0.11, 0.62, 1.1],
    legs: [-0.52, 0.55, 0.14, 0.06],
    legs2: [-0.05, 0.02, 0.18, 0],
    tail: [0.78, 0.06, 0.8, 1.4],
    ears: [0.13, 0.06, 0.2, 0.1],
    horns: [0, 0, 0, 0],
    misc: [0.7, 0, 0, 1],
    coat: { all: [0.42, 0.21, 0.1] },
    trot: 3.5,
    second: [0.9, 0.9, 0.88],
    pattern: 0,
    dark: [0.05, 0.04, 0.04],
    hump: 0
  },
  17: {
    // bear
    body: [1.3, 0.8, 0.7, 0.84],
    chest: [-0.3, 0.08, 1.14, 0.75],
    neck: [-0.58, 0.06, 0.24, 0.24],
    neckA: [1.2, 1.45, 0.19, 0],
    head: [0.4, 0.19, 0.5, 0.25],
    legs: [-0.4, 0.42, 0.19, 0.105],
    legs2: [-0.1, -0.04, 0.08, 0],
    tail: [0.08, 0.05, 0.9, 1],
    ears: [0.085, 0.1, 0.65, 0],
    horns: [0, 0, 0, 0],
    misc: [0, 0, 0, 0],
    coat: { all: [0.36, 0.24, 0.15], desert: [0.46, 0.33, 0.21] },
    trot: 2.5,
    second: [0.36, 0.24, 0.15],
    pattern: 0,
    dark: [0.1, 0.08, 0.06],
    hump: 0.12
  },
  19: {
    // sheep
    body: [0.95, 0.56, 0.5, 0.62],
    chest: [-0.22, 0.02, 1, 0.5],
    neck: [-0.42, 0.08, 0.18, 0.1],
    neckA: [1, 0.9, 0.08, 0],
    head: [0.25, 0.08, 0.6, 0.6],
    legs: [-0.3, 0.32, 0.1, 0.035],
    legs2: [-0.12, -0.1, 0.2, 0],
    tail: [0.12, 0.05, 1.3, 1.4],
    ears: [0.08, 0.045, 1.4, 0.2],
    horns: [4, 0.22, 0, 0],
    misc: [0, 0, 1, 0],
    coat: { all: [0.9, 0.87, 0.78] },
    trot: 1.8,
    second: [0.12, 0.11, 0.1],
    pattern: 4,
    dark: [0.1, 0.09, 0.08],
    hump: 0
  }
};
var PLACES2 = ["prairie", "desert", "snow"];
var byPlace = (v, place) => Array.isArray(v) || typeof v !== "object" ? v : v[place] ?? v.all ?? v.prairie;
function animalTable(place) {
  const t = new Float32Array(160 * 4);
  for (const k in ANIMALS) {
    const a = ANIMALS[k], o = (k - 10) * 64;
    const rows = [
      a.body,
      a.chest,
      a.neck,
      a.neckA,
      a.head,
      a.legs,
      a.legs2,
      a.tail,
      a.ears,
      [a.horns[0], a.hornLen ? byPlace(a.hornLen, place) : a.horns[1], 0, 0],
      [...byPlace(a.coat, place), a.trot],
      [...byPlace(a.second, place), byPlace(a.pattern, place)],
      [...byPlace(a.dark, place), a.hump],
      a.misc
    ];
    rows.forEach((r, i) => t.set(r, o + i * 4));
  }
  return t;
}
var rotXv = (v, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
};
function neckLine(a0, a1, L2) {
  const k = a1 - a0;
  if (Math.abs(k) < 0.01) return [0, Math.cos(a0) * L2, -Math.sin(a0) * L2];
  return [0, (Math.sin(a1) - Math.sin(a0)) / k * L2, (Math.cos(a1) - Math.cos(a0)) / k * L2];
}
function animalHead(kind) {
  const a = ANIMALS[kind];
  if (!a) return [0.3, -0.2];
  const B = a.body, N2 = a.neck, NA = a.neckA, H = a.head;
  const tip = neckLine(NA[0], NA[1], N2[2]);
  const hs = [2 * H[1], 2 * H[1], H[0]];
  const back = rotXv([0, -0.15 * hs[1], -0.32 * hs[2]], -H[3]);
  return [B[3] + N2[1] + tip[1] + back[1], N2[0] + tip[2] + back[2]];
}
function folkPhaseRate(kind, speed, scale = 1) {
  if (speed <= 0) return 0;
  let L2;
  if (kind >= 0 && kind <= 3) L2 = (1.05 + 0.42 * Math.min(speed / scale, 7)) * scale;
  else if (kind === 18) return 2 * Math.PI * 3.2;
  else if (kind === 16) L2 = (0.25 + 0.18 * speed) * scale;
  else {
    const a = ANIMALS[kind];
    const leg = a ? a.body[3] + a.legs2[0] : 0.8;
    L2 = (leg * 1.9 + 0.22 * speed) * scale;
  }
  return 2 * Math.PI * speed / L2;
}
var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
var mul2 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function mesh() {
  const v = [], idx = [];
  const m = {
    v,
    idx,
    vert(p, nr, part, w = 0) {
      const n = norm(nr);
      v.push(p[0], p[1], p[2], n[0], n[1], n[2], part, w);
      return v.length / 8 - 1;
    },
    // (wound so that it faces the way its normals point)
    tri(a, b, c) {
      const P = (i) => [v[i * 8], v[i * 8 + 1], v[i * 8 + 2]], N2 = (i) => [v[i * 8 + 3], v[i * 8 + 4], v[i * 8 + 5]];
      const cr = cross(sub(P(b), P(a)), sub(P(c), P(a)));
      if (dot(cr, add(add(N2(a), N2(b)), N2(c))) < 0) idx.push(a, c, b);
      else idx.push(a, b, c);
    },
    // a flat face (both sides when two)
    face(pts, nr, part, w = 0, twoSided = false) {
      const ids = pts.map((p) => m.vert(p, nr, part, w));
      for (let i = 1; i < ids.length - 1; i++) m.tri(ids[0], ids[i], ids[i + 1]);
      if (twoSided) {
        const back = pts.map((p) => m.vert(p, mul2(nr, -1), part, w));
        for (let i = 1; i < back.length - 1; i++) m.tri(back[0], back[i], back[i + 1]);
      }
    }
  };
  return m;
}
function tube(m, part, pts, seg, { ref = null, phase = 0 } = {}) {
  const n = pts.length;
  const dir = norm(sub(pts[n - 1].p, pts[0].p));
  const R = ref || (Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]);
  const rr = (q) => Array.isArray(q.r) ? (q.r[0] + q.r[1]) / 2 : q.r;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const { p, r, w = 0 } = pts[i];
    const pa = pts[Math.max(i - 1, 0)], pb = pts[Math.min(i + 1, n - 1)];
    const t = norm(sub(pb.p, pa.p));
    const ru = Array.isArray(r) ? r[0] : r, rv = Array.isArray(r) ? r[1] : r;
    if (ru <= 0) {
      rings.push(m.vert(p, i === 0 ? mul2(t, -1) : t, part, w));
      continue;
    }
    const slope = (rr(pb) - rr(pa)) / (Math.hypot(...sub(pb.p, pa.p)) || 1);
    const U = norm(sub(R, mul2(t, dot(R, t)))), V = cross(U, t);
    const ring = [];
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 2 * Math.PI + phase, c = Math.cos(a), s = Math.sin(a);
      const pos = add(p, add(mul2(U, c * ru), mul2(V, s * rv)));
      const nr = add(norm(add(mul2(U, c / ru), mul2(V, s / rv))), mul2(t, -slope));
      ring.push(m.vert(pos, nr, part, w));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    if (typeof A === "number" && typeof B === "number") continue;
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      if (typeof A === "number") m.tri(A, B[k], B[k1]);
      else if (typeof B === "number") m.tri(A[k], A[k1], B);
      else {
        m.tri(A[k], A[k1], B[k]);
        m.tri(A[k1], B[k1], B[k]);
      }
    }
  }
}
function blob(m, part, c, r, seg, rings, { axis = "y", w = 0, phase = 0, squash = null } = {}) {
  const first = m.v.length / 8;
  const pts = [];
  for (let j = 0; j <= rings + 1; j++) {
    const th = Math.PI * j / (rings + 1), al = -Math.cos(th), rad = Math.sin(th) * (squash ? squash(al) : 1);
    if (axis === "y") pts.push({ p: [c[0], c[1] + al * r[1], c[2]], r: rad < 1e-6 ? 0 : [r[0] * rad, r[2] * rad], w });
    else pts.push({ p: [c[0], c[1], c[2] + al * r[2]], r: rad < 1e-6 ? 0 : [r[0] * rad, r[1] * rad], w });
  }
  tube(m, part, pts, seg, { phase });
  for (let i = first; i < m.v.length / 8; i++) {
    const d = [m.v[i * 8] - c[0], m.v[i * 8 + 1] - c[1], m.v[i * 8 + 2] - c[2]];
    const n = norm([d[0] / (r[0] * r[0]), d[1] / (r[1] * r[1]), d[2] / (r[2] * r[2])]);
    m.v[i * 8 + 3] = n[0];
    m.v[i * 8 + 4] = n[1];
    m.v[i * 8 + 5] = n[2];
  }
}
function octa(m, part, c, r, w = 0, jitter = 0, seed = 1) {
  let s = seed;
  const rnd3 = () => {
    s = s * 16807 % 2147483647;
    return s / 2147483647;
  };
  const P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => add(c, mul2(d, r * (1 - jitter + 2 * jitter * rnd3()))));
  const F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  for (const f of F) {
    const a = P[f[0]], b = P[f[1]], d = P[f[2]];
    const nr = norm(sub(add(add(a, b), d), mul2(c, 3)));
    m.tri(m.vert(a, nr, part, w), m.vert(b, nr, part, w), m.vert(d, nr, part, w));
  }
}
function buildPeople() {
  const m = mesh();
  tube(m, 0, [
    { p: [0, 0.8, 0], r: 0 },
    { p: [0, 0.88, 0], r: [0.165, 0.105] },
    { p: [0, 1.06, 5e-3], r: [0.15, 0.095] },
    { p: [0, 1.3, 0], r: [0.19, 0.112] },
    { p: [0, 1.44, 5e-3], r: [0.172, 0.096] },
    { p: [0, 1.53, 0], r: [0.058, 0.055] }
  ], 6, { phase: Math.PI / 6 });
  blob(m, 1, [0, 1.615, 5e-3], [0.102, 0.118, 0.112], 6, 3, { phase: Math.PI / 2 });
  {
    const tip = [0, 1.595, -0.15], b = [[-0.022, 1.615, -0.1], [0.022, 1.615, -0.1], [0, 1.575, -0.1]];
    m.tri(m.vert(b[0], [-0.6, 0.3, -0.7], 1), m.vert(b[1], [0.6, 0.3, -0.7], 1), m.vert(tip, [0, 0, -1], 1));
    m.tri(m.vert(b[1], [0.7, -0.3, -0.6], 1), m.vert(b[2], [0, -0.7, -0.6], 1), m.vert(tip, [0.3, -0.3, -1], 1));
    m.tri(m.vert(b[2], [0, -0.7, -0.6], 1), m.vert(b[0], [-0.7, -0.3, -0.6], 1), m.vert(tip, [-0.3, -0.3, -1], 1));
  }
  for (const [part, x] of [[2, -0.095], [3, 0.095]]) {
    tube(m, part, [
      { p: [x, 0.98, 0], r: 0.088, w: 0 },
      { p: [x, 0.5, 0], r: 0.064, w: 0.5 },
      { p: [x, 0.14, 5e-3], r: 0.05, w: 1 },
      { p: [x, 0.065, -0.025], r: [0.052, 0.085], w: 1 },
      { p: [x, 0.012, -0.035], r: [0.052, 0.095], w: 1 },
      { p: [x, 0, -0.035], r: 0, w: 1 }
    ], 6, { ref: [1, 0, 0] });
  }
  for (const [part, s] of [[4, -1], [5, 1]]) {
    tube(m, part, [
      { p: [0.212 * s, 1.475, 0], r: 0, w: 0 },
      { p: [0.215 * s, 1.4, 0], r: 0.06, w: 0 },
      { p: [0.225 * s, 1.11, 0], r: 0.05, w: 0.5 },
      { p: [0.232 * s, 0.875, 0], r: 0.041, w: 1 },
      { p: [0.235 * s, 0.84, -5e-3], r: 0.047, w: 1 },
      { p: [0.236 * s, 0.745, -0.01], r: 0, w: 1 }
    ], 5, { ref: [1, 0, 0] });
  }
  tube(m, 6, [
    { p: [0, 1.692, 5e-3], r: 0 },
    { p: [0, 1.692, 5e-3], r: 0.205 },
    { p: [0, 1.708, 5e-3], r: 0.205 },
    { p: [0, 1.712, 5e-3], r: 0.115 },
    { p: [0, 1.815, 5e-3], r: 0.1 },
    { p: [0, 1.822, 5e-3], r: 0 }
  ], 6, { ref: [1, 0, 0] });
  blob(m, 7, [0, 1.625, 8e-3], [0.126, 0.128, 0.132], 6, 3, { phase: Math.PI / 2 });
  tube(m, 8, [{ p: [0, 1, 0], r: [0.182, 0.128], w: 0 }, { p: [0, 0.1, 0], r: [0.27, 0.22], w: 1 }], 8, { ref: [1, 0, 0], phase: Math.PI / 8 });
  tube(m, 9, [{ p: [0, 1.452, 0], r: [0.118, 0.098] }, { p: [0, 1.535, 0], r: [0.086, 0.078] }], 6, { ref: [1, 0, 0] });
  tube(m, 10, [{ p: [0, -1, 0], r: 0 }, { p: [0, -0.98, 0], r: 0.018 }, { p: [0, 1.34, 0], r: 0.018 }, { p: [0, 1.36, 0], r: 0.036 }, { p: [0, 1.64, 0], r: 0 }], 3);
  {
    const pts = [];
    for (let k = -2; k <= 2; k++) pts.push({ p: [0, 0.68 * k / 2, 0.16 * (k / 2) ** 2], r: 0.018 - 4e-3 * Math.abs(k) });
    tube(m, 11, pts, 3, { ref: [1, 0, 0] });
  }
  tube(m, 12, [{ p: [0, 0.68, 0.16], r: 5e-3, w: 0 }, { p: [0, 0, 0.16], r: 5e-3, w: 1 }, { p: [0, -0.68, 0.16], r: 5e-3, w: 0 }], 3, { ref: [1, 0, 0] });
  tube(m, 13, [
    { p: [0.1, 0.99, 0.15], r: 0 },
    { p: [0.1, 1, 0.15], r: 0.05 },
    { p: [-0.06, 1.385, 0.17], r: 0.055 },
    { p: [-0.065, 1.405, 0.17], r: 0.072 },
    { p: [-0.08, 1.5, 0.17], r: 0 }
  ], 4);
  tube(m, 14, [{ p: [0, -0.75, 0], r: 0 }, { p: [0, -0.73, 0], r: 0.017 }, { p: [0, 0.99, 0], r: 0.017 }], 3);
  tube(m, 14, [{ p: [-0.1, 0.99, 0], r: 0.013 }, { p: [0.1, 0.99, 0], r: 0.013 }], 3, { ref: [0, 0, 1] });
  for (const x of [-0.09, 0, 0.09]) tube(m, 14, [{ p: [x, 0.99, 0], r: 0.011 }, { p: [x * 1.1, 1.3, -0.01], r: 0 }], 3);
  tube(m, 15, [{ p: [0, -0.06, 0], r: 0 }, { p: [0, -0.04, 0], r: 0.022 }, { p: [0, 0.3, 0], r: 0.033 }, { p: [0, 0.53, 0], r: 0.056 }, { p: [0, 0.63, 0], r: 0 }], 4);
  octa(m, 16, [0, 0.035, 0], 0.045, 0, 0.25, 7);
  return m;
}
function buildBeasts() {
  const m = mesh();
  const barrel = (part, seg) => tube(m, part, [
    { p: [0, 0, -0.5], r: 0 },
    { p: [0, 0, -0.45], r: 0.15 },
    { p: [0, 0, -0.27], r: 0.238 },
    { p: [0, 0, 0.18], r: 0.243 },
    { p: [0, 0, 0.42], r: 0.165 },
    { p: [0, 0, 0.5], r: 0 }
  ], seg, { ref: [1, 0, 0], phase: Math.PI / seg });
  barrel(0, 8);
  barrel(1, 6);
  tube(m, 2, [{ p: [0, -0.3, 0], r: 1 }, { p: [0, 0.4, 0], r: 0.78 }, { p: [0, 1, 0], r: 0 }], 6);
  tube(m, 3, [0, 0.33, 0.67, 1].map((y) => ({ p: [0, y, 0], r: 1 })), 6, { ref: [1, 0, 0], phase: Math.PI / 6 });
  {
    const rows = [0, 0.5, 1].map((s) => [[-1, s, 0], [1, s, 0], [1, s, 1], [-1, s, 1]]);
    const nrm = [[-1, 0, -0.3], [1, 0, -0.3], [1, 0, 0.6], [-1, 0, 0.6]];
    const ids = rows.map((r) => r.map((p, i) => m.vert(p, nrm[i], 12)));
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
      const a = ids[j][i], b = ids[j][(i + 1) % 4], c = ids[j + 1][i], d = ids[j + 1][(i + 1) % 4];
      m.tri(a, b, c);
      m.tri(b, d, c);
    }
  }
  tube(m, 4, [
    { p: [0, 0.1, 0.5], r: 0 },
    { p: [0, 0.08, 0.4], r: [0.36, 0.38] },
    { p: [0, 0.03, 0.06], r: [0.5, 0.48] },
    { p: [0, 0.04, -0.4], r: [0.48, 0.38] },
    { p: [0, 0.02, -0.5], r: 0 }
  ], 6, { ref: [1, 0, 0], phase: Math.PI / 2 });
  tube(m, 5, [{ p: [0, -0.2, 0.12], r: 0 }, { p: [0, -0.25, 0], r: [0.3, 0.11] }, { p: [0, -0.3, -0.38], r: [0.24, 0.08] }, { p: [0, -0.28, -0.47], r: 0 }], 5, { ref: [1, 0, 0] });
  for (const s of [-1, 1]) tube(m, 6, [{ p: [0, -0.05, 0], r: [0.3, 0.18], w: s }, { p: [0, 0.45, 0], r: [0.5, 0.26], w: s }, { p: [0, 1, 0], r: 0, w: s }], 4, { ref: [1, 0, 0], phase: Math.PI / 4 });
  for (const s of [-1, 1]) {
    tube(m, 7, [
      { p: [s * 0.1, -0.05, 0.02], r: 0.085 },
      { p: [s * 0.36, 0.36, 0.12], r: 0.075 },
      { p: [s * 0.54, 0.74, 0.06], r: 0.06 },
      { p: [s * 0.56, 1.04, -0.1], r: 0.04 },
      { p: [s * 0.5, 1.18, -0.22], r: 0 }
    ], 3);
    tube(m, 7, [{ p: [s * 0.35, 0.34, 0.11], r: 0.05 }, { p: [s * 0.3, 0.62, -0.22], r: 0 }], 3);
    tube(m, 7, [{ p: [s * 0.53, 0.72, 0.05], r: 0.045 }, { p: [s * 0.74, 0.98, -0.02], r: 0 }], 3);
    tube(m, 7, [{ p: [s * 0.55, 0.92, -0.02], r: 0.035 }, { p: [s * 0.4, 1.12, -0.1], r: 0 }], 3);
  }
  for (const s of [-1, 1]) tube(m, 8, [{ p: [s * 0.12, -0.05, 0], r: 0.13 }, { p: [s * 0.16, 0.45, 0.2], r: 0.095 }, { p: [s * 0.15, 0.72, 0.55], r: 0.05 }, { p: [s * 0.13, 0.8, 0.9], r: 0 }], 3);
  for (const s of [-1, 1]) tube(m, 9, [{ p: [s * 0.28, 0, 0], r: 0.15 }, { p: [s * 0.62, 0.02, 0], r: 0.11 }, { p: [s * 0.8, 0.25, -0.05], r: 0.07 }, { p: [s * 0.82, 0.48, -0.1], r: 0 }], 3);
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, ph = Math.PI / 2 - t * 1.65 * Math.PI, R = 0.34 * (1 - 0.45 * t);
      pts.push({ p: [s * (0.2 + 0.32 * t), -0.18 + R * Math.sin(ph), 0.16 + R * Math.cos(ph)], r: i === 5 ? 0 : 0.13 * (1 - 0.6 * t) });
    }
    tube(m, 10, pts, 3, { ref: [1, 0, 0] });
  }
  tube(m, 11, [{ p: [0, -0.3, -0.18], r: 0.1 }, { p: [0, -0.55, -0.22], r: 0.065 }, { p: [0, -0.78, -0.24], r: 0 }], 4);
  tube(m, 13, [{ p: [0, 0, 0], r: 1 }, { p: [0, 0, 0.33], r: 1 }, { p: [0, 0, 0.67], r: 1 }, { p: [0, 0, 1], r: 1 }, { p: [0, 0, 1.08], r: 0 }], 4, { ref: [1, 0, 0], phase: Math.PI / 4 });
  for (let li = 0; li < 4; li++) {
    tube(m, 20 + li, [
      { p: [0, 0.02, 0], r: 1.12, w: 0 },
      { p: [0, -0.5, 0], r: 0.72, w: 0.5 },
      { p: [0, -0.86, 0], r: 0.5, w: 1 },
      { p: [0, -0.95, 0], r: 0.62, w: 1 },
      { p: [0, -1, 0], r: 0, w: 1 }
    ], 5, { ref: [1, 0, 0], phase: Math.PI / 10 });
  }
  return m;
}
function buildSmall() {
  const m = mesh();
  blob(m, 0, [0, 0.165, 0], [0.062, 0.058, 0.15], 6, 2, { axis: "z", phase: Math.PI / 6 });
  octa(m, 1, [0, 0.215, -0.165], 0.045);
  tube(m, 2, [{ p: [0, 0.212, -0.2], r: 0.016 }, { p: [0, 0.205, -0.255], r: 0 }], 3, { ref: [1, 0, 0] });
  m.face([[-0.05, 0.17, 0.12], [0.05, 0.17, 0.12], [0.07, 0.16, 0.27], [-0.07, 0.16, 0.27]], [0, 1, 0], 3, 0, true);
  for (const s of [-1, 1]) {
    m.face([[s * 0.04, 0.19, -0.065], [s * 0.25, 0.19, -0.06], [s * 0.25, 0.19, 0.075], [s * 0.04, 0.19, 0.09]], [0, 1, 0], 4, s, true);
    m.face([[s * 0.25, 0.19, -0.06], [s * 0.44, 0.19, -5e-3], [s * 0.45, 0.19, 0.045], [s * 0.25, 0.19, 0.075]], [0, 1, 0], 5, s, true);
    tube(m, 6, [{ p: [s * 0.025, 0.12, 0.01], r: 8e-3, w: s }, { p: [s * 0.03, 0, 0], r: 0, w: s }], 3);
  }
  blob(m, 10, [0, 0.13, 0.03], [0.072, 0.08, 0.135], 6, 2, { axis: "z", phase: Math.PI / 6 });
  blob(m, 11, [0, 0.22, -0.125], [0.046, 0.05, 0.062], 4, 2, { axis: "z", phase: Math.PI / 4 });
  for (const s of [-1, 1]) {
    tube(m, 12, [{ p: [s * 0.022, 0.255, -0.12], r: [0.018, 9e-3], w: s }, { p: [s * 0.028, 0.34, -0.12], r: [0.025, 0.01], w: s }, { p: [s * 0.032, 0.42, -0.115], r: 0, w: s }], 3, { ref: [1, 0, 0] });
    tube(m, 13, [{ p: [s * 0.03, 0.12, -0.08], r: 0.016 }, { p: [s * 0.032, 5e-3, -0.1], r: 0 }], 3);
    tube(m, 14, [{ p: [s * 0.05, 0.1, 0.1], r: 0.036 }, { p: [s * 0.055, 0.012, -0.01], r: 0 }], 3);
  }
  octa(m, 15, [0, 0.15, 0.17], 0.032);
  return m;
}
function buildShots() {
  const m = mesh();
  tube(m, 0, [{ p: [0, -0.5, 0], r: 1 }, { p: [0, 0.37, 0], r: 1 }], 3);
  tube(m, 1, [{ p: [0, 0.36, 0], r: 0 }, { p: [0, 0.375, 0], r: 1.8 }, { p: [0, 0.5, 0], r: 0 }], 3);
  for (const [a, b] of [[[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [1, 0, 0]]]) {
    m.face([mul2(a, 0.8), add(mul2(a, 3.4), [0, -0.02, 0]), add(mul2(a, 3.4), [0, 0.06, 0]), add(mul2(a, 0.8), [0, 0.12, 0])].map((p) => add(p, [0, -0.47, 0])), b, 2, 0, true);
  }
  octa(m, 3, [0, 0, 0], 1, 0, 0.3, 3);
  tube(m, 4, [{ p: [0, 0.42 - 2.8, 0], r: 0 }, { p: [0, 0.42, 0], r: 1 }, { p: [0, 0.42 + 1.1, 0], r: 0 }], 4);
  return m;
}
function houseMesh() {
  const v = [], idx = [];
  const h = {
    v,
    idx,
    style: 0,
    vert(p, part, zone, k = 0) {
      v.push(p[0], p[1], p[2], part, h.style, zone, k, 0);
      return v.length / 8 - 1;
    },
    tri(a, b, c) {
      idx.push(a, b, c);
    },
    quad(a, b, c, d) {
      idx.push(a, b, c, a, c, d);
    },
    // walls round a footprint: each side in columns, the bottom down to the foundation, the top at height H
    walls(pts, H, part = 0, cols = null) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const n = cols ? cols(Math.hypot(b[0] - a[0], b[1] - a[1])) : 3;
        let pb = null, pt = null;
        for (let j = 0; j <= n; j++) {
          const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n;
          const bo = h.vert([x, 0, z], part, 1), to = h.vert([x, H, z], part, 0);
          if (pb !== null) h.quad(pb, bo, to, pt);
          pb = bo;
          pt = to;
        }
      }
    },
    // a box, x0..x1, y0..y1, z0..z1 (zones for its bottom and top); without its bottom
    box(x0, x1, y0, y1, z0, z1, part, zb, zt, top = true) {
      const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      const B = P.map((p) => h.vert([p[0], y0, p[1]], part, zb)), T = P.map((p) => h.vert([p[0], y1, p[1]], part, zt));
      for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
      if (top) h.quad(T[0], T[1], T[2], T[3]);
    },
    // a roof panel with thickness: rows of points from its low edge (0) to its high edge (last), each row from one
    // gable to the other; edges closed on the low side and both ends (not the high side, where it meets its fellow)
    slab(rows, t, zone, part = 1, closeHigh = false) {
      const top = rows.map((r) => r.map((p) => h.vert(p, part, zone, 1)));
      const bot = rows.map((r) => r.map((p) => h.vert([p[0], p[1] - t, p[2]], 2, zone)));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) {
        h.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]);
        h.quad(bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]);
      }
      const edge = (A, B) => {
        for (let j = 0; j < A.length - 1; j++) h.quad(A[j], A[j + 1], B[j + 1], B[j]);
      };
      const low = rows[0].map((p) => h.vert([p[0], p[1] - t, p[2]], 2, zone)), lowT = rows[0].map((p) => h.vert(p, 2, zone));
      edge(lowT, low);
      if (closeHigh) {
        const L2 = rows.length - 1;
        edge(rows[L2].map((p) => h.vert(p, 2, zone)), rows[L2].map((p) => h.vert([p[0], p[1] - t, p[2]], 2, zone)));
      }
      for (const j of [0, rows[0].length - 1]) {
        const A = rows.map((r) => h.vert(r[j], 2, zone)), B = rows.map((r) => h.vert([r[j][0], r[j][1] - t, r[j][2]], 2, zone));
        edge(A, B);
      }
    }
  };
  return h;
}
var RECT = (W, D) => [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
function pitched(h, W, D, H, rise, over, overEnd, t, zone) {
  const slope = rise / (D / 2), eaveY = H - over * slope;
  for (const s of [-1, 1]) {
    const xs = [-(W / 2 + overEnd), 0, W / 2 + overEnd];
    h.slab([xs.map((x) => [x, eaveY, s * (D / 2 + over)]), xs.map((x) => [x, H + rise, 0])], t, zone);
  }
}
function gables(h, W, D, H, rise, part, zone) {
  for (const s of [-1, 1]) {
    const x = s * W / 2, apex = h.vert([x, H + rise, 0], part, zone);
    const base = [0, 1, 2, 3].map((j) => h.vert([x, H, -D / 2 + D * j / 3], part, 0));
    for (let j = 0; j < 3; j++) h.tri(apex, base[j], base[j + 1]);
  }
}
function buildHouses() {
  const h = houseMesh();
  h.style = 0;
  {
    const W = 6, D = 5, H = 3, c = 0.4;
    const fp = [[-W / 2 + c, -D / 2], [W / 2 - c, -D / 2], [W / 2, -D / 2 + c], [W / 2, D / 2 - c], [W / 2 - c, D / 2], [-W / 2 + c, D / 2], [-W / 2, D / 2 - c], [-W / 2, -D / 2 + c]];
    h.walls(fp, H, 0, (len) => len > 1 ? 3 : 1);
    const ring = [];
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i], b = fp[(i + 1) % fp.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]) > 1 ? 3 : 1;
      for (let j = 0; j < n; j++) ring.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
    }
    const mid = h.vert([0, H - 0.12, 0], 1, 0, 1), rv = ring.map((p) => h.vert([p[0] * 0.97, H - 0.12, p[1] * 0.97], 1, 0, 1));
    for (let i = 0; i < rv.length; i++) h.tri(mid, rv[i], rv[(i + 1) % rv.length]);
    const inner = ring.map((p) => h.vert([p[0] * 0.97, H - 0.12, p[1] * 0.97], 0, 0)), outer = ring.map((p) => h.vert([p[0] * 0.97, H, p[1] * 0.97], 0, 0));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      h.quad(inner[i], inner[j], outer[j], outer[i]);
    }
    for (const x of [-2.1, -0.7, 0.7, 2.1]) h.box(x - 0.08, x + 0.08, 2.55, 2.71, -D / 2 - 0.45, -D / 2 + 0.01, 3, 0, 0);
    const aw = [[-1.9, 2.32, -D / 2], [1.9, 2.32, -D / 2], [1.9, 2.12, -D / 2 - 1.35], [-1.9, 2.12, -D / 2 - 1.35]];
    const at = aw.map((p) => h.vert(p, 3, 0)), ab = aw.map((p) => h.vert([p[0], p[1] - 0.07, p[2]], 3, 0));
    h.quad(at[0], at[1], at[2], at[3]);
    h.quad(ab[0], ab[1], ab[2], ab[3]);
    for (let i = 1; i < 4; i++) h.quad(at[i], at[(i + 1) % 4], ab[(i + 1) % 4], ab[i]);
    for (const x of [-1.8, 1.8]) h.box(x - 0.06, x + 0.06, 0, 2.08, -D / 2 - 1.3, -D / 2 - 1.18, 3, 1, 0, false);
  }
  h.style = 1;
  {
    const W = 6, D = 5, H = 2.4, R = 2.8;
    h.walls(RECT(W, D), H, 0);
    gables(h, W, D, H, R, 0, 2);
    pitched(h, W, D, H, R, 0.4, 0.35, 0.16, 2);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) h.box(x * W / 2 - 0.16, x * W / 2 + 0.16, 0, H + 0.05, z * D / 2 - 0.16, z * D / 2 + 0.16, 3, 1, 0);
    h.box(W / 2 + 0.02, W / 2 + 0.62, 0, H + R + 0.55, -0.32, 0.32, 4, 1, 2);
  }
  h.style = 2;
  {
    const W = 7, D = 5.5, H = 2.8, R = 2.1;
    h.walls(RECT(W, D), H, 0);
    gables(h, W, D, H, R, 5, 2);
    pitched(h, W, D, H, R, 0.45, 0.35, 0.13, 2);
    h.box(-1.9, -1.35, H, H + R + 0.45, 0.55, 1.1, 4, 0, 2);
    h.slab([[[-1.5, 2.2, -D / 2 - 1.5], [1.5, 2.2, -D / 2 - 1.5]], [[-1.5, 2.55, -D / 2], [1.5, 2.55, -D / 2]]], 0.08, 0, 1, true);
    for (const x of [-1.38, 1.38]) h.box(x - 0.06, x + 0.06, 0, 2.15, -D / 2 - 1.42, -D / 2 - 1.3, 3, 1, 0, false);
  }
  h.style = 3;
  {
    const W = 9, D = 12, H = 4;
    h.walls(RECT(W, D), H, 0);
    const prof = [[-4.85, 3.55], [-3, 6], [0, 7.3], [3, 6], [4.85, 3.55]];
    for (const s of [-1, 1]) {
      const z = s * D / 2, apex = h.vert([0, 7.3, z], 5, 3), knee = [h.vert([-3, 6, z], 5, 3), h.vert([3, 6, z], 5, 3)];
      const base = [0, 1, 2, 3].map((j) => h.vert([-W / 2 + W * j / 3, H, z], 5, 0));
      h.tri(apex, knee[0], base[0]);
      for (let j = 0; j < 3; j++) h.tri(apex, base[j], base[j + 1]);
      h.tri(apex, base[3], knee[1]);
    }
    const zs = [-D / 2 - 0.4, 0, D / 2 + 0.4];
    for (let i = 0; i < 4; i++) {
      const a = prof[i], b = prof[i + 1], low = a[1] < b[1] ? a : b, high = a[1] < b[1] ? b : a;
      h.slab([zs.map((z) => [low[0], low[1], z]), zs.map((z) => [high[0], high[1], z])], 0.15, 3);
    }
    h.box(-0.25, 0.25, 7.25, 7.45, -D / 2 - 0.4, D / 2 + 0.4, 12, 3, 3);
  }
  h.style = 4;
  {
    const H = 0.8, R = 0.9, r = 0.66, n = 8;
    const ang = (i) => (i + 0.5) / n * 2 * Math.PI;
    const ob = [], ot = [], it = [], ib = [];
    for (let i = 0; i < n; i++) {
      const c = Math.cos(ang(i)), s = Math.sin(ang(i));
      ob.push(h.vert([c * R, 0, s * R], 0, 1));
      ot.push(h.vert([c * R, H, s * R], 0, 0));
      it.push(h.vert([c * r, H, s * r], 0, 0));
      ib.push(h.vert([c * r, H * 0.55, s * r], 0, 0));
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      h.quad(ob[i], ob[j], ot[j], ot[i]);
      h.quad(ot[i], ot[j], it[j], it[i]);
      h.quad(it[i], it[j], ib[j], ib[i]);
    }
    const wc = h.vert([0, H * 0.6, 0], 7, 0), wr = [];
    for (let i = 0; i < n; i++) wr.push(h.vert([Math.cos(ang(i)) * r, H * 0.6, Math.sin(ang(i)) * r], 7, 0));
    for (let i = 0; i < n; i++) h.tri(wc, wr[i], wr[(i + 1) % n]);
    for (const x of [-0.78, 0.78]) h.box(x - 0.06, x + 0.06, H, 2.15, -0.06, 0.06, 3, 0, 4);
    h.box(-0.72, 0.72, 1.55, 1.65, -0.05, 0.05, 3, 4, 4);
    for (const s of [-1, 1]) h.slab([[[-1.05, 1.95, s * 0.78], [1.05, 1.95, s * 0.78]], [[-1.05, 2.4, 0], [1.05, 2.4, 0]]], 0.06, 4);
  }
  h.style = 5;
  {
    const H = 1.7, R = 2.75, n = 8, Ro = 2.98;
    const ang = (i) => (i + 0.5) / n * 2 * Math.PI;
    const fp = [];
    for (let i = 0; i < n; i++) fp.push([Math.cos(ang(i)) * R, Math.sin(ang(i)) * R]);
    h.walls(fp, H, 0, () => 1);
    const apex = h.vert([0, H + 1.5, 0], 1, 3, 1), rim = [], rimB = [], wallTop = [];
    for (let i = 0; i < n; i++) {
      const c = Math.cos(ang(i)), s = Math.sin(ang(i));
      rim.push(h.vert([c * Ro, H - 0.1, s * Ro], 1, 3, 1));
      rimB.push(h.vert([c * Ro, H - 0.1, s * Ro], 2, 3));
      wallTop.push(h.vert([c * R, H, s * R], 2, 3));
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      h.tri(apex, rim[i], rim[j]);
      h.quad(rimB[i], rimB[j], wallTop[j], wallTop[i]);
    }
    const cr = [], ct = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 2 * Math.PI;
      cr.push(h.vert([Math.cos(a) * 0.32, H + 1.36, Math.sin(a) * 0.32], 12, 3));
      ct.push(h.vert([Math.cos(a) * 0.32, H + 1.62, Math.sin(a) * 0.32], 12, 3, 1));
    }
    for (let i = 0; i < 6; i++) h.quad(cr[i], cr[(i + 1) % 6], ct[(i + 1) % 6], ct[i]);
    for (let i = 1; i < 5; i++) h.tri(ct[0], ct[i], ct[i + 1]);
    h.box(-0.48, 0.48, 0, 1.45, -R - 0.22, -R + 0.25, 6, 1, 0);
  }
  h.style = -1;
  {
    const N2 = 3, hv = [];
    const bump = (x, z) => (1 - 4 * x * x) * (1 - 4 * z * z) * (0.75 + 0.25 * Math.sin(x * 17 + z * 11) * Math.cos(z * 13 - x * 5));
    for (let j = 0; j <= N2; j++) for (let i = 0; i <= N2; i++) {
      const x = i / N2 - 0.5, z = j / N2 - 0.5;
      hv.push(h.vert([x * 1.04, bump(x, z), z * 1.04], 8, 5));
    }
    for (let j = 0; j < N2; j++) for (let i = 0; i < N2; i++) {
      const a = j * (N2 + 1) + i;
      h.quad(hv[a], hv[a + 1], hv[a + N2 + 2], hv[a + N2 + 1]);
    }
    const edge = [];
    for (let i = 0; i < N2; i++) edge.push(i);
    for (let j = 0; j < N2; j++) edge.push(j * (N2 + 1) + N2);
    for (let i = N2; i > 0; i--) edge.push(N2 * (N2 + 1) + i);
    for (let j = N2; j > 0; j--) edge.push(j * (N2 + 1));
    const top = edge.map((k) => hv[k]);
    const low = edge.map((k) => h.vert([h.v[hv[k] * 8], 0, h.v[hv[k] * 8 + 2]], 8, 6));
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      h.quad(top[i], top[j], low[j], low[i]);
    }
    const planks = [[-0.25, -0.18, 0.5, 0.5, 0.35], [0.15, 0.1, -0.6, 0.45, 0.62], [0.05, -0.28, 1.2, 0.38, 0.5], [-0.12, 0.24, 2, 0.42, 0.75]];
    for (const [cx, cz, a, len, y] of planks) {
      const dx = Math.cos(a) * len / 2, dz = Math.sin(a) * len / 2, wx = -Math.sin(a) * 0.035, wz = Math.cos(a) * 0.035;
      const P = [[cx - dx - wx, y - 0.25, cz - dz - wz], [cx + dx - wx, y + 0.25, cz + dz - wz], [cx + dx + wx, y + 0.25, cz + dz + wz], [cx - dx + wx, y - 0.25, cz - dz + wz]];
      const T = P.map((p) => h.vert([p[0], p[1] + 0.1, p[2]], 9, 5)), B = P.map((p) => h.vert(p, 9, 5));
      h.quad(T[0], T[1], T[2], T[3]);
      for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
    }
    for (const [x, z, y] of [[-0.44, -0.43, 1], [0.45, -0.4, 0.55], [0.42, 0.44, 0.8]]) {
      const P = [[x - 0.018, z - 0.022], [x + 0.018, z - 0.022], [x + 0.018, z + 0.022], [x - 0.018, z + 0.022]];
      const B = P.map((p) => h.vert([p[0], -0.05, p[1]], 10, 6)), T = P.map((p, i) => h.vert([p[0], y * (i === 1 ? 0.8 : 1), p[1]], 10, 8));
      for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
      h.quad(T[0], T[1], T[2], T[3]);
    }
  }
  return h;
}
var FAMILY_PEOPLE = 0;
var FAMILY_BEASTS = 1;
var FAMILY_SMALL = 2;
var familyOf = (k) => k >= 0 && k <= 3 ? FAMILY_PEOPLE : k === 16 || k === 18 ? FAMILY_SMALL : k >= 10 && k <= 19 ? FAMILY_BEASTS : -1;
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var SHADOW_MAX = MAX_CREATURES + MAX_HOUSES;
var FolkDraw = class {
  constructor(engine2) {
    this.engine = engine2;
    this.device = engine2.device;
    this.creatures = new Float32Array(MAX_CREATURES * CREATURE_FLOATS);
    this.houses = new Float32Array(MAX_HOUSES * HOUSE_FLOATS);
    this.shots = new Float32Array(MAX_SHOTS * SHOT_FLOATS);
    this.nCreatures = 0;
    this.nHouses = 0;
    this.nShots = 0;
    this.hold = false;
    this._rows = new Float32Array(MAX_CREATURES * CREATURE_FLOATS);
    this._shadows = new Float32Array(SHADOW_MAX * 8);
    this._marks = new Float32Array(MAX_CREATURES * 8);
    this._fam = new Int32Array(3);
    this._first = new Int32Array(3);
    this._at = new Int32Array(3);
    this._nShadows = 0;
    this._nMarks = 0;
    this._nHouses = 0;
    this._nShots = 0;
  }
  async load(map2, hdrFormat, depthState) {
    const { device, engine: engine2 } = this, sim = engine2.sim;
    const id = map2.meta && map2.meta.id;
    const placeIx = id === "desert" ? 1 : id === "snow" ? 2 : 0, place = PLACES2[placeIx];
    this.ubo = uniformBuffer(device, "folk", 4 + 160 + 640);
    const u = this.ubo.data;
    u[0] = placeIx;
    u[1] = [1, 1.8, 1.3][placeIx];
    PEOPLE_PALETTE[place].forEach((c, i) => u.set(c, 4 + i * 4));
    u.set(animalTable(place), 4 + 160);
    device.queue.writeBuffer(this.ubo, 0, u);
    this._head = {};
    for (const k in ANIMALS) this._head[k] = animalHead(+k);
    const upload = (label, m) => {
      const vb = device.createBuffer({ label, size: m.v.length * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(vb, 0, new Float32Array(m.v));
      const iArr = m.idx.length && m.v.length / 8 > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx.length + (m.idx.length & 1));
      iArr.set(m.idx);
      const ib = device.createBuffer({ label: label + " index", size: iArr.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(ib, 0, iArr);
      return { vb, ib, count: m.idx.length, format: iArr instanceof Uint32Array ? "uint32" : "uint16" };
    };
    this.mPeople = upload("folk people", buildPeople());
    this.mBeasts = upload("folk animals", buildBeasts());
    this.mSmall = upload("folk birds and rabbits", buildSmall());
    this.mShots = upload("folk thrown things", buildShots());
    this.mHouses = upload("folk houses", buildHouses());
    this.shown = [400, 460, 80, 130, 32];
    this._meshes = [this.mPeople, this.mBeasts, this.mSmall];
    const VB = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
    this.bCreatures = device.createBuffer({ label: "folk creatures", size: MAX_CREATURES * CREATURE_FLOATS * 4, usage: VB });
    this.bHouses = device.createBuffer({ label: "folk houses", size: MAX_HOUSES * HOUSE_FLOATS * 4, usage: VB });
    this.bShots = device.createBuffer({ label: "folk thrown things", size: MAX_SHOTS * SHOT_FLOATS * 4, usage: VB });
    this.bShadows = device.createBuffer({ label: "folk shadows", size: SHADOW_MAX * 32, usage: VB });
    this.bMarks = device.createBuffer({ label: "folk marks", size: MAX_CREATURES * 32, usage: VB });
    this.layout = layout(device, "folk", [L.ubo(0, "vf"), L.tex(1, "vf"), L.samp(2, "vf"), L.tex(3, "v", "unfilterable-float")]);
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++)
      this.groups.push(bindGroup(device, `folk ${k}.${c}`, this.layout, [this.ubo, sim.viewAt("Sh", c, k), engine2.sLin, sim.viewAt("H", c, k)]));
    const lay = [engine2.lFrame, this.layout];
    const meshBuf = { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x3" }, { shaderLocation: 2, offset: 24, format: "float32x2" }] };
    const inst = (first, n, stride) => ({ arrayStride: stride, stepMode: "instance", attributes: Array.from({ length: n }, (_, i) => ({ shaderLocation: first + i, offset: i * 16, format: "float32x4" })) });
    const target = [{ format: hdrFormat }];
    const blend = { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } };
    const over = { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" };
    [this.pPeople, this.pBeasts, this.pSmall, this.pHouses, this.pShots, this.pShadows, this.pMarks] = await Promise.all([
      renderPipeline(device, "folk people", lay, PEOPLE, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: "back" }),
      renderPipeline(device, "folk animals", lay, BEASTS, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: "back" }),
      renderPipeline(device, "folk birds and rabbits", lay, SMALL2, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: "back" }),
      renderPipeline(device, "folk houses", lay, HOUSES, {
        buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x4" }] }, inst(2, 4, 64)],
        targets: target,
        depth: depthState,
        cullMode: "none"
      }),
      renderPipeline(device, "folk thrown things", lay, SHOTS, { buffers: [meshBuf, inst(3, 2, 32)], targets: target, depth: depthState, cullMode: "none" }),
      renderPipeline(device, "folk shadows", lay, SHADOWS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }),
      renderPipeline(device, "folk marks", lay, MARKS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over })
    ]);
    this._pipes = [this.pPeople, this.pBeasts, this.pSmall];
  }
  // Sorts this frame's creatures by family (leaving out those too far to see), works out their shadows and the marks
  // over their heads, and sends the rows in use to the graphics chip. Makes no garbage.
  prepare(cam, viewH) {
    const Cr = this.creatures, rows = this._rows, fam = this._fam, first = this._first, Sd = this._shadows, Mk = this._marks;
    const n = Math.min(Math.max(this.nCreatures | 0, 0), MAX_CREATURES);
    const cx = cam.x, cy = cam.y, cz = cam.z;
    fam[0] = fam[1] = fam[2] = 0;
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_FLOATS, f = familyOf(Math.round(Cr[o + 4]));
      if (f < 0) continue;
      const dx = Cr[o] - cx, dy = Cr[o + 1] - cy, dz = Cr[o + 2] - cz;
      if (dx * dx + dy * dy + dz * dz > 600 * 600) continue;
      fam[f]++;
    }
    first[0] = 0;
    first[1] = fam[0];
    first[2] = fam[0] + fam[1];
    const at = this._at;
    at[0] = first[0];
    at[1] = first[1];
    at[2] = first[2];
    let ns = 0, nm = 0;
    const mpp = 2 * Math.tan((cam.fov || 1.08) / 2) / Math.max(viewH || 540, 1);
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_FLOATS, kind = Math.round(Cr[o + 4]), f = familyOf(kind);
      if (f < 0) continue;
      const x = Cr[o], y = Cr[o + 1], z = Cr[o + 2];
      const dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 600 * 600) continue;
      const r = at[f]++ * CREATURE_FLOATS;
      for (let k = 0; k < CREATURE_FLOATS; k++) rows[r + k] = Cr[o + k];
      const yaw = Cr[o + 3], tilt = Math.min(1, Math.max(0, Cr[o + 8])), sc = Cr[o + 20] > 0 ? Cr[o + 20] : 1, above = y - Cr[o + 22];
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      let hl, hw, dark = 0.5, ox = 0, oz = 0;
      if (f === FAMILY_PEOPLE) {
        hl = (0.3 + 0.62 * tilt) * sc;
        hw = (0.3 + 0.05 * tilt) * sc;
        oz = 0.85 * tilt * sc;
      } else if (f === FAMILY_SMALL) {
        const big = kind === 18 ? this.ubo.data[1] : 1;
        hl = 0.2 * sc * big;
        hw = (kind === 18 ? 0.17 : 0.1) * sc * big;
        dark = 0.42;
      } else {
        const a = ANIMALS[kind];
        hl = a.body[0] * 0.62 * sc;
        hw = (a.body[2] * 0.75 + a.body[1] * 0.45 * tilt) * sc;
        dark = 0.55;
      }
      dark *= 1 - smooth(0.2, kind === 18 ? 6 : 3.5, above);
      if (dark > 0.02 && ns < SHADOW_MAX) {
        const s = ns++ * 8;
        Sd[s] = x - sn * oz;
        Sd[s + 1] = z + cs * oz;
        Sd[s + 2] = Cr[o + 22];
        Sd[s + 3] = yaw;
        Sd[s + 4] = hl;
        Sd[s + 5] = hw;
        Sd[s + 6] = dark;
        Sd[s + 7] = 0;
      }
      const mark = Cr[o + 19];
      if (mark > 0.01 && d2 < 150 * 150 && dx * cam.dx + dy * cam.dy + dz * cam.dz > 0 && nm < MAX_CREATURES) {
        const mk = Math.min(4, Math.ceil(mark - 1e-4)), alpha = Math.min(1, 1 - (mk - mark));
        let hy, hz, ring;
        if (f === FAMILY_PEOPLE) {
          const fa = tilt * Math.PI / 2, c = Math.cos(fa), s2 = Math.sin(fa);
          hy = 1.615 * c + 0.12 * s2;
          hz = 1.615 * s2 - 0.12 * c + 0.12;
          ring = 0.2;
          if (kind === 1) hy = 1.5 * c + 0.12 * s2 + 0.14 * c;
        } else if (f === FAMILY_SMALL) {
          hy = 0.24 * (kind === 18 ? this.ubo.data[1] : 1);
          hz = -0.12;
          ring = 0.14;
        } else {
          const hp = this._head[kind], a = ANIMALS[kind];
          hy = hp[0] + (a.body[2] * 0.5 + a.head[1] - hp[0]) * tilt;
          hz = hp[1];
          ring = Math.max(0.2, a.head[1] * 1.6);
        }
        const dist = Math.sqrt(d2), size = Math.min(1.5, Math.max(0.42, dist * mpp * 20));
        const s = nm++ * 8;
        const top = mk === 4 ? 0.16 * sc : 0.26 * sc + size * 0.55;
        Mk[s] = x - sn * hz * sc;
        Mk[s + 1] = y + hy * sc + top;
        Mk[s + 2] = z + cs * hz * sc;
        Mk[s + 3] = size;
        Mk[s + 4] = mk;
        Mk[s + 5] = alpha;
        Mk[s + 6] = Cr[o + 7];
        Mk[s + 7] = ring * sc;
      }
    }
    const H = this.houses, nh = Math.min(Math.max(this.nHouses | 0, 0), MAX_HOUSES);
    for (let i = 0; i < nh && ns < SHADOW_MAX; i++) {
      const o = i * HOUSE_FLOATS, s = ns++ * 8, style = Math.round(H[o + 7]);
      const round = style === 4 || style === 5;
      Sd[s] = H[o];
      Sd[s + 1] = H[o + 2];
      Sd[s + 2] = H[o + 1];
      Sd[s + 3] = H[o + 3];
      Sd[s + 4] = H[o + 5] / 2 + (round ? 0.5 : 0.7);
      Sd[s + 5] = H[o + 4] / 2 + (round ? 0.5 : 0.7);
      Sd[s + 6] = 0.34;
      Sd[s + 7] = round ? 0 : 1;
    }
    this._nShadows = ns;
    this._nMarks = nm;
    this._nHouses = nh;
    this._nShots = Math.min(Math.max(this.nShots | 0, 0), MAX_SHOTS);
    const q = this.device.queue, nc = fam[0] + fam[1] + fam[2];
    if (nc) q.writeBuffer(this.bCreatures, 0, rows, 0, nc * CREATURE_FLOATS);
    if (nh) q.writeBuffer(this.bHouses, 0, H, 0, nh * HOUSE_FLOATS);
    if (this._nShots) q.writeBuffer(this.bShots, 0, this.shots, 0, this._nShots * SHOT_FLOATS);
    if (ns) q.writeBuffer(this.bShadows, 0, Sd, 0, ns * 8);
    if (nm) q.writeBuffer(this.bMarks, 0, Mk, 0, nm * 8);
  }
  // The window the simulation holds moved through the world: every row in use moves the other way with it (so the
  // game need not move them itself; it may simply write them afresh each frame from its own, moved, state).
  shift(dx, dz) {
    const C2 = this.creatures, H = this.houses, S = this.shots;
    for (let i = 0, n = Math.min(this.nCreatures | 0, MAX_CREATURES); i < n; i++) {
      C2[i * CREATURE_FLOATS] -= dx;
      C2[i * CREATURE_FLOATS + 2] -= dz;
    }
    for (let i = 0, n = Math.min(this.nHouses | 0, MAX_HOUSES); i < n; i++) {
      H[i * HOUSE_FLOATS] -= dx;
      H[i * HOUSE_FLOATS + 2] -= dz;
    }
    for (let i = 0, n = Math.min(this.nShots | 0, MAX_SHOTS); i < n; i++) {
      S[i * SHOT_FLOATS] -= dx;
      S[i * SHOT_FLOATS + 2] -= dz;
    }
  }
  _group() {
    const s = this.engine.sim;
    return this.groups[s.schedule * Sim.CYCLE + s.phase];
  }
  // The bodies, houses and thrown things (they write depth). c: the engine's counts.
  drawSolid(pass, c) {
    const fam = this._fam, first = this._first;
    if (!(fam[0] + fam[1] + fam[2] + this._nHouses + this._nShots)) return;
    pass.setBindGroup(1, this._group());
    const meshes = this._meshes, pipes = this._pipes;
    for (let f = 0; f < 3; f++) {
      if (!fam[f]) continue;
      const m = meshes[f];
      pass.setPipeline(pipes[f]);
      pass.setVertexBuffer(0, m.vb);
      pass.setVertexBuffer(1, this.bCreatures);
      pass.setIndexBuffer(m.ib, m.format);
      pass.drawIndexed(m.count, fam[f], 0, 0, first[f]);
      c.draws++;
      c.tris += this.shown[f] * fam[f];
    }
    if (this._nHouses) {
      const m = this.mHouses;
      pass.setPipeline(this.pHouses);
      pass.setVertexBuffer(0, m.vb);
      pass.setVertexBuffer(1, this.bHouses);
      pass.setIndexBuffer(m.ib, m.format);
      pass.drawIndexed(m.count, this._nHouses);
      c.draws++;
      c.tris += this.shown[3] * this._nHouses;
    }
    if (this._nShots) {
      const m = this.mShots;
      pass.setPipeline(this.pShots);
      pass.setVertexBuffer(0, m.vb);
      pass.setVertexBuffer(1, this.bShots);
      pass.setIndexBuffer(m.ib, m.format);
      pass.drawIndexed(m.count, this._nShots);
      c.draws++;
      c.tris += this.shown[4] * this._nShots;
    }
  }
  // The soft shadows on the ground (after the land).
  drawShadows(pass, c) {
    if (!this._nShadows) return;
    pass.setBindGroup(1, this._group());
    pass.setPipeline(this.pShadows);
    pass.setVertexBuffer(0, this.bShadows);
    pass.draw(54, this._nShadows);
    c.draws++;
    c.tris += 18 * this._nShadows;
  }
  // The marks over heads (last: they write no depth, so the sky must already be drawn).
  drawMarks(pass, c) {
    if (!this._nMarks) return;
    pass.setBindGroup(1, this._group());
    pass.setPipeline(this.pMarks);
    pass.setVertexBuffer(0, this.bMarks);
    pass.draw(18, this._nMarks);
    c.draws++;
    c.tris += 6 * this._nMarks;
  }
  destroy() {
    for (const m of [this.mPeople, this.mBeasts, this.mSmall, this.mShots, this.mHouses]) if (m) {
      m.vb.destroy();
      m.ib.destroy();
    }
    for (const b of [this.ubo, this.bCreatures, this.bHouses, this.bShots, this.bShadows, this.bMarks]) b?.destroy();
  }
};

// src/gpu/wgsl/particles.js
var PARTICLE_DRAW = (
  /* wgsl */
  `
${FRAME}
${PARTICLE_STRUCT}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
@group(1) @binding(1) var tNoise : texture_2d<f32>;
@group(1) @binding(2) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) color : vec4f, @location(2) @interpolate(flat) shape : f32, @location(3) @interpolate(flat) own : f32 }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let pt = parts[ii];
  var o : VOut;
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  if (pt.life <= 0.0 || kind < 1) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  var col = vec4f(1.0); var shape = 0.0; var lit = 1.0;
  var fade = smoothstep(0.0, 0.4, pt.life);
  switch kind {
    case 1 { col = vec4f(F.pal[11].rgb, 0.55); shape = 4.0; }            // (dust is the colour of the place's storms)
    case 2 { col = vec4f(0.92, 0.94, 0.97, 0.85); }
    case 3 { shape = 1.0;
             // (the place gives the leaves their colour: autumn reds and golds in a forest, green and straw from palms)
             col = vec4f(mix(F.leaf.rgb, mix(mix(vec3f(0.80, 0.28, 0.06), vec3f(0.90, 0.62, 0.10), fract(own * 7.3)), vec3f(0.55, 0.16, 0.05), step(0.7, own)), F.leaf.a) * (0.75 + 0.5 * fract(own * 3.1)), 1.0); }
    case 4 { col = vec4f(0.55, 0.62, 0.72, 0.38); shape = 2.0; }
    case 5 { col = vec4f(1.6, 0.34, 0.03, 0.0); lit = 0.0; }
    case 6 { col = vec4f(0.85, 0.88, 0.92, 0.30); }
    case 7 { col = vec4f(0.30, 0.52, 0.66, 0.75); shape = 3.0; }
    // a flame is a plain small glow: yellow-white when new, orange, then red as it dies (many together make the fire)
    case 8 { let age = clamp(pt.life / 0.8, 0.0, 1.0);
             col = vec4f(mix(mix(vec3f(1.05, 0.10, 0.008), vec3f(1.9, 0.55, 0.045), smoothstep(0.1, 0.45, age)), vec3f(2.0, 1.0, 0.22), smoothstep(0.55, 0.98, age)) * 0.16, 0.0); lit = 0.0;
             fade = smoothstep(0.0, 0.15, pt.life); }
    case 9 { col = vec4f(0.05, 0.05, 0.055, 0.30); }
    // a petal: one of the place's three flower colours (its own number says which), a little lighter or darker each
    case 11 { shape = 5.0; let ci = i32(floor(own * 6.0)); let r = fract(own * 6.0);
              var pc = F.flora[min(ci, 2)].rgb;
              if (ci == 3) { pc = vec3f(0.95, 0.96, 0.98); shape = 6.0; }            // a dandelion's seed: a tuft of white down
              else if (ci == 4) { pc = vec3f(0.99, 0.99, 0.96); }                    // a daisy's petal
              else if (ci >= 5) { pc = vec3f(1.0, 0.76, 0.06); }                     // a sunflower's
              col = vec4f(pc * (0.82 + 0.36 * fract(r * 7.3)), select(1.0, 0.85, ci == 3)); }
    // a spark of a bolt (blue-white), a mote of bloom (green-gold) or a glint at the rim of a hole of space (violet): glows
    case 12 { lit = 0.0; col = select(vec4f(0.45, 0.95, 0.20, 0.0) * 0.5, vec4f(1.3, 1.5, 2.6, 0.0) * 0.8, own < 0.33);
              if (own > 0.66) { col = vec4f(1.0, 0.55, 2.2, 0.0) * 0.6; } fade = smoothstep(0.0, 0.25, pt.life); }
    // a chunk of rock; a red-hot one glows, darker as it cools
    case 13 { shape = 1.0; if (own < 0.5) { col = vec4f(0.20, 0.18, 0.16, 1.0); } else { lit = 0.0; col = vec4f(mix(vec3f(0.6, 0.08, 0.01), vec3f(2.2, 0.7, 0.12), clamp(pt.life / 3.0, 0.0, 1.0)), 0.0) * 0.7; } }
    // a drop of a geyser's jet
    case 14 { col = vec4f(0.62, 0.76, 0.88, 0.7); shape = 3.0; }
    // a blade of grass the wind has torn loose: the place's grass, green or straw, tumbling
    case 15 { shape = 1.0; col = vec4f(mix(F.grass[0].rgb, F.grass[1].rgb, fract(own * 5.7)) * (0.8 + 0.4 * fract(own * 13.1)), 1.0); }
    default { col = vec4f(0.80, 0.82, 0.86, 0.24); }
  }
  // sizes come from the rule shared with the count of what the particles cover: at least a pixel or two wide,
  // and never more than a set share of the picture, however near
  var lk = particleLook(kind, pt.life);
  // (where what the wind tears loose is dry grass, not leaves, it is a thin blade, not a flake)
  if (kind == 3 && F.leaf.a < 0.5) { lk.size = vec2f(0.025, 0.18); lk.minPx = 1.4; }
  let centre = F.viewProj * vec4f(pt.pos, 1.0);
  let px = centre.w * F.misc.w;                 // size of one pixel in metres at this distance
  var size = clamp(lk.size, vec2f(lk.minPx * px), vec2f(px * F.viewport.y * lk.maxFrac));
  // big soft puffs fade out right in front of the eye instead of filling the picture
  if (kind == 6 || (kind >= 8 && kind != 11)) { fade *= smoothstep(1.0, 4.0, centre.w); }
  if (kind == 1) { fade *= smoothstep(0.8, 2.5, centre.w); }                // and blown sand does not streak across the lens
  col.a *= fade; if (lit < 0.5) { col = vec4f(col.rgb * fade, 0.0); }
  if (fade <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  var right = F.camRight.xyz; var up = F.camUp.xyz;
  if (shape == 2.0) {                           // a streak along the way it falls
    up = normalize(pt.vel + vec3f(0.0, -0.001, 0.0));
    right = normalize(cross(up, F.cam.xyz - pt.pos));
  } else if (shape == 4.0) {                    // blown sand: a short streak along the way it flies, longer the faster
    let sp = length(pt.vel);
    if (sp > 1.5) {
      up = pt.vel / sp; right = normalize(cross(up, F.cam.xyz - pt.pos));
      size.y = min(min(size.y * (1.0 + sp * 0.45), 0.5), px * F.viewport.y * 0.035);
    }
    shape = 0.0;
  } else if (shape == 1.0 || shape == 5.0) {    // a leaf or a petal tumbles
    let a = F.cam.w * (2.0 + own * 5.0) * step(0.2, length(pt.vel)) + own * 40.0;
    let c = cos(a); let s = sin(a);
    let r2 = right * c + up * s; up = (up * c - right * s) * (0.35 + 0.65 * abs(cos(a * 0.7 + own * 9.0))); right = r2;
  }
  let world = pt.pos + right * corner.x * size.x + up * corner.y * size.y;
  o.pos = F.viewProj * vec4f(world, 1.0);
  o.uv = corner;
  // lit by the sun and the sky like everything else (a glow is its own light)
  var light = mix(vec3f(1.0), F.sunColor.rgb * F.sunColor.a * 0.55 + F.skyTop.rgb * 0.7 + F.skyHorizon.rgb * 0.3, lit);
  if (kind == 11) { light += F.sunColor.rgb * F.sunColor.a * 0.35 * pow(max(dot(normalize(pt.pos - F.cam.xyz), F.sunDir.xyz), 0.0), 3.0); }      // the sun shines through a petal
  o.color = vec4f(col.rgb * light, col.a);
  o.shape = shape; o.own = own;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var a = 1.0;
  let r = length(v.uv);
  let sh = i32(v.shape + 0.5);
  if (sh == 1) { a = step(abs(v.uv.x) * 1.5 + abs(v.uv.y), 1.0); }
  else if (sh == 5) { a = step(v.uv.x * v.uv.x + v.uv.y * v.uv.y * (0.75 + 0.5 * step(0.0, v.uv.y)), 1.0); }       // a petal: broad at one end
  // a dandelion's seed: a soft round tuft with a thin stalk hanging from it
  else if (sh == 6) { a = max(smoothstep(0.62, 0.25, length(v.uv - vec2f(0.0, 0.32))), step(abs(v.uv.x), 0.07) * step(v.uv.y, 0.3) * step(-0.95, v.uv.y) * 0.8); }
  else if (sh == 2) { a = (1.0 - abs(v.uv.x)) * (1.0 - v.uv.y * v.uv.y); }
  else if (sh == 3) { a = smoothstep(1.0, 0.75, r) * (0.75 + 0.5 * smoothstep(0.9, 0.2, distance(v.uv, vec2f(-0.3, 0.35)))); }
  else { a = smoothstep(1.0, 0.35, r); }
  if (v.color.a == 0.0) { return vec4f(v.color.rgb * a, 0.0); }        // glow: adds light
  return vec4f(v.color.rgb * v.color.a * a, v.color.a * a);
}
`
);

// src/gpu/cloudnoise.js
var GEN = (
  /* wgsl */
  `
struct G { size : vec4f, kind : vec4f }            // size: cells per side (x, y, z); kind.x: 0 shape, 1 detail, 2 weather
@group(0) @binding(0) var<uniform> P : G;
@group(0) @binding(1) var out3 : texture_storage_3d<rgba8unorm, write>;
@group(0) @binding(2) var out2 : texture_storage_2d<rgba8unorm, write>;

fn pcg3(v0 : vec3u) -> vec3u {
  var v = v0 * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
fn hash3(c : vec3i, seed : u32) -> vec3f { return vec3f(pcg3(vec3u(c + 4096) + vec3u(seed, seed * 7u, seed * 13u)) & vec3u(0xffffu)) / 65535.0; }
fn wrap(c : vec3i, n : i32) -> vec3i { return ((c % n) + n) % n; }
// Worley: 1 - distance to the nearest of a point per cell (cells per side n, tiling), 0..1, high near the points.
fn worley(p : vec3f, n : f32, seed : u32) -> f32 {
  let q = p * n; let id = vec3i(floor(q)); let f = fract(q);
  var md = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec3i(x, y, z);
    let d = vec3f(o) + hash3(wrap(id + o, i32(n)), seed) - f;
    md = min(md, dot(d, d));
  } } }
  return clamp(1.0 - sqrt(md), 0.0, 1.0);
}
fn worley2(p : vec2f, n : f32, seed : u32) -> f32 {
  let q = p * n; let id = vec2i(floor(q)); let f = fract(q);
  var md = 9.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2i(x, y);
    let h = hash3(vec3i(wrap(vec3i(id + o, 0), i32(n)).xy, 0), seed).xy;
    let d = vec2f(o) + h - f;
    md = min(md, dot(d, d));
  } }
  return clamp(1.0 - sqrt(md), 0.0, 1.0);
}
// Gradient noise, tiling with period n cells, -1..1 roughly.
fn grad(c : vec3i, n : i32, seed : u32) -> vec3f { return normalize(hash3(wrap(c, n), seed + 101u) * 2.0 - 1.0 + vec3f(1e-4)); }
fn perlin(p : vec3f, n : f32, seed : u32) -> f32 {
  let q = p * n; let i = vec3i(floor(q)); let f = fract(q); let N = i32(n);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var r = 0.0;
  let a = mix(mix(mix(dot(grad(i, N, seed), f), dot(grad(i + vec3i(1, 0, 0), N, seed), f - vec3f(1.0, 0.0, 0.0)), u.x),
                  mix(dot(grad(i + vec3i(0, 1, 0), N, seed), f - vec3f(0.0, 1.0, 0.0)), dot(grad(i + vec3i(1, 1, 0), N, seed), f - vec3f(1.0, 1.0, 0.0)), u.x), u.y),
              mix(mix(dot(grad(i + vec3i(0, 0, 1), N, seed), f - vec3f(0.0, 0.0, 1.0)), dot(grad(i + vec3i(1, 0, 1), N, seed), f - vec3f(1.0, 0.0, 1.0)), u.x),
                  mix(dot(grad(i + vec3i(0, 1, 1), N, seed), f - vec3f(0.0, 1.0, 1.0)), dot(grad(i + vec3i(1, 1, 1), N, seed), f - vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
  return a;
}
fn perlinFbm(p : vec3f, n : f32, seed : u32) -> f32 {
  var s = 0.0; var amp = 0.5; var f = n;
  for (var k = 0u; k < 4u; k++) { s += perlin(p, f, seed + k) * amp; amp *= 0.5; f *= 2.0; }
  return s * 0.5 + 0.5;
}
fn worleyFbm(p : vec3f, n : f32, seed : u32) -> f32 {
  return worley(p, n, seed) * 0.625 + worley(p, n * 2.0, seed + 1u) * 0.25 + worley(p, n * 4.0, seed + 2u) * 0.125;
}
// (both spread over the whole 0..1 the texture holds: a sum of octaves keeps to the middle of it by itself)
fn nP(x : f32) -> f32 { return clamp((x - 0.37) / 0.26, 0.0, 1.0); }
fn nW(x : f32) -> f32 { return clamp((x - 0.28) / 0.40, 0.0, 1.0); }

@compute @workgroup_size(4, 4, 4) fn main3(@builtin(global_invocation_id) id : vec3u) {
  let n = vec3u(P.size.xyz);
  if (any(id >= n)) { return; }
  let p = (vec3f(id) + 0.5) / P.size.xyz;
  if (P.kind.x < 0.5) {
    // the shape: Perlin's soft hills given the billows of Worley's cells
    let w = nW(worleyFbm(p, 4.0, 11u));
    let pf = nP(perlinFbm(p, 4.0, 3u));
    let pw = clamp(pf * 0.5 + w * 0.7 - 0.1, 0.0, 1.0);
    textureStore(out3, id, vec4f(pw, nW(worleyFbm(p, 8.0, 21u)), nW(worleyFbm(p, 16.0, 31u)), nW(worleyFbm(p, 32.0, 41u))));
  } else {
    textureStore(out3, id, vec4f(nW(worleyFbm(p, 4.0, 51u)), nW(worleyFbm(p, 8.0, 61u)), nW(worleyFbm(p, 16.0, 71u)), nP(perlinFbm(p, 4.0, 81u))));
  }
}
@compute @workgroup_size(8, 8) fn main2(@builtin(global_invocation_id) id : vec3u) {
  let n = vec2u(P.size.xy);
  if (any(id.xy >= n)) { return; }
  let p = (vec2f(id.xy) + 0.5) / P.size.xy;
  let p3 = vec3f(p, 0.37);
  // cells (one cloud each, roughly), of two sizes, bunched by slow noise
  let c1 = worley2(p, 24.0, 5u); let c2 = worley2(p + 0.31, 48.0, 9u);
  let slow = nP(perlinFbm(p3, 3.0, 17u));
  let cells = clamp(c1 * 0.75 + c2 * 0.35 - 0.05, 0.0, 1.0);
  textureStore(out2, id.xy, vec4f(cells, nP(perlinFbm(p3 + 0.2, 4.0, 23u)), slow, nP(perlinFbm(p3 + 0.5, 16.0, 29u))));
}
`
);
var DOWN = (
  /* wgsl */
  `
@group(0) @binding(0) var src : texture_3d<f32>;
@group(0) @binding(1) var dst : texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (any(id >= textureDimensions(dst))) { return; }
  var s = vec4f(0.0);
  for (var k = 0u; k < 8u; k++) { s += textureLoad(src, id * 2u + vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u), 0); }
  textureStore(dst, id, s * 0.125);
}
`
);
var DOWN2 = (
  /* wgsl */
  `
@group(0) @binding(0) var src : texture_2d<f32>;
@group(0) @binding(1) var dst : texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (any(id.xy >= textureDimensions(dst))) { return; }
  var s = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) { s += textureLoad(src, id.xy * 2u + vec2u(k & 1u, k >> 1u), 0); }
  textureStore(dst, id.xy, s * 0.25);
}
`
);
async function makeCloudNoise(device) {
  const use = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
  const mips = (n) => Math.floor(Math.log2(n)) + 1;
  const shape = device.createTexture({ label: "cloud shape", size: [64, 64, 64], dimension: "3d", format: "rgba8unorm", mipLevelCount: mips(64), usage: use });
  const detail = device.createTexture({ label: "cloud detail", size: [32, 32, 32], dimension: "3d", format: "rgba8unorm", mipLevelCount: mips(32), usage: use });
  const weather2 = device.createTexture({ label: "cloud weather", size: [256, 256], format: "rgba8unorm", mipLevelCount: mips(256), usage: use });
  const dummy3 = device.createTexture({ size: [1, 1, 1], dimension: "3d", format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING });
  const dummy2 = device.createTexture({ size: [1, 1], format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING });
  const lGen = layout(device, "cloud noise", [L.ubo(0, "c"), L.store(1, "rgba8unorm", "3d"), L.store(2, "rgba8unorm", "2d")]);
  const p3 = await computePipeline(device, "cloud noise 3d", [lGen], GEN, "main3");
  const p2 = await computePipeline(device, "cloud noise 2d", [lGen], GEN, "main2");
  const lDown = layout(device, "cloud noise mips", [L.tex(0, "c", "float", "3d"), L.store(1, "rgba8unorm", "3d")]);
  const pDown = await computePipeline(device, "cloud noise mips", [lDown], DOWN);
  const lDown2 = layout(device, "cloud weather mips", [L.tex(0, "c", "float", "2d"), L.store(1, "rgba8unorm", "2d")]);
  const pDown2 = await computePipeline(device, "cloud weather mips", [lDown2], DOWN2);
  const ubos = [];
  const enc = device.createCommandEncoder({ label: "cloud noise" });
  const gen = (tex, kind, n, is3) => {
    const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    ubos.push(u);
    device.queue.writeBuffer(u, 0, new Float32Array([n, n, is3 ? n : 1, 0, kind, 0, 0, 0]));
    const v = tex.createView({ baseMipLevel: 0, mipLevelCount: 1 });
    const bg = bindGroup(device, "cloud noise", lGen, [u, is3 ? v : dummy3.createView(), is3 ? dummy2.createView() : v]);
    const pass = enc.beginComputePass();
    pass.setPipeline(is3 ? p3 : p2);
    pass.setBindGroup(0, bg);
    if (is3) pass.dispatchWorkgroups(n / 4, n / 4, n / 4);
    else pass.dispatchWorkgroups(n / 8, n / 8);
    pass.end();
    for (let m = 1; m < tex.mipLevelCount; m++) {
      const s = tex.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }), d = tex.createView({ baseMipLevel: m, mipLevelCount: 1 });
      const dn = Math.max(1, n >> m);
      const pd = enc.beginComputePass();
      pd.setPipeline(is3 ? pDown : pDown2);
      pd.setBindGroup(0, bindGroup(device, "mip", is3 ? lDown : lDown2, [s, d]));
      if (is3) pd.dispatchWorkgroups(Math.ceil(dn / 4), Math.ceil(dn / 4), Math.ceil(dn / 4));
      else pd.dispatchWorkgroups(Math.ceil(dn / 8), Math.ceil(dn / 8));
      pd.end();
    }
  };
  gen(shape, 0, 64, true);
  gen(detail, 1, 32, true);
  gen(weather2, 2, 256, false);
  device.queue.submit([enc.finish()]);
  await device.queue.onSubmittedWorkDone();
  for (const u of ubos) u.destroy();
  dummy3.destroy();
  dummy2.destroy();
  shape.view = shape.createView();
  detail.view = detail.createView();
  weather2.view = weather2.createView();
  return { shape, detail, weather: weather2 };
}

// src/gpu/timer.js
var GpuTimer = class {
  constructor(device, names) {
    this.device = device;
    this.names = names;
    this.n = names.length;
    this.querySet = device.createQuerySet({ label: "pass times", type: "timestamp", count: this.n * 2 });
    this.resolveBuf = device.createBuffer({ label: "pass times", size: this.n * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.read = [0, 1, 2].map(() => ({ buf: device.createBuffer({ size: this.n * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false, ran: new Uint8Array(this.n), frame: 0 }));
    this.desc = names.map((_, i) => ({ timestampWrites: { querySet: this.querySet, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } }));
    this.ran = new Uint8Array(this.n);
    this.ms = new Float32Array(this.n);
    this.busy = 0;
    this.frame = 0;
    this.onResult = null;
    this._pending = null;
  }
  index(name) {
    return this.names.indexOf(name);
  }
  begin() {
    this.ran.fill(0);
  }
  // The descriptor for a compute pass in this slot (also marks the slot as used this frame).
  compute(i) {
    this.ran[i] = 1;
    return this.desc[i];
  }
  // Adds the time stamps of this slot to a render pass descriptor (done once, while loading).
  attach(passDesc, i) {
    passDesc.timestampWrites = this.desc[i].timestampWrites;
  }
  mark(i) {
    this.ran[i] = 1;
  }
  resolve(enc, frameNo) {
    enc.resolveQuerySet(this.querySet, 0, this.n * 2, this.resolveBuf, 0);
    this._pending = null;
    for (const r of this.read) if (!r.busy) {
      enc.copyBufferToBuffer(this.resolveBuf, 0, r.buf, 0, this.n * 16);
      r.ran.set(this.ran);
      r.frame = frameNo;
      this._pending = r;
      break;
    }
  }
  afterSubmit() {
    const r = this._pending;
    if (!r) return;
    this._pending = null;
    r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => {
      const t = new BigInt64Array(r.buf.getMappedRange());
      let sum = 0;
      for (let i = 0; i < this.n; i++) {
        const d = r.ran[i] ? Number(t[i * 2 + 1] - t[i * 2]) / 1e6 : 0;
        this.ms[i] = d > 0 && d < 1e3 ? d : 0;
        sum += this.ms[i];
      }
      r.buf.unmap();
      r.busy = false;
      this.busy = sum;
      this.frame = r.frame;
      if (this.onResult) this.onResult(r.frame, this.ms, sum);
    }, () => {
      r.busy = false;
    });
  }
  destroy() {
    this.querySet.destroy();
    this.resolveBuf.destroy();
    for (const r of this.read) r.buf.destroy();
  }
};

// src/gpu/unit.js
var N = 512;
var CODE = (
  /* wgsl */
  `
@group(0) @binding(0) var tA : texture_2d<f32>;
@group(0) @binding(1) var tB : texture_2d<f32>;
@group(0) @binding(2) var oA : texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var oB : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy); let m = vec2i(${N - 1});
  if (p.x > m.x || p.y > m.y) { return; }
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let a = textureLoad(tA, p, 0); let b = textureLoad(tB, p, 0);
  let an = textureLoad(tA, pL, 0) + textureLoad(tA, pR, 0) + textureLoad(tA, pD, 0) + textureLoad(tA, pU, 0);
  let bn = textureLoad(tB, pL, 0) + textureLoad(tB, pR, 0) + textureLoad(tB, pD, 0) + textureLoad(tB, pU, 0);
  textureStore(oA, p, mix(a, an * 0.25, 0.2) * 0.999 + b * 0.001);
  textureStore(oB, p, mix(b, bn * 0.25, 0.2) * 0.999 + a * 0.001);
}
`
);
var LoadUnit = class {
  constructor(device) {
    this.device = device;
  }
  async load() {
    const d = this.device;
    this.tex = [0, 1, 2, 3].map((i) => texture2D(d, "load unit " + i, N, N, "rgba16float", USE.sim));
    const lay = layout(d, "load unit", [L.tex(0, "c"), L.tex(1, "c"), L.store(2, "rgba16float"), L.store(3, "rgba16float")]);
    this.pipeline = await computePipeline(d, "load unit", [lay], CODE);
    this.groups = [
      bindGroup(d, "load unit 0", lay, [this.tex[0].view, this.tex[1].view, this.tex[2].view, this.tex[3].view]),
      bindGroup(d, "load unit 1", lay, [this.tex[2].view, this.tex[3].view, this.tex[0].view, this.tex[1].view])
    ];
    this.flip = 0;
  }
  // Adds n units of load to the frame, as one compute pass.
  run(enc, n, desc) {
    const pass = enc.beginComputePass(desc);
    pass.setPipeline(this.pipeline);
    for (let i = 0; i < n; i++) {
      pass.setBindGroup(0, this.groups[this.flip]);
      pass.dispatchWorkgroups(N / 8, N / 8);
      this.flip = 1 - this.flip;
    }
    pass.end();
  }
  destroy() {
    for (const t of this.tex || []) t.destroy();
  }
};

// src/gpu/engine.js
var RES_STEPS = [1, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];
var CLOUD_STEPS = [30, 22, 15];
var SHADOW_N = 256;
var SHADOW_TEXEL = 90;
var MAX_CANVAS_PIXELS = 3e6;
var Engine = class {
  constructor(gpu2) {
    this.gpu = gpu2;
    this.device = gpu2.device;
    this.resLevel = 2;
    this.plantReach = 1;
    this.counts = { passes: 0, draws: 0, tris: 0, instances: 0 };
    this.frameNo = 0;
    this.time = 0;
    this.onGpuDone = null;
    this.parts = { sim: true, terrain: true, figure: true, sky: true, particles: true, clouds: true, plants: true, flowers: true, grass: true, folk: true };
    this._afterSubmit = null;
  }
  async load(map2, progress = () => {
  }) {
    const { device, gpu: gpu2 } = this;
    this.map = map2;
    progress(0.05, "Sending the land to the graphics chip");
    const cv = gpu2.canvas;
    let dpr = Math.min(window.devicePixelRatio || 1, 4);
    const cssW = Math.max(1, cv.clientWidth), cssH = Math.max(1, cv.clientHeight);
    if (cssW * cssH * dpr * dpr > MAX_CANVAS_PIXELS) dpr = Math.sqrt(MAX_CANVAS_PIXELS / (cssW * cssH));
    this.cw = Math.max(16, Math.round(cssW * dpr));
    this.ch = Math.max(16, Math.round(cssH * dpr));
    if (!gpu2.readback) {
      cv.width = this.cw;
      cv.height = this.ch;
    }
    this.hdrFormat = gpu2.features.has("rg11b10ufloat-renderable") ? "rg11b10ufloat" : "rgba16float";
    this.color = texture2D(device, "picture", this.cw, this.ch, this.hdrFormat, USE.target);
    this.depth = texture2D(device, "depth", this.cw, this.ch, "depth32float", GPUTextureUsage.RENDER_ATTACHMENT);
    this.cloudDiv = 4;
    this.cloudW = Math.ceil(this.cw / this.cloudDiv);
    this.cloudH = Math.ceil(this.ch / this.cloudDiv);
    this.histW = Math.max(this.cloudW, SHADOW_N);
    this.histH = Math.max(this.cloudH, SHADOW_N);
    const layered = (label, w, h, n) => {
      const t = device.createTexture({ label, size: [w, h, n], format: "rgba16float", usage: USE.target });
      t.layers = [];
      for (let l = 0; l < n; l++) t.layers.push(t.createView({ dimension: "2d", baseArrayLayer: l, arrayLayerCount: 1 }));
      t.view = t.createView({ dimension: "2d-array" });
      return t;
    };
    this.cloudMarch = layered("cloud march", this.cloudW, this.cloudH, 2);
    this.cloudHist = [layered("clouds a", this.histW, this.histH, 3), layered("clouds b", this.histW, this.histH, 3)];
    this.cloudCur = 0;
    this.cloudPrev = null;
    this.cloudQuality = 0;
    if (gpu2.readback) this.presentTex = texture2D(device, "present", this.cw, this.ch, "rgba8unorm", USE.targetRead);
    this.sim = new Sim(gpu2);
    await this.sim.load(map2, (f, text) => progress(0.05 + f * 0.5, text));
    progress(0.6, "Preparing the picture");
    this.frameUBO = uniformBuffer(device, "frame", FRAME_FLOATS);
    this.sLin = device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
    this.sLinClamp = this.sLin;
    this.sRep = device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" });
    this.sCloudPic = device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
    this.lFrame = layout(device, "frame", [L.ubo(0, "vf"), L.tex(1, "vf", "float", "2d-array"), L.samp(2, "vf")]);
    this.bgFrames = this.cloudHist.map((t, i) => bindGroup(device, "frame " + i, this.lFrame, [this.frameUBO, t.view, this.sCloudPic]));
    this.bgFrame = this.bgFrames[0];
    const P = map2.meta.palette || {}, dustC = map2.meta.sky && map2.meta.sky.dust || [0.8, 0.6, 0.4];
    const pal = [
      [...P.rockDark || [0.5, 0.25, 0.14], P.banding === void 0 ? 1 : P.banding],
      P.rockLight || [0.72, 0.45, 0.27],
      P.rockPale || [0.8, 0.6, 0.4],
      P.earthDark || [0.36, 0.23, 0.15],
      P.earthLight || [0.5, 0.36, 0.24],
      P.sandDark || [0.62, 0.33, 0.15],
      P.sandLight || [0.78, 0.5, 0.25],
      P.gravelDark || [0.4, 0.31, 0.24],
      P.gravelLight || [0.52, 0.42, 0.33],
      P.turfDry || [0.52, 0.42, 0.2],
      P.turfGreen || [0.2, 0.3, 0.09],
      dustC
    ];
    this.palette = new Float32Array(48);
    pal.forEach((c, i) => {
      this.palette[i * 4] = c[0];
      this.palette[i * 4 + 1] = c[1];
      this.palette[i * 4 + 2] = c[2];
      this.palette[i * 4 + 3] = c[3] || 0;
    });
    const fw = map2.meta.flowers || {};
    this.flora = new Float32Array(24);
    if (fw) {
      const fc = fw.colors || [[1, 0.72, 0.1], [0.8, 0.16, 0.5], [0.98, 0.93, 0.78]];
      for (let i = 0; i < 3; i++) this.flora.set(fc[i], i * 4);
      this.flora[3] = 1;
      this.flora[7] = fw.cup === void 0 ? 0.2 : fw.cup;
      this.flora[11] = fw.head || 0.085;
      this.flora.set(fw.centre || [0.45, 0.25, 0.05], 12);
      this.flora[15] = fw.height || 0.34;
      this.flora.set(fw.stem || [0.2, 0.3, 0.1], 16);
    }
    this.farView = new Float32Array(12);
    {
      const id = map2.meta.id, kinds = { desert: [[0.17, 0.27, 0.08], 70, 750, 0.25, [2, 0, 0, 0]], snow: [[0.05, 0.1, 0.05], 420, 1400, 0.85, [0, 1.5, 0.05, 1]], prairie: [[0.17, 0.22, 0.08], 45, 900, 0, [0, 0, 0.8, 1]] }, kd = kinds[id];
      if (kd) {
        const n = map2.n, g = map2.ground, ly = map2.layers, band = Math.max(2, Math.round(n * 0.02));
        let sum = 0, cnt = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i < band || j < band || i >= n - band || j >= n - band) {
          const k = j * n + i;
          sum += g[k] + ly[k * 4] + ly[k * 4 + 1];
          cnt++;
        }
        this.farView.set(kd[0], 0);
        this.farView[3] = 1;
        this.farView[4] = sum / cnt;
        this.farView[5] = kd[1];
        this.farView[6] = kd[2];
        this.farView[7] = kd[3];
        this.farView.set(kd[4], 8);
        if (map2.world) this.farView[6] = 0;
      }
    }
    this.grass = new Float32Array(8);
    {
      const gs = map2.meta.grass || {};
      this.grass.set(gs.green || [0.16, 0.3, 0.07], 0);
      this.grass.set(gs.dry || [0.56, 0.5, 0.22], 4);
      this.grass[7] = 1;
    }
    const W = map2.world || null;
    this.lod = new TerrainLOD(map2, W);
    {
      let lo = 1e9, hi = -1e9;
      const g = map2.ground;
      for (let k = 0; k < g.length; k += 7) {
        if (g[k] < lo) lo = g[k];
        if (g[k] > hi) hi = g[k];
      }
      if (W) {
        const f = new Float32Array(W.coarse.data.buffer);
        for (let k = 0; k < f.length; k += 4 * 5) {
          if (f[k] < lo) lo = f[k];
          if (f[k] > hi) hi = f[k];
        }
      }
      this.lod.yMin = lo - 30;
      this.lod.yMax = hi + 60;
    }
    {
      const cn2 = W ? W.coarse.n : 1;
      this.worldTex = texture2D(device, "the world, coarsely", cn2, cn2, "rgba32uint", USE.sampled);
      device.queue.writeTexture({ texture: this.worldTex }, W ? W.coarse.data : new Uint32Array(4), { bytesPerRow: cn2 * 16 }, [cn2, cn2]);
    }
    this.worldPos = new Float32Array([W ? W.x0 : 0, W ? W.z0 : 0, W ? W.size : 0, W ? 1 : 0]);
    this.sim.worldPos = this.worldPos;
    const verts = new Float32Array((GRID + 1) * (GRID + 1) * 2);
    for (let j = 0, k = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
      verts[k++] = i;
      verts[k++] = j;
    }
    const idx = new Uint16Array(GRID * GRID * 6);
    for (let j = 0, k = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1;
      if (i + j & 1) {
        idx[k++] = a;
        idx[k++] = c;
        idx[k++] = b;
        idx[k++] = b;
        idx[k++] = c;
        idx[k++] = d;
      } else {
        idx[k++] = a;
        idx[k++] = c;
        idx[k++] = d;
        idx[k++] = a;
        idx[k++] = d;
        idx[k++] = b;
      }
    }
    this.gridVB = device.createBuffer({ label: "grid", size: verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.gridVB, 0, verts);
    this.gridIB = device.createBuffer({ label: "grid index", size: idx.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.gridIB, 0, idx);
    this.gridIndexCount = idx.length;
    this.instVB = device.createBuffer({ label: "terrain instances", size: this.lod.inst.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this.painted = (this.look || map2.meta.look || "plain") !== "plain";
    const pn = map2.paint ? map2.n : 1;
    this.paintTex = texture2D(device, "ground kinds", pn, pn, "rgba8unorm", USE.still);
    device.queue.writeTexture({ texture: this.paintTex }, map2.paint || new Uint8Array(4), { bytesPerRow: pn * 4 }, [pn, pn]);
    const noise = makeNoise(256);
    this.noiseTex = device.createTexture({ label: "noise", size: [256, 256], format: "rgba8unorm", mipLevelCount: noise.length, usage: USE.sampled });
    noise.forEach((d, i) => device.queue.writeTexture({ texture: this.noiseTex, mipLevel: i }, d, { bytesPerRow: (256 >> i) * 4 }, [256 >> i, 256 >> i]));
    this.noiseTex.view = this.noiseTex.createView();
    this.sTri = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" });
    this.lTerrain = layout(device, "terrain fields", [
      L.tex(0, "v", "unfilterable-float"),
      L.tex(1, "v", "unfilterable-float"),
      L.tex(2, "f"),
      L.tex(3, "f"),
      L.tex(4, "f"),
      L.samp(5, "vf"),
      L.tex(6, "f"),
      L.tex(7, "v", "float", "3d"),
      L.tex(8, "f"),
      L.samp(9, "f"),
      L.tex(10, "f"),
      L.tex(11, "f"),
      L.tex(12, "f"),
      L.tex(13, "vf"),
      L.samp(14, "vf"),
      L.tex(15, "f"),
      L.tex(16, "f"),
      L.tex(17, "f"),
      L.tex(18, "f"),
      L.tex(19, "f"),
      L.tex(20, "vf", "uint")
    ]);
    this.bgTerrain = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgTerrain.push(bindGroup(
      device,
      `terrain fields ${k}.${c}`,
      this.lTerrain,
      [
        this.sim.viewAt("H", c, k),
        this.sim.viewAt("D", c, k),
        this.sim.viewAt("L", c, k),
        this.sim.viewAt("S", c, k),
        this.sim.viewAt("X", c, k),
        this.sLin,
        this.sim.viewAt("K", c, k),
        this.sim.viewAt("C", c, k),
        this.sim.viewAt("Fi", c, k),
        this.sRep,
        this.sim.viewAt("V", c, k),
        this.sim.viewAt("Sh", c, k),
        this.paintTex.view,
        this.noiseTex.view,
        this.sTri,
        this.sim.viewAt("wind", c, k),
        this.sim.viewAt("E", c, k),
        this.sim.viewAt("B", c, k),
        this.sim.tKind.view,
        this.sim.viewAt("Gr", c, k),
        this.worldTex.view
      ]
    ));
    const depthState = { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater" };
    this.pTerrain = await renderPipeline(device, "terrain", [this.lFrame, this.lTerrain], this.painted ? TERRAIN_PAINTED : TERRAIN, {
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] },
        { arrayStride: 16, stepMode: "instance", attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }] }
      ],
      targets: [{ format: this.hdrFormat }],
      depth: depthState,
      cullMode: "back"
    });
    this.plants = new Plants(this);
    await this.plants.load(map2, this.hdrFormat, depthState);
    this.flowers = new Flowers(this);
    await this.flowers.load(map2, this.hdrFormat, depthState);
    this._seen = (x, z, s) => this.lod._visible(x, z, s);
    progress(0.8, "Preparing the sky");
    this.pSky = await renderPipeline(device, "sky", [this.lFrame], SKY_PASS, {
      targets: [{ format: this.hdrFormat }],
      depth: { format: "depth32float", depthWriteEnabled: false, depthCompare: "equal" }
    });
    this.cloudNoise = await makeCloudNoise(device);
    this.groundMean = this._windowGround();
    this._groundAt = null;
    this.sRepTri = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" });
    this.lCloud = layout(device, "cloud march", [L.tex(0, "f", "float", "3d"), L.tex(1, "f", "float", "3d"), L.tex(2, "f", "float", "3d"), L.tex(3, "f"), L.samp(4, "f"), L.samp(5, "f")]);
    this.bgCloud = [];
    const cn = this.cloudNoise;
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgCloud.push(bindGroup(
      device,
      `cloud march ${k}.${c}`,
      this.lCloud,
      [this.sim.viewAt("C", c, k), cn.shape.view, cn.detail.view, cn.weather.view, this.sLinClamp, this.sRepTri]
    ));
    const f16 = { format: "rgba16float" }, none = { format: "rgba16float", writeMask: 0 };
    this.pCloud = await renderPipeline(device, "cloud march", [this.lFrame, this.lCloud], CLOUD_MARCH, { targets: [f16, f16] });
    this.cloudUBO = uniformBuffer(device, "cloud history", 32);
    this.lResolve = layout(device, "cloud history", [L.tex(0, "f", "float", "2d-array"), L.ubo(1, "f")]);
    this.bgResolve = bindGroup(device, "cloud history", this.lResolve, [this.cloudMarch.view, this.cloudUBO]);
    this.pResolve = await renderPipeline(device, "cloud history", [this.lFrame, this.lResolve], CLOUD_RESOLVE, { targets: [f16, f16, none] });
    this.pShadow = await renderPipeline(device, "cloud shadow", [this.lFrame, this.lCloud, this.lResolve], CLOUD_SHADOW, { targets: [none, none, f16] });
    this._cloudPass = { label: "clouds", colorAttachments: this.cloudMarch.layers.map((v) => ({ view: v, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] })) };
    this._resolvePass = this.cloudHist.map((t) => ({ label: "cloud history", colorAttachments: t.layers.map((v, l) => ({ view: v, loadOp: "clear", storeOp: "store", clearValue: l === 0 ? [0, 0, 0, 1] : l === 1 ? [0, 0, 0, 0] : [1, 1, 1, 1] })) }));
    this.skyFx = { storm: new Float32Array(4), whirl: new Float32Array(4), push: new Float32Array(4), lag: new Float32Array(4) };
    this._prevVP = new Float32Array(16);
    this._prevCU = new Float32Array(4);
    this._prevWorld = [0, 0];
    this._prevCam = [0, 0, 0];
    this.cloudDrift = [0, 0];
    const fig = buildFigure();
    this.figVB = device.createBuffer({ label: "figure", size: fig.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figVB, 0, fig.vertices);
    this.figIB = device.createBuffer({ label: "figure index", size: Math.ceil(fig.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figIB, 0, fig.indices);
    this.figCount = fig.indices.length;
    this.figUBO = uniformBuffer(device, "figure", 8);
    this.lFig = layout(device, "figure", [L.ubo(0, "vf"), L.tex(1, "f"), L.samp(2, "f")]);
    this.bgFig = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgFig.push(bindGroup(device, `figure ${k}.${c}`, this.lFig, [this.figUBO, this.sim.viewAt("Sh", c, k), this.sLin]));
    this.pFig = await renderPipeline(device, "figure", [this.lFrame, this.lFig], FIGURE, {
      buffers: [{ arrayStride: 28, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x3" }, { shaderLocation: 2, offset: 24, format: "float32" }] }],
      targets: [{ format: this.hdrFormat }],
      depth: depthState,
      cullMode: "back"
    });
    this.folk = new FolkDraw(this);
    await this.folk.load(map2, this.hdrFormat, depthState);
    this.lParts = layout(device, "particles draw", [L.buf(0, "v", true), L.tex(1, "f"), L.samp(2, "f")]);
    this.bgParts = bindGroup(device, "particles draw", this.lParts, [this.sim.particleBuf, this.noiseTex.view, this.sTri]);
    this.pParts = await renderPipeline(device, "particles draw", [this.lFrame, this.lParts], PARTICLE_DRAW, {
      topology: "triangle-strip",
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }],
      depth: { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" }
    });
    this.lDevil = layout(device, "devils", [L.tex(0, "f"), L.samp(1, "f")]);
    this.bgDevil = bindGroup(device, "devils", this.lDevil, [this.noiseTex.view, this.sTri]);
    this.pDevil = await renderPipeline(device, "devils", [this.lFrame, this.lDevil], DEVILS, {
      topology: "triangle-strip",
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }],
      depth: { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" }
    });
    this.pStreaks = await renderPipeline(device, "bolts and portals", [this.lFrame], STREAKS, {
      topology: "triangle-strip",
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }],
      depth: { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" }
    });
    this._rings = new Float32Array(16);
    this._times = new Float32Array(16);
    this.pHole = await renderPipeline(device, "black hole", [this.lFrame, this.lDevil], HOLE2, {
      topology: "triangle-strip",
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }],
      depth: { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" }
    });
    this.postUBO = uniformBuffer(device, "post", 8);
    this.lPost = layout(device, "post", [L.ubo(0, "f"), L.tex(1, "f"), L.samp(2, "f")]);
    this.bgPost = bindGroup(device, "post", this.lPost, [this.postUBO, this.color.view, this.sLin]);
    this.pPost = await renderPipeline(device, "post", [this.lPost], POST, { targets: [{ format: gpu2.format }] });
    this._mainPass = {
      label: "picture",
      colorAttachments: [{ view: this.color.view, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.view, depthLoadOp: "clear", depthStoreOp: "discard", depthClearValue: 0 }
    };
    this._finalPass = { label: "to screen", colorAttachments: [{ view: null, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }] };
    this.unit = new LoadUnit(device);
    await this.unit.load();
    this.loadUnits = 0;
    this.timer = null;
    if (gpu2.features.has("timestamp-query") && !this.noTimer) {
      const names = [...this.sim.stages.map((st) => "sim: " + st.name), "pass: clouds", "pass: picture", "pass: to screen", "load units", "pass: cloud history"];
      this.timer = new GpuTimer(device, names);
      const nS = this.sim.stages.length;
      this.timer.attach(this._cloudPass, nS);
      this.timer.attach(this._mainPass, nS + 1);
      this.timer.attach(this._finalPass, nS + 2);
      for (const d of this._resolvePass) this.timer.attach(d, nS + 4);
      this._tCloud = nS;
      this._tMain = nS + 1;
      this._tFinal = nS + 2;
      this._tUnit = nS + 3;
      this._tResolve = nS + 4;
      this.clockSlot = names.indexOf("sim: water depth");
    }
    progress(1, "Ready");
  }
  setResolution(level) {
    this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, level));
  }
  // The size of the picture being drawn: an even number of pixels each way, and never more than the targets hold.
  // (The phone's canvas is 2809 wide: rounding that to an even number upward asked for one pixel too many, and
  // the GPU refused every frame at full sharpness. Rounding is downward now, and capped.)
  get renderW() {
    return Math.min(this.cw, Math.max(8, Math.floor(this.cw * RES_STEPS[this.resLevel] / 2) * 2));
  }
  get renderH() {
    return Math.min(this.ch, Math.max(8, Math.floor(this.ch * RES_STEPS[this.resLevel] / 2) * 2));
  }
  megapixels() {
    return this.renderW * this.renderH / 1e6;
  }
  // scene: { camera, player, dt, sky: { sunDir, sunColor, skyTop, skyHorizon, fog } }
  frame(scene2) {
    const { device, gpu: gpu2 } = this;
    if (gpu2.lost) return;
    const cam = scene2.camera, w = this.renderW, h = this.renderH;
    this.frameNo++;
    this.time += scene2.dt;
    const nInst = this.parts.terrain ? this.lod.select(cam.viewProj, cam.x, cam.z) : 0;
    if (nInst) device.queue.writeBuffer(this.instVB, 0, this.lod.inst, 0, nInst * 4);
    this.flowers.markGrown(scene2.world.brushes);
    if (!(this.parts.plants && nInst)) {
      this.flowers.fade = 0;
      this.flowers.fade2 = 0;
      this.flowers.fade3 = 0;
    }
    if (this.parts.plants && nInst) this.flowers.prepare(cam, scene2.world.cam, this.lod._planes, this.plantReach);
    else {
      this.flowers.count = 0;
      this.flowers.count2 = 0;
      this.flowers.count3 = 0;
      this.sim.floraOn = false;
      this.sim.giantsOn = false;
      this.sim.grassOn = false;
    }
    const u = this.frameUBO.data, sky = scene2.sky;
    u.set(cam.viewProj, 0);
    u.set(cam.invViewProj, 16);
    u[32] = cam.x;
    u[33] = cam.y;
    u[34] = cam.z;
    u[35] = this.time;
    u[36] = sky.sunDir[0];
    u[37] = sky.sunDir[1];
    u[38] = sky.sunDir[2];
    u[40] = sky.sunColor[0];
    u[41] = sky.sunColor[1];
    u[42] = sky.sunColor[2];
    u[43] = sky.sunColor[3];
    u[44] = sky.skyTop[0];
    u[45] = sky.skyTop[1];
    u[46] = sky.skyTop[2];
    u[48] = sky.skyHorizon[0];
    u[49] = sky.skyHorizon[1];
    u[50] = sky.skyHorizon[2];
    u[52] = sky.fog[0];
    u[53] = sky.fog[1];
    u[54] = sky.fog[2];
    u[55] = sky.fog[3];
    u[56] = this.map.size;
    u[57] = this.map.cell;
    u[58] = this.map.n;
    u[59] = this.map.meta.seaLevel;
    u[60] = w;
    u[61] = h;
    u[62] = 1 / w;
    u[63] = 1 / h;
    u[64] = this.lod.range0;
    u[65] = 0.7;
    u[68] = scene2.player.x;
    u[69] = scene2.player.y;
    u[70] = scene2.player.z;
    u[71] = scene2.player.yaw;
    u[72] = this.frameNo;
    u[73] = scene2.dt;
    u[74] = 1;
    u[75] = 2 * Math.tan(cam.fov / 2) / h;
    u[84] = 128;
    u[85] = (this.sim.fineOrigin[0] + 256) * 0.25;
    u[86] = (this.sim.fineOrigin[1] + 256) * 0.25;
    u[76] = cam.view[0];
    u[77] = cam.view[4];
    u[78] = cam.view[8];
    u[80] = cam.view[1];
    u[81] = cam.view[5];
    u[82] = cam.view[9];
    const wnd = scene2.world.wind, wsp = Math.hypot(wnd[0], wnd[1]) || 1;
    const wb = scene2.world.windBase || wnd, wbl = Math.hypot(wb[0], wb[1]) || 1;
    u[88] = wb[0] / wbl;
    u[89] = wb[1] / wbl;
    u[90] = wsp;
    u[91] = scene2.world.gust || 0;
    if (scene2.world.drift) u.set(scene2.world.drift, 364);
    u[92] = scene2.storm || 0;
    u[93] = sky.hazeHeight || 260;
    u[94] = sky.hazeFloor || 0;
    u[95] = this.plantReach;
    u[96] = sky.skyMid[0];
    u[97] = sky.skyMid[1];
    u[98] = sky.skyMid[2];
    if (scene2.whirls) {
      u.set(scene2.whirls, 100);
      u.set(scene2.whirlY, 124);
      u.set(scene2.whirlOn, 128);
    }
    if (scene2.reticle) u.set(scene2.reticle, 116);
    const lf = sky.leaf || [0.8, 0.4, 0.08, 1];
    u[132] = lf[0];
    u[133] = lf[1];
    u[134] = lf[2];
    u[135] = lf[3];
    u.set(this.sim.streams, 136);
    if (scene2.hole) u.set(scene2.hole, 168);
    u.set(this.palette, 176);
    const fx2 = scene2.fx;
    if (fx2) {
      u.set(fx2.bolts, 264);
      u.set(fx2.fogs, 280);
      u.set(fx2.fogY, 312);
      u[320] = fx2.flash;
      u[321] = fx2.linked || 0;
      u[322] = fx2.anyFog || 0;
      u.set(fx2.portals, 340);
    }
    {
      const r = this._rings, t = this._times, b = scene2.world.brushes;
      r.fill(0);
      t.fill(0);
      let n = 0, m = 0;
      for (let i = 0; i < 8; i++) {
        const k = i * 12;
        if (b[k + 3] === 15 && b[k + 6] > 0 && n < 4) {
          r[n * 4] = b[k];
          r[n * 4 + 1] = b[k + 1];
          r[n * 4 + 2] = b[k + 7];
          r[n * 4 + 3] = Math.min(1, b[k + 6]) * (1 - Math.min(1, b[k + 7] / Math.max(b[k + 2], 1)));
          n++;
        } else if (b[k + 3] === 16 && b[k + 6] > 0 && m < 4) {
          const md = Math.round(b[k + 7]), s = b[k + 6], how = md === 1 ? s / 7 : s;
          t[m * 4] = b[k];
          t[m * 4 + 1] = b[k + 1];
          t[m * 4 + 2] = b[k + 2];
          t[m * 4 + 3] = (md === 3 ? 4 : md + 1) + Math.min(0.999, Math.max(1e-3, how));
          m++;
        }
      }
      u.set(r, 324);
      u.set(t, 348);
      u[323] = m > 0 || fx2 && fx2.portals && (fx2.portals[3] > 0 || fx2.portals[7] > 0) ? 1 : 0;
    }
    u.set(this.flora, 224);
    u[244] = this.flowers.mid[0];
    u[245] = this.flowers.mid[1];
    u[246] = this.flowers.fade;
    u[248] = this.flowers.mid2[0];
    u[249] = this.flowers.mid2[1];
    u[250] = this.flowers.fade2;
    u[252] = this.flowers.mid3[0];
    u[253] = this.flowers.mid3[1];
    u[254] = this.flowers.fade3;
    u.set(this.grass, 256);
    u.set(this.farView, 368);
    u.set(this.worldPos, 380);
    const cwv = Math.min(this.cloudW, Math.max(4, Math.ceil(w / this.cloudDiv))), chv = Math.min(this.cloudH, Math.max(4, Math.ceil(h / this.cloudDiv)));
    this._skyUniforms(u, scene2, cwv, chv);
    device.queue.writeBuffer(this.frameUBO, 0, u);
    const p = this.postUBO.data;
    p[0] = w / this.cw;
    p[1] = h / this.ch;
    p[2] = (w - 0.5) / this.cw;
    p[3] = (h - 0.5) / this.ch;
    p[4] = (sky.exposure || 0.72) * (1 + 0.9 * (scene2.fx ? scene2.fx.flash : 0));
    p[5] = scene2.hurt || 0;
    device.queue.writeBuffer(this.postUBO, 0, p);
    const pl = scene2.player, fu = this.figUBO.data;
    fu[0] = pl.x;
    fu[1] = pl.y;
    fu[2] = pl.z;
    fu[3] = pl.yaw;
    fu[4] = pl.stride;
    fu[5] = pl.flying ? pl.airSpeed || 0 : pl.speed;
    fu[6] = pl.onGround ? 0 : 1;
    fu[7] = pl.flyBlend || 0;
    device.queue.writeBuffer(this.figUBO, 0, fu);
    if (this.parts.folk) this.folk.prepare(cam, h);
    const c = this.counts;
    c.passes = 0;
    c.draws = 0;
    c.tris = 0;
    c.instances = nInst;
    c.stages = 0;
    const enc = device.createCommandEncoder();
    const timer = this.timer;
    if (timer) timer.begin();
    scene2.world.viewW = w;
    scene2.world.viewH = h;
    scene2.world.pxAt1m = 2 * Math.tan(cam.fov / 2) / h;
    if (this.parts.sim) c.stages = this.sim.step(enc, scene2.world, timer);
    if (this.loadUnits > 0) this.unit.run(enc, this.loadUnits, timer ? timer.compute(this._tUnit) : void 0);
    const cur = this.cloudCur, prev = 1 - cur;
    if (this.parts.clouds) {
      const cp = enc.beginRenderPass(this._cloudPass);
      c.passes++;
      if (timer) timer.mark(this._tCloud);
      cp.setViewport(0, 0, cwv, chv, 0, 1);
      cp.setScissorRect(0, 0, cwv, chv);
      cp.setPipeline(this.pCloud);
      cp.setBindGroup(0, this.bgFrames[prev]);
      cp.setBindGroup(1, this.bgCloud[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      cp.draw(3);
      c.draws++;
      c.tris++;
      cp.end();
    }
    {
      const rp = enc.beginRenderPass(this._resolvePass[cur]);
      c.passes++;
      if (timer) timer.mark(this._tResolve);
      if (this.parts.clouds) {
        rp.setBindGroup(0, this.bgFrames[prev]);
        rp.setViewport(0, 0, cwv, chv, 0, 1);
        rp.setScissorRect(0, 0, cwv, chv);
        rp.setPipeline(this.pResolve);
        rp.setBindGroup(1, this.bgResolve);
        rp.draw(3);
        c.draws++;
        rp.setViewport(0, 0, SHADOW_N, SHADOW_N, 0, 1);
        rp.setScissorRect(0, 0, SHADOW_N, SHADOW_N);
        rp.setPipeline(this.pShadow);
        rp.setBindGroup(1, this.bgCloud[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
        rp.setBindGroup(2, this.bgResolve);
        rp.draw(3);
        c.draws++;
      }
      rp.end();
    }
    this.bgFrame = this.bgFrames[cur];
    this.cloudCur = prev;
    const mp = enc.beginRenderPass(this._mainPass);
    c.passes++;
    if (timer) timer.mark(this._tMain);
    mp.setViewport(0, 0, w, h, 0, 1);
    mp.setScissorRect(0, 0, w, h);
    mp.setBindGroup(0, this.bgFrame);
    if (this.parts.plants && this.plants.count && nInst) {
      this.plants.draw(mp, cam, this._seen, this.plantReach, Math.max(0, cam.y - this.map.solidAt(cam.x, cam.z)));
      c.draws += this.plants.draws;
      c.tris += this.plants.tris;
    }
    if (this.flowers.count || this.flowers.count2 || this.flowers.count3) {
      this.flowers.draw(mp, this.parts);
      c.draws += this.flowers.draws;
      c.tris += this.flowers.tris;
    }
    if (this.parts.folk) this.folk.drawSolid(mp, c);
    if (nInst) {
      mp.setPipeline(this.pTerrain);
      mp.setBindGroup(1, this.bgTerrain[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      mp.setVertexBuffer(0, this.gridVB);
      mp.setVertexBuffer(1, this.instVB);
      mp.setIndexBuffer(this.gridIB, "uint16");
      mp.drawIndexed(this.gridIndexCount, nInst);
      c.draws++;
      c.tris += this.lod.tris;
    }
    if (this.parts.figure) {
      mp.setPipeline(this.pFig);
      mp.setBindGroup(1, this.bgFig[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      mp.setVertexBuffer(0, this.figVB);
      mp.setIndexBuffer(this.figIB, "uint16");
      mp.drawIndexed(this.figCount);
      c.draws++;
      c.tris += this.figCount / 3;
    }
    if (this.parts.folk) this.folk.drawShadows(mp, c);
    if (this.parts.sky) {
      mp.setPipeline(this.pSky);
      mp.draw(3);
      c.draws++;
      c.tris++;
    }
    if (this.parts.particles && this.parts.sim) {
      mp.setPipeline(this.pParts);
      mp.setBindGroup(1, this.bgParts);
      mp.draw(4, this.sim.particleCount);
      c.draws++;
      c.tris += this.sim.particleCount * 2;
    }
    if (scene2.fx && scene2.fx.streaks) {
      mp.setPipeline(this.pStreaks);
      mp.draw(2 * (STREAK_SEG + 1), 12);
      c.draws++;
      c.tris += 12 * STREAK_SEG * 2;
    }
    if (scene2.hole && scene2.hole[3] > 0) {
      mp.setPipeline(this.pHole);
      mp.setBindGroup(1, this.bgDevil);
      mp.draw(4);
      c.draws++;
      c.tris += 2;
    }
    const wl = scene2.whirls;
    if (wl && (wl[3] > 0 || wl[7] > 0 || wl[11] > 0 || wl[15] > 0)) {
      mp.setPipeline(this.pDevil);
      mp.setBindGroup(1, this.bgDevil);
      mp.draw(26, 4);
      c.draws++;
      c.tris += 96;
    }
    if (this.parts.folk) this.folk.drawMarks(mp, c);
    mp.end();
    let after = null;
    this._finalPass.colorAttachments[0].view = gpu2.readback ? this.presentTex.view : gpu2.context.getCurrentTexture().createView();
    const fp = enc.beginRenderPass(this._finalPass);
    c.passes++;
    if (timer) timer.mark(this._tFinal);
    fp.setPipeline(this.pPost);
    fp.setBindGroup(0, this.bgPost);
    fp.draw(3);
    c.draws++;
    c.tris++;
    fp.end();
    if (gpu2.readback) after = readbackPresent(gpu2, enc, this.presentTex, this.cw, this.ch);
    if (timer) timer.resolve(enc, this.frameNo);
    device.queue.submit([enc.finish()]);
    if (this.parts.sim) this.sim.afterSubmit();
    if (timer) timer.afterSubmit();
    if (after) after();
    if (this.onGpuDone) {
      const t0 = performance.now(), no = this.frameNo;
      device.queue.onSubmittedWorkDone().then(() => this.onGpuDone(no, performance.now() - t0), () => {
      });
    }
  }
  // The window has moved through the world by (dx, dz) metres (the map's arrays are already moved along and
  // filled): everything on the GPU that is held in window coordinates moves along with it.
  shift(dx, dz) {
    const map2 = this.map, n = map2.n, sim = this.sim;
    sim.shift(dx, dz);
    if (map2.paint) {
      const di = Math.round(dx / map2.cell), dj = Math.round(dz / map2.cell), enc = this.device.createCommandEncoder({ label: "ground kinds move" }), sc = sim.scratch["rgba8unorm"];
      enc.copyTextureToTexture({ texture: this.paintTex, origin: [Math.max(di, 0), Math.max(dj, 0), 0] }, { texture: sc, origin: [Math.max(-di, 0), Math.max(-dj, 0), 0] }, [n - Math.abs(di), n - Math.abs(dj), 1]);
      enc.copyTextureToTexture({ texture: sc }, { texture: this.paintTex }, [n, n, 1]);
      this.device.queue.submit([enc.finish()]);
      const rects = [];
      if (di > 0) rects.push([n - di, 0, di, n]);
      else if (di < 0) rects.push([0, 0, -di, n]);
      if (dj > 0) rects.push([0, n - dj, n, dj]);
      else if (dj < 0) rects.push([0, 0, n, -dj]);
      for (const [i0, j0, w, h] of rects) {
        const d = new Uint8Array(w * h * 4);
        for (let j = 0; j < h; j++) d.set(map2.paint.subarray(((j0 + j) * n + i0) * 4, ((j0 + j) * n + i0 + w) * 4), j * w * 4);
        this.device.queue.writeTexture({ texture: this.paintTex, origin: [i0, j0, 0] }, d, { bytesPerRow: w * 4 }, [w, h]);
      }
    }
    this.worldPos[0] += dx;
    this.worldPos[1] += dz;
    this.lod.setWindow(this.worldPos[2], this.worldPos[0], this.worldPos[1]);
    this.plants.reload(map2.plants);
    this.flowers.shift(dx, dz);
    this.folk.shift(dx, dz);
  }
  // The clouds' and the sky's uniforms (F.sky, see the list at the top of wgsl/clouds.js), and the history's own.
  _skyUniforms(u, scene2, cwv, chv) {
    const cam = scene2.camera, sky = scene2.sky, cl = sky.clouds || {}, wsky = scene2.world.sky || {}, fx2 = this.skyFx;
    const W = this.histW, H = this.histH, wpos = this.worldPos, wx = wpos ? wpos[0] : u[380], wz = wpos ? wpos[1] : u[381];
    if (!this._groundAt || this._groundAt[0] !== wx || this._groundAt[1] !== wz) {
      this._groundTo = this._windowGround();
      this._groundAt = [wx, wz];
    }
    this.groundMean += (this._groundTo - this.groundMean) * Math.min(1, (scene2.dt || 1 / 30) / 12);
    u[384] = cwv / W;
    u[385] = chv / H;
    u[386] = (cwv - 0.5) / W;
    u[387] = (chv - 0.5) / H;
    const base = this.groundMean + (cl.base || 900), sd = sky.sunDir, k = Math.max(base - 280 - cam.y, 0) / Math.max(sd[1], 0.12);
    const half = SHADOW_N * SHADOW_TEXEL / 2;
    const ox = Math.floor((cam.x + wx + sd[0] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL, oz = Math.floor((cam.z + wz + sd[2] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL;
    u[388] = ox;
    u[389] = oz;
    u[390] = 1 / (W * SHADOW_TEXEL);
    u[391] = 1 / (H * SHADOW_TEXEL);
    this._skyPowers(scene2.world);
    const dr = this.cloudDrift;
    u[392] = dr[0];
    u[393] = dr[1];
    const cloudy = wsky.cloudiness === void 0 ? 0.5 : wsky.cloudiness, squall = wsky.squall || 0;
    u[394] = Math.min(1, Math.max(0, (cl.cover === void 0 ? 0.1 : cl.cover) + cloudy * (cl.coverK || 0.8)));
    u[395] = Math.min(1, Math.max(0, (cl.type === void 0 ? 0.5 : cl.type) + 0.45 * squall));
    u[396] = base;
    u[397] = cl.thick || 900;
    u[398] = cl.sigma || 0.03;
    u[399] = CLOUD_STEPS[this.cloudQuality] || CLOUD_STEPS[0];
    u[400] = fx2.storm[0] - wx;
    u[401] = fx2.storm[1] - wz;
    u[402] = fx2.storm[2];
    u[403] = fx2.storm[3];
    u.set(fx2.whirl, 404);
    u.set(fx2.push, 408);
    u.set(fx2.lag, 412);
    const r = this.cloudUBO.data;
    const moved = Math.hypot(cam.x - this._prevCam[0], cam.y - this._prevCam[1], cam.z - this._prevCam[2]);
    const shiftX = wx - this._prevWorld[0], shiftZ = wz - this._prevWorld[1];
    const fresh = !this.cloudPrev || moved > 400 + Math.hypot(shiftX, shiftZ);
    r.set(this._prevVP, 0);
    r.set(this._prevCU, 16);
    r[20] = shiftX;
    r[21] = shiftZ;
    r[22] = 0.12;
    r[23] = fresh ? 0 : 1;
    r[24] = W;
    r[25] = H;
    r[26] = cwv;
    r[27] = chv;
    r[28] = ox;
    r[29] = oz;
    r[30] = SHADOW_TEXEL;
    r[31] = 0;
    this.device.queue.writeBuffer(this.cloudUBO, 0, r);
    this._prevVP.set(cam.viewProj);
    this._prevCU[0] = u[384];
    this._prevCU[1] = u[385];
    this._prevCU[2] = u[386];
    this._prevCU[3] = u[387];
    this._prevWorld[0] = wx;
    this._prevWorld[1] = wz;
    this._prevCam[0] = cam.x;
    this._prevCam[1] = cam.y;
    this._prevCam[2] = cam.z;
    this.cloudPrev = true;
  }
  // The mean height of the land in the window (not below the sea).
  _windowGround() {
    const g = this.map.ground;
    let sum = 0, n = 0;
    for (let k = 0; k < g.length; k += 13) {
      sum += g[k];
      n++;
    }
    return Math.max(sum / Math.max(n, 1), this.map.meta.seaLevel || 0);
  }
  // What the powers have done to the clouds over them, summed a frame at a time: the storm the lightning power
  // builds (it grows while held and dies away slowly after; kept in world metres, so the window may move under it),
  // how far each whirl has turned the clouds, each driven wind pushed them, and each bubble of bent time held them
  // back (each kept with its slot: a power let go keeps the slot it had, or takes the first one, as the held one did).
  // (Once a step of the simulation, drawn or not; with the clouds' drift along the prevailing wind, faster aloft.)
  _skyPowers(world2) {
    const fx2 = this.skyFx, b = world2.brushes, sk = world2.sky || {}, st = fx2.storm, dt = world2.dt || 1 / 30;
    const wpos = this.worldPos, wx = wpos ? wpos[0] : this.frameUBO.data[380], wz = wpos ? wpos[1] : this.frameUBO.data[381];
    const wb = world2.windBase || world2.wind, wbl = Math.hypot(wb[0], wb[1]) || 1, sp = Math.hypot(world2.wind[0], world2.wind[1]) * 1.6 + 1.5;
    const dr = this.cloudDrift;
    dr[0] = (dr[0] + wb[0] / wbl * sp * dt) % 32768;
    dr[1] = (dr[1] + wb[1] / wbl * sp * dt) % 32768;
    const rc = sk.rainCall || 0;
    if (rc > 0) {
      const x = (sk.rainX || 0) + wx, z = (sk.rainZ || 0) + wz;
      if (st[3] < 0.01) {
        st[0] = x;
        st[1] = z;
      } else {
        const k = Math.min(1, dt * 0.4);
        st[0] += (x - st[0]) * k;
        st[1] += (z - st[1]) * k;
      }
      st[2] = 2600;
      st[3] = st[3] < rc ? Math.min(rc, st[3] + dt * 0.12) : Math.max(rc, st[3] - dt / 40);
    } else st[3] = Math.max(0, st[3] - dt / 40);
    const wl = world2.whirls;
    for (let i = 0; i < 4; i++) {
      const v = wl ? wl[i * 4 + 3] : 0;
      fx2.whirl[i] = v > 0 ? (fx2.whirl[i] + dt * 0.22 * Math.min(v / 25, 1.6)) % (Math.PI * 128) : 0;
    }
    let ns = 0, m = 0;
    for (let i = 0; i < 8; i++) {
      const k = i * 12, kind = b[k + 3], s = b[k + 6];
      if (s <= 0) continue;
      if (kind === 1 && b[k + 7] < 0.5 && ns < 4) {
        fx2.push[ns] = Math.min(fx2.push[ns] + s * 0.7 * dt, 2500);
        ns++;
      } else if (kind === 2 && (b[k + 4] !== 0 || b[k + 5] !== 0) && ns < 4) {
        fx2.push[ns] = 0;
        ns++;
      } else if (kind === 16 && m < 4) {
        const md = Math.round(b[k + 7]), rate = md === 0 ? s : md === 1 ? -s : md === 2 ? 1 + 1.5 * s : 0.98;
        fx2.lag[m] = Math.max(-3e3, Math.min(3e3, fx2.lag[m] + sp * rate * dt));
        m++;
      }
    }
    for (let i = ns; i < 4; i++) fx2.push[i] = 0;
    for (let i = m; i < 4; i++) fx2.lag[i] = 0;
  }
  // Runs the simulation alone, without drawing (tests, and settling a map while loading).
  async simulate(steps, world2) {
    for (let i = 0; i < steps; i++) {
      const enc = this.device.createCommandEncoder();
      world2.time += world2.dt;
      this.flowers.markGrown(world2.brushes);
      this.sim.step(enc, world2);
      this._skyPowers(world2);
      this.device.queue.submit([enc.finish()]);
      this.sim.afterSubmit();
      if ((i & 7) === 7) await this.device.queue.onSubmittedWorkDone();
    }
    await this.device.queue.onSubmittedWorkDone();
  }
  destroy() {
    this.sim?.destroy();
    this.timer?.destroy();
    this.unit?.destroy();
    this.plants?.destroy();
    this.flowers?.destroy();
    this.folk?.destroy();
    for (const k of Object.keys(this)) {
      const v = this[k];
      if (v && typeof v.destroy === "function" && (v instanceof GPUTexture || v instanceof GPUBuffer)) v.destroy();
    }
  }
};

// src/core/bench.js
var MAXF = 24e3;
var COST_SETTLE = 8;
var COST_MEASURE = 14;
var PLAY = 0;
var COSTING = 1;
var LADDER = 2;
var BenchDriver = class {
  constructor() {
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
    this.jumpPressed = false;
    this.jumpHeld = false;
    this.lookDX = 0;
    this.lookDY = 0;
    this.sel = 0;
    this.area = 0.2;
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1 };
    this.wantPitch = 0.2;
    this.wp = 0;
    this.t = 0;
  }
  begin(segment) {
    this.seg = segment;
    this.wp = 0;
    this.t = 0;
    this.wantPitch = 0.2;
    const c = this.cast;
    c.down = false;
    c.pressed = false;
    c.released = false;
    this._casting = null;
  }
  take() {
    this.lookDX = 0;
    this.lookDY = 0;
    this.jumpPressed = false;
    this.cast.pressed = false;
    this.cast.released = false;
  }
  setCharge() {
  }
  releaseAll() {
    const c = this.cast;
    if (c.down) {
      c.down = false;
      c.released = true;
    }
    this._casting = null;
    this.moveX = this.moveY = 0;
  }
  // t: seconds into the segment. Sets this frame's "thumbs".
  // A cast: { t, power, hold (s; none = tap), area (0..1 on the size slider; 0.2 if none), dir: [right, up] on the pad (none: thumb stays put),
  //           str (how far it slides, 0..1; 1 if none),
  //           pitch, yaw, sweep, jump }
  update(t, dt, player2, camera2, nowMs) {
    const seg = this.seg;
    this.t = t;
    let wantYaw = camera2.yaw;
    const go = seg.go || [];
    if (this.wp < go.length) {
      const w = go[this.wp], dx = w[0] - player2.x, dz = w[1] - player2.z, d = Math.hypot(dx, dz);
      if (d < 6) this.wp++;
      wantYaw = Math.atan2(dx, -dz);
      const gait = w[2] || seg.gait || "run";
      this.moveX = 0;
      this.moveY = gait === "walk" ? 0.5 : 0.9;
      this.sprint = gait === "sprint";
    } else {
      this.moveX = 0;
      this.moveY = 0;
      this.sprint = false;
      if (seg.face !== void 0) wantYaw = seg.face;
    }
    const casts = seg.casts || [];
    let holding = null;
    for (let i = 0; i < casts.length; i++) {
      const c = casts[i], end = c.t + (c.hold || 0.1);
      if (t >= c.t && t < end) holding = c;
    }
    const p = this.cast;
    if (holding !== this._casting) {
      if (p.down) {
        p.down = false;
        p.released = true;
        p.heldMs = nowMs - p.since;
      } else if (holding) {
        this.sel = holding.power;
        this.area = holding.area === void 0 ? 0.2 : holding.area;
        p.down = true;
        p.pressed = true;
        p.since = nowMs;
        p.heldMs = 0;
        p.hasDir = !!holding.dir;
        p.dx = holding.dir ? holding.dir[0] : 0;
        p.dy = holding.dir ? holding.dir[1] : 0;
        p.mag = p.peak = holding.str === void 0 ? 1 : holding.str;
        this._casting = holding;
      } else this._casting = null;
    }
    if (p.down) p.heldMs = nowMs - p.since;
    if (holding) {
      this.wantPitch = holding.pitch !== void 0 ? holding.pitch : 0.16;
      if (holding.yaw !== void 0) wantYaw = holding.yaw;
      if (holding.sweep) wantYaw += Math.sin((t - holding.t) * 1.6) * holding.sweep;
      if (holding.jump && Math.floor((t - holding.t) * 2) !== Math.floor((t - dt - holding.t) * 2)) this.jumpPressed = true;
    } else this.wantPitch = seg.pitch !== void 0 ? seg.pitch : 0.2;
    if (seg.jumpEvery && Math.floor(t / seg.jumpEvery) !== Math.floor((t - dt) / seg.jumpEvery)) this.jumpPressed = true;
    const dy = wrapAngle(wantYaw - camera2.yaw), dp = this.wantPitch - camera2.pitch;
    const k = Math.min(1, dt * 3.5);
    this.lookDX = dy * k / camera2.sens;
    this.lookDY = dp * k / camera2.sens;
  }
};
var Benchmark = class {
  // hooks: { governor, parts: [names], setPart(name, on), teleport(x, z, yaw), mark(label), info() -> {...},
  //          timerNames, clockSlot, unitSlot, setUnits(n), fixQuality(on), levels() -> [particles level, simulation level] }
  constructor(script, hooks) {
    this.script = script;
    this.h = hooks;
    this.interval = new Float32Array(MAXF);
    this.js = new Float32Array(MAXF);
    this.total = new Float32Array(MAXF);
    this.res = new Float32Array(MAXF);
    this.seg = new Uint8Array(MAXF);
    this.mode = new Uint8Array(MAXF);
    this.busy = new Float32Array(MAXF);
    this.refMs = new Float32Array(MAXF);
    this.unitMs = new Float32Array(MAXF);
    this.lvP = new Uint8Array(MAXF);
    this.lvS = new Uint8Array(MAXF);
    this.cover = new Float32Array(MAXF);
    this.topSlot = new Uint8Array(MAXF);
    this.topMs = new Float32Array(MAXF);
    const nt = (hooks.timerNames || []).length;
    this.slotSum = new Float64Array(nt);
    this.slotWork = new Float64Array(nt);
    this.slotRuns = new Uint32Array(nt);
    this.slotFrames = 0;
    this.n = 0;
    this.running = false;
    this.driver = new BenchDriver();
    this.hitches = [];
    this.costs = [];
    this.changes = [];
    this.errors = [];
    this.ladders = [];
    this.segIndex = -1;
    this.segStart = 0;
    this.cost = null;
    this.ladder = null;
  }
  get duration() {
    return this.script.reduce((a, s) => a + s.dur + (s.cost ? s.parts ? s.parts.length * 1.6 + 1 : 21 : 0) + (s.ladder ? s.ladder.length * (s.rung || 4) : 0), 0);
  }
  start() {
    this.n = 0;
    this.running = true;
    this.elapsed = 0;
    this.segIndex = -1;
    this.segEnd = 0;
    this.hitches.length = 0;
    this.costs.length = 0;
    this.changes.length = 0;
    this.errors.length = 0;
    this.ladders.length = 0;
    this.cost = null;
    this.ladder = null;
    this.slotSum.fill(0);
    this.slotWork.fill(0);
    this.slotRuns.fill(0);
    this.slotFrames = 0;
    this._next();
  }
  _next() {
    this.segIndex++;
    if (this.segIndex >= this.script.length) {
      this.running = false;
      this.driver.releaseAll();
      return;
    }
    const s = this.script[this.segIndex];
    this.segStart = this.elapsed;
    this.segEnd = this.elapsed + s.dur;
    this.driver.begin(s);
    if (s.at) this.h.teleport(s.at[0], s.at[1], s.yaw || 0);
    if (s.cost) this._beginCost(s.name, s.parts);
    if (s.ladder) this._beginLadder(s);
    this.h.mark("bench: " + s.name);
  }
  get special() {
    return this.cost || this.ladder;
  }
  // The world's window moved by (dx, dz) metres: every place in the script is now that much nearer the corner.
  shift(dx, dz) {
    const m = (q) => q && [q[0] - dx, q[1] - dz, ...q.slice(2)];
    for (const s of this.script) {
      if (s.at) s.at = m(s.at);
      if (s.go) s.go = s.go.map(m);
      if (s.fly) s.fly = { ...s.fly, to: m(s.fly.to), back: m(s.fly.back) };
    }
  }
  // Call at the start of each frame; returns the driver to use as input.
  frame(dt, nowMs, player2, camera2) {
    this.elapsed += dt;
    if (this.elapsed >= this.segEnd && !this.special) this._next();
    if (!this.running) return null;
    this.driver.update(this.elapsed - this.segStart, dt, player2, camera2, nowMs);
    if (this.cost) this._stepCost();
    if (this.ladder) this._stepLadder(dt);
    return this.driver;
  }
  // Call at the end of each frame with what was measured. The GPU's numbers are filled in later.
  record(interval, js, megapixels, events2, nowMs, cover = 0) {
    const i = this.n;
    if (i >= MAXF) return -1;
    this.cover[i] = cover;
    this.topMs[i] = 0;
    this.interval[i] = interval;
    this.js[i] = js;
    this.total[i] = 0;
    this.busy[i] = 0;
    this.refMs[i] = 0;
    this.unitMs[i] = 0;
    this.res[i] = megapixels;
    this.seg[i] = this.segIndex;
    this.mode[i] = this.cost ? COSTING : this.ladder ? LADDER : PLAY;
    const lv = this.h.levels();
    this.lvP[i] = lv[0];
    this.lvS[i] = lv[1];
    if (interval > 50 && i > 5 && !this.special) this.hitches.push({ t: this.elapsed, ms: interval, i, why: events2.near(nowMs, 300).filter((e) => !e.startsWith("bench:")).slice(-3).join("; ") || "no event near it" });
    this.n++;
    return i;
  }
  gpuDone(i, total) {
    if (i >= 0 && i < MAXF) {
      this.total[i] = total;
      if (this.cost) this.cost.samples.push(total);
    }
  }
  // The GPU's own times for frame i: ms per slot (0 where a slot did not run) and their sum.
  gpuTimes(i, ms, busy) {
    if (i < 0 || i >= MAXF) return;
    this.busy[i] = busy;
    this.refMs[i] = ms[this.h.clockSlot] || 0;
    this.unitMs[i] = ms[this.h.unitSlot] || 0;
    let top = 0;
    for (let k = 1; k < ms.length; k++) if (ms[k] > ms[top]) top = k;
    this.topSlot[i] = top;
    this.topMs[i] = ms[top] || 0;
    if (this.mode[i] !== PLAY) return;
    if (this.refMs[i] > 0) this._lastRef = this.refMs[i];
    const ref = this.h.info().ref, clock2 = ref > 0 && this._lastRef > 0 ? Math.min(1, ref / this._lastRef) : 1;
    this.slotFrames++;
    for (let k = 0; k < this.slotSum.length; k++) if (ms[k] > 0) {
      this.slotSum[k] += ms[k];
      this.slotWork[k] += ms[k] * clock2;
      this.slotRuns[k]++;
    }
  }
  // ---- what each part costs: off alone for a moment, compared with everything on just before and after
  _beginCost(label, parts) {
    this.h.fixQuality(true);
    this.cost = { label, parts: (parts || this.h.parts).slice(), idx: -1, phase: "base", frames: 0, samples: [], base: [], rows: [] };
  }
  _stepCost() {
    const c = this.cost;
    c.frames++;
    if (c.frames === COST_SETTLE) c.samples.length = 0;
    if (c.frames < COST_SETTLE + COST_MEASURE) return;
    const med = median(c.samples);
    if (c.phase === "base") {
      c.base.push(med);
      c.idx++;
      if (c.idx >= c.parts.length) {
        this._endCost();
        return;
      }
      this.h.setPart(c.parts[c.idx], false);
      c.phase = "off";
    } else {
      c.rows.push({ part: c.parts[c.idx], off: med });
      this.h.setPart(c.parts[c.idx], true);
      c.phase = "base";
    }
    c.frames = 0;
    c.samples.length = 0;
  }
  _endCost() {
    const c = this.cost;
    const rows = c.rows.map((r, i) => ({ part: r.part, ms: (c.base[i] + c.base[i + 1]) / 2 - r.off }));
    this.costs.push({ label: c.label, at: this.elapsed, base: median(c.base), rows });
    this.cost = null;
    this.h.fixQuality(false);
    this.segEnd = Math.min(this.segEnd, this.elapsed);
  }
  // ---- the ladder: fixed quality, more pure load every few seconds, until frames come late
  _beginLadder(seg) {
    this.h.fixQuality(true);
    this.ladder = { label: seg.name, at: this.elapsed, steps: seg.ladder, secs: seg.rung || 4, idx: 0, t: 0, i0: this.n, rungs: [], stopped: false };
    this.h.setUnits(seg.ladder[0]);
  }
  _stepLadder(dt) {
    const l = this.ladder;
    l.t += dt;
    if (l.t < l.secs) return;
    const rung = { units: l.steps[l.idx], i0: l.i0, i1: this.n };
    l.rungs.push(rung);
    let late = 0, c = 0;
    for (let k = rung.i0 + 20; k < rung.i1; k++) {
      c++;
      if (this.interval[k] > this.h.info().target + 8) late++;
    }
    l.idx++;
    l.t = 0;
    l.i0 = this.n;
    if (l.idx >= l.steps.length || c > 20 && late / c > 0.33) {
      l.stopped = l.idx < l.steps.length;
      this.h.setUnits(0);
      this.h.fixQuality(false);
      this.ladders.push(l);
      this.ladder = null;
      this.segEnd = Math.min(this.segEnd, this.elapsed);
    } else this.h.setUnits(l.steps[l.idx]);
  }
  note(text) {
    this.changes.push({ t: this.elapsed, text });
  }
  report() {
    const n = this.n, info = this.h.info();
    const pick2 = (arr, f) => {
      const out = [];
      for (let i = 10; i < n; i++) if (f(i)) out.push(arr[i]);
      return out;
    };
    const play2 = (i) => this.mode[i] === PLAY;
    const iv = summarize(pick2(this.interval, play2)), js = summarize(pick2(this.js, play2));
    const tot = summarize(pick2(this.total, (i) => play2(i) && this.total[i] > 0));
    const target = info.target, refresh = info.refresh, ref = info.ref, unitRef = info.unitRef;
    const isLate = (v) => v > target + refresh * 0.5;
    const lateIv = pick2(this.interval, play2).filter(isLate).length;
    const lateGpu = pick2(this.total, (i) => play2(i) && this.total[i] > target).length;
    const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2), pc = (v) => Math.round(100 * v) + "%";
    const mmss = (t) => String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");
    const clockOf = (a, b) => {
      const v = [];
      for (let k = a; k < b; k++) if (this.refMs[k] > 0) v.push(this.refMs[k]);
      return ref > 0 && v.length ? Math.min(1.2, ref / median(v)) : 0;
    };
    const L2 = [];
    L2.push(`=== BIOMES ${info.title || "BENCH"} build ${info.build} ${(/* @__PURE__ */ new Date()).toISOString()} ===`);
    for (const l of info.lines) L2.push(l);
    const secs = pick2(this.interval, play2).reduce((a, b) => a + b, 0) / 1e3;
    L2.push(`overall (the route, governor at work): ${f1(secs)} s, ${iv.n} frames, ${f2(iv.n / secs)} fps; late frames ${lateIv} (${f2(100 * lateIv / Math.max(1, iv.n))} %); GPU not done within ${f1(target)} ms: ${lateGpu} (${f2(100 * lateGpu / Math.max(1, tot.n))} %); hitches over 50 ms: ${this.hitches.length}`);
    L2.push(`frame interval ms: p50 ${f1(iv.p50)} p95 ${f1(iv.p95)} p99 ${f1(iv.p99)} max ${f1(iv.max)}`);
    L2.push(`start of frame to GPU finished, ms: p50 ${f1(tot.p50)} p95 ${f1(tot.p95)} p99 ${f1(tot.p99)} max ${f1(tot.max)}`);
    L2.push(`page work ms: mean ${f2(js.mean)} p95 ${f2(js.p95)} max ${f1(js.max)}`);
    const bz = summarize(pick2(this.busy, (i) => play2(i) && this.busy[i] > 0));
    if (bz.n) {
      const ck = clockOf(10, n);
      L2.push(`GPU at work per frame (its own stopwatch), ms: mean ${f1(bz.mean)} p50 ${f1(bz.p50)} p95 ${f1(bz.p95)} max ${f1(bz.max)} = ${pc(bz.mean / target)} of the frame`);
      L2.push(`full-clock reference: stage ${f2(ref)} ms, one load unit ${unitRef ? unitRef.toFixed(3) : "?"} ms (learned in a burst while loading); governor's ceiling at the end: ${f1(info.cap)} ms of work`);
    }
    const hist = /* @__PURE__ */ new Map();
    let mpSum = 0, mpN = 0;
    const hp = [0, 0, 0], hs = [0, 0, 0];
    for (let i = 10; i < n; i++) if (play2(i)) {
      const k = f2(this.res[i]);
      hist.set(k, (hist.get(k) || 0) + 1);
      mpSum += this.res[i];
      mpN++;
      hp[this.lvP[i]]++;
      hs[this.lvS[i]]++;
    }
    L2.push("resolution held (MP: share of time): " + [...hist.entries()].sort((a, b) => b[0] - a[0]).map(([k, v]) => `${k}: ${Math.round(100 * v / mpN)}%`).join("  ") + `  (mean ${f2(mpSum / Math.max(1, mpN))} MP)`);
    L2.push(`particles held (full / half / quarter): ${hp.map((v) => pc(v / Math.max(1, mpN))).join(" / ")};  simulation held (every frame / in turns of 2 / in turns of 4): ${hs.map((v) => pc(v / Math.max(1, mpN))).join(" / ")}`);
    const cv = summarize(pick2(this.cover, play2));
    L2.push(`see-through layers (particle cards, in screens covered): mean ${f2(cv.mean)} p95 ${f2(cv.p95)} max ${f2(cv.max)}; frames over 3 screens: ${f2(100 * pick2(this.cover, play2).filter((v) => v > 3).length / Math.max(1, cv.n))} %`);
    L2.push("-- minute by minute: fps | late % | GPU finished p50/p95 | GPU at work ms | clock | work at full clock ms | page ms | MP --");
    let acc = 0, start = 10, minute = 0;
    for (let i = 10; i <= n; i++) {
      if (i < n) acc += this.interval[i];
      if (acc >= 6e4 || i === n) {
        const a = [], t = [], j = [], r = [], bw = [];
        for (let k = start; k < i; k++) if (play2(k)) {
          a.push(this.interval[k]);
          if (this.total[k] > 0) t.push(this.total[k]);
          j.push(this.js[k]);
          r.push(this.res[k]);
          if (this.busy[k] > 0) bw.push(this.busy[k]);
        }
        minute++;
        if (a.length > 30) {
          const sa = summarize(a), st = summarize(t), sj = summarize(j), sr = summarize(r), sb = summarize(bw), ck = clockOf(start, i);
          L2.push(`min ${minute}: ${f2(1e3 / sa.mean)} | ${f2(100 * a.filter(isLate).length / a.length)} | ${f1(st.p50)}/${f1(st.p95)} | ${f1(sb.mean)} | ${ck ? pc(ck) : "-"} | ${ck ? f1(sb.mean * Math.min(1, ck)) : "-"} | ${f2(sj.mean)} | ${f2(sr.mean)}`);
        }
        acc = 0;
        start = i;
      }
    }
    L2.push("-- by part of the route: name | s | fps | late % | GPU finished p50/p95 | work at full clock ms: mean, busiest second | see-through screens, most --");
    for (let s = 0; s < this.script.length; s++) {
      const a = [], t = [], bw = [];
      let i0 = -1, i1 = 0, cmax = 0;
      for (let k = 10; k < n; k++) if (this.seg[k] === s && play2(k)) {
        if (i0 < 0) i0 = k;
        i1 = k + 1;
        if (this.cover[k] > cmax) cmax = this.cover[k];
        a.push(this.interval[k]);
        if (this.total[k] > 0) t.push(this.total[k]);
        if (this.busy[k] > 0) bw.push(this.busy[k]);
      }
      if (a.length < 20) continue;
      const sa = summarize(a), st = summarize(t), sb = summarize(bw), ck = clockOf(i0, i1);
      let peak = 0;
      if (ref > 0) for (let k = i0; k + 30 <= i1; k += 10) {
        const c = clockOf(k, k + 30);
        let sum = 0, cnt = 0;
        for (let q = k; q < k + 30; q++) if (this.busy[q] > 0) {
          sum += this.busy[q];
          cnt++;
        }
        if (cnt && c) peak = Math.max(peak, sum / cnt * Math.min(1, c));
      }
      L2.push(`${this.script[s].name}: ${Math.round(sa.mean * sa.n / 1e3)} | ${f2(1e3 / sa.mean)} | ${f2(100 * a.filter(isLate).length / a.length)} | ${f1(st.p50)}/${f1(st.p95)} | ${ck ? f1(sb.mean * Math.min(1, ck)) : "-"}, ${peak ? f1(peak) : "-"} | ${f2(cmax)}`);
    }
    for (const l of this.ladders) {
      L2.push(`-- ${l.label} at ${mmss(l.at)}: load units | unit ms | clock | GPU at work ms (share of frame) | work at full clock ms | GPU finished p50/p95 | late % | not done in ${f1(target)} ms % --`);
      for (const r of l.rungs) {
        const a = [], t = [], bw = [], u = [];
        const i0 = Math.min(r.i1, r.i0 + 20);
        for (let k = i0; k < r.i1; k++) {
          a.push(this.interval[k]);
          if (this.total[k] > 0) t.push(this.total[k]);
          if (this.busy[k] > 0) bw.push(this.busy[k]);
          if (this.unitMs[k] > 0 && r.units) u.push(this.unitMs[k] / r.units);
        }
        if (!a.length) continue;
        const st = summarize(t), sb = summarize(bw), ck = clockOf(i0, r.i1), um = u.length ? median(u) : 0;
        L2.push(`  ${r.units} | ${um ? um.toFixed(3) : "-"} | ${ck ? pc(ck) : "-"} | ${f1(sb.mean)} (${pc(sb.mean / target)}) | ${ck ? f1(sb.mean * Math.min(1, ck)) : "-"} | ${f1(st.p50)}/${f1(st.p95)} | ${f1(100 * a.filter(isLate).length / a.length)} | ${f1(100 * t.filter((v) => v > target).length / Math.max(1, t.length))}`);
      }
      if (l.stopped) L2.push("  (stopped there: a third of the frames were late)");
    }
    L2.push("-- GPU finished at (ms after start of frame): share of frames | next frame late % (route only) --");
    const edges = [0, 16, 19, 22, 25, 28, 31, target, 1e9], row = [];
    for (let e = 0; e < edges.length - 1; e++) {
      let c = 0, late = 0, all = 0;
      for (let k = 10; k < n - 1; k++) if (play2(k) && play2(k + 1) && this.total[k] > 0) {
        all++;
        if (this.total[k] >= edges[e] && this.total[k] < edges[e + 1]) {
          c++;
          if (isLate(this.interval[k + 1])) late++;
        }
      }
      if (c) row.push(`${e === edges.length - 2 ? "over " + f1(target) : f1(edges[e]) + "-" + f1(edges[e + 1])}: ${f1(100 * c / Math.max(1, all))}% | ${f1(100 * late / c)}%`);
    }
    L2.push("  " + row.join("   "));
    const tn = this.h.timerNames || [];
    if (tn.length && this.slotFrames) {
      L2.push("-- GPU time by part over the route, from its own stopwatch: ms per frame as it ran | as work at full clock --");
      const parts = [];
      let sum = 0, sumW = 0;
      for (let k = 0; k < tn.length; k++) if (this.slotRuns[k]) {
        parts.push(`${tn[k]} ${f2(this.slotSum[k] / this.slotFrames)} | ${f2(this.slotWork[k] / this.slotFrames)}`);
        sum += this.slotSum[k];
        sumW += this.slotWork[k];
      }
      L2.push("  " + parts.join("   "));
      L2.push(`  all together: ${f2(sum / this.slotFrames)} | ${f2(sumW / this.slotFrames)}`);
    }
    for (const c of this.costs) {
      L2.push(`-- ${c.label} at ${mmss(c.at)}: ms saved (start of frame to GPU finished) with each part switched off alone; everything on: ${f1(c.base)} ms --`);
      L2.push("  " + c.rows.map((r) => `${r.part} ${r.ms >= 0 ? "" : "-"}${f1(Math.abs(r.ms))}`).join(" | "));
    }
    L2.push("counts: " + info.counts);
    L2.push(`-- quality changes (${this.changes.length}) --`);
    for (const c of this.changes.slice(0, 40)) L2.push(`${mmss(c.t)} ${c.text}`);
    if (this.changes.length > 40) L2.push(`... and ${this.changes.length - 40} more`);
    L2.push(`-- hitches over 50 ms (${this.hitches.length}) --`);
    const blame = (h) => {
      let b = 0, bi = -1, j = 0;
      for (let k = Math.max(0, h.i - 2); k <= h.i; k++) {
        if (this.busy[k] > b) {
          b = this.busy[k];
          bi = k;
        }
        if (this.js[k] > j) j = this.js[k];
      }
      const cov = Math.max(this.cover[h.i], this.cover[Math.max(0, h.i - 3)]);
      if (b > 28 && bi >= 0) return `GPU at work ${Math.round(b)} ms, most of it in ${tn[this.topSlot[bi]] || "?"} (${Math.round(this.topMs[bi])} ms); see-through ${f1(cov)} screens`;
      if (j > 20) return `page work ${Math.round(j)} ms`;
      return `neither the page (${f1(j)} ms) nor the GPU (${f1(b)} ms) was busy: from outside the game`;
    };
    for (const h of this.hitches.slice(0, 30)) L2.push(`${mmss(h.t)} ${Math.round(h.ms)} ms: ${blame(h)}; near it: ${h.why}`);
    if (this.hitches.length > 30) L2.push(`... and ${this.hitches.length - 30} more`);
    L2.push("errors: " + (this.errors.length ? this.errors.join(" | ") : "none"));
    L2.push("=== end ===");
    return L2.join("\n");
  }
};
function median(a) {
  if (!a.length) return 0;
  const b = Float64Array.from(a).sort();
  return b[b.length >> 1];
}

// src/audio/sound.js
function noiseBuffer(ctx, seconds, kind) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * 0.5;
    else if (kind === "pink") {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
  }
  const f = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < f; i++) {
    const t = i / f;
    d[n - f + i] = d[n - f + i] * (1 - t) + d[i] * t;
  }
  return buf;
}
function crackleBuffer(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let i = 0;
  while (i < n) {
    i += Math.floor(ctx.sampleRate * (0.01 + Math.random() * Math.random() * 0.16));
    const len = Math.floor(ctx.sampleRate * (2e-3 + Math.random() * 7e-3)), amp = 0.25 + Math.random() * 0.75;
    for (let k = 0; k < len && i + k < n; k++) d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (len * 0.3));
  }
  return buf;
}
var Sound = class {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.v = {};
  }
  // Must be called from a tap (browsers only let sound start from a touch).
  start() {
    if (this.ctx) {
      if (this.ctx.state === "suspended" && this.enabled) this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC({ latencyHint: "interactive" });
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 6;
    out.attack.value = 5e-3;
    out.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    out.connect(this.master);
    this.master.connect(ctx.destination);
    const bufs = { white: noiseBuffer(ctx, 3, "white"), pink: noiseBuffer(ctx, 4, "pink"), brown: noiseBuffer(ctx, 4, "brown"), crackle: crackleBuffer(ctx, 4) };
    const voice = (name, buf, type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = bufs[buf];
      src.loop = true;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f);
      f.connect(g);
      g.connect(out);
      src.start();
      this.v[name] = { f, g, src };
      return this.v[name];
    };
    voice("wind", "pink", "bandpass", 420, 0.7);
    voice("whistle", "white", "bandpass", 1700, 9);
    voice("water", "white", "bandpass", 1300, 0.8);
    voice("waterLow", "brown", "lowpass", 300, 0.5);
    voice("rain", "white", "highpass", 3200, 0.4);
    voice("fire", "brown", "lowpass", 520, 0.6);
    voice("crackle", "crackle", "highpass", 900, 0.5);
    voice("slide", "brown", "lowpass", 130, 0.8);
    voice("steam", "white", "bandpass", 5200, 1.2);
    voice("pWind", "pink", "bandpass", 700, 1.6);
    voice("pWater", "white", "bandpass", 800, 1.1);
    voice("pFire", "white", "bandpass", 2300, 0.9);
    voice("stepA", "white", "bandpass", 900, 1);
    voice("stepB", "white", "bandpass", 900, 1);
    voice("tap", "pink", "bandpass", 600, 1);
    voice("boom", "brown", "lowpass", 180, 0.7);
    voice("crack", "white", "bandpass", 2600, 0.8);
    const hum = ctx.createGain();
    hum.gain.value = 0;
    hum.connect(out);
    this.humOsc = [55, 57.4, 110.6].map((hz, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? "triangle" : "sine";
      o.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.25 : 0.6;
      o.connect(g);
      g.connect(hum);
      o.start();
      return o;
    });
    this.hum = hum;
    this.stepFlip = false;
  }
  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    if (on) this.ctx.resume();
    else this.ctx.suspend();
  }
  pause(on) {
    if (!this.ctx || !this.enabled) return;
    if (on) this.ctx.suspend();
    else this.ctx.resume();
  }
  _g(name, value, tc = 0.12) {
    this.v[name].g.gain.setTargetAtTime(value, this.ctx.currentTime, tc);
  }
  _f(name, hz, tc = 0.15) {
    this.v[name].f.frequency.setTargetAtTime(hz, this.ctx.currentTime, tc);
  }
  // s: { wind (m/s), fire, water, slide, storm, rain, boil, held: [charge or 0 x4], forms: [name x4] }
  update(s) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const w = Math.min(s.wind, 60);
    this._g("wind", Math.min(0.9, 0.035 + w * w * 11e-4 + s.storm * 0.01));
    this._f("wind", 260 + w * 16);
    this._g("whistle", Math.min(0.12, Math.max(0, w - 14) * 6e-3));
    this._f("whistle", 1300 + w * 30);
    this._g("water", Math.min(0.5, s.water * 0.1));
    this._g("waterLow", Math.min(0.5, s.water * 0.06));
    this._g("rain", Math.min(0.45, s.rain * 900));
    this._g("fire", Math.min(0.8, s.fire * 0.22));
    this._g("crackle", Math.min(0.7, s.fire * 0.35));
    this._g("slide", Math.min(0.9, s.slide * 0.5));
    this._g("steam", Math.min(0.3, s.boil * 0.8));
    const h = s.held;
    this._g("pWind", h[0] > 0 ? 0.15 + 0.35 * h[0] : 0, 0.08);
    this._f("pWind", 500 + 900 * h[0]);
    this._g("pFire", h[1] > 0 ? 0.08 + 0.14 * h[1] : 0, 0.08);
    this._g("pWater", h[2] > 0 ? 0.12 + 0.28 * h[2] : 0, 0.08);
    this._f("pWater", 600 + 500 * h[2]);
    const t = this.ctx.currentTime;
    this.hum.gain.setTargetAtTime(h[3] > 0 ? 0.25 + 0.3 * h[3] : 0, t, 0.1);
    const lift = s.forms[3] === "Gather" ? 0.75 : 1 + 0.5 * h[3];
    this.humOsc[0].frequency.setTargetAtTime(55 * lift, t, 0.2);
    this.humOsc[1].frequency.setTargetAtTime(57.4 * lift, t, 0.2);
    this.humOsc[2].frequency.setTargetAtTime(110.6 * lift, t, 0.2);
  }
  _hit(name, hz, q, peak, dur) {
    const v = this.v[name], t = this.ctx.currentTime;
    v.f.frequency.setValueAtTime(hz, t);
    v.f.Q.setValueAtTime(q, t);
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(1e-4, t);
    v.g.gain.linearRampToValueAtTime(peak, t + 6e-3);
    v.g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  }
  // A foot comes down on: 'sand' | 'snow' | 'leaves' | 'water' | 'wet' | 'ground'
  footstep(material, strength = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.stepFlip = !this.stepFlip;
    const name = this.stepFlip ? "stepA" : "stepB", k = (0.35 + 0.65 * strength) * 0.45;
    if (material === "snow") this._hit(name, 1900, 2.2, 0.3 * k, 0.16);
    else if (material === "sand") this._hit(name, 520, 0.8, 0.22 * k, 0.11);
    else if (material === "leaves") this._hit(name, 3400, 1.2, 0.26 * k, 0.12);
    else if (material === "water") this._hit(name, 1200, 0.6, 0.38 * k, 0.26);
    else if (material === "wet") this._hit(name, 800, 1, 0.24 * k, 0.12);
    else this._hit(name, 340, 1.4, 0.26 * k, 0.07);
  }
  // Thunder (and a meteor striking, a ring of force): a sharp crack when near, then a long low roll. It comes as late
  // as sound takes to cover the distance, and the further, the softer and the lower.
  thunder(dist, power = 1, roll = 2.4) {
    if (!this.ctx || this.ctx.state !== "running" || !this.v.boom) return;
    const t = this.ctx.currentTime + Math.min(dist / 340, 3), near = Math.max(0, 1 - dist / 220), k = Math.min(1, power) * (0.35 + 0.65 * Math.max(0.15, 1 - dist / 900));
    const b = this.v.boom;
    b.f.frequency.setValueAtTime(90 + 260 * near, t);
    b.g.gain.cancelScheduledValues(t);
    b.g.gain.setValueAtTime(1e-4, t);
    b.g.gain.linearRampToValueAtTime(1.1 * k, t + 0.03 + 0.15 * (1 - near));
    b.g.gain.exponentialRampToValueAtTime(1e-4, t + roll * (0.6 + 0.6 * (1 - near)));
    if (near > 0.2) {
      const c = this.v.crack;
      c.g.gain.cancelScheduledValues(t);
      c.g.gain.setValueAtTime(1e-4, t);
      c.g.gain.linearRampToValueAtTime(0.8 * near * k, t + 4e-3);
      c.g.gain.exponentialRampToValueAtTime(1e-4, t + 0.18);
    }
  }
  // The quick form of a power: 0 wind, 1 fire, 2 water, 3 gravity, 4 ice, 5 lightning, 6 mist, 7 bloom, 8 time, 9 space
  tap(i) {
    if (!this.ctx || this.ctx.state !== "running") return;
    if (i === 0) this._hit("tap", 900, 0.8, 0.7, 0.45);
    else if (i === 1) this._hit("tap", 2400, 0.7, 0.5, 0.3);
    else if (i === 2) this._hit("tap", 700, 0.9, 0.6, 0.5);
    else if (i === 4) this._hit("tap", 4200, 3, 0.5, 0.22);
    else if (i === 5) return;
    else if (i === 6) this._hit("tap", 1800, 0.6, 0.4, 0.6);
    else if (i === 7) this._hit("tap", 3e3, 2, 0.35, 0.5);
    else if (i === 8) {
      this._hit("tap", 5200, 9, 0.55, 0.09);
      const t = this.ctx.currentTime, v = this.v.stepA;
      v.f.frequency.setValueAtTime(3600, t + 0.32);
      v.f.Q.setValueAtTime(9, t + 0.32);
      v.g.gain.setValueAtTime(1e-4, t + 0.32);
      v.g.gain.linearRampToValueAtTime(0.4, t + 0.326);
      v.g.gain.exponentialRampToValueAtTime(1e-4, t + 0.42);
    } else if (i === 9) this.whoosh(0.7);
    else {
      this._hit("tap", 90, 2, 0.9, 0.7);
      const t = this.ctx.currentTime;
      this.hum.gain.cancelScheduledValues(t);
      this.hum.gain.setValueAtTime(0.7, t);
      this.hum.gain.exponentialRampToValueAtTime(1e-4, t + 0.8);
    }
  }
  // A blow that reaches the player (an arrow, a stone, a spear, a bite): a short dull thud.
  thud() {
    if (!this.ctx || this.ctx.state !== "running") return;
    this._hit("tap", 170, 1.3, 0.95, 0.2);
  }
  // Something passing through space (a blink, a walk through a hole): a rising rush of air.
  whoosh(strength = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const v = this.v.tap, t = this.ctx.currentTime;
    v.f.frequency.cancelScheduledValues(t);
    v.f.frequency.setValueAtTime(260, t);
    v.f.frequency.exponentialRampToValueAtTime(2600, t + 0.38);
    v.f.Q.setValueAtTime(1.4, t);
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(1e-4, t);
    v.g.gain.linearRampToValueAtTime(0.7 * strength, t + 0.12);
    v.g.gain.exponentialRampToValueAtTime(1e-4, t + 0.55);
  }
};

// src/game/benchscript.js
var WIND3 = 0;
var FIRE2 = 1;
var WATER2 = 2;
var GRAV = 3;
var ICE2 = 4;
var BOLT = 5;
var MIST2 = 6;
var GROW = 7;
var TIME2 = 8;
var SPACE2 = 9;
var LADDER2 = [0, 10, 20, 30, 45, 60, 80, 100, 125, 150, 180];
function testScript(totalSeconds = 600) {
  const s = [
    { name: "ladder, cool", dur: 2, at: [1536, 1500], yaw: 0.6, face: 0.6, ladder: LADDER2, rung: 4 },
    { name: "parts switched off one by one", dur: 2, face: 0.6, cost: true },
    {
      name: "walk, run, jump",
      dur: 25,
      go: [[1520, 1525, "walk"], [1490, 1600], [1440, 1640, "sprint"]],
      jumpEvery: 4,
      casts: [{ t: 6, power: WIND3 }, { t: 14, power: GRAV }, { t: 20, power: WATER2 }]
    },
    {
      name: "hollow: water, gravity, wind",
      dur: 45,
      at: [1440, 1650],
      yaw: 0.4,
      face: 0.4,
      casts: [
        { t: 1, power: WATER2, hold: 16, pitch: 0.06 },
        { t: 19, power: GRAV, hold: 8, pitch: 0.06, dir: [0, 1] },
        { t: 29, power: WIND3, hold: 8, pitch: 0.06, sweep: 0.3, dir: [0, 1] },
        { t: 39, power: GRAV, pitch: 0.06 },
        { t: 41, power: FIRE2, hold: 3, pitch: 0.06 }
      ]
    },
    {
      name: "dunes: wind, whirl, slam, glass",
      dur: 75,
      at: [2300, 1300],
      yaw: 1.3,
      go: [[2380, 1310, "sprint"], [2440, 1270, "sprint"]],
      face: 1.3,
      casts: [
        { t: 12, power: WIND3, hold: 10, pitch: 0.05, sweep: 0.35, dir: [0, 1] },
        { t: 24, power: WIND3, hold: 9, pitch: 0.07 },
        { t: 35, power: GRAV, pitch: 0.06 },
        { t: 38, power: WATER2, hold: 6, pitch: 0.08 },
        { t: 46, power: FIRE2, hold: 8, pitch: 0.08 },
        { t: 56, power: GRAV, hold: 9, pitch: 0.07, dir: [0, 1] },
        { t: 67, power: WIND3 },
        { t: 70, power: WIND3 }
      ]
    },
    {
      name: "meadow: fire, wind, water, rain",
      dur: 80,
      at: [900, 2150],
      yaw: 3,
      face: 3,
      go: [[900, 2170, "walk"]],
      casts: [
        { t: 3, power: FIRE2, pitch: 0.09 },
        { t: 6, power: FIRE2, hold: 5, pitch: 0.07, sweep: 0.5 },
        { t: 20, power: WIND3, hold: 10, pitch: 0.06, sweep: 0.2, dir: [0, 1] },
        { t: 34, power: GRAV, hold: 6, pitch: 0.07, dir: [0, 1] },
        { t: 44, power: WATER2, hold: 9, pitch: 0.07, sweep: 0.4 },
        { t: 56, power: WATER2, hold: 10, pitch: 0.06, area: 0.72 },
        { t: 70, power: FIRE2, hold: 6, pitch: 0.05, sweep: 0.6 }
      ]
    },
    {
      name: "snow slope: slam, heat, blizzard",
      dur: 75,
      at: [1536, 800],
      yaw: 0,
      face: 0,
      go: [[1536, 770, "run"]],
      casts: [
        { t: 4, power: GRAV, pitch: -0.02 },
        { t: 12, power: FIRE2, hold: 9, pitch: 0 },
        { t: 24, power: WIND3, hold: 10, pitch: -0.02, sweep: 0.4, dir: [0, 1] },
        { t: 37, power: WATER2, hold: 6, pitch: 0 },
        { t: 46, power: GRAV, hold: 9, pitch: 0 },
        { t: 58, power: GRAV, pitch: -0.05 },
        { t: 62, power: WATER2, hold: 9, pitch: 0.06, area: 0.72 }
      ]
    },
    {
      name: "lake: waves, gather, rain",
      dur: 60,
      at: [905, 1500],
      yaw: -1.57,
      face: -1.57,
      go: [[880, 1500, "run"]],
      casts: [
        { t: 4, power: WIND3, hold: 9, pitch: 0.05, sweep: 0.3, dir: [0, 1] },
        { t: 15, power: GRAV, hold: 11, pitch: 0.05, dir: [0, 1] },
        { t: 28, power: WATER2, pitch: 0.06 },
        { t: 31, power: WATER2, hold: 8, pitch: 0.06, area: 0.72 },
        { t: 42, power: FIRE2, hold: 8, pitch: 0.05 },
        { t: 52, power: GRAV, pitch: 0.05 }
      ]
    },
    {
      name: "everything at once",
      dur: 110,
      at: [860, 2300],
      yaw: 2.4,
      jumpEvery: 5,
      go: [[900, 2330, "sprint"], [960, 2300, "sprint"], [960, 2240, "sprint"], [900, 2210, "sprint"], [850, 2250, "sprint"], [880, 2320, "sprint"], [950, 2330, "sprint"], [980, 2260, "sprint"], [920, 2200, "sprint"], [860, 2240, "sprint"], [900, 2300, "run"]],
      casts: [
        { t: 2, power: FIRE2, hold: 6, pitch: 0.06, sweep: 0.6 },
        { t: 10, power: WIND3, hold: 9, pitch: 0.05, sweep: 0.4, dir: [0, 1] },
        { t: 21, power: WATER2, hold: 8, pitch: 0.06, area: 0.72 },
        { t: 31, power: GRAV, hold: 8, pitch: 0.06, dir: [0, 1] },
        { t: 41, power: FIRE2, hold: 7, pitch: 0.05, sweep: 0.7 },
        { t: 50, power: WIND3, hold: 10, pitch: 0.06 },
        { t: 62, power: GRAV },
        { t: 65, power: WATER2, hold: 8, pitch: 0.07, sweep: 0.3 },
        { t: 75, power: FIRE2, hold: 8, pitch: 0.06, sweep: 0.5 },
        { t: 85, power: WIND3, hold: 9, pitch: 0.04, sweep: 0.5, dir: [0, 1] },
        { t: 96, power: GRAV, hold: 8, pitch: 0.05, dir: [0, 1] },
        { t: 106, power: WIND3 }
      ]
    }
  ];
  const ladderSecs = LADDER2.length * 4;
  const used = s.reduce((a, x) => a + x.dur, 0) + 21 + 2 * ladderSecs + 2;
  const rest = Math.max(20, totalSeconds - used);
  const casts = [];
  const ways = [[0, 1], void 0, [1, 0], [0, -1], [-1, 0]];
  for (let t = 3, i = 0; t < rest - 8; t += 11, i++) casts.push({ t, power: i % 5, hold: 7, pitch: 0.06, sweep: 0.4, area: 0.15 + 0.12 * (i % 6), dir: ways[i % 5] });
  s.push({ name: "long run", dur: rest, go: [[1e3, 2150, "sprint"], [1200, 1900, "sprint"], [1400, 1700, "sprint"], [1536, 1500, "sprint"], [1700, 1400, "sprint"], [1900, 1350, "sprint"], [2150, 1320, "sprint"], [2400, 1300, "sprint"]], jumpEvery: 6, casts });
  s.push({ name: "ladder, warm", dur: 2, at: [1536, 1500], yaw: 0.6, face: 0.6, ladder: LADDER2, rung: 4 });
  return s;
}
var FLIGHT_NAME = "flight: climb to 300 m, across the map, look down, dive";
function flight(from, to, back) {
  const yaw = Math.atan2(to[0] - from[0], -(to[1] - from[1]));
  return { name: FLIGHT_NAME, dur: 48, at: from, yaw, face: yaw, pitch: 0.1, fly: { to, back, high: 300 } };
}
var FlightPilot = class {
  constructor(seg) {
    this.seg = seg;
    this.step = "take off";
    this.since = 0;
    this.pressedAt = -1e9;
    this.t = -1;
    this.low = 0;
  }
  // t: seconds into the scene. input: the driver standing in for the thumbs (its fields are overwritten).
  drive(t, dt, input, player2, camera2) {
    if (t < this.t) {
      this.step = "take off";
      this.since = 0;
      this.pressedAt = -1e9;
      this.low = 0;
    }
    this.t = t;
    this.since += dt;
    const f = this.seg.fly, high = f.high || 300, to = f.to, back = f.back || f.to;
    const toward = (p) => Math.atan2(p[0] - player2.x, -(p[1] - player2.z));
    const next = (step) => {
      this.step = step;
      this.since = 0;
    };
    let yaw = toward(to), pitch = 0.1, moveY = 0, sprint = false, rise = false, press = false;
    const tap = () => {
      if (t - this.pressedAt > 1) {
        press = true;
        this.pressedAt = t;
      }
    };
    switch (this.step) {
      case "take off":
        if (!player2.flying && this.since > 0.3) tap();
        if (player2.flying && this.since > 1) next("climb");
        break;
      case "climb":
        pitch = -0.35;
        moveY = 1;
        sprint = true;
        rise = player2.altitude < high - 60;
        if (player2.altitude > high - 10) next("across");
        break;
      case "across": {
        pitch = clamp((player2.altitude - high) / 80, -0.35, 0.35);
        moveY = 1;
        sprint = true;
        if (Math.hypot(to[0] - player2.x, to[1] - player2.z) < 120 || this.since > 12) {
          this.down = toward(back);
          next("hover");
        }
        break;
      }
      case "hover":
        yaw = this.down;
        pitch = 1.3;
        if (this.since > 5) next("dive");
        break;
      case "dive":
        yaw = this.down;
        pitch = 0.62;
        moveY = 1;
        sprint = true;
        if (player2.altitude < 15) next("skim");
        break;
      case "skim":
        yaw = this.down;
        pitch = player2.altitude > 3 ? 0.45 : 0.06;
        moveY = 0.7;
        this.low = player2.altitude < 4 ? this.low + dt : 0;
        if (this.low > 1.5 || this.since > 8) next("land");
        break;
      default:
        yaw = camera2.yaw;
        pitch = 0.2;
        if (player2.flying) tap();
    }
    input.moveX = 0;
    input.moveY = moveY;
    input.sprint = sprint;
    input.jumpHeld = rise;
    input.jumpPressed = false;
    input.flyPressed = press;
    input.descend = false;
    const k = Math.min(1, dt * 3.5);
    input.lookDX = wrapAngle(yaw - camera2.yaw) * k / camera2.sens;
    input.lookDY = (pitch - camera2.pitch) * k / camera2.sens;
  }
};
function checkScript(place = "test") {
  if (place === "snow") return [
    { name: "from the moraine: the lake and the peak, then down onto the ice", dur: 16, at: [1392, 1716], yaw: 0.72, face: 0.72, pitch: 0.04, go: [[1450, 1640, "walk"]] },
    {
      name: "on the ice: heat, wind over the melt, a crush",
      dur: 30,
      at: [1560, 1500],
      yaw: 0.9,
      face: 0.9,
      casts: [{ t: 2, power: FIRE2, hold: 6, pitch: 0.08 }, { t: 10, power: WIND3, hold: 6, pitch: 0.07, dir: [1, 0], area: 0.3 }, { t: 18, power: GRAV, hold: 4, pitch: 0.08, dir: [0, -1], area: 0.25 }, { t: 24, power: ICE2, hold: 4, pitch: 0.08, dir: [0, 1] }]
    },
    {
      name: "among the pines: fire, wind into it, water on it, a lift",
      dur: 36,
      at: [1010, 2240],
      yaw: 0.6,
      face: 0.6,
      casts: [{ t: 2, power: FIRE2, hold: 5, pitch: 0.06, area: 0.25 }, { t: 9, power: WIND3, hold: 7, pitch: 0.05, dir: [0, 1], area: 0.3 }, { t: 18, power: WATER2, hold: 7, pitch: 0.06, area: 0.3 }, { t: 27, power: GRAV, hold: 6, pitch: 0.06, dir: [0, 1], area: 0.1 }]
    },
    {
      name: "on the slope: a slam for a slide, a whirl in the snow, two winds",
      dur: 36,
      at: [1820, 1560],
      yaw: -0.9,
      face: -0.9,
      pitch: 0,
      casts: [{ t: 2, power: GRAV, pitch: -0.02, area: 0.3 }, { t: 6, power: WIND3, hold: 7, pitch: 0.04, area: 0.22 }, { t: 15, power: WIND3, hold: 5, pitch: 0.04, dir: [1, 0], area: 0.3 }, { t: 21, power: WIND3, hold: 5, pitch: 0.04, dir: [-1, 0], area: 0.3 }, { t: 28, power: WATER2, hold: 6, pitch: 0.04, area: 0.3 }]
    },
    {
      name: "a gather that falls in on itself, and a run down the valley",
      dur: 34,
      at: [1392, 1716],
      yaw: 3.9,
      jumpEvery: 6,
      go: [[1340, 1790, "walk"], [1250, 1920, "sprint"], [1150, 2060, "sprint"], [1040, 2200, "sprint"]],
      casts: [{ t: 1, power: GRAV, hold: 3.2, pitch: 0.1, area: 0 }, { t: 14, power: ICE2 }, { t: 16, power: FIRE2 }, { t: 18, power: WATER2 }]
    },
    flight([1300, 1900], [1800, 1150], [1560, 1500])
  ];
  if (place === "prairie") return [
    { name: "from the hill: grass and flowers, then a walk into them", dur: 12, at: [1536, 1560], yaw: 0.785, face: 0.785, pitch: 0.08, go: [[1570, 1526, "walk"]] },
    // (quality held at its starting levels while each part of the picture is switched off alone: what each costs)
    { name: "what each part of the picture costs, in the flowers", dur: 1, cost: true, parts: ["draw: grass", "draw: flowers", "draw: terrain", "draw: plants", "draw: particles", "sim: grass near", "sim: flowers near"] },
    {
      name: "in the flowers: a breeze, a storm, a whirl, a touch of heat, a lift",
      dur: 34,
      at: [1560, 1536],
      yaw: 0.785,
      face: 0.785,
      casts: [
        { t: 1, power: WIND3, hold: 5, pitch: 0.1, dir: [1, 0], area: 0.3, str: 0.15 },
        { t: 7, power: WIND3, hold: 6, pitch: 0.1, dir: [1, 0], area: 0.3, str: 1 },
        { t: 14, power: WIND3, hold: 6, pitch: 0.1, area: 0.22 },
        { t: 21, power: FIRE2, hold: 5, pitch: 0.12, dir: [0, 1], str: 0.05 },
        { t: 27, power: GRAV, hold: 5, pitch: 0.1, dir: [0, 1], area: 0.25, str: 0.9 }
      ]
    },
    {
      name: "giant dandelions: a moderate wind blows them away, then a storm",
      dur: 16,
      at: [1752, 1662],
      yaw: 2.03,
      face: 2.03,
      casts: [{ t: 2, power: WIND3, hold: 6, pitch: 0.06, dir: [0, 1], area: 0.5, str: 0.28 }, { t: 9.5, power: WIND3, hold: 5, pitch: 0.06, dir: [1, 0], area: 0.5, str: 1 }]
    },
    {
      name: "tall grass: fire with the wind behind it, then water on it",
      dur: 36,
      at: [1250, 1560],
      yaw: -1.2,
      face: -1.2,
      casts: [{ t: 2, power: FIRE2, hold: 5, pitch: 0.08, area: 0.25 }, { t: 9, power: WIND3, hold: 8, pitch: 0.06, dir: [0, 1], area: 0.4, str: 0.6 }, { t: 20, power: WATER2, hold: 9, pitch: 0.07, area: 0.5 }, { t: 31, power: ICE2, hold: 4, pitch: 0.08 }]
    },
    {
      name: "among the sunflowers: a crush, two winds against each other, a black hole",
      dur: 36,
      at: [1600, 1496],
      yaw: 0.785,
      face: 0.785,
      casts: [
        { t: 2, power: GRAV, hold: 4, pitch: 0.06, dir: [0, -1], area: 0.3 },
        { t: 8, power: WIND3, hold: 5, pitch: 0.05, dir: [1, 0], area: 0.3 },
        { t: 13.5, power: WIND3, hold: 5, pitch: 0.05, dir: [-1, 0], area: 0.3 },
        { t: 20, power: GRAV, hold: 3.2, pitch: 0.08, area: 0 },
        { t: 32, power: WATER2 },
        { t: 34, power: ICE2 }
      ]
    },
    // (a thunderstorm; mist, then a wind that blows it away; bloom; time slowed, then rewound; a pair of portals, a
    // blink, and water poured into the entrance. The blink is held 0.15 s, still a tap, while the view tips down:
    // a hop of a few metres that stays out of the entrance, so the water at the same aim as the pair falls into it)
    {
      name: "lightning, mist, bloom, time and space at the pond",
      dur: 40,
      at: [1480, 1838],
      yaw: 3.14,
      face: 3.14,
      casts: [
        { t: 1, power: BOLT, hold: 5, pitch: 0.1, area: 0.8 },
        { t: 6.5, power: MIST2, hold: 4, pitch: 0.1, area: 0.8 },
        { t: 11.5, power: WIND3, hold: 4.5, pitch: 0.1, dir: [1, 0], area: 0.6, str: 0.7 },
        { t: 17, power: GROW, hold: 4, pitch: 0.16, area: 0.6 },
        { t: 22.5, power: TIME2, hold: 3, pitch: 0.12, area: 0.6 },
        { t: 27, power: TIME2, hold: 3, pitch: 0.12, dir: [0, -1], area: 0.6 },
        { t: 31.5, power: SPACE2, hold: 2, pitch: 0.12, dir: [0, 1], str: 0.6, area: 0.3 },
        { t: 35, power: SPACE2, hold: 0.15, pitch: 1.2 },
        { t: 36.5, power: WATER2, hold: 3, pitch: 0.12 }
      ]
    },
    flight([1e3, 1536], [2100, 1536], [1536, 1536])
  ];
  if (place === "desert") return [
    { name: "oasis from the rock, then down into the grass", dur: 16, at: [734, 2236], yaw: 0.82, face: 0.82, pitch: 0.16, go: [[790, 2180, "walk"]] },
    {
      name: "under the palms: wind, fire in the grass, water on it",
      dur: 32,
      at: [985, 2140],
      yaw: -1,
      face: -1,
      casts: [{ t: 2, power: WIND3, hold: 6, pitch: 0.05, area: 0.3 }, { t: 10, power: FIRE2, hold: 5, pitch: 0.1, sweep: 0.5, dir: [1, 0] }, { t: 19, power: WATER2, hold: 7, pitch: 0.1, sweep: 0.3 }, { t: 28, power: GRAV, pitch: 0.08 }]
    },
    {
      name: "dunes: wind, then water and heat close by",
      dur: 34,
      at: [1500, 1420],
      yaw: 1.2,
      face: 1.2,
      casts: [{ t: 3, power: WIND3, hold: 7, pitch: 0.05, sweep: 0.35, dir: [0, 1], area: 0.38 }, { t: 12, power: WATER2, hold: 6, pitch: 0.08 }, { t: 20, power: FIRE2, hold: 8, pitch: 0.08 }, { t: 29, power: GRAV, hold: 4.5, pitch: 0.06, dir: [0, 1], area: 0.3 }]
    },
    {
      name: "riverbed: a jet, ice on it, heat on the ice, a crush",
      dur: 34,
      at: [1010, 1560],
      yaw: 2.75,
      face: 2.75,
      casts: [
        { t: 2, power: WATER2, hold: 7, pitch: 0.07, dir: [0, 1] },
        { t: 10, power: ICE2, hold: 6, pitch: 0.07, area: 0.25 },
        { t: 17, power: FIRE2, hold: 6, pitch: 0.07 },
        { t: 24, power: ICE2, hold: 4, pitch: 0.07, dir: [0, 1] },
        { t: 29, power: GRAV, hold: 4, pitch: 0.07, dir: [0, -1], area: 0.3 }
      ]
    },
    {
      name: "dunes: two winds against each other, a whirl, a black hole",
      dur: 40,
      at: [1500, 1420],
      yaw: 1.2,
      face: 1.2,
      casts: [
        { t: 2, power: WIND3, hold: 5, pitch: 0.05, dir: [1, 0], area: 0.3 },
        { t: 7.5, power: WIND3, hold: 5, pitch: 0.05, dir: [-1, 0], area: 0.3 },
        { t: 14, power: WIND3, hold: 6, pitch: 0.06, area: 0.2 },
        { t: 22, power: GRAV, hold: 3.2, pitch: 0.07, area: 0 },
        { t: 34, power: FIRE2 },
        { t: 36, power: WATER2 },
        { t: 38, power: ICE2 }
      ]
    },
    flight([1e3, 1536], [2100, 1536], [1536, 1536])
  ];
  return [
    { name: "calm: standing, then walking", dur: 14, at: [1536, 1500], yaw: 0.6, face: 0.6, go: [[1522, 1522, "walk"]] },
    {
      name: "dunes: wind, then water and heat close by",
      dur: 34,
      at: [2420, 1280],
      yaw: 1.3,
      face: 1.3,
      casts: [{ t: 3, power: WIND3, hold: 7, pitch: 0.05, sweep: 0.35, dir: [0, 1] }, { t: 12, power: WATER2, hold: 6, pitch: 0.08 }, { t: 20, power: FIRE2, hold: 8, pitch: 0.08 }, { t: 30, power: GRAV, pitch: 0.06 }]
    },
    {
      name: "meadow: fire, wind, rain",
      dur: 32,
      at: [900, 2150],
      yaw: 3,
      face: 3,
      casts: [{ t: 2, power: FIRE2, hold: 5, pitch: 0.07, sweep: 0.5 }, { t: 9, power: WIND3, hold: 7, pitch: 0.06, sweep: 0.2, dir: [0, 1] }, { t: 18, power: WATER2, hold: 8, pitch: 0.06, area: 0.72 }, { t: 28, power: GRAV, pitch: 0.06 }]
    },
    {
      name: "snow slope: heat, blizzard",
      dur: 22,
      at: [1536, 800],
      yaw: 0,
      face: 0,
      casts: [{ t: 2, power: FIRE2, hold: 7, pitch: 0 }, { t: 11, power: WIND3, hold: 8, pitch: -0.02, sweep: 0.4, dir: [0, 1] }]
    },
    {
      name: "everything at once",
      dur: 38,
      at: [860, 2300],
      yaw: 2.4,
      jumpEvery: 5,
      go: [[900, 2330, "sprint"], [960, 2300, "sprint"], [960, 2240, "sprint"], [900, 2210, "sprint"], [850, 2250, "sprint"], [880, 2320, "run"]],
      casts: [
        { t: 2, power: FIRE2, hold: 6, pitch: 0.06, sweep: 0.6 },
        { t: 10, power: WIND3, hold: 7, pitch: 0.05, sweep: 0.4, dir: [0, 1] },
        { t: 19, power: WATER2, hold: 7, pitch: 0.07, sweep: 0.3 },
        { t: 28, power: FIRE2, hold: 6, pitch: 0.06, sweep: 0.5 },
        { t: 35, power: GRAV }
      ]
    },
    flight([1536, 2050], [1536, 1e3], [1536, 1500])
  ];
}
function quickScript(seconds = 12) {
  return [
    { name: "ladder, cool", dur: 1, ladder: [0, 2, 4], rung: 1.2 },
    { name: "parts switched off one by one", dur: 1, cost: true },
    {
      name: "a bit of everything",
      dur: seconds,
      go: [[0, 0, "run"]],
      relative: true,
      casts: [{ t: 1, power: WIND3, hold: 2, pitch: 0.06 }, { t: 4, power: WATER2, hold: 2, pitch: 0.08 }, { t: 7, power: FIRE2, pitch: 0.08 }, { t: 9, power: GRAV, hold: 2, pitch: 0.07, dir: [0, 1] }]
    }
  ];
}

// src/game/folk.js
var MAX_CREATURES2 = 256;
var CREATURE_FLOATS2 = 24;
var MAX_HOUSES2 = 96;
var HOUSE_FLOATS2 = 16;
var MAX_SHOTS2 = 64;
var SHOT_FLOATS2 = 8;
var SLOT_HOUSE = MAX_CREATURES2;
var SLOT_SHOT = MAX_CREATURES2 + MAX_HOUSES2;
var VILLAGER = 0;
var CHILD = 1;
var SPEAR = 2;
var ARCHER = 3;
var DEER = 10;
var WOLF = 11;
var GOAT = 12;
var CAMEL = 13;
var BISON = 14;
var HORSE = 15;
var RABBIT = 16;
var BEAR = 17;
var BIRD = 18;
var SHEEP = 19;
var KINDS = {
  [VILLAGER]: { person: true, h: 1.7, walk: 1.3, run: 5, knock: 20, hp: 1, react: "flee", shy: 0 },
  [CHILD]: { person: true, h: 1.15, walk: 1.2, run: 4.2, knock: 14, hp: 0.7, react: "flee", shy: 0 },
  [SPEAR]: { person: true, h: 1.75, walk: 1.4, run: 5.6, knock: 23, hp: 1.5, react: "fight", shy: 0, reach: 2.5, armed: true },
  [ARCHER]: { person: true, h: 1.72, walk: 1.4, run: 5.4, knock: 21, hp: 1.1, react: "fight", shy: 0, range: [16, 40], armed: true },
  [DEER]: { h: 1.5, walk: 1.3, run: 11, knock: 22, hp: 1, react: "flee", shy: 40 },
  [WOLF]: { h: 0.85, walk: 1.6, run: 9.5, knock: 16, hp: 1, react: "fight", shy: 0, reach: 1.9, bite: 5, hunter: 9 },
  [GOAT]: { h: 0.9, walk: 1, run: 7, knock: 14, hp: 0.8, react: "charge", shy: 18, reach: 1.5, bite: 5 },
  [CAMEL]: { h: 2.2, walk: 1.2, run: 7, knock: 34, hp: 1.6, react: "flee", shy: 14 },
  [BISON]: { h: 1.8, walk: 1.1, run: 9, knock: 40, hp: 2.2, react: "charge", shy: 12, reach: 2.2, bite: 10 },
  [HORSE]: { h: 1.7, walk: 1.5, run: 13, knock: 30, hp: 1.5, react: "flee", shy: 25 },
  [RABBIT]: { h: 0.35, walk: 1, run: 9, knock: 9, hp: 0.35, react: "flee", shy: 16 },
  [BEAR]: { h: 1.3, walk: 1.2, run: 8.5, knock: 38, hp: 2.6, react: "fight", shy: 0, reach: 2.3, bite: 9, hunter: 7 },
  [BIRD]: { h: 0.4, walk: 0.6, run: 14, knock: 7, hp: 0.3, react: "flee", shy: 25, bird: true },
  [SHEEP]: { h: 0.9, walk: 0.8, run: 5, knock: 14, hp: 0.7, react: "flee", shy: 9 }
};
var HOUSE = {
  0: { w: [5, 7], d: [4, 6], h: [2.6, 3.2], fuel: 0.35 },
  1: { w: [5, 7], d: [4.5, 6], h: [2.5, 2.9], fuel: 1 },
  2: { w: [5.5, 7.5], d: [4.5, 6], h: [2.8, 3.3], fuel: 1 },
  3: { w: [9, 11], d: [6.5, 8], h: [4.2, 5], fuel: 1 },
  4: { w: [2.2, 2.4], d: [2.2, 2.4], h: [1, 1.1], fuel: 0 },
  5: { w: [4, 5], d: [4, 5], h: [2.4, 2.9], fuel: 0.8 }
};
var PLACES3 = {
  desert: {
    villages: 0.32,
    houses: [4, 0, 0, 5, 0, 0, 5, 0],
    stock: [GOAT, GOAT, CAMEL],
    snow: 0,
    herds: [[CAMEL, 3, 6, 3], [GOAT, 4, 8, 3], [RABBIT, 2, 4, 2], [WOLF, 3, 5, 2], [BIRD, 3, 6, 2]]
  },
  snow: {
    villages: 0.26,
    houses: [1, 1, 5, 1, 1, 5, 1],
    stock: [SHEEP],
    snow: 1,
    herds: [[DEER, 4, 8, 3], [GOAT, 3, 6, 2], [WOLF, 3, 6, 2], [BEAR, 1, 1, 1], [RABBIT, 2, 4, 2], [BIRD, 3, 6, 2]]
  },
  prairie: {
    villages: 0.4,
    houses: [4, 2, 3, 2, 2, 2, 2],
    stock: [SHEEP, SHEEP, HORSE],
    snow: 0,
    herds: [[BISON, 6, 12, 3], [HORSE, 4, 8, 2], [DEER, 3, 6, 2], [RABBIT, 3, 6, 2], [WOLF, 2, 4, 2], [BIRD, 4, 8, 2]]
  }
};
var VCELL = 1152;
var NEAR = 1100;
var FAR2 = 1500;
var HERD_NEAR = [260, 620];
var HERD_FAR = 950;
var HERDS_MOST = 5;
var DRAW_FAR = 650;
var G2 = 9.8;
var hash = (a, b, c) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
var rngOf = (seed) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
var rnd2 = Math.random;
var pick = (a, r = rnd2) => a[Math.floor(r() * a.length) % a.length];
var lerpA = (a, b, t) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
};
var yawTo = (dx, dz) => Math.atan2(dx, -dz);
var Folk = class {
  constructor(map2) {
    this.map = map2;
    this.place = PLACES3[map2.meta.id] || null;
    this.creatures = [];
    this.houses = [];
    this.shots = [];
    this.herds = [];
    this.villages = [];
    this.state = /* @__PURE__ */ new Map();
    this.hits = [];
    this.freeSlots = [];
    for (let i = MAX_CREATURES2 - 1; i >= 0; i--) this.freeSlots.push(i);
    this.houseSlots = [];
    for (let i = MAX_HOUSES2 - 1; i >= 0; i--) this.houseSlots.push(SLOT_HOUSE + i);
    this.shotSlots = [];
    for (let i = MAX_SHOTS2 - 1; i >= 0; i--) this.shotSlots.push(SLOT_SHOT + i);
    this.herdClock = 0;
    this.fuelDue = [];
    this._resetGen = -1;
    this._seq = 0;
    this.seen = { village: false, fight: false };
    this.news = [];
    this.enabled = !!this.place;
    if (this.enabled) this._plan();
  }
  get origin() {
    const W = this.map.world;
    return W ? [W.x0, W.z0] : [0, 0];
  }
  // ---- where the villages stand (world m): every square of the world may hold one, on dry gentle land (as the
  // coarse world has it); and one near the start, on the map itself, in the way the player first looks
  _plan() {
    const map2 = this.map, W = map2.world, P = this.place, seed = (map2.meta.seed || 7) | 0;
    if (W) {
      const cw = W.coarse, n = cw.n, c = W.size / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer)), u = cw.data;
      const at = (x, z) => {
        const i = clamp(Math.floor(x / c), 0, n - 1), j = clamp(Math.floor(z / c), 0, n - 1);
        return (j * n + i) * 4;
      };
      const hAt = (x, z) => f[at(x, z)];
      const home = map2.meta.home || [0, 0], hs = map2.size;
      const cells = Math.floor(W.size / VCELL);
      for (let cj = 0; cj < cells; cj++) for (let ci = 0; ci < cells; ci++) {
        if (hash(ci, cj, seed * 3 + 1) > P.villages) continue;
        for (let t = 0; t < 8; t++) {
          const x = (ci + 0.12 + 0.76 * hash(ci, cj, seed + 10 + t)) * VCELL, z = (cj + 0.12 + 0.76 * hash(ci, cj, seed + 40 + t)) * VCELL;
          if (x > home[0] - 200 && x < home[0] + hs + 200 && z > home[1] - 200 && z < home[1] + hs + 200) continue;
          const h0 = hAt(x, z);
          let ok = true;
          for (const [ox2, oz2] of [[60, 0], [-60, 0], [0, 60], [0, -60], [42, 42], [-42, -42], [42, -42], [-42, 42]]) {
            const k = at(x + ox2, z + oz2);
            if (Math.abs(f[k] - h0) > 7 || f[k + 1] > 0.05 || (u[k + 3] & 255) > 140) {
              ok = false;
              break;
            }
          }
          if (ok && f[at(x, z) + 1] <= 0.05) {
            this.villages.push({ id: ci + "," + cj, x, z, seed: Math.floor(hash(ci, cj, seed + 99) * 1e9) });
            break;
          }
        }
      }
    }
    const [ox, oz] = this.origin, st = map2.meta.start || [map2.size / 2, map2.size / 2], yaw0 = map2.meta.startYaw || 0;
    const spot = this._homeSpot(st[0], st[1], yaw0);
    if (spot) this.villages.push({ id: "home", x: spot[0] + ox, z: spot[1] + oz, seed: 1234567 + seed, home: true });
  }
  _homeSpot(sx, sz, yaw0) {
    const tries = [];
    for (const r of [150, 190, 240, 300, 370, 450]) for (let a = 0; a <= 180; a += 15) for (const s of a ? [1, -1] : [1]) tries.push([r, yaw0 + s * a * Math.PI / 180, a + r / 20]);
    tries.sort((p, q) => p[2] - q[2]);
    for (const [r, a] of tries) {
      const x = sx + Math.sin(a) * r, z = sz - Math.cos(a) * r;
      if (this._flatDry(x, z, 34, 5)) return [x, z];
    }
    return null;
  }
  // Dry, gentle land over a round of radius r here (the map as built: heights within `rise` m, no water nor lake ice)
  _flatDry(x, z, r, rise) {
    const map2 = this.map;
    if (!map2.inside(x, z, r + 30)) return false;
    let lo = 1e9, hi = -1e9;
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4, rr = k === 0 ? 0 : r * (k < 7 ? 0.5 : 1);
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, h = map2.solidAt(px, pz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      if (this._water(px, pz) > 0.03 || this._ice(px, pz) > 0.05) return false;
    }
    return hi - lo <= rise;
  }
  _water(x, z) {
    const m = this.map;
    return m._bilinear(m.layers, x, z, 4, 3);
  }
  _ice(x, z) {
    const m = this.map;
    return m.ice ? m._bilinear(m.ice, x, z) : 0;
  }
  // ---- the frame
  // ctx: { dt, player, cam: {x, y, z}, powers, sim, world }
  update(ctx) {
    this.hits.length = 0;
    this.news.length = 0;
    if (!this.enabled) return;
    const { player: player2, sim } = ctx, dt = ctx.dt;
    if (sim.resetGen !== this._resetGen) {
      if (this._resetGen !== -1) this._clearAll(true);
      this._resetGen = sim.resetGen;
    }
    this.tick(dt);
    this._villages(player2, sim);
    this.herdClock -= dt;
    if (this.herdClock <= 0) {
      this.herdClock = 2 + rnd2() * 2;
      this._roam(player2);
    }
    if (this.fuelDue.length) {
      sim.addFuel(this.fuelDue.splice(0, 64));
    }
    const sense = this._sense(ctx);
    for (const h of this.houses) this._house(h, dt, ctx, sense);
    for (const g of this.herds) this._herd(g, dt, player2);
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      this._creature(c, dt, ctx, sense);
      if (c.gone) this._remove(c, i);
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      this._shot(s, dt, ctx);
      if (s.gone) {
        this.shotSlots.push(s.slot);
        this.shots.splice(i, 1);
      }
    }
    this._ask(sim);
  }
  // What the powers are doing this frame, worked out once for everyone: brushes that hurt and that only puzzle,
  // strikes, the black hole, mist, the portals
  _sense(ctx) {
    const { powers: powers2, player: player2 } = ctx, b = powers2.b, harm = [], odd = [];
    for (let i = 0; i < 8; i++) {
      const o = i * 12, kind = b[o + 3], s = b[o + 6];
      if (kind === 0 || s <= 0) continue;
      const x = b[o], z = b[o + 1], r = b[o + 2];
      if (r > 400) continue;
      const dir = b[o + 4] !== 0 || b[o + 5] !== 0;
      const bad = kind === 2 || kind === 5 || kind === 6 || kind === 15 && s > 0.2 || kind === 4 && (b[o + 11] >= -0.05 || s > 2.2) || kind === 1 && s > 22 || kind === 3 && (dir && s > 0.25 || s > 1.5);
      (bad ? harm : odd).push({ x, z, r, kind, s });
    }
    for (const t of powers2.thunder) harm.push({ x: t.x, z: t.z, r: 6, kind: 6, s: 1, strike: true });
    const fg = powers2.fogs;
    for (let i = 0; i < fg.length / 4; i++) if (fg[i * 4 + 3] > 0) odd.push({ x: fg[i * 4], z: fg[i * 4 + 1], r: fg[i * 4 + 2], kind: "mist", s: fg[i * 4 + 3] });
    const pt = powers2.portals;
    if (pt[3] > 0) {
      odd.push({ x: pt[0], z: pt[1], r: pt[2] + 5, kind: "portal", s: 1 });
      if (pt[7] > 0) odd.push({ x: pt[4], z: pt[5], r: pt[2] + 5, kind: "portal", s: 1 });
    }
    if (powers2.blink) odd.push({ x: powers2.blink.x, z: powers2.blink.z, r: 6, kind: "blink", s: 1 });
    const hole = powers2.hole;
    if (hole.on) harm.push({ x: hole.x, z: hole.z, r: hole.reach, kind: "hole", s: 1 });
    const alt = player2.y - this.map.solidAt(player2.x, player2.z);
    if (player2.flying && alt > 2.5 && alt < 40) odd.push({ x: player2.x, z: player2.z, r: 10, kind: "flyer", s: 1 });
    return { harm, odd, hole: hole.on ? hole : null };
  }
  // ---- villages come to life near the player and are put away far from it
  _villages(player2, sim) {
    const [ox, oz] = this.origin, map2 = this.map;
    for (const v of this.villages) {
      const x = v.x - ox, z = v.z - oz, d = Math.hypot(x - player2.x, z - player2.z);
      if (!v.on && !v.none && d < NEAR && map2.inside(x, z, 90)) {
        if (!v.firm) {
          v.firm = true;
          if (!this._flatDry(x, z, 34, 6)) {
            let to = null;
            for (let rr = 70; rr <= 420 && !to; rr += 50) for (let k = 0; k < 12 && !to; k++) {
              const a = k / 12 * Math.PI * 2 + rr * 0.01, tx = x + Math.cos(a) * rr, tz = z + Math.sin(a) * rr;
              if (this._flatDry(tx, tz, 34, 6)) to = [tx, tz];
            }
            if (!to) {
              v.none = true;
              continue;
            }
            v.x += to[0] - x;
            v.z += to[1] - z;
            continue;
          }
        }
        this._wake(v, x, z);
      } else if (v.on && (d > FAR2 || !map2.inside(x, z, 70))) this._sleep(v);
    }
  }
  _wake(v, x, z) {
    const st = this.state.get(v.id) || { pop: null, damage: [], burnt: [], angry: 0 };
    this.state.set(v.id, st);
    const r = rngOf(v.seed), P = this.place, map2 = this.map;
    const styles = P.houses, n = 4 + Math.floor(r() * (styles.length - 3));
    v.on = true;
    v.lx = x;
    v.lz = z;
    v.houses = [];
    v.people = [];
    v.angry = st.angry || 0;
    v.fear = 0;
    const placed = [];
    for (let i = 0; i < n && this.houseSlots.length; i++) {
      const style = styles[i % styles.length], H = HOUSE[style];
      const w = H.w[0] + r() * (H.w[1] - H.w[0]), dd = H.d[0] + r() * (H.d[1] - H.d[0]), hh = H.h[0] + r() * (H.h[1] - H.h[0]);
      let a = i / n * Math.PI * 2 + (r() - 0.5) * 0.5, rad = style === 4 ? r() * 4 : 13 + n * 2.2 + r() * 10;
      let hx = x + Math.cos(a) * rad, hz = z + Math.sin(a) * rad, ok = false;
      for (let t = 0; t < 6 && !ok; t++) {
        ok = placed.every((p) => Math.hypot(p.x - hx, p.z - hz) > p.rad + Math.max(w, dd) / 2 + 3);
        if (!ok) {
          rad += 5;
          hx = x + Math.cos(a) * rad;
          hz = z + Math.sin(a) * rad;
        }
      }
      if (!ok) continue;
      const yaw = yawTo(x - hx, z - hz) + (style === 4 ? r() * 6.3 : 0), cy = Math.cos(yaw), sy = Math.sin(yaw);
      let lo = 1e9, hi = -1e9, wet = 0;
      for (const [cx, cz] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const px = hx + cx * w / 2 * cy - cz * dd / 2 * sy, pz = hz + cx * w / 2 * sy + cz * dd / 2 * cy, h2 = map2.solidAt(px, pz);
        lo = Math.min(lo, h2);
        hi = Math.max(hi, h2);
        wet = Math.max(wet, this._water(px, pz), this._ice(px, pz));
      }
      if (hi - lo > 3.5 || wet > 0.05) continue;
      const h = {
        v,
        i,
        style,
        x: hx,
        z: hz,
        y: hi - 0.15,
        yaw,
        w,
        d: dd,
        hh,
        seed: r(),
        found: hi - lo + 0.5,
        rad: Math.max(w, dd) / 2,
        damage: st.damage[i] || 0,
        burnt: st.burnt[i] || 0,
        char: st.burnt[i] || 0,
        fire: 0,
        ice: 0,
        snowRoof: P.snow,
        slot: this.houseSlots.pop(),
        since: -1
      };
      h.since = this._seq;
      placed.push(h);
      this.houses.push(h);
      v.houses.push(h);
      if (H.fuel > 0 && h.burnt < 0.5) {
        const c = map2.cell, i0 = Math.floor((hx - h.rad) / c), j0 = Math.floor((hz - h.rad) / c), cells = Math.min(8, Math.ceil(h.rad * 2 / c) + 1);
        this.fuelDue.push([i0, j0, cells, cells, H.fuel]);
      }
    }
    const nh = v.houses.filter((h) => h.style !== 4).length;
    const want = st.pop !== null ? st.pop : Math.round(nh * (1.6 + r() * 0.8));
    const kinds = [];
    for (let i = 0; i < want; i++) {
      const k = i === 0 ? SPEAR : i === 1 && nh >= 3 ? ARCHER : i % 5 === 3 ? SPEAR : i % 7 === 5 ? ARCHER : i % 4 === 2 ? CHILD : VILLAGER;
      kinds.push(k);
    }
    for (const k of kinds) {
      const h = v.houses.length ? pick(v.houses, r) : null, a = r() * 6.3, rr = h ? h.rad + 2 + r() * 5 : r() * 20;
      const c = this._spawn(k, (h ? h.x : x) + Math.cos(a) * rr, (h ? h.z : z) + Math.sin(a) * rr, { village: v, brave: k === VILLAGER && r() < 0.3 });
      if (c) v.people.push(c);
    }
    if (st.pop === null) st.pop = want;
    const nStock = st.stock !== void 0 ? st.stock : 3 + Math.floor(r() * 5), sk = pick(P.stock, r), pa = r() * 6.3, pr = 24 + n * 3;
    for (let i = 0; i < nStock; i++) {
      const c = this._spawn(i % 3 === 2 ? pick(P.stock, r) : sk, x + Math.cos(pa) * pr + (r() - 0.5) * 14, z + Math.sin(pa) * pr + (r() - 0.5) * 14, { village: v, stock: true });
      if (c) v.people.push(c);
    }
    st.stock = nStock;
  }
  _sleep(v) {
    const st = this.state.get(v.id);
    st.damage = v.houses.map((h) => h.damage);
    st.burnt = [];
    for (const h of v.houses) st.burnt[h.i] = h.burnt;
    const dmg = [];
    for (const h of v.houses) dmg[h.i] = h.damage;
    st.damage = dmg;
    st.pop = v.people.filter((c) => !c.gone && !c.stock).length;
    st.stock = v.people.filter((c) => !c.gone && c.stock).length;
    st.angry = 0;
    for (const c of v.people) c.gone = true;
    for (let i = this.creatures.length - 1; i >= 0; i--) if (this.creatures[i].gone) this._remove(this.creatures[i], i);
    for (const h of v.houses) {
      this.houseSlots.push(h.slot);
      const k = this.houses.indexOf(h);
      if (k >= 0) this.houses.splice(k, 1);
    }
    v.on = false;
    v.houses = [];
    v.people = [];
  }
  _clearAll(forget) {
    for (const v of this.villages) if (v.on) this._sleep(v);
    for (const c of this.creatures) c.gone = true;
    for (let i = this.creatures.length - 1; i >= 0; i--) this._remove(this.creatures[i], i);
    for (const s of this.shots) this.shotSlots.push(s.slot);
    this.shots.length = 0;
    this.herds.length = 0;
    this.fuelDue.length = 0;
    if (forget) this.state.clear();
  }
  reset() {
    this._clearAll(true);
  }
  // ---- herds and packs: a few roam within reach of the player; those left far behind go
  _roam(player2) {
    const P = this.place, map2 = this.map;
    for (let i = this.herds.length - 1; i >= 0; i--) {
      const g = this.herds[i];
      if (Math.hypot(g.x - player2.x, g.z - player2.z) > HERD_FAR || g.members.every((c) => c.gone)) {
        for (const c of g.members) c.gone = true;
        this.herds.splice(i, 1);
      }
    }
    if (this.herds.length >= HERDS_MOST || this.creatures.length > MAX_CREATURES2 - 24) return;
    let tot = 0;
    for (const h of P.herds) tot += h[3];
    let w = rnd2() * tot, H = P.herds[0];
    for (const h of P.herds) {
      w -= h[3];
      if (w <= 0) {
        H = h;
        break;
      }
    }
    for (let t = 0; t < 10; t++) {
      const a = rnd2() * 6.283, r = HERD_NEAR[0] + rnd2() * (HERD_NEAR[1] - HERD_NEAR[0]), x = player2.x + Math.sin(a) * r, z = player2.z - Math.cos(a) * r;
      if (!this._flatDry(x, z, 12, 9) && H[0] !== BIRD) continue;
      if (H[0] === BIRD && !map2.inside(x, z, 120)) continue;
      if (this.villages.some((v) => v.on && Math.hypot(v.lx - x, v.lz - z) < 90)) continue;
      const g = { kind: H[0], x, z, gx: x, gz: z, t: 0, members: [], scared: 0 };
      const n = H[1] + Math.floor(rnd2() * (H[2] - H[1] + 1));
      for (let k = 0; k < n; k++) {
        const c = this._spawn(H[0], x + (rnd2() - 0.5) * 16, z + (rnd2() - 0.5) * 16, { herd: g });
        if (c) g.members.push(c);
      }
      this.herds.push(g);
      return;
    }
  }
  _herd(g, dt, player2) {
    const alive = g.members.filter((c) => !c.gone);
    if (!alive.length) return;
    let mx = 0, mz = 0;
    for (const c of alive) {
      mx += c.x;
      mz += c.z;
    }
    g.x = mx / alive.length;
    g.z = mz / alive.length;
    g.t -= dt;
    if (g.t <= 0 || Math.hypot(g.gx - g.x, g.gz - g.z) < 6) {
      g.t = 12 + rnd2() * 20;
      const a = rnd2() * 6.283, r = 20 + rnd2() * 50;
      g.gx = g.x + Math.cos(a) * r;
      g.gz = g.z + Math.sin(a) * r;
      if (!this.map.inside(g.gx, g.gz, 80) || this._water(g.gx, g.gz) > 0.05) {
        g.gx = g.x;
        g.gz = g.z;
      }
    }
    g.scared = Math.max(0, g.scared - dt);
    void player2;
  }
  // ---- making and letting go of creatures
  _spawn(kind, x, z, o = {}) {
    if (!this.freeSlots.length || !this.map.inside(x, z, 40)) return null;
    const K = KINDS[kind], map2 = this.map, y = map2.solidAt(x, z);
    const c = {
      kind,
      K,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: rnd2() * 6.283,
      phase: rnd2() * 6.283,
      speed: 0,
      seed: rnd2(),
      scale: kind === CHILD ? 0.65 : 0.9 + rnd2() * 0.22,
      village: o.village || null,
      herd: o.herd || null,
      stock: !!o.stock,
      brave: !!o.brave,
      state: "calm",
      t: rnd2() * 4,
      gx: x,
      gz: z,
      action: 0,
      actionT: 0,
      look: 0,
      mark: 0,
      markT: 0,
      hp: K.hp,
      heat: 0,
      char: 0,
      frozen: 0,
      wet: 0,
      hurt: 0,
      tilt: 0,
      tumble: 0,
      spin: 0,
      air: false,
      hidden: false,
      inside: null,
      threatX: x,
      threatZ: z,
      cool: 1 + rnd2() * 2,
      slot: this.freeSlots.pop(),
      since: this._seq,
      fix: 0,
      gone: false,
      out: 0,
      lastHp: K.hp,
      qx: x,
      qz: z,
      slow: 1
    };
    if (K.bird) {
      c.air = true;
      c.y = y + 20 + rnd2() * 25;
      c.orbit = rnd2() * 6.283;
      c.orbitR = 18 + rnd2() * 26;
    }
    this.creatures.push(c);
    return c;
  }
  _remove(c, i) {
    this.freeSlots.push(c.slot);
    this.creatures.splice(i, 1);
  }
  // Test helpers: put a creature or a village somewhere (window m)
  spawn(kind, x, z, o) {
    return this._spawn(kind, x, z, o);
  }
  addVillage(x, z, seed = 99) {
    const [ox, oz] = this.origin;
    const v = { id: "test" + this.villages.length, x: x + ox, z: z + oz, seed };
    this.villages.push(v);
    return v;
  }
  // ---- what the simulation answered for a creature, house or shot (null until its first answer has come back)
  _answer(e, sim) {
    if (sim.folkGot <= e.since || e.slot === void 0) return null;
    const o = e.slot * FOLK_OUT * 4, d = sim.folkData;
    return d.subarray(o, o + FOLK_OUT * 4);
  }
  // asks the simulation about everyone's spot for next time
  _ask(sim) {
    const p = sim.folkPoints;
    let top = 0;
    for (const c of this.creatures) {
      const k = (c.slot + 1) * 4;
      p[k] = c.x;
      p[k + 1] = c.z;
      p[k + 2] = 0.5;
      c.qx = c.x;
      c.qz = c.z;
      if (c.slot + 1 > top) top = c.slot + 1;
    }
    for (const h of this.houses) {
      const k = (h.slot + 1) * 4;
      p[k] = h.x;
      p[k + 1] = h.z;
      p[k + 2] = Math.max(2, h.rad);
      if (h.slot + 1 > top) top = h.slot + 1;
    }
    for (const s of this.shots) {
      const k = (s.slot + 1) * 4;
      p[k] = s.x;
      p[k + 1] = s.z;
      p[k + 2] = 0.3;
      if (s.slot + 1 > top) top = s.slot + 1;
    }
    for (const sl of this.freeSlots) if (sl < top) {
      const k = (sl + 1) * 4;
      p[k] = 1;
      p[k + 1] = 1;
      p[k + 2] = 0;
    }
    for (const sl of this.houseSlots) if (sl < top) {
      const k = (sl + 1) * 4;
      p[k] = 1;
      p[k + 1] = 1;
      p[k + 2] = 0;
    }
    for (const sl of this.shotSlots) if (sl < top) {
      const k = (sl + 1) * 4;
      p[k] = 1;
      p[k + 1] = 1;
      p[k + 2] = 0;
    }
    sim.folkN = Math.min(top, FOLK_POINTS);
    this._seq = sim.folkSeq;
  }
  // ---- a house: burns with the fire round it, breaks under a crush, a slam, a storm or a strike, is mended by time
  // turned back; while it stands its people can hide in it
  _house(h, dt, ctx, sense) {
    const d = this._answer(h, ctx.sim), wasDamage = h.damage, wasFire = h.fire;
    if (d) {
      const fire = d[3], temp = d[4], wind = Math.hypot(d[6], d[7]), g = d[8], chr = d[12], flat = d[13], shock = Math.hypot(d[16], d[17]), fuel = d[19];
      h.fire += (clamp(fire * 1.6, 0, 1) - h.fire) * Math.min(1, dt * 3);
      h.char = Math.max(h.char * 0.999, chr);
      if (h.char > 0.55 && fuel < 0.35 && HOUSE[h.style].fuel > 0) h.burnt = Math.max(h.burnt, h.char);
      if (h.char > 0.6 && h.fire > 0.5 && HOUSE[h.style].fuel > 0) h.damage = Math.min(0.62, h.damage + h.fire * dt * 0.06);
      if (h.burnt > 0.5) h.damage = Math.max(h.damage, 0.55 + 0.45 * smoothstep(0.5, 0.9, h.burnt));
      if (flat > 0.3 || g > 2.2) h.damage = Math.max(h.damage, clamp(Math.max(flat, (g - 2.2) / 2) * 1.3, 0, 1));
      if (wind > 42) h.damage = Math.min(1, h.damage + (wind - 42) / 30 * dt);
      if (shock > 0.45) h.damage = Math.min(1, h.damage + (shock - 0.45) * 1.2 * dt * 6);
      if (temp > 2) h.ice = Math.max(0, h.ice - dt * 0.05 * (1 + temp / 10));
      h.snowRoof = this.place.snow ? clamp(h.snowRoof + (temp > 3 ? -dt * 0.2 : dt * 0.02), 0, 1) : clamp(d[18] * 4, 0, 1);
    }
    for (const e of sense.harm) {
      const dd = Math.hypot(e.x - h.x, e.z - h.z);
      if (e.strike && dd < h.rad + 3) h.damage = Math.min(1, h.damage + 0.2);
      if (e.kind === 5 && dd < e.r + h.rad * 0.5) h.ice = Math.min(1, h.ice + dt * 1.5);
    }
    const tm = ctx.powers.timeAt(h.x, h.z);
    if (tm.rewind > 0.05) {
      h.damage = Math.max(0, h.damage - tm.rewind * dt * 0.4);
      h.burnt = Math.max(0, h.burnt - tm.rewind * dt * 0.4);
      h.char = Math.min(h.char, h.burnt);
    }
    if (h.damage > wasDamage + 0.02 || h.fire > 0.3 && wasFire <= 0.3) {
      h.v.angry = 45;
      h.v.fear = 30;
      h.v.fx = h.x;
      h.v.fz = h.z;
    }
  }
  // ---- a creature
  _creature(c, dt0, ctx, sense) {
    const { player: player2, powers: powers2, sim } = ctx, K = c.K, map2 = this.map;
    const tm = powers2.timeAt(c.x, c.z);
    c.slow = clamp(tm.scale, 0, 8);
    const dt = dt0 * c.slow;
    if (c.hidden) {
      this._hidden(c, dt0, player2);
      return;
    }
    c.hurt = Math.max(0, c.hurt - dt0 * 2.5);
    if (dt < 1e-4) {
      c.speed = 0;
      return;
    }
    const d = this._answer(c, sim);
    let depth = 0, fire = 0, temp = 10, ice = 0, wx = 0, wz = 0, g = 1, px = 0, py = 0, pz = 0, flat = 0, fx2 = 0, fz = 0, sx = 0, sz = 0, snow = 0;
    if (d) {
      depth = d[1];
      ice = d[2];
      fire = d[3];
      temp = d[4];
      wx = d[6];
      wz = d[7];
      g = d[8];
      px = d[9];
      py = d[10];
      pz = d[11];
      flat = d[13];
      fx2 = d[14];
      fz = d[15];
      sx = d[16];
      sz = d[17];
      snow = d[18];
      c.fix += (d[0] - map2.solidAt(c.qx, c.qz) - c.fix) * 0.3;
    }
    const ground = map2.solidAt(c.x, c.z) + c.fix, surface = ground + (depth > 0.02 ? depth : 0);
    const wind = Math.hypot(wx, wz), shock = Math.hypot(sx, sz);
    if (fire > 0.22 || temp > 75) {
      if (c.heat < 0.5) this._hurt(c, 0.05, true);
      c.heat = Math.max(c.heat, 1);
    }
    if (depth > 0.3 || c.wet > 0.6) {
      c.heat = Math.max(0, c.heat - dt * 3);
    }
    if (c.heat > 0) {
      c.heat = Math.max(0, c.heat - dt * 0.07);
      c.char = Math.min(1, c.char + dt * 0.12);
      this._hurt(c, dt * 0.07, false);
    }
    c.wet = depth > 0.2 ? 1 : Math.max(0, c.wet - dt * 0.03);
    let iced = temp < -28;
    for (const e of sense.harm) if (e.kind === 5 && Math.hypot(e.x - c.x, e.z - c.z) < e.r * 0.9) iced = true;
    if (iced) {
      if (c.frozen < 0.5) {
        c.action = 0;
        c.state = "frozen";
      }
      c.frozen = Math.min(1, c.frozen + dt * 2);
    } else if (c.frozen > 0) c.frozen = Math.max(0, c.frozen - dt * (temp > 15 ? 0.3 : 0.07) - c.heat * dt);
    if (sense.hole) {
      const h = sense.hole, dd = Math.hypot(h.x - c.x, h.z - c.z);
      if (dd < 3 + 2 * h.pull) {
        this._swallowed(c);
        return;
      }
    }
    if (!c.air && powers2.throughPortal) {
      const to = powers2.throughPortal(c.x, c.z);
      if (to && c.port !== true) {
        c.x = to[0] + (rnd2() - 0.5) * 2;
        c.z = to[1] + (rnd2() - 0.5) * 2;
        c.y = map2.solidAt(c.x, c.z) + 0.5;
        c.vy = 4;
        c.air = true;
        c.port = true;
        this._puzzle(c, 8);
      } else if (!to) c.port = false;
    }
    this._see(c, sense, player2);
    const frozenHard = c.frozen > 0.6;
    if (!K.bird) {
      const lift = py - G2 * (g - 1);
      if (!c.air && !frozenHard && (wind > K.knock * 1.5 || shock > 0.4 || lift > G2 * 0.55 || g < 0.3)) {
        c.air = true;
        c.vy = Math.max(c.vy, 2 + Math.max(0, lift) * 0.15 + shock * 4);
        c.spin = (rnd2() - 0.5) * 8;
        this._alarm(c, c.x - wx, c.z - wz, 0.6);
      } else if (!c.air && (wind > K.knock || shock > 0.18) && c.state !== "down") {
        this._knock(c, 0.08 + shock * 0.4);
      }
      if (flat > 0.35 || g > 2.4) {
        this._hurt(c, Math.max(flat, (g - 2.4) / 2) * dt * 3, true);
        if (c.state !== "down") this._knock(c, 0.2);
      }
    }
    if (c.air) this._fly(c, dt, { ground, surface, wx, wz, g, px, py, pz, sx, sz, depth });
    else {
      const want = frozenHard ? [0, 0] : this._think(c, dt, player2, ground);
      const grip = ice > 0.04 ? 1.5 : 8, slow = 1 / (1 + snow * 1.5 + (depth > 0.3 ? depth * 1.5 : 0));
      c.vx += (want[0] * slow - c.vx) * Math.min(1, grip * dt);
      c.vz += (want[1] * slow - c.vz) * Math.min(1, grip * dt);
      const push = smoothstep(K.knock * 0.4, K.knock, wind) * 0.5;
      c.vx += (wx - c.vx) * push * dt + sx * 20 * dt + px * dt;
      c.vz += (wz - c.vz) * push * dt + sz * 20 * dt + pz * dt;
      if (depth > 0.15) {
        const cr = clamp(depth / 1.2, 0, 1) * 0.8;
        c.vx += (fx2 - c.vx) * cr * dt;
        c.vz += (fz - c.vz) * cr * dt;
      }
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      const deep = depth > c.K.h * 0.55 * c.scale;
      c.y = deep ? surface - c.K.h * 0.55 * c.scale : map2.solidAt(c.x, c.z) + c.fix;
      c.swim = deep;
    }
    this._keepOut(c);
    const sp = Math.hypot(c.vx, c.vz);
    c.speed = c.air && !K.bird ? 0 : sp;
    if (!frozenHard && !K.bird) c.phase += folkPhaseRate(c.kind, sp, c.scale) * dt;
    if (sp > 0.25 && !c.air && c.state !== "down" && !frozenHard && c.action !== 2) c.yaw = lerpA(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 6));
    const lying = c.state === "down" ? 1 : 0;
    c.tilt += (lying - c.tilt) * Math.min(1, dt * (lying ? 6 : 2));
    if (!c.air) {
      c.tumble *= Math.exp(-dt * 6);
      c.spin = 0;
    }
    c.markT -= dt0;
    c.mark = c.state === "down" && c.out > 0 ? 4 : c.state === "hostile" ? 3 : c.state === "flee" && c.markT > 0 ? 2 : c.state === "confused" ? 1 : 0;
  }
  // hidden in a house: comes out when the danger has passed, or at once if the house burns or falls
  // (the armed, and the brave, come out to fight when their village is angry and the player comes near)
  _hidden(c, dt, player2) {
    const h = c.inside;
    c.t -= dt;
    const bad = !h || h.damage > 0.5 || h.fire > 0.3;
    const fight = (c.K.armed || c.brave) && c.village && c.village.angry > 0 && Math.hypot(player2.x - c.x, player2.z - c.z) < 60;
    if (fight) {
      c.hidden = false;
      c.inside = null;
      if (h) {
        const a = Math.atan2(player2.z - h.z, player2.x - h.x);
        c.x = h.x + Math.cos(a) * (h.rad + 1);
        c.z = h.z + Math.sin(a) * (h.rad + 1);
        c.y = this.map.solidAt(c.x, c.z);
      }
      c.since = this._seq;
      c.state = "calm";
      this._anger(c, 20);
      return;
    }
    if (bad || c.t <= 0 && (!c.village || c.village.fear <= 0)) {
      c.hidden = false;
      c.inside = null;
      if (h) {
        const a = rnd2() * 6.283;
        c.x = h.x + Math.cos(a) * (h.rad + 1);
        c.z = h.z + Math.sin(a) * (h.rad + 1);
        c.y = this.map.solidAt(c.x, c.z);
      }
      c.since = this._seq;
      if (bad) {
        if (h && h.fire > 0.3) c.heat = 1;
        this._alarm(c, h ? h.x : c.x, h ? h.z : c.z, 1);
      } else {
        c.state = "calm";
        c.t = 2;
      }
    }
  }
  // Powers it sees used near it: the harmful frighten (or anger), the harmless puzzle
  _see(c, sense, player2) {
    const K = c.K, far = c.K.person ? 55 : Math.max(35, K.shy + 20);
    for (const e of sense.harm) {
      const dd = Math.hypot(e.x - c.x, e.z - c.z);
      if (dd > e.r + far) continue;
      if (e.strike && dd < 4.5) {
        this._hurt(c, 0.6, true);
        if (rnd2() < 0.6) c.heat = 1;
        this._knock(c, 0);
      }
      this._alarm(c, e.x, e.z, 1);
      if (c.village && dd < e.r + 70) {
        c.village.angry = Math.max(c.village.angry, 40);
        c.village.fear = 30;
        c.village.fx = e.x;
        c.village.fz = e.z;
      }
      if (c.herd) c.herd.scared = 12;
      if (K.react === "fight" && !K.person && dd < e.r + 30) this._anger(c, 25);
    }
    if (c.state === "calm" || c.state === "confused" && c.t < 1) {
      for (const e of sense.odd) {
        const dd = Math.hypot(e.x - c.x, e.z - c.z);
        if (dd < e.r + (e.kind === "mist" ? 4 : 30)) {
          this._puzzle(c, 4 + rnd2() * 4);
          c.threatX = e.x;
          c.threatZ = e.z;
          break;
        }
      }
    }
    const pd = Math.hypot(player2.x - c.x, player2.z - c.z), onFoot = !player2.flying || player2.y - this.map.solidAt(player2.x, player2.z) < 3;
    if (c.state === "calm" || c.state === "confused") {
      if (K.shy && pd < K.shy && onFoot) {
        this._alarm(c, player2.x, player2.z, 0.5);
        if (c.herd) c.herd.scared = 6;
      }
      if (K.hunter && pd < K.hunter && onFoot) this._anger(c, 20);
    }
    if (c.village && c.village.angry > 0 && (K.armed || c.brave) && c.state !== "down" && c.state !== "frozen" && pd < 110) this._anger(c, 20);
    if (c.herd && c.herd.scared > 0 && c.state === "calm") this._alarm(c, c.herd.x * 2 - c.herd.gx, c.herd.z * 2 - c.herd.gz, 0.5);
  }
  _alarm(c, x, z, how) {
    if (c.state === "down" || c.state === "frozen" || c.state === "hostile") return;
    c.threatX = x;
    c.threatZ = z;
    if (c.state !== "flee") {
      c.markT = 3;
      c.hid = false;
    }
    c.state = "flee";
    c.t = Math.max(c.t, 6 + 6 * how + rnd2() * 4);
    c.action = c.K.person ? 1 : 0;
  }
  _puzzle(c, secs) {
    if (c.state === "down" || c.state === "frozen" || c.state === "hostile" || c.state === "flee") return;
    c.state = "confused";
    c.t = secs;
    c.action = 4;
    c.actionT = 0;
  }
  _anger(c, secs) {
    if (c.state === "down" || c.state === "frozen") return;
    if (c.state !== "hostile") {
      c.markT = 3;
      c.cool = Math.min(c.cool, 0.8 + rnd2());
      c.action = 0;
      if (!this.seen.fight && c.K.person) {
        this.seen.fight = true;
        this.news.push("The villagers are fighting back!");
      }
    }
    c.state = "hostile";
    c.t = Math.max(c.t, secs);
  }
  _knock(c, hurt) {
    this._hurt(c, hurt, true);
    if (c.state === "down") return;
    c.state = "down";
    c.t = 1.5 + rnd2() * 2;
    c.action = 0;
  }
  _hurt(c, amount, flash) {
    if (amount <= 0) return;
    c.hp -= amount;
    if (flash) c.hurt = 1;
    if (c.village) {
      c.village.angry = Math.max(c.village.angry, 40);
      c.village.fear = 30;
    }
    if (c.K.react === "fight" || c.K.react === "charge" || c.brave) {
      if (c.state !== "down") this._anger(c, c.K.react === "charge" ? 6 : 30);
    } else if (c.state !== "down") this._alarm(c, c.threatX, c.threatZ, 1);
    if (c.hp <= 0 && c.out <= 0) {
      c.out = 25 + rnd2() * 15;
      c.state = "down";
      c.t = c.out;
      c.action = 0;
    }
  }
  _swallowed(c) {
    c.gone = true;
    if (c.village && !c.stock) {
      const st = this.state.get(c.village.id);
      if (st && st.pop > 0) st.pop--;
    }
  }
  // In the air: thrown by a storm, carried by a lift, falling. It tumbles; landing hard hurts.
  _fly(c, dt, f) {
    const K = c.K;
    if (K.bird) {
      this._bird(c, dt, f);
      return;
    }
    const drag = 0.12 + (K.knock < 12 ? 0.2 : 0);
    c.vx += ((f.wx - c.vx) * drag + f.px + f.sx * 20) * dt;
    c.vz += ((f.wz - c.vz) * drag + f.pz + f.sz * 20) * dt;
    c.vy += (-G2 * f.g + f.py) * dt;
    c.vy *= Math.exp(-dt * 0.15);
    if (c.y > f.ground + 45 && c.vy > 0) c.vy *= Math.exp(-dt * 3);
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    c.tumble += c.spin * dt;
    c.spin += (rnd2() - 0.5) * dt * 4;
    c.action = c.K.person ? 1 : 0;
    const floor = this.map.solidAt(c.x, c.z) + c.fix, water = f.depth > 0.5 ? floor + f.depth : floor;
    if (c.y <= water) {
      const hit = -c.vy;
      c.y = floor;
      c.air = false;
      c.vy = 0;
      if (f.depth > 0.5) {
        c.y = water - K.h * 0.55 * c.scale;
        c.wet = 1;
        c.heat = 0;
        this._alarm(c, c.x - c.vx, c.z - c.vz, 1);
      } else if (hit > 7) {
        this._knock(c, (hit - 7) * 0.08);
      } else {
        this._alarm(c, c.threatX, c.threatZ, 0.5);
      }
      c.vx *= 0.3;
      c.vz *= 0.3;
    }
  }
  _bird(c, dt, f) {
    const g = c.herd, cx = g ? g.x : c.x, cz = g ? g.z : c.z, scared = c.state === "flee";
    c.orbit += dt * (scared ? 0.5 : 0.22) * (c.seed > 0.5 ? 1 : -1);
    const r = c.orbitR * (scared ? 3 : 1), tx = cx + Math.cos(c.orbit) * r, tz = cz + Math.sin(c.orbit) * r;
    const ty = f.ground + (scared ? 70 : 28 + c.seed * 25);
    const ax = (tx - c.x) * 0.6 - c.vx * 0.8 + f.wx * 0.3, az = (tz - c.z) * 0.6 - c.vz * 0.8 + f.wz * 0.3;
    c.vx += ax * dt;
    c.vz += az * dt;
    c.vy += ((ty - c.y) * 0.8 - c.vy * 1.2 + f.py) * dt;
    if (f.wx * f.wx + f.wz * f.wz > 400) {
      c.vx += f.wx * dt;
      c.vz += f.wz * dt;
    }
    c.x += c.vx * dt;
    c.y = Math.max(f.ground + 3, c.y + c.vy * dt);
    c.z += c.vz * dt;
    const sp = Math.hypot(c.vx, c.vz);
    if (sp > 0.5) c.yaw = lerpA(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 4));
    c.phase += dt * (scared ? 20 : 13 + 6 * Math.sin(c.orbit * 3));
    if (c.state !== "calm") {
      c.t -= dt;
      if (c.t <= 0) c.state = "calm";
    }
    if (c.heat > 0 || c.hp <= 0) {
      c.gone = c.hp <= 0;
    }
  }
  // What it wants to do now, as a velocity along the ground (m/s)
  _think(c, dt, player2, ground) {
    const K = c.K;
    c.t -= dt;
    c.cool -= dt;
    const run = K.run * (c.heat > 0 ? 1.1 : 1) * (c.hp < 0.3 ? 0.6 : 1), walk = K.walk;
    const toward = (x, z, v) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      return d < 0.3 ? [0, 0] : [dx / d * v, dz / d * v];
    };
    if (c.state === "down" || c.state === "frozen") return this._still(c, dt);
    if (c.heat > 0.3 && !K.bird) {
      c.action = K.person ? 1 : 0;
      c.actionT = (c.actionT + dt * 3) % 1;
      if (c.t <= 0) {
        c.t = 0.6 + rnd2() * 0.8;
        c.gx = c.x + (rnd2() - 0.5) * 30;
        c.gz = c.z + (rnd2() - 0.5) * 30;
      }
      return toward(c.gx, c.gz, run);
    }
    switch (c.state) {
      case "flee": {
        c.action = K.person ? c.markT > 0 ? 1 : 0 : 0;
        c.actionT = (c.actionT + dt * 3) % 1;
        if (c.t <= 0) {
          c.state = "calm";
          c.t = 2 + rnd2() * 3;
          c.action = 0;
          return [0, 0];
        }
        if (K.person && c.village && !c.hid) {
          let best = null, bd = 60;
          for (const h of c.village.houses) {
            if (h.style === 4 || h.damage > 0.4 || h.fire > 0.2) continue;
            const dh = Math.hypot(h.x - c.x, h.z - c.z), away = (h.x - c.x) * (c.x - c.threatX) + (h.z - c.z) * (c.z - c.threatZ);
            if (dh < bd && (away > -0.2 * dh * Math.hypot(c.x - c.threatX, c.z - c.threatZ) || dh < 12)) {
              best = h;
              bd = dh;
            }
          }
          if (best) {
            if (bd < best.rad + 1.2) {
              c.hidden = true;
              c.inside = best;
              c.t = 14 + rnd2() * 14;
              c.vx = c.vz = 0;
              return [0, 0];
            }
            return toward(best.x, best.z, run);
          }
          c.hid = true;
        }
        let ax = c.x - c.threatX, az = c.z - c.threatZ, al = Math.hypot(ax, az) || 1;
        ax /= al;
        az /= al;
        for (let k = 0; k < 6; k++) {
          const tx = c.x + ax * 8, tz = c.z + az * 8;
          if (this.map.inside(tx, tz, 60) && this._water(tx, tz) < 0.3) break;
          const a = (k % 2 ? 1 : -1) * (k + 1) * 0.5, ca = Math.cos(a), sa = Math.sin(a);
          [ax, az] = [ax * ca - az * sa, ax * sa + az * ca];
        }
        return [ax * run, az * run];
      }
      case "confused": {
        c.action = K.person ? 4 : 4;
        c.actionT = (c.actionT + dt * 0.5) % 1;
        c.look = Math.sin(c.t * 2.3 + c.seed * 6) * 0.9;
        if (c.t <= 0) {
          c.state = "calm";
          c.action = 0;
          c.look = 0;
          c.t = 1 + rnd2() * 3;
          return [0, 0];
        }
        if (Math.sin(c.t * 1.3 + c.seed * 10) > 0.6) {
          const a = c.yaw + Math.sin(c.t * 0.7) * 2;
          return [Math.sin(a) * walk * 0.5, -Math.cos(a) * walk * 0.5];
        }
        return [0, 0];
      }
      case "hostile":
        return this._fight(c, dt, player2, ground);
      default:
        break;
    }
    c.look *= Math.exp(-dt * 2);
    if (K.person) {
      const pdx = player2.x - c.x, pdz = player2.z - c.z;
      if (pdx * pdx + pdz * pdz < 110 && !player2.flying) {
        c.yaw = lerpA(c.yaw, yawTo(pdx, pdz), Math.min(1, dt * 3));
        c.action = 0;
        return [0, 0];
      }
    }
    if (c.village && c.village.fear > 0 && K.person) {
      this._alarm(c, c.village.fx || c.threatX, c.village.fz || c.threatZ, 0.5);
      return [0, 0];
    }
    if (c.t <= 0) {
      c.t = 3 + rnd2() * 8;
      const home = c.herd ? [c.herd.gx, c.herd.gz] : c.village ? [c.village.lx, c.village.lz] : [c.x, c.z];
      const r = c.herd ? 10 : c.stock ? 18 : 32, a = rnd2() * 6.283;
      if (rnd2() < (K.person ? 0.45 : 0.3)) {
        c.gx = c.x;
        c.gz = c.z;
        c.action = K.person ? 0 : 1;
      } else {
        c.gx = home[0] + Math.cos(a) * r * rnd2();
        c.gz = home[1] + Math.sin(a) * r * rnd2();
        c.action = 0;
        if (c.stock && c.village) {
          c.gx += (c.x - c.village.lx) * 0.6;
          c.gz += (c.z - c.village.lz) * 0.6;
        }
      }
      if (this._water(c.gx, c.gz) > 0.1) {
        c.gx = c.x;
        c.gz = c.z;
      }
    }
    const dd = Math.hypot(c.gx - c.x, c.gz - c.z);
    if (dd < 1) {
      if (!K.person && c.action === 0 && rnd2() < dt * 0.3) c.action = 1;
      return [0, 0];
    }
    return toward(c.gx, c.gz, walk * (dd > 25 ? 1.6 : 1));
  }
  // lying knocked down (out cold for a while if badly hurt), or frozen: gets up, or thaws, in time
  _still(c, dt) {
    const K = c.K;
    if (c.state === "frozen") {
      if (c.frozen < 0.3) {
        c.state = "confused";
        c.t = 4;
        c.action = 4;
      }
      return [0, 0];
    }
    if (c.out > 0) {
      c.out -= dt;
      if (c.out > 0) return [0, 0];
      c.hp = Math.max(c.hp, K.hp * 0.35);
      c.t = 0;
    }
    if (c.t <= 0 && c.heat < 0.3) {
      c.state = "calm";
      c.t = 0;
      if ((K.react === "fight" || c.brave) && c.hp > K.hp * 0.3) this._anger(c, 20);
      else this._alarm(c, c.threatX, c.threatZ, 1);
    }
    return [0, 0];
  }
  // Turned on the player: spearmen and hunters close in and strike; archers keep their distance and shoot; the brave
  // throw stones; a grazer charges once
  _fight(c, dt, player2, ground) {
    const K = c.K;
    const dx = player2.x - c.x, dz = player2.z - c.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const alt = player2.y - this.map.solidAt(player2.x, player2.z);
    if (d > 130 || c.t <= 0) {
      if (d > 60 || c.t <= -10) {
        c.state = "calm";
        c.t = 2;
        c.action = 0;
        if (c.village) c.village.angry = Math.min(c.village.angry, 5);
        return [0, 0];
      }
    }
    if (c.hp < K.hp * 0.25 && K.person) {
      c.state = "calm";
      this._alarm(c, player2.x, player2.z, 1);
      return [0, 0];
    }
    c.t = Math.max(c.t, d < 70 ? 4 : c.t);
    c.yaw = lerpA(c.yaw, yawTo(dx, dz), Math.min(1, dt * 8));
    if (c.action === 2) {
      const was = c.actionT;
      c.actionT += dt / (K.range ? 0.9 : c.kind === SPEAR ? 0.55 : 0.5);
      const at = K.range ? 0.68 : K.person ? 0.52 : K.react === "charge" ? 0.57 : 0.5;
      if (was < at && c.actionT >= at) this._strike(c, player2, d, alt);
      if (c.actionT >= 1) {
        c.action = 0;
        c.actionT = 0;
        c.cool = K.range ? 1.6 + rnd2() * 1.2 : 1 + rnd2() * 0.8;
        if (K.react === "charge") {
          c.state = "calm";
          this._alarm(c, player2.x, player2.z, 0.3);
        }
      }
      return K.reach && !K.person ? [ux * K.run * 0.6, uz * K.run * 0.6] : [0, 0];
    }
    const thrower = K.range || c.brave && !K.reach || c.kind === SPEAR && (alt > 3 || d > 14) && d < 28;
    if (K.range || c.brave && c.kind !== SPEAR) {
      const [lo, hi] = K.range || [7, 18];
      if (c.cool <= 0 && d >= lo * 0.6 && d <= hi * 1.15) {
        c.action = 2;
        c.actionT = 0;
        return [0, 0];
      }
      if (d < lo) return [-ux * K.run * 0.7, -uz * K.run * 0.7];
      if (d > hi) return [ux * K.run * 0.8, uz * K.run * 0.8];
      return [-uz * K.walk * 0.5 * (c.seed > 0.5 ? 1 : -1), ux * K.walk * 0.5 * (c.seed > 0.5 ? 1 : -1)];
    }
    if (thrower && c.cool <= 0) {
      c.action = 2;
      c.actionT = 0;
      c.throwNow = true;
      return [0, 0];
    }
    const reach = K.reach || 2;
    if (alt > reach + 1.5) {
      c.look = Math.sin(performance.now() / 600 + c.seed * 9) * 0.6;
      return d > 6 ? [ux * K.walk, uz * K.walk] : [0, 0];
    }
    if (d < reach + 0.4 && c.cool <= 0) {
      c.action = 2;
      c.actionT = 0;
      c.throwNow = false;
      return [0, 0];
    }
    if (!K.person && c.cool > 0 && d < 7) return [-uz * K.run * 0.5 + -ux * 2, ux * K.run * 0.5 - uz * 2];
    return [ux * K.run, uz * K.run];
  }
  // the blow lands (or the shot leaves)
  _strike(c, player2, d, alt) {
    const K = c.K, chest = player2.y + 1.1;
    if (K.range || c.brave && c.kind !== SPEAR || c.throwNow) {
      const kind = K.range ? rnd2() < 0.15 ? 3 : 0 : c.kind === SPEAR ? 1 : 2, speed = kind === 2 ? 15 : kind === 1 ? 21 : 34;
      const sx = c.x + Math.sin(c.yaw) * 0.4, sy = c.y + 1.45 * c.scale, sz = c.z - Math.cos(c.yaw) * 0.4;
      const T = d / speed, tx = player2.x + player2.vx * T * 0.8 + (rnd2() - 0.5) * d * 0.04, tz = player2.z + player2.vz * T * 0.8 + (rnd2() - 0.5) * d * 0.04, ty = chest + (player2.flying ? player2.vy * T * 0.5 : 0);
      this._launch(kind, sx, sy, sz, tx, ty, tz, speed, c);
      return;
    }
    if (d < (K.reach || 2) + 0.8 && alt < (K.reach || 2) + 1) {
      const push = K.bite || 6, ux = (player2.x - c.x) / (d || 1), uz = (player2.z - c.z) / (d || 1);
      this.hits.push({ x: ux, z: uz, push, up: push * 0.45, hurt: 0.5 + push / 20, what: c.kind === SPEAR ? "spear" : c.kind === BEAR ? "claw" : !K.person && K.react === "fight" ? "bite" : "butt" });
    }
  }
  _launch(kind, x, y, z, tx, ty, tz, v, by) {
    if (!this.shotSlots.length) return;
    const dx = tx - x, dz = tz - z, dy = ty - y, dh = Math.hypot(dx, dz) || 1;
    const g = G2, v2 = v * v, disc2 = v2 * v2 - g * (g * dh * dh + 2 * dy * v2);
    const ang = disc2 >= 0 ? Math.atan((v2 - Math.sqrt(disc2)) / (g * dh)) : Math.PI / 4;
    const ch = Math.cos(ang) * v, s = { kind, x, y, z, vx: dx / dh * ch, vy: Math.sin(ang) * v, vz: dz / dh * ch, life: 0, stuck: 0, fade: 1, by, slot: this.shotSlots.pop(), since: this._seq, bounced: false };
    this.shots.push(s);
  }
  // A thing in flight: falls, drifts in the wind (a storm sweeps it away), burns in a fire, sticks in the ground;
  // one that reaches the player knocks them back
  _shot(s, dt, ctx) {
    const { player: player2, sim } = ctx, map2 = this.map;
    s.life += dt;
    if (s.stuck) {
      s.fade -= dt / 8;
      if (s.fade <= 0) s.gone = true;
      return;
    }
    const d = this._answer(s, sim);
    let wx = 0, wz = 0, fire = 0, wpy = 0;
    if (d) {
      wx = d[6];
      wz = d[7];
      fire = d[3];
      wpy = d[10] - G2 * (d[8] - 1);
    }
    if (fire > 0.4 && s.kind !== 2) {
      s.gone = true;
      return;
    }
    const drag = s.kind === 0 || s.kind === 3 ? 0.18 : s.kind === 1 ? 0.08 : 0.04;
    const ox = s.x, oy = s.y, oz = s.z;
    s.vx += (wx - s.vx) * drag * dt;
    s.vz += (wz - s.vz) * drag * dt;
    s.vy += (-G2 + wpy) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    const bx = player2.x, bz = player2.z, by0 = player2.y + 0.3, by1 = player2.y + 1.7;
    const sx = s.x - ox, sy = s.y - oy, sz = s.z - oz, L2 = sx * sx + sy * sy + sz * sz || 1e-6;
    let t = ((bx - ox) * sx + (clamp(oy, by0, by1) - oy) * sy + (bz - oz) * sz) / L2;
    t = clamp(t, 0, 1);
    const qx = ox + sx * t, qy = oy + sy * t, qz = oz + sz * t, dd = Math.hypot(qx - bx, Math.max(0, qy - by1, by0 - qy), qz - bz);
    if (dd < 0.5 && s.life > 0.05) {
      const sp = Math.hypot(s.vx, s.vz) || 1, push = s.kind === 1 ? 7 : s.kind === 2 ? 3.5 : 4.5;
      this.hits.push({ x: s.vx / sp, z: s.vz / sp, push, up: push * 0.35, hurt: s.kind === 1 ? 0.8 : 0.5, what: ["arrow", "spear", "stone", "arrow"][s.kind], burn: s.kind === 3 });
      s.gone = true;
      return;
    }
    const floor = map2.solidAt(s.x, s.z);
    if (s.y <= floor) {
      if (s.kind === 2 && !s.bounced) {
        s.bounced = true;
        s.y = floor + 0.05;
        s.vy = Math.abs(s.vy) * 0.3;
        s.vx *= 0.4;
        s.vz *= 0.4;
        return;
      }
      s.y = floor + (s.kind === 2 ? 0.08 : 0.25);
      s.stuck = 1;
    }
    if (s.life > 12 || !map2.inside(s.x, s.z, 5)) s.gone = true;
  }
  // keeps creatures out of the houses (unless hiding in one) and inside the window
  _keepOut(c) {
    for (const h of this.houses) {
      if (h.damage > 0.7) continue;
      const dx = c.x - h.x, dz = c.z - h.z, d = Math.hypot(dx, dz), r = h.rad + 0.4;
      if (d < r && d > 0.01) {
        c.x = h.x + dx / d * r;
        c.z = h.z + dz / d * r;
      }
    }
    const m = 30, s = this.map.size;
    if (c.x < m || c.z < m || c.x > s - m || c.z > s - m) {
      if (!c.village) c.gone = true;
      c.x = clamp(c.x, m, s - m);
      c.z = clamp(c.z, m, s - m);
    }
  }
  // the player is kept out of standing houses too: returns how far to move them [dx, dz]
  pushOut(x, z, y) {
    let ox = 0, oz = 0;
    for (const h of this.houses) {
      if (h.damage > 0.7 || y > h.y + h.hh + 1.5) continue;
      const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz), r = h.rad + 0.35;
      if (d < r && d > 0.01) {
        ox += dx / d * (r - d);
        oz += dz / d * (r - d);
      }
    }
    return [ox, oz];
  }
  // The window moved by (dx, dz) metres: everything here moves with it
  shift(dx, dz) {
    for (const c of this.creatures) {
      c.x -= dx;
      c.z -= dz;
      c.gx -= dx;
      c.gz -= dz;
      c.threatX -= dx;
      c.threatZ -= dz;
      c.qx -= dx;
      c.qz -= dz;
      c.since = this._seq;
    }
    for (const h of this.houses) {
      h.x -= dx;
      h.z -= dz;
      h.since = this._seq;
    }
    for (const s of this.shots) {
      s.x -= dx;
      s.z -= dz;
      s.since = this._seq;
    }
    for (const g of this.herds) {
      g.x -= dx;
      g.z -= dz;
      g.gx -= dx;
      g.gz -= dz;
    }
    for (const v of this.villages) if (v.on) {
      v.lx -= dx;
      v.lz -= dz;
      if (v.fx !== void 0) {
        v.fx -= dx;
        v.fz -= dz;
      }
    }
  }
  // Ages the villages' moods (call once a frame)
  tick(dt) {
    for (const v of this.villages) if (v.on) {
      v.angry = Math.max(0, v.angry - dt);
      v.fear = Math.max(0, v.fear - dt);
    }
  }
  // ---- for the drawing: fills the arrays (nothing beyond what can be seen well)
  fill(draw, cam) {
    if (!draw || draw.hold) return;
    let n = 0;
    const C2 = draw.creatures;
    if (this.enabled) for (const c of this.creatures) {
      if (c.hidden || n >= MAX_CREATURES2) continue;
      if (Math.hypot(c.x - cam.x, c.z - cam.z) > DRAW_FAR) continue;
      const o = n * CREATURE_FLOATS2;
      n++;
      C2[o] = c.x;
      C2[o + 1] = c.y;
      C2[o + 2] = c.z;
      C2[o + 3] = c.yaw;
      C2[o + 4] = c.kind;
      C2[o + 5] = c.phase;
      C2[o + 6] = c.speed;
      C2[o + 7] = c.seed;
      C2[o + 8] = c.tilt;
      C2[o + 9] = c.tumble;
      C2[o + 10] = c.action;
      C2[o + 11] = c.actionT;
      C2[o + 12] = c.look;
      C2[o + 13] = clamp(c.heat, 0, 1);
      C2[o + 14] = c.char;
      C2[o + 15] = 0;
      C2[o + 16] = c.frozen;
      C2[o + 17] = c.wet;
      C2[o + 18] = c.hurt;
      C2[o + 19] = c.mark;
      C2[o + 20] = c.scale;
      C2[o + 21] = c.kind === SPEAR ? 1 : c.kind === ARCHER ? 2 : 0;
      C2[o + 22] = c.air || c.K.bird ? this.map.solidAt(c.x, c.z) : c.y;
      C2[o + 23] = 0;
    }
    draw.nCreatures = n;
    let m = 0;
    const H = draw.houses;
    if (this.enabled) for (const h of this.houses) {
      if (m >= MAX_HOUSES2) break;
      const o = m * HOUSE_FLOATS2;
      m++;
      H[o] = h.x;
      H[o + 1] = h.y;
      H[o + 2] = h.z;
      H[o + 3] = h.yaw;
      H[o + 4] = h.w;
      H[o + 5] = h.d;
      H[o + 6] = h.hh;
      H[o + 7] = h.style;
      H[o + 8] = h.seed;
      H[o + 9] = h.damage;
      H[o + 10] = Math.max(h.char, h.burnt);
      H[o + 11] = h.fire;
      H[o + 12] = h.ice;
      H[o + 13] = h.snowRoof;
      H[o + 14] = h.found;
      H[o + 15] = 0;
    }
    draw.nHouses = m;
    let k = 0;
    const S = draw.shots;
    for (const s of this.shots) {
      if (k >= MAX_SHOTS2) break;
      const o = k * SHOT_FLOATS2;
      k++;
      const sp = Math.hypot(s.vx, s.vy, s.vz) || 1;
      if (!s.stuck) {
        s.dx = s.vx / sp;
        s.dy = s.vy / sp;
        s.dz = s.vz / sp;
      }
      S[o] = s.x;
      S[o + 1] = s.y;
      S[o + 2] = s.z;
      S[o + 3] = s.kind;
      S[o + 4] = s.dx || 0;
      S[o + 5] = s.dy || 0;
      S[o + 6] = s.dz || 1;
      S[o + 7] = s.stuck ? Math.max(0.06, s.fade) : 1;
    }
    draw.nShots = k;
  }
  // How many of each there are now (for tests and the meter)
  count() {
    const o = { people: 0, animals: 0, houses: this.houses.length, villages: this.villages.filter((v) => v.on).length, shots: this.shots.length, states: {} };
    for (const c of this.creatures) {
      if (c.K.person) o.people++;
      else o.animals++;
      o.states[c.state] = (o.states[c.state] || 0) + 1;
    }
    return o;
  }
};

// src/main.js
var params = new URLSearchParams(location.search);
var canvas = document.getElementById("view");
var shell = new Shell();
var touch = new TouchControls(document.getElementById("touch"));
var pacer = new Pacer();
var events = new EventLog();
var player = new Player();
var camera = new FollowCamera();
var AVAILABLE = /* @__PURE__ */ new Set(["desert", "snow", "prairie", "test"]);
var gpu = null;
var engine = null;
var map = null;
var governor = null;
var stream = null;
var playing = false;
var paused = false;
var lastHint = "";
var lastStep = 0;
var bench = null;
var gpuErrors = [];
var calibration = { ref: 0, unit: 0 };
var benchIdx = new Int32Array(64).fill(-1);
var benchLevels = [0, 0];
var seenForms = /* @__PURE__ */ new Set();
var frameStart = new Float64Array(64);
var stat = { interval: new Ring(120), js: new Ring(120), total: new Ring(120), busy: new Ring(120), lastTotal: 20, late: 0, frames: 0 };
var around = {
  solid: 0,
  water: 0,
  ice: 0,
  windX: 0,
  windZ: 0,
  gravity: 1,
  pullX: 0,
  pullY: 0,
  pullZ: 0,
  slopeX: 0,
  slopeZ: 0,
  flowX: 0,
  flowZ: 0,
  shockX: 0,
  shockZ: 0,
  heightAt: (x, z) => map.solidAt(x, z),
  top: 1400
};
var lifted = { gravity: 1, up: 0 };
var EDGE = 150;
var SKY2 = 1400;
var pilot = null;
var flown = false;
var folk = null;
var hurtSeen = 0;
var devils = [{ life: 0, wait: 5, x: 0, z: 0, s: 0, T: 1, wob: 0 }, { life: 0, wait: 16, x: 0, z: 0, s: 0, T: 1, wob: 0 }];
var weather = { clock: 0, gust: 0.3, cloud: 0.5, squall: 0, lull: true };
function turnWeather(dt) {
  const W = weather;
  W.clock += dt;
  const t = W.clock;
  const ph = (t - 200) % 300, sq = t < 200 ? 0 : ph < 8 ? ph / 8 : ph < 33 ? 1 : ph < 48 ? 1 - (ph - 33) / 15 : 0;
  const f = 1 + 0.15 * Math.sin(t / 47 + 1.1) + 0.08 * Math.sin(t / 17.3 + 4) + 0.25 * sq;
  const turn = 0.2 * Math.sin(t / 83 + 0.4) + 0.06 * Math.sin(t / 29) + 0.25 * sq;
  const b = world.windBase || world.wind, c = Math.cos(turn), s = Math.sin(turn);
  world.wind[0] = (b[0] * c - b[1] * s) * f;
  world.wind[1] = (b[0] * s + b[1] * c) * f;
  world.gust = W.gust * (1 + 0.6 * sq);
  world.sky.cloudiness = Math.max(0, Math.min(1, W.cloud + 0.12 * Math.sin(t / 61 + 2) + 0.2 * sq));
  W.squall = sq;
  W.lull = f < 1;
  world.sky.squall = sq;
  const wl = Math.hypot(world.wind[0], world.wind[1]) || 1, d = world.drift;
  d[0] += world.wind[0] / wl * (1.5 + 0.5 * wl) * dt;
  d[1] += world.wind[1] / wl * (1.5 + 0.5 * wl) * dt;
  d[2] += world.wind[0] * dt;
  d[3] += world.wind[1] * dt;
}
var stormSeen = 0;
var lastChange = -1e9;
var forced = { whirl: null, hole: null };
var brushes = new Float32Array(8 * 12);
var world = {
  time: 0,
  dt: 1 / 30,
  brushes,
  drift: new Float32Array(4),
  windBase: null,
  whirls: new Float32Array(16),
  hole: new Float32Array(8),
  cam: camera,
  player,
  footX: 0,
  footZ: 0,
  footDown: 0,
  wade: 0,
  wind: [3, 1],
  gust: 0.3,
  rain: 0,
  sunDir: null,
  sea: { tide: 0, swell: 0, period: 9, dir: 0.4 },
  sky: { cloudiness: 0.55, humidity: 0.72, rainCall: 0, rainRadius: 90, rainX: 0, rainZ: 0 }
};
var powers = new Powers(brushes);
var sound = new Sound();
var heard = { wind: 0, fire: 0, water: 0, slide: 0, storm: 0, rain: 0, boil: 0, held: [0, 0, 0, 0], forms: ["", "", "", ""] };
powers.windAt = (x, z) => engine && engine.sim && engine.sim.coverWind ? engine.sim.windAt(x, z) : [world.wind[0], world.wind[1]];
var fx = { bolts: powers.bolts, fogs: powers.fogs, flash: 0, fogY: new Float32Array(8), portals: new Float32Array(8), linked: 0, anyFog: 0, streaks: false };
var portalWait = 0;
var scene = {
  camera,
  player,
  dt: 1 / 30,
  world,
  storm: 0,
  fx,
  whirls: world.whirls,
  whirlY: new Float32Array(4),
  whirlOn: new Float32Array(4),
  hole: new Float32Array(8),
  reticle: new Float32Array(8),
  sky: null
};
var PLAIN_SKY = { sunDir: [0.55, 0.42, 0.42], sunColor: [1, 0.93, 0.8, 1.55], skyTop: [0.2, 0.38, 0.72], skyHorizon: [0.62, 0.72, 0.82], fog: [0.62, 0.72, 0.84, 11e-5] };
var PLAIN_WEATHER = { cloudiness: 0.55, humidity: 0.72, gust: 0.3 };
var CLOUDS2 = {
  desert: { cover: -0.02, coverK: 0.9, type: 0.42, base: 1750, thick: 650, sigma: 0.028 },
  prairie: { cover: 0.06, coverK: 0.9, type: 0.58, base: 1150, thick: 1250, sigma: 0.032 },
  snow: { cover: 0.1, coverK: 0.9, type: 0.3, base: 1050, thick: 750, sigma: 0.03 },
  plain: { cover: 0.06, coverK: 0.9, type: 0.5, base: 950, thick: 900, sigma: 0.03 }
};
function setPlace(meta) {
  const s = meta.sky || PLAIN_SKY, w = meta.weather || PLAIN_WEATHER;
  const mid = s.skyMid || [0, 1, 2].map((i) => s.skyHorizon[i] * 0.5 + s.skyTop[i] * 0.5);
  scene.sky = {
    sunDir: norm2(s.sunDir),
    sunColor: s.sunColor.slice(),
    skyTop: s.skyTop.slice(),
    skyHorizon: s.skyHorizon.slice(),
    skyMid: mid,
    fog: s.fog.slice(),
    hazeHeight: s.hazeHeight || 260,
    hazeFloor: s.hazeFloor || 0,
    exposure: s.exposure || 0.72,
    leaf: s.leaf || null,
    clouds: meta.clouds || CLOUDS2[meta.id] || CLOUDS2.plain
  };
  world.wind = [meta.wind[0], meta.wind[1]];
  world.gust = w.gust;
  world.sky.cloudiness = w.cloudiness;
  world.sky.humidity = w.humidity;
  world.shed = w.shed === void 0 ? 1 : w.shed;
  world.windBase = [meta.wind[0], meta.wind[1]];
  weather.gust = w.gust;
  weather.cloud = w.cloudiness;
  weather.clock = 0;
  world.drift.fill(0);
}
function norm2(v) {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}
function setSun(el) {
  const s = scene.sky, b = s.base || (s.base = { sunDir: s.sunDir.slice(), sunColor: s.sunColor.slice(), skyTop: s.skyTop.slice(), skyMid: s.skyMid.slice(), skyHorizon: s.skyHorizon.slice(), fog: s.fog.slice() });
  const az = Math.atan2(b.sunDir[0], -b.sunDir[2]), ce = Math.cos(el);
  s.sunDir[0] = Math.sin(az) * ce;
  s.sunDir[1] = Math.sin(el);
  s.sunDir[2] = -Math.cos(az) * ce;
  const mass = (h) => 1 / (Math.sin(Math.max(h, 0)) + 0.50572 * Math.pow(Math.max(h, 0) * 57.2958 + 6.07995, -1.6364));
  const more = Math.max(0, mass(el) - mass(Math.asin(Math.min(1, b.sunDir[1])))), t = Math.min(1, more / 12);
  const tau = [0.018, 0.055, 0.13], warm = [1, 0.62, 0.36];
  for (let i = 0; i < 3; i++) {
    s.sunColor[i] = b.sunColor[i] * Math.exp(-tau[i] * more);
    s.skyTop[i] = b.skyTop[i] * (1 - 0.45 * t);
    s.skyMid[i] = b.skyMid[i] * (1 - 0.35 * t) * (1 - t * 0.4 * (1 - warm[i]));
    s.skyHorizon[i] = (b.skyHorizon[i] * (1 - 0.6 * t) + warm[i] * 0.85 * 0.6 * t) * (1 - 0.15 * t);
    s.fog[i] = (b.fog[i] * (1 - 0.6 * t) + warm[i] * 0.8 * 0.6 * t) * (1 - 0.2 * t);
  }
  s.sunColor[3] = b.sunColor[3] * (1 - 0.35 * t);
}
function problem(e) {
  playing = false;
  pacer.stop();
  if (e instanceof Problem) window.showProblem(e.title, e.message, e.detail);
  else window.showProblem(
    "Something went wrong",
    "The game hit an error it could not recover from. Please copy the text below and send it to Claude.",
    String(e && e.stack || e) + "\nbuild " + (window.BUILD ? window.BUILD.build + " " + window.BUILD.sha : "?")
  );
}
var heightAt = (x, z) => map.solidAt(x, z);
async function play(placeId) {
  try {
    bench = null;
    touch.setEnabled(true);
    shell.hideStart();
    shell.loading("Loading", 0.02, "Starting the graphics");
    await shell.enterPlay();
    if (!gpu) {
      gpu = await initGPU(canvas, { present: params.get("present"), onError: (kind, text) => {
        events.mark("gpu " + kind);
        if (bench) bench.errors.push("graphics " + kind + ": " + text.slice(0, 200));
        if (!gpuErrors.includes(text)) gpuErrors.push(text);
        const where = `
build ${window.BUILD ? window.BUILD.build + " " + window.BUILD.sha : "?"}; picture ${engine ? engine.renderW + "x" + engine.renderH + " in " + engine.cw + "x" + engine.ch : "?"}; quality ${governor ? governor.describe() : "?"}`;
        problem(new Problem(
          kind === "lost" ? "The graphics stopped" : "A graphics error",
          kind === "lost" ? "The phone took the graphics chip away from the page. Reload to carry on." : "The graphics chip reported an error. Please send the text below to Claude.",
          gpuErrors.map((t, i) => (i ? "then: " : "first: ") + t.trim()).join("\n\n") + where
        ));
      } });
    }
    await pacer.calibrate();
    shell.loading("Loading", 0.08, "Building the land");
    if (stream) {
      stream.destroy();
      stream = null;
    }
    map = await loadMap(placeId, (f) => shell.loading("Loading", 0.08 + f * 0.4, "Building the land"));
    powers.setMap(map);
    powers.reset();
    setPlace(map.meta);
    around.top = Math.max(0, map.meta.seaLevel) + SKY2;
    camera.far = map.world ? 3e4 : 9e3;
    if (map.world) {
      const f = new Float32Array(map.world.coarse.data.buffer);
      let hi = -1e9;
      for (let k = 0; k < f.length; k += 4) if (f[k] > hi) hi = f[k];
      around.top = Math.max(around.top, hi + 700);
      if (!params.has("nostream")) stream = new WorldStream(map.meta, map.world.x0, map.world.z0, () => new Worker(new URL(define_WORKERS_default.mapgen, import.meta.url), { type: "module" }));
    }
    if (engine) engine.destroy();
    engine = new Engine(gpu);
    engine.noTimer = params.has("notimer");
    if (params.has("look")) engine.look = params.get("look");
    if (params.has("res")) engine.setResolution(+params.get("res"));
    if (params.has("schedx")) for (const part of params.get("schedx").split(",")) {
      const [name, period, phase] = part.split(":");
      for (const s of SCHEDULES.slice(1)) s[name] = [+period, +phase];
    }
    await engine.load(map, (f, text) => shell.loading("Loading", 0.5 + f * 0.5, text));
    folk = params.has("nofolk") ? null : new Folk(map);
    engine.onGpuDone = (no, ms) => {
      const total = performance.now() - frameStart[no & 63];
      stat.lastTotal = total;
      stat.total.push(total);
      if (bench && bench.running) bench.gpuDone(benchIdx[no & 63], total);
    };
    governor = new Governor({ cap: params.has("cap") ? +params.get("cap") : void 0, onChange: (k, from, to, why, info) => {
      events.mark(`quality: ${k.name} ${from}>${to} (${why})`);
      if (bench && bench.running && why !== "kept") bench.note(`${k.name} ${from} > ${to}: ${why}` + (info && info.gain !== void 0 ? ` (${info.gain.toFixed(2)} ms of work)` : "") + `  [work ${governor.work.toFixed(1)} of ceiling ${governor.cap.toFixed(1)}, clock ${Math.round(governor.clock * 100)}%, GPU busy ${Math.round(governor.util * 100)}%]`);
    } });
    governor.addKnob({
      name: "resolution",
      kind: "pixels",
      levels: RES_STEPS.length,
      level: engine.resLevel,
      loss: [1, 1.5, 2.5, 4, 6, 9],
      gain: 0.5,
      apply: (l) => engine.setResolution(l)
    });
    governor.addKnob({
      name: "particles",
      kind: "work",
      levels: 3,
      level: 0,
      loss: [3, 6],
      gain: 0.3,
      apply: (l) => {
        engine.sim.particleCount = engine.sim.maxParticles >> l;
      }
    });
    governor.addKnob({ name: "simulation", kind: "work", levels: 3, level: 1, loss: [0.6, 10], gain: 1.5, apply: (l) => engine.sim.setSchedule(l) });
    governor.addKnob({ name: "clouds", kind: "work", levels: 3, level: 0, loss: [1.2, 3.5], gain: 0.25, apply: (l) => {
      engine.cloudQuality = l;
    } });
    if (engine.plants.count) governor.addKnob({ name: "plants", kind: "work", levels: 4, level: 0, loss: [2, 5, 8], gain: 0.4, apply: (l) => {
      engine.plantReach = [1, 0.72, 0.5, 0.36][l];
    } });
    if (params.has("sched")) governor.force("simulation", +params.get("sched"));
    if (params.has("nogov")) governor.enabled = false;
    const m = map.meta;
    player.place(m.start[0], map.solidAt(m.start[0], m.start[1]), m.start[1], m.startYaw || 0);
    camera.snap(player);
    engine.sim.jumpTo(player.x, player.z);
    engine.sim.probeHold = 0;
    shell.loading("Loading", 0.99, "Warming up");
    world.sunDir = scene.sky.sunDir;
    world.time = 0;
    powers.reset();
    world.viewW = world.viewW || 1280;
    world.viewH = world.viewH || 720;
    world.pxAt1m = world.pxAt1m || 15e-4;
    if (!gpu.software || params.has("settle")) {
      await engine.simulate(48, world);
      world.time = 0;
    }
    camera.update(1 / 30, 0, 0, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
    const burst = engine.timer ? gpu.software ? 2 : 160 : 0, calFrames = burst > 2 ? 28 : 5;
    const cal = { ref: [], unit: [] };
    if (engine.timer) engine.timer.onResult = (no, ms) => {
      if (ms[engine.clockSlot] > 0) cal.ref.push(ms[engine.clockSlot]);
      if (burst && ms[engine._tUnit] > 0) cal.unit.push(ms[engine._tUnit] / burst);
    };
    engine.loadUnits = burst;
    for (let i = 0; i < calFrames; i++) {
      engine.frame(scene);
      await gpu.device.queue.onSubmittedWorkDone();
    }
    engine.loadUnits = 0;
    await new Promise((r) => setTimeout(r, 80));
    const mid = (a) => {
      const b = a.slice(-12).sort((x, y) => x - y);
      return b.length ? b[b.length >> 1] : 0;
    };
    calibration.ref = mid(cal.ref);
    calibration.unit = mid(cal.unit);
    governor.setReference(calibration.ref);
    if (engine.timer) engine.timer.onResult = (no, ms, busy) => {
      stat.busy.push(busy);
      governor.workSample(busy, ms[engine.clockSlot]);
      if (bench && bench.running) bench.gpuTimes(benchIdx[no & 63], ms, busy);
    };
    shell.loaded();
    shell.inGame(true);
    touch.layout();
    if (!bench && !params.has("nogov")) shell.toast("Choose a power \xB7 set its size on the right \xB7 hold the big button and slide your thumb to send it", 7e3);
    playing = true;
    paused = false;
    stat.frames = 0;
    stat.late = 0;
    sound.pause(false);
    pacer.start(frame);
  } catch (e) {
    problem(e);
  }
}
function updateWhirls(dt) {
  const on = !!map.meta.devils, sd = world.whirls, vy = scene.whirlY;
  for (let i = 0; i < 2; i++) {
    const v = devils[i];
    if (v.life <= 0) {
      v.wait -= dt;
      if (on && v.wait <= 0 && weather.lull) {
        v.wait = 2;
        const a = camera.yaw + (Math.random() - 0.5) * 2, r = 110 + Math.random() * 240;
        const x = player.x + Math.sin(a) * r, z = player.z - Math.cos(a) * r;
        if (map.inside(x, z, 260)) {
          const k2 = Math.floor(z / map.cell) * map.n + Math.floor(x / map.cell);
          if (map.layers[k2 * 4] > 0.4 && map.layers[k2 * 4 + 3] <= 0 && map.soil[k2 * 4 + 3] < 0.05) {
            v.x = x;
            v.z = z;
            v.T = 24 + Math.random() * 26;
            v.life = v.T;
            v.wob = Math.random() * 6.28;
          }
        }
      }
    } else {
      v.life -= dt;
      v.x += (world.wind[0] * 0.5 + Math.sin(world.time * 0.4 + v.wob) * 1.7) * dt;
      v.z += (world.wind[1] * 0.5 + Math.cos(world.time * 0.33 + v.wob) * 1.7) * dt;
      v.s = Math.pow(Math.max(0, Math.sin(Math.PI * (1 - v.life / v.T))), 0.6);
      if (v.life <= 0 || !map.inside(v.x, v.z, 120)) {
        v.life = 0;
        v.wait = 10 + Math.random() * 30;
      }
    }
    const s = v.life > 0 ? v.s : 0;
    const k = (i + 1) * 4;
    sd[k] = v.x;
    sd[k + 1] = v.z;
    sd[k + 2] = 9;
    sd[k + 3] = s * 17;
    vy[i + 1] = s > 0 ? map.solidAt(v.x, v.z) : 0;
  }
  sd[3] = 0;
  sd[15] = 0;
  let slot = 0;
  for (let i = 0; i < 8 && slot < 2; i++) {
    const k = i * 12;
    if (brushes[k + 3] === 1 && brushes[k + 7] > 0.5 && brushes[k + 6] > 0) {
      const o = slot === 0 ? 0 : 12;
      sd[o] = brushes[k];
      sd[o + 1] = brushes[k + 1];
      sd[o + 2] = brushes[k + 2];
      sd[o + 3] = brushes[k + 6];
      vy[slot === 0 ? 0 : 3] = map.solidAt(brushes[k], brushes[k + 1]);
      slot++;
    }
  }
  if (forced.whirl) {
    const w = forced.whirl;
    sd[0] = w.x;
    sd[1] = w.z;
    sd[2] = w.r;
    sd[3] = w.speed;
    vy[0] = map.solidAt(w.x, w.z);
  }
  const pr = engine.sim.probe;
  if (engine.sim.probeReady) scene.whirlOn[0] = scene.whirlOn[3] = pr[27] > 0.15 || pr[19] > 300 ? 2 : pr[17] > 0.05 ? 1 : 0;
  if (!forced.whirl && scene.whirlOn[0] === 2 && sd[3] > 0 && sd[2] < 100) {
    sd[2] *= 0.75;
    sd[3] = Math.min(sd[3] * 1.35, 60);
  }
  const h = forced.hole || powers.hole, wh = world.hole, sh = scene.hole;
  wh[0] = h.x;
  wh[1] = h.z;
  wh[2] = h.reach;
  wh[3] = h.pull;
  wh[4] = h.eventR;
  wh[5] = h.y;
  wh[6] = Math.min(1, h.age / 7.5);
  wh[7] = h.deep;
  sh[0] = h.x;
  sh[1] = h.y;
  sh[2] = h.z;
  sh[3] = h.pull;
  sh[4] = h.eventR;
  sh[5] = h.reach;
  sh[6] = wh[6];
  sh[7] = h.flash;
}
var clock = () => performance.now();
function followWindow() {
  stream.update(player.x, player.z);
  if (stream.error) {
    events.mark("tiles: " + String(stream.error).slice(0, 120));
    stream.error = null;
  }
  const [wx, wz] = stream.wanted(player.x, player.z);
  if (wx === stream.x0 && wz === stream.z0) return;
  if (!stream.ready(wx, wz)) return;
  if (!engine.sim.keepReady(wx, wz)) return;
  const pre = stream.prepared;
  if (!pre || pre.x0 !== wx || pre.z0 !== wz || pre.from !== map.plants) {
    stream.prepare(map, wx, wz);
    return;
  }
  const t = performance.now();
  const [dx, dz] = stream.move(map, wx, wz);
  map.world.x0 = stream.x0;
  map.world.z0 = stream.z0;
  engine.shift(dx, dz);
  player.x -= dx;
  player.z -= dz;
  camera.shift(dx, dz);
  powers.shift(dx, dz);
  for (const v of devils) {
    v.x -= dx;
    v.z -= dz;
  }
  if (bench) bench.shift(dx, dz);
  if (folk) folk.shift(dx, dz);
  for (let i = 0; i < 4; i++) {
    world.whirls[i * 4] -= dx;
    world.whirls[i * 4 + 1] -= dz;
  }
  events.mark(`the window moved to ${stream.x0}, ${stream.z0} (${(performance.now() - t).toFixed(0)} ms)`);
}
function frame(t, interval) {
  if (!playing || paused) return;
  if (gpu.readback && gpu.readback.busy) return;
  const t0 = clock(), real0 = performance.now();
  const dt = Math.min(0.1, Math.max(1e-3, interval / 1e3));
  stat.frames++;
  frameStart[engine.frameNo + 1 & 63] = t;
  let input = touch;
  if (bench) {
    if (bench.running) input = bench.frame(dt, t0, player, camera) || touch;
    if (!bench.running) {
      finishBenchmark();
      return;
    }
    const seg = bench.script[bench.segIndex];
    if (seg && seg.fly && input !== touch) {
      if (!pilot || pilot.seg !== seg) pilot = new FlightPilot(seg);
      pilot.drive(bench.elapsed - bench.segStart, dt, input, player, camera);
    }
  }
  const sim = engine.sim, pr = sim.probe;
  if (sim.coverFresh) {
    sim.coverFresh = false;
    map.setLive(sim.cover, sim.coverN);
  }
  if (sim.probeReady) {
    around.solid = pr[0];
    around.water = pr[1];
    around.ice = pr[2];
    around.windX = pr[4];
    around.windZ = pr[5];
    lifted.gravity = pr[6];
    around.pullX = pr[8];
    lifted.up = pr[9];
    around.pullZ = pr[10];
    around.flowX = clamp(pr[56] || 0, -20, 20);
    around.flowZ = clamp(pr[57] || 0, -20, 20);
    around.shockX = clamp(pr[58] || 0, -2, 2);
    around.shockZ = clamp(pr[59] || 0, -2, 2);
  } else {
    around.solid = map.solidAt(player.x, player.z);
    around.water = 0;
    around.flowX = around.flowZ = around.shockX = around.shockZ = 0;
  }
  around.snow = sim.probeReady ? pr[13] : 0;
  around.sand = sim.probeReady ? pr[12] : 0;
  around.slopeX = (map.solidAt(player.x + 0.7, player.z) - map.solidAt(player.x - 0.7, player.z)) / 1.4;
  around.slopeZ = (map.solidAt(player.x, player.z + 0.7) - map.solidAt(player.x, player.z - 0.7)) / 1.4;
  {
    const high = smoothstep(18, 28, player.y - around.solid), g = lifted.gravity, up = lifted.up;
    around.gravity = g < 1 ? g + (1 - g) * high : g;
    around.pullY = up > 0 ? up * (1 - high) : up;
    if (!player.flying && (g < 1 || up > 0) && high > 0) player.vy *= Math.exp(-2.5 * high * dt);
  }
  const wasFlying = player.flying;
  player.update(dt, input, camera.yaw, around, camera.pitch);
  if (player.flying !== wasFlying) {
    events.mark(player.flying ? "take off" : "stop flying");
    if (player.flying && !flown && !bench) {
      flown = true;
      shell.toast("Flying \xB7 the stick goes where you look \xB7 hold jump to rise \xB7 tap the wing to land", 6e3);
    }
  }
  touch.setFlying(player.flying);
  if (folk) {
    const [ox, oz] = folk.pushOut(player.x, player.z, player.y);
    if (ox || oz) {
      player.x += ox;
      player.z += oz;
    }
  }
  if (stream) followWindow();
  const edge = player.stormWall(dt, map.size, EDGE, stream ? [-stream.x0, -stream.z0, WORLD - stream.x0, WORLD - stream.z0] : null);
  if (stream && !map.inside(player.x, player.z, 160)) {
    player.x = Math.max(160, Math.min(map.size - 160, player.x));
    player.z = Math.max(160, Math.min(map.size - 160, player.z));
  }
  const dust = Math.max(edge * 0.9, sim.probeReady ? Math.min(0.75, pr[51] / 40) : 0);
  stormSeen += (dust - stormSeen) * Math.min(1, dt * 2.5);
  scene.storm = stormSeen;
  camera.shake = Math.max(powers.shake, hurtSeen * 0.6);
  camera.update(dt, input.lookDX, input.lookDY, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
  const hint = powers.update(dt, input, player, camera.aim, camera.yaw, map.size);
  touch.setCharge(powers.charge);
  turnWeather(dt);
  updateWhirls(dt);
  if (powers.hole.born) {
    shell.toast("Black hole", 1800);
    events.mark("black hole");
  }
  const rt = powers.reticle, rv = scene.reticle;
  rv[0] = rt.x;
  rv[1] = rt.z;
  rv[2] = rt.r;
  rv[3] = touch.enabled || bench ? rt.kind : 0;
  rv[4] = rt.dx;
  rv[5] = rt.dz;
  rv[6] = rt.arrow;
  rv[7] = Math.max(rt.glow, t0 - (input.sizeChangedAt || -1e9) < 1600 ? 0.6 : 0);
  if (input.sizeChangedAt !== lastChange && input.sizeChangedAt > 0) {
    lastChange = input.sizeChangedAt;
    shell.toast(NAMES[input.sel] + " \xB7 " + sizeLabel(input.area, input.sel), 1100);
  }
  if (hint !== lastHint) {
    lastHint = hint;
    shell.hint(hint);
    if (hint && !seenForms.has(hint)) {
      seenForms.add(hint);
      events.mark("first use: " + hint);
    }
  }
  world.sky.rainCall = powers.sky.rain;
  world.sky.rainX = powers.sky.rainX;
  world.sky.rainZ = powers.sky.rainZ;
  world.sky.rainRadius = powers.sky.radius || 90;
  const moveTo = (x, z) => {
    x = Math.max(8, Math.min(map.size - 8, x));
    z = Math.max(8, Math.min(map.size - 8, z));
    const vx = player.vx, vy = player.vy, vz = player.vz, flying = player.flying;
    player.place(x, map.solidAt(x, z), z, player.yaw);
    player.vx = vx;
    player.vy = vy;
    player.vz = vz;
    if (flying) {
      player.flying = true;
      player.onGround = false;
    }
    camera.snap(player);
    engine.sim.jumpTo(x, z);
    sound.whoosh(1);
  };
  if (powers.blink) {
    moveTo(powers.blink.x, powers.blink.z);
    events.mark("blink");
  }
  portalWait = Math.max(0, portalWait - dt);
  if (portalWait === 0 && powers.throughPortal && player.y < map.solidAt(player.x, player.z) + 4) {
    const to = powers.throughPortal(player.x, player.z);
    if (to) {
      const sp = Math.hypot(player.vx, player.vz), ux = sp > 0.3 ? player.vx / sp : Math.sin(player.yaw), uz = sp > 0.3 ? player.vz / sp : -Math.cos(player.yaw);
      const vy = player.vy;
      moveTo(to[0] + ux * 1.5, to[1] + uz * 1.5);
      player.vy = Math.max(0, -vy) + 4;
      player.y += 0.3;
      player.onGround = false;
      portalWait = 1.2;
      events.mark("through a portal");
    }
  }
  fx.bolts = powers.bolts;
  fx.fogs = powers.fogs;
  fx.flash = powers.flash;
  world.fogs = powers.fogs;
  world.fogRise = powers.fogRise;
  world.portals = powers.portals;
  const fgs = powers.fogs, rise = powers.fogRise;
  fx.anyFog = 0;
  for (let i = 0; i < 8; i++) {
    const on = fgs[i * 4 + 3] > 0;
    fx.fogY[i] = on ? map.solidAt(fgs[i * 4], fgs[i * 4 + 1]) + (rise ? rise[i] : 0) : 0;
    if (on) fx.anyFog = 1;
  }
  {
    const pt = powers.portals, o = fx.portals;
    o.fill(0);
    if (pt && pt[3] > 0) {
      const open = Math.min(1, pt[3]), r = pt[2] * (0.25 + 0.75 * open);
      o[0] = pt[0];
      o[1] = map.solidAt(pt[0], pt[1]);
      o[2] = pt[1];
      o[3] = r;
      if (pt[7] > 0) {
        o[4] = pt[4];
        o[5] = map.solidAt(pt[4], pt[5]);
        o[6] = pt[5];
        o[7] = r;
      }
    }
    fx.linked = pt && pt[7] > 0 ? 1 : 0;
  }
  fx.streaks = powers.bolts[3] + powers.bolts[7] + powers.bolts[11] + powers.bolts[15] + fx.portals[3] > 0;
  for (const t2 of powers.thunder) sound.thunder(Math.hypot(t2.x - player.x, t2.z - player.z), t2.power);
  const stepNo = Math.floor(player.stride / 0.72);
  const side = stepNo & 1 ? 0.11 : -0.11, cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  world.footX = player.x + cy * side;
  world.footZ = player.z + sy * side;
  world.footDown = stepNo !== lastStep && player.onGround ? 1 : player.landed > 0 ? 1 : 0;
  lastStep = stepNo;
  world.wade = player.inWater > 0.05 ? Math.min(1, player.speed / 3) : 0;
  if (player.flying || player.y - around.solid > 2) {
    world.footX = world.footZ = -1e4;
    world.footDown = 0;
    world.wade = 0;
  }
  if (sim.probeReady) {
    heard.wind = Math.max(Math.hypot(pr[4], pr[5]), player.flying ? (player.airSpeed || 0) * 0.6 : 0);
    for (let i = 0; i < 4; i++) {
      heard.held[i] = powers.active === i && powers.charge > 0 ? Math.max(0.05, powers.charge) : 0;
      heard.forms[i] = powers.active === i ? powers.form : "";
    }
    if (powers.active === 4 && powers.charge > 0) heard.held[0] = 0.4 * powers.charge;
    if (powers.hole.on) {
      heard.held[3] = Math.max(heard.held[3], powers.hole.pull);
      heard.forms[3] = "Gather";
    }
    if (powers.tapped >= 0) sound.tap(powers.tapped);
    sound.update(heard);
    if (world.footDown) sound.footstep(pr[1] > 0.04 ? "water" : pr[13] > 0.03 ? "snow" : pr[14] > 0.01 ? "leaves" : pr[12] > 0.05 ? "sand" : pr[7] > 0.5 ? "wet" : "ground", player.landed > 0 ? 1 : Math.min(1, player.speed / 6));
  }
  input.take(t0);
  if (input !== touch) input.flyPressed = false;
  sim.probePoints[0] = player.x;
  sim.probePoints[1] = player.z;
  sim.probePoints[2] = camera.aim.x;
  sim.probePoints[3] = camera.aim.z;
  if (folk) {
    folk.update({ dt, player, cam: camera, powers, sim: engine.sim, world });
    for (const h of folk.hits) {
      player.vx += h.x * h.push;
      player.vz += h.z * h.push;
      if (!player.flying) {
        player.vy = Math.max(player.vy, h.up);
        player.onGround = false;
      }
      hurtSeen = Math.min(1, hurtSeen + h.hurt);
      sound.thud();
      events.mark("hit by " + h.what);
    }
    for (const t2 of folk.news) shell.toast(t2, 2600);
    folk.fill(engine.folk, camera);
  }
  hurtSeen = Math.max(0, hurtSeen - dt * 1.4);
  scene.hurt = hurtSeen;
  scene.dt = 1 / 30;
  world.dt = 1 / 30;
  world.time += world.dt;
  world.sunDir = scene.sky.sunDir;
  engine.frame(scene);
  const js = performance.now() - real0;
  stat.interval.push(interval);
  stat.js.push(js);
  if (interval > pacer.target + pacer.refresh * 0.5 && stat.frames > 10) stat.late++;
  governor.update(interval, js, Math.max(stat.lastTotal, js), pacer.refresh);
  if (bench && bench.running) {
    benchIdx[engine.frameNo & 63] = bench.record(interval, js, engine.megapixels(), events, t0, engine.sim.seeThrough);
    if (stat.frames % 30 === 0) {
      const e = bench.elapsed, d = bench.duration, mm = (t2) => `${Math.floor(t2 / 60)}:${String(Math.floor(t2 % 60)).padStart(2, "0")}`;
      shell.hint(`measuring ${mm(e)} of about ${mm(d)}`);
    }
  }
  if (shell.meterOn && stat.frames % 15 === 0) {
    const c = engine.counts;
    shell.meter(`${(1e3 / stat.interval.mean(30)).toFixed(1)} fps  late ${stat.late}
page ${stat.js.mean(30).toFixed(1)} ms  gpu done ${stat.total.mean(30).toFixed(1)} ms  at work ${stat.busy.mean(30).toFixed(1)} ms
clock ${Math.round(governor.clock * 100)}%  work ${governor.work.toFixed(1)} of ${governor.cap.toFixed(1)} ms
${engine.renderW}x${engine.renderH} (${engine.megapixels().toFixed(2)} MP)
passes ${c.passes}+${c.stages} draws ${c.draws} tris ${(c.tris / 1e3).toFixed(0)}k  quality ${governor.describe()}`);
  }
}
shell.onChoose = (id) => {
  sound.start();
  play(id);
};
async function startBenchmark(kind) {
  if (kind === true) kind = "quick";
  else if (!kind) kind = "full";
  const quick = kind === "quick";
  const where = params.get("benchplace") || params.get("place") || (kind === "check" ? "prairie" : "test");
  await play(kind === "full" ? "test" : where);
  if (!playing) return;
  touch.setEnabled(false);
  const names = engine.sim.stages.map((s) => s.name).filter((n) => n !== "probe");
  const drawParts = ["terrain", "plants", "figure", "folk", "sky", "particles", "clouds"];
  const script = quick ? quickScript(+(params.get("benchsecs") || 12)) : kind === "check" ? checkScript(map.meta.id) : testScript(+(params.get("benchsecs") || 600));
  bench = new Benchmark(script, {
    governor,
    parts: [...names.map((n) => "sim: " + n), ...drawParts.map((n) => "draw: " + n)].slice(0, +(params.get("benchparts") || 99)),
    timerNames: engine.timer ? engine.timer.names : [],
    clockSlot: engine.timer ? engine.clockSlot : -1,
    unitSlot: engine.timer ? engine._tUnit : -1,
    setUnits: (n) => {
      engine.loadUnits = n;
    },
    // for the ladder and the parts table: the governor stands aside and quality is put at its starting levels
    fixQuality: (on) => {
      if (on) {
        governor.enabled = false;
        governor.force("resolution", 2);
        governor.force("particles", 0);
        governor.force("simulation", 1);
      } else {
        governor.settle();
        governor.enabled = !params.has("nogov");
      }
    },
    levels: () => {
      benchLevels[0] = governor.knob("particles").level;
      benchLevels[1] = governor.knob("simulation").level;
      return benchLevels;
    },
    setPart: (name, on) => {
      if (name.startsWith("sim: ")) {
        const n = name.slice(5);
        if (on) engine.sim.off.delete(n);
        else engine.sim.off.add(n);
      } else engine.parts[name.slice(6)] = on;
    },
    teleport: (x, z, yaw) => {
      player.place(x, map.solidAt(x, z), z, yaw);
      camera.yaw = yaw;
      camera.snap(player);
      camera._fx = void 0;
      engine.sim.jumpTo(x, z);
    },
    mark: (label) => events.mark(label),
    info: () => ({
      title: kind === "check" ? "QUICK CHECK" : "BENCH",
      build: window.BUILD ? window.BUILD.build + " (" + window.BUILD.sha + ")" : "?",
      target: pacer.target,
      refresh: pacer.refresh,
      ref: calibration.ref,
      unitRef: calibration.unit,
      cap: governor.cap,
      lines: [
        "ua: " + navigator.userAgent,
        `gpu: ${gpu.describe()}; WebGPU; picture format ${engine.hdrFormat}; canvas ${engine.cw}x${engine.ch}; page ${innerWidth}x${innerHeight} css, dpr ${devicePixelRatio}`,
        `refresh ${(1e3 / pacer.refresh).toFixed(1)} Hz, a frame every ${pacer.target.toFixed(1)} ms; map ${map.meta.id} ${map.n}x${map.n} cells of ${map.cell} m; particles up to ${engine.sim.maxParticles}`,
        folk ? ((c) => `folk at the end: ${c.villages} villages awake, ${c.houses} houses, ${c.people} people, ${c.animals} animals, ${c.shots} things in flight; drawn ${engine.folk ? engine.folk.nCreatures + " creatures, " + engine.folk.nHouses + " houses" : "-"}`)(folk.count()) : "folk: off"
      ],
      counts: `drawing passes ${engine.counts.passes}, simulation stages this frame ${engine.counts.stages}, draw calls ${engine.counts.draws}, triangles ${(engine.counts.tris / 1e3).toFixed(0)}k, ground pieces ${engine.counts.instances}`
    })
  });
  if (quick) {
    for (const seg of script) if (seg.relative) seg.go = [[player.x + 40, player.z - 30, "run"]];
  }
  bench.start();
}
function finishBenchmark() {
  const text = bench.report();
  bench = null;
  playing = false;
  pacer.stop();
  touch.setEnabled(true);
  shell.hint("");
  sound.pause(true);
  shell.leavePlay();
  shell.report("Benchmark finished", text);
  window.__benchReport = text;
}
shell.onBenchmark = (kind) => {
  sound.start();
  startBenchmark(kind);
};
shell.onMenu = (act) => {
  if (act === "pause") {
    paused = true;
    touch.releaseAll();
    sound.pause(true);
  } else if (act === "sound") {
    sound.setEnabled(!sound.enabled);
    shell.setSoundLabel(sound.enabled);
  } else if (act === "resume") {
    paused = false;
    pacer.lastFrame = 0;
    sound.pause(false);
  } else if (act === "reset") {
    if (folk) folk.reset();
    engine.sim.reset();
    engine.flowers.clearGrown();
    powers.reset();
    paused = false;
    pacer.lastFrame = 0;
    shell.toast("The world is as it was.");
  } else if (act === "quit") {
    playing = false;
    pacer.stop();
    sound.pause(true);
    if (stream) {
      stream.destroy();
      stream = null;
    }
    shell.leavePlay();
    shell.showStart(AVAILABLE);
  }
};
document.addEventListener("visibilitychange", () => {
  sound.pause(document.hidden || paused || !playing);
  if (document.hidden) {
    events.mark("page hidden");
    if (bench && bench.running) bench.errors.push("the page was hidden during the run: timings after that are not to be trusted");
  } else {
    pacer.lastFrame = 0;
    shell.rewake();
    events.mark("page shown");
  }
});
window.__game = { get folk() {
  return folk;
}, get stream() {
  return stream;
}, follow() {
  if (stream) followWindow();
}, devils, forced, setSun, startBenchmark: (q) => startBenchmark(q), setClock(fn) {
  clock = fn;
}, get bench() {
  return bench;
}, powers, sound, heard, get engine() {
  return engine;
}, pause(on) {
  paused = on;
  if (!on) pacer.lastFrame = 0;
}, get map() {
  return map;
}, world, brushes, get gpu() {
  return gpu;
}, player, camera, touch, stat, events, pacer, get governor() {
  return governor;
}, scene };
shell.showStart(AVAILABLE);
if (params.has("bench")) startBenchmark(params.get("bench") || "full");
else if (params.has("place")) play(params.get("place"));
