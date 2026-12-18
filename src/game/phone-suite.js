import { flowScript } from './benchscript.js';
import { CombatRoute } from './bench-combat.js';
import { summarizeLeg, suiteReport } from '../core/bench-summary.js';

// Start with the unchanged 60 s FLOW route. Its desert opening is at
// the oasis, so move onto open sand for the close-range casts.
function fieldRun(place) {
  const script=flowScript(place,true,true);
  const flowSegments=script.length;
  const face=.735, pitch=.55;
  const pull=(t,yaw)=>({t,power:3,hold:.64,area:.16,pitch,yaw});
  if(place==='prairie'){
    for(const hover of [200,300,400]){
      script.push({name:'Field at '+hover+' m',at:[1536,1560],yaw:face,face,pitch:.99,hover,dur:4});
    }
  }
  const close=script.length;
  script.push(
    {name:'Double Gather at 7 m',dur:6,at:[1536,1560],yaw:face,face,pitch,hover:7,
      casts:[pull(.85,face),pull(2.52,face+.34)]},
    {name:'50 m Gather, throw and recapture',dur:8,face,pitch:.36,casts:[
      {t:.2,power:3,hold:4.1,area:1,pitch:.36,slide:3.7,dir:[.42,1]},
      {t:4.95,power:3,hold:2.05,area:1,pitch:.32}]},
    {name:'Traveling Whirl',dur:6,face,pitch:.31,casts:[
      {t:.32,power:0,hold:3.6,area:.29,pitch:.31,slide:2.5,dir:[.65,.85]}]}
  );
  return {place,label:place==='prairie'?'Prairie':'Dunes',script,flowSegments,close};
}

export class PhoneSuite {
  constructor(){
    const combat=new CombatRoute('prairie');
    this.plan=[fieldRun('prairie'),{label:'Prairie combat',place:'prairie',combat,script:combat.script},fieldRun('desert')];
    this.total=this.plan.reduce((n,r)=>n+r.script.reduce((s,seg)=>s+seg.dur,0),0);
    this.results=[];
    this.done=0;
    this.index=0;
    this.issue='';
  }
  get leg(){return this.plan[this.index];}
  get title(){return (this.index+1)+'/'+this.plan.length+' · '+this.leg.label;}
  begin(bench){
    this.lastSecond=-1;
    this.high=0;
    this.pulls=0;
    this.throws=0;
    this.shot=-1;
    this.travel=false;
    this.mode=0;
    this.regrip=false;
    bench.combat=this.leg.combat;
    bench.flowSegments=this.leg.flowSegments;
  }
  // Inspect the actual power state. Reading the script alone would count
  // a missed cast, a black hole or a lift as a successful Gather.
  observe(bench,player,powers){
    this.high=Math.max(this.high,player.altitude);
    if(bench.combat || bench.segIndex<bench.flowSegments)return;
    const mode=powers.particleBall?.data[6]||0;
    if(this.mode!==mode){
      if(mode===1){
        if(bench.segIndex===this.leg.close)this.pulls++;
        else if(this.throws)this.regrip=true;
      }
      if(mode===3){
        // A single launch can persist through several particle updates.
        const shot=powers._tagged('throw');
        if(shot && this.shot!==shot.no){this.shot=shot.no;this.throws++;}
      }
      this.mode=mode;
    }
    if(powers.ability==='tornado' && powers.sent)this.travel=true;
  }
  progress(bench){
    const seconds=Math.floor(this.done+bench.elapsed);
    if(seconds===this.lastSecond)return;
    this.lastSecond=seconds;
    const left=Math.max(0,Math.ceil(this.total)-seconds);
    return this.title+' · '+bench.script[bench.segIndex].name+' · '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }
  collect(bench){
    const {label,combat}=this.leg;
    let detail='';
    if(combat){
      if(!bench.running)bench.errors.push(...combat.issues());
      detail=combat.report().join('\n');
    }else{
      detail='Max height '+Math.round(this.high)+' m · short holds '+this.pulls+'/2 · wide throws '+this.throws+
        ' · second pull '+(this.regrip?'yes':'no')+' · traveling Whirl '+(this.travel?'yes':'no');
      if(!bench.running && (this.pulls!==2 || !this.throws || !this.regrip || !this.travel))
        bench.errors.push('Particle sequence incomplete');
    }
    this.results.push(summarizeLeg(bench,label,detail));
    this.done+=bench.duration;
    this.index++;
  }
  report(issue=''){return suiteReport(this.results,[this.issue,issue].filter(Boolean).join(' · '));}
}
