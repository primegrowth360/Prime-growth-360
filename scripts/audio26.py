"""Energetic EDM/trap-pop bed at 120 BPM (bar = 2 s, so every 4 s lands on a downbeat with the video flash)
+ a DIFFERENT beat SFX every 4 s + whooshes on cuts + caption pops."""
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
import json, os
WD='c27'; src=open('scripts/style26.py').read()
exec(src[src.index('TMAP ='):src.index('END =')])
END=round(TM(99.0),2)+1.0
SEG=None; card_doc=card_calcium=card_shows=card_follow=card_end=None
exec(src[src.index('SEG = ['):src.index('_ids =')])
import re
exec(src[src.index('CAPS_SRC = ['):src.index('def captions')])
END=round(TM(99.0),2)+1.0; sr=44100; D=END; N=int(D*sr); t=np.arange(N)/sr; rng=np.random.default_rng(7)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=sr,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=sr,output='sos'),x)
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=sr,output='sos'),x)
def hz(m): return 440*2**((m-69)/12)
def add(buf,x,at,g=1.0):
    i=int(at*sr); j=min(len(buf),i+len(x))
    if 0<=i<len(buf) and j>i: buf[i:j]+=x[:j-i]*g
def nz(x): return x/(np.abs(x).max()+1e-9)
def env(n,a,d): tt=np.arange(n)/sr; return np.minimum(tt/a,1)*np.exp(-tt*d)
BPM=122; b=60/BPM; bar=4*b
def kick(): n=int(.45*sr); tt=np.arange(n)/sr; return np.tanh(3*np.sin(2*np.pi*(48+140*np.exp(-tt*35))*tt)*np.exp(-tt*6))+.3*hp(rng.standard_normal(n),4000)*np.exp(-tt*300)
def clap(): n=int(.3*sr); tt=np.arange(n)/sr; x=rng.standard_normal(n); e=sum(np.exp(-np.clip(tt-o,0,None)*40)*(tt>=o) for o in (0,.01,.022)); return bp(x,900,8000)*e
def hat(L=.04): n=int(L*sr); tt=np.arange(n)/sr; return hp(rng.standard_normal(n),8000)*np.exp(-tt*(100 if L<.1 else 18))
def saw(f,n): tt=np.arange(n)/sr; return sum((2*((f*d*tt+ph)%1)-1) for d,ph in ((1,0),(1.006,.3),(.994,.6)))/3
def stab(f,L): n=int(L*sr); return lp(saw(f,n),3500)*env(n,.003,9)
def bass(f,L): n=int(L*sr); tt=np.arange(n)/sr; return np.tanh(2.5*(np.sin(2*np.pi*f*tt)+.4*saw(f,n)))*env(n,.004,7)
def lead(f,L): n=int(L*sr); tt=np.arange(n)/sr; return lp(saw(f,n)+.5*np.sign(np.sin(2*np.pi*f*2*tt)),5000)*env(n,.005,6)
K,C=nz(kick()),nz(clap()); Hc,Ho=nz(hat()),nz(hat(.18))
prog=[[50,53,57],[46,50,53],[41,45,48],[48,52,55]]   # Dm Bb F C (cinematic pulse)
mus=np.zeros(N)
for k in range(int(D/bar)+2):
    t0=k*bar; c=prog[k%4]; drop=True
    for e in range(4):                                       # four-on-the-floor
        add(mus,K,t0+e*b,.62 if drop else (.4 if e==0 else 0))
    if drop:
        for e in (1,3): add(mus,C,t0+e*b,.36)
        for e in range(8): add(mus,Ho if e%2 else Hc,t0+e*b/2+(b/2 if False else 0)+(0 if e%2==0 else 0),.07 if e%2 else .05)
        for e in range(16): add(mus,Hc,t0+e*b/4,.035)
        for e in range(8): add(mus,bass(hz(c[0]-12+(12 if e in (3,7) else 0)),b/2),t0+e*b/2+b/4,.33)   # off-beat pumping bass
        for e in (0,1.5,3): 
            for m in c: add(mus,stab(hz(m+12),.25),t0+e*b,.06)
        mel=[c[2]+12,c[1]+12,c[0]+12,c[1]+12,c[2]+12,c[0]+24,c[2]+12,c[1]+12]
        if (k//4)%2==1:
            for e,m in enumerate(mel): add(mus,lead(hz(m+12),b/2),t0+e*b/2,.04)
    else:
        for m in c: add(mus,stab(hz(m+12),.4),t0,.05)
# sidechain pump
pump=np.ones(N); 
for k in range(int(D/b)+1):
    i=int(k*b*sr); n=int(.22*sr); seg=1-.55*np.exp(-np.arange(n)/sr*14); j=min(N,i+n); pump[i:j]=np.minimum(pump[i:j],seg[:j-i])
mus*=pump
def riser(L=1.0): n=int(L*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(200+2200*(tt/L)**2)/sr)*.4+hp(rng.standard_normal(n),3000)*.6)*(tt/L)**2

