const test = require('node:test'), assert = require('node:assert');
const E = require('../src/engine.js'), S = require('../src/sample.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is niet ongeveer ${b}`);
const empty = () => ({ ...S.office(), walls: [], users: [] });

test('vrijeruimtedemping op 1 m bij 5190 MHz is ongeveer 46,8 dB', () => {
  const p = empty(), r = E.radiosOf(p)[0], l = E.link(p, r, r.ap.x, r.ap.y);
  assert.equal(r.freq, 5190); near(l.fspl1, 46.75, 0.1); near(l.d, 1.6, 0.01);
});
test('een betonwand kost 26 dB op 5 GHz', () => {
  const p = empty(), r = E.radiosOf(p)[0], a = E.link(p, r, 16, 5.5).rssi;
  p.walls = [{ type: 'beton', x1: 10, y1: 0, x2: 10, y2: 20 }]; near(a - E.link(p, r, 16, 5.5).rssi, 26, 1e-9);
});
test('ruis is -94 dBm bij 20 MHz en stijgt 3 dB per verdubbeling', () => { near(E.noise(20), -94, 0.1); near(E.noise(40) - E.noise(20), 3, 0.05); });
test('hoogste HE-snelheid klopt: 80 MHz, 2 streams, MCS 11 is ongeveer 1201 Mbps', () => near(E.phyRate(60, 80, 2, 6).rate, 1201, 3));
test('kanaalblokken: 36 en 40 vormen samen 40 MHz, 36 en 44 niet', () => {
  const b = ch => { const [lo, hi] = E.spectrum('5', ch, 40); return { band: '5', lo, hi }; };
  assert.ok(E.overlaps(b(36), b(40))); assert.ok(!E.overlaps(b(36), b(44)));
});
test('MOS daalt door verlies en vertraging', () => { assert.ok(E.mos(20, 0) > 4.2); assert.ok(E.mos(20, 0.1) < 3.2); assert.ok(E.mos(300, 0) < E.mos(50, 0)); });
test('looproute gaat niet door muren', () => {
  const p = S.office(), g = new E.Grid(p), path = g.path(4, 11.7, 14, 17); assert.ok(path);
  for (let i = 1; i < path.length; i++) assert.ok(g.free(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y));
  assert.equal(g.path(4, 11.7, 20, 16), null, 'liftschacht is dicht');
});
test('zelfde seed geeft exact hetzelfde resultaat', () => assert.deepEqual(E.run(S.office(), 60, 3).summary(), E.run(S.office(), 60, 3).summary()));
test('802.11r verkort de onderbreking en looproutes blijven gelijk', () => {
  const off = S.office(), on = S.office(); on.net.ft = true;
  const a = E.run(off, 300, 7), b = E.run(on, 300, 7), A = a.summary(), B = b.summary();
  assert.ok(A.roams > 3 && B.roams > 3); assert.ok(B.avgGap < A.avgGap / 2);
  a.users.forEach((u, i) => { near(u.x, b.users[i].x, 1e-9); near(u.y, b.users[i].y, 1e-9); });
});
test('oude client zonder 802.11r profiteert niet', () => {
  const p = S.office(); p.net.ft = true; p.users = [{ ...p.users[0], device: 'legacy' }];
  const r = E.run(p, 200, 7).users[0].st.roams; assert.ok(r.length); assert.ok(r.every(e => !e.ft && e.ms > 300));
});
test('meer belasting verhoogt de responstijd', () => {
  const p = S.office(), q = S.office(); q.users.forEach(u => u.activity = 'file'); assert.ok(E.run(q, 60, 7).summary().rtt > E.run(p, 60, 7).summary().rtt * 1.3);
});

test('een verdieping hoger kost een betonvloer extra', () => {
  const p = empty(); p.floors.push({}); const r = E.radiosOf(p)[0], a = E.link(p, r, 6, 5.5, 0), b = E.link(p, r, 6, 5.5, 1);
  assert.equal(a.slab, 0); assert.equal(b.slab, 19); assert.ok(b.rssi < a.rssi - 18);
});
test('muren op een andere verdieping tellen niet mee', () => {
  const p = empty(); p.floors.push({}); const r = E.radiosOf(p)[0], a = E.link(p, r, 16, 5.5, 0).rssi;
  p.walls = [{ type: 'beton', x1: 10, y1: 0, x2: 10, y2: 20, f: 1 }]; assert.equal(E.link(p, r, 16, 5.5, 0).rssi, a);
});
test('mensen gebruiken trap en lift en roamen naar een andere verdieping', () => {
  const p = S.office2(), s = new E.Sim(p, 7); const seen = new Set(); let lift = false;
  for (let i = 0; i < 6000; i++) { s.step(0.1); seen.add(Math.round(s.users[0].z)); lift ||= s.users.some(u => u.lift); }
  assert.deepEqual([...seen].sort(), [0, 1]); assert.ok(lift, 'iemand nam de lift');
  assert.ok(s.users[0].st.roams.some(e => ['a4', 'a5'].includes(e.to.split('/')[0])));
});
test('zonder trap is een andere verdieping onbereikbaar', () => { const p = S.office2(); p.stairs = []; assert.equal(new E.Sim(p).plan(0, 4, 11.7, 1, 5, 18), null); });

/* ---------- versie 0.3 ---------- */
const L = require('../src/plan.js'), D = require('../src/detect.js');
test('snelheden kloppen met de standaard', () => {
  near(E.phyRate(60, 80, 1, 5, 0.4).rate, 433.3, 0.1); near(E.phyRate(60, 80, 1, 5, 0.8).rate, 390, 0.1);
  near(E.phyRate(60, 20, 1, 6, 0.8).rate, 143.4, 0.1); near(E.phyRate(60, 160, 2, 7, 0.8).rate, 2882.4, 0.1);
});
test('400 ns bestaat niet voor Wi-Fi 6 en werkt averechts bij lange reflecties', () => {
  assert.equal(E.phyRate(60, 80, 2, 6, 0.4).rate, E.phyRate(60, 80, 2, 6, 0.8).rate); assert.ok(E.phyRate(60, 80, 2, 5, 0.4, 200).rate < E.phyRate(60, 80, 2, 5, 0.8, 200).rate);
});
const crowded = (k, fn) => { const p = S.office(), u = p.users; for (let i = 1; i < k; i++) p.users = [...p.users, ...u.map(q => ({ ...q, id: q.id + i, with: q.with && q.with + i }))]; fn?.(p); return p; }, feat = o => p => p.aps.forEach(a => { a.feat = { ...a.feat, ...o }; });
test('OFDMA verlaagt de overhead bij drukte', () => { const a = E.run(crowded(5, feat({ ofdma: false })), 60, 7).summary(), b = E.run(crowded(5, feat({ ofdma: true })), 60, 7).summary(); assert.ok(b.over < a.over * 0.8); assert.ok(b.util < a.util); });
test('airtime komt niet boven 100% uit bij gewone data', () => { const p = crowded(4); p.users.forEach(u => { u.activity = 'file'; }); const s = E.run(p, 60, 7); s.radios.forEach(r => assert.ok(r.util <= 1.02, r.id + ' ' + r.util)); });
test('meer SSID\'s met een lage snelheid kosten meer beacons', () => { const g = (ssid, min) => E.run(crowded(1, feat({ ssid, min })), 5, 7).radios[0].mgmt; assert.ok(g(8, 6) > 3.9 * g(2, 6)); assert.ok(g(4, 24) < g(4, 6)); });
test('deuren gaan open voor lopers en weer dicht', () => { const s = new E.Sim(S.office(), 7); let open = 0, shut = false; for (let i = 0; i < 1200; i++) { s.step(.1); if (s.open.size) open++; else if (open) shut = true; } assert.ok(open > 5 && shut); });
test('eigen demping van een muur gaat voor die van het materiaal', () => { const p = S.office(), w = p.walls[0]; assert.equal(E.wallDb(p, w, '5'), 21); p.mat = { buiten: { '5': 11 } }; assert.equal(E.wallDb(p, w, '5'), 11); w.db = { '5': 30 }; assert.equal(E.wallDb(p, w, '5'), 30); });
test('opname bevat elke persoon en de ranglijst loopt van slecht naar goed', () => { const s = new E.Sim(S.office(), 7, true); for (let i = 0; i < 600; i++) s.step(.1); assert.ok(s.frames.length >= 119 && s.frames.length < 145); assert.equal(s.frames[9].ids.length, s.users.length); const r = s.ranking(); assert.equal(r.length, s.users.length); for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score <= r[i].score); });
test('AP\'s automatisch plaatsen haalt het doel, en een strenger doel vraagt minstens evenveel AP\'s', () => {
  const p = S.office(), go = t => L.autoPlace(p, 0, { target: t, band: '5', eirp: 14, model: S.models.w6 }), a = go(-67), b = go(-75); assert.ok(a.ok && b.ok); assert.ok(a.spots.length >= b.spots.length);
});
test('kanalenplan scheidt AP\'s die elkaar horen', () => { const p = S.office2(); p.aps.forEach(a => { a.radios[1].ch = 36; }); const q = L.channels(p), s = new E.Sim(q); assert.ok(s.radios.every(r => !r.hear.length)); assert.ok(new E.Sim(p).radios.some(r => r.hear.length)); });
test('muren, glas en deur herkennen uit een getekend vierkant', () => {
  const w = 400, h = 300, d = new Uint8ClampedArray(w * h * 4).fill(255), box = (x, y, a, b, c = [0, 0, 0]) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) for (let k = 0; k < 3; k++) d[(j * w + i) * 4 + k] = c[k]; };
  box(40, 40, 320, 10); box(40, 250, 320, 10); box(40, 40, 10, 220); box(350, 40, 10, 220); box(200, 50, 4, 100); box(200, 180, 4, 70); // binnenmuur met opening van 0,9 m
  for (let g = 0; g <= 90; g++) for (let k = -1; k < 1; k++) { const x = Math.round(202 + (30 + k) * Math.sin(g * Math.PI / 180)), y = Math.round(150 + (30 + k) * Math.cos(g * Math.PI / 180)); box(x, y, 2, 2); } // deurboog
  box(80, 40, 60, 10, [70, 140, 230]);
  const r = D.detect(d, w, h, 1 / 30), n = t => r.walls.filter(q => q.type === t).length; assert.ok(n('buiten') >= 4); assert.equal(n('deur'), 1); assert.equal(n('gips'), 2); assert.equal(n('hr'), 1);
});

