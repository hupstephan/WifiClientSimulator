/* WifiClientSimulator engine: radiomodel, roaming, verkeer en beweging. Geen DOM, dus ook bruikbaar in Node.
   Alle maten in meters, vermogens in dBm, tijden in seconden tenzij de naam op Ms eindigt.
   De aannames achter de getallen staan in docs/MODEL.md. */
(function (root) {
'use strict';
const CC = typeof module !== 'undefined' && module.exports ? require('./country.js') : root.RoamCC;

const BANDS = ['2.4', '5', '6'];
const WALLS = {
  buiten: { name: 'Outer wall',         db: { '2.4': 14, '5': 21, '6': 26 } },
  gips:   { name: 'Inner wall, drywall',   db: { '2.4': 3,  '5': 4,  '6': 5 } },
  steen:  { name: 'Inner wall, brick',  db: { '2.4': 8,  '5': 12, '6': 15 } },
  beton:  { name: 'Concrete or lift',      db: { '2.4': 15, '5': 26, '6': 30 } },
  glas:   { name: 'Plain glass',        db: { '2.4': 3,  '5': 5,  '6': 6 } },
  hr:     { name: 'Low-E coated glass', db: { '2.4': 23, '5': 27, '6': 30 } },
  deur:   { name: 'Door',               db: { '2.4': 3,  '5': 4,  '6': 6 }, pass: true }
};
/** Demping van een muur: eigen waarde van deze muur, anders die van het project, anders de standaard. */
const wallDb = (p, w, band) => w.db?.[band] ?? p.mat?.[w.type]?.[band] ?? WALLS[w.type].db[band];
// Demping per vloer tussen twee verdiepingen
const SLABS = {
  beton: { name: 'Concrete slab', db: { '2.4': 14, '5': 19, '6': 22 } },
  hout:  { name: 'Wooden floor', db: { '2.4': 5, '5': 7, '6': 9 } }
};
const LIFT = { '2.4': 12, '5': 20, '6': 24 }; // extra demping in de liftcabine
const DEVICES = {
  laptop:  { name: 'Laptop',        tx: 15, nss: 2, gen: 6, bands: ['2.4', '5', '6'], trigger: -70, diff: 8,  ft: true },
  mac:     { name: 'MacBook',      tx: 15, nss: 2, gen: 6, bands: ['2.4', '5', '6'], trigger: -75, diff: 12, ft: true },
  phone:   { name: 'Smartphone',   tx: 13, nss: 2, gen: 6, bands: ['2.4', '5', '6'], trigger: -70, diff: 8,  ft: true },
  tablet:  { name: 'Tablet',        tx: 14, nss: 2, gen: 6, bands: ['2.4', '5', '6'], trigger: -70, diff: 8,  ft: true },
  w7:      { old: '7', name: 'Laptop, Wi-Fi 7',        tx: 15, nss: 2, gen: 7, bands: ['2.4', '5', '6'], trigger: -70, diff: 8,  ft: true },
  ac:      { old: '5', name: 'Laptop, Wi-Fi 5',        tx: 15, nss: 2, gen: 5, bands: ['2.4', '5'],      trigger: -70, diff: 8,  ft: true },
  sticky:  { name: 'Sticky client',       tx: 13, nss: 2, gen: 6, bands: ['2.4', '5'],      trigger: -80, diff: 12, ft: true },
  legacy:  { name: 'Old, without 802.11r',    tx: 14, nss: 1, gen: 5, bands: ['2.4', '5'],      trigger: -72, diff: 8,  ft: false }
};
// up/down in Mbps; duty = deel van de tijd actief; agg = pakketten per zendbeurt
const ACTS = {
  teams: { name: 'Teams meeting', up: 1.5,  down: 2.5,  size: 1100, agg: 3,  ac: 'VI', duty: 1, call: true },
  voip:  { name: 'Phone call',       up: 0.08, down: 0.08, size: 200,  agg: 1,  ac: 'VO', duty: 1, call: true },
  mail:  { name: 'Email',            up: 2,    down: 6,    size: 1400, agg: 16, ac: 'BE', duty: 0.1 },
  web:   { name: 'Web browsing',        up: 0.5,  down: 15,   size: 1400, agg: 16, ac: 'BE', duty: 0.2 },
  stream: { name: 'Video streaming',  up: 0.1,  down: 8,    size: 1500, agg: 32, ac: 'VI', duty: 0.7 },
  file:  { name: 'Download a large file', up: 1, down: 80, size: 1500, agg: 32, ac: 'BE', duty: 1 },
  idle:  { name: 'Nothing, standby', up: 0.01, down: 0.01, size: 300, agg: 1,  ac: 'BE', duty: 1 }
};
ACTS.bg = { name: 'Background data (notifications, sync)', up: 0.5, down: 2, size: 1200, agg: 8, ac: 'BE', duty: 0.08 };
ACTS.bg.goal = ACTS.idle.goal = -75; // achtergronddata heeft minder signaal nodig
/** Roamgedrag: eigen waarde van dit apparaat, anders die van de soort in het project, anders de standaard. */
/** Wi-Fi-versie van een apparaat. 6 en 6E delen de techniek, maar alleen 6E kan op 6 GHz. */
const WIFI = { 4: { gen: 4, bands: ['2.4', '5'] }, 5: { gen: 5, bands: ['2.4', '5'] }, 6: { gen: 6, bands: ['2.4', '5'] }, '6e': { gen: 6, bands: ['2.4', '5', '6'] }, 7: { gen: 7, bands: ['2.4', '5', '6'] } };
const DEVS = {}; for (const d in DEVICES) for (const w in WIFI) DEVS[d + w] = { ...DEVICES[d], ...WIFI[w] };
const devOf = u => u.wifi && DEVS[u.device + u.wifi] || DEVICES[u.device];
const wifiOf = u => { const d = devOf(u); return d.gen === 6 && d.bands.includes('6') ? '6e' : String(d.gen); };
const roamRule = (p, u) => { const d = DEVICES[u.device], q = p.dev?.[u.device]; return { trigger: u.trigger ?? q?.trigger ?? d.trigger, diff: u.diff ?? q?.diff ?? d.diff }; };
/** Antenneverschil per soort apparaat in dB: een laptop is de maat, tablets en telefoons horen en zenden zwakker. */
const ANT = { l: 0, t: -2, s: -7 }, antKind = d => d === 'tablet' ? 't' : /^(phone|sticky|legacy)$/.test(d) ? 's' : 'l';
const antOf = (p, u) => { const k = antKind(u.device); return p.ant?.[k] ?? ANT[k]; };
/** Verschil van het soort apparaat waarvoor kaart, dekking en automatisch plaatsen rekenen. */
const seeOf = p => { const k = p.ant?.see || 'l'; return p.ant?.[k] ?? ANT[k]; };
const seen = (p, r, x, y, f) => link(p, r, x, y, f).rssi + seeOf(p);
const BEACON_LOSS = 5; // zoveel seconden zonder leesbare beacons voordat een client de verbinding opgeeft
const HOLD = -88; // boven een gemiddelde van -85 valt een client nooit weg; de marge van 3 dB vangt het schommelen van het signaal op
const lostAt = r => Math.min(HOLD, MIN_SIGNAL[r.min]);
const LAST_RESORT = 10; // zoveel dB onder de drempel neemt een client ook een AP dat zelf niet boven de drempel zit
const DELAY_WEIGHT = { VO: 0.1, VI: 0.5, BE: 1 }; // CableLabs 2024, druk kanaal: spraak houdt bijna geen extra vertraging over, video ongeveer de helft
// Per MCS: [bits per subcarrier inclusief codering, benodigde SNR in dB]
const MCS = [[0.5,2],[1,5],[1.5,9],[2,11],[3,15],[4,18],[4.5,20],[5,25],[6,29],[20/3,31],[7.5,34],[25/3,37],[9,40],[10,43]];
const TONES = { he: { 20: 234, 40: 468, 80: 980, 160: 1960, 320: 3920 }, ac: { 20: 52, 40: 108, 80: 234, 160: 468, 320: 468 } }; // data-subcarriers
const MAX_MCS = { 4: 7, 5: 9, 6: 11, 7: 13 };
const GIS = ['0.4', '0.8', '1.6', '3.2'];
/** Welk guard interval een client echt gebruikt: 0,4 bestaat alleen voor Wi-Fi 4/5, 1,6 en 3,2 alleen vanaf Wi-Fi 6. */
const giFor = (gen, gi) => gen >= 6 ? Math.max(0.8, +gi) : Math.min(0.8, +gi);
// Vaste tijd per zendbeurt in µs: wachten (AIFS + gemiddelde backoff), daarna preamble, SIFS en block ack
// WMM (EDCA): SIFS 16 + AIFSN x 9 + halve CWmin x 9. AIFSN 2/2/3 en CWmin 3/7/15; het AP zelf mag bij spraak en video één slot eerder, dit is het gemiddelde. Zonder WMM wacht alles even lang (DCF: 34 + 67).
const WAIT = { VO: 43, VI: 61, BE: 110 }, DCF = 102, FRAME = 92, TXOP = { VO: 1504, VI: 3008, BE: 4000 };
const BREAK = 10; // tot hier vrije ruimte (20 dB per factor 10), daarna de ingestelde exponent: de opbouw van het IEEE TGax-model voor kantoren
const spread = (d, n) => 20 * Math.log10(Math.min(d, BREAK)) + 10 * n * Math.log10(Math.max(d, BREAK) / BREAK);
const RU_USERS = { 20: 4, 40: 6, 80: 8, 160: 8, 320: 8 };
const RT_CAP = { VO: 0.1, VI: 0.3 }; // spraak en video verlagen hun kwaliteit voordat ze meer zendtijd nemen
const MIN_SIGNAL = { 1: -90, 2: -89, 5.5: -88, 6: -86, 9: -85, 11: -85, 12: -83, 18: -81, 24: -78, 36: -74, 48: -70, 54: -68 }; // zwakste signaal bij de laagste toegestane snelheid
const FEATURES = { gi: '0.8', ofdma: true, mu: true, color: false, ssid: 2, min: 12, max: 100, steer: false, lb: false, probe: 0, r11: true, k11: true, v11: true, rnr: true, inband: 'fils', mbssid: true, twt: true, csa: true, bi: 100, dtim: 1, mlo: true, mlob: '56', qam: true, punct: true }; // r11, k11, v11: kan dit AP 802.11r, k en v?
/** Wat een generatie kan. w = breedste kanaal per band (MHz), nss = meeste streams. Wi-Fi 5 bestaat alleen op 5 GHz; op 2,4 GHz werkt zo'n AP als Wi-Fi 4. */
const GENS = { 4: { std: '802.11n', w: { '2.4': 40, '5': 40 }, nss: 4 }, 5: { std: '802.11ac', w: { '2.4': 40, '5': 160 }, nss: 8 }, 6: { std: '802.11ax', w: { '2.4': 40, '5': 160, '6': 160 }, nss: 8 }, 7: { std: '802.11be', w: { '2.4': 40, '5': 160, '6': 320 }, nss: 8 } };
const phyGen = (gen, band) => gen === 5 && band === '2.4' ? 4 : gen;
const maxWidth = (gen, band) => GENS[gen]?.w[band] || 320, maxNss = (gen, band) => phyGen(gen, band) === 4 ? 4 : 8;
/** Heeft dit AP een 6 GHz-radio? Bij Wi-Fi 6 alleen als het een 6E-model is. */
const has6 = a => a.gen >= 7 || a.gen === 6 && (!!a.e || a.radios.some(r => r.band === '6' && r.on));
/** Past de radio's aan op wat de generatie kan. */
function fitGen(a) { const six = has6(a); for (const r of a.radios) { if (r.band === '6' && !six) r.on = false; r.width = Math.min(r.width, maxWidth(a.gen, r.band)); r.nss = Math.min(r.nss, maxNss(a.gen, r.band)); } return a; }
/** Laagste snelheid die op deze band bestaat: 1, 2, 5,5 en 11 Mbps zijn er alleen op 2,4 GHz. */
const rateFor = (band, v) => band === '2.4' ? v : v < 6 ? 6 : v === 11 ? 12 : v;
const CHANNELS = {
  '2.4': [1,2,3,4,5,6,7,8,9,10,11,12,13],
  '5': [36,40,44,48,52,56,60,64,100,104,108,112,116,120,124,128,132,136,140,144,149,153,157,161,165],
  '6': Array.from({ length: 59 }, (_, i) => 1 + 4 * i)
};
const WIDTHS = { '2.4': [20, 40], '5': [20, 40, 80, 160], '6': [20, 40, 80, 160, 320] };
const PSC = Array.from({ length: 15 }, (_, i) => 5 + 16 * i); // kanalen op 6 GHz waar apparaten zelf naar AP's zoeken
/** Deelbanden: naam, eerste en laatste kanaal. */
const UNII = { '5': [['U-NII-1', 36, 48], ['U-NII-2', 52, 64], ['U-NII-2 Extended', 100, 144], ['U-NII-3', 149, 165]], '6': [['U-NII-5', 1, 93], ['U-NII-6', 97, 113], ['U-NII-7', 117, 185], ['U-NII-8', 189, 233]] };
/** Regels van het land van dit project: per band een Map van kanaal naar { max (dBm EIRP), psd, dfs }. */
const RULES = {}, ccOf = p => Object.hasOwn(CC, p?.net?.cc) ? p.net.cc : 'NL';
function rules(cc) {
  if (RULES[cc]) return RULES[cc]; const [a, b, c] = CC[cc].split(';'), m = /^([EFJ]?)(\d+):(\d+)$/.exec(a), out = { dfs: m[1], '2.4': new Map(), '5': new Map(), '6': new Map() };
  for (const ch of CHANNELS['2.4']) if (ch <= +m[2]) out['2.4'].set(ch, { max: +m[3] });
  for (const [band, s] of [['5', b], ['6', c]]) for (const q of s.split(',')) if (q) { const [, lo, hi, psd, max, d] = /^(\d+)-(\d+):(p?)(\d+)(d?)$/.exec(q); for (const ch of CHANNELS[band]) if (ch >= +lo && ch <= +hi) out[band].set(ch, { max: psd ? 30 : +max, psd: psd ? +max : null, dfs: !!d }); }
  return RULES[cc] = out;
}
/** Kanalen die in dit land mogen. good: zonder de kanalen waar maar 14 dBm mag, zoals U-NII-3 in Europa. */
const legal = (p, band, good) => { const M = rules(ccOf(p))[band]; return CHANNELS[band].filter(c => M.has(c) && (!good || M.get(c).max > 14)); };
/** De 20 MHz-delen van een breed kanaal. */
const partsOf = (band, ch, width) => { if (band === '2.4') return [ch]; const [lo, hi] = spectrum(band, ch, width); return Array.from({ length: Math.round((hi - lo) / 20) }, (_, i) => (lo + 10 + 20 * i - (band === '6' ? 5950 : 5000)) / 5); };
/** Mag dit kanaal hier, met welk vermogen, en geldt er radarcontrole? */
function permit(p, band, ch, width = 20) { const M = rules(ccOf(p))[band], q = partsOf(band, ch, width).map(c => M.get(c)); if (q.some(v => !v)) return { ok: false, max: 0, dfs: false }; return { ok: true, max: Math.min(...q.map(v => v.psd != null ? Math.min(v.max, Math.floor(v.psd + 10 * Math.log10(width))) : v.max)), dfs: q.some(v => v.dfs) }; }
/** Hoe lang een AP naar radar luistert voordat het mag zenden: 1 minuut, op de weerradarkanalen in Europa 10 minuten. */
const cacOf = (p, ch, width) => !permit(p, '5', ch, width).dfs ? 0 : rules(ccOf(p)).dfs === 'E' && partsOf('5', ch, width).some(c => c >= 120 && c <= 128) ? 600 : 60;
const RADAR = { rare: 3600, often: 300 }, NOP = 1800; // gemiddeld aantal seconden tussen radarmeldingen per AP (aanname); een kanaal met radar blijft 30 minuten verboden

/** Beveiliging. WPA3 en Enhanced Open: elk apparaat vanaf Wi-Fi 6, en Wi-Fi 5 behalve het oude apparaat (aanname). */
const SECS = ['open', 'owe', 'psk', 'trans', 'sae', 'dot1x'], wpa3 = u => { const d = devOf(u); return d.gen >= 6 || d.gen === 5 && u.device !== 'legacy'; };
/** Kan dit apparaat met deze beveiliging verbinden? */
const canJoin = (net, u) => net.sec === 'owe' ? wpa3(u) : net.sec === 'sae' ? wpa3(u) && (net.h2e !== 'h2e' || devOf(u).gen >= 6) : /^(psk|dot1x)$/.test(net.sec) && net.pmf === 'req' ? wpa3(u) : true;
/** Waarom 6 GHz met deze beveiliging niet kan, of null: WPA3 of Enhanced Open, PMF en (bij SAE) H2E zijn daar verplicht. */
const no6 = net => /^(open|psk)$/.test(net.sec) ? 'sec' : net.sec === 'dot1x' && net.pmf === 'off' ? 'pmf' : /^(sae|trans)$/.test(net.sec) && net.h2e === 'hnp' ? 'h2e' : null;
/** Wi-Fi 7 (EHT) en MLO werken alleen met WPA3 of Enhanced Open zonder overgangsmodus, met PMF, GCMP-256 en beacon protection. Anders valt een Wi-Fi 7-client terug op Wi-Fi 6. */
const eht = net => /^(owe|sae|dot1x)$/.test(net.sec) && !(net.sec === 'dot1x' && net.pmf === 'off') && net.gcmp !== false;
/** Wat een Wi-Fi 7-apparaat van MLO kan. Laptops en telefoons van nu: eMLSR, dus luisteren op twee banden en zenden op één tegelijk. */
const SECOND = 0.4; // rendement van de tweede band bij eMLSR (omschakelen, om de beurt): geijkt op de praktijktest van de WBA, 2026
const MLOS = ['off', 'emlsr', 'str'], mloOf = u => devOf(u).gen < 7 ? 'off' : MLOS.includes(u.mlo) ? u.mlo : 'emlsr';
/** Breedste kanaal van een apparaat: eigen waarde, anders 320 MHz voor Wi-Fi 7-laptops en 160 voor de rest. */
const wideOf = u => { const g = devOf(u).gen, top = g >= 7 ? 320 : g < 5 ? 40 : 160; return Math.min(top, u.mw || (g >= 7 && !/^(laptop|w7)$/.test(u.device) ? 160 : top)); };
const nssOf = u => u.ss || devOf(u).nss;
/** Kan dit apparaat op 6 GHz zelf naar AP's zoeken? Apple-apparaten gebruiken alleen wat 5 GHz of 802.11k vertelt (Arista). */
const inBand = u => u.device !== 'mac';
/** Zendtijd van beacons en andere aankondigingen, als deel van 1. */
function beaconAir(r) {
  const six = r.band === '6', one = six && r.mbssid && r.gen >= 6, t = one ? 20 + (2400 + 400 * (r.ssid - 1)) / r.min : r.ssid * (20 + 2400 / r.min); let us = (2.2 + 9.8 * 100 / r.bi) * t;
  if (six && r.inband !== 'off' && !r.sibs?.length) us += 40 * (one ? 1 : r.ssid) * (20 + (r.inband === 'fils' ? 800 : 2400) / r.min); return us * 1e-6;
}
const OBSS = -72;       // drempel met BSS coloring en spatial reuse (dBm)
const CCA = -82;        // vanaf hier wacht een radio op een andere (dBm)

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());
const mw = d => Math.pow(10, d / 10), dbm = m => 10 * Math.log10(m);

function spectrum(band, ch, width) {
  if (band === '2.4') { const c = 2407 + 5 * ch; return width === 40 ? ch >= 9 ? [c - 30, c + 10] : [c - 10, c + 30] : [c - 10, c + 10]; } // 40 MHz: tweede kanaal erboven, vanaf kanaal 9 eronder
  const start = band === '6' ? 1 : ch >= 149 ? 149 : ch >= 100 ? 100 : 36;
  const n = width / 20, first = start + 4 * Math.floor((ch - start) / 4 / n) * n;
  const lo = (band === '6' ? 5950 : 5000) + 5 * first - 10;
  return [lo, lo + width];
}
const overlaps = (a, b) => a.band === b.band && a.lo < b.hi && b.lo < a.hi;

/** Profiel van een AP. Een AP zonder profiel (pf) heeft eigen instellingen. */
const profOf = (p, a) => p.profs?.find(q => q.id === a?.pf) || p.prof || p.profs?.find(q => q.id === p.cur) || null;
const ROAMF = { ft: 'r11', k: 'k11', v: 'v11' };
/** Staat 802.11r (ft), k of v aan op dit AP? Met een profiel bepaalt dat profiel het, anders het netwerk en wat het AP kan. */
const roamOf = (p, a, k) => (a.feat?.[ROAMF[k]] ?? true) && (a.pf ? true : !!p.net[k]);
function setRoam(p, k, on) { p.net[k] = on; for (const a of p.aps) if (a.pf) a.feat = { ...FEATURES, ...a.feat, [ROAMF[k]]: on }; }
function radiosOf(p) {
  const out = [];
  for (const ap of p.aps) for (const r of ap.radios) if (r.on && rules(ccOf(p))[r.band].size) { // een band die hier niet mag, zet een AP zelf uit
    const width = Math.min(r.width, maxWidth(ap.gen, r.band)), [lo, hi] = spectrum(r.band, r.ch, width), slot = r.slot || r.band;
    out.push({ ...FEATURES, ...ap.feat, r11: roamOf(p, ap, 'ft'), k11: roamOf(p, ap, 'k'), v11: roamOf(p, ap, 'v'), id: ap.id + '/' + slot, slot, ap, min: rateFor(r.band, r.min ?? ap.feat?.min ?? FEATURES.min), band: r.band, ch: r.ch, width, tx: r.tx, gain: r.gain, nss: Math.min(r.nss, maxNss(ap.gen, r.band)), gen: phyGen(ap.gen, r.band), lo, hi, freq: (lo + hi) / 2 });
  }
  for (const r of out) if (r.band === '6') r.sibs = out.filter(o => o.ap === r.ap && o.band !== '6');
  return out;
}

function crosses(ax, ay, bx, by, w) {
  const rx = bx - ax, ry = by - ay, sx = w.x2 - w.x1, sy = w.y2 - w.y1, d = rx * sy - ry * sx;
  if (Math.abs(d) < 1e-9) return false;
  const qx = w.x1 - ax, qy = w.y1 - ay, t = (qx * sy - qy * sx) / d, u = (qx * ry - qy * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** Demping van alle muren tussen twee punten op één verdieping. */
function between(p, f, ax, ay, x, y, band, open) {
  let walls = 0; for (const w of p.walls) if ((w.f || 0) === f && !open?.has(w) && crosses(ax, ay, x, y, w)) walls += wallDb(p, w, band); return walls;
}
/** Verlies (dB) als het signaal via een open deur om de rand heen buigt (ITU-R P.526, scherpe rand). Oneindig als dat niets oplevert ten opzichte van max. */
function around(p, r, x, y, w, max, open, leg = []) { // leg: onthoudt het stuk van het AP naar de deur
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, m = Math.min(.45, .05 / L), ax = r.ap.x, ay = r.ap.y; let best = Infinity;
  for (const t of [m, 1 - m]) {
    const ex = w.x1 + (w.x2 - w.x1) * t, ey = w.y1 + (w.y2 - w.y1) * t, d1 = Math.max(.3, Math.hypot(ex - ax, ey - ay)), d2 = Math.max(.3, Math.hypot(x - ex, y - ey));
    const dot = ((ex - ax) * (x - ex) + (ey - ay) * (y - ey)) / (d1 * d2); if (dot <= 0) continue; const v = Math.acos(Math.min(1, dot)) * Math.sqrt(2 * d1 * d2 / (299.8 / r.freq * (d1 + d2))) - .1, bend = 6.9 + 20 * Math.log10(Math.sqrt(v * v + 1) + v);
    if (bend >= Math.min(max, best)) continue; const f = r.ap.f || 0, a = leg[t === m ? 0 : 1] ??= between(p, f, ax, ay, ex, ey, r.band, open); if (bend + a >= Math.min(max, best)) continue; const all = bend + a + between(p, f, ex, ey, x, y, r.band, open); if (all < Math.min(max, best)) best = all;
  }
  return best;
}
/** Linkbudget van radio naar punt, met alle tussenstappen zodat de UI ze kan tonen. */
/** Hoogte waarop het AP echt hangt. Ligt er nog een verdieping boven, dan kan het niet door dat plafond; op de bovenste (of enige) verdieping is de hoogte vrij, voor hoge hallen. */
const hang = (p, a) => { const H = p.net.H || 3.5, h = a.h || 2.7; return (a.f || 0) >= (p.floors?.length || 1) - 1 ? h : Math.min(h, H - 0.01); };
function link(p, r, x, y, z = r.ap.f || 0, open = null) { // z = verdieping van de ontvanger, met breuk op de trap
  const H = p.net.H || 3.5, af = r.ap.f || 0, uf = Math.floor(z + 1e-6), za = af * H + hang(p, r.ap), zu = z * H + 1.1;
  const d = Math.max(1, Math.hypot(x - r.ap.x, y - r.ap.y, za - zu)), floors = Math.abs(af - uf), slab = floors * SLABS[p.net.slab || 'beton'].db[r.band];
  const fspl1 = 20 * Math.log10(r.freq) - 27.55, dist = spread(d, p.net.n);
  let walls = 0, count = 0, bend = 0;
  // Per verdieping telt alleen het stuk van de lijn dat door die verdieping gaat.
  const lo = Math.min(af, uf), hi = Math.max(af, uf), at = h => Math.max(0, Math.min(1, (h - za) / (zu - za || 1e-9)));
  if (!floors) { // veruit het vaakst: alles op één verdieping, daarom zonder tussenstappen
    const ax = r.ap.x, ay = r.ap.y, rx = x - ax, ry = y - ay, x0 = Math.min(ax, x), x1 = Math.max(ax, x), y0 = Math.min(ay, y), y1 = Math.max(ay, y);
    for (const w of p.walls) {
      const X1 = w.x1, X2 = w.x2; if (X1 < x0 && X2 < x0 || X1 > x1 && X2 > x1) continue; const Y1 = w.y1, Y2 = w.y2; if (Y1 < y0 && Y2 < y0 || Y1 > y1 && Y2 > y1 || (w.f || 0) !== af) continue;
      const X = X2 - X1, Y = Y2 - Y1, D = rx * Y - ry * X; if (Math.abs(D) < 1e-9) continue; const qx = X1 - ax, qy = Y1 - ay, t = (qx * Y - qy * X) / D; if (t < 0 || t > 1) continue; const u = (qx * ry - qy * rx) / D; if (u < 0 || u > 1 || open?.has(w)) continue;
      walls += wallDb(p, w, r.band); count++;
    }
    if (open?.size && walls > 6) for (const w of open) if ((w.f || 0) === af) { const v = around(p, r, x, y, w, walls, open); if (v < walls) { walls = v; bend = 1; } }
  } else for (const w of p.walls) {
    const k = w.f || 0; if (k < lo || k > hi || open?.has(w)) continue; let a = 0, b = 1;
    if (floors) { const s = at(k * H), e = at((k + 1) * H); a = k === af ? 0 : Math.min(s, e); b = k === uf ? 1 : Math.max(s, e); }
    const X = x - r.ap.x, Y = y - r.ap.y; if (crosses(r.ap.x + X * a, r.ap.y + Y * a, r.ap.x + X * b, r.ap.y + Y * b, w)) { walls += wallDb(p, w, r.band); count++; }
  }
  return { d, fspl1, dist, walls, count, bend, slab, floors, rssi: r.tx + r.gain - fspl1 - dist - walls - slab };
}
const noise = width => -174 + 10 * Math.log10(width * 1e6) + 7;

/** Snelheid uit symboolduur, subcarriers en modulatie. Lange reflecties (tau, ns) maken een kort guard interval onbetrouwbaar. */
function phyRate(snr, width, nss, gen, gi = 0.8, tau = 50, top = 13) { // top: hoogste MCS, 11 zonder 4096-QAM
  if (gen < 7) width = Math.min(gen < 5 ? 40 : 160, width); if (gen < 5) nss = Math.min(4, nss); const he = gen >= 6, g = giFor(gen, gi), Tu = he ? 12.8 : 3.2, t = tau / 1000, isi = t > 0 ? Math.min(1, 2 * t / Tu) * Math.exp(-g / t) : 0;
  const eff = -dbm(mw(-snr) + isi), tones = TONES[he ? 'he' : 'ac'][width]; let best = { rate: 0, mcs: -1, nss: 1, gi: g, snr: eff };
  for (let s = 1; s <= nss; s++) {
    const q = eff - 10 * Math.log10(s);
    for (let m = gen === 5 && width === 20 && s !== 3 ? 8 : Math.min(top, MAX_MCS[gen] || 11); m >= 0; m--) if (q >= MCS[m][1]) {
      const rate = tones * MCS[m][0] * s / (Tu + g);
      if (rate > best.rate) best = { rate, mcs: m, nss: s, gi: g, snr: eff };
      break;
    }
  }
  return best;
}
/** Zendtijd van een stroom als deel van 1: [data, overhead]. ofdma = aantal clients dat een zendbeurt kan delen. */
function airtime(mbps, rate, a, group = 1, mu = 1, wmm = true) {
  if (!mbps) return [0, 0];
  const R = Math.max(rate, 6), agg = Math.max(1, Math.min(a.agg, Math.floor((wmm ? TXOP[a.ac] : 4000) * R / (a.size * 8)))), bits = a.size * 8 * agg, n = mbps / bits;
  let data = bits / R, over = (wmm ? WAIT[a.ac] : DCF) + FRAME;
  const shared = (over + 50) / group; // 50 µs extra voor triggerframes en verdeling
  if (group > 1 && shared + data * 1.05 < over + data / mu) { over = shared; data *= 1.05; } else data /= mu;
  return [n * data, n * over];
}
/** Vereenvoudigd E-model (ITU-T G.107): gesprekskwaliteit 1..4,4. */
function mos(oneWayMs, loss) {
  const d = oneWayMs + 40, pl = loss * 100;
  const R = Math.max(0, Math.min(100, 93.2 - 0.024 * d - (d > 177.3 ? 0.11 * (d - 177.3) : 0) - 95 * pl / (pl + 20)));
  return Math.max(1, Math.min(4.5, 1 + 0.035 * R + R * (R - 60) * (100 - R) * 7e-6));
}

/** Duur van de onderbreking bij een roam, uitgesplitst in stappen (ms). */
function roamSteps(net, ft, known = false, old = false) { // old: apparaat zonder WPA3
  if (/^(open|owe)$/.test(net.sec)) ft = false; // known: hier eerder geweest en sleutelcache aan, dan geen 802.1X
  if (ft) return [['FT authentication and reassociation', 30]];
  const s = [['Authentication and reassociation', 15]];
  if (net.sec === 'open') return s; if (net.sec === 'owe') s.push(['OWE key exchange (Enhanced Open)', 10]);
  if (net.sec === 'sae' || net.sec === 'trans' && !old) s.push(['SAE exchange (WPA3)', 45]);
  if (net.sec === 'dot1x' && known) s.push(['Key still known (PMK caching), no 802.1X', 0]); else if (net.sec === 'dot1x') s.push([`802.1X/EAP: 9 round trips to RADIUS (${net.radius} ms)`, 9 * net.radius], ['Process certificate and keys', 60]);
  s.push(['4-way handshake', 20]);
  return s;
}

/* ---------- looproutes ---------- */
class Grid {
  constructor(p, f = 0, ok = null) { // ok: per cel of je er mag lopen
    this.ok = ok;
    this.c = 0.5; this.w = Math.max(1, Math.ceil(p.w / this.c)); this.h = Math.max(1, Math.ceil(p.h / this.c));
    this.solid = p.walls.filter(w => (w.f || 0) === f && !WALLS[w.type].pass);
    const n = this.w * this.h; this.right = new Uint8Array(n); this.down = new Uint8Array(n); this.comp = new Int32Array(n).fill(-1);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x, a = this.xy(i);
      this.right[i] = x + 1 < this.w && (!ok || ok[i] && ok[i + 1]) && this.free(a.x, a.y, a.x + this.c, a.y);
      this.down[i] = y + 1 < this.h && (!ok || ok[i] && ok[i + this.w]) && this.free(a.x, a.y, a.x, a.y + this.c);
    }
    this.cells = []; // per samenhangend gebied de cellen
    for (let i = 0; i < n; i++) if (this.comp[i] < 0) {
      const id = this.cells.length, q = [i]; this.comp[i] = id;
      for (let k = 0; k < q.length; k++) for (const j of this.next(q[k])) if (this.comp[j] < 0) { this.comp[j] = id; q.push(j); }
      this.cells.push(q);
    }
  }
  xy(i) { return { x: (i % this.w + 0.507) * this.c, y: (Math.floor(i / this.w) + 0.507) * this.c }; }
  at(x, y) { return Math.max(0, Math.min(this.h - 1, Math.floor(y / this.c))) * this.w + Math.max(0, Math.min(this.w - 1, Math.floor(x / this.c))); }
  can(x, y) { return !this.ok || !!this.ok[this.at(x, y)]; }
  /** Dichtstbijzijnde plek waar je mag lopen, eventueel in één samenhangend gebied. */
  near(x, y, comp = null, max = Infinity, taken = null) {
    let b = -1, bd = max, s = -1, sd = max; for (let i = 0; i < this.comp.length; i++) if ((!this.ok || this.ok[i]) && !taken?.has(i)) { const q = this.xy(i), d = Math.hypot(q.x - x, q.y - y); if (comp != null ? this.comp[i] !== comp : false) continue; if (d < sd) { sd = d; s = i; } if (d < bd && this.cells[this.comp[i]].length >= 20) { bd = d; b = i; } }
    return b >= 0 ? this.xy(b) : s >= 0 ? this.xy(s) : null;
  }
  clear(a, b, c, d) { if (this.ok) for (let n = Math.ceil(Math.hypot(c - a, d - b) / 0.2), k = 0; k <= n; k++) if (!this.can(a + (c - a) * k / (n || 1), b + (d - b) * k / (n || 1))) return false; return this.free(a, b, c, d); }
  free(a, b, c, d) { for (const w of this.solid) if (crosses(a, b, c, d, w)) return false; return true; }
  next(i) {
    const o = []; if (this.right[i]) o.push(i + 1); if (this.down[i]) o.push(i + this.w);
    if (i % this.w && this.right[i - 1]) o.push(i - 1); if (i >= this.w && this.down[i - this.w]) o.push(i - this.w);
    return o;
  }
  /** Kortste looproute om muren heen, door deuren. null als het doel onbereikbaar is. */
  path(ax, ay, bx, by) {
    if (!this.can(bx, by)) { const q = this.near(bx, by, null, 1.5); if (!q) return null; bx = q.x; by = q.y; } if (!this.can(ax, ay)) { const q = this.near(ax, ay, null, 1.5); if (!q) return null; ax = q.x; ay = q.y; }
    const s = this.at(ax, ay), e = this.at(bx, by);
    if (this.comp[s] !== this.comp[e]) return null;
    const from = new Map([[s, -1]]), q = [s];
    for (let k = 0; k < q.length && !from.has(e); k++) for (const j of this.next(q[k])) if (!from.has(j)) { from.set(j, q[k]); q.push(j); }
    const cells = []; for (let i = e; i >= 0; i = from.get(i)) cells.push(this.xy(i));
    cells.reverse();
    const out = []; let i = 0;
    while (i < cells.length - 1) { // overbodige knikken weghalen
      let j = Math.min(cells.length - 1, i + 40);
      while (j > i + 1 && !this.clear(cells[i].x, cells[i].y, cells[j].x, cells[j].y)) j--;
      out.push(cells[j]); i = j;
    }
    return out.length ? out : [cells[0]];
  }
}

/* ---------- simulatie ---------- */
const FIELDS = ['x', 'y', 'z', 'state', 'radio', 'act', 'rssi', 'snr', 'rate', 'rtt', 'loss', 'mos', 'score', 'util', 'retry', 'web', 'why', 'noise', 'share'];
const AGG = ['rtt', 'loss', 'score', 'rssi', 'snr', 'noise', 'rate', 'share'];
/** Telt een meting mee in gemiddelde, laagste en hoogste. minT en maxT zijn de tijdstippen daarvan. get(k) geeft de waarde, of null als er geen verbinding is. */
function tally(a, get, t = 0) { a ??= { n: 0 }; a.n++; for (const k of AGG) { const v = get(k); if (v == null || Number.isNaN(v)) continue; const q = a[k] ??= { sum: 0, n: 0, min: Infinity, max: -Infinity }; q.sum += v; q.n++; if (v < q.min) { q.min = v; q.minT = t; } if (v > q.max) { q.max = v; q.maxT = t; } } return a; }
const STATES = ['on', 'scan', 'roam', 'off'], ACT_KEYS = Object.keys(ACTS);
const WHY = {
  weg:     ['Connection dropped', 'There was no usable signal in that spot. Put an access point closer, or check the attenuation of the walls.'],
  roam:    ['Interruption while roaming', 'Switching took too long. Turn on 802.11r and check whether the device supports it.'],
  plak:    ['Stuck to a far access point', 'There was a much better access point. 802.11k helps, as does a higher minimum data rate.'],
  druk:    ['Access point too busy', 'The airtime ran out. Spread the people over more access points or radios, or use a wider channel if one is free.'],
  kanaal:  ['Channel shared with other access points', 'Neighbor APs use the same channel and take most of the airtime. Make a new channel plan.'],
  zwak:    ['Weak signal', 'This lowers the data rate. Put an access point closer or raise the EIRP if the client can handle it.'],
  storing: ['Interference from another access point', 'An AP on the same channel raises the noise. Choose other channels or lower the power.'],
  marge:   ['Signal below the design limit', 'It works now, but there is little margin. A closed door, an extra wall or a busy moment can already make the connection falter. Put an access point closer or raise the EIRP.'],
  wan:     ['Slow internet connection', 'The delay is behind the access point, not in the Wi-Fi.'],
  overig:  ['Short dips due to varying signal', 'No fixed cause. Look at the timeline to see when it happens.']
};
const WHY_KEYS = Object.keys(WHY);
/** Ligt een punt in het gebied? Zonder getekend gebied hoort de hele verdieping erbij; uitgesloten stukken nooit. */
const inPoly = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i].y > y) !== (q[j].y > y) && x < (q[j].x - q[i].x) * (y - q[i].y) / (q[j].y - q[i].y) + q[i].x) c = !c; return c; };
const hasArea = (p, f) => !!p.areas?.some(a => (a.f || 0) === f && a.kind === 'in');
/** Het gebied waarin een punt ligt. Overlappen er meer, dan geldt het laatst getekende. */
function areaAt(p, f, x, y) { const A = p.areas || []; for (let i = A.length - 1; i >= 0; i--) if (A[i].kind === 'in' && (A[i].f || 0) === f && inPoly(A[i].pts, x, y)) return A[i]; return null; }
/** Eisen waaraan een apparaat moet voldoen: [groen tot, rood vanaf]. null is geen eis. Bij rssi, snr en rate is hoger beter. */
const REQ = { rssi: ['Signal', 'dBm', 1, -95, -30], snr: ['SNR', 'dB', 1, 0, 60], rate: ['Data rate', 'Mbps', 1, 0, 5000], lat: ['Response time', 'ms', -1, 0, 5000], loss: ['Packet loss', '%', -1, 0, 100] };
const AREA_REQ = () => ({ rssi: [-67, -75], snr: [20, 10], rate: [null, null], lat: [150, 500], loss: [1, 5] });
const BASE_REQ = () => ({ rssi: [null, null], snr: [null, null], rate: [null, null], lat: [150, 500], loss: [1, 5] });
const reqOf = (p, a) => a?.req || p.req || BASE_REQ();
/** Toetst meetwaarden (loss van 0 tot 1) aan de eisen: { lvl: 0 groen, 1 oranje, 2 rood; fails: welke eisen niet gehaald } */
function judge(req, m) {
  if (m.rtt == null || Number.isNaN(m.rtt)) return { lvl: 2, fails: ['weg'] }; let lvl = 0; const fails = [];
  for (const k in REQ) { const q = req[k]; if (!q) continue; const s = REQ[k][2], v = k === 'lat' ? m.rtt : k === 'loss' ? (m.loss || 0) * 100 : m[k]; if (v == null || Number.isNaN(v)) continue; const miss = i => q[i] != null && (v - q[i]) * s < 0, L = miss(1) ? 2 : miss(0) ? 1 : 0; if (L) fails.push(k); lvl = Math.max(lvl, L); }
  return { lvl, fails };
}
/** Ligt een punt in een deel dat niet meetelt, maar waar clients wel doorheen lopen? */
const skipAt = (p, f, x, y) => !!p.areas?.some(a => a.kind === 'skip' && (a.f || 0) === f && inPoly(a.pts, x, y));
/** walk: waar mag iemand komen? Dan tellen de doorloopbare uitgesloten delen gewoon mee. */
function inArea(p, f, x, y, walk = false) { let any = false, ok = false; for (const a of p.areas || []) { if ((a.f || 0) !== f) continue; if (a.kind !== 'in') { if (!(walk && a.kind === 'skip') && inPoly(a.pts, x, y)) return false; } else { any = true; ok ||= inPoly(a.pts, x, y); } } return any ? ok : true; }
const thin = (cells, size) => { if (size <= 0.5) return cells; const seen = new Set(); return cells.filter(c => { const k = Math.floor(c.x / size) + ',' + Math.floor(c.y / size); return !seen.has(k) && seen.add(k); }); };
/** Middelpunten van cellen binnen het gebouw. Zonder gesloten buitenmuur telt de hele verdieping. */
function inside(p, f, size = 0.5) {
  if (hasArea(p, f)) { const g = new Grid({ ...p, walls: [] }, f), c = []; for (let i = 0; i < g.w * g.h; i++) { const q = g.xy(i); if (inArea(p, f, q.x, q.y)) c.push(q); } if (c.length) return thin(c, size); }
  const q = { ...p, walls: p.walls.map(w => ({ ...w, type: 'beton' })) }, g = new Grid(q, f), B = p.floors?.[f] || { x: 0, y: 0, w: p.w, h: p.h }, out = new Uint8Array(g.w * g.h), stack = [];
  const push = i => { if (!out[i]) { out[i] = 1; stack.push(i); } };
  const edge = i => { const c = g.xy(i); if (c.x <= .5 || c.y <= .5 || c.x >= p.w - .5 || c.y >= p.h - .5 || c.x < B.x + .3 || c.y < B.y + .3 || c.x > B.x + B.w - .3 || c.y > B.y + B.h - .3) push(i); };
  for (let i = 0; i < out.length; i++) edge(i); while (stack.length) for (const j of g.next(stack.pop())) push(j);
  let cells = []; for (let i = 0; i < out.length; i++) if (!out[i]) cells.push(g.xy(i));
  if (p.areas?.length) cells = cells.filter(c => inArea(p, f, c.x, c.y));
  if (cells.length < out.length * 0.08) { cells = []; for (let i = 0; i < out.length; i++) { const c = g.xy(i); if (c.x >= B.x && c.y >= B.y && c.x <= B.x + B.w && c.y <= B.y + B.h && inArea(p, f, c.x, c.y)) cells.push(c); } }
  if (size > 0.5) { const seen = new Set(); cells = cells.filter(c => { const k = Math.floor(c.x / size) + ',' + Math.floor(c.y / size); return !seen.has(k) && seen.add(k); }); }
  return cells;
}
/** Rooster waarop mensen lopen: alleen in het gebied, en zonder gebied alleen binnen het gebouw. */
/** Zo ver blijven lopers van een uitgesloten stuk, zoals een pooltafel: iemand is breder dan een punt. */
const BODY = 0.25;
function walkGrid(p, f) { const g = new Grid(p, f), ok = new Uint8Array(g.w * g.h), no = (p.areas || []).filter(a => a.kind === 'uit' && (a.f || 0) === f), hits = c => no.some(a => a.pts.some((q, i) => { const n = a.pts[(i + 1) % a.pts.length], X = n.x - q.x, Y = n.y - q.y, t = Math.max(0, Math.min(1, ((c.x - q.x) * X + (c.y - q.y) * Y) / (X * X + Y * Y || 1))); return Math.hypot(c.x - q.x - t * X, c.y - q.y - t * Y) < BODY; })); for (const c of inside(p.areas?.some(a => a.kind === 'skip') ? { ...p, areas: p.areas.filter(a => a.kind !== 'skip') } : p, f)) if (!hits(c)) ok[g.at(c.x, c.y)] = 1; return ok.includes(0) ? new Grid(p, f, ok) : g; }
/** Herkent een deur aan zijn plek, ook als er daarna muren bijkomen of verdwijnen. */
const doorKey = w => [w.f || 0, w.x1, w.y1, w.x2, w.y2].join();
class Sim {
  constructor(project, seed = 7, rec = false) {
    this.rec = rec; this.frames = []; this.recAt = 0; this.doors = new Map(); this.open = new Set(); this.rev = 0;
    this.p = project; this.seed = seed; this.t = 0; this.events = []; this.radio = new Map();
    this.users = project.users.map((u, i) => this.spawn(u, i));
    this.reqs = new Map(); this.pair(); this.refresh(); this.users.forEach(u => this.connect(u));
  }
  spawn(u, i) {
    return { u, x: u.x, y: u.y, z: u.f || 0, lift: false, move: rng(this.seed * 1000 + i * 3 + 1), act: rng(this.seed * 1000 + i * 3 + 2), air: rng(this.seed * 1000 + i * 3 + 3),
      path: [], leg: 0, wait: 0, activity: u.activity, a: ACTS[u.activity] || ACTS.idle, base: [], key: '', why: {}, actUntil: 0, burst: true, burstUntil: 0, fade: {}, sig: [], state: 'off', radio: null, ew: null,
      since: 0, nextScan: 0, steerAt: 0, loss: 0, m: {}, hist: [], histAt: 0,
      st: { time: 0, call: 0, good: 0, off: 0, rtt: 0, rttN: 0, bins: new Uint32Array(501), roams: [], drops: 0, web: 0, loss: 0, score: 0, bad: 0, thr: 0 } };
  }
  /** Na een wijziging aan radio's of muren: kaarten opnieuw opbouwen, lopende staat behouden. */
  refresh() {
    this.rev++; this.doors.clear(); this.open.clear(); this.doorWalls = this.p.walls.filter(w => WALLS[w.type].pass);
    this.grids = (this.p.floors || [0]).map((_, i) => walkGrid(this.p, i)); this.radios = radiosOf(this.p);
    for (const r of this.radios) { r.base = r.ch + '/' + r.width; const c = this.chg?.get(r.id); if (c?.base === r.base) this.tune(r, c); else this.chg?.delete(r.id); } // eerder uitgeweken voor radar
    this.listen();
    for (const r of this.radios) {
      const old = this.radio.get(r.id); r.air = old?.air || { data: 0, over: 0, retry: 0, mgmt: 0 }; r.own = old?.own || 0; r.util = r.own; r.scale = 1; r.group = 1; r.muGain = 1; r.clients = 0; r.st = { t: 0, data: 0, over: 0, retry: 0, mgmt: 0, other: 0, ext: 0, mb: 0 };
    }
    for (const r of this.radios) r.twin = this.radios.find(o => o !== r && o.ap === r.ap && o.band === r.band) || null;
    this.radio = new Map(this.radios.map(r => [r.id, r]));
    for (const s of this.users) { this.halt(s); if (s.radio) { s.radio = this.radio.get(s.radio.id) || null; if (!s.radio) { s.state = 'off'; s.m.rtt = null; } } s.target = null; if (s.state !== 'off') s.state = 'on'; }
    for (const s of this.users) if (s.radio) { // na een andere instelling: wie dit AP nu niet meer zou vinden of er niet meer op mag, verbindt opnieuw
      const r = s.radio, B = this.bandsOf(s); if (B.includes(r.band) && r.band !== '6') continue; this.sense(s, 0); if (B.includes(r.band) && (this.byRnr(s, r) || inBand(s.u) && PSC.includes(r.ch))) continue; s.radio = null; s.state = 'off'; s.back = 0; s.m.rtt = null; }
    this.place();
  }
  /** Puncturing (Wi-Fi 7): overlapt een ander AP hooguit een kwart van een breed kanaal, en niet het hoofdkanaal, dan laat deze radio dat stuk weg in plaats van te wachten. */
  punch() {
    for (const r of this.radios) { r.skip = new Set(); r.cut = 0; if (r.gen < 7 || !r.punct || r.width < 80 || r.quiet) continue; const main = spectrum(r.band, r.ch, 20), gone = new Set();
      for (const o of this.radios) if (o !== r && !o.quiet && overlaps(r, o) && o.width < r.width && !(o.lo < main[1] && main[0] < o.hi) && link(this.p, o, r.ap.x, r.ap.y, r.ap.f || 0).rssi >= CCA) { const add = []; for (let f = Math.max(r.lo, o.lo); f < Math.min(r.hi, o.hi); f += 20) add.push(f); const n = new Set([...gone, ...add]); if (n.size * 20 > r.width / 4) continue; add.forEach(f => gone.add(f)); r.skip.add(o); }
      r.cut = gone.size * 20 / r.width; }
  }
  listen() { this.punch(); for (const r of this.radios) r.hear = r.quiet ? [] : this.radios.filter(o => o !== r && !o.quiet && !r.skip.has(o) && !o.skip.has(r) && overlaps(r, o) && link(this.p, o, r.ap.x, r.ap.y, r.ap.f || 0).rssi >= (r.color && o.color && r.gen >= 6 && o.gen >= 6 ? OBSS : CCA)); }
  tune(r, c) { r.ch = c.ch; r.width = c.width; [r.lo, r.hi] = spectrum(r.band, r.ch, r.width); r.freq = (r.lo + r.hi) / 2; r.until = c.until; r.quiet = c.until > this.t; }
  /** Radar: toevallige meldingen volgens de instelling, en radio's die klaar zijn met luisteren gaan weer zenden. */
  watch(dt) {
    let back = false; for (const r of this.radios) if (r.quiet && this.t >= r.until) { r.quiet = false; back = true; this.log({ type: 'air', name: r.ap.name, from: r.id, to: r.id, ch: r.ch, width: r.width }); } if (back) { this.rev++; this.air = (this.air || 0) + 1; this.listen(); }
    const gap = RADAR[this.p.net.radar]; if (!gap) return; const q = this.rad ??= rng(this.seed * 77 + 5); for (const r of this.radios) if (r.band === '5' && !r.quiet && permit(this.p, '5', r.ch, r.width).dfs && q() < dt / gap) this.radar(r);
  }
  /** Er is radar op het kanaal van deze radio: binnen 10 s weg, 30 minuten niet terug. */
  radar(r) {
    const p = this.p, t = this.t, B = (this.nop ??= []); B.push({ id: r.id, lo: r.lo, hi: r.hi, until: t + NOP }); const no = B.filter(b => b.id === r.id && b.until > t), mine = profOf(p, r.ap), may = new Set(r.ap.pf && mine?.ch?.['5'].length ? mine.ch['5'] : legal(p, '5', true)), from = r.ch; let best = null;
    for (let w = r.width; w >= 20 && !best; w /= 2) { const seen = new Set(); for (const ch of legal(p, '5')) { const [lo, hi] = spectrum('5', ch, w), P = partsOf('5', ch, w); if (seen.has(lo) || !P.every(c => may.has(c)) || no.some(b => b.lo < hi && lo < b.hi)) continue; seen.add(lo); const wait = permit(p, '5', ch, w).ok ? cacOf(p, ch, w) : null; if (wait == null) continue;
      const q = { band: '5', lo, hi }, cost = wait / 60 + this.radios.reduce((a, o) => a + (o !== r && overlaps(q, o) ? o.ap === r.ap ? 50 : link(p, o, r.ap.x, r.ap.y, r.ap.f || 0).rssi >= CCA ? .4 : 0 : 0), 0); if (!best || cost < best.cost) best = { ch, width: w, wait, cost }; } }
    best ??= { ch: r.ch, width: r.width, wait: NOP }; const c = { base: r.base, ch: best.ch, width: best.width, until: t + best.wait }; (this.chg ??= new Map()).set(r.id, c); this.tune(r, c); r.until = c.until; this.rev++; this.air = (this.air || 0) + 1; this.listen(); this.recAt = t;
    this.log({ type: 'radar', name: r.ap.name, from: r.id, to: r.id, ch0: from, ch: r.ch, width: r.width, wait: best.wait, none: best.wait === NOP });
    if (!r.csa) for (const s of this.users) if (s.radio === r && s.state !== 'off') { s.st.drops++; s.dropAt = t; this.log({ type: 'drop', who: s.u.id, name: s.u.name, from: r.id, x: s.x, y: s.y, f: Math.round(s.z), radar: true }); s.k11 = false; s.radio = null; s.target = null; s.state = 'off'; s.back = 0; } // zonder aankondiging merken clients het pas als het AP weg is
    return c;
  }
  /** Wie buiten het gebied staat, gaat naar de dichtstbijzijnde vrije plek erbinnen. Zonder gebied blijft staan wie stilzit. */
  place() {
    const taken = {}; for (const s of this.users) { s.ax = null; if (s.lead || s.path[0]?.climb) continue; const f = Math.round(s.z), G = this.grids[f]; if (!G || (s.u.move === 'still' ? inArea(this.p, f, s.x, s.y, true) : G.can(s.x, s.y))) continue;
      const T = taken[f] ??= new Set(), total = G.ok ? G.ok.reduce((a, b) => a + b, 0) : G.comp.length, main = G.cells.findIndex(c => c.length > total / 2); let q = G.near(s.x, s.y, main < 0 ? null : main, 3, T); // liefst waar je ook weer uit kunt, dus niet in een dichte schacht
      if (!q) { const big = main < 0 ? G.cells.filter(c => c.length >= 20) : [G.cells[main]], C = (big.length ? big : G.cells).flat().filter(i => (!G.ok || G.ok[i]) && !T.has(i)), r = rng(this.seed * 7919 + this.users.indexOf(s)); r(); q = C.length ? G.xy(C[Math.floor(r() * C.length)]) : G.near(s.x, s.y); } // van ver komt iemand op een willekeurige plek, zodat niet iedereen aan de rand staat
      if (!q) continue; s.x = q.x; s.y = q.y; s.path = []; if (this.radios && s.state !== 'off') { s.sig = []; s.radio = null; s.state = 'off'; s.back = 0; s.loss = 0; (this.moved ??= []).push(s); } const i = G.at(q.x, q.y); for (const j of [i, i - 1, i + 1, i - G.w, i + G.w, i - G.w - 1, i - G.w + 1, i + G.w - 1, i + G.w + 1]) T.add(j); }
    for (const s of this.users) if (s.lead) { const x = s.x, y = s.y; this.follow(s); if (this.moved?.includes(s.lead) && (x !== s.x || y !== s.y)) { s.sig = []; s.radio = null; s.state = 'off'; s.back = 0; s.loss = 0; this.moved.push(s); } }
    for (const s of this.moved || []) { this.sense(s, 0); this.connect(s); } this.moved = null; // verplaatst is geen roam: meteen opnieuw verbinden
  }
  /** Is dit een verdieping waar deze persoon mag komen? Wie in een gebied loopt, gaat niet naar een verdieping zonder gebied. */
  reach(from, to) { return from === to || !hasArea(this.p, from) || hasArea(this.p, to); }
  areaOf(s) { if (s.ax !== s.x || s.ay !== s.y || s.az !== s.z) { s.ax = s.x; s.ay = s.y; s.az = s.z; s.area = areaAt(this.p, Math.round(s.z), s.x, s.y); s.skip = skipAt(this.p, Math.round(s.z), s.x, s.y); } return s.area; }
  /** Wanneer dit apparaat een nieuw AP zoekt: volgens het gebied, en anders volgens het soort apparaat. */
  rule(s) { const q = roamRule(this.p, s.u), a = this.areaOf(s)?.req; const own = a?.diff ?? s.u.diff ?? this.p.dev?.[s.u.device]?.diff, rest = /^(phone|tablet)$/.test(s.u.device) && /^(idle|bg)$/.test(s.activity) ? 12 : 0; return { trigger: a?.trigger ?? q.trigger, diff: own ?? Math.max(q.diff, rest) }; } // iPhone en iPad: 8 dB tijdens gebruik, 12 dB in rust (Apple)
  /** Het gebied is veranderd: iedereen kiest een nieuwe route daarbinnen. */
  bounds() { this.grids = (this.p.floors || [0]).map((_, i) => walkGrid(this.p, i)); for (const s of this.users) if (!Number.isInteger(s.z) && s.path[0]?.climb) s.path = [s.path[0]]; else this.halt(s); this.place(); }
  halt(s) { s.path = []; s.lift = false; s.z = Math.max(0, Math.min(this.grids.length - 1, Math.round(s.z))); }
  /** Route over verdiepingen heen, via trappen en liften. */
  plan(f, x, y, F, X, Y, used = []) {
    if (f === F) return this.grids[f].path(x, y, X, Y)?.map(q => ({ ...q, z: f })) || null;
    let best = null, len = Infinity;
    for (const t of this.p.stairs || []) if (!used.includes(t) && t.lo <= f && t.hi >= f) {
      const g = Math.max(t.lo, Math.min(t.hi, F)); if (g === f) continue;
      const a = this.grids[f].path(x, y, t.x, t.y), b = a && this.plan(g, t.x, t.y, F, X, Y, [...used, t]); if (!b) continue;
      const all = [...a.map(q => ({ ...q, z: f })), { x: a[a.length - 1].x, y: a[a.length - 1].y, z: g, lift: t.kind === 'lift', climb: true }, ...b];
      let l = 0, px = x, py = y; for (const q of all) { l += q.climb ? 6 : Math.hypot(q.x - px, q.y - py); px = q.x; py = q.y; }
      if (l < len) { len = l; best = all; }
    }
    return best;
  }
  /** Een tweede apparaat (u.with) loopt mee met de persoon van wie het is. */
  pair() { const by = new Map(this.users.map(s => [s.u.id, s])); for (const s of this.users) { s.lead = s.u.with ? by.get(s.u.with) || null : null; if (s.lead) this.follow(s); } }
  follow(s) { const l = s.lead; s.x = l.x; s.y = l.y; s.z = l.z; s.path = l.path; s.lift = l.lift; }
  /** Na een bewerking: wie los staat direct verbinden en één tik meten. */
  settle() { for (const s of this.users) if (!s.radio) { s.sig = []; s.back = 0; this.connect(s); } const t = this.t; this.step(0.1); this.t = t; }
  setUsers() { // personen toegevoegd, verwijderd of verplaatst
    const old = new Map(this.users.map(s => [s.u.id, s]));
    this.users = this.p.users.map((u, i) => { const s = old.get(u.id); if (!s) { const n = this.spawn(u, i + 50 + this.p.users.length); this.sense(n, 0); this.connect(n); return n; } s.u = u; return s; }); this.pair(); this.place();
  }
  score(s, i) { const r = this.radios[i]; return s.sig[i] + (r.band === '2.4' ? -8 : r.band === '6' ? 2 : 0) - (r.twin ? 8 * ((r.clients + 1) / (r.clients + r.twin.clients + 2) - 0.5) : 0); } // dubbele radio: AP verdeelt de clients
  /** Een AP kan een nieuwe client weigeren: te zwak (probe suppression) of beter af op 5 of 6 GHz (band steering). */
  /** Banden die dit apparaat hier kan gebruiken. 6 GHz bestaat alleen met WPA3 of Enterprise, dus niet met WPA2-PSK. */
  bandsOf(s) { const b = devOf(s.u).bands, n = this.p.net; return !canJoin(n, s.u) ? [] : no6(n) ? b.filter(q => q !== '6') : b; }
  /** Weet deze client dat dit AP bestaat? Op 6 GHz kan dat via RNR op 2,4 of 5 GHz van hetzelfde AP, via 802.11k van het huidige AP, of door zelf op een PSC-kanaal te zoeken. */
  finds(s, r) { return r.band !== '6' || r === s.radio || !!s.radio?.k11 || this.byRnr(s, r) || inBand(s.u) && PSC.includes(r.ch); }
  byRnr(s, r) { const b = devOf(s.u).bands; return r.rnr && r.sibs.some(o => !o.quiet && b.includes(o.band) && s.sig[this.radios.indexOf(o)] > MIN_SIGNAL[o.min]); }
  /** Extra zoektijd als een client zonder hulp de PSC-kanalen moet aflopen: 20 ms per kanaal met FILS of UPR, anders ongeveer één beacon-interval. */
  search6(s) { if (!inBand(s.u) || !this.bandsOf(s).includes('6')) return 0; const L = this.radios.filter(r => r.band === '6' && PSC.includes(r.ch) && !(r.rnr && r.sibs.length)); return L.length ? legal(this.p, '6').filter(c => PSC.includes(c)).length * Math.max(...L.map(r => r.sibs.length || r.inband === 'off' ? r.bi : 20)) : 0; }
  accepts(s, r, i) { return this.bandsOf(s).includes(r.band) && this.finds(s, r) && s.sig[i] > MIN_SIGNAL[r.min] + 3 && r.clients < r.max && !(r.probe && s.sig[i] + 94 < r.probe); }
  refuses(s, r, i, lb = true) {
    if (r.probe && s.sig[i] + 94 < r.probe) return true;
    // Load balancing: een vol AP weigert nieuwe clients die ook bij een rustiger AP terechtkunnen. Wie al moet roamen, wordt niet geweigerd.
    if (lb && r.lb && !s.radio && this.radios.some((o, j) => o.ap !== r.ap && o.band !== '2.4' && s.sig[j] > -70 && this.accepts(s, o, j) && (o.clients + 2 < r.clients * 0.75 || r.util > 0.6 && o.util < r.util - 0.25))) return true;
    return r.steer && r.band === '2.4' && this.radios.some((o, j) => o.ap === r.ap && o.band !== '2.4' && this.bandsOf(s).includes(o.band) && this.finds(s, o) && s.sig[j] > -75);
  }
  best(s, fits, need) { let b = this.pick(s, fits, true); if (b < 0 && !s.radio) b = this.pick(s, fits, false); if (b < 0 && (need || !s.radio)) b = this.pick(s, fits, false, true); return b; } // zonder verbinding, of met een te zwak signaal, is een zwak AP beter dan niets
  pick(s, fits, lb, any) {
    let b = -1; const ok = this.bandsOf(s);
    this.radios.forEach((r, i) => { if (ok.includes(r.band) && this.finds(s, r) && s.sig[i] > (any ? lostAt(r) : MIN_SIGNAL[r.min] + 3) && (r === s.radio || r.clients < r.max && !this.refuses(s, r, i, lb)) && (!fits || fits(r, i)) && (b < 0 || this.score(s, i) > this.score(s, b))) b = i; });
    return b;
  }
  sense(s, dt) {
    const a = Math.exp(-dt / 1.5), k = Math.sqrt(1 - a * a) * (this.p.net.fading ?? 2), ant = antOf(this.p, s.u), key = s.x + ',' + s.y + ',' + s.z + ',' + this.rev;
    if (key !== s.key) { s.key = key; s.base = this.radios.map(r => link(this.p, r, s.x, s.y, s.z, this.open).rssi); }
    s.sig = this.radios.map((r, i) => { const f = s.fade[r.id] = (s.fade[r.id] || 0) * a + gauss(s.air) * k; return r.quiet ? -200 : s.base[i] + f + ant - (s.lift ? LIFT[r.band] : 0); });
  }
  /** Verbinding tussen client en radio: snelheid, ruis en breedte zoals ze nu zijn. */
  phy(s, r) {
    const p = this.p, tau = p.net.tau ?? 50, force = p.net.force || 0, i = this.radios.indexOf(r), dev = devOf(s.u); let I = 0;
    this.radios.forEach((o, j) => { if (o !== r && !o.quiet && overlaps(o, r) && !r.skip.has(o) && !r.hear.includes(o)) I += mw(s.sig[j]) * Math.min(1, o.own); }); // alleen wat dat AP en zijn clients zelf uitzenden
    let g = Math.min(r.gen, force || dev.gen); if (g >= 7 && !eht(p.net)) g = 6; const gen = phyGen(g, r.band), W = Math.max(20, Math.min(r.cut && g < 7 ? r.width / 2 : r.width, wideOf(s.u), maxWidth(g, r.band))), keep = g >= 7 ? 1 - r.cut : 1, top = r.qam && s.u.qam !== false ? 13 : 11;
    const N = noise(W), nf = dbm(mw(N) + I), nss = Math.min(r.nss, nssOf(s.u)), extra = 10 * Math.log10(r.nss / nss);
    const snr = s.sig[i] - nf + extra * 0.5, up = s.sig[i] - r.tx + dev.tx - nf + extra * 0.7; // extra antennes: beamforming omlaag, MRC omhoog
    const slim = nf - dbm(mw(noise(20)) + I), rate = q => { const a = phyRate(q, W, nss, gen, r.gi, tau, top); if (keep < 1) a.rate *= keep; if (a.mcs > 1 || !slim) return a; const b = phyRate(q + slim, 20, nss, gen, r.gi, tau, top); return b.rate > a.rate ? { ...b, snr: a.snr } : a; }; // bij een zwak signaal is 20 MHz sneller en robuuster dan de volle breedte
    const dl = rate(snr), ul = rate(up), worst = Math.min(dl.snr, ul.snr); return { dl, ul, snr, up, nf, N, slim, worst, gen, width: W, retry: Math.min(0.9, 0.05 + 0.35 / (1 + Math.exp((worst - 10) / 2)) + 0.1 * Math.min(1, r.util)) };
  }
  /** Kan deze client op dit AP MLO gebruiken, en met welke radio's? */
  mld(s, r) { return r && r.gen >= 7 && r.mlo && mloOf(s.u) !== 'off' && eht(this.p.net) && !this.p.net.force && (r.band !== '2.4' || r.mlob === '256'); }
  links(s) { const r = s.radio; if (!this.mld(s, r)) return []; const B = this.bandsOf(s); return this.radios.filter((o, i) => o !== r && o.ap === r.ap && !o.quiet && o.gen >= 7 && B.includes(o.band) && this.mld(s, o) && s.sig[i] > MIN_SIGNAL[o.min] + 3); }
  /** MLO: van band wisselen binnen hetzelfde AP kost geen roam. De client neemt de band die nu het meeste oplevert. */
  swap(s) {
    const r = s.radio, L = this.t >= (s.swapAt || 0) ? this.links(s) : []; if (!L.length) return; const worth = q => q.quiet ? 0 : this.phy(s, q).dl.rate * Math.max(.05, 1 - q.util + (q === r ? s.share || 0 : 0)), now = worth(r); let b = null, v = now * 1.25;
    for (const o of L) { const w = worth(o); if (w > v) { v = w; b = o; } } if (!b) return; s.radio = b; s.ew = s.sig[this.radios.indexOf(b)]; s.deaf = 0; s.swapAt = this.t + 1; s.swaps = (s.swaps || 0) + 1; if (s.state === 'scan') s.state = 'on'; r.clients--; b.clients++;
  }
  /** Deuren gaan open als er iemand doorheen loopt en vallen daarna weer dicht. */
  swing(dt) {
    if (!this.doorWalls.length) return; let change = false; const walkers = this.users.filter(s => s.path.length && !s.path[0].climb);
    for (const w of this.doorWalls) {
      const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, reach = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 2 + 0.5;
      const near = walkers.some(s => Math.round(s.z) === (w.f || 0) && Math.hypot(s.x - mx, s.y - my) < reach && this.passes(s, w));
      const v = this.doors.get(w) || 0, n = Math.max(0, Math.min(1, v + (near ? dt / 0.4 : -dt / 1.2))); if (n === v) continue;
      this.doors.set(w, n); const is = n > 0.5; if (is !== this.open.has(w)) { is ? this.open.add(w) : this.open.delete(w); change = true; }
    }
    if (change) this.rev++;
  }
  passes(s, w) { // loopt deze persoon echt door de deur, of er alleen langs?
    const g = s.path[0], d = Math.hypot(g.x - s.x, g.y - s.y) || 1, ux = (g.x - s.x) / d, uy = (g.y - s.y) / d; return crosses(s.x - ux * 1.2, s.y - uy * 1.2, s.x + ux * 1.2, s.y + uy * 1.2, w);
  }
  connect(s) { if (!s.sig.length) this.sense(s, 0); const b = this.best(s); if (b >= 0) { s.radio = this.radios[b]; s.radio.clients++; s.fresh = true; s.state = 'on'; s.ew = s.sig[b]; s.since = this.t; s.deaf = 0; } }
  walk(s, dt) {
    const u = s.u; if (u.move === 'still') return;
    if (!s.path.length) { const G = this.grids[Math.round(s.z)]; if (!G.can(s.x, s.y)) { const q = G.near(s.x, s.y); if (q) { s.x = q.x; s.y = q.y; } } } // buiten het gebied: terug naar binnen
    if (s.wait > 0) { s.wait -= dt; return; }
    if (!s.path.length) {
      const f = Math.round(s.z); let g, gf = f;
      const R = u.move === 'route' ? u.route.filter(q => this.reach(f, q.f || 0)) : [];
      if (R.length) { g = R[s.leg % R.length]; gf = g.f || 0; s.leg++; const G = this.grids[gf], C = !G ? [] : gf === f ? [G.comp[G.at(s.x, s.y)]] : (this.p.stairs || []).filter(t => t.lo <= Math.min(f, gf) && t.hi >= Math.max(f, gf)).map(t => { const q = G.can(t.x, t.y) ? t : G.near(t.x, t.y, null, 1.5); return q ? G.comp[G.at(q.x, q.y)] : null; }).filter(k => k != null);
        if (C.length && (!G.can(g.x, g.y) || !C.includes(G.comp[G.at(g.x, g.y)]))) g = G.near(g.x, g.y, C[0]) || g; } // onbereikbare stop: zo dichtbij als kan
      else if (u.move === 'free') { 
        if (this.p.stairs?.length && s.move() < 0.35) { const o = this.p.stairs.filter(t => t.lo <= f && t.hi >= f), t = o[Math.floor(s.move() * o.length)]; if (t) { gf = t.lo + Math.floor(s.move() * (t.hi - t.lo + 1)); if (!this.reach(f, gf)) gf = f; } }
        const G = this.grids[gf], via = gf === f ? s : this.p.stairs.find(t => t.lo <= Math.min(f, gf) && t.hi >= Math.max(f, gf)), c = G.cells[G.comp[G.at(via.x, via.y)]]; g = G.xy(c[Math.floor(s.move() * c.length)]);
      }
      else return;
      s.path = this.plan(f, s.x, s.y, gf, g.x, g.y) || (u.move === 'route' && gf === f && !(this.grids[f].ok && !Array.from({ length: 41 }, (_, k) => k / 40).every(k => this.grids[f].can(s.x + (g.x - s.x) * k, s.y + (g.y - s.y) * k))) ? [{ x: g.x, y: g.y, z: f }] : []);
    }
    let left = (u.speed || 1.3) * dt;
    while (left > 0 && s.path.length) {
      const g = s.path[0];
      if (g.climb) { // trap: 0,35 m/s omhoog, lift: 1 m/s
        const H = this.p.net.H || 3.5, dz = (g.lift ? 1 : 0.35) * dt / H; s.lift = g.lift; left = 0;
        if (Math.abs(g.z - s.z) <= dz) { s.z = g.z; s.lift = false; s.path.shift(); } else s.z += Math.sign(g.z - s.z) * dz; break;
      }
      const d = Math.hypot(g.x - s.x, g.y - s.y);
      if (d <= left) { s.x = g.x; s.y = g.y; left -= d; s.path.shift(); } else { s.x += (g.x - s.x) / d * left; s.y += (g.y - s.y) / d * left; left = 0; }
    }
    if (!s.path.length) s.wait = u.move === 'free' ? 3 + s.move() * 12 : 2;
  }
  activity(s) {
    if (s.u.activity === 'mix') { if (this.t >= s.actUntil) { const o = ['teams', 'voip', 'mail', 'web', 'web', 'mail', 'idle']; s.activity = o[Math.floor(s.act() * o.length)]; s.actUntil = this.t + 30 + s.act() * 60; } }
    else s.activity = s.u.activity;
    const a = ACTS[s.activity];
    if (this.t >= s.burstUntil) { s.burst = s.act() < a.duty; s.burstUntil = this.t + 0.5 + s.act(); }
    return a;
  }
  log(e) { e.t = this.t; this.events.push(e); if (this.events.length > 4000) this.events.shift(); }
  roam(s, to, why) {
    const net = this.p.net, dev = devOf(s.u), ft = dev.ft && s.radio.r11 && to.r11 && !/^(open|owe)$/.test(net.sec), known = !!net.pmk && !!s.keys?.has(to.ap.id) || !!net.okc && s.u.device !== 'mac', steps = roamSteps(net, ft, known, !wpa3(s.u)), sig = s.sig[this.radios.indexOf(to)];
    steps.push(['Waiting time and retransmissions', Math.round(3 + s.air() * 12 + (sig < -75 ? 40 : 0))]);
    (s.keys ??= new Set([s.radio.ap.id])).add(to.ap.id); const ms = steps.reduce((a, b) => a + b[1], 0);
    const e = { type: 'roam', who: s.u.id, name: s.u.name, from: s.radio.id, to: to.id, ms, steps, ft, why, scan: s.scanMs, x: s.x, y: s.y, f: Math.round(s.z), call: !!ACTS[s.activity].call };
    this.areaOf(s); if (!s.skip) s.st.roams.push(e); this.log(e); s.state = 'roam'; s.target = to; s.rem = ms / 1000; s.lastRoam = e; if (ms > 150) this.recAt = this.t; // trage roam altijd in de opname
  }
  associate(s, dt) { // geeft het deel van deze tik zonder verbinding
    const net = this.p.net, dev = devOf(s.u), t = this.t, rule = this.rule(s), trig = rule.trigger;
    if (s.state === 'off') {
      if (!s.back) s.back = t + ((s.k11 ?? net.k) ? 0.8 : 1.5) + this.search6(s) / 1000 + roamSteps(net, false, false, !wpa3(s.u)).reduce((a, b) => a + b[1], 0) / 1000;
      if (t >= s.back) { s.back = 0; this.connect(s); if (s.state === 'on') { this.log({ type: 'back', who: s.u.id, name: s.u.name, to: s.radio.id }); } }
      return 1;
    }
    if (s.state === 'roam') {
      const f = Math.min(1, s.rem / dt); s.rem -= dt;
      if (s.rem <= 0) { s.radio = s.target; s.fresh = true; s.state = 'on'; s.deaf = 0; s.since = t; s.ew = s.sig[this.radios.indexOf(s.radio)]; s.nextScan = t + 3; }
      return f;
    }
    this.swap(s); const i = this.radios.indexOf(s.radio), a = Math.exp(-dt / 0.6); s.ew = s.ew * a + s.sig[i] * (1 - a);
    // Een zwak signaal verbreekt niets: de client blijft verbonden, zoekt met spoed een ander AP en geeft het pas op als hij een tijd geen beacons meer kan lezen.
    const weak = s.ew < MIN_SIGNAL[s.radio.min]; s.deaf = s.ew < lostAt(s.radio) ? (s.deaf || 0) + dt : Math.max(0, (s.deaf || 0) - 2 * dt); if (weak) { const soon = t + 0.1 + 0.3 * s.air(); if (s.state === 'on') { s.scanMs = Math.round((soon - t) * 1000); s.scanEnd = soon; s.state = 'scan'; } else if (s.scanEnd > t + 0.4) s.scanEnd = soon; }
    if (s.deaf >= BEACON_LOSS) { s.deaf = 0; s.st.drops++; s.dropAt = this.t; this.log({ type: 'drop', who: s.u.id, name: s.u.name, from: s.radio.id, x: s.x, y: s.y, f: Math.round(s.z) }); s.state = 'off'; s.k11 = s.radio.k11; s.radio = null; return 1; }
    if (s.state === 'on') {
      if (s.ew < trig && t >= s.nextScan) { s.scanMs = Math.round(((s.radio.k11 ? 150 : 1500) + s.air() * (s.radio.k11 ? 400 : 1500)) * (s.ew < -76 ? 0.4 : 1) + (s.radio.k11 ? 0 : this.search6(s))); // bij snel wegvallend signaal scant een client gerichter
         s.scanEnd = t + s.scanMs / 1000; s.state = 'scan'; }
      else if (s.radio.v11 && t - s.since > 8 && t >= s.steerAt && s.radio.util > 0.6) { // 802.11v: druk AP stuurt client weg
        s.steerAt = t + 30; const ok = this.bandsOf(s); let b = null;
        this.radios.forEach((r, j) => { if (r !== s.radio && ok.includes(r.band) && s.sig[j] > -67 && !s.path.length && r.clients < r.max && r.util < s.radio.util - 0.25 && (!b || r.util < b.util)) b = r; });
        if (b) { s.scanMs = 0; this.roam(s, b, '802.11v: AP was too busy'); }
      }
    } else if (t >= s.scanEnd) {
      const b = this.best(s, (r, j) => r !== s.radio && (weak ? s.sig[j] >= s.sig[i] + (s.ew < lostAt(s.radio) ? 3 : Math.min(6, rule.diff)) : s.sig[j] >= s.sig[i] + rule.diff && (s.sig[j] > trig || s.ew < trig - LAST_RESORT)), weak); s.state = 'on'; s.nextScan = t + (s.ew < -76 ? 0.5 : 2);
      if (b >= 0) this.roam(s, this.radios[b], `signal ${Math.round(s.ew)} dBm, ${weak ? `too weak for the lowest data rate of ${s.radio.min} Mbps` : `below the threshold of ${trig}`}. New AP: ${Math.round(s.sig[b])} dBm`);
    }
    return 0;
  }
  step(dt = 0.1) {
    this.t += dt; this.watch(dt); const p = this.p; this.radios.forEach(r => { r.clients = 0; r.rt = r.be = 0; r.sum = [0, 0, 0]; r.act = 0; r.muN = 0; r.nBE = 0; });
    this.users.forEach(s => { if (s.radio) s.radio.clients++; });
    for (const s of this.users) if (!s.lead) this.walk(s, dt);
    for (const s of this.users) if (s.lead) this.follow(s);
    this.swing(dt);
    for (const s of this.users) {
      this.sense(s, dt); s.a = this.activity(s); s.out = this.associate(s, dt); const r = s.radio, a = s.a; if (!r) continue;
      const i = this.radios.indexOf(r), q = this.phy(s, r), on = s.burst && s.state !== 'roam' ? 1 : 0, free = o => Math.max(.02, 1 - o.util); s.ex = null; s.mode = null; let w = 1;
      /** Zendtijd van een deel w van het verkeer op één radio. */
      const load = (r, q, w, eff = 1) => {
        const he = q.gen >= 6; if (on && he && a !== ACTS.idle) r.act++;
        const mu = r.mu && r.nss > 2 && on && q.gen >= 5 && a.agg >= 16 && q.snr > 28 && !s.path.length; if (mu) r.muN++;
        const D = airtime(on * a.down, q.dl.rate, a, r.ofdma && he ? r.group : 1, mu ? r.muGain : 1, p.net.wmm), U = airtime(on * a.up, q.ul.rate, a, r.ofdma && he ? r.group : 1, 1, p.net.wmm), all = Math.max(1e-9, (D[0] + D[1] + U[0] + U[1]) * (1 + q.retry)) / eff;
        const cap = Math.min(1, (a.ac === 'BE' ? 0.8 : RT_CAP[a.ac]) / all) * w, data = (D[0] + U[0]) * cap, over = (D[1] + U[1]) * cap + (D[0] + D[1] + U[0] + U[1]) * cap * (1 / eff - 1), need = (data + over) * (1 + q.retry); // TCP past zich aan
        if (a.ac === 'BE') { r.be += need; if (on && a !== ACTS.idle && w > .02) r.nBE++; } else r.rt += need; return { r, need, parts: [data, over, (data + over) * q.retry], mbps: on * (a.down + a.up) * cap };
      };
      const L = this.links(s).map(o => ({ o, q: this.phy(s, o) })).filter(v => v.q.dl.rate > 0).sort((x, y) => y.q.dl.rate * free(y.o) - x.q.dl.rate * free(x.o))[0];
      if (L) { s.mode = mloOf(s.u); const c1 = q.dl.rate * free(r), c2 = L.q.dl.rate * free(L.o) * (s.mode === 'str' ? 1 : SECOND * (1 - free(r))); w = c1 / Math.max(1e-9, c1 + c2); s.second = (s.second ?? 1 - w) * .9 + (1 - w) * .1; s.ex = { ...load(L.o, L.q, 1 - w, s.mode === 'str' ? 1 : SECOND), q: L.q }; } // eMLSR gebruikt de tweede band alleen als de eerste bezet is, STR gebruikt ze tegelijk
      Object.assign(s, load(r, q, w), { r: undefined });
      Object.assign(s.m, { rob: q.worst + q.slim, rssi: s.sig[i], snr: q.dl.snr, noise: q.nf, inter: q.nf - q.N, up: q.up, dl: q.dl, ul: q.ul, retry: q.retry, worst: q.worst, gen: q.gen, width: q.width });
    }
    for (const r of this.radios) { // eerst wat vast ligt, dan verdelen wat overblijft over gewone data
      r.mgmt = r.quiet ? 0 : beaconAir(r); r.ext = (r.band === '2.4' ? p.net.ext24 : p.net.ext5) / 100; r.other = r.hear.reduce((a, o) => a + o.own, 0);
      r.avail = Math.max(0.04, 0.95 - r.rt - r.mgmt - r.ext - r.other); r.scale = r.be > r.avail ? r.avail / r.be : 1; r.over1 = r.rt + r.be + r.mgmt + r.ext + r.other; r.hard = r.rt + r.mgmt + r.ext + r.other;
    }
    for (const s of this.users) { s.use = 0; if (s.radio) for (const v of s.ex ? [{ r: s.radio, parts: s.parts, mbps: s.mbps }, s.ex] : [{ r: s.radio, parts: s.parts, mbps: s.mbps }]) { const r = v.r, k = s.a.ac === 'BE' ? r.scale : 1; for (let i = 0; i < 3; i++) r.sum[i] += v.parts[i] * k; r.st.mb += v.mbps * k * dt; r.sum[3] = (r.sum[3] || 0) + v.mbps * k; s.use += (v.parts[0] + v.parts[1] + v.parts[2]) * k; } }
    for (const s of this.users) s.share = (s.share || 0) + (Math.min(1, s.use) - (s.share || 0)) * Math.min(1, dt); // eigen zendtijd, over ongeveer 1 s gemiddeld
    const f = Math.min(1, dt / 0.5);
    for (const r of this.radios) {
      const A = r.air; A.data += (r.sum[0] - A.data) * f; A.over += (r.sum[1] - A.over) * f; A.retry += (r.sum[2] - A.retry) * f; A.mgmt = r.mgmt; r.own = A.data + A.over + A.retry + A.mgmt; r.now = (r.now || 0) + ((r.sum[3] || 0) - (r.now || 0)) * f;
      const g = 1 + Math.max(0, r.act - 1) * Math.min(0.6, 0.1 + 0.7 * r.util), k = Math.min(Math.floor(r.nss / 2), r.muN);
      r.group += (Math.min(RU_USERS[r.width], g) - r.group) * f; r.muGain += ((k > 1 ? Math.min(1.6, 1 + 0.35 * (k - 1)) : 1) - r.muGain) * f;
    }
    for (const r of this.radios) { r.other = r.hear.reduce((a, o) => a + o.own, 0); r.util = r.own + r.other + r.ext; const S = r.st; S.t += dt; for (const k of ['data', 'over', 'retry', 'mgmt']) S[k] += r.air[k] * dt; S.other += r.other * dt; S.ext += r.ext * dt; }
    for (const s of this.users) this.measure(s, dt);
    this.tap?.tick(this, dt); // opname van één client (pcap.js): kijkt alleen mee
    if (this.rec && this.t >= this.recAt - 1e-6) { this.recAt = Math.max(this.recAt + 0.5, this.t); this.record(); }
  }
  measure(s, dt) {
    this.areaOf(s); const m = s.m, st = s.skip ? this.bin ??= this.spawn(s.u, 0).st : s.st, r = s.radio, p = this.p, call = !!s.a.call; st.time += dt; st.off += s.out * dt; let loss = 0; const gap = s.state === 'off' ? 1 : s.state === 'roam' && s.lastRoam?.ms > 150 ? 1 : 0; // aanname: een roam onder 150 ms is niet merkbaar
    if (r && s.state !== 'off') {
      const x = s.ex, U = x ? r.util * Math.min(1, x.r.util) : r.util, q = p.net.wmm ? DELAY_WEIGHT[s.a.ac] : 1;
      const d = Math.min(400, 1.2 + m.retry * 6 + q * 4 * U / (1 - Math.min(U, 0.98)) + (s.state === 'scan' ? 8 : 0) + 240 / (1 + Math.exp((m.rob - 6.5) / 1.8))); // laatste term: steeds opnieuw zenden bij een zwak signaal, dus eerst traag en pas daarna verlies
      m.rtt = 2 * d + p.net.wan; m.util = r.util; // met MLO wacht een pakket alleen als beide banden bezet zijn
      const phy = 0.001 + 0.15 / (1 + Math.exp((m.rob - 3) / 1.5)) + 0.75 / (1 + Math.exp(m.rob + 2)), // eerst traag en haperend, pas bij bijna geen SNR vrijwel onbruikbaar
         rt = s.a.ac !== 'BE', hard = x ? Math.min(r.hard, x.r.hard) : r.hard, over1 = x ? Math.min(r.over1, x.r.over1) : r.over1, sat = !rt ? 0 : p.net.wmm ? Math.max(0, 1 - 1 / Math.max(hard, 0.01)) : Math.min(0.2, Math.max(0, (over1 - 0.95) * 0.06));
      loss = 1 - (1 - loss) * (1 - Math.min(0.9, phy)) * (1 - sat);
      const spare = r => Math.min(1, Math.max(1 - r.util, r.avail / (r.nBE + 1), 0.02)), f1 = spare(r), air = m.dl.rate * f1 + (x ? x.q.dl.rate * spare(x.r) * (s.mode === 'str' ? 1 : SECOND * (1 - f1)) : 0); m.phy = air * 0.7; m.thr = Math.max(0.1, Math.min(p.net.line, m.phy));
      m.web = (5 * m.rtt + 150) / 1000 + 2.5 * 8 / m.thr; m.mail = (6 * m.rtt + 200) / 1000 + 0.5 * 8 / m.thr;
      st.rtt += m.rtt; st.rttN++; st.bins[Math.min(500, Math.round(m.rtt))]++; st.web += Math.min(60, m.web); st.thr += m.thr;
    } else { m.rtt = null; m.web = m.mail = null; m.thr = 0; }
    // De verbinding zelf wordt over 2 s gemiddeld; de onderbreking van een roam telt alleen zolang hij duurt, niet erna
    if (s.fresh) { s.loss = loss; s.fresh = false; } else if (s.state !== 'off') s.loss += (loss - s.loss) * Math.min(1, dt / 2);
    m.loss = gap || s.loss; st.loss += (1 - (1 - loss) * (1 - s.out)) * dt;
    m.mos = m.rtt == null ? 1 : mos(m.rtt / 2, m.loss);
    if (call) { st.call += dt; if (m.mos >= 3.8) st.good += dt; }
    // Cijfer 0..100: bij bellen de gesprekskwaliteit, anders hoe vlot een webpagina opent
    m.score = m.rtt == null ? 0 : call ? Math.max(0, Math.min(100, (m.mos - 1) / 3.38 * 100)) : Math.max(0, Math.min(100, 100 * Math.exp(-Math.max(0, m.web - 1) / 6) * (1 - Math.min(1, m.loss * 3))));
    // Marge: ook als het nu goed klinkt, telt een signaal onder de ontwerpgrens mee
    if (m.rtt != null) { const g = s.a.goal ?? (call ? -67 : -70), miss = g - s.ew; m.exp = m.score; m.score = Math.min(m.score, miss <= 0 ? 100 : Math.max(10, 100 - miss * 6)); }
    st.score += m.score * dt; m.why = null; if (s.skip) return; // in een deel dat niet meetelt
    const A = this.areaOf(s), id = A?.id || '', rq = reqOf(this.p, A), key = JSON.stringify(rq); let R = this.reqs.get(id); if (!R || R.key !== key) this.reqs.set(id, R = { key, time: 0, ok: 0, who: new Map() });
    const J = judge(rq, m); let W = R.who.get(s.u.id); if (!W) R.who.set(s.u.id, W = { time: 0, ok: 0, fail: {} }); R.time += dt; W.time += dt; if (!J.lvl) { R.ok += dt; W.ok += dt; } for (const k of J.fails) W.fail[k] = (W.fail[k] || 0) + dt;
    if (m.score < 80) { st.bad += dt; m.why = this.cause(s); s.why[m.why] = (s.why[m.why] || 0) + dt; }
  }
  cause(s) {
    const r = s.radio, m = s.m; if (!r || s.state === 'off') return 'weg';
    const b = this.best(s), i = this.radios.indexOf(r); if (b >= 0 && this.radios[b] !== r && s.sig[b] > s.sig[i] + 10 && s.sig[i] < -70 && s.state !== 'roam') return 'plak';
    if (s.state === 'roam') return 'roam';
    if (m.exp >= 80 && m.score < m.exp) return 'marge'; if (r.util > 0.6) return r.other > r.own ? 'kanaal' : 'druk';
    if (m.rssi < -72) return 'zwak'; if (m.inter > 6) return 'storing'; if (this.p.net.wan > 100) return 'wan'; return m.rssi < -67 ? 'zwak' : 'overig';
  }
  record() {
    const U = this.users, u = new Float32Array(U.length * FIELDS.length), r = new Float32Array(this.radios.length * RF);
    const ids = this.ids && this.ids.length === U.length && this.ids.every((v, i) => v === U[i].u.id) ? this.ids : this.ids = U.map(s => s.u.id), rid = this.rid && this.rid.length === this.radios.length && this.rid.every((v, i) => v === this.radios[i].id) ? this.rid : this.rid = this.radios.map(q => q.id);
    U.forEach((s, i) => { const m = s.m, on = s.radio && m.rtt != null, v = [s.x, s.y, s.z, STATES.indexOf(s.state), this.radios.indexOf(s.radio), ACT_KEYS.indexOf(s.activity), on ? m.rssi : NaN, on ? m.snr : NaN, on ? m.dl.rate : NaN, on ? m.rtt : NaN, m.loss, m.mos, m.score, on ? m.util : NaN, on ? m.retry : NaN, on ? m.web : NaN, WHY_KEYS.indexOf(m.why), on ? m.noise : NaN, s.share || 0]; u.set(v, i * FIELDS.length); if (!s.skip) s.ag = tally(s.ag, k => v[FIELDS.indexOf(k)], this.t); });
    for (const q of this.radios) if (q.util > (this.peak?.v || 0)) this.peak = { v: q.util, ap: q.ap.id, band: q.band, t: this.t };
    this.radios.forEach((q, i) => r.set([q.air.data, q.air.over, q.air.retry, q.air.mgmt, q.other, q.ext, q.clients, q.now || 0], i * RF));
    this.frames.push({ t: this.t, ids, rid, u, r, open: [...this.open].map(doorKey) });
    const max = Math.max(240, Math.min(3600, Math.floor(6e6 / (u.length + r.length + 1)))); if (this.frames.length > max) this.frames.shift();
  }
  /** Personen van slecht naar goed. */
  ranking() { return this.users.filter(s => s.st.time > 0).map(s => ({ s, score: s.st.score / s.st.time, bad: s.st.bad / s.st.time, why: Object.entries(s.why).sort((a, b) => b[1] - a[1]) })).sort((a, b) => a.score - b.score); }
  summary() {
    let call = 0, good = 0, rtt = 0, n = 0, off = 0, time = 0, web = 0, drops = 0, loss = 0, score = 0, thr = 0; const bins = new Float64Array(501), roams = [];
    for (const { st } of this.users) { call += st.call; good += st.good; rtt += st.rtt; n += st.rttN; off += st.off; time += st.time; web += st.web; drops += st.drops; loss += st.loss; score += st.score; thr += st.thr; roams.push(...st.roams); st.bins.forEach((v, i) => bins[i] += v); }
    let c = 0, p95 = 0; for (; p95 < 500 && (c += bins[p95]) < n * 0.95; p95++);
    const ms = roams.map(r => r.ms), T = k => { let a = 0; for (const r of this.radios) a += r.st.t ? r.st[k] / r.st.t : 0; return this.radios.length ? a / this.radios.length * 100 : null; };
    const util = this.radios.map(r => r.st.t ? (r.st.data + r.st.over + r.st.retry + r.st.mgmt + r.st.other + r.st.ext) / r.st.t * 100 : 0).map(v => Math.min(100, v));
    return { good: call ? good / call * 100 : null, rtt: n ? rtt / n : null, p95: n ? p95 : null, web: n ? web / n : null, thr: n ? thr / n : null, off: time ? off / time * 100 : 0, loss: time ? loss / time * 100 : 0, score: time ? score / time : null, drops, roams: roams.length,
      avgGap: ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : null, maxGap: ms.length ? Math.max(...ms) : null, slow: ms.filter(v => v > 150).length, util: util.length ? util.reduce((a, b) => a + b, 0) / util.length : null, peak: util.length ? Math.max(...util) : null, mbps: this.radios.reduce((a, r) => a + (r.st.t ? r.st.mb / r.st.t : 0), 0), over: T('over'), data: T('data'), retry: T('retry') };
  }
}