# cinematic warm pad under the whole track (Am F C G), slow attack
pad=np.zeros(N)
for k in range(int(D/bar)+2):
    c=prog[k%4]; n=int(bar*sr*1.05); tt=np.arange(n)/sr
    x=sum(np.sin(2*np.pi*hz(m)*tt)+.35*np.sin(2*np.pi*hz(m)*2.003*tt) for m in c)
    add(pad,x*np.minimum(tt/.6,1)*np.minimum((n/sr-tt)/.3,1),k*bar,1)
pad=lp(pad,1800); mus+=nz(pad)*.12
mus*=np.minimum(t/.05,1)*np.clip((D-t)/0.8,0,1)
v,_vsr=sf.read('c27/vtight.wav',dtype='float32'); v=v.mean(1) if v.ndim>1 else v
if _vsr!=sr:
    from scipy.signal import resample_poly; from math import gcd; _g=gcd(sr,_vsr); v=resample_poly(v,sr//_g,_vsr//_g)
v=v[int(0.04*sr):]   # processing-chain latency measured vs camera audio
voice=np.zeros(N); voice[:min(N,len(v))]=v[:N]
e_=lp(np.abs(voice),7)*6; mus*=1-np.clip(e_,0,.25)
# ---------- 17 different beat SFX, one every 4 s ----------
def whoosh(L=.35,up=True):
    n=int(L*sr); x=rng.standard_normal(n); y=np.zeros(n)
    for i in range(0,n,512):
        p=i/n; f=300+5000*(p if up else 1-p); y[i:i+512]=bp(x[i:i+512],max(f*.5,80),min(f*1.6,16000))
    return y*np.sin(np.pi*np.arange(n)/n)**2
def s_boom(): n=int(1.4*sr); tt=np.arange(n)/sr; return np.tanh(2.5*np.sin(2*np.pi*(35+90*np.exp(-tt*6))*tt))*np.exp(-tt*2.5)+.3*lp(rng.standard_normal(n),2500)*np.exp(-tt*10)
def s_revcym(): n=int(1.0*sr); tt=np.arange(n)/sr; return (hp(rng.standard_normal(n),5000)*(tt/1.0)**3)
def s_glitch():
    y=np.zeros(int(.5*sr))
    for k in range(8): n=int(.03*sr); f=rng.choice([300,800,1600,2400]); tt=np.arange(n)/sr; y[int(k*.055*sr):int(k*.055*sr)+n]+=np.sign(np.sin(2*np.pi*f*tt))*.6
    return y
def s_laser(): n=int(.45*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*np.cumsum(3000*np.exp(-tt*9)+120)/sr)*np.exp(-tt*6)
def s_shutter(): n=int(.25*sr); tt=np.arange(n)/sr; x=rng.standard_normal(n); return bp(x,1500,9000)*(np.exp(-tt*80)+.7*np.exp(-np.clip(tt-.07,0,None)*90)*(tt>.07))
def s_subdrop(): n=int(1.2*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*np.cumsum(110*np.exp(-tt*2.2)+28)/sr)*np.exp(-tt*1.8)
def s_whit(): return np.concatenate([whoosh(.4,True)*.8, s_boom()[:int(.6*sr)]])
def s_snareroll():
    y=np.zeros(int(.9*sr))
    for k in range(12): add_=nz(clap())*(.3+.7*k/12); i=int(k*.06*sr); y[i:i+len(add_)][:len(y)-i]+=add_[:len(y)-i]
    return y
def s_clang(): n=int(1.2*sr); tt=np.arange(n)/sr; return sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*d) for f,d in ((523,3),(1381,4),(2217,5),(3150,7)))
def s_tapestop(): n=int(.7*sr); tt=np.arange(n)/sr; f=hz(57)*(1-tt/.7)**2; return lp(np.sign(np.sin(2*np.pi*np.cumsum(f)/sr)),3000)*(1-tt/.7)
def s_scratch(): n=int(.45*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),600,3000)*np.abs(np.sin(2*np.pi*7*tt))*np.sin(np.pi*tt/.45)
def s_bellhit(): n=int(1.6*sr); tt=np.arange(n)/sr; return sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*d)*w for f,d,w in ((880,2,1),(1760,3,.5),(2637,4,.3)))
def s_stab(): return nz(sum(stab(hz(m),.5) for m in (57,60,64,69)))
def s_clapstack(): y=np.zeros(int(.6*sr)); [y.__setitem__(slice(int(o*sr),int(o*sr)+len(C)), y[int(o*sr):int(o*sr)+len(C)]+C[:len(y)-int(o*sr)]) for o in (0,.0,.03)]; return y
def s_swell():
    n=int(1.1*sr); tt=np.arange(n)/sr; x=saw(hz(45),n)+saw(hz(52),n); y=np.zeros(n)
    for i in range(0,n,2048): y[i:i+2048]=lp(x[i:i+2048],400+4000*(i/n)**2)
    return y*(tt/1.1)**2
