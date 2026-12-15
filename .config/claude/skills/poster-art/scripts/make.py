#!/Volumes/Code/comfyui/.venv/bin/python -I
"""CL2K poster art and logos, built the same way every run through the local ComfyUI.

poster: shrink to 1000 wide -> Klein removes text in the --box areas -> upscale (2x under 1000 wide, else 1x)
        -> place on 1000x1500 (see place()) -> Klein fills whatever is still empty.
logo:   trim -> upscale (2x under 800 wide, else 1x) -> pure #FFFFFF -> trim.

Coordinates are source pixels: X0 Y0 X1 Y1. Pass absolute paths. The command line is the recipe: it is saved
in the output PNG (text key "recipe"), and running it again rebuilds the same file on the same ComfyUI and models.
"""
import argparse
import glob
import hashlib
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, PngImagePlugin
from scipy import ndimage

API = "http://127.0.0.1:8188"
W, H = 1000, 1500
SEED = 42
TEXT_PAD, FEATHER = 32, 12  # pad wide enough that the feather never lets text bleed back at a box edge
LOGO_ZONE = (100, 1100, 900, 1352)  # CL2K logo guides: a face in here ends up under the logo
TEXT_PROMPT = ("Remove all the text, title logo, lettering and copyright lines from the image. Fill those areas "
               "naturally with the surrounding background, clothing and characters. Keep everything else exactly the same.")
FILL_PROMPT = "Fill the green spaces according to the image."  # the outpaint LoRA's trained instruction (Krita AI Diffusion)


def call(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    with urllib.request.urlopen(urllib.request.Request(API + path, data, {"Content-Type": "application/json"})) as r:
        raw = r.read()
    return json.loads(raw) if raw else None


def free():
    call("/free", {"unload_models": True, "free_memory": True})


def run(graph, src):
    """Run graph on freshly loaded models and return the image it saved beside src."""
    free()  # switching models without unloading can give an all-NaN (black) result
    try:
        pid = call("/prompt", {"prompt": graph})["prompt_id"]
    except urllib.error.HTTPError as e:
        sys.exit(f"ComfyUI rejected the graph: {e.read().decode()}")
    while pid not in (hist := call(f"/history/{pid}")):
        time.sleep(2)
    status = hist[pid]["status"]
    assert status["status_str"] == "success", status["messages"]
    out, = glob.glob(glob.escape(os.path.splitext(src)[0]) + "_x*.png")
    img = Image.open(out)
    img.load()
    assert img.convert("RGB").getbbox(), "ComfyUI returned an all-black image (NaN); run again"
    return img


def snap16(n):
    return max(16, round(n / 16) * 16)  # Flux.2 latents need multiples of 16


def klein_base(path, w, h, prompt):
    return {
        "1": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": "flux-2-klein-4b-Q6_K.gguf"}},
        "2": {"class_type": "CLIPLoaderGGUF", "inputs": {"clip_name": "Qwen3-4B-Q4_K_M.gguf", "type": "flux2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "4": {"class_type": "PosterLoadImagePath", "inputs": {"path": path}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "11": {"class_type": "RandomNoise", "inputs": {"noise_seed": SEED}},
        "12": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "13": {"class_type": "Flux2Scheduler", "inputs": {"steps": 4, "width": w, "height": h}},
        "17": {"class_type": "PosterSaveImageBeside", "inputs": {"images": ["16", 0], "path": ["4", 1]}},
    }


def text_graph(path, w, h):
    g = klein_base(path, w, h, TEXT_PROMPT)
    g.update({
        "5": {"class_type": "VAEEncode", "inputs": {"pixels": ["4", 0], "vae": ["3", 0]}},
        "7": {"class_type": "ReferenceLatent", "inputs": {"conditioning": ["6", 0], "latent": ["5", 0]}},
        "8": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "9": {"class_type": "ReferenceLatent", "inputs": {"conditioning": ["8", 0], "latent": ["5", 0]}},
        "10": {"class_type": "CFGGuider", "inputs": {"model": ["1", 0], "positive": ["7", 0], "negative": ["9", 0], "cfg": 1.0}},
        "14": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
        "15": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["11", 0], "guider": ["10", 0], "sampler": ["12", 0], "sigmas": ["13", 0], "latent_image": ["14", 0]}},
        "16": {"class_type": "VAEDecode", "inputs": {"samples": ["15", 0], "vae": ["3", 0]}},
    })
    return g


def fill_graph(path, w, h):
    """Klein Diffusion's Expand: green where to paint, alpha 0 where to denoise, outpaint LoRA."""
    g = klein_base(path, w, h, FILL_PROMPT)
    g.update({
        "5": {"class_type": "SplitImageWithAlpha", "inputs": {"image": ["4", 0]}},
        "8": {"class_type": "VAEEncode", "inputs": {"pixels": ["5", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["8", 0], "mask": ["5", 1]}},
        "7": {"class_type": "ReferenceLatent", "inputs": {"conditioning": ["6", 0], "latent": ["9", 0]}},
        "18": {"class_type": "DifferentialDiffusion", "inputs": {"model": ["1", 0]}},
        "19": {"class_type": "LoraLoaderModelOnly", "inputs": {"model": ["18", 0], "lora_name": "flux-2-klein-4B-outpaint-lora.safetensors", "strength_model": 1.0}},
        "10": {"class_type": "BasicGuider", "inputs": {"model": ["19", 0], "conditioning": ["7", 0]}},
        "15": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["11", 0], "guider": ["10", 0], "sampler": ["12", 0], "sigmas": ["13", 0], "latent_image": ["9", 0]}},
        "16": {"class_type": "VAEDecode", "inputs": {"samples": ["15", 1], "vae": ["3", 0]}},
    })
    return g


