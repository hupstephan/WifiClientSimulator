/* WifiClientSimulator muurherkenning: haalt horizontale en verticale muren, deuren en glas uit een plattegrondafbeelding.
   Geen DOM: invoer is RGBA-data plus de schaal (meter per pixel), uitvoer zijn muren in meters.
   Werking: lijnen zoeken, dubbele lijnen samenvoegen, openingen en deurbogen herkennen, daarna binnen en buiten bepalen. */
(function (root) {
'use strict';
function threshold(lum) { // Otsu, begrensd zodat lichte vullingen niet meetellen
  const h = new Float64Array(256); for (const v of lum) h[v]++; const N = lum.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
  let wb = 0, sb = 0, best = 0, t = 128; for (let i = 0; i < 256; i++) { wb += h[i]; if (!wb || wb === N) continue; sb += i * h[i]; const d = sb / wb - (sum - sb) / (N - wb), v = wb * (N - wb) * d * d; if (v > best) { best = v; t = i; } }
  return Math.max(70, Math.min(170, t));
}
/** Grens donker/licht bij gevoeligheid 1..10; 5,5 is de automatisch bepaalde grens, 10 pakt bijna elk grijs mee. */
const limitAt = (lum, v) => { const b = threshold(lum); return v <= 5.5 ? 55 + (b - 55) * (v - 1) / 4.5 : b + (246 - b) * (v - 5.5) / 4.5; };
/** Kleur van het papier: de meest voorkomende tint in de lichte helft. */
function paper(lum) { const h = new Float64Array(256); for (const v of lum) h[v]++; let n = 0, m = 0; while (m < 255 && n < lum.length / 2) n += h[m++]; let b = m, best = 0; for (let i = Math.max(60, m - 40); i < 256; i++) { const v = (h[i - 1] || 0) + h[i] + (h[i + 1] || 0); if (v > best) { best = v; b = i; } } return b; }
/** Muren zoeken. Op de automatische stand worden enkele grenzen tussen licht en donker geprobeerd en wint de tekening die het best klopt:
    gesloten gevel, veel deurbogen, lange muren en weinig losse eindjes. o.v schuift vanaf die grens naar strenger of ruimer. */
function detect(img, w, h, s, o = {}) {
  const N = w * h, lum = new Uint8Array(N), blue = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const r = img[i * 4], g = img[i * 4 + 1], b = img[i * 4 + 2]; lum[i] = r * .3 + g * .59 + b * .11; if (b - r > 45 && b > g - 10) blue[i] = 1; }
  const bg = paper(lum); if (bg < 246) { const f = new Uint8Array(256); for (let i = 0; i < 256; i++) f[i] = Math.min(255, Math.round(i * 250 / bg)); for (let i = 0; i < N; i++) lum[i] = f[lum[i]]; } // grijs papier wit maken
  const B = Math.min(250, Math.max(bg, 246)), v = o.v ?? 5.5, auto = threshold(lum), tries = [...new Set([auto, 150, 185, 210, 228])].filter(t => t >= auto).sort((a, b) => a - b);
  let best = null; for (const t of tries) { const r = lines1(lum, blue, w, h, s, { ...o, thr: t, bg: B }); r.score = r.walls.length ? r.len + r.doors - 4 * r.loose + (r.closed ? 20 : 0) : -1; r.thr = t; if (!best || r.score > best.score * 1.1) best = r; }
  if (Math.abs(v - 5.5) > .01) { const t0 = best.thr, t = v < 5.5 ? 45 + (t0 - 45) * (v - 1) / 4.5 : t0 + (B - 6 - t0) * (v - 5.5) / 4.5; best = lines1(lum, blue, w, h, s, { ...o, thr: t, bg: B }); best.thr = t; }
  return best;
}
function lines1(lum, blue, w, h, s, o) {
  const N = w * h, px = m => Math.max(1, Math.round(m / s));
  const thr = o.thr, ink = new Uint8Array(N); for (let i = 0; i < N; i++) ink[i] = lum[i] < thr || (blue[i] && lum[i] < Math.max(215, thr)) ? 1 : 0;
  const soft = new Uint8Array(N), sthr = Math.min(o.bg - 14, Math.max(thr + 60, thr + (o.bg - thr) * .6)); for (let i = 0; i < N; i++) soft[i] = lum[i] < sthr ? 1 : 0; // deurbogen zijn vaak dunner en lichter getekend
  // Kleine losse vormen (tekst, symbolen) weglaten
  const keep = new Uint8Array(N), seen = new Uint8Array(N), st = new Int32Array(N), minC = px(1);
  for (let i = 0; i < N; i++) if (ink[i] && !seen[i]) {
    let n = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[n++] = i; seen[i] = 1;
    while (k < n) { const c = st[k++], x = c % w, y = (c - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (ink[j] && !seen[j]) { seen[j] = 1; st[n++] = j; } } }
    if (Math.max(x1 - x0, y1 - y0) >= minC) for (let q = 0; q < n; q++) keep[st[q]] = 1;
  }
  // Lijnen: a = lengterichting, b = dwarsrichting. dir 0 = horizontaal, 1 = verticaal
  const at = (m, d, a, b) => { const x = d ? b : a, y = d ? a : b; return x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]; };
  const minL = px(o.min || 0.5), lines = [[], []];
  // Holle muren dichtmaken: tussen twee evenwijdige lijnen op muurdikte van elkaar wordt de ruimte gevuld, zodat elk stuk één muur met één dikte is
  const solidM = [0, 1].map(d => { const A = d ? h : w, B = d ? w : h, long = new Uint8Array(N), m = keep.slice(), idx = (a, b) => d ? a * w + b : b * w + a, max = px(.42);
    for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) if (keep[idx(a, b)]) { const s0 = a; let e = a, gap = 0; for (; a < A && gap <= 1; a++) if (keep[idx(a, b)]) { e = a; gap = 0; } else gap++; if (e - s0 + 1 >= minL) for (let q = s0; q <= e; q++) long[idx(q, b)] = 1; a--; }
    for (let a = 0; a < A; a++) { let last = -1; for (let b = 0; b < B; b++) if (long[idx(a, b)]) { if (last >= 0 && b - last > 1 && b - last <= max) for (let q = last + 1; q < b; q++) m[idx(a, q)] = 1; last = b; } }
    return m; });
  for (const d of [0, 1]) {
    const A = d ? h : w, B = d ? w : h, M = solidM[d]; let open = [];
    for (let b = 0; b < B; b++) {
      const runs = []; for (let a = 0; a < A; a++) if (at(M, d, a, b)) { const s0 = a; let e = a, gap = 0; for (; a < A && gap <= 1; a++) if (at(M, d, a, b)) { e = a; gap = 0; } else gap++; if (e - s0 + 1 >= minL) runs.push([s0, e]); a--; }
      const next = []; for (const r of runs) { const g = open.find(q => { const ov = Math.min(q.l1, r[1]) - Math.max(q.l0, r[0]); return ov > 0.7 * Math.min(q.l1 - q.l0, r[1] - r[0]) && ov > 0.5 * Math.max(q.l1 - q.l0, r[1] - r[0]); }); if (g) { g.b1 = b; g.a0 = Math.min(g.a0, r[0]); g.a1 = Math.max(g.a1, r[1]); g.l0 = r[0]; g.l1 = r[1]; if (!next.includes(g)) next.push(g); } else { const n = { a0: r[0], a1: r[1], l0: r[0], l1: r[1], b0: b, b1: b, n: 1 }; lines[d].push(n); next.push(n); } }
      open = next;
    }
    lines[d] = lines[d].filter(l => (l.b1 - l.b0 + 1) * s <= 0.9);
    // Dubbele lijnen (holle muur, kozijn) samenvoegen tot één muur
    const L = lines[d].sort((p, q) => (q.a1 - q.a0) - (p.a1 - p.a0)), out = [];
    for (const l of L) { const g = out.find(q => { const lo = Math.min(q.b0, l.b0), hi = Math.max(q.b1, l.b1), ov = Math.min(q.a1, l.a1) - Math.max(q.a0, l.a0); return (hi - lo + 1) * s <= 0.5 && ov > 0.6 * (l.a1 - l.a0); }); if (g) { g.b0 = Math.min(g.b0, l.b0); g.b1 = Math.max(g.b1, l.b1); g.a0 = Math.min(g.a0, l.a0); g.a1 = Math.max(g.a1, l.a1); } else out.push(l); }
    lines[d] = out;
  }
  const mid = l => (l.b0 + l.b1) / 2, th = l => l.b1 - l.b0 + 1;
  // Kader van het tekenblad: lange lijnen langs de rand waar niets op aansluit
  for (const d of [0, 1]) { const A = d ? h : w, B = d ? w : h; lines[d] = lines[d].filter(l => { if (l.a1 - l.a0 < A * .85 || Math.min(mid(l), B - mid(l)) > B * .04) return true; const n = lines[1 - d].filter(q => q.a1 - q.a0 < B * .85 && Math.min(Math.abs(q.a0 - mid(l)), Math.abs(q.a1 - mid(l))) < px(.35)).length; return n > 1; }); }

  const arc = (d, a, b, r, dir) => { // kwartcirkel van een draaideur, scharnier op (a, b)
    for (const side of [-1, 1]) { let hit = 0, n = 0; for (let g = 15; g <= 75; g += 5) { n++; const A = a + dir * r * Math.cos(g * Math.PI / 180), B = b + side * r * Math.sin(g * Math.PI / 180), k = Math.max(1, Math.round(r * .09)); let f = 0; for (let i = -k; i <= k && !f; i++) for (let j = -k; j <= k && !f; j++) f = at(soft, d, Math.round(A + i), Math.round(B + j)); hit += f; } if (hit >= n * .7) return side; } return 0;
  };
  const isDoor = (d, a0, a1, b, t) => { const g = a1 - a0; for (const off of [0, t / 2, -t / 2]) { if (arc(d, a0, b + off, g, 1) || arc(d, a1, b + off, g, -1)) return true; if (g * s > 1.3 && (arc(d, a0, b + off, g / 2, 1) || arc(d, a1, b + off, g / 2, -1))) return true; } return false; };
  const med = a => a.sort((x, y) => x - y)[a.length >> 1], sigOf = (f, t) => ({ t, fill: med(f.map(v => v[0])), blue: med(f.map(v => v[1])) > .5, n: Math.min(3, med(f.map(v => v[2]))), dark: med(f.map(v => v[4])) });
  const segs = []; let sure = 0;
  for (const d of [0, 1]) {
    const L = lines[d].sort((p, q) => p.a0 - q.a0), used = new Set();
    for (const l of L) if (!used.has(l)) { // alles op dezelfde lijn achter elkaar
      const row = [l]; used.add(l); for (const q of L) if (!used.has(q) && Math.abs(mid(q) - mid(l)) * s < .16) { const last = row[row.length - 1]; if (q.a0 > last.a1 - px(.2)) { row.push(q); used.add(q); } }
      row.forEach((q, i) => {
        const b = mid(q), T = Math.max(1, th(q)), prof = [], tag = [];
        for (let a = q.a0; a <= q.a1; a++) { let n = 0, bl = 0, cr = 0, lo = 255, hi = 255, down = true; for (let y = q.b0 - 2; y <= q.b1 + 2; y++) { const v = at(solidM[d], d, a, y), L = at(lum, d, a, y); if (v) { n++; bl += at(blue, d, a, y); } if (down) { if (L < lo) lo = L; else if (L > lo + 35 && lo < 200) { cr++; down = false; hi = L; } } else if (L > hi) hi = L; else if (L < hi - 35) { down = true; lo = L; } } /* cr = aantal lijnen naast elkaar */ let sum = 0; for (let y = q.b0; y <= q.b1; y++) sum += at(lum, d, a, y); prof.push([n / T, n ? bl / n : 0, cr, n, sum / T]); }
        const med = prof.map(p => p[0]).sort((x, y) => x - y)[prof.length >> 1];
        for (const p of prof) tag.push(p[1] > .5 ? 'g' : p[0] < .05 ? 'o' : T >= 4 && (p[2] >= 3 || (med > .65 && p[0] < .6 && p[2] === 2)) ? 'g' : T >= 5 && p[2] === 1 && p[0] < .6 ? 'd' : 'w'); // d = dunner stuk in dezelfde lijn
        const parts = []; tag.forEach((t, k) => { const e = parts[parts.length - 1]; if (e && e.t === t) e.e = k; else parts.push({ t, s: k, e: k }); });
        const m = []; for (const p of parts) { const e = m[m.length - 1], len = (p.e - p.s + 1) * s; if (e && (e.t === p.t || len < (p.t === 'w' || p.t === 'd' ? .45 : .4))) e.e = p.e; else m.push({ ...p }); }
        if (m.length > 1 && (m[0].e - m[0].s + 1) * s < .3) { m[1].s = m[0].s; m.shift(); }
        for (const p of m) { const a0 = q.a0 + p.s, a1 = q.a0 + p.e, len = (a1 - a0) * s, door = p.t !== 'w' && p.t !== 'd' && len > .55 && len < 2.3 && isDoor(d, a0, a1, b, T); if (door) sure++; if (p.t === 'o' && !door) continue; const loc = prof.slice(p.s, p.e + 1).map(v => v[3]).sort((x, y) => x - y); segs.push({ d, a0, a1, b, t: p.t === 'd' ? loc[loc.length >> 1] : T, k: door ? 'deur' : p.t === 'g' ? 'glas' : 'muur', sig: sigOf(prof.slice(p.s, p.e + 1), p.t === 'd' ? loc[loc.length >> 1] : T) }); }
        const nx = row[i + 1]; if (nx) { const g = (nx.a0 - q.a1) * s; if (g > .55 && g < 2.3) { const yes = isDoor(d, q.a1, nx.a0, b, T); const real = v => (v.a1 - v.a0) * s > .45; if (yes || g <= 1.15 && real(q) && real(nx) && Math.max(th(q), th(nx)) < 2.2 * Math.min(th(q), th(nx)) + 2) { segs.push({ d, a0: q.a1, a1: nx.a0, b, t: T, k: 'deur' }); if (yes) sure++; } } else if (g > 0 && g <= .55) segs.push({ d, a0: q.a1, a1: nx.a0, b, t: T, k: 'muur' }); }
      });
    }
  }
  // Deuren aan hun draaiboog: langs elke muurlijn zoeken naar een kwartcirkel met deurblad, ook als de muurlijn doorloopt
  const swings = []; {
    const ring = (d, a, b, r, dir, side) => { let hit = 0, off = 0, n = 0; for (let g = 8; g <= 82; g += 4) { n++; const ca = dir * Math.cos(g * Math.PI / 180), sb = side * Math.sin(g * Math.PI / 180), p = R => { const A = Math.round(a + R * ca), B = Math.round(b + R * sb); return at(soft, d, A, B) || at(soft, d, A + 1, B) || at(soft, d, A, B + 1) ? 1 : 0; }; hit += p(r) || p(r - 1); off += (p(r * .8) + p(r * 1.17 + 1)) / 2; } return [hit / n, off / n]; };
    const blade = (d, a, b, side, max) => { let best = 0; for (let k = -2; k <= 2; k++) { let miss = 0, q = 2; for (; q <= max && miss < 3; q++) miss = at(soft, d, Math.round(a + k), Math.round(b + side * q)) ? 0 : miss + 1; best = Math.max(best, q - miss); } return best; }; // lengte van het deurblad
    const lo = .6 / s, hi = 1.3 / s, stepA = Math.max(1, .04 / s);
    for (const d of [0, 1]) for (const l of lines[d]) { const T = th(l), offs = [...new Set([0, T / 2, -T / 2].map(v => Math.round(mid(l) + v)))];
      for (let a = l.a0 - px(1.4); a <= l.a1 + px(1.4); a += stepA) for (const b of offs) for (const side of [-1, 1]) { const bl = blade(d, a, b, side, hi * 1.05) * 1.06; for (let r = lo; r <= Math.min(hi, bl); r += Math.max(1, .03 / s)) for (const dir of [-1, 1]) { const [h, o] = ring(d, a, b, r, dir, side); if (h > .82 && o < .45) swings.push({ d, b: mid(l), t: T, a0: dir > 0 ? a : a - r, a1: dir > 0 ? a + r : a, latch: a + dir * r, hinge: a, side, r, len: l.a1 - l.a0, dir, q: h - o + r * s * .05 }); } } }
    swings.sort((p, q) => q.q - p.q);
  }
  const uniq = []; for (const q of swings) if (!uniq.some(p => p.d === q.d && Math.abs(p.b - q.b) * s < .4 && Math.min(p.a1, q.a1) - Math.max(p.a0, q.a0) > .3 * Math.min(p.a1 - p.a0, q.a1 - q.a0))) uniq.push(q);
  // Hoe open is de muur op die plek? Bij twijfel tussen opening en deurblad wint de plek waar de muur echt onderbroken is.
  const gapOf = q => { const n = Math.round(q.a1 - q.a0), lo = Math.round(q.b - q.t / 2), hi = Math.round(q.b + q.t / 2); let open = 0, all = 0; for (let a = Math.round(q.a0 + n * .15); a <= q.a1 - n * .15; a++) { let c = 0; for (let b = lo; b <= hi; b++) c += at(solidM[q.d], q.d, a, b); all++; if (c < (hi - lo + 1) * .5) open++; } return all ? open / all : 0; };
  for (const q of uniq) q.gap = gapOf(q);
  const leaves = []; // elke boog heeft twee benen: de opening in de muur en het deurblad. De dikste, langste lijn is de muur.
  const same = (p, q) => p.d !== q.d && Math.abs(p.hinge - q.b) * s < .3 && Math.abs(p.b - q.hinge) * s < .3 && Math.abs(p.r - q.r) * s < .2;
  for (const q of uniq) { // plek vrijmaken in de muur en de deur erin zetten
    // aan de sluitkant moet een muur (of de andere helft van een dubbele deur) zitten, anders is het het openstaande deurblad
    const e = px(.35), wall = segs.some(p => p.k !== 'deur' && (p.d === q.d ? Math.abs(p.b - q.b) * s < .25 && (q.dir > 0 ? p.a1 > q.latch + px(.15) && p.a0 < q.latch + e : p.a0 < q.latch - px(.15) && p.a1 > q.latch - e) : (p.a1 - p.a0) * s > .6 && Math.abs(p.b - q.latch) < e && p.a0 - e <= q.b && p.a1 + e >= q.b)), twin = uniq.some(p => p !== q && p.d === q.d && Math.abs(p.b - q.b) * s < .25 && p.dir === -q.dir && Math.abs(p.latch - q.latch) < px(.2));
    if (!wall && !twin) continue; if (uniq.some(p => same(p, q) && (p.t * s > .06 || p.len > q.len) && p.gap > q.gap + .4)) continue; if (uniq.some(p => same(p, q) && !(q.gap > p.gap + .4) && (p.t > q.t * 1.3 || p.t > q.t * .77 && p.len > q.len * 1.3))) continue;
    leaves.push(q);
    const near = segs.filter(p => p.d === q.d && Math.abs(p.b - q.b) * s < .3), L = q.a1 - q.a0; if (!near.some(p => p.a0 < q.a1 + px(.35) && p.a1 > q.a0 - px(.35))) continue;
    const old = near.find(p => p.k === 'deur' && Math.min(p.a1, q.a1) - Math.max(p.a0, q.a0) > L * .4); if (old) old.arc = true; const D0 = old || q;
    for (const p of near) if (p !== old && !(old && p.k === 'deur') && p.a1 > D0.a0 && p.a0 < D0.a1) { const right = { ...p, a0: D0.a1 }; if (p.a0 < D0.a0 && p.a1 > D0.a1) { p.a1 = D0.a0; segs.push(right); } else if (p.a0 >= D0.a0 && p.a1 <= D0.a1) p.gone = true; else if (p.a0 < D0.a0) p.a1 = D0.a0; else p.a0 = D0.a1; }
    if (old) continue; segs.push({ d: q.d, a0: q.a0, a1: q.a1, b: q.b, t: q.t, k: 'deur', arc: true }); sure++;
  }
  for (let i = segs.length - 1; i >= 0; i--) if (segs[i].gone || segs[i].a1 - segs[i].a0 < 1) segs.splice(i, 1);
  // Openstaand deurblad: korte lijn haaks op het uiteinde van een deur
  const doors = segs.filter(q => q.k === 'deur'); let S = segs.filter(q => q.k !== 'muur' || !leaves.some(e => e.d !== q.d && Math.abs(q.b - e.hinge) < px(.15) && q.a1 - q.a0 < e.r * 1.3 + e.t && Math.min(Math.abs(q.a0 - e.b), Math.abs(q.a1 - e.b)) < px(.3) + e.t / 2) && !leaves.some(e => e.d !== q.d && Math.abs(q.b - e.latch) < px(.2) && (q.a1 - q.a0) * s < .75 && q.t * s < .12 + 1.5 * s && Math.min(Math.abs(q.a0 - e.b), Math.abs(q.a1 - e.b)) < px(.3) + e.t / 2) && !doors.some(e => { const L = e.a1 - e.a0; return e.d !== q.d && Math.abs(q.a1 - q.a0 - L) < L * .3 && q.t * s < .12 && Math.min(Math.abs(q.b - e.a0), Math.abs(q.b - e.a1)) < px(.15) && Math.min(Math.abs(q.a0 - e.b), Math.abs(q.a1 - e.b)) < px(.25); }));
  // Hoeken sluiten: uiteinden doortrekken tot de hartlijn van de dwarsmuur
  for (const q of S) if (q.k !== 'deur') for (const c of S) if (c.d !== q.d && c.a0 - px(.3) <= q.b && c.a1 + px(.3) >= q.b) { const r = c.t / 2 + px(.2); if (Math.abs(q.a0 - c.b) <= r) q.a0 = c.b; if (Math.abs(q.a1 - c.b) <= r) q.a1 = c.b; }
  // Meubels en losse lijnen: groepen die nergens op aansluiten
  const touch = (p, q) => { const e = px(p.k === 'deur' || q.k === 'deur' ? .3 : .2); if (p.d === q.d) return Math.abs(p.b - q.b) < e && p.a0 < q.a1 + e && q.a0 < p.a1 + e; return q.b > p.a0 - e && q.b < p.a1 + e && p.b > q.a0 - e && p.b < q.a1 + e; };
  const group = S.map(() => -1); let G = 0; const size = []; for (let i = 0; i < S.length; i++) if (group[i] < 0) { const q = [i]; group[i] = G; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let k = 0; k < q.length; k++) { const c = S[q[k]], X = c.d ? [c.b, c.b] : [c.a0, c.a1], Y = c.d ? [c.a0, c.a1] : [c.b, c.b]; x0 = Math.min(x0, X[0]); x1 = Math.max(x1, X[1]); y0 = Math.min(y0, Y[0]); y1 = Math.max(y1, Y[1]); for (let j = 0; j < S.length; j++) if (group[j] < 0 && touch(c, S[j])) { group[j] = G; q.push(j); } } size.push(Math.max(x1 - x0, y1 - y0) * s); G++; }
  S = S.filter((_, i) => size[group[i]] >= 4);
  if (!S.length) return { walls: [], doors: 0, loose: 0, len: 0, styles: 0 };
  // Buiten bepalen: vanaf de rand vollopen, met deuren en openingen dicht
  const c = .1, gw = Math.ceil(w * s / c) + 4, gh = Math.ceil(h * s / c) + 4, block = new Uint8Array(gw * gh), set = (x, y) => { const X = Math.round(x * s / c) + 2, Y = Math.round(y * s / c) + 2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (X + i >= 0 && Y + j >= 0 && X + i < gw && Y + j < gh) block[(Y + j) * gw + X + i] = 1; };
  const bar = (d, a0, a1, b) => { for (let a = a0; a <= a1; a += c / s / 2) d ? set(b, a) : set(a, b); set(d ? b : a1, d ? a1 : b); };
  for (const q of S) bar(q.d, q.a0, q.a1, q.b); for (const p of S) for (const q of S) if (p !== q && p.d === q.d && Math.abs(p.b - q.b) * s < .2 && q.a0 > p.a1 && (q.a0 - p.a1) * s < 3) bar(p.d, p.a1, q.a0, p.b);
  const out = new Uint8Array(gw * gh), Q = [0]; out[0] = 1; for (let k = 0; k < Q.length; k++) { const i = Q[k], x = i % gw; for (const j of [x ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, i - gw, i + gw]) if (j >= 0 && j < out.length && !out[j] && !block[j]) { out[j] = 1; Q.push(j); } }
  let ins = 0, bx0 = 1e9, bx1 = 0, by0 = 1e9, by1 = 0; for (const q of S) { const X = q.d ? [q.b, q.b] : [q.a0, q.a1], Y = q.d ? [q.a0, q.a1] : [q.b, q.b]; bx0 = Math.min(bx0, X[0]); bx1 = Math.max(bx1, X[1]); by0 = Math.min(by0, Y[0]); by1 = Math.max(by1, Y[1]); } for (let i = 0; i < out.length; i++) if (!out[i] && !block[i]) ins++;
  const closed = ins * c * c > .3 * (bx1 - bx0) * (by1 - by0) * s * s;
  const side = (q, k) => { let n = 0, t = 0; for (let f = .1; f < .95; f += .1) { t++; const a = q.a0 + (q.a1 - q.a0) * f, off = q.t / 2 + px(.3); if (closed) { const b = q.b + k * off, X = Math.round((q.d ? b : a) * s / c) + 2, Y = Math.round((q.d ? a : b) * s / c) + 2; n += X < 0 || Y < 0 || X >= gw || Y >= gh ? 1 : out[Y * gw + X]; } else n += S.some(r => r !== q && r.d === q.d && (r.b - q.b) * k > off && r.a0 <= a && r.a1 >= a) ? 0 : 1; } return n / t; };
  // Zelfde lijnstijl = zelfde invulling: stukken met gelijke dikte, aantal lijnen, vulling en tint vormen een groep
  const styles = []; for (const q of [...S].sort((a, b) => b.a1 - b.a0 - a.a1 + a.a0)) { if (q.k === 'deur' || !q.sig) continue; const g = q.sig, L = q.a1 - q.a0; let c = styles.find(c => c.blue === g.blue && c.n === g.n && Math.abs(c.t - g.t) <= Math.max(1.5, c.t * .25) && Math.abs(c.fill - g.fill) < .25 && Math.abs(c.dark - g.dark) < 45); if (!c) styles.push(c = { ...g, L: 0, glas: 0, id: styles.length + 1 }); c.t = (c.t * c.L + g.t * L) / (c.L + L); c.L += L; if (q.k === 'glas') c.glas += L; q.st = c; }
  // Gelijke dikte op de tekening = dezelfde muur. De diktes worden gegroepeerd over de hele tekening, dus kleine meetfouten tellen niet.
  const groups = [], tol = t => Math.max(1.6, t * .2), solid = S.filter(q => q.k === 'muur' && q.sig); for (const q of [...solid].sort((a, b) => b.a1 - b.a0 - a.a1 + a.a0)) { const L = q.a1 - q.a0; let g = null; for (const c of groups) if (Math.abs(c.t - q.t) <= tol(c.t) && (!g || Math.abs(c.t - q.t) < Math.abs(g.t - q.t))) g = c; if (!g) groups.push(g = { t: q.t, L: 0, out: 0 }); g.t = (g.t * g.L + q.t * L) / (g.L + L); g.L += L; q.g = g; }
  const total = groups.reduce((a, g) => a + g.L, 0); for (const g of [...groups].sort((a, b) => a.L - b.L)) { const m = groups.filter(c => c !== g && !c.to && Math.abs(c.t - g.t) <= (g.L < total * .06 ? Math.max(3, c.t * .4) : tol(c.t))).sort((a, b) => Math.abs(a.t - g.t) - Math.abs(b.t - g.t))[0]; if (m) { m.t = (m.t * m.L + g.t * g.L) / (m.L + g.L); m.L += g.L; g.to = m; } }
  for (const q of solid) while (q.g.to) q.g = q.g.to; const real = groups.filter(g => !g.to); real.forEach((g, i) => { g.id = 100 + i; });
  for (const q of solid) { const u = side(q, -1), v = side(q, 1); if (Math.max(u, v) > .5 && Math.min(u, v) < .5) q.g.out += q.a1 - q.a0; }
  const walls = []; const O = o.x || 0, OY = o.y || 0, r2 = v => Math.round(v * 100) / 100;
  for (const q of S) {
    const u = side(q, -1), v = side(q, 1); if (closed && !(q.k === 'deur' && q.arc) && u > .8 && v > .8) continue; // maatlijn of tekening buiten het gebouw
    if ((q.a1 - q.a0) * s < .12) continue; const outer = Math.max(u, v) > .5 && Math.min(u, v) < .5, T = (q.g?.t ?? q.t) * s, share = q.g ? q.g.out / q.g.L : 0, front = q.g ? share > .7 || outer && share > .15 : outer, glass = q.st ? q.st.glas > q.st.L / 2 : q.k === 'glas';
    const type = q.k === 'deur' ? 'deur' : glass ? (outer ? 'hr' : 'glas') : front ? 'buiten' : T >= .33 ? 'beton' : T >= .17 ? 'steen' : 'gips';
    const p = q.d ? [q.b, q.a0, q.b, q.a1] : [q.a0, q.b, q.a1, q.b]; walls.push({ type, auto: true, st: glass ? q.st?.id : q.g?.id ?? q.st?.id, x1: r2(p[0] * s + O), y1: r2(p[1] * s + OY), x2: r2(p[2] * s + O), y2: r2(p[3] * s + OY) });
  }
  // Aansluitende stukken van dezelfde soort samenvoegen
  for (let i = 0; i < walls.length; i++) for (let j = 0; j < walls.length; j++) { const p = walls[i], q = walls[j]; if (i === j || !p || !q || p.type !== q.type || p.st !== q.st || p.type === 'deur') continue; if (Math.abs(p.x2 - q.x1) < .06 && Math.abs(p.y2 - q.y1) < .06 && ((p.x1 === p.x2) === (q.x1 === q.x2))) { p.x2 = q.x2; p.y2 = q.y2; walls.splice(j, 1); if (j < i) i--; j = -1; } }
  // Losse eindjes: uiteinden van muren waar niets op aansluit. Veel daarvan wijst op meubels of tekst.
  const ends = walls.filter(w => w.type !== 'deur').flatMap(w => [[w, w.x1, w.y1], [w, w.x2, w.y2]]), hitW = (w, x, y) => { const a = w.x2 - w.x1, b = w.y2 - w.y1, t = Math.max(0, Math.min(1, ((x - w.x1) * a + (y - w.y1) * b) / (a * a + b * b || 1))); return Math.hypot(x - w.x1 - t * a, y - w.y1 - t * b) < .2; };
  const loose = ends.filter(([w, x, y]) => !walls.some(q => q !== w && hitW(q, x, y))).length, len = walls.reduce((a, w) => a + (w.type === 'deur' ? 0 : Math.hypot(w.x2 - w.x1, w.y2 - w.y1)), 0);
  return { walls, doors: sure, closed, loose, len, styles: real.length };
}
/** Hoeveel graden staat een scan scheef? 0 als hij recht staat of als het niet duidelijk is.
    Randen van lijnen worden langs elke hoek opgeteld; bij de juiste hoek vallen de muren samen in enkele hoge pieken. */
