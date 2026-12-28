"""How loud a sound is at its loudest moment (ITU-R BS.1770, 0.4 s), as the mean of its takes."""
import subprocess, numpy as np
from scipy.signal import lfilter

def loudest(files):
    out = []
    for f in files:
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2)
        x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], np.vstack([x, np.zeros((19200, 2))]), axis=0)
        e = np.cumsum((lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], x, axis=0) ** 2).sum(1))
        out.append(-0.691 + 10 * np.log10(max((e[19200:] - e[:-19200]).max() / 19200, 1e-9)))
    return round(float(np.mean(out)), 1)
