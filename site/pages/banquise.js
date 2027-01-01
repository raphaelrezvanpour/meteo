// page « La banquise » (#banquise, adresse /banquise) : maquette « Embellie-Banquise » (01/01/2027, Raph) : la carte d'abord, une aurore discrète derrière le titre.
// Données : d/banquise/jour.json et ses cartes (outils/banquise.py, branche banquise). Aucun chiffre n'est inventé : un champ absent s'affiche « — » ou « indisponible ».
// Trois vues de la carte : Étendue (30 derniers jours, bord habituel en jaune), Épaisseur (dernière semaine mesurée), Comparer (deux jours, séparation à déplacer).
// RÈGLE (Raph, 01/01) : AUCUN quadrillage géographique, ni ici ni dans les images du calcul ; « Noms » n'affiche que des noms. Le bord habituel est le seul trait, vectoriel.
// Style : tout est sous « .bqx », classes « bqx- » (« bx » est pris par les fiches articles) : rien ne touche au reste du site.
(window.EMB_PAGES = window.EMB_PAGES || {}).banquise = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, SvCourbe, SvPlein } = E;
  const F = window.EMB_FLUIDE, useLE = (window.htmPreact && window.htmPreact.useLayoutEffect) || useEffect;
  const ok = v => v != null && v !== '' && isFinite(v), borne = (v, a, b) => Math.max(a, Math.min(b, v));
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], D0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const M2 = (v, k = 2) => ok(v) ? fr((+v).toFixed(k)) : '—';
  const mil = v => Math.abs(v) >= 2 ? 'millions' : 'million';
  const Mk = (v, k = 2) => ok(v) ? `${M2(v, k)}${NB}M${NB}km²` : '—';
  const Ml = v => ok(v) ? `${M2(v)}${NB}${mil(v)} de${NB}km²` : '—';   // 1,60 million de km²
  const sg = v => v > 0 ? '+' : v < 0 ? '−' : '';
  const ent = n => Math.round(Math.abs(n)).toLocaleString('fr-FR').replace(/\s/g, NB);
  const km = n => !ok(n) ? '—' : Math.abs(n) >= 1e6 ? Mk(Math.abs(n) / 1e6) : `${ent(Math.round(Math.abs(n) / 100) * 100)}${NB}km²`;
  const kmM = v => !ok(v) ? '—' : Math.abs(v) >= 1 ? Mk(Math.abs(v)) : `${ent(Math.round(Math.abs(v) * 1e3) * 1e3)}${NB}km²`;   // M km² → km²
  const pc = v => ok(v) ? `${Math.round(v) ? sg(v) : ''}${Math.abs(Math.round(v))}${NB}%` : '—';
  const km3 = v => `${ent(Math.round(+v * 10) * 100)}${NB}km³`;   // milliers de km³ → « 12 200 km³ »
  const ord = (r, fem = true) => r === 1 ? (fem ? '1re' : '1er') : r + 'e';
  const lit = iso => iso.split('-').map(Number), jj = d => d === 1 ? '1er' : d;
  const dL = iso => { if (!iso) return ''; const [a, m, d] = lit(iso); return `${jj(d)} ${MOIS[m - 1]} ${a}`; }, dM = iso => { const [, m, d] = lit(iso); return `${jj(d)} ${MOIS[m - 1]}`; }, dC = iso => { if (!iso) return ''; const [, m, d] = lit(iso); return `${jj(d)} ${MOISC[m - 1]}`; };
  const deA = (a, b) => `${a.slice(0, 4) === b.slice(0, 4) ? dC(a) : `${dC(a)} ${a.slice(0, 4)}`} – ${dC(b)} ${b.slice(0, 4)}`;
  const j365 = iso => { const [, m, d] = lit(iso); return D0[m - 1] + Math.min(d, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) - 1; };   // séries de 365 jours : le 29 février n'y est pas
  const duJour = j => { let m = 11; while (D0[m] > j) m--; return `${jj(j - D0[m] + 1)} ${MOISC[m]}`; };
  const ecartJ = (a, b) => Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 864e5);
  const ROUGE = '#C4322B', BLEU = '#0966cf', ORANGE = '#ce6232';
  const POLE = { N: { nom: 'Arctique', le: 'l’Arctique', autour: 'autour du pôle Nord', adj: 'boréal' }, S: { nom: 'Antarctique', le: 'l’Antarctique', autour: 'autour de l’Antarctique', adj: 'austral' } };
  // saison de chaque pôle (mois entiers) : 0 hiver, 1 printemps, 2 été, 3 automne
  const SAIS = ['Hiver', 'Printemps', 'Été', 'Automne'], saison = (h, iso) => { const s = Math.floor(+iso.slice(5, 7) % 12 / 3); return h === 'N' ? s : (s + 2) % 4; };
  // source en retard (d'habitude la mesure du jour J sort le lendemain vers midi) : dit dès que la dernière mesure a plus de 3 jours (27/12, Raph)
  const enRetard = iso => iso && (Date.now() - Date.parse(iso + 'T00:00:00Z')) / 864e5 >= 3;
  // place d'une étendue parmi toutes les années, pour la date : [texte, −1 si l'étendue est parmi les plus grandes]
  const rangTxt = (r, iso) => { if (!r || !ok(r[0]) || !ok(r[1])) return null; const un = `pour un ${dM(iso)}`, h = r[1] - r[0] + 1;
    return r[0] === 1 ? [`Record bas ${un}`, 1] : h === 1 ? [`Record haut ${un}`, -1] : r[0] <= h ? [`${r[0]}ᵉ étendue la plus faible ${un}`, 1] : [`${h}ᵉ étendue la plus grande ${un}`, -1]; };
  const CHIF = [0, 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
  // ordre de grandeur, calculé chaque jour : France métropolitaine, 551 695 km² (comme outils/banquise.py)
  const france = v => { const x = Math.abs(v) * 1e6 / 551695, n = Math.round(x), e = x - n, sup = ' la superficie de la France métropolitaine';
    if (x < .2) return ''; if (x < .9) return `C’est environ ${x < .3 ? 'un quart' : x < .42 ? 'un tiers' : x < .59 ? 'la moitié' : x < .71 ? 'les deux tiers' : 'les trois quarts'} de${sup}.`;
    if (Math.abs(e) > .35) return `C’est environ ${fr((Math.round(x * 2) / 2).toFixed(1))} fois${sup}.`;
    const q = n === 1 ? '' : ` ${CHIF[n] || n} fois`; return n === 1 && Math.abs(e) <= .1 ? `C’est à peu près${sup}.` : `C’est ${e < -.06 ? 'presque' : e <= .06 ? 'environ' : n === 1 ? 'un peu plus que' : 'un peu plus de'}${q}${sup}.`; };
  const ic = (d, s = 18, w = 2.3) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}/></svg>`;
  const I_PLUS = ic('M5 12h14M12 5v14'), I_MOINS = ic('M5 12h14'), I_PLEIN = ic('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', 18, 2.2), I_FERME = ic('M6 6l12 12M18 6L6 18'), I_GD = ic('M9 7l-5 5 5 5M15 7l5 5-5 5', 20, 2.4);

  const CSS = `main.bqx{max-width:none;margin:0;padding:0;background:#fcfaf6}
.bqx{color:#10243e;font:15px/1.45 EmDM,Geist,system-ui,sans-serif;letter-spacing:normal;text-align:left;--edge:max(5vw,50vw - 570px)}
.bqx,.bqx *,.bqx ::before,.bqx ::after{box-sizing:border-box}
.bqx button,.bqx select,.bqx a,.bqx input{font:inherit;color:inherit;cursor:pointer;text-decoration:none;text-shadow:none}
.bqx button,.bqx select{border:none;background:none;border-radius:40px;padding:10px 15px;font-weight:700;font-size:14px;margin:0}
.bqx button{touch-action:manipulation}.bqx button:disabled{cursor:default}
.bqx h1,.bqx h2,.bqx h3,.bqx p{margin:0}.bqx [hidden]{display:none!important}
.bqx :focus-visible{outline:3px solid #ffca60;outline-offset:2px}.bqx-corps :focus-visible,.bqx-dl :focus-visible{outline-color:#0b66d8}
@media(hover:hover){.bqx button:hover:not(:disabled),.bqx a:hover{opacity:.86}}
.bqx small{font-size:11px;font-weight:700;letter-spacing:1.55px;color:#206693;text-transform:uppercase;display:block;line-height:1.45}
.bqx h2{font:italic 700 29px/1.1 EmFra,Fraunces,Georgia,serif;letter-spacing:-.9px;margin:7px 0 18px;color:inherit}
.bqx-seg{display:flex;align-items:center;width:fit-content;max-width:100%;padding:4px;border-radius:36px}
.bqx-seg button{padding:9px 19px;white-space:nowrap}
.bqx-note{font-size:13px;color:#52677d}.bqx-box>h2+.bqx-note{margin-bottom:10px}
/* bandeau */
.bqx-ciel{position:relative;display:grid;grid-template-columns:37% 63%;grid-template-rows:1fr auto auto 1fr;padding:18px max(4vw,50vw - 610px) 22px;color:#fff;background:radial-gradient(ellipse at 74% 44%,#10396077,transparent 55%),#06152c;isolation:isolate;overflow:hidden;scroll-margin-top:var(--h,0px)}
.bqx-ciel::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(1px 1px at 12px 35px,#fff9,transparent) 0 0/79px 87px,radial-gradient(1px 1px at 31px 20px,#aeebffab,transparent) 0 0/141px 105px,linear-gradient(112deg,transparent 49%,#21d4ad13 60%,transparent 69%)}
.bqx-ciel:not(.bqx-full)::after{content:"";position:absolute;inset:0 56% 0 0;z-index:-2;pointer-events:none;background:linear-gradient(to bottom,#06152c30,#06152c77 68%,#06152c),url(img/banquise/aurore.webp) 75% center/cover;-webkit-mask-image:linear-gradient(90deg,transparent,#000 63%);mask-image:linear-gradient(90deg,transparent,#000 63%);transform:scaleX(-1);opacity:.55;filter:saturate(.85)}
.bqx-intro{grid-row:2;min-width:0;text-shadow:0 1px 9px #06152cad}
.bqx-ciel .bqx-date{color:#cef6ff}
.bqx h1{font:italic 700 clamp(43px,5vw,68px)/1.08 EmFra,Fraunces,Georgia,serif;letter-spacing:-3px;margin:9px 0 24px;color:#fff}
.bqx-ciel .bqx-seg,.bqx-ciel .bqx-bt{background:#0b233dda;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid #d5eeff38}
.bqx-ciel .bqx-seg button{color:#d4e5f5}.bqx-ciel .bqx-seg [aria-pressed=true],.bqx-ciel .bqx-bt[aria-pressed=true].bqx-nm{background:#fff;color:#0b2441}
.bqx-modes{margin:0 auto;position:relative;z-index:2}.bqx-ciel .bqx-modes button{font-size:13px;padding:8px 17px}
.bqx-num{font-size:clamp(37px,3.8vw,52px);font-weight:700;letter-spacing:-2px;line-height:1.12;margin-top:28px;font-variant-numeric:tabular-nums}.bqx-num span{font-size:clamp(15px,1.52vw,20px);letter-spacing:-.7px;color:#d9ecfb}
.bqx-badge{display:inline-block;background:#3d2933df;color:#ffd2af;border-radius:30px;padding:5px 12px;margin-top:13px;font-weight:700;font-size:14px;line-height:1.45}.bqx-badge.bqx-haut{background:#12385ddf;color:#cfe8ff}
.bqx-stats{display:flex;align-items:center;gap:24px;color:#d5ecff;font-size:13px;margin-top:22px}.bqx-stats div+div{border-left:1px solid #ffffff40;padding-left:22px}.bqx-stats b{font-size:19px;color:#fff;display:block;white-space:nowrap;font-variant-numeric:tabular-nums}
.bqx-intro .bqx-note{color:#ffd9a8;margin-top:12px}
.bqx-ciel .bqx-cta{grid-row:3;justify-self:start;margin-top:27px;background:#ffca60;color:#0c1a32;padding:13px 22px}
.bqx-atlas{grid-area:1/2/5/3;min-width:0;text-align:center;position:relative}
.bqx-place{position:relative;width:min(100%,max(470px,74vh),760px);margin:-6px auto 0}
.bqx-disc{position:relative;aspect-ratio:1;overflow:hidden;touch-action:pan-y;cursor:zoom-in;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.bqx-disc.bqx-z{touch-action:none;cursor:grab}.bqx-disc.bqx-z:active{cursor:grabbing}.bqx-disc.bqx-cmp:not(.bqx-z){cursor:ew-resize}
.bqx-fond{position:absolute;inset:0;pointer-events:none}
.bqx-fond>img,.bqx-fond>svg,.bqx-fond>canvas{position:absolute;max-width:none;pointer-events:none;-webkit-user-drag:none}
.bqx-fond>svg{left:0;top:0;width:100%;height:100%}
.bqx-b1{stroke:#071933af;stroke-width:4px}.bqx-b2{stroke:#ffce57;stroke-width:2.4px}
.bqx-nom{position:absolute;transform:translate(-50%,-50%);font-size:12px;font-weight:700;line-height:1.2;white-space:nowrap;color:#fff;text-shadow:0 0 2px #06152c,0 0 3px #06152c,0 0 5px #06152c,0 1px 6px #06152c;pointer-events:none}
.bqx .bqx-nom.bqx-mer{pointer-events:auto;padding:4px 3px;color:#cfeaff;font-size:12px;font-weight:700;border-radius:8px;text-shadow:0 0 2px #06152c,0 0 3px #06152c,0 0 5px #06152c,0 1px 6px #06152c}
.bqx-ici{position:absolute;width:30px;height:30px;transform:translate(-50%,-50%);border:3px solid #ffbc42;border-radius:50%;box-shadow:0 0 4px #172439;pointer-events:none}
.bqx-sep{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;pointer-events:none}.bqx-sep::before{content:"";position:absolute;inset:0;background:linear-gradient(transparent,#fff 5%,#fff 95%,transparent)}
.bqx-sep i{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#fff;color:#10243e;box-shadow:0 2px 12px #04122680;outline:1px solid #13477555}
.bqx-disc input{position:absolute;left:0;top:50%;width:100%;height:1px;margin:0;opacity:0;pointer-events:none}.bqx-disc input:focus-visible+.bqx-sep i{outline:3px solid #ffca60}
.bqx-dt{position:absolute;top:9%;padding:3px 9px;border-radius:20px;background:#06152cb8;font-size:11.5px;font-weight:700;pointer-events:none;white-space:nowrap}
.bqx-vide{position:absolute;inset:0;display:grid;place-items:center;padding:40px;color:#c3d6e8;font-size:14px}
.bqx-outils{position:absolute;right:-2%;bottom:10%;display:flex;flex-direction:column;align-items:flex-end;gap:7px;pointer-events:none}.bqx-outils>*{pointer-events:auto}
.bqx-zoom{display:grid;justify-items:end;gap:5px}
.bqx-ciel .bqx-bt{display:grid;place-items:center;width:38px;height:38px;padding:0;line-height:1;color:#fff}.bqx-ciel .bqx-bt:disabled{opacity:.42}
.bqx-ciel .bqx-nm{display:flex;align-items:center;justify-content:center;font-size:0}.bqx-nm::before{content:"Aa";font-size:15px}
.bqx-ciel .bqx-rec{width:auto;padding:0 10px;font-size:12px;white-space:nowrap}
.bqx-leg,.bqx-temps{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 12px;color:#d2e7fa;font-size:12px;min-height:32px;position:relative}
.bqx-leg{margin-top:-5px}.bqx-leg>span:not(.bqx-ep){display:inline-flex;align-items:center;gap:5px}
.bqx-leg i{display:inline-block;width:25px;height:3px;border-radius:12px;flex:none}.bqx-leg .bqx-gl{width:40px;height:7px;background:linear-gradient(90deg,#397ac4,#fff)}
.bqx-ciel .bqx-leg button{display:inline-flex;align-items:center;gap:6px;font-size:12px;width:auto;height:31px;padding:0 11px}
.bqx-ep{display:inline-grid;gap:2px}.bqx-leg .bqx-ep{margin-top:10px}.bqx-ep>span{display:flex}.bqx-ep>span:first-child{border-radius:3px;overflow:hidden}.bqx-ep b{display:block;width:23px;height:8px}.bqx-ep em{width:23px;font-style:normal;font-size:10.5px;text-align:left;transform:translateX(-3px)}
.bqx-temps{margin-top:5px;padding-inline:10px;flex-wrap:nowrap;white-space:nowrap}
.bqx .bqx-temps .bqx-lire{display:grid;place-items:center;background:#ffcb60;width:35px;height:35px;color:#09213e;padding:0;flex:none}
.bqx-temps input[type=range]{accent-color:#ffc85a;width:250px;max-width:50%;min-width:60px;flex:0 1 250px;margin:0;height:28px}.bqx-temps span{flex:none}.bqx-temps b,.bqx .bqx-vit,.bqx-temps select{flex:none}.bqx-temps b{min-width:50px;text-align:left}
.bqx .bqx-temps .bqx-vit{padding:7px 8px;font-size:12px;color:#d2e7fa;min-width:34px}
.bqx .bqx-temps select{color:#fff;background:#143657;padding:7px 10px;font-size:13px}.bqx .bqx-temps select option{background:#143657}
.bqx-tete{display:none}
/* plein écran */
.bqx-ciel.bqx-full{display:flex;position:fixed;inset:0;z-index:1300;padding:0;align-items:stretch;justify-content:center}
.bqx-full .bqx-intro,.bqx-full .bqx-cta{display:none}
.bqx-full .bqx-modes{flex:none}.bqx-full .bqx-atlas{width:100%;height:100dvh;display:flex;flex-direction:column;padding:max(10px,env(safe-area-inset-top)) 0 max(10px,env(safe-area-inset-bottom));overflow:auto}
.bqx-full .bqx-place{width:100%;flex:1;display:flex;flex-direction:column;min-height:0;margin:8px 0 0}
.bqx-full .bqx-disc{aspect-ratio:auto;flex:1;min-height:110px}
.bqx-full .bqx-outils{position:static;flex-direction:row;align-items:center;justify-content:space-between;width:min(100%,550px);margin:9px auto 5px;padding-inline:12px}
.bqx-full .bqx-zoom{display:flex}.bqx-full .bqx-leg{margin-top:0}
.bqx-full .bqx-tete{display:block;font-size:13px;color:#d5ecff;margin-top:8px;padding:0 12px}.bqx-full .bqx-tete b{color:#fff}
.bqx-o{overflow:hidden}
/* contenu */
.bqx-corps{padding:30px var(--edge);display:grid;grid-template-columns:1.15fr 1fr;gap:22px}
.bqx-synth{grid-column:1/-1;background:linear-gradient(115deg,#e1f3fc,#eff8fc);padding:24px 32px;border-radius:22px;display:grid;grid-template-columns:1fr 1fr;gap:26px;align-items:center}.bqx-synth h2{margin-bottom:0}.bqx-synth p{margin-bottom:8px}
.bqx .bqx-lien{color:#075bb9;font-weight:700;font-size:inherit;padding:0;border-radius:6px;text-align:left}.bqx-liens{display:flex;flex-wrap:wrap;gap:6px 22px}
.bqx-box{min-width:0;padding:25px;background:#fff;border-radius:22px;border:1px solid #e6e5df;scroll-margin-top:calc(var(--h,0px) + 14px)}.bqx-synth{scroll-margin-top:calc(var(--h,0px) + 14px)}
.bqx-box .bqx-lien{padding:13px 0}.bqx-box .bqx-liens{margin-top:4px;gap:0 22px}.bqx-box .bqx-liens .bqx-lien{padding:9px 0}
.bqx-box .bqx-seg,.bqx-box select,.bqx-dl .bqx-seg{background:#edf3f8;color:#234260}.bqx-box .bqx-seg button,.bqx-box select,.bqx-dl .bqx-seg button{font-size:13px;padding:8px 12px;color:#455871}
.bqx-box .bqx-seg [aria-pressed=true],.bqx-dl .bqx-seg [aria-pressed=true]{background:#123456;color:#fff}
.bqx-ligne{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.bqx-graph svg{width:100%;display:block;touch-action:pan-y;margin-top:6px}
.bqx-lu{background:#f1f7fc;padding:13px;border-radius:14px;font-size:14px;margin-top:14px}.bqx-lu span{white-space:nowrap}
.bqx-deux{display:flex;gap:12px}.bqx .bqx-deux button{color:#fff;background:radial-gradient(ellipse at 50% 20%,#26577c,#071931 84%);border-radius:15px;flex:1;min-width:0;padding:16px 2px;font-size:14px;text-align:center}
.bqx-rond{position:relative;display:block;width:70%;aspect-ratio:1;border-radius:50%;overflow:hidden;margin:0 auto 12px;background:#0e2741}.bqx-rond img,.bqx-rond svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.bqx-deux em{display:block;color:#b5d6ef;font-size:12px;font-style:normal}.bqx-deux b{display:block;font-size:19px;margin:5px 0;white-space:nowrap}
.bqx .bqx-rang{display:grid;grid-template-columns:1.7fr 1fr 62px 10px;gap:10px;align-items:center;text-align:left;border-radius:0;border-bottom:1px solid #eee;width:100%;padding:13px 0}.bqx-rang i{height:7px;background:#eaf1f7;border-radius:12px;overflow:hidden}.bqx-rang em{display:block;height:100%;border-radius:12px}.bqx-rang b{text-align:right;white-space:nowrap}.bqx-rang b.bqx-pt{font-size:12px;font-weight:400;color:#52677d}
.bqx-epais .bqx-rond{width:182px;margin:16px auto}.bqx-epais strong{font-size:23px;display:block;white-space:nowrap}.bqx-epais p{margin:14px 0 0}
.bqx-barres{height:170px;display:flex;align-items:flex-end;gap:2px;margin:25px 0 6px;border-bottom:1px solid #c9d4db;touch-action:pan-y;cursor:pointer}.bqx-barres i{flex:1;min-width:0;background:#82b5df;border-radius:4px 4px 0 0}.bqx-barres i.bqx-rc{background:#f08b65}.bqx-barres i.bqx-on{background:#123456}
.bqx details{border-bottom:1px solid #e1e9ed;padding:13px 0}.bqx summary{cursor:pointer;font-weight:700}.bqx details p{margin:10px 0 2px;color:#2f4560}.bqx details p+p{margin-top:8px}
.bqx-na{background:#fff6e8;border-radius:14px;padding:13px;font-size:14px;color:#5c3a00}
/* fenêtre */
dialog.bqx-dl.bqx{position:fixed;border:none;border-radius:22px;width:min(94%,450px);max-height:88dvh;margin:auto;color:#10243e;background:#fff;padding:22px;overflow:auto;overscroll-behavior:contain}dialog.bqx-dl.bqx-large{width:min(94%,760px)}
dialog.bqx-dl.bqx::backdrop{background:#031630bb}body:has(.bqx-dl[open]){overflow:hidden}
.bqx .bqx-x{float:right;background:#edf3f8;margin:0 0 8px 12px}.bqx-dl h2{clear:both;padding-top:12px;margin-bottom:12px}.bqx-dl p{margin:0 0 12px}
.bqx-zone{position:relative;overflow:hidden;border-radius:16px;background:#102441;aspect-ratio:1.35;margin-bottom:14px}.bqx-zone img{position:absolute;max-width:none}
.bqx-gr{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px;margin:0 0 16px}.bqx-gr div{background:#f1f7fc;border-radius:13px;padding:11px 13px;font-size:12.5px;color:#52677d}.bqx-gr b{display:block;font-size:17px;color:#10243e;line-height:1.3;margin:2px 0}
.bqx table{width:100%;border-collapse:collapse;font-size:13.5px;margin:0 0 16px;font-variant-numeric:tabular-nums}.bqx th{font-size:12px;font-weight:400;color:#52677d;text-align:right;padding:6px;border-bottom:1px solid #e1e9ed}.bqx td{text-align:right;padding:9px 6px;border-bottom:1px solid #eef2f5}.bqx th:first-child,.bqx td:first-child{text-align:left;padding-left:0}.bqx-dl h3{font-size:15px;margin:4px 0 8px}
.bqx-cle{display:flex;flex-wrap:wrap;gap:5px 14px;font-size:12.5px;color:#52677d;margin:8px 0 14px}.bqx-cle span{display:inline-flex;align-items:center;gap:6px}.bqx-cle i{width:16px;height:3px;border-radius:2px}
.bqx-svg{display:block;width:100%;height:auto}.bqx-svg text{font:11.5px EmDM,Geist,system-ui,sans-serif;fill:#597089}
.bqx .bqx-plein{display:inline-block;background:#ffca60;color:#0c1a32;padding:11px 18px;margin:4px 0 2px}
@media(max-width:950px){.bqx-stats{gap:12px}.bqx-stats div+div{padding-left:12px}}
@media(min-width:801px) and (max-width:1060px){.bqx-stats{font-size:12px}.bqx-stats b{font-size:16px}.bqx-ciel .bqx-intro .bqx-seg button{padding:9px 14px}}
@media(max-width:800px){
.bqx{--edge:14px}.bqx small{font-size:10px}
.bqx-ciel{display:block;padding:10px 10px 24px;text-align:center}
.bqx-ciel:not(.bqx-full)::after{inset:0 0 auto;height:245px;background:linear-gradient(180deg,#06152c17,#06152c 98%),url(img/banquise/aurore.webp) center 42%/cover;-webkit-mask-image:linear-gradient(#000 55%,transparent);mask-image:linear-gradient(#000 55%,transparent)}
.bqx h1{font-size:38px;letter-spacing:-1.6px;margin:2px 0 6px}
.bqx-seg{padding:3px}.bqx-ciel .bqx-seg{margin-inline:auto}.bqx-seg button{padding:7px 17px;font-size:13px}
.bqx-num{font-size:38px;margin-top:7px}.bqx-num span{font-size:16px;letter-spacing:-.3px}
.bqx-badge{font-size:12px;margin-top:6px;padding:4px 11px}
.bqx-stats{justify-content:center;margin:7px 0 10px;font-size:11px;gap:19px}.bqx-stats div+div{padding-left:19px}.bqx-stats b{font-size:15px}
.bqx-intro .bqx-note{font-size:11px;margin:0 auto 8px}.bqx-ciel .bqx-cta{display:none}
.bqx-ciel .bqx-modes button{font-size:12px;padding:7px 14px}
.bqx-ciel:not(.bqx-full) .bqx-place{width:calc(100% + 20px);margin:12px -10px 3px}
.bqx-b1{stroke-width:3.4px}.bqx-b2{stroke-width:2px}
.bqx-nom,.bqx .bqx-nom.bqx-mer{font-size:10.5px}.bqx-dt{top:3%;font-size:11px}
.bqx-outils{position:static;flex-direction:row;align-items:center;justify-content:space-between;gap:4px;margin:9px auto 5px;padding-inline:12px}.bqx-zoom{display:flex;gap:5px}
.bqx-ciel .bqx-bt{height:39px}.bqx-ciel .bqx-nm{width:auto;padding:0 10px;font-size:11px}.bqx-nm::before{font-size:11px;content:"Aa · "/"";white-space:pre}.bqx-ciel .bqx-rec{padding:0 8px;font-size:11px}
.bqx-leg{margin-top:0}.bqx-leg,.bqx-temps{gap:6px 8px;font-size:11px}.bqx-ciel .bqx-leg button{font-size:11px}.bqx-temps{margin-top:4px}.bqx .bqx-temps .bqx-vit{font-size:11px}
.bqx-corps{display:block;margin-top:-12px;background:#fcfaf6;border-radius:20px 20px 0 0;position:relative;padding:14px}
.bqx-synth,.bqx-box{display:block;margin-bottom:14px;padding:17px;border-radius:17px;font-size:14px}.bqx h2,.bqx-synth h2{font-size:24px;margin:5px 0 12px}
.bqx-box .bqx-seg button,.bqx-box select{font-size:12px;padding:8px 10px}
.bqx-barres{gap:1px}
.bqx-dl.bqx h2{margin-top:0}}
@media(max-width:800px) and (max-height:790px){.bqx h1{font-size:30px}.bqx-num{font-size:32px}.bqx-ciel:not(.bqx-full) .bqx-place{margin-block:6px}.bqx-badge{margin-top:3px}.bqx-stats{margin:5px 0}.bqx-ciel .bqx-date{font-size:9px}}
/* plein écran d'un téléphone couché : la carte prend toute la hauteur, le reste passe à droite */
@media(max-height:520px) and (min-aspect-ratio:1/1){.bqx-full .bqx-atlas{display:grid;grid-template-columns:minmax(0,1fr) 276px;grid-template-rows:1fr auto auto auto auto 1fr;gap:8px 10px;padding:0 max(6px,env(safe-area-inset-right)) 0 env(safe-area-inset-left)}
.bqx-full .bqx-place{grid-area:1/1/7/2;margin:0;height:100dvh}.bqx-full .bqx-disc{height:100%}.bqx-full .bqx-modes{grid-row:2;margin:0 auto}.bqx-full .bqx-tete{grid-row:3;margin:0;padding:0}.bqx-full .bqx-leg{grid-row:4;min-height:72px;align-content:center}.bqx-full .bqx-temps{grid-row:5;padding:0;gap:6px;font-size:11px}.bqx-full .bqx-temps b{min-width:0}.bqx-full .bqx-temps .bqx-vit{padding:7px 2px;min-width:26px}
.bqx-full .bqx-outils{position:absolute;right:8px;bottom:8px;width:auto;margin:0;padding:0;flex-direction:column;align-items:flex-end}.bqx-full .bqx-zoom{display:grid}}
@media(max-width:350px){.bqx-outils{padding-inline:4px}.bqx-zoom{gap:2px}.bqx-ciel .bqx-modes button{padding:7px 11px}.bqx-stats b{font-size:14px}}
@media(prefers-reduced-motion:no-preference){.bqx-barres i{transition:background .12s}}`;
  const css = () => { if (!document.getElementById('css-banquise')) { const s = document.createElement('style'); s.id = 'css-banquise'; s.textContent = CSS; document.head.appendChild(s); } };

  // étiquettes sans chevauchement : obstacles {b: [x0, y0, x1, y1]} posés d'abord, puis étiquettes de la plus prioritaire à la moins {t texte, tc texte court, x, y, f taille, p priorité} ;
  // si rien ne tient, l'étiquette n'est pas posée (le zoom la fait apparaître)
  const place = (L, W, H) => { const pris = L.filter(l => l.b).map(l => l.b), out = [];
    L.filter(l => !l.b).sort((a, b) => b.p - a.p).forEach(l => { for (const t of [l.t, l.tc].filter((x, k, a) => x && a.indexOf(x) === k)) for (const dy of [0, -12, 12]) { const w = t.length * l.f * .56 + 6, y = l.y + dy, b = [l.x - w / 2, y - l.f * .8, l.x + w / 2, y + l.f * .8];
      if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2 || pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; pris.push(b); out.push({ ...l, y, t }); return; } });
    return out; };
  const court = n => String(n).replace(/^(Mers? (de la |de |des |du |d’)|Baie (de |d’)|Golfe (du |de la |de ))/, '').replace(/ et d’/, '-').replace(/ austral$/, '');

  // ---------- bord habituel : polylignes du calcul (P.bord : jour de la carte ; P.bords : un par jour de l'animation), médiane 1981-2010 à cette date ; coupures jamais reliées ----------
  const BORD = new WeakMap(); const bordD = (P, k) => { let m = BORD.get(P); if (!m) BORD.set(P, m = new Map()); const n = P.bords ? P.bords.length : 0, c = k != null && P.bords && P.bords[k] && !(k === n - 1 && P.bord) ? k : -1;
    if (m.has(c)) return m.get(c); const d = ((c >= 0 ? P.bords[c] : P.bord) || []).map(b => { let x = ''; for (let i = 0; i < b.length; i += 2) x += (i ? 'L' : 'M') + b[i] + ' ' + b[i + 1]; return x; }).join(''); m.set(c, d); return d; };
  const Trait = d => html`<path class="bqx-b1" d=${d} vector-effect="non-scaling-stroke"/><path class="bqx-b2" d=${d} vector-effect="non-scaling-stroke"/>`;
  // pendant la lecture : fondu entre le bord du jour et celui du lendemain, comme la glace (20/12, Raph : sinon il saute) ; opacités posées avant l'affichage, tracés gardés par jour (sinon il clignote)
  function BordJ({ P, H }) {
    const anim = !!P.bords, kOf = () => anim ? Math.min(P.bords.length - 1, Math.floor(H.t + 1e-6)) : null, [k, setK] = useState(kOf), gA = useRef(), gB = useRef();
    const op = t => { const f = borne(t - Math.floor(t + 1e-6), 0, 1); if (gA.current) gA.current.style.opacity = String(1 - f); if (gB.current) gB.current.style.opacity = String(f); };
    useEffect(() => { setK(kOf()); if (!anim) return; let k0 = kOf(); op(H.t); return H.sub(t => { const n = Math.min(P.bords.length - 1, Math.floor(t + 1e-6)); if (n !== k0) { k0 = n; setK(n); } op(t); }); }, [P, H]);
    useLE(() => { if (anim) op(H.t); });
    const dB = anim && k != null && P.bords[k + 1] ? bordD(P, k + 1) : null;
    return dB ? html`<g key=${'j' + k} ref=${gA}>${Trait(bordD(P, k))}</g><g key=${'j' + (k + 1)} ref=${gB}>${Trait(dB)}</g>` : Trait(bordD(P, k));
  }
  const Bord = ({ d }) => html`<svg viewBox="0 0 1 1" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${html`<path d=${d} stroke="#ffce57" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`}</svg>`;   // vignettes

  // ---------- la glace dessinée par la carte graphique (WebGL), à partir des données du jour (outils/banquise.py, sauve_gl) ----------
  // la concentration de deux jours voisins est mêlée pixel par pixel (t = 3,4 : 60 % du jour 3, 40 % du jour 4), le bord de la glace (15 %) est retracé net à tous les zooms ;
  // terres et côte d'après un masque de 2048 px (4096 px une fois zoomé) ; mêmes couleurs que rendu() d'outils/banquise.py ; jamais de quadrillage ; le contour rond (ordinateur) est posé par la page, pas par le calcul.
  // coupe : abscisse (px) de la séparation de « Comparer », à gauche le jour kL (négatif : pas de comparaison) ;
  // fd : fondus des bords (carte non agrandie sur ordinateur, ou téléphone) : image (x, y), cadre (gauche-droite, haut, bas), part du fondu « lumière » (la glace claire reste visible plus loin que la terre)
  const FS_GLACE = `#version 300 es
precision highp float;
uniform sampler2D G, M, Rl, Ep; uniform vec4 R; uniform vec2 C, grille; uniform vec4 fd; uniform vec3 fc; uniform float kA, kB, f, px, ep, epn, epmax, coupe, kL, lum; uniform float eb[9]; uniform vec3 ec[9];
out vec4 o;
// épaisseur (m) et part de cases mesurées au point q : interpolation bilinéaire faite à la main sur les valeurs sans perte (codes 0-250 → 0 à epmax, 255 = pas de glace)
vec2 epv(vec2 q){ vec2 p = q * epn - .5, b = floor(p), fr = p - b; ivec2 i0 = ivec2(b); float v = 0., w = 0.;
  for (int j = 0; j < 4; j++){ ivec2 d = ivec2(j % 2, j / 2); float c = floor(texelFetch(Ep, clamp(i0 + d, ivec2(0), ivec2(int(epn) - 1)), 0).r * 255. + .5), wb = (d.x == 1 ? fr.x : 1. - fr.x) * (d.y == 1 ? fr.y : 1. - fr.y);
    if (c < 250.5) { v += wb * c / 250. * epmax; w += wb; } }
  return vec2(w > 0. ? v / w : 0., w); }
vec3 classe(float t){ vec3 c = ec[0]; for (int i = 1; i < 9; i++) if (t >= eb[i]) c = ec[i]; return c; }
float rampe(float x, float a, float b){ return (a > 0. ? clamp(x / a, 0., 1.) : 1.) * (b > 0. ? clamp((1. - x) / b, 0., 1.) : 1.); }
vec3 hx(float r, float g, float b){ return vec3(r, g, b) / 255.; }
// concentration (0-1) du jour k au point q (0-1 de la carte) ; lod : niveau de flou (halo)
float conc(float k, vec2 q, float lod){ float tu = floor(k / 3. + .01), ch = k - tu * 3.; vec2 cr = vec2(mod(tu, grille.x), floor(tu / grille.x + .01));
  float m = exp2(lod) * .5 / px; vec4 s = textureLod(G, (cr + clamp(q, vec2(m), vec2(1. - m))) / grille, lod);
  return (ch < .5 ? s.r : ch < 1.5 ? s.g : s.b) * 1.02; }
vec3 degrade(float t){ t = clamp(t, 0., 1.); vec3 c0 = hx(47.,95.,147.), c1 = hx(79.,134.,188.), c2 = hx(134.,181.,222.), c3 = hx(207.,227.,244.), c4 = vec3(1.);
  return t < .25 ? mix(c0, c1, t / .25) : t < .5 ? mix(c1, c2, (t - .25) / .25) : t < .75 ? mix(c2, c3, (t - .5) / .25) : mix(c3, c4, (t - .75) / .25); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (p - R.xy) / R.z;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) { o = vec4(0.); return; }
  float r = length(q - .5) * 2., a_ = kA, b_ = kB, f_ = f;
  if (coupe >= 0. && p.x < coupe) { a_ = kL; b_ = kL; f_ = 0.; }
  vec3 col = mix(hx(22.,55.,99.), hx(10.,26.,53.), clamp(r / 1.02, 0., 1.));
  if (ep > .5) { vec2 e = epv(q); float fw = max(fwidth(e.y), 1e-4), ice = smoothstep(.5 - fw * .7, .5 + fw * .7, e.y), fv = fwidth(e.x) * .5;   // classes nettes, bord de la glace retracé net
    col = mix(col, .5 * (classe(e.x - fv) + classe(e.x + fv)), ice); }
  else {
  float c = mix(conc(a_, q, 0.), conc(b_, q, 0.), f_) * 100., hl = mix(conc(a_, q, 2.5), conc(b_, q, 2.5), f_);
  float aa = max(fwidth(c), .01), ice = smoothstep(15. - aa * .6, 15. + aa * .6, c);
  col = mix(col, hx(42.,94.,153.), clamp(smoothstep(.02, .5, hl) * .75, 0., .55) * (1. - ice));
  col = mix(col, degrade((c - 15.) / 85.), ice); }
  float m = texture(M, q).r, fm = max(fwidth(m), 1e-5), la = smoothstep(.5 - fm * .7, .5 + fm * .7, m);
  vec3 rl = texture(Rl, q).rgb, land = hx(50.,59.,77.) + (rl.r - .5) * 2. * .08 + (hx(65.,75.,96.) - hx(50.,59.,77.)) * rl.g * .6;
  col = mix(col, land, la);
  col = mix(col, col * .6 + hx(140.,154.,181.) * .4, (1. - smoothstep(.5, 1.3, abs(m - .5) / fm)) * .85);
  col *= 1. - .18 * clamp((r - .6364) / .3, 0., 1.);
  float m1 = rampe(q.x, fd.x, fd.x) * rampe(q.y, fd.y, fd.y), L = dot(col, vec3(.2126, .7152, .0722));
  float al = mix(m1, m1 + L - m1 * L, lum) * rampe(p.x / C.x, fc.x, fc.x) * rampe(p.y / C.y, fc.y, fc.z);
  o = vec4(col * al, al);
}`;
  // P.gl : { glace, terre, terre_z, relief, px, cols, rows, jours } ; H : horloge de lecture (EMB_FLUIDE) ; vue : { l, t, S } (px CSS) ; Wc × Hc : taille du cadre ;
  // zoomZ : la carte est agrandie (masque des terres de 4096 px) ; onPret(true | false) : prête à être animée sans à-coups, ou impossible (la page garde l'image)
  // ep : épaisseur (P.ep.gl : valeurs sans perte, classes P.ep.classes / P.ep.couleurs) à la place de la concentration
  function CarteGlace({ P, url, H, vue, Wc, Hc, zoomZ, onPret, ep, coupe = -1, kL = 0, fondu }) {
    const epR = useRef(ep); epR.current = ep;
    const cv = useRef(null), st = useRef({}), vr = useRef(vue); vr.current = { ...vue, Wc, Hc, coupe, kL, fondu };
    const dessine = () => { const s = st.current, c = cv.current; if (!s.pret || !c) return; const g = s.g, v = vr.current, d = F.gl.taille(c, v.Wc, v.Hc), Gp = s.P, U = Gp.U;
      g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(Gp.p);
      const n = P.gl.jours.length, t = E.cl(H.t, 0, n - 1), kA = Math.floor(t), kB = Math.min(n - 1, kA + 1);
      [[s.G, 'G'], [s.Mz || s.M, 'M'], [s.R, 'Rl']].forEach(([x, nm], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(U[nm], i); });
      g.uniform4f(U.R, v.l * d, v.t * d, v.S * d, d); g.uniform2f(U.C, c.width, c.height); g.uniform2f(U.grille, P.gl.cols, P.gl.rows);
      g.uniform1f(U.coupe, v.coupe >= 0 ? v.coupe * d : -1); g.uniform1f(U.kL, v.kL); const q = v.fondu; g.uniform4f(U.fd, q.ix, q.iy, 0, 0); g.uniform3f(U.fc, q.cx, q.ch, q.cb); g.uniform1f(U.lum, q.lum);
      g.uniform1f(U.kA, kA); g.uniform1f(U.kB, kB); g.uniform1f(U.f, t - kA); g.uniform1f(U.px, P.gl.px);
      const eg = epR.current && P.ep && P.ep.gl; g.uniform1f(U.ep, eg ? 1 : 0); g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, (eg && s.E) || s.M); g.uniform1i(U.Ep, 3);
      if (eg) { g.uniform1f(U.epn, s.E ? eg.n : 1); g.uniform1f(U.epmax, s.E ? eg.max : 0); const cb = P.ep.classes, cc = P.ep.couleurs, hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
        g.uniform1fv(U.eb || U['eb[0]'], Array.from({ length: 9 }, (_, i) => i < cb.length ? cb[i] : 1e9)); g.uniform3fv(U.ec || U['ec[0]'], Array.from({ length: 9 }, (_, i) => hx(cc[Math.min(i, cc.length - 1)])).flat()); }
      // seulement le carré de la carte (le reste du cadre est transparent)
      const x0 = Math.max(0, Math.floor(v.l * d)), y0 = Math.max(0, Math.floor(v.t * d)), x1 = Math.min(c.width, Math.ceil((v.l + v.S) * d)), y1 = Math.min(c.height, Math.ceil((v.t + v.S) * d));
      if (x1 <= x0 || y1 <= y0) return;
      g.enable(g.SCISSOR_TEST); g.scissor(x0, c.height - y1, x1 - x0, y1 - y0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.SCISSOR_TEST); window.__embDraw = (window.__embDraw || 0) + 1; };
    useEffect(() => { const c = cv.current, g = c && F && F.gl.ok && F.gl.ctx(c); if (!g) { onPret(false); return; }
      const s = st.current = { g, pret: false }; let fini = false;
      try { s.P = F.gl.prog(g, FS_GLACE); } catch (e) { console.warn('banquise : WebGL', e); onPret(false); return; }
      Promise.all([P.gl.glace, P.gl.terre, P.gl.relief].map(f => F.gl.image(url(f)))).then(([a, m, r]) => { if (fini) return;
        s.G = F.gl.tex(g, a, { mip: true }); s.M = F.gl.tex(g, m, { mip: true }); s.R = F.gl.tex(g, r, { mip: true, brut: false }); s.pret = true; dessine(); onPret(true); })
        .catch(e => { console.warn('banquise : carte', e); if (!fini) onPret(false); });
      const off = H.sub(dessine);
      return () => { fini = true; off(); [s.G, s.M, s.R, s.Mz, s.E].forEach(x => x && g.deleteTexture(x)); s.pret = false; const ex = g.getExtension('WEBGL_lose_context'); ex && ex.loseContext(); }; }, [P.id, P.gl.glace]);
    useEffect(() => { const s = st.current, eg = ep && P.ep && P.ep.gl; if (!eg || !s.pret || s.chE) return; s.chE = 1;
      F.gl.image(url(eg.f)).then(im => { if (st.current !== s || !s.pret) return; s.E = F.gl.tex(s.g, im); dessine(); }).catch(e => console.warn('banquise : épaisseur', e)); });
    useEffect(() => { const s = st.current; if (!zoomZ || !s.pret || s.chZ || !P.gl.terre_z) return; s.chZ = 1;
      F.gl.image(url(P.gl.terre_z)).then(im => { if (st.current !== s || !s.pret) return; s.Mz = F.gl.tex(s.g, im, { mip: true }); dessine(); }).catch(() => {}); });
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class="fl-cv" aria-hidden="true"></canvas>`;
  }

  // jour affiché (entier) de l'horloge de lecture : se met à jour quand le jour change, pas à chaque image
  const useJour = H => { const [k, setK] = useState(Math.round(H.t)); useEffect(() => { let k0 = -1; const f = t => { const n = Math.round(t); if (n !== k0) { k0 = n; setK(n); } }; f(H.t); return H.sub(f); }, [H, H.n]); return Math.min(k, Math.max(0, H.n - 1)); };
  // jours de l'animation : ceux de la carte WebGL, sinon ceux des images du calcul (« N_20261230.webp »)
  const joursDe = P => !P ? [] : P.gl && P.gl.jours ? P.gl.jours : (P.anim || []).map(f => (/_(\d{4})(\d\d)(\d\d)\./.exec(f) || []).slice(1).join('-')).filter(d => d.length === 10);
  // valeurs d'un jour : P pour le jour de la mesure, P.jours (même précision) pour les autres ; sans P.jours (données d'avant le 01/01/2027), la courbe de l'année, arrondie : évolution « ≈ »
  const valJ = (P, iso) => { if (!P || !iso) return null; if (iso === P.date) return { v: P.v, n: P.normale, j: P.d, r: P.rang };
    const q = (P.jours || []).find(x => x && x.d === iso); if (q && ok(q.v)) return q;
    const c = P.courbe, i = j365(iso); if (!c || !c.y || iso.slice(0, 4) !== P.date.slice(0, 4) || !ok(c.y[i])) return null;
    return { v: c.y[i], n: c.clim && c.clim[i], j: ok(c.y[i - 1]) ? Math.round((c.y[i] - c.y[i - 1]) * 100) * 1e4 : null, r: null, env: true }; };

  // ---------- date, chiffres et constat (colonne de gauche ; en haut sur téléphone) ----------
  function infos({ P, id, mode, jours, k, debut }) {
    const n = jours.length - 1, der = k >= n, ep = P.ep;
    if (mode === 1) { if (!ep) return { date: 'Épaisseur', num: '—', uni: '', badge: ['Mesure d’épaisseur indisponible', 0], st: [] };
      const e = ok(ep.moy) && ok(ep.ref_moy) ? Math.round((ep.moy - ep.ref_moy) * 100) : null;
      return { date: `Dernière mesure · ${deA(ep.debut, ep.fin)}`, num: M2(ep.moy), uni: `${Math.abs(ep.moy) >= 2 ? 'mètres' : 'mètre'} en moyenne`, badge: [ep.hors ? 'Hors saison · dernières mesures disponibles' : 'Épaisseur moyenne sur 7 jours', ep.hors ? 1 : 0], st: [['Volume estimé', ok(ep.vol) ? km3(ep.vol) : '—'], ['Écart à 2010–2019', e == null ? '—' : `${sg(e)}${Math.abs(e)}${NB}cm`]] }; }
    if (mode === 2) { const a = jours[debut], b = jours[n], A = valJ(P, a), B = valJ(P, b), d = A && B ? B.v - A.v : null, an = a.slice(0, 4) !== b.slice(0, 4);
      return { date: `${an || a.slice(0, 7) !== b.slice(0, 7) ? `${dM(a)}${an ? ' ' + a.slice(0, 4) : ''}` : jj(+a.slice(8))} → ${dL(b)}`, num: d == null ? '—' : `${sg(+d.toFixed(2))}${M2(Math.abs(d))}`, uni: d == null ? '' : `${mil(d)} de km²`, badge: [d == null ? 'Étendue du premier jour indisponible' : `Évolution de l’étendue en ${ecartJ(a, b)} jour${ecartJ(a, b) > 1 ? 's' : ''}`, 0], st: [[`Le ${dC(a)}`, A ? Mk(A.v) : '—'], [`Le ${dC(b)}`, B ? Mk(B.v) : '—']] }; }
    const iso = der ? P.date : jours[k], q = valJ(P, iso), s = saison(id, iso), r = q && rangTxt(q.r, iso);
    return { date: `${dL(iso)} · ${SAIS[s]} ${id === 'N' && s === 2 ? 'boréal' : POLE[id].adj}`, num: q ? M2(q.v) : '—', uni: q ? `${mil(q.v)} de km²` : '', badge: r || [q ? 'Étendue moyenne sur 5 jours' : 'Étendue de ce jour indisponible', 0],
      st: [[`Depuis la veille${q && q.env ? ' ≈' : ''}`, q && ok(q.j) ? `${sg(q.j)}${km(q.j)}` : '—'], ['Écart à la normale', q && ok(q.n) ? pc((q.v / q.n - 1) * 100) : '—']],
      note: der ? [enRetard(P.date) && 'Dernière mesure publiée : la source (NSIDC) n’a rien publié depuis.', P.carte_date && P.carte_date !== P.date && `Carte du ${dL(P.carte_date)}.`].filter(Boolean).join(' ') : '' };
  }
  const DateJ = p => { const k = useJour(p.H), x = infos({ ...p, k }); return html`<small class="bqx-date">${x.date}</small>`; };
  const Chiffres = p => { const k = useJour(p.H), x = infos({ ...p, k });
    return html`<div class="bqx-fig" aria-live=${p.H.on ? 'off' : 'polite'}><div class="bqx-num">${x.num} <span>${x.uni}</span></div><div class=${'bqx-badge' + (x.badge[1] < 0 ? ' bqx-haut' : '')}>${x.badge[0]}</div>
      ${x.st.length > 0 && html`<div class="bqx-stats">${x.st.map(([t, v]) => html`<div>${t}<b>${v}</b></div>`)}</div>`}${x.note && html`<p class="bqx-note" role="status">${x.note}</p>`}</div>`; };
  const Tete = p => { const k = useJour(p.H), x = infos({ ...p, k }); return html`<div class="bqx-tete">${x.date.split(' · ').slice(0, p.mode === 1 ? 2 : 1).join(' · ')} · <b>${x.num} ${x.uni}</b>${x.st[1] && p.mode < 2 ? ` · écart ${x.st[1][1]}` : ''}</div>`; };

  // barre de lecture des 30 derniers jours : manuelle, jamais lancée seule ; vitesses ½×, 1× et 2× sur un seul bouton ; pret : la carte peut être animée
  function Lecteur({ H, jours, pret }) {
    const [veut, setVeut] = useState(false), [, m] = useState(0), i = Math.round(H.t), n = H.n, VT = [.5, 1, 2], vt = { .5: '½×', 1: '1×', 2: '2×' };
    useEffect(() => H.subUI(() => m(x => x + 1)), [H]); useEffect(() => { if (pret && veut) { setVeut(false); H.joue(); } }, [pret, veut]);
    if (n < 2) return html`<div class="bqx-temps">Un seul jour de carte disponible</div>`;
    const att = !pret && veut, go = () => { if (!pret) return setVeut(!veut); H.on ? H.stop() : H.joue(); };
    return html`<div class="bqx-temps"><button type="button" class="bqx-lire" aria-label=${att ? 'Préparation de l’animation' : H.on ? 'Mettre en pause' : `Lire les ${n} derniers jours`} onClick=${go}>${att ? html`<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fl-tourne"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="40 20"/></svg>` : html`<svg width="15" height="16" viewBox="0 0 11 12" aria-hidden="true"><path d=${H.on ? 'M1.5 1h3v10h-3zM6.5 1h3v10h-3z' : 'M1.5 .5l9 5.5-9 5.5z'} fill="currentColor"/></svg>`}</button>
      <span>${dC(jours[0])}</span><input type="range" min="0" max=${n - 1} step="any" value=${H.t} disabled=${!pret} aria-label="Jour affiché" aria-valuetext=${dL(jours[i])} onInput=${e => { H.stop(); H.pose(+e.target.value); }} onChange=${e => H.pose(Math.round(+e.target.value))}
        onKeyDown=${e => { const p = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (p) { e.preventDefault(); H.stop(); H.pose(borne(Math.round(H.t) + p, 0, n - 1)); } }}/><b>${dC(jours[i])}</b>
      <button type="button" class="bqx-vit" aria-label=${`Vitesse de lecture : ${vt[H.v]}`} title="Vitesse de lecture" onClick=${() => H.vitesse(VT[(VT.indexOf(H.v) + 1) % 3])}>${vt[H.v]}</button></div>`;
  }

  // ---------- la carte : gestes, fond, bord, noms, commandes, légende, frise ----------
  // vue : { z (1 à 6), x, y (décalage du centre, px) } ; le carré de la carte a pour côté la largeur du cadre × z
  function Atlas({ P, id, mode, setMode, H, jours, url, debut, setDebut, full, setFull, cible, glOk, setGlOk, mer, setMer }) {
    const disc = useRef(null), V = useRef({ z: 1, x: 0, y: 0 }), D = useRef([0, 0]), G = useRef({}), M = useRef({}), bF = useRef(null), [, maj] = useState(0), [cut, setCut] = useState(50), [noms, setNoms] = useState(false), [bord, setBord] = useState(true), [hd, setHd] = useState(false), [casse, setCasse] = useState({}), kj = useJour(H);
    M.current = { mode, cut, full };
    // côté de la carte à 1× : la largeur du cadre ; en plein écran couché, la hauteur (toute la carte se voit, et le zoom profite de toute la largeur)
    const cote = () => M.current.full && D.current[1] < D.current[0] ? D.current[1] : D.current[0];
    const cale = () => { const v = V.current, [w, h] = D.current, s = cote() * v.z, l = a => v.z <= 1 ? 0 : Math.max(0, (s - a) / 2) + Math.min(15, (v.z - 1) * 25); v.x = borne(v.x, -l(w), l(w)); v.y = borne(v.y, -l(h), l(h)); };
    const rend = () => { cale(); if (!G.current.raf) G.current.raf = requestAnimationFrame(() => { G.current.raf = 0; maj(x => x + 1); }); };
    const ajuste = (n, a = 0, b = 0, c = a, d = b) => { const v = V.current; n = borne(n, 1, 6); v.x = c - (a - v.x) * n / v.z; v.y = d - (b - v.y) * n / v.z; v.z = n; rend(); };
    const aj = useRef(ajuste); aj.current = ajuste;
    const mesure = () => { const e = disc.current; if (!e) return false; const a = D.current, n = [e.clientWidth, e.clientHeight]; if (a[0] === n[0] && a[1] === n[1]) return false; const c0 = G.current.cote || 0; D.current = n; const c1 = G.current.cote = cote(); if (c0) { V.current.x *= c1 / c0; V.current.y *= c1 / c0; } return true; };
    useLE(() => { mesure(); maj(x => x + 1); const ro = window.ResizeObserver && new ResizeObserver(() => { if (mesure()) rend(); }); ro && ro.observe(disc.current); return () => { ro && ro.disconnect(); cancelAnimationFrame(G.current.raf); G.current.raf = 0; }; }, []);
    // plein écran : la carte grandit pour remplir la hauteur ; on retrouve la vue d'avant en sortant si on n'y a pas touché
    useLE(() => { mesure(); const v = V.current, [w, h] = D.current; if (full && v.z === 1 && h > w) { v.z = borne(h / w, 1, 2.4); G.current.auto = v.z; } else if (!full && G.current.auto === v.z && !v.x && !v.y) v.z = 1; if (!full) G.current.auto = null; cale(); maj(x => x + 1); }, [full]);
    useLE(() => { if (!full) { V.current = { z: 1, x: 0, y: 0 }; maj(x => x + 1); } }, [id, mode]);
    useEffect(() => { if (!cible) return; const w = cote(), z = 2.6; V.current = { z, x: -(cible.x / 100 - .5) * w * z, y: -(cible.y / 100 - .5) * w * z }; rend(); }, [cible]);
    useEffect(() => { setHd(false); }, [id]);
    // gestes : pincement centré sur les doigts, double toucher, déplacement une fois zoomé ; à 1×, la page défile ; « Comparer » : la séparation suit le doigt à 1×, sinon seulement depuis la poignée
    useEffect(() => { const el = disc.current, g = G.current; let geste = null, tap = null;
      const pt = t => { const r = el.getBoundingClientRect(); return [t.clientX - r.left - r.width / 2, t.clientY - r.top - r.height / 2]; };
      const glisse = x => { const r = el.getBoundingClientRect(); setCut(borne((x - r.left) * 100 / r.width, 2, 98)); };
      const surSep = t => M.current.mode === 2 && (V.current.z === 1 || Math.abs(pt(t)[0] - (M.current.cut / 100 - .5) * el.clientWidth) < 28);
      const paire = t => { const [a, b] = pt(t[0]), [c, d] = pt(t[1]); return [(a + c) / 2, (b + d) / 2, Math.max(1, Math.hypot(a - c, b - d))]; };
      const debutT = e => { const t = e.touches; if (t.length > 1) { e.preventDefault(); geste = { p: paire(t) }; tap = null; return; } if (!t.length) { geste = null; return; }
        const [a, b] = pt(t[0]); geste = { a, b, sep: surSep(t[0]) };
        if (e.type === 'touchstart' && !geste.sep && !e.target.closest('button')) { const now = Date.now(); if (tap && now - tap.now < 310 && Math.hypot(a - tap.a, b - tap.b) < 30) { e.preventDefault(); aj.current(V.current.z > 1 ? 1 : 2.4, a, b); tap = null; } else tap = { a, b, now }; } };
      const bouge = e => { if (!geste) return; const t = e.touches; 
        if (t.length > 1) { tap = null; e.preventDefault(); if (!geste.p) geste.p = paire(t); const [a, b, r] = geste.p, q = paire(t); aj.current(V.current.z * q[2] / r, a, b, q[0], q[1]); geste.p = q; return; }
        const [c, d] = pt(t[0]); if (Math.hypot(c - geste.a, d - geste.b) > 6) tap = null;
        if (geste.sep) { if (V.current.z === 1 && !geste.ok && Math.abs(d - geste.b) > Math.abs(c - geste.a)) return; geste.ok = true; if (e.cancelable) e.preventDefault(); glisse(t[0].clientX); }
        else if (V.current.z > 1 && geste.a != null) { if (e.cancelable) e.preventDefault(); aj.current(V.current.z, geste.a, geste.b, c, d); geste.a = c; geste.b = d; } };
      const annule = () => { geste = null; };
      const bas = e => { if (e.pointerType === 'touch' || e.button || e.target.closest('button')) return; try { el.setPointerCapture(e.pointerId); } catch (x) {} g.s = { a: e.clientX, b: e.clientY, sep: surSep(e) }; if (g.s.sep) glisse(e.clientX); };
      const mv = e => { if (!g.s || e.pointerType === 'touch') return; if (g.s.sep) glisse(e.clientX); else if (V.current.z > 1) { V.current.x += e.clientX - g.s.a; V.current.y += e.clientY - g.s.b; g.s.a = e.clientX; g.s.b = e.clientY; aj.current(V.current.z); } };
      const haut = () => { g.s = null; }, dbl = e => { if (!surSep(e) && !e.target.closest('button')) aj.current(V.current.z > 1 ? 1 : 2.4, ...pt(e)); };
      const mol = e => { if (!M.current.full && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); aj.current(V.current.z * Math.exp(-borne(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? .012 : .0022)), ...pt(e)); };
      const L = [['touchstart', debutT, { passive: false }], ['touchmove', bouge, { passive: false }], ['touchend', debutT], ['touchcancel', annule], ['pointerdown', bas], ['pointermove', mv], ['pointerup', haut], ['pointercancel', haut], ['dblclick', dbl], ['wheel', mol, { passive: false }]];
      L.forEach(a => el.addEventListener(...a)); return () => L.forEach(a => el.removeEventListener(a[0], a[1])); }, []);

    const { z, x, y } = V.current, [W, Hh] = D.current, S = cote() * z, vue = { l: W / 2 + x - S / 2, t: Hh / 2 + y - S / 2, S }, n = jours.length, ep = mode === 1, cmp = mode === 2, der = n - 1, k0 = Math.min(debut, der), ordi = W > 0 && matchMedia('(min-width:801px)').matches;
    const gl = !!(P.gl && glOk !== false && F && F.gl.ok) && (!ep || !!(P.ep && P.ep.gl)), pretG = gl && glOk === true, q = borne((z - 1) / .35, 0, 1);
// contour rond et doux (ordinateur seulement, 1/1 Raph : « plutôt ronde, comme avant ») ; en plein écran il s'ouvre quand on agrandit, sinon la carte agrandie reste dans le rond
    const rond = ordi && !(full && q >= 1), Rr = full ? cote() * z * (.5 + .3 * q) : W / 2, rx = full ? vue.l + S / 2 : W / 2, ry = full ? vue.t + S / 2 : Hh / 2,
      mq = rond ? (g => `;-webkit-mask-image:${g};mask-image:${g}`)(`radial-gradient(circle ${Rr.toFixed(1)}px at ${rx.toFixed(1)}px ${ry.toFixed(1)}px,#000 80%,#000c 86%,#0005 94%,transparent)`) : '';
    const fondu = full || ordi ? { ix: full && !ordi && S < W ? .05 : 0, iy: 0, cx: 0, ch: 0, cb: 0, lum: 0 } : { ix: 0, iy: .1 * (1 - q), cx: 0, ch: .02 * (1 - q), cb: .02 * (1 - q), lum: 1 };
    const cx = cut / 100 * W, img = k => { const f = (P.anim || []).find(a => jours[k] && a.includes(jours[k].replace(/-/g, ''))); return k >= der ? (hd && P.carte_zoom) || P.carte_hd || P.carte || f : f; };
    useEffect(() => { if (gl || ep || z < 1.5 || hd || !P.carte_zoom) return; let fini = false; const im = new Image(); im.onload = () => { if (!fini) setHd(true); }; im.src = url(P.carte_zoom); return () => { fini = true; }; }, [gl, ep, z > 1.5, hd, id]);   // haute définition seulement à la demande
    const st = `left:${vue.l.toFixed(1)}px;top:${vue.t.toFixed(1)}px;width:${S.toFixed(1)}px;height:${S.toFixed(1)}px`, im = (f, s = '') => f && !casse[f] ? html`<img src=${url(f)} alt="" draggable="false" style=${st + s} onError=${() => setCasse(o => ({ ...o, [f]: 1 }))}/>` : null,
      fond = ep ? P.ep && (P.ep.carte_hd || P.ep.carte) : img(gl || cmp ? der : kj), manque = !pretG && (!fond || (casse[fond] && glOk === false)) || (ep && !P.ep);
    const px = e => [vue.l + e.x / 100 * S, vue.t + e.y / 100 * S], f = ordi ? 12 : 10.5, sel = mer && (P.mers || []).find(m => m.id === mer);
    const hors = (a, b) => mq && Math.hypot(a - rx, b - ry) > Rr * .97;   // pas de nom là où la carte ronde est effacée
    const labs = W ? place([...(cmp ? [{ b: [cx - 22, Hh / 2 - 22, cx + 22, Hh / 2 + 22] }] : []), ...(noms ? (P.etiq || []).map(e => { const [a, b] = px(e); return { t: e.nom, x: a, y: b, f, p: e.type === 'pole' ? 3 : 2 }; }) : []),
      ...(P.mers || []).filter(m => ok(m.x) && ok(m.y) && (noms || m.id === mer)).map(m => { const [a, b] = px(m); return { m, t: m.nom, tc: court(m.nom), x: a, y: b + (m.id === mer ? 27 : 0), f, p: m.id === mer ? 9 : 1 }; })], W, Hh).filter(l => !hors(l.x, l.y)) : [];
    const aria = ep ? `Carte de l’épaisseur de la glace ${POLE[id].autour}, ${P.ep ? deA(P.ep.debut, P.ep.fin) : ''}` : `Carte de la glace de mer ${POLE[id].autour}, ${cmp ? `${dL(jours[k0])} à gauche, ${dL(jours[der])} à droite` : `le ${dL(jours[Math.min(kj, der)] || P.carte_date)}`}${bord && P.bord ? ', avec le bord habituel en trait jaune' : ''}`;
    const bt = (lab, i, f, x = {}) => html`<button type="button" class="bqx-bt" aria-label=${lab} title=${lab} onClick=${f} ...${x}>${i}</button>`;
    return html`<div class="bqx-atlas"><div class="bqx-seg bqx-modes" role="group" aria-label="Ce que montre la carte">${['Étendue', 'Épaisseur', 'Comparer'].map((t, i) => html`<button type="button" aria-pressed=${mode === i} onClick=${() => setMode(i)}>${t}</button>`)}</div>
      ${full && html`<${Tete} P=${P} id=${id} mode=${mode} jours=${jours} debut=${k0} H=${H}/>`}
      <div class="bqx-place"><div ref=${disc} class=${`bqx-disc${z > 1 ? ' bqx-z' : ''}${cmp ? ' bqx-cmp' : ''}`} role="group" aria-label=${aria}>
          ${W > 0 && !manque && html`<div class="bqx-fond" style=${mq.slice(1)}>${!pretG && (cmp ? html`${im(img(der), `;clip-path:inset(0 0 0 ${borne((cx - vue.l) / S * 100, 0, 100)}%)`)}${im(img(k0), `;clip-path:inset(0 ${borne(100 - (cx - vue.l) / S * 100, 0, 100)}% 0 0)`)}` : im(ep ? P.ep.carte_hd || P.ep.carte : img(gl ? der : kj)))}
            ${gl && html`<${CarteGlace} key=${id} P=${P} url=${url} H=${H} vue=${vue} Wc=${W} Hc=${Hh} zoomZ=${z > 1.5} ep=${ep} coupe=${cmp ? cx : -1} kL=${k0} fondu=${fondu} onPret=${setGlOk}/>`}
            ${!ep && bord && P.bord && html`<svg fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cmp && html`<defs><clipPath id="bqx-cg"><rect x="0" y="0" width=${Math.max(0, cx)} height=${Hh}/></clipPath><clipPath id="bqx-cd"><rect x=${cx} y="0" width=${Math.max(0, W - cx)} height=${Hh}/></clipPath></defs>`}
              ${(cmp ? [['url(#bqx-cg)', Trait(bordD(P, k0))], ['url(#bqx-cd)', Trait(bordD(P, der))]] : [[undefined, html`<${BordJ} P=${P} H=${H}/>`]]).map(([c, t], i) => html`<g key=${(cmp ? 'c' : 'j') + i} clip-path=${c}><g transform=${`translate(${vue.l.toFixed(2)} ${vue.t.toFixed(2)}) scale(${S.toFixed(3)})`}>${t}</g></g>`)}</svg>`}</div>`}
          ${manque && html`<div class="bqx-vide">${ep ? 'Carte d’épaisseur indisponible pour le moment.' : 'Carte du jour indisponible : l’image de la glace n’a pas pu être lue au dernier calcul.'}</div>`}
          ${sel && !manque && html`<span class="bqx-ici" style=${`left:${px(sel)[0].toFixed(1)}px;top:${px(sel)[1].toFixed(1)}px`}></span>`}
          ${!manque && labs.map(l => l.m ? html`<button type="button" key=${l.m.id} class="bqx-nom bqx-mer" style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${() => setMer(l.m)}>${l.t}</button>` : html`<span key=${l.t} class="bqx-nom" style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}>${l.t}</span>`)}
          ${cmp && !manque && n > 1 && html`<span class="bqx-dt" style="left:10px">${dC(jours[k0])}</span><span class="bqx-dt" style="right:10px">${dC(jours[der])}</span>
            <input type="range" min="2" max="98" value=${cut} aria-label="Déplacer la séparation entre les deux dates" aria-valuetext=${`${Math.round(cut)} %`} onInput=${e => setCut(+e.target.value)}/><div class="bqx-sep" style=${`left:${cut}%`}><i>${I_GD}</i></div>`}</div>
        <div class="bqx-outils"><button type="button" class="bqx-bt bqx-nm" aria-pressed=${noms} aria-label=${noms ? 'Masquer les noms' : 'Afficher les noms'} title="Noms" onClick=${() => setNoms(!noms)}>Noms</button>
          ${z > 1 && html`<button type="button" class="bqx-bt bqx-rec" onClick=${() => { G.current.auto = null; ajuste(1); }}>${fr(z.toFixed(1))}× · Recentrer</button>`}
          <div class="bqx-zoom">${bt('Zoom avant', I_PLUS, () => ajuste(z + .5), { disabled: z >= 6 })}${bt('Zoom arrière', I_MOINS, () => ajuste(z - .5), { disabled: z <= 1 })}${bt(full ? 'Quitter le plein écran' : 'Plein écran', full ? I_FERME : I_PLEIN, () => setFull(!full), { ref: bF, 'aria-pressed': full })}</div></div></div>
      <div class="bqx-leg">${ep ? P.ep && P.ep.classes && html`<span>Épaisseur, en mètres</span><span class="bqx-ep"><span>${P.ep.couleurs.map(c => html`<b style=${`background:${c}`}></b>`)}</span><span aria-hidden="true">${P.ep.classes.map((v, i) => html`<em>${fr(v)}${i === P.ep.classes.length - 1 ? '+' : ''}</em>`)}</span></span>`
        : html`<span><i class="bqx-gl"></i>Glace 15 à 100${NB}%</span>${P.bord ? html`<button type="button" class="bqx-bt" aria-pressed=${bord} title=${`${bord ? 'Masquer' : 'Afficher'} le bord médian de la glace à cette date, 1981-2010`} onClick=${() => setBord(!bord)}><i style=${`background:${bord ? '#ffc85a' : '#56677c'}`}></i>Bord habituel${bord ? ' ✓' : ''}</button>` : html`<span>Bord habituel indisponible</span>`}`}</div>
      ${ep ? html`<div class="bqx-temps">${P.ep ? `AWI · CS2SMOS · ${deA(P.ep.debut, P.ep.fin)}` : ''}</div>` : cmp ? (n > 1 ? html`<div class="bqx-temps">Comparer le <select aria-label="Premier jour à comparer" value=${k0} onChange=${e => setDebut(+e.target.value)}>${jours.slice(0, -1).map((d, i) => html`<option value=${i} selected=${i === k0}>${dC(d)}</option>`)}</select> au ${dC(jours[der])}</div>` : html`<div class="bqx-temps">Un seul jour de carte disponible</div>`)
        : html`<${Lecteur} H=${H} jours=${jours} pret=${pretG || (glOk === false && (P.anim || []).length > 1) || (!gl && (P.anim || []).length > 1)}/>`}</div>`;
  }

  // ---------- fenêtre (<dialog> du navigateur : Échap, retour du focus) ----------
  function Fenetre({ nom, large, ferme, children }) { const r = useRef(null), f = useRef(ferme); f.current = ferme;
    useEffect(() => { const d = r.current, a = document.activeElement; if (d.showModal) d.showModal(); else d.setAttribute('open', ''); return () => { if (d.open && d.close) d.close(); if (a && a.isConnected && a.focus) a.focus({ preventScroll: true }); }; }, []);
    return html`<dialog class=${'bqx bqx-dl' + (large ? ' bqx-large' : '')} ref=${r} aria-label=${nom} onClose=${() => f.current()} onClick=${e => { if (e.target !== r.current) return; const b = r.current.getBoundingClientRect(); if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right) f.current(); }}><button type="button" class="bqx-x" onClick=${() => f.current()}>Fermer ×</button>${children}</dialog>`; }
  const Cases = ({ L }) => html`<div class="bqx-gr">${L.filter(Boolean).map(([t, v, s, c]) => html`<div>${t}<b style=${c ? `color:${c}` : ''}>${v}</b>${s}</div>`)}</div>`;

  // petite courbe (fiche) : séries [{v, pas, d0, c, w, dash, lab}] sur les jours x0..x1 (0..364), lecture au doigt
  function Mini({ series, x0, x1, H = 118, fmt, lab, jour0 = 0 }) {
    const r = useRef(null), W = E.useW(r), [hx, lec] = E.useLecture();
    const pts = series.map(s => ({ ...s, p: (s.v || []).map((v, i) => [(s.d0 || 0) + i * (s.pas || 1), v]).filter(([d, v]) => d >= x0 && d <= x1 && ok(v)) })).filter(s => s.p.length > 1);
    if (!pts.length) return null;
    const all = pts.flatMap(s => s.p.map(q => q[1])), lo0 = Math.min(...all), hi0 = Math.max(...all), m = (hi0 - lo0) * .12 || .1, lo = lo0 - m, hi = hi0 + m;
    const L = 2, R = 40, T = 8, B = 18, Wd = W || 300, X = d => L + (d - x0) / Math.max(1, x1 - x0) * (Wd - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const path = p => p.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const gr = E.ticks(3, lo, hi).filter(v => v > lo && v < hi);
    const hv = hx == null ? null : Math.round(Math.max(x0, Math.min(x1, x0 + (hx - L) / (Wd - L - R) * (x1 - x0))));
    const val = (s, d) => { const k = s.p.reduce((b, q) => Math.abs(q[0] - d) < Math.abs(b[0] - d) ? q : b, s.p[0]); return Math.abs(k[0] - d) <= (s.pas || 1) ? k[1] : null; };
    const mt = []; for (let d = x0; d <= x1; d++) { const jj = (d + jour0) % 365, m_ = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334].indexOf(jj); if (m_ >= 0) mt.push([d, m_]); }
    const mts = mt.length > 6 ? mt.filter((_, i) => i % 2 === 0) : mt;
    return html`<div class="bqx-mini" ref=${r}>${W > 0 && html`<svg width=${Wd} height=${H} viewBox=${`0 0 ${Wd} ${H}`} role="img" aria-label=${lab} ...${lec}>
      ${gr.map(v => html`<line x1=${L} x2=${Wd - R} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${Wd - R + 5} y=${Y(v) + 4} font-size="10.5" fill="#8A93A6">${fmt(v, true)}</text>`)}
      ${mts.map(([d, m_]) => html`<line x1=${X(d)} x2=${X(d)} y1=${H - B} y2=${H - B + 4} stroke="#C9C3B8"/><text x=${X(d) + 3} y=${H - 5} font-size="10.5" fill="#8A93A6">${MOISC[m_]}</text>`)}
      ${pts.map(s => html`<path d=${path(s.p)} fill="none" stroke=${s.c} stroke-width=${s.w || 1.5} stroke-dasharray=${s.dash || ''} stroke-linecap="round" stroke-linejoin="round"/>`)}
      ${(() => { const s = pts[pts.length - 1], q = s.p[s.p.length - 1]; return html`<circle cx=${X(q[0])} cy=${Y(q[1])} r="4" fill=${s.c} stroke="#fff" stroke-width="1.5"/>`; })()}
      ${hv != null && html`<${E.Bulle} x=${X(hv)} W=${Wd} T=${T} H=${H - B} titre=${E.svJour((hv + jour0) % 365)} lignes=${pts.map(s => [s.lab, s.c, val(s, hv)]).filter(l => ok(l[2])).map(l => [l[0], l[1], fmt(l[2])])}/>`}
    </svg>`}<div class="bqx-cle">${pts.map(s => html`<span><i style=${`background:${s.c}`}></i>${s.lab}</span>`)}</div></div>`;
  }


  // détail d'une mer
  function FicheMer({ m, P, id, an, url, montre }) {
    const c = m.courbe || {}, rg = m.rang, pas = c.pas || 2, vide = ok(m.v) && m.v < .0005;
    const sr = [{ v: c.an1, pas, lab: String(an - 1), c: '#7B3FA0', w: 1.3 }, { v: c.clim, pas, lab: 'moyenne 1981–2010', c: '#74889d', w: 1.6, dash: '5 4' }, { v: c.y, pas, lab: String(an), c: BLEU, w: 2.8 }];
    return html`<h2>${m.nom}</h2><p>Le ${dM(P.date)}, ${!ok(m.v) ? 'la mesure de cette région est indisponible.' : vide ? html`<b>aucune glace</b> dans cette région${ok(m.n) ? `, contre ${kmM(m.n)} en moyenne à cette date` : ''}.` : html`la glace s’étend sur <b>${kmM(m.v)}</b>${ok(m.n) ? `, contre ${kmM(m.n)} en moyenne à cette date` : ''}.`}</p>
      ${ok(m.x) && ok(m.y) && (P.carte_hd || P.carte) && html`<div class="bqx-zone"><img alt="" src=${url(P.carte_hd || P.carte)} style=${`width:200%;left:${borne(50 - m.x * 2, -100, 0)}%;top:0;transform:translateY(${(-borne(m.y / 100 * 2 - .37, 0, 2 - 1 / 1.35) / 2 * 100).toFixed(2)}%)`}/><span class="bqx-ici" style=${`left:${(borne(50 - m.x * 2, -100, 0) + m.x * 2).toFixed(2)}%;top:${((m.y / 100 * 2 - borne(m.y / 100 * 2 - .37, 0, 2 - 1 / 1.35)) * 135).toFixed(2)}%`}></span></div>`}
      <${Cases} L=${[['Écart à la moyenne', ok(m.a) ? `${sg(m.a)}${kmM(m.a)}` : '—', ok(m.pct) ? pc(m.pct) : 'peu de glace d’habitude à cette date', ok(m.a) ? (m.a < 0 ? ROUGE : BLEU) : ''], ['Depuis la veille', ok(m.d) ? `${sg(m.d)}${km(m.d)}` : '—', 'moyenne sur 5 jours'],
        ['Rang pour la date', rg ? `${ord(rg[0])} plus faible` : m.plein ? 'Gelée' : '—', rg ? `sur ${rg[1]} ans${m.rec && rg[0] > 1 ? `, record en ${m.rec.an}` : ''}` : m.plein ? 'entièrement, comme presque chaque année à cette date' : 'pas de classement à cette date']]}/>
      ${c.y && html`<h3>L’année ${an}</h3><${Mini} series=${sr} x0=${0} x1=${364} fmt=${(v, ax) => ax ? (v >= .1 ? M2(v, 1) + ' M' : v <= 0 ? '0' : ent(v * 1e3) + ' 000') : kmM(v)} lab=${`Étendue de la glace, ${m.nom}, en ${an}, comparée à ${an - 1} et à la moyenne 1981-2010`}/>`}
      <button type="button" class="bqx-plein" onClick=${montre}>Voir sur la carte ↑</button><p class="bqx-note" style="margin:10px 0 0">Région « ${m.nom} » du NSIDC.</p>`; }

  // ---------- au fil de l'année : année en cours, moyenne, année choisie ; Année ou 30 jours ; lecture au doigt, au survol et aux flèches ----------
  function Annee({ P, id, an, jours, aller }) {
    const c = P.courbe, [vu, setVu] = useState(0), ys = Object.keys(c.ans || {}).sort((a, b) => b - a), jeune = (c.y || []).length < 45;
    const [yr, setYr] = useState(jeune && ys.includes(String(an - 1)) ? String(an - 1) : ''), [lu, setLu] = useState(null), [plein, setPlein] = useState(false), [comp, setComp] = useState(null);   // début d'année : la courbe est presque vide, on montre aussi l'année d'avant
    const J30 = jours.length > 1 ? jours : [], court = vu === 1, X0 = court ? J30.map(d => [d, j365(d)]) : Array.from({ length: 365 }, (_, j) => [null, j]), N = X0.length - 1, prec = c.pas || 2;
    const cette = X0.map(([d, j]) => d ? (valJ(P, d) || {}).v : c.y[j]), moy = X0.map(([d, j]) => d ? (valJ(P, d) || {}).n ?? c.clim[j] : c.clim[j]), 
      // 30 jours à cheval sur deux années : l'année choisie est celle de la fin, décembre est pris l'année d'avant (sinon la courbe saute au 1er janvier)
      aF = court ? +J30[N].slice(0, 4) : 0, cheval = court && +J30[0].slice(0, 4) < aF, autre = yr && c.ans[yr] ? X0.map(([d, j]) => (c.ans[d ? +yr - (aF - +d.slice(0, 4)) : yr] || [])[Math.floor(j / prec)]) : null;
    const SR = [[court ? 'Étendue' : String(an), BLEU, cette], ['Moyenne', '#74889d', moy], autre && [cheval ? `${yr - 1}–${String(yr).slice(2)}` : yr, ORANGE, autre]].filter(Boolean), vals = SR.flatMap(s => s[2]).filter(ok);
    if (!vals.length) return html`<div class="bqx-na">Courbe indisponible au dernier calcul.</div>`;
    const lo = Math.floor(Math.min(...vals)), hi = Math.max(lo + 1, Math.ceil(Math.max(...vals))), X = i => 32 + i / Math.max(1, N) * 360, Y = v => 14 + (hi - v) / (hi - lo) * 160, der = (() => { let k = N; while (k > 0 && !ok(cette[k])) k--; return k; })(), i = lu == null ? der : borne(lu, 0, N);
    const tr = (a, st) => { let d = '', up = false; a.forEach((v, k) => { if (!ok(v)) { up = false; return; } if (st && k % st && k !== N) return; d += (up ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1); up = true; }); return d; };
    const pointe = e => { const r = e.currentTarget.getBoundingClientRect(); setLu(borne(Math.round(((e.clientX - r.left) / r.width * 406 - 32) / 360 * N), 0, N)); };
    const mois = court ? [0, .25, .5, .75, 1].map(t => [X(Math.round(t * N)), dC(J30[Math.round(t * N)])]) : [0, 3, 6, 9, 11].map(m => [X(D0[m] + (m ? 15 : 8)), ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'][m]]);
    const quand = court ? dC(J30[i]) : duJour(i), choisir = k => { setVu(k); setLu(null); }, cmp = comp || [c.rec_an, an - 1].filter((y, k, a) => y && ys.includes(String(y)) && a.indexOf(y) === k);
    return html`<div class="bqx-ligne"><div class="bqx-seg" role="group" aria-label="Période">${['Année', '30 jours'].map((t, k) => html`<button type="button" aria-pressed=${vu === k} disabled=${k === 1 && !J30.length} onClick=${() => choisir(k)}>${t}</button>`)}</div><select aria-label="Comparer avec une année" value=${yr} onChange=${e => setYr(e.target.value)}><option value="">+ Une année</option>${ys.map(y => html`<option value=${y} selected=${y === yr}>${y}</option>`)}</select></div>
      <div class="bqx-graph"><svg viewBox="0 0 406 205" tabindex="0" role="slider" aria-label=${`Étendue ${POLE[id].autour}, en millions de km². Flèches pour changer de jour`} aria-valuemin="0" aria-valuemax=${N} aria-valuenow=${i} aria-valuetext=${`${quand} : ${SR.map(s => `${s[0]} ${M2(s[2][i])}`).join(', ')}`} fill="#597089" font-size="12" onPointerDown=${pointe} onPointerMove=${e => { if (e.pointerType === 'mouse' || e.buttons) pointe(e); }} onPointerLeave=${e => { if (e.pointerType === 'mouse') setLu(null); }} onKeyDown=${e => { const p = { ArrowLeft: -1, ArrowRight: 1, PageDown: -30, PageUp: 30 }[e.key]; if (p) { e.preventDefault(); setLu(borne(i + p, 0, N)); } }}>
          ${[0, .25, .5, .75, 1].map(t => html`<path d=${`M32 ${14 + t * 160}h360`} stroke="#e4ebf3"/><text x="0" y=${18 + t * 160}>${fr((hi - (hi - lo) * t).toFixed(1))}</text>`)}${mois.map(([x, t]) => html`<text text-anchor="middle" x=${borne(x, 20, 388)} y="199">${t}</text>`)}
          ${SR.slice().reverse().map(s => html`<path d=${tr(s[2], s[1] === ORANGE ? prec : 0)} stroke=${s[1]} fill="none" stroke-width=${s[1] === BLEU ? 3.6 : 2} stroke-dasharray=${s[0] === 'Moyenne' ? '6 4' : undefined} stroke-linejoin="round" stroke-linecap=${s[0] === 'Moyenne' ? undefined : 'round'}/>`)}
          <path stroke="#12447a55" d=${`M${X(i)} 12v164`}/>${ok(cette[i]) && html`<circle cx=${X(i)} cy=${Y(cette[i])} r="5" stroke="#fff" fill=${BLEU}/>`}</svg></div>
      <div class="bqx-lu"><b>${quand}</b>${SR.map(s => html` · <span style=${`color:${s[1]}`}>${s[0]} <b>${M2(s[2][i])}</b></span>`)}</div>
      <button type="button" class="bqx-lien" onClick=${() => setPlein(true)}>Toutes les années depuis ${ys.length ? ys[ys.length - 1] : 1979} ↗</button>
      ${plein && html`<${SvPlein} titre=${`${POLE[id].nom} : l’étendue jour par jour`} close=${() => setPlein(false)}><p class="oc-mu sv-pls">En millions de km², une ligne par année. En pointillés, la moyenne 1981-2010 et le record bas de chaque jour. Crédit : Sea Ice Index, NSIDC.</p><${SvCourbe} c=${c} an=${an} fmt=${(x, ax) => ax ? fr(+(+x).toFixed(1)) : Mk(x)} unite="Étendue de la glace" mob=${E.useMob()} big=${true} comp=${cmp} setComp=${setComp} noms=${c.rec_an ? { [c.rec_an]: 'record bas' } : {}}/></${SvPlein}>`}`;
  }

  // ---------- extrêmes annuels : une barre par année, au doigt, à la souris ou aux flèches ----------
  function Extremes({ P, id }) {
    const ex = P.extremes || {}, [k, setK] = useState('min'), X = ex[k], A = X && X.ans || [], [sel, setSel] = useState(null), t = k === 'min' ? 'minimum' : 'maximum';
    if (!ex.min && !ex.max) return html`<div class="bqx-na">Extrêmes annuels indisponibles au dernier calcul.</div>`;
    const i = sel == null ? A.length - 1 : borne(sel, 0, A.length - 1), mx = Math.max(...A.map(a => a[1])), a = A[i], de = X && X.dernier, prov = a && de && de.an === a[0] && de.prov, m = A.find(q => q[0] === 2000) ? 2000 : A.length ? A[A.length >> 1][0] : '';
    const pointe = e => { const r = e.currentTarget.getBoundingClientRect(); setSel(borne(Math.floor((e.clientX - r.left) / r.width * A.length), 0, A.length - 1)); };
    return html`<div class="bqx-seg" role="group" aria-label="Minimum ou maximum">${[['min', 'Minimum'], ['max', 'Maximum']].map(([q, l]) => html`<button type="button" aria-pressed=${k === q} onClick=${() => { setK(q); setSel(null); }}>${l}</button>`)}</div>
      ${!a ? html`<div class="bqx-na" style="margin-top:14px">Série indisponible au dernier calcul.</div>` : html`<div class="bqx-barres" tabindex="0" role="slider" aria-label=${`${t} de chaque année. Flèches pour changer d’année`} aria-valuemin=${A[0][0]} aria-valuemax=${A[A.length - 1][0]} aria-valuenow=${a[0]} aria-valuetext=${`${a[0]} : ${M2(a[1])} millions de km²`} onPointerDown=${pointe} onPointerMove=${e => { if (e.pointerType === 'mouse' || e.buttons) pointe(e); }} onKeyDown=${e => { const p = { ArrowLeft: -1, ArrowRight: 1, Home: -999, End: 999 }[e.key]; if (p) { e.preventDefault(); setSel(borne(i + p, 0, A.length - 1)); } }}>${A.map((q, j) => html`<i class=${j === i ? 'bqx-on' : X.bas && q[0] === X.bas.an ? 'bqx-rc' : ''} style=${`height:${(100 * q[1] / mx).toFixed(1)}%`}></i>`)}</div>
      <div class="bqx-ligne bqx-note"><span>${A[0][0]}</span><span>${m}</span><span>${A[A.length - 1][0]}</span></div>
      <div class="bqx-lu">${a[2] ? dC(`${a[0]}-${a[2]}`) + ' ' : ''}${a[0]} · <b>${M2(a[1])} ${mil(a[1])} de km²</b>${prov ? ' · provisoire, la période n’est pas finie' : ''}</div>
      <p class="bqx-note" style="margin-top:14px">${X.bas ? `Le plus faible ${t} de la série ${X.bas.an === A[A.length - 1][0] ? 'est celui de' : 'a été mesuré en'} ${X.bas.an}, avec ${M2(X.bas.v)} ${mil(X.bas.v)} de km².` : ''}${de && ok(de.normale) ? ` Moyenne 1981–2010 : ${M2(de.normale)}.` : ''}</p>`}`; }

  // ---------- épaisseur et volume saison par saison ----------
  function Saisons({ P, id }) {
    const e = P.ep, [k, setK] = useState('moy'), m = k === 'moy' ? 1 : 2, libs = Object.keys(e.series || {}).sort(), W = 680, H = 290, g = 40, X = j => g + j / 182 * (W - g - 12), tous = libs.flatMap(l => e.series[l].map(q => q[m])).filter(ok);
    if (!tous.length) return html`<h2>Saison par saison</h2><div class="bqx-na">Séries indisponibles au dernier calcul.</div>`;
    const p4 = m === 1 ? 4 : 1, lo = Math.max(0, Math.floor(Math.min(...tous) * p4) / p4), hi = Math.ceil(Math.max(...tous) * p4) / p4, Y = v => 12 + (1 - (v - lo) / Math.max(1e-6, hi - lo)) * (H - 40), pas = m === 1 ? (hi - lo > 2 ? .5 : .25) : (hi - lo > 12 ? 4 : 2), yt = []; for (let v = lo; v <= hi + 1e-9; v += pas) yt.push(v);
    const tr = l => e.series[l].map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[m]).toFixed(1)}`).join(''), ec = (v, r) => ok(v) && ok(r) ? `${sg(+(v - r).toFixed(2))}${M2(Math.abs(v - r))}${NB}m` : '—', r = e.rang;
    return html`<h2>Saison par saison</h2><p class="bqx-note">Mesurée par satellite ${id === 'N' ? 'd’octobre à avril' : 'd’avril à octobre'} : la fonte fausse la mesure le reste de l’année. Semaine du ${dL(e.debut)} au ${dL(e.fin)}${e.hors ? ', dernière de la saison' : ''}.</p>
      <div class="bqx-seg" role="group" aria-label="Épaisseur ou volume" style="margin-bottom:10px">${[['moy', 'Épaisseur'], ['vol', 'Volume']].map(([q, t]) => html`<button type="button" aria-pressed=${k === q} onClick=${() => setK(q)}>${t}</button>`)}</div>
      <svg class="bqx-svg" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${m === 1 ? 'Épaisseur moyenne, en mètres' : 'Volume de glace, en milliers de km³'}, saison par saison depuis ${libs[0].slice(0, 4)}`}>${yt.map(v => html`<line x1=${g} x2=${W - 12} y1=${Y(v)} y2=${Y(v)} stroke="#e4ebf3"/><text x=${g - 7} y=${Y(v) + 4} text-anchor="end">${fr(m === 1 ? v.toFixed(2) : String(v))}</text>`)}
        ${Array.from({ length: 7 }, (_, i) => html`<text x=${X(i ? Math.min(176, 17 + (i - 1) * 30.4 + 15) : 6)} y=${H - 8} text-anchor="middle">${MOISC[(e.deb_mois - 1 + i) % 12]}</text>`)}
        ${libs.filter(l => l !== e.saison && l !== e.prec).map(l => html`<path d=${tr(l)} fill="none" stroke="#bccadb" stroke-width="1.3"/>`)}${e.series[e.prec] && html`<path d=${tr(e.prec)} fill="none" stroke=${ORANGE} stroke-width="2"/>`}${e.series[e.saison] && html`<path d=${tr(e.saison)} fill="none" stroke=${BLEU} stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`}</svg>
      <div class="bqx-cle"><span><i style=${`background:${BLEU}`}></i>saison ${e.saison}</span>${e.series[e.prec] && html`<span><i style=${`background:${ORANGE}`}></i>saison ${e.prec}</span>`}<span><i style="background:#bccadb"></i>saisons depuis ${libs[0].slice(0, 4)}, un point par mois</span><span>${m === 1 ? 'en mètres' : 'en milliers de km³'}</span></div>
      <${Cases} L=${[['Épaisseur moyenne', ok(e.moy) ? `${M2(e.moy)}${NB}m` : '—', 'moyenne sur 7 jours'], ['Volume', ok(e.vol) ? km3(e.vol) : '—', 'épaisseur × surface couverte'], ok(e.ref_moy) && ['Écart à 2010–2019', ec(e.moy, e.ref_moy), `moyenne à la même date : ${M2(e.ref_moy)}${NB}m`], ok(e.ref_vol) && ok(e.vol) && ['Volume 2010–2019', km3(e.ref_vol), 'moyenne à la même date'], ok(e.prec_moy) && [`Comparé à ${e.prec}`, ec(e.moy, e.prec_moy), `${M2(e.prec_moy)}${NB}m à la même date`],
        r && ['Rang à cette date', r[0] <= r[1] / 2 ? `${ord(r[0])} plus mince` : `${ord(r[1] - r[0] + 1)} plus épaisse`, `sur ${r[1]} saisons mesurées`]]}/><p class="bqx-note" style="margin:0">Calcul Embellie sur CS2SMOS (Alfred-Wegener-Institut, données de l’ESA).</p>`; }

  // ---------- tous les chiffres du jour ----------
  function Details({ P, id, J }) {
    const r = P.rang || [], ex = P.extremes || {}, o = P.osisaf, dm = dM(P.date), T = J.total, PS = J.poles || {};
    const Xt = (k, t) => { const e = ex[k] && ex[k].dernier; return e && [`Dernier ${t}${e.prov ? ' (provisoire)' : ''}`, Mk(e.v), `${dL(e.date)}${e.rang ? `, ${ord(e.rang[0], false)} plus faible sur ${e.rang[1]}` : ''}`]; };
    const lg = (nom, q) => q ? html`<tr><td>${nom}</td><td>${M2(q.v)}</td><td>${M2(q.normale)}</td><td style=${ok(q.a) ? `color:${q.a < 0 ? ROUGE : BLEU}` : ''}>${ok(q.a) ? `${sg(q.a)}${M2(Math.abs(q.a))}` : '—'} (${pc(q.pct)})</td><td>${q.rang ? `${ord(q.rang[0])} / ${q.rang[1]}` : '—'}</td></tr>` : html`<tr><td>${nom}</td><td colspan="4">indisponible</td></tr>`;
    return html`<h2>${POLE[id].nom}, le ${dm}</h2>
      <${Cases} L=${[['Étendue', Mk(P.v), 'moyenne sur 5 jours'], ['Écart à la moyenne', ok(P.a) ? `${sg(P.a)}${kmM(P.a)}` : '—', `${pc(P.pct)}, moyenne ${M2(P.normale)}`, ok(P.a) ? (P.a < 0 ? ROUGE : BLEU) : ''], ['En un jour', ok(P.d) ? `${sg(P.d)}${km(P.d)}` : '—', 'étendue, pas seulement la fonte'], r[0] && ['Rang pour la date', `${ord(r[0])} plus faible`, `sur ${r[1]} ans de mesures`],
        P.record && ok(P.record.v) && [r[0] === 1 ? 'Ancien record bas' : 'Record bas pour la date', Mk(P.record.v), r[0] === 1 ? `en ${P.record.an}, battu cette année` : `en ${P.record.an}`], ok(P.an1) && ['Un an plus tôt', Mk(P.an1), `le ${dm} ${+P.date.slice(0, 4) - 1}`], Xt('max', 'maximum'), Xt('min', 'minimum')]}/>
      <h3>Les deux pôles, en millions de km²</h3><table><thead><tr><th></th><th>Étendue</th><th>Moyenne</th><th>Écart</th><th>Rang bas</th></tr></thead><tbody>${lg('Arctique', PS.N)}${lg('Antarctique', PS.S)}${T ? lg('Ensemble', T) : html`<tr><td>Ensemble</td><td colspan="4">indisponible : il faut les deux pôles au même jour</td></tr>`}</tbody></table>
      <h3>Second avis : OSI SAF (EUMETSAT)</h3><p style="margin:0">${o && ok(o.v) ? `${Mk(o.v)} le ${dL(o.date)}${o.rapide ? ', valeur provisoire' : ''}. Le même jour, sans moyenne sur 5 jours, le NSIDC donne ${Mk(o.nsidc)}.` : 'Données indisponibles au dernier calcul. Les chiffres de la page viennent du NSIDC.'}</p>`; }

  // Comprendre : questions pour toute la francophonie (rien de propre à un pays). [question, réponse(s), dans la liste courte ?]
  const comprendre = (id, P, J) => { const m = +(P && P.date ? P.date.slice(5, 7) : 1), gel = id === 'N' ? (m >= 9 || m <= 2) : (m >= 3 && m <= 8), mois = MOIS[m - 1];
    return [['Que mesure l’étendue ?', ['La surface des zones de mer où la glace couvre au moins 15 % de l’eau. Des satellites à micro-ondes « voient » la glace à travers les nuages et la nuit polaire, par cases de 25 km de côté.', 'La valeur affichée est la moyenne des cinq derniers jours, comme sur les graphiques du NSIDC, qui la publie avec un jour de décalage. L’évolution d’un jour à l’autre compte la glace qui fond ou se forme, mais aussi celle que le vent et les courants rassemblent ou dispersent.'], 1],
      ['Que représente le trait jaune ?', ['Le bord médian de la glace à cette date entre 1981 et 2010 : une année sur deux, la glace allait au-delà. Les écarts chiffrés utilisent, eux, la moyenne de l’étendue du même jour sur la même période, la référence du NSIDC.'], 1],
      [`Pourquoi la glace ${gel ? 'grandit' : 'recule'} en ${mois} ?`, [(id === 'N' ? (gel ? 'C’est la saison froide en Arctique : la mer perd sa chaleur et la glace gagne du terrain jusqu’au maximum de l’année, en général en mars.' : 'C’est la saison chaude en Arctique : la glace recule jusqu’au minimum de l’année, en général en septembre, puis regèle.')
        : (gel ? 'C’est la saison froide autour de l’Antarctique : la glace grandit jusqu’au maximum de l’année, en général en septembre.' : 'C’est la saison chaude autour de l’Antarctique : la glace recule jusqu’au minimum de l’année, en général en février, puis regagne du terrain.')) + ' Les saisons sont inversées entre les deux pôles : quand la banquise progresse au nord, elle recule d’habitude au sud.'], 1],
      ['Pourquoi deux dates de mesure ?', [`L’épaisseur est une moyenne sur sept jours, mesurée seulement pendant la saison froide : d’octobre à avril en Arctique, d’avril à octobre en Antarctique. Hors saison, la page montre la dernière semaine disponible. Sa référence est 2010–2019. L’étendue, elle, est suivie toute l’année.`], 1],
      ['Qu’est-ce que la banquise ?', ['C’est l’eau de mer gelée qui flotte sur les océans polaires, épaisse de quelques dizaines de centimètres à quelques mètres. À ne pas confondre avec les calottes et les glaciers, posés sur la terre ferme (Groenland, continent antarctique), ni avec les icebergs qui s’en détachent.']],
      ['Comment sont datés le maximum et le minimum ?', ['Sur la même moyenne de cinq jours, dans une période fixe : en Arctique, le maximum entre février et avril et le minimum entre août et octobre ; autour de l’Antarctique, le minimum entre mi-janvier et mars et le maximum entre mi-août et octobre. Tant que la période n’est pas finie, la valeur est dite provisoire.']],
      ['Arctique et Antarctique : pourquoi c’est différent ?', ['L’Arctique est un océan presque fermé, entouré de terres : sa glace peut durer plusieurs années et s’épaissir. Autour de l’Antarctique, un continent entouré d’océan, la glace est libre de s’étaler vers le large et fond presque entièrement chaque été. Les deux pôles ne réagissent donc pas de la même façon d’une année à l’autre.']],
      ['La fonte de la banquise fait-elle monter la mer ?', ['Presque pas : la banquise flotte déjà, comme un glaçon dans un verre. Elle compte pourtant beaucoup pour le climat : la glace blanche renvoie la lumière du soleil, alors que l’océan sombre l’absorbe et se réchauffe davantage.']],
      ['Sources et méthode', [J.sources, J.ep_sources, 'Étendue affichée : moyenne sur cinq jours. Second avis : l’OSI SAF (EUMETSAT) part de mesures satellites proches mais les traite autrement (capteurs, corrections, masque des côtes). Les deux valeurs comparées sont celles du jour même, sans moyenne ; elles peuvent différer de plusieurs centaines de milliers de km², surtout quand la glace fond. La valeur rapide de l’OSI SAF est remplacée par une valeur définitive environ 16 jours plus tard.', 'Courbes des années passées : un point tous les deux jours. Crédit : Sea Ice Index, National Snow and Ice Data Center ; EUMETSAT OSI SAF ; AWI et ESA (CS2SMOS). Cartes et calculs : Embellie.', J.maj && `Dernier calcul : ${paris(Date.parse(J.maj)).d} ${paris(Date.parse(J.maj)).m} à ${paris(Date.parse(J.maj)).h}${NB}h.`].filter(Boolean), 1]]; };

  // synthèse : un titre factuel et deux phrases, calculés chaque jour
  const synthese = (P, id) => { const s = saison(id, P.date), rec = P.rang && P.rang[0] === 1, haut = P.rang && P.rang[0] === P.rang[1], p = P.pct, e = ok(P.normale) ? P.v - P.normale : P.a;
    const quand = ['en plein hiver', 'au printemps', 'en plein été', 'en automne'][s] + (id === 'S' ? ' austral' : ''), nom = ['Un hiver', 'Un printemps', 'Un été', 'Un automne'][s] + ' ' + (id === 'N' && s === 2 ? 'boréal' : POLE[id].adj);
    return { t: rec ? `Un record bas ${quand}` : haut ? `Un record haut ${quand}` : !ok(p) ? `${POLE[id].nom}, le ${dM(P.date)}` : `${nom} ${p <= -3 ? 'sous la normale' : p >= 3 ? 'au-dessus de la normale' : 'proche de la normale'}`,
      a: !ok(e) ? null : Math.abs(e) < .05 ? ['L’étendue est presque égale à la moyenne 1981–2010.', '', ''] : [e < 0 ? 'Il manque ' : 'Il y a ', Math.abs(e) >= 1 ? Ml(Math.abs(e)) : kmM(e), e < 0 ? ' de banquise par rapport à la moyenne 1981–2010.' : ' de banquise de plus que la moyenne 1981–2010.'], f: ok(e) ? france(e) : '', moins: e < 0 }; };

  return function Banquise() { css();
    const [J, setJ] = useState(null), [err, setErr] = useState(false), [id, setId] = useState('N'), [mode, setMode0] = useState(0), [debut, setDebut] = useState(0), [full, setFull] = useState(false), [tout, setTout] = useState(false), [plus, setPlus] = useState(false), [fen, setFen] = useState(null), [mer, setMer] = useState(null), [cible, setCible] = useState(null), [glP, setGlP] = useState({}), [hh, setHh] = useState(0);
    const charge = () => { setErr(false); E.charge('banquise').then(j => { if (!j || !j.poles) throw new Error('vide'); setJ(j); }).catch(e => { console.warn(e); setErr(true); }); };
    useEffect(() => { const t0 = document.title; document.title = 'Banquise · Embellie'; document.body.classList.add('ocean'); charge(); const g = () => { const t = document.querySelector('header.top'); setHh(t && /sticky|fixed/.test(getComputedStyle(t).position) ? Math.round(t.getBoundingClientRect().height) : 0); }; g(); addEventListener('resize', g); return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', g); }; }, []);
    const PS = (J && J.poles) || {}, P = PS[id] || null, jours = joursDe(P), H = F.useHorloge(jours.length), v = J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('banquise', f) + v, der = Math.max(0, jours.length - 1);
    const setMode = m => { H.stop(); H.pose(der); setMode0(m); if (m === 1) setMer(null); }, choisir = k => { if (k === id) return; H.stop(); setId(k); setMer(null); setTout(false); setDebut(0); };
    useEffect(() => { H.pose(der); }, [id, jours.length]);
    useEffect(() => { if (!full) return; const r = document.documentElement; r.classList.add('bqx-o'); document.body.classList.add('bqx-o'); const f = e => { if (e.key === 'Escape' && !document.querySelector('.bqx-dl[open]')) setFull(false); }; document.addEventListener('keydown', f); return () => { r.classList.remove('bqx-o'); document.body.classList.remove('bqx-o'); document.removeEventListener('keydown', f); }; }, [full]);
    const aller = q => { setFull(false); setTimeout(() => { const e = document.getElementById(q); e && e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }, 30); };
    const poles = html`<div class="bqx-seg" role="group" aria-label="Choisir le pôle">${['N', 'S'].map(k => html`<button type="button" aria-pressed=${k === id} onClick=${() => choisir(k)}>${POLE[k].nom}</button>`)}</div>`;
    if (!P) { const att = !J && !err;
      return html`<main class="bqx" style=${`--h:${hh}px`}><section class="bqx-ciel" id="bqx-carte"><div class="bqx-intro"><small class="bqx-date">${att ? 'Chargement' : 'Données indisponibles'}</small><h1>La banquise</h1>${J && poles}${att ? html`<div class="bqx-num">… <span>millions de km²</span></div>` : html`<p class="bqx-note" role="status">${!J ? 'Les données de la banquise ne se chargent pas pour l’instant.' : `Le NSIDC n’a pas fourni l’étendue de ${POLE[id].le} au dernier calcul.`}</p>`}${err && html`<button type="button" class="bqx-plein" style="margin-top:14px" onClick=${charge}>Réessayer</button>`}</div>
        <div class="bqx-atlas"><div class="bqx-place"><div class="bqx-disc"><div class="bqx-vide">${att ? 'Chargement de la carte…' : 'Carte indisponible : pas de données pour le moment.'}</div></div></div></div></section>
        ${J && html`<div class="bqx-corps"><section class="bqx-box"><h2>Comprendre la banquise</h2>${comprendre(id, P, J).map(([q, t]) => html`<details><summary>${q}</summary>${t.map(x => html`<p>${x}</p>`)}</details>`)}</section></div>`}</main>`; }
    const an = +P.date.slice(0, 4), e = P.ep, Y = synthese(P, id), T = J.total, mers = P.mers || [], ici = `${POLE[id].nom} · ${dM(P.date)}`, k0 = Math.min(debut, Math.max(0, der - 1)), p = { P, id, mode, jours, H, debut: k0 }, ouvreMer = m => { setMer(m.id); setFen({ t: 'mer', m }); };
    const C = comprendre(id, P, J), Q = C.filter(q => plus || q[2]), c = P.courbe, pct = q => ok(q) ? `${Math.abs(Math.round(q))}${NB}% ${q < 0 ? 'sous' : 'au-dessus de'} la normale` : '';
    const vers = m => { setFen(null); setMode(0); setMer(m.id); setTimeout(() => setCible({ x: m.x, y: m.y }), 60); aller('bqx-carte'); };
    return html`<main class="bqx" style=${`--h:${hh}px`}>
      <section class=${'bqx-ciel' + (full ? ' bqx-full' : '')} id="bqx-carte" ...${full ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Carte de la banquise en plein écran' } : {}}>
        <div class="bqx-intro"><${DateJ} ...${p}/><h1>La banquise</h1>${poles}<${Chiffres} ...${p}/></div>
        <button type="button" class="bqx-cta" onClick=${() => aller('bqx-evolution')}>Explorer l’évolution ↓</button>
        <${Atlas} P=${P} id=${id} mode=${mode} setMode=${setMode} H=${H} jours=${jours} url=${url} debut=${k0} setDebut=${setDebut} full=${full} setFull=${setFull} cible=${cible} glOk=${glP[id]} setGlOk=${x => setGlP(o => o[id] === x ? o : { ...o, [id]: x })} mer=${mer} setMer=${ouvreMer}/></section>
      <div class="bqx-corps">
        <section class="bqx-synth"><div><small>${ici}</small><h2>${Y.t}</h2></div><div>${Y.a && html`<p>${Y.a[0]}<b>${Y.a[1]}</b>${Y.a[2]}${Y.f ? ' ' + Y.f : ''}</p>`}<div class="bqx-liens"><button type="button" class="bqx-lien" onClick=${() => aller('bqx-mers')}>${Y.moins ? 'Où manque-t-il le plus de glace ? ↓' : 'Voir mer par mer ↓'}</button><button type="button" class="bqx-lien" onClick=${() => setFen({ t: 'chiffres' })}>Tous les chiffres ↗</button></div></div></section>
        <section class="bqx-box" id="bqx-evolution"><small>${POLE[id].nom} · Étendue en millions de km²</small><h2>Au fil de l’année</h2>${c && c.y && c.clim ? html`<${Annee} key=${id} P=${P} id=${id} an=${an} jours=${jours}/>` : html`<div class="bqx-na">Courbe indisponible au dernier calcul.</div>`}</section>
        <section class="bqx-box"><small>${T || (PS.N && PS.S && PS.N.date === PS.S.date) ? dL(J.date) : 'Dernières mesures'}</small><h2>Les deux pôles</h2><div class="bqx-deux">${['N', 'S'].map(k => { const q = PS[k]; return q ? html`<button type="button" onClick=${() => { choisir(k); setMode(0); aller('bqx-carte'); }}><span class="bqx-rond">${(q.carte || q.carte_hd) && html`<img src=${url(q.carte || q.carte_hd)} alt="" loading="lazy" width="200" height="200"/>`}${q.bord && html`<${Bord} d=${bordD(q)}/>`}</span>${POLE[k].nom} ↗<em>${SAIS[saison(k, q.date)]}${!T && PS.N && PS.S && PS.N.date !== PS.S.date ? ` · ${dC(q.date)}` : ''}</em><b>${Mk(q.v)}</b><em>${pct(q.pct)}</em></button>`
            : html`<button type="button" disabled><span class="bqx-rond"></span>${POLE[k].nom}<em>données indisponibles</em></button>`; })}</div>
          <div class="bqx-lu">${T && ok(T.v) ? html`Au total, <b>${M2(T.v)} ${mil(T.v)} de km²</b> de banquise${ok(T.pct) ? `, soit ${Math.abs(Math.round(T.pct))}${NB}% de ${T.pct < 0 ? 'moins' : 'plus'} que la moyenne 1981–2010` : ''}.` : 'Total mondial indisponible : il faut les deux pôles au même jour.'}</div></section>
        <section class="bqx-box" id="bqx-mers"><small>${ici}</small><h2>Mer par mer</h2>${mers.length ? html`<p class="bqx-note">Écart à la moyenne 1981–2010, à la même date.</p>${mers.slice(0, tout ? 99 : 5).map(m => html`<button type="button" class="bqx-rang" onClick=${() => ouvreMer(m)}><span>${m.nom}</span><i>${ok(m.pct) && html`<em style=${`width:${Math.min(100, Math.abs(m.pct))}%;background:${m.pct > 0 ? '#279c94' : '#f08b65'}`}></em>`}</i>${ok(m.pct) ? html`<b>${pc(m.pct)}</b>` : html`<b class="bqx-pt">${!ok(m.v) ? 'absente' : m.plein ? 'gelée' : 'peu de glace'}</b>`}<span aria-hidden="true">›</span></button>`)}
          ${mers.length > 5 && html`<button type="button" class="bqx-lien" aria-expanded=${tout} onClick=${() => { if (tout) aller('bqx-mers'); setTout(!tout); }}>${tout ? 'Réduire ↑' : `Voir les ${mers.length} régions ↓`}</button>`}` : html`<div class="bqx-na">Détail par mer indisponible : le classeur des régions du NSIDC n’a pas pu être lu au dernier calcul.</div>`}</section>
        <section class="bqx-box bqx-epais"><small>${POLE[id].nom}${e ? ` · ${deA(e.debut, e.fin)}` : ''}</small><h2>Épaisseur et volume</h2>${e ? html`${e.carte && html`<span class="bqx-rond"><img src=${url(e.carte)} alt=${`Carte de l’épaisseur de la glace, ${POLE[id].nom}`} loading="lazy" width="182" height="182"/></span>`}<div class="bqx-ligne"><div>Épaisseur moyenne<strong>${ok(e.moy) ? `${M2(e.moy)}${NB}m` : '—'}</strong></div><div>Volume estimé<strong>${ok(e.vol) ? km3(e.vol) : '—'}</strong></div></div><p class="bqx-note">${e.hors ? 'Hors saison. Dernière semaine disponible. ' : ''}${ok(e.ref_moy) ? `À la même période, la moyenne 2010–2019 était de ${M2(e.ref_moy)}${NB}m.` : ''}</p>
            <div class="bqx-liens"><button type="button" class="bqx-lien" onClick=${() => { setMode(1); aller('bqx-carte'); }}>Voir la carte d’épaisseur ↑</button>${e.series && html`<button type="button" class="bqx-lien" onClick=${() => setFen({ t: 'saisons' })}>Saison par saison ↗</button>`}</div>` : html`<div class="bqx-na">Épaisseur indisponible au dernier calcul (source : CS2SMOS, AWI).</div>`}</section>
        <section class="bqx-box"><small>${POLE[id].nom} · 1979 – ${an}</small><h2>Les extrêmes annuels</h2><${Extremes} key=${id} P=${P} id=${id}/></section>
        <section class="bqx-box"><small>Pour aller plus loin</small><h2>Comprendre la banquise</h2>${Q.map(([q, t]) => html`<details key=${q}><summary>${q}</summary>${t.map(x => html`<p>${x}</p>`)}</details>`)}<div class="bqx-liens"><button type="button" class="bqx-lien" aria-expanded=${plus} onClick=${() => setPlus(!plus)}>${plus ? 'Moins de questions ↑' : 'Plus de questions ↓'}</button><a class="bqx-lien" href="#oceans">Température des océans →</a></div></section>
      </div>
      ${fen && html`<${Fenetre} nom=${fen.t === 'mer' ? fen.m.nom : fen.t === 'saisons' ? 'Épaisseur et volume saison par saison' : 'Tous les chiffres'} large=${fen.t !== 'mer'} ferme=${() => setFen(null)}>${fen.t === 'mer' ? html`<${FicheMer} m=${fen.m} P=${P} id=${id} an=${an} url=${url} montre=${() => vers(fen.m)}/>` : fen.t === 'saisons' ? html`<${Saisons} P=${P} id=${id}/>` : html`<${Details} P=${P} id=${id} J=${J}/>`}<//>`}</main>`;
  };
};
