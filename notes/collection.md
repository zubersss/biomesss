# Art candidates for the phone

This is a separate study at `/physics/collection/`. The game uses a compact derivative of the close village art. It never loads this viewer or its GLBs. Drag to orbit, pinch to zoom, and spin to measure the presentation rate for one isolated asset, capped near 30 fps. No terrain, simulation, villages or clouds are running here.

Wildlife opens the original [animated Quaternius pack](../site/wildlife/) with its own credits and controls. The static deer and wolf remain available only for comparison at `/physics/collection/?animals=0#wolf`.

## Measured models

Each file uses WebP textures with a 1024 px maximum edge. Models are loaded on selection. The previous model and its textures are disposed on switching.

| Views | Mesh triangles | Recommendation |
| --- | ---: | --- |
| Maple | 14,577 near, 2,584 mid, 36 source billboard | Reserve the full version for a few foreground trees. Use the mid version for a first in-game trial. |
| Pine | 4,425 near, 1,253 mid, 16 source billboard | First choice to try in the snow biome. |
| Fir | 6,813 near, 2,278 mid, 20 source billboard | Use in small groups near paths. |
| Farmer, weaver, herder, dyer | 1,052, 1,187, 1,030, 1,187 | Near villagers in the WebGPU preview. |
| Roundhouse, courtyard, adobe, lodge, hall | 1,101, 1,600, 1,386, 1,872, 2,028 | Near houses. The two timber buildings combine walls with two additional prop meshes each. |
| Three paving samples | 2 per sample | Adapt one material to the existing sloped road surfaces. The study shows flat swatches. |
| Fern, dandelion, shrub, water lilies | 784, 3,180, 7,590 and 10,680 | Limit the large plants to focal points, or bake into the existing leaf and flower batches. |
| Wolf, deer | 696 and 306 | The wolf's coat shows up clearly. The deer still has a visibly angular silhouette at close range. |

The three tree billboard counts come from the source glTF index counts. Only the two 3D levels are in the viewer. These are static studies. The game needs skinning, motion, damage support, and an actual Costs comparison for each family. Large areas of overlapping leaves can cost more than their triangle counts suggest.

## In the game

Run `node tools/pack-village.mjs` to rebuild `site/assets/village-v1.bin` from the collection GLBs. Include [the artwork credit](../site/assets/village-credits.txt) with the binary. The converter fits the buildings to their existing footprints and maps each figure to the existing pose solver. One packed download contains the quantized meshes and four 512 px material layers with ten offline mip levels. The WebGPU renderer binds a single texture array for this art. It sorts the visible instances into preallocated rows. Every occupied range is drawn once.

Use `?homes=0` for the previous models. The same fallback works if the file fails to load. Details switch at 45 m for villagers and 100 m for houses. Expect a silhouette change there. Tents, wells, half-destroyed buildings, separated pieces, and the far village use their previous models. Test village walking, a close approach from above and a damaged village on the phone. The reduced WebGL2 exploration mode has no village simulation.

## Snow pine phone trial

[Open the grove](https://zubersss.github.io/biomesss/physics/?place=snow&at=pines&pine=1) or [compare the same starting position](https://zubersss.github.io/biomesss/physics/?place=snow&at=pines&pine=0). The standard game stays unchanged unless the snow map and `pine=1` are selected. The WebGL2 exploration mode keeps its own forest. The snow Costs report identifies whether the trial loaded. The benchmark starts in its usual position.

Run `node tools/pack-pine.mjs` to rebuild the optional [pine asset](../site/assets/pine-v1.bin) from `site/collection/pine.glb`. Keep the [LOLIPOP attribution and adaptation details](../site/assets/pine-credits.txt) with it. The converter uses Meshoptimizer on the trunk and branches. It preserves the leaf UVs, projects the same tree from four directions for the middle crown, and bakes 64 views into a 512 px sheet for far trees.

The close mesh has 666 triangles. At about 40 m by chunk, including camera elevation, the renderer switches to 65. The existing two-triangle view takes over by apparent height. Snow has no palms or bananas, so their two foliage array slots can hold the trial needles and mid views. Juniper retains its own material. The same three meshes share the existing tree batches, wind, weather, visibility, shadow and damage paths. The leaf depth and colour draws both process needle triangles, so the scene triangle counts can rise near a grove. Look for changes in shape during the transitions. Douglas fir and larch keep their original artwork.

## Asset sources and changes

The source files were checked against Git blob IDs from these pinned revisions. Locations are relative to the linked directories. No source scene scripts or external model hosts are required on the phone.

### Trees and plants

[Source files in Vestige](https://github.com/milnet01/Vestige/tree/899166bdf6ace74cfd5c223f9853a68011b328b4/assets/models/nature/gameready) and [asset notices](https://github.com/milnet01/Vestige/blob/899166bdf6ace74cfd5c223f9853a68011b328b4/ASSET_LICENSES.md).

3D tree models by LOLIPOP (sketchfab.com/lolipop_1707), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [artist](https://sketchfab.com/lolipop_1707). The original LOD0 and LOD2 mesh pairs are `maple/maple_acer_medium_1`, `pine/pine_pine_medium_1` and `fir/fir_christmas_tree_2`. Converted glTF to binary GLB, compressed textures and used cutout foliage instead of sorted transparency. The optional specular extension is omitted.

The three plants `fern_02_a`, `dandelion_01_c` and `shrub_02_a` are [Poly Haven](https://polyhaven.com/models) CC0 assets. The water lily cluster `water/lily_flowers_a` is by Anthony Schemel, © 2026. [MIT license included with the model](../site/collection/vestige-license.txt).

### People, houses, paving and animals

[Wildfire Games](http://www.wildfiregames.com/) is the original author of [these 0 A.D. assets](https://github.com/0ad/0ad/tree/61a3b9507d974084e6badb88a0826bd89a6d5b8b/binaries/data/mods/public/art). Original files and the derived study models are released under [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/). See the [art license](https://github.com/0ad/0ad/blob/61a3b9507d974084e6badb88a0826bd89a6d5b8b/binaries/data/mods/public/art/LICENSE.txt). Retain this credit and license when redistributing these adaptations.

| Study | Meshes | Principal textures |
| --- | --- | --- |
| Farmer | m_pants_tunic_short, head_beard | tunic_01_02, pers_face_a |
| Weaver | f_dress, dudette_head_a | dress_female_01_01, hele_fem_c |
| Herder | m_pants_tunic_short, dude_head | gaul/tunic_noble_02_01, han_c |
| Dyer | f_dress, dudette_head_a | celt/dress_female_02_03, maur_fem_b |
| Adobe | kush_house_1 | kush_struct |
| Lodge, hall | gaul_house_a and gaul_house_b with matching props_1 and props_new | celt_struct_1, celt_prop_1, celt_props_new |
| Roundhouse | brit_house_01, brit_house_a_props_1 | brit_struct_1, celt_struct_1_norm, celt_prop_1 |
| Courtyard | han_house_b | han_struct_02, han_struct_02_norm |
| Pavers, stone, slabs | flat sample planes | aegean_anatolia/paving_01, alpine_arctic/paving_stones_01, medit_city_pavement and their normal maps |
| Deer and wolf | deer_mesh, wolf | animal_deer_01, animal_wolf |

Changes include assembling head and clothing parts, adjusting arm positions, baking the poses, converting coordinates, mapping the deer's first UV set, and WebP texture compression. The game and sample viewer have separate entry points.
