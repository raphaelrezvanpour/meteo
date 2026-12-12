// moteur de carte : les valeurs du modèle sont interpolées puis coloriées par la carte graphique
const MOTEUR = (() => {
const VS = `#version 300 es
in vec2 a; uniform vec4 vue; out vec2 p; void main(){ p = vue.xy + (a*.5+.5)*vec2(1.,-1.)*vue.zw + vec2(0.,vue.w); gl_Position = vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D A,B,F,T,J,N,P,C,D,Q,TA,TB; uniform float u,uv,n,n2,cs,ox,ut,nt,tm,px; uniform int L; uniform vec2 fl,sol;
#define VAR 1

float hs(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
vec2 hs2(vec2 q){ return vec2(hs(q), hs(q+17.3)); }
// température au sol, recalée sur le relief fin (comme la couche Température)
float tC(float terre){ float x = mix(texture(TA, vec2(clamp(p.x,.0006,.9994), clamp(p.y,.0006,.9994)/nt)).r, texture(TB, vec2(clamp(p.x,.0006,.9994), clamp(p.y,.0006,.9994)/nt)).r, ut)*255./3.6-25.; return x - (texture(T,p).g*255.-128.)*6.*.0065*terre; }
// part de neige (même règle que le site : tout en neige sous -0,5 °C, moitié à +1 °C)
float neigeF(float terre){ if (nt < .5) return 0.; return clamp((2.5 - tC(terre))/3., 0., 1.); }
// neige : nacre -> lavande -> violet, plus soutenu quand ça tombe fort
vec3 palN(float x){ vec3 a = vec3(.80,.79,1.), b = vec3(.70,.64,.99), c = vec3(.58,.46,.96), d = vec3(.47,.30,.89), e = vec3(.36,.17,.74);
  return x < .3 ? mix(a,b,smoothstep(.085,.3,x)) : x < .5 ? mix(b,c,smoothstep(.3,.5,x)) : x < .7 ? mix(c,d,smoothstep(.5,.7,x)) : mix(d,e,smoothstep(.7,.95,x)); }
// scintillement : quelques points brillants fixes à l'écran, qui respirent
float paillette(){ return 0.; vec2 c = floor(gl_FragCoord.xy/3.); float h = hs(c); if (h < .965) return 0.; return (.55+.45*sin(tm*2.3+h*40.)) * (1.-smoothstep(.0,1.6,length(fract(gl_FragCoord.xy/3.)-.5)*3.)); }
float grain(){ return 0.; vec2 c = floor(gl_FragCoord.xy/4.); vec2 o = hs2(c)*.6+.2; float h = hs(c+9.); return step(.55,h)*(1.-smoothstep(.12,.3,length(fract(gl_FragCoord.xy/4.)-o))); }
// flocons qui tombent (animés pendant la lecture)
float flocons(){ return 0.; float s = 0.; for (int i=0;i<2;i++){ float k = 18.+float(i)*10.; vec2 fc = gl_FragCoord.xy + vec2(sin(tm*.45+float(i))*3., tm*(6.+float(i)*3.)); vec2 c = floor(fc/k), f = fract(fc/k); vec2 o = hs2(c+float(i)*31.)*.7+.15; float r = (.8+float(i)*.3)/k; s += (1.-smoothstep(r*.35, r, length(f-o))) * step(.58, hs(c+5.)); } return s; }

float g(sampler2D s, vec2 q, float k, float m){ q = clamp(q, vec2(.0006), vec2(.9994)); return texture(s, vec2(q.x, (k+q.y)/m)).r; }
float g(sampler2D s, vec2 q, float k){ return g(s,q,k,n); }
vec2 f(float s){ vec2 q = vec2(p.x*.5, (s+p.y)*.5), m = vec2(.5/224.,.5/140.); q = vec2(clamp(q.x,m.x,.5-m.x), clamp(q.y, s*.5+m.y, s*.5+.5-m.y)); return (vec2(texture(F,q).r, texture(F,q+vec2(.5,0.)).r)*255.-128.)/vec2(2250.,1406.)*fl.y; }
float v(vec2 d, vec2 q, float k){ return mix(g(A,q-d*uv,k), g(B,q+d*(1.-uv),k), uv); }
float rr(vec2 e, vec2 q){ return mix(g(C,q-e*u,0.,n2), g(D,q+e*(1.-u),0.,n2), u); }
// lisse les paliers de compression sans toucher aux vrais contrastes
float doux(sampler2D s, float seuil){ float c = g(s,p,0.), m = c*2.; vec2 e = vec2(1./1500.,1./938.)*3.2; for(int i=0;i<8;i++){ float a = float(i)*.7854, q = i%2==0?1.:2.; m += g(s,p+vec2(cos(a),sin(a))*e*q,0.); } m/=10.; return mix(m,c,smoothstep(seuil*.6,seuil*1.6,abs(c-m))); }
vec3 pal(float x){ return texture(P, vec2(clamp(x,.002,.998),.5)).rgb; }
// jour ou nuit, point par point : hauteur réelle du soleil, la nuit avance d'est en ouest
float jour(){ float lon = radians(-12.6+p.x*22.5), lat = 2.*atan(exp(radians(60.2789-p.y*14.0625)))-1.5708, ha = radians((sol.x-12.)*15.)+lon; float e = sin(lat)*sin(sol.y)+cos(lat)*cos(sol.y)*cos(ha); return smoothstep(-.15,.06,e); }
// nuages vus de l'espace : blancs, en volume (lumière du nord-ouest), bords cotonneux, voiles d'altitude fibreux ; translucides pour laisser deviner le sol
float hc(vec2 q){ vec3 r = fract(q.xyx*.1031); r += dot(r, r.yzx+33.33); return fract((r.x+r.y)*r.z); }
float vn(vec2 q){ vec2 i = floor(q), w = fract(q); w = w*w*(3.-2.*w); return mix(mix(hc(i),hc(i+vec2(1.,0.)),w.x), mix(hc(i+vec2(0.,1.)),hc(i+vec2(1.,1.)),w.x), w.y); }
float fb(vec2 q){ return vn(q)*.62 + vn(q*2.17+vec2(7.3,1.9))*.38 - .5; }
vec3 cl3(vec2 d, vec2 q){ return vec3(v(d,q,0.), v(d,q,1.), v(d,q,2.)); }
float cv(vec3 c){ return 1.-(1.-.95*smoothstep(.16,.5,c.x))*(1.-.86*smoothstep(.16,.58,c.y)); }
// épaisseur : bas + moyens + sommets froids (infrarouge) là où il y a des nuages
float ep(vec3 c){ float cov = 1.-(1.-c.x)*(1.-c.y); return clamp(.45*c.x + .3*c.y + .5*smoothstep(.22,.6,c.z)*cov, 0., 1.); }
vec4 nuage(vec2 d, float jo){ vec2 e = vec2(1./1500.,1./938.)*3.4; vec3 c0 = cl3(d,p), x1 = cl3(d,p+vec2(e.x,0.)), x2 = cl3(d,p-vec2(e.x,0.)), y1 = cl3(d,p+vec2(0.,e.y)), y2 = cl3(d,p-vec2(0.,e.y)), m3 = (c0*2.+x1+x2+y1+y2)/6.;
  float bord = smoothstep(0.,.8,mix(g(A,p,3.),g(B,p,3.),uv)); vec2 qn = (p-d*uv)*vec2(1500.,938.); float nz = fb(qn*.45), ne = fb(qn*.2)-fb(qn*.2+vec2(.25,.25));
  float E = ep(m3), En = E + nz*.16*(1.-.6*E), x = clamp((En-.03)/.97, 0., 1.);
  // opacité progressive : fins ~0,15-0,3, moyens ~0,6-0,65, épais ~0,9
  float cov = 1.-(1.-m3.x)*(1.-m3.y), sh = smoothstep(.12,.42, cov+nz*.3), Ex = E+nz*.12, ab = sh*(.15+.42*smoothstep(.05,.4,Ex)+.4*smoothstep(.38,.78,Ex)), body = smoothstep(.12,.6,E), th = smoothstep(.35,.85,E);
  // modelé : plus bombé sur les épais
  float gx = ep(x1)-ep(x2), gy = ep(y1)-ep(y2); vec3 nr = normalize(vec3(-gx*3.5, -gy*3.5, 1.)); float sd = clamp(dot(nr, normalize(vec3(-1.,-1.,1.2)))/.647-1., -.8, .6)*mix(.5,1.8,th)*body*mix(.35,1.,jo);
  vec3 c = mix(vec3(.965,.975,.99), vec3(1.), smoothstep(.1,.45,E)) + (sd > 0. ? vec3(.1)*sd : vec3(.12,.11,.085)*sd*mix(.5,1.,th)) + ne*.15*body*mix(.3,1.,jo);
  c = mix(c, vec3(.85,.88,.93), smoothstep(.75,1.,E)*.3);   // ombre légère au cœur des nuages les plus épais
  // hauts : voiles en filaments étirés dans le sens du vent, nacrés
  float cold = smoothstep(.3,.58,m3.z); vec2 dr = normalize(d+vec2(2e-4,6e-5)), qh = qn; float al = dot(qh,dr), ac = dot(qh,vec2(-dr.y,dr.x));
  float fz = vn(vec2(al*.05, ac*.55)+vec2(fb(qh*.12)*1.6, 0.)), ri = pow(1.-abs(fz*2.-1.), 3.), fz2 = vn(vec2(al*.09, ac*1.1)+vec2(3.7,9.1)), ri2 = pow(1.-abs(fz2*2.-1.), 4.), fi = clamp(ri*.85+ri2*.55,0.,1.);
  float vt = smoothstep(.08,.45, m3.y)*cold*(1.-smoothstep(.3,.7,m3.x)), ah = .45*vt*(.2+.8*fi)*(1.-.6*body);
  float a = (1.-(1.-ab)*(1.-ah))*bord; vec3 ch = mix(vec3(.86,.9,.99), vec3(.97,.975,1.), fi); c = mix(ch, c, ab/max(1.-(1.-ab)*(1.-ah),.001));
  return vec4(clamp(c,0.,1.), a); }
vec3 sol_(){ float jo = jour(); vec3 b = texture(J,p).rgb; float lum = pow(texture(N,p).r,1.15); vec3 nu = b*vec3(.10,.14,.24)+vec3(.006,.012,.03)+vec3(1.,.78,.46)*lum*1.15; if (VAR>=1) { float hb = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; hb += texture(N,p+vec2(cos(an),sin(an))*px*9.).r; } nu += vec3(1.,.62,.32)*pow(hb/6.,1.4)*.55; nu = mix(nu, nu*vec3(.85,.95,1.25), .5); }
  vec3 cj = mix(nu, b, jo); if (VAR==2) { float tb = exp(-pow((jo-.45)/.2,2.)); cj += vec3(.55,.28,.10)*tb*.35*(.4+.6*b.r); cj = mix(cj, cj*vec3(1.05,.92,.85), tb*.5); } return cj; }
// risque d'éclairs : petites croix posées sur une grille fixe à l'écran
vec3 croix(vec3 c, sampler2D a, sampler2D b, float m){ if (m < 1.5 || ox < .5) return c; vec2 fc = gl_FragCoord.xy; float ro = floor(fc.y/cs), of = mod(ro,2.)*.5; vec2 mi = vec2((floor(fc.x/cs-of)+of+.5)*cs, (ro+.5)*cs), l = fc - mi, q = p + dFdx(p)*(mi.x-fc.x) + dFdy(p)*(mi.y-fc.y);
  float x = mix(g(a,q,1.,m), g(b,q,1.,m), u); if (x < .1) return c; float k = smoothstep(.1,.35,x), s = cs*mix(.17,.26,k), d = min(abs(l.x+l.y), abs(l.x-l.y))*.7071, inb = step(max(abs(l.x),abs(l.y)), s);
  c = mix(c, vec3(.05,.06,.09), (1.-smoothstep(1.4,2.4,d))*step(max(abs(l.x),abs(l.y)), s+1.2)*.75); return mix(c, mix(vec3(1.,.87,.42), vec3(1.,.96,.2), k), (1.-smoothstep(.55,1.25,d))*inb); }
vec4 ciel(vec2 d){ float jo = jour(); vec4 c = nuage(d, jo); vec3 k = mix(c.rgb*vec3(.83,.86,.93), c.rgb, jo); if (VAR==2) { float tb = exp(-pow((jo-.45)/.2,2.)); k = mix(k, k*vec3(1.12,.86,.72)+vec3(.10,.03,0.), tb*.75); k = mix(k, k*vec3(.55,.62,.85), (1.-jo)*.35); } return vec4(k, c.a); }
void main(){
  vec3 t = texture(T,p).rgb; float sh = t.r*2., terre = smoothstep(.2,.35,t.b), fr = smoothstep(.6,.85,t.b); vec2 d = f(L==0?0.:1.);
  if (L==0) { vec3 oc = mix(vec3(.010,.040,.075), vec3(.020,.075,.120), smoothstep(0.,1.,p.y)); vec3 c = mix(oc, mix(vec3(.070,.120,.150), vec3(.110,.200,.255), fr), terre); float shd = pow(clamp(sh,0.,1.6), 1.35); c *= mix(1., .28+.86*shd, terre); c += vec3(.05,.07,.09)*smoothstep(1.,1.5,sh)*terre;
    float x = v(d,p,0.), e = fwidth(x)*.7+.004, s = (floor(x*14.)+.5)/14.; float sf = neigeF(terre); vec3 r = mix(pal(x), pal(s), .55); vec3 rn = mix(palN(x), palN(s), .35); r = mix(r, rn, smoothstep(.25,.75,sf));
    float a = smoothstep(.085-e,.085+e+.03,x)*mix(mix(.3,.75,sf),1.,smoothstep(.17,.27,x)); vec3 cc = mix(c, r, a);
    // liseré pluie / neige
    float ls = 1.-smoothstep(0., fwidth(sf)*1.6+.002, abs(sf-.5)); cc = mix(cc, vec3(1.,.97,1.), ls*a*.8);
    cc += vec3(1.)*paillette()*smoothstep(.5,.9,sf)*a*.55; cc = mix(cc, vec3(1.), grain()*smoothstep(.5,.9,sf)*a*.55);
    if (VAR>=1) { // halo des fortes pluies et cœur d'orage lumineux
      vec2 e2 = px*vec2(7.,7.); float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.5,.85, v(d,p+vec2(cos(an),sin(an))*e2,0.)); } gw /= 6.; cc += pal(.72)*gw*.22*(1.-a*.5);
      float og = mix(g(A,p,1.,n), g(B,p,1.,n), u); if (n > 1.5) cc += vec3(.95,.25,.85)*smoothstep(.15,.6,og)*.35;
      cc += vec3(.97,.98,1.)*flocons()*smoothstep(.45,.85,sf)*smoothstep(.085,.15,x)*.85; }
    o = vec4(croix(cc, A, B, n),1.); }
  else if (L==1 || L==4) { vec4 c = ciel(d); vec3 fo = sol_(); float tr = smoothstep(.2,.35,texture(T,p).b), sh2 = texture(T,p).r*2.; fo *= mix(1., .55+.55*pow(clamp(sh2,0.,1.6),1.2), tr*.9);
    { vec2 so = vec2(-1./1500.,-1./938.)*4.; float co = smoothstep(.1,.7,max(v(d,p+so,0.),v(d,p+so,1.)*.85)) - smoothstep(.1,.7,max(v(d,p,0.),v(d,p,1.)*.85))*.8; fo *= 1.-.3*max(co,0.)*jour()*vec3(1.,.95,.86); }
    { float ca = min(c.a*1.4,1.)*jour(); fo = mix(fo, mix(fo, vec3(dot(fo,vec3(.3,.59,.11)))*vec3(.95,.98,1.04), .6)*.88, .6*ca); } fo = mix(fo, c.rgb, c.a); if (L==4) { vec2 e = f(0.), r1 = vec2(1./2250.,1./1406.); float x0 = rr(e,p), xb = x0*2., xw = 0.; for (int i=0;i<4;i++){ float an = float(i)*1.5708+.7854; vec2 q = vec2(cos(an),sin(an))*r1; xb += rr(e,p+q*1.4); xw += rr(e,p+q*3.6); } xb /= 6.; xw /= 4.;
      float x = mix(xb, x0, .4), s2 = x; vec3 r = texture(Q, vec2(clamp(x,.002,.998),.5)).rgb;
      float sf = neigeF(tr); r = mix(r, mix(palN(x), palN(s2), .35), smoothstep(.25,.75,sf)); float a = smoothstep(.065,.105,xb)*mix(mix(.38,.72,sf),.95,smoothstep(.15,.27,xb)), rim = smoothstep(.06,.08,xb)*(1.-smoothstep(.085,.11,xb));
      fo *= 1.-.12*smoothstep(.045,.13,max(xw,xb))*(1.-a); fo *= 1.-.1*a; fo = mix(fo, r, a); fo = mix(fo, mix(vec3(.10,.30,.52), vec3(.36,.17,.74), smoothstep(.25,.75,sf)), rim*.24); float ls = 1.-smoothstep(0., fwidth(sf)*1.6+.002, abs(sf-.5)); fo = mix(fo, vec3(1.,.97,1.), ls*a*.75); fo += paillette()*smoothstep(.5,.9,sf)*a*.5; fo = mix(fo, vec3(1.), grain()*smoothstep(.5,.9,sf)*a*.5);
      if (VAR>=1) { vec2 e2 = px*vec2(7.,7.); float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.5,.85, mix(g(C,p+vec2(cos(an),sin(an))*e2-e*u,0.,n2), g(D,p+vec2(cos(an),sin(an))*e2+e*(1.-u),0.,n2), u)); } gw /= 6.; fo += texture(Q, vec2(.72,.5)).rgb*gw*.2*(1.-a*.5);
        float og = mix(g(C,p,1.,n2), g(D,p,1.,n2), u); if (n2 > 1.5) fo += vec3(.95,.25,.85)*smoothstep(.15,.6,og)*.35; fo += vec3(.97,.98,1.)*flocons()*smoothstep(.45,.85,sf)*smoothstep(.085,.15,x)*.8; }
      fo = croix(fo, C, D, n2); } o = vec4(fo,1.); }
  else if (L==5) { vec2 q = clamp(p, vec2(.0006), vec2(.9994)); vec4 s = mix(texture(A,q), texture(B,q), u); o = vec4(mix(sol_(), s.rgb, s.a), 1.); }
  else if (L==2) { float x = mix(doux(A,.0075),doux(B,.0075),u)*255./3.6-25.; x -= (t.g*255.-128.)*6.*.0065*terre; vec3 c = pal((x+20.)/60.); c *= mix(1., .62+.38*sh, terre); o = vec4(c,1.); }
  else { float x = mix(doux(A,.016),doux(B,.016),u)*255./1.25; vec3 c = pal(x/180.); c *= mix(1., .7+.3*sh, terre);
    if (VAR==2) { vec2 q = p; float acc = 0., wsum = 0.; for (int i=0;i<14;i++){ vec2 w = vec2(mix(g(A,q,1.),g(B,q,1.),u)-.5, -(mix(g(A,q,2.),g(B,q,2.),u)-.5)); float sp = length(w); vec2 dir = sp > .001 ? w/sp : vec2(0.); vec2 cell = floor(q/(px*3.)); float ph = fract(hs(cell) - tm*.35*(.4+sp*4.) + float(i)/14.); float wt = 1.-float(i)/14.; acc += smoothstep(.82,1.,ph)*wt; wsum += wt; q -= dir*px*2.2; }
      float st = acc/wsum; c = mix(c*.78, c, .6) + vec3(1.)*st*1.25*smoothstep(4.,25.,x); }
    o = vec4(c,1.); }
}`;
const VARIANTE = 2;
const hex = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), NOMS = ['pluie', 'nuages', 'temp', 'vent', 'ciel'], PAN = { pluie: 1, nuages: 4, temp: 1, vent: 3, ciel: 4 };
const PL = [[.085, '2B6FA8'], [.2, '2F93D2'], [.3, '4DB6EA'], [.4, '93E3F2'], [.5, 'FFE98F'], [.6, 'FFB25C'], [.7, 'FB6F5C'], [.8, 'D9376E'], [.92, '9A1F86'], [1, '5E1470']];
const TP = [[-20, '5A2E8A'], [-14, '5B3C9E'], [-6, '5566D6'], [0, '3C8CEB'], [5, '33B6CF'], [10, '3FBF83'], [15, 'A3CF50'], [20, 'F2C640'], [26, 'F08A2C'], [33, 'DB4232'], [40, '8E1F3C']].map(s => [(s[0] + 20) / 60, s[1]]), VT = [[0, '1D4F72'], [20, '26788E'], [35, '2B9A98'], [50, '6CC27C'], [65, 'EAD45A'], [85, 'F28C3C'], [110, 'E4465E'], [140, 'A32A8E'], [180, '5A1A6E']].map(s => [s[0] / 180, s[1]]);
const rampe = S => { const a = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { const x = i / 255; let k = 1; while (k < S.length - 1 && S[k][0] < x) k++; const f = Math.max(0, Math.min(1, (x - S[k - 1][0]) / (S[k][0] - S[k - 1][0]))), c = hex(S[k - 1][1]), d = hex(S[k][1]); for (let j = 0; j < 3; j++) a[i * 4 + j] = c[j] + (d[j] - c[j]) * f; a[i * 4 + 3] = 255; } return a; };
// ---- données partagées entre les cartes de la page
let VER = ''; const DB = { im: {}, ask: {}, sub: new Set(), nh: 1 }, LOT = 6, bmp = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), dit = () => DB.sub.forEach(f => f());
const brut = {}; // images compressées, par nom d'heure
let RAD = null, SAT = null, NOB = null; const RCB = [];   // NOB : nuages observés (même format que les cartes nuages prévues), t : instants (ms), dir : préfixe dans brut   // SAT : images satellite observées (t : instants en ms, dir : préfixe des images dans brut)   // radar observé ; RCB : à prévenir quand il arrive. : instants des images (ms), images dans brut.radar1, radar2…
// téléchargement suivi octet par octet, pour afficher l'avancement du premier chargement
const PR = {}, suivi = u => fetch(u).then(async r => { if (!r.ok) throw r.status; const tot = +r.headers.get('content-length') || 0, rd = r.body && r.body.getReader(); if (!rd || !tot) { const b = await r.blob(); PR[u] = [1, 1]; return b; } PR[u] = [0, tot]; const L = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); n += value.length; PR[u][0] = n; } PR[u][0] = tot; return new Blob(L); });
const progres = () => { let a = 0, b = 0; for (const k in PR) { a += Math.min(PR[k][0], PR[k][1]); b += PR[k][1]; } return b ? a / b : 0; };
function lot(dir, c) { const id = dir + c; if (c < 0 || c * LOT + 1 > DB.nh || DB.ask[id]) return null; return (DB.ask[id] = (u => { PR[u] = [0, { nuages: 15e5, pluie: 6e5, temp: 2e5, vent: 5e5 }[dir] || 5e5]; return fetch(u).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(o => { PR[u][0] = PR[u][1]; return o; }); })(`d/${dir}-${String(c).padStart(2, '0')}.json${VER}`).then(o => { for (const k in o) brut[dir + +k] = new Blob([Uint8Array.from(atob(o[k]), x => x.charCodeAt(0))], { type: 'image/webp' }); dit(); }).catch(e => { console.warn(dir, c, e); DB.ask[id] = 1; setTimeout(() => { delete DB.ask[id]; }, 8000); })); }
function image(dir, h) { const id = dir + h, q = DB.im[id]; if (q) { q.vu = performance.now(); return q.b; } if (!brut[id]) return null; const o = DB.im[id] = { b: null, vu: performance.now() }; bmp(brut[id]).then(b => { o.b = b; dit(); }); const L = Object.keys(DB.im).filter(k => DB.im[k].b); if (L.length > 14) { L.sort((a, b) => DB.im[a].vu - DB.im[b].vu).slice(0, L.length - 14).forEach(k => { DB.im[k].b.close(); delete DB.im[k]; }); } return null; }
const un = document.createElement('canvas'); un.width = un.height = 1; const ux = un.getContext('2d', { willReadFrequently: true });
const pixel = (b, x, y, k = 0, n = 1) => { const H = b.height / n; ux.drawImage(b, -Math.max(0, Math.min(b.width - 1, Math.floor(x * b.width))), -Math.floor(k * H + Math.max(0, Math.min(H - 1, y * H)))); return ux.getImageData(0, 0, 1, 1).data; };
let FLX, TER; const FOND = {};
// radar observé : chaque image (2 panneaux de 2250 x 1406, le 2e vide) est décodée recadrée sur le 1er panneau et réduite à 1500 px de large,
// hors du fil principal (createImageBitmap) et en avance ; la carte en fait une texture dédiée puis libère l'image (fenêtre glissante, voir Carte.radar)
const RW = 1500, RH = 938, RAV = 8, RDEC = {}, RCARTES = new Set(); let RENC = 0, RATT = 0;   // RDEC[k] : { b : image décodée (null en cours) } ; RENC : décodages en cours ; RATT : lecture retenue (mesure)
const rDec = k => { if (!RAD || k < 1 || k > RAD.t.length || RDEC[k] || RENC >= 2 || !brut['radar' + k]) return; const o = RDEC[k] = { b: null, g: RAD.g }; RENC++;
  createImageBitmap(brut['radar' + k], 0, 0, 2250, 1406, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: RW, resizeHeight: RH, resizeQuality: 'medium' })
    .then(b => { RENC--; if (RDEC[k] !== o || !RAD || RAD.g !== o.g) { b.close(); return; } o.b = b; dit(); }, () => { RENC--; if (RDEC[k] === o) delete RDEC[k]; }); };
