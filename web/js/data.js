// Data loading, lens catalogue, formatting helpers
const G = { hex: null, units: null, world: null, lens: 'terrain', toggles: { resources: true, yields: false, roads: true, borders: true, names: true }, sel: null, selUnit: null, selCity: null };

const SIDO_COLORS = {
  '서울특별시': '#d64541', '부산광역시': '#2f7fd8', '대구광역시': '#ef8a2e', '인천광역시': '#19a68c', '전남광주통합특별시': '#9b59b6',
  '대전광역시': '#e9c43a', '울산광역시': '#6c7a89', '세종특별자치시': '#f4f1e8', '경기도': '#3fa34d', '강원특별자치도': '#2bb5c9',
  '충청북도': '#c96a2c', '충청남도': '#b48ad6', '전북특별자치도': '#e05d93', '경상북도': '#8d6e4f', '경상남도': '#4d6fe0', '제주특별자치도': '#ff9f68'
};
const SIDO_SHORT = { '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '전남광주통합특별시': '전남광주', '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원특별자치도': '강원', '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주' };

// ---------- formatting ----------
function fmtN(x, d = 0) { if (x == null || isNaN(x)) return '—'; return Number(x).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d }); }
function fmtBig(x) { // people / counts
  if (x == null || isNaN(x)) return '—'; const a = Math.abs(x);
  if (a >= 1e8) return (x / 1e8).toFixed(a >= 1e9 ? 1 : 2).replace(/\.0+$/, '') + '억';
  if (a >= 1e4) return (x / 1e4).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + '만';
  return fmtN(x);
}
function fmtWon(mil) { // input: 백만원
  if (mil == null || isNaN(mil)) return '—';
  if (mil >= 1e6) return (mil / 1e6).toFixed(mil >= 1e7 ? 0 : 1) + '조원';
  if (mil >= 100) return fmtN(mil / 100, 0) + '억원';
  return fmtN(mil, 0) + '백만원';
}

