"""Assemble the game world: unit indicators, hex terrain/yields/lenses, cities, districts, wonders, resources.
Writes web/data/*.json."""
import json, pickle, math, collections, numpy as np
from common import RAW, ROOT
from regions import UNITS, resolve, fill, IDX, CITIES
from hexmath import hex_of_lonlat, NB, center, R
import wonders as W

OUTD = ROOT / "web" / "data"; OUTD.mkdir(parents=True, exist_ok=True)
K = lambda k: json.load(open(RAW / "kosis" / f"{k}.json", encoding="utf-8"))
UC = [u["code"] for u in UNITS]; UBY = {u["code"]: u for u in UNITS}
POP = json.load(open(RAW / "unit_pop.json"))
SRC = {}  # column -> source description

def pick(rows, **eq):
    return [r for r in rows if all((r.get(k) == v) if not callable(v) else v(r.get(k)) for k, v in eq.items())]
def col(rows, kind, nk="C1_NM", sk=None, zero_missing=False):
    v = fill(resolve(rows, name_key=nk, sido_key=sk), kind, POP)
    if zero_missing:
        for c in UC: v.setdefault(c, 0.0)
    return v
def has(s): return lambda x: x is not None and s in x

U = {c: {} for c in UC}  # unit -> column -> value
def put(name, vals, src):
    SRC[name] = src
    for c, v in vals.items():
        if c in U and v is not None and not (isinstance(v, float) and math.isnan(v)): U[c][name] = v

# ---------------- unit indicators ----------------
put("pop", POP, "행정안전부 주민등록인구 2026.10 (KOSIS DT_1B040A3)")
put("area", {u["code"]: u["area_km2"] for u in UNITS}, "행정동 경계(vuski/admdongkor ver20261001) 면적 합")
g = col(pick(K("grdp"), ITM_NM="당해년가격"), "count")
sj = K("grdp_sejong")[0]; g["36110"] = float(sj["DT"])
put("grdp", g, "국가데이터처 시군구 GRDP 2023, 당해년가격 백만원 (KOSIS DT_1C65_03E; 세종은 DT_1C91)")
put("age_mean", col(K("age_mean"), "rate"), "인구총조사 2025 평균연령 (KOSIS INH_1IN1503_02)")
put("aged", col(pick(K("aged_ratio"), ITM_NM=has("고령인구비율")), "rate"), "고령인구비율 2025, 65세+ ÷ 전체 (KOSIS DT_1YL20631)")
put("youth", col(K("youth_ratio"), "rate"), "청년인구비율 2025, 19~39세 (KOSIS DT_1YL20643)")
put("tfr", col(K("tfr"), "rate"), "합계출산율 2025 (KOSIS INH_1B81A17)")
fr = K("foreign_res")
fsum = col(pick(fr, C2="15110AA000"), "count"); ftot = col(pick(fr, C2="15110AA0AA"), "count")
put("foreign", {c: 100 * fsum[c] / ftot[c] for c in fsum if ftot.get(c)}, "외국인주민 비율 2024 = 외국인주민 ÷ 총인구 (행정안전부 지방자치단체외국인주민현황, KOSIS TX_11025_A001_A)")
put("foreign_n", fsum, "외국인주민 수 2024 (KOSIS TX_11025_A001_A)")
put("single_hh", col(pick(K("single_hh"), ITM_NM=has("1인가구비율")), "rate"), "1인가구비율 2025 (KOSIS DT_1YL21161)")
put("fin_indep", col(pick(K("fin_indep"), ITM_NM=has("개편후")), "rate"), "재정자립도 2026, 세입과목개편후 (KOSIS DT_1YL20921)")
emp = col(K("employ_rate"), "rate"); emp["36110"] = float(K("employ_sejong")[0]["DT"])
put("employ", emp, "고용률 2026 상반기, 지역별고용조사 (KOSIS INH_1ES3A02S_03; 세종은 시도 고용률)")
put("unemp", col(K("unemp_rate"), "rate"), "실업률 2026 상반기, 지역별고용조사 (KOSIS INH_1ES3A01S)")
put("doctors", col(pick(K("doctors"), ITM_NM=has("천명당")), "rate"), "인구 천명당 의료기관 종사 의사수 2025 (KOSIS DT_1YL20981)")
put("beds", col(pick(K("beds"), ITM_NM=has("천명당")), "rate"), "인구 천명당 병상수 2025 (KOSIS DT_1YL20971)")
put("univ_n", col(pick(K("univ_n"), ITM_NM=has("대학교 수")), "count", zero_missing=True), "대학교 수 2026 (KOSIS DT_1YL21181)")
put("univ_students", col(pick(K("univ_students"), ITM_NM=has("재학생수")), "count", zero_missing=True), "대학교 재학생수 2026 (KOSIS DT_1YL8801)")
put("culture_fac", col(pick(K("culture_fac"), ITM_NM=has("문화기반시설수＜br＞(A)")), "count"), "문화기반시설수 2024 (KOSIS DT_1YL20931)")
put("cars", col(pick(K("cars_pc"), ITM_NM=has("1인당")), "rate"), "1인당 자동차등록대수 2025 (KOSIS DT_1YL20731)")
put("home_own", col(pick(K("home_own"), ITM_NM="주택소유가구비율"), "rate"), "일반가구 주택소유율 2024 (KOSIS DT_1YL202111)")
put("old_house", col(pick(K("old_house"), ITM_NM=has("노후주택비율")), "rate"), "30년 이상 노후주택 비율 2025 (KOSIS DT_1YL202004)")
put("vacant", col(pick(K("vacant"), ITM_NM=has("빈집)비율")), "rate"), "빈집 비율 2025 (KOSIS DT_1YL202005)")
fh = K("farm_hh")
for it, nm in [("T00", "farm_hh"), ("T01", "farm_rice"), ("T05", "farm_veg"), ("T07", "farm_fruit"), ("T11", "farm_live")]:
    put(nm, col(pick(fh, ITM_ID=it), "count", zero_missing=True), f"농가수 2024 ({it}) 농림어업조사 (KOSIS INH_1EA1045)")