test('deur met doorlopende muurlijn: wel de opening, niet het deurblad, en gelijke lijnen krijgen gelijk materiaal', () => {
  const w = 480, h = 330, d = new Uint8ClampedArray(w * h * 4).fill(255), box = (x, y, a, b) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) for (let k = 0; k < 3; k++) d[(j * w + i) * 4 + k] = 0; };
  box(30, 30, 420, 10); box(30, 290, 420, 10); box(30, 30, 10, 270); box(440, 30, 10, 270); box(40, 160, 160, 4); box(230, 160, 210, 4); box(200, 161, 30, 1); box(300, 164, 4, 126); box(140, 40, 4, 120);
  box(200, 164, 2, 30); for (let g = 0; g <= 90; g += .5) box(Math.round(200 + 30 * Math.cos(g * Math.PI / 180)), Math.round(163 + 30 * Math.sin(g * Math.PI / 180)), 2, 2); // blad en boog
  const r = D.detect(d, w, h, 1 / 30), door = r.walls.filter(q => q.type === 'deur'), thin = r.walls.filter(q => q.type !== 'deur' && q.type !== 'buiten');
  assert.equal(door.length, 1); assert.ok(Math.abs(door[0].y1 - door[0].y2) < .05); near(Math.abs(door[0].x2 - door[0].x1), 1, .15); assert.ok(thin.length >= 3); assert.equal(new Set(thin.map(q => q.type)).size, 1); assert.equal(new Set(thin.map(q => q.st)).size, 1);
});

test('een tweede apparaat loopt mee en heeft een eigen verbinding', () => {
  const s = new E.Sim(S.office(), 7), a = s.users.find(u => u.u.id === 'u2'), b = s.users.find(u => u.u.with === a.u.id); assert.ok(b); let apart = false;
  for (let i = 0; i < 1200; i++) { s.step(.1); assert.equal(a.x, b.x); assert.equal(a.y, b.y); assert.equal(a.z, b.z); if (a.radio !== b.radio) apart = true; } assert.ok(apart); assert.ok(b.m.dl.rate > 0);
});

test('bellen op -73 dBm krijgt geen topcijfer, ook al klinkt het goed', () => {
  const p = S.office(); p.ant = { s: 0 }; p.net.fading = 0; p.walls = []; p.aps = [p.aps[0]]; const a = p.aps[0], r = E.radiosOf(p)[0]; let x = a.x; while (E.link(p, r, x, a.y).rssi > -73) x += .1;
  p.w = 80; p.users = [{ ...p.users[0], move: 'still', x, y: a.y }]; const m = E.run(p, 20, 7).users[0].m; near(m.rssi, -73, .2); assert.ok(m.mos > 4.2); assert.ok(m.score > 55 && m.score < 70, String(m.score)); assert.equal(m.why, 'marge');
});

test('een client zoekt pas onder zijn drempel en kiest alleen een AP boven die drempel', () => {
  const p = S.office(); p.dev = { phone: { trigger: -65 } }; const at = t => { p.dev.phone.trigger = t; return E.run(p, 300, 7).users.filter(u => u.u.device === 'phone').flatMap(u => u.st.roams); };
  const a = at(-65), b = at(-78); assert.ok(a.length > b.length); for (const e of a.filter(v => /threshold/.test(v.why))) { const [, was, x, now] = /signal (-\d+) dBm, below the threshold of (-\d+)\. New AP: (-\d+)/.exec(e.why).map(Number); assert.ok(was <= x); assert.ok(now >= x || was <= x - 10, e.why); }
  assert.equal(E.roamRule(p, { device: 'phone', trigger: -60 }).trigger, -60); assert.equal(E.roamRule({}, { device: 'mac' }).trigger, -75);
});

const V = require('../src/advice.js'), played = (p, t = 180) => { const s = new E.Sim(p, 7); for (let i = 0; i < t * 10; i++) s.step(.1); return s; };
test('advies noemt trage roams en de aanpassing lost ze op', () => {
  const p = S.office(), a = V.advise(p, played(p)), ft = a.find(q => q.id === 'ft'); assert.ok(ft); const q = S.office(); ft.apply(q); assert.equal(q.net.ft, true); assert.ok(!V.advise(q, played(q)).some(v => v.id === 'ft'));
});
test('advies voor slechte dekking zet een AP neer dat de dekking verbetert', () => {
  const p = S.office(); p.aps.length = 1; const before = L.coverage(p, 0, '5').voip, a = V.advise(p, played(p, 60)).find(q => q.id === 'cov0'); assert.ok(a); a.apply(p); assert.equal(p.aps.length, 2); assert.ok(L.coverage(p, 0, '5').voip > before + 10); assert.equal(new Set(p.aps.map(q => q.id)).size, 2);
});
test('druk op een gedeeld kanaal geeft een kanaaladvies, en samen wordt er hoogstens een AP geplaatst', () => {
  const p = crowded(5); p.aps.forEach(a => { a.radios[1].ch = 36; }); p.walls = []; const l = V.advise(p, played(p, 60)); assert.ok(l.some(q => q.id === 'chan')); const n = p.aps.length; V.combine(l).apply(p); assert.ok(p.aps.length <= n + 1);
});

test('AP\'s aan twee kanten van een muur krijgen eigen kanalen als mensen beide horen', () => {
  const p = S.office(); p.aps.push({ ...JSON.parse(JSON.stringify(p.aps[1])), id: 'a4', name: 'AP-4', x: 24.2, y: 14.4 }); const ch = L.channels(p).aps.map(a => a.radios[1].ch); assert.equal(new Set(ch).size, 4, ch.join());
});

test('kanalenplan gebruikt alleen toegestane kanalen en laat vaste kanalen staan', () => {
  const p = S.office2(); p.prof = L.profile(); p.prof.ch['5'] = [36, 40, 44, 48, 100, 104]; p.aps[0].radios[1].ch = 132; p.aps[0].radios[1].lock = true; const ch = L.channels(p).aps.map(a => a.radios[1].ch); assert.equal(ch[0], 132); assert.ok(ch.slice(1).every(c => [36, 44, 100].includes(c)), ch.join());
  assert.deepEqual(L.choices('5', 80, [36, 40, 44]), []); assert.deepEqual(L.choices('6', 80, [5, 21]), [5, 21]); assert.equal(L.choices('5', 40, E.CHANNELS['5']).length, 9);
});
test('hogere laagste snelheid laat zwakke clients eerder los', () => { const f = v => { const p = S.office(); p.aps.length = 1; p.aps[0].radios[1].min = v; return E.run(p, 120, 7).summary().off; }; assert.ok(f(54) > f(6)); assert.equal(E.rateFor('5', 1), 6); });
test('vermogen afstemmen verlaagt het EIRP maar houdt de dekking', () => { const p = S.office(); L.power(p, '5', { target: -70, goal: 95, emin: 8, emax: 23 }); const e = p.aps.map(a => a.radios[1].tx + a.radios[1].gain); assert.ok(Math.min(...e) < 23 && Math.min(...e) >= 8); assert.ok(L.coverage(p, 0, '5').fast > 93); });
const pairAp = (o1 = {}, o2 = {}) => { const p = S.office(); p.walls = []; p.net.fading = 0; p.aps = [p.aps[0], p.aps[2]]; p.aps[0].x = 8; p.aps[1].x = 34; p.aps[1].y = 5.5; p.aps.forEach((a, i) => { a.feat = { ...E.FEATURES, lb: true, ...(i ? o2 : o1) }; }); p.users = Array.from({ length: 24 }, (_, i) => ({ id: 'q' + i, name: 'q' + i, device: 'laptop', activity: 'web', move: 'still', route: [], x: 14 + i % 6 * .8, y: 4 + Math.floor(i / 6) })); return p; };
test('load balancing verdeelt clients gelijker waar twee AP\'s goed te ontvangen zijn', () => { const f = lb => E.run(pairAp({ lb }, { lb }), 30, 7).radios.map(r => r.clients), a = f(false), b = f(true); assert.ok(Math.abs(b[0] - b[1]) < Math.abs(a[0] - a[1]) - 5, a + ' / ' + b); });
test('load balancing laat niemand zonder verbinding zitten', () => { for (const [q, min] of [[{ probe: 40 }, 12], [{ max: 2 }, 12], [{}, 54]]) { const p = pairAp({}, q); p.aps[1].radios[1].min = min; assert.equal(E.run(p, 60, 7).users.filter(u => u.state === 'off').length, 0); } });
test('na een roam is de verbinding meteen goed; ervoor was hij slechter', () => {
  for (const ft of [false, true]) { const p = S.office(); p.ant = { s: 0 }; p.net.ft = ft; p.users = [p.users[0]]; const s = new E.Sim(p, 7), u = s.users[0]; let n = 0, prev = 'on', before = 0, after = [];
    for (let i = 0; i < 3000; i++) { const sc = u.m.score; s.step(.1); if (u.state === 'roam' && prev !== 'roam') before = sc; if (prev === 'roam' && u.state === 'on') { n++; assert.ok(u.m.loss < .02, 'verlies na roam ' + u.m.loss); assert.ok(u.m.score >= before, before + ' > ' + u.m.score); after.push(u.m.score); } if (ft && u.state === 'roam') assert.ok(u.m.loss < .05, 'snelle roam hoort onmerkbaar te zijn'); prev = u.state; }
    assert.ok(n > 3); assert.ok(after.reduce((a, b) => a + b) / n > 80); }
});

