"""Dr. Rishi testimonial audio: clean voice on top, warm upbeat music bed (102 BPM, light kick + hats + keys)
ducked under speech, and a subtle, different SFX on every cut (about every 2.5 s), plus a soft hit on the CTA card."""
import numpy as np, soundfile as sf, json, os, re
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
from math import gcd
WD='c37'; sr=44100; rng=np.random.default_rng(3838)
src=open('scripts/style38.py').read()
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
# ---------- music: Em - C - G - D, 102 BPM ----------
bpm=126; beat=60/bpm; bar=4*beat
chords=[(38,57,62,65,69),(46,58,62,65,70),(41,57,60,65,69),(45,57,61,64,69)]
mus=np.zeros(N)
def keys(f,L):
    n,t=T(L); return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(2.2+k))/k**1.4 for k in (1,2,3))*np.minimum(t/.005,1)
def pad(f,L):
    n,t=T(L); a=np.minimum(t/.5,1)*np.minimum((L-t)/.5,1).clip(0,1)
    return lp(sum(np.sin(2*np.pi*f*d*t+ph) for d,ph in ((1,0),(1.005,1),(.995,2))),1600)*a/3
def kick():
    n,t=T(.35); return np.sin(2*np.pi*np.cumsum(45+110*np.exp(-t*30))/sr)*np.exp(-t*9)
def hat():
    n,t=T(.06); return hp(rng.standard_normal(n),7000)*np.exp(-t*70)
def put(buf,x,at,g):
    i=int(at*sr)
    if 0<=i<N: m=min(len(x),N-i); buf[i:i+m]+=x[:m]*g
k=0; t0=0.0; K=nz(kick())
while t0<END:
    ch=chords[k%4]; L=min(bar,END+0.2-t0)
    put(mus,sum(pad(hz(m),L) for m in ch[1:]),t0,.16)
    put(mus,keys(hz(ch[0]-12),min(bar,L)),t0,.30)
    for j in range(8):                      # 8th-note keys arpeggio
        tt=t0+j*beat/2
        if tt<END: put(mus,keys(hz(ch[1+(j%4)]+12),.5),tt,.10)
    for j in range(4):
        tt=t0+j*beat
        if tt<END:
            put(mus,K,tt,.33 if j%2==0 else .22)
            put(mus,hat(),tt+beat/2,.10)
    k+=1; t0+=bar
mus=lp(mus,7000)
e=np.sqrt(np.maximum(fftconvolve(voice**2,np.ones(2205)/2205,'same'),0)); act=(e>0.01).astype(float)
act=fftconvolve(act,np.ones(int(.3*sr))/int(.3*sr),'same')
mus=nz(mus)*(0.17*(1-act)+0.075*act)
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
      ("tick",lambda j: s_tick(1300+70*j),-28,0),("softhit",lambda j: s_softhit(60+4*j),-24,0),("shimmer",lambda j: s_shimmer(1760+60*j),-31,0),
      ("click",lambda j: s_click(2200+90*j),-26,0),("bell",lambda j: s_bell(1046+50*j),-31,0),("riser",lambda j: s_riser(.45),-30,-.45),
      ("pluck",lambda j: s_pluck(523+30*j),-29,0),("typing",lambda j: s_typing(),-27,0),("notif",lambda j: s_notif(988+40*j),-29,0)]
# pick a fitting sound for some topics, cycle through the rest
TOPIC={"197d57":"notif","b285af":"softhit","0070fd":"softhit","86e5f1":"click","44073":"typing","4916":"notif","39803":"notif","4a6055":"softhit","e38de3":"softhit","aeb53f":"click","20c9ee":"typing","073827":"click","346445":"notif","0a5d93":"typing","2ea934":"typing","1818":"notif","5752b3":"click","7d85f3":"pop","6442e3":"shimmer","4813":"softhit","5078":"swish","bd8089":"tick"}
sfx=np.zeros(N); log=[]; cyc=0; uses={}
for a,b,kind,p,_,_ in SEG[1:]:
    name=TOPIC.get(str(p.get("id","")))
    if not name:
        while True:
            name=BANK[cyc%len(BANK)][0]; cyc+=1
            if name not in ("typing","notif") and (not log or log[-1][1]!=name): break
    j=uses.get(name,0); uses[name]=j+1
    fn,db,off=[(f,d,o) for n,f,d,o in BANK if n==name][0]
    x=nz(fn(j))*10**((db+5)/20); put(sfx,x,a+off,1.0); log.append((round(a,2),name))
for _t,_f,_d in ((89.15,lambda: s_swish(1600),-20),(89.55,lambda: s_softhit(52),-18),(92.3,lambda: s_shimmer(2093),-22),(92.32,lambda: s_softhit(48),-18),(95.3,lambda: s_pop(900),-20),(121.36,lambda: s_riser(.5),-22),(121.7,lambda: s_pop(700),-22),(121.88,lambda: s_pop(760),-22),(122.06,lambda: s_pop(820),-22),(122.24,lambda: s_pop(880),-22),(122.42,lambda: s_pop(940),-22)):
    put(sfx,nz(_f())*10**(_d/20),TM(_t),1.0)
put(sfx,nz(s_softhit(55))*10**(-22/20),END_SPEECH,1.0); put(sfx,nz(s_shimmer(2349))*10**(-30/20),END_SPEECH+0.1,1.0)
fade=np.ones(N); fl=int(1.0*sr); fade[-fl:]=np.linspace(1,0,fl)
mix=voice+(mus+sfx)*fade
mix=mix/np.abs(mix).max()*0.89
sf.write(f'{WD}/mix38.wav',np.stack([mix,mix],1).astype(np.float32),sr)
print('mix',round(N/sr,2),'sfx',len(log)+1); print(log)