// images prêtes pour l'instant q (ms) : 0 = la paire affichée manque, 1 = paire prête, 2 = paire et image suivante prêtes (sans carte en mode Observé : 2)
const radarPret = q => { if (!RAD || !RCARTES.size) return 2; const T = RAD.t, n = T.length; let k = 0; while (k < n - 1 && T[k + 1] <= q) k++; const ok = j => j > n || [...RCARTES].some(c => c.rT[j]) || !!(RDEC[j] && RDEC[j].b);
  const r = ok(k + 1) && ok(k + 2) ? ok(k + 3) ? 2 : 1 : 0; if (r < 2) RATT = 1; return r; };
// champ de mouvement observé (webp, tuiles 224 x 70 empilées : moitié gauche = déplacement x, droite = y, en pixels de la grille 2250 x 1406, codé v + 128) -> octets du canal rouge ; null si absent ou s'il ne compte pas n tuiles
const fluxObs = (b, n) => !b ? Promise.resolve(null) : createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(im => { if (im.width !== 224 || im.height !== 70 * n || n < 1) { im.close(); return null; }
  const c = document.createElement('canvas'); c.width = 224; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, 224, c.height).data, r = new Uint8Array(224 * c.height); for (let i = 0; i < r.length; i++) r[i] = d[i * 4]; return r; }).catch(() => null);