put("farm_pop", col(K("farm_pop"), "count", zero_missing=True), "농가인구 2024 농림어업조사 (KOSIS INH_1EA1011_01)")
put("stress", col(K("stress"), "rate"), "스트레스 인지율 2025 지역사회건강조사 (KOSIS DT_1YL21041E)")
put("selfhealth", col(K("selfhealth"), "rate"), "주관적 건강수준 인지율 2025 지역사회건강조사 (KOSIS DT_1YL21011E)")
put("smoking", col(K("smoking"), "rate"), "흡연율 2025 지역사회건강조사 (KOSIS DT_1YL21001E)")
put("suicide", col(pick(K("suicide"), C1="0"), "rate", nk="C2_NM"), "인구십만명당 자살률 2025 (KOSIS DT_1YL21121E)")
put("fire", col(pick(K("fire"), ITM_NM=has("만명당")), "rate"), "주민 만명당 화재발생건수 2025 (KOSIS DT_1YL21081)")
# land use (cadastral) in m2
lu = K("landuse"); LUC = {}
for r in lu: LUC.setdefault(r["C3_NM"], []).append(r)
LU = {nm: col(rows, "count", nk="C2_NM", sk="C1_NM") for nm, rows in LUC.items()}
SRC["landuse"] = "국토교통부 지적통계 2025 지목별 면적 (KOSIS DT_MLTM_2300)"
# education 25+
ed = K("edu25"); ages_ok = lambda a: a != "086"
def edsum(items):
    rows = [r for r in ed if r["ITM_ID"] in items and ages_ok(r["C3"])]
    by = collections.defaultdict(float); order = []
    agg = {}
    for r in rows:
        key = (r["C1"], r["C1_NM"])
        if key not in agg: agg[key] = 0.0; order.append(key)
        try: agg[key] += float(r["DT"])
        except ValueError: pass
    return col([dict(C1=k[0], C1_NM=k[1], DT=agg[k]) for k in order], "count")
deg = edsum({"T61", "T63", "T71", "T73", "T81", "T83"}); adults = edsum({"T10"})
put("degree", {c: 100 * deg[c] / adults[c] for c in deg if adults.get(c)}, "25세 이상 내국인 중 4년제 대학교 이상 졸업·수료 비율, 인구총조사 2025 (KOSIS DT_1PM2501)")
# religion
rl = K("religion2025")
REL = {"T10": "rel_total", "T20": "rel_yes", "T21": "rel_buddhist", "T22": "rel_protestant", "T23": "rel_catholic", "T24": "rel_won", "T40": "rel_none"}
for it, nm in REL.items(): put(nm, col(pick(rl, ITM_ID=it), "count"), "종교별 인구(내국인) 인구총조사 2025 (KOSIS DT_1PM2508)")
for c in UC:
    t = U[c].get("rel_total")
    if t:
        U[c]["faith"] = 100 * U[c].get("rel_yes", 0) / t
        trad = {"불교": U[c].get("rel_buddhist", 0), "개신교": U[c].get("rel_protestant", 0), "천주교": U[c].get("rel_catholic", 0), "원불교": U[c].get("rel_won", 0)}
        U[c]["rel_top"] = max(trad, key=trad.get)
SRC["faith"] = "종교인구 비율 = 종교있음 ÷ 전체, 인구총조사 2025 (KOSIS DT_1PM2508)"
# wage income
wt = K("wage_tax")
n_ = col(pick(wt, ITM_NM="인원"), "count"); m_ = col(pick(wt, ITM_NM="금액"), "count")
put("wage", {c: m_[c] / n_[c] * 100 for c in m_ if n_.get(c)}, "근로소득자 1인당 총급여(만원) 2023, 주소지 기준 연말정산 (국세청 국세통계, KOSIS DT_133001N_4215)")
# industries (employees, 2024 사업체노동실태현황)
IND = {}
for key in ("ind_city", "ind_do"):
    rows = K(key); byc = collections.defaultdict(list)
    for r in rows: byc[r["C2"].replace("INDUSTRY_11S", "")].append(r)
    for code, rs in byc.items():
        v = col(rs, "count")
        for c, x in v.items(): IND.setdefault(code, {})[c] = x
INDN = {r["C2"].replace("INDUSTRY_11S", ""): r["C2_NM"] for r in K("ind_city")}
for code in IND:
    for c in UC: IND[code].setdefault(c, 0.0)
