"""The tools of the sound workshop: load, bend, filter, layer, echo and level recordings. Everything is a mono or stereo float array at 48 kHz."""
import functools, glob, os, subprocess
import numpy as np
from scipy import signal

SR = 48000
SOURCES = os.environ.get('SOUND_SOURCES', '')
rng = np.random.default_rng(64)
n_ = lambda s: int(round(s * SR))


@functools.lru_cache(None)
def _load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


KITS = {'g': 'x-game*/package/public/sounds', 'b': 'x-sfxbrew*/package/samples', 'k': 'x-fast*/package/sounds'}
def load(name):
    """`g:opengameart/horse-1`, `b:gong-1` or `k:whoosh-slow-hard`: which collection, and which file."""
    kit, file = name.split(':')
    base = glob.glob(os.path.join(SOURCES, KITS[kit]))[0]
    hit = glob.glob(f'{base}/{file}.*') or glob.glob(f'{base}/**/{file}.*', recursive=True)
    return _load(sorted(hit)[0]).copy()


def cut(x, a, b=None): return x[n_(a):None if b is None else n_(b)].copy()
def slot(name, k, long): return trim(cut(load(name), k * long, (k + 1) * long))
def trim(x, floor=0.004):
    """From the first moment that can be heard to the last."""
    hot = np.flatnonzero(np.abs(x) > floor * max(1e-9, np.abs(x).max()) * 5)
    return x if not len(hot) else x[max(0, hot[0] - 48):min(len(x), hot[-1] + n_(0.03))]
def fade(x, a=0.002, b=0.03):
    x = x.copy(); a, b = min(n_(a), len(x) // 2), min(n_(b), len(x) // 2)
    if a: x[:a] *= (np.linspace(0, 1, a)[:, None] if x.ndim > 1 else np.linspace(0, 1, a)) ** 1.5
    if b: x[-b:] *= (np.linspace(1, 0, b)[:, None] if x.ndim > 1 else np.linspace(1, 0, b)) ** 1.5
    return x
def rate(x, r0, r1=None, bend=1.0):
    """Plays faster and higher, or slower and lower. With two rates it glides from one to the other."""
    r1 = r0 if r1 is None else r1
    if r0 > 1.05: x = lp(x, min(23000, 23000 / r0))
    steps = int(len(x) / ((r0 + r1) / 2)); u = np.linspace(0, 1, max(8, steps)) ** bend
    at = np.cumsum(r0 + (r1 - r0) * u)
    return np.interp(at[at < len(x) - 1], np.arange(len(x)), x)
def _sos(x, kind, f, order=2): return signal.sosfilt(signal.butter(order, np.clip(np.array(f) / (SR / 2), 1e-4, 0.999), kind, output='sos'), x, axis=0)
def lp(x, f, o=2): return _sos(x, 'low', f, o)
def hp(x, f, o=2): return _sos(x, 'high', f, o)
def bp(x, a, b, o=2): return _sos(x, 'band', [a, b], o)
def sweep(x, f0, f1, q=1.2, bend=1.0):
    """A band of the sound whose middle moves from one pitch to another."""
    low = band = 0.0; f = f0 * (f1 / f0) ** (np.linspace(0, 1, len(x)) ** bend)
    out = []
    for v, g in zip(x.tolist(), (2 * np.sin(np.pi * np.minimum(f, SR / 7) / SR)).tolist()):
        low += g * band; band += g * (v - low - band / q); out.append(band)
    return np.array(out)
def noise(s, color=0.0):
    """Air. `color` 0 is white, 1 pink, 2 brown."""
    n = n_(s); f = np.fft.rfft(rng.standard_normal(n)); k = np.arange(len(f)); k[0] = 1
    x = np.fft.irfft(f / k ** (color / 2), n); return x / np.abs(x).max()
def env(s, points):
    """Loudness by straight lines through [seconds, level]."""
    t = np.arange(n_(s)) / SR; p = np.array(points, float); return np.interp(t, p[:, 0], p[:, 1])
def swell(x, rise, power=2.0, fall=2.0):
    """Rises until `rise` (a share of the whole) and sinks again."""
    u = np.linspace(0, 1, len(x)); return x * np.where(u < rise, (u / rise) ** power, ((1 - u) / (1 - rise)) ** fall)
def decay(x, s): return x * np.exp(-np.arange(len(x)) / SR / s)
def tone(s, f0, f1=None, shape='sine', bend=1.0, wobble=0.0, speed=5.0):
    t = np.arange(n_(s)) / SR; f1 = f0 if f1 is None else f1; f = f0 * (f1 / f0) ** ((t / s) ** bend) * (1 + wobble * np.sin(2 * np.pi * speed * t))
    p = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(p) if shape == 'sine' else signal.sawtooth(p) if shape == 'saw' else signal.sawtooth(p, 0.5)
def bell(s, f, parts=((1, 1, 1), (2.76, .5, .55), (5.4, .25, .3), (8.93, .12, .18)), ring=0.6):
    """Something struck that rings: [pitch, loudness, length] of each part."""
    t = np.arange(n_(s)) / SR; return sum(v * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / (ring * l)) for k, v, l in parts if f * k < 20000)
