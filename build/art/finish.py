# Ghép vật thể với bóng đổ mềm, xuất ảnh cho giao diện
import cv2, numpy as np, sys
for n in sys.argv[1:]:
    o=cv2.imread(f'/tmp/r/{n}.png',-1); h=o.shape[0]; s=cv2.imread(f'/tmp/r/{n}-sh.png',-1)[...,3]
    s=cv2.resize(cv2.GaussianBlur(s,(0,0),3),(h,h),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255
    s=np.clip(s-.10,0,1)*.62
    m=np.minimum(1,np.minimum(np.arange(h),np.arange(h)[::-1])/(h*.16)); s*=m[None,:]*m[:,None]
    a=o[...,3].astype(np.float32)/255; A=a+s*(1-a); navy=np.array([120,60,20],np.float32)
    rgb=(o[...,:3]*a[...,None]+navy*(s*(1-a))[...,None])/np.maximum(A,1e-4)[...,None]
    r=np.dstack([rgb,A*255]).clip(0,255).astype(np.uint8)
    cv2.imwrite(f'src/ui/art/{n}.webp',cv2.resize(r,(560,560),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,92])
