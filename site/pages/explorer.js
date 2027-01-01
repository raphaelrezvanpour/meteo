// menu Explorer V10 (01/01/2027) : tous les suivis en photos, la une du moment, les outils et les articles. Un seul contenu, trois présentations (Raph, 01/01) :
// tiroir sur téléphone (onglet Explorer, Tiroir), menu déroulant sur ordinateur (Deroulant), page entière pour qui arrive par l'adresse /explorer (Explorer).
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
.emd{display:grid;gap:14px 20px;padding:18px 20px 16px;min-height:0;border-radius:inherit}.emd-c{grid-template-columns:272px minmax(0,1fr)}
.em-explorer.emd section,.em-explorer.emd section:first-child{margin:0!important;min-width:0}.emd-r{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:13px 16px}
.emd-5{grid-column:span 6}.emd-4{grid-column:span 4}.emd-2{grid-column:span 2}
.em-explorer.emd h2{margin:0 0 7px;font-size:.95rem;line-height:1.3;letter-spacing:-.25px}
.emd-g{display:grid;gap:9px;grid-template-columns:repeat(2,minmax(0,1fr))}.emd-4 .emd-g{grid-template-columns:repeat(4,minmax(0,1fr))}.emd-5 .emd-g{grid-template-columns:repeat(6,minmax(0,1fr))}
.emd .em-st,.emd .em-st.em-sp{min-height:92px;padding:9px 10px;border-radius:12px;gap:2px}.emd .em-ph .em-st{min-height:124px}.emd .em-lg{grid-column:span 2}
.emd .em-nm{font-size:.95rem;letter-spacing:-.25px}.emd .em-li{font-size:.76rem}.emd .em-po{top:7px;left:7px}
.emd .em-st>img,.emd .em-un>img{transition:transform .3s}@media(hover:hover){.emd .em-st:hover>img,.emd .em-un:hover>img{transform:scale(1.05)}}
.emd-l{display:flex;flex-direction:column;gap:8px;min-width:0}.emd .em-un{flex:1 1 auto;margin:0;min-height:230px;border-radius:14px;padding:16px}.emd .em-un strong{font-size:1.85rem}.emd .em-un>img{object-position:72% 30%}
.emd-l>h2{margin:4px 0 0!important}.emd-p{display:flex;gap:10px;padding:9px 12px;border:1px solid #F3D9B4;border-radius:12px;background:#FFF4E6;color:#5A2C00;text-decoration:none;font-size:.82rem;line-height:1.3}.emd-p i{flex:none;width:9px;height:9px;margin-top:4px;border-radius:50%}.emd-p b{display:block;font-size:.9rem}
.emd-a a{display:block;padding:3.5px 0;color:inherit;text-decoration:none;font-weight:400;font-size:.84rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.emd-a .emd-t{color:#0A58D4;font-weight:700}.emd-a a:hover{text-decoration:underline}
.emd-o{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;padding-top:13px;border-top:1px solid #E9E6DF}.emd-o a{display:flex;flex:1 1 auto;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 12px;border:1px solid #E0E5EC;border-radius:11px;background:#fff;color:inherit;text-decoration:none;font-weight:700;font-size:.82rem;letter-spacing:-.15px;white-space:nowrap}.emd-o svg{flex:none;color:#155FCE}.emd-o a:hover{background:#F3F8FF}
@media(max-width:1180px){.emd-c{grid-template-columns:minmax(0,1fr)}.emd-l{flex-flow:row wrap}.emd .em-un{flex:2 1 340px;min-height:120px;gap:4px;padding:12px 16px}.emd .em-un p{display:none}.emd .em-un>img{object-position:50% 22%}.emd .em-un strong{font-size:1.5rem}.emd-l>h2{display:none}.emd-p{flex:1 1 200px;align-items:flex-start}.emd .em-nm{font-size:.86rem}}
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
  const UNES = [{ titre: 'Tempête ' + V.nom, zone: 'France', moment, phrase: 'Où les rafales seront-elles les plus fortes ?', image: 'une-tempete-eric', action: 'Suivre la tempête', lien: V.id,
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

  // données partagées par les trois présentations : lignes des suivis, articles en ligne, une du moment (qui apparaît et disparaît à l'heure)
  function useMenu() { const [J, setJ] = useState(J0 || {}), [A, setA] = useState(A0), [, maj] = useState(0);
    useEffect(() => { let vu = true; const lis = () => Promise.all(['cyclones', 'seismes', 'feux', 'crues'].map(id => E.suivi(id).then(j => [id, j]))).then(L => { if (vu) setJ(J0 = Object.fromEntries(L)); });
      lis(); E.artListe().then(j => { if (vu && j) setA(A0 = j.articles.map(a => a.slug)); }); const t = setInterval(() => { if (!document.hidden) lis(); }, 6e5), e = () => lis(); addEventListener('emb-suivi', e); return () => { vu = false; clearInterval(t); removeEventListener('emb-suivi', e); }; }, []);
    const now = Date.now(), b = explBorne(UNES, now); useEffect(() => { if (!isFinite(b)) return; const t = setTimeout(() => maj(x => x + 1), Math.min(b - Date.now() + 500, 2147483e3)); return () => clearTimeout(t); }, [b]);
    const X = { J, v: E.ville(), now, jour: new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(now), dkm: E.dkm };
    return { une: explUne(UNES, now), ligne: id => { try { return EXPL_LIGNES[id] ? EXPL_LIGNES[id](X) : null; } catch (e) { console.warn('explorer', id, e); return null; } }, lire: f => (A || []).length ? EXPL_LIRE[f].filter(s => A.includes(s)) : [] }; }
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

  // menu déroulant de l'ordinateur : tout d'un coup d'œil, par thème. pres, TP : « Près de chez toi » et tempête en cours (app.js) ; plus : autres liens de l'ancien menu Suivis
  Explorer.Deroulant = function Deroulant({ ferme, pres = [], TP, plus = [] }) { css(); const { une, ligne, lire } = useMenu(), G = Object.fromEntries(EXPL_GROUPES.map(g => [g[1], g])), L = lire(-1), cote = une || TP || pres.length > 0;
    const bloc = k => html`<section key=${k} class=${'emd-' + G[k][2].length + (k === 'Phénomènes' ? ' em-ph' : '')}><h2>${G[k][0]}</h2><div class="emd-g">${G[k][2].map(id => html`<${Tuile} key=${id} id=${id} large=${id === 'crues'} ligne=${ligne(id)}/>`)}</div></section>`, ext = h => /^http/.test(h);
    return html`<div class=${'em-explorer emd' + (cote ? ' emd-c' : '')} onClick=${e => { if (e.target.closest('a[href]')) ferme(); }}>
      ${cote && html`<div class="emd-l">${une && html`<${Une} u=${une}/>`}${TP && html`<a class="emd-p" href="#tempete"><i style=${`background:${TP.col}`} aria-hidden="true"/><span><b>${TP.titre}</b>${TP.sous}</span></a>`}
        ${pres.length > 0 && html`<h2>Près de chez toi</h2>${pres.map(e => html`<a key=${e.h + e.t} class="emd-p" href=${e.h} target=${ext(e.h) ? '_blank' : undefined} rel=${ext(e.h) ? 'noopener' : undefined}><i style=${`background:${e.col}`} aria-hidden="true"/><span><b>${e.t}</b>${e.s}</span></a>`)}`}</div>`}
      <div class="emd-r">${['Phénomènes', 'Mer', 'Neige', 'Climat', 'Ciel'].map(bloc)}
        <section class="emd-2 emd-a"><h2>Comprendre la météo</h2>${L.map(s => html`<a key=${s} href=${'#article-' + s}>${EXPL_ARTICLES[s][0]}</a>`)}<a class="emd-t" href="#articles">Tous les articles</a></section></div>
      <nav class="emd-o" aria-label="Outils météo">${EXPL_OUTILS.filter(o => o[0] !== 'marees' && o[0] !== 'oceans').map(([id, t]) => html`<a key=${id} ...${outil(id)}><${XIc} n=${id} s=${20} w=${1.8}/><span>${t}</span></a>`)}${plus.map(([t, id]) => html`<a key=${id} href=${'#' + id}><span>${t}</span></a>`)}</nav></div>`; };
  return Explorer;
};
