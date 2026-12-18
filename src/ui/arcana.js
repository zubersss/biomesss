import { BOSSES } from '../game/encounters.js';
import { NAMES, SWORD, LIGHT } from '../game/powers.js';
import { glyph, SPELLS, spellByKey } from './spellbook.js';
import { POWERS } from './touch.js';

const book = glyph('<path d="M16 10C12 7 7 6 3 7v18c4-1 9 0 13 3 4-3 9-4 13-3V7c-4-1-9 0-13 3Zm0 1v17"/><path d="m16 1 1.5 4.5L22 7l-4.5 1.5L16 13l-1.5-4.5L10 7l4.5-1.5Z" fill="currentColor"/>');
const helm = glyph('<path d="M10 12 4 8 2 3l1 10 5 3 1 8 5 4V17l-5-2 7 1 7-1-5 2v11l5-4 1-8 5-3 1-10-2 5-6 4M9 11l7-6 7 6"/>');
const close = glyph('<path d="M8 8l16 16M24 8 8 24"/>');
const speaker = glyph('<path d="M4 12h6l7-7v22l-7-7H4ZM21 11q5 5 0 10m4-14q8 9 0 18"/>');
const crest = {
  giant: '<path d="m20 29-9-8-3-12 14 9 10-9 10 9 14-9-3 12-9 8M16 25l2 19 10 9V34l-8-4 12 2 12-2-8 4v19l10-9 2-19M19 46 6 50l5-11 5-2m29 9 13 4-5-11-5-2"/><path d="m32 14 5 9-5 5-5-5Z" fill="currentColor"/>',
  beast: '<path d="M21 25 10 17 8 7m6 13-8-2M18 23l-2-13m27 15 11-8 2-10m-6 13 8-2m-12 5 2-13M22 26l-11-2 6 10 4 1 2 8 6 10h6l6-10 2-8 4-1 6-10-11 2-10-5Z"/><path d="m23 32 6 4-5-1Zm18 0-6 4 5-1ZM29 46h6l-3 3Z" fill="currentColor"/>',
  astral: '<circle cx="32" cy="31" r="17"/><path d="M32 4v9m0 36v10M5 31h9m36 0h9M13 12l6 6m26 26 6 6M13 50l6-6m26-26 6-6M9 31Q32 6 55 31 32 56 9 31Z"/><path d="m32 21 3 7 6 3-6 3-3 7-3-7-6-3 6-3Z" fill="currentColor"/>'
};
const places = {prairie:'Prairie', desert:'Dune desert', snow:'Snow mountain', jungle:'Jungle'};
const progressKey = 'biomesss.guardians.v1';

function emblem(form) {
  return `<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">
    <circle cx="32" cy="32" r="29" opacity=".35" stroke-width=".8" stroke-dasharray="1 3"/>${crest[form]}</svg>`;
}

