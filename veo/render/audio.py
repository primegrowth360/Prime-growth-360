# Usage: python3 audio.py landings.json out.wav
import json, sys, wave
import numpy as np

SR = 44100; DUR = 11.5; N = int(SR * DUR)
rng = np.random.default_rng(3)
mix = np.zeros((N, 2))
t = np.arange(N) / SR

def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if i >= N: return
    s = sig[: j - i] * gain
    mix[i:j, 0] += s * (1 - pan) ; mix[i:j, 1] += s * (1 + pan)

def env(n, a=0.005, d=0.2):
    x = np.arange(n) / SR
    return np.minimum(1, x / a) * np.exp(-x / d)

def lowpass(x, k):
    return np.convolve(x, np.ones(k) / k, mode='same')

BPM = 92; beat = 60 / BPM
# chord pad: Fmaj7, Em7, Dm7, Cmaj7 (2 beats... 1 bar each)
chords = [[174.6, 220.0, 261.6, 329.6], [164.8, 196.0, 246.9, 293.7],
          [146.8, 174.6, 220.0, 261.6], [130.8, 164.8, 196.0, 246.9]]
bar = beat * 4; n_bar = int(bar * SR)
for b in range(int(DUR / bar) + 1):
    notes = chords[b % 4]; x = np.arange(n_bar) / SR
    pad = sum(np.sin(2 * np.pi * f * x + np.sin(2 * np.pi * 0.3 * x)) + 0.3 * np.sin(4 * np.pi * f * x) for f in notes)
    pad *= np.minimum(1, x / 0.25) * np.minimum(1, (bar - x) / 0.3)
    add(pad, b * bar, 0.035)
    # bass
    xb = np.arange(int(beat * 2 * SR)) / SR
    bass = np.sin(2 * np.pi * notes[0] / 2 * xb) * env(len(xb), 0.01, 0.5)
    add(bass, b * bar, 0.18); add(bass, b * bar + beat * 2.5, 0.12)

# drums
k_n = int(0.35 * SR); kx = np.arange(k_n) / SR
kick = np.sin(2 * np.pi * (45 + 90 * np.exp(-kx * 30)) * kx) * env(k_n, 0.002, 0.12)
snare = lowpass(rng.standard_normal(int(0.25 * SR)), 6) * env(int(0.25 * SR), 0.002, 0.07)
hat = (rng.standard_normal(int(0.06 * SR)) - lowpass(rng.standard_normal(int(0.06 * SR)), 3)) * env(int(0.06 * SR), 0.001, 0.015)
start = 0.4
for i in range(int((DUR - start) / beat) + 1):
    at = start + i * beat
    if i % 4 in (0, 2): add(kick, at, 0.5)
    if i % 4 in (1, 3): add(snare, at, 0.14)
    add(hat, at, 0.05, 0.3); add(hat, at + beat / 2 + 0.02, 0.035, -0.3)

# ticks for each landing (satisfying sorting)
tick_n = int(0.04 * SR); tx = np.arange(tick_n) / SR
for k, at in enumerate(sorted(json.load(open(sys.argv[1])))):
    f = 1800 + rng.random() * 1400
    tick = np.sin(2 * np.pi * f * tx) * env(tick_n, 0.0005, 0.008)
    add(tick, at, 0.06, rng.uniform(-0.6, 0.6))

# trackpad click before sorting, whooshes on cuts, final ding
click = np.sin(2 * np.pi * 3500 * tx) * env(tick_n, 0.0003, 0.004) + rng.standard_normal(tick_n) * env(tick_n, 0.0003, 0.003) * 0.5
add(click, 2.95, 0.5)
w_n = int(0.5 * SR); wx = np.arange(w_n) / SR
for cut in (3.0, 6.5, 9.0):
    wh = lowpass(rng.standard_normal(w_n), 18) * np.sin(np.pi * wx / 0.5) ** 2
    add(wh, cut - 0.25, 0.35)
d_n = int(1.2 * SR); dx = np.arange(d_n) / SR
ding = (np.sin(2 * np.pi * 1318.5 * dx) + 0.5 * np.sin(2 * np.pi * 1975.5 * dx)) * env(d_n, 0.002, 0.35)
add(ding, 10.95, 0.22)

# fades + normalize
fade = np.minimum(1, np.minimum(t / 0.3, (DUR - t) / 0.6))[:, None]
mix *= fade; mix = np.tanh(mix * 1.4); mix /= np.abs(mix).max() / 0.89
pcm = (mix * 32767).astype('<i2')
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
