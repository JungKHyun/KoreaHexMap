"""Multi-dimension KOSIS tables: explicit objL selections."""
from common import kosis
import collections
T = [
 # key, org, tbl, prd, itmId, objL1, objL2, objL3
 ("age_mean","101","INH_1IN1503_02","Y","T00","ALL","126",""),
 ("youth_ratio","101","DT_1YL20643","Y","ALL","ALL","11",""),
 ("employ_rate","101","INH_1ES3A02S_03","H","ALL","ALL","S0",""),
 ("workers","101","DT_1YL15012","Y","ALL","ALL","0",""),
 ("suicide","101","DT_1YL21121E","Y","ALL","0","ALL",""),
 ("green","101","DT_1YL202105E","Y","ALL","ALL","ALL",""),
 ("landuse","116","DT_MLTM_2300","Y","13103874596T1","ALL","ALL","ALL"),
 ("edu2025","101","DT_1PM2501","F","ALL","ALL","0","000"),
 ("religion2025","101","DT_1PM2508","F","ALL","ALL","0","000"),
 ("foreign_res","110","TX_11025_A001_A","Y","ALL","ALL","ALL","C001"),
 ("wage_tax","133","DT_133001N_4215","Y","ALL","ALL","B02",""),
 ("ind_city","118","DT_118N_SAUPM75","Y","16118ED_9A","ALL","ALL","15118SIZES_0700"),
 ("ind_do","118","DT_118N_SAUPM78","Y","16118ED_9A","ALL","ALL","15118SIZES_0700"),
 ("occupation","101","DT_1ES3A31S","H","T1","ALL","ALL",""),
]
for key,org,tbl,prd,itm,o1,o2,o3 in T:
    try:
        d = kosis(org,tbl,itmId=itm,objL1=o1,objL2=o2,objL3=o3,prdSe=prd,cache=key)
    except Exception as e:
        print("!!",key,str(e)[:300]); continue
    if not isinstance(d,list): print("!!",key,str(d)[:200]); continue
    print(f"OK {key:14s} rows={len(d):6d} prd={d[0]['PRD_DE']} items={list(collections.Counter(x['ITM_NM'] for x in d))[:5]} c2={list(collections.Counter(x.get('C2_NM') for x in d))[:4]}")
