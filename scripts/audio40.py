"""Shivora Worldwide ad audio (based on the doctor trailer mix): cinematic score (sub drone, pulsing ostinato, braams on section starts, risers into offer/CTA),
boom/hit on every cut (~3 s, each a different sound), voice on top. Base: Dr. Rishi testimonial audio: clean voice on top, warm upbeat music bed (102 BPM, light kick + hats + keys)
ducked under speech, and a subtle, different SFX on every cut (about every 2.5 s), plus a soft hit on the CTA card."""
import numpy as np, soundfile as sf, json, os, re
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
from math import gcd
WD='c40'; sr=44100; rng=np.random.default_rng(4040)
src=open('scripts/style40.py').read()
exec(src[src.index('TMAP ='):src.index('def clamp')])
exec(src[src.index('CAPS_SRC = ['):src.index('CAP_Y =')])

exec(src[src.index('SEG = ['):src.index('_ids =')])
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
# ---------- trailer score: Dm - Bb - F - C, 120 BPM pulse ----------
bpm=124; beat=60/bpm; bar=4*beat
chords=[(40,52,55,59,64),(36,52,55,60,64),(43,55,59,62,67),(38,54,57,62,66)]   # Em - C - G - D, brighter, hopeful
mus=np.zeros(N)
def put(buf,x,at,g):
    i=int(at*sr)
    if 0<=i<N: m=min(len(x),N-i); buf[i:i+m]+=x[:m]*g
def strings(f,L):
    n,t=T(L); a=np.minimum(t/.6,1)*np.clip((L-t)/.6,0,1)
    saw=sum(np.sin(2*np.pi*f*d*k*t+ph)/k for d,ph in ((1,0),(1.004,1),(.996,2)) for k in (1,2,3,4))
    return lp(saw,2200)*a/6
def ost(f):        # staccato 8th-note pulse (trailer ostinato)
    n,t=T(.22); return lp(sum(np.sin(2*np.pi*f*k*t)/k for k in (1,2,3,4,5)),1800)*np.exp(-t*14)
def sub(f,L):
    n,t=T(L); return np.sin(2*np.pi*f*t)*np.minimum(t/.3,1)*np.clip((L-t)/.3,0,1)
def braam(f=36.7,L=2.6):
    n,t=T(L); x=sum(np.sin(2*np.pi*f*m*t+np.sin(2*np.pi*.7*t)*m)/m for m in (1,2,3,4,6,8))
    return lp(x,900)*np.exp(-t*1.3)*np.minimum(t/.02,1)
def tkick():
    n,t=T(.5); return np.sin(2*np.pi*np.cumsum(38+140*np.exp(-t*28))/sr)*np.exp(-t*6)
K=nz(tkick()); k=0; t0=0.0
while t0<END:
    ch=chords[k%4]; L=min(bar,END+0.2-t0)
    put(mus,sum(strings(hz(m),L) for m in ch[1:]),t0,.22)
    put(mus,sub(hz(ch[0]-12),L),t0,.30)
    for j in range(8):
        tt=t0+j*beat/2
        if tt<END: put(mus,ost(hz(ch[1]+(12 if j%4==3 else 0))),tt,.16 if j%2==0 else .10)
    for j in (0,2):
        tt=t0+j*beat
        if tt<END: put(mus,K,tt,.30)
    k+=1; t0+=bar
