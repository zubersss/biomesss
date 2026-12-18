import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?bench=all&dawn=1&v=1231'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Android',maxTouchPoints:5}});
const [{PhoneSuite},{Benchmark},{flowScript},{Powers,benchArea},{Arcana,STAR},{Encounters},flags]=await Promise.all([
  import('../../src/game/phone-suite.js'),import('../../src/core/bench.js'),import('../../src/game/benchscript.js'),
  import('../../src/game/powers.js'),import('../../src/game/arcana.js'),import('../../src/game/encounters.js'),
  import('../../src/core/mobile.js')]);

test('Both FLOW routes keep their original casts and the suite adds flight and destruction',()=>{
  const s=new PhoneSuite();
  assert.deepEqual(s.plan.map(e=>e.place),['prairie','prairie','desert']);
  assert.equal(s.total,199);
  assert.deepEqual(s.plan[0].script.filter(x=>x.hover).map(x=>x.hover),[200,300,400,7]);
  assert(s.plan[1].script.at(-1).name.includes('Destruction'));
  for(const leg of [s.plan[0],s.plan[2]]){
    assert.deepEqual(leg.script.slice(0,leg.flowSegments),flowScript(leg.place,true,true));
  }
  assert(flags.meadowReach && flags.lightPower && flags.grainContact && flags.skyRelief);
});

function exercise(index,fps){
  const s=new PhoneSuite();s.index=index;
  const leg=s.leg, map={size:3072,cell:3,solidAt:()=>0,inside:()=>true,meta:{id:leg.place}};
  const powers=new Powers(new Float32Array(96));powers.setMap(map);
  const p={x:1536,y:7,z:1560,flying:true,altitude:7,onGround:false};
  const c={x:1536,y:10,z:1565,dx:0,dy:-.5,dz:-.86,yaw:0,pitch:.55,sens:.0052};
  const b=new Benchmark(leg.script,{teleport(){},mark(){},info:()=>({build:'1231',target:1000/30,refresh:1000/60,lines:[]})});
  b.driver.areaOf=benchArea;
  s.begin(b);b.start();b.segIndex=leg.close-1;b._next();
  const dt=1/fps;let size=0,drift=false,age=0;
  const target={x:1536,y:0,z:1545,hit:true};
  while(b.running){
    age+=dt;
    const pad=b.frame(dt,1000*age,p,c);if(!pad)break;
    powers.update(dt,pad,p,target,0,map.size,c);
    s.observe(b,p,powers);pad.take();
    if(powers.b[3]===4)size=Math.max(size,powers.b[2]);
    if(s.regrip && powers.particleBall.data[6]===2)drift=true;
    assert(age<23);
  }
  assert.equal(s.pulls,2);assert.equal(s.throws,1);
  assert(s.travel&&s.regrip&&drift);
  assert.equal(size,50);
}
test('Both maps perform short pulls, a full throw, recapture, drift and moving Whirl',()=>{
  for(const index of [0,2])for(const fps of [15,30])exercise(index,fps);
});

test('Spell illumination uses the existing visibility grid',()=>{
  const a=new Arcana(new Encounters()),map={solidAt:()=>0};
  assert.equal(a.spill(map),null);
  a._show(STAR,100,10,100,4,0);
  const light=a.spill(map);
  assert(light.power>0 && light.radius>25 && light.visibility[0]>0);
  assert.equal(light.x,100);
  a.reset();assert.equal(a.spill(map),null);
});