put("workers", IND["0"], "사업체 종사자수 2024, 사업장 소재지 기준 (고용노동부 사업체노동실태현황, KOSIS DT_118N_SAUPM75/78)")
SRC["industry"] = SRC["workers"]
# occupations
oc = K("occupation"); OCC = {"05": "occ_prof", "30": "occ_office", "35": "occ_service", "60": "occ_farm", "65": "occ_craft", "90": "occ_labor", "00": "occ_total"}
for code, nm in OCC.items(): put(nm, col(pick(oc, C2=code), "count"), "직업별 취업자(천명) 2026 상반기, 지역별고용조사 거주지 기준 (KOSIS DT_1ES3A31S)")
# --- data.go.kr realtime
air = json.load(open(RAW / "datagokr/airkorea.json", encoding="utf-8"))
dongs = pickle.load(open(RAW / "units.pkl", "rb"))["dongs"]
SIDO_SHORT = {"서울": "11", "부산": "26", "대구": "27", "인천": "28", "광주": "12", "전남": "12", "대전": "30", "울산": "31", "세종": "36", "경기": "41", "강원": "51", "충북": "43", "충남": "44", "전북": "52", "경북": "47", "경남": "48", "제주": "50"}
pm = collections.defaultdict(list); air_match = 0
for s in air:
    sd = SIDO_SHORT.get(s["sidoName"]); nm = s["stationName"]
    try: v = float(s["pm25Value"])
    except (TypeError, ValueError): continue
    cands = [u["code"] for u in UNITS if u["sido"] == sd and (u["name"] == nm or u["name"].startswith(nm) or (u["gu"] or "") == nm)]
    if not cands:
        cands = list({d["sgg"] for d in dongs if d["sgg"][:2] == sd and d["name"].startswith(nm)})
    if len(cands) >= 1:
        air_match += 1
        for c in cands[:1]: pm[c].append(v)
pmv = {c: sum(v) / len(v) for c, v in pm.items()}
# fill gaps from nearest unit with a station
def nearest(c, vals):
    u = UBY[c]; best = min(vals, key=lambda k: (UBY[k]["lat"] - u["lat"]) ** 2 + ((UBY[k]["lon"] - u["lon"]) * 0.8) ** 2)
    return vals[best]
for c in UC:
    if c not in pmv and pmv: U[c]["pm25"] = nearest(c, pmv)
    elif c in pmv: U[c]["pm25"] = pmv[c]
SRC["pm25"] = f"에어코리아 실시간 PM2.5 ({air[0]['dataTime']}), data.go.kr 한국환경공단 대기오염정보 API, 측정소 {air_match}/{len(air)}곳을 시군구에 매칭(측정소 없는 곳은 가장 가까운 시군구 값)"
kma = json.load(open(RAW / "datagokr/kma_nowcast.json", encoding="utf-8"))
for c, v in kma["data"].items():
    if c in U and "T1H" in v: U[c]["temp"] = float(v["T1H"])
SRC["temp"] = f"기상청 초단기실황 기온 (기준 {kma['base'][:8]} {kma['base'][8:]}), data.go.kr 기상청 단기예보 API, 시군구 대표점 격자"
# --- data.go.kr datasets (관광·문화·공원·아파트 실거래·측정소 좌표·ASOS 기후) — see layers_datagokr.py
import layers_datagokr as LD
DG_COLS, DG_SRC, DG_PTS, DG_POI = LD.build(UNITS, POP)
for k, v in DG_COLS.items():
    put(k, v, DG_SRC[k])
    if k.endswith("_n"):
        for c in UC: U[c].setdefault(k, 0)
for k in DG_PTS: SRC[k] = DG_SRC[k]
# fill gaps in rate indicators with the population-weighted mean of the same 시도
RATE_KEYS = ["age_mean", "aged", "youth", "tfr", "foreign", "single_hh", "fin_indep", "employ", "unemp", "doctors", "beds", "cars", "home_own", "old_house", "vacant",
             "stress", "selfhealth", "smoking", "suicide", "fire", "degree", "faith", "wage", "pm25", "temp"]
FILLED = collections.defaultdict(list)
for k in RATE_KEYS:
    for c in UC:
        if U[c].get(k) is None:
            sd = UBY[c]["sido"]; num = den = 0.0
            for c2 in UC:
                if UBY[c2]["sido"] == sd and U[c2].get(k) is not None: num += U[c2][k] * POP[c2]; den += POP[c2]
            if den: U[c][k] = num / den; FILLED[k].append(UBY[c]["name"])
print("sido-filled", dict(FILLED))
# derived
for c in UC:
    u = U[c]; u["density"] = u["pop"] / max(u["area"], 0.01)
    if u.get("grdp"): u["grdp_pc"] = u["grdp"] / u["pop"] * 100  # 만원/인
    w = IND["0"].get(c, 0)
    u["prod"] = IND["B"][c] + IND["C"][c] + IND["F"][c]
    u["sci"] = IND["J"][c] + IND["M"][c]
    u["cult"] = IND["R"][c]
    u["faith_n"] = u.get("rel_yes", 0)
    u["food"] = u.get("farm_pop", 0)
    if u.get("occ_total"): u["prof_share"] = 100 * u.get("occ_prof", 0) / u["occ_total"]

# ---------------- hexes ----------------
H = pickle.load(open(RAW / "hexes.pkl", "rb"))["hexes"]
idx = {(h["q"], h["r"]): i for i, h in enumerate(H)}
land = [i for i, h in enumerate(H) if h["land"]]
# rescale hex population so each unit sums to its official population
upop_hex = collections.defaultdict(float)
for i in land:
    h = H[i]; ta = sum(h["units"].values()) or 1
    h["upop"] = {c: h["pop"] * a / ta for c, a in h["units"].items()}  # approx split of hex pop by area
    for c, p in h["upop"].items(): upop_hex[c] += p
for i in land:
    h = H[i]
    h["upop"] = {c: p * POP[c] / upop_hex[c] if upop_hex[c] else 0 for c, p in h["upop"].items()}
    h["pop"] = sum(h["upop"].values())
