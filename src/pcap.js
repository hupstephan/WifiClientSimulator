/* Opname van één client: alle beheerframes (beacons, zoeken, verbinden, roamen, sleutels) en een greep uit de data, met de tijden uit de simulatie.
   De opname kijkt alleen mee en verandert niets aan de simulatie. De frames zijn echte 802.11-frames en gaan als .pcap met radiotap naar Wireshark.
   Per frame wordt weinig bewaard; de bytes en uitleg worden pas gemaakt als iemand het frame opent of downloadt. Aannames: docs/MODEL.md. */
(function (root, E) {
'use strict';
const MAX = 30000, TU = .001024, SSID = 'WifiClientSimulator', BC = 'ff:ff:ff:ff:ff:ff';
/** Soorten frames: [naam, groep, type/subtype, Wireshark-filter]. */
const KINDS = {
  beacon: ['Beacon', 'beacon', 0x80, 'wlan.fc.type_subtype == 0x08'], fils: ['FILS Discovery', 'beacon', 0xd0, 'wlan.fixed.publicact == 0x22'],
  preq: ['Probe Request', 'probe', 0x40, 'wlan.fc.type_subtype == 0x04'], pres: ['Probe Response', 'probe', 0x50, 'wlan.fc.type_subtype == 0x05'],
  auth: ['Authentication', 'auth', 0xb0, 'wlan.fc.type_subtype == 0x0b'], sae: ['SAE Authentication', 'auth', 0xb0, 'wlan.fixed.auth.alg == 3'], fta: ['FT Authentication', 'auth', 0xb0, 'wlan.fixed.auth.alg == 2'], deauth: ['Deauthentication', 'auth', 0xc0, 'wlan.fc.type_subtype == 0x0c'],
  areq: ['Association Request', 'assoc', 0x00, 'wlan.fc.type_subtype == 0x00'], ares: ['Association Response', 'assoc', 0x10, 'wlan.fc.type_subtype == 0x01'], rreq: ['Reassociation Request', 'assoc', 0x20, 'wlan.fc.type_subtype == 0x02'], rres: ['Reassociation Response', 'assoc', 0x30, 'wlan.fc.type_subtype == 0x03'],
  eap: ['EAP', 'eap', 0x08, 'eap'], key: ['EAPOL-Key', 'key', 0x08, 'eapol.keydes.type == 2'],
  nreq: ['Neighbor Report Request', 'help', 0xd0, 'wlan.rm.action_code == 4'], nres: ['Neighbor Report Response', 'help', 0xd0, 'wlan.rm.action_code == 5'], breq: ['BSS Transition Request', 'help', 0xd0, 'wlan.fixed.action_code == 7'], bres: ['BSS Transition Response', 'help', 0xd0, 'wlan.fixed.action_code == 8'],
  data: ['QoS Data', 'data', 0x88, 'wlan.fc.type_subtype == 0x28'], nul: ['Null Function', 'power', 0x48, 'wlan.fc.type_subtype == 0x24']
};
const GROUPS = { beacon: 'Beacons', probe: 'Searching (probes)', auth: 'Authentication', assoc: 'Association', eap: '802.1X (EAP)', key: '4-way handshake', help: '802.11k and v', power: 'Power save', data: 'Data' };
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const hx = (v, n) => v.toString(16).padStart(n * 2, '0'), macOf = (a, s, x) => [a, ...hx(hash(s), 4).match(/../g), x].join(':');
const bssid = r => macOf('a2', r.ap.id, 'a' + ({ '2.4': 2, '5': 5, '5b': 7, '6': 6 }[r.slot] ?? 9)), staMac = u => macOf('06', 'c' + u.id, '10');
/** Zelfde reeks bij dezelfde naam: zo blijven willekeurige velden (nonces) gelijk als je een frame opnieuw opent. */
function rnd(seed, n) { let a = hash(seed); const o = []; for (let i = 0; i < n; i++) { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; o.push((t ^ t >>> 14) >>> 0 & 255); } return o; }
const u16 = v => [v & 255, v >> 8 & 255], u32 = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255], txt = s => [...new TextEncoder().encode(s)], be = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 256 ** (n - 1 - i)) & 255), mac = m => m.split(':').map(x => parseInt(x, 16));
const crc32 = b => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
const freqOf = (band, ch) => band === '2.4' ? 2407 + 5 * ch : band === '6' ? 5950 + 5 * ch : 5000 + 5 * ch;
const opClass = (band, ch, w) => band === '2.4' ? 81 : band === '6' ? { 20: 131, 40: 132, 80: 133, 160: 134, 320: 137 }[w] : w === 160 ? 129 : w === 80 ? 128 : ch <= 48 ? 115 : ch <= 64 ? 118 : ch <= 144 ? 121 : 124;

/** Alles wat een radio in zijn beacon zet, op dit moment. */
function snap(sim, r) {
  const n = sim.p.net, six = sim.radios.find(o => o.ap === r.ap && o.band === '6'), rnr = r.band !== '6' && r.rnr && six ? { ch: six.ch, width: six.width, bssid: bssid(six) } : null, wifi7 = r.gen >= 7 && E.eht(n);
  return { id: r.id, ap: r.ap.name, bssid: bssid(r), band: r.band, slot: r.slot, ch: r.ch, width: r.width, gen: r.gen, eht: wifi7, min: r.min, nss: r.nss, bi: r.bi, dtim: r.dtim, r11: r.r11 && !/^(open|owe)$/.test(n.sec), k11: r.k11, v11: r.v11, color: r.color, rnr, wantRnr: r.band !== '6' && !!six && !r.rnr, sec: n.sec, pmf: n.pmf, h2e: n.h2e, cc: E.ccOf(sim.p), eirp: Math.round(r.tx + r.gain),
    mlo: wifi7 && r.mlo ? sim.radios.filter(o => o.ap === r.ap && o.gen >= 7 && (o.band !== '2.4' || r.mlob === '256')).map(o => ({ band: o.band, ch: o.ch, bssid: bssid(o) })) : null, mld: macOf('a2', r.ap.id, 'a0') };
}

