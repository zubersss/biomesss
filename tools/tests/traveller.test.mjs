// The same unpacked bytes and joint palette used in the game. No browser required.
// Pack v1 (the supplied 24-joint rig, the old one-pose gestures) and pack v2 (two joints on every digit, the casts of
// game/gestures.js, the sword hand closed on the hilt).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, PALETTE_OFFSET, TRAVELLER_FLOATS, MAX_JOINTS, ARM_SLEW } from '../../src/game/traveller.js';
import { SHAPES, GRIP, RELAXED } from '../../src/game/hands.js';
import { figTip } from '../../src/gpu/figure.js';
import { ABILITIES } from '../../src/game/powers.js';
import { RECOIL, momentumOf } from '../../src/game/held.js';
import { TRAVELLER } from '../../src/gpu/wgsl/traveller.js';

assert.ok(TRAVELLER.includes(`bone : array<mat4x4f,${MAX_JOINTS}>`), 'the shader palette holds every joint');
const read = name => gunzipSync(readFileSync(new URL('../../site/assets/hero/' + name, import.meta.url)));
const packed = {};
for (const [name, version, joints] of [['traveller-v1.bin.gz', 1, 24], ['traveller-v4.bin.gz', 2, 44]]) {
  const bin = read(name);
  const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
  packed[version] = { bin, meta };
  assert.equal(meta.version, version);
  assert.deepEqual(Object.keys(meta.clips), ['Idle','Walk','Run','Sprint','Jump','Landing']);
  assert.equal(meta.parents.length, joints);
  assert.equal(meta.lod.length, 3);
  meta.parents.forEach((p, b) => assert.ok(p < b));
  let previous = 30000, onFingers = 0;
  for (const m of meta.lod) {
    assert.ok(m.indices % 3 === 0 && m.indices/3 < previous);
    previous = m.indices / 3;
    for (let i = 0; i < m.indices; i++)
      assert.ok(bin.readUInt16LE(4096 + m.i + i*2) < m.vertices);
    // Stray edges crossing an atlas boundary put purple streaks on the light cloth.
    if(m !== meta.lod[2]) {
      let area = 0;
      const uv = (n,axis) => bin.readUInt16LE(4096+m.v+32*bin.readUInt16LE(4096+m.i+2*n)+20+2*axis)/65535;
      for(let i=0;i<m.indices;i+=3) {
        const x=uv(i,0), y=uv(i,1), ax=uv(i+1,0)-x, ay=uv(i+1,1)-y;
        const bx=uv(i+2,0)-x, by=uv(i+2,1)-y;
        area+=Math.abs(ax*by-ay*bx)*.5;
      }
      assert.ok(area>.51 && area<.65, 'UV area '+area);
    }
    for (let i = 0; i < m.vertices; i++) {
      const at = 4096 + m.v + i*32;
      let total = 0;
      for (let k = 0; k < 4; k++) {
        assert.ok(bin[at+24+k] < joints);
        total += bin[at+28+k];
        if (bin[at+24+k] >= 24 && bin[at+28+k]) onFingers++;
      }
      assert.ok(Math.abs(total - 255) <= 2);
    }
  }
  if (version === 2) {
    // every digit is skinned in the near meshes (the far one has a few dozen vertices per hand); v2 is v1 with only the weights and the header changed
    assert.ok(onFingers > 1000, 'finger weights ' + onFingers);
    for (let j = 24; j < 44; j++) assert.ok(meta.lod.slice(0, 2).every(m => { for (let i = 0; i < m.vertices; i++) for (let k = 0; k < 4; k++) if (bin[4096+m.v+32*i+24+k] === j && bin[4096+m.v+32*i+28+k] > 20) return true; return false; }), 'joint ' + meta.names[j]);
    const v1 = packed[1].bin;
    assert.equal(bin.length, v1.length);
    for (const m of meta.lod) for (let i = 0; i < m.vertices; i++) {
      const at = 4096 + m.v + i*32;
      assert.ok(bin.subarray(at, at+24).equals(v1.subarray(at, at+24)));
    }
    // (the surface map as v1's; the albedo too but for the robe's lifted blotches, tools/inpaint-robe.py: under 15 %)
    assert.ok(bin.subarray(4096 + meta.textures[1].offset).equals(v1.subarray(4096 + meta.textures[1].offset)));
    { const t = meta.textures[0], at = 4096 + t.offset, n = t.size * t.size; let changed = 0;
      for (let i = 0; i < n; i++) if (bin[at+4*i] !== v1[at+4*i] || bin[at+4*i+1] !== v1[at+4*i+1] || bin[at+4*i+2] !== v1[at+4*i+2]) changed++;
      assert.ok(changed > 0 && changed < .15 * n, 'albedo texels changed ' + (changed / n * 100).toFixed(2) + ' %'); }
    assert.equal(meta.digits.length, 10); assert.equal(meta.clipJoints, 24); assert.equal(meta.grips.length, 2);
  }
  for (const m of meta.textures) {
    let end = 4096 + m.offset;
    for (let i = 0; i < m.levels; i++) end += (m.size >> i) ** 2 * 4;
    assert.ok(end <= bin.length);
  }
}

