"""Fond de carte, une seule fois : satellite (Sentinel-2 cloudless 2016, EOX, CC BY 4.0), relief (Terrain Tiles), lumières (NASA Black Marble)."""
import io, math, os, time, numpy as np, requests
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
LON0, LON1 = -12.6, 9.9; my=lambda la: math.degrees(math.log(math.tan(math.pi/4+math.radians(la)/2))); Y0=my(51.5); HD=22.5*.625
os.makedirs('sortie',exist_ok=True); S=requests.Session(); S.headers['User-Agent']='meteo-raphaelrezvanpour (fond de carte, un seul passage)'
def mosaique(url,z,mode='RGB'):
    n=2**z*256/360; x0,x1=(LON0+180)*n,(LON1+180)*n; y0=(180-Y0)*n; y1=y0+HD*n; X=range(int(x0//256),int(x1//256)+1); Y=range(int(y0//256),int(y1//256)+1); M=Image.new('RGB',(len(X)*256,len(Y)*256))
    def un(t):
        for e in range(6):
            try: r=S.get(url.format(z=z,x=t[0],y=t[1]),timeout=40); r.raise_for_status(); return t,Image.open(io.BytesIO(r.content)).convert('RGB')
            except Exception as ex: time.sleep(2*(e+1)); err=ex
        print('manque',t,err,flush=True); return t,None
    with ThreadPoolExecutor(6) as ex:
        for (x,y),im in ex.map(un,[(x,y) for x in X for y in Y]):
            if im: M.paste(im,((x-X[0])*256,(y-Y[0])*256))
    print(url[:50],z,M.size,flush=True); return M.crop((round(x0-X[0]*256),round(y0-Y[0]*256),round(x1-X[0]*256),round(y1-Y[0]*256)))
T=(4096,2560)
a=np.asarray(mosaique('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',9)).astype('f4'); e=a[...,0]*256+a[...,1]+a[...,2]/256-32768; e=np.asarray(Image.fromarray(e).resize(T,Image.BOX)); np.savez_compressed('sortie/relief.npz',e=np.round(e).astype('i2')); print('relief',e.min(),e.max(),flush=True)
for nom,u,z in (('sat','https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',9),('bm','https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',8),('nuit','https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',8)):
    try: mosaique(u,z).resize(T,Image.LANCZOS).save(f'sortie/{nom}.jpg',quality=93)
    except Exception as ex: print(nom,ex,flush=True)
