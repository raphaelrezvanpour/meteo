"""Vérifie la grande phrase du haut de la page d'un lieu contre ce qui est affiché à côté (sortie de recolte.js).
python3 verif_haut.py <recolte.json> [--detail]
Chaque chiffre cité doit exister dans les données affichées ; chaque mot (sec, pluie, gouttes, neige, soleil, gris, moment de la journée, « vers X h »,
« jusqu'au soir », rafales…) doit coller aux valeurs heure par heure ; « demain » doit viser le bon jour ; pas de contradiction avec la ligne du dessous
(vent, rafales, pluie d'ici ce soir), l'encart « pluie dans l'heure » ni la liste des prochains jours."""
import json, re, sys
from collections import Counter
R = json.load(open(sys.argv[1])); DET = '--detail' in sys.argv
NB = '\u202f'
def norm(s): return (s or '').replace('\u202f', ' ').replace('\xa0', ' ').replace("'", '’')
def num(s): return float(s.replace(' ', '').replace(',', '.').replace('−', '-'))

# pictos : catégorie de ciel (0 dégagé … 4 couvert), pluie, neige, nuit
CATI = {'soleil': 0, 'nuit': 0, 'passages': 1, 'nuitpassages': 1, 'voile': 1, 'nuitvoile': 1, 'eclaircies': 2, 'nuitnuages': 2, 'tresnuageux': 3, 'nuittresnuageux': 3, 'nuages': 4}
PLUIE_I = {'pluie1', 'pluie2', 'pluie3', 'averse', 'nuitpluie', 'bruine', 'bruinev', 'verglas', 'mele', 'orage', 'grele'}
NEIGE_I = {'neige', 'neige1', 'neige3', 'averseneige', 'nuitneige', 'mele'}
BRO_I = {'brouillard', 'brouillardg'}
TETE = [  # début de phrase « maintenant » -> pictos possibles à l'heure en cours
    (r'^Très nuageux jusqu’à demain soir', {'tresnuageux', 'nuittresnuageux'}),
    (r'^Beau soleil', {'soleil'}), (r'^Belle nuit étoilée', {'nuit'}), (r'^Peu nuageux', {'passages'}), (r'^Nuit étoilée, quelques nuages', {'nuitpassages'}),
    (r'^Soleil et nuages', {'eclaircies'}), (r'^Nuit entre nuages et étoiles', {'nuitnuages'}), (r'^Très nuageux', {'tresnuageux'}),
    (r'^Nuit très nuageuse', {'nuittresnuageux'}), (r'^Temps gris mais sec', {'nuages'}), (r'^Nuit grise mais sèche', {'nuages'}),
    (r'^Très nuageux jusqu’à demain soir', {'tresnuageux', 'nuittresnuageux'}), (r'^Ciel gris jusqu’à demain soir|^Ciel gris, temps sec', {'nuages'}), (r'^Entre nuages et éclaircies', {'eclaircies', 'nuitnuages', 'passages', 'nuitpassages'}),
    (r'^Soleil voilé', {'voile'}), (r'^Ciel voilé', {'nuitvoile'}), (r'^Brouillard givrant', {'brouillardg'}), (r'^Brouillard', {'brouillard', 'brouillardg'}),
    (r'^Bruine pour', {'bruine'}), (r'^Pluie et neige mêlées', {'mele'}), (r'^Pluie verglaçante pour|^Pluie verglaçante en ce moment', {'verglas'}), (r'^Bruine verglaçante', {'bruinev'}),
    (r'^Quelques gouttes pour', PLUIE_I), (r'^Il pleut pour', PLUIE_I), (r'^Quelques flocons pour', NEIGE_I), (r'^Il neige', NEIGE_I), (r'^Ciel d’orage|^L’orage gronde', {'orage', 'grele'}),
]

pb = []; vus = Counter(); nonrec = []
def part_h(h): return 'nuit' if h < 6 else 'matin' if h < 12 else 'après-midi' if h < 18 else 'soir'

