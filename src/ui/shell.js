// The page around the game: start screen, loading, menu, small messages, the benchmark report.
const $ = id => document.getElementById(id);
const show = (id, on, mode = 'flex') => { $(id).style.display = on ? mode : 'none'; };

export const PLACES = [
  { id: 'desert', name: 'Dune desert', line: 'Sand, wind, a dry river, an oasis', cls: 'c-desert' },
  { id: 'snow', name: 'Snow mountain', line: 'Drifts, cornices, avalanches, a frozen lake', cls: 'c-snow' },
  { id: 'prairie', name: 'Prairie', line: 'Tall grass, wild flowers, giant blooms', cls: 'c-prairie' },
  { id: 'forest', name: 'Autumn forest', line: 'Leaves, swaying crowns, a brook', cls: 'c-forest' },
  { id: 'coast', name: 'Tropical coast', line: 'Surf, a waterfall, a lagoon, sudden rain', cls: 'c-coast' },
  { id: 'test', name: 'Test ground', line: 'Bare grey land for trying the physics', cls: 'c-test' },
];

export class Shell {
  constructor() {
    this.onChoose = null;      // (placeId) => void
    this.onBenchmark = null;   // (kind: 'full' | 'check' | 'costs') => void
    this.onMenu = null;        // (action) => void   'resume' | 'reset' | 'meter' | 'quit'
    this.fullscreen = false;
    this.meterOn = false;
    this._toastTimer = 0;
    this._meterText = '';

    $('benchBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('full'));
    $('checkBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('check'));
    $('costsBtn').addEventListener('click', () => this.onBenchmark && this.onBenchmark('costs'));
    $('fsBtn').addEventListener('click', () => { this.fullscreen = !this.fullscreen; $('fsBtn').textContent = 'Full screen: ' + (this.fullscreen ? 'on' : 'off'); });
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
    $('ver').textContent = `build ${b.build} · ${b.sha}`;
  }

  // available: set of place ids that can be opened now.
  showStart(available) {
    const cards = $('cards'); cards.textContent = '';
    for (const p of PLACES) {
      if (p.id === 'test' && !available.has('test')) continue;
      const ok = available.has(p.id);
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
      try { document.execCommand('copy'); $('reportNote').textContent = 'Copied. Now paste it into the chat.'; }
      catch (e2) { $('reportNote').textContent = 'Press and hold the text, choose Select all, then Copy.'; }
    }
  }

  async enterPlay() {
    if (this.fullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
      try { await screen.orientation.lock('landscape'); } catch (e) {}
    }
    try { this._wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  }
  leavePlay() {
    try { this._wake?.release(); } catch (e) {} this._wake = null;
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} }
  }
  // The screen lock is dropped by the browser when the page is hidden; take it again on return.
  async rewake() { if (this._wake !== undefined && this._wake !== null && document.visibilityState === 'visible') { try { this._wake = await navigator.wakeLock?.request('screen'); } catch (e) {} } }
}