GLASS = ((1, 1, 1), (2.32, .55, .7), (4.25, .35, .45), (6.63, .2, .3), (9.38, .1, .2))
BRONZE = ((0.5, .5, 1.4), (1, 1, 1), (1.19, .55, .8), (1.5, .4, .7), (2, .5, .6), (2.74, .3, .4), (3.76, .2, .3))
def drop(s, f0, f1, hold=0.35): return decay(tone(s, f0, f1, bend=0.5), hold)
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def tremble(x, speed, deep, jitter=0.0):
    t = np.arange(len(x)) / SR; w = speed * t + (np.cumsum(noise(len(x) / SR, 2)[:len(x)]) / SR * jitter if jitter else 0)
    return x * (1 - deep + deep * (0.5 + 0.5 * np.sin(2 * np.pi * w)))
def norm(x, peak=1.0): return x * peak / max(1e-9, np.abs(x).max())
def db(v): return 10 ** (v / 20)

def lay(*parts, long=None, wide=False):
    """Puts sounds over each other: (sound, second, decibels[, side from -1 to 1]). Each is first brought to a peak of 1."""
    long = long or max(p[1] + len(p[0]) / SR for p in parts); out = np.zeros((n_(long) + 1, 2))
    for p in parts:
        x, at, g = p[:3]; side = p[3] if len(p) > 3 else 0.0; i = n_(at); x = norm(x) * db(g)
        # A recording that was cut while it still rang dies away instead of stopping.
        if len(x) > 4800 and np.abs(x[-480:]).max() > 0.01 * db(g): x = fade(x, 0, min(1.2, len(x) / SR * 0.45))
        x = x[:max(0, len(out) - i)]
        if x.ndim == 1: a = (side + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 2 ** 0.5
        out[i:i + len(x)] += x
    return out if wide else out.mean(1)

_rooms = {}
def room(x, size=1.6, wet=-14, dark=5000, early=0.012, tail=None, wide=None):
    """A space round the sound: how many seconds it rings, how loud (decibels under the sound), how dull."""
    key = (size, dark, early)
    if key not in _rooms:
        n = n_(size); t = np.arange(n) / SR
        ir = np.stack([lp(rng.standard_normal(n), dark) * np.exp(-6.9 * t / size) for _ in 'lr'], 1)
        ir[:n_(early)] *= 0.15
        for k in range(7):
            i = n_(early + 0.011 * k ** 1.35 + 0.004 * rng.random()); ir[i, k % 2] += 5 * 0.72 ** k
        _rooms[key] = ir / np.sqrt((ir ** 2).sum(0)).mean()
    ir = _rooms[key]; two = x if x.ndim > 1 else np.stack([x, x], 1)
    long = len(two) + n_(size if tail is None else tail); dry = np.zeros((long, 2)); dry[:len(two)] = two
    w = np.stack([signal.fftconvolve(two[:, c], ir[:, c])[:long] for c in (0, 1)], 1); w = np.pad(w, ((0, long - len(w)), (0, 0)))
    w *= np.sqrt((two ** 2).mean() / max(1e-12, (w[:len(two)] ** 2).mean()))
    y = dry + w * db(wet + 3)
    return y if (wide if wide is not None else x.ndim > 1) else y.mean(1)

# ---- how loud it is to an ear (ITU-R BS.1770)
_A = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, 0.73248077421585], [1, -2, 1, 1, -1.99004745483398, 0.99007225036621]])
def loudness(x, gated=False):
    """The loudest 0.4 seconds, or with `gated` the whole of a long sound."""
    y = signal.sosfilt(_A, x if x.ndim > 1 else x[:, None], axis=0); p = (y ** 2).sum(1) if x.ndim > 1 else (y[:, 0] ** 2) * 2; w = n_(0.4)
    if len(p) < w: p = np.pad(p, (0, w - len(p)))
    c = np.concatenate([[0], np.cumsum(p)]); m = ((c[w:] - c[:-w]) / w)[::4800]
    if gated: m = m[m > 1e-7]; m = np.array([m[m > m.mean() / 10].mean()]) if len(m) else np.array([1e-9])
    return -0.691 + 10 * np.log10(max(1e-9, m.max()))
def level(x, lufs, gated=False, ceiling=-1.2):
    x = x * db(lufs - loudness(x, gated)); top = db(ceiling); over = np.abs(x).max()
    if over > top:  # rounds off only the tips that stand too high
        knee = top * 0.6; a = np.abs(x); x = np.where(a > knee, np.sign(x) * (knee + (top - knee) * np.tanh((a - knee) / (top - knee))), x)
    return x
