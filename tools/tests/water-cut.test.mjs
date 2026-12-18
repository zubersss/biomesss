// Real water stages on a small closed lake. Use the game's stage bindings,
// tile sleep, impact journal and mobile schedule without a renderer.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root = new URL('../../',import.meta.url);
const browser = await chromium.launch({channel:'chrome', headless:true,
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage();
  await page.route('**/*',route => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'localhost') return route.abort();
    if (u.pathname === '/') return route.fulfill({contentType:'text/html',body:'<title>Shore test</title>'});
    if (!/^\/src\/[\w/-]+\.js$/.test(u.pathname)) return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+u.pathname,root)),contentType:'text/javascript'});
  });
  await page.goto('http://localhost/?dawn=1&v=1232');
  const result = await page.evaluate(async () => {
    const [{Sim},{ImpactTerrain},w,u] = await Promise.all([import('/src/gpu/sim.js'),
      import('/src/world/impact.js'),import('/src/gpu/wgsl/sim.js'),import('/src/gpu/util.js')]);
    const adapter = await navigator.gpu.requestAdapter(), device = await adapter.requestDevice();
    const errors = [];
    device.onuncapturederror = e => errors.push(e.error.message);
    device.pushErrorScope('validation');
    const n = 64, cell = 3, size = n*cell, count = n*n, row = 32*n;
    const layers = new Float32Array(count*4), ground = new Float32Array(count).fill(3);
    const soil = new Float32Array(count*4);
    for (let k=0;k<count;k++) {
      soil[4*k+2] = 1;
      if (k%n>=8 && k%n<24 && (k>>6)>=16 && (k>>6)<48) {
        ground[k] = 0;
        layers[4*k+3] = 2;
      }
    }
    const map = {n,cell,size,layers,soil,ground,cover:new Float32Array(count),meta:{wind:[0,0],airTemp:10,snowLine:1500}};
    const sim = new Sim({device});
    Sim.halfTable = new Float16Array(Uint16Array.from({length:65536},(_,i)=>i).buffer);
    const nw = n/4;
    Object.assign(sim,{n,map,probeRead:[],coverRead:{busy:true},wantSchedule:2,
      coverN:nw,coverWater:new Float32Array(nw*nw),coverWind:new Float32Array(nw*nw*2),
      cover:new Float32Array(nw*nw),fineOrigin:[0,0],finePrev:[0,0],scratch:{},_shiftParticles(){}});
    for (const name of ['G','H','D']) sim.field(name,n,'r32float');
    for (const name of ['V','L','E','F','M','S','wind','grav','K']) sim.field(name,n,'rgba16float');
    sim.tGround = u.texture2D(device,'base',n,n,'r32float',u.USE.still);
    sim.tL0 = u.texture2D(device,'initial layers',n,n,'rgba16float',u.USE.still);
    sim.stills = [{name:'ground',bytes:4,tex:sim.tGround},{name:'L0',bytes:8,tex:sim.tL0}];
    const write = (t,a) => device.queue.writeTexture({texture:t},a,{bytesPerRow:a.byteLength/n},[n,n]);
    write(sim.tGround,ground);
    sim.sLin = device.createSampler({magFilter:'linear',minFilter:'linear'});
    sim.ubo = u.uniformBuffer(device,'sim',w.SIM_FLOATS);
    sim.lU = u.layout(device,'uniforms',[u.L.ubo(0,'c')]);
    sim.bgU = u.bindGroup(device,'uniforms',sim.lU,[sim.ubo]);
    sim.ubo.data.set([1/30,0,cell,n,-100,10,0,0]);
    sim.writeUniforms = () => {
      const a = sim.ubo.data;
      a[w.SIM_REST] = Number(sim.wakeRuns['water depth']===0);
      a[w.SIM_REST+1] = Number(sim.wakeRuns['water flux']===0);
      device.queue.writeBuffer(sim.ubo,0,a);
    };
    sim._declareWater();
    await Promise.all([sim.build(()=>{}),sim._loadBed()]);
    sim.reset();
    const impact = new ImpactTerrain(map,sim);
    const {D,V,H,G,E,L,F} = sim.fields;
    const read = async (texture,half=false) => {
      const bytesPerRow = n*(half?8:4);
      const buffer = device.createBuffer({size:n*bytesPerRow,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      const enc = device.createCommandEncoder();
      enc.copyTextureToBuffer({texture},{buffer,bytesPerRow},[n,n]);
      device.queue.submit([enc.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const a = buffer.getMappedRange().slice(0);
      buffer.unmap(); buffer.destroy();
      return half ? Float32Array.from(new Uint16Array(a),x=>Sim.halfTable[x]) : new Float32Array(a);
    };
    const ticks = n => {
      // One submission per step, as in play, so wake uniforms cannot be
      // replaced by a later frame before the first flux runs.
      for (let j=0;j<n;j++) {
        const enc = device.createCommandEncoder();
        sim.step(enc,{});
        device.queue.submit([enc.finish()]);
      }
    };
    const depth = () => read(D.old(sim.steps,sim.schedule));
    const volume = (a,land) => a.reduce((v,d,k)=>v+(!land||k%n>=24?d*cell*cell:0),0);
    // A flow left over from an earlier slope must not cross the new high bank.
    const momentum = new Uint16Array(count*4);
    momentum[(row+23)*4+1] = u.toHalf(30);
    write(F.tex[0],momentum);
    ticks(13);
    const before = await depth();
    // Set live layers on a dry point to distinguish G and H from the base.
    const edge = row+29+4*n, marks = new Uint16Array(count*4), loose = marks.slice();
    marks[edge*4+1]=u.toHalf(.25); loose[edge*4]=u.toHalf(.5);
    write(E.old(sim.steps,sim.schedule),marks); write(L.old(sim.steps,sim.schedule),loose);
    impact.cut(24.5*cell,32.5*cell,13,1,10*cell,0);
    ticks(1);
    const [early,g0,g1,h0,h1] = await Promise.all([depth(),read(G.tex[0]),read(G.tex[1]),read(H.tex[0]),read(H.tex[1])]);
    ticks(360);
    const [late,draw] = await Promise.all([depth(),read(V.old(sim.steps,sim.schedule),true)]);
    const pit = row+34;
    const out = {before:volume(before),sealed:volume(before,true),after:volume(late),flood:volume(late,true),
      earlyDepth:early[pit],depth:late[pit],renderDepth:draw[pit*4+3],min:Math.min(...late),
      edge:[g0[edge]-ground[edge],g1[edge]-ground[edge],h0[edge]-ground[edge],h1[edge]-ground[edge]],
      bedError:Math.abs(h0[pit]-ground[pit]),errors};
    impact.sync('reset'); sim.reset();
    out.reset = (await read(sim.tGround))[pit];
    // A shift between the cut and its first simulation step must move
    // queued bed edits with the water. Newly entered tiles can be wet.
    impact.cut(24.5*cell,32.5*cell,13,1,10*cell,0);
    const expectedBed = ground[pit];
    for (let j=0;j<n;j++) {
      const i = j*n, end = i+n;
      ground.copyWithin(i,i+8,end); ground.fill(3,end-8,end);
      layers.copyWithin(4*i,4*(i+8),4*end);
      for (let x=end-8;x<end;x++) layers[4*x+3]=1.25;
    }
    map.world = {x0:8*cell,z0:0};
    sim.shift(8*cell,0);
    impact.sync('move');
    ticks(2);
    out.shiftError = Math.abs((await read(H.tex[0]))[pit-8]-expectedBed);
    out.arrivingWater = sim.coverWater[nw-1];
    out.lakeDepth = (await depth())[row+8];
    const err = await device.popErrorScope();
    if (err) errors.push(err.message);
    device.destroy();
    return out;
  });
  console.log(result);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.sealed,0);
  assert.equal(result.earlyDepth,0);
  assert.ok(result.depth>.5 && result.flood>100);
  assert.ok(Math.abs(result.renderDepth-result.depth)<.01);
  assert.ok(result.min>=0);
  assert.ok(result.after<=result.before+.01 && result.after>result.before*.998);
  assert.ok(result.edge.every((v,i)=>Math.abs(v-(i<2?-.25:.25))<1e-5));
  assert.ok(result.bedError<1e-5);
  assert.equal(result.reset,3);
  assert.ok(result.shiftError<1e-5 && result.lakeDepth>1.9);
  assert.equal(result.arrivingWater,1.25);
} finally { await browser.close(); }
