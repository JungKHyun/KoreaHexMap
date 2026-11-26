"""Fetch only motorway/rail line geometry (skeleton, no tags) — lighter than fetch_osm.py's queries."""
import json, requests, time, sys
from common import RAW
d = RAW / "osm"; d.mkdir(exist_ok=True)
BB = "(33.0,124.5,38.65,131.95)"
Q = {"motorways": f'way["highway"="motorway"]{BB}; out skel geom qt;',
     "rail": f'way["railway"="rail"]["usage"~"main|branch"]{BB}; out skel geom qt;'}
EP = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
      "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
for k in sys.argv[1:] or Q:
    p = d / f"{k}.json"
    if p.exists(): print("cached", k); continue
    for a in range(16):
        try:
            r = requests.post(EP[a % len(EP)], data={"data": "[out:json][timeout:240];" + Q[k]}, timeout=300,
                              headers={"User-Agent": "hexciv-korea-research/0.1"})
            r.raise_for_status(); js = r.json(); break
        except Exception as e:
            print("retry", k, EP[a % len(EP)].split('/')[2], str(e)[:80], flush=True); time.sleep(10)
    else: continue
    json.dump(js, open(p, "w", encoding="utf-8")); print(k, len(js["elements"]), flush=True)
