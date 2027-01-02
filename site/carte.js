// moteur de carte : les valeurs du modèle sont interpolées puis coloriées par la carte graphique
// palettes communes du site (accueil et Cartes des modèles ; mêmes classes dans outils/cartes_modeles_rendu.py, branche main) : une couleur par palier,
// a = début, pas = largeur d'un palier. Température : −20 à 40 °C par 2 °C, vrai changement de teinte à 0 °C (bleu pâle / vert d'eau).
// Vent et rafales : 0 à 180 km/h par 10 km/h, palette façon Windy (presque blanc au calme, bleus clairs jusqu'à 40 km/h, couleurs vives ensuite), cassures nettes à 50 (rafales fortes), 70 (vent fort, VF d'app.js) et 100 km/h.
window.EMB_PAL = { t: { a: -20, pas: 1, c: ['#40125E', '#461569', '#4C1874', '#521B7F', '#581E8A', '#592193', '#55269B', '#502AA4', '#4C2FAC', '#4834B4', '#433CBC', '#3D46C4', '#3852CC', '#325CD4', '#2F6ADB',
  '#2F78E1', '#2F88E7', '#3A99EC', '#52AEF0', '#83CAF4', '#A9DDF7', '#1FA08A', '#2EAC79', '#3DB868', '#5CC25B', '#7BCB4E', '#9ED246', '#C2DA3E', '#DBDC3C', '#F4DE3A',
  '#F6D036', '#F8C232', '#F8B230', '#F7A22E', '#F4922C', '#F2812B', '#EF732B', '#EB662B', '#E8582B', '#E24E2D', '#DC442F', '#D63A31', '#CE3534', '#C73037', '#C02B3A',
  '#B8263D', '#B12440', '#AA2243', '#A32046', '#9C1E49', '#951C4C', '#8E1B4F', '#861A51', '#7F1854', '#771756', '#701659', '#681558', '#611456', '#591255', '#521153'] },
  // vent : palette façon Windy (demande de Raph : « un fond coloré selon la puissance du vent » ; puis « en blanc le fond quand il n'y a pas de vent ») : presque blanc au calme,
  // bleus clairs qui se renforcent jusqu'à 40 km/h, puis cassures nettes aux seuils du site : vert-jaune dès 50 km/h (rafales fortes), orange dès 70 (vent fort), rouge cramoisi dès 100 (très fort), violets au-delà
  v: { a: 0, pas: 10, c: ['#F8FAFD', '#E1ECF7', '#C2DAF0', '#9CC2E6', '#6FA3D6', '#8CC84B', '#D9D23F', '#F4A63A', '#EF8030', '#E1572E', '#C8303F', '#AB2350', '#8E2163', '#7A2778', '#87389A', '#A055BB', '#BC77D6', '#D79DEB'] } };
// en points d'une palette continue [valeur, couleur], deux par palier (aplats nets), et en dégradé CSS à paliers pour les légendes
window.EMB_PAL.pts = P => P.c.flatMap((c, k) => [[P.a + k * P.pas, c], [P.a + (k + 1) * P.pas, c]]);
window.EMB_PAL.css = P => P.c.map((c, k) => `${c} ${(k / P.c.length * 100).toFixed(2)}% ${((k + 1) / P.c.length * 100).toFixed(2)}%`).join(',');
const MOTEUR = (() => {
// base64 -> octets (images des cartes) : boucle simple, environ 40 fois plus rapide que Uint8Array.from(atob(s), x => x.charCodeAt(0)), même résultat
const b64o = s => { const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i); return u; };
// décodage hors du fil principal (lecture fluide de la carte) : un ou deux workers lisent les paquets (JSON + base64 -> images webp) et décodent les images
// en octets bruts (canal rouge, ou RGBA), prêts à être envoyés à la carte graphique par bandes (Carte.pompe) ; avant, base64, décodage et envoi d'une image entière
// se faisaient d'un bloc sur le fil principal à chaque changement d'heure (50 à 100 ms sur un téléphone modeste, à-coups pendant la lecture). Sans worker ou
// sans OffscreenCanvas (vieux navigateurs), ou si les décodages y échouent tous, on garde l'ancien chemin (image décodée par createImageBitmap, envoyée d'un bloc)
const WSRC = `onmessage = async e => { const m = e.data; try {
  if (m.op === 'lot') { const j = JSON.parse(await m.b.text()), L = []; for (const k in j) { const t = atob(j[k]), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i); L.push([+k, new Blob([u], { type: 'image/webp' })]); } postMessage({ id: m.id, L }); return; }
  if (m.op === 'pts') { const im = await createImageBitmap(m.b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = im.width, hp = w * .625, c = new OffscreenCanvas(1, 1), x = c.getContext('2d', { willReadFrequently: true }), V = m.P.map(q => { x.clearRect(0, 0, 1, 1); x.drawImage(im, -Math.max(0, Math.min(w - 1, Math.floor(q[0] * w))), -Math.max(0, Math.min(Math.round(hp) - 1, Math.floor(q[1] * hp)))); return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }); im.close(); postMessage({ id: m.id, V }); return; }
  const O = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; if (m.rs) { O.resizeWidth = m.rs[0]; if (m.rs[1]) O.resizeHeight = m.rs[1]; O.resizeQuality = 'medium'; }
  const im = await (m.cr ? createImageBitmap(m.b, m.cr[0], m.cr[1], m.cr[2], m.cr[3], O) : createImageBitmap(m.b, O)), w = im.width, h = im.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, w, h).data; let px; if (m.c === 4) px = new Uint8Array(d.buffer); else { px = new Uint8Array(w * h); for (let i = 0, j = 0; i < px.length; i++, j += 4) px[i] = d[j]; }
  postMessage({ id: m.id, w, h, px }, [px.buffer]); } catch (x) { postMessage({ id: m.id, err: String(x && x.message || x) }); } };`;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || /[?&]iosmem=1(&|$)/.test(location.search);   // ?iosmem=1 : réglages iPhone sur un ordinateur (essais)
let WK = (() => { try { if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || /[?&]sansworker=1(&|$)/.test(location.search)) return null;
  const u = URL.createObjectURL(new Blob([WSRC], { type: 'text/javascript' })), P = { w: [], n: [], cb: new Map(), id: 0, ok: 0, ko: 0 }, nw = IOS ? 1 : Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1));   // un cœur laissé au fil principal
  for (let i = 0; i < nw; i++) { const w = new Worker(u); w.onmessage = e => { const m = e.data, c = P.cb.get(m.id); if (!c) return; P.cb.delete(m.id); P.n[i]--; c(m); };
    w.onerror = () => { for (const [id, c] of P.cb) if (c.w === i) { P.cb.delete(id); P.n[i]--; c({ err: 'worker' }); } }; P.w.push(w); P.n.push(0); } return P; } catch (e) { return null; } })();
// message au worker le moins chargé ; réponse { err } ou le résultat
const wEnvoie = m => new Promise(ok => { const P = WK; let i = 0; for (let k = 1; k < P.w.length; k++) if (P.n[k] < P.n[i]) i = k; const id = ++P.id, c = r => ok(r); c.w = i; P.cb.set(id, c); P.n[i]++; P.w[i].postMessage(Object.assign(m, { id })); });
// image décodée en octets bruts : DEC.get(id) = { w, h, px, b (image source), vu } ; DECA[id] : en cours ; au plus 2 décodages par worker à la fois, les demandes
// sont refaites à chaque image dessinée (les plus urgentes d'abord) ; mémoire bornée (DECMAX octets, les moins récemment utilisées partent)
// iPhone et iPad (21/12) : Safari ferme la page qui dépasse sa mémoire (« Un problème est survenu à plusieurs reprises », l'appli recharge en boucle
// quand la carte animée est à l'écran) : moins d'heures gardées décodées et moins de textures d'avance ; ailleurs, rien ne change
// iPhone et iPad (22/12, vidéo pour Apple : en Prévision la page se rechargeait et l'animation revenait en arrière) : une image de nuages ou de pluie ouverte en entier pèse
// 23 à 25 Mo, trois fois pendant son décodage, et jusqu'à 4 se décodaient ensemble. Maintenant : un seul décodage à la fois, et images réduites en largeur (RLARG ; nuages
// à 750 px comme en mode Observé, pluie à 1500 px comme le radar), soit ≈ 5,6 Mo par heure au lieu de 13. Hauteur en proportion : les panneaux empilés gardent leur place
const RLARG = IOS ? { nuages: 800, pluie: 1600, vent: 640 } : {};
const DEC = new Map(), DECA = {}, DECMAX = IOS ? 4e7 : 12e7; let DECO = 0, DECN = 0;
const decB = (id, b, o, ko) => { const e = DEC.get(id); if (e && e.b === b) { e.vu = performance.now(); return e; } if (e) { DECO -= e.px.length; DEC.delete(id); }
  if (!WK || !b || DECA[id] || DECN >= (IOS ? 1 : 2 * WK.w.length)) return null; DECA[id] = 1; DECN++;
  wEnvoie(Object.assign({ op: 'img', b, c: 1 }, o)).then(m => { DECN--; delete DECA[id]; const P = WK;
    if (m.err) { if (P) { P.ko++; if (!P.ok && P.ko >= 4) { WK = null; console.warn('Embellie : décodage hors du fil principal indisponible (' + m.err + '), ancien chemin'); } } if (ko) ko(m.err); dit(); return; }
    if (P) P.ok++; const v = { w: m.w, h: m.h, px: m.px, b, vu: performance.now() }; DEC.set(id, v); DECO += v.px.length;
    if (DECO > DECMAX) { const L = [...DEC.entries()].sort((x, y) => x[1].vu - y[1].vu); for (const [k, x] of L) { if (DECO <= DECMAX * .85) break; if (k === id) continue; DEC.delete(k); DECO -= x.px.length; } } dit(); }); return null; };
const VS = `#version 300 es
in vec2 a; uniform vec4 vue; out vec2 p; out float hb; void main(){ hb = step(.0005, max(max(-vue.x, vue.x+vue.z-1.), max(-vue.y, vue.y+vue.w-1.))); p = vue.xy + (a*.5+.5)*vec2(1.,-1.)*vue.zw + vec2(0.,vue.w); gl_Position = vec4(a,0.,1.); }`;
// fond de la carte Observé : teintes d'altitude version C (choix de Raph, 17/12 : vert en plaine, brun en montagne) ; ?fond=0 pour l'ancien fond
const FOBS = (new URLSearchParams(location.search).get('fond') || 'C').toUpperCase();
const HYP0 = `  vec3 c = z < 300. ? mix(vec3(.875,.914,.835), vec3(.902,.925,.820), z/300.) : z < 800. ? mix(vec3(.902,.925,.820), vec3(.937,.922,.800), (z-300.)/500.) : z < 1400. ? mix(vec3(.937,.922,.800), vec3(.910,.851,.737), (z-800.)/600.)
    : z < 2100. ? mix(vec3(.910,.851,.737), vec3(.835,.757,.667), (z-1400.)/700.) : z < 2900. ? mix(vec3(.835,.757,.667), vec3(.800,.765,.737), (z-2100.)/800.) : mix(vec3(.800,.765,.737), vec3(.965,.965,.975), clamp((z-2900.)/900.,0.,1.));
  c *= .60+.40*clamp(sh,0.,1.35); return mix(vec3(.812,.871,.910), c, terre); }`;
const HYPF = { C: `const int NH = 10; float ZH[10] = float[10](0.0,150.0,400.0,700.0,1000.0,1400.0,1900.0,2500.0,3100.0,3800.0); vec3 CH[10] = vec3[10](vec3(0.651,0.800,0.569),vec3(0.725,0.831,0.616),vec3(0.827,0.875,0.671),vec3(0.918,0.894,0.702),vec3(0.902,0.820,0.643),vec3(0.839,0.714,0.576),vec3(0.753,0.631,0.533),vec3(0.702,0.643,0.604),vec3(0.824,0.808,0.792),vec3(0.965,0.965,0.965)); vec3 c = CH[0]; for (int i = 1; i < NH; i++) c = mix(c, CH[i], clamp((z-ZH[i-1])/(ZH[i]-ZH[i-1]), 0., 1.)); c *= .56+.44*clamp(sh,0.,1.38); return mix(vec3(0.702,0.816,0.894), c, terre); }`, A: `const int NH = 10; float ZH[10] = float[10](0.0,150.0,400.0,700.0,1000.0,1400.0,1900.0,2500.0,3100.0,3800.0); vec3 CH[10] = vec3[10](vec3(0.553,0.749,0.451),vec3(0.651,0.796,0.514),vec3(0.788,0.851,0.584),vec3(0.910,0.875,0.627),vec3(0.886,0.776,0.549),vec3(0.804,0.635,0.459),vec3(0.690,0.525,0.404),vec3(0.620,0.545,0.498),vec3(0.784,0.765,0.749),vec3(0.969,0.969,0.976)); vec3 c = CH[0]; for (int i = 1; i < NH; i++) c = mix(c, CH[i], clamp((z-ZH[i-1])/(ZH[i]-ZH[i-1]), 0., 1.)); c *= .52+.48*clamp(sh,0.,1.4); return mix(vec3(0.663,0.800,0.890), c, terre); }`, B: `const int NH = 10; float ZH[10] = float[10](0.0,150.0,400.0,700.0,1000.0,1400.0,1900.0,2500.0,3100.0,3800.0); vec3 CH[10] = vec3[10](vec3(0.729,0.839,0.663),vec3(0.784,0.863,0.698),vec3(0.859,0.894,0.737),vec3(0.925,0.906,0.761),vec3(0.914,0.851,0.718),vec3(0.871,0.776,0.671),vec3(0.808,0.714,0.639),vec3(0.769,0.725,0.690),vec3(0.859,0.847,0.827),vec3(0.961,0.957,0.953)); vec3 c = CH[0]; for (int i = 1; i < NH; i++) c = mix(c, CH[i], clamp((z-ZH[i-1])/(ZH[i]-ZH[i-1]), 0., 1.)); c *= .60+.40*clamp(sh,0.,1.35); return mix(vec3(0.749,0.839,0.902), c, terre); }` };
const FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D A,B,F,T,J,N,P,C,D,Q,TA,TB,PA,PB,FP; uniform float u,uv,n,n2,cs,ox,ut,nt,tm,px,wp,up,fpo,fph; uniform int L; uniform float rc, pn, ty, ob, oc, ap, ng, no, uo, xe, fn, mes; uniform sampler2D TY; uniform vec2 fl,sol;
// nouvelle page Cartes (site/pages/carte2.js ; G.v2) : v2 = 1 : palette PC (7 couleurs de pluie puis 7 de neige, mêmes repères que la légende), nuv : nuages visibles,
// opv : opacité de la couche météo (jamais du fond), jfo : fond forcé (0 nuit, 1 jour, négatif : soleil de l'heure affichée), vmo : vent moyen au lieu des rafales
uniform vec2 rT, rJ;   // fonds fins au zoom (Carte.reliefFin) : coordonnées de la carte -> fenêtre de tuiles
uniform float v2, nuv, opv, jfo, vmo, chu, mq, plat;   // plat = 1 : fond sombre uni (cumuls et neige en cm), le même que celui des anciennes couches Cumul et Neige
   // mq = 1 : couleurs de la maquette (essai ?couleurs=maquette) ; 0 : échelles du site
uniform vec3 PC[21];   // chu : chutes de neige en cm/h (couleurs 14 à 20)
// cm de neige fraîche par mm d'eau selon la température (table du site : neigesol.js), et place sur la légende des chutes (0,1 · 1 · 2 · 5 · 10 cm/h)
float cmm(float t){ return t < -8. ? mix(1.5,1.25,clamp((t+15.)/7.,0.,1.)) : t < -3. ? mix(1.25,1.,(t+8.)/5.) : t < 0. ? mix(1.,.75,(t+3.)/3.) : mix(.75,.6,min(t,1.)); }
float rch(float s){ return s < 1. ? max(0.,s-.1)/3.6 : s < 2. ? .25+(s-1.)*.25 : s < 5. ? .5+(s-2.)/12. : min(1.,.75+(s-5.)/20.); }
float ri2(float x){ float v = .06*exp(6.907755*x); return v < 1. ? .025+.225*v : v < 2.5 ? .25+(v-1.)/6. : v < 5. ? .5+(v-2.5)/10. : min(1., .75+(v-5.)/20.); }
vec3 palC(float x, int o){ float z = clamp(ri2(x),0.,1.)*6.; int j = int(min(floor(z),5.)); return mix(PC[o+j], PC[o+j+1], z-float(j)); }
#define VAR 1

