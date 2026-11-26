// Boot
(async function () {
  try {
    await loadData();
  } catch (e) { document.getElementById('loadmsg').textContent = '데이터를 불러오지 못했습니다: ' + e.message; return; }
  initMap(); buildTopbar(); buildLensMenu(); buildSearch(); readHash(); renderLegend(); render();
  document.getElementById('loading').remove();
  document.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => { const k = b.dataset.toggle; G.toggles[k] = !G.toggles[k]; b.classList.toggle('on', G.toggles[k]); draw(); });
  document.getElementById('btnAdvisors').onclick = () => openAdvisors();
  document.getElementById('btnExplorer').onclick = () => openExplorer();
  document.getElementById('btnAlmanac').onclick = () => openAlmanac('sources');
  document.getElementById('btnHelp').onclick = () => openAlmanac('about');
  document.getElementById('modalclose').onclick = closeModal;
  document.getElementById('modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
  let hashT; const _draw = draw; window.draw = function () { _draw(); clearTimeout(hashT); hashT = setTimeout(updateHash, 400); };
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === 'Escape') { if (!document.getElementById('modal').classList.contains('hidden')) closeModal(); else { closeHex(); G.selCity = null; G.selUnit = null; draw(); } }
    if (e.key === 'l' || e.key === 'L') { const ks = LENSES.map(l => l.key); setLens(ks[(ks.indexOf(G.lens) + (e.shiftKey ? ks.length - 1 : 1)) % ks.length]); }
    if (e.key === 'r' || e.key === 'R') document.querySelector('[data-toggle=resources]').click();
    if (e.key === 'y' || e.key === 'Y') document.querySelector('[data-toggle=yields]').click();
  });
  let seen = false; try { seen = !!localStorage.getItem('kciv_seen'); localStorage.setItem('kciv_seen', '1'); } catch (e) {}
  if (!seen) openAlmanac('about');
})();
