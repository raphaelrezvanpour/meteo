"""Épisode suivi (site/evenement.json, page /tempete-eric) : rafales mesurées par les stations Météo-France, gardées passage après passage.

Appelé par outils/obs_carte.py (radar.yml, toutes les 5 à 6 min). Le paquet 6 min donne la rafale la plus forte des 10 dernières minutes : la suite des
passages ne laisse donc pas de trou. Fichier RADAR_DIR/evt_obs.json (branche radar, repris au passage suivant ; copié en d/evt/obs.json) :
  t : heure du relevé ; jour, h0 : jour en cours (Paris) et heure du premier relevé suivi ce jour-là ; deb : début de la fenêtre « mesures » ;
  st : une ligne par station [nom, lat, lon, altitude, rafale du dernier relevé, maximum du jour, son heure (« 13:18 »), maximum de l'épisode, son instant] ;
  id : identifiants ; h : maximum de chaque heure de la fenêtre (rang = heures depuis deb), null sans relevé. Valeurs en km/h."""
import datetime as dt, json, os

D = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00')).astimezone(dt.timezone.utc)
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')


def suit(t, S, dossier, conf, paris):
    """t : heure du relevé (ISO) ; S : {id: [nom, lat, lon, alt, rafale 10 min (m/s) ou None, maximum du jour connu (km/h) ou None]} ; paris : fonction UTC -> Paris"""
    E = json.load(open(conf, encoding='utf-8')); now = D(t)
    if not E.get('id') or not D(E['actif'][0]) <= now <= D(E['actif'][1]): return None
    f = os.path.join(dossier, 'evt_obs.json'); a, b = (D(x) for x in E['mesures']); nh = int((b - a).total_seconds() // 3600)
    try: O = json.load(open(f, encoding='utf-8'))
    except Exception: O = {}
    if O.get('evt') != E['id']: O = {}
    p = paris(now); jour, hm = p.strftime('%Y-%m-%d'), p.strftime('%H:%M'); neuf = O.get('jour') != jour
    av = dict(zip(O.get('id') or [], zip(O.get('st') or [], O.get('h') or []))); k = int((now - dt.timedelta(minutes=5) - a).total_seconds() // 3600)
    st, ids, H = [], [], []
    for i in sorted(set(S) | set(av)):
        o, h = av.get(i, (None, None)); s = S.get(i) or (o[:4] + [None, None]); g = None if s[4] is None else int(round(s[4] * 3.6))
        mj, hj = (None, None) if neuf or o is None else o[5:7]; me, he = (None, None) if o is None else o[7:9]; h = h or None
        if g is not None and (mj is None or g > mj): mj, hj = g, hm
        if s[5] is not None and (mj is None or s[5] > mj): mj, hj = s[5], None   # maximum déjà connu ce jour-là (suivi des cartes « Observé »), heure inconnue
        if g is not None and a <= now <= b + dt.timedelta(minutes=10):
            h = h or [None] * nh
            if 0 <= k < nh and (h[k] is None or g > h[k]): h[k] = g
            if me is None or g > me: me, he = g, iso(now)
        if g is None and mj is None and me is None: continue
        st.append([s[0], round(s[1], 3), round(s[2], 3), s[3], g, mj, hj, me, he]); ids.append(i); H.append(h)
    O = dict(evt=E['id'], t=t, jour=jour, h0=hm if neuf else O.get('h0'), deb=iso(a), fin=iso(b), st=st, id=ids, h=H if any(H) else [])
    json.dump(O, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); os.replace(f + '.tmp', f)
    print(f"épisode {E['id']} : {sum(x[4] is not None for x in st)} stations avec rafale, maximum du jour {max([x[5] or 0 for x in st] or [0])} km/h", flush=True)
    return O