test('geen AP of mensen in een liftschacht', () => {
  const p = S.office2(), shaft = c => c.x > 17 && c.x < 23 && c.y > 13.5 && c.y < 19; for (const f of [0, 1]) { assert.ok(!L.walkable(p, f).some(shaft)); assert.ok(!L.autoPlace(p, f, { target: -67, band: '5', eirp: 14, model: S.models.w6, second: true }).spots.some(shaft)); } assert.ok(!L.walkable(S.office(), 0).some(shaft));
});

/* ---------- uit de controle van 23-12-2026 ---------- */
test('een stil AP op hetzelfde kanaal stoort niet, ook niet als de buren druk zijn', () => { const f = ext => { const p = S.office(); p.net.ext5 = ext; p.net.fading = 0; p.aps[1].radios[1].ch = 36; p.users = [p.users.find(u => u.id === 'u6')]; const s = E.run(p, 10, 7); return s.users[0].m.inter; }; near(f(0), f(80), .2); });
test('roamregel geldt in gewone dB en niet verder dan de standaard toestaat', () => { const p = S.office2(); p.aps.forEach(a => { a.radios[0].on = true; }); const r = E.run(p, 300, 7).users.flatMap(u => u.st.roams).filter(e => /threshold/.test(e.why)); assert.ok(r.length > 5); assert.equal(E.phyRate(60, 20, 1, 5, .8).mcs, 8); assert.equal(E.phyRate(60, 320, 2, 6).rate, E.phyRate(60, 160, 2, 6).rate); });
test('vermogen afstemmen houdt het tweede AP hoorbaar als dat gevraagd is', () => { const g = second => { const p = S.office2(); L.power(p, '5', { target: -75, second, emin: 5, emax: 23 }); return L.coverage(p, 0, '5').second; }; assert.ok(g(true) >= 78, String(g(true))); assert.ok(g(true) > g(false)); });
test('onmogelijke radio-instellingen worden gemeld', () => { const p = S.office(); p.net.sec = 'psk'; p.aps[0].gen = 5; Object.assign(p.aps[0].radios[2], { on: true, width: 320 }); const t = E.audit(p).map(w => w[0]).join(' '); assert.match(t, /Wi-Fi 5 does not exist on 6 GHz/); assert.match(t, /320 MHz/); assert.match(t, /WPA3/); });
test('advies werkt ook met alleen 2,4 GHz', () => { const p = S.office(); p.aps.length = 1; p.aps[0].radios[0].on = true; p.aps[0].radios[1].on = false; assert.ok(V.addAp(p, 0, L.walkable(p, 0, 1), -67)); assert.equal(p.aps.length, 2); });

/* ---------- gebied ---------- */
const sheet = (gap = 1, grey = 0) => { const w = 420, h = 260, s = .1, d = new Uint8ClampedArray(w * h * 4).fill(255), box = (x, y, a, b, c = grey) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) d.fill(c, (j * w + i) * 4, (j * w + i) * 4 + 3); };
  box(5, 5, 410, 1, 0); box(5, 254, 410, 1, 0); box(5, 5, 1, 250, 0); box(414, 5, 1, 250, 0); // tekenkader
  box(60, 40, 300, 3); box(60, 40, 3, 180); box(60, 217, 150, 3); box(210, 140, 3, 80); box(210, 140, 150, 3); box(357, 40, 3, 103); box(100, 40, gap * 10, 3, 255); return D.area(d, w, h, s, { v: sheet.v }); };
const size = p => Math.abs(p.reduce((t, q, i) => { const n = p[(i + 1) % p.length]; return t + q.x * n.y - n.x * q.y; }, 0)) / 2, real = 30 * 18 - 15 * 7.7;
test('gebied herkennen: L-vorm met opening, zonder het tekenkader', () => { sheet.v = 5.5; const r = sheet(1); assert.equal(r.length, 1); near(size(r[0]), real, real * .06); assert.ok(r[0].length <= 12, r[0].length + ' punten'); });
test('gevoeligheid: grote opening vraagt een hogere stand, lichte lijnen ook', () => { sheet.v = 2; assert.equal(sheet(2.6).length, 0); sheet.v = 9; near(size(sheet(2.6)[0]), real, real * .12); sheet.v = 1; assert.equal(sheet(1, 200).length, 0); sheet.v = 9.5; assert.equal(sheet(1, 200).length, 1); });
test('gebied bepaalt dekking, plaatsing en waar mensen heen lopen', () => {
  const p = S.office(); p.areas = [{ id: 'g', f: 0, kind: 'in', pts: [{ x: 1, y: 1 }, { x: 19, y: 1 }, { x: 19, y: 13.5 }, { x: 1, y: 13.5 }] }, { id: 'h', f: 0, kind: 'uit', pts: [{ x: 1, y: 1 }, { x: 11, y: 1 }, { x: 11, y: 10 }, { x: 1, y: 10 }] }]; const ok = c => c.x < 19 && c.y < 13.5 && !(c.x < 11 && c.y < 10);
  assert.ok(L.walkable(p, 0).length > 100 && L.walkable(p, 0).every(ok)); assert.ok(L.autoPlace(p, 0, { target: -67, band: '5', eirp: 14, model: S.models.w6 }).spots.every(ok));
  p.users = [{ ...p.users.find(u => u.id === 'u12') }]; const s = new E.Sim(p, 7); let n = 0, out = 0; for (let i = 0; i < 3000; i++) { s.step(.1); if (s.users[0].wait > 0) { n++; if (!ok(s.users[0])) out++; } } assert.ok(n > 50); assert.equal(out, 0);
});

