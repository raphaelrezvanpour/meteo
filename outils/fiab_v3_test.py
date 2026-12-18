"""Essai hors ligne de la fiabilité v3 (fiab_v3.py) et de son écriture dans m/<dép>.json (collecte.fiab3_json, collecte.fiab3_ens).
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/fiab_v3_test.py
Vérifie les exemples de Raph (17/12/2026) : 0,4 contre 0,8 mm = rien ; 5 contre 20 mm = vraie incertitude ; pas d'effet de seuil à 1 mm ;
décalage d'une heure ignoré ; écart de température en degrés ; puis le passage par modeles.par_modele et collecte.par_modele_json."""
import os, sys, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import fiab_v3 as F
OK = []
def verifie(nom, c):
    OK.append(bool(c)); print(('  ok ' if c else '  ÉCHEC ') + nom)
def jour(rs, tx=None, tn=None, h=None, cm=None, g=None):
    k = len(rs); tx = tx or (5,) * k; tn = tn or (0,) * k
    M = [dict(r=np.array([r], 'f8'), tx=np.array([a], 'f8'), tn=np.array([b], 'f8')) for r, a, b in zip(rs, tx, tn)]
    mid = dur = None
    if h is not None:
        for m, x in zip(M, h): m['h'] = np.asarray(x, 'f8')[:, None]
        mid, dur = np.arange(24) + .5, np.ones(24)
    if cm is not None:
        for m, x in zip(M, cm): m['cm'] = np.array([x], 'f8')
    if g is not None:
        for m, x in zip(M, g): m['g'] = np.array([x], 'f8')
    nv, s, p = F.evalue(F.brut_modeles(M, mid, dur)); return int(nv[0]), float(s[0]), p[0]
print('Règle')
n, s, p = jour((.4, .8, .6)); verifie(f'0,4 / 0,8 / 0,6 mm : fiable ({p})', n == 0)
n, s, p = jour((5, 20, 10)); verifie(f'5 / 20 / 10 mm : au moins moyenne ({p})', n >= 1 and '5 et 20' in p)
n, s, p = jour((.5, 15, 3)); verifie(f'quelques gouttes / 15 mm : incertaine ({p})', n == 2 and 'quelques gouttes et 15' in p)
n, s, p = jour((1, 4, 2)); verifie(f'1 / 4 / 2 mm : fiable, la quantité varie un peu ({p})', n == 0 and 'quantité' in p)
a, _, _ = jour((.9, 1.1, 1)); b, _, _ = jour((1.1, 1.1, 1)); verifie('pas d’effet de seuil à 1 mm (0,9 / 1,1 comme 1,1 / 1,1)', a == b == 0)
z = np.zeros(24); A = z.copy(); A[19:22] = 1; B = z.copy(); B[20:23] = 1.2; C = z.copy(); C[18:21] = .8
n, s, p = jour((3, 3.6, 2.4), h=(A, B, C)); verifie(f'pluie le soir, à une heure près : fiable ({p})', n == 0 and 'Pluie pour tous' in p)
D = z.copy(); D[7:10] = 1
n, s, p = jour((3, 3.6, 3), h=(A, B, D)); verifie(f'pluie le matin pour l’un, le soir pour les autres : moyenne, jamais incertaine ({p})', n == 1 and 'matin' in p and 'soir' in p)
n, s, p = jour((0, 0, 0), tx=(4, 8, 6)); verifie(f'écart de 4° sur le maxi : moyenne ({p})', n == 1 and '4°' in p)
n, s, p = jour((0, 0, 0), tx=(5, 6, 6.4)); verifie(f'1,4° d’écart : rien ({p})', n == 0)
n, s, p = jour((2, 2, 2), cm=(0, 0, 4)); verifie(f'neige : un modèle sur trois voit 4 cm, les autres de la pluie : moyenne depuis le 18/12 ({p})', n == 1 and '4\u00a0cm' in p)
n, s, p = jour((2, 2, 2, 2), cm=(0, 0, 4, 5)); verifie(f'neige : deux modèles sur quatre voient 4 et 5 cm, les autres de la pluie : incertaine ({p})', n == 2 and 'Pluie ou neige' in p)
n, s, p = jour((0, 0, 0), g=(40, 45, 55)); verifie(f'rafales sous 60 km/h : rien ({p})', n == 0)
n, s, p = jour((0, 0, 0), g=(50, 70, 95)); verifie(f'rafales de 50 à 95 km/h : au moins moyenne ({p})', n >= 1 and 'km/h' in p)
o = F.ens_brut(dict(rr=np.array([[0], [0], [3], [9]], 'f8'), tx=np.array([[4], [5], [6], [7]], 'f8'), tn=np.array([[0], [0], [1], [1]], 'f8')), np.array([.6]), np.array([.55]))
nv, s, p = F.evalue(o); verifie(f'ensembles : versions de sec à 9 mm : incertaine ({p[0]})', nv[0] == 2 and 'scénarios' in p[0])
o = F.ens_brut(dict(rr=np.zeros((4, 1)), tx=np.array([[4], [5], [5], [6]], 'f8'), tn=np.zeros((4, 1))), np.array([.05]), np.array([.6]))
nv, s, p = F.evalue(o); verifie(f'ensembles en désaccord (5 % contre 60 % de pluie) : moyenne ({p[0]})', nv[0] == 1 and 'contredisent' in p[0])
print('Ensembles au-delà de J+4 : la température ne fait plus seule « incertaine » (critique de Raph du 18/12)')
def ens(ech, rr=(0, 0, 0, 0), tx=(4, 4.5, 5.5, 6), tn=(-1, -.5, .5, 1), pe=.05, pa=.05):
    o = F.ens_brut(dict(rr=np.array(rr, 'f8')[:, None], tx=np.array(tx, 'f8')[:, None], tn=np.array(tn, 'f8')[:, None]), np.array([pe]), np.array([pa]), ech=ech)
    nv, s, p = F.evalue(o); return int(nv[0]), p[0]
