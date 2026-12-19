"""System reel audio (c46). Based on Venu toilet cleaner reel audio. Based on Shivora Worldwide ad audio (based on the doctor trailer mix): cinematic score (sub drone, pulsing ostinato, braams on section starts, risers into offer/CTA),
boom/hit on every cut (~3 s, each a different sound), voice on top. Base: Dr. Rishi testimonial audio: clean voice on top, warm upbeat music bed (102 BPM, light kick + hats + keys)
ducked under speech, and a subtle, different SFX on every cut (about every 2.5 s), plus a soft hit on the CTA card."""
import numpy as np, soundfile as sf, json, os, re
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
from math import gcd
WD='c46'; sr=44100; rng=np.random.default_rng(4646)
import sys, importlib.util
sys.argv=['style46.py','c46','none']
_sp=importlib.util.spec_from_file_location('st46','scripts/style46.py'); st=importlib.util.module_from_spec(_sp); _sp.loader.exec_module(st)
TM=st.TM; SEG=st.SEG; END=st.END; END_SPEECH=st.END_SPEECH
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def nz(x): return x/(np.abs(x).max()+1e-9)
def T(L): n=int(L*sr); return n, np.arange(n)/sr
N=int((END+0.2)*sr)
v,vsr=sf.read(f'{WD}/vtight.wav',dtype='float32'); v=v.mean(1) if v.ndim>1 else v
if vsr!=sr: g=gcd(sr,vsr); v=resample_poly(v,sr//g,vsr//g)
v=v[int(0.04*sr):]; voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
# ---------- modern business groove: Am - F - C - G, 98 BPM ----------
bpm=98; beat=60/bpm; bar=4*beat
chords=[(45,57,60,64),(41,57,60,65),(48,55,60,64),(43,55,59,62)]
mus=np.zeros(N)
def put(buf,x,at,g):
    i=int(at*sr)
    if 0<=i<N: m=min(len(x),N-i); buf[i:i+m]+=x[:m]*g
def pad(f,L):
    n,t=T(L); a=np.minimum(t/.4,1)*np.clip((L-t)/.4,0,1)
    return lp(sum(np.sin(2*np.pi*f*d*t+ph) for d,ph in ((1,0),(1.003,1),(.997,2)))+.3*np.sin(2*np.pi*2*f*t),1600)*a/3
def sub(f,L):
    n,t=T(L); return np.sin(2*np.pi*f*t)*np.minimum(t/.05,1)*np.exp(-t*1.2)
def kick():
    n,t=T(.45); return np.sin(2*np.pi*np.cumsum(45+120*np.exp(-t*30))/sr)*np.exp(-t*7)
def snare():
    n,t=T(.25); return (bp(rng.standard_normal(n),1500,6000)*.8+np.sin(2*np.pi*190*t)*.5)*np.exp(-t*18)
def hat(o=False):
    n,t=T(.12 if o else .05); return hp(rng.standard_normal(n),7000)*np.exp(-t*(30 if o else 90))
def keys(f):
    n,t=T(.5); return (np.sin(2*np.pi*f*t)+.35*np.sin(2*np.pi*2*f*t))*np.exp(-t*6)
KK=nz(kick()); SN=nz(snare()); k=0; t0=0.0
while t0<END:
    ch=chords[k%4]; L=min(bar,END+0.2-t0)
    put(mus,sum(pad(hz(m),L) for m in ch[1:]),t0,.20)
    put(mus,sub(hz(ch[0]-12),L),t0,.38)
    for j in range(8):
        tt=t0+j*beat/2
        if tt>=END: continue
        put(mus,nz(hat(j%4==3)),tt,.07 if j%2 else .10)
        if j in (0,5): put(mus,KK,tt,.42)
        if j in (2,6): put(mus,SN,tt,.20)
        if j in (1,4,7): put(mus,keys(hz(ch[1+j%3]+12)),tt,.07)
    k+=1; t0+=bar
mus=lp(mus,7000)
e=np.sqrt(np.maximum(fftconvolve(voice**2,np.ones(2205)/2205,'same'),0)); act=(e>0.01).astype(float)
act=fftconvolve(act,np.ones(int(.3*sr))/int(.3*sr),'same')
mus=nz(mus)*(0.24*(1-act)+0.11*act)   # music clearly present, still under the voice
# ---------- subtle SFX bank (each use is a different sound or a different pitch) ----------
def s_whoosh(f0=500,L=.45):
    n,t=T(L); return bp(rng.standard_normal(n),f0,f0*6)*np.sin(np.pi*t/L)**2
def s_pop(f=900):
    n,t=T(.12); return np.sin(2*np.pi*np.cumsum(f*1.8*np.exp(-t*40)+f)/sr)*np.exp(-t*35)
def s_click(f=2500):
    n,t=T(.05); return bp(rng.standard_normal(n),f,f*2)*np.exp(-t*120)
def s_tick(f=1500):
    n,t=T(.15); return np.sin(2*np.pi*f*t)*np.exp(-t*45)
def s_swish(f0=1500):
    n,t=T(.3); return hp(rng.standard_normal(n),f0)*(t/.3)**2*np.exp(-np.clip(t-.25,0,None)*60)
def s_softhit(f=70):
    n,t=T(.6); return np.sin(2*np.pi*np.cumsum(f+90*np.exp(-t*25))/sr)*np.exp(-t*7)+.15*lp(rng.standard_normal(n),1500)*np.exp(-t*25)
def s_shimmer(f=2093):
    n,t=T(.9); return sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*d) for r,d in ((1,4),(1.5,5),(2,6)))
