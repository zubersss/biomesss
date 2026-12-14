"""ground_v4_prep.py -- prepares the maps of three scans whose faults the pack tool's manifest cannot mend.

    python3 -I ground_v4_prep.py <tool_dir> sandstone <jpg_dir> <png_dir> <out_dir>
    python3 -I ground_v4_prep.py <tool_dir> bedding   <albedo> <normal_dx> <height> <rough> <ao> <out_dir> [strength=1 beds=7 seed=7 repeat=2 hue=1 tone=1]
    python3 -I ground_v4_prep.py <tool_dir> rock      <jpg_dir> <out_dir> [moss_cover=0.25] [wet=0.74] [repeat=2]
    python3 -I ground_v4_prep.py <tool_dir> snow      <jpg_dir> <png_dir> <out_dir> [sastrugi_dir sastrugi_weight]

<tool_dir> holds pack_ground.py (its wrap-around blur, resampling and preview are used, so nothing here makes a seam).
Every output is a PNG in <out_dir>: albedo.png (sRGB), normal_dx.png (green down the picture, as the pack wants),
height.png (16 bit), rough.png, ao.png where made, and diag.png (before | mask | after) to look at.

sandstone  the albedo carries the light of the day it was photographed (brightness follows the slope); the fit
           log(luma) ~ a*nx + b*nz is taken out. Dark lichen blotches (one-off marks) are brought to the brightness
           of the stone around them. The normal map's mean tilt is taken out. Writes albedo.png and normal_dx.png.
bedding    rock is drawn on level ground and on cliffs, where the picture's rows are height. A scan of a level
           surface has no beds, so a cliff drawn with it is one plain face (and the old pack's cliff was a
           photograph from the side, with its shadows in it). This lays the scan repeat x repeat at the scan's
           size and adds beds along the rows: unequal thicknesses, wavy edges, each bed a little paler or
           darker and redder or paler, a thin dark parting between beds that comes and goes, and each bed set
           a little forward or back (height, normal, and the shade of the hollow: no sunlight is painted).
           `tone` scales the beds' differences of shade and tint alone (not the partings, the relief or the
           hollows' shade): the same tile lies flat on a rock shelf, where beds of different shade are stripes.
           Not measured: drawn. Writes all five maps in the final layout (the manifest takes them with repeat 1).
rock       yellow lichen dots and pale scars (the one-off marks that show when the scan repeats) are healed from
           their surroundings; every map is laid repeat x repeat at the scan's size; then a dark olive moss film is laid
           in the hollows and in patches (a tint, seeded noise); roughness: wet rock (x wet), matt moss. Laid 2 x 2
           the rock is life size but its cracks come back every half tile, a grid the eye finds at once on a bank
           (the moss differs from copy to copy in colour, not in brightness); the pack takes it with repeat 1, the
           scan once over the tile. Writes all five maps in the final layout (the manifest takes them with repeat 1).
snow       the dents, twigs and their dark outlines (one-off marks) are covered with clean snow copied from elsewhere
           in the same scan (all maps together); the grey halos are flattened; the normal's mean tilt is taken out.
           With a sastrugi height (a second, procedural map) the result is laid 2 x 2 and gentle wind ridges are added.
"""
import math
import os
import sys

import numpy as np
from PIL import Image

if len(sys.argv) < 3:
    sys.exit(__doc__)
sys.dont_write_bytecode = True      # no __pycache__ beside the tools
sys.path.insert(0, sys.argv[1])
import pack_ground as pg  # noqa: E402

LUMA = pg.LUMA


def rd_rgb(p):
    return pg.load_rgb(p)


def rd_grey(p):
    return pg.load_gray(p)


def wr_rgb(p, a):
    Image.fromarray(pg.to_u8(a)).save(p)


def wr_grey(p, a):
    Image.fromarray(pg.to_u8(a)).save(p)


def wr_grey16(p, a):
    Image.fromarray(np.clip(np.rint(np.asarray(a, np.float64) * 65535.0), 0, 65535).astype(np.uint16)).save(p)


def wr_normal(p, nx, nz):
    ny = np.sqrt(np.maximum(1.0 - nx * nx - nz * nz, 0.0))
    wr_rgb(p, np.dstack([nx * 0.5 + 0.5, nz * 0.5 + 0.5, ny * 0.5 + 0.5]))


def rsd(a):
    med = np.median(a)
    return 1.4826 * float(np.median(np.abs(a - med))) + 1e-9


