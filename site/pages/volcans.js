// page « Éruptions volcaniques » (#volcans, adresse /volcans) : maquette « Embellie-Eruptions » (01/01/2027, Raph) : un seul globe interactif, sans animation ni planisphère.
// Données : d/seismes/jour.json « volcans » (outils/seismes.py : Smithsonian Global Volcanism Program, éruptions en cours et rapport hebdomadaire Smithsonian/USGS)
// et, à la demande (fiche, loupe), d/seismes/volcans.json : historique complet depuis 1960 et catalogue de l'Holocène. Sans ce fichier, la page marche (six dernières éruptions, volcans suivis).
// Visuels : img/volcans/terre.webp (globe, Natural Earth via QGIS) et v0 à v8.webp (illustrations générées, jamais présentées comme des photos de l'épisode).
// Style : tout est sous « .vx », ids et classes « vx- » : rien ne touche au reste du site.
(window.EMB_PAGES = window.EMB_PAGES || {}).volcans = E => {
  const { html, useState, useEffect, useRef, NB } = E;
  const CSS = `.vx{color:#122542;font:15px/normal EmDM,Geist,system-ui,sans-serif;letter-spacing:normal;text-align:left}main.vx{background:#fcfaf6;padding:0;max-width:none;margin:0;--edge:max(4vw,calc(50% - 560px))}
.vx,.vx *,.vx ::before,.vx ::after{box-sizing:border-box}
.vx button,.vx a,.vx input,.vx select{font:inherit;color:inherit;cursor:pointer}
.vx button,.vx a{font-weight:bold;background:none;text-decoration:none;padding:0;border:none}
.vx button:active,.vx a:active{opacity:.68}
.vx button{touch-action:manipulation}
.vx h1,.vx h2,.vx p{margin:0}
.vx .vx-flex,.vx .vx-row,.vx #vx-stats{display:flex;align-items:center}
.vx #vx-sky{background:radial-gradient(ellipse at 50% 49%,#18385c 0,#091831 52%,#060f21 85%);color:white;position:relative;overflow:hidden;padding-bottom:24px}
.vx #vx-sky:before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(1px 1px at 38px 44px,#fff9,transparent),radial-gradient(1px 1px at 9px 16px,#dceaff77,transparent);background-size:79px 103px,51px 67px}
.vx .vx-intro{position:relative;padding:20px 12px 0;text-align:center}
.vx small{font-size:10.5px;letter-spacing:1.1px;font-weight:bold}
.vx .vx-intro small,.vx .vx-hero small,.vx .vx-cover small{color:#ffda8b;text-transform:uppercase}
.vx .vx-intro h1{font:italic 700 clamp(26px,8.35vw,41px)/1.2 EmFra,Fraunces,Georgia,serif;letter-spacing:-1px;margin:6px 0 15px}
.vx #vx-stats{display:flex;align-items:center;justify-content:center}
.vx #vx-stats button{flex:1;color:#d7e2f5;font-weight:400;font-size:clamp(11px,3.2vw,14px);border-right:1px solid #ffffff25}
.vx #vx-stats button:last-child{border:none}
.vx #vx-stats b{font-size:26px;display:block;line-height:1.15;margin-bottom:3px;color:#ff765c}
.vx #vx-stats button:nth-child(2) b{color:#ffd37a}
.vx #vx-stats button:last-child b{color:#fff}
.vx #vx-stats [aria-pressed=true]{text-decoration:underline;text-underline-offset:4px}
.vx #vx-map{position:relative;width:min(100%,46svh);margin:2px auto;aspect-ratio:1;touch-action:none}
.vx #vx-earth,.vx #vx-pins{width:100%;height:100%;position:absolute;inset:0}
.vx #vx-earth{filter:drop-shadow(0 0 12px #498be54a);cursor:grab}
.vx #vx-pins{pointer-events:none}
.vx .vx-pin{pointer-events:auto;position:absolute;transform:translate(-50%,-50%);width:32px;height:32px;display:grid;place-items:center;filter:drop-shadow(0 0 5px #fa623b96)}
.vx .vx-pin i{width:15px;height:14px;clip-path:polygon(50% 0,100% 100%,0 100%);background:linear-gradient(#ffdf9a,#ff4a26 80%)}
.vx .vx-pin.vx-ag i{background:#ffd264}
.vx .vx-pin.vx-fr i{background:#c9dcf9}
.vx .vx-pin b{position:absolute;left:63%;top:-2px;border-radius:20px;padding:1px 4px;line-height:13px;font-size:10px;background:#1a2e47;border:1px solid #9faab8}
.vx .vx-pin.vx-hot:before,.vx .vx-pin.vx-sel:before{position:absolute;content:'';width:25px;height:25px;border:1.5px solid white;border-radius:50%;box-shadow:0 0 11px #ff561b}
.vx .vx-pin em{position:absolute;top:29px;font-size:11px;font-style:normal;text-shadow:0 1px 4px black;white-space:nowrap;background:#061329c9;padding:2px 6px;border-radius:6px}
.vx .vx-pin em.vx-west{left:10px}
.vx .vx-pin em.vx-east{right:10px}
.vx .vx-keys{position:absolute;bottom:2%;right:3%;display:grid;gap:4px}
.vx .vx-keys button,.vx #vx-names{border-radius:50%;width:35px;height:35px;background:#101f36ed;border:1px solid #ffffff35;font-size:20px}
.vx #vx-names{position:absolute;bottom:2%;left:3%;font-size:11px;width:auto;padding:0 10px;border-radius:30px}
.vx #vx-modes{display:flex;margin:12px 14px 0;gap:6px;position:relative}
.vx #vx-modes button{height:38px;flex:auto;background:#ffffff09;font-size:13px;border:1px solid #ffffff38;border-radius:26px}
.vx #vx-modes [aria-pressed=true]{background:white;color:#0c1a32}
.vx #vx-modes svg{width:18px;height:18px;vertical-align:middle}
.vx #vx-hint{width:100%;font-size:12px;color:#c5d6ef;font-weight:400;margin:13px 0 6px}
.vx #vx-sky.vx-full{position:fixed;inset:0;z-index:1300;display:flex;flex-direction:column;justify-content:center;align-items:center;overflow:auto}
.vx #vx-sky.vx-full #vx-map{width:min(100%,75vh);margin:0;flex:none}
.vx #vx-sky.vx-full #vx-modes{width:min(90%,430px)}
.vx #vx-sky.vx-full .vx-intro{display:none}
.vx .vx-content{background:#fcfaf6;border-radius:21px 21px 0 0;position:relative;margin-top:-14px;padding:14px 14px 26px}
.vx .vx-photo{position:absolute;inset:0;z-index:-2;container-type:size;overflow:hidden}
.vx .vx-photo i{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:max(104cqw,157cqh);aspect-ratio:1.5;background:center/100% 100%}
.vx .vx-hero,.vx #vx-french button,.vx .vx-cover,.vx .vx-thumb{position:relative;overflow:hidden;isolation:isolate;border-radius:17px;color:white;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;text-align:left;background:#112542}
.vx .vx-hero{padding:18px;width:100%;min-height:218px;gap:7px}
.vx .vx-hero:after,.vx .vx-cover:after,.vx #vx-french button:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,#031327ed,transparent 83%),linear-gradient(90deg,#021634c9,transparent 92%)}
.vx .vx-hero strong,.vx .vx-cover h2{font:italic 700 34px/1.1 EmFra,Fraunces,Georgia,serif;letter-spacing:-.7px}
.vx .vx-hero>span:not(.vx-photo){font-size:14px;max-width:225px;font-weight:400}
.vx .vx-hero b,.vx .vx-primary{background:#ffc85a;padding:10px 15px;border-radius:25px;color:#10243e;font-size:13px;margin-top:5px}
.vx h2{font-size:21px;letter-spacing:-.7px;margin:23px 0 12px}
.vx #vx-french{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.vx #vx-french button{padding:12px;min-height:126px}
.vx #vx-french button:after,.vx .vx-cover:after{background:linear-gradient(0deg,#021428f7,transparent 85%)}
.vx #vx-french b{font-size:16px;letter-spacing:-.4px}
.vx #vx-french button>span:last-child{color:#eef2fc;font-size:12px;margin-top:3px;font-weight:400}
.vx .vx-field{display:flex;align-items:center;border:1px solid #dfe4ed;border-radius:13px;background:white;padding:0 12px;gap:8px}
.vx .vx-field>svg{width:18px;height:18px;flex:none;opacity:.6}
.vx .vx-field input{width:100%;border:0;height:44px;background:transparent;font-size:16px}
.vx .vx-sub{justify-content:space-between;font-size:13px;margin:12px 0;color:#526580}
.vx select{font-weight:bold;background:none;border:none;color:#155acc}
.vx .vx-row{display:flex;align-items:center;gap:10px;width:100%;padding:11px 0;text-align:left;border-top:1px solid #dde4ec;font-size:15px}
.vx .vx-thumb{width:50px;height:48px;flex:none;border-radius:11px}
.vx .vx-grow{flex:1}
.vx .vx-row small{display:block;color:#546781;margin-top:4px;letter-spacing:0;font-size:12px;font-weight:400}
.vx .vx-badge{background:#ffeadf;border-radius:25px;padding:4px 8px;color:#a43417;font-size:11px}
.vx .vx-badge.vx-ag{background:#fff0b8;color:#744211}
.vx .vx-badge.vx-fr{background:#e8eef8;color:#304567}
.vx .vx-link,.vx .vx-box a{font-size:14px;color:#0958d8;padding:12px 0}
.vx .vx-box,.vx .vx-quake{margin-top:20px;padding:17px;background:white;border-radius:18px;border:1px solid #e6e5e0}
.vx .vx-box h2,.vx .vx-pad h2{margin:4px 0 13px}
.vx .vx-box>small{color:#93600d}
.vx .vx-box p,.vx .vx-end,.vx .vx-pad p,.vx .vx-body p{font-size:14px;line-height:1.48;color:#526580;margin:8px 0 14px}
.vx #vx-durations b{font-size:13px}
.vx .vx-quake{display:flex;justify-content:space-between;background:#0d2445;color:white}
.vx details{border-top:1px solid #e8e8ec}
.vx summary{cursor:pointer;padding:12px 0;font-weight:bold;font-size:14px}
.vx .vx-end{text-align:center;font-size:12px;margin:20px 0}
dialog.vx-dl.vx{position:fixed;padding:0;width:min(100%,480px);max-width:100%;max-height:88dvh;margin:auto auto 0;border:none;border-radius:24px 24px 0 0;color:#122542;overscroll-behavior:contain}
body:has(.vx-dl[open]){overflow:hidden}
dialog.vx-dl.vx::backdrop{background:#020c21aa}
.vx .vx-pad,.vx .vx-body{padding:20px 18px 34px}
.vx .vx-pad .vx-field{margin-bottom:14px}
.vx .vx-close{position:fixed;top:auto;margin:0;right:max(12px,calc(50vw - 228px));width:36px;height:36px;background:#081932d9;border-radius:50%;color:white;font-size:23px;z-index:3;top:var(--close,14vh)}
.vx .vx-cover{min-height:225px;padding:19px;border-radius:0;gap:6px}
.vx .vx-cover h2{margin:0}
.vx .vx-body>small{font-size:11px;color:#65728a;letter-spacing:0}
.vx .vx-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:15px 0;font-size:13px;color:#526580}
.vx .vx-grid b{display:block;font-size:16px;color:#122542}
.vx .vx-primary{width:100%;padding:13px;font-size:15px}
.vx h3{margin:23px 0 10px;letter-spacing:-.5px}
.vx .vx-vei,.vx .vx-period{display:flex;gap:4px}
.vx .vx-vei span,.vx .vx-period button{flex:1;text-align:center;padding:7px 0;border-radius:8px;background:#e8eef7}
.vx .vx-vei .vx-on{background:#ff895c;color:#291300}
.vx .vx-body .vx-note{font-size:12px}
.vx .vx-period button{font-size:13px}
.vx .vx-period .vx-on{background:#122542;color:white}
.vx .vx-event{font-size:13px;margin-top:12px}
.vx .vx-event span{float:right}
.vx .vx-event div{height:6px;position:relative;border-radius:8px;background:#e9edf4;margin-top:6px}
.vx .vx-event i{position:absolute;background:#fd8352;border-radius:6px;height:100%}
@media(max-width:360px){.vx .vx-content{padding-inline:10px}
.vx .vx-row{gap:7px}
.vx .vx-pin em{font-size:10px}
.vx #vx-modes button{font-size:12px}
}
.vx .vx-pin.vx-hot,.vx .vx-pin.vx-sel{z-index:2}
.vx .vx-pin.vx-hot em{top:3px;left:36px}
.vx .vx-pin.vx-hot em.vx-east{left:auto;right:36px}
.vx .vx-pin em{pointer-events:none}
.vx .vx-pin.vx-fr,.vx .vx-pin.vx-ag{filter:drop-shadow(0 1px 3px #010817)}
.vx .vx-pin.vx-fr b,.vx .vx-pin.vx-ag b{background:#324965}
.vx .vx-keys,.vx #vx-names{z-index:3}
.vx .vx-field input{min-width:0}
.vx select{max-width:62%}
.vx .vx-primary{width:100%}
.vx .vx-close{top:var(--close)}
.vx #vx-map{overflow:hidden}
.vx .vx-pin.vx-hot em{background:#09152beb}
.vx .vx-pin .vx-cone{width:21px;height:19px;overflow:visible;filter:drop-shadow(0 0 3px #ff5b1e88)}
.vx .vx-pin b{pointer-events:none;left:68%;top:-4px}
.vx #vx-map{cursor:grab}
.vx #vx-map:active{cursor:grabbing}
@media(min-width:481px) and (max-width:859px){.vx .vx-content,.vx #vx-modes{max-width:590px;margin-inline:auto}
.vx #vx-modes{width:calc(100% - 28px)}
.vx #vx-stats{max-width:480px;margin:auto}
.vx #vx-map{width:min(90vw,50svh)}
}
@media(min-width:860px){.vx #vx-sky:not(.vx-full){display:grid;grid-template-columns:46% 54%;grid-template-rows:1fr auto auto auto 1fr;align-items:center;padding:22px var(--edge) 32px;background:radial-gradient(ellipse at 73% 50%,#1b406a,#091831 50%,#060f21 95%)}
.vx #vx-sky:not(.vx-full) #vx-map{grid-area:1/2/6/3;width:min(100%,max(480px,65vh),610px);margin:0 auto}
.vx .vx-intro{grid-row:2;text-align:left;align-self:end;padding:0}
.vx .vx-intro small{font-size:12px;letter-spacing:1.75px}
.vx .vx-intro h1{font-size:clamp(58px,6.1vw,82px);letter-spacing:-2.6px;line-height:.98;max-width:6em;margin:15px 0 32px}
.vx #vx-stats{width:94%;max-width:440px}
.vx #vx-stats button{text-align:left;flex:auto;padding-left:5%}
.vx #vx-stats button:first-child{padding-left:0}
.vx #vx-stats b{font-size:34px}
.vx #vx-sky:not(.vx-full) #vx-modes{grid-row:3;width:92%;max-width:415px;margin:32px 0 0;gap:9px}
.vx #vx-modes button{height:42px;font-size:14px}
.vx #vx-sky:not(.vx-full) #vx-hint{grid-row:4;width:fit-content;align-self:start;margin:17px 0 0;background:#ffc85a;padding:13px 22px;color:#0c1a32;font-weight:bold;font-size:15px;border-radius:28px;position:relative}
.vx .vx-keys button,.vx #vx-names{height:40px}
.vx .vx-keys button{width:40px}
.vx #vx-names{font-size:13px;padding:0 15px}
.vx .vx-content{margin:0 auto;padding:36px var(--edge);display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 40px;align-items:start}
.vx .vx-hero{min-height:278px;padding:26px}
.vx .vx-hero strong{font-size:46px}
.vx .vx-hero>span:not(.vx-photo){font-size:16px;max-width:285px}
.vx #vx-french button{min-height:157px;padding:16px}
.vx #vx-french b{font-size:18px}
.vx h2{font-size:26px;margin:25px 0 16px}
.vx #vx-list{grid-column:2;grid-row:1}
.vx #vx-heading{margin-top:0}
.vx .vx-content:has(#vx-highlights[hidden]) #vx-list{grid-column:1;grid-row:1/4}
.vx .vx-box,.vx .vx-quake{margin:0;padding:24px}
.vx .vx-end{grid-column:1/-1;margin:0}
dialog.vx-dl.vx{margin:auto;border-radius:24px}
.vx .vx-row:hover,.vx .vx-box summary:hover,.vx .vx-link:hover{color:#0958d8}
.vx .vx-pin:hover{z-index:4;filter:drop-shadow(0 0 7px #ffbe76)}
.vx .vx-hero:hover,.vx #vx-french button:hover{outline:3px solid #ffc85a}
.vx #vx-stats button:hover,.vx #vx-modes button:hover:not([aria-pressed=true]),.vx .vx-keys button:hover,.vx #vx-names:hover{color:#ffd47d}
}
@media(min-width:860px){.vx #vx-listing .vx-row{padding-block:17px}
.vx #vx-list{scroll-margin-top:24px}
}
.vx svg{display:inline-block}.vx h1,.vx h2,.vx h3{color:inherit;font-family:inherit;line-height:1.3;text-transform:none}.vx h2{font-weight:700}.vx h3{font-size:1.17em;font-weight:700}.vx strong{font-weight:700}.vx input{outline:0;box-shadow:none}.vx summary{list-style:revert;display:list-item}.vx summary::-webkit-details-marker{display:revert}
.vx :focus-visible{outline:3px solid #0958d8;outline-offset:2px}.vx #vx-sky :focus-visible{outline-color:#ffda8b}.vx .vx-field input:focus-visible{outline:0}.vx .vx-field:focus-within{border-color:#0958d8;box-shadow:0 0 0 2px #0958d833}.vx h2:focus,.vx #vx-list:focus{outline:0}
.vx [id^=vx-]{scroll-margin-top:calc(var(--h,0px) + 14px)}.vx #vx-sky{scroll-margin-top:var(--h,0px)}
.vx #vx-map{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.vx .vx-keys button{position:relative;display:grid;place-items:center;padding:0;color:#fff}.vx .vx-keys button::after{content:"";position:absolute;inset:-2px -7px}.vx .vx-keys button:disabled{opacity:.45;cursor:default}.vx .vx-keys svg{width:15px;height:15px}.vx #vx-names,.vx #vx-modes button,.vx #vx-stats button{color:#fff}.vx #vx-stats button{color:#d7e2f5;min-height:44px;align-self:stretch}.vx #vx-modes [aria-pressed=true]{color:#0c1a32}.vx #vx-hint{position:relative}.vx #vx-hint::after{content:"";position:absolute;inset:-9px 0 -12px}
.vx .vx-pin em{z-index:1}.vx .vx-ko{position:absolute;inset:auto 12% 40%;z-index:4;padding:14px;border-radius:14px;background:#061329f2;border:1px solid #ffffff40;text-align:center;font-size:13.5px;line-height:1.45}.vx .vx-ko button{display:block;margin:10px auto 0;color:#ffc85a;min-height:34px}
.vx .vx-av{margin:12px 14px 0;text-align:center;font-size:13.5px;line-height:1.45;color:#e3ebfa;position:relative}.vx .vx-av button{display:block;margin:12px auto 4px;background:#ffc85a;color:#0c1a32;border-radius:25px;padding:12px 22px}
.vx .vx-rp{font-size:13.5px;line-height:1.45;color:#744211;background:#fff0b8;border-radius:12px;padding:9px 12px;margin-bottom:12px}.vx #vx-list>p:not(.vx-rp),.vx #vx-listing p{font-size:14px;line-height:1.48;color:#526580;margin:10px 0}.vx .vx-row>.vx-ch{flex:none}.vx .vx-grow{min-width:0;overflow-wrap:break-word}.vx .vx-badge{flex:none;white-space:nowrap}.vx #vx-durations b{flex:none}.vx .vx-sub{gap:12px;align-items:center;margin:6px 0}.vx .vx-sub .vx-link{padding:6px 0;font-size:13px}.vx select{appearance:auto;min-height:32px;padding:0}.vx .vx-field input{padding:0;border-radius:0}.vx .vx-field:not(:has(svg)){padding:0}
.vx .vx-link,.vx .vx-box a.vx-link{display:inline-block}.vx .vx-box details p a{padding:0}.vx details p{margin-top:0}.vx .vx-quake{align-items:center}.vx a.vx-quake{font-size:15px;color:#fff}.vx .vx-end{line-height:1.5}.vx .vx-event{overflow:hidden}.vx .vx-event div{clear:both}
dialog.vx-dl.vx{background:#fff}.vx .vx-vl{min-height:min(62dvh,470px)}.vx .vx-vl .accf .res{position:static;width:auto;max-width:none;margin-top:8px;box-shadow:none}.vx .vx-vl .accf input:focus-visible{outline:0}.vx .vx-dl .vx-row{justify-content:space-between}dialog.vx-dl .vx-close{display:grid;place-items:center;line-height:1}.vx-o{overflow:hidden}
@media(max-width:480px){.vx #vx-sky:not(.vx-full){margin:0}}
@media(min-width:860px){.vx .vx-av{grid-row:3;text-align:left;margin:22px 0 0;max-width:400px;font-size:15px}.vx .vx-av button{margin-left:0}.vx .vx-content{padding-bottom:44px}.vx #vx-sky.vx-full #vx-map{width:min(100%,82vh)}.vx .vx-hero:hover b{background:#ffd685}}
`;
  const css = () => { if (!document.getElementById('css-volcans')) { const s = document.createElement('style'); s.id = 'css-volcans'; s.textContent = CSS; document.head.appendChild(s); } };
  const ok = v => v != null && v !== '' && isFinite(v), fmt = n => Math.round(n).toLocaleString('fr-FR'), M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const clean = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[-’']/g, ' ').trim();
  const D = Math.PI / 180, { sin, cos, sqrt, asin, atan2, acos, min, max } = Math, borne = (v, a, b) => max(a, min(b, v));
  const ang = (a, b, c, d) => acos(borne(sin(a * D) * sin(c * D) + cos(a * D) * cos(c * D) * cos((b - d) * D), -1, 1));

  // ---------- dates : « 2024-10-19 » ; le catalogue met le 1er janvier quand seule l'année est connue : on n'écrit alors que l'année ----------
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const an = d => +String(d).slice(0, 4), mois = d => d.length > 4 && d.slice(4) !== '-01-01' ? +d.slice(5, 7) : 0;
  const moisAn = (d, M = MOISC) => d ? (mois(d) ? M[mois(d) - 1] + ' ' : '') + an(d) : '', frac = d => an(d) + (mois(d) ? (mois(d) - 1 + (+d.slice(8, 10) || 15) / 31) / 12 : 0);
  const jourT = d => /^\d{4}-\d\d-\d\d/.test(d || '') ? Date.parse(d + 'T12:00:00Z') : null, jourL = (d, annee) => `${+d.slice(8, 10) === 1 ? '1er' : +d.slice(8, 10)} ${MOIS[+d.slice(5, 7) - 1]}${annee ? ' ' + an(d) : ''}`;

  // ---------- volcans : identité (numéro du Smithsonian), noms en français, illustration, statut ----------
  const NOMS = { 211020: 'Vésuve', 210020: 'Chaîne des Puys', 283030: 'Fuji', 383030: 'Teide', 383010: 'La Palma', 332010: 'Kīlauea', 351060: 'Puracé', 341090: 'Popocatépetl', 342030: 'Santa María', 345040: 'Poás', 222120: 'Ol Doinyo Lengaï', 360060: 'La Soufrière', 360120: 'Montagne Pelée', 233040: 'Fani Maoré', 233020: 'Piton de la Fournaise' };
  const NOMSN = { Kilauea: 332010, Purace: 351060, Popocatepetl: 341090, 'Santa Maria': 342030, Poas: 345040, 'Lengai, Ol Doinyo': 222120, 'Soufrière Guadeloupe': 360060, Pelée: 360120, 'Fani Maoré': 233040, 'Piton de la Fournaise': 233020 };
  const LIEUX = { 332010: 'Hawaï · États-Unis' }, PAYS = { 'DR Congo': 'RD Congo', 'DR Congo-Rwanda': 'RD Congo · Rwanda', 'Burma (Myanmar)': 'Birmanie', 'Cabo Verde': 'Cap-Vert', Chad: 'Tchad', 'Equatorial Guinea': 'Guinée équatoriale', 'Saint Kitts and Nevis': 'Saint-Christophe-et-Niévès', 'Undersea Features': 'Fonds marins', 'Union of the Comoros': 'Comores' }, ALIAS = { 282080: 'Sakurajima', 257030: 'Aoba', 223020: 'Nyamuragira', 211020: 'Vesuvius', 283030: 'Fujiyama mont Fuji', 383030: 'Teide Ténérife', 210020: 'Auvergne puy de Dôme', 211060: 'Mongibello', 360060: 'Basse-Terre', 355100: 'Lascar' };
  const SCENE = { 272020: 0, 233020: 1, 360060: 2, 360120: 3, 233040: 4, 211060: 5, 211040: 6 };
  // les quatre volcans français suivis : toujours accessibles, même au calme ou si la source est en panne (identité seule)
  const FR4 = [[233020, 'Piton de la Fournaise', 'La Réunion', -21.244, 55.708], [360060, 'Soufrière Guadeloupe', 'Guadeloupe', 16.044, -61.664], [360120, 'Pelée', 'Martinique', 14.809, -61.165], [233040, 'Fani Maoré', 'Mayotte', -12.83, 45.72]];
  const OBS = { 'Italie': ['Observatoire INGV', 'https://www.ingv.it'], 'Islande': ['Office météo islandais (IMO)', 'https://en.vedur.is'], 'États-Unis': ['Observatoires de l’USGS', 'https://www.usgs.gov/programs/VHP'],
    'Japon': ['Agence météo du Japon (JMA)', 'https://www.jma.go.jp'], 'Indonésie': ['Observatoire MAGMA Indonesia', 'https://magma.esdm.go.id'], 'Philippines': ['PHIVOLCS', 'https://www.phivolcs.dost.gov.ph'],
    'Nouvelle-Zélande': ['GeoNet', 'https://www.geonet.org.nz'], 'Mexique': ['CENAPRED', 'https://www.gob.mx/cenapred'], 'Équateur': ['Institut géophysique (IG-EPN)', 'https://www.igepn.edu.ec'],
    'Chili': ['SERNAGEOMIN', 'https://www.sernageomin.cl'], 'Colombie': ['Service géologique colombien', 'https://www.sgc.gov.co'], 'Pérou': ['Institut géophysique du Pérou', 'https://www.igp.gob.pe'],
    'Guatemala': ['INSIVUMEH', 'https://insivumeh.gob.gt'], 'Vanuatu': ['VMGD', 'https://www.vmgd.gov.vu'] };
  const obsDe = v => v.fr ? ['Institut de physique du globe de Paris', 'https://www.ipgp.fr'] : OBS[(v.pays || '').split(',')[0].trim()] || null;
  const nomDe = (id, n) => NOMS[id] || (/^[^,]+, [^,]+$/.test(n) ? n.replace(/^([^,]+), (.+)$/, '$2 $1') : n);
  const mer = (type, alt) => /sous-marin/.test(type || '') || (ok(alt) && alt < 0);   // jamais déduit d'une altitude nulle ou absente
  const scene = (id, sm) => SCENE[id] != null ? SCENE[id] : sm ? 4 : +id % 3 === 1 ? 7 : 8;
  // x : ligne de jour.json ; st : 'er' en éruption, 'ag' en agitation, 'fr' volcan français sans signalement, 'ca' volcan du catalogue sans signalement
  const volcan = (x, st) => { const id = +x.vn || NOMSN[x.nom] || x.nom, pays = PAYS[x.pays] || x.pays || '', sm = mer(x.type, x.alt);
    return { id, n: nomDe(id, x.nom), c: LIEUX[id] || pays, pays, la: +x.la, lo: +x.lo, st, fr: !!x.fr, nouv: !!x.nouveau, sem: !!x.semaine, rap: x.rapport || null, dep: jourT(x.depuis) ? x.depuis : null, alt: ok(x.alt) ? x.alt : null, type: x.type || '', vei: ok(x.vei) ? +x.vei : null, hist: x.hist || [], lien: x.lien || null, vn: x.vn || (typeof id === 'number' ? id : null), sm, p: scene(id, sm), cle: clean([x.nom, nomDe(id, x.nom), LIEUX[id] || '', pays, ALIAS[id] || '', x.fr ? 'France' : ''].join(' ')) }; };
  const lit = VO => { const vus = new Set(), L = [];
    for (const x of (VO && VO.liste) || []) { if (!x || !x.nom || !ok(x.la) || !ok(x.lo) || Math.abs(x.la) > 90 || Math.abs(x.lo) > 180) continue; const v = volcan(x, x.agitation || /agit/i.test(x.etat || '') ? 'ag' : 'er'); if (vus.has(v.id)) continue; vus.add(v.id); L.push(v); }
    const F = FR4.map(([id, nom, ou, la, lo]) => L.find(v => v.id === id) || volcan({ ...(((VO && VO.france) || []).find(f => f && (+f.vn === id || f.nom === nom)) || {}), vn: id, nom, pays: ou, la, lo, fr: true, nouveau: false, semaine: false, depuis: null }, 'fr'));
    return { L, F, rap: L.map(v => v.rap).filter(Boolean).sort().pop() || null }; };
  const ETAT = { er: 'En éruption', ag: 'En agitation', fr: 'Aucun signalement récent', ca: 'Aucun signalement récent' }, BADGE = { er: 'Éruption', ag: 'Agitation', fr: 'Suivi', ca: 'Catalogue' };

  // ---------- fichier complémentaire, lu seulement quand il sert ----------
  let PLUS = null; const plus = () => PLUS || (PLUS = fetch((window.DATA_BASE || '') + 'd/seismes/volcans.json').then(r => r.ok ? r.json() : null).then(j => j && typeof j === 'object' ? j : null).catch(() => null).then(j => { if (!j) setTimeout(() => { PLUS = null; }, 6e4); return j; }));
  let CAT = null; const catalogue = j => CAT || (CAT = ((j && j.cat) || []).filter(c => ok(c[3]) && ok(c[4])).map(c => volcan({ vn: c[0], nom: c[1], pays: c[2], la: c[3], lo: c[4], type: c[5], alt: c[6] }, 'ca')));

  // ---------- pictogrammes ----------
  const IC = (d, w = 1.9) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}/></svg>`;
  const I_LOUPE = IC('M10.3 1.8a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM16.4 16.4l5.8 5.8'), I_PLEIN = IC('M3.5 9V3.5H9M15 3.5h5.5V9M20.5 15v5.5H15M9 20.5H3.5V15', 3.2), I_FERME = IC('M5 5l14 14M19 5L5 19', 2.6), I_PLUS = IC('M12 4.5v15M4.5 12h15', 3.4), I_MOINS = IC('M5.5 12h13', 3.4);
  const CONE = html`<svg class="vx-cone" viewBox="0 0 24 20" aria-hidden="true"><path d="M1 18L9 5H15L23 18Z" fill="#bc3322" stroke="#ff9660" stroke-width="1"/><path d="M1 18L10 6L8 16L13 11L17 18Z" fill="#ff6234"/><path d="M5 13L9 5L15 5L20 14L14 10L12 14L11 8Z" fill="#ffb24c"/><ellipse cx="12" cy="5.4" rx="3.6" ry="1.55" fill="#fff3ac"/></svg>`;
  const Photo = ({ p, petit }) => html`<span class="vx-photo" aria-hidden="true"><i style=${petit ? `background:url(img/volcans/vignettes.webp) ${p % 3 * 50}% ${Math.floor(p / 3) * 50}%/300% 300%` : `background-image:url(img/volcans/v${p}.webp)`}></i></span>`;

  // ---------- globe (reference/earth.js de la maquette) : projection orthographique peinte point par point, rien ne tourne au repos ----------
  let TEX = null, TEXP = null;   // un octet par point (0 mer, 130 terre, 255 trait de côte), 8 Mo au lieu de 32
  const texture = () => TEXP || (TEXP = new Promise((bon, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = mal; i.onload = () => { try {
    const c = document.createElement('canvas'), h = 256; c.width = 4096; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }), T = new Uint8Array(4096 * 2048);
    for (let y = 0; y < 2048; y += h) { g.clearRect(0, 0, 4096, h); g.drawImage(i, 0, -y, 4096, 2048); const d = g.getImageData(0, 0, 4096, h).data; for (let k = 0, o = y * 4096; k < d.length; k += 4) T[o++] = d[k]; }
    c.width = c.height = 1; TEX = T; bon(T); } catch (e) { mal(e); } }; i.src = 'img/volcans/terre.webp'; }).catch(e => { TEXP = null; throw e; }));
  const peint = (cv, lat, lon, scale, size) => { if (cv.width !== size) cv.width = cv.height = size;
    const ctx = cv.getContext('2d'), frame = ctx.createImageData(size, size), buf = frame.data, cs = cos(lat * D), sn = sin(lat * D), R = size * .474 * scale, r = size / 2, T = TEX;
    for (let j = 0; j < size; j++) { const y = (r - j) / R;
      for (let i = 0; i < size; i++) { const x = (i - r) / R, z2 = 1 - x * x - y * y; if (z2 < 0) continue;
        const z = sqrt(z2), u = atan2(x, z * cs - y * sn) / D + lon, v = asin(min(1, max(-1, y * cs + z * sn))) / D;
        const xi = ((u + 540) % 360 * 4096 / 360) | 0, yi = min(2047, ((90 - v) * 2048 / 180) | 0), a = T ? T[yi * 4096 + xi] : 0, k = (j * size + i) * 4;
        const l = min(1.13, .53 + .48 * z - .26 * x + .28 * y), rim = (1 - z) ** 4 * 92, grain = ((xi * 13 + yi * 37 + xi * yi) % 17 - 8) * .55, grid = Math.abs(u % 15) < .17 || Math.abs(v % 15) < .17 ? 8 : 0, q = a === 255 ? 1.38 : a ? 1 : 0;
        buf[k] = (7 + 39 * q + grain) * l + grid + rim * .58; buf[k + 1] = (25 + 52 * q + grain) * l + grid + rim; buf[k + 2] = (52 + 54 * q + grain) * l + grid + rim * 1.6; buf[k + 3] = 255; } }
    ctx.putImageData(frame, 0, 0); ctx.strokeStyle = '#85c4ff96'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(r, r, R, 0, 7); ctx.stroke(); };
  // vue qui montre tous les volcans d'une liste (et la ville) : centre de leur nuage, zoom selon le plus éloigné
  const cadre = (P, zMax) => { if (!P.length) return [13, 162, 1]; let x = 0, y = 0, z = 0; for (const p of P) { x += cos(p.la * D) * cos(p.lo * D); y += cos(p.la * D) * sin(p.lo * D); z += sin(p.la * D); }
    const la = atan2(z, Math.hypot(x, y)) / D, lo = atan2(y, x) / D, a = max(...P.map(p => ang(la, lo, p.la, p.lo))); return [la, lo, a < .02 ? zMax : borne(.78 / sin(min(a, Math.PI / 2)), 1, zMax)]; };

  function Globe({ L, filtre, vue, sel, ouvre, groupe, full, setFull, versListe }) {
    const cv = useRef(null), boite = useRef(null), bFull = useRef(null), G = useRef({ la: 13, lo: 162, s: 1, p: new Map(), g: null, raf: 0 }), [g, setG] = useState({ P: [], s: 1 }), [noms, setNoms] = useState(false), [ko, setKo] = useState(false), P = useRef({}); P.current = { L, sel, filtre, noms };
    const dess = () => { const o = G.current; o.raf = 0; if (!cv.current || !boite.current) return; const geste = o.p.size > 0 && o.bouge; peint(cv.current, o.la, o.lo, o.s, geste ? 330 : 840);
      const { L, sel, filtre, noms } = P.current, cs = cos(o.la * D), sn = sin(o.la * D), w = boite.current.clientWidth || 360;
      const pts = L.map(v => { const a = v.la * D, b = (v.lo - o.lo) * D, h = cos(a) * cos(b); return { x: 50 + 47.4 * o.s * cos(a) * sin(b), y: 50 - 47.4 * o.s * (cs * sin(a) - sn * h), z: sn * sin(a) + cs * h, v }; })
        .filter(p => p.z > 0 && p.x > 1 && p.x < 99 && p.y > 1 && p.y < 99).sort((a, b) => (b.v.id === sel) - (a.v.id === sel) || b.v.nouv - a.v.nouv);
      const R = []; for (const p of pts) { const k = R.find(q => Math.hypot(q.x - p.x, q.y - p.y) < max(5, 2800 / w)); if (k) k.l.push(p.v); else R.push({ ...p, l: [p.v] }); }
      const pris = []; for (const q of R) { q.hot = q.l.some(v => v.nouv); q.sel = q.v.id === sel; if ((noms || q.hot || q.sel || filtre === 'ag' || filtre === 'fr') && !pris.some(a => Math.abs(a.x - q.x) < 31 && Math.abs(a.y - q.y) < 12)) { q.nom = q.sel ? q.v.n : (q.l.find(v => v.nouv) || q.v).n; pris.push(q); } }
      setG({ P: R, s: o.s }); };
    const paint = () => { const o = G.current; if (!o.raf) o.raf = requestAnimationFrame(dess); };
    useEffect(() => { let la = true; texture().then(() => la && paint(), e => { console.warn('globe', e); la && setKo(true); }); const ro = window.ResizeObserver && new ResizeObserver(paint); if (ro) ro.observe(boite.current); return () => { la = false; if (ro) ro.disconnect(); cancelAnimationFrame(G.current.raf); G.current.raf = 0; }; }, []);
    useEffect(() => { const o = G.current; [o.la, o.lo, o.s] = vue; paint(); }, [vue]);
    useEffect(paint, [L, sel, noms, full]);
    const zoom = k => { G.current.s = borne(G.current.s * k, 1, 14); paint(); };
    const tourne = (dx, dy) => { const o = G.current; o.lo = ((o.lo - dx * .48 / o.s + 540) % 360 + 360) % 360 - 180; o.la = borne(o.la + dy * .38 / o.s, -89, 89); };
    const ecart = p => { const [a, b] = [...p.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const ev = { onPointerDown: e => { if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button)) return; const o = G.current; try { boite.current.setPointerCapture(e.pointerId); } catch (x) {} o.p.set(e.pointerId, [e.clientX, e.clientY]); if (o.p.size === 2) o.g = { d: ecart(o.p), s: o.s }; },
      onPointerMove: e => { const o = G.current, a = o.p.get(e.pointerId); if (!a) return; const n = [e.clientX, e.clientY]; if (o.p.size === 1) tourne(n[0] - a[0], n[1] - a[1]); o.p.set(e.pointerId, n); if (o.p.size === 2 && o.g && o.g.d > 10) o.s = borne(o.g.s * ecart(o.p) / o.g.d, 1, 14); o.bouge = true; paint(); } };
    const fin = e => { const o = G.current; if (!o.p.delete(e.pointerId)) return; o.g = null; if (!o.p.size && o.bouge) { o.bouge = false; paint(); } }; ev.onPointerUp = ev.onPointerCancel = ev.onLostPointerCapture = fin;
    const touche = e => { const F = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] }[e.key]; if (F) { e.preventDefault(); tourne(...F); paint(); } else if (e.key === '+' || e.key === '=') zoom(1.55); else if (e.key === '-') zoom(.645); };
    useEffect(() => { if (!full) return; document.documentElement.classList.add('vx-o'); document.body.classList.add('vx-o'); const f = e => { if (e.key === 'Escape' && !document.querySelector('.vx-dl[open]')) setFull(false); }; document.addEventListener('keydown', f);
      return () => { document.documentElement.classList.remove('vx-o'); document.body.classList.remove('vx-o'); document.removeEventListener('keydown', f); bFull.current && bFull.current.focus({ preventScroll: true }); }; }, [full]);
    return html`<div id="vx-map" ref=${boite} ...${ev}><canvas id="vx-earth" ref=${cv} width="840" height="840" tabindex="0" role="img" onKeyDown=${touche} aria-label="Globe des volcans. Flèches pour le tourner, plus et moins pour zoomer. Les volcans sont aussi dans la liste."></canvas>
      <div id="vx-pins">${g.P.map(q => html`<button type="button" key=${q.v.id} aria-label=${q.l.map(v => v.n).join(', ')} aria-pressed=${q.sel || undefined} class=${`vx-pin ${q.hot ? 'vx-hot' : ''} ${q.sel ? 'vx-sel' : ''} vx-${q.v.st === 'ca' ? 'fr' : q.v.st}`} style=${`left:${q.x.toFixed(2)}%;top:${q.y.toFixed(2)}%`} onClick=${() => q.l.length === 1 ? ouvre(q.l[0]) : groupe(q.l)}>${q.l.some(v => v.st === 'er') ? CONE : html`<i></i>`}${q.l.length > 1 && html`<b>${q.l.length}</b>`}${q.nom && html`<em class=${q.x < 24 ? 'vx-west' : q.x > 76 ? 'vx-east' : ''}>${q.nom}</em>`}</button>`)}</div>
      ${ko && html`<div class="vx-ko" role="status">Le fond du globe ne se charge pas.<button type="button" onClick=${versListe}>Voir la liste des volcans ↓</button></div>`}
      <div class="vx-keys"><button type="button" aria-label="Zoom avant" disabled=${g.s >= 14} onClick=${() => zoom(1.55)}>${I_PLUS}</button><button type="button" aria-label="Zoom arrière" disabled=${g.s <= 1} onClick=${() => zoom(.645)}>${I_MOINS}</button><button type="button" ref=${bFull} aria-label=${full ? 'Quitter le plein écran' : 'Plein écran'} aria-pressed=${full} onClick=${() => setFull(!full)}>${full ? I_FERME : I_PLEIN}</button></div>
      <button type="button" id="vx-names" aria-pressed=${noms} onClick=${() => setNoms(!noms)}>${noms ? 'Masquer les noms' : 'Afficher les noms'}</button></div>`; }

  // ---------- fenêtre (panneau du bas sur téléphone, centrée sur ordinateur) : <dialog> du navigateur, Échap, retour du focus ----------
  function Fenetre({ cle, nom, ferme, children }) { const r = useRef(null), f = useRef(ferme); f.current = ferme;
    const cale = () => { const d = r.current; if (d) d.style.setProperty('--close', d.getBoundingClientRect().top + 12 + 'px'); };
    useEffect(() => { const d = r.current, a = document.activeElement; if (d.showModal) d.showModal(); else d.setAttribute('open', ''); cale(); const ro = window.ResizeObserver && new ResizeObserver(cale); if (ro) ro.observe(d); addEventListener('resize', cale);
      return () => { if (ro) ro.disconnect(); removeEventListener('resize', cale); if (d.open && d.close) d.close(); if (a && a.isConnected && a.focus) a.focus({ preventScroll: true }); }; }, []);
    useEffect(() => { if (r.current) { r.current.scrollTop = 0; cale(); } }, [cle]);
    return html`<dialog class="vx vx-dl" ref=${r} aria-label=${nom} onClose=${() => f.current()} onClick=${e => { if (e.target !== r.current) return; const b = r.current.getBoundingClientRect(); if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right) f.current(); }}><div>${children}</div><button type="button" class="vx-close" aria-label="Fermer" onClick=${() => f.current()}>×</button></dialog>`; }

  const Ligne = ({ v, km, tri, ouvre }) => html`<button type="button" class="vx-row" onClick=${() => ouvre(v)}><span class="vx-thumb"><${Photo} p=${v.p} petit=${true}/></span><span class="vx-grow">${v.n}<small>${[v.c, tri === 'distance' && km ? fmt(km(v)) + NB + 'km' : v.dep ? 'depuis ' + moisAn(v.dep).replace(' ', NB) : v.st === 'fr' ? 'France' : v.st === 'ag' ? 'agitation' : ''].filter(Boolean).join(' · ')}</small></span><span class=${'vx-badge vx-' + (v.st === 'ca' ? 'fr' : v.st)}>${v.nouv ? 'Nouveauté' : BADGE[v.st]}</span><span class="vx-ch" aria-hidden="true">›</span></button>`;

  // loupe : tous les volcans suivis, puis le catalogue du Smithsonian quand il est là
  function Loupe({ T, ouvre }) { const [q, setQ] = useState(''), [C, setC] = useState(null), r = useRef(null);
    useEffect(() => { let la = true; r.current && r.current.focus(); plus().then(j => la && setC(catalogue(j))); return () => { la = false; }; }, []);
    const k = clean(q), vus = new Set(T.map(v => v.id)), A = T.filter(v => v.cle.includes(k)), B = k.length > 1 && C ? C.filter(v => !vus.has(v.id) && v.cle.includes(k)) : [], R = [...A, ...B.slice(0, 40)];
    return html`<div class="vx-pad"><h2>Trouver un volcan</h2><div class="vx-field">${I_LOUPE}<input ref=${r} type="search" aria-label="Rechercher un volcan" placeholder="Etna, Japon, La Réunion…" value=${q} onInput=${e => setQ(e.target.value)}/></div><div role="status" class="vx-rs">${!R.length && html`<p>Aucun volcan trouvé pour « ${q.trim()} ».</p>`}</div>${R.map(v => html`<${Ligne} key=${v.id} v=${v} ouvre=${ouvre}/>`)}</div>`; }

  function Historique({ v }) { const [per, setPer] = useState(0), [H, setH] = useState(v.hist), [tout, setTout] = useState(false);
    useEffect(() => { let la = true; plus().then(j => { const h = j && j.hist && j.hist[v.vn]; if (la && h && h.length) { setH(h); setTout(true); } }); return () => { la = false; }; }, []);
    if (!H.length) return null; const auj = new Date(), fin = auj.getFullYear() + auj.getMonth() / 12, L0 = H.filter(h => h && h[0]), de = per ? fin - per : min(...L0.map(h => frac(h[0]))) - .5, L = L0.filter(h => (h[3] ? fin : frac(h[1] || h[0])) >= de), W = fin - de, P = f => borne((f - de) / W * 100, 0, 100);
    return html`<h3>Historique des éruptions</h3><div class="vx-period" role="group" aria-label="Période">${[[10, '10 ans'], [30, '30 ans'], [0, 'Tout']].map(([k, t]) => html`<button type="button" class=${per === k ? 'vx-on' : ''} aria-pressed=${per === k} onClick=${() => setPer(k)}>${t}</button>`)}</div>
      <div>${L.map(h => { const a = moisAn(h[0]), b = h[3] ? 'en cours' : h[1] ? moisAn(h[1]) : '', x = P(frac(h[0])), y = P(h[3] ? fin : frac(h[1] || h[0])); return html`<div class="vx-event">${a}${b && b !== a ? ' → ' + b : ''}${ok(h[2]) ? html`<span>VEI ${h[2]}</span>` : ''}<div><i style=${`left:${min(x, 98.5).toFixed(1)}%;width:${max(1.5, y - x).toFixed(1)}%`}></i></div></div>`; })}${!L.length && html`<p class="vx-note">Aucune éruption répertoriée sur cette période.</p>`}<p class="vx-note">${tout || H.length < 6 ? 'Éruptions répertoriées depuis 1960 par le Smithsonian.' : 'Les six dernières éruptions répertoriées par le Smithsonian.'}</p></div>`; }

  function Fiche({ v, V, km, rap, localise, ferme }) { const sig = rap ? `le bulletin de la semaine finie le ${jourL(rap, true)}` : 'le dernier bulletin', d = v.dep && moisAn(v.dep, MOIS), neuve = v.dep && v.rap && jourT(v.rap) - jourT(v.dep) < 15 * 864e5;
    const txt = v.st === 'er' ? (v.nouv ? (neuve ? `Une éruption commencée le ${jourL(v.dep, true)} est signalée dans ${sig}.` : `Une nouvelle activité est signalée dans ${sig}.${d ? ` Elle s’inscrit dans l’éruption commencée en ${d}.` : ''}`)
        : v.sem ? `L’éruption${d ? ` commencée en ${d}` : ''} se poursuit : son activité est décrite dans ${sig}.` : `L’éruption${d ? ` commencée en ${d}` : ''} reste répertoriée en cours par le Smithsonian. Aucun détail dans ${sig}.`)
      : v.st === 'ag' ? `${v.nouv ? 'Une activité nouvelle' : 'Un regain d’activité'} est signalé${v.nouv ? 'e' : ''} dans ${sig}, sans éruption confirmée.`
      : !rap ? 'Le bulletin ne se charge pas pour l’instant : l’état de ce volcan n’est pas connu ici. Consulte l’observatoire.'
      : `Aucune éruption ni agitation signalée dans ${sig}. Pour connaître le niveau d’alerte officiel, consulte l’observatoire.`;
    const o = obsDe(v), type = v.type ? M1(v.type) + (v.sm && !/sous-marin/.test(v.type) ? ' sous-marin' : '') : v.sm ? 'Sous-marin' : '', B = (t, x) => html`<div>${t}<b>${x}</b></div>`;
    return html`<div class="vx-cover"><${Photo} p=${v.p}/><small>${v.c}</small><h2>${v.n}</h2><span>${!rap && v.st === 'fr' ? 'Bulletin indisponible' : ETAT[v.st]}${v.nouv ? ' · Activité nouvelle' : ''}</span></div>
      <div class="vx-body"><small>Illustration générée${rap ? ` · Bulletin du ${jourL(rap, true)}` : ''}</small><p>${txt}</p>
        <div class="vx-grid">${ok(v.alt) && v.alt !== 0 && (v.alt < 0 ? B('Sommet sous la mer', fmt(-v.alt) + NB + 'm') : B('Altitude', fmt(v.alt) + NB + 'm'))}${km && B('Depuis ' + V.nom, fmt(km(v)) + NB + 'km')}${v.dep && B('Début indiqué', moisAn(v.dep))}${type && B('Type', type)}</div>
        <button type="button" class="vx-primary" onClick=${() => localise(v)}>Localiser sur la carte →</button>
        ${v.st !== 'fr' && v.st !== 'ca' && v.vei != null && html`<h3>Explosivité de l’épisode · VEI ${v.vei}</h3><div class="vx-vei" role="img" aria-label=${`VEI ${v.vei} sur une échelle de 0 à 8`}>${Array.from({ length: 9 }, (_, i) => html`<span class=${i === v.vei ? 'vx-on' : ''}>${i}</span>`)}</div><p class="vx-note">Indice d’explosivité, distinct du niveau d’alerte actuel.</p>`}
        <${Historique} key=${v.id} v=${v}/>
        <h3>Pour aller plus loin</h3>${v.lien && html`<a class="vx-row" target="_blank" rel="noopener" href=${v.lien}><span>Rapport de la semaine (en anglais)</span>↗</a>`}<a class="vx-row" target="_blank" rel="noopener" href=${v.vn ? `https://volcano.si.edu/volcano.cfm?vn=${encodeURIComponent(v.vn)}` : 'https://volcano.si.edu/'}><span>Fiche du Smithsonian</span>↗</a>${o && html`<a class="vx-row" target="_blank" rel="noopener" href=${o[1]}><span>${o[0]}</span>↗</a>`}
        <button type="button" class="vx-link" onClick=${ferme}>Retour à la page</button></div>`; }

  function Ville({ pick }) { const r = useRef(null), p = useRef(pick); p.current = pick;
    useEffect(() => { let fin = null; const t = setTimeout(() => { if (r.current) { fin = E.rechercheLieu(r.current, v => p.current(v), { rid: 'res-vx', depuis: 'volcans' }); const i = r.current.querySelector('input'); if (i) i.focus(); } }, 0); return () => { clearTimeout(t); if (typeof fin === 'function') fin(); }; }, []);
    return html`<div class="vx-pad vx-vl"><h2>Près de quelle ville ?</h2><p>Les cinq volcans actifs les plus proches, à vol d’oiseau.</p><div ref=${r}></div></div>`; }

  const TITRES = { all: 'Volcans actifs dans le monde', fr: 'Les volcans français', er: 'En éruption', ag: 'En agitation', new: 'Activité nouvelle' };
  return function Volcans() { css();
    const [J, setJ] = useState(null), [err, setErr] = useState(false), [V, setV] = useState(() => { try { const v = E.ville && E.ville(); return v && ok(v.la) && ok(v.lo) ? { nom: v.nom || v.n, la: +v.la, lo: +v.lo } : null; } catch (e) { return null; } });
    const [f, setF] = useState('all'), [q, setQ] = useState(''), [tri, setTri] = useState('recent'), [tout, setTout] = useState(false), [fen, setFen] = useState(null), [sel, setSel] = useState(null), [vue, setVue] = useState([13, 162, 1]), [full, setFull] = useState(false), [h, setH] = useState(0), D0 = useRef(null), sky = useRef(null);
    const charge = () => { setErr(false); E.charge('seismes').then(j => { if (!j || typeof j !== 'object') throw new Error('vide'); setJ(j); }).catch(e => { console.warn(e); setErr(true); }); };
    useEffect(() => { const t0 = document.title; document.title = 'Volcans en éruption · Embellie'; document.body.classList.add('ocean'); charge(); const g = () => { const t = document.querySelector('header.top'); setH(t && /sticky|fixed/.test(getComputedStyle(t).position) ? Math.round(t.getBoundingClientRect().height) : 0); }; g(); addEventListener('resize', g); return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', g); }; }, []);
    if (!D0.current || D0.current.J !== J) D0.current = { J, ...lit(J && J.volcans) };
    const { L, F, rap } = D0.current, panne = err || (J && !L.length), pret = !!J && !panne, km = V ? v => 6371 * ang(V.la, V.lo, v.la, v.lo) : null;
    const nE = L.filter(v => v.st === 'er').length, nA = L.length - nE, N = L.filter(v => v.nouv);
    const sous = k => k === 'near' ? (V ? L.slice().sort((a, b) => km(a) - km(b)).slice(0, 5) : []) : k === 'fr' ? F : k === 'new' ? N : k === 'all' ? L : L.filter(v => v.st === k);
    const SB = useRef({}), cleS = [f, J ? 1 : 0, V ? V.la + ',' + V.lo : '', sel && sel.id].join('|'); if (SB.current.k !== cleS) { const S = sous(f); SB.current = { k: cleS, S, G: sel && !S.some(v => v.id === sel.id) ? [...S, sel] : S }; } const S = SB.current.S;
    const filtre = (k, VI = V) => { setF(k); setSel(null); setQ(''); setTout(false); setTri(k === 'near' ? 'distance' : 'recent'); const d = VI && (v => ang(VI.la, VI.lo, v.la, v.lo));
      setVue(k === 'fr' ? [-4, -3, 1] : k === 'new' ? cadre(N, 3) : k === 'ag' ? cadre(L.filter(v => v.st === 'ag'), 3.8) : k === 'near' ? cadre([VI, ...L.slice().sort((a, b) => d(a) - d(b)).slice(0, 5)], 4) : [13, 162, 1]); };
    const bascule = k => { if (k !== 'all' && f === k) return filtre('all'); if (k === 'near' && !V) return setFen({ t: 'ville' }); filtre(k); };
    const aller = id => { setFull(false); setTimeout(() => { const e = document.getElementById(id); if (!e) return; e.scrollIntoView({ block: 'start' }); if (id === 'vx-list') e.focus({ preventScroll: true }); }, 30); };
    const ouvre = v => setFen({ t: 'fiche', v }), ferme = () => setFen(null), groupe = l => setFen({ t: 'groupe', l });
    const localise = v => { setFen(null); filtre(v.st === 'fr' ? 'fr' : 'all'); setSel(v); setVue([v.la, v.lo, 4]); aller('vx-sky'); };
    const A = S.filter(v => v.cle.includes(clean(q))); if (tri === 'distance' && km) A.sort((a, b) => km(a) - km(b)); if (tri === 'name') A.sort((a, b) => a.n.localeCompare(b.n, 'fr')); if (tri === 'time') A.sort((a, b) => (a.dep || '9999').localeCompare(b.dep || '9999'));
    const n = L.length, pl = (x, s = 's') => x > 1 ? s : '', ordi = matchMedia('(min-width:860px)').matches, age = rap ? (Date.now() - jourT(rap)) / 864e5 : 99;
    const indice = f === 'all' ? `${ordi ? 'Voir les' : 'Fais tourner le globe · Liste des'} ${n} volcans ↓` : f === 'near' ? `5 plus proches de ${V ? V.nom : 'chez toi'} ↓` : f === 'new' && N.length === 1 ? `${N[0].n} · Voir la liste ↓` : `${S.length} volcan${pl(S.length)} ${{ er: 'en éruption', ag: 'en agitation', fr: 'français', new: pl(S.length) ? 'signalés' : 'signalé' }[f]} · Voir la liste ↓`;
    const une = N[0], uneNeuve = une && une.dep && une.rap && jourT(une.rap) - jourT(une.dep) < 15 * 864e5;
    const uneT = une && (une.st === 'ag' ? 'Une activité nouvelle est signalée, sans éruption confirmée.' : uneNeuve ? `Une éruption a commencé le ${jourL(une.dep)}.` : `Une nouvelle activité est signalée${une.dep ? `, pendant l’éruption commencée en ${moisAn(une.dep, MOIS)}` : ''}.`);
    const longues = L.filter(v => v.st === 'er' && v.dep).sort((a, b) => a.dep.localeCompare(b.dep)).slice(0, 6), maj = J && Date.parse(J.maj), mm = maj && new Date(maj);
    const st = (k, x, t) => html`<button type="button" aria-pressed=${f === k} onClick=${() => bascule(k)}><b>${pret ? x : '–'}</b>${t}</button>`, mo = (k, t) => html`<button type="button" aria-pressed=${f === k} onClick=${() => bascule(k)}>${t}</button>`;
    return html`<main class="vx" style=${`--h:${h}px`}><section id="vx-sky" ref=${sky} class=${full ? 'vx-full' : ''} ...${full ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Globe en plein écran' } : {}}>
        <div class="vx-intro"><small>${rap ? `Bulletin du ${jourL(rap, true)}` : panne ? 'Bulletin indisponible' : 'Bulletin de la semaine'}</small><h1>Éruptions volcaniques</h1><div id="vx-stats" role="group" aria-label="Filtrer par état">${st('er', nE, 'En éruption')}${st('ag', nA, 'En agitation')}${st('new', N.length, 'Activité nouvelle')}</div></div>
        <${Globe} L=${SB.current.G} filtre=${f} vue=${vue} sel=${sel && sel.id} ouvre=${ouvre} groupe=${groupe} full=${full} setFull=${setFull} versListe=${() => aller('vx-list')}/>
        ${panne ? html`<div class="vx-av" role="status">Le bulletin des volcans ne se charge pas pour l’instant. Les volcans français restent accessibles plus bas.<button type="button" onClick=${charge}>Réessayer</button></div>`
          : html`<div id="vx-modes" role="group" aria-label="Zone">${mo('all', 'Monde')}${mo('fr', 'France')}${mo('near', 'Près de moi')}<button type="button" aria-label="Rechercher un volcan" onClick=${() => setFen({ t: 'loupe' })}>${I_LOUPE}</button></div>
        <button type="button" id="vx-hint" onClick=${() => aller('vx-list')}>${pret ? indice : 'Chargement des volcans…'}</button>`}</section>
      <div class="vx-content"><div id="vx-highlights" hidden=${f !== 'all'}>${pret && une && html`<button type="button" class="vx-hero" onClick=${() => ouvre(une)}><${Photo} p=${une.p}/><small>${une.c} · ${age < 9 ? 'cette semaine' : 'bulletin du ' + jourL(rap)}</small><strong>${une.n}</strong><span>${uneT}</span><b>Découvrir le volcan →</b></button>`}
          <h2 style=${pret && une ? '' : 'margin-top:0'}>Les volcans français</h2><div id="vx-french">${F.map(v => html`<button type="button" onClick=${() => ouvre(v)}><${Photo} p=${v.p}/><b>${v.n}</b><span>${v.c}${v.st !== 'fr' ? ' · ' + ETAT[v.st].toLowerCase() : ''}</span></button>`)}</div></div>
        <section id="vx-list" tabindex="-1" aria-labelledby="vx-heading"><h2 id="vx-heading">${f === 'near' ? 'Depuis ' + (V ? V.nom : 'chez toi') : TITRES[f]}</h2>
          ${!pret ? html`<p>${panne ? 'La liste n’est pas disponible : la source n’a pas répondu. Cela ne veut pas dire qu’aucun volcan n’est actif.' : 'Chargement de la liste…'}</p>` : html`${J.volcans.repris && html`<p class="vx-rp" role="status">Le Smithsonian ne répond pas pour l’instant : voici son dernier bulletin disponible.</p>`}<div class="vx-field">${I_LOUPE}<input type="search" id="vx-query" aria-label="Filtrer la liste" placeholder="Volcan, pays ou territoire" value=${q} onInput=${e => { setQ(e.target.value); setTout(false); }}/></div>
          <div class="vx-flex vx-sub"><span role="status">${A.length} volcan${pl(A.length)}${f === 'near' ? html` · <button type="button" class="vx-link" onClick=${() => setFen({ t: 'ville' })}>Changer de ville</button>` : ''}</span><select id="vx-sort" aria-label="Trier" value=${tri} onChange=${e => { const k = e.target.value; if (k === 'distance' && !V) { e.target.value = tri; setFen({ t: 'ville', tri: true }); return; } setTri(k); setTout(false); }}><option value="recent">À la une</option><option value="distance">Distance</option><option value="name">De A à Z</option><option value="time">Durée</option></select></div>
          <div id="vx-listing">${(tout ? A : A.slice(0, 6)).map(v => html`<${Ligne} key=${v.id} v=${v} km=${km} tri=${tri} ouvre=${ouvre}/>`)}${!A.length && html`<p>${q.trim() ? `Aucun volcan pour « ${q.trim()} » dans cette liste.` : f === 'new' ? 'Aucune activité nouvelle dans ce bulletin.' : f === 'ag' ? 'Aucun volcan en agitation dans ce bulletin.' : 'Aucun volcan dans cette liste.'}</p>`}</div>
          ${A.length > 6 && html`<button type="button" id="vx-more" class="vx-link" aria-expanded=${tout} onClick=${() => { setTout(!tout); if (tout) aller('vx-list'); }}>${tout ? 'Réduire ↑' : `Voir les ${A.length} volcans ↓`}</button>`}`}</section>
        ${longues.length > 2 && html`<section class="vx-box" id="vx-long"><small>LES ÉRUPTIONS LES PLUS LONGUES</small><h2>Des décennies d’activité</h2><p>Une même période éruptive peut alterner explosions et pauses.</p><div id="vx-durations">${longues.map(v => html`<button type="button" class="vx-row" onClick=${() => ouvre(v)}><span class="vx-grow">${v.n}<small>${v.c}</small></span><b>Depuis ${an(v.dep)}</b><span class="vx-ch" aria-hidden="true">›</span></button>`)}</div></section>`}
        <section class="vx-box" id="vx-learn"><h2>Comprendre les volcans</h2>
          <details><summary>Éruption ou agitation ?</summary><p>Une éruption produit de la lave, des cendres ou des explosions. Une agitation signale des changements (séismes sous le volcan, gaz, gonflement du sol) sans éruption confirmée.</p></details>
          <details><summary>Que signifie « activité nouvelle » ?</summary><p>Le dernier bulletin signale une éruption qui commence, ou une reprise pendant un épisode déjà connu. Ce volcan est déjà compté parmi les éruptions ou les agitations.</p></details>
          <details><summary>Comment lire l’indice VEI ?</summary><p>Il décrit l’explosivité d’une éruption, de 0 à 8. Ce n’est pas un niveau d’alerte : chaque pays a le sien, publié par son observatoire. Pour les consignes, suis l’observatoire et les autorités locales.</p></details>
          <details><summary>Sources et fréquence</summary><p>Éruptions en cours et bulletin hebdomadaire : Smithsonian Institution (Global Volcanism Program), avec l’USGS. Le bulletin paraît chaque semaine${rap ? `, le dernier couvre la semaine finie le ${jourL(rap, true)}` : ''}. Embellie le relit toutes les heures${mm ? ` (dernière lecture le ${mm.getDate() === 1 ? '1er' : mm.getDate()} ${MOIS[mm.getMonth()]} à ${mm.getHours()}${NB}h${NB}${String(mm.getMinutes()).padStart(2, '0')})` : ''} : ce n’est pas un suivi en temps réel, et un volcan absent de la liste n’est pas forcément calme.</p><p>Fond du globe : Natural Earth, via QGIS. Les images sont des illustrations générées, pas des photos des éruptions.</p><a class="vx-link" href="https://volcano.si.edu/" target="_blank" rel="noopener">Global Volcanism Program ↗</a></details></section>
        <a href="#seismes" class="vx-quake">Explorer les séismes <span aria-hidden="true">→</span></a>
        <p class="vx-end">Source : Smithsonian Institution et USGS · Illustrations générées</p></div>
      ${fen && html`<${Fenetre} cle=${fen.t + (fen.v ? fen.v.id : '')} nom=${fen.t === 'fiche' ? fen.v.n : fen.t === 'loupe' ? 'Trouver un volcan' : fen.t === 'ville' ? 'Choisir une ville' : 'Volcans de cette zone'} ferme=${ferme}>
        ${fen.t === 'fiche' ? html`<${Fiche} v=${fen.v} V=${V} km=${km} rap=${rap} localise=${localise} ferme=${ferme}/>` : fen.t === 'loupe' ? html`<${Loupe} T=${[...L, ...F.filter(v => v.st === 'fr')]} ouvre=${ouvre}/>` : fen.t === 'groupe' ? html`<div class="vx-pad"><h2>Dans cette zone</h2>${fen.l.map(v => html`<${Ligne} key=${v.id} v=${v} ouvre=${ouvre}/>`)}</div>`
          : html`<${Ville} pick=${v => { const W = { nom: v.nom, la: +v.la, lo: +v.lo }; setV(W); setFen(null); if (fen.tri) setTri('distance'); else filtre('near', W); }}/>`}<//>`}</main>`;
  };
};
