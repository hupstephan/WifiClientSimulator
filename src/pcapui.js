/* Venster voor de opname van één client: live meekijken, filteren, frames openen en de analyse per keer verbinden of roamen.
   app: wat het venster van de rest nodig heeft (zie app.js). */
(function (root) {
'use strict';
const C = root.RoamPcap, ROW = 28, $ = id => document.getElementById(id);
const PART = { auth: 'Authentication', sae: 'SAE exchange (WPA3)', assoc: 'Association', eap: '802.1X login', key: '4-way handshake', wait: 'Sent again and waiting' };
/** Wat een soort frame doet, in gewone taal. */
const WHAT = {
  beacon: 'An AP sends a beacon about 10 times per second. In it, it tells its name, its channel and what it can do.', fils: 'A short message on 6 GHz, every 20 ms, so that clients find the AP faster than with beacons only.',
  preq: 'The client asks if there is an AP on this channel.', pres: 'The AP answers the client. It contains almost the same as a beacon.', auth: 'The first contact. With Open System nothing is checked yet; that comes later.', sae: 'WPA3 checks the password here. Nobody who listens in can guess the password from this.',
  fta: '802.11r: client and new AP exchange random numbers right away. That is why the 4-way handshake is not needed afterwards.', deauth: 'One side ends the connection.', areq: 'The client asks to join and tells what it can do.', ares: 'The AP answers whether the client may join.', rreq: 'The client asks to move from its old AP to this one. This is the roam.', rres: 'The AP answers whether the client may move here.',
  eap: 'Login with the RADIUS server. Every question and answer goes through the AP to the server and back.', key: 'The 4-way handshake. AP and client make the encryption keys together. Without 802.11r this is needed at every roam.', nreq: '802.11k: the client asks its AP for a list of APs nearby.', nres: '802.11k: the AP gives the list, so the client does not have to search all channels.', breq: '802.11v: the AP asks the client to go to another AP.', bres: '802.11v: the client answers the AP.',
  data: 'Normal traffic. The content is encrypted. Only a sample of the data is recorded.', nul: 'An empty message. With it, the client tells the AP that it is away for a moment, or back.'
};
root.RoamPcapUI = app => {
  const { esc, nl } = app; let cap = null, F = { groups: new Set() }, view = 'list', pick = null, rows = [], seenRev = -1, seenKey = '', follow = true, big = false, open = false, lastDraw = 0, note = '';
  const box = $('pcap'), tr = s => app.t(s), clock = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(Math.floor(t * 1000 + 1e-6) % 60000 / 1000).toFixed(3).padStart(6, '0')}`, snapOf = f => f.r >= 0 ? cap.snaps[f.r].c : null, ms = v => v == null ? '–' : v >= 1000 ? nl(v / 1000, 1) + ' s' : nl(v, v < 10 && v % 1 ? 1 : 0) + ' ms';
  box.innerHTML = `<header class="pch"><b id="pct"></b><span id="pcs" role="status"></span><span class="pcb" id="pcb"></span></header><div class="pcf" id="pcf"></div>
    <div class="pcm"><div class="pcl" id="pcl"><div class="pcr pchd" role="row"><span>Time</span><span>After</span><span>Channel</span><span>dBm</span><span>AP</span><span>Kind</span><span>What happens</span></div><div id="pcv" tabindex="0" aria-label="Frames"><div id="pcx"></div></div><p id="pce" hidden></p></div><div class="pcd" id="pcd" hidden></div><div class="pca" id="pca" hidden></div></div>`;
  const list = $('pcv'), inner = $('pcx');
  const start = id => { const sim = app.sim(); if (cap?.on) cap.stop(); if (sim.tap) sim.tap = null; cap = new C.Capture(sim, id); if (!cap.dev) { cap = null; return; } sim.tap = cap; F = { groups: new Set() }; pick = null; follow = true; view = 'list'; note = ''; app.live(); show(); app.pane(); };
  const stop = () => { if (cap?.on) cap.stop(); const s = app.sim(); if (s?.tap === cap) s.tap = null; draw(true); app.pane(); };
  const show = () => { open = true; box.hidden = false; const st = $('stage').getBoundingClientRect(); if (!box.style.top && st.width > 700) { box.style.left = st.left + 16 + 'px'; box.style.width = Math.min(1100, st.width - 32) + 'px'; } box.classList.toggle('big', big); draw(true); };
  const hide = () => { open = false; box.hidden = true; };

  function head() {
    $('pct').textContent = cap ? cap.name : ''; const n = cap.L.length, on = cap.on; $('pcs').innerHTML = `${on ? `<i class="rec${app.running() ? ' go' : ''}"></i>` : ''}<span>${on ? app.running() ? 'Recording' : 'Recording, simulation is paused' : cap.full ? `Stopped, because ${nl(C.MAX)} frames is the maximum` : 'Stopped'}</span><span>${nl(n)} frames</span><span>${app.clock((cap.end ?? cap.now) - cap.t0)}</span>`;
    const b = [...on ? [['stop', 'Stop pcap', 'main'], ...app.running() ? [] : [['play', 'Play']], ['again', 'Connect again', '', 'The client leaves the AP and connects again, so you see the whole login']] : [['rec', 'Record again', 'main']], ...n && !on ? [['save', 'Download .pcap', '', 'Opens in Wireshark']] : [], ['big', big ? 'Smaller' : 'Larger'], ['close', '✕', '', 'Close']].map(([k, t, c, h]) => `<button data-pc="${k}" class="${c || ''}"${h ? ` title="${h}" aria-label="${k === 'close' ? h : t}"` : ''}>${t}</button>`).join(''); if ($('pcb')._h !== b) { $('pcb').innerHTML = b; $('pcb')._h = b; }
  }
  /** Filterbalk: soorten als knoppen, daarnaast wat je uit een frame hebt aangeklikt. */
  function bar() {
    const cnt = {}; for (const f of cap.L) { const g = C.KINDS[f.k][1]; cnt[g] = (cnt[g] || 0) + 1; } const own = [F.kind && ['kind', C.KINDS[F.kind][0]], F.ap && ['ap', F.ap], F.ch && ['ch', `${F.ch.split('/')[0]} GHz, channel ${F.ch.split('/')[1]}`], F.ev != null && ['ev', evName(cap.ev[F.ev])], F.from != null && ['from', `${clock(F.from)} – ${clock(F.to)}`]].filter(Boolean), any = own.length || F.groups.size || F.text || F.retry;
    const tabs = `<div class="seg" role="group" aria-label="View"><button data-pv="list" aria-pressed="${view === 'list'}">Frames</button><button data-pv="an" aria-pressed="${view === 'an'}">Analysis</button></div>`, h = tabs + (view === 'an' ? '' : `<input id="pcq" type="search" placeholder="Search, for example AP-2 or key" aria-label="Search in the frames" autocomplete="off">${`<button data-pj aria-pressed="${join()}">Only connecting and roaming</button>`}<div class="pcg">${Object.entries(C.GROUPS).filter(([g]) => cnt[g] || F.groups.has(g)).map(([g, n]) => `<button data-pg="${g}" class="k-${g}" aria-pressed="${F.groups.has(g)}"><i></i>${n} <small>${nl(cnt[g] || 0)}</small></button>`).join('')}<button data-pr aria-pressed="${!!F.retry}">Sent again</button></div>${own.length ? `<div class="pcg own">${own.map(([k, t]) => `<button data-px="${k}" title="Remove this filter"><span class="raw">${esc(t)}</span> ✕</button>`).join('')}</div>` : ''}<span class="pcn">${any ? `${nl(rows.length)} of ${nl(cap.L.length)} frames <button class="lnk" data-px="all">Show all</button>` : ''}</span>`);
    const e = $('pcf'); if (e._h === h) return; const q = $('pcq'), foc = document.activeElement === q, at = q?.selectionStart; const act = document.activeElement?.closest?.('#pcf button')?.outerHTML.match(/data-p\w+(="[^"]*")?/)?.[0]; e._h = h; e.innerHTML = h; const n = $('pcq'); if (n) { n.value = F.text || ''; if (foc) { n.focus(); n.setSelectionRange(at, at); } } if (act) e.querySelector(`[${act}]`)?.focus();
  }
  const LINK = ['probe', 'auth', 'assoc', 'eap', 'key', 'help', 'power'], join = () => F.groups.size === LINK.length && LINK.every(g => F.groups.has(g));
  const evName = e => e.kind === 'roam' ? `${e.from.ap} → ${e.to.ap}` : e.kind === 'assoc' ? `→ ${e.to.ap}` : `${e.from?.ap || ''}`;
  function sift() { rows = C.filter(cap, { ...F, tr }); }
  function paint() {
    const top = list.scrollTop, h = list.clientHeight, a = Math.max(0, Math.floor(top / ROW) - 8), b = Math.min(rows.length, Math.ceil((top + h) / ROW) + 8); inner.style.height = rows.length * ROW + 'px'; let o = '';
    for (let i = a; i < b; i++) { const f = rows[i], c = snapOf(f), p = rows[i - 1], K = C.KINDS[f.k], d = p ? (f.t - p.t) * 1000 : null; o += `<div class="pcr k-${K[1]}${f === pick ? ' on' : ''}${f.miss ? ' miss' : ''}" style="top:${i * ROW}px" data-pi="${i}"><span>${clock(f.t)}</span><span>${d == null ? '' : '+' + ms(d)}</span><span data-f="ch">${c?.band || f.band}/${f.ch}</span><span>${f.rssi ?? ''}</span><span data-f="ap" class="raw">${f.up ? '→ ' : c ? '← ' : ''}${esc(c?.ap || (f.k === 'preq' ? '?' : ''))}</span><span data-f="kind" class="raw"><i></i>${K[0]}</span><span>${esc(f.info)}</span></div>`; }
    if (inner._h !== o) { inner.innerHTML = o; inner._h = o; }
    const e = $('pce'); e.hidden = rows.length > 0; if (!rows.length) { const t = cap.L.length ? 'No frames with this filter.' : cap.on && !app.running() ? 'The simulation is paused. Click Play, then the frames appear here.' : cap.on ? 'Waiting for the first frames…' : 'Nothing was recorded.'; if (e.textContent !== t && e._t !== t) { e._t = t; e.textContent = t; } }
  }
  function detail() {
    const e = $('pcd'); e.hidden = !pick || view !== 'list'; $('pcl').classList.toggle('few', !e.hidden); if (e.hidden) { e._f = null; return; } if (e._f === pick) return; e._f = pick; const f = pick, q = C.build(cap, f), c = snapOf(f), K = C.KINDS[f.k];
    const hex = []; for (let i = 0; i < q.b.length; i += 16) { const w = q.b.slice(i, i + 16); hex.push(i.toString(16).padStart(4, '0') + '  ' + w.map(v => v.toString(16).padStart(2, '0')).join(' ').padEnd(48) + '  ' + w.map(v => v > 31 && v < 127 ? String.fromCharCode(v) : '.').join('')); }
    e.innerHTML = `<div class="ttl"><h3 class="raw">${K[0]}</h3><button data-pc="shut" aria-label="Close details" title="Close details">✕</button></div><p>${WHAT[f.k]}</p><p class="note">${esc(f.info)}</p>
      <div class="row"><button data-po="kind">Only this kind</button>${c ? `<button data-po="ap">Only ${esc(c.ap)}</button>` : ''}<button data-po="ch">Only this channel</button>${f.g != null ? '<button data-po="ev">Everything that belongs to this</button>' : ''}<button data-po="near">1 second around it</button>${app.canSeek(f.t) ? '<button data-po="map">Show on the map</button>' : ''}</div>
      ${q.T.map(([n, L], i) => `<details${i < 2 || /RNR|802\.11r|Multi|switch|EAPOL/.test(n) ? ' open' : ''}><summary>${esc(n)}</summary><table class="sum">${L.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table></details>`).join('')}
      <details><summary>Bytes (${q.len})</summary><pre class="raw">${esc(hex.join('\n'))}</pre></details><p class="note">Filter in Wireshark: <code class="raw">${esc(K[3])}</code></p>`; e.scrollTop = 0;
  }

  /* ---------- analyse ---------- */
  function analysis() {
    const e = $('pca'); e.hidden = view !== 'an'; $('pcl').hidden = view === 'an'; if (e.hidden) return; const E = cap.ev, R = E.filter(v => v.kind === 'roam'), avg = R.length ? R.reduce((a, b) => a + b.total, 0) / R.length : null;
    const st = (n, v, c = '') => `<div>${n}<b class="${c}">${v}</b></div>`, seen = new Map(); for (const f of cap.L) if (f.k === 'beacon' && f.r >= 0) { const q = seen.get(f.r) || { n: 0, s: 0 }; q.n++; q.s += f.rssi ?? 0; seen.set(f.r, q); }
    const yes = (v, bad) => v == null ? '–' : `<span class="${v ? 'good' : bad ? 'mid' : ''}">${v ? 'yes' : 'no'}</span>`, S = [...seen].map(([r, q]) => ({ c: cap.snaps[r].c, ...q })), uniq = new Map(); for (const q of S.sort((a, b) => b.n - a.n)) if (!uniq.has(q.c.id)) uniq.set(q.c.id, q);
    const h = `<div class="stats">${st('Roams', R.length)}${st('Average interruption', ms(avg), avg == null ? '' : grade(avg))}${st('Longest interruption', ms(R.length ? Math.max(...R.map(v => v.total)) : null), R.length ? grade(Math.max(...R.map(v => v.total))) : '')}${st('Beacons', nl(S.reduce((a, b) => a + b.n, 0)))}</div>
      <h3>Connecting and roaming</h3>${E.length ? E.slice().reverse().map(card).join('') : `<p>${cap.on ? 'No roam yet. Let the client walk, or click Connect again to see the login.' : 'The client did not connect or roam during this recording.'}</p>`}
      <h3>What the APs tell in their beacons</h3>${uniq.size ? `<div class="pct"><table class="sum"><tr><th>AP</th><th>Channel</th><th>Signal</th><th>RNR</th><th>802.11r</th><th>802.11k</th><th>802.11v</th><th>Beacons</th></tr>${[...uniq.values()].map(q => `<tr><td class="raw">${esc(q.c.ap)}</td><td>${q.c.band} GHz, ${q.c.ch}</td><td>${nl(q.s / q.n)} dBm</td><td>${q.c.rnr ? yes(true) : q.c.wantRnr ? yes(false, true) : '–'}</td><td>${yes(q.c.r11, true)}</td><td>${yes(q.c.k11, true)}</td><td>${yes(q.c.v11)}</td><td>${nl(q.n)}</td></tr>`).join('')}</table></div><p class="note">RNR is only in beacons on 2.4 and 5 GHz of an AP that also has 6 GHz. A dash means: does not apply here.</p>` : '<p>No beacons yet.</p>'}`;
    if (e._h !== h) { const y = e.scrollTop; e._h = h; e.innerHTML = h; e.scrollTop = y; }
  }
  const grade = v => v <= 50 ? 'good' : v <= 150 ? 'mid' : 'bad';
  function card(e) {
    const where = v => v ? `<span class="raw">${esc(v.ap)}</span> (${v.band} GHz, ${v.ch})` : '', go = `<div class="row"><button data-pe="${e.n}">Show these frames</button>${app.canSeek(e.t1) ? `<button data-pm="${e.t1}">Show on the map</button>` : ''}</div>`, T = [];
    if (e.kind === 'leave') return `<section class="pcc"><h4><span>${clock(e.t1)}</span> <span>Client left on request</span></h4></section>`;
    if (e.kind === 'drop') return `<section class="pcc"><h4><span>${clock(e.t1)}</span> <span>Connection lost</span> ${where(e.from)}</h4><p>${e.radar ? 'The AP had to leave its channel because of radar.' : 'The client could not read beacons of its AP for 5 seconds.'}</p>${go}</section>`;
    if (e.kind === 'link') return `<section class="pcc"><h4><span>${clock(e.t1)}</span> <span>MLO: other band, no roam</span></h4><p>${where(e.from)} → ${where(e.to)}</p></section>`;
    if (e.kind === 'csa') return `<section class="pcc"><h4><span>${clock(e.t1)}</span> <span>Channel change (CSA)</span></h4><p>${where(e.from)} → ${where(e.to)}. The AP announced the change in its beacons, so the client moved along.</p>${go}</section>`;
    const P = [...e.parts, ...e.wait ? [{ k: 'wait', ms: e.wait }] : []], tot = e.total, W = P.reduce((a, b) => a + b.ms, 0), roam = e.kind === 'roam';
    if (roam) T.push(e.ft ? ['good', '802.11r is on: the key was ready at the new AP, so no login and no 4-way handshake.'] : e.why11r === 'ap' ? ['mid', '802.11r is off on one of these APs, so the client had to do everything again.'] : e.why11r === 'dev' ? ['mid', 'This device does not support 802.11r, so it had to do everything again.'] : ['', '802.11r does not work with this security.']); else if (!/^(open)$/.test(e.sec)) T.push(['', 'The first time, the 4-way handshake is always needed, also with 802.11r.']);
    if (roam && !e.ft && e.why11r === 'ap') T.push(['', `With 802.11r this would take about ${30 + e.wait} ms instead of ${nl(tot)} ms.`]);
    if (e.known) T.push(['good', 'The AP still knew the key (PMK caching), so no 802.1X login was needed.']);
    if (e.steer) T.push(['', '802.11v: the AP was too busy and asked the client to go.']);
    const s = e.scan; if (s) { T.push(s.k11 ? ['good', `802.11k: the AP gave ${s.near} neighbors, so the client searched only ${s.count} channels in ${ms(s.ms)}.`] : roam ? ['mid', `Without 802.11k the client searched ${s.count} channels by itself in ${ms(s.ms)}.`] : ['', `The client searched ${s.count} channels in ${ms(s.ms)}.`]);
      if (s.six.length) T.push(['good', `RNR: from 2.4 or 5 GHz the client heard on which channel the 6 GHz radio of ${s.six.length > 3 ? `${s.six.length} APs` : s.six.join(', ')} is.`]); if (s.psc) T.push(['mid', `RNR is off on an AP, so the client had to search ${s.psc} PSC channels on 6 GHz.`]); if (s.lost.length) T.push(['bad', `Not found on 6 GHz: ${s.lost.join(', ')}. RNR is off and this is not a PSC channel.`]); }
    if (e.mlo) T.push(['good', 'Wi-Fi 7: connected with several bands at once (MLO).']);
    return `<section class="pcc"><h4><span>${clock(e.t1 - tot / 1000)}</span> <span>${roam ? 'Roam' : 'New connection'}</span> ${roam ? where(e.from) + ' → ' : ''}${where(e.to)}<b class="${roam ? grade(tot) : ''}">${ms(tot)}</b></h4>${roam && e.sig ? `<p class="note">Signal ${e.sig[0]} dBm at the old AP, ${e.sig[1]} dBm at the new AP.</p>` : ''}
      <div class="pcbar" aria-hidden="true">${P.map(p => `<i class="k-${p.k === 'sae' ? 'auth' : p.k}" style="width:${p.ms / W * 100}%"></i>`).join('')}</div><table class="sum"><tr><th>Step</th><th>Frames</th><th>Time</th></tr>${P.map(p => `<tr><td><i class="dotk k-${p.k === 'sae' ? 'auth' : p.k}"></i>${PART[p.k]}</td><td>${p.n || ''}</td><td>${ms(p.ms)}</td></tr>`).join('')}</table>${T.map(([c, t]) => `<p class="pcp ${c}">${t}</p>`).join('')}${go}</section>`;
  }

  function draw(all) {
    if (!cap || !open) return; head(); const key = JSON.stringify({ ...F, groups: [...F.groups] }) + view + (pick?.i ?? ''); if (!all && cap.rev === seenRev && key === seenKey) { return; } seenRev = cap.rev; seenKey = key;
    sift(); bar(); if (view === 'an') { $('pcd').hidden = true; analysis(); return; } analysis(); detail(); paint(); if (follow && cap.on && !pick) { list.scrollTop = 1e9; paint(); }
  }
  const reveal = f => { const i = rows.indexOf(f); if (i < 0) return; const y = i * ROW, h = list.clientHeight; if (y < list.scrollTop || y > list.scrollTop + h - ROW) list.scrollTop = Math.max(0, y - h / 2); };
  const only = (k, f) => { const c = snapOf(f); if (k === 'kind') F.kind = f.k; else if (k === 'ap') { if (!c) return; F.ap = c.ap; } else if (k === 'ch') F.ch = (c?.band || f.band) + '/' + f.ch; else if (k === 'ev') F = { groups: new Set(), ev: f.g }; else if (k === 'near') F = { groups: new Set(), from: f.t - .5, to: f.t + .5 }; draw(true); reveal(f); paint(); };
  list.addEventListener('scroll', () => { follow = list.scrollTop + list.clientHeight > list.scrollHeight - ROW * 2; paint(); });
  box.addEventListener('dblclick', e => { const c = e.target.closest('[data-f]'), r = c?.closest('[data-pi]'); if (r) only(c.dataset.f, rows[+r.dataset.pi]); });
  box.addEventListener('input', e => { if (e.target.id === 'pcq') { F.text = e.target.value; draw(true); } });
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { if (pick) { pick = null; draw(true); } else hide(); return; } if (e.target === list && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const i = rows.indexOf(pick), j = Math.max(0, Math.min(rows.length - 1, i < 0 ? rows.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1))); pick = rows[j] || null; draw(true); reveal(pick); paint(); } });
  box.addEventListener('click', e => {
    const r = e.target.closest('[data-pi]'); if (r) { const f = rows[+r.dataset.pi]; pick = pick === f ? null : f; const y = list.scrollTop; draw(true); list.scrollTop = y; reveal(f); paint(); return; } const b = e.target.closest('button'), d = b?.dataset; if (!d) return; e.stopPropagation();
    if (d.pc === 'stop') stop(); else if (d.pc === 'rec') start(cap.id); else if (d.pc === 'play') { app.play(); draw(true); } else if (d.pc === 'again') { cap.again(app.sim()); if (!app.running()) app.play(); } else if (d.pc === 'save') save(); else if (d.pc === 'big') { big = !big; box.classList.toggle('big', big); draw(true); } else if (d.pc === 'close') { hide(); app.pane(); } else if (d.pc === 'shut') { pick = null; draw(true); }
    else if (d.pv) { view = d.pv; if (view === 'an') pick = null; draw(true); } else if (d.pg) { F.groups.has(d.pg) ? F.groups.delete(d.pg) : F.groups.add(d.pg); draw(true); } else if ('pj' in d) { F.groups = new Set(join() ? [] : LINK); draw(true); } else if ('pr' in d) { F.retry = !F.retry; draw(true); }
    else if (d.px) { if (d.px === 'all') F = { groups: new Set() }; else { delete F[d.px]; if (d.px === 'from') delete F.to; } draw(true); if (pick) { reveal(pick); paint(); } } else if (d.po === 'map') app.seek(cap.id, pick.t); else if (d.po) only(d.po, pick); else if (d.pe) { view = 'list'; F = { groups: new Set(), ev: +d.pe }; follow = false; draw(true); list.scrollTop = 0; paint(); } else if (d.pm) app.seek(cap.id, +d.pm);
  });
  // slepen aan de kop
  const hd = box.querySelector('.pch'); hd.addEventListener('pointerdown', e => { if (big || e.target.closest('button') || innerWidth < 700) return; const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; hd.setPointerCapture(e.pointerId); const mv = q => { box.style.left = Math.max(0, Math.min(innerWidth - 120, q.clientX - x)) + 'px'; box.style.top = Math.max(0, Math.min(innerHeight - 60, q.clientY - y)) + 'px'; box.style.bottom = 'auto'; }, up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); }; hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); });
  const save = () => app.save(cap.name.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'client', C.toPcap(cap));
  return {
    /** Knoppen in het paneel van een client. */
    buttons(id) { const mine = cap?.id === id; return `<div class="row pcrow">${mine && cap.on ? `<button data-act="pcstop" class="main">Stop pcap</button><button data-act="pcview">View pcap</button>` : `<button data-act="pcrec">${'<i class="rec"></i>'}Record pcap</button>${cap ? `<button data-act="pcview">View pcap${mine ? '' : ` of ${esc(cap.name)}`}</button>` : ''}`}</div>`; },
    start, stop, show() { if (cap) show(); }, hide, get cap() { return cap; }, get open() { return open; },
    /** Er is een nieuwe simulatie: deze opname is klaar. */
    detach() { if (cap?.on) { cap.stop(); draw(true); } },
    frame(now) { if (open && now - lastDraw > 250) { lastDraw = now; const on = cap.on; draw(); if (cap.full && !cap.told) { cap.told = true; stop(); } } }
  };
};
})(self);