# units' hex pieces (only land hexes)
pieces = collections.defaultdict(list)  # unit -> [(hexidx, area_km2)]
for i in land:
    for c, a in H[i]["units"].items(): pieces[c].append((i, a))
# units without any land hex (tiny islands) -> attach to the nearest land hex
for c in UC:
    if not pieces[c]:
        u = UBY[c]; q, r = hex_of_lonlat(u["lon"], u["lat"]); j = idx.get((q, r))
        if j is not None:
            H[j]["land"] = True; land.append(j); H[j]["units"][c] = u["area_km2"]; H[j]["upop"] = {c: POP[c]}; H[j]["pop"] = POP[c]
            pieces[c].append((j, u["area_km2"]))
land = sorted(set(land))
# land cover allocation (dasymetric): urban by density, forest by ruggedness, paddy by flat lowland
CAT = {"urban": ["대", "공장용지", "학교용지", "주차장", "주유소용지", "창고용지", "도로", "철도용지", "체육용지", "유원지", "종교용지", "사적지", "공원", "수도용지"],
       "forest": ["임야"], "paddy": ["답"], "field": ["전", "과수원", "목장용지"],
       "water": ["하천", "구거", "유지", "제방", "양어장", "염전"], "other": ["광천지", "묘지", "잡종지"]}
cover = {i: collections.defaultdict(float) for i in land}  # km2 per category
for c in UC:
    tot = LU.get("계", {}).get(c) or 1
    share = {k: sum(LU.get(n, {}).get(c, 0) for n in names) / tot for k, names in CAT.items()}
    ps = pieces[c]; A = sum(a for _, a in ps) or 1
    cap = {i: a for i, a in ps}
    def take(cat, score, alpha=0.9):
        need = share[cat] * A
        for i in sorted(cap, key=score, reverse=True):
            if need <= 0: break
            a0 = dict(ps)[i]; avail = min(cap[i], a0 * alpha - (a0 - cap[i]) * 0) if cap[i] > 0 else 0
            t = min(avail, need)
            if t <= 0: continue
            cover[i][cat] += t; cap[i] -= t; need -= t
    dens = lambda i: H[i]["pop"] / max(H[i]["landfrac"] * 23.38, 0.3)
    take("urban", dens, 0.95)
    take("forest", lambda i: H[i]["relief"] + 0.6 * H[i]["elev_mean"], 0.97)
    take("paddy", lambda i: -(H[i]["relief"] + 0.5 * H[i]["elev_mean"]), 0.9)
    rest = {k: share[k] for k in ("field", "water", "other")}; rs = sum(rest.values()) or 1
    for i in cap:
        for k, s in rest.items(): cover[i][k] += cap[i] * s / rs
for i in land:
    h = H[i]; tot = sum(cover[i].values()) or 1
    h["cov"] = {k: cover[i][k] / tot for k in ("urban", "forest", "paddy", "field", "water", "other")}

# terrain classification
def terrain(h):
    if not h["land"]:
        return ("coast" if h["dist"] <= 1 else "ocean"), None
    cv = h["cov"]; em, rl, mx = h["elev_mean"], h["relief"], h["elev_max"]
    dens = h["pop"] / max(h["landfrac"] * 23.38, 0.3)
    if em >= 650 or (rl >= 500 and em >= 420) or mx >= 1350:
        base = "snow" if mx >= 1500 else "mountain"
    elif rl >= 170 or em >= 230:
        base = "hills"
    else:
        base = "grassland" if cv["paddy"] >= cv["field"] else "plains"
    feat = None
    if cv["urban"] >= 0.3 or dens >= 2500: feat = "urban"
    elif base in ("hills", "mountain", "snow") and cv["forest"] >= 0.45: feat = "forest"
    elif base in ("grassland", "plains") and cv["forest"] >= 0.6: feat = "forest"
    elif h["landfrac"] < 0.65 and em < 15 and h["lon"] < 127.6: feat = "tidalflat"
    elif cv["water"] >= 0.12 and em < 80: feat = "floodplain"
    elif cv["paddy"] >= 0.3: feat = "paddy"
    elif cv["field"] >= 0.3: feat = "farm"
    return base, feat
for h in H:
    h["terrain"], h["feature"] = terrain(h)

# yields: allocate unit totals to hexes
def alloc(weight):
    out = np.zeros(len(H))
    return out
Y = {k: np.zeros(len(H)) for k in ("food", "prod", "gold", "sci", "cult", "faith")}
for c in UC:
    u = U[c]; ps = pieces[c]
    if not ps: continue
    popw = np.array([H[i]["upop"].get(c, 0) for i, _ in ps]); popw = popw / (popw.sum() or 1)
    urb = np.array([cover[i]["urban"] * a / max(sum(H[i]["units"].values()), 1e-9) for i, a in ps]); urb = urb / (urb.sum() or 1)
    farm = np.array([(cover[i]["paddy"] + cover[i]["field"]) * a / max(sum(H[i]["units"].values()), 1e-9) for i, a in ps]); farm = farm / (farm.sum() or 1)
    work = 0.5 * popw + 0.5 * urb
    for k, w, val in [("food", farm, u.get("food", 0)), ("prod", work, u["prod"]), ("gold", work, u.get("grdp", 0)),
                      ("sci", work, u["sci"]), ("cult", work, u["cult"]), ("faith", popw, u.get("faith_n", 0))]:
        for (i, _), x in zip(ps, w): Y[k][i] += val * x

