import sys, re
sys.argv=['x','c12','stills','0']
src=open('scripts/style14.py').read(); src=src[:src.index('def seg_at')]
exec(src)
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
sr=44100; D=END; N=int(D*sr); t=np.arange(N)/sr; rng=np.random.default_rng(11)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def add(buf,x,at,g=1.0):
    i=int(at*sr); j=min(len(buf),i+len(x))
    if 0<=i<len(buf) and j>i: buf[i:j]+=x[:j-i]*g
def nz(x): return x/(np.abs(x).max()+1e-9)
BPM=140; b=60/BPM; bar=4*b   # energetic trap / hybrid
chords=[[50,53,57],[46,50,53],[48,52,55],[45,49,52]]   # Dm Bb C A
def kick(): n=int(.45*sr); tt=np.arange(n)/sr; return np.tanh(2.5*np.sin(2*np.pi*(42+130*np.exp(-tt*30))*tt)*np.exp(-tt*6))
def snare(): n=int(.3*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),1200,7000)*np.exp(-tt*16)*.8+np.sin(2*np.pi*200*tt)*np.exp(-tt*30)*.5
def hat(): n=int(.035*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),8500)*np.exp(-tt*120)
def brass(f,L): n=int(L*sr); tt=np.arange(n)/sr; s=sum((2*((f*d*tt)%1)-1) for d in (1,1.007,.993)); return lp(s,2200)*np.minimum(tt/.02,1)*np.exp(-tt*2.5)
K,Sn,Hh=nz(kick()),nz(snare()),nz(hat())
mus=np.zeros(N)
for k in range(int(D/bar)+1):
    t0=k*bar; ch=chords[k%4]
    for q in (0,1.5,2.75): add(mus,K,t0+q*b,.7)
    for q in (1,3): add(mus,Sn,t0+q*b,.45)
    for e in range(16):
        roll=(k%2==1 and e>=12)
        add(mus,Hh,t0+e*b/4,.13 if e%2==0 else .08)
        if roll: add(mus,Hh,t0+e*b/4+b/8,.09)
    for e,dur in ((0,1.0),(1.5,0.5),(2.5,1.4)):
        for m in ch: add(mus,brass(hz(m+12),dur*b),t0+e*b,.05)
    nb=int(b*1.6*sr); tb=np.arange(nb)/sr; add(mus,np.tanh(3*np.sin(2*np.pi*hz(ch[0]-24)*tb))*np.exp(-tb*1.8),t0,.35)
    nb=int(b*.9*sr); tb=np.arange(nb)/sr; add(mus,np.tanh(3*np.sin(2*np.pi*hz(ch[0]-24)*tb))*np.exp(-tb*3),t0+2.75*b,.3)
mus*=np.minimum(t/.15,1)*np.clip((D-t)/1.0,0,1)

# --- voice cut by REM with 15 ms crossfades
v,_=sf.read('c12/vclean.wav',dtype='float32')
keep=[(0.50,50.35),(50.72,100.05)]; xf=int(.015*sr); out=np.zeros(0,np.float32)
for a,b_ in keep:
    seg=v[int(a*sr):int(b_*sr)].copy()
    if len(out): r=np.linspace(0,1,xf); out[-xf:]=out[-xf:]*(1-r)+seg[:xf]*r; seg=seg[xf:]
    out=np.concatenate([out,seg])
voice=np.zeros(N); voice[:min(N,len(out))]=out[:N]
e=lp(np.abs(voice),7)*6; mus*=1-np.clip(e,0,.5)
def O(ts): return ts-0.50 if ts<50.5 else ts-0.87
def whoosh(L=.35,up=True):
    n=int(L*sr); x=rng.standard_normal(n); y=np.zeros(n)
    for i in range(0,n,512):
        p=i/n; f=300+4500*(p if up else 1-p); y[i:i+512]=bp(x[i:i+512],max(f*.5,80),min(f*1.6,16000))
    return y*np.sin(np.pi*np.arange(n)/n)**2
def impact(): n=int(1.0*sr); tt=np.arange(n)/sr; return np.tanh(2*np.sin(2*np.pi*(40+80*np.exp(-tt*8))*tt))*np.exp(-tt*3.5)+.4*lp(rng.standard_normal(n),3000)*np.exp(-tt*14)
def riser(L=1.0): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(200+1800*(tt/L)**2)/sr)*.4+hp(rng.standard_normal(n),3000)*.6)*(tt/L)**2
def cash(): n=int(.5*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*2637*tt)+np.sin(2*np.pi*3520*tt))*np.exp(-tt*9)*.5+hp(rng.standard_normal(n),4000)*np.exp(-tt*30)*.5
def pop(): n=int(.1*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(900-400*tt/.1)*tt)*np.exp(-tt*40)
def blip(f=1800): n=int(.08*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*f*tt)*np.exp(-tt*50)
def scan(L=1.2): n=int(L*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*(600+500*np.sin(2*np.pi*3*tt))*tt)*.3*np.sin(np.pi*tt/L)+bp(rng.standard_normal(n),2000,6000)*.15*np.sin(np.pi*tt/L)
def ding(): n=int(.8*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*1568*tt)+.6*np.sin(2*np.pi*2349*tt))*np.exp(-tt*5)
sfx=np.zeros(N); g=lambda d:10**(d/20)
for i,(a,b_,k,p) in enumerate(SEG[1:]): add(sfx,nz(whoosh(.35,i%2==0)),O(a)-.12,g(-19))
for a,b_,sm,big,nn in CAPS: add(sfx,nz(pop()),O(a),g(-23))
for c in (6.45,81.40): add(sfx,nz(impact()),O(c),g(-14))
for c in (58.75+1.5,69.80+1.5): add(sfx,nz(impact()),O(c),g(-15)); add(sfx,nz(cash()),O(c)+.05,g(-16))
for c in (58.75+1.1,69.80+1.1): add(sfx,nz(whoosh(.25,True)),O(c),g(-20))
add(sfx,nz(scan(1.2)),O(19.10),g(-22)); add(sfx,nz(ding()),O(23.65+1.8),g(-20))
for j in range(5): add(sfx,nz(blip(1600+j*150)),O(33.10+0.35+j*0.35),g(-19)); add(sfx,nz(blip(1600+j*150)),O(84.55+0.35+j*1.6),g(-19))
add(sfx,nz(riser(1.0)),O(4.40)-1.0,g(-21)); add(sfx,nz(riser(1.2)),SPEECH_OUT-1.2,g(-20))
add(sfx,nz(impact()),SPEECH_OUT,g(-14)); add(sfx,nz(ding()),SPEECH_OUT+0.85,g(-18)); add(sfx,nz(pop()),SPEECH_OUT+1.45,g(-20))
vr=np.sqrt((voice[int(1*sr):int(90*sr)]**2).mean()); mr=np.sqrt((mus[int(1*sr):int(90*sr)]**2).mean())
mus_g=mus*vr/(mr+1e-9)*g(-14)
ce=int(SPEECH_OUT*sr); mus_g[ce:]*=g(6)   # music lifts on the end card
mix=voice+mus_g+sfx; mix=mix/(np.abs(mix).max()+1e-9)*.95
sf.write('c12/mix14.wav',np.stack([mix,mix],1).astype(np.float32),sr); print('ok',D)
