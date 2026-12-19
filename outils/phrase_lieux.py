"""Phrase du haut sur des lieux de montagne : avant / après (app.js remplacé par outils/app_test.js) (ne publie rien)."""
import subprocess, sys, os
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app_test.js')
L = ['saint-pancrasse', 'saint-pierre-de-chartreuse', 'chamrousse', 'grenoble', 'annecy', 'la-clusaz', 'briancon', 'val-d-isere', 'gap', 'besse-et-saint-anastaise', 'le-puy-en-velay', 'font-romeu-odeillo-via', 'chamonix-mont-blanc', 'lans-en-vercors']
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    R = {}
    for ver in ['avant', 'apres']:
        ctx = nav.new_context(locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page()
        if ver == 'apres': pg.route('**/app.js*', lambda r: r.fulfill(path=F, content_type='text/javascript'))
        for l in L:
            try:
                pg.goto(f'https://embelliemeteo.com/meteo/{l}?source=r2', timeout=90000); pg.wait_for_selector('.vm-h1', timeout=40000); pg.wait_for_timeout(5000)
                R[(ver, l)] = pg.locator('.vm-h1').first.inner_text().replace('\n', ' ')
            except Exception as e: R[(ver, l)] = 'ERREUR ' + str(e)[:80]
        ctx.close()
    nav.close()
for l in L: print(f'* {l}\n    AVANT : {R[("avant", l)]}\n    APRÈS : {R[("apres", l)]}')
