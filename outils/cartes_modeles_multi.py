"""Cartes des modèles, socle commun aux modèles autres qu'AROME (ARPEGE, IFS, GFS, ICON-EU) : interroge l'extracteur
outils/cartes_modeles_src_<mod>.py, puis écrit les champs au format d'AROME (h<HH>.npz + mesures.json, comme cartes_modeles_extrait.py),
pour outils/cartes_modeles_rendu.py qui fabrique d/modeles/<mod>/ (mêmes fichiers qu'AROME).

Usage : python outils/cartes_modeles_multi.py <mod> [--sortie DOSSIER] [--synthetique]
  --synthetique : champs factices de forme correcte (contrôle sans réseau, échéances 0, 3, 6).
Variable : DEJA=<run déjà publié> (arrêt immédiat, fichier <sortie>/rien, si c'est le même).

Interface d'un extracteur (outils/cartes_modeles_src_<mod>.py) :
  INFO = {'mod', 'nom', 'res', 'source', 'licence'}
  run_dispo() -> 'AAAA-MM-JJTHH:00:00Z' | None : run le plus récent complet jusqu'à la dernière échéance visée
  echeances(run) -> [int] : croissantes, 0 compris (règle commune : 3 h de 0 à 48, puis 6 h jusqu'à la limite du modèle, +240 h au plus)
  champs(run, echs) : générateur de (h, F), F = dict de np.ndarray float32 sur une même grille régulière lat/lon :
    F['_grille'] = dict(la0, lo0, dla, dlo, nj, ni, jpos)   (lo0 entre -180 et 180, pas > 0, jpos = 1 si la latitude croît vers le bas)
    pmer Pa ; t2 K ; u, v m/s (10 m) ; raf m/s (rafale max depuis l'échéance précédente) ; tp, sn, gr mm cumulés depuis le run ;
    cl, cm, ch % (0-100 ou 0-1) ; cape J/kg ; niv = dict(p=[hPa...], t=(k,nj,ni) K, z=(k,nj,ni) m²/s², r=(k,nj,ni) % facultatif) ;
    sd m : épaisseur de neige au sol (facultatif).
    iso0, lpn m (facultatifs, fournis par le modèle : prioritaires, NaN complétés par le calcul sur les niveaux).
    u300, v300 m/s, z300 m²/s² (facultatifs) : vent et géopotentiel à 300 hPa, pour la carte du courant-jet.
    europe (facultatif) = dict(_grille, pmer Pa, z500 m, u300, v300 m/s, z300 m²/s²) sur un cadre Europe-Atlantique (60 W - 40 E, 25 - 72 N) :
      écrit dans <sortie>/europe/ (h<HH>.npz + mesures.json), rendu par cartes_modeles_rendu.py dans <carte>/europe/.
  Seul pmer est obligatoire : une carte dont le champ manque est omise (l'index la liste dans « cartes » seulement si elle existe)."""
import os, sys, json, time, importlib.util, numpy as np
RAC = os.path.dirname(os.path.abspath(__file__))
def log(*a): print(*a, flush=True)

def croise(T, Z, seuil):
    """Altitude (m) où T passe le seuil, cherchée depuis le haut (même calcul que cartes_modeles_extrait.py) ; 0 si tout est sous le seuil."""
    ok = T >= seuil; k = T.shape[0] - 1 - np.argmax(ok[::-1], 0); a = ok.any(0); k1 = np.minimum(k + 1, T.shape[0] - 1)
    tk, tk1 = np.take_along_axis(T, k[None], 0)[0], np.take_along_axis(T, k1[None], 0)[0]; zk, zk1 = np.take_along_axis(Z, k[None], 0)[0], np.take_along_axis(Z, k1[None], 0)[0]
    f = np.clip((tk - seuil) / np.where(np.abs(tk - tk1) < 1e-6, 1e-6, tk - tk1), 0, 1); z = zk + f * (zk1 - zk)
    return np.where(a, np.where(k1 == k, zk, z), 0)
def humide(T, RH):   # température humide (Stull 2011), °C, RH en %
    RH = np.clip(RH, 1, 100)
    return T * np.arctan(.151977 * np.sqrt(RH + 8.313659)) + np.arctan(T + RH) - np.arctan(RH - 1.676331) + .00391838 * RH ** 1.5 * np.arctan(.023101 * RH) - 4.686035
