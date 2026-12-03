# Package `sharpen` (round 2, quality, size S): look-8, gpu-9

## What changed

- **src/gpu/wgsl/post.js.** Under a uniform branch on `U.grade.z > 0` (the sharpen amount), the pass to the screen
  also reads the 4 neighbours one *picture* texel apart (`1 / textureDimensions(tColor)`, each clamped to the part of
  the picture in use, `U.scale.zw`), tonemaps all 5 taps, and applies a CAS-style sharpen on the tonemapped values:
  `amp = sqrt(clamp(min(mn, 1 - mx) / mx))` per channel (local contrast limiter, falls to 0 near black and near
  white), weight `k = -amp * amount`, `out = (c + k * (n + s + w + e)) / (1 + 4k)`, clamped to 0..1. Then the red
  rim as before. It never touches raw HDR, so the sun and bright sky edges cannot halo (amp is 0 where a tap is at
  white). At amount 0 the branch is skipped and the shader is exactly the old one (1 tap, 1 tonemap).
- **src/gpu/engine.js, the post UBO lines (405-408 now: 2 lines added inside the owned block).**
  `this.sharpen ??= ` the `?sharpen=` value read once (default **0.07**; `?sharpen=0` turns it off; any other number
  sets the amount, for tuning). `p[6] = resLevel >= 5 && sharpen > 0 ? sharpen * ss(0.9, 0.5, w / cw) : 0`. At level
  5 that is 0.065, at level 6 0.07; at levels 0-4 it is 0. p[7] stays spare. It reads only `resLevel`, `w` and `cw`.
- **tools/tests/sharpen.js (new).** Prairie start, h300out, grass (low over the grass at the start) and lowsun
  (toward a sun put at 0.1 rad, for halos); snow start and h300. Each view is drawn as a still (as still-ab.js) once
  per amount of `?amounts=` and once off, so the pictures differ only by the sharpen. Run it with `&res=5` or `&res=6`.

## The amount: 0.07, not the plan's 0.22

The plan's 0.22 was written for a weight scale I did not use: here the amount *is* the CAS lobe weight. At 0.22 the
high-frequency gain is up to about 3x and the grass turned to grain (tried first, rejected on sight). I compared
0.04, 0.07 and 0.1 at level 6 (prairie start and h300out): 0.04 is hard to see, 0.1 starts to grain the grass, 0.07
gives clearly crisper ridges, houses and cloud edges with the grass only a little crisper. Gain on the detail at
amp = 1 is 4k/(1-4k) = 0.39 at 0.07; in practice amp is 0.5-0.8 in textured places, so the detail gains about 20-30 %.

## Pictures (1204 x 540, level 6 unless said, read-back presenter; top/left = off, bottom/right = on)

- `notes/sharpen/ridge-off-on.jpg`: prairie h300out, far ridge and lake at 2x: crisper ridge line, houses, shore.
- `notes/sharpen/grass-off-on.jpg`: prairie start, grass and trees at 2x: a little crisper, no grain.
- `notes/sharpen/snow-off-on.jpg`: snow h300 at level 5: crisper rock and snow edges.
- `notes/sharpen/bright-sky-off-on.jpg`: toward a low sun behind cloud, bright sky at 2x: no halo, no dark rims.

Grass shimmer cannot be judged from stills; the change on the grass is small (see the grass crop), so the shimmer
should grow only a little. Watch it in the Quick check.

## Checks

- Build: no errors. Unit tests: flight, powers, governor, lod, makerect, bench-costs all pass.
- still-ab.js at the default level, 1204 x 540, against the base (dev tip 92593f4, served on 8081), build label masked:
  prairie start, daisies, dandelions, sunward, h300out, h300down, h60 and snow start, h60, h300, h300b: **all 11
  pixel-identical**.
- `?res=6&sharpen=0` against base `?res=6`, prairie start, h300out, sunward: **all 3 pixel-identical**.
- levels-test prairie: ok at 751x299 and 802x319 (24 settings each: every level of every knob, resolution 5 and 6
  included), no graphics errors.
- bench-dry check, check "&benchplace=snow", check "&benchplace=desert" (after merging the dev branch, build 330): each ends `errors: none`.

## What could not be tested here

**The canvas presenter (`?present=canvas`) does not start in this container**: the software GPU loses the device
("The graphics chip stopped answering") at start, on the base build too, so it is not this change. All pictures are
from the read-back presenter, where the shader stretches the 0.75 MP picture to 3 MP itself and the taps fall
between texels. On the phone (canvas fit) the post pass runs 1:1, the taps hit texel centres exactly, and the browser
stretches afterwards: the same sharpen, about the same strength (a sharpen then a bilinear 2x stretch, against a
bilinear stretch then a sharpen of the same radius in picture texels). If the phone looks too sharp, lower the
default in engine.js (one number) or test with `?sharpen=0.05`.

## Cost

At levels 0-4: 0 (amount 0, uniform branch skipped; the default-level pictures are identical). At levels 5-6 the post
pass covers the picture 1:1 (0.75-0.94 MP on the phone): 4 more cached texture reads and 4 more tonemaps (3 pow each)
plus about 20 ALU per pixel. By pixel count against round 1's 0.67 ms for the post pass at 3 MP (about 0.17 ms at
0.75 MP), the plan's +0.03-0.06 ms is plausible, though the extra tonemaps could push it to about 0.08 ms. Not measured
(no phone timings here); the resolution knob owns it, and the step to level 5 saves about 0.5 ms of post work.

## Owner's next Quick check

At the floor (levels 5-6, most of the time): far ridges, houses and cloud edges a little crisper; no bright rims
around the sun or along bright cloud edges; grass not noticeably more shimmery when walking. At higher sharpness no
change at all.

## For the coordinator

- engine.js: my 2 new lines sit right after the `p[0] = ... p[5] = ...` line, before `device.queue.writeBuffer(this.postUBO ...)`.
  far-flight's new line after 398 is above and untouched; no other change in engine.js.
- Interface: postUBO p[6] = sharpen amount (0 at levels 0-4), p[7] spare; `?sharpen=0` off; `engine.sharpen` holds the
  amount (tests may set it).
- Risks: the canvas path is not seen in this rig (above); grass shimmer in motion.
