// Essai de la colonne « Maint. » de « Heure par heure » (18/12, proposition validée par Raph) : toujours l'heure EN COURS.
// Convention des données (collecte.py, boucle h = 1..NH ; serie) : la pluie q.r[i] d'une ville tombe de run + i h à run + i + 1 h ; la température q.t[i]
// est celle de l'instant run + i + 1 h. Dans la série : S.r[k] = pluie de ms(k) à ms(k) + 1 h, S.tt[k] = température à ms(k).
// Vérifié ici, à 17 h 05, 17 h 30, 17 h 39, 23 h 50 (passage à minuit) et aux changements d'heure : « Maint. » couvre l'heure qui contient maintenant
// (pluie jusqu'à l'heure ronde suivante), température interpolée entre les deux heures qui l'encadrent, colonnes suivantes sans trou ni doublon,
// frise des cartes et jours inchangés (même instant de départ, mêmes dates).
// Lancer : node outils/maint_heure_test.js [previsions.json]   (sans fichier : donnees-essai extraites dans /home/claude/maint/donnees, sinon essais synthétiques seuls)
const fs = require('fs'), path = require('path');
let MAINT = Date.parse('2026-12-18T16:39:00Z'); Date.now = () => MAINT;
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const BOU = mk(), WS = {}, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: () => new Promise(() => {}), localStorage: STO, sessionStorage: STO, location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', origin: 'https://x', hostname: 'x.github.io' } };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1;
  globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { prepare, serie, V, ms, HN, P, KN, vueMaint, jqM, TNOW, J0, MH, tNow, phrase, paris, CACHE, DEMO, get N() { return N; }, get T0() { return T0; }, get OFF() { return OFF; }, get DT0() { return DT0; }, get D() { return D; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (JSON.stringify(v) === JSON.stringify(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
const vrai = (v, txt) => eq(!!v, true, txt), H = 36e5, sp = s => String(s).replace(/[\u202f\u00a0]/g, ' ');
const hp = t => { const p = A.paris(t); return p.h + ' h'; }, hm = t => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(t);
if (A.DEMO) { console.log('app.js en mode démonstration dans Node (DATA_BASE / github.io) : essai impossible'); process.exit(1); }
const reset = () => { for (const k of Object.keys(A.CACHE)) delete A.CACHE[k]; };

// 1. synthétique : origine de la série, heure en cours, frise des cartes, jours, changements d'heure (sans villes : prepare seul)
const synth = (run, heures = 48) => ({ run: new Date(run).toISOString().slice(0, 19) + 'Z', heures, villes: [], communes: { cles: [] } });
for (const [quand, attKN, attJq] of [['2026-12-18T16:05:00Z', '17 h', 'jusqu’à 18 h'], ['2026-12-18T16:30:00Z', '17 h', 'jusqu’à 18 h'], ['2026-12-18T16:39:00Z', '17 h', 'jusqu’à 18 h'],
  ['2026-12-18T22:50:00Z', '23 h', 'jusqu’à minuit'], ['2026-12-18T23:00:00Z', '0 h', 'jusqu’à 1 h'], ['2026-12-18T16:00:00Z', '17 h', 'jusqu’à 18 h'], ['2026-12-18T16:59:59Z', '17 h', 'jusqu’à 18 h'],
  // heure d'été (28/03/2027 : 2 h → 3 h) et d'hiver (25/10/2026 : 3 h → 2 h) : l'heure en cours dure toujours une vraie heure
  ['2027-03-28T00:40:00Z', '1 h', 'jusqu’à 3 h'], ['2027-03-28T01:40:00Z', '3 h', 'jusqu’à 4 h'], ['2026-10-25T00:40:00Z', '2 h', 'jusqu’à 2 h'], ['2026-10-25T01:40:00Z', '2 h', 'jusqu’à 3 h']]) {
  MAINT = Date.parse(quand); const run = Math.floor(MAINT / H) * H - 6 * H; A.prepare(synth(run)); const k0 = A.KN(), t = hm(MAINT);
  eq(hp(A.ms(k0)), attKN, `${quand} (${t}) : heure de « Maint. »`); eq(sp(A.jqM(k0)), attJq, `${quand} (${t}) : petit texte sous « Maint. »`);
  vrai(A.ms(k0) <= MAINT && MAINT < A.ms(k0 + 1), `${quand} : maintenant est dans l'heure de « Maint. » (pluie de ms(k0) à ms(k0) + 1 h)`);
  eq(k0, 0, `${quand} : la série commence à l'heure en cours`);
  // frise des cartes : même instant qu'avant (quart d'heure suivant), jours : même origine qu'avant (heure ronde la plus proche)
  const avT0 = run + Math.round((Math.round(MAINT / H) * H - run) / H) * H, avTNOW = Math.min(.75, Math.max(-.75, Math.ceil((MAINT - avT0) / 9e5 - .02) / 4));
  eq(A.T0 + A.TNOW() * H, avT0 + avTNOW * H, `${quand} : la carte démarre au même instant qu'avant`); eq(A.J0(), Math.floor(MAINT / H) * H, `${quand} : les jours partent de l'heure en cours (27/12 : de 23 h 30 à minuit, demain sautait un jour)`);
  // colonnes : heures MH() à partir de k0, intervalles bout à bout (aucune heure sautée ni comptée deux fois)
  const ks = A.MH().filter(k => k >= k0); let trou = 0; for (let i = 1; i < ks.length && ks[i] < 99; i++) if (ks[i] !== ks[i - 1] + 1) trou++; eq(trou, 0, `${quand} : colonnes horaires sans trou`);
}

// 2. données publiées (une ville réelle) : pluie de « Maint. » = pluie de l'heure qui contient maintenant, colonnes suivantes = heures suivantes, température interpolée
const F = process.argv[2] || '/home/claude/maint/donnees/previsions.json';
if (fs.existsSync(F)) {
  const Dj = JSON.parse(fs.readFileSync(F, 'utf8')), run = Date.parse(Dj.run);
  // 17 h 05, 17 h 30, 17 h 39, 23 h 50, 0 h 10 (heure de Paris, le jour du run)
  const instants = ['T16:05:00Z', 'T16:30:00Z', 'T16:39:00Z', 'T22:50:00Z', 'T23:10:00Z'].map(s => Date.parse(Dj.run.slice(0, 10) + s)).filter(t => t > run + H && t < run + (Dj.heures - 20) * H);
  for (const t of instants) {
    MAINT = t; reset(); A.prepare(JSON.parse(JSON.stringify(Dj))); const k0 = A.KN();
    for (const id of ['grenoble', 'paris', 'brest']) { const c = A.V.find(v => v.id === id); if (!c) continue; const S = A.serie(c), q = A.D.villes[c.i], nom = `${hm(t)} ${c.n}`;
      const iR = (A.ms(k0) - run) / H;   // indice de la pluie publiée qui tombe de ms(k0) à ms(k0) + 1 h (convention de collecte.py)
      vrai(A.ms(k0) <= t && t < A.ms(k0) + H, `${nom} : « Maint. » couvre maintenant`);
      if (!S.secRadar) eq(S.r[k0], q.r[iR], `${nom} : pluie de « Maint. » = pluie publiée de ${hp(A.ms(k0))} à ${hp(A.ms(k0) + H)}`);
      const ks = A.MH().filter(k => k >= k0).slice(0, 12); eq(ks.map(k => S.r[k] ?? null).slice(1), ks.slice(1).map(k => q.r[(A.ms(k) - run) / H] ?? null), `${nom} : pluies des colonnes suivantes = heures suivantes (aucune sautée ni en double)`);
      eq(ks.map(k => hp(A.ms(k))), Array.from({ length: ks.length }, (_, i) => hp(A.ms(k0) + i * H)), `${nom} : heures des colonnes`);
      const Vm = A.vueMaint(S, k0), f = (t - A.ms(k0)) / H, att = S.tt[k0] + (S.tt[k0 + 1] - S.tt[k0]) * f;
      vrai(Math.abs(Vm.tt[k0] - att) < 1e-9 && Vm.tt[k0] >= Math.min(S.tt[k0], S.tt[k0 + 1]) - 1e-9 && Vm.tt[k0] <= Math.max(S.tt[k0], S.tt[k0 + 1]) + 1e-9, `${nom} : température du moment entre ${S.tt[k0].toFixed(2)} et ${S.tt[k0 + 1].toFixed(2)}`);
      eq(Vm.t[k0], Math.round(A.tNow(S)), `${nom} : température de « Maint. » = celle de l'en-tête sans relevé récent (tNow)`);
      eq([Vm.r, Vm.g, Vm.i, Vm.pr], [S.r, S.g, S.i, S.pr], `${nom} : pluie, rafales, pictos, risque inchangés (heure en cours)`);
      eq(S.tt[k0], q.t[(A.ms(k0) - run) / H - 1], `${nom} : température publiée de ${hp(A.ms(k0))} (instant run + i + 1 h)`);
      vrai(typeof A.phrase(S, c, k0) === 'string', `${nom} : phrase du haut calculée`);
      if (id === 'grenoble') console.log(`  ${nom} : Maint. ${hp(A.ms(k0))}–${hp(A.ms(k0) + H)} pluie ${S.r[k0]} mm, temp. ${Vm.tt[k0].toFixed(2)} (${S.tt[k0].toFixed(2)} → ${S.tt[k0 + 1].toFixed(2)}), puis ${ks.slice(1, 4).map(k => hp(A.ms(k)) + ' ' + S.r[k] + ' mm').join(', ')}`);
      // jours : mêmes dates qu'avant (origine = heure ronde la plus proche)
      eq(S.week[0].p.k, A.paris(t + 864e5).k, `${nom} : premier des prochains jours = demain`);
    }
  }
} else console.log('(pas de previsions.json : essais synthétiques seuls)');
console.log(`\n${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