i2 = lambda x, k=1, o=0: np.round(np.clip(np.nan_to_num((x - o) * k, nan=0), -32767, 32767)).astype('i2')
pct = lambda x: x * 100 if np.nanmax(x) <= 1.0001 else x

def niveaux(N):
    """N = dict(p, t, z, r) -> z500 (m), t850 (°C), iso0 (m), lpn (m) ; ce qui manque est omis."""
    p = list(N['p']); o = {}; T = np.asarray(N['t'], 'f4') - 273.15; Z = np.asarray(N['z'], 'f4') / 9.80665
    if 500 in p: o['z500'] = Z[p.index(500)]
    if 850 in p: o['t850'] = T[p.index(850)]
    ordre = np.argsort(-np.array(p))   # de bas en haut (pression décroissante)
    T, Z = T[ordre], Z[ordre]
    if len(p) >= 3: o['iso0'] = croise(T, Z, 0.)
    if N.get('r') is not None and len(p) >= 3: o['lpn'] = croise(humide(T, np.asarray(N['r'], 'f4')[ordre]), Z, 1.)
    return o

def profil(N):
    """Profil vertical du modèle (19/12, carte Température corrigée par le relief, voir cartes_modeles_rendu.t2_relief) : température (°C)
    et altitude (m) de chaque niveau de pression, du bas vers le haut, 400 hPa exclu (inutile sous 5 500 m)."""
    p = np.array(N['p']); k = [i for i in np.argsort(-p) if p[i] >= 500]
    return {'_nt': np.asarray(N['t'], 'f4')[k] - 273.15, '_nz': np.asarray(N['z'], 'f4')[k] / 9.80665}

def ecrit(OUT, h, F, avant):
    """Mêmes clés et codages qu'AROME (cartes_modeles_extrait.ecrit), mais tout sur la grille native du modèle (pas de demi-résolution)."""
    d = {}
    if 'pmer' in F: d['pmer'] = i2(F['pmer'], 1, 100000)                      # Pa - 100000 (0 = hors domaine)
    for n in ('z500', 'iso0', 'lpn'):
        if n in F: d[n] = i2(F[n])                                            # m
    if 'sd' in F: sd = np.nan_to_num(F['sd']); d['sd'] = i2(np.where((sd >= 0) & (sd < 50), sd, 0), 100)   # neige au sol (facultatif) : m → cm ; valeurs manquantes (énormes) → 0
    if 't850' in F: d['t850'] = i2(F['t850'], 100)                            # centièmes de °C
    if 't2' in F: d['t2'] = i2(F['t2'] - 273.15, 100)                         # centièmes de °C
    if '_nt' in F and '_nz' in F: d['nt'], d['nz'] = i2(F['_nt'], 100), i2(F['_nz'])   # profil vertical : centièmes de °C, m
    if 'raf' in F: d['raf'] = F['raf'].astype('f2')                           # m/s
    if 'u' in F and 'v' in F: d['u'], d['v'] = F['u'].astype('f2'), F['v'].astype('f2')
    if 'u300' in F and 'v300' in F: d['u300'], d['v300'] = F['u300'].astype('f2'), F['v300'].astype('f2')   # m/s, courant-jet
    if 'z300' in F: d['z300'] = i2(F['z300'] / 9.80665)                     # m
    for n in ('cl', 'cm', 'ch'):
        if n in F: d[n] = np.round(np.clip(np.nan_to_num(pct(F[n])), 0, 100)).astype('u1')
    if 'cape' in F: d['cape'] = np.clip(np.nan_to_num(F['cape']), 0, 60000).astype('f2')
    for n in ('tp', 'sn', 'gr'):   # cumuls depuis le run, et précipitations depuis l'échéance précédente (« h » : de l'heure pour AROME)
        if n in F:
            c = np.clip(np.nan_to_num(F[n]), 0, None); d['c' + n] = c.astype('f2')
            if avant.get('_vu'): d['h' + n] = np.clip(c - avant.get(n, 0), 0, None).astype('f2')   # champ apparu en cours de run : cumul depuis 0
            avant[n] = c
    avant['_vu'] = True   # première échéance passée : les suivantes ont leurs précipitations « depuis l'échéance précédente »
    if 'tp' in F:   # neige et grésil absents : zéro (le rendu sépare la pluie)
        for n in ('sn', 'gr'):
            if 'c' + n not in d:
                d['c' + n] = np.zeros_like(d['ctp'])
                if 'htp' in d: d['h' + n] = np.zeros_like(d['htp'])
    np.savez_compressed(f'{OUT}/h{h:02d}.npz', **d)
    return sorted(d)