function tilt(img, w, h) {
  const k = Math.max(1, Math.round(Math.max(w, h) / 1000)), W = Math.floor(w / k), H = Math.floor(h / k), L = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = ((y * k + j) * w + x * k + i) * 4; t += img[q] * .3 + img[q + 1] * .59 + img[q + 2] * .11; } L[y * W + x] = t / k / k; }
  const hor = [], ver = [], m = Math.ceil(Math.max(W, H) * .01) + 1; // de rand van het blad telt niet mee
  for (let y = m; y < H - m; y++) for (let x = m; x < W - m; x++) { const i = y * W + x, gx = Math.abs(L[i + 1] - L[i - 1]), gy = Math.abs(L[i + W] - L[i - W]); if (gy > 50 && gy > 2 * gx) hor.push(x - W / 2, y - H / 2); else if (gx > 50 && gx > 2 * gy) ver.push(x - W / 2, y - H / 2); }
  if (hor.length + ver.length < 600) return 0;
  const R = Math.ceil(Math.hypot(W, H) / 2) + 2, score = g => { const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180), A = new Float64Array(2 * R), B = new Float64Array(2 * R); let t = 0; for (let i = 0; i < hor.length; i += 2) A[Math.round(hor[i + 1] * c - hor[i] * s) + R]++; for (let i = 0; i < ver.length; i += 2) B[Math.round(ver[i] * c + ver[i + 1] * s) + R]++; for (let i = 0; i < 2 * R; i++) t += A[i] * A[i] + B[i] * B[i]; return t; };
  const all = []; let g = 0, best = score(0); const zero = best; for (let q = -6; q <= 6.01; q += .1) { const v = score(q); all.push(v); if (v > best) { best = v; g = q; } }
  for (let q = g - .1, e = g + .101; q <= e; q += .02) { const v = score(q); if (v > best) { best = v; g = q; } }
  const mid = all.sort((a, b) => a - b)[all.length >> 1]; return Math.abs(g) < .12 || Math.abs(g) > 5.9 || best < zero * 1.1 || best < mid * 1.6 ? 0 : Math.round(g * 100) / 100;
}
/** Gebied herkennen: alles wat vanaf de rand van de tekening niet bereikbaar is.
    v = gevoeligheid 1..10: hoger telt lichtere lijnen mee en sluit grotere openingen in de gevel. walls: al getekende muren in meters. */