# ---------------- cities ----------------
METRO = {"11": "서울", "26": "부산", "27": "대구", "28": "인천", "30": "대전", "31": "울산", "36": "세종"}
def city_key(u):
    if u["sido"] in METRO: return ("M", u["sido"])
    if u["sido"] == "12" and u["code"][2] in "23": return ("M", "광주")
    if u["city"]: return ("C", u["sido"], u["city"])
    return ("U", u["code"])
def city_name(k):
    if k[0] == "M": return METRO.get(k[1], k[1])
    if k[0] == "C": return k[2]
    return UBY[k[1]]["name"]
SIDONM = {u["sido"]: u["sidonm"] for u in UNITS}
groups = collections.OrderedDict()
for u in UNITS: groups.setdefault(city_key(u), []).append(u["code"])
for i in land:
    h = H[i]; h["unit"] = max(h["units"], key=h["units"].get)
CIDX = {k: n for n, k in enumerate(groups)}
for i in land: H[i]["city"] = CIDX[city_key(UBY[H[i]["unit"]])]
NAT = {k: sum(U[c].get(k, 0) or 0 for c in UC) for k in ("pop", "grdp", "prod", "sci", "cult", "food", "faith_n", "workers")}
NATIND = {k: sum(IND[k].values()) for k in IND}
MFG_NICK = {"C10": ("식품 공장", "🥫"), "C11": ("음료 공장", "🍶"), "C13": ("섬유 단지", "🧵"), "C14": ("의류 단지", "👕"), "C19": ("정유 단지", "🛢️"),
            "C20": ("석유화학 단지", "⚗️"), "C21": ("바이오 단지", "💊"), "C22": ("고무·플라스틱 단지", "🧪"), "C23": ("시멘트·요업", "🧱"), "C24": ("제철소", "🔥"),
            "C25": ("금속가공 단지", "🔩"), "C26": ("반도체 밸리", "💾"), "C27": ("정밀기기 단지", "🔬"), "C28": ("전기장비·배터리", "🔋"), "C29": ("기계 단지", "⚙️"),
            "C30": ("모터 시티", "🚗"), "C31": ("조선소", "🚢"), "C32": ("가구 단지", "🪑"), "C17": ("제지 공장", "📜"), "C16": ("목재 공장", "🪵"),
            "C12": ("담배 공장", "🚬"), "C15": ("신발·가죽 단지", "👟"), "C18": ("인쇄·출판 단지", "📰"), "C33": ("생활용품 공방", "🧸"), "C34": ("산업기계 정비창", "🔧")}
cities = []
for k, codes in groups.items():
    terr = [i for i in land if H[i]["city"] == CIDX[k]]
    if not terr: continue
    ctr = max(terr, key=lambda i: H[i]["pop"])
    tot = lambda key: sum(U[c].get(key, 0) or 0 for c in codes)
    pop = tot("pop"); ind = {code: sum(IND[code][c] for c in codes) for code in IND}
    W0 = ind["0"] or 1
    lq = {code: (ind[code] / W0) / (NATIND[code] / NATIND["0"]) if NATIND[code] else 0 for code in IND if code != "0"}
    dist = []
    mfg = sorted([c for c in lq if c.startswith("C") and len(c) == 3 and ind[c] >= 1500 and lq[c] >= 2.0], key=lambda c: -ind[c] * lq[c])
    for c in mfg[:3]:
        nick, icon = MFG_NICK.get(c, (INDN[c], "🏭"))
        dist.append(dict(type="industrial", name=nick, icon=icon, why=f"{INDN[c]} 종사자 {ind[c]:,.0f}명, 전국 대비 특화도(LQ) {lq[c]:.1f}배"))
    if not mfg and lq.get("C", 0) >= 1.3 and ind["C"] >= 5000:
        dist.append(dict(type="industrial", name="산업지구", icon="🏭", why=f"제조업 종사자 {ind['C']:,.0f}명, LQ {lq['C']:.1f}"))
    sci_lq = ((ind["J"] + ind["M"]) / W0) / ((NATIND["J"] + NATIND["M"]) / NATIND["0"])
    if sci_lq >= 1.3 and ind["J"] + ind["M"] >= 3000:
        dist.append(dict(type="campus", name="캠퍼스(IT·연구)", icon="🔬", why=f"정보통신·전문과학기술 종사자 {ind['J']+ind['M']:,.0f}명, LQ {sci_lq:.1f}"))
    us = tot("univ_students")
    if us >= 15000 and not any(d["type"] == "campus" for d in dist):
        dist.append(dict(type="campus", name="대학가", icon="🎓", why=f"대학교 재학생 {us:,.0f}명"))
    if lq["K"] >= 1.4 and ind["K"] >= 2000: dist.append(dict(type="commercial", name="금융가", icon="💰", why=f"금융·보험 종사자 {ind['K']:,.0f}명, LQ {lq['K']:.1f}"))
    elif lq["G"] >= 1.25 and ind["G"] >= 10000: dist.append(dict(type="commercial", name="상업지구", icon="🛍️", why=f"도소매 종사자 {ind['G']:,.0f}명, LQ {lq['G']:.1f}"))
    if lq["R"] >= 1.4 and ind["R"] >= 800: dist.append(dict(type="theater", name="문화·여가지구", icon="🎭", why=f"예술·스포츠·여가 종사자 {ind['R']:,.0f}명, LQ {lq['R']:.1f}"))
    if lq["I"] >= 1.35 and ind["I"] >= 2000: dist.append(dict(type="entertainment", name="관광·숙박지구", icon="🏨", why=f"숙박·음식점 종사자 {ind['I']:,.0f}명, LQ {lq['I']:.1f}"))
    coastal = any(not H[idx[(H[i]["q"] + a, H[i]["r"] + b)]]["land"] for i in terr for a, b in NB if (H[i]["q"] + a, H[i]["r"] + b) in idx)
    if coastal and lq["H"] >= 1.3 and ind["H"] >= 2000: dist.append(dict(type="harbor", name="항만·물류", icon="⚓", why=f"운수·창고 종사자 {ind['H']:,.0f}명, LQ {lq['H']:.1f}"))
    elif lq["H"] >= 1.6 and ind["H"] >= 4000: dist.append(dict(type="harbor", name="물류 허브", icon="🚚", why=f"운수·창고 종사자 {ind['H']:,.0f}명, LQ {lq['H']:.1f}"))
    if lq["D"] >= 3 and ind["D"] >= 500: dist.append(dict(type="power", name="발전소", icon="⚡", why=f"전기·가스 종사자 {ind['D']:,.0f}명, LQ {lq['D']:.1f}"))
    if lq["Q"] >= 1.3 and ind["Q"] >= 5000: dist.append(dict(type="hospital", name="의료지구", icon="🏥", why=f"보건·복지 종사자 {ind['Q']:,.0f}명, LQ {lq['Q']:.1f}"))
    fa = 100 * tot("rel_yes") / max(tot("rel_total"), 1)
    occ = {nm: tot(nm) for nm in OCC.values()}
    cities.append(dict(id=CIDX[k], name=city_name(k), sido=SIDONM[UBY[codes[0]]["sido"]], kind=k[0], units=codes, center=ctr,
        q=H[ctr]["q"], r=H[ctr]["r"], pop=pop, area=tot("area"), grdp=tot("grdp"), food=tot("food"), prod=tot("prod"), sci=tot("sci"),
        cult=tot("cult"), faith_n=tot("faith_n"), faith=fa, workers=ind["0"], univ_students=us, univ_n=tot("univ_n"),
        districts=dist, occ=occ, ind={c: round(ind[c]) for c in ind}, lq={c: round(lq[c], 2) for c in lq},
        tiles=len(terr), coastal=coastal, foreign_n=tot("foreign_n")))
