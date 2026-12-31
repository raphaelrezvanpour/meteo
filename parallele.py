"""Collecte en parallèle : chaque modèle dans sa propre tâche GitHub (une « partie »), puis le mélange qui assemble et publie
(.github/workflows/collecte-parallele.yml). Mêmes calculs et mêmes sorties que `python collecte.py`, qui reste utilisable d'un seul tenant :
les étapes viennent de collecte.py (phase_arome, semaine, phase_fin…) et de modeles.py, rien n'est recopié.

  python parallele.py sonde <partie>    run du modèle disponible -> clé du cache (écrit dans GITHUB_OUTPUT : prefixe, cle, arome_run, arome_nh)
  (parties : arome, ifs, arpege, icon, noaa, montagne, ens = fiabilité de chaque jour d'après les ensembles, voir ens.py,
   ch2 = ICON-CH2 de MeteoSwiss pour le mélange des jours de J+2 à J+4, lu dans les fichiers ouverts d'Open-Meteo sur AWS, voir ich2.py)
  python parallele.py partie <partie>   calcul -> parties/<partie>/ (partie.pkl, meta.json ; AROME : aussi sortie/ = les cartes)
  python parallele.py etat <partie> <source>   source = calcul | cache | repris : note l'origine, écarte une reprise trop vieille
  python parallele.py melange           assemble les parties présentes -> sortie/ (previsions.json, c/, s/, cartes…) + résumé des durées

Points : les parties calculent aux villes, communes, sommets, à TOUTES les stations Météo-France connues (obs/stations.csv), à celles des pays voisins
(obs/voisins_stations.json, liste stable lue dans la branche historique comme obs/stations.csv) et à la grille des cartes ; le mélange ne garde que
les stations qui ont mesuré, dans l'ordre de stations_obs() : mêmes points, même ordre que d'un seul tenant.
Une partie absente (panne, budget de temps dépassé) est reprise du passage précédent (cache), si elle n'est pas trop vieille, sinon laissée de côté :
le mélange se fait sans elle, comme modeles.melange le fait déjà quand une source manque. Sans AROME, la prévision précédente est republiée.
Essai : PANNE=icon (échec forcé), PANNE=icon:lent (dépasse son budget), plusieurs séparées par des virgules."""
import subprocess, csv, datetime as dt, hashlib, json, os, pickle, re, shutil, sys, time, types
import numpy as np, requests
import collecte as C

UTC = dt.timezone.utc
PARTIES = ('arome', 'ifs', 'arpege', 'icon', 'noaa', 'montagne', 'ens', 'ch2')
FORMAT = 1                                    # à changer si le contenu d'une partie change de forme (les reprises d'un autre format sont écartées)
DOS = os.environ.get('PARTIES', 'parties')
AGE_MAX = dict(arome=15, ifs=48, arpege=36, icon=36, noaa=42, montagne=48, ens=36, ch2=30)   # âge maximal (h, depuis l'heure du run) d'une partie reprise ; ch2 : un run de 30 h couvre encore J+2 et J+3 (120 h)
CODE = ('collecte.py', 'modeles.py', 'ens.py', 'ich2.py', 'sondes.py', 'montagne.py', 'gradient.py', 'lpn.py', 'parallele.py', 'villes.json', 'site/communes.json', 'site/sommets.json', 'stations3d.json', 'grilles.json', 'emprise.json', 'outils/emprise.py', 'stations_ski.json', 'outils/relief_carte.npz',
        'site/complements/sommets-bas.json', 'site/complements/be.json', 'site/complements/ch.json', 'site/complements/lu.json')   # lieux lus à la demande (collecte.complements)
ENVS = ('HEURES', 'ZONE', 'ISO0', 'ISO0_IFS', 'GRADIENT', 'ARCHIVE_STATIONS')
log = lambda *a: print(*a, flush=True)
heure = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
iso = lambda d: d.strftime('%Y-%m-%dT%H:00:00Z')

def sortie_gh(**kv):
    """Sorties d'étape GitHub (GITHUB_OUTPUT), et rappel dans le journal."""
    f = os.environ.get('GITHUB_OUTPUT')
    for k, v in kv.items():
        log(f'{k}={v}')
        if f: open(f, 'a').write(f'{k}={v}\n')
def code():
    """Empreinte du code et des réglages : une partie gardée en cache n'est réutilisée telle quelle qu'avec le même code."""
    h = hashlib.sha1()
    for f in CODE:
        if os.path.exists(f): h.update(open(f, 'rb').read())
    for e in ENVS: h.update(f'{e}={os.environ.get(e, "")};'.encode())
    return h.hexdigest()[:10]
def stations_toutes(f='obs/stations.csv', fv='obs/voisins_stations.json'):
    """Toutes les stations de la liste Météo-France, avec le même filtre que collecte.stations_obs (altitude connue, même cadre), puis celles des pays voisins
    (liste stable obs/voisins_stations.json, voir outils/voisins_prep.py ; identifiants « ch:… », « be:… », « lu:… », rangés après les codes Météo-France), triées."""
    D = {}
    if not os.path.exists(f): log('liste des stations absente : parties calculées sans les stations Météo-France (pas de recalage par elles)')
    else:
        for r in csv.reader(open(f, encoding='latin-1'), delimiter=';'):
            try: z, a, b = float(r[5]), float(r[3]), float(r[4])
            except (ValueError, IndexError): continue
            if 41 < a < 51.5 and -5.5 < b < 10: D[r[0]] = (a, b, z)
    VO = C.voisins_catalogue(fv)
    if VO: log('stations des pays voisins calculées par cette partie :', len(VO))
    D.update(VO)
    ids = sorted(D)
    return dict(id=ids, la=np.array([D[i][0] for i in ids]), lo=np.array([D[i][1] for i in ids]), z=np.array([D[i][2] for i in ids])) if ids else None
