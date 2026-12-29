/* Taalkeuze. De app schrijft Engels; dit bestand vertaalt wat er op het scherm komt, met de teksten uit lang.js.
   Zo blijft de rest van de code vrij van taal: nieuwe tekst toevoegen = een regel in lang.js. */
(function (root) {
'use strict';
const D = typeof module !== 'undefined' && module.exports ? require('./lang.js') : root.RoamLang, KEY = 'roamlab-lang';
const LANGS = { en: ['English', 'en-US'], es: ['Español', 'es-ES'], nl: ['Nederlands', 'nl-NL'], de: ['Deutsch', 'de-DE'], fr: ['Français', 'fr-FR'] }, COL = { nl: 0, de: 1, es: 2, fr: 3 };
const AND = { nl: 'en', de: 'und', es: 'y', fr: 'et' };
let lang = 'en', cache = new Map(); const miss = new Set();
/** Teksten met invulplekken, de langste eerst, zodat de meest precieze past. */
const PAT = Object.keys(D).filter(k => k.includes('{}')).map(k => ({ k, n: k.replace(/\{\}/g, '').length, re: new RegExp('^' + k.split('{}').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)') + '$', 's') })).sort((a, b) => b.n - a.n);
const fill = (s, a) => { let i = 0; return s.replace(/\{(\d?)\}/g, (_, n) => a[n ? n - 1 : i++] ?? ''); };
const trim = (s, f) => { const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/); return m[2] ? m[1] + f(m[2]) + m[3] : s; };
let mine = new Set(); // namen die de gebruiker zelf intypte
const kept = /^(AP|HR|E-|DFS|WMM|SNR|EIRP|OFDM|MIMO|MU-|BSS|Wi-Fi|WLAN|PIRE|SAE|FT|PSC|Teams|WPA|IP)/;
let plain = false; // menu's en knoppen: daar staat nooit een eigen naam
const exact = s => { if (!plain && mine.has(s) || /^\uE000\d+$/.test(s)) return s; const e = D[s]; if (e) return e[COL[lang]]; if (!/^[a-z]/.test(s)) return null; const c = D[s[0].toUpperCase() + s.slice(1)]?.[COL[lang]]; return c ? lang === 'de' || kept.test(c) ? c : c[0].toLowerCase() + c.slice(1) : null; };
const value = (v, d) => trim(v, q => { const r = d < 6 ? any(q, d + 1) : q; return r === q ? q.replace(/ and (?=\S+( \S+){0,3}$)/, ` ${AND[lang]} `) : r; });
const hit = (s, depth) => {
  const e = exact(s); if (e != null) return e; if (!/[A-Za-z]{2}/.test(s)) return null;
  for (const p of PAT) {
    if (p.n > s.length) continue; const m = p.re.exec(s); if (!m || p.n < 10 && s.length > 60) continue;
    if (m.slice(1).some(v => /[.!?] [A-Z0-9]/.test(v) || (p.n < 12 || /must be/.test(p.k)) && v.includes(', ')) || p.k === '{} of {}' &&  !/^\d+ of \d+/.test(s) || /^\{\} from/.test(p.k) && !/\d$/.test(s)) continue; // een invulplek is nooit meer dan een zin
    return fill(D[p.k][COL[lang]], m.slice(1).map(v => value(v, depth)));
  }
  return null;
};
/** Met of zonder punt aan het eind. */
const near = (s, d) => { const e = exact(s) ?? (s.endsWith('.') && exact(s.slice(0, -1)) ? exact(s.slice(0, -1)) + '.' : hit(s, d)); if (e != null) return e; const m = /^(.*?)([.:…,]| ✓)$/s.exec(s), v = m && hit(m[1], d); return v ? v + m[2] : null; };
/** Vertaalt een tekst in zijn geheel, anders zin voor zin, anders de delen die bekend zijn. */
function any(s, depth = 0) {
  const dot = /^· (.+)$/s.exec(s); if (dot) return '· ' + any(dot[1], depth);
  const e = near(s, depth); if (e != null) return e; if (depth > 6) return s;
  const Z = s.split(/(?<=[.!?]) (?=[A-Z0-9])/); if (Z.length > 1) { const out = []; for (let i = 0; i < Z.length;) { let j = Z.length - (i ? 0 : 1), v = null; for (; j > i; j--) if ((v = near(Z.slice(i, j).join(' '), depth + 1)) != null) break; if (v == null) { v = any(Z[i], depth + 1); j = i + 1; } out.push(v); i = j; } return out.join(' '); }
  const x0 = /^(\d+ ?× )([^,]+)$/.exec(s); if (x0) return x0[1] + any(x0[2], depth + 1);
  // van buiten naar binnen splitsen: eerst op komma's (niet tussen haakjes), daarna op de kleinere tekens
  for (const [re, sep] of [[/ · /, ' · '], [/, (?![^()]*\))/, ', '], [/: /, lang === 'fr' ? ' : ' : ': '], [/ (?=\()/, ' '], [/ and /, ` ${AND[lang]} `]]) { if (!re.test(s)) continue; const q = s.split(re), v = q.map(w => any(w, depth + 1)); if (v.some((w, i) => w !== q[i])) return v.join(sep); }
  const par = /^\((.+)\)$/.exec(s); if (par) return '(' + any(par[1], depth + 1) + ')';
  return s;
}
/** Eigen namen met leestekens erin tijdelijk vervangen, zodat ze heel blijven. */
function guard(s, f) { const L = [...mine].filter(n => /[,:·(.]| and /.test(n) && s.includes(n)).sort((a, b) => b.length - a.length); if (!L.length) return f(s); L.forEach((n, i) => { s = s.split(n).join('\uE000' + i); }); return f(s).replace(/\uE000(\d+)/g, (_, i) => L[i]); }
function t(s, menu) {
  if (lang === 'en' || !s || !/[A-Za-z]{2}/.test(s)) return s; const key = menu ? '\uE001' + s : s; let v = cache.get(key); if (v !== undefined) return v; plain = !!menu;
  v = trim(s, q => { q = q.replace(/\s+/g, ' '); const r = plain ? any(q) : guard(q, any); if (r === q && near(q, 0) == null) miss.add(q); return r; }); if (cache.size > 6000) cache.clear(); cache.set(key, v); plain = false; return v;
}
let show = () => {};
const api = { t, miss, seen: () => [...cache], LANGS, get lang() { return lang; }, get loc() { return LANGS[lang][1]; }, own(L) { if (L.length !== mine.size || L.some(v => !mine.has(v))) { mine = new Set(L); cache.clear(); if (root.document) show(); } }, use(l) { lang = LANGS[l] ? l : 'en'; cache.clear(); } };
if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
root.RoamI18n = api;
try { api.use(localStorage.getItem(KEY) || 'en'); } catch { /* geen opslag */ }
/* Het scherm vertalen: elk stukje tekst en elk label onthoudt zijn Engelse bron. */
const REC = new WeakMap(), ATTR = ['title', 'aria-label', 'placeholder'], SKIP = '#lang,script,style,.raw', MENU = '#tabs,#views,.subs,header,#export,#legend,.tools .menu', inMenu = n => !!(n.nodeType === 3 ? n.parentElement : n)?.closest(MENU);
const node = n => { const r = REC.get(n); if (r && n.data === r.out) { const o = t(r.src, inMenu(n)); if (o !== r.out) { r.out = o; n.data = o; } return; } const src = n.data, out = t(src, inMenu(n)); if (out === src && !r) { if (lang === 'en') return; } REC.set(n, { src, out }); if (out !== src) n.data = out; };
const attrs = e => { let r = REC.get(e); for (const a of ATTR) { const v = e.getAttribute(a); if (v == null) continue; const q = r?.[a], src = q && q.out === v ? q.src : v, out = t(src, inMenu(e)); if (out === src && !q) continue; r ??= {}; r[a] = { src, out }; REC.set(e, r); if (out !== v) e.setAttribute(a, out); } };
function walk(e) { if (e.nodeType === 3) { if (!e.parentElement?.closest(SKIP)) node(e); return; } if (e.nodeType !== 1 || e.closest(SKIP)) return; attrs(e); for (const q of e.querySelectorAll('[title],[aria-label],[placeholder]')) if (!q.closest(SKIP)) attrs(q); const w = document.createTreeWalker(e, 4); while (w.nextNode()) if (!w.currentNode.parentElement.closest(SKIP)) node(w.currentNode); }
new MutationObserver(L => { if (lang === 'en') return; for (const m of L) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') walk(m.target); else if (!m.target.closest(SKIP)) attrs(m.target); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
/* Taalkeuze met getekende vlaggen: vlag-emoji's werken niet op Windows. De naam van de taal staat in het tekstje bij de muis en voor schermlezers. */
const bars = (a, up) => a.map(([c, x, w]) => up ? `<rect x="${x}" width="${w}" height="20" fill="${c}"/>` : `<rect y="${x}" width="30" height="${w}" fill="${c}"/>`).join('');
const FLAG = {
  en: '<rect width="30" height="20" fill="#012169"/><path d="M0 0l30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" stroke-width="1.5"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6.6"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="4"/>',
  es: bars([['#aa151b', 0, 20], ['#f1bf00', 5, 10]]), nl: bars([['#ae1c28', 0, 7], ['#fff', 6.67, 7], ['#21468b', 13.33, 6.67]]), de: bars([['#000', 0, 7], ['#d00', 6.67, 7], ['#ffce00', 13.33, 6.67]]), fr: bars([['#002654', 0, 10], ['#fff', 10, 10], ['#ce1126', 20, 10]], true)
};
const flag = k => `<svg viewBox="0 0 30 20" aria-hidden="true">${FLAG[k]}</svg>`, box = document.getElementById('lang'), top = box.querySelector('summary'), menu = box.querySelector('.menu');
menu.innerHTML = Object.entries(LANGS).map(([k, v]) => `<button type="button" data-lang="${k}" lang="${k}" title="${v[0]}" aria-label="${v[0]}">${flag(k)}</button>`).join('');
show = () => { top.innerHTML = flag(lang); top.title = LANGS[lang][0]; top.setAttribute('aria-label', 'Language: ' + LANGS[lang][0]); for (const b of menu.children) b.setAttribute('aria-pressed', b.dataset.lang === lang); document.documentElement.lang = lang; walk(document.body); };
menu.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b) return; api.use(b.dataset.lang); try { localStorage.setItem(KEY, lang); } catch { /* geen opslag */ } box.open = false; top.focus(); show(); api.onchange?.(); });
document.addEventListener('click', e => { if (box.open && !box.contains(e.target)) box.open = false; }); box.addEventListener('keydown', e => { if (e.key === 'Escape' && box.open) { box.open = false; top.focus(); e.stopPropagation(); } }); show();
})(typeof self !== 'undefined' ? self : this);
