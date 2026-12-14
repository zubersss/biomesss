// What the traveller's hands are drawn holding (H7; the lead's sizes): a held thing is drawn small, in the hand, and
// grows to its own size as it leaves; what it does in the game (how big it hits, burns, floods) is as before, from
// its own size.
//   fireball  in the lead hand's cupped claw: r 0.11 m, its centre `gap` + r out along the palm's normal (its surface
//             `gap` from the skin); let go, drawn growing to its own size over `grow` s
//   water     the ball the Gather holds: a sphere r 0.13 m between the two cupped palms (its centre half way between
//             them); sent, drawn shrinking into the stream over `shrink` s, as the ball itself flies from the aim
//   orb       ball lightning held: a ball of light r 0.08 m `gap` over the lead hand's open palm, turned up under it
//   frost     the Ice held: a small bright crystal of frost r 0.06 m `gap` off the lead palm (the hand light drawn so)
// The hands themselves are shaped and placed by game/gestures.js; tools/tests/held.test.mjs checks the palms stay
// 2-6 cm from each surface through every hold.
export const HELD = {
  fireball: { r: 0.11, gap: 0.03, grow: 0.25 },
  water: { r: 0.13, shrink: 0.15 },
  orb: { r: 0.08, gap: 0.04 },
  frost: { r: 0.06, gap: 0.03 },
  // (H8) what leaves the hand leaves this long after the release (at most 2 frames at 30 fps), when the release's throw has the hand at its fastest
  launch: { lag: 0.067 },
  // (Ice: the blade hand is raised through the hold, over `raise` s from the press; a tap let go before it is up chops
  // from as high as it got, so the ice needs no longer wait than any other power)
  // (review 4: raised up-forward, fingers along the forearm; held to the full raise, the ice waits `point` s more for
  // the chop to turn the fingers down onto the aim)
  ice: { raise: 0.12, point: 0.033 },
};
// (H8) The body's answer to what it throws: a recoil sized by the momentum it sends (kg m/s): a fireball's, of fire at
// `fire` kg/m^3 (the lead's figure) over its volume at its own size and its launch speed; a ball of water's, of water
// over its volume and its speed. The hips are kicked back along the throw by at most `most` m of travel on a
// critically damped spring (`w` 1/s), the back foot taking the weight; GAME FACTOR `p0` (kg m/s): the momentum that
// gives 63 % of the most (a person does not fly back from a 3 m fireball: the kick saturates).
export const RECOIL = { fire: 60, water: 1000, most: 0.15, w: 8, p0: 2500 };
export const momentumOf = (rho, r, speed) => rho * 4 / 3 * Math.PI * r * r * r * speed;
// the kick (m/s into the spring) for a momentum: at most what takes the hips `most` m (the spring's own peak)
export const kickOf = p => RECOIL.most * RECOIL.w * Math.E * (1 - Math.exp(-p / RECOIL.p0));

// The centre of a thing held on one palm: the palm (x, y, z), out along its normal (unit or not) by r + gap.
export function onPalm(palm, normal, what, out = new Float64Array(3)) {
  const l = Math.hypot(normal[0], normal[1], normal[2]) || 1, d = (what.r + what.gap) / l;
  out[0] = palm[0] + normal[0] * d; out[1] = palm[1] + normal[1] * d; out[2] = palm[2] + normal[2] * d;
  return out;
}
// ... and of one held between the two palms (two 3-vectors, or one 6-vector of left then right)
export function between(palms, out = new Float64Array(3)) {
  for (let l = 0; l < 3; l++) out[l] = (palms[l] + palms[3 + l]) * 0.5;
  return out;
}
