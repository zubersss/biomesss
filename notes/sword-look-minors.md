# Sword: the small look items from review-sword-run (look-2 to look-5)

Branch ccr-b27f577a-uc4k9k-sword-house, after look-1 (ee82b5c). Test script: tools/tests/sword-look-minors.js, one run on
the desert (`?place=desert&nogov&nofolk`, add `&nosand` or `&noviews` to skip parts). Pictures in
notes/sword-look-minors/ (960 x 432, the zooms 3 x of a 300 x 110 crop round the cut).

## look-5: the dissolve of a One Line's walls in sand (done)

What it was: when the loose walls let go (3 s after a realm-I cut, over 2.5 s), the faces were thinned by a 4 x 4
ordered (Bayer) dither in screen space, which reads as a fixed grid of dark dots (look5-before-zoom-*.jpg).

Change (src/gpu/wgsl/cuts.js, fn dither): interleaved gradient noise in screen space, moved on each 1/30 s step of the
Sword's clock (FU[0].x). It has no grid, and it changes every frame, so on the phone the thinning face shimmers away
as a fine grain instead of standing as a fixed screen-door. Both face draws (colour and lid) still use the same
dither(), and they read the same clock in a frame, so the lid still goes where the walls go. It is plain float arithmetic
(no table, no bit tricks, no float modulo). No new textures, bindings or pipelines; it is drawn only while cut faces exist.

Result (look5-after-zoom-*.jpg against look5-before-zoom-*.jpg, same cut, same clock): in one still frame the face
still thins by a grain, but a finer, even one with no 4 x 4 cross pattern; in play that grain is new every frame.

Tried and dropped: fading the face colour toward the rim's surface colour (strataAt at the lip, lit as level ground)
while it dissolves. In the picture the "sand" it faded to was a bright orange, far off the terrain's own darker sand,
because the faces' simple lighting and palette do not match the terrain shader. Matching it would mean copying the
terrain's lighting into the faces, which is too much for a small look fix.

## look-4: the realm-II phantom blade (done)

What it was: the phantom blade (FX_PHANTOM) is made at the strike, after the intent, and stands upright in the plane
of the cut. With the camera behind the player that plane lies along the view, so the blade was seen edge-on, as a
line one or two pixels wide. What shows during the 0.4 s intent itself is the figure's raised blade and its tip trail
(the "about 40 px, pale" of the review; see look4-intent.jpg). The design has no phantom during the intent.

Change (src/gpu/wgsl/swordfx.js, kind 1):
- the edge and the spine are pushed 4.5 px apart, square to the blade and to the eye (the spine to the upper side), so
  it is never thinner than about 9 px, however edge-on it is seen;
- a little taller: H = clamp(L x 0.05, 4, 48) m (was L x 0.04, 3 to 40);
- the body 1.35 x brighter and a white-gold core just above the black edge (peak about 5.7, under a slash's core of
  about 7; no bloom halo shows in the pictures).
Seen from behind along a 150 m Heaven Splitter it is now a clear white-gold column of light, its black edge showing,
coming down onto the line over frames 13 to 21 after the tap (look4-after-strike-f*.jpg; the strike is frame 13).
Edge-on, a blade along the view can only look like a column; seen from the side it is the blade shape it always was,
a few pixels taller. Before: the same code as review-sword-run's build, where the blade was not to be made out
(look4-before-review-sig-6.jpg is the review's frame; no picture of the old blade at the strike was taken here).
A deeper, dimmer gold (body (2.2, 1.55, 0.6), core 1.6) was tried and read paler on the bright sky
(look4-zoom-shipped-vs-deeper-gold.jpg: shipped left, the dimmer gold right), so the brighter one stays.

## look-2 and look-3 (not changed)

On the desert (Heaven Splitter 150 m x 15 m, depth 60, at about 3 s) neither showed as reported:
- look-2: from 150 m up (look2-air-desert.jpg) and from the ground 47 m off (look2-rim40-desert.jpg) the rims are clean:
  cream lips, no black teeth. The review saw them on the prairie.
- look-3: from the floor of the cleft (look3-inside-desert.jpg) the walls reach the floor. What does show there is black,
  jagged bands along the top of both walls, against the sky. Black with a jagged edge, above the walls, looks like the
  depth-only lid (or the land's coarse triangles by the rim) hiding the sky over the opening when seen from below. Not
  followed up, for time.
