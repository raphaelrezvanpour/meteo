import requests, time, re, os, threading, json, urllib.parse
UA = "EmbellieVerification/1.0 (+https://embelliemeteo.com)"
S = {}
def get(site, url, nom, pause=3.5):
    s = S.setdefault(site, requests.Session())
    s.headers["User-Agent"] = UA
    try:
        r = s.get(url, timeout=30, allow_redirects=True)
        print(site, r.status_code, r.url, len(r.content), flush=True)
        open(f"out/{nom}", "wb").write(r.content)
        return r
    except Exception as e:
        print(site, "ERR", url, e, flush=True)
    finally:
        time.sleep(pause)
COMMUNES = ["Saint-Pierre-de-Chartreuse","Grenoble","Chamonix-Mont-Blanc","Bron","Clermont-Ferrand","Paris","Lesquin","Entzheim","Guipavas","Mérignac","Blagnac","Marignane","Nice","Ajaccio"]
def mc():
    get("mc", "https://www.meteociel.fr/previsions/13600/saint_pierre_de_chartreuse.htm", "mc_spc.html", 10)
    for i, c in enumerate(COMMUNES[1:], 1):
        q = urllib.parse.urlencode({"action": "getville", "ville": c.encode("iso-8859-1"), "envoyer": "ici"})
        get("mc", "https://www.meteociel.fr/prevville.php?" + q, f"mc_s{i:02d}.html", 10)
def mf():
    get("mf", "https://meteofrance.com/droits-de-reproduction", "mf_droits.html")
    get("mf", "https://meteofrance.com/widgets", "mf_widgets.html")
def lcm():
    get("lcm", "https://www.lachainemeteo.com/sitemaps/www-fr-fr/sitemap-index.xml", "lcm_sitemap.xml")
    get("lcm", "https://www.lachainemeteo.com/meteo-france/ville-1/previsions-meteo-paris-aujourdhui", "lcm_paris.html")
th = [threading.Thread(target=f) for f in (mc, mf, lcm)]
[t.start() for t in th]; [t.join() for t in th]
