// The traveller's skeleton, in game axes (+X right, +Y up, -Z forward): the supplied rig's 24 joints, and with pack
// v2 two joints for each digit of each hand (44; tools/pack-hands.mjs). A sample has the height of the pelvis and one
// quaternion per joint relative to the bind pose. The clips animate the first 24; the fingers are posed here.
// The player owns travel, collision and jump height. No root travel is added by an animation.
import { Hands, RELAXED, FIST, GRIP, FLAT } from './hands.js';
import { HELD } from './held.js';
import { Cast } from './gestures.js';
import { AirCloth, AIR_VEC4 } from './clothair.js';
const sat = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
const { sin, cos, min, max, sqrt, abs, PI } = Math;   // (no Math.hypot: in this code it was not reduced, and made garbage on every call)
// How far along the blade from the fist's centre the sword's own origin sits, m.
const GRIP_ALONG = 0;
const FORWARD = [0,0,-1], BACKWARD = [0,0,1];
export const MAX_JOINTS = 44;
// The furthest a hand bends from its forearm in a cast (rad): past about 80 degrees a wrist cannot go.
export const WRIST_MOST = 1.31;
// (review 5: a wrist on its own axes: flexion and extension, then toward the thumb, toward the little finger)
export const WRIST_FLEX = 1.31, WRIST_RADIAL = .436, WRIST_ULNAR = .698;
// How fast a solved arm's joints may turn (rad/s, in the world): in a hold, and into a release (a throw, a punch: the
// review's 30). The joint-jump checks hold the arm to these and everything else to 25 degrees a frame.
export const ARM_SLEW = { hold: 22, release: 30 };
// how fast the elbow's way (the IK pole) and the forearm's roll may turn, rad/s (0.3 and 0.35 a frame at 30 fps)
export const POLE_TURN = 9, ROLL_TURN = 10.5;
// A hard landing's brace (at full): the hips drop this far straight, go back this far, the pelvis bows forward and the
// two lower spine joints each bend this much more (m, rad).
// ... and the hand goes down under the left shoulder, this far out and ahead of it, to this height (m).
export const BRACE_REACH = { out: .06, ahead: .10, y: .10 };
export const BRACE_BODY = { drop: .55, back: .10, hinge: .9, bend: .25, gaze: .85 };
// ... a three-point landing: the right foot goes back this far (m), heel up (rad), so the right knee comes down near
// the ground (the knee pole raised: negative lifts it); and the free right hand goes out to the side and back for balance, from the right shoulder (m).
export const KNEEL = { back: .40, heel: .9, knee: -.25 };
export const BALANCE = { out: .34, down: .22, back: .18 };
// 0 origin, 4 cloth, 8 motion, 12 left hand, 16 right hand, 20 glow, 24 effect, 28 left sleeve, 32 right sleeve,
// (the lag of each, model space), 36 the skirt (x: how far it drapes between the knees), 40 the stream's way from the casting palm and which hand,
// 44 the cloth and hair in the air (H9, game/clothair.js: AIR_VEC4 vec4, a node's offset and flutter each, then the
// flutter's phase and whether it is on), then a matrix per joint.
export const AIR_OFFSET = 44;
export const PALETTE_OFFSET = AIR_OFFSET + 4*AIR_VEC4;
export const TRAVELLER_FLOATS = PALETTE_OFFSET + 16*MAX_JOINTS;
const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
// (?clothair=0: the cloth and hair as before H9, the robe's pendulum and the painted ripples)
const CLOTH_AIR = query?.get('clothair') !== '0';
const STILL_AIR = { wx: 0, wz: 0, w: 0, pullX: 0, pullY: 0, pullZ: 0, gravity: 1, palm: 0, palmX: 0, palmY: 0, palmZ: 0, palmWx: 0, palmWz: 0, palmW: 0 };
// ?gest=0: the one static pose per power of before, for comparison.
export const NEW_GESTURES = !query || query.get('gest') !== '0';
// The rest-pose frame of each hand (pack v1 has none in its header): the way the fingers point and the palm faces.
const HAND_REST = [
  { along:[-.3397,-.8874,-.3116], palm:[.96095,-.18233,.20817], centre:[-.45063,.96723,-.10018], axis:[.04742,.08394,-.99534] },
  { along:[.2840,-.8480,-.4474], palm:[-.9061,-.24168,.34724], centre:[.44486,.96631,-.13279], axis:[-.15686,-.20541,-.96602] }
];

// Shoulder elevation, opening and elbow bend on each side, torso turn and hand light.
// The hands converge for Gravity, spread for Mist and rise together for Storm.
const GESTURES = [
  [1.12,.10,.42, 1.18,.08,.37, .06, .41,.90,1.00], // Wind
  [.16,.30,.72, 1.16,.06,.51, -.28, 1.0,.24,.035], // Fire
  [.65,.65,.76, 1.22,.50,.20, -.16, .075,.50,1.0], // Water
  [.75,-.04,.80, .75,-.04,.80, .0, .55,.21,1.0], // Gravity
  [1.33,.18,.24, .15,.44,.70, .24, .40,.80,1.0], // Ice
  [2.04,.62,.35, 2.31,.44,.32, .0, .67,.77,1.0], // Storm
  [.52,1.02,.28, .52,1.02,.28, .0, .70,.94,.97], // Mist
  [.62,.48,1.00, .62,.48,1.00, .0, .27,1.0,.26], // Bloom
  [.03,.31,.73, 1.71,.16,.33, -.28, 1.0,.68,.18], // Time
  [1.36,.56,.24, 1.39,.56,.26, .04, .35,.33,1.0] // Space
];

// (the angles in QA, not as arguments: doubles passed into a call that is not inlined are boxed, garbage every frame)
const QA = new Float64Array(3);
// (the trunk's and the spine's joints and their shares of a turn: constants, not arrays made each frame)
const TRUNK_I = [0, 9, 10, 11], TRUNK_SHARE = [.15, .25, .3, .3], SPINE_I = [9, 10, 11], SPINE_SHARE = [.3, .35, .35];
function quaternion(p, i) {
  const x=QA[0], y=QA[1], z=QA[2];
  const cx=cos(x*.5), sx=sin(x*.5), cy=cos(y*.5), sy=sin(y*.5), cz=cos(z*.5), sz=sin(z*.5);
  const k=1+4*i; // Y X Z, the opening of the arm before its upward sweep.
  p[k]=cy*sx*cz+sy*cx*sz; p[k+1]=sy*cx*cz-cy*sx*sz;
  p[k+2]=cy*cx*sz-sy*sx*cz; p[k+3]=cy*cx*cz+sy*sx*sz;
}
function blend(a,i,b,j,t) {
  const d=a[i]*b[j]+a[i+1]*b[j+1]+a[i+2]*b[j+2]+a[i+3]*b[j+3];
  const u=1-t, v=d<0?-t:t;
  const x=u*a[i]+v*b[j], y=u*a[i+1]+v*b[j+1], z=u*a[i+2]+v*b[j+2], w=u*a[i+3]+v*b[j+3];
  const inv=1/sqrt(x*x+y*y+z*z+w*w);
  a[i]=x*inv; a[i+1]=y*inv; a[i+2]=z*inv; a[i+3]=w*inv;
}
// A clip has its own stride (the rig's 24 joints); the joints it does not animate stay at rest.
function sample(c, phase, out) {
  const S=c.stride, q=sat(phase)*(c.frames-1), lo=Math.floor(q), a=lo*S, b=min(lo+1,c.frames-1)*S, t=q-lo;
  const src=c.data;
  out[0]=src[a]*(1-t)+src[b]*t;
  for (let i=1;i<S;i+=4) {
    out[i]=src[a+i];out[i+1]=src[a+i+1];out[i+2]=src[a+i+2];out[i+3]=src[a+i+3];
    blend(out,i,src,b+i,t);
  }
  for (let i=S;i<out.length;i+=4) { out[i]=out[i+1]=out[i+2]=0; out[i+3]=1; }
}
function blendAll(p,target,t) {
  p[0]+=(target[0]-p[0])*t;
  for(let i=1;i<p.length;i+=4)blend(p,i,target,i,t);
}
// Only the hips and legs (and the pelvis height): a crouch from the landing clip under any arms.
function blendLegs(p,target,t) {
  p[0]+=(target[0]-p[0])*t;
  for(let b=0;b<=8;b++)blend(p,1+4*b,target,1+4*b,t);
}
function overlay(p,t,i,amount) {
  const k=1+4*i;
  blend(p,k,t,k,sat(amount));
}
function resetPose(out) {
  out.fill(0);
  for(let i=4;i<out.length;i+=4) out[i]=1;
}
// Quaternions (x y z w) in small arrays, for the arms' solver.
function qmul(a,b,o) {
  const x=a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], y=a[3]*b[1]+a[1]*b[3]+a[2]*b[0]-a[0]*b[2];
  const z=a[3]*b[2]+a[2]*b[3]+a[0]*b[1]-a[1]*b[0], w=a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2];
  o[0]=x;o[1]=y;o[2]=z;o[3]=w; return o;
}
const qconj=(a,o)=>{o[0]=-a[0];o[1]=-a[1];o[2]=-a[2];o[3]=a[3];return o;};
function rotate(q,v,o) {
  const x=v[0],y=v[1],z=v[2], tx=2*(q[1]*z-q[2]*y), ty=2*(q[2]*x-q[0]*z), tz=2*(q[0]*y-q[1]*x);
  o[0]=x+q[3]*tx+q[1]*tz-q[2]*ty; o[1]=y+q[3]*ty+q[2]*tx-q[0]*tz; o[2]=z+q[3]*tz+q[0]*ty-q[1]*tx; return o;
}
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// (review 6: at module level, not a closure made in each solve)
function copy3(a,o){o[0]=a[0];o[1]=a[1];o[2]=a[2];return o;}
function cross3(a,b,o) { const x=a[1]*b[2]-a[2]*b[1], y=a[2]*b[0]-a[0]*b[2], z=a[0]*b[1]-a[1]*b[0]; o[0]=x;o[1]=y;o[2]=z; return o; }
function unit3(a) { const n=sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]), l=n>1e-12?n:1; a[0]/=l;a[1]/=l;a[2]/=l; return a; }
// The rotation that takes the orthonormal frame (a, b, a x b) onto (c, d, c x d), as a quaternion.
const A3=[new Float64Array(3),new Float64Array(3),new Float64Array(3)], C3=[new Float64Array(3),new Float64Array(3),new Float64Array(3)], M9=new Float64Array(9);
function frames(a,b,c,d,o) {
  const A=A3, C=C3, m=M9;
  for(let k=0;k<3;k++){A[0][k]=a[k];A[1][k]=b[k];C[0][k]=c[k];C[1][k]=d[k];}
  cross3(a,b,A[2]); cross3(c,d,C[2]);
  for(let r=0;r<3;r++)for(let k=0;k<3;k++) m[3*r+k]=C[0][r]*A[0][k]+C[1][r]*A[1][k]+C[2][r]*A[2][k];
  const t=m[0]+m[4]+m[8];
  if(t>0){const s=.5/sqrt(t+1);o[3]=.25/s;o[0]=(m[7]-m[5])*s;o[1]=(m[2]-m[6])*s;o[2]=(m[3]-m[1])*s;}
  else if(m[0]>m[4]&&m[0]>m[8]){const s=2*sqrt(1+m[0]-m[4]-m[8]);o[3]=(m[7]-m[5])/s;o[0]=.25*s;o[1]=(m[1]+m[3])/s;o[2]=(m[2]+m[6])/s;}
  else if(m[4]>m[8]){const s=2*sqrt(1+m[4]-m[0]-m[8]);o[3]=(m[2]-m[6])/s;o[0]=(m[1]+m[3])/s;o[1]=.25*s;o[2]=(m[5]+m[7])/s;}
  else{const s=2*sqrt(1+m[8]-m[0]-m[4]);o[3]=(m[3]-m[1])/s;o[0]=(m[2]+m[6])/s;o[1]=(m[5]+m[7])/s;o[2]=.25*s;}
  const l=sqrt(o[0]*o[0]+o[1]*o[1]+o[2]*o[2]+o[3]*o[3]); for(let k=0;k<4;k++)o[k]/=l; return o;
}
// Orthonormalise b against a (both unit afterwards).
function ortho(a,b) { const d=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]); b[0]-=a[0]*d;b[1]-=a[1]*d;b[2]-=a[2]*d; return unit3(b); }
// The shortest turn taking unit a onto unit b.
function arc(a,b,o) {
  const d=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]); cross3(a,b,o); o[3]=1+d;
  if(o[3]<1e-6){ o[0]=-a[1];o[1]=a[0];o[2]=0;o[3]=0; if(sqrt(o[0]*o[0]+o[1]*o[1])<1e-6){o[0]=0;o[1]=-a[2];o[2]=a[1];} }
  const l=sqrt(o[0]*o[0]+o[1]*o[1]+o[2]*o[2]+o[3]*o[3]); for(let k=0;k<4;k++)o[k]/=l; return o;
}