test('Wi-Fi 4 tot en met 7: topsnelheden volgens de standaard en grenzen per generatie', () => {
  near(E.phyRate(60, 40, 4, 4, 0.4, 0).rate, 600, .5); near(E.phyRate(60, 20, 1, 4, 0.8, 0).rate, 65, .1); near(E.phyRate(60, 160, 4, 5, 0.4, 0).rate, 3466.7, 1); near(E.phyRate(60, 160, 8, 6, 0.8, 0).rate, 9607.8, 1); near(E.phyRate(60, 320, 8, 7, 0.8, 0).rate, 23058.8, 1);
  const a = { gen: 4, radios: [{ band: '5', width: 160, nss: 8, on: true }, { band: '6', width: 80, nss: 4, on: true }] }; E.fitGen(a); assert.deepEqual([a.radios[0].width, a.radios[0].nss, a.radios[1].on], [40, 4, false]);
  assert.equal(E.has6({ gen: 6, radios: [] }), false); assert.equal(E.has6({ gen: 6, e: true, radios: [] }), true); assert.equal(E.phyGen(5, '2.4'), 4);
  const p = S.office(); p.aps.forEach(q => { q.gen = 4; q.radios[1].width = 80; }); assert.ok(E.radiosOf(p).every(r => r.width === 40)); assert.ok(L.channels(p, { width: { '5': 80 } }).aps.every(q => q.radios[1].width <= 40));
});
test('802.11r werkt alleen tussen AP\'s die het allebei kunnen', () => {
  const go = off => { const p = S.office(); p.net.ft = true; for (const i of off) p.aps[i].feat = { ...E.FEATURES, r11: false }; return E.run(p, 300, 7).users.flatMap(u => u.st.roams).filter(r => E.DEVICES[S.office().users.find(u => u.id === r.who).device].ft); };
  const all = go([]), none = go([0, 1, 2]), one = go([1]); assert.ok(all.length && all.every(r => r.ft)); assert.ok(none.length && none.every(r => !r.ft)); assert.ok(one.length && one.every(r => r.ft === !/a2\//.test(r.from + '|' + r.to)));
  const p = S.office(); p.net.ft = true; p.aps[1].feat = { ...E.FEATURES, r11: false }; assert.ok(E.audit(p).some(w => /802\.11r is not on for all APs. Off on: AP-2/.test(w[0])));
});

test('niemand loopt buiten het gebied, ook niet op een vaste route of over een inham', () => {
  const box = (a, b, c, d) => [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], go = (p, sec) => { const s = new E.Sim(p, 7), bad = new Set(); s.step(.1); for (let i = 0; i < sec * 10; i++) { s.step(.1); for (const u of s.users) if ((u.lead || u).u.move !== 'still' && !E.inArea(p, 0, u.x, u.y)) { const g = s.grids[0]; if (!g.can(u.x, u.y)) bad.add(u.u.name); } } return { s, bad: [...bad] }; };
  const p = S.office(); p.areas = [{ id: 'g', f: 0, kind: 'in', pts: box(1.5, 10.2, 40.5, 22.5) }, { id: 'h', f: 0, kind: 'uit', pts: box(12.2, 13.8, 16.8, 22.4) }]; const q = go(p, 300); assert.deepEqual(q.bad, []); assert.ok(q.s.users.some(u => u.u.move === 'free' && Math.hypot(u.x - u.u.x, u.y - u.u.y) > 2));
  const e = S.office(); e.walls = []; e.users = e.users.filter(u => u.move === 'free'); e.areas = [{ id: 'l', f: 0, kind: 'in', pts: [{ x: 2, y: 2 }, { x: 40, y: 2 }, { x: 40, y: 6 }, { x: 8, y: 6 }, { x: 8, y: 22 }, { x: 2, y: 22 }] }]; assert.deepEqual(go(e, 300).bad, []);
  const o = S.office(); o.walls.push({ type: 'deur', x1: 1, y1: 4, x2: 1, y2: 5 }); o.walls = o.walls.filter(w => !(w.type === 'buiten' && w.x1 === 1 && w.x2 === 1)); o.walls.push({ type: 'buiten', x1: 1, y1: 1, x2: 1, y2: 4 }, { type: 'buiten', x1: 1, y1: 5, x2: 1, y2: 23 }); const w = new E.Sim(o, 3); for (let i = 0; i < 3000; i++) { w.step(.1); for (const u of w.users) if (u.u.move === 'free') assert.ok(u.x > .9); }
});

test('niemand loopt door een uitgezonderd stuk, ook zonder buitenmuren of groen gebied', () => {
  const pts = [{ x: 15, y: 0 }, { x: 25, y: 0 }, { x: 25, y: 18 }, { x: 15, y: 18 }];
  for (const walls of [true, false]) { const p = S.office(); if (!walls) p.walls = []; p.areas = [{ id: 'u', f: 0, kind: 'uit', pts }]; const s = new E.Sim(p, 5); for (let i = 0; i < 6000; i++) { s.step(.1); for (const u of s.users) if ((u.lead || u).u.move !== 'still' && i > 1) assert.ok(!(u.x > 15.3 && u.x < 24.7 && u.y < 17.7), u.u.name); } }
});

test('wie een route loopt blijft lopen als het gebied het gebouw in tweeën deelt', () => {
  for (const at of [0, 5, 10, 60]) { const p = S.office(), s = new E.Sim(p, 7), u = s.users.find(v => v.u.id === 'u1'); for (let i = 0; i < at * 10; i++) s.step(.1); p.areas = [{ id: 'x', f: 0, kind: 'uit', pts: [{ x: 10, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 24 }, { x: 10, y: 24 }] }]; s.bounds(); let d = 0, x = u.x, y = u.y; for (let i = 0; i < 6000; i++) { s.step(.1); if (i > 1) d += Math.hypot(u.x - x, u.y - y); x = u.x; y = u.y; if (i > 1) assert.ok(!(x > 10.3 && x < 29.7)); } assert.ok(d > 10, `${at}: ${d}`); }
});
test('advies geeft bij AP\'s zonder 802.11r en k niet de apparaten de schuld', () => {
  for (const ft of [false, true]) { const p = S.office(); p.net.ft = ft; p.aps.forEach(a => { a.feat = { ...E.FEATURES, r11: false, k11: false }; }); const a = V.advise(p, played(p)); assert.ok(a.some(q => q.id === 'apft')); assert.ok(!a.some(q => /^(ft|noft|k)$/.test(q.id))); }
});
test('40 MHz op 2,4 GHz blijft binnen de band', () => { assert.deepEqual(E.spectrum('2.4', 13, 40), [2442, 2482]); assert.deepEqual(E.spectrum('2.4', 1, 40), [2402, 2442]); });

test('gebied: iedereen staat erbinnen, ook wie stilzit, en eisen worden per gebied getoetst', () => {
  const p = S.office(), pts = [{ x: 2, y: 11 }, { x: 28, y: 11 }, { x: 28, y: 22 }, { x: 2, y: 22 }]; p.areas = [{ id: 'g', f: 0, kind: 'in', pts, req: { ...E.AREA_REQ(), rssi: [-40, -45] } }]; const s = new E.Sim(p, 7); assert.ok(s.users.every(u => E.inArea(p, 0, u.x, u.y)));
  for (let i = 0; i < 600; i++) s.step(.1); const r = s.reqs.get('g'); assert.ok(r.time > 0 && r.ok < r.time * .5); p.areas[0].req.rssi = [-95, null]; p.areas[0].req.snr = [null, null]; for (let i = 0; i < 100; i++) s.step(.1); assert.ok(s.reqs.get('g').ok > r.ok && s.reqs.get('g').time < 200 * s.users.length);
  assert.deepEqual(E.judge(E.AREA_REQ(), { rssi: -70, snr: 30, rate: 100, rtt: 20, loss: 0 }), { lvl: 1, fails: ['rssi'] }); assert.equal(E.judge(E.AREA_REQ(), { rssi: -80, snr: 30, rtt: 20, loss: 0 }).lvl, 2); assert.equal(E.judge(E.AREA_REQ(), { rssi: -50, snr: 30, rtt: null }).lvl, 2);
  p.areas[0].req.trigger = -60; assert.equal(s.rule(s.users[0]).trigger, -60);
});
test('AP-profiel: AP\'s volgen het profiel, en alleen 6E en 7 kennen 6 GHz en PSC', () => {
  const p = S.office(); p.profs = L.starters(); const q = p.profs.find(v => v.id === 'p6e'); p.aps.forEach(a => L.applyProfile(a, q, true)); L.rechannel(p, new Set(p.aps.map(a => a.id))); assert.ok(E.radiosOf(p).filter(r => r.band === '6').every(r => E.PSC.includes(r.ch))); assert.ok(E.radiosOf(p).every(r => r.r11 && !r.v11)); assert.equal(E.audit(p).filter(w => /AP profile/.test(w[0])).length, 0);
  q.ft.r11 = false; q.emax['5'] = 14; p.aps.forEach(a => L.applyProfile(a, q)); assert.ok(E.radiosOf(p).every(r => !r.r11 && (r.band !== '5' || r.tx + r.gain === 14))); for (const g of ['4', '5', '6']) assert.equal(p.profs.find(v => v.gen === g).on['6'], false);
});
test('Wi-Fi-versie van een apparaat bepaalt de banden en snelheid', () => {
  assert.deepEqual(E.devOf({ device: 'phone', wifi: '6' }).bands, ['2.4', '5']); assert.equal(E.wifiOf({ device: 'phone' }), '6e'); const go = w => { const p = S.office(); p.profs = L.starters(); p.aps.forEach(a => L.applyProfile(a, p.profs[3], true)); p.users.forEach(u => { u.wifi = w; }); return E.run(p, 60, 7); }; const four = go('4'), e = go('6e'); assert.ok(four.users.every(u => !u.radio || u.radio.band !== '6')); assert.ok(e.users.some(u => u.radio?.band === '6')); assert.ok(four.users.every(u => !u.m.dl || u.m.dl.mcs <= 7)); });

test('eisen van een gebied veranderen niets aan de verbinding zelf', () => {
  const pts = [{ x: 1.5, y: 1.5 }, { x: 40.5, y: 1.5 }, { x: 40.5, y: 22.5 }, { x: 1.5, y: 22.5 }], go = req => { const p = S.office(); p.areas = [{ id: 'g', f: 0, kind: 'in', pts, req }]; const s = E.run(p, 300, 7); return [s.summary(), s.users.map(u => [u.st.off, u.st.drops, u.st.roams.length])]; };
  assert.deepEqual(go({ ...E.AREA_REQ(), rssi: [-40, -45], rate: [2000, 1000], lat: [1, 2], loss: [0, 0] }), go({ rssi: [null, null], snr: [null, null], rate: [null, null], lat: [null, null], loss: [null, null] }));
});
test('een zwak signaal wordt eerst traag en verbreekt pas na enkele seconden zonder beacons', () => {
  const p = S.office(); p.net.fading = 0; p.walls = []; p.areas = []; p.aps = p.aps.slice(0, 1); p.users = [{ ...p.users.find(u => u.device === 'laptop'), move: 'still', x: p.aps[0].x + 3, y: p.aps[0].y }]; const s = new E.Sim(p, 7), u = s.users[0]; for (let i = 0; i < 50; i++) s.step(.1); const set = v => { s.sense = q => { q.sig = s.radios.map(() => v); }; };
  set(-80); for (let i = 0; i < 600; i++) s.step(.1); assert.equal(u.st.drops, 0); assert.notEqual(u.state, 'off'); const slow = u.m.dl.rate, ping = u.m.rtt; set(-89); for (let i = 0; i < 40; i++) s.step(.1); assert.equal(u.st.drops, 0); assert.ok(u.m.dl.rate <= slow && u.m.rtt > ping + 10); for (let i = 0; i < 40; i++) s.step(.1); assert.equal(u.st.drops, 1);
});

test('boven -85 dBm blijft een client altijd verbonden, ook bij een hoge minimumsnelheid', () => {
  for (const min of [6, 12, 24, 54]) { const p = S.office(); p.net.fading = 0; p.areas = []; p.aps = p.aps.slice(0, 1); p.aps[0].radios.forEach(r => r.min = min); p.users = [{ ...p.users[0], move: 'still' }]; const s = new E.Sim(p, 7), u = s.users[0]; s.sense = q => { q.sig = s.radios.map(() => s.t < 2 ? -60 : -84); }; for (let i = 0; i < 3000; i++) s.step(.1); assert.equal(u.st.drops, 0); assert.notEqual(u.state, 'off'); assert.ok(u.m.rtt < 500 && u.m.loss < .1); }
});
test('ook met schommelend signaal rond -84 dBm valt een client niet weg, wel wordt hij traag', () => {
  const p = S.office(); p.areas = []; p.aps = p.aps.slice(0, 1); p.users = [{ ...p.users[0], move: 'still' }]; const s = new E.Sim(p, 7), u = s.users[0]; let f = 0; s.sense = q => { f = f * .935 + (u.air() - .5) * 2.45; q.sig = s.radios.map(() => -84 + f); }; for (let i = 0; i < 36000; i++) s.step(.1); assert.equal(u.st.drops, 0); assert.ok(u.st.rtt / u.st.rttN > 40);
});
test('een client met hoge minimumsnelheid stapt over naar een duidelijk sterker AP', () => {
  for (const [min, now] of [[54, -67], [36, -74], [24, -77]]) { const p = S.office(); p.net.fading = 0; p.areas = []; p.aps = p.aps.slice(0, 2); p.aps.forEach(a => a.radios.forEach(r => r.min = min)); p.users = [{ ...p.users[0], move: 'still' }]; const s = new E.Sim(p, 7), u = s.users[0], from = u.radio; s.sense = q => { q.sig = s.radios.map(r => r === from ? -84 : now); }; for (let i = 0; i < 200; i++) s.step(.1); assert.notEqual(u.radio, from, String(min)); assert.equal(u.st.drops, 0); assert.equal(u.st.roams.length, 1); }
});
test('kant-en-klare gebouwen: alles bereikbaar, goede dekking, geen waarschuwingen over kanalen', () => {
  const T = require('../src/templates.js'); for (const k in T.LIST) { const p = T[k](), s = new E.Sim(p, 7), g = s.grids; assert.equal(new Set(p.users.map(u => u.name)).size, p.users.length); for (const q of p.labels) { const G = g[q.f], c = G.comp[G.at(q.x, q.y)]; assert.equal(G.cells[c].length, Math.max(...G.cells.map(v => v.length)), k + ': ' + q.t); }
    for (const u of p.users) assert.ok(E.ACTS[u.activity] && g[u.f].can(u.x, u.y), u.name); for (let i = 0; i < 1800; i++) s.step(.1); const r = s.summary(); assert.equal(r.drops, 0); assert.ok(r.score > 90, k + ' ' + r.score); p.floors.forEach((_, f) => assert.ok(L.coverage(p, f, '5').slow > 90)); assert.ok(!E.audit(p).some(a => /outside/.test(a[0]))); }
});
test('elke oorzaak heeft een uitleg', () => { const src = require('node:fs').readFileSync(require.resolve('../src/engine.js'), 'utf8'), c = src.slice(src.indexOf('  cause(s) {'), src.indexOf('  record() {')); for (const [, k] of c.matchAll(/(?:return|\?|:) '([a-z]+)'/g)) assert.ok(E.WHY[k], k); });
test('het tijdstip van het uiterste klopt met de opname', () => {
  const s = new E.Sim(S.office(), 7, true); for (let i = 0; i < 1200; i++) s.step(.1); const n = E.FIELDS.length; s.users.forEach((u, i) => { for (const [k, at] of [['rate', 'min'], ['rtt', 'max'], ['loss', 'max']]) { const f = s.frames.find(q => q.t === u.ag[k][at + 'T']); assert.ok(f && f.u[i * n + E.FIELDS.indexOf(k)] === Math.fround(u.ag[k][at])); } });
});
test('antenneverschil: een telefoon meet 7 dB minder dan een laptop, een tablet 2, en het is instelbaar', () => {
  const sig = (device, ant) => { const p = S.office(); p.net.fading = 0; p.ant = ant; p.users = [{ ...p.users[0], device, move: 'still' }]; const s = new E.Sim(p, 7); s.step(.1); return s.users[0].sig[0]; }, l = sig('laptop'); near(l - sig('phone'), 7, 1e-9); near(l - sig('tablet'), 2, 1e-9); near(l - sig('phone', { l: 0, t: -2, s: -3 }), 3, 1e-9);
  const p = S.office(), a = L.coverage(p, 0, '5').voip; p.ant = { ...E.ANT, see: 's' }; assert.ok(L.coverage(p, 0, '5').voip < a);
});
test('cijfers per client: laagste, gemiddelde en hoogste kloppen met de opname', () => {
  const s = new E.Sim(S.office(), 7, true); for (let i = 0; i < 1200; i++) s.step(.1); const n = E.FIELDS.length; s.users.forEach((u, i) => { for (const k of ['rtt', 'snr', 'share', 'noise']) { const v = s.frames.map(f => f.u[i * n + E.FIELDS.indexOf(k)]).filter(x => !Number.isNaN(x)), q = u.ag[k]; near(q.max, Math.max(...v), .01); near(q.min, Math.min(...v), .01); near(q.sum / q.n, v.reduce((a, b) => a + b, 0) / v.length, .05); } assert.ok(u.ag.share.max <= 1 && u.ag.noise.max < -80); });
});
test('deur plaatsen: 1 m in een muur, in een opening, en breder of smaller maken', () => {
  const len = w => Math.hypot(w.x2 - w.x1, w.y2 - w.y1), p = { walls: [{ type: 'gips', x1: 0, y1: 0, x2: 10, y2: 0, st: 3 }] };
  assert.equal(L.doorSpot(p, 0, { x: 5, y: 2 }, 1, .3), null); assert.equal(L.doorSpot(p, 1, { x: 5, y: 0 }, 1, .3), null);
  const d = L.addDoor(p, 0, L.doorSpot(p, 0, { x: 5, y: .1 }, 1, .3), 1); near(len(d), 1, 1e-9); assert.equal(p.walls.length, 3); assert.equal(L.doorSpot(p, 0, { x: 5, y: 0 }, 1, .3), null);
  for (const W of [2.4, .8]) { near(L.setDoorWidth(p, d, W), W, 1e-9); near(p.walls.reduce((a, w) => a + len(w), 0), 10, 1e-9); }
  const e = L.addDoor(p, 0, L.doorSpot(p, 0, { x: .1, y: 0 }, 1, .3), 1); near(Math.min(e.x1, e.x2), 0, 1e-9); near(len(e), 1, 1e-9); near(L.setDoorWidth(p, e, 1.5), 1.5, 1e-9); near(L.setDoorWidth(p, e, .9), .9, 1e-9); near(p.walls.reduce((a, w) => a + len(w), 0), 10, 1e-9);
  const g = { walls: [{ type: 'steen', x1: 0, y1: 0, x2: 0, y2: 4 }, { type: 'steen', x1: 0, y1: 5.2, x2: 0, y2: 9 }] }, s = L.doorSpot(g, 0, { x: .1, y: 4.6 }, 1, .3); assert.equal(s.i, -1); near(len(L.addDoor(g, 0, s, 1)), 1.2, 1e-9);
});
test('automatisch plaatsen: kamers zonder deur tellen mee en geen AP tegen een muur', () => {
  const W = (type, x1, y1, x2, y2) => ({ type, x1, y1, x2, y2 }), p = { ...S.office(), w: 22, h: 12, floors: [{ id: 'f', name: 'F', x: 0, y: 0, w: 22, h: 12 }], stairs: [], areas: [], users: [], aps: [], walls: [W('buiten', 1, 1, 21, 1), W('buiten', 21, 1, 21, 11), W('buiten', 21, 11, 1, 11), W('buiten', 1, 11, 1, 1), W('beton', 16, 1, 16, 11), W('beton', 16, 7, 21, 7)] };
  assert.ok(!L.walkable(p, 0).some(c => c.x > 16.5)); assert.ok(L.floorCells(p, 0).some(c => c.x > 16.5 && c.y > 7.5));
  const r = L.autoPlace(p, 0, { target: -67, band: '6', eirp: 21, model: S.models.w6e }); assert.ok(r.cov > 99.5); for (const q of r.spots) assert.ok(L.gapTo(p.walls, q.x, q.y) >= 1);
});
test('hoogte van een AP telt mee: 30 m is veel zwakker, behalve als er een verdieping boven ligt', () => {
  const at = (h, floors) => { const p = S.office(); p.walls = []; p.floors = floors; p.aps = p.aps.slice(0, 1); p.aps[0].h = h; const r = E.radiosOf(p).find(r => r.band === '5'); return E.seen(p, r, p.aps[0].x, p.aps[0].y, 0); };
  const one = [{ id: 'a', x: 0, y: 0, w: 40, h: 25 }], two = [...one, { id: 'b', x: 0, y: 0, w: 40, h: 25 }];
  assert.ok(at(2.7, one) - at(30, one) > 25); near(at(30, two), at(3.49, two), .01);
});

test('bereik klopt met gepubliceerde binnenmodellen: tot 10 m vrije ruimte, met een gipswand binnen 5 dB van ITU-R P.1238 (niet-vrij zicht)', () => {
  const p = S.office(), r = { ap: { ...p.aps[0], x: 0, y: 0, h: 1.1 }, band: '5', tx: 0, gain: 0, freq: 5500 }; p.walls = []; near(-E.link(p, r, 10, 0).rssi, 67.3, .2);
  p.walls = [{ type: 'gips', x1: 1, y1: -5, x2: 1, y2: 5 }]; for (const d of [5, 10, 20, 30, 50]) near(-E.link(p, r, d, 0).rssi, 23.9 * Math.log10(d) + 30.13 + 24 * Math.log10(5.5), 5);
});
test('WMM: spraak houdt op een druk kanaal weinig vertraging, zonder WMM net zo veel als data', () => {
  const go = wmm => { const p = S.office(); p.net.wmm = wmm; p.net.wan = 0; p.aps = [{ ...p.aps[0], x: 10, y: 6 }]; const u = (id, activity) => ({ id, name: id, device: 'laptop', x: 11, y: 6, f: 0, activity, move: 'still', route: [] }); p.users = [u('v', 'voip'), ...[1, 2, 3, 4].map(i => u('b' + i, 'file'))]; return E.run(p, 40, 3).users.map(s => s.st.rtt / s.st.rttN); };
  const a = go(true), b = go(false); assert.ok(a[0] < 10 && a[1] > 3 * a[0], a.join()); near(b[0], b[1], 1); assert.ok(b[0] > 3 * a[0]);
});
test('sleutelcache: terug naar een bekend AP kost geen 802.1X meer', () => { const ms = (ft, k) => E.roamSteps(S.net, ft, k).reduce((a, s) => a + s[1], 0); assert.ok(ms(false, false) > 300); assert.ok(ms(false, true) < 50); assert.ok(ms(true) < 50); });
test('telefoon in rust wil 12 dB winst, tijdens gebruik 8 dB', () => { const s = new E.Sim(S.office()), u = s.users.find(q => /phone|tablet/.test(q.u.device)) || Object.assign(s.users[0], { u: { ...s.users[0].u, device: 'phone' } }); u.activity = 'bg'; assert.equal(s.rule(u).diff, 12); u.activity = 'web'; assert.equal(s.rule(u).diff, 8); });
test('met WPA2-PSK gebruikt niemand 6 GHz, met WPA3 wel', () => { const go = sec => { const p = require('../src/templates.js').LIST.office[2](); p.net.sec = sec; return E.run(p, 5, 3).users.filter(s => s.radio?.band === '6').length; }; assert.equal(go('psk'), 0); assert.ok(go('sae') > 5); });
test('bar uit de rondleiding: niemand loopt door een pooltafel en elke ruimte is bereikbaar', () => {
  const B = require('../src/templates.js').BAR, p = { ...S.office(), w: B.w, h: B.h, floors: [{ id: 'f', name: 'F', x: 0, y: 0, w: B.w, h: B.h }], stairs: [], walls: B.walls, aps: [], areas: [{ id: 'a', f: 0, kind: 'in', pts: B.area.map(([x, y]) => ({ x, y })) }, ...B.tables.map(([x, y, w, h], i) => ({ id: 't' + i, f: 0, kind: 'uit', pts: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }] }))], users: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'u' + i, name: 'u', device: 'laptop', x: 8, y: 5 + i * .5, f: 0, activity: 'web', move: 'free', route: [] })) };
  const s = new E.Sim(p, 3); for (let i = 0; i < 9000; i++) { s.step(.1); for (const u of s.users) assert.ok(!B.tables.some(([x, y, w, h]) => u.x > x && u.x < x + w && u.y > y && u.y < y + h), u.x + ',' + u.y); }
  const g = s.grids[0]; for (const [, x, y] of B.rooms) assert.ok(g.path(8, 6, x, y), x + ',' + y);
});