def upscale_graph(path, kind, scale):
    """API copies of comfyui-poster-io's Upscale - Anime / Movie / Logo templates."""
    g = {
        "1": {"class_type": "PosterLoadImagePath", "inputs": {"path": path}},
        "2": {"class_type": "ResizeImageMaskNode", "inputs": {"input": ["1", 0], "resize_type": "scale by multiplier", "resize_type.multiplier": float(scale), "scale_method": "lanczos"}},
        "9": {"class_type": "PosterSaveImageBeside", "inputs": {"images": ["8", 0], "path": ["1", 1]}},
    }
    match = lambda src, method: {"class_type": "ResizeImageMaskNode", "inputs": {"input": src, "resize_type": "match size", "resize_type.match": ["2", 0], "resize_type.crop": "disabled", "scale_method": method}}
    if kind == "anime":
        g.update({
            "3": {"class_type": "UpscaleModelLoader", "inputs": {"model_name": "RealESRGAN_x4plus_anime_6B.pth"}},
            "4": {"class_type": "ImageUpscaleWithModel", "inputs": {"upscale_model": ["3", 0], "image": ["1", 0]}},
            "8": match(["4", 0], "area"),
        })
    elif kind == "logo":
        g.update({
            "3": {"class_type": "UpscaleModelLoader", "inputs": {"model_name": "4x-UltraSharpV2.safetensors"}},
            "4": {"class_type": "SplitImageWithAlpha", "inputs": {"image": ["1", 0]}},
            "5": {"class_type": "MaskToImage", "inputs": {"mask": ["4", 1]}},
            "6": {"class_type": "ImageUpscaleWithModel", "inputs": {"upscale_model": ["3", 0], "image": ["4", 0]}},
            "7": {"class_type": "ImageUpscaleWithModel", "inputs": {"upscale_model": ["3", 0], "image": ["5", 0]}},
            "10": {"class_type": "ImageToMask", "inputs": {"image": ["7", 0], "channel": "red"}},
            "11": {"class_type": "JoinImageWithAlpha", "inputs": {"image": ["6", 0], "alpha": ["10", 0]}},
            "8": match(["11", 0], "area"),
        })
    else:  # movie: SeedVR2 7B
        g.update({
            "3": {"class_type": "PosterCapMegapixels", "inputs": {"image": ["2", 0], "max_megapixels": 6.0}},
            "4": {"class_type": "SeedVR2Preprocess", "inputs": {"resized_images": ["3", 0]}},
            "5": {"class_type": "UNETLoader", "inputs": {"unet_name": "seedvr2_7b_fp8_e4m3fn.safetensors", "weight_dtype": "fp8_e4m3fn"}},
            "6": {"class_type": "VAELoader", "inputs": {"vae_name": "seedvr2_ema_vae_fp16.safetensors"}},
            "7": {"class_type": "VAEEncodeTiled", "inputs": {"pixels": ["4", 0], "vae": ["6", 0], "tile_size": 512, "overlap": 128, "temporal_size": 64, "temporal_overlap": 8}},
            "10": {"class_type": "SeedVR2Conditioning", "inputs": {"model": ["5", 0], "vae_conditioning": ["7", 0]}},
            "11": {"class_type": "KSampler", "inputs": {"model": ["5", 0], "seed": SEED, "steps": 1, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "positive": ["10", 0], "negative": ["10", 1], "latent_image": ["7", 0], "denoise": 1.0}},
            "12": {"class_type": "VAEDecodeTiled", "inputs": {"samples": ["11", 0], "vae": ["6", 0], "tile_size": 512, "overlap": 128, "temporal_size": 64, "temporal_overlap": 8}},
            "13": {"class_type": "SeedVR2PostProcessing", "inputs": {"images": ["12", 0], "original_resized_images": ["3", 0], "color_correction_method": "lab"}},
            "8": match(["13", 0], "lanczos"),
        })
    return g


