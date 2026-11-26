"""Build the hex grid (pointy-top, circumradius R=3 km, EPSG:5179) and attach land area, units, population and elevation."""
import json, math, pickle, numpy as np, shapely
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
from pyproj import Transformer
from common import RAW, OUT
R = 3000.0
S3 = math.sqrt(3)
D = pickle.load(open(RAW / "units.pkl", "rb"))
units, dongs = D["units"], D["dongs"]
dong_pop_rows = json.load(open(RAW / "kosis/dong_pop.json", encoding="utf-8"))
dpop = {r["C1"]: float(r["DT"]) for r in dong_pop_rows if len(r["C1"]) == 10}
unit_pop = json.load(open(RAW / "unit_pop.json"))
# dongs without matching KOSIS population: give them their unit's unallocated remainder spread by area
for d in dongs: d["pop"] = dpop.get(d["code"])
for u in units:
    ds = [d for d in dongs if d["sgg"] == u["code"]]
    known = sum(d["pop"] or 0 for d in ds); miss = [d for d in ds if d["pop"] is None]
    rem = max(unit_pop.get(u["code"], 0) - known, 0); a = sum(d["geom"].area for d in miss) or 1
    for d in miss: d["pop"] = rem * d["geom"].area / a
# ---- grid
geoms = np.array([d["geom"] for d in dongs])
minx, miny, maxx, maxy = unary_union([u["geom"] for u in units]).bounds
pad = 15000
def center(q, r): return R * S3 * (q + r / 2), R * 1.5 * r
r0, r1 = int((miny - pad) / (1.5 * R)), int((maxy + pad) / (1.5 * R)) + 1
cells = []
for r in range(r0, r1 + 1):
    q0 = int((minx - pad) / (R * S3) - r / 2) - 1; q1 = int((maxx + pad) / (R * S3) - r / 2) + 1
    for q in range(q0, q1 + 1): cells.append((q, r))
ang = [math.radians(60 * i - 30) for i in range(6)]
def hexpoly(q, r):
    cx, cy = center(q, r); return Polygon([(cx + R * math.cos(a), cy + R * math.sin(a)) for a in ang])
hpolys = np.array([hexpoly(q, r) for q, r in cells])
tree = shapely.STRtree(geoms)
hi, di = tree.query(hpolys, predicate="intersects")
inter = shapely.area(shapely.intersection(hpolys[hi], geoms[di]))
darea = shapely.area(geoms)
N = len(cells); land = np.zeros(N); pop = np.zeros(N)
np.add.at(land, hi, inter); np.add.at(pop, hi, inter / darea[di] * np.array([dongs[j]["pop"] for j in di]))
uarea = {}  # hex -> {unit: area}
for h, j, a in zip(hi, di, inter):
    if a <= 0: continue
    uarea.setdefault(int(h), {}).setdefault(dongs[j]["sgg"], 0.0); uarea[int(h)][dongs[j]["sgg"]] += a
hexA = 1.5 * S3 * R * R
landfrac = land / hexA
isle = np.zeros(N, bool)
# islands: every polygon component >= 0.1 km2 gets its own land hex even if small
allpolys = []
for u in units:
    g = u["geom"]; allpolys += list(g.geoms) if isinstance(g, MultiPolygon) else [g]
pts = [p.representative_point() for p in allpolys if p.area >= 1e5]
idx_of = {c: i for i, c in enumerate(cells)}
def hex_of(x, y):
    qf = (S3 / 3 * x - 1 / 3 * y) / R; rf = (2 / 3 * y) / R
    sf = -qf - rf; q, r, s = round(qf), round(rf), round(sf)
    dq, dr, ds = abs(q - qf), abs(r - rf), abs(s - sf)
    if dq > dr and dq > ds: q = -r - s
    elif dr > ds: r = -q - s
    return q, r
for p in pts:
    i = idx_of.get(hex_of(p.x, p.y))
    if i is not None: isle[i] = True
is_land = (landfrac >= 0.3) | (isle & (landfrac > 0.003)) | ((landfrac > 0.08) & (pop > 300))
# keep sea hexes within 5 rings of land
NB = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]
dist = np.full(N, 99); frontier = [i for i in range(N) if is_land[i]]
for i in frontier: dist[i] = 0
d = 0
while frontier and d < 5:
    d += 1; nxt = []
    for i in frontier:
        q, r = cells[i]
        for a, b in NB:
            j = idx_of.get((q + a, r + b))
            if j is not None and dist[j] == 99: dist[j] = d; nxt.append(j)
    frontier = nxt
keep = np.where(dist <= 5)[0]
# ---- elevation sampling (37 points per hex)
E = np.load(RAW / "dem/mosaic.npz"); elev = E["elev"]; Z = int(E["z"]); X0 = int(E["x0"]); Y0 = int(E["y0"])
offs = [(0, 0)]
for ring in (1, 2, 3):
    for k in range(6 * ring):
        a = 2 * math.pi * k / (6 * ring); rr = R * 0.8 * ring / 3
        offs.append((rr * math.cos(a), rr * math.sin(a)))
offs = np.array(offs)
tr = Transformer.from_crs(5179, 4326, always_xy=True)
cx = np.array([center(*cells[i])[0] for i in keep]); cy = np.array([center(*cells[i])[1] for i in keep])
PX = (cx[:, None] + offs[None, :, 0]).ravel(); PY = (cy[:, None] + offs[None, :, 1]).ravel()
lon, lat = tr.transform(PX, PY)
n = 2 ** Z * 256
px = ((np.array(lon) + 180) / 360 * n - X0 * 256).astype(int)
latr = np.radians(lat)
py = ((1 - np.log(np.tan(latr) + 1 / np.cos(latr)) / math.pi) / 2 * n - Y0 * 256).astype(int)
px = np.clip(px, 0, elev.shape[1] - 1); py = np.clip(py, 0, elev.shape[0] - 1)
ev = elev[py, px].reshape(len(keep), len(offs))
clon, clat = tr.transform(cx, cy)
hexes = []
for k, i in enumerate(keep):
    q, r = cells[i]; e = ev[k]; el = e[e > 0] if (e > 0).sum() >= 5 else np.maximum(e, 0)
    ua = uarea.get(int(i), {})
    hexes.append(dict(q=q, r=r, lon=round(float(clon[k]), 4), lat=round(float(clat[k]), 4),
        land=bool(is_land[i]), landfrac=round(float(landfrac[i]), 3), dist=int(dist[i]), pop=round(float(pop[i])),
        units={c: round(a / 1e6, 3) for c, a in sorted(ua.items(), key=lambda t: -t[1])},
        elev_mean=round(float(el.mean()), 1), elev_max=round(float(el.max()), 1),
        relief=round(float(np.percentile(el, 90) - np.percentile(el, 10)), 1), depth=round(float(min(e.mean(), 0)), 1)))
pickle.dump(dict(R=R, hexes=hexes), open(RAW / "hexes.pkl", "wb"))
L = [h for h in hexes if h["land"]]
print("cells", N, "kept", len(hexes), "land", len(L), "pop on land", sum(h["pop"] for h in L), "pop total", int(pop.sum()))
print("elev pct", np.percentile([h["elev_mean"] for h in L], [10, 50, 90, 99]), "relief pct", np.percentile([h["relief"] for h in L], [10, 50, 90]))
