#!/usr/bin/env python3
"""Relevé quotidien des prévisions publiques des sites concurrents (comparaison interne, privée).

Pour chaque station de outils/verif_stations.json, relève ce que prévoit chaque source
active de outils/releves_urls.json pour J à J+7, et écrit <sortie>/AAAAMMJJ.json
(date de Paris) au format lu par l'outil de comparaison :

{"releve": "2026-12-15T17:05:00Z",
 "sources": {"meteociel": {"<id station>": {"url": ..., "modele": ..., "jours": [
     {"date", "tmin", "tmax", "pluie_mm", "pluie_txt", "pluie_prob", "rafale", "ciel"}]}},
             "meteofrance": {}, "lachainemeteo": {}},
 "erreurs": {"meteociel": {"<id station>": "message"}, ...}}

Règles de politesse : User-Agent honnête, robots.txt vérifié à chaque passage, une requête
par page (une seule nouvelle tentative si la connexion est coupée sans réponse), pause
d'au moins 10 s entre deux requêtes vers Météociel, un relevé par jour au plus
(sauf --force).

Usage : python outils/releves_concurrents.py --sortie archive/r [--force] [--stations id1,id2]
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.robotparser
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

UA = "EmbellieVerification/1.0 (+https://embelliemeteo.com)"
PARIS = ZoneInfo("Europe/Paris")
ICI = os.path.dirname(os.path.abspath(__file__))
NB_JOURS = 7  # J+1 à J+7, plus J si disponible


class Client:
    """Session HTTP polie : pause minimale entre deux requêtes d'un même site."""

    def __init__(self, pause):
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9"})
        self.pause = max(3.0, float(pause))
        self.dernier = 0.0

    def get(self, url):
        for essai in (1, 2):
            attente = self.dernier + self.pause - time.time()
            if attente > 0:
                time.sleep(attente)
            try:
                r = self.s.get(url, timeout=40)
                self.dernier = time.time()
                return r
            except (requests.ConnectionError, requests.Timeout) as e:
                # Aucune réponse reçue : une seule nouvelle tentative, après une longue pause.
                self.dernier = time.time() + 50
                if essai == 2:
                    raise RuntimeError(f"connexion impossible : {e}") from None


def robots_autorise(client, base, chemins):
    """Vérifie robots.txt pour notre User-Agent. Renvoie (ok, message)."""
    r = client.get(base + "/robots.txt")
    if r.status_code != 200:
        return True, f"robots.txt absent (HTTP {r.status_code})"
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(r.content.decode("iso-8859-1", "replace").splitlines())
    for c in chemins:
        if not rp.can_fetch(UA, base + c):
            return False, f"robots.txt interdit {c} à notre robot"
    return True, "robots.txt autorise"


# ---------------------------------------------------------------- Météociel

def _nombre(txt):
    m = re.search(r"-?\d+(?:[.,]\d+)?", txt or "")
    if not m:
        return None
    v = float(m.group(0).replace(",", ".")) + 0.0  # pas de « -0.0 »
    return int(v) if v.is_integer() else v


def lire_tableau_meteociel(html, aujourdhui):
    """Lit le tableau horaire d'une page prévisions/tendances de Météociel.

    Renvoie (lignes, info) ; chaque ligne = dict(date, heure, t, raf, pluie_txt, pluie, ciel)."""
    soup = BeautifulSoup(html, "lxml")
    m = re.search(r"Réactualisé à\s*([0-9:]+)\s*\(run\s+([^)]+)\)", soup.get_text(" "))
    info = {"maj": m.group(1) if m else None, "run": m.group(2).strip() if m else None}
    entete = None
    for td in soup.find_all("td"):
        if td.get_text(strip=True) == "Jour" and td.find_parent("table") is not None:
            entete = td
            break
    if entete is None:
        raise ValueError("tableau de prévisions introuvable dans la page")
    table = entete.find_parent("table")
    pas = re.search(r"Pluie\s*sur\s*(\d+)\s*h", table.get_text(" "))
    info["pas_h"] = int(pas.group(1)) if pas else None
    lignes, date_cour = [], None
    for tr in table.find_all("tr", recursive=False) or table.find_all("tr"):
        tds = tr.find_all("td", recursive=False)
        if not tds:
            continue
        if len(tds) == 11:  # première ligne d'un jour : cellule « Mar<br>15 »
            num = re.search(r"(\d{1,2})", tds[0].get_text(" "))
            if not num:
                continue
            j = int(num.group(1))
            # Date : première date portant ce numéro, à partir de la veille (1er jour)
            # puis strictement après le jour précédent du tableau.
            depart = (aujourdhui - dt.timedelta(days=1)) if date_cour is None else date_cour + dt.timedelta(days=1)
            d = next((depart + dt.timedelta(days=k) for k in range(40)
                      if (depart + dt.timedelta(days=k)).day == j), None)
            if d is None:
                continue
            date_cour = d
            tds = tds[1:]
        elif len(tds) != 10 or date_cour is None:
            continue
        heure = tds[0].get_text(strip=True)
        if not re.fullmatch(r"\d{1,2}:\d{2}", heure):
            continue
        img = tds[9].find("img")
        pluie_txt = tds[6].get_text(" ", strip=True)
        lignes.append({
            "date": date_cour.isoformat(),
            "heure": heure,
            "t": _nombre(tds[1].get_text()),
            "raf": _nombre(tds[5].get_text()),
            "pluie_txt": pluie_txt,
            "pluie": _nombre(pluie_txt) if "mm" in pluie_txt else 0.0,
            "ciel": (img.get("title") or img.get("alt") or "").strip() if img else None,
        })
    if not lignes:
        raise ValueError("aucune ligne lue dans le tableau")
    return lignes, info


