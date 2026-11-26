// Panels, tooltip, lens menu, legend, search, modal
const TERRAIN_KO = { grassland: '초원(논벌)', plains: '평원(밭)', hills: '구릉', mountain: '산악', snow: '고산', coast: '연안', ocean: '바다' };
const FEATURE_KO = { forest: '숲', urban: '시가지', paddy: '논', farm: '밭', tidalflat: '갯벌', floodplain: '범람원(하천)' };
const YIELD_KO = { food: ['식량', '🌾', '농가인구'], prod: ['생산력', '⚙️', '광업·제조업·건설업 종사자'], gold: ['금', '💰', 'GRDP'], sci: ['과학', '🔬', '정보통신·전문과학기술 종사자'], cult: ['문화', '🎭', '예술·스포츠·여가 종사자'], faith: ['신앙', '🙏', '종교인구'] };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtYield(k, v) { return k === 'gold' ? fmtWon(v) : fmtBig(v) + (k === 'food' || k === 'faith' ? '명' : '명'); }

function buildTopbar() {
  const N = G.world.national, unemp = natAvg('unemp');
  const items = [
    ['pop', '👥', fmtBig(N.pop), `인구: 주민등록인구 ${fmtN(N.pop)}명 (행정안전부, 2026년 10월). 클릭하면 인구 자문관.`, 'pop'],
    ['food', '🌾', fmtBig(N.food), `식량: 농가인구 ${fmtN(N.food)}명 (농림어업조사 2024, 거주지 기준). 클릭하면 보고서.`, 'food'],
    ['prod', '⚙️', fmtBig(N.prod), `생산력: 광업·제조업·건설업 종사자 ${fmtN(N.prod)}명 (사업체노동실태현황 2024, 사업장 기준).`, 'prod'],
    ['gold', '💰', fmtWon(N.grdp), `금: 지역내총생산(GRDP) 합계 ${fmtWon(N.grdp)} (2023, 당해년가격, 시군구 합).`, 'gold'],
    ['sci', '🔬', fmtBig(N.sci), `과학: 정보통신업 + 전문·과학·기술서비스업 종사자 ${fmtN(N.sci)}명.`, 'sci'],
    ['cult', '🎭', fmtBig(N.cult), `문화: 예술·스포츠·여가 서비스업 종사자 ${fmtN(N.cult)}명.`, 'cult'],
    ['faith', '🙏', fmtBig(N.faith_n), `신앙: 종교가 있다고 답한 내국인 ${fmtN(N.faith_n)}명 (인구총조사 2025).`, 'faith'],
    ['unemp', '📉', unemp.toFixed(1) + '%', '실업률: 시군구 실업률의 인구가중 평균 (지역별고용조사 2026 상반기).', 'pop'],
  ];
  $('#yields').innerHTML = items.map(([k, ic, v, t]) => `<div class="yv" data-k="${k}" title="${esc(t)}"><span class="ic">${ic}</span>${v}</div>`).join('');
  $('#yields').querySelectorAll('.yv').forEach((el, n) => el.onclick = () => openAdvisors(items[n][4]));
}
function natAvg(key) { let a = 0, b = 0; for (const u of G.units) if (u[key] != null) { a += u[key] * u.pop; b += u.pop; } return b ? a / b : NaN; }

// ---------- tooltip ----------
function showTip(i, x, y) {
  const tip = $('#tooltip'); if (i < 0) { hideTip(); return; }
  const H = G.hex; let html;
  if (!H.land[i]) html = `<b>${TERRAIN_KO[H.terrain[i]]}</b>${H.resource[i] ? ' · ' + RES_ICON[H.resource[i].type] + ' ' + RES_NAME[H.resource[i].type] : ''}`;
  else {
    const u = G.units[H.unit[i]], c = G.cityById[H.city[i]];
    html = `<b>${esc(c ? c.name : '')}</b> <span style="color:#9aa7b3">${esc(u.sido)} ${esc(u.name)}</span><br>${TERRAIN_KO[H.terrain[i]]}${H.feature[i] ? ' · ' + FEATURE_KO[H.feature[i]] : ''} · 인구 ${fmtN(H.pop[i])}`;
    if (G.lens !== 'terrain') { const L = LENS[G.lens], v = H.lens[G.lens][i]; html += `<br>${L.name}: <b>${v == null ? '—' : L.cat ? v : L.fmt(v)}</b>`; }
    const w = H.wonder[i]; if (w) html += '<br>' + w.map(x => x.icon + ' ' + esc(x.name)).join('<br>');
    const d = H.district[i]; if (d) html += `<br>${d.icon} ${esc(d.name)}`;
  }
  tip.innerHTML = html; tip.classList.remove('hidden');
  const r = tip.getBoundingClientRect(); tip.style.left = Math.min(x + 16, innerWidth - r.width - 8) + 'px'; tip.style.top = Math.min(y + 16, innerHeight - r.height - 8) + 'px';
}
function hideTip() { $('#tooltip').classList.add('hidden'); }