function area(img, w, h, s, o = {}) {
  let best = area1(img, w, h, s, o); if (!img || (o.v ?? 5.5) < 5.5) return best;
  // Lichte, grijze tekening: steeds lichtere lijnen laten meetellen. Het grootste gebied met de strakste rand wint.
  const score = P => P.reduce((t, p) => t + Math.abs(p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q.x * n.y - n.x * q.y; }, 0)) / 2 - .7 * p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + Math.hypot(q.x - n.x, q.y - n.y); }, 0), 0);
  let A = score(best); for (const m of [165, 190, 212, 228]) { const p = area1(img, w, h, s, { ...o, least: m }), a = score(p); if (p.length && (!best.length || a > A + Math.abs(A) * .04)) { best = p; A = a; } }
  return best;
}
function area1(img, w, h, s, o) {
  const v = Math.max(1, Math.min(10, o.v ?? 5.5)); let N = w * h, O = o.x || 0, OY = o.y || 0, ink = new Uint8Array(N);
  if (img) { const lum = new Uint8Array(N); for (let i = 0; i < N; i++) lum[i] = img[i * 4] * .3 + img[i * 4 + 1] * .59 + img[i * 4 + 2] * .11; const bg = paper(lum); if (bg < 246) for (let i = 0; i < N; i++) lum[i] = Math.min(255, Math.round(lum[i] * 250 / bg)); const t = Math.max(limitAt(lum, v), o.least || 0); for (let i = 0; i < N; i++) ink[i] = lum[i] < t ? 1 : 0;
    // Kader van het tekenblad weghalen: een dun, los lijnenspel dat bijna het hele blad omvat
    const seen = new Uint8Array(N), st = new Int32Array(N); for (let i = 0; i < N; i++) if (ink[i] && !seen[i]) { let n = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[n++] = i; seen[i] = 1; while (k < n) { const c = st[k++], x = c % w, y = (c - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && ink[j] && !seen[j]) { seen[j] = 1; st[n++] = j; } } } const bw = x1 - x0, bh = y1 - y0; if (Math.max(bw / w, bh / h) > .3 && Math.min(bw, bh) * s < 1 && n < .4 * (bw + 1) * (bh + 1)) { for (let q = 0; q < n; q++) ink[st[q]] = 0; continue; } /* losse maatlijn */ if (bw > w * .85 && bh > h * .85 && n < 2 * (bw + bh) * 5) { let edge = 0; for (let q = 0; q < n; q++) { const x = st[q] % w, y = (st[q] - x) / w; if (Math.min(x - x0, x1 - x, y - y0, y1 - y) < 6) edge++; } if (edge > n * .75) for (let q = 0; q < n; q++) ink[st[q]] = 0; } } }
  for (const q of o.walls || []) { const L = Math.hypot(q.x2 - q.x1, q.y2 - q.y1), n = Math.ceil(L / s * 2) + 1; for (let i = 0; i <= n; i++) { const x = Math.round((q.x1 + (q.x2 - q.x1) * i / n - O) / s), y = Math.round((q.y1 + (q.y2 - q.y1) * i / n - OY) / s); if (x >= 0 && y >= 0 && x < w && y < h) ink[y * w + x] = 1; } }
  { const p = Math.ceil((.3 + (v - 1) * .15) / s) + 3, W = w + 2 * p, H = h + 2 * p, big = new Uint8Array(W * H); for (let y = 0; y < h; y++) big.set(ink.subarray(y * w, y * w + w), (y + p) * W + p); ink = big; w = W; h = H; N = W * H; O -= p * s; OY -= p * s; } // lege marge, ook als de gevel tegen de rand van de tekening ligt
  // Afstand tot de dichtstbijzijnde 1 in m, in pixels (chamfer)
  const dist = m => { const d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = m[i] ? 0 : 1e6; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let b = d[i]; if (x) b = Math.min(b, d[i - 1] + 1); if (y) { b = Math.min(b, d[i - w] + 1); if (x) b = Math.min(b, d[i - w - 1] + 1.414); if (x < w - 1) b = Math.min(b, d[i - w + 1] + 1.414); } d[i] = b; } for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let b = d[i]; if (x < w - 1) b = Math.min(b, d[i + 1] + 1); if (y < h - 1) { b = Math.min(b, d[i + w] + 1); if (x) b = Math.min(b, d[i + w - 1] + 1.414); if (x < w - 1) b = Math.min(b, d[i + w + 1] + 1.414); } d[i] = b; } return d; };
  const flood = open => { const out = new Uint8Array(N), st = new Int32Array(N); let n = 0; const push = i => { if (!out[i] && open(i)) { out[i] = 1; st[n++] = i; } }; for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); } while (n) { const i = st[--n], x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < N - w) push(i + w); } return out; };
  const R = (.3 + (v - 1) * .15) / s, d = dist(ink), out = flood(i => d[i] > R), far = dist(out); // openingen tot ongeveer 2R zijn dicht
  const inn = new Uint8Array(N); for (let i = 0; i < N; i++) inn[i] = far[i] > R + 1 ? 1 : 0; // rand terug naar de gevel
  // Dunne uitsteeksels zoals maatlijnen weghalen
  const no = new Uint8Array(N); for (let i = 0; i < N; i++) no[i] = inn[i] ? 0 : 1; const dn = dist(no), core = new Uint8Array(N), k = .6 / s; for (let i = 0; i < N; i++) core[i] = dn[i] > k ? 1 : 0; const dc = dist(core); for (let i = 0; i < N; i++) inn[i] = inn[i] && dc[i] <= k * 1.5 ? 1 : 0;
  const lab = new Int32Array(N), st = new Int32Array(N), comp = []; for (let i = 0; i < N; i++) if (inn[i] && !lab[i]) { const id = comp.length + 1; let n = 0, c = 0; st[n++] = i; lab[i] = id; while (n) { const q = st[--n], x = q % w; c++; for (const j of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (j >= 0 && j < N && inn[j] && !lab[j]) { lab[j] = id; st[n++] = j; } } comp.push({ id, c, i }); }
  const big = Math.max(0, ...comp.map(c => c.c)), polys = [];
  for (const c of comp.filter(c => c.c > big * .15 && c.c * s * s > 6).slice(0, 8)) {
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === c.id; let x = c.i % w, y = (c.i - x) / w, dir = 0; const X0 = x, Y0 = y, pts = []; // rand volgen langs de pixelhoeken, gebied rechts
    for (let g = 0; g < 4 * N; g++) { pts.push({ x, y }); const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], R1 = [[0, 0], [-1, 0], [-1, -1], [0, -1]], L1 = [[0, -1], [0, 0], [-1, 0], [-1, -1]]; const r = on(x + R1[dir][0], y + R1[dir][1]), l = on(x + L1[dir][0], y + L1[dir][1]); if (l) dir = (dir + 3) % 4; else if (!r) dir = (dir + 1) % 4; x += D[dir][0]; y += D[dir][1]; if (x === X0 && y === Y0) break; }
    const dp = (a, e) => { const out = []; const go = (i, j) => { let m = 0, k = -1; const p = a[i], q = a[j], L = Math.hypot(q.x - p.x, q.y - p.y) || 1; for (let t = i + 1; t < j; t++) { const d = L === 1 && p.x === q.x && p.y === q.y ? Math.hypot(a[t].x - p.x, a[t].y - p.y) : Math.abs((q.x - p.x) * (p.y - a[t].y) - (p.x - a[t].x) * (q.y - p.y)) / L; if (d > m) { m = d; k = t; } } if (m > e) { go(i, k); go(k, j); } else out.push(a[i]); }; go(0, a.length - 1); return out; };
    const mid = pts.length >> 1, e = Math.max(1.5, .35 / s); let P = [...dp(pts.slice(0, mid + 1), e), ...dp([...pts.slice(mid), pts[0]], e)];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y); if (dy < dx * .12) a.y = b.y = (a.y + b.y) / 2; else if (dx < dy * .12) a.x = b.x = (a.x + b.x) / 2; } // bijna recht wordt recht
    P = P.filter((q, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) > Math.hypot(b.x - a.x, b.y - a.y) * .5; });
    if (P.length > 2) polys.push(P.map(q => ({ x: Math.round((q.x * s + O) * 100) / 100, y: Math.round((q.y * s + OY) * 100) / 100 })));
  }
  return polys;
}
const api = { tilt, detect, area };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamDetect = api;
})(typeof self !== 'undefined' ? self : this);
