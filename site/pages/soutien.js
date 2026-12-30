// Mode soutien d'Embellie (20/12, Raph) : écrans #soutenir, #soutien-paiement, #compte (et #compte-mdp-<jeton>, lien « mot de passe oublié »),
// #mon-soutien, #soutien-merci, #conditions-soutien.
// Caché : ces pages n'existent que sur un appareil qui a ouvert une adresse avec ?soutien=1 (voir SOUT dans app.js).
// Choix (Raph, 20/12 soir) : chaque mois (sans engagement) ou une seule fois pour 1 mois, 3 mois ou 1 an ; plus de formule annuelle renouvelée.
// Site : paiement sans quitter Embellie, comme Entre Potes : champs de carte sécurisés de Mollie (Mollie Components) dans notre page ;
// PayPal et Apple Pay ouvrent leur fenêtre puis reviennent sur #soutien-merci ; la banque peut demander une validation (3D Secure).
// Rétractation : 14 jours pour être remboursé en entier depuis « Mon soutien » (comme Entre Potes). Appli : achat Apple / Google par RevenueCat
// (plugin « Purchases » de l'appli, quand une version qui l'embarque sera publiée) ; sans ce plugin, l'appli ne propose pas de payer.
// Serveur : /api/compte et /api/soutien (dépôt embellie, src/lib/soutien/serveur.server.ts).
(() => {
const P = window.EMB_PAGES = window.EMB_PAGES || {};
let LIB = null;
const lib = E => LIB || (LIB = (() => {
  const { html, useState, useEffect, NB, SOUT, NATIF, go, mem, keep, QS, SX_AVANT, SX_COEUR } = E, SCENE = E.SX_SCENE || null, IC = E.SX_IC || [], IC0 = IC[0] || null;
  // en-tête commun (21/12) : la scène du ciel de nuit d'app.js derrière l'icône et le titre
  const Tete = ({ ic, bl, children }) => html`<div class="sx-hd">${SCENE}${ic && html`<span class=${'sx-pi' + (bl ? ' bl' : '')}>${ic}</span>`}<h1>${children}</h1></div>`;
  // paliers (en centimes) : Raph hésite pour le premier (1 €, 1,99 € ou 2 €) : ?p1=100|199|200 pour comparer (retenu sur l'appareil)
  const q1 = QS.get('p1'); if (['100', '199', '200'].includes(q1)) keep('sx-p1', +q1);
  const P1 = mem('sx-p1', 100);
  const MOIS = P1 === 100 ? [100, 200, 350, 500] : [P1, 350, 500];
  // « une seule fois » : montants par durée (mois) ; le serveur refuse tout autre montant
  const FOIS = { 1: MOIS, 3: P1 === 100 ? [300, 600, 1000, 1500] : [600, 1000, 1500], 12: P1 === 100 ? [1000, 2000, 3500, 5000] : [2000, 3500, 5000] };
  const SUGG = { 1: 350, 3: 1000, 12: 3500 };
  // nom de chaque palier (21/12, Raph) : l'ampleur du coup de main, pour que le premier paraisse petit et le conseillé, le bon choix
  const SX_NOMS = [['Petit geste', 'Merci, chaque euro compte'], ['Coup de pouce', 'Tu aides à payer les serveurs'], ['Beau soutien', 'Ce qui fait vraiment avancer Embellie'], ['Grand soutien', 'Pour qu’Embellie grandisse plus vite']];
  const DUREE = { 1: '1 mois', 3: '3 mois', 12: '1 an' };
  const rythmeDe = ch => ch.formule === 'mensuel' ? 'par mois' : ch.formule === 'annuel' ? 'par an' : 'pour ' + (DUREE[ch.mois] || '1 mois');
  const eur = c => (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100)) + NB + '€';
  const dateL = iso => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }); } catch (e) { return ''; } };
  // appli : produits Apple / Google (mêmes identifiants des deux côtés), voir App Store Connect « Soutien Embellie » et Play Console
  const nP = c => c % 100 ? String(c === 350 ? 349 : c) : String(c / 100);
  const produit = ch => 'com.embelliemeteo.app.soutien.' + (ch.formule === 'ponctuel' ? 'ponctuel.' + (ch.mois === 12 ? '12m' : ch.mois === 3 ? '3m' : '1m') : ch.formule === 'annuel' ? 'an' : 'mois') + '.' + nP(ch.montant);
  // clés PUBLIQUES du SDK RevenueCat (projet Embellie) : données par le serveur (/api/compte, secrets Lovable), jamais écrites ici
  const RC = mem('sx-rc', { ios: '', android: '' });
  // suivi (section Soutien de la page privée Visiteurs) : voir sxEv dans app.js
  const EV = (etape, x) => { try { window.EMB_SX && window.EMB_SX(etape, x); } catch (e) {} };
  // plugin natif « Purchases » (RevenueCat) : présent seulement dans les applis qui l'embarquent ; proxy obtenu par registerPlugin (Capacitor 8)
  const aPU = () => { try { const C = window.Capacitor; return !!(NATIF && C && (C.isPluginAvailable ? C.isPluginAvailable('Purchases') : C.Plugins && C.Plugins.Purchases)); } catch (e) { return false; } };
  let PUx = null; const PU = () => PUx || (PUx = (window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('Purchases') : window.Capacitor.Plugins.Purchases));
  const iapPret = () => !!(aPU() && RC[NATIF.os]);
  window.EMB_IAP = iapPret();
  // clés pas encore reçues (1re ouverture de la page) : la page attend la réponse puis se réaffiche (sinon elle disait à tort « mets l'appli à jour »)
  let rcFini = false;
  const rcP = NATIF ? SOUT.api('/api/compte').then(r => { if (r.j && r.j.rc) { Object.assign(RC, r.j.rc); keep('sx-rc', r.j.rc); window.EMB_IAP = iapPret(); } }).finally(() => { rcFini = true; }) : Promise.resolve();
  const ERR = {
    email: 'Cette adresse e-mail ne semble pas valide.', 'mdp-court': 'Le mot de passe doit faire au moins 8 caractères.', 'mdp-faible': 'Ce mot de passe est trop facile à deviner. Allonge-le ou choisis-en un autre, par exemple trois mots à la suite.',
    // refus de la vérification des mots de passe déjà volés ailleurs (30/12 : « ajoute des chiffres ou des lettres » alors qu'il y en avait)
    'mdp-connu': 'Ce mot de passe est trop courant : il figure dans des listes de mots de passe piratés. Essaie plutôt trois mots à la suite.',
    'mdp-lettres': 'Il manque un type de caractère : mets au moins une minuscule, une majuscule, un chiffre et un signe (comme ! ou ?).',
    existe: 'Un compte existe déjà avec cet e-mail : connecte-toi.', identifiants: 'E-mail ou mot de passe incorrect.', 'lien-expire': 'Ce lien a expiré ou a déjà servi : redemande un e-mail.',
    reseau: 'Pas de connexion : réessaie dans un instant.', session: 'Ta session a expiré : reconnecte-toi.', 'deja-appli': 'Ton soutien passe déjà par l’appli : gère-le depuis l’App Store ou Google Play.',
    'dans-appli': 'Ce soutien a été pris dans l’appli : arrête-le depuis l’App Store ou Google Play.', mollie: 'Le paiement n’a pas pu démarrer. Réessaie dans un instant.',
    'pas-pret': 'Le soutien n’est pas encore ouvert.', 'email-pas-pret': 'L’envoi d’e-mail n’est pas encore prêt.',
    refuse: 'Le paiement a été refusé. Vérifie ta carte ou essaie un autre moyen de paiement.', jeton: 'Les informations de la carte n’ont pas pu être lues : réessaie.',
    delai: 'Le délai de 14 jours pour être remboursé est passé. Tu peux toujours arrêter ton soutien.', remboursement: 'Le remboursement n’a pas pu se faire en entier : écris-nous à contact@embelliemeteo.com, on s’en occupe.',
  };
  const err = j => (j && j.erreur === 'mdp-faible' && ERR[{ connu: 'mdp-connu', caracteres: 'mdp-lettres' }[j.raison]]) || ERR[(j && j.erreur) || ''] || 'Un souci est survenu. Réessaie dans un instant.';

  // RevenueCat configuré une seule fois (anonyme pour lire les prix, puis rattaché au compte Embellie au moment d'acheter ou de restaurer)
  let RCU = null;
  const rcPret = async uid => { const Pu = PU();
    if (RCU === null) { await Pu.configure(uid ? { apiKey: RC[NATIF.os], appUserID: uid } : { apiKey: RC[NATIF.os] }); RCU = uid || ''; }
    else if (uid && RCU !== uid) { await Pu.logIn({ appUserID: uid }); RCU = uid; }
    return Pu; };
  // prix affichés dans l'appli : ceux de l'App Store / Google Play (monnaie et arrondis du magasin), sinon nos montants
  const PRIX = {}; let prixP = null;
  const prixMagasin = () => prixP || (prixP = (async () => { try { const Pu = await rcPret((SOUT.ses() || {}).id), ids = [];
    for (const c of MOIS) ids.push(['SUBSCRIPTION', produit({ formule: 'mensuel', montant: c })]);
    for (const k of [1, 3, 12]) for (const c of FOIS[k]) ids.push(['NON_SUBSCRIPTION', produit({ formule: 'ponctuel', montant: c, mois: k })]);
    for (const t of ['SUBSCRIPTION', 'NON_SUBSCRIPTION']) { const r = await Pu.getProducts({ productIdentifiers: ids.filter(x => x[0] === t).map(x => x[1]), type: t });
      for (const p of (r && r.products) || []) if (p.identifier && p.priceString) PRIX[p.identifier.split(':')[0]] = p.priceString; } } catch (e) {} return PRIX; })());
  const prixDe = ch => (NATIF && PRIX[produit(ch)]) || eur(ch.montant);
  async function iap(ch) {
    const x = SOUT.ses(), Pu = await rcPret(x.id);
    // produits achetés directement (pas d'« offre » RevenueCat à tenir à jour) : abonnements, ou achats « une fois »
    const id = produit(ch), r0 = await Pu.getProducts({ productIdentifiers: [id], type: ch.formule === 'ponctuel' ? 'NON_SUBSCRIPTION' : 'SUBSCRIPTION' });
    const pr = ((r0 && r0.products) || []).find(p => p.identifier && p.identifier.split(':')[0] === id);
    if (!pr) throw Object.assign(new Error('produit'), { j: { erreur: 'produit' } });
    const sx = { moyen: NATIF.os === 'ios' ? 'apple' : 'google', formule: ch.formule, montant: String(ch.montant), mois: String(ch.mois || 1) }; EV('paiement_demarre', sx);
    await Pu.purchaseStoreProduct({ product: pr }); EV('paiement_reussi', sx);
    const r = await SOUT.api('/api/soutien', { action: 'synchro-appli' }); if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien });
    go('soutien-merci');
  }
  // suite du choix (compte déjà ouvert) : sur le site, page de paiement d'Embellie (ou simple changement de montant d'un soutien mensuel déjà
  // payé, sans repayer) ; dans l'appli, achat Apple / Google
  async function payer(ch) {
    if (NATIF) { if (!iapPret()) return { erreur: 'appli' };
      await SOUT.maj(); if (SOUT.actif() && ['apple', 'google'].includes((SOUT.etat() || {}).source)) { keep('sx-choix', null); return { erreur: 'deja-appli' }; }   // soutien déjà payé dans l'appli (parfois sur un autre appareil) : jamais un 2e achat
      try { await iap(ch); return null; } catch (e) { EV(e && e.userCancelled ? 'paiement_annule' : 'paiement_echec', { moyen: NATIF.os === 'ios' ? 'apple' : 'google', formule: ch.formule, montant: String(ch.montant) }); return e && e.userCancelled ? null : { erreur: 'appli-achat' }; } }
    const s = SOUT.etat(), change = s && s.actif && s.source === 'mollie' && s.renouvele && ch.formule === 'mensuel';
    if (!change) { keep('sx-choix', ch); go('soutien-paiement'); return null; }
    const r = await SOUT.api('/api/soutien', { action: 'changer', formule: ch.formule, montant: ch.montant, mois: ch.mois });
    if (r.j && r.j.etat) { SOUT.garde({ soutien: r.j.etat }); keep('sx-choix', null); go('mon-soutien'); return null; }
    return r.j || { erreur: 'reseau' };
  }
  // paiement Mollie depuis notre page : carte (jeton des champs sécurisés), PayPal ou Apple Pay
  async function paieMollie(ch, methode, jeton) {
    const sx = { moyen: methode || 'carte', formule: ch.formule, montant: String(ch.montant), mois: String(ch.mois || 1) }; EV('paiement_demarre', sx);
    const r = await SOUT.api('/api/soutien', { action: 'payer', formule: ch.formule, montant: ch.montant, mois: ch.mois, methode, cardToken: jeton || undefined, retour: location.origin + '/soutien-merci?soutien=1' });
    if (r.j && r.j.url) { keep('sx-paie', Date.now()); keep('sx-paie-ev', sx); keep('sx-choix', null); location.href = r.j.url; return null; }
    if (r.j && r.j.paye) { EV('paiement_reussi', sx); if (r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); keep('sx-choix', null); go('soutien-merci'); return null; }
    EV('paiement_echec', sx); return r.j || { erreur: 'reseau' };
  }
  // script de Mollie pour les champs de carte (chargé une seule fois, seulement sur la page de paiement)
  let MJS = null;
  const mollieJs = () => MJS || (MJS = new Promise((ok, ko) => { if (window.Mollie) return ok(window.Mollie);
    const sc = document.createElement('script'); sc.src = 'https://js.mollie.com/v1/mollie.js'; sc.async = true;
    sc.onload = () => window.Mollie ? ok(window.Mollie) : ko(new Error('mollie')); sc.onerror = () => { MJS = null; ko(new Error('mollie')); }; document.head.appendChild(sc); }));

  const CSS = `.sx-pg{max-width:520px;margin:0 auto;padding:22px 20px 40px;font-family:Geist,system-ui,sans-serif;color:#13224A}
.sx-pg h1{font-family:Fraunces,Georgia,serif;font-size:30px;line-height:1.12;letter-spacing:-.01em;margin:10px 0 8px}
.sx-pg .sx-in{color:#33405C;font-size:15px;line-height:1.5}
.sx-chx{display:flex;align-items:center;gap:8px;margin:14px 0 0;padding:12px 14px;border-radius:14px;background:#FFF6E3;font-size:14.5px;color:#33405C}.sx-chx b{color:#0F1D40;font-weight:700}.sx-pg .sx-chx{margin:14px 0 0;line-height:1.3}.sx-chx a{margin-left:auto;color:#1F5BC4;font-weight:600}
.sx-pi{width:44px;height:44px;border-radius:999px;background:#FDEBC8;color:#C7660A;display:inline-flex;align-items:center;justify-content:center}.sx-pi svg{width:22px;height:22px}
.sx-pi.bl{background:#E8EEFC;color:#1F5FD6}
.sx-tog{display:flex;padding:4px;margin:20px 0 14px;border-radius:14px;background:#F1F4F9}
.sx-tog button{flex:1;min-height:42px;border:0;border-radius:10px;background:none;font-size:14px;font-weight:600;color:#4A5875}
.sx-tog button[aria-pressed=true]{background:#fff;color:#13224A;box-shadow:0 1px 3px rgba(19,34,74,.14)}
.sx-dur{display:flex;gap:8px;margin:-4px 0 14px}.sx-dur button{flex:1;min-height:38px;border:1.5px solid #D5DBE6;border-radius:999px;background:#fff;font-size:14px;font-weight:600;color:#4A5875}
.sx-dur button[aria-pressed=true]{border-color:#1F5FD6;color:#1F5FD6;background:#F0F5FF}
.sx-pal{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.sx-pal button{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;min-height:78px;padding:10px;border:1.5px solid #E1E6EF;border-radius:16px;background:#fff;color:#13224A}
.sx-pal button[aria-pressed=true]{border:2px solid #1F5FD6;background:#F0F5FF}
.sx-pal b{font-family:Fraunces,Georgia,serif;font-size:24px}.sx-pal span{font-size:13px;opacity:.8}
.sx-pal em{position:absolute;top:-9px;right:10px;padding:2px 8px;border-radius:999px;background:#F5B841;color:#13224A;font:700 11px Geist,sans-serif}
.sx-avb{display:flex;flex-direction:column;gap:12px;margin:18px 0;padding:16px;border-radius:16px;background:#F7F9FC}
.sx-avb li{display:flex;flex-direction:column;gap:2px}.sx-avb b{font-size:15px}.sx-avb span{font-size:13.5px;color:#4A5875}
.sx-avb em{font-style:normal;margin-left:6px;padding:2px 8px;border-radius:999px;background:#FFF1CF;color:#8A5A00;font-size:11px;font-weight:700}
.sx-cta{display:flex;align-items:center;justify-content:center;width:100%;min-height:54px;border:0;border-radius:14px;background:#1F5FD6;color:#fff;font-size:16px;font-weight:700;text-decoration:none}
.sx-cta[disabled]{opacity:.6}.sx-cta.sec{background:#fff;color:#13224A;border:1.5px solid #C9CED8}
.sx-rs{margin-top:10px;text-align:center;font-size:13px;line-height:1.5;color:#5B6883}
.sx-err{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:#FDECEC;color:#9B1C1C;font-size:14px}
.sx-ok{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:#E8F6EE;color:#14633A;font-size:14px}
.sx-f{display:flex;flex-direction:column;gap:12px;margin-top:20px}
.sx-f label{display:flex;flex-direction:column;gap:6px;font-size:13.5px;font-weight:600}
.sx-f input{height:52px;padding:0 14px;border:1.5px solid #D5DBE6;border-radius:12px;font-size:16px;font-weight:400}
.sx-f input:focus{border-color:#1F5FD6;outline:none;box-shadow:0 0 0 4px rgba(31,95,214,.12)}
.sx-mdp{position:relative}.sx-mdp input{width:100%;padding-right:96px}.sx-mdp button{position:absolute;right:6px;top:6px;height:40px;padding:0 10px;border:0;background:none;color:#1F5FD6;font-weight:600;font-size:14px}
.sx-lk{border:0;background:none;padding:6px 0;color:#1F5FD6;font-weight:600;font-size:14px;text-decoration:underline;text-underline-offset:3px}
.sx-ong{display:flex;gap:4px;margin-top:18px;border-bottom:1px solid #E3E8F0}.sx-ong button{flex:1;min-height:46px;border:0;background:none;font-weight:600;color:#5B6883;box-shadow:none}
.sx-ong button[aria-pressed=true]{color:#13224A;box-shadow:inset 0 -3px 0 #1F5FD6}
.sx-carte{margin-top:18px;padding:18px;border-radius:20px;background:#13224A;color:#fff}.sx-carte small{display:block;font-weight:700;font-size:12px;letter-spacing:.06em;color:#F5B841}
.sx-carte b{display:block;margin:4px 0 6px;font-family:Fraunces,Georgia,serif;font-size:22px}.sx-carte p{color:#C8D2E2;font-size:14px;line-height:1.45}
.sx-bloc{margin-top:22px}.sx-bloc>p{margin:0 0 8px 4px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#5B6883}
.sx-lst{border:1px solid #E6EAF1;border-radius:16px;overflow:hidden}
.sx-lst>*{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;min-height:58px;padding:10px 14px;border:0;border-bottom:1px solid #EEF1F6;background:#fff;text-align:left;text-decoration:none;color:#13224A;font-size:15px;font-weight:600}
.sx-lst>*:last-child{border-bottom:0}.sx-lst span{font-size:13px;font-weight:400;color:#5B6883}
.sx-dg{margin-top:22px;display:flex;flex-direction:column;align-items:flex-start;gap:6px}.sx-dg button{border:0;background:none;padding:6px 4px;font-size:15px;font-weight:600;color:#C0392B}
.sx-dg .sx-mu{color:#5B6883;font-weight:500;font-size:14px;text-decoration:underline}
.sx-conf{margin-top:10px;padding:14px;border-radius:14px;background:#FFF5F4;border:1px solid #F3C7C2}.sx-conf p{font-size:14px;line-height:1.45;margin-bottom:10px}
.sx-dg .sx-conf .sx-cta{width:100%;min-height:50px;padding:0 16px;border-radius:14px;background:#C0392B;color:#fff;font-size:15px;font-weight:700}
.sx-att{display:flex;align-items:center;gap:10px;margin-top:20px;color:#4A5875}.sx-att i{width:18px;height:18px;border-radius:999px;border:2.5px solid #C9D6F0;border-top-color:#1F5FD6;animation:sxr .9s linear infinite}
@keyframes sxr{to{transform:rotate(360deg)}}
.sx-rsm{display:flex;align-items:center;gap:12px;margin-top:18px;padding:14px;border-radius:16px;background:#F7F9FC;border:1px solid #E6EAF1}
.sx-rsm>span:nth-child(2){flex:1;display:flex;flex-direction:column;gap:2px}.sx-rsm b{font-size:16px}.sx-rsm small{font-size:13px;color:#5B6883}
.sx-rsm .sx-pi{width:40px;height:40px;flex:none}
.sx-vert{display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:12px 14px;border-radius:14px;background:#EAF6EF;color:#1C6B3F;font-size:13.5px;font-weight:500;line-height:1.45}
.sx-vert svg{flex:none;margin-top:2px}
.sx-wal{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}.sx-wal.un{grid-template-columns:1fr}
.sx-wal button{height:50px;border:0;border-radius:12px;font-size:17px;font-weight:700}.sx-wal .ap{background:#000;color:#fff;font-family:-apple-system,system-ui,sans-serif}
.sx-wal .pp{background:#FFC439;color:#003087;font-style:italic;font-weight:800}.sx-wal .pp i{color:#0070E0}
.sx-ou{display:flex;align-items:center;gap:12px;margin:16px 0 0;color:#5B6883;font-size:13px}.sx-ou:before,.sx-ou:after{content:"";flex:1;height:1px;background:#E3E8F0}
.sx-cb{display:flex;flex-direction:column;gap:12px;margin-top:16px;padding:16px;border-radius:16px;border:1px solid #E6EAF1}
.sx-cb>div:first-child{display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:15px}
.sx-cb em{font-style:normal;display:inline-flex;gap:5px}.sx-cb em span{padding:3px 6px;border-radius:5px;border:1px solid #E3E8F0;font:800 10px Geist,sans-serif;color:#1A1F71}
.sx-ch{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600}
.sx-ch>div{height:50px;padding:0 14px;display:flex;align-items:center;border:1.5px solid #D5DBE6;border-radius:12px;background:#fff}
.sx-ch>div>div{flex:1;height:22px}.sx-ch.ko>div{border-color:#D64545}
.sx-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sx-acc{display:flex;gap:10px;align-items:flex-start;margin-top:16px;padding:10px 12px;border-radius:12px;font-size:13px;line-height:1.45;color:#33405C;cursor:pointer}
.sx-acc input{flex:none;width:20px;height:20px;margin:1px 0 0;accent-color:#1F5FD6}.sx-acc.ko{background:#FDECEC;color:#9B1C1C}
.sx-pay{margin-top:14px;gap:8px}
.sx-sec{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:8px;font-size:12px;color:#8A94A8}
.sx-jur h2{margin:22px 0 6px;font-size:16px}.sx-jur p{margin:0;font-size:14px;line-height:1.55;color:#33405C}
/* 21/12 : écrans du soutien habillés comme le haut du site (en-tête ciel de nuit + soleil qui se lève, boutons dorés) */
.sx-hd{position:relative;overflow:hidden;margin:-22px -20px 18px;padding:28px 22px 128px;background:radial-gradient(1.2px 1.2px at 12% 18%,rgba(255,255,255,.8),transparent 70%),radial-gradient(1px 1px at 31% 9%,rgba(255,255,255,.6),transparent 70%),radial-gradient(1.4px 1.4px at 57% 22%,rgba(255,255,255,.7),transparent 70%),radial-gradient(1px 1px at 78% 12%,rgba(255,255,255,.55),transparent 70%),radial-gradient(1.3px 1.3px at 91% 30%,rgba(255,255,255,.75),transparent 70%),radial-gradient(1px 1px at 44% 38%,rgba(255,255,255,.45),transparent 70%),linear-gradient(180deg,#0C1838 0%,#1A2D62 46%,#33478A 74%,#6A6398 100%);color:#fff;--sx-sol:#fff}
.sx-hd>*:not(.sx-dc){position:relative}.sx-hd .sx-dc{top:auto;height:150px}
.sx-hd h1{margin:14px 0 0;color:#fff;font-size:31px;text-shadow:0 2px 14px rgba(8,16,40,.35);max-width:22ch}
.sx-hd .sx-pi,.sx-hd .sx-pi.bl{background:rgba(255,255,255,.12);color:#FFCB5C;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);backdrop-filter:blur(4px)}
@media(min-width:761px){.sx-pg>.sx-hd{border-radius:24px;margin:0 -20px 18px}}
.sxm-b .sx-pg:has(>.sx-hd){padding-top:22px}.sxm-b .sx-pg>.sx-hd{margin:-22px -20px 18px;border-radius:0;padding-top:34px}
.sx-cta{gap:9px;background:linear-gradient(180deg,#FFD06A 0%,#F5B23A 100%);color:#13224A;box-shadow:0 10px 24px rgba(240,170,50,.30),inset 0 1px 0 rgba(255,255,255,.55);transition:transform .15s ease,box-shadow .15s ease}
.sx-cta:not([disabled]):hover{transform:translateY(-1px);box-shadow:0 14px 30px rgba(240,170,50,.40),inset 0 1px 0 rgba(255,255,255,.55)}
.sx-cta.sec{box-shadow:none}
.sx-tog{background:#EEF2F8}.sx-tog button[aria-pressed=true]{color:#13224A;box-shadow:0 2px 8px rgba(19,34,74,.12)}
.sx-dur button[aria-pressed=true]{border-color:#E9A320;color:#8A5A00;background:#FFF6E0}
.sx-pal button{transition:border-color .15s,background .15s,transform .15s}.sx-pal button:hover{border-color:#F2C66B}
.sx-pal button[aria-pressed=true]{border:2px solid #F0AE2E;background:linear-gradient(180deg,#FFF9EA,#FFF1CF);box-shadow:0 8px 20px rgba(240,174,46,.20)}
.sx-pal button[aria-pressed=true]::after{content:"";position:absolute;bottom:8px;right:8px;width:18px;height:18px;border-radius:999px;background:#F0AE2E url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 12.5l4 4 8-9' fill='none' stroke='%2313224A' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/12px no-repeat}
.sx-pal em{background:#13224A;color:#FFCB5C}
.sx-pal button{padding:12px 10px 12px}.sx-pal .sx-nm{font-style:normal;font-size:12.5px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:#8A5A00;margin-bottom:2px}
.sx-pal small{margin-top:4px;font-size:12px;line-height:1.3;color:#5B6680;text-align:center}
.sx-avb{gap:10px;padding:0;background:none}
.sx-avb li{flex-direction:row;align-items:flex-start;gap:12px;padding:12px;border-radius:14px;background:#F6F8FC;border:1px solid #EDF1F7}
.sx-avb li>i{flex:none;width:36px;height:36px;border-radius:11px;background:linear-gradient(180deg,#FFE3A8,#FDD27E);color:#7A4A00;display:inline-flex;align-items:center;justify-content:center}
.sx-avb li>div{display:flex;flex-direction:column;gap:2px}
.sx-carte{background:linear-gradient(160deg,#1A2D62,#0F1B3D);box-shadow:0 12px 30px rgba(15,27,61,.25)}
.sx-ong button[aria-pressed=true]{box-shadow:inset 0 -3px 0 #F0AE2E}
.sx-qui{display:flex;align-items:center;gap:12px;margin:-46px 0 16px;position:relative;font-size:15px;line-height:1.4;color:#33405C}
.sx-qui img{flex:none;width:56px;height:56px;border-radius:999px;object-fit:cover;object-position:50% 18%;border:3px solid #fff;box-shadow:0 0 0 2px #F5B23A,0 6px 16px rgba(19,34,74,.25)}
.sx-qui span{padding-top:30px}
.sx-pub{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:12px 14px;border-radius:14px;background:linear-gradient(180deg,#FFF6DE,#FFEFC7);border:1px solid #F6D58E;font-size:15.5px;line-height:1.4;color:#13224A}
/* appli : mentions du magasin (abonnement, renouvellement, conditions) et « Restaurer mes achats » */
.sx-mag{font-size:12.5px;line-height:1.45;color:#5B6680}.sx-mag a{color:#33405C}
.sx-lien{background:none;border:0;padding:6px 0;font:inherit;font-weight:600;color:#1F4FB8;text-decoration:underline;cursor:pointer}
.sx-pub i{flex:none;width:36px;height:36px;border-radius:11px;background:linear-gradient(180deg,#FFD06A,#F5B23A);color:#13224A;display:inline-flex;align-items:center;justify-content:center}.sx-qui b{color:#13224A}`;
  if (!document.getElementById('sx-css')) { const st = document.createElement('style'); st.id = 'sx-css'; st.textContent = CSS; document.head.appendChild(st); }
  const PERSO = html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-4.1 3.4-6.5 7.5-6.5s7.5 2.4 7.5 6.5"/></svg>`;
  const Avant = () => html`<ul class="sx-avb">${SX_AVANT.map(([t, d, b], i) => html`<li>${IC[i] && html`<i aria-hidden="true">${IC[i]}</i>`}<div><b>${t}${b && html`<em>${b}</em>`}</b><span>${d}</span></div></li>`)}</ul>`;
  const OK = html`<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  const CADENAS = html`<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
  // 23/12 (Raph) : paiement d'abord sur le site. Compte « express » créé avec l'e-mail seul juste avant de payer ; le mot de passe se choisit
  // juste après le paiement, ici, sans e-mail à ouvrir (le serveur ne l'accepte que pour ce compte tout neuf, avec la session de ce navigateur)
  const MdpPremier = ({ fin }) => { const [mdp, setMdp] = useState(''), [voir, setVoir] = useState(false), [occ, setOcc] = useState(false), [e, setE] = useState(null);
    const envoie = async ev => { ev.preventDefault(); setE(null); setOcc(true); const r = await SOUT.api('/api/compte', { action: 'premier-mdp', mdp }); setOcc(false);
      if (r.j && r.j.erreur === 'deja-mdp') { keep('sx-mdpc', null); fin && fin(); return; }
      if (!r.j || !r.j.ok) return setE(err(r.j)); SOUT.garde(r.j); keep('sx-mdpc', null); EV('mdp_choisi', {}); fin && fin(); };
    return html`<div class="sx-bloc sx-mdp1"><p>Dernière étape : choisis ton mot de passe</p>
      <form class="sx-f" onSubmit=${envoie}><span class="sx-rs" style="text-align:left;margin:0">Pour retrouver ton soutien sur tes autres appareils (${(SOUT.ses() || {}).email || 'ton e-mail'}). 8 caractères au moins.</span>
        <label>Mot de passe<span class="sx-mdp"><input type=${voir ? 'text' : 'password'} autocomplete="new-password" required minlength="8" value=${mdp} onInput=${x => setMdp(x.target.value)}/><button type="button" onClick=${() => setVoir(!voir)}>${voir ? 'Masquer' : 'Afficher'}</button></span></label>
        <button class="sx-cta" type="submit" disabled=${occ}>${occ ? 'Un instant…' : 'Enregistrer mon mot de passe'}</button></form>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}</div>`; };
  return { MdpPremier, html, useState, useEffect, NB, SOUT, NATIF, go, mem, keep, SX_COEUR, MOIS, FOIS, SUGG, DUREE, rythmeDe, eur, dateL, err, payer, paieMollie, mollieJs, iapPret, PERSO, Avant, OK, CADENAS, SX_NOMS, rcPret, prixMagasin, prixDe, Tete, IC0, aPU, RC, rcP, rcFini: () => rcFini, EV };
})());

