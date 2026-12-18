"""Vérifie que chaque chiffre et chaque mot des phrases de « Les prochains jours » correspond au tableau affiché du jour (sortie de audit_jours.js).
python3 verif_jours.py res/r*.json [--ev res/ev*.json] [--detail]"""
import json, re, sys, glob, statistics, collections
args = sys.argv[1:]; det = '--detail' in args; args = [a for a in args if a != '--detail']
evf = args[args.index('--ev') + 1:] if '--ev' in args else []; fs = args[:args.index('--ev')] if '--ev' in args else args
pb = []; vus = 0
num = lambda s: float(s.replace(' ', '').replace('\u202f', '').replace('\xa0', '').replace(',', '.').replace('−', '-'))
def deg(s):
    m = re.match(r'\s*([−-]?\d+)', s or ''); return int(num(m.group(1))) if m else None
NEIGE, VERG = 'rgb(91, 63, 196)', 'rgb(163, 36, 90)'
# catégorie de ciel des pictos (0 soleil … 4 couvert) ; pictos de pluie ou de neige : inconnue
CAT = {'averse': 2, 'nuitpluie': 2, 'soleil': 0, 'nuit': 0, 'passages': 1, 'nuitpassages': 1, 'voile': 1, 'nuitvoile': 1, 'eclaircies': 2, 'nuitnuages': 2, 'tresnuageux': 3, 'nuittresnuageux': 3, 'nuages': 4}
NIV = {'pluie1': 0, 'pluie2': 1, 'pluie3': 2, 'nuitpluie': 0, 'bruine': 0, 'averse': None, 'neige1': 0, 'neige': 1, 'neige3': 2}
MOM = {'en fin de nuit': 'n', 'le matin': 'm', 'l’après-midi': 'a', 'le soir': 's'}
QFIX = {'toute la journée': 'nmas', 'du matin au soir': 'mas', 'jusqu’en fin d’après-midi': 'nma', 'en journée': 'ma', 'de l’après-midi au soir': 'as'}
RM = r'(?:en fin de nuit|le matin|l’après-midi|le soir)'
RQ = r'(toute la journée|du matin au soir|jusqu’en fin d’après-midi|en journée|de l’après-midi au soir|' + RM + r'(?:, ' + RM + r')*(?: et ' + RM + r')?)'
def qset(q):
    if q in QFIX: return set(QFIX[q])
    return {MOM[x] for x in re.split(r', | et ', q)}
PREC = [('de la pluie verglaçante', 'v'), ('pluie verglaçante', 'v'), ('un risque d’orage', 'p'), ('risque d’orage', 'p'), ('de fortes chutes de neige', 'n'), ('fortes chutes de neige', 'n'),
        ('des averses', 'p'), ('de fortes averses', 'p'), ('de la pluie et de la neige mêlées', 'm'), ('un peu de pluie et neige mêlées', 'm'),
        ('quelques gouttes et flocons', 'm'), ('quelques gouttes possibles', 'p'), ('pluie et neige mêlées', 'm'), ('quelques averses possibles', 'p'), ('une averse possible', 'p'), ('quelques averses', 'p'), ('fortes averses', 'p'),
        ('averses', 'p'), ('quelques gouttes', 'p'), ('pluie faible', 'p'), ('pluie modérée', 'p'), ('pluie forte', 'p'), ('un peu de pluie', 'p'), ('de la pluie', 'p'), ('pluie', 'p'),
        ('quelques flocons', 'n'), ('un peu de neige', 'n'), ('de la neige', 'n'), ('neige', 'n')]
# « ; » et « de nouveau » : phrase coupée par un moment sec, la fin de nuit d'abord (18/12) ; « …, forte le soir » : même pluie, autre intensité (moment par moment)
RP = r'(?:^|, |avec |puis |; |de nouveau )(' + '|'.join(re.escape(w) for w, _ in PREC) + r'|(?:(?<=puis )|(?<=, ))(?:faible|modérée|forte)) ' + RQ + r'(?: \(([^)]*)\))?'
TYP = dict(PREC); TYP.update({'faible': 'p', 'modérée': 'p', 'forte': 'p'})

RLc = r'neige (?:dès [\d ]+ m(?:, (?:s’abaissant|remontant) à [\d ]+ m (?:en fin de nuit|dans la matinée|l’après-midi|en soirée)| puis [\d ]+ m)?|entre [\d ]+ et [\d ]+ m selon les heures)'
def creneaux(j):
    R = j['rows']; H = [deg(x['t']) for x in R['h']]; n = len(H); out = []
    for i in range(n):
        st = (H[i + 1] - H[i]) % 24 if i < n - 1 else ((H[i] - H[i - 1]) % 24 if n > 1 else 24)
        m = (H[i] + st / 2) % 24; per = 'n' if m < 6 else 'm' if m < 12 else 'a' if m < 18 else 's'
        pl = R['pl'][i]; v = pl.get('v'); q = None; u = None
        if v:
            mm = re.match(r'([\d,]+)\s*(mm|cm)', v); q = num(mm.group(1)); u = mm.group(2)
        ty = None
        if q is not None:
            ty = 'v' if pl.get('col') == VERG else 'n' if pl.get('col') == NEIGE else 'p'
            nd = R.get('nd', [{}] * n)[i]
            if ty == 'p' and (R['ciel'][i]['ic'] == 'mele' or 't7nm' in (nd.get('cls') or '')): ty = 'm'
        pq = pl.get('pq'); rq = pl.get('rq')
        # vraie pluie (règle du 18/12, vrai7 dans app.js) : le créneau a un picto de pluie ou de neige
        vp = bool(re.search(r'neige|mele|pluie|averse|bruine|orage|grele|verglas', R['ciel'][i]['ic']))
        o = dict(h=H[i], st=st, per=per, vp=vp, ic=R['ciel'][i]['ic'], t=deg(R['tp'][i]['v']), q=q, u=u, ty=ty,
                 pq=int(pq.replace('%', '').strip()) if pq else None, rq=int(rq.replace('%', '').strip()) if rq else None,
                 w=int(R['vent'][i]['w']), g=int(R['vent'][i]['g']), dir=R['vent'][i].get('dir'),
                 f=deg(R['rs'][i]['v']) if 'rs' in R and R['rs'][i].get('v') else None)
        if 'nd' in R:
            nd = R['nd'][i]; o['nd'] = (nd.get('nd') or '').replace('\xa0', ' ').replace('\u202f', ' '); o['ndc'] = nd.get('cls')
            m2 = re.search(r'neige dès ([\d ]+) m', o['nd'] or ''); o['ndv'] = num(m2.group(1)) if m2 else None
            m3 = re.search(r'\(([\d ]+) m\)', o['nd'] or ''); o['z'] = num(m3.group(1)) if m3 else None
        if 'iso' in R:
            iv = R['iso'][i]; o['inv'] = iv.get('inv'); s = (iv.get('v') or '').strip(); o['iso'] = 0 if s == 'sol' else num(s) if re.match(r'^[\d ]+$', s) else None
        out.append(o)
    return out

