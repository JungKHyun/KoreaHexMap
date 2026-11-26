"""Dissolve admin-dong boundaries (vuski/admdongkor ver20261001) into 256 sigungu units, projected to EPSG:5179."""
import json, pickle
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, transform
from pyproj import Transformer
from common import RAW, OUT
to5179 = Transformer.from_crs(4326, 5179, always_xy=True).transform
to4326 = Transformer.from_crs(5179, 4326, always_xy=True).transform
geo = json.load(open(RAW / "admdong/hjd.geojson", encoding="utf-8"))
dongs, groups = [], {}
for f in geo["features"]:
    p = f["properties"]
    g = transform(to5179, shape(f["geometry"])).buffer(0)
    dongs.append(dict(code=p["adm_cd2"], name=p["adm_nm"].split()[-1], sgg=p["sgg"], geom=g))
    groups.setdefault(p["sgg"], dict(sido=p["sido"], sidonm=p["sidonm"], name=p["sggnm"], geoms=[]))["geoms"].append(g)
CITY_GU = {}  # e.g. 수원시장안구 -> (수원시, 장안구)
units = []
for code, u in groups.items():
    g = unary_union(u["geoms"])
    nm = u["name"]; city = gu = None
    if "시" in nm[:-1] and nm.endswith("구") and nm.index("시") < len(nm) - 2:
        i = nm.index("시"); city, gu = nm[:i + 1], nm[i + 1:]
    c = g.representative_point(); lon, lat = to4326(c.x, c.y)
    units.append(dict(code=code, sido=u["sido"], sidonm=u["sidonm"], name=nm, city=city, gu=gu,
                      area_km2=round(g.area / 1e6, 2), lon=round(lon, 5), lat=round(lat, 5), geom=g))
pickle.dump(dict(units=units, dongs=dongs), open(RAW / "units.pkl", "wb"))
print(len(units), "units;", len(dongs), "dongs; total area", round(sum(u["area_km2"] for u in units)))
