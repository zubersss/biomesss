# Forests and fields from a distance (2026-12-03)

Owner's request (shared): "refine how things look from further up in the sky ... but mostly how much better things
look from a distance". This part: forests, groves, tall grass and flower fields seen from afar and from the air, in
the window and on the coarse world beyond it.

## What was wrong (baseline pictures, build 86)
- A forest past where its trees are let go was a flat wash of one dark green, with a lattice of blots in it (snow
  valley from 300 m: rows and columns of dark spots); seen aslant the snow showed through it grey.
- Palms round an oasis vanished from 1000 m: the oasis was a flat green disc.
- Nothing stood up: a wood's edge, seen from the air, was a line painted on the ground; beyond the window a forest
  was a smudge, and on the horizon the coarse world's thin canopy drew stripes running away from the eye.
- The prairie from the air was soft blotches of green and gold, the same at every height; the 7 m noise in it
  flickered far off.

## What changed

### The painted crowns (`src/gpu/wgsl/painted.js`, the "tree crowns seen from afar" section and new helpers
`crownHash`, `crownCanopy`, `crownAt` placed just before `fs`)
- **Crowns, one by one**: a jittered lattice of crowns in world metres (5 m apart for pines, 8.5 m broad-leaved,
  7 m palms), as many standing as the canopy is thick. Each is a cone (pines), a dome (broad-leaved) or a star of
  fronds (palms), and its surface's normal goes to the ground's light, so each is lit on its sunny side and shaded on
  the other; the ground shows between them, darker, and each crown casts its shadow on that ground away from the
  sun. Pines carry a little snow on their tops where it is cold (as the drawn pines do).
- **Further off**: before a crown is small enough to flicker its detail goes over into the forest's mean colour
  (crowns and gaps mixed as much as each covers); clumps of crowns three times as wide, each lit on its sunny side,
  keep a grain in the canopy out to some kilometres.
- **Seen aslant the gaps close**: the lower the eye, the more the gaps show the sides of the trees beyond instead of
  the ground (a forest seen across is solid, from above it is crowns on snow).
- **Standing up (parallax)**: the canopy is read where the line of sight meets the crowns' tops (80 % of the trees'
  height) and their middle, not under the pixel. So a forest's far side rises over the land behind it, its near side
  shows a dark wall of crowns' sides and trunks, and the crowns move against the ground as the eye moves. It stops
  where a pixel is as wide as a tree is tall (it would not show, and the reads cost).
- **Shadow on the open ground** beside a wood, on the side away from the sun.
- **Thin canopy** shows as scattered crowns over the ground, not a faint wash (the coarse world keeps a few
  hundredths of canopy over open prairie: under 0.05 nothing is painted, it drew stripes far off).
- **Beyond the window** the canopy is the coarse world's, read by nearest cell with the spot wobbled by noise (no
  squares); far off, where cells are smaller than a pixel along the line of sight, a second read thrown along it by
  a pixel's reach turns the stripes into grain.
- Starts at 0.6 m a pixel (it was 0.7), full at 1.6: the ground under the farthest drawn trees is already the
  canopy's colour, so there is no line where drawn trees give way to paint.
- The kind of tree is the crown colour's w (1 pines, 2 broad-leaved, 3 palms), set per place in `plants.js`
  (`CROWN_STYLE`: snow 1, prairie 2, desert 3), so no change was needed in the engine.

### The far groves (`src/gpu/plants.js`, `buildGroves`, `GROVES` shader, `Plants.loadGroves` / `drawGroves`)
- Cards of three tree tops side by side (pointed for pines, rounded for broad-leaved trees, tufts on slender stems
  for palms), turned to face the eye, the colour of the painted crowns, lit on their sunny side, dark at the foot,
  snow on cold pines' tops.
- Placed once at load from the coarse world (21 m cells, canopy at least 0.3; palms 0.12, for they stand thin round
  their water and the coarse cells average them down): every cell on a wood's edge, every cell on a ridge, one in
  three inside (for the grain of its top). World metres, so they stay put as the window moves; snow ~23 000 cards,
  prairie ~13 000, desert ~2 000. Sorted into 3072 m chunks. Building them takes about 10 ms at load.
