// Articles (#articles, #article-<adresse>) : /articles et /articles/<adresse> sur embelliemeteo.com (25/12/2026, accord de Raph).
// Textes : seo/articles.json (liste, photos, crédits) et seo/articles/<adresse>.json (corps), les mêmes que lit le serveur (dépôt embellie, articles.server.ts)
// pour écrire la page sans JavaScript. Corps : ['p', texte] paragraphe, ['h', texte] sous-titre, ['u' | 'o', [textes]] listes, ['t', [lignes]] tableau
// (1re ligne = en-têtes) ; dans un texte : **gras**, *italique*, [texte](/page | https://…). Ajouter un article = une entrée dans la liste + son fichier.
(window.EMB_PAGES = window.EMB_PAGES || {}).articles = E => {
  const { html, useState, useEffect, NB, artListe } = E;
  const md = s => { const out = [], re = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g; let i = 0, m;
    while ((m = re.exec(s))) { if (m.index > i) out.push(s.slice(i, m.index)); i = re.lastIndex;
      if (m[1] != null) out.push(html`<b>${md(m[1])}</b>`); else if (m[2] != null) out.push(html`<em>${m[2]}</em>`);
      else out.push(m[4][0] === '/' ? html`<a href=${'#' + m[4].slice(1)}>${m[3]}</a>` : html`<a href=${m[4]} target="_blank" rel="noopener">${m[3]}</a>`); }
    if (i < s.length) out.push(s.slice(i)); return out; };
  const BLOC = { p: x => html`<p>${md(x)}</p>`, h: x => html`<h2>${x}</h2>`, u: x => html`<ul>${x.map(l => html`<li>${md(l)}</li>`)}</ul>`, o: x => html`<ol>${x.map(l => html`<li><span>${md(l)}</span></li>`)}</ol>`,
    t: x => html`<div class="art-tb"><table><thead><tr>${x[0].map(c => html`<th scope="col">${c}</th>`)}</tr></thead><tbody>${x.slice(1).map(l => html`<tr>${l.map((c, k) => k ? html`<td>${md(c)}</td>` : html`<th scope="row">${md(c)}</th>`)}</tr>`)}</tbody></table></div>` };
  const dateFr = d => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d + 'T12:00Z'));
  const Carte = ({ a, n }) => html`<a class="art-c" href=${'#article-' + a.slug}><span class="art-ci"><img src=${a.photo} alt="" loading=${n < 3 ? 'eager' : 'lazy'} decoding="async"/></span><span class="art-ct"><small>${a.rubrique}</small><b>${a.titre}</b><span>${a.court}</span></span></a>`;
  const corps = {};   // articles déjà lus
  const Absent = () => html`<main class="art"><div class="art-in"><h1>Article introuvable</h1><p>Cet article n’existe pas, ou la connexion est coupée. <a href="#articles">Voir tous les articles</a></p></div></main>`;
  return ({ slug }) => {
    const [L, setL] = useState(null), [, maj] = useState(0), [ko, setKo] = useState(null);
    useEffect(() => { artListe().then(j => j ? setL(j.articles) : setKo('*')); }, []);
    useEffect(() => { if (!slug || corps[slug]) return; let vif = true; fetch('seo/articles/' + slug + '.json').then(r => r.ok ? r.json() : null).catch(() => null).then(j => { if (!vif) return; if (j && Array.isArray(j.corps)) { corps[slug] = j; maj(x => x + 1); } else setKo(slug); }); return () => { vif = false; }; }, [slug]);
    if (ko === '*' || (slug && (ko === slug || (L && !L.some(a => a.slug === slug))))) return html`<${Absent}/>`;
    if (!L || (slug && !corps[slug])) return html`<main class="art" aria-busy="true" style="min-height:calc(100vh - 60px)"/>`;
    if (!slug) return html`<main class="art"><div class="art-in art-l"><h1>Comprendre la météo</h1><p class="art-lead">Des articles pour lire une prévision, choisir son moment et éviter les pièges, en montagne comme en ville.</p>
      <div class="art-g">${L.map((a, n) => html`<${Carte} key=${a.slug} a=${a} n=${n}/>`)}</div></div></main>`;
    const a = L.find(x => x.slug === slug), C = corps[slug], lies = (C.lies || []).map(s => L.find(x => x.slug === s)).filter(Boolean);
    return html`<main class="art"><article class="art-in"><nav class="art-f" aria-label="Fil d’Ariane"><a href="#articles">Tous les articles</a><span>${a.rubrique}</span></nav>
      <h1>${a.titre}</h1><p class="art-m">Embellie · ${dateFr(a.date)} · ${a.min}${NB}min de lecture</p>
      <figure><img src=${a.photo} alt=${a.alt} width="800" height="500"/><figcaption>${a.legende ? a.legende + ' ' : ''}Photo : <a href=${a.lien} target="_blank" rel="noopener">${a.auteur}, Unsplash</a></figcaption></figure>
      <div class="art-x">${C.corps.map(([k, x]) => BLOC[k] ? BLOC[k](x) : null)}</div></article>
      ${lies.length > 0 && html`<section class="art-in art-l art-s"><h2>À lire aussi</h2><div class="art-g">${lies.map(x => html`<${Carte} key=${x.slug} a=${x} n=${9}/>`)}</div></section>`}</main>`;
  };
};
