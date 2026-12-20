// The page around the game: start screen, loading, menu, small messages, the benchmark report.
const $ = id => document.getElementById(id);
const show = (id, on, mode = 'flex') => { $(id).style.display = on ? mode : 'none'; };

export const PLACES = [
  { id: 'desert', name: 'Dune desert', line: 'Sand, wind, a dry river, an oasis', cls: 'c-desert' },
  { id: 'snow', name: 'Snow mountain', line: 'Drifts, cornices, avalanches, a frozen lake', cls: 'c-snow' },
  { id: 'prairie', name: 'Prairie', line: 'Tall grass, wild flowers, giant blooms', cls: 'c-prairie' },
  { id: 'jungle', name: 'Jungle', line: 'Giant trees, lakes, monkeys and villages', cls: 'c-jungle' },
  { id: 'forest', name: 'Autumn forest', line: 'Leaves, swaying crowns, a brook', cls: 'c-forest' },
  { id: 'coast', name: 'Tropical coast', line: 'Surf, a waterfall, a lagoon, sudden rain', cls: 'c-coast' },
  { id: 'test', name: 'Test ground', line: 'Bare grey land for trying the physics', cls: 'c-test' },
];

// Which kind of phone this is, for the few things that differ. The iPhone (and the iPad, which calls itself a Mac)
// gives a page no way to take the whole screen: there the game gets it by being opened from the home screen
// ("standalone"), which is also how an installed copy starts on the Samsung.
const UA = navigator.userAgent || '';
export const IS_IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const media = q => { try { return matchMedia(q).matches; } catch (e) { return false; } };
export const isStandalone = () => navigator.standalone === true || media('(display-mode: standalone)') || media('(display-mode: fullscreen)');
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
// (the iPhone has the function only for videos, and says so: fullscreenEnabled is false or missing there)
export const canFullscreen = () => {
  const el = document.documentElement;
  if (!(el.requestFullscreen || el.webkitRequestFullscreen)) return false;
  return (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true) !== false;
};
// The iPhone's Safari (html.swipe, index.html): are Safari's own bars over the page? They go away when the page is
// swiped up. Told by the page not yet being scrolled, or by the page being shorter than it is with the bars away.
const swipeMode = () => document.documentElement.classList.contains('swipe');
export function barsShowing() {
  if (!swipeMode()) return false;
  const tall = ($('lvh') || {}).offsetHeight || 0;
  return (window.scrollY || 0) < 4 || (tall > 0 && tall - innerHeight > 8);
}
// For the report: how the page holds the screen, and the safe area the controls keep clear of (left top right bottom).
export function screenMode() {
  const mode = fsElement() ? 'full screen' : isStandalone() ? 'home-screen app' : canFullscreen() ? 'browser page (full screen at the next tap)'
    : swipeMode() ? 'Safari page, its bars ' + (barsShowing() ? 'showing' : 'away') : 'browser page (no full screen here)';
  let safe = '0 0 0 0';
  try { const c = getComputedStyle($('safe')); safe = [c.paddingLeft, c.paddingTop, c.paddingRight, c.paddingBottom].map(v => Math.round(parseFloat(v) || 0)).join(' '); } catch (e) {}
  return `${mode}   safe area ${safe}`;
}

