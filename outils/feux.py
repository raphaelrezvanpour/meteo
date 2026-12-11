"""Sonde provisoire n°2 (sera remplacée par le calcul complet)."""
import requests, os, json
os.makedirs('sortie_feux', exist_ok=True)
H = {'User-Agent': 'embellie-meteo (github.com/raphaelrezvanpour/meteo)'}
U = [
 'https://api.effis.emergency.copernicus.eu/rest/2/burntareas/current/?country=FR&limit=2',
 'https://api.effis.emergency.copernicus.eu/rest/2/burntareas/current/?limit=1&ordering=-area_ha',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=FRA&year=2025',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=FRA&year=2024',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=FR&year=2024',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=EU&year=2025',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=FRA&year=2026',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/yearly?country=FRA',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/annual?country=FRA',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/effis/weekly?country=FR&year=2025',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/effis/yearly?country=FR',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/countries',
]
for u in U:
    try:
        r = requests.get(u, headers=H, timeout=60)
        print('==', r.status_code, r.headers.get('content-type'), len(r.content), u)
        print('   ' + r.text[:1500].replace('\n', ' '))
    except Exception as e: print('== ERREUR', u, e)
# Le JS du portail EFFIS : chercher les adresses d'API utilisées
try:
    t = requests.get('https://effis.jrc.ec.europa.eu/apps/effis.statistics/estimates', headers=H, timeout=60).text
    import re
    js = re.findall(r'/apps/effis\.statistics/_nuxt/[0-9a-f]+\.js', t)
    for j in js:
        s = requests.get('https://effis.jrc.ec.europa.eu' + j, headers=H, timeout=60).text
        for m in sorted(set(re.findall(r'https?://[a-z0-9.\-]+/[A-Za-z0-9_./\-{}$]*', s))):
            if 'api' in m or 'statistics' in m: print('URL', j[-11:], m)
        for m in sorted(set(re.findall(r'"/?(?:statistics|gwis|effis)/[A-Za-z0-9_./\-]+"', s)))[:60]: print('CHEMIN', m)
except Exception as e: print('js', e)
json.dump({'maj': 'sonde'}, open('sortie_feux/sonde.json', 'w'))