/** Waarom een client niet op 6 GHz zit terwijl hij het daar goed ontvangt, of helemaal niet kan verbinden. null als er niets te melden is. */
function why6(sim, s) {
  const net = sim.p.net; if (!canJoin(net, s.u)) return { k: 'join' }; if (s.radio?.band === '6' || !devOf(s.u).bands.includes('6')) return null; let b = null;
  sim.radios.forEach((r, i) => { if (r.band === '6' && !r.quiet && s.sig[i] > -70 && (b == null || s.sig[i] > s.sig[b])) b = i; }); if (b == null) return null; const r = sim.radios[b], n = no6(net); if (n) return { k: n, r };
  return sim.finds(s, r) ? null : { k: 'find', r, psc: PSC.includes(r.ch) };
}
/** Hoe een Wi-Fi 7-client Wi-Fi 7 gebruikt, of waarom niet. null voor oudere apparaten. */
function why7(sim, s) {
  if (devOf(s.u).gen < 7 || !s.radio) return null; const r = s.radio, n = sim.p.net; if (r.gen < 7) return { k: 'ap' }; if (!eht(n)) return { k: 'sec' }; if (mloOf(s.u) === 'off') return { k: 'dev' }; if (!r.mlo) return { k: 'off' };
  return s.ex ? { k: s.mode, a: r, b: s.ex.r, part: s.second || 0, swaps: s.swaps || 0 } : { k: 'one' };
}
/** Schatting van de slaapstand van een apparaat in rust: om de hoeveel ms de radio wakker wordt, en welk deel van de tijd hij aan is (aanname). */
function sleepOf(s) { const r = s.radio; if (!r || !/^(idle|bg)$/.test(s.activity)) return null; const twt = r.twt && r.gen >= 6 && devOf(s.u).gen >= 6, ms = twt ? 1000 : Math.round(r.bi * 1.024 * r.dtim); return { twt, ms, on: Math.min(1, (3 + 2.4 / r.min) / ms) }; }
/** Controleert het ontwerp tegen de regels van het gekozen land en gangbare ontwerpregels. */
function audit(p) {
  const out = [], rs = radiosOf(p), eirp = r => r.tx + r.gain;
  if (!rs.length) out.push(['There is no active radio on the floor plan yet.', 1]);
  for (const r of rs) {
    const n = `${r.ap.name} (${r.band} GHz)`, q = permit(p, r.band, r.ch, r.width), cc = ccOf(p);
    if (!q.ok) out.push([`${n}: channel ${r.ch} at ${r.width} MHz is not allowed in ${cc}.`, 1]);
    else if (eirp(r) > q.max) out.push([`${n}: EIRP is ${eirp(r)} dBm, the limit in ${cc} is ${q.max} dBm on this channel.`, 1]);
    if (r.band === '5' && q.ok && cacOf(p, r.ch, r.width) > 60) out.push([`${n}: channel ${r.ch} at ${r.width} MHz touches weather radar. After a restart or a channel change this radio is silent for 10 minutes.`, 0]);
    if (r.band === '2.4' && ![1, 6, 11].includes(r.ch)) out.push([`${n}: channel ${r.ch} overlaps with 1, 6 or 11.`, 0]);
    if (r.band === '2.4' && r.width > 20) out.push([`${n}: 40 MHz on 2.4 GHz takes up almost the whole band.`, 0]);
    if (r.band === '6' && r.gen < 6) out.push([`${n}: Wi-Fi ${r.gen} does not exist on 6 GHz. Choose Wi-Fi 6E or 7.`, 1]);
    if (r.width === 320 && r.gen < 7) out.push([`${n}: 320 MHz only exists from Wi-Fi 7.`, 1]);
    if (r.band === '6' && no6(p.net)) out.push([{ sec: `${n}: 6 GHz requires WPA3 or Enhanced Open. No device connects here with this security.`, pmf: `${n}: 6 GHz requires protected management frames (PMF), and they are off. No device connects here.`, h2e: `${n}: 6 GHz requires the SAE method hash-to-element (H2E), and it is off. No device connects here.` }[no6(p.net)], 1]);
    if (r.gen >= 7 && !eht(p.net) && !out.w7) { out.w7 = true; out.push(['Wi-Fi 7 needs WPA3 or Enhanced Open without transition mode, with PMF, GCMP-256 and beacon protection. Devices now fall back to Wi-Fi 6, without MLO.', 1]); }
    if (r.band === '6' && !no6(p.net)) { const help = r.rnr && r.sibs.length; if (!PSC.includes(r.ch) && !help) out.push([`${n}: channel ${r.ch} is not a PSC, and no 2.4 or 5 GHz radio with RNR tells devices about it. New devices do not find it.`, 1]); else if (!help) out.push([`${n}: only devices that search the PSC channels themselves find this radio. Apple devices do not do that. Turn on 5 GHz with RNR.`, 0]); else if (!PSC.includes(r.ch) && r.width >= 80) out.push([`${n}: channel ${r.ch} is not a PSC. At ${r.width} MHz a PSC as the main channel costs you nothing, and devices then also find it without RNR.`, 0]); }
    if (r.nss > 4) out.push([`${n}: 8x8 usually needs much more power than PoE+ (802.3at) delivers. Check the switch.`, 0]);
    if (r.ssid > 4) out.push([`${r.ap.name}: ${r.ssid} network names together cost ${(beaconAir(r) * 100).toFixed(1)}% airtime for beacons.`, 0]);
  }
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (rs[i].ap !== rs[j].ap && overlaps(rs[i], rs[j]) && link(p, rs[j], rs[i].ap.x, rs[i].ap.y, rs[i].ap.f || 0).rssi >= CCA)
    out.push([`${rs[i].ap.name} and ${rs[j].ap.name} hear each other on ${rs[i].band} GHz and share airtime there.`, 0]);
  for (const [k, s, t] of [['k', 'k', 'devices scan longer there'], ['v', 'v', 'they do not steer anyone when busy']]) if (p.net[k]) { const no = p.aps.filter(a => !a.pf && a.feat?.[s + '11'] === false).map(a => a.name); if (no.length) out.push([`802.11${s} is on, but ${no.join(', ')} ${no.length > 1 ? 'have' : 'has'} it off: ${t}.`, 0]); }
  { const no = p.aps.filter(a => !roamOf(p, a, 'ft')), yes = p.aps.length - no.length; if (yes && no.length) out.push([`802.11r is not on for all APs. Off on: ${no.map(a => a.name).join(', ')}. Roams between those and the other APs stay slow.`, 0]); }
  for (const r of rs) { const q = r.ap.pf || p.prof ? profOf(p, r.ap) : null; if (q?.ch && !q.ch[r.band].includes(r.ch)) out.push([`${r.ap.name}: channel ${r.ch} is off in the AP profile.`, 0]); }
  if (!rules(ccOf(p))['6'].size && p.aps.some(a => a.radios.some(r => r.band === '6' && r.on))) out.push([`Wi-Fi on 6 GHz is not allowed in ${ccOf(p)}, according to the country table. The 6 GHz radios stay off.`, 1]);
  { const no = p.users.filter(u => !canJoin(p.net, u)).map(u => u.name); if (no.length) out.push([`${no.length > 6 ? `${no.length} devices` : no.join(', ')} cannot connect with this security. ${p.net.sec === 'sae' ? 'WPA2/WPA3 transition lets them in.' : 'Set PMF to optional or choose another security.'}`, 1]); }
  for (const u of p.users) if (u.move === 'route' && new Set([u.f || 0, ...u.route.map(q => q.f || 0)]).size > 1 && !p.stairs?.length) out.push([`${u.name} has a route over several floors, but there are no stairs or lift.`, 1]);
  { const G = {}, at = (g, q) => g.comp[g.at(q.x, q.y)]; for (const u of p.users) if (u.move === 'route' && u.route.length) { const f = u.f || 0, g = G[f] ??= walkGrid(p, f), here = u.route.filter(q => (q.f || 0) === f), n = g.near(u.x, u.y); if (n && here.some(q => !g.can(q.x, q.y) || at(g, q) !== at(g, n))) out.push([`${u.name} cannot reach a stop of the walking route: it is outside the area or there is no door. They walk as close to it as possible.`, 0]); } }
  return out;
}
/** Een scenario zonder beeld doorrekenen, voor vergelijkingen en tests. */
function run(project, seconds, seed) { const s = new Sim(JSON.parse(JSON.stringify(project)), seed); for (let i = 0; i < seconds * 10; i++) s.step(0.1); return s; }

