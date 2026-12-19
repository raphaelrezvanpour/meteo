"""Page Modèles : captures (GFS, Pluie et neige à +62 h ; Neige à venir) imprimées en base64 dans le journal (essai, ne publie rien)."""
import subprocess, sys, base64
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
mod = sys.argv[1] if len(sys.argv) > 1 else 'GFS'
def slide(pg, h):
    pg.evaluate("""h => { const s = document.querySelector('input[type=range]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(s, h); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }""", h)
def cap(pg, nom):
    pg.wait_for_timeout(9000); b = pg.screenshot(type='jpeg', quality=60, clip={'x': 330, 'y': 70, 'width': 970, 'height': 760}, timeout=60000)
    s = base64.b64encode(b).decode()
    for k in range(0, len(s), 3000): print(f'CAP {nom} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = nav.new_context(viewport={'width': 1300, 'height': 850}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page(); E = []
    pg.on('console', lambda m: E.append(m.text[:200]) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: E.append('pageerror ' + str(e)[:300]))
    pg.goto('https://embelliemeteo.com/modeles?source=r2', timeout=90000); pg.wait_for_timeout(12000)
    for b in pg.get_by_role('button', name='Tout refuser').all(): b.click()
    pg.get_by_role('button', name=mod, exact=True).click(); pg.wait_for_timeout(6000)
    print('slider', pg.evaluate("() => { const s = document.querySelector('input[type=range]'); return [s.min, s.max, s.step, s.value]; }"))
    slide(pg, 62); cap(pg, 'precip62')
    pg.get_by_role('button', name='Neige à venir').first.click(); pg.wait_for_timeout(4000)
    print('titre', pg.locator('.mo-dp').all_inner_texts()[:2])
    cap(pg, 'cumneige_debut'); slide(pg, 72); cap(pg, 'cumneige72'); print('titre72', pg.locator('.mo-dp').all_inner_texts()[:2])
    print('console', E[:10]); nav.close()