const float GRC = 3., GRD = .62, GRR = .3, GR = .7;   // grain de la neige : case (px d'écran), part des cases sans point, rayon du point (en case), force du blanc
float hs(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
vec2 hs2(vec2 q){ return vec2(hs(q), hs(q+17.3)); }
// température au sol, recalée sur le relief fin (comme la couche Température)
// (1/1/2027, Raph, dimanche 7 h : carrés de pluie au milieu de la neige) la compression des deux images (température, relief) laisse des carrés d'un ou deux crans, invisibles en couleurs mais pas
// quand 1 °C sépare la pluie de la neige : température lissée là où elle varie peu (plaine, plateau ; en montagne, rien ne change), relief lissé et sans les écarts de moins de ~40 m (du bruit en plaine)
float tx0(vec2 q){ vec2 m = vec2(clamp(q.x,.0006,.9994), clamp(q.y,.0006,.9994)/nt); return mix(texture(TA, m).r, texture(TB, m).r, ut); }
float tC(float terre){ float c = tx0(p), b0 = c*255./3.6-25.-(texture(T,(p)*rT).g*255.-128.)*6.*.0065*terre; if (b0 > 5.5 || b0 < -3.5) return b0;   // loin de la limite : rien à lisser
  vec2 s = vec2(textureSize(TA,0)), e = 2.4/vec2(s.x, s.y/nt), w = vec2(5.*e.x/2.4,0.), y = vec2(0.,5.*e.y/2.4), h = 1.5/(rT.x > 1.001 ? vec2(4096.,2560.) : vec2(textureSize(T,0))); float a = tx0(p+e), b = tx0(p-e), d = tx0(p+vec2(e.x,-e.y)), f = tx0(p+vec2(-e.x,e.y)), g1 = tx0(p+w), g2 = tx0(p-w), g3 = tx0(p+y), g4 = tx0(p-y);
  float mx = max(max(max(a,b),max(d,f)),c), mn = min(min(min(a,b),min(d,f)),c), m5 = (c+a+b+d+f)/5., mX = max(mx,max(max(g1,g2),max(g3,g4))), mN = min(mn,min(min(g1,g2),min(g3,g4)));
  float x = mix(mix((m5*5.+g1+g2+g3+g4)/9., m5, smoothstep(.016,.036,mX-mN)), c, smoothstep(.014,.032,mx-mn))*255./3.6-25., r = (texture(T,(p)*rT).g*2.+texture(T,(p+h)*rT).g+texture(T,(p-h)*rT).g+texture(T,(p+vec2(h.x,-h.y))*rT).g+texture(T,(p+vec2(-h.x,h.y))*rT).g)/6.*255.-128.;
  return x - sign(r)*max(0., abs(r)-7.*(1.-smoothstep(8.,30.,abs(r))))*6.*.0065*terre; }
// part de neige (même règle que le site : tout en neige sous -0,5 °C, moitié à +1 °C)
float neigeF(float terre){ if (nt < .5) return 0.; return clamp((2.5 - tC(terre))/3., 0., 1.); }
// neige façon Météociel (Raph, 19/12 : on ne distinguait pas les nuances du violet) : rose clair (faible, < 0,5 mm d'eau/h ≈ 0,5 cm/h), rose franc (modérée, 0,5 à 2),
// fuchsia (forte, dès 2 : seuil du picto « Forte neige »), framboise puis pourpre (très forte, dès 5) ; même échelle x que la pluie. Légende : .nsw (site.css), Modèles : PNJ
vec3 palN(float x){ vec3 a = vec3(.953,.737,.851), b = vec3(.941,.604,.796), c = vec3(.918,.471,.722), d = vec3(.863,.29,.608), e = vec3(.722,.122,.447), f = vec3(.557,.078,.341), g = vec3(.369,.055,.227);
  return x < .307 ? mix(a,b,smoothstep(.085,.307,x)) : x < .407 ? mix(b,c,smoothstep(.307,.407,x)) : x < .508 ? mix(c,d,smoothstep(.407,.508,x)) : x < .64 ? mix(d,e,smoothstep(.508,.64,x)) : x < .799 ? mix(e,f,smoothstep(.64,.799,x)) : mix(f,g,smoothstep(.799,1.,x)); }
// scintillement : quelques points brillants fixes à l'écran, qui respirent
float paillette(){ return 0.; vec2 c = floor(gl_FragCoord.xy/3.); float h = hs(c); if (h < .965) return 0.; return (.55+.45*sin(tm*2.3+h*40.)) * (1.-smoothstep(.0,1.6,length(fract(gl_FragCoord.xy/3.)-.5)*3.)); }
// grain blanc de la neige (Raph, 19/12 : léger, la neige doit rester rose ; repère aussi la neige pour les daltoniens, qui la confondraient avec la pluie bleue) :
// points fins posés sur la carte (ils suivent les déplacements de la vue, rien ne scintille), un sur ~3 cases de 3 px d'écran ; la taille des cases suit le zoom par paliers ×2
// (motif stable entre deux paliers). Quelques calculs par point d'écran, aucune texture lue. Mélange : voir GR, au plus ~10 % de la surface blanchie.
float grain(){ float s = exp2(floor(log2(px)+.5))*GRC; vec2 q = p/(s*vec2(1.,1.6)), c = floor(q), o = hs2(c)*.5+.25; return step(GRD,hs(c+9.))*(1.-smoothstep(GRR*.55,GRR,length(fract(q)-o))); }
// flocons qui tombent (animés pendant la lecture)
float flocons(){ return 0.; float s = 0.; for (int i=0;i<2;i++){ float k = 18.+float(i)*10.; vec2 fc = gl_FragCoord.xy + vec2(sin(tm*.45+float(i))*3., tm*(6.+float(i)*3.)); vec2 c = floor(fc/k), f = fract(fc/k); vec2 o = hs2(c+float(i)*31.)*.7+.15; float r = (.8+float(i)*.3)/k; s += (1.-smoothstep(r*.35, r, length(f-o))) * step(.58, hs(c+5.)); } return s; }

float g(sampler2D s, vec2 q, float k, float m){ q = clamp(q, vec2(.0006), vec2(.9994)); return texture(s, vec2(q.x, (k+q.y)/m)).r; }
float g(sampler2D s, vec2 q, float k){ return g(s,q,k,n); }
// mouvement à l'instant affiché (s = 0 : pluie, au temps u ; s = 1 : nuages, au temps uv) : xy = déplacement appliqué à l'image A, zw = à l'image B (d - xy, d = déplacement de l'heure, rouge)
// fl.x = 1 (prévision préparée par prepFlux) : vitesse continue d'une heure à l'autre, trajectoire d'Hermite entre la vitesse à l'heure pile (vert) et à l'heure suivante (bleu) ;
// à t = 0 on retombe exactement sur A et à t = 1 sur B ; fl.x = 0 (mouvement observé, ou flux.webp brut) : vitesse constante dans l'heure, comme avant
vec4 f(float s){ vec2 q = vec2(p.x*.5, (s+p.y)*.5), m = vec2(.5/224.,.5/140.); q = vec2(clamp(q.x,m.x,.5-m.x), clamp(q.y, s*.5+m.y, s*.5+.5-m.y)); vec2 sc = fl.y/vec2(2250.,1406.); vec4 a = texture(F,q), b = texture(F,q+vec2(.5,0.));
  vec2 d = (vec2(a.r, b.r)*255.-128.)*sc; float t = s < .5 ? u : uv; if (fl.x < .5) return vec4(d*t, d*(1.-t));
  vec2 v0 = (vec2(a.g, b.g)*255.-128.)*sc, v1 = (vec2(a.b, b.b)*255.-128.)*sc; float t2 = t*t, t3 = t2*t; vec2 D = (t3-2.*t2+t)*v0 + (3.*t2-2.*t3)*d + (t3-t2)*v1; return vec4(D, d-D); }
// xe > 0 : nuages observés prolongés au-delà de la dernière image (uv = 0, d.zw = mouvement du dernier intervalle) : la dernière image glisse de xe intervalles
float v(vec4 d, vec2 q, float k){ if (xe > 0.) return g(A,q-d.zw*xe,k); return mix(g(A,q-d.xy,k), g(B,q+d.zw,k), uv); }
// pluie AROME-PI au quart d'heure (PA, PB : panneau pluie seul ; FP : tuile de mouvement de PA vers PB), mêlée à la prévision avec le poids wp
// EP : déplacements de PA (xy) et de PB (zw) à l'instant up ; fph = 1 (mouvement préparé par prepPi : vitesses aux quarts d'heure en vert et bleu) : trajectoire d'Hermite,
// sans saut de vitesse d'un quart d'heure à l'autre, PA retrouvée exactement à up = 0 et PB à up = 1 ; fph = 0 : vitesse constante, comme avant
vec4 EP; vec4 fpi(){ vec2 m = vec2(.5/224.,.5/70.), q = clamp(vec2(p.x*.5, p.y), m, vec2(.5-m.x, 1.-m.y)); vec4 a = texture(FP,q), b = texture(FP,q+vec2(.5,0.)); vec2 s = fpo/vec2(2250.,1406.), d = (vec2(a.r,b.r)*255.-128.)*s;
  if (fph < .5) return vec4(d*up, d*(1.-up)); vec2 v0 = (vec2(a.g,b.g)*255.-128.)*s, v1 = (vec2(a.b,b.b)*255.-128.)*s; float t2 = up*up, t3 = t2*up; vec2 D = (t3-2.*t2+up)*v0 + (3.*t2-2.*t3)*d + (t3-t2)*v1; return vec4(D, d-D); }
float gp(sampler2D s, vec2 q){ return texture(s, clamp(q, vec2(.0006), vec2(.9994))).r; }
float pis(vec2 q){ return mix(gp(PA,q-EP.xy), gp(PB,q+EP.zw), up); }
// part de neige donnée par AROME-PI (canal vert) : remplace la règle des températures, en proportion du poids d'AROME-PI
float sfx0(float terre){ if (ty > .5) return texture(TY, clamp(p, vec2(.0006), vec2(.9994))).g; float a = neigeF(terre); if (pn < .5 || wp <= 0.) return a; float b = mix(texture(PA, clamp(p-EP.xy, vec2(.0006), vec2(.9994))).g, texture(PB, clamp(p+EP.zw, vec2(.0006), vec2(.9994))).g, up); return mix(a, b, wp); }
// neige vue par les stations (mode Observé, images radar : PA et PB sont alors libres) : deux heures de l'historique (obsc_ne_hHH.webp), fondues (uo)
float sfx(float terre){ float a = sfx0(terre); if (no > .5) { vec2 q = clamp(p, vec2(.0006), vec2(.9994)); a = max(a, mix(texture(PA, q).g, texture(PB, q).g, uo)); } return a; }
// pluie verglaçante possible (canal bleu d'AROME-PI ; mode Observé : carte « type partout » du run le plus proche), en proportion du poids d'AROME-PI
float vgx(){ vec2 m = vec2(.0006), M = vec2(.9994); if (ty > .5) return texture(TY, clamp(p, m, M)).b; if (pn < .5 || wp <= 0.) return 0.; return mix(texture(PA, clamp(p-EP.xy, m, M)).b, texture(PB, clamp(p+EP.zw, m, M)).b, up)*wp; }
// rendu discret : voile rose et fines hachures obliques, seulement là où la pluie est dessinée (a : opacité de la pluie)
vec3 hach(vec3 c, float a){ float v = smoothstep(.35,.65,vgx())*a; if (v <= 0.) return c; float s = 1.-smoothstep(.7,1.6,abs(mod(gl_FragCoord.x+gl_FragCoord.y, 7.)-3.5)); return mix(c, vec3(.93,.30,.58), v*(.16+.5*s)); }
float rr(vec4 e, vec2 q){ if (wp >= 1.) return pis(q); float c = mix(g(C,q-e.xy,0.,n2), g(D,q+e.zw,0.,n2), u); return wp > 0. ? mix(c, pis(q), wp) : c; }
float vr(vec4 d, vec2 q){ if (wp >= 1.) return pis(q); float c = v(d,q,0.); return wp > 0. ? mix(c, pis(q), wp) : c; }
// lisse les paliers de compression sans toucher aux vrais contrastes
float doux(sampler2D s, float seuil){ float c = g(s,p,0.), m = c*2.; vec2 e = vec2(1./1600.,1./1000.)*3.2; for(int i=0;i<8;i++){ float a = float(i)*.7854, q = i%2==0?1.:2.; m += g(s,p+vec2(cos(a),sin(a))*e*q,0.); } m/=10.; return mix(m,c,smoothstep(seuil*.6,seuil*1.6,abs(c-m))); }
// température à paliers : là où le champ varie doucement (mer, plaines), lissage plus large (anneaux de 2,6 et 5,2 points) pour que la limite d'un palier
// ne suive pas les crans de 0,28 °C de l'image ; les vrais contrastes (côtes, fronts, relief) gardent la valeur de doux()
float douxT(sampler2D s){ float d = doux(s,.0075), m = 0.; vec2 e = vec2(1./1600.,1./1000.); for (int i=0;i<12;i++){ float a = float(i)*1.0472 + (i<6 ? 0. : .5236), r = i<6 ? 2.6 : 5.2; m += g(s,p+vec2(cos(a),sin(a))*e*r,0.); }
  m = (m + d*4.)/16.; return mix(m, d, smoothstep(.0035,.009,abs(d-m))); }
vec3 pal(float x){ return texture(P, vec2(clamp(x,.002,.998),.5)).rgb; }
// mode Observé des couches Température et Vent (oc = 1) : part mesurée (canal vert du 1er panneau : 1 près d'une station, 0 sans station à moins de 40-50 km)
// et fond neutre (gris) là où rien n'est mesuré : mer, pays voisins, trous du réseau
float couv(){ vec2 q = clamp(p, vec2(.0006), vec2(.9994)); return smoothstep(.02,.98,texture(A, vec2(q.x, q.y/n)).g); }
vec3 gris(float terre, float sh){ vec3 c = mix(vec3(.70,.75,.80), vec3(.84,.85,.86)*(.62+.38*sh), terre);   // fines hachures obliques sur terre : « pas de mesure », à ne pas confondre avec le blanc du vent calme
  float h = 1.-smoothstep(.5,1.3,abs(mod(gl_FragCoord.x-gl_FragCoord.y, 10.)-5.)); return mix(c, c*.82, h*terre); }
// mode Observé : fond de relief en teintes d'altitude (hypso.webp dans J : altitude / 4 700 m), sobre, ombré par le relief fin ; les étiquettes des stations, colorées, passent devant
vec3 hyp(float terre, float sh){ float z = texture(J, clamp(p, vec2(.0006), vec2(.9994))*rJ).r*4700.;
${HYPF[FOBS] || HYP0}
// part non mesurée (aucune station à moins de 40-50 km : pays voisins, mer, trous du réseau) : voile gris et fines hachures
vec3 nonMes(vec3 c, float cv, float terre){ float h = 1.-smoothstep(.5,1.3,abs(mod(gl_FragCoord.x-gl_FragCoord.y, 10.)-5.)); vec3 g = mix(c, vec3(dot(c,vec3(.3,.59,.11)))*vec3(.97,.98,1.), .75)*.97; g = mix(g, g*.86, h*terre); return mix(g, c, ${FOBS ? 'max(cv, 1.-terre)' : 'cv'}); }
// palette à paliers (n classes sur la texture P) : t = position en classes ; bord adouci sur un pixel d'écran, sans escalier
vec3 palier(float t, float n){ float k = floor(t), f = t-k, e = max(fwidth(t),1e-4)*.8; vec3 c = pal((k+.5)/n);
  c = mix(c, pal((k+1.5)/n), .5*smoothstep(1.-e,1.,f)); return mix(c, pal((k-.5)/n), .5*(1.-smoothstep(0.,e,f))); }
// jour ou nuit, point par point : hauteur réelle du soleil, la nuit avance d'est en ouest
float jour(){ if (v2 > .5 && jfo >= 0.) return jfo; float lon = radians(-12.6+p.x*EMPL), lat = 2.*atan(exp(radians(60.2789-p.y*EMPL*.625)))-1.5708, ha = radians((sol.x-12.)*15.)+lon; float e = sin(lat)*sin(sol.y)+cos(lat)*cos(sol.y)*cos(ha); return smoothstep(-.15,.06,e); }
// nuages vus de l'espace : blancs, en volume (lumière du nord-ouest), bords cotonneux, voiles d'altitude fibreux ; translucides pour laisser deviner le sol
float hc(vec2 q){ vec3 r = fract(q.xyx*.1031); r += dot(r, r.yzx+33.33); return fract((r.x+r.y)*r.z); }
float vn(vec2 q){ vec2 i = floor(q), w = fract(q); w = w*w*(3.-2.*w); return mix(mix(hc(i),hc(i+vec2(1.,0.)),w.x), mix(hc(i+vec2(0.,1.)),hc(i+vec2(1.,1.)),w.x), w.y); }
float fb(vec2 q){ return vn(q)*.62 + vn(q*2.17+vec2(7.3,1.9))*.38 - .5; }
float apl(float x){ float e = max(fwidth(x)*.7,.0012); return mix(mix(.66,.84,smoothstep(.17-e,.17+e,x)), .95, max(mes, smoothstep(.25-e,.25+e,x))); }   // prévision : bruine (< 0,35 mm/h) plus légère ; radar (mes = 1) : tout opaque
// pluie en paliers francs (Raph, 31/12 : les dégradés et la pluie faible transparente faisaient flou) : couleurs de la légende, prises au milieu de chaque palier ; bord adouci sur un pixel d'écran
vec3 pcl(sampler2D S, float x){ float B[15] = float[15](.085,.17,.25,.33,.407,.46,.507,.575,.64,.69,.7406,.807,.8733,.9413,1.); int k = 0; for (int i=1;i<14;i++) if (x > B[i]) k = i; float m = (B[k]+B[k+1])*.5, e = max(fwidth(x)*.7,.0012); int q = x < m ? max(k-1,0) : min(k+1,13); float b = x < m ? B[k] : B[k+1], t = q == k ? 0. : .5*(1.-smoothstep(0.,e,abs(x-b))); return mix(texture(S, vec2(m,.5)).rgb, texture(S, vec2((B[q]+B[q+1])*.5,.5)).rgb, t); }
vec3 cl3(vec4 d, vec2 q){ vec3 c = vec3(v(d,q,0.), v(d,q,1.), v(d,q,2.)); if (ob > .5) c.x = max(c.x, c.y*.85); if (rc > 0. && L==4) { float z = rr(f(0.), q); c.x = max(c.x, smoothstep(.02,.3,z)*.8); c.y = max(c.y, smoothstep(.2,.55,z)*.75); } return c; }   // pas de pluie sous un ciel clair : la pluie affichée (AROME-PI ou prévision) épaissit les nuages au-dessus d'elle
float cv(vec3 c){ return 1.-(1.-.95*smoothstep(.16,.5,c.x))*(1.-.86*smoothstep(.16,.58,c.y)); }
// épaisseur : bas + moyens + sommets froids (infrarouge) là où il y a des nuages
float ep(vec3 c){ float cov = 1.-(1.-c.x)*(1.-c.y); return clamp(.45*c.x + .3*c.y + .5*smoothstep(.22,.6,c.z)*cov, 0., 1.); }
vec4 nuage(vec4 d, float jo){ vec2 e = vec2(1./1600.,1./1000.)*3.4; vec3 c0 = cl3(d,p), x1 = cl3(d,p+vec2(e.x,0.)), x2 = cl3(d,p-vec2(e.x,0.)), y1 = cl3(d,p+vec2(0.,e.y)), y2 = cl3(d,p-vec2(0.,e.y)), m3 = (c0*2.+x1+x2+y1+y2)/6.;
  float bord = smoothstep(0.,.8,mix(g(A,p,3.),g(B,p,3.),uv)); vec2 qn = (p-d.xy)*vec2(1600.,1000.); float nz = fb(qn*.45), ne = fb(qn*.2)-fb(qn*.2+vec2(.25,.25));
  float E = ep(m3), En = E + nz*.16*(1.-.6*E), x = clamp((En-.03)/.97, 0., 1.);
  // opacité progressive : fins ~0,15-0,3, moyens ~0,6-0,65, épais ~0,9
  float cov = 1.-(1.-m3.x)*(1.-m3.y), sh = smoothstep(.12,.42, cov+nz*.3), Ex = E+nz*.12, ab = sh*(.15+.42*smoothstep(.05,.4,Ex)+.4*smoothstep(.38,.78,Ex)), body = smoothstep(.12,.6,E), th = smoothstep(.35,.85,E);
  // modelé : plus bombé sur les épais
  float gx = ep(x1)-ep(x2), gy = ep(y1)-ep(y2); vec3 nr = normalize(vec3(-gx*3.5, -gy*3.5, 1.)); float sd = clamp(dot(nr, normalize(vec3(-1.,-1.,1.2)))/.647-1., -.8, .6)*mix(.5,1.8,th)*body*mix(.35,1.,jo);
  vec3 c = mix(vec3(.965,.975,.99), vec3(1.), smoothstep(.1,.45,E)) + (sd > 0. ? vec3(.1)*sd : vec3(.12,.11,.085)*sd*mix(.5,1.,th)) + ne*.15*body*mix(.3,1.,jo);
  c = mix(c, vec3(.85,.88,.93), smoothstep(.75,1.,E)*.3);   // ombre légère au cœur des nuages les plus épais
  // hauts : voiles en filaments étirés dans le sens du vent, nacrés
  float cold = smoothstep(.3,.58,m3.z); vec2 dr = normalize(d.xy+d.zw+vec2(2e-4,6e-5)), qh = qn; float al = dot(qh,dr), ac = dot(qh,vec2(-dr.y,dr.x));
  float fz = vn(vec2(al*.05, ac*.55)+vec2(fb(qh*.12)*1.6, 0.)), ri = pow(1.-abs(fz*2.-1.), 3.), fz2 = vn(vec2(al*.09, ac*1.1)+vec2(3.7,9.1)), ri2 = pow(1.-abs(fz2*2.-1.), 4.), fi = clamp(ri*.85+ri2*.55,0.,1.);
  float vt = smoothstep(.08,.45, m3.y)*cold*(1.-smoothstep(.3,.7,m3.x)), ah = .45*vt*(.2+.8*fi)*(1.-.6*body);
  float a = (1.-(1.-ab)*(1.-ah))*bord; vec3 ch = mix(vec3(.86,.9,.99), vec3(.97,.975,1.), fi); c = mix(ch, c, ab/max(1.-(1.-ab)*(1.-ah),.001));
  return vec4(clamp(c,0.,1.), a); }
vec3 sol_(){ float jo = jour(); vec3 b = texture(J,p*rJ).rgb; float lum = pow(texture(N,p).r,1.15); vec3 nu = b*vec3(.10,.14,.24)+vec3(.006,.012,.03)+vec3(1.,.78,.46)*lum*1.15; if (VAR>=1) { float hb = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; hb += texture(N,p+vec2(cos(an),sin(an))*px*9.).r; } nu += vec3(1.,.62,.32)*pow(hb/6.,1.4)*.55; nu = mix(nu, nu*vec3(.85,.95,1.25), .5); }
  vec3 cj = mix(nu, b, jo); if (VAR==2) { float tb = exp(-pow((jo-.45)/.2,2.)); cj += vec3(.55,.28,.10)*tb*.35*(.4+.6*b.r); cj = mix(cj, cj*vec3(1.05,.92,.85), tb*.5); } return cj; }
// fond jour et nuit ombré par le relief, sous les aplats de la nouvelle page Cartes (température, vent, stations)
vec3 fond2(){ float tr = smoothstep(.2,.35,texture(T,(p)*rT).b), s2 = texture(T,(p)*rT).r*2.; return sol_()*mix(1., .55+.55*pow(clamp(s2,0.,1.6),1.2), tr*.9); }
// risque d'éclairs : petites croix posées sur une grille fixe à l'écran
vec3 croix(vec3 c, sampler2D a, sampler2D b, float m){ if (m < 1.5 || ox < .5) return c; vec2 fc = gl_FragCoord.xy; float ro = floor(fc.y/cs), of = mod(ro,2.)*.5; vec2 mi = vec2((floor(fc.x/cs-of)+of+.5)*cs, (ro+.5)*cs), l = fc - mi, q = p + dFdx(p)*(mi.x-fc.x) + dFdy(p)*(mi.y-fc.y);
  float x = mix(g(a,q,1.,m), g(b,q,1.,m), u); if (x < .1) return c; float k = smoothstep(.1,.35,x), s = cs*mix(.17,.26,k), d = min(abs(l.x+l.y), abs(l.x-l.y))*.7071, inb = step(max(abs(l.x),abs(l.y)), s);
  c = mix(c, vec3(.05,.06,.09), (1.-smoothstep(1.4,2.4,d))*step(max(abs(l.x),abs(l.y)), s+1.2)*.75); return mix(c, mix(vec3(1.,.87,.42), vec3(1.,.96,.2), k), (1.-smoothstep(.55,1.25,d))*inb); }
vec4 ciel(vec4 d){ float jo = jour(); vec4 c = nuage(d, jo); vec3 k = mix(c.rgb*vec3(.83,.86,.93), c.rgb, jo); if (VAR==2) k = mix(k, k*vec3(.55,.62,.85), (1.-jo)*.35); return vec4(k, c.a); }
in float hb;
void main(){
  EP = wp > 0. ? fpi() : vec4(0.); vec3 t = texture(T,(p)*rT).rgb; float sh = t.r*2., terre = smoothstep(.2,.35,t.b), fr = smoothstep(.6,.85,t.b); vec4 d = f(L==0?0.:1.);
  if (L==0 && ng > .5) { /* couche Neige (choix de Raph : variante A) : où il neige (blanc / bleu glacier selon l'intensité), pluie discrète, zones assez froides pour la neige en voile glacier */
    vec3 oc = mix(vec3(.020,.050,.085), vec3(.030,.085,.130), smoothstep(0.,1.,p.y)); vec3 c = mix(oc, mix(vec3(.105,.150,.185), vec3(.150,.225,.270), fr), terre); float shd = pow(clamp(sh,0.,1.6), 1.35); c *= mix(1., .30+.86*shd, terre); c += vec3(.06,.08,.10)*smoothstep(1.,1.5,sh)*terre;
    /* là où il fait assez froid pour que la neige tombe (sol sous ~1 °C) : voile glacier, d'autant plus franc qu'il fait froid ; liseré blanc fin à la limite sur le relief */
    float tg = nt > .5 ? tC(terre) : 9.; float zn = 1.-smoothstep(-1.5, 1.2, tg); c = mix(c, mix(c, vec3(.62,.78,.95), .55), zn*terre);
    float ed = 1.-smoothstep(0., fwidth(tg)*1.2+.02, abs(tg-1.)); c = mix(c, vec3(.92,.96,1.), ed*.75*terre);
    float x = vr(d,p), e = fwidth(x)*.7+.004, sf = sfx(terre), a = smoothstep(.085-e,.085+e+.03,x), sn = smoothstep(.3,.7,sf);
    c = mix(c, vec3(.38,.50,.62), a*(1.-sn)*mix(.32,.55,smoothstep(.17,.4,x)));   /* pluie : discrète */
    vec3 nc = mix(vec3(.55,.78,.96), vec3(.86,.94,1.), smoothstep(.12,.3,x)); nc = mix(nc, vec3(1.), smoothstep(.3,.55,x));   /* neige : bleu glacier (faible) -> blanc (forte) */
    c = mix(c, nc, a*sn*mix(.62,1.,smoothstep(.15,.35,x)));
    vec2 e2 = px*vec2(6.,6.); float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.35,.7, vr(d,p+vec2(cos(an),sin(an))*e2)); } gw /= 6.; c += vec3(.55,.75,1.)*gw*sn*.18;   /* halo des fortes chutes */
    o = vec4(c,1.); }
  else if (L==0) { vec3 oc = mix(vec3(.010,.040,.075), vec3(.020,.075,.120), smoothstep(0.,1.,p.y)); vec3 c = mix(oc, mix(vec3(.070,.120,.150), vec3(.110,.200,.255), fr), terre); float shd = pow(clamp(sh,0.,1.6), 1.35); c *= mix(1., .28+.86*shd, terre); c += vec3(.05,.07,.09)*smoothstep(1.,1.5,sh)*terre;
    float x = vr(d,p), e = fwidth(x)*.7+.004, s = (floor(x*14.)+.5)/14.; float sf = x > .02 ? sfx(terre) : 0.; vec3 r = pcl(P,x); vec3 rn = mix(palN(x), palN(s), .35); r = mix(r, rn, smoothstep(.25,.75,sf));
    float a = smoothstep(.085-max(fwidth(x)*.7,.002),.085+max(fwidth(x)*.7,.002),x)*apl(x)*opv; vec3 cc = hach(mix(c, r, a), a);
    // liseré pluie / neige
    float ls = 1.-smoothstep(0., fwidth(sf)*1.6+.002, abs(sf-.5)); cc = mix(cc, vec3(1.,.97,1.), ls*a*.8);
    cc += vec3(1.)*paillette()*smoothstep(.5,.9,sf)*a*.55; if (sf > .5) cc = mix(cc, vec3(1.), grain()*smoothstep(.5,.9,sf)*min(a*1.3,1.)*GR);
    if (VAR>=1) { // halo des fortes pluies et cœur d'orage lumineux
      vec2 e2 = px*vec2(7.,7.); float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.5,.85, vr(d,p+vec2(cos(an),sin(an))*e2)); } gw /= 6.; cc += pal(.72)*gw*.22*(1.-a*.5);
      float og = mix(g(A,p,1.,n), g(B,p,1.,n), u); if (n > 1.5) cc += vec3(.95,.25,.85)*smoothstep(.15,.6,og)*.35;
      cc += vec3(.97,.98,1.)*flocons()*smoothstep(.45,.85,sf)*smoothstep(.085,.15,x)*.85; }
    o = vec4(croix(cc, A, B, n),1.); }
  else if (L==1 || L==4) { vec4 c = v2 > .5 && nuv < .5 ? vec4(0.) : ciel(d); vec3 fo = sol_(); float tr = smoothstep(.2,.35,texture(T,(p)*rT).b), sh2 = texture(T,(p)*rT).r*2.; fo *= mix(1., .55+.55*pow(clamp(sh2,0.,1.6),1.2), tr*.9);
    if (v2 < .5 || nuv > .5) { vec2 so = vec2(-1./1600.,-1./1000.)*4.; float co = smoothstep(.1,.7,max(v(d,p+so,0.),v(d,p+so,1.)*.85)) - smoothstep(.1,.7,max(v(d,p,0.),v(d,p,1.)*.85))*.8; fo *= 1.-.3*max(co,0.)*jour()*vec3(1.,.95,.86); }
    { float ca = min(c.a*1.4,1.)*jour(); fo = mix(fo, mix(fo, vec3(dot(fo,vec3(.3,.59,.11)))*vec3(.95,.98,1.04), .6)*.88, .6*ca); } fo = mix(fo, c.rgb, c.a); if (plat > .5) fo = vec3(.0549,.0863,.1294); if (L==4) { vec4 e = f(0.); vec2 r1 = vec2(1./2400.,1./1500.); float x0 = rr(e,p), xb = x0*2., xw = 0.; for (int i=0;i<4;i++){ float an = float(i)*1.5708+.7854; vec2 q = vec2(cos(an),sin(an))*r1; xb += rr(e,p+q*1.4*(1.-fn)); xw += rr(e,p+q*3.6); } xb /= 6.; xw /= 4.;
      float x = mix(xb, x0, .4), s2 = x;
      if (v2 > .5 && (chu > .5 || mq > .5)) { float sn = xb > .02 ? sfx(tr) : 0., e3 = max(fwidth(xb)*.7,.002), a2 = smoothstep(.085-e3,.085+e3,xb)*opv*mix(.86,1.,smoothstep(.1,.3,xb)); if (chu > .5) { float s3 = .06*exp(6.907755*x)*sn*cmm(nt > .5 ? tC(tr) : 0.), z3 = clamp(rch(s3),0.,1.)*6.; int j3 = int(min(floor(z3),5.)); float e4 = max(fwidth(s3)*.7,.01); a2 *= smoothstep(.1-e4,.1+e4,s3); fo = mix(fo, mix(PC[14+j3], PC[15+j3], z3-float(j3)), a2*(.78+.22*min(1.,s3))); } else if (mq > .5) fo = mix(fo, mix(palC(x,0), palC(x,7), smoothstep(.25,.75,sn)), a2);
        o = vec4(croix(hach(fo,a2), C, D, n2),1.); } else { vec3 r = pcl(Q,x);
      float sf = xb > .02 ? sfx(tr) : 0.;   /* rien ne tombe ici : type inutile */ r = mix(r, mix(palN(x), palN(s2), .35), smoothstep(.25,.75,sf)); float a = smoothstep(.085-max(fwidth(xb)*.7,.002),.085+max(fwidth(xb)*.7,.002),xb)*apl(xb)*opv, rim = 0.;
      fo *= 1.-.1*a; fo = hach(mix(fo, r, a), a); fo = mix(fo, mix(vec3(.10,.30,.52), vec3(.56,.08,.34), smoothstep(.25,.75,sf)), rim*.24); float ls = 1.-smoothstep(0., fwidth(sf)*1.6+.002, abs(sf-.5)); fo = mix(fo, vec3(1.,.97,1.), ls*a*.75); fo += paillette()*smoothstep(.5,.9,sf)*a*.5; if (sf > .5) fo = mix(fo, vec3(1.), grain()*smoothstep(.5,.9,sf)*min(a*1.3,1.)*GR);
      if (VAR>=1) { vec2 e2 = px*vec2(7.,7.); float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.5,.85, rr(e,p+vec2(cos(an),sin(an))*e2)); } gw /= 6.; fo += texture(Q, vec2(.72,.5)).rgb*gw*.2*(1.-a*.5);
        float og = mix(g(C,p,1.,n2), g(D,p,1.,n2), u); if (n2 > 1.5) fo += vec3(.95,.25,.85)*smoothstep(.15,.6,og)*.35; fo += vec3(.97,.98,1.)*flocons()*smoothstep(.45,.85,sf)*smoothstep(.085,.15,x)*.8; }
      fo = croix(fo, C, D, n2); o = vec4(fo,1.); } } else o = vec4(fo,1.); }
  else if (L==5) { vec2 q = clamp(p, vec2(.0006), vec2(.9994)); vec4 s = mix(texture(A,q), texture(B,q), u); o = vec4(mix(sol_(), s.rgb, s.a), 1.); }
  else if (L==2) { float x = mix(douxT(A),douxT(B),u)*255./3.6-25.; if (oc < .5) x -= (t.g*255.-128.)*6.*.0065*terre; /* observé : déjà calculé sur le relief fin */ vec3 c = mq > .5 ? pal((x+20.)/60.) : palier((x+20.)/2., 30.); c *= mix(1., .62+.38*sh, terre); if (oc > .5) { float cv = couv(); c = nonMes(mix(hyp(terre,sh), c, ap*.62*cv*terre), cv, terre); } else if (v2 > .5) c = mix(fond2(), c, opv); o = vec4(c,1.); }
  else { float x = mix(doux(A,.016),doux(B,.016),u)*255./1.25; if (vmo > .5) x = length(vec2(mix(g(A,p,1.),g(B,p,1.),u), mix(g(A,p,2.),g(B,p,2.),u))*255.-128.); vec3 c = mq > .5 ? pal(x/180.) : palier(x/10., 18.); c *= mix(1., .78+.22*sh, terre);
    if (VAR==2) { vec2 q = p; float acc = 0., wsum = 0.; for (int i=0;i<14;i++){ vec2 w = vec2(mix(g(A,q,1.),g(B,q,1.),u)-.5, -(mix(g(A,q,2.),g(B,q,2.),u)-.5)); float sp = length(w); vec2 dir = sp > .001 ? w/sp : vec2(0.); vec2 cell = floor(q/(px*3.)); float ph = fract(hs(cell) - tm*.35*(.4+sp*4.) + float(i)/14.); float wt = 1.-float(i)/14.; acc += smoothstep(.82,1.,ph)*wt; wsum += wt; q -= dir*px*2.2; }
      float st = acc/wsum; c = mix(c*.78, c, .6) + vec3(1.)*st*1.25*smoothstep(4.,25.,x); }
    if (oc > .5) { float cv = couv(); c = nonMes(mix(hyp(terre,sh), c, ap*.62*cv*terre), cv, terre); } else if (v2 > .5) c = mix(fond2(), c, opv); o = vec4(c,1.); }
  if (hb > .5 && plat < .5) { vec2 q = max(-p, p-1.); o.rgb = mix(o.rgb, vec3(.016,.063,.106), max(smoothstep(-.018, 0., q.x), smoothstep(-.006, 0., q.y))); }   // hors des données (dézoom sur écran large) : fondu vers le fond
}`;
const VARIANTE = 2;
const hex = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), NOMS = ['pluie', 'nuages', 'temp', 'vent', 'ciel'], PAN = { pluie: 1, nuages: 4, temp: 1, vent: 3, ciel: 4 };
// pluie (position x dans l'image : mm/h = 0,06 × 1000^x) : couleurs d'origine, intensités étalées (Raph, 19/12 : il faut beaucoup plus de pluie pour monter au rouge).
// Bleu foncé -> cyan jusqu'à 2,5 mm/h (fin de « faible »), jaune vers 5, orange vers 10, rouge corail vers 25, puis rouge et bordeaux jusqu'au plafond (60) ;
// plus de framboise ni de violet côté pluie : la neige est rose (palN). Avant : jaune vers 1,9 mm/h, orange vers 3,8, rouge vers 7,6, framboise et violet au-delà.
// Opacité inchangée (shader). Mêmes positions : légende (app.js : LEG.pluie, LEGMM), page Modèles (PRB, PLC), carte-n2.js, vignette (outils/vignettes_modeles.py).
const PL = [[.085, '2B6FA8'], [.2746, '2F93D2'], [.4073, '4DB6EA'], [.5399, '93E3F2'], [.6403, 'FFE98F'], [.7406, 'FFB25C'], [.8733, 'FB6F5C'], [.9413, 'E0393F'], [1, '9B1B30']];
const pc = P => EMB_PAL.pts(P).map(([v, c]) => [(v - P.a) / (P.pas * P.c.length), c.slice(1)]), TP = pc(EMB_PAL.t), VT = pc(EMB_PAL.v);   // palettes communes (en haut du fichier)
const rampe = S => { const a = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { const x = i / 255; let k = 1; while (k < S.length - 1 && S[k][0] < x) k++; const f = Math.max(0, Math.min(1, (x - S[k - 1][0]) / (S[k][0] - S[k - 1][0]))), c = hex(S[k - 1][1]), d = hex(S[k][1]); for (let j = 0; j < 3; j++) a[i * 4 + j] = c[j] + (d[j] - c[j]) * f; a[i * 4 + 3] = 255; } return a; };
// ---- données partagées entre les cartes de la page
let VER = ''; const DB = { im: {}, ask: {}, sub: new Set(), nh: 1, mq: {}, ie: {}, rl: {}, cartes: new Set() }, LOT = 6, bmp = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), dit = () => DB.sub.forEach(f => f());
const brut = {}; // images compressées, par nom d'heure
let RAD = null, SAT = null, NOB = null; const RCB = [];
// RSEUL : on attend le radar (arrivée par le widget, page actualisée en Observé) : rien de la prévision n'est demandé, tout le débit va au radar
let RSEUL = 0;
// cartes observées des stations (couches Température et Vent, mode Observé ; outils/obs_carte.py) : j = d/obsc.json, t et v = images décodées (même codage que la prévision, vert = part mesurée), g : génération
let OBC = null, OBCP = null, OBCH = null; const OBV = { k: 't', ap: 0, h: -1 };   // OBV : ce que montre la carte observée (k : aplat t, tn, tx, v ; ap : aplat visible ; h : toujours -1, dernier relevé)   // NOB : nuages observés (même format que les cartes nuages prévues), t : instants (ms), dir : préfixe dans brut   // SAT : images satellite observées (t : instants en ms, dir : préfixe des images dans brut)   // radar observé ; RCB : à prévenir quand il arrive. : instants des images (ms), images dans brut.radar1, radar2…
// ---- téléchargements : chacun identifié et annulable (CHG : id -> { u, ctl, vu }), suivi octet par octet pour l'avancement du premier chargement.
// Un essai est annulé s'il ne reçoit plus rien alors que le réseau de la page est calme (ACT : dernière activité réseau vue, octets reçus ou fichier
// arrivé) : en-têtes absents depuis 15 s, ou corps muet depuis MUET, avec 8 s sans aucune activité ; au plus 90 s sans rien (une requête qui attend
// son tour derrière d'autres téléchargements, sur une connexion lente, n'est pas annulée pour rien) ; nouveaux essais limités (ESSAIS : attente avant chaque essai), le contenu
// est vérifié à chaque essai (o.lire : JSON entier, image décodable) ; après le dernier essai, l'adresse est « manquante » et on réessaie au plus tôt
// après REPOS (la carte affiche ce qu'elle a, avec un message honnête, au lieu d'un pourcentage figé)
const PR = {}, CHG = new Map(), ESSAIS = [0, 1500, 4000], MUET = 1e4, REPOS = 3e4; let CHN = 0, ACT = performance.now();
try { new PerformanceObserver(() => { ACT = performance.now(); }).observe({ type: 'resource' }); } catch (e) {}
const suspect = (C, n) => { const s = n - C.vu; return s > 9e4 || (s > (C.ent ? MUET : 15e3) && n - ACT > 8e3); };
const prendre = (u, o = {}) => { let k = 0; const essai = () => new Promise((ok, ko) => {
    const id = ++CHN, ctl = new AbortController(), C = { u, ctl, vu: performance.now() }; CHG.set(id, C); PR[u] = [0, o.est || 1];
    // annulé (silence trop long ou relance) : l'essai échoue tout de suite, même si la copie de secours de index.html (sans annulation) attend encore
    const veille = setInterval(() => { const n = performance.now(); if (document.visibilityState !== 'visible') C.vu = n; else if (suspect(C, n)) ctl.abort(); }, 1000), fin = () => { clearInterval(veille); CHG.delete(id); };
    ctl.signal.addEventListener('abort', () => { fin(); ko('muet'); });
    fetch(u, { signal: ctl.signal, cache: k ? 'no-cache' : o.cache || 'default', ...(o.pr ? { priority: o.pr } : {}) }).then(async r => { if (!r.ok) throw r.status; C.vu = ACT = performance.now(); C.ent = 1; if (o.entetes) o.entetes(r.headers); const tot = +r.headers.get('content-length') || 0, rd = r.body && r.body.getReader(); if (tot) PR[u] = [0, tot];
      let b; if (!rd) b = await r.blob(); else { const L = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); n += value.length; C.vu = ACT = performance.now(); PR[u][0] = Math.min(n, PR[u][1] * .98); } b = new Blob(L, { type: r.headers.get('content-type') || '' }); }
      const v = o.lire ? await o.lire(b) : b; fin(); PR[u][0] = PR[u][1]; ok(v); }).catch(e => { fin(); ko(ctl.signal.aborted ? 'muet' : e); }); });
  const go = () => essai().catch(e => { if (++k >= (o.n || ESSAIS.length)) { delete PR[u]; if (!o.muet) console.warn('Embellie : ' + u + ' manquant (' + e + ')'); throw e; } return new Promise(r => setTimeout(r, ESSAIS[k])).then(go); });
  return go(); };
// json entier ou erreur (fichier vide ou tronqué : nouvel essai)
const jsonDe = b => b.text().then(JSON.parse);
// paquet binaire des cartes animées (d/<couche>-NN.bin, écrit par outils/assemble.py à côté du paquet JSON) : « EMB1 », longueur de l'en-tête (4 octets,
// petit-boutiste), en-tête JSON { v : version du calcul (comme ?v=), h : [[heure, longueur], …] }, puis les images WebP bout à bout. Découpé sans copie
// (Blob.slice) : ni base64 (+33 % sans compression), ni JSON de 2 à 3 Mo à lire et décoder ; mêmes images, mêmes octets que le paquet JSON.
// Refusé si : pas un paquet (« format » : on n'en redemande plus de la session), fichier incomplet (« tronqué »), calcul plus ancien que celui de la page
// (« vieux » : paquet resté en ligne après un retour en arrière ; deux fois -> plus de paquets binaires de la session). Dans tous les cas, le paquet JSON prend le relais.
const BIN = { ok: !/[?&]sansbin=1(&|$)/.test(location.search), vieux: 0 };
const binDe = async b => { const a = new DataView(await b.slice(0, 8).arrayBuffer());
  if (a.byteLength < 8 || a.getUint32(0) !== 0x454D4231) throw 'format'; const n = a.getUint32(4, true); if (n > 65536 || 8 + n > b.size) throw 'tronqué';
  const e = JSON.parse(await b.slice(8, 8 + n).text()), v = VER.startsWith('?v=') ? VER.slice(3) : '';
  if (!e || !Array.isArray(e.h)) throw 'format'; if (v && e.v !== v && !(typeof e.v === 'string' && e.v.length === v.length && e.v > v)) throw 'vieux';
  let p = 8 + n; const L = e.h.map(([h, l]) => { const x = [+h, b.slice(p, p + l, 'image/webp')]; p += l; return x; });
  if (p !== b.size) throw 'tronqué'; return L; };
// couches de données dessinées pour la couche L (la pluie et « pluie et nuages » lisent aussi la température : pluie ou neige)
const dirsL = L => L === 'ciel' ? ['nuages', 'pluie', 'temp'] : L === 'pluie' || L === 'neige' ? ['pluie', 'temp'] : ['nuages', 'temp', 'vent'].includes(L) ? [L] : [];
// texture de l'image id entièrement envoyée à la carte graphique par l'une des cartes de la page ?
const gpu = id => { for (const c of DB.cartes) { const o = c.tx && c.tx[id]; if (o && !o.px) return true; } return false; };
// heure h de la couche dir décodée (octets bruts) ou null en attendant (décodage demandé) ; image illisible : voir illisible
const decH = (dir, h) => decB(dir + h, brut[dir + h], RLARG[dir] ? { rs: [RLARG[dir]] } : null, e => illisible(dir, h, e));
// image illisible : nouveaux essais, puis paquet rechargé une fois, puis heure manquante
const illisible = (dir, h, e) => { const id = dir + h, n = DB.ie[id] = (DB.ie[id] || 0) + 1;
  if (n >= 3) { const c = Math.floor((h - 1) / LOT); if (/^(nuages|pluie|temp|vent)$/.test(dir) && !DB.rl[id]) { DB.rl[id] = 1; DB.ie[id] = 0; delete brut[id]; delete DB.ask[dir + c]; } else DB.mq[id] = 1; console.warn('Embellie : image ' + id + ' illisible', e); } setTimeout(dit, 300); };
// prévision : images des heures qui encadrent x (heure du modèle) prêtes pour la couche L ? 2 = oui (ou manquantes : on ne bloque pas), 0 = pas encore.
// Prête = téléchargée et décodée (le dessin finit d'envoyer la texture s'il le faut) ; demandée ici si besoin, et gardée comme « cible » : les cartes l'envoient
// par bandes à la carte graphique en avance (départ de la lecture, retour au début en fin de film), même si elles affichent une autre heure
const prevPret = (L, x) => { const D = dirsL(L), a = Math.max(1, Math.min(DB.nh - 1, Math.floor(x))); DB.cible = { a, D, n: performance.now() };
  for (const d of D) for (const h of [a, a + 1]) { const id = d + h; if (DB.mq[id]) continue; if (!brut[id]) { lot(d, Math.floor((h - 1) / LOT)); return 0; } if (WK && !gpu(id) && !decH(d, h)) return 0; } return 2; };
// lecture douce (choix de Raph : ni arrêt net ni reprise brutale, et jamais plus vite que la vitesse normale) : [facteur de vitesse voulu de 0 à 1, position la plus loin
// possible] pour une lecture en x (heure du modèle), couche L. Marges devant x, en heures : jusqu'à la première heure pas encore téléchargée (la lecture ralentit sur
// les 4 dernières heures), pas encore décodée (1,5 h) ou pas encore envoyée à la carte graphique (0,75 h) ; au bord, elle avance encore, de moins en moins vite
const doux = (m, z) => m >= z ? 1 : m <= 0 ? 0 : (u => u * (2 - u))(m / z);
const prevVit = (L, x) => { const D = dirsL(L); if (!D.length) return [1, 1e9]; const a = Math.max(1, Math.min(DB.nh - 1, Math.floor(x))); let hT = 0, hD = 0, hR = 0;
  for (let h = a; h <= DB.nh && !(hT && hD && hR); h++) for (const d of D) { const id = d + h; if (DB.mq[id]) continue; const t = !!brut[id], r = !WK ? t : gpu(id), e = DEC.get(id), dd = r || (!!e && e.b === brut[id]);
    if (!t && !hT) hT = h; if (!dd && !hD) hD = h; if (!r && !hR) hR = h; }
  const m = h => h ? h - 1 - x : 1e9; return [Math.min(doux(m(hT), 4), doux(m(hD), 1.5), doux(m(hR), .75)), hD ? hD - 1 - 1e-4 : 1e9]; };
const progres = () => { let a = 0, b = 0; for (const k in PR) { a += Math.min(PR[k][0], PR[k][1]); b += PR[k][1]; } return b ? a / b : 0; };
// relance propre (garde-fou de l'interface : rien n'a avancé depuis longtemps) : on annule les téléchargements en panne (voir suspect), on oublie les attentes et les manques, on redessine
const relance = () => { const n = performance.now(); for (const [, C] of CHG) if (suspect(C, n)) C.ctl.abort(); for (const k in DB.ask) if (DB.ask[k].manque) delete DB.ask[k]; for (const k in FOND) if (FOND[k].manque) delete FOND[k]; DB.mq = {}; DB.ie = {}; dit(); };
// paquet c (6 heures) d'une couche ; DB.mq[dir + h] : heure manquante (paquet introuvable après les essais, ou image illisible)
// préchargement des heures suivantes (couches D, heure affichée a) : tant que la carte n'a pas montré sa première image, un seul paquet à la fois et seulement quand
// rien n'est en cours (paquets, fonds de carte) : la première image d'abord (sur un téléphone en 4G, tout demander d'un coup la faisait attendre ≈ 35 s à 10 Mbit/s).
// Ensuite, jusqu'à 2 paquets en parallèle, sans attendre, dans l'ordre où la lecture en aura besoin : les 6 h suivantes de chaque couche, puis les 6 d'après…
// (avant : un seul à la fois et seulement quand rien d'autre n'arrivait, la lecture rattrapait le téléchargement et s'arrêtait net à chaque paquet)
const lotsEnCours = () => Object.values(DB.ask).filter(o => !o.fini && !o.manque).length + (Object.values(FOND).some(o => !o.b && !o.manque) ? 9 : 0);
// lim : dernier paquet utile (aperçu léger : les heures de la lecture automatique seulement) ; vu : la carte a déjà montré une image
// Images AROME-PI en cours de téléchargement (utiles tout de suite) : un seul paquet à la fois, pour ne pas leur prendre le débit
const avance = (D, a, lim = 1e9, vu = false) => { if (!D.size) return; let n = lotsEnCours() + (PGET ? 1 : 0); if (vu ? n >= 2 : n) return; const c = Math.floor((a - 1) / LOT);
  for (let i = 0; i < 9; i++) for (const d of D) { const k = c + i; if (k * LOT + 1 > DB.nh || k > lim) return; if (!DB.ask[d + k]) { lot(d, k); if (!vu || ++n >= 2) return; } } };
// aperçu des pages ville (o.mini) : paquets réduits (d/<couche>-mNN.bin, 4 fois plus légers, outils/assemble.py), sans AROME-PI ni mouvement tant que l'indispensable n'est pas là.
// Dès qu'une grande carte s'ouvre (complet), tout repasse aux paquets complets, pour le reste de la visite
const MINID = /^(nuages|pluie|temp)$/, mini = dir => DB.mini && MINID.test(dir);
const complet = () => { if (!DB.mini) { DB.mini = 0; return; } DB.mini = 0; const RE = /^(nuages|pluie|temp)\d+$/;
  for (const k in DB.ask) if (DB.ask[k].mini) delete DB.ask[k]; for (const k in brut) if (RE.test(k)) delete brut[k]; for (const k in DB.im) if (RE.test(k)) { if (DB.im[k].b) DB.im[k].b.close(); delete DB.im[k]; }
  for (const [k, x] of DEC) if (RE.test(k)) { DECO -= x.px.length; DEC.delete(k); } for (const o of [DB.mq, DB.ie, DB.rl]) for (const k in o) if (RE.test(k)) delete o[k];
  for (const c of DB.cartes) { c.mini = false; if (c.g) for (const k in c.tx) if (RE.test(k)) { c.g.deleteTexture(c.tx[k].t); delete c.tx[k]; } c.der = {}; } };
function lot(dir, c) { const id = dir + c; if (c < 0 || c * LOT + 1 > DB.nh) return null; const q = DB.ask[id]; if (q) { if (!q.manque || Date.now() - q.manque < REPOS) return null; delete DB.ask[id]; }
  const o = DB.ask[id] = { mini: mini(dir) }, H = []; for (let h = c * LOT + 1; h <= c * LOT + LOT; h++) H.push(dir + h);
  // avec worker : JSON et base64 lus hors du fil principal (46 à 98 ms par paquet sur le fil principal à CPU x4 avant) ; paquet illisible : nouvel essai, comme un JSON tronqué
  const lire = WK ? b => wEnvoie({ op: 'lot', b }).then(m => { if (m.err) throw m.err; return m.L; }) : b => jsonDe(b).then(j => Object.keys(j).map(k => [+k, new Blob([b64o(j[k])], { type: 'image/webp' })]));
  // paquet binaire d'abord (un seul essai), sinon le paquet JSON comme avant (avec ses nouveaux essais) ; absent (404, assemblage pas encore à jour) : plus demandé de la session
  const nom = `d/${dir}-${String(c).padStart(2, '0')}`, est = { nuages: 15e5, pluie: 6e5, temp: 2e5, vent: 5e5 }[dir] || 5e5, json = () => prendre(nom + '.json' + VER, { est, lire });
  const pq = o.mini && !DB.sansMini ? prendre(`d/${dir}-m${String(c).padStart(2, '0')}.bin` + VER, { est: est / 4, lire: binDe, n: 2, muet: 1 }).catch(() => { DB.sansMini = 1; return gros(); }) : gros();
  function gros() { return !BIN.ok ? json() : prendre(nom + '.bin' + VER, { est, lire: binDe, n: 1, muet: 1 }).catch(e => {
    if (BIN.ok && (e === 404 || e === 'format' || (e === 'vieux' && ++BIN.vieux >= 2))) { BIN.ok = false; console.info('Embellie : paquets binaires des cartes indisponibles (' + e + '), paquets JSON'); } return json(); }); }
  return (o.p = pq.then(L => { if (DB.ask[id] !== o) return; o.fini = 1; H.forEach(k => { delete DB.mq[k]; }); for (const [k, b] of L) brut[dir + k] = b; dit(); if (DB.ncm && Object.values(DB.ask).filter(x => x.fini).length >= 6) chargeFlux(); },
    () => { if (DB.ask[id] !== o) return; o.manque = Date.now(); H.forEach(k => { if (!brut[k]) DB.mq[k] = 1; }); dit(); setTimeout(dit, REPOS + 100); })); }
// image décodée (ImageBitmap) de l'heure h, ou null en attendant ; image illisible : nouveaux essais, puis paquet rechargé une fois, puis heure manquante
function image(dir, h) { const id = dir + h, q = DB.im[id]; if (q) { q.vu = performance.now(); return q.b; } if (!brut[id] || DB.mq[id]) return null; const o = DB.im[id] = { b: null, vu: performance.now() };
  (RLARG[dir] ? createImageBitmap(brut[id], { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: RLARG[dir], resizeQuality: 'medium' }) : bmp(brut[id])).then(b => { if (DB.im[id] !== o) { b.close(); return; } o.b = b; delete DB.ie[id]; dit(); }, e => { if (DB.im[id] === o) delete DB.im[id]; illisible(dir, h, e); });
  const L = Object.keys(DB.im).filter(k => DB.im[k].b), IM = IOS ? 4 : 14; if (L.length > IM) { L.sort((a, b) => DB.im[a].vu - DB.im[b].vu).slice(0, L.length - IM).forEach(k => { DB.im[k].b.close(); delete DB.im[k]; }); } return null; }
// relevés des stations en carte : obsc.json puis ses images (relu à chaque demande s'il a plus de 10 min : un nouveau passage du radar l'a peut-être remplacé)
function chargeObsC() { if (OBCP && !(OBC && Date.now() - OBC.lu > 6e5)) return OBCP; const av = OBCP; return OBCP = prendre('d/obsc.json', { cache: 'no-cache', est: 3e4, lire: jsonDe }).then(j => {
    if (!j || !j.t || !memeEmp(j)) throw 'vide'; if (OBC && OBC.j.t === j.t && OBC.j.tv === j.tv) { OBC.lu = Date.now(); return OBC; } const q = x => encodeURIComponent(x || '');
    return Promise.all([prendre('d/obsc_t.webp?' + q(j.t), { est: 2e5, lire: bmp }), j.tv ? prendre('d/obsc_v.webp?' + q(j.tv), { est: 3e5, lire: bmp }) : null]).then(([t, v]) => { OBC = { j, t, v, g: (OBC ? OBC.g : 0) + 1, lu: Date.now() }; OBCH = null; dit(); return OBC; }); })
  .catch(() => { OBCP = av && OBC ? av : null; return OBC; }); }
const OBX = {};   // images en cours de chargement (aplats du mini et du maxi, à la demande)
function obsImg(k) { if (!OBC || OBC[k] || OBX[k + OBC.g]) return OBC && OBC[k]; const j = OBC.j, g = OBC.g; if (!j[k + 'i']) return null;
  OBX[k + g] = prendre('d/obsc_' + k + '.webp?' + encodeURIComponent(j.th || j.t || ''), { est: 1.6e5, lire: bmp }).then(b => { if (!OBC || OBC.g !== g) return; OBC[k] = b; dit(); }).catch(() => {}); return null; }
const un = document.createElement('canvas'); un.width = un.height = 1; const ux = un.getContext('2d', { willReadFrequently: true });
const pixel = (b, x, y, k = 0, n = 1) => { const H = b.height / n; ux.drawImage(b, -Math.max(0, Math.min(b.width - 1, Math.floor(x * b.width))), -Math.floor(k * H + Math.max(0, Math.min(H - 1, y * H)))); return ux.getImageData(0, 0, 1, 1).data; };
let FLX, TER; const FOND = {};
// textures de données (worker) : bandes de BANDE octets ; décodées d'avance jusqu'à a + DAV, envoyées d'avance jusqu'à a + TAV ; au plus TXMAX textures par carte
const BANDE = 5e5, DAV = IOS ? 2 : 5, TAV = IOS ? 2 : 3, TXMAX = IOS ? 15 : 18;
// iPhone (22/12) : 15 = pluie, nuages et température pour 3 heures (a à a + TAV) et les 2 heures visées (cible). Avec 8 (matin du 22/12), la carte en demandait 9 à 15 et effaçait à chaque
// image des textures qu'elle affichait ou allait afficher, pour les refaire aussitôt : retours en arrière, clignotements et mémoire gaspillée. Ne jamais descendre sous 3 x (TAV + 3)
// mouvement de la prévision (flux.webp : tuiles de 224 x 140, une par heure ; x = moitié gauche, y = moitié droite, valeur + 128 dans le rouge ; rangées 0 à 69 = pluie,
// 70 à 139 = nuages), préparé une fois au chargement (prepFlux), en trois temps, pour la pluie et les nuages (PANS) :
// 1. sens inversés gommés (sensUnique). Quand une averse naît à l'ouest d'une zone de pluie, le flot optique (collecte.py, flux2) croit à un glissement vers l'ouest :
//    l'animation faisait reculer la zone pendant une heure puis repartir vers l'est (vu par Raph, 19/12). Pour chaque maille de l'heure k : référence = mouvement des
//    heures voisines (k - 1 et k + 1) + mouvement moyen alentour (carré de 13 mailles, ~260 px de la grille) ; si le mouvement s'y oppose (cosinus sous -0,1, tout à fait
//    sous -0,5) et qu'il est visible (plus de 2 à 5 px par heure), il est ramené à 0 (fondu sur place). Zone élargie d'une maille puis bord adouci : pas d'arête nette.
// 2. lissage dans le temps (LIS, poids 1-2-3-2-1 sur les heures k - 2 à k + 2) : plus d'à-coups de vitesse d'une heure à l'autre (ex. 3 puis 58 puis 10 px/h).
// 3. vitesse à chaque heure pile (vert : début de l'heure, bleu : fin) = moyenne des deux heures qui l'entourent, ramenée à 0 si elle ferait reculer la pluie dans l'une
//    d'elles, au plus 3 fois leur vitesse moyenne : le shader (f) en tire une trajectoire sans saut de vitesse au passage de l'heure.
// Mesuré sur la prévision du 18/12 15 h : pluie (sous la pluie visible) changements de sens 5,0 % -> 0,1 %, saut de vitesse au passage de l'heure 25 -> 0 px/h ;
// nuages (même méthode depuis le 19/12, sous les nuages visibles) : voir PANS.
const INV = { mv: 3, c0: -.5, c1: -.1, r: 6 }, LIS = [1, 2, 3, 2, 1], PANS = [0, 1];   // PANS : panneaux traités (0 = pluie, 1 = nuages) ; [0] : nuages à vitesse constante dans l'heure, comme avant
// sensUnique : tuile k de src corrigée dans dst (src : n tuiles brutes, RGBA) ; pans : 0 = pluie, 1 = nuages
const sensUnique = (src, dst, n, k, pans = [0]) => { const W = 112, H = 70, N = W * H, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // moyenne (ou minimum si mn) sur un carré de côté 2r + 1, bords : sur la partie dans la grille ; deux passes (lignes puis colonnes), sommes glissantes
  const boite = (a, r, mn) => { const b = new Float32Array(N), c = new Float32Array(N);
    for (let j = 0; j < H; j++) { const o = j * W; let s = 0; for (let i = 0; i < Math.min(r, W); i++) s += a[o + i];
      for (let i = 0; i < W; i++) { const x0 = Math.max(0, i - r), x1 = Math.min(W - 1, i + r); if (mn) { let m = 1e9; for (let x = x0; x <= x1; x++) m = Math.min(m, a[o + x]); b[o + i] = m; } else { if (i + r < W) s += a[o + i + r]; if (i - r - 1 >= 0) s -= a[o + i - r - 1]; b[o + i] = s / (x1 - x0 + 1); } } }
    for (let i = 0; i < W; i++) { let s = 0; for (let j = 0; j < Math.min(r, H); j++) s += b[j * W + i];
      for (let j = 0; j < H; j++) { const y0 = Math.max(0, j - r), y1 = Math.min(H - 1, j + r); if (mn) { let m = 1e9; for (let y = y0; y <= y1; y++) m = Math.min(m, b[y * W + i]); c[j * W + i] = m; } else { if (j + r < H) s += b[(j + r) * W + i]; if (j - r - 1 >= 0) s -= b[(j - r - 1) * W + i]; c[j * W + i] = s / (y1 - y0 + 1); } } }
    return c; };
  const lit = (t, s) => { if (t < 0 || t >= n) return null; const x = new Float32Array(N), y = new Float32Array(N); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = ((t * 140 + s * 70 + j) * 224 + i) * 4; x[j * W + i] = src[o] - 128; y[j * W + i] = src[o + 448] - 128; } return [x, y]; };
  for (const s of pans) { const [x, y] = lit(k, s), P = lit(k - 1, s), S = lit(k + 1, s), mx = boite(x, INV.r), my = boite(y, INV.r), w = new Float32Array(N); let bas = false;
    for (let q = 0; q < N; q++) { const rx = (P ? P[0][q] : 0) + (S ? S[0][q] : 0) + mx[q], ry = (P ? P[1][q] : 0) + (S ? S[1][q] : 0) + my[q], a = Math.sqrt(x[q] * x[q] + y[q] * y[q]), b = Math.sqrt(rx * rx + ry * ry);
      w[q] = 1 - sm(INV.mv - 1, INV.mv + 2, a) * sm(INV.mv - 1, INV.mv + 2, b) * (1 - sm(INV.c0, INV.c1, (x[q] * rx + y[q] * ry) / Math.max(a * b, 1e-6))); if (w[q] < 1) bas = true; }
    if (!bas) continue; const f = boite(boite(boite(w, 1, true), 1), 1);   // zone élargie d'une maille, puis bord adouci
    for (let q = 0; q < N; q++) if (f[q] < 1) { const o = ((k * 140 + s * 70 + Math.floor(q / W)) * 224 + q % W) * 4; dst[o] = Math.round(x[q] * f[q] + 128); dst[o + 448] = Math.round(y[q] * f[q] + 128); } }
  return dst; };
// lissage dans le temps et vitesses aux heures piles (2 et 3 ci-dessus), sur px (n tuiles RGBA) ; panneaux non traités : vert = bleu = rouge ; pause : rend la main de temps en temps
const lisseHermite = async (px, n, pans = [0], pause = () => null) => { const N = 70 * 224, r = LIS.length >> 1, sm = x => { const t = Math.max(0, Math.min(1, x / .5)); return t * t * (3 - 2 * t); };
  for (let s = 0; s < 2; s++) { const o0 = s * 70 * 224;
    if (!pans.includes(s)) { for (let k = 0; k < n; k++) for (let q = 0, o = (k * 140 * 224 + o0) * 4; q < N; q++, o += 4) px[o + 1] = px[o + 2] = px[o]; continue; }
    const B = []; for (let k = 0; k < n; k++) { const a = new Float32Array(N); for (let q = 0, o = (k * 140 * 224 + o0) * 4; q < N; q++, o += 4) a[q] = px[o] - 128; B.push(a); }
    const S = []; for (let k = 0; k < n; k++) { const a = new Float32Array(N); let ws = 0; for (let j = -r; j <= r; j++) { if (k + j < 0 || k + j >= n) continue; const w = LIS[j + r], b = B[k + j]; ws += w; for (let q = 0; q < N; q++) a[q] += w * b[q]; }
      for (let q = 0; q < N; q++) a[q] /= ws; S.push(a); if (k % 4 === 3) await pause(); }
    // vitesse à l'heure pile k (entre les heures k - 1 et k), par maille : x et y (moitiés gauche et droite) ensemble
    const T = []; for (let k = 0; k <= n; k++) { const t = new Float32Array(N); if (k === 0 || k === n) t.set(S[k === 0 ? 0 : n - 1]);
      else for (let j = 0; j < 70; j++) for (let i = j * 224; i < j * 224 + 112; i++) { const ax = S[k - 1][i], ay = S[k - 1][i + 112], bx = S[k][i], by = S[k][i + 112], tx = (ax + bx) / 2, ty = (ay + by) / 2;
        const ra = (tx * ax + ty * ay) / (ax * ax + ay * ay + 1), rb = (tx * bx + ty * by) / (bx * bx + by * by + 1), f = sm(Math.min(ra, rb)) * Math.min(1, 3 / Math.max(ra, rb, 1e-6)); t[i] = tx * f; t[i + 112] = ty * f; }
      T.push(t); if (k % 4 === 3) await pause(); }
    for (let k = 0; k < n; k++) { for (let q = 0, o = (k * 140 * 224 + o0) * 4; q < N; q++, o += 4) { px[o] = Math.round(S[k][q] + 128); px[o + 1] = Math.round(T[k][q] + 128); px[o + 2] = Math.round(T[k + 1][q] + 128); } if (k % 4 === 3) await pause(); } }
  return px; };
// prépare flux.webp une fois (sensUnique puis lisseHermite), en rendant la main à la page entre les paquets ; en cas d'échec : flux.webp brut, vitesse constante dans l'heure (fl.x = 0)
const prepFlux = async b => { const n = Math.floor(b.height / 140); if (b.width !== 224 || n < 1) return b; const c = document.createElement('canvas'); c.width = 224; c.height = n * 140; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
  const im = x.getImageData(0, 0, 224, n * 140), px = im.data, brut = px.slice(), pause = () => new Promise(r => setTimeout(r)); for (let k = 0; k < n; k++) { sensUnique(brut, px, n, k, PANS); if (k % 2) await pause(); }
  await lisseHermite(px, n, PANS, pause); x.putImageData(im, 0, 0); c.he = true; if (b.close) b.close(); return c; };
const chargeFlux = () => RSEUL ? (DB.flS = 1, null) : DB.flx || (DB.flx = prendre('d/flux.webp' + VER, { lire: bmp }).then(b => prepFlux(b).catch(() => b)).then(b => { FLX = b; dit(); }, () => { DB.flx = null; }));   // champ de mouvement : lu à la première carte affichée (464 Ko), pas au démarrage
// fonds réduits à 2048 x 1280 pour les aperçus sur téléphone (3 Mo -> 0,75 Mo ; une carte de 390 px de large n'affiche pas plus de détail) ; TER (relief des valeurs sous le doigt) reste le fond complet
// emprise des cartes (24° au lieu de 22,5° : Corse entière, 31/12) : largeur en degrés écrite par la collecte (previsions.json « emp », lue par app.js, empPose) ;
// fonds correspondants : terrain-24.webp, etc. Une couche (radar, satellite, AROME-PI, stations) faite avec une autre emprise est ignorée jusqu'à son prochain passage (memeEmp)
const EMPL = () => window.EMB_EMP || 22.5, memeEmp = o => Math.abs((o && o.emp || 22.5) - EMPL()) < .01, fondEmp = n => EMPL() === 22.5 ? n : n.replace(/\.(\w+)$/, '-' + EMPL() + '.$1');
const FMOB = { 'terrain.webp': 'terrain-m.webp', 'jour.jpg': 'jour-m.webp', 'lumieres.jpg': 'lumieres-m.webp' };
// radar observé : chaque image (2 panneaux de 2250 x 1406, le 2e vide) est décodée recadrée sur le 1er panneau et réduite à 1500 px de large,
// hors du fil principal (createImageBitmap) et en avance ; la carte en fait une texture dédiée puis libère l'image (fenêtre glissante, voir Carte.radar)
const RHIST = 2 * 36e5 + 6e4;   // radar : 2 dernières heures au plus (22/12, Raph)
const RW = IOS ? 1600 : 2250, RH = IOS ? 1000 : 1406, RAV = IOS ? 2 : 8, RDEC = {}, RCARTES = new Set(), RKO = {}; let RENC = 0, RATT = 0, RBOU = null;   // RBOU : début de la boucle de lecture (ms) quand elle ne part pas de la première image (lecture automatique de la page Carte : 2 dernières heures)   // RKO[k] : essais de décodage ratés (3 : image sautée)   // RDEC[k] : { b : image décodée (null en cours) } ; RENC : décodages en cours ; RATT : lecture retenue (mesure)
// image recadrée sur le premier panneau (2250 x 1406) et réduite à RW x RH ; avec worker : octets bruts { px, w, h, c, close } envoyés ensuite par bandes (mêmes octets
// qu'avant, vérifié), sinon ImageBitmap envoyée d'un bloc
const decPan = (b, c) => WK ? wEnvoie({ op: 'img', b, c, cr: [0, 0, 2250, 1406], rs: [RW, RH] }).then(m => { if (m.err) throw m.err; return { px: m.px, w: m.w, h: m.h, c, close() {} }; })
  : createImageBitmap(b, 0, 0, 2250, 1406, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: RW, resizeHeight: RH, resizeQuality: 'medium' });
const rDec = k => { if (!RAD || k < 1 || k > RAD.t.length || RDEC[k] || RENC >= 2 || !brut['radar' + k] || RKO[k] >= 3) return; const o = RDEC[k] = { b: null, g: RAD.g }; RENC++;
  decPan(brut['radar' + k], 1)
    // radar rechargé pendant le décodage (autre série d'images) : l'entrée est retirée, sinon RDEC[k] restait vide pour toujours (rDec ne relançait plus rien)
    // et la lecture attendait cette image sans fin, figée avant la dernière image
    .then(b => { RENC--; if (RDEC[k] !== o || !RAD || RAD.g !== o.g) { b.close(); if (RDEC[k] === o) delete RDEC[k]; dit(); return; } o.b = b; dit(); }, () => { RENC--; if (RDEC[k] === o) delete RDEC[k]; RKO[k] = (RKO[k] || 0) + 1; dit(); }); };
// images prêtes pour l'instant q (ms) : 0 = la paire affichée manque, 1 = paire prête, 2 = paire et image suivante prêtes (sans carte en mode Observé : 2)
// radar fin (31/12, Raph : un utilisateur trouvait le radar grossier) : au zoom, animation arrêtée, l'image observée est remplacée par la même à 500 m sans lissage
// (3750 px de large, outils/radar.py). Chargée seulement quand elle sert ; absente ou d'une autre heure (Last-Modified) : on garde
// l'image habituelle et on réessaie. Une seule image à la fois en mémoire (≈ 9 Mo).
const RFKM = .95, RF = { k: '', b: null, n: 0, en: 0, t: 0 };   // RFKM : km par pixel CSS en dessous duquel l'image fine sert (téléphone : vue de moins de ~370 km de large)
// toutes les images des 2 dernières heures (31/12, Raph : « j'ai que la toute dernière qui est détaillée ») : à l'arrêt, l'image observée la plus proche du curseur ; en lecture, images habituelles.
// Fichier : d/radar_fin_HMM.webp (H = heure UTC modulo 4). On attend 0,2 s que le curseur se pose avant de télécharger ; les 6 derniers fichiers restent en mémoire (~0,3 Mo chacun).
const finI = q => { if (!RAD || !RAD.t.length) return -1; const T = RAD.t; let k = T.length - 1; while (k > 0 && Math.abs(T[k - 1] - q) <= Math.abs(T[k] - q)) k--; return k === T.length - 1 && q > T[k] || Math.abs(T[k] - q) <= 1.6e5 ? k : -1; };
const finUtile = (vue, w, q) => !!RAD && !window.ANIMJEU && vue[2] / w * (devicePixelRatio || 1) * EMPL() * 111.3 * .69 < RFKM && finI(q) >= 0 && !/[?&]radarfin=0(&|$)/.test(location.search);
const FINB = new Map(), finCharge = q => { const i = finI(q), T = i < 0 ? 0 : RAD.t[i], k = T ? new Date(T).toISOString().slice(0, 16) : '', der = i === RAD.t.length - 1;
  if (RF.k !== k) { if (RF.b && RF.b.close) RF.b.close(); const att = der || FINB.has(k) ? 0 : 200; Object.assign(RF, { k, b: null, n: 0, en: 0, t: performance.now() + att }); if (att) setTimeout(dit, att + 10); }
  if (!k || RF.b || RF.en || RF.n >= 5 || performance.now() < RF.t) return; RF.en = 1;
  const rate = () => { if (RF.k !== k) return; RF.en = 0; RF.n += der ? 1 : 3; RF.t = performance.now() + 2e4; setTimeout(dit, 20100); };
  (FINB.has(k) ? Promise.resolve(FINB.get(k)) : fetch('d/radar_fin_' + (+k.slice(11, 13) % 4) + k.slice(14, 16) + '.webp?t=' + k.replace(/\D/g, '')).then(x => { const lm = Date.parse(x.headers.get('last-modified') || ''); if (!x.ok || (lm && lm < T)) throw 0; return x.blob(); }))
    .then(b => { FINB.delete(k); FINB.set(k, b); if (FINB.size > 6) FINB.delete(FINB.keys().next().value); return WK ? wEnvoie({ op: 'img', b, c: 1 }).then(m => { if (m.err) throw m.err; return { px: m.px, w: m.w, h: m.h }; }) : bmp(b); }).then(b => { if (RF.k !== k) { if (b.close) b.close(); return; } RF.b = b; RF.en = 0; dit(); }).catch(rate); };
const radarPret = q => { if (!RAD || !RCARTES.size) return 2; const T = RAD.t, n = T.length; let k = 0; while (k < n - 1 && T[k + 1] <= q) k++; const ok = j => j > n || RKO[j] >= 3 || [...RCARTES].some(c => c.rT[j]) || !!(RDEC[j] && RDEC[j].b);
  const r = ok(k + 1) && ok(k + 2) ? ok(k + 3) ? 2 : 1 : 0; if (r < 2) RATT = 1; return r; };
// lecture douce en mode Observé (comme prevVit) : [facteur de vitesse voulu, instant (ms) le plus loin possible] ; ralentit sur le dernier quart d'heure prêt
const radarVit = q => { if (!RAD || !RCARTES.size) return [1, 1e15]; const T = RAD.t, n = T.length; let k = 0; while (k < n - 1 && T[k + 1] <= q) k++;
  const ok = j => j > n || RKO[j] >= 3 || [...RCARTES].some(c => c.rT[j]) || !!(RDEC[j] && RDEC[j].b); let j = k + 1; while (j <= n && ok(j)) j++; if (j > n) return [1, 1e15]; rDec(j);
  const lim = T[Math.max(0, j - 2)]; return [doux((lim - q) / 36e5, .25), lim - 1]; };
// champ de mouvement observé (webp, tuiles 224 x 70 empilées : moitié gauche = déplacement x, droite = y, en pixels de la grille 2250 x 1406, codé v + 128) -> octets du canal rouge ; null si absent ou s'il ne compte pas n tuiles
const fluxObs = (b, n) => !b ? Promise.resolve(null) : createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(im => { if (im.width !== 224 || im.height !== 70 * n || n < 1) { im.close(); return null; }
  const c = document.createElement('canvas'); c.width = 224; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, 224, c.height).data, r = new Uint8Array(224 * c.height); for (let i = 0; i < r.length; i++) r[i] = d[i * 4]; return r; }).catch(() => null);
// AROME-PI (d/pi.json) : pluie au quart d'heure des ~5 prochaines heures, mêlée à la prévision sur les couches pluie en mode Prévision.
// Images chargées à la demande (fenêtre glissante autour de la tête de lecture), décodées hors du fil principal recadrées sur le panneau pluie et réduites
// comme le radar, puis téléversées en textures dédiées (Carte.pi) ; poids AROME-PI : 1 jusqu'à +3 h, puis décroissant jusqu'à 0 à min(+6 h, dernière échéance)
let PI = null, PIG = 0, PENC = 0, PGET = 0, PATT = 0; const PDEC = {}, PBLOB = {}, PCARTES = new Set(), PAV = IOS ? 4 : 8, PKO = {};
const TYC = {};
// neige vue par les stations (outils/obs_carte.py, neige_obs ; 19/12, Raph : neige à Saint-Pierre-de-Chartreuse et au Col de Porte, carte radar en pluie
// parce qu'AROME-PI ne la voyait pas) : d/obsc_ne.json, h = [[heure du relevé, fichier ou null]] des 5 dernières heures (un calcul par heure), relu toutes
// les 5 min au plus ; chaque image radar prend les deux heures qui l'encadrent, fondues (20/12, Raph : avant, une seule image figée sur 75 min) ; part de
// neige des stations superposée (maximum) à celle d'AROME-PI dans le shader (sfx). N'enlève jamais de neige. Images 750 x 469, vert = part de neige.
let NEO = null, NEOP = null, NEOL = 0; const NEB = {};
function chargeNeo() { if (NEOP || Date.now() - NEOL < 3e5) return; NEOL = Date.now();
  NEOP = prendre('d/obsc_ne.json', { cache: 'no-cache', est: 600, lire: jsonDe }).then(j => { const h = j && memeEmp(j) && Array.isArray(j.h) ? j.h.filter(x => Array.isArray(x) && Date.parse(x[0]) > 0).map(x => ({ t: Date.parse(x[0]), f: typeof x[1] === 'string' ? x[1] : null })).sort((a, b) => a.t - b.t) : [];
    const cle = h.map(x => x.t + (x.f || '')).join(','); if (NEO && NEO.cle === cle) return; NEO = h.length && h.some(x => x.f) ? { h, cle } : null; dit(); })
    .catch(() => {}).finally(() => { NEOP = null; }); }
function neoBmp(x) { const k = x.f + '?' + x.t; if (NEB[k]) return NEB[k].b || null; const o = NEB[k] = { b: null };
  prendre('d/' + x.f + '?' + encodeURIComponent(new Date(x.t).toISOString().slice(0, 16)), { est: 8e3, lire: bmp }).then(b => { o.b = b; dit(); }, () => { setTimeout(() => { if (NEB[k] === o) delete NEB[k]; }, REPOS); });
  const L = Object.keys(NEB); if (L.length > 8) for (const z of L.slice(0, L.length - 8)) { if (NEB[z].b) NEB[z].b.close(); delete NEB[z]; } return null; }
const piActif = () => PI && Date.now() - PI.run <= 108e5 && PI.run - Date.now() < 36e5 ? PI : null;   // run de moins de 3 h (et pas dans le futur : horloge de l'appareil fausse)
const piPoids = q => { const P = piActif(); if (!P) return 0; const T = P.t, n = T.length; if (q < T[0] || q > T[n - 1]) return 0;
  // AROME-PI ne fait mieux que la prévision classique que sur ses 2 premières heures (vérifié contre les pluviomètres, déc. 2026) :
  // poids plein jusqu'à run + 2 h, puis retour progressif à la prévision classique, terminé à run + 3 h
  const deb = Math.min(P.run + 72e5, T[n - 1]), fin = Math.min(P.run + 108e5, T[n - 1]); return q <= deb ? 1 : fin > deb ? Math.max(0, Math.min(1, (fin - q) / (fin - deb))) : 0; };
const piK = (P, q) => { const T = P.t, n = T.length; let k = 0; while (k < n - 1 && T[k + 1] <= q) k++; return k; };
const pGet = k => { const P = PI; if (!P || k < 1 || k > P.t.length || k in PBLOB || PGET >= 4) return; PBLOB[k] = null; PGET++;
  prendre(P.i[k - 1]).then(b => { PGET--; if (PI !== P) return; PBLOB[k] = b; brut['pi' + P.g + '_' + k] = b; dit(); }, () => { PGET--; if (PI !== P) return; PKO[P.g + '_' + k] = 3; dit(); setTimeout(() => { if (PI === P && PBLOB[k] === null) { delete PBLOB[k]; delete PKO[P.g + '_' + k]; dit(); } }, REPOS); }); };
const pDec = k => { const P = PI; if (!P || k < 1 || k > P.t.length || PDEC[k] || PKO[P.g + '_' + k] >= 3) return; const b = PBLOB[k]; if (!b) { pGet(k); return; } if (PENC >= (WK ? 3 : 2)) return; const o = PDEC[k] = { b: null, g: P.g }; PENC++;
  decPan(b, P.ne ? 4 : 1)
    .then(x => { PENC--; if (PDEC[k] !== o || PI !== P) { x.close(); return; } o.b = x; dit(); }, () => { PENC--; if (PDEC[k] === o) delete PDEC[k]; PKO[P.g + '_' + k] = (PKO[P.g + '_' + k] || 0) + 1; dit(); }); };
// images prêtes pour l'instant q (ms), comme radarPret : 0 = la paire manque, 1 = paire prête, 2 = paire et suivante prêtes (2 aussi hors de la période AROME-PI)
// Les images qui manquent sont demandées ici et gardées (PVEUT) dans la fenêtre des cartes : avant, seule la carte préparait ses images, autour de l'instant
// qu'elle dessinait ; la lecture, encore juste avant la période AROME-PI (carte calée sur « maintenant », plusieurs heures plus loin quand la prévision a du retard),
// attendait les premières images de la période, que personne ne préparait : la carte restait figée pour de bon
const piLa = (P, j) => j > P.t.length || PKO[P.g + '_' + j] >= 3 || [...PCARTES].some(c => c.pT && c.pT[j]) || !!(PDEC[j] && PDEC[j].b);
// image qui n'arrive pas (réseau mobile faible) : la lecture l'attend 3 s au plus, puis passe avec la prévision classique (pi() rend null sans image) ; elle est
// reprise si elle arrive. Avant : aperçu figé plus d'une minute sur 7 h 45, l'image de 8 h bloquée en route (Raph, 27/12)
// (attente comptée une seule fois : après 3 s sur une image, aucune autre du même calcul ne fait attendre pendant une minute)
const PTARD = { k: '', t: 0, v: 0, g: 0, f: 0 }, piBloque = (P, j) => { const k = P.g + '_' + j, n = performance.now(); if (PTARD.k !== k || n - PTARD.v > 1500) { PTARD.k = k; PTARD.t = n; } PTARD.v = n; if (n - PTARD.t > 3e3) { PTARD.g = P.g; PTARD.f = n + 6e4; PTARD.k = ''; dit(); } };
const piOk = (P, j) => piLa(P, j) || (PTARD.g === P.g && performance.now() < PTARD.f);
let PVEUT = { g: 0, L: [] }; const piVeut = (P, L) => { PVEUT = { g: P.g, L }; for (const j of L) if (j >= 1 && j <= P.t.length && !piLa(P, j)) pDec(j); };
const piPret = q => { const P = piActif(); if (!P || !PCARTES.size || !(piPoids(q) > 0)) return 2; const k = piK(P, q), ok = j => piOk(P, j); piVeut(P, [k + 1, k + 2, k + 3]);
  const jb = [k + 1, k + 2].find(j => !ok(j)); if (jb) piBloque(P, jb);
  const r = ok(k + 1) && ok(k + 2) ? ok(k + 3) ? 2 : 1 : 0; if (r < 2) PATT = 1; return r; };
// lecture douce pendant la période AROME-PI (comme prevVit) : [facteur de vitesse voulu, instant (ms) le plus loin possible] ; ralentit sur la dernière demi-heure prête
const piFin = P => Math.min(P.run + 108e5, P.t[P.t.length - 1]);
const piVit = q => { const P = piActif(); if (!P || !PCARTES.size || q >= piFin(P)) return [1, 1e15]; const T = P.t, n = T.length, j0 = q < T[0] ? 1 : piK(P, q) + 1; let j = j0; while (j <= n && piOk(P, j)) j++;
  piVeut(P, [j0, j0 + 1, j0 + 2, j, j + 1, j + 2]); if (j > n) return [1, 1e15]; const lim = T[Math.max(0, j - 2)]; if (lim >= piFin(P)) return [1, 1e15]; if (lim - q < 45e4) piBloque(P, j); return [doux((lim - q) / 36e5, .5), lim - 1]; };
// mouvement d'AROME-PI (fl : n tuiles 224 x 70, rouge seul) préparé comme celui de la prévision (prepFlux) : chaque tuile posée en haut d'une tuile de 224 x 140
// (panneau pluie), sens inversés gommés (sensUnique), lissage 1-2-3-2-1 sur les quarts d'heure voisins et vitesses aux quarts d'heure piles (lisseHermite) ;
// -> octets RGBA des n tuiles 224 x 70 (rouge = déplacement, vert et bleu = vitesses), ou null
const prepPi = async (fl, n) => { if (!fl || n < 1) return null; const T = 224 * 70, px = new Uint8ClampedArray(n * 2 * T * 4), pause = () => new Promise(r => setTimeout(r));
  for (let k = 0; k < n; k++) for (let i = 0; i < 2 * T; i++) { const o = (k * 2 * T + i) * 4; px[o] = px[o + 1] = px[o + 2] = i < T ? fl[k * T + i] : 128; px[o + 3] = 255; }
  const brut = px.slice(); for (let k = 0; k < n; k++) { sensUnique(brut, px, n, k, [0]); if (k % 2) await pause(); } await lisseHermite(px, n, [0], pause);
  const r = new Uint8Array(n * T * 4); for (let k = 0; k < n; k++) r.set(px.subarray(k * 2 * T * 4, (k * 2 + 1) * T * 4), k * T * 4); return r; };
const chargePi = () => { if (DB.pi && Date.now() - DB.piT < 6e5) return DB.pi; DB.piT = Date.now();
  return (DB.pi = prendre('d/pi.json', { cache: 'no-cache', lire: jsonDe }).catch(() => null).then(o => { const run = o && Date.parse(o.run), T = o && Array.isArray(o.t) ? o.t.map(Date.parse) : [], pas = (o && o.pas || 15) * 6e4;
    // absent, ancien (run de plus de 3 h) ou incomplet : on garde la prévision seule
    if (!o || !memeEmp(o) || o.v !== 2 || !run || Date.now() - run > 108e5 || run - Date.now() >= 36e5 || T.length < 12 || !Array.isArray(o.i) || o.i.length !== T.length || o.i.some(f => typeof f !== 'string') || T.some((x, k) => !x || (k && x - T[k - 1] !== pas))) { if (PI) { PI = null; dit(); } return null; }
    if (PI && PI.cle === o.run + o.fait) return PI;
    const fb = typeof o.fl === 'string' ? prendre('d/' + o.fl).catch(() => null) : Promise.resolve(null);
    return fb.then(b => fluxObs(b, T.length - 1)).then(fl => prepPi(fl, T.length - 1).catch(() => null).then(fp => [fl, fp])).then(([fl, fp]) => { for (const k in PDEC) { if (PDEC[k].b) PDEC[k].b.close(); delete PDEC[k]; } for (const k in PBLOB) delete PBLOB[k]; if (PI) for (const k in brut) if (k.startsWith('pi' + PI.g + '_')) delete brut[k];
      PI = { t: T, i: o.i.map(f => 'd/' + f), fl, fp, run, g: ++PIG, cle: o.run + o.fait, ne: o.ne === true, ty: (Array.isArray(o.ty) ? o.ty : []).filter(x => x && typeof x.i === 'string' && Date.parse(x.t)).map(x => ({ t: Date.parse(x.t), i: 'd/' + x.i })).sort((a, b) => a.t - b.t) }; const k = piK(PI, Date.now()); pDec(k + 1); pDec(k + 2); dit(); return PI; }); }).catch(() => null)); };
/* ---------- fonds de carte fins au zoom (Raph, 2/1/2027 : « quand on zoome, le fond de carte est flou ») ----------
   Les fonds d'origine font 4096 x 2560 pour toute la carte (un point tous les 450 m) : étirés jusqu'à 4 fois au zoom maximum. Au zoom, la zone visible est relue dans des tuiles
   de 512 px (outils/relief_fin.py, dossier fond/ : niveau 1 = 225 m, niveau 2 = 110 m), posées dans une texture « fenêtre » qui s'enroule sur elle-même (la tuile i,j va toujours
   à la place i mod nx, j mod ny) : en glissant, seules les tuiles qui entrent sont ajoutées. Tant qu'une tuile n'est pas là (ou n'existe pas : pleine mer), sa place montre le fond
   d'origine. Trois sortes : t (ombrage et altitude), j (image de jour), h (altitudes, sous les stations). Seulement si la page le demande (Carte.relief), et pas en économie de données. */
const FIN = { V: 'fond/r1/', i: null, m: new Map(), q: [], n: 0, max: IOS ? 12 : 48, ko: new Map(),
  index() { if (this.i) return this.i.n ? this.i : null; this.i = {}; fetch(this.V + 'index.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(o => { this.i = o && o.n && o.t === 512 ? o : {}; this.dit(); }).catch(() => { setTimeout(() => { this.i = null; }, 6e4); }); return null; },
  dit() { DB.cartes.forEach(c => { if (c.relief) c.f(); }); },
  lit(id) { const o = this.m.get(id); if (o) { this.m.delete(id); this.m.set(id, o); } return o && o.b; },
  veut(L) { this.q = L; while (this.n < 6 && this.q.length) { const id = this.q.shift(); if (this.m.has(id) || this.ko.get(id) > performance.now()) continue; const o = { b: null }; this.m.set(id, o); this.n++;
    fetch(this.V + id + '.webp').then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(bmp).then(b => { o.b = b; for (const [k, x] of this.m) { if (this.m.size <= this.max) break; if (x.b && k !== id) { if (x.b.close) x.b.close(); this.m.delete(k); } } }, () => { this.m.delete(id); this.ko.set(id, performance.now() + 2e4); }).then(() => { this.n--; this.dit(); }); } } };
const borneE = (x, N) => Math.max(0, Math.min(N - 1, Math.floor(x)));
const FINVS = `#version 300 es
in vec2 a; out vec2 q; void main(){ q = a*.5+.5; gl_Position = vec4(a,0.,1.); }`, FINFS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D S, I; uniform vec4 z; uniform int m;
void main(){ vec4 c = texture(S, z.xy+q*z.zw); o = m == 0 ? c : m == 1 ? vec4(texture(I, vec2(q.x, q.y*.5)).r, texture(I, vec2(q.x, .5+q.y*.5)).r, c.b, 1.) : texture(I, q); }`;
class Carte {
  // perte du contexte graphique (téléphone qui récupère sa mémoire, onglet en arrière-plan, pilote relancé) : on la signale (perdu = depuis quand),
  // et à la restauration tout l'état graphique est refait (programme, textures) à partir des images gardées en mémoire ; sans restauration, l'interface remplace le canevas
  // o.leger : aperçu (cartes des pages ville et d'accueil) : nombre d'heures lues d'avance au départ (au lieu de 48), puis la lecture tire les suivantes au fil de l'eau (9 h d'avance sur l'heure affichée) ; o.mob : fonds de carte réduits à 2048 px (petit écran, hors page Carte)
  constructor(cv, o = {}) { this.cv = cv; this.leger = o.leger || 0; this.mob = !!o.mob || IOS; this.gen = 0; this.f = () => { this.neuf = true; if (this.reveil) this.reveil(); }; DB.sub.add(this.f); if (o.mini && DB.mini == null) DB.mini = 1; this.mini = !!o.mini && !!DB.mini; if (!o.mini) complet(); DB.cartes.add(this); if (this.mini) DB.ncm = 1; else { DB.nc = 1; if (DB.nh > 1) chargeFlux(); }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.mort = true; this.perdu = performance.now(); });
    cv.addEventListener('webglcontextrestored', () => { if (!this.fini) this.prepare(); }); this.prepare(); }
  prepare() { const cv = this.cv, g = this.g = this.g || cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!g || g.isContextLost()) { this.mort = true; return; } this.gen++;
    const s = (t, c) => { const x = g.createShader(t); g.shaderSource(x, c.replace(/\bEMPL\b/g, EMPL().toFixed(4))); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(x)); return x; }, p = this.p = g.createProgram(); g.attachShader(p, s(g.VERTEX_SHADER, VS)); g.attachShader(p, s(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); this.fen = {}; this.p2 = null; this.aLoc = a; this.U = n => g.getUniformLocation(p, n); ['A', 'B', 'F', 'T', 'J', 'N', 'P', 'C', 'D', 'Q', 'TA', 'TB', 'PA', 'PB', 'FP', 'TY'].forEach((n, i) => g.uniform1i(this.U(n), i));
    // isTexture est un appel synchrone (le fil principal attend que la carte graphique ait fini l'image précédente) : on suit nous-mêmes les textures effacées
    // (textures d'un contexte précédent : jamais valides, gen)
    if (!g._emb) { g._emb = 1; const del = g.deleteTexture.bind(g); g.deleteTexture = t => { if (t) t._mort = 1; del(t); }; g.isTexture = t => !!t && !t._mort && !this.mort && t._g === this.gen; }
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    this.tx = {}; this.der = {}; this.rT = {}; this.fT = null; this.rG = null; this.derR = this.derS = null; this.pT = null; this.pG = null; this.nobT = null; this.nobDir = null; RCARTES.delete(this); PCARTES.delete(this); for (const k in TYC) if (TYC[k].g === g) delete TYC[k];
    this.neuf = true; this.cle = null; this.mort = false; this.perdu = 0; this.vide = this.tex(null, 0, new Uint8Array([0, 128, 0, 255])); this.pal = [PL, null, TP, VT].map(S => S && this.tex(null, 0, rampe(S), 256)); }
  // palettes de la nouvelle page Cartes (température, vent)
  palX(l, v2) { if (!this.px2 || this.px2.g !== this.gen) this.px2 = { g: this.gen }; return this.px2[l] || (this.px2[l] = this.tex(null, 0, rampe(l === 2 ? v2.palT : v2.palV), 256)); }
  fin() { this.fini = true; DB.sub.delete(this.f); DB.cartes.delete(this); RCARTES.delete(this); PCARTES.delete(this); if (this.g) { const e = this.g.getExtension('WEBGL_lose_context'); if (e && !this.g.isContextLost()) e.loseContext(); } this.mort = true; }
  tex(b, mip, arr, w = 1) { const g = this.g, t = g.createTexture(); if (t) t._g = this.gen; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); if (b) { const un = mip === 'r' ? [g.R8, g.RED] : [g.RGBA8, g.RGBA]; g.texImage2D(g.TEXTURE_2D, 0, un[0], un[1], g.UNSIGNED_BYTE, b); } else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, 1, 0, g.RGBA, g.UNSIGNED_BYTE, arr); const m = mip === true; if (m) g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, m ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }
  // petit écran : fond réduit (FMOB) ; s'il manque, le fond complet
  fond(nom0) { const nom = this.mob && FMOB[nom0] || nom0; if (this.tx[nom]) return this.tx[nom].t; let q = FOND[nom]; if (q && q.manque && Date.now() - q.manque > REPOS) q = null;
    if (!q) { const o = q = FOND[nom] = {}; o.p = prendre('img/' + fondEmp(nom), { lire: bmp, est: nom === nom0 ? 4e5 : 1e5, ...(nom === 'terrain-m.webp' ? { pr: 'high' } : {}) }).then(b => { if (FOND[nom] !== o) return; o.b = b; if (nom0 === 'terrain.webp' && (nom === nom0 || !TER)) TER = b; dit(); }, () => { if (FOND[nom] !== o) return; if (nom !== nom0) { FMOB[nom0] = null; delete FOND[nom]; dit(); return; } o.manque = Date.now(); dit(); setTimeout(dit, REPOS + 100); }); }
    if (!q.b) return null;
    // iPhone, iPad (22/12 : la carte Observé faisait recharger la page, mémoire) : tout fond plus grand que 2048 px (hypso.webp, qui n'a pas de version réduite) est réduit une fois pour toutes et l'original libéré
    if (IOS && q.b.width > 2048 && q.b.close) { const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * q.b.height / q.b.width); c.getContext('2d').drawImage(q.b, 0, 0, c.width, c.height); if (TER !== q.b) q.b.close(); q.b = c; }
    let b = q.b; const mx = this.g.getParameter(this.g.MAX_TEXTURE_SIZE); if (b.width > mx) { const c = document.createElement('canvas'); c.width = 2048; c.height = 1280; c.getContext('2d').drawImage(b, 0, 0, 2048, 1280); b = c; } this.tx[nom] = { t: this.tex(b, true) };
    // iPhone, iPad : fond envoyé à la carte graphique, l'image ouverte (10 Mo) ne sert plus (sauf le terrain, lu au toucher) ; une autre carte la reprendra dans le cache
    if (IOS && TER !== q.b) { if (q.b.close) q.b.close(); else q.b.width = q.b.height = 0; delete FOND[nom]; } return this.tx[nom].t; }
  // fonds fins de la zone visible : [relief, fond, échelle] ou null (fonds d'origine) ; kj : 'j' image de jour, 'h' altitudes, null : pas de second fond
  reliefFin(T, J, kj, vue, fige) { const g = this.g, X = this.pret && Math.abs(EMPL() - 24) < .01 && !(navigator.connection && navigator.connection.saveData) && !(navigator.deviceMemory < 3) ? FIN.index() : null; if (!X) return null;
    const dr = Math.min(1.5, devicePixelRatio || 1), cw = this.cv.clientWidth * dr, ch = this.cv.clientHeight * dr, R = cw / vue[2] / 4096, S = cw * ch > 15e5 ? [1.5, 3] : IOS ? [1, 2.7] : [1.3, 2.8], c0 = this.nivF || 0;
    const niv = R > S[1] * (c0 === 2 ? .93 : 1) ? 2 : R > S[0] * (c0 ? .93 : 1) ? 1 : 0; this.nivF = niv; if (!niv) { if (!fige) this.finVide(0); return null; }
    const Nx = 16 * niv, Ny = 10 * niv, e = S[niv - 1] * .93 * 4096, nx = Math.min(Nx, Math.ceil(cw / e * Nx) + 1), ny = Math.min(Ny, Math.ceil(ch / (e * .625) * Ny) + 1), mx = g.getParameter(g.MAX_TEXTURE_SIZE); if (!(nx > 0 && ny > 0) || nx * 512 > mx || ny * 512 > mx) return null;
    if (!this.p2) { const s = (t, c) => { const x = g.createShader(t); g.shaderSource(x, c); g.compileShader(x); return x; }, p = this.p2 = g.createProgram(); g.attachShader(p, s(g.VERTEX_SHADER, FINVS)); g.attachShader(p, s(g.FRAGMENT_SHADER, FINFS)); g.bindAttribLocation(p, this.aLoc, 'a'); g.linkProgram(p); this.u2 = ['S', 'I', 'z', 'm'].map(n => g.getUniformLocation(p, n)); this.fb = g.createFramebuffer(); }
    let F = this.fen[niv]; if (!F || F.nx !== nx || F.ny !== ny) { if (F) this.finEff(niv); F = this.fen[niv] = { nx, ny, c: { T: [], J: [] } }; }
    const pose = (t, sx, sy, m, S_, z, b) => { g.useProgram(this.p2); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(sx * 512, sy * 512, 512, 512); let I = null; if (b) I = this.tex(b); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, S_); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, I || S_);
      g.uniform1i(this.u2[0], 0); g.uniform1i(this.u2[1], 1); g.uniform4f(this.u2[2], ...z); g.uniform1i(this.u2[3], m); g.drawArrays(g.TRIANGLES, 0, 3); g.bindTexture(g.TEXTURE_2D, null); if (I) g.deleteTexture(I); };
    const i0 = borneE(vue[0] * Nx, Nx), i1 = Math.min(borneE((vue[0] + vue[2]) * Nx, Nx), i0 + nx - 1), j0 = borneE(vue[1] * Ny, Ny), j1 = Math.min(borneE((vue[1] + vue[3]) * Ny, Ny), j0 + ny - 1), cx = (vue[0] + vue[2] / 2) * Nx - .5, cy = (vue[1] + vue[3] / 2) * Ny - .5, D = []; let reste = fige ? 1 : 4, att = false, touche = false; const A_ = X.n[niv];
    for (const [w, k, base] of [['T', 't', T], ['J', kj, J]]) { if (!k || !base || base === this.vide) continue; if (!F[w]) { const t = F[w] = g.createTexture(); t._g = this.gen; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, nx * 512, ny * 512); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT); }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const sx = i % nx, sy = j % ny, n = sy * nx + sx, id = k + niv + '/' + i + '-' + j, z = [i / Nx, j / Ny, 1 / Nx, 1 / Ny]; let c = F.c[w][n];
        if (!c || c.id !== id) { touche = true; const B = niv === 2 && this.fen[1], a = B && B[w] && B.c[w][(j >> 1) % B.ny * B.nx + (i >> 1) % B.nx];   // en zoomant : la tuile du niveau d'avant en attendant, sinon le fond d'origine
          if (a && a.ok && a.id === k + '1/' + (i >> 1) + '-' + (j >> 1)) pose(F[w], sx, sy, 0, B[w], [z[0] * 16 / B.nx, z[1] * 10 / B.ny, z[2] * 16 / B.nx, z[3] * 10 / B.ny]); else pose(F[w], sx, sy, 0, base, z); c = F.c[w][n] = { id, ok: !(A_[j] && A_[j][i] === '1') }; }
        if (c.ok) continue; const b = FIN.lit(id); if (!b) { if (!FIN.m.has(id)) D.push([id, Math.hypot(i - cx, j - cy) + (w === 'J' ? 99 : 0)]); att = true; continue; } if (!reste) { att = this.suiteF = true; continue; } reste--; touche = true; pose(F[w], sx, sy, k === 't' ? 1 : 2, base, z, b); c.ok = true; } }
    if (touche) { g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, this.cv.width, this.cv.height); g.useProgram(this.p); } if (!fige || !FIN.n) FIN.veut(D.sort((a, b) => a[1] - b[1]).map(x => x[0])); if (!att && !fige) this.finVide(niv);
    return [F.T, kj ? F.J : null, [Nx / nx, Ny / ny]]; }
  finEff(n) { const F = this.fen[n]; if (!F) return; for (const w of ['T', 'J']) if (F[w]) this.g.deleteTexture(F[w]); delete this.fen[n]; }
  finVide(garde) { for (const n in this.fen) if (+n !== garde) this.finEff(n); }   // fenêtres qui ne servent plus : mémoire rendue
  // texture de l'heure h (couche dir), ou null en attendant. Avec worker : texture créée vide puis remplie par bandes (pompe) au fil des images ; now : on en a besoin
  // pour cette image (heure affichée, ou heure sautée d'un coup : curseur déplacé à la main) : ce qui manque est envoyé tout de suite
  donnee(dir, h, now = true) { const id = dir + h, o = this.tx[id]; if (o) { o.vu = performance.now(); if (o.px) { if (!now) return null; this.finit(o); } return o.t; }
    // première image de la carte : par l'ancien chemin (image décodée puis envoyée d'un bloc) si le worker ne l'a pas encore, pour ne pas retarder l'affichage
    if (!WK || (now && !this.pret && !DEC.has(id))) { if (!now) return null; const b = image(dir, h); if (!b) return null; this.tx[id] = { t: this.tex(b, 'r'), vu: performance.now(), n: Math.max(1, Math.round(b.height / (b.width * .625))), hr: h, d: dir }; this.limite(); return this.tx[id].t; }
    const e = decH(dir, h); if (!e) return null; const x = this.tx[id] = { t: this.texB(e.w, e.h, 1), vu: performance.now(), n: Math.max(1, Math.round(e.h / (e.w * .625))), w: e.w, h: e.h, c: 1, px: e.px, y: 0, hr: h, d: dir };
    this.limite(); if (!now) return null; this.finit(x); return x.t; }
  // au plus TXMAX textures de données : on retire d'abord celles hors des heures utiles (fenêtre de lecture, cible), les moins récemment vues
  limite() { const L = Object.keys(this.tx).filter(k => this.tx[k].hr != null); if (L.length <= TXMAX) return; const W = this.win || {}, C = DB.cible && performance.now() - DB.cible.n < 3e3 ? DB.cible : null,
      utile = o => (o.gd != null && o.gd >= (this.nd || 0) - 1) || (W[o.d] != null && o.hr >= W[o.d] && o.hr <= W[o.d] + TAV) || (C && C.D.includes(o.d) && (o.hr === C.a || o.hr === C.a + 1));
    L.sort((a, b) => (utile(this.tx[a]) - utile(this.tx[b])) || this.tx[a].vu - this.tx[b].vu).slice(0, L.length - TXMAX).forEach(k => { this.g.deleteTexture(this.tx[k].t); delete this.tx[k]; }); }
  // texture vide w x h (c = 1 : un canal, 4 : RGBA), remplie ensuite par bande()
  texB(w, h, c) { const g = this.g, t = g.createTexture(); if (t) t._g = this.gen; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, c === 4 ? g.RGBA8 : g.R8, w, h);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }
  // envoie la bande suivante (≈ BANDE octets : de l'ordre de 0,1 ms, contre 50 à 70 ms pour une image entière envoyée d'un bloc à CPU x4) ; octets envoyés
  bande(o) { const g = this.g, L = o.w * o.c, n = Math.max(1, Math.min(o.h - o.y, Math.floor(BANDE / L))); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, o.t);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, o.y, o.w, n, o.c === 4 ? g.RGBA : g.RED, g.UNSIGNED_BYTE, o.px, o.y * L); o.y += n; if (o.y >= o.h) o.px = null; return n * L; }
  finit(o) { while (o.px) this.bande(o); }
  // temps morts de chaque image : décodages demandés d'avance (heures a à a + DAV de chaque couche, les plus proches d'abord), textures créées pour les heures a à a + TAV
  // (et la cible : départ ou retour au début de la lecture), puis envoi de quelques bandes (au plus 4 par image, et 4 ms) ; renvoie vrai s'il reste du travail
  pompe(fige) { if (!this.win) return false; const W = this.win, C = DB.cible && performance.now() - DB.cible.n < 3e3 ? DB.cible : null, D = Object.keys(W); let reste = false;
    const dav = this.pret ? DAV : 1, tav = this.pret ? TAV : 1;   // tant que la carte n'a rien montré : seulement l'heure suivante, l'indispensable d'abord
    for (let i = 0; i <= dav; i++) for (const d of D) { const h = W[d] + i; if (h <= DB.nh && !this.tx[d + h] && !DB.mq[d + h] && brut[d + h]) decH(d, h); }
    if (C) for (const d of C.D) for (const h of [C.a, C.a + 1]) if (!DB.mq[d + h]) this.donnee(d, h, false);
    for (let i = 0; i <= tav; i++) for (const d of D) { const h = W[d] + i; if (h <= DB.nh && !DB.mq[d + h]) this.donnee(d, h, false); }
    const P = [...Object.values(this.tx), ...Object.values(this.rT || {}), ...Object.values(this.pT || {}), ...(this.fT ? [this.fT] : [])].filter(o => o.px); if (!P.length) return false;
    // ordre : les plus proches de l'instant affiché d'abord (en heures : prévision à l'heure, AROME-PI au quart d'heure, radar toutes les 5 min)
    const pr = o => o.pk != null ? (o.pk - (this.pK || 0)) / 4 : o.rk != null ? (o.rk - (this.rK || 0)) / 12 : W[o.d] != null && o.hr >= W[o.d] ? o.hr - W[o.d] : C && o.hr <= C.a + 1 ? .5 : 99;
    P.sort((a, b) => pr(a) - pr(b)); const t0 = performance.now(); let bud = fige ? 1 : 4;
    for (const o of P) { while (o.px && bud > 0 && performance.now() - t0 < 4) { this.bande(o); bud--; } if (o.px) reste = true; } return reste; }
  flux(k) { const id = 'flux' + k; if (this.tx[id]) return this.tx[id].t; if (!FLX || k < 0 || (k + 1) * 140 > FLX.height) return this.vide; const c = document.createElement('canvas'); c.width = 224; c.height = 140; c.getContext('2d').drawImage(FLX, 0, -k * 140); this.tx[id] = { t: this.tex(c, FLX.he ? false : 'r') }; return this.tx[id].t; }   // préparé (FLX.he) : texture RGBA (rouge = déplacement de l'heure, vert et bleu = vitesses aux heures piles)
  // x : heure du modèle (1 = première), vue : [x0, y0, largeur, hauteur] en fractions du monde
  // les deux images qui encadrent l'heure x, ou la dernière disponible en attendant le chargement
  // seuls les paquets des heures a et a + 1 sont demandés ici ; les suivants le sont par avance(), un à la fois, une fois l'indispensable arrivé
  paire(dir, x) { if (DB.flS && !RSEUL && dir !== 'temp') { DB.flS = 0; chargeFlux(); } let a = Math.min(DB.nh - 1, Math.floor(x)), u = x - a; const c = Math.floor((a - 1) / LOT); lot(dir, c); lot(dir, Math.floor(a / LOT)); (this.av = this.av || new Set()).add(dir); this.avH = a; if (this.leger) this.x0 = Math.min(this.x0 ?? x, x);
    let A = this.donnee(dir, a), B = this.donnee(dir, a + 1); if (WK) (this.win = this.win || {})[dir] = a;   // avec worker : les heures suivantes sont décodées et envoyées par bandes d'avance (pompe)
    // sans worker : texture de l'heure suivante envoyée à la carte graphique d'avance, une seule par image dessinée (l'envoi coûte 15 à 20 ms sur une puce modeste)
    else { if (a + 2 <= DB.nh) image(dir, a + 2); if (a >= 1 && a + 2 <= DB.nh && !this.fige && this.upN !== this.nd && !this.tx[dir + (a + 2)] && image(dir, a + 2)) { this.upN = this.nd; this.donnee(dir, a + 2); } } if ((!A || !B) && (DB.mq[dir + a] || DB.mq[dir + (a + 1)])) this.manque = true;   /* heure manquante (après les essais) : on montre ce qu'on a */ this.der = this.der || {}; const D = this.der[dir]; if (D && !this.g.isTexture(D)) delete this.der[dir];
    let pr = null; if (this.relief && !A && !B) { let e = 1e9, m = null; for (const k in this.tx) { const o = this.tx[k]; if (o.d === dir && o.hr != null && !o.px && Math.abs(o.hr - x) < e) { e = Math.abs(o.hr - x); pr = o.t; m = o; } } if (m) { m.gd = this.nd || 0; m.vu = performance.now(); } }   // curseur glissé plus vite que les images : l'heure la plus proche déjà prête
    if (!A && !B) { A = B = pr || this.der[dir] || null; a = -9; u = 0; } else if (!A) { A = B; u = 0; a = -9; } else if (!B) { B = A; u = 0; a = -9; } else this.der[dir] = A; const T = Object.values(this.tx).find(o => o.t === A); return [A, B, a, u, T ? T.n : PAN[dir]]; }
  // radar : texture de l'image k (1 = la plus ancienne) ; vient : la téléverser maintenant si elle est décodée
  // now : on en a besoin pour cette image (sinon, image décodée en octets : texture remplie par bandes au fil des images, voir pompe)
  rTex(k, vient, now = true) { const o = this.rT[k]; if (o) { o.vu = performance.now(); if (o.px) { if (!now) return null; this.finit(o); } return o.t; } const d = RDEC[k]; if (d && RAD && d.g !== RAD.g) { if (d.b) d.b.close(); delete RDEC[k]; } if (!RDEC[k] || !d.b) { rDec(k); return null; } if (!vient) return null;
    const x = d.b, t = x.px ? this.texB(x.w, x.h, 1) : this.tex(x, 'r'); t._id = 'radar' + k; x.close(); delete RDEC[k]; const e = this.rT[k] = x.px ? { t, vu: performance.now(), px: x.px, w: x.w, h: x.h, c: 1, y: 0, rk: k } : { t, vu: performance.now() };
    if (e.px && now) this.finit(e); return e.px ? null : t; }
  // radar : les deux images observées qui encadrent l'instant (ms) ; les RAV suivantes (puis le début du film, qui reprend en boucle) sont décodées d'avance
  radar(q) { const T = RAD.t, n = T.length, g = this.g; if (this.rG !== RAD.g) { for (const j in this.rT || {}) g.deleteTexture(this.rT[j].t); this.rT = {}; this.rG = RAD.g; this.derR = null; } RCARTES.add(this);
    let k = 0; while (k < n - 1 && T[k + 1] <= q) k++; const u = k < n - 1 ? Math.max(0, Math.min(1, (q - T[k]) / (T[k + 1] - T[k]))) : 0, A = this.rTex(k + 1, true), B = k < n - 1 ? this.rTex(k + 2, true) : A;
    let k0 = 0; if (RBOU != null) while (k0 < n - 1 && T[k0 + 1] <= RBOU) k0++; if (k < k0) k0 = 0;   // la boucle reprend à k0 + 1 : c'est elle qu'on décode d'avance en fin de film
    const fen = []; for (let i = 1; i <= RAV + 2; i++) { const j = k0 + (k - k0 + i - 1) % (n - k0) + 1; if (!fen.includes(j)) fen.push(j); } if (k > 0 && !fen.includes(k)) fen.push(k);
    // nouvelle page Cartes : on fait glisser le radar au doigt, dans les deux sens et vite (Raph, 2/1, 15 h 30 : « tout disparaît ») : les 2 h d'images sont préparées, les plus proches d'abord
    // (téléphone à petite mémoire, iPhone : les voisines et une image sur quatre)
    if (this.relief) { const peu = IOS || navigator.deviceMemory < 4; fen.length = 0; for (let j = Math.max(k0 + 1, n - 24); j <= n; j++) if (!peu || Math.abs(j - k - 1) <= 4 || j % 4 === 0 || j === n) fen.push(j); if (!fen.includes(k + 1)) fen.push(k + 1); fen.sort((a, b) => Math.abs(a - k - 1) - Math.abs(b - k - 1)); }
    this.rK = k; let up = this.fige ? 0 : 1; for (const j of fen) if (!this.rT[j]) { if (RDEC[j] && RDEC[j].b) { if (RDEC[j].b.px) this.rTex(j, true, false); else if (up-- > 0) this.rTex(j, true); } else rDec(j); }   // sans worker : au plus une texture d'avance téléversée par image ; avec : par bandes (pompe)
    for (const j in this.rT) if (!fen.includes(+j)) { g.deleteTexture(this.rT[j].t); delete this.rT[j]; }
    for (const j in RDEC) if (!fen.includes(+j) && RDEC[j].b && RCARTES.size < 2) { RDEC[j].b.close(); delete RDEC[j]; }
    const ok = t => t && g.isTexture(t);
    if (A && B) { this.derR = [A, B, u]; return [A, B, -9, u, 1, k]; }
    if (A) return [A, A, -9, 0, 1, -1];   // la suivante n'est pas prête : on reste sur l'image en cours plutôt que d'en sauter une (la lecture attend, voir radarPret)
    if (this.relief) { let m = null, e = 1e9; for (const j in this.rT) { const o = this.rT[j], d = Math.abs(j - k - 1); if (!o.px && d < e && ok(o.t)) { e = d; m = o.t; } } if (m) return [m, m, -9, 0, 1, -1]; }   // en attendant la bonne image : la plus proche déjà prête, jamais une carte vide
    if (this.derR && ok(this.derR[0]) && ok(this.derR[1])) return [this.derR[0], this.derR[1], -9, this.derR[2], 1, -1];
    return [this.vide, this.vide, -9, 0, 1, -1]; }
  // radar fin : texture prête (ou null : en route) ; envoyée par bandes comme les autres (pompe)
  finTex(q) { finCharge(q); const k = RF.k; if (this.fT && this.fT.k !== k) { this.g.deleteTexture(this.fT.t); this.fT = null; } if (this.fT) return this.fT.px ? null : this.fT.t; const b = RF.b; if (!b) return null;
    const t = b.px ? this.texB(b.w, b.h, 1) : this.tex(b, 'r'); t._id = 'radarfin'; this.fT = b.px ? { k, t, px: b.px, w: b.w, h: b.h, c: 1, y: 0 } : { k, t }; return b.px ? null : t; }
  // AROME-PI : texture de l'image k (1 = première échéance) ; vient : la téléverser maintenant si elle est décodée
  pTex(k, vient, now = true) { const o = this.pT[k]; if (o) { if (o.px) { if (!now) return null; this.finit(o); } return o.t; } const d = PDEC[k]; if (!d || !d.b) { pDec(k); return null; } if (!vient) return null;
    const x = d.b, t = x.px ? this.texB(x.w, x.h, x.c) : this.tex(x, PI && PI.ne ? 'rgba' : 'r'); t._id = 'pi' + k; x.close(); delete PDEC[k]; const e = this.pT[k] = x.px ? { t, px: x.px, w: x.w, h: x.h, c: x.c, y: 0, pk: k } : { t };
    if (e.px && now) this.finit(e); return e.px ? null : t; }
  // mode Observé : part de neige partout (canal vert), d'après AROME-PI (theta'w au niveau du terrain) ; carte du run le plus proche de l'image radar
  tyTex(q) { const L = PI && PI.ty; if (!L || !L.length) return null; let e = L[0]; for (const x of L) if (Math.abs(x.t - q) < Math.abs(e.t - q)) e = x; if (Math.abs(e.t - q) > 3 * 36e5) return null;
    const c = TYC[e.i]; if (c && c.g === this.g && c.t) return c.t; if (c && c.g === this.g) return null;
    const o = TYC[e.i] = { g: this.g, t: null }; prendre(e.i, { lire: bmp }).then(b => { if (TYC[e.i] !== o || o.g !== this.g || this.mort) { b.close(); return; } o.t = this.tex(b, 'rgba'); b.close(); dit(); }, () => { setTimeout(() => { if (TYC[e.i] === o) delete TYC[e.i]; }, REPOS); }); return null; }
  // neige des stations pour l'instant q (images radar) : [texture de l'heure d'avant, de l'heure d'après, part de la seconde] ou null
  neoPaire(q) { chargeNeo(); if (!NEO) return null; const H = NEO.h, n = H.length; if (q < H[0].t - 18e5 || q > H[n - 1].t + 45e5) return null;
    let a = H[0], b = H[0], u = 0; if (q >= H[n - 1].t) a = b = H[n - 1]; else for (let i = 0; i + 1 < n; i++) if (q >= H[i].t && q < H[i + 1].t) { a = H[i]; b = H[i + 1]; u = (q - a.t) / (b.t - a.t); break; }
    const ta = this.neoTex(a), tb = this.neoTex(b); return ta && tb ? [ta, tb, u] : null; }
  neoTex(x) { if (!x.f) return this.zeroT || (this.zeroT = this.tex(null, 0, new Uint8Array([0, 0, 0, 255]))); const k = x.f + '?' + x.t, T = this.neT || (this.neT = new Map());
    if (T.has(k)) { const t = T.get(k); T.delete(k); T.set(k, t); return t; } const b = neoBmp(x); if (!b) return null; const t = this.tex(b, 'rgba'); T.set(k, t);
    while (T.size > 4) { const [z, v] = T.entries().next().value; this.g.deleteTexture(v); T.delete(z); } return t; }
  piLibere() { if (!this.pT) return; for (const j in this.pT) this.g.deleteTexture(this.pT[j].t); this.pT = null; this.pG = null; PCARTES.delete(this); }
  // AROME-PI pour l'instant q (ms) : [A, B, fraction, tuile de mouvement (k) ou -1, poids] ou null (hors période, pas de données, ou images pas encore prêtes) ;
  // les PAV images qui suivent sont préparées d'avance ; hors période, la fenêtre reste calée sur le début de la lecture (maintenant)
  pi(q) { const P = piActif(), g = this.g; if (!P) { this.piLibere(); return null; } if (this.pG !== P.g) { this.piLibere(); this.pT = {}; this.pG = P.g; } PCARTES.add(this);
    const n = P.t.length, w = piPoids(q), k = piK(P, w > 0 || q < P.t[0] ? q : Math.max(P.t[0], Date.now())), u = k < n - 1 ? Math.max(0, Math.min(1, (q - P.t[k]) / (P.t[k + 1] - P.t[k]))) : 0;
    const A = w > 0 ? this.pTex(k + 1, true) : null, B = w > 0 && k < n - 1 ? this.pTex(k + 2, true) : A;
    const fen = [], pav = WK && this.pret ? 12 : PAV; for (let i = 0; i <= pav + 1; i++) if (k + i < n) fen.push(k + i + 1);   // avec worker : toute la période AROME-PI (3 h) préparée d'avance, l'envoi par bandes ne coûte presque rien
    if (k > 0) fen.push(k); if (PVEUT.g === P.g) for (const j of PVEUT.L) if (j >= 1 && j <= n && !fen.includes(j)) fen.push(j);   // images attendues par la lecture
    if (this.relief && WK && this.pret && n <= 16) for (let j = k - 1; j >= 1; j--) if (!fen.includes(j)) fen.push(j);
    this.pK = k; let up = this.fige ? 0 : 1; for (const j of fen) if (!this.pT[j]) { if (PDEC[j] && PDEC[j].b) { if (PDEC[j].b.px) this.pTex(j, true, false); else if (up-- > 0) this.pTex(j, true); } else pDec(j); }   // au plus une texture d'avance téléversée par image
    for (const j in this.pT) if (!fen.includes(+j)) { g.deleteTexture(this.pT[j].t); delete this.pT[j]; }
    for (const j in PDEC) if (!fen.includes(+j) && PDEC[j].b && PCARTES.size < 2) { PDEC[j].b.close(); delete PDEC[j]; }
    if (this.relief && w > 0 && !A) { let m = null, e = 1e9; for (const j in this.pT) { const o = this.pT[j], d = Math.abs(j - k - 1); if (!o.px && d < e && g.isTexture(o.t)) { e = d; m = o.t; } } if (m) return [m, m, 0, -1, w]; }
    if (!(w > 0) || !A) return null; return B ? [A, B, u, P.fl && k < n - 1 ? k : -1, w] : [A, A, 0, -1, w]; }
  // AROME-PI : tuile de mouvement k (de l'image k + 1 à k + 2) en texture 224 x 70
  fpTex(k) { const id = 'fp' + PI.g + ':' + k, o = this.tx[id]; if (o) { o.fo = performance.now(); return o.t; } const g = this.g, t = g.createTexture(); if (t) t._g = this.gen; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t);
    if (PI.fp) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 224, 70, 0, g.RGBA, g.UNSIGNED_BYTE, PI.fp.subarray(k * 224 * 70 * 4, (k + 1) * 224 * 70 * 4));   // préparé (prepPi) : vitesses en vert et bleu
    else g.texImage2D(g.TEXTURE_2D, 0, g.R8, 224, 70, 0, g.RED, g.UNSIGNED_BYTE, PI.fl.subarray(k * 224 * 70, (k + 1) * 224 * 70));
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.tx[id] = { t, fo: performance.now() }; const L = Object.keys(this.tx).filter(x => this.tx[x].fo); if (L.length > 6) { const x = L.sort((a, b) => this.tx[a].fo - this.tx[b].fo)[0]; g.deleteTexture(this.tx[x].t); delete this.tx[x]; } return t; }
  // mouvement observé pour l'instant affiché : texture F de 224 x 140 (haut = tuile radar k, bas = déplacement des nuages entre les images j[0] et j[1] de sat.json), null si aucun champ
  fluxObs(k, j) { const R = RAD && RAD.fl && k >= 0 && k < RAD.t.length - 1 ? RAD.fl : null, N = NOB && NOB.fl && j ? NOB.fl : null; if (!R && !N) return null;
    const id = 'fo' + (R ? RAD.g + ':' + k : '') + '|' + (N ? NOB.dir + j.join(':') : ''), o = this.tx[id]; if (o) { o.vu = performance.now(); return o.t; }
    const d = new Uint8Array(224 * 140).fill(128); if (R) d.set(R.subarray(k * 224 * 70, (k + 1) * 224 * 70));
    if (N) for (let i = 0; i < 224 * 70; i++) { let v = 0; for (let m = j[0]; m < j[1]; m++) v += N[m * 224 * 70 + i] - 128; d[224 * 70 + i] = Math.max(0, Math.min(255, v + 128)); }
    const g = this.g, t = g.createTexture(); if (t) t._g = this.gen; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.R8, 224, 140, 0, g.RED, g.UNSIGNED_BYTE, d);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.tx[id] = { t, fo: performance.now() }; const L = Object.keys(this.tx).filter(x => this.tx[x].fo); if (L.length > 6) { const x = L.sort((a, b) => this.tx[a].fo - this.tx[b].fo)[0]; g.deleteTexture(this.tx[x].t); delete this.tx[x]; } return t; }
  // nuages observés à l'instant q (ms) : les deux images qui l'encadrent, fondu doux (voir nobsChoix) ; null si rien à moins de 40 min (le radar s'affiche seul)
  nobs(q) { const c = nobsChoix(q); if (!c) return null; const g = this.g;
    if (!NOB.px) return null;
    if (this.nobDir !== NOB.dir) { (this.nobT || []).forEach(t => t && g.deleteTexture(t)); this.nobDir = NOB.dir;
      this.nobT = NOB.px.map(r => { const t = g.createTexture(); if (t) t._g = this.gen; g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.R8, NOB.W, NOB.H, 0, g.RED, g.UNSIGNED_BYTE, r);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }); }
    const A = this.nobT[c.a], B = this.nobT[c.b] || A, m = NOB.fl && c.b === c.a + 1 && NOB.f[c.b].i > NOB.f[c.a].i;   // avec le champ de mouvement : les nuages glissent à vitesse régulière (fraction linéaire) au lieu du fondu doux
    if (c.xe) return A ? [A, A, 0, c.jx, !NOB.f[c.a].ep, c.xe] : null;   // prolongée au-delà de la dernière image (6e : xe)
    return A ? [A, B, m ? c.f : c.u, m ? [NOB.f[c.a].i, NOB.f[c.b].i] : null, !(NOB.f[c.a].ep && NOB.f[c.b].ep)] : null; }   // 5e : image d'avant l'épaisseur infrarouge (sat.json « ep » absent) dans la paire
  // carte observée (couche l : 2 = température, 3 = vent) : une texture par image, refaite quand obsc.json change
  obcTex(l, k0) { if (!this.obT || this.obT.g !== OBC.g) { if (this.obT) Object.values(this.obT).forEach(t => t && t.constructor !== Number && this.g.deleteTexture(t)); this.obT = { g: OBC.g }; } const k = k0 || (l === 2 ? 't' : 'v'); if (!this.obT[k] && OBC[k]) this.obT[k] = this.tex(OBC[k], false); return this.obT[k] || null; }
  // satellite : images couleur (RGBA), au plus 4 textures gardées (les images décodées restent en cache)
  satTex(k) { const id = SAT.dir + k; if (this.tx[id]) { this.tx[id].vu = performance.now(); return this.tx[id].t; } const b = image(SAT.dir, k); if (!b) return null; this.tx[id] = { t: this.tex(b, false), vu: performance.now(), n: 1 };
    const L = Object.keys(this.tx).filter(x => x.startsWith('sat') && this.tx[x].vu); if (L.length > 4) { const o = L.sort((a, b) => this.tx[a].vu - this.tx[b].vu)[0]; this.g.deleteTexture(this.tx[o].t); delete this.tx[o]; } return this.tx[id].t; }
  // satellite : les deux images qui encadrent l'instant (ms), fondu de l'une à l'autre
  sat(q) { const T = SAT.t; let k = 0; while (k < T.length - 1 && T[k + 1] <= q) k++; const u = k < T.length - 1 ? Math.max(0, Math.min(1, (q - T[k]) / (T[k + 1] - T[k]))) : 0, A = this.satTex(k + 1), B = k < T.length - 1 ? this.satTex(k + 2) : A;
    if (k + 3 <= T.length) image(SAT.dir, k + 3); const ok = t => t && this.g.isTexture(t);
    if (A || B) { this.derS = [A || B, B || A, A && B ? u : 0]; return [this.derS[0], this.derS[1], -9, this.derS[2], 1]; }
    if (this.derS && ok(this.derS[0]) && ok(this.derS[1])) return [this.derS[0], this.derS[1], -9, this.derS[2], 1];
    return [this.vide, this.vide, -9, 0, 1]; }
  // x : heure du modèle (1 = première), vue : [x0, y0, largeur, hauteur] en fractions du monde, quand : instant affiché (ms)
  // fige : geste en cours (déplacement, zoom) : on ne redessine que si la vue change, animations arrêtées, rien n'est préparé d'avance
  dessine(L, x, vue, quand, w, h, orx, rad, fige) { if (this.mort) return; const g = this.g; const ng = L === 'neige' ? 1 : 0; if (ng) L = 'pluie'; this.ng = ng; let l = NOMS.indexOf(L); const dir = l === 4 ? 'nuages' : L, fin = rad && rad !== 'sat' && rad !== 'st' && !ng && (l === 0 || l === 4) && finUtile(vue, w, quand) ? this.finTex(quand) : null, cle = [L + (ng ? 'N' : ''), fin ? 1 : 0, x.toFixed(3), vue.map(v => v.toFixed(6)), Math.round(quand / 6e4), w, h, !!orx, String(rad), !!RAD, SAT ? SAT.dir : '', NOB ? NOB.dir : '', PI ? PI.g : 0, OBC ? OBC.g : 0, rad === 'st' ? [OBV.k, OBV.ap, OBC && OBC.tn ? 1 : 0, OBC && OBC.tx ? 1 : 0].join('/') : '', this.v2 ? [this.v2.nu, this.v2.op, this.v2.jf, this.v2.sol, this.v2.vm, this.v2.chu].join('/') : ''].join(); const anime = !fige && (window.ANIMJEU || (l === 3 && window.ANIM));   // hors lecture, seul le vent bouge tout seul (filets) : les autres couches ne changent qu'avec l'heure ou la vue (flocons et paillettes sont retirés)
    this.fige = !!fige; if (!this.neuf && cle === this.cle && !anime) { this.occupe = this.pompe(fige); return; } this.nd = (this.nd || 0) + 1; this.cle = cle; this.neuf = false; this.manque = false; if (WK) this.win = {};   // fenêtre d'avance refaite par paire()
    x = Math.max(1, Math.min(DB.nh, x)); const vs = rad === 'sat' && SAT;   // mode satellite : les images observées remplacent la prévision (rien d'autre n'est chargé)
    const rdq = (l === 0 || l === 4) && (RSEUL || (RAD && rad && rad !== 'sat' && rad !== 'st')); const v2 = this.v2 || null, sol2 = !!v2 && !!v2.sol, san = !!v2 && l === 4 && (sol2 || !v2.nu);   // v2 : réglages de la nouvelle page Cartes ; san : nuages masqués (leurs images ne sont pas demandées), le fond jour et nuit reste ; sol : fond seul
    let [A, B, a, u, nA] = vs ? this.sat(quand) : rdq ? [null, null, -9, 0, 1] : san ? [this.vide, this.vide, -9, 0, 4] : this.paire(dir, x), R = l === 4 && !vs && !rdq && !sol2 ? this.paire('pluie', x) : [null, null, -9, 0, 1]; if (san && !rdq) { a = R[2]; u = R[3]; } if (rdq && !(RAD && rad) && !v2) l = 0;   // mode radar : aucune image de prévision demandée
    if (l === 4 && R[2] < 0) a = -9; if (vs) l = 5;
    const rd = rad && rad !== 'sat' && (l === 0 || l === 4) && RAD ? this.radar(quand) : null; if (rd && fin) { rd[0] = rd[1] = fin; rd[3] = 0; }   // mode radar : la pluie observée remplace la prévision
    // mode Observé (couche Pluie et nuages) : pluie du radar + nuages observés, dessinés comme les nuages prévus
    const nb = rd && l === 4 && !san && NOB && (this.fond('lumieres.jpg'), this.fond('jour.jpg')) && this.fond('lumieres.jpg') ? this.nobs(quand) : null;   // nuages observés : une fois leurs fonds de carte arrivés, le radar n'attend pas
    // mode Observé des couches Température et Vent (rad = 'st') : la carte des relevés remplace la prévision (une seule image, pas de fondu entre heures)
    // aplat : température du relevé, mini ou maxi (chargés à la demande), vent ; sans aplat (ap = 0), la texture ne sert qu'à la part mesurée (hachures)
    let oc = null, oap = 0; if (rad === 'st' && OBC && (l === 2 || l === 3)) { const k = l === 3 ? 'v' : OBV.k; oap = OBV.ap && k ? 1 : 0;
      { if (k === 'tn' || k === 'tx') obsImg(k); oc = l === 3 && !oap ? this.obcTex(2) : this.obcTex(l, l === 2 && (k === 'tn' || k === 'tx') && OBC[k] ? k : null); A = B = oc; u = 0;   /* vent sans aplat : hachures d'après le réseau des stations de température (le même que les pluviomètres), pas d'après les seules stations de vent */ if (l === 2 && (k === 'tn' || k === 'tx') && !OBC[k]) oap = 0; }
      if (oc) { a = -9; nA = l === 2 || !oap ? 1 : 3; } }
    let uv = null, FO = null; if (rd && nb) { R = rd; [A, B, uv] = nb; a = -9; u = rd[3]; nA = 4; FO = this.fluxObs(rd[5], nb[3]); } else if (rd && v2 && l === 4) { R = rd; A = B = this.vide; a = -9; u = rd[3]; nA = 4; FO = this.fluxObs(rd[5], null); } else if (rd) { [A, B, a, u, nA] = rd; l = 0; FO = this.fluxObs(rd[5], null); } else if (RCARTES.has(this)) { RCARTES.delete(this); for (const j in this.rT) g.deleteTexture(this.rT[j].t); this.rT = {}; this.rG = null; this.derR = null; if (this.fT) { g.deleteTexture(this.fT.t); this.fT = null; } } this.radarVu = !!(rd || vs);   /* iPhone (22/12) : en entrant en mode Observé, les images de prévision déjà en mémoire graphique sont libérées (le radar les remplace ; refaites au retour en Prévision) */ if (IOS && rd) { if (!this.libP) { this.libP = 1; for (const k in this.tx) { const o = this.tx[k]; if (o && o.d && !o.px && /^(nuages|pluie|temp|vent)$/.test(o.d)) { g.deleteTexture(o.t); delete this.tx[k]; } } } } else this.libP = 0;   // sortie du mode Observé : textures radar libérées
    const fm = n => !!(FOND[n] && FOND[n].manque), nu = l === 1 || l === 4 || l === 5 || !!v2; const lg = rdq && !this.mob && !this.tx['terrain.webp'] && (!RAD || RAD.part); let T = lg ? this.fond('terrain-m.webp') : this.fond('terrain.webp') || (rdq && this.tx['terrain-m.webp'] ? this.tx['terrain-m.webp'].t : null), J = nu ? this.fond('jour.jpg') : (oc || this.ng) ? this.fond('hypso.webp') : null; const N = nu ? this.fond('lumieres.jpg') : null;
    if (!T && fm('terrain.webp')) T = this.vide; if (nu && !J && fm('jour.jpg')) J = this.vide; this.fondManque = T === this.vide || J === this.vide; if (this.fondManque) this.manque = true;   /* fond introuvable après les essais : on dessine quand même les données */ if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } g.viewport(0, 0, w, h); if (!T || (nu && !J)) { g.clearColor(.018, .066, .098, 1); g.clear(g.COLOR_BUFFER_BIT); return; } this.fondPret = true;
    let sT = [1, 1], sJ = sT; if (this.relief && !vs && T !== this.vide) { const F = this.reliefFin(T, J, nu ? 'j' : J ? 'h' : null, vue, fige); if (F) { T = F[0] || T; sT = F[0] ? F[2] : sT; if (F[1]) { J = F[1]; sJ = F[2]; } } }
    [A || this.vide, B || this.vide, a > 0 ? this.flux(a - 1) : FO || this.vide, T, J || this.vide, N || this.vide, (v2 && v2.mq && (l === 2 || l === 3) ? this.palX(l, v2) : this.pal[l]) || this.vide, R[0] || this.vide, R[1] || this.vide, this.pal[0]].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
    const TT = (l === 0 || l === 4) && !sol2 && !(rdq && (!RAD || RAD.part)) ? this.paire('temp', Math.max(1, Math.min(DB.nh, x))) : [null, null, -9, 0, 0]; if (rdq && this.av) this.av.clear(); [TT[0] || this.vide, TT[1] || this.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE10 + i); g.bindTexture(g.TEXTURE_2D, t); }); g.uniform1f(this.U('ut'), TT[3]);
    // mode Prévision, couches pluie : AROME-PI au quart d'heure sur les premières heures (voir Carte.pi), mêlé à la pluie de la prévision dans le shader (pm)
    const pp = !rd && !vs && !rad && !sol2 && !this.mini && (l === 0 || l === 4) ? (chargePi(), this.pi(quand)) : (this.piLibere(), null);
    const nep = !pp && rd && (l === 0 || l === 4) ? this.neoPaire(quand) : null;   // images radar : neige des stations (PA et PB sont libres sans la prévision AROME-PI)
    [pp ? pp[0] : nep ? nep[0] : this.vide, pp ? pp[1] : nep ? nep[1] : this.vide, pp && pp[3] >= 0 ? this.fpTex(pp[3]) : this.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE12 + i); g.bindTexture(g.TEXTURE_2D, t); });
    g.uniform1f(this.U('no'), nep ? 1 : 0); g.uniform1f(this.U('uo'), nep ? nep[2] : 0);
    g.uniform1f(this.U('wp'), pp ? pp[4] : 0); g.uniform1f(this.U('pn'), pp && PI && PI.ne ? 1 : 0); const tyT = rd && (l === 0 || l === 4) ? this.tyTex(quand) : null; g.uniform1f(this.U('ty'), tyT ? 1 : 0); g.uniform1f(this.U('up'), pp ? pp[2] : 0); g.uniform1f(this.U('fpo'), pp && pp[3] >= 0 ? 1 : 0); g.uniform1f(this.U('fph'), pp && pp[3] >= 0 && PI && PI.fp ? 1 : 0); if (window.MESP && !rad) MESUREP(quand, pp);
    g.uniform1f(this.U('nt'), TT[0] ? TT[4] : 0); g.uniform1f(this.U('tm'), this.tm = fige && this.tm != null ? this.tm : (window.ANIM_T != null ? window.ANIM_T : (window.ANIM || window.ANIMJEU) ? performance.now() / 1000 : quand / 6e4 % 1e4)); g.uniform1f(this.U('px'), vue[2] / w);
    const dt = new Date(quand), hu = dt.getUTCHours() + dt.getUTCMinutes() / 60, an = (quand - Date.UTC(dt.getUTCFullYear(), 0, 0)) / 864e5, de = -23.44 * Math.cos(2 * Math.PI * (an + 10) / 365) * Math.PI / 180;
    g.uniform2f(this.U('rT'), ...sT); g.uniform2f(this.U('rJ'), ...sJ); g.uniform1f(this.U('v2'), v2 ? 1 : 0); g.uniform1f(this.U('opv'), v2 ? v2.op : 1); g.uniform1f(this.U('vmo'), v2 && v2.vm ? 1 : 0); g.uniform1f(this.U('plat'), v2 && (v2.sol || v2.chu) ? 1 : 0); if (v2) { g.uniform1f(this.U('nuv'), san || (rd && !nb) ? 0 : 1); g.uniform1f(this.U('jfo'), v2.jf); g.uniform1f(this.U('chu'), v2.chu ? 1 : 0); g.uniform1f(this.U('mq'), v2.mq ? 1 : 0); if (this.pcG !== this.gen) { this.pcG = this.gen; g.uniform3fv(this.U('PC'), new Float32Array(v2.pal.flatMap(c => hex(c.replace('#', '')).map(x => x / 255)))); } }
    g.uniform4f(this.U('vue'), ...vue); g.uniform1f(this.U('u'), u); g.uniform1f(this.U('uv'), uv == null ? u : uv); g.uniform1f(this.U('xe'), rd && nb && nb[5] ? nb[5] : 0); g.uniform1f(this.U('n'), nA); g.uniform1f(this.U('n2'), R[4]); g.uniform1f(this.U('ox'), orx ? 1 : 0); g.uniform1f(this.U('cs'), Math.round(22 * Math.min(2, devicePixelRatio || 1))); g.uniform2f(this.U('sol'), hu, de); g.uniform1i(this.U('L'), l); g.uniform1f(this.U('ng'), this.ng || 0); g.uniform1f(this.U('rc'), vs ? 0 : 1); g.uniform1f(this.U('ob'), nb && nb[4] ? 1 : 0); g.uniform1f(this.U('oc'), oc ? 1 : 0); g.uniform1f(this.U('fn'), rd ? 1 : 0);   /* radar : jamais relissé par le shader (31/12, Raph : précis aussi en lecture) */ g.uniform1f(this.U('mes'), rd ? 1 : 0); g.uniform1f(this.U('ap'), oap); /* nuages observés d'avant l'épaisseur infrarouge (sat.json « ep » absent, au plus 4 h) : nuages moyens et hauts rendus épais (bas = 0,85 x panneau 1) ; depuis, satellite.py met lui-même dans le panneau 0 la part opaque des nuages moyens et hauts (émissivité IR) : les voiles de cirrus restent transparents comme en prévision */ /* aussi en mode Observé : la nuit le satellite rate des nuages bas, le radar voit la pluie qui en tombe */ g.uniform2f(this.U('fl'), a > 0 && FLX && FLX.he ? 1 : 0, FO || (a > 0 && l !== 2 && l !== 3 && FLX) ? 1 : 0); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, tyT || this.vide); g.drawArrays(g.TRIANGLES, 0, 3); if ((A && (a > -9 || this.radarVu || oc || sol2)) || this.manque) this.pret = true; this.occupe = this.pompe(fige); if (this.suiteF) { this.suiteF = false; this.neuf = true; } if (this.av) { avance(this.av, this.avH, this.leger ? Math.floor(Math.max(this.x0 + this.leger - 1, this.avH + 9) / LOT) : 1e9, !!this.pret && !this.radarVu); this.av.clear(); }   /* mode Observé : un paquet à la fois, le radar d'abord */ if (window.MES && rd) MESURE(quand, rd[0], rd[1], nb, FO); }
}
// mesure (banc d'essai, window.MES = []) : pour chaque dessin en mode Observé, la paire radar affichée est-elle celle de l'instant ?
const MESURE = (q, A, B, nb, FO) => { const T = RAD.t; let k = 0; while (k < T.length - 1 && T[k + 1] <= q) k++; const ea = 'radar' + (k + 1), eb = k < T.length - 1 ? 'radar' + (k + 2) : ea; window.MES.push({ n: performance.now(), q, ok: !!A && A._id === ea && !!B && B._id === eb, nb: !!nb, fo: !!FO, w: RATT }); RATT = 0; };
// mesure AROME-PI (banc d'essai, window.MESP = []) : pour chaque dessin en mode Prévision, la paire AROME-PI affichée est-elle celle de l'instant ?
const MESUREP = (q, pp) => { const w = piPoids(q); let ok = true; if (w > 0) { const P = PI, n = P.t.length, k = piK(P, q); ok = !!pp && pp[0]._id === 'pi' + (k + 1) && pp[1]._id === 'pi' + (k < n - 1 ? k + 2 : k + 1); }
  window.MESP.push({ n: performance.now(), q, pi: w > 0, w: +w.toFixed(3), ok, fo: !!(pp && pp[3] >= 0), att: PATT }); PATT = 0; };
