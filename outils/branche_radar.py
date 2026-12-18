"""Publication sur la branche radar (un seul commit, sans historique) par deux circuits qui ne s'écrasent plus :
- le circuit radar direct (outils/radar_direct.py) possède les fichiers du radar : images <AAAAMMJJhhmm>.webp, radar.json, pluie1h.json, fl_cache.npz ;
- radar.yml possède tout le reste (relevés obs*.json, cartes obsc*, SkiRadar, stations voisines…) ; en secours (circuit direct arrêté),
  il publie aussi les fichiers du radar, mais seulement si sa dernière image est plus récente que celle de la branche.

Chacun part du dernier commit de la branche, n'y remplace QUE ses fichiers, et pousse avec --force-with-lease sur ce commit :
si l'autre a publié entre-temps, le push est refusé et on recommence à partir du nouveau commit (jamais d'écrasement).

Usage : python outils/branche_radar.py <dossier> radar|autres|secours [dépôt distant]
  radar   : fichiers du radar seulement (circuit direct), et seulement si notre dernière image n'est pas plus vieille que celle de la branche ;
  autres  : tout sauf les fichiers du radar (radar.yml quand le circuit direct tourne) ;
  secours : tout, les fichiers du radar seulement s'ils sont plus récents que ceux de la branche.
Dépôt distant par défaut : https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY. Lancé depuis un dépôt git (le checkout)."""
import os, random, re, subprocess, sys, tempfile, time

BRANCHE = os.environ.get('BRANCHE_RADAR', 'radar')
RADAR = re.compile(r'^(\d{12}\.webp|radar\.json|pluie1h\.json|fl_cache\.npz)$')
est_radar = lambda n: bool(RADAR.match(n))
derniere = lambda noms: max((n[:12] for n in noms if re.match(r'^\d{12}\.webp$', n)), default='')

def git(*a, env=None, entree=None):
    r = subprocess.run(['git', *a], capture_output=True, text=True, env=env, input=entree)
    if r.returncode: raise RuntimeError(f'git {a[0]} : {r.stderr.strip()[:300]}')
    return r.stdout

def distant_defaut():
    return f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"

def publie(dossier, mode, distant=None, message=None, essais=10):
    """-> (publié ?, texte). Ne lève pas d'exception pour un refus de push : réessaie ; lève après `essais` échecs."""
    distant = distant or distant_defaut(); ref = f'refs/publie-{BRANCHE}/{os.getpid()}'
    locaux = sorted(os.path.relpath(os.path.join(d, f), dossier).replace(os.sep, '/') for d, _, F in os.walk(dossier) for f in F)
    locaux = [n for n in locaux if not n.startswith('.git/') and not n.endswith('.tmp')]
    for k in range(essais):
        try: git('fetch', '-q', '--depth', '1', distant, f'+refs/heads/{BRANCHE}:{ref}'); tip = git('rev-parse', ref).strip()
        except RuntimeError as e:
            if "couldn't find remote ref" in str(e): tip = ''     # branche absente : on la crée
            else: print(f'branche {BRANCHE} : lecture impossible ({str(e)[:120]}), nouvel essai', flush=True); time.sleep(2 + 2 * k); continue
        idx = tempfile.mktemp(prefix='idx-'); env = {**os.environ, 'GIT_INDEX_FILE': idx}
        try:
            git('read-tree', tip, env=env) if tip else git('read-tree', '--empty', env=env)
            sur_branche = [n for n in git('ls-files', '-z', env=env).split('\0') if n]
            if mode == 'radar':
                if derniere(locaux) < derniere(sur_branche): return False, f'radar de la branche plus récent ({derniere(sur_branche)} > {derniere(locaux)}), gardé'
                a_moi = est_radar
            elif mode == 'autres': a_moi = lambda n: not est_radar(n)
            elif mode == 'secours':
                lb, lo = derniere(sur_branche), derniere(locaux)
                a_moi = (lambda n: True) if lo > lb else (lambda n: not est_radar(n))
                if lo <= lb: print(f'branche {BRANCHE} : radar de la branche ({lb}) aussi récent que le nôtre ({lo}), gardé', flush=True)
            else: raise ValueError(mode)
            retire = [n for n in sur_branche if a_moi(n)]
            if retire: git('update-index', '-z', '--force-remove', '--stdin', env=env, entree='\0'.join(retire) + '\0')
            mien = [n for n in locaux if a_moi(n)]
            if mien:
                sha = git('hash-object', '-w', '--stdin-paths', entree='\n'.join(os.path.join(dossier, n) for n in mien) + '\n').split()
                git('update-index', '--add', '--index-info', env=env, entree=''.join(f'100644 {s}\t{n}\n' for s, n in zip(sha, mien)))
            arbre = git('write-tree', env=env).strip()
        finally:
            try: os.remove(idx)
            except OSError: pass
        if tip and arbre == git('rev-parse', f'{tip}^{{tree}}').strip(): return False, 'rien de changé'
        ce = {**os.environ, 'GIT_AUTHOR_NAME': 'meteo', 'GIT_AUTHOR_EMAIL': 'meteo@users.noreply.github.com',
              'GIT_COMMITTER_NAME': 'meteo', 'GIT_COMMITTER_EMAIL': 'meteo@users.noreply.github.com'}
        c = git('commit-tree', arbre, '-m', message or f'Radar {time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())} ({mode})', env=ce).strip()
        r = subprocess.run(['git', 'push', '-q', f'--force-with-lease=refs/heads/{BRANCHE}:{tip}', distant, f'{c}:refs/heads/{BRANCHE}'], capture_output=True, text=True)
        if r.returncode == 0: return True, f'{len(mien)} fichier(s) à nous, {len(sur_branche) - len(retire)} gardé(s) de la branche'
        print(f'branche {BRANCHE} : refusée (publiée par l’autre circuit entre-temps ?) : {r.stderr.strip().splitlines()[-1][:120] if r.stderr.strip() else "?"} ; on recommence', flush=True)
        time.sleep(random.uniform(.5, 2 + k))      # l'autre circuit vient de publier : on repart de son commit, sans retomber en même temps
    raise RuntimeError(f'branche {BRANCHE} : pas publiée après {essais} essais')

if __name__ == '__main__':
    ok, t = publie(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
    print(f'branche {BRANCHE} :', 'publiée' if ok else 'pas publiée', '-', t)
