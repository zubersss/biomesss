# Village assets

Build 1158 restores the earlier branched trees. `?trees=block` selects the 1157 crowns for comparison. The screenshots in the village study are from 1157.

The new petals are extracted from the [CC0 Ultimate Crops Pack](https://quaternius.com/packs/ultimatecrops.html) by Quaternius. The [two GitHub source meshes](https://github.com/trebeljahr/quaternius-showcase/tree/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/public/glb/crops_pack) are Flower_3 and Flower_4. Run `node tools/petals.mjs /path/to/public/glb/crops_pack` to verify the Git objects and extract the upper surfaces. These share a clump with the Kenney cup credited in wildlife.md. `?meadow=0` returns to the previous flowers, `?scatter=0` to the previous particle budget and pool rules.

Models by Quaternius. The [GitHub distribution](https://github.com/trebeljahr/quaternius-showcase/tree/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/public/glb) lists all three packs as CC0 in its [asset manifest](https://github.com/trebeljahr/quaternius-showcase/blob/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/LICENSES.md).

- [Modular Men](https://quaternius.com/packs/ultimatemodularcharacters.html) supplies Farmer and Adventurer.
- [Modular Women](https://quaternius.com/packs/ultimatemodularwomen.html) supplies Medieval and Adventurer.
- [Ultimate Nature](https://quaternius.com/packs/ultimatenature.html) supplies CommonTree 1 and 3, PineTree 1 and 3, BirchTree 3, PalmTree 1, Bush 1, Plant 1, Grass Short and Flowers.

To regenerate the checked-in data, use Node with the locked project dependencies and the GLBs from the pinned revision. Only files named in the hash table are needed.

```sh
node tools/village-models.mjs /path/to/quaternius-showcase/public/glb
node tools/tests/village.test.mjs
```

The converter verifies each source Git blob, rotates the figures to face the game's forward axis, maps the joints to the existing pose layout, simplifies each material with meshoptimizer and packs the remaining corners. The GPU reads the same vertex strides, instance rows and lighting resources as before. The people draw in up to four groups inside 45 m and switch to the existing coarse mesh outside that distance. Children use the game's size and head scaling. The existing carried props, special split poses and animal models remain in place.

The tree species share six imported meshes. The game fits the dimensions of each species and reuses its own wind, shadows, seasonal colours, culling and distant meshes. Ground cover uses the new meshes for bushes, shrubs, wood ferns, aloe and the closest meadow clumps. The specialist giant flowers, tree ferns, banana plants, reeds and outer grass rings retain their existing geometry. Architecture and roads use the existing village surfaces so they still follow terrain and damage.

The optional village study shows paired in-game renders from the same camera, without gameplay UI. The images live only in `site/village`. Gameplay never loads the study. Buildings and vegetation use the native WebGPU world renderer. The lighter WebGL2 exploration renderer retains its existing scene and uses the shared traveller poses.

- `?village=0` turns off the new assets, architectural details and paving.
- `?pilot=0` uses the earlier player rendering and motion. `?chase=1` enables the close camera with the new motion.
- Phones with direct presentation normally use 92 to 100 percent linear resolution. `?clarity=1` keeps the full capped resolution while still adapting other settings. `?clarity=0` restores the full automatic range. Explicit resolution tests and the Costs sweep can still reach all levels.
- `?budget=1` is an independent test of smaller sky buffers. At the top step, the history width and height drop from 40 to 30 percent of the starting canvas. The world picture is unaffected by this setting. Sky detail may soften. The setting is off by default.