export class Shell {
  constructor() {
    this.onChoose = null;      // (placeId) => void
    this.onBenchmark = null;   // (kind: 'full' | 'check' | 'costs') => void
    this.onMenu = null;        // (action) => void   'resume' | 'reset' | 'meter' | 'quit'
    // Full screen: always (the owner's rule; there is no switch for it any more, and an old "off" kept by the phone is
    // forgotten). Only the address ?fs=0 or a test rig driving the page leaves it off. A page may only go full screen
    // from a tap, so it is asked for at the first tap anywhere, and again at the next tap whenever the page has
    // dropped out of it; opened from the home screen it starts that way (see site/manifest.webmanifest). The iPhone's
    // Safari cannot be asked at all: there one swipe up puts its bars away (html.swipe in index.html; _fsTip says so
    // on the start screen and in the pause menu while the bars are showing).
    const fsAsk = new URLSearchParams(location.search).get('fs');
    try { localStorage.removeItem('biomes.fs'); } catch (e) {}
    this.fullscreen = fsAsk !== null ? fsAsk !== '0' : !navigator.webdriver;
    this.meterOn = false;
    this._toastTimer = 0;
    this._meterText = '';

    $('benchBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('full'));
    $('checkBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('check'));
    $('costsBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('costs'));
    // (every kind of tap asks: which of them a browser counts as "the user's own" differs between Chrome and Safari)
    const ask = () => { if (this.fullscreen && !fsElement()) this._goFull(); };
    for (const n of ['pointerup', 'touchend', 'click']) document.addEventListener(n, ask, true);
    this._fsTip();
    for (const n of ['fullscreenchange', 'webkitfullscreenchange', 'resize', 'scroll', 'orientationchange']) addEventListener(n, () => this._fsTip(), { passive: true });
    $('menuBtn').addEventListener('click', () => this.openMenu(true));
    $('ver').addEventListener('click', () => this.setMeter(!this.meterOn));
    $('menu').addEventListener('click', e => {
      const act = e.target && e.target.dataset && e.target.dataset.act;
      if (!act) { if (e.target === $('menu')) { this.openMenu(false); this.onMenu && this.onMenu('resume'); } return; }
      if (act === 'meter') { this.setMeter(!this.meterOn); return; }
      if (act === 'sound') { this.onMenu && this.onMenu('sound'); return; }
      this.openMenu(false);
      this.onMenu && this.onMenu(act);
    });
    $('reportCopy').addEventListener('click', () => this._copy());
    $('reportClose').addEventListener('click', () => { show('report', false); this.onMenu && this.onMenu('quit'); });
    const b = window.BUILD || {};
    this._verBase = `build ${b.build} · ${b.sha}`;
    $('ver').textContent = this._verBase;
  }

  setVersionTag(tag) { $('ver').textContent = tag ? `${this._verBase} · ${tag}` : this._verBase; }

  // available: set of place ids that can be opened now.
  showStart(available) {
    const cards = $('cards'); cards.textContent = '';
    for (const p of PLACES) {
      if (p.id === 'test' && !available.has('test')) continue;
      const ok = available.has(p.id);
      if (!ok && $('start').classList.contains('performance')) continue;
      const el = document.createElement('button');
      el.className = 'card ' + p.cls + (ok ? '' : ' soon');
      el.innerHTML = `<b>${p.name}</b><span>${p.line}</span>`;
      if (ok) el.addEventListener('click', () => this.onChoose && this.onChoose(p.id));
      cards.appendChild(el);
    }
    cards.style.gridTemplateColumns = `repeat(${cards.children.length}, 1fr)`;
    show('start', true); show('hud', false, 'block'); show('touch', false, 'block'); show('loading', false); show('menu', false); show('report', false);
  }
  hideStart() { show('start', false); }

  loading(title, fraction, text) {
    show('loading', true);
    $('loadTitle').textContent = title;
    $('loadBar').style.width = Math.round(Math.max(0, Math.min(1, fraction)) * 100) + '%';
    $('loadText').textContent = text || '';
  }
  loaded() { show('loading', false); }

  inGame(on) { show('hud', on, 'block'); show('touch', on, 'block'); }
  openMenu(on) { show('menu', on); this.menuOpen = on; if (on && this.onMenu) this.onMenu('pause'); }

  setMeter(on) {
    this.meterOn = on; $('meter').style.display = on ? 'block' : 'none';
    const b = document.querySelector('#menu [data-act="meter"]'); if (b) b.textContent = on ? 'Hide frame meter' : 'Show frame meter';
  }
  // Called a few times a second at most; text is only assigned when it changed.
  meter(text) { if (this.meterOn && text !== this._meterText) { this._meterText = text; $('meter').textContent = text; } }

  setSoundLabel(on) { const b = document.querySelector('#menu [data-act="sound"]'); if (b) b.textContent = on ? 'Sound: on' : 'Sound: off'; }

  // The name of the power form in use, shown under the aim mark.
  hint(text) { const el = $('hint'); el.textContent = text; el.style.opacity = text ? '1' : '0'; }
  phoneProgress(text) {
    const el=$('phoneProgress');
    if(!!el.textContent!==!!text){
      document.body.classList.toggle('phone-check',!!text);
      document.querySelector('#menu [data-act="quit"]').textContent=text?'Stop and show results':'Choose another place';
    }
    el.textContent=text;
  }

  toast(text, ms = 2600) {
    const t = $('toast'); t.textContent = text; t.style.opacity = '1';
    clearTimeout(this._toastTimer); this._toastTimer = setTimeout(() => { t.style.opacity = '0'; }, ms);
  }

  report(title, text) {
    $('reportTitle').textContent = title; $('reportText').value = text; $('reportNote').textContent = '';
    show('report', true); show('touch', false); show('hud', false);
  }
  async _copy() {
    const text = $('reportText').value;
    try { await navigator.clipboard.writeText(text); $('reportNote').textContent = 'Copied. Now paste it into the chat.'; }
    catch (e) {
      const ta = $('reportText'); ta.focus(); ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e3) {}      // (the iPhone: select() alone marks nothing in a read-only box)
      try { if(!document.execCommand('copy'))throw Error('copy'); $('reportNote').textContent = 'Copied. Now paste it into the chat.'; }
      catch (e2) { $('reportNote').textContent = 'Press and hold the text, choose Select all, then Copy.'; }
    }
  }

  // Asks for the whole screen, on its side (only a tap may ask: a refusal is not an error).
  _goFull() {
    if (this._fsAsking) return this._fsAsking;                 // (one ask at a time; whoever waits, waits for that one)
    const el = document.documentElement;
    if (!canFullscreen() || fsElement()) return Promise.resolve();
    const go = async () => {
      try {
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else await new Promise((done, fail) => {               // (the older Safari form: no promise, two events)
          const end = ok => { document.removeEventListener('webkitfullscreenchange', yes); document.removeEventListener('webkitfullscreenerror', no); clearTimeout(t); ok ? done() : fail(new Error('refused')); };
          const yes = () => end(true), no = () => end(false), t = setTimeout(no, 1500);
          document.addEventListener('webkitfullscreenchange', yes); document.addEventListener('webkitfullscreenerror', no);
          el.webkitRequestFullscreen();
        });
        try { await screen.orientation.lock('landscape'); } catch (e) {}
      } catch (e) {}
      this._fsAsking = null;
    };
    return (this._fsAsking = go());
  }
  // The iPhone's Safari cannot be asked for the whole screen: while its bars are showing, the start screen and the
  // pause menu say the one thing that puts them away.
  _fsTip() {
    const need = this.fullscreen && barsShowing();
    for (const id of ['fsTip', 'menuTip']) {
      const el = $(id); if (!el) continue;
      if (need && !el.firstChild) el.textContent = '\u2191 Swipe up for full screen';
      el.style.display = need ? 'block' : 'none';
    }
    if (IS_IOS) { const r = $('rotate'); if (r && !r.dataset.ios) { r.dataset.ios = '1'; r.innerHTML = 'Turn the phone sideways to play.<br><span style="font-size:13px;color:#b9b4a6">If the screen does not turn, switch off the rotation lock in Control Centre.</span>'; } }
  }
  async enterPlay() {
    if (this.fullscreen) await this._goFull();
    try { this._wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  }
  leavePlay() {
    try { this._wake?.release(); } catch (e) {} this._wake = null;
    // (the start screen keeps the whole screen too)
  }
  // The screen lock is dropped by the browser when the page is hidden; take it again on return.
  async rewake() { if (this._wake !== undefined && this._wake !== null && document.visibilityState === 'visible') { try { this._wake = await navigator.wakeLock?.request('screen'); } catch (e) {} } }
}
