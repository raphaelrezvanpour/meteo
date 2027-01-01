// menu Explorer V10 (01/01/2027) : tous les suivis en photos, la une du moment, les outils et les articles. Un seul contenu, trois présentations (Raph, 01/01) :
// tiroir sur téléphone (onglet Explorer, Tiroir), menu déroulant sur ordinateur (Deroulant, « menu A »), page entière à l'adresse /explorer (Explorer sur téléphone, Ordi sur ordinateur).
// Ordinateur (plus de 900 px) : maquettes du kit Embellie-Explorer-Desktop (Raph, 01/01/2027), styles .emd- (menu) et .emo- (page) ; le téléphone garde les siens (.em-, .emt-, .emx-).
// Maquette et médias : kit Embellie-Explorer-V10
// (images générées, img/explorer/ ; elles illustrent un thème, jamais un évènement réel). Remplace « Suivis » dans la barre du bas des téléphones.
// Données : les jour.json des pages de suivi, déjà mis en commun par le site (E.suivi, 10 min de cache). Une ligne absente, périmée ou en erreur n'est pas affichée ;
// « aucun » seulement si la source le confirme. Lignes locales (feux, crues) : la ville choisie, sinon rien (jamais une ville par défaut).
// Essai des règles : node outils/explorer_test.js
/* EXPLR:debut */
const EXPL_GROUPES = [
  ['Suivi des phénomènes naturels', 'Phénomènes', ['cyclones', 'seismes', 'feux', 'volcans', 'crues']],
  ['Mer et littoral', 'Mer', ['vagues', 'marees']],
  ['Neige et glace', 'Neige', ['neige', 'banquise']],
  ['Ciel et atmosphère', 'Ciel', ['aurores', 'ciel', 'pollens', 'sable']],
  ['Climat', 'Climat', ['planete', 'oceans']]];
const EXPL_TITRES = { cyclones: 'Cyclones', seismes: 'Séismes', feux: 'Feux de forêt', volcans: 'Éruptions volcaniques', crues: 'Crues et rivières', vagues: 'Vagues et houle', marees: 'Marées', neige: 'Enneigement', banquise: 'Banquise',
  aurores: 'Aurores boréales', ciel: 'Ciel de nuit', pollens: 'Pollens', sable: 'Sable du Sahara', planete: 'Température de la planète', oceans: 'Température des océans' };
const EXPL_PORTEE = { cyclones: 'Monde', seismes: 'Monde', feux: 'Monde', volcans: 'Monde', crues: 'France' };   // pastille : couverture du suivi
const EXPL_OUTILS = [['cartes', 'Pluie et radar'], ['modeles', 'Comparer les modèles'], ['montagne', 'Montagne et ski'], ['stations', 'Stations météo'], ['favoris', 'Mes favoris'], ['alertes', 'Mes alertes'], ['marees', 'Marées'], ['oceans', 'Température des océans']];
const EXPL_ARTICLES = { 'neige-en-chartreuse': ['Pourquoi neige-t-il autant en Chartreuse ?', 'neige'], 'lire-radar-pluie': ['Comment lire un radar de pluie ?', 'article-radar'], 'meteo-10-jours-fiabilite': ['Peut-on se fier à la météo à 10 jours ?', 'article-previsions'],
  'brouillard-inversion-grenoble': ['Pourquoi le brouillard reste-t-il dans la vallée ?', 'ciel'], 'sable-du-sahara': ['D’où vient le sable du Sahara ?', 'sable'] };
// filtre : -1 Tout, 0 à 4 les groupes, 5 Outils
const EXPL_LIRE = { '-1': ['neige-en-chartreuse', 'lire-radar-pluie', 'meteo-10-jours-fiabilite'], 5: ['neige-en-chartreuse', 'lire-radar-pluie', 'meteo-10-jours-fiabilite'], 0: ['lire-radar-pluie'], 1: [], 2: ['neige-en-chartreuse'], 3: ['brouillard-inversion-grenoble', 'sable-du-sahara'], 4: ['meteo-10-jours-fiabilite'] };
const explGroupes = f => f === 5 ? [] : f < 0 ? EXPL_GROUPES : f === 1 ? [[EXPL_GROUPES[1][0], 'Mer', ['oceans', ...EXPL_GROUPES[1][2]]]] : [EXPL_GROUPES[f]];
// la une : le sujet validé, en cours (début inclus, fin exclue, instants avec fuseau) et qui concerne la ville, le plus prioritaire ; aucun : pas de bloc
const explUne = (L, now) => L.filter(u => u.valide && now >= u.debut && now < u.fin && u.concerne()).sort((a, b) => b.priorite - a.priorite)[0] || null;
// prochain instant où la une peut changer (début ou fin d'un sujet), pour la retirer sans recharger la page
const explBorne = (L, now) => Math.min(Infinity, ...L.filter(u => u.valide).flatMap(u => [u.debut, u.fin]).filter(t => t > now));
const explPl = (n, s, p) => `${n} ${n > 1 ? p : s}`;
// lignes de données : { cyclones, seismes, feux, volcans, crues }, texte ou null. X = { J: jour.json par page, v: ville { la, lo } ou null, now, jour: date de Paris, dkm }
const EXPL_LIGNES = {
  // même critère et même prudence que la page Cyclones (calcul de plus de 12 h ou source en panne : on ne sait pas)
  cyclones({ J, now }) { const j = J.cyclones; if (!j || !Array.isArray(j.actifs) || !(now - Date.parse(j.maj) < 12 * 36e5) || (j.erreurs || []).some(e => e === 'gdacs' || e === 'actifs')) return null;
    const A = j.actifs.filter(a => a && a.la != null), c = A.filter(a => a.cat >= 1).length, t = A.length - c;
    return !A.length ? 'Aucun cyclone actif' : !c ? explPl(t, 'tempête tropicale', 'tempêtes tropicales') : !t ? explPl(c, 'cyclone actif', 'cyclones actifs') : `${explPl(c, 'cyclone', 'cyclones')}, ${explPl(t, 'tempête', 'tempêtes')}`; },
  // monde.jour.n : séismes de magnitude 4,5 et plus des dernières 24 h (USGS), le même nombre que la page Séismes
  seismes({ J, now }) { const j = J.seismes, d = j && j.monde && j.monde.jour; if (!d || !Number.isInteger(d.n) || !(now - Date.parse(j.maj) < 6 * 36e5) || (j.etat_sources && j.etat_sources.usgs && j.etat_sources.usgs !== 'ok')) return null;
    return `${d.n ? explPl(d.n, 'séisme', 'séismes') : 'Aucun séisme'} M\u00a04,5+ en 24\u00a0h`; },
  // danger prévu aujourd'hui dans le département de la ville (pas les points chauds vus par satellite) ; ville hors de la carte : rien
  feux({ J, v, now, jour, dkm }) { const j = J.feux, f = j && j.france; if (!v || !f || !f.deps || !f.bbox || !(now - Date.parse(j.maj) < 18 * 36e5)) return null;
    const i = (f.jours || []).findIndex(x => x.date === jour), b = f.bbox; if (i < 0) return null; let d = null, m = 90;
    for (const x of f.deps) { const e = dkm(v.la, v.lo, b[3] - x.y * (b[3] - b[1]), b[0] + x.x * (b[2] - b[0])); if (e < m) { m = e; d = x; } }
    const own = v.dep && f.deps.find(x => x.code === v.dep); if (own) d = own;
    const k = d && d.niv && d.niv[i], c = k != null && (j.classes || [])[k]; return c ? `${d.nom} · danger ${c.nom}` : null; },
  // dernier rapport hebdomadaire (Smithsonian / USGS) : volcan en éruption signalé cette semaine, nouveau d'abord ; rapport de plus de 12 jours : rien
  volcans({ J, now }) { const L = J.seismes && J.seismes.volcans && J.seismes.volcans.liste; if (!Array.isArray(L)) return null;
    const A = L.filter(x => x && x.etat === 'en éruption' && x.semaine && now - Date.parse(x.rapport) < 12 * 864e5); const x = A.find(y => y.nouveau) || A[0]; return x ? `${x.nom} en éruption` : null; },
  // rivière suivie la plus proche, à 35 km au plus (même règle que le bas de la page ville) : variation signée sur 24 h
  crues({ J, v, now, dkm }) { const j = J.crues, b = j && j.bbox; if (!v || !b || !j.rivieres || !(now - Date.parse(j.maj) < 12 * 36e5)) return null; let r = null, m = 35;
    for (const x of j.rivieres) { const e = dkm(v.la, v.lo, b[3] - x.y * (b[3] - b[1]), b[0] + x.x * (b[2] - b[0])); if (e < m) { m = e; r = x; } }
    if (!r || typeof r.h24 !== 'number') return null; const c = Math.round(r.h24 * 100); return `${r.riviere} à ${r.ville} · ${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)}\u00a0cm en 24\u00a0h`.replace(/ à Le /, ' au ').replace(/ à Les /, ' aux '); } };
