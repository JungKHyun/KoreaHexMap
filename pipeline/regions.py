"""Match KOSIS region rows (names in hierarchical order) to the 256 sigungu units of the 2026-10 boundary set."""
import re, pickle, json
from common import RAW
SIDO = {'서울':'11','부산':'26','대구':'27','인천':'28','광주':'12','전남':'12','전라남도':'12','전남광주':'12','대전':'30','울산':'31',
        '세종':'36','경기':'41','강원':'51','충북':'43','충청북도':'43','충남':'44','충청남도':'44','전북':'52','전라북도':'52',
        '경북':'47','경상북도':'47','경남':'48','경상남도':'48','제주':'50'}
SUFFIX = re.compile(r'(통합특별시|특별자치시|특별자치도|특별시|광역시)$')
_U = pickle.load(open(RAW / "units.pkl", "rb"))["units"]
UNITS = [{k: v for k, v in u.items() if k != "geom"} for u in _U]
IDX = {}; CITIES = {}; NAMES = {}
for u in UNITS:
    IDX[(u["sido"], u["name"])] = u["code"]
    NAMES.setdefault(u["name"], []).append(u["code"])
    if u["city"]: CITIES.setdefault((u["sido"], u["city"]), []).append(u["code"])
    if u["gu"]: NAMES.setdefault(u["gu"] + "@" + u["city"], []).append(u["code"])

def norm(s):
    s = re.sub(r'\s+|\(계\)|＜br＞.*|\(.*?\)', '', s or '')
    return s

def sido_of(name):
    n = norm(name)
    if n in SIDO: return SIDO[n]
    m = SUFFIX.sub('', n)
    if m != n and m in SIDO: return SIDO[m]
    if n.endswith('도') and n[:-1] in SIDO: return SIDO[n[:-1]]
    return None

OLD = {'11':'11','21':'26','22':'27','23':'28','24':'12','25':'30','26':'31','29':'36','31':'41','32':'51','33':'43','34':'44','35':'52','36':'12','37':'47','38':'48','39':'50'}
def resolve(rows, name_key="C1_NM", val=lambda r: r["DT"], log=None, sido_key=None, code_key="C1"):
    """rows in KOSIS order. Returns dict with 'unit': {code: v}, 'city': {(sido,city): v}, 'legacy': {(sido,name): v}, 'sido': {sido: v}"""
    out = dict(unit={}, city={}, legacy={}, sido={}, national=None, unmatched=[])
    sido = None; city = None
    for r in rows:
        raw = r[name_key]; n = norm(raw)
        if n.startswith('통합') and len(n) > 3: n = n[2:]
        if sido_key:
            s0 = sido_of(r[sido_key])
            if s0 and s0 != sido: sido = s0; city = None
        cd = str(r.get(code_key, ''))
        if not sido_key and len(cd) == 4 and cd.isdigit() and cd[:2] in OLD and ' ' not in (raw or '') and OLD[cd[:2]] != sido:
            sido = OLD[cd[:2]]; city = None
        try: v = val(r)
        except Exception: v = None
        if n in ("전국", "합계", "계") or n.startswith("전국"):
            out["national"] = v; continue
        if n in ('동부', '읍부', '면부') or n.endswith('출장소') or n.endswith('시부') or n.endswith('군부'): continue
        parts = (raw or '').split()
        if len(parts) >= 2 and sido_of(parts[0]):
            sido = sido_of(parts[0]); n = norm(''.join(parts[1:])); city = None
        else:
            s = sido_of(n)
            if s and not (sido == s and (s, n) in IDX):
                if n in ('광주', '광주광역시'): s = '12'
                sido = s; city = None; out["sido"].setdefault(s, v); continue
        if sido is None: out["unmatched"].append(raw); continue
        if (sido, n) in IDX:
            out["unit"][IDX[(sido, n)]] = v
            if not (city and n.startswith(city)): city = None
            continue
        if city and (sido, city + n) in IDX:
            out["unit"][IDX[(sido, city + n)]] = v; continue
        if (sido, n) in CITIES:
            city = n; out["city"][(sido, n)] = v; continue
        if sido == '28' and n == '남구': n = '미추홀구'
        if sido == '28' and n == '북구': n = '부평구'
        if (sido, n) in IDX:
            out["unit"][IDX[(sido, n)]] = v; continue
        if sido == '28' and n in ('중구', '동구', '서구'):
            out["legacy"][(sido, n)] = v; continue
        cands = NAMES.get(n, [])
        if len(cands) == 1:
            out["unit"][cands[0]] = v; continue
        out["unmatched"].append(f"{sido}:{raw}")
    return out

def fill(res, kind, pop):
    """kind: 'rate' or 'count'. pop: {code: population} for splitting counts. Returns {code: float}"""
    vals = {}
    for c, v in res["unit"].items():
        if v not in (None, '', '-'):
            try: vals[c] = float(v)
            except ValueError: pass
    for (s, cname), v in res["city"].items():
        try: v = float(v)
        except (TypeError, ValueError): continue
        kids = [c for c in CITIES[(s, cname)] if c not in vals]
        if not kids: continue
        tot = sum(pop.get(c, 0) for c in CITIES[(s, cname)]) or 1
        for c in kids:
            vals[c] = v if kind == "rate" else v * pop.get(c, 0) / tot
    for s, v in res["sido"].items():
        one = [u["code"] for u in UNITS if u["sido"] == s]
        if len(one) == 1 and one[0] not in vals and v not in (None, '', '-'):
            vals[one[0]] = float(v)
    L = {k[1]: float(v) for k, v in res["legacy"].items() if v not in (None, '', '-')}
    def split(targets, srcs):
        if any(t in vals for t in targets) or not all(s in L for s in srcs): return
        if kind == "rate":
            m = sum(L[s] for s in srcs) / len(srcs)
            for t in targets: vals[t] = m
        else:
            tot = sum(L[s] for s in srcs); pt = sum(pop.get(t, 0) for t in targets) or 1
            for t in targets: vals[t] = tot * pop.get(t, 0) / pt
    if kind == "rate":
        split(['28125'], ['중구', '동구']); split(['28155'], ['중구']); split(['28275', '28290'], ['서구'])
    else:
        split(['28125', '28155'], ['중구', '동구']); split(['28275', '28290'], ['서구'])
    return vals
