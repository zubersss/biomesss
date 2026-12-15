# Small wildlife and meadow meshes

WebGPU uses the older animals and one offline plant asset in the existing animal and flower batches. Add `?wild=0` to compare with build 1153. The WebGL2 exploration fallback is unchanged.

- The four-legged animals, birds and rabbits return to the geometry, coat values and simpler fragment shading at c5ed818. Retain the current shared lighting, simulation, actor poses, instance culling and draw groups. The heavier antler experiment was withdrawn before release.
- The [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) is [CC0](https://github.com/Hidencod/tge-assets/blob/910146fb1a9e598f9eafd3bf0fa6ef8294d5f693/LICENSE). We adapted the 12 upper petal triangles from [flower-purplec.glb](https://github.com/Hidencod/tge-assets/blob/910146fb1a9e598f9eafd3bf0fa6ef8294d5f693/packs/nature-kit/flower-purplec.glb). They replace one flower in a close clump, preserving the 12-triangle budget. The game supplies the stems, wind response, colors and flower centers.

The flower is checked in as indexed points in thousandths of local units. It is built into the game with no external runtime fetch. To reproduce the mesh, save the pinned flower GLB locally and run the following command after installing the normal project build tools. The rebake checks the source Git object hash.

```sh
node tools/wildlife-kit.mjs path/to/flower-purplec.glb
```

## Checking the picture

To capture a local frame use [WebGPU Inspector](https://github.com/brendan-duncan/webgpu_inspector/tree/8217806e2555a032b677f7d0061870246c8c6d89). Append `webgpuInspector.initialize();` to a local copy of its standalone `extensions/chrome/webgpu_inspector.js`. Serve the build locally and start the existing rig with that file as the init script.

```sh
node tools/phys.cjs tools/tests/picture-capture.js --init ../capture-init.js --trace ../gpu.json --url "?place=prairie&nogov&present=canvas&res=2&trace=1&testHeight=370" --w 748 --h 298 --dpr 1.5
```

The picture viewport and canvas should agree after the resize. The [Perfetto trace viewer](https://ui.perfetto.dev/) can open the local Chrome trace. Look for the two Biomesss user timing marks around CPU command preparation and submission. A phone Costs report is needed for actual frame cadence. No inspector library or trace upload is included in the production game.

## Standalone wildlife comparison

The `wildlife/` page loads one selected model at a time and keeps the other models out of normal gameplay. The [Ultimate Animated Animal Pack by Quaternius](https://quaternius.com/packs/ultimateanimatedanimals.html) is CC0. The four GLBs were adapted from [this pinned conversion](https://github.com/trebeljahr/quaternius-showcase/tree/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/public/glb/animals_pack). See its [model license list](https://github.com/trebeljahr/quaternius-showcase/blob/e47a86cdc6a7c57ea8c8e515602953da2e24c50e/LICENSES.md).

Use `node tools/wildlife-preview.mjs path/to/animals_pack` to regenerate them. This keeps four motions, adjusts the material roughness and metallic response, removes unused data and resamples the keys. The tool checks Git hashes before reading each file. The viewer uses a transparent background, one contact shadow and one animal. A standalone test cannot establish the cost of a herd in the world.

The model review used Blender locally. The object and bounding box functions from [Blender MCP](https://github.com/ahujasid/blender-mcp) provided geometry measurements. The [Lemo Opuscar camera guide](https://github.com/lemomo-ai/lemo-opuscar/blob/main/DIRECTOR.md) informed the full-body comparisons. The app does not load these tools.