n, p = ens(8, tx=(1, 2.5, 6.5, 10)); verifie(f'Saint-Pierre, samedi 26 (J+8) : sec pour tous, 6,5° d’écart sur le maxi : moyenne, pas incertaine ({p})', n == 1 and p.startswith('Temps sec pour presque tous') and '±3°' in p and 'plus d’une semaine' in p)
n, p = ens(6, tx=(1, 2.5, 6.5, 10)); verifie(f'J+6, sec, 6,5° d’écart : moyenne au plus, la phrase dit le temps puis la fourchette ({p})', n == 1 and p.startswith('Temps sec') and 'mais maxi à ±3° près' in p)
n, p = ens(6, tx=(-5, 0, 10, 15)); verifie(f'J+6, sec, 15° d’écart : toujours au plus moyenne ({p})', n == 1)
n, p = ens(5, tx=(4, 4.5, 6.5, 7)); verifie(f'J+5, sec, 2,5° d’écart : fiable, fourchette dite ({p})', n == 0 and p == 'Temps sec pour presque tous les scénarios ; maxi à ±1° près.')
n, p = ens(5, tx=(1, 2.5, 6.5, 10)); verifie(f'J+5, sec, 6,5° d’écart (seuil de moyenne 3,3°) : moyenne ({p})', n == 1)
n, p = ens(7, tx=(3, 4, 6, 8)); verifie(f'J+7, sec, 3,5° d’écart (seuil 4,5°) : fiable ({p})', n == 0 and 'maxi à ±2° près' in p)
n, p = ens(6, rr=(0, 0, 3, 9)); verifie(f'J+6, versions de sec à 9 mm : incertaine, la pluie décide ({p})', n == 2 and 'hésitent entre un temps sec' in p)
n, p = ens(9, rr=(0, 0, 3, 9), tx=(1, 2.5, 6.5, 10)); verifie(f'J+9, pluie incertaine et grand écart de température : incertaine par la pluie ({p})', n == 2 and 'mm' in p and '°' not in p)
n, p = ens(8); verifie(f'J+8, tout le monde d’accord : jamais « fiable » au-delà d’une semaine ({p})', n == 1 and p == 'Temps sec pour presque tous les scénarios, mais à plus d’une semaine, cela peut encore changer.')
n, p = ens(7); verifie(f'J+7, tout le monde d’accord : fiable ({p})', n == 0 and p == 'Temps sec pour presque tous les scénarios.')
n, p = ens(8, rr=(2, 3, 5, 6)); verifie(f'J+8, pluie pour tous : moyenne, quantité et échéance dites ({p})', n == 1 and p.startswith('Pluie pour presque tous') and 'mm' in p and 'plus d’une semaine' in p)
n, p = ens(6, tn=(-6, -4, 1, 3)); verifie(f'J+6, mini de −6 à 3° : moyenne, phrase sur le mini ({p})', n == 1 and 'mini à ±' in p)
n, p = ens(8, pe=.1, pa=.6); verifie(f'J+8, ensembles en désaccord : moyenne, phrase du désaccord ({p})', n == 1 and 'contredisent' in p)
verifie('facteur des seuils : 1 à J+4, croissant, prolongé au-delà de J+9 sans dépasser 2,3', F.fact_t(4) == 1 and all(F.fact_t(a) < F.fact_t(a + 1) for a in range(4, 12)) and F.fact_t(30) == 2.3)
o = F.ens_brut(dict(rr=np.zeros((4, 2)), tx=np.array([[1, 1], [2.5, 2.5], [6.5, 6.5], [10, 10]], 'f8'), tn=np.zeros((4, 2))), None, None, ech=8)
c = F.tranche(F.compact(o), 1, 2); verifie('échéance gardée par compact et tranche (écriture d’un département)', c.get('ech') == 8 and F.evalue(c)[0][0] == 1)
n, s_, p = jour((0, 0, 0), tx=(4, 10, 6)); verifie(f'modèles (J+1 à J+4) inchangés : 6° d’écart sur le maxi = incertaine ({p})', n == 2 and p == 'Écart de 6° sur le maxi selon les modèles.')
print('Collecte (modeles.par_modele, collecte.par_modele_json)')
import modeles as MO, collecte as CO
U = dt.timezone.utc; n = 3; R0 = dt.datetime(2026, 12, 17, 9, tzinfo=U); RI = dt.datetime(2026, 12, 17, tzinfo=U)
TS = [R0 + dt.timedelta(hours=i + 1) for i in range(51)]
base = np.array([2., 5., -3.]); tj = lambda T: base + 4 * np.sin((T.hour - 9) / 24 * 2 * np.pi)
def pl(T, k):   # lieu 0 : pluie le soir du 18 pour tous (une heure d'écart) ; lieu 1 : sec ; lieu 2 : sec pour AROME et ARPEGE, 8 mm pour ICON
    h = T + dt.timedelta(hours=1); v = np.zeros(n)
    if h.date() == dt.date(2026, 12, 18):
        if 19 + (k == 'icon') <= h.hour - 1 < 23 + (k == 'icon'): v[0] = {'aro': .5, 'arp': .7, 'icon': .6}[k]
        if k == 'icon' and 12 <= h.hour - 1 < 16: v[2] = 2.
    return v
