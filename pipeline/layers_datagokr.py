"""Turn the data.go.kr datasets (fetch_datagokr2.py) into unit columns and station point layers.
build(UNITS, POP) -> (cols {name: {unit_code: value}}, srcs {name: text}, points {name: [(lon, lat, value)]}, pois {name: [(lon, lat)]})
idw(points, lon, lat) interpolates a point layer (used for per-hex climate / PM2.5 lenses)."""
import json, math, statistics, collections, pickle
import numpy as np
from shapely import STRtree, points as shp_points
from pyproj import Transformer
from common import RAW

D = RAW / "datagokr"
_to = Transformer.from_crs(4326, 5179, always_xy=True)

def _load(name):
    p = D / f"{name}.json"
    return json.load(open(p, encoding="utf-8")) if p.exists() else None

def _f(x):
    try: return float(str(x).replace(",", "").strip())
    except (TypeError, ValueError): return None

class Locator:
    """point (lon, lat) -> unit code by point-in-polygon on the 2026 admin boundaries (nearest unit if offshore)."""
    def __init__(self):
        us = pickle.load(open(RAW / "units.pkl", "rb"))["units"]
        self.codes = [u["code"] for u in us]; self.geoms = [u["geom"] for u in us]; self.tree = STRtree(self.geoms)
    def codes_of(self, lonlat):
        ok = [(i, lo, la) for i, (lo, la) in enumerate(lonlat) if lo and la and 124 < lo < 132 and 33 < la < 39]
        out = [None] * len(lonlat)
        if not ok: return out
        x, y = _to.transform([o[1] for o in ok], [o[2] for o in ok])
        pts = shp_points(np.column_stack([x, y]))
        hit = dict(zip(*self.tree.query(pts, predicate="within")))
        miss = [k for k in range(len(ok)) if k not in hit]
        if miss:
            near = self.tree.query_nearest(pts[miss], max_distance=5000)
            for a, b in zip(*near): hit.setdefault(miss[a], b)
        for k, (i, _, _) in enumerate(ok):
            if k in hit: out[i] = self.codes[hit[k]]
        return out

def count_by_unit(loc, rows, lonk, latk, weight=None):
    codes = loc.codes_of([(_f(r.get(lonk)), _f(r.get(latk))) for r in rows])
    c = collections.defaultdict(float); n_ok = 0
    for r, code in zip(rows, codes):
        if code: c[code] += (weight(r) if weight else 1) or 0; n_ok += 1
    return c, n_ok

SIDO_FULL = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "전남광주", "대전광역시": "대전",
             "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원특별자치도": "강원", "강원도": "강원", "충청북도": "충북",
             "충청남도": "충남", "전북특별자치도": "전북", "전라북도": "전북", "전라남도": "전남광주", "전남광주통합특별시": "전남광주",
             "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주", "광주": "전남광주", "전남": "전남광주"}
def _sido_short(addr):
    t = (addr or "").split()[0] if addr else ""
    return SIDO_FULL.get(t, t[:2])

# ASOS station names -> location. Most names are a 시군 name; these need explicit coordinates (approximate station sites).
ASOS_XY = {"서울": (126.966, 37.571), "부산": (129.032, 35.105), "대구": (128.619, 35.885), "인천": (126.625, 37.478),
           "광주": (126.892, 35.173), "대전": (127.372, 36.372), "울산": (129.335, 35.582), "세종": (127.244, 36.485),
           "백령도": (124.630, 37.966), "울릉도": (130.899, 37.481), "흑산도": (125.451, 34.687), "제주": (126.530, 33.514),
           "고산": (126.163, 33.294), "성산": (126.880, 33.387), "서귀포": (126.565, 33.246), "대관령": (128.718, 37.677),
           "추풍령": (127.995, 36.220), "북강릉": (128.855, 37.805), "북춘천": (127.754, 37.947), "북창원": (128.673, 35.226),
           "북부산": (128.995, 35.230), "서청주": (127.441, 36.639), "강화": (126.446, 37.707), "동해": (129.124, 37.507), "속초": (128.565, 38.251)}

