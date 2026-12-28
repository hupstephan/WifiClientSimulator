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
const sizeFor = (n, max) => Math.max(0.5, Math.ceil(Math.sqrt(n * 0.25 / max) * 2) / 2);
/** Deel van de vloer (%) met minstens -67, -70 en -75 dBm, en met een tweede AP op -75 dBm. */
/** Strengste signaaleis van de gebieden op een verdieping, of null. */
function goalOf(p, f) { const v = (p.areas || []).filter(a => a.kind === 'in' && (a.f || 0) === f && a.req?.rssi?.[0] != null).map(a => a.req.rssi[0]); return v.length ? Math.max(...v) : null; }
function coverage(p, f, band, level = -67) {
  let cells = walkable(p, f); cells = thin(cells, sizeFor(cells.length, 1500)); const rs = E.radiosOf(p).filter(r => r.band === band), c = { voip: 0, fast: 0, slow: 0, second: 0, goal: 0 };
  for (const q of cells) { let a = -999, b = -999, ap = null; for (const r of rs) { const v = E.seen(p, r, q.x, q.y, f); if (v > a) { if (ap !== r.ap) b = a; a = v; ap = r.ap; } else if (v > b && r.ap !== ap) b = v; } if (a >= level) c.goal++; if (a >= -67) c.voip++; if (a >= -70) c.fast++; if (a >= -75) c.slow++; if (b >= -75) c.second++; }
  for (const k in c) c[k] = cells.length ? c[k] / cells.length * 100 : 0; return c;
}

