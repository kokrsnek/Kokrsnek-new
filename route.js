// Trasa akce z GPX: zpracování souboru (u správce v úpravě akce), mapa, výškový profil
// a program dne do kroniky. Trasa se ukládá zjednodušená přímo do dokumentu akce.
import { esc, placeCoords, KNOWN_PLACES } from './util.js';
import { loadLeaflet } from './map.js';
import { MAPY_API_KEY } from './config.js';
import { tIcon } from './ikony.js';

const R = 6371000, rad = (x) => x * Math.PI / 180;
export const dist = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const hm = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
export const PLACE_NAMES = { bouda: 'Bouda', hastrman: 'U Hastrmana', funibrouk: 'Funibrouk', sjizdeni: 'Sjíždění' };
export const knownNear = (p, m = 500) => { for (const k of Object.keys(KNOWN_PLACES)) { const c = placeCoords(k); if (c && dist(p, c) <= m) return PLACE_NAMES[k] || k; } return ''; };

// GPX → { name, km, up, max, min, t0, t1, pts: "lat,lng,ele;…", stops: [{lat,lng,at,min,name}] }
export function parseGpx(text) {
  const x = new DOMParser().parseFromString(text, 'application/xml');
  if (x.querySelector('parsererror')) throw new Error('Soubor není platné GPX.');
  let nodes = [...x.getElementsByTagName('trkpt')];
  if (!nodes.length) nodes = [...x.getElementsByTagName('rtept')];
  const raw = nodes.map((n) => ({
    lat: +n.getAttribute('lat'), lng: +n.getAttribute('lon'),
    ele: n.getElementsByTagName('ele')[0] ? +n.getElementsByTagName('ele')[0].textContent : null,
    t: n.getElementsByTagName('time')[0] ? Date.parse(n.getElementsByTagName('time')[0].textContent) : null
  })).filter((p) => isFinite(p.lat) && isFinite(p.lng));
  if (raw.length < 2) throw new Error('V GPX není žádná trasa.');
  let m = 0;
  for (let i = 1; i < raw.length; i++) m += dist(raw[i - 1], raw[i]);
  const eles = raw.map((p) => p.ele).filter((e) => e != null && isFinite(e));
  // Stoupání počítá stejně jako hodinky (součet všech stoupání), ať čísla sedí.
  let up = 0;
  for (let i = 1; i < eles.length; i++) if (eles[i] > eles[i - 1]) up += eles[i] - eles[i - 1];
  // Zastávky: aspoň 10 minut do 60 m od jednoho bodu.
  const stops = [];
  if (raw[0].t) {
    for (let i = 0; i < raw.length;) {
      let j = i + 1;
      while (j < raw.length && dist(raw[i], raw[j]) < 60) j++;
      const dur = (raw[j - 1].t - raw[i].t) / 60000;
      if (dur >= 10) {
        const prev = stops[stops.length - 1];
        // Dvě zastávky kousek od sebe krátce po sobě (oběd, pak ještě pivo) = jedna.
        if (prev && dist(prev, raw[i]) < 300 && raw[i].t - prev.end < 40 * 60000) { prev.end = raw[j - 1].t; prev.min = Math.round((prev.end - Date.parse(prev.at)) / 60000); }
        else stops.push({ lat: +raw[i].lat.toFixed(5), lng: +raw[i].lng.toFixed(5), at: new Date(raw[i].t).toISOString(), end: raw[j - 1].t, min: Math.round(dur), name: knownNear(raw[i]) });
        i = j;
      } else i++;
    }
  }
  // Zjednodušení: bod nejvýš každých ~30 m, celkem do 700 bodů.
  const step = Math.max(30, m / 700);
  const keep = [raw[0]];
  for (const p of raw) if (dist(keep[keep.length - 1], p) >= step) keep.push(p);
  if (keep[keep.length - 1] !== raw[raw.length - 1]) keep.push(raw[raw.length - 1]);
  const nameEl = x.querySelector('trk > name, metadata > name, name');
  return {
    name: nameEl ? nameEl.textContent.trim().slice(0, 80) : '',
    km: Math.round(m / 100) / 10, up: Math.round(up),
    max: eles.length ? Math.round(Math.max(...eles)) : null, min: eles.length ? Math.round(Math.min(...eles)) : null,
    t0: raw[0].t ? new Date(raw[0].t).toISOString() : '', t1: raw[raw.length - 1].t ? new Date(raw[raw.length - 1].t).toISOString() : '',
    pts: keep.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)},${p.ele != null ? Math.round(p.ele) : ''}`).join(';'),
    stops: stops.slice(0, 12).map(({ end, ...x }) => x)
  };
}

// Zastávky bez známého místa dostanou název obce (Nominatim), jen jednou při nahrání.
export async function nameStops(route) {
  const p = points(route);
  if (p.length > 1) {
    const ends = [{ ...p[0], k: 'startName' }, { ...p[p.length - 1], k: 'endName' }];
    for (const e of ends) if (!route[e.k]) { const n = knownNear(e); if (n) route[e.k] = n; else route.stops = route.stops || []; }
    const look = ends.filter((e) => !route[e.k]).map((e) => ({ lat: +e.lat.toFixed(5), lng: +e.lng.toFixed(5), k: e.k }));
    for (const e of look) { await nameOne(e); if (e.name) route[e.k] = e.name; }
  }
  for (const s of route.stops || []) {
    if (!s.name) await nameOne(s);
  }
  return route;
}
async function nameOne(s) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&accept-language=cs&lat=${s.lat}&lon=${s.lng}`, { headers: { Accept: 'application/json' } });
    const j = r.ok ? await r.json() : null; const a = (j && j.address) || {};
    s.name = (a.village || a.town || a.city || a.hamlet || a.suburb || a.municipality || '').slice(0, 40);
  } catch (e) { /* bez názvu */ }
  await new Promise((ok) => setTimeout(ok, 1100));   // Nominatim: max 1 dotaz za sekundu
}

