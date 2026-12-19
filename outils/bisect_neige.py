"""Quelle version du site casse la page /neige ? (essai, ne publie rien)
Charge https://embelliemeteo.com/neige en remplaçant index.html, app.js, site.css et pages/*.js par ceux de chaque version (git show <commit>:site/...),
puis mesure la largeur visible de la carte du haut et prend une capture. Usage : python outils/bisect_neige.py commit1 commit2 …"""
import subprocess, sys, os, re
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
subprocess.run(['git', 'fetch', '-q', '--depth=300', 'origin', '+essai:refs/remotes/origin/essai'], check=False)
os.makedirs('captures', exist_ok=True)

def fichier(c, chemin):
    r = subprocess.run(['git', 'show', f'{c}:site/{chemin}'], capture_output=True)
    return r.stdout if r.returncode == 0 else None

MESURE = """() => { const im = [...document.querySelectorAll('[role=img],img,canvas')].find(e => /neige au sol dans/.test(e.getAttribute('aria-label') || e.alt || ''));
  const r = im ? im.getBoundingClientRect() : null, p = im && im.parentElement ? im.parentElement.getBoundingClientRect() : null;
  return { carte: r ? [Math.round(r.x), Math.round(r.width), Math.round(r.height)] : null, parent: p ? [Math.round(p.x), Math.round(p.width), Math.round(p.height)] : null, vw: innerWidth }; }"""
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for c in sys.argv[1:]:
        cache = {}
        def route(r, c=c):
            u = r.request.url; m = re.match(r'https://(?:donnees\.embelliemeteo\.com|raphaelrezvanpour\.github\.io/meteo)/((?:pages/)?[\w.-]+\.(?:js|css|html))(?:\?.*)?$', u)
            if m and not u.split('?')[0].endswith('sw.js'):
                f = m.group(1); b = cache.get(f) if f in cache else cache.setdefault(f, fichier(c, f))
                if b is not None:
                    ty = 'text/css' if f.endswith('.css') else 'text/html; charset=utf-8' if f.endswith('.html') else 'text/javascript'
                    return r.fulfill(status=200, body=b, headers={'content-type': ty, 'access-control-allow-origin': '*', 'cache-control': 'no-store'})
            return r.continue_()
        ctx = nav.new_context(viewport={'width': 1440, 'height': 900}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block')
        pg = ctx.new_page(); pg.route('**/*', route); err = []
        pg.on('pageerror', lambda e: err.append(str(e)[:160]))
        pg.goto('https://embelliemeteo.com/neige', timeout=90000); pg.wait_for_timeout(14000)
        try: m = pg.evaluate(MESURE)
        except Exception as e: m = repr(e)[:120]
        pg.screenshot(path=f'captures/neige_{c}.png')
        print(c, subprocess.run(['git', 'log', '-1', '--format=%ad %s', '--date=format:%d/%m %H:%M', c], capture_output=True, text=True).stdout.strip()[:90])
        print('   ', m, '| erreurs', err[:2], flush=True)
        ctx.close()
    nav.close()
