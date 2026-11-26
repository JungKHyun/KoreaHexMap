// Hex map renderer (canvas 2D). World units = metres in EPSG:5179; north is up.
const MAP = { cv: null, ctx: null, w: 0, h: 0, dpr: 1, cam: { x: 0, y: 0, s: 0.0005 }, banners: [], dirty: true, hover: -1 };
const S3 = Math.sqrt(3);
const TERRAIN_COL = { grassland: '#6e9a3c', plains: '#b3a45b', hills: '#7f9446', mountain: '#857563', snow: '#dde4e8', coast: '#3a88b5', ocean: '#1e5a88' };
const FEATURE_COL = { forest: '#3d6a2b', urban: '#8c877c', paddy: '#8dbf52', farm: '#c4b15c', tidalflat: '#8a8371', floodplain: '#78a84a' };
const RES_ICON = { rice: '🌾', fruit: '🍎', veg: '🥬', cattle: '🐄', fish: '🐟', iron: '⛓️', silicon: '💾', oil: '🛢️', chemicals: '⚗️', ships: '🚢', cars: '🚗', stone: '🪨', uranium: '☢️', coal: '⚫' };
const RES_NAME = { rice: '쌀', fruit: '과일', veg: '채소', cattle: '소(축산)', fish: '어장', iron: '철강', silicon: '실리콘(반도체)', oil: '석유(정제)', chemicals: '화학', ships: '선박', cars: '자동차', stone: '석재(광업)', uranium: '우라늄(원전)', coal: '석탄(화력)' };
const YIELD_IC = { food: '🌾', prod: '⚙️', gold: '💰', sci: '🔬', cult: '🎭', faith: '🙏' };

function hexXY(i) { const H = G.hex, R = H.R; return [R * S3 * (H.q[i] + H.r[i] / 2), R * 1.5 * H.r[i]]; }
function w2s(x, y) { const c = MAP.cam; return [(x - c.x) * c.s + MAP.w / 2, (c.y - y) * c.s + MAP.h / 2]; }
function s2w(sx, sy) { const c = MAP.cam; return [(sx - MAP.w / 2) / c.s + c.x, c.y - (sy - MAP.h / 2) / c.s]; }
function hexAtScreen(sx, sy) {
  const [x, y] = s2w(sx, sy), R = G.hex.R;
  const qf = (S3 / 3 * x - y / 3) / R, rf = (2 / 3 * y) / R, sf = -qf - rf;
  let q = Math.round(qf), r = Math.round(rf), s = Math.round(sf);
  const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  const i = G.hex.idx.get(q + ',' + r); return i == null ? -1 : i;
}
const NB6 = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function nb(i, k) { const H = G.hex; return H.idx.get((H.q[i] + NB6[k][0]) + ',' + (H.r[i] + NB6[k][1])); }

function initMap() {
  MAP.cv = document.getElementById('map'); MAP.ctx = MAP.cv.getContext('2d');
  const H = G.hex; const n = H.n;
  // precompute neighbours, hillshade, tile yields
  H.nbr = new Int32Array(n * 6).fill(-1);
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const j = nb(i, k); if (j != null) H.nbr[i * 6 + k] = j; }
  H.shade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!H.land[i]) continue; const j = H.nbr[i * 6 + 4] >= 0 ? H.nbr[i * 6 + 4] : H.nbr[i * 6 + 3];
    const e0 = Math.max(H.elev[i], 0), e1 = j >= 0 ? Math.max(H.elev[j] || 0, 0) : e0;
    H.shade[i] = Math.max(-1, Math.min(1, (e0 - e1) / 350));
  }
  H.tileY = {}; for (const k of Object.keys(YIELD_IC)) {
    const a = H.yields[k], nz = a.filter((v, i) => H.land[i] && v > 0).sort((x, y) => x - y), med = nz[nz.length >> 1] || 1;
    H.tileY[k] = a.map((v, i) => !H.land[i] || !(v > 0) ? 0 : Math.max(0, Math.min(9, Math.round(Math.log2(v / med) + 2))));
  }
  // bbox of land
  let x0 = 1e12, x1 = -1e12, y0 = 1e12, y1 = -1e12;
  for (let i = 0; i < n; i++) if (H.land[i]) { const [x, y] = hexXY(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  MAP.bbox = [x0, y0, x1, y1];
  resize(); fitAll();
  window.addEventListener('resize', () => { resize(); draw(); });
  bindMapEvents();
}
function resize() {
  MAP.dpr = window.devicePixelRatio || 1; MAP.w = window.innerWidth; MAP.h = window.innerHeight;
  MAP.cv.width = MAP.w * MAP.dpr; MAP.cv.height = MAP.h * MAP.dpr;
}
function fitAll() {
  const [x0, y0, x1, y1] = MAP.bbox; MAP.cam.x = (x0 + x1) / 2 + 20000; MAP.cam.y = (y0 + y1) / 2;
  const w = Math.max(MAP.w, 400), h = Math.max(MAP.h, 400);
  MAP.cam.s = Math.max(0.00012, Math.min((w - 60) / (x1 - x0 + 60000), (h - 100) / (y1 - y0 + 40000)));
}
function flyTo(i, s) {
  const [x, y] = hexXY(i); const c = MAP.cam, x0 = c.x, y0 = c.y, s0 = c.s, s1 = s || Math.max(c.s, 0.004);
  const t0 = performance.now(), D = 450;
  (function step(t) {
    const f = Math.min(1, (t - t0) / D), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
    c.x = x0 + (x - x0) * e; c.y = y0 + (y - y0) * e; c.s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * e); draw();
    if (f < 1) requestAnimationFrame(step);
  })(t0);
}

