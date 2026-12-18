import test from 'node:test';
import assert from 'node:assert/strict';
import {ImpactTerrain} from '../../src/world/impact.js';
import {sweepMass} from '../../src/game/mass-flight.js';

function ridge(){
  const n=64,c=3,ground=new Float32Array(n*n);
  for(let z=0;z<n;z++)for(let x=18;x<=22;x++)ground[z*n+x]=12;
  const map={n,cell:c,size:n*c,meta:{id:'prairie'},ground,world:{x0:384,z0:0},
    solidAt:(x,z)=>ground[Math.floor(z/c)*n+Math.floor(x/c)],
    soil:new Float32Array(n*n*4),bloomKind:new Uint8Array(n*n).fill(3),
    tall:new Uint8Array(n*n).fill(113),damp:new Uint8Array(n*n).fill(12)};
  const marks=[];
  const sim={tKind:{},tGround:{},wake(){},device:{queue:{
    writeTexture({texture},d,layout,[w,h]){
      if(texture===sim.tKind)marks.push(d.slice(0,4*w*h));
    }
  }}};
  const land=new ImpactTerrain(map,sim);
  return {map,land,s:land.strata,marks};
}

test('A horizontal Star Lance opens a crossing under intact rock and water can use the lower bed',()=>{
  const {map,land,s,marks}=ridge();
  assert.ok(land.cut(46.5,61.5,8,1,30,0,0,0));
  assert.ok(s.visible.length>0&&s.visible.length<=48);
  assert.ok(map.solidAt(61,61)<-2);
  assert.ok(s.floor(61,61,0,-3)<0);
  assert.equal(s.floor(61,61,15,-3),12);
  assert.ok(s.block(61,7,61));assert.ok(!s.block(61,-1,61));
  const p={x:61,z:61,y:5,vy:14};
  s.ceiling(p,-2);
  assert.ok(p.y<0&&p.vy===0);
  const q={map,_height:map.solidAt,waterAt:()=>0,strata:s},out={};
  assert.equal(sweepMass(q,null,null,null,61,18,61,0,-16,0,.6,out),'roof');
  assert.ok(Math.abs(out.y-12.6)<.4);
  assert.equal(sweepMass(q,null,null,null,61,18,61,0,-20,0,.25,out),'roof');
  assert.ok(Math.abs(out.y-12.25)<.02);
  assert.ok(s.breakAt(61,12,61,5)>0);
  assert.equal(s.floor(61,61,15,-3),-3);
  assert.ok(marks[0].some((v,i)=>i%4===3&&v===255));
  for(let i=0;i<marks[0].length;i+=4)assert.deepEqual([...marks[0].slice(i,i+3)],[3,113,12]);
  land.sync('reset');
  assert.equal(map.solidAt(61,61),12);
  assert.equal(s.cells.size,0);
  assert.ok(marks.at(-1).every((v,i)=>i%4!==3||!v));
});

test('Second layer follows absolute coordinates through a change of window',()=>{
  const {map,land,s}=ridge();
  land.cut(46.5,61.5,8,1,30,0,0);
  const count=s.cells.size;assert.ok(count);
  map.world.x0+=384;map.ground.fill(0);land.sync();
  assert.equal(s.visible.length,0);
  map.world.x0-=384;land.sync();
  assert.equal(s.visible.length,count);assert.equal(s.floor(61,61,13,0),12);
});

test('Surface blast on flat ground is an open crater, with no floating ceiling',()=>{
  const {land,s}=ridge();
  land.cut(31,61,9,1);assert.equal(s.cells.size,0);
  land.cut(31,61,8,1,0,30,0);assert.equal(s.cells.size,0);
});

test('Shallow rolling terrain loses the turf instead of leaving a hovering platform',()=>{
  const {land,s,map}=ridge();
  for(let i=0;i<map.ground.length;i++)map.ground[i]=Math.min(2.7,map.ground[i]);
  land.cut(46.5,61.5,8,1,30,0,0);
  assert.equal(s.visible.length,0);
});
