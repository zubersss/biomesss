#!/usr/bin/env python3
"""Offline: lift the dark grey blotches out of the traveller's robe (lead's review (a); a texture fault, not a render
one: drawn with the albedo white they are gone, with the normal map flat they stay).

The albedo is a mosaic of thousands of small UV charts, and a blotch is a whole run of robe triangles that sample a
uniformly darker grey than the cloth around them on the body, often a chart of its own, so it is found on the model,
not in the atlas: a triangle is a blotch when
  - it is robe cloth: its corners carry their weight on the body, the legs or the arms (not the head and hair, the
    hands, the feet), and its colour is near grey (no skin, no hair);
  - it is not a trim nor the sash: lighter than LUM_MIN (the black sash and boots stay), and even across itself (the
    trims' engraved lines vary a lot within a triangle);
  - it is on the lower robe (below WAIST m on the model as made) or a sleeve below the elbow, and not the front panel
    down the middle (|x| < FRONT_HALF, ahead of FRONT_Z): the lead's limits;
  - it is darker than RATIO x the median of the white robe cloth within RADIUS m of it on the model as made.
Its texels are scaled per channel to that local median colour (keeping their own grain), with a FEATHER-texel soft
edge; nothing else in the atlas changes. The mip chain is rebuilt the way it was made (2x2 box filter of the bytes),
so the charts stay padded as they were. The vertices, the weights, the clips and the surface map are the same bytes.

  python3 tools/inpaint-robe.py [site/assets/hero/traveller-v3.bin.gz] [site/assets/hero/traveller-v4.bin.gz] [--mask out.png]
"""
import gzip, json, struct, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage
from PIL import Image, ImageDraw

RADIUS, RATIO, LUM_MIN, GREY, EVEN, FEATHER, GAIN_MOST = 0.06, 0.75, 0.16, 0.10, 0.05, 2.5, 2.6
WAIST, FRONT_HALF, FRONT_Z = 1.0, 0.08, -0.05
NOT_ROBE = {3, 4, 7, 8, 15, 16, 17, 18, 19, 23} | set(range(24, 44))

argv = sys.argv[1:]
mask_out = argv[argv.index('--mask') + 1] if '--mask' in argv else None
args = [a for i, a in enumerate(argv) if not a.startswith('--') and not (i > 0 and argv[i - 1] in ('--mask', '--tris'))]
src = args[0] if len(args) > 0 else 'site/assets/hero/traveller-v3.bin.gz'
dst = args[1] if len(args) > 1 else 'site/assets/hero/traveller-v4.bin.gz'

b = bytearray(gzip.open(src).read())
n = struct.unpack('<I', b[:4])[0]
meta = json.loads(b[4:4 + n])
tex = meta['textures'][0]
assert tex['name'] == 'albedo'
S, at0, levels = tex['size'], 4096 + tex['offset'], tex['levels']
A = np.frombuffer(bytes(b[at0:at0 + S * S * 4]), dtype=np.uint8).reshape(S, S, 4).astype(np.float64)

L = meta['lod'][0]
N = L['vertices']
raw = np.frombuffer(bytes(b[4096 + L['v']:4096 + L['v'] + 32 * N]), dtype=np.uint8).reshape(N, 32)
P = raw[:, 0:12].copy().view(np.float32).reshape(N, 3).astype(np.float64)
UV = raw[:, 20:24].copy().view(np.uint16).reshape(N, 2) / 65535.0
J = raw[:, 24:28].astype(int)
W = raw[:, 28:32] / 255.0
idx = np.frombuffer(bytes(b[4096 + L['i']:4096 + L['i'] + 2 * L['indices']]), dtype=np.uint16).reshape(-1, 3).astype(int)