class Carte {
  constructor(cv) { this.cv = cv; const g = this.g = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!g) { this.mort = true; return; }
    const s = (t, c) => { const x = g.createShader(t); g.shaderSource(x, c); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(x)); return x; }, p = this.p = g.createProgram(); g.attachShader(p, s(g.VERTEX_SHADER, VS)); g.attachShader(p, s(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); this.U = n => g.getUniformLocation(p, n); ['A', 'B', 'F', 'T', 'J', 'N', 'P', 'C', 'D', 'Q', 'TA', 'TB'].forEach((n, i) => g.uniform1i(this.U(n), i));
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); this.tx = {}; this.neuf = true; this.vide = this.tex(null, 0, new Uint8Array([0, 128, 0, 255])); this.pal = [PL, null, TP, VT].map(S => S && this.tex(null, 0, rampe(S), 256)); this.f = () => { this.neuf = true; }; DB.sub.add(this.f); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.mort = true; }); }
  fin() { DB.sub.delete(this.f); RCARTES.delete(this); if (this.g) { const e = this.g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } this.mort = true; }
  tex(b, mip, arr, w = 1) { const g = this.g, t = g.createTexture(); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); if (b) { const un = mip === 'r' ? [g.R8, g.RED] : [g.RGBA8, g.RGBA]; g.texImage2D(g.TEXTURE_2D, 0, un[0], un[1], g.UNSIGNED_BYTE, b); } else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, 1, 0, g.RGBA, g.UNSIGNED_BYTE, arr); const m = mip === true; if (m) g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, m ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }
  fond(nom) { if (this.tx[nom]) return this.tx[nom].t; const q = FOND[nom] || (FOND[nom] = { p: suivi('img/' + nom).then(bmp).then(b => { FOND[nom].b = b; if (nom === 'terrain.webp') TER = b; dit(); }).catch(console.warn) }); if (!q.b) return null; let b = q.b; const mx = this.g.getParameter(this.g.MAX_TEXTURE_SIZE); if (b.width > mx) { const c = document.createElement('canvas'); c.width = 2048; c.height = 1280; c.getContext('2d').drawImage(b, 0, 0, 2048, 1280); b = c; } this.tx[nom] = { t: this.tex(b, true) }; return this.tx[nom].t; }
  donnee(dir, h) { const id = dir + h; if (this.tx[id]) { this.tx[id].vu = performance.now(); return this.tx[id].t; } const b = image(dir, h); if (!b) return null; this.tx[id] = { t: this.tex(b, 'r'), vu: performance.now(), n: Math.max(1, Math.round(b.height / (b.width * .625))) }; const L = Object.keys(this.tx).filter(k => this.tx[k].vu); if (L.length > 8) { const k = L.sort((a, b) => this.tx[a].vu - this.tx[b].vu)[0]; this.g.deleteTexture(this.tx[k].t); delete this.tx[k]; } return this.tx[id].t; }
  flux(k) { const id = 'flux' + k; if (this.tx[id]) return this.tx[id].t; if (!FLX || k < 0 || (k + 1) * 140 > FLX.height) return this.vide; const c = document.createElement('canvas'); c.width = 224; c.height = 140; c.getContext('2d').drawImage(FLX, 0, -k * 140); this.tx[id] = { t: this.tex(c, 'r') }; return this.tx[id].t; }
  // x : heure du modèle (1 = première), vue : [x0, y0, largeur, hauteur] en fractions du monde
  // les deux images qui encadrent l'heure x, ou la dernière disponible en attendant le chargement
  paire(dir, x) { let a = Math.min(DB.nh - 1, Math.floor(x)), u = x - a; const c = Math.floor((a - 1) / LOT); lot(dir, c); lot(dir, Math.floor(a / LOT)); lot(dir, c + 1); for (let i = 2; i < 9; i++) if (DB.ask[dir + (c + i - 1)] && !DB.ask[dir + (c + i)]) { if (!DB.suite) { DB.suite = 1; setTimeout(() => { DB.suite = 0; this.neuf = true; }, 1200); lot(dir, c + i); } break; }
    let A = this.donnee(dir, a), B = this.donnee(dir, a + 1); if (a + 2 <= DB.nh) image(dir, a + 2); this.der = this.der || {}; const D = this.der[dir]; if (D && !this.g.isTexture(D)) delete this.der[dir];
    if (!A && !B) { A = B = this.der[dir] || null; a = -9; u = 0; } else if (!A) { A = B; u = 0; a = -9; } else if (!B) { B = A; u = 0; a = -9; } else this.der[dir] = A; const T = Object.values(this.tx).find(o => o.t === A); return [A, B, a, u, T ? T.n : PAN[dir]]; }
  // radar : texture de l'image k (1 = la plus ancienne) ; vient : la téléverser maintenant si elle est décodée
  rTex(k, vient) { const o = this.rT[k]; if (o) { o.vu = performance.now(); return o.t; } const d = RDEC[k]; if (!d || !d.b) { rDec(k); return null; } if (!vient) return null;
    const t = this.tex(d.b, 'r'); t._id = 'radar' + k; d.b.close(); delete RDEC[k]; this.rT[k] = { t, vu: performance.now() }; return t; }
  // radar : les deux images observées qui encadrent l'instant (ms) ; les RAV suivantes (puis le début du film, qui reprend en boucle) sont décodées d'avance
  radar(q) { const T = RAD.t, n = T.length, g = this.g; if (this.rG !== RAD.g) { for (const j in this.rT || {}) g.deleteTexture(this.rT[j].t); this.rT = {}; this.rG = RAD.g; this.derR = null; } RCARTES.add(this);
    let k = 0; while (k < n - 1 && T[k + 1] <= q) k++; const u = k < n - 1 ? Math.max(0, Math.min(1, (q - T[k]) / (T[k + 1] - T[k]))) : 0, A = this.rTex(k + 1, true), B = k < n - 1 ? this.rTex(k + 2, true) : A;
    const fen = []; for (let i = 1; i <= RAV + 2; i++) { const j = (k + i - 1) % n + 1; if (!fen.includes(j)) fen.push(j); } if (k > 0 && !fen.includes(k)) fen.push(k);
    let up = 1; for (const j of fen) if (!this.rT[j]) { if (RDEC[j] && RDEC[j].b) { if (up-- > 0) this.rTex(j, true); } else rDec(j); }   // au plus une texture d'avance téléversée par image
    for (const j in this.rT) if (!fen.includes(+j)) { g.deleteTexture(this.rT[j].t); delete this.rT[j]; }
    for (const j in RDEC) if (!fen.includes(+j) && RDEC[j].b && RCARTES.size < 2) { RDEC[j].b.close(); delete RDEC[j]; }
    const ok = t => t && g.isTexture(t);
    if (A && B) { this.derR = [A, B, u]; return [A, B, -9, u, 1, k]; }
    if (A) return [A, A, -9, 0, 1, -1];   // la suivante n'est pas prête : on reste sur l'image en cours plutôt que d'en sauter une (la lecture attend, voir radarPret)
    if (this.derR && ok(this.derR[0]) && ok(this.derR[1])) return [this.derR[0], this.derR[1], -9, this.derR[2], 1, -1];
    return [this.vide, this.vide, -9, 0, 1, -1]; }
  // mouvement observé pour l'instant affiché : texture F de 224 x 140 (haut = tuile radar k, bas = déplacement des nuages entre les images j[0] et j[1] de sat.json), null si aucun champ
  fluxObs(k, j) { const R = RAD && RAD.fl && k >= 0 && k < RAD.t.length - 1 ? RAD.fl : null, N = NOB && NOB.fl && j ? NOB.fl : null; if (!R && !N) return null;
    const id = 'fo' + (R ? RAD.g + ':' + k : '') + '|' + (N ? NOB.dir + j.join(':') : ''), o = this.tx[id]; if (o) { o.vu = performance.now(); return o.t; }
    const d = new Uint8Array(224 * 140).fill(128); if (R) d.set(R.subarray(k * 224 * 70, (k + 1) * 224 * 70));
    if (N) for (let i = 0; i < 224 * 70; i++) { let v = 0; for (let m = j[0]; m < j[1]; m++) v += N[m * 224 * 70 + i] - 128; d[224 * 70 + i] = Math.max(0, Math.min(255, v + 128)); }
    const g = this.g, t = g.createTexture(); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.R8, 224, 140, 0, g.RED, g.UNSIGNED_BYTE, d);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.tx[id] = { t, fo: performance.now() }; const L = Object.keys(this.tx).filter(x => this.tx[x].fo); if (L.length > 6) { const x = L.sort((a, b) => this.tx[a].fo - this.tx[b].fo)[0]; g.deleteTexture(this.tx[x].t); delete this.tx[x]; } return t; }
  // nuages observés à l'instant q (ms) : les deux images qui l'encadrent, fondu doux (voir nobsChoix) ; null si rien à moins de 40 min (le radar s'affiche seul)
  nobs(q) { const c = nobsChoix(q); if (!c) return null; const g = this.g;
    if (!NOB.px) return null;
    if (this.nobDir !== NOB.dir) { (this.nobT || []).forEach(t => t && g.deleteTexture(t)); this.nobDir = NOB.dir;
      this.nobT = NOB.px.map(r => { const t = g.createTexture(); g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.R8, NOB.W, NOB.H, 0, g.RED, g.UNSIGNED_BYTE, r);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }); }
    const A = this.nobT[c.a], B = this.nobT[c.b] || A, m = NOB.fl && c.b === c.a + 1 && NOB.f[c.b].i > NOB.f[c.a].i;   // avec le champ de mouvement : les nuages glissent à vitesse régulière (fraction linéaire) au lieu du fondu doux
    return A ? [A, B, m ? c.f : c.u, m ? [NOB.f[c.a].i, NOB.f[c.b].i] : null] : null; }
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
  dessine(L, x, vue, quand, w, h, orx, rad) { if (this.mort) return; const g = this.g; let l = NOMS.indexOf(L); const dir = l === 4 ? 'nuages' : L, cle = [L, x.toFixed(3), vue.map(v => v.toFixed(6)), Math.round(quand / 6e4), w, h, !!orx, String(rad), !!RAD, SAT ? SAT.dir : '', NOB ? NOB.dir : ''].join(); if (!this.neuf && cle === this.cle && !window.ANIM && !window.ANIMJEU) return; this.cle = cle; this.neuf = false;
    x = Math.max(1, Math.min(DB.nh, x)); const vs = rad === 'sat' && SAT;   // mode satellite : les images observées remplacent la prévision (rien d'autre n'est chargé)
    let [A, B, a, u, nA] = vs ? this.sat(quand) : this.paire(dir, x), R = l === 4 && !vs ? this.paire('pluie', x) : [null, null, -9, 0, 1]; if (l === 4 && R[2] < 0) a = -9; if (vs) l = 5;
    const rd = rad && rad !== 'sat' && (l === 0 || l === 4) && RAD ? this.radar(quand) : null;   // mode radar : la pluie observée remplace la prévision
    // mode Observé (couche Pluie et nuages) : pluie du radar + nuages observés, dessinés comme les nuages prévus
    const nb = rd && l === 4 && NOB ? this.nobs(quand) : null;
    let uv = null, FO = null; if (rd && nb) { R = rd; [A, B, uv] = nb; a = -9; u = rd[3]; nA = 4; FO = this.fluxObs(rd[5], nb[3]); } else if (rd) { [A, B, a, u, nA] = rd; l = 0; FO = this.fluxObs(rd[5], null); } else if (RCARTES.has(this)) { RCARTES.delete(this); for (const j in this.rT) g.deleteTexture(this.rT[j].t); this.rT = {}; this.rG = null; this.derR = null; }   // sortie du mode Observé : textures radar libérées this.radarVu = !!(rd || vs);
    const T = this.fond('terrain.webp'), nu = l === 1 || l === 4 || l === 5, J = nu ? this.fond('jour.jpg') : null, N = nu ? this.fond('lumieres.jpg') : null; if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } g.viewport(0, 0, w, h); if (!T || (nu && !J)) { g.clearColor(.018, .066, .098, 1); g.clear(g.COLOR_BUFFER_BIT); return; } this.fondPret = true;
    [A || this.vide, B || this.vide, a > 0 ? this.flux(a - 1) : FO || this.vide, T, J || this.vide, N || this.vide, this.pal[l] || this.vide, R[0] || this.vide, R[1] || this.vide, this.pal[0]].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
    const TT = (l === 0 || l === 4) ? this.paire('temp', Math.max(1, Math.min(DB.nh, x))) : [null, null, -9, 0, 0]; [TT[0] || this.vide, TT[1] || this.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE10 + i); g.bindTexture(g.TEXTURE_2D, t); }); g.uniform1f(this.U('ut'), TT[3]); g.uniform1f(this.U('nt'), TT[0] ? TT[4] : 0); g.uniform1f(this.U('tm'), (window.ANIM_T != null ? window.ANIM_T : (window.ANIM || window.ANIMJEU) ? performance.now() / 1000 : quand / 6e4 % 1e4)); g.uniform1f(this.U('px'), vue[2] / w);
    const dt = new Date(quand), hu = dt.getUTCHours() + dt.getUTCMinutes() / 60, an = (quand - Date.UTC(dt.getUTCFullYear(), 0, 0)) / 864e5, de = -23.44 * Math.cos(2 * Math.PI * (an + 10) / 365) * Math.PI / 180;
    g.uniform4f(this.U('vue'), ...vue); g.uniform1f(this.U('u'), u); g.uniform1f(this.U('uv'), uv == null ? u : uv); g.uniform1f(this.U('n'), nA); g.uniform1f(this.U('n2'), R[4]); g.uniform1f(this.U('ox'), orx ? 1 : 0); g.uniform1f(this.U('cs'), Math.round(22 * Math.min(2, devicePixelRatio || 1))); g.uniform2f(this.U('sol'), hu, de); g.uniform1i(this.U('L'), l); g.uniform2f(this.U('fl'), 0, FO || (a > 0 && l !== 2 && l !== 3 && FLX) ? 1 : 0); g.drawArrays(g.TRIANGLES, 0, 3); if (A && (a > -9 || this.radarVu)) this.pret = true; if (window.MES && rd) MESURE(quand, rd[0], rd[1], nb, FO); }
}
// mesure (banc d'essai, window.MES = []) : pour chaque dessin en mode Observé, la paire radar affichée est-elle celle de l'instant ?
const MESURE = (q, A, B, nb, FO) => { const T = RAD.t; let k = 0; while (k < T.length - 1 && T[k + 1] <= q) k++; const ea = 'radar' + (k + 1), eb = k < T.length - 1 ? 'radar' + (k + 2) : ea; window.MES.push({ n: performance.now(), q, ok: !!A && A._id === ea && !!B && B._id === eb, nb: !!nb, fo: !!FO, w: RATT }); RATT = 0; };
// valeur sous un point, dans l'unité de la couche
function valeur(L, x, px, py, q) { if (L === 'nuages' && q && NOB) { const c = nobsChoix(q); if (c) { const b = image(NOB.dir, c.k + 1); if (!b) return null; const v = j => pixel(b, px, py, j, 4)[0]; return 100 * (1 - (1 - v(0) / 255) * (1 - v(1) / 255)); } }
  const rk = RAD && q && (L === 'pluie') ? (() => { const T = RAD.t; let k = 0; while (k < T.length - 1 && Math.abs(T[k + 1] - q) < Math.abs(T[k] - q)) k++; return k + 1; })() : 0; const h = Math.max(1, Math.min(DB.nh, Math.round(x))), b = rk ? image('radar', rk) : image(L === 'risque' ? 'pluie' : L, h); if (!b) return null; const np = Math.max(1, Math.round(b.height / (b.width * .625))), v = (k, n) => pixel(b, px, py, k, n === 1 ? np : n)[0];

  if (L === 'temp') { let t = v(0, 1) / 3.6 - 25; if (TER) { const d = pixel(TER, px, py); if (d[2] > 70) t -= (d[1] - 128) * 6 * .0065; } return t; } if (L === 'vent') return [v(0, 3) / 1.25, (v(1, 3) - 128) / 3.6 * 3.6, (v(2, 3) - 128) / 3.6 * 3.6]; if (L === 'pluie') { const q = v(0, 1) / 252; return q < .08 ? 0 : .06 * Math.pow(1000, q); } if (L === 'risque') return np < 2 ? 0 : v(1, np) / 255; return 100 * (1 - (1 - v(0, 4) / 255) * (1 - v(1, 4) / 255)); }
