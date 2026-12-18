import {test} from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?dawn=1&fusion=1'};
const {Arcana,DELAY,FORK,SPRAY,ordinaryInput}=await import('../../src/game/arcana.js');
const {Encounters}=await import('../../src/game/encounters.js');
const {Player}=await import('../../src/game/player.js');
const {Powers}=await import('../../src/game/powers.js');
const {SPELLS}=await import('../../src/ui/spellbook.js');
const {QUADS}=await import('../../src/gpu/wgsl/arcana.js');
const map={cell:3,size:3072,solidAt:()=>2,inside:()=>true};

function world(){
  const p=new Player(),pw=new Powers(new Float32Array(96)),en=new Encounters(),a=new Arcana(en);
  p.place(600,2,600);pw.setMap(map);
  const cam={x:600,y:3.55,z:604,dx:0,dy:0,dz:-1,yaw:0,_d:4,aim:{x:600,y:2,z:582,dist:22,hit:true}};
  const pad={down:false,pressed:false,released:false,heldMs:0},input={spell:'',area:1,sel:3,cast:pad};
  const hits=[];
  a.groundImpact=(...args)=>hits.push(args);
  function tick(n=1){
    while(n-->0){
      pw.update(1/30,ordinaryInput(input),p,cam.aim,0,map.size,cam);
      a.update(1/30,input,p,cam,map,pw,null,null);
      pad.pressed=pad.released=false;
      let quads=0;
      for(let i=0;i<a.count;i++){
        const f=a.effects[i];
        assert.ok([f.x,f.y,f.z,f.dx,f.dy,f.dz,f.r,f.alpha].every(Number.isFinite));
        quads+=QUADS[f.type];
      }
      assert.ok(quads<=512);
    }
  }
  function cast(spell,n){
    input.spell=spell;pad.down=pad.pressed=true;tick(n);
    pad.down=false;pad.released=true;tick();
  }
  return {en,p,pw,a,cam,pad,input,tick,cast,hits};
}

test('The original nine slots remain unchanged and every third Lance bores the ground',()=>{
  const {a,cam,cast,tick}=world();
  assert.deepEqual(SPELLS.map(s=>s.key).sort(),Object.keys(DELAY).sort());
  assert.equal(SPELLS.length,9);
  const holes=[];a.bore=(...args)=>holes.push(args);
  cam.aim.z=594;cam.aim.dist=10;
  cast('lance',30);
  assert.equal(holes.length,1);
  assert.deepEqual(holes[0].slice(3),[0,0,-1,8,1]);
  tick(25);cast('lance',2);
  assert.equal(holes.length,1);
});

test('Skystrike relays through water to a distant guardian once after a window shift',()=>{
  const {a,p,pw,en,hits,tick}=world();
  en.start('prairie',0,p,map);
  pw.waterAt=(x,z)=>z<601&&z>596?2:0;
  a._impact(p,pw,map,null,600,2,616,12,1,true,false);
  const hp=en.boss.hp;
  a._relay(.16,pw,map);
  assert.equal(en.boss.hp,hp);
  assert.equal(hits.length,2);
  a.shift(12,9);
  assert.equal(a.relay.x,hits[1][0]-12);
  a._relay(.18,pw,map);
  assert.ok(en.boss.hp<hp);
  assert.equal(hits.length,3);
  assert.equal(a.relay.hops,0);
  assert.ok(a.trails.slice(0,a.trailCount).some(f=>f.type===FORK));
  tick(40);
  assert.equal(hits.length,3);
});

test('Water quenches Sunfall while retaining pressure and the splash',()=>{
  const {p,pw,a,hits}=world();
  pw.waterAt=()=>3;
  a._impact(p,pw,map,null,600,2,562,8,1,false,false);
  assert.equal(hits[0][5],'sun');
  assert.ok(a.trails.slice(0,a.trailCount).some(f=>f.type===SPRAY));
  assert.ok(pw.pulses.some(q=>q.t>0&&q.args[3]===15));
  assert.ok(!pw.pulses.some(q=>q.t>0&&q.args[3]===2));
  assert.equal(a.spill(map),null);
});

test('Perfect Guard has a shorter cooldown, with no player injury or crater',()=>{
  const {a,en,p,tick,hits}=world();
  en.start('prairie',0,p,map);
  for(let f=0;f<180&&en.boss.action!=='attack';f++)tick();
  a.quick=true;
  for(let f=0;f<12&&!en.parry;f++)tick();
  assert.ok(en.parry);
  assert.ok(a.cool.guard<=1.7&&a.cool.guard>0);
  assert.equal(en.playerHp,100);
  assert.equal(hits.length,0);
});