def points():
    V, CO, SO = C.lieux_base(); ST = stations_toutes(); la, lo, g0, GRr, GRc, ZT = C.lieux(V, CO, SO, ST)
    h = hashlib.sha1()
    for a in (la, lo, ZT): h.update(np.round(np.nan_to_num(np.asarray(a, 'f8'), nan=-9999.), 5).tobytes())   # arrondi : la grille (log, tan, exp) peut différer au dernier chiffre d'un processeur à l'autre
    meta = dict(format=FORMAT, ids=ST['id'] if ST else [], nfixe=len(V) + len(CO) + len(SO), n=len(la), g0=g0, points=h.hexdigest()[:10])
    return V, CO, SO, la, lo, g0, ZT, meta
def prefixe(nom, meta): return f"{os.environ.get('CACHE_PREFIXE', 'p')}-{nom}-F{FORMAT}-{meta['points']}-"
def propre(s): return re.sub(r'[^0-9A-Za-z_.+-]', '', str(s))

# ---------------- sondes : quel run chaque partie prendrait-elle maintenant ? (mêmes recherches que les fonctions de collecte.py / modeles.py)
def sonde_run(nom):
    now = dt.datetime.now(UTC)
    if nom == 'arome':
        run, NH = C.dernier_run(); NH = int(os.environ.get('HEURES') or NH); sortie_gh(arome_run=run, arome_nh=NH); return f'{run}-{NH}h'
    if nom == 'ifs' and hasattr(C, 'run_ifs'):   # même choix que semaine() : dernière échéance entièrement publiée
        d = next(C.run_ifs(C.MIROIRS_IFS[0], list(range(3, 145, 3)) + list(range(150, 217, 6))), None); return iso(d) if d else None
    if nom in ('ifs', 'montagne'):   # semaine() : dernière échéance 216 h ; montagne.ifs() : 144 h
        fin = 216 if nom == 'ifs' else 144
        for i in range(8):
            d = now - dt.timedelta(hours=6 * i); z = d.hour // 12 * 12
            if requests.get(f'{C.MIROIRS_IFS[0]}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-{fin}h-oper-fc.index', timeout=30).status_code == 200:
                return f'{d:%Y-%m-%d}T{z:02d}:00:00Z' if nom == 'ifs' else f'{d:%Y%m%d}{z:02d}+{now:%Y%m%d}'   # montagne : neige au sol vue la veille, change chaque jour
        return None
    if nom in ('arpege', 'icon'):   # 18/12 : même recherche que modeles.arpege / icon_eu (sondes.py : dernier run COMPLET, depuis le cycle en cours)
        import sondes; r = getattr(sondes, nom)(now); return iso(r) if r else None   # même forme que le run de la partie (2026-12-18T12:00:00Z)
    if nom == 'noaa':
        r = []
        for B, dec, k, fin in (('https://noaa-gfs-bdp-pds.s3.amazonaws.com', 4, None, 384), ('https://noaa-gefs-pds.s3.amazonaws.com', 6, 'gec00', 384), ('https://noaa-gefs-pds.s3.amazonaws.com', 6, 'gespr', 204)):
            for i in range(6):
                d = now - dt.timedelta(hours=6 * i + dec); z = d.hour // 6 * 6
                u = f'{B}/gfs.{d:%Y%m%d}/{z:02d}/atmos/gfs.t{z:02d}z.pgrb2.0p50.f{fin:03d}.idx' if k is None else f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/{k}.t{z:02d}z.pgrb2a.0p50.f{fin:03d}.idx'
                if requests.head(u, timeout=30).status_code == 200: r.append(f'{d:%Y%m%d}{z:02d}'); break
            else: r.append('-')
        return '+'.join(r)
    if nom == 'ch2':   # ICON-CH2 : dernier run complet du dépôt ouvert d'Open-Meteo ; la sonde liste aussi ses fichiers (journal)
        import ich2; r = ich2.sonde(); return iso(r) if r else None
    if nom == 'ens':   # fiabilité par jour : runs des ensembles européen et américain
        import ens; a, b = ens.runs(now); u = ens.run_union()   # réunion des 133 scénarios publiée par cartes-modeles (ens/) : un nouveau run refait la partie
        return f"{a:%Y%m%d%H}+{b:%Y%m%d%H}+{u:%Y%m%d%H}" if a and b and u else f"{a:%Y%m%d%H}+{b:%Y%m%d%H}" if a and b else None   # un ensemble manquant : pas de cache, on recalcule (et on réessaie) à chaque passage
    raise ValueError(nom)
def sonde(nom):
    _, _, _, _, _, _, _, meta = points(); p = prefixe(nom, meta); sortie_gh(prefixe=p)
    if nom in [x.split(':')[0] for x in os.environ.get('PANNE', '').split(',')]: log('essai : panne forcée, pas de reprise du même run'); sortie_gh(cle=''); return
    try: r = sonde_run(nom)
    except Exception as e: log('sonde', nom, 'en échec :', repr(e)[:150]); r = None
    sortie_gh(cle=f'{p}{propre(r)}-{code()}' if r else '')

# ---------------- une partie
def panne(nom):
    for p in os.environ.get('PANNE', '').split(','):   # ex. PANNE=arpege,noaa:lent
        if p.split(':')[0] == nom:
            if p.endswith(':lent'): log('essai : partie', nom, 'volontairement trop lente'); time.sleep(6 * 3600)
            raise RuntimeError(f'essai : panne forcée de la partie {nom}')
