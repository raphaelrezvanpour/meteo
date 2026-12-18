"""Boucle du radar (radar.yml, toutes les ~5 min) : faut-il relancer la collecte des prévisions (historique.yml -> collecte-parallele.yml) ? (18/12)

Pourquoi : GitHub ne lance presque jamais les tâches programmées du dépôt ; c'est la boucle du radar qui relance la collecte. Jusqu'ici elle ne le faisait
que pour un nouveau run AROME (ou des prévisions de plus de 2 h 30) : le 18/12, la collecte de 15 h 48 UTC a pris AROME 12 UTC mais IFS 00 UTC, et
GFS, ICON-CH2 de 06 UTC ; les runs 12 UTC des modèles mondiaux, complets vers 16 h 30 - 17 h 15 UTC, n'arrivaient qu'à la collecte suivante (~18 h 45).
Raph : « quand on sort la mise à jour, on sort avec tous les modèles actualisés ».

Règle :
  1. une collecte en cours (ou en attente) : rien ;
  2. runs utilisés par la dernière collecte publiée : ligne « parties : » du journal de donnees-essai (journal.txt), écrite par parallele.melange ;
  3. runs disponibles maintenant : sondes.py (mêmes recherches que la collecte : dernier run COMPLET) pour ARPEGE, ICON-EU, GFS, IFS, ICON-CH2 ;
     AROME : même règle que l'ancien NOUVEAU de radar.yml (sondes.arome_nouveau) ;
  4. « nouveaux » = modèles importants dont un run plus récent que celui utilisé est complet. Une partie REPRISE au dernier passage (modèle en panne
     ou trop lent) ne relance pas à elle seule avant REPRISE_MIN min (sinon : relance toutes les 30 min tant que le fournisseur est en panne) ;
     une partie ABSENTE ne relance jamais (la règle des 2 h 30 suffit) ;
  5. regroupement : s'il y a du nouveau mais qu'un autre modèle important est attendu dans les ATTENTE min (heures typiques mesurées, sondes.DELAI),
     on l'attend, sans jamais retarder de plus de ATTENTE_MAX min l'arrivée du premier nouveau ;
  6. jamais deux départs à moins de DELAI_MIN min (une collecte dure ~20 min : pas de boucle) ;
  7. sans rien de nouveau : relance si les prévisions ont plus de VIEUX_MIN min (règle d'avant, 2 h 30).

Usage : python3 outils/relance_collecte.py [journal.txt previsions.json]
  sans fichiers : lus dans la branche donnees-essai par l'API GitHub (GH_TOKEN facultatif sur un dépôt public).
  Sortie : explications dans le journal, puis relance=1|0 et raison=… dans GITHUB_OUTPUT. Le script ne lance rien lui-même (l'étape de radar.yml le fait).
  Réglages (variables d'environnement, minutes) : ATTENTE (20), ATTENTE_MAX (30), DELAI_MIN (30), REPRISE_MIN (90), VIEUX_MIN (150).
  MAINTENANT=2026-12-18T15:20:00Z : essai à une autre heure (sondes comprises)."""
import datetime as dt, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import requests
import sondes
UTC = dt.timezone.utc
log = lambda *a: print(*a, flush=True)
REPO = os.environ.get('GITHUB_REPOSITORY', 'raphaelrezvanpour/meteo'); TOK = os.environ.get('GH_TOKEN', '')
ATTENTE, ATTENTE_MAX, DELAI_MIN, REPRISE_MIN, VIEUX_MIN = (float(os.environ.get(k, d)) for k, d in (('ATTENTE', 20), ('ATTENTE_MAX', 30), ('DELAI_MIN', 30), ('REPRISE_MIN', 90), ('VIEUX_MIN', 150)))
IMPORTANTS = ('arome', 'arpege', 'icon', 'gfs', 'ifs', 'ch2')
NOMS = dict(arome='AROME', arpege='ARPEGE', icon='ICON-EU', gfs='GFS', ifs='IFS', ch2='ICON-CH2')
hh = lambda t: t.strftime('%d/%m %H:%M') if t else '—'
rr = lambda t: t.strftime('%d/%m %H UTC') if t else '—'

