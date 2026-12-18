"""Prepare Sol Libera's public catalog from the private survey kit.

Usage (from the beta-1 folder):
    python tools/preparar_sol.py "D:\\ruta\\al\\kit\\insumos"

Reads insumos/sol-libera.json and the photos it references, then writes:
    prototipo/img/productos/*.webp   card (640 px) and detail (1200 px) sizes
    prototipo/img/marca/*            logo and icons
    prototipo/data.js                public product fields only

Internal fields (internal_note, source, references, evidence, review state,
original paths) never reach the public files. Requires Pillow 10+ (AVIF read).
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "prototipo"
OUT_PHOTOS = WEB / "img" / "productos"
OUT_BRAND = WEB / "img" / "marca"
CARD_W, DETAIL_W, QUALITY = 640, 1200, 80
# Photos with white margins baked into the file. Only these are trimmed.
TRIM_WHITE = {"c23-03"}


def trim_white(im):
    bg = Image.new("RGB", im.size, (255, 255, 255))
    mask = ImageChops.difference(im, bg).convert("L").point(lambda v: 255 if v > 18 else 0)
    box = mask.getbbox()
    return im.crop(box) if box else im


def save_webp(im, path, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(path, "WEBP", quality=QUALITY, method=6)
    return im.size


def photo(kit, rel):
    """Return {s, l, w, h} for one photo, creating its WebP sizes."""
    src = kit / rel
    stem = Path(rel).stem
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    if stem in TRIM_WHITE:
        im = trim_white(im)
    small = OUT_PHOTOS / f"{stem}-{min(CARD_W, im.width)}.webp"
    w, h = save_webp(im, small, CARD_W)
    entry = {"s": f"img/productos/{small.name}", "l": f"img/productos/{small.name}", "w": w, "h": h}
    if im.width > CARD_W:
        large = OUT_PHOTOS / f"{stem}-{min(DETAIL_W, im.width)}.webp"
        w, h = save_webp(im, large, DETAIL_W)
        entry.update(l=f"img/productos/{large.name}", w=w, h=h)
    return entry


def white_to_alpha(im):
    """Turn the white paper of the logo into transparency ("color to alpha").

    Composited over white the result is identical to the source, so letters,
    whisk and flowers keep their exact colors on any light background."""
    out = []
    for r, g, b in getattr(im, "get_flattened_data", im.getdata)():
        if min(r, g, b) >= 246:
            out.append((255, 255, 255, 0))
            continue
        a = max(255 - r, 255 - g, 255 - b) / 255
        out.append(tuple(round(255 - (255 - c) / a) for c in (r, g, b)) + (round(a * 255),))
    rgba = Image.new("RGBA", im.size)
    rgba.putdata(out)
    return rgba


def brand(kit):
    # Wordmark: keep the original lettering, whisk and flowers; only trim the white box.
    logo = Image.open(kit / "marca" / "linktree-box.avif").convert("RGB")
    logo = trim_white(logo)
    pad = round(logo.height * 0.06)
    canvas = Image.new("RGB", (logo.width + pad * 2, logo.height + pad * 2), "white")
    canvas.paste(logo, (pad, pad))
    canvas = white_to_alpha(canvas)
    canvas.save(OUT_BRAND / "logo.webp", "WEBP", quality=90, alpha_quality=100, method=6)
    canvas.save(OUT_BRAND / "logo.png", optimize=True)
    # Favicon: the whisk-and-flowers highlight cover, masked to its circle.
    icon = Image.open(kit / "marca" / "h07.jpg").convert("RGB")
    side = min(icon.size)
    mask = Image.new("L", (side * 4, side * 4), 0)
    ImageDraw.Draw(mask).ellipse((10, 10, side * 4 - 10, side * 4 - 10), fill=255)
    mask = mask.resize((side, side), Image.LANCZOS)
    round_icon = icon.crop((0, 0, side, side)).convert("RGBA")
    round_icon.putalpha(mask)
    for size in (32, 64, 180):
        round_icon.resize((size, size), Image.LANCZOS).save(OUT_BRAND / f"icono-{size}.png", optimize=True)
    return {"logo": [canvas.width, canvas.height]}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    kit = Path(sys.argv[1]).resolve()
    source = json.loads((kit / "sol-libera.json").read_text(encoding="utf-8"))
    OUT_PHOTOS.mkdir(parents=True, exist_ok=True)
    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    for old in OUT_PHOTOS.glob("*.webp"):
        old.unlink()
    categories = source["categories"]
    products = []
    for item in source["items"]:
        if item["category"] not in categories:
            sys.exit(f"Unknown category for {item['id']}: {item['category']}")
        cents = item.get("price_cents")
        if cents is not None and (not isinstance(cents, int) or cents <= 0):
            sys.exit(f"Invalid price_cents for {item['id']}")
        photos = [photo(kit, item["image"])] + [photo(kit, rel) for rel in item.get("gallery", [])]
        photos[0]["y"] = item.get("focus_y", 50)
        products.append({
            "id": item["id"],
            "title": item["title"],
            "category": item["category"],
            "format": "",
            # Whole Argentine pesos for display; the source keeps cents. null = to quote.
            "price": None if cents is None else cents / 100,
            "desc": item.get("description", ""),
            "alt": item.get("alt") or item["title"],
            "order": False,
            "photos": photos,
        })
    ids = [p["id"] for p in products]
    if len(set(ids)) != len(ids):
        sys.exit("Duplicated product ids")
    body = json.dumps(products, ensure_ascii=False, indent=1)
    header = (
        "// Generated by tools/preparar_sol.py from insumos/sol-libera.json"
        f" (survey of {source['as_of']}). Edit the source and run the script again.\n"
        "// price: whole Argentine pesos, or null when the product is quoted on request.\n"
    )
    (WEB / "data.js").write_text(header + "const products=" + body + "\n", encoding="utf-8")
    info = brand(kit)
    print(f"{len(products)} products, {len(list(OUT_PHOTOS.glob('*.webp')))} photo files, logo {info['logo']}")


if __name__ == "__main__":
    main()
