// Essai hors ligne de la ville devinée par l'adresse IP (site/app.js : IP_REGLE, ipMes, bloc SUIVI) : node outils/ville_ip_test.js
// Règle : jamais de ville devinée sur un téléphone ou une tablette, ni sur un réseau mobile ; sur un ordinateur relié à une box, oui.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');
const ligne = re => { const m = src.match(re); if (!m) throw new Error('introuvable dans app.js : ' + re); return m[0]; };
let ok = 0, ko = 0; const eq = (v, att, txt) => { const a = JSON.stringify(v), b = JSON.stringify(att); if (a === b) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${a} au lieu de ${b}`); } };

// 1. la règle
const R = new Function(ligne(/const ASN_MOB = [^\n]*\n/) + ligne(/const IP_REGLE = [\s\S]*?return tel \? 'telephone' : ''; };\n/) + 'return IP_REGLE;')();
const g = (o = {}) => Object.assign({ latitude: '48.69', longitude: '6.18', country_code: 'FR', accuracy: 50, asn: 3215, organization_name: 'AS3215 Orange' }, o);
// le cas de Périers (Manche) : téléphone, IP mobile localisée en Grand Est → Nancy. Quel que soit le réseau, plus rien n'est deviné sur un téléphone.
eq(R(g(), '', true), 'telephone', 'iPhone sur Orange (box ou 4G, on ne sait pas) : pas de ville devinée');
eq(R(g({ asn: 5410, organization_name: 'AS5410 Bouygues Telecom' }), 'wifi', true), 'telephone', 'Android en Wi-Fi sur Bouygues (box 4G possible) : pas de ville devinée');
eq(R(g({ asn: 12322, organization_name: 'AS12322 Free SAS' }), 'wifi', true), 'telephone', 'téléphone sur la Freebox : pas de ville devinée non plus');
eq(R(g(), 'cellular', true), 'cellulaire', 'Android qui dit « cellular »');
eq(R(g(), 'bluetooth', false), 'cellulaire', 'partage de connexion par Bluetooth');
eq(R(g({ asn: 51207, organization_name: 'AS51207 Free Mobile SAS' }), 'wifi', false), 'reseau-mobile', 'ordinateur en Wi-Fi sur le partage de connexion d’un téléphone Free Mobile');
eq(R(g({ asn: 99999, organization_name: 'Some Mobile Operator' }), '', false), 'reseau-mobile', 'nom d’opérateur « mobil… »');
eq(R(g({ asn: 15796, organization_name: 'AS15796 Salt Mobile SA' }), 'ethernet', false), 'reseau-mobile', 'Salt (Suisse), même en ethernet');
// ordinateur sur une box : on devine, comme avant
eq(R(g(), '', false), '', 'ordinateur sur Orange (Livebox) : ville devinée');
eq(R(g({ asn: 15557, organization_name: 'AS15557 SFR SA' }), 'ethernet', false), '', 'ordinateur sur SFR en ethernet : ville devinée');
eq(R(g({ country_code: 'BE', asn: 5432 }), '', false), '', 'ordinateur en Belgique (Proximus) : ville devinée');
// réponses inutilisables
eq(R(null, '', false), 'muet', 'GeoJS muet');
eq(R(g({ latitude: null }), '', false), 'muet', 'sans latitude (et pas 0°N)');
eq(R(g({ longitude: 'nan' }), '', false), 'muet', 'longitude illisible');
eq(R(g({ country_code: 'DE' }), '', false), 'hors-zone', 'hors de France, Belgique, Suisse, Luxembourg');
eq(R(g({ accuracy: 1000 }), '', false), 'vague', 'précision de 1 000 km');
eq(R(g({ country_code: 'DE' }), '', true), 'hors-zone', 'raison la plus parlante d’abord (hors zone avant téléphone)');

// 2. la mesure : distance au point de l'IP arrondie à 5 km, jamais le point lui-même
const ipMes = new Function('IPPT', 'coType', ligne(/const dkm = [^\n]*\n/) + ligne(/const ipMes = [^\n]*\n/) + 'return ipMes;');
const nancy = { la: 48.6921, lo: 6.1844, pr: 50 };
const M = ipMes(nancy, () => 'wifi');
const periers = { n: 'Périers', la: 49.1867, lo: -1.4097 };
const x = M(periers);
eq(Object.keys(x).sort(), ['co', 'km', 'pr'], 'détails envoyés : co, pr, km seulement');
eq(x.km % 5 === 0 && x.km >= 540 && x.km <= 570, true, `Périers ↔ Nancy ≈ 555 km, arrondi à 5 km (${x.km})`);
eq(M({ n: 'Nancy', la: 48.6921, lo: 6.1844 }).km, 0, 'même ville : 0 km');
eq(M(null), { co: 'wifi', pr: 50 }, 'sans ville choisie : pas de km');
eq(ipMes(null, () => '')(periers), { co: 'inconnu' }, 'GeoJS pas appelé (Android en 4G) : ni pr ni km');
eq(ipMes({ la: -33.9, lo: 151.2, pr: 10 }, () => '')(periers).km, 2000, 'distance plafonnée à 2 000 km');

// 3. le traceur transmet ces détails (liste blanche ACT) et rien d'autre
const i0 = src.indexOf('/* ---------- SUIVI:debut'), i1 = src.indexOf('/* SUIVI:fin */');
const FAB = new Function(src.slice(i0, i1).replace(/const SUIVI = [^\n]*\n/, '') + '\nreturn SUIVI_FAB;')();
const H = {}, envois = [], ls = new Map(); let t = 0, inter = null; const minut = [];
const W = { document: { visibilityState: 'visible', referrer: '', title: 'Embellie', addEventListener() {} },
  navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1', languages: ['fr-FR'], maxTouchPoints: 5, sendBeacon: (u, b) => { envois.push(b); return true; } },
  location: { search: '?utm_source=facebook', hostname: 'embelliemeteo.com', origin: 'https://embelliemeteo.com', pathname: '/', hash: '' },
  localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
  screen: { width: 390, height: 844 }, crypto: require('crypto').webcrypto,
  fetch: (u, o) => { envois.push(o.body); return Promise.resolve({}); }, setInterval: f => { inter = f; return 1; }, setTimeout: (f, ms) => { minut.push([t + ms, f]); return 2; },
  addEventListener: (k, f) => { (H[k] = H[k] || []).push(f); } };
const S = FAB(W, { now: () => t });
const ville = d => (H['emb-ville'] || []).forEach(f => f({ detail: d }));
ville({ type: 'aucune', mode: '', ville: '', x: { res: 'telephone', co: 'inconnu', pr: 50, lat: 48.69 } });
ville({ type: 'choisie', mode: 'position', ville: 'Périers', x: { km: 555, co: 'inconnu', pr: 50, lo: 6.18 } });
S.envoie(true);
(async () => {
  const L = await Promise.all(envois.map(async b => JSON.parse(typeof b === 'string' ? b : await b.text())));
  const E = L.flatMap(c => c.ev || []);
  eq(E.map(e => [e.n, e.x]), [['ville_aucune', { res: 'telephone', co: 'inconnu', pr: '50' }], ['ville_choisie', { depuis: 'position', ville: 'Périers', km: '555', co: 'inconnu', pr: '50' }]],
    'événements envoyés : raison, connexion, précision, distance ; jamais la position (lat/lo écartés)');
  eq(L[L.length - 1].va, 'aucune', 'accueil de la visite : aucune');
  eq(L[L.length - 1].vc, 'position|Périers', 'premier choix : position');
  console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();