def api(chemin, **params):
    h = {'Accept': 'application/vnd.github+json', **({'Authorization': f'Bearer {TOK}'} if TOK else {})}
    return requests.get(f'https://api.github.com/repos/{REPO}/{chemin}', params=params, headers=h, timeout=20)
def brut(f, ref='donnees-essai'):
    h = {'Accept': 'application/vnd.github.raw', **({'Authorization': f'Bearer {TOK}'} if TOK else {})}
    r = requests.get(f'https://api.github.com/repos/{REPO}/contents/{f}', params={'ref': ref}, headers=h, timeout=30); r.raise_for_status(); return r.text

def date(s):
    """Run d'une partie tel que l'écrit parallele.melange : 2026-12-18T12:00:00Z(-51h) ou 2026121812(+…) ; None si illisible ou '-'."""
    s = s.strip()
    m = re.match(r'(\d{4})-(\d\d)-(\d\d)T(\d\d)', s) or re.match(r'(\d{4})(\d\d)(\d\d)(\d\d)', s)
    return dt.datetime(*map(int, m.groups()), tzinfo=UTC) if m else None
def utilises(journal):
    """{modèle: (run, origine)} d'après la ligne « parties : » (la dernière du journal) ; GFS = premier run de la partie noaa (gfs+gefs+gsp)."""
    L = [l for l in journal.splitlines() if l.startswith('parties : ')]
    if not L: return {}
    U = {}
    for nom, src, run in re.findall(r'(\w+) \d+ s \((\w+), run ([^,)]+)', L[-1]):
        d = date(run.split('+')[0])
        U['gfs' if nom == 'noaa' else nom] = (d, src)
    return U

def decision(journal, prev, now, collectes):
    """Renvoie (relance: bool, raison: str). collectes : [(statut, créée le)] des dernières collectes, la plus récente d'abord."""
    en_cours = [c for c in collectes if c[0] not in ('completed',)]
    if en_cours: return False, f'collecte déjà {en_cours[0][0]} (lancée {hh(en_cours[0][1])} UTC)'
    derniere = collectes[0][1] if collectes else None
    U = utilises(journal)
    if not U and prev.get('run'): U['arome'] = (date(prev['run']), 'calcul')
    try: pub = dt.datetime.fromisoformat(prev['collecte'].replace('Z', '+00:00'))
    except Exception: pub = None
    # on ne sonde un fournisseur que si un run plus récent que celui utilisé PEUT déjà être complet (heure typique - 45 min) : pas de requêtes inutiles
    # toutes les 5 min (MétéoSuisse demande de limiter l'usage de son infrastructure au nécessaire)
    def possible(m):
        u = U.get(m, (None,))[0]
        if u is None: return False
        r = u + dt.timedelta(hours=sondes.CYCLE[m]); return now >= r + dt.timedelta(hours=sondes.delai(m, r)) - dt.timedelta(minutes=45)
    A = [m for m in ('arpege', 'icon', 'gfs', 'ifs', 'ch2') if possible(m)]
    D = sondes.toutes(now, A) if A else {}
    D['arome'] = sondes.arome_nouveau(U['arome'][0], now) if possible('arome') else None
    for m in IMPORTANTS:
        if m not in D or (m == 'arome' and not possible('arome')): D.setdefault(m, U.get(m, (None,))[0] if U.get(m) else None)
    nouveaux, notes = [], []
    for m in IMPORTANTS:
        u, src = U.get(m, (None, None)); d = D.get(m)
        neuf = bool(u and d and d > u)
        if neuf and src == 'repris' and derniere and (now - derniere).total_seconds() < REPRISE_MIN * 60:
            notes.append(f'{NOMS[m]} : partie reprise (en panne ou trop lente) au dernier passage, pas de relance pour lui seul avant {REPRISE_MIN:.0f} min'); neuf = False
        if neuf: nouveaux.append(m)
        vu = '' if (m in A or (m == 'arome' and possible('arome'))) else ' (pas sondé : le run suivant ne peut pas encore être complet)'
        log(f"  {NOMS[m]:9s} utilisé {rr(u)} ({src or 'absent'}) | disponible {rr(d) if m != 'arome' else (rr(d) if d else 'rien de plus récent')}{vu}{'  <- NOUVEAU' if neuf else ''}")
    for n in notes: log('  ' + n)
    age = (now - pub).total_seconds() / 60 if pub else 1e9
    if derniere and (now - derniere).total_seconds() < DELAI_MIN * 60:
        return False, f"dernière collecte lancée il y a {(now - derniere).total_seconds() / 60:.0f} min (< {DELAI_MIN:.0f} min)" + (f" ; nouveaux en attente : {', '.join(NOMS[m] for m in nouveaux)}" if nouveaux else '')
    if not nouveaux:
        if age > VIEUX_MIN: return True, f'prévisions de {age:.0f} min (> {VIEUX_MIN:.0f} min), rien de nouveau'
        return False, f'rien de nouveau (prévisions de {age:.0f} min)'
    # regroupement : un autre modèle important attendu bientôt ?
    def arrivee(m, r): return r + dt.timedelta(hours=sondes.delai(m, r))
    premier = min(min(now, arrivee(m, D[m])) for m in nouveaux)
    attendus = []
    for m in IMPORTANTS:
        if m in nouveaux or not U.get(m) or not U[m][0]: continue
        c = sondes.CYCLE[m]; r = U[m][0] + dt.timedelta(hours=c)
        while r <= now:
            t = arrivee(m, r)
            if (D.get(m) is None or D[m] < r) and now - dt.timedelta(minutes=10) <= t <= now + dt.timedelta(minutes=ATTENTE): attendus.append((m, r, t)); break
            r += dt.timedelta(hours=c)
    nv = ', '.join(f'{NOMS[m]} {rr(D[m])}' for m in nouveaux)
    if attendus and (now - premier).total_seconds() < ATTENTE_MAX * 60:
        return False, f"nouveau : {nv} ; on attend {', '.join(f'{NOMS[m]} {rr(r)} (vers {t:%H:%M} UTC)' for m, r, t in attendus)} pour tout sortir ensemble (au plus {ATTENTE_MAX:.0f} min)"
    return True, f'nouveau : {nv}' + (f" (attente de {', '.join(NOMS[m] for m, _, _ in attendus)} arrêtée : {ATTENTE_MAX:.0f} min)" if attendus else '')

