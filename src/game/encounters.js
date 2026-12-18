// One optional duel. The world, its powers and its fixed-size effects pools keep
// running as usual. No actor, damage or simulation writes outside an encounter.
import { clamp, lerp, smoothstep, TAU, wrapAngle } from '../core/math.js';
import { FX_ARC, FX_RING, FX_SLASH, FX_SPARKS } from './sword.js';

const elements = ['','Wind','Fire','Water','Gravity','Ice','Storm'];
const forms = ['giant','beast','astral'];
const heights = [4.5, 6, 8.2];
const health = [220, 280, 350];
const reach = [5,14,21];
function roster(biome, rows) {
  return rows.map(([name, weak, element, primary, secondary], index) => ({
    biome, index, id: name.toLowerCase().replaceAll(' ', '-'), name, form: forms[index],
    height: heights[index], radius: heights[index] * 0.32, maxHp: health[index],
    weakness: elements[weak], weak, element, primary, secondary,
  }));
}

// The numeric IDs are the GPU brush kinds, not the indices in the touch menu.
export const BOSSES = {
  prairie: roster('prairie', [
    ['Cinder Sentinel', 3, 2, 'Cinder stomp', 'Falling embers'],
    ['Briarhart', 2, 1, 'Antler rush', 'Briar vault'],
    ['Eclipse', 6, 6, 'Eclipse ray', 'Umbra pulse'],
  ]),
  desert: roster('desert', [
    ['Sun Colossus', 5, 1, 'Dune quake', 'Solar hammer'],
    ['Dune Reaver', 3, 2, 'Pincer rush', 'Stinger dive'],
    ['Hollow Sun', 4, 2, 'Solar lance', 'Corona wave'],
  ]),
  snow: roster('snow', [
    ['Rime Guardian', 2, 5, 'Glacier stomp', 'Icefall'],
    ['Frostfang', 6, 5, 'Frost rush', 'Winter pounce'],
    ['Aurora Wraith', 2, 5, 'Aurora ray', 'Polar wave'],
  ]),
  jungle: roster('jungle', [
    ['Moss Titan', 1, 3, 'Root quake', 'Monsoon hammer'],
    ['Thorn Prowler', 5, 1, 'Talon rush', 'Canopy dive'],
    ['Orchid Void', 6, 3, 'Orchid lance', 'Petal wave'],
  ]),
};

// Time in seconds, distances in metres. A moving attack uses the entire swept
// segment each update so a dropped frame can't let a charge pass through you.
const moves = {
  stomp:  { tell: 1.65, duration: 0.32, r: 10, damage: 22, push: 10 },
  meteor: { tell: 1.30, duration: 0.54, r: 4.8, damage: 19, push: 7 },
  dash:   { tell: 1.28, duration: 0.62, r: 2.3, damage: 17, push: 10 },
  leap:   { tell: 1.05, duration: 0.78, r: 4.7, damage: 21, push: 8 },
  beam:   { tell: 1.23, duration: 0.34, r: 1.85, damage: 14, push: 5 },
  ring:   { tell: 1.35, duration: 2.30, r: 35, damage: 17, push: 7 },
};
function lineDistance(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - ax - dx * u, z - az - dz * u);
}
function arc(sword, x, y, z, r, width, sweep = TAU) {
  sword._fxNow(FX_ARC, 0.40, 2, width, x, y, z, r, -Math.PI / 2, sweep, width);
}
function floor(map, sw, x, z) {
  const h = map.solidAt(x,z);
  return sw?.floorAt ? sw.floorAt(x,z,h) : h;
}

