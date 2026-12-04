## 4. What was searched, and what was set aside

**How.** Two scripted sweeps of GitHub's repository search (251 queries, sorted by stars), then eight read-only
agents, one per topic, each with its own searches (276 more) and the sweep's list: 3,015 repositories listed, 934
with ten stars or more, 89 read in their source, 182 looked at and set aside. A second round re-checked the best
finds against their source, their licence and our own code (five sceptics), read 20 late finds, audited 24
repositories for licence and risk, and looked for gaps. Reading was through GitHub's search, plain file text and
web pages only. Nothing was cloned, downloaded as an archive or binary, installed, built or run; no demo was
opened; nothing about the owner or the project went into any request.

**Angles searched** (each in several wordings, and by language: WGSL, GLSL, HLSL, Rust, TypeScript, GDScript, C#):
- Grains: sand / snow / soil / mud / gravel heightfield, angle of repose, sandpile, avalanche, dunes, aeolian,
  saltation, Desertscapes, snow drift and accumulation, deformable snow, trails, footprints, tyre tracks, terrain
  deformation, digging, sandcastle, beach and augmented-reality sandboxes.
- Erosion: hydraulic / thermal erosion (GPU, WebGPU, WebGL, compute, Unity, Godot), virtual pipes, sediment,
  stream power, landslide, layered terrain, terraforming, crater, SimpleHydrology, "erosion shadertoy".
- Heat: lava flow, wildfire and forest-fire cellular automata, fire spread in grass, burning, heat diffusion,
  melting, freezing, Stefan problem, interactive / trampled grass, scorch, cracks.
- Sandboxes: falling sand (2D, 3D, GPU, WebGPU, Margolus), sandspiel, Powder Toy, Noita-like, voxel sand, pixel
  physics, "From Dust", god game, world simulation.
- Particles: MPM, MLS-MPM, PB-MPM, position-based dynamics, XPBD, voxel destruction, fracture, debris.
- Drawing: terrain shaders (WebGPU, three.js, Godot, mobile), wetness and puddles, snow cover, hex tiling,
  stochastic texturing, parallax, triplanar, splatting, Journey sand, sparkle.
- Cost: sparse grids, active tiles, indirect dispatch, sleeping chunks, dirty rectangles, multigrid, Adreno and
  mobile compute, Dawn / Tint.

**Could not be reached from this container** (so read through repositories that implement them, or through
search snippets, and marked so): the VMV 2024 and GRAPP 2024 papers (diglib.eg.org, scitepress.org), arxiv.org,
seblagarde.wordpress.com (the wet-surfaces articles), GDC Vault and 80.lv (Noita, Journey), ea.com (PB-MPM paper),
Qualcomm's and Arm's developer guides, developer.chrome.com, itch.io. GitHub's `repos` API is closed here, so
most dates are the last push as the search reports it; a commit hash is given where a commits page was read.

**Notable rejects** (one line each; the full lists are in the agents' results, not kept in the repository):
- *Textbook erosion, nothing beyond the picks:* bshishov/UnityTerrainErosionGPU, LanLou123/Webgl-Erosion
  (its author says sediment is not conserved), Scrawk/Interactive-Erosion, Ono-Sendai/terraingen,
  simonmeister/hydraulic-terrain-modeler, karhu/terrain-erosion (no licence).
- *Geological time, not play time:* H-Schott/StreamPowerErosion, GPU-Gang/WebGPU-Erosion-Simulation (about 70
  reads a cell in nested loops), dandrino/terrain-erosion-3-ways, Mindwerks/worldengine.
- *Droplet erosion (needs particles and atomics):* SebLague/Hydraulic-Erosion, mate-h/bevy_erosion,
  Elumenix/HydroErosion, weigert/SimpleErosion, SimpleHydrology and SoilMachine (no licence).
- *Sand transport we already do, done with atomics or loops:* SeaMira/SandMovementSimulation (Taylor and Keyser
  2023), WangYu0611/babylon-sand (no licence, two days old), silvernio/gpu-sand, the AR-sandbox family
  (KeckCAVES/SARndbox, thomwolf/Magic-Sand: GPL, a camera on real sand).
- *Snow marks no better than our fine window:* thnewlands/unity-deformablesnow, jjacobson/Realtime-Snow (GPL),
  Flynsarmy/gd-snow-project, krjemelikk/SnowShader, TheBeach54/SnowSimulation, bneukom/UnrealSnow (no licence).
- *Fire as on / off cells, poorer than our temperature model:* georgethejournalist/FireSpreadingUnity (reads in
  loops), nramon/FireDynamicsAutomata (GPL), mitrefireline/simfire, humnetlab/Cell2Fire (an MIT label on GPL
  code), forefireAPI/forefire (GPL), firemodels/fds (full fluid dynamics).
- *Grass that is drawing only:* siliconjungle/inkwell-webgpu-grass, 2Retr0/GodotGrass, IRCSS/Interactive-Grass,
  fisekoo/shell-grass (GPL), donguklim/Ghost-of-Tsushima-Grass-plus-Rotational-Dynamics (per-blade dynamics).
- *Falling-sand games (cells, not a heightfield; nothing to take):* MaxBittker/sandspiel, The-Powder-Toy (GPL),
  R74nCom/sandboxels (all rights reserved), kiwijuice56/sand-slide, Ealrann/VSand (GPL),
  GelamiSalami/GPU-Falling-Sand-CA (no licence), NivMiz0/GPU-Sand-Sim-Unity (atomics), Game4all/dustpile (not
  conserving), ccrock4t/3DCellularWorld (3D: at least 0.5 ms a pass plus a voxel renderer).
- *Rigid bodies and voxels (far too dear):* sbobyn/three-avbd (46 ms for 4,314 bodies on a desktop chip by its
  own notes), HoppCX/avbd-sandbox, sbobyn/three-voxel-destruction, Tantenfisch/Voxels, Kugelhaufen/VoxelEngine,
  jknightdoeswork/gpu-physics-unity.
- *Ground textures (more reads per pixel than we can pay):* UnityLabs/procedural-stochastic-texturing,
  JuniorDjjr/Unity-Procedural-Stochastic-Texture-Terrain-Shader, kaiware007/UnityHexTilingShader,
  acegiak/Godot4TerrainShader (18 reads), TokisanGames/Terrain3D (10-30 reads), WestallZhu/MobileGpuTerrain,
  blackears/terrain_layered_shader (a loop of height reads).
- *Not what the name says:* CK42BB/procedural-grass-threejs and procedural-landscapes-threejs (instructions for
  an AI agent, no code), insberr/archea (moved away), ransomw1c/gridfire and jakubnei/interactive-erosion (gone).
