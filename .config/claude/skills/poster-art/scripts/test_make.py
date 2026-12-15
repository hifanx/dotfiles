#!/Volumes/Code/comfyui/.venv/bin/python -I
"""Placement rules in make.place(); no ComfyUI needed."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make import place

assert place(1412, (300, 200, 700, 500)) == 0  # subject high: pinned to the top
assert place(1412, (300, 800, 700, 1000)) == -400  # subject center 900: moved up to 500
assert place(1412, (300, 250, 700, 1150)) == -200  # center 700 but face under the logo: moved up
assert place(1412, (0, 250, 90, 1150)) == 0  # beside the logo zone, not under it
assert place(1000, (400, 200, 600, 400)) == 200  # square, subject high: moved down, top gets filled
assert place(1412, (400, 200, 600, 400)) == 0  # not square: never filled on top
assert place(2000, (0, 800, 1000, 1000)) == -400  # tall: subject to 1/3
assert place(2000, (0, 1700, 1000, 1900)) == -500  # tall: stops at the art's bottom
assert place(2000, (0, 0, 1000, 200)) == 0  # tall: stops at the art's top
print("ok")
