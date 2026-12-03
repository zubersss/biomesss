# snow-valley (round 2, quality, size M): the snow home valley as a glacial trough

Findings: look-1 (high), look-10, look-9 (diagnosis only). Files changed: `src/world/places/snow-home.js`,
`tools/tests/views-snow.js`, `tools/tests/far-forest.js` (new), this note and `notes/snow-valley/` (7 small pictures).
Nothing else was touched: no GPU code, no snow.js, snow-net.js or snow-rivers.js, and VALLEY, SPRING, sBed, LAKE_LEVEL
and the start are as they were.

## What changed and why

### look-1: the canal (snow-home.js `homeGround`, `homeFields`)

The cause was as the sceptic found it. `floorAt(s)` depends only on the distance along the valley, the floor's
edge sat at `d = half * 0.5` with `half` wandering by about +-3 m, and the wall started at that edge with a hard
crease (slope 0 to 0.67 in one step). So the floor's edge, the forest's edge, the rock line and every step across
the floor were ruled lines.

Every new term is outside `if (fine)` and uses wavelengths of 90 m or more, so the coarse world (fine = false) and
the rivers' point ground carry it too:

1. **Each wall wanders on its own.** `half = 142 + 60*smooth(0, vlen/2, s) + 150*lane4 + 60*lane3`
   (lane 4: fbm x/300; lane 3: fbm x/1100). The plan said "45 -> about 100-120" and "about 60", but those numbers
   assumed noise of about +-1. These fbm lanes have a standard deviation of 0.12 (1st to 99th percentile -0.27 to
   +0.27, measured on 20,000 spots). With the plan's numbers the edge would move about 5-8 m. With 150 on lane 4 the
   floor's edge moves about +-20 m per side at the 1st/99th percentile (+-31 m with the first version's 230, which
   made some walls too steep: see "Review round 1"). Lane 3 stays at the plan's 60 (see "pines" below for why it is
   not larger).
2. **The wall starts softly.** In place of `t = max(0, d - e)/900` there is a C1 quadratic ramp over 30 m
   (`u = d - e`; 0 for u <= -15, (u+15)^2/60 up to u = 15, then u). Its start `e = max(45, half/2 + 15*n90)` is moved
   by a new 90 m noise (lane 5 of the home fields: fbm x/90, 2 octaves, seed + 17). The max(45) and the ramp's
   -15 m keep t exactly 0 within 30 m of the line.
3. **The steps and the moraine end raggedly.** `s' = s + 110*n90*smooth(30, 90, d)*(1 - smooth(e+15, e+95, d))`
   (+-30 m at the percentiles on the floor, fading out over 80 m up the wall). The same s' feeds `floorAt` and the
   moraine term `mo = |s' - (sLake+150)|`. The floor height beside the line follows (`half` and `e` use the unshifted
   s).
4. **The coarse world gets the lake basin's 90 m shore noise too.** It was `fine ? fbm(x/90...) : 0`. Now it is the
   same in both. The window's ground is unchanged by this. It only brings the coarse world's lake edge closer to the
   window's.
5. **One read per spot.** `homeFields` returns a new `all(x, z, out)`. It fills all six fields with one index
   computation, giving the very same numbers as `get`. `homeGround` uses it in place of seven `get` calls.
   homeGround over the 1024^2 home window takes 400 ms against base 435-479 ms. `get` is kept for snow.js.

### look-10: the 'mouth' view (views-snow.js)

The standpoint moved from (520, 2780) to (550, 2810), about 42 m south-east, off the stream onto the grass. The yaw
stays 0.75. I checked the spot on the map with `node tools/mapview.mjs snow out.png home`: before, it is on the stream
line; after, it is on the grass about 40 m from it. The wet-gravel colour is unchanged.

### look-9: which layer draws the dark mat (diagnosis only; tools/tests/far-forest.js)

