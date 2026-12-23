// Essai de instEv (site/app.js, bloc INSTALL) : d'où vient l'installation de l'appli Android. Lancer : node outils/installation_test.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');
const f = new Function(src.slice(src.indexOf('/* INSTALL:debut'), src.indexOf('/* INSTALL:fin')) + ';return instEv;')();
const lien = new Function(src.match(/const APPLI_PKG = [^\n]*/)[0] + src.match(/const appliLien = [^\n]*/)[0] + ';return appliLien;')();
let ok = 0, ko = 0; const eq = (v, a, t) => { if (JSON.stringify(v) === JSON.stringify(a)) ok++; else { ko++; console.log('ÉCHEC', t, v, 'au lieu de', a); } };
const t = Date.parse('2026-12-23T23:30:00Z'), S = r => { const x = f(r); return x && x.source; };
for (const s of ['bulle', 'menu', 'pied', 'alertes']) eq(f({ etat: 'ok', installee: t, referrer: new URL(lien(s)).searchParams.get('referrer') }), { source: s, os: 'android', jour: '2026-12-24' }, 'lien du site : ' + s);
eq(S({ etat: 'ok', installee: t, referrer: 'utm_source=google-play&utm_medium=organic' }), 'play', 'Google Play directement');
eq(S({ etat: 'ok', installee: t, referrer: '' }), 'play', 'étiquette vide');
eq(S({ etat: 'ok', installee: t, referrer: 'gclid=abc' }), 'autre', 'pub Google');
eq(S({ etat: 'ok', installee: t, referrer: 'utm_source=site&utm_medium=bulle' }), 'autre', 'autre campagne');
eq(S({ etat: 'ok', installee: t, referrer: 'utm_source=site&utm_medium=<b>&utm_campaign=appli_android' }), 'autre', 'endroit illisible');
eq(S({ etat: 'absent', installee: t }), 'autre', 'Google Play ne sait pas');
eq([S({ etat: 'erreur' }), S(null)], [null, null], 'erreur : redemandé plus tard');
console.log(`${ok} essais réussis, ${ko} en échec`); process.exit(ko ? 1 : 0);
