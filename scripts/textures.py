"""Carves the relief textures in public/textures: stone, frieze, gold and rock.

    pip install numpy scipy pillow
    python3 scripts/textures.py public/textures

Every picture tiles. Red and green hold the slope of the surface and blue its tone, so the
game gets depth and colour from one sample.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'public/textures')
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(64)
wrap = dict(mode='wrap')
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
norm = lambda a: (a - a.min()) / (a.max() - a.min())


def cloudy(h, w, power=1.8, low=1, sx=1.0, sy=1.0):
    """Tiling noise whose strength falls with frequency. sx and sy stretch it."""
    fy, fx = np.fft.fftfreq(h)[:, None] * h * sy, np.fft.rfftfreq(w)[None] * w * sx
    f = np.hypot(fx, fy)
    spec = np.fft.rfft2(rng.standard_normal((h, w))) * np.where(f < low, 0, 1 / np.maximum(f, 1e-6) ** power)
    n = np.fft.irfft2(spec, s=(h, w))
    return n / n.std()


def cells(h, w, count, bend=0):
    """Distance to the nearest cell border, and a random value for each cell."""
    p = rng.random((count, 2)) * [h, w]
    tiled = np.concatenate([p + [i * h, j * w] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:h, 0:w].astype(float)
    if bend:
        y += cloudy(h, w, 1.7, 2) * bend; x += cloudy(h, w, 1.7, 2) * bend
    d, i = cKDTree(tiled).query(np.stack([y.ravel(), x.ravel()], 1), k=2, workers=-1)
    return (d[:, 1] - d[:, 0]).reshape(h, w), (i[:, 0] % count).reshape(h, w), p


def save(name, height, tone, depth, quality=88):
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth
    gy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * depth  # picture rows run down, texture rows run up
    squash = lambda g: 127.5 - 127 * g / np.sqrt(1 + g * g)
    img = np.stack([squash(gx), squash(gy), np.clip(tone, 0, 1) * 255], -1).astype(np.uint8)
    Image.fromarray(img).save(OUT / f'{name}.webp', quality=quality, method=6)
    print(name, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


def stone(n=1024, rows=12, per=6):
    """Marble blocks with worn joints, chipped corners, veins and hairline cracks."""
    y, x = np.mgrid[0:n, 0:n].astype(float)
    wob = cloudy(n, n, 1.6, 4) * 1.1
    v = (y + wob) / n * rows; row = np.floor(v).astype(int) % rows
    u = (x + np.roll(wob, 300, 1)) / n * per + (row % 2) * 0.5; col = np.floor(u).astype(int) % per
    bh, bw = n / rows, n / per
    edge = np.minimum(np.minimum(u % 1, 1 - u % 1) * bw, np.minimum(v % 1, 1 - v % 1) * bh)
    chip = step(0.9, 2.2, cloudy(n, n, 1.5, 10)) * 9
    worn = step(0, 1, (edge - chip * step(16, 2, edge)) / 8)
    grain, fine = cloudy(n, n, 1.35, 3), cloudy(n, n, 0.75, 40)
    vein = np.exp(-np.abs(cloudy(n, n, 1.9, 2)) / 0.035) * step(-0.4, 1, cloudy(n, n, 1.8, 2))
    crack = np.exp(-cells(n, n, 26, 26)[0] / 1.7) * step(0.35, 1.0, cloudy(n, n, 1.9, 1))
    pits = step(1.7, 2.6, cloudy(n, n, 0.9, 30))
    h = worn * 5 + grain * 0.75 * worn + fine * 0.28 - crack * 3.2 - pits * 1.6
    block = rng.random((rows, per))[row, col]
    tone = 0.63 + 0.13 * (block - 0.5) + 0.035 * grain + 0.018 * fine - (1 - worn) * 0.26 - crack * 0.24 - pits * 0.1 - vein * 0.13
    save('stone', h, tone, 0.34, 84)


def frieze(h=256, w=1024):
    """A band of beads over eggs and darts over a row of open palmettes, broken by age."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    dome = lambda d: np.sqrt(np.clip(1 - d * d, 0, 1))
    z = np.zeros((h, w))
    z += 7 * (step(0, 6, y) * step(24, 17, y)) + 7 * (step(100, 106, y) * step(124, 118, y)) + 8 * step(232, 240, y)
    # Beads: one long, two short.
    c = w / 8; q = (x % c) - c / 2
    z = np.maximum(z, 9 * dome(np.hypot(q / 30, (y - 62) / 27)))
    for s in (-1, 1):
        z = np.maximum(z, 8 * dome(np.abs((q - s * 46) / 11) + np.abs((y - 62) / 34) * 0.8))
    # Palmettes: an arch, a pointed bud inside, and a stem between neighbours.
    r = np.hypot(q / 1.12, (y - 192) * np.where(y < 192, 0.95, 1.15))
    z = np.maximum(z, 10 * dome((r - 45) / 9))
    z = np.maximum(z, 9 * dome(np.hypot(q / (17 * step(140, 205, y) + 2), (y - 194) / 36)))
    k = (x + c / 2) % c - c / 2
    z = np.maximum(z, 9 * dome(np.hypot(k / (5 + 8 * step(160, 226, y)), (y - 190) / 50)))
    for s in (-1, 1):
        z = np.maximum(z, 8 * dome(np.hypot((k - s * 17) / 7, (y - 212) / 13)))
    z = nd.gaussian_filter(z, 1.1, **wrap)
    age = cloudy(h, w, 1.6, 3)
    z = z * (1 - 0.75 * step(0.8, 1.7, age)) + cloudy(h, w, 1.2, 4) * 0.5 + cloudy(h, w, 0.8, 50) * 0.22
    low = nd.gaussian_filter(z, 9, **wrap)
    tone = 0.66 + np.clip(z - low, -4, 4) * 0.052 + 0.02 * age - 0.20 * step(3, 0, z)
    save('frieze', z, tone, 0.42, 86)


