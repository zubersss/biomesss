// Touch controls for landscape play.
//   Left thumb : a stick that appears where the thumb lands. Push a little to walk, more to run, to the rim to sprint.
//   Right thumb: drag anywhere to look and aim (the aim is the mark in the middle of the picture, and the ring on the ground).
//   Powers     : ten powers on two pages of five small buttons (the round button above them turns the page);
//                the chosen power stays chosen. A slider sets how big an area it covers, from a few metres at the
//                bottom to 50 m at the top (the wind's and the storm's go up to the whole map); the big pad casts it. Tap the pad
//                for the quick form, hold for the form that grows, and slide the thumb while holding to send it
//                that way (up is away from you; for gravity up is up; time slid toward you runs backward).
//   Abilities  : every power is used from its one button, and EVERY ability of it from the one pad, by how the
//                pad is used (game/powers.js ABILITIES and GESTURES: hold still then slide, double tap and hold,
//                the smallest size held). The owner, 2026-12-06: "just keep it how it was before hand with the
//                master control being the one that does all the abilities". (A sub-abilities button that swapped
//                the power buttons for a power's abilities was built and published in build 894, then withdrawn:
//                its element is kept hidden and `sub` stays 0, so nothing that reads them changes.)
//   Jump       : its own button beside the pad.
//   Fly        : the round button beside the jump button: tap to take off, tap again to stop flying (it is lit
//                while flying). In flight the stick flies where the camera looks and the jump button held rises.
//   Sword      : the eleventh power has its own button (beside the page button). While it is chosen the first buttons
//                are its abilities (SWORD_KEPT: the Iaido Dash, the Heaven Splitter and the Side Slash; the other buttons and the page
//                button are hidden), the slider sets each ability's own size, and the pad's thumb turns the view while a cut is drawn (press: one end; turn:
//                the other; let go: strike; rest the thumb on the lit Sword button and let go there: cancel).
// The module only reports what the thumbs do; what a power does is decided elsewhere.
import { sizeLabel, ABILITIES, LIGHT, radiusOf } from '../game/powers.js';
import { lightPower, lantern } from '../core/mobile.js';
import { lightModes, reach } from '../game/light.js';
import { spellByKey } from './spellbook.js';
import { swordSlider, swordAreaFor, SLIDERS, CUT_DEPTH, cutDepthAt, cutDepthArea } from '../game/sword.js';
export const SWORD = 10;

export const FULL = 1.35;          // the slide, in pad radii from where the thumb landed, that uses all of a power
// (the names are the buttons' colours and pictures; 'growth' is Bloom)
export const POWERS = ['wind', 'fire', 'water', 'gravity', 'ice', 'lightning', 'mist', 'growth', 'time', 'space'];
const PER_PAGE = 5, PAGES = POWERS.length / PER_PAGE;

