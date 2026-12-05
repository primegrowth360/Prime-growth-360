"""Remove pauses from c10b/vclean.wav. Writes vtight.wav + tmap.json (list of [src_start, src_end, out_start])."""
import numpy as np, soundfile as sf, json, sys
WD=sys.argv[1]; a,sr=sf.read(f'{WD}/vclean.wav',dtype='float32')
if a.ndim>1: a=a.mean(1)
hop=int(.01*sr); e=np.array([np.sqrt((a[i:i+hop]**2).mean()) for i in range(0,len(a)-hop,hop)])
db=20*np.log10(e+1e-9); thr=np.percentile(db,95)-34
sil=db<thr; MINP=0.20; KEEP=0.07
segs=[]; i=0; n=len(sil)
while i<n:
    if sil[i]:
        j=i
        while j<n and sil[j]: j+=1
        if (j-i)*0.01>=MINP: segs.append((i*0.01,j*0.01))
        i=j
    else: i+=1
keep=[]; cur=0.0; dur=len(a)/sr
for s,e_ in segs:
    s2=s+KEEP/2 if s>0 else KEEP/2*0; e2=e_-KEEP/2 if e_<dur-0.01 else e_
    if s==0: s2=0.0; e2=max(0.0,e_-0.05)
    if s2>cur: keep.append((cur,s2))
    cur=e2
if cur<dur: keep.append((cur,dur))
out=[]; tmap=[]; t=0.0; F=int(.008*sr)
for s,e_ in keep:
    x=a[int(s*sr):int(e_*sr)].copy()
    if len(x)>2*F: x[:F]*=np.linspace(0,1,F); x[-F:]*=np.linspace(1,0,F)
    tmap.append([s,e_,t]); out.append(x); t+=len(x)/sr
y=np.concatenate(out); sf.write(f'{WD}/vtight.wav',y,sr)
json.dump(tmap,open(f'{WD}/tmap.json','w'))
print(f"src {dur:.2f}s -> {t:.2f}s, removed {dur-t:.2f}s in {len(segs)} pauses")
for s,e_ in segs: print(f"  pause {s:.2f}-{e_:.2f} ({e_-s:.2f})")
