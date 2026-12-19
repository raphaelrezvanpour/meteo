"""Page /neige : requêtes en échec, images chargées, taille des éléments de la carte du haut (essai, ne publie rien)."""
import subprocess, sys
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for vp in [{'width': 1440, 'height': 900}, {'width': 390, 'height': 844}]:
        ctx = nav.new_context(viewport=vp, locale='fr-FR', service_workers='block'); pg = ctx.new_page(); R = []; E = []
        pg.on('response', lambda r: R.append((r.status, r.url[:150])))
        pg.on('requestfailed', lambda r: R.append(('ÉCHEC ' + (r.failure or ''), r.url[:150])))
        pg.on('console', lambda m: E.append(m.text[:200]) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: E.append('pageerror ' + str(e)[:200]))
        pg.goto('https://embelliemeteo.com/neige', timeout=90000); pg.wait_for_timeout(15000)
        print('\n=== écran', vp)
        for s, u in R:
            if (isinstance(s, str) or s >= 400 or 'neige' in u or '_val' in u or 'jour.json' in u) and 'google' not in u and 'facebook' not in u: print('  ', s, u)
        print('  console :', E[:8])
        print('  éléments :', pg.evaluate("""() => [...document.querySelectorAll('main *')].slice(0, 400).filter(e => { const r = e.getBoundingClientRect(); return r.top < 700 && r.width > 150 && r.height > 150; }).slice(0, 14).map(e => e.tagName + '.' + [...e.classList].join('.') + ' ' + Math.round(e.getBoundingClientRect().x) + ',' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + (e.tagName === 'IMG' ? ' src=' + (e.currentSrc || '').slice(-60) + ' ok=' + (e.complete && e.naturalWidth) : '') + (e.tagName === 'CANVAS' ? ' canvas ' + e.width + 'x' + e.height : '')).join('\\n     ')"""))
        pg.screenshot(path=f"captures/neige_{vp['width']}.png"); ctx.close()
    nav.close()
