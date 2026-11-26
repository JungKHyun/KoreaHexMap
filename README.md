# 한국문명 (HexaGeoKorea)

대한민국을 문명(Civ)풍 헥스 지도로 그린 데이터 시각화. Karpathy의 *usaciv*를 한국 실데이터로 재구성했다.

**▶ 사이트: https://koreahexmap.vercel.app**

[![한국문명 전국 지도](docs/overview.jpg)](https://koreahexmap.vercel.app)

- **헥스 8,151개** (육지 4,825, 반경 3 km, EPSG:5179) · **시군구 256개**(2026.10 행정동 경계 기준) · **도시 161개**
- **산출량**: 금=GRDP, 생산=광업·제조·건설 종사자, 과학=정보통신·전문과학 종사자, 문화=예술·스포츠·여가 종사자, 식량=농가인구, 신앙=종교인구
- **특수지구**: 산업 입지계수(LQ)로 결정 (반도체 밸리, 모터 시티, 조선소, 제철소…)
- **불가사의 48개**: 유네스코 유산, 국립공원(탐방객 상위), 연구중심대학, 인천공항, 최대 발전소
- **렌즈 52개** (인구·경제·생활·건강·신앙·관광·기후·땅·실시간·산출량), 도시 화면(개요·특수지구·시민·산업·영토), 자문관 10명, 탐색기(표+산점도), 연감(출처)
- **데이터**: KOSIS 통계표 39개, 공공데이터포털 API 10종, 행정동 경계·고도·OpenStreetMap → [사용한 데이터세트](docs/DATASETS.md)

## 화면

| 수도권·충청 확대 (고속도로·철도·도시 경계) | 렌즈: 2025년 연평균기온 (ASOS, 고도 보정) |
|---|---|
| ![수도권·충청 확대](docs/capital.jpg) | ![연평균기온 렌즈](docs/climate.jpg) |

## 실행

```powershell
python -m http.server 8765 --directory web
```
브라우저에서 http://localhost:8765 를 연다. 이미 빌드된 `web/data/*.json`만 있으면 된다.

## 데이터 다시 만들기

`.env`에 `KOSIS_KEY=…`, `DATA_GO_KR_KEY=…` 를 넣고 (커밋 금지) `pipeline/`에서 순서대로:

```powershell
python -X utf8 fetch_kosis.py; python -X utf8 fetch_kosis2.py   # KOSIS 통계 → data/raw/kosis
python -X utf8 build_units.py                                    # 행정동 → 시군구 256 단위
python -X utf8 fetch_dem.py                                      # 고도 타일
python -X utf8 fetch_osm.py; python -X utf8 fetch_osm_lines.py   # OSM 시설·고속도로·철도
python -X utf8 fetch_datagokr.py                                 # 에어코리아·기상청 실황
python -X utf8 build_hex.py                                      # 헥스 격자
python -X utf8 build_game.py                                     # → web/data/*.json
```

## 출처

📑 **전체 데이터세트 목록(출처·수집 방법·주제·통계표 ID): [docs/DATASETS.md](docs/DATASETS.md)**

| 구분 | 출처 |
|---|---|
| 통계 (인구, GRDP, 사업체·종사자 44업종, 직업, 임금, 교육, 종교, 건강, 주거, 농가, 토지이용, 공항 등) | 통계청 KOSIS OpenAPI |
| 실시간 대기질·기상 | 공공데이터포털: 에어코리아 시도별 실시간 + 측정소정보(좌표), 기상청 초단기실황 |
| 기후 2025 | 공공데이터포털: 기상청 ASOS 일자료 (관측소 97곳, 역거리가중 보간) |
| 아파트 시세 | 공공데이터포털: 국토교통부 아파트 매매 실거래가 (최근 3개월) |
| 관광 | 공공데이터포털: 한국관광공사 KorService2, 전국관광지·박물관미술관·문화축제·도시공원 표준데이터 |
| 행정동 경계 | vuski/admdongkor (ver20261001) |
| 고도 | AWS Terrain Tiles (Terrarium) |
| 발전소·항만·공항·도로·철도 | OpenStreetMap (Overpass API) |
| 유네스코·국립공원·연구대학 좌표 | `pipeline/wonders.py` 수기 목록 |

공공데이터포털 수집: `python -X utf8 fetch_datagokr.py`(실시간), `python -X utf8 fetch_datagokr2.py`(나머지 8종, 이어받기 지원). 가공은 `layers_datagokr.py`.

## 알려진 공백
제주 일부 건강·재정 지표, 세종 실업률은 원표에 없어 `—`로 표시된다.