cities.sort(key=lambda c: -c["pop"])
CBY = {c["id"]: c for c in cities}
# capital & rank
for n, c in enumerate(cities): c["rank"] = n + 1
# place districts on territory hexes ranked by yield fit
for c in cities:
    terr = sorted([i for i in land if H[i]["city"] == c["id"] and i != c["center"]], key=lambda i: -(Y["prod"][i] + Y["gold"][i] / 50))
    used = set()
    for d in c["districts"]:
        pref = {"industrial": "prod", "campus": "sci", "theater": "cult", "entertainment": "cult", "commercial": "gold", "harbor": "gold", "power": "prod", "hospital": "gold"}[d["type"]]
        cands = [i for i in terr if i not in used]
        if d["type"] == "harbor": cands = [i for i in cands if any((H[i]["q"] + a, H[i]["r"] + b) in idx and not H[idx[(H[i]["q"] + a, H[i]["r"] + b)]]["land"] for a, b in NB)] or cands
        if not cands: d["hex"] = c["center"]; continue
        j = max(cands[:60], key=lambda i: Y[pref][i]); used.add(j); d["hex"] = j

# ---------------- wonders ----------------
wond = []
def hex_at(lat, lon, need_land=True):
    q, r = hex_of_lonlat(lon, lat); i = idx.get((q, r))
    if i is None: return None
    if need_land and not H[i]["land"]:
        best = None
        for a, b in NB:
            j = idx.get((q + a, r + b))
            if j is not None and H[j]["land"]: best = j; break
        return best if best is not None else i
    return i
for nm, yr, lat, lon in W.UNESCO:
    wond.append(dict(name=nm, kind="문화유산", icon="🏛️", hex=hex_at(lat, lon), why=f"유네스코 세계유산 ({yr} 등재)"))
pv = {r["C1_NM"]: float(r["DT"]) for r in K("parks_visitors") if r["DT"] not in ("-", "")}
pv_year = K("parks_visitors")[0]["PRD_DE"]
parks = sorted([(n, v) for n, v in pv.items() if n in W.PARKS], key=lambda t: -t[1])
for rank, (n, v) in enumerate(parks):
    lat, lon = W.PARKS[n]
    wond.append(dict(name=f"{n} 국립공원", kind="자연경관" if rank < 8 else "국립공원", icon="⛰️" if rank < 8 else "🌲", hex=hex_at(lat, lon),
                     why=f"{pv_year}년 탐방객 {v:,.0f}명 (전국 {rank+1}위, 국립공원공단 국립공원기본통계 KOSIS TX_35501_A042)", visitors=v, major=rank < 8))
for nm, lat, lon in W.UNIVS:
    wond.append(dict(name=nm, kind="대학 불가사의", icon="📚", hex=hex_at(lat, lon), why="연구중심대학: 서울대학교·과학기술원(KAIST·GIST·DGIST·UNIST)·포스텍"))
ap = collections.Counter()
for r in K("airports"):
    try: ap[r["C1_NM"]] += float(r["DT"])
    except ValueError: pass
AIRP = []
for n, v in ap.most_common():
    if n in W.AIRPORTS:
        lat, lon = W.AIRPORTS[n]; AIRP.append(dict(name=f"{n}공항", passengers=v, hex=hex_at(lat, lon)))