// ---------- #soutenir ----------
P.soutenir = E => { const L = lib(E); const { html, useState, useEffect, SOUT, NATIF, go, mem, keep, SX_COEUR, MOIS, FOIS, SUGG, DUREE, rythmeDe, eur, err, payer, iapPret, Avant, OK, IC0, prixMagasin, prixDe, rcPret } = L;
  return function Soutenir() { E.useSout(); const [, bumpP] = useState(0);
    useEffect(() => { if (NATIF && L.aPU()) L.rcP.then(() => iapPret() ? prixMagasin() : null).then(() => bumpP(x => x + 1)); }, []);
    const ch0 = mem('sx-choix', null) || {}, [mode, setMode] = useState(ch0.formule === 'ponctuel' ? 'fois' : 'mois');
    const [duree, setDuree] = useState(FOIS[ch0.mois] && ch0.formule === 'ponctuel' ? ch0.mois : 1), liste = mode === 'mois' ? MOIS : FOIS[duree];
    const sugg = mode === 'mois' ? SUGG[1] : SUGG[duree];
    const [m, setM] = useState(ch0.montant || SUGG[1]), [occ, setOcc] = useState(false), [e, setE] = useState(null);
    useEffect(() => { if (!liste.includes(m)) setM(liste.includes(sugg) ? sugg : liste[0]); }, [mode, duree]);
    useEffect(() => { document.title = 'Soutenir Embellie'; L.EV('page_vue'); }, []);
    const ch = { formule: mode === 'mois' ? 'mensuel' : 'ponctuel', montant: m, mois: mode === 'mois' ? 1 : duree };
    const [mel, setMel] = useState(''), express = !NATIF && !SOUT.ses();
    const go2 = async ev => { if (ev && ev.preventDefault) ev.preventDefault(); setE(null); keep('sx-choix', ch); L.EV('montant_choisi', { formule: ch.formule, montant: String(ch.montant), mois: String(ch.mois || 1), compte: SOUT.ses() ? 'oui' : 'non' });
      if (!SOUT.ses() && NATIF) { go('compte'); return; }
      if (!SOUT.ses()) { const email = mel.trim(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { setE('Indique ton adresse e-mail.'); return; }
        setOcc(true); const r0 = await SOUT.api('/api/compte', { action: 'express', email });
        if (r0.j && r0.j.erreur === 'existe') { setOcc(false); keep('sx-ong', { onglet: 'connexion', email }); setE('existe'); return; }
        if (!r0.j || !r0.j.ok) { setOcc(false); setE(err(r0.j)); return; }
        SOUT.garde(r0.j, email); keep('sx-mdpc', 1); L.EV('compte_express', {}); }
      setOcc(true); const r = await payer(ch); setOcc(false);
      if (r) setE(r.erreur === 'appli' ? 'Cette version de l’appli ne permet pas encore de soutenir : mets-la à jour.' : r.erreur === 'appli-achat' ? 'L’achat n’a pas abouti. Réessaie dans un instant.' : err(r)); };
    if (SOUT.actif() && (SOUT.etat() || {}).statut !== 'echec' && !mem('sx-choix', null) && !E.QS.get('changer')) return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Merci, tu soutiens déjà Embellie</${L.Tete}><p class="sx-in">Tu peux changer de montant depuis ton espace.</p><p style="margin-top:20px"><a class="sx-cta" href="#mon-soutien">Mon soutien</a></p></main>`;
    if (NATIF && L.aPU() && !L.RC[NATIF.os]) return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Aide Embellie à grandir</${L.Tete}><p class="sx-in">${L.rcFini() ? 'Pas de connexion : réessaie dans un instant.' : 'Un instant…'}</p></main>`;
    if (NATIF && !iapPret()) return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Aide Embellie à grandir</${L.Tete}><p class="sx-in">Le soutien arrive bientôt dans l’appli : il faudra la mettre à jour depuis ${NATIF.os === 'ios' ? 'l’App Store' : 'Google Play'}.</p></main>`;
    return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Aide Embellie à grandir</${L.Tete}>
      <p class="sx-qui"><img src="img/fondateur.webp" srcset="img/fondateur@2x.webp 2x" alt="" width="48" height="48" decoding="async"/><span><b>Embellie, c’est Raphaël</b>, depuis la Chartreuse.</span></p>
      <p class="sx-pub"><i aria-hidden="true">${IC0}</i><span>En échange : <b>plus aucune pub</b>, sur le site comme dans l’appli.</span></p>
      <p class="sx-in">Ton soutien paie l’hébergement, les données météo, les nouveautés et les corrections. Embellie reste gratuit pour tout le monde.</p>
      <div class="sx-tog" role="group" aria-label="Type de soutien">${[['mois', 'Chaque mois'], ['fois', 'Une seule fois']].map(([k, t]) => html`<button type="button" aria-pressed=${mode === k} onClick=${() => setMode(k)}>${t}</button>`)}</div>
      ${mode === 'fois' && html`<p style="margin:0 0 8px;font-size:13.5px;font-weight:600">Pour combien de temps${E.NB}?</p><div class="sx-dur" role="group" aria-label="Durée">${[1, 3, 12].map(k => html`<button type="button" aria-pressed=${duree === k} onClick=${() => setDuree(k)}>${DUREE[k]}</button>`)}</div>`}
      <div class="sx-pal" role="group" aria-label="Montant">${liste.map((c, i) => { const nm = L.SX_NOMS[i + 4 - liste.length] || []; return html`<button type="button" aria-pressed=${m === c} onClick=${() => setM(c)}>${nm[0] && html`<i class="sx-nm">${nm[0]}</i>`}<b>${prixDe({ ...ch, montant: c })}</b><span>${rythmeDe({ ...ch, montant: c })}</span>${nm[1] && html`<small>${nm[1]}</small>`}${c === sugg && html`<em>Suggéré</em>`}</button>`; })}</div>
      <p class="sx-vert">${OK}<span>${mode === 'fois' ? 'Un seul paiement, rien n’est prélevé ensuite. Tu pourras soutenir à nouveau quand tu veux.' : (NATIF ? `Sans engagement : tu l’arrêtes quand tu veux depuis ${NATIF.os === 'ios' ? 'les réglages de ton compte Apple' : 'Google Play'}.` : 'Sans engagement : tu arrêtes quand tu veux, en un clic, depuis « Mon soutien ».')}</span></p>
      <${Avant}/>
      ${express && html`<form class="sx-f sx-mel" onSubmit=${go2}><label>Ton adresse e-mail<input type="email" autocomplete="email" inputmode="email" required value=${mel} onInput=${x => setMel(x.target.value)} placeholder="toi@exemple.fr"/></label></form>`}
      <button type="button" class="sx-cta" disabled=${occ} onClick=${go2}>${occ ? 'Un instant…' : `Soutenir · ${prixDe(ch)} ${rythmeDe(ch)}`}</button>
      ${e && html`<p class="sx-err" role="alert">${e === 'existe' ? html`Tu as déjà un compte avec cet e-mail. <a href="#compte" style="color:inherit;font-weight:700">Connecte-toi</a> pour continuer (ton choix est gardé).` : e}</p>`}
      <p class="sx-rs">${NATIF ? `Paiement par ${NATIF.os === 'ios' ? 'l’App Store' : 'Google Play'}.` : 'Paiement sécurisé sur Embellie, par carte, PayPal ou Apple Pay.'}</p>
      ${NATIF && html`<p class="sx-rs sx-mag">${mode === 'mois' ? `Abonnement mensuel de ${prixDe(ch)}, renouvelé automatiquement chaque mois tant que tu ne l’arrêtes pas, au moins 24${E.NB}h avant la date de renouvellement, depuis ${NATIF.os === 'ios' ? 'les réglages de ton compte Apple (Abonnements)' : 'Google Play (Abonnements)'}. Le paiement est débité sur ton compte ${NATIF.os === 'ios' ? 'Apple' : 'Google'} à la confirmation.` : `Achat unique de ${prixDe(ch)} pour ${ch.mois === 12 ? '1 an' : ch.mois === 3 ? '3 mois' : '1 mois'}, sans renouvellement.`} <a href="#conditions-soutien">Conditions du soutien</a> · <a href="#confidentialite">Confidentialité</a>${NATIF.os === 'ios' ? html` · <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener">Conditions d’utilisation (EULA)</a>` : ''}</p>
      <p class="sx-rs"><button type="button" class="sx-lien" disabled=${occ} onClick=${async () => { setE(null); setOcc(true); try { const x = SOUT.ses(); const Pu = await rcPret(x && x.id); await Pu.restorePurchases(); if (x) { const r = await SOUT.api('/api/soutien', { action: 'synchro-appli' }); if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); } setE(SOUT.actif() ? 'Ton soutien est bien retrouvé : merci !' : x ? 'Aucun achat à restaurer sur ce compte.' : 'Connecte-toi d’abord à ton compte pour retrouver ton soutien.'); } catch (er) { setE('La vérification n’a pas abouti. Réessaie dans un instant.'); } setOcc(false); }}>Restaurer mes achats</button></p>`}
      ${!SOUT.ses() && (NATIF ? html`<p class="sx-rs">Tu créeras ton compte juste après : ton e-mail et un mot de passe, pour retrouver ton soutien sur tous tes appareils.</p>`
        : html`<p class="sx-rs">Ton e-mail sert à ton reçu et à retrouver ton soutien. Tu choisiras ton mot de passe juste après le paiement. Déjà un compte ? <a href="#compte" onClick=${() => keep('sx-ong', { onglet: 'connexion', email: mel.trim() })}>Connecte-toi</a></p>`)}</main>`; };
};

