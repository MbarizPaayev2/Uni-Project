from PIL import Image,ImageDraw,ImageFont
F='C:/Windows/Fonts/arialbd.ttf'
def fit(d,t,w,s=200):
    while True:
        f=ImageFont.truetype(F,s)
        if d.textlength(t,font=f)<=w: return f
        s-=2
# L200 door text (white on clear, spans both doors)
W,H=1536,420
im=Image.new('RGBA',(W,H),(255,255,255,0)); d=ImageDraw.Draw(im)
f1=fit(d,'SULARIN İSTİFADƏSİNƏ VƏ MÜHAFİZƏSİNƏ',W-40); f2=fit(d,'DÖVLƏT NƏZARƏTİ XİDMƏTİ',W-80)
d.text((W/2,130),'SULARIN İSTİFADƏSİNƏ VƏ MÜHAFİZƏSİNƏ',font=f1,anchor='mm',fill=(250,250,250,255))
d.text((W/2,285),'DÖVLƏT NƏZARƏTİ XİDMƏTİ',font=f2,anchor='mm',fill=(250,250,250,255)); im.save('dec_l200.png')
# ADSEA badge
S=384; im=Image.new('RGBA',(S,S),(255,255,255,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle((4,4,S-5,S-5),38,fill=(245,250,255,255)); d.rounded_rectangle((16,16,S-17,S-17),30,fill=(22,110,190,255))
d.text((S/2,150),'ADSEA',font=fit(d,'ADSEA',S-90),anchor='mm',fill='white')
for i,t in enumerate(['AZƏRBAYCAN DÖVLƏT','SU EHTİYATLARI','AGENTLİYİ']): d.text((S/2,240+i*36),t,font=ImageFont.truetype(F,27),anchor='mm',fill='white')
im.save('dec_adsea.png')
# Red Crescent roundel: opening to the right
def crescent(d,cx,cy,r,bg):
    d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=(206,17,30,255)); r2=r*.8; o=r*.36
    d.ellipse((cx+o-r2,cy-r2,cx+o+r2,cy+r2),fill=bg)
S=512; im=Image.new('RGBA',(S,S),(255,255,255,0)); d=ImageDraw.Draw(im)
d.ellipse((4,4,S-5,S-5),fill=(206,17,30,255)); d.ellipse((18,18,S-19,S-19),fill='white'); crescent(d,S/2-12,S/2,150,(255,255,255,255)); im.save('dec_crescent.png')
W,H=1400,440; im=Image.new('RGBA',(W,H),(255,255,255,0)); d=ImageDraw.Draw(im)
crescent(d,200,H/2,150,(255,255,255,0))
for i,t in enumerate(['AZƏRBAYCAN','QIZIL AYPARA','CƏMİYYƏTİ']): d.text((410,95+i*125),t,font=ImageFont.truetype(F,112),anchor='lm',fill=(206,17,30,255))
im.save('dec_rc_text.png')
# UAZ Hunter texture: orange paint -> silver, as in the picture
import numpy as np
for n in (0,3):
    a=np.asarray(Image.open(f'tex_uaz_hunter_Image_{n}.png').convert('RGB')).astype(float)/255
    mx=a.max(2); mn=a.min(2); sat=(mx-mn)/np.maximum(mx,1e-4)
    k=np.clip((sat-.16)/.2,0,1)*(a[...,0]>a[...,2]+.06)*(mx>.3)
    v=(np.clip(mx/.86,.55,1.1) if n==0 else mx*.62)[...,None]*np.array([.62,.645,.67]); a=a*(1-k[...,None])+np.clip(v,0,1)*k[...,None]
    Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f'hunter_{n}.png')
im=Image.new('RGBA',(512,128),(245,245,245,255)); d=ImageDraw.Draw(im); d.rectangle((2,2,509,125),outline=(20,20,20),width=4)
d.rectangle((10,18,64,50),fill=(0,146,188)); d.rectangle((10,50,64,82),fill=(228,0,43)); d.rectangle((10,82,64,110),fill=(0,155,72)); d.text((290,66),'99-SU-024',font=ImageFont.truetype(F,84),anchor='mm',fill=(15,15,15)); im.save('plate.png')