The test runs at the snow start, 300 m up, looking out as views-sky a300 does, at `?res=6`. It draws the same still
with each forest layer left out in turn: single trees (`parts.trees`), grove cards (`parts.groves`), all plants
(`parts.plants`), and the crown wash painted on the land. The crown wash has no switch, so for one still the test
sets `engine.farView[3]` (F.crown.w, uploaded every frame) to 0 and puts it back after. The camera is settled once
before the stills, and a repeat of the full still ('again') shows how far stills differ by themselves (the clouds
drift: 5.6 % of pixels).

| still | dark-green px | what the forest looks like (notes/snow-valley/far-forest.jpg) |
|---|---|---|
| all | 0.45 % | the dark mat below the start and the tongue up the valley |
| no single trees | 0.33 % | the same mat |
| no grove cards | 0.12 % | the same mat, a little lighter and bluer |
| no plants at all | 0.01 % | **still the mat** (lighter: it falls below the "dark green" threshold) |
| **no crown wash** (plants on) | 0.01 % | **the mat is gone**: white snow with a sparse scatter of tiny dark trees |
| bare (neither) | 0 % | white floor |

**Culprit: the crown wash in painted.js.** Leaving out every plant hardly changes the mat. Leaving out the wash alone
removes it. The grove cards only darken it a little, and the single trees from 300 m are a few dots.

Inside the forest's patch of the screen (pixels the wash darkens by more than 30), the wash's mean brightness is 86 at
res=6 and 93 at res=1, with the bare snow under it at 155 and 151. In both, only 0.3 % of the wash pixels are
snow-white. So from 300 m the painted crowns carry practically no snow, and the forest gets darker at the phone's
coarser resolution. This fits the sceptic's lead: once `detail = 1 - smoothstep(0.5s, 1.3s, px)` has faded, the far
mean `meanC` holds only `cold * 0.12` snow, against the near crowns' `snowy * 0.75` on their tops.

**Proposed one-line change for round 3** (painted.js, about line 953, in `meanC`): raise the far mean's snow share
toward the crowns' own average, e.g. `cold * step(style, 1.5) * 0.12` -> `cold * step(style, 1.5) * 0.3`, then check
with far-forest.js (`all` against `nocrown`, at res 6 and res 1) that the forest's brightness at 300 m moves toward the
near crowns' and stays the same from the ground. The forest below 70 m stays snow-free by design (cold = 0 there).

(The far-forest pictures were taken on an intermediate version of this branch's terrain. The layer answer does not
depend on it.)

## Before and after (numbers)

**home-hash** (`node tools/home-hash.mjs`): prairie and desert identical to base; snow changes (damp, ground, ice,
layers, paint, soil, plants; sources identical).

**coarse-match, default spots** (`node tools/coarse-match.mjs snow`): identical to base, all four lines.

**coarse-match, home spots** (`node tools/coarse-match.mjs snow 11116,10296 10556,11006 10146,11546`):

| window | base mean / p99 | first version (ae65b48) | now mean / p99 |
|---|---|---|---|
| 10368, 9600 | 0.67 / 2.6 m | 0.75 / 2.8 m | 0.69 / 2.6 m |
| 9600, 10368 | 0.55 / 2.3 m | 0.63 / 2.4 m | 0.57 / 2.3 m |
| 9216, 10752 | 0.59 / 2.4 m | 0.65 / 2.4 m | 0.60 / 2.4 m |

maps-stats' whole world over the home window: base 0.74 / 2.5 m, first version 0.79 / 2.6, now 0.75 / 2.5.

**Not met strictly, but now within 0.01-0.02 m of base on average and equal at p99.** The rest of this section is
the trace I made on the first version (+0.06-0.08 m):
- The bare ground alone accounts for +0.07 of it (0.44 -> 0.51 m). The rest comes through snow depth, which follows
  slope.
