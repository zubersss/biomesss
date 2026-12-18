// Exercise the mixer without output, network I/O or browser automation.
import assert from 'node:assert/strict';
import { Sound } from '../../src/audio/sound.js';
import { BOSSES } from '../../src/game/encounters.js';

const store = new Map();
globalThis.localStorage = { setItem:(k,v)=>store.set(k,v), getItem:k=>store.get(k) };
globalThis.location = { search:'?aaa=0' };
function param() {
  const p = {value:0, ramp:[], cancelScheduledValues() {}};
  p.setValueAtTime = p.linearRampToValueAtTime = p.exponentialRampToValueAtTime =
    p.setTargetAtTime = (value, t) => {
      assert.ok(Number.isFinite(t) && Number.isFinite(value));
      p.value=value; p.ramp.push(value);
    };
  return p;
}
let count=0;
function node(extra={}) {
  count++;
  return {connect(to){this.to=to;}, start(){}, ...extra};
}
class Context {
  state='running'; currentTime=0; sampleRate=12000;
  createDynamicsCompressor(){return node({threshold:param(),ratio:param(),attack:param(),release:param()});}
  createGain(){return node({gain:param()});}
  createConvolver(){return node();}
  createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)};}
  createBufferSource(){return node({playbackRate:param()});}
  createBiquadFilter(){return node({frequency:param(),Q:param()});}
  createOscillator(){return node({frequency:param()});}
  createStereoPanner(){return node({pan:param()});}
  suspend(){this.state='suspended';}
  resume(){this.state='running';}
}
globalThis.window = {AudioContext:Context};
const s=new Sound();
assert.deepEqual(s.mix,{nature:1,spells:1,monsters:1});
s.setMix('nature',0.4);
s.start();
const built=count;
assert.equal(s.bus.nature.gain.value,0.4);
assert.equal(s.v.wind.g.to,s.bus.nature);
assert.equal(s.v.body.g.to.to,s.bus.monsters);
assert.equal(s.v.swell.g.to.to,s.bus.spells);
assert.equal(s.bus.monsters.to,s.bus.spells.to);
assert.equal(s.bus.spells.to,s.bus.nature.to);
for (const k of ['guard','door','loop','shear','sun','bolt','lance','wave','keep','impact','shatter','parry']) {
  const old=s.v.swell.pan.ramp.length;
  s.spell(k,1,-0.25);
  assert.equal(s.v.swell.pan.ramp.length,old+1,k);
  assert.equal(s.v.edge.pan.value,-0.25);
}
const player={x:0,y:0,z:0},camera={yaw:0};
for (const spec of Object.values(BOSSES).flat()) {
  const e={status:'fight',boss:{...spec,x:10,y:0,z:0,action:'windup',hp:100}};
  const calls=s.v.body.pan.ramp.length;
  for(let i=0;i<30;i++) s.encounter(e,player,camera);
  assert.equal(s.v.body.pan.ramp.length,calls+1,spec.name);
  assert.equal(s.v.body.pan.value,1);
  const peak=s.v.body.g.gain.ramp.at(-3);
  e.boss={...e.boss,x:-55};
  s.encounter(e,player,camera);
  assert.equal(s.v.body.pan.value,-1);
  assert.ok(s.v.body.g.gain.ramp.at(-3)<peak);
}
assert.equal(count,built,'fixed voice graph throughout');
s.setMix('spells',-1);
s.setMix('monsters',2);
s.setMix('nature',NaN);
assert.deepEqual(new Sound().mix,{nature:0.4,spells:0,monsters:1});
const before=s.v.edge.pan.ramp.length;
s.spell('wave');
s.setMix('spells',1);
s.pause(true);
s.setEnabled(false); s.setEnabled(true);
assert.equal(s.ctx.state,'suspended');
s.spell('door');
s.pause(false);
s.spell('impact',NaN);
s.spell('impact',1,Infinity);
assert.equal(s.v.edge.pan.ramp.length,before);
s.spell('wave');
assert.equal(s.v.edge.pan.ramp.length,before+1);
console.log('12 creature calls, 12 spell effects, attenuation, mixer routing, persistence and pause passed.');