test('vertalingen: elke tekst heeft vier talen met dezelfde invulplekken', () => {
  const D = require('../src/lang.js'), I = require('../src/i18n.js'), gaps = s => (s.match(/\{\d?\}/g) || []).length;
  for (const [k, v] of Object.entries(D)) { assert.equal(v.length, 4, k); for (const t of v) { assert.ok(t.trim(), k); assert.equal(gaps(t), gaps(k), k); } }
  I.use('nl'); assert.equal(I.t('Try again'), 'Opnieuw proberen'); assert.equal(I.t('Step 3 of 19'), 'Stap 3 van 19');
  I.use('en'); assert.equal(I.t('Step 3 of 19'), 'Step 3 of 19');
});

test('open deur: het signaal gaat er recht doorheen en buigt om de rand', () => {
  const p = { ...S.office(), aps: [], users: [], areas: [], stairs: [] }, d = { type: 'deur', f: 0, x1: 10, y1: 5, x2: 11, y2: 5 };
  p.walls = [{ type: 'beton', f: 0, x1: 0, y1: 5, x2: 10, y2: 5 }, d, { type: 'beton', f: 0, x1: 11, y1: 5, x2: 20, y2: 5 }];
  const r = { ap: { x: 10.5, y: 2, f: 0, h: 2.7 }, band: '5', tx: 14, gain: 4, freq: 5500 }, at = (x, y, o) => E.link(p, r, x, y, 0, o ? new Set([d]) : null).rssi;
  assert.ok(Math.abs(at(10.5, 8, true) - at(10.5, 8, false) - 4) < .01); // recht erachter: de deur telt niet meer
  assert.ok(at(12.3, 8, true) > at(12.3, 8, false) + 2); // schuin erachter: om de rand, beter dan door het beton
  assert.equal(at(3, 5.5, true), at(3, 5.5, false)); // ver opzij: geen verschil
  for (let x = 1; x < 20; x++) assert.ok(at(x, 7, true) >= at(x, 7, false) - 1e-9);
});