def s_punch(): n=int(.5*sr); tt=np.arange(n)/sr; return np.tanh(4*np.sin(2*np.pi*(60+300*np.exp(-tt*40))*tt))*np.exp(-tt*9)+.5*hp(rng.standard_normal(n),2000)*np.exp(-tt*60)
def s_coin(): n=int(.6*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*988*tt)*(tt<.08)+np.sin(2*np.pi*1319*tt)*(tt>=.08))*np.exp(-tt*6)
SFX=[("boom",s_boom,-14,0),("revcym",s_revcym,-19,-1.0),("glitch",s_glitch,-22,0),("laser",s_laser,-21,0),("shutter",s_shutter,-17,0),
     ("subdrop",s_subdrop,-15,0),("whoosh-hit",s_whit,-17,-.4),("snareroll",s_snareroll,-21,-.9),("clang",s_clang,-22,0),("tapestop",s_tapestop,-22,0),
     ("scratch",s_scratch,-20,0),("bell",s_bellhit,-21,0),("stab",s_stab,-19,0),("clapstack",s_clapstack,-19,0),("swell",s_swell,-21,-1.1),("punch",s_punch,-16,0),("coin",s_coin,-21,0)]
_o=["boom","revcym","whoosh-hit","subdrop","shutter","swell","punch","snareroll","bell","stab","clang","clapstack","laser","glitch","tapestop","scratch","coin"]
SFX=sorted(SFX,key=lambda x:_o.index(x[0]))
def s_braam():
    n=int(1.8*sr); tt=np.arange(n)/sr; x=sum(saw(hz(m),n) for m in (28,35,40)); y=np.zeros(n)
    for i in range(0,n,2048): y[i:i+2048]=lp(x[i:i+2048],250+1800*np.exp(-i/sr*1.5))
    return np.tanh(2*y)*np.minimum(tt/.03,1)*np.exp(-tt*1.2)
def s_taiko(): n=int(.9*sr); tt=np.arange(n)/sr; return np.tanh(3*np.sin(2*np.pi*(70+60*np.exp(-tt*20))*tt))*np.exp(-tt*5)+.4*lp(rng.standard_normal(n),900)*np.exp(-tt*25)
def s_heart(): y=np.zeros(int(1.0*sr)); k=nz(kick())[:int(.3*sr)]; y[:len(k)]+=k; o=int(.22*sr); y[o:o+len(k)]+=k[:len(y)-o]*.7; return lp(y,400)
def s_shing(): n=int(1.0*sr); tt=np.arange(n)/sr; return (hp(rng.standard_normal(n),6000)*np.exp(-tt*30)*.5+sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*4) for f in (3200,4700,6100))*.4)
def s_timpani():
    y=np.zeros(int(1.3*sr))
    for k in range(10):
        n=int(.25*sr); tt=np.arange(n)/sr; h=np.sin(2*np.pi*(65+15*np.exp(-tt*20))*tt)*np.exp(-tt*8)*(.3+.7*k/9); i=int(k*.07*sr); y[i:i+n]+=h[:len(y)-i]
    return y
