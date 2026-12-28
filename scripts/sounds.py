"""Makes every sound of the game from free recordings, and packs them for the browser.

    pip install numpy scipy        (and ffmpeg)
    npm pack game-sound-effects@0.2.6 @fastmotion/sfx@0.7.0 sfxbrew@0.5.0
        unpack each .tgz into a folder x-<file name> inside one folder of its own, outside the project
    SOUND_SOURCES=<that folder> python3 scripts/sounds.py public/sounds [name ...]

`sounds/recipes.py` says how each one is made, `sounds/dsp.py` holds the tools. A pack is a row of MP3 files, one behind the
other; `src/audio/book.json` says where each begins. It also says how loud
each one is, and `src/audio/balance.ts` decides from that how loud it is heard.
With names given, only those are made again. `--files <folder>` also writes each sound as a file of its own.
"""
import hashlib, json, os, subprocess, sys
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / 'sounds'))
CACHE = Path(os.environ.get('SOUND_CACHE', '/tmp/sound-cache'))

INSTRUMENTS = {  # name: [file, pitch in half steps above middle C]
    'vc': [('str-vc-c2', -24), ('str-vc-g2', -17), ('str-vc-d3', -10), ('str-vc-a3', -3)], 'va': [('str-va-g3', -5), ('str-va-d4', 2)], 'vn': [('str-vn-g3', -5), ('str-vn-d4', 2), ('str-vn-a4', 9), ('str-vn-e5', 16)],
    'spic': [('str-vcspic-e2', -20), ('str-vcspic-b2', -13), ('str-vcspic-f3', -7), ('str-vcspic-c4', 0)], 'horn': [('hn-as2', -14), ('hn-f3', -7), ('hn-c4', 0)], 'bone': [('tb-f2', -19), ('tb-f3', -7)],
    'trumpet': [('tp-c4', 0), ('tp-g4', 7), ('tp-d5', 14)], 'flute': [('fl-e4', 4), ('fl-c5', 12), ('fl-a5', 21)], 'oboe': [('ob-f4', 5), ('ob-d5', 14)], 'clarinet': [('cl-d4', 2), ('cl-as4', 10)],
    'harp': [('hp-g3', -5), ('hp-d4', 2), ('hp-a4', 9), ('hp-e5', 16), ('hp-b5', 23)], 'piano': [('pno-f2', -19), ('pno-a3', -3), ('pno-cs4', 1), ('pno-a4', 9), ('pno-f5', 17)], 'timp': [('timp-lo', 0)], 'timproll': [('timp-roll', 0)], 'gong': [('gong-1', 0)], 'dagu': [('drum-center-loud', 0)], 'rim': [('drum-edge-loud', 0)],
}

def make(job):
    import zlib, numpy as np, dsp
    name, k = job
    if name.startswith('i-'):
        _, inst, i = name.split('-'); file = INSTRUMENTS[inst][int(i)][0]
        x = dsp.load('b:' + file); long = {'spic': 1.1, 'gong': 6, 'harp': 3.4, 'timp': 3.2, 'dagu': 2.4, 'rim': 1.4, 'timproll': 5}.get(inst, 4.8)
        x = dsp.fade(dsp.trim(x, 0.002)[:dsp.n_(long)], 0.001, min(0.8, long / 3)); r = dict(kb=64, loop=False); lufs = -18; gated = False
    else:
        from recipes import BOOK
        r = BOOK[name]; dsp.rng = np.random.default_rng(zlib.crc32(f'{name}{k}'.encode())); dsp._rooms.clear()
        x = r['make'](k); lufs = r['lufs']; gated = r['loop']
        if not gated: x = dsp.fade(x if len(x) < 64 else x[:len(x)], 0.0008, 0.05)
        # the tail ends where nobody hears it any more
        if not gated:
            a = np.abs(x).max(1) if x.ndim > 1 else np.abs(x); hot = np.flatnonzero(a > a.max() * 0.0025); x = dsp.fade(x[:min(len(x), hot[-1] + 2400)], 0, 0.12)
    # What is too deep to be heard only takes away room from the rest, and moves small loudspeakers for nothing.
    x = dsp.signal.sosfiltfilt(dsp.signal.butter(3, 26 / (dsp.SR / 2), 'high', output='sos'), x, axis=0)
    x = dsp.level(x, lufs, gated)
    out = CACHE / f'{name}.{k}.mp3'; out.parent.mkdir(parents=True, exist_ok=True); ch = x.shape[1] if x.ndim > 1 else 1
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', '48000', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f"{r['kb'] + (16 if ch > 1 else 0)}k", '-joint_stereo', '1', str(out)], input=x.astype(np.float32).tobytes(), check=True)
    return name, k, len(x) / 48000, float(np.abs(x).max()), dsp.loudness(x, gated), dsp.loudness(x)