// ---------- ordinateur : les 15 cartes ont une pastille (ce que couvre le suivi) et une information ; même règle qu'au-dessus : périmé, absent ou en erreur, la carte garde son titre seul ----------
const EXPL_PORTEE_O = { ...EXPL_PORTEE, vagues: 'Monde', marees: 'France', neige: 'Monde', banquise: 'Pôles', aurores: 'Monde', ciel: 'France', pollens: 'Europe', sable: 'France', planete: 'Monde', oceans: 'Monde' };
const EXPL_ARTICLES_O = ['lire-radar-pluie', 'meteo-10-jours-fiabilite', 'neige-en-chartreuse'];
const explNb = x => String(Math.round(x * 10) / 10).replace('.', ','), explEc = a => `${a > 0 ? '+' : a < 0 ? '−' : ''}${explNb(Math.abs(a))}\u00a0°C par rapport à la normale`, explJours = (d, now) => (now - Date.parse(d + 'T12:00:00Z')) / 864e5, explH = (maj, now) => (now - Date.parse(maj)) / 36e5;
const EXPL_LIGNES_O = {
  seismes(X) { const s = EXPL_LIGNES.seismes(X); return s && s.replace('M\u00a04,5+ en', 'de magnitude 4,5\u00a0ou\u00a0plus en'); },
  feux(X) { const s = EXPL_LIGNES.feux(X), m = s && /^(.+) · danger (.+)$/.exec(s); return m ? `Danger ${m[2]} ${X.enDep ? X.enDep(m[1]) : 'en ' + m[1]}` : null; },
  // rivière la plus proche ; loin de toute rivière suivie, les vigilances orange ou rouge du pays, sinon la nouvelle du jour (« La Garonne monte de 0,6 m en 24 h à Marmande »)
  crues(X) { const j = X.J.crues, l = EXPL_LIGNES.crues(X); if (l || !j || !(explH(j.maj, X.now) < 12)) return l; const c = (j.vigilance && j.vigilance.compte) || {}, n = c.rouge ? 'rouge' : c.orange ? 'orange' : null;
    return n ? `${explPl(c[n], 'tronçon de rivière', 'tronçons de rivière')} en vigilance ${n}` : j.une && j.une.titre || null; },
  // plus hautes vagues des côtes suivies d'ici demain (calcul de moins de 12 h, moment pas encore passé)
  vagues({ J, now }) { const j = J.vagues, c = j && j.cote_max; return c && c.hs > 0 && explH(j.maj, now) < 12 && Date.parse(c.t) > now - 3 * 36e5 ? `Jusqu’à ${explNb(c.hs)}\u00a0m ${c.quand}\u00a0· ${c.nom}` : null; },
  marees({ J, now, jour }) { const j = J.marees, d = j && explH(j.maj, now) < 36 && ((j.coef || {}).jours || []).find(x => x.date === jour); return d && d.max ? `Coefficient ${d.max} aujourd’hui, Manche\u00a0et\u00a0Atlantique` : null; },
  neige({ J, now }) { const h = J.neige && J.neige.hemis && J.neige.hemis.N; return h && h.v > 0 && explJours(h.date || J.neige.date, now) < 3.5 ? `${Math.round(h.v)}\u00a0millions de km² enneigés dans\u00a0l’hémisphère\u00a0Nord` : null; },
  banquise({ J, now }) { const h = J.banquise && J.banquise.poles && J.banquise.poles.N; return h && h.v > 0 && explJours(h.date || J.banquise.date, now) < 3.5 ? `${explNb(h.v)}\u00a0millions de km² en\u00a0Arctique` : null; },
  // Kp mesuré il y a moins de 3 h, sinon le plus fort prévu dans les 24 h (prévision de la NOAA, de moins de 24 h)
  aurores({ J, now }) { const j = J.aurores, k = j && j.kp; if (!k) return null; if (explH(j.maj, now) < 3 && k.actuel != null && k.etat) return `Activité ${k.etat} · Kp\u00a0${Math.round(k.actuel)}`;
    const L = explH(j.maj, now) < 24 ? (k.prev || []).filter(p => { const d = Date.parse(p.t) - now; return d > -3 * 36e5 && d < 864e5; }) : []; return L.length ? `Kp\u00a0${Math.round(Math.max(...L.map(p => p.kp)))} au plus dans les 24\u00a0h` : null; },
  ciel({ lieu }) { return lieu && lieu.ciel ? `${lieu.ciel} · ${lieu.nom}` : null; },
  // plante la plus forte aujourd'hui dans la ville suivie la plus proche (80 km au plus), sinon en France
  pollens({ J, v, jour, dkm }) { const j = J.pollens; if (!j || j.dispo === false || j.date !== jour || !Array.isArray(j.villes)) return null; const nom = n => ((j.niveaux || [])[n] || {}).nom; let b = null, m = 80;
    if (v) for (const x of j.villes) { const e = dkm(v.la, v.lo, x.la, x.lo); if (e < m) { m = e; b = x; } } const n = b ? b.niv : Math.max(...j.villes.filter(x => x.fr).map(x => x.niv || 0)); if (!(n >= 0)) return null;
    return b ? (n ? `Niveau ${nom(n)} à ${b.nom}` : `Pas de pollens à ${b.nom}`).replace(/ à Le /, ' au ').replace(/ à Les /, ' aux ') : n ? `Niveau ${nom(n)} au plus en France` : 'Pas de pollens en France'; },
  sable({ J, now }) { const j = J.sable; return j && j.phrase && explH(j.maj, now) < 12 ? j.phrase : null; },
  planete({ J, now }) { const m = J.planete && J.planete.monde; return m && typeof m.a === 'number' && explJours(m.date, now) < 5.5 ? explEc(m.a) : null; },
  oceans({ J, now }) { const o = J.oceans, z = o && o.zones && o.zones.monde; return z && typeof z.a === 'number' && explJours(o.date, now) < 4.5 ? explEc(z.a) : null; } };
// « Près de chez toi » : trois lignes au plus, une par destination, de la plus notable à la plus courante. lieu : E.lieu() (app.js) ; sansUne : adresse de la une, déjà à côté
const explLocal = (X, sansUne) => { const { J, lieu: R, now } = X; if (!R) return []; const L = (R.pres || []).map(e => [e.k, e.t, e.s, e.h]), ici = '#ville-' + R.id;
  if (R.neige) L.push(['neige', 'Neige à venir', R.neige, ici]);
  if (R.aval && R.aval.n >= 3) L.push(['aval', 'Risque d’avalanche', R.aval.s, '#montagne']);
  if (R.mer && J.marees && Array.isArray(J.marees.ports) && X.dkm) { let p = null, m = 30; for (const x of J.marees.ports) { const e = X.dkm(R.la, R.lo, x.la, x.lo); if (e < m) { m = e; p = x; } } const h = p && [...(p.pm || []).map(q => ['Pleine mer', q]), ...(p.bm || []).map(q => ['Basse mer', q])].filter(q => Date.parse(q[1].h) > now).sort((a, b) => Date.parse(a[1].h) - Date.parse(b[1].h))[0];
    if (h) L.push(['maree', `Marée à ${p.nom}`.replace(/ à Le /, ' au ').replace(/ à Les /, ' aux '), `${h[0]} à ${+h[1].h.slice(11, 13)}\u00a0h\u00a0${h[1].h.slice(14, 16)}${h[1].coef ? ` · coefficient ${h[1].coef}` : ''}`, '#marees-' + p.id]); }
  const c = EXPL_LIGNES.crues(X); if (c) { const [t, s] = c.split(' · '); L.push(['crue', t, s, '#crues']); }
  if (R.ciel) L.push(['ciel', 'Ciel de nuit', R.ciel, '#ciel']);
  if (R.aval && R.aval.n < 3) L.push(['aval', 'Risque d’avalanche', R.aval.s, '#montagne']);
  if (R.pluie) L.push(['pluie', 'Pluie et radar', R.pluie, '#carte']);
  const vu = new Set([sansUne]); return L.filter(l => l[2] && !vu.has(l[3]) && vu.add(l[3])).slice(0, 3); };