// Flight is authored from the rest skeleton. The motion follows speed, climb rate and turn,
// with different lead and trailing sides, rather than sampling a pre-recorded animation.
function soar(p, player, fu, clock, liftOff) {
  resetPose(p);
  const speed=player.airSpeed || player.speed || 0;
  const glide=smooth(1.2,19,speed), fast=fu[17], bank=fu[18];
  const bob=sin(clock*2.35), sweep=sin(clock*2.35-.82);
  const climb=Math.atan2(player.vy||0,max(8,player.speed||0));
  const pitch=-.065-glide*(.93+.28*fast)+climb*.58;
  p[0]=1.105+.054*bob*(1-glide)+.065*liftOff;
  (QA[0]=pitch,QA[1]=bank*.10,QA[2]=-bank*.95,quaternion(p,0));
  (QA[0]=-.045*glide,QA[1]=.075+.066*sweep,QA[2]=0,quaternion(p,9));
  (QA[0]=.08*glide,QA[1]=-.18*glide+.045*bob,QA[2]=.14*bank,quaternion(p,11));
  (QA[0]=.30*glide-.20*climb,QA[1]=.08*bank,QA[2]=.13*bank,quaternion(p,16));
  (QA[0]=.43*glide-.25*climb-.04*bob,QA[1]=.12*glide,QA[2]=.21*bank,quaternion(p,17));
  // The near knee lifts as the feet leave the ground. Legs lengthen into the slipstream.
  (QA[0]=(.39+.54*liftOff)*(1-glide)+.04*sweep,QA[1]=0,QA[2]=.095*glide,quaternion(p,1));
  (QA[0]=-.78+.66*glide-.22*liftOff+.075*bob,QA[1]=0,QA[2]=0,quaternion(p,2));
  (QA[0]=-.17-.24*glide,QA[1]=0,QA[2]=0,quaternion(p,3));
  (QA[0]=-.10+.055*bob,QA[1]=0,QA[2]=-.085*glide,quaternion(p,5));
  (QA[0]=-.27+.15*glide+.035*sweep,QA[1]=0,QA[2]=0,quaternion(p,6));
  (QA[0]=-.12-.26*glide,QA[1]=0,QA[2]=0,quaternion(p,7));
  // A broad balancing reach on the left, the other hand held low. Fold in at speed.
  const wide=(.65*glide+.36*liftOff)*(1-.74*fast);
  (QA[0]=.20+(2.23+.28*fast)*glide+.06*bob,QA[1]=-.18*glide,QA[2]=-.07-wide-.22*bank,quaternion(p,13));
  (QA[0]=.32-.17*glide+.08*sweep,QA[1]=0,QA[2]=.13,quaternion(p,14));
  (QA[0]=.12+.09*bob,QA[1]=-.14,QA[2]=.04,quaternion(p,15));
  (QA[0]=-.27-.18*glide+.09*sweep,QA[1]=.12,QA[2]=.13+wide-.21*bank,quaternion(p,21));
  (QA[0]=.39-.22*glide+.06*bob,QA[1]=0,QA[2]=-.13,quaternion(p,22));
  (QA[0]=-.08,QA[1]=.15,QA[2]=.09,quaternion(p,23));
}

