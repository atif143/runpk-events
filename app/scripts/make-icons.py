"""Draws the RunPK logo (gold finisher medal + ribbon on Pakistan green) and writes all app icon assets.

Run: python scripts/make-icons.py   (from the app folder)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "assets"
S = 4  # supersample factor for smooth edges
GREEN_TOP, GREEN_BOTTOM = (11, 143, 77), (1, 65, 28)
GOLD, GOLD_DARK, GOLD_LIGHT = (240, 184, 58), (184, 128, 20), (255, 222, 130)
WHITE = (255, 255, 255)

FONT_PATHS = [r"C:\Windows\Fonts\seguibl.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"]


def font(size):
    for p in FONT_PATHS:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def gradient(size):
    img = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        c = tuple(round(a + (b - a) * t) for a, b in zip(GREEN_TOP, GREEN_BOTTOM))
        d.line([(0, y), (size, y)], fill=c)
    return img.convert("RGBA")


def medal(size, scale=1.0, mono=False):
    """Transparent layer with the medal centred; `scale` = medal size relative to canvas."""
    n = size * S
    layer = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = n / 2
    r = n * 0.26 * scale                # medal radius
    cy = n / 2 + r * 0.38               # medal sits a little low to leave room for ribbon
    ribbon_top = cy - r * 2.05
    rw = r * 0.42                       # ribbon strap width

    ribbon_a = WHITE if mono else (255, 255, 255)
    ribbon_b = WHITE if mono else (200, 230, 212)
    # Two ribbon straps forming a V into the medal
    d.polygon([(cx - r * 0.95, ribbon_top), (cx - r * 0.95 + rw, ribbon_top), (cx + rw * 0.35, cy - r * 0.55), (cx - rw * 0.65, cy - r * 0.55)], fill=ribbon_b)
    d.polygon([(cx + r * 0.95 - rw, ribbon_top), (cx + r * 0.95, ribbon_top), (cx + rw * 0.65, cy - r * 0.55), (cx - rw * 0.35, cy - r * 0.55)], fill=ribbon_a)

    # Medal: shadow, outer ring, inner disc
    if not mono:
        shadow = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).ellipse([cx - r, cy - r + r * 0.08, cx + r, cy + r + r * 0.08], fill=(0, 0, 0, 90))
        layer = Image.alpha_composite(layer, shadow.filter(ImageFilter.GaussianBlur(r * 0.08)))
        d = ImageDraw.Draw(layer)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=WHITE if mono else GOLD_DARK)
    ri = r * 0.84
    d.ellipse([cx - ri, cy - ri, cx + ri, cy + ri], fill=(0, 0, 0, 0) if mono else GOLD)
    if mono:
        ring = r * 0.74
        d.ellipse([cx - ring, cy - ring, cx + ring, cy + ring], fill=WHITE)
    else:
        # soft highlight
        hl = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        ImageDraw.Draw(hl).ellipse([cx - ri * 0.8, cy - ri * 0.95, cx + ri * 0.5, cy - ri * 0.1], fill=GOLD_LIGHT + (110,))
        layer = Image.alpha_composite(layer, hl.filter(ImageFilter.GaussianBlur(r * 0.12)))
        d = ImageDraw.Draw(layer)

    # "PK" + star on the medal
    f = font(int(r * 0.78))
    text_color = (0, 0, 0, 0) if mono else GREEN_BOTTOM
    bbox = d.textbbox((0, 0), "PK", font=f)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text((cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1] + r * 0.06), "PK", font=f, fill=text_color)
    star(d, cx, cy - r * 0.55, r * 0.12, text_color)
    return layer.resize((size, size), Image.LANCZOS)


def star(d, x, y, R, fill):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = R if i % 2 == 0 else R * 0.45
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d.polygon(pts, fill=fill)


def rounded(img, radius_ratio=0.0):
    return img


def main():
    OUT.mkdir(exist_ok=True)
    # Full app icon (iOS / legacy Android / store)
    icon = gradient(1024)
    icon = Image.alpha_composite(icon, medal(1024, 1.15))
    icon.convert("RGB").save(OUT / "icon.png")
    # Android adaptive icon: background + foreground (keep art inside the 66% safe zone)
    gradient(1024).convert("RGB").save(OUT / "android-icon-background.png")
    medal(1024, 0.82).save(OUT / "android-icon-foreground.png")
    medal(1024, 0.82, mono=True).save(OUT / "android-icon-monochrome.png")
    # Splash (shown on the green splash background)
    medal(1024, 1.25).save(OUT / "splash-icon.png")
    # Web favicon
    icon.resize((48, 48), Image.LANCZOS).convert("RGB").save(OUT / "favicon.png")
    # Notification icon: Android needs an all-white silhouette
    medal(96, 1.3, mono=True).save(OUT / "notification-icon.png")
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
