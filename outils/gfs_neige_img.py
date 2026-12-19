"""GFS : canaux pluie/neige/grésil des images precip_hXX.webp aux villes (essai, ne publie rien)."""
import json, urllib.request, io, math, sys
from PIL import Image
B = 'https://donnees.embelliemeteo.com/d/modeles/'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'essai'}), timeout=60).read()
LH = math.log(401) / 255; dl = lambda v: (math.exp(v * LH) - 1) / 4
my = lambda la: math.log(math.tan(math.pi / 4 + la * math.pi / 360)) * 180 / math.pi
V = {'Marseille': (43.30, 5.37), 'Lyon': (45.76, 4.84), 'Valence': (44.93, 4.89), 'Avignon': (43.95, 4.81), 'Grenoble': (45.19, 5.72), 'Le Puy': (45.04, 3.88), 'Toulouse': (43.60, 1.44), 'Montélimar': (44.56, 4.75)}
for mod in sys.argv[1:]:
    ix = json.loads(get(B + mod + '/index.json')); lo0, lo1, la0, la1 = ix['fenetre']; q = '?v=' + ''.join(c for c in ix['run'] if c.isdigit())
    print('==', mod, 'W', ix.get('W'), 'H', ix.get('H'), 'cartes', [c for c in ix.get('cartes', []) if 'pre' in c or 'ciel' in c])
    for h in [60, 66]:
        try: im = Image.open(io.BytesIO(get(f'{B}{mod}/pcum_h{h:02d}.webp{q}'))).convert('RGBA')
        except Exception as e: print(h, e); continue
        ci = Image.open(io.BytesIO(get(f'{B}{mod}/ciel_h{h:02d}.webp{q}'))).convert('RGBA'); cw, ch = ci.size
        w, H = im.size; sc = w / (lo1 - lo0); o = []
        for n, (la, lo) in V.items():
            x, y = int((lo - lo0) * sc), int((my(la1) - my(la)) * sc)
            if not (0 <= x < w and 0 <= y < H): continue
            r, g, b, a = im.getpixel((x, y)); fx, fy = x / w, y / H
            v = [ci.getpixel((int(fx * cw), int((k + fy) * ch / 4)))[0] for k in range(4)]
            o.append(f'{n}: pluie {dl(r):.1f} neige {dl(g):.1f} grésil {dl(b):.1f} verglas {dl(v[3]):.1f} (brut {v[3]})')
        print(f'+{h} {w}x{H}', ' | '.join(o))