export class TravellerMotion {
  constructor(meta,bytes,offset,options={}) {
    this.parent=meta.parents;
    this.count=meta.parents.length;
    this.bind=new Float32Array(meta.joints);
    this.clips={};
    const clipStride=1+4*(meta.clipJoints||this.count), stride=1+4*this.count;
    for(const [name,c] of Object.entries(meta.clips)) {
      // Retain just the samples after the GPU has received the mesh and textures.
      this.clips[name]={frames:c.frames,duration:c.duration,stride:clipStride,data:new Float32Array(bytes,offset+c.offset,c.frames*clipStride).slice()};
    }
    this.pose=new Float32Array(stride);
    this.temp=new Float32Array(stride);
    this.global=new Float32Array(this.count*4);
    this.joints=new Float32Array(this.count*3);
    this.hands=new Hands(meta);
    this.gestures=options.gestures??NEW_GESTURES;
    this.cast=new Cast();
    // each hand's rest frame, its palm centre and its grip (the sword's hilt through the closed fist)
    this.rest=[0,1].map(side=>{
      const r=HAND_REST[side], g=meta.grips?.[side], h=side?23:15, b=this.bind;
      const mid=this.hands.on?meta.digits[side*5+2].j:-1;
      const along=mid>=0?unit3(new Float64Array([b[3*mid]-b[3*h],b[3*mid+1]-b[3*h+1],b[3*mid+2]-b[3*h+2]])):new Float64Array(r.along);
      const palm=ortho(along,new Float64Array(g?g.palm:r.palm));
      const centre=(g?g.centre:r.centre), axis=(g?g.axis:r.axis);
      // (all Float64Array, like every other vector the arm's helpers see: plain arrays among them made their reads
      // generic, and a generic read of a double is boxed)
      // (review 5: across the palm toward the thumb, for the wrist's sideways bend)
      const th=3*meta.names.indexOf(side?'RightHandThumb1':'LeftHandThumb1'), thumb=cross3(along,palm,new Float64Array(3)); unit3(thumb);
      if(th>=0 && (b[th]-b[3*h])*thumb[0]+(b[th+1]-b[3*h+1])*thumb[1]+(b[th+2]-b[3*h+2])*thumb[2]<0) for(let l=0;l<3;l++)thumb[l]=-thumb[l];
      return {along,palm,thumb,offset:new Float64Array([centre[0]-b[3*h],centre[1]-b[3*h+1],centre[2]-b[3*h+2]]),axis:new Float64Array(axis)};
    });
    this.palms=new Float32Array(6); this.before=new Float32Array(6); this.ahead=new Float32Array(6); this.palmN=new Float32Array(6); this.tips=new Float32Array(6);
    this.blade=null;
    this.q=[0,1,2,3,4,5].map(()=>new Float32Array(4));
    this.q6=new Float32Array(4); this.q6r=new Float64Array(4); this.paths=new Float64Array(24).fill(0).map((_,i)=>i%4===3?1:0); this.q7=new Float32Array(4); this.q8=new Float32Array(4);
    this.v=[0,1,2,3,4,5,6,7].map(()=>new Float64Array(3));
    this.v8=[0,1,2,3,4].map(()=>new Float64Array(3));
    this.roll=[0,0]; this.rollN=[0,0]; this.share=new Float64Array(2); this.shareN=new Float64Array(2); this.armWas=new Float64Array(26); this.wl1=new Float64Array(3); this.wl3=new Float64Array(3); this.wl4=new Float64Array(3); this.cw=new Float64Array(3); this.cw2=new Float64Array(3); this.cq1=new Float32Array(4); this.cq2=new Float32Array(4); this.wl2=new Float64Array(3); this.wq=new Float64Array(4); this.wq2=new Float64Array(4); this.wq3=new Float64Array(4); this.wq4=new Float64Array(4); this.armNow=new Float64Array(26); this.poles=[0,1,2,3].map(()=>new Float64Array(4));
    this.feet={at:new Float32Array(6),rot:new Float32Array(8),knee:new Float32Array(6),reach:new Float32Array(2),ox:[0,0],oz:[0,0],lift:[0,0]};
    this.snapshot=new Float32Array(this.pose.length); this.ground=1; this.unsword=1; this.stand=0; this.slopeK=1; this.sinkNow=0; this.landW=0; this.braceE=0; this.braceV=0; this.drape=0; this.runNow=0; this.swingOut=[0,0,0,0]; this.plant=0; this.root=new Float32Array(2); this.airCloth=new AirCloth(); this.airCloth.on=CLOTH_AIR; this.slewMost=.5; this.slewMost=0; this.deepest=.5; this.deepest=0; this.ankleY=new Float32Array(3); this.toeY=new Float32Array(2); this.toeV=new Float64Array(3);
    this.reset();
    // (each ankle's height standing: the lowest the Idle clip takes it, the floor a crouch plants the feet no lower
    // than, so standing as the clip has it is never lifted)
    { const p=this.pose, U=new Float32Array(TRAVELLER_FLOATS), F0=new Float32Array(24), n=32; this.root[0]=this.root[1]=0; this.ankleY[0]=this.ankleY[1]=9; this.toeY[0]=this.toeY[1]=9;
      for(let i=0;i<n;i++){ sample(this.clips.Idle,i/n,p); this.skeleton(U,null,F0); this.ankleY[0]=min(this.ankleY[0],this.joints[10]); this.ankleY[1]=min(this.ankleY[1],this.joints[22]); this.toeY[0]=min(this.toeY[0],this.joints[13]); this.toeY[1]=min(this.toeY[1],this.joints[25]); }
      this.ankleY[2]=1; this.joints.fill(0); }
  }
  reset() {
    this.time=0;this.cycle=0;this.speed=0;this.air=0;this.take=0;this.landing=2;this.force=0;
    this.action=-1;this.press=0;this.weight=0;this.release=1;this.held=false;this.charge=0;
    this.previousFly=false;this.previousGround=true;this.jumpW=0;this.jumpPhase=.3;
    this.cast?.reset();
    this.lag=[0,1,2].map(()=>({x:new Float64Array(3),v:new Float64Array(3),seen:false,px:.5,py:.5,pz:.5}));
    if(this.hands){this.hands.set(0,RELAXED);this.hands.set(1,RELAXED);this.hands.snap();}
  }
  step(dt, pl, fu, world, cam, u, palm=null) {
    // (the elbows' ways as the last frame left them)
    for(let sd=0;sd<2;sd++){ if(this.poles[sd+2][3])this.poles[sd].set(this.poles[sd+2]); this.roll[sd]=this.rollN[sd]; this.share[sd]=this.shareN[sd]; this.swingOut[sd]=this.swingOut[sd+2]; }
    this.armWas.set(this.armNow); this.armNow[24]=this.armNow[25]=0;
    dt=min(.1,max(0,dt)); this.dtNow=dt;
    const c=this.clips, p=this.pose, q=this.temp;
    this.time+=dt;
    const speed=pl.speed||0;
    this.speed+=(speed-this.speed)*(1-Math.exp(-dt*12));
    const run=smooth(2.45,4.5,this.speed), sprint=smooth(5.1,7.6,this.speed); this.runNow=run;
    const length=(2.05+run*.99)*(1-sprint)+3.73*sprint;
    this.cycle=(this.cycle+dt*min(speed,9.5)/length)%1;
    sample(c.Idle,(this.time/c.Idle.duration)%1,p);
    const walk=smooth(.04,1.25,this.speed);
    if(walk>0){
      sample(c.Walk,this.cycle,q);blendAll(p,q,walk);
      if(run>0) { sample(c.Run,this.cycle,q);blendAll(p,q,run); }
      if(sprint>0) { sample(c.Sprint,this.cycle,q);blendAll(p,q,sprint); }
    }
    if(pl.flying && !this.previousFly) this.take=0;
    this.previousFly=pl.flying;
    this.take+=dt;
    if(!pl.onGround && !pl.flying && !pl.swimming) {
      this.air+=dt;
      const jump=.28+.33*sat((5.4-(pl.vy||0))/10.8);
      sample(c.Jump,jump,q);q[0]=min(1.04,q[0]);
      this.jumpPhase=jump; this.jumpW=smooth(0,.22,this.air);   // (over 7 frames: in 3 the arms swung 48 degrees a frame)
      blendAll(p,q,this.jumpW);
    } else {
      this.air=0;
      // (down again, the tucked legs come down over a few frames rather than in one)
      this.jumpW=(this.jumpW||0)*Math.exp(-dt*(pl.flying||pl.swimming?30:6));
      if(this.jumpW>.01){sample(c.Jump,this.jumpPhase,q);q[0]=min(1.04,q[0]);blendAll(p,q,this.jumpW);}
    }
    if(pl.landed>1.9 && !this.previousGround) {
      this.landing=0;this.force=sat((pl.landed-1.6)/9);
    }
    this.previousGround=pl.onGround;
    this.landing+=dt;
    this.brace=0;
    // (the landing's crouch eased in and out at 20/s: leaving the ground mid-crouch (a jump, a ledge) let the hips
    // spring up 27-46 cm in a frame, and touching down swung the legs 40 degrees in one)
    const landing=this.landing<.89 && pl.onGround?this.force*smooth(0,.095,this.landing)*(1-smooth(.32,.89,this.landing))*(1-.52*run):0;
    this.landW+=(landing-this.landW)*(1-Math.exp(-dt*10));
    if(this.landW>.002){
      sample(c.Landing,(39+min(1,this.landing/.89)*44)/(c.Landing.frames-1),q);
      q[0]=min(q[0],1.08);
      blendAll(p,q,this.landW);
      // a hard landing: a hand goes down to the ground
      if(pl.onGround) this.brace=landing*smooth(.45,.8,this.force);
    }
    const fly=sat(pl.flyBlend || 0);
    if(fly>0){
      soar(q,pl,fu,this.time,1-smooth(.1,.86,this.take));
      blendAll(p,q,smooth(0,1,fly));
    }
    const sword=fu[8]>.01;
    // the brace as the body takes it: critically damped (14/s) toward the landing's, nothing with the sword out or in the
    // air (so drawing the sword, a jump or a ledge eases it out rather than cutting it), and less while the braced arm
    // leads a cast (H2 review 1, 3, 4)
    { const c=this.cast, lead=this.gestures&&c.kind>=0&&c.lead===0?c.weight:0;
      const want=pl.onGround&&!sword?this.brace*(1-.8*lead):0, w=14, y=this.braceE-want, tmp=(this.braceV+w*y)*dt, ex=Math.exp(-w*dt);
      this.braceE=max(0,want+(y+tmp)*ex); this.braceV=(this.braceV-w*tmp)*ex; }
    // how much a cast's stance may move the legs: standing, on the ground, no sword (each eased, so nothing jumps on
    // take-off, landing or drawing the sword), and less on a slope (the feet move over a level plane)
    const ease=1-Math.exp(-dt*8);
    this.ground+=((pl.onGround?1:0)-this.ground)*ease;
    this.unsword+=((sword?0:1)-this.unsword)*ease;
    this.stand=this.gestures?this.cast.weight*(1-fly)*(1-smooth(.4,1.4,this.speed))*this.ground*this.unsword:0;
    this.slopeK=1-smooth(.14,.36,world?.groundSlope||0);
    if(this.gestures) this.casting(dt,world,cam,pl,fu,u,run,fly,sword);
    else this.gesture(dt,world,cam,pl,fu,u);
    // The hands: what the cast asks for, else relaxed at rest, a loose fist running, the sword hand closed on the hilt.
    if(this.hands.on) {
      const cast=this.gestures?this.cast:null;
      for(let side=0;side<2;side++) {
        this.hands.set(side,RELAXED,FIST,.75*run*(1-fly));
        if(fly>0) this.hands.mix(side,FLAT,.55*fly);
        const a=cast?.arm[side];
        if(a && a.w>.02 && !sword) {
          this.hands.mix(side,a.shape,min(1,a.w*1.6));
          if(a.mix>0) this.hands.mix(side,a.shape2,a.mix*min(1,a.w*1.6));
        }
        this.hands.flutter[side]=a && !sword?a.flutter:0;
      }
      if(palm) this.hands.mix(1,GRIP,palm[3]*sat(fu[8]*2));
      this.hands.step(dt,p,this.time);
    }
    if(palm) {
      const amount=palm[3]*sat(fu[8]*2);
      if(this.gestures && palm.length>=11) {
        // the body turns into the cut: the swing's trunk turn spread down the spine (the hips taking some), and its
        // lean, so the shoulders bring the arm through and the wrist leads the blade
        for(let n=0;n<4;n++) { const i=TRUNK_I[n], share=TRUNK_SHARE[n]; (QA[0]=palm[10]*share*.8*amount,QA[1]=palm[4]*share*amount,QA[2]=0,quaternion(q,i)); this.turn(p,q,i); }
      } else {
        (QA[0]=0,QA[1]=palm[4],QA[2]=0,quaternion(q,11));
        overlay(p,q,11,amount);
      }
      if(palm[5]) {
        const s=sin(palm[5]*.5), c=cos(palm[5]*.5);
        const x=p[1],y=p[2],z=p[3],w=p[4];
        p[1]=c*x+s*z;p[2]=c*y+s*w;p[3]=c*z-s*x;p[4]=c*w-s*y;
      }
    }
    this.snapshot.set(p);
    this.skeleton(u,palm,fu);
    // A hard landing with a hand put down: the hips drop and the back bends over it, the feet kept where they were
    // (a second pass with the legs solved to the first pass's ankles).
    // A cast's stance works the same way: the hips shift over the feet, the feet set apart, a foot steps, a recoil
    // rocks the hips back; only standing (walking and flying keep the clips' and flight's own legs).
    const brace=this.gestures?this.cast.brace:0, stand=this.stand, st=this.cast.stance, F=this.feet;
    // the feet's offsets this frame (set apart and stepped, by how much the stance holds) and the lift each gets from
    // its own movement, so a foot that moves is off the ground while it does
    let moved=0;
    for(let k=0;k<2;k++){
      const ox=st.fx[k]*stand*this.slopeK, oz=st.fz[k]*stand*this.slopeK;
      const speed=dt>1e-4?sqrt((ox-F.ox[k])**2+(oz-F.oz[k])**2)/dt:0;
      F.ox[k]=ox;F.oz[k]=oz;F.lift[k]+=(min(.06,speed*.12)-F.lift[k])*(1-Math.exp(-dt*14));
      moved+=abs(ox)+abs(oz);
    }
    // (H10: the lean into the air, game/bodyair.js: the whole body about the ankles, the feet planted: the hips carried
    // over by the hip's height x sin(lean) and the body turned by it; standing (walking keeps the clips' legs))
    const BA=world&&world.bodyAir, still=pl.onGround&&fly<.01?1-smooth(.4,1.4,this.speed):0;
    const wlF=BA?BA.lean[0]*still:0, wlR=BA?BA.lean[1]*still:0, wl=abs(wlF)+abs(wlR)>1e-9, hipH=this.bind[1];
    const hx=(st.x+st.rx)*stand+hipH*sin(wlR), hz=(st.z+st.rz)*stand-hipH*sin(wlF);
    // (sink: the hips go down over planted feet, knees out; toe: up onto the toes, heels lifting)
    // (the sink as applied changes at 1.2 m/s at most, so leaving the ground mid-crouch does not drop it at once)
    const want=this.cast.body.sink*stand*this.slopeK, most=1.2*dt;
    this.sinkNow+=max(-most,min(most,want-this.sinkNow));
    const sink=this.sinkNow, toe=this.cast.body.toe*stand;
    moved+=abs(hx)+abs(hz)+sink+toe;
    // (each ankle's height standing: a crouch plants the feet no lower than that, review 12; the Landing clip's legs
    // blended in for a crouch took the ankles down 5-10 cm) (review 1: a constant, the Idle clip's own standing ankles, taken at load: learnt from the clips as they played,
    // it took a stride's raised ankles and kept the feet 0.3 m up through a cast after a run)
    // (only when something moves: a held storm or a light field stands as the clips have it, in one pass)
    // (review 13: and while the crouch lasts past the cast's stance, as it eases out after a let-go: the Landing clip's
    // legs, unplanted, put the toes 2.6 cm into the ground)
    const crouchW=this.gestures&&pl.onGround?this.cast.body.crouch*(1-fly):0;
    if(brace>.01 || (stand>.01 && moved>1e-3) || (stand>.01 && this.cast.body.crouch>.005) || crouchW>.005 || wl) {
      const j=this.joints, g=this.global;
      for(let k=0;k<2;k++){const a=k?7:3;
        for(let l=0;l<3;l++){F.at[3*k+l]=j[3*a+l];F.knee[3*k+l]=j[3*a-3+l]-(j[3*a-6+l]+j[3*a+l])*.5;}
        for(let l=0;l<4;l++)F.rot[4*k+l]=g[4*a+l];
        F.reach[k]=sqrt((j[3*a]-j[3*a-6])**2+(j[3*a+1]-j[3*a-5])**2+(j[3*a+2]-j[3*a-4])**2);
        if(brace<.001) F.at[3*k+1]=max(F.at[3*k+1],this.ankleY[k]);   // (not in a brace: its kneel sets the feet)
        F.at[3*k]+=F.ox[k]; F.at[3*k+2]+=F.oz[k]; F.at[3*k+1]+=F.lift[k]+toe;
        // (knees forward over the toes more than out: knees far out stretch the robe between them into a hoop)
        F.knee[3*k]+=(k?1:-1)*min(.12,sink*.5); F.knee[3*k+2]-=sink*2;
        if(brace>.001){
          F.knee[3*k]*=1-brace; F.knee[3*k+2]-=.3*brace;
          if(k===1){
            // (the right knee down: its foot back and up on its toes, the knee pointing down and forward)
            F.at[5]+=(j[2]+hz+KNEEL.back-F.at[5])*brace; F.knee[4]-=KNEEL.knee*brace;
            const a=-KNEEL.heel*brace, r=this.q[5], f=this.q[4];
            r[0]=sin(a*.5);r[1]=0;r[2]=0;r[3]=cos(a*.5);
            f[0]=F.rot[4];f[1]=F.rot[5];f[2]=F.rot[6];f[3]=F.rot[7];
            qmul(r,f,f); for(let l=0;l<4;l++)F.rot[4+l]=f[l];
          }
        }
        if(toe>1e-4){
          // the foot pitched so its toes stay on the ground as the heel lifts (about the body's x axis)
          const a=-Math.asin(min(.9,toe/.13))*.5, r=this.q[5], f=this.q[4];
          r[0]=sin(a);r[1]=0;r[2]=0;r[3]=cos(a);
          f[0]=F.rot[4*k];f[1]=F.rot[4*k+1];f[2]=F.rot[4*k+2];f[3]=F.rot[4*k+3];
          qmul(r,f,f); for(let l=0;l<4;l++)F.rot[4*k+l]=f[l];
        }
      }
      // the second pass starts again from the pose before the first pass's solves (the arms would blend twice)
      p.set(this.snapshot);
      this.root[0]=hx; this.root[1]=hz;
      // a bow from the hips, the whole body over the feet as the first pass planted them (the legs solved to them)
      const hinge=this.cast.body.hinge*stand;
      if(hinge>.001){ (QA[0]=-hinge,QA[1]=0,QA[2]=0,quaternion(this.temp,0)); this.turn(p,this.temp,0); }
      // (and the lean into the air: forward a turn about -x, to the right about -z)
      if(wl){ (QA[0]=-wlF,QA[1]=0,QA[2]=-wlR,quaternion(this.temp,0)); this.turn(p,this.temp,0); }
      // hips drop a little as the feet set apart, and as far as either leg needs to reach its foot from where the
      // hips have moved (a nearly straight leg would otherwise drag its planted foot)
      let drop=.35*abs(F.ox[0]-F.ox[1])*.5+sink-toe;
      for(let k=0;k<2;k++){
        const h=k?5:1, b=this.bind, L=.99*(sqrt((b[3*h+3]-b[3*h])**2+(b[3*h+4]-b[3*h+1])**2+(b[3*h+5]-b[3*h+2])**2)+sqrt((b[3*h+6]-b[3*h+3])**2+(b[3*h+7]-b[3*h+4])**2+(b[3*h+8]-b[3*h+5])**2));
        const across=sqrt((j[3*h]+hx-F.at[3*k])**2+(j[3*h+2]+hz-F.at[3*k+2])**2), up=j[3*h+1]-drop-F.at[3*k+1];
        drop+=max(0,up-sqrt(max(0,L*L-across*across)));
      }
      p[0]-=drop;
      if(brace>.001){
        // (a bow from the hips, the hips back over the heels, and only a little straight drop: the shoulder comes
        // down far enough for the hand to reach the ground, and the knees are not pushed apart into the robe)
        p[0]-=BRACE_BODY.drop*brace; this.root[1]+=BRACE_BODY.back*brace;
        (QA[0]=-BRACE_BODY.hinge*brace,QA[1]=0,QA[2]=0,quaternion(q,0)); this.turn(p,q,0);
        (QA[0]=-BRACE_BODY.bend*brace,QA[1]=0,QA[2]=0,quaternion(q,9)); this.turn(p,q,9);
        (QA[0]=-BRACE_BODY.bend*brace,QA[1]=0,QA[2]=0,quaternion(q,10)); this.turn(p,q,10);
        // (the gaze kept up: the neck and head turned back against the bow, the eyes a little below the horizon)
        const bow=(BRACE_BODY.hinge+2*BRACE_BODY.bend)*brace*BRACE_BODY.gaze*.5;
        (QA[0]=bow,QA[1]=0,QA[2]=0,quaternion(q,16)); this.turn(p,q,16);
        (QA[0]=bow,QA[1]=0,QA[2]=0,quaternion(q,17)); this.turn(p,q,17);
      }
      this.plant=max(brace,stand,wl?still:0,min(1,crouchW*8));
      this.skeleton(u,palm,fu);
      this.plant=0; this.root[0]=this.root[1]=0;
    }
    this.trail(dt,u);
    // (each arm as it is drawn this frame, solved or not, so the first frame a cast solves it turns from there)
    { const Now=this.armNow, g=this.global; for(let side=0;side<2;side++){ const arm=side?21:13; for(let n=0;n<3;n++)for(let l=0;l<4;l++)Now[12*side+4*n+l]=g[4*(arm+n)+l]; Now[24+side]=1; } }
    // the skirt drapes between the knees as far as they are spread past where they stand (a squat with the knees out
    // would stretch it into a hoop following each thigh): shader, Traveller vs
    { const j=this.joints, b=this.bind, gap=abs(j[6]-j[18])-abs(b[6]-b[18]);
      this.drape+=(smooth(.01,.12,gap)-this.drape)*(1-Math.exp(-dt*20));
      u[36]=this.drape;u[37]=u[38]=u[39]=0; }
    // the palms a frame on (the powers run before the traveller each frame, so what they launch from this frame's
    // palm lands where the hand is drawn)
    for(let k=0;k<6;k++)this.ahead[k]=2*this.palms[k]-this.before[k];
    u[0]=pl.x;u[1]=pl.y;u[2]=pl.z;u[3]=pl.yaw;
    u[4]=fu[12];u[5]=fu[13];u[6]=fu[14];u[7]=fu[15];
    u[8]=this.time;u[9]=fly;u[10]=fu[18];u[11]=0;
    const j=this.joints, palms=this.palms;
    // (the light a few centimetres out from each palm, on its open side)
    if(this.gestures) { const N=this.palmN; for(let l=0;l<3;l++){u[12+l]=palms[l]+.04*N[l];u[16+l]=palms[3+l]+.04*N[3+l];} }
    else { u[12]=j[45];u[13]=j[46];u[14]=j[47];u[16]=j[69];u[17]=j[70];u[18]=j[71]; }
    // (ball lightning held: the lead hand's light is the orb itself, HELD.orb over the open palm; u[37] says which hand,
    // 1 left 2 right, and the hand light's core is drawn the orb's size: gpu/wgsl/traveller.js)
    // (and the Ice held: a small crystal of frost the same way, HELD.frost; u[38] the size the core is drawn)
    const kept=this.gestures && this.cast.after<0 ? (this.cast.kind===5 && this.cast.ability==='orb' ? HELD.orb : this.cast.kind===4 ? HELD.frost : null) : null;
    if(kept) {
      const L=this.cast.lead, N=this.palmN, d=kept.r+kept.gap;
      for(let l=0;l<3;l++)u[12+4*L+l]=palms[3*L+l]+d*N[3*L+l];
      u[37]=1+L; u[38]=kept.r;
    }
    u[40]=u[41]=u[42]=u[43]=0;
    if(this.gestures && this.cast.kind>=0) {
      // the stream: from the casting palm toward the aim (Storm held: up, calling; a bolt landing: to the aim)
      const C=this.cast, side=C.lead, a=C.aim, k=3*side;
      let x=a[0]-palms[k], y=a[1]-palms[k+1], z=a[2]-palms[k+2];
      // (the way and how far it is; Storm held: 3 m up; only a Storm strike's stream reaches the aim: w + 2)
      const strike=C.kind===5 && C.ability!=='orb' && C.strike<=.4;
      if(C.kind===5 && C.ability!=='orb' && !strike){x=0;y=3;z=0;}
      u[40]=x;u[41]=y;u[42]=z;u[43]=1+side+(strike?2:0);
    }
    u[24]=this.charge;u[25]=smooth(0,.43,this.release);u[26]=this.action;
    u[27]=fly*smooth(13,41,pl.airSpeed||0);
    // the cloth and hair in the world's air (H9): the air at the hero (world.heroAir, main.js: the PROBE lane), a held
    // fireball's plume, the casting arm
    { const A=world&&world.heroAir||STILL_AIR, F=world&&world.heroFire||null, side=this.gestures&&this.cast.kind>=0?this.cast.lead:-1;
      this.airCloth.step(dt,u,PALETTE_OFFSET,this.joints,A,F,side,AIR_OFFSET); }
  }
  // Sleeves trail fast moves: each is a lightly damped spring driven by how fast the forearm moves in the body's own
  // axes, so running and turning are left to the wind and only gestures show. (The hair had one too, but the hair
  // weighted to the head carries no loose share, so it moved nothing: dropped.)
  trail(dt,u) {
    const j=this.joints, T=this.lag;
    for(let k=0;k<2;k++){
      const at=(k?22:14)*3, l=T[k], o=28+4*k;
      if(!l.seen){l.px=j[at];l.py=j[at+1];l.pz=j[at+2];l.seen=true;}
      const inv=dt>1e-4?1/dt:0, cap=k===2?4:7;
      let vx=(j[at]-l.px)*inv, vy=(j[at+1]-l.py)*inv, vz=(j[at+2]-l.pz)*inv;
      const sp=sqrt(vx*vx+vy*vy+vz*vz); if(sp>cap){vx*=cap/sp;vy*=cap/sp;vz*=cap/sp;}
      l.px=j[at];l.py=j[at+1];l.pz=j[at+2];
      const tau=k===2?.035:.05, most=k===2?.07:.12, w=k===2?11:13, z=.42;
      // (substeps keep the spring stable at any frame time)
      const n=Math.max(1,Math.ceil(dt/.012)), h=dt/n;
      for(let s=0;s<n;s++) for(let a=0;a<3;a++){
        const goal=-(a===0?vx:a===1?vy:vz)*tau;   // (no array made per substep: garbage)
        l.v[a]+=(w*w*(goal-l.x[a])-2*z*w*l.v[a])*h; l.x[a]+=l.v[a]*h;
      }
      // (the state itself held to the reach, and the lag shown only as far as a cast or a brace moves that arm and
      // not while running: the run's own arm swing kept the sleeves at their reach most of a sprint)
      const len=sqrt(l.x[0]*l.x[0]+l.x[1]*l.x[1]+l.x[2]*l.x[2]); if(len>most) for(let a=0;a<3;a++){l.x[a]*=most/len;l.v[a]*=.5;}
      const side=k, gate=(this.gestures?max(this.cast.arm[side].w,side===0?this.cast.brace:0):1)*(1-this.runNow);
      u[o]=l.x[0]*gate;u[o+1]=l.x[1]*gate;u[o+2]=l.x[2]*gate;u[o+3]=0;
    }
  }
  // The palm centres in the world (where the casting hand's effects can start from).
  handsInWorld(pl,out,what=this.palms,direction=false) {
    const c=cos(pl.yaw), s=sin(pl.yaw), q=what;
    for(let k=0;k<2;k++){const x=q[3*k],y=q[3*k+1],z=q[3*k+2],o=direction?0:1;out[3*k]=pl.x*o+c*x-s*z;out[3*k+1]=pl.y*o+y;out[3*k+2]=pl.z*o+s*x+c*z;}
    return out;
  }
  // The cast (game/gestures.js): what the power does, through the arms, the hands and the torso.
  casting(dt,world,cam,pl,fu,u,run,fly,sword) {
    const cast=this.cast;
    // the sword drawn mid-cast: the cast eases out (its arms still solved as they go, its light going with them) and
    // takes no new wishes; once gone it is reset
    if(sword) {
      cast.fade(dt);
      u[15]=cast.arm[0].glow;u[19]=cast.arm[1].glow;u[23]=cast.weight>.004?cast.weight:0;
      if(cast.weight<=.004){cast.reset();u[15]=u[19]=0;u[20]=u[21]=u[22]=u[23]=0;this.action=-1;this.charge=0;}
      // (the body's brace eases out on its own spring, not cut)
      cast.brace=this.braceE*(1-fly);
      return;
    }
    cast.brace=this.braceE*(1-fly);
    // (a new cast forgets which way round the last one's blends went: the shortest way to start)
    if(cast.kind<0) this.castWas=false;
    else if(!this.castWas){ this.castWas=true; for(let i=0;i<24;i++)this.paths[i]=i%4===3?1:0; this.poles[0][3]=this.poles[1][3]=0; }   // (review 10: the elbow's way, too, starts afresh)
    { const j=this.joints, B=cast.braceAt; B[0]=j[36]-BRACE_REACH.out; B[1]=BRACE_REACH.y; B[2]=j[38]-BRACE_REACH.ahead; B[3]=1;
      const F=cast.freeAt; F[0]=j[60]+BALANCE.out; F[1]=j[61]-BALANCE.down; F[2]=j[62]+BALANCE.back; F[3]=1; }
    cast.step(dt,world,pl,cam,this.time);
    const b=cast.body, p=this.pose, t=this.temp;
    // a crouch, from the landing clip, under the arms
    if(b.crouch>.005){ sample(this.clips.Landing,52/(this.clips.Landing.frames-1),t); t[0]=min(t[0],p[0]); blendLegs(p,t,min(.85,b.crouch)*(1-fly)); }
    // the torso turns toward the aim (spread over the spine), leans, the head follows and bows
    const twist=b.twist*(1-.5*fly), lean=(b.lean+cast.stance.lean*this.stand)*(1-fly);
    // (a turn about +x tips the top back, about +y turns the front to the left)
    // (and a turn about +z tips the top to the left: a side bend toward the lead arm)
    const bend=-b.side*(cast.lead?1:-1)*(1-fly);
    for(let n=0;n<3;n++) { const i=SPINE_I[n], share=SPINE_SHARE[n]; (QA[0]=-lean*share,QA[1]=-twist*share,QA[2]=bend*share,quaternion(t,i)); this.turn(p,t,i); }
    (QA[0]=.5*(b.lookUp*.6-b.bow),QA[1]=-.4*b.look,QA[2]=0,quaternion(t,16)); this.turn(p,t,16);
    (QA[0]=.5*(b.lookUp*.6-b.bow),QA[1]=-.3*b.look,QA[2]=0,quaternion(t,17)); this.turn(p,t,17);
    const w=cast.weight;
    u[15]=cast.arm[0].glow*(.72+cast.charge*.45);u[19]=cast.arm[1].glow*(.72+cast.charge*.45);
    if(cast.kind>=0){u[20]=cast.tint[0];u[21]=cast.tint[1];u[22]=cast.tint[2];}
    u[23]=w>.004?w:0;
    this.action=cast.kind;this.charge=cast.charge;this.release=cast.after<0?0:cast.after;
  }
  // p[i] = t[i] (a turn in the parent's frame) after p[i]
  turn(p,t,i) {
    // (in place, no arrays: three made a call were garbage every frame, the lead's rule)
    const k=1+4*i, ax=t[k],ay=t[k+1],az=t[k+2],aw=t[k+3], bx=p[k],by=p[k+1],bz=p[k+2],bw=p[k+3];
    p[k]=aw*bx+ax*bw+ay*bz-az*by; p[k+1]=aw*by+ay*bw+az*bx-ax*bz;
    p[k+2]=aw*bz+az*bw+ax*by-ay*bx; p[k+3]=aw*bw-ax*bx-ay*by-az*bz;
  }
  gesture(dt,world,cam,pl,fu,u) {
    const a=world.castKind??-1, tap=world.castTap??-1;
    const held=a>=0 && a<GESTURES.length, pulse=tap>=0 && tap<GESTURES.length;
    if(held || pulse) {
      const kind=held?a:tap;
      if(kind!==this.action || !this.held){this.press=0;this.weight=min(this.weight,.32);this.charge=0;}
      this.action=kind;this.press+=dt;this.release=0;
      this.weight=min(1,this.weight+dt*7.6);
      if(pulse){this.weight=max(this.weight,.9);this.press=.22;}
    } else {
      this.release+=dt;
      this.weight*=Math.exp(-dt*(this.release<.13?1.8:8.4));
      if(this.weight<.004){this.action=-1;this.weight=0;}
    }
    this.held=held;
    u[15]=0;u[19]=0;u[20]=u[21]=u[22]=u[23]=0;
    if(this.action<0 || fu[8]>.01) return;
    const style=GESTURES[this.action], t=this.temp, p=this.pose;
    this.charge+=((held?sat(world.castCharge||0):0)-this.charge)*min(1,dt*(held?9:4));
    const w=this.weight, strength=this.charge, undulate=sin(this.time*3.8);
    const lift=.09*undulate+.18*strength, attack=1-smooth(.01,.21,this.press);
    const push=(held?0:1-smooth(0,.18,this.release))*.25;
    const view=cam.yaw-pl.yaw, twist=max(-.67,min(.67,-Math.atan2(sin(view),cos(view))))+style[6];
    const up=max(-.54,min(.78,-cam.pitch))+.88*fu[7];
    (QA[0]=-.07*strength-push*.36,QA[1]=twist,QA[2]=.045*undulate,quaternion(t,11));
    overlay(p,t,11,w*.8);
    (QA[0]=.11+up*.38,QA[1]=-style[6]*.78,QA[2]=0,quaternion(t,17));
    overlay(p,t,17,w*.72);
    for(let side=-1;side<=1;side+=2) {
      const i=side<0?13:21, k=side<0?0:3, reach=style[k];
      const effort=smooth(.1,.94,reach);
      (QA[0]=reach+effort*(up+lift+push-.66*attack),QA[1]=-.2*side*effort,QA[2]=side*(style[k+1]-.43+.14*attack),quaternion(t,i));
      (QA[0]=style[k+2]+.66*attack-push,QA[1]=0,QA[2]=-side*.10,quaternion(t,i+1));
      (QA[0]=-.31*effort,QA[1]=side*.17,QA[2]=side*.06,quaternion(t,i+2));
      overlay(p,t,i,w);overlay(p,t,i+1,w);overlay(p,t,i+2,w);
      u[side<0?15:19]=w*max(.14,effort)*(.72+strength*.45+push*2);
    }
    u[20]=style[7];u[21]=style[8];u[22]=style[9];u[23]=w;
  }
  // Retarget the original carry animation in shoulder space. Reach with a bent elbow.
  // A small residual goes to the prop so the mesh never has to stretch to match another rig.
  reach(palm,u,amount) {
    const p=this.pose, q=this.temp, j=this.joints, bind=this.bind;
    const x=palm[0]-j[63],y=palm[1]-j[64],z=palm[2]-j[65],r=PALETTE_OFFSET+20*16;
    const X=u[r]*x+u[r+1]*y+u[r+2]*z, Y=u[r+4]*x+u[r+5]*y+u[r+6]*z, Z=u[r+8]*x+u[r+9]*y+u[r+10]*z;
    const dist=sqrt(X*X+Y*Y+Z*Z), bend=.12+1.52*(1-smooth(.25,.59,dist));
    (QA[0]=bend,QA[1]=0,QA[2]=0,quaternion(q,22));(QA[0]=0,QA[1]=0,QA[2]=0,quaternion(q,23));
    const vy=(bind[70]-bind[67])*1.34, vz=(bind[71]-bind[68])*1.34;
    const a=bind[66]-bind[63]+(bind[69]-bind[66])*1.34;
    const b=bind[67]-bind[64]+vy*cos(bend)-vz*sin(bend);
    const c=bind[68]-bind[65]+vy*sin(bend)+vz*cos(bend);
    const i=1+21*4;
    q[i]=b*Z-c*Y;q[i+1]=c*X-a*Z;q[i+2]=a*Y-b*X;
    q[i+3]=sqrt(a*a+b*b+c*c)*dist+a*X+b*Y+c*Z;
    const len=sqrt(q[i]*q[i]+q[i+1]*q[i+1]+q[i+2]*q[i+2]+q[i+3]*q[i+3]);
    if(len<1e-6)(QA[0]=Math.PI,QA[1]=0,QA[2]=0,quaternion(q,21));
    else for(let k=0;k<4;k++)q[i+k]/=len;
    for(let k=21;k<=23;k++)overlay(p,q,k,amount);
  }
  skeleton(u,palm,fu) {
    const p=this.pose, g=this.global, bind=this.bind, j=this.joints;
    const grip=palm && this.hands.on, amount=palm?palm[3]*sat(fu[8]*2):0;
    for(let b=0;b<this.count;b++){
      const parent=this.parent[b], k=b*4, i=b*3, m=PALETTE_OFFSET+b*16;
      let x=p[k+1],y=p[k+2],z=p[k+3],w=p[k+4];
      if(parent<0) {
        j[i]=this.root[0];j[i+1]=p[0];j[i+2]=this.root[1];
      } else {
        const a=parent*4,r=PALETTE_OFFSET+parent*16;
        const dx=bind[i],dy=bind[i+1],dz=bind[i+2];
        j[i]=u[r]*dx+u[r+4]*dy+u[r+8]*dz+u[r+12];
        j[i+1]=u[r+1]*dx+u[r+5]*dy+u[r+9]*dz+u[r+13];
        j[i+2]=u[r+2]*dx+u[r+6]*dy+u[r+10]*dz+u[r+14];
        if(b===21 && palm) {
          // (the cast's arm first, the sword's reach over it as the cast lets the arm go: drawing the sword mid-cast
          // swung the right arm 90-170 degrees in a frame, review 2)
          const A=this.cast.arm[1], solved=this.gestures&&A.w>.002;
          if(solved) this.solveArm(1);
          this.reach(palm,u,amount*(solved?1-A.w:1));
          if(solved) this.slewArm(1,false,ARM_SLEW.hold);
          x=p[k+1];y=p[k+2];z=p[k+3];w=p[k+4];
        } else if((b===13 || b===21) && this.gestures && this.cast.arm[b===21?1:0].w>.002) {
          this.solveArm(b===21?1:0);
          x=p[k+1];y=p[k+2];z=p[k+3];w=p[k+4];
        } else if((b===1 || b===5) && this.plant>0) {
          this.solveLeg(b===5?1:0,this.plant);
          x=p[k+1];y=p[k+2];z=p[k+3];w=p[k+4];
        } else if(b===23 && grip && this.blade && amount>0) {
          this.closeOnHilt(amount);
          // (the hand closing on the hilt as the sword takes it from a cast turns no faster than a held arm)
          if(this.gestures&&this.cast.arm[1].w>.002) this.slewHand(1,ARM_SLEW.hold);
          x=p[k+1];y=p[k+2];z=p[k+3];w=p[k+4];
        }
        const X=g[a],Y=g[a+1],Z=g[a+2],W=g[a+3];
        const xx=W*x+X*w+Y*z-Z*y, yy=W*y+Y*w+Z*x-X*z, zz=W*z+Z*w+X*y-Y*x;
        w=W*w-X*x-Y*y-Z*z; x=xx;y=yy;z=zz;
      }
      g[k]=x;g[k+1]=y;g[k+2]=z;g[k+3]=w;
      u[m]=1-2*(y*y+z*z);u[m+1]=2*(x*y+w*z);u[m+2]=2*(x*z-w*y);u[m+3]=0;
      u[m+4]=2*(x*y-w*z);u[m+5]=1-2*(x*x+z*z);u[m+6]=2*(y*z+w*x);u[m+7]=0;
      u[m+8]=2*(x*z+w*y);u[m+9]=2*(y*z-w*x);u[m+10]=1-2*(x*x+y*y);u[m+11]=0;
      for(let l=0;l<3;l++)u[m+12+l]=j[i+l]-u[m+l]*bind[i]-u[m+4+l]*bind[i+1]-u[m+8+l]*bind[i+2];
      u[m+15]=1;
    }
    // the palm centres (in a closed hand: where the hilt passes)
    const c=this.palms, v=this.v[7];
    if(this.plant===0) this.before.set(c);
    for(let side=0;side<2;side++) {
      const h=side?23:15, q=this.q[5];
      q[0]=g[4*h];q[1]=g[4*h+1];q[2]=g[4*h+2];q[3]=g[4*h+3];
      rotate(q,this.rest[side].offset,v);
      for(let l=0;l<3;l++)c[3*side+l]=j[3*h+l]+v[l];
      rotate(q,this.rest[side].palm,v);
      for(let l=0;l<3;l++)this.palmN[3*side+l]=v[l];
      // the index finger's last joint, a little out along it (v1: the palm)
      const tip=this.hands.on?(side?37:27):-1;
      if(tip>=0){q[0]=g[4*tip];q[1]=g[4*tip+1];q[2]=g[4*tip+2];q[3]=g[4*tip+3];rotate(q,this.rest[side].along,v);for(let l=0;l<3;l++)this.tips[3*side+l]=j[3*tip+l]+v[l]*.035;}
      else for(let l=0;l<3;l++)this.tips[3*side+l]=c[3*side+l];
    }
    if(grip) for(let k=0;k<3;k++)fu[20+k]=palm[3]*(c[3+k]+GRIP_ALONG*this.blade[k]-palm[k]);
    else if(palm)for(let k=0;k<3;k++)fu[20+k]=palm[3]*(j[69+k]+.34*(j[69+k]-j[66+k])-palm[k]);
  }
  // Two bones to a wrist place with the elbow toward a pole, then the hand to a finger direction and palm direction.
  // The upper arm and forearm keep the elbow's hinge; half the hand's roll goes to the forearm so the wrist never
  // wraps. Blended over the animation by the arm's weight.
  solveArm(side) {
    const A=this.cast.arm[side], arm=side?21:13, sh=arm-1, b=this.bind, j=this.joints, g=this.global, p=this.pose, v=this.v, q=this.q;
    const S=this.v8[4], m=side?1:-1; S[0]=j[3*arm];S[1]=j[3*arm+1];S[2]=j[3*arm+2];
    const ua=v[0], fa=v[1];
    for(let l=0;l<3;l++){ua[l]=b[3*arm+3+l]-b[3*arm+l];fa[l]=b[3*arm+6+l]-b[3*arm+3+l];}
    const la=sqrt(ua[0]*ua[0]+ua[1]*ua[1]+ua[2]*ua[2]), lb=sqrt(fa[0]*fa[0]+fa[1]*fa[1]+fa[2]*fa[2]); unit3(ua);unit3(fa);
    // the wrist goes from where the animation has it toward the wish by the arm's weight, and the solve is given to the
    // arm early (by 0.3 of the weight): blending the turns themselves at a partial weight, between an arm hanging and
    // an arm raised, swung the wrist out behind the back on its way up (review 1)
    const C=this.cw, Qa=this.cq1, Qf=this.cq2, wr=smooth(0,.3,A.w);
    Qa[0]=g[4*sh];Qa[1]=g[4*sh+1];Qa[2]=g[4*sh+2];Qa[3]=g[4*sh+3];
    for(let l=0;l<4;l++)Qf[l]=p[1+4*arm+l]; qmul(Qa,Qf,Qa);
    rotate(Qa,ua,C); for(let l=0;l<3;l++)C[l]=S[l]+C[l]*la;
    for(let l=0;l<4;l++)Qf[l]=p[5+4*arm+l]; qmul(Qa,Qf,Qa);
    rotate(Qa,fa,this.cw2); for(let l=0;l<3;l++)C[l]+=this.cw2[l]*lb;
    // the wrist stays outside the body (and the hand's length more in front of it)
    const W=this.v8[3]; for(let l=0;l<3;l++)W[l]=C[l]+(A.p[l]-C[l])*A.w;
    W[1]-=this.sinkNow*A.w;      // (the hands go down with the hips as a cast sinks: they were out of reach above a deep sink)
    this.keepOut(W,.06);
    (A.target||(A.target=new Float64Array(3))).set(W);     // (where the wrist is solved to, after all that: the tests)
    const dT=v[2]; for(let l=0;l<3;l++)dT[l]=W[l]-S[l];
    let d=sqrt(dT[0]*dT[0]+dT[1]*dT[1]+dT[2]*dT[2]); unit3(dT);
    d=max(abs(la-lb)+.03,min((la+lb)*.992,d));
    // the elbow: down, out and a little back, or out when the hand is high
    const high=smooth(1.45,1.9,A.p[1]), pole=v[3];
    pole[0]=m*(.65+.3*high);pole[1]=-.6*(1-high)-.05;pole[2]=.3*(1-high)-.15*high;
    // (the palm turns the elbow too, so the shoulder takes part of the hand's roll: palm down, the elbow out; palm
    // up, the elbow in toward the side)
    pole[0]+=m*-.5*A.palm[1];
    unit3(pole);
    // (a pole along the arm fixes no plane: toward a second one as it nears that, smoothly)
    const along=abs((pole[0]*dT[0]+pole[1]*dT[1]+pole[2]*dT[2]));
    if(along>.9){
      const k=smooth(.9,.99,along), down=abs(dT[1])<.9;   // (the second pole straight down, or out to the side: no array made)
      pole[0]+=((down?0:m)-pole[0])*k; pole[1]+=((down?-1:0)-pole[1])*k; pole[2]+=(0-pole[2])*k;
      unit3(pole);
    }
    ortho(dT,pole);
    const cosA=max(-1,min(1,(la*la+d*d-lb*lb)/(2*la*d))), sinA=sqrt(1-cosA*cosA);
    const e=v[4], ft=v[5], hinge=v[6];
    // an elbow that would sink into the body swings out instead
    const E=this.v8[2];
    for(let l=0;l<3;l++)E[l]=S[l]+la*(cosA*dT[l]+sinA*pole[l]);
    // (by how deep it would go, eased at 12/s from last frame's: a hard switch popped the elbow 60 degrees in a frame)
    { this.keepOut(E,.05,true); const want=smooth(0,.2,this.deepest), was=this.swingOut[side];
      const k=was+(want-was)*(1-Math.exp(-this.dtNow*12)); this.swingOut[side+2]=k;
      if(k>.001){ pole[0]+=m*1.4*k; ortho(dT,pole); } }
    // (the elbow's way turns at most POLE_TURN rad/s (0.3 a frame at 30 fps), against last frame's as the arm is solved
    // more than once a frame: a palm turned over, or a hand sweeping overhead, would roll the upper arm right round in
    // a frame; review 10: a rate, alike at any frame rate)
    { const L=this.poles[side], N=this.poles[side+2], most=POLE_TURN*this.dtNow;
      if(L[3]){ const gap=Math.acos(max(-1,min(1,(L[0]*pole[0]+L[1]*pole[1]+L[2]*pole[2]))));
        if(gap>most){ const k=most/gap; for(let l=0;l<3;l++)pole[l]=L[l]+(pole[l]-L[l])*k; ortho(dT,pole); } }
      N[0]=pole[0];N[1]=pole[1];N[2]=pole[2];N[3]=1; }
    for(let l=0;l<3;l++)e[l]=la*(cosA*dT[l]+sinA*pole[l]);
    for(let l=0;l<3;l++)ft[l]=dT[l]*d-e[l];
    unit3(e);unit3(ft);cross3(pole,dT,hinge);unit3(hinge);
    const rest=cross3(ua,FORWARD,this.v8[0]);unit3(rest);
    const w1=this.v8[1], w2=this.v8[2], copy=copy3;
    const Garm=frames(ua,ortho(ua,copy(rest,w1)),e,ortho(e,copy(hinge,w2)),q[0]);
    const Gfore=frames(fa,ortho(fa,copy(rest,w1)),ft,ortho(ft,copy(hinge,w2)),q[1]);
    const R=this.rest[side], palmT=ortho(A.along,copy(A.palm,this.v8[3]));
    const Ghand=frames(R.along,R.palm,A.along,palmT,q[2]);
    // the hand's roll about the forearm, half taken by the forearm: the angle about the forearm from where the rest
    // palm would face on the untwisted forearm to where the palm is asked to face, both seen across the forearm (a
    // twist read from the whole hand turn is unsteady when the wrist bends far). Unwrapped against last frame's and at
    // most 20 degrees a frame; kept as it was while the palm faces along the forearm.
    const now=rotate(Gfore,R.palm,this.v8[2]), ax=ft;
    const a1=(now[0]*ax[0]+now[1]*ax[1]+now[2]*ax[2]), a2=(palmT[0]*ax[0]+palmT[1]*ax[1]+palmT[2]*ax[2]);
    const px=now[0]-ax[0]*a1, py=now[1]-ax[1]*a1, pz=now[2]-ax[2]*a1, tx=palmT[0]-ax[0]*a2, ty=palmT[1]-ax[1]*a2, tz=palmT[2]-ax[2]*a2;
    const crossDot=(py*tz-pz*ty)*ax[0]+(pz*tx-px*tz)*ax[1]+(px*ty-py*tx)*ax[2];
    const was=this.roll[side];
    let roll=was;
    if(sqrt(px*px+py*py+pz*pz)>.25 && sqrt(tx*tx+ty*ty+tz*tz)>.25){
      roll=Math.atan2(crossDot,px*tx+py*ty+pz*tz);
    }
    this.rollN[side]=roll;
    // (review 3: the forearm's share of the roll is what is held to a rate, ROLL_TURN / 2 rad/s, toward half the roll
    // as it is (-pi..pi), not the roll itself: wound on and wrapped at 1.5 turns, the share jumped 115 degrees in a
    // frame while the hand stood still)
    const wasS=this.share[side], wantS=max(-1.22,min(1.22,roll*.5)), mostS=ROLL_TURN*.5*this.dtNow;
    const share=wasS+max(-mostS,min(mostS,wantS-wasS)); this.shareN[side]=share;
    const tw=q[3], sn=sin(share*.5); tw[0]=ft[0]*sn;tw[1]=ft[1]*sn;tw[2]=ft[2]*sn;tw[3]=cos(share*.5);
    qmul(tw,Gfore,Gfore);
    const gs=q[3]; gs[0]=-g[4*sh];gs[1]=-g[4*sh+1];gs[2]=-g[4*sh+2];gs[3]=g[4*sh+3];
    const local=q[4], t=this.temp;
    qmul(gs,Garm,local); t.set(local,1+4*arm);
    qmul(qconj(Garm,gs),Gfore,local); t.set(local,5+4*arm);
    this.steady(p,1+4*arm,t,1+4*arm,wr,side*3); this.steady(p,5+4*arm,t,5+4*arm,wr,side*3+1);
    // the hand blended as it is seen, not in its parent's frame: the animation's hand and the asked hand turn into
    // each other along the shortest way in the world, whatever the forearm under it is doing as it blends
    const G=this.q6, H=this.q7;
    G[0]=g[4*sh];G[1]=g[4*sh+1];G[2]=g[4*sh+2];G[3]=g[4*sh+3];
    const pa=this.q8; for(let l=0;l<4;l++)pa[l]=p[1+4*arm+l]; qmul(G,pa,G);
    for(let l=0;l<4;l++)pa[l]=p[5+4*arm+l]; qmul(G,pa,G);              // the forearm as blended
    for(let l=0;l<4;l++)pa[l]=p[9+4*arm+l]; qmul(G,pa,H);              // the animation's hand
    this.steady(H,0,Ghand,0,A.w,side*3+2);
    qmul(qconj(G,pa),H,local); for(let l=0;l<4;l++)p[9+4*arm+l]=local[l];
    this.slewArm(side,true);
  }
  // a hand's world turn G brought within what a wrist does of its forearm's (Gf) (bind directions: the forearm's fa;
  // the hand's rest frame R), split on the hand's own axes (review 5): flexion and extension within WRIST_FLEX, the
  // sideways bend in the palm's plane within WRIST_RADIAL toward the thumb and WRIST_ULNAR toward the little finger
  // (one angle against the forearm let a hand bend 74 degrees sideways, a waiter's tray). The hand gives way: turned
  // the least way that brings the forearm, seen from the hand, back inside.
  wristIn(Gf,fa,G,R) {
    const W1=this.wl1, A=this.wl2, N=this.wl3, L=this.wl4, Q=this.wq;
    rotate(Gf,fa,W1); rotate(G,R.along,A);
    // (first the whole bend within WRIST_MOST, the shortest way, as before: read past a right angle, the split's flexion
    // wraps from +180 to -180, and a hand folded back in a fast turn flipped 86 degrees in a frame)
    { const c=max(-1,min(1,W1[0]*A[0]+W1[1]*A[1]+W1[2]*A[2])), an=Math.acos(c);
      if(an>WRIST_MOST){ cross3(A,W1,Q); const l=sqrt(Q[0]*Q[0]+Q[1]*Q[1]+Q[2]*Q[2]);
        if(l>1e-6){ const t=(an-WRIST_MOST)*.5, sn=sin(t)/l; Q[0]*=sn;Q[1]*=sn;Q[2]*=sn;Q[3]=cos(t); qmul(Q,G,G); rotate(G,R.along,A); } } }
    rotate(G,R.palm,N); rotate(G,R.thumb,L);
    const a=W1[0]*A[0]+W1[1]*A[1]+W1[2]*A[2], b=W1[0]*N[0]+W1[1]*N[1]+W1[2]*N[2], c=W1[0]*L[0]+W1[1]*L[1]+W1[2]*L[2];
    const flex=Math.atan2(-b,a), dev=Math.asin(max(-1,min(1,-c)));
    const f2=max(-WRIST_FLEX,min(WRIST_FLEX,flex)), d2=max(-WRIST_ULNAR,min(WRIST_RADIAL,dev));
    if(f2===flex && d2===dev) return;
    // the forearm as it may be seen from the hand, in the world as the hand is now; the hand turned to bring it there
    const cd=cos(d2), cf=cos(f2), sf=sin(f2), sd=sin(d2);
    for(let l=0;l<3;l++)A[l]=cd*(cf*A[l]-sf*N[l])-sd*L[l];
    const k=max(-1,min(1,A[0]*W1[0]+A[1]*W1[1]+A[2]*W1[2])), t=Math.acos(k)*.5;
    cross3(A,W1,Q); const l=sqrt(Q[0]*Q[0]+Q[1]*Q[1]+Q[2]*Q[2]);
    if(l>1e-6){ const sn=sin(t)/l; Q[0]*=sn;Q[1]*=sn;Q[2]*=sn;Q[3]=cos(t); qmul(Q,G,G); }
  }
  // No joint of the arm turns faster than a quick arm can (ARM_SLEW, rad/s), from where last frame left it, seen in the
  // world, each joint after its parent: the solve's answer can leap a long way as a hand sweeps past the shoulder or the
  // weight rises fast (into a release, a throw, up to 30 rad/s: H8 and the review; the flips this held back once are
  // handled by the shortest way and the elbow's eased pole). And (wrist) no wrist bends further than WRIST_MOST from
  // its forearm as drawn: a hand asked fingers-up while the forearm was still coming up folded back 175 degrees; the
  // hand may turn past its slew to stay so. Also after the sword's reach takes over a cast's arm.
  slewArm(side,wrist,rate=this.cast.after>=0?ARM_SLEW.release:ARM_SLEW.hold) {
    const arm=side?21:13, sh=arm-1, g=this.global, p=this.pose, b=this.bind, q=this.q, R=this.rest[side];
    const fa=this.v[1]; for(let l=0;l<3;l++)fa[l]=b[3*arm+6+l]-b[3*arm+3+l]; unit3(fa);
    const Was=this.armWas, Now=this.armNow, most=rate*this.dtNow, Gp=this.q6, Gj=this.q7, pa=this.q8, local=q[4];
    Gp[0]=g[4*sh];Gp[1]=g[4*sh+1];Gp[2]=g[4*sh+2];Gp[3]=g[4*sh+3];
    for(let n=0;n<3;n++){
      const i=1+4*arm+4*n, o=12*side+4*n;
      for(let l=0;l<4;l++)pa[l]=p[i+l];
      qmul(Gp,pa,Gj);
      if(Was[24+side]){ this.slewMost=most; this.slew(Gj,0,Was,o); }
      if(n===2 && wrist) this.wristIn(Gp,fa,Gj,R);
      for(let l=0;l<4;l++)Now[o+l]=Gj[l];
      qmul(qconj(Gp,pa),Gj,local); for(let l=0;l<4;l++)p[i+l]=local[l];
      for(let l=0;l<4;l++)Gp[l]=Gj[l];
    }
    Now[24+side]=1;
  }
  // The hand alone held to `rate` (its forearm already drawn this frame).
  slewHand(side,rate) {
    const arm=side?21:13, g=this.global, p=this.pose, Was=this.armWas, Now=this.armNow, o=12*side+8, i=9+4*arm;
    if(!Was[24+side]) return;
    const Gp=this.q6, Gj=this.q7, pa=this.q8, local=this.q[4];
    for(let l=0;l<4;l++){Gp[l]=g[4*(arm+1)+l];pa[l]=p[i+l];}
    qmul(Gp,pa,Gj); this.slewMost=rate*this.dtNow; this.slew(Gj,0,Was,o);
    for(let l=0;l<4;l++)Now[o+l]=Gj[l];
    qmul(qconj(Gp,pa),Gj,local); for(let l=0;l<4;l++)p[i+l]=local[l];
  }
  qcopy(a,i,o){ o[0]=a[i];o[1]=a[i+1];o[2]=a[i+2];o[3]=a[i+3]; return o; }
  // a[i..] turned from b[j..] by at most `most` radians
  // (the most in this.slewMost, not an argument: a double passed into a call that is not inlined is boxed)
  slew(a,i,b,j) {
    const most=this.slewMost;
    let d=a[i]*b[j]+a[i+1]*b[j+1]+a[i+2]*b[j+2]+a[i+3]*b[j+3];
    const sg=d<0?-1:1; d=abs(d);
    const ang=2*Math.acos(min(1,d));
    if(ang<=most) return;
    // slerp from b toward a by most/ang
    const t=most/ang, th=ang*.5, s0=sin((1-t)*th)/sin(th), s1=sin(t*th)/sin(th);
    for(let l=0;l<4;l++)a[i+l]=b[j+l]*sg*s0+a[i+l]*s1;
    const n=sqrt(a[i]*a[i]+a[i+1]*a[i+1]+a[i+2]*a[i+2]+a[i+3]*a[i+3]); for(let l=0;l<4;l++)a[i+l]/=n;
  }
  // A leg to an ankle place (the first pass's), the knee forward, the foot kept as it was turned.
  solveLeg(side,weight) {
    const hip=side?5:1, b=this.bind, j=this.joints, g=this.global, p=this.pose, v=this.v, q=this.q, F=this.feet;
    const S=this.v8[4]; S[0]=j[3*hip];S[1]=j[3*hip+1];S[2]=j[3*hip+2];
    const ua=v[0], fa=v[1];
    for(let l=0;l<3;l++){ua[l]=b[3*hip+3+l]-b[3*hip+l];fa[l]=b[3*hip+6+l]-b[3*hip+3+l];}
    const la=sqrt(ua[0]*ua[0]+ua[1]*ua[1]+ua[2]*ua[2]), lb=sqrt(fa[0]*fa[0]+fa[1]*fa[1]+fa[2]*fa[2]); unit3(ua);unit3(fa);
    const dT=v[2]; for(let l=0;l<3;l++)dT[l]=F.at[3*side+l]-S[l];
    let d=sqrt(dT[0]*dT[0]+dT[1]*dT[1]+dT[2]*dT[2]); unit3(dT);
    // (no tighter than the first pass's own leg: an unmoved leg keeps its knee exactly)
    d=max(abs(la-lb)+.03,min(max((la+lb)*.995,F.reach[side]),d));
    // the knee the way the clip had it (the first pass), so an unmoved leg is the clip's own
    const pole=v[3]; pole[0]=F.knee[3*side];pole[1]=F.knee[3*side+1];pole[2]=F.knee[3*side+2];
    if(sqrt(pole[0]*pole[0]+pole[1]*pole[1]+pole[2]*pole[2])<.01){pole[0]=(side?1:-1)*.25;pole[1]=0;pole[2]=-1;}
    unit3(pole); if(abs((pole[0]*dT[0]+pole[1]*dT[1]+pole[2]*dT[2]))>.98){pole[0]=0;pole[1]=0;pole[2]=-1;} ortho(dT,pole);
    const cosA=max(-1,min(1,(la*la+d*d-lb*lb)/(2*la*d))), sinA=sqrt(1-cosA*cosA);
    const e=v[4], ft=v[5], hinge=v[6];
    for(let l=0;l<3;l++){e[l]=la*(cosA*dT[l]+sinA*pole[l]);ft[l]=dT[l]*d-e[l];}
    unit3(e);unit3(ft);cross3(pole,dT,hinge);unit3(hinge);
    const rest=cross3(ua,BACKWARD,this.v8[0]);unit3(rest);
    const w1=this.v8[1], w2=this.v8[2], copy=copy3;
    const Gthigh=frames(ua,ortho(ua,copy(rest,w1)),e,ortho(e,copy(hinge,w2)),q[0]);
    const Gshin=frames(fa,ortho(fa,copy(rest,w1)),ft,ortho(ft,copy(hinge,w2)),q[1]);
    const Gfoot=q[2]; for(let l=0;l<4;l++)Gfoot[l]=F.rot[4*side+l];
    // (review 13: the foot pitched toe-up about the ankle where the leg put it, as far as keeps its toes no lower
    // than standing (the Idle clip's, taken at load): a crouch's foot went 3-4.5 cm toe-down into the ground. Not in
    // a brace: its kneel sets the feet)
    if(this.cast.brace<.001){
      const tb=3*(hip+3), ab=3*(hip+2), tv=this.toeV, u7=this.v[7];
      u7[0]=b[tb]-b[ab];u7[1]=b[tb+1]-b[ab+1];u7[2]=b[tb+2]-b[ab+2]; rotate(Gfoot,u7,tv);
      // (turned about the body's x axis: in the y-z plane, forward -z, from its angle now to the one that lifts it)
      const ryz=sqrt(tv[1]*tv[1]+tv[2]*tv[2]), under=this.toeY[side]-(S[1]+dT[1]*d+tv[1]);
      if(under>1e-4 && ryz>.02){
        const want=Math.asin(max(-1,min(1,(tv[1]+under)/ryz)))-Math.atan2(tv[1],-tv[2]), r=q[5];
        r[0]=sin(want*.5);r[1]=0;r[2]=0;r[3]=cos(want*.5); qmul(r,Gfoot,Gfoot);
      }
    }
    const gs=q[3]; gs[0]=-g[0];gs[1]=-g[1];gs[2]=-g[2];gs[3]=g[3];
    const local=q[4], t=this.temp;
    qmul(gs,Gthigh,local); t.set(local,1+4*hip);
    qmul(qconj(Gthigh,gs),Gshin,local); t.set(local,5+4*hip);
    qmul(qconj(Gshin,gs),Gfoot,local); t.set(local,9+4*hip);
    for(let k=hip;k<=hip+2;k++)overlay(p,t,k,min(1,weight*4));
  }
  // Push a point (model space) out of the body by `margin`: the torso and the robe below it as an ellipse about the
  // spine (wider and deeper as the robe flares toward the hem), the head as a ball. With `test`, only say how far in.
  keepOut(q,margin,test=false) {
    const j=this.joints, hy=j[1], ny=j[16*3+1];
    let deepest=0;
    if(q[1]<ny+.02) {
      const t=sat((q[1]-hy)/max(.1,ny-hy)), cx=j[0]+(j[48]-j[0])*t, cz=j[2]+(j[50]-j[2])*t;
      const below=max(0,hy-q[1]);
      const rx=(q[1]>ny-.12?.17:.21)+below*.22+margin, rz=.15+below*.20+margin;
      const dx=(q[0]-cx)/rx, dz=(q[2]-cz)/rz, r=sqrt(dx*dx+dz*dz);
      if(r<1){
        deepest=1-r;
        if(!test){
          // out the way it already is from the spine (or forward, from dead centre)
          const k=r>1e-3?1/r:0, ux=r>1e-3?dx:0, uz=r>1e-3?dz:-1;
          q[0]=cx+ux*(r>1e-3?k:1)*rx; q[2]=cz+uz*(r>1e-3?k:1)*rz;
        }
      }
    }
    const hx=j[51],hy2=j[52]+.09,hz=j[53], dx=q[0]-hx, dy=q[1]-hy2, dz=q[2]-hz, r=sqrt(dx*dx+dy*dy+dz*dz), R=.14+margin;
    if(r<R){
      deepest=max(deepest,1-r/R);
      if(!test&&r>1e-4){q[0]=hx+dx/r*R;q[1]=hy2+dy/r*R;q[2]=hz+dz/r*R;}
    }
    // in a brace the thighs too, hip to knee (and the robe over them): the hand went in under the thigh's drape
    if(this.cast.brace>.01) for(let hk=0;hk<2;hk++){ const h=hk?5:1;
      const a=3*h, b=3*h+3, ex=j[b]-j[a], ey=j[b+1]-j[a+1], ez=j[b+2]-j[a+2], el=ex*ex+ey*ey+ez*ez;
      const t=sat(((q[0]-j[a])*ex+(q[1]-j[a+1])*ey+(q[2]-j[a+2])*ez)/max(1e-6,el));
      const cx=j[a]+ex*t, cy=j[a+1]+ey*t, cz=j[a+2]+ez*t, dx=q[0]-cx, dy=q[1]-cy, dz=q[2]-cz, r=sqrt(dx*dx+dy*dy+dz*dz), R=.14+margin;
      if(r<R){
        deepest=max(deepest,1-r/R);
        if(!test&&r>1e-4){q[0]=cx+dx/r*R;q[1]=cy+dy/r*R;q[2]=cz+dz/r*R;}
      }
    }
    this.deepest=deepest;   // (in a field, not returned: a double returned from a call that is not inlined is boxed)
  }
  // a[i..] turned toward b[j..] by w, along the same way round as last frame (slot): two rotations that come to
  // face each other no longer swap which way round the blend goes, which turned a hand right over in a frame
  steady(a,i,b,j,w,slot) {
    const r=this.q6r, ax=a[i],ay=a[i+1],az=a[i+2],aw=a[i+3];
    // r = b * conj(a)
    const bx=b[j],by=b[j+1],bz=b[j+2],bw=b[j+3];
    r[0]=bw*-ax+bx*aw+by*-az-bz*-ay; r[1]=bw*-ay+by*aw+bz*-ax-bx*-az; r[2]=bw*-az+bz*aw+bx*-ay-by*-ax; r[3]=bw*aw+bx*ax+by*ay+bz*az;
    const P=this.paths, k=4*slot;
    // (the way it went last frame, so the blend never swaps sides; back to the shortest way only where the swap
    // cannot show: near no weight or near full weight, where r^w and (-r)^w are nearly the same turn)
    if(r[0]*P[k]+r[1]*P[k+1]+r[2]*P[k+2]+r[3]*P[k+3]<0){r[0]=-r[0];r[1]=-r[1];r[2]=-r[2];r[3]=-r[3];}
    if(r[3]<0 && (w<.06 || w>.94)){r[0]=-r[0];r[1]=-r[1];r[2]=-r[2];r[3]=-r[3];}
    P[k]=r[0];P[k+1]=r[1];P[k+2]=r[2];P[k+3]=r[3];
    // r^w (the long way round when r.w < 0), then times a
    const ang=2*Math.acos(max(-1,min(1,r[3]))), sn=sin(ang*.5), part=ang*w;
    let ux=0,uy=0,uz=0; if(sn>1e-6){ux=r[0]/sn;uy=r[1]/sn;uz=r[2]/sn;}
    const s2=sin(part*.5), c2=cos(part*.5), qx=ux*s2, qy=uy*s2, qz=uz*s2, qw=c2;
    a[i]=qw*ax+qx*aw+qy*az-qz*ay; a[i+1]=qw*ay+qy*aw+qz*ax-qx*az; a[i+2]=qw*az+qz*aw+qx*ay-qy*ax; a[i+3]=qw*aw-qx*ax-qy*ay-qz*az;
    const l=sqrt(a[i]*a[i]+a[i+1]*a[i+1]+a[i+2]*a[i+2]+a[i+3]*a[i+3]); a[i]/=l;a[i+1]/=l;a[i+2]/=l;a[i+3]/=l;
  }
  // The sword hand turns at the wrist so the hilt runs through the closed fist the way the blade points.
  closeOnHilt(amount) {
    const g=this.global, p=this.pose, q=this.q, v=this.v, t=this.temp;
    const fore=q[0]; fore[0]=g[88];fore[1]=g[89];fore[2]=g[90];fore[3]=g[91];
    const local=q[1]; local[0]=p[93];local[1]=p[94];local[2]=p[95];local[3]=p[96];
    const now=qmul(fore,local,q[2]), axis=rotate(now,this.rest[1].axis,v[0]);
    const turn=arc(unit3(axis),this.blade,q[3]);
    qmul(turn,now,now);
    qmul(qconj(fore,q[3]),now,q[4]);
    t.set(q[4],93);
    overlay(p,t,23,amount);
  }
}