def s_metal(): n=int(1.4*sr); tt=np.arange(n)/sr; return sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*d) for f,d in ((187,3),(431,4),(797,5),(1213,6),(2011,8)))+.6*hp(rng.standard_normal(n),3000)*np.exp(-tt*40)
def s_revhit(): return np.concatenate([nz(s_revcym())*.7, nz(s_boom())])
def s_swellhit(): return np.concatenate([nz(s_swell())*.6, nz(s_taiko())])
def s_impact(): n=int(2.0*sr); tt=np.arange(n)/sr; return nz(np.tanh(3*np.sin(2*np.pi*(40+120*np.exp(-tt*10))*tt))*np.exp(-tt*2))+.35*nz(lp(rng.standard_normal(n),1500))*np.exp(-tt*3)
def s_sparkle():
    n=int(1.2*sr); tt=np.arange(n)/sr; y=np.zeros(n)
    for k,m in enumerate((84,88,91,96,100,103)): i=int(k*.05*sr); x=np.sin(2*np.pi*hz(m)*tt[:n-i])*np.exp(-tt[:n-i]*5); y[i:]+=x
    return y
def s_harp():
    n=int(1.6*sr); tt=np.arange(n)/sr; y=np.zeros(n)
    for k,m in enumerate((65,69,72,77,81,84,89,93)): i=int(k*.045*sr); y[i:]+=np.sin(2*np.pi*hz(m)*tt[:n-i])*np.exp(-tt[:n-i]*3)*(1+.5*np.sin(2*np.pi*hz(m)*2*tt[:n-i]))
    return y
def s_tomfill():
    y=np.zeros(int(.9*sr))
    for k,f in enumerate((220,180,150,120,95,75)): n=int(.2*sr); tt=np.arange(n)/sr; i=int(k*.11*sr); y[i:i+n]+=(np.sin(2*np.pi*(f+80*np.exp(-tt*30))*tt)*np.exp(-tt*14))[:len(y)-i]
    return y
def s_glass(): n=int(1.2*sr); tt=np.arange(n)/sr; return sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*d) for f,d in ((2093,4),(3136,5),(4699,7),(5274,9)))+.4*hp(rng.standard_normal(n),5000)*np.exp(-tt*50)
def s_thunder(): n=int(2.2*sr); tt=np.arange(n)/sr; return lp(rng.standard_normal(n),220)*np.exp(-tt*1.6)*(1+2*np.exp(-tt*8))
def s_vinyl(): n=int(.8*sr); tt=np.arange(n)/sr; f=hz(64)*(1-tt/.8)**1.5; return lp(np.sin(2*np.pi*np.cumsum(f)/sr)+.5*np.sign(np.sin(2*np.pi*np.cumsum(f*1.5)/sr)),2500)*(1-tt/.8)
def s_riserhit(): return np.concatenate([nz(riser(.9))*.6, nz(s_punch())])
def s_brass(): n=int(.9*sr); tt=np.arange(n)/sr; x=sum(saw(hz(m),n) for m in (53,57,60,65)); return np.tanh(2*lp(x,2200))*np.minimum(tt/.02,1)*np.exp(-tt*3)
def s_laserdrop(): n=int(.8*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*np.cumsum(1800*np.exp(-tt*6)+40)/sr)*np.exp(-tt*3)+.6*nz(s_subdrop()[:n])
def s_chimeboom(): return nz(s_glass())*.5+np.concatenate([nz(s_boom())[:int(1.2*sr)]])[:int(1.2*sr)]
def s_clapboom(): y=nz(s_boom())[:int(1.0*sr)].copy(); y[:len(C)]+=C*.8; return y
def s_engine():
    n=int(1.3*sr); tt=np.arange(n)/sr; f=40+90*np.minimum(tt/0.7,1)**1.5; ph=np.cumsum(f)/sr
    x=np.sign(np.sin(2*np.pi*ph))*.5+np.sin(2*np.pi*ph*2)*.4+lp(rng.standard_normal(n),900)*.4*(1+np.sin(2*np.pi*ph))
    return lp(np.tanh(2*x),2500)*np.minimum(tt/.05,1)*np.exp(-np.clip(tt-0.9,0,None)*6)
