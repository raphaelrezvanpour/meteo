"""Virga : pluie vue par le radar en altitude mais qui s'évapore avant le sol (30/12/2026, Raph : « Pluie faible » à Saint-Pierre-de-Chartreuse et au Col de
Porte, pluviomètres à zéro, 60 % d'humidité).

Règle (deux objections de Raph prises en compte : pluviomètre gelé, stations de plaine au sec sous une montagne arrosée). La pluie d'un lieu est dite « en
altitude » si :
- le radar y voit une pluie faible : RMIN à RMAX mm/h (moyenne des dernières images) ;
- les stations retenues sont à moins de DIST km et à la hauteur du lieu ou au-dessus (DZ m plus bas au plus) : s'il fait sec plus haut, il fait sec plus bas ;
  l'inverse est faux ;
- leur humidité (moyenne des 3 plus proches) est sous HUM % ;
- au moins NPL pluviomètres, sous un écho radar et à TMIN °C au moins (pluviomètre non gelé), sont tous à zéro.
Pas assez de stations : aucune décision (None), le radar est cru.

EN TEST SEULEMENT : rien n'est affiché sur le site. outils/virga_test.py note les décisions et les mesures sur la branche virga-test."""
import numpy as np
REGLE = dict(RMIN=.1, RMAX=1.5, DIST=30., DZ=150., HUM=85., NPL=2, TMIN=3., NH=3, NG=8)

def decide(la, lo, z, ra, S, soi=None, **k):
    """la, lo, z, ra : lieux (latitude, longitude, altitude m, radar mm/h). S : stations {la, lo, z, ra, u, t, rr} (tableaux, nan si inconnu ; rr : mm récents).
    soi : rang de la station à écarter pour chaque lieu (vérification d'une station par ses voisines). -> 1 (en altitude), 0 (au sol), -1 (pas assez de stations)
    pour les lieux sous une pluie faible au radar ; -2 ailleurs."""
    p = {**REGLE, **k}; la, lo, z, ra = (np.asarray(x, 'f8') for x in (la, lo, z, ra)); o = np.full(len(la), -2, 'i1')
    ph = np.isfinite(S['u']); pg = np.isfinite(S['rr']) & (S['t'] >= p['TMIN']) & (S['ra'] >= p['RMIN'])
    for i in np.where((ra >= p['RMIN']) & (ra < p['RMAX']) & np.isfinite(z))[0]:
        d = np.hypot((S['la'] - la[i]) * 111.2, (S['lo'] - lo[i]) * 111.2 * np.cos(np.radians(la[i])))
        ok = (d < p['DIST']) & (S['z'] >= z[i] - p['DZ'])
        if soi is not None: ok[soi[i]] = False
        r = np.argsort(d); h = [j for j in r if ok[j] and ph[j]][:p['NH']]; g = [j for j in r if ok[j] and pg[j]][:p['NG']]
        o[i] = -1 if not h or len(g) < p['NPL'] else int(np.mean(S['u'][h]) < p['HUM'] and not (S['rr'][g] > .05).any())
    return o