FH = dict(T=TS, t={k: [tj(T) + d for T in TS] for k, d in (('aro', 0.), ('arp', 1.), ('icon', -.5))}, tm=[tj(T) + .1 for T in TS],
          p={k: np.array([pl(T, k) for T in TS]) for k in ('aro', 'arp', 'icon')}, pm=np.array([pl(T, 'aro') for T in TS]), dt=1)
PAS = list(range(3, 145, 3)) + list(range(150, 241, 6)); TJ = [RI + dt.timedelta(hours=s) for s in PAS]
def tjj(T, k): return tj(T) + {'ifs': 0, 'arp': .5, 'icon': -.3, 'gfs': 1.}[k] + (4.5 if k == 'gfs' and T.date() == dt.date(2026, 12, 20) else 0)
FJ = dict(T=TJ, t={k: [None if (k == 'arp' and s > 102) else tjj(T, k) for T, s in zip(TJ, PAS)] for k in ('ifs', 'arp', 'icon', 'gfs')}, tm=[tj(T) for T in TJ],
          p={k: [None if (k == 'arp' and s > 102) else np.full(n, .1) for s in PAS] for k in ('ifs', 'arp', 'icon', 'gfs')}, pm=np.full((len(PAS), n), .1), dt=np.diff([0] + PAS))