export const points = (route) => (route && route.pts ? route.pts.split(';').map((s) => { const [a, b, c] = s.split(','); return { lat: +a, lng: +b, ele: c === '' ? null : +c }; }) : []);
export const routeTarget = (ev) => (ev.routeTo ? placeCoords(ev.routeTo) : null);

// Krátký popis do textu kroniky.
export function routeSentence(ev) {
  const r = ev.route; if (!r) return '';
  const km = String(r.km).replace('.', ',');
  const t0 = r.t0 ? new Date(r.t0) : null, t1 = r.t1 ? new Date(r.t1) : null;
  const v = (d) => ([2, 3, 4, 12, 13, 14].includes(d.getHours()) ? 've ' : 'v ') + hm(d);
  let s = `Pochod měřil <b>${km} km</b>${r.up ? ` s převýšením ${r.up} m` : ''}`;
  if (t0 && t1) s += `, vyrazili jsme ${v(t0)} a do cíle došli ${v(t1)}`;
  s += '.';
  const st = (r.stops || []).filter((x) => x.min >= 15);
  if (st.length) s += ` Zastavili jsme ${st.map((x) => `${x.name ? x.name : 'cestou'} ${v(new Date(x.at))} (${x.min} min)`).join(', ')}.`;
  if (ev.routeTo) s += ` Na závěr jsme došli ještě ${/bouda/i.test(ev.routeTo) ? 'na Boudu' : 'do cíle – ' + esc(PLACE_NAMES[ev.routeTo] || ev.routeTo)}.`;
  return s;
}

