"""Essai (jetable) de l'extracteur ICON-EU : une ou deux échéances, statistiques et aperçus PNG dans cartes_modeles/."""
import os, sys, re, time, numpy as np, requests
sys.path.insert(0, os.path.dirname(__file__)); import cartes_modeles_src_icon as S
os.makedirs('cartes_modeles', exist_ok=True)
r = requests.get(S.DW + '/T/lvt1/100/lv1/', timeout=30); print('niveaux T :', re.findall(r'href="([^"?]+)"', r.text)[:40], flush=True)
r = requests.get(S.DW + '/', timeout=30); print('paramètres :', ' '.join(re.findall(r'href="([^"?]+)"', r.text)), flush=True)
run = S.run_dispo(); print('RUN', run, flush=True)
if not run: sys.exit('aucun run')
echs = [int(x) for x in os.environ.get('ECHS', '0,3,24').split(',')]
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
t0 = time.time()
for h, F in S.champs(run, echs):
    print(f'== +{h} h', flush=True)
    for k, v in F.items():
        if k == '_grille': print('   grille', v); continue
        if k == 'niv': print('   niv', v['p'], {x: (v[x].shape, float(np.nanmin(v[x])), float(np.nanmax(v[x]))) for x in ('t', 'z', 'r') if x in v}); continue
        print(f'   {k:5s} min {np.nanmin(v):9.2f} moy {np.nanmean(v):9.2f} max {np.nanmax(v):9.2f} nan {np.isnan(v).mean():.3f}', flush=True)
    fig, ax = plt.subplots(2, 3, figsize=(15, 8))
    for a, (k, f) in zip(ax.ravel(), [('pmer', lambda x: x / 100), ('t2', lambda x: x - 273.15), ('raf', lambda x: x * 3.6), ('tp', lambda x: x), ('iso0', lambda x: x), ('lpn', lambda x: x)]):
        if k in F: im = a.imshow(f(F[k]), extent=[S.LO0, S.LO1, S.LA0, S.LA1], cmap='turbo'); fig.colorbar(im, ax=a, shrink=.7)
        a.set_title(f'{k} +{h} h')
    fig.tight_layout(); fig.savefig(f'cartes_modeles/apercu_h{h:03d}.png', dpi=70); plt.close(fig)
print('FINI', round(time.time() - t0), 's', flush=True)