const CH = {}; // vent en grille légère, pour les filets
function champ(x) { const h = Math.max(1, Math.min(DB.nh, Math.round(x))); if (CH[h]) return CH[h]; const b = image('vent', h); if (!b) return null; const c = document.createElement('canvas'); c.width = 150; c.height = 94; const g = c.getContext('2d', { willReadFrequently: true }), P = k => { g.drawImage(b, 0, k * b.height / 3, b.width, b.height / 3, 0, 0, 150, 94); const d = g.getImageData(0, 0, 150, 94).data, o = new Float32Array(14100); for (let i = 0; i < 14100; i++) o[i] = (d[i * 4] - 128); return o; }; return (CH[h] = [P(1), P(2)]); }
// orage visible à l'heure h dans la zone b = [x0, y0, x1, y1] (fractions de la carte) ? panneau « orage » de l'image de pluie, lu en petit une fois par heure ; null tant que l'image n'est pas décodée
const ORC = {}; function orage(h, b) { h = Math.round(h); let o = ORC[h];
  if (!o) { const q = DB.im['pluie' + h]; if (!q || !q.b) { image('pluie', h); return null; }
    try { const W = 300, H = Math.round(300 * q.b.height / q.b.width), H2 = Math.round(H / 2), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(q.b, 0, 0, W, H);
      const d = x.getImageData(0, H2, W, H - H2).data, r = new Uint8Array(W * (H - H2)); for (let k = 0; k < r.length; k++) r[k] = d[k * 4]; o = ORC[h] = { W, H: H - H2, r }; } catch (e) { return false; } }
  const X0 = Math.max(0, Math.floor((b ? b[0] : 0) * o.W)), X1 = Math.min(o.W, Math.ceil((b ? b[2] : 1) * o.W)), Y0 = Math.max(0, Math.floor((b ? b[1] : 0) * o.H)), Y1 = Math.min(o.H, Math.ceil((b ? b[3] : 1) * o.H));
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (o.r[y * o.W + x] > 64) return true; return false; }
// satellite (d/sat.json) : 12 images des 3 dernières heures, rechargées au plus toutes les 10 min ; null si rien de récent
let SATG = 0; const chargeSat = () => { if (DB.sat && Date.now() - DB.satT < 6e5) return DB.sat; DB.satT = Date.now();
  return (DB.sat = fetch('d/sat.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => { const F = o && Array.isArray(o.frames) ? o.frames.filter(f => f && f.f && Date.parse(f.t)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)) : [];
    if (!F.length || Date.now() - Date.parse(F[F.length - 1].t) > 108e5) return null; if (SAT && SAT.cle === F.map(f => f.t).join()) return SAT;
    const dir = 'sat' + ++SATG + '_'; return Promise.all(F.map(f => fetch('d/' + f.f + '?t=' + f.t.replace(/\W/g, '')).then(r => r.ok ? r.blob() : null).catch(() => null))).then(L => { const ok = F.filter((f, k) => L[k]); if (!ok.length) return null; L.filter(Boolean).forEach((b, k) => { brut[dir + (k + 1)] = b; });
      const S = { t: ok.map(f => Date.parse(f.t)), obs: ok.length, dir, cle: F.map(f => f.t).join() }, n = ok.length;
      return new Promise(res => { const t0 = performance.now(), go = () => (image(dir, n) && image(dir, Math.max(1, n - 1))) || performance.now() - t0 > 4000 ? res() : setTimeout(go, 40); go(); }).then(() => { SAT = S; dit(); return SAT; }); }); }).catch(() => null)); };