def s_screech(): n=int(.9*sr); tt=np.arange(n)/sr; return (np.sin(2*np.pi*np.cumsum(2400+300*np.sin(2*np.pi*13*tt))/sr)*.6+bp(rng.standard_normal(n),1800,4000)*.5)*np.sin(np.pi*tt/.9)
def s_passby():
    n=int(1.4*sr); tt=np.arange(n)/sr; c=tt/1.4; f=110*(1.25-0.5*c); x=np.sign(np.sin(2*np.pi*np.cumsum(f)/sr))
    return lp(x,1800)*np.exp(-((c-.45)/.22)**2)
def s_blowoff(): n=int(.7*sr); tt=np.arange(n)/sr; return bp(rng.standard_normal(n),2500,9000)*np.exp(-tt*6)*np.minimum(tt/.01,1)+.4*np.sin(2*np.pi*np.cumsum(1500*np.exp(-tt*8)+300)/sr)*np.exp(-tt*8)
def s_gong(): n=int(2.0*sr); tt=np.arange(n)/sr; return sum(np.sin(2*np.pi*f*tt+.3*np.sin(2*np.pi*3*tt))*np.exp(-tt*d) for f,d in ((98,1.2),(147,1.6),(233,2.2),(311,2.8),(415,3.5)))
def s_gearclick(): y=np.zeros(int(1.0*sr)); n=int(.04*sr); y[:n]+=hp(rng.standard_normal(n),3000)*np.exp(-np.arange(n)/sr*120); b=nz(s_taiko())[:int(.8*sr)]; y[int(.06*sr):int(.06*sr)+len(b)]+=b; return y
def s_slam(): n=int(1.0*sr); tt=np.arange(n)/sr; return np.tanh(3*lp(rng.standard_normal(n),600)*np.exp(-tt*9))+.5*sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*7) for f,d in ((140,0),(260,0)))
def s_zap(): n=int(.5*sr); tt=np.arange(n)/sr; return np.sign(np.sin(2*np.pi*np.cumsum(900+700*np.sin(2*np.pi*40*tt))/sr))*np.exp(-tt*9)*.6
def s_revboom(): x=nz(s_boom())[:int(1.0*sr)]; return np.concatenate([x[::-1]*.7, nz(s_slam())])
def s_snarestack(): y=nz(kick())[:int(.5*sr)].copy(); y[:len(C)]+=C[:len(y)]*1.0; return y
def s_subpulse(): n=int(1.2*sr); tt=np.arange(n)/sr; return np.sin(2*np.pi*42*tt)*np.exp(-tt*2.5)*(0.6+0.4*np.sign(np.sin(2*np.pi*8*tt)))
def s_hornhit(): n=int(.9*sr); tt=np.arange(n)/sr; x=sum(saw(hz(m),n) for m in (52,59,64,67)); return np.tanh(2.5*lp(x,3000))*np.minimum(tt/.01,1)*np.exp(-tt*4)
MOV3=[("engine",s_engine,-13,-.5),("screech",s_screech,-19,0),("passby",s_passby,-14,-.5),("gong",s_gong,-14,0),("blowoff",s_blowoff,-17,0),
      ("gearclick",s_gearclick,-13,0),("revboom",s_revboom,-14,-1.0),("zap",s_zap,-21,0),("slam",s_slam,-13,0),("hornhit",s_hornhit,-16,0),("subpulse",s_subpulse,-12,0),("snarestack",s_snarestack,-14,0)]
