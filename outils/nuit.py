"""Nuits froides qui se suivent : l'erreur de la nuit passée, corrigée pour la nuit qui vient (demande de Raph du 26/12 : « quand le temps est sec,
j'ai l'impression que tu surestimes à chaque fois la température nocturne de Saint-Pierre-de-Chartreuse »).

Constat (relevés contre prévisions archivées, 10/12 -> 26/12, et 66 jours de cache appr/) : par nuit claire et calme, tous les modèles sont trop doux dans
les vallées de montagne ; le biais appris (apprendre.py) mélange toutes les nuits et n'en retire qu'une partie. L'erreur d'une nuit froide se répète la nuit
froide suivante (pente ~0,5), pas après un changement de temps, et plus du tout au-delà d'un jour : la correction ne porte donc que sur la nuit qui vient.

  correction(station) = pente x (mesure - prévision de la nuit passée) x f(refroidissement prévu cette nuit) x f(refroidissement prévu la nuit passée)
  - refroidissement prévu : moyenne 12-14 h UTC moins moyenne 0-6 h UTC ; f = logistique centrée sur 4 °C (nuit grise ou agitée : ~0) ;
  - pente : apprise par station sur le cache appr/ (mesures - mélange, biais médian retiré), tirée vers celle de son groupe (500 m et plus / plus bas).
Écrit biais/nuit.json (lu par modeles.corrige_nuit). Rien n'est écrit si les données manquent : prévision d'avant.
  python outils/nuit.py [--branche REF]      REF : version de la branche historique (FETCH_HEAD par défaut)"""
import datetime as dt, glob, gzip, io, json, os, subprocess, sys
import numpy as np
U = dt.timezone.utc; VIDE = -32768; HN = range(0, 7)
SEUIL, LARG, TIRE, WMAX, CMAX, GR = 4., 1., 40., .9, 3., .0065
froid = lambda x: 1 / (1 + np.exp(-(np.asarray(x, 'f8') - SEUIL) / LARG))

def pentes(dossier, alt, fin=None, jours=66):
    """{station: pente}, {groupe: pente} d'après le cache appr/ (jours avant fin, AAAAMMJJ exclu)."""
    X, Y, L = [], [], []
    for f in sorted(glob.glob(os.path.join(dossier, '*.npz'))):
        k = os.path.basename(f)[:-4]
        if k not in alt: continue
        try: z = np.load(f); pj, pv, mj, mv = (z[n] for n in ('pj', 'pv', 'mj', 'mv'))
        except Exception: continue
        P = {int(j): np.where(pv[i, 0] == VIDE, np.nan, pv[i, 0] / 10) for i, j in enumerate(pj)}; M = {int(j): np.where(mv[i] == VIDE, np.nan, mv[i] / 10) for i, j in enumerate(mj)}
        J = [j for j in sorted(set(P) & set(M)) if fin is None or j < fin][-jours:]
        if len(J) < 15: continue
        E = np.array([M[j][:7] - P[j][:7] for j in J])
        with np.errstate(all='ignore'):
            import warnings; warnings.simplefilter('ignore'); e = np.nanmean(E, 1) - np.nanmedian(E) * len(J) / (len(J) + 5)
            fr = np.array([np.nanmean(P[a][12:15]) - np.nanmean(P[j][:7]) if (a := veille(j)) in P else np.nan for j in J])
        x, y = [], []
        for i in range(1, len(J)):
            if veille(J[i]) != J[i - 1]: continue
            v = np.clip(e[i - 1], -5, 5) * froid(fr[i]) * froid(fr[i - 1])
            if np.isfinite(v) and np.isfinite(e[i]): x.append(v); y.append(np.clip(e[i], -5, 5))
        if x: L.append(k); X.append((np.dot(x, y))); Y.append(np.dot(x, x))
    if len(L) < 30: return None
    X, Y = np.array(X), np.array(Y); h = np.array([alt[k] >= 500 for k in L]); g = {}
    for c in (True, False): g[c] = float(np.clip(X[h == c].sum() / max(Y[h == c].sum(), 1e-6), 0, .8)) if (h == c).sum() >= 10 else 0.
    w = np.clip((X + TIRE * np.where(h, g[True], g[False])) / (Y + TIRE), 0, WMAX)
    return dict(zip(L, w.tolist())), g
def veille(j): return int((dt.datetime.strptime(str(j), '%Y%m%d') - dt.timedelta(days=1)).strftime('%Y%m%d'))

def lit(z):
    """Archive d'un passage -> (instants, ids, altitudes, températures à l'altitude des stations SANS la correction de nuit déjà posée)."""
    r = dt.datetime.fromisoformat(str(z['run']).replace('Z', '+00:00')); T = z['st_mix_t'].astype('f8'); za, zs = z['st_za'].astype('f8'), z['st_z'].astype('f8')
    g = z['st_gam'].astype('f8') if 'st_gam' in z.files else GR
    T = T + g * np.nan_to_num(za - zs)
    if 'st_nuit' in z.files: T = T - np.nan_to_num(z['st_nuit'].astype('f8'))
    return [r + dt.timedelta(hours=i + 1) for i in range(len(T))], [str(x) for x in z['st_id']], zs, T
def nuit_de(maintenant):
    """Matin (0 h UTC) de la nuit à corriger : celle en cours jusqu'à 8 h UTC, sinon la suivante."""
    j = maintenant.replace(hour=0, minute=0, second=0, microsecond=0); return j if maintenant.hour < 8 else j + dt.timedelta(days=1)