// Program: řádky „8:30 sraz…“ → seznam s časem vlevo.
export function programHtml(ev, cls = 'kz-prog') {
  const lines = (ev.program || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return '';
  return `<div class="${cls}"><h3>Program</h3><ul>${lines.map((l) => { const m = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–—]?\s*(.*)$/); return m ? `<li><b>${esc(m[1].replace('.', ':'))}</b><span>${esc(m[2])}</span></li>` : `<li><b></b><span>${esc(l)}</span></li>`; }).join('')}</ul></div>`;
}
export const programLines = (ev) => (ev.program || '').split('\n').map((l) => l.trim()).filter(Boolean);

// Výškový profil jako SVG.
export function profileSvg(route, w = 340, h = 70) {
  const p = points(route).filter((x) => x.ele != null);
  if (p.length < 2) return '';
  let d = 0; const xs = [0];
  for (let i = 1; i < p.length; i++) { d += dist(p[i - 1], p[i]); xs.push(d); }
  const lo = Math.min(...p.map((x) => x.ele)), hi = Math.max(...p.map((x) => x.ele)), span = Math.max(20, hi - lo);
  const X = (i) => (xs[i] / d) * w, Y = (e) => h - 4 - ((e - lo) / span) * (h - 14);
  const line = p.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.ele).toFixed(1)}`).join('');
  return `<svg class="kz-prof" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${line}L${w} ${h}L0 ${h}Z" fill="currentColor" opacity=".16"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg><div class="kz-profl"><span>start</span><span>výškový profil · ${lo}–${hi} m n. m.</span><span>cíl</span></div>`;
}

export function routeHtml(ev, withMap = true) {
  const r = ev.route; if (!r) return '';
  const t0 = r.t0 ? new Date(r.t0) : null, t1 = r.t1 ? new Date(r.t1) : null;
  const f = [[(r.km + '').replace('.', ','), 'km'], r.up ? ['↑' + r.up, 'm stoupání'] : null, t0 && t1 ? [`${Math.floor((t1 - t0) / 3600000)}:${String(Math.round((t1 - t0) / 60000) % 60).padStart(2, '0')} h`, `${hm(t0)}–${hm(t1)}`] : null, r.max ? [r.max, 'm n. m. max'] : null].filter(Boolean);
  return `<div class="kz-route">${withMap ? '<div class="kz-rmap" data-rmap></div>' : ''}
    <div class="kz-rst">${f.map(([a, b]) => `<span><b>${a}</b>${b}</span>`).join('')}</div>
    ${profileSvg(r)}</div>`;
}

export async function drawRouteMap(box, ev) {
  const r = ev.route; if (!box || !r) return;
  const pts = points(r); if (pts.length < 2) return;
  let L; try { L = await loadLeaflet(); } catch (e) { return; }
  if (!box.isConnected) return;
  const map = L.map(box, { zoomControl: false, attributionControl: false, dragging: true, scrollWheelZoom: false, tap: false });
  if (MAPY_API_KEY) L.tileLayer(`https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY_API_KEY)}`, { maxZoom: 19 }).addTo(map);
  else L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map);
  const ll = pts.map((p) => [p.lat, p.lng]);
  L.polyline(ll, { color: '#ffffff', weight: 7, opacity: 0.9 }).addTo(map);
  L.polyline(ll, { color: '#e2572b', weight: 4 }).addTo(map);
  const all = [...ll];
  const tgt = routeTarget(ev), end = pts[pts.length - 1];
  if (tgt && dist(end, tgt) > 150) { L.polyline([[end.lat, end.lng], [tgt.lat, tgt.lng]], { color: '#e2572b', weight: 3, dashArray: '6 7' }).addTo(map); all.push([tgt.lat, tgt.lng]); }
  const dot = (p, cls, html, z = 0) => L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'kz-dot ' + cls, html, iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: z, interactive: false }).addTo(map);
  (r.stops || []).forEach((s, i) => dot(s, 'st', String(i + 1)));
  dot(pts[0], 'a', 'S', 100);
  dot(tgt && dist(end, tgt) > 150 ? tgt : end, 'b', '🏁', 100);
  map.fitBounds(all, { padding: [18, 18] });
  const legend = (r.stops || []).map((s, i) => `<span><i>${i + 1}</i>${esc(s.name || 'zastávka')} ${hm(new Date(s.at))} · ${s.min} min</span>`).join('');
  if (legend) box.insertAdjacentHTML('afterend', `<div class="kz-rleg">${legend}${tgt && dist(end, tgt) > 150 ? `<span><i class="d"></i>dál pěšky – ${esc(PLACE_NAMES[ev.routeTo] || ev.routeTo)}</span>` : ''}</div>`);
}

