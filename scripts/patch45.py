import cv2,numpy as np,sys
Y0,Y1,X0,X1=712,770,40,430
def fix(f):
    h=Y1-Y0; src=f[Y1:Y1+h, X0:X1][::-1].astype(np.float32)
    m=np.ones((h,X1-X0),np.float32); fe=8
    for k in range(fe):
        a=(k+1)/(fe+1); m[k,:]=np.minimum(m[k,:],a); m[-1-k,:]=np.minimum(m[-1-k,:],a); m[:,k]=np.minimum(m[:,k],a); m[:,-1-k]=np.minimum(m[:,-1-k],a)
    reg=f[Y0:Y1,X0:X1].astype(np.float32)
    f[Y0:Y1,X0:X1]=(reg*(1-m[...,None])+src*m[...,None]).astype(np.uint8); return f
if sys.argv[1]=='img':
    f=cv2.imread(sys.argv[2]); cv2.imwrite(sys.argv[3],fix(f))
else:
    cap=cv2.VideoCapture(sys.argv[2]); fps=cap.get(5); w=int(cap.get(3)); h=int(cap.get(4))
    out=cv2.VideoWriter(sys.argv[3],cv2.VideoWriter_fourcc(*'mp4v'),fps,(w,h))
    while True:
        ok,f=cap.read()
        if not ok: break
        out.write(fix(f))
    out.release()
