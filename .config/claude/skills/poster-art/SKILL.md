---
name: poster-art
description: Text-less 1000×1500 poster art and pure-white logos for the user's CL2K posters, built by a fixed pipeline in the local ComfyUI. Use when the user gives a TMDB/TVDB link and asks for a poster (main, season N, any type) or a logo.
---

# Poster art

The process is fixed; the requirement varies. Every run ends with **one** file: `~/Downloads/<Title> (<Year>) - <Target>.png`, Target being `poster`, `Season03`, `logo`… Title is the English title from the link.

Scripts in `scripts/` run as they are (shebang = ComfyUI venv); pass absolute paths:
- `swift scripts/vision.swift IMAGE`: JSON of text boxes, faces and salient boxes, in source pixels `[x0, y0, x1, y1]`.
- `scripts/make.py poster|logo …`: the pipeline. `--help` lists the arguments; the docstrings hold the rules.
- `scripts/extract.py`: keys a flat-colour logo off a solid background into a transparent PNG.

## 1. ComfyUI

`curl -s 127.0.0.1:8188/system_stats`. If it's down, start it in a new Rex tab, then poll until it answers:
```sh
b=$(rex window new ComfyUI -c /Volumes/Code/comfyui --focus=false --json | jq -er '.block_ids[0]')
rex send --submit -b "$b" '.venv/bin/python main.py'
```

## 2. Target

From the link: English title, year, genres (Animation → `--kind anime`, else `--kind movie`), and what the user asked for.

## 3. Source

1. Read the images at the top level of `~/Downloads` added in the last 24 hours. Several plausible ones: list them and ask.
2. A source is **unfit** when it's the wrong target (show, season, poster type), narrower than 500 px (after the 2:3 frame, for wide art), or when removing its text means redrawing a face.
3. Fit source in Downloads → step 4. Otherwise search online with [sources.md](sources.md). Text-less art beats art whose text you'd remove.
4. Online finds go to `~/Downloads/<Title> - candidate N.<ext>`, best first: up to 3 when several exist, 1 when they're scarce. One line each: where from, size. **Stop until the user picks one.**

## 4a. Poster

1. Run `vision.swift` on the source and view the source yourself.
2. Choose the inputs, all in source pixels:
   - `--box` for every piece of **overlaid** text: title logos, taglines, credits, copyright lines, dates, network/streaming logos, rating badges. Start from Vision's text boxes; add stylised titles it missed; drop in-scene text (signs, clothing), which stays.
   - `--subject`: one box around the main faces together, or the main object. Vision often misses anime faces: use its salient box or draw your own.
   - `--frame`, only for art wider than tall: a 2:3 box with the subject centred horizontally and its centre ⅓–½ of the way down. It may run past the art's top or bottom (that part gets filled). Size it tight enough to focus the subject, loose enough to keep context.
3. `make.py poster SRC OUT --kind … --subject … [--box …]… [--frame …]`. Placement is automatic (`place()` in make.py).
4. View OUT. Text left behind or a bad fill → change the inputs and rerun. OUT always comes from make.py alone, so its recipe rebuilds it.

## 4b. Logo

1. A clean transparent logo → `make.py logo SRC OUT`.
2. Logo only on a poster: on a solid background, `extract.py POSTER cut.png X0 Y0 X1 Y1` (box hugs the logo with plain background on every side), then `make.py logo`. On textured art, cut it out by whatever works (matting, inpainting, retyping) and report only the result.
3. View OUT: pure #FFFFFF, letters legible. make.py drops dark outlines and shadows; `--keep-dark` keeps dark parts that are fill. If letters merge into a blob, show the user before finishing.

## 5. Finish

- Downloads keeps OUT only: delete the candidates and every file you created. Files the user put there stay.
- make.py already freed ComfyUI's models; leave ComfyUI running.
- Report in a few lines: the source, and what the AI drew (text areas, filled areas) so the user knows where to look.

Rebuild from a finished file: its recipe is `make.py`'s arguments, read with
`/Volumes/Code/comfyui/.venv/bin/python -I -c 'import sys,PIL.Image as I; print(I.open(sys.argv[1]).text["recipe"])' FILE`. Same output only on the same ComfyUI and model versions.
