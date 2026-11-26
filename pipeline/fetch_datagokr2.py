"""data.go.kr datasets approved 2026-11-26 (service key in .env). Raw results -> data/raw/datagokr/.
 - 전국관광지/박물관미술관/문화축제/도시공원 표준데이터 (api.data.go.kr/openapi/tn_pubr_*)
 - 한국관광공사 KorService2 areaBasedList2 (관광지 12, 문화시설 14, 레포츠 28, 숙박 32, 음식점 39)
 - 국토교통부 아파트 매매 실거래가 (RTMSDataSvcAptTrade), 시군구 x 최근 3개월
 - 에어코리아 측정소정보 (MsrstnInfoInqireSvc/getMsrstnList) -> station coordinates
 - 기상청 ASOS 일자료 (AsosDalyInfoService) -> 2025 daily data per station
Usage: python -X utf8 fetch_datagokr2.py [std] [kor] [apt] [stn] [asos]   (default: all). Cached files are skipped."""
import json, sys, time, requests, xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from common import RAW, env
from regions import UNITS
KEY = env("DATA_GO_KR_KEY"); D = RAW / "datagokr"; D.mkdir(exist_ok=True)
S = requests.Session()

def get(url, **p):
    for i in range(5):
        try:
            r = S.get(url, params=dict(p, serviceKey=KEY), timeout=60)
            if r.status_code == 200: return r.text
            err = f"HTTP {r.status_code}"
        except Exception as e: err = type(e).__name__
        time.sleep(2 + 3 * i)
    raise RuntimeError(f"{url.split('/')[-1]} failed: {err}")

def save(name, obj):
    json.dump(obj, open(D / f"{name}.json", "w", encoding="utf-8"), ensure_ascii=False); print(name, len(obj), flush=True)

def cached(name):
    if (D / f"{name}.json").exists(): print("cached", name); return True

STD = {"std_trrsrt": "tn_pubr_public_trrsrt_api", "std_museum": "tn_pubr_public_museum_artgr_info_api",
       "std_fstvl": "tn_pubr_public_cltur_fstvl_api", "std_park": "tn_pubr_public_cty_park_info_api"}
def std():
    for name, ep in STD.items():
        if cached(name): continue
        url = "http://api.data.go.kr/openapi/" + ep; out = []; page = 1
        while True:
            b = json.loads(get(url, type="json", numOfRows=1000, pageNo=page))
            body = b.get("body") or b.get("response", {}).get("body", {})
            it = body.get("items") or []
            it = it.get("item", []) if isinstance(it, dict) else it
            out += it; tot = int(body.get("totalCount", 0))
            if not it or len(out) >= tot: break
            page += 1
        save(name, out)

KOR_TYPES = {"12": "관광지", "14": "문화시설", "28": "레포츠", "32": "숙박", "39": "음식점"}
def kor():
    url = "https://apis.data.go.kr/B551011/KorService2/areaBasedList2"
    for t in KOR_TYPES:
        name = f"kor_{t}"
        if cached(name): continue
        first = json.loads(get(url, _type="json", numOfRows=1000, pageNo=1, MobileOS="ETC", MobileApp="hexciv", arrange="A", contentTypeId=t))
        tot = first["response"]["body"]["totalCount"]; pages = (tot + 999) // 1000
        def page(p):
            js = first if p == 1 else json.loads(get(url, _type="json", numOfRows=1000, pageNo=p, MobileOS="ETC", MobileApp="hexciv", arrange="A", contentTypeId=t))
            it = js["response"]["body"]["items"]; return it.get("item", []) if isinstance(it, dict) else []
        with ThreadPoolExecutor(4) as ex: rows = [r for rs in ex.map(page, range(1, pages + 1)) for r in rs]
        keep = ("contentid", "title", "mapx", "mapy", "addr1", "lclsSystm1", "lclsSystm2", "lclsSystm3", "lDongRegnCd", "lDongSignguCd")
        save(name, [{k: r.get(k) for k in keep} for r in rows])

