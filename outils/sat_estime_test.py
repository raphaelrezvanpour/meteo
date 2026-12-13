"""Essai (journal + images sur une branche jetable, rien n'est publié) :
1) nuages « estimés » (avance()) contre l'image réelle suivante : persistance, simple déplacement, méthode actuelle, variantes ;
2) nuages du masque sans hauteur de sommet en montagne : neige au sol ou vrais nuages ? (infrarouge contre sol clair de même altitude,
   couleurs naturelles le jour). Variables : CAS (heures du masque de base, ISO, virgules), NEIGE (heures), OUT (dossier de sortie)."""
import os, sys, math, time, datetime as dt, numpy as np, cv2
os.environ.setdefault('SAT_DIR', '/tmp/satessai'); os.environ['SAT_LIMITE'] = '1e9'; os.makedirs('/tmp/satessai', exist_ok=True); sys.argv = sys.argv[:1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import satellite as S
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
OUT = os.environ.get('OUT', '/tmp/out'); os.makedirs(OUT, exist_ok=True)
g = S.GMERC; h, w = len(g.lat), len(g.lon); MIN = S.MIN
LA = g.lat[:, None] + np.zeros((h, w)); LO = g.lon[None, :] + np.zeros((h, w))
def ij(la, lo): return int(np.abs(g.lat - la).argmin()), int(np.abs(g.lon - lo).argmin())
PTS = {'St-Pierre-de-Chartreuse': (45.3418, 5.816), 'Chartreuse 45,40/5,81': (45.40, 5.81), 'Grenoble': (45.19, 5.72), 'Chamonix': (45.92, 6.87),
       'Lyon': (45.76, 4.84), 'Paris': (48.86, 2.35), 'Toulouse': (43.60, 1.44), 'Strasbourg': (48.58, 7.75), 'Brest': (48.39, -4.49)}
ZONES = {'France': (LA > 42.3) & (LA < 51.2) & (LO > -5) & (LO < 8.3), 'Alpes': (LA > 44.0) & (LA < 46.5) & (LO > 5.4) & (LO < 7.8)}
fiso = lambda s: dt.datetime.fromisoformat(s.strip().replace('Z', '+00:00'))
def p(*a): print(*a, flush=True)

def nebu(K, V):
    """nébulosité comme le site (satCorr) : bas + 80 % des autres, champs lissés comme l'estimation"""
    tot, fr = S.fractions(dict(nuage=K > 0, bas=K == 1, moyen=K == 2, haut=K == 3, valide=V), 1., 2.5)
    b = np.minimum(fr['bas'], tot); return b + .8 * (tot - b)
def pt(x, la, lo): j, i = ij(la, lo); return float(np.mean(x[max(0, j - 1):j + 2, max(0, i - 1):i + 2]))
nett = lambda m: cv2.medianBlur(m.astype('u1'), 5) > 0

def seuil(bt, nuage, V, ts):
    """(ancienne méthode, copie) seuil nuage / clair calé pixel par pixel sur le masque"""
    w = cv2.GaussianBlur(V.astype('f4'), (0, 0), 15) + 1e-6; best = bd = None
    for dd in range(-2, 21, 2):
        acc = cv2.GaussianBlur((((bt < ts - dd) == nuage) & V).astype('f4'), (0, 0), 15) / w - .002 * abs(dd - 6)
        if best is None: best, bd = acc, np.full(acc.shape, dd, 'f4')
        else: m = acc > best; best = np.where(m, acc, best); bd = np.where(m, dd, bd)
    return ts - bd

def ancien(d):
    """Ancienne estimation (avant le 13/12 après-midi) : masque mis à jour par l'infrarouge (seuil calé), puis tout déplacé."""
    K0, F, bt, til, tcal, ec, ei, tr, V, ts, src = (d[k] for k in ('K0', 'F', 'bt', 'til', 'tcal', 'ec', 'ei', 'tr', 'V', 'ts', 'src'))
    nuage = K0 > 0; thr = seuil(bt[tcal], nuage, V, ts); K, tb = K0, ec
    if ei - ec >= 4 * MIN and abs(ei - tr) < abs(ec - tr) - 3 * MIN:
        A = S.deplace(K0, F, (ei - ec) / (10 * MIN))
        ccal = S.deplace((bt[tcal] < thr).astype('u1'), F, (ei - S.eff(tcal, src)) / (10 * MIN)) > 0; cnew = bt[til] < thr
        ap, dis = nett(cnew & ~ccal) & V, nett(~cnew & ccal) & V; prof = ts - bt[til]
        kir = np.where(prof < 15, 1, np.where(prof > 40, 3, 2)).astype('u1')
        K2 = A.copy(); K2[dis] = 0; na = ap & (K2 == 0); K2[na] = kir[na]; rc = (K2 == 1) & cnew & (prof > 30); K2[rc] = kir[rc]; K, tb = K2, ei
    return S.deplace(K, F, (tr - tb) / (10 * MIN))

def png(nom, K, crop=None, marque=True):
    """classes -> image (clair noir/vert sombre, bas gris clair, moyens gris, hauts blanc), recadrée et agrandie"""
    pal = np.array([[30, 45, 35], [200, 200, 170], [150, 150, 160], [250, 250, 250]], 'u1'); im = pal[np.clip(K, 0, 3)]
    if marque:
        for la, lo in (PTS['St-Pierre-de-Chartreuse'],): j, i = ij(la, lo); im[j - 1:j + 2, i - 1:i + 2] = (255, 0, 0)
    if crop: j0, i0 = ij(crop[1], crop[0]); j1, i1 = ij(crop[3], crop[2]); im = im[j1:j0, i0:i1]
    im = cv2.resize(im, (im.shape[1] * 3, im.shape[0] * 3), interpolation=cv2.INTER_NEAREST); Image.fromarray(im).save(f'{OUT}/{nom}.png')
ALP = (4.8, 44.6, 7.4, 46.4)   # lon0, lat0, lon1, lat1

# ---------------------------------------------------------------- 1. estimation
def chantier1():
    cas = [fiso(s) for s in (os.environ.get('CAS') or '').split(',') if s.strip()]
    if not cas: return
    S.base = lambda tc: (lambda c: (S.classes(c), c['valide']))(S.champs_merc(tc))       # sans fichier sat_base.npz partagé
    with ThreadPoolExecutor(6) as ex: list(ex.map(lambda t: _try(S.champs_merc, t), sorted({t for tc in cas for t in (tc, tc + 15 * MIN)})))
    EST = ['persistance', 'deplacement', 'ancien', 'nouveau']
    R = {e: {z: [] for z in list(ZONES) + list(PTS)} for e in EST}
    import threading
    class TL(dict):
        def update(self, **k): self[threading.get_ident()] = k
    S.DBG = tl = TL()
    def calc(tc):
        tr = tc + 10 * MIN
        dern = {S.IR: (tr - 15 * MIN) - ((tr - 15 * MIN).minute % 10) * MIN, S.RSS: tr - (tr.minute % 5) * MIN}
        try: S.avance(tc, tr, dern); return tl.get(threading.get_ident())
        except Exception as e: p('==', S.iso(tc), 'avance', repr(e)[:200])
    with ThreadPoolExecutor(4) as ex: DD = dict(zip(cas, ex.map(calc, cas)))
    for tc in cas:
        tr = tc + 10 * MIN; t1 = tc + 15 * MIN
        try: c1 = S.champs_merc(t1); c0 = S.champs_merc(tc)
        except Exception as e: p('==', S.iso(tc), 'masque absent', repr(e)[:120]); continue
        K1, V1 = S.classes(c1), c1['valide']
        d = DD.get(tc)
        if not d: continue
        V = d['V'] & V1; ec = d['ec']
        E = {'persistance': d['K0'], 'deplacement': S.deplace(d['K0'], d['F'], (tr - ec) / (10 * MIN)), 'ancien': ancien(d), 'nouveau': d['K']}
        np.savez_compressed(f'{OUT}/cas_{tc:%d%H%M}.npz', K0=d['K0'], K=d['K'], Ka=E['ancien'], V=d['V'], F=d['F'].astype('f4'), K1=K1, V1=V1, btil=d['bt'][d['til']].astype('f4'),
                            btcal=d['bt'][d['tcal']].astype('f4'), ts=d['ts'].astype('f4'),
                            t=[S.iso(x) for x in (tc, tr, d['til'], d['tcal'], d['ec'], d['ei'])], src=d['src'])
        nv = nebu(K1, V1)
        p(f'\n== masque {S.iso(tc)} -> estimé {S.iso(tr)} (source {d["src"]}, IR {S.iso(d["til"])}, calage {S.iso(d["tcal"])}) ; réel suivant {S.iso(t1)} : '
          f'nuageux {100 * (K1 > 0)[V].mean():.1f} %')
        for k, K in E.items():
            ne = nebu(K, d['V']); s = []
            for z, m in ZONES.items():
                m = m & V; b = float((ne - nv)[m].mean()); a = float(np.abs(ne - nv)[m].mean()); acc = float(((K > 0) == (K1 > 0))[m].mean())
                R[k][z].append((b, a, acc)); s.append(f'{z} biais {100 * b:+.1f} MAE {100 * a:.1f} accord {100 * acc:.1f}')
            for n, (la, lo) in PTS.items(): e_, r_ = pt(ne, la, lo), pt(nv, la, lo); R[k][n].append((e_ - r_, abs(e_ - r_), 0))
            j, i = ij(*PTS['St-Pierre-de-Chartreuse'])
            p(f'  {k:14s} {" ; ".join(s)} ; Chartreuse {100 * pt(ne, *PTS["St-Pierre-de-Chartreuse"]):.0f} % (réel suivant {100 * pt(nv, *PTS["St-Pierre-de-Chartreuse"]):.0f} %,'
              f' base {100 * pt(nebu(d["K0"], d["V"]), *PTS["St-Pierre-de-Chartreuse"]):.0f} %)')
        # détail au point

        if tc.hour == 10 and tc.minute == 30 or os.environ.get('IMAGES') == '1':
            for k in ('persistance', 'ancien', 'nouveau'): png(f'{tc:%d%H%M}_{k}', E[k], ALP)
            png(f'{tc:%d%H%M}_reel_suivant', K1, ALP)
    p('\n== BILAN (moyennes sur les cas : biais et erreur absolue de la nébulosité estimée contre la vraie image suivante, en points de %)')
    for k in EST:
        p(f'  {k:14s}', ' ; '.join(f'{z} n={len(v)} biais {100 * np.mean([x[0] for x in v]):+.1f} MAE {100 * np.mean([x[1] for x in v]):.1f}' + (f' accord {100 * np.mean([x[2] for x in v]):.1f}' if z in ZONES else '')
                                  for z, v in R[k].items() if v and z in ('France', 'Alpes', 'St-Pierre-de-Chartreuse', 'Grenoble', 'Lyon', 'Paris')))

def _try(f, *a):
    try: return f(*a)
    except Exception as e: p('  préchargement', repr(e)[:150])

# ---------------------------------------------------------------- 2. nuages sans sommet en montagne
def sol_attendu(bt, clair, Z):
    """Température IR attendue du sol clair À LA MÊME ALTITUDE : moyenne locale (~25 km) des pixels clairs de la tranche d'altitude
    (± 250 m) ; poids renvoyé (0 : pas assez de sol clair comparable -> rien ne peut être prouvé)."""
    T = np.full(Z.shape, np.nan, 'f4'); W = np.zeros(Z.shape, 'f4')
    for zk in range(0, 4200, 200):
        band = np.abs(Z - zk) <= 100
        if not band.any(): continue
        m = clair & (np.abs(Z - zk) <= 250) & np.isfinite(bt)
        v, wt = S.moy_locale(np.nan_to_num(bt), m, 10); T[band] = v[band]; W[band] = wt[band]
    T[W < .02] = np.nan; return T, W

def chantier2():
    ts = [fiso(s) for s in (os.environ.get('NEIGE') or '').split(',') if s.strip()]
    if not ts: return
    try:   # couches « neige » d'EUMETView ?
        r = S.S.get(f'{S.URL}/wms', params=dict(service='WMS', version='1.3.0', request='GetCapabilities'), timeout=90)
        import re; noms = re.findall(r'<Name>([^<]+)</Name>', r.text); p('\nEUMETView : couches', len(noms), '; neige :', [n for n in noms if re.search('snow|neige', n, re.I)])
    except Exception as e: p('GetCapabilities', repr(e)[:150])
    Z = S.relief(g); BIL = []
    for t in ts:
        p(f'\n== neige ? masque {S.iso(t)}')
        try:
            a, _ = S.getmap('msg_fes:clm', t, g); nuage, valide, mer = S.decode_clm(a)
            hh, _ = S.getmap('msg_fes:cth', t, g); z = S.decode_cth(hh)
        except Exception as e: p('  masque ou sommet indisponible', repr(e)[:150]); continue
        ec = S.eff(t, 'msg_fes:clm'); tm = ec - S.dec(S.IR) * MIN; tm = tm - (tm.minute % 10) * MIN - tm.second * dt.timedelta(seconds=1)
        tm = min((tm, tm + 10 * MIN), key=lambda x: abs(S.eff(x, S.IR) - ec))
        try: bt = cv2.resize(S.ir_plein(tm).astype('f4'), (w, h), interpolation=cv2.INTER_AREA)
        except Exception as e: p('  IR', S.iso(tm), repr(e)[:120]); continue
        sol = S.hauteur_soleil(ec, LA, LO); sans = nuage & np.isnan(z); clair = valide & ~nuage & ~mer
        Te, We = sol_attendu(bt, clair, Z); dT = bt - Te
        cyan = np.zeros_like(sans); nat = None
        if np.median(sol[ZONES['Alpes']]) > 8:
            try:
                nat, _ = S.getmap('msg_fes:rgb_natural', t, g); R_, G_, B_ = [nat[..., k].astype('f4') for k in range(3)]
                cyan = (B_ > 90) & (R_ < .65 * B_) & (nat[..., 3] > 0)
            except Exception as e: p('  couleurs naturelles', repr(e)[:120])
        bas_connu = nuage & (z < S.BAS)
        pres = cv2.dilate((bas_connu | (sans & (Z < 1000))).astype('u1'), np.ones((5, 5), 'u1')) > 0     # à 2 pixels (~5 km) d'un nuage bas avéré
        N1 = sans & (Z >= 1000) & (sol >= 10) & cyan & (dT >= -3) & np.isfinite(dT)
        N2 = N1 & ~pres
        nv = max(1, valide.sum()); m = sans & (Z >= 1000); fin = m & np.isfinite(dT)
        p(f'  IR {S.iso(tm)} ; soleil Alpes {np.median(sol[ZONES["Alpes"]]):.0f}° ; nuageux {100 * nuage.sum() / nv:.1f} % ; sans sommet {100 * sans.sum() / nv:.2f} % '
          f'(< 1 000 m {100 * (sans & (Z < 1000)).sum() / nv:.2f} %, ≥ 1 000 m {100 * m.sum() / nv:.2f} % = {m.sum()} px)')
        if fin.any():
            q = np.percentile(dT[fin], [10, 25, 50, 75, 90])
            p(f'  sans sommet ≥ 1 000 m : IR - sol clair même altitude p10/25/50/75/90 = {" / ".join(f"{x:+.1f}" for x in q)} K ; plus froid de > 6 K : {100 * (dT[fin] < -6).mean():.0f} % ;'
              f' à ±3 K du sol : {100 * (np.abs(dT[fin]) <= 3).mean():.0f} % ; couleur neige (cyan) : {100 * cyan[m].mean():.0f} % ; sans sol comparable : {100 * (1 - fin.sum() / max(1, m.sum())):.0f} %')
        if clair.any():
            cm = clair & (Z >= 1000) & np.isfinite(dT); p(f'  contrôle sol clair ≥ 1 000 m : IR - attendu médiane {np.median(dT[cm]) if cm.any() else float("nan"):+.1f} K, p10 {np.percentile(dT[cm], 10) if cm.any() else float("nan"):+.1f} K')
        lo_ = nuage & (z < S.BAS) & (Z < 1000) & np.isfinite(dT)
        if lo_.any(): p(f'  contrôle nuages bas avec sommet (< 1 000 m) : IR - sol même altitude médiane {np.median(dT[lo_]):+.1f} K, à ±3 K du sol {100 * (np.abs(dT[lo_]) <= 3).mean():.0f} %')
        p(f'  règle N1 (≥ 1 000 m, soleil ≥ 10°, cyan, IR pas plus froid que le sol de > 3 K) retire {N1.sum()} px ({100 * N1.sum() / nv:.3f} %) ; N2 (+ loin des nuages bas avérés) {N2.sum()} px ;'
              f' dont < 1 000 m : {(N1 & (Z < 1000)).sum()}')
        for n, (la, lo) in PTS.items():
            j, i = ij(la, lo)
            p(f'    {n:24s} nuage {int(nuage[j, i])} sommet {"-" if np.isnan(z[j, i]) else int(z[j, i])} relief {int(Z[j, i])} m soleil {sol[j, i]:.0f}° IR-sol {dT[j, i]:+.1f} K cyan {int(cyan[j, i])} -> {"RETIRÉ" if N2[j, i] else "gardé"}')
        np.savez_compressed(f'{OUT}/neige_{t:%d%H%M}.npz', nuage=nuage, valide=valide, mer=mer, z=z, bt=bt.astype('f4'), Te=Te.astype('f4'), sol=sol.astype('f4'),
                            nat=nat[..., :3] if nat is not None else np.zeros((1, 1, 3), 'u1'), t=[S.iso(t), S.iso(tm)])
        BIL.append((S.iso(t), int(m.sum()), int(N1.sum()), int(N2.sum())))
        im = np.zeros((h, w, 3), 'u1'); im[valide & ~nuage] = (40, 70, 40); im[mer & ~nuage] = (20, 30, 60); im[nuage & ~sans] = (160, 160, 160)
        im[sans] = (255, 150, 0); im[sans & (dT < -6)] = (255, 220, 0); im[N2] = (0, 200, 255)
        j, i = ij(*PTS['St-Pierre-de-Chartreuse']); im[j - 1:j + 2, i - 1:i + 2] = (255, 0, 0)
        j0, i0 = ij(ALP[1], ALP[0]); j1, i1 = ij(ALP[3], ALP[2]); cr = lambda x: cv2.resize(x[j1:j0, i0:i1], ((i1 - i0) * 3, (j0 - j1) * 3), interpolation=cv2.INTER_NEAREST)
        panneaux = [cr(im)] + ([cr(np.ascontiguousarray(nat[..., :3]))] if nat is not None else [])
        Image.fromarray(np.hstack(panneaux)).save(f'{OUT}/neige_{t:%d%H%M}.png')
    p('\n== BILAN neige : (heure, px sans sommet ≥ 1 000 m, retirés N1, retirés N2)', BIL)

def neige_prod():
    """Chemin de production : champs() sur les deux grilles, avec la règle neige_sol (journal)."""
    for t in [fiso(x) for x in (os.environ.get('NEIGE_PROD') or '').split(',') if x.strip()]:
        for g_, nom in ((S.GMERC, 'Mercator'), (S.G4326, 'sat.webp')):
            t1 = time.time()
            try: c = S.champs(t, g_); p(f'production {S.iso(t)} {nom} : {c["txt"]} ({time.time() - t1:.0f} s)')
            except Exception as e: p(f'production {S.iso(t)} {nom} : erreur {e!r}'[:200])

if __name__ == '__main__':
    t0 = time.time()
    for f in (chantier1, chantier2, neige_prod):
        try: f()
        except Exception as e:
            import traceback; traceback.print_exc()
    p(f'fin en {time.time() - t0:.0f} s')
