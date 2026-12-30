#!/usr/bin/env python3
"""Generate AJ Video Player launcher icons + splash background PNGs with Pillow."""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "res")
OUT = os.path.join(ROOT, "release", "assets")
os.makedirs(OUT, exist_ok=True)

TOP = (22, 22, 34)
BOTTOM = (8, 8, 12)
PURPLE_TOP = (167, 139, 250)
PURPLE_BOTTOM = (109, 40, 217)
WHITE = (255, 255, 255)


def v_gradient(w, h, top, bottom):
    img = Image.new("RGB", (w, h), top)
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    return img


def make_icon(size, circular=False, supersample=4):
    s = size * supersample
    img = v_gradient(s, s, TOP, BOTTOM).convert("RGBA")

    # soft purple glow behind the medallion
    glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = int(s * 0.34)
    cx, cy = s // 2, s // 2
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(139, 92, 246, 110))
    glow = glow.filter(ImageFilter.GaussianBlur(s * 0.06))
    img.alpha_composite(glow)

    # medallion with vertical purple gradient (masked circle)
    d = int(s * 0.58)
    grad = v_gradient(d, d, PURPLE_TOP, PURPLE_BOTTOM).convert("RGBA")
    mask = Image.new("L", (d, d), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, d - 1, d - 1], fill=255)
    x0, y0 = (s - d) // 2, (s - d) // 2
    img.paste(grad, (x0, y0), mask)
    # thin bright rim
    rim = ImageDraw.Draw(img)
    rim.ellipse([x0, y0, x0 + d - 1, y0 + d - 1], outline=(196, 181, 253, 255), width=max(2, s // 220))

    # white play triangle, shifted right for optical centering
    tw, th = int(s * 0.21), int(s * 0.27)
    tx = cx - tw // 2 + int(s * 0.018)
    ty = cy - th // 2
    tri = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ImageDraw.Draw(tri).polygon([(0, 0), (tw, th // 2), (0, th)], fill=WHITE + (255,))
    tri = tri.resize((tw, th), Image.LANCZOS)
    img.alpha_composite(tri, (tx, ty))

    # top accent line
    accent = ImageDraw.Draw(img)
    accent.rectangle([0, 0, s, max(2, s // 140)], fill=(139, 92, 246, 255))

    if circular:
        m = Image.new("L", (s, s), 0)
        ImageDraw.Draw(m).ellipse([0, 0, s - 1, s - 1], fill=255)
        out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        out.paste(img, (0, 0), m)
        img = out
    return img.resize((size, size), Image.LANCZOS)


def make_splash(w=720, h=1280):
    img = v_gradient(w, h, (16, 14, 26), BOTTOM).convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = int(w * 0.55)
    gd.ellipse([w // 2 - r, int(h * 0.34) - r, w // 2 + r, int(h * 0.34) + r], fill=(109, 40, 217, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(w * 0.12))
    img.alpha_composite(glow)
    return img.convert("RGB")


DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for name, px in DENSITIES.items():
    folder = os.path.join(RES, f"mipmap-{name}")
    os.makedirs(folder, exist_ok=True)
    make_icon(px).save(os.path.join(folder, "ic_launcher.png"))
    make_icon(px, circular=True).save(os.path.join(folder, "ic_launcher_round.png"))
    print("wrote", name, px)

nodpi = os.path.join(RES, "drawable-nodpi")
os.makedirs(nodpi, exist_ok=True)
make_splash().save(os.path.join(nodpi, "splash_screen.png"))
print("wrote splash_screen.png")

make_icon(1024).save(os.path.join(OUT, "aj-video-player-icon-1024.png"))
make_icon(512).save(os.path.join(OUT, "aj-video-player-icon-512.png"))
make_splash(1080, 1920).save(os.path.join(OUT, "aj-video-player-splash.png"))
print("wrote release/assets deliverables")
