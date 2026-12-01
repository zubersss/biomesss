// Touch controls for landscape play.
//   Left thumb : a stick that appears where the thumb lands. Push a little to walk, more to run, to the rim to sprint.
//   Right thumb: drag anywhere to look and aim (the aim is the mark in the middle of the picture, and the ring on the ground).
//   Powers     : fifteen powers on three pages of five small buttons (the round button above them turns the page);
//                the chosen power stays chosen. A slider sets how big an area it covers, from a few metres at the
//                bottom to 50 m at the top (the wind's goes up to the whole map); the big pad casts it. Tap the pad
//                for the quick form, hold for the form that grows, and slide the thumb while holding to send it
//                that way (up is away from you; for gravity up is up).
//   Jump       : its own button beside the pad.
// The module only reports what the thumbs do; what a power does is decided elsewhere.
import { sizeLabel } from '../game/powers.js';

export const FULL = 1.35;          // the slide, in pad radii from where the thumb landed, that uses all of a power
export const POWERS = ['wind', 'fire', 'water', 'gravity', 'ice', 'lightning', 'earth', 'lava', 'growth', 'snow', 'sand', 'geyser', 'meteor', 'mist', 'shock'];
const PER_PAGE = 5, PAGES = POWERS.length / PER_PAGE;

const ICONS = {
  wind: '<path d="M4 9h11a3 3 0 1 0-3-3M4 14h15a3 3 0 1 1-3 3M4 19h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fire: '<path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="currentColor"/>',
  water: '<path d="M12 2.500c3 4.500 6 7.500 6 11.500a6 6 0 0 1-12 0c0-4 3-7 6-11.500z" fill="currentColor"/>',
  gravity: '<circle cx="12" cy="12" r="3.200" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.600 2.600M16.400 16.400L19 19M19 5l-2.600 2.600M7.600 16.400L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ice: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M12 5.500l-2.300-2M12 5.500l2.300-2M12 18.500l-2.300 2M12 18.500l2.300 2" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>',
  lightning: '<path d="M13.500 2L5 13.500h5.500L9 22l9-12.500h-5.500z" fill="currentColor"/>',
  earth: '<path d="M2 20l6-9 3.500 4.500L15 9l7 11z" fill="currentColor"/><path d="M14.200 13.500l1.300 2.200-1.600 1.200 1.300 2.300" fill="none" stroke="#10131a" stroke-width="1.300" stroke-linecap="round"/>',
  lava: '<path d="M3 21l5-11h2l1.500-4h1L14 10h2l5 11z" fill="currentColor"/><path d="M11 3.500c.6-.9 1.400-.9 2 0M9 2.600c.6-.4 1-.4 1.500 0" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round"/>',
  growth: '<path d="M12 21V11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 12C12 7 8 4 3 4c0 5 3.500 8 9 8zM12 14c0-4 3-7 8-7 0 4-3 7-8 7z" fill="currentColor"/>',
  snow: '<path d="M6 11a4 4 0 0 1 1.500-7.700A5 5 0 0 1 17 4a3.500 3.500 0 0 1 1 7z" fill="currentColor"/><circle cx="7" cy="15" r="1.300" fill="currentColor"/><circle cx="12" cy="17" r="1.300" fill="currentColor"/><circle cx="17" cy="15" r="1.300" fill="currentColor"/><circle cx="9" cy="20.500" r="1.300" fill="currentColor"/><circle cx="15" cy="20.500" r="1.300" fill="currentColor"/>',
  sand: '<path d="M2 19c4-6 7-8 10-8s5 3 10 8z" fill="currentColor"/><path d="M3 8c3-2 5 1 8-1M9 4.500c3-2 5 1 8-1M13 11c2.500-1.500 4 .8 7-.6" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round"/>',
  geyser: '<path d="M10.500 21l.8-11h1.400l.8 11z" fill="currentColor"/><path d="M12 10c-3-1-6-1-8 1M12 10c3-1 6-1 8 1M12 9c-1.500-2.500-1-5 0-7 1 2 1.500 4.500 0 7" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path d="M4 21h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  meteor: '<circle cx="15.500" cy="15.500" r="5" fill="currentColor"/><path d="M12 12L3 3M14 9.500L8 3.500M9.500 14L3.500 8" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  mist: '<path d="M3 7h13M6 11h15M3 15h14M7 19h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  shock: '<circle cx="12" cy="12" r="2.400" fill="currentColor"/><path d="M7.500 7.500a6.400 6.400 0 0 0 0 9M16.500 7.500a6.400 6.400 0 0 1 0 9M4.300 4.300a11 11 0 0 0 0 15.400M19.700 4.300a11 11 0 0 1 0 15.400" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  jump: '<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
};