const ICONS = {
  sun: '<circle cx="12" cy="12" r="5.2" fill="currentColor"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2.2 2.2m11.6 11.6L20 20M4 20l2.2-2.2M17.8 6.2L20 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  wind: '<path d="M4 9h11a3 3 0 1 0-3-3M4 14h15a3 3 0 1 1-3 3M4 19h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fire: '<path d="M12 2c1 4 5 5.500 5 10.500A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="currentColor"/>',
  water: '<path d="M12 2.500c3 4.500 6 7.500 6 11.500a6 6 0 0 1-12 0c0-4 3-7 6-11.500z" fill="currentColor"/>',
  gravity: '<circle cx="12" cy="12" r="3.200" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.600 2.600M16.400 16.400L19 19M19 5l-2.600 2.600M7.600 16.400L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ice: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M12 5.500l-2.300-2M12 5.500l2.300-2M12 18.500l-2.300 2M12 18.500l2.300 2" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>',
  // (the storm: a cloud with a bolt under it)
  lightning: '<path d="M6.500 12.500a4.250 4.250 0 0 1 .5-8.470A5.500 5.500 0 0 1 17.600 5.200 3.700 3.700 0 0 1 17.500 12.500z" fill="currentColor"/><path d="M13.400 13.400L8 20h3.300L9.900 24l5.900-7h-3.300l1.900-3.600z" fill="currentColor"/>',
  growth: '<path d="M12 21V11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 12C12 7 8 4 3 4c0 5 3.500 8 9 8zM12 14c0-4 3-7 8-7 0 4-3 7-8 7z" fill="currentColor"/>',
  mist: '<path d="M3 7h13M6 11h15M3 15h14M7 19h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  time: '<path d="M6 3h12M6 21h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7.500 3c0 4.500 4.500 6 4.500 9s-4.500 4.500-4.500 9M16.500 3c0 4.500-4.500 6-4.500 9s4.500 4.500 4.500 9" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path d="M9.400 6.500h5.200c-.6 1.600-2.600 2.400-2.600 3.800 0-1.400-2-2.200-2.600-3.800zM8.700 20.200c.8-2.600 3.300-3 3.300-5 0 2 2.500 2.400 3.300 5z" fill="currentColor"/>',
  space: '<circle cx="12" cy="12" r="8.600" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 6.800l1.300 3.900 3.900 1.300-3.900 1.300L12 17.200l-1.300-3.900L6.800 12l3.900-1.300z" fill="currentColor"/>',
  jump: '<path d="M12 19V6M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  // a wing: three feathers fanning up and out from the shoulder
  fly: '<path d="M3.500 18.500Q7.500 7 20.500 3.500Q17.500 12.500 3.500 18.500zM5 20Q12 12.500 21.500 10.500Q16.500 17 5 20zM7 21.500Q13 17.500 20 17Q14.500 21 7 21.500z" fill="currentColor"/>',
  // the sub-abilities button: a plus in a ring of dots ("more")
  back: '<path d="M11 5l-7 7 7 7M4.500 12H20.500" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  more: '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.700" stroke-dasharray="0.100 3.830" stroke-linecap="round"/><path d="M12 7v10M7 12h10" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/>',
  // the sub-abilities' pictures: a funnel narrowing to the ground; a ball flung off up and to the right; a dark ball
  // with a ring of what falls into it; a crescent moon
  tornado: '<path d="M3 4.500h18M5 8.500h14M7.500 12.500h10M10 16.500h6M12 20.500h3" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/>',
  throw: '<circle cx="7.500" cy="16.500" r="4.200" fill="currentColor"/><path d="M13 11l7.500-7M20.500 4h-5.500M20.500 4v5.500" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"/>',
  hole: '<circle cx="12" cy="12" r="4.600" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="3.800" transform="rotate(-22 12 12)" fill="none" stroke="currentColor" stroke-width="1.900"/>',
  fireball: '<circle cx="15.500" cy="8.500" r="5" fill="currentColor"/><path d="M11 13L4 20M8.500 9.500L3 15M14.500 15.500L9.500 20.500" fill="none" stroke="currentColor" stroke-width="2.100" stroke-linecap="round"/>',
  out: '<path d="M12 3.500c0.800 3.200 4.800 5 4.800 9.500a4.800 4.800 0 0 1-9.600 0c0-2.300 1.500-3.100 2-5C10.600 9.700 11.600 6.500 12 3.500z" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round"/><path d="M4.500 4.500l15 15" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
  fields: '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.700" stroke-dasharray="3.200 2.400"/><path d="M12 5.500v13M8.300 9l3.700-3.700L15.700 9M8.300 15l3.700 3.700 3.700-3.700" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
  // the Sword: a straight blade at 45 degrees with a guard
  sword: '<path d="M20 4L9.500 14.500M20 4l-1 4.200M20 4l-4.200 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.500 12.500l5 5M8.300 15.700L4 20" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  // its abilities: one line (a blade over a single straight cut), crescent (a level arc with a blade), flying sword (a
  // small blade with a trail), iaido (a blade half in its sheath), ward (three blades in a ring), space cut (a jagged
  // tear, black inside, its lips apart), time cut (an hourglass cut through by a blade, its upper half offset)
  oneline: '<path d="M3 20L21 4" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-dasharray="2 2.200"/><path d="M8 13l7-7 3-1-1 3-7 7M7 12l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  crescent: '<path d="M3 15c3 3.500 15 3.500 18 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 11L17 4.500l2.500-.5-.8 2.400L8 13M5.500 10l3.200 4" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/>',
  flying: '<path d="M11 13l7-7 2.500-.7-.7 2.500-7 7M10 12l3.500 3.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 21l4-4M2.500 16.500l3-3M7.500 21.500l3-3" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  iaido: '<path d="M4 18.500L15 7.500l4-1.500-1.500 4L6.500 21z" fill="currentColor"/><path d="M15 7.500l5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M3 15.500l5.500 5.500" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  ward: '<circle cx="12" cy="12" r="8.500" fill="none" stroke="currentColor" stroke-width="1.200" stroke-dasharray="1.500 2"/><path d="M12 3.500v6M19.400 16.300l-5.200-3M4.600 16.300l5.200-3" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  spacecut: '<path d="M12 2l-2.500 4 3 3-3.500 3.500 3 3.500-2.500 3.500 2.500 2.500 2.500-3-2.500-3 3-3.500-3-3.500 2.500-3.500z" fill="#000" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/><path d="M6 6l-2 6 2 6M18 6l2 6-2 6" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  timecut: '<path d="M8 3h9M6 21h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 3c0 4 3.500 5.500 3.500 7.500M16.500 3c0 3-2 4.500-3 5.500M7 21c0-4 3.500-5.500 3.500-8.500M14 21c0-4-2.500-5.500-3.500-8.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path d="M3 18L21 6" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
};
// the abilities' icons, realm I and realm II (II's first three are I's, in gold with a halo; its last two its own)
const ABILITY_ICONS = [['oneline', 'crescent', 'flying', 'iaido', 'ward'], ['oneline', 'crescent', 'flying', 'spacecut', 'timecut']];
// The abilities the Sword's buttons offer, [realm, ability] per button: the owner kept only the Iaido Dash and the Heaven
// Splitter ("get rid of everything besides laido and the heaven splitter"); the other buttons are hidden, and with them
// the realm switch. Round 3 adds the Side Slash (realm I's second, the Crescent that was: the owner, "a side slash
// ability that cuts everything"), third, so that the first two stay where the thumb knows them.
export const SWORD_KEPT = [[1, 3], [2, 0], [1, 1]];
const CANCEL_REST_MS = 300;        // the drawing thumb resting this long on the lit Sword button: letting go there cancels
const EDGE_TURN = 0.698;           // the edge turn: 40 degrees a second at the edge (radians)

const MAX_POINTERS = 6;
const ROLE_NONE = 0, ROLE_STICK = 1, ROLE_LOOK = 2, ROLE_BUTTON = 3, ROLE_CAST = 4, ROLE_SIZE = 5, ROLE_DEPTH = 6;