def collectes():
    try:
        r = api('actions/workflows/historique.yml/runs', per_page=5); r.raise_for_status()
        return [(x['status'], dt.datetime.fromisoformat(x['created_at'].replace('Z', '+00:00'))) for x in r.json().get('workflow_runs', [])]
    except Exception as e: log('liste des collectes illisible :', repr(e)[:150]); return []

if __name__ == '__main__':
    t0 = time.time(); m = os.environ.get('MAINTENANT'); now = dt.datetime.fromisoformat(m.replace('Z', '+00:00')) if m else dt.datetime.now(UTC)
    a = sys.argv[1:]
    try:
        journal = open(a[0], errors='replace').read() if a else brut('journal.txt')
        prev = json.load(open(a[1])) if len(a) > 1 else json.loads(brut('previsions.json'))
        prev = {k: prev.get(k) for k in ('run', 'collecte')}
    except Exception as e: log('donnees-essai illisible :', repr(e)[:150]); journal, prev = '', {}
    C = collectes()
    log(f'relance de la collecte ({now:%d/%m %H:%M} UTC) ; dernière collecte lancée {hh(C[0][1]) if C else "?"} ({C[0][0] if C else "?"}), prévisions du {prev.get("collecte") or "?"}')
    try: ok, raison = decision(journal, prev, now, C)
    except Exception as e: ok, raison = False, f'décision impossible : {e!r}'[:200]
    log(('RELANCE : ' if ok else 'pas de relance : ') + raison + f' ({time.time() - t0:.0f} s)')
    f = os.environ.get('GITHUB_OUTPUT')
    if f:
        with open(f, 'a') as o: o.write(f"relance={'1' if ok else '0'}\nraison={raison.replace(chr(10), ' ')}\n")
