# Energetic 128 BPM track for the 30 s reel (16 bars) + synced SFX.
# Usage: python3 music30.py landings.json out.wav
import json, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100; BPM = 128; B = 60 / BPM; BAR = 4 * B; S16 = B / 4
DUR = 16 * BAR; N = int(DUR * SR) + SR
rng = np.random.default_rng(11)
L = np.zeros(N); R = np.zeros(N)            # music bus (gets sidechained)
DL = np.zeros(N); DR = np.zeros(N)          # drums / sfx bus

def add(bus, sig, at, g=1.0, pan=0.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if i >= N or j <= i: return
    s = sig[:j - i] * g
    bus[0][i:j] += s * (1 - pan); bus[1][i:j] += s * (1 + pan)
MUS = (L, R); DRM = (DL, DR)

def env(n, a=0.003, d=0.2): x = np.arange(n) / SR; return np.minimum(1, x / a) * np.exp(-x / d)
def lp(x, fc, o=2): return sosfilt(butter(o, min(fc, SR / 2.2), 'low', fs=SR, output='sos'), x)
def hp(x, fc, o=2): return sosfilt(butter(o, fc, 'high', fs=SR, output='sos'), x)
def saw(f, n, ph=0.0): x = np.arange(n) / SR; return 2 * ((x * f + ph) % 1) - 1
def supersaw(f, n, voices=5, det=0.012):
    return sum(saw(f * (1 + det * (v - voices // 2) / (voices // 2)), n, rng.random()) for v in range(voices)) / voices

# Am - F - C - G
ROOT = [110.0, 87.31, 130.81, 98.0]
CHORD = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [261.63, 329.63, 392.0], [196.0, 246.94, 293.66]]

def section(bar):
    if bar < 2: return 'intro'
    if bar == 7: return 'break'
    if bar == 15: return 'outro'
    return 'dropB' if bar >= 8 else 'dropA'

# ---------- drums ----------
kn = int(0.4 * SR); kx = np.arange(kn) / SR
kick = np.sin(2 * np.pi * np.cumsum(48 + 160 * np.exp(-kx * 38)) / SR) * env(kn, 0.001, 0.16)
kick += 0.4 * hp(rng.standard_normal(kn), 3000) * env(kn, 0.0005, 0.004)
cn = int(0.3 * SR)
clap = np.zeros(cn)
for k, off in enumerate([0, 0.009, 0.018, 0.027]):
    i = int(off * SR); clap[i:] += (hp(rng.standard_normal(cn - i), 900) * env(cn - i, 0.0005, 0.012 if k < 3 else 0.09))
clap = lp(clap, 7000)
hn = int(0.05 * SR); chat = hp(rng.standard_normal(hn), 7000) * env(hn, 0.0005, 0.012)
on = int(0.25 * SR); ohat = hp(rng.standard_normal(on), 6000) * env(on, 0.001, 0.08)
snn = int(0.18 * SR); snare = hp(rng.standard_normal(snn), 1200) * env(snn, 0.001, 0.05)

side = np.ones(N)   # sidechain gain curve
for bar in range(16):
    sec = section(bar); t0 = bar * BAR
    for beat in range(4):
        tb = t0 + beat * B
        kick_on = sec in ('dropA', 'dropB') or (sec == 'intro' and bar == 1) or (sec == 'outro' and beat < 2)
        if kick_on:
            add(DRM, kick, tb, 0.9)
            i = int(tb * SR); n = min(N - i, int(B * SR)); x = np.arange(n) / SR
            side[i:i + n] = np.minimum(side[i:i + n], 1 - 0.75 * np.exp(-x * 11) * (x < B))
        if sec in ('dropA', 'dropB', 'outro') and beat in (1, 3): add(DRM, clap, tb, 0.45)
        if sec != 'break':
            for s in range(4):
                g = 0.10 if s % 2 else 0.05
                if sec == 'intro' and bar == 0 and s % 2 == 0: continue
                add(DRM, chat, tb + s * S16, g, 0.35 if s % 2 else -0.35)
            if sec in ('dropA', 'dropB'): add(DRM, ohat, tb + B / 2, 0.16, 0.2)
# snare roll in the break (accelerating)
for k in range(32):
    p = k / 32; at = 7 * BAR + BAR * (1 - (1 - p) ** 1.6)
    add(DRM, snare, at, 0.08 + 0.25 * p)
# snare roll at end of intro
for k in range(8): add(DRM, snare, 1 * BAR + 2 * B + k * S16, 0.1 + 0.03 * k)

# ---------- bass (offbeat 8ths + sub) ----------
for bar in range(16):
    sec = section(bar); r = ROOT[bar % 4]
    if sec in ('dropA', 'dropB', 'outro'):
        for e in range(8):
            if sec == 'outro' and e > 3: break
            n = int(B / 2 * SR * 0.9)
            note = lp(supersaw(r, n, 3, 0.006), 700 if sec == 'dropA' else 1100) * env(n, 0.004, 0.12)
            add(MUS, note, bar * BAR + e * B / 2 + B / 4 * (e % 2 == 0), 0.55)
        n = int(BAR * SR); sub = np.sin(2 * np.pi * r / 2 * np.arange(n) / SR) * np.minimum(1, np.arange(n) / 400)
        add(MUS, sub * np.exp(-np.arange(n) / SR / 3), bar * BAR, 0.32)

# ---------- chords ----------
STAB = [0, 3, 6, 10, 12, 14]
for bar in range(16):
    sec = section(bar); ch = CHORD[bar % 4]; t0 = bar * BAR
    if sec in ('intro', 'break'):
        n = int(BAR * SR); pad = sum(supersaw(f, n, 5, 0.015) for f in ch + [ch[0] * 2])
        x = np.arange(n) / SR
        if sec == 'intro':   # filter opens over the 2 intro bars
            pad = np.concatenate([lp(pad[i:i + 2048], 300 + 3500 * ((bar * BAR + (i / SR)) / (2 * BAR)) ** 2) for i in range(0, n, 2048)])
        else: pad = lp(pad, 2200)
        add(MUS, pad * np.minimum(1, x / 0.05), t0, 0.16)
    elif sec in ('dropA', 'dropB', 'outro'):
        for s in STAB:
            if sec == 'outro' and s > 6: break
            n = int(S16 * SR * 1.6)
            st = lp(sum(supersaw(f, n, 5, 0.02) for f in ch + [ch[0] * 2]), 4200 if sec == 'dropB' else 3000)
            add(MUS, st * env(n, 0.002, 0.09), t0 + s * S16, 0.22)

# ---------- lead arp (drop B) ----------
for bar in range(8, 15):
    ch = CHORD[bar % 4]; seq = [ch[0] * 2, ch[1] * 2, ch[2] * 2, ch[1] * 2]
    for s in range(16):
        f = seq[s % 4] * (2 if s in (6, 14) else 1); n = int(S16 * SR)
        x = np.arange(n) / SR
        pl = np.sign(np.sin(2 * np.pi * f * x)) * 0.6 + saw(f * 1.005, n) * 0.4
        add(MUS, lp(pl, 5000) * env(n, 0.001, 0.05), bar * BAR + s * S16, 0.09, 0.4 if s % 2 else -0.4)

# ---------- risers + impacts ----------
def riser(t_end, length):
    n = int(length * SR); x = np.arange(n) / SR; p = x / length
    noise = hp(rng.standard_normal(n), 1500) * p ** 2
    tone = np.sin(2 * np.pi * np.cumsum(200 + 1600 * p ** 2) / SR) * p ** 2 * 0.3
    add(DRM, noise + tone, t_end - length, 0.22)
riser(2 * BAR, 2 * BAR * 0.9); riser(8 * BAR, BAR)
imn = int(2.0 * SR); ix = np.arange(imn) / SR
impact = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-ix * 1.2) + 30) / SR) * env(imn, 0.002, 0.6) \
         + lp(rng.standard_normal(imn), 6000) * env(imn, 0.001, 0.35) * 0.35
for t in (2 * BAR, 8 * BAR): add(DRM, impact, t, 0.7)
add(DRM, impact, 15 * BAR + 2 * B, 0.6)   # final hit

# ---------- SFX synced to picture ----------
wn = int(0.45 * SR); wx = np.arange(wn) / SR
for k in range(1, 8):
    if k in (2, 8): continue
    wh = lp(rng.standard_normal(wn), 2500) * np.sin(np.pi * wx / 0.45) ** 2
    add(DRM, wh, k * 2 * BAR - 0.3, 0.22)
tn = int(0.03 * SR); tx = np.arange(tn) / SR
for at in sorted(json.load(open(sys.argv[1]))):
    add(DRM, np.sin(2 * np.pi * (2500 + rng.random() * 1500) * tx) * env(tn, 0.0004, 0.006), at, 0.035, rng.uniform(-.6, .6))
dn = int(1.2 * SR); dx = np.arange(dn) / SR
add(DRM, (np.sin(2 * np.pi * 1318.5 * dx) + .5 * np.sin(2 * np.pi * 1975.5 * dx)) * env(dn, .002, .35), 12 * BAR, 0.2)

# ---------- mix ----------
mL = L * side + DL; mR = R * side + DR
mix = np.stack([mL, mR], 1)[:int(DUR * SR)]
t = np.arange(len(mix)) / SR
mix *= np.minimum(1, np.minimum(t / 0.05, (DUR - t) / 0.8))[:, None]
mix = np.tanh(mix * 1.6) ; mix /= np.abs(mix).max() / 0.92
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', round(DUR, 3), 's')