def partie(nom):
    t0 = time.time(); panne(nom); V, CO, SO, la, lo, g0, ZT, meta = points(); import modeles as MO
    D = f'{DOS}/{nom}'; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
    if nom == 'arome':
        run = os.environ.get('AROME_RUN') or None; NH = int(os.environ.get('AROME_NH') or 0)
        if not run or not NH: run, NH = C.dernier_run(); NH = int(os.environ.get('HEURES') or NH)
        A = C.phase_arome(run, NH, V, la, lo, g0, ZT, t0); S = A['S']
        try: za = C.en(A['Zo'], la, lo) if A['Zo'] is not None else MO.relief_arome(run, la, lo)   # = modeles.relief_arome (même fichier, même lecture)
        except Exception as e: log('za indisponible :', repr(e)[:150]); za = None
        d = dict(run=run, NH=NH, S=S, mont=A['mont'], ok=A['bord'].ok, Zo=A['Zo'], GRILLE=dict(C.GRILLE), za=za); rid, rt = f'{run}-{NH}h', run
        complet = NH >= int(os.environ.get('HEURES') or 51) and za is not None and A['Zo'] is not None and len(S.get('so') or []) == NH and all(x[0] >= 0 for x in S['so']) \
            and len(S.get('z0') or []) == NH and len(S.get('gam') or []) == NH
        shutil.move(C.OUT, f'{D}/sortie')
    elif nom == 'ifs':
        jours = C.semaine(la, lo, C.zt_points(ZT, la))   # 'tl' : air libre d'IFS à l'altitude des lieux (sommets)
        try: zi = MO.relief_ifs(jours['run'], la, lo)
        except Exception as e: log('zi indisponible :', repr(e)[:160]); zi = None
        d = dict(jours=jours, zi=zi); rid = rt = jours['run']; complet = zi is not None and all(jours.get(k) is not None for k in ('so', 'pm', 'z0', 'h'))
    elif nom == 'arpege':
        r = MO.arpege(la, lo)
        if r is None: raise RuntimeError('ARPEGE : aucun run')
        d = dict(arp=r); rid = rt = iso(r['run']); complet = bool(r['h']) and r['h'][-1] >= 96 and len(r.get('cl') or {}) > 0 and r['oro'] is not None
    elif nom == 'icon':
        r = MO.icon_eu(la, lo)
        if r is None: raise RuntimeError('ICON-EU : aucun run')
        d = dict(icon=r); rid = rt = iso(r['run']); complet = r['h'][-1] >= 120 and len(r.get('cl') or {}) > 0 and r['oro'] is not None
    elif nom == 'noaa':
        d = {}
        for k, f in (('gfs', MO.gfs), ('gefs', MO.gefs), ('gsp', MO.gefs_dispersion)):
            try: d[k] = f(la, lo)
            except Exception as e: log(k, 'indisponible :', repr(e)[:160]); d[k] = None
        if all(v is None for v in d.values()): raise RuntimeError('GFS et GEFS indisponibles')
        rid = '+'.join(f"{d[k]['run']:%Y%m%d%H}" if d[k] else '-' for k in ('gfs', 'gefs', 'gsp')); rt = iso(next(d[k]['run'] for k in ('gfs', 'gefs', 'gsp') if d[k]))
        complet = all(v is not None for v in d.values())
    elif nom == 'montagne':
        import montagne as M
        ir = M.ifs(*M.points()); so = M.sol()
        d = dict(ifs=ir, sol=so); rt = ir[0]; rid = f"{heure(ir[0]):%Y%m%d%H}+{dt.datetime.now(UTC):%Y%m%d}"; complet = True
    elif nom == 'ch2':   # ICON-CH2 (MeteoSwiss, 2 km) : mélange des jours de J+2 à J+4 (modeles.melange) ; absent -> mélange d'avant
        import ich2; r = ich2.lire(la, lo)
        if r is None: raise RuntimeError('ICON-CH2 : aucun run complet')
        d = dict(ch2=r); rid = rt = iso(r['run']); complet = bool(r['h']) and r['h'][-1] >= 96 and len(r['tp']) > 1
    elif nom == 'ens':
        iq = [i for i, s in enumerate(meta['ids']) if ':' not in s]   # stations Météo-France seulement (l'étude ensemble les compare aux relevés Météo-France)
        import ens; r = ens.fiabilite(la, lo, ix_q=meta['nfixe'] + np.array(iq, int) if iq else None)
        if r is not None and r.get('gq'): r['gq']['ids'] = [meta['ids'][i] for i in iq]   # statistiques GEFS aux stations (étude ensemble, archivées par le mélange)
        if r is None: raise RuntimeError('ensembles indisponibles')
        d = dict(ens=r); rid = '+'.join(f'{x:%Y%m%d%H}' if x else '-' for x in (r['run_ens'], r['run_gefs']) + ((r['run_union'],) if r.get('run_union') else ())); rt = iso(r['run_gefs'] or r['run_ens'])
        complet = r['run_ens'] is not None and r['run_gefs'] is not None and len(r['dates']) >= 9
    else: raise ValueError(nom)
    meta.update(nom=nom, run=rid, run_t=rt, complet=bool(complet), duree=round(time.time() - t0), cree=dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%M:%SZ'), code=code(), source='calcul',
                alertes=list(C.ALERTES))   # éléments manquants de la partie (ex. lpn.json sans relief), repris par le contrôle avant publication
    if isinstance(d.get('jours'), dict):   # valeurs égales partagées (mémoire, voir modeles.partage) : pickle garde ce partage, le mélange les relit compactes
        import modeles as MO_; MO_.compacte(d['jours'])
    with open(f'{D}/partie.pkl', 'wb') as o: pickle.dump(d, o, protocol=5)
    json.dump(meta, open(f'{D}/meta.json', 'w'))
    log(f'partie {nom} : run {rid}, {"complète" if complet else "incomplète (pas gardée en cache)"}, {meta["duree"]} s, {round(os.path.getsize(f"{D}/partie.pkl") / 1e6, 1)} Mo')
    sortie_gh(complet='true' if complet else 'false', cle=f'{prefixe(nom, meta)}{propre(rid)}-{meta["code"]}')