// ---------- lens catalogue ----------
// src: key of world.sources; fmt: value formatter; ramp: color ramp name; scale: 'lin'|'log'
const LENSES = [
  { key: 'terrain', name: '지형', group: '기본', desc: '렌즈 없음: 고도·지적통계 지목·인구밀도로 분류한 지형과 지형물.' },
  { key: 'density', name: '인구밀도', group: '사람', unit: '명/km²', fmt: v => fmtN(v), scale: 'log', ramp: 'magma', hex: true, src: 'pop', desc: '육지 1km²당 주민등록인구. 각 읍면동 인구를 육각형과 겹치는 면적 비율로 나눠 담았습니다(행정동 3,559곳).' },
  { key: 'age_mean', name: '평균연령', group: '사람', unit: '세', fmt: v => v.toFixed(1), ramp: 'viridis', src: 'age_mean' },
  { key: 'aged', name: '고령인구', group: '사람', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'aged' },
  { key: 'youth', name: '청년인구', group: '사람', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'youth' },
  { key: 'tfr', name: '합계출산율', group: '사람', unit: '명', fmt: v => v.toFixed(2), ramp: 'rdbu', src: 'tfr' },
  { key: 'foreign', name: '외국인주민', group: '사람', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'foreign' },
  { key: 'single_hh', name: '1인가구', group: '사람', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'cividis', src: 'single_hh' },
  { key: 'wage', name: '소득', group: '경제', unit: '만원', fmt: v => fmtN(v) + '만원', ramp: 'viridis', src: 'wage' },
  { key: 'grdp_pc', name: '1인당 GRDP', group: '경제', unit: '만원', fmt: v => fmtN(v) + '만원', scale: 'log', ramp: 'viridis', src: 'grdp', desc: '시군구 GRDP ÷ 주민등록인구. 생산은 사업장이 있는 곳에서 집계되므로 공단·도심 지역이 매우 높게 나옵니다.' },
  { key: 'employ', name: '고용률', group: '경제', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'employ' },
  { key: 'unemp', name: '실업률', group: '경제', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'unemp' },
  { key: 'fin_indep', name: '재정자립도', group: '경제', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'fin_indep' },
  { key: 'prof_share', name: '전문직 시민', group: '경제', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'occ_prof', desc: '취업자 중 관리자·전문가 및 관련 종사자 비율 (지역별고용조사, 거주지 기준).' },
  { key: 'degree', name: '학력', group: '생활', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'degree' },
  { key: 'home_own', name: '주택소유율', group: '생활', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'home_own' },
  { key: 'old_house', name: '노후주택', group: '생활', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'old_house' },
  { key: 'vacant', name: '빈집', group: '생활', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'vacant' },
  { key: 'apt_pyeong', name: '아파트 시세', group: '생활', unit: '만원/평', fmt: v => fmtN(v) + '만원/평', scale: 'log', ramp: 'magma', src: 'apt_pyeong', desc: '최근 3개월 아파트 매매 실거래의 평(3.3㎡)당 중위가격. 해제 거래 제외, 거래 5건 미만 시군구는 비어 있습니다.' },
  { key: 'park_pc', name: '도시공원', group: '생활', unit: '㎡/인', fmt: v => v.toFixed(1) + '㎡/인', scale: 'log', ramp: 'greens', src: 'park_pc', desc: '주민 1인당 도시공원 면적. 도시공원 표준데이터(근린·어린이·문화·체육공원 등)의 공원 면적 합 ÷ 주민등록인구. 지자체가 표준데이터에 등록한 공원만 집계되므로 일부 지역(예: 서울 광진구)은 실제보다 작게 나옵니다.' },
  { key: 'cars', name: '자동차', group: '생활', unit: '대/인', fmt: v => v.toFixed(2), ramp: 'cividis', src: 'cars' },
  { key: 'doctors', name: '의사', group: '건강', unit: '명/천명', fmt: v => v.toFixed(2), scale: 'log', ramp: 'viridis', src: 'doctors' },
  { key: 'selfhealth', name: '건강 인지', group: '건강', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'viridis', src: 'selfhealth', desc: '스스로 건강하다고 느끼는 사람의 비율(문명의 쾌적도 대신). 지역사회건강조사.' },
  { key: 'stress', name: '스트레스', group: '건강', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'stress' },
  { key: 'suicide', name: '자살률', group: '건강', unit: '/10만', fmt: v => v.toFixed(1), ramp: 'inferno', src: 'suicide' },
  { key: 'smoking', name: '흡연율', group: '건강', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'inferno', src: 'smoking' },
  { key: 'fire', name: '화재', group: '건강', unit: '/만명', fmt: v => v.toFixed(1), ramp: 'inferno', src: 'fire' },
  { key: 'faith', name: '신앙', group: '신앙', unit: '%', fmt: v => v.toFixed(1) + '%', ramp: 'plasma', src: 'faith' },
  { key: 'rel_top', name: '최대 종교', group: '신앙', cat: { '불교': '#f0a030', '개신교': '#4d8ee8', '천주교': '#d94f6a', '원불교': '#3fbf8f' }, src: 'faith', desc: '각 시군구에서 신도가 가장 많은 종교 (불교·개신교·천주교·원불교 중), 인구총조사 2025.' },
  { key: 'poi_tour_n', name: '관광명소', group: '관광', unit: '곳', fmt: v => fmtN(v) + '곳', scale: 'log', ramp: 'plasma', hex: true, src: 'tour_n', desc: '한국관광공사가 등록한 관광지(자연·역사·체험 명소)를 육각형별로 센 수.' },
  { key: 'poi_food_n', name: '맛집', group: '관광', unit: '곳', fmt: v => fmtN(v) + '곳', scale: 'log', ramp: 'prod', hex: true, src: 'food_n', desc: '한국관광공사 관광정보에 등록된 음식점 수. 전체 음식점이 아니라 관광 안내용으로 선정된 곳입니다.' },
  { key: 'poi_lodging_n', name: '숙박', group: '관광', unit: '곳', fmt: v => fmtN(v) + '곳', scale: 'log', ramp: 'sci', hex: true, src: 'lodging_n', desc: '한국관광공사 관광정보에 등록된 숙박시설(호텔·콘도·펜션·한옥스테이 등) 수.' },
  { key: 'poi_leisure_n', name: '레포츠', group: '관광', unit: '곳', fmt: v => fmtN(v) + '곳', scale: 'log', ramp: 'ylgn', hex: true, src: 'leisure_n', desc: '한국관광공사 관광정보의 레포츠 시설(캠핑장·골프·스키·수상레저 등) 수.' },
  { key: 'poi_museum_n', name: '박물관·미술관', group: '관광', unit: '곳', fmt: v => fmtN(v) + '곳', scale: 'log', ramp: 'cult', hex: true, src: 'museum_n', desc: '전국박물관미술관정보 표준데이터의 국립·공립·사립·대학 박물관과 미술관.' },
  { key: 'poi_festival_n', name: '축제', group: '관광', unit: '건', fmt: v => fmtN(v) + '건', scale: 'log', ramp: 'gold', hex: true, src: 'festival_n', desc: '2026년에 열리는 지역 문화축제(전국문화축제 표준데이터)의 개최 장소.' },
  { key: 'clim_temp', name: '연평균기온', group: '기후', unit: '°C', fmt: v => v.toFixed(1) + '°C', ramp: 'temp', src: 'clim_temp', desc: '2025년 일평균기온의 연평균. ASOS 관측소 값을 해수면 기준으로 낮춘 뒤 보간하고 육각형 고도로 다시 올렸습니다(6.5°C/km).' },
  { key: 'clim_rain', name: '연강수량', group: '기후', unit: 'mm', fmt: v => fmtN(v) + 'mm', ramp: 'blues', src: 'clim_rain', desc: '2025년 일강수량 합계. ASOS 관측소 값을 역거리가중으로 보간했습니다.' },
  { key: 'clim_hot', name: '폭염일수', group: '기후', unit: '일', fmt: v => v.toFixed(0) + '일', ramp: 'inferno', src: 'clim_hot', desc: '2025년 일 최고기온 33°C 이상인 날의 수.' },
  { key: 'clim_frost', name: '결빙일수', group: '기후', unit: '일', fmt: v => v.toFixed(0) + '일', ramp: 'ice', src: 'clim_frost', desc: '2025년 일 최저기온이 0°C 미만인 날의 수.' },
  { key: 'clim_sun', name: '일조시간', group: '기후', unit: 'h', fmt: v => fmtN(v) + 'h', ramp: 'gold', src: 'clim_sun', desc: '2025년 일조시간 합계(햇빛이 비친 시간).' },
  { key: 'elev', name: '고도', group: '땅', unit: 'm', fmt: v => fmtN(v) + 'm', ramp: 'terrain', hex: true, src: 'elev', desc: '육각형 안 37개 지점의 평균 해발고도 (AWS Terrain Tiles, SRTM 기반).' },
  { key: 'forest', name: '산림', group: '땅', unit: '%', fmt: v => (v * 100).toFixed(0) + '%', ramp: 'greens', hex: true, src: 'landuse', desc: '지적통계 임야 면적을 시군구 안에서 기복이 큰 육각형부터 채워 배분한 추정치.' },
  { key: 'farm', name: '농지', group: '땅', unit: '%', fmt: v => (v * 100).toFixed(0) + '%', ramp: 'ylgn', hex: true, src: 'landuse', desc: '지적통계 답(논)·전(밭)·과수원·목장용지를 평탄한 저지대부터 배분한 추정치.' },
  { key: 'urban', name: '시가지', group: '땅', unit: '%', fmt: v => (v * 100).toFixed(0) + '%', ramp: 'magma', hex: true, src: 'landuse', desc: '지적통계 대지·공장·도로 등 개발된 지목을 인구밀도가 높은 육각형부터 배분한 추정치.' },
  { key: 'pm25', name: '초미세먼지', group: '실시간', unit: '㎍/㎥', fmt: v => v.toFixed(0), ramp: 'aqi', src: 'pm25', desc: '에어코리아 측정소 실시간 PM2.5. 가까운 측정소 6곳을 거리 가중으로 섞어 육각형마다 계산했습니다.' },
  { key: 'temp', name: '현재 기온', group: '실시간', unit: '°C', fmt: v => v.toFixed(1) + '°C', ramp: 'temp', src: 'temp' },
  { key: 'y_food', name: '식량 🌾', group: '산출량', unit: '명', fmt: v => fmtN(v), scale: 'log', ramp: 'food', hex: true, src: 'farm_pop', desc: '식량 = 농가인구. 시군구 농가인구를 농지 면적에 비례해 육각형에 배분.' },
  { key: 'y_prod', name: '생산력 ⚙️', group: '산출량', unit: '명', fmt: v => fmtN(v), scale: 'log', ramp: 'prod', hex: true, src: 'industry', desc: '생산력 = 광업·제조업·건설업 종사자 (사업장 기준). 시군구 값을 인구와 시가지 면적에 반씩 비례해 배분.' },
  { key: 'y_gold', name: '금 💰', group: '산출량', unit: '백만원', fmt: v => fmtWon(v), scale: 'log', ramp: 'gold', hex: true, src: 'grdp', desc: '금 = 지역내총생산(GRDP). 시군구 값을 인구와 시가지 면적에 반씩 비례해 배분.' },
  { key: 'y_sci', name: '과학 🔬', group: '산출량', unit: '명', fmt: v => fmtN(v), scale: 'log', ramp: 'sci', hex: true, src: 'industry', desc: '과학 = 정보통신업 + 전문·과학·기술서비스업 종사자.' },
  { key: 'y_cult', name: '문화 🎭', group: '산출량', unit: '명', fmt: v => fmtN(v), scale: 'log', ramp: 'cult', hex: true, src: 'industry', desc: '문화 = 예술·스포츠·여가 서비스업 종사자.' },
  { key: 'y_faith', name: '신앙 🙏', group: '산출량', unit: '명', fmt: v => fmtN(v), scale: 'log', ramp: 'plasma', hex: true, src: 'faith', desc: '신앙 = 종교가 있다고 답한 사람 수 (인구총조사 2025), 인구에 비례해 배분.' },
];
const LENS = Object.fromEntries(LENSES.map(l => [l.key, l]));

