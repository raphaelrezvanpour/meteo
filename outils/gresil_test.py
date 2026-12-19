"""Essai grésil AROME-PI : fabrique pi/lpn.json dans un dossier à part et lit les plans vg et gr autour de la Chartreuse (ne publie rien)."""
import subprocess, sys, os, json, base64, numpy as np
O = os.path.dirname(os.path.abspath(__file__)); os.makedirs('essai_pi/pi', exist_ok=True)
r = subprocess.run([sys.executable, f'{O}/aromepi_gr.py', 'essai_pi'], env={**os.environ, 'PI_FORCE': '1'}, capture_output=True, text=True, timeout=1500)
print('code', r.returncode); print('\n'.join(l for l in (r.stdout + r.stderr).split('\n') if 'grésil' in l or 'verglaçante' in l or 'AROME-PI' in l or 'Error' in l or 'Traceback' in l)[-3000:])
L = json.load(open('essai_pi/pi/lpn.json')); b = np.frombuffer(base64.b64decode(L['m']), 'uint8'); P = L['nj'] * L['ni']; nh = len(L['h'])
print('run', L['t0'], 'h', L['h'], 'vg', L.get('vg'), 'gr', L.get('gr'), 'octets', b.size, 'attendus', (4 * nh) * P if L.get('gr') else (3 * nh) * P)
for n, (la, lo) in {'St-Pierre-de-Chartreuse': (45.34, 5.81), 'Grenoble': (45.19, 5.72), 'Chambéry': (45.57, 5.92), 'Lyon': (45.76, 4.84)}.items():
    j, i = round((L['la0'] - la) / L['pas']), round((lo - L['lo0']) / L['pas']); q = j * L['ni'] + i
    vg = [int(b[(2 * nh + x) * P + q]) for x in range(nh)]; gr = [int(b[(3 * nh + x) * P + q]) for x in range(nh)] if L.get('gr') else None
    print(f'  {n}: verglas {vg} grésil {gr}')
if L.get('gr'): print('cases avec grésil >= 50 % par heure :', [int((b[(3 * nh + x) * P:(3 * nh + x + 1) * P] >= 128).sum()) for x in range(nh)])