def europe(OUT, h, E, G):
    """Vue Europe-Atlantique : pression, 500 hPa et 300 hPa sur la grille du cadre large, dans <sortie>/europe/ (mêmes codages que ecrit)."""
    g = {k: (int(v) if k in ('nj', 'ni', 'jpos') else float(v)) for k, v in E.pop('_grille').items()}
    if G.setdefault('g', g) != g or any(np.shape(E.get(k)) != (g['nj'], g['ni']) for k in ('pmer', 'z500', 'u300', 'v300', 'z300')): log(f'+{h} h : vue Europe incohérente, ignorée'); return False
    os.makedirs(f'{OUT}/europe', exist_ok=True)
    np.savez_compressed(f'{OUT}/europe/h{h:02d}.npz', pmer=i2(E['pmer'], 1, 100000), z500=i2(E['z500']), u300=E['u300'].astype('f2'), v300=E['v300'].astype('f2'), z300=i2(E['z300'] / 9.80665))
    return True

def synthetique(INFO):
    """Extracteur factice (contrôle sans réseau) : grille 0,25° de -16 à 22 E, 60 à 34 N, échéances 0, 3, 6."""
    la, lo = np.arange(60, 33.99, -.25), np.arange(-16, 22.01, .25); LO, LA = np.meshgrid(lo, la); G = dict(la0=60., lo0=-16., dla=.25, dlo=.25, nj=len(la), ni=len(lo), jpos=0)
    la2, lo2 = np.arange(72, 24.99, -.5), np.arange(-60, 40.01, .5); LO2, LA2 = np.meshgrid(lo2, la2)
    def eu(ph):   # cadre Europe-Atlantique : un jet ondulé et une dépression qui avance vers l'est
        axe = 50 + 6 * np.sin(LO2 / 15 + ph); vit = 70 * np.exp(-((LA2 - axe) / 5) ** 2)
        return dict(_grille=dict(la0=72., lo0=-60., dla=.5, dlo=.5, nj=len(la2), ni=len(lo2), jpos=0), pmer=(101500 - 3500 * np.exp(-(((LO2 + 30 - 10 * ph) / 9) ** 2 + ((LA2 - 55) / 6) ** 2))).astype('f4'),
                    z500=(5600 - 12 * (LA2 - 45) + 60 * np.sin(LO2 / 15 + ph)).astype('f4'), u300=(vit * .95).astype('f4'), v300=(vit * .3 * np.cos(LO2 / 15 + ph)).astype('f4'),
                    z300=((9200 - 18 * (LA2 - 45) + 80 * np.sin(LO2 / 15 + ph)) * 9.80665).astype('f4'))
    def run_dispo(): return '2026-12-15T00:00:00Z'
    def echeances(run): return [0, 3, 6]
    def champs(run, echs):
        P = [1000, 925, 850, 700, 600, 500, 400]
        for h in echs:
            ph = h / 6; T0 = 288 - .6 * (LA - 34) + 2 * np.sin(LO / 5 + ph)
            yield h, {'_grille': G, 'pmer': (101300 + 900 * np.sin(LA / 4 + ph) * np.cos(LO / 6)).astype('f4'), 't2': T0.astype('f4'),
                      'u': (6 * np.cos(LA / 3 + ph)).astype('f4'), 'v': (4 * np.sin(LO / 4)).astype('f4'), 'raf': (12 + 6 * np.cos(LA / 3)).astype('f4'),
                      'tp': (np.clip(np.sin(LO / 3 + LA / 4), 0, None) * h).astype('f4'), 'sn': (np.clip(np.sin(LO / 3 + LA / 4), 0, None) * h * (LA > 50)).astype('f4'),
                      'cl': (50 + 50 * np.sin(LA / 2 + ph)).astype('f4'), 'cm': (40 + 40 * np.cos(LO / 3)).astype('f4'), 'ch': np.full(LA.shape, 20, 'f4'), 'cape': np.clip(300 * np.sin(LO / 2), 0, None).astype('f4'), 'sd': np.clip((LA - 42) / 10 + .4 * np.sin(LO), 0, 2).astype('f4'),
                      'niv': dict(p=P, t=np.stack([T0 - .0065 * 9.80665 * 0 - 6.5 * k for k in range(len(P))]).astype('f4'),
                                  z=np.stack([(110 + 1500 * k) * 9.80665 * np.ones_like(LA) for k in range(len(P))]).astype('f4'), r=np.full((len(P),) + LA.shape, 70, 'f4')),
                      'u300': (35 + 35 * np.cos((LA - 48) / 4 + ph)).astype('f4'), 'v300': (12 * np.sin(LO / 6)).astype('f4'), 'z300': ((9150 - 40 * (LA - 45)) * 9.80665).astype('f4'),
                      'europe': eu(ph)}
    return run_dispo, echeances, champs

