from PIL import Image
from pathlib import Path
root=Path(r'G:\dsh-workspace\default-workspace\snow-confess\screenshots\final')
out=root/'contact-sheet.jpg'
BG=(5,12,24)
W=1900; H=744; M=24; G=16
ims_m=['01-mobile-miss-word.png','02-mobile-miss-burst.png','03-mobile-miss-cta.png','05-mobile-success-complete.png']
ims_d=['08-desktop-miss-cta.png','10-desktop-success-complete.png']
canvas=Image.new('RGB',(W,H),BG)
# layout: 4 mobiles fit height 680 -> width = 680*780/1688=314
h=680; w=round(h*780/1688)
ims=[]
for name in ims_m:
    im=Image.open(root/name).convert('RGB').resize((w,h),Image.Resampling.LANCZOS); ims.append(im)
total_w=len(ims)*w+(len(ims)-1)*G
x=M
for im in ims:
    canvas.paste(im,(x,M)); x+=w+G
# desktop column, two stacked at total height 680
dh=(h-G)//2; dw=round(dh*1440/900)
dx=x+2
for name in ims_d:
    im=Image.open(root/name).convert('RGB').resize((dw,dh),Image.Resampling.LANCZOS)
    canvas.paste(im,(dx,M if name==ims_d[0] else M+dh+G))
# adjust width if needed
used=dx+dw+M
if used<W:
    canvas=canvas.crop((0,0,used,H))
canvas.save(out,quality=90,optimize=True)
print(out, canvas.size, round(out.stat().st_size/1024),'KB')
