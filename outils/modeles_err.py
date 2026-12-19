"""Page Modèles : pile de l'erreur JS et contexte dans le fichier servi (essai, ne publie rien)."""
import subprocess, sys, re, urllib.request
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = nav.new_context(viewport={'width': 1300, 'height': 850}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []; U = set()
    pg.on('pageerror', lambda e: E.append(e)); pg.on('response', lambda r: U.add(r.url) if 'modeles' in r.url and r.url.split('?')[0].endswith('.js') else None)
    pg.goto('https://embelliemeteo.com/modeles?source=r2', timeout=90000); pg.wait_for_timeout(12000)
    for b in pg.get_by_role('button', name='Tout refuser').all(): b.click()
    pg.get_by_role('button', name='GFS', exact=True).click(); pg.wait_for_timeout(8000)
    print('erreurs avant Neige à venir :', len(E))
    pg.get_by_role('button', name='Neige à venir').first.click(); pg.wait_for_timeout(8000)
    print('fichiers', U)
    for e in E[:3]: print('ERR', e.message, '\nPILE', (e.stack or '')[:1500])
    for u in U:
        t = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'x'})).read().decode()
        for m in list(re.finditer(r'\bNn\b', t))[:6]: print('CTX', u[-40:], m.start(), repr(t[max(0, m.start() - 220):m.start() + 120]))
        L = t.split('\n'); print('lignes', len(L))
        for e in E[:1]:
            for lc in re.findall(r':(\d+):(\d+)\)?', e.stack or '')[:3]:
                l, c = int(lc[0]), int(lc[1])
                if l <= len(L): print('POS', l, c, repr(L[l - 1][max(0, c - 300):c + 150]))
    nav.close()