// valeur sous un point, dans l'unité de la couche
function valeur(L, x, px, py, q, qp) { if (L === 'neige') L = 'pluie'; if (L === 'nuages' && q && NOB) { const c = nobsChoix(q); if (c) { const b = image(NOB.dir, c.k + 1); if (!b) return null; const v = j => pixel(b, px, py, j, 4)[0]; return (NOB.f[c.k] || {}).ep ? 100 * (1 - (1 - v(0) / 255) * (1 - v(1) / 255)) : 100 * Math.min(1, (v(0) + v(1)) / 255); } }   /* « ep » : panneau 0 = bas ou part opaque des moyens/hauts, même formule que la prévision ; avant : couches disjointes (un seul sommet par pixel), on additionnait bas et moyens/hauts */
  const rk = RAD && q && (L === 'pluie') ? (() => { const T = RAD.t; let k = 0; while (k < T.length - 1 && Math.abs(T[k + 1] - q) < Math.abs(T[k] - q)) k++; return k + 1; })() : 0; const h = Math.max(1, Math.min(DB.nh, Math.round(x))), b = rk ? image('radar', rk) : image(L === 'risque' ? 'pluie' : L, h); if (!b) return null;
  // mode Prévision : la pluie AROME-PI de l'échéance la plus proche, mêlée avec le même poids que sur la carte
  const wp = L === 'pluie' && !rk && qp ? piPoids(qp) : 0; let zp = 0; if (wp > 0) { const P = PI, T = P.t; let k = 0; while (k < T.length - 1 && Math.abs(T[k + 1] - qp) < Math.abs(T[k] - qp)) k++; if (!PBLOB[k + 1]) { pGet(k + 1); return null; } const bp = image('pi' + P.g + '_', k + 1); if (!bp) return null; zp = pixel(bp, px, py, 0, 2)[0] / 252; } const np = Math.max(1, Math.round(b.height / (b.width * .625))), v = (k, n) => pixel(b, px, py, k, n === 1 ? np : n)[0];

  if (L === 'temp') { let t = v(0, 1) / 3.6 - 25; if (TER) { const d = pixel(TER, px, py); if (d[2] > 70) t -= (d[1] - 128) * 6 * .0065; } return t; } if (L === 'vent') return [v(0, 3) / 1.25, (v(1, 3) - 128) / 3.6 * 3.6, (v(2, 3) - 128) / 3.6 * 3.6]; if (L === 'pluie') { const q = v(0, 1) / 252 * (1 - wp) + zp * wp; return q < .08 ? 0 : .06 * Math.pow(1000, q); } if (L === 'risque') return np < 2 ? 0 : v(1, np) / 255; return 100 * (1 - (1 - v(0, 4) / 255) * (1 - v(1, 4) / 255)); }