// Kresba trasy pro PDF (bez mapových dlaždic – jen čára na papíře).
export function drawRouteCanvas(ctx, ev, x, y, w, h, ink = '#3b2a16', acc = '#c2410c') {
  const pts = points(ev.route); if (pts.length < 2) return;
  const tgt = routeTarget(ev), end = pts[pts.length - 1];
  const extra = tgt && dist(end, tgt) > 150 ? [tgt] : [];
  const all = [...pts, ...extra];
  const k = Math.cos(rad(all[0].lat));
  const xs = all.map((p) => p.lng * k), ys = all.map((p) => -p.lat);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min((w - 40) / (x1 - x0 || 1), (h - 40) / (y1 - y0 || 1));
  const ox = x + (w - (x1 - x0) * s) / 2, oy = y + (h - (y1 - y0) * s) / 2;
  const P = (p) => [ox + (p.lng * k - x0) * s, oy + (-p.lat - y0) * s];
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = acc; ctx.lineWidth = 6; ctx.beginPath();
  pts.forEach((p, i) => { const [a, b] = P(p); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.stroke();
  if (extra.length) { ctx.setLineDash([12, 12]); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(...P(end)); ctx.lineTo(...P(tgt)); ctx.stroke(); ctx.setLineDash([]); }
  const dot = (p, t, fill) => { const [a, b] = P(p); ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(a, b, 16, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, a, b + 1); };
  (ev.route.stops || []).forEach((st, i) => dot(st, String(i + 1), ink));
  dot(pts[0], 'S', '#15803d'); dot(extra[0] || end, 'C', acc);
  ctx.restore();
}


// Trasa jako náčrt do sešitu: otočená tak, aby start byl nahoře a cíl dole.
// Vrací body 0..1 (x, y) a značky (start, zastávky, cíl) seřazené shora dolů.
export function sketch(ev) {
  const r = ev.route, pts = points(r); if (pts.length < 2) return null;
  const tgt = routeTarget(ev), end = pts[pts.length - 1];
  const extra = tgt && dist(end, tgt) > 150 ? tgt : null;
  const k = Math.cos(rad(pts[0].lat)), X = (p) => p.lng * k, Y = (p) => -p.lat;
  const s = pts[0], e = extra || end;
  const rot = Math.PI / 2 - Math.atan2(Y(e) - Y(s), X(e) - X(s));
  const Rt = (p) => { const x = X(p) - X(s), y = Y(p) - Y(s); return [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]; };
  const Q = pts.map(Rt), QE = extra ? Rt(extra) : null, all = QE ? [...Q, QE] : Q;
  const x0 = Math.min(...all.map((q) => q[0])), x1 = Math.max(...all.map((q) => q[0])), y0 = Math.min(...all.map((q) => q[1])), y1 = Math.max(...all.map((q) => q[1]));
  const N = (q) => [0.14 + 0.72 * (q[0] - x0) / ((x1 - x0) || 1), (q[1] - y0) / ((y1 - y0) || 1)];
  const STOP_IC = ['kotlik', 'stan', 'hrnek', 'spekacek'];
  let si = 0;
  const marks = [{ p: N(Q[0]), name: r.startName || 'start', time: r.t0 ? hm(new Date(r.t0)) : '', ic: 'batoh' }];
  (r.stops || []).forEach((st) => marks.push({ p: N(Rt(st)), name: st.name || 'zastávka', time: hm(new Date(st.at)), ic: /hastrman/i.test(st.name || '') ? 'ohen' : STOP_IC[si++ % STOP_IC.length] }));
  marks.push(extra ? { p: N(QE), name: PLACE_NAMES[ev.routeTo] || ev.routeTo, time: '', ic: ev.routeTo === 'bouda' ? 'snek' : 'stan' }
    : { p: N(Q[Q.length - 1]), name: r.endName || 'cíl', time: r.t1 ? hm(new Date(r.t1)) : '', ic: 'stan' });
  marks.sort((a, b) => a.p[1] - b.p[1]);
  return { line: Q.map(N), dash: QE ? [N(Q[Q.length - 1]), N(QE)] : null, marks };
}
// Mapování bodu náčrtu na skutečné kroužky zastávek (cs = [x, y] 0..1 v rámci textu).
export function sketchMapper(sk, cs) {
  const ys = sk.marks.map((m) => m.p[1]);
  return ([x, y]) => {
    let i = 0; while (i < ys.length - 2 && y > ys[i + 1]) i++;
    const t = Math.max(0, Math.min(1, (y - ys[i]) / ((ys[i + 1] - ys[i]) || 1)));
    const ox = (cs[i][0] - sk.marks[i].p[0]) * (1 - t) + (cs[i + 1][0] - sk.marks[i + 1].p[0]) * t;
    return [Math.max(0.03, Math.min(0.97, x + ox)), cs[i][1] + t * (cs[i + 1][1] - cs[i][1])];
  };
}
// Do HTML zápisu: zastávky jako „ostrůvky“ na začátku odstavců (text je obtéká) + zelená čára pod textem.
export function sketchStory(box, ev) {
  const sk = ev.route && sketch(ev); if (!box || !sk) return;
  const ps = [...box.querySelectorAll(':scope > p')]; if (!ps.length) return;
  box.querySelectorAll('.kz-stop').forEach((x) => x.remove());
  sk.marks.forEach((m, i) => {
    const k = i === 0 ? 0 : i === sk.marks.length - 1 ? ps.length - 1 : Math.min(ps.length - 2, Math.max(1, Math.round(m.p[1] * (ps.length - 1))));
    ps[Math.max(0, k)].insertAdjacentHTML('afterbegin', `<span class="kz-stop ${m.p[0] < 0.5 ? 'l' : 'r'}" data-st="${i}"><span class="dot">${tIcon(m.ic, 22)}</span><span class="lb">${esc(m.name)}${m.time ? `<small>${m.time}</small>` : ''}</span></span>`);
  });
  let svg = box.querySelector('.kz-sk');
  if (!svg) { box.insertAdjacentHTML('afterbegin', '<svg class="kz-sk" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><path class="ln"/><path class="ln dash"/></svg>'); svg = box.querySelector('.kz-sk'); }
  const draw = () => {
    if (!box.isConnected) return;
    const b = box.getBoundingClientRect(); if (!b.height) return;
    const cs = sk.marks.map((m, i) => { const d = box.querySelector(`[data-st="${i}"] .dot`).getBoundingClientRect(); return [(d.left + d.width / 2 - b.left) / b.width, (d.top + d.height / 2 - b.top) / b.height]; });
    const f = sketchMapper(sk, cs);
    const P = (q) => q.map((v) => (v * 1000).toFixed(1)).join(' ');
    svg.children[0].setAttribute('d', sk.line.map((q, i) => (i ? 'L' : 'M') + P(f(q))).join(''));
    svg.children[1].setAttribute('d', sk.dash ? `M${P(f(sk.dash[0]))}L${P(cs[cs.length - 1])}` : '');
  };
  draw();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  window.addEventListener('resize', draw, { passive: true });
}
