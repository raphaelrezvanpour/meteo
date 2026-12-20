"""Captures du site en ligne (téléphone) pour des visuels de nouveautés (ne publie rien)."""
import subprocess, sys, base64
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=True)
from playwright.sync_api import sync_playwright
def out(nom, b):
    s = base64.b64encode(b).decode()
    for k in range(0, len(s), 3000): print(f'CAP {nom} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
def refuse(pg):
    for b in pg.get_by_role('button', name='Tout refuser').all():
        try: b.click(timeout=3000)
        except Exception: pass
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, dpr, suf in [(390, 844, 2, 'm'), (1440, 900, 1, 'd')]:
        ctx = nav.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=dpr, is_mobile=suf == 'm', has_touch=suf == 'm', locale='fr-FR', timezone_id='Europe/Paris', service_workers='block'); pg = ctx.new_page()
        def go(u, w=14000):
            pg.goto(u, timeout=90000); pg.wait_for_timeout(w); refuse(pg); pg.wait_for_timeout(1500)
        try:
            go('https://embelliemeteo.com/saint-pierre-de-chartreuse-38380?source=r2'); out(f'ville_{suf}', pg.screenshot(type='jpeg', quality=82))
        except Exception as e: print('ville', e)
        try:
            go('https://embelliemeteo.com/carte?source=r2', 18000); out(f'carte_{suf}', pg.screenshot(type='jpeg', quality=82))
            b = pg.get_by_role('button', name='Nuages')
            print('bouton nuages', b.count())
            if b.count(): b.first.click(); pg.wait_for_timeout(4000); out(f'carte_sansnuages_{suf}', pg.screenshot(type='jpeg', quality=82))
        except Exception as e: print('carte', e)
        try:
            go('https://embelliemeteo.com/modeles?source=r2', 12000); pg.get_by_role('button', name='ARPEGE', exact=True).click(); pg.wait_for_timeout(6000)
            out(f'modeles_precip_{suf}', pg.screenshot(type='jpeg', quality=82))
            pg.get_by_role('button', name='Température', exact=True).click(); pg.wait_for_timeout(7000); out(f'modeles_temp_{suf}', pg.screenshot(type='jpeg', quality=82))
        except Exception as e: print('modeles', e)
        try:
            go('https://embelliemeteo.com/banquise?source=r2', 16000); out(f'banquise_{suf}', pg.screenshot(type='jpeg', quality=82))
        except Exception as e: print('banquise', e)
        ctx.close()
    nav.close()