// nuages observés (liste « nuages » de sat.json) : images 4 panneaux comme les nuages prévus ; liste vide ou null = on les oublie
// image(s) de nuages pour l'instant q (ms) : a, b = les deux images qui l'encadrent (écart ≤ 45 min), u = fondu doux de a vers b (0 près de a, 1 près de b),
// k = celle qui domine (c'est son heure qu'on annonce) ; hors de la liste, la plus proche à moins de 40 min ; t, estime, base : de l'image k
const nobsChoix = q => { if (!NOB) return null; const T = NOB.t, n = T.length; let a = 0; while (a < n - 1 && T[a + 1] <= q) a++; let b = a, u = 0, f = 0;
  if (q > T[a] && a < n - 1 && T[a + 1] - T[a] <= 27e5) { b = a + 1; f = (q - T[a]) / (T[b] - T[a]); const x = Math.max(0, Math.min(1, (f - .15) / .7)); u = x * x * (3 - 2 * x); }
  else { if (a < n - 1 && Math.abs(T[a + 1] - q) < Math.abs(T[a] - q)) a = a + 1; b = a; if (Math.abs(T[a] - q) > 24e5) return null; }
  const k = u < .5 ? a : b, e = NOB.f[k] || {}; return { a, b, u, f, k, t: T[k], estime: !!e.estime, base: e.estime && Date.parse(e.base) ? Date.parse(e.base) : null }; };