def etat(nom, source):
    """Après le calcul, ou à défaut la reprise du cache : note l'origine de la partie ; écarte une reprise trop vieille ou d'un autre format."""
    D = f'{DOS}/{nom}'; f = f'{D}/meta.json'
    if not os.path.exists(f) or not os.path.exists(f'{D}/partie.pkl'): log(f'partie {nom} : ABSENTE (ni calcul, ni reprise possible) ; le mélange se fera sans elle'); shutil.rmtree(D, ignore_errors=True); return
    m = json.load(open(f)); age = (dt.datetime.now(UTC) - heure(m['run_t'])).total_seconds() / 3600
    if source == 'repris' and (m.get('format') != FORMAT or age > AGE_MAX[nom]):
        log(f'partie {nom} : la reprise du passage précédent (run {m["run"]}, {age:.0f} h) est trop vieille ou d\'un autre format : écartée'); shutil.rmtree(D, ignore_errors=True); return
    # retard de plus de 12 h sur le run qui devrait être complet (décision de Raph du 18/12, modeles.RETARD_MAX) : partie retirée plutôt que gardée
    if source == 'repris' and nom in ('arpege', 'icon', 'noaa', 'ifs', 'ch2'):
        try:
            import modeles as MO
            rt = MO.retard_run({'arpege': 'arp', 'noaa': 'gfs'}.get(nom, nom), heure(m['run_t']), dt.datetime.now(UTC))
            if MO.RETARD_PENTE > 0 and rt > MO.RETARD_MAX:
                log(f'partie {nom} : la reprise du passage précédent (run {m["run"]}) a {rt:.0f} h de retard (plus de {MO.RETARD_MAX:.0f} h) : écartée'); shutil.rmtree(D, ignore_errors=True); return
        except Exception as e: log(f'partie {nom} : retard incalculable ({repr(e)[:100]}), reprise gardée')
    m['source'] = source; m['age'] = round(age, 1); json.dump(m, open(f, 'w'))
    log(f'partie {nom} : {dict(calcul="calculée", cache="reprise du cache (même run, même code)", repris="REPRISE DU PASSAGE PRÉCÉDENT (modèle en panne ou trop lent)")[source]}, run {m["run"]}, âge {age:.1f} h, calcul {m["duree"]} s')

# ---------------- le mélange
def choix(x, ix, N, ixg, Ng):
    """Garde les points voulus (ix parmi N ; ixg parmi les Ng points hors grille, pour le gradient) dans toute structure de la partie."""
    if isinstance(x, np.ndarray):
        if x.ndim and x.shape[-1] == N: return x[..., ix]
        if x.ndim and x.shape[-1] == Ng: return x[..., ixg]
        return x
    if isinstance(x, dict): return {k: choix(v, ix, N, ixg, Ng) for k, v in x.items()}
    if isinstance(x, list):
        if len(x) == N: return [x[i] for i in ix]
        if len(x) == Ng: return [x[i] for i in ixg]
        return [choix(v, ix, N, ixg, Ng) for v in x]
    return x
def en_f4(x, _vu=None):
    """Mémoire (19/12) : tableaux réels en 8 octets des parties ramenés à 4 octets (7 chiffres significatifs : millionième de degré, de mm), en place
    dans les dictionnaires et listes. Tableaux de grandes valeurs (|x| >= 1e5 : pression en Pa, temps) laissés en 8 octets."""
    if isinstance(x, np.ndarray):
        if x.dtype == np.float64 and x.size:
            with np.errstate(all='ignore'): m = np.nanmax(np.abs(x)) if np.isfinite(x).any() else 0.
            if m < 1e5: return x.astype('f4')
        return x
    if isinstance(x, dict):
        for k in list(x): x[k] = en_f4(x[k])
        return x
    if isinstance(x, list):
        for i, v in enumerate(x):
            if isinstance(v, (np.ndarray, dict, list)): x[i] = en_f4(v)
        return x
    return x
GFS_TOUT = 300   # 22/12 : 288 -> 300, pas de 3 h des jours 8 à 10 (densifie3) même avec un run GFS en retard sur IFS ; h depuis le run GFS : au-delà, le mélange ne lit plus que t et tp, aux heures du GEFS (multiples de 6 h ; tendances au-delà de 10 jours)
def elague_gfs(G):
    """Mémoire (19/12) : au-delà de GFS_TOUT (jours de l'IFS : 264 h, plus l'écart entre les runs), seules la température et le cumul de pluie de GFS
    servent (tendances, aux heures du GEFS et 12 h avant : multiples de 6 h). Le reste est retiré à la lecture (GFS_ELAGUE=0 pour tout garder)."""
    if not isinstance(G, dict): return
    n = 0
    for k, v in G.items():
        if not isinstance(v, dict) or not v or not all(isinstance(h, (int, np.integer)) for h in v): continue
        for h in [h for h in v if h > GFS_TOUT and (k not in ('t', 'tp') or h % 6)]: del v[h]; n += 1
    log(f'GFS : {n} champs retirés au-delà de {GFS_TOUT} h (inutiles au mélange)')
