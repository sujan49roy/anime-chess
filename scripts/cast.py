"""Cuts the pictures for the opening out of the twelve character sheets.

    pip install opencv-python-headless numpy scipy
    python scripts/cast.py <folder with the sheets> public/characters

Each sheet (white king.png, black king.png, white queen.png, black queen.png and
so on, with the ivory bishop, knight, rook and pawn named without a colour) holds
six views. This cuts them from their backdrop and saves the three-quarter one.
"""
import cv2,numpy as np,sys,os
from scipy import ndimage as nd
S,OUT=os.path.join(sys.argv[1],''),sys.argv[2]

# Cutting the views out of a sheet
NAMES={('w','king'):'white king',('w','queen'):'white queen',('w','rook'):'rook',('w','bishop'):'bishop',('w','knight'):'knight',('w','pawn'):'pawn',**{('b',k):'black '+k for k in ('king','queen','rook','bishop','knight','pawn')}}
VIEWS=['front','rear','left','right','quarter','rearq']
def cells(im,top=104):
    # The pale divider lines give the exact cell edges.
    g=im.astype(np.float32).mean(2)
    def line(a,lo,hi,sharp): 
        s=a[lo:hi]; return lo+int(np.argmax(s))
    # vertical dividers are brown: column much darker than both neighbours
    col=g[120:1010].mean(0); dv=(np.roll(col,4)+np.roll(col,-4))/2-col
    v1=490+int(np.argmax(dv[490:530])); v2=930+int(np.argmax(dv[930:1000]))
    row=g[:,20:1500]; r=np.median(row,1); dr=r-(np.roll(r,5)+np.roll(r,-5))/2
    h1=385+int(np.argmax(dr[385:412])); h2=680+int(np.argmax(dr[680:706]))
    X=[(12,v1-4),(v1+4,v2-4),(v2+4,1524)]; Y=[(top-(2 if top<111 else 0),h1-3),(h1+(0 if top<111 else 3),h2-3)]
    return [(X[c],Y[r]) for r in range(2) for c in range(3)]