let NOBG = 0; const chargeNuagesObs = (L, fl) => { const nL = (L || []).length; L = (L || []).map((f, i) => f && { ...f, i }).filter(f => f && f.f && Date.parse(f.t)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)); L = L.filter(f => !f.estime || !L.some(r => !r.estime && Date.parse(r.t) === Date.parse(f.t))); if (!L.length) { NOB = null; dit(); return Promise.resolve(null); }
  const cle = L.map(f => f.t).join() + (fl || ''); if (NOB && NOB.cle === cle) return Promise.resolve(NOB); if (DB.nob && DB.nob.cle === cle) return DB.nob.p; const dir = 'satn' + ++NOBG + '_';
  const vfl = fl ? fetch('d/' + fl + '?t=' + L[L.length - 1].t.replace(/\W/g, '')).then(r => r.ok ? r.blob() : null).catch(() => null).then(b => fluxObs(b, nL - 1)) : Promise.resolve(null);   // champ de mouvement des nuages (nL - 1 tuiles), facultatif
  const p = Promise.all(L.map(f => fetch('d/' + f.f + '?t=' + f.t.replace(/\W/g, '')).then(r => r.ok ? r.blob() : null).catch(() => null))).then(B => { const ok = L.filter((f, k) => B[k]); if (!ok.length) { NOB = null; return null; }
    const Bs = B.filter(Boolean); Bs.forEach((b, k) => { brut[dir + (k + 1)] = new Blob([b], { type: 'image/webp' }); });
    // toutes les images sont décodées d'avance (750 px de large, un seul canal) : l'animation ne décode plus rien en route, donc ni saccade ni trou
    const W = 750, H = Math.round(W * 3752 / 1500), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d', { willReadFrequently: true });
    const canal = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: W, resizeHeight: H, resizeQuality: 'medium' }).then(im => { cx.clearRect(0, 0, W, H); cx.drawImage(im, 0, 0); im.close(); const d = cx.getImageData(0, 0, W, H).data, r = new Uint8Array(W * H); for (let i = 0; i < r.length; i++) r[i] = d[i * 4]; return r; });
    const px = [], fil = async () => { for (let k; (k = px.length) < Bs.length;) { px[k] = null; px[k] = await canal(Bs[k]); } };   // 3 décodages en parallèle
    return Promise.all([fil(), fil(), fil(), vfl]).then(x => { NOB = { t: ok.map(f => Date.parse(f.t)), f: ok, dir, cle, px, W, H, fl: x[3] }; dit(); return NOB; }); });
  DB.nob = { cle, p }; return p; };
