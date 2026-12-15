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
