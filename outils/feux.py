"""Sonde provisoire : vérifie les sources des feux (sera remplacé par le calcul complet)."""
import requests, os, json
os.makedirs('sortie_feux', exist_ok=True)
H = {'User-Agent': 'embellie-meteo (github.com/raphaelrezvanpour/meteo)'}
U = [
 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv',
 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv',
 'https://api.effis.emergency.copernicus.eu/rest/2/burntareas/current/?country=FR&limit=3',
 'https://api.effis.emergency.copernicus.eu/rest/2/burntareas/current/?limit=2&ordering=-area_ha',
 'https://api.effis.emergency.copernicus.eu/rest/2/',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=FR&year=2025',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/burntareas/weekly?country=FR&year=2025',
 'https://api2.effis.emergency.copernicus.eu/statistics/v2/emissions/weekly?country=FR&year=2025',
 'https://effis.jrc.ec.europa.eu/apps/effis.statistics/estimates',
 'https://api.effis.emergency.copernicus.eu/rest/2/firenews/?limit=2',
 'https://maps.effis.emergency.copernicus.eu/effis?service=WMS&request=GetCapabilities',
 'https://api.open-meteo.com/v1/forecast?latitude=44,45&longitude=1,2&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&past_days=2&forecast_days=2&timezone=UTC',
 'https://portail-api.meteofrance.fr/public/DPMeteoForets/v1/',
]
for u in U:
    try:
        r = requests.get(u, headers=H, timeout=60)
        print('==', r.status_code, r.headers.get('content-type'), len(r.content), u)
        t = r.text
        print(t[:900].replace('\n', ' ⏎ ') if 'csv' not in u else t[:400] + ' … ' + str(t.count('\n')) + ' lignes')
    except Exception as e: print('== ERREUR', u, e)
json.dump({'maj': 'sonde'}, open('sortie_feux/sonde.json', 'w'))
