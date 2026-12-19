"""Mesure du temps de chargement réel d'embelliemeteo.com (essai, ne publie rien).

Usage : python outils/mesure_vitesse.py [n_essais]
Pour chaque profil (mobile 4G lente comme Lighthouse : 150 ms, 1,6 Mbit/s, processeur ralenti 4x ; ordinateur sans bridage)
et chaque source (R2 par défaut, ?source=gh pour GitHub Pages) : n chargements à froid (cache vide), médiane de :
  - premier affichage (FCP), plus grand affichage (LCP) ;
  - « site prêt » : le site a remplacé « Embellie se charge… » et affiche du contenu (#app rempli) ;
  - octets transférés, nombre de requêtes ; puis le détail des 20 plus gros fichiers du dernier essai.
"""
import json, statistics, subprocess, sys, time

subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright

N = int(sys.argv[1]) if len(sys.argv) > 1 else 3
SITE = 'https://embelliemeteo.com/'
PROFILS = {
    'mobile 4G': dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=3,
                      user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                      reseau=dict(offline=False, latency=150, downloadThroughput=1.6e6 / 8, uploadThroughput=750e3 / 8), cpu=4),
    'ordinateur': dict(viewport={'width': 1440, 'height': 900}, is_mobile=False, has_touch=False, device_scale_factor=1,
                       user_agent=None, reseau=None, cpu=1),
}
SOURCES = {'Cloudflare R2': '', 'GitHub Pages': '?source=gh'}
PRET = """() => { const a = document.getElementById('app'); return !!a && !document.querySelector('.emb-att') && (a.innerText || '').length > 300; }"""
MESURES = """() => { const p = performance.getEntriesByType('paint').find(e => e.name === 'first-contentful-paint');
  const r = performance.getEntriesByType('resource');
  return { fcp: p ? p.startTime : null, lcp: window.__lcp || null,
    octets: r.reduce((s, e) => s + (e.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.transferSize || 0),
    requetes: r.length + 1,
    fichiers: r.map(e => ({ u: e.name, o: e.transferSize, d: Math.round(e.startTime), f: Math.round(e.responseEnd) })) }; }"""
LCP = "new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });"


def un_essai(nav, prof, url):
    o = dict(viewport=prof['viewport'], is_mobile=prof['is_mobile'], has_touch=prof['has_touch'], device_scale_factor=prof['device_scale_factor'],
             locale='fr-FR', timezone_id='Europe/Paris', geolocation={'latitude': 45.19, 'longitude': 5.72}, permissions=[])
    if prof['user_agent']: o['user_agent'] = prof['user_agent']
    ctx = nav.new_context(**o)
    ctx.add_init_script(LCP)
    pg = ctx.new_page()
    cdp = ctx.new_cdp_session(pg)
    # tailles et horaires vus par le réseau (performance.transferSize vaut 0 pour les autres domaines sans Timing-Allow-Origin)
    req, t_dep = {}, [None]
    def debut(e):
        if t_dep[0] is None: t_dep[0] = e['timestamp']
        req[e['requestId']] = {'u': e['request']['url'], 'd': e['timestamp'], 'o': 0, 'f': None}
    def fin(e):
        r = req.get(e['requestId'])
        if r: r['o'] = e.get('encodedDataLength', 0); r['f'] = e['timestamp']
    cdp.on('Network.requestWillBeSent', debut); cdp.on('Network.loadingFinished', fin)
    cdp.send('Network.enable'); cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    if prof['reseau']: cdp.send('Network.emulateNetworkConditions', prof['reseau'])
    if prof['cpu'] > 1: cdp.send('Emulation.setCPUThrottlingRate', {'rate': prof['cpu']})
    t0 = time.time()
    pg.goto(url, wait_until='commit', timeout=90000)
    try:
        pg.wait_for_function(PRET, timeout=90000, polling=100); pret = (time.time() - t0) * 1000
    except Exception:
        pret = None
    pg.wait_for_timeout(4000)   # laisse finir les chargements qui suivent (prévisions, cartes)
    m = pg.evaluate(MESURES); m['pret'] = pret
    t00 = t_dep[0] or 0
    m['fichiers'] = [{'u': r['u'], 'o': r['o'], 'd': round((r['d'] - t00) * 1000), 'f': round(((r['f'] or r['d']) - t00) * 1000)} for r in req.values()]
    m['octets'] = sum(r['o'] for r in req.values()); m['requetes'] = len(req)
    ctx.close()
    return m


def med(v):
    v = [x for x in v if x is not None]
    return statistics.median(v) if v else None


f = lambda ms: '—' if ms is None else f'{ms / 1000:.1f} s'
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    dernier = {}
    print(f'{"profil":<12} {"source":<14} {"1er affichage":>14} {"plus grand":>11} {"site prêt":>10} {"téléchargé":>11} {"requêtes":>9}')
    for np_, prof in PROFILS.items():
        for ns, q in SOURCES.items():
            R = []
            for i in range(N):
                try: R.append(un_essai(nav, prof, SITE + q))
                except Exception as e: print(f'  essai {i + 1} ({np_}, {ns}) en échec : {e}')
            if not R: continue
            dernier[(np_, ns)] = R[-1]
            print(f'{np_:<12} {ns:<14} {f(med([r["fcp"] for r in R])):>14} {f(med([r["lcp"] for r in R])):>11} {f(med([r["pret"] for r in R])):>10} '
                  f'{med([r["octets"] for r in R]) / 1e6:>9.2f} Mo {med([r["requetes"] for r in R]):>9.0f}', flush=True)
    nav.close()
for (np_, ns), r in dernier.items():
    if ns != 'Cloudflare R2': continue
    print(f'\n20 plus gros fichiers ({np_}, {ns}, dernier essai) : taille transférée, début -> fin (ms)')
    for x in sorted(r['fichiers'], key=lambda x: -(x['o'] or 0))[:20]:
        print(f'  {x["o"] / 1e3:8.0f} Ko  {x["d"]:6d} -> {x["f"]:6d}  {x["u"][:140]}')
    print('\nOrdre des premiers chargements (début -> fin, ms) :')
    for x in sorted(r['fichiers'], key=lambda x: x['d'])[:25]:
        print(f'  {x["d"]:6d} -> {x["f"]:6d}  {x["o"] / 1e3:7.0f} Ko  {x["u"][:140]}')