def _t(L): n=int(L*sr); return n,np.arange(n)/sr
def s_phonering(): n,tt=_t(1.0); return (np.sin(2*np.pi*1200*tt)+np.sin(2*np.pi*1500*tt))*(np.sin(2*np.pi*20*tt)>0)*(tt<.8)*np.exp(-tt*1.5)*.5
def s_ping(): n,tt=_t(.8); return (np.sin(2*np.pi*1568*tt)*(tt<.1)+np.sin(2*np.pi*2093*tt)*(tt>=.1))*np.exp(-tt*5)
def s_cashreg():
    n,tt=_t(1.1); bell=sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*d) for f,d in ((2637,4),(3520,5),(5274,7)))*(tt>.12)
    clk=bp(rng.standard_normal(n),1500,6000)*np.exp(-tt*60)*1.5; return clk+bell*.6
def s_typeding():
    y=np.zeros(int(1.2*sr))
    for k in range(5): n=int(.03*sr); y[int(k*.07*sr):int(k*.07*sr)+n]+=hp(rng.standard_normal(n),2500)*np.exp(-np.arange(n)/sr*150)
    n,tt=_t(.8); o=int(.38*sr); y[o:o+n]+=np.sin(2*np.pi*2794*tt)*np.exp(-tt*4)*.7; return y
def s_alarmbell(): n,tt=_t(1.0); return np.sign(np.sin(2*np.pi*2400*tt))*(np.sin(2*np.pi*28*tt)>0)*np.exp(-tt*2.5)*.35+hp(rng.standard_normal(n),5000)*np.exp(-tt*3)*.2
def s_flashpop(): n,tt=_t(.6); return bp(rng.standard_normal(n),3000,12000)*np.exp(-tt*25)+np.sin(2*np.pi*np.cumsum(4000*np.exp(-tt*20)+200)/sr)*np.exp(-tt*10)*.5
def s_808(): n,tt=_t(1.6); return np.tanh(2*np.sin(2*np.pi*np.cumsum(55+80*np.exp(-tt*25))/sr))*np.exp(-tt*1.6)
def s_bubble(): n,tt=_t(.35); return np.sin(2*np.pi*np.cumsum(500+1800*tt/.35)/sr)*np.exp(-tt*12)
def s_kalimba(): n,tt=_t(1.2); return sum(np.sin(2*np.pi*hz(m)*tt)*np.exp(-tt*5)*w for m,w in ((81,1),(88,.5),(93,.3)))
def s_pluckchord(): n,tt=_t(.9); return lp(sum(saw(hz(m),n) for m in (69,72,76,81)),4000)*np.exp(-tt*7)
def s_orchhit(): n,tt=_t(1.3); x=sum(saw(hz(m),n) for m in (45,52,57,60,64,69)); return np.tanh(2*lp(x,4500))*np.minimum(tt/.008,1)*np.exp(-tt*3.5)+.5*lp(rng.standard_normal(n),3000)*np.exp(-tt*20)
def s_tabla(): n,tt=_t(.7); return np.sin(2*np.pi*np.cumsum(180+120*np.exp(-tt*30))/sr)*np.exp(-tt*6)+np.sin(2*np.pi*620*tt)*np.exp(-tt*14)*.5+bp(rng.standard_normal(n),800,4000)*np.exp(-tt*80)*.6
def s_dhol(): n,tt=_t(.9); return np.tanh(2.5*np.sin(2*np.pi*np.cumsum(70+90*np.exp(-tt*18))/sr))*np.exp(-tt*4)+bp(rng.standard_normal(n),1500,6000)*np.exp(-tt*70)*.8
def s_sitar():
    n,tt=_t(1.4); f=hz(62); x=np.zeros(n)
    for h in range(1,9): x+=np.sin(2*np.pi*f*h*tt*(1+.002*np.sin(2*np.pi*5*tt)))/h**.8*np.exp(-tt*(2+h*.6))
    return np.tanh(1.5*x)