def calcule(maintenant, A, obs, W, G):
    """A : {heure du passage: archive chargée} ; obs : {(station, 'AAAA-MM-JJTHH'): °C} ; renvoie (matin, ids, altitudes, corrections, détail)."""
    m = nuit_de(maintenant); hier = m - dt.timedelta(days=1); L = {}
    for r in sorted(A):
        if r <= maintenant and r > m - dt.timedelta(hours=62):
            try: L[r] = lit(A[r])
            except Exception: pass
    def serie(h0, hs, avant):   # dernière prévision faite avant l'instant « avant » qui couvre les heures h0 + hs : {station: moyenne}
        for r in sorted((r for r in L if r <= avant), reverse=True):
            TS, ids, z, T = L[r]; ix = [TS.index(h0 + dt.timedelta(hours=h)) for h in hs if h0 + dt.timedelta(hours=h) in TS]
            if len(ix) >= len(hs) - 1: return {k: (float(T[ix, j].mean()), float(z[j]), {TS[i]: T[i, j] for i in ix}) for j, k in enumerate(ids)}
        return {}
    ap1 = serie(hier, range(12, 15), maintenant); n1 = serie(m, HN, maintenant)
    ap0 = serie(hier - dt.timedelta(days=1), range(12, 15), hier - dt.timedelta(hours=4)); n0 = serie(hier, HN, hier - dt.timedelta(hours=4))
    ids, Z, C, D = [], [], [], []
    for k in n1:
        if k not in n0 or k not in ap1 or k not in ap0: continue
        e = [obs[(k, t.strftime('%Y-%m-%dT%H'))] - v for t, v in n0[k][2].items() if (k, t.strftime('%Y-%m-%dT%H')) in obs]
        if len(e) < 4: continue
        z = n1[k][1]; f1, f0 = ap1[k][0] - n1[k][0], ap0[k][0] - n0[k][0]; e = float(np.clip(np.mean(e), -5, 5))
        c = float(np.clip(W.get(k, G[z >= 500]) * e * froid(f1) * froid(f0), -CMAX, CMAX)); ids.append(k); Z.append(z); C.append(c); D.append((e, f1, f0))
    return m, ids, Z, C, D

def releves(fichiers):
    o = {}
    for b in fichiers:
        for r in json.loads(gzip.decompress(b)):
            if r.get('t') is not None: o[(r['geo_id_insee'], r['validity_time'][:13])] = r['t'] - 273.15
    return o
def main():
    ref = sys.argv[sys.argv.index('--branche') + 1] if '--branche' in sys.argv else 'FETCH_HEAD'; git = lambda *a: subprocess.run(['git', *a], capture_output=True, check=True).stdout
    now = dt.datetime.now(U); noms = git('ls-tree', '-r', '--name-only', ref).decode().split('\n'); A = {}
    for n in noms:
        if n.startswith('prev/2') and n.endswith('.npz'):
            r = dt.datetime.strptime(n[5:15], '%Y%m%d%H').replace(tzinfo=U)
            if now - r < dt.timedelta(hours=66): A[r] = np.load(io.BytesIO(git('show', f'{ref}:{n}')))
    J = {(now - dt.timedelta(days=i)).strftime('%Y%m%d') for i in range(3)}; F = [git('show', f'{ref}:{n}') for n in noms if n.startswith('obs/2') and n[4:12] in J]
    F += [open(f, 'rb').read() for f in glob.glob('obs/dernieres.json.gz')]; obs = releves(F)
    import csv; S = {}
    for r in csv.reader(open('obs/stations.csv', encoding='latin-1'), delimiter=';'):
        try: S[r[0]] = (float(r[3]), float(r[4]), float(r[5]))
        except (ValueError, IndexError): pass
    P = pentes('appr', {k: v[2] for k, v in S.items()})
    if P is None: raise RuntimeError('cache appr/ insuffisant')
    m, ids, Z, C, D = calcule(now, A, obs, *P); k = [i for i, s in enumerate(ids) if s in S]
    if len(k) < 20: raise RuntimeError(f'{len(k)} stations seulement')
    json.dump(dict(fait=now.strftime('%Y-%m-%dT%H:%MZ'), matin=m.strftime('%Y-%m-%dT%H:%M:%SZ'), st=[[S[ids[i]][0], S[ids[i]][1], Z[i], round(C[i], 2)] for i in k]), open('biais/nuit.json', 'w'), separators=(',', ':'))
    c = np.array(C); print(f'nuit du {m:%d/%m} : {len(k)} stations, {(abs(c) >= .3).sum()} corrigées de 0,3 °C ou plus (de {c.min():.1f} à {c.max():.1f} °C) ; pentes {P[1][True]:.2f} (500 m et plus) et {P[1][False]:.2f}',
        '; Saint-Pierre-de-Chartreuse', next((f'{C[i]:+.1f} °C (nuit passée {D[i][0]:+.1f}, refroidissements {D[i][1]:.1f} et {D[i][2]:.1f})' for i, s in enumerate(ids) if s == '38442008'), 'inconnue'), flush=True)
if __name__ == '__main__':
    if os.path.exists('biais/nuit.json'): os.remove('biais/nuit.json')
    try: main()
    except Exception as e: print('nuits froides : pas de correction :', repr(e)[:200], flush=True)
