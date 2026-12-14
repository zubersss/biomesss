// What the traveller's hands are drawn holding (H7; the lead's sizes): a held thing is drawn small, in the hand, and
// grows to its own size as it leaves; what it does in the game (how big it hits, burns, floods) is as before, from
// its own size.
//   fireball  in the lead hand's cupped claw: r 0.11 m, its centre `gap` + r out along the palm's normal (its surface
//             `gap` from the skin); let go, drawn growing to its own size over `grow` s
//   water     the ball the Gather holds: a sphere r 0.13 m between the two cupped palms (its centre half way between
//             them); sent, drawn shrinking into the stream over `shrink` s, as the ball itself flies from the aim
//   orb       ball lightning held: a ball of light r 0.08 m `gap` over the lead hand's open palm, turned up under it
// The hands themselves are shaped and placed by game/gestures.js; tools/tests/held.test.mjs checks the palms stay
// 2-6 cm from each surface through every hold.
export const HELD = {
  fireball: { r: 0.11, gap: 0.03, grow: 0.25 },
  water: { r: 0.13, shrink: 0.15 },
  orb: { r: 0.08, gap: 0.04 },
};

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
