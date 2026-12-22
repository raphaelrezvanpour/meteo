# Sonde (23/12) : sur le vrai moteur de Safari (WebKit), sans ville choisie, depuis la carte en direct (/carte),
# le logo et l'onglet « Prévisions » ramènent-ils à l'accueil ? Site en ligne, comme dans l'appli iPhone (UA EmbellieApp, Capacitor simulé).
import subprocess, sys, json, time
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
subprocess.run([sys.executable, '-m', 'playwright', 'install', '--with-deps', 'webkit'], check=True)
from playwright.sync_api import sync_playwright
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 EmbellieApp/1'
APPLI = 'appli' in sys.argv[1:]
CORR = 'correctif' in sys.argv[1:]
INIT = r"""
try { localStorage.removeItem('embellie-ville'); localStorage.removeItem('embellie-choisie'); localStorage.setItem('embellie-cookies', JSON.stringify('non')); } catch (e) {}
window.__ev = [];
addEventListener('hashchange', () => window.__ev.push('hashchange ' + location.href), true);
addEventListener('popstate', () => window.__ev.push('popstate ' + location.href), true);
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a'); window.__ev.push('click ' + (a ? a.getAttribute('href') : e.target.tagName) + ' prevented=' + e.defaultPrevented); }, false);
""" + (r"""
// correctif essayé : lien « # » tout court (logo, « Prévisions » sans ville) pris en charge avant le chargeur du serveur
addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a || a.getAttribute('href') !== '#' || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; if (!(window.EMB_NAV && EMB_NAV.chemin) || typeof window.EMB_GO !== 'function') return; e.preventDefault(); e.stopPropagation(); EMB_GO(''); }, true);
""" if CORR else '') + (r"""
const PU = { configure: async () => ({}), logIn: async () => ({}), getProducts: async () => ({ products: [] }) };
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', nativePromise: (pl, m) => pl === 'App' && m === 'getInfo' ? Promise.resolve({ version: '26.12.21', build: '1' }) : Promise.reject(new Error('sonde')), nativeCallback: () => {}, isPluginAvailable: n => n === 'Purchases', registerPlugin: n => PU, Plugins: {} };
""" if APPLI else '')
ETAT = r"""() => ({ url: location.pathname + location.hash, ancre: (window.EMB_NAV || {}).ancre, chemin: (window.EMB_NAV || {}).chemin, carte: !!document.querySelector('section.map.free'), accueil: !!document.querySelector('h1, h2') && /Où veux-tu/.test(document.body.innerText), titre: document.title.slice(0, 50), ev: window.__ev.splice(0) })"""
with sync_playwright() as pw:
    br = pw.webkit.launch()
    dev = dict(pw.devices['iPhone 13']); dev['user_agent'] = UA
    ctx = br.new_context(**dev); ctx.add_init_script(INIT); pg = ctx.new_page()
    err = []; pg.on('pageerror', lambda e: err.append(str(e)[:200]))
    def etat(l): print(l, json.dumps(pg.evaluate(ETAT), ensure_ascii=False), flush=True)
    pg.goto('https://embelliemeteo.com/carte?sonde=nav', wait_until='domcontentloaded', timeout=60000); time.sleep(8); etat('carte (adresse directe)')
    for nom, sel in (('logo', 'header a[aria-label="Embellie, accueil"], a.logo'), ('Prévisions', 'nav a:has-text("Prévisions")')):
        if nom == 'Prévisions':
            pg.goto('https://embelliemeteo.com/carte?sonde=nav2', wait_until='domcontentloaded', timeout=60000); time.sleep(6); etat('carte de nouveau')
        loc = pg.locator(sel).filter(has=pg.locator(':visible')) if False else pg.locator(sel)
        n = loc.count(); vis = [i for i in range(n) if loc.nth(i).is_visible()]
        print(nom, ':', n, 'trouvés,', len(vis), 'visibles', [loc.nth(i).get_attribute('href') for i in vis], flush=True)
        if vis: loc.nth(vis[0]).tap(); time.sleep(3); etat('après ' + nom)
    # depuis l'accueil, aller sur la carte par l'onglet « En direct », puis le logo
    pg.goto('https://embelliemeteo.com/?sonde=nav3', wait_until='domcontentloaded', timeout=60000); time.sleep(6); etat('accueil')
    ed = pg.locator('nav a:has-text("En direct")'); vis = [i for i in range(ed.count()) if ed.nth(i).is_visible()]
    if vis: ed.nth(vis[0]).tap(); time.sleep(4); etat('après En direct')
    lg = pg.locator('a[aria-label="Embellie, accueil"]'); vis = [i for i in range(lg.count()) if lg.nth(i).is_visible()]
    if vis: lg.nth(vis[0]).tap(); time.sleep(3); etat('après logo (2)')
    pv = pg.locator('nav a:has-text("Prévisions")'); 
    if vis: ed.nth([i for i in range(ed.count()) if ed.nth(i).is_visible()][0]).tap(); time.sleep(4); etat('En direct (2)')
    vis = [i for i in range(pv.count()) if pv.nth(i).is_visible()]
    if vis: pv.nth(vis[0]).tap(); time.sleep(3); etat('après Prévisions (2)')
    print('erreurs :', err[:5], flush=True)
    br.close()
