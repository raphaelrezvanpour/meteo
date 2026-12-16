"""Cartes des modèles : extracteur GFS (NOAA, 0,25°, domaine public), miroir AWS noaa-gfs-bdp-pds, selon l'interface des extracteurs
(INFO, run_dispo(), echeances(run), champs(run, echs) ; voir outils/cartes_modeles_multi.py).
Lecture par morceaux : l'index .idx de chaque fichier donne la position de chaque champ, on ne télécharge que les champs voulus (requêtes partielles),
comme modeles.py. Surface : fichiers pgrb2.0p25 ; niveaux de pression : pgrb2.0p50 (champs lisses), ramenés sur la grille de 0,25° (bilinéaire).
Découpe : longitudes -16 à 22, latitudes 34 à 60.
Particularités de GFS :
- raf : rafale instantanée à la surface (GUST), GFS ne donne pas le maximum depuis l'échéance précédente ;
- tp : GFS cumule la pluie par paquets de 6 h (« 0-3 hour acc », « 0-6 hour acc », « 6-9 hour acc »…) : le cumul depuis le run est reconstitué ici ;
- sn, gr : GFS ne donne pas la quantité de neige seule dans ces fichiers ; elle est estimée comme la part de la pluie de l'intervalle selon les types
  catégoriels moyens de l'intervalle (CSNOW pour la neige, CICEP pour le grésil), puis cumulée depuis le run.
Contrôle autonome : python outils/cartes_modeles_src_gfs.py [échéances, ex. 0,3,6] → résumé des champs reçus."""
import os, re, sys, json, time, datetime as dt, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
B = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
LO0, LO1, LA0, LA1 = -16.0, 22.0, 34.0, 60.0   # découpe commune de l'interface des extracteurs
PAS = .25; LAT = np.round(np.arange(LA1, LA0 - 1e-6, -PAS), 4); LON = np.round(np.arange(LO0, LO1 + 1e-6, PAS), 4)
GRILLE = dict(ni=len(LON), nj=len(LAT), la0=float(LAT[0]), lo0=float(LON[0]), dla=PAS, dlo=PAS, jpos=0)
# vue Europe-Atlantique (60 W - 40 E, 25 - 72 N) : pression, 500 hPa et courant-jet (300 hPa), lus dans le fichier à 0,5°, gardés à 0,5°
LAT_EU = np.round(np.arange(72, 25 - 1e-6, -.5), 4); LON_EU = np.round(np.arange(-60, 40 + 1e-6, .5), 4)
GRILLE_EU = dict(ni=len(LON_EU), nj=len(LAT_EU), la0=72., lo0=-60., dla=.5, dlo=.5, jpos=0)
NIV = [1000, 950, 925, 900, 850, 800, 700, 600, 500, 400]   # du bas vers le haut ; 400 hPa pour un 0 °C très haut l'été
MESURES = {'telechargements': 0, 'octets': 0}
INFO = {'mod': 'gfs', 'nom': 'GFS 0,25°', 'res': 0.25, 'source': 'NOAA (NCEP), miroir AWS', 'licence': 'domaine public'}
def log(*a): print(*a, flush=True)
def url(run, ech, res='0p25'): return f'{B}/gfs.{run:%Y%m%d}/{run:%H}/atmos/gfs.t{run:%H}z.pgrb2.{res}.f{ech:03d}'

def echeances(run=None): return list(range(0, 49, 3)) + list(range(54, 241, 6))   # 10 jours : 3 h jusqu'à +48 h, puis 6 h jusqu'à +240 h (comme Météociel)

def run_dispo():
    r = trouve_run(echeances()[-1]); return r.strftime('%Y-%m-%dT%H:00:00Z') if r else None

