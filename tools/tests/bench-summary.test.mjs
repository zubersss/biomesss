import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Benchmark } from '../../src/core/bench.js';
import { flowScript } from '../../src/game/benchscript.js';
import { summarizeLeg, suiteReport } from '../../src/core/bench-summary.js';

function fixture(map='prairie',timed=true){
  const script=flowScript(map,true,true);
  const hooks={
    timerNames:timed?['sim: sand and snow','pass: picture','pass: clouds','sim: particles']:[],
    mark(){},teleport(){},levels:()=>[0,2],
    info:()=>({build:'1230 (abcdef0)',target:33.4,refresh:16.7,ref:.5,unitRef:.1,cap:11,
      lines:[
        'gpu: qualcomm adreno-7xx; WebGPU; picture format rg11b10ufloat; canvas 1235x576; page 823x384 css, dpr 3.75',
        'screen: full screen, safe area 0 0 0 0, GPU stopwatch '+(timed?'yes':'no'),
        'ua: Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
        'Particle pipeline · basic',
        'Flow finish · 324 m · 1012×472 scene · twilight 0.00',
        'Peak carried · 48125 simulated · peak primary cards drawn 7523 (all effects)',
        'Independent grains · limit 500000 · peak live 481200 · peak under force 446208 · current 512 · 4 banks · 102400 points max · 30 s drift',
        'Grain shaders · shared Whirl heights 0 · skip transparent points 0 · grainflow=1 graincontact=1',
        'unrelated extra telemetry'
      ],
      quality:'resolution=2 particles=0 simulation=2 clouds=3 plants=2 far=3 sword=0 portals=0'})
  };
  const b=new Benchmark(script,hooks);
  b.start();
  const events={near:()=>[]};
  for(let i=0;i<10;i++)b.record(100,60,.8,events,i);
  for(let s=0;s<script.length;s++){
    b.segIndex=s;
    for(let i=0;i<60;i++)b.record(s===2&&i<5?66.7:i===30?42:33.3,5,.5,events,i);
  }
  // Simulate late, out-of-order timer deliveries. A missing last result
  // and a 90 ms queue completion must not inflate measured GPU work.
  for(let i=b.n-2;i>=0;i--){
    b.gpuDone(i,90);
    if(timed){
      const sand=i%4===0?8:0,picture=b.seg[i]===2?17:11;
      b.gpuTimes(i,[sand,picture,3,.25],sand+picture+3.25);
    }
  }
  b._next();
  return b;
}

test('One serializable snapshot per map preserves cadence, GPU diagnostics and particle peaks',()=>{
  const b=fixture();
  const leg=JSON.parse(JSON.stringify(summarizeLeg(b,'Prairie','Combat · 2 parries')));
  assert.equal(b.running,false);
  assert.equal(leg.frames,420);
  assert.equal(leg.late,12);
  assert.equal(leg.hitches,5);
  assert.equal(leg.gpuSamples,419);
  assert.ok(leg.gpu95<30);
  assert.equal(leg.mp,.5);
  assert.equal(leg.particles,'100/0/0');
  assert.equal(leg.simulation,'0/0/100');
  const gather=leg.rows[2];
  assert.equal(gather.name,'Gather and release');
  assert.equal(gather.frames,60);
  assert.equal(gather.late,6);
  assert.equal(gather.hitches,5);
  assert.equal(gather.p95.toFixed(1),'66.7');
  assert.deepEqual(gather.costs,[.25,2,3,17]);
  assert.equal(gather.gpu,22.25);
  assert.match(b.report(),/Gather and release \| 0.25 \| - \| 2.00 \| 3.00 \| 17.00/);
  b.start();
  const text=suiteReport([leg,summarizeLeg(fixture('desert'),'Dunes'),summarizeLeg(fixture('snow'),'Combat')]);
  assert.ok(text.length<6000,'three full maps should fit one short paste');
  assert.match(text,/COMPLETE · 3 runs · 1260 frames/);
  assert.match(text,/build 1230 \(abcdef0\)/);
  assert.equal(text.match(/adreno-7xx/g).length,1);
  assert.match(text,/peak live 481200 · peak under force 446208/);
  assert.match(text,/peak primary cards drawn 7523/);
  assert.equal(text.match(/Throw past camera/g).length,3);
  assert.match(text,/Combat · 2 parries/);
  assert.doesNotMatch(text,/unrelated|NaN|undefined|Infinity/);
});

test('Missing timestamps are distinct from zero GPU work',()=>{
  const b=fixture('desert',false);
  const leg=summarizeLeg(b,'Dunes');
  assert.equal(leg.gpu,null);
  assert.equal(leg.gpuSamples,0);
  assert.ok(leg.rows.every(r=>r.costs.every(x=>x===null)));
  const text=suiteReport([leg]);
  assert.match(text,/GPU mean\/p95 -\/- ms \(0 samples\)/);
  assert.match(text,/Dunes/);
  assert.doesNotMatch(text,/NaN|Infinity|undefined/);
});

test('Interrupted leg, skipped stages and map load failure preserve earlier data',()=>{
  const good=summarizeLeg(fixture(),'Prairie');
  const b=fixture('desert');
  b.n=124;
  b.running=true;
  b.errors.push('the page was hidden during the run','graphics validation\nfailed');
  const leg=summarizeLeg(b,'Dunes');
  const text=suiteReport([good,leg],'Battle failed to load');
  assert.match(text,/PARTIAL \/ INTERRUPTED/);
  assert.match(text,/Battle failed to load/);
  assert.match(text,/Prairie · /);
  assert.match(text,/Dunes \(partial\)/);
  assert.match(text,/Gather and release \| no samples/);
  assert.match(text,/graphics validation failed/);
  assert.match(suiteReport([good],'Second map interrupted'),/PARTIAL/);
  const empty=suiteReport([],'No graphics device');
  assert.match(empty,/PARTIAL/);
  assert.match(empty,/No graphics device/);
  assert.doesNotMatch(empty,/NaN|Infinity|undefined/);
});