// valeur observée sous un point (mode Observé des couches Température et Vent) : null en attendant, NaN là où rien n'est mesuré (mer, loin des stations)
function valeurObs(L, px, py, k) { const b = !OBC ? null : L === 'temp' ? (k && OBC[k]) || OBC.t : L === 'vent' ? OBC.v : null; if (!b) return null; if (TER && pixel(TER, px, py)[2] <= 70) return NaN; const d = pixel(b, px, py, 0, L === 'vent' ? 3 : 1); if (d[1] < 128) return NaN; return L === 'temp' ? d[0] / 3.6 - 25 : d[0] / 1.25; }
// vent observé en grille légère, pour les filets (nul là où rien n'est mesuré : les filets n'y bougent pas)
function champObs() { if (!OBC || !OBC.v) return null; if (OBCH && OBCH.g === OBC.g) return OBCH.F; const b = OBC.v, c = document.createElement('canvas'); c.width = 150; c.height = 94; const g = c.getContext('2d', { willReadFrequently: true }), P = k => { g.drawImage(b, 0, k * b.height / 3, b.width, b.height / 3, 0, 0, 150, 94); const d = g.getImageData(0, 0, 150, 94).data, o = new Float32Array(14100); for (let i = 0; i < 14100; i++) o[i] = (d[i * 4] - 128); return o; }; OBCH = { g: OBC.g, F: [P(1), P(2)] }; return OBCH.F; }
const CH = {}; // vent en grille légère, pour les filets
function champ(x) { const h = Math.max(1, Math.min(DB.nh, Math.round(x))); if (CH[h]) return CH[h]; const b = image('vent', h); if (!b) return null; const c = document.createElement('canvas'); c.width = 150; c.height = 94; const g = c.getContext('2d', { willReadFrequently: true }), P = k => { g.drawImage(b, 0, k * b.height / 3, b.width, b.height / 3, 0, 0, 150, 94); const d = g.getImageData(0, 0, 150, 94).data, o = new Float32Array(14100); for (let i = 0; i < 14100; i++) o[i] = (d[i * 4] - 128); return o; }; return (CH[h] = [P(1), P(2)]); }
// orage visible à l'heure h dans la zone b = [x0, y0, x1, y1] (fractions de la carte) ? panneau « orage » de l'image de pluie, lu en petit une fois par heure ; null tant que l'image n'est pas décodée
const ORC = {}; function orage(h, b) { h = Math.round(h); let o = ORC[h];
  if (!o) { const q = DB.im['pluie' + h]; if (!q || !q.b) { image('pluie', h); return null; }
    try { const W = 300, H = Math.round(300 * q.b.height / q.b.width), H2 = Math.round(H / 2), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(q.b, 0, 0, W, H);
      const d = x.getImageData(0, H2, W, H - H2).data, r = new Uint8Array(W * (H - H2)); for (let k = 0; k < r.length; k++) r[k] = d[k * 4]; o = ORC[h] = { W, H: H - H2, r }; } catch (e) { return false; } }
  const X0 = Math.max(0, Math.floor((b ? b[0] : 0) * o.W)), X1 = Math.min(o.W, Math.ceil((b ? b[2] : 1) * o.W)), Y0 = Math.max(0, Math.floor((b ? b[1] : 0) * o.H)), Y1 = Math.min(o.H, Math.ceil((b ? b[3] : 1) * o.H));
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (o.r[y * o.W + x] > 64) return true; return false; }
// pluie verglaçante dans la zone b à l'instant q (ms) ? canal bleu de l'image AROME-PI la plus proche, lu en petit ; false hors de la période AROME-PI, null tant que l'image n'est pas décodée
const VGC = {}; function verglas(q, b) { const P = piActif(); if (!P || !P.ne || !(piPoids(q) > 0)) return false; const T = P.t; let k = 0; while (k < T.length - 1 && Math.abs(T[k + 1] - q) < Math.abs(T[k] - q)) k++; k++;
  const id = P.g + '_' + k; let o = VGC[id];
  if (!o) { const bl = PBLOB[k]; if (!bl) { pGet(k); return null; } o = VGC[id] = { r: null }; for (const x of Object.keys(VGC)) if (!x.startsWith(P.g + '_')) delete VGC[x];
    createImageBitmap(bl, 0, 0, 2250, 1406, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: 375, resizeHeight: 234, resizeQuality: 'medium' }).then(im => { const c = document.createElement('canvas'); c.width = 375; c.height = 234; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, 375, 234).data, r = new Uint8Array(375 * 234); for (let i = 0; i < r.length; i++) r[i] = d[i * 4] > 8 && d[i * 4 + 2] > 110 ? 1 : 0; o.r = r; dit(); }, () => { delete VGC[id]; }); return null; }
  if (!o.r) return null; const X0 = Math.max(0, Math.floor((b ? b[0] : 0) * 375)), X1 = Math.min(375, Math.ceil((b ? b[2] : 1) * 375)), Y0 = Math.max(0, Math.floor((b ? b[1] : 0) * 234)), Y1 = Math.min(234, Math.ceil((b ? b[3] : 1) * 234)); let n = 0;
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (o.r[y * 375 + x] && ++n >= 3) return true; return false; }
// satellite (d/sat.json) : 12 images des 3 dernières heures, rechargées au plus toutes les 10 min ; null si rien de récent
let SATG = 0; const chargeSat = () => { if (DB.sat && Date.now() - DB.satT < 6e5) return DB.sat; DB.satT = Date.now();
  return (DB.sat = prendre('d/sat.json', { cache: 'no-cache', lire: jsonDe }).catch(() => null).then(o => { const F = o && Array.isArray(o.frames) ? o.frames.filter(f => f && f.f && Date.parse(f.t)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)) : [];
    if (!F.length || Date.now() - Date.parse(F[F.length - 1].t) > 108e5) return null; if (SAT && SAT.cle === F.map(f => f.t).join()) return SAT;
    const dir = 'sat' + ++SATG + '_'; return Promise.all(F.map(f => prendre('d/' + f.f + '?t=' + f.t.replace(/\W/g, '')).catch(() => null))).then(L => { const ok = F.filter((f, k) => L[k]); if (!ok.length) return null; L.filter(Boolean).forEach((b, k) => { brut[dir + (k + 1)] = b; });
      const S = { t: ok.map(f => Date.parse(f.t)), obs: ok.length, dir, cle: F.map(f => f.t).join() }, n = ok.length;
      return new Promise(res => { const t0 = performance.now(), go = () => (image(dir, n) && image(dir, Math.max(1, n - 1))) || performance.now() - t0 > 4000 ? res() : setTimeout(go, 40); go(); }).then(() => { SAT = S; dit(); return SAT; }); }); }).catch(() => null).then(r => { if (!r) DB.sat = null; return r; })); };   // rien : on réessaiera à la prochaine demande
