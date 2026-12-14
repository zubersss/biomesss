// The player's body at different frame rates and against the land: jump height, long falls, fast flight into a ridge,
// a wall, and the floor read back late from the GPU. node --test tools/tests/player-body.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Player, JUMP, G, FLY } from '../../src/game/player.js';

const still = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false };
const flat = h => ({ solid: h, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, heightAt: () => h, top: 1400 });

function apex(fps) {
  const p = new Player(); p.place(0, 0, 0); const dt = 1 / fps, a = flat(0);
  p.update(dt, { ...still, jumpPressed: true }, 0, a);
  let top = p.y;
  for (let i = 0; i < fps * 3; i++) { p.update(dt, still, 0, a); top = Math.max(top, p.y); }
  return top;
}
test('a jump is as high at 10, 20, 30, 60 and 120 fps (within 1.5 per cent of the true arc)', () => {
  const ideal = JUMP * JUMP / (2 * G);
  const tops = [10, 20, 30, 60, 120].map(apex);
  for (const t of tops) assert.ok(Math.abs(t - ideal) / ideal < 0.015, `apex ${t.toFixed(3)} vs ${ideal.toFixed(3)}`);
  assert.ok(Math.max(...tops) - Math.min(...tops) < 0.02, tops.map(t => t.toFixed(3)).join(' '));
});

test('a long fall tends smoothly to 55 m/s and is the same at 20 and 60 fps', () => {
  const fall = fps => { const p = new Player(); p.place(0, 2000, 0); p.onGround = false; const a = flat(0); const vs = [];
    for (let i = 0; i < fps * 12; i++) { p.update(1 / fps, still, 0, a); if ((i + 1) % fps === 0) vs.push(-p.vy); } return vs; };
  const a = fall(20), b = fall(60);
  assert.ok(a[11] > 50 && a[11] <= 55.01, 'speed after 12 s ' + a[11]);
  assert.ok(a[2] < 30 && a[2] > 25, 'after 3 s it is still gathering speed: ' + a[2]);      // (no drag: 29.4)
  for (let i = 0; i < 12; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.6, `second ${i + 1}: ${a[i]} vs ${b[i]}`);
});

test('fast flight does not pass through a thin tall ridge', () => {
  // a ridge 5 m thick and 300 m tall at x = 100..105, flat land elsewhere at 0
  const ridge = (x, z) => (x > 100 && x < 105 ? 300 : 0);
  const p = new Player(); p.place(0, 20, 0); p.takeOff(); p.fast = true;
  const a = { ...flat(0), heightAt: ridge };
  const push = { ...still, moveY: 1 };
  for (let i = 0; i < 90; i++) { p.update(1 / 30, push, Math.PI / 2, a, 0); assert.ok(!(p.x > 105 && p.y < 300), `through the ridge at frame ${i}: x ${p.x.toFixed(1)} y ${p.y.toFixed(1)}`); }
  assert.ok(p.x <= 100.5, 'held at the foot of the face: x ' + p.x.toFixed(2));
});

test('a gentle slope flown into is still slid up, not stopped', () => {
  const ramp = (x, z) => Math.max(0, (x - 50) * 0.5);
  const p = new Player(); p.place(0, 2, 0); p.takeOff(); p.fast = true;
  const a = { ...flat(0), heightAt: ramp };
  for (let i = 0; i < 60; i++) p.update(1 / 30, { ...still, moveY: 1 }, Math.PI / 2, a, 0);
  assert.ok(p.x > 85, 'went on up the ramp: x ' + p.x.toFixed(1));      // (build 1138 reached 85.0 m; 90.1 now)
  assert.ok(p.y >= ramp(p.x, 0) + FLY.low - 1e-6, 'above it');
});

test('pushed out of a wall, the way into it is lost', () => {
  const p = new Player(); p.place(0, 0, 0); p.vx = 5; p.vz = 1;
  p.hitWall(-0.2, 0);
  assert.equal(p.vx, 0); assert.equal(p.vz, 1);
  p.vx = -3; p.hitWall(-0.2, 0); assert.equal(p.vx, -3);         // (moving away already: untouched)
});
