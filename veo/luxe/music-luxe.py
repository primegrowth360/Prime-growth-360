# Dark luxury minimal electronic, 120 BPM (1 beat = 1 shot = 0.5 s), 10 s, with picture-synced SFX.
# Usage: python3 music-luxe.py out.wav
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

import os
SR = 44100; B = 0.5; DUR = float(os.environ.get('DUR', '10')); N = int(DUR * SR) + SR
rng = np.random.default_rng(5)
bus = {k: np.zeros((N, 2)) for k in ('mus', 'drm', 'sfx', 'verb')}

def add(name, sig, at, g=1.0, pan=0.0, verb=0.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if i >= N or j <= i: return
    s = sig[:j - i] * g; st = np.stack([s * (1 - pan), s * (1 + pan)], 1)
    bus[name][i:j] += st
    if verb: bus['verb'][i:j] += st * verb
def env(n, a=0.003, d=0.2): x = np.arange(n) / SR; return np.minimum(1, x / max(a, 1e-5)) * np.exp(-x / d)
def lp(x, fc, o=2): return sosfilt(butter(o, fc, 'low', fs=SR, output='sos'), x)
def hp(x, fc, o=2): return sosfilt(butter(o, fc, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def saw(f, n): x = np.arange(n) / SR; return 2 * ((x * f + rng.random()) % 1) - 1
def noise(n): return rng.standard_normal(n)

ROOTS = [73.42, 58.27, 65.41, 55.00, 73.42, 58.27, 65.41, 73.42]                       # D  Bb  C  A  D  (one per 2 s bar)
PADS = [[146.8, 174.6, 220.0, 329.6], [116.5, 146.8, 174.6, 220.0], [130.8, 164.8, 196.0, 293.7],
        [110.0, 130.8, 164.8, 196.0], [146.8, 174.6, 220.0, 329.6], [116.5, 146.8, 174.6, 220.0], [130.8, 164.8, 196.0, 293.7], [146.8, 174.6, 220.0, 329.6]]

# ---- 808 sub with glide ----
def sub808(f, n, glide_from=None):
    x = np.arange(n) / SR; fr = np.full(n, f)
    if glide_from: fr = f + (glide_from - f) * np.exp(-x * 18)
    fr = fr * (1 + 1.2 * np.exp(-x * 40))
    s = np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.002, 0.55)
    return np.tanh(s * 2.2) * 0.8
NB = int(np.ceil(DUR / 2))
for b, r in enumerate(ROOTS[:NB]):
    t0 = b * 2.0
    if b == 4 or b == NB - 1: add('mus', sub808(r, int(1.6 * SR), ROOTS[b - 1]), t0, 0.55); continue
    add('mus', sub808(r, int(1.1 * SR), ROOTS[b - 1] if b else None), t0, 0.55)
    add('mus', sub808(r * (1.5 if b % 2 else 1), int(0.5 * SR)), t0 + 1.25, 0.35)

# ---- drums ----
kn = int(.25 * SR); kx = np.arange(kn) / SR
kick = np.sin(2 * np.pi * np.cumsum(50 + 140 * np.exp(-kx * 45)) / SR) * env(kn, .001, .09) + .3 * hp(noise(kn), 4000) * env(kn, .0004, .003)
sn = int(.22 * SR); snap = hp(noise(sn), 1800) * env(sn, .0006, .035) + .5 * bp(noise(sn), 900, 2500) * env(sn, .0006, .06)
hn = int(.04 * SR); hat = hp(noise(hn), 8000) * env(hn, .0003, .008)
cl = int(.02 * SR); click = np.sin(2 * np.pi * 5200 * np.arange(cl) / SR) * env(cl, .0002, .0025)
for beat in range(int(DUR / B)):
    tb = beat * B; inbar = beat % 4
    if inbar in (0, 2) and beat not in (16, 17): add('drm', kick, tb, .7)
    if inbar in (1, 3) and beat not in (16, 17): add('drm', snap, tb, .42, 0, .25)
    add('sfx', click, tb, .22, .3 * (1 if beat % 2 else -1))           # digital click on every cut
    for s in range(4):
        if beat in (16, 17) and s % 2: continue
        vel = [.10, .05, .08, .05][s]
        add('drm', hat, tb + s * B / 4 + (0.012 if s % 2 else 0), vel, .4 if s % 2 else -.4)
# 32nd-note hat rolls into the two signature transitions
for start in (3.75, 7.75):
    for k in range(16): add('drm', hat, start + k * 0.25 / 16, .04 + .07 * k / 16, (k % 2 - .5) * .6)

# ---- pad (dark, airy) ----
for b, ch in enumerate(PADS[:NB]):
    n = int(2.1 * SR); x = np.arange(n) / SR
    pad = sum(saw(f, n) + saw(f * 1.006, n) for f in ch) / 8
    pad = lp(pad, 1400) + .25 * lp(hp(noise(n), 3000), 9000) * .3
    pad *= np.minimum(1, x / .25) * np.minimum(1, (2.1 - x) / .3)
    add('mus', pad, b * 2.0, .16 if b < 4 else .2, 0, .35)
EXTRA_BELLS = [(10.0, 880.0), (11.0, 1174.7), (12.0, 698.5), (12.75, 880.0), (13.5, 1174.7), (14.0, 1396.9)] if DUR > 10 else []

# ---- glass bell accents (FM) ----
def bell(f, n=int(1.4 * SR)):
    x = np.arange(n) / SR; return np.sin(2 * np.pi * f * x + 2.2 * np.exp(-x * 5) * np.sin(2 * np.pi * f * 3.5 * x)) * env(n, .001, .45)
for at, f in [(0.0, 587.3), (1.5, 698.5), (2.0, 880.0), (3.5, 784.0), (4.5, 1174.7), (6.0, 698.5), (7.5, 587.3), (8.5, 880.0), (9.5, 1174.7), (9.75, 1396.9)] + EXTRA_BELLS:
    add('mus', bell(f), at, .09, (rng.random() - .5) * .8, .6)

# ---- transition + picture-synced SFX ----
def whoosh(length, lo=300, hi=6000):
    n = int(length * SR); x = np.arange(n) / SR; p = x / length
    s = np.concatenate([bp(noise(2048), lo + (hi - lo) * (i / n) ** 1.5, min(SR / 2.3, lo * 2 + (hi - lo) * (i / n) ** 1.5 + 400)) for i in range(0, n, 2048)])[:n]
    return s * np.sin(np.pi * p) ** 2 * (0.4 + p)
def impact(n=int(1.6 * SR), f=55):
    x = np.arange(n) / SR
    return np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-x * 12)) / SR) * env(n, .002, .5) + lp(noise(n), 3000) * env(n, .001, .12) * .4