// nuages observés (liste « nuages » de sat.json) : images 4 panneaux comme les nuages prévus ; liste vide ou null = on les oublie
// image(s) de nuages pour l'instant q (ms) : a, b = les deux images qui l'encadrent (écart ≤ 45 min), u = fondu doux de a vers b (0 près de a, 1 près de b),
// k = celle qui domine (c'est son heure qu'on annonce) ; hors de la liste, la plus proche à moins de 40 min ; t, estime, base : de l'image k
const nobsChoix = q => { if (!NOB) return null; const T = NOB.t, n = T.length; let a = 0; while (a < n - 1 && T[a + 1] <= q) a++; let b = a, u = 0, f = 0;
  if (q > T[a] && a < n - 1 && T[a + 1] - T[a] <= 27e5) { b = a + 1; f = (q - T[a]) / (T[b] - T[a]); const x = Math.max(0, Math.min(1, (f - .15) / .7)); u = x * x * (3 - 2 * x); }
  // après la dernière image (20/12, Raph : nuages de 0 h 20 sous le radar de 0 h 50) : la dernière image glisse jusqu'à l'instant q le long du mouvement du dernier
  // intervalle (sat.json, nuages_fl), 45 min au plus ; annoncée « nuages estimés », d'après l'image de son heure
  else if (a === n - 1 && n >= 2 && q > T[a] && q - T[a] <= 27e5 && NOB.fl && NOB.f[a] && NOB.f[a - 1] && NOB.f[a].i > NOB.f[a - 1].i && T[a] - T[a - 1] > 0 && T[a] - T[a - 1] <= 27e5) {
    return { a, b: a, u: 0, f: 0, k: a, t: q, estime: true, base: T[a], xe: (q - T[a]) / (T[a] - T[a - 1]), jx: [NOB.f[a - 1].i, NOB.f[a].i] }; }
  else { if (a < n - 1 && Math.abs(T[a + 1] - q) < Math.abs(T[a] - q)) a = a + 1; b = a; if (Math.abs(T[a] - q) > 24e5) return null; }
  const k = u < .5 ? a : b, e = NOB.f[k] || {}; return { a, b, u, f, k, t: T[k], estime: !!e.estime, base: e.estime && Date.parse(e.base) ? Date.parse(e.base) : null }; };