def remove_text(art, boxes, tmp):
    w, h = snap16(art.width), snap16(art.height)
    path = f"{tmp}/text.png"
    art.resize((w, h), Image.LANCZOS).save(path)
    out = run(text_graph(path, w, h), path).convert("RGB").resize(art.size, Image.LANCZOS)
    mask = Image.new("L", art.size)  # only the boxes change: Klein also redraws things outside them
    draw = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in boxes:
        draw.rectangle((x0 - TEXT_PAD, y0 - TEXT_PAD, x1 + TEXT_PAD, y1 + TEXT_PAD), fill=255)
    return Image.composite(out, art, mask.filter(ImageFilter.GaussianBlur(FEATHER)))


def upscale(img, kind, scale, tmp):
    path = f"{tmp}/up.png"
    img.save(path)
    return run(upscale_graph(path, kind, scale), path)


def fill(canvas, empty, tmp):
    """Outpaint the empty pixels. Art pixels stay, except a 12 px blend band just inside the seam."""
    w, h = snap16(W), snap16(H)
    green = np.asarray(canvas).copy()
    green[ndimage.binary_dilation(empty, iterations=4)] = (0, 255, 0)
    denoise = ndimage.gaussian_filter(ndimage.binary_dilation(empty, iterations=16).astype(np.float32), 8)
    alpha = Image.fromarray(((1 - denoise.clip(0, 1)) * 255).round().astype(np.uint8))
    path = f"{tmp}/fill.png"
    # resize RGB and alpha apart: an RGBA resize premultiplies and would blacken the green under alpha 0
    rgba = Image.fromarray(green).resize((w, h), Image.LANCZOS)
    rgba.putalpha(alpha.resize((w, h), Image.LANCZOS))
    rgba.save(path)
    out = np.asarray(run(fill_graph(path, w, h), path).convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    keep = ndimage.binary_erosion(~empty, iterations=FEATHER, border_value=1)
    keep = ndimage.gaussian_filter(keep.astype(np.float32), FEATHER / 2)[..., None]
    return Image.fromarray((keep * np.asarray(canvas, np.float32) + (1 - keep) * out).round().astype(np.uint8))


def place(h, subject):
    """Top offset of the 1000-wide art (h tall) on the 1000x1500 canvas. Width is never cropped.
    subject: box around the main faces/object, in the art's pixels."""
    x0, y0, x1, y1 = subject
    cy = (y0 + y1) / 2
    if h >= H:  # taller than 2:3: subject at 1/3, the extra height is cropped
        return round(min(0, max(H - h, H / 3 - cy)))
    zx0, zy0, zx1, _ = LOGO_ZONE
    if cy > H / 2 or (x0 < zx1 and x1 > zx0 and y1 > zy0):  # subject low or under the logo: move up, top drops off
        return round(min(0, H / 3 - cy))
    if h <= 1.1 * W and cy < H / 3:  # square art with the subject high: move down, fill the top too
        return round(min(H / 3 - cy, H - h))
    return 0  # most art: pinned to the top, the bottom gets filled


def poster(a, tmp):
    src = Image.open(a.src).convert("RGB")
    if a.frame:
        fx0, fy0, fx1, fy1 = a.frame
        assert abs((fx1 - fx0) * 3 - (fy1 - fy0) * 2) <= (fy1 - fy0) * 0.02, "--frame must be 2:3"
        cut = (max(fx0, 0), max(fy0, 0), min(fx1, src.width), min(fy1, src.height))
        s = W / (fx1 - fx0)  # source px -> canvas px
    else:
        assert src.width <= src.height * 1.1, "art is wider than tall: pass --frame"
        cut = (0, 0, *src.size)
        s = W / src.width
    art = src.crop(cut)
    assert art.width >= 500, f"source is {art.width} px wide: under 500, 2x can't reach 1000"
    k = min(1, W / art.width)
    if k < 1:
        art = art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS)
    if a.box:
        art = remove_text(art, [[(v - cut[i % 2]) * k for i, v in enumerate(b)] for b in a.box], tmp)
    art = upscale(art, a.kind, 2 if art.width < W else 1, tmp).convert("RGB")
    art = art.resize((round((cut[2] - cut[0]) * s), round((cut[3] - cut[1]) * s)), Image.LANCZOS)
    if a.frame:
        x, y = round((cut[0] - fx0) * s), round((cut[1] - fy0) * s)
    else:
        x, y = 0, place(art.height, [v * s for v in a.subject])
    canvas = Image.new("RGB", (W, H))
    canvas.paste(art, (x, y))
    cover = np.zeros((H, W), bool)
    cover[max(y, 0):y + art.height, max(x, 0):x + art.width] = True
    return canvas if cover.all() else fill(canvas, ~cover, tmp)


