# Public cloud repositories: what was checked and what to take (2026-12-04)

The owner asked to use other people's public GitHub repositories where they fit the game and the phone, and to
find the one "best and safest when it comes to security" for the clouds: density and the clouds' physical
reaction (to the powers and particles). Nine repositories were looked at; four were reviewed in depth by
read-only agent reviews (nothing from them was built, installed or run). Reviewed commits are pinned below.

**Pick: [Bonkahe/SunshineClouds2](https://github.com/Bonkahe/SunshineClouds2)** (MIT, (c) 2025 David House;
reviewed at a73a80b08fb3). Taken as ideas rewritten in our own WGSL, never as files: no code, binary, texture or
dependency of theirs enters the game. Credit it in NOTES.md when the work lands.

## Why nothing is taken whole
At the phone's floor the cloud march is 344 x 137 rays (0.047 MP; the 0.19 MP figure is the half-size history),
so today's clouds pass, 2.34 ms of work at full clock, is about 50 ns a ray at 30 steps and 3 light steps. Every
renderer reviewed costs 2-3x that or more at our size, and none keeps what ours does: the weather systems, decks,
towers, the simulation's air box, the powers' reactions (cloudMove, stormAt) and the fixed cloud height.

## What to build from the pick (in our WGSL, each 20-40 lines)
1. **Signed effectors driven by the powers** (their `sampleEffectorAdditive`, SunshineCloudsCompute.glsl:130-139):
   heat, fire and lightning take density away (holes in decks); a lift, a storm and called rain add it. The CPU
   passes the 4 nearest in the clouds' uniforms (+16 floats); evaluated only while a power acts on the clouds
   (R.slab.z), as cloudMove is. About 0 ms idle, +0.03-0.08 ms while active.
2. **A lasting edit map** (their painted mask, Dock/MaskDrawingCompute.glsl, made persistent): a world-anchored
   rg8 texture, 256^2 at 84 m a texel, painted by a small compute brush where a power reaches the cloud layer;
   edits fade over minutes, drift with the wind, and Reset clears them. One extra 2D read per primary sample
   (+0.07-0.15 ms), skipped while the map is empty (a CPU flag); bound in the march's own bind group (the frame's
   bind group is unchanged).
3. **A cloud-density probe** (their CPU density queries, SunshineClouds.gd:175, 829): density at up to 32 points
   through the folk-probe read-back (about 0.005 ms), so folk, particles and powers can react to the cloud
   overhead; the particle compute may call cloudAt directly instead.
4. Optional, only if paid back elsewhere: a curl warp from a 32^3 texture we make ourselves (+0.1-0.2 ms).

**Cloud-height rule:** effectors and edits act on `cov`/`d` after `weatherAt` and are multiplied by `prof`; they
never feed `C0` (a deck lowers `base` by up to 120 m, clouds.js:130, 176). F.sky[3].x and R.slab are untouched.

**Never** run or copy their SunshineTest.exe / .console.exe / .pck (a committed Windows build that cannot be
checked against the source), the `.vs/` folder (Copilot index databases, a local D:\ path), or their noise
images (curl_noise_varied.tga and others, of no stated origin).

## Runner-up for later: takram three-geospatial clouds
[takram-design-engineering/three-geospatial](https://github.com/takram-design-engineering/three-geospatial),
packages/clouds (MIT, (c) 2024 Shota Matsuda; its LICENSE lists permissive third-party code: vtHawk, MJP,
Hillaire MIT, GLM; reviewed at b012ad06d858). The cleanest and most reputable repository (signed commits, no
eval or network code in the shaders), but no run-time reaction at all. Two techniques would make our clouds
**cheaper**: (a) Beer-shadow-map style long-range sunlight stored in the unused g/b/a channels of shadow layer 2
(replacing light steps 2-3 with one fetch: march -0.25 to -0.5 ms, shadow +0.01-0.05), (b) fewer light steps
with distance (-0.1 to -0.3 ms). Do not copy structuredSampling.glsl (cites a Shadertoy, default licence
CC BY-NC-SA). Skip stbn.bin (no stated source).

## Reference only
- [joshbrew/webgpu_realtime_clouds](https://github.com/joshbrew/webgpu_realtime_clouds) (MIT; reviewed at
  67a87517d593): pure WebGPU, but never measured on a phone (RTX 40 only: 14-90 ms on horizon views), a 2D fluid
  sim 12 days old and untested, very large commit drops. Two ideas worth rewriting: a sharpening (MacCormack-style,
  clamped) advection for our 3D air box (+0.03-0.06 ms), and condensation that depends on uplift, shear and sinking
  air (arithmetic only). Its "hash without sine" is David Hoskins' (MIT): credit him if used.
- [evroon/bevy-volumetric-clouds](https://github.com/evroon/bevy-volumetric-clouds) (MIT; reviewed at
  8245ed2b6786): tidy, but nothing to take (no reaction, 2.07 MP fixed, rgba32float read_write storage textures
  invalid in Chrome, planet curvature would move the far cloud base). Its common.wgsl carries Shadertoy code of
  unclear licence.

## Ruled out quickly
- satyen3/cloud-sim: no licence (all rights reserved): cannot be used.
- vsperr/cumulo: a research convection model (CM1 class), far too heavy for the phone.
- jeantimex/procedural-clouds, ArnCarveris/WebGPU-EntityCloud: small demos made in a few days.
- n1khy/ and nff747/volumetric-clouds-wgsl: the same project under two accounts with different licences (MIT and
  Apache-2.0): unclear provenance.
- lightest/clouds: WebGL GLSL, nothing beyond what takram's covers.