test('automatisch plaatsen: AP\'s liggen verspreid en midden in de ruimte', () => {
  const p = S.office(), r = L.autoPlace(p, 0, { target: -67, band: '5', eirp: 18, model: S.models.w6e, second: true }), q = r.spots;
  assert.ok(r.cov >= 97); for (let i = 0; i < q.length; i++) { assert.ok(L.gapTo(p.walls, q[i].x, q[i].y) >= 1); for (let j = 0; j < i; j++) assert.ok(Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y) > 5); }
});

test('scheve scan: de hoek wordt gevonden, een rechte of lege tekening blijft zoals hij is', () => {
  const w = 900, h = 600, draw = deg => { const d = new Uint8ClampedArray(w * h * 4).fill(255), r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x - w / 2) * c + (y - h / 2) * s, Y = -(x - w / 2) * s + (y - h / 2) * c, on = Math.abs(X) < 380 && Math.abs(Y) < 230 && (Math.abs(X) > 372 || Math.abs(Y) > 222 || Math.abs(X - 60) < 3 || Math.abs(Y + 40) < 3); if (on) d.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3); } return d; };
  for (const a of [.4, 1.5, -2.5, 5]) assert.ok(Math.abs(D.tilt(draw(a), w, h) - a) < .15, `${a} graden`);
  assert.equal(D.tilt(draw(0), w, h), 0); assert.equal(D.tilt(new Uint8ClampedArray(w * h * 4).fill(255), w, h), 0);
});

/* ---------- land, 6 GHz vinden, beveiliging en radar ---------- */
const six = (over = {}, net = {}, dev = {}) => { // één AP met 6 GHz en één stilzittende laptop vlakbij
  const { ch = 5, only = false, ...feat } = over, p = { ...S.office(), walls: [], areas: [], profs: [], users: [{ id: 'a', name: 'A', device: 'laptop', wifi: '6e', x: 8, y: 6, f: 0, activity: 'web', move: 'still', route: [], ...dev }] }, r = (band, c, w, on) => ({ band, slot: band, on, ch: c, width: w, tx: 14, gain: 4, nss: 2 });
  p.net = { ...p.net, sec: 'sae', fading: 0, k: false, ...net }; p.aps = [{ id: 'x', name: 'X', x: 6, y: 6, h: 2.7, f: 0, gen: 6, e: true, feat: { ...E.FEATURES, k11: false, ...feat }, radios: [r('2.4', 1, 20, false), r('5', 36, 40, !only), r('6', ch, 80, true)] }]; return p; };