/* EXPLR:fin */
(window.EMB_PAGES = window.EMB_PAGES || {}).explorer = E => {
  const { html, useState, useEffect, useRef, XIc, paris, barre } = E;
  const CROIX = html`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
  const IMG = n => 'img/explorer/' + n + '.webp';
  const CSS = `.em-explorer{--pad:16px;--paper:#FCFAF6;--ink:#122542;background:var(--paper);color:var(--ink);font:1rem/1.35 EmDM,Geist,sans-serif;padding:12px var(--pad) 28px;min-height:70vh}
.em-explorer *,.emx-f *{box-sizing:border-box}
.em-in{max-width:720px;margin:0 auto}
.em-explorer .em-ti,.em-explorer h2{margin:0;color:inherit;font-family:inherit;font-style:normal;font-weight:700;border:0;padding:0}
.em-hd{display:flex;align-items:center;gap:7px;min-height:38px;margin-bottom:3px}
.em-hd .em-ti{margin-right:auto;font-size:1.75rem;line-height:1.2;letter-spacing:-1px}
.em-hd button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;border:1px solid #DFE4EB;border-radius:20px;background:#fff;color:#173B67;font:700 .86rem EmDM,Geist,sans-serif;padding:0 12px;cursor:pointer}
.em-hd .em-rg{width:36px;padding:0;border-color:#E6E5E0;color:var(--ink)}
.em-hd [aria-pressed=true]{color:#fff;background:var(--ink);border-color:var(--ink)}
.em-explorer section{margin-top:21px}.em-co>section:first-child{margin-top:9px!important}
.em-explorer section>h2{margin:0 0 11px;font-size:1.26rem;line-height:1.25;letter-spacing:-.7px}
.em-explorer .em-ph>h2{font-size:clamp(17px,5vw,21px)}
.em-fl{display:flex;position:sticky;top:var(--pubh,0px);z-index:3;gap:4px;margin:0 calc(-1*var(--pad));padding:8px var(--pad) 9px;background:var(--paper);overflow-x:auto;scrollbar-width:none}.em-fl::-webkit-scrollbar{display:none}
.em-fl button{flex:1 0 auto;min-height:39px;border:1px solid #E4E9F1;border-radius:99px;background:#fff;color:inherit;padding:6px;font:700 .825rem EmDM,Geist,sans-serif;letter-spacing:-.24px;cursor:pointer}
.em-fl [aria-pressed=true]{color:#fff;background:var(--ink);border-color:var(--ink)}
.em-dk,.em-ot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
.em-st,.em-un{display:flex;position:relative;isolation:isolate;overflow:hidden;flex-direction:column;align-items:flex-start;color:#fff;background:#122542;text-decoration:none}
.em-st{justify-content:flex-end;gap:4px;border-radius:15px;padding:12px;min-height:clamp(128px,36vw,176px)}
.em-st.em-sp{min-height:clamp(110px,30vw,150px)}
.em-lg{grid-column:1/-1}.em-ph .em-lg{min-height:111px}
.em-st>img,.em-un>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.em-st::after,.em-un::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#06162a38,transparent 30%,#06172e61 52%,#03132bf7)}
.em-st.em-sp::after{background:linear-gradient(180deg,transparent 23%,#05192e15 42%,#04182a65 65%,#031329ed)}
.em-nm{font-weight:700;font-size:clamp(1rem,4.38vw,1.26rem);line-height:1.13;letter-spacing:-.4px;text-shadow:0 1px 5px #0618268c;text-wrap:balance}
.em-li{font-size:clamp(12px,3.32vw,15px);line-height:1.2;letter-spacing:-.15px;text-shadow:0 1px 5px #0e132466;text-wrap:pretty}
.em-po{position:absolute;top:9px;left:9px;display:flex;align-items:center;gap:4px;padding:4px 7px;border-radius:30px;background:#03163091;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font-weight:700;font-size:10.5px;line-height:1.3;text-shadow:0 1px 3px #001435}
.em-un{justify-content:center;gap:9px;margin:12px 0 7px;border-radius:18px;padding:17px 18px;min-height:clamp(218px,57vw,272px)}
.em-un::after{background:linear-gradient(90deg,#03152df0,#061b37a6 42%,#04183605 92%),linear-gradient(0deg,#07193133,transparent)}
.em-un>img{object-position:50% 50%}
.em-un small{font-weight:700;font-size:.76rem;letter-spacing:1.1px;color:#FFE79E;text-transform:uppercase}
.em-un strong{font:italic 700 clamp(1.72rem,7.8vw,2.4rem)/1.02 EmFra,Fraunces,Georgia,serif;letter-spacing:-.6px;text-shadow:0 2px 6px #0003;max-width:75%}
.em-un p{margin:0;max-width:215px;font-size:.93rem;line-height:1.28;letter-spacing:-.1px;text-shadow:0 1px 5px #051128bd;text-wrap:pretty}
.em-un b{margin-top:3px;padding:10px 16px;border-radius:99px;background:#FFCD62;color:var(--ink);font-size:.86rem;line-height:1.3}
.em-ot{gap:9px}
.em-ot a{display:flex;align-items:center;gap:10px;min-height:66px;padding:10px 12px;border:1px solid #E0E5EC;border-radius:14px;background:#fff;color:inherit;text-decoration:none;font-weight:700;font-size:.925rem;line-height:1.16;letter-spacing:-.28px}
.em-ot svg{flex:none;color:#155FCE}
.em-ar{border:1px solid #E4E9F1;border-radius:16px;background:#fff;overflow:hidden}
.em-ar a{display:flex;align-items:center;gap:12px;padding:11px;color:inherit;text-decoration:none;font-weight:700;font-size:.95rem;line-height:1.23}.em-ar a+a{border-top:1px solid #E4E9F1}
.em-ar img{flex:none;width:68px;height:53px;border-radius:10px;object-fit:cover}.em-ar svg{flex:none;margin-left:auto;color:#556889}
.em-ta{display:flex;align-items:center;justify-content:center;min-height:44px;color:#0A58D4;text-decoration:none;font-weight:700;font-size:.875rem}
.em-explorer :focus-visible,.emx-f :focus-visible{outline:3px solid #0958D8;outline-offset:2px}.em-fl :focus-visible{outline-offset:-3px}
@media(hover:hover){.em-ot a:hover,.em-ar a:hover{background:#F3F8FF}}
@media(max-width:385px){.em-explorer{--pad:11px}.em-dk{gap:9px}.em-fl button{font-size:.77rem;padding:6px 5px}.em-st{padding:10px 9px}}
@media(max-width:365px){.em-hd{gap:5px}.em-hd button{padding:0 9px}.em-ot a{padding:10px 8px;gap:7px;font-size:.855rem}.em-ot svg{width:20px}.em-un{padding:15px;gap:8px}.em-un p{font-size:.87rem;max-width:197px}}
@media(max-width:350px){.em-fl{gap:3px}.em-fl button{font-size:.75rem;padding:6px 3px}.em-nm{font-size:.98rem}}
@media(min-width:901px){.em-explorer{padding-top:28px;padding-bottom:48px}}
body.emt-o{overflow:hidden}
.emt-f{position:fixed;inset:0 0 calc(64px + env(safe-area-inset-bottom)) 0;z-index:1100;display:flex;align-items:flex-end;background:#04142d73;animation:emt-v .2s}
.emt-p{width:100%;height:calc(100% - env(safe-area-inset-top) - 30px);overflow-y:auto;overscroll-behavior:contain;background:#FCFAF6;border-radius:22px 22px 0 0;outline:0;animation:emt-m .28s cubic-bezier(.2,.8,.2,1)}
@keyframes emt-v{from{opacity:0}}@keyframes emt-m{from{transform:translateY(60%)}}@media(prefers-reduced-motion:reduce){.emt-f,.emt-p{animation:none}}
.em-tir{min-height:100%;padding-top:0}.em-tir .em-hd{position:sticky;top:0;z-index:4;margin:0 calc(-1*var(--pad));padding:20px var(--pad) 6px;background:var(--paper)}
.em-tir .em-hd::before{content:"";position:absolute;top:8px;left:50%;width:44px;height:4px;margin-left:-22px;border-radius:4px;background:#C6CCD6}
.em-tir .em-fl{top:61px}.em-tir .em-un{margin-top:6px}
.emd,.emo,.emo-o{color:#122743;font:400 15px/1.35 EmDM,Geist,sans-serif;letter-spacing:normal;text-align:left;text-shadow:none}.emd *,.emo *,.emo-o *{box-sizing:border-box}
.emd{padding:24px 26px 0}.emd a,.emo a,.emo-o a{color:inherit;text-decoration:none}.emd svg,.emo svg,.emo-o svg{flex:none;display:block}
.emd h2,.emo h1,.emo h2,.emo-o h2{margin:0;padding:0;border:0;color:inherit;font-family:inherit;font-style:normal;font-weight:700}
.emd-g{display:grid;grid-template-columns:24% 22% 19% 25%;justify-content:space-between;padding-bottom:22px}.emd-s .emd-g{grid-template-columns:32% 28% 32%}
.emd h2{font-size:17px;line-height:1.3;letter-spacing:-.4px;margin-bottom:8px}.emd section+section{margin-top:16px}
.emd-i{display:flex;align-items:center;gap:13px;min-height:44px;margin:0 -7px;padding:5px 7px;border-radius:10px;font-size:14.5px;line-height:1.25;letter-spacing:-.2px}
.emd-i img{flex:none;width:52px;height:34px;border-radius:7px;object-fit:cover;background:#1B3350}
.emd .emd-i:hover,.emd .emd-i:focus-visible,.emd .emd-i[aria-current]{background:#E8EFFB;color:#074CB9}
.emd-u{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;gap:9px;min-height:300px;padding:21px;border-radius:15px;background:#0B2138}.emd .emd-u{color:#fff}
.emd-u>img{position:absolute;inset:0;z-index:-2;width:100%;height:100%;object-fit:cover;object-position:62% 50%}.emd-u::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,#001733ee,transparent 95%)}
.emd-u small{margin-bottom:auto;color:#FFE19B;font-weight:700;font-size:11px;line-height:1.4;letter-spacing:1.4px;text-transform:uppercase;text-shadow:0 1px 4px #001733}
.emd-u strong,.emo-u strong{font:italic 700 32px/1 EmFra,Fraunces,Georgia,serif}.emd-u>span{max-width:205px;line-height:1.35}
.emd-u em,.emo-u em{display:flex;align-items:center;border-radius:35px;background:#FFCA60;color:#10243E;font-style:normal;font-weight:700}.emd-u em{gap:9px;margin-top:8px;padding:11px 16px;font-size:14px;line-height:19px}.emd-u:hover em,.emo-u:hover em{background:#FFDF88}
.emd-f{display:flex;align-items:center;flex-wrap:wrap;gap:8px 34px;padding:17px 0;border-top:1px solid #1227431a}.emd-f a{display:flex;align-items:center;gap:8px;min-height:20px;border-radius:6px;font-weight:700;font-size:14px;line-height:20px}.emd-f a:hover{color:#0B5CF0}
.emd .emd-t{position:relative;margin-left:auto;color:#1357BD}.emd-t i{width:8px;height:8px;border-radius:50%;background:#D7263D}
.emd :focus-visible,.emo :focus-visible,.emo-o :focus-visible{outline:3px solid #0958D8;outline-offset:2px}.emd .emd-i:focus-visible{outline-offset:-3px}
@media(max-width:1060px){.emd{padding-inline:20px}.emd-i{gap:10px;font-size:14px}.emd-i img{width:46px;height:32px}.emd-u{padding:17px}.emd-u strong{font-size:28px}.emd-f{column-gap:24px}}
/* page /explorer sur ordinateur */
.emo{background:#FCFAF6;min-height:70vh}.emo-in{max-width:1278px;margin:0 auto;padding:0 24px 30px}
.emo-hd{display:flex;align-items:center;gap:16px;margin:0 0 20px;padding-top:26px}.emo-hd h1{font-size:37px;line-height:1.3;letter-spacing:-1.6px}
.emo-hd button{display:flex;align-items:center;gap:8px;margin-left:auto;padding:10px 18px;border:1px solid #DFDFDE;border-radius:26px;background:#fff;color:inherit;font:700 15px/20px EmDM,Geist,sans-serif;cursor:pointer}.emo-hd button:hover{border-color:#93A9C8}
.emo-l{display:grid;grid-template-columns:2.2fr 1fr;gap:22px}.emo-l.emo-1{grid-template-columns:minmax(0,1fr)}
.emo-u{position:relative;isolation:isolate;overflow:hidden;min-height:285px;padding:34px 38px;border-radius:22px;background:#0B2138}.emo .emo-u{display:block;color:#fff}
.emo-u>img{position:absolute;right:0;top:0;z-index:-2;width:67%;height:100%;object-fit:cover;object-position:50% 14%}.emo-u::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#081E36 0%,#0B2138 33%,transparent 84%)}
.emo-u small{display:block;color:#FFE2A0;font-weight:700;font-size:12px;line-height:20px;letter-spacing:1.55px;text-transform:uppercase}.emo-u small i{margin:0 15px;font-style:normal}
.emo-u strong{display:block;margin:17px 0 9px;max-width:62%;font-size:52px;line-height:1.1;letter-spacing:-1.8px}.emo-u p{margin:0 0 22px;max-width:430px;font-size:17px;line-height:1.45;text-shadow:0 1px 6px #0B2138;text-wrap:pretty}.emo-u em{width:fit-content;gap:12px;padding:13px 20px;font-size:15px;line-height:20px}
.emo-1>.emo-u>img{width:min(67%,620px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 45%);mask-image:linear-gradient(90deg,transparent,#000 45%)}.emo-1>.emo-u::after{background:linear-gradient(90deg,#081E36 0%,#0B2138 33%,transparent 74%)}
.emo-p{display:flex;flex-direction:column;min-width:0;padding:21px 24px 12px;border:1px solid #E7E3DB;border-radius:22px;background:#fff}
.emo h2{font-size:23px;line-height:1.3;letter-spacing:-.8px;margin-bottom:15px}.emo .emo-p h2{margin-bottom:3px}.emo-c{margin-bottom:10px;color:#607081;font-size:14px;line-height:18px}
.emo-p>div:last-child{display:flex;flex:1;flex-direction:column}.emo-p a{display:flex;flex:1;align-items:center;gap:14px;min-height:56px;padding:8px 0;font-weight:700;line-height:1.3}.emo-p a+a{border-top:1px solid #EEE}.emo-p a:hover,.emo-a a:hover{color:#0B5CF0}
.emo-p a>span{min-width:0}.emo-p a small{display:block;color:#526174;font-weight:400;font-size:14px;line-height:1.3}.emo-p a>svg{margin-left:auto;color:#77869B}
.emo-p a>i{display:grid;flex:none;place-items:center;width:40px;height:40px;border-radius:13px;background:#EDF5FF;color:#2469CE}.emo-p .emo-vi{background:#F3EEFC;color:#7350AF}.emo-p .emo-ro{background:#FDEFEA;color:#B8432B}.emo-p .emo-ve{background:#EEF6E6;color:#4E7A22}
.emo-att{min-height:56px;flex:1;margin:8px 0;border-radius:13px;background:#F4F2EC}
.emo-1>.emo-p{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:6px 34px;padding:16px 24px}.emo-1>.emo-p .emo-c{margin:0}.emo-1>.emo-p>div:last-child{flex-direction:row;gap:26px}.emo-1>.emo-p a{flex:1 1 0;min-width:0}.emo-1>.emo-p a+a{border:0}
.emo-fl{display:flex;position:sticky;top:var(--pubh,0px);z-index:3;gap:9px;margin:8px -6px;padding:18px 6px;background:#FCFAF6F7;overflow-x:auto;scrollbar-width:none}.emo-fl::-webkit-scrollbar{display:none}
.emo-fl button{flex:none;padding:10px 18px;border:1px solid #E4E3DF;border-radius:40px;background:#fff;color:inherit;font:700 14px/18px EmDM,Geist,sans-serif;white-space:nowrap;cursor:pointer}.emo-fl button:hover{border-color:#93A9C8}.emo-fl button[aria-pressed=true]{border-color:#102743;background:#102743;color:#fff}
.emo-r{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px 18px}.emo-r section{min-width:0}.emo-r .emo-5,.emo-r .emo-4,.emo-r .emo-w,.emo-r.emo-x section{grid-column:1/-1}
.emo-k{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.emo-5 .emo-k{grid-template-columns:repeat(5,minmax(0,1fr))}.emo-4 .emo-k{grid-template-columns:repeat(4,minmax(0,1fr))}
.emo-t{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:10px;min-height:210px;padding:14px 16px 18px;border-radius:18px;background:#162942}.emo .emo-t{color:#fff}.emo-5 .emo-t{min-height:228px}
.emo-t>img{position:absolute;inset:0;z-index:-2;width:100%;height:100%;object-fit:cover}.emo-t::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,#03152bf7,#041529a6 35%,transparent 73%)}
.emo-b{display:flex;align-items:center;gap:5px;padding:5px 9px;border-radius:20px;background:#0A1C33A6;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font-weight:700;font-size:12px;line-height:16px}
.emo-t strong{display:block;font-size:19px;line-height:1.15;letter-spacing:-.55px;text-shadow:0 1px 5px #03152b80}.emo-t small{display:block;margin-top:5px;font-weight:400;font-size:14px;line-height:1.3;text-shadow:0 1px 5px #03152b80;text-wrap:pretty}
@media(prefers-reduced-motion:no-preference){.emo-t>img{transition:transform .35s}}@media(hover:hover) and (prefers-reduced-motion:no-preference){.emo-t:hover>img{transform:scale(1.055)}}
.emo-a{margin:38px 0 0}.emo-a>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.emo-a a{display:flex;align-items:center;gap:14px;padding:10px 15px 10px 10px;border:1px solid #E5E3DE;border-radius:16px;background:#fff;font-weight:700;line-height:1.35}.emo-a a>svg{margin-left:auto}.emo-a img{flex:none;width:84px;height:74px;border-radius:10px;object-fit:cover;background:#E9E6DF}
.emo-z{display:flex;justify-content:flex-end;margin-top:38px;padding-top:22px;border-top:1px solid #DDD}.emo-z button{display:flex;align-items:center;gap:6px;border:0;background:none;padding:2px;color:#245EB7;font:700 15px/20px EmDM,Geist,sans-serif;cursor:pointer}.emo-z svg{transform:rotate(-90deg)}
.emo-o{width:min(560px,92%);max-height:86vh;padding:24px;border:0;border-radius:18px;background:#fff;overflow:auto;overscroll-behavior:contain}.emo-o::backdrop{background:#0B21376B}
.emo-o>div{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}.emo .emo-o h2{margin:0;font-size:23px;letter-spacing:-.8px}.emo-o>div button{display:grid;place-items:center;width:40px;height:40px;margin:-6px;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}.emo-o>div button:hover{background:#EEF1F5}
.emo-o nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 14px}.emo-o nav a{display:flex;align-items:center;gap:11px;min-height:46px;margin:0 -8px;padding:6px 8px;border-radius:10px;font-weight:700;line-height:1.25}.emo-o nav a:hover{background:#E8EFFB;color:#074CB9}.emo-o nav svg{color:#1357BD}
@media(max-width:1119px){.emo-l{grid-template-columns:1.75fr 1fr}.emo-u{padding:26px}.emo-u strong{font-size:44px;max-width:80%}.emo-p{padding:17px 18px 10px}.emo-5 .emo-k{grid-template-columns:repeat(6,minmax(0,1fr))}.emo-5 .emo-t{grid-column:span 2}.emo-5 .emo-t:nth-child(n+4){grid-column:span 3}.emo-a>div{grid-template-columns:minmax(0,1fr)}.emo-1>.emo-p{grid-template-columns:minmax(0,1fr)}}
body:has(>#app>.emo){background:#FCFAF6}
body:has(>#app>.em-explorer){background:#FCFAF6}
body.emx-o{overflow:hidden}
.emx-f{position:fixed;inset:0;z-index:1200;display:flex;align-items:flex-end;justify-content:center;background:#04142d55;color:#122542;font:1rem/1.35 EmDM,Geist,sans-serif}
.emx-p{width:min(560px,100%);max-height:92dvh;overflow:auto;overscroll-behavior:contain;background:#FCFAF6;border-radius:22px 22px 0 0;outline:0;padding-bottom:calc(14px + env(safe-area-inset-bottom))}
.emx-h{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:12px 9px 3px 16px;background:#FCFAF6;border-bottom:1px solid #E4E9F1}.emx-h::before{content:"";position:absolute;top:8px;left:50%;width:44px;height:4px;margin-left:-22px;border-radius:4px;background:#C6CCD6}
.emx-h h2{flex:1;margin:0;padding:8px 0;font:700 1.25rem/1.2 EmDM,Geist,sans-serif;letter-spacing:-.5px;color:inherit}
.emx-h button{display:grid;place-items:center;width:37px;height:37px;border:1px solid #E4E9F1;border-radius:50%;background:#fff;color:inherit;cursor:pointer}
.emx-c{padding:14px 14px 0}.emx-c>p{margin:0;font-size:.93rem;line-height:1.45}
.emx-a{display:flex;margin:12px 0;padding:8px 0;border:1px solid #E4E9F1;border-radius:15px;background:#fff}.emx-a span{display:grid;justify-items:center;align-content:center;gap:3px;flex:1;min-width:0;font-weight:700;font-size:.7rem}.emx-a .on{color:#0A58D4}.emx-a i{font-style:normal;font-size:1.2rem;line-height:21px;color:#0A58D4}
.emx-l{border:1px solid #E4E9F1;border-radius:16px;background:#fff;overflow:hidden}
.emx-l button{display:flex;align-items:center;gap:12px;width:100%;min-height:45px;padding:10px 15px;border:0;background:none;color:inherit;font:700 .94rem EmDM,Geist,sans-serif;text-align:left;cursor:pointer}.emx-l button+button{border-top:1px solid #E4E9F1}.emx-l svg{color:#234363}
.emx-l b{display:grid;place-items:center;width:23px;height:23px;margin-left:auto;border:1px solid #E4E9F1;border-radius:50%;color:#fff;font-size:.82rem}.emx-l [aria-pressed=true]{background:#EDF5FF}.emx-l [aria-pressed=true] b{background:#0A58D4;border-color:#0A58D4}.emx-l :focus-visible{outline-offset:-3px}
.emx-ok{width:100%;min-height:46px;margin-top:14px;border:0;border-radius:13px;background:#0A58D4;color:#fff;font:700 1rem EmDM,Geist,sans-serif;cursor:pointer}.emx-ok:disabled{background:#68798E;cursor:default}
.emx-rz{width:100%;min-height:44px;border:0;background:none;color:#0A58D4;font:700 .875rem EmDM,Geist,sans-serif;cursor:pointer}
@media(max-width:365px){.emx-a span{font-size:.605rem}}`;
  const css = () => { if (!document.getElementById('css-explorer')) { const s = document.createElement('style'); s.id = 'css-explorer'; s.textContent = CSS; document.head.appendChild(s); } };

  // sujets de la une, validés à la main (Raph) : en ajouter un ici (titre, zone, moment, phrase, image, action, lien, debut, fin, priorite, valide, concerne)
  const V = E.evt, moment = () => { const n = paris(Date.now()), m = paris(V.midi); return n.k === m.k ? (n.h >= 17 ? 'Ce soir' : 'Aujourd’hui') : paris(Date.now() + 864e5).k === m.k ? 'Demain' : m.j; };
  const UNES = [{ titre: 'Tempête ' + V.nom, zone: 'France', moment, phrase: 'Où les rafales seront-elles les plus fortes ?', detail: () => { const m = E.evtMax(); return [...(m ? [`Des rafales jusqu’à ${m.v}\u00a0km/h ${m.ou}.`] : []), 'Où le vent soufflera-t-il le plus fort\u00a0?']; }, image: 'une-tempete-eric', action: 'Suivre la tempête', lien: V.id,
    debut: Date.parse('2026-12-30T00:00+01:00'), fin: V.bd, priorite: 10, valide: true, concerne: () => E.evtPour() }];

  // filtre et position gardés le temps de la visite : on les retrouve en revenant d'un suivi ; l'onglet Explorer de la barre repart de « Tout »
  const CLE = 'embellie-explorer', lit = () => { try { return JSON.parse(sessionStorage.getItem(CLE)) || {}; } catch (e) { return {}; } }, M = Object.assign({ f: -1, y: 0 }, lit());
  const garde = () => { try { sessionStorage.setItem(CLE, JSON.stringify(M)); } catch (e) { /* navigation privée */ } };
  let J0 = null, A0 = null;

  const Tuile = ({ id, large, ligne }) => { const p = EXPL_PORTEE[id]; return html`<a class=${'em-st' + (p ? '' : ' em-sp') + (large ? ' em-lg' : '')} href=${'#' + id}><img src=${IMG(id)} alt="" width="309" height="246" loading="lazy" decoding="async"/>
    ${p && html`<span class="em-po"><${XIc} n=${p === 'France' ? 'map' : 'earth'} s=${12}/>${p}</span>`}<span class="em-nm">${EXPL_TITRES[id]}</span>${p && ligne && html`<span class="em-li">${ligne}</span>`}</a>`; };

  function Reglage({ ferme }) { const [c, setC] = useState(() => barre.lit().slice()), r = useRef(null), N = barre.NOMS, n = 2 - c.filter(Boolean).length;
    useEffect(() => { const a = document.activeElement; document.body.classList.add('emx-o'); r.current && r.current.focus({ preventScroll: true });
      const k = e => { if (e.key === 'Escape') { ferme(); return; } if (e.key !== 'Tab' || !r.current) return; const F = [...r.current.querySelectorAll('button:not(:disabled)')], d = document.activeElement;
        if (e.shiftKey && (d === F[0] || d === r.current)) { e.preventDefault(); F[F.length - 1].focus(); } else if (!e.shiftKey && d === F[F.length - 1]) { e.preventDefault(); F[0].focus(); } };
      document.addEventListener('keydown', k); return () => { document.removeEventListener('keydown', k); document.body.classList.remove('emx-o'); a && a.focus && a.focus({ preventScroll: true }); }; }, []);
    const touche = id => { const l = c.slice(), i = l.indexOf(id), v = l.indexOf(null); if (i >= 0) l[i] = null; else if (v >= 0) l[v] = id; else l[1] = id; setC(l); };
    return html`<div class="emx-f" onClick=${e => { if (e.target === e.currentTarget) ferme(); }}><div class="emx-p" role="dialog" aria-modal="true" aria-labelledby="emx-t" tabindex="-1" ref=${r}>
      <div class="emx-h"><h2 id="emx-t">Personnaliser la barre</h2><button type="button" aria-label="Fermer" onClick=${ferme}>${CROIX}</button></div>
      <div class="emx-c"><p>Désélectionne un raccourci, puis choisis celui qui prendra sa place.</p>
        <div class="emx-a" aria-hidden="true">${['meteo', 'cartes', c[0], c[1], 'explorer'].map((id, i) => html`<span class=${i === 2 || i === 3 ? 'on' : ''}>${id ? html`<${XIc} n=${id === 'cartes' ? 'direct' : id} s=${21} w=${1.8}/>${N[id]}` : html`<i>＋</i>`}</span>`)}</div>
        <div class="emx-l">${barre.CHOIX.map(id => html`<button type="button" key=${id} aria-pressed=${c.includes(id)} onClick=${() => touche(id)}><${XIc} n=${id} s=${22} w=${1.8}/>${id === 'oceans' ? 'Température des océans' : N[id]}<b>${c.includes(id) ? c.indexOf(id) + 1 : ''}</b></button>`)}</div>
        <button type="button" class="emx-ok" disabled=${n > 0} onClick=${() => { barre.pose(c); ferme(); }}>${n > 0 ? `Choisis encore ${n} raccourci${n > 1 ? 's' : ''}` : 'Enregistrer'}</button>
        <button type="button" class="emx-rz" onClick=${() => setC(barre.DEF.slice())}>Rétablir les raccourcis par défaut</button></div></div></div>`; }

  const SUIV = ['cyclones', 'seismes', 'feux', 'crues'];
  // la une du moment, la même partout ; elle apparaît et disparaît à l'heure, sans recharger
  const useUne = () => { const [, maj] = useState(0), now = Date.now(), b = explBorne(UNES, now); useEffect(() => { if (!isFinite(b)) return; const t = setTimeout(() => maj(x => x + 1), Math.min(b - Date.now() + 500, 2147483e3)); return () => clearTimeout(t); }, [b]); return explUne(UNES, now); };
  // données partagées par les présentations en cartes : lignes des suivis (ids : ceux qu'on lit ; ce que le site a déjà en mémoire n'est pas relu) et articles en ligne
  function useMenu(ids = SUIV) { const [J, setJ] = useState(J0 || {}), [A, setA] = useState(A0);
    useEffect(() => { let vu = true; const lis = () => Promise.all(ids.map(id => E.suivi(id).then(j => [id, j]))).then(L => { if (vu) setJ(J0 = { ...J0, ...Object.fromEntries(L) }); });
      lis(); E.artListe().then(j => { if (vu && j) setA(A0 = j.articles.map(a => a.slug)); }); const t = setInterval(() => { if (!document.hidden) lis(); }, 6e5), e = () => lis(); addEventListener('emb-suivi', e); return () => { vu = false; clearInterval(t); removeEventListener('emb-suivi', e); }; }, []);
    const une = useUne(), now = Date.now();
    const X = { J, v: E.ville(), now, jour: new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(now), dkm: E.dkm };
    return { une, X, A, ligne: id => { try { return EXPL_LIGNES[id] ? EXPL_LIGNES[id](X) : null; } catch (e) { console.warn('explorer', id, e); return null; } }, lire: f => (A || []).length ? EXPL_LIRE[f].filter(s => A.includes(s)) : [] }; }
  const outil = id => id === 'cartes' || id === 'stations' || id === 'favoris' ? { href: '#carte', onClick: e => { e.preventDefault(); E.ouvreOutil(id); } } : { href: '#' + id };
  const Une = ({ u }) => html`<a class="em-un" href=${'#' + u.lien}><img src=${IMG(u.image)} alt="" width="358" height="222" fetchpriority="high" decoding="async"/><small>${u.zone} · ${u.moment()}</small><strong>${u.titre}</strong><p>${u.phrase}</p><b>${u.action}</b></a>`;

  // pan : zone qui défile (tiroir) ; sans elle, c'est la page. ferme : bouton Fermer du tiroir
  function Explorer({ pan, ferme }) {
    css(); const vaY = (y, doux) => { const o = { top: y, behavior: doux ? 'smooth' : 'auto' }; pan ? pan.current && pan.current.scrollTo(o) : scrollTo(o); }, litY = () => pan ? pan.current ? pan.current.scrollTop : 0 : scrollY;
    const [f, setF0] = useState(() => { if (window.EMB_EXPL_RAZ) { M.f = -1; M.y = 0; } return M.f; }), [rg, setRg] = useState(false), barreF = useRef(null), { une, ligne, lire: lis } = useMenu();
    const setF = (v, y = 0) => { M.f = v; M.y = y; garde(); setF0(v); };
    useEffect(() => { const y = window.EMB_EXPL_RAZ ? 0 : M.y, cible = pan ? pan.current : window; window.EMB_EXPL_RAZ = false; if (y > 0) { vaY(y); requestAnimationFrame(() => requestAnimationFrame(() => { if (Math.abs(litY() - y) > 4) vaY(y); })); }
      const s = () => { if (pan || E.ancre() === 'explorer') M.y = Math.round(litY()); }, g = () => garde(), z = () => { window.EMB_EXPL_RAZ = false; setF(-1); vaY(0, true); };
      cible.addEventListener('scroll', s, { passive: true }); addEventListener('pagehide', g); addEventListener('emb-explorer-raz', z); return () => { garde(); cible.removeEventListener('scroll', s); removeEventListener('pagehide', g); removeEventListener('emb-explorer-raz', z); }; }, []);
    useEffect(() => { const B = barreF.current, a = B && B.querySelector('[aria-pressed=true]'); if (a) B.scrollLeft = a.offsetLeft + a.offsetWidth / 2 - B.clientWidth / 2; }, [f]);
    const va = v => { setF(f === v ? -1 : v); vaY(0); }, u = f < 0 ? une : null, lire = lis(f), T = pan ? 'h2' : 'h1', B = pan ? 'div' : 'main';
    return html`<${B} class=${'em-explorer' + (pan ? ' em-tir' : '')}><div class="em-in">
      <div key="hd" class="em-hd"><${T} class="em-ti" id=${pan ? 'em-ti' : undefined}>Explorer<//><button type="button" aria-pressed=${f === 5} aria-label="Outils météo" onClick=${() => va(5)}><${XIc} n="toolbox" s=${17}/>Outils</button><button type="button" class="em-rg" aria-label="Personnaliser la barre" aria-haspopup="dialog" onClick=${() => setRg(true)}><${XIc} n="tune" s=${20}/></button>${ferme && html`<button type="button" class="em-rg em-fe" aria-label="Fermer" onClick=${ferme}>${CROIX}</button>`}</div>
      ${u && html`<${Une} key="une" u=${u}/>`}
      <div key="fl" class="em-fl" role="group" aria-label="Thèmes" ref=${barreF}>${[[-1, 'Tout'], ...EXPL_GROUPES.map((g, i) => [i, g[1]])].map(([i, t]) => html`<button type="button" key=${i} aria-pressed=${f === i} onClick=${() => va(i)}>${t}</button>`)}</div>
      <div key="co" class="em-co">${[...explGroupes(f).map(([t, , ids]) => html`<section key=${t} class=${ids.includes('cyclones') ? 'em-ph' : ''}><h2>${t}</h2><div class="em-dk">${ids.map((id, i) => html`<${Tuile} key=${id} id=${id} large=${id === 'crues' || (ids.length === 3 && !i)} ligne=${ligne(id)}/>`)}</div></section>`),
      (f < 0 || f === 5) && html`<section key="outils"><h2>Outils météo</h2><div class="em-ot">${EXPL_OUTILS.map(([id, t]) => html`<a key=${id} ...${outil(id)}><${XIc} n=${id} s=${23} w=${1.8}/><span>${t}</span></a>`)}</div></section>`,
      lire.length > 0 && html`<section key="lire"><h2>Comprendre la météo</h2><div class="em-ar">${lire.map(s => html`<a key=${s} href=${'#article-' + s}><img src=${IMG(EXPL_ARTICLES[s][1])} alt="" width="68" height="53" loading="lazy" decoding="async"/><span>${EXPL_ARTICLES[s][0]}</span><${XIc} n="external" s=${16}/></a>`)}</div><a class="em-ta" href="#articles">Tous les articles</a></section>`].filter(Boolean)}</div>
    </div>${rg && html`<${Reglage} ferme=${() => setRg(false)}/>`}<//>`; }

  // tiroir du téléphone : monte du bas, au-dessus de la barre (qui reste utilisable) ; se ferme par la croix, le fond, Échap, un glissement vers le bas ou le retour du téléphone
  Explorer.Tiroir = function Tiroir({ ferme, suit }) { css(); const r = useRef(null), y0 = useRef(null);
    useEffect(() => { const a = document.activeElement, k = e => { if (e.key === 'Escape' && !document.querySelector('.emx-f')) ferme(); }; document.addEventListener('keydown', k); document.body.classList.add('emt-o'); r.current.focus({ preventScroll: true });
      return () => { document.removeEventListener('keydown', k); document.body.classList.remove('emt-o'); a && a.isConnected && a.focus && a.focus({ preventScroll: true }); }; }, []);
    return html`<div class="emt-f" onClick=${e => { if (e.target === e.currentTarget) ferme(); else if (e.target.closest('a[href]') && !e.ctrlKey && !e.metaKey && !e.shiftKey) suit(); }}><div class="emt-p" role="dialog" aria-labelledby="em-ti" tabindex="-1" ref=${r}
      onTouchStart=${e => { y0.current = r.current.scrollTop <= 0 && !e.target.closest('.em-fl,.emx-f') ? e.touches[0].clientY : null; }} onTouchEnd=${e => { if (y0.current != null && e.changedTouches[0].clientY - y0.current > 90) ferme(); }}><${Explorer} pan=${r} ferme=${ferme}/></div></div>`; };

  // ---------- ordinateur ----------
  // icônes de trait Lucide (licence ISC), chacune en un seul tracé
  const LUC = { fleche: 'M5 12h14M12 5l7 7-7 7', suite: 'M9 18l6-6-6-6', stations: 'M4.9 16.1C1 12.2 1 5.8 4.9 1.9M7.8 4.7a6.14 6.14 0 0 0-.8 7.5M10 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16.2 4.8c2 2 2.26 5.11.8 7.47M19.1 1.9a9.96 9.96 0 0 1 0 14.1M9.5 18h5M8 22l4-11 4 11', favoris: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5', alertes: 'M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326', articles: 'M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z', monde: 'M21.54 15H17a2 2 0 0 0-2 2v4.54M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0', neige: 'M10 20l-1.25-2.5L6 18M10 4 8.75 6.5 6 6M14 20l1.25-2.5L18 18M14 4l1.25 2.5L18 6M17 21l-3-6h-4M17 3l-3 6 1.5 3M2 12h6.5L10 9M20 10l-1.5 2 1.5 2M22 12h-6.5L14 15M4 10l1.5 2L4 14M7 21l3-6-1.5-3M7 3l3 6h4', eau: 'M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', lune: 'M18 5h4M20 3v4M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401', mont: 'M8 3l4 8 5-5 5 15H2L8 3zM4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19', feu: 'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4', vent: 'M12.8 19.6A2 2 0 1 0 14 16H2M17.5 8a2.5 2.5 0 1 1 2 4H2M9.8 4.4A2 2 0 1 1 11 8H2', pollen: 'M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1M10 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M12 10v12M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5ZM12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z', seisme: 'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2', aurore: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4M2 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', maree: 'M21 16l-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16', lieu: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM9.5 10a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', pluie: 'M4 14.9A7 7 0 1 1 15.7 8h1.8a4.500 4.500 0 0 1 2.500 8.240M16 14v6M8 14v6M12 16v6' };
  const Lu = ({ n, s = 19 }) => html`<svg aria-hidden="true" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d=${LUC[n]}/></svg>`;
  const nomG = t => t.replace('Suivi des phénomènes', 'Phénomènes'), ICI = () => E.ancre();
  const Img = ({ n, w, h, tot, cls }) => html`<img class=${cls} src=${IMG(n)} alt="" width=${w} height=${h} loading=${tot ? 'eager' : 'lazy'} decoding="async" fetchpriority=${tot ? 'high' : undefined} onError=${e => { e.currentTarget.style.visibility = 'hidden'; }}/>`;
  const RAC = [['stations', 'Stations météo'], ['favoris', 'Mes favoris'], ['alertes', 'Mes alertes'], ['articles', 'Articles météo']];

  // menu A : on sait où on va, on y va. Une actualité au plus, les 15 rubriques sans chiffre, quatre raccourcis et « Tout Explorer » ; il ne lit aucune donnée. signe : quelque chose
  // se passe près de la ville (pastille du bouton Explorer) ; le détail est en tête de la page Explorer
  Explorer.Deroulant = function Deroulant({ ferme, signe }) { css(); const une = useUne(), G = EXPL_GROUPES, ici = ICI().replace(/^marees-.*/, 'marees');
    const bloc = g => html`<section key=${g[0]}><h2>${nomG(g[0])}</h2>${g[2].map(id => html`<a key=${id} class="emd-i" href=${'#' + id} aria-current=${ici === id ? 'page' : undefined}><${Img} n=${id} w=${52} h=${34} tot/>${EXPL_TITRES[id]}</a>`)}</section>`;
    return html`<div class=${'emd' + (une ? '' : ' emd-s')} onClick=${e => { if (e.target.closest('a[href]') && !e.ctrlKey && !e.metaKey && !e.shiftKey) ferme(); }}>
      <div class="emd-g">${une && html`<a class="emd-u" href=${'#' + une.lien}><${Img} n=${une.image} w=${309} h=${246} tot/><small>${une.zone} · ${une.moment()}</small><strong>${une.titre}</strong><span>${une.phrase}</span><em>${une.action}<${Lu} n="fleche"/></em></a>`}
        ${bloc(G[0])}<div>${bloc(G[1])}${bloc(G[2])}</div><div>${bloc(G[3])}${bloc(G[4])}</div></div>
      <div class="emd-f">${RAC.map(([id, t]) => html`<a key=${id} ...${outil(id)}><${Lu} n=${id}/>${t}</a>`)}<a class="emd-t" href="#explorer" onClick=${e => { if (ICI() === 'explorer') { e.preventDefault(); dispatchEvent(new Event('emb-explorer-raz')); } else window.EMB_EXPL_RAZ = true; }}>${signe && html`<i aria-hidden="true"/>`}Tout Explorer${signe && html`<span class="vh"> (à signaler près de chez toi)</span>`}<${Lu} n="fleche"/></a></div></div>`; };

  // fenêtre « Outils » : les huit outils du téléphone, plus les articles et les suivis hors des 15 rubriques (Tempêtes, Noël)
  function Outils({ ferme }) { const r = useRef(null), f = useRef(ferme); f.current = ferme;
    useEffect(() => { const d = r.current, a = document.activeElement; d.showModal ? d.showModal() : d.setAttribute('open', ''); return () => { if (d.open && d.close) d.close(); if (a && a.isConnected && a.focus) a.focus({ preventScroll: true }); }; }, []);
    return html`<dialog class="emo-o" ref=${r} aria-labelledby="emo-ot" onClose=${() => f.current()} onClick=${e => { if (e.target === r.current) { const b = r.current.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) ferme(); } else if (e.target.closest('a[href]') && !e.ctrlKey && !e.metaKey && !e.shiftKey) ferme(); }}>
      <div><h2 id="emo-ot">Outils</h2><button type="button" aria-label="Fermer" onClick=${ferme}>${CROIX}</button></div>
      <nav aria-label="Outils météo">${EXPL_OUTILS.map(([id, t]) => html`<a key=${id} ...${outil(id)}>${LUC[id] ? html`<${Lu} n=${id} s=${21}/>` : html`<${XIc} n=${id} s=${21} w=${1.8}/>`}${t}</a>`)}<a href="#articles"><${Lu} n="articles" s=${21}/>Articles météo</a>${E.explPlus().map(([id, t]) => html`<a key=${id} href=${'#' + id}><${Lu} n=${id === 'noel' ? 'neige' : 'vent'} s=${21}/>${t}</a>`)}</nav></dialog>`; }

  const PRIC = { vent: ['vent', ''], feu: ['feu', 'emo-ro'], crue: ['eau', ''], air: ['vent', 'emo-ve'], pollen: ['pollen', 'emo-ve'], seisme: ['seisme', 'emo-ro'], aurore: ['aurore', 'emo-vi'], neige: ['neige', ''], aval: ['mont', ''], maree: ['maree', ''], ciel: ['lune', 'emo-vi'], pluie: ['pluie', ''] };
  const TOUS = EXPL_GROUPES.flatMap(g => g[2]).filter(id => id !== 'volcans' && id !== 'ciel');   // volcans : dans le fichier des séismes ; ciel de nuit : prévision du lieu
  function Ordi() { css(); const [f, setF0] = useState(() => { if (window.EMB_EXPL_RAZ) { M.f = -1; M.y = 0; } return M.f > 4 ? -1 : M.f; }), [out, setOut] = useState(false), [pret, setPret] = useState(!!(J0 && J0.oceans)), [, maj] = useState(0), rep = useRef(null), { une, X, A } = useMenu(TOUS);
    const setF = v => { M.f = v; garde(); setF0(v); };
    useEffect(() => { const y = window.EMB_EXPL_RAZ ? 0 : M.y; window.EMB_EXPL_RAZ = false; if (y > 0) { scrollTo(0, y); requestAnimationFrame(() => requestAnimationFrame(() => { if (Math.abs(scrollY - y) > 4) scrollTo(0, y); })); }
      const s = () => { if (ICI() === 'explorer') M.y = Math.round(scrollY); }, g = () => garde(), z = () => { window.EMB_EXPL_RAZ = false; setF(-1); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
      let vu = true; const p = () => { if (vu) setPret(true); }; Promise.all([...TOUS.map(id => E.suivi(id)), E.mont.chargeBRA ? Promise.resolve(E.mont.chargeBRA()).catch(() => null) : null]).then(p, p);   // un seul affichage de « Près de chez toi », une fois tout lu
      const n = () => maj(x => x + 1); addEventListener('emb-page', n); addEventListener('emb-pres', n);
      addEventListener('scroll', s, { passive: true }); addEventListener('pagehide', g); addEventListener('emb-explorer-raz', z); return () => { vu = false; garde(); removeEventListener('scroll', s); removeEventListener('pagehide', g); removeEventListener('emb-explorer-raz', z); removeEventListener('emb-page', n); removeEventListener('emb-pres', n); }; }, []);
    const lieu = E.lieu(X.J), Y = { ...X, v: lieu ? X.v : null, lieu, enDep: E.enDep }, dit = id => { try { const g = EXPL_LIGNES_O[id] || EXPL_LIGNES[id]; return g ? g(Y) : null; } catch (e) { console.warn('explorer', id, e); return null; } };
    let pres = []; try { if (lieu && pret) pres = explLocal(Y, une && '#' + une.lien); } catch (e) { console.warn('explorer, près de chez toi', e); }
    const loc = lieu && (!pret || pres.length > 0), lire = (A || []).length ? EXPL_ARTICLES_O.filter(s => A.includes(s)) : [], ext = h => /^http/.test(h);
    // filtre changé en cours de défilement : le début des résultats revient sous la barre des filtres
    const va = v => { setF(v); const y = rep.current ? rep.current.getBoundingClientRect().top + scrollY : 0; if (scrollY > y) requestAnimationFrame(() => scrollTo(0, y)); };
    return html`<main class="emo"><div class="emo-in"><div class="emo-hd"><h1>Explorer</h1><button type="button" aria-haspopup="dialog" onClick=${() => setOut(true)}><${XIc} n="toolbox" s=${18}/>Outils</button></div>
      ${(une || loc) && html`<div class=${'emo-l' + (une && loc ? '' : ' emo-1')}>
        ${une && html`<a class="emo-u" href=${'#' + une.lien}><${Img} n=${une.image} w=${556} h=${443} tot/><small>À la une<i>/</i>${une.zone}</small><strong>${une.titre}</strong><p>${une.detail ? une.detail().map((x, i) => html`${i ? html`<br/>` : ''}${x}`) : une.phrase}</p><em>${une.action}<${Lu} n="fleche"/></em></a>`}
        ${loc && html`<section class="emo-p" aria-labelledby="emo-pt"><div><h2 id="emo-pt">Près de chez toi</h2><div class="emo-c">${lieu.nom}${lieu.dep && lieu.dep !== lieu.nom ? ' · ' + lieu.dep : ''}</div></div>
          <div>${pret ? pres.map(([k, t, s, h]) => html`<a key=${h + t} href=${h} target=${ext(h) ? '_blank' : undefined} rel=${ext(h) ? 'noopener' : undefined}><i class=${(PRIC[k] || [])[1]}><${Lu} n=${(PRIC[k] || ['lieu'])[0]} s=${22}/></i><span>${t}<small>${s}</small></span><${Lu} n="suite" s=${16}/></a>`) : [0, 1, 2].map(i => html`<div key=${i} class="emo-att"/>`)}</div></section>`}</div>`}
      <div ref=${rep}/><div class="emo-fl" role="group" aria-label="Thèmes">${[[-1, 'Tout'], ...EXPL_GROUPES.map((g, i) => [i, nomG(g[0])])].map(([i, t]) => html`<button type="button" key=${i} aria-pressed=${f === i} onClick=${() => va(i)}>${t}</button>`)}</div>
      <div class=${'emo-r' + (f >= 0 ? ' emo-x' : '')}>${EXPL_GROUPES.map((g, i) => f >= 0 && f !== i ? null : html`<section key=${i} class=${i === 4 ? 'emo-w' : 'emo-' + g[2].length}><h2>${nomG(g[0])}</h2><div class="emo-k">${g[2].map(id => { const l = dit(id), p = EXPL_PORTEE_O[id]; return html`<a key=${id} class="emo-t" href=${'#' + id}><${Img} n=${id} w=${309} h=${246} tot=${i === 0}/><span class="emo-b"><${Lu} n=${p === 'Monde' || p === 'Pôles' ? 'monde' : 'lieu'} s=${14}/>${p}</span><span><strong>${EXPL_TITRES[id]}</strong>${l && html`<small>${l}</small>`}</span></a>`; })}</div></section>`)}</div>
      ${lire.length > 0 && html`<section class="emo-a"><h2>Comprendre la météo</h2><div>${lire.map(s => html`<a key=${s} href=${'#article-' + s}><${Img} n=${EXPL_ARTICLES[s][1]} w=${84} h=${74}/><span>${EXPL_ARTICLES[s][0]}</span><${Lu} n="fleche"/></a>`)}</div></section>`}
      <div class="emo-z"><button type="button" onClick=${() => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const h = document.querySelector('.emo-hd button'); h && h.focus({ preventScroll: true }); }}>Retour en haut<${Lu} n="fleche" s=${17}/></button></div>
    </div>${out && html`<${Outils} ferme=${() => setOut(false)}/>`}</main>`; }

  const Page = () => E.useMob() ? html`<${Explorer}/>` : html`<${Ordi}/>`;
  Page.Tiroir = Explorer.Tiroir; Page.Deroulant = Explorer.Deroulant;
  return Page;
};