def main():
    a = sys.argv[1:]; mod = a[0]; synth = '--synthetique' in a; OUT = a[a.index('--sortie') + 1] if '--sortie' in a else f'cartes_modeles_{mod}'
    os.makedirs(OUT, exist_ok=True); t0 = time.time()
    if synth: INFO = {'mod': mod, 'nom': f'{mod.upper()} (synthétique)', 'res': .25, 'source': 'essai', 'licence': '-'}; run_dispo, echeances, champs = synthetique(INFO)
    else:
        sp = importlib.util.spec_from_file_location(f'src_{mod}', f'{RAC}/cartes_modeles_src_{mod}.py'); S = importlib.util.module_from_spec(sp); sp.loader.exec_module(S)
        INFO, run_dispo, echeances, champs = S.INFO, S.run_dispo, S.echeances, S.champs
    run = run_dispo()
    if not run: sys.exit(f'{mod} : aucun run complet')
    log(mod.upper(), 'RUN', run)
    if os.environ.get('DEJA') == run: open(f'{OUT}/rien', 'w').write(run); log('run déjà publié, rien à faire'); return
    echs = sorted(set(int(h) for h in echeances(run))); G, faits, avant, forme = None, [], {}, None; GE, faits_eu = {}, []
    for h, F in champs(run, echs):
        g = F.pop('_grille'); g = {k: (int(v) if k in ('nj', 'ni', 'jpos') else float(v)) for k, v in g.items()}
        if G is None: G = g; forme = (G['nj'], G['ni'])
        elif g != G: sys.exit(f'grille changée à +{h} h : {g} au lieu de {G}')
        if 'pmer' not in F: log(f'+{h} h : pas de pression mer, échéance ignorée'); continue
        E = F.pop('europe', None)
        if E is not None and europe(OUT, h, E, GE): faits_eu.append(h)
        N = F.pop('niv', None); dir_ = {k: F.pop(k) for k in ('iso0', 'lpn') if k in F}   # iso0 / lpn fournis par le modèle (m, NaN là où il n'en donne pas)
        if N is not None:
            try: F.update(niveaux(N))
            except Exception as e: log(f'+{h} h : niveaux inutilisables', repr(e)[:120])
            try: F.update(profil(N))
            except Exception as e: log(f'+{h} h : profil inutilisable', repr(e)[:120])
        for k, v in dir_.items():   # le champ du modèle a la priorité ; ses trous sont complétés par le calcul sur les niveaux
            v = np.asarray(v, 'f4'); F[k] = np.where(np.isfinite(v), v, F[k]) if k in F and np.shape(F[k]) == v.shape else v
        for k, v in list(F.items()):
            if (np.shape(v)[1:] if k in ('_nt', '_nz') else np.shape(v)) != forme: log(f'+{h} h : {k} de forme {np.shape(v)}, ignoré'); F.pop(k)   # profil : (niveaux,) + forme
        cles = ecrit(OUT, h, F, avant); faits.append(h); log(f'+{h} h', cles, round(time.time() - t0), 's')
    if not faits: sys.exit(f'{mod} : aucune échéance écrite')
    M = {'run': run, 'mod': mod, 'nom': INFO.get('nom', mod), 'res': INFO.get('res'), 'source': INFO.get('source'), 'licence': INFO.get('licence'),
         'echeances': faits, 'grilles': {'fin': G}, 'total_s': round(time.time() - t0)}
    if faits_eu: json.dump({**M, 'echeances': faits_eu, 'grilles': {'fin': GE['g']}, 'zone': 'europe'}, open(f'{OUT}/europe/mesures.json', 'w'), indent=0)
    json.dump(M, open(f'{OUT}/mesures.json', 'w'), indent=0); log('FINI', mod, len(faits), 'échéances en', M['total_s'], 's')

if __name__ == '__main__': main()