const bandAt = (p, s = 8) => E.run(p, s, 3).users[0].radio?.band || null;
test('landen: Nederland heeft 24 kanalen op 6 GHz, de VS 59 en China geen', () => {
  const n = cc => E.legal({ net: { cc } }, '6').length; assert.equal(n('NL'), 24); assert.equal(n('US'), 59); assert.equal(n('CN'), 0); assert.equal(E.legal({ net: { cc: 'NL' } }, '6').filter(c => E.PSC.includes(c)).join(), '5,21,37,53,69,85');
  const p = cc => ({ net: { cc } }); assert.equal(E.permit(p('NL'), '6', 1, 320).ok, true); assert.equal(E.permit(p('NL'), '6', 65, 320).ok, false); assert.equal(E.permit(p('US'), '5', 149, 80).ok, true); assert.equal(E.permit(p('NL'), '5', 149, 80).max, 14);
  assert.equal(E.legal(p('US'), '2.4').at(-1), 11); assert.equal(E.permit(p('NL'), '5', 36, 160).dfs, true); assert.equal(E.cacOf(p('NL'), 120, 20), 600); assert.equal(E.cacOf(p('NL'), 100, 20), 60); assert.equal(E.cacOf(p('NL'), 36, 80), 0); assert.equal(E.permit(p('US'), '6', 5, 80).max, 24);
  for (const cc in E.CC) assert.ok(E.rules(cc)['2.4'].size >= 11, cc);
});
test('ander land kiezen past profielen en kanalen aan, en terug ook', () => {
  const p = S.office(); p.profs = L.starters(); const q = p.profs.find(v => v.id === 'p6e'); p.aps.forEach(a => L.applyProfile(a, q, true)); L.rechannel(p, new Set(p.aps.map(a => a.id)));
  L.setCountry(p, 'US'); assert.equal(q.ch['6'].length, 15); assert.ok(q.ch['5'].includes(149)); L.setCountry(p, 'CN'); assert.ok(E.audit(p).some(w => /not allowed in CN/.test(w[0]))); assert.ok(E.radiosOf(p).filter(r => r.band === '5').every(r => E.permit(p, '5', r.ch, r.width).ok));
  L.setCountry(p, 'NL'); assert.equal(q.ch['6'].join(), '5,21,37,53,69,85'); assert.ok(!q.ch['5'].includes(149)); assert.ok(E.radiosOf(p).every(r => E.permit(p, r.band, r.ch, r.width).ok));
});
test('6 GHz op een niet-PSC-kanaal: alleen te vinden met RNR op 5 GHz of met 802.11k', () => {
  assert.equal(bandAt(six({ ch: 1, only: true })), null); // het geval uit de praktijk: laptop verbindt niet
  assert.equal(bandAt(six({ ch: 5, only: true })), '6'); // ander kanaal, meteen goed
  assert.equal(bandAt(six({ ch: 1 })), '6'); assert.equal(bandAt(six({ ch: 1, rnr: false })), '5');
  const p = six({ ch: 1, only: true }); assert.equal(E.why6(E.run(p, 3, 3), E.run(p, 3, 3).users[0]).k, 'find'); assert.ok(E.audit(p).some(w => /do not find it/.test(w[0])));
  assert.equal(bandAt(six({ ch: 5, only: true }, {}, { device: 'mac' })), null); assert.equal(bandAt(six({ ch: 1 }, {}, { device: 'mac' })), '6'); // Apple zoekt niet zelf op 6 GHz
});
test('roamen van 6 naar 6 GHz op een niet-PSC-kanaal kan rechtstreeks met 802.11k', () => {
  const go = k11 => { const p = six({ ch: 5, only: true, k11 }, { k: k11 }, { move: 'route', route: [{ x: 38, y: 6, f: 0 }] }); p.w = 60; p.floors[0].w = 60; const b = JSON.parse(JSON.stringify(p.aps[0])); Object.assign(b, { id: 'y', name: 'Y', x: 40 }); b.radios[2].ch = 33; p.aps.push(b); p.aps.forEach(a => { a.radios[2].tx = 2; }); return E.run(p, 40, 3); };
  const a = go(true), b = go(false); assert.equal(a.users[0].radio?.ap.id, 'y'); assert.equal(a.users[0].radio.band, '6'); assert.notEqual(b.users[0].radio?.ap.id, 'y');
});
test('beveiliging: 6 GHz vraagt WPA3 of Enhanced Open, PMF en H2E', () => {
  for (const [net, want] of [[{ sec: 'psk' }, '5'], [{ sec: 'open' }, '5'], [{ sec: 'owe' }, '6'], [{ sec: 'trans' }, '6'], [{ sec: 'dot1x', pmf: 'off' }, '5'], [{ sec: 'dot1x', pmf: 'opt' }, '6'], [{ sec: 'sae', h2e: 'hnp' }, '5']]) assert.equal(bandAt(six({}, net)), want, JSON.stringify(net));
  const old = { device: 'legacy', wifi: '5' }; assert.equal(bandAt(six({}, { sec: 'sae' }, old)), null); assert.equal(bandAt(six({}, { sec: 'trans' }, old)), '5'); assert.equal(bandAt(six({}, { sec: 'dot1x', pmf: 'req' }, old)), null);
  const ms = (sec, ft) => E.roamSteps({ sec, radius: 30 }, ft).reduce((a, b) => a + b[1], 0); assert.ok(ms('open') < ms('owe') && ms('owe') < ms('sae')); assert.equal(ms('owe', true), ms('owe', false));
});
test('beacons: Multiple BSSID en een langer beacon-interval kosten minder zendtijd, UPR meer dan FILS', () => {
  const b = o => { const p = six({ ssid: 6, ...o }); return E.beaconAir(E.radiosOf(p).find(r => r.band === '6')); };
  assert.ok(b({ mbssid: true }) < b({ mbssid: false }) / 3); assert.ok(b({ bi: 300 }) < b({ bi: 100 })); assert.ok(b({ only: true, inband: 'upr' }) > b({ only: true, inband: 'fils' })); assert.equal(b({ inband: 'upr' }), b({ inband: 'off' }));
});
test('radar: het AP verlaat het kanaal; met aankondiging gaan clients mee, zonder vallen ze weg', () => {
  const go = (csa, prof) => { const p = six({ csa }, { sec: 'psk' }); p.aps[0].radios[1].ch = 100; if (prof) { p.profs = [{ ...L.profileFor('6e', 'q', 'Q') }]; p.profs[0].ch['5'] = [100, 104, 108, 112]; p.aps[0].pf = 'q'; } const s = new E.Sim(p, 3); for (let i = 0; i < 50; i++) s.step(.1); const r = s.radios.find(q => q.band === '5'); s.radar(r); s.step(.1); return { s, r }; };
  const a = go(true); assert.ok(a.r.ch < 52 && !a.r.quiet); assert.equal(a.s.users[0].state, 'on'); const b = go(false); assert.equal(b.s.users[0].state, 'off'); assert.equal(b.s.users[0].st.drops, 1);
  const c = go(true, true); assert.equal(c.r.ch, 108); assert.ok(c.r.quiet); for (let i = 0; i < 620; i++) c.s.step(.1); assert.ok(!c.r.quiet); assert.equal(c.s.users[0].radio?.band, '5'); // 60 s luisteren, daarna weer in de lucht
  c.s.refresh(); assert.equal(c.s.radios.find(q => q.band === '5').ch, 108); assert.equal(c.s.events.filter(e => e.type === 'radar').length, 1);
});

/* ---------- Wi-Fi 7 ---------- */
/** Als six(), maar met Wi-Fi 7, n laptops die alles downloaden, en 5 GHz op w5 en 6 GHz op w6 MHz. */
const seven = ({ n = 5, w5 = 40, w6 = 40, act = 'file', busy = 0, dev = {}, net = {}, ...feat } = {}) => { const p = six(feat, { sec: 'sae', line: 1e4, ext5: busy, ...net }); Object.assign(p.aps[0], { gen: 7, e: false }); p.aps[0].radios[1].width = w5; p.aps[0].radios[2].width = w6;
  p.users = Array.from({ length: n }, (_, i) => ({ ...p.users[0], id: 'u' + i, name: 'U' + i, wifi: '7', x: 4 + i, y: 8, activity: act, ...dev })); return p; };
const mean = (p, k, t = 12) => { const s = E.run(p, t, 3); return s.users.reduce((a, u) => a + (u.m[k] || 0), 0) / s.users.length; };
test('MLO met eMLSR: veel winst bij smalle, drukke kanalen, weinig bij een breed rustig 6 GHz-kanaal (WBA-praktijktest)', () => {
  const gain = o => mean(seven(o), 'phy') / mean(seven({ ...o, dev: { mlo: 'off' } }), 'phy') - 1, a = gain({ w6: 40 }), b = gain({ w6: 160 }), c = gain({ w6: 40, busy: 40 });
  assert.ok(a > .1 && b < a && b > -.02, `${a} ${b}`); assert.ok(c > .1, `${c}`);
  assert.ok(mean(seven({ dev: { mlo: 'str' } }), 'phy') > mean(seven(), 'phy')); // twee banden tegelijk is sneller dan om de beurt
});
test('MLO verlaagt de vertraging op een druk kanaal', () => { const v = mlo => mean(seven({ act: 'teams', busy: 70, dev: { mlo } }), 'rtt'); assert.ok(v('emlsr') < v('off') - 2, `${v('emlsr')} ${v('off')}`); });
test('Wi-Fi 7 valt zonder WPA3, PMF of GCMP-256 terug op Wi-Fi 6, en zonder MLO werkt de rest gewoon', () => {
  const at = o => { const s = E.run(seven({ n: 1, w6: 160, ...o }), 4, 3); return [s.users[0].m.gen, E.why7(s, s.users[0]).k]; };
  assert.deepEqual(at({}), [7, 'emlsr']); assert.deepEqual(at({ net: { sec: 'trans' } }), [6, 'sec']); assert.deepEqual(at({ net: { gcmp: false } }), [6, 'sec']); assert.deepEqual(at({ mlo: false }), [7, 'off']); assert.deepEqual(at({ dev: { mlo: 'off' } }), [7, 'dev']); assert.equal(at({ dev: { mlo: 'str' } })[1], 'str');
  assert.ok(E.audit(seven({ net: { gcmp: false } })).some(w => /fall back to Wi-Fi 6/.test(w[0])));
});
test('4096-QAM en kanaalbreedte van de client bepalen de topsnelheid', () => {
  const v = o => { const p = seven({ n: 1, w6: 320, act: 'idle', ...o }); p.aps[0].radios[1].on = false; p.aps[0].x = 4; p.aps[0].y = 7; return E.run(p, 3, 3).users[0].m.dl; };
  assert.equal(v().mcs, 13); assert.equal(v({ dev: { qam: false } }).mcs, 11); assert.equal(v({ qam: false }).mcs, 11); near(v().rate / v({ dev: { mw: 160 } }).rate, 2, .2);
});
test('puncturing: een smal AP in een breed kanaal kost een kwart van de breedte in plaats van wachten', () => {
  const go = punct => { const p = seven({ n: 1, w5: 80, punct }), b = JSON.parse(JSON.stringify(p.aps[0])); Object.assign(b, { id: 'y', name: 'Y', x: 12, gen: 6, e: false }); b.radios[1].ch = 48; b.radios[1].width = 20; b.radios[2].on = false; p.aps.push(b); const s = new E.Sim(p, 3); return s.radios.find(r => r.ap.id === 'x' && r.band === '5'); };
  assert.equal(go(true).cut, .25); assert.equal(go(true).hear.length, 0); assert.equal(go(false).cut, 0); assert.equal(go(false).hear.length, 1);
});
test('MLO vangt een radio die voor radar stilvalt op zonder roam', () => {
  const p = seven({ n: 1, w5: 80, w6: 40 }); p.aps[0].radios[1].ch = 100; p.profs = [{ ...L.profileFor('7', 'q', 'Q') }]; p.profs[0].ch['5'] = [100, 104, 108, 112, 132, 136, 140]; p.aps[0].pf = 'q'; const s = new E.Sim(p, 3); for (let i = 0; i < 40; i++) s.step(.1); const r = s.radios.find(q => q.band === '5'); if (s.users[0].radio !== r) { s.users[0].radio = r; } s.radar(r); for (let i = 0; i < 30; i++) s.step(.1);
  assert.ok(r.quiet); assert.equal(s.users[0].radio.band, '6'); assert.equal(s.users[0].st.drops + s.users[0].st.roams.length, 0);
});
test('uitgesloten deel: rood is verboden terrein, zwart telt niet mee maar mag je doorheen', () => {
  const box = (a, b, c, d) => [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], go = kind => { const p = S.office(); p.walls = []; p.areas = [{ id: 'i', f: 0, kind: 'in', pts: box(1, 1, 41, 23), req: E.AREA_REQ() }, { id: 'x', f: 0, kind, pts: box(15, 1, 25, 23) }]; p.users = [{ ...p.users[0], x: 5, y: 12, move: 'free', route: [] }]; const s = new E.Sim(p, 5); let inside = 0; for (let i = 0; i < 6000; i++) { s.step(.1); if (E.inPoly(p.areas[1].pts, s.users[0].x, s.users[0].y)) inside++; } return { p, s, inside, t: s.users[0].st.time }; };
  const no = go('uit'), yes = go('skip'); assert.equal(no.inside, 0); assert.ok(yes.inside > 100); near(yes.t, 600 - yes.inside / 10, 2); assert.ok(!E.inArea(yes.p, 0, 20, 12) && E.inArea(yes.p, 0, 20, 12, true)); assert.ok(Math.abs(E.inside(yes.p, 0).length - E.inside(no.p, 0).length) < 5);
});