function hexPath(ctx, sx, sy, rr) {
  ctx.moveTo(sx + rr * 0.8660254, sy - rr * 0.5);
  ctx.lineTo(sx + rr * 0.8660254, sy + rr * 0.5); ctx.lineTo(sx, sy + rr);
  ctx.lineTo(sx - rr * 0.8660254, sy + rr * 0.5); ctx.lineTo(sx - rr * 0.8660254, sy - rr * 0.5); ctx.lineTo(sx, sy - rr); ctx.closePath();
}
// screen-space corner k (pointy-top, y down): edge k lies between corners k and k+1 for neighbour NB6[k]
const CORN = [[0.8660254, 0.5], [0.8660254, -0.5], [0, -1], [-0.8660254, -0.5], [-0.8660254, 0.5], [0, 1]];
// neighbour k direction in screen: (1,0)=E, (1,-1)=SE... map neighbour index -> corner pair
const EDGE = [[1, 0], [0, 5], [5, 4], [4, 3], [3, 2], [2, 1]];
// corrected for y flip: NB6[k] world dirs -> screen edges
function edgeCorners(k) { return [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]][k]; }

function landColor(i) {
  const H = G.hex, t = H.terrain[i], f = H.feature[i];
  let c = TERRAIN_COL[t];
  if (f === 'forest') c = t === 'mountain' ? '#5b5f45' : t === 'hills' ? '#4b7330' : FEATURE_COL.forest;
  else if (f && FEATURE_COL[f] && t !== 'mountain' && t !== 'snow') c = t === 'hills' ? mix(FEATURE_COL[f], '#7f9446', .45) : FEATURE_COL[f];
  return c;
}
const _mixc = {};
function mix(a, b, t) { const k = a + b + t; if (_mixc[k]) return _mixc[k]; const A = hex2rgb(a), B = hex2rgb(b); return _mixc[k] = `rgb(${A[0] + (B[0] - A[0]) * t | 0},${A[1] + (B[1] - A[1]) * t | 0},${A[2] + (B[2] - A[2]) * t | 0})`; }

