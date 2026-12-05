import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
src=open('scripts/style18.py').read()
SEG=None; exec(src[src.index('SEG = ['):src.index('_ids =')].replace('dict(','dict(')) 
NEON=WHITE=None; exec(src[src.index('TITLES = ['):src.index('def titles')])
exec(src[src.index('ICONS = ['):src.index('def icons')])
END=52.20
sr=44100; D=END; N=int(D*sr); t=np.arange(N)/sr; rng=np.random.default_rng(5)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def add(buf,x,at,g=1.0):
    i=int(at*sr); j=min(len(buf),i+len(x))
    if 0<=i<len(buf) and j>i: buf[i:j]+=x[:j-i]*g
def nz(x): return x/(np.abs(x).max()+1e-9)
BPM=104; b=60/BPM; bar=4*b
def kick(): n=int(.4*sr); tt=np.arange(n)/sr; return np.tanh(2.2*np.sin(2*np.pi*(45+100*np.exp(-tt*30))*tt)*np.exp(-tt*7))
def clap(): n=int(.25*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),1200,7000)*(np.exp(-tt*25)+.5*np.exp(-np.clip(tt-.012,0,None)*30)*(tt>.012))
def hat(): n=int(.03*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),9000)*np.exp(-tt*130)
def pad(f,L): n=int(L*sr); tt=np.arange(n)/sr; s=sum(np.sin(2*np.pi*f*d*tt+d) for d in (1,1.003,.997,2.001)); return lp(s,2200)*np.minimum(tt/.5,1)*np.minimum((L-tt)/.5,1)
def pluck(f,L=.5): n=int(L*sr); tt=np.arange(n)/sr; s=np.sin(2*np.pi*f*tt)+.5*np.sin(2*np.pi*2*f*tt)*np.exp(-tt*8)+.25*np.sin(2*np.pi*3*f*tt)*np.exp(-tt*12); return s*np.exp(-tt*5)*np.minimum(tt/.004,1)
def sub(f,L): n=int(L*sr); tt=np.arange(n)/sr; return np.tanh(1.6*np.sin(2*np.pi*f*tt))*np.exp(-tt*2)*np.minimum(tt/.01,1)
K,C,Hh=nz(kick()),nz(clap()),nz(hat())
ch=[[48,52,55],[43,47,50],[45,48,52],[41,45,48]]   # C G Am F  (warm, hopeful)
mel=[0,2,1,2, 0,1,2,1]
mus=np.zeros(N)
for k in range(int(D/bar)+2):
    t0=k*bar; c=ch[k%4]
    for m in c: add(mus,pad(hz(m+12),bar+.3),t0,.045)
    add(mus,sub(hz(c[0]-12),b*1.8),t0,.3); add(mus,sub(hz(c[0]-12),b*.9),t0+2.5*b,.2)
    for e in range(8): add(mus,pluck(hz(c[mel[e]]+24)),t0+e*b/2,.09)
    if k>=1:
        for q in (0,1.5,2,3.5 if k%2 else 2.75): add(mus,K,t0+q*b,.5)
        for q in (1,3): add(mus,C,t0+q*b,.28)
        for e in range(8): add(mus,Hh,t0+e*b/2+ (b/4 if e%2 else 0)*0,.08)
mus*=np.minimum(t/.05,1)*np.clip((D-t)/0.8,0,1)
v,_=sf.read('c25/vclean.wav',dtype='float32'); voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
e=lp(np.abs(voice),7)*6; mus*=1-np.clip(e,0,.45)
def whoosh(L=.35,up=True):
    n=int(L*sr); x=rng.standard_normal(n); y=np.zeros(n)
    for i in range(0,n,512):
        p=i/n; f=300+5000*(p if up else 1-p); y[i:i+512]=bp(x[i:i+512],max(f*.5,80),min(f*1.6,16000))
    return y*np.sin(np.pi*np.arange(n)/n)**2
def impact(): n=int(1.0*sr); tt=np.arange(n)/sr; return np.tanh(2*np.sin(2*np.pi*(38+80*np.exp(-tt*8))*tt))*np.exp(-tt*3.5)+.35*lp(rng.standard_normal(n),3000)*np.exp(-tt*14)
def pop(): n=int(.1*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(900-400*tt/.1)*tt)*np.exp(-tt*40)
def bubble(): n=int(.15*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*np.cumsum(500+1400*tt/.15)/sr)*np.exp(-tt*25)
def ding(): n=int(1.0*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*1568*tt)+.5*np.sin(2*np.pi*2093*tt)+.3*np.sin(2*np.pi*3136*tt))*np.exp(-tt*5)
def scan(L=1.2): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(500+1500*tt/L)/sr)*.3+bp(rng.standard_normal(n),3000,9000)*.15)*np.sin(np.pi*tt/L)
def beeps(L=2.5): y=np.zeros(int(L*sr)); n=int(.08*sr); tt=np.arange(n)/sr; bb=np.sin(2*np.pi*1000*tt)*np.sin(np.pi*tt/.08)
def tick(): n=int(.03*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),2500,6000)*np.exp(-tt*200)
def wave(L=1.5): n=int(L*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(180+60*np.sin(2*np.pi*3*tt))*tt)*np.sin(np.pi*tt/L)*.6+lp(rng.standard_normal(n),600)*np.sin(np.pi*tt/L)*.4
def riser(L=1.0): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(200+1800*(tt/L)**2)/sr)*.4+hp(rng.standard_normal(n),3000)*.6)*(tt/L)**2
def zap(): n=int(.25*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*np.cumsum(2400-2000*tt/.25)/sr)*np.exp(-tt*10)
sfx=np.zeros(N); g=lambda d:10**(d/20)
for i,(a,b_,k,p) in enumerate(SEG[1:]): add(sfx,nz(whoosh(.35,i%2==0)),a-.12,g(-18))
for a,b_,l1,l2,y in TITLES: add(sfx,nz(pop()),a+.03,g(-22)); add(sfx,nz(pop()),a+.15,g(-25))
for a,b_,items in ICONS:
    for j in range(len(items)): add(sfx,nz(bubble()),a+j*.12,g(-20))
for a,b_,k,p in SEG:
    if k in ("EH","EC"): add(sfx,nz(scan(1.2)),a+.1,g(-21)); add(sfx,nz(wave(1.8)),a+.3,g(-22))
    if k=="TM":
        for j in range(int((b_-a-.4)/.5)): add(sfx,nz(tick()),a+.3+j*.5,g(-22))
    if k=="A":
        add(sfx,nz(wave(2.5)),a+.2,g(-20))
        for j in range(6): add(sfx,nz(zap()),a+(1.2 if p['shot']==1 else .2)+j*.55,g(-27))
add(sfx,nz(ding()),3.6+.9,g(-18)); add(sfx,nz(ding()),36.57+3.0,g(-17))
for c in (0.15,32.9): add(sfx,nz(impact()),c,g(-15))
add(sfx,nz(riser(1.0)),32.9-1.0,g(-20)); add(sfx,nz(riser(1.0)),13.83-1.0,g(-23))
vr=np.sqrt((voice[int(1*sr):int(50*sr)]**2).mean()); mr=np.sqrt((mus[int(1*sr):int(50*sr)]**2).mean())
mix=voice+mus*vr/(mr+1e-9)*g(-14)+sfx; mix=mix/(np.abs(mix).max()+1e-9)*.95
sf.write('c25/mix18.wav',np.stack([mix,mix],1).astype(np.float32),sr); print('ok',D)