def trouve_run(fin=120):
    """Le run le plus récent (00, 06, 12, 18 UTC) dont l'échéance fin est publiée (index présent) dans les deux résolutions."""
    now = dt.datetime.now(dt.timezone.utc)
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i + 3); r = d.replace(hour=d.hour // 6 * 6, minute=0, second=0, microsecond=0)
        try:
            if all(requests.head(url(r, fin, s) + '.idx', timeout=30).status_code == 200 for s in ('0p25', '0p50')): return r
        except requests.RequestException: pass
        log('GFS run', r, 'incomplet')
    return None

def decoupe(v, la0, lo0, dla, dlo, nj, ni, LAT=LAT, LON=LON):
    """Grille mondiale régulière (latitude 90 → -90, longitude 0 → 360) → fenêtre LAT x LON (bilinéaire : 0,5° sur 0,25°)."""
    v = v.reshape(nj, ni).astype('f4'); fi = (la0 - LAT) / dla; fj = ((LON - lo0) % 360) / dlo
    i0 = np.clip(np.floor(fi).astype(int), 0, nj - 2); j0 = np.floor(fj).astype(int) % ni; j1 = (j0 + 1) % ni; a = (fi - i0)[:, None]; b = (fj - np.floor(fj))[None, :]
    return (v[i0][:, j0] * (1 - a) * (1 - b) + v[i0][:, j1] * (1 - a) * b + v[i0 + 1][:, j0] * a * (1 - b) + v[i0 + 1][:, j1] * a * b).astype('f4')

def morceaux(u, voulu):
    """voulu : {nom: fonction(ligne idx) -> bool}. Renvoie {nom: (grille découpée, ligne idx)} ; champs absents ignorés."""
    for essai in range(5):
        try:
            L = requests.get(u + '.idx', timeout=60).text.splitlines(); off = [int(l.split(':')[1]) for l in L]
            def un(item):
                nom, f = item; i = next((i for i, l in enumerate(L) if f(l)), None)
                if i is None: return nom, None
                a, b = off[i], (off[i + 1] - 1 if i + 1 < len(off) else '')
                for e2 in range(4):
                    try:
                        q = requests.get(u, headers={'Range': f'bytes={a}-{b}'}, timeout=90); assert q.status_code == 206; break
                    except Exception:
                        if e2 == 3: raise
                        time.sleep(3 * (e2 + 1))
                MESURES['telechargements'] += 1; MESURES['octets'] += len(q.content)
                g = ec.codes_new_from_message(q.content); k = lambda n: ec.codes_get(g, n)
                G = (k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees'), k('Nj'), k('Ni'))
                v = ec.codes_get_values(g); ec.codes_release(g)
                if nom.startswith('eu_'): return nom, (decoupe(v, *G, LAT=LAT_EU, LON=LON_EU), L[i])   # vue Europe-Atlantique
                return nom, (decoupe(v, *G), L[i])
            with ThreadPoolExecutor(8) as ex: return {n: x for n, x in ex.map(un, voulu.items()) if x is not None}
        except Exception as e: err = e; log('  nouvel essai', u[-40:], repr(e)[:120]); time.sleep(5 * (essai + 1))
    raise RuntimeError(f'{u} {err!r}'[:200])

has = lambda *m: (lambda l: all(x in l for x in m))
SURF = {'pmer': has(':PRMSL:mean sea level:'), 't2': has(':TMP:2 m above ground:'), 'u': has(':UGRD:10 m above ground:'), 'v': has(':VGRD:10 m above ground:'),
        'raf': has(':GUST:surface:'), 'cl': has(':LCDC:low cloud layer:'), 'cm': has(':MCDC:middle cloud layer:'), 'ch': has(':HCDC:high cloud layer:'),
        'cape': has(':CAPE:surface:'), 'sd': has(':SNOD:surface:'), 'csnow': has(':CSNOW:surface:', 'hour ave'), 'cicep': has(':CICEP:surface:', 'hour ave'),
        'csnow_i': has(':CSNOW:surface:', 'hour fcst'), 'cicep_i': has(':CICEP:surface:', 'hour fcst')}   # types catégoriels : moyenne de l'intervalle, à défaut instantanés
NIVS = {**{f't{n}': has(f':TMP:{n} mb:') for n in NIV}, **{f'r{n}': has(f':RH:{n} mb:') for n in NIV}, **{f'z{n}': has(f':HGT:{n} mb:') for n in NIV},
        'u300': has(':UGRD:300 mb:'), 'v300': has(':VGRD:300 mb:'), 'z300': has(':HGT:300 mb:'),   # courant-jet
        'eu_pmer': has(':PRMSL:mean sea level:'), 'eu_z500': has(':HGT:500 mb:'), 'eu_u300': has(':UGRD:300 mb:'), 'eu_v300': has(':VGRD:300 mb:'), 'eu_z300': has(':HGT:300 mb:')}
CUMUL = {}   # cumul de pluie depuis le début du run, par échéance (mm)

def cumul_inter(run, prec, a):
    """Cumul à l'échéance a, non lue (pas de 12 h), à partir du cumul à prec et du paquet prec-a de la pluie seule du fichier a (une seule requête)."""
    try:
        for x, b, g in apcp(url(run, a)):
            if b == a and x == 0: CUMUL[a] = np.maximum(np.clip(g, 0, None), CUMUL[prec]).astype('f4'); return True
            if b == a and x == prec: CUMUL[a] = (CUMUL[prec] + np.clip(g, 0, None)).astype('f4'); return True
    except Exception as e: log('GFS +', a, 'h : pluie intermédiaire illisible', repr(e)[:120])
    return False

def apcp(u):
    """Pluie totale de GFS : les fichiers donnent des cumuls par paquets de 6 h (« 0-3 hour acc », « 0-6 hour acc », « 6-9 hour acc »…) et parfois depuis le début.
    Renvoie [(a, b, grille)] pour toutes les lignes APCP trouvées."""
    L = requests.get(u + '.idx', timeout=60).text.splitlines(); o = []
    for i, l in enumerate(L):
        m = re.search(r':APCP:surface:(\d+)-(\d+) hour acc', l)
        if m: o.append((int(m.group(1)), int(m.group(2)), i))
    if not o: return []
    R = morceaux(u, {f'p{a}_{b}': (lambda l, a=a, b=b: f':APCP:surface:{a}-{b} hour acc' in l) for a, b, _ in o})
    return [(a, b, R[f'p{a}_{b}'][0]) for a, b, _ in o if f'p{a}_{b}' in R]

def champs(run, echs):
    """Générateur : (h, F) pour chaque échéance de echs, dans l'ordre (les cumuls supposent l'ordre croissant, en partant de 0)."""
    if isinstance(run, str): run = dt.datetime.fromisoformat(run.replace('Z', '+00:00'))
    CUMUL.clear(); prec = None; sn_c = gr_c = None
    for ech in echs:
        t0 = time.time()
        S = {k: v[0] for k, v in morceaux(url(run, ech), SURF).items()}
        if 'pmer' not in S: raise RuntimeError(f'GFS +{ech} h : pression au niveau de la mer absente')
        N = {k: v[0] for k, v in morceaux(url(run, ech, '0p50'), NIVS).items()}
        F = {'_grille': dict(GRILLE)}
        F.update({k: S[k].astype('f4') for k in ('pmer', 't2', 'u', 'v', 'raf', 'cl', 'cm', 'ch', 'cape', 'sd') if k in S})
        if 'sd' in F: F['sd'] = np.where(np.isfinite(F['sd']) & (F['sd'] >= 0) & (F['sd'] < 10), F['sd'], 0).astype('f4')   # SNOD : valeur manquante en mer
        ps = [n for n in NIV if f't{n}' in N and f'z{n}' in N]
        if 850 in ps and 500 in ps:
            nv = dict(p=ps, t=np.stack([N[f't{n}'] for n in ps]).astype('f4'), z=(np.stack([N[f'z{n}'] for n in ps]) * 9.80665).astype('f4'))   # HGT de GFS en m géopotentiels → m²/s²
            if all(f'r{n}' in N for n in ps): nv['r'] = np.stack([N[f'r{n}'] for n in ps]).astype('f4')
            F['niv'] = nv
        else: log('GFS niveaux incomplets', ech)
        if all(k in N for k in ('u300', 'v300', 'z300')): F.update(u300=N['u300'].astype('f4'), v300=N['v300'].astype('f4'), z300=(N['z300'] * 9.80665).astype('f4'))
        if all('eu_' + k in N for k in ('pmer', 'z500', 'u300', 'v300', 'z300')):   # vue Europe-Atlantique : sa propre grille, mêmes unités que la vue France
            F['europe'] = dict(_grille=dict(GRILLE_EU), pmer=N['eu_pmer'].astype('f4'), z500=N['eu_z500'].astype('f4'), u300=N['eu_u300'].astype('f4'),
                               v300=N['eu_v300'].astype('f4'), z300=(N['eu_z300'] * 9.80665).astype('f4'))
        # pluie : cumul depuis le début du run, à partir des paquets de GFS
        if ech == 0 or prec is None:
            tp = np.zeros((len(LAT), len(LON)), 'f4'); CUMUL[ech] = tp; sn_c = np.zeros_like(tp); gr_c = np.zeros_like(tp)
        else:
            P = apcp(url(run, ech)); tot = next((g for a, b, g in P if a == 0 and b == ech), None)   # cumul depuis le début, s'il est donné
            if tot is None:
                for a, b, g in sorted(P, key=lambda x: x[1] - x[0]):   # sinon : cumul au début du paquet + paquet
                    if b == ech and a in CUMUL: tot = CUMUL[a] + g; break
            if tot is None:   # paquet qui commence à une échéance non lue (pas de 12 h : paquet 150-156 h) : on lit la pluie de l'échéance intermédiaire
                for a, b, g in sorted(P, key=lambda x: x[1] - x[0]):
                    if b == ech and a not in CUMUL and prec is not None and prec < a and cumul_inter(run, prec, a): tot = CUMUL[a] + g; break
            if tot is None:   # toujours pas : on ne sait pas reconstituer, on garde le cumul précédent
                log('GFS +', ech, 'h : cumul de pluie non reconstituable', [(a, b) for a, b, _ in P]); tot = CUMUL[prec]
            tp = np.maximum(np.clip(tot, 0, None), CUMUL[prec]).astype('f4'); CUMUL[ech] = tp
            d = tp - CUMUL[prec]; fs = np.clip(S.get('csnow', S.get('csnow_i', 0)), 0, 1); fg = np.clip(S.get('cicep', S.get('cicep_i', 0)), 0, 1)
            sn_c = (sn_c + d * fs).astype('f4'); gr_c = (gr_c + d * fg).astype('f4')
        F.update(tp=CUMUL[ech], sn=sn_c, gr=gr_c); prec = ech
        log('GFS +', ech, 'h', round(time.time() - t0, 1), 's', sorted(k for k in F if not k.startswith('_')), round(MESURES['octets'] / 1e6), 'Mo au total')
        yield ech, F

if __name__ == '__main__':
    r = run_dispo(); print('run', r)
    E = [int(x) for x in sys.argv[1].split(',')] if len(sys.argv) > 1 else echeances(r)[:3]
    os.makedirs('cartes_modeles', exist_ok=True)
    for h, F in champs(r, E):
        print(h, {k: (v.shape, round(float(np.nanmin(v)), 2), round(float(np.nanmax(v)), 2)) for k, v in F.items() if isinstance(v, np.ndarray)}, 'niveaux', F.get('niv', {}).get('p'), flush=True)
        try:   # aperçus pour contrôle visuel
            import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
            fig, ax = plt.subplots(2, 3, figsize=(15, 8)); ext = [LON[0], LON[-1], LAT[-1], LAT[0]]
            for a, (k, f, cm) in zip(ax.flat, [('pmer hPa', F['pmer'] / 100, 'viridis'), ('t2 °C', F.get('t2', F['pmer'] * 0) - 273.15, 'turbo'), ('rafales km/h', F.get('raf', F['pmer'] * 0) * 3.6, 'magma'),
                                              ('cumul pluie mm', F['tp'], 'Blues'), ('neige mm', F['sn'], 'Purples'), ('nuages bas %', F.get('cl', F['pmer'] * 0), 'Greys')]):
                im = a.imshow(f, extent=ext, cmap=cm, aspect='auto'); a.set_title(f'GFS +{h} h {k}'); plt.colorbar(im, ax=a)
            fig.tight_layout(); fig.savefig(f'cartes_modeles/gfs_h{h:03d}.png', dpi=70); plt.close(fig)
        except Exception as e: print('aperçu impossible', e)
    print('MESURES', MESURES)