APT_MONTHS = ["202610", "202609", "202608"]
def apt():
    """resumable: per (LAWD_CD, month) results are kept in apt_cache.json; 429s back off and the job is retried on the next run."""
    if cached("apt_trades"): return
    url = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade"
    F = ("sggCd", "umdNm", "aptNm", "dealAmount", "excluUseAr", "buildYear", "floor", "dealYear", "dealMonth", "dealDay", "cdealType")
    cp = D / "apt_cache.json"; cache = json.load(open(cp, encoding="utf-8")) if cp.exists() else {}
    def one(code, ym):
        out = []; page = 1
        while True:
            for a in range(6):
                r = S.get(url, params=dict(serviceKey=KEY, LAWD_CD=code, DEAL_YMD=ym, numOfRows=1000, pageNo=page), timeout=60)
                if r.status_code == 200: break
                time.sleep(5 * (a + 1))
            else: raise RuntimeError(f"HTTP {r.status_code}")
            root = ET.fromstring(r.text); rc = root.findtext(".//resultCode")
            if rc not in ("000", "00"): raise RuntimeError(f"result {rc} {root.findtext('.//resultMsg')}")
            items = root.findall(".//item")
            out += [{f: (it.findtext(f) or "").strip() for f in F} for it in items]
            if len(out) >= int(root.findtext(".//totalCount") or 0) or not items: return out
            page += 1
    jobs = [(u["code"], ym) for ym in APT_MONTHS for u in UNITS if f"{u['code']}_{ym}" not in cache]
    print("apt jobs", len(jobs), "cached", len(cache), flush=True)
    fails = 0
    for i, (code, ym) in enumerate(jobs):
        try: cache[f"{code}_{ym}"] = one(code, ym); time.sleep(0.15)
        except Exception as e:
            fails += 1; print("apt fail", code, ym, e, flush=True)
            if fails >= 5: break
        if i % 50 == 0: json.dump(cache, open(cp, "w", encoding="utf-8"), ensure_ascii=False); print("apt", i, len(jobs), flush=True)
    json.dump(cache, open(cp, "w", encoding="utf-8"), ensure_ascii=False)
    if len(cache) == len(APT_MONTHS) * len(UNITS):
        save("apt_trades", [r for v in cache.values() for r in v])
    else: print("apt incomplete", len(cache), "of", len(APT_MONTHS) * len(UNITS), "- rerun to resume")

def stn():
    if cached("airkorea_stations"): return
    js = json.loads(get("https://apis.data.go.kr/B552584/MsrstnInfoInqireSvc/getMsrstnList", returnType="json", numOfRows=1000, pageNo=1))
    save("airkorea_stations", js["response"]["body"]["items"])

def asos():
    if cached("asos_2025"): return
    url = "https://apis.data.go.kr/1360000/AsosDalyInfoService/getWthrDataList"
    def probe(i):
        try:
            js = json.loads(get(url, dataType="JSON", dataCd="ASOS", dateCd="DAY", startDt="20250101", endDt="20250101", stnIds=str(i), numOfRows=1, pageNo=1))
            it = js["response"]["body"]["items"]["item"]; return i, it[0]["stnNm"]
        except Exception: return i, None
    with ThreadPoolExecutor(6) as ex: ids = {i: n for i, n in ex.map(probe, range(90, 300)) if n}
    print("asos stations", len(ids), flush=True)
    F = ("tm", "avgTa", "minTa", "maxTa", "sumRn", "sumSsHr", "avgRhm", "avgWs", "ddMes")
    def year(i):
        js = json.loads(get(url, dataType="JSON", dataCd="ASOS", dateCd="DAY", startDt="20250101", endDt="20251231", stnIds=str(i), numOfRows=400, pageNo=1))
        return [{f: r.get(f) for f in F} for r in js["response"]["body"]["items"]["item"]]
    with ThreadPoolExecutor(6) as ex: data = dict(zip(ids, ex.map(year, ids)))
    save("asos_2025", {str(i): dict(name=ids[i], days=data[i]) for i in ids})

if __name__ == "__main__":
    want = sys.argv[1:] or ["stn", "std", "asos", "kor", "apt"]
    for w in want:
        try: globals()[w]()
        except Exception as e: print("FAILED", w, e, flush=True)