const MAX_POINTERS = 6;
const ROLE_NONE = 0, ROLE_STICK = 1, ROLE_LOOK = 2, ROLE_BUTTON = 3, ROLE_CAST = 4, ROLE_SIZE = 5;

export class TouchControls {
  constructor(root) {
    this.root = root;
    this.enabled = true;
    // What the game reads each frame:
    this.moveX = 0; this.moveY = 0;      // stick, -1..1 (x right, y forward)
    this.sprint = false;
    this.lookDX = 0; this.lookDY = 0;    // look drag since last take(), in CSS pixels
    this.jumpPressed = false;            // true once per press
    this.jumpHeld = false;
    this.sel = 0;                        // the chosen power, 0..14
    this.page = 0;                       // which five of them the buttons show, 0..2
    this.area = 0.2;                     // place on the size slider, 0 (a few metres) .. 1 (the whole map)
    // the cast pad: dx, dy is the way the thumb has slid from where it landed (dx right, dy up), if it has
    // mag: how far it has slid, 0 (just past the still zone in the middle) .. 1 (at the pad's rim): how much of the power is used
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 0, peak: 0 };
    this.sizeChangedAt = -1e9;           // when the size or the power was last changed (the ring on the ground lights up)
    this._castX = 0; this._castY = 0;
    this.anyTouch = false;

    // pointer slots (fixed size, no garbage while playing)
    this._id = new Int32Array(MAX_POINTERS).fill(-1);
    this._role = new Uint8Array(MAX_POINTERS);
    this._btn = new Int8Array(MAX_POINTERS).fill(-1);
    this._x = new Float32Array(MAX_POINTERS); this._y = new Float32Array(MAX_POINTERS);
    this._stickX = 0; this._stickY = 0;  // stick origin
    this._keys = new Set();
    this._keyMove = false;