class Capture {
  constructor(sim, id, started = Date.now()) {
    this.id = id; this.started = started; this.L = []; this.wait = []; this.ev = []; this.snaps = []; this.on = true; this.full = false; this.t0 = this.last = this.now = sim.t; this.seq = {}; this.n = 0; this.rev = 0; this.old = null; this.roam = null; this.scan = null; this.next = {}; this.dataAt = sim.t;
    const s = this.who(sim); this.name = s?.u.name || ''; this.sta = s ? staMac(s.u) : ''; this.dev = s ? { gen: E.devOf(s.u).gen, six: E.devOf(s.u).bands.includes('6'), nss: E.nssOf(s.u) } : null;
    if (s) { this.old = s.radio; this.state = s.state; this.roam = s.lastRoam || null; this.ch = s.radio?.ch; if (s.state === 'roam') this.state = 'busy'; } this.air = E.rng(hash('pcap' + id));
  }
  who(sim) { return sim.users.find(s => s.u.id === this.id); }
  stop() { this.flush(1e9); this.on = false; this.end = this.now; this.rev++; }
  snap(sim, r) { const c = snap(sim, r), k = JSON.stringify(c); let i = this.snaps.findIndex(q => q.k === k); if (i < 0) i = this.snaps.push({ k, c }) - 1; return i; }
  /** Frame inplannen. up: van de client. q: extra gegevens. */
  add(sim, s, r, t, k, up, info, q = {}) {
    const i = r ? sim.radios.indexOf(r) : -1, sig = i < 0 ? null : s.sig[i], f = { t, k, r: r ? this.snap(sim, r) : -1, up: !!up, info, rssi: sig == null || sig < -150 ? null : Math.round(up ? sig - r.tx + (E.devOf(s.u).tx || 15) : sig), ...q }; if (r && f.ch == null) f.ch = r.ch;
    this.wait.push(f); return f;
  }
  flush(t) { if (!this.wait.length) return; const go = this.wait.filter(f => f.t <= t); if (!go.length) return; this.wait = this.wait.filter(f => f.t > t); go.sort((a, b) => a.t - b.t);
    for (const f of go) { f.i = this.n++; let j = this.L.length; while (j && this.L[j - 1].t > f.t) j--; j === this.L.length ? this.L.push(f) : this.L.splice(j, 0, f); } this.rev++; if (this.L.length >= MAX) { this.full = true; this.stop(); } }

  /** Na elke tik van de simulatie. */
  tick(sim, dt) {
    if (!this.on) return; const s = this.who(sim), t = sim.t; if (!s) { this.stop(); return; } if (t < this.last) this.last = t; const a = this.last, b = t; this.now = t; const r = s.radio, L = s.lastRoam;
    if (this.state !== 'off' && s.state === 'off') this.lost(sim, s, t);
    if (this.state === 'off' && s.state !== 'off' && r) this.joined(sim, s, t);
    else if (s.state === 'roam' && L && L !== this.roam) this.roamed(sim, s, L);
    else if (r && this.old && r !== this.old && r.ap === this.old.ap && s.state !== 'roam' && (!L || L.to !== r.id || L === this.roam)) this.moved(sim, s, t);
    else if (r && r === this.old && this.ch != null && r.ch !== this.ch) this.csa(sim, s, r, t);
    if (L) this.roam = L;
    if (s.state === 'scan' && this.state !== 'scan') this.search(sim, s, a, Math.max(.02, s.scanEnd - a));
    if (s.state === 'off' && s.back && this.scan?.back !== s.back) { const D = E.roamSteps(sim.p.net, false, false, !E.wpa3(s.u)).reduce((x, y) => x + y[1], 0) / 1000; this.search(sim, s, t, Math.max(.1, s.back - D - t), s.back); }
    if (this.scan && !this.scan.back && s.state === 'on') { this.sweep(sim, s, t); this.cut(sim, s, t); }
    this.sweep(sim, s, t); if (r) { this.beacons(sim, s, r, a, b); if (s.state !== 'roam') this.data(sim, s, r, a, b); }
    this.old = s.state === 'roam' ? s.target : r; this.ch = this.old?.ch; this.state = s.state; this.last = b; this.flush(t);
  }
  /** Beacons van het AP van de client, en van andere AP's die op hetzelfde kanaal te horen zijn. */
  beacons(sim, s, r, a, b) {
    for (const o of sim.radios) { if (o.quiet || o !== r && (o.band !== r.band || o.ch !== r.ch)) continue; const sig = s.sig[sim.radios.indexOf(o)], floor = E.MIN_SIGNAL[o.min]; if (sig < floor - 3) continue;
      const step = o.bi * TU, off = hash(o.id) % 1000 / 1000 * step; for (let k = Math.ceil((a - off) / step); off + k * step <= b; k++) if (off + k * step > a && (sig > floor + 3 || this.air() < (sig - floor + 3) / 6)) this.beacon(sim, s, o, off + k * step, k);
      if (o === r && r.band === '6' && r.inband !== 'off' && !r.sibs?.length) for (let k = Math.ceil((a - off) / (20 * TU)); off + k * 20 * TU <= b; k++) if (off + k * 20 * TU > a && k % Math.round(o.bi / 20) && sig > floor) this.inband(sim, s, o, off + k * 20 * TU); }
  }
  beacon(sim, s, o, t, k = 0, q = {}) { const c = snap(sim, o), w = c.rnr ? `, RNR: 6 GHz on channel ${c.rnr.ch}` : c.wantRnr ? ', no RNR' : ''; return this.add(sim, s, o, t, 'beacon', 0, `Beacon of ${c.ap}, ${c.band} GHz, channel ${c.ch}${w}`, { bk: k, load: [o.clients, Math.min(255, Math.round((o.util || 0) * 255))], ...q }); }
  inband(sim, s, o, t) { return o.inband === 'fils' ? this.add(sim, s, o, t, 'fils', 0, `${o.ap.name} announces itself on 6 GHz (FILS Discovery, every 20 TU)`) : this.add(sim, s, o, t, 'pres', 0, `${o.ap.name} announces itself on 6 GHz (unsolicited probe response, every 20 TU)`, { bc: true }); }
  data(sim, s, r, a, b) {
    if (b < this.dataAt - 1e-6 || !s.burst || !s.a || s.a === E.ACTS.idle && this.air() > .1) return; this.dataAt = b + .2; const m = s.m, A = s.a, t = Math.max(a, this.freeAt || 0) + .001; if (t > b || !m.dl) return; const gap = (b - t) * .45;
    for (const up of [0, 1]) { const q = up ? m.ul : m.dl, retry = this.air() < m.retry; if (q.mcs < 0) continue; this.add(sim, s, r, t + (up ? gap : 0) + this.air() * gap, 'data', up, `${E.ACTS[s.activity]?.name || 'Data'}, ${A.ac === 'VO' ? 'voice' : A.ac === 'VI' ? 'video' : 'best effort'} priority, encrypted${retry ? ', sent again' : ''}`, { len: A.size, ac: A.ac, rate: Math.round(q.rate * 10) / 10, mcs: q.mcs, nss: q.nss, w: m.width, gen: m.gen, retry, open: sim.p.net.sec === 'open' }); }
  }

