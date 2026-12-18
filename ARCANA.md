# Biomesss combat plan and play guide

The five supplied clips inform the mechanics. The world, creatures, spell art and effects belong to this implementation. Play stays peaceful until you challenge a boss.

## 1. Controls and spells

Use the spellbook to switch between the twelve existing elements, new spells and the three local challenges. Cast with the usual pad. The phone controls take the place of the hand tracking in clip 4. Keep movement and flight available while charging. Each spell has its own cooldown.

| Spell | What to try | Clip |
| --- | --- | --- |
| Riposte | Tap just before impact to raise a short ward. A hit inside the window triggers a crossed counterstrike. | 1, 5 |
| Freefall | Cast at the ground. Walk into the lower gate, fall back through and steer out sideways, or fly out. Loose blocks can fall through too. | 2 |
| Rift | Tap two points, then walk through the wide part of the blue opening. The narrow tips block passage. Enter from the side that faced you when you placed it. | 3 |
| Raise Keep | Summon a practice tower in open ground. Recast to replace it. | 4, practice target |
| Sever | Aim through the tower or a house and tap to shear it. | 4 |
| Skystrike | Hold for up to 1.2 seconds to grow the blue seals. Release for a branching bolt with one impact. | 4 |
| Sunfall | Hold for up to 1.6 seconds. The star grows beside you before arcing into the marked spot. Lead moving targets. | 1, 4 |
| Star Lance | Hold for repeated fire. Every third shot adds a volley. | 4, 5 |
| Firebreak | Send a widening front of fire across the terrain. | 1 |

## 2. Destruction

Break the practice tower at different heights. Test a side cut, a second hit on the rubble, a direct blast, collapsing upper courses, and the loop with falling blocks. Use the same cut system as the sword on existing village buildings. Reset the world to clear the damage. Keep debris bounded and batch the blocks together.

## 3. Encounters

| Region | Giant | Beast | Astral |
| --- | --- | --- | --- |
| Prairie | Cinder Sentinel | Briarhart | Eclipse |
| Desert | Sun Colossus | Dune Reaver | Hollow Sun |
| Snow | Rime Guardian | Frostfang | Aurora Wraith |
| Jungle | Moss Titan | Thorn Prowler | Orchid Void |

Watch the target area during windup. Dodge, guard or fly clear, then attack during recovery. Attacks intensify as health falls. Use elemental weaknesses, the sword or the new spells. Recover with Bloom. Check victory, defeat, retry, withdrawal and leaving the area. Keep the original animal pack.

Tap the separate **Guard** button or press **R** to counter during another spell. Open **Bosses** during a fight, or check the result screen, for the measured frame rate, 95th percentile frame interval and late frames. Long frames count above 41.7 ms. The readout caps intervals at 200 ms for the percentile.

The gallery uses the same vertex data and joint transforms as the game. The Blender sources are in `tools/guardians`. Each guardian uploads its own geometry on selection, with at most 32 joints and 4,608 triangles. Render the gallery again with `node tools/guardians/gallery.mjs` after pose or mesh changes.

## 4. Sound

Separate ambience, spell effects and monster sounds. Keep cues spatial and preserve mute, pause and existing biome reverb. Test a warning during a thunderstorm and a direct hit close to the camera. The Google audio work depends on access to a suitable generator and review of the outputs. No audio was taken from the videos.

## 5. Phone review

Open [Phone check](https://zubersss.github.io/biomesss/physics/?bench=all&dawn=1&v=1231) in a WebGPU browser. Leave it in the foreground in landscape. Play lasts 3 min 19 s plus map loading. The maps change automatically. At the end use **Copy results** once. The menu can also stop a run early and return a partial report.

1. Prairie runs the same 60 s FLOW route with throws, then looks down at 200, 300 and 400 m. The last 20 s check two short Gathers at 7 m, a 50 m Gather, throw, recapture, release and a traveling Whirl.
2. Prairie combat runs three encounters and a Keep and Sever collapse. The report records spells actually fired, attack outcomes and the number of stones that break loose and settle.
3. Dunes repeats FLOW and moves onto open sand for the close particle sequence. Each map retains a separate FLOW timing for comparisons with earlier builds.

The single report excludes loading and the first ten frames per run from cadence. Check the stage p95 and hitch counts, especially during recapture and impact. A partial result, a missing GPU timestamp or a failed spell check needs investigation. Inspect the 7 m section for a diagonal beam on the actual screen. Particle counts cannot establish visual correctness.

For development, run `node tools/build.mjs` then `node tools/phone-dry.cjs` to rehearse the route. The optional `--shots` flag renders selected frames during the rehearsal. All timing from this harness is synthetic.

For the meadow comparison use `?place=prairie&dawn=1&at=canopy&height=400&v=1231` and add `&meadowreach=0` for the earlier grass. The last mesh ring now reaches 184 m and fades with camera height through 154 m. At flight height the existing ground shader uses live growth, weather and cut fields. Its five gain and contrast pairs come from the synthetic A100 study in `tools/colab/biomesss-meadow.ipynb`. The notebook releases its dedicated runtime on completion.

### Individual checks

Compare the same view with and without `?arcana=0`. Open `?place=prairie&boss=1` for a direct challenge. Try 2 and 3 and repeat on desert, snow and jungle. Check the basic particle path, portrait and landscape, then replay with intense powers. Target 30 fps, a 33.4 ms p95 interval and fewer than 1% late frames. The standard Flow run is an exploration baseline and does not measure a live boss fight. Keep the WebGL2 exploration fallback playable.
