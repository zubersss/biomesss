import {phaseOn,dawn,flightTrails,sandboxV2} from './mobile.js';
export const weatherOn=phaseOn(4,'fx');
const q=new URLSearchParams(typeof location==='undefined'?'':location.search);
export const tempest=weatherOn && (q.get('tempest')==='1'||(dawn&&q.get('tempest')!=='0')) && q.get('aaa')!=='0';
// Fraction of integrated wind travel for the decorative near-field motes.
// Derived from the four maps in tools/colab/results/particle-reference.json.
export const windFit={
  desert: {pollen:.57276, rain:.69427, snow:.67591},
  prairie:{pollen:.54698, rain:.67842, snow:.65570},
  snow:   {pollen:.58328, rain:.68581, snow:.67122},
  jungle: {pollen:.33297, rain:.53387, snow:.46706}
};
export const windProfile=id=>weatherOn && (q.get('windfit')==='1'||(tempest&&q.get('windfit')!=='0')) ? windFit[id] : null;
export const rainDemo=typeof location!=='undefined' && new URLSearchParams(location.search).get('weather')==='storm';
// Probe 52 and the world override are metres/second. Follow rainNow in
// the main simulation. The legacy batch used these as a unit intensity.
export const rainStrength=rate=>Math.max(0,Math.min(1,rate*1300));

// Evaluate headroom at 45 Hz. On a 30 Hz paced display ignore deliberate waits,
// using completed work time and counting missed presentation deadlines instead.
export class WeatherBudget{
  scale=1;
  busy=0;
  stable=0;
  average=1/60;
  update(seconds,work=0,target=1/30,lateAt=target*1.22){
    if(seconds<=0||seconds>.2)return;
    const paced=target>1/45 && seconds<lateAt;
    const cost=paced?(work||1/60):Math.max(seconds,work);
    const high=target>1/45 ? Math.min(target*.76, .0255) : 1/45;
    const low=target>1/45 ? high*.82 : 1/52;
    this.average+=(Math.min(.10,cost)-this.average)*.14;
    if(this.average>high){
      this.stable=0;
      if((this.busy+=seconds)>.38){
        this.scale=Math.max(.25,this.scale-.25);
        this.busy=0;
      }
    }else{
      this.busy=0;
      if(this.average<low && (this.stable+=seconds)>2){
        this.scale=Math.min(1,this.scale+.125);
        this.stable=0;
      }
    }
  }
  prepare(u,s,rain,cold){
    const p=s.player;
    this.update(s.playerDt,s.workSeconds,s.frameTarget,s.lateAt);
    const rate=Math.max(rain||0,s.world.rain||0);
    const wet=rainDemo?1:tempest?rainStrength(rate):Math.max(0,Math.min(1,rate));
    const fly=flightTrails && p.flying?Math.min(1,Math.max(0,(p.airSpeed-5)/27)):0;
    // Replace blind camera-box pollen motes with true environment-sourced 1M particles in sandboxV2.
    const motes=sandboxV2 ? 0 : Math.round((p.onGround?48:0)*(1-wet)*this.scale);
    const streaks=Math.ceil(14*fly*this.scale);
    u[417]=motes;u[418]=streaks;u[419]=cold?-wet:wet;
    u[422]=fly;u[423]=Math.atan2(p.vy||0,Math.hypot(p.vx||0,p.vz||0));
    u[79]=Math.atan2(p.vx||0,-p.vz||0);
    return motes+streaks+Math.round(184*wet*this.scale);
  }
}
