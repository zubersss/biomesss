// Grass gain and relative contrast in linear light. Each row spans the
// next octave of the terrain footprint (0.5, 1, 2, 4, 8 m per pixel).
// A100 synthetic canopy fit. See tools/colab/biomesss-meadow.ipynb.
// The gain limit keeps the brightest swathes within the prairie palette.
export const meadowProfile = [[1.1446,.85069],[1.15,.86261],[1.15,.90660],[1.15,.93931],[1.15,.96343]];
