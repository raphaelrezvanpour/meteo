"""Limite pluie-neige locale, heure par heure, d'après AROME.

Autour de chaque point (rayon d'environ 10 km), on regarde quelle part des précipitations tombe en neige
selon l'altitude du relief du modèle : z30 = altitude où la neige atteint 30 % (début du mélange pluie et neige),
z80 = altitude où elle atteint 80 % (neige seule). Résultat sur une grille de 0,1° (sortie/lpn.json).
Codage : un octet par valeur, altitude / 20 m (0..253) ; 254 = jamais atteint (pluie partout) ; 255 = pas de précipitation autour."""
import base64, json, time
import numpy as np, cv2

LA0, LO0, PAS, NJ, NI = 51.1, -5.1, .1, 99, 148   # domaine des communes (France et Corse)
SEUILS = (.3, .8)


class LPN:
    def __init__(s, Z, la, lo, en):
        """Z : relief d'AROME (m) sur la grille la (lignes) x lo (colonnes) ; en(champ, la, lo) échantillonne un champ du modèle."""
        s.Z, s.en = np.nan_to_num(Z).astype('f4'), en
        s.LA, s.LO = np.meshgrid(la, lo, indexing='ij')
        dla = abs(float(la[1] - la[0])); s.sig = 10 / (111 * dla)   # 10 km en points de grille
        # indices du point de grille le plus proche de chaque case de 0,1°
        gla, glo = LA0 - PAS * np.arange(NJ), LO0 + PAS * np.arange(NI)
        s.ij = (np.clip(np.round((gla[:, None] - la[0]) / (la[1] - la[0])).astype(int), 0, len(la) - 1).repeat(NI, 1),
                np.clip(np.round((glo[None, :] - lo[0]) / (lo[1] - lo[0])).astype(int), 0, len(lo) - 1).repeat(NJ, 0))
        s.h, s.dur = [], 0.

    def vide(s): s.h.append(np.full((2, NJ, NI), 255, 'uint8'))

    def heure(s, r, n):
        """r : précipitation totale de l'heure (mm), n : neige + grésil de l'heure (mm), sur la grille du modèle."""
        t = time.time()
        try:
            rr, nn = s.en(np.nan_to_num(r), s.LA, s.LO), s.en(np.nan_to_num(n), s.LA, s.LO)
            wet = rr >= .1
            if wet.sum() < 30: s.vide(); return
            f = np.where(wet, np.clip(nn / np.maximum(rr, 1e-3), 0, 1), 0).astype('f4'); w = wet.astype('f4'); zw = s.Z[wet]
            q0, q1 = max(0, np.floor(zw.min() / 50) * 50), min(4000, np.ceil(zw.max() / 50) * 50)
            bl = lambda x: cv2.GaussianBlur(x, (0, 0), s.sig)
            out = [np.full(s.Z.shape, np.nan, 'f4') for _ in SEUILS]; pf = np.full(s.Z.shape, np.nan, 'f4'); pq = np.zeros(s.Z.shape, 'f4'); vu = np.zeros(s.Z.shape, bool)
            for q in np.arange(q0, q1 + 1, 50):
                b = np.exp(-((s.Z - q) / 120) ** 2).astype('f4') * w
                if b.max() < .05: continue
                den = bl(b); F = bl(b * f) / np.maximum(den, 1e-6); ok = den >= .03
                for k, th in enumerate(SEUILS):
                    o = out[k]; libre = ok & np.isnan(o)
                    d0 = libre & ~vu & (F >= th); o[d0] = q   # déjà neige au plus bas niveau humide d'alentour : la limite est à cette altitude ou plus bas (0 si c'est la plaine)
                    cr = libre & vu & (pf < th) & (F >= th)
                    if cr.any(): o[cr] = (pq + (th - pf) / np.maximum(F - pf, 1e-3) * (q - pq))[cr]
                pf = np.where(ok, F, pf); pq = np.where(ok, q, pq); vu |= ok
            res = []
            for o in out:
                v = np.where(np.isnan(o), np.where(vu, 254, 255), np.clip(np.round(np.nan_to_num(o) / 20), 0, 253))
                res.append(v[s.ij].astype('uint8'))
            s.h.append(np.stack(res))
        except Exception as e:
            print('limite pluie-neige : heure impossible', repr(e)[:150], flush=True); s.vide()
        finally:
            s.dur += time.time() - t
        k = len(s.h)
        if k % 6 == 1:
            a = s.h[-1]; m = a[0] < 254
            print('limite pluie-neige : heure', k, 'cases valides', int(m.sum()), 'médianes z30',
                  int(np.median(a[0][m]) * 20) if m.any() else '-', 'z80',
                  int(np.median(a[1][a[1] < 254]) * 20) if (a[1] < 254).any() else '-', 'en', round(s.dur / k, 2), 's/heure', flush=True)

    def ecrit(s, f, t0):
        A = np.stack(s.h) if s.h else np.zeros((0, 2, NJ, NI), 'uint8')
        json.dump(dict(t0=t0, pas=PAS, la0=LA0, lo0=LO0, ni=NI, nj=NJ, n=len(s.h), m=base64.b64encode(A.tobytes()).decode()), open(f, 'w'), separators=(',', ':'))
        print('limite pluie-neige :', len(s.h), 'heures,', round(s.dur), 's au total', flush=True)
