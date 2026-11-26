"""Regenerates the CLAHE fixtures: <name>.png (8-bit grey input) and <name>.expected.png (OpenCV's answer).
uv run --no-project --with numpy --with pillow --with opencv-python-headless python make-clahe-fixtures.py"""
import cv2
import numpy as np
from PIL import Image

rng = np.random.default_rng(20261126)


def scene(w, h):
    """A dark half and a bright half with soft shapes and a little noise, so every tile has something to stretch."""
    y, x = np.mgrid[0:h, 0:w]
    base = np.where(x < w / 2, 40.0, 190.0) + 25 * np.sin(x / 5.0) * np.cos(y / 7.0) + 0.3 * y
    return np.clip(base + rng.normal(0, 6, (h, w)), 0, 255).astype(np.uint8)


CASES = {
    # name: (image, clip limit, tiles x, tiles y)
    'clahe-even-64x48-c2-4x4': (scene(64, 48), 2.0, 4, 4),  # both sides divide
    'clahe-uneven-131x97-c3-7x5': (rng.integers(0, 256, (97, 131), dtype=np.uint8), 3.0, 7, 5),  # neither divides
    'clahe-half-uneven-60x47-c4-5x3': (scene(60, 47), 4.0, 5, 3),  # width divides, height does not
}
for name, (img, clip, tx, ty) in CASES.items():
    Image.fromarray(img).save(name + '.png')
    Image.fromarray(cv2.createCLAHE(clipLimit=clip, tileGridSize=(tx, ty)).apply(img)).save(name + '.expected.png')
    print(name, img.shape)
