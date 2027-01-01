/* Page « Widgets » de l'appli Android (1/1/2027, Raph) : les trois widgets avec leur image, un bouton « Ajouter », puis le choix de la ville.
   Fenêtre plein écran par-dessus le site (aria-modal : pas de pub par-dessus, le bouton retour d'Android la ferme). Chargée à la demande
   (app.js, NATIF.widgetAjoute), seulement dans les versions de l'appli qui ont ces widgets (Embellie.infos : widgets « mcg »).
   WIDGETS.ouvre(EMB, { de, sortes, pose, genre }) ; pose(genre, lieu, id) : promesse, vrai si le téléphone propose bien de poser le widget. */
window.WIDGETS = { ouvre: (E, o) => (window.WIDGETS.f || (window.WIDGETS.f = window.WIDGETS.fab(E)))(o), fab: E => {
  const { html, useState, useEffect, useRef } = E, { render } = window.htmPreact;
  const L = [
    { k: 'm', t: 'Météo', p: 'Le temps qu’il fait, et demain. Étire-le vers le bas pour voir 5 jours.', w: 680, h: 274 },
    { k: 'c', t: 'Carte de pluie', p: 'La pluie et la neige autour de ta ville. Touche-la pour ouvrir la carte.', w: 680, h: 424 },
    { k: 'g', t: 'Grand widget', p: 'La météo du jour, les heures à venir et la carte de pluie, réunies.', w: 680, h: 880 },
  ];
  const CSS = `.wg{position:fixed;inset:0;z-index:2147481000;background:#fff;color:#0C1522;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:env(safe-area-inset-top) 0 calc(24px + env(safe-area-inset-bottom))}
.wg-t{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:6px;background:#fff;padding:10px 12px 8px;font-size:22px;font-weight:700;letter-spacing:-.01em}.wg-t h1{font:inherit;margin:0;outline:none}.wg button{font-family:inherit;cursor:pointer}
.wg-r{width:44px;height:44px;border:0;background:none;color:inherit;display:grid;place-items:center;border-radius:50%}
.wg-i{margin:0;padding:0 18px 14px;font-size:16px;line-height:1.45;color:#3E4B5A}.wg-l{max-width:520px;margin:0 auto}
.wg-c{margin:0 14px 14px;border:1px solid #DFE5EA;border-radius:20px;overflow:hidden}.wg-f{display:grid;place-items:center;padding:18px 0;background:linear-gradient(170deg,#7f9ccb,#c4c6dc)}.wg-f img{display:block;width:86%;max-width:330px;height:auto}
.wg-x{padding:14px 16px 16px}.wg-x h2{font-size:18px;margin:0 0 3px}.wg-x p{margin:0 0 13px;font-size:15px;line-height:1.4;color:#536070}
.wg-b{display:block;width:100%;min-height:48px;border:0;border-radius:99px;background:#0B5CF0;color:#fff;font-size:16px;font-weight:700;padding:12px 18px}.wg-b[disabled]{opacity:.55}
.wg-v{position:fixed;inset:0;z-index:3;background:rgba(12,21,34,.5);display:flex;align-items:flex-end;justify-content:center}.wg-s{width:100%;max-width:520px;max-height:92vh;overflow:auto;background:#fff;border-radius:24px 24px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom));animation:wg-m .25s cubic-bezier(.2,.8,.2,1) both}@keyframes wg-m{from{transform:translateY(40px);opacity:0}}@media(prefers-reduced-motion:reduce){.wg-s{animation:none}}
.wg-s h2{font-size:21px;margin:0 0 13px;outline:none}.wg-o{display:flex;align-items:center;gap:13px;width:100%;min-height:56px;text-align:left;border:1.5px solid #DFE5EA;border-radius:15px;background:#fff;color:inherit;padding:10px 14px;margin:0 0 9px;font-size:16px;font-weight:600}.wg-o small{display:block;margin-top:2px;font-size:13.5px;font-weight:400;color:#536070}
.wg-o i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid #8A97A5}.wg-o[aria-checked=true]{border-color:#0B5CF0;background:#F3F7FF}.wg-o[aria-checked=true] i{border:6px solid #0B5CF0}.wg-o svg{flex:none;color:#536070}
.wg .wg-q{position:relative;width:100%;margin:0 0 9px;min-height:min(330px,46vh)}.wg .wg-q input{width:100%;height:50px;font-size:16px;border:1.5px solid #0B5CF0;border-radius:15px;padding:0 14px 0 44px;background:#fff;color:inherit}.wg .wg-q>svg{position:absolute;left:14px;top:15px}.wg .wg-q .res{position:static;box-shadow:none;border:0;border-top:0;margin-top:6px;overflow:auto;max-height:38vh}
.wg-e{margin:0 0 10px;color:#B3261E;font-size:15px}.wg-p{width:100%;min-height:44px;margin-top:6px;border:0;background:none;color:#42505F;font-size:16px}
.wg-k{display:flex;align-items:center;gap:10px;margin:0 14px 14px;padding:12px 16px;border-radius:14px;background:#E6F5EC;color:#14532D;font-size:15.5px;font-weight:600;line-height:1.35}`;
  const nomDe = id => { const o = E.lieux.connu(id); return (o && o.n) || ''; };
  // adresse du lieu (lyon-69001), attendue au plus 4 s : la liste des adresses d'un département se charge à la demande
  const adresse = id => new Promise(ok => { const a = E.slugLieu(id); if (a) return ok(a); let t = 0; const f = () => { const s = E.slugLieu(id); if (s || ++t > 20) { clearInterval(it); ok(s || null); } }, it = setInterval(f, 200); });
  const RET = html`<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>`;

  function Ville({ w, pose, ferme, fini }) {
    const act = E.mem('ville', null), [villes, setVilles] = useState(() => (E.mem('suivies', []) || []).filter(i => i !== act && nomDe(i)).slice(0, 4).map(i => ({ id: i, n: nomDe(i), s: 'Dans tes favoris' })));
    const [ch, setCh] = useState(''), [cherche, setC] = useState(false), [att, setAtt] = useState(false), [err, setErr] = useState(''), t = useRef();
    useEffect(() => { if (t.current) t.current.focus({ preventScroll: true }); }, [cherche]);
    const choisi = r => { const v = r && r.v; if (!v) return; try { E.lieux.retiens(v); } catch (e) {} setVilles(l => l.some(x => x.id === v.id) ? l : [{ id: v.id, n: v.n, s: '' }, ...l]); setCh(v.id === act ? '' : v.id); setC(false); };
    const va = async () => { setErr(''); setAtt(true); let a = '';
      if (ch) { a = await adresse(ch); if (!a) { setAtt(false); setErr('Cette ville n’a pas pu se charger. Vérifie ta connexion, puis réessaie.'); return; } }
      const ok = await pose(w.k, a, ch); setAtt(false); fini(ok); };
    const O = ({ id, n, s }) => html`<button type="button" class="wg-o" role="radio" aria-checked=${ch === id} onClick=${() => setCh(id)}><i aria-hidden="true"/><span>${n}${s && html`<small>${s}</small>`}</span></button>`;
    return html`<div class="wg-v" onClick=${e => { if (e.target === e.currentTarget) ferme(); }}><div class="wg-s">
      ${cherche ? html`<h2>Chercher une ville</h2><${E.Find} pick=${choisi} cls="wg-q" rid="wg-res" fixe zone="widget"/><button type="button" class="wg-p" onClick=${() => setC(false)}>Retour</button>`
      : html`<h2 ref=${t} tabindex="-1" id="wg-vt">Pour quelle ville ?</h2><div role="radiogroup" aria-labelledby="wg-vt">
        <${O} id="" n="La ville de l’appli" s=${(act && nomDe(act) ? nomDe(act) + ' en ce moment. ' : '') + 'Change quand tu changes de ville.'}/>${villes.map(v => html`<${O} key=${v.id} ...${v}/>`)}</div>
        <button type="button" class="wg-o" style="font-weight:400" onClick=${() => setC(true)}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>Une autre ville</button>
        ${err && html`<p class="wg-e" role="alert">${err}</p>`}<button type="button" class="wg-b" disabled=${att} onClick=${va}>${att ? 'Un instant…' : 'Continuer'}</button>`}</div></div>`;
  }

  function Page({ o, ferme }) {
    const [w, setW] = useState(() => L.find(x => x.k === o.genre) || null), [ok, setOk] = useState(false), t = useRef(), wr = useRef(w); wr.current = w;
    useEffect(() => { if (t.current && !w) t.current.focus({ preventScroll: true }); }, [!w]);
    useEffect(() => { const k = e => { if (e.key !== 'Escape') return; e.stopPropagation(); if (wr.current) setW(null); else ferme(); }, p = () => { setOk(true); if (t.current) t.current.closest('.wg').scrollTo({ top: 0 }); };
      addEventListener('keydown', k, true); addEventListener('emb-widget-pose', p); return () => { removeEventListener('keydown', k, true); removeEventListener('emb-widget-pose', p); }; }, []);
    return html`<div class="wg" role="dialog" aria-modal="true" aria-labelledby="wg-h"><style>${CSS}</style><div class="wg-l">
      <div class="wg-t"><button type="button" class="wg-r" aria-label="Retour" onClick=${ferme}>${RET}</button><h1 id="wg-h" ref=${t} tabindex="-1">Widgets</h1></div>
      <div aria-live="polite">${ok && html`<p class="wg-k">C’est ajouté. Ton widget est sur ton écran d’accueil.</p>`}</div>
      <p class="wg-i">Garde la météo sous les yeux, sur ton écran d’accueil.</p>
      ${L.filter(x => o.sortes.includes(x.k)).map(x => html`<section class="wg-c" key=${x.k}><div class="wg-f"><img src=${`img/widget/${x.k}.webp?v=1`} width=${x.w} height=${x.h} alt="" loading="lazy"/></div>
        <div class="wg-x"><h2>${x.t}</h2><p>${x.p}</p><button type="button" class="wg-b" aria-label=${`Ajouter : ${x.t}`} onClick=${() => { setOk(false); setW(x); }}>Ajouter</button></div></section>`)}</div>
      ${w && html`<${Ville} w=${w} pose=${o.pose} ferme=${() => setW(null)} fini=${r => { setW(null); if (!r) ferme(); }}/>`}</div>`;
  }

  let hote = null;
  return o => { if (hote) return; hote = document.createElement('div'); document.body.appendChild(hote); const y = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const ferme = () => { if (!hote) return; render(null, hote); hote.remove(); hote = null; document.body.style.overflow = y; };
    render(html`<${Page} o=${o} ferme=${ferme}/>`, hote); };
} };
