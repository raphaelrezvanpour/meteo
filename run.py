import requests, time
UA = "EmbellieVerification/1.0 (+https://embelliemeteo.com)"
s = requests.Session(); s.headers["User-Agent"] = UA
for url, nom in [("https://www.meteociel.fr/tendances/13600/saint_pierre_de_chartreuse.htm","mc_tend.html"),
                 ("https://www.meteociel.fr/prevville.php?action=getville&ville=Paris&envoyer=ici","mc_paris.html")]:
    try:
        r = s.get(url, timeout=30); print(r.status_code, r.url, len(r.content), flush=True)
        open("out/"+nom,"wb").write(r.content)
    except Exception as e: print("ERR", url, e)
    time.sleep(10)
