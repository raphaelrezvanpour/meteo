// Mode soutien d'Embellie (20/12, Raph) : écrans #soutenir, #compte (et #compte-mdp-<jeton>, lien « mot de passe oublié »), #mon-soutien, #soutien-merci.
// Caché : ces pages n'existent que sur un appareil qui a ouvert une adresse avec ?soutien=1 (voir SOUT dans app.js).
// Site : paiement Mollie (page de paiement de Mollie, puis retour sur #soutien-merci). Appli : achat Apple / Google par RevenueCat
// (plugin « Purchases » de l'appli, quand une version qui l'embarque sera publiée) ; sans ce plugin, l'appli ne propose pas de payer.
// Serveur : /api/compte et /api/soutien (dépôt embellie, src/lib/soutien/serveur.server.ts).
(() => {
const P = window.EMB_PAGES = window.EMB_PAGES || {};
let LIB = null;
const lib = E => LIB || (LIB = (() => {
  const { html, useState, useEffect, NB, SOUT, NATIF, go, mem, keep, QS, SX_AVANT, SX_COEUR } = E;
  // paliers (en centimes) : Raph hésite pour le premier (1 €, 1,99 € ou 2 €) : ?p1=100|199|200 pour comparer (retenu sur l'appareil)
  const q1 = QS.get('p1'); if (['100', '199', '200'].includes(q1)) keep('sx-p1', +q1);
  const P1 = mem('sx-p1', 100);
  const MOIS = P1 === 100 ? [100, 200, 350, 500] : [P1, 350, 500];
  const AN = P1 === 100 ? [1000, 2000, 3500, 5000] : [2000, 3500, 5000];
  const SUGG_M = 350, SUGG_A = 3500;
  const eur = c => (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100)) + NB + '€';
  const dateL = iso => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }); } catch (e) { return ''; } };
  // appli : produits Apple / Google (mêmes identifiants des deux côtés), voir App Store Connect « Soutien Embellie » et Play Console
  const nP = c => c % 100 ? String(c === 350 ? 349 : c) : String(c / 100);
  const produit = ch => 'com.embelliemeteo.app.soutien.' + (ch.formule === 'ponctuel' ? 'ponctuel.' + (ch.mois === 12 ? '12m' : '1m') : ch.formule === 'annuel' ? 'an' : 'mois') + '.' + nP(ch.montant);
  // clés PUBLIQUES du SDK RevenueCat (projet Embellie) : données par le serveur (/api/compte, secrets Lovable), jamais écrites ici
  const RC = mem('sx-rc', { ios: '', android: '' });
  const iapPret = () => !!(NATIF && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases && RC[NATIF.os]);
  window.EMB_IAP = iapPret();
  if (NATIF) SOUT.api('/api/compte').then(r => { if (r.j && r.j.rc) { Object.assign(RC, r.j.rc); keep('sx-rc', r.j.rc); window.EMB_IAP = iapPret(); } });
  const ERR = {
    email: 'Cette adresse e-mail ne semble pas valide.', 'mdp-court': 'Le mot de passe doit faire au moins 8 caractères.', 'mdp-faible': 'Ce mot de passe est trop simple : ajoute des chiffres ou des lettres.',
    existe: 'Un compte existe déjà avec cet e-mail : connecte-toi.', identifiants: 'E-mail ou mot de passe incorrect.', 'lien-expire': 'Ce lien a expiré ou a déjà servi : redemande un e-mail.',
    reseau: 'Pas de connexion : réessaie dans un instant.', session: 'Ta session a expiré : reconnecte-toi.', 'deja-appli': 'Ton soutien passe déjà par l’appli : gère-le depuis l’App Store ou Google Play.',
    'dans-appli': 'Ce soutien a été pris dans l’appli : arrête-le depuis l’App Store ou Google Play.', mollie: 'Le paiement n’a pas pu démarrer. Réessaie dans un instant.',
    'pas-pret': 'Le soutien n’est pas encore ouvert.', 'email-pas-pret': 'L’envoi d’e-mail n’est pas encore prêt.',
  };
  const err = j => ERR[(j && j.erreur) || ''] || 'Un souci est survenu. Réessaie dans un instant.';

  async function iap(ch) {
    const Pu = window.Capacitor.Plugins.Purchases, x = SOUT.ses();
    await Pu.configure({ apiKey: RC[NATIF.os], appUserID: x.id });
    // produits achetés directement (pas d'« offre » RevenueCat à tenir à jour) : abonnements, ou achats « une fois »
    const id = produit(ch), r0 = await Pu.getProducts({ productIdentifiers: [id], type: ch.formule === 'ponctuel' ? 'NON_SUBSCRIPTION' : 'SUBSCRIPTION' });
    const pr = ((r0 && r0.products) || []).find(p => p.identifier && p.identifier.split(':')[0] === id);
    if (!pr) throw Object.assign(new Error('produit'), { j: { erreur: 'produit' } });
    await Pu.purchaseStoreProduct({ product: pr });
    const r = await SOUT.api('/api/soutien', { action: 'synchro-appli' }); if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien });
    go('soutien-merci');
  }
  // payer le choix (compte déjà ouvert) : page de paiement Mollie sur le site, achat Apple / Google dans l'appli
  async function payer(ch) {
    if (NATIF) { if (!iapPret()) return { erreur: 'appli' }; try { await iap(ch); return null; } catch (e) { return e && e.userCancelled ? null : { erreur: 'appli-achat' }; } }
    const s = SOUT.etat(), change = s && s.actif && s.source === 'mollie' && s.renouvele && ch.formule !== 'ponctuel';
    const r = await SOUT.api('/api/soutien', { action: change ? 'changer' : 'payer', formule: ch.formule, montant: ch.montant, mois: ch.mois, retour: location.origin + '/soutien-merci?soutien=1' });
    if (r.j && r.j.url) { keep('sx-paie', Date.now()); location.href = r.j.url; return null; }
    if (r.j && r.j.etat) { SOUT.garde({ soutien: r.j.etat }); go('mon-soutien'); return null; }
    return r.j || { erreur: 'reseau' };
  }

  const CSS = `.sx-pg{max-width:520px;margin:0 auto;padding:22px 20px 40px;font-family:Geist,system-ui,sans-serif;color:#13224A}
.sx-pg h1{font-family:Fraunces,Georgia,serif;font-size:30px;line-height:1.12;letter-spacing:-.01em;margin:10px 0 8px}
.sx-pg .sx-in{color:#33405C;font-size:15px;line-height:1.5}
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
.sx-avb em{font-style:normal;margin-left:6px;padding:2px 8px;border-radius:999px;background:#E8EEFC;color:#1F4FB8;font-size:11px;font-weight:700}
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
.sx-conf .sx-cta{background:#C0392B}
.sx-att{display:flex;align-items:center;gap:10px;margin-top:20px;color:#4A5875}.sx-att i{width:18px;height:18px;border-radius:999px;border:2.5px solid #C9D6F0;border-top-color:#1F5FD6;animation:sxr .9s linear infinite}
@keyframes sxr{to{transform:rotate(360deg)}}`;
  if (!document.getElementById('sx-css')) { const st = document.createElement('style'); st.id = 'sx-css'; st.textContent = CSS; document.head.appendChild(st); }
  const PERSO = html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-4.1 3.4-6.5 7.5-6.5s7.5 2.4 7.5 6.5"/></svg>`;
  const Avant = () => html`<ul class="sx-avb">${SX_AVANT.map(([t, d, b]) => html`<li><b>${t}${b && html`<em>${b}</em>`}</b><span>${d}</span></li>`)}</ul>`;
  return { html, useState, useEffect, NB, SOUT, NATIF, go, mem, keep, SX_COEUR, MOIS, AN, SUGG_M, SUGG_A, eur, dateL, err, payer, iapPret, PERSO, Avant };
})());

