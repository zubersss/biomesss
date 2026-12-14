"""Build texture mip levels offline, including roughness and metalness with the normal."""
import os
import sys
import numpy as np
import OpenImageIO as oiio

root = sys.argv[1]

def source(index, size):
    path = os.path.join(root, str(index) + '.png')
    img = oiio.ImageBuf(path)
    roi = oiio.ROI(0, size, 0, size, 0, 1, 0, 3)
    out = oiio.ImageBufAlgo.resize(img, filtername='lanczos3', roi=roi)
    if out.has_error:
        raise RuntimeError(out.geterror())
    return out.get_pixels(oiio.UINT8)[:, :, :3]

def save(name, rgba):
    with open(os.path.join(root, name + '.rgba'), 'wb') as f:
        for _ in range(7):
            f.write(rgba.tobytes())
            w = len(rgba) // 2
            rgba = np.round(rgba.reshape(w, 2, w, 2, 4).mean(axis=(1, 3))).astype(np.uint8)

colour = source(1, 1536)
save('albedo', np.dstack((colour, np.full(colour.shape[:2], 255, np.uint8))))
normal = source(0, 768)
pbr = source(2, 768)
save('surface', np.dstack((normal[:, :, :2], pbr[:, :, 1:])))
