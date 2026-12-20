"""Carte Température d'ARPEGE : avant (rendu et page d'avant le 19/12 20 h) / après (actuels), captures en base64 (ne publie rien)."""
import subprocess, sys, os, base64, glob
O = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(O)
H = [0, 1, 2, 3, 4, 5, 6, 7, 8]
open(f'{O}/cartes_modeles_src_arpeget.py', 'w').write(open(f'{O}/cartes_modeles_src_arpege.py').read() + f"\n_e0 = echeances\ndef echeances(*a, **k): return [h for h in _e0(*a, **k) if h in {H}]\n")
subprocess.run([sys.executable, f'{O}/cartes_modeles_multi.py', 'arpeget', '--sortie', 'champs'], check=True, capture_output=True)
for v, s in (('A', 'rendu_old.py'), ('B', 'rendu_new.py')):
    r = subprocess.run([sys.executable, f'{O}/{s}', 'champs', f'pub{v}'], capture_output=True, text=True); print(v, r.returncode, r.stderr[-600:])
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
def out(nom, b):
    s = base64.b64encode(b).decode()
    for k in range(0, len(s), 3000): print(f'CAP {nom} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
def sert(d):
    def f(route):
        n = route.request.url.split('?')[0].rsplit('/', 1)[-1]; p = os.path.join(d, n)
        if os.path.exists(p): route.fulfill(path=p)
        else: route.fulfill(status=404, body='')
    return f
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for v in 'AB':
        ctx = nav.new_context(viewport={'width': 1440, 'height': 900}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []
        pg.on('pageerror', lambda e: E.append(str(e)[:200]))
        pg.route('**/d/modeles/arpege/**', sert(os.path.abspath(f'pub{v}')))
        if v == 'A':
            pg.route('**/pages/modeles.js*', lambda r: r.fulfill(path=f'{O}/modeles_old.js', content_type='text/javascript'))
            pg.route('**/carte.js*', lambda r: r.fulfill(path=f'{O}/carte_old.js', content_type='text/javascript'))
        pg.goto('https://embelliemeteo.com/modeles?source=r2', timeout=90000); pg.wait_for_timeout(12000)
        for b in pg.get_by_role('button', name='Tout refuser').all():
            try: b.click(timeout=3000)
            except Exception: pass
        try:
            pg.get_by_role('button', name='ARPEGE', exact=True).first.click(timeout=15000); pg.wait_for_timeout(6000)
            pg.get_by_role('button', name='Température', exact=True).first.click(timeout=15000); pg.wait_for_timeout(9000)
            out(f'{v}_france', pg.screenshot(type='jpeg', quality=85, clip={'x': 340, 'y': 72, 'width': 1100, 'height': 790}))
            z = pg.get_by_role('button', name='Zoomer')
            for i in range(2): z.first.click(); pg.wait_for_timeout(1500)
            box = pg.locator('canvas').first.bounding_box(); print('canvas', box)
            pg.wait_for_timeout(5000); out(f'{v}_zoom', pg.screenshot(type='jpeg', quality=85, clip={'x': 340, 'y': 72, 'width': 1100, 'height': 790}))
        except Exception as e: print(v, 'clic', e)
        print(v, 'erreurs', E[:4]); ctx.close()
    nav.close()
