import sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
sys.argv=['x','c14','stills','0']
src=open('scripts/style16.py').read(); exec(src[src.index('END = '):src.index('\n',src.index('END = '))])
exec(src[src.index('TITLES = ['):src.index('def titles')]) if False else None
SEGS=[]; exec('SEG_SRC=None')
seg_src=src[src.index('SEG = ['):src.index('_ids =')]
YEL=RED=None; exec(seg_src)
TT=src[src.index('TITLES = ['):src.index('def titles')]; exec(TT)
sr=44100; D=END; N=int(D*sr); t=np.arange(N)/sr; rng=np.random.default_rng(3)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def add(buf,x,at,g=1.0):
    i=int(at*sr); j=min(len(buf),i+len(x))
    if 0<=i<len(buf) and j>i: buf[i:j]+=x[:j-i]*g
def nz(x): return x/(np.abs(x).max()+1e-9)
BPM=112; b=60/BPM; bar=4*b
def kick(): n=int(.45*sr); tt=np.arange(n)/sr; return np.tanh(2.4*np.sin(2*np.pi*(42+110*np.exp(-tt*28))*tt)*np.exp(-tt*6.5))
def snare(): n=int(.3*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),1500,8000)*np.exp(-tt*18)*.8+np.sin(2*np.pi*190*tt)*np.exp(-tt*28)*.5
def hat(): n=int(.03*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),9000)*np.exp(-tt*130)
def pad(f,L): n=int(L*sr); tt=np.arange(n)/sr; s=sum(np.sin(2*np.pi*f*d*tt+d) for d in (1,1.004,.996,2.002)); return lp(s,1800)*np.minimum(tt/.6,1)*np.minimum((L-tt)/.6,1)
def arp(f,L=.2): n=int(L*sr); tt=np.arange(n)/sr; s=(2*((f*tt)%1)-1)*.6+np.sin(2*np.pi*f*2*tt)*.4; return lp(s,4200)*np.exp(-tt*14)
def sub(f,L): n=int(L*sr); tt=np.arange(n)/sr; return np.tanh(2*np.sin(2*np.pi*f*tt))*np.exp(-tt*2.5)*np.minimum(tt/.01,1)
K,S,Hh=nz(kick()),nz(snare()),nz(hat())
ch=[[45,48,52],[41,45,48],[43,47,50],[40,44,47]]   # Am F G E  (tense, cinematic)
mus=np.zeros(N)
for k in range(int(D/bar)+2):
    t0=k*bar; c=ch[k%4]
    for m in c: add(mus,pad(hz(m+12),bar+.3),t0,.05)
    add(mus,sub(hz(c[0]-12),b*1.6),t0,.32); add(mus,sub(hz(c[0]-12),b*.8),t0+2.5*b,.24)
    for e in range(16): add(mus,arp(hz(c[e%3]+24+(12 if e%8==7 else 0))),t0+e*b/4,.07)
    if k>=1:
        for q in (0,1.75,2.5): add(mus,K,t0+q*b,.55)
        for q in (1,3): add(mus,S,t0+q*b,.33)
        for e in range(8): add(mus,Hh,t0+e*b/2,.09)
mus*=np.minimum(t/.05,1)*np.clip((D-t)/0.8,0,1)
v,_=sf.read('c14/vclean.wav',dtype='float32'); voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
e=lp(np.abs(voice),7)*6; mus*=1-np.clip(e,0,.45)
def whoosh(L=.35,up=True):
    n=int(L*sr); x=rng.standard_normal(n); y=np.zeros(n)
    for i in range(0,n,512):
        p=i/n; f=300+5000*(p if up else 1-p); y[i:i+512]=bp(x[i:i+512],max(f*.5,80),min(f*1.6,16000))
    return y*np.sin(np.pi*np.arange(n)/n)**2
def impact(): n=int(1.0*sr); tt=np.arange(n)/sr; return np.tanh(2*np.sin(2*np.pi*(38+80*np.exp(-tt*8))*tt))*np.exp(-tt*3.5)+.35*lp(rng.standard_normal(n),3000)*np.exp(-tt*14)
def heartbeat(): n=int(.9*sr); tt=np.arange(n)/sr; s=lambda a: np.sin(2*np.pi*55*(tt-a))*np.exp(-np.clip(tt-a,0,None)*18)*(tt>=a); return lp(s(0)+.8*s(.28),300)
def scan(L=1.1): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(500+1500*tt/L)/sr)*.3+bp(rng.standard_normal(n),3000,9000)*.2)*np.sin(np.pi*tt/L)
def pop(): n=int(.1*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(900-400*tt/.1)*tt)*np.exp(-tt*40)
def alarm(): n=int(.5*sr); tt=np.arange(n)/sr; return np.sign(np.sin(2*np.pi*(880 if True else 0)*tt))*.3*np.exp(-tt*5)*(np.sin(2*np.pi*8*tt)>0)
def riser(L=1.0): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(200+1800*(tt/L)**2)/sr)*.4+hp(rng.standard_normal(n),3000)*.6)*(tt/L)**2
sfx=np.zeros(N); g=lambda d:10**(d/20)
for i,(a,b_,k,p) in enumerate(SEG[1:]): add(sfx,nz(whoosh(.35,i%2==0)),a-.12,g(-18))
for a,b_,top,bot,col,y in TITLES: add(sfx,nz(pop()),a+.03,g(-22))
for a,b_,k,p in SEG:
    if k in("T","L"):
        for j in range(int((b_-a)/0.8)+1): add(sfx,nz(heartbeat()),a+.1+j*.8,g(-14 if p.get("red") or p.get("kind")=="stomach" else -17))
    if k=="T" and p.get("scan"): add(sfx,nz(scan(1.1)),a+.15,g(-19))
    if p.get("red") or p.get("warn") or p.get("warnbadge"): add(sfx,nz(alarm()),a+.2,g(-24))
for c in (0.2,12.2,19.95,24.9,29.89): add(sfx,nz(impact()),c,g(-15))
add(sfx,nz(riser(1.0)),17.31-1.0,g(-21)); add(sfx,nz(riser(1.0)),24.9-1.0,g(-21))
vr=np.sqrt((voice[int(1*sr):int(33*sr)]**2).mean()); mr=np.sqrt((mus[int(1*sr):int(33*sr)]**2).mean())
mix=voice+mus*vr/(mr+1e-9)*g(-14)+sfx; mix=mix/(np.abs(mix).max()+1e-9)*.95
sf.write('c14/mix16.wav',np.stack([mix,mix],1).astype(np.float32),sr); print('ok',D)