- Inside the window a card shows only where the trees themselves have been let go (it grows in over the same band
  of sizes on the screen as the trees shrink away) and only while the live canopy there stands (a burnt wood loses
  them); beyond the window always. They fade as the eye looks straight down (the paint is the forest then), are
  dropped under a pixel, and stand a little taller kilometres off (up to 1.5 times at 6 km) so a far wood keeps a
  line of a couple of pixels.

### Tall grass from afar (`painted.js`, the tall grass section, and the helper `grassPatch`)
- **A patchwork of grasses**: stands about 64 m across, each its own tint (bronze, blue-green, pale straw, deep green,
  plain), running softly into one another, warped by noise; from afar only (from 0.15 m a pixel).
- **Gusts**: broad paler, silvery bands (55 m apart) across the prevailing wind, travelling with the waves
  (`F.drift`), in clusters that come and go, strongest when looked at along the wind; with the wind's speed.
  (They use the prevailing wind's direction: the local wind's direction times a position kilometres into the world
  wound them into whorls like wood grain.)
- The finest (7 m) of the dry/green noise fades out where a pixel is over 2-6 m (it flickered).
- **Flower fields from afar** (the flowers section): the gusts pass over them too (heads nod, leaves show); a field
  of giants has a ragged rim instead of a ring, and seen from the side its rim shows the stems and leaves.
- Beyond the window the grass leans with the prevailing wind (the window's wind field read there was its edge).

## Cost (phone, estimated)
- **Ground pixels near or over a forest** (only where `farW` > 0, i.e. past ~400 m on the phone): 2 canopy reads
  (was 4) + 3 more (along the line of sight twice, toward the sun) where the trees stand up, + 4 hashes of the
  nearest crowns (one PCG each) and their shading; in the band between near and far 4 more hashes for the clumps.
  Over the coarse world: the reads are single loads of the world texture (1 each). Pixels far from any forest: 4
  reads as before (2 soft-edge + 2 along sight/sun) and no hashes.
- **Tall grass pixels**: 4 hashes (patchwork) + 4 value noises (16 hashes) for the gusts, all ALU, no reads.
- **Giant flower field pixels**: 2 value noises (8 hashes) for the ragged rim.
- **Far groves**: one vertex-only pipeline, about 15-19 draw calls (3072 m chunks in view), 12-14 thousand cards in
  view chunks in the snow world (13 vertices each, most let go at once on a few operations: too near, too small or
  looked down on), fragment shader passes a colour. Follows the governor's plants knob (draws less far when it cuts).
- Altogether well under the 0.5 ms asked for, I estimate 0.2-0.35 ms on the phone, most of it the grass and the
  crowns' hashes where they fill the screen from the air. Not measured on the phone.

## Tests
- `node tools/phys.cjs tools/tests/views-forest.js --url "?place=snow&nogov" --out shots/forest.png --w 1204 --h 540`
  (new): finds the densest stand in the window and looks at it from the ground, 60, 300 and 1000 m, straight down,
  out to the horizon, and from 3-4.5 km (`far`, `farhigh`). `?views=` picks, `?atw=x,z` a forest anywhere in the
  world (e.g. snow `?atw=5800,15000` the lake valley beyond the window, prairie `?atw=7881,10008` a grove beyond the
  window), `?noplants`, `?nocrown` (no crowns painted). The result lists draws, plant triangles and the far groves'
  draws and cards.
- `views-high.js` with `heights=60,300,1000&yaw=0.8` in all three places (the prairie's patchwork and gusts).
- Unit tests pass (flight, powers, governor); `node tools/bench-dry.cjs check` ends "errors: none".

## Left
- The cards' colour and the painted mean are matched by eye, not measured against the drawn trees on the phone.
- A wood far off seen right along the ground still has no texture of rows of crowns (the paint is averaged there);
  the cards give it its outline only.
- Flower fields seen from afar are still flat apart from their rim (a field of giants does not cast a shadow on the
  grass beside it); the coarse world has no flowers, so the far land has none.
- The test pictures here are at 1204 x 540; the phone draws about 1.5 times finer, so everything that depends on
  pixel size (crowns' detail, the cards' let-go, where paint starts) happens further off there.