function rig(version, gestures) {
  const { bin, meta } = packed[version];
  const motion = new TravellerMotion(meta, bin.buffer, bin.byteOffset+4096, { gestures });
  const pl = { x:10, y:4, z:200, yaw:0, speed:0, onGround:true, flying:false, flyBlend:0, vy:0 };
  const cam = { yaw:0, pitch:0 };
  const world = { castKind:-1, castTap:-1, castCharge:0, castLetGo:-1, castAim:new Float64Array([12, 4, 190]) };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const j = motion.joints, rest = motion.bind;
  const len = (p,a,b) => Math.hypot(p[a]-p[b], p[a+1]-p[b+1], p[a+2]-p[b+2]);
  function frames(n, dt = 1/30) {
    for (let i = 0; i < n; i++) {
      fu[7] = pl.flyBlend;
      motion.step(dt, pl, fu, world, cam, u);
      assert.ok(u.every(Number.isFinite));
      assert.equal(u[1],pl.y);
      for(let b=1;b<motion.count;b++) {
        const a = meta.parents[b]*3, d = b*3, m = PALETTE_OFFSET+16*b;
        assert.ok(Math.abs(len(j,a,d)-len(rest,a,d)) < 1e-5);
        for(let k=0;k<3;k++) {
          const actual = u[m+k]*rest[d]+u[m+k+4]*rest[d+1]+u[m+k+8]*rest[d+2]+u[m+k+12];
          assert.ok(Math.abs(actual-j[d+k]) < 1e-5);
        }
      }
    }
  }
  return { motion, pl, cam, world, u, fu, j, frames, meta };
}

// Locomotion, landing and flight are the same with either pack and either kind of gesture.
for (const [version, gestures] of [[1, false], [2, true]]) {
  const { motion, pl, world, u, fu, j, frames } = rig(version, gestures);
  frames(90);
  assert.ok(j[19*3+1] > 1.65 && j[19*3+1] < 1.9);
  assert.ok(j[18*3+2] < j[17*3+2]);
  for(const v of [1.9,4.8,8,0]) { pl.speed=v; frames(40); }
  pl.onGround=false;
  for(let i=0;i<33;i++) {pl.vy=5.4-9.81*i/30;frames(1);}
  pl.onGround=true;pl.vy=0;pl.landed=8;frames(1);pl.landed=0;
  frames(5);
  assert.ok(motion.force > .5 && j[1] < .92);
  frames(33);
  assert.ok(j[1] > 1);
  pl.onGround=false;pl.flying=true;
  for(let i=1;i<=15;i++){pl.flyBlend=i/15;frames(1);}
  frames(30);
  const hover = j.slice();
  frames(14);
  assert.ok(Math.abs(hover[1]-j[1]) > .01);
  assert.ok(j[13] > j[25]);
  pl.speed=pl.airSpeed=30;
  frames(50);
  assert.ok(j[19*3+2]<-.35 && j[4*3+2]>.55);
  const reach = Math.abs(j[45]-j[69]);
  fu[17]=1;frames(8);
  assert.ok(Math.abs(j[45]-j[69]) < reach && j[19*3+2] < -.52);
  fu[18]=.65;frames(1);
  const right=j[19*3];
  fu[18]=-.65;frames(1);
  assert.ok(right-j[19*3]>.45);
  fu[17]=fu[18]=pl.airSpeed=pl.speed=pl.flyBlend=0;
  pl.flying=false;pl.onGround=true;
  frames(30);
  // Every power held, let go and tapped: the hands light up and settle, and each power has its own pose.
  const poses = new Set();
  for(let a=0;a<10;a++) {
    world.castKind=a;world.castCharge=.8;
    frames(14);
    assert.ok(u[23]>.9 && u[15]+u[19]>.5);
    poses.add([j[45],j[46],j[69],j[70]].map(v=>v.toFixed(2)).join(','));
    world.castKind=-1;
    if (gestures) { world.castLetGo=a; frames(1); world.castLetGo=-1; frames(70); }
    else frames(30);
    assert.equal(u[23],0);
    if (gestures) { world.castKind=a; frames(3); world.castKind=-1; world.castLetGo=a; world.castLetGoTap=true; frames(1); world.castLetGo=-1; world.castLetGoTap=false; }
    else { world.castTap=a;frames(1);world.castTap=-1; }
    assert.ok(u[23]>.5);frames(gestures?70:32);
    assert.equal(u[23],0);
  }
  assert.equal(poses.size,10);
  // Check the original equipment animation still tracks the palm for both stances (v2: the fist's centre).
  const anchor=new Float32Array(11), actual=new Float32Array(3), clock=[0];
  fu[8]=1;fu[0]=pl.x;fu[1]=pl.y;fu[2]=pl.z;
  for(const stance of [1,2])for(let k=0;k<=10;k++)for(let phase=0;phase<=20;phase++) {
    fu[11]=stance;fu[10]=k;fu[9]=phase/20;
    const attached=figTip(fu,clock,anchor,null);
    fu[20]=fu[21]=fu[22]=0;
    motion.blade=attached?anchor.subarray(6,9):null;
    motion.step(1/30,pl,fu,world,{yaw:0,pitch:0},u,attached?anchor:null);
    assert.ok(u.every(Number.isFinite) && fu.every(Number.isFinite));
    if(attached && anchor[3]===1) {
      assert.ok(Math.abs(Math.hypot(anchor[6],anchor[7],anchor[8])-1)<1e-5);
      assert.ok(figTip(fu,clock,actual,-.075));
      for(let l=0;l<3;l++) {
        const palm=version===2?motion.palms[3+l]:j[69+l]+.34*(j[69+l]-j[66+l]);
        assert.ok(Math.abs(actual[l]-fu[l]-palm)<.0001);
      }
    }
  }
  if (version === 2) {
    // the fist closes round the hilt: the fingertips come in to the line of the blade
    fu[11]=1;fu[10]=0;fu[9]=0;
    for(let i=0;i<30;i++){figTip(fu,clock,anchor,null);fu[20]=fu[21]=fu[22]=0;motion.blade=anchor.subarray(6,9);motion.step(1/30,pl,fu,world,{yaw:0,pitch:0},u,anchor);}
    const c=motion.palms.slice(3,6), b=anchor.slice(6,9);
    for(const tipJoint of [37,39,41,43]) {
      const d=[0,1,2].map(l=>j[3*tipJoint+l]-c[l]), along=d[0]*b[0]+d[1]*b[1]+d[2]*b[2];
      const off=Math.hypot(d[0]-along*b[0],d[1]-along*b[1],d[2]-along*b[2]);
      assert.ok(off<.045 && Math.abs(along)<.06, 'finger round the hilt '+off.toFixed(3)+' '+along.toFixed(3));
    }
    fu[8]=0;motion.blade=null;
  }
}

