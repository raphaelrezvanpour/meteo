// page « Neige à Noël » (#noel) : chances de neige à Noël et au Nouvel An, par commune et sur carte (France, Belgique, Suisse, Luxembourg).
// Données de la branche noel (outils/noel.py) : d/noel/jour.json (l'essentiel), v.json (valeurs de chaque commune), h/<dép>.json (évolution
// jour après jour et années blanches), cartes .webp et traits.json (frontières). Trois étapes selon la distance à la date :
// climatologie (ERA5, 30 derniers hivers) → ensemble (NOAA GEFS + ECMWF ENS, mêlé à la climatologie) → détail (prévision du site, à 5 jours).
// Rien n'est inventé ici : un chiffre absent du calcul s'affiche « — » ou la phrase le dit.
(window.EMB_PAGES = window.EMB_PAGES || {}).noel = E => {
  const { html, useState, useEffect, useRef, useMemo, NB, useMob } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const PAYS = { BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg' };
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const dC = iso => { const [, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOISC[m - 1]}`; };
  const jr = iso => { const d = +iso.slice(8, 10); return d === 1 ? '1er' : String(d); };
  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const hexAns = (h, ans) => { const o = []; if (!h) return o; for (let k = 0; k < ans.length; k++) { const by = parseInt(h.substr((k >> 3) * 2, 2), 16); if (by >> (7 - (k & 7)) & 1) o.push(ans[k]); } return o; };
  // classes de chance : mêmes paliers que la carte (outils/noel.py, PAL)
  const CL = [[75, 'très probable', '#EEF6FF', '#173A7A'], [50, 'probable', '#96C4F5', '#2F66B8'], [25, 'possible', '#4E86CD', '#5E93D6'], [10, 'peu probable', '#2E548C', '#9DB8DE'], [0, 'très peu probable', '#56657F', '#C9D2DF']];
  const cl = p => CL.find(c => p >= c[0]) || CL[CL.length - 1];
  const CONF = { fiable: ['Fiable', '#1E8E5A'], moyen: ['Moyen', '#C98A0B'], incertain: ['Incertain', '#C4561F'], statistique: ['Statistique', '#5B6680'] };

  const CSS = `.nl{--nv:#0A1630;--nv2:#13224A;--mu:#5B6680;font-family:Geist,system-ui,sans-serif}
.nl-h{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:radial-gradient(ellipse at 70% 0%,#1B3466 0%,#0C1C3D 45%,#081228 100%);color:#fff;overflow:hidden}
.nl-fl{position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(1.6px 1.6px at 12% 18%,rgba(255,255,255,.55) 50%,transparent 51%),radial-gradient(1.2px 1.2px at 32% 8%,rgba(255,255,255,.4) 50%,transparent 51%),radial-gradient(1.8px 1.8px at 58% 22%,rgba(255,255,255,.35) 50%,transparent 51%),radial-gradient(1.3px 1.3px at 84% 12%,rgba(255,255,255,.5) 50%,transparent 51%),radial-gradient(1.1px 1.1px at 70% 5%,rgba(255,255,255,.45) 50%,transparent 51%),radial-gradient(1.4px 1.4px at 4% 6%,rgba(255,255,255,.35) 50%,transparent 51%);opacity:.9}
.nl-in{position:relative;max-width:1240px;margin:0 auto;padding:22px 24px 26px;display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:28px;align-items:start}
.nl-tabs{display:inline-flex;gap:4px;padding:4px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.nl-tabs button{border:0;background:transparent;color:#C8D2E2;font:600 14px Geist,system-ui,sans-serif;padding:8px 16px;border-radius:999px;cursor:pointer;display:inline-flex;gap:7px;align-items:baseline}
.nl-tabs button small{font-weight:500;font-size:12px;opacity:.8}.nl-tabs button[aria-pressed=true]{background:#fff;color:#13224A}
.nl-t h1{margin:14px 0 4px;font:700 40px/1.06 Fraunces,Georgia,serif;letter-spacing:-.015em;text-wrap:balance}
.nl-res{margin:2px 0 8px;font-size:17px;line-height:1.4;color:#E6ECF5;max-width:40em;text-wrap:pretty}.nl-t .nl-cd{display:flex;align-items:baseline;gap:10px;color:#C8D2E2;font-size:14.5px}.nl-cd b{font:700 15px Geist,system-ui,sans-serif;color:#FFD27A}
.nl-mapw{position:relative;margin-top:16px;border-radius:18px;overflow:hidden;background:#0A1428;box-shadow:0 10px 40px rgba(0,0,0,.35)}
.nl-map{position:relative;width:100%;cursor:crosshair}.nl-map img{position:absolute;inset:0;width:100%;height:100%;display:block;-webkit-user-drag:none;user-select:none}
.nl-map .nl-ly{transition:opacity .35s ease}.nl-map svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.nl-lab{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;pointer-events:none;font:600 12px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 8px rgba(8,18,40,.95);display:flex;flex-direction:column;align-items:center;line-height:1.1}
.nl-lab i{display:block;width:5px;height:5px;border-radius:50%;background:#fff;margin-bottom:2px;box-shadow:0 0 0 1.5px rgba(8,18,40,.8)}.nl-lab b{font-size:12.5px;color:#FFD27A}.nl-lab.nl-me i{width:10px;height:10px;background:#FFD27A;box-shadow:0 0 0 2px #0A1630,0 0 0 5px rgba(255,210,122,.35)}
.nl-mt{position:absolute;left:12px;top:12px;display:flex;gap:6px;flex-wrap:wrap;z-index:2}
.nl-seg{display:inline-flex;padding:3px;border-radius:999px;background:rgba(8,16,33,.82);border:1px solid rgba(255,255,255,.18);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.nl-seg button{border:0;background:transparent;color:#C8D2E2;font:600 12.5px Geist,system-ui,sans-serif;padding:6px 12px;border-radius:999px;cursor:pointer}.nl-seg button[aria-pressed=true]{background:#fff;color:#13224A}
.nl-lg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:10px 14px;background:rgba(8,16,33,.9);font-size:12px;color:#C8D2E2}
.nl-lg span{display:inline-flex;align-items:center;gap:6px}.nl-lg i{display:block;width:16px;height:10px;border-radius:2px}.nl-lg .nl-src{margin-left:auto;color:#8E9AB0}
.nl-pn{display:flex;flex-direction:column;gap:14px;padding-top:56px}
.nl-q{position:relative}.nl-q input{width:100%;box-sizing:border-box;height:50px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;font:500 16px Geist,system-ui,sans-serif;padding:0 16px 0 44px;outline:none}
.nl-q input::placeholder{color:#AEBBD0}.nl-q input:focus{border-color:#FFD27A;background:rgba(255,255,255,.14)}.nl-q svg{position:absolute;left:15px;top:15px}
.nl-sug{position:absolute;left:0;right:0;top:54px;z-index:9;background:#fff;color:#13224A;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.3);overflow:hidden;margin:0;padding:4px 0;list-style:none}
.nl-sug button{display:flex;justify-content:space-between;gap:10px;width:100%;border:0;background:none;padding:10px 16px;font:500 15px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;text-align:left}.nl-sug button:hover,.nl-sug button:focus{background:#EEF3FA}.nl-sug small{color:#5B6680}
.nl-geo{border:0;background:none;color:#C8D2E2;font:500 13px Geist,system-ui,sans-serif;text-decoration:underline;cursor:pointer;padding:0;align-self:flex-start}
.nl-card{background:#fff;color:#13224A;border-radius:18px;padding:18px 20px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.nl-cn{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.nl-cn h2{margin:0;font:700 22px/1.15 Fraunces,Georgia,serif}.nl-cn small{color:#5B6680;font-size:12.5px;white-space:nowrap}
.nl-gz{display:flex;gap:16px;align-items:center;margin:12px 0 6px}.nl-gz svg{flex:none}
.nl-ph{margin:0;font-size:16px;line-height:1.4;font-weight:600;text-wrap:pretty}.nl-ph2{margin:4px 0 0;font-size:13.5px;line-height:1.45;color:#5B6680}
.nl-pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;background:#F2F4F8}.nl-pill i{width:7px;height:7px;border-radius:50%;background:currentColor;display:block}
.nl-dl{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin:12px 0 0;padding:12px 0 0;border-top:1px solid #ECE8E0}.nl-dl dt{font-size:12px;color:#5B6680}.nl-dl dd{margin:1px 0 0;font-weight:650;font-size:15px;font-variant-numeric:tabular-nums}
.nl-ev{margin-top:12px;padding-top:12px;border-top:1px solid #ECE8E0}.nl-evt{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:#5B6680}.nl-evt b{color:#13224A;font-size:14px}
.nl-bars{display:flex;align-items:flex-end;gap:5px;height:64px;margin-top:8px}.nl-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:3px;min-width:0}
.nl-bars i{display:block;width:100%;max-width:26px;border-radius:4px 4px 1px 1px;background:#9DB8DE;min-height:2px}.nl-bars div:last-child i{background:#2F66B8}.nl-bars span{font-size:10.5px;color:#5B6680;white-space:nowrap}.nl-bars em{font-style:normal;font-size:10.5px;font-weight:700;color:#13224A}
.nl-act{display:flex;gap:8px;margin-top:14px}.nl-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;border-radius:12px;border:1px solid #D8DEE8;background:#fff;color:#13224A;font:600 14.5px Geist,system-ui,sans-serif;cursor:pointer}
.nl-btn.nl-b1{background:#13224A;color:#fff;border-color:#13224A}.nl-btn:hover{filter:brightness(.96)}
.nl-al{margin-top:12px;padding:12px 14px;border-radius:12px;background:#F4F7FC;font-size:13.5px;line-height:1.45}.nl-al p{margin:0 0 8px}.nl-al .nl-seg2{display:flex;gap:6px;flex-wrap:wrap}
.nl-al .nl-seg2 button{border:1px solid #C9D5E8;background:#fff;color:#13224A;border-radius:999px;padding:6px 12px;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.nl-al .nl-seg2 button[aria-pressed=true]{background:#13224A;color:#fff;border-color:#13224A}
.nl-al .nl-seg2 .nl-act2{background:#13224A;color:#fff;border-color:#13224A;margin-left:auto}.nl-vide{font-size:14px;color:#C8D2E2;line-height:1.5}
.nl-b{max-width:1240px;margin:0 auto;padding:28px 24px 10px}.nl-b h2{font:700 24px/1.2 Fraunces,Georgia,serif;color:#13224A;margin:0 0 4px}.nl-b .nl-sub{margin:0 0 14px;color:#5B6680;font-size:14px}
.nl-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.nl-ls{background:#fff;border:1px solid #ECE8E0;border-radius:16px;padding:6px 0}.nl-ls h3{margin:10px 16px 6px;font-size:13px;letter-spacing:.05em;text-transform:uppercase;color:#5B6680}
.nl-row{display:grid;grid-template-columns:minmax(0,1fr) 92px 46px;align-items:center;gap:10px;width:100%;border:0;background:none;padding:8px 16px;font:500 14.5px Geist,system-ui,sans-serif;color:#13224A;text-align:left;cursor:pointer}.nl-row:hover{background:#F6F8FB}
.nl-row span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nl-row small{color:#5B6680;font-size:12px;margin-left:5px}.nl-row .nl-bar{height:8px;border-radius:4px;background:#EEF1F6;overflow:hidden}.nl-row .nl-bar i{display:block;height:100%;border-radius:4px}
.nl-row b{text-align:right;font-variant-numeric:tabular-nums}.nl-row b small{display:block;font-weight:500;margin:0;font-size:11px}
.nl-et{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.nl-st{border:1px solid #ECE8E0;border-radius:16px;padding:16px 18px;background:#fff}.nl-st.on{border-color:#2F66B8;box-shadow:0 0 0 2px rgba(47,102,184,.15);background:#F7FAFF}
.nl-st b{display:flex;align-items:center;gap:8px;font-size:15px;color:#13224A}.nl-st b i{font-style:normal;display:inline-flex;width:24px;height:24px;border-radius:50%;background:#EEF1F6;align-items:center;justify-content:center;font-size:12.5px}.nl-st.on b i{background:#2F66B8;color:#fff}
.nl-st p{margin:6px 0 0;font-size:13.5px;line-height:1.5;color:#3A4660}.nl-st em{display:block;font-style:normal;margin-top:8px;font-size:12px;font-weight:700;color:#2F66B8}
.nl-def{margin-top:14px;font-size:13.5px;line-height:1.55;color:#3A4660;max-width:880px}.nl-def b{color:#13224A}
.nl-src2{font-size:12.5px;color:#5B6680;line-height:1.55;margin:18px 0 30px}
@media (max-width:900px){.nl-res{font-size:15px;margin:0 0 6px}.nl-in{grid-template-columns:1fr;padding:14px 14px 18px;gap:12px}.nl-t h1{font-size:27px;margin:12px 0 4px}.nl-pn{padding-top:0;margin-top:14px}.nl-q{margin-top:10px}.nl-tabs button{padding:7px 12px;font-size:13.5px}
 .nl-mapw{margin:12px -14px 0;border-radius:0}.nl-lab{font-size:11px}.nl-lab b{font-size:11.5px}.nl-lg{font-size:11.5px;gap:4px 9px;padding:8px 12px;flex-wrap:nowrap}.nl-lg i{width:13px;height:9px}.nl-lg span{gap:4px;white-space:nowrap}.nl-lg .nl-src{white-space:normal}.nl-lg .nl-src{display:none}.nl-srcm{display:block;padding:0 12px 8px;margin-top:-2px;background:rgba(8,16,33,.9);font-size:11px;color:#8E9AB0}
 .nl-card{padding:16px}.nl-b{padding:22px 14px 6px}.nl-g3,.nl-et{grid-template-columns:1fr}.nl-b h2{font-size:21px}.nl-row{padding:9px 14px}}`;
  const css = () => { if (!document.getElementById('css-nl')) { const s = document.createElement('style'); s.id = 'css-nl'; s.textContent = CSS; document.head.appendChild(s); } };

  // ---------- données ----------
  const COMM = { p: null }; const communes = () => COMM.p || (COMM.p = fetch('communes.json').then(r => r.json()));
  const VAL = { p: null }; const valeurs = () => VAL.p || (VAL.p = fetch(E.img('noel', 'v.json'), { cache: 'no-cache' }).then(r => r.json()).then(v => { for (const k in v) if (typeof v[k] === 'string' && k !== 'maj') v[k] = b64(v[k]); return v; }));
  const TR = { p: null }; const traits = () => TR.p || (TR.p = fetch(E.img('noel', 'traits.json')).then(r => r.json()).catch(() => null));
  const HI = {}; const hist = g => HI[g] || (HI[g] = fetch(E.img('noel', 'h/' + g + '.json'), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null));
  // tous les lieux : communes françaises, puis villes voisines (etr), puis stations (st), dans l'ordre de v.json
  const lieux = (C, V) => { const L = C.map((c, i) => ({ i, n: c[0], id: c[1], dep: c[2], la: c[3], lo: c[4], pop: c[5] || 0, z: c[6] }));
    const rang = {}; for (const l of L) { l.g = l.dep; l.r = rang[l.dep] = (rang[l.dep] ?? -1) + 1; }
    V.etr.forEach((e, k) => L.push({ i: C.length + k, n: e[0], pays: e[1], la: e[2], lo: e[3], z: e[4], pop: 0, g: 'etr', r: k }));
    V.st.forEach((s, k) => L.push({ i: C.length + V.etr.length + k, n: s[0], st: s[1], la: s[2], lo: s[3], z: s[4], pop: 0, g: 'etr', r: V.etr.length + k }));
    for (const l of L) l.k = norm(l.n); return L; };
  const lieuNom = l => l.pays ? PAYS[l.pays] : l.st ? 'station' : l.dep;

  // ---------- géométrie de la carte (Mercator, comme le calcul) ----------
  const merc = la => 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360));
  const xy = (M, la, lo) => [(lo - M.lon[0]) * M.k / M.w, (merc(M.lat[1]) - merc(la)) * M.k / M.h];
  const versLaLo = (M, fx, fy) => [180 / Math.PI * (2 * Math.atan(Math.exp((merc(M.lat[1]) - fy * M.h / M.k) * Math.PI / 180)) - Math.PI / 2), M.lon[0] + fx * M.w / M.k];

  // jauge en demi-cercle
  const Jauge = ({ p, s = 116, sur }) => { const r = s / 2 - 9, c = s / 2, a0 = Math.PI, f = Math.max(0, Math.min(100, ok(p) ? p : 0)) / 100, a = a0 + f * Math.PI, x = c + r * Math.cos(a), y = c + r * Math.sin(a), col = ok(p) ? cl(p)[3] : '#C9D2DF';
    return html`<svg width=${s} height=${s / 2 + 14} viewBox=${`0 0 ${s} ${s / 2 + 14}`} aria-hidden="true"><path d=${`M${c - r} ${c}A${r} ${r} 0 0 1 ${c + r} ${c}`} fill="none" stroke="#EEF1F6" stroke-width="12" stroke-linecap="round"/>
      ${f > 0 && html`<path d=${`M${c - r} ${c}A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke=${col} stroke-width="12" stroke-linecap="round"/>`}
      <text x=${c} y=${c - 2} text-anchor="middle" font-size="30" font-weight="700" fill="#13224A" font-family="Geist,system-ui,sans-serif">${ok(p) ? p : '—'}<tspan font-size="16" dx="1">%</tspan></text>
      ${sur && html`<text x=${c} y=${c + 13} text-anchor="middle" font-size="11" fill="#5B6680" font-family="Geist,system-ui,sans-serif">${sur}</text>`}</svg>`; };

  // compte à rebours
  const rebours = (iso, now) => { const t = Date.parse(iso + ':00+01:00') - now; if (t <= 0) return null; const j = Math.floor(t / 864e5), h = Math.floor(t % 864e5 / 36e5); return j >= 1 ? `${j}${NB}j ${h}${NB}h` : `${h}${NB}h ${Math.floor(t % 36e5 / 6e4)}${NB}min`; };

  // ---------- la phrase d'une commune ----------
  function phrase(ev, l, x, J) {
    const n = l.n, Nom = ev.nom, a = J.ans_clim || [], c = x.c, nb = ok(c) ? Math.round(c * 30 / 100) : null, hab = ok(nb) ? `${nb}${NB}${Nom === 'Noël' ? (nb > 1 ? 'Noëls' : 'Noël') : 'fois'} sur 30` : '—';
    const blanc = Nom === 'Noël' ? 'un Noël blanc' : 'de la neige au Nouvel An';
    if (ev.phase === 'clim') {
      const deb = new Date(Date.parse(ev.date + 'T12:00Z') - 16 * 864e5);
      return [`D’habitude, ${hab} ${Nom === 'Noël' ? 'sont blancs' : 'avec de la neige'} à ${n}.`, `Statistique des hivers ${a[0]}-${a[1]}, pas encore une prévision : les scénarios des prévisionnistes verront ${Nom === 'Noël' ? 'Noël' : 'le Nouvel An'} à partir du ${deb.getUTCDate() === 1 ? '1er' : deb.getUTCDate()} ${MOIS[deb.getUTCMonth()]}.`];
    }
    const p = x.p, k = cl(p)[1];
    const l1 = p >= 75 ? `Neige très probable à ${n} : ${p}${NB}% de chances pour ${blanc}.` : p >= 10 ? `${p}${NB}% de chances pour ${blanc} à ${n}.` : `Peu de chances pour ${blanc} à ${n} (${p}${NB}%).`;
    let l2 = `D’habitude : ${hab}.`;
    if (ev.phase === 'detail' && ok(x.d)) l2 = x.d >= 1 ? `La prévision détaillée du site annonce environ ${Math.round(x.d)}${NB}cm${ok(x.dh) ? `, dès ${heureF(ev, x.dh)}` : ''}. ${l2}` : `La prévision détaillée du site ne voit pas de neige qui tombe. ${l2}`;
    else if (ok(x.e) && ev.ens) { const k_ = Math.round(x.e * ev.ens.n / 100); l2 = `${k_ ? k_ + ' scénarios sur ' + ev.ens.n + ' voient' : 'Aucun des ' + ev.ens.n + ' scénarios ne voit'} de la neige. ${l2}${ev.poids_ensemble < 1 ? ' La chance tient compte des deux.' : ''}`; }
    return [l1, l2, k];
  }
  const heureF = (ev, h) => { const d = new Date(Date.parse(ev.fenetre[0] + ':00+01:00') + h * 36e5 + 36e5); return `le ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} vers ${d.getUTCHours()}${NB}h`; };   // heure de Paris

  // ---------- partage : image dessinée sur place (carte + phrase), puis partage natif ou téléchargement ----------
  async function partage(J, ev, l, x, M, mode) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const charge = s => new Promise((ok_, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok_(i); i.onerror = ko; i.src = s; });
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#13285A'); gr.addColorStop(1, '#081228'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    try { const f = await charge(E.img('noel', M.fond)), c = await charge(E.img('noel', mode === 'habitude' ? ev.clim : ev.carte)); const mw = 900, mh = mw * M.h / M.w, mx = (W - mw) / 2, my_ = 330; /* carte de 330 à ~1172 : le bas reste libre pour le pied */ g.save(); g.beginPath(); g.roundRect ? g.roundRect(mx, my_, mw, mh, 28) : g.rect(mx, my_, mw, mh); g.clip(); g.drawImage(f, mx, my_, mw, mh); g.drawImage(c, mx, my_, mw, mh);
      const T = await traits(); if (T && window.Path2D) { const k = mw / T.w; g.translate(mx, my_); g.scale(k, mh / T.h); g.lineWidth = 1.6 / k; g.strokeStyle = 'rgba(170,200,240,.6)'; g.stroke(new Path2D(T.cote)); g.setLineDash([5 / k, 3 / k]); g.strokeStyle = 'rgba(255,255,255,.6)'; g.stroke(new Path2D(T.pays)); }
      g.restore();
      if (l) { const [fx, fy] = xy(M, l.la, l.lo); g.fillStyle = '#FFD27A'; g.beginPath(); g.arc(mx + fx * mw, my_ + fy * mh, 13, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#0A1630'; g.stroke(); } } catch (e) {}
    g.fillStyle = '#FFD27A'; g.font = '600 34px Geist, system-ui, sans-serif'; g.fillText(`${ev.nom.toUpperCase()} ${ev.date.slice(0, 4)} · NEIGE OU PAS ?`, 60, 90);
    g.fillStyle = '#fff'; g.font = '700 58px Fraunces, Georgia, serif';
    const t1 = l ? (ev.phase === 'clim' ? `${l.n} : ${Math.round(x.c * 30 / 100)} ${ev.nom === 'Noël' ? 'Noëls blancs' : 'Nouvel An blancs'} sur 30` : `${l.n} : ${x.p} % de chances ${ev.cle === 'noel' ? 'de Noël blanc' : 'de neige au Nouvel An'}`) : (ev.phase === 'clim' ? 'Où neige-t-il d’habitude ?' : 'Où la neige est possible');
    const mots = t1.split(' '), lignes = []; let cur = ''; for (const m of mots) { const t = cur ? cur + ' ' + m : m; if (g.measureText(t).width > 960 && cur) { lignes.push(cur); cur = m; } else cur = t; } lignes.push(cur);
    lignes.slice(0, 2).forEach((t, k) => g.fillText(t, 60, 170 + k * 72));
    g.fillStyle = '#C8D2E2'; g.font = '400 30px Geist, system-ui, sans-serif';
    g.fillText(ev.phase === 'clim' ? `Statistique des 30 derniers hivers` : `Prévision du ${new Date(Date.parse(J.maj)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} · ${(CONF[ev.confiance] || [''])[0].toLowerCase()}`, 60, 300);
    g.fillStyle = '#fff'; g.font = '600 34px Geist, system-ui, sans-serif'; g.fillText('embelliemeteo.com', 60, H - 58);
    g.fillStyle = '#C8D2E2'; g.font = '400 26px Geist, system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('Et chez toi ? Mise à jour chaque jour.', W - 60, H - 58); g.textAlign = 'left';
    const url = location.origin + location.pathname + (l ? `?c=${encodeURIComponent(l.id || l.st || norm(l.n).replace(/ /g, '-'))}` : '') + '#noel';
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')), fic = new File([blob], 'embellie-neige-' + ev.cle + '.png', { type: 'image/png' }), txt = l ? `${t1} – et chez toi ?` : t1;
    try { if (navigator.canShare && navigator.canShare({ files: [fic] })) return await navigator.share({ files: [fic], title: 'Embellie', text: txt + ' ' + url }); if (navigator.share) return await navigator.share({ title: 'Embellie', text: txt, url }); } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fic.name; a.click(); try { await navigator.clipboard.writeText(url); } catch (e) {}
  }

  // ---------- la carte ----------
  function Carte({ J, ev, M, mode, setMode, lieu, choisit, L, mob }) {
    const [T, setT] = useState(null), ref = useRef(null);
    useEffect(() => { traits().then(setT); }, []);
    const labs = useMemo(() => { const g = (ev.grandes || []).slice(0, mob ? 9 : 17); const o = g.map(x => ({ ...x, ...(L ? { la: L[x.i].la, lo: L[x.i].lo } : {}) })).filter(x => ok(x.la));
      // évite les chevauchements (ordre : population)
      const pris = []; return o.filter(x => { const [fx, fy] = xy(M, x.la, x.lo); const bon = !pris.some(([a, b]) => Math.abs(a - fx) < (mob ? .12 : .085) && Math.abs(b - fy) < .05); if (bon) pris.push([fx, fy]); return bon; }); }, [ev, L, mob]);
    const clic = e => { if (!L) return; const b = ref.current.getBoundingClientRect(), [la, lo] = versLaLo(M, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); let best = null, d0 = 1e9;
      for (const l of L) { if (l.pop < 300 && !l.pays && !l.st) continue; const d = (l.la - la) ** 2 + ((l.lo - lo) * .7) ** 2; if (d < d0) { d0 = d; best = l; } } if (best && d0 < .05) choisit(best); };
    const vk = x => mode === 'habitude' ? x.c : x.p;
    const leg = CL.slice(0, 4).reverse();
    // légende : libellés courts sur téléphone, pour tenir sur une ligne
    const moins = html`<span><i style="background:#1E2D4D;outline:1px solid rgba(255,255,255,.18)"/>${mob ? '<10' : 'moins de 10' + NB + '%'}</span>`;
    return html`<div class="nl-mapw"><div class="nl-map" ref=${ref} style=${`aspect-ratio:${M.w}/${M.h}`} onClick=${clic} role="img" aria-label=${`Carte des chances de neige à ${ev.nom}`}>
      <img src=${E.img('noel', M.fond)} alt=""/>
      <img class="nl-ly" src=${E.img('noel', ev.carte)} alt="" style=${`opacity:${mode === 'habitude' ? 0 : 1}`}/>
      <img class="nl-ly" src=${E.img('noel', ev.clim)} alt="" style=${`opacity:${mode === 'habitude' ? 1 : 0}`}/>
      ${T && html`<svg viewBox=${`0 0 ${T.w} ${T.h}`} preserveAspectRatio="none"><path d=${T.lacs} fill="rgba(10,20,40,.7)" stroke="rgba(160,190,230,.35)" stroke-width="1"/><path d=${T.cote} fill="none" stroke="rgba(170,200,240,.55)" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d=${T.pays} fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/></svg>`}
      ${labs.filter(x => !lieu || x.i !== lieu.i).map(x => { const [fx, fy] = xy(M, x.la, x.lo); return html`<span class="nl-lab" style=${`left:${fx * 100}%;top:${fy * 100}%`}><i/>${x.n}<b>${vk(x)}${NB}%</b></span>`; })}
      ${lieu && (() => { const [fx, fy] = xy(M, lieu.la, lieu.lo); return html`<span class="nl-lab nl-me" style=${`left:${fx * 100}%;top:${fy * 100}%`}><i/>${lieu.n}</span>`; })()}
      <div class="nl-mt" onClick=${e => e.stopPropagation()}><div class="nl-seg" role="group" aria-label="Que montrer">${ev.phase !== 'clim' && html`<button type="button" aria-pressed=${mode !== 'habitude'} onClick=${() => setMode('annee')}>Cette année</button>`}<button type="button" aria-pressed=${mode === 'habitude' || ev.phase === 'clim'} onClick=${() => setMode('habitude')}>D’habitude</button></div></div></div>
      <div class="nl-lg">${moins}${leg.map(c => html`<span><i style=${`background:${c[2]}`}/>${c === leg[leg.length - 1] ? (mob ? `${c[0]}+${NB}%` : `${c[0]}${NB}% et plus`) : `${c[0]}–${CL[CL.indexOf(c) - 1][0]}${mob ? '' : NB + '%'}`}</span>`)}
        <span class="nl-src">${mode === 'habitude' || ev.phase === 'clim' ? `Part des hivers ${J.evenements[ev.cle].ans_clim.join('-')} avec neige (ERA5)` : `${ev.ens ? ev.ens.n + ' scénarios (NOAA, ECMWF)' : ''}${ev.poids_ensemble < 1 ? ' mêlés à 30 ans d’historique' : ''}`}</span></div>${mob && html`<div class="nl-srcm">${mode === 'habitude' || ev.phase === 'clim' ? `Part des hivers ${J.evenements[ev.cle].ans_clim.join('-')} avec neige (ERA5)` : `${ev.ens ? ev.ens.n + ' scénarios (NOAA, ECMWF)' : ''}${ev.poids_ensemble < 1 ? ' mêlés à 30 ans d’historique' : ''}`}</div>`}</div>`;
  }

  // ---------- fiche d'une commune ----------
  function Fiche({ J, ev, l, V, h, M, mode }) {
    const [al, setAl] = useState(null), [msg, setMsg] = useState('');
    if (!l || !V) return null;
    const i = l.i, g = k => { const a = V[ev.cle + k]; return a ? a[i] : null; }, nn = v => v === 255 || v == null ? null : v;
    const x = { p: g(''), c: g('_c'), e: g('_e'), s: g('_s'), f: g('_f'), d: nn(g('_d')) != null ? g('_d') / 2 : null, dh: nn(g('_dh')), cm: [nn(g('_cm_bas')), nn(g('_cm_med')), nn(g('_cm_haut'))] };
    const [l1, l2] = phrase(ev, l, x, J.evenements[ev.cle]);
    const hh = h && h[ev.cle], serie = hh ? hh.dates.map((d, k) => [d, hh.p[k] && hh.p[k][l.r]]).filter(z => ok(z[1])) : [];
    const ans = hh ? hexAns(hh.ans[l.r], J.ans) : [], recents = ans.slice(-3).reverse();
    const conf = CONF[ev.confiance] || CONF.statistique, hier = serie.length >= 2 ? serie[serie.length - 2][1] : null;
    const pv = ev.phase === 'clim' || mode === 'habitude' ? x.c : x.p;
    const cmTxt = x.cm[1] != null ? (x.cm[0] !== x.cm[2] ? `${x.cm[0]} à ${x.cm[2]}${NB}cm` : `${x.cm[1]}${NB}cm`) : '—';
    return html`<div class="nl-card" aria-live="polite">
      <div class="nl-cn"><h2>${l.n}</h2><small>${lieuNom(l)}${ok(l.z) ? ` · ${l.z}${NB}m` : ''}</small></div>
      <div class="nl-gz"><${Jauge} p=${pv} sur=${ev.phase === 'clim' || mode === 'habitude' ? 'd’habitude' : 'de chances'}/><div><p class="nl-ph">${l1}</p><p class="nl-ph2">${l2}</p></div></div>
      <span class="nl-pill" style=${`color:${conf[1]}`}><i/>${ev.phase === 'clim' ? 'Statistique, pas une prévision' : `${conf[0]} · prévision à ${Math.max(0, Math.round(ev.avance_j))}${NB}jours`}</span>
      ${ev.phase !== 'clim' ? html`<dl class="nl-dl"><div><dt>Neige au sol le ${jr(ev.matin)} au matin</dt><dd>${ok(x.s) ? x.s + NB + '%' : '—'}</dd></div><div><dt>Neige qui tombe (${jr(ev.fenetre[0])} soir et ${jr(ev.matin)})</dt><dd>${ok(x.f) ? x.f + NB + '%' : '—'}</dd></div>
          <div><dt>Si elle tombe</dt><dd>${cmTxt}</dd></div><div><dt>D’habitude</dt><dd>${ok(x.c) ? x.c + NB + '%' : '—'}</dd></div></dl>`
        : html`<dl class="nl-dl"><div><dt>Hivers avec neige</dt><dd>${ok(x.c) ? Math.round(x.c * 30 / 100) + ' sur 30' : '—'}</dd></div><div><dt>Les derniers</dt><dd>${recents.length ? recents.join(', ') : 'aucun depuis ' + J.ans[0]}</dd></div></dl>`}
      ${ev.phase !== 'clim' && serie.length > 1 && html`<div class="nl-ev"><div class="nl-evt"><span>Jour après jour</span><b>${ok(hier) ? `Hier ${hier}${NB}%, aujourd’hui ${serie[serie.length - 1][1]}${NB}%` : ''}</b></div>
        <div class="nl-bars">${(() => { const S8 = serie.slice(-8), mx = Math.max(20, ...S8.map(z => z[1])); return S8.map(([d, p]) => html`<div><em>${p}</em><i style=${`height:${Math.max(3, p / mx * 42)}px`}/><span>${dC(d)}</span></div>`); })()}</div></div>`}
      ${ev.phase !== 'clim' && recents.length > 0 && html`<p class="nl-ph2" style="margin-top:10px">Derniers ${ev.cle === 'noel' ? 'Noëls blancs' : 'Nouvel An blancs'} ici : ${recents.join(', ')}.</p>`}
      <div class="nl-act"><button type="button" class="nl-btn nl-b1" onClick=${() => setAl(al ? null : 1)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.3 1H5.7zM10.6 19.6h2.8"/></svg>M’alerter</button>
        <button type="button" class="nl-btn" onClick=${() => partage(J, ev, l, x, M, mode).catch(() => {})}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M6 11H5v10h14V11h-1"/></svg>Partager</button></div>
      ${al && html`<div class="nl-al"><p><b>Préviens-moi si la neige devient probable à ${l.n}</b> pour Noël et le Nouvel An. Une notification quand la chance franchit le seuil, puis la veille si elle se confirme. Rien d’autre.</p>
        <div class="nl-seg2">${[[1, 'dès 30 %'], [2, 'dès 60 %']].map(([v, t]) => html`<button type="button" aria-pressed=${al === v} onClick=${() => setAl(v)}>${t}</button>`)}
        <button type="button" class="nl-act2" onClick=${() => { if (!E.alerteNoel) return setMsg('Les alertes Noël ouvrent très bientôt.'); setMsg('Activation…'); E.alerteNoel({ id: l.id ? 'c' + l.id : 'x-' + norm(l.n).replace(/ /g, '-'), n: l.n, la: l.la, lo: l.lo, dep: l.dep || null }, al).then(r => setMsg(r || 'C’est noté : tu seras prévenu.')).catch(e => setMsg(e && e.message || 'L’activation n’a pas marché.')); }}>Activer</button></div>
        ${msg && html`<p style="margin:8px 0 0;font-weight:600">${msg}</p>`}</div>`}</div>`;
  }

  // ---------- listes ----------
  const Ligne = ({ x, mode, ev, onClick }) => { const v = ev.phase === 'clim' || mode === 'habitude' ? x.c : x.p, c = cl(v), d = ok(x.hier) && ev.phase !== 'clim' && mode !== 'habitude' ? x.p - x.hier : null;
    return html`<button type="button" class="nl-row" onClick=${onClick}><span>${x.n}<small>${x.pays ? PAYS[x.pays] : x.st ? x.z + NB + 'm' : x.dep}</small></span><span class="nl-bar"><i style=${`width:${Math.max(2, v)}%;background:${c[3]}`}/></span><b>${v}${NB}%${d ? html`<small style=${`color:${d > 0 ? '#2F66B8' : '#8A94A8'}`}>${d > 0 ? '▲' : '▼'}${NB}${Math.abs(d)}</small>` : ''}</b></button>`; };

  // ---------- la page ----------
  return function Noel() {
    css(); const mob = useMob();
    const [J, setJ] = useState(null), [err, setErr] = useState(false), [ek, setEk] = useState(null), [mode, setMode] = useState('annee'), [V, setV] = useState(null), [L, setL] = useState(null), [lieu, setLieu] = useState(null), [q, setQ] = useState(''), [h, setH] = useState(null), [now, setNow] = useState(Date.now());
    useEffect(() => { const t0 = document.title; document.title = 'Neige à Noël : les chances chez toi · Embellie';
      E.charge('noel').then(setJ).catch(() => setErr(true)); valeurs().then(setV).catch(() => {});
      const t = setInterval(() => setNow(Date.now()), 6e4); return () => { document.title = t0; clearInterval(t); }; }, []);
    useEffect(() => { if (!V) return; communes().then(C => setL(lieux(C, V))).catch(() => {}); }, [V]);
    // commune de départ : ?c= dans l'adresse, sinon la ville du site, sinon rien
    useEffect(() => { if (!L || lieu) return; const qs = new URLSearchParams(location.search).get('c'), v = E.ville();
      const t = qs ? L.find(l => l.id === qs || l.st === qs || norm(l.n).replace(/ /g, '-') === qs) : v ? (L.find(l => 'c' + l.id === v.id || l.id === v.id) || L.find(l => l.k === norm(v.nom))) : null; if (t) setLieu(t); }, [L]);
    useEffect(() => { setH(null); if (lieu) hist(lieu.g).then(setH); }, [lieu && lieu.g]);
    if (err) return html`<main class="pg"><h1>Neige à Noël</h1><p>Les données ne sont pas disponibles pour l’instant. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="nl"><section class="nl-h"><div class="nl-in"><p class="nl-vide">Chargement…</p></div></section></main>`;
    const evs = Object.values(J.evenements), k = ek || (evs.find(e => e.avance_j > -1) || evs[0]).cle, ev = J.evenements[k], M = J.carte;
    const md = ev.phase === 'clim' ? 'habitude' : mode;
    const sug = q.length >= 2 && L ? (() => { const s = norm(q); return L.filter(l => l.k.startsWith(s)).sort((a, b) => (b.pop - a.pop) || (a.n.length - b.n.length)).slice(0, 7); })() : [];
    const choisit = l => { setLieu(l); setQ(''); };
    const geo = () => navigator.geolocation && navigator.geolocation.getCurrentPosition(p => { if (!L) return; let b = null, d0 = 1e9; for (const l of L) { const d = (l.la - p.coords.latitude) ** 2 + (l.lo - p.coords.longitude) ** 2; if (d < d0) { d0 = d; b = l; } } if (b) choisit(b); }, () => {});
    const rb = rebours(ev.matin, now);
    const titre = ev.cle === 'noel' ? 'Y aura-t-il de la neige à Noël ?' : 'De la neige pour le Nouvel An ?';
    const ttop = (t, L_, ev_, vide) => html`<div class="nl-ls"><h3>${t}</h3>${vide && md !== 'habitude' && ev_.phase !== 'clim' && !L_.some(x => x.p >= 5) ? html`<p class="nl-ph2" style="margin:4px 16px 12px">Aucune ne dépasse 5${NB}% pour l’instant.</p>` : L_.map(x => html`<${Ligne} x=${x} ev=${ev_} mode=${md} onClick=${() => { const l = L && L[x.i]; if (l) { choisit(l); scrollTo({ top: 0, behavior: 'smooth' }); } }}/>`)}</div>`;
    const tri = (A, f) => md === 'habitude' ? [...A].sort((a, b) => b.c - a.c) : A;
    const etape = ev.phase === 'clim' ? 0 : ev.phase === 'ensemble' ? 1 : 2;
    const recherche = html`<div class="nl-q"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#AEBBD0" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input type="search" placeholder="Ta commune ou ta station" aria-label="Chercher ma commune" value=${q} onInput=${e => setQ(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && sug[0]) choisit(sug[0]); }}/>
        ${sug.length > 0 && html`<ul class="nl-sug">${sug.map(l => html`<li><button type="button" onClick=${() => choisit(l)}><span>${l.n}</span><small>${lieuNom(l)}</small></button></li>`)}</ul>`}</div>`;
    const fiche = html`${!lieu && html`<button type="button" class="nl-geo" onClick=${geo}>Utiliser ma position</button>`}
      ${lieu ? html`<${Fiche} J=${J} ev=${ev} l=${lieu} V=${V} h=${h} M=${M} mode=${md}/>` : html`<div class="nl-card"><p class="nl-ph">Cherche ta commune pour voir tes chances, jour après jour.</p><p class="nl-ph2">${ev.phase === 'clim' ? 'D’habitude' : 'Aujourd’hui'}, ${ev.part_communes.p25}${NB}% des communes françaises ont au moins 25${NB}% de chances. Ou touche la carte.</p></div>`}`;
    const panneau = html`<div class="nl-pn">${recherche}${fiche}</div>`;
    return html`<main class="nl">
      <section class="nl-h"><div class="nl-fl"/><div class="nl-in">
        <div class="nl-t"><div class="nl-tabs" role="group" aria-label="Quelle fête">${evs.map(e => html`<button type="button" aria-pressed=${e.cle === k} onClick=${() => setEk(e.cle)}>${e.nom}<small>${e.jour_fr.replace(/^\w+ /, '')}</small></button>`)}</div>
          <h1>${titre}</h1>
          ${ev.resume && html`<p class="nl-res">${md === 'habitude' && ev.resume_clim ? ev.resume_clim : ev.resume}</p>`}
          <div class="nl-cd">${rb ? html`<span>${ev.nom} dans <b>${rb}</b></span>` : html`<span>C’est ${ev.nom.toLowerCase() === 'noël' ? 'Noël' : 'le Nouvel An'} !</span>`}<span>· mis à jour chaque jour</span></div>
          ${mob && recherche}
          <${Carte} J=${J} ev=${ev} M=${M} mode=${md} setMode=${setMode} lieu=${lieu} choisit=${choisit} L=${L} mob=${mob}/>
          ${mob && html`<div class="nl-pn">${fiche}</div>`}</div>
        ${!mob && panneau}</div></section>
      <section class="nl-b"><h2>${md === 'habitude' ? `Où ${ev.cle === 'noel' ? 'Noël est le plus souvent blanc' : 'il neige le plus souvent au Nouvel An'}` : 'Les mieux placés cette année'}</h2>
        <p class="nl-sub">${md === 'habitude' ? `Part des hivers ${ev.ans_clim.join('-')} avec de la neige.` : `Chances de neige au sol le matin ou de neige qui tombe, ${ev.jour_fr}. Flèche : changement depuis hier.`}</p>
        <div class="nl-g3">${ttop('Grandes villes', tri(ev.grandes).slice(0, 10), ev)}${ttop('Villes de 15 000 habitants et plus', tri(ev.top_villes), ev, true)}${ttop('Stations de ski', tri(ev.top_stations), ev)}</div></section>
      <section class="nl-b"><h2>Comment on calcule</h2><p class="nl-sub">Plus ${ev.nom} approche, plus la réponse s’appuie sur les prévisions.</p>
        <div class="nl-et">${[['1', 'D’habitude', `Les ${ev.cle === 'noel' ? '24-25 décembre' : '31 décembre-1er janvier'} des 30 derniers hivers (réanalyse ERA5 de Copernicus), ramenés à l’altitude de chaque commune.`, 'Plus de 16 jours avant'],
          ['2', 'Les scénarios', `${ev.ens ? ev.ens.n : '82'} scénarios des centres américain (NOAA) et européen (ECMWF). La chance = la part des scénarios où il neige. Loin de la date, on les mêle à l’historique, car ils sont trop sûrs d’eux.`, 'De 16 à 5 jours avant'],
          ['3', 'La prévision détaillée', 'Les modèles fins du site (Météo-France AROME et ARPEGE) donnent les centimètres et l’heure. La chance reste celle des scénarios.', 'Les 5 derniers jours']].map((s, n) => html`<div class=${'nl-st' + (n === etape ? ' on' : '')}><b><i>${s[0]}</i>${s[1]}</b><p>${s[2]}</p><em>${s[3]}${n === etape ? ' · en ce moment' : ''}</em></div>`)}</div>
        <p class="nl-def"><b>Neige à ${ev.nom}, c’est quoi ?</b> ${J.definition} Une chance de 30${NB}% veut dire : dans 3 situations comme celle-ci sur 10, il neige. Au-delà d’une semaine, la prévision est moins sûre ; elle bouge d’un jour à l’autre, c’est normal.</p>
        <p class="nl-src2">Sources : ${J.sources.clim} ; ${J.sources.gefs} ; ${J.sources.ecmwf} ; ${J.sources.detail}. Relief : ${J.sources.relief}. Frontières : ${J.sources.traits}. Mis à jour le ${new Date(Date.parse(J.maj)).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}.${J.simulation ? ' (Simulation pour maquette : dates avancées de ' + J.simulation + ' jours.)' : ''}</p></section></main>`;
  };
};