def logo(a, tmp):
    img = Image.open(a.src).convert("RGBA")
    assert img.getchannel("A").getextrema()[0] < 255, "logo has no transparency: cut it out first (extract.py)"
    img = img.crop(img.getchannel("A").getbbox())
    img = upscale(img, "logo", 2 if img.width < 800 else 1, tmp).convert("RGBA")
    px = np.asarray(img, np.float32)
    alpha, luma = px[..., 3] / 255, px[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    solid = luma[alpha > 0.5]
    if not a.keep_dark and solid.size and (solid >= 64).mean() >= 0.2:  # a light fill exists: dark parts are outline/shadow
        alpha *= np.clip((luma - 48) / 32, 0, 1)
    white = np.full(alpha.shape + (3,), 255, np.uint8)
    img = Image.fromarray(np.dstack([white, (alpha * 255).round().astype(np.uint8)]), "RGBA")
    return img.crop(img.getchannel("A").getbbox())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    box = dict(nargs=4, type=int, metavar=("X0", "Y0", "X1", "Y1"))
    p = sub.add_parser("poster", help="text-less 1000x1500 poster art")
    p.add_argument("src")
    p.add_argument("out")
    p.add_argument("--kind", required=True, choices=["anime", "movie"], help="anime if the genre is Animation, else movie")
    p.add_argument("--subject", **box, help="main faces together, or the main object")
    p.add_argument("--box", action="append", default=[], **box, help="overlaid text to remove; repeat per box")
    p.add_argument("--frame", **box, help="2:3 frame, only for art wider than tall; may run past the art's top/bottom")
    q = sub.add_parser("logo", help="pure white trimmed logo from a transparent one")
    q.add_argument("src")
    q.add_argument("out")
    q.add_argument("--keep-dark", action="store_true", help="keep dark parts: they are fill, not outline/shadow")
    a = ap.parse_args()
    if a.cmd == "poster" and not (a.frame or a.subject):
        ap.error("poster needs --subject (or --frame for wide art)")
    try:
        version = call("/system_stats")["system"]["comfyui_version"]
    except urllib.error.URLError:
        sys.exit("ComfyUI isn't running at 127.0.0.1:8188")
    with tempfile.TemporaryDirectory() as tmp:
        try:
            img = poster(a, tmp) if a.cmd == "poster" else logo(a, tmp)
        finally:
            free()
    with open(a.src, "rb") as f:
        sha = hashlib.sha256(f.read()).hexdigest()
    info = PngImagePlugin.PngInfo()
    info.add_text("recipe", json.dumps({"args": sys.argv[1:], "source_sha256": sha, "comfyui": version}))
    img.save(a.out, pnginfo=info)
    print(a.out, img.size)


if __name__ == "__main__":
    main()
