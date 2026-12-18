// Essai hors ligne : la règle du site (typeP après bandeF, bornes des parts de neige bornP) et celle de la collecte (modeles.type_precip) donnent le
// même type sur des cas tirés au hasard (notre prévision des jours ET neige de chaque modèle : même règle, sinon la fenêtre Scénarios se contredit).
// node outils/neige_parts_site_test.js <cas.json>   (cas.json : écrit par outils/neige_iso0_test.py, avec le type calculé en Python)
const fs = require('fs'), src = fs.readFileSync(__dirname + '/../site/app.js', 'utf8');
const pris = ['const twb', 'const PNB', 'const LNE', 'const LNI', 'const capI', 'const bornC', 'const TFS', 'const gelS', 'const GXI', 'const basI', 'const bandeF', 'const bornP'];
let code = '';
for (const p of pris) { const i = src.indexOf('\n' + p); if (i < 0) throw new Error('absent : ' + p); let j = src.indexOf('\n', i + 1);
  while (/^[ \t]/.test(src.slice(j + 1, j + 2))) j = src.indexOf('\n', j + 1);   // définition sur plusieurs lignes : les lignes suivantes sont indentées
  code += src.slice(i + 1, j) + '\n'; }
const f = new Function(code + '; return { typeP, bandeF, PNB, capI, basI, LNE };')(), cas = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let ok = 0, ko = [];
for (const c of cas) { const [R, T, Z0, L7, H, z, du, lb, lh, tyPy] = c; const rh = R / du;
  const h7 = L7 != null ? f.capI(f.basI(L7, Z0, T, z, { r: rh, h: H }), Z0, T, z) : Z0 != null ? Z0 - f.LNE(rh) : null;   // l7J du site
  const L = h7 == null ? null : f.bandeF({ lo: h7 - f.PNB, hi: h7 }, Z0, T, z, { r: rh, h: H, lb, lh });
  const ty = f.typeP(T, H, z, L); if (ty === tyPy) ok++; else ko.push([c, ty, L]); }
console.log(ko.length ? `ÉCHEC : ${ko.length} cas sur ${cas.length} diffèrent, ex. ${JSON.stringify(ko.slice(0, 3))}` : `tout est bon (${ok}/${cas.length} cas identiques au site)`);
process.exit(ko.length ? 1 : 0);
