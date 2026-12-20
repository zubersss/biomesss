import { summarize } from './stats.js';
import { lateThreshold } from './pacer.js';

// Run once before disposing each world. Retain plain numbers and a few
// diagnostic lines so the next map can reuse the frame and GPU buffers.
const clean=(s,n=180)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,n);
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'-';
const stages=['sim: particles','sim: sand and snow','pass: clouds','pass: picture'];

export function summarizeLeg(bench,label,extra=''){
  const info=bench.h.info(),lines=info.lines||[];
  const line=prefix=>clean(lines.find(s=>s.startsWith(prefix)),240);
  const target=info.target||bench._target,refresh=info.refresh||bench._refresh;
  const timers=bench.h.timerNames||[],slots=stages.map(k=>timers.indexOf(k));
  const indices=bench.script.map(()=>[]),play=[];
  // Match the route report's exclusions and deadline. The queue
  // completion time (total) is distinct from the GPU stopwatch (busy).
  for(let i=10;i<bench.n;i++){
    if(bench.mode[i]!==0 || !(bench.interval[i]>0))continue;
    indices[bench.seg[i]].push(i);
    play.push(i);
  }
  function metrics(ids){
    const iv=summarize(ids.map(i=>bench.interval[i]));
    const gpu=summarize(ids.map(i=>bench.busy[i]).filter(ms=>ms>0));
    const lateAt=lateThreshold(target,refresh);
    const late=ids.filter(i=>bench.interval[i]>lateAt).length;
    return {
      frames:iv.n,seconds:iv.n*iv.mean/1000,fps:iv.n?1000/iv.mean:null,
      p95:iv.n?iv.p95:null,max:iv.n?iv.max:null,late,
      hitches:ids.filter(i=>bench.interval[i]>50).length,
      gpuSamples:gpu.n,gpu:gpu.n?gpu.mean:null,gpu95:gpu.n?gpu.p95:null,
      mp:iv.n?summarize(ids.map(i=>bench.res[i])).mean:null
    };
  }
  const rows=indices.map((ids,i)=>{
    const base=i*(timers.length+1),n=bench.legGPU[base];
    // GPU results arrive asynchronously. The per-stage accumulator
    // includes every timed submission, including zeroes on skipped steps.
    const costs=slots.map(k=>k>=0&&n?bench.legGPU[base+1+k]/n:null);
    return {name:clean(bench.script[i].name,48),...metrics(ids),costs};
  });
  const shares=levels=>[0,1,2].map(l=>play.length?
    Math.round(100*play.filter(i=>levels[i]===l).length/play.length):'-').join('/');
  const errors=bench.errors.slice(0,3).map(s=>clean(s));
  if(bench.errors.length>3)errors.push('+'+(bench.errors.length-3)+' more');
  return {
    label:clean(label,60),build:clean(info.build),ended:new Date().toISOString(),
    device:[line('gpu:'),line('screen:'),line('ua:')].filter(Boolean),
    target,refresh,...metrics(play),rows,
    flow:bench.flowSegments?metrics(play.filter(i=>bench.seg[i]<bench.flowSegments)):null,
    page95:play.length?summarize(play.map(i=>bench.js[i])).p95:null,
    quality:clean(info.quality),particles:shares(bench.lvP),simulation:shares(bench.lvS),
    changes:bench.changes.length,
    details:[line('Particle pipeline'),line('Peak carried'),line('Independent grains'),
      line('Grain motion'),line('Wild physics'),
      line('Grain shaders'),line('Surfaces'),...extra.split('\n').map(s=>clean(s,200))].filter(Boolean),
    errors,partial:bench.running||!play.length||rows.some(r=>!r.frames)||
      bench.errors.some(e=>/hidden|interrupted|paused/i.test(e))
  };
}

export function suiteReport(legs,issue=''){
  const partial=!!issue||!legs.length||legs.some(l=>l.partial);
  const frames=legs.reduce((n,l)=>n+l.frames,0),seconds=legs.reduce((n,l)=>n+l.seconds,0);
  const first=legs[0],last=legs[legs.length-1];
  const build=first?.build || (globalThis.BUILD ? globalThis.BUILD.build+' ('+globalThis.BUILD.sha+')' : '?');
  const lines=[
    `=== BIOMES PHONE build ${build} · ${last?.ended||new Date().toISOString()} ===`,
    `${partial?'PARTIAL / INTERRUPTED':'COMPLETE'} · ${legs.length} runs · ${frames} frames in ${fmt(seconds)} s of play · ${fmt(seconds?frames/seconds:null,2)} fps`
  ];
  if(issue)lines.push(clean(issue,360));
  if(!first)return [...lines,'=== end ==='].join('\n');
  if(first)lines.push(...first.device);
  lines.push('First 10 frames per run excluded from cadence. Late = beyond the expected display cadence. Hitches >50 ms.',
    'Stage | s | fps | p95 ms | late % | hitches | MP | GPU ms | particles / sand+snow / clouds / picture ms',
    'GPU stages average all timed frames, including skipped steps. A dash means unavailable.');
  for(const l of legs){
    lines.push('',`-- ${l.label}${l.partial?' (partial)':''} · ${l.ended.slice(11,19)} UTC · ${fmt(1000/l.refresh)} Hz · target ${fmt(l.target)} ms --`);
    if(l.build!==first.build)lines.push('Build '+l.build);
    if(l.device.join()!==first.device.join())lines.push(...l.device);
    const percent=n=>l.frames?fmt(100*n/l.frames,2)+'%':'-';
    lines.push(`${fmt(l.fps,2)} fps · ${l.frames} frames in ${fmt(l.seconds)} s · p95/max ${fmt(l.p95)}/${fmt(l.max)} ms · late ${l.late} (${percent(l.late)}) · ${l.hitches} hitches`,
      `GPU mean/p95 ${fmt(l.gpu)}/${fmt(l.gpu95)} ms (${l.gpuSamples} samples) · page p95 ${fmt(l.page95)} ms · mean ${fmt(l.mp,2)} MP`,
      `Particles full/half/quarter % ${l.particles} · simulation every 1/2/4 frames % ${l.simulation} · ${l.changes} changes`);
    if(l.flow)lines.push('FLOW alone · '+fmt(l.flow.fps,2)+' fps · p95 '+fmt(l.flow.p95)+' ms · '+l.flow.late+' late · '+l.flow.hitches+' hitches');
    if(l.quality)lines.push('Final quality · '+l.quality);
    lines.push(...l.details);
    for(const r of l.rows){
      if(!r.frames){lines.push(r.name+' | no samples');continue;}
      lines.push([r.name,fmt(r.seconds),fmt(r.fps,2),fmt(r.p95),fmt(100*r.late/r.frames,2),r.hitches,
        fmt(r.mp,2),fmt(r.gpu),r.costs.map(v=>fmt(v,2)).join('/')].join(' | '));
    }
    lines.push('Errors · '+(l.errors.join(' · ')||'none'));
  }
  lines.push('=== end ===');
  return lines.join('\n');
}
