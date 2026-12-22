---
name: poster-art
description: Text-less 1000×1500 poster art and pure-white logos for the user's CL2K posters, built by a fixed pipeline in the local ComfyUI. Use when the user gives a TMDB/TVDB link and asks for a poster (main, season N, any type) or a logo.
---

# Poster art

The process is fixed; the requirement varies. Every run ends with **one** file per target (two posters when Kandinsky redrew a face or a face pass ran, see 4a.4): `~/Downloads/<Title> (<Year>) - <Target>.png`, Target being `poster`, `Season03`, `logo`… Title is the English title from the link.

The scripts live in the comfyui-poster-io repo, `P=/Volumes/Code/comfyui/custom_nodes/comfyui-poster-io/scripts`. They run as they are (shebang = ComfyUI venv); pass absolute paths:
- `swift $P/vision.swift IMAGE`: JSON of text boxes, faces and salient boxes, in source pixels `[x0, y0, x1, y1]`.
- `$P/make.py poster|logo …`: the pipeline. `--help` lists the arguments; the docstrings hold the rules. Offline tests: `$P/test_make.py`.
- `$P/extract.py`: keys a flat-colour logo off a solid background into a transparent PNG.

## 1. ComfyUI

`curl -s 127.0.0.1:8188/system_stats`. If it's down, start it in a new Rex tab, then poll until it answers:
```sh
b=$(rex window new ComfyUI -c /Volumes/Code/comfyui --focus=false --json | jq -er '.block_ids[0]')
rex send -b "$b" '.venv/bin/python main.py' && rex send-key -b "$b" enter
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
   - `--frame`, for art wider than tall, or to move art of any shape: a 2:3 box with the subject centred horizontally and its bottom (feet, for full figures) at 72% of the frame height, which lands just above the 1100 logo guide. Logos rarely fill their 252 px zone (1100–1352), so a subject ending higher leaves an empty band above the logo. The frame may run past the art's top or bottom (that part gets filled); prefer filling the bottom, which the gradient hides. Size it tight enough to focus the subject, loose enough to keep context.
   - `--upscale kandinsky`, `--kind movie` only (anime gets the anime model from `--kind anime`; `--upscale` would replace it): the user wants posters high-res and detailed, so pass it even when the source is larger than the poster, whatever the source looks like. `ultrasharp` only as step 4's fallback.
   - `--face X0 Y0 X1 Y1 --ref IMG`, only when step 4 calls for it or the user asks: one small face that no upscaler keeps. The box is ~4× the face with the face centred (Vision misses faces this small: draw it yourself). The ref is a sharp, similar-angle photo of that actor (a TMDB still, backdrop or profile image), saved as `~/Downloads/<Title> - ref.<ext>`.
   - `--restore`, for a scan or photo of an old print with folds, creases, stains or tinted paper. Klein redraws the whole canvas and evens out colour casts, so compare the faces with the source afterwards.
3. `make.py poster SRC OUT --kind … --subject … [--box …]… [--frame …] [--restore]`. Placement is automatic (`place()` in make.py).
4. View OUT. After a kandinsky run, compare it with the source at the same size, zoomed on the faces and on smooth areas (skin, sky). Kandinsky removes film grain by design and make.py puts half of it back (`regrain()`), so OUT is a bit cleaner than a grainy source; that alone isn't a fault. Faces under ~30 px tall in the 1000-wide art are where it can invent a stranger (John Carter shrunk to a 20 px face did); faces of 30–100 px kept their identity in every test. A main face (the lead, a face the user names) that reads as mush or a stranger, typically ~40 px and under → rerun with `--face`/`--ref` and keep both, `… - poster.png` (face pass) and `… - poster (no face pass).png`; UltraSharp can't fix faces that small. Bands, streaks or glitches anywhere → the run was unhealthy, see **Unhealthy run**: a healthy run shows nothing weird. A face that clearly looks off (another person, distorted) → rerun with `--upscale ultrasharp` and keep only that. A face redrawn but still plausible is the user's call: also run ultrasharp and keep both, `… - poster.png` (kandinsky) and `… - poster (ultrasharp).png`, naming what changed in the face. Ultrasharp not good enough either → tell the user what's wrong with both and stop there. Text left behind or a bad fill → change the inputs and rerun. The gradient starts darkening at y ≈ 1036: when faces or the subject's key part sit below that, move the art up with `--frame` (e.g. 2:3 art W×H moved up d px: `--frame 0 d W H+d`; the bottom gets filled). `place()` only moves art shorter than 2:3. A fill strip must match the art's colour with no seam line. OUT always comes from make.py alone, so its recipe rebuilds it.

## 4b. Logo

1. A clean transparent logo → `make.py logo SRC OUT`.
2. Logo only on a poster: on a solid background, `extract.py POSTER cut.png X0 Y0 X1 Y1` (box hugs the logo with plain background on every side), then `make.py logo`. On textured art, cut it out by whatever works (matting, inpainting, retyping) and report only the result.
3. View OUT: pure #FFFFFF, letters legible. make.py drops dark outlines and shadows; `--keep-dark` keeps dark parts that are fill; `--light-outline` for dark fill inside light strokes (Jujutsu Kaisen 0's black letters in gold), which turns the strokes into gaps. Zoom in on the edges: jagged, rough or blurry → rerun with `--smooth 2`, then compare thin strokes, gaps and small text (furigana, taglines) with the source: `--smooth PX` erases strokes under ~2×PX (4 wiped Jujutsu Kaisen 0's furigana); a halo left by a bad cut → `--grow -N`. If letters merge into a blob, show the user before finishing.

## Unhealthy run

make.py unloads the models and the execution cache before and after every ComfyUI graph (the web UI's Edit → Unload Models and Execution Cache). A graph past 3 min gets interrupted and make.py exits with `stopped: …`. Never sit waiting on a run: memory that's short doesn't free up by itself. A starved run can also finish under the limit with streaks and glitches (seen with SeedVR2, since replaced: 1 min healthy, 160 s starved). A healthy Kandinsky upscale of a 1000×1426 poster takes ~1 min. Stopped, or bands/streaks/glitches in OUT:
1. Purge Photoshop (no-op when it's closed): `osascript -e 'if application id "com.adobe.Photoshop" is running then tell application id "com.adobe.Photoshop" to do javascript "app.purge(PurgeTarget.ALLCACHES)"'`
2. Investigate: `memory_pressure -Q`, `sysctl vm.swapusage`, `top -l 1 -o mem -n 10 -stats pid,command,mem`, `curl -s 127.0.0.1:8188/queue` (the interrupted job must be gone).
3. Free whatever else you can: your own leftover processes, a second `/free`. Never ask the user to close Photoshop or any other app.
4. Rerun.
5. Still stopped or banded → restart ComfyUI from scratch, then step 1 again and rerun: `kill $(lsof -ti tcp:8188 -sTCP:LISTEN)`, wait until the port is free, start it as in section 1 (a fresh start also empties its temp folder). Keep going until a run comes out clean.

## 5. Finish

- Downloads keeps OUT only: delete the candidates and every other file you created. Files the user put there stay.
- make.py already unloaded ComfyUI's models and cache; leave ComfyUI running.
- Report in a few lines: the source, and what the AI drew (text areas, filled areas, a face pass with its ref's URL) so the user knows where to look. A deleted ref means the recipe can't rebuild that face.
- The upscale job in the web UI's Job History shows two images: the art without the upscale model, then with it. They stay until ComfyUI restarts.

Rebuild from a finished file: its recipe is `make.py`'s arguments, read with
`/Volumes/Code/comfyui/.venv/bin/python -I -c 'import sys,PIL.Image as I; print(I.open(sys.argv[1]).text["recipe"])' FILE`. Same output only on the same ComfyUI and model versions.
