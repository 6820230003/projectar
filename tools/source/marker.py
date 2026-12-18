import random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(7)
S=1400
W=H=S
img=Image.new("RGB",(W,H),(255,255,255))
d=ImageDraw.Draw(img)

# --- low-poly triangulated background (dense, asymmetric corners) ---
cols=[(229,57,53),(253,216,53),(30,136,229),(255,255,255),(20,20,30),(67,160,71),(142,36,170),(251,140,0)]
n=14
pts=[]
for j in range(n+1):
    row=[]
    for i in range(n+1):
        x=i*W/n; y=j*H/n
        if 0<i<n and 0<j<n:
            x+=random.uniform(-0.38,0.38)*W/n; y+=random.uniform(-0.38,0.38)*H/n
        row.append((x,y))
    pts.append(row)
for j in range(n):
    for i in range(n):
        a,b,c,e=pts[j][i],pts[j][i+1],pts[j+1][i+1],pts[j+1][i]
        tris=[(a,b,c),(a,c,e)] if random.random()<.5 else [(a,b,e),(b,c,e)]
        for t in tris:
            col=random.choice(cols)
            d.polygon(t,fill=col,outline=(15,15,25))
# --- thick black frame + inner white frame (strong corners for tracker) ---
m=34
d.rectangle([0,0,W-1,H-1],outline=(0,0,0),width=m)
d.rectangle([m,m,W-1-m,H-1-m],outline=(255,255,255),width=18)

# --- center panel ---
pad=190
px0,py0,px1,py1=pad,pad+40,W-pad,H-pad-40
d.rounded_rectangle([px0,py0,px1,py1],radius=70,fill=(250,250,245),outline=(0,0,0),width=14)

# --- blender icon ---
main=img; layer=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(layer)
cx=W//2
def poly(pp,fill,ow=8): d.polygon(pp,fill=fill,outline=(0,0,0)); d.line(pp+[pp[0]],fill=(0,0,0),width=ow,joint="curve")
# base
bx0,bx1=cx-230,cx+230; by0,by1=830,1010
poly([(bx0+30,by0),(bx1-30,by0),(bx1,by1),(bx0,by1)],(90,95,105))
poly([(bx0+10,by0-30),(bx1-10,by0-30),(bx1-30,by0),(bx0+30,by0)],(130,136,148))
# knob
d.ellipse([cx-52,by0+45,cx+52,by0+149],fill=(229,57,53),outline=(0,0,0),width=9)
d.line([(cx,by0+62),(cx,by0+98)],fill=(255,255,255),width=12)
# jar (tapered)
jt=(cx-190,330); jtr=(cx+190,330); jbr=(cx+115,by0-30); jbl=(cx-115,by0-30)
poly([jt,jtr,jbr,jbl],(190,225,245))
# liquid (green) inside
poly([(cx-168,560),(cx+168,560),(cx+118,by0-30-10),(cx-118,by0-30-10)],(67,176,71),6)
# blade
d.polygon([(cx-80,by0-80),(cx,by0-120),(cx+80,by0-80),(cx,by0-60)],fill=(60,60,70),outline=(0,0,0))
d.line([(cx-80,by0-80),(cx+80,by0-80)],fill=(0,0,0),width=6)
# handle
d.arc([cx+80,380,cx+260,620],270,90,fill=(0,0,0),width=26)
d.arc([cx+88,392,cx+252,608],270,90,fill=(150,155,165),width=12)
# lid
poly([(cx-200,330),(cx+200,330),(cx+170,270),(cx-170,270)],(70,75,85))
d.ellipse([cx-42,215,cx+42,275],fill=(70,75,85),outline=(0,0,0),width=8)
# highlight
d.line([(cx-140,360),(cx-100,700)],fill=(255,255,255),width=14)

# bubbles / sparkles (asymmetric detail)
for (x,y,r) in [(cx-60,640,22),(cx+30,700,14),(cx+90,610,30),(cx-120,740,12),(cx+10,590,10)]:
    d.ellipse([x-r,y-r,x+r,y+r],outline=(255,255,255),width=6)

sc=0.74
bb=layer.crop((cx-260,200,cx+300,1030))
bb=bb.resize((int(bb.width*sc),int(bb.height*sc)),Image.LANCZOS)
main.paste(bb,(cx-int(260*sc)+10,420),bb)
img=main; d=ImageDraw.Draw(img)
# title + 3 color dots
try:
    f=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",96)
    f2=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",44)
except: f=f2=ImageFont.load_default()
t="AR COLOR MIXER"
tw=d.textlength(t,font=f)
d.text(((W-tw)/2,py0+22),t,font=f,fill=(10,10,20))
for k,c in enumerate([(229,57,53),(253,216,53),(30,136,229)]):
    x=cx-120+k*120
    d.ellipse([x-38,py1-120,x+38,py1-44],fill=c,outline=(0,0,0),width=8)
d.text((px0+36,py1-90),"SCAN",font=f2,fill=(10,10,20))

# corner asymmetric stamps
d.polygon([(m+18,m+18),(m+170,m+18),(m+18,m+170)],fill=(0,0,0))
d.ellipse([W-170,H-170,W-m-18,H-m-18],fill=(0,0,0))
d.rectangle([W-170,m+18,W-m-18,m+110],fill=(0,0,0))
d.polygon([(m+18,H-m-18),(m+150,H-m-18),(m+18,H-m-150)],fill=(255,255,255),outline=(0,0,0))

img.save("../../assets/marker/marker_card.png")
# grayscale feature check
g=img.convert("L"); 
import numpy as np
a=np.asarray(g).astype(float)
gx=np.abs(np.diff(a,axis=1)).mean(); gy=np.abs(np.diff(a,axis=0)).mean()
print("size",img.size,"mean grad",round(gx,1),round(gy,1))