top = AIRP[0]
wond.append(dict(name="인천국제공항", kind="공학 불가사의", icon="✈️", hex=top["hex"], why=f"전국 최다 여객 공항: 최근 12개월 {top['passengers']:,.0f}명 (한국공항공사 항공통계 KOSIS DT_920005_B001)"))
SRC["airports"] = "공항별 여객 2025.11~2026.10 합계 (한국공항공사 항공통계, KOSIS DT_920005_B001)"
SRC["parks"] = f"국립공원 연간 탐방객 {pv_year} (국립공원공단, KOSIS TX_35501_A042)"
# ---------------- resources ----------------
res = {}
def top_units(key, n):
    return sorted(UC, key=lambda c: -(U[c].get(key, 0) or 0))[:n]
def best_hex(c, score):
    ps = [i for i, _ in pieces[c] if i not in res]
    return max(ps, key=score) if ps else None
for key, rk, n, sc in [("farm_rice", "rice", 22, lambda i: H[i]["cov"]["paddy"]), ("farm_fruit", "fruit", 16, lambda i: H[i]["cov"]["field"]),
                       ("farm_veg", "veg", 16, lambda i: H[i]["cov"]["field"]), ("farm_live", "cattle", 16, lambda i: H[i]["cov"]["field"] + H[i]["cov"]["other"])]:
    for c in top_units(key, n):
        j = best_hex(c, sc)
        if j is not None: res[j] = dict(type=rk, why=f"{UBY[c]['sidonm']} {UBY[c]['name']}: 해당 품목 농가 {U[c][key]:,.0f}호 (전국 상위 {n})")
for code, rk, n in [("C24", "iron", 5), ("C26", "silicon", 6), ("C19", "oil", 4), ("C20", "chemicals", 6), ("C31", "ships", 5), ("C30", "cars", 6), ("B", "stone", 6)]:
    for c in sorted(UC, key=lambda c: -IND[code][c])[:n]:
        j = best_hex(c, lambda i: Y["prod"][i])
        if j is not None: res[j] = dict(type=rk, why=f"{UBY[c]['sidonm']} {UBY[c]['name']}: {INDN[code]} 종사자 {IND[code][c]:,.0f}명 (전국 상위 {n})")

# ---------------- OSM layers (optional) ----------------
lines = dict(motorway=[], rail=[]); facilities = []
osm = RAW / "osm"
def osm_load(n):
    p = osm / f"{n}.json"
    return json.load(open(p, encoding="utf-8"))["elements"] if p.exists() else []
def el_pt(e):
    if "lat" in e: return e["lat"], e["lon"]
    if "center" in e: return e["center"]["lat"], e["center"]["lon"]
    return None
for kind, name in (("motorway", "motorways"), ("rail", "rail")):
    edges = set()
    for e in osm_load(name):
        hs = []
        for p in e.get("geometry", []):
            q, r = hex_of_lonlat(p["lon"], p["lat"]); i = idx.get((q, r))
            if i is not None and H[i]["land"] and (not hs or hs[-1] != i): hs.append(i)
        for a, b in zip(hs, hs[1:]):
            qa, ra, qb, rb = H[a]["q"], H[a]["r"], H[b]["q"], H[b]["r"]
            if (qb - qa, rb - ra) in NB: edges.add((min(a, b), max(a, b)))
    lines[kind] = sorted(edges)
def mw(tags):
    v = tags.get("plant:output:electricity", "") or ""
    try:
        x = float(v.lower().replace("mw", "").replace("gw", "").strip().split()[0])
        return x * (1000 if "gw" in v.lower() else 1)
    except Exception: return 0
for e in osm_load("plants"):
    t = e.get("tags", {}); p = el_pt(e)
    if not p: continue
    i = hex_at(*p); src = t.get("plant:source", "")
    if i is None or not H[i]["land"] or src in ("solar",) and mw(t) < 50: continue
    if mw(t) < 100 and src not in ("nuclear",): continue
    facilities.append(dict(type="plant", source=src, name=t.get("name:ko") or t.get("name", ""), mw=mw(t), hex=i))
for e in osm_load("ports"):
    t = e.get("tags", {}); p = el_pt(e)
    if p and t.get("name"):
        i = hex_at(*p)
        if i is not None: facilities.append(dict(type="port", name=t.get("name:ko") or t["name"], hex=i))
for a in AIRP: facilities.append(dict(type="airport", name=a["name"], passengers=a["passengers"], hex=a["hex"]))
plants = sorted([f for f in facilities if f["type"] == "plant" and f["mw"]], key=lambda f: -f["mw"])
if plants:
    p0 = plants[0]
    wond.append(dict(name=p0["name"] or "최대 발전소", kind="공학 불가사의", icon="⚛️", hex=p0["hex"], why=f"OSM 기준 설비용량 최대 발전소 ({p0['mw']:,.0f} MW)"))
    for f in plants:
        if f["source"] == "nuclear" and f["hex"] not in res: res[f["hex"]] = dict(type="uranium", why=f"원자력발전소: {f['name']} ({f['mw']:,.0f} MW, OSM)")
        elif f["source"] == "coal" and f["hex"] not in res: res[f["hex"]] = dict(type="coal", why=f"석탄화력발전소: {f['name']} ({f['mw']:,.0f} MW, OSM)")