def bornes(L, u):
    """intervalle du cumul vrai d'après les valeurs affichées (arrondies) de l'unité u"""
    lo = hi = 0.
    for o in L:
        if o['u'] != u: continue
        v = o['q']
        if u == 'mm': a, b = (v - .05, v + .05) if v < 1 else (v - .5, v + .5)
        else: a, b = (v - .05, v + .05) if (v < 2 and v != int(v)) else (v - .5, v + .5)
        if u == 'mm' and v == .2: a = .2
        lo += max(0, a); hi += b
    return lo, hi

def verifie(lieu, nom, heure, jours):
    global vus
    prev = None
    JL = [j for j in jours if j.get('rows') and 'h' in j['rows']]; CR = [creneaux(j) for j in JL]   # lendemain (épisode d'inversion)
    for j in jours:
        if not j.get('rows') or 'h' not in j['rows']: continue
        nxt = CR[JL.index(j) + 1] if JL.index(j) + 1 < len(JL) else None
        vus += 1; L = creneaux(j); ph = (j['ph'] or '').replace('\xa0', ' ').replace('\u202f', ' '); ph = ph[:1].lower() + ph[1:]; cle = f"{nom} ({lieu}) · {j['jour']}"
        err = lambda code, t: pb.append(dict(lieu=nom, id=lieu, heure=heure, jour=j['jour'], code=code, ph=j['ph'], t=t))
        W = [o for o in L if o['q'] is not None]; z = next((o['z'] for o in L if o.get('z')), None)
        mm_ = [o for o in W if o['u'] == 'mm']; cm_ = [o for o in W if o['u'] == 'cm']
        # parties de précipitations de la phrase
        parts = [(('pluie ' + m.group(1)) if m.group(1) in ('faible', 'modérée', 'forte') else m.group(1), qset(m.group(2)), m.group(3), m.start(1)) for m in re.finditer(RP, ph)]
        nty = collections.Counter(TYP[w] for w, _, _, _ in parts)
        mentionne = set()
        if W and not parts: err('pluie-absente', f"le tableau montre {', '.join(f'{o['h']} h {o['q']} {o['u']}' for o in W)} mais la phrase ne parle d'aucune pluie ni neige")
        if not W and parts: err('pluie-inventee', f"« {parts[0][0]} » mais aucun créneau ne montre de pluie ni de neige")
        for w, P, par, pos in parts:
            ty = TYP[w]
            cand = [o for o in W if (o['ty'] == 'n') == (ty == 'n')] if ty in 'np' else [o for o in W if o['ty'] in ('m', 'p', 'n')] if ty == 'm' else [o for o in W if o['ty'] == 'v']
            Pt = {o['per'] for o in cand}
            # phrase en deux parties de même sorte (fin de nuit, puis le reste) : intensité et « quelques gouttes » jugés sur les créneaux de la partie
            if nty[ty] > 1: cand = [o for o in cand if o['per'] in P]
            for p in P - Pt: err('moment-sans-pluie', f"« {w} … {[k for k, v in MOM.items() if v == p][0]} » mais aucun créneau {'de neige' if ty == 'n' else 'de pluie'} à ce moment (créneaux : {', '.join(f'{o['h']} h {o['q']} {o['u']}' for o in cand) or 'aucun'})")
            mentionne |= {(ty if ty in 'nv' else 'p', p) for p in P}
            # cumul entre parenthèses
            if par:
                for a, b, u in re.findall(r'(?:([\d,]+) à |jusqu’à )?([\d,]+) (mm|cm)', par):
                    lo, hi = bornes(W, u) if u == 'cm' else bornes([o for o in W if o['u'] == 'mm'], u)
                    c = num(b) if not a else None
                    if c is not None and not (lo - .5 <= c + .5 and c - .5 <= hi + .19 * sum(1 for o in L if o['q'] is None)):
                        err('cumul', f"« ({par}) » mais les créneaux affichés font {lo:.1f} à {hi:.1f} {u} ({' + '.join(f'{o['q']:g}' for o in W if o['u'] == u)})")
                    if a and not (num(a) - .5 <= hi and lo <= num(b) + .5): err('cumul', f"« ({par}) » mais les créneaux affichés font {lo:.1f} à {hi:.1f} {u}")
                m = re.search(r'neige dès ([\d ]+) m', par)
                if m: ph_nd = num(m.group(1))
            # intensité
            niv = [NIV.get(o['ic']) for o in cand if NIV.get(o['ic']) is not None]
            # intensité moment par moment (demande de Raph du 18/12 : « Pluie forte du matin au soir » sous quelques gouttes jusqu'à 13 h) : pour chaque moment
            # dit, le mot doit être l'intensité de ses pictos de pluie (le plus fort du moment), à un cran près ; et un mot de pluie (pas « quelques gouttes »)
            # seulement sur un moment de vraie pluie (picto de pluie : quantité × probabilité >= 0,5 mm) ; « quelques gouttes » : aucun picto de pluie d'au moins 1 mm.
            # (Avant : intensité de la moitié de l'eau de toute la période, et « plus soutenue » exigé pour un picto plus fort.)
            KW = {'pluie faible': 0, 'pluie modérée': 1, 'pluie forte': 2, 'quelques averses': 0, 'fortes averses': 2}
            if w in KW or w in ('pluie', 'de la pluie', 'averses', 'des averses', 'de fortes averses'):
                for p in sorted(P):
                    vs = [o for o in W if o['per'] == p and o['vp'] and o['ty'] in ('p', 'm')]
                    mo = [k for k, v in MOM.items() if v == p][0]
                    if not vs: err('moment-sans-vraie-pluie', f"« {w} … {mo} » mais aucun picto de pluie à ce moment ({[(o['h'], o['ic'], o['q']) for o in W if o['per'] == p]})"); continue
                    nv = [NIV.get(o['ic']) for o in vs if NIV.get(o['ic']) is not None]
                    if w in KW and nv and abs(KW[w] - max(nv)) > 1: err('intensite-moment', f"« {w} … {mo} » mais pictos {[(o['h'], o['ic'], o['q']) for o in vs]} ({['faible', 'modérée', 'forte'][max(nv)]})")
            if w == 'quelques gouttes':
                for p in P:
                    vs = [o for o in W if o['per'] == p and o['vp'] and o['ty'] in ('p', 'm') and o['q'] >= 1]
                    if vs: err('intensite-moment', f"« quelques gouttes {[k for k, v in MOM.items() if v == p][0]} » mais picto de pluie {[(o['h'], o['ic'], o['q']) for o in vs]}")
            # « averses » moment par moment (Raph, 18/12) : à chaque moment dit, pictos d'averse (averse, nuitpluie) pour la moitié de son eau au moins, ou un créneau
            # sec entre deux créneaux de pluie de ce moment (avant : un créneau sec n'importe où dans la journée suffisait)
            if w in ('averses', 'quelques averses', 'fortes averses', 'des averses', 'de fortes averses'):
                for p in sorted(P):
                    lp = [o for o in L if o['per'] == p]; iw = [j for j, o in enumerate(lp) if o['q'] is not None]; wq = sum(o['q'] for o in lp if o['q'] is not None and o['u'] == 'mm')
                    avq = sum(o['q'] for o in lp if o['q'] is not None and o['u'] == 'mm' and o['ic'] in ('averse', 'nuitpluie'))
                    trou = len(iw) > 1 and any(lp[j]['q'] is None for j in range(iw[0], iw[-1]))
                    if not (avq >= wq * .5 or trou): err('averses-continues', f"« {w} … {[k for k, v in MOM.items() if v == p][0]} » mais pluie continue à ce moment ({[(o['h'], o['ic'], o['q']) for o in lp]})")
            if w in ('quelques gouttes', 'une averse possible', 'quelques averses possibles', 'quelques flocons', 'quelques gouttes et flocons'):
                lo, hi = bornes(cand, 'cm' if ty == 'n' else 'mm')
                # aucun créneau de vraie pluie (pictos de ciel seulement) : « quelques gouttes » quel que soit le cumul
                if lo >= 1 and any(o['vp'] for o in cand): err('peu-mais-beaucoup', f"« {w} » mais {lo:.1f} à {hi:.1f} dans le tableau")
            if w in ('une averse possible',) and len(cand) > 1: err('nombre', f"« une averse possible » mais {len(cand)} créneaux de pluie")
        # moments importants non dits (créneau d'au moins 1 mm ou 1 cm, avec un picto de pluie ou de neige : vraie pluie)
        for o in W:
            t = 'n' if o['ty'] == 'n' else 'v' if o['ty'] == 'v' else 'p'
            if o['q'] >= 1 and o['vp'] and (t, o['per']) not in mentionne and not (t == 'p' and ('m', o['per']) in mentionne) and parts and not re.search(r'mêlées? de neige', ph):
                if not any(TYP[w] == 'm' and o['per'] in P for w, P, _, _ in parts):
                    err('moment-oublie', f"{o['h']} h : {o['q']:g} {o['u']} ({'neige' if t == 'n' else 'pluie'}) mais ce moment n'est pas dit")
        # picto de pluie ou de neige (vraie pluie : quantité × probabilité >= 0,5 mm, la règle des pictos) : la phrase en parle à ce moment-là, quelle que
        # soit la quantité (Raph, 18/12 : Saint-Pierre, samedi 19, 0,9 mm et picto de pluie à 4 h, phrase qui commençait au matin)
        for o in W:
            if not o['vp'] or not parts: continue
            t = 'n' if o['ty'] == 'n' else 'v' if o['ty'] == 'v' else 'p'
            ok_ = {'n': 'nm', 'p': 'pm', 'v': 'vp'}[t] + ('n' if o['ty'] == 'm' else '')
            if not any(TYP[w] in ok_ and o['per'] in P for w, P, _, _ in parts):
                err('picto-non-dit', f"{o['h']} h : picto {o['ic']}, {o['q']:g} {o['u']} ({'neige' if t == 'n' else 'pluie'}) mais la phrase n'en parle pas à ce moment ({[k for k, v in MOM.items() if v == o['per']][0]})")
        # ligne Iso 0 : jamais « – » sous une limite « Neige dès » affichée (Raph, 18/12, Saint-Pierre, samedi 19 à 19 h)
        if 'iso' in j['rows']:
            for o in L:
                if o.get('ndv') is not None and o.get('iso') is None: err('iso-manquant', f"{o['h']} h : « Neige dès {o['ndv']:g} m » mais Iso 0 « – »")
        # ordre chronologique (Raph, 18/12) : la fin de nuit vient en premier dans la journée ; citée après la matinée (ou après un autre moment, le ciel
        # du jour…), on croit que c'est la nuit suivante. Hors limite pluie-neige (« s’abaissant à 1 200 m en fin de nuit ») et mention d'inversion.
        # Seule exception : la nuit déjà dite en tête (« toute la journée », « jusqu’en fin d’après-midi ») ; « plus soutenue en fin de nuit » : toujours une erreur
        po = re.sub(r'air plus doux en altitude .*', '', re.sub(RLc, '', ph)); i = po.find('en fin de nuit')
        if i >= 0 and re.search(r'matin|journée|après-midi|soir|soleil|nuag|ciel|gris|brouillard|éclaircies', po[:i]) and not re.search(r'toute la journée|jusqu’en fin d’après-midi', po[:i]):
            err('ordre', f"« en fin de nuit » après « {po[:i].strip()} » : la fin de nuit doit venir en premier")
        if re.search(r', (plus soutenue|forte) en fin de nuit', po): err('ordre', "« plus soutenue / forte en fin de nuit » après d'autres moments")
        # vent fort seulement en fin de nuit : dit en tête avec la fin de nuit (« avec un vent … », « Vent … en fin de nuit ») ; sinon en fin de phrase, sans moment
        Lj = [o for o in L if o['per'] != 'n']; vn = bool(re.search(r'avec un vent |vent [^,;(]*en fin de nuit', ph))
        nuitV = (max(o['g'] for o in L) >= 50 or max(o['w'] for o in L) >= 30) and Lj and len(Lj) < len(L) and max(o['g'] for o in Lj) < 50 and max(o['w'] for o in Lj) < 30
        if vn and not nuitV: err('vent-nuit', f"vent dit en fin de nuit mais le reste de la journée a des rafales de {max(o['g'] for o in Lj) if Lj else '?'} km/h, vent {max(o['w'] for o in Lj) if Lj else '?'} km/h")
        if nuitV and not vn: err('vent-nuit', f"vent notable seulement en fin de nuit ({[(o['h'], o['w'], o['g']) for o in L if o['per'] == 'n']}) mais la phrase ne le dit pas")
        # plus soutenue / forte <moment>
        m = re.search(r', (plus soutenue|forte) (en fin de nuit|le matin|l’après-midi|le soir)', ph)
        if m:
            p = MOM[m.group(2)]; nv = [NIV.get(o['ic']) or 0 for o in W if o['per'] == p]
            if not nv or max(nv) < (2 if m.group(1) == 'forte' else 1): err('intensite', f"« {m.group(0)[2:]} » mais pictos {[o['ic'] for o in W if o['per'] == p]} à ce moment")
        # limite pluie-neige de la phrase (18/12, demande de Raph : plus de « dès 1 200 m » seul quand le tableau monte à 1 600 m) : elle doit dire les
        # valeurs de la ligne Neige dès des créneaux de pluie (ou mêlée) au-dessus du lieu, dans l'ordre du tableau (vals) :
        # « neige dès X m » seul : écart de 100 m au plus, X l'une d'elles ; « neige dès X m, s’abaissant à Y m <moment> » ou « neige dès X m puis Y m »
        # (Y < X) : X le plus haut, Y le plus bas, vraie baisse (voir baisse), moment = celui du premier créneau à Y ;
        # « remontant à » (ou « puis » vers le haut) : l'inverse ; « neige entre X et Y m selon les heures » : X le plus bas, Y le plus haut, sans tendance nette
        RL = r'neige (?:dès ([\d ]+) m(?:, (s’abaissant|remontant) à ([\d ]+) m (en fin de nuit|dans la matinée|l’après-midi|en soirée)| puis ([\d ]+) m)?|entre ([\d ]+) et ([\d ]+) m selon les heures)'
        MLN = {'en fin de nuit': 'n', 'dans la matinée': 'm', 'l’après-midi': 'a', 'en soirée': 's'}
        Lv = [o for o in L if o.get('ndv') is not None and o['ty'] in ('p', 'm') and (z is None or o['ndv'] > z)]; vals = [o['ndv'] for o in Lv]
        allv = [o['ndv'] for o in L if o.get('ndv') is not None]
        for m in re.finditer(RL, ph):
            t = m.group(0); cite = [num(x) for x in m.groups() if x and re.match(r'^[\d ]+$', x)]
            if 'nd' not in j['rows']: err('limite', f"« {t} » mais pas de ligne « Neige dès » dans le tableau"); continue
            if any(x not in allv for x in cite): err('limite', f"« {t} » : chiffre absent de la ligne Neige dès ({allv})"); continue
            if not vals: err('limite', f"« {t} » mais aucune limite affichée sur un créneau de pluie au-dessus du lieu ({allv})"); continue
            mn, mx, a, b = min(vals), max(vals), vals[0], vals[-1]
            # tendance : début et fin à 100 m près des extrêmes, 200 m d'écart au moins entre début et fin, rebond de 200 m au plus (voir lnTx7 dans app.js)
            reb = lambda sg: max(sg * (y - (min if sg > 0 else max)(vals[:i + 1])) for i, y in enumerate(vals))
            baisse = a >= mx - 100 and b <= mn + 100 and a - b >= 200 and reb(1) <= 200
            hausse = a <= mn + 100 and b >= mx - 100 and b - a >= 200 and reb(-1) <= 200
            X, sens, Y, mom, Yp, E1, E2 = m.groups()
            if E1:
                if (num(E1), num(E2)) != (mn, mx): err('limite', f"« {t} » mais les limites des créneaux de pluie vont de {mn:g} à {mx:g} m ({vals})")
                elif baisse or hausse or mx - mn <= 100: err('limite', f"« {t} » mais la limite {'baisse' if baisse else 'monte' if hausse else 'est constante'} ({vals})")
            elif sens or Yp:
                Xv, Yv = num(X), num(Yp or Y); bas = Yv < Xv
                if (sens == 's’abaissant') != bas and sens: err('limite', f"« {t} » : le sens ne va pas avec les chiffres")
                if (Xv, Yv) != ((mx, mn) if bas else (mn, mx)): err('limite', f"« {t} » mais les limites des créneaux de pluie vont de {mn:g} à {mx:g} m ({vals})")
                elif not (baisse if bas else hausse): err('limite', f"« {t} » mais la ligne Neige dès ne {'baisse' if bas else 'monte'} pas ainsi ({vals})")
                elif mom:
                    o = next(o for o in Lv if o['ndv'] == Yv)
                    if o['per'] != MLN[mom]: err('limite', f"« {t} » mais {Yv:g} m est atteint au créneau de {o['h']} h ({vals})")
            else:
                if mx - mn > 100: err('limite', f"« {t} » seul mais la ligne Neige dès des créneaux de pluie va de {mn:g} à {mx:g} m ({vals})")
                elif num(X) not in vals: err('limite', f"« {t} » absent des limites des créneaux de pluie ({vals})")
        # limite d'un jour qui passe de la pluie (ou mêlée) à la neige, ou l'inverse (Raph, 18/12, Saint-Pierre-de-Chartreuse, mardi 22) : « la limite s’abaissant
        # de 1 000 à 800 m » : chiffres de la ligne Neige dès (plus haut, plus bas, de toute la journée), ordre du tableau, neige ET pluie (ou mêlée) au tableau
        RT = r'la limite (?:(s’abaissant|remontant) de ([\d ]+) à ([\d ]+) m|entre ([\d ]+) et ([\d ]+) m selon les heures)'
        for m in re.finditer(RT, ph):
            # cases à picto de pluie ou de neige (aucune : toutes les cases où il tombe quelque chose, comme le site)
            Pv = [(i, o['ndv']) for i, o in enumerate(L) if o.get('ndv') is not None and o['q'] is not None and o['vp']] or [(i, o['ndv']) for i, o in enumerate(L) if o.get('ndv') is not None and o['q'] is not None]; vv = [v for _, v in Pv]
            if not (cm_ and [o for o in W if o['ty'] in ('p', 'm')]): err('limite', f"« {m.group(0)} » mais le tableau n'a pas neige et pluie le même jour")
            elif not vv: err('limite', f"« {m.group(0)} » mais aucune valeur dans la ligne Neige dès")
            elif m.group(1):
                X, Y = num(m.group(2)), num(m.group(3)); hi_, lo_ = (X, Y) if m.group(1) == 's’abaissant' else (Y, X)
                if (hi_, lo_) != (max(vv), min(vv)): err('limite', f"« {m.group(0)} » mais la ligne Neige dès va de {min(vv):g} à {max(vv):g} m ({vv})")
                else:
                    iX = min(i for i, v in Pv if v == X); iY = max(i for i, v in Pv if v == Y)
                    if iX >= iY: err('limite', f"« {m.group(0)} » mais {X:g} m ne vient pas avant {Y:g} m dans le tableau ({vv})")
            elif (num(m.group(4)), num(m.group(5))) != (min(vv), max(vv)): err('limite', f"« {m.group(0)} » mais la ligne Neige dès va de {min(vv):g} à {max(vv):g} m ({vv})")
        Wt = [o for o in W if o['vp']] or W
        Vn = [o['ndv'] for o in Wt if o.get('ndv') is not None and o['ty'] == 'n']; Vp = [o['ndv'] for o in Wt if o.get('ndv') is not None and o['ty'] in ('p', 'm')]
        if Vn and Vp and max(Vn + Vp) - min(Vn + Vp) > 100 and not re.search(RT, ph): err('limite-transition', f"neige sous {Vn} m et pluie ou mêlée sous {Vp} m le même jour : la phrase doit dire l'évolution de la limite (« la limite s’abaissant de … à … m »)")
        if not re.search(RL, ph) and not re.search(RT, ph) and any(o.get('ndv') and o['ty'] == 'p' for o in L): err('limite-non-dite', f"ligne Neige dès {[o['ndv'] for o in L if o.get('ndv') and o['ty'] == 'p']} sur des créneaux de pluie, rien dans la phrase")
        # vent
        gx = max(o['g'] for o in L); wx = max(o['w'] for o in L)
        m = re.search(r'rafales jusqu’à (\d+) km/h', ph)
        if m and int(m.group(1)) != gx: err('rafales', f"« {m.group(0)} » mais rafale maxi du tableau {gx}")
        if not m and gx >= 50: err('rafales', f"rafales de {gx} km/h dans le tableau, rien dans la phrase")
        mv = re.search(r'vent (violent|fort|assez fort|modéré|faible)', ph)
        att = 'violent' if gx >= 90 else 'fort' if gx >= 70 or wx >= 50 else 'assez fort' if wx >= 30 else 'modéré' if wx >= 15 else 'faible'
        if mv and mv.group(1) != att: err('vent', f"« vent {mv.group(1)} » mais vent maxi {wx}, rafales {gx} (attendu « vent {att} »)")
        md = re.search(r'vent (?:violent|fort|assez fort|modéré|faible) (du nord|de nord-est|d’est|de sud-est|du sud|de sud-ouest|d’ouest|de nord-ouest)', ph)
        if md:
            ow = max(L, key=lambda o: o['w']); D = {'du nord': 'N', 'de nord-est': 'NE', 'd’est': 'E', 'de sud-est': 'SE', 'du sud': 'S', 'de sud-ouest': 'SO', 'd’ouest': 'O', 'de nord-ouest': 'NO'}[md.group(1)]
            D = dict(N='nord', NE='nord-est', E='est', SE='sud-est', S='sud', SO='sud-ouest', O='ouest', NO='nord-ouest')[D]
            if ow['dir'] and not ow['dir'].endswith(' ' + D): err('vent', f"« {md.group(0)} » mais flèche du créneau le plus venté ({ow['h']} h) : {ow['dir']}")
        # températures
        tm = [o['t'] for o in L if o['per'] in 'nm']; T = [o['t'] for o in L]
        m = re.search(r'gel le matin \(([−-]?\d+)°\)', ph)
        if m and tm and deg(m.group(1)) != min(tm): err('gel', f"« {m.group(0)} » mais mini du matin affiché {min(tm)}° ({tm})")
        if m and deg(m.group(1)) > 0: err('gel', f"« {m.group(0)} » au-dessus de 0")
        if not m and 'pas de dégel' not in ph and tm and min(tm) <= 0: err('gel', f"mini du matin {min(tm)}° dans le tableau, pas de « gel » dans la phrase")
        m = re.search(r'pas de dégel \(maxi ([−-]?\d+)°\)', ph)
        if m:
            if max(T) > 0: err('degel', f"« {m.group(0)} » mais le tableau montre {max(T)}°")
            elif deg(m.group(1)) != max(T): err('degel-maxi', f"« {m.group(0)} » mais la plus haute température du tableau est {max(T)}° ({T})")
        elif max(T) <= 0: err('degel', f"aucun créneau au-dessus de 0 ({T}) mais pas de « pas de dégel »")
        m = re.search(r'(nettement )?(plus doux|plus chaud|plus frais) que la veille \(([+−])(\d+)°\)', ph)
        if m and prev:
            d = (1 if m.group(3) == '+' else -1) * int(m.group(4)); dd = max(T) - max(o['t'] for o in prev)
            if d != dd: err('veille', f"« {m.group(0)} » mais maxi du tableau {max(T)}° contre {max(o['t'] for o in prev)}° la veille ({dd:+d}°)")
        m = re.search(r'ressenti ([−-]?\d+)° avec le vent', ph)
        if m:
            fv = [o['f'] for o in L if o['f'] is not None]
            if deg(m.group(1)) not in fv: err('ressenti', f"« {m.group(0)} » mais ligne Ressenti {fv}")
        # inversion : la phrase la dit le premier jour d'un épisode seulement (au moins 6 h d'affilée ; veille aussi en inversion au moins 6 h
        # d'affilée : rien) ; « , début d'un épisode d'inversion » quand l'épisode continue le lendemain, « , pour plusieurs jours » le premier
        # jour de la liste (veille inconnue)
        def dur(C):
            run = mx = 0
            for o in C: run = run + max(1, o['st']) if o.get('inv') else 0; mx = max(mx, run)
            return mx
        Iv = [o for o in L if o.get('inv')]; mx = dur(L)
        vInv = prev is not None and dur(prev) >= 6
        lInv = nxt is not None and dur(nxt) >= 6
        m = re.search(r'air plus doux en altitude ' + RQ + r' \(0 °C vers ([\d ]+) m\)(, début d’un épisode d’inversion|, pour plusieurs jours)?', ph)
        if m:
            P = qset(m.group(1)); Pi = {o['per'] for o in Iv}
            if P != Pi: err('inversion', f"« air plus doux en altitude {m.group(1)} » mais « inversion » affichée aux créneaux {[o['h'] for o in Iv]} ({''.join(sorted(Pi))})")
            X = num(m.group(2)); iso = [o['iso'] for o in Iv if o['iso'] is not None]
            if iso and abs(X - statistics.median(iso)) > 50: err('inversion', f"« 0 °C vers {m.group(2)} m » mais iso 0 des créneaux à inversion {iso}")
            if mx < 6: err('inversion', f"« air plus doux en altitude » mais inversion affichée sur {mx} h d'affilée seulement")
            if vInv: err('inversion', "« air plus doux en altitude » alors que l'inversion continue depuis la veille")
            att = (', pour plusieurs jours' if prev is None else ', début d’un épisode d’inversion') if lInv else None
            if m.group(3) != att: err('inversion', f"suite « {m.group(3)} » attendue « {att} » (veille {'?' if prev is None else dur(prev)} h, lendemain {'?' if nxt is None else dur(nxt)} h)")
        elif mx >= 6 and not vInv: err('inversion', f"inversion affichée sur {mx} h d'affilée ({[o['h'] for o in Iv]}), début d'épisode, rien dans la phrase")
        elif 'inversion' in ph or 'plus doux en altitude' in ph: err('inversion', 'mention d’inversion non reconnue')
        # ciel
        def cats(p, h0, h1):
            return [CAT[o['ic']] for o in L if h0 <= (o['h'] + o['st'] / 2) % 24 < h1 and o['ic'] in CAT]
        JOU = {'grand soleil toute la journée': 0, 'belle journée, quelques nuages': 1, 'soleil et nuages en alternance': 2, 'ciel très nuageux': 3, 'journée grise': 4}
        MAT = {'matinée ensoleillée': 0, 'matinée assez ensoleillée': 1, 'matinée entre soleil et nuages': 2, 'matinée très nuageuse': 3, 'matinée grise': 4}
        cm, ca = cats('m', 6, 12), cats('a', 12, 18); cj = cm + ca
        for k, v in JOU.items():
            if re.search(r'(^|, )' + re.escape(k) + r'( en journée| mais|,|\.|$)', ph) and cj and all(abs(c - v) >= 2 for c in cj): err('ciel', f"« {k} » mais pictos du jour {[o['ic'] for o in L if 6 <= (o['h'] + o['st'] / 2) % 24 < 18]}")
        for k, v in MAT.items():
            if k in ph and cm and all(abs(c - v) >= 2 for c in cm): err('ciel', f"« {k} » mais pictos du matin {[o['ic'] for o in L if 6 <= (o['h'] + o['st'] / 2) % 24 < 12]}")
        for k, v in {'soleil l’après-midi': 0, 'éclaircies l’après-midi': 2, 'ciel très nuageux l’après-midi': 3, 'ciel gris l’après-midi': 4, 'ciel qui se couvre l’après-midi': 3}.items():
            if k in ph and ca and all(abs(c - v) >= 2 for c in ca): err('ciel', f"« {k} » mais pictos de l'après-midi {[o['ic'] for o in L if 12 <= (o['h'] + o['st'] / 2) % 24 < 18]}")
        if re.search(r'mais s[eè]c', ph) and W: err('sec', f"« sec » mais pluie au tableau")
        # une averse n'est pas exclue
        m = re.search(r'une averse n’est pas exclue(?: ' + RQ + r')?', ph)
        if m:
            if W: err('averse-exclue', "« une averse n’est pas exclue » alors que le tableau montre de la pluie")
            Pq = {o['per'] for o in L if (o['pq'] or 0) >= 30}
            if m.group(1):
                P = qset(m.group(1))
                if not P <= Pq: err('averse-exclue', f"« {m.group(0)} » mais risque affiché ≥ 30 % seulement {sorted(Pq)} ({[(o['h'], o['pq']) for o in L if o['pq']]})")
                P4 = {o['per'] for o in L if (o['pq'] or 0) >= 40}
                if not P4 <= P: err('averse-exclue', f"« {m.group(0)} » mais risque ≥ 40 % aussi {sorted(P4 - P)} ({[(o['h'], o['pq']) for o in L if o['pq']]})")
            elif not any(o['pq'] for o in L): err('averse-exclue', f"« {m.group(0)} » sans moment et aucun risque affiché dans le tableau")
        elif not W and any((o['pq'] or 0) >= 40 for o in L): err('averse-exclue', f"risque affiché {[(o['h'], o['pq']) for o in L if o['pq']]} sans rien dans la phrase")
        # fiabilité : mot et raison
        sc = j.get('scen') or {}; sous = (sc.get('sous') or '').replace('\xa0', ' ')
        if sous:
            mot = {'fiable': 'Fiable', 'moyenne': 'Fiabilité moyenne', 'incertaine': 'Incertaine'}.get(j['fia'])
            if j['jour'] not in (sc.get('titre') or ''): err('extraction', f"fenêtre Scénarios d'un autre jour ({sc.get('titre')})")
            elif mot and not sous.startswith(mot): err('fiab-mot', f"mot « {j['fia']} » mais sous-titre « {sous} »")
            # fourchette de la raison et notre prévision sur les mêmes heures (« Jusqu'à 19 h, … » : créneaux finissant à 19 h au plus)
            mH = re.search(r'[Jj]usqu’à (\d+) h, ', sous); H = int(mH.group(1)) if mH else None
            Ws = [o for o in W if H is None or o['h'] + o['st'] <= H]; neigeS = any(o['u'] == 'cm' for o in Ws)
            mr = re.search(r'\(([\d,]+) à ([\d,]+) mm\)|entre ([\d,]+) et ([\d,]+) mm|entre (un temps sec|quelques gouttes) et ([\d,]+) mm', sous)
            if mr and not neigeS and not re.search(r'[Aa]près \d+ h', sous):
                A = num(mr.group(1) or mr.group(3)) if (mr.group(1) or mr.group(3)) else (0 if mr.group(5) == 'un temps sec' else .2)
                B = num(mr.group(2) or mr.group(4) or mr.group(6)); lo, hi = bornes([o for o in Ws if o['u'] == 'mm'], 'mm'); tol = max(.5, .1 * B)
                if hi < A - tol or lo > B + tol: err('fiab-fourchette', f"raison « {sous} » mais notre tableau fait {lo:.1f}–{hi:.1f} mm{f' jusqu’à {H} h' if H else ''} (phrase : {ph})")
            if re.search(r'[Tt]emps sec pour (presque )?tous', sous) and [o for o in Ws if o['u'] == 'mm' and o['q'] >= 1]: err('fiab-sec', f"raison « {sous} » mais pluie d'au moins 1 mm dans le tableau")
            if re.search(r'[Pp]luie pour (presque )?tous', sous) and not Ws: err('fiab-sec', f"raison « {sous} » mais tableau sec")
            if re.search(r'[Tt]out au plus quelques gouttes', sous) and [o for o in Ws if o['u'] == 'mm' and o['q'] >= 1]: err('fiab-sec', f"raison « {sous} » mais pluie d'au moins 1 mm dans le tableau")
            # fourchette de température des ensembles (« maxi entre 1 et 9° », fiab_v3._phrase_ens, site f3Temp) : centrée sur le maxi (mini) de « Notre
            # prévision » de la fenêtre, et encadre le plus haut (bas) des températures du tableau
            for mt in re.finditer(r'(maxi|mini) entre ([−-]?\d+) et ([−-]?\d+)°', sous):
                a, b = deg(mt.group(2)), deg(mt.group(3)); T = [o['t'] for o in L if o.get('t') is not None]
                mn = re.search(r'([−-]?\d+)° → ([−-]?\d+)°', (sc.get('np') or '')); v = (deg(mn.group(2)) if mt.group(1) == 'maxi' else deg(mn.group(1))) if mn else None
                if v is not None and abs((a + b) / 2 - v) > .5: err('fiab-temp', f"« {mt.group(0)} » mais notre prévision {sc.get('np')}")
                x = max(T) if mt.group(1) == 'maxi' else min(T) if T else None
                if x is not None and not a - .5 <= x <= b + .5: err('fiab-temp', f"« {mt.group(0)} » mais {mt.group(1)} du tableau {x}° ({T})")
            if re.search(r'à ±\d+° près', sous): err('fiab-temp', f"fourchette de température non écrite par le site : « {sous} »")
        # chiffres de la phrase non couverts par une règle
        reste = re.sub(r'\([^)]*\)|rafales jusqu’à \d+ km/h|' + RL + r'|la limite (?:(?:s’abaissant|remontant) de [\d ]+ à [\d ]+ m|entre [\d ]+ et [\d ]+ m selon les heures)|\(maxi [−-]?\d+°\)|\([+−]\d+°\)', '', ph)
        if re.search(r'\d', reste): err('chiffre-inconnu', f"chiffre non vérifié dans « {reste} »")
        prev = L

