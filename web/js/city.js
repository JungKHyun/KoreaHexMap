// City View
const OCC_KO = { occ_prof: ['관리자·전문가', '🧑‍🔬'], occ_office: ['사무직', '🧑‍💼'], occ_service: ['서비스·판매', '🧑‍🍳'], occ_farm: ['농림어업', '🧑‍🌾'], occ_craft: ['기능·기계조작', '🧑‍🔧'], occ_labor: ['단순노무', '🧹'] };
function natOcc() { const t = {}; for (const u of G.units) for (const k of Object.keys(OCC_KO).concat('occ_total')) t[k] = (t[k] || 0) + (u[k] || 0); return t; }

function openCity(id, tab = 'overview') {
  const c = G.cityById[id]; if (!c) return;
  G.selCity = id; G.selUnit = null; draw();
  const N = G.world.national, NI = G.world.national_ind, IN = G.world.industries;
  const share = (v, t) => t ? (100 * v / t) : 0;
  const tabs = { overview: '개요', districts: `특수지구 (${c.districts.length})`, citizens: '시민', industry: '산업', territory: `영토 (${c.units.length})` };
  const head = `<div class="mh" style="border-left:6px solid ${SIDO_COLORS[c.sido]}"><h2>${c.name === '서울' ? '⭐ ' : '🏛️ '}${esc(c.name)} <span style="font-size:15px;color:#9aa7b3">규모 ${citySize(c.pop)}</span></h2>
    <div class="sub">${esc(c.sido)} 문명 · 인구 ${fmtN(c.pop)}명 (전국 ${c.rank}위) · 면적 ${fmtN(c.area)}km² · 타일 ${c.tiles}칸${c.coastal ? ' · 해안 도시' : ''}</div></div>
    <div class="tabs">${Object.entries(tabs).map(([k, v]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('')}</div><div class="mb" id="cbody"></div>`;
  const pages = {
    overview: () => {
      const ys = [['food', '🌾 식량', c.food, N.food, fmtBig(c.food) + '명'], ['prod', '⚙️ 생산력', c.prod, N.prod, fmtBig(c.prod) + '명'], ['gold', '💰 금', c.grdp, N.grdp, fmtWon(c.grdp)], ['sci', '🔬 과학', c.sci, N.sci, fmtBig(c.sci) + '명'], ['cult', '🎭 문화', c.cult, N.cult, fmtBig(c.cult) + '명'], ['faith', '🙏 신앙', c.faith_n, N.faith_n, fmtBig(c.faith_n) + '명']];
      const popShare = share(c.pop, N.pop);
      const rows = ys.map(([k, n, v, t, txt]) => [n, share(v, t), `${txt} · ${share(v, t).toFixed(2)}%`, popShare]);
      const won = G.world.wonders.filter(w => w.hex != null && G.hex.city[w.hex] === c.id);
      const strong = ys.map(([k, n, v, t]) => [n, share(v, t) / popShare]).sort((a, b) => b[1] - a[1]);
      return `<div class="grid2"><div class="card"><h3>산출량 — 전국 대비 비중</h3>${bars(rows, { max: Math.max(...rows.map(r => r[1]), popShare) * 1.05 })}
        <div class="note">흰 선 = 인구 비중(${popShare.toFixed(2)}%). 막대가 흰 선을 넘으면 인구에 비해 그 산출이 강한 도시입니다. 가장 강한 분야: <b>${strong[0][0]}</b> (인구 대비 ${strong[0][1].toFixed(1)}배).</div></div>
        <div class="card"><h3>도시 한눈에</h3><div class="kv">
          <span>1인당 GRDP</span><span>${fmtN(c.grdp / c.pop * 100)}만원</span><span>사업체 종사자</span><span>${fmtN(c.workers)}명</span>
          <span>대학교 / 재학생</span><span>${fmtN(c.univ_n)}개 / ${fmtN(c.univ_students)}명</span><span>외국인주민</span><span>${fmtN(c.foreign_n)}명 (${share(c.foreign_n, c.pop).toFixed(1)}%)</span>
          <span>종교인구 비율</span><span>${c.faith.toFixed(1)}%</span><span>평균연령(인구가중)</span><span>${wavg(c, 'age_mean').toFixed(1)}세</span>
          <span>고령인구 비율</span><span>${wavg(c, 'aged').toFixed(1)}%</span><span>대졸 이상(25+)</span><span>${wavg(c, 'degree').toFixed(1)}%</span>
          <span>1인당 총급여</span><span>${fmtN(wavg(c, 'wage'))}만원</span><span>합계출산율</span><span>${wavg(c, 'tfr').toFixed(2)}</span></div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><h3>불가사의 (${won.length})</h3>${won.length ? won.map(w => `<div class="district"><div class="di">${w.icon}</div><div><b>${esc(w.name)}</b> <span class="chip">${esc(w.kind)}</span><div class="note">${esc(w.why)}</div></div></div>`).join('') : '<div class="note">이 도시 영토에는 불가사의가 없습니다.</div>'}</div>
        <div class="card"><h3>특수지구</h3>${c.districts.length ? c.districts.map(d => `<span class="chip" style="margin:2px">${d.icon} ${esc(d.name)}</span>`).join('') : '<div class="note">특화 업종이 뚜렷하지 않은 도시입니다.</div>'}
        <div style="margin-top:10px"><button class="linkbtn" onclick="closeModal();flyTo(${c.center},0.0035)">🗺️ 지도에서 보기</button></div></div></div>`;
    },
    districts: () => `<div class="card"><h3>특수지구 — 실제 산업 특화도로 결정</h3>${c.districts.length ? c.districts.map(d => `<div class="district"><div class="di">${d.icon}</div><div><b>${esc(d.name)}</b><div class="note">${esc(d.why)}</div></div></div>`).join('') : '<div class="note">입지계수 기준을 넘는 업종이 없습니다.</div>'}
      <div class="note" style="margin-top:10px">입지계수(LQ) = (도시의 업종 종사자 ÷ 도시 전체 종사자) ÷ (전국의 같은 비율). 1보다 크면 전국 평균보다 그 업종에 특화. 출처: ${esc(srcText('industry'))}</div></div>`,
    citizens: () => {
      const no = natOcc(), t = c.occ.occ_total || 1;
      const rows = Object.entries(OCC_KO).map(([k, [n, ic]]) => [`${ic} ${n}`, 100 * (c.occ[k] || 0) / t, `${(100 * (c.occ[k] || 0) / t).toFixed(1)}% (전국 ${(100 * no[k] / no.occ_total).toFixed(1)}%)`, 100 * no[k] / no.occ_total]);
      const prof = (c.occ.occ_prof || 0) / t, nprof = no.occ_prof / no.occ_total;
      // 20 citizen icons
      let icons = ''; const order = Object.keys(OCC_KO); let acc = 0;
      for (const k of order) { const n = Math.round(20 * (c.occ[k] || 0) / t + acc) - Math.round(acc); acc += 20 * (c.occ[k] || 0) / t - n; icons += `<span title="${OCC_KO[k][0]}">${OCC_KO[k][1].repeat(Math.max(0, n))}</span>`; }
      const top = rows.map((r, n) => [r[0], r[1] / r[3]]).sort((a, b) => b[1] - a[1])[0];
      return `<div class="grid2"><div class="card"><h3>시민 20명으로 본 ${esc(c.name)}</h3><div class="citizens">${icons}</div>
        <p class="quote">${esc(c.name)} 취업자 <b>${prof ? Math.round(1 / prof) : '—'}명 중 1명</b>이 관리자·전문가입니다 (전국 ${Math.round(1 / nprof)}명 중 1명). 전국 대비 가장 많은 직업군은 <b>${top[0]}</b> (${top[1].toFixed(2)}배).</p>
        <div class="note">${esc(srcText('occ_prof'))}</div></div><div class="card"><h3>직업 구성 (흰 선 = 전국)</h3>${bars(rows, { max: 45 })}</div></div>`;
    },
    industry: () => {
      const rows = Object.keys(c.ind).filter(k => k !== '0' && c.ind[k] > 0 && !(k.length === 1 && k === 'C')).map(k => [IN[k].replace(/^[A-Z]\./, ''), c.lq[k], k, c.ind[k]]).sort((a, b) => b[3] * Math.min(b[1], 4) - a[3] * Math.min(a[1], 4));
      return `<div class="card"><h3>업종별 종사자와 특화도 (상위 25)</h3><table class="tbl"><tr><th class="l">업종</th><th>종사자</th><th>도시 내 비중</th><th>특화도 LQ</th></tr>
        ${rows.slice(0, 25).map(r => `<tr><td class="l">${esc(r[0])}</td><td>${fmtN(r[3])}</td><td>${(100 * r[3] / c.ind['0']).toFixed(1)}%</td><td style="color:${r[1] >= 2 ? '#f2c94c' : r[1] >= 1.2 ? '#cfe3a0' : '#9aa7b3'}">${r[1].toFixed(2)}</td></tr>`).join('')}</table>
        <div class="note" style="margin-top:6px">${esc(srcText('industry'))}</div></div>`;
    },
    territory: () => {
      const us = c.units.map(code => G.unitByCode[code]).sort((a, b) => b.pop - a.pop);
      return `<div class="card"><h3>구성 시군구</h3><table class="tbl"><tr><th class="l">시군구</th><th>인구</th><th>면적 km²</th><th>GRDP</th><th>평균연령</th><th>1인당 총급여</th><th>대졸 이상</th><th></th></tr>
        ${us.map(u => `<tr><td class="l">${esc(u.name)}</td><td>${fmtN(u.pop)}</td><td>${fmtN(u.area, 1)}</td><td>${fmtWon(u.grdp)}</td><td>${fmtL('age_mean', u)}</td><td>${fmtL('wage', u)}</td><td>${fmtL('degree', u)}</td><td><button class="linkbtn" style="margin:0;padding:2px 8px" onclick="openExplorer('${u.code}')">탐색기</button></td></tr>`).join('')}</table></div>`;
    },
  };
  openModal(head, root => {
    const show = t => { root.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); root.querySelector('#cbody').innerHTML = pages[t](); };
    root.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.t)); show(tab);
  });
}
function wavg(c, key) { let a = 0, b = 0; for (const code of c.units) { const u = G.unitByCode[code]; if (u[key] != null) { a += u[key] * u.pop; b += u.pop; } } return b ? a / b : NaN; }
