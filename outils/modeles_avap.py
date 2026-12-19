"""Page Modèles : captures avant / après (modeles.js remplacé par outils/modeles_test.js), en base64 dans le journal (essai, ne publie rien)."""
import subprocess, sys, base64, os
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
mod, HS = sys.argv[1], [float(x) for x in sys.argv[2].split(',')]; F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'modeles_test.js')
def slide(pg, h):
    pg.evaluate("""h => { const s = document.querySelector('input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, h); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }""", h)
def cap(pg, nom):
    pg.wait_for_timeout(9000); s = base64.b64encode(pg.screenshot(type='jpeg', quality=60, clip={'x': 330, 'y': 70, 'width': 970, 'height': 760}, timeout=60000)).decode()
    for k in range(0, len(s), 3000): print(f'CAP {nom} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for ver in ['avant', 'apres']:
        ctx = nav.new_context(viewport={'width': 1300, 'height': 850}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []
        if ver == 'apres': pg.route('**/pages/modeles.js*', lambda r: r.fulfill(path=F, content_type='text/javascript'))
        pg.on('pageerror', lambda e: E.append('pageerror ' + str(e)[:300]))
        pg.goto('https://embelliemeteo.com/modeles?source=r2', timeout=90000); pg.wait_for_timeout(12000)
        for b in pg.get_by_role('button', name='Tout refuser').all(): b.click()
        pg.get_by_role('button', name=mod, exact=True).click(); pg.wait_for_timeout(6000)
        for h in HS: slide(pg, h); cap(pg, f'{ver}{h:g}')
        print('console', ver, E[:5]); ctx.close()
    nav.close()
