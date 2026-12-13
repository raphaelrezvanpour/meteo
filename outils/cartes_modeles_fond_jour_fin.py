"""Fonds jour / nuit des cartes des modèles, 2e étape (faite une fois, en local) : à partir de modeles-jour.webp et modeles-nuit.png sortis de
cartes_modeles_fond_jour.py (dossier fond/), retouche la terre comme img/jour.jpg, remplace la mer (dégradé selon la distance à la côte), efface la
bande voilée de l'est de l'Irlande, et assemble site/img/modeles-jour.webp et site/img/modeles-terrain.webp (R relief, G lumières, B terre).
Chemins de l'essai du 13/12/2026 (agent modèles v7) : à adapter."""
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as dte, gaussian_filter as G
j=np.asarray(Image.open('fond/modeles-jour.webp').convert('RGB')).astype('f4')/255
Hh,Ww=j.shape[:2]
terre=np.asarray(Image.open('/tmp/mod7m/outils/cartes_modeles_terre.png').convert('L').resize((Ww,Hh),Image.BILINEAR)).astype('f4')/255
# bande voilée (couture des images) sur l'est de l'Irlande, au bord de la carte : ramenée à la luminosité de son entourage
x1,y1=260,620; z=j[:y1,:x1]; Lz=z.mean(2); m=terre[:y1,:x1]>.5
num=G(Lz*m,4); den=G(m.astype('f4'),4)+1e-6; loc=num/den; num2=G(Lz*m,45); den2=G(m.astype('f4'),45)+1e-6; ref=num2/den2
r=np.clip(loc/np.maximum(ref,1e-3),1,3); r=np.where(r>1.06,r,1); fx=np.clip((x1-np.arange(x1))/40,0,1)[None,:]*np.clip((y1-np.arange(y1))/40,0,1)[:,None]
z=z/(1+(r-1)*fx)[...,None]; j[:y1,:x1]=z
t=np.clip(j,0,1)**.74; L=t.mean(2,keepdims=True); t=np.clip(L+(t-L)*1.3,0,1)*np.array([1.0,1.03,.92])
km=dte(terre<.5)*(20*111/Ww*0.69)
q=np.interp(G(km,3),[0,6,25,70,160,400],[0,.22,.45,.68,.88,1])[...,None]
mer=np.array([.20,.46,.60])*(1-q)+np.array([.035,.13,.27])*q
a=G(terre,1.2)[...,None]; d=mer*(1-a)+t*a
Image.fromarray((np.clip(d,0,1)*255).round().astype('u1')).save('/tmp/mod7/site/img/modeles-jour.webp',quality=80,method=6)
Image.fromarray((np.clip(d[:700,:500],0,1)*255).round().astype('u1')).save('coin.png')
# terrain : R relief ombré, G lumières, B terre
WT, HT = 1080, 1303
omb = np.asarray(Image.open('/tmp/mod7/site/img/modeles-ombrage.webp').convert('L').resize((WT, HT), Image.BOX))
lum = np.asarray(Image.open('fond/modeles-nuit.png').convert('L'))
ter = np.asarray(Image.open('/tmp/mod7m/outils/cartes_modeles_terre.png').convert('L').resize((WT, HT), Image.BOX))
Image.fromarray(np.dstack([omb, lum, ter]).astype('u1')).save('/tmp/mod7/site/img/modeles-terrain.webp', lossless=True, quality=90, method=5)