def memoire_secours():
    """19/12 0 h 30 : le mélange a été tué trois fois de suite (« runner has received a shutdown signal », code 143, très probablement la mémoire :
    16 Go sur les machines GitHub) juste après « iso 0 des jours mélangé », dès que l'IFS de 12 UTC était frais, même calcul « au lieu » coupé.
    En attendant de trouver ce qui gonfle : 12 Go d'échange sur le disque /mnt (machines GitHub : sudo sans mot de passe) et la mémoire notée au journal."""
    try:
        if os.path.exists('/mnt') and not os.path.exists('/mnt/echange'):
            for c in (['sudo', 'fallocate', '-l', '12G', '/mnt/echange'], ['sudo', 'chmod', '600', '/mnt/echange'], ['sudo', 'mkswap', '/mnt/echange'], ['sudo', 'swapon', '/mnt/echange']):
                subprocess.run(c, check=True, capture_output=True, timeout=120)
        log('mémoire : ' + ' '.join(open('/proc/meminfo').read().split('\n')[:3]).replace('  ', '') + ' ; échange : ' + ' '.join(l for l in open('/proc/meminfo').read().split('\n') if l.startswith('SwapTotal')))
    except Exception as e: log(f'mémoire : échange de secours impossible ({repr(e)[:120]})')
def rss():
    try: return round(int([l for l in open('/proc/self/status') if l.startswith('VmRSS')][0].split()[1]) / 1e6, 1)
    except Exception: return None
def melange():
    memoire_secours()
    t0 = time.time(); V, CO, SO = C.lieux_base(); nfixe = len(V) + len(CO) + len(SO); M = {}
    annexes_notees()
    for nom in PARTIES:
        f = f'{DOS}/{nom}/meta.json'
        if not (os.path.exists(f) and os.path.exists(f'{DOS}/{nom}/partie.pkl')): continue
        m = json.load(open(f))
        if m.get('format') != FORMAT or m.get('nfixe') != nfixe: log(f'partie {nom} écartée : autre format ou autres lieux'); continue
        M[nom] = m
    res = ' | '.join(f"{n} " + (f"{M[n]['duree']} s ({M[n]['source']}, run {M[n]['run']}" + (f", âge {M[n]['age']} h" if M[n]['source'] == 'repris' else '') + ')' if n in M else 'ABSENT') for n in PARTIES)
    log('parties :', res)
    for n, m in M.items():
        for g, t in m.get('alertes') or []: C.alerte(g, f'partie {n} : {t}')
    if 'arome' not in M: return republier(M, t0)
    try: OB = C.stations_obs()
    except Exception as e: log('mesures indisponibles :', repr(e)[:150]); OB = None
    if OB:   # stations connues de toutes les parties (normalement toutes : les parties calculent à toutes les stations de la liste)
        connues = set.intersection(*[set(m['ids']) for n, m in M.items() if n not in ('montagne', 'ch2')])   # ch2 (facultatif, une partie de la France) : ne retire jamais de station
        garde = [i for i, s in enumerate(OB['id']) if s in connues]
        if len(garde) < len(OB['id']): log('stations mesurées absentes de la liste des parties, laissées de côté :', [s for s in OB['id'] if s not in connues][:20])
        OB = {k: ([v[i] for i in garde] if isinstance(v, list) else v[garde]) for k, v in OB.items()} if garde else None
    la, lo, g0, GRr, GRc, ZT = C.lieux(V, CO, SO, OB); ob = OB['id'] if OB else []
    def charge(nom):
        m = M[nom]; d = pickle.load(open(f'{DOS}/{nom}/partie.pkl', 'rb'))
        if m['nom'] == 'montagne': return d
        pos = {s: i for i, s in enumerate(m['ids'])}; ngr = m['n'] - m['g0']
        if ngr != len(la) - g0: raise RuntimeError(f'partie {nom} : autre grille')
        manque = [k for k, s in enumerate(ob) if s not in pos]   # seulement ch2 (voir connues) : stations absentes de sa liste -> sans valeur
        if manque and nom != 'ch2': raise RuntimeError(f'partie {nom} : stations absentes')
        ix = np.r_[np.arange(nfixe), nfixe + np.array([pos.get(s, 0) for s in ob], int), m['g0'] + np.arange(ngr)].astype(int)
        d = choix(d, ix, m['n'], ix[:g0], m['g0'])
        if manque and d.get('ch2'):
            r = d['ch2']; k = nfixe + np.array(manque, int); r['bord'] = np.array(r['bord'], 'f4'); r['bord'][k] = 0.; r['oro'] = np.array(r['oro'], 'f4'); r['oro'][k] = np.nan
            for c in ('t', 'tp', 'sn', 'z0'):   # 'sn', 'z0' : lecture directe chez MeteoSwiss (18/12), quand elle les donne
                for h in r.get(c) or {}: r[c][h] = np.array(r[c][h], 'f4'); r[c][h][k] = np.nan
            log(f'partie ch2 : {len(manque)} stations mesurées absentes de sa liste, sans ICON-CH2')
        return d
    import modeles as MO_; MO_.memoire('avant le chargement des parties'); F4 = os.environ.get('PARTIES_F4', '1') != '0'
    P = {}
    for nom in M:
        try:
            P[nom] = charge(nom)
            if F4 and nom not in ('montagne', 'ens'):   # mémoire : modèles en 4 octets (PARTIES_F4=0 pour revenir à 8)
                d_ = P[nom]; jo = d_.pop('jours', None) if isinstance(d_, dict) else None; en_f4(d_)
                if jo is not None: d_['jours'] = jo   # jours IFS : listes Python (voir modeles.partage), pas des tableaux
            if nom == 'noaa' and os.environ.get('GFS_ELAGUE', '1') != '0': elague_gfs(P[nom].get('gfs'))
            MO_.memoire(f'partie {nom} chargée')
        except Exception as e: log(f'partie {nom} illisible, laissée de côté :', repr(e)[:200])
    if 'arome' not in P: M.pop('arome', None); return republier(M, t0)
    PM.update(M)
    A = P['arome']; C.GRILLE.update(A['GRILLE']); C.RELIEF = A['Zo']
    if os.path.isdir(f'{DOS}/arome/sortie'): shutil.copytree(f'{DOS}/arome/sortie', C.OUT, dirs_exist_ok=True)   # cartes d'AROME (corrigées ensuite par le mélange)
    I, N_ = P.get('ifs') or {}, P.get('noaa') or {}
    info = dict(za=A['za'], arp=(P.get('arpege') or {}).get('arp'), icon=(P.get('icon') or {}).get('icon'), gfs=N_.get('gfs'), gefs=N_.get('gefs'), gsp=N_.get('gsp'), zi=I.get('zi'), ens=(P.get('ens') or {}).get('ens'),
                ch2=(P.get('ch2') or {}).get('ch2'))
    jours = I.get('jours')
    try: import modeles as MO_; MO_.memoire('parties chargées')
    except Exception: pass
    if jours is None: log('7 jours indisponibles : partie IFS absente')
    montpre = P.get('montagne') or dict(ifs=None, sol={})
    E = info.get('ens')
    if E is not None and any(':' not in s for s in ob):   # fiabilité aux stations mesurées, archivée (branche historique, prev/) pour la comparer plus tard aux mesures et recaler le barème
        try:
            kf = [i for i, s in enumerate(ob) if ':' not in s]   # stations Météo-France seulement (comparées plus tard aux relevés Météo-France)
            os.makedirs('archive', exist_ok=True); k = nfixe + np.array(kf, int)
            np.savez_compressed(f"archive/fiab-{A['run'][:13].replace('-', '').replace('T', '')}.npz", ids=np.array([ob[i] for i in kf]), dates=np.array(E['dates']),
                                run_ens=str(E['run_ens']), run_gefs=str(E['run_gefs']), **{c: np.asarray(E[c], 'f4')[:, k].astype('f2') for c in ('f', 'pe', 'pa', 'st')})
        except Exception as e: log('fiabilité : archive impossible :', repr(e)[:150])
    if E is not None and E.get('gq') and E.get('run_gefs'):   # étude ensemble : moyenne et quantiles GEFS aux stations, un fichier par run GEFS de 00 / 12 UTC
        try:
            G = E['gq']; rg = E['run_gefs']
            if rg.hour in (0, 12):
                os.makedirs('archive', exist_ok=True); i10 = lambda x: np.where(np.isfinite(x), np.round(np.asarray(x, 'f8') * 10), -32768).astype('i2')
                np.savez_compressed(f"archive/gefs-{rg:%Y%m%d%H}.npz", ids=np.array(G['ids']), dates=np.array(G['dates']), run_gefs=str(rg), stats=np.array(['moy', 'q10', 'q25', 'q50', 'q75', 'q90']),
                                    grandeurs=np.array(['tx', 'tn', 'rr']), v=i10(G['v']), zg=np.round(np.nan_to_num(G['zg'], nan=-9999)).astype('i2') if G.get('zg') is not None else np.zeros(0, 'i2'))   # relief GEFS (m)
                log('étude ensemble : archive', f"gefs-{rg:%Y%m%d%H}.npz", len(G['dates']), 'jours,', len(G['ids']), 'stations (dixièmes de °C / mm ; -32768 = absent)')
        except Exception as e: log('étude ensemble : archive impossible :', repr(e)[:150])
    C.phase_fin(A['run'], A['NH'], V, CO, SO, la, lo, g0, GRr, GRc, OB, A['S'], types.SimpleNamespace(ok=A['ok']), A['mont'], jours, t0, info=info, montpre=montpre)
    if not os.path.exists(f'{C.OUT}/montagne.json') and os.path.exists('precedent/montagne.json'):
        shutil.copy2('precedent/montagne.json', f'{C.OUT}/montagne.json'); log('montagne : page du passage précédent gardée')
        if os.path.isdir('precedent/ski'): shutil.copytree('precedent/ski', f'{C.OUT}/ski', dirs_exist_ok=True)   # et les stations en plus du même passage
    resume(M, t0); controle(M)