# each triangle's colour (seven samples inside it), how even it is, and where it is on the model
bc = np.array([[1/3, 1/3, 1/3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.45, .45, .1], [.1, .45, .45], [.45, .1, .45]])
pts = np.einsum('kj,tjc->tkc', bc, UV[idx])
px = np.clip((pts[..., 0] * S).astype(int), 0, S - 1)
py = np.clip((pts[..., 1] * S).astype(int), 0, S - 1)
samples = A[py, px, :3] / 255.0
col = samples.mean(1)
lum = col.mean(-1)
spread = samples.mean(-1).std(1)
sat = col.max(-1) - col.min(-1)
off = np.array([sum(W[i, k] for k in range(4) if J[i, k] in NOT_ROBE) for i in range(N)])
robe = (off[idx] < .2).all(1) & (sat < GREY)
centre = P[idx].mean(1)
# (only where the blotches are: the lower robe below the waist and the sleeves below the elbow; never the front
# panel down the middle (its darker grey is the inner robe's own) nor the chest and shoulders (their fold shading))
fore = np.array([sum(W[i, k] for k in range(4) if J[i, k] in (14, 22)) for i in range(N)])
upper = np.array([sum(W[i, k] for k in range(4) if J[i, k] in (13, 21, 12, 20)) for i in range(N)])
sleeve = (fore[idx] > upper[idx]).all(1)
front_panel = (np.abs(centre[:, 0]) < FRONT_HALF) & (centre[:, 2] < FRONT_Z)
where = ((centre[:, 1] < WAIST) | sleeve) & ~front_panel

white = robe & (lum > .55)
tree = cKDTree(centre[white])
wl, wc = lum[white], col[white]
blot = np.zeros(len(idx), bool)
target = np.zeros((len(idx), 3))
for t in np.where(robe & where & (lum > LUM_MIN) & (spread < EVEN))[0]:
    near = tree.query_ball_point(centre[t], RADIUS)
    if len(near) < 4:
        continue
    med = np.median(wl[near])
    if lum[t] < RATIO * med:
        blot[t] = True
        target[t] = np.median(wc[near], axis=0)

# the gain each blotch texel takes, per channel, filled out a little past each triangle and feathered at the edge
gain = np.ones((S, S, 3))
hit = Image.new('L', (S, S), 0)
draw = ImageDraw.Draw(hit)
gimg = [Image.new('F', (S, S), 1.0) for _ in range(3)]
gdraw = [ImageDraw.Draw(g) for g in gimg]
for t in np.where(blot)[0]:
    poly = [tuple(UV[v] * S) for v in idx[t]]
    g = np.clip(target[t] / np.maximum(col[t], 1e-3), 1.0, GAIN_MOST)
    draw.polygon(poly, fill=255)
    for c in range(3):
        gdraw[c].polygon(poly, fill=float(g[c]))
M = np.array(hit) > 0
M = ndimage.binary_dilation(M, iterations=1)
for c in range(3):
    G = np.array(gimg[c], dtype=np.float64)
    # (the gain spread to the texels just past each triangle from the nearest inside one)
    inside = np.array(hit) > 0
    ind = ndimage.distance_transform_edt(~inside, return_distances=False, return_indices=True)
    gain[..., c] = G[ind[0], ind[1]]
soft = ndimage.gaussian_filter(M.astype(np.float64), FEATHER / 2)
soft = np.where(M, np.maximum(soft, .5), soft)
out = A.copy()
for c in range(3):
    out[..., c] = np.clip(A[..., c] * (1 + (gain[..., c] - 1) * soft), 0, 255)
changed = np.abs(out[..., :3] - A[..., :3]).max(-1) >= 1
print(f'robe triangles {robe.sum()}, blotches {blot.sum()} ({blot.sum() / max(1, robe.sum()) * 100:.1f} % of the robe); '
      f'texels changed {changed.sum()} ({changed.mean() * 100:.2f} % of the atlas)')
if '--tris' in argv:
    np.save(argv[argv.index('--tris') + 1], np.where(blot)[0])
if mask_out:
    vis = (A[..., :3] * .35).astype(np.uint8)
    vis[changed] = [255, 40, 40]
    Image.fromarray(vis).save(mask_out)

# level 0 and the chain below it, each a 2x2 box filter of the one above (as the pack was made)
level = np.rint(out).astype(np.uint8)
at = at0
for mip in range(levels):
    dim = S >> mip
    if mip > 0:
        level = np.rint(level.reshape(dim, 2, dim, 2, 4).astype(np.float64).mean((1, 3))).astype(np.uint8)
    b[at:at + dim * dim * 4] = level.tobytes()
    at += dim * dim * 4
if '--dry' not in sys.argv:
    with open(dst, 'wb') as f:
        f.write(gzip.compress(bytes(b), 9))
    print('wrote', dst)
