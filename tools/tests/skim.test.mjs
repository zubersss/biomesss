import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1'};
const [{skim},shader]=await Promise.all([import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/sim.js')]);
assert(skim);
for(const flags of ['', '?dawn=1&skim=0','?dawn=1&fields=0','?dawn=1&swath=0']) {
  globalThis.location.search=flags;
  assert.equal((await import('../../src/core/mobile.js'+flags+'#skim')).skim,false);
}

for(const code of [shader.GRASS_NEAR,shader.FLOWERS_NEAR,shader.GIANTS_NEAR,shader.FLOWERS,shader.PARTICLES]){
  assert.equal(code.match(/fn flightBrush/g)?.length,1);
  assert(code.includes('flightBrush(q)'));
  assert(code.includes('U.probes[2].w') && code.includes('U.probes[3].zw'));
  const wake=code.slice(code.indexOf('fn flightBrush'),code.indexOf('fn brushedPetals'));
  assert.doesNotMatch(wake,/texture|U\.foot|for\s*\(/);
}
for(const far of shader.GRASS_RING)assert(!far.includes('flightBrush'));
assert.match(shader.GRASS_NEAR,/line=U.probes\[0\].xy-U.cam.xz/);
assert.match(shader.FLOWERS,/tear\+=brushedPetals/);
assert.match(shader.PARTICLES,/w\[11\]\+=bloom\*brushedPetals[^;]+few/);

// The writer and all consumers must agree on the spare probe lanes.
const {readFileSync}=await import('node:fs');
const writer=readFileSync(new URL('../../src/gpu/sim.js',import.meta.url),'utf8');
assert.match(writer,/u\[po\+11\]=pl.flying\?Math.max\(0,1-\(pl.altitude\|\|0\)\/14\)/);
assert.match(writer,/u\[po\+14\]=pl.vx\|\|0;u\[po\+15\]=pl.vz\|\|0/);
