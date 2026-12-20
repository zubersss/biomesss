import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { setImmediate } from 'node:timers/promises';
import { PackCache } from '../../src/gpu/pack-cache.js';
import { preloadCloudPack } from '../../src/gpu/cloudnoise.js';
import { preloadAAAPacks, loadAAAPacks } from '../../src/gpu/aaapacks.js';

test('simultaneous reads share the download and decode, then recover from compressed bytes', async t => {
  const raw = new Uint8Array(4096).fill(13), zipped = gzipSync(raw);
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(zipped));
  const cache = new PackCache();
  const [a,b] = await Promise.all([cache.read('sky'),cache.read('sky')]);
  assert.equal(a,b);
  assert.deepEqual(a,raw);
  const entry = cache.entries.get('sky');
  assert.equal(entry.value,undefined);
  assert.equal(entry.source.length,zipped.length);
  // Simulate memory pressure without nondeterministic GC timing.
  entry.weak = { deref: () => undefined };
  a[1]=0;
  assert.deepEqual(await cache.read('sky'),raw);
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(cache.pending.size,0);
});

test('failed requests release the pending slot and decoding accepts already inflated bodies', async t => {
  let calls=0;
  t.mock.method(globalThis,'fetch', () => {
    if (++calls===1) throw new TypeError('offline');
    return new Response(new Uint8Array([7,8,9]));
  });
  const cache = new PackCache();
  await assert.rejects(cache.read('pack'),/offline/);
  assert.deepEqual([...await cache.read('pack')],[7,8,9]);
  assert.equal(calls,2);
});

test('invalid cloud pack falls back once and delta expansion does not run twice', async t => {
  const raw = new Uint8Array(64 + 32 + 4 + 4 + 8);
  new Uint32Array(raw.buffer).set([0x4C434D42,2,8,2,1,1,1,1,1]);
  raw.fill(1,64,96);
  const requests=[];
  t.mock.method(globalThis,'fetch',async url => {
    requests.push(url);
    return new Response(url.includes('v4') ? new Uint8Array(12) : gzipSync(raw));
  });
  const [a,b] = await Promise.all([preloadCloudPack(),preloadCloudPack()]);
  assert.equal(a,b);
  assert.equal(a.shapeData[31],8);
  assert.equal((await preloadCloudPack()).shapeData[31],8);
  assert.equal(requests.length,2);
});

test('art uploads while water waits and the menu, play and two loaders share ground requests', async t => {
  const pending = Promise.withResolvers();
  const requests = new Map(), labels = new Set();
  const art = new Uint8Array(79);
  new Uint32Array(art.buffer,0,19).set([0x41574D42,1,0,64,1]);
  new Uint32Array(art.buffer,64,3).fill(1);
  t.mock.method(globalThis,'fetch',async url => {
    requests.set(url,(requests.get(url)||0)+1);
    if (url.includes('waterpack')) await pending.promise;
    if (url.includes('worldart')) return {ok:true,arrayBuffer:async()=>art.buffer};
    return {ok:false,status:404};
  });
  globalThis.GPUTextureUsage={TEXTURE_BINDING:4,COPY_DST:2};
  globalThis.GPUBufferUsage={STORAGE:128,COPY_DST:8};
  globalThis.OffscreenCanvas=class {
    getContext(){return {drawImage(){},getImageData(){return {data:new Uint8ClampedArray(64*64*4)};}};}
  };
  globalThis.createImageBitmap=async()=>({close(){}});
  const device={
    createTexture({label}){return {label,createView(){return {};},destroy(){}};},
    createBuffer(){return {destroy(){}};},
    queue:{writeTexture({texture}){labels.add(texture.label);},writeBuffer(){}},
  };
  preloadAAAPacks(null);
  preloadAAAPacks('prairie');
  const loads=Promise.all([loadAAAPacks(device,'prairie'),loadAAAPacks(device,'prairie')]);
  try {
    await setImmediate();
    assert(labels.has('aaa worldart albedo+rough 2d-array'));
    assert.equal(requests.get('./assets/aaa/pbrpack_v4.bin'),1);
    assert.equal(requests.get('./assets/aaa/worldart_v1.bin'),1);
    assert.equal(requests.get('./assets/aaa/waterpack_v1.bin.gz'),1);
  } finally {
    pending.resolve();
    for (const aaa of await loads) {
      assert(aaa.hasArt && !aaa.hasWater);
      aaa.destroy();
    }
  }
});