# braams at section starts (hook, problem, solution, offer, CTA)
for st in (0.0,TM(14.66),TM(21.2),TM(41.6)): put(mus,nz(braam()),st,.55)
mus=lp(mus,7000)
e=np.sqrt(np.maximum(fftconvolve(voice**2,np.ones(2205)/2205,'same'),0)); act=(e>0.01).astype(float)
act=fftconvolve(act,np.ones(int(.3*sr))/int(.3*sr),'same')
mus=nz(mus)*(0.27*(1-act)+0.125*act)   # music clearly present, still under the voice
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
TOPIC={"48d65f":"notif","89f6ca":"softhit","3a134a":"softhit","4a7808":"typing","e0bc33":"notif","197d57":"notif","b285af":"softhit","0070fd":"softhit","86e5f1":"click","44073":"typing","4916":"notif","39803":"notif","4a6055":"softhit","e38de3":"softhit","aeb53f":"click","20c9ee":"typing","073827":"click","346445":"notif","0a5d93":"typing","2ea934":"typing","1818":"notif","5752b3":"click","7d85f3":"pop","6442e3":"shimmer","4813":"softhit","5078":"swish","bd8089":"tick"}
sfx=np.zeros(N); log=[]; cyc=0; uses={}
for a,b,kind,p,_,_ in SEG[1:]:
    name=TOPIC.get(str(p.get("id","")))
    if not name:
        while True:
            name=BANK[cyc%len(BANK)][0]; cyc+=1
            if name not in ("typing","notif") and (not log or log[-1][1]!=name): break
    j=uses.get(name,0); uses[name]=j+1
    fn,db,off=[(f,d,o) for n,f,d,o in BANK if n==name][0]
    x=nz(fn(j))*10**((db+5)/20); put(sfx,x,a+off,1.0); put(sfx,nz(s_softhit(48+3*(len(log)%7)))*10**(-25/20),a,1.0); log.append((round(a,2),name))
# fill any gap longer than 3.4 s so a beat/SFX lands about every 3 s
_hits=sorted([x for x,_ in log]+[TM(q) for q in (15.41,21.94,23.25,25.13,26.52,27.87,28.35,41.6,42.72)]+[0.0,END_SPEECH])
_FILL=[lambda: s_pluck(587),lambda: s_tick(1480),lambda: s_whoosh(520),lambda: s_bell(1175),lambda: s_pop(820),lambda: s_swish(1400)]
_fi=0
for p0,p1 in zip(_hits,_hits[1:]):
    g=p1-p0; m=int(g//3.0)
    for q in range(1,m+1 if g-m*3.0>0.6 else m):
        tt=p0+g*q/(m+1 if g-m*3.0>0.6 else m); put(sfx,nz(_FILL[_fi%len(_FILL)]())*10**(-24/20),tt,1.0); put(sfx,nz(s_softhit(50+_fi))*10**(-26/20),tt,1.0); log.append((round(tt,2),'fill')); _fi+=1
for _t,_f,_d in ((15.41,lambda: braam(36.7,2.4),-15),(15.42,lambda: s_shimmer(2093),-20),(15.8,lambda: s_swish(1600),-22),
                 (21.2,lambda: s_whoosh(500),-22),(21.94,lambda: s_pop(700),-20),(23.25,lambda: s_pop(760),-20),(25.13,lambda: s_pop(820),-20),
                 (26.52,lambda: s_pop(880),-20),(27.87,lambda: s_pop(940),-20),(28.35,lambda: s_pop(1000),-20),
                 (41.6,lambda: s_softhit(46),-14),(41.6,lambda: s_swish(1200),-20),(42.72,lambda: s_softhit(52),-14),(42.72,lambda: s_shimmer(2349),-22)):
    put(sfx,nz(_f())*10**(_d/20),TM(_t),1.0)
put(sfx,nz(s_riser(1.4))*10**(-21/20),TM(14.66)-1.4,1.0); put(sfx,nz(s_riser(1.2))*10**(-21/20),TM(41.6)-1.2,1.0); put(sfx,nz(s_riser(1.2))*10**(-22/20),END_SPEECH-1.2,1.0); put(sfx,nz(braam(41.2,3.0))*10**(-16/20),END_SPEECH,1.0)
put(sfx,nz(s_softhit(55))*10**(-22/20),END_SPEECH,1.0); put(sfx,nz(s_shimmer(2349))*10**(-30/20),END_SPEECH+0.1,1.0)
fade=np.ones(N); fl=int(1.0*sr); fade[-fl:]=np.linspace(1,0,fl)
mix=voice+(mus+sfx)*fade
mix=mix/np.abs(mix).max()*0.89
sf.write(f'{WD}/mix40.wav',np.stack([mix,mix],1).astype(np.float32),sr)
print('mix',round(N/sr,2),'sfx',len(log)+1); print(log)
