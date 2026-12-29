/* Kant-en-klare gebouwen om mee te beginnen: een woning, een kantoor met twee verdiepingen en een school. Alles is verzonnen. */
(function (root) {
'use strict';
const S = typeof module !== 'undefined' && module.exports ? require('./sample.js') : root.RoamSample;
const clone = o => JSON.parse(JSON.stringify(o));
const W = (type, x1, y1, x2, y2, f = 0) => ({ type, x1, y1, x2, y2, f });
/** Wand van a tot b met openingen [van, tot, soort]; hor: op hoogte c, anders op breedte c. Een getal is een deur van 1 m. */
function wall(type, hor, c, a, b, holes = [], f = 0) {
  const o = [], add = (t, p, q) => { if (q - p > .001) o.push(hor ? W(t, p, c, q, c, f) : W(t, c, p, c, q, f)); }; let x = a;
  for (const h of holes) { const [p, q, t] = Array.isArray(h) ? h : [h, h + 1, 'deur']; add(type, x, p); add(t, p, q); x = q; }
  add(type, x, b); return o;
}
const H = (type, y, a, b, holes, f) => wall(type, true, y, a, b, holes, f), V = (type, x, a, b, holes, f) => wall(type, false, x, a, b, holes, f);
const win = (...p) => p.map(([a, b]) => [a, b, 'hr']);
const ap = (i, model, x, y, ch5, o = {}) => { const m = clone(S.models[model]); m.radios.find(r => r.band === '5').ch = ch5; m.radios.find(r => r.band === '2.4').ch = o.ch24 || [1, 6, 11][i % 3]; if (o.on24) m.radios.find(r => r.band === '2.4').on = true; m.radios.find(r => r.band === '6').ch = [5, 37, 69, 21, 53, 85][i % 6]; return { id: 't' + (i + 1), name: o.name || 'AP-' + (i + 1), x, y, f: o.f || 0, h: o.h || 2.7, model, gen: m.gen, e: !!m.e, radios: m.radios }; };
const FIRST = 'Emma Noah Julia Sem Mila Liam Tess Finn Sara Levi Zoë Luuk Nora Daan Yara Milan Eva Adam Lotte Bram Fenna Sam Isa Jens Maud Thijs Lina Omar Roos Teun'.split(' '), LAST = 'Bakker,Visser,de Boer,Mulder,Smit,Jansen,Yilmaz,Vos,Peters,Hendriks,Dekker,Brouwer,de Wit,Dijkstra,Kok,Benali,Maas,Willems,Postma,Kuipers,Prins,Blom,Huisman,Schouten,van Beek,Koster,Verhoeven'.split(',');
/** Mensen toevoegen; een laptop krijgt er een smartphone met achtergronddata bij. */
function crowd() {
  const L = []; const add = (device, x, y, activity, move = 'still', f = 0, o = {}) => { const i = L.filter(u => !u.with).length, u = { id: 'p' + i, name: `${FIRST[i % FIRST.length]} ${LAST[(i * 7 + Math.floor(i / FIRST.length)) % LAST.length]}`, device, x, y, f, activity, move, route: [], speed: 1.2, ...o }; L.push(u); if (device === 'laptop' && !o.single) L.push({ ...u, id: u.id + 's', name: u.name + ' (smartphone)', device: 'phone', activity: 'bg', with: u.id, route: [] }); };
  return { L, add };
}
const base = (name, w, h, floors, net) => ({ v: 3, name, w, h, floors: floors.map((n, i) => ({ id: 'f' + i, name: n, x: 0, y: 0, w, h, src: null })), stairs: [], models: {}, net: { ...clone(S.net), ...net }, walls: [], aps: [], users: [], areas: [], labels: [] });
const area = (name, x1, y1, x2, y2, f = 0) => ({ id: 'g' + f, name, kind: 'in', f, auto: false, pts: [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }] });
const label = (t, x, y, f = 0) => ({ t, x, y, f });

/* AP's hangen in het midden van hun ruimte; hangen er twee in één ruimte, dan op een kwart en driekwart van de lengte. */
function home() {
  const p = base('Home', 14, 11, ['Ground floor'], { sec: 'sae', ft: false, k: false, v: false, wan: 10, line: 500, ext24: 30, ext5: 10, slab: 'beton' });
  p.walls = [
    ...H('buiten', 1, 1, 13, win([2.5, 6.5], [9.5, 12])), ...V('buiten', 13, 1, 10, [5.75]), ...H('buiten', 10, 1, 13, win([10, 12])), ...V('buiten', 1, 1, 10, win([2, 4], [7, 9])),
    ...H('steen', 5.5, 1, 13, [2.5, 6, 10]), ...V('steen', 8, 1, 5.5), ...V('steen', 5, 5.5, 10, [5.8]), ...H('gips', 7.1, 5, 13, [5.25, 7.3, 10]), ...V('gips', 6.6, 7.1, 10), ...V('gips', 9, 7.1, 10)
  ];
  p.labels = [label('Living room', 4.5, 3.6), label('Bedroom 1', 10.5, 3.6), label('Kitchen', 3, 8), label('Hall', 11.6, 6.3), label('Toilet', 5.8, 9), label('Bathroom', 7.8, 9), label('Bedroom 2', 11, 8.8)];
  p.aps = [ap(0, 'w6', 9, 6.3, 36, { on24: true, name: 'Router', h: 1.8 })];
  const c = crowd(); c.add('laptop', 3, 3, 'teams'); c.add('tablet', 6.5, 2.2, 'stream'); c.add('phone', 3, 7, 'web', 'free'); c.add('laptop', 11.5, 2.5, 'mail'); c.add('phone', 11.8, 8.6, 'stream');
  p.users = c.L; p.areas = [area('Home', 1, 1, 13, 10)]; return p;
}

function office() {
  const p = base('Office building', 60, 26, ['Ground floor', 'First floor'], { ft: true, k: true, v: true, line: 1000 });
  for (const f of [0, 1]) p.walls.push(
    ...H('buiten', 1, 1, 59, f ? win([3, 22], [26, 34], [38, 57]) : [...win([3, 15], [18, 23], [25, 28]), 29, 30, ...win([32, 35], [37, 42], [45, 57])], f), ...V('buiten', 59, 1, 25, win([4, 9], [17, 22]), f), ...H('buiten', 25, 1, 59, win([3, 15], [42, 46], [49, 57]), f), ...V('buiten', 1, 1, 25, win([4, 9], [17, 22]), f),
    // kern: toiletten, lift, technische ruimte en trappenhuis, op beide verdiepingen gelijk
    ...V('steen', 22, 14.5, 25, [], f), ...V('gips', 25, 16.5, 25, [], f), ...H('gips', 16.5, 22, 28, [23, 26], f), ...V('beton', 28, 14.5, 18, [], f), ...V('steen', 28, 18, 25, [], f), ...H('beton', 14.5, 28, 32, [29.5], f), ...H('beton', 18, 28, 32, [], f), ...V('beton', 32, 14.5, 18, [], f), ...V('beton', 37, 14.5, 25, [], f), ...V('beton', 41, 14.5, 25, [], f),
    ...H('gips', 14.5, 22, 28, [24.5], f), ...H('gips', 14.5, 32, 37, [34], f), ...H('beton', 14.5, 37, 41, [38.5], f), ...V('gips', 17, 14.5, 25, [], f), ...V('gips', 47, 14.5, 25, [], f));
  p.walls.push(
    ...H('gips', 11.5, 1, 17, [4, 13]), ...H('glas', 11.5, 17, 24, [20]), ...H('glas', 11.5, 36, 43, [39]), ...H('gips', 11.5, 43, 59, [46, 55]), ...V('gips', 17, 1, 11.5), ...V('glas', 24, 1, 11.5), ...V('glas', 36, 1, 11.5), ...V('gips', 43, 1, 11.5),
    ...H('gips', 14.5, 1, 22, [4, 13, 19]), ...H('gips', 14.5, 41, 59, [43.5, 52]),
    ...H('gips', 11.5, 1, 24, [5, 18], 1), ...H('glas', 11.5, 24, 36, [26, 33], 1), ...H('gips', 11.5, 36, 59, [41, 54], 1), ...V('glas', 24, 1, 11.5, [], 1), ...V('glas', 36, 1, 11.5, [], 1),
    ...H('glas', 14.5, 1, 17, [3, 8, 13.5], 1), ...H('gips', 14.5, 17, 22, [19], 1), ...V('gips', 6, 14.5, 25, [], 1), ...V('gips', 11, 14.5, 25, [], 1), ...H('glas', 14.5, 41, 47, [43.5], 1), ...H('gips', 14.5, 47, 59, [52], 1));
  p.stairs = [{ id: 's1', kind: 'trap', x: 39, y: 22.8, lo: 0, hi: 1 }, { id: 's2', kind: 'lift', x: 30, y: 16.3, lo: 0, hi: 1 }];
  for (const f of [0, 1]) p.labels.push(label('Corridor', 14.5, 13.3, f), label('Toilets', 25, 20.5, f));
  p.labels.push(label('Open office A', 9, 9.5), label('Meeting 1', 20.5, 9.5), label('Reception', 30, 9.5), label('Meeting 2', 39.5, 9.5), label('Open office B', 51, 9.5), label('Canteen', 9, 23.3), label('Kitchen', 19.5, 23.3), label('Server room', 33, 23.3), label('Storage', 44, 23.3), label('Office', 53, 23.3),
    label('Open office C', 12, 9.5, 1), label('Boardroom', 30, 9.5, 1), label('Open office D', 47, 9.5, 1), label('Focus 1', 3.5, 23.3, 1), label('Focus 2', 8.5, 23.3, 1), label('Focus 3', 14, 23.3, 1), label('Pantry', 19.5, 23.3, 1), label('Print room', 33, 23.3, 1), label('Meeting 3', 44, 23.3, 1), label('Office', 53, 23.3, 1));
  const ch = [36, 52, 100, 116, 132, 60, 124, 44, 108, 36];
  [[9, 6.25], [30, 6.25], [51, 6.25], [9, 19.75], [53, 19.75]].forEach(([x, y], i) => p.aps.push(ap(i, 'w6e', x, y, ch[i])));
  [[6.75, 6.25], [18.25, 6.25], [41.75, 6.25], [53.25, 6.25], [8.5, 19.75], [44, 19.75]].forEach(([x, y], i) => p.aps.push(ap(5 + i, 'w6e', x, y, [124, 44, 108, 36, 60, 100][i], { f: 1 })));
  [[34, 19.75, 0, 44], [39, 19.75, 0, 108], [34, 19.75, 1, 52], [39, 19.75, 1, 132]].forEach(([x, y, f, c5], i) => p.aps.push(ap(11 + i, 'w6e', x, y, c5, { f }))); // serverruimte en trappenhuis: door beton komt van buiten bijna niets binnen
  const c = crowd(), desks = (xs, ys, f, acts) => { let i = 0; for (const y of ys) for (const x of xs) c.add('laptop', x, y, acts[i++ % acts.length], 'still', f); };
  desks([4, 6.8, 13], [3.5, 8], 0, ['mail', 'web', 'teams']); desks([19, 22], [4, 7], 0, ['teams']); desks([46, 48.8, 56], [3.5, 8], 0, ['web', 'teams', 'mail']); c.add('phone', 27, 4, 'voip'); c.add('phone', 33, 4, 'web'); c.add('phone', 6, 19, 'web', 'free'); c.add('tablet', 12, 21, 'stream'); c.add('laptop', 55, 21.5, 'teams');
  desks([4, 10, 16, 21], [3.5, 8], 1, ['mail', 'web', 'teams']); desks([27, 30, 33], [5], 1, ['teams']); desks([39, 45, 51, 56], [3.5, 8], 1, ['web', 'mail', 'teams']); c.add('laptop', 3.5, 19, 'teams', 'still', 1); c.add('laptop', 14, 19, 'teams', 'still', 1); c.add('phone', 42.5, 18, 'voip', 'free', 1);
  c.add('phone', 3, 13, 'voip', 'route', 0, { route: [{ x: 38, y: 13, f: 0 }, { x: 40, y: 13, f: 1 }, { x: 57, y: 13, f: 1 }, { x: 5, y: 13, f: 1 }, { x: 3, y: 13, f: 0 }] }); c.add('sticky', 56, 13, 'voip', 'route', 0, { route: [{ x: 3, y: 13, f: 0 }, { x: 56, y: 13, f: 0 }] });
  p.users = c.L; p.areas = [area('Ground floor', 1, 1, 59, 25), area('First floor', 1, 1, 59, 25, 1)]; return p;
}

function school() {
  const p = base('School', 64, 28, ['Ground floor'], { ft: true, k: true, v: true, line: 1000 }), rooms = [1, 10, 19, 28];
  p.walls = [
    ...H('buiten', 1, 1, 63, [...win([2.5, 8.5], [11.5, 17.5], [20.5, 26.5], [30, 34]), 35, 36, ...win([38, 42], [46, 52], [55, 61])]), ...V('buiten', 63, 1, 27, win([12, 14], [18, 24])), ...H('buiten', 27, 1, 63, win([2.5, 8.5], [11.5, 17.5], [30, 42], [47, 52], [55, 61])), ...V('buiten', 1, 1, 27, win([12, 14], [18, 24])),
    ...H('steen', 11, 1, 28, [7, 16, 25]), ...H('glas', 11, 28, 44, [31, 32, 39, 40]), ...H('steen', 11, 44, 63, [46, 60]),
    ...V('steen', 10, 1, 11), ...V('steen', 19, 1, 11), ...V('steen', 28, 1, 11), ...V('steen', 44, 1, 11), ...V('steen', 53.5, 1, 11),
    ...H('steen', 15, 1, 27, [7, 16, 20.5, 24.5]), ...H('beton', 15, 27, 45, [30, 41]), ...H('steen', 15, 45, 63, [47, 60]),
    ...V('steen', 10, 15, 27), ...V('steen', 19, 15, 27), ...V('gips', 23, 15, 27), ...V('beton', 27, 15, 27), ...V('beton', 45, 15, 27), ...V('steen', 54, 15, 27)
  ];
  p.labels = [label('Classroom 1', 5.5, 9.6), label('Classroom 2', 14.5, 9.6), label('Classroom 3', 23.5, 9.6), label('Main hall', 36, 9.6), label('Classroom 4', 48.7, 9.6), label('Classroom 5', 58.2, 9.6), label('Corridor', 36, 13.3), label('Staff room', 5.5, 25.4), label('Computer room', 14.5, 25.4), label('Toilets', 21, 25.4), label('Toilets', 25, 25.4), label('Gym', 36, 25.4), label('Library', 49.5, 25.4), label('Classroom 6', 58.5, 25.4)];
  [[5.5, 6, 36], [14.5, 6, 100], [23.5, 6, 52], [36, 6, 116], [48.75, 6, 44], [58.25, 6, 108], [5.5, 21, 124], [14.5, 21, 132], [36, 21, 60], [49.5, 21, 100], [58.5, 21, 36]].forEach(([x, y, ch], i) => p.aps.push(ap(i, 'w6e', x, y, ch, i === 8 ? { h: 5 } : {})));
  const c = crowd(), room = (x, y) => { c.add('laptop', x + 1.5, y + 1.3, 'teams', 'still', 0, { single: true }); for (const dy of [3, 5, 7]) for (const dx of [2, dy > 3 ? 3 : 4.5, 7]) c.add('tablet', x + dx, y + dy, (dx + dy) % 2 ? 'web' : 'stream'); };
  room(1, 1); room(10, 1); room(19, 1); room(44.2, 1); room(53.7, 1); room(54, 15.6);
  for (const y of [18, 21, 24]) for (const x of [12, y > 18 ? 16.4 : 15, 17.5]) c.add('laptop', x, y, 'web', 'still', 0, { single: true });
  c.add('laptop', 3, 18, 'mail'); c.add('laptop', 7.5, 23.5, 'mail'); c.add('phone', 34, 5, 'web', 'free'); c.add('phone', 40, 6, 'web', 'free'); c.add('phone', 33, 20, 'bg', 'free'); c.add('tablet', 48, 19, 'web'); c.add('tablet', 52, 23.8, 'web');
  c.add('phone', 3, 13, 'voip', 'route', 0, { route: [{ x: 61, y: 13 }, { x: 3, y: 13 }] });
  p.users = c.L; p.areas = [area('School', 1, 1, 63, 27)]; return p;
}
/** Kleine bar met pooltafels voor de rondleiding: een plattegrond die stap voor stap wordt ingevuld. Tafels: [x, y, breedte, hoogte]. */
const BAR = { name: 'Bar with pool tables', w: 18, h: 13, area: [[1, 1], [17, 1], [17, 12], [1, 12]], tables: [[2.5, 2.6, 2.6, 1.4], [2.5, 5.7, 2.6, 1.4], [2.5, 8.8, 2.6, 1.4]], round: [[7.3, 3.4], [7.2, 8.6], [9.9, 9.4]], rooms: [['Pool hall', 6.9, 6.2], ['Kitchen', 14.5, 3.1], ['Storage', 14.5, 6.4], ['Toilets', 14.5, 8.7], ['Toilets', 14.5, 11]],
  walls: [...H('buiten', 1, 1, 17, win([2, 5], [7, 10], [13.5, 15.5])), ...H('buiten', 12, 1, 17, [...win([2, 6]), 8]), ...V('buiten', 1, 1, 12, win([3, 6], [8, 10.5])), ...V('buiten', 17, 1, 12), ...V('steen', 12, 1, 12, [2.5, 5.8, 8, 10.4]), ...H('gips', 5, 12, 17), ...H('gips', 7.5, 12, 17), ...H('steen', 9.75, 12, 17)] };
const LIST = { home: ['Home', 'Living room, kitchen, hall, toilet, bathroom and bedrooms, 1 router', home], office: ['Office building', '2 floors with stairs and a lift, 15 access points', office], school: ['School', 'Classrooms, main hall, gym and library, 11 access points', school] };
const api = { BAR, LIST, home, office, school };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RoamTemplates = api;
})(typeof self !== 'undefined' ? self : this);