def republier(M, t0, raison='AROME absent (ni calcul, ni reprise du passage précédent)'):
    """Sans AROME (ni calcul, ni reprise) : la prévision précédente est republiée telle quelle, avec les annexes fraîches (obs, UV, neige).
    Jamais de mélange de fichiers neufs et anciens : sortie/ = publication précédente + annexes du jour (voir garder_precedente)."""
    log(raison, ': la prévision précédente est republiée telle quelle, avec les annexes du jour (obs, UV, neige)')
    C.alerte('bloquant', raison)
    resume(M, t0); controle(M)

# ---------------- contrôle avant publication : jamais de prévision incomplète publiée en silence
BLOCAGE_MAX_H = float(os.environ.get('BLOCAGE_MAX_H') or 12)   # au-delà (âge de la prévision gardée), on publie quand même le meilleur disponible
RATTRAPABLES = ('montagne.json', 'plus.json', 'skiradar.json', 'obs.json')   # annexes : reprises de la publication précédente si absentes
CARTES = ('nuages', 'temp', 'pluie', 'vent')
PM = {}   # parties chargées par le mélange (pour l'état publié)
NOMS_SITE = dict(arome='arome', arpege='arpege', icon='icon', ifs='ifs', noaa='gfs', ens='ens')
def annexes_notees(d=None):
    """Fichiers déjà dans sortie/ avant le mélange (relevés, UV, neige : tâches prep et annexes) : gardés frais même si la publication est bloquée."""
    d = d or C.OUT; L = sorted(os.path.relpath(os.path.join(r, x), d) for r, _, fs in os.walk(d) for x in fs) if os.path.isdir(d) else []
    json.dump(L, open('annexes.json', 'w')); return L
