#!/usr/bin/env python3
"""pack_ground.py -- builds and inspects the ground material pack (site/assets/aaa/pbrpack_*.bin, 'BMPB' version 3).

    python3 -I tools/aaa/pack_ground.py build    <manifest.json> <out.bin> [work_dir]
    python3 -I tools/aaa/pack_ground.py sheet    <pack.bin> <out_dir> [cell_px=512]
    python3 -I tools/aaa/pack_ground.py check    <pack.bin>
    python3 -I tools/aaa/pack_ground.py extract  <pack.bin> <out_dir>
    python3 -I tools/aaa/pack_ground.py selftest

Needs numpy and Pillow (with WebP) only.

THE FILE (little-endian; read by src/gpu/aaapacks.js parsePbrPackV2, which this tool must never outgrow)
    0   u32  magic 0x42504D42, the bytes 'B','M','P','B'
    4   u32  version 3                       (the loader takes 2 or 3)
    8   u32  0                               (the loader does not read it)
    12  u32  srcN: the side of every image, 1024      (the loader wants >= 64)
    16  u32  count: the number of layers, 8 or 9      (the loader wants 1..16; a ninth is the Prairie's ground,
                                                     which the loader hands the Prairie as slot 7: groundLayersFor)
    20  44 bytes of zero                     (the loader does not read them)
    64  count x (u32 lenA, u32 lenB, u32 lenC)
    ..  the images, layer after layer, A then B then C: WebP (lossy, RGB, no alpha), srcN x srcN.
        The loader also takes PNG (0x89 0x50) and JPEG (0xFF 0xD8), told by their first two bytes.
    A   RGB = albedo. The shader SQUARES it (pbrLin = alb * alb): the stored value is the square root of linear light.
    B   R = normal x, G = normal z, B = micro-AO (1 = open).  The shader: n = normalize(n + (2R-1, 0, 2G-1) * weight).
    C   R = height (1 = high), G = roughness (1 = rough), B = the AO again (the loader does not read C's blue).
    The picture's column is world x (u), its row, going DOWN, is world z (v). A height field's normal is
    (-dh/dx, 1, -dh/dz), so R-0.5 goes as MINUS dHeight/d(column) and G-0.5 as MINUS dHeight/d(row, downward).
    That is the "DirectX" green. An "OpenGL" normal map (Poly Haven's nor_gl, ambientCG's NormalGL) has green
    pointing UP the picture and must have its green turned over: G_pack = 1 - G_gl. `selftest` and `check` prove it.

THE MANIFEST (JSON; a path is taken from work_dir if one is given, else from the manifest's own folder, unless it is
absolute)
    { "size": 1024,                      side of every image (default 1024)
      "quality": [93, 92, 90],           WebP quality of A, B, C (default: what v3 used), method 6
      "max_mb": 8.0,                     (MB of a million bytes) if the pack comes out larger, all three qualities are lowered together, 2 at a
                                         time, until it fits (never below 60; the odd step between is then tried too).
                                         null: never lowered.
      "precompensate": true,             image B is encoded with the loss of WebP's half-resolution colour undone ahead
                                         of the encoder (see encode_webp_precomp). false: plain encoding, as v3 had.
      "seam_gate": true,                 a map that does not meet itself across the tile's edges fails the build.
                                         false: the seams are printed and the build goes on (`extract` writes it so:
                                         its maps are decoded WebP, whose smoothing the measure would take for seams).
      "layers": [ 8 or 9 entries, slot 0 first ] }
      A field whose name begins with "_" is not read here (the fetch and build scripts keep theirs so).
    A layer:
      name               text, only printed
      albedo             path (RGB picture, sRGB)                                      REQUIRED
      height             path (grey; white = high)                                     REQUIRED
      rough              path, or a number (the same roughness everywhere), or null (0.85)
      ao                 path, or null: a cavity AO is made from the height
      normal             path, or null: the normal is made from the height
        A path of a grey map may end in "#r", "#g" or "#b" to take one channel of a colour picture (an "arm" picture:
        "x_arm_1k.jpg#r" is its AO, "#g" its roughness). Without it a colour picture's three channels are averaged.
      normal_convention  "gl" (green up the picture: Poly Haven nor_gl, ambientCG NormalGL; the tool turns the green
                         over), "dx" (green down the picture: nor_dx, NormalDX; taken as it is), or "from_height"
                         (the normal file is not read). Default: "gl" where a normal is named, else "from_height".
      rotate             0, 90, 180 or 270: every map is turned by so many degrees COUNTER-clockwise (as PIL's
                         Image.rotate and numpy.rot90 turn), and the normal's vector is turned with them. Default 0.
      repeat             whole number n >= 1: the scan is laid n x n times inside the image and the whole brought to
                         `size` (so a scan of 1 m, on a tile of 3 m, takes repeat 3). Default 1.
      albedo_gain        multiplies the albedo's LINEAR light (the reflectance). Default 1.
      albedo_tint        [r, g, b], multiplies linear light a channel. Default [1, 1, 1].
      albedo_sat         saturation: 0 grey, 1 as it is, above 1 more. Works on the stored values. Default 1.
      contrast           contrast of the albedo's brightness about its mean (hue kept); on the stored values. Default 1.
      delight            0..1: how much of the albedo's low-frequency BRIGHTNESS is taken out (a flat field: the
                         brightness is divided by its own wide blur; the hue is kept). Default 0.
      normal_strength    multiplies the SLOPE the normal stands for (not its x and z: a steep normal stays a unit
                         vector). Default 1.
      height_gain        contrast of the stored height about 0.5. Default 1. A normal or an AO made from the height is
                         made from the height after this gain; a normal or AO read from a file is not touched by it.
      rough_gain         multiplies the roughness. Default 1.
    Beyond those (all may be left out):
      albedo_space       "srgb" (default): the file is an ordinary sRGB picture; it is stored as the square root of its
                         linear light, so that the shader's square gives the true linear albedo.
                         "stored": the file already holds what the pack holds (v3's own images); passed through.
      height_levels      "auto" (default): the height is stretched so that its 0.5th..99.5th percentiles fill 0..1
                         (scans' displacement maps use a small part of the range). "none": as it is in the file.
      height_invert      true: the file is a depth (white = low). Default false.
      height_depth       for a normal or AO made from the height: the height's full range (0..1) as a fraction of the
                         tile's width (0.02: a tile of 2.5 m has 5 cm of relief). Default 0.02.
      ao_gain            deepens (above 1) or lightens (below 1) the AO: ao = 1 - (1 - ao) * ao_gain. Default 1.
      cavity             0 or more: the albedo's linear light is multiplied by AO ** cavity (the AO after ao_gain), so
                         that cracks and the gaps between leaves are dark in the albedo itself. Default 0. Why a pack
                         wants it: the ground shader takes a texel's own brightness only where it is darker than about
                         half the land's painted colour (its factor clamp((cLum / pbrLuma) * 0.82 + 0.24, 0.36, 1.80)
                         is at its upper end there); a brighter texel gives a quarter of its contrast. A scan with
                         its shade taken out, as scans come, therefore reads flat in the game; v3's pictures had
                         black cracks painted in.
      delight_radius     the blur of `delight` as a fraction of the image's width. Default 0.08.
      delight_chroma     0..1: takes out the low-frequency COLOUR too (patches of another hue). Default 0.
      note, source, license, url, and any field whose name begins with "_": free text, not read.
    Any other field is refused (a misspelt name must not pass for a default).
    With everything at its default, albedo_space "stored", height_levels "none", normal_convention "dx", and the
    files at `size`, a layer is passed through byte for byte before the WebP encoder (`extract` writes such a manifest).
    `delight` takes out of a brightness pattern of wavelength L (in tile widths) the share exp(-2 pi^2 (radius/L)^2):
    at the default radius 0.08, 88 % of a pattern as wide as the tile, 60 % of one half as wide, 32 % of a third.
    A JPEG from the libraries keeps colour at half resolution: take a normal map (and an "arm" picture) as PNG.

Every filter and every resampling wraps around the edges, so a seamless scan stays seamless. `check` measures it.
"""
import io
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