SRC["osm"] = "© OpenStreetMap contributors (ODbL): 고속도로·철도·발전소·항만"
# fish on coast hexes next to ports
for f in facilities:
    if f["type"] == "port":
        q, r = H[f["hex"]]["q"], H[f["hex"]]["r"]
        for a, b in NB:
            j = idx.get((q + a, r + b))
            if j is not None and not H[j]["land"] and j not in res: res[j] = dict(type="fish", why=f"항구 인근 어장: {f['name']} (OSM)"); break

# ---------------- write ----------------
def r1(x, n=1): return None if x is None else round(float(x), n)
LENS_KEYS = ["park_pc", "apt_pyeong", "age_mean", "aged", "youth", "tfr", "foreign", "single_hh", "degree", "wage", "grdp_pc", "fin_indep", "home_own", "old_house", "vacant",
             "employ", "unemp", "doctors", "stress", "selfhealth", "suicide", "smoking", "faith", "pm25", "temp", "cars", "fire", "prof_share"]
hex_out = dict(R=R, n=len(H), q=[h["q"] for h in H], r=[h["r"] for h in H], land=[1 if h["land"] else 0 for h in H],
    terrain=[h["terrain"] for h in H], feature=[h["feature"] for h in H], elev=[r1(h["elev_mean"], 0) for h in H], relief=[r1(h["relief"], 0) for h in H],
    depth=[r1(h["depth"], 0) for h in H], pop=[round(h["pop"]) if h["land"] else 0 for h in H],
    landfrac=[r1(h["landfrac"], 2) for h in H], unit=[UC.index(h["unit"]) if h["land"] else -1 for h in H],
    city=[h.get("city", -1) if h["land"] else -1 for h in H],
    forest=[r1(h["cov"]["forest"], 2) if h["land"] else 0 for h in H], farm=[r1(h["cov"]["paddy"] + h["cov"]["field"], 2) if h["land"] else 0 for h in H],
    paddy=[r1(h["cov"]["paddy"], 2) if h["land"] else 0 for h in H], urban=[r1(h["cov"]["urban"], 2) if h["land"] else 0 for h in H],
    yields={k: [r1(v, 1) for v in Y[k]] for k in Y}, lon=[h["lon"] for h in H], lat=[h["lat"] for h in H],
    resource={str(i): v for i, v in res.items()})
# per-hex lens values: area-weighted unit values
lens = {}
for key in LENS_KEYS:
    arr = []
    for h in H:
        if not h["land"]: arr.append(None); continue
        num = den = 0.0
        for c, a in h["units"].items():
            v = U[c].get(key)
            if v is not None: num += v * a; den += a
        arr.append(r1(num / den, 2) if den else None)
    lens[key] = arr
# station layers -> per-hex IDW (temperature reduced to sea level with 6.5°C/km, then lifted to the hex elevation)
def _hex_elev(i): return max(H[i]["elev_mean"] or 0, 0)
for k, layer in DG_PTS.items():
    if k == "clim_temp":
        layer = [(lo, la, v + 0.0065 * _hex_elev(hex_at(la, lo))) for lo, la, v in layer]
    arr = []
    for h_i, h in enumerate(H):
        if not h["land"]: arr.append(None); continue
        v = LD.idw(layer, h["lon"], h["lat"])[0]
        if k == "clim_temp": v -= 0.0065 * _hex_elev(h_i)
        arr.append(r1(v, 1))
    lens[k] = arr
    acc = collections.defaultdict(lambda: [0.0, 0.0])
    for h_i, h in enumerate(H):
        if h["land"] and arr[h_i] is not None:
            for c, a in h["units"].items(): acc[c][0] += arr[h_i] * a; acc[c][1] += a
    for c in UC:
        if acc[c][1]: U[c][k] = acc[c][0] / acc[c][1]
# points of interest -> per-hex counts
for k, pts_ in DG_POI.items():
    cnt = [0] * len(H)
    for lo, la in pts_:
        i = hex_at(la, lo)
        if i is not None: cnt[i] += 1
    lens["poi_" + k] = [cnt[i] if H[i]["land"] else None for i in range(len(H))]
lens["rel_top"] = [U[h["unit"]].get("rel_top") if h["land"] else None for h in H]
hex_out["lens"] = lens
units_out = []
for c in UC:
    u = UBY[c]; row = dict(code=c, name=u["name"], sido=u["sidonm"], lon=u["lon"], lat=u["lat"], city=CIDX[city_key(u)])
    row.update({k: (round(v, 3) if isinstance(v, float) else v) for k, v in U[c].items()})
    row["ind"] = {code: round(IND[code][c]) for code in IND}
    units_out.append(row)
json.dump(hex_out, open(OUTD / "hexes.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(units_out, open(OUTD / "units.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(dict(cities=cities, wonders=wond, facilities=facilities, lines=lines, industries=INDN, national=NAT, national_ind=NATIND,
               sources=SRC, generated="2026-11-26"), open(OUTD / "world.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
# summary
from collections import Counter
print("hexes", len(H), "land", len(land), Counter(h["terrain"] for h in H if h["land"]), Counter(h["feature"] for h in H if h["land"]))
print("cities", len(cities), [(c["name"], c["pop"], [d["name"] for d in c["districts"]]) for c in cities[:25]])
print("wonders", len(wond), "resources", Counter(v["type"] for v in res.values()), "facilities", Counter(f["type"] for f in facilities), "lines", {k: len(v) for k, v in lines.items()})
print("nat", {k: round(v) for k, v in NAT.items()})
missing = {k: [UBY[c]["name"] for c in UC if U[c].get(k) is None] for k in LENS_KEYS}
print("missing", {k: v[:5] for k, v in missing.items() if v})
