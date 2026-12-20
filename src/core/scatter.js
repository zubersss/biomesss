// The simulation already reports visible particles and projected coverage.
// Avoid another GPU readback. Keep the pool alive while shedding visible
// work under pressure, so particles do not freeze and pop back into view.
const MAX_HIDE = .32;
const align = n => Math.ceil(n / 64) * 64;

export class ScatterBudget {
  pressure = 0;
  hold = 0;
  lastCount = 0;
  update(sim,scene) {
    const dt = Math.min(.1, Math.max(0,scene.playerDt || 0));
    const target = scene.frameTarget || 1/30;
    const late = dt > (scene.lateAt || target*1.22) || scene.workSeconds > target*.84;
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
    return align(sim.particleCount*(1-MAX_HIDE*this.pressure));
  }
}

// The governor can halve the pool in a single frame. Keep the retiring
// particles moving until the fade has passed their slots. The extra headroom
// at full quality puts the entire fade outside the allocated buffer.
export class ParticleBudget {
  constructor(capacity) {
    this.capacity = this.active = this.previous = capacity;
    this.minimum = align(capacity * (1-MAX_HIDE));
    this.edge = capacity * 1.25;
  }

  update(count, visible, dt) {
    const headroom = Math.max(0, visible - this.minimum) / Math.max(1, this.capacity - this.minimum);
    const goal = visible + .25 * this.capacity * headroom;
    const ratio = Math.exp(2.1 * Math.min(.05, Math.max(0, dt)));
    this.edge = Math.max(this.edge / ratio, Math.min(this.edge * ratio, goal));
    const draw = Math.min(this.capacity, align(this.edge));
    // Grow the simulated population gradually too. Its visible counters
    // control thinning, including while new slots are still fading in.
    this.active = Math.max(draw, Math.min(count, align(this.active * ratio)));
    return draw;
  }

  // Only clear slots leaving the simulation, never the separate grain banks
  // that follow them in the same GPU buffer. Otherwise old effects reappear
  // when the governor recovers, sometimes seconds after their cast ended.
  retire(enc, buffer) {
    if (this.active < this.previous) {
      enc.clearBuffer(buffer, this.active * 32, (this.previous - this.active) * 32);
    }
    this.previous = this.active;
  }
}