  /* ---------- zoeken ---------- */
  /** Welke kanalen luistert de client af in de tijd die de simulatie eraan geeft? */
  search(sim, s, t, len, back = 0) {
    const r = s.radio, p = sim.p, B = sim.bandsOf(s), dev = E.devOf(s.u), k11 = back ? false : !!r?.k11, known = sim.radios.filter(o => B.includes(o.band)), base = { ev: null, F: [], t0: t, back, k11, six: [], psc: 0, lost: [] }; this.scan = base; const items = []; let extra = 0;
    const loud = o => s.sig[sim.radios.indexOf(o)] > E.MIN_SIGNAL[o.min]; let from = t + .001;
    if (r && !back) base.F.push(this.add(sim, s, r, from, 'nul', 1, 'Client tells the AP: I am away for a moment (power save on)', { pm: 1 }));
    if (k11) { const N = known.filter(o => o !== r && loud(o)).sort((x, y) => s.sig[sim.radios.indexOf(y)] - s.sig[sim.radios.indexOf(x)]).slice(0, 8), list = N.map(o => ({ bssid: bssid(o), ch: o.ch, band: o.band, width: o.width, gen: o.gen, ap: o.ap.name })); base.F.push(this.add(sim, s, r, t - .012, 'nreq', 1, '802.11k: which APs are near me?', { tok: this.n & 255 }), this.add(sim, s, r, t - .008, 'nres', 0, `802.11k: ${list.length} neighbors: ${list.map(q => `${q.ap} ch ${q.ch}`).join(', ')}`, { list, tok: this.n & 255 })); base.near = list.length;
      const seen = new Set(); for (const o of N) if (!seen.has(o.band + o.ch)) { seen.add(o.band + o.ch); items.push({ band: o.band, ch: o.ch, tell: o.band === '6' ? '802.11k' : null }); } }
    else {
      for (const b of ['5', '2.4']) if (B.includes(b)) for (const ch of E.legal(p, b, true)) items.push({ band: b, ch });
      if (B.includes('6')) { extra = sim.search6(s) / 1000; if (extra) for (const ch of E.legal(p, '6').filter(c => E.PSC.includes(c))) items.push({ band: '6', ch, psc: true }); base.psc = extra ? items.filter(q => q.psc).length : 0; }
    }
    if (B.includes('6')) for (const o of known) if (o.band === '6' && loud(o)) { if (sim.byRnr(s, o)) { base.six.push(o.ap.name); if (!items.some(q => q.band === '6' && q.ch === o.ch)) items.push({ band: '6', ch: o.ch, tell: 'RNR' }); else for (const q of items) if (q.band === '6' && q.ch === o.ch) q.tell ??= 'RNR'; } else if (!k11 && !(E.inBand(s.u) && E.PSC.includes(o.ch))) base.lost.push(o.ap.name + ' ch ' + o.ch); }
    let Q = items; const slow = Q.filter(q => q.psc).length; let rest = Q.length - slow, share = len - extra > .02 * rest || !rest ? (len - extra) / Math.max(1, rest) : 0;
    if (!share || share < .012 || extra > len) { const heard = q => sim.radios.some(o => o.band === q.band && o.ch === q.ch && loud(o)); Q = Q.filter(heard).slice(0, Math.max(1, Math.floor(len / .02))); share = len / Math.max(1, Q.length); extra = 0; }
    let at = t + .003; for (const q of Q) { q.t = at; q.len = q.psc && extra ? extra / slow : share; at += q.len; } base.items = Q; base.t1 = t + len;
  }
  /** Kanalen waarvan de beurt voorbij is, in de opname zetten. */
  sweep(sim, s, t) {
    const S = this.scan; if (!S?.items) return; const max = s.state === 'on' && !S.back ? t : Math.min(t, S.t1);
    while (S.items.length && S.items[0].t + S.items[0].len <= max + 1e-6) { const q = S.items.shift(), dfs = q.band === '5' && E.permit(sim.p, '5', q.ch, 20).dfs, here = sim.radios.filter(o => o.band === q.band && o.ch === q.ch && !o.quiet && s.sig[sim.radios.indexOf(o)] > E.MIN_SIGNAL[o.min]), pass = dfs || q.psc && !q.tell; S.count = (S.count || 0) + 1;
      if (!pass) S.F.push(this.add(sim, s, null, q.t, 'preq', 1, `Is there an AP on channel ${q.ch} (${q.band} GHz)?${q.tell ? ` Client knows this 6 GHz channel from ${q.tell}` : ''}`, { ch: q.ch, band: q.band, to: q.tell && here[0] ? bssid(here[0]) : null }));
      here.forEach((o, i) => { const at = q.t + (pass ? q.len * (.2 + .6 * this.air()) : .002 + i * .0015); if (!pass) S.F.push(this.add(sim, s, o, at, 'pres', 0, `${o.ap.name} answers on ${o.band} GHz, channel ${o.ch}${snap(sim, o).rnr ? `, RNR: 6 GHz on channel ${snap(sim, o).rnr.ch}` : ''}`)); else if (q.psc && o.inband !== 'off' && !o.sibs?.length) S.F.push(this.inband(sim, s, o, at)); else S.F.push(this.beacon(sim, s, o, at, 0, { info: `Beacon of ${o.ap.name} heard while listening on ${dfs ? 'DFS ' : ''}channel ${o.ch} (${o.band} GHz)` })); }); }
  }
  /** Zoeken is klaar. */
  cut(sim, s, t) { const S = this.scan; if (!S || S.back) return; if (s.radio && s.state === 'on') S.F.push(this.add(sim, s, s.radio, t - .001, 'nul', 1, 'Client tells the AP: I am back (power save off)', { pm: 0 })); this.scan = null; this.lastScan = S; }

