# Slices the ChatGPT icon sheets (magenta background) into 128px transparent PNGs.
# Run from the repo root: python3 tools/slice-icons.py  (needs numpy, pillow, scipy)
import numpy as np
from PIL import Image
from scipy import ndimage
OUT='public/icons/'
A=['pause','play','sound-on','sound-off','restart','tune',
   'help','mode-queue','mode-tap','mode-draw','fast-forward','more',
   'unlock','shop','clock','shield','cash','tip',
   'parking','served','lost','wrong-keys','stalls','street',
   'customers','bank','keys','ticket','store-gym','store-diner',
   'store-steakhouse','store-movie','upgrade-valet','upgrade-lot','upgrade-curb','upgrade-shoes']
B=['upgrade-keyboard','upgrade-express','cone','one-way']
NAVY=np.array([30,42,68],float)
def cut(path,n,names):
    im=np.asarray(Image.open(path).convert('RGB')).astype(float)
    H,W,_=im.shape
    for i,name in enumerate(names):
        r,c=divmod(i,n); m=7
        cell=im[r*H//n+m:(r+1)*H//n-m, c*W//n+m:(c+1)*W//n-m]
        R,G,Bc=cell[...,0],cell[...,1],cell[...,2]
        # magenta-ness: R and B high relative to G
        mag=np.minimum(R,Bc)-G           # bg ~130, white 0, pink piggy ~ small
        bgcol=np.median(cell[:4,:4].reshape(-1,3),axis=0)
        d=np.linalg.norm(cell-bgcol,axis=2)
        alpha=np.clip((d-22)/30,0,1)
        alpha[(mag>100)&(d<60)]=0
        # despill fringe toward the navy outline
        f=(alpha<1)[...,None]&(alpha>0)[...,None]
        rgb=np.where(f, NAVY, cell)
        # drop tiny specks
        lab,nl=ndimage.label(alpha>0.5)
        if nl>1:
            sizes=ndimage.sum(np.ones_like(alpha),lab,range(1,nl+1))
            for k,sz in enumerate(sizes,1):
                if sz<12: alpha[lab==k]=0
        rgba=np.dstack([rgb,alpha*255]).astype(np.uint8)
        ys,xs=np.where(alpha>0.05)
        crop=rgba[ys.min():ys.max()+1, xs.min():xs.max()+1]; h,w=crop.shape[:2]; s=max(h,w)+6
        sq=np.zeros((s,s,4),np.uint8); sq[(s-h)//2:(s-h)//2+h,(s-w)//2:(s-w)//2+w]=crop
        Image.fromarray(sq).resize((128,128),Image.LANCZOS).save(OUT+name+'.png',optimize=True)
cut('art/source/icons-sheet-6x6.png',6,A)
cut('art/source/icons-sheet-2x2.png',2,B)
