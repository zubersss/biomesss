# particles-look: the particles' look once per particle, and soft rims on leaves and petals

## What changed

1. **PARTICLE_LOOK (src/gpu/wgsl/particles.js, new compute shader, 64 per workgroup).** Everything the particle
   vertex shader did that does not depend on the corner now runs once per particle: the kind's colour (glass grit
   included), particleLook and its overrides, the size clamp from the centre's clip w, the fades (puffs and sand near
   the eye, far snow), the streak, sand-streak and tumble facing (the tumble angle is time and the particle's own
   number, never the corner), the light (and the sun through a petal), the haze past 60 m, the mist's banks and the
   clouds between. It writes one card per particle (48 B, `PartCard`, indexed like the particles):
   `side = (right * size.x, shape)`, `rise = (up * size.y, hidden)`, `color = final rgba` (alpha 0 still means a glow).
   Dead particles, faded-out ones and ones wholly behind cloud (the old drop at see-through < 0.002) only get
   `rise.w = 1`.
2. **PARTICLE_DRAW's vertex shader** reads `cards[ii].rise` first (hidden: off screen, nothing else read), then
   `side`, the particle's position and its colour, and only places the corner:
   `toClip(pos + side.xyz * corner.x + rise.xyz * corner.y)`. Since a corner is +-1 this is the same sum as before.
   `own` is still passed (from the particle's kind) though the pixel stage does not read it. The draw no longer
   includes SKY.
3. **Pixel stage: soft rims.** `fw = fwidth(v.uv)` is now the first statement (uniform control flow). The diamond
   (shape 1: leaves, blades, chunks, glass grit) is `d = 1.5|x| + |y|`, `a = clamp((1 - d) / max(1.5 fw.x + fw.y,
   1e-4) + 0.5, 0, 1)`; the petal (shape 5) is `q = x^2 + k y^2` (k = 0.75 below, 1.25 above), `a = clamp((1 - q) /
   max(2 (|x| fw.x + k |y| fw.y), 1e-4) + 0.5, 0, 1)`: a ramp about a pixel wide centred on the old edge, instead of a
   step that made small tumbling leaves and petals twinkle. Other shapes unchanged.
4. **engine.js.** Next to the particle draw pipeline: the cards buffer (`sim.maxParticles * 48` B, STORAGE), a
   binding 3 (vertex, read-only storage) in the draw's group 1, and the compute pipeline 'particles air' with its own
   layouts (group 0: frame UBO + cloud history + sampler, compute-visible, one bind group per history picture; group 1:
   particles read-only, cards read-write). Per frame, right after the flowers' air (so after this frame's cloud history
   and the particles' step), under the draw's own gate (`parts.particles && parts.sim`):
   `dispatchWorkgroups(ceil(sim.particleCount / 64))` with `bgPartAirFrame[cur]`. Timer slot 'pass: particles air'
   appended to the names (nS + 10, `engine._tPartAir`), marked only when the pass runs. The buffer is freed by
   destroy's sweep. src/core/bench.js puts the new slot under 'other' (as the flowers' air).

## Why

In a whole-map storm the pool (65,536) is full, and the draw is 4 vertices per particle: 262k invocations, each
running the kind switch, toClip, the light, hazeOver (airTau, airTint, skyBase), fogBanks when misted, and
cloudsBetween (two skyPicSmooth reads, 4 + 4 texture fetches where there is cloud). Now that work runs 65k times in
a compute pass, and the 262k vertices each read 16-48 B and do one toClip. Hidden particles cost one 16 B read per
vertex, as before (life and kind).

## What the coordinator should check (browser)

- No WGSL could be compiled here: load any place and look for shader errors on 'particles air' and 'particles draw'.
- A/B pictures, base d1ff87e against this branch, same seed and pose (&nofolk), the particles should match within
  1/255 except on leaf, blade, petal and chunk rims (now soft):
  - a whole-map rain (streaks, their fade and haze far off);
  - snow with mist banks laid (the far-snow fade, the fog over flakes: the fogBanks path);
  - a sand storm in the desert (the sand streaks along their flight, the near-eye fade; glass grit if the map has
    broken glass: sea-green tumbling flakes that flash);
  - rain seen through a cloud edge (from above a deck or from inside a cloud: drops behind cloud fade as before and
    the wholly hidden ones are dropped, not drawn as glows);
  - leaves or torn grass in the wind, and petals on the prairie, close and far: same colours and tumble, rims no
    longer twinkling (compare a few frames as a clip, not one still).
- GPU timing: `node tools/phys.cjs tools/tests/heavy-cost.js --url "?place=prairie&nogov&n=20&once=1&passes=1" --w 1204
  --h 540` on both builds: 'pass: picture' should drop in the storm row by more than 'pass: particles air' adds
  (the new slot is in the list only on this branch).
- The governor's particles knob (particleCount = 65536 >> l) and switching particles off (`parts.particles`) both
  still draw and skip as before; no pipeline is made during play (no-compile tests).

## Risks

- Two read-only storage buffers in the particle vertex stage now (was one); fine on core WebGPU (8 per stage).
- Small leaves and petals (2-3 px) are softer, and cover a little more around their tips than the old hard step.
- 3 MB more GPU memory for the cards.
