/* Voorbeeldkantoor en access-pointmodellen. Verzonnen gegevens; de modellen zijn generiek, niet van een fabrikant. */
(function (root) {
'use strict';
const R = (band, ch, width, tx, gain, nss, on = true, slot = band) => ({ slot, band, on, ch, width, tx, gain, nss });
const X = () => R('5', 100, 40, 14, 4, 4, false, '5b'); // tweede 5 GHz-radio, standaard uit
const models = {
  w4:  { name: 'Generic Wi-Fi 4, 2x2',  gen: 4, radios: [R('2.4', 1, 20, 9, 3, 2), R('5', 36, 40, 14, 4, 2), R('6', 1, 80, 14, 4, 2, false), X()] },
  w5:  { name: 'Generic Wi-Fi 5, 3x3',  gen: 5, radios: [R('2.4', 1, 20, 8, 4, 3, false), R('5', 36, 40, 15, 4, 3), R('6', 1, 80, 14, 4, 2, false), X()] },
  w6:  { name: 'Generic Wi-Fi 6, 2x2',  gen: 6, radios: [R('2.4', 1, 20, 8, 3, 2, false), R('5', 36, 40, 14, 4, 2), R('6', 1, 80, 14, 4, 2, false), X()] },
  w6e: { name: 'Generic Wi-Fi 6E, 4x4', gen: 6, e: true, radios: [R('2.4', 1, 20, 8, 4, 2, false), R('5', 36, 40, 15, 5, 4), R('6', 1, 80, 17, 5, 4), X()] },
  w8:  { name: 'Generic Wi-Fi 6, 8x8',  gen: 6, radios: [R('2.4', 1, 20, 8, 4, 4, false), R('5', 36, 40, 15, 5, 8), R('6', 1, 80, 17, 5, 4, false), X()] },
  dual: { name: 'Generic dual 5 GHz, 2x 4x4', gen: 6, radios: [R('2.4', 1, 20, 8, 4, 2, false), R('5', 36, 40, 15, 5, 4), R('6', 1, 80, 17, 5, 4, false), R('5', 100, 40, 15, 5, 4, true, '5b')] },
  w7:  { name: 'Generic Wi-Fi 7, 4x4',  gen: 7, radios: [R('2.4', 1, 20, 8, 4, 2, false), R('5', 36, 40, 15, 5, 4), R('6', 1, 160, 17, 5, 4), X()] }
};
const net = { cc: 'NL', pmf: 'opt', h2e: 'both', okc: false, gcmp: true, radar: 'off', sec: 'dot1x', radius: 30, ft: false, k: false, v: false, wmm: true, n: 3, mv: 2, pmk: false, fading: 2, wan: 12, line: 300, ext24: 25, ext5: 3, H: 3.5, slab: 'beton', tau: 50, cut: 75 };
const W = (type, x1, y1, x2, y2) => ({ type, x1, y1, x2, y2 });
// Wand met deuren: rij(type, y, van, tot, [deurposities])
const rij = (type, y, a, b, doors) => { const o = []; let x = a; for (const d of doors) { o.push(W(type, x, y, d, y), W('deur', d, y, d + 1, y)); x = d + 1; } o.push(W(type, x, y, b, y)); return o; };
const ap = (id, name, x, y, ch5, ch24) => { const m = JSON.parse(JSON.stringify(models.w6)); m.radios[0].ch = ch24; m.radios[1].ch = ch5; return { id, name, x, y, h: 2.7, model: 'w6', gen: 6, radios: m.radios }; };
const P = (id, name, device, x, y, activity, move, route = []) => ({ id, name, device, x, y, activity, move, route, speed: 1.3 });
/** Geeft iedereen met een laptop ook een smartphone met achtergronddata. */
const phones = p => { p.users.push(...p.users.filter(u => u.device === 'laptop').map(u => ({ ...u, id: u.id + 's', name: u.name + ' (smartphone)', device: 'phone', activity: 'bg', with: u.id, route: [] }))); return p; };
const office = () => phones(plain());
const plain = () => ({
  v: 2, name: 'Sample office', w: 42, h: 24, floors: [{ id: 'f0', name: 'Ground floor', x: 0, y: 0, w: 42, h: 24, src: null }], stairs: [], models: {}, net: { ...net },
  walls: [
    W('buiten', 1, 1, 41, 1), W('buiten', 41, 1, 41, 23), W('buiten', 41, 23, 1, 23), W('buiten', 1, 23, 1, 1),
    ...rij('gips', 10, 1, 41, [5, 14, 22, 30, 37]), ...rij('gips', 13.5, 1, 17, [6, 14]), ...rij('gips', 13.5, 23, 41, [25, 34]),
    W('gips', 11, 1, 11, 10), W('glas', 19, 1, 19, 10), W('glas', 26, 1, 26, 10), W('gips', 34, 1, 34, 10),
    W('gips', 12, 13.5, 12, 23), W('gips', 30, 13.5, 30, 23),
    W('beton', 17, 13.5, 23, 13.5), W('beton', 23, 13.5, 23, 19), W('beton', 23, 19, 17, 19), W('beton', 17, 19, 17, 13.5)
  ],
  aps: [ap('a1', 'AP-1', 6, 5.5, 36, 1), ap('a2', 'AP-2', 20, 21, 52, 6), ap('a3', 'AP-3', 36, 6, 100, 11)],
  users: [
    P('u1', 'Sanne de Wit', 'phone', 4, 11.7, 'voip', 'route', [{ x: 39, y: 11.7 }, { x: 36, y: 18 }, { x: 39, y: 11.7 }, { x: 4, y: 11.7 }]),
    P('u2', 'Daan Bakker', 'laptop', 8, 7, 'teams', 'route', [{ x: 28, y: 6 }, { x: 8, y: 7 }]),
    P('u3', 'Fatima El Amrani', 'laptop', 21.5, 4, 'teams', 'still'), P('u4', 'Joris van Dijk', 'laptop', 23.5, 4, 'teams', 'still'), P('u5', 'Mei Chen', 'laptop', 22.5, 6.5, 'teams', 'still'),
    P('u6', 'Bram Jansen', 'laptop', 4, 4, 'mail', 'still'), P('u7', 'Lotte Visser', 'laptop', 14, 17, 'web', 'still'), P('u8', 'Youssef Benali', 'phone', 27, 17, 'mix', 'free'),
    P('u9', 'Emma Smit', 'sticky', 33, 16, 'voip', 'free'), P('u10', 'Pieter de Groot', 'laptop', 37, 4, 'mail', 'still'), P('u11', 'Noor Hendriks', 'phone', 8, 18, 'web', 'free'), P('u12', 'Ruben Mulder', 'legacy', 15, 5, 'voip', 'free')
  ]
});
/** Zelfde kantoor met een tweede verdieping, een trap in de gang en een lift. */
function office2() {
  const p = plain(); p.name = 'Sample with floors';
  p.floors.push({ id: 'f1', name: 'First floor', x: 0, y: 0, w: 42, h: 24, src: null });
  p.walls = p.walls.filter(w => !(w.type === 'beton' && w.y1 === 13.5 && w.y2 === 13.5)); // liftdeuren aan de gangzijde
  p.walls.push(W('beton', 17, 13.5, 19.5, 13.5), W('deur', 19.5, 13.5, 20.5, 13.5), W('beton', 20.5, 13.5, 23, 13.5));
  const up = [...p.walls.filter(w => w.type === 'buiten' || w.type === 'beton' || (w.x1 > 18 && w.x2 < 21 && w.y1 === 13.5 && w.y2 === 13.5)), ...rij('gips', 10, 1, 41, [8, 22, 34]), W('glas', 14, 1, 14, 10), W('glas', 28, 1, 28, 10)];
  p.walls.push(...up.map(w => ({ ...w, f: 1 })));
  p.aps.push({ ...ap('a4', 'AP-4', 8, 17, 44, 6), f: 1 }, { ...ap('a5', 'AP-5', 33, 17, 108, 1), f: 1 });
  p.stairs = [{ id: 's1', kind: 'trap', x: 2.5, y: 11.7, lo: 0, hi: 1 }, { id: 's2', kind: 'lift', x: 20, y: 16, lo: 0, hi: 1 }];
  p.users[0].route = [{ x: 14, y: 11.7, f: 0 }, { x: 36, y: 17, f: 1 }, { x: 5, y: 18, f: 1 }, { x: 4, y: 11.7, f: 0 }];
  p.users.push({ ...P('u13', 'Hanna Kuipers', 'laptop', 30, 16, 'teams', 'still'), f: 1 }, { ...P('u14', 'Koen van Leeuwen', 'laptop', 10, 19, 'web', 'still'), f: 1 }, { ...P('u15', 'Aicha Yilmaz', 'phone', 20, 5, 'voip', 'free'), f: 1 });
  return phones(p);
}
const api = { models, net, office, office2 };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamSample = api;
})(typeof self !== 'undefined' ? self : this);