LABEL={'front':168,'rear':168,'left':168,'right':132,'quarter':116,'rearq':113}
def cut(im,box,view='front',dark=False,horse=False):
    (x0,x1),(y0,y1)=box; c=im[y0:y1,x0:x1]; H,W=c.shape[:2]
    lab=cv2.cvtColor(c,cv2.COLOR_BGR2LAB).astype(np.float32)
    yy,xx=np.mgrid[0:H,0:W]; xx=xx/W-.5; yy=yy/H-.5
    A=np.stack([np.ones_like(xx),xx,yy,xx*xx,yy*yy,xx*yy],-1)
    keep=np.zeros((H,W),bool); keep[12:-40,:28]=1; keep[12:-40,-28:]=1; keep[14:22,:]=1; keep[:46,:200]=0
    bg=np.zeros_like(lab)
    for _ in range(3):
        for k in range(3):
            w=np.linalg.lstsq(A[keep],lab[...,k][keep],rcond=None)[0]; bg[...,k]=A@w
        d=np.abs(lab-bg).max(2); keep=(d<4); keep[:46,:200]=0
    dl=lab[...,0]-bg[...,0]; dc=np.hypot(lab[...,1]-bg[...,1],lab[...,2]-bg[...,2])
    diff=np.sqrt((dl*.55)**2+(dc*1.6)**2)
    # A shadow only darkens the backdrop, and never by much.
    soft=nd.gaussian_filter(np.abs(cv2.Laplacian(lab[...,0],cv2.CV_32F,ksize=3)),1.2)
    low=np.arange(H)[:,None]>H*.86
    shadow=low&(dc<5)&(dl<0)&(dl>-95)&(soft<9)
    m=np.full((H,W),cv2.GC_PR_BGD,np.uint8); m[diff>9]=cv2.GC_PR_FGD; m[diff>26]=cv2.GC_FGD; m[(diff<2.2)&(nd.uniform_filter(diff,7)<2.6)]=cv2.GC_BGD
    m[shadow]=cv2.GC_BGD; lw=(LABEL[view]+(8 if horse and view=='quarter' else 0)) if not(horse and view=='left') else 146
    m[:(46 if view in('right','quarter','rearq') else 36),:lw]=cv2.GC_BGD; m[:1]=cv2.GC_BGD; m[-2:]=cv2.GC_BGD; m[:,:3]=cv2.GC_BGD; m[:,-3:]=cv2.GC_BGD
    cv2.grabCut(c,m,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
    f=(m==1)|(m==3)
    f=nd.binary_closing(f,iterations=1)|f
    l,n=nd.label(f,np.ones((3,3))); a=nd.sum(f,l,range(1,n+1)); big=l==(1+int(np.argmax(a)))
    near=nd.binary_dilation(big,iterations=4); f=big.copy()
    for i,s in enumerate(a,1):
        if s>12 and (near&(l==i)).any(): f|=l==i
    h,n=nd.label(~f)
    for i in range(1,n+1):
        q=h==i
        if q.sum()<70 or (diff[q].mean()>7 and q.sum()<900): f|=q
    # Backdrop seen through gaps, and the last of the floor shadow, eaten away from outside.
    gap=(diff<(6 if dark else 3.2))&(nd.uniform_filter(diff,5)<(7 if dark else 3.6)); l,n=nd.label(gap&f)
    for i in range(1,n+1):
        q=l==i
        if q.sum()>(18 if dark else 60): f&=~nd.binary_dilation(q,iterations=2)
    if dark:
        # Nothing in the midnight cast is as pale and grey as the backdrop.
        pale=(dc<9)&(dl>-34)&(lab[...,0]>165); l,n=nd.label(pale&f)
        for i in range(1,n+1):
            q=l==i
            if q.sum()>30: f&=~nd.binary_dilation(q)
    grey=(np.arange(H)[:,None]>H*.8)&(dc<(9 if dark else 5.5))&(dl>-62 if dark else lab[...,0]>60)&(dl<3)
    out=nd.binary_propagation(~f&nd.binary_dilation(~f),mask=~f|grey); f&=~out
    f=nd.binary_opening(f,np.ones((2,2)))
    # What is left of the shadow is thin and flat; feet are not.
    feet=np.where(f)[0].max()-int(.055*H); f[feet:]=nd.binary_opening(np.pad(f[feet-9:],((0,1),(0,0)),'edge'),np.ones((7,1)))[9:-1]
    l,n=nd.label(f,np.ones((3,3))); a=nd.sum(f,l,range(1,n+1)); f=l==(1+int(np.argmax(a)))
    h,n=nd.label(~f)
    for i in range(1,n+1):
        q=h==i
        if (lab[...,0][q].mean()<125 if dark else diff[q].mean()>9) and q.sum()<600: f|=q
    ys,xs=np.where(f); return c,f,(xs.min(),xs.max()+1,ys.min(),ys.max()+1)
def everything():
    from concurrent.futures import ThreadPoolExecutor as T
    def one(item):
        (s,k),n=item; im=cv2.imread(S+n+'.png')
        return (s,k),{v:cut(im,b,v,s=='b',k=='knight') for v,b in zip(VIEWS,cells(im,111 if k in('rook','knight','pawn') else 104))}
    with T(4) as t: return dict(t.map(one,NAMES.items()))

cuts=everything(); os.makedirs(OUT,exist_ok=True)
# The opening shows the three-quarter view as a picture.
for (s,k),d in cuts.items():
    c,f,(a,b,t,u)=d['quarter']; g=4; c=np.pad(c,((g,g),(g,g),(0,0)),'edge')[t:u+2*g,a:b+2*g]; f=np.pad(f,g)[t:u+2*g,a:b+2*g]
    i=nd.distance_transform_edt(~nd.binary_erosion(f),return_distances=False,return_indices=True); c=c[i[0],i[1]]
    z=2.4; size=(round(c.shape[1]*z),round(c.shape[0]*z)); big=cv2.resize(c,size,interpolation=cv2.INTER_LANCZOS4); big=cv2.addWeighted(big,1.7,cv2.GaussianBlur(big,(0,0),2.2),-.7,0)
    al=cv2.GaussianBlur(cv2.resize(f.astype(np.float32),size,interpolation=cv2.INTER_CUBIC),(0,0),1.5); al=np.clip((al-.42)/.3,0,1)
    cv2.imwrite(f"{OUT}/{'white' if s=='w' else 'black'}-{k}.webp",np.dstack([big,(al*255).astype(np.uint8)]),[cv2.IMWRITE_WEBP_QUALITY,88])