/* ---------- AP's midden in de ruimte ---------- */
const TT = require('../src/templates.js');
/** Elk AP hangt bijna even ver van links als van rechts, en van boven als van onder, binnen zijn deel van de ruimte. */
const central = (p, f, spots) => { const R = L.roomsOf(p, f), M = new Map(); for (const q of spots) { const r = R.at(q.x, q.y); M.set(r, [...(M.get(r) || []), q]); }
  for (const [r, A] of M) { const want = R.layout(r, A.length); for (const q of A) assert.ok(Math.min(...want.map(w => Math.hypot(w.x - q.x, w.y - q.y))) < .1, `${q.x},${q.y}`); } };

test('automatisch plaatsen hangt elk AP in het midden van zijn deel van de ruimte', () => {
  for (const k of ['home', 'office', 'school']) { const p = TT[k](); for (let f = 0; f < p.floors.length; f++) for (const second of [false, true]) { const r = L.autoPlace(p, f, { target: -67, band: '5', eirp: 18, model: S.models.w6e, second }); assert.ok(r.ok && r.cov > 99.5, k); central(p, f, r.spots); } }
});

test('templates: geen AP bij een muur, en goede dekking', () => {
  for (const k of ['office', 'school']) { const p = TT[k](); for (let f = 0; f < p.floors.length; f++) { const W = p.walls.filter(w => (w.f || 0) === f); for (const a of p.aps.filter(a => (a.f || 0) === f)) { const g = L.gapTo(W, a.x, a.y), r = L.roomsOf(p, f).at(a.x, a.y); assert.ok(g >= 1.9 && g >= Math.min(4, r.wide * .75), `${k} ${a.name} ${g} ${r.wide}`); } assert.ok(L.coverage(p, f, '5').voip > 99.5); } }
});

test('bestaande AP\'s in het midden hangen: één midden, twee op een kwart en driekwart, en daarna verandert er niets meer', () => {
  const w = (x1, y1, x2, y2) => ({ type: 'gips', f: 0, x1, y1, x2, y2 }), p = { ...S.office(), w: 22, h: 12, areas: [], stairs: [], users: [], walls: [w(1, 1, 21, 1), w(21, 1, 21, 11), w(21, 11, 1, 11), w(1, 11, 1, 1)] }, A = p.aps[0];
  p.aps = [{ ...A, x: 2, y: 2 }]; assert.equal(L.tidy(p, 0), 1); assert.ok(Math.hypot(p.aps[0].x - 11, p.aps[0].y - 6) < .3);
  p.aps = [{ ...A, x: 2, y: 2 }, { ...A, id: 'b', x: 20, y: 10 }]; assert.equal(L.tidy(p, 0), 2); assert.ok(Math.hypot(p.aps[0].x - 6, p.aps[0].y - 6) < .3); assert.ok(Math.hypot(p.aps[1].x - 16, p.aps[1].y - 6) < .3); assert.equal(L.tidy(p, 0), 0);
});

/* ---------- pcap van één client ---------- */
const PC = require('../src/pcap.js');
const record = (net, feat = {}, dev = 'laptop', secs = 60, own) => { const p = TT.office(); Object.assign(p.net, net); for (const a of p.aps) a.feat = { ...E.FEATURES, ...a.feat, ...feat }; const u = p.users.find(q => q.move === 'route'); u.device = dev; own?.(p); const s = new E.Sim(p, 3), c = s.tap = new PC.Capture(s, u.id, 1.8e12); for (let i = 0; i < 20; i++) s.step(.1); c.again(s); for (let i = 0; i < secs * 10; i++) s.step(.1); c.stop(); return { c, s }; };

test('pcap: zonder 802.11r staat bij elke roam een volledige 4-way handshake, met 802.11r geen', () => {
  const a = record({ sec: 'dot1x', ft: false, k: false }, { r11: false, k11: false }).c, b = record({ sec: 'dot1x', ft: true, k: true }).c, R = c => c.ev.filter(e => e.kind === 'roam');
  assert.ok(R(a).length && R(b).length); for (const e of R(a)) { const F = PC.filter(a, { ev: e.n }).filter(f => !f.miss); assert.equal(F.filter(f => f.k === 'key').length, 4); assert.equal(F.filter(f => f.k === 'eap').length, 19); assert.ok(!e.ft); }
  for (const e of R(b)) { const F = PC.filter(b, { ev: e.n }).filter(f => !f.miss); assert.equal(F.filter(f => f.k === 'key' || f.k === 'eap').length, 0); assert.equal(F.filter(f => f.k === 'fta').length, 2); assert.equal(F.filter(f => f.k === 'nres').length, e.steer ? 0 : 1); }
});
test('pcap: tijden kloppen met de simulatie en staan op volgorde', () => {
  const { c } = record({ sec: 'sae', ft: false }, { r11: false }); assert.ok(c.L.every((f, i) => !i || f.t >= c.L[i - 1].t));
  for (const e of c.ev.filter(q => q.kind === 'roam')) { assert.ok(Math.abs(e.parts.reduce((a, b) => a + b.ms, 0) + e.wait - e.ms) < 1e-6); const F = PC.filter(c, { ev: e.n }).filter(f => f.part); assert.ok(F.at(-1).t - F[0].t <= e.ms / 1000 + 1e-6 && F.at(-1).t - F[0].t > e.ms / 1000 - .02); assert.deepEqual([...new Set(F.map(f => f.k))], ['sae', 'rreq', 'rres', 'key']); }
});
test('pcap: RNR staat in de 5 GHz-beacon als het aan is, en zonder RNR zoekt de client zelf op 6 GHz', () => {
  const on = record({ sec: 'sae' }, { rnr: true, k11: false }).c, off = record({ sec: 'sae' }, { rnr: false, k11: false }).c, has = c => c.L.some(f => f.r >= 0 && c.snaps[f.r].c.band === '5' && PC.build(c, f).b.join().includes('201,17,0,13,')), scan = c => c.ev.find(e => e.kind === 'assoc').scan;
  assert.ok(has(on)); assert.ok(!has(off)); assert.ok(scan(on).six.length); assert.equal(scan(on).psc, 0); assert.equal(scan(off).six.length, 0); assert.ok(scan(off).psc > 0);
});
test('pcap: opnemen verandert niets aan de simulatie', () => {
  const go = rec => { const p = TT.office(), s = new E.Sim(p, 5); if (rec) s.tap = new PC.Capture(s, p.users.find(u => u.move === 'route').id); for (let i = 0; i < 600; i++) s.step(.1); return JSON.stringify([s.summary(), s.users.map(u => [u.x, u.radio?.id, u.m.rssi])]); }; assert.equal(go(true), go(false));
});
test('pcap: het bestand is geldig, voor elke beveiliging en Wi-Fi 7', () => {
  for (const [sec, dev, gen] of [['open', 'phone'], ['owe', 'laptop'], ['psk', 'legacy'], ['trans', 'laptop'], ['sae', 'w7', 7], ['dot1x', 'mac']]) { const { c } = record({ sec, ft: true }, {}, dev, 40, p => { if (gen) p.aps.forEach(a => { a.gen = gen; }); }), b = PC.toPcap(c), d = new DataView(b.buffer); assert.equal(d.getUint32(0, true), 0xa1b2c3d4); assert.equal(d.getUint32(20, true), 127); let o = 24, n = 0, last = 0; while (o < b.length) { const t = d.getUint32(o, true) + d.getUint32(o + 4, true) / 1e6, len = d.getUint32(o + 8, true); assert.ok(t >= last - 1e-6 && len <= d.getUint32(o + 12, true)); assert.equal(d.getUint16(o + 18, true), 24); last = t; o += 16 + len; n++; } assert.equal(o, b.length); assert.equal(n, c.L.length); assert.ok(b.every(v => v >= 0)); }
});