const RF = 8; // velden per radio in de opname: data, overhead, opnieuw, beacons, andere AP's, buren, clients, Mbps
const api = { rng, wpa3, eht, MLOS, mloOf, wideOf, nssOf, why7, skipAt, CC, UNII, SECS, ccOf, rules, legal, partsOf, permit, cacOf, canJoin, no6, inBand, beaconAir, why6, sleepOf, around, crosses, spread, RF, hang, ANT, antOf, seeOf, seen, tally, PSC, profOf, roamOf, setRoam, WIFI, devOf, wifiOf, areaAt, REQ, AREA_REQ, BASE_REQ, reqOf, judge, inside, thin, walkGrid, GENS, maxWidth, maxNss, has6, fitGen, phyGen, inPoly, inArea, hasArea, doorKey, rateFor, roamRule, LAST_RESORT, BANDS, WALLS, wallDb, WHY, FIELDS, STATES, ACT_KEYS, WHY_KEYS, FEATURES, GIS, MCS, giFor, MIN_SIGNAL, crosses, SLABS, LIFT, DEVICES, ACTS, CHANNELS, WIDTHS, CCA, Sim, Grid, link, noise, phyRate, airtime, mos, roamSteps, radiosOf, spectrum, overlaps, audit, run };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Roam = api;
})(typeof self !== 'undefined' ? self : this);