// radar frais sans recharger la page : toutes les 60 s (page visible ; Raph, 18/12 : 60 s plutôt que 30, moins lourd), on regarde si radar.json a changé (requête HEAD, quelques octets, lue dans R2 par la garde
// de index.html ; le circuit radar direct l'y met moins d'une minute après la sortie de l'image) ; seulement s'il est PLUS RÉCENT (last-modified), on recharge
// les ~8 Mo : une copie de cache un peu plus vieille (Cloudflare la garde 10 s au plus) ne fait ni retour en arrière ni rechargement pour rien ; rechargé :
// événement « emb-radar » (app.js relit alors la pluie dans l'heure)
const plusNeuf = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return x && y ? x > y : a !== b; };
let SUIVI_R = 0, SUIVI_EN = 0; const suiviRadar = () => { if (SUIVI_R) return; const voit = () => { if (document.visibilityState !== 'visible' || !RAD || RAD.part || !DB.radarLM || SUIVI_EN) return;
  fetch((DB.radarF || 'd/radar.json') + VER, { method: 'HEAD', cache: 'no-cache' }).then(r => { const lm = r.ok && (r.headers.get('last-modified') || r.headers.get('etag')); if (lm && plusNeuf(lm, DB.radarLM)) { SUIVI_EN = 1; DB.radar = null; return MOTEUR.chargeRadar().then(x => { dit(); if (x) dispatchEvent(new Event('emb-radar')); }); } }).catch(() => {}).then(() => { SUIVI_EN = 0; }); }; SUIVI_R = setInterval(voit, 6e4); if (document.addEventListener) document.addEventListener('visibilitychange', voit); };   // retour sur l'appli : vérifié tout de suite, sans attendre la minute
