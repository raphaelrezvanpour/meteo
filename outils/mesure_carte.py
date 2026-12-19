"""Coût de la carte animée de l'accueil d'embelliemeteo.com (essai, ne publie rien).

Ordinateur 1440x900. Trois phases de 20 s : page ouverte sans toucher, puis lecture (bouton « Lire l'animation »), puis pause.
Pour chaque phase : images par seconde dessinées par la page, temps de calcul du processeur par seconde (fil principal : tâches, scripts,
mise en page, rendu), octets téléchargés, nombre de requêtes, mémoire JS. Puis les fichiers les plus lourds téléchargés pendant la lecture.
Le navigateur des machines GitHub n'a pas de carte graphique : le dessin WebGL est fait par le processeur (SwiftShader), donc le « GPU »
compte ici dans le temps de calcul du processus graphique, mesuré à part (top).
"""
import subprocess, sys, time, json, statistics

subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright', 'psutil'], check=True)
import psutil
from playwright.sync_api import sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else 'https://embelliemeteo.com/'
COMPTE = """() => { window.__img = 0; const f = () => { window.__img++; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""


def cpu_chrome():
    """Temps processeur cumulé (s) de tous les processus Chrome, par type (gpu, renderer, autre)."""
    t = {'gpu': 0.0, 'rendu': 0.0, 'autre': 0.0}
    for p in psutil.process_iter(['name', 'cmdline']):
        try:
            c = ' '.join(p.info['cmdline'] or [])
            if 'chrome' not in (p.info['name'] or '') and 'chrome' not in c: continue
            k = 'gpu' if '--type=gpu-process' in c else 'rendu' if '--type=renderer' in c else 'autre'
            ct = p.cpu_times(); t[k] += ct.user + ct.system
        except Exception: pass
    return t


with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = nav.new_context(viewport={'width': 1440, 'height': 900}, locale='fr-FR', timezone_id='Europe/Paris', service_workers='block')
    # compte les dessins WebGL (appels drawArrays/drawElements) et les canevas qui les font : savoir si la carte redessine sans arrêt
    ctx.add_init_script("""(() => { window.__gl = {}; for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue;
      for (const f of ['drawArrays', 'drawElements']) { const o = C.prototype[f]; C.prototype[f] = function (...a) { const k = this.canvas.width + 'x' + this.canvas.height; window.__gl[k] = (window.__gl[k] || 0) + 1; return o.apply(this, a); }; } } })();""")
    pg = ctx.new_page()
    cdp = ctx.new_cdp_session(pg)
    req = {}
    cdp.on('Network.requestWillBeSent', lambda e: req.__setitem__(e['requestId'], {'u': e['request']['url'], 't': time.time(), 'o': 0}))
    cdp.on('Network.loadingFinished', lambda e: req.get(e['requestId']) and req[e['requestId']].update(o=e.get('encodedDataLength', 0)))
    cdp.send('Network.enable'); cdp.send('Performance.enable')
    pg.goto(SITE, wait_until='domcontentloaded', timeout=90000)
    try: pg.wait_for_selector('button.play', timeout=60000)
    except Exception: print('bouton de lecture introuvable');
    pg.wait_for_timeout(8000)   # fin du chargement initial
    pg.evaluate('window.__img = 0')   # pas de compteur d'images : il forçait le navigateur à redessiner sans arrêt
    try: print('carte :', pg.evaluate("(() => { const c = [...document.querySelectorAll('canvas')].filter(c => c.width * c.height > 1e5).map(c => c.width + 'x' + c.height + ' (affiché ' + Math.round(c.getBoundingClientRect().width) + 'x' + Math.round(c.getBoundingClientRect().height) + ')'); return c.join(', ') + ' ; devicePixelRatio ' + devicePixelRatio; })()"))
    except Exception as e: print('carte ?', e)

    def phase(nom, duree=20):
        g0 = pg.evaluate('({...window.__gl})')
        m0 = {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}; c0 = cpu_chrome(); i0 = pg.evaluate('window.__img'); t0 = time.time()
        n0 = len(req); o0 = sum(r['o'] for r in req.values())
        pg.wait_for_timeout(duree * 1000)
        m1 = {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}; c1 = cpu_chrome(); i1 = pg.evaluate('window.__img'); dt = time.time() - t0
        canv = None
        try: canv = pg.evaluate("[...document.querySelectorAll('canvas')].filter(c => c.width * c.height > 1e5).map(c => c.width + 'x' + c.height).join(', ')")
        except Exception: pass
        g1 = pg.evaluate('({...window.__gl})')
        print(f"\n== {nom} : dessins WebGL par seconde, par canevas : " + ', '.join(f"{k} {(g1[k] - g0.get(k, 0)) / dt:.0f}" for k in g1) )
        d = lambda k: (m1.get(k, 0) - m0.get(k, 0)) / dt
        print(f"\n== {nom} ({dt:.0f} s)")
        print(f"  images/s dessinées (rAF) : {(i1 - i0) / dt:.0f} ; canevas : {canv}")
        print(f"  fil principal : tâches {100 * d('TaskDuration'):.0f} % d'un cœur (scripts {100 * d('ScriptDuration'):.0f} %, mise en page {100 * d('LayoutDuration'):.0f} %, styles {100 * d('RecalcStyleDuration'):.0f} %)")
        print(f"  processeur Chrome : rendu {100 * (c1['rendu'] - c0['rendu']) / dt:.0f} %, graphique (WebGL logiciel) {100 * (c1['gpu'] - c0['gpu']) / dt:.0f} %, autres {100 * (c1['autre'] - c0['autre']) / dt:.0f} % d'un cœur")
        print(f"  téléchargé : {(sum(r['o'] for r in req.values()) - o0) / 1e6:.1f} Mo en {len(req) - n0} requêtes ; mémoire JS {m1.get('JSHeapUsedSize', 0) / 1e6:.0f} Mo")
        return t0

    print('animations CSS en cours :', pg.evaluate("""document.getAnimations().filter(a => a.playState === 'running').map(a => { const e = a.effect && a.effect.target, r = e && e.getBoundingClientRect ? e.getBoundingClientRect() : null;
      return (a.animationName || a.constructor.name) + ' sur ' + (e ? (e.tagName + '.' + [...(e.classList || [])].join('.')) + (a.effect.pseudoElement || '') : '?') + (r ? ' ' + Math.round(r.width) + 'x' + Math.round(r.height) : ''); }).join(' | ')"""))
    phase('page ouverte, sans toucher')
    t_lect = time.time()
    try:
        b = pg.locator('button.play[aria-label^="Lire"]').first; b.scroll_into_view_if_needed(); b.click(); print('\n(lecture lancée)')
    except Exception as e: print('clic lecture impossible :', e)
    phase('lecture', 30)
    try: pg.locator('button.play[aria-label^="Mettre"]').first.click(); print('\n(pause)')
    except Exception as e: print('clic pause impossible :', e)
    phase('en pause')
    pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important}')
    phase('en pause, animations CSS coupées (essai)')
    print('\nFichiers les plus lourds téléchargés pendant la lecture :')
    L = [r for r in req.values() if r['t'] >= t_lect]
    for r in sorted(L, key=lambda r: -r['o'])[:15]: print(f"  {r['o'] / 1e3:7.0f} Ko  {r['u'][:150]}")
    tot = {}
    for r in L:
        import re
        k = re.sub(r'[-_]?\d+(\.\w+)$', r'-NN\1', r['u'].split('?')[0].rsplit('/', 1)[-1])
        tot.setdefault(k, [0, 0]); tot[k][0] += r['o']; tot[k][1] += 1
    print('\nPar type de fichier pendant la lecture :')
    for k, (o, n) in sorted(tot.items(), key=lambda x: -x[1][0])[:12]: print(f"  {o / 1e6:6.1f} Mo  {n:3d} fichiers  {k}")
    nav.close()