for o in R:
    if not o.get('S') or 'r' not in o['S'] or not o.get('heures'):
        pb.append((o['lieu'], o['quand'][:16], o.get('phrase'), 'récolte incomplète', str(o.get('err')))); continue
    S, k0, hk = o['S'], o['k0'], o['hk']; N = len(hk); ph = norm(o['phrase']); H = o['heures']
    hNow = int(o['quand'][11:13]); today = hk[k0][0]
    jours = []; [jours.append(x[0]) for x in hk if x[0] not in jours]
    iT = jours.index(today); tomorrow = jours[iT + 1] if iT + 1 < len(jours) else None
    cle = (o['lieu'], o['quand'][5:16].replace('T', ' '), o['phrase'])
    def err(cat, t): pb.append((*cle, cat, t))
    r = lambda k: S['r'][k] or 0
    # type de l'heure, règle du site (typH) : s.ty, pluie verglaçante = pluie ; sans type (heure sèche) : neige du modèle > moitié (comme avant)
    typ = lambda k: 0 if (S.get('vg') and S['vg'][k]) else S['ty'][k] if S.get('ty') and S['ty'][k] is not None else (2 if (S['n'][k] or 0) > r(k) * .5 else 0)
    ne = lambda k: typ(k) == 2                            # neige affichée (violet) dans la bande horaire ; la mêlée (1) est en bleu, en mm d'eau
    aff = lambda k: r(k) >= .1                            # pluie ou neige écrite dans la bande horaire
    ic = lambda k: S['i'][k]
    hh = lambda k: hk[k][1]
    day = lambda k: hk[k][0]
    K = list(range(k0, N))
    # le jour visé par « demain » : le lendemain le soir, la journée qui commence après minuit (avant 4 h)
    jv = today if hNow < 4 else tomorrow
    def fen(mot, base_day=None):
        """heures (k) couvertes par une expression de moment"""
        m = mot.strip()
        if m in ('ce matin',): return [k for k in K if day(k) == today and hh(k) < 12]
        if m == 'cet après-midi': return [k for k in K if day(k) == today and 12 <= hh(k) < 18]
        if m == 'ce soir': return [k for k in K if day(k) == today and hh(k) >= 16]
        if m == 'cette nuit':
            if hNow < 6: return [k for k in K if day(k) == today and hh(k) < 7]
            return [k for k in K if (day(k) == today and hh(k) >= 21) or (day(k) == tomorrow and hh(k) < 7)]
        if m == 'ce soir et cette nuit': return [k for k in K if (day(k) == today and hh(k) >= 16) or (day(k) == tomorrow and hh(k) < 7)]
        mm = re.match(r'dans la nuit de (\w+) à (\w+)$', m)
        if mm: return [k for k in K if (hk[k][2] == mm.group(1) and hh(k) >= 21) or (hk[k][2] == mm.group(2) and hh(k) < 7)]
        mm = re.match(r'(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (matin|après-midi|soir)$', m)
        if mm: q = mm.group(2); return [k for k in K if hk[k][2] == mm.group(1) and ((q == 'matin' and 5 <= hh(k) < 12) or (q == 'après-midi' and 12 <= hh(k) < 18) or (q == 'soir' and hh(k) >= 18))]
        mm = re.match(r'demain (matin|après-midi|soir)$', m)
        if mm:
            d = jv; q = mm.group(1); return [k for k in K if day(k) == d and ((q == 'matin' and 5 <= hh(k) < 12) or (q == 'après-midi' and 12 <= hh(k) < 18) or (q == 'soir' and hh(k) >= 18))]
        mm = re.match(r'(?:(demain|cette nuit) )?vers (\d+) h$|^vers minuit$', m)
        if mm:
            if m == 'vers minuit': return [k for k in K if hh(k) == 0][:1]
            h = int(mm.group(2)); pre = mm.group(1)
            c = [k for k in K if hh(k) == h and k - k0 <= 13]
            if pre == 'demain': c = [k for k in c if day(k) == jv]
            elif pre == 'cette nuit': c = [k for k in c if day(k) != today or hNow < 6]
            else: c = [k for k in c if day(k) == today or (hNow < 4 and day(k) == today)]
            return c[:1]
        return None
    vus[re.sub(r'\d+', 'N', ph)[:60]] += 1
    phm = norm(o['phm']); radar_now = bool(re.match(r'^(Pluie et neige mêlées( \S+)?|Pluie \S+|Neige \S+),? (jusqu|sans arrêt)', phm)); radar_vient = bool(re.search(r' dans \d+ min', phm))

    # ---------- 1. début de phrase = picto de l'heure en cours ----------
    tete = next(((p, s) for p, s in TETE if re.search(p, ph)), None)
    if radar_now and not re.match(r'^(Quelques gouttes|Il pleut|Bruine|Quelques flocons|Il neige|Pluie|Neige|L’orage|Ça va souffler|La neige|Ambiance|Pluie verglaçante)', ph):
        err('phrase ≠ pluie dans l’heure', f"encart « {phm[:45]} » mais la phrase commence par « {ph.split(',')[0]} »")
    if radar_now and (re.search(r'(mais sec|Sec pour l’instant)', ph.split(', ')[0]) or re.search(r'jusqu’au soir$', ph)) and 'pluie jusqu’au soir' not in ph and 'neige jusqu’au soir' not in ph:
        err('phrase ≠ pluie dans l’heure', f"« sec » alors que l’encart dit « {phm[:45]} »")
    if radar_now and re.match(r'^(La neige|La pluie) arrive (?!dans)', ph): err('phrase ≠ pluie dans l’heure', f"« {ph.split(',')[0]} » alors que l’encart dit « {phm[:45]} »")
    if radar_vient and re.match(r'^(Quelques gouttes|Il pleut|Quelques flocons) pour l’instant', ph):
        err('phrase ≠ pluie dans l’heure', f"pluie « pour l’instant » alors que l’encart dit « {phm[:45]} »")
    if tete and not radar_now and not ph.startswith(('Quelques gouttes cette nuit', 'De la pluie cette nuit', 'Quelques flocons cette nuit')) and not re.match(r'^\d+ % de risque', ph):
        if ic(k0) not in tete[1] and not (tete[0].startswith('^Brouillard') and 'ce matin' in ph):
            err('début ≠ picto actuel', f"« {re.sub(r'[\\^]', '', tete[0]).split('|')[0]} » mais picto de l’heure en cours « {ic(k0)} » (libellé « {o['cl']} »)")
    if aff(k0) and ic(k0) in PLUIE_I | NEIGE_I and not re.match(r'^(Quelques gouttes|Il pleut|Bruine|Quelques flocons|Il neige|Pluie et neige|Pluie verglaçante|L’orage|Ciel d’orage|Ça va souffler|La neige|La pluie arrive dans|Ambiance)', ph):
        err('pluie maintenant non dite', f"picto {ic(k0)}, {H[0]['p']} mm à l’heure en cours ; la phrase commence par « {ph.split(',')[0]} »")
    # « sec » maintenant
    if re.search(r'^(Temps gris mais sec|Nuit grise mais sèche|Sec pour l’instant)', ph) and aff(k0):
        err('« sec » mais pluie affichée', f"heure en cours : {H[0]['p']} {'cm' if ne(k0) else 'mm'}")
    if o.get('radar') and re.search(r'^(Temps gris mais sec|Nuit grise mais sèche|Sec pour l’instant)', ph) and 'arrive dans' not in ph:
        rq = [(hh(k), H[k-k0]['pp']) for k in K[:2] if H[k-k0].get('pp') and int(norm(H[k-k0]['pp']).split()[0]) >= 50]
        if rq: err('« sec » mais risque affiché', f"risque {rq[0][1]} à {rq[0][0]} h")
    if re.match(r'^(Quelques gouttes|Il pleut|Bruine|Quelques flocons) pour l’instant', ph) and not aff(k0) and not radar_now:
        err('pluie « pour l’instant » non affichée', f"heure en cours sans pluie dans la bande (r={r(k0)})")
    if re.match(r'^Il pleut pour l’instant', ph) and r(k0) < 1: err('intensité', f"« Il pleut » mais {r(k0)} mm")
    if re.match(r'^Quelques gouttes pour l’instant', ph) and r(k0) >= 1: err('intensité', f"« Quelques gouttes » mais {r(k0)} mm à l’heure en cours")

    # ---------- 2. « vers X h » et les moments : l'événement doit y être ----------
    def premier(cond, ks):
        return next((k for k in ks if cond(k)), None)
    for m in re.finditer(r'(encore quelques gouttes possibles|quelques gouttes possibles|une averse possible|la pluie arrive|la pluie revient|la neige revient|puis de la pluie|puis de la neige|la neige arrive|La neige arrive|Ambiance orageuse|Pluie verglaçante possible|de risque de pluie|ça se calme|le soleil revient|Ça va souffler fort) ((?:demain |cette nuit )?vers (?:\d+ h|minuit)|ce matin|cet après-midi|ce soir et cette nuit|ce soir|cette nuit|dans la nuit de \w+ à \w+|demain (?:matin|après-midi|soir)|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (?:matin|après-midi|soir))', ph):
        quoi, mom = m.group(1), m.group(2); w = fen(mom)
        if w is None: err('moment non vérifiable', f"« {mom} »"); continue
        if not w: err('moment hors des heures affichées', f"« {quoi} {mom} » : aucune heure correspondante (maintenant {hNow} h)"); continue
        exact = 'vers' in mom
        if quoi == 'encore quelques gouttes possibles': quoi = 'la pluie revient'
        if quoi in ('quelques gouttes possibles', 'une averse possible', 'la pluie arrive', 'de risque de pluie', 'la pluie revient', 'la neige revient', 'puis de la pluie', 'puis de la neige'):
            if quoi.endswith('revient') or quoi.startswith('puis'):   # après la fin de l'épisode en cours
                e = next((k for k in K if not aff(k)), None); k1 = premier(aff, [k for k in K if e is not None and k > e])
            else: k1 = premier(aff, K[1:] if radar_now else K)
            if quoi in ('la pluie arrive', 'une averse possible', 'quelques gouttes possibles') and w and w[0] == k0: err('arrivée « maintenant »', f"« {quoi} {mom} » : c’est l’heure en cours")
            if quoi == 'la pluie arrive' and re.match(r'^Quelques gouttes', ph) and aff(k0): k1 = premier(lambda k: r(k) >= .2, K)
            if k1 is None: err('pluie annoncée absente', f"« {quoi} {mom} » mais aucune pluie affichée")
            elif exact and k1 != w[0]: err('heure de la pluie', f"« {quoi} {mom} » mais première pluie affichée à {hh(k1)} h ({H[k1-k0]['p']} mm)")
            elif not exact and k1 not in w and not any(aff(k) for k in w): err('moment de la pluie', f"« {quoi} {mom} » mais pluie affichée à {hh(k1)} h ({day(k1)}) et rien dans ce moment")
            elif not exact and k1 not in w: err('pluie affichée avant le moment annoncé', f"« {quoi} {mom} » mais déjà {H[k1-k0]['p']} mm à {hh(k1)} h ({day(k1)})")
        if quoi in ('la neige arrive', 'La neige arrive'):
            k1 = premier(lambda k: aff(k) and ne(k), K)
            if k1 is None: err('neige annoncée absente', f"« {quoi} {mom} » : aucune heure en cm dans la bande")
            elif (exact and k1 != w[0]) or (not exact and k1 not in w): err('heure de la neige', f"« {quoi} {mom} » mais première neige (cm) à {hh(k1)} h ({day(k1)})")
        if quoi == 'Ça va souffler fort':
            g = [S['g'][k] for k in K[:24]]; kr = K[g.index(max(g))]
            if kr not in w: err('heure des rafales', f"« {mom} » mais rafale maxi à {hh(kr)} h")
        if quoi in ('ça se calme', 'le soleil revient'):
            k1 = w[0]
            if aff(k1): err('fin de pluie', f"« {quoi} {mom} » mais encore {H[k1-k0]['p']} mm à {hh(k1)} h")
            if quoi == 'le soleil revient' and (hh(k1) >= 17 or hh(k1) < 8): err('soleil la nuit', f"« le soleil revient {mom} » : {hh(k1)} h, il fait nuit")
            if quoi == 'le soleil revient' and CATI.get(ic(k1), 4) >= 3: err('soleil annoncé, ciel couvert', f"« le soleil revient {mom} » mais picto {ic(k1)}")
    # risque (%) cité : valeur affichée dans la ligne « Risque » de la bande horaire
    for m in re.finditer(r'(\d+) % de risque de pluie', ph):
        v = int(m.group(1)); pps = [x['pp'] for x in H if x.get('pp')]
        if not any(norm(x).startswith(f'{v} %') for x in pps): err('risque absent de la bande', f"« {m.group(0)} » ; risques affichés : {sorted(set(pps))[:8]}")

    # ---------- 3. « sec » / « pas de pluie » sur une période ----------
    def secsur(ks, quoi):
        k1 = premier(aff, ks)
        if k1 is not None: err('« sec » mais pluie affichée', f"« {quoi} » mais {H[k1-k0]['p']} {'cm' if ne(k1) else 'mm'} à {hh(k1)} h ({day(k1)})")
    if 'pas de pluie en vue' in ph: secsur(K, 'pas de pluie en vue')
    if ph.endswith('puis au sec'): secsur(K[1:25], 'puis au sec')
    if re.search(r'^(La pluie|La neige) arrive dans', ph) and not (aff(k0) or ic(k0) in PLUIE_I | NEIGE_I): err('forme', 'sans « Sec pour l’instant » alors que l’heure en cours est sèche')
    if re.search(r'^Sec pour l’instant', ph) and (aff(k0) or ic(k0) in PLUIE_I | NEIGE_I): err('« sec » mais pluie affichée', f"picto de l’heure en cours {ic(k0)}")
    if re.search(r'jusqu’au soir', ph) and not re.search(r'(pluie|neige) jusqu’au soir', ph): secsur([k for k in K if day(k) == today and hh(k) <= 21], 'jusqu’au soir')
    if 'temps sec jusqu’à demain soir' in ph: secsur([k for k in K if day(k) in (today, jv) and (day(k) != jv or hh(k) <= 21)], 'temps sec jusqu’à demain soir')
    if re.search(r'demain (grand soleil|du soleil et quelques nuages|soleil et nuages, au sec|très nuageux mais sec|ciel gris mais sec)$', ph):
        secsur([k for k in K if day(k) == jv and 7 <= hh(k) <= 21], re.search(r'demain [^,]*', ph).group(0))
    if re.search(r'(aujourd’hui|cet après-midi) (grand soleil|du soleil et quelques nuages|soleil et nuages, au sec|très nuageux mais sec|ciel gris mais sec)$', ph):
        secsur([k for k in K if day(k) == today and hh(k) <= 21], re.search(r'(aujourd’hui|cet après-midi) [^,]*', ph).group(0))
    m = re.search(r'jusqu’à demain soir, quelques gouttes possibles (.*)$', ph)
    if m:
        ks = [k for k in K if day(k) in (today, jv) and (day(k) != jv or hh(k) <= 21)]
        for k in ks:
            if r(k) >= .2: err('« quelques gouttes » mais pluie', f"{H[k-k0]['p']} mm à {hh(k)} h"); break

    # ---------- 4. la journée décrite (demain / aujourd'hui) : ciel et pluie par moment ----------
    m = re.search(r', (demain|aujourd’hui|cet après-midi) (.*)$', ph)
    if m:
        dj = jv if m.group(1) == 'demain' else today; desc = m.group(2)
        kj = [k for k in K if day(k) == dj and 7 <= hh(k) <= 21] if m.group(1) == 'demain' else [k for k in K if day(k) == dj and hh(k) <= 21]
        kc = [k for k in kj if 9 <= hh(k) <= 17] or kj
        pl = [k for k in kj if aff(k)]
        for mot, part in re.findall(r'(de la pluie|de la neige|quelques averses|un passage pluvieux|quelques gouttes possibles|de risque de pluie) (le matin|l’après-midi|en soirée)', desc):
            lo, hi = {'le matin': (0, 12), 'l’après-midi': (12, 18), 'en soirée': (18, 24)}[part]
            if mot == 'de risque de pluie':   # risque de l'ensemble : la valeur citée doit être écrite dans la bande à ce moment de la journée
                v = re.search(r'(\d+) % de risque de pluie ' + part, desc); vs = [norm(H[k-k0]['pp'] or '') for k in kj if lo <= hh(k) < hi]
                if v and not any(x.startswith(v.group(1) + ' %') for x in vs): err('risque ≠ bande', f"« {v.group(0)} » ; risques affichés à ce moment : {sorted(set(x for x in vs if x))}")
                continue
            if not pl: err('pluie annoncée absente', f"« {mot} {part} » mais aucune pluie affichée {m.group(1)} entre 7 h et 21 h"); continue
            if not any(lo <= hh(k) < hi for k in pl): err('moment de la pluie', f"« {mot} {part} » mais pluie affichée à {', '.join(str(hh(k)) + ' h' for k in pl[:6])}")
            elif not (lo <= hh(pl[0]) < hi): err('pluie affichée avant le moment annoncé', f"« {mot} {part} » mais déjà {H[pl[0]-k0]['p']} mm à {hh(pl[0])} h")
            if mot == 'quelques averses' and (len(pl) > 2 or max(r(k) for k in pl) >= 1): err('intensité', f"« quelques averses » mais {len(pl)} h de pluie, maxi {max(r(k) for k in pl)} mm")
            if mot == 'de la neige' and not any(ne(k) for k in pl): err('neige annoncée absente', f"« de la neige {part} » mais aucune heure en cm")
            if mot == 'de la pluie' and pl and all(ne(k) for k in pl): err('pluie annoncée, neige affichée', f"« de la pluie » mais toutes les heures en cm")
        if 'presque toute la journée' in desc and len(pl) < .6 * len(kj): err('« presque toute la journée »', f"{len(pl)} h de pluie sur {len(kj)}")
        pl2 = [k for k in kj if r(k) >= .2]
        if re.search(r'puis ça se calme|puis des éclaircies', desc) and pl2:
            ap = [k for k in kj if k > pl2[-1]]
            if len(ap) < 3: err('« puis ça se calme »', f"pluie jusqu’à {hh(pl2[-1])} h, il reste {len(ap)} h")   # après : 0,1 mm au plus par heure (« ça se calme », pas « sec »)
            if 'éclaircies' in desc and ap and min(CATI.get(ic(k), 4) for k in ap) >= 3: err('éclaircies annoncées absentes', f"pictos après la pluie : {sorted(set(ic(k) for k in ap))}")
        # ciel annoncé (catégorie) : comparé aux pictos de 9 h à 17 h
        CIELW = [('grand soleil', 0), ('du soleil et quelques nuages', 1), ('soleil et nuages', 2), ('du soleil', 0), ('très nuageux', 3), ('un ciel très nuageux', 3), ('ciel gris', 4), ('un ciel gris', 4)]
        cats = [CATI[ic(k)] for k in kc if ic(k) in CATI]
        for mot, cv in CIELW:
            if re.search(r'(^|, |puis |demain |aujourd’hui )' + re.escape(mot) + r'( |,|$)', desc) and cats:
                c = Counter(cats); maj = c.most_common(1)[0][0]
                if not (min(cats) <= cv <= max(cats)): err('ciel annoncé ≠ pictos', f"« {mot} » mais pictos 9–17 h : {dict(Counter(ic(k) for k in kc))}")
                break
    # ---------- 5. aujourd'hui en journée : « ça se couvre », « des éclaircies »… ----------
    m = re.search(r'pour l’instant, (grand soleil|quelques passages nuageux|des éclaircies|quelques éclaircies|un ciel gris|ça se couvre) (cet après-midi|en fin de journée)', ph)
    if m:
        lo = max(hNow + 2, 12); ks = [k for k in K if day(k) == today and lo <= hh(k) <= 17] or [k0]
        cats = [CATI.get(ic(k)) for k in ks]; mot = m.group(1); c0 = CATI.get(ic(k0))
        exp = {'grand soleil': {0}, 'quelques passages nuageux': {1}, 'des éclaircies': {2}, 'quelques éclaircies': {2, 3}, 'un ciel gris': {4}, 'ça se couvre': {3, 4}}[mot]
        if not any(c in exp for c in cats): err('ciel annoncé ≠ pictos', f"« {mot} {m.group(2)} » mais pictos {[ic(k) for k in ks]}")
        if mot == 'ça se couvre' and c0 is not None and all((c or 0) <= c0 for c in cats): err('« ça se couvre » sans changement', f"maintenant {ic(k0)}, ensuite {[ic(k) for k in ks]}")
        if m.group(2) == 'cet après-midi' and hNow >= 12: err('moment', f"« cet après-midi » à {hNow} h")

    # ---------- 6. rafales, neige en cm, nuit glaciale ----------
    m = re.search(r'rafales jusqu’à (\d+) km/h', ph)
    if m:
        g = max(S['g'][k] for k in K[:24])
        if int(m.group(1)) != g: err('rafales', f"« {m.group(0)} » mais rafale maxi affichée sur 24 h : {g}")
    else:
        g = max(S['g'][k] for k in K[:24])
        if g >= 70 and not re.search(r'neige|Neige|orag|verglaçante|flocons', ph): err('vent fort non dit', f"rafales jusqu’à {g} km/h dans les 24 h affichées, phrase muette")
    # pic des 48 h ajouté quand le bandeau de vent est affiché (« rafales jusqu’à 79 km/h, jusqu’à 95 km/h demain après-midi ») : maximum des 48 h, à ce moment, plus fort que la rafale des 24 h
    m2 = re.search(r'rafales jusqu’à (\d+) km/h, jusqu’à (\d+) km/h (.+)$', ph)
    if m2:
        g48 = [S['g'][k] for k in K[:48]]; v = int(m2.group(2)); kp = K[g48.index(max(g48))]; w = fen(m2.group(3))
        if v != max(g48): err('rafales 48 h', f"« jusqu’à {v} km/h » mais rafale maxi sur 48 h : {max(g48)}")
        if v < int(m2.group(1)) + 5: err('rafales 48 h', f"pic des 48 h ({v}) pas 5 km/h au-dessus de la rafale citée ({m2.group(1)})")
        if w is None: err('moment non vérifiable', f"« {m2.group(3)} »")
        elif kp not in w: err('heure des rafales 48 h', f"« {m2.group(3)} » mais rafale maxi des 48 h à {hh(kp)} h ({day(kp)})")
    ksn = [k for k in K[:24] if r(k) >= .2 and ne(k)]
    if ksn and not re.search(r'neige|Neige|flocons|Ça va souffler|orag|verglaçante', ph) and re.search(r'pluie|averse|gouttes|pluvieux', ph):
        err('neige affichée, phrase « pluie »', f"{', '.join(H[k-k0]['p'].lstrip('n') + ' cm à ' + str(hh(k)) + ' h' for k in ksn[:3])}")
    m = re.search(r'(\d+) cm (attendus|au sol)', ph)
    if m:
        v = int(m.group(1)); k1 = premier(lambda k: aff(k) and ne(k), K)
        tot = 0.; k = k1 if k1 is not None else k0
        while k is not None and k < N and (aff(k) or (k + 1 < N and aff(k + 1))):
            if ne(k): tot += num(H[k - k0]['p'].lstrip('n')) if k - k0 < len(H) and H[k - k0]['p'] else 0
            k += 1
        if abs(tot - v) > max(1, .25 * v): err('cm de neige', f"« {m.group(0)} » mais somme des cm affichés sur l’épisode : {round(tot, 1)}")
    if 'Nuit glaciale' in ph:
        tmin = min(int(norm(x['t']).replace('°', '').replace('−', '-')) for x in H[:12])
        if tmin > -3: err('« Nuit glaciale »', f"mini affiché sur 12 h : {tmin}°")
    # ---------- 7. la ligne du dessous (vent, rafales, pluie d'ici ce soir) ----------
    dl = norm(o['dl']); md = re.search(r'Vent (\d+) km/h Rafales (\d+)', dl)
    if md and (int(md.group(1)) != S['w'][k0] or int(md.group(2)) != S['g'][k0]): err('ligne du dessous', f"« {md.group(0)} » ≠ heure en cours {S['w'][k0]}/{S['g'][k0]}")
    kt = [k for k in K if day(k) == today]; tot = sum(r(k) for k in kt); vis = [k for k in kt if aff(k)]
    if 'Sec d’ici ce soir' in dl and vis: err('« Sec d’ici ce soir » mais pluie affichée', f"{', '.join(H[k-k0]['p'] + ' mm à ' + str(hh(k)) + ' h' for k in vis[:4])}")
    if 'Sec d’ici ce soir' in dl and radar_now: err('« Sec d’ici ce soir » mais pluie dans l’heure', f"encart « {phm[:45]} »")
    if re.search(r'Pluie(?: et neige)? (< 1|\d+) mm', dl) and not vis and not (phm and not phm.startswith('Neige')): err('« Pluie » dans la ligne du dessous sans pluie affichée', f"« {re.search(r'Pluie(?: et neige)? (< 1|\d+) mm', dl).group(0)} » mais aucune heure avec de la pluie dans la bande d’ici minuit (cumul brut {round(tot, 2)} mm)")
    if 'Sec d’ici ce soir' in dl and re.search(r'(gouttes|pluie|averse|neige|flocons)[^,]*(ce soir|cet après-midi|vers \d+ h)', ph) and not re.search(r'demain vers|cette nuit vers', ph):
        mm_ = re.search(r'vers (\d+) h', ph)
        if not mm_ or any(day(k) == today and hh(k) == int(mm_.group(1)) for k in K[:13]): err('phrase ≠ ligne du dessous', f"la phrase annonce de la pluie aujourd’hui, la ligne dit « Sec d’ici ce soir »")
    if re.search(r'Pluie (< 1|\d+) mm', dl) and re.search(r'(jusqu’au soir|pas de pluie en vue)$', ph) and 'pluie jusqu’au soir' not in ph: err('phrase ≠ ligne du dessous', f"phrase « sec » mais ligne « {re.search(r'Pluie (< 1|\d+) mm', dl).group(0)} »")
    # ---------- 8. encart « pluie dans l'heure » ----------
    if phm:
        m1 = re.search(r'(?:arrive|mêlées) dans (\d+) min', ph); m2 = re.search(r'dans (\d+) min', phm)
        if m1 and m2 and m1.group(1) != m2.group(1): err('phrase ≠ pluie dans l’heure', f"« {m1.group(0)} » / encart « {m2.group(0)} »")
        if m1 and not m2: err('phrase ≠ pluie dans l’heure', f"« {m1.group(0)} » / encart « {phm[:50]} »")
        if re.search(r'^Neige', phm) and re.search(r'^(Quelques gouttes|Il pleut)', ph): err('pluie/neige', f"phrase pluie, encart « {phm[:40]} »")
        if re.search(r'^Pluie', phm) and re.search(r'^(Quelques flocons|Il neige)', ph): err('pluie/neige', f"phrase neige, encart « {phm[:40]} »")
        # pluie et neige mêlées : l'encart, la bande (heure en cours) et la phrase suivent le même type (typH)
        tE = 1 if phm.startswith('Pluie et neige mêlées') else 2 if phm.startswith('Neige') else 0
        if aff(k0) and tE != typ(k0): err('encart ≠ bande (pluie, mêlée, neige)', f"encart « {phm[:40]} », heure en cours {H[0]['p']} de type {typ(k0)} ({['pluie', 'mêlée', 'neige'][typ(k0)]})")
        if m2 and tE == 1 and re.search(r'^(Sec pour l’instant, )?(La pluie|La neige|la pluie|la neige) arrive dans', ph): err('phrase ≠ pluie dans l’heure', f"« {ph.split(',')[0]} » / encart « {phm[:50]} »")
        if m2 and tE != 1 and 'mêlées dans' in ph: err('phrase ≠ pluie dans l’heure', f"« mêlées » / encart « {phm[:50]} »")
    # ---------- 9. liste des prochains jours ----------
    if jv and re.search(r'demain', ph):
        jl = next((j for j in o['jours'] if j['j'] and str(int(jv[:2])) in j['j'].split()[1:2]), None)
        if jl:
            x = jl['x'].lower(); desc = ph.split('demain', 1)[1]
            dit_pluie = re.search(r'pluie|averse|gouttes|neige|flocons|bruine', x)
            pj = [p_ for p_ in re.split(r', | puis ', x) if re.search(r'pluie|averse|gouttes|neige|flocons|bruine', p_) and not re.search(r'neige dès|dès \d', p_)]
            if re.search(r'grand soleil|au sec|mais sec|temps sec', desc) and any(re.search(r'(le matin|l’après-midi|le soir|toute la journée|jusqu|du matin|de l’après-midi|en journée)', p_) for p_ in pj):
                err('phrase ≠ liste des jours', f"« demain {desc.strip()[:50]} » / « {jl['j']} : {jl['x'][:90]} »")
            if re.search(r'de la pluie|de la neige|quelques averses|passage pluvieux', desc) and not dit_pluie:
                err('phrase ≠ liste des jours', f"« demain {desc.strip()[:50]} » / « {jl['j']} : {jl['x'][:90]} »")
    # forme : virgule dans le début (la partie en jaune commence au mauvais endroit)
    if ph.startswith('Nuit étoilée, quelques nuages'): err('forme', 'la virgule de « Nuit étoilée, quelques nuages » coupe la phrase : « quelques nuages… » passe en jaune')
    if not re.search(r'^(Beau|Belle|Peu|Nuit|Soleil|Très|Temps|Ciel|Brouillard|Bruine|Pluie|Quelques|Il |De la|Sec|Ça|La neige|La pluie|L’orage|Ambiance|Entre|\d+ %)', ph): nonrec.append(cle)

print(len(R), 'pages vérifiées ;', len(pb), 'problèmes')
par = Counter(p[3] for p in pb)
for c, n in par.most_common(): print(f'  {n:4d}  {c}')
seen = set()
for p in pb:
    key = (p[0], p[2], p[3], p[4])
    if key in seen and not DET: continue
    seen.add(key); print(' -', p[0], p[1], '|', p[2], '|', p[3], ':', p[4])
if nonrec: print('début non reconnu :', nonrec[:10])