// (review 6) Every cast path run once at load, on the hero's own motion before it is shown (on a motion of its own,
// then dropped, the hero's own made 4 kB a frame after: the code had settled on the other's objects), `each` hidden frames a
// path (a power's ability: held, sent and slid, let go, tapped, walked with, with its forms, a ball, strikes): what
// the JIT has not seen yet it runs unoptimized the first time, and that made garbage one run in five. `abilities` is
// powers.js's ABILITIES (passed in: this file does not import the game).
const WARM_FORMS = ['', 'Surge', 'Chain', 'Field: heavy', 'Field: weightless', 'Rewind', 'Slow', 'Fast'];
export function warmCasts(m, abilities, each = 250) {
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), cam = { yaw: 0, pitch: 0 };
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castLetGoAbility: '', castLetGoTap: false, castAbility: '', castForm: '', castSent: false, castBall: false, castStrike: false,
    castStrikeAt: new Float64Array([4, 0, -10]), castThrown: 0, castAim: new Float64Array([3, 0, -12]), castDir: new Float64Array(3),
    heroAir: { wx: 4, wz: -2, w: .5, pullX: 0, pullY: 0, pullZ: 0, gravity: 1 }, heroFire: null };
  let n = 0;
  for (let k = 0; k < 10 && k < abilities.length; k++) for (const a of abilities[k]) {
    const ab = a.key || '', send = a.on === 'send';
    for (let i = 0; i < each; i++, n++) {
      const h = i % 125, second = i >= 125, tap = second && h === 0, held = second ? (h >= 60 && h < 95) : h < 60;
      w.castKind = held ? k : -1; w.castAbility = ab; w.castForm = WARM_FORMS[((n / each) | 0) % WARM_FORMS.length]; w.castCharge = held ? (h % 60) / 60 : 0;
      w.castSent = send && !second && h >= 30 && h < 60; w.castBall = k === 2 && second && held; w.castStrike = k === 5 && held && h % 20 === 10;
      w.castDir[0] = .6; w.castDir[1] = -.8; w.castDir[2] = second ? .7 : 0;
      w.castTap = tap ? k : -1; w.castLetGo = tap || h === (second ? 95 : 60) ? k : -1; w.castLetGoTap = tap; w.castLetGoAbility = ab; w.castThrown = w.castLetGo >= 0 ? 3000 : 0;
      pl.speed = second ? 2.5 : 0; pl.x += pl.speed / 30; w.castAim[0] = 3 + (i % 7); pl.yaw = (i % 360) * .01;
      m.step(1 / 30, pl, fu, w, cam, u);
    }
  }
  // (then stood still till every cast has faded, and the motion reset: the hero starts as if none of it had happened)
  w.castKind = w.castTap = w.castLetGo = -1; w.castSent = w.castBall = w.castStrike = false; w.castThrown = 0; pl.speed = 0;
  for (let i = 0; i < 90; i++, n++) m.step(1 / 30, pl, fu, w, cam, u);
  m.reset();
  return n;
}
