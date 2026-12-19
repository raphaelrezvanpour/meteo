"""Phrase du haut : avant / après (app.js remplacé par outils/app_test.js) sur les villes de PHRASE_TEST (ne publie rien)."""
import subprocess, sys, os, json
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app_test.js'); R = {}
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for ver in ['avant', 'apres']:
        ctx = nav.new_context(locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []
        if ver == 'apres': pg.route('**/app.js*', lambda r: r.fulfill(path=F, content_type='text/javascript'))
        pg.on('pageerror', lambda e: E.append(str(e)[:200]))
        pg.goto('https://embelliemeteo.com/?source=r2', timeout=90000); pg.wait_for_timeout(15000)
        R[ver] = pg.evaluate('() => window.PHRASE_TEST ? PHRASE_TEST() : null'); print(ver, 'erreurs', E[:3], 'villes', len(R[ver] or [])); ctx.close()
    nav.close()
A, B = R['avant'] or [], R['apres'] or []
for a, b in zip(A, B):
    if a[2] != b[2]: print(f'* {a[0]}\n    AVANT : {a[2]}\n    APRÈS : {b[2]}')
print('identiques', sum(1 for a, b in zip(A, B) if a[2] == b[2]))
