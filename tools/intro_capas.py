"""Split the Sol Libera logo into animation layers packed in one atlas.

The source logo has no opaque pixel (it was keyed out of a white background), so stacking its
pieces would tint overlaps. Each layer is re-composited over the page paper (#FFFAF6) with an
opaque interior, which keeps every layer identical to the logo on that background.
Usage: python tools/intro_capas.py prototipo/img/marca/logo.webp <atlas.webp> <layers.json> <preview.png>
Then copy the atlas to prototipo/img/intro/capas.webp and the layer boxes from the json into prototipo/intro/marca.css."""
import sys, json, colorsys
import numpy as np
from PIL import Image
from collections import deque

src, out_img, out_json, out_prev = sys.argv[1:5]
PAPER = np.array([255, 250, 246], float)
im = Image.open(src).convert('RGBA'); A = np.asarray(im).astype(float)
H, W = A.shape[:2]
al = A[:, :, 3] / 255
on_paper = A[:, :, :3] * al[..., None] + PAPER * (1 - al[..., None])
on_white = A[:, :, :3] * al[..., None] + 255 * (1 - al[..., None])

# --- objects: components of the solid core, then faint edge pixels join the nearest core
vis = al > 0.03
core = al > 0.235
lab = np.zeros((H, W), int); n = 0
for y in range(H):
    for x in range(W):
        if core[y, x] and not lab[y, x]:
            n += 1; q = deque([(y, x)]); lab[y, x] = n
            while q:
                cy, cx = q.popleft()
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        yy, xx = cy + dy, cx + dx
                        if 0 <= yy < H and 0 <= xx < W and core[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = n; q.append((yy, xx))
q = deque(zip(*np.nonzero(lab)))
while q:  # multi-source BFS over the faint pixels
    cy, cx = q.popleft()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            yy, xx = cy + dy, cx + dx
            if 0 <= yy < H and 0 <= xx < W and vis[yy, xx] and not lab[yy, xx]:
                lab[yy, xx] = lab[cy, cx]; q.append((yy, xx))
comps = {}
for k in range(1, n + 1):
    ys, xs = np.nonzero(core & (lab == k))
    if len(xs): comps[k] = (xs.min(), ys.min(), xs.max(), ys.max(), len(xs))
vis = vis & (lab > 0)  # isolated faint specks are dropped

def comp_at(x0, y0, x1, y1):
    """Components whose bbox lies inside the given box."""
    return [k for k, (a, b, c, d, _) in comps.items() if a >= x0 and b >= y0 and c <= x1 and d <= y1]

# --- hue class per pixel (on white): 1 gray, 2 plum, 3 pink, 4 mint, 5 beige
cls = np.zeros((H, W), int)
for y, x in zip(*np.nonzero(vis)):
    r, g, b = on_white[y, x] / 255; h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < 0.12: cls[y, x] = 1
    elif (h > 0.85 or h < 0.05) and l < 0.45: cls[y, x] = 2
    elif h > 0.85 or h < 0.02: cls[y, x] = 3  # pink; peach sprigs (h ~ .03-.12) fall to beige
    elif 0.3 < h < 0.55: cls[y, x] = 4
    else: cls[y, x] = 5

def dilate(m, r=1):
    o = m.copy()
    for _ in range(r):
        p = np.pad(o, 1); o = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | p[:-2, :-2] | p[2:, 2:] | p[:-2, 2:] | p[2:, :-2]
    return o

def comp_mask(ids):
    return np.isin(lab, ids)

# The whisk cluster is one component: whisk, grip, two flowers and sprigs. Split it by color.
whisk_c = [k for k, c in comps.items() if c[4] > 3000 and c[1] < 60][0]
cl = lab == whisk_c
gray = cl & (cls == 1)
plum = cl & (cls == 2)
flower = cl & np.isin(cls, (3, 4, 5))
# Light plum fringes around the grip read as pink: keep pink pixels touching the grip but far from the pink flower body.
pink_body = cl & (cls == 3)
# largest pink blob = flower; the rest of the pink is the grip's anti-aliased edge
def blobs(m):
    l2 = np.zeros(m.shape, int); k = 0; sizes = {}
    for y, x in zip(*np.nonzero(m)):
        if l2[y, x]: continue
        k += 1; q = deque([(y, x)]); l2[y, x] = k; c = 0
        while q:
            cy, cx = q.popleft(); c += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = cy + dy, cx + dx
                    if 0 <= yy < H and 0 <= xx < W and m[yy, xx] and not l2[yy, xx]:
                        l2[yy, xx] = k; q.append((yy, xx))
        sizes[k] = c
    return l2, sizes
pl, ps = blobs(pink_body)
big_pink = pl == max(ps, key=ps.get)
fringe = pink_body & ~big_pink
flower = (flower & ~fringe) | (cl & (cls == 3) & big_pink)
grip = plum | (fringe & dilate(plum, 2))
# Pale anti-aliased flower edges read as gray: near a flower and lighter than the wires, they belong to it.
light = on_white.mean(axis=2) / 255
rest = cl & ~flower & ~grip
flower |= rest & dilate(flower, 2) & ~((cls == 1) & (light < 0.72))
rest = cl & ~flower & ~grip
grip |= rest & dilate(plum, 2) & (cls != 1)
rest = cl & ~flower & ~grip
flower |= rest & dilate(flower, 6) & (light > 0.72)  # pale sprig bits near the bouquet
gray = cl & ~flower & ~grip
greenish = gray & (on_white[:, :, 1] > on_white[:, :, 0] + 10)  # mint edges at the handle end
flower |= greenish; gray &= ~greenish

# Grip: the visible plum is the two ends of one convex grip, so its convex hull rebuilds the hidden middle.
from PIL import ImageDraw
ys, xs = np.nonzero(plum)
pts = set(zip(xs.tolist(), ys.tolist()))
# the hull reaches back to the end of the metal handle, which the mint flower hides
hy, hx = np.nonzero(gray & (np.arange(W)[None, :] >= 300) & (np.arange(W)[None, :] <= 306))
pts = sorted(pts | set(zip(hx.tolist(), hy.tolist())))
def hull(p):
    def cross(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for q in p:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0: lo.pop()
        lo.append(q)
    for q in reversed(p):
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0: up.pop()
        up.append(q)
    return lo[:-1] + up[:-1]
hp = hull(pts)
SS = 4
canvas_hull = Image.new('L', (W * SS, H * SS), 0)
ImageDraw.Draw(canvas_hull).polygon([((x + .5) * SS, (y + .5) * SS) for x, y in hp], fill=255)
cover = np.asarray(canvas_hull.resize((W, H), Image.BOX)).astype(float) / 255
# Fill only under the flowers (never where the logo shows background), one pixel in from their outer edge.
footprint = flower & ~dilate(~(flower | grip), 1)
# Mint/plum blends read as gray; past the end of the metal handle (x >= 308) they are grip too.
XX = np.arange(W)[None, :].repeat(H, 0)
conv = gray & (cover > 0.5) & (XX >= 308)
gray &= ~conv
flower |= conv  # they are flower edges over the grip: the bouquet keeps their colour
fill = (cover > 0) & vis & ~gray & ~grip  # nothing inside the hull is background, so all of it is grip
grip_rgb = np.median(on_paper[plum & (al > np.percentile(al[plum], 60))], axis=0)
print('grip hull vertices', len(hp), 'fill px', int(fill.sum()), 'grip color', grip_rgb.round())
# Single-pixel specks of the wires belong to the whisk.
specks = [k for k, c in comps.items() if c[4] < 30 and c[3] < 118 and (cls[lab == k] == 1).mean() > 0.5]  # neutral only: sprig bits are not wire
gray |= comp_mask(specks)

# --- layer definitions (masks over the source)
L = {}
L['whisk'] = gray | grip | fill
L['bouquet-top'] = flower | comp_mask(comp_at(340, 10, 360, 40))
tiny = [k for k, c in comps.items() if c[4] < 15]
L['bud-1'] = comp_mask(comp_at(328, 25, 344, 41))
L['bud-2'] = comp_mask(comp_at(316, 72, 332, 88))
L['bouquet-bottom'] = comp_mask(comp_at(105, 240, 190, 316)) & ~comp_mask(comp_at(118, 294, 135, 311)) & ~comp_mask(comp_at(138, 255, 154, 270))
L['bud-3'] = comp_mask(comp_at(138, 255, 154, 270))
L['bud-4'] = comp_mask(comp_at(118, 294, 135, 311))
L['tag'] = comp_mask(comp_at(315, 286, 435, 316))
used = np.zeros((H, W), bool)
for m in L.values(): used |= m
L['letters'] = vis & ~used
# Small stray bits left for the lettering but touching another layer (bud halos, sprig tips) join that layer.
ll, lsz = blobs(L['letters'])
for k, s in lsz.items():
    if s >= 80: continue
    m = ll == k
    near = [n for n in L if n != 'letters' and (dilate(L[n], 5) & m).any()]
    if near:
        L[near[0]] |= m; L['letters'] &= ~m
        ys_, xs_ = np.nonzero(m); print('stray', s, 'px at', int(xs_.mean()), int(ys_.mean()), '->', near[0])
for k, m in L.items():
    print(f'{k:15s} px {int(m.sum())}')

# --- per-layer RGBA: opaque interior, exact over paper
def layer_rgba(mask, extra_fill=None, solid_with=None, opaque=None):
    """Coverage = alpha relative to the local solid level; colour solved so that over paper it equals the logo."""
    a = np.where(mask, al, 0.0)
    pad = np.pad(a, 2)
    local = np.max([pad[2 + dy:H + 2 + dy, 2 + dx:W + 2 + dx] for dy in range(-2, 3) for dx in range(-2, 3)], axis=0)
    cov = np.where(local > 0, np.clip(a / np.maximum(local, 1e-6), 0, 1), 0)
    interior = mask & ~dilate(~(mask | (solid_with if solid_with is not None else mask)), 1)
    cov = np.where(interior, 1.0, cov)
    if opaque is not None: cov = np.where(opaque & mask, 1.0, cov)  # covers the rebuilt grip exactly like the logo
    target = on_paper  # what the logo looks like on the page
    rgb = np.where(cov[..., None] > 0, (target - PAPER * (1 - cov[..., None])) / np.maximum(cov[..., None], 1e-6), 0)
    if extra_fill is not None:
        f = extra_fill & mask
        rgb[f] = np.where(cov[f][..., None] >= 1, rgb[f], grip_rgb)
        cov = np.where(f, np.maximum(cov, cover), cov)
        rgb[f] = grip_rgb
    rgba = np.dstack([np.clip(rgb, 0, 255), np.clip(cov * 255, 0, 255)]).astype(np.uint8)
    return rgba

pieces = {}
for k, m in L.items():
    rgba = layer_rgba(m, fill if k == 'whisk' else None, (grip | fill) if k == 'bouquet-top' else None, fill if k == 'bouquet-top' else None)
    ys, xs = np.nonzero(rgba[:, :, 3])
    x0, y0, x1, y1 = max(xs.min() - 1, 0), max(ys.min() - 1, 0), min(xs.max() + 2, W), min(ys.max() + 2, H)
    pieces[k] = (x0, y0, x1 - x0, y1 - y0, rgba[y0:y1, x0:x1])

# --- shelf pack with 2px gutters
order = sorted(pieces, key=lambda k: -pieces[k][3])
AW = 512; x = y = shelf = 0; place = {}
for k in order:
    w, h = pieces[k][2], pieces[k][3]
    if x + w + 2 > AW: x = 0; y += shelf + 2; shelf = 0
    place[k] = (x, y); x += w + 2; shelf = max(shelf, h)
AH = y + shelf
atlas = np.zeros((AH, AW, 4), np.uint8)
for k, (lx, ly, w, h, px) in pieces.items():
    ax, ay = place[k]; atlas[ay:ay + h, ax:ax + w] = px
Image.fromarray(atlas).save(out_img, 'WEBP', quality=92, alpha_quality=100, method=6)
Image.fromarray(atlas).save(out_img.replace('.webp', '-lossless.webp'), 'WEBP', lossless=True, method=6)
meta = {'canvas': [W, H], 'atlas': [AW, int(AH)], 'layers': {k: {'x': int(v[0]), 'y': int(v[1]), 'w': int(v[2]), 'h': int(v[3]),
        'ax': int(place[k][0]), 'ay': int(place[k][1])} for k, v in pieces.items()}}
json.dump(meta, open(out_json, 'w'), indent=1)

# --- preview: layers re-stacked over paper vs the logo over paper
canvas = np.tile(PAPER, (H, W, 1))
for k in ['whisk', 'bouquet-top', 'bud-1', 'bud-2', 'letters', 'bouquet-bottom', 'bud-3', 'bud-4', 'tag']:
    lx, ly, w, h, px = pieces[k]
    a = px[:, :, 3:] / 255
    canvas[ly:ly + h, lx:lx + w] = px[:, :, :3] * a + canvas[ly:ly + h, lx:lx + w] * (1 - a)
diff = np.abs(canvas - on_paper).max(axis=2)
print('max diff', round(diff.max(), 1), 'mean', round(diff.mean(), 3), 'px>6:', int((diff > 6).sum()))
whisk_only = np.tile(PAPER, (H, W, 1)); lx, ly, w, h, px = pieces['whisk']; a = px[:, :, 3:] / 255
whisk_only[ly:ly + h, lx:lx + w] = px[:, :, :3] * a + whisk_only[ly:ly + h, lx:lx + w] * (1 - a)
prev = np.concatenate([on_paper, canvas, np.tile((diff * 20).clip(0, 255)[..., None], 3), whisk_only], axis=1)
Image.fromarray(prev.astype(np.uint8)).save(out_prev)
print(json.dumps(meta['atlas']), {k: v for k, v in meta['layers'].items()})