def verifie_ev(lieu, nom, jours, evl):
    J = {j['jour']: creneaux(j) for j in jours if j.get('rows') and 'h' in j['rows']}
    for r in evl or []:
        m = re.match(r'(\S+ \d+)\s*(.*)', r.replace('\n', ' ')); jour, s = m.group(1), m.group(2); L = J.get(jour)
        if not L: continue
        err = lambda code, t: pb.append(dict(lieu=nom, id=lieu, heure='evol=demo', jour=jour, code=code, ph='Depuis ta visite : ' + s, t=t))
        T = [o['t'] for o in L]
        for a in re.finditer(r'max ([−-]?\d+)° au lieu', s):
            if deg(a.group(1)) != max(T): err('depuis-max', f"« {a.group(0)} » mais la plus haute température du tableau est {max(T)}°")
        for a in re.finditer(r'min ([−-]?\d+)° au lieu', s):
            if deg(a.group(1)) != min(T): err('depuis-min', f"« {a.group(0)} » mais la plus basse température du tableau est {min(T)}°")
        for a in re.finditer(r'(\d+|< 1) (mm|cm) au lieu', s):
            lo, hi = bornes([o for o in L if o['u'] == a.group(2)], a.group(2)); c = 0.5 if a.group(1) == '< 1' else num(a.group(1))
            if not (lo - .5 <= c + .5 and c - .5 <= hi + .5): err('depuis-pluie', f"« {a.group(0)} » mais les créneaux affichés font {lo:.1f} à {hi:.1f} {a.group(2)}")
        for a in re.finditer(r'pas de (pluie|neige) au lieu', s):
            lo, hi = bornes([o for o in L if o['u'] == ('mm' if a.group(1) == 'pluie' else 'cm')], 'mm' if a.group(1) == 'pluie' else 'cm')
            if lo >= .2: err('depuis-pluie', f"« {a.group(0)} » mais le tableau montre {lo:.1f} à {hi:.1f}")
        for a in re.finditer(r'rafales à (\d+) km/h', s):
            if int(a.group(1)) != max(o['g'] for o in L): err('depuis-rafales', f"« {a.group(0)} » mais rafale maxi du tableau {max(o['g'] for o in L)}")

for f in sorted(sum([glob.glob(x) for x in fs], [])):
    for R in json.load(open(f)):
        if not R.get('jours'): print('SANS JOURS', R['lieu'], R.get('err')); continue
        verifie(R['lieu'], (R.get('nom') or R['lieu']).replace('Météo\n', ''), R['heure'][:16], R['jours'])
nev = 0
for f in sorted(sum([glob.glob(x) for x in evf], [])):
    for R in json.load(open(f)):
        if R.get('jours'): verifie_ev(R['lieu'], (R.get('nom') or R['lieu']).replace('Météo\n', ''), R['jours'], R.get('evl')); nev += len(R.get('evl') or [])
C = collections.Counter(p['code'] for p in pb)
print(vus, 'jours vérifiés ;', nev, 'lignes « Depuis ta visite » ;', len(pb), 'problèmes', dict(C))
if det:
    for p in pb: print(f"- [{p['code']}] {p['lieu']} · {p['jour']} ({p['heure']}) : {p['t']}\n    « {p['ph']} »")
json.dump(pb, open('/tmp/verif_jours_pb.json', 'w'), ensure_ascii=False, indent=1)