// radar image par image (1/1/2027, Raph : en 4G faible, le radar demandé par le widget n'arrivait pas en 40 s, il fallait tout le fichier de 4 h, 8 à 14 Mo, avant de montrer quoi que ce soit).
// d/radar_i.json : { t : heures des images des 2 dernières heures, obs, dec : rang de la première dans le fichier de mouvement } ; images d/radar_i_HMM.webp et mouvement
// d/radar_fl_HMM.webp (H = heure UTC modulo 4, outils/radar_direct.py). La dernière image d'abord : elle est montrée seule (RAD.part), le film complet suit ; ensuite, à chaque nouvelle
// image, seulement elle (≈ 200 ko au lieu de tout le fichier). Index absent, illisible ou en retard de plus de 20 min : null, et l'ancien fichier prend le relais.
const RVU = new Map(), RNOM = t => { const k = new Date(t).toISOString(); return (+k.slice(11, 13) % 4) + k.slice(14, 16) + '.webp?t=' + k.slice(0, 16).replace(/\D/g, ''); };
const poseRadar = (T, fl, part) => { for (const k in brut) if (/^radar\d+$/.test(k)) delete brut[k]; T.forEach((t, k) => { brut['radar' + (k + 1)] = RVU.get(t); }); const n = T.length;
  RAD = { t: T, obs: n, fl, part, g: (RAD ? RAD.g : 0) + 1 }; for (const k in RKO) delete RKO[k]; for (const k in RDEC) { if (RDEC[k].b) RDEC[k].b.close(); delete RDEC[k]; } rDec(n); if (n > 1) rDec(n - 1);
  return new Promise(res => { const t0 = performance.now(), go = () => ((RDEC[n] || {}).b && (n < 2 || (RDEC[n - 1] || {}).b)) || performance.now() - t0 > 4000 ? res() : setTimeout(go, 40); go(); }).then(() => { dit(); RCB.forEach(f => f()); return RAD; }); };
