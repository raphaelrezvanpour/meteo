"""Test invisible de la règle « pluie en altitude » (outils/virga.py) : rien n'est publié sur le site.

  python outils/virga_test.py releve <branche radar> <dossier>   un relevé : stations (humidité, température, pluie 6 min) et radar au-dessus d'elles
  python outils/virga_test.py bilan <dossier>                    erreurs de la règle : décision d'après les voisines, puis pluviomètre de la station elle-même

Relevé : <dossier>/AAAAMMJJhhmm.npz ; pluie horaire : <dossier>/h/AAAAMMJJhh.npz (arrive 1 à 2 h plus tard)."""
import glob, json, os, re, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import virga
W, H, K = 2250, 1406, 100.; my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
def radar(f): z = np.asarray(Image.open(f))[:H, :, 0] / 252.; return np.where(z > 0, .06 * 1000. ** z, 0.).astype('f4')
def pixels(la, lo): return np.round((np.asarray(lo) + 12.6) * K - .5).astype(int), np.round((my(51.5) - my(np.asarray(la))) * K - .5).astype(int)
def lit(R, x, y):
    """moyenne des 3 x 3 pixels (~3 km) autour du point ; nan hors de la carte"""
    ok = (x >= 1) & (x < W - 1) & (y >= 1) & (y < H - 1); X, Y = np.where(ok, x, 1), np.where(ok, y, 1)
    return np.where(ok, np.mean([R[Y + b, X + a] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0), np.nan).astype('f4')
nombre = lambda v: np.nan if v is None else float(v)

def releve(B, D):
    o = json.load(open(f'{B}/obs.json')); i0 = (o.get('voisins') or {}).get('i0', len(o['s'])); L = [(s + [None] * 13)[:13] for s in o['s'][:i0]]
    t = re.sub(r'\D', '', o['t'])[:12]; I = sorted(f for f in glob.glob(f'{B}/2*.webp') if re.match(r'\d{12}\.webp$', os.path.basename(f)))
    if not I: print('pas d’image radar'); return
    os.makedirs(f'{D}/h', exist_ok=True); la, lo, z = (np.array([nombre(s[k]) for s in L]) for k in (1, 2, 3)); x, y = pixels(la, lo)
    # relevé trop vieux pour une station (plus de 20 min) : ses mesures ne disent rien du moment
    T = np.datetime64(o['t'].rstrip('Z')); frais = np.array([bool(s[5]) and abs((T - np.datetime64(s[5].rstrip('Z'))) / np.timedelta64(1, 'm')) <= 20 for s in L])
    c = lambda k: np.where(frais, [nombre(s[k]) for s in L], np.nan).astype('f4'); R = np.array([lit(radar(f), x, y) for f in I[-3:]])
    np.savez_compressed(f'{D}/{t}.npz', nom=np.array([s[0] for s in L]), la=la.astype('f4'), lo=lo.astype('f4'), z=z.astype('f4'), t=c(4), u=c(7), rr=c(11), ra=R, im=np.array([os.path.basename(f)[:12] for f in I[-3:]]))
    # pluie horaire des stations et radar de la même heure, dès qu'elle est connue (les images des 4 dernières heures sont encore là)
    h = json.load(open(f'{B}/obsh.json')); st = json.load(open(f'{B}/obsc.json'))['st']; J = [i for i, s in enumerate(st) if len(s) <= 5]; n = 0
    hla, hlo, hz = (np.array([st[i][k] for i in J], 'f4') for k in (1, 2, 3)); hx, hy = pixels(hla, hlo)
    for k, hh in enumerate(h['h']):
        q = re.sub(r'\D', '', hh)[:10]; f = f'{D}/h/{q}.npz'; fin = np.datetime64(hh.rstrip('Z')); V = {(fin - np.timedelta64(m, 'm')).astype('datetime64[m]').astype(str).replace('-', '').replace('T', '').replace(':', '') for m in range(0, 60, 5)}
        G = [g for g in I if os.path.basename(g)[:12] in V]; r = np.array([nombre(h['r'][i][k]) for i in J], 'f4'); nb = int(np.isfinite(r).sum())
        if len(G) < 11 or nb < 800: continue
        if os.path.exists(f) and int(np.isfinite(np.load(f)['r']).sum()) >= nb: continue
        np.savez_compressed(f, la=hla, lo=hlo, z=hz, r=r, t=np.array([nombre(h['t'][i][k]) for i in J], 'f4'), ra=np.mean([lit(radar(g), hx, hy) for g in G], 0)); n += 1
    print('relevé', t, ':', len(L), 'stations,', int(frais.sum()), 'récentes ; heures ajoutées ou complétées :', n)

def bilan(D):
    F = sorted(glob.glob(f'{D}/2*.npz')); C = {}; EX = []
    for f in F:
        q = np.load(f); T = np.datetime64(f'{(n := os.path.basename(f))[:4]}-{n[4:6]}-{n[6:8]}T{n[8:10]}:{n[10:12]}'); fin = T.astype('datetime64[h]') + np.timedelta64(int(T != T.astype('datetime64[h]')), 'h')
        g = f'{D}/h/{str(fin)[:13].replace("-", "").replace("T", "")}.npz'
        if not os.path.exists(g): continue
        S = {k: q[k].astype('f8') for k in ('la', 'lo', 'z', 't', 'u', 'rr')}; S['ra'] = np.nanmean(q['ra'], 0); N = len(S['la']); d = virga.decide(S['la'], S['lo'], S['z'], S['ra'], S, soi=np.arange(N))
        v = np.load(g); V = {(round(float(a), 3), round(float(b), 3)): float(r) for a, b, r in zip(v['la'], v['lo'], v['r'])}
        for i in np.where(d > -2)[0]:
            r = V.get((round(float(q['la'][i]), 3), round(float(q['lo'][i]), 3)), np.nan); t6 = S['rr'][i]
            e = 'gel' if not S['t'][i] >= virga.REGLE['TMIN'] else 'inconnu' if not np.isfinite(r) or not np.isfinite(t6) else 'pluie' if t6 > .05 else 'pluie dans l’heure' if r > .15 else 'sec'
            a = 'moins de 500 m' if S['z'][i] < 500 else '500 à 1 000 m' if S['z'][i] < 1000 else 'plus de 1 000 m'; C.setdefault((int(d[i]), a), {}).setdefault(e, 0); C[(int(d[i]), a)][e] += 1
            if d[i] == 1 and e.startswith('pluie'): EX.append((n[:12], str(q['nom'][i]), int(S['z'][i]), e, round(float(t6), 1), round(float(r), 1), round(float(S['ra'][i]), 2)))
    print(len(F), 'relevés'); N_ = {1: 'dite EN ALTITUDE', 0: 'dite au sol', -1: 'sans décision'}
    for k in sorted(C, key=lambda k: (-k[0], k[1])): print(f'  {N_[k[0]]}, {k[1]} :', ', '.join(f'{a} {b}' for a, b in sorted(C[k].items())))
    print('ERREURS (dite en altitude alors qu’il pleuvait) :', len(EX)); [print('  ', *e) for e in EX[:60]]

if __name__ == '__main__': releve(*sys.argv[2:4]) if sys.argv[1] == 'releve' else bilan(sys.argv[2])