  /* ---------- verbinden en roamen ---------- */
  joined(sim, s, t) {
    const net = sim.p.net, steps = E.roamSteps(net, false, false, !E.wpa3(s.u)), D = steps.reduce((a, b) => a + b[1], 0) / 1000, S = this.scan; if (S) { this.sweep(sim, s, S.t1); this.scan = null; }
    const e = this.event('assoc', S ? S.t0 : t - D, t, null, s.radio, S); this.keys(sim, s, null, s.radio, t - D, steps, false, false, e, 0); this.freeAt = t;
  }
  roamed(sim, s, L) {
    const net = sim.p.net, from = sim.radio.get(L.from) || s.radio, to = s.target, S = this.scan, steer = L.why.startsWith('802.11v'); if (S) { this.sweep(sim, s, L.t); this.scan = null; }
    const e = this.event('roam', S ? S.t0 : L.t - (steer ? .008 : 0), L.t + L.ms / 1000, from, to, S); e.ft = L.ft; e.ms = L.ms; e.steer = steer; e.why = L.why; e.sig = [Math.round(s.sig[sim.radios.indexOf(from)]), Math.round(s.sig[sim.radios.indexOf(to)])];
    if (steer) { const c = { bssid: bssid(to), ch: to.ch, band: to.band, width: to.width, gen: to.gen, ap: to.ap.name }; this.add(sim, s, from, L.t - .008, 'breq', 0, `802.11v: ${from.ap.name} is busy, please go to ${to.ap.name}`, { list: [c], tok: 1, g: e.n }); this.add(sim, s, from, L.t - .003, 'bres', 1, `802.11v: accepted, client goes to ${to.ap.name}`, { target: c.bssid, tok: 1, g: e.n }); }
    const extra = L.steps.at(-1)[1], old = !E.wpa3(s.u), known = L.steps.some(q => /PMK caching/.test(q[0])); this.keys(sim, s, from, to, L.t, L.steps.slice(0, -1), L.ft, known, e, extra); this.freeAt = L.t + L.ms / 1000; e.why11r = L.ft ? null : /^(open|owe)$/.test(net.sec) ? 'sec' : !E.devOf(s.u).ft ? 'dev' : !from.r11 || !to.r11 ? 'ap' : 'sec';
  }
  event(kind, t0, t1, from, to, S) {
    const e = { n: this.ev.length, kind, t0, t1, from: from && { ap: from.ap.name, band: from.band, ch: from.ch }, to: to && { ap: to.ap.name, band: to.band, ch: to.ch, psc: to.band === '6' && E.PSC.includes(to.ch), rnr: to.band === '6' ? !!(to.rnr && to.sibs?.length) : null }, parts: [] };
    if (S) { e.scan = { ms: Math.round((Math.min(t1, S.t1) - S.t0) * 1000), k11: S.k11, near: S.near, count: S.count || 0, six: [...new Set(S.six)], psc: S.psc, lost: S.lost }; for (const f of S.F) f.g = e.n; } this.ev.push(e); this.rev++; return e;
  }
  /** Zet de stappen van de simulatie om in frames, met precies dezelfde duur. */
  keys(sim, s, from, to, t0, steps, ft, known, e, extra) {
    const net = sim.p.net, sec = net.sec, re = !!from, old = !E.wpa3(s.u), sae = steps.some(q => q[0].startsWith('SAE')), ms = k => steps.find(q => q[0].startsWith(k))?.[1] || 0, F = [], put = (at, k, up, info, q = {}, part) => F.push({ at, k, up, info, q: { ...q, sae, old, akm: sae ? 'sae' : sec === 'trans' ? 'psk' : sec, known, r1: ft || snap(sim, to).r11 && E.devOf(s.u).ft }, part }), nm = to.ap.name, mlo = sim.mld(s, to), M = mlo ? { mlo: true } : {}; let c = 0;
    const asQ = re ? 'rreq' : 'areq', asR = re ? 'rres' : 'ares', word = re ? 'Reassociation' : 'Association';
    if (ft) { const T = ms('FT'); put(.5, 'fta', 1, `Fast Transition to ${nm}: here is my key from before, and a new random number (SNonce)`, { step: 1 }, 'auth'); put(T * .3, 'fta', 0, `${nm} knows the key, and sends its own random number (ANonce)`, { step: 2 }, 'auth'); put(T * .55, 'rreq', 1, `Reassociation to ${nm}, with proof of the key (MIC)${mlo ? ', MLO' : ''}`, { fte: 3, ...M }, 'assoc'); put(T - .3, 'rres', 0, `Accepted. Group key is included, so no 4-way handshake is needed`, { fte: 4, ...M }, 'assoc'); c = T; }
    else {
      const A = ms('Authentication'), O = ms('OWE'), Z = ms('SAE');
      if (sae) { const h = net.h2e === 'hnp' ? 'hunting-and-pecking' : 'hash-to-element', x = net.h2e !== 'hnp'; put(.5, 'sae', 1, `SAE commit from client (${h})`, { step: 1, h2e: x }, 'sae'); put(Z * .45, 'sae', 0, `SAE commit from ${nm}`, { step: 2, h2e: x }, 'sae'); put(Z * .55, 'sae', 1, 'SAE confirm from client', { step: 3 }, 'sae'); put(Z * .95, 'sae', 0, `SAE confirm from ${nm}: password is correct on both sides`, { step: 4 }, 'sae'); c = Z; }
      else { put(.5, 'auth', 1, 'Open System authentication, request', { step: 1 }, 'auth'); put(A * .25, 'auth', 0, 'Open System authentication, successful', { step: 2 }, 'auth'); }
      const W = A + O; put(c + (sae ? .5 : A * .4), asQ, 1, `${word} to ${nm}${known ? ', with known key (PMKID)' : ''}${sec === 'owe' ? ', with public key (OWE)' : ''}${mlo ? ', MLO' : ''}`, { pmkid: known || sae, owe: sec === 'owe', ...M }, 'assoc'); put(c + W - .5, asR, 0, `${word} accepted by ${nm}`, { owe: sec === 'owe', ...M }, 'assoc'); c += W;
      if (sec === 'dot1x' && !known) { const R = net.radius, P = ms('Process'), up = ['Identity', 'TLS Client Hello', 'certificate part received', 'certificate part received', 'client key and Finished', 'TLS tunnel is ready', 'identity in the tunnel', 'password check in the tunnel', 'result confirmed'], dn = ['start PEAP', 'Server Hello and certificate, part 1', 'certificate, part 2', 'certificate, part 3', 'Finished', 'who are you? (in the tunnel)', 'challenge (in the tunnel)', 'result (in the tunnel)']; let x = c; put(x + .3, 'eap', 0, 'EAP Request, Identity', { code: 1, id: 1, type: 1 }, 'eap');
        for (let i = 0; i < 9; i++) { if (i === 4) x += P; put(x + .6, 'eap', 1, `EAP Response, ${up[i]}`, { code: 2, id: i + 1, type: i ? 25 : 1 }, 'eap'); x += R; if (i < 8) put(x + .3, 'eap', 0, `EAP Request, ${dn[i]}. RADIUS answered after ${R} ms`, { code: 1, id: i + 2, type: 25, start: !i }, 'eap'); else put(x - .1, 'eap', 0, 'EAP Success: the RADIUS server accepts this client', { code: 3, id: 10 }, 'eap'); } c = x; }
      if (sec !== 'open') { const K = ms('4-way'), T = ['Message 1 of 4: AP sends its random number (ANonce)', 'Message 2 of 4: client sends its random number (SNonce) and proof (MIC)', 'Message 3 of 4: AP sends the group key (GTK)', 'Message 4 of 4: client confirms, encryption is on']; T.forEach((v, i) => put(c + .5 + i * (K - 1) / 3, 'key', i % 2, v, { msg: i + 1 }, 'key')); c += K; }
    }
    const T = []; for (const f of F) { const q = T.at(-1); q?.k === f.part ? (q.end = f.at, q.n++) : T.push({ k: f.part, end: f.at, n: 1 }); } e.parts = T.map((q, i) => ({ k: q.k, n: q.n, ms: (i === T.length - 1 ? c : q.end) - (i ? T[i - 1].end : 0) })); // samen precies de duur van de simulatie
    // wachttijd en opnieuw zenden: één frame komt niet meteen aan
    const j = extra > 0 ? 1 + Math.floor(this.air() * (F.length - 1)) : -1, stop = []; F.forEach((f, i) => { const late = j >= 0 && i >= j ? extra : 0; if (i === j) { stop.push({ ...f, at: f.at, miss: true }); } f.at += late; if (i === j) f.q = { ...f.q, retry: true, info2: true }; });
    for (const f of [...stop, ...F]) this.add(sim, s, to, t0 + f.at / 1000, f.k, f.up, f.info + (f.miss ? ' (not received, no ack)' : f.q.info2 ? ', sent again' : ''), { ...f.q, g: e.n, part: f.part, miss: f.miss });
    e.total = c + extra; e.wait = extra; e.sec = sec; e.sae = sae; e.known = known; e.mlo = !!mlo;
  }
  moved(sim, s, t) { const e = this.event('link', t, t, this.old, s.radio); this.add(sim, s, s.radio, t - .001, 'nul', 1, `MLO: client goes on over ${s.radio.band} GHz, without a roam`, { pm: 0, g: e.n }); }
  lost(sim, s, t) {
    const r = this.old, quit = this.kick; this.kick = null; this.scan = null; if (!r) return; const e = this.event(quit ? 'leave' : 'drop', quit ? t : t - 1, t, r, null); e.radar = !!r.quiet;
    if (quit) this.add(sim, s, r, t - .05, 'deauth', 1, `Client leaves ${r.ap.name} (reason 3)`, { reason: 3, g: e.n }); else for (let i = 0; i < 4; i++) this.add(sim, s, r, t - .9 + i * .25, 'nul', 1, `Client asks: are you still there, ${r.ap.name}? No answer`, { pm: 0, retry: i > 0, miss: true, g: e.n });
  }
  csa(sim, s, r, t) { const e = this.event('csa', t - .5, t, { ap: r.ap.name, band: r.band, ch: this.ch }, r), c = { ...snap(sim, r), ch: this.ch }; for (let i = 5; i; i--) { const f = this.add(sim, s, r, t - i * .1, 'beacon', 0, `Beacon of ${r.ap.name}: I am moving to channel ${r.ch} in ${i} beacons (CSA)`, { csa: [r.ch, i], g: e.n, ch: this.ch, load: [r.clients, 0], bk: i }); const k = JSON.stringify(c); let n = this.snaps.findIndex(q => q.k === k); if (n < 0) n = this.snaps.push({ k, c }) - 1; f.r = n; } }
  /** Laat de client loskomen en opnieuw verbinden, zodat de hele aanmelding in de opname staat. */
  again(sim) { const s = this.who(sim); if (!s?.radio) return false; this.kick = true; this.wait = this.wait.filter(f => f.t <= sim.t); s.radio = null; s.target = null; s.state = 'off'; s.back = 0; s.m.rtt = null; return true; }
}

