"""Vérifie que chaque chiffre et chaque mot des textes de la fenêtre Scénarios correspond au tableau affiché (sortie de audit.js)."""
import json, re, sys
R = json.load(open(sys.argv[1])); pb = []
num = lambda s: float(s.replace('\u202f', '').replace('\xa0', '').replace(',', '.').replace('−', '-'))
def mm(s):
    s = (s or '').strip()
    if s.startswith('sec'): return 0.
    m = re.match(r'([\d,]+)', s); return num(m.group(1)) if m else None
def deg(s): m = re.match(r'([−-]?\d+)', (s or '').strip()); return num(m.group(1)) if m else None
for o in R:
    cle = f"{o['lieu']} {o['jour']}"; err = lambda t: pb.append(f'{cle} : {t}')
    rows = o['rows']; nous = next((r for r in rows if r['n'] == 'Notre prévision'), None)
    mods = [r for r in rows if r['n'] not in ('Notre prévision',) and not r['n'].startswith('Ensemble')]
    ens = next((r for r in rows if r['n'].startswith('Ensemble')), None)
    if not nous or not mods: continue
    rn, rm = mm(nous['p']), [mm(r['p']) for r in mods]; ph = o['ph'].replace('\u202f', ' ').replace('\xa0', ' ')
    # 1. ligne « Notre prévision » du haut = ligne du tableau
    m = re.search(r'Notre prévision : ([\d,]+) mm', o['np'].replace('\xa0', ' ').replace('\u202f', ' '))
    if m and abs(num(m.group(1)) - rn) > .05 and not ('neige' in o['np'] or 'flocons' in o['np']): err(f"haut « {m.group(1)} mm » ≠ tableau {nous['p']}")
    if 'temps sec' in o['np'] and rn >= .3: err(f"haut « temps sec » mais tableau {nous['p']}")
    if "d’eau en tout" in o['np']:
        m2 = re.search(r'\(([\d,]+) mm d’eau en tout\)', o['np'].replace('\xa0', ' ').replace('\u202f', ' '))
        if m2 and abs(num(m2.group(1)) - rn) > .05: err(f"haut « {m2.group(0)} » ≠ tableau {rn}")
    m = re.search(r'([−-]?\d+)° → ([−-]?\d+)°', o['np'])
    if m and (num(m.group(1)) != deg(nous['v'][0]) or num(m.group(2)) != deg(nous['v'][1])): err(f"haut {m.group(0)} ≠ tableau {nous['v']}")
    # 2. fourchettes citées dans la phrase : bornes = valeurs de lignes du tableau
    for a, b in re.findall(r'\(([\d,]+) à ([\d,]+) mm\)', ph):
        A, B = num(a), num(b); vals = [x for x in rm if x is not None]
        if not any(abs(A - x) < .06 for x in vals) or not any(abs(B - x) < .06 for x in vals): err(f"phrase « {a} à {b} mm » : pas des valeurs du tableau {rm}")
    for a in re.findall(r'\(([\d,]+) mm\)', ph):
        pass
    # 3. « Les N modèles voient … » : tous au-dessus du seuil
    m = re.search(r'Les (deux|trois|quatre|cinq|\d+) modèles voient (la pluie|de la pluie|des précipitations|les précipitations)', ph)
    if m:
        n = {'deux': 2, 'trois': 3, 'quatre': 4, 'cinq': 5}.get(m.group(1), None) or int(m.group(1))   # cinq : ICON-CH2 en plus (J+2 à J+4, moitié est)
        if n != len(mods): err(f"« {m.group(0)} » mais {len(mods)} modèles dans le tableau")
        if any((x or 0) < .3 for x in rm) and 'moments' not in ph and not re.search(r'voient (la pluie|les précipitations) (la nuit|le matin|l’après-midi|le soir)', ph): err(f"« {m.group(0)} » mais pluies {rm}")
    if re.search(r'modèles voient un temps sec', ph) and any((x or 0) >= .3 for x in rm): err(f"« temps sec » mais pluies {rm}")
    # 4. position de notre chiffre (jour que les modèles ne couvrent pas en entier : comparaison sur leurs heures, pas vérifiable ici)
    if 'ne couvrent que' in ph:
        m = re.search(r'sur toute la journée, ([\d,]+) mm', ph.replace('\xa0', ' '))
        if m and abs(num(m.group(1)) - rn) > .05: err(f"« sur toute la journée {m.group(1)} mm » ≠ tableau {rn}")
        rm_ok = False
    else: rm_ok = True
    if rm_ok and 'entre les modèles et lui' in ph and ens:
        md = sorted(rm); mi = md[len(md)//2] if len(md) % 2 else (md[len(md)//2-1] + md[len(md)//2]) / 2; e = mm(ens['p'])
        if not (min(mi, e) - .2 <= rn <= max(mi, e) + .2): err(f"« entre les modèles et lui » : {rn} hors de {mi}–{e}")
    elif rm_ok and 'entre les modèles' in ph and not (min(rm) - .05 <= rn <= max(rm) + .05): err(f"« entre les modèles » : {rn} hors de {min(rm)}–{max(rm)}")
    if rm_ok and 'moins que chacun' in ph and not rn < min(rm) - 1e-9: err(f"« moins que chacun » : {rn} vs {rm}")
    if rm_ok and 'plus que chacun' in ph and not rn > max(rm): err(f"« plus que chacun » : {rn} vs {rm}")
    m = re.search(r'Notre prévision : ([\d,]+) mm', ph)
    if m and abs(num(m.group(1)) - rn) > .05: err(f"phrase « Notre prévision : {m.group(1)} mm » ≠ tableau {rn}")
    m = re.search(r'arrive à ([\d,]+) mm', ph)
    if m and abs(num(m.group(1)) - rn) > .05: err(f"phrase « arrive à {m.group(1)} mm » ≠ tableau {rn}")
    m = re.search(r'GEFS.*?donne ([\d,]+) mm', ph)
    if m and ens and abs(num(m.group(1)) - mm(ens['p'])) > .05: err(f"phrase GEFS {m.group(1)} ≠ tableau {ens['p']}")
    # 5. écart de température cité
    m = re.search(r'Écart de (\d+)° sur le (maxi|mini)', ph)
    if m:
        i = 1 if m.group(2) == 'maxi' else 0; v = [deg(r['v'][i]) for r in mods]
        if int(m.group(1)) != max(v) - min(v): err(f"« {m.group(0)} » mais {m.group(2)} {v}")
    # 6. sous-titre (fiabilité) : fourchette de pluie
    for a, b in re.findall(r'\(([\d,]+) à ([\d,]+) mm\)', o['sous'].replace('\xa0', ' ')):
        A, B = num(a), num(b)
        if abs(A - min(rm)) > .15 or abs(B - max(rm)) > .15: err(f"sous-titre « {a} à {b} mm » vs modèles du tableau {rm}")
    # 7. lignes en plus
    for l in o['li']:
        m = re.search(r'mini de ([−-]?\d+) à ([−-]?\d+)°', l)
        if m:
            v = [deg(r['v'][0]) for r in mods]
            if num(m.group(1)) != min(v) or num(m.group(2)) != max(v): err(f"« {l} » vs minis {v}")
        m = re.search(r'voient (plus|moins) de pluie : (?:([\d,]+) à )?([\d,]+) mm', l.replace('\xa0', ' '))
        if m:
            lo = num(m.group(2) or m.group(3))
            if m.group(1) == 'plus' and lo <= rn: err(f"« {l} » mais notre prévision {rn}")
    # 8. « surtout le … »
    m = re.search(r'surtout (la nuit|le matin|l’après-midi|le soir)', o['np'])
    if m and nous['mo']:
        idx = ['la nuit', 'le matin', 'l’après-midi', 'le soir'].index(m.group(1)); v = [mm(x) or 0 for x in nous['mo']]
        if v[idx] < max(v): err(f"« {m.group(0)} » mais moments {v}")
    # 9. neige par modèle (depuis le 18/12) : cm de la colonne Pluie (ligne lavande) ; la phrase et le sous-titre citent ces modèles et ce chiffre
    cmr = {}
    for r in mods:
        mc = re.search(r'\n\s*(\d+)\s*cm', (r['p'] or '').replace('\xa0', ' '))
        if mc: cmr[r['n']] = int(mc.group(1))
    sous = o['sous'].replace('\xa0', ' ')
    for txt, ou in ((ph, 'phrase'), (sous, 'sous-titre')):
        for qui, n_ in re.findall(r'(?:^|[.:] )([A-Z][\w-]*(?:(?:, | et )[A-Z][\w-]*)*) voi(?:t|ent) de la neige[^(]*\((?:jusqu’à )?(\d+) cm\)', txt):
            L = re.split(r', | et ', qui)
            if sorted(L) != sorted(cmr): err(f"{ou} : « {qui} voi(en)t de la neige » mais neige au tableau pour {sorted(cmr)}")
            if cmr and int(n_) != max(cmr.values()): err(f"{ou} : « {n_} cm » mais tableau {cmr}")
        m = re.search(r'neige(?: [^()]*?)? (?:pour|selon) ([A-Z][\w-]*(?:(?:, | et )[A-Z][\w-]*)*) \((?:jusqu’à )?(\d+) cm\)', txt)
        if m and ou == 'sous-titre':
            L = re.split(r', | et ', m.group(1))
            if sorted(L) != sorted(cmr): err(f"sous-titre : neige pour {L} mais tableau {sorted(cmr)}")
            if cmr and int(m.group(2)) != max(cmr.values()): err(f"sous-titre : « {m.group(2)} cm » mais tableau {cmr}")
    if 'Les ' in ph and re.search(r'modèles voient la pluie', ph) and cmr: err(f"« voient la pluie » alors que {sorted(cmr)} voient de la neige")
print(len(R), 'fenêtres vérifiées ;', len(pb), 'problèmes')
for x in pb: print(' -', x)