def s_bell(f=1318):
    n,t=T(.8); return sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*d)*w for r,d,w in ((1,4,1),(2.76,7,.3)))
def s_riser(L=.5):
    n,t=T(L); return (np.sin(2*np.pi*np.cumsum(300+1800*(t/L)**2)/sr)*.3+hp(rng.standard_normal(n),3000)*.7)*(t/L)**2
def s_pluck(f=660):
    n,t=T(.4); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*2*f*t))*np.exp(-t*12)
def s_typing():
    y=np.zeros(int(.35*sr))
    for o in (0,.07,.13,.21,.28): c=s_click(2000+rng.integers(0,1500)); i=int(o*sr); y[i:i+len(c)]+=c[:len(y)-i]
    return y
def s_notif(f=1175):
    y=np.zeros(int(.4*sr)); a=s_tick(f); b=s_tick(f*1.335); y[:len(a)]+=a; i=int(.11*sr); y[i:i+len(b)]+=b[:len(y)-i]; return y
BANK=[("whoosh",lambda j: s_whoosh(400+60*j),-26,-.22),("pop",lambda j: s_pop(700+40*j),-27,0),("swish",lambda j: s_swish(1200+80*j),-27,-.25),
      ("tick",lambda j: s_tick(1300+70*j),-28,0),("softhit",lambda j: s_softhit(60+4*j),-22,0),("shimmer",lambda j: s_shimmer(1760+60*j),-31,0),
      ("click",lambda j: s_click(2200+90*j),-26,0),("bell",lambda j: s_bell(1046+50*j),-31,0),("riser",lambda j: s_riser(.45),-30,-.45),
      ("pluck",lambda j: s_pluck(523+30*j),-29,0),("typing",lambda j: s_typing(),-27,0),("notif",lambda j: s_notif(988+40*j),-29,0)]
# pick a fitting sound for some topics, cycle through the rest
def s_flash():
    n,t=T(.25); return hp(rng.standard_normal(n),2500)*np.exp(-t*40)+.6*bp(rng.standard_normal(n),3000,9000)*np.exp(-np.clip(t-.06,0,None)*60)*(t>.06)
TOPIC0={"m22088":"swish","m4734":"softhit","m4799":"pop","m1960":"whoosh","m3709":"pluck","7e7448":"shimmer","m52147":"bell","m33570":"pluck","729b02":"swish","04abc1":"click","m20236":"whoosh","m25007":"pop","m47408":"shimmer","m4915":"typing"}
sfx=np.zeros(N); log=[]; cyc=0; uses={}
for a,b,kind,p,_,_ in SEG[1:]:
    name=None
    if not name:
        while True:
            name=BANK[cyc%len(BANK)][0]; cyc+=1
            if name not in ("typing","notif") and (not log or log[-1][1]!=name): break
    j=uses.get(name,0); uses[name]=j+1
    fn,db,off=[(f,d,o) for n,f,d,o in BANK if n==name][0]
    x=nz(fn(j))*10**((db+5)/20); put(sfx,x,a+off,1.0); put(sfx,nz(s_softhit(48+3*(len(log)%7)))*10**(-25/20),a,1.0); put(sfx,nz(s_flash())*10**(-27/20),a,1.0); log.append((round(a,2),name))
# fill any gap longer than 3.4 s so a beat/SFX lands about every 3 s
_hits=sorted([x for x,_ in log]+[0.0,END_SPEECH])
_FILL=[lambda: s_pluck(587),lambda: s_tick(1480),lambda: s_whoosh(520),lambda: s_bell(1175),lambda: s_pop(820),lambda: s_swish(1400)]
_fi=0
for p0,p1 in zip(_hits,_hits[1:]):
    g=p1-p0; m=int(g//3.0)
    for q in range(1,m+1 if g-m*3.0>0.6 else m):
        tt=p0+g*q/(m+1 if g-m*3.0>0.6 else m); put(sfx,nz(_FILL[_fi%len(_FILL)]())*10**(-24/20),tt,1.0); put(sfx,nz(s_softhit(50+_fi))*10**(-26/20),tt,1.0); log.append((round(tt,2),'fill')); _fi+=1
put(sfx,nz(s_softhit(44))*10**(-17/20),0.03,1.0); put(sfx,nz(s_shimmer(2093))*10**(-27/20),0.03,1.0)
put(sfx,nz(s_riser(1.2))*10**(-22/20),END_SPEECH-1.2,1.0); put(sfx,nz(s_softhit(41))*10**(-17/20),END_SPEECH,1.0)
put(sfx,nz(s_softhit(55))*10**(-22/20),END_SPEECH,1.0); put(sfx,nz(s_shimmer(2349))*10**(-30/20),END_SPEECH+0.1,1.0)
fade=np.ones(N); fl=int(1.0*sr); fade[-fl:]=np.linspace(1,0,fl)
mix=voice+(mus+sfx)*fade
mix=mix/np.abs(mix).max()*0.89
sf.write(f'{WD}/mix46.wav',np.stack([mix,mix],1).astype(np.float32),sr)
print('mix',round(N/sr,2),'sfx',len(log)+1); print(log)