/* ---------- van frame naar bytes en uitleg ---------- */
const AKM = { psk: [2, 'WPA2-PSK'], psk256: [6, 'PSK with SHA-256'], ftpsk: [4, 'FT with PSK (802.11r)'], sae: [8, 'SAE (WPA3)'], ftsae: [9, 'FT with SAE (802.11r)'], sae24: [24, 'SAE-EXT-KEY (Wi-Fi 7)'], ftsae25: [25, 'FT with SAE-EXT-KEY (802.11r)'], x: [1, '802.1X'], x256: [5, '802.1X with SHA-256'], ftx: [3, 'FT with 802.1X (802.11r)'], owe: [18, 'OWE (Enhanced Open)'] };
function akms(c, sec = c.sec) { // sleutelmethoden die dit AP aanbiedt
  const o = [], r = c.r11, six = c.band === '6'; if (sec === 'psk' || sec === 'trans' && !six) { o.push('psk'); if (c.pmf !== 'off' && sec === 'psk') o.push('psk256'); if (r) o.push('ftpsk'); } if (sec === 'sae' || sec === 'trans') { o.push('sae'); if (r) o.push('ftsae'); if (c.eht) { o.push('sae24'); if (r) o.push('ftsae25'); } } if (sec === 'dot1x') { if (c.pmf !== 'req' && !six) o.push('x'); if (c.pmf !== 'off') o.push('x256'); if (r) o.push('ftx'); } if (sec === 'owe') o.push('owe'); return o;
}
const pmfOf = c => /^(sae|owe)$/.test(c.sec) || c.band === '6' ? 'req' : c.sec === 'trans' ? 'opt' : c.sec === 'open' ? 'off' : c.pmf, oui = n => [0, 0x0f, 0xac, n];
function rsn(c, one, pmkid) {
  const A = one ? [one] : akms(c), P = pmfOf(c), g = c.eht && c.sec !== 'trans' ? 9 : 4; // GCMP-256 bij Wi-Fi 7
  return { id: 48, name: 'RSN (security)', b: [1, 0, ...oui(4), 1, 0, ...oui(g), ...u16(A.length), ...A.flatMap(k => oui(AKM[k][0])), ...u16((P === 'req' ? 0xc0 : P === 'opt' ? 0x80 : 0) | 0x0c), ...(pmkid ? [1, 0, ...rnd(pmkid, 16)] : P !== 'off' ? [0, 0] : []), ...(P !== 'off' ? oui(6) : [])], t: [['Cipher', g === 9 ? 'GCMP-256' : 'AES-CCMP'], ['Key methods', A.map(k => AKM[k][1]).join('; ')], ['Management frame protection', { off: 'no', opt: 'possible', req: 'required' }[P]], ...(pmkid ? [['PMKID', 'yes, a key that the AP already knows']] : [])] };
}
function rates(c) { const all = c.band === '2.4' ? [1, 2, 5.5, 11, 6, 9, 12, 18, 24, 36, 48, 54] : [6, 9, 12, 18, 24, 36, 48, 54], R = all.filter(v => v >= c.min), b = R.map((v, i) => v * 2 | (i ? 0 : 128)), o = [{ id: 1, name: 'Supported rates', b: b.slice(0, 8), t: [['Lowest data rate', `${c.min} Mbps`]] }]; if (b.length > 8) o.push({ id: 50, name: 'Extended supported rates', b: b.slice(8), t: [] }); return o; }
const ext = (n, name, b, t) => ({ id: 255, x: n, name, b, t });
function rnrIe(c) { const q = c.rnr; return { id: 201, name: 'RNR (Reduced Neighbor Report)', b: [0, 13, opClass('6', q.ch, q.width), q.ch, 255, ...mac(q.bssid), ...u32(crc32(txt(SSID))), 0x52, 254], t: [['There is also a 6 GHz radio on', `channel ${q.ch}, ${q.width} MHz`], ['BSSID', q.bssid], ['Same network name', 'yes'], ['Same AP (co-located)', 'yes']] }; }
/** Mogelijkheden van radio of client. */
function caps(c, ap) {
  const o = [], n = Math.min(4, c.nss || 2), g = c.gen, map = Array.from({ length: 8 }, (_, i) => i < n ? 2 : 3).reduce((a, v, i) => a | v << i * 2, 0);
  if (c.band !== '6') { o.push({ id: 45, name: 'HT capabilities (Wi-Fi 4)', b: [...u16(c.width >= 40 ? 0x002e : 0x000c), 0x17, ...Array.from({ length: 16 }, (_, i) => i < n ? 255 : 0), 0, 0, 0, 0, 0, 0, 0], t: [['Streams', String(n)]] }); if (ap) o.push({ id: 61, name: 'HT operation', b: [c.ch, c.width >= 40 ? 5 : 0, ...Array(20).fill(0)], t: [['Main channel', String(c.ch)]] }); }
  if (c.band === '5' && g >= 5) { o.push({ id: 191, name: 'VHT capabilities (Wi-Fi 5)', b: [...u32(c.width === 160 ? 0x04 : 0), ...u16(map), 0, 0, ...u16(map), 0, 0], t: [] }); if (ap) { const m = (E.spectrum('5', c.ch, Math.min(80, c.width))[0] + Math.min(80, c.width) / 2 - 5000) / 5, z = (E.spectrum('5', c.ch, c.width)[0] + c.width / 2 - 5000) / 5; o.push({ id: 192, name: 'VHT operation', b: [c.width >= 80 ? 1 : 0, m, c.width === 160 ? z : 0, ...u16(map)], t: [['Channel width', `${c.width} MHz`]] }); } }
  if (g >= 6) {
    o.push(ext(35, 'HE capabilities (Wi-Fi 6)', [0, 0, 0, 0, 0, 0, c.band === '2.4' ? 2 : c.width >= 160 ? 12 : 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u16(map), ...u16(map), ...(c.band !== '2.4' && c.width >= 160 ? [...u16(map), ...u16(map)] : [])], [['Streams', String(n)]]));
    if (ap) { const col = c.color ? 1 + hash(c.id) % 62 : 0, six = c.band === '6', w = Math.min(160, c.width), z = six ? (E.spectrum('6', c.ch, w)[0] + w / 2 - 5950) / 5 : 0, z8 = six ? (E.spectrum('6', c.ch, Math.min(80, w))[0] + Math.min(80, w) / 2 - 5950) / 5 : 0; o.push(ext(36, 'HE operation', [0, 0, six ? 2 : 0, col || 0x80, ...u16(map), ...(six ? [c.ch, { 20: 0, 40: 1, 80: 2, 160: 3 }[w], z8, w === 160 ? z : 0, c.min] : [])], [['BSS color', c.color ? String(col) : 'off'], ...(six ? [['6 GHz channel', `${c.ch}, ${c.width} MHz${E.PSC.includes(c.ch) ? ', PSC' : ', not a PSC'}`]] : [])])); }
    if (c.band === '6') o.push(ext(59, 'HE 6 GHz band capabilities', [0x3d, 0x06], []));
  }
  if (c.eht) { if (ap) o.push(ext(106, 'EHT operation (Wi-Fi 7)', [0, 0x44, 0x44, 0x44, 0x44], [['Channel width', `${c.width} MHz`]])); }
  return o;
}
const mde = c => ({ id: 54, name: 'Mobility domain (802.11r)', b: [0x57, 0x43, 0], t: [['Fast roaming within', 'domain 4357'], ['Method', 'over the air']] });
const fte = (f, c, n) => { const b = [0, n >= 3 ? 3 : 0, ...(n >= 3 ? rnd('mic' + f.t, 16) : Array(16).fill(0)), ...(n >= 2 ? rnd('an' + f.g, 32) : Array(32).fill(0)), ...rnd('sn' + f.g, 32), ...(n >= 2 ? [1, 6, ...mac(c.bssid)] : []), 3, 8, ...txt('sim.r0kh')]; return { id: 55, name: 'Fast BSS transition (802.11r)', b, t: [['SNonce', 'yes'], ['ANonce', n >= 2 ? 'yes' : 'not yet'], ['MIC (proof of the key)', n >= 3 ? 'yes' : 'not yet']] }; };
const nbr = (q, i) => ({ id: 52, name: 'Neighbor: ' + q.ap, b: [...mac(q.bssid), ...u32(0x0043), opClass(q.band, q.ch, 20), q.ch, q.gen >= 6 ? 14 : 9], t: [['BSSID', q.bssid], ['Channel', `${q.ch} (${q.band} GHz)`]] });
const mle = (c, f) => { const L = c.mlo || []; return ext(107, 'Multi-Link (MLO)', [0, 0, 7, ...mac(f.up ? f.sta : c.mld)], [['Links', L.map(q => `${q.band} GHz channel ${q.ch}`).join(', ')]]); };