export class TouchControls {
  constructor(root) {
    this.root = root;
    this.lightMode = 0;
    this.spell = '';                     // The book redirects the existing cast pad while equipped.
    this.enabled = true;
    // What the game reads each frame:
    this.moveX = 0; this.moveY = 0;      // stick, -1..1 (x right, y forward)
    this.sprint = false;
    this.lookDX = 0; this.lookDY = 0;    // look drag since last take(), in CSS pixels
    this.jumpPressed = false;            // true once per press
    this.jumpHeld = false;               // (in flight: rise)
    this.flyPressed = false;             // true once per press of the fly button: take off, or stop flying
    this.descend = false;                // in flight: sink (keyboard only: Shift or C)
    this.flying = false;                 // told by the game, to light the fly button
    this.sel = 0;                        // the chosen power, 0..9
    this.sub = 0;                        // its armed ability: its place in ABILITIES[sel]. 0: the power's own self, the power buttons shown (as whenever
                                         // a power is chosen); from 1: a sub-ability, and the power buttons' places show that power's sub-abilities
    this.page = 0;                       // which five of them the buttons show, 0..1
    this.area = 0.2;                     // place on the size slider, 0 (a few metres) .. 1 (the whole map)
    // the cast pad: dx, dy is the way the thumb has slid from where it landed (dx right, dy up), if it has
    // mag: how far it has slid, 0 (just past the still zone in the middle) .. 1 (at the pad's rim): how much of the power is used
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 0, peak: 0, cancelled: false, moved: false };
    // the Sword: chosen or not, its realm (1, 2), its ability (0..4), each ability's own place on the slider; the
    // power and page to come back to; the game says while a ward, flying sword or swarm lives (the realm stays)
    this.sword = false; this.realm = SWORD_KEPT[0][0]; this.ability = SWORD_KEPT[0][1];
    this.swordAreas = new Float32Array(10);
    for (let r = 0; r < 2; r++) for (let a = 0; a < 5; a++) this.swordAreas[r * 5 + a] = swordAreaFor(r + 1, a, SLIDERS[r][a].def);
    this._lastSel = 0; this._lastPage = 0; this._lastArea = 0.2; this.swordBusy = false;
    // the Heaven Splitter's depth: its own slider beside the size slider, shown with it (game/sword.js CUT_DEPTH)
    this.depthArea = cutDepthArea(CUT_DEPTH.def); this.cutDepth = CUT_DEPTH.def;
    this._castSlot = -1; this._castPX = 0; this._castPY = 0; this._castT = 0; this._overSword = 0; this._cancelArmed = false; this._takeT = 0;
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
    // (the page's shape, and on the iPhone which side the camera island is on: laid out again, and once more a moment
    // later, since Safari reports the new safe area a little after the turn)
    const relay = () => { this.layout(); clearTimeout(this._relayT); this._relayT = setTimeout(() => this.layout(), 350); };
    window.addEventListener('resize', relay);
    window.addEventListener('orientationchange', relay);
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
    this.elFly = mk('tc-btn tc-fly', svg('fly'));
    this.elSel = [0, 1, 2, 3, 4].map(i => mk('tc-btn tc-sel tc-' + POWERS[i], svg(POWERS[i])));
    this.elMore = mk('tc-btn tc-more', svg('more')); this._moreIcon = this.elMore.innerHTML;
    this._backHTML = '<div class="tc-subicon">' + svg('back') + '</div><div class="tc-subname">Regular</div>';
    this.elPage = mk('tc-btn tc-page', '<div class="tc-dots">' + '<i></i>'.repeat(PAGES) + '</div>');
    this._dotsHTML = this.elPage.innerHTML;
    this.elSword = mk('tc-btn tc-sword', svg('sword')); this.elSword.id = 'tc-sword';
    this.elPad = mk('tc-pad tc-' + POWERS[this.sel], '<div class="tc-charge"></div><div class="tc-padarrow"></div><div class="tc-padknob"></div>');
    this.elPadArrow = this.elPad.children[1]; this.elPadKnob = this.elPad.children[2];
    this.elMeter = mk('tc-meter');
    this.elSize = mk('tc-size', '<div class="tc-sizefill"></div><div class="tc-sizeknob"></div><div class="tc-sizelabel"></div>');
    this.elSizeFill = this.elSize.children[0]; this.elSizeKnob = this.elSize.children[1]; this.elSizeLabel = this.elSize.children[2];
    this.elDepth = mk('tc-size tc-depth', '<div class="tc-sizefill"></div><div class="tc-sizeknob"></div><div class="tc-sizelabel"></div>');
    this.elDepthFill = this.elDepth.children[0]; this.elDepthKnob = this.elDepth.children[1]; this.elDepthLabel = this.elDepth.children[2];
    this._icons = POWERS.map(p => svg(p));
    this._icons[SWORD] = svg('sword');
    if (lightPower) {
      this._icons[LIGHT]=svg('sun');
      this.elLight=mk('tc-btn tc-sun',this._icons[LIGHT]);
      this.elLight.id='tc-sun'; this.elLight.title='Light (L)';
    }
    this._subIcons = {};
    this._abIcons = ABILITY_ICONS.map(row => row.map(n => svg(n)));
    this._swordBtn = null; this.buttons = [];   // { el, cx, cy, r, kind: 'jump' | 'fly' | 'page' | 'pad' | index of a power }
  }

  // Places the buttons for the current page size (CSS pixels).
  layout() {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight;
    this.W = W; this.H = H;
    // The safe area (CSS pixels in from the left, top, right and bottom edges; all 0 on the Samsung): on an iPhone held
    // sideways, the camera island's side, the rounded corners and the home bar. Everything pressed keeps inside it.
    // (read from the #safe probe in index.html, whose padding is the safe area; never more than a fifth of the page)
    let iL = 0, iT = 0, iR = 0, iB = 0;
    try {
      const c = getComputedStyle(document.getElementById('safe')), px0 = (v, most) => Math.min(most, Math.max(0, parseFloat(v) || 0));
      iL = px0(c.paddingLeft, W * 0.2); iT = px0(c.paddingTop, H * 0.2); iR = px0(c.paddingRight, W * 0.2); iB = px0(c.paddingBottom, H * 0.2);
    } catch (e) {}
    this.safe = { l: iL, t: iT, r: iR, b: iB };
    const s = Math.min(1.25, Math.max(0.8, (H - iB) / 330));       // scale with the height of the page (less the home bar's strip)
    const rPad = 46 * s, rJ = 29 * s, rS = 19 * s, rF = 26 * s;
    const px = W - iR - 20 * s - rPad, py = H - iB - 16 * s - rPad;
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
    // the Sword button, beside it (clear of the arc's buttons by over 10 px at the smallest scale)
    { const a = 214 * Math.PI / 180, rr = 142 * s; place(this.elSword, px + Math.cos(a) * rr, py + Math.sin(a) * rr, 15 * s, 'sword'); }
    if(this.elLight)place(this.elLight,px-31*s,py-139*s,17*s,'light');
    this.s = s;
    // the sub-abilities button: over the top of the arc, between the page button and the slider (clear of the arc's
    // buttons by 10 px and more at the smallest scale, and of the slider's touch strip): the thumb finds it where the
    // arc ends, and a thumb casting on the pad is nowhere near it
    // (withdrawn: see Abilities at the top. It is not placed, so it can never be touched, and is hidden.)
    if (this.elMore.style) this.elMore.style.display = 'none';
    // (the one-word names on the sub-abilities' buttons and on "Regular": sized with the buttons)
    if (this.root.style && this.root.style.setProperty) this.root.style.setProperty('--subfont', (5.8 * s).toFixed(1) + 'px');
    const jx = px - rPad - 16 * s - rJ;
    place(this.elJump, jx, H - iB - 16 * s - rJ, rJ, 'jump');
    // the fly button: on the same line, left of the jump button
    place(this.elFly, jx - rJ - 12 * s - rF, H - iB - 16 * s - rF, rF, 'fly');
    place(this.elPad, px, py, rPad, 'pad');
    this.elMeter.style.left = (px - 30) + 'px'; this.elMeter.style.top = (py - rPad - 24 * s) + 'px';
    this.padR = rPad;
    // the size slider: upright at the right edge, above the powers
    const sw = 30 * s, top = iT + 14 * s, bottom = py + Math.sin(296 * Math.PI / 180) * arc - rS - 12 * s;
    this.size = { x: W - iR - 14 * s - sw, y: top, w: sw, h: Math.max(60 * s, bottom - top) };
    const e = this.elSize.style; e.left = this.size.x + 'px'; e.top = this.size.y + 'px'; e.width = this.size.w + 'px'; e.height = this.size.h + 'px';
    // the depth slider: just left of it, a little narrower and shorter (its label to its left, under the size's)
    const dw = 26 * s, dh = Math.max(50 * s, this.size.h * 0.72);
    this.depth = { x: this.size.x - dw - 16 * s, y: this.size.y + this.size.h - dh, w: dw, h: dh };
    const ed = this.elDepth.style; ed.left = this.depth.x + 'px'; ed.top = this.depth.y + 'px'; ed.width = dw + 'px'; ed.height = dh + 'px';
    this.elDepth._q = -1;
    this.stickR = 58 * s;
    this.elStick.style.width = this.elStick.style.height = (this.stickR * 2) + 'px';
    this._showSel(); this._showSize();
  }

  // Turns the page of power buttons (the chosen power stays chosen).
  setPage(p) { this.page = ((p % PAGES) + PAGES) % PAGES; this._showSel(); }
  // Chooses a power (0..9); choosing one leaves the Sword.
  // (a power chosen is its plain self, always, with the power buttons shown)
  selectLight() {
    if(this.cast.down)return;
    if(this.spell || !lantern || this.sel!==LIGHT){this.setSel(LIGHT);return;}
    this.lightMode=(this.lightMode+1)%lightModes.length;
    this.sizeChangedAt=performance.now();
    this._showSel();
  }
  setSel(i) {
    if (this.spell && this.cast.down) return;
    if (this.sword) this.setSword(false);
    if (i === this.sel && !this.sub && !this.spell) return;
    this.spell = '';
    this.lightMode=0;
    if (this.sub) this._swapped();
    this.sel = i; this.sub = 0; this.sizeChangedAt = performance.now(); this._showSel(); this.elSize._q = -1; this._showSize();
  }
  setSpell(key) {
    if (this.cast.down) return false;
    if (!key) { if (this.spell) this.setSel(this.sel); return true; }
    if (!spellByKey.has(key)) return false;
    if (this.sword) this.setSword(false);
    this.spell = key;
    this.lightMode = this.sub = 0;
    this.elSize._q = -1;
    this._showSel(); this._showSize();
    return true;
  }
  // Arms ability k of what is chosen (a power, or the Sword): its place in ABILITIES[sel]. From 1 on, the power
  // buttons give their places to that power's sub-abilities; 0 is "Regular": the power buttons come back, the same
  // power chosen as its plain self. Refused while a cast is held, and for an ability the power has not.
  setSub(k) {
    const list = ABILITIES[this.sel];
    if (k > 0) return false;                 // (the button is withdrawn: the pad reaches every ability; see Abilities at the top)
    if (this.cast.down || !list || k < 0 || k >= list.length) return false;
    if (k === this.sub) return true;
    if ((k > 0) !== (this.sub > 0)) this._swapped();
    this.sub = k; this.sizeChangedAt = performance.now(); this._showSel(); return true;
  }
  // The sub-abilities button: pressed among the power buttons, it shows the chosen power's sub-abilities and arms
  // the first; pressed among those (it reads "Regular" then), it brings the power buttons back. It does nothing
  // for a power that has none.
  toggleSubs() { return this.setSub(this.sub > 0 ? 0 : 1); }
  // (the arc's buttons are about to show another set: they are drawn afresh, and come in with a short swell)
  _swapped() { this._swapN = (this._swapN | 0) ^ 1; for (const el of this.elSel) el._p = -1; }
  setArea(a) { a = Math.max(0, Math.min(1, a)); if (a === this.area) return; this.area = a; if (this.sword) this.swordAreas[(this.realm - 1) * 5 + this.ability] = a; this.sizeChangedAt = performance.now(); this._showSize(); }
  // Enters or leaves the Sword (leaving brings the last power, its page and its size back)
  setSword(on) {
    on = !!on; if (on === this.sword || this.cast.down) return false;
    this.spell = '';
    if (on) { this._lastSel = this.sel; this._lastPage = this.page; this._lastArea = this.area; this.sword = true; this.sel = SWORD; this.area = this.swordAreas[(this.realm - 1) * 5 + this.ability]; }
    else { this.sword = false; this.sel = this._lastSel; this.page = this._lastPage; this.area = this._lastArea; }
    this.sub = 0;
    this.sizeChangedAt = performance.now(); for (const el of this.elSel) el._p = -1; this._showSel(); this.elSize._q = -1; this._showSize();
    return true;
  }
  // Chooses the ability on button i (SWORD_KEPT: its realm and ability); refused while a cast is held, and for a button
  // with no ability
  setAbility(i) {
    const k = SWORD_KEPT[i];
    if (!this.sword || this.cast.down || !k || (k[0] === this.realm && k[1] === this.ability)) return false;
    if (k[0] !== this.realm && this.swordBusy) return false;
    this.realm = k[0]; this.ability = k[1]; this.area = this.swordAreas[(this.realm - 1) * 5 + this.ability];
    this.sizeChangedAt = performance.now(); for (const el of this.elSel) el._p = -1; this._showSel(); this.elSize._q = -1; this._showSize(); return true;
  }
  // Switches the realm; refused while a cast is held or a ward, flying sword or swarm lives
  setRealm(r) {
    if (!this.sword || this.cast.down || this.swordBusy || r === this.realm) return false;
    this.realm = r === 2 ? 2 : 1; this.area = this.swordAreas[(this.realm - 1) * 5 + this.ability];
    this.sizeChangedAt = performance.now(); for (const el of this.elSel) el._p = -1; this._showSel(); this.elSize._q = -1; this._showSize(); return true;
  }
  _showSel() {
    const spell = spellByKey.get(this.spell);
    this.elPadKnob.classList.toggle('tc-sky-mode',this.sel===LIGHT && !!this.lightMode);
    if(this.elLight){
      this._hide(this.elLight,this.sword||this.sub>0);
      this.elLight.className='tc-btn tc-sun'+(!spell && this.sel===LIGHT?' sel':'');
      if(lantern){
        const label=lightModes[this.lightMode];
        this.elLight.title='Light (L) · '+label+' · tap to switch';
        if(!spell && this.sel===LIGHT)this.elLight.textContent=label;
        else this.elLight.innerHTML=this._icons[LIGHT];
      }
    }
    if (this.sub > 0) { this._showSubs(); return; }
    if (this.sword) { this._showSword(); return; }
    if (this.elPage._sw) { this.elPage._sw = false; this.elPage.className = 'tc-btn tc-page'; this.elPage.innerHTML = this._dotsHTML; this.elSize.classList.remove('tc-r1', 'tc-r2'); }
    this._hide(this.elPage, false); this._hide(this.elSword, false); for (const el of this.elSel) this._hide(el, false);
    this.elSword.className = 'tc-btn tc-sword';
    const sw = this._swapN ? ' tc-swa' : ' tc-swb';
    for (let i = 0; i < PER_PAGE; i++) {
      const p = this.page * PER_PAGE + i, el = this.elSel[i];
      if (el._p !== p) { el._p = p; el.className = 'tc-btn tc-sel tc-' + POWERS[p] + sw; el.innerHTML = this._icons[p]; }
      el.classList.toggle('sel', !spell && p === this.sel);
    }
    const dots = this.elPage.firstChild.children; for (let i = 0; i < dots.length; i++) dots[i].className = i === this.page ? 'on' : '';
    this.elPad.className = 'tc-pad' + this._tint() + (this.cast.down ? ' on' : '');
    if (spell) this.elPad.style.setProperty('--spell-color', spell.tint);
    this.elPadKnob.innerHTML = spell ? spell.icon : this._icons[this.sel];
    if(this.sel===LIGHT && this.lightMode)this.elPadKnob.textContent=lightModes[this.lightMode];
    this._showMore();
  }
  // The sub-abilities of what is chosen, in the places of the power buttons: the first in the first place, the
  // places left over empty; all in the power's colour (the arc is tinted with it), each with its picture and its
  // one-word name, the armed one filled. The page and Sword buttons are away: the one way back is the
  // sub-abilities button, which reads "Regular" meanwhile. The pad wears the armed one's picture.
  _showSubs() {
    const list = ABILITIES[this.sel] || [], pc = this._tint(), sw = this._swapN ? ' tc-swa' : ' tc-swb';
    for (let i = 0; i < PER_PAGE; i++) {
      const el = this.elSel[i], a = list[i + 1];
      if (!a) { this._hide(el, true); continue; }
      this._hide(el, false);
      const key = 1000 + this.sel * 8 + i;
      if (el._p !== key) { el._p = key; el.innerHTML = '<div class="tc-subicon">' + this._subIcon(a) + '</div><div class="tc-subname"></div>'; el.lastChild.textContent = a.name; }
      el.className = 'tc-btn tc-sel tc-subb' + pc + sw + (i + 1 === this.sub ? ' sel' : '');
    }
    this._hide(this.elPage, true); this._hide(this.elSword, true);
    this.elPad.className = (this.sword ? 'tc-pad tc-swordpad' : 'tc-pad') + pc + (this.cast.down ? ' on' : '');
    this.elPadKnob.innerHTML = this._subIcon(list[this.sub]);
    this._showMore();
  }
  // The sub-abilities button itself. Among the power buttons: the plus, in the colour of what is chosen (dim, and
  // doing nothing, for a power that has no sub-ability yet). While the sub-abilities are shown: a back mark and
  // the word "Regular".
  _showMore() {
    const list = ABILITIES[this.sel], n = list ? list.length - 1 : 0, back = this.sub > 0;
    if (this.elMore._back !== back) { this.elMore._back = back; this.elMore.innerHTML = back ? this._backHTML : this._moreIcon; }
    this.elMore.className = 'tc-btn tc-more' + this._tint() + (back ? ' back' : n < 1 ? ' none' : '');
  }
  // the colour of what is chosen (a power's own; the Sword's realm's)
  _tint() { return this.spell ? ' tc-spell' : this.sword ? ' tc-r' + this.realm : this.sel===LIGHT?' tc-sun':' tc-' + POWERS[this.sel]; }
  // An ability's picture: its own (`icon` in its entry of ABILITIES: what goes inside an svg of 24 x 24), or the
  // one drawn here under its key (ICONS); with neither, the plus
  _subIcon(a) {
    const c = this._subIcons, k = a ? a.key : '';
    return c[k] || (c[k] = `<svg viewBox="0 0 24 24" width="100%" height="100%">${(a && a.icon) || ICONS[k] || ICONS.more}</svg>`);
  }
  // A button hidden (and not touchable: _hit passes over it) or shown again
  _hide(el, off) { if (el._off === off) return; el._off = off; el.style.visibility = off ? 'hidden' : ''; }
  // While the Sword is chosen: the first buttons are the kept abilities (SWORD_KEPT), each in its realm's colour; the rest
  // and the page button are hidden
  _showSword() {
    const R = this.realm, rc = ' tc-r' + R;
    for (let i = 0; i < PER_PAGE; i++) {
      const el = this.elSel[i], k = SWORD_KEPT[i];
      if (!k) { this._hide(el, true); continue; }
      this._hide(el, false);
      const key = 100 + k[0] * 10 + k[1];
      if (el._p !== key) { el._p = key; el.innerHTML = this._abIcons[k[0] - 1][k[1]]; if (el.dataset) el.dataset.ability = String(i); }
      el.className = 'tc-btn tc-sel tc-ab tc-r' + k[0] + (k[0] === 2 && k[1] < 3 ? ' tc-super' : '') + (k[0] === R && k[1] === this.ability ? ' sel' : '');
    }
    this.elPage._sw = true; this._hide(this.elPage, true); this._hide(this.elSword, false); this._showMore();
    this.elSword.className = 'tc-btn tc-sword on-sword' + rc + (this._cancelArmed ? ' cancel' : '');
    this.elPad.className = 'tc-pad tc-swordpad' + rc + (this.cast.down ? ' on' : '');
    this.elPadKnob.innerHTML = this._abIcons[R - 1][this.ability];
    this.elSize.classList.toggle('tc-r1', R === 1); this.elSize.classList.toggle('tc-r2', R === 2);
  }
  // the depth slider: shown only while the Heaven Splitter is chosen
  _depthShown() { return this.sword && this.realm === 2 && this.ability === 0; }
  _showDepth() {
    const on = this._depthShown();
    if (this.elDepth._on !== on) { this.elDepth._on = on; this.elDepth.style.display = on ? '' : 'none'; }
    if (!on || !this.depth) return;
    const a = this.depthArea, q = Math.round(a * 200);
    if (this.elDepth._q === q) return; this.elDepth._q = q;
    this.elDepthFill.style.height = (4 + a * 96) + '%';
    this.elDepthKnob.style.bottom = `calc(${(a * 100).toFixed(1)}% - ${(a * this.depth.w).toFixed(1)}px)`;
    const v = this.cutDepth, label = 'depth ' + (v < 10 ? v.toFixed(0) : String(Math.round(v / 5) * 5)) + ' m';
    if (this.elDepthLabel.textContent !== label) this.elDepthLabel.textContent = label;
  }
  setDepth(a) { a = Math.max(0, Math.min(1, a)); if (a === this.depthArea) return; this.depthArea = a; this.cutDepth = cutDepthAt(a); this.sizeChangedAt = performance.now(); this._showDepth(); }
  _inDepth(x, y) { const z = this.depth; return !!z && this._depthShown() && x > z.x - 12 && x < z.x + z.w + 6 && y > z.y - 10 && y < z.y + z.h + 10; }
  _depthFrom(y) { const z = this.depth, pad = z.w / 2; this.setDepth(1 - (y - z.y - pad) / Math.max(1, z.h - 2 * pad)); }
  _showSize() {
    this._showDepth();
    const a = this.area, q = Math.round(a * 200);
    if (this.elSize._q === q) return; this.elSize._q = q;
    this.elSizeFill.style.height = (4 + a * 96) + '%';
    this.elSizeKnob.style.bottom = `calc(${(a * 100).toFixed(1)}% - ${(a * this.size.w).toFixed(1)}px)`;
    const label = this.spell ? Math.round(a*100)+'%' : this.sword ? swordSlider(this.realm, this.ability, a).label : sizeLabel(a, this.sel);
    if (this.elSizeLabel.textContent !== label) this.elSizeLabel.textContent = label;
    this.elSize.classList.toggle('whole', label === 'whole map');
  }

  setEnabled(on) { this.enabled = on; this.root.style.visibility = on ? 'visible' : 'hidden'; if (!on) this.releaseAll(); }
  // The game says whether the player is flying: the fly button is lit while they are.
  setFlying(on, fast = false) {
    on = !!on; fast = on && !!fast;
    if (fast !== this.flyFast) { this.flyFast = fast; this.elFly.classList.toggle('fast', fast); }
    if (on === this.flying) return; this.flying = on; this.elFly.classList.toggle('flying', on); if (this._keys.size) this._keyMoves();
  }

  releaseAll() {
    if (this.cast.down) this.cast.cancelled = true;          // (a menu, a blur: a stroke being drawn never strikes)
    for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] !== -1) this._release(i, performance.now());
    this._keys.clear(); this._keyMove = false; this.moveX = this.moveY = 0; this.sprint = false; this.jumpHeld = false; this.descend = false;
    if (this.cast.down) this._castEnd(performance.now());
  }

  // Call once per frame after reading: clears the per-frame parts.
  take(now) {
    this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false; this.flyPressed = false;
    const c = this.cast; c.pressed = false; if (c.released) { c.released = false; c.hasDir = false; c.cancelled = false; } if (c.down) c.heldMs = now - c.since;
    const dt = this._takeT ? Math.min(0.1, Math.max(0, (now - this._takeT) / 1000)) : 0; this._takeT = now;
    if (this.sword && c.down) this._swordTurn(now, dt);
  }
  // While a Sword stroke is drawn (the frame's part): the edge turn, the arrows held with E, and the resting cancel
  _swordTurn(now, dt) {
    const c = this.cast, k = dt / 0.0052;                   // (radians a second into the camera's pixels this frame)
    if (this._castSlot >= 0 && c.moved) {
      const x = this._castPX, y = this._castPY, z = 32 * (this.s || 1), q = this.safe;
      // each edge's zone: 32 s px deep, its inner side the press point when that is nearer the edge
      // (the edges of the safe area: the page's own edges on the Samsung, inside the island and the home bar on the iPhone)
      const L = q.l, T = q.t, R = this.W - q.r, B = this.H - q.b;
      const right = Math.max(R - z, this._castX), bottom = Math.max(B - z, this._castY), left = Math.min(L + z, this._castX), top = Math.min(T + z, this._castY);
      if (x > right) this.lookDX += Math.min(1, (x - right) / Math.max(1, R - right)) * EDGE_TURN * k;
      if (x < left) this.lookDX -= Math.min(1, (left - x) / Math.max(1, left - L)) * EDGE_TURN * k;
      if (y > bottom) this.lookDY += Math.min(1, (y - bottom) / Math.max(1, B - bottom)) * EDGE_TURN * k;
      if (y < top) this.lookDY -= Math.min(1, (top - y) / Math.max(1, top - T)) * EDGE_TURN * k;
    }
    const K = this._keys;
    if (K.size) {
      const ax = (K.has('arrowright') ? 1 : 0) - (K.has('arrowleft') ? 1 : 0), ay = (K.has('arrowdown') ? 1 : 0) - (K.has('arrowup') ? 1 : 0);
      if (ax || ay) { this.lookDX += ax * 1.5708 * k; this.lookDY += ay * 1.5708 * k; c.moved = true; }
    }
    // resting on the lit Sword button: red after 0.3 s, and letting go there cancels
    const armed = this._overSword > 0 && now - this._overSword >= CANCEL_REST_MS;
    if (armed !== this._cancelArmed) { this._cancelArmed = armed; this.elSword.classList.toggle('cancel', armed); }
  }

  _slot(id) { for (let i = 0; i < MAX_POINTERS; i++) if (this._id[i] === id) return i; return -1; }
  _hit(x, y) {
    for (let i = 0; i < this.buttons.length; i++) { const b = this.buttons[i]; if (b.el && b.el._off) continue; const dx = x - b.cx, dy = y - b.cy; if (dx * dx + dy * dy < b.r * b.r * 1.3) return i; }
    return -1;
  }
  _inSize(x, y) { const z = this.size; return x > z.x - 12 && x < z.x + z.w + 14 && y > z.y - 10 && y < z.y + z.h + 10; }
  _sizeFrom(y) { const z = this.size, pad = z.w / 2; this.setArea(1 - (y - z.y - pad) / Math.max(1, z.h - 2 * pad)); }

  _castBegin(now, x, y) {
    const c = this.cast; if (c.down) return;
    c.down = true; c.since = now; c.pressed = true; c.released = false; c.heldMs = 0; c.dx = 0; c.dy = 0; c.hasDir = false; c.mag = 0; c.peak = 0;
    c.cancelled = false; c.moved = false;
    this._castX = x; this._castY = y; this._castPX = x; this._castPY = y; this._castT = now; this._overSword = 0; this._cancelArmed = false;
    this.elPad.classList.add('on'); this._showPad(0, 0);
  }
  _castMove(x, y) {
    // the way the thumb has slid from where it landed: once past a third of the pad it gives a direction
    // and how far it has slid is how much of the power is used: all of it a little way outside the pad (FULL pad radii),
    // so there is a good length of slide to judge by. The knob shows it to scale: at the pad's rim it is all of it.
    const c = this.cast, R = this.padR, ox = x - this._castX, oy = y - this._castY, d = Math.hypot(ox, oy);
    if (this.sword) {
      // the Sword: the thumb turns the view (gain 0.3 to 1 by its speed); no direction is given
      const now = performance.now(), mx = x - this._castPX, my = y - this._castPY, dtm = Math.max(1, now - this._castT);
      const sp = Math.hypot(mx, my) / dtm * 1000, t = Math.max(0, Math.min(1, (sp - 150) / 750)), gain = 0.3 + 0.7 * t * t * (3 - 2 * t);
      this.lookDX += mx * gain; this.lookDY += my * gain;
      this._castPX = x; this._castPY = y; this._castT = now;
      if (d > R * 0.32) c.moved = true;
      c.hasDir = false; c.mag = 0;
      // over the lit Sword button: since when (a pass over it does nothing; a rest of 0.3 s arms the cancel)
      const b = this._swordBtn || (this._swordBtn = this.buttons.find(q => q.kind === 'sword')), over = b && (x - b.cx) ** 2 + (y - b.cy) ** 2 < b.r * b.r * 1.3;
      if (over && !this._overSword) this._overSword = now; else if (!over) { this._overSword = 0; if (this._cancelArmed) { this._cancelArmed = false; this.elSword.classList.remove('cancel'); } }
      this._showPad(0, 0);
      return;
    }
    if (d > R * (c.hasDir ? 0.16 : 0.32)) { c.hasDir = true; c.dx = ox / d; c.dy = -oy / d; c.mag = Math.max(0, Math.min(1, (d / R - 0.32) / (FULL - 0.32))); c.peak = Math.max(c.peak, c.mag); } else { c.hasDir = false; c.mag = 0; }
    const k = (d > R * FULL ? R * FULL / d : 1) / FULL; this._showPad(ox * k, oy * k);
  }
  _castEnd(now) {
    const c = this.cast; if (!c.down) return;
    c.down = false; c.released = true; c.heldMs = now - c.since;
    if (this.sword && this._overSword && now - this._overSword >= CANCEL_REST_MS) c.cancelled = true;
    this._overSword = 0; if (this._cancelArmed) { this._cancelArmed = false; this.elSword.classList.remove('cancel'); }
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
      if (b.kind === 'pad') { this._role[s] = this.cast.down ? ROLE_NONE : ROLE_CAST; if (!this.cast.down) this._castSlot = s; this._castBegin(now, x, y); return; }
      this._role[s] = ROLE_BUTTON; this._btn[s] = hit;
      b.el.classList.add('on');
      if (b.kind === 'jump') { this.jumpPressed = true; this.jumpHeld = true; }
      else if (b.kind === 'fly') this.flyPressed = true;
      else if (b.kind === 'more') this.toggleSubs();
      else if (b.kind === 'page') { if (!this.sword && !this.sub) this.setPage(this.page + 1); }
      else if (b.kind === 'light') { if (!this.sword && !this.sub) this.selectLight(); }
      else if (b.kind === 'sword') { if (!this.sub) this.setSword(!this.sword); }
      // (while the sub-abilities are shown, the arc's buttons are those: a tap arms that one)
      else if (this.sub) this.setSub(b.kind + 1);
      else if (this.sword) this.setAbility(b.kind);
      else this.setSel(this.page * PER_PAGE + b.kind);
    } else if (this._inDepth(x, y)) {
      this._role[s] = ROLE_DEPTH; this._depthFrom(y);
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
    } else if (role === ROLE_DEPTH) {
      this._depthFrom(y);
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
    else if (role === ROLE_CAST) { this._castEnd(now); this._castSlot = -1; }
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
  // The Sword's meter: the stroke's length, depth or height while drawing ('38 m', 'beyond the line'), no ring
  setSwordMeter(text) {
    const el = this.elPad.firstChild;
    if (el._q !== -1) { el._q = -1; el.style.opacity = '0'; }
    if (this.elMeter.textContent !== text) this.elMeter.textContent = text;
  }
  // (the ring fills to 100 % and stops, for every power: a gather that builds on shows it in the world, by what it
  // draws in, not in a longer ring)
  setCharge(v) {
    const el = this.elPad.firstChild;
    if(!this.spell && lantern && this.sel===LIGHT && this.cast.down && this.lightMode!==3){
      const r=Math.round(reach(radiusOf(this.area,LIGHT),v));
      if(el._q!==-r){el._q=-r;el.style.setProperty('--c', Math.round(v*360)+'deg');el.style.opacity='1';this.elMeter.textContent=r+' m';}
      return;
    }
    const q = this.cast.down && (!this.spell || v>0) ? Math.max(1, Math.round(Math.min(1, v) * 40)) : 0;
    if (el._q !== q) { el._q = q; el.style.setProperty('--c', (q * 9) + 'deg'); el.style.opacity = q ? '1' : '0'; this.elMeter.textContent = q ? Math.round(q * 2.5) + '%' : ''; }
  }

  // Keyboard stand-ins: WASD and shift to move, space to jump, 1-5 choose a power, Q opens the spellbook, B opens bosses, [ and ] change the size,
  // E casts, and the arrow keys held with E send it that way. F takes off or stops flying; in flight space rises and
  // shift or C sinks.
  _key(e, down) {
    if (!this.enabled || e.repeat) return;
    const k = e.key.toLowerCase();
    const now = performance.now();
    if (down) this._keys.add(k); else this._keys.delete(k);
    const K = this._keys;
    if ('wasd'.includes(k) || k === 'shift' || k === 'c') this._keyMoves();
    else if (k === ' ') { if (down) this.jumpPressed = true; this.jumpHeld = down; }
    else if (k === 'g') { if (down && !this.sub) this.setSword(!this.sword); }
    else if (k === 'l' && lightPower) { if (down && !this.cast.down) this.selectLight(); }
    else if (k >= '1' && k <= '5') { if (down) { if (this.sub) this.setSub(+k); else if (this.sword) this.setAbility(+k - 1); else this.setSel(this.page * PER_PAGE + (+k - 1)); } }
    else if (k === 'tab' || k === 'p') { if (down && !this.sub) { if (this.sword) this.setAbility((SWORD_KEPT.findIndex(q => q[0] === this.realm && q[1] === this.ability) + 1) % SWORD_KEPT.length); else this.setPage(this.page + 1); } if (k === 'tab') e.preventDefault(); }
    else if (k === '[' || k === ']') { if (down) this.setArea(this.area + (k === ']' ? 0.05 : -0.05)); }
    else if (k === ',' || k === '.') { if (down && this._depthShown()) this.setDepth(this.depthArea + (k === '.' ? 0.05 : -0.05)); }
    else if (k === 'e') { if (down) this._castBegin(now, 0, 0); else this._castEnd(now); }
    else if (k === 'f') { if (down) this.flyPressed = true; }
    if (k >= '6' && k <= '9' && down) this._keyMag = (+k - 5) / 4;           // (keyboard: 6..9 set how far the thumb is slid)
    if (k.startsWith('arrow') && this.cast.down && !this.sword) {
      const x = (K.has('arrowright') ? 1 : 0) - (K.has('arrowleft') ? 1 : 0), y = (K.has('arrowup') ? 1 : 0) - (K.has('arrowdown') ? 1 : 0), l = Math.hypot(x, y);
      const c = this.cast; c.hasDir = l > 0; if (l > 0) { c.dx = x / l; c.dy = y / l; c.mag = this._keyMag === undefined ? 1 : this._keyMag; c.peak = Math.max(c.peak, c.mag); }
      this._showPad(c.hasDir ? c.dx * this.padR * 0.6 : 0, c.hasDir ? -c.dy * this.padR * 0.6 : 0);
    }
  }

  // WASD from the keys held; shift sprints on foot, and in flight shift (or C) sinks instead
  _keyMoves() {
    const K = this._keys;
    const x = (K.has('d') ? 1 : 0) - (K.has('a') ? 1 : 0), y = (K.has('w') ? 1 : 0) - (K.has('s') ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    this.moveX = x / l; this.moveY = y / l; this.sprint = !this.flying && K.has('shift') && (x !== 0 || y !== 0);
    this.descend = this.flying && (K.has('shift') || K.has('c'));
  }
}
