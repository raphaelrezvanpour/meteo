"""Produits du mode soutien d'Embellie dans Google Play (API Android Publisher), mêmes identifiants que dans App Store Connect.
Abonnements : com.embelliemeteo.app.soutien.mois.<montant> (forfait de base « mensuel », 1 mois, renouvelé).
Une seule fois : com.embelliemeteo.app.soutien.ponctuel.<1m|3m|12m>.<montant> (produits intégrés).
« 349 » = 3,49 €, « 5 » = 5 € (comme le serveur, lireProduit). Ne recrée rien de ce qui existe."""
import json, os, sys
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

PKG = 'com.embelliemeteo.app'
API = f'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PKG}'
PREF = 'com.embelliemeteo.app.soutien.'
ABOS = {'mois.1': 100, 'mois.199': 199, 'mois.2': 200, 'mois.349': 349, 'mois.5': 500}
UNE = {'ponctuel.1m.1': 100, 'ponctuel.1m.199': 199, 'ponctuel.1m.2': 200, 'ponctuel.1m.349': 349, 'ponctuel.1m.5': 500,
       'ponctuel.3m.3': 300, 'ponctuel.3m.6': 600, 'ponctuel.3m.10': 1000, 'ponctuel.3m.15': 1500,
       'ponctuel.12m.10': 1000, 'ponctuel.12m.20': 2000, 'ponctuel.12m.35': 3500, 'ponctuel.12m.50': 5000}
DUREE = {'1m': '1 mois', '3m': '3 mois', '12m': '1 an'}

info = json.loads(os.environ['PLAY_SERVICE_ACCOUNT_JSON'])
cred = service_account.Credentials.from_service_account_info(info, scopes=['https://www.googleapis.com/auth/androidpublisher'])
cred.refresh(Request())
S = requests.Session(); S.headers['authorization'] = 'Bearer ' + cred.token

def eur(c): return {'currencyCode': 'EUR', 'units': str(c // 100), 'nanos': (c % 100) * 10_000_000}
def txt(c): return (f'{c // 100},{c % 100:02d}' if c % 100 else str(c // 100)) + ' €'
def ok(r, quoi):
    if r.status_code >= 300:
        m = J(r).get('error', {})
        # pas d'accolades dans le journal : GitHub masque les lignes du secret (dont « { » et « } »)
        print('ERREUR', quoi, r.status_code, str(m.get('status', '')), str(m.get('message', r.text[:300])).replace('{', '(').replace('}', ')')); return False
    return True

def J(r):
    try: return r.json() if r.text.strip() else {}
    except ValueError: return {}

def conversion(c):
    r = S.post(f'{API}/pricing:convertRegionPrices', json={'price': eur(c)})
    if not ok(r, 'conversion'): sys.exit(1)
    return J(r)

erreurs = 0
# ---------- abonnements ----------
r = S.get(f'{API}/subscriptions', params={'pageSize': 100}); ok(r, 'liste abonnements')
deja = {s['productId']: s for s in J(r).get('subscriptions', [])} if r.ok else {}
for k, c in ABOS.items():
    pid = PREF + k
    if pid not in deja:
        conv = conversion(c)
        regions = [{'regionCode': code, 'price': v['price'], 'newSubscriberAvailability': True}
                   for code, v in conv.get('convertedRegionPrices', {}).items()]
        for g in regions:
            if g['regionCode'] == 'FR': g['price'] = eur(c)
        autres = conv.get('convertedOtherRegionsPrice', {})
        corps = {'packageName': PKG, 'productId': pid,
                 'listings': [{'languageCode': 'fr-FR', 'title': f'Soutien {txt(c)} par mois',
                               'benefits': ['Embellie sans publicité', 'Embellie peut grandir'],
                               'description': 'Soutien mensuel à Embellie, sans engagement : plus aucune pub, sur le site et dans l’appli.'}],
                 'basePlans': [{'basePlanId': 'mensuel', 'autoRenewingBasePlanType': {'billingPeriodDuration': 'P1M', 'gracePeriodDuration': 'P3D',
                                'resubscribeState': 'RESUBSCRIBE_STATE_ACTIVE', 'prorationMode': 'SUBSCRIPTION_PRORATION_MODE_CHARGE_ON_NEXT_BILLING_DATE'},
                                'regionalConfigs': regions,
                                'otherRegionsConfig': {'usdPrice': autres.get('usdPrice'), 'eurPrice': autres.get('eurPrice'), 'newSubscriberAvailability': True}}]}
        rv = (conv.get('regionVersion') or {}).get('version') or '2022/02'
        r = S.post(f'{API}/subscriptions', params={'productId': pid, 'regionsVersion.version': rv}, json=corps)
        if not ok(r, 'création ' + pid): erreurs += 1; continue
        print('créé', pid)
        deja[pid] = J(r)
    bp = (deja[pid].get('basePlans') or [{}])[0]
    if bp.get('state') != 'ACTIVE':
        r = S.post(f'{API}/subscriptions/{pid}/basePlans/mensuel:activate', json={})
        if ok(r, 'activation ' + pid): print('activé', pid)
        else: erreurs += 1
    else:
        print('déjà actif', pid)

# ---------- une seule fois (nouvelle API des produits ponctuels) ----------
r = S.get(f'{API}/oneTimeProducts', params={'pageSize': 100}); ok(r, 'liste produits')
existants = {p['productId']: p for p in J(r).get('oneTimeProducts', [])} if r.ok else {}
for k, c in UNE.items():
    pid = PREF + k
    if pid not in existants:
        d = DUREE[k.split('.')[1]]
        conv = conversion(c)
        rv = (conv.get('regionVersion') or {}).get('version') or '2022/02'
        regions = [{'regionCode': code, 'price': (eur(c) if code == 'FR' else v['price']), 'availability': 'AVAILABLE'}
                   for code, v in conv.get('convertedRegionPrices', {}).items()]
        corps = {'packageName': PKG, 'productId': pid,
                 'listings': [{'languageCode': 'fr-FR', 'title': f'Soutien {d} · {txt(c)}',
                               'description': f'Soutien à Embellie pour {d}, une seule fois : plus aucune pub, rien ne se renouvelle.'}],
                 'purchaseOptions': [{'purchaseOptionId': 'achat', 'buyOption': {'legacyCompatible': True, 'multiQuantityEnabled': False},
                                      'regionalPricingAndAvailabilityConfigs': regions}]}
        r = S.patch(f'{API}/oneTimeProducts/{pid}', params={'allowMissing': 'true', 'regionsVersion.version': rv,
                    'updateMask': 'listings,purchaseOptions'}, json=corps)
        if not ok(r, 'création ' + pid): erreurs += 1; continue
        print('créé', pid)
        existants[pid] = J(r)
    po = (existants[pid].get('purchaseOptions') or [{}])[0]
    if po.get('state') == 'ACTIVE':
        print('déjà actif', pid); continue
    r = S.post(f'{API}/oneTimeProducts/{pid}/purchaseOptions:batchUpdateStates', json={'requests': [
        {'activatePurchaseOptionRequest': {'packageName': PKG, 'productId': pid, 'purchaseOptionId': 'achat'}}]})
    if ok(r, 'activation ' + pid): print('activé', pid)
    else: erreurs += 1
print('fin, erreurs :', erreurs)
sys.exit(1 if erreurs else 0)