const radarVite = () => { let lmI = null; const lis = () => prendre('d/radar_i.json' + VER, { pr: 'high', cache: 'no-cache', est: 2e3, n: 1, muet: 1, lire: jsonDe, entetes: h => { lmI = h.get('last-modified') || h.get('etag'); } });
  return lis().catch(e => { if (e === 404) throw e; return lis(); }).then(o => {   // absent : l'ancien fichier tout de suite ; coupure : un nouvel essai
  const T = o && Array.isArray(o.t) ? o.t.map(Date.parse) : []; if (!T.length || T.some(t => !t) || Date.now() - T[T.length - 1] > 12e5) return null; if (RAD && !RAD.part && RAD.t[RAD.obs - 1] >= T[T.length - 1]) { DB.radarLM = lmI; DB.radarF = 'd/radar_i.json'; return RAD; }
  const une = t => RVU.has(t) ? Promise.resolve(1) : prendre('d/radar_i_' + RNOM(t), { pr: t === T[T.length - 1] ? 'high' : 'low', est: 2e5, n: 3, muet: 1 }).then(b => { RVU.set(t, b); return 1; }, () => 0), der = T[T.length - 1];
  const d0 = performance.now(); return une(der).then(ok => { if (!ok) return null; DB.radarMs = performance.now() - d0; DB.radarLM = lmI; DB.radarF = 'd/radar_i.json';
    // le reste : les plus récentes d'abord, 3 à la fois ; une image manquante est sautée (le mouvement, rangé par image, est alors laissé de côté)
    const suite = () => { const L = T.slice(0, -1).reverse(), fil = async () => { for (let t; (t = L.shift());) await une(t); };
      return Promise.all([fil(), fil(), fil(), prendre('d/radar_fl_' + RNOM(der), { est: 7e4, n: 2, muet: 1 }).catch(() => null).then(b => b ? fluxObs(b, T.length - 1 + (o.dec || 0)) : null).catch(() => null)]).then(x => { const V = T.filter(t => RVU.has(t)), fl = x[3] && V.length === T.length ? x[3].subarray((o.dec || 0) * 224 * 70) : null;
        for (const t of [...RVU.keys()]) if (!T.includes(t)) RVU.delete(t); return poseRadar(V, fl, 0); }); };
    if (RAD) return suite(); return poseRadar([der], null, 1).then(r => { const t0 = performance.now(), f = () => ['terrain.webp', 'terrain-m.webp'].some(n => FOND[n] && FOND[n].b) || performance.now() - t0 > 8000 ? suite().catch(() => {}) : setTimeout(f, 80); f(); return r; });   /* le fond de carte d'abord, le film ensuite */ }); }).catch(() => null); };
// fond de carte demandé sans dessin en cours (fonds des nuages, chargés derrière le radar)
const fondDe = n => { for (const c of DB.cartes) if (c.g && !c.mort && !c.mini) return c.fond(n); return null; };
let NOBG = 0; const chargeNuagesObs = (L, fl) => { const nL = (L || []).length; L = (L || []).map((f, i) => f && { ...f, i }).filter(f => f && f.f && Date.parse(f.t)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)); L = L.filter(f => !f.estime || !L.some(r => !r.estime && Date.parse(r.t) === Date.parse(f.t))); if (L.length) { const tf = Date.parse(L[L.length - 1].t); L = L.filter(f => Date.parse(f.t) >= tf - RHIST - 6e5); }   // comme le radar : 2 dernières heures (marge de 10 min) if (!L.length) { NOB = null; dit(); return Promise.resolve(null); }
  const cle = L.map(f => f.t).join() + (fl || ''); if (NOB && NOB.cle === cle) return Promise.resolve(NOB); if (DB.nob && DB.nob.cle === cle) return DB.nob.p.catch(() => null); const dir = 'satn' + ++NOBG + '_';
  const vfl = fl ? prendre('d/' + fl + '?t=' + L[L.length - 1].t.replace(/\W/g, '')).catch(() => null).then(b => fluxObs(b, nL - 1)) : Promise.resolve(null);   // champ de mouvement des nuages (nL - 1 tuiles), facultatif
  const p = Promise.all(L.map(f => prendre('d/' + f.f + '?t=' + f.t.replace(/\W/g, '')).catch(() => null))).then(B => { const ok = L.filter((f, k) => B[k]); if (!ok.length) { NOB = null; return null; }
    const Bs = B.filter(Boolean); Bs.forEach((b, k) => { brut[dir + (k + 1)] = new Blob([b], { type: 'image/webp' }); });
    // toutes les images sont décodées d'avance (750 px de large, un seul canal) : l'animation ne décode plus rien en route, donc ni saccade ni trou
    const W = 800, H = Math.round(W * 3752 / 1500), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d', { willReadFrequently: true });
    const canal = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: W, resizeHeight: H, resizeQuality: 'medium' }).then(im => { cx.clearRect(0, 0, W, H); cx.drawImage(im, 0, 0); im.close(); const d = cx.getImageData(0, 0, W, H).data, r = new Uint8Array(W * H); for (let i = 0; i < r.length; i++) r[i] = d[i * 4]; return r; }).catch(() => new Uint8Array(W * H));   // image illisible : ciel vide à cette heure plutôt qu'un chargement sans fin
    const px = [], fil = async () => { for (let k; (k = px.length) < Bs.length;) { px[k] = null; px[k] = await canal(Bs[k]); } };   // 3 décodages en parallèle
    return Promise.all([fil(), IOS ? 0 : fil(), IOS ? 0 : fil(), vfl]).then(x => { NOB = { t: ok.map(f => Date.parse(f.t)), f: ok, dir, cle, px, W, H, fl: x[3] }; dit(); return NOB; }); });
  const o = DB.nob = { cle, p }; p.catch(() => null).then(r => { if (!r && DB.nob === o) DB.nob = null; }); return p.catch(() => null); };   // échec : rien de gardé, on réessaiera
// pluie (mm/h) et part de neige au point [px, py] (fractions de la carte) : k = 'r' image radar n° i, 'p' heure i de la prévision, 'q' échéance n° i d'AROME-PI.
// Lit l'image telle qu'elle est affichée (aucune autre source) ; undefined : image pas encore là (elle est demandée) ; null : illisible
const tDe = (tt, px, py) => { let t = tt / 3.6 - 25; if (TER) { const d = pixel(TER, px, py); if (d[2] > 70) t -= (d[1] - 128) * 6 * .0065; } return t; }, mmDe = v => v / 252 < .08 ? 0 : .06 * Math.pow(1000, Math.min(1, v / 252)), neigeT = (tt, px, py) => Math.max(0, Math.min(1, (2.5 - tDe(tt, px, py)) / 3));
const lisPts = (b, P) => WK ? wEnvoie({ op: 'pts', b, P }).then(m => m.err ? null : m.V) : createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(im => { const np = Math.max(1, Math.round(im.height / (im.width * .625))), V = P.map(q => [...pixel(im, q[0], q[1], 0, np)].slice(0, 3)); im.close(); return V; }).catch(() => null);
const TYB = {}; const point = (k, i, px, py, h) => { const P = [[px, py]];
  if (k === 'q') { const A = piActif(); if (!A || i < 1 || i > A.t.length) return null; const b = PBLOB[i]; if (!b) { pGet(i); return undefined; } const t = h && brut['temp' + h]; return Promise.all([lisPts(b, P), t ? lisPts(t, P) : null]).then(([V, N]) => V && { v: mmDe(V[0][0]), n: A.ne ? V[0][1] / 255 : N ? neigeT(N[0][0], px, py) : null, t: N ? tDe(N[0][0], px, py) : null }); }
  if (k === 'r') { const b = RAD && brut['radar' + i]; if (!b) return null; const q = RAD.t[i - 1], L = PI && PI.ty || []; let e = null; for (const x of L) if (Math.abs(x.t - q) <= 3 * 36e5 && (!e || Math.abs(x.t - q) < Math.abs(e.t - q))) e = x;
    const ty = e ? TYB[e.i] || (TYB[e.i] = prendre(e.i).catch(() => { delete TYB[e.i]; return null; })) : Promise.resolve(null);
    return Promise.all([lisPts(b, P), ty.then(t => t ? lisPts(t, P) : null)]).then(([V, N]) => V && { v: mmDe(V[0][0]), n: N ? N[0][1] / 255 : null }); }
  if (i < 1 || i > DB.nh) return null; const a = brut['pluie' + i], t = brut['temp' + i]; if (!a || !t) { const c = Math.floor((i - 1) / LOT); if (!a) lot('pluie', c); if (!t) lot('temp', c); return DB.mq['pluie' + i] ? null : undefined; }
  return Promise.all([lisPts(a, P), lisPts(t, P)]).then(([V, N]) => V && { v: mmDe(V[0][0]), n: N ? neigeT(N[0][0], px, py) : null, t: N ? tDe(N[0][0], px, py) : null }); };
return { point, memeEmp, Carte, valeur, champ, progres, chargeObsC, obsc: () => OBC, obv: OBV, obsImg, valeurObs, champObs, orage, verglas, piPoids, piPret, prevVit, piVit, radarVit, pi: () => piActif(), chargePi, radar: () => RAD, sat: () => SAT, chargeSat, nobs: () => NOB, nobsChoix, radarPret, boucleRadar: q => { RBOU = q; }, chargeNuagesObs, surRadar: f => { RCB.push(f); if (RAD) f(); return () => { const i = RCB.indexOf(f); if (i >= 0) RCB.splice(i, 1); }; }, chargeRadar() { if (DB.radar) return DB.radar; suiviRadar(); const q = DB.radar = radarVite().then(r => r || (RAD ? null : MOTEUR.radarGros()), () => MOTEUR.radarGros()).then(r => { if (!r && DB.radar === q) DB.radar = null; return r; }); return q; },
  // un seul fichier de 4 h (d/radar.json, 8 à 14 Mo) : secours, quand les images séparées manquent ou sont en retard (circuit radar direct arrêté)
  radarGros() { const q = prendre('d/radar.json' + VER, { cache: 'no-cache', est: 4e6, lire: jsonDe, entetes: h => { DB.radarLM = h.get('last-modified') || h.get('etag'); DB.radarF = null; } }).then(o => { if (!o || !o.t || !o.t.length) return;
      /* 22/12 (Raph) : radar limité aux 2 dernières heures (avant la dernière image observée) ; les images plus anciennes ne sont ni gardées ni décodées (mémoire, iPhone) */
      const dR = (() => { const tO = Date.parse(o.t[(o.obs || o.t.length) - 1]); let d = 0; while (d < o.t.length - 2 && Date.parse(o.t[d]) < tO - RHIST) d++; return d; })();
      if (dR) { o.t = o.t.slice(dR); o.i = o.i.slice(dR); if (o.obs) o.obs -= dR; }
      for (const k in brut) if (/^radar\d+$/.test(k) && +k.slice(5) > o.i.length) delete brut[k];
      o.i.forEach((b, k) => { brut['radar' + (k + 1)] = new Blob([b64o(b)], { type: 'image/webp' }); }); RVU.clear(); const n = o.obs || o.t.length, fb = typeof o.fl === 'string' ? new Blob([b64o(o.fl)], { type: 'image/webp' }) : null;   // fl : mouvement d'une image à la suivante (facultatif)
    return fluxObs(fb, o.t.length - 1 + dR).then(fl => { if (fl && dR) fl = fl.subarray(dR * 224 * 70); RAD = { t: o.t.map(Date.parse), obs: n, fl, g: (RAD ? RAD.g : 0) + 1 }; for (const k in RKO) delete RKO[k]; for (const k in RDEC) { if (RDEC[k].b) RDEC[k].b.close(); delete RDEC[k]; } rDec(n);   /* images décodées de l'ancienne série oubliées : leurs numéros désignent maintenant d'autres heures (décalées de 3 à chaque mise à jour) */ rDec(Math.max(1, n - 1)); return new Promise(res => { const t0 = performance.now(), go = () => ((RDEC[n] || {}).b && (RDEC[Math.max(1, n - 1)] || {}).b) || performance.now() - t0 > 4000 ? res() : setTimeout(go, 40); go(); }); }).then(() => { dit(); RCB.forEach(f => f()); return RAD; }); }).catch(() => null);   // rien : on réessaiera à la prochaine demande
    return q; }, radarSeul: v => { RSEUL = !!v; dit(); }, radarComplet: () => !RAD || !RAD.part, radarLent: () => (DB.radarMs || 0) > 900, fondsNuages: () => { const a = fondDe('lumieres.jpg'), b = fondDe('jour.jpg'); return !!(a && b); }, relance, prevPret, manque: () => Object.keys(DB.mq).length, init(nh, v) { DB.nh = nh; VER = v; DB.flx = null; if (DB.nc) chargeFlux(); }, lu: dir => Object.keys(brut).some(k => k.startsWith(dir)) };
})();
