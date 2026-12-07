# lean-passes: two passes made cheaper, the same look

Branch `perf-lean`, from d1ff87e. Not run in a browser here (no GPU in this container, WGSL not compiled): the
browser checks below are for the coordinator.

## 1. The cloud marks painted every fourth frame, not every other

`src/gpu/engine.js` `_cloudEdits`. While a power marks the clouds, the marks map was painted once 0.06 s of stamping
had gathered: every other frame at 30 fps, each painting a scissored pass over the box of everything stamped (up to
about 295 x 295 texels, each looping over up to 12 stamps with two value noises) and up to 4 copies of the box. Its
one reader, the cloud body stage, sets each cell afresh only every fourth frame (four slabs), so half of those
paintings were never seen on their own.

- **Now 0.12 s (`EDIT_EVERY`): every fourth drawn frame** (the game counts 1/30 s a drawn frame, whatever the
  frame rate: `world.dt` in main.js; was every other). The cap on the seconds one
  painting stands for stays 0.2 s (`EDIT_MOST`, above `EDIT_EVERY`, so a power held still is always painted).
- **Per second the same.** Checked: the stamps' burn, gather and heal are multiplied by the seconds painted (`acc`)
  before the upload, and so are the engine's bounds (`sb * a`, `sg * a`) and the whole-map heal (`sh * a`). Only
  second-order steps change: a burn of rate b over 1 s leaves (1 - 2B)^7.5 against (1 - B)^15 unburnt (B = b x
  0.067; for heat, 0.535 against 0.542); the Gather's clump settles at 0.5 + B instead (0.52-0.56 against
  0.51-0.53; and only while the clouds are not bodies, which skip the Gather's marks).
- **A short stamp still lands.** New: when every power has let go before its last frames were painted, the last
  frame's stamps (still in the uniforms: nothing stamped since) are painted on the next frame for the seconds they
  were held. Before, a stamp held under 0.06 s was lost, and so was a hold's last frame half the time; at 0.12 s
  without this up to three frames (0.1 s) would be; now nothing is. (A short stamp made while another power keeps
  stamping can still miss, as before, with a chance of about its length over 0.12 s.)
- The fade tick (every 2 s), the box, the bounds, `cloudbody.js`: unchanged.
- One to watch: the Sword's sky stamps take turns, 4 a painting, each made as strong as its share of the turns. A
  long cut with many stamps (up to 64) now goes round in about 2.1 s against the stamps' 2 s life, so a stamp may be
  painted once where it was painted twice (a painting at that strength burns its middle through anyway).
- **Saving:** half the paintings while a power marks the clouds (15 to 7.5 a second at 30 fps): half the passes over the box of everything stamped since the map
  was last empty (one 40 m heat mark: 29 x 29 texels; storms, the Gather or a power moved about: up to ~295 x 295)
  and half the copies, and on a tiled GPU half the stores of the 512 x 512 scratch target, which a clear-and-store
  pass may write whole. Nothing at idle (no powers: no painting before or after but the fade tick). Not measured
  here.
- `tools/tests/cloud-box.test.mjs` gained the pace checks (on a stub engine, a heat brush held): 0.12 under the cap;
  at 30 fps paintings on frames 3, 7, 11 ... and the burn painted is exactly the rate times the 3 s held; at 60 fps
  every eighth frame, at 10 fps every other, the same burn a second; a stamp held two frames lands on the third; a
  hold of five frames lands whole (frames 3 and 5).
- Comments updated: `_cloudEdits`, `CLOUD_EDIT`'s preface in `wgsl/clouds.js` (comment only, no shader change),
  the pace line in `notes/cloud-marks.md`.

## 2. The sharpen worked on the luma

`src/gpu/wgsl/post.js` `fs`. At resolution levels 5-6 (the phone's floor, where the sharpen is on) the pass
tonemapped the centre and its 4 neighbours in full colour (15 pows) and ran CAS per channel. Now the centre keeps its
full tonemap; each of the 5 taps' luma (of the raw colour) goes through the same curve as one number (`tonemap1`, one
pow), the min, max, amp and lobe are scalars, and the lobe is given to the centre's colour as a ratio:
`o * (lo + k (n + s + w + e)) / ((1 + 4k) lo)`, with lo floored at 1e-4 (amp is near 0 there anyway) and the
ratio floored at 0 (as the colour form clamped at black). The amount (`U.grade.z`, the `?sharpen=` knob, 0.07 at
level 6, 0.065 at 5), the halo guard (amp falls to 0 as a tap nears white or black) and the 4 taps are unchanged. At
amount 0 (levels 0-4) the shader runs exactly as before.

- **Look**, from an emulation of both forms (numpy, the same curve and taps) on the "off" halves of the pictures in
  `notes/sharpen/` (tonemap inverted back to light; picture texels = 4 x 4 blocks), amount 0.07, in 255ths:

  | picture | luma of new - old: p99 / max | any channel: p99 / max | the sharpen's own move of the luma, p99 |
  |---|---|---|---|
  | grass (flowers) | 0.55 / 2.0 | 5.8 / 15.5 | 7.3 |
  | ridge | 0.07 / 0.18 | 1.3 / 2.2 | 2.0 |
  | snow | 0.03 / 0.48 | 1.0 / 3.2 | 3.8 |
  | bright sky, low sun | 0.04 / 0.12 | 1.3 / 3.6 | 2.7 |

  The brightness of the result is within 2/255 everywhere. What differs is colour: each channel's own lobe also
  sharpened chroma, so a white or blue flower dot on green grass got a touch more blue (up to ~15/255 in that one
  channel); now the dot keeps its hue and is sharpened in brightness only. Ridges, snow, sky and cloud edges: within
  about 1-3/255 in any channel.
- **Saving:** per pixel at levels 5-6, 15 pows, 21 divisions and 3 square roots become 8, 10 and 1, and the CAS
  arithmetic is scalar instead of vec3: roughly 40 % fewer ALU in the post pass's sharpen; the 5 texture reads are the same. At
  0.75-0.94 MP on the phone, a few hundredths of a millisecond a frame (estimated, not measured).

## For the coordinator: checks in the browser

1. The post pipeline compiles (no WGSL error) at `?res=6`, `?res=5` and the default level.
2. A still A/B at the phone's resolution floor (`&res=6` and `&res=5`, `tools/tests/sharpen.js` views: prairie start
   and grass low over it, h300out with its ridge, lowsun; snow h300), base d1ff87e against perf-lean: the grass a
   little crisper as before, flower dots the same brightness (a shade less blue on white/blue ones), a cloud edge
   against blue sky and the ridge the same; no bright or dark rims round the low sun. `&sharpen=0` and the default
   level (sharpen off) should be pixel-identical to the base.
3. The cloud marks: `tools/tests/cloud-edits.js` (box, bound >= map, rewind, Reset, gale), `cloud-marks-time.js` (a
   hole at 0/1/3/5 min: the same pace), `no-compile.js` and `place-change.js ?marks`. In play: a storm called, the
   Gather held and let go, heat over the clouds: the marks appear as fast as before and fade at the same pace (fading
   is untouched). `engine.cloudEdit.run` true on every fourth frame while a power is held at 30 fps.
