# Biomesss (`colab-worlds`) — Claude Code Instructions

Before making changes, **read `COLAB_HANDOFF.md`** in this repo root for full context, deployed Colab packs, already-diagnosed bugs, and exact commands.

## Critical Rules (Always Follow)
1. **Branch & Deploy Isolation:**
   - Develop ONLY on branch **`colab-worlds`** (`C:\Users\zuber\.gemini\antigravity\scratch\biomesss`).
   - Deploy previews ONLY to **`C:\Users\zuber\.gemini\antigravity\scratch\biomesss-ghpages\colab-clouds\`** (`gh-pages` branch → `https://zubersss.github.io/biomesss/colab-clouds/`).
   - **NEVER** modify root `gh-pages` (`https://zubersss.github.io/biomesss/`), `main`, or `ccr-d59877e4-vnyh0i`.
2. **Performance Lock:**
   - Target device: **Samsung Galaxy S23 Ultra** (`qualcomm adreno-7xx`, WebGPU Chrome Android, max 24 textures/shader).
   - Locked **30 fps across all 4 biomes with room for powers** is non-negotiable.
   - Never open the heavy 3D WebGPU game on this weak Windows laptop; the user tests on their phone and shares `BIOMES COSTS` reports.
3. **Colab Pro Workflow:**
   - User has 200 Google Colab Pro units (L4/A100) and wants maximum AAA offline baking.
   - Always pin Colab links to the exact 40-char commit SHA on `colab-worlds`.
   - Always visually inspect every `preview_*.png` image from Colab before integrating `.bin` / `.bin.gz` packs (check `C:\Users\zuber\Downloads\` or `G:\My Drive\`).
4. **Windows Tooling:**
   - Portable Node v22: `C:\Users\zuber\.gemini\antigravity\brain\70b89e1d-4a10-46c1-954d-74bf3b3fb807\scratch\node_dir\node-v22.14.0-win-x64\node.exe`
   - Always run the 9 unit test suites + `tools/tests/ground-pack.test.mjs` + `tools/tests/vs-count.mjs` + `tools/build.mjs` (after committing on `colab-worlds`) before deploying to `colab-clouds/`.