- A map of the errors shows them spread evenly over the walls, not at a seam or a crease. They come from the
  fine-only detail noises (n34, the 4th n110 octave, hummocks). A 21 m coarse cell cannot carry these, and a rougher
  wall gives them more to act on.
- It is not the coarse lattice: evaluating the 90 m noise directly in place of the lattice lane made it slightly
  worse (0.76 / 0.63 / 0.65).
- Each new term adds a little: the 90 m edge jitter +0.04 (it was 45; cut to 25 for this), the s' shift +0.02, the
  wall wander +0.02.

These are averages of tens of centimetres on 21 m cells, blended over the window's last 64 m. Nothing in the
pictures shows a step. Removing the error entirely would mean taking out the very terms the package asked for.

**maps-stats snow** (`node tools/tests/maps-stats.mjs snow`):
- loose snow steeper than it stands: 0 (base 0); towers 0
- snow cells 858,902 -> 860,356
- lake ice cells 4,301 -> 4,179 (-2.8 %, within the 10 % bound)
- seams 0.00 m; `all well`
- Build time for the window: unchanged within this machine's noise. Base min 1897-2199 ms, now 2014-2171 ms over
  3 x 6 builds in one process. homeGround itself is 8-16 % quicker (see 5. above), and the fields' lattice takes
  +5 ms for its 6th lane.

**mapview** (`node tools/mapview.mjs snow home.png home` / `world`):
- Plants on the home map: pine 11,077 -> 11,269 (+1.7 %), shrub 7,787 -> 8,130 (+4.4 %), grass 53,653 -> 50,778 (-5.4 %).
- Pictures: notes/snow-valley/home-map.jpg, world-map.jpg and pines.jpg.
- The walls and the rock line wander, each side on its own.
- The straight bands across the floor at the moraine and the lake step are gone.
- The floor forest has no straight edges, and the rectangular block above the lake is gone.
- The coarse world shows the same wandering walls.
- The world map differs from base only inside the home map plus its 1000 m skirt (pixel bbox 392-633 of 1024). The
  rivers elsewhere are unchanged.

**plants-draws snow** (`?heights=0,60,300`; base = the dev branch tip 2b3ecc6 served on 8081 -> this branch):

| height | trees sent | trees shown | small plants | grove cards | all tris |
|---|---|---|---|---|---|
| 0 m | 3503 -> 3666 (+4.7 %) | 2945 -> 3085 (+4.8 %) | 1191 -> 1303 | 10240 -> 10253 | 481,882 -> 489,814 (+1.6 %) |
| 60 m | 3595 -> 3762 (+4.6 %) | 3015 -> 3158 (+4.7 %) | 1193 -> 1312 | 10240 -> 10253 | 493,254 -> 501,560 (+1.7 %) |
| 300 m | 3724 -> 3877 (+4.1 %) | 3003 -> 3129 (+4.2 %) | 1017 -> 1097 | 10240 -> 10253 | 453,540 -> 460,276 (+1.5 %) |

Plant triangles in views-snow (index-verts / 3): start 236,484 -> 243,562 (+3.0 %), down 300,867 -> 296,246
(-1.5 %), ridge 196,740 -> 203,989 (+3.7 %). All within +5 %.

How the tree count was kept in bounds: the first version (floor base 150, lane 3 x150) sent 14 % more trees. The
pines grow on the floor and on gentle wall feet, and a wider floor in places adds more forest than a narrower one
takes away. I tuned the constants against a node proxy of the tree draw: the pine chunks within the let-go reach and
in the start view's wedge. The proxy gave base 3395 against a real 3503, and +8.5 % where the real count was +8.6 %.
The result is floor base 142 and lane 3 x60.

**Invariants** (the script is below; base = 92593f4):
- 8,373 points within 30 m of the valley's line, every 6 m along it: largest height change 0.0002 m (the
  blended lattice distance can read a hair over 30 m where the exact one is under).
- floorAt is the same function.
- The start's ground (1404, 1716) is 111.9423 m before and after.
- LAKE_LEVEL is 121, and sBed and SPRING are identical.
- Lake ice is -2.8 % (maps-stats).