/** Bouwt een frame: { b: bytes, len: echte lengte, T: [[kop, [[naam, waarde]]]] }. */
function build(cap, f) {
  const c = f.r >= 0 ? cap.snaps[f.r].c : null, K = KINDS[f.k], sta = cap.sta, ap = c?.bssid || BC; f.sta = sta; let fc = K[2], fl = 0, da, sa, bs = ap; const I = [], body = [], T = [];
  if (f.up) { da = f.k === 'preq' ? f.to || BC : ap; sa = sta; if (f.k === 'preq') bs = f.to || BC; } else { da = /^(beacon|fils)$/.test(f.k) || f.bc ? BC : sta; sa = ap; }
  const dat = K[2] === 0x08 || K[2] === 0x88 || K[2] === 0x48; if (dat) { fl |= f.up ? 1 : 2; if (f.k === 'data' && !f.open) fl |= 0x40; if (f.k === 'nul' && f.pm) fl |= 0x10; if (f.k !== 'data' && f.k !== 'nul') fc = 0x88; } if (f.retry && !f.miss || f.retry && f.k === 'nul') fl |= 8;
  const cli = c && { ...c, gen: Math.min(c.gen, cap.dev.gen), nss: cap.dev.nss, eht: c.eht && cap.dev.gen >= 7 }, ssid = { id: 0, name: 'Network name (SSID)', b: txt(SSID), t: [['SSID', SSID]] };
  const akm = c && (() => { const r = f.r1 && c.r11, a = f.akm; return a === 'sae' ? cli.eht && c.sec !== 'trans' ? r ? 'ftsae25' : 'sae24' : r ? 'ftsae' : 'sae' : a === 'dot1x' ? r ? 'ftx' : pmfOf(c) === 'off' ? 'x' : 'x256' : a === 'owe' ? 'owe' : a === 'psk' ? r ? 'ftpsk' : c.pmf === 'req' ? 'psk256' : 'psk' : null; })(), sec = c && c.sec !== 'open', fix = [];
  const capInfo = u16((sec ? 0x10 : 0) | 1 | (c?.band === '5' ? 0x100 : 0) | (c?.k11 ? 0x1000 : 0)), rm = { id: 70, name: '802.11k', b: [2, 0, 0, 0, 0], t: [['Neighbor report', 'yes']] }, xc = v => ({ id: 127, name: 'Extended capabilities', b: [0, 0, v ? 8 : 0, 0, 0, 0, 0, 0x40], t: [['802.11v BSS transition', v ? 'yes' : 'no']] }), xrsn = { id: 244, name: 'RSN extension', b: [0x20], t: [['SAE hash-to-element (H2E)', 'yes']] };
  if (f.k === 'beacon' || f.k === 'pres') {
    fix.push(...u32(Math.round(f.t * 1e6)), 0, 0, 0, 0, ...u16(c.bi), ...capInfo); T.push(['Fixed fields', [['Beacon interval', `${c.bi} TU (${(c.bi * 1.024).toFixed(1)} ms)`]]]); I.push(ssid, ...rates(c)); if (c.band === '2.4') I.push({ id: 3, name: 'Channel', b: [c.ch], t: [['Channel', String(c.ch)]] });
    if (f.k === 'beacon') I.push({ id: 5, name: 'TIM', b: [(f.bk || 0) % c.dtim, c.dtim, 0, 0], t: [['DTIM period', String(c.dtim)]] }); const mm = E.legal({ net: { cc: c.cc } }, c.band); if (mm.length) I.push({ id: 7, name: 'Country', b: [...txt(c.cc + ' '), mm[0], mm.findIndex((v, i) => i && v - mm[i - 1] !== (c.band === '2.4' ? 1 : 4)) + 1 || mm.length, Math.max(1, Math.min(30, c.eirp))], t: [['Country', c.cc]] });
    if (f.load) I.push({ id: 11, name: 'BSS load', b: [...u16(f.load[0]), f.load[1], 0, 0], t: [['Clients on this radio', String(f.load[0])], ['Channel busy', `${Math.round(f.load[1] / 2.55)}%`]] }); if (f.csa) I.push({ id: 37, name: 'Channel switch announcement (CSA)', b: [1, ...f.csa], t: [['New channel', String(f.csa[0])], ['After', `${f.csa[1]} beacons`]] });
    if (sec) I.push(rsn(c)); if (c.k11) I.push(rm); if (c.r11) I.push(mde(c)); I.push(...caps(c, true).filter(q => q.id !== 255), xc(c.v11)); if (c.rnr) I.push(rnrIe(c)); if (/^(sae|trans)$/.test(c.sec) && c.h2e !== 'hnp') I.push(xrsn); I.push(...caps(c, true).filter(q => q.id === 255)); if (c.mlo) I.push(mle(c, f)); I.push({ id: 221, name: 'WMM', b: [0, 0x50, 0xf2, 2, 1, 1, 0x80, 0, 3, 0xa4, 0, 0, 0x27, 0xa4, 0, 0, 0x42, 0x43, 0x5e, 0, 0x62, 0x32, 0x2f, 0], t: [] });
    if (c.wantRnr) T.push(['RNR is not in this frame', [['Effect', 'clients do not hear about the 6 GHz radio of this AP']]]);
  } else if (f.k === 'fils') { fix.push(4, 34, ...u16(txt(SSID).length - 1), ...u32(Math.round(f.t * 1e6)), 0, 0, 0, 0, ...u16(c.bi), ...txt(SSID)); T.push(['FILS Discovery', [['SSID', SSID], ['Beacon interval', `${c.bi} TU`]]]); }
  else if (f.k === 'preq') { I.push(ssid, ...rates({ band: f.band, min: f.band === '2.4' ? 1 : 6 }), ...caps({ band: f.band, gen: f.band === '2.4' && cap.dev.gen === 5 ? 4 : cap.dev.gen, nss: cap.dev.nss, width: f.band === '2.4' ? 20 : 80, ch: f.ch })); }
  else if (f.k === 'auth') { fix.push(0, 0, f.step, 0, 0, 0); T.push(['Authentication', [['Method', 'Open System'], ['Step', `${f.step} of 2`], ['Status', 'successful']]]); }
  else if (f.k === 'sae') { const com = f.step < 3; fix.push(3, 0, com ? 1 : 2, 0, ...u16(com && f.h2e ? 126 : 0), ...(com ? [19, 0, ...rnd('sc' + f.t, 32), ...rnd('el' + f.t, 64)] : [1, 0, ...rnd('cf' + f.t, 32)])); T.push(['Authentication', [['Method', 'SAE (WPA3)'], ['Step', com ? 'commit' : 'confirm'], ...(com ? [['Status', f.h2e ? '126, hash-to-element' : '0, hunting-and-pecking'], ['Group', '19 (256-bit curve)']] : [['Status', 'successful']])]]); }
  else if (f.k === 'fta') { fix.push(2, 0, f.step, 0, 0, 0); T.push(['Authentication', [['Method', 'Fast BSS Transition (802.11r)'], ['Step', `${f.step} of 2`], ['Status', 'successful']]]); I.push(rsn(c, akm, 'r0' + f.g), mde(c), fte(f, c, f.step)); }
  else if (f.k === 'deauth') { fix.push(...u16(f.reason)); T.push(['Deauthentication', [['Reason', `${f.reason}: client is leaving`]]]); }
  else if (f.k === 'areq' || f.k === 'rreq') { fix.push(...capInfo, 10, 0, ...(f.k === 'rreq' ? (mac(cap.snaps.find(q => q.c.ap === cap.ev[f.g]?.from?.ap && q.c.band === cap.ev[f.g]?.from?.band)?.c.bssid || ap)) : [])); I.push(ssid, ...rates(cli)); if (sec) I.push(rsn(cli, akm, f.fte ? 'r1' + f.g : f.pmkid ? 'pk' + f.g : null)); if (c.k11) I.push(rm); if (f.r1 && c.r11) { I.push(mde(c)); if (f.fte) I.push(fte(f, c, 3)); } I.push(...caps(cli).filter(q => q.id !== 255), xc(true)); if (f.sae && c.h2e !== 'hnp') I.push(xrsn); I.push(...caps(cli).filter(q => q.id === 255)); if (f.owe) I.push(ext(32, 'Public key (OWE)', [19, 0, ...rnd('dhs' + f.g, 32)], [['Group', '19']])); if (f.mlo) I.push(mle(c, f)); }
  else if (f.k === 'ares' || f.k === 'rres') { fix.push(...capInfo, 0, 0, 1, 0xc0); T.push(['Answer', [['Status', '0, successful'], ['Association ID', '1']]]); I.push(...rates(c)); if (f.fte) I.push(rsn(c, akm, 'r1' + f.g)); if (c.k11) I.push(rm); if (f.r1 && c.r11) { I.push(mde(c)); if (f.fte) I.push(fte(f, c, 4)); } I.push(...caps(c, true).filter(q => q.id !== 255), xc(c.v11), ...caps(c, true).filter(q => q.id === 255)); if (f.owe) I.push(ext(32, 'Public key (OWE)', [19, 0, ...rnd('dha' + f.g, 32)], [['Group', '19']])); if (f.mlo) I.push(mle(c, f)); }
  else if (f.k === 'nreq') { fix.push(5, 4, f.tok); } else if (f.k === 'nres') { fix.push(5, 5, f.tok); I.push(...f.list.map(nbr)); }
  else if (f.k === 'breq') { fix.push(10, 7, f.tok, 1, 0, 0, 255); T.push(['Request', [['Wish', 'please go to the AP in this list']]]); I.push(...f.list.map(nbr)); } else if (f.k === 'bres') { fix.push(10, 8, f.tok, 0, 0, ...mac(f.target)); T.push(['Answer', [['Status', '0, accepted'], ['Goes to', f.target]]]); }
  else if (f.k === 'eap' || f.k === 'key') {
    fix.push(0xaa, 0xaa, 3, 0, 0, 0, 0x88, 0x8e); if (f.k === 'eap') { const p = f.code === 3 ? [] : f.type === 1 ? [1, ...(f.up ? txt('anonymous') : [])] : f.start ? [25, 0x20] : [25, 0, ...(/certificate|Hello|key|tunnel|Finished/.test(f.info) && !/received|ready/.test(f.info) ? [23, 3, 3, 0, 60, ...rnd('tls' + f.t, 60)] : [])], n = 4 + p.length; fix.push(2, 0, ...be(n, 2), f.code, f.id, ...be(n, 2), ...p); T.push(['EAP', [['Kind', ['', 'Request', 'Response', 'Success'][f.code]], ['Number', String(f.id)], ...(f.type ? [['Method', f.type === 1 ? 'Identity' : 'PEAP']] : [])]]); }
    else { const g = f.msg, v = /^(sae|ftsae|sae24|ftsae25|owe)$/.test(akm) ? 0 : /^(ft|x256|psk256)/.test(akm) ? 3 : 2, inf = [0x0088, 0x0108, 0x13c8, 0x0308][g - 1] | v, el = q => { const w = q.b; return [q.id, w.length, ...w]; }, D = g === 1 ? [0xdd, 20, ...oui(4), ...rnd('pk' + f.g, 16)] : g === 2 ? el(rsn(cli, akm, akm.startsWith('ft') ? 'r1' + f.g : null)) : g === 3 ? rnd('gtk' + f.g, 88) : [], n = 95 + D.length; fix.push(2, 3, ...be(n, 2), 2, ...be(inf, 2), ...be(g % 2 ? 16 : 0, 2), ...be(g < 3 ? 1 : 2, 8), ...(g === 4 ? Array(32).fill(0) : rnd((g === 2 ? 'snk' : 'ank') + f.g, 32)), ...Array(32).fill(0), ...(g === 1 ? Array(16).fill(0) : rnd('km' + f.t, 16)), ...be(D.length, 2), ...D); T.push(['EAPOL-Key', [['Message', `${g} of 4`], ['Random number', g === 4 ? 'none' : g === 2 ? 'SNonce (client)' : 'ANonce (AP)'], ['Proof (MIC)', g > 1 ? 'yes' : 'no'], ...(g === 3 ? [['Group key (GTK)', 'yes, encrypted']] : []), ['Key method', AKM[akm]?.[1] || '']]]); }
  } else if (f.k === 'data') { const pn = f.i + 1; if (!f.open) fix.push(pn & 255, pn >> 8 & 255, 0, 0x20, pn >> 16 & 255, 0, 0, 0); else fix.push(0xaa, 0xaa, 3, 0, 0, 0, 0x88, 0xb5); fix.push(...rnd('d' + f.i, 48)); T.push(['Data', [['Length', `${f.len} bytes`], ['Priority', { VO: 'voice (AC_VO)', VI: 'video (AC_VI)', BE: 'best effort (AC_BE)' }[f.ac] || f.ac], ['Data rate', `${f.rate} Mbps, MCS ${f.mcs}, ${f.nss} stream(s), ${f.w} MHz`], ['Encrypted', f.open ? 'no' : 'yes']]]); }
  else if (f.k === 'nul') T.push(['Null Function', [['Power save', f.pm ? 'on: AP keeps the data for a moment' : 'off: client is awake']]]);
  const tid = fc === 0x88 ? [{ VO: 6, VI: 5 }[f.ac] || (f.k === 'data' ? 0 : 6), 0] : [], sq = (f.i ?? 0) << 4 & 0xffff, a = dat ? f.up ? [ap, sta, ap] : [sta, ap, ap] : [da, sa, bs], H = [fc, fl, 0x30, 0, ...a.flatMap(mac), ...u16(sq), ...tid];
  if (I.length) for (const q of I) body.push(q.id, q.b.length + (q.x != null ? 1 : 0), ...(q.x != null ? [q.x] : []), ...q.b); for (const q of I) if (q.t.length) T.push([q.name, q.t]);
  const b = [...H, ...fix, ...body], pmf = c && /^(help)$/.test(K[1]) && pmfOf(c) !== 'off';
  T.unshift(['Frame', [['Kind', K[0]], ['From', dat ? f.up ? sta : ap : sa], ['To', dat ? f.up ? ap : sta : da], ...(c ? [['BSSID', `${ap} (${c.ap}, ${c.band} GHz)`]] : []), ['Channel', `${f.ch} (${freqOf(c?.band || f.band, f.ch)} MHz)`], ['Signal', f.rssi == null ? 'not measured' : `${f.rssi} dBm${f.up ? ' at the AP' : ' at the client'}`], ['Sent again (retry)', f.retry ? 'yes' : 'no'], ...(f.miss ? [['Received', 'no, there was no ack']] : []), ...(pmf ? [['Note', 'in a real capture this content is encrypted, because PMF is on']] : [])]]);
  return { b, len: f.k === 'data' ? H.length + 16 + f.len : b.length, T };
}
/** Radiotap-kop: tijd, snelheid, kanaal, signaal en ruis. */
function tap(cap, f) { const band = f.band || cap.snaps[f.r].c.band, q = freqOf(band, f.ch), low = f.k !== 'data', rate = low ? Math.max(band === '2.4' ? 1 : 6, f.r >= 0 ? cap.snaps[f.r].c.min : 0) * 2 : f.rate <= 54 ? Math.max(2, Math.round(f.rate * 2)) : 0, us = Math.round(f.t * 1e6); return [0, 0, 24, 0, ...u32(rate ? 0x6f : 0x6b), ...u32(us % 2 ** 32), ...u32(Math.floor(us / 2 ** 32)), 0, rate, ...u16(q), ...u16(band === '2.4' ? 0x00a0 : band === '5' ? 0x0140 : 0x0040), (f.rssi ?? -100) & 255, -95 & 255]; }
/** Schrijft frames als .pcap (radiotap), te openen in Wireshark. */
function toPcap(cap, L = cap.L) {
  const parts = [], head = [...u32(0xa1b2c3d4), 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(65535), ...u32(127)]; parts.push(Uint8Array.from(head)); const base = Math.floor(cap.started / 1000);
  for (const f of L) { const q = build(cap, f), r = tap(cap, f), t = f.t - Math.min(cap.t0, L[0].t), s = Math.floor(t), us = Math.min(999999, Math.floor((t - s) * 1e6)), n = r.length + q.b.length; parts.push(Uint8Array.from([...u32(base + s), ...u32(us), ...u32(n), ...u32(r.length + Math.max(q.len, q.b.length)), ...r, ...q.b])); }
  const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
/** Filteren: groepen, AP, alleen opnieuw gezonden, een gebeurtenis, een tijdvak en losse woorden. */
function filter(cap, q) {
  const W = (q.text || '').toLowerCase().split(/\s+/).filter(Boolean), g = q.groups?.size ? q.groups : null, ok = f => { if (g && !g.has(KINDS[f.k][1])) return false; const c = f.r >= 0 ? cap.snaps[f.r].c : null; if (q.kind && f.k !== q.kind) return false; if (q.ap && c?.ap !== q.ap) return false; if (q.ch && (c?.band || f.band) + '/' + f.ch !== q.ch) return false; if (q.retry && !f.retry && !f.miss) return false; if (q.ev != null && f.g !== q.ev) return false; if (q.from != null && (f.t < q.from || f.t > q.to)) return false;
    if (!W.length) return true; const s = `${KINDS[f.k][0]} ${f.info} ${q.tr ? q.tr(f.info) : ''} ${c?.ap || ''} ${c?.bssid || ''} ${c?.band || f.band} ghz ch ${f.ch} ${f.rssi ?? ''} ${f.retry ? 'retry' : ''} ${f.up ? 'client' : 'ap'}`.toLowerCase(); return W.every(w => w[0] === '-' && w.length > 1 && /[a-z]/.test(w[1]) ? !s.includes(w.slice(1)) : s.includes(w)); };
  return cap.L.filter(ok);
}
const api = { Capture, KINDS, GROUPS, MAX, SSID, build, toPcap, filter, bssid, staMac };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamPcap = api;
})(typeof self !== 'undefined' ? self : this, typeof module !== 'undefined' && module.exports ? require('./engine.js') : self.Roam);
