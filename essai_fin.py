"""Essai jetable final : code fusionné, passage normal puis avec une limite de téléchargement trop courte (10 s)."""
import sys, json, os, time
sys.path.insert(0, 'outils'); import neige_monde as NM
log = lambda *a: print(*a, flush=True)
ST = json.load(open('stations3d.json'))
for nom, lim in (('normal', 180), ('limite10s', 10)):
    os.makedirs(f'tmp_{nom}', exist_ok=True); t = time.time(); NM._LIMITE[0] = time.time() + lim
    try: o = NM.soleil_montagne(f'tmp_{nom}', 'cache', log, ST)
    finally: NM._LIMITE[0] = None
    log(f'==== {nom} : {round(time.time() - t)} s ;', 'jours gardés', [j['jour'] for j in o['jours']] if o else None)