def jours_depuis_lignes(lignes, dates):
    """Agrège les pas horaires en valeurs journalières (date locale de Paris)."""
    jours = []
    for d in dates:
        ls = [l for l in lignes if l["date"] == d]
        if not ls:
            continue
        ts = [l["t"] for l in ls if l["t"] is not None]
        rafs = [l["raf"] for l in ls if l["raf"] is not None]
        pluies = [l["pluie"] for l in ls if l["pluie"] is not None]
        # Ciel : textes des pas de jour (07 h à 19 h), sans doublon, dans l'ordre.
        cie = []
        for l in ls:
            h = int(l["heure"].split(":")[0])
            if 7 <= h <= 19 and l["ciel"] and l["ciel"] not in cie:
                cie.append(l["ciel"])
        if not cie:
            cie = list(dict.fromkeys(l["ciel"] for l in ls if l["ciel"]))
        jours.append({
            "date": d,
            "tmin": min(ts) if ts else None,
            "tmax": max(ts) if ts else None,
            "pluie_mm": round(sum(pluies), 1) if pluies else None,
            "pluie_txt": " ; ".join(f"{l['heure']} {l['pluie_txt']}" for l in ls),
            "pluie_prob": None,
            "rafale": max(rafs) if rafs else None,
            "ciel": " puis ".join(cie) if cie else None,
        })
    return jours


def relever_meteociel(conf, stations, aujourdhui, dates):
    client = Client(conf.get("pause_s", 10))
    res, err = {}, {}
    ok, msg = robots_autorise(client, "https://www.meteociel.fr", ["/previsions/1/x.htm", "/tendances/1/x.htm"])
    print(f"[meteociel] {msg}", flush=True)
    if not ok:
        return res, {s["id"]: msg for s in stations}
    bloque = 0
    for st in stations:
        urls = conf["communes"].get(st["id"])
        if not urls:
            err[st["id"]] = "pas d'URL figée pour cette station"
            continue
        if bloque >= 3:
            err[st["id"]] = "relevé interrompu : le site refuse les requêtes"
            continue
        try:
            lignes, infos = [], []
            for cle in ("previsions", "tendances"):
                r = client.get(urls[cle])
                if r.status_code in (401, 403, 429, 503):
                    bloque += 1
                    raise RuntimeError(f"HTTP {r.status_code} sur {urls[cle]} (refus du site)")
                if r.status_code != 200:
                    raise RuntimeError(f"HTTP {r.status_code} sur {urls[cle]}")
                ls, info = lire_tableau_meteociel(r.content.decode("iso-8859-1", "replace"), aujourdhui)
                vus = {(l["date"], l["heure"]) for l in lignes}
                # La page par défaut (pas fin) prime ; les tendances complètent au-delà.
                dernier = max((l["date"], l["heure"]) for l in lignes) if lignes else None
                lignes += [l for l in ls if (l["date"], l["heure"]) not in vus
                           and (dernier is None or (l["date"], l["heure"]) > dernier)]
                infos.append(f"{cle} : run {info['run']} (maj {info['maj']}), pas {info['pas_h']} h")
            jours = jours_depuis_lignes(lignes, dates)
            res[st["id"]] = {
                "url": urls["previsions"],
                "modele": "Prévision par défaut Météociel (GFS) — " + " ; ".join(infos)
                          + ". Mini/maxi = extrêmes des pas horaires affichés ; pluie = somme des cumuls affichés.",
                "jours": jours,
            }
            print(f"[meteociel] {st['nom']} : {len(jours)} jours", flush=True)
        except Exception as e:
            err[st["id"]] = str(e)[:300]
            print(f"[meteociel] {st['nom']} : ERREUR {e}", flush=True)
    return res, err


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sortie", default="r")
    ap.add_argument("--force", action="store_true", help="refaire le relevé même s'il existe déjà")
    ap.add_argument("--stations", default="", help="ids séparés par des virgules (essai)")
    a = ap.parse_args()

    maintenant = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    aujourdhui = maintenant.astimezone(PARIS).date()
    fichier = os.path.join(a.sortie, aujourdhui.strftime("%Y%m%d") + ".json")
    if os.path.exists(fichier) and not a.force:
        print(f"Relevé du jour déjà fait ({fichier}) : rien à faire.")
        return 0

    stations = json.load(open(os.path.join(ICI, "verif_stations.json"), encoding="utf-8"))
    if a.stations:
        garde = set(a.stations.split(","))
        stations = [s for s in stations if s["id"] in garde]
    conf = json.load(open(os.path.join(ICI, "releves_urls.json"), encoding="utf-8"))
    dates = [(aujourdhui + dt.timedelta(days=k)).isoformat() for k in range(0, NB_JOURS + 1)]

    sortie = {"releve": maintenant.isoformat().replace("+00:00", "Z"),
              "sources": {"meteociel": {}, "meteofrance": {}, "lachainemeteo": {}},
              "erreurs": {}}
    for nom in ("meteociel", "meteofrance", "lachainemeteo"):
        c = conf.get(nom, {})
        if not c.get("actif"):
            sortie["erreurs"][nom] = {s["id"]: c.get("raison", "source désactivée") for s in stations}
            continue
        res, err = relever_meteociel(c, stations, aujourdhui, dates)
        sortie["sources"][nom] = res
        if err:
            sortie["erreurs"][nom] = err

    os.makedirs(a.sortie, exist_ok=True)
    with open(fichier, "w", encoding="utf-8") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
    n = sum(len(v) for v in sortie["sources"].values())
    print(f"Écrit {fichier} : {n} couples source × station relevés.")
    return 0 if n else 1


if __name__ == "__main__":
    sys.exit(main())
