// page Alertes dans le moteur de Safari, avec une fausse appli iPhone (window.Capacitor)
import { webkit, devices } from 'playwright';
import fs from 'fs';
const b = await webkit.launch(); console.log('WebKit', b.version());
async function essai(nom, { corps, app = true, perm = 'prompt' } = {}) {
  const c = await b.newContext({ ...devices['iPhone 15'], ...(app ? { userAgent: devices['iPhone 15'].userAgent + ' EmbellieApp/1' } : {}) });
  const p = await c.newPage(); const err = [];
  p.on('pageerror', e => err.push(String(e.stack || e).slice(0, 300))); p.on('console', m => /alertes|variable/i.test(m.text()) && err.push('console ' + m.text().slice(0, 300)));
  await p.route(/api\/suivi|googletagmanager|google-analytics|facebook|googlesyndication|doubleclick|fundingchoices/, r => r.abort());
  await p.route(/\/api\/alertes/, r => r.request().method() === 'POST' ? r.fulfill({ json: { ok: true } }) : r.continue());
  if (corps) await p.route(/\/app\.js(\?|$)/, r => r.fulfill({ body: corps, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  if (app) await p.addInitScript(perm => {
    window.__ap = []; let etat = perm;
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', nativeCallback: () => 'x',
      nativePromise: (pl, m) => { window.__ap.push(pl + '.' + m);
        if (pl === 'PushNotifications') { if (m === 'checkPermissions') return Promise.resolve({ receive: etat }); if (m === 'requestPermissions') { etat = 'granted'; return Promise.resolve({ receive: etat }); }
          if (m === 'register') { setTimeout(() => dispatchEvent(new CustomEvent('native-fcm-token', { detail: { token: 'essai:jeton' } })), 300); return Promise.resolve(); } }
        return Promise.reject(new Error('essai : ' + pl + '.' + m)); } };
  }, perm);
  const lire = () => p.evaluate(() => [...document.querySelectorAll('.alst')].map(x => x.innerText.replace(/\s+/g, ' ')).join(' | '));
  await p.goto('https://embelliemeteo.com/alertes', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.alst', { timeout: 45000 }).catch(() => {}); await p.waitForTimeout(4000);
  const notif = p.getByRole('button', { name: 'Notification', exact: true }); if (await notif.count()) { await notif.first().click().catch(() => {}); await p.waitForTimeout(2500); }
  console.log('\n## ' + nom + '\n  état : ' + await lire());
  const act = p.getByRole('button', { name: 'Activer les alertes' }); if (await act.count()) { await act.first().click(); await p.waitForTimeout(3000); console.log('  après « Activer » : ' + await lire()); }
  console.log('  diag : ' + (await p.evaluate(() => localStorage.getItem('embellie-erreurs')) || '').slice(0, 1500)); console.log('  erreurs : ' + err.join('\n    ').slice(0, 1500));
  await c.close();
}
const E = async (...a) => { try { await essai(...a); } catch (e) { console.log('ÉCHEC', a[0], String(e).slice(0, 300)); } };
await E('en ligne, appli iPhone'); await E('en ligne, appli iPhone, déjà autorisé', { perm: 'granted' }); await E('en ligne, Safari iPhone', { app: false });
await E('code du dépôt minifié, appli iPhone', { corps: fs.readFileSync('app.js', 'utf8') });
await E('code du dépôt non minifié, appli iPhone', { corps: fs.readFileSync(process.env.GITHUB_WORKSPACE + '/site/app.js', 'utf8') });
await b.close();