export class Encounters {
  constructor() {
    this.warning = { active: false, kind: '', name: '', x: 0, y: 0, z: 0, r: 0, progress: 0 };
    this.reset();
  }
  reset() {
    this.active = false; this.status = 'idle'; this.boss = null;
    this.playerHp = 100; this.guard = 0; this.warning.active = false;
    this.hit = this.parry = this.impact = false;
    this._age = this._turn = this._volley = this._frost = this._blade = this._burst = 0;
    this._ax = this._az = this._ix = this._iy = this._iz = 0;
  }
  start(biome, index, player, map) {
    const spec = BOSSES[biome]?.[index];
    if (!spec || !Number.isInteger(index) || !map || !player) return false;
    this.reset();
    const b = this.boss = { ...spec, hp: spec.maxHp, phase: 1, hurt: 0, speed: 0,
      action: 'approach', attack: '', progress: 0, x: 0, y: 0, z: 0, yaw: 0 };
    // Prefer a visible spot in front of the player, or turn along the shore
    // when the player summons a ground creature at the edge of the water.
    const distance = 18 + index * 4;
    let best = Infinity;
    for (const delta of [0, 0.33, -0.33, 0.7, -0.7, 1.4, -1.4, Math.PI]) {
      const a = (player.yaw || 0) + delta;
      const x = player.x + Math.sin(a) * distance, z = player.z - Math.cos(a) * distance;
      if (map.inside && !map.inside(x, z, b.radius + 1)) continue;
      const y = map.solidAt(x, z);
      const wet = index !== 2 && map.layers && map._bilinear(map.layers,x,z,4,3) > 0.5;
      const ridge = map.solidAt((player.x+x)/2,(player.z+z)/2) > (player.y+y+b.height)/2;
      const cost = Math.abs(delta) + (wet ? 2 : 0) + (ridge ? 1.1 : 0);
      if (cost < best) { best = cost; b.x = x; b.y = y + (index === 2 ? 2.5 : 0); b.z = z; b.yaw = a + Math.PI; }
    }
    if (!Number.isFinite(best)) { this.reset(); return false; }
    this.active = true; this.status = 'fight';
    this._setAction('approach', 2);
    return true;
  }
  shift(dx, dz) {
    if (!this.boss) return;
    this.boss.x -= dx; this.boss.z -= dz;
    this.warning.x -= dx; this.warning.z -= dz;
    this._ax -= dx; this._az -= dz; this._ix -= dx; this._iz -= dz;
  }
  _setAction(action, seconds) {
    this.boss.action = action; this.boss.progress = 0;
    this._elapsed = 0; this._duration = seconds;
  }
  _damage(amount) {
    const b = this.boss;
    const dealt = Math.min(b.hp, amount * (b.action === 'recover' ? 1.4 : 1));
    b.hp -= dealt;
    b.hurt = Math.min(1, b.hurt + dealt * 0.18);
    b.phase = b.hp <= b.maxHp / 3 ? 3 : b.hp <= 2 * b.maxHp / 3 ? 2 : 1;
    if (b.hp <= 0) {
      // Resolve the win before any pending attack, but keep the rig visible
      // until its fall finishes. Only then should the victory sheet pause play.
      this.warning.active = false;
      this._burst = b.speed = 0;
      this._setAction('defeated',0.76);
    }
    return dealt;
  }
  // Sphere versus upright cylinder, including the suspended astral body.
  strike(x, y, z, radius, damage) {
    if (!this.active || !this.boss.hp || !Number.isFinite(damage) || damage <= 0 || !(radius >= 0)) return 0;
    const b = this.boss, dxz = Math.max(0, Math.hypot(x - b.x, z - b.z) - b.radius);
    return Math.hypot(dxz, y - clamp(y,b.y,b.y+b.height)) <= radius ? this._damage(damage) : 0;
  }
  // Read the actual player strokes, including moving and released spells.
  // A whole-map brush has less leverage than aiming at the creature itself.
  _counter(dt, player, powers) {
    const b = this.boss, sw = powers.sword, a = powers.b;
    let dps = 0, heal = 0;
    for (let i = 0; i < a.length; i += 12) {
      const k = a[i+3], s = a[i+6], mode = a[i+7], r = a[i+2];
      if (!k || !s || r <= 0) continue;
      if (k === 9 && Math.hypot(player.x-a[i],player.z-a[i+1]) <= r) {
        heal = Math.max(heal, Math.min(1,s) * (mode === 4 ? 11 : 4));
      }
      if (k > 6 || (k === 2 && mode === 3)) continue;
      const d = (k === 2 || k === 3 || k === 5)
        ? lineDistance(b.x,b.z,a[i],a[i+1],a[i+8],a[i+9])
        : Math.hypot(b.x-a[i],b.z-a[i+1]);
      if (d > r + b.radius) continue;
      // Lightning does damage once per actual strike, not per brush lifetime.
      if (k === 6) continue;
      let force = 0;
      if (k === 1) force = s / 45;
      if (k === 2) force = mode === 2 ? 0.9 : s / 2150;
      if (k === 3) force = s / 1.7;
      if (k === 4) force = s / (mode === 2 ? 29 : 4);
      if (k === 5) { force = s * 1.25; this._frost = 0.45; }
      const mult = (k === b.weak ? 1.75 : 1) * Math.min(1, 65 / r);
      dps += Math.min(1,force) * (k === 2 ? 14 : 11) * mult;
    }
    this.playerHp = Math.min(100,this.playerHp + heal * dt);
    const hole = powers.hole;
    if (hole?.on && Math.hypot(b.x-hole.x,b.z-hole.z) < hole.reach) dps += 14;
    let damage = Math.min(dps,28) * dt;
    this._blade = Math.max(0, this._blade - dt);
    if (this._blade === 0 && sw?.cuts?.(b.x,b.y,b.y+b.height,b.z,b.radius)) {
      this._blade = 0.24;
      damage += 24;
    }
    for (let k = 0; k < powers.thunder.length; k++) {
      const t = powers.thunder[k];
      if (Math.hypot(b.x - t.x, b.z - t.z) <= b.radius + (t.hit || 5)) {
        damage += (b.weak === 6 ? 32 : 19) * Math.min(1.2,t.power || 1);
        break;
      }
    }
    if (damage > 0) this._damage(damage);
  }
  _prepare(player, map, sw) {
    const b = this.boss, w = this.warning;
    const d = Math.hypot(player.x - b.x, player.z - b.z);
    const secondary = this._turn % 2 === 1;
    const kind = b.index === 0 ? (d > 9 || secondary ? 'meteor' : 'stomp')
      : b.index === 1 ? (secondary ? 'leap' : 'dash')
      : secondary ? 'ring' : 'beam';
    const move = moves[kind], centred = kind === 'stomp' || kind === 'ring';
    this._ax = b.x; this._az = b.z;
    w.kind = b.attack = kind; w.active = true; w.r = move.r; w.progress = 0;
    w.name = (kind === 'meteor' || kind === 'leap' || kind === 'ring') ? b.secondary : b.primary;
    // Lock at the start of the tell. The boss never pivots after a dodge.
    w.x = centred ? b.x : player.x; w.z = centred ? b.z : player.z;
    if (kind === 'dash' && d > 0.1) {
      w.x += (player.x - b.x) / d * 4; w.z += (player.z - b.z) / d * 4;
    }
    if (kind === 'dash' || kind === 'leap') {
      const t = Math.min(1, 36 / (d + 4));
      w.x = clamp(lerp(b.x,w.x,t),b.radius,map.size-b.radius);
      w.z = clamp(lerp(b.z,w.z,t),b.radius,map.size-b.radius);
    }
    w.y = floor(map,sw,w.x,w.z);
    if (kind === 'beam') w.y = player.y + 1;
    if (kind === 'meteor' && player.flying) w.y = player.y;
    b.yaw = Math.atan2(player.x-b.x,b.z-player.z);
    this._struck = false;
    this._setAction('windup', move.tell * (1 - 0.08 * (b.phase - 1)));
  }
  _tell(sw) {
    const b = this.boss, w = this.warning, u = w.progress = b.progress;
    const y = w.y + 0.45;
    if (w.kind === 'dash' || w.kind === 'beam') {
      const beam = w.kind === 'beam';
      sw._fxNow(FX_SLASH, 0.68, 2, 0.07, b.x,b.y+(beam ? b.height * 0.57 : 0.7),b.z,w.x,y,w.z);
    }
    const r = w.kind === 'ring' ? 3 + u * 3 : w.r;
    arc(sw,w.x,y,w.z,r,0.24);
    arc(sw,w.x,y+0.10,w.z,r*0.86,0.32,TAU*u);
    if (w.kind === 'meteor') {
      const h = y + 20 - 10*u;
      sw._fxNow(FX_SLASH,0.4,2,0.33,w.x,h+3,w.z,w.x,h,w.z);
    }
  }
  _impact(x, y, z, kind, player, sw, swept = false) {
    const b = this.boss, w = this.warning, move = moves[kind];
    this._struck = this.impact = true;
    this._ix = x; this._iy = y; this._iz = z;
    this._burst = 0.42;
    const d = Math.hypot(player.x-x,player.z-z), h = player.y-y;
    if (kind === 'beam') {
      // Test the whole ray, including a player flying between emitter and mark.
      const by = b.y + b.height * 0.57;
      const dx = x-b.x, dy = y-by, dz = z-b.z;
      const px = player.x-b.x, py = player.y+1-by, pz = player.z-b.z;
      const t = clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz || 1),0,1);
      if (Math.hypot(px-t*dx,py-t*dy,pz-t*dz) > move.r) return;
    } else {
      if (!swept && d > move.r) return;
      if ((kind === 'stomp' || kind === 'ring') && h > 1.1) return;
      if (kind === 'meteor' && Math.abs(h) > 5) return;
      if ((kind === 'dash' || kind === 'leap') && h > 3) return;
    }
    if (this.guard > 0 || sw.ward?.[3]) {
      this.parry = true;
      sw._fxNow(FX_SLASH,0.18,1,0.32, player.x,player.y+1,player.z,b.x,b.y+b.height*0.5,b.z);
      this._damage(this.guard > 0 ? 32 : 14);
      return;
    }
    this.hit = true;
    this.playerHp = Math.max(0,this.playerHp - move.damage - (b.phase - 1) * 2);
    player.vx += (d > 0.1 ? (player.x-x)/d : Math.sin(b.yaw)) * move.push;
    player.vz += (d > 0.1 ? (player.z-z)/d : -Math.cos(b.yaw)) * move.push;
    if (!player.flying) { player.vy = Math.max(player.vy,move.push*0.5); player.onGround = false; }
    if (this.playerHp <= 0) {
      this.status = 'lost'; this.active = w.active = false;
    }
  }
  _attack(player,map,sw) {
    const b = this.boss, w = this.warning, k = w.kind, u = b.progress;
    const ox = b.x, oz = b.z;
    if (k === 'dash' || k === 'leap') {
      const f = smoothstep(0,1,u);
      b.x = lerp(this._ax,w.x,f); b.z = lerp(this._az,w.z,f);
      const ground = floor(map,sw,b.x,b.z);
      b.y = ground + (k === 'leap' ? Math.sin(u*Math.PI)*4.5 : 0);
      if (k === 'dash') {
        sw._fxNow(FX_SPARKS,u*0.65,2,1,b.x,b.y+0.5,b.z,this._ax,b.y,this._az);
        if (!this._struck && lineDistance(player.x,player.z,ox,oz,b.x,b.z) <= w.r)
          this._impact(b.x,ground,b.z,k,player,sw,true);
      }
    } else if (k === 'ring') {
      const r = w.r*u, d = Math.hypot(player.x-w.x,player.z-w.z);
      arc(sw,w.x,w.y+0.38,w.z,r,1.1);
      if (!this._struck && d <= r+0.55) this._impact(w.x,floor(map,sw,player.x,player.z),w.z,k,player,sw,true);
    } else if (k === 'beam') {
      sw._fxNow(FX_SLASH,0.16 + u*0.54,2,0.55,b.x,b.y+b.height*0.57,b.z,w.x,w.y,w.z);
      if (!this._struck) this._impact(w.x,w.y,w.z,k,player,sw);
    } else if (k === 'meteor') {
      const y = w.y + 10*(1-u*u);
      sw._fxNow(FX_SLASH,0.2,2,0.7,w.x,y+5,w.z,w.x,y,w.z);
    }
    if (u >= 1 && !this._struck && k !== 'ring') this._impact(w.x,w.y,w.z,k,player,sw);
  }
  // Borrow an empty pulse slot after Powers.update. It clears/replaces this
  // transient brush next frame. Never evict a player spell or overwrite aim.
  _aftermath(dt, powers) {
    const b = this.boss, w = this.warning, sw = powers.sword;
    const x = this._ix, y = this._iy, z = this._iz, t = 1 - this._burst/0.42;
    const r = Math.min(9,w.r+1.7);
    sw._fxNow(FX_RING,t,2,1.1,x,y,z,r,0,0);
    sw._fxNow(FX_SPARKS,t,2,1.3,x,y,z,x,y+3,z);
    for (let s = 7; s >= 1; s--) if (!powers.b[s*12+3]) {
      const element = b.element;
      const force = element === 1 ? 45 : element === 2 ? 3600 : element === 3 ? 1.5 : element === 5 ? 3 : 1;
      powers._set(s,x,z,r,element,0,0,force*(1-t),element === 1 ? 1 : 0,x,z,y,element === 5 ? 1.25 : 1);
      break;
    }
    this._burst -= dt;
  }
  update(dt, player, map, powers) {
    this.hit = this.impact = this.parry = false;
    if (!this.active || dt <= 0) return;
    const b = this.boss, sw = powers.sword;
    if (b.action === 'defeated') {
      this._elapsed += dt;
      b.progress = Math.min(1,this._elapsed/this._duration);
      b.hurt = 1-b.progress;
      if (b.progress >= 1) { this.status = 'won'; this.active = false; }
      return;
    }
    const dx = player.x-b.x, dz = player.z-b.z, d = Math.hypot(dx,dz);
    if (d > 180 || Math.abs(b.y-player.y)>140) { this.reset(); return; }
    b.hurt = Math.max(0,b.hurt-dt*2.4);
    this._frost = Math.max(0,this._frost-dt);
    this._counter(dt,player,powers);
    if (!b.hp) return;
    const clock = powers.timeAt(b.x,b.z);
    const step = dt * clamp(clock.scale - 0.65*clock.rewind,0.15,1.35) * (this._frost > 0 ? 0.72 : 1);
    const ox = b.x, oz = b.z;
    this._age += step; this._elapsed += step;
    b.progress = Math.min(1,this._elapsed/this._duration);
    if (b.action === 'approach') {
      b.yaw += wrapAngle(Math.atan2(dx,-dz)-b.yaw)*Math.min(1,step*9);
      const v = clamp((d-reach[b.index])*1.6,-3,6+b.index) * step / (d || 1);
      const side = Math.sin(this._age * 0.88) * (b.index+0.4) * step / (d || 1);
      b.x = clamp(b.x+dx*v-dz*side,b.radius,map.size-b.radius);
      b.z = clamp(b.z+dz*v+dx*side,b.radius,map.size-b.radius);
      b.y = floor(map,sw,b.x,b.z) + (b.index === 2 ? 2.5+0.55*Math.sin(this._age*2) : 0);
      if (b.progress >= 1) this._prepare(player,map,sw);
    } else if (b.action === 'windup') {
      this._tell(sw);
      if (b.progress >= 1) {
        this.warning.active = false;
        this._setAction('attack',moves[b.attack].duration);
      }
    } else if (b.action === 'attack') {
      this._attack(player,map,sw);
      if (this.active && b.hp > 0 && b.progress >= 1) {
        if (b.attack === 'beam' && ++this._volley < b.phase) this._prepare(player,map,sw);
        else { this._turn++; this._volley = 0; this._setAction('recover',1.4 - 0.15*b.phase); }
      }
    } else if (b.action === 'recover' && b.progress >= 1) {
      this._setAction('approach',2.15 - 0.28*b.phase);
    }
    if (!b.hp) return;
    b.speed = Math.hypot(b.x-ox,b.z-oz)/dt;
    if (this._burst > 0) this._aftermath(dt,powers);
  }
}