// ---------- #soutien-paiement (site seulement : carte dans notre page, PayPal, Apple Pay) ----------
P['soutien-paiement'] = E => { const L = lib(E); const { html, useState, useEffect, SOUT, NATIF, go, mem, SX_COEUR, eur, rythmeDe, err, paieMollie, mollieJs, CADENAS } = L; const { useRef } = E;
  return function Paiement() { E.useSout();
    const ch = mem('sx-choix', null), [moy, setMoy] = useState(null), [pret, setPret] = useState(false), [occ, setOcc] = useState(false), [e, setE] = useState(null);
    const [acc, setAcc] = useState(false), [accKo, setAccKo] = useState(false), [ok, setOk] = useState({}), [ko, setKo] = useState({}), refs = { cardHolder: useRef(null), cardNumber: useRef(null), expiryDate: useRef(null), verificationCode: useRef(null) };
    const mo = useRef(null);
    useEffect(() => { document.title = 'Paiement · Embellie';
      if (NATIF || !ch) { go('soutenir', true); return; } if (!SOUT.ses()) { go('compte', true); return; }
      let fini = false, comps = [];
      SOUT.api('/api/soutien', { action: 'moyens', formule: ch.formule, montant: ch.montant }).then(async r => { if (fini) return;
        if (!r.j || !r.j.ok) { setE(err(r.j)); setMoy([]); return; } setMoy(r.j.moyens || []);
        try { const M = await mollieJs(); if (fini) return; const m = M(r.j.profil, { locale: 'fr_FR', testmode: !!r.j.test }); mo.current = m;
          const st = { styles: { base: { color: '#13224A', fontSize: '16px', fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif', '::placeholder': { color: '#8A94A8' } }, invalid: { color: '#D64545' } } };
          Object.keys(refs).forEach(k => { const c = m.createComponent(k, st); c.mount(refs[k].current); c.addEventListener('change', x => { setOk(o => ({ ...o, [k]: !!(x && x.valid) })); setKo(o => ({ ...o, [k]: !!(x && x.error && x.touched) })); }); comps.push(c); });
          setPret(true);
        } catch (x) { setE('Les champs de carte n’ont pas pu se charger. Vérifie ta connexion, ou paie avec PayPal.'); } });
      return () => { fini = true; comps.forEach(c => { try { c.unmount(); } catch (x) {} }); }; }, []);
    if (!ch || NATIF) return null;
    const rythme = rythmeDe(ch), montant = eur(ch.montant), carteOk = pret && Object.keys(refs).every(k => ok[k]);
    const verif = () => { if (acc) return true; setAccKo(true); setE('Coche la case pour accepter les conditions du soutien.'); return false; };
    const lance = async (methode, jeton) => { setOcc(true); const r = await paieMollie(ch, methode, jeton); setOcc(false); if (r) setE(err(r)); };
    const carte = async () => { setE(null); if (!verif()) return; if (!carteOk) { setE('Vérifie les informations de ta carte.'); return; }
      setOcc(true); let t; try { t = await mo.current.createToken(); } catch (x) { t = { error: x }; } setOcc(false);
      if (!t || !t.token) { setE((t && t.error && t.error.message) || err({ erreur: 'jeton' })); return; } lance('creditcard', t.token); };
    const autre = m => { setE(null); if (verif()) lance(m); };
    let ap = false; try { ap = !!(moy && moy.includes('applepay') && window.ApplePaySession && window.ApplePaySession.canMakePayments()); } catch (x) {}
    const pp = !!(moy && moy.includes('paypal'));
    const fin = ch.formule === 'mensuel' ? (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }); })() : null;
    const champ = (k, t) => html`<label class=${'sx-ch' + (ko[k] ? ' ko' : '')}>${t}<div><div ref=${refs[k]}/></div></label>`;
    return html`<main class="sx-pg"><${L.Tete} ic=${CADENAS}>Finaliser ton soutien</${L.Tete}>
      <div class="sx-rsm"><span class="sx-pi">${SX_COEUR}</span><span><b>${montant} ${rythme}</b><small>${ch.formule === 'mensuel' ? 'Sans pub · sans engagement' : 'Sans pub · un seul paiement'}</small></span><a class="sx-lk" href="#soutenir">Modifier</a></div>
      ${(ap || pp) && html`<div class=${'sx-wal' + (ap && pp ? '' : ' un')}>${ap && html`<button type="button" class="ap" disabled=${occ} onClick=${() => autre('applepay')}>Apple Pay</button>`}${pp && html`<button type="button" class="pp" disabled=${occ} onClick=${() => autre('paypal')}>Pay<i>Pal</i></button>`}</div><p class="sx-ou">ou par carte</p>`}
      <div class="sx-cb"><div>Carte bancaire<em><span>VISA</span><span style="color:#EB001B">MC</span><span style="color:#1F5FD6">CB</span></em></div>
        ${!pret && !e && html`<p class="sx-att" style="margin:0"><i aria-hidden="true"/>Chargement des champs sécurisés…</p>`}
        <div style=${pret ? '' : 'position:absolute;left:-9999px'}>${champ('cardHolder', 'Nom sur la carte')}<div style="height:12px"/>${champ('cardNumber', 'Numéro de carte')}<div style="height:12px"/><div class="sx-2">${champ('expiryDate', 'Expiration')}${champ('verificationCode', 'Code (CVC)')}</div></div></div>
      <label class=${'sx-acc' + (accKo && !acc ? ' ko' : '')}><input type="checkbox" checked=${acc} onChange=${x => { setAcc(x.target.checked); setAccKo(false); }}/><span>J’accepte les <a href="#conditions-soutien">conditions du soutien</a> et la <a href="#confidentialite">politique de confidentialité</a>.</span></label>
      <button type="button" class="sx-cta sx-pay" disabled=${occ} onClick=${carte}>${CADENAS}${occ ? 'Un instant…' : `Payer ${montant} ${rythme}`}</button>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}
      <p class="sx-rs">${fin ? `Prochain paiement vers le ${fin}. Tu arrêtes quand tu veux depuis « Mon soutien ». ` : 'Un seul paiement, rien n’est prélevé ensuite. '}Ta banque peut te demander une validation.</p>
      <p class="sx-sec">${CADENAS}Paiement sécurisé par Mollie · Embellie ne voit jamais ta carte</p></main>`; };
};

