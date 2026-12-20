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
        bts = pg.get_by_role('button', name='Lecture'); print(ver, 'boutons lecture', bts.count(), 'erreurs', E[:3])
        if bts.count(): bts.first.click()
        for i in range(70):
            pg.screenshot(path=f'{ver}/f{i:03d}.jpg', type='jpeg', quality=70, clip={'x': 300, 'y': 120, 'width': 560, 'height': 560}); pg.wait_for_timeout(60)
        ctx.close()
    nav.close()
for v in ['avant', 'apres']: subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '12', '-i', f'{v}/f%03d.jpg', '-vf', 'scale=420:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', f'{v}.mp4'], check=True)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', 'avant.mp4', '-i', 'apres.mp4', '-filter_complex', 'hstack', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', 'ap.mp4'], check=True)
s = base64.b64encode(open('ap.mp4', 'rb').read()).decode(); print('taille', len(s))
for k in range(0, len(s), 3000): print(f'CAP video {k // 3000:04d} {s[k:k + 3000]}', flush=True)
