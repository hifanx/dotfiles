#!/Volumes/Code/comfyui/.venv/bin/python -I
"""Key a flat-colour logo off a solid poster background into a transparent PNG.

usage: extract.py <poster> <out.png> <x0> <y0> <x1> <y1> [--threshold 90] [--min-blob 200]

The box should hug the logo with a margin of plain background on every side;
that margin is where the background colour is sampled. Works on any solid
background (dark or light). Textured art behind the logo needs a matting model.

Python comes from the ComfyUI venv (Pillow, numpy, scipy), so nothing to install.
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("poster")
ap.add_argument("out")
ap.add_argument("box", nargs=4, type=int, metavar=("x0", "y0", "x1", "y1"))
ap.add_argument("--threshold", type=float, default=90,
                help="min distance from bg for letter pixels; lower for dim letters, raise to drop dirt")
ap.add_argument("--min-blob", type=int, default=200,
                help="drop isolated specks smaller than this many pixels")
args = ap.parse_args()

x0, y0, x1, y1 = args.box
img = np.asarray(Image.open(args.poster).convert("RGB"), dtype=np.float32)[y0:y1, x0:x1]
assert img.shape[0] > 10 and img.shape[1] > 10, f"box is empty or tiny: {img.shape}"

# Background: median of the box's border pixels.
border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
bg = np.median(border, axis=0)
dist = np.abs(img - bg).max(axis=2)

mask = dist > args.threshold
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))
mask = np.isin(lab, 1 + np.nonzero(sizes >= args.min_blob)[0])  # drop dust/grain specks, keep letters
assert mask.any(), "no letters found; lower --threshold or --min-blob, or check the box"
solid = ndimage.binary_erosion(mask, iterations=2)  # cores only, so dark edge halos never stay opaque
if not solid.any():  # very thin strokes: erosion ate everything
    solid = mask
# Every pixel borrows the colour of its nearest solid letter pixel.
_, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
core = img[iy, ix]

# Alpha = how far the pixel sits from bg toward that letter colour (I = a*C + (1-a)*B).
d = core - bg
a = ((img - bg) * d).sum(axis=2) / np.maximum((d * d).sum(axis=2), 1e-6)
a = np.clip(a, 0, 1)
a[solid] = 1
a[~ndimage.binary_dilation(mask, iterations=2)] = 0  # nothing outside the letters

rgb = np.where(solid[..., None], img, core)
rgba = np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)

ys, xs = np.nonzero(a > 0)
pad = 4
rgba = rgba[max(ys.min() - pad, 0):ys.max() + pad + 1, max(xs.min() - pad, 0):xs.max() + pad + 1]
Image.fromarray(rgba, "RGBA").save(args.out)
print("bg", bg.round(1), "size", rgba.shape[1], "x", rgba.shape[0])