// ---------- hex info panel ----------
function showHexInfo(i) {
  const P = $('#hexinfo'); if (i < 0) { P.classList.add('hidden'); return; }
  const H = G.hex;
  if (!H.land[i]) {
    const r = H.resource[i];
    P.innerHTML = `<div class="hd"><h3>${TERRAIN_KO[H.terrain[i]]}</h3><div class="sub">평균 수심 약 ${fmtN(-H.depth[i])}m (지형 타일 기준)</div><button class="x" onclick="closeHex()">✕</button></div>` +
      (r ? `<div class="sec"><h4>자원</h4>${RES_ICON[r.type]} ${RES_NAME[r.type]}<div class="note">${esc(r.why)}</div></div>` : '');
    P.classList.remove('hidden'); return;
  }
  const u = G.units[H.unit[i]], c = G.cityById[H.city[i]];
  let h = `<div class="hd"><h3>${TERRAIN_KO[H.terrain[i]]}${H.feature[i] ? ' · ' + FEATURE_KO[H.feature[i]] : ''}</h3>
    <div class="sub">${esc(u.sido)} ${esc(u.name)} · 도시: ${esc(c ? c.name : '')} · ${H.lat[i].toFixed(3)}°N ${H.lon[i].toFixed(3)}°E</div><button class="x" onclick="closeHex()">✕</button></div>`;
  h += `<div class="sec"><h4>타일 산출량 (시군구 실측값을 육각형에 배분)</h4><div class="kv">` +
    Object.entries(YIELD_KO).map(([k, [nm, ic, what]]) => `<span>${ic} ${nm} <small style="opacity:.6">${what}</small></span><span>${fmtYield(k, H.yields[k][i])}</span>`).join('') + `</div></div>`;
  h += `<div class="sec"><h4>땅</h4><div class="kv"><span>인구</span><span>${fmtN(H.pop[i])}명</span><span>인구밀도</span><span>${fmtN(H.lens.density[i])}명/km²</span>
    <span>평균 고도 / 기복</span><span>${fmtN(H.elev[i])}m / ${fmtN(H.relief[i])}m</span><span>육지 비율</span><span>${Math.round(H.landfrac[i] * 100)}%</span>
    <span>산림 · 농지(논) · 시가지</span><span>${Math.round(H.forest[i] * 100)}% · ${Math.round(H.farm[i] * 100)}% (${Math.round(H.paddy[i] * 100)}%) · ${Math.round(H.urban[i] * 100)}%</span></div></div>`;
  const extras = [];
  (H.wonder[i] || []).forEach(w => extras.push(`${w.icon} <b>${esc(w.name)}</b> <span class="chip">${esc(w.kind)}</span><div class="note">${esc(w.why)}</div>`));
  if (H.district[i]) { const d = H.district[i]; extras.push(`${d.icon} <b>${esc(d.name)}</b> <span class="chip">특수지구 · ${esc(d.city)}</span><div class="note">${esc(d.why)}</div>`); }
  if (H.resource[i]) { const r = H.resource[i]; extras.push(`${RES_ICON[r.type]} <b>${RES_NAME[r.type]}</b> <span class="chip">자원</span><div class="note">${esc(r.why)}</div>`); }
  (H.facility[i] || []).forEach(f => extras.push(`${f.type === 'plant' ? '⚡' : f.type === 'port' ? '⚓' : '✈️'} ${esc(f.name || '')} ${f.mw ? fmtN(f.mw) + ' MW' : ''}${f.passengers ? ' · 연 여객 ' + fmtBig(f.passengers) + '명' : ''}`));
  if (extras.length) h += `<div class="sec"><h4>이 타일에</h4>${extras.map(x => `<div style="margin:4px 0">${x}</div>`).join('')}</div>`;
  h += `<div class="sec"><h4>${esc(u.name)} 주요 지표</h4><div class="kv">` +
    [['인구', fmtN(u.pop) + '명'], ['평균연령', fmtL('age_mean', u)], ['고령인구', fmtL('aged', u)], ['1인당 총급여', fmtL('wage', u)], ['GRDP', fmtWon(u.grdp)], ['대졸 이상(25+)', fmtL('degree', u)], ['고용률', fmtL('employ', u)], ['신앙', fmtL('faith', u)], ['최대 종교', u.rel_top || '—'], ['아파트 시세', fmtL('apt_pyeong', u)], ['관광명소', fmtN(u.tour_n || 0) + '곳'], ['연평균기온', fmtL('clim_temp', u)], ['초미세먼지(실시간)', fmtL('pm25', u)], ['현재 기온', fmtL('temp', u)]]
      .map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('') + `</div>
    <button class="linkbtn" onclick="openCity(${H.city[i]})">🏛️ ${esc(c ? c.name : '')} 도시 화면</button>
    <button class="linkbtn" onclick="openExplorer('${u.code}')">🧭 탐색기에서 보기</button></div>`;
  P.innerHTML = h; P.classList.remove('hidden');
}
function fmtL(key, u) { const v = u[key]; if (v == null) return '—'; const L = LENS[key]; return L && L.fmt ? L.fmt(v) : fmtN(v, 1); }
function closeHex() { $('#hexinfo').classList.add('hidden'); G.sel = null; draw(); }

