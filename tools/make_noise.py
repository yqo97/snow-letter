from PIL import Image, ImageFilter
import numpy as np, random
W=H=256
rng=np.random.default_rng(20261219)
# smooth multi-scale noise
def smooth_noise(scale):
    small=rng.random((max(2,H//scale), max(2,W//scale))).astype(np.float32)
    im=Image.fromarray((small*255).astype(np.uint8)).resize((W,H), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(max(1,scale//5)))
    return np.asarray(im).astype(np.float32)/255.0
n=0.5*smooth_noise(36)+0.3*smooth_noise(14)+0.2*smooth_noise(5)
n=(n-n.min())/(n.max()-n.min()+1e-6)
# alpha: mottled frost + sparse fine speckles
alpha=np.clip((n-0.42)*150,0,105).astype(np.float32)
alpha += (rng.random((H,W))<0.02).astype(np.float32)*rng.uniform(40,110,(H,W)).astype(np.float32)
alpha=np.clip(alpha,0,180).astype(np.uint8)
r=np.clip(212+n*43,0,255).astype(np.uint8)
g=np.clip(230+n*25,0,255).astype(np.uint8)
b=np.full((H,W),255,dtype=np.uint8)
arr=np.dstack([r,g,b,alpha])
Image.fromarray(arr,'RGBA').save(r'G:\dsh-workspace\default-workspace\snow-confess\site\assets\img\frost-noise.png')
print('frost-noise saved')
