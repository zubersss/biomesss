// Verify the one-minute phone route through the same thumbs, power
// recognition and flight controller used by the running game.
import assert from 'node:assert/strict';
import {flowScript,FlightPilot} from '../../src/game/benchscript.js';
import {BenchDriver} from '../../src/core/bench.js';
import {Powers,benchArea} from '../../src/game/powers.js';
import {Player} from '../../src/game/player.js';
import {FollowCamera} from '../../src/game/camera.js';

assert.equal(flowScript('snow',false)[0].casts.length,0);
for(const name of ['jungle','snow','prairie','desert']){
  const route=flowScript(name,true),d=new BenchDriver(),p=new Player(),c=new FollowCamera();
  const {at,yaw}=route[0];
  assert.equal(route.reduce((n,a)=>n+a.dur,0),60);
  d.areaOf=benchArea;
  const b=new Float32Array(96),powers=new Powers(b);
  const dt=1/30,heightAt=()=>3;
  const env={solid:3,water:0,ice:0,windX:0,windZ:0,gravity:1,pullX:0,pullY:0,pullZ:0,
    slopeX:0,slopeZ:0,flowX:0,flowZ:0,shockX:0,shockZ:0,heightAt,top:1400};
  p.place(at[0],3,at[1],yaw);c.yaw=yaw;c.snap(p);
  const aim={x:p.x+20*Math.sin(yaw),z:p.z-20*Math.cos(yaw),y:3,hit:true};
  const forms=new Set(),jobs=[];
  let clock=0,air=0,shine=0;
  for(const scene of route){
    const pilot=scene.fly&&new FlightPilot(scene);
    d.begin(scene);
    for(let k=0;k<scene.dur*30;k++){
      d.update(k*dt,dt,p,c,clock*1000);
      if(pilot){
        pilot.drive(k*dt,dt,d,p,c);
        if(pilot.holding)air+=dt;
      }
      if(d.cast.pressed)jobs.push(d.sel);
      powers.update(dt,d,p,aim,c.yaw,3072);
      forms.add(powers.form);
      shine=Math.max(shine,powers.light.power);
      p.update(dt,d,c.yaw,env,c.pitch);
      c.update(dt,d.lookDX,d.lookDY,p,16/7,heightAt);
      d.take();d.flyPressed=false;clock+=dt;
    }
    assert.ok(!d.cast.down);
  }
  console.log(name,[...forms],p.altitude,air,shine);
  assert.deepEqual(jobs,[11,0,3,3,3,0,5]);
  for(const move of ['Whirl','Gather','Lift','Crush','Wind'])assert.ok(forms.has(move),move);
  assert.ok(shine>0 && air>1 && p.altitude>285 && c.pitch>.5);
}
