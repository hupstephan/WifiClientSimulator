/* WifiClientSimulator planning: binnen/buiten, dekking, kanalenplan en access points automatisch plaatsen. Geen DOM. */
(function (root, E) {
'use strict';
const clone = o => JSON.parse(JSON.stringify(o));
const { inside, thin } = E;
/** Bruikbare vloer: binnen, bereikbaar, en geen liftschacht. Hier lopen mensen, hangen AP's en telt de dekking. */
function walkable(p, f, size = 0.5) {
  const g = new E.Grid(p, f), all = inside(p, f), n = new Map(); for (const c of all) { const k = g.comp[g.at(c.x, c.y)]; n.set(k, (n.get(k) || 0) + 1); }
  const room = new E.Grid({ ...p, walls: p.walls.map(w => ({ ...w, type: 'beton' })) }, f), lifts = new Set((p.stairs || []).filter(t => t.kind === 'lift' && t.lo <= f && t.hi >= f).map(t => room.comp[room.at(t.x, t.y)]).filter(k => room.cells[k].length * .25 < 60));
  const big = all.length * .03, ok = all.filter(c => !lifts.has(room.comp[room.at(c.x, c.y)]) && n.get(g.comp[g.at(c.x, c.y)]) > big), top = Math.max(...n.values()), main = ok.filter(c => n.get(g.comp[g.at(c.x, c.y)]) === top);
  const cells = main.length > all.length * .5 ? main : ok.length ? ok : all; return thin(cells, size);
}
/** De vloer die wifi moet hebben: het hele gebied (of alles binnen de buitenmuren), óók kamers waar geen deur getekend is.
    Alleen liftschachten en het randje net buiten de gevel tellen niet mee. */
function floorCells(p, f, size = 0.5) {
  const all = inside(p, f), W = p.walls.filter(w => (w.f || 0) === f), room = new E.Grid({ ...p, walls: p.walls.map(w => ({ ...w, type: 'beton' })) }, f), of = c => room.comp[room.at(c.x, c.y)];
  const lifts = new Set((p.stairs || []).filter(t => t.kind === 'lift' && t.lo <= f && t.hi >= f).map(of).filter(k => room.cells[k].length * .25 < 60)); let cells = all.filter(c => !lifts.has(of(c)));
  if (E.hasArea(p, f)) { const into = new Set(inside({ ...p, areas: [] }, f).map(c => room.at(c.x, c.y))), k = cells.filter(c => into.has(room.at(c.x, c.y)) || gapTo(W, c.x, c.y) > 1); if (k.length > cells.length * .5) cells = k; }
  return thin(cells.length ? cells : all, size);
}
/** Afstand tot de dichtstbijzijnde muur of deur. */
const gapTo = (W, x, y) => { let d = 99; for (const w of W) d = Math.min(d, toSeg({ x, y }, w.x1, w.y1, w.x2, w.y2).d); return d; };
/** Plekken waar een plafond-AP mag hangen: minstens 1 m van elke muur, en in een smallere ruimte in het midden. Per vakje de vrijste plek. */
function apSpots(p, f, size = 1.5) {
  const cells = floorCells(p, f), W = p.walls.filter(w => (w.f || 0) === f), key = (x, y) => Math.floor(x * 2) + ',' + Math.floor(y * 2), D = new Map(); for (const c of cells) { c.d = gapTo(W, c.x, c.y); D.set(key(c.x, c.y), c.d); }
  const room = new E.Grid({ ...p, walls: p.walls.map(w => ({ ...w, type: 'beton' })) }, f), best = new Map(), out = new Map();
  for (const c of cells) { const k = room.comp[room.at(c.x, c.y)]; if (!best.has(k) || c.d > best.get(k).d) best.set(k, c); let top = true; for (let a = -.5; a <= .5; a += .5) for (let b = -.5; b <= .5; b += .5) if ((D.get(key(c.x + a, c.y + b)) ?? 0) > c.d + 1e-6) top = false; c.ok = c.d >= 1 || c.d >= .5 && top; }
  for (const c of cells) if (c.ok) { const k = Math.floor(c.x / size) + ',' + Math.floor(c.y / size); if (!out.has(k) || c.d > out.get(k).d) out.set(k, c); }
  const list = [...out.values()]; for (const [k, c] of best) if (room.cells[k].length >= 8 && !list.some(q => room.comp[room.at(q.x, q.y)] === k)) list.push(c); return list.length ? list : [...best.values()];
}
const sizeFor = (n, max) => Math.max(0.5, Math.ceil(Math.sqrt(n * 0.25 / max) * 2) / 2);
/** Deel van de vloer (%) met minstens -67, -70 en -75 dBm, en met een tweede AP op -75 dBm. */
/** Strengste signaaleis van de gebieden op een verdieping, of null. */
function goalOf(p, f) { const v = (p.areas || []).filter(a => a.kind === 'in' && (a.f || 0) === f && a.req?.rssi?.[0] != null).map(a => a.req.rssi[0]); return v.length ? Math.max(...v) : null; }
function coverage(p, f, band, level = -67) {
  let cells = floorCells(p, f); cells = thin(cells, sizeFor(cells.length, 1500)); const rs = E.radiosOf(p).filter(r => r.band === band), c = { voip: 0, fast: 0, slow: 0, second: 0, goal: 0 };
  for (const q of cells) { let a = -999, b = -999, ap = null; for (const r of rs) { const v = E.seen(p, r, q.x, q.y, f); if (v > a) { if (ap !== r.ap) b = a; a = v; ap = r.ap; } else if (v > b && r.ap !== ap) b = v; } if (a >= level) c.goal++; if (a >= -67) c.voip++; if (a >= -70) c.fast++; if (a >= -75) c.slow++; if (b >= -75) c.second++; }
  for (const k in c) c[k] = cells.length ? c[k] / cells.length * 100 : 0; return c;
}

/** Standaard radioprofiel. Kanalen per band die gebruikt mogen worden, breedte, laagste snelheid en EIRP-grenzen. */
const EU = { '2.4': E.legal(null, '2.4'), '5': E.legal(null, '5', true), '6': E.legal(null, '6') }, isPsc = c => E.PSC.includes(c);
const profile = () => ({ ch: { '2.4': [1, 6, 11], '5': EU['5'].slice(), '6': EU['6'].slice() }, width: { '2.4': 20, '5': 40, '6': 80 }, min: { '2.4': 12, '5': 12, '6': 12 }, emax: { '2.4': 14, '5': 18, '6': 21 }, emin: { '2.4': 8, '5': 11, '6': 14 }, ft: { ...E.FEATURES } });
/** Een AP-profiel: generatie, radio's, kanalen, vermogen en functies. AP's met dit profiel volgen elke wijziging. */
function profileFor(gen, id, name) {
  const g = parseInt(gen), six = gen === '6e' || gen === '7', q = { id, name, gen: String(gen), on: { '2.4': g === 4, '5': true, '6': six, '5b': false }, nss: { '2.4': 2, '5': g === 4 ? 2 : g === 5 ? 3 : gen === '6' ? 2 : 4, '6': 4, '5b': 4 }, ...profile() };
  q.ch['6'] = EU['6'].filter(isPsc); if (gen === '7') q.width['6'] = 160; if (g > 4) Object.assign(q.ft, { r11: true, k11: true, v11: false }); else Object.assign(q.ft, { r11: false, k11: false, v11: false }); return fitProfile(q);
}
/** Haalt weg wat een generatie niet kan. */
function fitProfile(q) { const g = parseInt(q.gen); if (q.gen !== '6e' && q.gen !== '7') q.on['6'] = false; for (const b of E.BANDS) q.width[b] = Math.min(q.width[b], E.maxWidth(g, b)); for (const k in q.nss) q.nss[k] = Math.min(q.nss[k], E.maxNss(g, k === '5b' ? '5' : k)); if (g < 6 && q.ft.gi > .8) q.ft.gi = '0.8'; return q; }
const starters = () => [['4', 'p4', 'Wi-Fi 4'], ['5', 'p5', 'Wi-Fi 5'], ['6', 'p6', 'Wi-Fi 6'], ['6e', 'p6e', 'Wi-Fi 6E'], ['7', 'p7', 'Wi-Fi 7']].map(v => profileFor(...v));
/** Zet een profiel op een AP. Kanaal en vermogen blijven, zolang ze binnen het profiel passen; full zet het vermogen op het maximum. */
function applyProfile(a, q, full = false) {
  a.pf = q.id; a.model = ''; a.gen = parseInt(q.gen); a.e = q.gen === '6e'; a.feat = clone(q.ft);
  for (const r of a.radios) { const k = r.slot || r.band, b = r.band; r.on = !!q.on[k]; r.nss = q.nss[k]; r.min = q.min[b]; if (!r.lock) r.width = q.width[b]; r.tx = (full ? q.emax[b] : Math.max(q.emin[b], Math.min(q.emax[b], r.tx + r.gain))) - r.gain; } return E.fitGen(a);
}
/** Verdeelt alleen de kanalen van deze AP's opnieuw; de rest blijft staan. */
function rechannel(p, ids) { const t = clone({ ...p, floors: p.floors?.map(f => ({ ...f, src: null })) }); for (const a of t.aps) if (!ids.has(a.id)) for (const r of a.radios) r.lock = true; const out = channels(t).aps; p.aps.forEach((a, i) => { if (ids.has(a.id)) a.radios.forEach((r, j) => { r.ch = out[i].radios[j].ch; r.width = out[i].radios[j].width; }); }); }
/** Snelle keuzes per band, binnen wat het land toestaat. */
function presets(p, band) {
  const L = E.legal(p, band), G = E.legal(p, band, true), M = E.rules(E.ccOf(p))[band], out = band === '2.4' ? { '1, 6, 11': [1, 6, 11], '1, 5, 9, 13': [1, 5, 9, 13], '1, 7, 13': [1, 7, 13] } : band === '5' ? { 'All': G, 'Without DFS': G.filter(c => !M.get(c).dfs), 'Without weather radar': G.filter(c => c < 116 || c > 128), '100 and up only': G.filter(c => c >= 100) } : { 'All': L, 'PSC only': L.filter(isPsc), 'Non-PSC only': L.filter(c => !isPsc(c)) };
  for (const k in out) if (!out[k].length || out[k].some(c => !L.includes(c))) delete out[k]; return out;
}
/** Zet het land van het project en past profielen, kanalen en vermogens aan. Vaste kanalen die niet meer mogen, komen los. Geeft het aantal aangepaste AP's. */
function setCountry(p, cc) {
  const was = Object.fromEntries(E.BANDS.map(b => [b, [E.legal(p, b, true), E.legal(p, b)]])); p.net.cc = cc; const full = (a, b) => b.length > 0 && b.every(c => a.includes(c)), psc = a => a.filter(isPsc);
  for (const q of p.profs || []) { for (const b of ['5', '6']) { const L = E.legal(p, b), G = E.legal(p, b, true), c = q.ch[b], all = full(c, was[b][0]) || !was[b][0].length; q.ch[b] = b === '6' && c.every(isPsc) && (full(c, psc(was[b][0])) || !was[b][0].length) ? psc(L) : all ? G : c.filter(v => L.includes(v)); if (!q.ch[b].length) q.ch[b] = b === '6' ? psc(G) : G; }
    q.ch['2.4'] = q.ch['2.4'].filter(c => E.legal(p, '2.4').includes(c)); if (!q.ch['2.4'].length) q.ch['2.4'] = [1, 6, 11];
    for (const b of E.BANDS) { const o = choices(b, q.width[b], q.ch[b], E.legal(p, b)), m = o.length ? Math.max(...o.map(c => E.permit(p, b, c, q.width[b]).max)) : 0; if (m) { q.emax[b] = Math.min(q.emax[b], m); q.emin[b] = Math.min(q.emin[b], q.emax[b]); } } }
  const bad = new Set(), over = r => r.on && !E.permit(p, r.band, r.ch, r.width).ok; for (const a of p.aps) for (const r of a.radios) if (over(r)) { bad.add(a.id); r.lock = false; }
  if (bad.size) { const allow = Object.fromEntries(E.BANDS.map(b => [b, E.legal(p, b, true)])), loose = p.aps.filter(a => !a.pf && bad.has(a.id)); rechannel(p, bad); for (const a of loose) for (const r of a.radios) if (over(r)) { const c = choices(r.band, r.width, allow[r.band], allow[r.band]); if (c.length) r.ch = c[0]; } }
  for (const a of p.aps) for (const r of a.radios) if (r.on) { const q = E.permit(p, r.band, r.ch, r.width); if (q.ok && r.tx + r.gain > q.max) { r.tx = q.max - r.gain; bad.add(a.id); } } return bad.size;
}
/** Past een nieuw profiel aan het land van het project aan. */
function localize(p, q) { const cc = E.ccOf(p); if (cc === 'NL') return q; const t = { net: { cc: 'NL' }, profs: [q], aps: [] }; setCountry(t, cc); return q; }
/** Kanalen die met deze breedte mogen. Op 5 GHz moeten alle 20 MHz-delen aan staan, op 6 GHz alleen het hoofdkanaal. */
function choices(band, width, allow, ok = EU[band]) { // ok: wat in dit land mag
  if (band === '2.4') return allow.filter(c => ok.includes(c)); const seen = new Set(), out = [];
  for (const ch of ok) { const [lo, hi] = E.spectrum(band, ch, width); if (seen.has(lo)) continue; const part = ok.filter(c => { const a = E.spectrum(band, c, 20); return a[0] >= lo && a[1] <= hi; }); if (part.length * 20 < width) { seen.add(lo); continue; }
    if (band === '5' ? part.every(c => allow.includes(c)) : allow.includes(ch)) { seen.add(lo); out.push(ch); } }
  return out;
}
/** Vermogen verlagen zolang de dekking op peil blijft: minder storing tussen AP's. Geeft de gemiddelde daling terug. */
/** emin en emax gelden voor AP's zonder profiel; met een profiel gelden de grenzen daarvan. */
function power(p, band, { target = -67, goal = 99.5, emin = 8, emax = 23, second = false } = {}) {
  const list = [], top = [], low = []; for (const a of p.aps) for (const r of a.radios) if (r.on && r.band === band) { const q = a.pf ? E.profOf(p, a) : null, hi = q ? q.emax[band] : emax; top.push(hi); low.push(q ? q.emin[band] : emin); r.tx = hi - r.gain; list.push(r); } if (!list.length) return 0; const rs = E.radiosOf(p).filter(r => r.band === band), F = p.floors?.length || 1, drop = rs.map(() => 0), M = [];
  for (let f = 0; f < F; f++) if (rs.some(r => (r.ap.f || 0) === f)) { const all = floorCells(p, f), c = thin(all, sizeFor(all.length, 700)); M.push(c.map(q => rs.map(r => E.seen(p, r, q.x, q.y, f)))); }
  const cov = m => { let n = 0; for (const v of m) { let b = -999; for (let i = 0; i < v.length; i++) if (v[i] - drop[i] > b) b = v[i] - drop[i]; if (b >= target) n++; } return n / m.length * 100; }, cov2 = m => { let n = 0; for (const v of m) { let k = 0; for (let i = 0; i < v.length; i++) if (v[i] - drop[i] >= -75) k++; if (k > 1) n++; } return n / m.length * 100; }, need = M.map(m => Math.min(goal, cov(m)) - .01), need2 = M.map(m => second ? Math.min(85, cov2(m)) - .01 : -1);
  for (let go = true; go;) { go = false; for (let i = 0; i < rs.length; i++) if (top[i] - drop[i] - 1 >= low[i]) { drop[i]++; if (M.every((m, k) => cov(m) >= need[k] && (!second || cov2(m) >= need2[k]))) go = true; else drop[i]--; } }
  list.forEach((r, i) => { r.tx = top[i] - drop[i] - r.gain; }); return drop.reduce((a, b) => a + b, 0) / drop.length;
}

/** Kanalen verdelen zodat AP's die elkaar horen, of samen bij mensen binnenkomen, zo min mogelijk delen. */
function channels(p, { bands = ['2.4', '5', '6'], width = {}, allow } = {}) {
  p = clone(p); const std = profile().ch, may = (a, b) => (allow || E.profOf(p, a)?.ch || std)[b];
  for (const band of bands) {
    const ok = E.legal(p, band), list = []; for (const a of p.aps) for (const r of a.radios) if (r.on && r.band === band) { const W = width[band] || a.pf && E.profOf(p, a)?.width?.[band]; if (W && !r.lock) r.width = Math.min(W, E.maxWidth(a.gen, band)); list.push({ a, r }); }
    if (!list.length) continue;
    const opts = list.map(q => { if (q.r.lock) return [q.r.ch]; let W = q.r.width, al = may(q.a, band), o = choices(band, W, al, ok); while (!o.length && W > 20) { W /= 2; o = choices(band, W, al, ok); } if (o.length) q.r.width = W; return o.length ? o : [q.r.ch]; }), R = list.map(({ a, r }) => ({ ap: a, band, tx: r.tx, gain: r.gain, freq: band === '2.4' ? 2437 : band === '5' ? 5500 : 6185 }));
    const w = list.map((q, i) => list.map((_, j) => i === j ? 0 : q.a === list[j].a ? 80 : Math.max(0, (E.link(p, R[j], R[i].ap.x, R[i].ap.y, R[i].ap.f || 0).rssi + E.link(p, R[i], R[j].ap.x, R[j].ap.y, R[j].ap.f || 0).rssi) / 2 + 105)));
    // AP's die elkaar niet horen, kunnen elkaar toch storen bij mensen ertussenin: kijk daarom ook op de vloer
    const F = p.floors?.length || 1, sum = list.map(() => list.map(() => 0)), served = list.map(() => 0);
    for (let f = 0; f < F; f++) { const c = inside(p, f), k = Math.ceil(c.length / 350); c.forEach((q, x) => { if (x % k) return; const v = R.map(r => E.seen(p, r, q.x, q.y, f)), b = v.indexOf(Math.max(...v)); served[b]++; v.forEach((s, j) => { if (j !== b && s > -92) sum[b][j] += s + 92; }); }); }
    for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) if (list[i].a !== list[j].a && i !== j) w[i][j] = Math.max(w[i][j], 1.5 * Math.max(served[i] ? sum[i][j] / served[i] : 0, served[j] ? sum[j][i] / served[j] : 0));
    const sp = (i, ch) => { const [lo, hi] = E.spectrum(band, ch, list[i].r.width); return { band, lo, hi }; }, pick = list.map(() => null);
    const cost = (i, ch) => { const s = sp(i, ch); let c = band === '5' && s.lo >= 5250 ? 0.5 : 0; pick.forEach((q, j) => { if (j !== i && q != null) c += E.overlaps(s, sp(j, q)) ? w[i][j] ** 1.5 : 0; }); return c; };
    const best = i => opts[i].reduce((b, ch) => { const c = cost(i, ch); return c < b[1] - 1e-9 ? [ch, c] : b; }, [opts[i][0], Infinity])[0];
    const order = list.map((_, i) => i).sort((a, b) => w[b].reduce((x, y) => x + y, 0) - w[a].reduce((x, y) => x + y, 0));
    for (const i of order) pick[i] = best(i);
    for (let k = 0, ch = true; ch && k < 30; k++) { ch = false; for (const i of order) { const n = best(i); if (n !== pick[i] && cost(i, n) < cost(i, pick[i]) - 1e-9) { pick[i] = n; ch = true; } } }
    list.forEach((q, i) => { q.r.ch = pick[i]; });
  }
  return p;
}

/** Ruimtes op een verdieping (deuren dicht) met hun vloer, en per ruimte de nette plekken voor k AP's.
    De vloer wordt in k even grote stukken verdeeld (k-means), en elk AP hangt in het midden van zijn stuk: één AP dus midden in de ruimte, twee op een kwart en driekwart. */
function roomsOf(p, f) {
  const W = p.walls.filter(w => (w.f || 0) === f), g = new E.Grid({ ...p, walls: p.walls.map(w => ({ ...w, type: 'beton' })) }, f), M = new Map(), of = (x, y) => g.comp[g.at(x, y)];
  for (const c of floorCells(p, f)) { const k = of(c.x, c.y); if (!M.has(k)) M.set(k, { k, cells: [] }); M.get(k).cells.push(c); }
  const rooms = [...M.values()].filter(r => r.cells.length >= 8); for (const r of rooms) { r.size = r.cells.length * .25; r.memo = new Map(); r.pts = thin(r.cells, sizeFor(r.cells.length, 500)); for (const c of r.cells) c.g = gapTo(W, c.x, c.y); r.wide = Math.max(...r.cells.map(c => c.g)); }
  /** Vaste AP's (fixed) blijven hangen en krijgen hun eigen stuk. */
  const layout = (r, n, fixed = []) => {
    const id = n + '|' + fixed.map(q => q.x + ',' + q.y).join(';'); if (r.memo.has(id)) return r.memo.get(id); const P = r.pts, X = P.map(c => c.x), Y = P.map(c => c.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), starts = [];
    for (let c = 1; c <= n; c++) if (n % c === 0) starts.push(Array.from({ length: n }, (_, i) => ({ x: x0 + (x1 - x0) * (i % c + .5) / c, y: y0 + (y1 - y0) * (Math.floor(i / c) + .5) / (n / c) })));
    for (const p0 of fixed.length ? [fixed[0]] : [{ x: x0, y: y0 }, { x: x1, y: y0 }]) { const s = [...fixed]; if (!fixed.length) s.push(p0); while (s.length < n + fixed.length) s.push(P.reduce((b, c) => { const d = Math.min(...s.map(q => Math.hypot(q.x - c.x, q.y - c.y))); return d > b.d ? { x: c.x, y: c.y, d } : b; }, { d: -1 })); starts.push(s.slice(fixed.length)); }
    let best = null; starts.forEach((s, i) => {
      let q = s.map(c => ({ x: c.x, y: c.y })), sum = 0, part = []; for (let t = 0; t < 40; t++) { const A = q.map(() => [0, 0, 0]); part = q.map(() => []); sum = 0; for (const c of P) { let b = -1, d = 1e9; [...q, ...fixed].forEach((v, j) => { const e = (v.x - c.x) ** 2 + (v.y - c.y) ** 2; if (e < d) { d = e; b = j; } }); sum += d; if (b < q.length) { A[b][0] += c.x; A[b][1] += c.y; A[b][2]++; part[b].push(c); } } let far = 0; q = q.map((v, j) => { if (!A[j][2]) return v; const w = { x: A[j][0] / A[j][2], y: A[j][1] / A[j][2] }; far = Math.max(far, Math.hypot(w.x - v.x, w.y - v.y)); return w; }); if (far < .02) break; }
      const v = sum * (i < starts.length - (fixed.length ? 1 : 2) ? 1 : 1.08); if (!best || v < best.v - 1e-6) best = { v, q, part }; // een recht raster heeft de voorkeur
    });
    for (let t = 0; t < 3; t++) { const A = best.q.map(() => [0, 0, 0]), all = [...best.q, ...fixed]; for (const c of r.cells) { let b = -1, d = 1e9; all.forEach((v, j) => { const e = (v.x - c.x) ** 2 + (v.y - c.y) ** 2; if (e < d) { d = e; b = j; } }); if (b < n) { A[b][0] += c.x; A[b][1] += c.y; A[b][2]++; } } best.q = best.q.map((v, j) => A[j][2] ? { x: A[j][0] / A[j][2], y: A[j][1] / A[j][2] } : v); }
    const need = Math.min(1.5, r.wide * .8), fine = c => of(c.x, c.y) === r.k && gapTo(W, c.x, c.y) >= need && E.inArea(p, f, c.x, c.y);
    const out = best.q.map((c, i) => { if (fine(c)) return c; const L = best.part[i].length ? r.cells.filter(z => best.part[i].some(v => Math.abs(v.x - z.x) < 1.01 && Math.abs(v.y - z.y) < 1.01)) : r.cells; return L.reduce((b, z) => { const v = Math.hypot(z.x - c.x, z.y - c.y) + 3 * Math.max(0, need - z.g); return v < b.v ? { x: z.x, y: z.y, v } : b; }, { v: 1e9 }); }).map(c => ({ x: Math.round(c.x * 20) / 20, y: Math.round(c.y * 20) / 20 }));
    r.memo.set(id, out); return out;
  };
  return { rooms, layout, at: (x, y) => { const k = of(x, y); return rooms.find(r => r.k === k) || rooms.reduce((b, r) => { const d = Math.min(...r.pts.map(c => Math.hypot(c.x - x, c.y - y))); return d < b.d ? { r, d } : b; }, { d: 1e9 }).r; } };
}
/** Bestaande AP's netjes in hun ruimte hangen: evenveel per ruimte, elk in het midden van zijn deel. Geeft het aantal verschoven AP's. */
function tidy(p, f) {
  const R = roomsOf(p, f), M = new Map(); for (const a of p.aps) if ((a.f || 0) === f) { const r = R.at(a.x, a.y); if (r) M.set(r, [...(M.get(r) || []), a]); } let n = 0;
  for (const [r, A] of M) { const free = R.layout(r, A.length).slice(), pairs = A.flatMap(a => free.map(q => ({ a, q, d: Math.hypot(a.x - q.x, a.y - q.y) }))).sort((x, y) => x.d - y.d), done = new Set(), used = new Set(); for (const { a, q, d } of pairs) if (!done.has(a) && !used.has(q)) { done.add(a); used.add(q); if (d > .1) n++; a.x = q.x; a.y = q.y; } }
  return n;
}
/** Plafond-AP's (rondom stralend) plaatsen tot het gewenste signaal overal gehaald wordt.
    o: target (dBm), band, eirp, model, goal (%), second (tweede AP op -75), min (minimum aantal), max */
function autoPlace(p, f, o) {
  const all = floorCells(p, f), cells = thin(all, sizeFor(all.length, 1200)), cand = apSpots(p, f, Math.max(1, sizeFor(all.length, 350))), W = p.walls.filter(w => (w.f || 0) === f);
  const m = o.model.radios.find(r => r.band === o.band) || o.model.radios[1], freq = o.band === '2.4' ? 2437 : o.band === '5' ? 5500 : 6185, H = E.hang(p, { f, h: o.h || 2.7 });
  const sig = c => { const r = { ap: { x: c.x, y: c.y, f, h: H }, band: o.band, tx: o.eirp - m.gain, gain: m.gain, freq }, v = new Float32Array(cells.length); cells.forEach((q, i) => { v[i] = E.seen(p, r, q.x, q.y, f); }); return v; }, S = cand.map(sig);
  const n = cells.length, goal = o.keep?.length ? .975 : (o.goal || 99.9) / 100, need2 = o.keep?.length ? .78 : .85, chosen = [];
  // AP's die blijven hangen, tellen mee: per vakje hun sterkste en op een na sterkste signaal
  const keep = o.keep || [], X0 = new Float32Array(n).fill(-999), Y0 = new Float32Array(n).fill(-999), old = E.radiosOf({ ...p, aps: keep }).filter(r => r.band === o.band);
  for (const a of keep) { const R = old.filter(r => r.ap === a); if (R.length) cells.forEach((q, i) => { const v = Math.max(...R.map(r => E.seen(p, r, q.x, q.y, f))); if (v > X0[i]) { Y0[i] = X0[i]; X0[i] = v; } else if (v > Y0[i]) Y0[i] = v; }); }
  const value = set => { let a = 0, b = 0, soft = 0; for (let i = 0; i < n; i++) { let x = X0[i], y = Y0[i]; for (const c of set) { const v = S[c][i]; if (v > x) { y = x; x = v; } else if (v > y) y = v; } if (x >= o.target) a++; if (y >= -75) b++; soft += Math.max(-95, Math.min(x, o.target + 6)); } return { cov: a / n, sec: b / n, v: a / n + (o.second ? Math.min(b / n, 0.9) * 0.5 : 0) + soft / n / 2000 + set.reduce((t, c) => t + Math.min(cand[c].d ?? 0, 2.5), 0) / (set.length || 1) * .003 }; };
  const enough = v => v.cov >= goal && (!o.second || v.sec >= need2); let cur = keep.length ? value([]) : { cov: 0, sec: 0, v: -9 }; const min = Math.max(0, (o.min || 1) - keep.length);
  while (chosen.length < (o.max || 60) && (!enough(cur) || chosen.length < min)) {
    let bi = -1, bv = null; for (let c = 0; c < cand.length; c++) if (!chosen.includes(c)) { const v = value([...chosen, c]); if (!bv || v.v > bv.v) { bv = v; bi = c; } }
    if (bi < 0 || (chosen.length >= min && bv.cov - cur.cov < .003 && !(o.second && cur.sec < .85 && bv.sec - cur.sec > .01))) break; chosen.push(bi); cur = bv;
    if (chosen.length > 1) for (let i = 0; i < chosen.length; i++) { // eerder geplaatste AP's bijschuiven
      const rest = chosen.filter((_, k) => k !== i), here = cand[chosen[i]]; for (let c = 0; c < cand.length; c++) if (!chosen.includes(c) && Math.hypot(cand[c].x - here.x, cand[c].y - here.y) < 8) { const v = value([...rest, c]); if (v.v > cur.v + 1e-4) { chosen[i] = c; cur = v; } }
    }
  }
  for (let i = chosen.length - 1; i >= 0 && chosen.length > min; i--) { const rest = chosen.filter((_, k) => k !== i), v = value(rest); if (enough(v)) { chosen.splice(i, 1); cur = v; } }
  if (!chosen.length) return { spots: [], cov: cur.cov * 100, sec: cur.sec * 100, ok: enough(cur) };
  /* Hierboven staat alleen vast hoeveel AP's er ongeveer nodig zijn. Nu per ruimte: hoeveel hangen er, en dan elk AP in het midden van zijn deel. */
  const R = roomsOf(p, f), rooms = R.rooms, nr = rooms.length, area = all.length * .25, stay = rooms.map(() => []), sigs = new Map(); for (const a of keep) { const r = rooms.indexOf(R.at(a.x, a.y)); if (r >= 0) stay[r].push(a); }
  /** Liever niet dicht bij een muur, en liever in een kamer dan in een lange smalle gang: daar vangen de muren het signaal en hoort elk AP alle andere. */
  const spotCost = (r, c) => { const g = gapTo(W, c.x, c.y); return 1.2 * Math.max(0, 1 - g / 2.5) + (g < 2.3 ? 1.5 * Math.min(1, Math.max(0, r.size / (4 * g * g) - 4) / 4) : 0); }, full = v => v.cov >= goal - (keep.length ? 0 : .0035) && (!o.second || v.sec >= need2);
  const lay = (r, k) => { const id = r + ':' + k; if (!sigs.has(id)) sigs.set(id, k ? R.layout(rooms[r], k, stay[r]).map(c => ({ ...c, s: sig(c), r, bad: spotCost(rooms[r], c) })) : []); return sigs.get(id); };
  const judge = N => {
    const L = N.flatMap((k, r) => lay(r, k)), all2 = [...L, ...keep], one = area / all2.length; let a = 0, b = 0, hole = 0, far = 0;
    for (let i = 0; i < n; i++) { let x = X0[i], y = Y0[i], d = 1e9; for (const c of L) { const v = c.s[i]; if (v > x) { y = x; x = v; } else if (v > y) y = v; } for (const c of all2) d = Math.min(d, (c.x - cells[i].x) ** 2 + (c.y - cells[i].y) ** 2); if (x >= o.target) a++; if (x < -75) hole++; if (y >= -75) b++; far += d; }
    let near = 1; L.forEach((c, i) => { for (const q of [...L.slice(0, i), ...keep]) near = Math.min(near, Math.hypot(c.x - q.x, c.y - q.y) / Math.sqrt(one)); }); const small = L.reduce((t, c) => t + Math.max(0, 1 - rooms[c.r].size / one) + c.bad, 0) / Math.max(1, L.length), cov = a / n, sec = b / n;
    return { N, L, cov, sec, v: far / n / one + .6 * small + .5 * (1 - near) + 4 * (1 - cov) + 20 * Math.max(0, goal - cov) + (o.second ? 5 * Math.max(0, need2 - sec) : 0) + 20 * hole / n };
  };
  const better = N => { let b = judge(N); for (let go = true, t = 0; go && t < 30; t++) { go = false; let top = b; for (let i = 0; i < nr; i++) if (b.N[i]) for (let j = 0; j < nr; j++) if (j !== i) { const q = b.N.slice(); q[i]--; q[j]++; const v = judge(q); if (v.v < top.v - 1e-6) top = v; } if (top !== b) { b = top; go = true; } } return b; }; // één AP naar een andere ruimte
  const more = b => { let top = null; for (let i = 0; i < nr; i++) { const q = b.N.slice(); q[i]++; const v = judge(q); if (!top || v.v < top.v) top = v; } return better(top.N); }, less = b => { let top = null; for (let i = 0; i < nr; i++) if (b.N[i]) { const q = b.N.slice(); q[i]--; const v = judge(q); if (!top || v.v < top.v) top = v; } return top && better(top.N); };
  const N0 = rooms.map(() => 0); for (const c of chosen) N0[rooms.indexOf(R.at(cand[c].x, cand[c].y))]++;
  const run = best => { // bijhangen tot het genoeg is, en weghalen wat niet nodig is
    let total = best.L.length; while (!full(best) && total < (o.max || 60)) { const q = more(best); if (q.cov - best.cov < .003 && !(o.second && best.sec < .85 && q.sec - best.sec > .01)) break; best = q; total++; }
    while (total > Math.max(1, min)) { const q = less(best); if (!q || !full(q)) break; best = q; total--; } return best;
  };
  let fresh = judge(rooms.map(() => 0)); for (let i = 0; i < chosen.length; i++) fresh = more(fresh);
  const rank = b => b.v + .1 * b.L.length + (full(b) ? 0 : 5), best = [run(better(N0)), run(fresh)].sort((a, b) => rank(a) - rank(b))[0]; // twee beginpunten: het gevonden plan, en kamer voor kamer opgebouwd
  return { spots: best.L.map(c => ({ x: c.x, y: c.y })), cov: best.cov * 100, sec: best.sec * 100, ok: full(best) };
}
/** Deuren. doorSpot zoekt waar een deur van breedte W past bij punt q (reach = hoe dichtbij je moet klikken, in m):
    in een muur, of in een opening tussen twee muurstukken op één lijn. Geeft { i, a, z, x1, y1, x2, y2 } of null. */
const lenOf = w => Math.hypot(w.x2 - w.x1, w.y2 - w.y1), onFloor = (w, f) => (w.f || 0) === f;
const ends = w => [[w.x1, w.y1, w.x2, w.y2], [w.x2, w.y2, w.x1, w.y1]]; // eindpunt, met het andere uiteinde erachter
const toSeg = (q, x1, y1, x2, y2) => { const a = x2 - x1, b = y2 - y1, t = Math.max(0, Math.min(1, ((q.x - x1) * a + (q.y - y1) * b) / (a * a + b * b || 1))); return { d: Math.hypot(q.x - x1 - t * a, q.y - y1 - t * b), t }; };
function doorSpot(p, f, q, W, reach) {
  let b = null; const W0 = p.walls.map((w, i) => [w, i]).filter(([w]) => onFloor(w, f));
  if (W0.some(([w]) => w.type === 'deur' && toSeg(q, w.x1, w.y1, w.x2, w.y2).d < reach / 2)) return null; // daar zit al een deur
  for (const [w, i] of W0) { if (w.type === 'deur') continue; const L = lenOf(w), s = toSeg(q, w.x1, w.y1, w.x2, w.y2); if (L < .3 || s.d > reach || b && s.d >= b.d) continue; const h = Math.min(W, L) / 2, c = Math.max(h, Math.min(L - h, s.t * L)), at = v => [w.x1 + (w.x2 - w.x1) * v / L, w.y1 + (w.y2 - w.y1) * v / L], A = at(c - h), Z = at(c + h); b = { d: s.d, i, a: c - h, z: c + h, x1: A[0], y1: A[1], x2: Z[0], y2: Z[1] }; }
  const E1 = W0.filter(([w]) => w.type !== 'deur').flatMap(([w]) => ends(w)).filter(e => Math.hypot(e[0] - q.x, e[1] - q.y) < 3);
  for (const m of E1) for (const n of E1) { if (m === n) continue; const g = Math.hypot(n[0] - m[0], n[1] - m[1]); if (g < .5 || g > 2.6) continue; const ux = (n[0] - m[0]) / g, uy = (n[1] - m[1]) / g, out = e => { const l = Math.hypot(e[2] - e[0], e[3] - e[1]) || 1; return ((e[2] - e[0]) * ux + (e[3] - e[1]) * uy) / l; };
    if (out(m) > -.99 || out(n) < .99) continue; const s = toSeg(q, m[0], m[1], n[0], n[1]); if (s.d > reach || b && s.d > b.d - 1e-6) continue; if (W0.some(([w]) => w.type === 'deur' && toSeg({ x: (m[0] + n[0]) / 2, y: (m[1] + n[1]) / 2 }, w.x1, w.y1, w.x2, w.y2).d < .2)) continue; b = { d: s.d, i: -1, x1: m[0], y1: m[1], x2: n[0], y2: n[1] }; }
  return b;
}
/** Deur plaatsen op een plek van doorSpot. Geeft de nieuwe deur terug. */
function addDoor(p, f, s, W) {
  const door = { type: 'deur', f, x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }; if (s.i < 0) { p.walls.push(door); return door; }
  const w = p.walls[s.i], a = { ...w, x2: s.x1, y2: s.y1 }, z = { ...w, x1: s.x2, y1: s.y2 }; for (const v of [a, z]) delete v.auto; if (w.auto) { a.auto = z.auto = true; }
  p.walls.splice(s.i, 1, ...[a, door, z].filter(v => v === door || lenOf(v) > .05)); if (lenOf(door) < W - .01) setDoorWidth(p, door, W); return door;
}
/** Breedte van een deur aanpassen; de muren ernaast schuiven mee. Geeft de breedte die gelukt is. */
function setDoorWidth(p, w, W) {
  W = Math.max(.5, Math.min(4, W)); const L = lenOf(w); if (!(L > 0)) return L; const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, f = w.f || 0;
  const side = k => { const x = k < 0 ? w.x1 : w.x2, y = k < 0 ? w.y1 : w.y2; for (const v of p.walls) { if (v === w || v.type === 'deur' || !onFloor(v, f)) continue; const l = lenOf(v); for (const [n, e] of ends(v).entries()) if (Math.hypot(e[0] - x, e[1] - y) < .12 && ((e[2] - e[0]) * ux + (e[3] - e[1]) * uy) * k > .99 * l) return { v, n, l }; } return null; };
  const A = side(-1), B = side(1); let da = 0, db = 0; const d = W - L;
  if (d > 0) { const ra = A ? Math.max(0, A.l - .1) : 0, rb = B ? Math.max(0, B.l - .1) : 0; da = Math.min(ra, d / 2); db = Math.min(rb, d - da); da = Math.min(ra, d - db); }
  else if (A && B) da = db = d / 2; else if (A) da = d; else db = d;
  const move = (k, m, S) => { if (!m) return; const X = k < 0 ? w.x1 - ux * m : w.x2 + ux * m, Y = k < 0 ? w.y1 - uy * m : w.y2 + uy * m; if (S) { if (S.n) { S.v.x2 = X; S.v.y2 = Y; } else { S.v.x1 = X; S.v.y1 = Y; } } else { /* geen muur in het verlengde: de vrijgekomen ruimte wordt muur */ const t = p.walls.find(v => v !== w && v.type !== 'deur' && onFloor(v, f) && toSeg({ x: w.x2, y: w.y2 }, v.x1, v.y1, v.x2, v.y2).d < .15); p.walls.push({ type: t && t.type !== 'buiten' ? t.type : 'gips', f, x1: X, y1: Y, x2: w.x2, y2: w.y2 }); } if (k < 0) { w.x1 = X; w.y1 = Y; } else { w.x2 = X; w.y2 = Y; } };
  move(-1, da, A); move(1, db, B); return lenOf(w);
}
const api = { roomsOf, tidy, doorSpot, addDoor, setDoorWidth, goalOf, profileFor, fitProfile, starters, applyProfile, rechannel, profile, presets, setCountry, localize, choices, power, inside, walkable, floorCells, apSpots, gapTo, coverage, channels, autoPlace };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamPlan = api;
})(typeof self !== 'undefined' ? self : this, typeof require !== 'undefined' ? require('./engine.js') : self.Roam);
