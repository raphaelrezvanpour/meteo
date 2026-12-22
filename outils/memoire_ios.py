# Sonde mémoire de la page Carte vue comme un iPhone (UA iPhone, 390 x 844, x3), couche par couche, en Prévision puis en Observé.
# Compare le site en ligne (« ancien ») et les fichiers app.js / carte.js de outils/sonde_ios (« nouveau »), servis à la place des vrais.
# Mesures : mémoire des textures WebGL vivantes, images décodées (ImageBitmap) vivantes, tas JS, mémoire (RSS) des processus de Chrome.
import subprocess, sys, os, json, time, glob
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
ICI = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
INIT = r"""
(() => {
  const T = window.__T = { tex: new Map(), bm: 0, bmB: 0, cv: 0 };
  const sz = (a) => { if (a.length >= 9) return [a[3], a[4]]; const s = a[5]; return s ? [s.width || s.videoWidth || 0, s.height || s.videoHeight || 0] : [0, 0]; };
  for (const P of [WebGLRenderingContext.prototype, window.WebGL2RenderingContext && WebGL2RenderingContext.prototype].filter(Boolean)) {
    const bt = P.bindTexture, ti = P.texImage2D, ts = P.texStorage2D, dt = P.deleteTexture, gp = P.getParameter;
    P.getParameter = function (p) { if (p === 0x9246) return 'Apple GPU'; if (p === 0x9245) return 'Apple Inc.'; return gp.apply(this, arguments); };
    P.bindTexture = function (t, x) { if (t === this.TEXTURE_2D) this.__c = x; return bt.apply(this, arguments); };
    P.texImage2D = function () { const [w, h] = sz(arguments); if (this.__c && arguments[1] === 0) T.tex.set(this.__c, w * h * 4); return ti.apply(this, arguments); };
    if (ts) P.texStorage2D = function (t, l, f, w, h) { if (this.__c) T.tex.set(this.__c, w * h * 4); return ts.apply(this, arguments); };
    P.deleteTexture = function (x) { T.tex.delete(x); return dt.apply(this, arguments); };
  }
  const cib = window.createImageBitmap;
  window.createImageBitmap = function () { return cib.apply(this, arguments).then(b => { const n = b.width * b.height * 4; T.bm++; T.bmB += n; const c = b.close.bind(b); let f = 0; b.close = () => { if (!f) { f = 1; T.bm--; T.bmB -= n; } c(); }; return b; }); };
  try { localStorage.setItem('embellie-ville', JSON.stringify('c69123')); localStorage.setItem('embellie-choisie', 'true'); localStorage.setItem('embellie-cookies', JSON.stringify('non')); } catch (e) {}
})();
"""
LIRE = r"""() => { const T = window.__T, v = [...T.tex.values()]; return { tex: Math.round(v.reduce((a, b) => a + b, 0) / 1e6), ntex: v.length, gros: (() => { const h = {}; for (const b of v) { const k = Math.round(b / 1e6); if (k >= 3) h[k] = (h[k] || 0) + 1; } return Object.entries(h).sort((a, b) => b[0] - a[0]).map(([k, n]) => n + 'x' + k).join(' '); })(), bm: Math.round(T.bmB / 1e6), nbm: T.bm, js: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1 }; }"""

def rss():
    tot = {}
    for st in glob.glob('/proc/[0-9]*/cmdline'):
        try:
            c = open(st, 'rb').read().split(b'\0')
            if not c or b'chrom' not in c[0]: continue
            ty = next((x.split(b'=')[1].decode() for x in c if x.startswith(b'--type=')), 'browser')
            for l in open(st.replace('cmdline', 'status')):
                if l.startswith('VmRSS:'): tot[ty] = tot.get(ty, 0) + int(l.split()[1]) // 1024
        except Exception: pass
    return tot

def clic(p, sel, txt):
    return p.evaluate("([s, t]) => { const b = [...document.querySelectorAll(s)].find(b => b.textContent.trim().startsWith(t)); if (b) { b.click(); return true; } return false; }", [sel, txt])