MAGIC = 0x42504D42  # 'BMPB'
VERSION = 3
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
SLOTS = ['sand', 'sandstone', 'dried_mud', 'dry_earth', 'grey_rock', 'snow', 'jungle_rock', 'forest_floor',
         'prairie_ground']                                     # the ninth: drawn as slot 7 on the Prairie
SLOT_NRM_W = [0.58, 0.74, 0.62, 0.52, 0.74, 0.48, 0.74, 0.62, 0.62]   # pNrmW of wgsl/painted.js, a slot
DEFAULT_QUALITY = (93, 92, 90)                                 # what the notebook of v3 used, with method 6
PACK_FORMATS = ['WEBP', 'PNG', 'JPEG']      # what the game's loader takes for a pack's image; no other decoder is tried


def slot_name(i):
    return SLOTS[i] if i < len(SLOTS) else 'layer%d' % i


# ---------------------------------------------------------------------------------------------- colour
def srgb_to_linear(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)


def linear_to_srgb(l):
    l = np.clip(l, 0.0, 1.0)
    return np.where(l <= 0.0031308, l * 12.92, 1.055 * np.power(l, 1.0 / 2.4) - 0.055).astype(np.float32)


def to_u8(a):
    return np.clip(np.rint(np.asarray(a, np.float64) * 255.0), 0, 255).astype(np.uint8)


# ---------------------------------------------------------------------------------------------- filters that wrap
def blur_wrap(a, sigma):
    """Gaussian blur of `sigma` pixels on a torus (in the frequency domain: exact, and it cannot make a seam)."""
    if sigma <= 0:
        return a
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2.0 * (math.pi ** 2) * (sigma ** 2) * (fx * fx + fy * fy))
    if a.ndim == 2:
        return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w)).astype(np.float32)
    return np.stack([np.fft.irfft2(np.fft.rfft2(a[..., c]) * g, s=(h, w)) for c in range(a.shape[2])], -1).astype(np.float32)


def _lanczos(x, a=3.0):
    x = np.abs(x)
    out = np.sinc(x) * np.sinc(x / a)
    out[x >= a] = 0.0
    return out


def _taps(src_n, out_n, repeat):
    scale = src_n * repeat / float(out_n)            # source texels to one texel of the result
    fs = max(scale, 1.0)                             # the kernel widens when the picture shrinks (no aliasing)
    centre = (np.arange(out_n) + 0.5) * scale - 0.5
    k = int(math.ceil(3.0 * fs)) * 2 + 1
    idx = (np.floor(centre).astype(np.int64) - k // 2)[:, None] + np.arange(k)[None, :]
    w = _lanczos((idx - centre[:, None]) / fs)
    w /= w.sum(axis=1, keepdims=True)
    return np.mod(idx, src_n), w.astype(np.float32)


def resample_wrap(a, out_n, repeat=1):
    """The square picture `a`, laid repeat x repeat times, brought to out_n x out_n with a Lanczos-3 filter whose taps
    wrap around the edges. Nothing is done (the very same array comes back) when no change of size is asked."""
    src_n = a.shape[0]
    if src_n == out_n and repeat == 1:
        return a
    idx, w = _taps(src_n, out_n, repeat)
    tail = (1,) * (a.ndim - 1)
    out = np.zeros((out_n,) + a.shape[1:], np.float32)
    for k in range(idx.shape[1]):
        out += a[idx[:, k]] * w[:, k].reshape((-1,) + tail)
    a = out
    tail = (1,) * (a.ndim - 2)
    out = np.zeros((out_n, out_n) + a.shape[2:], np.float32)
    for k in range(idx.shape[1]):
        out += a[:, idx[:, k]] * w[:, k].reshape((1, -1) + tail)
    return out


# ---------------------------------------------------------------------------------------------- the pack
def read_pack(path):
    """-> dict: header (16 u32), size, count, toc [(lenA, lenB, lenC)], blobs [[A, B, C]], images [[A, B, C]] (uint8 RGB)."""
    with open(path, 'rb') as f:
        b = f.read()
    if len(b) < 64:
        raise SystemExit('%s: shorter than a header' % path)
    hdr = struct.unpack_from('<16I', b, 0)
    magic, ver, _, src_n, cnt = hdr[:5]
    if magic != MAGIC or ver not in (2, 3):
        raise SystemExit('%s: not a BMPB pack of version 2 or 3 (magic %08x, version %d)' % (path, magic, ver))
    if not (1 <= cnt <= 16) or src_n < 64 or len(b) < 64 + cnt * 12:
        raise SystemExit('%s: a header the loader would refuse (srcN %d, count %d)' % (path, src_n, cnt))
    off = 64 + cnt * 12
    toc, blobs, images = [], [], []
    for t in range(cnt):
        lens = struct.unpack_from('<III', b, 64 + t * 12)
        if off + sum(lens) > len(b):
            raise SystemExit('%s: layer %d runs past the end of the file' % (path, t))
        bl, im = [], []
        for ln in lens:
            blob = b[off:off + ln]
            off += ln
            pic = Image.open(io.BytesIO(blob), formats=PACK_FORMATS)
            pic.load()
            bl.append(blob)
            im.append(np.asarray(pic.convert('RGB')))
        toc.append(lens)
        blobs.append(bl)
        images.append(im)
    return {'header': hdr, 'size': src_n, 'count': cnt, 'toc': toc, 'blobs': blobs, 'images': images,
            'bytes': len(b), 'end': off}


def write_pack(path, size, streams):
    hdr = bytearray(64)
    struct.pack_into('<IIIIIII', hdr, 0, MAGIC, VERSION, 0, size, len(streams), 0, 0)
    toc, body = bytearray(), bytearray()
    for a, b, c in streams:
        toc += struct.pack('<III', len(a), len(b), len(c))
        body += a + b + c
    with open(path, 'wb') as f:
        f.write(hdr)
        f.write(toc)
        f.write(body)
    return 64 + len(toc) + len(body)


def encode_webp(u8, quality, method=6):
    buf = io.BytesIO()
    Image.fromarray(u8).save(buf, format='WEBP', quality=int(quality), method=method)
    return buf.getvalue()


def decode_rgb(blob):
    im = Image.open(io.BytesIO(blob), formats=PACK_FORMATS)
    im.load()
    return np.asarray(im.convert('RGB'))


def _box2(a):
    a = a.astype(np.float32)
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) * 0.25


