"""Essai (journal seulement) : champs « type de précipitation » d'AROME-PI. Pour chaque code de PRECIPITATION_TYPE_15_MIN :
nombre de points, part de neige (neige / total sur 15 min), position moyenne ; + quelques villes. Ne publie rien."""
import os, sys, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import aromepi as A
run = A.dernier_complet(None); print('run', A.iso(run), flush=True)
V = {'Besançon': (47.25, 5.99), 'Dijon': (47.27, 5.09), 'Bourges': (47.06, 2.36), 'Pontarlier': (46.93, 6.32), 'Clermont': (45.79, 3.15), 'Paris': (48.85, 2.35), 'Mâcon': (46.29, 4.79)}
for t in (3600, 7200, 10800, 18000):
    print(f'\n== +{t // 60} min', flush=True)
    G = {}
    for n, c in (('type', A.cid('PRECIPITATION_TYPE_15_MIN__GROUND_OR_WATER_SURFACE', run)), ('sev', A.cid('SEVERE_PRECIPITATION_TYPE_15_MIN__GROUND_OR_WATER_SURFACE', run)),
                 ('fzn', A.cid('PRECIPITATION_FZN_GROUND__GROUND_OR_WATER_SUFACE', run)), ('neige', A.cid('TOTAL_SNOW_PRECIPITATION__GROUND_OR_WATER_SURFACE', run, 'PT15M')),
                 ('solide', A.cid('SOLID_PRECIPITATION__GROUND_OR_WATER_SURFACE', run, 'PT15M')), ('tot', A.cid(A.CUMUL, run, 'PT15M'))):
        try: G[n] = A.grille(c, t)
        except Exception as e: print(' ', n, 'indisponible', repr(e)[:150], flush=True)
    if 'type' not in G: continue
    ty, la0, lo0, dj, di = G['type']; nj, ni = ty.shape
    LA = la0 + dj * np.arange(nj)[:, None] + 0 * ty; LO = lo0 + di * np.arange(ni)[None, :] + 0 * ty
    tot = G['tot'][0] if 'tot' in G and G['tot'][0].shape == ty.shape else None
    ne = G['neige'][0] if 'neige' in G and G['neige'][0].shape == ty.shape else None
    so = G['solide'][0] if 'solide' in G and G['solide'][0].shape == ty.shape else None
    fz = G['fzn'][0] if 'fzn' in G and G['fzn'][0].shape == ty.shape else None
    for k in np.unique(ty[np.isfinite(ty)]):
        m = ty == k; s = f'  code {k:g} : {int(m.sum())} pts, lat {LA[m].mean():.2f} long {LO[m].mean():.2f}'
        if tot is not None: s += f' ; total moyen {np.nanmean(tot[m]):.3f} mm'
        if tot is not None and ne is not None: p = m & (tot > .02); s += f' ; part neige {np.nansum(ne[p]) / max(np.nansum(tot[p]), 1e-6):.2f}'
        if tot is not None and so is not None: p = m & (tot > .02); s += f' ; part solide {np.nansum(so[p]) / max(np.nansum(tot[p]), 1e-6):.2f}'
        if fz is not None: s += f' ; fzn moyen {np.nanmean(fz[m]):.3f} max {np.nanmax(fz[m]):.3f}'
        print(s, flush=True)
    if 'sev' in G: print('  codes « sévère » :', {float(k): int((G['sev'][0] == k).sum()) for k in np.unique(G['sev'][0][np.isfinite(G['sev'][0])])}, flush=True)
    if fz is not None: print('  fzn : valeurs', np.unique(np.round(fz[np.isfinite(fz)], 3))[:20], flush=True)
    for n, (la, lo) in V.items():
        j, i = int(round((la - la0) / dj)), int(round((lo - lo0) / di))
        print(f'  {n:11s} type {ty[j, i]:g}' + (f' tot {tot[j, i]:.2f}' if tot is not None else '') + (f' neige {ne[j, i]:.2f}' if ne is not None else '') + (f' fzn {fz[j, i]:.2f}' if fz is not None else ''), flush=True)