/** Standaard radioprofiel. Kanalen per band die gebruikt mogen worden, breedte, laagste snelheid en EIRP-grenzen. */
const profile = () => ({ ch: { '2.4': [1, 6, 11], '5': E.CHANNELS['5'].slice(), '6': E.CHANNELS['6'].slice() }, width: { '2.4': 20, '5': 40, '6': 80 }, min: { '2.4': 12, '5': 12, '6': 12 }, emax: { '2.4': 14, '5': 18, '6': 21 }, emin: { '2.4': 8, '5': 11, '6': 14 }, ft: { ...E.FEATURES } });
/** Een AP-profiel: generatie, radio's, kanalen, vermogen en functies. AP's met dit profiel volgen elke wijziging. */
function profileFor(gen, id, name) {
  const g = parseInt(gen), six = gen === '6e' || gen === '7', q = { id, name, gen: String(gen), on: { '2.4': g === 4, '5': true, '6': six, '5b': false }, nss: { '2.4': 2, '5': g === 4 ? 2 : g === 5 ? 3 : gen === '6' ? 2 : 4, '6': 4, '5b': 4 }, ...profile() };
  q.ch['6'] = E.PSC.slice(); if (gen === '7') q.width['6'] = 160; if (g > 4) Object.assign(q.ft, { r11: true, k11: true, v11: false }); else Object.assign(q.ft, { r11: false, k11: false, v11: false }); return fitProfile(q);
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
const PRESETS = {
  '2.4': { '1, 6, 11': [1, 6, 11], '1, 5, 9, 13': [1, 5, 9, 13], '1, 7, 13': [1, 7, 13] },
  '5': { 'All': E.CHANNELS['5'], 'Without DFS': [36, 40, 44, 48], 'Without weather radar': E.CHANNELS['5'].filter(c => c < 116 || c > 128), '100 and up only': E.CHANNELS['5'].filter(c => c >= 100) },
  '6': { 'All': E.CHANNELS['6'], 'PSC only': [5, 21, 37, 53, 69, 85] }
};
/** Kanalen die met deze breedte mogen. Op 5 GHz moeten alle 20 MHz-delen aan staan, op 6 GHz alleen het hoofdkanaal. */
function choices(band, width, allow) {
  if (band === '2.4') return allow.slice(); const seen = new Set(), out = [];
  for (const ch of E.CHANNELS[band]) { const [lo, hi] = E.spectrum(band, ch, width); if (seen.has(lo)) continue; const part = E.CHANNELS[band].filter(c => { const a = E.spectrum(band, c, 20); return a[0] >= lo && a[1] <= hi; }); if (part.length * 20 < width) { seen.add(lo); continue; }
    if (band === '5' ? part.every(c => allow.includes(c)) : allow.includes(ch)) { seen.add(lo); out.push(ch); } }
  return out;
}
/** Vermogen verlagen zolang de dekking op peil blijft: minder storing tussen AP's. Geeft de gemiddelde daling terug. */
/** emin en emax gelden voor AP's zonder profiel; met een profiel gelden de grenzen daarvan. */
function power(p, band, { target = -67, goal = 97, emin = 8, emax = 23, second = false } = {}) {
  const list = [], top = [], low = []; for (const a of p.aps) for (const r of a.radios) if (r.on && r.band === band) { const q = a.pf ? E.profOf(p, a) : null, hi = q ? q.emax[band] : emax; top.push(hi); low.push(q ? q.emin[band] : emin); r.tx = hi - r.gain; list.push(r); } if (!list.length) return 0; const rs = E.radiosOf(p).filter(r => r.band === band), F = p.floors?.length || 1, drop = rs.map(() => 0), M = [];
  for (let f = 0; f < F; f++) if (rs.some(r => (r.ap.f || 0) === f)) { const all = walkable(p, f), c = thin(all, sizeFor(all.length, 700)); M.push(c.map(q => rs.map(r => E.seen(p, r, q.x, q.y, f)))); }
  const cov = m => { let n = 0; for (const v of m) { let b = -999; for (let i = 0; i < v.length; i++) if (v[i] - drop[i] > b) b = v[i] - drop[i]; if (b >= target) n++; } return n / m.length * 100; }, cov2 = m => { let n = 0; for (const v of m) { let k = 0; for (let i = 0; i < v.length; i++) if (v[i] - drop[i] >= -75) k++; if (k > 1) n++; } return n / m.length * 100; }, need = M.map(m => Math.min(goal, cov(m)) - .01), need2 = M.map(m => second ? Math.min(85, cov2(m)) - .01 : -1);
  for (let go = true; go;) { go = false; for (let i = 0; i < rs.length; i++) if (top[i] - drop[i] - 1 >= low[i]) { drop[i]++; if (M.every((m, k) => cov(m) >= need[k] && (!second || cov2(m) >= need2[k]))) go = true; else drop[i]--; } }
  list.forEach((r, i) => { r.tx = top[i] - drop[i] - r.gain; }); return drop.reduce((a, b) => a + b, 0) / drop.length;
}

/** Kanalen verdelen zodat AP's die elkaar horen, of samen bij mensen binnenkomen, zo min mogelijk delen. */
function channels(p, { bands = ['2.4', '5', '6'], width = {}, allow } = {}) {
  p = clone(p); const std = profile().ch, may = (a, b) => (allow || E.profOf(p, a)?.ch || std)[b];
  for (const band of bands) {
    const list = []; for (const a of p.aps) for (const r of a.radios) if (r.on && r.band === band) { const W = width[band] || a.pf && E.profOf(p, a)?.width?.[band]; if (W && !r.lock) r.width = Math.min(W, E.maxWidth(a.gen, band)); list.push({ a, r }); }
    if (!list.length) continue;
    const opts = list.map(q => { if (q.r.lock) return [q.r.ch]; let W = q.r.width, al = may(q.a, band), o = choices(band, W, al); while (!o.length && W > 20) { W /= 2; o = choices(band, W, al); } if (o.length) q.r.width = W; return o.length ? o : [q.r.ch]; }), R = list.map(({ a, r }) => ({ ap: a, band, tx: r.tx, gain: r.gain, freq: band === '2.4' ? 2437 : band === '5' ? 5500 : 6185 }));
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

/** Plafond-AP's (rondom stralend) plaatsen tot het gewenste signaal overal gehaald wordt.
    o: target (dBm), band, eirp, model, goal (%), second (tweede AP op -75), min (minimum aantal), max */
function autoPlace(p, f, o) {
  const all = walkable(p, f), cells = thin(all, sizeFor(all.length, 1200)), cand = thin(all, Math.max(1.5, sizeFor(all.length, 350)));
  const m = o.model.radios.find(r => r.band === o.band) || o.model.radios[1], freq = o.band === '2.4' ? 2437 : o.band === '5' ? 5500 : 6185, H = Math.min(o.h || 2.7, (p.net.H || 3.5) - 0.1);
  const S = cand.map(c => { const r = { ap: { x: c.x, y: c.y, f, h: H }, band: o.band, tx: o.eirp - m.gain, gain: m.gain, freq }, v = new Float32Array(cells.length); cells.forEach((q, i) => { v[i] = E.seen(p, r, q.x, q.y, f); }); return v; });
  const n = cells.length, goal = (o.goal || 97) / 100, chosen = [];
  const value = set => { let a = 0, b = 0, soft = 0; for (let i = 0; i < n; i++) { let x = -999, y = -999; for (const c of set) { const v = S[c][i]; if (v > x) { y = x; x = v; } else if (v > y) y = v; } if (x >= o.target) a++; if (y >= -75) b++; soft += Math.max(-95, Math.min(x, o.target + 6)); } return { cov: a / n, sec: b / n, v: a / n + (o.second ? Math.min(b / n, 0.9) * 0.5 : 0) + soft / n / 2000 }; };
  const enough = v => v.cov >= goal && (!o.second || v.sec >= 0.85); let cur = { cov: 0, sec: 0, v: -9 };
  while (chosen.length < (o.max || 60) && (!enough(cur) || chosen.length < (o.min || 1))) {
    let bi = -1, bv = null; for (let c = 0; c < cand.length; c++) if (!chosen.includes(c)) { const v = value([...chosen, c]); if (!bv || v.v > bv.v) { bv = v; bi = c; } }
    if (bi < 0 || (chosen.length >= (o.min || 1) && bv.v - cur.v < 0.002)) break; chosen.push(bi); cur = bv;
    if (chosen.length > 1) for (let i = 0; i < chosen.length; i++) { // eerder geplaatste AP's bijschuiven
      const rest = chosen.filter((_, k) => k !== i), here = cand[chosen[i]]; for (let c = 0; c < cand.length; c++) if (!chosen.includes(c) && Math.hypot(cand[c].x - here.x, cand[c].y - here.y) < 8) { const v = value([...rest, c]); if (v.v > cur.v + 1e-4) { chosen[i] = c; cur = v; } }
    }
  }
  for (let i = chosen.length - 1; i >= 0 && chosen.length > (o.min || 1); i--) { const rest = chosen.filter((_, k) => k !== i), v = value(rest); if (enough(v)) { chosen.splice(i, 1); cur = v; } }
  return { spots: chosen.map(c => ({ x: cand[c].x, y: cand[c].y })), cov: cur.cov * 100, sec: cur.sec * 100, ok: enough(cur) };
}
const api = { goalOf, profileFor, fitProfile, starters, applyProfile, rechannel, profile, PRESETS, choices, power, inside, walkable, coverage, channels, autoPlace };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamPlan = api;
})(typeof self !== 'undefined' ? self : this, typeof require !== 'undefined' ? require('./engine.js') : self.Roam);
