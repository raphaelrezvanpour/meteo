"""Faux Météo-France pour les essais hors ligne du circuit radar direct (outils/radar_direct_test.py) — ne sert jamais en ligne.

- h5(T) : lame d'eau 5 min synthétique (HDF5 ODIM comme la mosaïque METROPOLE 500 m : dataset1/data1/data, gain, offset, nodata, undetect,
  projection stéréographique polaire), avec quelques zones de pluie qui se déplacent avec le temps (le mouvement radar a quelque chose à suivre) ;
- Serveur(...) : sert /public/DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit (dernière image publiée) et
  /public/DPPaquetRadar/v1/mosaique/paquet (tar.gz des images publiées du dernier quart d'heure), selon un calendrier :
  image T publiée à T + délai(T) ; images manquantes ; pannes (500, 429, réponse qui traîne) par intervalles d'heure réelle.
  Le journal des requêtes (heure, chemin, code) sert à compter les requêtes."""
import datetime as dt, gzip, io, json, random, tarfile, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import numpy as np, h5py
from pyproj import Transformer

PROJ = '+proj=stere +lat_0=90 +lon_0=0 +lat_ts=45 +ellps=WGS84 +units=m +no_defs'
NX = NY = 3600; PAS = 500.
_tr = Transformer.from_proj('+proj=longlat +datum=WGS84', PROJ, always_xy=True)
_X0, _Y0 = _tr.transform(-4.0, 52.5)                     # coin haut gauche
_X0 -= 600e3; _Y0 += 200e3
UL_LON, UL_LAT = Transformer.from_proj(PROJ, '+proj=longlat +datum=WGS84', always_xy=True).transform(_X0, _Y0)
_yy, _xx = np.mgrid[0:NY:4, 0:NX:4].astype('f4')        # champ calculé au quart puis agrandi (rapide)

def champ(T):
    """lame d'eau 5 min (mm) au temps T (secondes epoch) : 5 zones de pluie qui avancent vers l'est-nord-est."""
    s = (T / 300.) % 10000; z = np.zeros_like(_xx)
    rnd = random.Random(7)
    for k in range(5):
        cx = (rnd.uniform(0, NX) + s * rnd.uniform(4, 12)) % NX; cy = (rnd.uniform(0, NY) - s * rnd.uniform(1, 5)) % NY; r = rnd.uniform(60, 220)
        z += rnd.uniform(.3, 2.5) * np.exp(-(((_xx - cx) ** 2 + (_yy - cy) ** 2) / (2 * r * r)))
    z = np.repeat(np.repeat(z, 4, 0), 4, 1)[:NY, :NX]
    return z

def h5(T):
    z = champ(T); d = np.where(z < .01, 65534, np.round(z / .01)).astype('uint16'); d[:40, :] = 65535       # bande hors couverture
    b = io.BytesIO()
    with h5py.File(b, 'w') as f:
        w = f.create_group('where').attrs
        w['projdef'] = np.bytes_(PROJ); w['xsize'] = NX; w['ysize'] = NY; w['xscale'] = PAS; w['yscale'] = PAS; w['UL_lon'] = UL_LON; w['UL_lat'] = UL_LAT
        g = f.create_group('dataset1'); t = dt.datetime.fromtimestamp(T, dt.timezone.utc)
        g.create_group('what').attrs.update({'enddate': np.bytes_(t.strftime('%Y%m%d')), 'endtime': np.bytes_(t.strftime('%H%M%S'))})
        g1 = g.create_group('data1'); g1.create_dataset('data', data=d, compression='gzip', compression_opts=4)
        g1.create_group('what').attrs.update({'gain': .01, 'offset': 0., 'nodata': 65535., 'undetect': 65534., 'quantity': np.bytes_('ACRR')})
    return b.getvalue()

class Calendrier:
    """periode (s) ; delai(T) -> délai de publication (s) ; manquantes : ensemble de T jamais publiées ;
    pannes : liste (debut, fin, code) en heure réelle, code 500/429 ou 'lent' (réponse au bout de 70 s)."""
    def __init__(self, periode=300, delai=lambda T: 150, manquantes=(), pannes=()):
        self.periode, self.delai, self.manquantes, self.pannes = periode, delai, set(manquantes), list(pannes)
        self._cache = {}; self.verrou = threading.Lock(); self.publiees = {}   # T -> heure réelle de publication (première fois servie possible)
    def publiees_a(self, now):
        P = self.periode; T = int(now // P) * P; L = []
        for k in range(0, 60):
            t = T - k * P
            if t in self.manquantes: continue
            if t + self.delai(t) <= now: L.append(t)
        return sorted(L)
    def octets(self, T):
        with self.verrou:
            if T not in self._cache:
                self._cache[T] = h5(T)
                for k in [k for k in self._cache if k < T - 4 * 3600]: del self._cache[k]
            return self._cache[T]
    def panne(self, now):
        for a, b, c in self.pannes:
            if a <= now < b: return c
        return None

class Serveur:
    def __init__(self, cal, port=0, gz=False, conditionnel=False):
        self.cal, self.journal = cal, []; S = self
        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_GET(self):
                now = time.time(); p = self.path.split('?')[0]; c = S.cal.panne(now)
                def fin(code, corps=b'', ent=()):
                    S.journal.append((now, p, code)); self.send_response(code)
                    for k, v in ent: self.send_header(k, v)
                    self.send_header('Content-Length', str(len(corps))); self.end_headers(); self.wfile.write(corps)
                if self.headers.get('apikey') != 'cle-essai': return fin(401)
                if c == 'lent': time.sleep(70)
                elif c: return fin(int(c), b'{"erreur":"essai"}')
                L = S.cal.publiees_a(now)
                if p.endswith('/LAME_D_EAU/produit'):
                    if not L: return fin(404)
                    T = L[-1]; lm = dt.datetime.fromtimestamp(T + S.cal.delai(T), dt.timezone.utc).strftime('%a, %d %b %Y %H:%M:%S GMT')
                    S.cal.publiees.setdefault(T, T + S.cal.delai(T))
                    if conditionnel and self.headers.get('If-Modified-Since') == lm: return fin(304)
                    b = S.cal.octets(T); b = gzip.compress(b) if gz else b
                    return fin(200, b, [('Content-Type', 'application/octet-stream'), ('Last-Modified', lm)] if conditionnel else [('Content-Type', 'application/octet-stream')])
                if p.endswith('/mosaique/paquet'):
                    # paquet : images du dernier quart d'heure complet (comme Météo-France, qui les regroupe par 15 min)
                    q = int(now // (3 * S.cal.periode)) * 3 * S.cal.periode; Q = [t for t in L if q - 3 * S.cal.periode < t <= q]
                    o = io.BytesIO()
                    with tarfile.open(fileobj=o, mode='w') as tf:
                        for t in Q:
                            b = S.cal.octets(t); i = tarfile.TarInfo(f'paquet/T_IPRN20_C_LFPW_{dt.datetime.fromtimestamp(t, dt.timezone.utc):%Y%m%d%H%M%S}.h5'); i.size = len(b); tf.addfile(i, io.BytesIO(b))
                    return fin(200, gzip.compress(o.getvalue()))
                fin(404)
        self.httpd = ThreadingHTTPServer(('127.0.0.1', port), H); self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
    @property
    def base(self): return f'http://127.0.0.1:{self.port}/public'
    def arrete(self): self.httpd.shutdown()

if __name__ == '__main__':
    t0 = time.time(); b = h5(time.time() // 300 * 300); print(len(b) // 1000, 'ko en', round(time.time() - t0, 2), 's')
