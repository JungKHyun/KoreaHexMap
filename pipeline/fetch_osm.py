"""Fetch facilities and network lines for South Korea from OpenStreetMap via Overpass API."""
import json, requests, time
from common import RAW
d = RAW / "osm"; d.mkdir(exist_ok=True)
AREA = ''  # bbox queries are cheaper than area lookups on busy public servers
Q = {
 "plants": AREA + 'nwr["power"="plant"](33.0,124.5,38.65,131.95); out center tags;',
 "airports": AREA + 'nwr["aeroway"="aerodrome"]["iata"](33.0,124.5,38.65,131.95); out center tags;',
 "ports": AREA + '(nwr["industrial"="port"](33.0,124.5,38.65,131.95); nwr["harbour"="yes"]["name"](33.0,124.5,38.65,131.95); nwr["landuse"="port"](33.0,124.5,38.65,131.95);); out center tags;',
 "universities": AREA + 'nwr["amenity"="university"](33.0,124.5,38.65,131.95); out center tags;',
 "stations": AREA + 'nwr["railway"="station"](33.0,124.5,38.65,131.95); out center tags;',
 "quarries": AREA + '(nwr["landuse"="quarry"](33.0,124.5,38.65,131.95); nwr["man_made"="mineshaft"](33.0,124.5,38.65,131.95);); out center tags;',
 "motorways": AREA + 'way["highway"="motorway"](33.0,124.5,38.65,131.95); out geom qt;',
 "rail": AREA + 'way["railway"="rail"]["usage"~"main|branch"](33.0,124.5,38.65,131.95); out geom qt;',
 "peaks": AREA + 'node["natural"="peak"]["name"]["ele"](33.0,124.5,38.65,131.95); out tags;',
 "dams": AREA + 'nwr["waterway"="dam"]["name"](33.0,124.5,38.65,131.95); out center tags;',
}
EP = ["https://overpass.private.coffee/api/interpreter", "https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
for k, q in Q.items():
    p = d / f"{k}.json"
    if p.exists(): print("cached", k); continue
    for attempt in range(12):
        try:
            r = requests.post(EP[attempt % len(EP)], data={"data": "[out:json][timeout:300];" + q}, timeout=400,
                              headers={"User-Agent": "hexciv-korea-research/0.1"})
            r.raise_for_status(); js = r.json(); break
        except Exception as e:
            print("retry", k, e); time.sleep(min(15 * (1 + attempt // 4), 60))
    else: continue
    json.dump(js, open(p, "w", encoding="utf-8"), ensure_ascii=False)
    print(k, len(js["elements"]))