def encode_webp_precomp(u8, quality, rounds=3, step=0.8):
    """Lossy WebP keeps colour differences at half resolution, and its decoder blurs them on the way back. A natural
    picture does not mind; image B does, its three channels (normal x, normal z, AO) being three unrelated pictures:
    each loses fine detail and takes on the others'. The loss at HALF size (512, what the phone reads) can be undone
    ahead of the encoder: encode, decode, and add to the encoder's input what the decode lacks at half size; a few
    rounds. Measured on a scanned normal: the error at 512 falls by half for a tenth more bytes; at 1024 it falls a
    little too (what is lost there cannot be put back: the format has no room for it)."""
    if u8.shape[0] % 2 or u8.shape[1] % 2:
        return encode_webp(u8, quality)
    target = _box2(u8)
    x = u8.astype(np.float32)
    for _ in range(rounds):
        d = decode_rgb(encode_webp(to_u8(x / 255.0), quality, 4))
        e = target - _box2(d)
        x = np.clip(x + np.repeat(np.repeat(e, 2, axis=0), 2, axis=1) * step, 0.0, 255.0)
    return encode_webp(to_u8(x / 255.0), quality)


# ---------------------------------------------------------------------------------------------- reading the maps
def _open(path):
    chan = None
    if len(path) > 2 and path[-2] == '#' and path[-1].lower() in 'rgb':
        chan = 'rgb'.index(path[-1].lower())
        path = path[:-2]
    try:
        im = Image.open(path, formats=['JPEG', 'PNG'])   # a scan is one of these two; no other decoder is tried
        im.load()
    except Exception as e:
        raise SystemExit('cannot read the picture %s: %s' % (path, e))
    if im.mode in ('P', 'CMYK', '1', 'LA', 'PA', 'RGBA', 'RGBX', 'YCbCr'):
        im = im.convert('L' if im.mode in ('1', 'LA') else 'RGB')
    a = np.asarray(im)
    if a.dtype == np.uint8:
        f = a.astype(np.float32) / 255.0
    elif a.dtype == np.uint16:
        f = a.astype(np.float32) / 65535.0
    elif a.dtype.kind in 'iu':
        f = a.astype(np.float32) / (65535.0 if a.max() > 255 else 255.0)
    else:
        f = np.clip(a.astype(np.float32), 0.0, 1.0)
    if f.shape[0] != f.shape[1]:
        raise SystemExit('%s is %d x %d: a map must be square' % (path, f.shape[1], f.shape[0]))
    return f, chan, path


def load_rgb(path):
    f, _, _ = _open(path)
    if f.ndim == 2:
        f = np.repeat(f[..., None], 3, axis=2)
    return np.ascontiguousarray(f[..., :3])


def load_gray(path):
    f, chan, _ = _open(path)
    if f.ndim == 2:
        return f
    return np.ascontiguousarray(f[..., chan]) if chan is not None else f[..., :3].mean(axis=2).astype(np.float32)


# ---------------------------------------------------------------------------------------------- normals and AO
def normal_from_height(h, depth):
    """Unit normal's x and z (pack convention: x along the columns, z down the rows) of the height field h (0..1),
    whose full range is `depth` of the tile's width. A hair of blur first: an 8-bit height is a staircase."""
    n = h.shape[0]
    hs = blur_wrap(h, 0.6)
    sx = -(np.roll(hs, -1, 1) - np.roll(hs, 1, 1)) * (0.5 * n * depth)
    sz = -(np.roll(hs, -1, 0) - np.roll(hs, 1, 0)) * (0.5 * n * depth)
    inv = 1.0 / np.sqrt(1.0 + sx * sx + sz * sz)
    return (sx * inv).astype(np.float32), (sz * inv).astype(np.float32)


def scale_normal(nx, nz, k):
    """Multiplies the slope the normal stands for by k."""
    if k == 1:
        return nx, nz
    ny = np.sqrt(np.maximum(1.0 - nx * nx - nz * nz, 1e-4))
    sx, sz = nx / ny * k, nz / ny * k
    inv = 1.0 / np.sqrt(1.0 + sx * sx + sz * sz)
    return (sx * inv).astype(np.float32), (sz * inv).astype(np.float32)


def ao_from_height(h, depth):
    """A cavity AO: how far a point lies under the blurred height around it, at three radii, each turned into the
    sine of the horizon's angle it stands for (the depth over the radius)."""
    n = h.shape[0]
    occ = np.zeros_like(h, dtype=np.float32)
    radii = (n / 256.0, n / 96.0, n / 40.0)
    for r in radii:
        t = np.maximum(blur_wrap(h, r) - h, 0.0) * (depth * n / r)
        occ += t / np.sqrt(1.0 + t * t)
    return np.clip(1.0 - 1.5 * occ / len(radii), 0.12, 1.0).astype(np.float32)


def rot_maps(maps, nx, nz, quarter_turns):
    """Turns every map counter-clockwise by quarter turns, and the normal's vector with them. A step in the old
    picture (d_row, d_col) is the step (-d_col, d_row) in the new one, so (x, z) becomes (z, -x)."""
    k = quarter_turns % 4
    maps = [None if m is None else np.ascontiguousarray(np.rot90(m, k)) for m in maps]
    for _ in range(k):
        if nx is not None:
            nx, nz = np.rot90(nz), -np.rot90(nx)
    if nx is not None:
        nx, nz = np.ascontiguousarray(nx), np.ascontiguousarray(nz)
    return maps, nx, nz