// ---------- lenses ----------
function setLens(key) {
  G.lens = key; document.querySelectorAll('#lensbar .lens').forEach(b => b.classList.toggle('on', b.dataset.lens === key || (b.id === 'lensMore' && !['terrain', 'density', 'wage', 'degree'].includes(key))));
  document.querySelectorAll('#lensmenu button').forEach(b => b.classList.toggle('on', b.dataset.lens === key));
  renderLegend(); draw(); updateHash();
}
function buildLensMenu() {
  const groups = {}; for (const L of LENSES) (groups[L.group] = groups[L.group] || []).push(L);
  $('#lensmenu').innerHTML = Object.entries(groups).map(([g, ls]) => `<h4>${g}</h4><div class="lg">${ls.map(L => `<button data-lens="${L.key}">${L.name}<small>${esc(L.unit || (L.cat ? '범주' : ''))}</small></button>`).join('')}</div>`).join('') +
    `<div class="note" style="margin-top:8px">L 키로 렌즈 순환 · 색은 육각형 값의 2~98백분위에 맞춥니다.</div>`;
  $('#lensmenu').querySelectorAll('button').forEach(b => b.onclick = () => { setLens(b.dataset.lens); $('#lensmenu').classList.add('hidden'); });
  document.querySelectorAll('#lensbar .lens[data-lens]').forEach(b => b.onclick = () => setLens(b.dataset.lens));
  $('#lensMore').onclick = e => { e.stopPropagation(); $('#lensmenu').classList.toggle('hidden'); };
  document.addEventListener('click', e => { if (!e.target.closest('#lensmenu') && e.target.id !== 'lensMore') $('#lensmenu').classList.add('hidden'); });
}
function renderLegend() {
  const el = $('#legend'), L = LENS[G.lens];
  if (G.lens === 'terrain') {
    el.innerHTML = `<h4>지형</h4><div class="cats">${Object.entries({ '초원(논벌)': TERRAIN_COL.grassland, '평원(밭)': TERRAIN_COL.plains, '구릉': TERRAIN_COL.hills, '숲': FEATURE_COL.forest, '산악': TERRAIN_COL.mountain, '시가지': FEATURE_COL.urban, '갯벌': FEATURE_COL.tidalflat, '연안': TERRAIN_COL.coast })
      .map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div><div class="desc" style="margin-top:6px">${esc(L.desc)} 테두리 색 = 시·도(문명), 점선 = 도시 경계.</div>`;
  } else if (L.cat) {
    el.innerHTML = `<h4>${L.name}</h4><div class="desc">${esc(L.desc || srcText(L.src))}</div><div class="cats">${Object.entries(L.cat).map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;
  } else {
    const stops = Array.from({ length: 11 }, (_, k) => rampColor(L.ramp, k / 10)).join(',');
    const mid = L.scale === 'log' ? Math.sqrt(L.lo * L.hi) : (L.lo + L.hi) / 2;
    el.innerHTML = `<h4>${L.name} <small style="color:#9aa7b3">(${esc(L.unit || '')})</small></h4><div class="desc">${esc(L.desc ? L.desc + ' ' : '')}${esc(srcText(L.src))}</div>
      <div class="bar" style="background:linear-gradient(90deg,${stops})"></div><div class="ticks"><span>${L.fmt(L.lo)}</span><span>${L.fmt(mid)}</span><span>${L.fmt(L.hi)}</span></div>`;
  }
  el.classList.remove('hidden');
}

// ---------- search ----------
function buildSearch() {
  const inp = $('#search'), box = $('#searchres');
  const items = [...G.cities.map(c => ({ t: c.name, s: c.sido + ' · 도시 · 인구 ' + fmtBig(c.pop), go: () => { flyTo(c.center, 0.0025); openCity(c.id); } })),
    ...G.units.map(u => ({ t: u.name, s: u.sido + ' · 시군구', go: () => { const i = G.hex.unit.findIndex(x => G.units[x] && G.units[x].code === u.code); G.selUnit = G.units.indexOf(u); if (i >= 0) flyTo(i, 0.004); } })),
    ...G.world.wonders.filter(w => w.hex != null).map(w => ({ t: w.name, s: w.icon + ' ' + w.kind, go: () => { G.sel = w.hex; flyTo(w.hex, 0.006); showHexInfo(w.hex); } }))];
  inp.oninput = () => {
    const q = inp.value.trim(); if (!q) { box.style.display = 'none'; return; }
    const res = items.filter(x => x.t.includes(q)).slice(0, 14);
    box.innerHTML = res.map((x, n) => `<div data-n="${n}"><b>${esc(x.t)}</b> <small style="color:#9aa7b3">${esc(x.s)}</small></div>`).join('') || '<div>결과 없음</div>';
    box.style.display = 'block'; box.querySelectorAll('div[data-n]').forEach(d => d.onclick = () => { res[d.dataset.n].go(); box.style.display = 'none'; inp.value = ''; });
  };
  inp.onkeydown = e => { if (e.key === 'Enter') { const f = box.querySelector('div[data-n]'); if (f) f.click(); } if (e.key === 'Escape') { box.style.display = 'none'; inp.blur(); } };
}

// ---------- modal ----------
function openModal(html, onReady) { $('#modalbody').innerHTML = html; $('#modal').classList.remove('hidden'); if (onReady) onReady($('#modalbody')); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modalbody').innerHTML = ''; updateHash(); }

function bars(rows, opts = {}) { // rows: [label, value, text, natMark?, onclick]
  const max = opts.max || Math.max(...rows.map(r => r[1] || 0), 1e-9);
  return `<div class="bars">${rows.map((r, n) => `<div class="b ${r[4] ? 'click' : ''}" data-n="${n}"><span>${esc(r[0])}</span><div class="t"><i style="width:${Math.max(0, (r[1] || 0) / max * 100)}%;background:${opts.color || 'var(--gold)'}"></i>${r[3] != null ? `<em style="left:${r[3] / max * 100}%"></em>` : ''}</div><span class="v">${r[2]}</span></div>`).join('')}</div>`;
}
function bindBars(root, rows) { root.querySelectorAll('.bars .b.click').forEach(el => { const r = rows[+el.dataset.n]; if (r && r[4]) el.onclick = r[4]; }); }

// ---------- almanac / help ----------
function openAlmanac(tab = 'about') {
  const S = G.world.sources;
  const tabs = { about: '이 지도에 대하여', yields: '산출량', terrain: '지형', lenses: '렌즈', resources: '자원·불가사의', sources: '출처' };
  const body = {
    about: `<div class="doc"><h3>대한민국을 문명 지도로</h3><p>실제 공공데이터로 대한민국을 육각형 지도로 옮겼습니다. 육각형 하나는 반지름 3km(면적 약 23km²)이고, 육지 4,800여 칸이 있습니다. 모든 숫자는 국가통계포털(KOSIS), 공공데이터포털(data.go.kr), 행정동 경계, 위성 고도자료, OpenStreetMap에서 왔습니다.</p>
      <p>데이터는 게임의 말로 번역됩니다. <b>금</b>은 GRDP, <b>생산력</b>은 제조·건설·광업 종사자, <b>과학</b>은 IT·연구 종사자, <b>식량</b>은 농가인구입니다. 도시의 <b>특수지구</b>는 실제 산업 특화도(입지계수, LQ)로 정해집니다. 울산에는 조선소·모터 시티·정유 단지가, 화성·용인·평택에는 반도체 밸리가, 포항에는 제철소가 들어섭니다. <b>시민</b>은 실제 직업 구성입니다.</p>
      <p><b>문명 = 시·도.</b> 17개 광역자치단체가 각자의 색을 가진 문명이고, 도시는 시·군(광역시는 하나의 도시)입니다. 2026년 10월 행정구역(인천 제물포구·영종구·서해구·검단구, 화성시 4개 구, 전남광주통합특별시)을 따릅니다.</p>
      <h3>조작</h3><ul><li>드래그로 이동, 휠로 확대/축소. 도시 깃발을 누르면 도시 화면.</li><li>육각형을 누르면 타일 정보. <code>L</code> 렌즈 순환, <code>R</code> 자원, <code>Y</code> 산출량, <code>Esc</code> 닫기.</li><li>👑 자문관: 9명의 자문관이 분야별 순위와 조언을 줍니다. 🧭 탐색기: 256개 시군구의 모든 지표를 표와 산점도로.</li></ul>
      <h3>한계</h3><ul><li>시군구 값은 육각형 안에서 인구·지목 면적 비율로 나눈 추정치입니다. 육각형 하나의 숫자를 실측값으로 읽으면 안 됩니다.</li><li>서로 다른 연도(2023~2026)의 통계가 섞여 있습니다. 각 렌즈 설명에 기준 연도를 적었습니다.</li><li>군사시설은 넣지 않았습니다. 북한 지역은 데이터가 없어 바다처럼 비워 두었습니다.</li><li>본 지도는 국가통계포털 데이터를 활용한 비공식 시각화이며, 해석은 참고용입니다.</li></ul></div>`,
    yields: `<div class="doc"><h3>여섯 가지 산출량</h3><ul>${Object.entries(YIELD_KO).map(([k, [n, ic, w]]) => `<li>${ic} <b>${n}</b> = ${w}</li>`).join('')}</ul>
      <p>시군구 합계를 육각형에 나눌 때: 식량은 농지(논·밭) 면적에, 신앙은 인구에, 나머지(생산력·금·과학·문화)는 인구 50% + 시가지 면적 50%에 비례합니다. 지도를 확대하면 각 타일 위에 0~9 단계 아이콘이 보이는데, 전국 중앙값 타일을 2로 놓은 로그 단계입니다.</p>
      <p>${esc(S.workers)}<br>${esc(S.grdp)}<br>${esc(S.farm_pop)}<br>${esc(S.faith)}</p></div>`,
    terrain: `<div class="doc"><h3>지형 분류</h3><ul><li><b>산악/고산</b>: 평균 고도 650m 이상, 또는 기복 500m+이면서 평균 420m 이상, 또는 최고점 1,350m 이상. 최고점 1,500m 이상은 눈 덮인 고산.</li><li><b>구릉</b>: 기복(90-10 백분위 고도차) 170m 이상 또는 평균 230m 이상.</li><li><b>초원/평원</b>: 그 밖의 평지. 논이 밭보다 많으면 초원(논벌), 아니면 평원.</li></ul>
      <h3>지형물</h3><p>국토교통부 지적통계(2025)의 시군구별 지목 면적을 육각형에 배분했습니다. 대지·공장·도로 등 개발지는 인구밀도가 높은 칸부터, 임야는 기복이 큰 칸부터, 논은 평탄한 저지대부터 채웁니다. 시가지 30% 이상 또는 인구밀도 2,500명/km² 이상은 <b>시가지</b>, 산림 45~60% 이상은 <b>숲</b>, 서·남해안 저지대의 육지 비율 65% 미만 칸은 <b>갯벌</b>, 하천·저수지 12% 이상인 저지대는 <b>범람원</b>입니다.</p>
      <p>고도: AWS Terrain Tiles (Terrarium, SRTM 기반, zoom 9), 육각형당 37개 지점 표본.<br>경계: ${esc(SRC_BOUND)}</p></div>`,
    lenses: `<div class="doc"><h3>렌즈 ${LENSES.length - 1}종</h3><ul>${LENSES.filter(l => l.key !== 'terrain').map(l => `<li><b>${l.name}</b> — ${esc(l.desc || '')} ${esc(srcText(l.src))}</li>`).join('')}</ul></div>`,
    resources: `<div class="doc"><h3>자원</h3><ul><li>🌾 쌀·🍎 과일·🥬 채소·🐄 소: 품목별 농가수 전국 상위 시군구의 대표 농지 칸 (농림어업조사 2024)</li><li>⛓️ 철강·💾 실리콘·🛢️ 석유·⚗️ 화학·🚢 선박·🚗 자동차·🪨 석재: 해당 업종 종사자 전국 상위 시군구 (사업체노동실태현황 2024)</li><li>☢️ 우라늄·⚫ 석탄: OpenStreetMap 원자력·석탄화력 발전소 위치</li><li>🐟 어장: OSM 항구 옆 바다 칸</li></ul>
      <h3>불가사의 선정 규칙</h3><ul><li>🏛️ 유네스코 세계유산 17건 (2025년 반구천의 암각화까지)</li><li>⛰️ 국립공원 23곳: 연간 탐방객 상위 8곳은 자연경관 불가사의 (${esc(S.parks || '')})</li><li>📚 연구중심대학: 서울대·KAIST·GIST·DGIST·UNIST·POSTECH</li><li>✈️ 인천국제공항: 공항별 여객 1위 (${esc(S.airports || '')})</li><li>⚛️ 최대 발전소: OSM 설비용량 최대</li></ul>
      <h3>특수지구 선정 규칙</h3><p>도시(시·군, 광역시는 통합)의 업종별 종사자 비중을 전국 비중으로 나눈 입지계수(LQ)를 씁니다. 제조업 세부업종 LQ 2.0 이상·종사자 1,500명 이상이면 산업단지(세부 이름: 반도체 밸리, 모터 시티, 조선소, 제철소…), 정보통신+전문과학 LQ 1.3 이상이면 캠퍼스, 금융 LQ 1.4 이상이면 금융가, 예술·여가 LQ 1.4면 문화지구, 숙박·음식 LQ 1.35면 관광지구, 해안 도시의 운수 LQ 1.3이면 항만입니다.</p></div>`,
    sources: `<div class="doc"><h3>데이터 출처 (${Object.keys(S).length}개 항목)</h3><ul>${Object.entries(S).map(([k, v]) => `<li><code>${esc(k)}</code> ${esc(v)}</li>`).join('')}<li><code>boundary</code> ${esc(SRC_BOUND)}</li><li><code>elevation</code> AWS Open Data Terrain Tiles (Mapzen, SRTM·GMTED 등)</li><li><code>dong_pop</code> 행정안전부 읍면동별 주민등록인구 2026.10 (KOSIS DT_1B04005N)</li></ul>
      <p>KOSIS 데이터는 KOSIS OpenAPI와 kosis MCP로 찾고 받았습니다. 공공데이터포털(data.go.kr) API로는 실시간 초미세먼지·기온, 측정소 좌표, 기상청 ASOS 2025년 기후, 아파트 매매 실거래, 한국관광공사 관광정보(관광지·음식점·숙박·레포츠·문화시설), 관광지·박물관미술관·문화축제·도시공원 표준데이터를 받았습니다.</p></div>`,
  };
  const html = `<div class="mh"><h2>📜 연감</h2><div class="sub">모든 숫자의 의미와 출처</div></div><div class="tabs">${Object.entries(tabs).map(([k, v]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('')}</div><div class="mb" id="almbody">${body[tab]}</div>`;
  openModal(html, root => root.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { root.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); root.querySelector('#almbody').innerHTML = body[b.dataset.t]; }));
}
const SRC_BOUND = '행정동 경계 vuski/admdongkor ver20261001 (행정안전부·통계청 자료 기반), 256개 시군구로 병합';

function updateHash() {
  const c = MAP.cam; const p = new URLSearchParams({ lens: G.lens, x: Math.round(c.x), y: Math.round(c.y), z: c.s.toFixed(6) });
  try { history.replaceState(null, '', '#' + p.toString()); } catch (e) {}
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('x') && +p.get('z') > 0) { MAP.cam.x = +p.get('x'); MAP.cam.y = +p.get('y'); MAP.cam.s = +p.get('z'); }
  if (p.get('lens') && LENS[p.get('lens')]) setLens(p.get('lens'));
}
