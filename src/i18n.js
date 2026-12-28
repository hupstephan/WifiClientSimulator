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
const kept = /^(AP|DFS|WMM|SNR|EIRP|OFDM|MIMO|MU-|BSS|Wi-Fi|WLAN|PIRE|SAE|FT|PSC|Teams|WPA|IP)/;
const exact = s => { const e = D[s]; if (e) return e[COL[lang]]; if (!/^[a-z]/.test(s)) return null; const c = D[s[0].toUpperCase() + s.slice(1)]?.[COL[lang]]; return c ? lang === 'de' || kept.test(c) ? c : c[0].toLowerCase() + c.slice(1) : null; };
const value = (v, d) => trim(v, q => { const r = d < 3 ? any(q, d + 1) : q; return r === q ? q.replace(/ and (?=\S+( \S+){0,3}$)/, ` ${AND[lang]} `) : r; });
const hit = (s, depth) => {
  const e = exact(s); if (e != null) return e; if (!/[A-Za-z]{2}/.test(s)) return null;
  for (const p of PAT) {
    if (p.n > s.length) continue; const m = p.re.exec(s); if (!m || p.n < 10 && s.length > 60) continue;
    if (m.slice(1).some(v => /[.!?] [A-Z]/.test(v) || (p.n < 12 || /must be/.test(p.k)) && v.includes(', ')) || p.k === '{} of {}' &&  !/^\d+ of \d+/.test(s) || /^\{\} from/.test(p.k) && !/\d$/.test(s)) continue; // een invulplek is nooit meer dan een zin
    return fill(D[p.k][COL[lang]], m.slice(1).map(v => value(v, depth)));
  }
  return null;
};
/** Met of zonder punt aan het eind. */
const near = (s, d) => { const e = exact(s) ?? (s.endsWith('.') && exact(s.slice(0, -1)) ? exact(s.slice(0, -1)) + '.' : hit(s, d)); if (e != null) return e; const m = /^(.*?)([.:…,]| ✓)$/s.exec(s), v = m && hit(m[1], d); return v ? v + m[2] : null; };
/** Vertaalt een tekst in zijn geheel, anders zin voor zin, anders de delen die bekend zijn. */
function any(s, depth = 0) {
  const dot = /^· (.+)$/s.exec(s); if (dot) return '· ' + any(dot[1], depth);
  const e = near(s, depth); if (e != null) return e; if (depth > 3) return s;
  const Z = s.split(/(?<=[.!?]) (?=[A-Z0-9])/); if (Z.length > 1) { const out = []; for (let i = 0; i < Z.length;) { let j = Z.length - (i ? 0 : 1), v = null; for (; j > i; j--) if ((v = near(Z.slice(i, j).join(' '), depth + 1)) != null) break; if (v == null) { v = any(Z[i], depth + 1); j = i + 1; } out.push(v); i = j; } return out.join(' '); }
  if (/( · |, | and |: |\s\()/.test(s)) { let ok = false; const out = s.split(/( · |, | and |: |\s\()/).map((q, i) => { if (i % 2) return q === ' and ' ? ` ${AND[lang]} ` : q === ': ' && lang === 'fr' ? ' : ' : q; const end = /[.):,]$/.test(q) ? q.slice(-1) : '', v = near(q, depth + 1) ?? (end && near(q.slice(0, -1), depth + 1) != null ? near(q.slice(0, -1), depth + 1) + end : null); if (v != null) ok = true; return v ?? q; }).join(''); if (ok) return out; }
  const x = /^(\d+ × )(.+)$/.exec(s); if (x) return x[1] + any(x[2], depth + 1);
  return s;
}
function t(s) {
  if (lang === 'en' || !s || !/[A-Za-z]{2}/.test(s)) return s; let v = cache.get(s); if (v !== undefined) return v;
  v = trim(s, q => { q = q.replace(/\s+/g, ' '); const r = any(q); if (r === q && near(q, 0) == null) miss.add(q); return r; }); if (cache.size > 6000) cache.clear(); cache.set(s, v); return v;
}
const api = { t, miss, seen: () => [...cache], LANGS, get lang() { return lang; }, get loc() { return LANGS[lang][1]; }, use(l) { lang = LANGS[l] ? l : 'en'; cache.clear(); } };
if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
root.RoamI18n = api;
try { api.use(localStorage.getItem(KEY) || 'en'); } catch { /* geen opslag */ }
/* Het scherm vertalen: elk stukje tekst en elk label onthoudt zijn Engelse bron. */
const REC = new WeakMap(), ATTR = ['title', 'aria-label', 'placeholder'], SKIP = '#lang,script,style';
const node = n => { const r = REC.get(n); if (r && n.data === r.out) { const o = t(r.src); if (o !== r.out) { r.out = o; n.data = o; } return; } const src = n.data, out = t(src); if (out === src && !r) { if (lang === 'en') return; } REC.set(n, { src, out }); if (out !== src) n.data = out; };
const attrs = e => { let r = REC.get(e); for (const a of ATTR) { const v = e.getAttribute(a); if (v == null) continue; const q = r?.[a], src = q && q.out === v ? q.src : v, out = t(src); if (out === src && !q) continue; r ??= {}; r[a] = { src, out }; REC.set(e, r); if (out !== v) e.setAttribute(a, out); } };
function walk(e) { if (e.nodeType === 3) { if (!e.parentElement?.closest(SKIP)) node(e); return; } if (e.nodeType !== 1 || e.closest(SKIP)) return; attrs(e); for (const q of e.querySelectorAll('[title],[aria-label],[placeholder]')) if (!q.closest(SKIP)) attrs(q); const w = document.createTreeWalker(e, 4); while (w.nextNode()) if (!w.currentNode.parentElement.closest(SKIP)) node(w.currentNode); }
new MutationObserver(L => { if (lang === 'en') return; for (const m of L) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') walk(m.target); else if (!m.target.closest(SKIP)) attrs(m.target); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
const box = document.getElementById('lang'); box.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}" lang="${k}">${v[0]}</option>`).join('');
const show = () => { box.value = lang; document.documentElement.lang = lang; walk(document.body); };
box.addEventListener('change', () => { api.use(box.value); try { localStorage.setItem(KEY, lang); } catch { /* geen opslag */ } show(); api.onchange?.(); }); show();
})(typeof self !== 'undefined' ? self : this);