def gold(n=1024):
    """Engraved scrollwork on a hammered ground with a brushed finish."""
    big = np.zeros((n, n))
    def stroke(points, widths, high):
        """A raised line, domed across its width, drawn on every neighbouring tile."""
        nonlocal big
        for k, inner in enumerate(np.linspace(1, 0.15, 6)):
            im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
            for (px, py), w in zip(points, widths):
                r = max(0.6, w * inner)
                for ox in (-n, 0, n):
                    for oy in (-n, 0, n):
                        if -r < px + ox < n + r and -r < py + oy < n + r: d.ellipse([px + ox - r, py + oy - r, px + ox + r, py + oy + r], fill=255)
            big = np.maximum(big, np.asarray(im) / 255 * high * np.sqrt(1 - inner ** 2 * 0.97))
    def spiral(cx, cy, r, a0, turns, side, w, tail=None):
        t = np.linspace(0, 1, 260); a = a0 + side * t * turns * 2 * np.pi; rr = r * (1 - t) ** 0.8 + 5
        p = [(cx + np.cos(b) * q, cy + np.sin(b) * q) for b, q in zip(a, rr)]
        stroke(p, w * (1 - 0.62 * t), 9); stroke([p[-1]], [w * 1.05], 11)
        # Leaves curl off the outside of the scroll.
        for i in range(8, 170, 23):
            x, y = p[i]; b = a[i] + side * 0.55; L = r * 0.62 * (1 - i / 260)
            s = np.linspace(0, 1, 26); bb = b + side * s * 0.9
            stroke([(x + np.cos(c) * L * k, y + np.sin(c) * L * k) for c, k in zip(bb, s)], 9.5 * np.sin(np.pi * (0.15 + 0.85 * s)) * (r / 110) + 1, 8)
    for ox, oy in ((0, 0), (n // 2, n // 2), (n // 2, 0), (0, n // 2)):
        cx, cy = n // 4 + ox, n // 4 + oy
        t = np.linspace(0, 2 * np.pi, 400)
        for k, w in ((1, 6), (0.72, 3.2)):
            stroke([(cx + np.sin(a) * 62 * k * (0.55 - 0.45 * np.cos(a)), cy - np.cos(a) * 104 * k + 10) for a in t], np.full(400, w), 10)
        for s in np.linspace(-1, 1, 5):
            stroke([(cx + s * 28 * np.sin(np.pi * q), cy - 58 + 130 * q) for q in np.linspace(0, 1, 90)], np.full(90, 2.8), 7)
        for m in (-1, 1):
            spiral(cx + m * 150, cy - 34, 88, np.pi / 2, 1.55, -m, 12)
            spiral(cx + m * 116, cy + 128, 58, -np.pi / 2, 1.4, m, 9)
            spiral(cx + m * 62, cy - 158, 44, np.pi / 2, 1.35, m, 7.5)
            stroke([(cx + m * (10 + 205 * q), cy + 118 + 88 * np.sin(q * 2.7)) for q in np.linspace(0, 1, 160)], 7 * (1 - 0.6 * np.linspace(0, 1, 160)), 7)
    relief = nd.gaussian_filter(big, 1.0, **wrap)
    ground = step(1.2, 0, relief)
    hammer = np.clip(cells(n, n, 5200)[0] / 9, 0, 1)
    brush = cloudy(n, n, 0.7, 6, sx=0.05, sy=1.0)
    h = relief + ground * hammer * 1.5 + brush * 0.13
    hollow = nd.gaussian_filter(relief, 8, **wrap) - relief
    tone = 0.74 + 0.022 * brush - np.clip(hollow, 0, 5) * 0.07 + np.clip(-hollow, 0, 5) * 0.045 - ground * 0.10
    save('gold', h, tone, 0.36, 84)


def rock(n=1024):
    """Beds of broken rock. The deepest cracks fall below 0.2 in blue, which is where the magic shows."""
    y, x = np.mgrid[0:n, 0:n].astype(float)
    bend = cloudy(n, n, 2.0, 1) * 16
    beds = np.zeros((n, n))
    for k, a in ((9, 3.2), (23, 1.5), (52, 0.6)):
        p = ((y + bend) / n * k) % 1
        beds += a * (step(0, 0.75, p) * step(1, 0.86, p))
    d1, i1, p1 = cells(n, n, 90, 7); d2, i2, _ = cells(n, n, 620, 3)
    tilt = lambda i, m: (rng.random(m)[i] - 0.5)
    chunk = step(0, 13, d1) * 6 + tilt(i1, 90) * 9 + step(0, 5, d2) * 2.0 + tilt(i2, 620) * 3.2
    grain, fine = cloudy(n, n, 1.3, 3), cloudy(n, n, 0.8, 40)
    d3 = cells(n, n, 8, 0)[0]
    d3 = nd.map_coordinates(d3, [(y + nd.gaussian_filter(cloudy(n, n, 1.9, 2), 3, **wrap) * 26) % n, (x + nd.gaussian_filter(cloudy(n, n, 1.9, 2), 3, **wrap) * 26) % n], order=1, mode='grid-wrap')
    split = np.exp(-(d3 / (5.5 + 3 * np.clip(cloudy(n, n, 1.8, 2), -1, 2))) ** 2) * step(-1.0, 0.1, cloudy(n, n, 2.0, 1))
    h = nd.gaussian_filter(chunk + beds, 0.8, **wrap) + grain * 0.7 + fine * 0.3 - split * 9
    tone = 0.60 + tilt(i1, 90) * 0.16 + tilt(i2, 620) * 0.09 + 0.04 * grain + 0.02 * fine + (beds - beds.mean()) * 0.030 - step(9, 0, d1) * 0.13 - step(4, 0, d2) * 0.05
    save('rock', h, np.where(split > 0.02, np.clip(tone, 0.3, 1) * (1 - split), np.clip(tone, 0.3, 1)), 0.26, 86)


for make in (stone, frieze, gold, rock): make()