// ---------- #conditions-soutien ----------
P['conditions-soutien'] = E => { const L = lib(E); const { html, useEffect } = L;
  const T = [['Qui sommes-nous', 'Embellie est fait par Raphaël, depuis Saint-Pierre-de-Chartreuse, et édité par sa société Happy Tribe (voir les mentions légales). Contact : contact@embelliemeteo.com.'],
    ['Ce que tu soutiens', 'Le soutien est une contribution volontaire au fonctionnement d’Embellie. En échange, tu profites d’Embellie sans publicité, sur le site et dans l’appli, avec ton compte, pendant toute la durée payée. Les nouveautés réservées aux soutiens (comme l’accueil personnalisable) arrivent au fil du temps. La météo reste gratuite pour tout le monde.'],
    ['Chaque mois', 'Le montant choisi est prélevé chaque mois, à la date anniversaire du premier paiement, sans engagement de durée. Tu peux arrêter à tout moment, en un clic, depuis « Mon soutien » : aucun autre paiement n’est pris, et tes avantages restent actifs jusqu’à la fin du mois déjà payé. Tu peux aussi changer de montant : le nouveau montant s’applique au paiement suivant.'],
    ['Une seule fois', 'Un paiement unique pour 1 mois, 3 mois ou 1 an. Rien n’est prélevé ensuite et rien ne se renouvelle. Si tu soutiens de nouveau avant la fin, la nouvelle durée s’ajoute à la précédente.'],
    ['Prix', 'Les montants sont indiqués en euros, toutes taxes comprises, avant le paiement.'],
    ['Paiement', 'Sur le site, le paiement passe par Mollie B.V. (carte bancaire, PayPal ou Apple Pay), prestataire de paiement agréé : Embellie ne voit ni ne garde les numéros de ta carte. Ta banque peut te demander une validation (3D Secure). Dans l’appli Embellie, le paiement passe par l’App Store (Apple) ou Google Play, selon leurs propres conditions ; tu gères alors ton soutien depuis ton compte Apple ou Google.'],
    ['Droit de rétractation', 'Tu disposes de 14 jours après ton paiement pour changer d’avis, sans avoir à te justifier. Pour l’exercer, utilise la fonction « Se rétracter (14 jours) » dans « Mon soutien », puis « Confirmer ma rétractation » : tu reçois aussitôt un accusé de réception horodaté par e-mail. Tu peux aussi nous écrire à contact@embelliemeteo.com. Tu es remboursé en entier, sur le moyen de paiement utilisé, sous 14 jours au plus (si tu t’es déjà rétracté d’un soutien précédent, seuls les jours non utilisés sont remboursés, comme le permet l’article L221-25 du Code de la consommation). Pour un soutien mensuel, c’est le premier paiement qui est remboursé et l’abonnement est arrêté : plus aucun prélèvement. Les avantages s’arrêtent aussitôt. Pour un soutien pris dans l’appli, le remboursement se demande à Apple ou à Google, selon leurs règles.'],
    ['Paiement refusé', 'Si un prélèvement mensuel échoue, tes avantages restent actifs quelques jours, le temps de régler le souci ; sans nouveau paiement, ils s’arrêtent ensuite.'],
    ['Ton compte', 'Le soutien est lié à ton compte Embellie (ton e-mail et un mot de passe), pour le retrouver sur tous tes appareils. Tu peux supprimer ton compte à tout moment depuis « Mon soutien » : le soutien mensuel est alors arrêté. Ce que nous faisons de tes données est décrit dans la politique de confidentialité.'],
    ['Évolution d’Embellie', 'Nous faisons de notre mieux pour qu’Embellie fonctionne bien et sans interruption, sans pouvoir le garantir à tout instant. Si nous devions arrêter le soutien ou Embellie, les soutiens mensuels seraient arrêtés et ne seraient plus prélevés.'],
    ['Litiges', 'Ces conditions sont soumises au droit français. En cas de souci, écris-nous d’abord : on cherche toujours une solution. Tu peux aussi recourir gratuitement à un médiateur de la consommation ou à la plateforme européenne de règlement des litiges.']];
  return function Conditions() { useEffect(() => { document.title = 'Conditions du soutien · Embellie'; }, []);
    return html`<main class="sx-pg sx-jur"><h1>Conditions du soutien</h1>${T.map(([t, x]) => html`<h2>${t}</h2><p>${x}</p>`)}<p style="margin-top:22px;font-size:12.5px;color:#8A94A8">Version du 20 décembre 2026</p></main>`; };
};