P = MO.par_modele(FH, FJ, n)
verifie('écarts bruts v3 pour chaque jour', set(P['f3']) == set(P['jours']) and P['f3src']['2026-12-18'] == 'h' and P['f3src']['2026-12-20'] == 'j')
o = CO.par_modele_json(P, 0, n, '2026-12-17T09:00:00Z', '2026-12-17T00:00:00Z')
j18 = o['jours'].index('2026-12-18'); f = o['f3'][j18]; ph = [o['f3t'][i] for i in f[1]]
verifie(f'18/12 lieu 0 : pluie le soir pour tous, une heure d’écart : fiable ({ph[0]})', f[0][0] == 0 and 'Pluie pour tous' in ph[0])
verifie(f'18/12 lieu 1 : sec pour tous ({ph[1]})', f[0][1] == 0 and 'sec' in ph[1].lower())
verifie(f'18/12 lieu 2 : sec ou 8 mm selon les modèles : incertaine ({ph[2]})', f[0][2] == 2 and '8' in ph[2])
j20 = o['jours'].index('2026-12-20'); f = o['f3'][j20]
verifie(f'20/12 (J+3) : GFS 4,5° plus chaud ce jour-là, écart constant retiré du reste du run ({o["f3t"][f[1][0]]})', f[2] == 'j' and f[0][0] >= 1 and 'maxi' in o['f3t'][f[1][0]])
E = dict(dates=['2026-12-22'], pe=np.array([[.1, .5, .9]], 'f4'), pa=np.array([[.1, .5, .9]], 'f4'),
         v3=dict(dates=['2026-12-22'], q=np.array([[[[0, 0, 2], [0, .5, 4], [0, 3, 6], [.1, 8, 8]], [[5, 5, 5], [5.5, 5, 5], [6, 6, 6], [6.5, 8, 6]], [[0] * 3, [0] * 3, [1] * 3, [1] * 3]]], 'f2')))
CO.fiab3_ens(P, E); o = CO.par_modele_json(P, 0, n, '2026-12-17T09:00:00Z', '2026-12-17T00:00:00Z'); j22 = o['jours'].index('2026-12-22'); f = o['f3'][j22]
verifie(f'22/12 (J+5) : ensembles ; sec partout = fiable, de 0 à 8 mm = au moins moyenne, 2 à 8 mm pour toutes = fiable ({[o["f3t"][i] for i in f[1]]})', f[2] == 'e' and f[0][0] == 0 and f[0][1] >= 1 and f[0][2] == 0)
d = [k for k, (D, e) in enumerate(zip(P['jours'], P['ech'])) if e == 4]
verifie('J+4 reste aux modèles du mélange', d and P['f3src'][P['jours'][d[0]]] == 'j')
print(f"tout est bon ({sum(OK)}/{len(OK)})" if all(OK) else f"{len(OK) - sum(OK)} échec(s) sur {len(OK)}")