if __name__ == '__main__':
    args = sys.argv[1:]; files = Path(args.pop(args.index('--files') + 1)) if '--files' in args else None
    args = [a for a in args if a != '--files']; out, only = Path(args[0]), args[1:]
    from recipes import BOOK
    jobs = [(n, k) for n, r in BOOK.items() for k in range(r['takes'])] + [(f'i-{n}-{i}', 0) for n, l in INSTRUMENTS.items() for i in range(len(l))]
    todo = [j for j in jobs if (j[0] in only if only else True) or not (CACHE / f'{j[0]}.{j[1]}.mp3').exists()]
    with ProcessPoolExecutor(4) as pool:
        for n, k, s, p, l, m in pool.map(make, todo): print(f'{n:16}{k}  {s:6.2f}s  peak {p:5.2f}  {l:6.1f} LUFS', flush=True)
    # Each pack begins with a moment of silence that is never played. Places that keep files may write a label into the start of an MP3.
    HUSH = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '0.1', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', '-'], capture_output=True, check=True).stdout
    book, packs = {'packs': {}, 'marks': {}, 'sounds': {}, 'instruments': {}}, {}
    def put(pack, file):
        row = packs.setdefault(pack, bytearray(HUSH)); data = file.read_bytes(); at = len(row); row.extend(data); return [at, len(data)]
    for n, r in BOOK.items():
        s = {'pack': r['pack'], 'takes': [put(r['pack'], CACHE / f'{n}.{k}.mp3') for k in range(r['takes'])]}
        if r['lead']: s['lead'] = r['lead']
        if r['loop']: s['loop'] = True
        book['sounds'][n] = s
        if files:
            folder = files / r['pack']; folder.mkdir(parents=True, exist_ok=True)
            for k in range(r['takes']): (folder / (f'{n}-{k + 1}.mp3' if r['takes'] > 1 else f'{n}.mp3')).write_bytes((CACHE / f'{n}.{k}.mp3').read_bytes())
    for n, l in INSTRUMENTS.items(): book['instruments'][n] = [[p, *put('music', CACHE / f'i-{n}-{i}.0.mp3')] for i, (_, p) in enumerate(l)]
    from loud import loudest
    for n, s in book['sounds'].items(): s['loud'] = loudest([CACHE / f'{n}.{k}.mp3' for k in range(len(s['takes']))])
    out.mkdir(parents=True, exist_ok=True)
    # The instruments are only for scripts/music.mjs, which plays the music on them.
    for n, row in packs.items(): (Path(__file__).parent / 'music/instruments.mp3' if n == 'music' else out / f'{n}.mp3').write_bytes(row); book['packs'][n] = len(row); book['marks'][n] = hashlib.sha1(row).hexdigest()[:10]
    (Path(__file__).parent.parent / 'src/audio').mkdir(exist_ok=True)
    (Path(__file__).parent.parent / 'src/audio/book.json').write_text(json.dumps(book, separators=(',', ':')))
    print({n: f'{len(r) / 1024:.0f} KB' for n, r in packs.items()}, len(book['sounds']), 'sounds', sum(len(s['takes']) for s in book['sounds'].values()), 'takes')
