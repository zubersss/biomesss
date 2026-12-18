// Run with node tools/tests/comparisons.test.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenes} from '../../site/compare/captures.js';

const root = new URL('../../site/compare/', import.meta.url);
const read = file => readFileSync(new URL(file, root));
assert.ok(scenes.length >= 12);
assert.equal(new Set(scenes.map(s => s.id)).size, scenes.length);
for (const s of scenes) {
  assert.match(s.id, /^[a-z0-9-]+$/);
  assert.match(s.path, /^\?place=(desert|snow|prairie|jungle)&/);
  assert.equal(new URLSearchParams(s.path).get('dawn'), '1');
  if (s.earlier) {
    const launch = new URLSearchParams(s.path);
    const key = ['eaves','meadowair','surge','sprigs','swarm','dense','carry','smoothclouds','classicclouds'].find(flag=>launch.has(flag));
    if(key){
      assert.equal(launch.get(key), '1');
      launch.set(key,'0');
    }else{
      assert.ok(['1220','1221','1222'].includes(launch.get('v')));
      launch.set('v',String(Number(launch.get('v'))-1));
    }
    assert.equal(s.earlier.path, '?' + launch.toString(), 'Same view for both settings');
    assert.ok(s.earlier.action);
    if (s.earlier.shot) {
      const previous = scenes.find(o => o.id+'-b' === s.earlier.shot);
      assert.ok(previous && previous.path === s.earlier.path.replace('smoothclouds=0','classicclouds=1'));
    }
  }
  const frames = [s.earlier?.shot || s.id+'-a',s.id+'-b'].map(name => read('shots/'+name+'.webp'));
  assert.ok(!frames[0].equals(frames[1]), 'identical images for '+s.id);
  for (const b of frames) {
    assert.equal(b.readUInt32LE(4)+8, b.length);
    assert.equal(b.toString('ascii',8,16),'WEBPVP8L');
    const size = b.readUInt32LE(21);
    assert.equal((size & 16383) + 1, s.w);
    assert.equal(((size >>> 14) & 16383) + 1, s.h);
  }
}

for (const path of ['index.html','motion/index.html']) {
  const html = read(path).toString();
  assert.doesNotMatch(html, /file:|data:image|DATAJSON|localhost/i);
  for (const [,name] of html.matchAll(/(?:src|href)="([^"]+\.(?:css|js))"/g)) {
    assert.ok(readFileSync(new URL(name, new URL(path,root))).length);
  }
}
const powers = [...read('motion/index.html').toString().matchAll(/data-key="([a-z]+)"/g)].map(m=>m[1]);
assert.deepEqual(powers,['vortex','centre','whirl','gather','up','down','stream']);
const benchLinks=[...read('motion/index.html').toString().matchAll(/href="([^"]+grainwork=[01])"/g)]
  .map(m=>new URL(m[1].replaceAll('&amp;','&'),'https://example.test/physics/compare/motion/'));
assert.equal(benchLinks.length,4);
for(const [i,place] of ['prairie','desert'].entries()){
  const [a,b]=benchLinks.slice(i*2,i*2+2);
  assert.equal(a.pathname,'/physics/');
  assert.equal(a.searchParams.get('place'),place);
  assert.equal(a.searchParams.get('bench'),'flow');
  assert.equal(a.searchParams.get('throws'),'1');
  assert.equal(a.searchParams.get('grainwork'),'0');
  a.searchParams.set('grainwork','1');
  assert.equal(a.href,b.href);
}
for (const power of powers) {
  const [a,b] = ['before','after'].map(v=>read('motion/tracks-'+power+'-'+v+'.bin'));
  for (const track of [a,b]) {
    assert.equal(track.length, 90*384*3*2);
    for (let f=0;f<90;f++) {
      let visible = 0;
      for (let i=0;i<384;i++) if (track.readInt16LE((f*384+i)*6) !== -32768) visible++;
      assert.ok(visible > 0, power+' has no particles at frame '+f);
    }
  }
  assert.ok(!a.equals(b), 'identical replays for '+power);
  if(power==='centre'||power==='vortex'){
    const turn=buf=>{
      const step=384*3*2;
      let error=0;
      for(let i=step*2;i<step*72;i+=2)
        error+=Math.abs(buf.readInt16LE(i)-2*buf.readInt16LE(i-step)+buf.readInt16LE(i-2*step));
      return error;
    };
    assert.ok(turn(b)<turn(a)*.7, 'abrupt changes of velocity in '+power);
  }
  assert.ok(!a.subarray(0,2304).equals(a.subarray(-2304)), 'no movement for '+power);
}
console.log('Verified', scenes.length,'capture pairs and',powers.length,'paired replays');
