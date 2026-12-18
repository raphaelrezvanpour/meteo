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
.nl-map{position:relative;width:100%;overflow:hidden}.nl-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.nl-ge:active{cursor:grabbing}.nl-ws{position:absolute;inset:0;overflow:hidden}.nl-ws img{position:absolute;max-width:none;display:block;-webkit-user-drag:none;user-select:none;pointer-events:none}.nl-ws svg{position:absolute;pointer-events:none;overflow:visible}.nl-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.nl-ob,.nl-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}.nl-ob{width:36px;padding:0}.nl-ob:disabled{opacity:.4;cursor:default}.nl-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.nl-ob:not(:disabled):hover,.nl-ens:hover{background:rgba(25,40,70,.92)}.nl-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}.nl-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.nl-map .nl-ly{transition:opacity .35s ease}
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
.nl-al .nl-seg2 .nl-act2{background:#13224A;color:#fff;border-color:#13224A;margin-left:auto}.nl-al .nl-seg2 .nl-act2:disabled{opacity:.7}
.nl-cn{display:flex;align-items:center;justify-content:flex-start;gap:8px;margin:0 0 10px}.nl-cn>*{flex:0 0 auto!important;width:auto!important}.nl-cn>span{font-weight:600;color:#5B6680;margin-right:2px}
.nl-cn button{border:0;background:transparent;color:#5B6680;border-bottom:2px solid transparent;padding:4px 6px;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer}.nl-cn button[aria-pressed=true]{color:#13224A;border-bottom-color:#13224A}
.nl-em{display:block;width:100%;height:42px;margin:0 0 10px;border:1px solid #C9D5E8;border-radius:10px;padding:0 12px;font:16px Geist,system-ui,sans-serif;color:#13224A;background:#fff}.nl-em:focus{outline:2px solid #2F66B8;outline-offset:1px}.nl-em[aria-invalid=true]{border-color:#C4561F}
.nl-msg{margin:8px 0 0!important;font-weight:600;color:#13224A}.nl-on{display:flex;align-items:center;gap:10px;margin-top:10px;padding:10px 12px;border-radius:10px;background:#EAF6EF;border:1px solid #BFE3CB;color:#13224A}.nl-on>span{flex:1}.nl-on b{color:#1B7F45}
.nl-on button{flex:none;border:1px solid #8A97A5;background:#fff;color:#13224A;border-radius:999px;padding:6px 12px;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.nl-msg.ko{color:#B23A1A}.nl-aide{margin:6px 0 0;padding-left:20px;color:#13224A;font-size:14px;line-height:1.45}.nl-aide li{margin:3px 0}.nl-vers{margin-top:8px;border:0;background:none;padding:0;color:#1F4FA8;font:600 14px Geist,system-ui,sans-serif;text-decoration:underline;cursor:pointer}.nl-vide{font-size:14px;color:#C8D2E2;line-height:1.5}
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
 .nl-card{padding:16px}.nl-b{padding:22px 14px 6px}.nl-g3,.nl-et{grid-template-columns:1fr}.nl-b h2{font-size:21px}.nl-row{padding:9px 14px}}
.nl-go{display:flex;flex-direction:column;gap:10px}
.nl-pos{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;min-height:58px;border:0;border-radius:14px;background:#FFD27A;color:#0A1630;font:700 17.5px Geist,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(255,210,122,.22);padding:8px 16px;text-align:left}
.nl-pos span{display:flex;flex-direction:column;line-height:1.15}.nl-pos small{font-weight:500;font-size:12.5px;opacity:.72;margin-top:2px}.nl-pos:disabled{opacity:.85;cursor:default}.nl-pos:hover{filter:brightness(1.04)}
.nl-gm{margin:0;font-size:13.5px;line-height:1.4;color:#FFD27A}
.nl-go .nl-q input{height:48px}.nl-go .nl-q svg{top:14px}
.nl-pz{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px 2px;scroll-padding:14px}.nl-pz::-webkit-scrollbar{display:none}
.nl-pz button{flex:none;display:inline-flex;align-items:baseline;gap:7px;height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;font:600 14.5px Geist,system-ui,sans-serif;cursor:pointer;line-height:38px}
.nl-pz button b{color:#FFD27A;font-weight:700;font-size:13.5px;font-variant-numeric:tabular-nums}.nl-pz button:hover{background:rgba(255,255,255,.16)}
.nl-cnh{flex-wrap:wrap}.nl-cn .nl-chg{margin-left:auto;border:1px solid #C9D5E8;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;background:#fff;cursor:pointer}
.nl-alq{margin:14px 0 0;padding:12px 14px;border-radius:12px;background:#F4F7FC;font-size:14px;line-height:1.45;color:#13224A}.nl-alq b{font-weight:650}
.nl-alq+.nl-act{margin-top:10px}
.nl-meteo{display:flex;align-items:center;gap:12px;margin:12px 0 0;padding:12px 14px;border-radius:12px;border:1px solid #DCE3EF;background:#F7F9FD;color:#13224A;text-decoration:none;font:500 14px Geist,system-ui,sans-serif}.nl-meteo:hover{background:#EEF3FB}.nl-meteo span{display:flex;flex-direction:column;flex:1;line-height:1.3}.nl-meteo b{font-weight:650}.nl-meteo small{color:#5B6680;font-size:12.5px;margin-top:2px}.nl-meteo i{font-style:normal;font-size:24px;color:#8A97A5}
.nl-card .nl-act .nl-b1{flex:1.4;height:48px;font-size:15.5px}
.nl-nt{margin:4px 0 10px;padding:10px 12px;border-radius:12px;background:#FFF7E6;border:1px solid #F3DDB0}.nl-nt p{margin:0;font-size:13.5px;line-height:1.4;color:#5B4A22}.nl-nt b{color:#13224A}
.nl-nt div{display:flex;gap:8px;margin-top:8px}.nl-nt button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;border-radius:10px;border:1px solid #D8C9A5;background:#fff;color:#13224A;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer}
.nl-nt .nl-pos2{background:#13224A;color:#fff;border-color:#13224A}.nl-gm2{margin:6px 0 0!important;color:#B23A1A!important}
@media (min-width:901px){.nl-pz{flex-wrap:wrap;overflow:visible;margin:0;padding:0}.nl-pn{padding-top:56px}}
@media (max-width:900px){.nl-t .nl-pn{margin-top:14px}}`;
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
    // 18/12 (demande de Raph) : plus de cm de neige tombée sur le site, l'eau en mm (x.dm, outils/noel.py) ; « neige qui tombe » toujours dès 1 cm (x.d).
    // Données d'avant (sans x.dm) : la phrase garde les cm le temps que noel.py republie.
    if (ev.phase === 'detail' && ok(x.d)) l2 = x.d >= 1 ? `La prévision détaillée du site annonce de la neige, ${ok(x.dm) ? `environ ${Math.max(1, Math.round(x.dm))}${NB}mm d’eau` : `environ ${Math.round(x.d)}${NB}cm`}${ok(x.dh) ? `, dès ${heureF(ev, x.dh)}` : ''}. ${l2}` : `La prévision détaillée du site ne voit pas de neige qui tombe. ${l2}`;
    else if (ok(x.e) && ev.ens) { const k_ = Math.round(x.e * ev.ens.n / 100); l2 = `${k_ ? k_ + (k_ > 1 ? ' scénarios sur ' : ' scénario sur ') + ev.ens.n + (k_ > 1 ? ' voient' : ' voit') : 'Aucun des ' + ev.ens.n + ' scénarios ne voit'} de la neige. ${l2}${ev.poids_ensemble < 1 ? ' La chance tient compte des deux.' : ''}`; }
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
  // ---------- déplacement et zoom de la carte : même code que la page Montagne (Geste, repris de Cyclones), avec onTap pour choisir une commune ----------
  const PINCE = 'emb-cy-pince';   // même clé que les autres cartes : déjà zoomé une fois, l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  const clp = (v, a, b) => Math.max(a, Math.min(b, v));
  function Geste({ v0, borne, mob, rendu, outils, onTap }) {
    const [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY); }
      else { P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return;
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap, r = el.current.getBoundingClientRect();
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }   // double toucher : zoom ×2
        g.tap = { n, x: e.clientX, y: e.clientY }; onTap && onTap(e.clientX - r.left, e.clientY - r.top, vr.current); }   // simple toucher (sans glisser) : la commune la plus proche
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -clp(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = v.s > 1.01, smax = borne({ s: 99, x: 0, y: 0 }).s;
    // boutons + / − : zoom autour du milieu de la partie VISIBLE de la carte (elle peut dépasser du bas de l'écran)
    const r0 = () => { const r = el.current.getBoundingClientRect(), y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, innerHeight); return [r.width / 2, y1 > y0 ? (y0 + y1) / 2 - r.top : r.height / 2]; };
    const bt = (lab, d, f, off) => html`<button type="button" class="nl-ob" aria-label=${lab} title=${lab} disabled=${off} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="nl-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="nl-ou" style=${outils}>${libre && html`<button type="button" class="nl-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`}
        ${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true), !zoome)}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true), v.s >= smax - .01)}
        ${mob && !libre && !deja && html`<span class="nl-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="nl-aw" role="status">Pour zoomer : Ctrl + molette, ou les boutons +${NB}/${NB}−</div>`}`;
  }

  function Carte({ J, ev, M, mode, setMode, lieu, choisit, L, V, mob }) {
    const [T, setT] = useState(null), ref = useRef(null), [W, setW] = useState(0), [hd, setHd] = useState(false);
    useEffect(() => { traits().then(setT); }, []);
    useEffect(() => { const el = ref.current; if (!el) return; const f = () => setW(el.clientWidth); f(); if (!window.ResizeObserver) return; const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
    const H = W * M.h / M.w;
    // zoom jusqu'où le champ de chances reste propre : ×4 avec les cartes fines (-z, deux fois plus de pixels), sinon ×2,5
    const SMAX = M.zoom ? 4 : 2.5;
    const borne = n => { const s = clp(n.s, 1, SMAX); return { s, x: clp(n.x, W - W * s, 0), y: clp(n.y, H - H * s, 0) }; };
    // étiquettes : grandes villes puis villes les mieux placées ; en zoomant, il y a de la place pour davantage (seuil de chevauchement divisé par le zoom)
    // puis, une fois zoomé, les autres villes (3 000 habitants et plus, villes voisines, stations), valeurs lues dans v.json
    const pool = useMemo(() => { const vus = new Set(), o = []; for (const x of [...(ev.grandes || []), ...(ev.top_villes || [])]) { if (vus.has(x.i)) continue; vus.add(x.i); const q = L && L[x.i]; const la = q ? q.la : x.la, lo = q ? q.lo : x.lo; if (ok(la)) o.push({ ...x, la, lo }); }
      const P = V && V[ev.cle], C = V && V[ev.cle + '_c'];
      if (L && P && C) L.filter(l => !vus.has(l.i) && (l.pop >= 3000 || l.pays || l.st)).sort((a, b) => (b.pop || (b.pays ? 20000 : 4000)) - (a.pop || (a.pays ? 20000 : 4000)))
        .forEach(l => o.push({ i: l.i, n: l.n, la: l.la, lo: l.lo, p: P[l.i], c: C[l.i], zmin: l.pop >= 15000 || l.pays ? 1.5 : 2.3 }));
      return o; }, [ev, L, V]);
    const vk = x => mode === 'habitude' ? x.c : x.p;
    const zs = (nom) => nom.replace('.webp', '-z.webp');
    const onTap = (px, py, v) => { if (!L || !W) return; const [la, lo] = versLaLo(M, (px - v.x) / (W * v.s), (py - v.y) / (H * v.s)); let best = null, d0 = 1e9;
      for (const l of L) { if (l.pop < 300 && !l.pays && !l.st) continue; const d = (l.la - la) ** 2 + ((l.lo - lo) * .7) ** 2; if (d < d0) { d0 = d; best = l; } } if (best && d0 < .05 / v.s / v.s) choisit(best); };
    const rendu = v => { const w = W * v.s, h = H * v.s, fin = M.zoom && v.s > 1.6;
      if (fin && !hd) setTimeout(() => setHd(true), 0);   // une fois zoomé, les cartes fines restent chargées
      const pos = `left:${v.x}px;top:${v.y}px;width:${w}px;height:${h}px`, cible = mode === 'habitude' ? ev.clim : ev.carte;
      // étiquettes posées à l'écran sans se chevaucher (boîte estimée d'après la longueur du nom), ni sous les boutons du haut, ni coupées au bord
      const pris = [], fz = mob ? 11 : 12;
      if (lieu) { const [fx, fy] = xy(M, lieu.la, lieu.lo), X = v.x + fx * w, Y = v.y + fy * h, lw = String(lieu.n).length * fz * .56 + 14; pris.push([X - lw / 2 - 3, Y - 10, X + lw / 2 + 3, Y + 18]); }   // ta commune d'abord
      const labs = pool.filter(x => { const [fx, fy] = xy(M, x.la, x.lo), X = v.x + fx * w, Y = v.y + fy * h, lw = String(x.n).length * fz * .56 + 10;
        if (X - lw / 2 < 4 || X + lw / 2 > W - 4 || Y < 14 || Y > H - 22) return false;
        if (Y < 50 && (X - lw / 2 < 240 || X + lw / 2 > W - (mob ? 150 : 210))) return false;   // pas sous les boutons du haut (Cette année / D’habitude, zoom)
        if (lieu && x.i === lieu.i) return false; if (x.zmin && v.s < x.zmin) return false;
        const b = [X - lw / 2 - 3, Y - 8, X + lw / 2 + 3, Y + 26], bon = pris.length < (mob ? 10 : 18) * Math.min(v.s, 2.5) && !pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
        if (bon) pris.push(b); return bon; });
      return html`<div class="nl-ws">
        <img src=${E.img('noel', M.fond)} alt="" style=${pos}/>${hd && html`<img src=${E.img('noel', zs(M.fond))} alt="" style=${pos} onError=${e => { e.currentTarget.style.display = 'none'; }}/>`}
        <img class="nl-ly" src=${E.img('noel', ev.carte)} alt="" style=${pos + `;opacity:${mode === 'habitude' ? 0 : 1}`}/>
        <img class="nl-ly" src=${E.img('noel', ev.clim)} alt="" style=${pos + `;opacity:${mode === 'habitude' ? 1 : 0}`}/>
        ${hd && html`<img key=${cible} src=${E.img('noel', zs(cible))} alt="" style=${pos} onError=${e => { e.currentTarget.style.display = 'none'; }}/>`}
        ${T && html`<svg viewBox=${`0 0 ${T.w} ${T.h}`} preserveAspectRatio="none" style=${pos}><path d=${T.lacs} fill="rgba(10,20,40,.7)" stroke="rgba(160,190,230,.35)" stroke-width="1" vector-effect="non-scaling-stroke"/><path d=${T.cote} fill="none" stroke="rgba(170,200,240,.55)" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d=${T.pays} fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/></svg>`}
        ${labs.map(x => { const [fx, fy] = xy(M, x.la, x.lo); return html`<span class="nl-lab" style=${`left:${v.x + fx * w}px;top:${v.y + fy * h}px`}><i/>${x.n}<b>${vk(x)}${NB}%</b></span>`; })}
        ${lieu && (() => { const [fx, fy] = xy(M, lieu.la, lieu.lo); return html`<span class="nl-lab nl-me" style=${`left:${v.x + fx * w}px;top:${v.y + fy * h}px`}><i/>${lieu.n}</span>`; })()}</div>`; };
    const leg = CL.slice(0, 4).reverse();
    // légende : libellés courts sur téléphone, pour tenir sur une ligne
    const moins = html`<span><i style="background:#1E2D4D;outline:1px solid rgba(255,255,255,.18)"/>${mob ? '<10' : 'moins de 10' + NB + '%'}</span>`;
    return html`<div class="nl-mapw"><div class="nl-map" ref=${ref} style=${`aspect-ratio:${M.w}/${M.h}`} role="img" aria-label=${`Carte des chances de neige à ${ev.nom}`}>
      ${W > 0 && html`<${Geste} key=${'g' + Math.round(W)} v0=${{ s: 1, x: 0, y: 0 }} borne=${borne} mob=${mob} outils=${'right:12px;top:12px'} rendu=${rendu} onTap=${onTap}/>`}
      <div class="nl-mt"><div class="nl-seg" role="group" aria-label="Que montrer">${ev.phase !== 'clim' && html`<button type="button" aria-pressed=${mode !== 'habitude'} onClick=${() => setMode('annee')}>Cette année</button>`}<button type="button" aria-pressed=${mode === 'habitude' || ev.phase === 'clim'} onClick=${() => setMode('habitude')}>D’habitude</button></div></div></div>
      <div class="nl-lg">${moins}${leg.map(c => html`<span><i style=${`background:${c[2]}`}/>${c === leg[leg.length - 1] ? (mob ? `${c[0]}+${NB}%` : `${c[0]}${NB}% et plus`) : `${c[0]}–${CL[CL.indexOf(c) - 1][0]}${mob ? '' : NB + '%'}`}</span>`)}
        <span class="nl-src">${mode === 'habitude' || ev.phase === 'clim' ? `Part des hivers ${J.evenements[ev.cle].ans_clim.join('-')} avec neige (ERA5)` : `${ev.ens ? ev.ens.n + ' scénarios (NOAA, ECMWF)' : ''}${ev.poids_ensemble < 1 ? ' mêlés à 30 ans d’historique' : ''}`}</span></div>${mob && html`<div class="nl-srcm">${mode === 'habitude' || ev.phase === 'clim' ? `Part des hivers ${J.evenements[ev.cle].ans_clim.join('-')} avec neige (ERA5)` : `${ev.ens ? ev.ens.n + ' scénarios (NOAA, ECMWF)' : ''}${ev.poids_ensemble < 1 ? ' mêlés à 30 ans d’historique' : ''}`}</div>`}</div>`;
  }


  // ---------- fiche d'une commune ----------
  function Fiche({ J, ev, l, V, h, M, mode, chg, note, al0, sans, haut }) {
    const [al, setAl] = useState(al0 || null), [msg, setMsg] = useState(''), [ko, setKo] = useState(false), [aide, setAide] = useState(null), [att, setAtt] = useState(false), [actM, setActM] = useState(false),
      [cn, setCn] = useState(() => E.alrCanal0 ? E.alrCanal0() : 'push'), [mel, setMel] = useState(() => { const m = E.alrEmail && E.alrEmail(); return m && m.a || ''; });
    if (!l || !V) return null;
    const i = l.i, g = k => { const a = V[ev.cle + k]; return a ? a[i] : null; }, nn = v => v === 255 || v == null ? null : v;
    const x = { p: g(''), c: g('_c'), e: g('_e'), s: g('_s'), f: g('_f'), d: nn(g('_d')) != null ? g('_d') / 2 : null, dh: nn(g('_dh')), cm: [nn(g('_cm_bas')), nn(g('_cm_med')), nn(g('_cm_haut'))], dm: nn(g('_dmm')) != null ? g('_dmm') / 2 : null, mm: [nn(g('_mm_bas')), nn(g('_mm_med')), nn(g('_mm_haut'))] };
    const [l1, l2] = phrase(ev, l, x, J.evenements[ev.cle]);
    const hh = h && h[ev.cle], serie = hh ? hh.dates.map((d, k) => [d, hh.p[k] && hh.p[k][l.r]]).filter(z => ok(z[1])) : [];
    const ans = hh ? hexAns(hh.ans[l.r], J.ans) : [], recents = ans.slice(-3).reverse();
    const conf = CONF[ev.confiance] || CONF.statistique, hier = serie.length >= 2 ? serie[serie.length - 2][1] : null;
    const pv = ev.phase === 'clim' || mode === 'habitude' ? x.c : x.p;
    const alerte = sans ? null : html`${!al && html`<p class="nl-alq">Ça peut changer d’ici ${ev.nom} : <b>on te prévient si la neige devient probable à ${l.n}</b>.</p>`}<div class="nl-act"><button type="button" class="nl-btn nl-b1" onClick=${() => setAl(al ? null : 1)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.3 1H5.7zM10.6 19.6h2.8"/></svg>M’alerter</button>
        <button type="button" class="nl-btn" onClick=${() => partage(J, ev, l, x, M, mode).catch(() => {})}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M6 11H5v10h14V11h-1"/></svg>Partager</button></div>
      ${al && html`<div class="nl-al"><p><b>Préviens-moi si la neige devient probable à ${l.n}</b> pour Noël et le Nouvel An. ${cn === 'email' ? 'Un email' : 'Une notification'} quand la chance franchit le seuil, puis la veille si elle se confirme. Rien d’autre.</p>
        <div class="nl-cn" role="group" aria-label="Recevoir par"><span>Par</span>${[['push', 'Notification'], ['email', 'Email']].map(([k, t]) => html`<button type="button" aria-pressed=${cn === k} onClick=${() => { setCn(k); setMsg(''); setAide(null); }}>${t}</button>`)}</div>
        ${cn === 'email' && html`<input class="nl-em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck=${false} placeholder="Ton adresse email" aria-label="Ton adresse email" value=${mel} onInput=${e => { setMel(e.target.value); setMsg(''); }} aria-invalid=${ko}/>`}
        <div class="nl-seg2">${[[1, 'dès 30 %'], [2, 'dès 60 %']].map(([v, t]) => html`<button type="button" aria-pressed=${al === v} onClick=${() => setAl(v)}>${t}</button>`)}
        <button type="button" class="nl-act2" disabled=${att} onClick=${() => { const lv = { id: l.id ? 'c' + l.id : 'x-' + norm(l.n).replace(/ /g, '-'), n: l.n, la: l.la, lo: l.lo, dep: l.dep || null }, f = cn === 'email' ? E.alerteNoelEmail : E.alerteNoel;
          if (!f) return setMsg('Les alertes Noël ouvrent très bientôt.'); setKo(false); setAide(null); setAtt(true); setMsg(cn === 'email' ? 'Envoi…' : 'Activation…');
          (cn === 'email' ? f(lv, al, mel) : f(lv, al)).then(r => { setMsg(r || 'C’est noté : tu seras prévenu.'); if (cn === 'email') setActM(true); }).catch(e => { setKo(true); setAide(e && e.aide || null); const m = e && e.message || ''; setMsg(/[àâçéèêëîïôûùü’«]/.test(m) ? m : 'L’activation n’a pas marché sur ce navigateur. Réessaie dans un instant, ou choisis l’alerte par email.'); }).finally(() => setAtt(false)); }}>${att ? '…' : 'Activer'}</button></div>
        ${actM && cn === 'email' ? html`<div class="nl-on" role="status"><span><b>Alerte par email activée.</b> ${msg}</span><button type="button" onClick=${() => { setActM(false); setMsg('Alerte arrêtée.'); E.arretNoelEmail && E.arretNoelEmail(); }}>Arrêter</button></div>`
          : msg && html`<div role="status"><p class=${'nl-msg' + (ko ? ' ko' : '')}>${msg}</p>${aide && html`<ol class="nl-aide">${aide.map(x => html`<li>${x}</li>`)}</ol><button type="button" class="nl-vers" onClick=${() => { setCn('email'); setMsg(''); setAide(null); setKo(false); }}>Ou reçois l’alerte par email</button>`}</div>`}</div>`}`;
    // lien vers les prévisions de la commune (demande de Raph : les visiteurs de la pub ne voyaient que la page Noël) ; mesuré (noel_meteo)
    const meteo = l.id && E.ouvreCommune ? html`<a class="nl-meteo" href=${'#ville-c' + l.id} onClick=${e => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); const h = e.currentTarget.href;
        try { E.mesure && E.mesure('noel_meteo', { commune: l.n }); } catch (x) {} E.ouvreCommune(l).catch(() => { location.href = h; }); }}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#E58A0C" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>
      <span><b>Et d’ici là, la météo à ${l.n}</b><small>Aujourd’hui, heure par heure et sur 10 jours</small></span><i aria-hidden="true">›</i></a>` : null;
    // « Si elle tombe » : l'eau de la neige des scénarios en mm (18/12), sinon (données d'avant) leurs cm
    const cmTxt = x.mm[1] != null ? (x.mm[0] !== x.mm[2] ? `${Math.max(1, x.mm[0])} à ${Math.max(1, x.mm[2])}${NB}mm d’eau` : `${Math.max(1, x.mm[1])}${NB}mm d’eau`)
      : x.cm[1] != null ? (x.cm[0] !== x.cm[2] ? `${x.cm[0]} à ${x.cm[2]}${NB}cm` : `${x.cm[1]}${NB}cm`) : '—';
    return html`<div class="nl-card" aria-live="polite">
      <div class="nl-cn nl-cnh"><h2>${l.n}</h2><small>${lieuNom(l)}${ok(l.z) ? ` · ${l.z}${NB}m` : ''}</small>${chg && html`<button type="button" class="nl-chg" onClick=${chg}>Changer</button>`}</div>
      <div class="nl-gz"><${Jauge} p=${pv} sur=${ev.phase === 'clim' || mode === 'habitude' ? 'd’habitude' : 'de chances'}/><div><p class="nl-ph">${l1}</p><p class="nl-ph2">${l2}</p></div></div>${note}
      <span class="nl-pill" style=${`color:${conf[1]}`}><i/>${ev.phase === 'clim' ? 'Statistique, pas une prévision' : `${conf[0]} · prévision à ${Math.max(0, Math.round(ev.avance_j))}${NB}jours`}</span>${haut !== false && alerte}${meteo}
      ${ev.phase !== 'clim' ? html`<dl class="nl-dl"><div><dt>Neige au sol le ${jr(ev.matin)} au matin</dt><dd>${ok(x.s) ? x.s + NB + '%' : '—'}</dd></div><div><dt>Neige qui tombe (${jr(ev.fenetre[0])} soir et ${jr(ev.matin)})</dt><dd>${ok(x.f) ? x.f + NB + '%' : '—'}</dd></div>
          <div><dt>Si elle tombe</dt><dd>${cmTxt}</dd></div><div><dt>D’habitude</dt><dd>${ok(x.c) ? x.c + NB + '%' : '—'}</dd></div></dl>`
        : html`<dl class="nl-dl"><div><dt>Hivers avec neige</dt><dd>${ok(x.c) ? Math.round(x.c * 30 / 100) + ' sur 30' : '—'}</dd></div><div><dt>Les derniers</dt><dd>${recents.length ? recents.join(', ') : 'aucun depuis ' + J.ans[0]}</dd></div></dl>`}
      ${ev.phase !== 'clim' && serie.length > 1 && html`<div class="nl-ev"><div class="nl-evt"><span>Jour après jour</span><b>${ok(hier) ? `Hier ${hier}${NB}%, aujourd’hui ${serie[serie.length - 1][1]}${NB}%` : ''}</b></div>
        <div class="nl-bars">${(() => { const S8 = serie.slice(-8), mx = Math.max(20, ...S8.map(z => z[1])); return S8.map(([d, p]) => html`<div><em>${p}</em><i style=${`height:${Math.max(3, p / mx * 42)}px`}/><span>${dC(d)}</span></div>`); })()}</div></div>`}
      ${ev.phase !== 'clim' && recents.length > 0 && html`<p class="nl-ph2" style="margin-top:10px">Derniers ${ev.cle === 'noel' ? 'Noëls blancs' : 'Nouvel An blancs'} ici : ${recents.join(', ')}.</p>`}${haut === false && alerte}
</div>`;
  }

  // ---------- listes ----------
  const Ligne = ({ x, mode, ev, onClick }) => { const v = ev.phase === 'clim' || mode === 'habitude' ? x.c : x.p, c = cl(v), d = ok(x.hier) && ev.phase !== 'clim' && mode !== 'habitude' ? x.p - x.hier : null;
    return html`<button type="button" class="nl-row" onClick=${onClick}><span>${x.n}<small>${x.pays ? PAYS[x.pays] : x.st ? x.z + NB + 'm' : x.dep}</small></span><span class="nl-bar"><i style=${`width:${Math.max(2, v)}%;background:${c[3]}`}/></span><b>${v}${NB}%${d ? html`<small style=${`color:${d > 0 ? '#2F66B8' : '#8A94A8'}`}>${d > 0 ? '▲' : '▼'}${NB}${Math.abs(d)}</small>` : ''}</b></button>`; };


  // grandes villes en puces : celles du pays du téléphone d'abord (fuseau horaire et langue : aucune demande, aucun service extérieur)
  const PUCES = { FR: ['Paris', 'Lyon', 'Marseille', 'Lille', 'Toulouse', 'Bordeaux', 'Nantes', 'Strasbourg', 'Grenoble', 'Nice', 'Rennes', 'Montpellier', 'Clermont-Ferrand', 'Dijon'],
    BE: ['Bruxelles:BE', 'Liège:BE', 'Namur:BE', 'Charleroi:BE', 'Mons:BE', 'Arlon:BE', 'Anvers:BE', 'Gand:BE', 'Lille', 'Paris'],
    CH: ['Genève:CH', 'Lausanne:CH', 'Fribourg:CH', 'Neuchâtel:CH', 'Sion:CH', 'Berne:CH', 'Bâle:CH', 'Zurich:CH', 'Lyon', 'Annecy'],
    LU: ['Luxembourg:LU', 'Esch-sur-Alzette:LU', 'Ettelbruck:LU', 'Arlon:BE', 'Metz', 'Nancy', 'Strasbourg', 'Paris'] };
  const paysTel = () => { let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {} const lg = (navigator.languages || [navigator.language || '']).join(' ');
    return tz === 'Europe/Brussels' || /-BE\b/.test(lg) ? 'BE' : tz === 'Europe/Zurich' || /-CH\b/.test(lg) ? 'CH' : tz === 'Europe/Luxembourg' || /-LU\b/.test(lg) ? 'LU' : 'FR'; };
  const puces = L => !L ? [] : PUCES[paysTel()].map(s => { const [n, p] = s.split(':'), k = norm(n), c = L.filter(l => l.k === k && (p ? l.pays === p : !l.pays && !l.st)).sort((a, b) => b.pop - a.pop); return c[0]; }).filter(Boolean);
  const PIN = s => html`<svg aria-hidden="true" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6.5-5.8 6.5-11.2a6.5 6.5 0 0 0-13 0C5.5 15.2 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/></svg>`;

  // ---------- la page ----------
  return function Noel() {
    css(); const mob = useMob();
    const [J, setJ] = useState(null), [err, setErr] = useState(false), [ek, setEk] = useState(null), [mode, setMode] = useState('annee'), [V, setV] = useState(null), [L, setL] = useState(null), [lieu, setLieu] = useState(null), [q, setQ] = useState(''), [h, setH] = useState(null), [now, setNow] = useState(Date.now());
    // après un choix fait par la personne (pas au chargement) : clavier fermé, et la fiche amenée à l'écran (sur ordinateur seulement si elle n'est pas déjà visible)
    const [saut, setSaut] = useState(0), [gst, setGst] = useState(''), posAtt = useRef(null), [auto, setAuto] = useState(null), qRef = useRef(null);
    useEffect(() => { if (!saut) return; const a = document.activeElement; if (a && a.blur && a.tagName === 'INPUT') a.blur();
      let n = 0; const go = () => { const c = document.querySelector('.nl-pn .nl-card'); if (!c) { if (n++ < 20) requestAnimationFrame(go); return; }
        const hd = document.querySelector('header.top'), cs = hd && getComputedStyle(hd), haut = hd && (cs.position === 'fixed' || cs.position === 'sticky') ? hd.getBoundingClientRect().bottom : 0;
        const r = c.getBoundingClientRect(), vis = r.top >= haut && r.bottom <= innerHeight;
        if (!mob && vis) return;
        const lisse = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        scrollTo({ top: Math.max(0, scrollY + r.top - haut - 12), behavior: lisse ? 'smooth' : 'auto' }); };
      // le clavier mobile se ferme d'abord (la hauteur de l'écran change) : on mesure un instant après
      const t = setTimeout(() => requestAnimationFrame(go), mob ? 260 : 30); return () => clearTimeout(t); }, [saut]);
    useEffect(() => { const t0 = document.title; document.title = 'Neige à Noël : les chances chez toi · Embellie';
      E.charge('noel').then(setJ).catch(() => setErr(true)); valeurs().then(setV).catch(() => {});
      const t = setInterval(() => setNow(Date.now()), 6e4); return () => { document.title = t0; clearInterval(t); }; }, []);
    useEffect(() => { if (!V) return; communes().then(C => setL(lieux(C, V))).catch(() => {}); }, [V]);
    // commune de départ : ?c= dans l'adresse, sinon la ville du site, sinon rien
    useEffect(() => { if (!L || lieu) return; const qs = new URLSearchParams(location.search).get('c'), v = E.ville();
      const t = qs ? L.find(l => l.id === qs || l.st === qs || norm(l.n).replace(/ /g, '-') === qs) : v ? (L.find(l => 'c' + l.id === v.id || l.id === v.id) || L.find(l => l.k === norm(v.nom))) : null; if (t) setLieu(t); }, [L]);
    useEffect(() => { setH(null); if (lieu) hist(lieu.g).then(setH); }, [lieu && lieu.g]);
    useEffect(() => { if (L && posAtt.current && J) { const [la, lo] = posAtt.current; posAtt.current = null; const b = proche(L, la, lo); if (b) choisit(b, 'position'); } }, [L, J]);
    if (err) return html`<main class="pg"><h1>Neige à Noël</h1><p>Les données ne sont pas disponibles pour l’instant. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="nl"><section class="nl-h"><div class="nl-in"><p class="nl-vide">Chargement…</p></div></section></main>`;
    const evs = Object.values(J.evenements), k = ek || (evs.find(e => e.avance_j > -1) || evs[0]).cle, ev = J.evenements[k], M = J.carte;
    const md = ev.phase === 'clim' ? 'habitude' : mode;
    const sug = q.length >= 2 && L ? (() => { const s = norm(q); return L.filter(l => l.k.startsWith(s)).sort((a, b) => (b.pop - a.pop) || (a.n.length - b.n.length)).slice(0, 7); })() : [];
    const choisit = (l, src = 'recherche') => { setLieu(l); setAuto(null); setQ(''); setSaut(k => k + 1);   // choix de la personne : défilement vers la fiche
      // mesure (Google, pixel Meta) : la commune et ses chances affichées (en %, arrondies)
      try { const a = V && V[ev.cle + (md === 'habitude' ? '_c' : '')], p = a ? a[l.i] : null; E.mesure && E.mesure('noel_commune', { commune: l.n, chances: ok(p) ? Math.round(p) : undefined, evenement: ev.cle, source: src }); } catch (e) {} };
    const proche = (L_, la, lo) => { let b = null, d0 = 1e9; for (const l of L_) { const d = (l.la - la) ** 2 + ((l.lo - lo) * Math.cos(la * Math.PI / 180)) ** 2; if (d < d0) { d0 = d; b = l; } } return b; };
    const geo = () => { if (!navigator.geolocation) return setGst('Ton navigateur ne donne pas la position : tape ta commune ou touche une ville.'); setGst('…');
      navigator.geolocation.getCurrentPosition(p => { setGst(''); if (L) { const b = proche(L, p.coords.latitude, p.coords.longitude); if (b) choisit(b, 'position'); } else posAtt.current = [p.coords.latitude, p.coords.longitude]; },
        e => setGst(e && e.code === 1 ? 'Position refusée : tape ta commune ou touche une ville.' : 'Position introuvable pour l’instant : tape ta commune ou touche une ville.'), { timeout: 12000, maximumAge: 6e5 }); };
    const chg = () => { setLieu(null); setAuto(null); setTimeout(() => { const i = document.querySelector('.nl-q input'); if (i) i.focus(); }, 50); };
    const rb = rebours(ev.matin, now);
    const titre = ev.cle === 'noel' ? 'Y aura-t-il de la neige à Noël ?' : 'De la neige pour le Nouvel An ?';
    const ttop = (t, L_, ev_, vide) => html`<div class="nl-ls"><h3>${t}</h3>${vide && md !== 'habitude' && ev_.phase !== 'clim' && !L_.some(x => x.p >= 5) ? html`<p class="nl-ph2" style="margin:4px 16px 12px">Aucune ne dépasse 5${NB}% pour l’instant.</p>` : L_.map(x => html`<${Ligne} x=${x} ev=${ev_} mode=${md} onClick=${() => { const l = L && L[x.i]; if (l) choisit(l, 'liste'); }}/>`)}</div>`;
    const tri = (A, f) => md === 'habitude' ? [...A].sort((a, b) => b.c - a.c) : A;
    const etape = ev.phase === 'clim' ? 0 : ev.phase === 'ensemble' ? 1 : 2;
    const recherche = html`<div class="nl-q"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#AEBBD0" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input type="search" placeholder="Ou tape ta commune, ta station" aria-label="Chercher ma commune" value=${q} onInput=${e => setQ(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && sug[0]) choisit(sug[0]); }}/>
        ${sug.length > 0 && html`<ul class="nl-sug">${sug.map(l => html`<li><button type="button" onClick=${() => choisit(l, 'recherche')}><span>${l.n}</span><small>${lieuNom(l)}</small></button></li>`)}</ul>`}</div>`;
    const vkL = l => { const a = V && V[ev.cle + (md === 'habitude' || ev.phase === 'clim' ? '_c' : '')]; return a ? a[l.i] : null; }, PZ = puces(L);
    const choix = html`<div class="nl-go">
        <button type="button" class="nl-pos" onClick=${geo} disabled=${gst === '…'}>${PIN(22)}<span>${gst === '…' ? 'Je cherche ta position…' : 'Voir mes chances ici'}<small>avec la position de ton ${mob ? 'téléphone' : 'ordinateur'}</small></span></button>
        ${gst && gst !== '…' && html`<p class="nl-gm" role="status">${gst}</p>`}
        ${recherche}
        ${PZ.length > 0 && !mob && html`<div class="nl-pz" role="group" aria-label="Grandes villes">${PZ.map(l => { const v = vkL(l); return html`<button type="button" onClick=${() => choisit(l, 'puce')}>${l.n}${ok(v) && html`<b>${v}${NB}%</b>`}</button>`; })}</div>`}</div>`;
    const fiche = lieu ? html`<${Fiche} J=${J} ev=${ev} l=${lieu} V=${V} h=${h} M=${M} mode=${md} chg=${chg} note=${null}/>` : choix;
    const panneau = html`<div class="nl-pn">${fiche}</div>`;
    return html`<main class="nl">
      <section class="nl-h"><div class="nl-fl"/><div class="nl-in">
        <div class="nl-t"><div class="nl-tabs" role="group" aria-label="Quelle fête">${evs.map(e => html`<button type="button" aria-pressed=${e.cle === k} onClick=${() => setEk(e.cle)}>${e.nom}<small>${e.jour_fr.replace(/^\w+ /, '')}</small></button>`)}</div>
          <h1>${titre}</h1>
          ${ev.resume && html`<p class="nl-res">${md === 'habitude' && ev.resume_clim ? ev.resume_clim : ev.resume}</p>`}
          <div class="nl-cd">${rb ? html`<span>${ev.nom} dans <b>${rb}</b></span>` : html`<span>C’est ${ev.nom.toLowerCase() === 'noël' ? 'Noël' : 'le Nouvel An'} !</span>`}<span>· mis à jour chaque jour</span></div>
          ${mob && html`<div class="nl-pn">${fiche}</div>`}
          <${Carte} J=${J} ev=${ev} M=${M} mode=${md} setMode=${setMode} lieu=${lieu} choisit=${l => choisit(l, 'carte')} L=${L} V=${V} mob=${mob}/>
          </div>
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
