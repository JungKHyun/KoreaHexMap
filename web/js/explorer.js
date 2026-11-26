// Explorer: any column for all 256 시군구 as a table + scatter plot, linked to the map
const COL_KO = {
  pop: '인구', area: '면적(km²)', density: '인구밀도(명/km²)', grdp: 'GRDP(백만원)', grdp_pc: '1인당 GRDP(만원)', age_mean: '평균연령', aged: '고령인구비율(%)', youth: '청년인구비율(%)', tfr: '합계출산율',
  foreign: '외국인주민 비율(%)', foreign_n: '외국인주민 수', single_hh: '1인가구비율(%)', fin_indep: '재정자립도(%)', employ: '고용률(%)', unemp: '실업률(%)', doctors: '천명당 의사', beds: '천명당 병상',
  univ_n: '대학교 수', univ_students: '대학 재학생', culture_fac: '문화기반시설', cars: '1인당 자동차', home_own: '주택소유율(%)', old_house: '노후주택비율(%)', vacant: '빈집비율(%)',
  farm_hh: '농가수', farm_rice: '벼농가', farm_veg: '채소농가', farm_fruit: '과수농가', farm_live: '축산농가', farm_pop: '농가인구(식량)', stress: '스트레스인지율(%)', selfhealth: '주관적건강인지율(%)',
  smoking: '흡연율(%)', suicide: '자살률(/10만)', fire: '화재(/만명)', degree: '대졸이상 비율 25+(%)', faith: '종교인구 비율(%)', rel_buddhist: '불교 신자', rel_protestant: '개신교 신자', rel_catholic: '천주교 신자',
  wage: '1인당 총급여(만원)', workers: '사업체 종사자', prod: '생산력(광·제조·건설 종사자)', sci: '과학(정보통신·전문과학 종사자)', cult: '문화(예술·여가 종사자)', prof_share: '전문직 비율(%)',
  occ_prof: '관리자·전문가(천명)', occ_craft: '기능·기계조작(천명)', occ_labor: '단순노무(천명)', pm25: '초미세먼지 실시간(㎍/㎥)', temp: '현재기온(°C)',
  apt_pyeong: '아파트 평당가(만원)', apt_n: '아파트 매매 건수(3개월)', park_pc: '1인당 도시공원(㎡)', park_n: '도시공원 수', tour_n: '관광명소 수', food_n: '맛집(관광공사) 수',
  lodging_n: '숙박시설 수', leisure_n: '레포츠 시설 수', cultsite_n: '문화시설 수', museum_n: '박물관·미술관 수', festival_n: '2026 축제 수', resort_n: '지정 관광지·관광단지',
  clim_temp: '연평균기온 2025(°C)', clim_rain: '연강수량 2025(mm)', clim_hot: '폭염일수 2025', clim_frost: '결빙일수 2025', clim_sun: '일조시간 2025(h)',
};
const EXP = { x: 'age_mean', y: 'tfr', sort: 'pop', desc: true, logx: false, logy: false };
function expCols() {
  const cols = Object.keys(COL_KO).filter(k => G.units.some(u => typeof u[k] === 'number'));
  const ind = Object.entries(G.world.industries).filter(([k]) => k !== '0').map(([k, v]) => ['ind:' + k, '종사자: ' + v.replace(/^[A-Z]\./, '')]);
  return [...cols.map(k => [k, COL_KO[k]]), ...ind];
}
function uval(u, k) { if (k.startsWith('ind:')) return u.ind[k.slice(4)]; if (k === 'density') return u.pop / Math.max(u.area, .01); return u[k]; }
function openExplorer(code) {
  const cols = expCols(), opt = sel => cols.map(([k, n]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
  if (code) G.selUnit = G.units.findIndex(u => u.code === code);
  const html = `<div class="explorer"><div class="ctl"><b style="color:var(--gold2);font-size:15px">🧭 탐색기</b> <span class="note">256개 시군구 · 아무 열이나 고르세요</span>
     <span style="margin-left:12px">X <select id="ex">${opt(EXP.x)}</select> <label><input type="checkbox" id="lx" ${EXP.logx ? 'checked' : ''}>로그</label></span>
     <span>Y <select id="ey">${opt(EXP.y)}</select> <label><input type="checkbox" id="ly" ${EXP.logy ? 'checked' : ''}>로그</label></span>
     <span id="corr" class="note"></span><button class="linkbtn" id="exmap" style="margin:0 0 0 auto">🗺️ 선택 지역을 지도에서</button></div>
     <div class="body"><div class="tw"><table class="tbl" id="extbl"></table></div><div class="sw"><canvas id="exsc" width="450" height="420"></canvas><div id="exinfo" class="note"></div></div></div></div>`;
  openModal(html, root => {
    const rerender = () => { renderTable(root); renderScatter(root); };
    root.querySelector('#ex').onchange = e => { EXP.x = e.target.value; rerender(); };
    root.querySelector('#ey').onchange = e => { EXP.y = e.target.value; rerender(); };
    root.querySelector('#lx').onchange = e => { EXP.logx = e.target.checked; renderScatter(root); };
    root.querySelector('#ly').onchange = e => { EXP.logy = e.target.checked; renderScatter(root); };
    root.querySelector('#exmap').onclick = () => { if (G.selUnit == null || G.selUnit < 0) return; const i = G.hex.unit.indexOf(G.selUnit); const u = G.units[G.selUnit]; let best = -1, bp = -1; for (let j = 0; j < G.hex.n; j++) if (G.hex.unit[j] === G.selUnit && G.hex.pop[j] > bp) { bp = G.hex.pop[j]; best = j; } closeModal(); G.selCity = null; flyTo(best >= 0 ? best : i, 0.004); draw(); };
    rerender();
  });
}
function renderTable(root) {
  const t = root.querySelector('#extbl'), cols = [['name', '시군구'], ['sido', '시도'], ['pop', '인구'], [EXP.x, colName(EXP.x)], [EXP.y, colName(EXP.y)]];
  const rows = G.units.map((u, n) => [n, u]).filter(([, u]) => true);
  const sk = EXP.sort;
  rows.sort((a, b) => { const va = sk === 'name' || sk === 'sido' ? a[1][sk] : uval(a[1], sk), vb = sk === 'name' || sk === 'sido' ? b[1][sk] : uval(b[1], sk); if (va == null) return 1; if (vb == null) return -1; return (va > vb ? 1 : va < vb ? -1 : 0) * (EXP.desc ? -1 : 1); });
  t.innerHTML = `<tr>${cols.map(([k, n]) => `<th class="${k === 'name' || k === 'sido' ? 'l' : ''}" data-k="${k}">${esc(n)}${EXP.sort === k ? (EXP.desc ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr>` +
    rows.map(([n, u]) => `<tr data-n="${n}" class="${n === G.selUnit ? 'sel' : ''}"><td class="l">${esc(u.name)}</td><td class="l">${esc(SIDO_SHORT[u.sido] || u.sido)}</td><td>${fmtN(u.pop)}</td><td>${fmtV(uval(u, EXP.x))}</td><td>${fmtV(uval(u, EXP.y))}</td></tr>`).join('');
  t.querySelectorAll('th').forEach(th => th.onclick = () => { if (EXP.sort === th.dataset.k) EXP.desc = !EXP.desc; else { EXP.sort = th.dataset.k; EXP.desc = true; } renderTable(root); });
  t.querySelectorAll('tr[data-n]').forEach(tr => tr.onclick = () => { G.selUnit = +tr.dataset.n; renderTable(root); renderScatter(root); });
  const s = t.querySelector('tr.sel'); if (s && !root._scrolled) { s.scrollIntoView({ block: 'center' }); root._scrolled = true; }
}
function colName(k) { const c = expCols().find(x => x[0] === k); return c ? c[1] : k; }
function fmtV(v) { if (v == null || isNaN(v)) return '—'; return Math.abs(v) >= 100 ? fmtN(v) : fmtN(v, 2); }
function renderScatter(root) {
  const cv = root.querySelector('#exsc'), ctx = cv.getContext('2d'), W = cv.width, Hh = cv.height, m = { l: 52, r: 12, t: 12, b: 40 };
  const pts = G.units.map((u, n) => ({ n, u, x: uval(u, EXP.x), y: uval(u, EXP.y) })).filter(p => p.x != null && p.y != null && !isNaN(p.x) && !isNaN(p.y) && (!EXP.logx || p.x > 0) && (!EXP.logy || p.y > 0));
  const tx = v => EXP.logx ? Math.log10(v) : v, ty = v => EXP.logy ? Math.log10(v) : v;
  const xs = pts.map(p => tx(p.x)), ys = pts.map(p => ty(p.y));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = v => m.l + (tx(v) - x0) / ((x1 - x0) || 1) * (W - m.l - m.r), Y = v => Hh - m.b - (ty(v) - y0) / ((y1 - y0) || 1) * (Hh - m.t - m.b);
  ctx.clearRect(0, 0, W, Hh); ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.fillStyle = '#9aa7b3'; ctx.font = '10px sans-serif';
  for (let k = 0; k <= 4; k++) {
    const gx = x0 + (x1 - x0) * k / 4, gy = y0 + (y1 - y0) * k / 4, px = m.l + (W - m.l - m.r) * k / 4, py = Hh - m.b - (Hh - m.t - m.b) * k / 4;
    ctx.beginPath(); ctx.moveTo(px, m.t); ctx.lineTo(px, Hh - m.b); ctx.moveTo(m.l, py); ctx.lineTo(W - m.r, py); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(fmtV(EXP.logx ? 10 ** gx : gx), px, Hh - m.b + 13); ctx.textAlign = 'right'; ctx.fillText(fmtV(EXP.logy ? 10 ** gy : gy), m.l - 4, py + 3);
  }
  ctx.fillStyle = '#e8cf8f'; ctx.textAlign = 'center'; ctx.font = '11px sans-serif'; ctx.fillText(colName(EXP.x), (W + m.l) / 2, Hh - 6);
  ctx.save(); ctx.translate(12, (Hh - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(colName(EXP.y), 0, 0); ctx.restore();
  for (const p of pts) { const r = 2 + Math.sqrt(p.u.pop / 1e5) * 2.2; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, 7); ctx.fillStyle = SIDO_COLORS[p.u.sido] || '#999'; ctx.globalAlpha = .75; ctx.fill(); ctx.globalAlpha = 1; }
  const s = pts.find(p => p.n === G.selUnit);
  if (s) { ctx.beginPath(); ctx.arc(X(s.x), Y(s.y), 9, 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(s.u.name, X(s.x) + 11, Y(s.y) - 6); }
  // correlation (pop-unweighted Pearson on transformed values)
  const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (let k = 0; k < n; k++) { sxy += (xs[k] - mx) * (ys[k] - my); sxx += (xs[k] - mx) ** 2; syy += (ys[k] - my) ** 2; }
  root.querySelector('#corr').textContent = `상관계수 r = ${(sxy / Math.sqrt(sxx * syy)).toFixed(2)} (n=${n})`;
  const info = root.querySelector('#exinfo');
  info.innerHTML = s ? `<b style="color:#e8cf8f">${esc(s.u.sido)} ${esc(s.u.name)}</b> · ${esc(colName(EXP.x))} ${fmtV(s.x)} · ${esc(colName(EXP.y))} ${fmtV(s.y)}` : '점을 클릭하면 선택됩니다. 원 크기 = 인구, 색 = 시도.';
  cv.onmousemove = e => { const r = cv.getBoundingClientRect(), mxp = (e.clientX - r.left) * W / r.width, myp = (e.clientY - r.top) * Hh / r.height; const h = pts.find(p => Math.hypot(X(p.x) - mxp, Y(p.y) - myp) < 6); cv.title = h ? `${h.u.name} (${SIDO_SHORT[h.u.sido]}) — ${fmtV(h.x)}, ${fmtV(h.y)}` : ''; cv.style.cursor = h ? 'pointer' : 'default'; };
  cv.onclick = e => { const r = cv.getBoundingClientRect(), mxp = (e.clientX - r.left) * W / r.width, myp = (e.clientY - r.top) * Hh / r.height; let best = null, bd = 12; for (const p of pts) { const d = Math.hypot(X(p.x) - mxp, Y(p.y) - myp); if (d < bd) { bd = d; best = p; } } if (best) { G.selUnit = best.n; root._scrolled = false; renderTable(root); renderScatter(root); } };
}
