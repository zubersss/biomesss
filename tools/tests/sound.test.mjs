// The sound never throws on a reading that is not a number. Build 950 stopped on the owner's S23 with
// "Failed to execute 'setTargetAtTime' on 'AudioParam': The provided float value is non-finite" (the rain near the
// player read back as not a number). The browser's audio is stood in for by one that throws as a browser does.
// Run: node tools/tests/sound.test.mjs
import { Sound } from '../../src/audio/sound.js';

const check = (v, what) => { if (!Number.isFinite(v)) throw new TypeError(`${what}: The provided float value is non-finite.`); };
class Param {
  constructor(v = 0) { this.value = v; }
  setTargetAtTime(v, t, c) { check(v, 'setTargetAtTime'); check(t, 'setTargetAtTime'); check(c, 'setTargetAtTime'); }
  setValueAtTime(v, t) { check(v, 'setValueAtTime'); check(t, 'setValueAtTime'); }
  linearRampToValueAtTime(v, t) { check(v, 'linearRamp'); check(t, 'linearRamp'); }
  exponentialRampToValueAtTime(v, t) { check(v, 'exponentialRamp'); check(t, 'exponentialRamp'); }
  cancelScheduledValues(t) { check(t, 'cancelScheduledValues'); }
}
const node = extra => Object.assign({ connect() {}, start() {} }, extra);
class Ctx {
  constructor() { this.state = 'running'; this.currentTime = 12.5; this.sampleRate = 8000; this.destination = {}; }
  createDynamicsCompressor() { return node({ threshold: new Param(), ratio: new Param(), attack: new Param(), release: new Param() }); }
  createGain() { return node({ gain: new Param(1) }); }
  createConvolver() { return node({ buffer: null }); }
  createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  createBufferSource() { return node({ playbackRate: new Param(1) }); }
  createBiquadFilter() { return node({ frequency: new Param(), Q: new Param() }); }
  createOscillator() { return node({ frequency: new Param() }); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}
globalThis.window = { AudioContext: Ctx };

const s = new Sound(); s.start();
let ok = true;
const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { ok = false; console.log('FAIL', name, '-', e.message); } };
const heard = v => ({ wind: v, fire: v, water: v, slide: v, storm: v, rain: v, boil: v, over: v, might: v, held: [v, v, v, v], forms: ['', '', '', 'Gather'] });
t('a plain frame', () => s.update(heard(0.2)));
t('the rain near the player not a number (the owner\'s S23, build 950)', () => s.update({ ...heard(0), rain: NaN }));
t('every reading not a number', () => s.update(heard(NaN)));
t('every reading infinite', () => s.update(heard(Infinity)));
t('every reading minus infinity', () => s.update(heard(-Infinity)));
t('thunder at no distance that is a number', () => s.thunder(NaN, 1, 2));
t('thunder of no power that is a number', () => s.thunder(300, NaN, NaN));
t('a footstep of no strength', () => s.footstep('sand', NaN));
t('the Sword struck with no power', () => { for (const w of ['draw', 'cut', 'heavy', 'thrust', 'sheath', 'parry', 'tick', 'fly', 'rift', 'seal', 'stop', 'resume']) s.sword(w, NaN); });
t('a whoosh of no strength', () => s.whoosh(NaN));
t('a tap of each power', () => { for (let i = 0; i <= 10; i++) s.tap(i); });
console.log(ok ? 'sound: all ok' : 'sound: FAILED');
process.exit(ok ? 0 : 1);
