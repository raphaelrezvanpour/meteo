import os, requests
K = os.environ.get('METEOFRANCE_CLE', ''); print('clé présente :', bool(K))
H = {'apikey': K, 'accept': '*/*'}
for u in ['https://public-api.meteofrance.fr/public/DPObs/v1/liste-stations',
          'https://public-api.meteofrance.fr/public/DPPaquetObs/v1/paquet/horaire?id-departement=38&format=json',
          'https://public-api.meteofrance.fr/public/DPPaquetObs/v1/paquet/infrahoraire-6m?id-departement=38&format=json',
          'https://public-api.meteofrance.fr/public/DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit?maille=500',
          'https://public-api.meteofrance.fr/public/DPRadar/v1/mosaiques/METROPOLE/observations/REFLECTIVITE/produit?maille=500',
          'https://public-api.meteofrance.fr/public/arome-pi/1.0/wcs/MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS/GetCapabilities?service=WCS&version=2.0.1&language=fre',
          'https://public-api.meteofrance.fr/public/pe-arome/1.0/wcs/MF-NWP-HIGHRES-PEAROME-001-FRANCE-WCS/GetCapabilities?service=WCS&version=2.0.1&language=fre',
          'https://public-api.meteofrance.fr/public/DPVigilance/v1/cartevigilance/encours']:
    try: r = requests.get(u, headers=H, timeout=60); print(r.status_code, len(r.content), r.headers.get('content-type'), u.split('/public/')[1][:70], r.text[:160].replace('\n', ' ') if r.status_code != 200 or 'json' in r.headers.get('content-type', '') else '')
    except Exception as e: print('ERR', u[:80], repr(e)[:100])
for u in ['https://object.files.data.gouv.fr/meteofrance/data/synchro_ftp/BASE/HOR/', 'https://meteo.data.gouv.fr/api/1/datasets/', 'https://www.data.gouv.fr/api/1/datasets/?q=observations%20synop%20meteo-france&page_size=5']:
    try: r = requests.get(u, timeout=60); print(r.status_code, u, r.text[:300].replace('\n', ' '))
    except Exception as e: print('ERR', u, repr(e)[:100])
