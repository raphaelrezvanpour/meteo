// Essai hors ligne de la page d'une tempête suivie : les fichiers qui décrivent l'épisode concordent, et la page s'enregistre pour chaque épisode, quel que soit son nom.
// Lancer : node outils/tempete_evt_test.js
const fs = require('fs'), path = require('path'), cp = require('child_process'), RAC = path.join(__dirname, '..'); let ko = 0; const v = (c, t) => { console.log(c ? 'ok   ' : 'ÉCHEC', t); if (!c) ko++; };
const r = cp.spawnSync('python3', [path.join(__dirname, 'nouvel_episode.py'), '--verifie'], { encoding: 'utf8' }); v(r.status === 0, 'evenement.json, app.js et seo/pages.json : ' + (r.stdout || r.stderr).trim());
const app = fs.readFileSync(path.join(RAC, 'site/app.js'), 'utf8'), ids = [...app.slice(app.indexOf('const EVTS = ['), app.indexOf('/* EVTS:fin */')).matchAll(/\{ id: '([^']+)'/g)].map(m => m[1]); v(ids.length > 0, 'épisodes : ' + ids.join(', '));
const src = fs.readFileSync(path.join(RAC, 'site/pages/tempete-evt.js'), 'utf8'), w = { EMB_EVTS: [...ids, 'tempete-essai'] }; new Function('window', 'document', src)(w, {}); v(w.EMB_EVTS.every(i => typeof w.EMB_PAGES[i] === 'function'), 'une page par épisode, même inconnu du code');
v(!ids.some(i => src.split('\n').some(l => l.replace(/\/\/.*$/, '').includes(i))), 'le nom d’une tempête n’apparaît nulle part dans le code de la page');
process.exit(ko ? 1 : 0);