add('sfx', whoosh(0.55), 4.0, .55, 0, .3)          # into zoom-out
add('sfx', impact(), 4.5, .35, 0, .2)
add('sfx', whoosh(0.9, 200, 8000), 7.15, .45, 0, .3)   # riser into punch-in
add('sfx', impact(f=45), 8.0, .6, 0, .3)
add('sfx', impact(f=60), 9.5, .4, 0, .4)              # final hero hit
# sparkle tinkles on lead-capture particles
for k in range(26): add('sfx', bell(2000 + rng.random() * 3000, int(.25 * SR)), .5 + rng.random() * .45, .025, rng.uniform(-.8, .8), .5)
st = int(.35 * SR); add('sfx', lp(noise(st), 900) * env(st, .001, .05) + np.sin(2 * np.pi * 90 * np.arange(st) / SR) * env(st, .001, .08), 6.275, .7)  # PAID stamp thud
dn = int(.2 * SR); dx = np.arange(dn) / SR; add('sfx', np.sin(2 * np.pi * np.cumsum(600 + 1400 * dx / .2) / SR) * env(dn, .001, .03), 7.3, .25, 0, .5)  # droplet blip
add('sfx', bell(2349.3), 9.5, .06, -.3, .8)
if DUR > 10: add('sfx', impact(f=50), 10.0, .45, 0, .4); add('sfx', whoosh(.5), 10.45, .25, 0, .3); add('sfx', bell(1760.0), 11.15, .08, 0, .7)
add('sfx', bell(2793.8), 9.62, .05, .3, .8)  # hero shimmer

# ---- reverb (exponential noise IR) ----
irn = int(1.8 * SR); ir = noise(irn) * np.exp(-np.arange(irn) / SR / .45); ir = lp(ir, 6000); ir /= np.abs(ir).sum() / 6
verb = np.stack([fftconvolve(bus['verb'][:, c], ir)[:N] for c in (0, 1)], 1)

# ---- dark dip at 8.3-8.5 (picture goes black) + mix ----
t = np.arange(N) / SR
dip = 1 - .65 * np.clip(1 - np.abs(t - 8.42) / .14, 0, 1)
side = np.ones(N)
for beat in range(int(DUR / B)):
    if beat % 4 in (0, 2) and beat not in (16, 17):
        i = int(beat * B * SR); n = int(.3 * SR); side[i:i + n] = np.minimum(side[i:i + n], 1 - .4 * np.exp(-np.arange(n) / SR * 14))
mix = bus['mus'] * (side * dip)[:, None] + bus['drm'] * dip[:, None] + bus['sfx'] + verb * .5
mix = mix[:int(DUR * SR)]; t = t[:len(mix)]
mix *= np.minimum(1, np.minimum(t / .15, (DUR - t) / (.4 if DUR <= 10 else 1.0)))[:, None]
mix = np.tanh(mix * 1.3); mix /= np.abs(mix).max() / .9
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok')