def s_drop(): n,tt=_t(.5); return np.sin(2*np.pi*np.cumsum(1400*np.exp(-tt*25)+500)/sr)*np.exp(-tt*10)
def s_metsweep(): n,tt=_t(1.0); return bp(rng.standard_normal(n),2000,8000)*np.sin(np.pi*tt)**2*.7+np.sin(2*np.pi*np.cumsum(600+3000*tt)/sr)*np.sin(np.pi*tt)*.3
def s_zaprise(): n,tt=_t(.6); return np.sign(np.sin(2*np.pi*np.cumsum(200+2500*(tt/.6)**2)/sr))*(tt/.6)**1.5*.5
def s_wobble(): n,tt=_t(1.0); x=saw(hz(33),n); m=.5+.5*np.sin(2*np.pi*6*tt); return (lp(x,300)*(1-m)+lp(x,1800)*m)*np.exp(-tt*1.5)
def s_hey(): n,tt=_t(.35); x=saw(180,n); return (bp(x,600,900)+bp(x,1100,1500)*.7)*np.sin(np.pi*tt/.35)*2
def s_stompclap(): y=np.zeros(int(.7*sr)); k=nz(s_808())[:int(.4*sr)]; y[:len(k)]+=k*.8; o=int(.18*sr); y[o:o+len(C)]+=C[:len(y)-o]; return y
def s_uplift(): n,tt=_t(1.0); r=hp(rng.standard_normal(n),2000)*(tt/1.0)**2*.6; return np.concatenate([r,nz(s_orchhit())[:int(.8*sr)]])
def s_tick():
    y=np.zeros(int(1.0*sr)); n=int(.015*sr)
    for k in range(4): y[int(k*.25*sr):int(k*.25*sr)+n]+=bp(rng.standard_normal(n),2000 if k%2 else 3000,8000)*np.exp(-np.arange(n)/sr*300)
    return y
MOV4=[("phonering",s_phonering,-19,0),("ping",s_ping,-19,0),("typeding",s_typeding,-17,-.38),("dhol",s_dhol,-13,0),("pluckchord",s_pluckchord,-18,0),
      ("orchhit",s_orchhit,-14,0),("flashpop",s_flashpop,-19,0),("tabla",s_tabla,-15,0),("metsweep",s_metsweep,-20,-.5),("808",s_808,-12,0),
      ("bubble",s_bubble,-19,0),("cashreg",s_cashreg,-16,-.1),("alarmbell",s_alarmbell,-22,0),("kalimba",s_kalimba,-17,0),("tick",s_tick,-16,0),
      ("sitar",s_sitar,-16,0),("drop",s_drop,-18,0),("wobble",s_wobble,-15,0),("zaprise",s_zaprise,-22,-.6),("hey",s_hey,-18,0),
      ("stompclap",s_stompclap,-14,0),("uplift",s_uplift,-15,-1.0)]
def s_ecg():
    y=np.zeros(int(1.2*sr))
    for o in (0,.42):
        n,tt=_t(.16); y[int(o*sr):int(o*sr)+n]+=np.sin(2*np.pi*1000*tt)*np.minimum(tt/.005,1)*np.exp(-tt*8)
    return y
def s_scanbeam(): n,tt=_t(1.1); return (np.sin(2*np.pi*np.cumsum(300+1200*tt/1.1)/sr)*.5+bp(rng.standard_normal(n),3000,7000)*.3)*np.sin(np.pi*tt/1.1)**.5*(1+.5*np.sin(2*np.pi*30*tt))
def s_xrayclick(): n,tt=_t(.8); return hp(rng.standard_normal(n),1500)*np.exp(-tt*90)*1.2+np.tanh(2*np.sin(2*np.pi*np.cumsum(90+60*np.exp(-tt*20))/sr))*np.exp(-tt*5)*.8
def s_marimba(): n,tt=_t(1.0); return sum(np.sin(2*np.pi*hz(m)*tt)*np.exp(-tt*7)+.3*np.sin(2*np.pi*hz(m)*4*tt)*np.exp(-tt*20) for m in (74,81))
def s_pianohit(): n,tt=_t(1.6); return sum(sum(np.sin(2*np.pi*hz(m)*h*tt)/h**1.5 for h in range(1,6))*np.exp(-tt*2.5) for m in (50,57,62,65,69))*.4
def s_snap(): n,tt=_t(.3); return bp(rng.standard_normal(n),2000,7000)*np.exp(-tt*120)*1.5+np.sin(2*np.pi*1800*tt)*np.exp(-tt*60)*.4
def s_woodblock(): y=np.zeros(int(.6*sr)); n,tt=_t(.12); x=np.sin(2*np.pi*1150*tt)*np.exp(-tt*45); y[:n]+=x; o=int(.15*sr); y[o:o+n]+=x*.7; return y
def s_rimshot(): n,tt=_t(.5); return np.sin(2*np.pi*np.cumsum(330+200*np.exp(-tt*40))/sr)*np.exp(-tt*14)+bp(rng.standard_normal(n),1500,9000)*np.exp(-tt*45)
def s_cinehit(): n,tt=_t(1.6); x=sum(saw(hz(m),n) for m in (38,45,50)); return np.tanh(2*lp(x,1400))*np.minimum(tt/.01,1)*np.exp(-tt*2.2)+.8*np.sin(2*np.pi*36*tt)*np.exp(-tt*2.5)
def s_sparkrise(): n,tt=_t(.9); return sum(np.sin(2*np.pi*f*(1+tt)*tt)*(np.sin(2*np.pi*12*tt+k)>.6) for k,f in enumerate((2200,2900,3700)))*(tt/.9)*.4
MOV5=[("ecg",s_ecg,-19,0),("scanbeam",s_scanbeam,-21,-.3),("xrayclick",s_xrayclick,-14,0),("marimba",s_marimba,-17,0),("pianohit",s_pianohit,-14,0),
      ("snap",s_snap,-17,0),("cinehit",s_cinehit,-13,0),("woodblock",s_woodblock,-18,0),("rimshot",s_rimshot,-16,0),("sparkrise",s_sparkrise,-22,-.6),("ecg2",s_ecg,-30,9)]