# ---------------------------------------------------------------------------------------------- one layer
def _num(e, key, default):
    v = e.get(key, default)
    if v is None:
        return default
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise SystemExit('layer "%s": %s must be a number' % (e.get('name', '?'), key))
    return float(v)


KNOWN = {'name', 'albedo', 'height', 'rough', 'ao', 'normal', 'normal_convention', 'rotate', 'repeat', 'albedo_gain',
         'albedo_sat', 'albedo_tint', 'contrast', 'cavity', 'delight', 'normal_strength', 'height_gain', 'rough_gain',
         'albedo_space', 'height_levels', 'height_invert', 'height_depth', 'ao_gain', 'delight_radius',
         'delight_chroma', 'note', 'source', 'license', 'url'}


def build_layer(e, size, base):
    name = str(e.get('name', '?'))
    for k in e:
        if k not in KNOWN and not k.startswith('_'):
            raise SystemExit('layer "%s": unknown field "%s"' % (name, k))

    def P(v):
        return v if os.path.isabs(v) else os.path.join(base, v)

    if not e.get('albedo') or not e.get('height'):
        raise SystemExit('layer "%s": albedo and height are required' % name)
    space = e.get('albedo_space', 'srgb')
    if space not in ('srgb', 'stored'):
        raise SystemExit('layer "%s": albedo_space must be "srgb" or "stored"' % name)
    alb = load_rgb(P(e['albedo']))
    lin = srgb_to_linear(alb) if space == 'srgb' else alb * alb
    h = load_gray(P(e['height']))
    if not isinstance(e.get('height_invert', False), bool):
        raise SystemExit('layer "%s": height_invert must be true or false' % name)
    if e.get('height_invert'):
        h = 1.0 - h
    rough = e.get('rough')
    rough_const = None
    if rough is None:
        rough_const = 0.85
    elif isinstance(rough, (int, float)) and not isinstance(rough, bool):
        rough_const = float(rough)
    rough = None if rough_const is not None else load_gray(P(rough))
    ao = load_gray(P(e['ao'])) if e.get('ao') else None
    conv = e.get('normal_convention', 'gl' if e.get('normal') else 'from_height')
    if conv not in ('gl', 'dx', 'from_height'):
        raise SystemExit('layer "%s": normal_convention must be "gl", "dx" or "from_height"' % name)
    if conv != 'from_height' and not e.get('normal'):
        raise SystemExit('layer "%s": normal_convention "%s" but no normal file' % (name, conv))
    nx = nz = None
    if conv != 'from_height':
        nm = load_rgb(P(e['normal']))
        nx = nm[..., 0] * 2.0 - 1.0
        nz = nm[..., 1] * 2.0 - 1.0
        if conv == 'gl':
            nz = -nz          # green up the picture -> z down the rows
    rotate = _num(e, 'rotate', 0)
    if rotate not in (0, 90, 180, 270):
        raise SystemExit('layer "%s": rotate must be 0, 90, 180 or 270' % name)
    repeat = e.get('repeat', 1)
    if isinstance(repeat, bool) or not isinstance(repeat, int) or repeat < 1:
        raise SystemExit('layer "%s": repeat must be a whole number >= 1' % name)

    rotate = int(rotate)
    (lin, h, rough, ao), nx, nz = rot_maps([lin, h, rough, ao], nx, nz, rotate // 90)
    lin = resample_wrap(lin, size, repeat)
    h = resample_wrap(h, size, repeat)
    rough = np.full((size, size), rough_const, np.float32) if rough is None else resample_wrap(rough, size, repeat)
    if ao is not None:
        ao = resample_wrap(ao, size, repeat)
    if nx is not None:
        nx = resample_wrap(nx, size, repeat)
        nz = resample_wrap(nz, size, repeat)

    # ---- height
    levels = e.get('height_levels', 'auto')
    if levels not in ('auto', 'none'):
        raise SystemExit('layer "%s": height_levels must be "auto" or "none"' % name)
    if levels == 'auto':
        lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
        h = (h - lo) / max(float(hi - lo), 1e-4)
    hg = _num(e, 'height_gain', 1.0)
    if hg != 1.0:
        h = 0.5 + (h - 0.5) * hg
    h = np.clip(h, 0.0, 1.0).astype(np.float32)
    depth = _num(e, 'height_depth', 0.02)

    # ---- normal
    if nx is None:
        nx, nz = normal_from_height(h, depth)
    nx, nz = scale_normal(nx, nz, _num(e, 'normal_strength', 1.0))

    # ---- AO
    ao_made = ao is None
    if ao_made:
        ao = ao_from_height(h, depth)
    ag = _num(e, 'ao_gain', 1.0)
    if ag != 1.0:
        ao = 1.0 - (1.0 - ao) * ag
    ao = np.clip(ao, 0.0, 1.0)

    # ---- roughness
    rg = _num(e, 'rough_gain', 1.0)
    if rg != 1.0:
        rough = rough * rg
    rough = np.clip(rough, 0.0, 1.0)

    # ---- albedo: flat field, tint and gain in linear light; saturation and contrast on the stored values
    lin = np.maximum(lin, 0.0)
    dl, dc = _num(e, 'delight', 0.0), _num(e, 'delight_chroma', 0.0)
    if not (0.0 <= dl <= 1.0 and 0.0 <= dc <= 1.0):
        raise SystemExit('layer "%s": delight and delight_chroma must be 0..1' % name)
    if dl > 0 or dc > 0:
        sig = _num(e, 'delight_radius', 0.08) * size
        eps = 1e-3
        ly = np.log(lin @ LUMA + eps)
        low_y = blur_wrap(ly, sig)
        low_y -= low_y.mean()
        corr = np.repeat((dl * low_y)[..., None], 3, axis=2)
        if dc > 0:
            lc = np.log(lin + eps) - ly[..., None]
            low_c = blur_wrap(lc, sig)
            low_c -= low_c.mean(axis=(0, 1), keepdims=True)
            corr = corr + dc * low_c
        lin = np.maximum((lin + eps) * np.exp(-corr) - eps, 0.0)
    tint = e.get('albedo_tint') or [1, 1, 1]
    if len(tint) != 3:
        raise SystemExit('layer "%s": albedo_tint must be [r, g, b]' % name)
    mul = np.array([float(t) for t in tint], np.float32) * _num(e, 'albedo_gain', 1.0)
    if not np.all(mul == 1.0):
        lin = lin * mul
    cv = _num(e, 'cavity', 0.0)
    if cv < 0:
        raise SystemExit('layer "%s": cavity must be 0 or more' % name)
    if cv > 0:
        lin = lin * np.power(np.maximum(ao, 1e-3), cv)[..., None].astype(np.float32)
    st = np.sqrt(np.clip(lin, 0.0, 1.0)).astype(np.float32)
    sat = _num(e, 'albedo_sat', 1.0)
    if sat != 1.0:
        y = (st @ LUMA)[..., None]
        st = np.clip(y + (st - y) * sat, 0.0, 1.0)
    con = _num(e, 'contrast', 1.0)
    if con != 1.0:
        y = st @ LUMA
        y2 = np.clip(y.mean() + (y - y.mean()) * con, 0.0, 1.0)
        st = np.clip(st * (y2 / np.maximum(y, 1e-4))[..., None], 0.0, 1.0)

    A = to_u8(st)
    ao8 = to_u8(ao)
    B = np.stack([to_u8(nx * 0.5 + 0.5), to_u8(nz * 0.5 + 0.5), ao8], -1)
    C = np.stack([to_u8(h), to_u8(rough), ao8], -1)
    info = {'name': name, 'normal': conv, 'ao': 'from height' if ao_made else 'file', 'rotate': rotate, 'repeat': repeat}
    return A, B, C, info


# ---------------------------------------------------------------------------------------------- measures
def seam_steps(img):
    """(step across the left/right wrap, typical step between columns inside, the same top/bottom and rows), in the
    picture's own units (mean absolute difference)."""
    a = img.astype(np.float32)
    if a.ndim == 2:
        a = a[..., None]
    return (float(np.abs(a[:, 0] - a[:, -1]).mean()), float(np.abs(a[:, 1:] - a[:, :-1]).mean()),
            float(np.abs(a[0, :] - a[-1, :]).mean()), float(np.abs(a[1:, :] - a[:-1, :]).mean()))


def seam_ratio(img):
    """(left/right, top/bottom): the step across the wrap, over the typical step between neighbours inside. A
    seamless picture gives about 1."""
    ex, ix, ey, iy = seam_steps(img)
    return ex / max(ix, 1e-6), ey / max(iy, 1e-6)


def layer_maps(A, B, C):
    return (('albedo', A), ('normal', B[..., :2]), ('height', C[..., 0]), ('rough', C[..., 1]), ('AO', B[..., 2]))


def _corr(a, b):
    a = a - a.mean()
    b = b - b.mean()
    d = math.sqrt(float((a * a).sum()) * float((b * b).sum()))
    return float((a * b).sum() / d) if d > 0 else 0.0


def normal_sign(B, C, sigma=1.5):
    """Correlation of the stored normal with MINUS the height's finite differences (both a little blurred): of R-0.5
    with -dH/d(column), and of G-0.5 with -dH/d(row, downward). Both positive: the pack's convention."""
    h = blur_wrap(C[..., 0].astype(np.float32) / 255.0, sigma)
    r = blur_wrap(B[..., 0].astype(np.float32) / 255.0 - 0.5, sigma)
    g = blur_wrap(B[..., 1].astype(np.float32) / 255.0 - 0.5, sigma)
    dcol = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    drow = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    return _corr(r, -dcol), _corr(g, -drow)


def layer_stats(A, B, C):
    a = A.astype(np.float32) / 255.0
    lin = a * a
    n = B[..., :2].astype(np.float32) / 255.0 * 2.0 - 1.0
    return {
        'alb_stored': [round(float(x), 3) for x in a.mean(axis=(0, 1))],
        'alb_linear_luma': round(float((lin @ LUMA).mean()), 4),
        'alb_stored_luma_sd': round(float((a @ LUMA).std()), 4),
        'nrm_rms': round(float(np.sqrt((n * n).mean())), 4),
        'nrm_mean': [round(float(x), 4) for x in n.mean(axis=(0, 1))],
        'height_mean': round(float(C[..., 0].mean() / 255.0), 3),
        'height_sd': round(float(C[..., 0].std() / 255.0), 3),
        'rough_mean': round(float(C[..., 1].mean() / 255.0), 3),
        'rough_min': round(float(np.percentile(C[..., 1], 1) / 255.0), 3),
        'ao_mean': round(float(B[..., 2].mean() / 255.0), 3),
        'ao_p1': round(float(np.percentile(B[..., 2], 1) / 255.0), 3),
        'alb_black': round(float((A.max(axis=2) < 8).mean()) * 100.0, 1),      # % of texels darker than 8/255
        'ao_zero': round(float((B[..., 2] < 8).mean()) * 100.0, 1),
    }


def print_seams(triples, names, title):
    """Seam ratios of every map of every layer; -> the number of seams flagged. A ratio is flagged only where the step across the
    wrap is also more than 1.5 eight-bit steps over the step inside (a smooth map's codec noise gives ratios of 2 on
    steps of a fraction of a level, which nobody can see)."""
    print(title)
    print('layer                 L/R,T/B:  albedo       normal       height       rough        AO')
    worst, flags = 0.0, []
    for t, (A, B, C) in enumerate(triples):
        cells = []
        for nm, m in layer_maps(A, B, C):
            ex, ix, ey, iy = seam_steps(m)
            rx, ry = ex / max(ix, 1e-6), ey / max(iy, 1e-6)
            cells.append('%5.2f,%5.2f' % (rx, ry))
            for side, r, e, i in (('L/R', rx, ex, ix), ('T/B', ry, ey, iy)):
                if r > 1.6 and e - i > 1.5:
                    worst = max(worst, r)
                    flags.append('   SEAM layer %d %s %s: the step across the wrap is %.1f eight-bit steps, inside %.2f (ratio %.1f)' %
                                 (t, nm, side, e, i, r))
        print('%d %-18s           %s' % (t, names[t][:18], '  '.join(cells)))
    for f in flags:
        print(f)
    if not flags:
        print('   no seam (no map steps across a wrap by 1.5 eight-bit steps more than it steps inside)')
    return len(flags)


def print_check(pack, names=None):
    """The pack as it is read back. -> the number of layers whose normal has the wrong sign (a fault). The seams
    are printed for the eye only: a lossy encoder smooths the inside of a map and leaves the step across the wrap
    as it was, so a decoded map can be flagged where the map that went in was not; they are measured at half size,
    which is what the phone reads. `build` judges the seams of the maps before the encoder."""
    names = names or [slot_name(t) for t in range(pack['count'])]
    half = [tuple(np.clip(np.rint(_box2(m)), 0, 255).astype(np.uint8) if m.shape[0] % 2 == 0 else m for m in tr) for tr in pack['images']]
    print_seams(half, names, 'SEAMS of the pack at half size, as the phone reads it (for the eye; the encoder\'s smoothing can flag a clean map):')
    wrong = 0
    print('NORMAL SIGN  (both must be positive)   corr(R-0.5, -dH/dcolumn)   corr(G-0.5, -dH/drow down)')
    for t in range(pack['count']):
        A, B, C = pack['images'][t]
        cr, cg = normal_sign(B, C)
        good = cr > 0.2 and cg > 0.2
        wrong += 0 if good else 1
        print('%d %-18s                    %+.3f                     %+.3f%s' %
              (t, names[t][:18], cr, cg, '' if good else '   <-- NOT the pack\'s convention'))
    print('layer                 albedo stored r,g,b   lin.luma  sd     normal rms  height mean,sd  rough mean,p1  AO mean,p1   black %  AO at 0 %')
    for t in range(pack['count']):
        s = layer_stats(*pack['images'][t])
        nm = names[t][:18]
        print('%d %-18s  %.3f %.3f %.3f     %.4f    %.3f  %.4f      %.3f %.3f     %.3f %.3f    %.3f %.3f   %5.1f    %5.1f' %
              (t, nm, s['alb_stored'][0], s['alb_stored'][1], s['alb_stored'][2], s['alb_linear_luma'],
               s['alb_stored_luma_sd'], s['nrm_rms'], s['height_mean'], s['height_sd'], s['rough_mean'],
               s['rough_min'], s['ao_mean'], s['ao_p1'], s['alb_black'], s['ao_zero']))
    return wrong


# ---------------------------------------------------------------------------------------------- build
def cmd_build(manifest_path, out_path, work_dir=None):
    with open(manifest_path, 'r', encoding='utf-8') as f:
        man = json.load(f)
    base = os.path.abspath(work_dir) if work_dir else os.path.dirname(os.path.abspath(manifest_path))
    for k in man:
        if k not in ('size', 'quality', 'max_mb', 'precompensate', 'seam_gate', 'layers', 'note') and not k.startswith('_'):
            raise SystemExit('the manifest: unknown field "%s"' % k)
    size = int(man.get('size', 1024))
    if size < 64 or size > 4096:
        raise SystemExit('size must be 64..4096')
    layers = man.get('layers') or []
    if not (1 <= len(layers) <= 16):
        raise SystemExit('the manifest must hold 1..16 layers (the game uses 8, and a ninth for the Prairie)')
    if len(layers) not in (8, 9):
        print('WARNING: %d layers; the shader picks among 8 slots, and the loader knows a ninth (the Prairie\'s ground)' % len(layers))
    q = list(man.get('quality') or DEFAULT_QUALITY)
    if len(q) != 3:
        raise SystemExit('quality must be [albedo, normal, aux]')
    max_mb = man.get('max_mb', 8.0)
    precomp = bool(man.get('precompensate', True))

    raw, names = [], []
    for i, e in enumerate(layers):
        A, B, C, info = build_layer(e, size, base)
        raw.append((A, B, C))
        names.append(info['name'])
        print('[%d] %-22s normal: %-11s AO: %-11s rotate %3d  repeat %d' %
              (i, info['name'], info['normal'], info['ao'], info['rotate'], info['repeat']))

    def encode_all(drop):
        qq = [max(60, min(100, int(x) - drop)) for x in q]
        st = [(encode_webp(a, qq[0]), encode_webp_precomp(b, qq[1]) if precomp else encode_webp(b, qq[1]),
               encode_webp(c, qq[2])) for a, b, c in raw]
        return qq, st, 64 + 12 * len(st) + sum(len(x) for s in st for x in s)

    drop = 0
    qq, streams, total = encode_all(drop)
    if max_mb is not None:
        limit = float(max_mb) * 1e6
        while total > limit and any(v > 60 for v in qq):
            print('  %.2f MB at quality %s: over %.1f MB, lowering' % (total / 1e6, qq, float(max_mb)))
            drop += 2
            qq, streams, total = encode_all(drop)
        if drop >= 2:                      # came down by twos: the step between may fit too
            q1, s1, t1 = encode_all(drop - 1)
            if t1 <= limit:
                qq, streams, total = q1, s1, t1
    n = write_pack(out_path, size, streams)

    print('layer                  A albedo   B normal   C aux   (KB)')
    for i, s in enumerate(streams):
        print('%d %-20s %8.1f %10.1f %8.1f' % (i, names[i][:20], len(s[0]) / 1024.0, len(s[1]) / 1024.0, len(s[2]) / 1024.0))
    print('WROTE %s: %d bytes (%.2f MB), %d layers of %d x %d, WebP quality %s method 6%s' %
          (out_path, n, n / 1e6, len(streams), size, size, qq, ', image B pre-compensated' if precomp else ''))
    seams = print_seams(raw, names, 'SEAMS of the maps before the encoder (what the scans and this tool made):')

    # what the game will read: the file read back, and measured against what went into the encoder
    pack = read_pack(out_path)
    e1, e2 = np.zeros((3, 3)), np.zeros((3, 3))
    for t in range(pack['count']):
        for k in range(3):
            d, o = pack['images'][t][k], raw[t][k]
            e1[k] += np.abs(d.astype(np.float32) - o).mean(axis=(0, 1))
            if size % 2 == 0:
                e2[k] += np.abs(_box2(d) - _box2(o)).mean(axis=(0, 1))
    e1 /= pack['count']
    e2 /= pack['count']
    print('WebP LOSS, mean absolute error in 8-bit steps, R G B, at full size | at half size (the phone):')
    for k, nm in enumerate(('A albedo', 'B nx nz AO', 'C height rough AO')):
        print('   %-18s %5.2f %5.2f %5.2f | %5.2f %5.2f %5.2f' % (nm, *e1[k], *e2[k]))
    wrong = print_check(pack, names)
    if seams and not man.get('seam_gate', True):
        print('(%d seam%s in the maps before the encoder: not held against the build, "seam_gate" is false)' % (seams, '' if seams == 1 else 's'))
        seams = 0
    if seams or wrong:
        print('FAULT: %d seam%s in the maps before the encoder, %d layer%s with the normal\'s sign wrong' %
              (seams, '' if seams == 1 else 's', wrong, '' if wrong == 1 else 's'))
        return 1
    return 0


# ---------------------------------------------------------------------------------------------- extract
def cmd_extract(pack_path, out_dir):
    """Writes every layer's maps as PNG, and a manifest that builds the same maps again (neutral settings; the
    WebP quality the pack was written with is not in the file, so the bytes differ)."""
    pack = read_pack(pack_path)
    os.makedirs(out_dir, exist_ok=True)
    layers = []
    for t in range(pack['count']):
        A, B, C = pack['images'][t]
        pre = '%d_%s' % (t, slot_name(t))
        Image.fromarray(A).save(os.path.join(out_dir, pre + '_albedo.png'))
        nrm = B.copy()
        n = B[..., :2].astype(np.float32) / 255.0 * 2.0 - 1.0
        nrm[..., 2] = to_u8(np.sqrt(np.maximum(1.0 - (n * n).sum(-1), 0.0)) * 0.5 + 0.5)
        Image.fromarray(nrm).save(os.path.join(out_dir, pre + '_normal_dx.png'))
        Image.fromarray(np.ascontiguousarray(C[..., 0])).save(os.path.join(out_dir, pre + '_height.png'))
        Image.fromarray(np.ascontiguousarray(C[..., 1])).save(os.path.join(out_dir, pre + '_rough.png'))
        Image.fromarray(np.ascontiguousarray(B[..., 2])).save(os.path.join(out_dir, pre + '_ao.png'))
        layers.append({'name': slot_name(t), 'albedo': pre + '_albedo.png', 'albedo_space': 'stored',
                       'height': pre + '_height.png', 'height_levels': 'none', 'rough': pre + '_rough.png',
                       'ao': pre + '_ao.png', 'normal': pre + '_normal_dx.png', 'normal_convention': 'dx',
                       'rotate': 0, 'repeat': 1})
    man = {'size': pack['size'], 'quality': list(DEFAULT_QUALITY), 'max_mb': None, 'seam_gate': False, 'layers': layers}
    with open(os.path.join(out_dir, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(man, f, indent=1)
    print('extracted %d layers of %d x %d into %s (manifest.json builds the same maps again)' %
          (pack['count'], pack['size'], pack['size'], out_dir))
    return 0


# ---------------------------------------------------------------------------------------------- sheets
def _font(px):
    try:
        return ImageFont.load_default(size=px)
    except Exception:
        return ImageFont.load_default()


def _grid(tiles, labels, cell, cols=4, title=None):
    """tiles: uint8 pictures (grey or RGB) of any size; each is shrunk to a cell and labelled."""
    rows = (len(tiles) + cols - 1) // cols
    lab = max(18, cell // 20)
    top = lab + 8 if title else 0
    sheet = Image.new('RGB', (cols * cell + (cols + 1) * 4, top + rows * (cell + lab + 6) + 4), (24, 24, 24))
    dr = ImageDraw.Draw(sheet)
    f = _font(lab - 2)
    if title:
        dr.text((6, 3), title, fill=(255, 255, 255), font=f)
    for i, t in enumerate(tiles):
        im = Image.fromarray(t).convert('RGB')
        if im.size != (cell, cell):
            im = im.resize((cell, cell), Image.LANCZOS if im.size[0] > cell else Image.BICUBIC)
        x = 4 + (i % cols) * (cell + 4)
        y = top + (i // cols) * (cell + lab + 6)
        dr.text((x + 2, y + 1), labels[i], fill=(235, 235, 235), font=f)
        sheet.paste(im, (x, y + lab + 2))
    return sheet


def shown_albedo(A):
    """What the shader takes the albedo to be (the stored value squared), as an sRGB picture."""
    a = A.astype(np.float32) / 255.0
    return to_u8(linear_to_srgb(a * a))


def lit_preview(A, B, grey=False, weight=1.0, sun_elev_deg=30.0):
    """A flat square under a low sun from the upper left, with the pack's own normal and AO as the shader uses them:
    n = normalize((0,1,0) + weight * (2R-1, 0, 2G-1)); colour = albedo^2 * (sun * max(n.L, 0) + ambient) * AO term,
    the AO term the shader's 0.42 + 0.64 ao, at 0.86. x is the picture's column, z its row downward, y out of it."""
    a = A.astype(np.float32) / 255.0
    lin = np.full_like(a, 0.18) if grey else a * a
    nx = (B[..., 0].astype(np.float32) / 255.0 * 2.0 - 1.0) * weight
    nz = (B[..., 1].astype(np.float32) / 255.0 * 2.0 - 1.0) * weight
    inv = 1.0 / np.sqrt(1.0 + nx * nx + nz * nz)
    el = math.radians(sun_elev_deg)
    lx, ly, lz = -math.cos(el) * math.sqrt(0.5), math.sin(el), -math.cos(el) * math.sqrt(0.5)   # toward the sun
    ndl = np.maximum((nx * lx + ly + nz * lz) * inv, 0.0)
    ao = B[..., 2].astype(np.float32) / 255.0
    aot = 1.0 + ((0.42 + 0.64 * ao) - 1.0) * 0.86
    sun = np.array([1.00, 0.96, 0.88], np.float32) * 1.7
    amb = np.array([0.26, 0.29, 0.34], np.float32)
    col = lin * (sun * ndl[..., None] + amb) * aot[..., None]
    return to_u8(linear_to_srgb(col))


def tile3(img, cell):
    """The picture laid 3 x 3, each tile shrunk to cell/3."""
    n = max(cell // 3, 16)
    im = Image.fromarray(img).convert('RGB').resize((n, n), Image.LANCZOS)
    out = Image.new('RGB', (n * 3, n * 3))
    for j in range(3):
        for i in range(3):
            out.paste(im, (i * n, j * n))
    return np.asarray(out)


def cmd_sheet(pack_path, out_dir, cell=512):
    pack = read_pack(pack_path)
    os.makedirs(out_dir, exist_ok=True)
    n = pack['count']
    labels = ['%d %s' % (t, slot_name(t)) for t in range(n)]
    tag = os.path.basename(pack_path)
    written = []

    def save(im, name):
        p = os.path.join(out_dir, name)
        (im if isinstance(im, Image.Image) else Image.fromarray(im)).save(p)
        written.append(p)

    albs = [shown_albedo(pack['images'][t][0]) for t in range(n)]
    save(_grid(albs, labels, cell, title=tag + ': albedo as the shader takes it (stored value squared, shown as sRGB)'), 'sheet_albedo.png')
    nrms = []
    for t in range(n):
        B = pack['images'][t][1]
        v = B[..., :2].astype(np.float32) / 255.0 * 2.0 - 1.0
        z = np.sqrt(np.maximum(1.0 - (v * v).sum(-1), 0.0))
        nrms.append(np.dstack([B[..., 0], B[..., 1], to_u8(z * 0.5 + 0.5)]))
    save(_grid(nrms, labels, cell, title=tag + ': normal (R = x along the columns, G = z down the rows; blue made up from them)'), 'sheet_normal.png')
    save(_grid([pack['images'][t][2][..., 0] for t in range(n)], labels, cell, title=tag + ': height (white = high)'), 'sheet_height.png')
    save(_grid([pack['images'][t][2][..., 1] for t in range(n)], labels, cell, title=tag + ': roughness (white = rough)'), 'sheet_rough.png')
    save(_grid([pack['images'][t][1][..., 2] for t in range(n)], labels, cell, title=tag + ': AO (white = open)'), 'sheet_ao.png')
    save(_grid([tile3(albs[t], cell) for t in range(n)], labels, cell, title=tag + ': each albedo laid 3 x 3'), 'sheet_tile3x3.png')
    lits = [lit_preview(pack['images'][t][0], pack['images'][t][1]) for t in range(n)]
    rels = [lit_preview(pack['images'][t][0], pack['images'][t][1], grey=True) for t in range(n)]
    gam = [lit_preview(pack['images'][t][0], pack['images'][t][1], weight=SLOT_NRM_W[t] if t < len(SLOT_NRM_W) else 0.6) for t in range(n)]
    cap = ': flat square, sun 30 deg up from the upper left, Lambert + ambient, the pack\'s normal and AO'
    save(_grid(lits, labels, cell, title=tag + cap + ', albedo squared, normal at full weight'), 'sheet_lit.png')
    save(_grid(gam, ['%s  w=%.2f' % (labels[t], SLOT_NRM_W[t] if t < len(SLOT_NRM_W) else 0.6) for t in range(n)], cell,
               title=tag + cap + ', albedo squared, normal at the shader\'s weight of the slot'), 'sheet_lit_game_weight.png')
    save(_grid(rels, labels, cell, title=tag + cap + ', on plain grey (the relief alone)'), 'sheet_relief.png')
    for t in range(n):
        pre = '%d_%s' % (t, slot_name(t))
        save(lits[t], 'lit_' + pre + '.png')
        save(rels[t], 'relief_' + pre + '.png')
        save(albs[t], 'albedo_' + pre + '.png')
        save(tile3(albs[t], pack['size']), 'tile3x3_' + pre + '.png')
    for p in written:
        print(p)
    return 0


# ---------------------------------------------------------------------------------------------- check, selftest
def cmd_check(pack_path):
    pack = read_pack(pack_path)
    h = pack['header']
    print('%s: %d bytes; magic %08x version %d field8 %d srcN %d count %d rest %s; data ends at %d' %
          (pack_path, pack['bytes'], h[0], h[1], h[2], h[3], h[4], 'all zero' if not any(h[5:]) else str(h[5:]), pack['end']))
    for t in range(pack['count']):
        kinds = ['WebP' if b[:4] == b'RIFF' else 'PNG' if b[:2] == b'\x89P' else 'JPEG' if b[:2] == b'\xff\xd8' else '?' for b in pack['blobs'][t]]
        print('  %d %-12s A %7d B %7d C %7d  %s' % (t, slot_name(t), *pack['toc'][t], '/'.join(kinds)))
    wrong = print_check(pack)
    if wrong:
        print('FAULT: %d layer%s with the normal\'s sign wrong' % (wrong, '' if wrong == 1 else 's'))
        return 1
    return 0


def cmd_selftest():
    """Synthetic proofs: the normal made from a height obeys the sign rule at every rotation; an OpenGL normal map is
    read rightly as "gl" and wrongly as "dx"; rotation carries a normal read from a file as it carries the height;
    resampling and the blur make no seam."""
    rng = np.random.default_rng(7)
    n = 256
    h = blur_wrap(rng.random((n, n)).astype(np.float32), 5.0)
    h = (h - h.min()) / (h.max() - h.min())
    ok = True

    def sign(nx, nz, hh):
        dcol = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * 0.5
        drow = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * 0.5
        return _corr(nx, -dcol), _corr(nz, -drow)

    nx, nz = normal_from_height(h, 0.05)
    a, b = sign(nx, nz, h)
    print('normal made from height:            corr x %+.3f  z %+.3f' % (a, b))
    ok &= a > 0.9 and b > 0.9
    gl_r, gl_g = nx * 0.5 + 0.5, (-nz) * 0.5 + 0.5      # an OpenGL map of the same surface: green up the picture
    a, b = sign(gl_r * 2 - 1, -(gl_g * 2 - 1), h)
    print('an OpenGL map read as "gl":         corr x %+.3f  z %+.3f' % (a, b))
    ok &= a > 0.9 and b > 0.9
    a, b = sign(gl_r * 2 - 1, gl_g * 2 - 1, h)
    print('an OpenGL map read as "dx" (wrong): corr x %+.3f  z %+.3f' % (a, b))
    ok &= a > 0.9 and b < -0.9
    for k in range(4):
        (hr,), rx, rz = rot_maps([h], nx, nz, k)
        a, b = sign(rx, rz, hr)
        print('rotate %3d: the turned normal against the turned height: corr x %+.3f  z %+.3f' % (k * 90, a, b))
        ok &= a > 0.9 and b > 0.9
    for rep, out in ((1, 200), (2, 256), (3, 256), (1, 512)):
        r = resample_wrap(h, out, rep)
        sx, sy = seam_ratio(r)
        print('resample %d -> %d, repeat %d: seam ratio L/R %.2f T/B %.2f' % (n, out, rep, sx, sy))
        ok &= sx < 1.3 and sy < 1.3
    sx, sy = seam_ratio(blur_wrap(rng.random((n, n)).astype(np.float32), 3.0))
    print('blur of noise: seam ratio L/R %.2f T/B %.2f' % (sx, sy))
    ok &= sx < 1.3 and sy < 1.3
    sx, sy = seam_ratio(ao_from_height(h, 0.05))
    print('AO made from height: seam ratio L/R %.2f T/B %.2f' % (sx, sy))
    ok &= sx < 1.3 and sy < 1.3
    print('SELFTEST %s' % ('OK' if ok else 'FAILED'))
    return 0 if ok else 1


def main(argv):
    if len(argv) >= 4 and argv[1] == 'build':
        return cmd_build(argv[2], argv[3], argv[4] if len(argv) > 4 else None)
    if len(argv) >= 4 and argv[1] == 'sheet':
        return cmd_sheet(argv[2], argv[3], int(argv[4]) if len(argv) > 4 else 512)
    if len(argv) >= 4 and argv[1] == 'extract':
        return cmd_extract(argv[2], argv[3])
    if len(argv) >= 3 and argv[1] == 'check':
        return cmd_check(argv[2])
    if len(argv) >= 2 and argv[1] == 'selftest':
        return cmd_selftest()
    sys.stderr.write(__doc__.split('\n\n')[0] + '\n\n' + __doc__.split('\n\n')[1] + '\n')
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
