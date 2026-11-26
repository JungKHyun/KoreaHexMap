"""data.go.kr Open APIs (service key in .env):
 - 에어코리아 시도별 실시간 측정정보 (B552584/ArpltnInforInqireSvc) -> PM2.5/PM10 by station
 - 기상청 초단기실황 (1360000/VilageFcstInfoService_2.0/getUltraSrtNcst) -> temperature/precip at each sigungu centroid
 - Other datasets are attempted and reported (need 활용신청 on data.go.kr if 403).
Snapshots are written to data/raw/datagokr/ with a timestamp."""
import json, math, datetime, time, requests
from concurrent.futures import ThreadPoolExecutor
from common import RAW, env
from regions import UNITS
KEY = env("DATA_GO_KR_KEY"); d = RAW / "datagokr"; d.mkdir(exist_ok=True)
def get(url, **p):
    for i in range(3):
        try:
            r = requests.get(url, params=dict(p, serviceKey=KEY), timeout=40)
            return r.status_code, r.text
        except Exception as e: err = str(e); time.sleep(2)
    return 0, err
# 1) AirKorea
code, txt = get("https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty", returnType="json", numOfRows=1000, pageNo=1, sidoName="전국", ver="1.0")
if code == 200:
    items = json.loads(txt)["response"]["body"]["items"]
    json.dump(items, open(d / "airkorea.json", "w", encoding="utf-8"), ensure_ascii=False); print("airkorea stations", len(items), items[0]["dataTime"])
else: print("airkorea", code, txt[:200])
# 2) KMA nowcast at each unit centroid (Lambert conformal grid conversion, KMA spec)
def kma_grid(lat, lon):
    RE, GRID, SLAT1, SLAT2, OLON, OLAT, XO, YO = 6371.00877, 5.0, 30.0, 60.0, 126.0, 38.0, 43, 136
    D = math.pi / 180; re = RE / GRID; s1, s2, ol, oa = SLAT1 * D, SLAT2 * D, OLON * D, OLAT * D
    sn = math.log(math.cos(s1) / math.cos(s2)) / math.log(math.tan(math.pi * .25 + s2 * .5) / math.tan(math.pi * .25 + s1 * .5))
    sf = math.tan(math.pi * .25 + s1 * .5) ** sn * math.cos(s1) / sn
    ro = re * sf / math.tan(math.pi * .25 + oa * .5) ** sn
    ra = re * sf / math.tan(math.pi * .25 + lat * D * .5) ** sn
    th = lon * D - ol; th = th - 2 * math.pi if th > math.pi else th + 2 * math.pi if th < -math.pi else th
    th *= sn
    return int(ra * math.sin(th) + XO + .5), int(ro - ra * math.cos(th) + YO + .5)
now = datetime.datetime.now() - datetime.timedelta(minutes=45)
bd, bt = now.strftime("%Y%m%d"), now.strftime("%H00")
def wx(u):
    nx, ny = kma_grid(u["lat"], u["lon"])
    c, t = get("https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst", dataType="JSON", numOfRows=20, pageNo=1, base_date=bd, base_time=bt, nx=nx, ny=ny)
    try: its = json.loads(t)["response"]["body"]["items"]["item"]; return u["code"], {i["category"]: i["obsrValue"] for i in its}
    except Exception: return u["code"], None
with ThreadPoolExecutor(6) as ex: res = dict(ex.map(wx, UNITS))
ok = {k: v for k, v in res.items() if v}
json.dump(dict(base=bd + bt, data=ok), open(d / "kma_nowcast.json", "w", encoding="utf-8"), ensure_ascii=False)
print("kma nowcast units", len(ok), "base", bd, bt)
# 3) probe other useful datasets (need 활용신청)
PROBES = {
 "전국관광지정보표준데이터": "http://api.data.go.kr/openapi/tn_pubr_public_trrsrt_api",
 "전국박물관미술관정보표준데이터": "http://api.data.go.kr/openapi/tn_pubr_public_museum_artgr_info_api",
 "전국문화축제표준데이터": "http://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api",
 "전국도시공원정보표준데이터": "http://api.data.go.kr/openapi/tn_pubr_public_cty_park_info_api",
 "한국관광공사 국문관광정보(KorService2)": "https://apis.data.go.kr/B551011/KorService2/areaBasedList2",
 "국토부 아파트 매매 실거래가": "https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade",
 "에어코리아 측정소정보": "https://apis.data.go.kr/B552584/MsrstnInfoInqireSvc/getMsrstnList",
 "기상청 종관기상관측(ASOS) 일자료": "https://apis.data.go.kr/1360000/AsosDalyInfoService/getWthrDataList",
}
status = {}
for name, url in PROBES.items():
    c, t = get(url, pageNo=1, numOfRows=1, type="json", _type="json", returnType="json", MobileOS="ETC", MobileApp="hexciv")
    status[name] = "OK" if c == 200 and "SERVICE_KEY" not in t else ("미등록(활용신청 필요)" if "NOT_REGISTERED" in t else f"HTTP {c}")
json.dump(status, open(d / "probe_status.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(status)