return { Carte, valeur, champ, progres, orage, radar: () => RAD, sat: () => SAT, chargeSat, nobs: () => NOB, nobsChoix, radarPret, chargeNuagesObs, surRadar: f => { RCB.push(f); if (RAD) f(); }, chargeRadar() { if (DB.radar) return DB.radar; return (DB.radar = fetch('d/radar.json' + VER, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => { if (!o || !o.t || !o.t.length) return; o.i.forEach((b, k) => { brut['radar' + (k + 1)] = new Blob([Uint8Array.from(atob(b), x => x.charCodeAt(0))], { type: 'image/webp' }); }); const n = o.obs || o.t.length, fb = typeof o.fl === 'string' ? new Blob([Uint8Array.from(atob(o.fl), x => x.charCodeAt(0))], { type: 'image/webp' }) : null;   // fl : mouvement d'une image à la suivante (facultatif)
    return fluxObs(fb, o.t.length - 1).then(fl => { RAD = { t: o.t.map(Date.parse), obs: n, fl, g: (RAD ? RAD.g : 0) + 1 }; rDec(n); rDec(Math.max(1, n - 1)); return new Promise(res => { const t0 = performance.now(), go = () => ((RDEC[n] || {}).b && (RDEC[Math.max(1, n - 1)] || {}).b) || performance.now() - t0 > 4000 ? res() : setTimeout(go, 40); go(); }); }).then(() => { dit(); RCB.forEach(f => f()); return RAD; }); }).catch(() => null)); }, init(nh, v) { DB.nh = nh; VER = v; fetch('d/flux.webp' + v).then(r => r.blob()).then(bmp).then(b => { FLX = b; dit(); }).catch(console.warn); }, lu: dir => Object.keys(brut).some(k => k.startsWith(dir)) };
})();
