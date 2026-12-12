"""SWP reel audio: clean voice on top + a soft, warm piano/pad bed (84 BPM) kept far under the voice,
ducked while he speaks, + very soft airy whooshes on cuts. No hits, no beats over the voice."""
import numpy as np, soundfile as sf, json, os
from scipy.signal import butter, sosfilt, resample_poly
from math import gcd
from scipy.signal import fftconvolve
WD='c33'; sr=44100; rng=np.random.default_rng(3122)
src=open('scripts/style31.py').read()
exec(src[src.index('TMAP ='):src.index('END =')])
END=round(TM(99.0),2)+3.2
exec(src[src.index('# speech activity'):src.index('CAPS = []')])
exec(src[src.index('SEG = ['):src.index('_ids =')])
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
N=int((END+0.1)*sr)
v,vsr=sf.read(f'{WD}/vtight.wav',dtype='float32'); v=v.mean(1) if v.ndim>1 else v
if vsr!=sr: g=gcd(sr,vsr); v=resample_poly(v,sr//g,vsr//g)
v=v[int(0.04*sr):]; voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
# --- music: C - Am - F - G soft piano + pad, 88 BPM ---
bpm=96; beat=60/bpm; bar=4*beat
chords=[(50,57,62,65,69),(46,53,58,62,65),(41,53,57,60,65),(48,55,60,64,67)]
mus=np.zeros(N)
def piano(f,L):
    n=int(L*sr); t=np.arange(n)/sr
    return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(1.8+k*.9))/k**1.3 for k in (1,2,3,4))*np.minimum(t/.004,1)
def pad(f,L):
    n=int(L*sr); t=np.arange(n)/sr; a=np.minimum(t/.8,1)*np.minimum((L-t)/.8,1)
    return lp(sum(np.sin(2*np.pi*f*d*t+ph) for d,ph in ((1,0),(1.004,1),(.996,2))),1800)*a/3
k=0; t0=0.0
while t0<END:
    ch=chords[k%4]; L=min(bar,END+0.1-t0); i=int(t0*sr)
    p=sum(pad(hz(m),L) for m in ch[1:])*.18; mus[i:i+len(p)]+=p[:N-i]
    for j,off in enumerate((0,1,2,3)):           # gentle arpeggio, one note per beat
        o=int((t0+off*beat)*sr)
        if o>=N: break
        x=piano(hz(ch[[1,2,3,4][j]]+12),min(2.2,END+0.1-t0-off*beat))*.22; mus[o:o+len(x)]+=x[:N-o]
    b=piano(hz(ch[0]-12),min(bar,L))*.30; mus[i:i+len(b)]+=b[:N-i]
    k+=1; t0+=bar
mus=lp(mus,6000)
# duck: music ~-24 dB under voice while speaking, rises slightly in gaps
e=np.sqrt(np.maximum(fftconvolve(voice**2,np.ones(2205)/2205,'same'),0)); act=(e>0.01).astype(float)
act=fftconvolve(act,np.ones(int(.25*sr))/int(.25*sr),'same')
mg=0.10*(1-act)+0.055*act
mus=mus/np.abs(mus).max()*mg
# soft whooshes on cuts
wh=np.zeros(N)
for s in SEG[1:]:
    t=s[0]; n=int(.45*sr); tt=np.arange(n)/sr
    x=hp(lp(rng.standard_normal(n),5000),400)*np.sin(np.pi*tt/.45)**2*.05
    i=int((t-.30)*sr)
    if i>0: wh[i:i+n]+=x[:N-i]
fade=np.ones(N); fl=int(.8*sr); fade[-fl:]=np.linspace(1,0,fl)
mix=voice+ (mus+wh)*fade
mix=mix/np.abs(mix).max()*0.89
sf.write(f'{WD}/mix31.wav',np.stack([mix,mix],1).astype(np.float32),sr)
print('mix',round(N/sr,2),'cuts',len(SEG)-1)
