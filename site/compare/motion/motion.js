import {picker} from '../picker.js';

// Width, centre x/y, camera pitch, side and overhead extents (metres).
const names = {
  vortex: [28,0,11,.25,31,28,'Look down at the outer edge. Each grain now follows its last turn without jumping past the next position.'],
  centre: [22,0,9.74,.32,22,22,'These are the same 384 grains in a 50 m Gather. Watch how the centre turns between physics updates.'],
  toss:   [39,0,9.74,.29,25,33,'Look down and watch the edge of the ball as it stops. The dashed circle follows the target.'],
  whirl:  [42,0,20,.36,55,43,'Follow the tightening spiral. Look down to see particles leave along a tangent when you let go.'],
  gather: [19,0,4,.38,17,20,'Watch the particles curve inward and keep turning around the centre.'],
  up:     [21,0,13,.18,33,20,'Compare how high the particles rise just before release.'],
  down:   [82,0,1,1.02,75,87,'Crush drives air into the ground. Look down to see the material it carries outwards.'],
  stream: [42,10,2,.78,29,25,'Watch the centre of the stream move past its edges. Some particles settle before the wind stops.'],
};

const q = s => document.querySelector(s);
const buttons = [...document.querySelectorAll('[data-key]')];
const cvs = [...document.querySelectorAll('canvas')];
const play = q('#play'), range = q('input');
const hint = q('.hint').textContent;
let active, hi = false, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame = 44, then = 0, handle = 0, raw;

function plot(cv,j){
 const c=cv.getContext('2d'),w=cv.width,h=cv.height;
 // Fixed scale for the full capture, including the fastest escaping particles.
 const [span,ox,oy,angle,altitude,depth]=names[active];
 const pitch=hi?Math.PI/2:angle,si=Math.sin(pitch),co=Math.cos(pitch);
 const scale=Math.min(w/span,h/(hi?depth:altitude));
 const y0=h*.54+oy*scale*co,x0=w*.5-ox*scale;
 const x=raw[j],n=frame|0;
 c.clearRect(0,0,w,h);
 c.lineWidth=1.5;c.strokeStyle='#accdd71b';c.beginPath();
 for(let i=-40;i<=40;i+=5){
   c.moveTo(x0+i*scale,y0-40*scale*si);c.lineTo(x0+i*scale,y0+40*scale*si);
   c.moveTo(x0-40*scale,y0+i*scale*si);c.lineTo(x0+40*scale,y0+i*scale*si);
 }
 c.stroke();c.strokeStyle='#90bad044';c.setLineDash([6,10]);c.beginPath();
 const radius=active==='vortex'?8:active==='centre'||active==='toss'?6:15;
 const target=active==='toss'?-8+Math.min(16,Math.max(0,n-11))-Math.min(16,Math.max(0,n-55)):0;
 c.ellipse(x0+target*scale,y0,radius*scale,radius*scale*si,0,0,2*Math.PI);c.stroke();c.setLineDash([]);
 const col=j?'105,234,206':'255,181,113';
 const k=scale/256,R=Math.max(2.2,w*.00285);
 c.lineWidth=Math.max(1,w*.0018);
 c.strokeStyle='rgba('+col+',.32)';c.beginPath();
 for(let i=0;i<384;i++){
   let moved=false;
   for(let a=Math.max(0,n-5);a<=n;a++){
     const p=(a*384+i)*3;if(x[p]===-32768){moved=false;continue;}
     const xx=x0+x[p]*k, yy=y0+(x[p+2]*si-x[p+1]*co)*k;
     if(!moved)c.moveTo(xx,yy);else c.lineTo(xx,yy);moved=true;
   }
 }
 c.stroke();
 for(let group=0;group<3;group++){
   c.fillStyle=group===0?'#fffced':'rgba('+col+','+(group===1?.91:.54)+')';c.beginPath();
   for(let i=group;i<384;i+=3){
     const p=(n*384+i)*3;if(x[p]===-32768)continue;
     const xx=x0+x[p]*k, yy=y0+(x[p+2]*si-x[p+1]*co)*k;
     c.moveTo(xx+R,yy);c.arc(xx,yy,R,0,2*Math.PI);
   } c.fill();
 }
}

function draw() {
  if (!raw) return;
  cvs.forEach(plot);
  q('#sec').value = ((Math.floor(frame)+1)/30).toFixed(2)+' s';
  const thrown=active==='toss' && ((frame>=12 && frame<28) || (frame>=56 && frame<72));
  q('#state').value = frame >= 72 ? 'Released' : thrown ? 'Thrown' : 'Casting';
  range.value = Math.floor(frame);
  play.textContent = playing ? 'Pause' : 'Play';
}
function size() {
  for (const c of cvs) {
    c.width = c.clientWidth * 2;
    c.height = c.clientHeight * 2;
  }
  draw();
}
function tick(t) {
  const index = Math.floor(frame);
  frame = (frame + Math.max(0,Math.min(150,t-then)) * .015) % 90;
  then = t;
  if (Math.floor(frame) !== index) draw();
  handle = requestAnimationFrame(tick);
}
function sync() {
  cancelAnimationFrame(handle);
  if (!raw || !playing || document.hidden) return;
  then = performance.now();
  handle = requestAnimationFrame(tick);
}
play.onclick = () => { playing = !playing; draw(); sync(); };
range.oninput = () => { playing = false; frame = +range.value; draw(); sync(); };
q('#view').onclick = () => {
  hi = !hi;
  q('#view').textContent = hi ? 'Side view ↗' : 'Look down ↓';
  draw();
};
addEventListener('resize', size);
document.addEventListener('visibilitychange', sync);
picker({
  buttons,
  select(key) {
    raw = null;
    sync();
    play.disabled = range.disabled = true;
    active = key;
    if (playing) frame = 0;
    q('.note').textContent = names[key][6];
    const toss = key === 'toss';
    q('.hint').textContent = toss ? 'Half speed · Catch the first throw and let the second break apart.' : hint;
    const fine = key === 'vortex' || key === 'centre' || toss;
    q('#versions').hidden = !fine;
    if(fine){
      const demo=key==='vortex'?'tornado':'great';
      const route=toss?'../../?place=prairie&dawn=1&v=1228&demo=throw&grainflow=':
        '../../?place=prairie&dawn=1&v=1224&demo='+demo+'&grainmotion=';
      q('#go').href=route+'1';
      q('#previous').href=route+'0';
      q('#go').textContent=toss?'Try Throw ↗':key==='vortex'?'Try Whirl ↗':'Try Gather ↗';
      return;
    }
    const demo = key === 'whirl' || key === 'gather';
    q('#go').href = '../../?place=prairie&dawn=1' + (demo ? '&demo=' + key : '');
    q('#go').textContent = demo ? 'Try ' + q('[aria-pressed=true]').textContent + ' ↗' : 'Play on the prairie ↗';
  },
  load(key) {
    return Promise.all(['before', 'after'].map(async side => {
      const r = await fetch('tracks-' + key + '-' + side + '.bin');
      if (!r.ok) throw Error('Replay ' + r.status);
      const buffer = await r.arrayBuffer();
      if (buffer.byteLength !== 90 * 384 * 3 * 2) throw Error('Incomplete replay');
      return new Int16Array(buffer);
    }));
  },
  render(pair) {
    raw = pair;
    play.disabled = range.disabled = false;
    size();
    sync();
  },
});
