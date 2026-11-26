import os, json, time, pathlib, urllib.parse, requests
ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"; OUT = ROOT / "data" / "out"
RAW.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
def env(k):
    for line in open(ROOT / ".env", encoding="utf-8"):
        if line.startswith(k + "="): return line.strip().split("=", 1)[1]
    return os.environ.get(k)

def kosis(orgId, tblId, itmId="ALL", objL1="ALL", objL2="", objL3="", prdSe="Y", newEstPrdCnt=1, cache=None, **kw):
    """Fetch KOSIS OpenAPI statisticsParameterData, cached to data/raw/kosis/<cache>.json"""
    cache = cache or f"{orgId}_{tblId}_{itmId}_{objL1}_{objL2}_{objL3}_{prdSe}".replace("+", "p")[:150]
    p = RAW / "kosis" / (cache + ".json"); p.parent.mkdir(exist_ok=True)
    if p.exists(): return json.load(open(p, encoding="utf-8"))
    params = dict(method="getList", apiKey=env("KOSIS_KEY"), itmId=itmId if itmId.endswith("+") or itmId=="ALL" else itmId,
                  objL1=objL1, objL2=objL2, objL3=objL3, objL4="", objL5="", objL6="", objL7="", objL8="",
                  format="json", jsonVD="Y", prdSe=prdSe, orgId=orgId, tblId=tblId)
    if "startPrdDe" in kw: params.update(startPrdDe=kw["startPrdDe"], endPrdDe=kw.get("endPrdDe", kw["startPrdDe"]))
    else: params["newEstPrdCnt"] = str(newEstPrdCnt)
    r = requests.get("https://kosis.kr/openapi/Param/statisticsParameterData.do", params=params, timeout=120)
    r.raise_for_status()
    data = r.json()
    if isinstance(data, dict) and data.get("err"):
        raise RuntimeError(f"KOSIS {tblId}: {data}")
    json.dump(data, open(p, "w", encoding="utf-8"), ensure_ascii=False)
    return data

def kosis_search(q, n=8):
    r = requests.get("https://kosis.kr/openapi/statisticsSearch.do", params=dict(method="getList", apiKey=env("KOSIS_KEY"), vwCd="MT_ZTITLE", searchNm=q, sort="RANK", startCount=1, resultCount=n, format="json", jsonVD="Y"), timeout=60)
    try: return r.json()
    except Exception: return []

def kosis_meta(orgId, tblId, typ="ITM"):
    p = RAW / "kosis" / f"meta_{orgId}_{tblId}_{typ}.json"; p.parent.mkdir(exist_ok=True)
    if p.exists(): return json.load(open(p, encoding="utf-8"))
    r = requests.get("https://kosis.kr/openapi/statisticsData.do", params=dict(method="getMeta", type=typ, apiKey=env("KOSIS_KEY"), orgId=orgId, tblId=tblId, format="json", jsonVD="Y"), timeout=60)
    d = r.json(); json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False); return d

def kosis_list(vwCd, parentListId=""):
    r = requests.get("https://kosis.kr/openapi/statisticsList.do", params=dict(method="getList", apiKey=env("KOSIS_KEY"), vwCd=vwCd, parentListId=parentListId, format="json", jsonVD="Y"), timeout=60)
    try: return r.json()
    except Exception: return []