    this._build();
    this.layout();
    const opt = { passive: false };
    root.addEventListener('pointerdown', e => this._down(e), opt);
    root.addEventListener('pointermove', e => this._move(e), opt);
    root.addEventListener('pointerup', e => this._up(e), opt);
    root.addEventListener('pointercancel', e => this._up(e), opt);
    root.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('resize', () => this.layout());
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    // Keyboard and mouse stand-ins, for testing away from the phone.
    window.addEventListener('keydown', e => this._key(e, true));
    window.addEventListener('keyup', e => this._key(e, false));
  }

  _build() {
    const mk = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; this.root.appendChild(d); return d; };
    this.elStick = mk('tc-stick', '<div class="tc-knob"></div>');
    this.elKnob = this.elStick.firstChild;
    this.elAim = mk('tc-aim');
    const svg = name => `<svg viewBox="0 0 24 24" width="100%" height="100%">${ICONS[name]}</svg>`;
    this.elJump = mk('tc-btn tc-jump', svg('jump'));
    this.elSel = [0, 1, 2, 3, 4].map(i => mk('tc-btn tc-sel tc-' + POWERS[i], svg(POWERS[i])));
    this.elPage = mk('tc-btn tc-page', '<div class="tc-dots"><i></i><i></i><i></i></div>');
    this.elPad = mk('tc-pad tc-' + POWERS[this.sel], '<div class="tc-charge"></div><div class="tc-padarrow"></div><div class="tc-padknob"></div>');
    this.elPadArrow = this.elPad.children[1]; this.elPadKnob = this.elPad.children[2];
    this.elMeter = mk('tc-meter');
    this.elSize = mk('tc-size', '<div class="tc-sizefill"></div><div class="tc-sizeknob"></div><div class="tc-sizelabel"></div>');
    this.elSizeFill = this.elSize.children[0]; this.elSizeKnob = this.elSize.children[1]; this.elSizeLabel = this.elSize.children[2];
    this._icons = POWERS.map(p => svg(p));
    this.buttons = [];   // { el, cx, cy, r, kind: 'jump' | 'pad' | index of a power }
  }

  // Places the buttons for the current page size (CSS pixels).
  layout() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    this.W = W; this.H = H;
    const s = Math.min(1.25, Math.max(0.8, H / 330));       // scale with the height of the page
    const rPad = 46 * s, rJ = 29 * s, rS = 19 * s;
    const px = W - 20 * s - rPad, py = H - 16 * s - rPad;
    this.buttons.length = 0;
    const place = (el, cx, cy, r, kind) => {
      el.style.width = el.style.height = (r * 2) + 'px';
      el.style.left = (cx - r) + 'px'; el.style.top = (cy - r) + 'px';
      this.buttons.push({ el, cx, cy, r, kind });
    };
    // the powers on an arc over the pad, from its left round to above its right side
    const arc = 100 * s, angles = [200, 224, 248, 272, 296];
    for (let i = 0; i < PER_PAGE; i++) { const a = angles[i] * Math.PI / 180; place(this.elSel[i], px + Math.cos(a) * arc, py + Math.sin(a) * arc, rS, i); }
    // the page button, above the arc on its left (clear of the buttons and the slider)
    { const a = 236 * Math.PI / 180, rr = 138 * s; place(this.elPage, px + Math.cos(a) * rr, py + Math.sin(a) * rr, 15 * s, 'page'); }
    place(this.elJump, px - rPad - 16 * s - rJ, H - 16 * s - rJ, rJ, 'jump');
    place(this.elPad, px, py, rPad, 'pad');
    this.elMeter.style.left = (px - 30) + 'px'; this.elMeter.style.top = (py - rPad - 24 * s) + 'px';
    this.padR = rPad;
    // the size slider: upright at the right edge, above the powers
    const sw = 30 * s, top = 14 * s, bottom = py + Math.sin(296 * Math.PI / 180) * arc - rS - 12 * s;
    this.size = { x: W - 14 * s - sw, y: top, w: sw, h: Math.max(60 * s, bottom - top) };
    const e = this.elSize.style; e.left = this.size.x + 'px'; e.top = this.size.y + 'px'; e.width = this.size.w + 'px'; e.height = this.size.h + 'px';
    this.stickR = 58 * s;
    this.elStick.style.width = this.elStick.style.height = (this.stickR * 2) + 'px';
    this._showSel(); this._showSize();
  }

  // Turns the page of power buttons (the chosen power stays chosen).
  setPage(p) { this.page = ((p % PAGES) + PAGES) % PAGES; this._showSel(); }
  // Chooses a power (0..14).
  setSel(i) { if (i === this.sel) return; this.sel = i; this.sizeChangedAt = performance.now(); this._showSel(); this.elSize._q = -1; this._showSize(); }
  setArea(a) { a = Math.max(0, Math.min(1, a)); if (a === this.area) return; this.area = a; this.sizeChangedAt = performance.now(); this._showSize(); }
  _showSel() {
    for (let i = 0; i < PER_PAGE; i++) {
      const p = this.page * PER_PAGE + i, el = this.elSel[i];
      if (el._p !== p) { el._p = p; el.className = 'tc-btn tc-sel tc-' + POWERS[p]; el.innerHTML = this._icons[p]; }
      el.classList.toggle('sel', p === this.sel);
    }
    const dots = this.elPage.firstChild.children; for (let i = 0; i < dots.length; i++) dots[i].className = i === this.page ? 'on' : '';
    this.elPad.className = 'tc-pad tc-' + POWERS[this.sel] + (this.cast.down ? ' on' : '');
    this.elPadKnob.innerHTML = this._icons[this.sel];
  }
  _showSize() {
    const a = this.area, q = Math.round(a * 200);
    if (this.elSize._q === q) return; this.elSize._q = q;
    this.elSizeFill.style.height = (4 + a * 96) + '%';
    this.elSizeKnob.style.bottom = `calc(${(a * 100).toFixed(1)}% - ${(a * this.size.w).toFixed(1)}px)`;
    const label = sizeLabel(a, this.sel);
    if (this.elSizeLabel.textContent !== label) this.elSizeLabel.textContent = label;
    this.elSize.classList.toggle('whole', label === 'whole map');
  }

  setEnabled(on) { this.enabled = on; this.root.style.visibility = on ? 'visible' : 'hidden'; if (!on) this.releaseAll(); }

  releaseAll() {
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1) this._release(i, performance.now());
    this._keys.clear(); this._keyMove = false; this.moveX = this.moveY = 0; this.sprint = false; this.jumpHeld = false;
    if (this.cast.down) this._castEnd(performance.now());
  }

  // Call once per frame after reading: clears the per-frame parts.
  take(now) {
    this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false;
    const c = this.cast; c.pressed = false; if (c.released) { c.released = false; c.hasDir = false; } if (c.down) c.heldMs = now - c.since;
  }

  _slot(id) { for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] === id) return i; return -1; }
  _hit(x, y) {
    for (let i = 0; i < this.buttons.length; i++) { const b = this.buttons[i]; const dx = x - b.cx, dy = y - b.cy; if (dx * dx + dy * dy < b.r * b.r * 1.3) return i; }
    return -1;
  }
  _inSize(x, y) { const z = this.size; return x > z.x - 12 && x < z.x + z.w + 14 && y > z.y - 10 && y < z.y + z.h + 10; }
  _sizeFrom(y) { const z = this.size, pad = z.w / 2; this.setArea(1 - (y - z.y - pad) / Math.max(1, z.h - 2 * pad)); }

  _castBegin(now, x, y) {
    const c = this.cast; if (c.down) return;
    c.down = true; c.since = now; c.pressed = true; c.released = false; c.heldMs = 0; c.dx = 0; c.dy = 0; c.hasDir = false; c.mag = 0; c.peak = 0;
    this._castX = x; this._castY = y;
    this.elPad.classList.add('on'); this._showPad(0, 0);
  }
  _castMove(x, y) {
    // the way the thumb has slid from where it landed: once past a third of the pad it gives a direction
    // and how far it has slid is how much of the power is used: all of it a little way outside the pad (FULL pad radii),
    // so there is a good length of slide to judge by. The knob shows it to scale: at the pad's rim it is all of it.
    const c = this.cast, R = this.padR, ox = x - this._castX, oy = y - this._castY, d = Math.hypot(ox, oy);
    if (d > R * (c.hasDir ? 0.16 : 0.32)) { c.hasDir = true; c.dx = ox / d; c.dy = -oy / d; c.mag = Math.max(0, Math.min(1, (d / R - 0.32) / (FULL - 0.32))); c.peak = Math.max(c.peak, c.mag); } else { c.hasDir = false; c.mag = 0; }
    const k = (d > R * FULL ? R * FULL / d : 1) / FULL; this._showPad(ox * k, oy * k);
  }
  _castEnd(now) {
    const c = this.cast; if (!c.down) return;
    c.down = false; c.released = true; c.heldMs = now - c.since;
    this.elPad.classList.remove('on'); this._showPad(0, 0); this.setCharge(0);
  }
  _showPad(ox, oy) {
    this.elPadKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    const c = this.cast;
    this.elPadArrow.style.opacity = c.down && c.hasDir ? '1' : '0';
    if (c.hasDir) this.elPadArrow.style.transform = `rotate(${(Math.atan2(c.dx, c.dy) * 180 / Math.PI).toFixed(0)}deg)`;
  }

  _down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const r = this.root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const s = this._slot(-1); if (s < 0) return;
    this._id[s] = e.pointerId; this._x[s] = x; this._y[s] = y; this._btn[s] = -1;
    this.anyTouch = true;
    try { this.root.setPointerCapture(e.pointerId); } catch (err) {}
    const hit = this._hit(x, y);
    const now = performance.now();
    if (hit >= 0) {
      const b = this.buttons[hit];
      if (b.kind === 'pad') { this._role[s] = this.cast.down ? ROLE_NONE : ROLE_CAST; this._castBegin(now, x, y); return; }
      this._role[s] = ROLE_BUTTON; this._btn[s] = hit;
      b.el.classList.add('on');
      if (b.kind === 'jump') { this.jumpPressed = true; this.jumpHeld = true; }
      else if (b.kind === 'page') this.setPage(this.page + 1);
      else this.setSel(this.page * PER_PAGE + b.kind);
    } else if (this._inSize(x, y)) {
      this._role[s] = ROLE_SIZE; this._sizeFrom(y);
    } else if (x < this.W * 0.42 && !this._hasRole(ROLE_STICK)) {
      this._role[s] = ROLE_STICK; this._stickX = x; this._stickY = y; this._showStick(x, y, 0, 0);
    } else {
      this._role[s] = ROLE_LOOK;
    }
  }
  _hasRole(role) { for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1 && this._role[i] === role) return true; return false; }

  _move(e) {
    const s = this._slot(e.pointerId); if (s < 0) return;
    e.preventDefault();
    const r = this.root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const dx = x - this._x[s], dy = y - this._y[s];
    this._x[s] = x; this._y[s] = y;
    const role = this._role[s];
    if (role === ROLE_STICK) {
      let ox = x - this._stickX, oy = y - this._stickY;
      const d = Math.hypot(ox, oy), R = this.stickR;
      if (d > R) { // the base follows a thumb that goes past the rim
        this._stickX += ox * (1 - R / d); this._stickY += oy * (1 - R / d);
        ox = x - this._stickX; oy = y - this._stickY;
      }
      const dead = 0.12;
      let m = Math.min(1, Math.hypot(ox, oy) / R);
      const k = m > dead ? ((m - dead) / (1 - dead)) / (m || 1) : 0;
      this.moveX = (ox / R) * k; this.moveY = -(oy / R) * k;
      this.sprint = m > 0.93;
      this._showStick(this._stickX, this._stickY, ox, oy);
    } else if (role === ROLE_LOOK) {
      this.lookDX += dx; this.lookDY += dy;
    } else if (role === ROLE_CAST) {
      this._castMove(x, y);
    } else if (role === ROLE_SIZE) {
      this._sizeFrom(y);
    }
  }

  _up(e) {
    const s = this._slot(e.pointerId); if (s < 0) return;
    e.preventDefault();
    this._release(s, performance.now());
  }
  _release(s, now) {
    const role = this._role[s];
    if (role === ROLE_STICK) { this.moveX = 0; this.moveY = 0; this.sprint = false; this.elStick.style.opacity = '0'; }
    else if (role === ROLE_CAST) this._castEnd(now);
    else if (role === ROLE_BUTTON) {
      const b = this.buttons[this._btn[s]]; b.el.classList.remove('on');
      if (b.kind === 'jump') this.jumpHeld = false;
    }
    this._id[s] = -1; this._role[s] = ROLE_NONE; this._btn[s] = -1;
  }

  _showStick(bx, by, ox, oy) {
    const R = this.stickR;
    this.elStick.style.opacity = '1';
    this.elStick.style.transform = `translate(${(bx - R).toFixed(1)}px, ${(by - R).toFixed(1)}px)`;
    this.elKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    this.elStick.classList.toggle('sprint', this.sprint);
  }

  // The meter: a ring round the cast pad and a number over it, showing how much of the power is in use (0..1).
  setCharge(v) {
    const el = this.elPad.firstChild;
    const q = this.cast.down ? Math.max(1, Math.round(v * 40)) : 0;
    if (el._q !== q) { el._q = q; el.style.setProperty('--c', (q * 9) + 'deg'); el.style.opacity = q ? '1' : '0'; this.elMeter.textContent = q ? Math.round(q * 2.5) + '%' : ''; }
  }

  // Keyboard stand-ins: WASD and shift to move, space to jump, 1-4 choose a power, [ and ] change the size,
  // F casts, and the arrow keys held with F send it that way.
  _key(e, down) {
    if (!this.enabled || e.repeat) return;
    const k = e.key.toLowerCase();
    const now = performance.now();
    if (down) this._keys.add(k); else this._keys.delete(k);
    const K = this._keys;
    if ('wasd'.includes(k) || k === 'shift') {
      const x = (K.has('d') ? 1 : 0) - (K.has('a') ? 1 : 0), y = (K.has('w') ? 1 : 0) - (K.has('s') ? 1 : 0);
      const l = Math.hypot(x, y) || 1;
      this.moveX = x / l; this.moveY = y / l; this.sprint = K.has('shift') && (x !== 0 || y !== 0);
    } else if (k === ' ') { if (down) this.jumpPressed = true; this.jumpHeld = down; }
    else if (k >= '1' && k <= '5') { if (down) this.setSel(this.page * PER_PAGE + (+k - 1)); }
    else if (k === 'tab' || k === 'p') { if (down) this.setPage(this.page + 1); }
    else if (k === '[' || k === ']') { if (down) this.setArea(this.area + (k === ']' ? 0.05 : -0.05)); }
    else if (k === 'f') { if (down) this._castBegin(now, 0, 0); else this._castEnd(now); }
    if (k >= '6' && k <= '9' && down) this._keyMag = (+k - 5) / 4;           // (keyboard: 6..9 set how far the thumb is slid)
    if (k.startsWith('arrow') && this.cast.down) {
      const x = (K.has('arrowright') ? 1 : 0) - (K.has('arrowleft') ? 1 : 0), y = (K.has('arrowup') ? 1 : 0) - (K.has('arrowdown') ? 1 : 0), l = Math.hypot(x, y);
      const c = this.cast; c.hasDir = l > 0; if (l > 0) { c.dx = x / l; c.dy = y / l; c.mag = this._keyMag === undefined ? 1 : this._keyMag; c.peak = Math.max(c.peak, c.mag); }
      this._showPad(c.hasDir ? c.dx * this.padR * 0.6 : 0, c.hasDir ? -c.dy * this.padR * 0.6 : 0);
    }
  }
}
