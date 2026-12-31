---
name: poster-art
description: Text-less 1000×1500 poster art and pure-white logos for the user's CL2K posters, built by a fixed pipeline in the local ComfyUI and put into their PSDs. Use when the user gives a TMDB/TVDB link and asks for a poster (main, season N, any type) or a logo.
---

# Poster art

The process is fixed; the requirement varies. The user drops sources and PSDs into `~/Downloads` and asks you to begin → you make the posters and logos and place them in the PSDs → the user checks, adjusts and exports them with the Posterflow plugin. Never export finished posters or logos yourself: the plugin's file names have to be exact.

**Where files live.** `~/Downloads/draft/` holds everything that isn't finished: the user's sources, candidates, refs, and OUT, **one** file per target (two posters when Kandinsky redrew a face, a face pass ran or a light filter was added, see 4a.4 and 4c): `~/Downloads/draft/<Title> (<Year>) - <Target>.png`, Target being `poster`, `Season03`, `logo`… Title is the English title from the link. The top level of `~/Downloads` holds the PSDs, which never move, so that the only images landing there are the user's finished exports.

The scripts live in the comfyui-poster-io repo, `P=/Volumes/Code/comfyui/custom_nodes/comfyui-poster-io/scripts`. They run as they are (shebang = ComfyUI venv); pass absolute paths:
- `swift $P/vision.swift IMAGE`: JSON of text boxes, faces and salient boxes, in source pixels `[x0, y0, x1, y1]`.
- `$P/make.py poster|logo|tone …`: the pipeline. `--help` lists the arguments; the docstrings hold the rules. Offline tests: `$P/test_make.py`, `$P/test_logoset.py`, `$P/test_show.py`, `$P/test_psd.js`, `$P/test_season_text.js`.
- `$P/logoset.py SET.json OUTDIR`: all the logos of one collection from one shared title, see 4b.4.
- `$P/extract.py`: keys a flat-colour logo off a solid background into a transparent PNG.
- `$P/psd.js [--replace] [--preview PNG] PSD [GROUP LAYER IMAGE …]`: puts the images into the PSD in Photoshop at their final size and position. `--preview` saves the **finished look** (art, gradient, frame and logo together) to a PNG; without images it does only that. Its header comment has the arguments.
- `$P/season_text.js [--check] PSD …`: centres every text under the logo (SEASON ONE…, years, SPECIALS, COMPLETE LIMITED SERIES, COLLECTION) on x 500, hidden and locked layers included; `--check` only lists them.
- `$P/show.py LINE [/ LINE …]`: shows images in a Rex pane beside this session, replacing the last ones. A line is a finished title (`OUT.png "+X0,Y0,X1,Y1 WHAT: WHAT IMPROVED" …`, boxes in poster pixels, see 6.1) or a comparison (`LABEL=IMAGE[@X0,Y0,X1,Y1] …`; `@…` crops, in that image's own pixels). A title needs the steps make.py leaves in `$TMPDIR/poster steps`.

**Show, don't describe.** Whenever the user has to look at, compare or choose between images, put them on screen with `show.py` before you write about them; a path or a description alone doesn't count. Label each one with the letter you use for it in the text, then the model and what it visibly improved, in about 40 characters: `A: source`, `B: Kandinsky: sharper hair, less grain`, `C: No model: cropped`, `D: finished`. When the difference is small (a face, texture, an edge), add the same area of each version as zoomed crops. Your own Read of an image isn't visible to the user.

**One comparison per line, 3 images at most on a line.** Separate comparisons with `/`: the versions of one image are one line, each zoomed crop set is another. More images on a line makes them too small to judge. Always pass the original files to `show.py`; never paste several images into one sheet yourself, which gets around the limit. The pane scrolls and opens at the bottom, so put the comparison that needs the user's decision last.

## 1. ComfyUI

`curl -s 127.0.0.1:8188/system_stats`. If it's down, start it in a new Rex tab, then poll until it answers:
```sh
b=$(rex window new ComfyUI -c /Volumes/Code/comfyui --focus=false --json | jq -er '.block_ids[0]')
rex send -b "$b" '.venv/bin/python main.py' && rex send-key -b "$b" enter
```

## 2. Target

From the link: English title, year, genres (Animation → `--kind anime`, else `--kind movie`), and what the user asked for.

## 3. Source

1. `mkdir -p ~/Downloads/draft`, then move (`mv -n`) the request's sources there: the images for its titles at the top level of `~/Downloads`, added in the last 24 hours. Leave the PSDs, images of other titles, and finished exports (white frame with a logo on it, or a pure-white logo of a title already done), which can carry the same name as a source. Then read the sources; on a redo they are already in `draft`. Several plausible ones for one target: list them and ask.
2. A source is **unfit** when it's the wrong target (show, season, poster type), narrower than 500 px (after the 2:3 frame, for wide art), or when removing its text means redrawing a face.
3. Fit source → section 4a or 4b. No fit source for a target → search with [sources.md](sources.md). A bare link is enough: by default, find official key art for main, every season and Specials, text-less art as backup, and promising fan sets. The user's words narrow or widen this ("s0 only", "main is downloaded").
4. **Always the text-less version, in the best quality that exists.** This holds for whatever the user asks for or picks (official key art, a fan-made set, one image) and also when they don't say it: "official key art" means the text-less version of that art.
   - Do this work **before** showing candidates: for every artwork, look up all its prints ("Best print" in sources.md), compare them, and show and save only the best one. The file on screen is the file you build from, so nothing gets searched again after the user's pick.
   - A print whose title someone removed is not text-less: blur, smears, broken lines or a moved figure where the title was. Compare it with the official print that has the text. Use it only when no clean print exists, and say so in its label.
   - No clean print, but another print of the same art is clean in that area (its own title sits elsewhere) → join the two. Removing text yourself comes last.
   - The user's pick is that artwork. A cleaner or larger file of it: just use it. Different art, even official: ask.
5. Show the finds with `show.py`, grouped by set, never season by season:
   - **A**: official key art, one per target, always first. No official Specials art: borrow official art no season uses, and name its season in the label.
   - **B**: backup as one set: official covers, cast photos and stills, up to 5 for main and 5 for Specials, plus one for any season whose official art is weak (soft, text on it, no lead). Wide art counts, cropped to 2:3 around the leads.
   - **C** onwards: official character series, then fan sets with their own art. The same art with another logo, border, crop or tint is not a new set. A tile that repeats set A is shown empty, labelled `missing, official art`.
   - A movie or a single target: no sets, up to 5 candidates, best first.

   Files: `~/Downloads/draft/<Title> - candidate <label>.<ext>`. Every file gets its own label (`A S2`, `B1`), and no label is ever reused, also not in a second round. In the text: one line per set (where from, size, what is weak), then a recommended pick per target. A target without good art: say so, and say what file would fix it. **Stop until the user picks.**
6. After the pick:
   - It can mix sets ("A with B main"), borrow a mood from another set, or bring a new file from `~/Downloads` (step 1 first).
   - A wide group photo: choose who stays and move them closer together (how: the poster-redraw-and-tone memory). If it can't look right, ask for another source.
7. Mark every poster leave or filter, see 4c.1.

## 4a. Poster

1. Run `vision.swift` on the source and view the source yourself.
2. Choose the inputs, all in source pixels:
   - `--box` for every piece of **overlaid** text: title logos, taglines, credits, copyright lines, dates, network/streaming logos, rating badges. Start from Vision's text boxes; add stylised titles it missed; drop in-scene text (signs, clothing), which stays.
   - `--subject`: one box around the main faces together, or the main object. Vision often misses anime faces: use its salient box or draw your own.
   - `--frame`, for art wider than tall, or to move art of any shape: a 2:3 box with the subject centred horizontally and its bottom at 72% of the frame height, which lands just above the 1100 logo guide. Exception, a standing figure: never shrink or move it up to fit its feet; the legs run into the gradient. In a collection, keep the character the same size on every poster: match the head's height and top to the poster whose framing is fixed. Logos rarely fill their 252 px zone (1100–1352), so a subject ending higher leaves an empty band above the logo. The frame may run past the art's top or bottom (that part gets filled); prefer filling the bottom, which the gradient hides. Size it tight enough to focus the subject, loose enough to keep context.
   - `--fill WHAT`, whenever a filled area cuts through a person or a body part: say what belongs there. Left to guess, Klein gave a baby seen from behind a man's neck, stubble and a shirt collar (Man vs Baby). Also frame so that the real art reaches y 1300 or lower, where the gradient hides the rest, by adding plain backdrop on top. View the filled area at full size: does it fit this person's age, body and clothes?
   - `--upscale kandinsky`, `--kind movie` only (anime gets the anime model from `--kind anime`; `--upscale` would replace it): the user wants posters high-res and detailed, so pass it even when the source is larger than the poster, whatever the source looks like. `ultrasharp` only as step 4's fallback.
   - `--face X0 Y0 X1 Y1 --ref IMG`, only when step 4 calls for it or the user asks: one small face that no upscaler keeps. The box is ~4× the face with the face centred (Vision misses faces this small: draw it yourself). The ref is a sharp, similar-angle photo of that actor (a TMDB still, backdrop or profile image), saved as `~/Downloads/draft/<Title> - ref.<ext>`.
   - `--restore`, for a scan or photo of an old print with folds, creases, stains or tinted paper. Klein redraws the whole canvas and evens out colour casts, so compare the faces with the source afterwards.
   - `--grade IMG`, only when the user asks for another image's colours, e.g. one palette across a collection. It turns blue eyes orange: box them with `--keep-blue`; glowing red eyes go grey: `--keep-red`. Paler than IMG → `--deepen` (1.5 dark art, 2.8+ bright art), chosen per film until the blacks match: the colours stay IMG's, while `--darken` shifts bright tones.
3. `make.py poster SRC OUT --kind … --subject … [--box …]… [--frame …] [--restore]`. Placement is automatic (`place()` in make.py).
4. View OUT. After a kandinsky run, compare it with the source at the same size, zoomed on the faces and on smooth areas (skin, sky). Kandinsky removes film grain by design and make.py puts half of it back (`regrain()`), so OUT is a bit cleaner than a grainy source; that alone isn't a fault. Faces under ~30 px tall in the 1000-wide art are where it can invent a stranger (John Carter shrunk to a 20 px face did); faces of 30–100 px kept their identity in every test. A main face (the lead, a face the user names) that reads as mush or a stranger, typically ~40 px and under → rerun with `--face`/`--ref` and keep both, `… - poster.png` (face pass) and `… - poster (no face pass).png`; UltraSharp can't fix faces that small. Bands, streaks or glitches anywhere → the run was unhealthy, see **Unhealthy run**: a healthy run shows nothing weird. A face that clearly looks off (another person, distorted) → rerun with `--upscale ultrasharp` and keep only that. A face redrawn but still plausible is the user's call: also run ultrasharp and keep both, `… - poster.png` (kandinsky) and `… - poster (ultrasharp).png`, naming what changed in the face, with the source and both versions zoomed on it in `show.py`. Ultrasharp not good enough either → tell the user what's wrong with both and stop there. Text left behind or a bad fill → change the inputs and rerun. The gradient starts darkening at y ≈ 1036: when faces or the subject's key part sit below that, move the art up with `--frame` (e.g. 2:3 art W×H moved up d px: `--frame 0 d W H+d`; the bottom gets filled). `place()` only moves art shorter than 2:3. A fill strip must match the art's colour with no seam line. OUT always comes from make.py alone, so its recipe rebuilds it.

## 4b. Logo

1. A clean transparent logo → `make.py logo SRC OUT`.
2. Logo only on a poster: on a solid background, `extract.py POSTER cut.png X0 Y0 X1 Y1` (box hugs the logo with plain background on every side), then `make.py logo`. On textured art, cut it out by whatever works (matting, inpainting, retyping) and report only the result.
3. View OUT: pure #FFFFFF, letters legible. make.py drops dark outlines and shadows; `--keep-dark` keeps dark parts that are fill; `--light-outline` for dark fill inside light strokes (Jujutsu Kaisen 0's black letters in gold), which turns the strokes into gaps. Zoom in on the edges: jagged, rough or blurry → rerun with `--smooth 2`, then compare thin strokes, gaps and small text (furigana, taglines) with the source: `--smooth PX` erases strokes under ~2×PX (4 wiped Jujutsu Kaisen 0's furigana); a halo left by a bad cut → `--grow -N`; a glow or light flare that turned into a blob → `--soft` (Dune). If letters merge into a blob, show the user (`show.py`, source and OUT) before finishing.
4. **Collection, or any set of movies the user names.** The primary rule, on every logo:
   - **Bottom line:** the logo's bottom sits on its line in the template (section 5; the collection's own is 33 px higher, above the COLLECTION text).
   - **Main title:** exactly the same pixels on every film, even when the supplied logos differ, and at the same height, so the titles line up when the posters stand side by side. Every logo is centred as a whole (section 5), so the title may shift sideways.
   - **Subtitle:** stays original, i.e. where and how the supplied logo has it, normally below the title. First list which films of this set have one; each set is judged on its own films. Then take the first option that keeps the bottom line and the main title right:
     1. As supplied.
     2. Below, evened out: the same number of lines on every film, with the same heights, lettering and distance to the title (John Wick's CHAPTER). Works whenever every film has a subtitle.
     3. Inside the title's own height: beside it, or in room its letters leave or can make (Tomb Raider's arch, Venom's enlarged V).
     4. Above the title, on every film that has one: only once 1 to 3 are logically impossible, typically because a film has no subtitle. The report says why each one failed. No room above (Maleficent's horns) → ask the user before building.
   - **Everything else** (which logo the title comes from, where numbers go, one line or stacked): the user's decision, otherwise judged on this set's own logos. The report names the choice and why. What the user says about a set wins over the subtitle options too.
   - A film added to a finished set later: take the title from the finished logos (`/Volumes/fast/posterflow/artworks/wenisinmood_cl2k_original/logos/`) at their own width, which keeps every pixel.
   - Clean each logo you take a part from with `make.py logo`, saved into a folder in `$TMPDIR`. Write `set.json` beside them (format: logoset.py's docstring; title width from section 5's list) and run `logoset.py`. It makes the set smaller until every logo fits, and stops when a title isn't pure white, differs, or wouldn't line up. `"uneven": true` only once the user has agreed to that.
   - Lettering nobody supplied (Saw's numerals, a missing letter): draw it as its own cleaned part, then lay it out the same way. A layout logoset.py can't do (arched titles, overlapping parts): a one-off script in that folder, with the same result: 0 differing title pixels, one title height, even file widths, at most 800 px wide and 252 px high (the collection 219).
   - Place every file with the `LOGO:<width>` it prints, so Photoshop doesn't resize it.
   - Everything made for one collection stays in `$TMPDIR` or `draft`; the comfyui-poster-io repo holds only tools that work for any title.

## 4c. Film look

For a poster that looks like a plain photo. **Leave** is the default: finely made art stays as it is.

1. Before building, look at the whole set side by side and mark every poster **leave** or **filter**, each on its own. Filter needs a genre that calls for a mood, plus at least two of these: every colour natural, with no overall colour mood; flat light without real shadows; a plain studio or an ordinary room behind. Always leave painted or drawn art, white backgrounds, posters that already have a colour mood, and bright comedies (the filter only made Mean Girls 2 greyer).
2. What's wrong picks the method:
   - **Light filter**, for a good photo whose colours are too natural. After 4a, rename OUT to `… - poster (no filter).png`, then `make.py tone "… (no filter).png" "… - poster.png" --shadows '#…' --lights '#…'`, and again with `--strength 1` into `… - poster (stronger).png`.
   - **Background rework**, when the backdrop or the light is the problem. On the source, before 4a, so the upscale blends the cut-out's edge: BiRefNet mask, a new colour or texture on the background only, a thin edge light in that colour, skin kept natural. Save it as `… - source.png`. How John Wick 2 and the Tomb Raider Collection were done: the poster-redraw-and-tone memory.
3. Each film keeps its own colour: take it from something in the photo or from the film's official posters. One tone for the whole set only when the user asks: the same `tone` arguments on every film, or 4a's `--grade` for another image's colours.
4. Show each filtered poster on its own line: no filter, light, stronger (background rework: source, poster). The light one goes into the PSD without waiting for an answer; the unfiltered one stays in `draft`.

## Unhealthy run

make.py unloads the models and the execution cache before and after every ComfyUI graph (the web UI's Edit → Unload Models and Execution Cache). A graph past 3 min gets interrupted and make.py exits with `stopped: …`. Never sit waiting on a run: memory that's short doesn't free up by itself. A starved run can also finish under the limit with streaks and glitches (seen with SeedVR2, since replaced: 1 min healthy, 160 s starved). A healthy Kandinsky upscale of a 1000×1426 poster takes ~1 min. Stopped, or bands/streaks/glitches in OUT:
1. Purge Photoshop (no-op when it's closed): `osascript -e 'if application id "com.adobe.Photoshop" is running then tell application id "com.adobe.Photoshop" to do javascript "app.purge(PurgeTarget.ALLCACHES)"'`
2. Investigate: `memory_pressure -Q`, `sysctl vm.swapusage`, `top -l 1 -o mem -n 10 -stats pid,command,mem`, `curl -s 127.0.0.1:8188/queue` (the interrupted job must be gone).
3. Free whatever else you can: your own leftover processes, a second `/free`. Never ask the user to close Photoshop or any other app.
4. Rerun.
5. Still stopped or banded → restart ComfyUI from scratch, then step 1 again and rerun: `kill $(lsof -ti tcp:8188 -sTCP:LISTEN)`, wait until the port is free, start it as in section 1 (a fresh start also empties its temp folder). Keep going until a run comes out clean.

## 5. Photoshop

Once every target passed its check, run `psd.js` once per title with all its files; its PSD opens and stays open, **unsaved**, for the user to check:
`$P/psd.js --preview "$TMPDIR/<Title> - preview.png" PSD POSTER main POSTER.png LOGO:800 en LOGO.png`
The preview is for your own check (placement, title heights across a collection), not for the user; it stays in `$TMPDIR` and is never an export.
Done when the printed POSTER and LOGO lists show every file under its name.

**Season text, every show, anime series and collection.** After `psd.js`, run `$P/season_text.js PSD …` once with all the job's show and collection PSDs, then again with `--check`: done when every PSD reads `0 of N texts off centre`. Centred means what Photoshop measures: the text's own centre point on x 500 (SEASON TWENTY: 208 px left, 208 px right, 49 px from the bottom), never the drawn pixels. The current template is the reference: every text in it is right and the script moves none. PSDs made from the older one have these texts up to 14 px off. Never centre one by hand: the script gives the same position every time. It leaves the PSDs open and unsaved, like `psd.js`; name the visible text it moved in the report.

1. The PSD is the one in `~/Downloads` with the link's `{tmdb-ID}` or `{tvdb-ID}` and the same title. No such PSD → skip this section for that title and say so in the report.
2. Layer names (the first one given ends up on top; keep this order):
   - `POSTER`, movie or collection, anime films included: `main`.
   - `POSTER`, show or anime series: `show`, then seasons `s1`, `s2`, `s3`…, then specials `s0`. Instead of the single layers:
     - A complete limited series (source file `cls.jpg`): `show`, then `cls`, never `s1`.
     - One artwork for all the seasons: `s1-n`, n being the last season's number (5 seasons: `s1-5`), never a single `s`.
     - One artwork for all the seasons and the specials: `s0-n` (`s0-5`).
   - `LOGO`: the language of the logo's text: `en` English, `zh` Chinese, `jp` Japanese, `kr` Korean. Several languages: only the first one given is visible; say so in the report.
3. Two versions of a poster (4a.4, 4c): only `… - poster.png` goes in; name the other one in the report.
4. The script stops when a layer of that name exists. For a redo the user asked for, or a layer you placed in this run and they haven't touched, pass `--replace`, which swaps it (and drops any adjustment made to it). Otherwise tell the user and leave theirs as it is.

### Placement

The template's guides, on its 1000×1500 canvas:

| Guide | Meaning |
|---|---|
| x 100, 900 | 800 px logo width, the widest allowed |
| x 200, 800 | 600 px logo width |
| x 500 | centre |
| y 1100 | logos never go above it |
| y 1319 | bottom of a **collection** logo; the COLLECTION text sits below it |
| y 1352 | bottom of every other logo, shows and seasons included |
| y 1375 | pure black from here down |

`psd.js` handles the positions: posters 950×1425 at (25, 25); logos centred on x 500 by their full width, flares, swashes, numbers and subtitles included, with the bottom exactly on their guide, no exceptions; the height limit (252 px, collections 219) beats the width; the COLLECTION text switched on in a collection's PSD.

**The logo's size is your call.** View the logo, then take the first that fits:
1. Stacked, i.e. several lines or a vertical title that stays under 600 px wide at full height (narrower than about 2.4:1) → `LOGO:full`.
2. Thin lettering that would look weak smaller (Dune) → `LOGO:800`. Thin and multi-line, up to about 3:1 → `LOGO:full`.
3. A short title of decent weight on several lines (Deadpool & Wolverine) → `LOGO:600`.
4. Everything else: decent weight, too big at 800 → `LOGO:700`.

Never move a logo after `psd.js` placed it, not even to line up a collection's shared title: on a numbered sequel (Mean Girls 2) the title and its number are centred together, so the title sits further left than on film 1.

A collection's logos: one title size for the whole set, see 4b.4. Name each size in the report; the user adjusts it in the PSD or asks for another.

## 6. Finish

1. **Final preview**: one `show.py` call for the whole job, before deleting anything:
   1. Every title gets a title line, however big the set, seasons included, the collection's own last: `OUT.png "+BOX WHAT: WHAT IMPROVED" …`. It shows source and poster with the numbered boxes on both, the notes, one close-up and the grain step.
      - 1 to 3 boxes, only where the difference is visible at a glance; find them while checking OUT (4a.4). Only the first box gets a close-up, which keeps a big set short: put the most telling one first.
      - `+` for better, `!` for anything invented or altered (a face, a fill, removed text). A `!` goes first.
      - Notes are a few plain words on what you see, never what the model is supposed to do: `Helicopter: cable and skids are sharper`.
   2. Open decisions last, one comparison line each: face versions (4a.4), film looks (4c.4).

   Logos and finished looks stay out: the user checks those in the PSDs. A logo whose title has no PSD: say so in the report.
2. Clean up and report:
   - `draft` keeps the sources, OUT and a poster's other version (4a.4, 4c's `(no filter)`): delete the candidates, `(stronger)` and every other file you created. Files the user put in Downloads stay.
   - make.py already unloaded ComfyUI's models and cache; leave ComfyUI running.
   - Report in a few lines: each logo's size and why, the source, which posters got a film look with the reason and its two colours, and what the AI drew (text areas, filled areas, a face pass with its ref's URL) so the user knows where to look. A deleted ref means the recipe can't rebuild that face.
   - The upscale job in the web UI's Job History shows two images: the art without the upscale model, then with it. They stay until ComfyUI restarts.

Then stop: checking, adjusting, saving and exporting are the user's.

Rebuild from an OUT file: its recipe is `make.py`'s arguments, read with
`/Volumes/Code/comfyui/.venv/bin/python -I -c 'import sys,PIL.Image as I; print(I.open(sys.argv[1]).text["recipe"])' FILE`. Same output only on the same ComfyUI and model versions.
