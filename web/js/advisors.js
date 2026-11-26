// Advisors
function cityVal(c, key) {
  const direct = { gold: c.grdp, prod: c.prod, sci: c.sci, cult: c.cult, food: c.food, faith_n: c.faith_n, pop: c.pop };
  if (key in direct) return direct[key]; return wavg(c, key);
}
function forestShare(c) { const H = G.hex; let a = 0, b = 0; for (let i = 0; i < H.n; i++) if (H.land[i] && H.city[i] === c.id) { a += H.forest[i]; b++; } return b ? 100 * a / b : 0; }
function topN(arr, f, n = 12, desc = true) { return arr.filter(x => f(x) != null && !isNaN(f(x))).sort((a, b) => desc ? f(b) - f(a) : f(a) - f(b)).slice(0, n); }
function cityRows(list, f, fmt) { return list.map(c => [c.name, f(c), fmt(f(c)), null, () => openCity(c.id)]); }
function unitRows(list, f, fmt) { return list.map(u => [u.name + ' ' + (SIDO_SHORT[u.sido] || ''), f(u), fmt(f(u)), null, () => openExplorer(u.code)]); }

const ADVISORS = [
  { id: 'gold', face: '🧑‍💼', name: '경제 자문관', sub: '금 · GRDP', lens: 'y_gold', body() {
      const N = G.world.national, cs = G.cities, seoulArea = cs.filter(c => ['서울', '인천'].includes(c.name) || c.sido === '경기도');
      const cap = seoulArea.reduce((a, c) => a + c.grdp, 0) / N.grdp * 100, capPop = seoulArea.reduce((a, c) => a + c.pop, 0) / N.pop * 100;
      const pc = topN(G.units.filter(u => u.pop > 30000), u => u.grdp_pc, 1)[0];
      return { quote: `폐하, 우리 문명의 연간 생산은 <b>${fmtWon(N.grdp)}</b>입니다. 수도권(서울·인천·경기)이 인구의 ${capPop.toFixed(1)}%로 금의 <b>${cap.toFixed(1)}%</b>를 만듭니다. 1인당 생산이 가장 높은 곳은 <b>${esc(pc.name)}</b>(${fmtN(pc.grdp_pc)}만원) — 공장은 그곳에 있지만 일하는 사람은 이웃 도시에 사는 경우가 많습니다.`,
        charts: [['GRDP 상위 도시', cityRows(topN(cs, c => c.grdp), c => c.grdp, fmtWon)], ['1인당 GRDP 상위 시군구 (인구 3만+)', unitRows(topN(G.units.filter(u => u.pop > 30000), u => u.grdp_pc), u => u.grdp_pc, v => fmtN(v) + '만원')],
          ['아파트 평당가 상위 시군구 (최근 3개월 실거래)', unitRows(topN(G.units, u => u.apt_pyeong), u => u.apt_pyeong, v => fmtN(v) + '만원')], ['아파트 평당가 하위 시군구', unitRows(topN(G.units, u => u.apt_pyeong, 12, false), u => u.apt_pyeong, v => fmtN(v) + '만원')]] };
    } },
  { id: 'prod', face: '👷', name: '산업 자문관', sub: '생산력 · 제조업', lens: 'y_prod', body() {
      const cs = G.cities, d = []; for (const c of cs) for (const x of c.districts) if (x.type === 'industrial') d.push([c, x]);
      const t = topN(cs, c => c.prod, 1)[0];
      const byName = {}; d.forEach(([c, x]) => (byName[x.name] = byName[x.name] || []).push(c.name));
      return { quote: `생산력의 심장은 <b>${esc(t.name)}</b>입니다 — 광업·제조·건설 종사자 ${fmtN(t.prod)}명. 전국에 산업 특수지구가 <b>${d.length}곳</b> 있습니다. ${['반도체 밸리', '모터 시티', '조선소', '제철소'].filter(n => byName[n]).map(n => `<b>${n}</b>: ${byName[n].slice(0, 5).join('·')}`).join(' / ')}.`,
        charts: [['생산력 상위 도시', cityRows(topN(cs, c => c.prod), c => c.prod, v => fmtBig(v) + '명')], ['제조업 특화도(LQ) 상위 도시 (종사자 1만+)', cityRows(topN(cs.filter(c => c.workers > 10000), c => c.lq.C), c => c.lq.C, v => v.toFixed(2))]] };
    } },
  { id: 'sci', face: '🧑‍🔬', name: '과학 자문관', sub: '과학 · IT·연구', lens: 'y_sci', body() {
      const N = G.world.national, cs = G.cities, s = cs.find(c => c.name === '서울'), sn = cs.find(c => c.name === '성남시');
      const prof = topN(G.units.filter(u => u.prof_share != null), u => u.prof_share, 1)[0];
      return { quote: `과학 인력의 <b>${(100 * s.sci / N.sci).toFixed(0)}%</b>가 서울에 있습니다. 판교를 품은 성남은 인구 비중의 ${((sn.sci / N.sci) / (sn.pop / N.pop)).toFixed(1)}배에 달하는 과학을 냅니다. 시민 중 전문가 비율이 가장 높은 곳은 <b>${esc(prof.name)}</b>(${prof.prof_share.toFixed(1)}%)입니다.`,
        charts: [['과학 상위 도시', cityRows(topN(cs, c => c.sci), c => c.sci, v => fmtBig(v) + '명')], ['대졸 이상 비율 상위 시군구', unitRows(topN(G.units, u => u.degree), u => u.degree, v => v.toFixed(1) + '%')]] };
    } },
  { id: 'cult', face: '🎨', name: '문화 자문관', sub: '문화 · 불가사의', lens: 'y_cult', body() {
      const cs = G.cities, W = G.world.wonders, un = W.filter(w => w.kind === '문화유산').length;
      const byCity = {}; W.forEach(w => { if (w.hex != null) { const c = G.cityById[G.hex.city[w.hex]]; if (c) byCity[c.name] = (byCity[c.name] || 0) + 1; } });
      const best = Object.entries(byCity).sort((a, b) => b[1] - a[1])[0];
      return { quote: `우리 문명은 유네스코 세계유산 <b>${un}건</b>과 국립공원 23곳을 가졌습니다. 불가사의가 가장 많은 도시는 <b>${esc(best[0])}</b>(${best[1]}개)입니다. 예술·스포츠·여가 종사자는 ${fmtBig(G.world.national.cult)}명입니다.`,
        charts: [['문화 상위 도시', cityRows(topN(cs, c => c.cult), c => c.cult, v => fmtBig(v) + '명')], ['국립공원 연간 탐방객', W.filter(w => w.visitors).sort((a, b) => b.visitors - a.visitors).map(w => [w.name.replace(' 국립공원', ''), w.visitors, fmtBig(w.visitors) + '명', null, () => { closeModal(); G.sel = w.hex; flyTo(w.hex, 0.005); showHexInfo(w.hex); }])]] };
    } },
  { id: 'food', face: '🧑‍🌾', name: '농업 자문관', sub: '식량 · 농가', lens: 'y_food', body() {
      const cs = G.cities, N = G.world.national, ag = topN(G.units, u => u.aged, 1)[0];
      const rice = topN(G.units, u => u.farm_rice, 1)[0], fr = topN(G.units, u => u.farm_fruit, 1)[0];
      return { quote: `농가인구는 <b>${fmtBig(N.food)}명</b>, 전체 인구의 ${(100 * N.food / N.pop).toFixed(1)}%입니다. 벼농사 농가가 가장 많은 곳은 <b>${esc(rice.name)}</b>(${fmtN(rice.farm_rice)}호), 과수 농가는 <b>${esc(fr.name)}</b>(${fmtN(fr.farm_fruit)}호). 농촌은 늙어갑니다: <b>${esc(ag.name)}</b>은 주민의 ${ag.aged.toFixed(1)}%가 65세 이상입니다.`,
        charts: [['식량(농가인구) 상위 도시', cityRows(topN(cs, c => c.food), c => c.food, v => fmtBig(v) + '명')], ['벼농사 농가 상위 시군구', unitRows(topN(G.units, u => u.farm_rice), u => u.farm_rice, v => fmtN(v) + '호')]] };
    } },
  { id: 'pop', face: '👨‍👩‍👧', name: '인구 자문관', sub: '인구 · 출산 · 고령화', lens: 'density', body() {
      const N = G.world.national, cs = G.cities, tf = topN(G.units, u => u.tfr, 1)[0], tl = topN(G.units, u => u.tfr, 1, false)[0];
      const old = G.units.filter(u => u.aged >= 40).length;
      return { quote: `백성은 <b>${fmtN(N.pop)}명</b>. 합계출산율은 <b>${esc(tl.name)}</b> ${tl.tfr.toFixed(2)}명부터 <b>${esc(tf.name)}</b> ${tf.tfr.toFixed(2)}명까지 — 어느 곳도 인구를 유지하는 2.1명에 닿지 못합니다. 주민 40% 이상이 65세 이상인 시군구가 <b>${old}곳</b>입니다.`,
        charts: [['인구 상위 도시', cityRows(topN(cs, c => c.pop), c => c.pop, v => fmtBig(v) + '명')], ['합계출산율 상위 시군구', unitRows(topN(G.units, u => u.tfr), u => u.tfr, v => v.toFixed(2))], ['고령인구 비율 상위 시군구', unitRows(topN(G.units, u => u.aged), u => u.aged, v => v.toFixed(1) + '%')]] };
    } },
  { id: 'health', face: '🧑‍⚕️', name: '보건 자문관', sub: '의사 · 건강 · 행복', lens: 'selfhealth', body() {
      const d0 = topN(G.units, u => u.doctors, 1)[0], d1 = topN(G.units, u => u.doctors, 1, false)[0];
      return { quote: `의사는 고르게 퍼져 있지 않습니다. 인구 천 명당 의사가 <b>${esc(d0.name)}</b>에는 ${d0.doctors.toFixed(1)}명, <b>${esc(d1.name)}</b>에는 ${d1.doctors.toFixed(2)}명입니다. 스스로 건강하다고 느끼는 비율(쾌적도)은 렌즈로 확인하십시오.`,
        charts: [['인구 천명당 의사 상위', unitRows(topN(G.units, u => u.doctors), u => u.doctors, v => v.toFixed(2))], ['주관적 건강 인지율 상위', unitRows(topN(G.units, u => u.selfhealth), u => u.selfhealth, v => v.toFixed(1) + '%')], ['스트레스 인지율 상위', unitRows(topN(G.units, u => u.stress), u => u.stress, v => v.toFixed(1) + '%')]] };
    } },
  { id: 'faith', face: '🧘', name: '신앙 자문관', sub: '종교 · 신앙', lens: 'faith', body() {
      const N = G.world.national, cnt = {}; G.units.forEach(u => { if (u.rel_top) cnt[u.rel_top] = (cnt[u.rel_top] || 0) + 1; });
      const f = topN(G.units, u => u.faith, 1)[0];
      return { quote: `국민의 <b>${(100 * N.faith_n / N.pop).toFixed(1)}%</b>가 종교가 있다고 답했습니다. 시군구별 최대 종교: ${Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<b>${k}</b> ${v}곳`).join(', ')}. 대체로 영남은 불교, 호남·수도권은 개신교가 우세합니다. 신앙이 가장 깊은 곳은 <b>${esc(f.name)}</b>(${f.faith.toFixed(1)}%).`,
        charts: [['종교인구 비율 상위 시군구', unitRows(topN(G.units, u => u.faith), u => u.faith, v => v.toFixed(1) + '%')], ['신앙 상위 도시', cityRows(topN(G.cities, c => c.faith_n), c => c.faith_n, v => fmtBig(v) + '명')]] };
    } },
  { id: 'tour', face: '🧳', name: '관광 자문관', sub: '명소 · 축제 · 박물관', lens: 'poi_tour_n', body() {
      const sum = k => G.units.reduce((a, u) => a + (u[k] || 0), 0), t = topN(G.units, u => u.tour_n, 1)[0], f = topN(G.units, u => u.festival_n, 1)[0], m = topN(G.units, u => u.museum_n, 1)[0];
      return { quote: `한국관광공사가 꼽은 관광명소는 <b>${fmtN(sum('tour_n'))}곳</b>, 올해 열리는 지역 축제는 <b>${fmtN(sum('festival_n'))}건</b>입니다. 명소가 가장 많은 곳은 <b>${esc(t.name)}</b>(${fmtN(t.tour_n)}곳), 축제는 <b>${esc(f.name)}</b>(${f.festival_n}건), 박물관·미술관은 <b>${esc(m.name)}</b>(${m.museum_n}곳)입니다.`,
        charts: [['관광명소 상위 시군구', unitRows(topN(G.units, u => u.tour_n), u => u.tour_n, v => fmtN(v) + '곳')], ['2026 축제 상위 시군구', unitRows(topN(G.units, u => u.festival_n), u => u.festival_n, v => fmtN(v) + '건')],
          ['박물관·미술관 상위 시군구', unitRows(topN(G.units, u => u.museum_n), u => u.museum_n, v => fmtN(v) + '곳')], ['숙박시설 상위 시군구', unitRows(topN(G.units, u => u.lodging_n), u => u.lodging_n, v => fmtN(v) + '곳')]] };
    } },
  { id: 'env', face: '🌲', name: '환경 자문관', sub: '땅 · 대기 · 기후', lens: 'clim_temp', body() {
      const pm = topN(G.units, u => u.pm25, 1)[0], cs = G.cities, H = G.hex, hot = topN(G.units, u => u.clim_hot, 1)[0], cold = topN(G.units, u => u.clim_temp, 1, false)[0];
      let fo = 0, n = 0; for (let i = 0; i < H.n; i++) if (H.land[i]) { fo += H.forest[i]; n++; }
      return { quote: `국토의 약 <b>${(100 * fo / n).toFixed(0)}%</b>가 숲입니다(지적 임야 기준). 지금 이 순간 초미세먼지가 가장 짙은 곳은 <b>${esc(pm.name)}</b>(${pm.pm25.toFixed(0)}㎍/㎥)입니다 — 에어코리아 실시간 측정값 스냅숏입니다. 지난해(2025) 폭염이 가장 길었던 곳은 <b>${esc(hot.name)}</b>(${hot.clim_hot.toFixed(0)}일), 가장 추운 곳은 <b>${esc(cold.name)}</b>(연평균 ${cold.clim_temp.toFixed(1)}°C)입니다.`,
        charts: [['초미세먼지(실시간) 높은 시군구', unitRows(topN(G.units, u => u.pm25), u => u.pm25, v => v.toFixed(0) + '㎍/㎥')], ['숲이 가장 많은 도시', cityRows(topN(cs, forestShare), forestShare, v => v.toFixed(0) + '%')], ['폭염일수 2025 상위 시군구', unitRows(topN(G.units, u => u.clim_hot), u => u.clim_hot, v => v.toFixed(0) + '일')], ['연강수량 2025 상위 시군구', unitRows(topN(G.units, u => u.clim_rain), u => u.clim_rain, v => fmtN(v) + 'mm')]] };
    } },
];
function openAdvisors(id = 'gold') {
  const list = `<div class="advlist">${ADVISORS.map(a => `<button data-a="${a.id}"><span class="face">${a.face}</span><span>${a.name}<small>${a.sub}</small></span></button>`).join('')}
    <button data-x="1"><span class="face">🧭</span><span>탐험가<small>모든 지표 탐색기</small></span></button></div>`;
  openModal(`<div class="advisor">${list}<div style="overflow:auto"><div id="advbody"></div></div></div>`, root => {
    const show = aid => {
      const a = ADVISORS.find(x => x.id === aid) || ADVISORS[0]; root.querySelectorAll('.advlist button').forEach(b => b.classList.toggle('on', b.dataset.a === a.id));
      const B = a.body();
      root.querySelector('#advbody').innerHTML = `<div class="mh"><h2>${a.face} ${a.name}</h2><div class="sub">${a.sub}</div></div><div class="mb"><p class="quote">${B.quote}</p>
        <div class="grid2">${B.charts.map((ch, n) => `<div class="card" data-c="${n}"><h3>${ch[0]}</h3>${bars(ch[1])}</div>`).join('')}</div>
        <button class="linkbtn" id="advlens">🔍 ${LENS[a.lens].name} 렌즈로 지도 보기</button></div>`;
      B.charts.forEach((ch, n) => bindBars(root.querySelector(`.card[data-c="${n}"]`), ch[1]));
      root.querySelector('#advlens').onclick = () => { closeModal(); setLens(a.lens); };
    };
    root.querySelectorAll('.advlist button[data-a]').forEach(b => b.onclick = () => show(b.dataset.a));
    root.querySelector('.advlist button[data-x]').onclick = () => openExplorer();
    show(id);
  });
}
