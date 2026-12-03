# The air (aerial perspective, haze, the horizon)

Owner's request (shared): "refine how things look from further up in the sky ... but mostly how much better things
look from a distance". This part: the air between the eye and what is far off.

## What was wrong (build 86 pictures, `tools/tests/views-air.js` and `views-high.js`)
- From 300 m and 1000 m the land ran on, hardly hazed, to where it stops being drawn (about 30 km), and ended in a
  hard line with a flat grey strip of "sky" under the clouds above it: the haze thinned so fast with height
  (`exp(-(eye - floor) / 200 m)`) that from 1000 m the whole 30 km of air in front of the land took only a third of it.
- Ridge behind ridge kept the same contrast and colour: no layers stepping back.
- The haze was the horizon colour at every amount, so a thin veil made far hills beige, never bluer.
- The sky under the horizon was the place's fog colour from 4 degrees down, a darker, greyer colour than the horizon
  just above it: a grey band where land met sky seen from high up.
- The warm side toward the sun and the cool side away only showed with the sun under 18 degrees (all three places
  have it higher), so the haze was the same all round.
- In the mountain world the haze floor sat at 30 m over the sea, and its valleys lie hundreds of metres higher: no
  valley haze at all.
- Specks (smoke, dust, spray, leaves: `particles.js`) had no air: a fire's smoke kilometres off stood out dark and
  sharp against hazed land.

## What changed
All in the SKY section of `src/gpu/wgsl/common.js` unless said.
- **Two kinds of air** (`airTau`, returning three parts): the low haze as before (thickest at the haze floor, thinning
  over `hazeHeight`, summed along the slant), plus the deep air of the whole sky: `0.35 r + r^3` with r the distance
  over the place's `farHaze` (new place setting, m; carried in `F.skyMid.w`), thinned a little for high stretches
  (scale 6 km). It takes little within a few kilometres, and by 25 to 30 km everything is gone into the sky's colour
  from any height: the land meets the sky in haze, not at an edge.
- **Clear air takes the blue first** (`hazeThrough`): the linear part (the clear air's scattering) dims red 0.55,
  green 1.0, blue 1.8 times, so a far ridge turns bluer before it turns pale; the rest is grey.
- **Thin haze is bluer than thick** (`airTint`): a thin veil has the hue of the sky a little above the horizon mixed
  with the place's haze (bluer in the snow, dustier in the desert), at the brightness of the horizon; a thick one is
  exactly the sky's colour along that line (`airColor` now returns `skyBase` itself, no fog mixed in), so the far land
  and the sky beyond it are one.
- **The horizon sinks with height** (`skyBase`): the sky's gradient is lowered by (eye height over the haze floor) /
  24 km, at most 0.06, so from high up the bright band of haze lies where the land is lost, not above it.
- **A thin veil toward the sun shines** (`airTint`): forward scattering adds the sun's colour, times
  `max(dot(toward eye's view, sun), 0)^6`, to the thin part only (the thick part is the sky's colour, which has that
  glow already), so hills against a low sun stand in a glow.
- **Warm toward the sun, cool away** at any sun height: the band low in the sky is tinted (1.10, 1.02, 0.90) toward the
  sun and (0.86, 0.93, 1.05) away, fading out over the first few degrees up. The sky under the horizon follows the
  same tint.
- **Under the horizon**: the haze over the land is a colour between the horizon's and the place's haze colour, eased
  in over 0.03 .. -0.10 (it was the fog colour, 0.06 .. -0.04: a grey line). It is laid down before the warm/cool
  tint and the low sun's glow, so those carry on below the horizon (with a low sun the land toward it was a dark
  strip under a glowing sky).
- **The haze lies on the low ground round the eye** (`src/game/air.js`, `HazeFloor`, called once a frame from
  `main.js`; `engine.js` writes `sky.hazeLow` into `F.air.z`): every half second, the height below which a fifth of
  the land within 4.5 km lies (49 heights from `map.solidAt`, the coarse world beyond the window), never lower than
  the place's own floor, followed slowly (a quarter of the way a second). Valleys fill, ridges stand out of it.
- **Specks get the air** (`particles.js`, per vertex): beyond 60 m a lit speck has the haze laid over it
  (`hazeOver`), a glow is only dimmed by it.
- **Places**: prairie a little more haze (density 0.00014 -> 0.00017, `farHaze` 14 km: late-summer haze); desert
  taller, warmer dust (height 200 -> 420 m, density 0.00017 -> 0.00015, colour a touch warmer, `farHaze` 13 km);
  snow crisp (`farHaze` 16.5 km, otherwise unchanged).

Who uses it: everything already went through `airBetween` (ground and far land `painted.js`, `terrain.js`, plants,
flowers, folk and houses, the figure, dust devils), and the clouds' march uses `airAmt` and `airColor` (they get the
deep air too, so far clouds fade into the same haze as the land under them). `airAmt` keeps its signature.

## Cost
- Per ground pixel (in `airBetween`): over before, one more exp and a cube in `airTau`, three exps instead of one for
  the coloured transmittance, two normalizes in `skyBase` that before only ran with a low sun, three mixes and two
  dot products in `airTint`. No texture reads. About 30 more ALU operations a pixel: well under 0.1 ms a frame on the
  phone at its usual resolution.
- Specks: the same work per vertex (four vertices a speck), only beyond 60 m.
- CPU: 49 height reads and a sort of 49 numbers every half second.

## Pictures
- `node tools/phys.cjs tools/tests/views-air.js --url "?place=prairie&nogov&views=ground,sun,away,h300,h1000,topaway" --out shots/air.png --w 1204 --h 540`
  (also desert, snow; `topsun` at 1400 m toward the sun; `&noclouds` leaves the clouds out to see the land's horizon).
- `views-high.js`, `views-clouds.js` (horizon, sunset, high2000). (The `fire` view, which would show smoke in
  the haze, takes longer than 15 minutes here and gave no picture; the speck change is not shown in a picture.)
- Merged `ccr-d59877e4-vnyh0i` (places, water, people) at 5c35a41: people go through `shadeLit` -> `airBetween`;
  the new water reflects `skyBase`. Unit tests and `bench-dry.cjs check` (errors: none) pass after the merge.

## Left / known
- In the snow world at 1000 m over the start the eye is about level with the cloud layer's base, and the clouds'
  picture draws a grey streaked band along the horizon there (clouds' area; with `&noclouds` the mountains meet the
  sky cleanly).
- The haze floor follows the eye: flying across the world it rises and sinks with the land below, slowly. It is the
  same for the whole picture at any moment (no seams), but a valley far off is hazed by the floor where the eye is.
