"""Étude sur ~60 jours (Open-Meteo, prévisions passées par modèle) contre les mesures du cache appr/ : erreurs et poids, validation croisée par jours."""
import sys, json, numpy as np
sys.path.insert(0, 'outils'); import poids as PW
Z = np.load(sys.argv[1]); F = Z['F'].astype(float); F[F == -32768] = np.nan; F /= 10
st, meta, jours, mods = Z['st'], Z['meta'], Z['jours'], list(Z['mod'])
M = np.full(F.shape[:2] + (24,), np.nan)
for i, s in enumerate(st):
    a = np.load(f'appr/{s}.npz'); d = {int(j): k for k, j in enumerate(a['mj'])}
    for jj, j in enumerate(jours):
        if int(j) in d: v = a['mv'][d[int(j)]].astype(float); v[v == -32768] = np.nan; M[i, jj] = v / 10
rempli = np.isfinite(F).mean(axis=(0, 1, 4)); print('remplissage modèle x délai :'); print(mods); print(np.round(rempli, 2))
print('stations', len(st), 'jours', len(jours), 'mesures', np.isfinite(M).mean().round(2))
R = {}
def lignes(K, d):
    X = F[:, :, [mods.index(k) for k in K], d, :]   # st, j, K, 24
    o = M; jj = np.broadcast_to(jours[None, :, None], o.shape); al = np.broadcast_to(meta[:, 2][:, None, None], o.shape)
    E = np.moveaxis(X, 2, -1) - o[..., None]; ok = np.isfinite(E).all(-1)
    return E[ok], jj[ok].astype(int), al[ok]
res = []
for partie, K, w0, dels in (('horaire', ['aro', 'arp', 'icon'], [.5, .25, .25], [0, 1, 2]), ('jours', ['ifs', 'arp', 'icon', 'gfs'], [.35, .2, .2, .25], [1, 2, 3, 4, 5])):
    w0 = np.array(w0); G = PW.grille(len(K))
    for d in dels:
        E, jr, al = lignes(K, d)
        if len(E) < 1000: print(partie, d, 'trop peu', len(E)); continue
        nj = len(set(jr.tolist())); opt = PW.optimum(E, G); cf, ca = PW.controle(E, jr, w0, G)
        PW.N0 = 0; cf0, ca0 = PW.controle(E, jr, w0, G); PW.N0 = 20
        eam = {k: round(float(np.abs(E[:, i]).mean()), 2) for i, k in enumerate(K)}; bi = {k: round(float(E[:, i].mean()), 2) for i, k in enumerate(K)}
        # alternative : chaque modèle débiaisé (biais par station appris sur les autres jours), puis poids fixes
        r = dict(partie=partie, delai=d, n=len(E), jours=nj, eam=eam, biais=bi, eam_fixes=round(float(np.abs(E @ w0).mean()), 3), optimum=opt.round(2).tolist(),
                 propose=PW.appris(E, jr, w0, G).round(3).tolist(), cv_fixes=round(cf, 3), cv_prudent=round(ca, 3), cv_brut=round(ca0, 3))
        zs = {}
        for z, nom in enumerate(PW.ZONES['noms']):
            t = np.digitize(al, PW.ZONES['limites']) == z
            if t.sum() > 2000:
                zs[nom] = dict(n=int(t.sum()), eam={k: round(float(np.abs(E[t, i]).mean()), 2) for i, k in enumerate(K)}, optimum=PW.optimum(E[t], G).round(2).tolist(), cv_fixes=round(PW.controle(E[t], jr[t], w0, G)[0], 3), cv_zone=round(PW.controle(E[t], jr[t], w0, G)[1], 3))
        r['zones'] = zs; res.append(r); print(json.dumps(r, ensure_ascii=False))
json.dump(res, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
