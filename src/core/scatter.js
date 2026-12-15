// The simulation already reports visible particles and projected coverage.
// Avoid another GPU readback. Keep the pool alive while shedding visible
// work under pressure, so particles do not freeze and pop back into view.
export class ScatterBudget {
  pressure = 0;
  hold = 0;
  lastCount = 0;
  update(sim,scene) {
    const dt = Math.min(.1, Math.max(0,scene.playerDt || 0));
    const target = scene.frameTarget || 1/30;
    const late = dt > target*1.22 || scene.workSeconds > target*.84;
    let seen=0;
    for(let i=1;i<=15;i++) seen+=sim.census[i];
    this.lastCount=seen;
    const load = Math.min(1, Math.max(seen/4000,sim.seeThrough/1.3,sim.puffs/.65));
    if(late && load>.17) this.hold=.34;
    else this.hold=Math.max(0,this.hold-dt);
    const aim=this.hold>0 ? Math.min(1,load*1.6) : 0;
    const k=aim>this.pressure ? Math.min(1,dt*9) : dt*2.4;
    this.pressure+=(aim-this.pressure)*k;
    if(this.pressure<.005) this.pressure=0;
    // Preserve at least half the flower-eligible slots on every tier.
    return Math.ceil(sim.particleCount*(1-.32*this.pressure)/64)*64;
  }
}