// The new casts: aimed, with their own phases, the same at any frame rate and without jumps.
{
  const { motion, pl, world, u, j, frames } = rig(2, true);
  frames(30);
  const hand = side => [j[3*(side?23:15)], j[3*(side?23:15)+1], j[3*(side?23:15)+2]];
  // the casting arm reaches toward the aim, and the arm on the aim's side leads
  for (const [ax, side] of [[18, 1], [2, 0]]) {
    world.castAim = new Float64Array([ax, 4, 190]); world.castKind = 5; world.castCharge = .7; frames(30);
    const h = hand(1 - side), aim = [ax - pl.x, 0, -10], d = [h[0], h[1] - 1.45, h[2]];
    assert.ok((d[0]*aim[0]+d[2]*aim[2]) / Math.hypot(d[0], d[2]) / Math.hypot(aim[0], aim[2]) > .8, 'storm points at the aim');
    assert.ok(hand(side)[1] > 1.8, 'a finger to the sky');
    world.castKind = -1; world.castLetGo = 5; frames(1); world.castLetGo = -1; frames(80);
  }
  world.castAim = new Float64Array([12, 4, 190]);
  // the hand shapes reach the fingers: pointing straightens the index and curls the rest
  world.castKind = 5; frames(30);
  const lead = motion.cast.lead, base = lead ? 34 : 24;
  const straight = (a, b, c) => { const u = [0,1,2].map(l=>j[3*b+l]-j[3*a+l]), v = [0,1,2].map(l=>j[3*c+l]-j[3*b+l]); return (u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/Math.hypot(...u)/Math.hypot(...v); };
  const hj = lead ? 23 : 15;
  assert.ok(motion.hands.now[lead][4] < .2 && motion.hands.now[lead][7] > .3 && motion.hands.now[lead][13] + motion.hands.now[lead][14] > 1.5);   // (the rest curled in a fan: review 13)
  world.castKind = -1; world.castLetGo = 5; frames(1); world.castLetGo = -1; frames(80);
  // frame-rate independence: the same cast at 30 and at 60 frames a second ends in nearly the same place
  const run = (dt) => {
    const r = rig(2, true); r.frames(10, dt);
    r.world.castKind = 1; r.world.castCharge = .6; r.frames(Math.round(.9 / dt), dt);
    r.world.castKind = -1; r.world.castLetGo = 1; r.frames(1, dt); r.world.castLetGo = -1; r.frames(Math.round(.2 / dt), dt);
    return [...r.j.slice(45, 48), ...r.j.slice(69, 72)];
  };
  const a = run(1/30), b = run(1/60);
  assert.ok(a.every((v, i) => Math.abs(v - b[i]) < .03), 'frame rate ' + a.map((v, i) => (v - b[i]).toFixed(3)));
  // no pops: changing power mid-hold, taking off and landing while casting move a hand at most a few cm a frame
  let last = [...j.slice(45, 48), ...j.slice(69, 72)], most = 0;
  const watch = n => { for (let i = 0; i < n; i++) { frames(1); const now = [...j.slice(45, 48), ...j.slice(69, 72)];
    most = Math.max(most, Math.hypot(now[0]-last[0], now[1]-last[1], now[2]-last[2]), Math.hypot(now[3]-last[3], now[4]-last[4], now[5]-last[5])); last = now; } };
  world.castKind = 0; world.castCharge = .7; watch(20);
  world.castKind = 3; watch(20);
  world.castKind = 8; watch(10);
  pl.onGround = false; pl.flying = true; for (let i = 1; i <= 15; i++) { pl.flyBlend = i / 15; watch(1); } watch(10);
  for (let i = 14; i >= 0; i--) { pl.flyBlend = i / 15; watch(1); } pl.flying = false; pl.onGround = true; pl.landed = 6; watch(1); pl.landed = 0; watch(10);
  world.castKind = -1; world.castLetGo = 8; watch(1); world.castLetGo = -1; watch(60);
  // (a power changed mid-hold swings the arm across on its spring: up to 6 m/s of hand, never a jump)
  // (and up to 12 m/s into a release: a throw's hand, H8 and the review)
  assert.ok(most < .41, 'largest step of a hand in one frame ' + most.toFixed(3));
  // footwork: in a wide gravity stance and through a fireball's step and throw the feet stay on the ground while
  // the hips move over them, and the recoil settles back to nothing
  {
    const r = rig(2, true); r.frames(40);
    const ankles = () => [r.j[10], r.j[22]], hips = () => [r.j[0], r.j[2]];
    const [la, ra] = ankles(), h0 = hips(), apart = Math.abs(r.j[9] - r.j[21]);
    r.world.castKind = 3; r.world.castCharge = .8; r.frames(30);
    assert.ok(Math.abs(ankles()[0] - la) < .02 && Math.abs(ankles()[1] - ra) < .02, 'feet on the ground ' + ankles());
    // (set apart less than they were: a gravity stance with the feet and knees far apart ballooned the robe)
    assert.ok(Math.abs(r.j[9] - r.j[21]) > apart + .06, 'feet set apart ' + (Math.abs(r.j[9] - r.j[21]) - apart).toFixed(3));
    r.world.castKind = -1; r.world.castLetGo = 3; r.frames(1); r.world.castLetGo = -1;
    // (the Gather is a pull: its release leans toward what it pulled, H8)
    r.frames(6); assert.ok(r.motion.cast.recoil.x > .01, 'recoil toward the pull ' + r.motion.cast.recoil.x.toFixed(3)); r.frames(80);
    assert.ok(Math.abs(r.motion.cast.recoil.x) < .002 && Math.hypot(r.j[0] - h0[0], r.j[2] - h0[1]) < .01, 'settled');
  }
  // the fireball's step: the off-side ankle goes forward along the aim, the other stays within 2 cm
  {
    // (against the same frames with no cast: the idle clip moves the feet a little by itself)
    const b = rig(2, true); b.frames(40 + 25 + 1 + 10);
    const a0 = [b.j[9], b.j[11], b.j[21], b.j[23]];
    const r = rig(2, true); r.world.castAim = new Float64Array([10, 4, 188]); r.frames(40);
    r.world.castKind = 1; r.world.castAbility = 'fireball'; r.world.castCharge = .8; r.frames(25);
    r.world.castKind = -1; r.world.castLetGo = 1; r.world.castLetGoAbility = 'fireball'; r.frames(1); r.world.castLetGo = -1; r.frames(10);
    const off = r.motion.cast.stance.foot, fwd = off ? a0[3] - r.j[23] : a0[1] - r.j[11], still = off ? Math.hypot(r.j[9] - a0[0], r.j[11] - a0[1]) : Math.hypot(r.j[21] - a0[2], r.j[23] - a0[3]);
    assert.ok(fwd > .08 && still < .02, 'fireball step ' + fwd.toFixed(3) + ' / ' + still.toFixed(3));
  }
  // the recoil's lean after a Wind release is the same at 30, 60 and 120 frames a second (within 10 %)
  {
    const leans = [30, 60, 120].map(fps => {
      const r = rig(2, true), dt = 1 / fps; r.frames(Math.round(fps * 1.2), dt);
      const neck0 = r.j[16 * 3 + 2] - r.j[2];
      r.world.castKind = 0; r.world.castCharge = .9; r.frames(Math.round(fps * .9), dt);
      r.world.castKind = -1; r.world.castLetGo = 0; r.frames(1, dt); r.world.castLetGo = -1;
      let most = 0; for (let i = 0; i < fps * .6; i++) { r.frames(1, dt); most = Math.max(most, Math.abs(r.motion.cast.stance.lean * r.motion.stand)); }
      return most;
    });
    assert.ok(leans.every(v => Math.abs(v - leans[0]) < .1 * leans[0] + 1e-4) && leans[0] < .12, 'recoil lean ' + leans.map(v => v.toFixed(4)));
  }
  // continuity of the stance: what the cast does to the ankles and the pelvis (this run less the same frames with no
  // cast) changes less than 5 cm a frame at 30 fps through a take-off and landing mid-cast, a cast that changes the
  // lead arm, and an aim swung right round behind. (The clips' own jump tuck is fast by design.)
  {
    const r = rig(2, true), b = rig(2, true); r.frames(30); b.frames(30);
    const watch = [0, 3, 7].map(x => x * 3);
    const diff = () => watch.map(i => [r.j[i] - b.j[i], r.j[i + 1] - b.j[i + 1], r.j[i + 2] - b.j[i + 2]]);
    let last = diff(), most = 0, where = '';
    const both = f => { f(r); f(b); };
    const look = (label, n) => { for (let f = 0; f < n; f++) { r.frames(1); b.frames(1); const d = diff(); d.forEach((v, k) => { const s = Math.hypot(v[0] - last[k][0], v[1] - last[k][1], v[2] - last[k][2]); if (s > most) { most = s; where = label; } }); last = d; } };
    r.world.castAim = new Float64Array([14, 4, 190]); r.world.castKind = 3; r.world.castCharge = .8; look('gather', 30);
    both(x => { x.pl.onGround = false; }); look('take-off', 10); both(x => { x.pl.onGround = true; x.pl.landed = 3; }); look('landing', 1); both(x => { x.pl.landed = 0; }); look('landing', 20);
    r.world.castKind = -1; r.world.castLetGo = 3; look('release', 1); r.world.castLetGo = -1; look('release', 10);
    r.world.castAim = new Float64Array([4, 4, 190]); r.world.castKind = 1; r.world.castAbility = 'fireball'; look('lead flip', 30);
    r.world.castKind = -1; r.world.castLetGo = 1; r.world.castLetGoAbility = 'fireball'; look('throw', 1); r.world.castLetGo = -1; look('throw', 8);
    r.world.castKind = 4; r.world.castAbility = '';
    for (let a = 0; a <= 64; a++) { const t = Math.PI * a / 32; r.world.castAim = new Float64Array([10 + 10 * Math.sin(t), 4, 200 - 10 * Math.cos(t)]); look('aim round behind', 1); }
    assert.ok(most < .05, 'largest step the stance gives an ankle or the pelvis in a frame: ' + most.toFixed(3) + ' m (' + where + ')');
  }
  // a storm held through chain lightning (a bolt every 0.1 s): one kick for the burst, the recoil never past 5 cm
  {
    const r = rig(2, true); r.frames(20); r.world.castKind = 5; r.world.castCharge = .8; r.frames(20);
    let kicks = 0, most = 0, was = 0;
    for (let i = 0; i < 60; i++) { r.world.castStrike = i % 3 === 0; r.frames(1); const v = r.motion.cast.recoil.v; if (v < was - .3) kicks++; was = v; most = Math.max(most, Math.abs(r.motion.cast.recoil.x)); }
    r.world.castStrike = false;
    assert.ok(kicks === 1 && most <= RECOIL.most + 1e-9, 'storm recoil: ' + kicks + ' kicks, ' + most.toFixed(3) + ' m');
  }
  // the body's answer to what it throws (H8): a thrown fireball kicks the hips back by its momentum (fire at 60 kg/m^3
  // over its volume, at its launch speed), a bigger one further, never past RECOIL.most
  {
    const back = p => { const r = rig(2, true); r.world.castKind = 1; r.world.castAbility = 'fireball'; r.world.castCharge = .8; r.frames(30);
      r.world.castKind = -1; r.world.castLetGo = 1; r.world.castLetGoAbility = 'fireball'; r.world.castThrown = p; r.frames(1); r.world.castThrown = 0; r.world.castLetGo = -1;
      let most = 0; for (let i = 0; i < 40; i++) { r.frames(1); most = Math.min(most, r.motion.cast.recoil.x); } return -most; };
    const small = back(momentumOf(RECOIL.fire, .8, 30)), big = back(momentumOf(RECOIL.fire, 3.2, 30));
    assert.ok(small > .02 && big > small && big <= RECOIL.most + 1e-9, 'fireball recoil ' + small.toFixed(3) + ' / ' + big.toFixed(3) + ' m');
    console.log('recoil: a 0.8 m fireball at 30 m/s ' + (small * 100).toFixed(1) + ' cm, a 3.2 m one ' + (big * 100).toFixed(1) + ' cm');
  }
  // the clips' own landing: the tucked legs come down over a few frames, not in one
  {
    const r = rig(2, false); r.frames(20); r.pl.onGround = false; r.frames(12);
    const a = r.j[10]; r.pl.onGround = true; r.frames(1);
    assert.ok(Math.abs(r.j[10] - a) < .25, 'landing snap ' + Math.abs(r.j[10] - a).toFixed(3));
  }
  // every power and ability, aimed left, right and behind (and Water's Surge): the palm solved is within 30 degrees of
  // the palm asked on every settled held frame, and no joint turns more than 25 degrees in a frame at 30 fps (a digit
  // reckoned from its hand)
  {
    const send = { tornado: 1, fireball: 1, throw: 1, grow: 1 };
    let worstPalm = 0, worstJump = 0, worstCap = 25, where = '', wherePalm = '';
    for (const aim of [[2, 4, 200], [18, 4, 200], [10, 4, 214]])
      for (let kind = 0; kind < 10; kind++)
        for (const ab of [...ABILITIES[kind].map(a => a.key), ...(kind === 2 ? ['surge'] : [])]) {
          const r = rig(2, true); r.world.castAim = new Float64Array(aim); r.frames(10);
          const form = ab === 'surge' ? 'Surge' : ab === 'fields' ? 'Field: heavy' : '';
          let last = r.motion.global.slice();
          // (the digits seen from their hand, the rest in the world: a finger closing as the hand turns is not a pop)
          const rel = (g, b) => { if (b < 24) return g.subarray(4*b, 4*b+4); const h = 4 * (r.meta.names[b].startsWith('Left') ? 15 : 23), x = -g[h], y = -g[h+1], z = -g[h+2], w = g[h+3], X = g[4*b], Y = g[4*b+1], Z = g[4*b+2], W = g[4*b+3];
            return [w*X+x*W+y*Z-z*Y, w*Y+y*W+z*X-x*Z, w*Z+z*W+x*Y-y*X, w*W-x*X-y*Y-z*Z]; };
          const jumps = label => { const g = r.motion.global; for (let b = 0; b < r.motion.count; b++) { const A = rel(g, b), B = rel(last, b), d = Math.abs(A[0]*B[0]+A[1]*B[1]+A[2]*B[2]+A[3]*B[3]); const a = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI;
            // (an arm's own joints are held to its slew, faster into a release; everything else to 25 degrees)
            const arm = [13, 14, 15, 21, 22, 23].includes(b), cap = arm ? (r.motion.cast.after >= 0 ? ARM_SLEW.release : ARM_SLEW.hold) * 180 / Math.PI / 30 + 3 + (b === 15 || b === 23 ? 15 : 0) : 25;   // (a hand may turn 15 degrees more, to keep its wrist within WRIST_MOST)
            if (a - cap > worstJump - worstCap) { worstJump = a; worstCap = cap; where = label + ' ' + r.meta.names[b]; } } last = g.slice(); };
          const step = (n, label) => { for (let i = 0; i < n; i++) { r.frames(1); jumps(label); } };
          r.world.castKind = kind; r.world.castAbility = ab === 'surge' ? '' : ab; r.world.castForm = form; r.world.castCharge = .8;
          r.world.castDir = new Float64Array([.6, -.8, 0]);
          step(18, 'hold ' + kind + ab);
          if (send[ab]) { r.world.castSent = true; r.world.castDir = new Float64Array([.6, -.8, .7]); step(20, 'send ' + kind + ab); }
          for (let i = 0; i < 12; i++) {
            step(1, 'hold ' + kind + ab);
            for (const side of [0, 1]) {
              const A = r.motion.cast.arm[side]; if (A.w < .95) continue;
              const n = r.motion.palmN, d = A.asked[0]*n[3*side] + A.asked[1]*n[3*side+1] + A.asked[2]*n[3*side+2];
              const ang = Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
              if (ang > worstPalm) { worstPalm = ang; wherePalm = kind + ' ' + ab + ' side ' + side + ' aim ' + aim; }
            }
          }
          r.world.castKind = -1; r.world.castSent = false; r.world.castLetGo = kind; r.world.castLetGoAbility = ab === 'surge' ? '' : ab; step(1, 'release ' + kind + ab); r.world.castLetGo = -1; step(30, 'release ' + kind + ab);
        }
    assert.ok(worstPalm < 30, 'a palm solved ' + worstPalm.toFixed(1) + ' degrees off the palm asked (' + wherePalm + ')');
    assert.ok(worstJump < worstCap, 'a joint turned ' + worstJump.toFixed(1) + ' degrees in a frame (' + where + ', at most ' + worstCap.toFixed(0) + ')');
    console.log('casts: palms within ' + worstPalm.toFixed(1) + ' degrees of asked; the closest a joint came to its cap: ' + worstJump.toFixed(1) + ' of ' + worstCap.toFixed(0) + ' degrees in a frame (' + where + ')');
  }
  // a hard landing (H2 review 1, 4, 5): the left hand goes down to the ground; a jump or a ledge in the middle of it lifts
  // the hips no faster than the jump itself climbs; the sword drawn in it eases the brace out (no hips left low, no
  // pop as the sword goes away)
  {
    const hard = () => { const r = rig(2, true); r.frames(20); r.pl.onGround = false; r.frames(12); r.pl.onGround = true; r.pl.landed = 9; r.frames(1); r.pl.landed = 0; return r; };
    let r = hard(), low = 9; for (let i = 0; i < 30; i++) { r.frames(1); low = Math.min(low, r.j[15 * 3 + 1]); }
    assert.ok(low <= .15, 'the braced hand comes down to ' + low.toFixed(3) + ' m');
    r = hard(); r.frames(7); let hip = r.j[1], step = 0;
    r.pl.onGround = false; r.pl.vy = 5; for (let i = 0; i < 10; i++) { r.frames(1); step = Math.max(step, Math.abs(r.j[1] - hip)); hip = r.j[1]; }
    assert.ok(step < .12, 'taking off mid-brace the hips step ' + step.toFixed(3) + ' m in a frame');
    // (against the same landing without the sword: the landing's own crouch moves the hips fast)
    const steps = sword => { const r = hard(); r.frames(2); if (sword) r.fu[8] = 1; let hip = r.j[1], step = 0;
      for (let i = 0; i < 30; i++) { r.frames(1); step = Math.max(step, Math.abs(r.j[1] - hip)); hip = r.j[1]; }
      if (sword) assert.ok(r.motion.cast.brace < .01 && r.motion.braceE < .01, 'the brace stays with the sword out: ' + r.motion.braceE.toFixed(3));
      r.fu[8] = 0; for (let i = 0; i < 10; i++) { r.frames(1); step = Math.max(step, Math.abs(r.j[1] - hip)); hip = r.j[1]; }
      return step; };
    const bare = steps(false), drawn = steps(true);
    assert.ok(drawn <= bare + .02, 'drawing and sheathing the sword through a landing steps the hips ' + drawn.toFixed(3) + ' m in a frame (' + bare.toFixed(3) + ' without)');
    console.log('hard landing: hand down to ' + low.toFixed(3) + ' m');
  }
  // the sword drawn in the middle of any cast (review 2): the cast's arm is solved first and the sword's reach takes it
  // over as the cast lets it go; the right arm turns no faster than a held arm (ARM_SLEW.hold), the wrist no more than
  // 0.3 m a frame (it was 90-170 degrees and up to 0.93 m)
  {
    let worst = 0, move = 0;
    for (let kind = 0; kind < 10; kind++) {
      const r = rig(2, true), palm = new Float32Array(9), clock = [0];
      r.world.castKind = kind; r.world.castCharge = .8; r.world.castAim = new Float64Array([16, 4, 190]);
      const st = () => { r.fu[7] = 0; let att = false; if (r.fu[8] > 0) { r.fu[0] = r.pl.x; r.fu[1] = r.pl.y; r.fu[2] = r.pl.z; r.fu[3] = r.pl.yaw; att = figTip(r.fu, clock, palm, null); }
        r.motion.blade = att ? palm.subarray(6, 9) : null; r.motion.step(1 / 30, r.pl, r.fu, r.world, r.cam, r.u, att ? palm : null); };
      for (let i = 0; i < 30; i++) st();
      let last = r.motion.global.slice(), lastJ = r.j.slice();
      for (let i = 0; i < 20; i++) {
        r.fu[8] = Math.min(1, i / 6); st();
        for (const b of [21, 22, 23]) { const g = r.motion.global, d = Math.abs(g[4*b]*last[4*b]+g[4*b+1]*last[4*b+1]+g[4*b+2]*last[4*b+2]+g[4*b+3]*last[4*b+3]); worst = Math.max(worst, 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI); }
        move = Math.max(move, Math.hypot(r.j[69] - lastJ[69], r.j[70] - lastJ[70], r.j[71] - lastJ[71])); last = r.motion.global.slice(); lastJ = r.j.slice();
      }
    }
    assert.ok(worst <= ARM_SLEW.hold * 180 / Math.PI / 30 + 1 && move <= .3, 'the sword drawn mid-cast: ' + worst.toFixed(1) + ' degrees, ' + move.toFixed(2) + ' m in a frame');
    console.log('the sword drawn mid-cast: the right arm ' + worst.toFixed(1) + ' degrees and the wrist ' + (move * 100).toFixed(0) + ' cm a frame at most');
  }
  // the feet stay on the ground through a cast's crouch (review 12: the Landing clip's legs blended in for a crouch
  // took the ankles 5-10 cm into the ground): every ability held and let go, each ankle within 2 cm of standing
  {
    const r0 = rig(2, true); r0.frames(40); const stand = [r0.j[10], r0.j[22]], standToe = [r0.j[13], r0.j[25]];
    let worst = 0, where = '', toeWorst = 0, toeWhere = '';
    for (let kind = 0; kind < 10; kind++) for (const ab of ABILITIES[kind].map(a => a.key)) {
      const r = rig(2, true); r.frames(10);
      const look = l => { for (const k of [0, 1]) { const d = stand[k] - r.j[3 * (k ? 7 : 3) + 1]; if (d > worst) { worst = d; where = kind + ' ' + ab + ' ' + l; }
        // (review 13: and the toes: a crouch's flat foot pitched toe-down 3-4.5 cm under standing)
        const dt = standToe[k] - r.j[3 * (k ? 8 : 4) + 1]; if (dt > toeWorst) { toeWorst = dt; toeWhere = kind + ' ' + ab + ' ' + l; } } };
      r.world.castKind = kind; r.world.castAbility = ab; r.world.castCharge = 1; for (let i = 0; i < 40; i++) { r.frames(1); look('held'); }
      r.world.castKind = -1; r.world.castLetGo = kind; r.world.castLetGoAbility = ab; r.frames(1); r.world.castLetGo = -1; for (let i = 0; i < 30; i++) { r.frames(1); look('let go'); }
    }
    // (review 1: after a run, the stride's raised ankles were taken for standing: a crouching cast after a 5.5 m/s run,
    // and a landing from a running jump, keep the feet down too, within 2 cm of standing either way)
    let afterRun = 0, runWhere = '';
    const look2 = (r, l) => { for (const k of [0, 1]) { const d = Math.abs(stand[k] - r.j[3 * (k ? 7 : 3) + 1]); if (d > afterRun) { afterRun = d; runWhere = l; } } };
    { const r = rig(2, true); r.frames(10); r.pl.speed = 5.5; for (let i = 0; i < 40; i++) { r.pl.stride = (r.pl.stride || 0) + 5.5 / 30; r.frames(1); } r.pl.speed = 0;
      r.world.castKind = 4; r.world.castCharge = 1; for (let i = 0; i < 40; i++) { r.frames(1); if (i > 12) look2(r, 'Ice held after a run'); } }
    { const r = rig(2, true); r.frames(10); r.pl.speed = 5.5; for (let i = 0; i < 30; i++) { r.pl.stride = (r.pl.stride || 0) + 5.5 / 30; r.frames(1); }
      r.pl.onGround = false; for (let i = 0; i < 15; i++) r.frames(1); r.pl.onGround = true; r.pl.landed = 9; r.pl.speed = 0; r.frames(1); r.pl.landed = 0;
      for (let i = 0; i < 100; i++) { r.frames(1); if (i > 70) look2(r, 'after a running jump\'s landing, the brace over'); } }
    console.log('after a run: the ankles within ' + (afterRun * 100).toFixed(1) + ' cm of standing (' + runWhere + ')');
    assert.ok(afterRun <= .02, 'an ankle ' + (afterRun * 100).toFixed(1) + ' cm off standing ' + runWhere);
    assert.ok(worst <= .02, 'an ankle ' + (worst * 100).toFixed(1) + ' cm into the ground (' + where + ')');
    console.log('crouches: the ankles ' + (worst * 100).toFixed(1) + ' cm below standing at most (' + where + '); the toes ' + (toeWorst * 100).toFixed(1) + ' cm (' + toeWhere + ')');
    assert.ok(toeWorst <= .015, 'a toe ' + (toeWorst * 100).toFixed(1) + ' cm under standing (' + toeWhere + ')');
  }
  // the recoil (H8 d): what is let go rocks the hips back no more than 0.15 m, however hard it is thrown; and it leaves
  // the sword-out pose and the three-point landing as they are (a kick in either changes no joint)
  {
    let most = 0;
    for (let kind = 0; kind < 10; kind++) for (const thrown of [0, 4144, 1e7]) {
      const r = rig(2, true); r.frames(10); r.world.castKind = kind; r.world.castCharge = 1; r.frames(25);
      r.world.castKind = -1; r.world.castLetGo = kind; r.world.castThrown = thrown; r.frames(1); r.world.castLetGo = -1; r.world.castThrown = 0;
      for (let i = 0; i < 30; i++) { r.frames(1); const st = r.motion.cast.stance; most = Math.max(most, Math.hypot(st.rx, st.rz) * r.motion.stand); }
    }
    assert.ok(most <= .15 + 1e-9, 'a recoil moves the hips ' + most.toFixed(3) + ' m');
    const twins = (setup, kickAt) => {
      const a = setup(), b = setup(); let diff = 0;
      for (let i = 0; i < 30; i++) { if (i === kickAt) a.world.castThrown = 1e7; a.step(); b.step(); a.world.castThrown = 0;
        for (let k = 0; k < a.j.length; k++) diff = Math.max(diff, Math.abs(a.j[k] - b.j[k])); }
      return diff;
    };
    const swordOut = () => { const r = rig(2, true), palm = new Float32Array(9), clock = [0];
      r.step = () => { r.fu[7] = 0; r.fu[8] = 1; r.fu[0] = r.pl.x; r.fu[1] = r.pl.y; r.fu[2] = r.pl.z; r.fu[3] = r.pl.yaw; const att = figTip(r.fu, clock, palm, null);
        r.motion.blade = att ? palm.subarray(6, 9) : null; r.motion.step(1 / 30, r.pl, r.fu, r.world, r.cam, r.u, att ? palm : null); };
      for (let i = 0; i < 30; i++) r.step(); return r; };
    const landing = () => { const r = rig(2, true); r.frames(20); r.pl.onGround = false; r.frames(12); r.pl.onGround = true; r.pl.landed = 9; r.frames(1); r.pl.landed = 0; r.step = () => r.frames(1); return r; };
    const dSword = twins(swordOut, 2), dLand = twins(landing, 1);
    assert.ok(dSword < 1e-6, 'a recoil moves the sword-out pose ' + dSword.toFixed(4) + ' m');
    assert.ok(dLand < 1e-6, 'a recoil moves the three-point landing ' + dLand.toFixed(4) + ' m');
    console.log('recoil: the hips back ' + (most * 100).toFixed(1) + ' cm at most; the sword-out pose and the landing untouched (' + dSword.toExponential(1) + ', ' + dLand.toExponential(1) + ' m)');
  }
  // a closed hand really is closed: every fingertip nearer the palm than at rest
  assert.ok(SHAPES[GRIP][4] > SHAPES[RELAXED][4] + 1);
}
console.log('Traveller OK. Packs v1 and v2 (44 joints), three meshes, six clips, flight, the old and the new casts, the sword grip.');