So the stream, its bed and spring, snow-net's `homeFloorAt(s)`, the start and the lake level are as they were.

**Unit tests**: flight, powers, governor, lod, makerect, bench-costs all pass.
**bench-dry**: `check`, `check "&benchplace=snow"` and `check "&benchplace=desert"` each end `errors: none`.
**still-ab** prairie and desert against base (served on 8081): identical in every view except the build number
label in the corner (pixels 44-109 x 522-534).

## Pictures (1204 x 540, base above, this branch below)

- `notes/snow-valley/air1000.jpg` (views-high, 1000 m, looking down over the start): before, a pale rectangle
  with dead-straight sides and a square corner where the lake step ends; after, a U-shaped trough with ragged snow
  and rock and no rectangle.
- `notes/snow-valley/ridge.jpg`: the rectangular block of forest with a straight top edge on the far valley wall
  (look-1's 'canopy rectangle') is gone. So is the pale diagonal smear that the first version had down the far wall
  to the lake shore (a steep sun-lit face: see "Review round 1").
- `notes/snow-valley/mouth.jpg`: before, the player stands in the stream bed (a dark sheet and the aim ring);
  after, they stand on the grass of the green valley mouth among pines. A big pine stands close on the right.
- villages-view snow (run only): the home village stands on the floor among the pines, at the same spot as in base
  (plan.home [2, "square", 1298, 1931]).
- start and down: the same views as before, with slightly different wall feet.
- `notes/snow-valley/far-forest.jpg`: the look-9 stills (crops of the forest below the start).

## What the owner's next Quick check should show

In snow, take off from the start: from 300 m to 1000 m up, the valley below is a winding U-shaped trough with ragged
snow and rock on its walls, no pale rectangle and no straight-edged forest block. The dark forest mat itself is
unchanged (that is round 3's change: look-9). The frame times are unchanged: this is map data built at load.

## Risks

- The plants on the floor changed (+1.7 % pines on the home map; trees sent +4.1-4.7 %, close to the +5 % bound).
  Shrubs +4.4 %, grass -5.4 %.
- The coarse world agrees with the window 0.01-0.02 m less well on average near home (0.06-0.08 in the first
  version). It is a documented trade-off; no seam shows.
- Lake ice is 2.8 % smaller (more of its edge is now wall).
- Walls: the steepest face at 6 m is tan 1.68 (base 1.41); 32 cells over 1.5 (base 0). Nothing slumps: 0 loose
  snow too steep, 0 towers.
- The home village's spot is chosen by folk.js `_homeSpot` from the window as built (flat, dry, in sight, not
  wooded). Any change to the floor can move it. In the first version it moved to (1696, 1277), past the lake; now it
  is back at base's (1298, 1931).
- Any home-map spot taken from absolute coordinates on the wall moves a little. The ridge standpoint in views-snow
  stands 2.6 m lower than before (279.1 against 281.7 m).

## Review round 1 (on ae65b48)

1. **Walls much steeper in places: confirmed and fixed.** My census of homeGround at 6 m over the home map (the
   largest of the four one-sided differences, so it reads a little differently from the reviewer's):

   | | cells tan > 1.5 | tan > 1.8 | steepest |
   |---|---|---|---|
   | base | 0 | 0 | 1.41 |
   | ae65b48 | 610 | 89 | 2.13, at (1611, 1713) by the lake |
   | now | 32 | 0 | 1.68 |

   All three new terms tilted the walls (each alone took about half of the excess away). The along-valley shift
   s' was the least needed of them: away from the floor it moved the floor level a whole wall stands on (+0.3 of
   slope where the floor falls at 0.1) and made the moraine's end a steep face by the lake, which was the
   steepest spot. It now fades out over 80 m above the floor's edge, and its factor is 110 (was 150). The wall
   wander is 150 (was 230; the floor's edge still moves about +-20 m per side), and the edge's 90 m jitter is 15
   (was 25). The pale diagonal smear in the ridge view was that steep sun-lit face; it is gone (ridge.jpg). The
   1000 m view still reads as a U-trough (air1000.jpg).
2. **Coarse against window: re-measured** (table above). It is now within 0.01-0.02 m of base on average and
   equal at p99. The trade-off stays in Risks.
3. **The home village moved: now back.** At ae65b48 plan.home was [2, "square", 1696, 1277]; now it is
   [2, "square", 1298, 1931], as in base. It is chosen by folk.js `_homeSpot` over the window as built (not from the
   coarse world), which is why the floor's shape moves it.
4. **The hash: updated** (below).

## For the coordinator when merging

- Only `snow-home.js` changes at runtime. No other package owns it, so no conflict is expected.
- `homeFields` now has 6 lanes (C = 6) and a new `all()`. `get()` is unchanged, so snow.js's two `F.get(.., 0/1)`
  callers are unaffected.
- The snow hash in `tools/home-hash.mjs` changes on purpose: snow
  `damp:5bec2cff0d ground:f3e989194d ice:5fbbd148e1 layers:146875e77c paint:3c8db40f0d soil:81ac4f97ff plants:a3e8f57367 sources:a3da5c2b88`.
- views-snow's mouth view moved: compare it with the new standpoint, not with old pictures.
- far-forest.js is a measuring test only. It changes `engine.farView[3]` and `parts.trees/groves/plants` during the
  run and puts them back.

## The invariants script

```js
// node inv.mjs <base root> <new root>: the snow home map's invariants, base against new
import path from 'node:path';
const [A, B] = process.argv.slice(2).map(r => path.resolve(r));
const load = async r => ({ H: await import(path.join(r, 'src/world/places/snow-home.js')) });
const a = await load(A), b = await load(B);
const F = H => H.homeFields({ x0: 9216 - 1000, z0: 9216 - 1000, n: 5072 / 12, cell: 12 }, 7);
const Fa = F(a.H), Fb = F(b.H);
let worst = 0, n = 0;
for (let s = 0; s <= a.H.vlen; s += 6) {                        // every 6 m along the valley's line, 0-29 m either side
  let k = 0; while (k + 5 < a.H.vs.length && a.H.vs[k + 5] < s) k += 3;
  const x0 = a.H.vs[k], z0 = a.H.vs[k + 1], x1 = a.H.vs[k + 3], z1 = a.H.vs[k + 4], l = Math.hypot(x1 - x0, z1 - z0), f = (s - a.H.vs[k + 2]) / (a.H.vs[k + 5] - a.H.vs[k + 2]);
  const x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, nx = -(z1 - z0) / l, nz = (x1 - x0) / l;
  for (let o = -29; o <= 29; o += 4) { const p = x + nx * o, q = z + nz * o, [d] = a.H.nearValley(p, q); if (d >= 30) continue; worst = Math.max(worst, Math.abs(a.H.homeGround(Fa, p, q, 7) - b.H.homeGround(Fb, p, q, 7))); n++; }
}
const st = [1404, 1716];
console.log(JSON.stringify({ centreline: { points: n, largestHeightChange: worst },
  start: { base: a.H.homeGround(Fa, ...st, 7), now: b.H.homeGround(Fb, ...st, 7) },
  LAKE_LEVEL: [a.H.LAKE_LEVEL, b.H.LAKE_LEVEL], sBed: [a.H.sBed, b.H.sBed], SPRING: [a.H.SPRING, b.H.SPRING],
  floorAtSame: [0, 500, 1000, 1500, 2000, 2500, 3000].every(s => a.H.floorAt(s) === b.H.floorAt(s)) }, null, 1));
```

(Run with the base checked out in a worktree: `git worktree add --detach ../base <base>`, then
`node inv.mjs ../base .`)