def tour(nom, neuf):
    print(f'\n===== {nom} =====', flush=True)
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'])
        cx = br.new_context(user_agent=UA, viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True, locale='fr-FR')
        cx.add_init_script(INIT)
        if neuf:
            for f in ('app.js', 'carte.js'):
                corps = open(os.path.join(ICI, 'sonde_ios', f), 'rb').read()
                cx.route(f'**/{f}*', lambda r, q=None, c=corps: r.fulfill(status=200, body=c, headers={'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}))
        p = cx.new_page(); err = []
        p.on('pageerror', lambda e: err.append(str(e)[:200])); p.on('console', lambda m: err.append('console ' + m.text[:200]) if m.type == 'error' else None); p.on('requestfailed', lambda q: err.append('échec ' + q.url[:120]))
        if neuf: p.on('request', lambda q: print('servi' if any(q.url.split('?')[0].endswith('/' + f) for f in ('app.js', 'carte.js')) else '', q.url[:100]) if q.url.split('?')[0].endswith('.js') else None)
        p.goto('https://embelliemeteo.com/carte', wait_until='domcontentloaded', timeout=90000)
        time.sleep(25)
        couches = p.evaluate("() => [...document.querySelectorAll('.lays button')].map(b => b.textContent.trim())")
        print('couches Prévision :', couches, flush=True)
        if err: print('erreurs JS :', err[:12], flush=True)
        if not couches: br.close(); return
        pic = {}
        def mesure(lab, attente=18):
            # lance la lecture si possible, puis mesure
            p.evaluate("() => { const b = document.querySelector('.lec button, button[aria-label*=\"Lire\"], button[aria-label*=\"lecture\"]'); if (b && /lire|lecture|play/i.test((b.getAttribute('aria-label') || '') + b.textContent)) b.click(); }")
            time.sleep(attente)
            m = p.evaluate(LIRE); r = rss(); m['rendu'] = r.get('renderer', 0); m['gpu'] = r.get('gpu-process', 0); m['total'] = sum(r.values())
            for k in ('tex', 'bm', 'rendu', 'gpu', 'total'): pic[k] = max(pic.get(k, 0), m[k])
            print(f"{lab:32s} textures {m['tex']:4d} Mo ({m['ntex']:2d}, grosses : {m['gros']}) | images décodées {m['bm']:4d} Mo ({m['nbm']}) | JS {m['js']:4d} | rendu {m['rendu']:5d} Mo | GPU {m['gpu']:5d} Mo | Chrome {m['total']:5d} Mo", flush=True)
        mesure('Prévision (départ)', 2)
        for c in couches:
            clic(p, '.lays button', c); mesure('Prévision ' + c)
        clic(p, '.lays button', couches[0])
        ok = p.evaluate("() => { const b = [...document.querySelectorAll('.clk button, button')].find(b => b.textContent.trim() === 'Observé'); if (b) { b.click(); return b.outerHTML.slice(0, 120); } return false; }"); time.sleep(8)
        oc = p.evaluate("() => [...document.querySelectorAll('.lays button')].map(b => b.textContent.trim())")
        print('Observé :', ok, oc, flush=True)
        for c in oc:
            clic(p, '.lays button', c); mesure('Observé ' + c)
        # aller-retour Prévision / Observé, comme quelqu'un qui hésite
        for i in range(3):
            clic(p, 'button', 'Prévision'); mesure(f'aller-retour {i + 1} : Prévision', 10)
            clic(p, 'button', 'Observé'); mesure(f'aller-retour {i + 1} : Observé', 10)
        print('PIC', nom, json.dumps(pic), flush=True)
        if err: print('erreurs JS :', err[:5])
        br.close()

for nom, neuf in ((('NOUVEAU (corrigé)', True),) if 'neuf' in sys.argv else (('ANCIEN (en ligne)', False), ('NOUVEAU (corrigé)', True))):
    try: tour(nom, neuf)
    except Exception as e: print('échec', nom, e)
