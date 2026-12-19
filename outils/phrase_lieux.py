"""Phrase du haut sur des lieux de montagne : avant / après (app.js remplacé par outils/app_test.js) (ne publie rien)."""
import subprocess, sys, os
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app_test.js')
L = ['saint-pancrasse-38660', 'saint-pierre-de-chartreuse-38380', 'chamrousse-38410', 'grenoble-38000', 'annecy-74000', 'la-clusaz-74220', 'briancon-05100', 'val-d-isere-73150', 'gap-05000', 'besse-et-saint-anastaise-63610', 'le-puy-en-velay-43000', 'font-romeu-odeillo-via-66120', 'chamonix-mont-blanc-74400', 'lans-en-vercors-38250']
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    R = {}
    for ver in ['avant', 'apres']:
        ctx = nav.new_context(locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page()
        if ver == 'apres': pg.route('**/app.js*', lambda r: r.fulfill(path=F, content_type='text/javascript'))
        for l in L:
            try:
                pg.goto(f'https://embelliemeteo.com/{l}?source=r2', timeout=90000); pg.wait_for_selector('.vm-h1', timeout=40000); pg.wait_for_timeout(5000)
                R[(ver, l)] = pg.locator('.vm-h1').first.inner_text().replace('\n', ' ')
            except Exception as e: R[(ver, l)] = 'ERREUR ' + str(e)[:80]
        ctx.close()
    nav.close()
for l in L: print(f'* {l}\n    AVANT : {R[("avant", l)]}\n    APRÈS : {R[("apres", l)]}')
