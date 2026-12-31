# Fonds bruts de la carte agrandie (24° x 15°) et de l'actuelle (22,5° x 14,0625°, pour vérifier) : relief, satellite, lumières, contours
import io, math, os, time, json, numpy as np, requests
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
my=lambda la: math.degrees(math.log(math.tan(math.pi/4+math.radians(la)/2))); Y0=my(51.5); LON0=-12.6
os.makedirs('sortie',exist_ok=True); S=requests.Session(); S.headers['User-Agent']='meteo-raphaelrezvanpour (fond de carte, un seul passage)'
def mosaique(url,z,L):
    HD=L*.625; n=2**z*256/360; x0,x1=(LON0+180)*n,(LON0+L+180)*n; y0=(180-Y0)*n; y1=y0+HD*n; X=range(int(x0//256),int(x1//256)+1); Y=range(int(y0//256),int(y1//256)+1); M=Image.new('RGB',(len(X)*256,len(Y)*256))
    def un(t):
        for e in range(6):
            try: r=S.get(url.format(z=z,x=t[0],y=t[1]),timeout=40); r.raise_for_status(); return t,Image.open(io.BytesIO(r.content)).convert('RGB')
            except Exception as ex: time.sleep(2*(e+1)); err=ex
        print('manque',t,err,flush=True); return t,None
    with ThreadPoolExecutor(6) as ex:
        for (x,y),im in ex.map(un,[(x,y) for x in X for y in Y]):
            if im: M.paste(im,((x-X[0])*256,(y-Y[0])*256))
    print(url[:50],z,M.size,flush=True); return M.crop((round(x0-X[0]*256),round(y0-Y[0]*256),round(x1-X[0]*256),round(y1-Y[0]*256)))
T=(4096,2560); TE='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
for L in (24,22.5):
    a=np.asarray(mosaique(TE,9,L)).astype('f4'); e=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    np.savez_compressed(f'sortie/relief_{L}.npz',e=np.round(np.asarray(Image.fromarray(e).resize(T,Image.BOX))).astype('i2'),
        c=np.round(np.asarray(Image.fromarray(e).resize((2250,1406),Image.BOX))).astype('i2')); print('relief',L,e.min(),e.max(),flush=True)
    for nom,u,z in (('sat','https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',9),('bm','https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',8),('nuit','https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',8)):
        try: mosaique(u,z,L).resize(T,Image.LANCZOS).save(f'sortie/{nom}_{L}.jpg',quality=95)
        except Exception as ex: print(nom,ex,flush=True)
for nom,u in (('dep','https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-avec-outre-mer.geojson'),
              ('dep2','https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements.geojson'),
              ('pays','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson'),
              ('riv','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_europe.geojson'),
              ('riv2','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson')):
    try:
        g=S.get(u,timeout=120).json()['features']; b=(-14,40,13,53)
        def dans(c):
            while isinstance(c[0],list): 
                if isinstance(c[0][0],(int,float)): return any(b[0]<p[0]<b[2] and b[1]<p[1]<b[3] for p in c)
                return any(dans(x) for x in c)
            return b[0]<c[0]<b[2] and b[1]<c[1]<b[3]
        g=[{'t':f['geometry']['type'],'c':f['geometry']['coordinates'],'n':(f['properties'].get('nom') or f['properties'].get('NAME') or f['properties'].get('name')),'k':f['properties'].get('code') or f['properties'].get('scalerank')} for f in g if f.get('geometry') and dans(f['geometry']['coordinates'])]
        json.dump(g,open(f'sortie/{nom}.json','w'),separators=(',',':')); print(nom,len(g),flush=True)
    except Exception as ex: print(nom,ex,flush=True)
