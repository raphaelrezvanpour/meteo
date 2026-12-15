import requests, time, re, os, threading
UA = "EmbellieVerification/1.0 (+https://embelliemeteo.com)"
S = {}
def get(site, url, nom):
    s = S.setdefault(site, requests.Session())
    s.headers["User-Agent"] = UA
    try:
        r = s.get(url, timeout=30, allow_redirects=True)
        print(site, r.status_code, r.url, len(r.content), flush=True)
        open(f"out/{nom}", "wb").write(r.content)
        open(f"out/{nom}.info", "w").write(f"{r.status_code} {r.url}\n{dict(r.headers)}\n")
        return r
    except Exception as e:
        print(site, "ERR", url, e, flush=True)
    finally:
        time.sleep(3.5)
def liens_cgu(html, base):
    out = set()
    for m in re.finditer(r'href="([^"]+)"[^>]*>([^<]{0,80})<', html):
        h, t = m.group(1), m.group(2)
        if re.search(r"condition|cgu|mentions|legal|légal", h + " " + t, re.I):
            out.add(h if h.startswith("http") else base + ("" if h.startswith("/") else "/") + h)
    return sorted(out)
def mc():
    get("mc", "https://www.meteociel.fr/robots.txt", "mc_robots.txt")
    r = get("mc", "https://www.meteociel.fr/", "mc_home.html")
    if r is not None:
        t = r.content.decode("iso-8859-1", "replace")
        l = liens_cgu(t, "https://www.meteociel.fr"); print("mc cgu", l)
        for i, u in enumerate(l[:3]): get("mc", u, f"mc_cgu{i}.html")
    get("mc", "https://www.meteociel.fr/prevville.php?action=getville&ville=Saint-Pierre-de-Chartreuse&envoyer=OK", "mc_recherche.html")
def mf():
    get("mf", "https://meteofrance.com/robots.txt", "mf_robots.txt")
    r = get("mf", "https://meteofrance.com/", "mf_home.html")
    if r is not None:
        l = liens_cgu(r.text, "https://meteofrance.com"); print("mf cgu", l)
        for i, u in enumerate(l[:3]): get("mf", u, f"mf_cgu{i}.html")
    get("mf", "https://meteofrance.com/previsions-meteo-france/saint-pierre-de-chartreuse/38380", "mf_spc.html")
def lcm():
    get("lcm", "https://www.lachainemeteo.com/robots.txt", "lcm_robots.txt")
    r = get("lcm", "https://www.lachainemeteo.com/", "lcm_home.html")
    if r is not None:
        l = liens_cgu(r.text, "https://www.lachainemeteo.com"); print("lcm cgu", l)
        for i, u in enumerate(l[:3]): get("lcm", u, f"lcm_cgu{i}.html")
th = [threading.Thread(target=f) for f in (mc, mf, lcm)]
[t.start() for t in th]; [t.join() for t in th]