function draw() { if (!MAP.raf) MAP.raf = requestAnimationFrame(() => { MAP.raf = 0; render(); }); }
function render() {
  const ctx = MAP.ctx, H = G.hex, n = H.n, s = MAP.cam.s, rr = H.R * s, d = MAP.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const lensMode = G.lens !== 'terrain'; const L = LENS[G.lens];
  ctx.fillStyle = lensMode ? '#16324d' : '#1a4f7a'; ctx.fillRect(0, 0, MAP.w, MAP.h);
  // visible list
  const vis = []; const m = rr * 2;
  for (let i = 0; i < n; i++) {
    const [x, y] = hexXY(i); const sx = (x - MAP.cam.x) * s + MAP.w / 2, sy = (MAP.cam.y - y) * s + MAP.h / 2;
    if (sx < -m || sy < -m || sx > MAP.w + m || sy > MAP.h + m) continue; vis.push(i, sx, sy);
  }
  const pad = rr * 1.02 + 0.6;
  // pass 1: fills
  for (let k = 0; k < vis.length; k += 3) {
    const i = vis[k], sx = vis[k + 1], sy = vis[k + 2];
    let col;
    if (!H.land[i]) {
      col = lensMode ? (H.terrain[i] === 'coast' ? '#1f4466' : '#183a5a') : (H.terrain[i] === 'coast' ? TERRAIN_COL.coast : (H.depth[i] < -60 ? '#184c78' : TERRAIN_COL.ocean));
    } else if (lensMode) {
      const v = H.lens[G.lens][i];
      if (L.cat) col = v && L.cat[v] ? L.cat[v] : '#444';
      else { const t = lensT(L, v); col = t == null ? '#333' : rampColor(L.ramp, t); }
    } else col = landColor(i);
    ctx.beginPath(); hexPath(ctx, sx, sy, pad); ctx.fillStyle = col; ctx.fill();
  }
  // hillshade + decorations
  if (!lensMode) {
    for (let k = 0; k < vis.length; k += 3) {
      const i = vis[k]; if (!H.land[i]) continue; const sh = H.shade[i]; if (Math.abs(sh) < 0.05) continue;
      ctx.beginPath(); hexPath(ctx, vis[k + 1], vis[k + 2], pad);
      ctx.fillStyle = sh > 0 ? `rgba(255,250,230,${sh * 0.16})` : `rgba(0,0,0,${-sh * 0.22})`; ctx.fill();
    }
    if (rr > 7) for (let k = 0; k < vis.length; k += 3) decorate(ctx, vis[k], vis[k + 1], vis[k + 2], rr);
  }
  // grid lines when zoomed
  if (rr > 14) {
    ctx.strokeStyle = lensMode ? 'rgba(0,0,0,.25)' : 'rgba(0,0,0,.13)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 0; k < vis.length; k += 3) if (G.hex.land[vis[k]]) hexPath(ctx, vis[k + 1], vis[k + 2], rr);
    ctx.stroke();
  }
  // coastline
  ctx.lineWidth = Math.max(1, rr * 0.08); ctx.strokeStyle = lensMode ? 'rgba(220,230,240,.55)' : 'rgba(235,225,190,.55)';
  ctx.beginPath();
  for (let k = 0; k < vis.length; k += 3) {
    const i = vis[k]; if (!H.land[i]) continue;
    for (let e = 0; e < 6; e++) { const j = H.nbr[i * 6 + e]; if (j >= 0 && !H.land[j]) edgeLine(ctx, vis[k + 1], vis[k + 2], rr, e); }
  }
  ctx.stroke();
  if (G.toggles.roads) drawLines(ctx, rr);
  if (G.toggles.borders) drawBorders(ctx, vis, rr);
  // selection outlines
  if (G.selUnit != null) outlineSet(ctx, vis, rr, i => H.unit[i] === G.selUnit, '#fff', 2.5);
  if (G.selCity != null) outlineSet(ctx, vis, rr, i => H.city[i] === G.selCity, '#ffe08a', 3);
  if (MAP.hover >= 0) { const [x, y] = hexXY(MAP.hover); const [sx, sy] = w2s(x, y); ctx.beginPath(); hexPath(ctx, sx, sy, rr * 0.96); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.stroke(); }
  if (G.sel != null && G.sel >= 0) { const [x, y] = hexXY(G.sel); const [sx, sy] = w2s(x, y); ctx.beginPath(); hexPath(ctx, sx, sy, rr * 0.92); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.stroke(); }
  // icons
  if (rr > 9) drawIcons(ctx, vis, rr);
  if (G.toggles.yields && rr > 22) drawYields(ctx, vis, rr);
  if (G.toggles.names) drawBanners(ctx, rr);
  drawMinimap();
}
function edgeLine(ctx, sx, sy, rr, e) {
  const [a, b] = edgeCorners(e); ctx.moveTo(sx + CORN[a][0] * rr, sy + CORN[a][1] * rr); ctx.lineTo(sx + CORN[b][0] * rr, sy + CORN[b][1] * rr);
}
function outlineSet(ctx, vis, rr, f, col, w) {
  const H = G.hex; ctx.beginPath();
  for (let k = 0; k < vis.length; k += 3) { const i = vis[k]; if (!H.land[i] || !f(i)) continue; for (let e = 0; e < 6; e++) { const j = H.nbr[i * 6 + e]; if (j < 0 || !H.land[j] || !f(j)) edgeLine(ctx, vis[k + 1], vis[k + 2], rr, e); } }
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = w + 2; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function decorate(ctx, i, sx, sy, rr) {
  const H = G.hex, t = H.terrain[i], f = H.feature[i];
  if (!H.land[i]) return;
  ctx.save();
  if (t === 'mountain' || t === 'snow') {
    const peaks = [[-0.35, 0.25, 0.55], [0.2, 0.3, 0.7], [0.45, 0.35, 0.45]];
    for (const [dx, dy, hgt] of peaks) {
      const bx = sx + dx * rr, by = sy + dy * rr, w = rr * 0.38, h = rr * hgt;
      ctx.beginPath(); ctx.moveTo(bx - w, by); ctx.lineTo(bx, by - h); ctx.lineTo(bx + w, by); ctx.closePath();
      ctx.fillStyle = '#6d6255'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx, by - h); ctx.lineTo(bx + w, by); ctx.lineTo(bx + w * 0.15, by); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
      if (t === 'snow' || H.elev[i] > 900) { ctx.beginPath(); ctx.moveTo(bx - w * 0.33, by - h * 0.67); ctx.lineTo(bx, by - h); ctx.lineTo(bx + w * 0.33, by - h * 0.67); ctx.closePath(); ctx.fillStyle = '#f4f6f8'; ctx.fill(); }
    }
  } else if (t === 'hills' && f !== 'forest' && f !== 'urban') {
    ctx.strokeStyle = 'rgba(40,40,20,.35)'; ctx.lineWidth = Math.max(1, rr * 0.06);
    for (const [dx, dy] of [[-0.35, 0.15], [0.3, 0.35]]) { ctx.beginPath(); ctx.arc(sx + dx * rr, sy + dy * rr + rr * 0.15, rr * 0.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
  }
  if (f === 'forest' && t !== 'snow') {
    const pts = [[-0.45, -0.1], [0, -0.35], [0.45, -0.1], [-0.25, 0.3], [0.25, 0.3], [0, 0.05]];
    const n = t === 'mountain' ? 2 : 6;
    for (let p = 0; p < n; p++) {
      const [dx, dy] = pts[p]; const bx = sx + dx * rr, by = sy + dy * rr + (t === 'mountain' ? rr * 0.45 : 0), w = rr * 0.17, h = rr * 0.38;
      ctx.beginPath(); ctx.moveTo(bx - w, by + h * 0.4); ctx.lineTo(bx, by - h * 0.6); ctx.lineTo(bx + w, by + h * 0.4); ctx.closePath();
      ctx.fillStyle = (p % 2) ? '#244d1c' : '#2f5d22'; ctx.fill();
    }
  } else if (f === 'urban') {
    const dens = H.lens.density[i] || 0, nb = dens > 8000 ? 7 : dens > 3000 ? 5 : 3;
    const pts = [[-0.4, 0.1], [-0.05, -0.25], [0.35, 0.05], [0.05, 0.35], [-0.35, -0.35], [0.4, -0.35], [-0.1, 0.05]];
    for (let p = 0; p < nb; p++) {
      const [dx, dy] = pts[p]; const w = rr * 0.18, h = rr * (0.18 + (p * 37 % 5) * 0.05 + (dens > 8000 ? 0.15 : 0));
      const bx = sx + dx * rr, by = sy + dy * rr;
      ctx.fillStyle = '#d8d2c4'; ctx.fillRect(bx - w / 2, by - h, w, h); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(bx, by - h, w / 2, h);
    }
  } else if (f === 'paddy' || f === 'farm') {
    ctx.strokeStyle = f === 'paddy' ? 'rgba(220,240,180,.5)' : 'rgba(110,80,30,.35)'; ctx.lineWidth = Math.max(1, rr * 0.05); ctx.beginPath();
    for (let l = -2; l <= 2; l++) { ctx.moveTo(sx - rr * 0.55, sy + l * rr * 0.2); ctx.lineTo(sx + rr * 0.55, sy + l * rr * 0.2 + (f === 'farm' ? rr * 0.08 : 0)); }
    ctx.stroke();
  } else if (f === 'tidalflat') {
    ctx.fillStyle = 'rgba(60,50,40,.4)'; for (let p = 0; p < 7; p++) { ctx.beginPath(); ctx.arc(sx + Math.cos(p * 2.3) * rr * 0.45, sy + Math.sin(p * 1.7) * rr * 0.45, rr * 0.06, 0, 7); ctx.fill(); }
  } else if (f === 'floodplain') {
    ctx.strokeStyle = 'rgba(90,170,220,.75)'; ctx.lineWidth = Math.max(1, rr * 0.08); ctx.beginPath(); ctx.moveTo(sx - rr * 0.7, sy + rr * 0.1);
    ctx.bezierCurveTo(sx - rr * 0.2, sy - rr * 0.35, sx + rr * 0.1, sy + rr * 0.4, sx + rr * 0.7, sy - rr * 0.1); ctx.stroke();
  }
  ctx.restore();
}
function drawLines(ctx, rr) {
  const L = G.world.lines; if (!L) return;
  const sets = [['rail', '#3b2b20', '#d8cbb0', 0.09, [rr * 0.25, rr * 0.18]], ['motorway', '#5a4a2a', '#f0c060', 0.1, null]];
  for (const [k, c1, c2, w, dash] of sets) {
    const E = L[k] || []; if (!E.length) continue;
    ctx.beginPath();
    for (const [a, b] of E) { const [ax, ay] = w2s(...hexXY(a)), [bx, by] = w2s(...hexXY(b)); if ((ax < -50 && bx < -50) || (ax > MAP.w + 50 && bx > MAP.w + 50) || (ay < -50 && by < -50) || (ay > MAP.h + 50 && by > MAP.h + 50)) continue; ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
    ctx.lineCap = 'round'; ctx.strokeStyle = c1; ctx.lineWidth = Math.max(2.6, rr * w * 1.8); ctx.setLineDash([]); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = Math.max(1.4, rr * w); if (dash && rr > 12) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawBorders(ctx, vis, rr) {
  const H = G.hex, CB = G.cityById;
  // city borders: coloured by the city's 시도
  const bySido = {};
  for (let k = 0; k < vis.length; k += 3) {
    const i = vis[k]; if (!H.land[i]) continue; const ci = H.city[i];
    for (let e = 0; e < 6; e++) {
      const j = H.nbr[i * 6 + e]; if (j < 0 || !H.land[j]) continue; const cj = H.city[j];
      if (cj === ci) continue;
      const sd = CB[ci] ? CB[ci].sido : ''; const major = CB[cj] && CB[cj].sido !== sd;
      (bySido[sd + (major ? '|M' : '')] = bySido[sd + (major ? '|M' : '')] || []).push(k, e);
    }
  }
  for (const [key, arr] of Object.entries(bySido)) {
    const [sd, M] = key.split('|'); const col = SIDO_COLORS[sd] || '#fff';
    ctx.beginPath(); for (let a = 0; a < arr.length; a += 2) { const k = arr[a]; edgeLine(ctx, vis[k + 1], vis[k + 2], rr * (M ? 0.9 : 0.94), arr[a + 1]); }
    ctx.strokeStyle = col; ctx.globalAlpha = M ? 0.95 : 0.55; ctx.lineWidth = M ? Math.max(2, rr * 0.13) : Math.max(1, rr * 0.06);
    if (!M && rr > 10) ctx.setLineDash([rr * 0.2, rr * 0.12]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
}
function emoji(ctx, ch, x, y, size, ring) {
  if (ring) { ctx.beginPath(); ctx.arc(x, y, size * 0.72, 0, 7); ctx.fillStyle = ring; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.font = `${size}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch, x, y + size * 0.05);
}
function drawIcons(ctx, vis, rr) {
  const H = G.hex; const sz = Math.min(26, rr * 0.62);
  for (let k = 0; k < vis.length; k += 3) {
    const i = vis[k], sx = vis[k + 1], sy = vis[k + 2];
    const w = H.wonder[i];
    if (w) { const major = w.find(x => x.kind !== '국립공원') || w[0]; if (rr > 12 || major.kind !== '국립공원') emoji(ctx, major.icon, sx, sy - rr * 0.05, sz * 1.15, 'rgba(250,225,150,.9)'); continue; }
    const d = H.district[i]; if (d && rr > 11) { emoji(ctx, d.icon, sx, sy, sz, 'rgba(20,30,40,.85)'); continue; }
    if (G.toggles.resources && rr > 12) { const r = H.resource[i]; if (r) emoji(ctx, RES_ICON[r.type] || '◆', sx + rr * 0.42, sy + rr * 0.38, sz * 0.75, 'rgba(255,255,255,.75)'); }
  }
}
function drawYields(ctx, vis, rr) {
  const H = G.hex, ks = Object.keys(YIELD_IC);
  const COL = { food: '#6fbf3a', prod: '#d9822b', gold: '#e8c133', sci: '#3d9be0', cult: '#b45ad9', faith: '#e9e4d4' };
  const br = Math.min(9, rr * 0.13); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${Math.round(br * 1.25)}px sans-serif`;
  for (let k = 0; k < vis.length; k += 3) {
    const i = vis[k]; if (!H.land[i] || H.isCenter[i]) continue; const sx = vis[k + 1], sy = vis[k + 2] + rr * 0.55;
    const items = ks.filter(y => H.tileY[y][i] > 0); if (!items.length) continue;
    const step = br * 2.15, x0 = sx - (items.length - 1) * step / 2;
    items.forEach((y, n) => {
      const x = x0 + n * step; ctx.beginPath(); ctx.arc(x, sy, br, 0, 7); ctx.fillStyle = COL[y]; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = y === 'faith' || y === 'gold' ? '#222' : '#fff'; ctx.fillText(H.tileY[y][i], x, sy + 0.5);
    });
  }
}
function citySize(p) { return Math.max(1, Math.round(Math.sqrt(p / 10000))); }
function drawBanners(ctx, rr) {
  const cs = G.cities, placed = []; MAP.banners = [];
  const FF = MAP.ff || (MAP.ff = getComputedStyle(document.body).fontFamily);
  const maxN = rr < 3 ? 12 : rr < 5 ? 30 : rr < 9 ? 70 : 999;
  let cnt = 0;
  for (const c of cs) {
    if (cnt >= maxN) break;
    const [sx, sy0] = w2s(...hexXY(c.center)); if (sx < -100 || sx > MAP.w + 100 || sy0 < -40 || sy0 > MAP.h + 40) continue;
    const big = c.pop > 1e6, fs = big ? 13 : c.pop > 2e5 ? 12 : 11;
    ctx.font = `bold ${fs}px ${FF}`;
    const label = c.name, tw = ctx.measureText(label).width, h = fs + 9, w = tw + h + 14, sy = sy0 - Math.max(rr * 0.9, 12);
    const box = [sx - w / 2, sy - h / 2, w, h];
    if (placed.some(b => !(box[0] > b[0] + b[2] + 2 || box[0] + box[2] + 2 < b[0] || box[1] > b[1] + b[3] + 1 || box[1] + box[3] + 1 < b[1]))) continue;
    placed.push(box); cnt++;
    const col = SIDO_COLORS[c.sido] || '#888';
    // city centre marker
    if (rr > 6) { ctx.beginPath(); hexPath(ctx, sx, sy0, rr * 0.55); ctx.fillStyle = col; ctx.globalAlpha = .9; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 1.5; ctx.stroke(); emoji(ctx, c.name === '서울' ? '⭐' : '🏛️', sx, sy0, rr * 0.5); }
    ctx.beginPath(); rrect(ctx, box[0], box[1], w, h, h / 2); ctx.fillStyle = 'rgba(14,20,28,.9)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(box[0] + h / 2, sy, h / 2 - 1, 0, 7); ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = c.sido === '세종특별자치시' ? '#222' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${fs - 1}px sans-serif`;
    ctx.fillText(citySize(c.pop), box[0] + h / 2, sy + 0.5);
    ctx.fillStyle = '#f4ead2'; ctx.font = `bold ${fs}px ${FF}`; ctx.textAlign = 'left'; ctx.fillText(label, box[0] + h + 5, sy + 0.5);
    MAP.banners.push({ box, city: c });
  }
}
function rrect(ctx, x, y, w, h, r) { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); }

// ---- minimap
function drawMinimap() {
  const mm = document.getElementById('minimap'); if (!mm) return; const ctx = mm.getContext('2d'), H = G.hex;
  if (!MAP.mmBase) {
    const c = document.createElement('canvas'); c.width = 200; c.height = 250; const x = c.getContext('2d');
    const [x0, y0, x1, y1] = MAP.bbox; const s = Math.min(190 / (x1 - x0), 240 / (y1 - y0)); MAP.mm = { s, x0, y1 };
    x.fillStyle = '#173f63'; x.fillRect(0, 0, 200, 250);
    for (let i = 0; i < H.n; i++) { if (!H.land[i]) continue; const [wx, wy] = hexXY(i); const c0 = G.cityById[H.city[i]]; x.fillStyle = c0 ? SIDO_COLORS[c0.sido] : '#888'; x.fillRect(5 + (wx - x0) * s - 1.3, 5 + (y1 - wy) * s - 1.3, 2.6, 2.6); }
    MAP.mmBase = c;
  }
  ctx.drawImage(MAP.mmBase, 0, 0);
  const { s, x0, y1 } = MAP.mm; const [ax, ay] = s2w(0, 0), [bx, by] = s2w(MAP.w, MAP.h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(5 + (ax - x0) * s, 5 + (y1 - ay) * s, (bx - ax) * s, (ay - by) * s);
}

// ---- events
function bindMapEvents() {
  const cv = MAP.cv; let drag = null, moved = false;
  cv.addEventListener('mousedown', e => { drag = [e.clientX, e.clientY, MAP.cam.x, MAP.cam.y]; moved = false; cv.classList.add('drag'); });
  window.addEventListener('mouseup', e => {
    cv.classList.remove('drag');
    if (drag && !moved && e.target === cv) onClick(e.clientX, e.clientY);
    drag = null;
  });
  window.addEventListener('mousemove', e => {
    if (drag) {
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      MAP.cam.x = drag[2] - dx / MAP.cam.s; MAP.cam.y = drag[3] + dy / MAP.cam.s; hideTip(); draw(); return;
    }
    if (e.target !== cv) return;
    const i = hexAtScreen(e.clientX, e.clientY);
    if (i !== MAP.hover) { MAP.hover = i; draw(); }
    showTip(i, e.clientX, e.clientY);
  });
  cv.addEventListener('mouseleave', () => { MAP.hover = -1; hideTip(); draw(); });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0015); const [wx, wy] = s2w(e.clientX, e.clientY);
    const s = Math.max(0.00012, Math.min(0.03, MAP.cam.s * f)); MAP.cam.s = s;
    const [nx, ny] = s2w(e.clientX, e.clientY); MAP.cam.x += wx - nx; MAP.cam.y += wy - ny; draw();
  }, { passive: false });
  // touch: one-finger pan, two-finger pinch
  let tp = null;
  cv.addEventListener('touchstart', e => { tp = [...e.touches].map(t => [t.clientX, t.clientY]); tp.cam = { ...MAP.cam }; tp.moved = false; }, { passive: true });
  cv.addEventListener('touchmove', e => {
    e.preventDefault(); const t = [...e.touches].map(t => [t.clientX, t.clientY]); if (!tp) return; tp.moved = true;
    if (t.length === 1 && tp.length === 1) { MAP.cam.x = tp.cam.x - (t[0][0] - tp[0][0]) / MAP.cam.s; MAP.cam.y = tp.cam.y + (t[0][1] - tp[0][1]) / MAP.cam.s; }
    else if (t.length === 2 && tp.length === 2) { const d0 = Math.hypot(tp[0][0] - tp[1][0], tp[0][1] - tp[1][1]), d1 = Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]); MAP.cam.s = Math.max(0.00012, Math.min(0.03, tp.cam.s * d1 / d0)); }
    draw();
  }, { passive: false });
  cv.addEventListener('touchend', e => { if (tp && !tp.moved && tp.length === 1) onClick(tp[0][0], tp[0][1]); tp = null; });
  document.getElementById('minimap').addEventListener('click', e => {
    const r = e.target.getBoundingClientRect(); const { s, x0, y1 } = MAP.mm; MAP.cam.x = x0 + (e.clientX - r.left - 5) / s; MAP.cam.y = y1 - (e.clientY - r.top - 5) / s; draw();
  });
}
function onClick(x, y) {
  for (const b of MAP.banners) { const [bx, by, bw, bh] = b.box; if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) { openCity(b.city.id); return; } }
  const i = hexAtScreen(x, y); G.sel = i; G.selUnit = null; G.selCity = null; showHexInfo(i); draw();
}