const RAMPS = {
  viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'], magma: ['#000004', '#51127c', '#b73779', '#fc8961', '#fcfdbf'],
  inferno: ['#1b0c41', '#6a176e', '#bc3754', '#f98e09', '#fcffa4'], plasma: ['#0d0887', '#7e03a8', '#cc4778', '#f89540', '#f0f921'],
  cividis: ['#00224e', '#3d4d6e', '#7d7c78', '#bcaf6f', '#fee838'], rdbu: ['#b2182b', '#ef8a62', '#f7f7f7', '#67a9cf', '#2166ac'],
  greens: ['#f7fcf5', '#c7e9c0', '#74c476', '#238b45', '#00441b'], ylgn: ['#ffffe5', '#d9f0a3', '#78c679', '#238443', '#004529'],
  terrain: ['#2e7d32', '#9ccc65', '#d4c27a', '#a1785a', '#f5f5f5'], aqi: ['#2f8ff0', '#3fbf6f', '#f2d04b', '#f07a2e', '#c0392b'],
  temp: ['#2c3e91', '#4a90d9', '#e8e8e8', '#f0a050', '#c0392b'],
  food: ['#1d2a12', '#3d6b1f', '#7fc24a', '#c8ec7a', '#f4ffd0'], prod: ['#2a160a', '#6b3412', '#d9893a', '#f2b56b', '#fff0d0'],
  gold: ['#2a2208', '#6b5212', '#c9a12c', '#f2d46b', '#fff8d0'], sci: ['#0a1a2a', '#164a7a', '#3a8fd6', '#8cc8f2', '#e8f6ff'],
  blues: ['#f7fbff', '#c6dbef', '#6baed6', '#2171b5', '#08306b'], ice: ['#0b1f2e', '#1f5f7a', '#5fa8c8', '#b5e2f0', '#f4fdff'],
  cult: ['#1e0a2a', '#4f1a6b', '#9b3fc9', '#d08cf0', '#f8e8ff'],
};
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const RAMP_RGB = Object.fromEntries(Object.entries(RAMPS).map(([k, v]) => [k, v.map(hex2rgb)]));
function rampColor(name, t) {
  const c = RAMP_RGB[name] || RAMP_RGB.viridis; t = Math.max(0, Math.min(1, t)); const x = t * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2), f = x - i;
  const a = c[i], b = c[i + 1]; return `rgb(${a[0] + (b[0] - a[0]) * f | 0},${a[1] + (b[1] - a[1]) * f | 0},${a[2] + (b[2] - a[2]) * f | 0})`;
}