// Mounted once alongside the game's HUD. The modal owns input only while
// the simulation is paused. A benchmark or fallback gets no extra controls.
export class ArcanaUI {
  constructor({ touch, shell, encounters, sound, onStart, onWithdraw, onGuard }) {
    this.touch = touch;
    this.sound = sound;
    this.shell = shell;
    this.fight = encounters;
    this.start = onStart;
    this.withdraw = onWithdraw;
    this.wins = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(progressKey));
      if (Array.isArray(saved)) for (const profiles of Object.values(BOSSES)) {
        for (const b of profiles) if (saved.includes(b.id)) this.wins.add(b.id);
      }
    } catch {} // The current visit can still track victories in private mode.
    this.hud = document.getElementById('hud');
    const bar = this.bar = document.createElement('div');
    bar.id = 'arcana';
    bar.hidden = true;
    bar.innerHTML = `<div class="ac-dock">
        <button id="spellBtn" title="Spellbook (Q)" aria-label="Spellbook" aria-haspopup="dialog"><i>${book}</i><span>Spells</span></button>
        <button id="bossBtn" title="Bosses (B)" aria-label="Bosses" aria-haspopup="dialog"><i>${helm}</i><span>Bosses</span></button>
      </div>
      <section class="ac-battle" hidden aria-label="Boss battle">
        <div class="ac-health"><strong></strong><span class="ac-phase"></span><span class="ac-value"></span></div>
        <div class="ac-track" role="meter" aria-label="Boss health" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <div class="ac-health ac-me"><span>You</span><div class="ac-track" role="meter" aria-label="Your health" aria-valuemin="0" aria-valuemax="100"><i></i></div><span class="ac-value"></span></div>
        <div class="ac-danger" role="status"></div>
      </section>`;
    this.hud.appendChild(bar);
    this.guard = document.createElement('button');
    this.guard.id = 'quick-guard';
    this.guard.hidden = true;
    this.guard.title = 'Riposte (R)';
    this.guard.innerHTML = spellByKey.get('guard').icon+'<span>Guard</span>';
    this.guard.onclick = () => onGuard?.();
    bar.appendChild(this.guard);
    this.bins = new Uint32Array(201);
    this.frames = this.ms = this.late = 0;
    this.spellButton = bar.querySelector('#spellBtn');
    this.bossButton = bar.querySelector('#bossBtn');
    this.spellButton.onclick = () => this.open('spells');
    this.bossButton.onclick = () => this.open('bosses');
    this.battle = bar.querySelector('.ac-battle');
    this.name = bar.querySelector('strong');
    this.danger = bar.querySelector('.ac-danger');
    this.phase = bar.querySelector('.ac-phase');
    this.health = [...bar.querySelectorAll('.ac-track')].map((track,i) =>
      ({ track, fill:track.firstElementChild, label:bar.querySelectorAll('.ac-value')[i], value:-1 }));
    const sheet = this.sheet = document.createElement('dialog');
    sheet.id = 'arcana-sheet';
    sheet.setAttribute('aria-label', 'Spellbook and boss challenges');
    sheet.innerHTML = `<header><nav aria-label="Choose a page">
        <button data-page="spells">Spells</button><button data-page="powers">Powers</button><button data-page="bosses">Bosses</button>
      </nav><span class="ac-place"></span><button data-page="mix" aria-label="Sound levels" title="Sound levels">${speaker}</button>
      <button data-do="close" aria-label="Close">${close}</button></header>
      <div class="ac-content"></div><footer></footer>`;
    document.body.appendChild(sheet);
    this.pages = sheet.querySelectorAll('[data-page]');
    this.pages[3].hidden = !sound?.setMix;
    this.content = sheet.querySelector('.ac-content');
    this.footer = sheet.querySelector('footer');
    sheet.onclick = e => this._click(e);
    sheet.oninput = e => {
      const slider = e.target;
      if (slider.type !== 'range') return;
      this.sound.setMix(slider.name, slider.valueAsNumber / 100);
      slider.nextElementSibling.textContent = slider.value + '%';
    };
    sheet.oncancel = e => { e.preventDefault(); this.close(); };
    window.addEventListener('keydown', e => {
      if (!this.biome || this.shell.menuOpen || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if(k==='r' && !sheet.open && this.fight.active) {
        e.preventDefault(); e.stopImmediatePropagation(); onGuard?.();return;
      }
      if (k === 'q' || k === 'b' && this.options.length) {
        e.preventDefault(); e.stopImmediatePropagation();
        const page = k === 'b' ? 'bosses' : 'spells';
        if (sheet.open && this.page === page) this.close();
        else this.open(page);
      } else if (sheet.open && this.page === 'spells' && /^[1-9]$/.test(k)) {
        // Closing re-enables the element shortcuts on the same keydown.
        e.preventDefault(); e.stopImmediatePropagation();
        this._equip(SPELLS[Number(k)-1]);
      }
    }, true);
  }

  enter(biome) {
    if (this.sheet.open) this.close(false);
    this.biome = biome;
    this.options = BOSSES[biome] || [];
    this.bar.hidden = !biome;
    this.bossButton.hidden = this.pages[2].hidden = !this.options.length;
    this.hud.classList.toggle('ac-enabled', !!biome);
    this.hud.classList.remove('ac-fighting');
    this.battle.hidden = true;
    this.guard.hidden = true;
    this.status = this.boss = this.key = null;
    this.touch.setSpell('');
    this._selection('', 0);
  }

  open(page = 'spells') {
    if (!this.biome || this.shell.menuOpen) return;
    if (!this.sheet.open) {
      this.shell.onMenu('pause');
      this.touch.setEnabled(false);
      this.touch.cast.pressed = false;
    }
    const active = this.fight.status === 'fight';
    const result = this.status === 'won' || this.status === 'lost';
    if (result) page = 'bosses';
    this.page = page;
    for (const button of this.pages) {
      button.setAttribute('aria-pressed', String(button.dataset.page === page));
      button.disabled = result;
    }
    this.sheet.querySelector('.ac-place').textContent = places[this.biome] || 'Practice';
    this.content.className = 'ac-content ac-' + page;
    let html = '';
    let help;
    if (page === 'mix') {
      for (const group of ['nature','monsters','spells']) {
        const level = Math.round((this.sound.mix[group] ?? 1)*100);
        html += `<label>${group[0].toUpperCase()+group.slice(1)}
          <input type="range" min="0" max="100" name="${group}" value="${level}">
          <output>${level}%</output></label>`;
      }
      help = this.sound.enabled ? 'Sound resumes when you return to play.' : 'Sound is muted in the pause menu.';
    } else if (page === 'spells') {
      for (const [index,s] of SPELLS.entries()) {
        html += `<button style="--tone:${s.tint}" data-spell="${s.key}" aria-pressed="${this.touch.spell === s.key}">
          <i>${s.icon}</i><span><b>${s.name}</b><small>${s.tip}</small></span><kbd>${index+1}</kbd></button>`;
      }
      help = 'Choose a spell, then use the large pad or E to cast.';
    } else if (page === 'powers') {
      for (let i=0; i<NAMES.length; i++) {
        if (i === LIGHT && !this.touch.elLight) continue;
        const cls = i === SWORD ? 'sword' : i === LIGHT ? 'sun' : POWERS[i];
        html += `<button data-power="${i}" class="tc-${cls}" aria-pressed="${!this.touch.spell && this.touch.sel===i}">
          <i>${this.touch._icons[i]}</i><b>${NAMES[i]}</b></button>`;
      }
      help = 'Tap, hold or slide on the large pad. The right slider changes size.';
    } else if (active || result) {
      const b = this.fight.boss;
      const victory = this.status === 'won';
      const title = active ? 'Fight paused' : victory ? 'Victory' : 'Defeat';
      const profile = BOSSES[b.biome][b.index];
      this.content.className = 'ac-content ac-outcome';
      html = `<div class="ac-crest">${emblem(profile.form)}</div>
        <div><span class="ac-kicker">${title}</span><h2>${b.name}</h2>
        <p>${active ? 'Weak to ' + profile.weakness : victory ? 'Defeated in ' + places[b.biome] : 'Try ' + profile.weakness + ' against this boss.'}</p>
        <div class="ac-actions">
        <button data-do="${active?'close':'retry'}">${active?'Resume':victory?'Fight again':'Try again'}</button>
        <button data-do="leave">${active?'Withdraw':'Return to world'}</button></div></div>`;
      help = this._progress();
      if(this.frames>10){
        let n=0,p95=0;
        for(;p95<200;p95++){n+=this.bins[p95];if(n>=this.frames*.95)break;}
        help = (this.frames*1000/this.ms).toFixed(1)+' fps · p95 '+p95+(p95===200?'+':'')+' ms · '+this.late+' late';
      }
    } else {
      this.options.forEach((profile,index) => {
        const won = this.wins.has(profile.id);
        html += `<button data-boss="${index}">
          <i>${emblem(profile.form)}</i><b>${profile.name}</b><small>Weak to ${profile.weakness}</small>
          <span>${won?'✓ Rematch':'Challenge'}</span></button>`;
      });
      help = this._progress();
    }
    this.content.innerHTML = html;
    this.footer.textContent = help;
    if (!this.sheet.open) this.sheet.showModal();
    (this.content.querySelector('[aria-pressed="true"]') || this.content.querySelector('button,input'))?.focus({preventScroll:true});
  }

  _progress() {
    const count = this.options.filter(p => this.wins.has(p.id)).length;
    return `${count} / ${this.options.length} defeated here    ·    ${this.wins.size} / ${Object.values(BOSSES).flat().length} worldwide`;
  }

  _equip(spell) {
    if (!this.touch.setSpell(spell.key)) return;
    this.close();
    this.shell.toast(spell.name + ' · ' + spell.tip, 2400);
  }

  _click(e) {
    const button = e.target.closest('button');
    if (!button) {
      if (e.target === this.sheet) {
        const {left,right,top,bottom} = this.sheet.getBoundingClientRect();
        if (e.clientX<left || e.clientX>right || e.clientY<top || e.clientY>bottom) this.close();
      }
      return;
    }
    const d = button.dataset;
    if (d.page) return this.open(d.page);
    if (d.spell) return this._equip(spellByKey.get(d.spell));
    if (d.power !== undefined) {
      const i = Number(d.power);
      const t = this.touch;
      if (i === SWORD) t.setSword(true);
      else {
        t.setSel(i);
        if (i < POWERS.length) t.setPage(Math.floor(i/5));
      }
    }
    if (d.boss !== undefined || d.do === 'retry') {
      if (this.start(d.do === 'retry' ? this.boss.index : Number(d.boss)) === false) {
        this.close();
        this.shell.toast('Move to open ground and try the challenge again.');
        return;
      }
    }
    if (d.do === 'leave' && this.fight.active) this.withdraw();
    this.close();
  }

  close(resume = true) {
    if (!this.sheet.open) return;
    if (this.fight.status === 'lost' || this.fight.status === 'won') this.withdraw();
    this.sheet.close();
    this.touch.setEnabled(true);
    // Space jumps when play resumes. Do not leave the opener focused.
    document.activeElement?.blur();
    if (resume) this.shell.onMenu('resume');
  }

  _selection(key, cooldown) {
    const pad = this.touch.elPad;
    if (key !== this.key) {
      this.key = key;
      const s = spellByKey.get(key);
      this.spellButton.firstElementChild.innerHTML = s?.icon || book;
      this.spellButton.lastElementChild.textContent = s?.name || 'Spells';
      this.spellButton.setAttribute('aria-label', s ? 'Spellbook, ' + s.name + ' equipped' : 'Spellbook');
      this.spellButton.style.color = s?.tint || '';
    }
    const tenths = key ? Math.max(0, Math.ceil(10 * cooldown)) : 0;
    if (this.cool !== tenths) {
      this.cool = tenths;
      pad.dataset.wait = tenths ? (tenths/10).toFixed(1) : '';
    }
  }

  _hp(meter, percent) {
    const value = Math.min(100, Math.max(0, Math.ceil(percent)));
    if (meter.value === value) return;
    meter.value = value;
    meter.fill.style.transform = 'scaleX(' + value*.01 + ')';
    meter.track.setAttribute('aria-valuenow', value);
    meter.label.textContent = value + '%';
  }

  update(key = this.touch.spell, cooldown = 0,guardCooldown=0,interval=0) {
    if (!this.biome) return;
    this._selection(key, cooldown);
    const f = this.fight, b = f.boss;
    if (f.status !== this.status || this.boss !== b) {
      this.status = f.status;
      this.boss = b;
      this.battle.hidden = !f.active;
      this.guard.hidden = !f.active;
      if(f.active) {this.bins.fill(0);this.frames=this.ms=this.late=0;}
      this.hud.classList.toggle('ac-fighting', !!f.active);
      this.parryUntil = 0;
      if (b) this.name.textContent = b.name;
      if (b && (f.status === 'won' || f.status === 'lost')) {
        if (f.status === 'won' && !this.wins.has(b.id)) {
          this.wins.add(b.id);
          try { localStorage.setItem(progressKey, JSON.stringify([...this.wins])); } catch {}
        }
        this.open('bosses');
        return;
      }
    }
    if (!f.active || !b) return;
    if(interval>0){
      this.ms+=interval;this.frames++;if(interval>41.7)this.late++;
      this.bins[Math.min(200,Math.round(interval))]++;
    }
    const tenth=Math.ceil(guardCooldown*10);
    if(tenth!==this.guardWait){
      this.guardWait=tenth;this.guard.disabled=tenth>0;
      this.guard.lastElementChild.textContent=tenth?(tenth/10).toFixed(1):'Guard';
    }
    this._hp(this.health[0], 100*b.hp/b.maxHp);
    this._hp(this.health[1], f.playerHp);
    if (this.lastPhase !== b.phase) {
      this.lastPhase = b.phase;
      this.phase.textContent = 'Phase ' + b.phase;
    }
    if (f.parry) this.parryUntil = performance.now()+650;
    const alert = f.parry || this.parryUntil > performance.now() ? 'Reflected'
      : f.warning?.active ? f.warning.name : f.guard > 0 ? 'Guard up' : '';
    if (this.lastAlert !== alert) {
      this.lastAlert = alert;
      this.danger.textContent = alert;
    }
  }
}
