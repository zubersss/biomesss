// Touch controls for landscape play.
//   Left thumb : a stick that appears where the thumb lands. Push a little to walk, more to run, to the rim to sprint.
//   Right thumb: drag anywhere to look and aim (the aim is the mark in the middle of the picture).
//   Buttons    : jump, and four powers on an arc around it. A thumb that lands on a power keeps aiming while it
//                holds the power: tap for the quick form, hold for the form that grows.
// The module only reports what the thumbs do; what a power does is decided elsewhere.

export const POWERS = ['wind', 'fire', 'water', 'gravity'];

const ICONS = {
  wind: '<path d="M4 9h11a3 3 0 1 0-3-3M4 14h15a3 3 0 1 1-3 3M4 19h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fire: '<path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="currentColor"/>',
  water: '<path d="M12 2.500c3 4.500 6 7.500 6 11.500a6 6 0 0 1-12 0c0-4 3-7 6-11.500z" fill="currentColor"/>',
  gravity: '<circle cx="12" cy="12" r="3.200" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.600 2.600M16.400 16.400L19 19M19 5l-2.600 2.600M7.600 16.400L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  jump: '<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
};

const MAX_POINTERS = 6;
const ROLE_NONE = 0, ROLE_STICK = 1, ROLE_LOOK = 2, ROLE_BUTTON = 3;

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
    this.power = POWERS.map(() => ({ down: false, since: 0, pressed: false, released: false, heldMs: 0, drag: 0 }));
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
    this.elPower = POWERS.map(p => mk('tc-btn tc-power tc-' + p, `<div class="tc-charge"></div>${svg(p)}`));
    this.buttons = [];   // { el, cx, cy, r, kind: 'jump' | index }
  }

  // Places the buttons for the current page size (CSS pixels).
  layout() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    this.W = W; this.H = H;
    const s = Math.min(1.25, Math.max(0.8, H / 330));       // scale with the height of the page
    const rJ = 36 * s, rP = 31 * s, arc = 132 * s;
    const jx = W - 26 * s - rJ, jy = H - 20 * s - rJ;
    this.buttons.length = 0;
    const place = (el, cx, cy, r, kind) => {
      el.style.width = el.style.height = (r * 2) + 'px';
      el.style.left = (cx - r) + 'px'; el.style.top = (cy - r) + 'px';
      this.buttons.push({ el, cx, cy, r, kind });
    };
    place(this.elJump, jx, jy, rJ, 'jump');
    // four powers on a quarter circle, from the left of the jump button round to above it
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (1.02 + 0.5 * (i / 3) * 0.96);    // 183.6 deg .. 270 deg (screen y is down)
      place(this.elPower[i], jx + Math.cos(a) * arc, jy + Math.sin(a) * arc, rP, i);
    }
    this.stickR = 58 * s;
    this.elStick.style.width = this.elStick.style.height = (this.stickR * 2) + 'px';
  }

  setEnabled(on) { this.enabled = on; this.root.style.visibility = on ? 'visible' : 'hidden'; if (!on) this.releaseAll(); }

  releaseAll() {
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1) this._release(i, performance.now());
    this._keys.clear(); this._keyMove = false; this.moveX = this.moveY = 0; this.sprint = false; this.jumpHeld = false;
  }

  // Call once per frame after reading: clears the per-frame parts.
  take(now) {
    this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false;
    for (const p of this.power) { p.pressed = false; p.released = false; if (p.down) p.heldMs = now - p.since; }
  }

  _slot(id) { for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] === id) return i; return -1; }
  _hit(x, y) {
    for (let i = 0; i < this.buttons.length; i++) { const b = this.buttons[i]; const dx = x - b.cx, dy = y - b.cy; if (dx * dx + dy * dy < b.r * b.r * 1.3) return i; }
    return -1;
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
      this._role[s] = ROLE_BUTTON; this._btn[s] = hit;
      const b = this.buttons[hit]; b.el.classList.add('on');
      if (b.kind === 'jump') { this.jumpPressed = true; this.jumpHeld = true; }
      else { const p = this.power[b.kind]; p.down = true; p.since = now; p.pressed = true; p.released = false; p.heldMs = 0; p.drag = 0; }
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
    } else if (role === ROLE_BUTTON) {
      // a thumb holding a power also aims
      const b = this.buttons[this._btn[s]];
      if (b.kind !== 'jump') { this.lookDX += dx; this.lookDY += dy; this.power[b.kind].drag += Math.abs(dx) + Math.abs(dy); }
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
    else if (role === ROLE_BUTTON) {
      const b = this.buttons[this._btn[s]]; b.el.classList.remove('on');
      if (b.kind === 'jump') this.jumpHeld = false;
      else { const p = this.power[b.kind]; if (p.down) { p.down = false; p.released = true; p.heldMs = now - p.since; } this.setCharge(b.kind, 0); }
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

  // 0..1 ring around a power button, showing how far the held form has grown.
  setCharge(i, v) {
    const el = this.elPower[i].firstChild;
    const q = Math.round(v * 40);
    if (el._q !== q) { el._q = q; el.style.setProperty('--c', (q * 9) + 'deg'); el.style.opacity = q ? '1' : '0'; }
  }

  _key(e, down) {
    if (!this.enabled || e.repeat) return;
    const k = e.key.toLowerCase();
    const now = performance.now();
    if (down) this._keys.add(k); else this._keys.delete(k);
    if ('wasd'.includes(k) || k === 'shift') {
      const K = this._keys;
      const x = (K.has('d') ? 1 : 0) - (K.has('a') ? 1 : 0), y = (K.has('w') ? 1 : 0) - (K.has('s') ? 1 : 0);
      const l = Math.hypot(x, y) || 1;
      this.moveX = x / l; this.moveY = y / l; this.sprint = K.has('shift') && (x !== 0 || y !== 0);
    } else if (k === ' ') { if (down) this.jumpPressed = true; this.jumpHeld = down; }
    else if (k >= '1' && k <= '4') {
      const p = this.power[+k - 1];
      if (down && !p.down) { p.down = true; p.since = now; p.pressed = true; p.heldMs = 0; p.drag = 0; }
      else if (!down && p.down) { p.down = false; p.released = true; p.heldMs = now - p.since; this.setCharge(+k - 1, 0); }
    }
  }
}
