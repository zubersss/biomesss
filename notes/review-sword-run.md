# Sword behaviour and look review: partial run (stopped on the coordinator's word)

Run 2026-12-04, about 12:40-13:25 UTC, in the wide-mist-time session's container. Read-only. Base 8f2a079 and head fd9fc66
(ccr-b27f577a-uc4k9k-sword-all) were each built in their own worktree and served on ports 8083 and 8084. There were two lens
agents, 'behaviour' and 'look', from tools/workflows/review-sword.js on fba9bd0, both told to skip what review-1/*.json
already holds. Both were stopped before they finished. **No sceptic pass ran**: every finding below was checked only as
stated. The box was loaded: one software frame took about 4.6 to 6.3 s.

Pictures: notes/review-sword-run/pictures/ (602 x 270 jpg from 1204 x 540; look-* from the look agent, beh-* from the
behaviour agent). Scripts and outputs: notes/review-sword-run/scripts/. Each script needs tools/phys.cjs. The behaviour
agent's beh-*.js scripts start with beh-prelude.js put in front of the body, as the .js files already do.

## Findings

| id | severity | what | failing case | picture | how sure | fix |
|---|---|---|---|---|---|---|
| look-1 | major | A house cut by the real Sword shows as a flat, plain grey slab with a bowed top: no walls, windows or roof | prairie, folk on: a realm-I One Line tap through the house at (1720.6, 1551.4), rad 3. The counts say houseCut true and 2 house halves. Seen from the side 13 m away at 0 s and 1 s | look-d-house-side.jpg, look-d-house-side-1s.jpg | Seen in the picture by the agent and by me. Cause not checked: a guess is src/gpu/wgsl/folk.js cutHouses, the inside test (about line 1935) that returns the face colour (0.66, 0.55, 0.40). The sessions' pictures used a stand-in cut, not the real Sword | Put the cut-face test on the cut plane, so that only pixels showing the inside take the face colour. Retest with a real-Sword cut from 8 m on both sides |
| look-2 | minor | Black saw-tooth teeth stick out past the cream lip on both rims of a Heaven Splitter | 150 m long, 15 m wide: seen from 150 m up and from the ground 47 m off. Clean at 3 m and 15 m | look-a-air.jpg, look-b-rim40.jpg (clean: look-b-rim3.jpg, look-b-rim15.jpg) | Seen. Possibly the same root as spec-3 (no LOD over cuts) | The land's skirt and the coarse LOD clip at the record's band, or the lids reach a few metres past the rim |
| look-3 | minor | From inside a deep cleft the walls stop short of the floor, with sky under them | Heaven Splitter depth 60, eye on the floor | look-a-inside.jpg | Seen once; the camera placement may be off; no retake. Probably ground-4 or ground-2 of review-1 | as ground-4 / ground-2 |
| look-4 | minor | The realm-II gold phantom blade is faint during the 0.4 s intent (about 40 px, pale) | Heaven Splitter tap, camera 7 m behind | look-a-sig-3.jpg .. look-a-sig-8.jpg | Seen. The strike frames look-e-strike-*.jpg were saved but not read: the strike itself may read well | A brighter, wider blade during the intent (an additive core or a glow), or start the phantom earlier |
| look-5 | minor | The walls of a One Line in sand show an ordered dot pattern (screen-door dither) when the faces let go at 3 s | desert dune, realm-I One Line | look-zoom-c-sand-3s.jpg, look-c-sand-3s.jpg | Seen | Blue-noise or time-jittered dissolve, or fade the colour toward sand |

The behaviour lens confirmed no defects before the stop (none of its probes reached a failing case).

## Checks that ran

- Unit tests from the head worktree all pass: sword (without --expose-gc, so its garbage check was skipped), sword-show,
  powers, flight, governor (72 PASS), folk-blame, storm.
- `PORT=8084 node tools/bench-dry.cjs check "&benchsword"` ends "errors: none" with 16/16 textures. Its route uses only 7 of
  the 10 abilities: Ten-Thousand Swords, Space Cut and Time Cut never run in the rehearsal (a gap, not a defect).
- Each of the ten abilities, driven through the real touch pad and frame loop (prairie, nofolk), made a visible change:
  - One Line: a LINE record and E_CUT.
  - Crescent: a LEVEL record, a carve, 31 face pieces.
  - Flying Sword: a groove joined to the path.
  - Piercing Bore: a SHAFT record.
  - Iaido Dash: an E_THING event and a 10.6 m move.
  - Sword Ward: ward state 2 on a tap, 1 while held.
  - Heaven Splitter (300 m): a realm-II carve, H at its middle 40.9 to -19.3.
  - Leveller: a LEVEL carve.
  - Sky Piercer: a SHAFT 150 m deep.
  - Space Cut: a K_VOID record, but the rift opening was not caught.
  - Time Cut: the stop starts on a stroke and ends on a tap.

  No page errors. Ten-Thousand Swords' swath record was not made because the holds were too short (the test's fault).
- Reset during a realm-II intent: no strike, records 0, queue empty (right).
- Whole-map Leveller: carved over exactly 8 frames of 2048 tiles, queue then empty.
- Pictures, all read:
  - the interface in both realms (white and gold buttons, slider label);
  - the Heaven Splitter: the intent, the rim at 3/15/40 m, the air, inside;
  - a realm-I One Line in grass: a crisp thin slit with a bright lip;
  - One Line over sand at 0 s and 3 s;
  - a village cut: house, person, and a Crescent felling two trees, which tip over properly.

## Wanted and NOT run

- The no-Sword view on both builds (8083 against 8084). Script ready: scripts/look-base.js.
- Sand at 10 s, snow at 10 s, a cut over water, the cut person close up, a proper retake from inside the cleft.
- Reading the realm-II strike frames (pictures/look-e-strike-*.jpg, saved).
- Behaviour scripts, written and not run:
  - cut then window shift (beh-window.js);
  - cut then place change (beh-place.js);
  - cut then Time-power rewind, and Reset after a landed cut (beh-life.js);
  - village cut and folk-blame reaction (beh-village.js);
  - sand/water pour (beh-pour.js);
  - Ten-Thousand Swords swath (beh-abilities4.js).
- Not tested: Space Cut rift open and seal, Time Cut stroke into the stopped world, a cut at the window edge.
- Leveller then a second cut during its 8 frames: the first attempt landed the second cut after the spread (a realm-II tap
  waits out its 0.4 s intent); the retry with a Piercing Bore was killed.
- Re-counting draws, triangles, findMs and carve ms.
- No sceptic pass on any finding.

## What looks good

The interface is clear and consistent. The stopped-time grey and the raised sword read well as a realm-II signature. A
realm-I cut in grass is a crisp slit. The Heaven Splitter is a clean straight chasm from the rim and the air, and its faces
hide the land's jagged trench. Felled trees tip over properly. All ten abilities do something in play. The &benchsword
rehearsal is clean.