// ---------- #compte (connexion, création, mot de passe oublié, nouveau mot de passe) ----------
P.compte = E => { const L = lib(E); const { html, useState, useEffect, SOUT, go, mem, keep, err, payer, PERSO } = L;
  return function Compte({ jeton }) { E.useSout();
    // lien « Choisir mon mot de passe » de l'e-mail de remerciement (compte express) : /compte?oubli=<e-mail> ouvre « mot de passe oublié », e-mail rempli
    const [o0] = useState(() => { const o = mem('sx-ong', null); keep('sx-ong', null); const q = E.QS.get('oubli'); if (q && !jeton) return { onglet: 'oubli', email: q.includes('@') ? q : '' }; return o || {}; });
    const [onglet, setOng] = useState(jeton ? 'nouveau' : o0.onglet || (mem('sx-choix', null) ? 'inscription' : 'connexion'));
    const [email, setEmail] = useState(o0.email || ''), [mdp, setMdp] = useState(''), [voir, setVoir] = useState(false), [occ, setOcc] = useState(false), [e, setE] = useState(null), [ok, setOk] = useState(null);
    useEffect(() => { document.title = 'Mon compte Embellie'; if (SOUT.ses() && !jeton) go('mon-soutien', true); }, []);
    // 22/12 : à la connexion sur un 2e appareil, l'achat choisi était relancé alors que la personne soutenait déjà (35 € redemandés) : on relit d'abord
    // l'état du soutien ; s'il est actif, le choix est oublié et rien n'est acheté (un compte tout juste créé n'a pas encore de soutien)
    const suite = async () => { if (onglet !== 'inscription') await SOUT.maj(); if (onglet !== 'inscription' && SOUT.actif()) { keep('sx-choix', null); go('mon-soutien'); return; }
      const ch = mem('sx-choix', null); if (ch) { const r = await payer(ch); if (r) { go('soutenir'); return; } keep('sx-choix', null); return; } go('mon-soutien'); };
    const envoie = async ev => { ev.preventDefault(); setE(null); setOk(null); setOcc(true);
      const a = onglet === 'oubli' ? { action: 'oubli', email } : onglet === 'nouveau' ? { action: 'nouveau-mdp', jeton, mdp } : { action: onglet, email, mdp };
      const r = await SOUT.api('/api/compte', a); setOcc(false);
      if (!r.j || !r.j.ok) return setE(err(r.j));
      if (onglet === 'oubli') return setOk('Si un compte existe avec cette adresse, tu vas recevoir un e-mail pour choisir un nouveau mot de passe (pense à regarder dans les indésirables).');
      SOUT.garde(r.j, email); if (onglet === 'inscription') SOUT.maj(); setOcc(true); await suite(); setOcc(false); };
    // soutien déjà choisi : la page le rappelle et dit pourquoi il faut un compte (30/12 : « Pas besoin de compte pour la météo » faisait croire le contraire)
    const choix = jeton ? null : mem('sx-choix', null);
    const titre = { connexion: 'Connecte-toi', inscription: 'Crée ton compte', oubli: 'Mot de passe oublié', nouveau: 'Nouveau mot de passe' }[onglet];
    return html`<main class="sx-pg"><${L.Tete} ic=${PERSO} bl>${titre}</${L.Tete}>
      <p class="sx-in">${onglet === 'oubli' ? 'Indique ton e-mail : on t’envoie un lien pour choisir un nouveau mot de passe.' : onglet === 'nouveau' ? 'Choisis ton nouveau mot de passe (8 caractères au moins).' : choix ? (onglet === 'inscription' ? 'Dernière étape avant le paiement : ton compte garde ton soutien et coupe la pub sur tous tes appareils.' : 'Connecte-toi pour continuer vers le paiement : ton choix est gardé.') : 'Ton compte garde ton soutien et coupe la pub sur tous tes appareils.'}</p>
      ${choix && (onglet === 'connexion' || onglet === 'inscription') && html`<p class="sx-chx"><span>Ton soutien</span><b>${L.prixDe(choix)} ${L.rythmeDe(choix)}</b><a href="#soutenir">Modifier</a></p>`}
      ${(onglet === 'connexion' || onglet === 'inscription') && html`<div class="sx-ong" role="group">${[['connexion', 'Se connecter'], ['inscription', 'Créer un compte']].map(([k, t]) => html`<button type="button" aria-pressed=${onglet === k} onClick=${() => { setOng(k); setE(null); }}>${t}</button>`)}</div>`}
      <form class="sx-f" onSubmit=${envoie}>
        ${onglet !== 'nouveau' && html`<label>Adresse e-mail<input type="email" autocomplete="email" inputmode="email" required value=${email} onInput=${x => setEmail(x.target.value)} placeholder="toi@exemple.fr"/></label>`}
        ${onglet !== 'oubli' && html`<label>Mot de passe<span class="sx-mdp"><input type=${voir ? 'text' : 'password'} autocomplete=${onglet === 'connexion' ? 'current-password' : 'new-password'} required minlength=${onglet === 'connexion' ? 1 : 8} value=${mdp} onInput=${x => setMdp(x.target.value)}/><button type="button" onClick=${() => setVoir(!voir)}>${voir ? 'Masquer' : 'Afficher'}</button></span></label>`}
        ${onglet === 'inscription' && html`<span class="sx-rs" style="text-align:left;margin:-4px 0 0">8 caractères au moins, pas un mot de passe courant.</span>`}
        ${e && html`<p class="sx-err" role="alert" style="margin:0">${e}</p>`}
        <button class="sx-cta" type="submit" disabled=${occ}>${occ ? 'Un instant…' : onglet === 'connexion' ? 'Se connecter' : onglet === 'inscription' ? (choix ? 'Créer mon compte et continuer' : 'Créer mon compte') : onglet === 'oubli' ? 'Recevoir le lien' : 'Enregistrer'}</button></form>
      ${ok && html`<p class="sx-ok" role="status">${ok}</p>`}
      ${onglet === 'connexion' && html`<p style="margin-top:12px"><button type="button" class="sx-lk" onClick=${() => { setOng('oubli'); setE(null); }}>Mot de passe oublié ?</button></p>`}
      ${(onglet === 'oubli' || onglet === 'nouveau') && html`<p style="margin-top:12px"><button type="button" class="sx-lk" onClick=${() => { setOng('connexion'); setE(null); setOk(null); if (onglet === 'nouveau') go('compte', true); }}>Retour à la connexion</button></p>`}
      ${onglet === 'inscription' && html`<p class="sx-rs">En créant un compte, tu acceptes la <a href="#confidentialite">politique de confidentialité</a>. Ton e-mail ne sert qu’à ton compte et à ton soutien.</p>`}</main>`; };
};

