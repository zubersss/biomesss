// Small allocation-free maths. Matrices are column-major Float32Array(16); vectors are plain arrays or typed arrays.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const saturate = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (a, b, x) => { const t = saturate((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrapAngle = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
// Exponential approach that behaves the same at any frame time.
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

const mat4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };

// Perspective for a depth range of 0..1 (WebGPU), right-handed, looking down -Z.
// Reversed (near = 1, far = 0) keeps precision in the distance.
function perspectiveZO(out, fovY, aspect, near, far, reversed = true) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f; out[11] = -1;
  if (reversed) { out[10] = near / (far - near); out[14] = (far * near) / (far - near); }
  else { out[10] = far / (near - far); out[14] = (far * near) / (near - far); }
  return out;
}
// Perspective for a depth range of -1..1 (WebGL).
function perspectiveNO(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}
function lookAt(out, ex, ey, ez, tx, ty, tz, ux = 0, uy = 1, uz = 0) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez); out[13] = -(yx * ex + yy * ey + yz * ez); out[14] = -(zx * ex + zy * ey + zz * ez); out[15] = 1;
  return out;
}
function mul(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}
function invert(out, m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}
// out(3) = m * (x, y, z, 1) with perspective divide.
function transformPoint(out, m, x, y, z) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
  out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
  out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
  return out;
}
// Position the test eye above a shared terrain vertex, using the actual
// GPU height sample. Do not change the collision floor during play.
g.pause(true);
const {camera:c,map:m,scene:s,player:p,gpu,engine:e,world:w}=g;
const dev=gpu.device;
const t=document.createElement('style');
t.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(t);
h.clearBrushes();
const x=m.meta.id==='snow'?1008:(location.search.includes("sunlit")?1764:1728),z=m.meta.id==='snow'?2208:(location.search.includes("sunlit")?1572:1536);
h.look(x+6,z+6,0,1.25,5);
if (!e.aaa.micro && !new URLSearchParams(location.search).has('relief'))throw Error('Missing terrain relief');
const field=await h.read('H'),j=x/m.cell,k=z/m.cell,n=m.n;
const y=(field[j+k*n]+field[j-1+k*n]+field[j+(k-1)*n]+field[j-1+(k-1)*n])*.25;
if(Math.abs(await e.sim.vertexHeight(j,k)-y)>.0001)throw Error('Macro height mismatch');
const results={};
const tm=e.timer, prev=tm?.onResult;
if(tm){
  tm.maxMs=90000;tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture$/.test(k))(results[k]??=[]).push(t[i]);});
}
s.dt=s.playerDt=w.dt=1/30;
e.sim.setSchedule(2);e.landDetail=.65;
async function micro(d,key,pitch){
  c.inspectGround(x,y,z,d,pitch,innerWidth/innerHeight);
  const num=gpu.framesShown;
  e.shown=3-s.dt;w.time=3;
  e.frame(s);await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<250&&gpu.framesShown===num;i++)await new Promise(r=>setTimeout(r,12));
  if(gpu.lost||gpu.errors||gpu.framesShown===num)throw Error('view failed');
  await window.__shot(key);console.log('row',key,d,x,z,y,e.counts.draws,e.counts.tris,e.aaa.groundPack);
}
await micro(1.62,'walk',.65);
await micro(.25,'near',.88);
await micro(.0254,'inch',1.25);
if(tm)tm.onResult=prev;
console.log('row timing',JSON.stringify(results));
return {errors:gpu.errors,results};
