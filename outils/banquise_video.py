"""Banquise : vidéo avant / après du trait du bord habituel pendant l'animation (pages/banquise.js remplacé par outils/banquise_test.js) (ne publie rien)."""
import subprocess, sys, os, base64, glob
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'banquise_test.js')
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for ver in ['avant', 'apres']:
        os.makedirs(ver, exist_ok=True)
        ctx = nav.new_context(viewport={'width': 1280, 'height': 800}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []
        if ver == 'apres': pg.route('**/pages/banquise.js*', lambda r: r.fulfill(path=F, content_type='text/javascript'))
        pg.on('pageerror', lambda e: E.append(str(e)[:200]))
        pg.goto('https://embelliemeteo.com/banquise?source=r2', timeout=90000); pg.wait_for_timeout(15000)
        for b in pg.get_by_role('button', name='Tout refuser').all(): b.click()
        pg.wait_for_timeout(8000); sl = pg.locator('input[aria-label="Jour affiché"]'); print(ver, 'curseur', sl.count(), 'erreurs', E[:3])
        for i in range(41):
            pg.evaluate("t => { const s = document.querySelector('input[aria-label=\\'Jour affiché\\']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, t); s.dispatchEvent(new Event('input', { bubbles: true })); }", 20 + i * .1)
            pg.wait_for_timeout(250); b = pg.screenshot(type='jpeg', quality=62, clip={'x': 300, 'y': 120, 'width': 560, 'height': 560}); s = base64.b64encode(b).decode()
            for k in range(0, len(s), 3000): print(f'CAP {ver}{i:03d} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
        ctx.close()
    nav.close()