MOV2=[("sparkle",s_sparkle,-17,0),("tomfill",s_tomfill,-14,-.6),("riserhit",s_riserhit,-14,-.9),("brass",s_brass,-15,0),("glass",s_glass,-20,0),
      ("thunder",s_thunder,-12,0),("harp",s_harp,-16,-.3),("vinyl",s_vinyl,-18,0),("laserdrop",s_laserdrop,-15,0),("chimeboom",s_chimeboom,-14,0),("clapboom",s_clapboom,-13,0),("braam",s_braam,-13,0)]
MOV=[("braam",s_braam,-13,0),("boom",s_boom,-13,0),("taiko",s_taiko,-13,0),("whoosh-hit",s_whit,-15,-.4),("revhit",s_revhit,-14,-1.0),
     ("metal",s_metal,-19,0),("subdrop",s_subdrop,-13,0),("heartbeat",s_heart,-12,0),("shing",s_shing,-21,0),("swellhit",s_swellhit,-15,-1.1),
     ("timpani",s_timpani,-15,-.6),("punch",s_punch,-14,0),("impact",s_impact,-13,0),("clang",s_clang,-21,0),("stab",s_stab,-17,0)]
sfx=np.zeros(N); g=lambda d:10**(d/20)
marks=[3*k for k in range(1,30) if 3*k<END-0.3]
SFX=MOV5[:10]
for m,(name,fn,db,off) in zip(marks,SFX):
    add(sfx,nz(fn()),m+off,g(db))
print('beat sfx', list(zip(marks,[s[0] for s in SFX])))
for i,(a,b_,k,p) in enumerate(SEG[1:]): add(sfx,nz(whoosh(.3,i%2==0)),a-.1,g(-20))
for a,b_,words in CAPS: 
    n=int(.08*sr); tt=np.arange(n)/sr; add(sfx,np.sin(2*np.pi*(900-400*tt/.08)*tt)*np.exp(-tt*45),a+.02,g(-28))
# card / row pop ticks
for a_,b_,k,p in SEG:
    if 'card' in p:
        for j in range(3):
            n=int(.12*sr); tt=np.arange(n)/sr; add(sfx,np.sin(2*np.pi*np.cumsum(700+1500*tt/.12)/sr)*np.exp(-tt*28),a_+.05+j*(b_-a_)/1.25*.22,g(-22))
add(sfx,nz(s_boom()),0.12,g(-15)); 
vr=np.sqrt((voice[int(1*sr):int((END-1)*sr)]**2).mean()); mr=np.sqrt((mus[int(1*sr):int((END-1)*sr)]**2).mean())
mix=voice+mus*vr/(mr+1e-9)*g(-7.0)+sfx; mix=np.tanh(mix/(np.abs(mix).max()+1e-9)*1.2)*.95
sf.write('c27/mix26b.wav',np.stack([mix,mix],1).astype(np.float32),sr); print('ok')
