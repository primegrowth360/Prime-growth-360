import sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
sys.argv=['x','c13','stills','0']
src=open('scripts/style15.py').read(); exec(src[:src.index('def seg_at')])
sr=44100; D=END; N=int(D*sr); t=np.arange(N)/sr; rng=np.random.default_rng(7)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def add(buf,x,at,g=1.0):
    i=int(at*sr); j=min(len(buf),i+len(x))
    if 0<=i<len(buf) and j>i: buf[i:j]+=x[:j-i]*g
def nz(x): return x/(np.abs(x).max()+1e-9)
BPM=118; b=60/BPM; bar=4*b
# dhol: low "dagga" boom and high "tilli" slap -> sangeet groove (chaal)
def dagga(): n=int(.5*sr); tt=np.arange(n)/sr; return np.tanh(2.2*np.sin(2*np.pi*(70+90*np.exp(-tt*25))*tt)*np.exp(-tt*7))+.2*lp(rng.standard_normal(n),900)*np.exp(-tt*40)
def tilli(): n=int(.18*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),1500,6000)*np.exp(-tt*35)+.7*np.sin(2*np.pi*420*tt)*np.exp(-tt*45)
def kick(): n=int(.4*sr); tt=np.arange(n)/sr; return np.tanh(2.5*np.sin(2*np.pi*(45+120*np.exp(-tt*30))*tt)*np.exp(-tt*7))
def clap(): n=int(.25*sr); tt=np.arange(n)/sr; e=np.exp(-tt*22)*(1+.6*np.exp(-((tt-.012)/.003)**2)); return bp(rng.standard_normal(n),900,5000)*e
def hat(): n=int(.03*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),9000)*np.exp(-tt*130)
def pluck(f,L=.35): n=int(L*sr); tt=np.arange(n)/sr; s=np.sign(np.sin(2*np.pi*f*tt))*.5+np.sin(2*np.pi*2*f*tt)*.3+np.sin(2*np.pi*3.01*f*tt)*.2; return lp(s,3500)*np.exp(-tt*9)*np.minimum(tt/.004,1)
def bass(f,L): n=int(L*sr); tt=np.arange(n)/sr; return np.tanh(2.5*np.sin(2*np.pi*f*tt))*np.exp(-tt*2.2)*np.minimum(tt/.01,1)
Dg,Tl,K,Cp,Hh=nz(dagga()),nz(tilli()),nz(kick()),nz(clap()),nz(hat())
scale=[62,63,66,67,69,70,73,74]   # D phrygian-dominant flavour
riff=[0,2,3,4,3,2,1,0, 4,5,4,3,2,3,1,0]
roots=[50,50,48,49]
mus=np.zeros(N)
for k in range(int(D/bar)+2):
    t0=k*bar
    for q in (0,1.5,2,3.5): add(mus,Dg,t0+q*b,.55)               # dhol chaal low
    for q in (.5,.75,1,2.5,2.75,3,3.75): add(mus,Tl,t0+q*b,.30)  # dhol high
    for q in (0,2): add(mus,K,t0+q*b,.55)
    for q in (1,3): add(mus,Cp,t0+q*b,.38)
    for e in range(8): add(mus,Hh,t0+e*b/2,.10)
    r=roots[k%4]; add(mus,bass(hz(r-12),b*1.4),t0,.32); add(mus,bass(hz(r-12),b*.9),t0+2.5*b,.26)
    if k>=1:
        for e in range(8):
            m=scale[riff[(k%2)*8+e]]; add(mus,pluck(hz(m)),t0+e*b/2,.16)
# drop on energy: filter intro first bar
intro=int(bar*sr); mus[:intro]=lp(mus[:intro],900)*1.4
mus*=np.minimum(t/.05,1)*np.clip((D-t)/0.6,0,1)
v,_=sf.read('c13/vclean.wav',dtype='float32'); voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
e=lp(np.abs(voice),7)*6; mus*=1-np.clip(e,0,.45)
def whoosh(L=.32,up=True):
    n=int(L*sr); x=rng.standard_normal(n); y=np.zeros(n)
    for i in range(0,n,512):
        p=i/n; f=300+5000*(p if up else 1-p); y[i:i+512]=bp(x[i:i+512],max(f*.5,80),min(f*1.6,16000))
    return y*np.sin(np.pi*np.arange(n)/n)**2
def impact(): n=int(.9*sr); tt=np.arange(n)/sr; return np.tanh(2*np.sin(2*np.pi*(40+80*np.exp(-tt*8))*tt))*np.exp(-tt*4)+.4*lp(rng.standard_normal(n),3000)*np.exp(-tt*14)
def riser(L=1.0): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(200+1800*(tt/L)**2)/sr)*.4+hp(rng.standard_normal(n),3000)*.6)*(tt/L)**2
def pop(): n=int(.1*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(900-400*tt/.1)*tt)*np.exp(-tt*40)
def ding(): n=int(.7*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*1568*tt)+.6*np.sin(2*np.pi*2349*tt))*np.exp(-tt*6)
def click(): n=int(.05*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),2500)*np.exp(-tt*150)
sfx=np.zeros(N); g=lambda d:10**(d/20)
for i,(a,b_,k,p) in enumerate(SEG[1:]): add(sfx,nz(whoosh(.32,i%2==0)),a-.12,g(-19))
for a,b_,txt,st in KW: add(sfx,nz(pop()),a+.02,g(-21))
for a,b_,k,xb in ICONS: add(sfx,nz(pop()),a+.12,g(-25))
for a,b_,k,p in SEG:
    if k=="C": add(sfx,nz(impact()),a,g(-15))
add(sfx,nz(impact()),0.15,g(-15)); add(sfx,nz(riser(1.0)),8.6,g(-21)); add(sfx,nz(riser(.9)),28.7,g(-21))
for c in (19.3+.75,19.3+1.1): add(sfx,nz(ding()),c,g(-19))
add(sfx,nz(whoosh(.25)),7.1+.35,g(-20))   # strike on MAZA
add(sfx,nz(click()),32.0+1.15,g(-14)); add(sfx,nz(ding()),32.0+1.2,g(-20))
vr=np.sqrt((voice[int(1*sr):int(33*sr)]**2).mean()); mr=np.sqrt((mus[int(1*sr):int(33*sr)]**2).mean())
mix=voice+mus*vr/(mr+1e-9)*g(-13)+sfx; mix=mix/(np.abs(mix).max()+1e-9)*.95
sf.write('c13/mix15.wav',np.stack([mix,mix],1).astype(np.float32),sr); print('ok',D)