// ---------- #soutenir ----------
P.soutenir = E => { const L = lib(E); const { html, useState, useEffect, SOUT, NATIF, go, mem, keep, SX_COEUR, MOIS, AN, SUGG_M, SUGG_A, eur, err, payer, iapPret, Avant } = L;
  return function Soutenir() { E.useSout();
    const ch0 = mem('sx-choix', null) || {}, [mode, setMode] = useState(ch0.formule === 'annuel' ? 'an' : ch0.formule === 'ponctuel' ? 'fois' : 'mois');
    const [duree, setDuree] = useState(ch0.mois === 12 ? 12 : 1), liste = mode === 'an' || (mode === 'fois' && duree === 12) ? AN : MOIS;
    const [m, setM] = useState(ch0.montant || SUGG_M), [occ, setOcc] = useState(false), [e, setE] = useState(null);
    useEffect(() => { if (!liste.includes(m)) setM(liste.includes(liste === AN ? SUGG_A : SUGG_M) ? (liste === AN ? SUGG_A : SUGG_M) : liste[0]); }, [mode, duree]);
    useEffect(() => { document.title = 'Soutenir Embellie'; }, []);
    const ch = { formule: mode === 'mois' ? 'mensuel' : mode === 'an' ? 'annuel' : 'ponctuel', montant: m, mois: mode === 'an' ? 12 : mode === 'mois' ? 1 : duree };
    const cta = mode === 'mois' ? `Soutenir pour ${eur(m)} par mois` : mode === 'an' ? `Soutenir pour ${eur(m)} par an` : `Payer ${eur(m)} une fois (${duree === 12 ? '1 an' : '1 mois'})`;
    const go2 = async () => { setE(null); if (!SOUT.ses()) { keep('sx-choix', ch); go('compte'); return; } setOcc(true); const r = await payer(ch); setOcc(false); if (r) setE(r.erreur === 'appli' ? 'Cette version de l’appli ne permet pas encore de soutenir : mets-la à jour.' : r.erreur === 'appli-achat' ? 'L’achat n’a pas abouti. Réessaie dans un instant.' : err(r)); else keep('sx-choix', null); };
    if (SOUT.actif() && !mem('sx-choix', null) && !E.QS.get('changer')) return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Merci, tu soutiens déjà Embellie</h1><p class="sx-in">Tu peux changer de montant ou de rythme depuis ton espace.</p><p style="margin-top:20px"><a class="sx-cta" href="#mon-soutien">Mon soutien</a></p></main>`;
    if (NATIF && !iapPret()) return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Aide Embellie à grandir</h1><p class="sx-in">Le soutien arrive bientôt dans l’appli : il faudra la mettre à jour depuis ${NATIF.os === 'ios' ? 'l’App Store' : 'Google Play'}.</p></main>`;
    return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Aide Embellie à grandir</h1>
      <p class="sx-in">Si tu aimes Embellie, ton soutien paie ce qui le fait tourner : l’hébergement, les données météo, les nouveautés et les corrections. Et il reste gratuit pour tout le monde.</p>
      <div class="sx-tog" role="group" aria-label="Rythme">${[['mois', 'Par mois'], ['an', 'Par an · 2 mois offerts'], ['fois', 'Une fois']].map(([k, t]) => html`<button type="button" aria-pressed=${mode === k} onClick=${() => setMode(k)}>${t}</button>`)}</div>
      ${mode === 'fois' && html`<div class="sx-dur" role="group" aria-label="Durée">${[[1, 'Pour 1 mois'], [12, 'Pour 1 an']].map(([k, t]) => html`<button type="button" aria-pressed=${duree === k} onClick=${() => setDuree(k)}>${t}</button>`)}</div>`}
      <div class="sx-pal" role="group" aria-label="Montant">${liste.map(c => html`<button type="button" aria-pressed=${m === c} onClick=${() => setM(c)}><b>${eur(c)}</b><span>${mode === 'mois' ? 'par mois' : mode === 'an' ? 'par an' : duree === 12 ? 'pour 1 an' : 'pour 1 mois'}</span>${(c === SUGG_M || c === SUGG_A) && html`<em>Suggéré</em>`}</button>`)}</div>
      <${Avant}/>
      <button type="button" class="sx-cta" disabled=${occ} onClick=${go2}>${occ ? 'Un instant…' : cta}</button>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}
      <p class="sx-rs">${mode === 'fois' ? 'Un seul paiement, rien ne se renouvelle.' : 'Sans engagement : tu arrêtes quand tu veux, en un clic, depuis « Mon soutien ».'} ${NATIF ? `Paiement par ${NATIF.os === 'ios' ? 'l’App Store' : 'Google Play'}.` : 'Paiement sécurisé par Mollie (carte bancaire).'}</p>
      ${!SOUT.ses() && html`<p class="sx-rs">Tu créeras ton compte juste après : ton e-mail et un mot de passe, pour retrouver ton soutien sur tous tes appareils.</p>`}</main>`; };
};

// ---------- #compte (connexion, création, mot de passe oublié, nouveau mot de passe) ----------
P.compte = E => { const L = lib(E); const { html, useState, useEffect, SOUT, go, mem, keep, err, payer, PERSO } = L;
  return function Compte({ jeton }) { E.useSout();
    const [onglet, setOng] = useState(jeton ? 'nouveau' : mem('sx-choix', null) ? 'inscription' : 'connexion');
    const [email, setEmail] = useState(''), [mdp, setMdp] = useState(''), [voir, setVoir] = useState(false), [occ, setOcc] = useState(false), [e, setE] = useState(null), [ok, setOk] = useState(null);
    useEffect(() => { document.title = 'Mon compte Embellie'; if (SOUT.ses() && !jeton) go('mon-soutien', true); }, []);
    const suite = async () => { const ch = mem('sx-choix', null); if (ch) { const r = await payer(ch); if (r) { go('soutenir'); return; } keep('sx-choix', null); return; } go('mon-soutien'); };
    const envoie = async ev => { ev.preventDefault(); setE(null); setOk(null); setOcc(true);
      const a = onglet === 'oubli' ? { action: 'oubli', email } : onglet === 'nouveau' ? { action: 'nouveau-mdp', jeton, mdp } : { action: onglet, email, mdp };
      const r = await SOUT.api('/api/compte', a); setOcc(false);
      if (!r.j || !r.j.ok) return setE(err(r.j));
      if (onglet === 'oubli') return setOk('Si un compte existe avec cette adresse, tu vas recevoir un e-mail pour choisir un nouveau mot de passe (pense à regarder dans les indésirables).');
      SOUT.garde(r.j, email); SOUT.maj(); suite(); };
    const titre = { connexion: 'Connecte-toi', inscription: 'Crée ton compte', oubli: 'Mot de passe oublié', nouveau: 'Nouveau mot de passe' }[onglet];
    return html`<main class="sx-pg"><span class="sx-pi bl">${PERSO}</span><h1>${titre}</h1>
      <p class="sx-in">${onglet === 'oubli' ? 'Indique ton e-mail : on t’envoie un lien pour choisir un nouveau mot de passe.' : onglet === 'nouveau' ? 'Choisis ton nouveau mot de passe (8 caractères au moins).' : 'Pour retrouver ton soutien sur tous tes appareils. Pas besoin de compte pour la météo.'}</p>
      ${(onglet === 'connexion' || onglet === 'inscription') && html`<div class="sx-ong" role="group">${[['connexion', 'Se connecter'], ['inscription', 'Créer un compte']].map(([k, t]) => html`<button type="button" aria-pressed=${onglet === k} onClick=${() => { setOng(k); setE(null); }}>${t}</button>`)}</div>`}
      <form class="sx-f" onSubmit=${envoie}>
        ${onglet !== 'nouveau' && html`<label>Adresse e-mail<input type="email" autocomplete="email" inputmode="email" required value=${email} onInput=${x => setEmail(x.target.value)} placeholder="toi@exemple.fr"/></label>`}
        ${onglet !== 'oubli' && html`<label>Mot de passe<span class="sx-mdp"><input type=${voir ? 'text' : 'password'} autocomplete=${onglet === 'connexion' ? 'current-password' : 'new-password'} required minlength=${onglet === 'connexion' ? 1 : 8} value=${mdp} onInput=${x => setMdp(x.target.value)}/><button type="button" onClick=${() => setVoir(!voir)}>${voir ? 'Masquer' : 'Afficher'}</button></span></label>`}
        ${onglet === 'inscription' && html`<span class="sx-rs" style="text-align:left;margin:-4px 0 0">8 caractères au moins.</span>`}
        <button class="sx-cta" type="submit" disabled=${occ}>${occ ? 'Un instant…' : onglet === 'connexion' ? 'Se connecter' : onglet === 'inscription' ? 'Créer mon compte' : onglet === 'oubli' ? 'Recevoir le lien' : 'Enregistrer'}</button></form>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}${ok && html`<p class="sx-ok" role="status">${ok}</p>`}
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
    const rythme = s.formule === 'annuel' ? 'par an' : s.formule === 'mensuel' ? 'par mois' : s.periode_mois === 12 ? 'pour 1 an' : 'pour 1 mois';
    const appli = s.source === 'apple' || s.source === 'google';
    const action = async (a, fin) => { setE(null); setOk(null); setOcc(true); const r = await SOUT.api(a === 'supprimer' ? '/api/compte' : '/api/soutien', { action: a }); setOcc(false); setConf(null);
      if (!r.j || !r.j.ok) return setE(err(r.j)); if (r.j.etat) SOUT.garde({ soutien: r.j.etat }); fin && fin(r.j); };
    const restaurer = async () => { setE(null); setOcc(true); try { const Pu = window.Capacitor.Plugins.Purchases; await Pu.restorePurchases(); const r = await SOUT.api('/api/soutien', { action: 'synchro-appli' }); if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); setOk('Achats vérifiés.'); } catch (er) { setE('La vérification n’a pas abouti.'); } setOcc(false); };
    const carte = s.actif ? html`<div class="sx-carte"><small>${s.statut === 'annule' ? 'SOUTIEN ARRÊTÉ' : s.statut === 'echec' ? 'PAIEMENT À REGARDER' : 'SOUTIEN ACTIF'}</small><b>${s.montant ? eur(s.montant) + ' ' + rythme : 'Soutien Embellie'}</b>
        <p>${s.renouvele ? `Merci ! Pas de pub sur tous tes appareils. Prochain paiement vers le ${dateL(s.jusqu_au)}.` : `Merci ! Tes avantages durent jusqu’au ${dateL(s.jusqu_au)}.`}${s.statut === 'echec' ? ' Le dernier paiement n’est pas passé : vérifie ta carte.' : ''}</p></div>`
      : s.statut === 'en_attente' ? html`<div class="sx-carte"><small>PAIEMENT EN COURS</small><b>On vérifie ton paiement</b><p>Ça prend en général quelques secondes. <a href="#soutien-merci" style="color:#fff">Actualiser</a></p></div>`
      : html`<div class="sx-carte" style="background:#F7F9FC;color:#13224A"><small style="color:#C7660A">PAS DE SOUTIEN EN COURS</small><b>Embellie vit grâce à toi</b><p style="color:#4A5875">Plus aucune pub, et Embellie peut grandir.</p><p style="margin-top:12px"><a class="sx-cta" href="#soutenir">Je soutiens Embellie</a></p></div>`;
    return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Mon soutien</h1>${carte}
      ${s.actif && !appli && s.renouvele && html`<div class="sx-bloc"><p>Mon soutien</p><div class="sx-lst">
        <a href="#soutenir" onClick=${() => keep('sx-choix', { formule: s.formule, montant: s.montant, mois: s.periode_mois })}>Changer de montant<span>Le nouveau montant s’applique au prochain paiement</span></a>
        ${s.formule === 'mensuel' && html`<a href="#soutenir" onClick=${() => keep('sx-choix', { formule: 'annuel', montant: 3500, mois: 12 })}>Passer à l’année<span>2 mois offerts</span></a>`}</div></div>`}
      ${s.actif && !appli && !s.renouvele && html`<div class="sx-bloc"><div class="sx-lst"><a href="#soutenir" onClick=${() => keep('sx-choix', { formule: 'mensuel', montant: s.montant && s.periode_mois === 1 ? s.montant : 350, mois: 1 })}>Soutenir à nouveau<span>Au mois, à l’année ou une fois</span></a></div></div>`}
      ${appli && html`<div class="sx-bloc"><p>Mon soutien</p><div class="sx-lst"><a href=${s.source === 'apple' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions'} target="_blank" rel="noopener">Gérer dans ${s.source === 'apple' ? 'l’App Store' : 'Google Play'}<span>Changer ou arrêter ton soutien pris dans l’appli</span></a></div></div>`}
      ${NATIF && iapPret() && html`<div class="sx-bloc"><div class="sx-lst"><button type="button" onClick=${restaurer} disabled=${occ}>Restaurer un achat<span>Si ton soutien pris dans l’appli n’apparaît pas</span></button></div></div>`}
      <div class="sx-bloc"><p>Mon compte</p><div class="sx-lst"><div>${x.email}<span>Connecté avec ton e-mail et ton mot de passe</span></div><button type="button" onClick=${async () => { await SOUT.api('/api/compte', { action: 'deconnexion' }); SOUT.sort(); go('soutenir'); }}>Se déconnecter</button></div></div>
      ${e && html`<p class="sx-err" role="alert">${e}</p>`}${ok && html`<p class="sx-ok" role="status">${ok}</p>`}
      <div class="sx-dg">
        ${s.actif && s.renouvele && !appli && html`<button type="button" onClick=${() => setConf('arreter')}>Arrêter mon soutien</button>`}
        ${conf === 'arreter' && html`<div class="sx-conf"><p>Le soutien s’arrête : plus aucun paiement. Tu gardes tes avantages jusqu’au ${dateL(s.jusqu_au)}.</p><button type="button" class="sx-cta" disabled=${occ} onClick=${() => action('arreter', () => setOk('C’est fait : ton soutien est arrêté. Merci pour tout !'))}>Arrêter mon soutien</button></div>`}
        <button type="button" class="sx-mu" onClick=${() => setConf('supprimer')}>Supprimer mon compte</button>
        ${conf === 'supprimer' && html`<div class="sx-conf"><p>Ton compte et ton e-mail seront effacés${s.renouvele && !appli ? ', et ton soutien arrêté' : ''}. ${appli ? `Pense aussi à arrêter ton abonnement dans ${s.source === 'apple' ? 'l’App Store' : 'Google Play'}.` : ''} C’est définitif.</p><button type="button" class="sx-cta" disabled=${occ} onClick=${() => action('supprimer', () => { SOUT.sort(); go('soutenir'); })}>Supprimer définitivement</button></div>`}
      </div></main>`; };
};

// ---------- #soutien-merci (retour de la page de paiement Mollie, ou achat dans l'appli) ----------
P['soutien-merci'] = E => { const L = lib(E); const { html, useState, useEffect, SOUT, SX_COEUR, eur, dateL, Avant } = L;
  return function Merci() { E.useSout(); const [n, setN] = useState(0), [fini, setFini] = useState(false);
    useEffect(() => { document.title = 'Merci · Embellie'; if (!SOUT.ses()) { setFini(true); return; } let k = 0, stop = false;
      const tour = () => SOUT.api('/api/soutien', { action: 'verifier' }).then(r => { if (stop) return; if (r.j && r.j.soutien) SOUT.garde({ soutien: r.j.soutien }); k++; setN(k);
        const s = r.j && r.j.soutien; if ((s && s.actif) || k >= 8 || (s && s.statut === 'aucun' && k >= 3)) setFini(true); else setTimeout(tour, 2500); });
      tour(); return () => { stop = true; }; }, []);
    const s = SOUT.etat() || {};
    if (!fini) return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>On vérifie ton paiement</h1><p class="sx-att"><i aria-hidden="true"/>Quelques secondes…</p></main>`;
    if (!s.actif) return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Le paiement n’a pas abouti</h1><p class="sx-in">Rien n’a été prélevé${s.statut === 'en_attente' ? ' pour l’instant : si tu as bien payé, ton soutien apparaîtra dans quelques minutes dans « Mon soutien »' : ''}.</p><p style="margin-top:20px"><a class="sx-cta" href="#soutenir">Réessayer</a></p><p style="margin-top:10px"><a class="sx-cta sec" href="#mon-soutien">Mon soutien</a></p></main>`;
    try { window.adsbygoogle = window.adsbygoogle || []; window.adsbygoogle.pauseAdRequests = 1; document.querySelectorAll('ins.adsbygoogle, .google-auto-placed').forEach(el => el.remove()); } catch (e) {}
    return html`<main class="sx-pg"><span class="sx-pi">${SX_COEUR}</span><h1>Merci, tu fais grandir Embellie${E.NB}!</h1>
      <p class="sx-in">Ton soutien${s.montant ? ' de ' + eur(s.montant) + (s.formule === 'mensuel' ? ' par mois' : s.formule === 'annuel' ? ' par an' : '') : ''} est actif${s.renouvele ? '' : ' jusqu’au ' + dateL(s.jusqu_au)}. La pub a disparu, et l’accueil personnalisable arrive bientôt : on te prévient dès qu’il est prêt. Sur tes autres appareils, connecte-toi avec ton e-mail et ton mot de passe.</p>
      <${Avant}/><p><a class="sx-cta" href="#">Retour à la météo</a></p><p style="margin-top:10px;text-align:center"><a class="sx-lk" href="#mon-soutien">Gérer mon soutien</a></p></main>`; };
};
})();