// ---------- #mon-soutien ----------
P['mon-soutien'] = E => { const L = lib(E); const { html, useState, useEffect, SOUT, NATIF, go, keep, SX_COEUR, eur, dateL, err, iapPret } = L;
  return function MonSoutien() { E.useSout();
    const [conf, setConf] = useState(null), [occ, setOcc] = useState(false), [e, setE] = useState(null), [ok, setOk] = useState(null);
    useEffect(() => { document.title = 'Mon soutien · Embellie'; if (!SOUT.ses()) { go('compte', true); return; } SOUT.maj(); }, []);
    const x = SOUT.ses(), s = SOUT.etat() || {};
    if (!x) return null;
    const rythme = s.formule === 'annuel' ? 'par an' : s.formule === 'mensuel' ? 'par mois' : s.periode_mois === 12 ? 'pour 1 an' : s.periode_mois === 3 ? 'pour 3 mois' : 'pour 1 mois';
    const appli = s.source === 'apple' || s.source === 'google';
    const action = async (a, fin) => { setE(null); setOk(null); setOcc(true); const r = await SOUT.api(a === 'supprimer' ? '/api/compte' : '/api/soutien', { action: a }); setOcc(false); setConf(null);
      if (!r.j || !r.j.ok) return setE(err(r.j)); if (r.j.etat || r.j.soutien) SOUT.garde({ soutien: r.j.etat || r.j.soutien }); fin && fin(r.j); };
    const restaurer = async () => { setE(null); setOcc(true); try { const Pu = await L.rcPret((SOUT.ses() || {}).id); await Pu.restorePurchases(); const r = await SOUT.api('/api/soutien', { action: 'synchro-appli' }); if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); setOk('Achats vérifiés.'); } catch (er) { setE('La vérification n’a pas abouti.'); } setOcc(false); };
    const carte = s.actif ? html`<div class="sx-carte"><small>${s.statut === 'annule' && s.formule !== 'ponctuel' ? 'SOUTIEN ARRÊTÉ' : s.statut === 'echec' ? 'PAIEMENT À REGARDER' : 'SOUTIEN ACTIF'}</small><b>${s.montant ? eur(s.montant) + ' ' + rythme : 'Soutien Embellie'}</b>
        <p>${s.renouvele ? `Merci ! Pas de pub sur tous tes appareils. Prochain paiement vers le ${dateL(s.jusqu_au)}.` : `Merci ! Tes avantages durent jusqu’au ${dateL(s.jusqu_au)}.`}${s.statut === 'echec' ? ' Le dernier paiement n’est pas passé : vérifie ta carte.' : ''}</p></div>`
      : s.statut === 'en_attente' ? html`<div class="sx-carte"><small>PAIEMENT EN COURS</small><b>On vérifie ton paiement</b><p>Ça prend en général quelques secondes. <a href="#soutien-merci" style="color:#fff">Actualiser</a></p></div>`
      : html`<p class="sx-in">${s.statut && s.statut !== 'aucun' ? 'Ton soutien est terminé, merci encore ! Si tu veux redonner un coup de main, voilà ce que ça change :' : 'Bienvenue ! Embellie reste gratuit, avec ou sans soutien. Si tu veux donner un coup de main, voilà ce que ça change :'}</p><${L.Avant}/>
        <a class="sx-cta" href="#soutenir">Soutenir Embellie, dès ${eur(L.MOIS[0])}</a><p class="sx-rs">Chaque mois ou une seule fois. Sans engagement.</p><p style="text-align:center;margin-top:6px"><a class="sx-lien" href="#">Retour à ma météo</a></p>`;
    return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>${s.actif || (s.statut && s.statut !== 'aucun') ? 'Mon soutien' : 'Ton compte est prêt'}</${L.Tete}>${carte}
      ${L.mem('sx-mdpc', null) && html`<${L.MdpPremier} fin=${() => setOk('Mot de passe enregistré.')}/>`}
      ${s.actif && !appli && s.renouvele && html`<div class="sx-bloc"><p>Mon soutien</p><div class="sx-lst">
        <a href="#soutenir" onClick=${() => keep('sx-choix', { formule: s.formule, montant: s.montant, mois: s.periode_mois })}>Changer de montant<span>Le nouveau montant s’applique au prochain paiement</span></a></div></div>`}
      ${s.actif && !appli && !s.renouvele && html`<div class="sx-bloc"><div class="sx-lst"><a href="#soutenir" onClick=${() => keep('sx-choix', { formule: 'mensuel', montant: s.montant && s.periode_mois === 1 ? s.montant : 350, mois: 1 })}>Soutenir à nouveau<span>Chaque mois ou une seule fois</span></a></div></div>`}
      ${appli && html`<div class="sx-bloc"><p>Mon soutien</p><div class="sx-lst"><a href=${s.source === 'apple' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions'} target="_blank" rel="noopener">Gérer dans ${s.source === 'apple' ? 'l’App Store' : 'Google Play'}<span>Changer ou arrêter ton soutien pris dans l’appli</span></a></div></div>`}
      ${NATIF && iapPret() && html`<div class="sx-bloc"><div class="sx-lst"><button type="button" onClick=${restaurer} disabled=${occ}>Restaurer un achat<span>Si ton soutien pris dans l’appli n’apparaît pas</span></button></div></div>`}
      <div class="sx-bloc"><p>Mon compte</p><div class="sx-lst"><div>${x.email}<span>Connecté avec ton e-mail et ton mot de passe</span></div><button type="button" onClick=${async () => { await SOUT.api('/api/compte', { action: 'deconnexion' }); SOUT.sort(); go('soutenir'); }}>Se déconnecter</button></div></div>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}${ok && html`<p class="sx-ok" role="status">${ok}</p>`}
      <div class="sx-dg">
        ${s.actif && s.renouvele && !appli && html`<button type="button" onClick=${() => setConf('arreter')}>Arrêter mon soutien</button>`}
        ${conf === 'arreter' && html`<div class="sx-conf"><p>Le soutien s’arrête : plus aucun paiement. Tu gardes tes avantages jusqu’au ${dateL(s.jusqu_au)}.</p><button type="button" class="sx-cta" disabled=${occ} onClick=${() => action('arreter', () => setOk('C’est fait : ton soutien est arrêté. Merci pour tout !'))}>Arrêter mon soutien</button></div>`}
        ${s.remboursable && !appli && html`<button type="button" class="sx-mu" onClick=${() => setConf('retract')}>Se rétracter (14 jours)</button>`}
        ${conf === 'retract' && html`<div class="sx-conf"><p><b>Rétractation</b><br/>Compte : ${x.email}<br/>Soutien : ${s.montant ? eur(s.montant) + ' ' + rythme : 'Embellie'}</p><p>${s.remboursement_partiel ? 'Tu t’es déjà rétracté une fois : cette fois, tu es remboursé des jours non utilisés' : 'Tu es remboursé en entier'} sur le moyen de paiement utilisé${s.renouvele ? ', ton soutien mensuel est arrêté (plus aucun prélèvement)' : ''} et les avantages s’arrêtent tout de suite. Tu recevras un accusé de réception par e-mail.</p><button type="button" class="sx-cta" disabled=${occ} onClick=${() => action('rembourser', j => setOk('Rétractation enregistrée le ' + new Date(j.le || Date.now()).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '. Tu seras remboursé de ' + eur(j.montant || s.montant || 0) + ' (quelques jours selon ta banque). Un e-mail de confirmation t’a été envoyé.'))}>Confirmer ma rétractation</button></div>`}
        <button type="button" class="sx-mu" onClick=${() => setConf('supprimer')}>Supprimer mon compte</button>
        ${conf === 'supprimer' && html`<div class="sx-conf"><p>Ton compte et ton e-mail seront effacés${s.renouvele && !appli ? ', et ton soutien arrêté' : ''}. ${appli ? `Pense aussi à arrêter ton abonnement dans ${s.source === 'apple' ? 'l’App Store' : 'Google Play'}.` : ''} C’est définitif.</p><button type="button" class="sx-cta" disabled=${occ} onClick=${() => action('supprimer', () => { SOUT.sort(); go('soutenir'); })}>Supprimer définitivement</button></div>`}
      </div></main>`; };
};

// ---------- #soutien-merci (retour de la page de paiement Mollie, ou achat dans l'appli) ----------
P['soutien-merci'] = E => { const L = lib(E); const { html, useState, useEffect, SOUT, SX_COEUR, eur, dateL, Avant } = L;
  return function Merci() { E.useSout(); const [n, setN] = useState(0), [fini, setFini] = useState(false);
    useEffect(() => { document.title = 'Merci · Embellie'; if (!SOUT.ses()) { setFini(true); return; } let k = 0, stop = false;
      const tour = () => SOUT.api('/api/soutien', { action: 'verifier' }).then(r => { if (stop) return; if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); k++; setN(k);
        const s = r.j && r.j.soutien; if (s && s.actif) { const px = L.mem('sx-paie-ev', null); if (px) { L.keep('sx-paie-ev', null); L.EV('paiement_reussi', px); } } if ((s && s.actif) || k >= 8 || (s && s.statut === 'aucun' && k >= 3)) setFini(true); else setTimeout(tour, 2500); });
      tour(); return () => { stop = true; }; }, []);
    const s = SOUT.etat() || {};
    if (!fini) return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>On vérifie ton paiement</${L.Tete}><p class="sx-att"><i aria-hidden="true"/>Quelques secondes…</p></main>`;
    if (!s.actif) return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Le paiement n’a pas abouti</${L.Tete}><p class="sx-in">Rien n’a été prélevé${s.statut === 'en_attente' ? ' pour l’instant : si tu as bien payé, ton soutien apparaîtra dans quelques minutes dans « Mon soutien »' : ''}.</p><p style="margin-top:20px"><a class="sx-cta" href="#soutenir">Réessayer</a></p><p style="margin-top:10px"><a class="sx-cta sec" href="#mon-soutien">Mon soutien</a></p></main>`;
    try { window.adsbygoogle = window.adsbygoogle || []; window.adsbygoogle.pauseAdRequests = 1; document.querySelectorAll('ins.adsbygoogle, .google-auto-placed').forEach(el => el.remove()); } catch (e) {}
    const mdpc = !!L.mem('sx-mdpc', null);
    return html`<main class="sx-pg"><${L.Tete} ic=${SX_COEUR}>Merci, tu fais grandir Embellie${E.NB}!</${L.Tete}>
      <p class="sx-in">Ton soutien${s.montant ? ' de ' + eur(s.montant) + (s.formule === 'mensuel' ? ' par mois' : s.formule === 'annuel' ? ' par an' : '') : ''} est actif${s.renouvele ? '' : ' jusqu’au ' + dateL(s.jusqu_au)}. La pub a disparu, et l’accueil personnalisable arrive bientôt : on te prévient dès qu’il est prêt.${mdpc ? '' : ' Sur tes autres appareils, connecte-toi avec ton e-mail et ton mot de passe.'}</p>
      ${mdpc ? html`<${L.MdpPremier} fin=${() => setN(x => x + 1)}/>` : html`<${Avant}/>`}<p style=${mdpc ? 'margin-top:18px' : ''}><a class=${'sx-cta' + (mdpc ? ' sec' : '')} href="#" onClick=${e => { e.preventDefault(); if (!(E.fermeSoutien && E.fermeSoutien())) E.go(''); }}>Retour à la météo</a></p><p style="margin-top:10px;text-align:center"><a class="sx-lk" href="#mon-soutien">Gérer mon soutien</a></p></main>`; };
};
})();