def sstep(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def blur_excl(a, w, sigma):
    """Blur of `a` that does not look at the places where w = 0 (normalised convolution)."""
    den = np.maximum(pg.blur_wrap(w, sigma), 1e-3)
    if a.ndim == 3:
        return pg.blur_wrap(a * w[..., None], sigma) / den[..., None]
    return pg.blur_wrap(a * w, sigma) / den


def noise(n, sigma, seed):
    """Seamless noise, 0..1 by rank (so a threshold is a share of the area)."""
    rng = np.random.default_rng(seed)
    a = pg.blur_wrap(rng.standard_normal((n, n)).astype(np.float32), sigma)
    r = np.empty(n * n, np.float32)
    r[np.argsort(a.ravel())] = np.linspace(0.0, 1.0, n * n, dtype=np.float32)
    return r.reshape(n, n)


def rank01(a):
    r = np.empty(a.size, np.float32)
    r[np.argsort(a.ravel())] = np.linspace(0.0, 1.0, a.size, dtype=np.float32)
    return r.reshape(a.shape)


def lit(alb_srgb, nx, nz, ao=None, grey=False):
    """The tool's own preview (sun 30 degrees up from the upper left), from maps as floats."""
    A = pg.to_u8(np.sqrt(pg.srgb_to_linear(alb_srgb)))
    aoa = np.ones_like(nx) if ao is None else ao
    B = np.dstack([pg.to_u8(nx * 0.5 + 0.5), pg.to_u8(nz * 0.5 + 0.5), pg.to_u8(aoa)])
    return pg.lit_preview(A, B, grey=grey)


def strip(pics, cell):
    out = Image.new('RGB', (cell * len(pics) + 4 * (len(pics) - 1), cell), (24, 24, 24))
    for i, p in enumerate(pics):
        im = Image.fromarray(p if p.dtype == np.uint8 else pg.to_u8(p)).convert('RGB')
        out.paste(im.resize((cell, cell), Image.LANCZOS), (i * (cell + 4), 0))
    return out


def stack_rows(rows):
    w = max(r.size[0] for r in rows)
    out = Image.new('RGB', (w, sum(r.size[1] for r in rows) + 4 * (len(rows) - 1)), (24, 24, 24))
    y = 0
    for r in rows:
        out.paste(r, (0, y))
        y += r.size[1] + 4
    return out


# ------------------------------------------------------------------------------------------------ sandstone
def prep_sandstone(jpg, png, out):
    os.makedirs(out, exist_ok=True)
    alb = rd_rgb(os.path.join(jpg, 'sandstone_cracks_diff_1k.jpg'))
    nm = rd_rgb(os.path.join(png, 'sandstone_cracks_nor_dx_1k.png'))
    nx, nz = nm[..., 0] * 2 - 1, nm[..., 1] * 2 - 1
    print('normal mean before %+.3f %+.3f' % (nx.mean(), nz.mean()))
    nx = nx - nx.mean()
    nz = nz - nz.mean()
    lin = pg.srgb_to_linear(alb)
    ly = np.log(lin @ LUMA + 1e-3)

    def hp(a):
        return a - pg.blur_wrap(a, 12.0)

    X = np.stack([hp(nx).ravel(), hp(nz).ravel()], 1).astype(np.float64)
    y = hp(ly).ravel().astype(np.float64)
    coef, *_ = np.linalg.lstsq(X, y, rcond=None)
    r2 = 1.0 - float(((y - X @ coef) ** 2).sum() / (y ** 2).sum())
    print('baked light: log luma = %+.3f nx %+.3f nz, R2 %.3f (the light of the photograph)' % (coef[0], coef[1], r2))
    corr = np.clip(coef[0] * nx + coef[1] * nz, math.log(0.80), math.log(1.25))
    lin2 = lin * np.exp(-corr)[..., None]
    lin2 *= (lin @ LUMA).mean() / (lin2 @ LUMA).mean()
    ly2 = np.log(lin2 @ LUMA + 1e-3)
    y2 = hp(ly2).ravel().astype(np.float64)
    c2, *_ = np.linalg.lstsq(X, y2, rcond=None)
    print('after: log luma = %+.3f nx %+.3f nz, R2 %.3f; log-luma sd %.3f -> %.3f' %
          (c2[0], c2[1], 1.0 - float(((y2 - X @ c2) ** 2).sum() / (y2 ** 2).sum()), ly.std(), ly2.std()))
    alb2 = pg.linear_to_srgb(lin2)
    # grey-brown lichen blotches (one-off marks that show when the scan repeats): patches some tens of pixels wide
    # that are darker than their surroundings. Inside them the brightness is brought to that of the stone around
    # (the fine detail and the cracks stay as they are).
    Y = alb2 @ LUMA
    Yb = pg.blur_wrap(Y, 8.0)
    d = Yb / np.maximum(pg.blur_wrap(Y, 80.0), 1e-3) - 1.0
    seed = (d < -2.0 * rsd(d)).astype(np.float32)
    core = (pg.blur_wrap(seed, 6.0) > 0.5).astype(np.float32)
    grown = (pg.blur_wrap(core, 10.0) > 0.08).astype(np.float32)
    F = np.clip(pg.blur_wrap(grown, 6.0) * 1.3, 0.0, 1.0)
    ratio = np.clip(blur_excl(Y, 1.0 - grown, 50.0) / np.maximum(Yb, 1e-3), 0.9, 1.25)
    alb3 = np.clip(alb2 * (1.0 + F * (ratio - 1.0))[..., None], 0.0, 1.0)
    print('dark blotches flattened: %.2f %% of the area' % (100 * grown.mean()))
    wr_rgb(os.path.join(out, 'albedo.png'), alb3)
    wr_normal(os.path.join(out, 'normal_dx.png'), nx, nz)
    strip([pg.to_u8(alb), pg.to_u8(alb2), np.dstack([pg.to_u8(F)] * 3), pg.to_u8(alb3)], 640).save(os.path.join(out, 'diag.png'))


# ------------------------------------------------------------------------------------------------ beds (for the cliffs)
def prep_bedding(f_alb, f_nrm, f_h, f_rough, f_ao, out, strength=1.0, count=7, seed=7, repeat=2, hue=1.0, tone_k=1.0):
    os.makedirs(out, exist_ok=True)
    alb = rd_rgb(f_alb)
    nm = rd_rgb(f_nrm)
    h = rd_grey(f_h)
    rough = rd_grey(f_rough)
    ao = rd_grey(f_ao)
    n = alb.shape[0]
    lin = pg.resample_wrap(pg.srgb_to_linear(alb), n, repeat)
    h = pg.resample_wrap(h, n, repeat)
    rough = np.clip(pg.resample_wrap(rough, n, repeat), 0.0, 1.0)
    ao = np.clip(pg.resample_wrap(ao, n, repeat), 0.0, 1.0)
    nx, nz = pg.resample_wrap(nm[..., 0] * 2 - 1, n, repeat), pg.resample_wrap(nm[..., 1] * 2 - 1, n, repeat)
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    hn = np.clip((h - lo) / (hi - lo), 0.0, 1.0)

    # ---- the beds: unequal thicknesses, each set forward or back, each its own shade
    rng = np.random.default_rng(seed)
    thick = np.exp(rng.normal(0.0, 0.55, count))
    thick = np.maximum(thick / thick.sum(), 0.045)
    thick = thick / thick.sum()
    fwd = rng.uniform(-1.0, 1.0, count)
    tn = rng.uniform(-1.0, 1.0, count)
    tn -= tn.mean()
    rd = rng.uniform(-1.0, 1.0, count)
    u = (np.arange(n, dtype=np.float32) + 0.5) / n
    v = ((np.arange(n, dtype=np.float32) + 0.5) / n)[:, None]
    step = np.zeros((n, n), np.float32)       # set forward or back, -1..1
    tone = np.zeros((n, n), np.float32)
    red = np.zeros((n, n), np.float32)
    part = np.zeros((n, n), np.float32)       # the parting between two beds: a thin line, broken along its length
    fine = (noise(n, 5.0, seed + 14) - 0.5) * 0.010   # the edges are ragged at the scale of a hand too
    width = 0.009                             # half the width over which one bed gives way to the next
    edge = 0.0
    for k in range(count):
        # this bed's lower edge: a wavy line across the tile, the same at both sides (whole waves only). Each edge
        # waves on its own, so between one bed's upper edge and the next bed's lower edge there are lenses that
        # lie in two beds (their steps add) and as many that lie in none: left so (they read as beds pinching out)
        wave = sum(a * np.sin(2 * np.pi * (q * u + rng.random())) for q, a in ((1, 0.012), (2, 0.008), (3, 0.006), (5, 0.003)))
        d = v - (edge + wave[None, :] + fine)                    # > 0: past the edge, in this bed
        d = (d + 0.5) % 1.0 - 0.5                                # the tile wraps
        t = sstep(-width, width, d) * (1.0 - sstep(-width, width, d - thick[k]))
        step += t * fwd[k]
        tone += t * tn[k]
        red += t * rd[k]
        along = 0.25 + 0.75 * sstep(0.25, 0.6, noise(n, 40.0, seed + 31 + k))   # a parting comes and goes
        part = np.maximum(part, np.exp(-(d / 0.0042) ** 2) * along * (0.55 + 0.45 * rng.random()))
        edge += thick[k]
    # relief: a bed set forward stands 1.6 cm proud on a tile 4.2 m wide (0.0038 of the width), times the strength
    depth = 0.0038 * strength
    bx, bz = pg.normal_from_height(np.clip(step * 0.5 + 0.5 - 0.35 * part, 0.0, 1.0), depth * 2.0)
    nx2, nz2 = nx + bx, nz + bz
    ln = np.sqrt(np.maximum(nx2 * nx2 + nz2 * nz2, 1e-9))
    k = np.minimum(1.0, 0.95 / ln)
    nx2, nz2 = nx2 * k, nz2 * k
    # shade: the hollow under a bed that stands proud, and the parting itself (a groove: it sees little sky)
    hollow = np.clip(pg.blur_wrap(step, 9.0) - step, 0.0, 1.0)
    ao2 = np.clip(ao * (1.0 - np.minimum(0.25 * strength, 0.5) * hollow) * (1.0 - np.minimum(0.55 * strength, 0.8) * part), 0.0, 1.0)
    # each bed its own shade and tint; the parting holds dust and varnish and is darker
    lin2 = lin * (1.0 + np.minimum(0.20 * strength * tone_k, 0.45) * tone)[..., None]
    lin2 = lin2 * (1.0 + 0.07 * hue * strength * tone_k * red[..., None] * np.array([0.6, -0.2, -0.9], np.float32))
    lin2 = lin2 * (1.0 - np.minimum(0.42 * strength, 0.75) * part)[..., None]
    alb2 = np.clip(pg.linear_to_srgb(np.clip(lin2, 0.0, 1.0)), 0.0, 1.0)
    h2 = np.clip(0.75 * hn + 0.25 * (step * 0.5 + 0.5) - 0.2 * part, 0.0, 1.0)
    print('beds: %d (thickness %s), normal rms scan %.3f, with beds %.3f; AO mean %.3f -> %.3f; parting covers %.1f %%' %
          (count, ' '.join('%.2f' % t for t in thick), float(np.sqrt((nx * nx + nz * nz).mean())),
           float(np.sqrt((nx2 * nx2 + nz2 * nz2).mean())), ao.mean(), ao2.mean(), 100 * (part > 0.3).mean()))
    wr_rgb(os.path.join(out, 'albedo.png'), alb2)
    wr_grey(os.path.join(out, 'rough.png'), rough)
    wr_normal(os.path.join(out, 'normal_dx.png'), np.clip(nx2, -1, 1), np.clip(nz2, -1, 1))
    wr_grey16(os.path.join(out, 'height.png'), h2)
    wr_grey(os.path.join(out, 'ao.png'), ao2)
    a0 = np.clip(pg.linear_to_srgb(np.clip(lin, 0.0, 1.0)), 0.0, 1.0)
    strip([pg.to_u8(a0), pg.to_u8(alb2), lit(a0, nx, nz, ao), lit(alb2, nx2, nz2, ao2)], 640).save(os.path.join(out, 'diag.png'))


# ------------------------------------------------------------------------------------------------ jungle rock
def prep_rock(jpg, out, cover=0.25, wet=0.74, repeat=2):
    os.makedirs(out, exist_ok=True)
    f = lambda k: os.path.join(jpg, 'Rock050_1K-JPG_%s.jpg' % k)
    alb = rd_rgb(f('Color'))
    h = rd_grey(f('Displacement'))
    rough = rd_grey(f('Roughness'))
    n = alb.shape[0]
    Y = alb @ LUMA
    # yellow lichen: red and green well over blue on a rock that is grey
    yel = np.minimum(alb[..., 0], alb[..., 1]) - alb[..., 2]
    m_y = (pg.blur_wrap((yel > 0.055).astype(np.float32), 1.2) > 0.25).astype(np.float32)
    # pale scars: brighter than their surroundings at the scale of some tens of pixels
    band = pg.blur_wrap(Y, 3.0) - pg.blur_wrap(Y, 28.0)
    m_p = (pg.blur_wrap((band > 3.2 * rsd(band)).astype(np.float32), 3.0) > 0.45).astype(np.float32)
    seed = np.maximum(m_y, m_p)
    grown = (pg.blur_wrap(seed, 3.0) > 0.12).astype(np.float32)
    F = np.clip(pg.blur_wrap(grown, 2.0) * 1.3, 0.0, 1.0)
    print('rock marks: yellow %.2f %%, pale %.2f %%, healed %.2f %% of the area' %
          (100 * m_y.mean(), 100 * m_p.mean(), 100 * grown.mean()))
    base = blur_excl(alb, 1.0 - grown, 14.0)
    detail = Y - pg.blur_wrap(Y, 3.0)
    healed = np.clip(base + 0.8 * detail[..., None], 0.0, 1.0)
    alb2 = alb * (1.0 - F[..., None]) + healed * F[..., None]
    alb_healed = alb2

    # ---- laid repeat x repeat at the scan's size (every map); the moss is laid after, over the whole tile
    nm = rd_rgb(f('NormalDX'))
    ao = rd_grey(f('AmbientOcclusion'))
    nx, nz = nm[..., 0] * 2 - 1, nm[..., 1] * 2 - 1
    if repeat != 1:
        alb2 = np.clip(pg.linear_to_srgb(pg.resample_wrap(pg.srgb_to_linear(alb2), n, repeat)), 0.0, 1.0)
        h = pg.resample_wrap(h, n, repeat)
        rough = pg.resample_wrap(rough, n, repeat)
        ao = np.clip(pg.resample_wrap(ao, n, repeat), 0.0, 1.0)
        nx, nz = pg.resample_wrap(nx, n, repeat), pg.resample_wrap(nz, n, repeat)
    grain = 2.0 / repeat          # the hollows are told at the scan's own scale, whatever the layout

    # moss: an olive film in the hollows, in patches
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    hn = np.clip((h - lo) / (hi - lo), 0.0, 1.0)
    hollow = rank01(pg.blur_wrap(hn, 18.0 * grain) - pg.blur_wrap(hn, 2.5 * grain))        # 1 = well under its surroundings
    score = 0.42 * noise(n, 34.0, 11) + 0.38 * hollow + 0.20 * noise(n, 1.6, 12)
    t = float(np.percentile(score, 100.0 * (1.0 - cover)))
    moss = sstep(t - 0.07, t + 0.07, score)
    lin = pg.srgb_to_linear(alb2)
    ylin = lin @ LUMA
    tint = np.array([0.56, 0.76, 0.27], np.float32)   # a dark olive film, darker than the rock
    mossy = (0.5 * lin + 0.5 * ylin[..., None]) * tint         # the film hides some of the rock's own colour
    k = (0.80 * moss)[..., None]
    lin = lin * (1.0 - k) + mossy * k
    alb3 = pg.linear_to_srgb(lin)
    rough2 = np.clip(rough * wet, 0.0, 1.0)                     # wet rock
    rough2 = rough2 * (1.0 - 0.8 * moss) + 0.90 * 0.8 * moss    # moss is matt
    print('moss covers %.1f %%; roughness mean %.3f -> %.3f' % (100 * moss.mean(), rough.mean(), rough2.mean()))
    wr_rgb(os.path.join(out, 'albedo.png'), alb3)
    wr_grey(os.path.join(out, 'rough.png'), rough2)
    wr_normal(os.path.join(out, 'normal_dx.png'), np.clip(nx, -1, 1), np.clip(nz, -1, 1))
    wr_grey16(os.path.join(out, 'height.png'), hn)
    wr_grey(os.path.join(out, 'ao.png'), ao)
    strip([pg.to_u8(alb), pg.to_u8(alb_healed), pg.to_u8(alb3), lit(alb3, nx, nz, ao)], 640).save(os.path.join(out, 'diag.png'))


# ------------------------------------------------------------------------------------------------ snow
def best_shift(M, need, lo, hi, step=8, avoid=None):
    """The shift (dy, dx) whose source is cleanest for the pixels in `need`: the fewest pixels of `need` whose
    source (the same pixel `shift` away) lies in the mask M."""
    best = None
    for dy in range(-hi, hi + 1, step):
        for dx in range(-hi, hi + 1, step):
            d = math.hypot(dy, dx)
            if d < lo or d > hi:
                continue
            if avoid and any(math.hypot(dy - a[0], dx - a[1]) < lo * 0.5 for a in avoid):
                continue
            src = np.roll(M, (dy, dx), (0, 1))
            bad = float((need * src).sum())
            if best is None or bad < best[0]:
                best = (bad, dy, dx)
    return best


def prep_snow(jpg, png, out, sast_dir=None, sast_w=0.0):
    os.makedirs(out, exist_ok=True)
    alb = rd_rgb(os.path.join(jpg, 'snow_02_diff_1k.jpg'))
    rough = rd_grey(os.path.join(jpg, 'snow_02_rough_1k.jpg'))
    nm = rd_rgb(os.path.join(png, 'snow_02_nor_dx_1k.png'))
    h = rd_grey(os.path.join(png, 'snow_02_disp_1k.png'))
    n = alb.shape[0]
    nx, nz = nm[..., 0] * 2 - 1, nm[..., 1] * 2 - 1
    print('normal mean before %+.3f %+.3f' % (nx.mean(), nz.mean()))
    nx = nx - nx.mean()
    nz = nz - nz.mean()
    Y = alb @ LUMA

    # ---- the marks: dark outlines in the albedo, rims in the normal and the height at the scale of some pixels
    dY = pg.blur_wrap(Y, 1.5) - pg.blur_wrap(Y, 26.0)
    dark = dY < -2.6 * rsd(dY)
    bx = pg.blur_wrap(nx, 3.0) - pg.blur_wrap(nx, 30.0)
    bz = pg.blur_wrap(nz, 3.0) - pg.blur_wrap(nz, 30.0)
    mag = np.sqrt(bx * bx + bz * bz)
    rim = mag > np.median(mag) + 4.0 * rsd(mag)
    dh = pg.blur_wrap(h, 3.0) - pg.blur_wrap(h, 30.0)
    dent = np.abs(dh) > 3.5 * rsd(dh)
    seed = (dark | rim | dent).astype(np.float32)
    core = (pg.blur_wrap(seed, 3.0) > 0.40).astype(np.float32)            # drops lone specks
    M = (pg.blur_wrap(core, 9.0) > 0.06).astype(np.float32)               # grown: the mark and its halo
    print('snow marks: dark %.1f %%, rims %.1f %%, dents %.1f %%; core %.1f %%, covered %.1f %% of the area' %
          (100 * dark.mean(), 100 * rim.mean(), 100 * dent.mean(), 100 * core.mean(), 100 * M.mean()))

    # ---- flatten the grey halos (the albedo's and the roughness's slow changes), looking only at clean snow
    clean = 1.0 - M
    flat = blur_excl(alb, clean, 22.0)
    alb_f = alb / np.maximum(flat, 1e-3) * alb.reshape(-1, 3)[clean.ravel() > 0.5].mean(axis=0)
    h_f = h - blur_excl(h, clean, 8.0)                                    # the grain only (a copied patch then fits)
    lowx, lowz = blur_excl(nx, clean, 40.0), blur_excl(nz, clean, 40.0)
    nx_f, nz_f = nx - 0.5 * lowx, nz - 0.5 * lowz                         # slow tilts at half strength

    # ---- cover the marks with clean snow from elsewhere in the same scan (every map by the same move)
    maps = [alb_f, nx_f, nz_f, h_f, rough]
    outm = [m.copy() for m in maps]
    left = M.copy()
    used = []
    for it in range(6):
        if left.sum() < 1:
            break
        bad, dy, dx = best_shift(M, left, 90, 440, 8, used)
        used.append((dy, dx))
        srcM = np.roll(M, (dy, dx), (0, 1))
        ok = left * (1.0 - srcM)                                          # these pixels get a clean source
        if ok.sum() < 1:
            continue
        Fk = np.clip(pg.blur_wrap(ok, 3.0) * 1.6 - 0.15, 0.0, 1.0) * (1.0 - np.clip(pg.blur_wrap(srcM, 2.0) * 2.0, 0, 1))
        for i, m in enumerate(maps):
            s = np.roll(m, (dy, dx), (0, 1))
            k = Fk[..., None] if m.ndim == 3 else Fk
            outm[i] = outm[i] * (1.0 - k) + s * k
        left = left * srcM
        print('   pass %d: shift (%d, %d), %.2f %% of the area still uncovered' % (it, dy, dx, 100 * left.mean()))
    alb_c, nx_c, nz_c, h_c, rough_c = outm
    alb_c = np.clip(alb_c, 0.0, 1.0)

    rows = [strip([pg.to_u8(alb), np.dstack([pg.to_u8(M)] * 3), pg.to_u8(alb_c)], 560),
            strip([lit(alb, nx, nz), lit(alb_c, nx_c, nz_c), lit(alb_c, nx_c, nz_c, grey=True)], 560)]

    hs = h_c - h_c.min()
    hs = hs / max(float(hs.max()), 1e-6)
    if sast_dir and sast_w > 0:
        # laid 2 x 2 at the scan's size, then gentle wind ridges from the second (procedural) height on top
        a2 = pg.resample_wrap(alb_c, n, 2)
        nx2, nz2 = pg.resample_wrap(nx_c, n, 2), pg.resample_wrap(nz_c, n, 2)
        h2 = pg.resample_wrap(hs, n, 2)
        r2 = pg.resample_wrap(rough_c, n, 2)
        sh = rd_grey(os.path.join(sast_dir, 'Snow008A_1K-JPG_Displacement.jpg'))
        sh = pg.blur_wrap(sh, 4.0)
        lo, hi = np.percentile(sh, 0.5), np.percentile(sh, 99.5)
        sh = np.clip((sh - lo) / (hi - lo), 0.0, 1.0)
        sx, sz = pg.normal_from_height(sh, 0.012 * sast_w)
        nx2, nz2 = nx2 + sx, nz2 + sz
        lo, hi = np.percentile(h2, 0.5), np.percentile(h2, 99.5)
        h2 = np.clip((h2 - lo) / (hi - lo), 0.0, 1.0)
        hh = 0.35 * h2 + 0.65 * sh
        print('sastrugi: normal rms of the ridges %.3f, of the grain %.3f' %
              (math.sqrt(float((sx * sx + sz * sz).mean() / 2)), math.sqrt(float((nx2 * nx2 + nz2 * nz2).mean() / 2))))
        rows.append(strip([lit(a2, nx2, nz2), lit(a2, nx2, nz2, grey=True), np.dstack([pg.to_u8(hh)] * 3)], 560))
        alb_c, nx_c, nz_c, hs, rough_c = np.clip(a2, 0, 1), nx2, nz2, hh, r2
    wr_rgb(os.path.join(out, 'albedo.png'), alb_c)
    wr_normal(os.path.join(out, 'normal_dx.png'), np.clip(nx_c, -1, 1), np.clip(nz_c, -1, 1))
    wr_grey16(os.path.join(out, 'height.png'), hs)
    wr_grey(os.path.join(out, 'rough.png'), np.clip(rough_c, 0, 1))
    stack_rows(rows).save(os.path.join(out, 'diag.png'))
    print('normal mean after %+.4f %+.4f, rms %.3f' % (nx_c.mean(), nz_c.mean(), math.sqrt(float((nx_c ** 2 + nz_c ** 2).mean()))))


def main(a):
    if len(a) >= 6 and a[2] == 'sandstone':
        return prep_sandstone(a[3], a[4], a[5])
    if len(a) >= 9 and a[2] == 'bedding':
        o = a[9:]
        return prep_bedding(a[3], a[4], a[5], a[6], a[7], a[8], float(o[0]) if len(o) > 0 else 1.0, int(o[1]) if len(o) > 1 else 7,
                            int(o[2]) if len(o) > 2 else 7, int(o[3]) if len(o) > 3 else 2, float(o[4]) if len(o) > 4 else 1.0,
                            float(o[5]) if len(o) > 5 else 1.0)
    if len(a) >= 5 and a[2] == 'rock':
        return prep_rock(a[3], a[4], float(a[5]) if len(a) > 5 else 0.25, float(a[6]) if len(a) > 6 else 0.74, int(a[7]) if len(a) > 7 else 2)
    if len(a) >= 6 and a[2] == 'snow':
        return prep_snow(a[3], a[4], a[5], a[6] if len(a) > 6 else None, float(a[7]) if len(a) > 7 else 0.0)
    sys.stderr.write(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