def _json(f):
    try: return json.load(open(f))
    except Exception: return None
def _n(d, ext=None): return len([x for x in os.listdir(d) if ext is None or x.endswith(ext)]) if os.path.isdir(d) else 0
def verifie(d=None, p='precedent'):
    """Éléments essentiels de la prévision (d) et recul par rapport à la publication précédente (p). Renvoie (bloquants, dégradés, minimum vital)."""
    d = d or C.OUT; B, D = [], []
    P, Q = _json(f'{d}/previsions.json'), _json(f'{p}/previsions.json')
    if not isinstance(P, dict): return ['previsions.json absent ou illisible'], D, False
    V = P.get('villes') or []; nh = len((V[0] or {}).get('t') or []) if V else 0
    if nh < 24: B.append(f'heure par heure : {nh} heures seulement')
    J = P.get('jours')
    if not J: B.append('prochains jours absents')
    else:
        if not str(J.get('source', '')).startswith('Mélange'): B.append('prochains jours non mélangés (IFS seul)')
        if Q and (Q.get('jours') or {}).get('fi') and not J.get('fi'): B.append('fiabilité des jours absente')
    if Q:
        if Q.get('run') and P.get('run') and P['run'] < Q['run']: B.append(f"run AROME {P['run']} plus ancien que celui déjà publié ({Q['run']})")
        if Q.get('tend') and not P.get('tend'): D.append('tendances au-delà de 10 jours absentes')
    for k in ('c', 's'):
        n, n0 = _n(f'{d}/{k}', '.webp'), _n(f'{p}/{k}', '.webp')
        if n == 0 or n < .95 * n0: B.append(f'{k}/ : {n} départements (publication précédente : {n0})')
    deps = {x[:-5] for x in os.listdir(f'{d}/c') if x.endswith('.webp')} if os.path.isdir(f'{d}/c') else set()
    sans_m = sorted(x for x in deps if not os.path.exists(f'{d}/m/{x}.json'))
    deps0 = {x[:-5] for x in os.listdir(f'{p}/c') if x.endswith('.webp')} if os.path.isdir(f'{p}/c') else set()
    sans_m0 = [x for x in deps0 if not os.path.exists(f'{p}/m/{x}.json')] if deps0 else []
    if sans_m and len(sans_m) > len(sans_m0): B.append(f'm/ (fenêtre Scénarios) absent pour {len(sans_m)} départements sur {len(deps)}')
    if not os.path.exists(f'{d}/lpn.json'): B.append('lpn.json (limite pluie-neige) absent')
    for k in CARTES:
        if _n(f'{d}/{k}') == 0 and _n(f'{p}/{k}') > 0: B.append(f'cartes {k}/ absentes')
    if os.path.exists(f'{p}/stmod.json') and not os.path.exists(f'{d}/stmod.json'): D.append('stmod.json (prévision aux stations) absent')
    if os.path.isdir(p):
        for x in sorted(os.listdir(p)):
            if x in ('journal.txt', '.git', 'previsions.json', 'stmod.json', 'lpn.json', 'c', 's', 'm', *CARTES) or os.path.exists(f'{d}/{x}'): continue
            D.append(f'{x} absent (présent dans la publication précédente)')
    return B, D, nh >= 24 and _n(f'{d}/c', '.webp') > 0 and _n(f'{d}/s', '.webp') > 0
def garder_precedente(d=None, p='precedent'):
    """Publication bloquée : sortie/ = la publication précédente (complète) + les annexes fraîches de ce passage ; la sortie incomplète va dans sortie_bloquee/."""
    d = d or C.OUT; ann = _json('annexes.json') or []
    shutil.rmtree(f'{d}_bloquee', ignore_errors=True)
    if os.path.isdir(d): shutil.move(d, f'{d}_bloquee')
    shutil.copytree(p, d, ignore=shutil.ignore_patterns('.git', 'journal.txt'))
    for f in ann:
        s_ = f'{d}_bloquee/{f}'
        if os.path.exists(s_): os.makedirs(os.path.dirname(f'{d}/{f}') or d, exist_ok=True); shutil.copy2(s_, f'{d}/{f}')
    log('publication précédente gardée, avec', len(ann), 'fichiers frais (relevés, UV, neige)')
def etat_parties(M):
    """Modèles pas à jour (reprise d'un run précédent) ou absents, pour les heures (AROME, ARPEGE, ICON) et les jours (IFS, ARPEGE, ICON, GFS)."""
    def un(n):
        m = M.get(n)
        if m is None: return dict(m=NOMS_SITE[n], s='absent')
        if m.get('source') == 'repris': return dict(m=NOMS_SITE[n], s='ancien', run=str(m.get('run_t') or '')[:13] + ':00Z')
        return None
    h = [x for x in (un(n) for n in ('arome', 'arpege', 'icon')) if x]; j = [x for x in (un(n) for n in ('ifs', 'arpege', 'icon', 'noaa')) if x]
    return h, j
def parties_meta():
    """Parties présentes (parties/<nom>/meta.json), pour le contrôle lancé seul (étape de secours du workflow)."""
    M = {}
    for n in PARTIES:
        m = _json(f'{DOS}/{n}/meta.json')
        if isinstance(m, dict) and os.path.exists(f'{DOS}/{n}/partie.pkl'): M[n] = m
    return M