def asos_locate(name, units):
    if name in ASOS_XY: return ASOS_XY[name]
    base = name[:-1] if name.endswith(("군", "시")) and len(name) > 2 else name
    for cand in (name, base + "시", base + "군", base):
        hit = [u for u in units if u["name"] == cand or (u.get("city") or "") == cand]
        if hit: return (sum(u["lon"] for u in hit) / len(hit), sum(u["lat"] for u in hit) / len(hit))
    return None

def build(UNITS, POP):
    cols, srcs, pts, pois = {}, {}, {}, {}
    def poi(k, rows, lo, la): pois[k] = [(x, y) for x, y in ((_f(r.get(lo)), _f(r.get(la))) for r in rows) if x and y and 124 < x < 132 and 33 < y < 39]
    loc = Locator()
    def put(k, v, s): cols[k] = dict(v); srcs[k] = s
    # --- standard datasets
    t = _load("std_trrsrt")
    if t:
        c, n = count_by_unit(loc, t, "longitude", "latitude"); put("resort_n", c, f"전국관광지정보표준데이터 (data.go.kr, 지정 관광지·관광단지 {n}곳, 좌표를 시군구 경계에 매칭)")
    m = _load("std_museum")
    if m:
        c, n = count_by_unit(loc, m, "longitude", "latitude"); put("museum_n", c, f"전국박물관미술관정보표준데이터 (data.go.kr, {n}곳)"); poi("museum_n", m, "longitude", "latitude")
    f = _load("std_fstvl")
    if f:
        f26 = [r for r in f if (r.get("fstvlStartDate") or "")[:4] in ("2026",)] or f
        c, n = count_by_unit(loc, f26, "longitude", "latitude"); put("festival_n", c, f"전국문화축제표준데이터 (data.go.kr, 2026년 개최 축제 {n}건)"); poi("festival_n", f26, "longitude", "latitude")
    p = _load("std_park")
    if p:
        c, n = count_by_unit(loc, p, "longitude", "latitude", weight=lambda r: _f(r.get("parkAr")))
        put("park_pc", {k: v / POP[k] for k, v in c.items() if POP.get(k)}, f"전국도시공원정보표준데이터 (data.go.kr, 도시공원 {n}곳 면적 합 ÷ 주민등록인구, ㎡/인)")
        put("park_n", count_by_unit(loc, p, "longitude", "latitude")[0], f"전국도시공원정보표준데이터 (data.go.kr, 도시공원 {n}곳 개수)")
    # --- KorService2
    KT = {"12": ("tour_n", "관광지"), "14": ("cultsite_n", "문화시설"), "28": ("leisure_n", "레포츠"), "32": ("lodging_n", "숙박"), "39": ("food_n", "음식점")}
    for t_, (k, nm) in KT.items():
        rows = _load(f"kor_{t_}")
        if rows:
            c, n = count_by_unit(loc, rows, "mapx", "mapy")
            put(k, c, f"한국관광공사 국문관광정보 KorService2 지역기반목록 ({nm} {n}곳, data.go.kr)"); poi(k, rows, "mapx", "mapy")
    # --- apartment trades
    a = _load("apt_trades")
    if a:
        by = collections.defaultdict(list)
        for r in a:
            if (r.get("cdealType") or "").strip() == "O": continue  # 해제(취소)된 거래 제외
            amt, ar = _f(r["dealAmount"]), _f(r["excluUseAr"])
            if amt and ar and ar > 10: by[r["sggCd"]].append(amt / ar * 3.3058)
        months = sorted({r["dealYear"] + r["dealMonth"].zfill(2) for r in a})
        src = f"국토교통부 아파트 매매 실거래가 {months[0][:4]}.{months[0][4:]}~{months[-1][:4]}.{months[-1][4:]} (data.go.kr), 해제거래 제외, 전용면적 기준"
        put("apt_pyeong", {k: statistics.median(v) for k, v in by.items() if len(v) >= 5}, src + ", 평(3.3㎡)당 중위가격(만원), 거래 5건 이상")
        put("apt_n", {k: len(v) for k, v in by.items()}, src + ", 거래 건수")
    # --- AirKorea stations (coordinates) x realtime PM2.5
    st, air = _load("airkorea_stations"), _load("airkorea")
    if st and air:
        names = collections.Counter(s["stationName"] for s in st)
        xy = {}
        for s in st:
            lat, lon = _f(s.get("dmX")), _f(s.get("dmY"))
            if lat and lon: xy[(s["stationName"], _sido_short(s.get("addr")))] = (lon, lat); xy.setdefault((s["stationName"], None), (lon, lat))
        layer = []
        for r in air:
            v = _f(r.get("pm25Value"))
            if v is None: continue
            p_ = xy.get((r["stationName"], r["sidoName"])) or (xy.get((r["stationName"], None)) if names[r["stationName"]] == 1 else None)
            if p_: layer.append((p_[0], p_[1], v))
        pts["pm25"] = layer
        srcs["pm25"] = (f"에어코리아 실시간 PM2.5 ({air[0]['dataTime']}), data.go.kr 한국환경공단 대기오염정보 + 측정소정보 API; "
                        f"측정소 {len(layer)}곳 실제 좌표에서 역거리가중(IDW) 보간")
    # --- ASOS 2025 climate
    w = _load("asos_2025")
    if w:
        L = collections.defaultdict(list); used = []
        for sid, s in w.items():
            p_ = asos_locate(s["name"], UNITS)
            days = s["days"]
            if not p_ or len(days) < 300: print("asos skipped", s["name"], len(days)); continue
            ta = [_f(d["avgTa"]) for d in days]; ta = [x for x in ta if x is not None]
            rn = sum(_f(d["sumRn"]) or 0 for d in days)
            mx = [_f(d["maxTa"]) for d in days]; mn = [_f(d["minTa"]) for d in days]
            ss = sum(_f(d["sumSsHr"]) or 0 for d in days)
            L["clim_temp"].append((*p_, sum(ta) / len(ta)))
            L["clim_rain"].append((*p_, rn))
            L["clim_hot"].append((*p_, sum(1 for x in mx if x is not None and x >= 33)))
            L["clim_frost"].append((*p_, sum(1 for x in mn if x is not None and x < 0)))
            if ss > 500: L["clim_sun"].append((*p_, ss))
            used.append(s["name"])
        pts.update(L)
        base = f"기상청 종관기상관측(ASOS) 2025년 일자료 (data.go.kr), 관측소 {len(used)}곳에서 역거리가중(IDW) 보간"
        srcs.update(clim_temp=base + ", 연평균기온(고도 보정 6.5℃/km)", clim_rain=base + ", 연강수량 합계(mm)",
                    clim_hot=base + ", 폭염일수(일 최고기온 33℃ 이상)", clim_frost=base + ", 결빙일수(일 최저기온 0℃ 미만)",
                    clim_sun=base + ", 연 일조시간 합계(h)")
    return cols, srcs, pts, pois

def idw(layer, lon, lat, k=6, power=2.0):
    """inverse-distance weighting over the k nearest stations; returns (value, nearest-station index list, weights)."""
    P = np.asarray(layer, dtype=float)
    dx =(P[:, 0] - lon) * 111.32 * math.cos(math.radians(lat)); dy = (P[:, 1] - lat) * 110.57
    d = np.hypot(dx, dy); o = np.argsort(d)[:k]
    if d[o[0]] < 0.5: return float(P[o[0], 2]), o[:1], np.array([1.0])
    wts = 1 / d[o] ** power; wts /= wts.sum()
    return float((P[o, 2] * wts).sum()), o, wts