async function loadData() {
  const get = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  const [hex, units, world] = await Promise.all([get('data/hexes.json'), get('data/units.json'), get('data/world.json')]);
  G.hex = hex; G.units = units; G.world = world;
  G.cities = world.cities; G.cityById = Object.fromEntries(world.cities.map(c => [c.id, c]));
  G.unitByCode = Object.fromEntries(units.map(u => [u.code, u]));
  // hex derived arrays
  const n = hex.n; hex.idx = new Map(); for (let i = 0; i < n; i++) hex.idx.set(hex.q[i] + ',' + hex.r[i], i);
  hex.lens.density = hex.pop.map((p, i) => hex.land[i] ? p / Math.max(hex.landfrac[i] * 23.38, 0.3) : null);
  hex.lens.elev = hex.elev.map((e, i) => hex.land[i] ? Math.max(e, 0) : null);
  for (const k of ['forest', 'farm', 'urban']) hex.lens[k] = hex[k].map((v, i) => hex.land[i] ? v : null);
  for (const k of ['food', 'prod', 'gold', 'sci', 'cult', 'faith']) hex.lens['y_' + k] = hex.yields[k].map((v, i) => hex.land[i] ? v : null);
  hex.wonder = {}; for (const w of world.wonders) if (w.hex != null) (hex.wonder[w.hex] = hex.wonder[w.hex] || []).push(w);
  hex.district = {}; for (const c of world.cities) for (const d of c.districts) if (d.hex != null) hex.district[d.hex] = Object.assign({ city: c.name }, d);
  hex.facility = {}; for (const f of world.facilities) (hex.facility[f.hex] = hex.facility[f.hex] || []).push(f);
  hex.isCenter = {}; for (const c of world.cities) hex.isCenter[c.center] = c;
  // lens ranges (2nd–98th percentile)
  for (const L of LENSES) {
    if (L.key === 'terrain' || L.cat) continue;
    const vals = hex.lens[L.key].filter(v => v != null && (!L.scale || L.scale !== 'log' || v > 0)).slice().sort((a, b) => a - b);
    if (!vals.length) continue;
    const q = p => vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1)))];
    L.lo = q(0.02); L.hi = q(0.98); if (L.scale === 'log') { L.lo = Math.max(L.lo, 1e-6); }
  }
}
function lensT(L, v) {
  if (v == null) return null;
  if (L.scale === 'log') { if (v <= 0) return 0; return (Math.log(v) - Math.log(L.lo)) / (Math.log(L.hi) - Math.log(L.lo) || 1); }
  return (v - L.lo) / ((L.hi - L.lo) || 1);
}
function srcText(key) { return (G.world.sources || {})[key] || ''; }