def controle(M=None, d=None, p='precedent', now=None):
    """Dernière étape avant la publication : vérifie les éléments essentiels et l'absence de recul (verifie) ; sinon PUBLICATION BLOQUÉE (la précédente
    est gardée, annexes fraîches) — sauf si elle a plus de BLOCAGE_MAX_H heures : on publie alors le meilleur disponible (minimum vital : heures, communes,
    sommets), en le disant. Écrit l'état publié (previsions.json « etat », lu par le site), le journal, le résumé de l'exécution et controle.json."""
    d = d or C.OUT; M = M or PM or parties_meta(); now = now or dt.datetime.now(UTC); B, D, mini = verifie(d, p)
    for g, t in C.ALERTES:
        if g == 'bloquant' and t not in B: B.append(t)
        elif g != 'bloquant' and t not in D: D.append(t)
    for n in PARTIES:
        m = M.get(n)
        if m is None and n not in ('ch2',): D.append(f'partie {n} absente')
        elif m is not None and m.get('source') == 'repris': D.append(f"partie {n} reprise du passage précédent (run {m.get('run')})")
    Q = _json(f'{p}/previsions.json') if os.path.exists(f'{p}/previsions.json') else None
    try: age = (now - heure(Q['collecte'])).total_seconds() / 3600 if Q else None
    except Exception: age = None
    indicatif = bool(os.environ.get('ZONE') or os.environ.get('HEURES')) or os.environ.get('CONTROLE_PUBLICATION', '').strip().lower() in ('0', 'non', 'off')
    if not B: verdict = 'degrade' if D else 'complete'
    elif indicatif: verdict = 'degrade'; log('contrôle indicatif (essai rapide ou CONTROLE_PUBLICATION=off) : rien n\'est bloqué')
    elif Q is None: verdict = 'forcee'; D.insert(0, 'pas de publication précédente lisible à garder')
    elif age is not None and age >= BLOCAGE_MAX_H and mini: verdict = 'forcee'; D.insert(0, f'publication forcée : la prévision gardée a {age:.0f} h (plus de {BLOCAGE_MAX_H:.0f} h)')
    else: verdict = 'bloquee'
    if verdict == 'bloquee':
        ligne = 'PUBLICATION BLOQUÉE : ' + ' ; '.join(B) + f" — la prévision précédente (collecte {Q.get('collecte')}, run {Q.get('run')}) reste en ligne" + (f', publication forcée dans {max(0, BLOCAGE_MAX_H - age):.0f} h si la panne dure' if age is not None and mini else '')
        garder_precedente(d, p); P = _json(f'{d}/previsions.json')
        if isinstance(P, dict):
            e0 = P.get('etat') or {}
            P['etat'] = dict(v=1, mode='garde', prevision=e0.get('prevision') or P.get('collecte'), essai=now.strftime('%Y-%m-%dT%H:%M:00Z'), h=e0.get('h') or [], j=e0.get('j') or [],
                             complete=e0.get('complete') or P.get('collecte'))
            json.dump(P, open(f'{d}/previsions.json', 'w'), separators=(',', ':'))
    else:
        ligne = ('PUBLICATION COMPLÈTE' if verdict == 'complete' else 'MODE DÉGRADÉ : ' + ' ; '.join((B if verdict != 'complete' else []) + D))
        P = _json(f'{d}/previsions.json')
        if isinstance(P, dict):
            h, j = etat_parties(M) if M else ([], [])
            e0 = (Q or {}).get('etat') or {}
            comp = P.get('collecte') if (verdict == 'complete' or (not B and not h and not j)) else (e0.get('complete') or (Q or {}).get('collecte'))
            P['etat'] = dict(v=1, mode='normal' if not (h or j or B) else 'degrade', prevision=P.get('collecte'), h=h, j=j, complete=comp)
            json.dump(P, open(f'{d}/previsions.json', 'w'), separators=(',', ':'))
    log(ligne)
    json.dump(dict(verdict=verdict, bloquants=B, degrades=D, age_precedente=None if age is None else round(age, 1), ligne=ligne), open('controle.json', 'w'), ensure_ascii=False, indent=1)
    if os.environ.get('GITHUB_ACTIONS'): print(('::error title=PUBLICATION BLOQUÉE::' if verdict == 'bloquee' else '::warning title=MODE DÉGRADÉ::' if verdict != 'complete' else '::notice title=Publication::') + ligne[:900], flush=True)
    f = os.environ.get('GITHUB_STEP_SUMMARY')
    if f:
        with open(f, 'a') as o: o.write(f"\n### {'⛔ ' if verdict == 'bloquee' else '⚠️ ' if verdict != 'complete' else '✅ '}{ligne}\n\n")
    return verdict

def resume(M, t0):
    L = [(n, M[n]) if n in M else (n, None) for n in PARTIES]
    log('résumé des durées : ' + ' | '.join(f"{n} {m['duree']} s ({m['source']})" if m and m['source'] == 'calcul' else f"{n} {m['source']} ({m['duree']} s au calcul, âge {m.get('age')} h)" if m else f'{n} ABSENT' for n, m in L) + f' | mélange {round(time.time() - t0)} s')
    f = os.environ.get('GITHUB_STEP_SUMMARY')
    if f:
        with open(f, 'a') as o:
            o.write('| partie | origine | run | calcul (s) | âge du run (h) |\n|---|---|---|---|---|\n')
            for n, m in L: o.write(f"| {n} | {m['source'] if m else '**ABSENTE**'} | {m['run'] if m else ''} | {m['duree'] if m else ''} | {m.get('age', '') if m else ''} |\n")
            o.write(f'| mélange | calcul | | {round(time.time() - t0)} | |\n')

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['sonde']: sonde(a[1])
    elif a[:1] == ['partie']: partie(a[1])
    elif a[:1] == ['etat']: etat(a[1], a[2])
    elif a[:1] == ['melange']: melange()
    elif a[:1] == ['republier']: annexes_notees() if not os.path.exists('annexes.json') else None; republier({}, time.time(), 'mélange interrompu (erreur ou temps dépassé)')
    elif a[:1] == ['controle']: controle()
    else: sys.exit(__doc__)
