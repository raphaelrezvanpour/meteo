"""Voie rapide du site (26/12, accord de Raph) : une retouche d'affichage poussée sur la branche essai part tout de suite sur Cloudflare R2,
sans attendre le passage de radar.yml. Lancé par .github/workflows/site-direct.yml (à chaque push sur essai qui touche site/).
N'envoie que des fichiers de site/ (jamais d/ : les données gardent leur circuit) et seulement ceux qui diffèrent de R2 ; mêmes contrôles et même
ordre d'envoi que outils/r2.py (la page en dernier) ; n'efface rien. Au moindre doute, rien n'est envoyé : la retouche part avec le passage normal.
Usage : python outils/site_direct.py <dossier du dépôt essai> <commit> [--essai]   (--essai : prépare et compare, n'envoie rien)
"""
import concurrent.futures as cf, hashlib, json, os, re, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import r2

def fabrique(depot):
    """site/ -> public/, minifié par le code même de outils/assemble.py (ses premières lignes, jusqu'à l'appel de minifie)."""
    os.chdir(depot)
    src = open('outils/assemble.py', encoding='utf-8').read(); i = src.find('\nminifie()\n')
    if i < 0: raise SystemExit('::error::assemble.py a changé : appel « minifie() » introuvable, rien n’est envoyé')
    exec(compile(src[:i + len('\nminifie()\n')], 'assemble.py', 'exec'), {'__name__': 'site_direct'})
    # même vérification qu'avant une publication normale : la version minifiée doit exister, sinon on laisse le passage normal décider
    if os.path.getsize('public/app.js') >= os.path.getsize('site/app.js'): raise SystemExit('::error::minification impossible, rien n’est envoyé')

def page(v, domaine):
    """mêmes retouches de index.html que outils/essai_site.sh : version dans l'adresse des scripts, adresse des données."""
    p = 'public/index.html'; h = open(p, encoding='utf-8').read()
    h = re.sub(r'(src|href)="([a-z0-9/]+\.(?:js|css))"', rf'\1="\2?v={v}"', h)
    h = h.replace('<meta charset="utf-8">', f'<meta charset="utf-8"><meta name="emb-donnees" content="{domaine}/">', 1)
    if 'emb-donnees" content="' not in h or f'app.js?v={v}' not in h: raise SystemExit('::error::page mal fabriquée, rien n’est envoyé')
    open(p, 'w', encoding='utf-8').write(h)

def tete(depot):
    """dernier commit de la branche essai."""
    r = subprocess.run(['git', '-C', depot, 'ls-remote', 'origin', 'refs/heads/essai'], capture_output=True, text=True, timeout=60)
    return r.stdout.split()[0] if r.returncode == 0 and r.stdout.strip() else None

def main():
    depot, commit = os.path.abspath(sys.argv[1]), sys.argv[2]; sec = '--essai' in sys.argv; t0 = time.time()
    D = (os.environ.get('R2_DOMAINE') or 'https://donnees.embelliemeteo.com').rstrip('/')
    v = subprocess.run(['git', '-C', depot, 'rev-parse', '--short=8', commit], capture_output=True, text=True, check=True).stdout.strip()
    fabrique(depot); page(v, D)
    L = {}
    for d, _, F in os.walk('public'):
        for f in F:
            q = os.path.join(d, f); p = os.path.relpath(q, 'public').replace(os.sep, '/')
            if p.startswith(('d/', '_r2/', '.')): continue
            b = open(q, 'rb').read()
            if not r2.sain(p, b): raise SystemExit(f'::error::{p} vide ou illisible, rien n’est envoyé')
            L[p] = hashlib.md5(b).hexdigest()
    manque = [p for p in r2.INDISPENSABLES if not p.startswith('d/') and p not in L]
    if manque: raise SystemExit('::error::fichiers absents, rien n’est envoyé : ' + ', '.join(manque))
    print(f'{len(L)} fichiers du site prêts en {time.time() - t0:.0f} s (version {v})', flush=True)
    s3 = r2.client(); B = os.environ.get('R2_BUCKET') or 'embellie'
    def en_ligne(p):
        try: return s3.head_object(Bucket=B, Key=p)['ETag'].strip('"')
        except Exception as e:
            if r2._code(e) == 404: return None
            raise
    def differents(P):
        with cf.ThreadPoolExecutor(24) as ex: return sorted((p for p, m in zip(P, ex.map(en_ligne, P)) if m != L[p]), key=lambda p: (r2.rang(p), p))
    def envoi(A):
        with cf.ThreadPoolExecutor(16) as ex:
            for g in range(5): list(ex.map(lambda p: r2.envoie(s3, B, 'public', p, L[p]), [p for p in A if r2.rang(p) == g]))
    A = differents(list(L)); print(f'à envoyer ({len(A)}) : ' + ', '.join(A[:30]) + ('…' if len(A) > 30 else ''), flush=True)
    if sec: print('essai : rien n’est envoyé'); return
    if tete(depot) not in (None, commit): print('une version plus récente est arrivée sur essai : elle a son propre passage, on s’arrête'); return
    envoi(A); print(f'EN LIGNE sur R2 en {time.time() - t0:.0f} s', flush=True)
    # un passage de radar.yml commencé juste avant peut remettre l'ancienne version (il se retient s'il a vu la nouvelle : R2_SANS_SITE) : on repasse deux fois
    C = [p for p in L if r2.rang(p) in (1, 4)]
    for k in (30, 45):
        time.sleep(k)
        if tete(depot) not in (None, commit): print('version plus récente sur essai : à elle de jouer'); return
        X = differents(C)
        if X: print(f'::warning::remis à l’ancienne version par un autre passage : {len(X)} fichier(s), renvoyés'); envoi(X)
    print('contrôle : la version en ligne est la bonne')
main()
