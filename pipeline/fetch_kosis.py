"""Bulk-download KOSIS tables (latest period, all regions, all items) into data/raw/kosis."""
import sys, json, collections
from common import kosis, kosis_meta
# (key, orgId, tblId, prdSe)
TABLES = [
 ("pop", "101", "DT_1B040A3", "M"),
 ("grdp", "101", "DT_1C65_03E", "Y"),
 ("age_mean", "101", "INH_1IN1503_02", "Y"),
 ("aged_ratio", "101", "DT_1YL20631", "Y"),
 ("youth_ratio", "101", "DT_1YL20643", "Y"),
 ("tfr", "101", "INH_1B81A17", "Y"),
 ("foreign_per1000", "101", "DT_1YL21271", "Y"),
 ("single_hh", "101", "DT_1YL21161", "Y"),
 ("fin_indep", "101", "DT_1YL20921", "Y"),
 ("employ_rate", "101", "INH_1ES3A02S_03", "H"),
 ("unemp_rate", "101", "INH_1ES3A01S", "H"),
 ("workers", "101", "DT_1YL15012", "Y"),
 ("mfg_workers", "101", "DT_1YL5801", "Y"),
 ("doctors", "101", "DT_1YL20981", "Y"),
 ("beds", "101", "DT_1YL20971", "Y"),
 ("univ_n", "101", "DT_1YL21181", "Y"),
 ("univ_students", "101", "DT_1YL8801", "Y"),
 ("culture_fac", "101", "DT_1YL20931", "Y"),
 ("cars_pc", "101", "DT_1YL20731", "Y"),
 ("home_own", "101", "DT_1YL202111", "Y"),
 ("old_house", "101", "DT_1YL202004", "Y"),
 ("vacant", "101", "DT_1YL202005", "Y"),
 ("farm_hh", "101", "INH_1EA1045", "Y"),
 ("farm_pop", "101", "INH_1EA1011_01", "Y"),
 ("stress", "101", "DT_1YL21041E", "Y"),
 ("selfhealth", "101", "DT_1YL21011E", "Y"),
 ("obesity", "101", "DT_1YL202002E", "Y"),
 ("smoking", "101", "DT_1YL21001E", "Y"),
 ("eq5d", "101", "DT_1YL21021E", "Y"),
 ("suicide", "101", "DT_1YL21121E", "Y"),
 ("green", "101", "DT_1YL202105E", "Y"),
 ("fire", "101", "DT_1YL21081", "Y"),
 ("landuse", "116", "DT_MLTM_2300", "Y"),
 ("edu2025", "101", "DT_1PM2501", "F"),
 ("religion2015", "101", "DT_1PM1502", "F"),
 ("foreign_res", "110", "TX_11025_A001_A", "Y"),
 ("wage_tax", "133", "DT_133001N_4215", "Y"),
 ("biz_ind", "101", "DT_1K52B01", "Y"),
 ("parks_visitors", "355", "TX_35501_A042", "Y"),
 ("disaster", "803", "DT_80301_P020", "Y"),
]
only = set(sys.argv[1:])
for key, org, tbl, prd in TABLES:
    if only and key not in only: continue
    try:
        d = kosis(org, tbl, prdSe=prd, cache=key)
    except Exception as e:
        # retry with first objL only "ALL" and items ALL but other dims at total
        print(f"!! {key} {tbl}: {str(e)[:200]}"); continue
    if not isinstance(d, list): print("!!", key, str(d)[:200]); continue
    dims = [k for k in d[0] if k.startswith("C") and k.endswith("_OBJ_NM") and not k.endswith("ENG")]
    items = collections.Counter(x["ITM_NM"] for x in d)
    print(f"OK {key:16s} {tbl:18s} rows={len(d):6d} prd={d[0]['PRD_DE']} dims={[d[0][k] for k in dims]} items={list(items)[:6]} | {d[0]['TBL_NM']}")
