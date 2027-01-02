// Tests de la nouvelle page Cartes / En direct (site/pages/carte2.js) : node outils/carte2_test.js
// jauge (positions, échéances, minuits, changements d'heure), couleurs, lien partagé ; et rien de simulé dans la page livrée.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'site');
let n = 0, ko = 0; const eq = (a, b, t) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('KO', t, '\n  attendu', JSON.stringify(b), '\n  obtenu ', JSON.stringify(a)); } }, vrai = (c, t) => eq(!!c, true, t);
global.window = {}; const C = require(path.join(R, 'pages', 'carte2.js')), z = s => Date.parse(s), M = 6e4, H = 36e5;
// une barre par source : 2 h de radar (une unité par image) ; prévision au quart d'heure sur 6 h, puis jusqu'à +36 h
const qR = z('2027-01-02T10:55Z'), qP = z('2027-01-02T11:00Z'), r = C.jaugeR(qR), g = C.jauge(qP, qP + 36 * H), l = C.lin(qP, qP + 36 * H);
eq([r.u(qR - 2 * H), r.u(qR - H), r.u(qR - 5 * M), r.u(qR), r.fin], [0, 12, 23, 24, 24], 'repères du radar'); eq([r.u(qP + 5 * H), r.q(99), r.q(-5)], [24, qR, qR - 2 * H], 'le radar ne va jamais dans la prévision');
eq([g.u(qP), g.u(qP + 6 * H), g.fin], [0, 24, 39], 'repères de la prévision'); eq([g.u(qR - H), g.q(-9), g.q(99)], [0, qP, qP + 36 * H], 'la prévision ne va jamais dans le radar'); eq([l.u(qP), l.fin, l.q(99)], [0, 36, qP + 36 * H], 'autres couches');
for (const m of [0, 35, 60, 120]) eq(Math.abs(r.q(r.u(qR - m * M)) - qR + m * M) < M, true, 'radar, aller-retour ' + m); for (const q of [qP, qP + 15 * M, qP + 5 * H, qP + 7 * H, qP + 36 * H]) for (const x of [g, l]) eq(Math.abs(x.q(x.u(q)) - q) < M, true, 'prévision, aller-retour ' + new Date(q).toISOString());
let av = -1; for (let q = qP; q <= qP + 36 * H; q += 5 * M) { const u = g.u(q); n++; if (u < av) { ko++; console.log('KO jauge décroissante', new Date(q).toISOString()); break; } av = u; }
const gc = C.jauge(qP, qP + 4 * H); eq(gc.fin, 16, 'prévision courte : la jauge s’arrête à la dernière échéance'); eq(gc.q(60), qP + 4 * H, 'jamais au-delà de la dernière échéance');
// échéances
const qPi = qP + 3 * H, qF = qP + 36 * H; eq(C.caleP(qP + 22 * M, qP, qPi, qF), qP + 15 * M, 'quart d’heure tant qu’AROME-PI couvre'); eq(C.caleP(qP + 4 * H + 20 * M, qP, qPi, qF), qP + 4 * H, 'heure ronde ensuite'); eq(C.caleP(qF + 9 * H, qP, qPi, qF), qF, 'pas d’extrapolation'); eq(C.caleP(qP - 3 * H, qP, qPi, qF), qP, 'jamais avant maintenant');
const T = [0, 5, 10, 20].map(m => qR - 20 * M + m * M); eq(C.caleR(qR - 6 * M, T), T[2], 'image radar la plus proche (trou de 10 min)'); eq(C.caleR(qR + 9 * H, T), T[3], 'après la dernière image : la dernière');
// jours et minuits de Paris, changements d'heure compris
const no = z('2027-01-02T17:25Z'); eq([C.quand(no, no), C.quand(z('2027-01-02T23:00Z'), no), C.quand(z('2027-01-03T23:30Z'), no), C.quand(z('2027-01-01T22:59Z'), no)], ['18 h 25', 'Demain 0 h 00', 'Après-demain 0 h 30', 'Hier 23 h 59'], 'libellés');
eq(C.minuits(z('2027-01-02T17:00Z'), z('2027-01-04T05:00Z')).map(q => new Date(q).toISOString()), ['2027-01-02T23:00:00.000Z', '2027-01-03T23:00:00.000Z'], 'minuits d’hiver');
eq(C.minuits(z('2027-03-27T12:00Z'), z('2027-03-29T06:00Z')).map(q => new Date(q).toISOString()), ['2027-03-27T23:00:00.000Z', '2027-03-28T22:00:00.000Z'], 'passage à l’heure d’été'); eq(C.minuits(z('2027-10-30T12:00Z'), z('2027-11-01T06:00Z')).map(q => new Date(q).toISOString()), ['2027-10-30T22:00:00.000Z', '2027-10-31T23:00:00.000Z'], 'passage à l’heure d’hiver');
eq([C.heureP(z('2027-03-28T00:59Z')), C.heureP(z('2027-03-28T01:00Z'))], ['1 h 59', '3 h 00'], 'heure sautée');
// couleurs : repères également espacés, bornes, même échelle dans le moteur
eq([1, 2.5, 5, 10, 40].map(C.echelle), [.25, .5, .75, 1, 1], 'repères 1 · 2,5 · 5 · 10+'); vrai(C.echelle(.1) < .05, '0,1'); let e = -1; for (let v = .05; v < 15; v += .05) { n++; const x = C.echelle(v); if (x < e) { ko++; console.log('KO échelle décroissante', v); break; } e = x; }
eq([C.encre(10), C.encre(10, true)], ['rgb(241,76,27)', 'rgb(116,66,223)'], 'dernières couleurs : pluie, neige'); eq([C.PLUIE.length, C.NEIGE.length], [7, 7], 'palettes');
const mo = fs.readFileSync(path.join(R, 'carte.js'), 'utf8'); vrai(mo.includes('v < 1. ? .025+.225*v : v < 2.5 ? .25+(v-1.)/6. : v < 5. ? .5+(v-2.5)/10. : min(1., .75+(v-5.)/20.)'), 'même échelle dans le moteur');
// lien partagé : aller-retour, et refus de tout ce qui n'est pas attendu
const o = { id: 'c38442', la: 45.3418, lo: 5.816, km: 130, src: 'p', cou: 'neige', v: 'cum', q: z('2027-01-02T15:00Z'), nu: true, op: .8, fond: 2, apl: false, noms: true }; eq(C.litVue(C.ecritVue(o)), o, 'lien : aller-retour');
const b = C.ecritVue(o).split('~'), ch = (i, v) => b.map((x, j) => j === i ? v : x).join('~'); for (const [i, v] of [[0, '<script>'], [0, 'a'.repeat(40)], [1, '91'], [2, 'NaN'], [3, '0'], [4, 'x'], [5, 'radar'], [6, 'zzz'], [7, 'demain'], [9, '400'], [10, '7'], [8, '5']]) eq(C.litVue(ch(i, v)), null, 'lien refusé, champ ' + i + ' : ' + v); eq([C.litVue(''), C.litVue(null), C.litVue('a~b')], [null, null, null], 'lien vide');
// page livrée : ni données de démonstration, ni HTML fabriqué, ni appel à une autre source
const src = fs.readFileSync(path.join(R, 'pages', 'carte2.js'), 'utf8'), app = fs.readFileSync(path.join(R, 'app.js'), 'utf8'); vrai(!/Démo|Math\.sin|snowZone|innerHTML|insertAdjacentHTML|dangerouslySet|example|apercu/i.test(src), 'rien de la démonstration'); vrai(!/https?:\/\//.test(src), 'aucune adresse extérieure'); vrai(/const C2_POUR_TOUS = (true|false)/.test(app), 'interrupteur présent');
console.log(ko ? `${ko} erreur(s) sur ${n}` : `carte2_test : ${n} vérifications, tout est bon`); process.exit(ko ? 1 : 0);
