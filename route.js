// Trasa akce z GPX: zpracování souboru (u správce v úpravě akce), mapa, výškový profil
// a program dne do kroniky. Trasa se ukládá zjednodušená přímo do dokumentu akce.
import { esc, placeCoords, KNOWN_PLACES, looseName } from './util.js';
import { callFunction } from './firebase.js';
import { loadLeaflet } from './map.js';
import { MAPY_API_KEY } from './config.js';
import { tIcon } from './ikony.js';

const R = 6371000, rad = (x) => x * Math.PI / 180;
export const dist = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const hm = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
export const PLACE_NAMES = { bouda: 'Bouda', hastrman: 'U Hastrmana', funibrouk: 'Funibrouk', sjizdeni: 'Sjíždění' };
export const knownNear = (p, m = 500) => { for (const k of Object.keys(KNOWN_PLACES)) { const c = placeCoords(k); if (c && dist(p, c) <= m) return PLACE_NAMES[k] || k; } return ''; };

// GPX → { name, km, up, max, min, t0, t1, pts: "lat,lng,ele;…", stops: [{lat,lng,at,min,name}] }
// Jeden soubor, nebo víc (třeba cesta tam a zpět): body se seřadí podle času a spojí do jedné trasy.
export function parseGpx(input) {
  const texts = Array.isArray(input) ? input : [input];
  const parts = texts.map((text) => {
    const x = new DOMParser().parseFromString(text, 'application/xml');
    if (x.querySelector('parsererror')) throw new Error('Soubor není platné GPX.');
    let nodes = [...x.getElementsByTagName('trkpt')];
    if (!nodes.length) nodes = [...x.getElementsByTagName('rtept')];
    const pts = nodes.map((n) => ({
      lat: +n.getAttribute('lat'), lng: +n.getAttribute('lon'),
      ele: n.getElementsByTagName('ele')[0] ? +n.getElementsByTagName('ele')[0].textContent : null,
      t: n.getElementsByTagName('time')[0] ? Date.parse(n.getElementsByTagName('time')[0].textContent) : null
    })).filter((p) => isFinite(p.lat) && isFinite(p.lng));
    const nameEl = x.querySelector('trk > name, metadata > name, name');
    return { pts, name: nameEl ? nameEl.textContent.trim() : '' };
  }).filter((q) => q.pts.length);
  // Podle času začátku (když ho mají všechny), jinak v pořadí výběru.
  if (parts.every((q) => q.pts[0].t)) parts.sort((a, b) => a.pts[0].t - b.pts[0].t);
  const raw = [], joins = [];
  parts.forEach((q, k) => { if (k) joins.push(raw.length); raw.push(...q.pts); });
  if (raw.length < 2) throw new Error('V GPX není žádná trasa.');
  const x = { querySelector: () => (parts[0] && parts[0].name ? { textContent: parts[0].name } : null) };
  let m = 0;
  for (let i = 1; i < raw.length; i++) { const d = dist(raw[i - 1], raw[i]); if (!(joins.includes(i) && d > 500)) m += d; }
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
  // Pauza mezi dvěma soubory (konec cesty tam → začátek cesty zpět) = zastávka, i když druhý záznam začal o kus dál.
  for (const b of joins) {
    const a = raw[b - 1], z = raw[b];
    if (!a.t || !z.t) continue;
    const gap = Math.round((z.t - a.t) / 60000);
    if (gap < 10 || stops.some((st) => dist(st, a) < 300 && Math.abs(Date.parse(st.at) - a.t) < 3600000)) continue;
    stops.push({ lat: +a.lat.toFixed(5), lng: +a.lng.toFixed(5), at: new Date(a.t).toISOString(), end: z.t, min: gap, name: knownNear(a) });
  }
  stops.sort((p, q) => Date.parse(p.at) - Date.parse(q.at));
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
const DAY_IN = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'];
const MON_G = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export function routeSentence(ev) {
  const r = ev.route; if (!r) return '';
  const km = String(r.km).replace('.', ',');
  const t0 = r.t0 ? new Date(r.t0) : null, t1 = r.t1 ? new Date(r.t1) : null;
  const v = (d) => ([2, 3, 4, 12, 13, 14].includes(d.getHours()) ? 've ' : 'v ') + hm(d);
  const bike = /kol[aoe]|kolov|cykl|bike|vyjížď/i.test(ev.title || '');
  // Vícedenní akce: kdy se trasa jela/šla („V sobotu 26. září jsme ujeli…“).
  const multi = ev.start && ev.end && (ev.end - ev.start) > 26 * 3600000;
  let s;
  if (multi && t0) {
    const day = DAY_IN[t0.getDay()];
    s = `${day[0].toUpperCase() + day.slice(1)} ${t0.getDate()}. ${MON_G[t0.getMonth()]} jsme ${bike ? 'ujeli' : 'ušli'} <b>${km} km</b>${r.up ? ` s převýšením ${r.up} m` : ''}`;
  } else s = `${bike ? 'Vyjížďka měřila' : 'Pochod měřil'} <b>${km} km</b>${r.up ? ` s převýšením ${r.up} m` : ''}`;
  if (t0 && t1) s += `, vyrazili jsme ${v(t0)} a do cíle ${bike ? 'dojeli' : 'došli'} ${v(t1)}`;
  s += '.';
  const st = (r.stops || []).filter((x) => x.min >= 15);
  if (st.length) s += ` Zastavili jsme ${st.map((x) => `${x.name ? x.name : 'cestou'}${x.at ? ' ' + v(new Date(x.at)) : ''} (${x.min} min)`).join(', ')}.`;
  if (ev.routeTo) s += ` Na závěr jsme došli ještě ${/bouda/i.test(ev.routeTo) ? 'na Boudu' : 'do cíle – ' + esc(PLACE_NAMES[ev.routeTo] || ev.routeTo)}.`;
  return s;
}

// Popisy ze zastávek („co se tam dělo“): každá zastávka s popisem = vlastní odstavec kroniky, v pořadí po trase.
// Server (onRouteNotes) popisy rozvede přes Gemini do routeNotesX; použije se, jen když sedí s aktuálními popisy.
export function routeNoteList(r) {
  if (!r) return [];
  const l = [];
  if (r.startNote) l.push({ name: r.startName || 'Start', note: r.startNote, at: r.t0 });
  (r.stops || []).forEach((s) => { if (s.note) l.push({ name: s.name || 'Cestou', note: s.note, at: s.at }); });
  if (r.endNote) l.push({ name: r.endName || 'Cíl', note: r.endNote, at: r.t1 });
  return l;
}
export function routeNotes(ev) {
  const l = routeNoteList(ev.route); if (!l.length) return [];
  const sig = l.map((x) => `${x.name}|${x.note}`).join('\n');
  const X = ev.routeNotesX && ev.routeNotesX.sig === sig && Array.isArray(ev.routeNotesX.items) ? ev.routeNotesX.items : null;
  const end = (t) => (/[.!?…“"]$/.test(t) ? t : t + '.');
  return l.map((x, i) => `<b>${esc(x.name)}</b>${x.at ? ` (${hm(new Date(x.at))})` : ''}: ${esc(end(X ? X[i] : x.note))}`);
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

// Mapa trasy (kronika i hlavička detailu akce) s přehráváním. cover: hlavička detailu
// (bez legendy, bez posouvání, s údaji o trase ve spodní liště).
export async function drawRouteMap(box, ev, { cover = false } = {}) {
  const r = ev.route; if (!box || !r) return;
  const pts = points(r); if (pts.length < 2) return;
  let L; try { L = await loadLeaflet(); } catch (e) { return; }
  if (!box.isConnected) return;
  const mapEl = document.createElement('div');
  mapEl.className = 'rp-map';
  box.appendChild(mapEl);
  const map = L.map(mapEl, { zoomControl: false, attributionControl: false, dragging: !cover, touchZoom: !cover, doubleClickZoom: !cover, boxZoom: false, keyboard: false, scrollWheelZoom: false, tap: false });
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
  map.fitBounds(all, cover ? { paddingTopLeft: [24, 70], paddingBottomRight: [24, 74] } : { padding: [18, 18] });
  addPlayer(L, map, box, ev, pts, cover);
  if (cover) return;
  const legend = (r.startName ? `<span><i>S</i>${esc(r.startName)}${r.t0 ? ' ' + hm(new Date(r.t0)) : ''}</span>` : '')
    + (r.stops || []).map((s, i) => `<span><i>${i + 1}</i>${esc(s.name || 'zastávka')}${s.at ? ' ' + hm(new Date(s.at)) : ''}${s.min ? ` · ${s.min} min` : ''}</span>`).join('');
  const fin = r.endName && !(tgt && dist(end, tgt) > 150) ? `<span><i>🏁</i>${esc(r.endName)}${r.t1 ? ' ' + hm(new Date(r.t1)) : ''}</span>` : '';
  if (legend) box.insertAdjacentHTML('afterend', `<div class="kz-rleg">${legend}${fin}${tgt && dist(end, tgt) > 150 ? `<span><i class="d"></i>dál pěšky – ${esc(PLACE_NAMES[ev.routeTo] || ev.routeTo)}</span>` : ''}</div>`);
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
  // Kronikářský náčrt (ne mapa): start nahoře, zastávky střídavě vpravo a vlevo rovnoměrně po celé
  // délce zápisu, cíl dole. Čára se mezi nimi plynule klikatí.
  const near = (s) => { let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = dist(p, s); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const STOP_IC = ['kotlik', 'stan', 'hrnek', 'spekacek'];
  let si = 0;
  const stops = (r.stops || []).map((st) => ({ i: near(st), st })).sort((a, b) => a.i - b.i);
  const marks = [{ name: r.startName || 'start', time: r.t0 ? hm(new Date(r.t0)) : '', ic: 'batoh' },
    ...stops.map(({ st }) => ({ name: st.name || 'zastávka', time: st.at ? hm(new Date(st.at)) : '', ic: /hastrman/i.test(st.name || '') ? 'ohen' : STOP_IC[si++ % STOP_IC.length] })),
    extra ? { name: PLACE_NAMES[ev.routeTo] || ev.routeTo, time: '', ic: ev.routeTo === 'bouda' ? 'snek' : 'stan' }
      : { name: r.endName || 'cíl', time: r.t1 ? hm(new Date(r.t1)) : '', ic: 'stan' }];
  const n = marks.length;
  // Strany „náhodně“, ale pro danou trasu vždy stejně: většinou se střídají, občas jdou dvě zastávky po sobě
  // po stejné straně; odsazení od kraje se mírně liší.
  let seed = 0; for (const ch of `${r.name || ''}${r.km}${n}`) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let side = 0, same = 0;
  marks.forEach((m, k) => {
    if (k) { const flip = same >= 1 || rnd() < 0.68; if (flip) { side = 1 - side; same = 0; } else same++; }
    const off = 0.12 + rnd() * 0.14;
    m.p = [side ? 1 - off : off, n > 1 ? k / (n - 1) : 0];
  });
  // Čára: mezi sousedními zastávkami „esíčko“ (plynulý přechod ze strany na stranu) s lehkým zvlněním.
  const curve = (a, b) => { const o = []; for (let t = 0; t <= 1.0001; t += 1 / 24) { const e = t * t * (3 - 2 * t); o.push([a[0] + (b[0] - a[0]) * e + 0.02 * Math.sin(t * Math.PI * 2), a[1] + (b[1] - a[1]) * t]); } return o; };
  const upto = extra ? n - 1 : n, line = [];
  for (let k = 0; k < upto - 1; k++) line.push(...curve(marks[k].p, marks[k + 1].p).slice(k ? 1 : 0));
  if (line.length < 2) line.push(marks[0].p, marks[Math.min(1, n - 1)].p);
  return { line, dash: extra ? [marks[n - 2].p, marks[n - 1].p] : null, marks };
}
// Do kterého odstavce patří zastávka: podle délky textu (ne počtu odstavců), ať jsou zastávky
// rozprostřené rovnoměrně přes celý zápis. První vždy do prvního, poslední do posledního.
export function paraIndex(fr, i, nMarks, lens) {
  const n = lens.length; if (n <= 1) return 0;
  if (i === 0) return 0;
  if (i === nMarks - 1) return n - 1;
  const tot = lens.reduce((a, b) => a + b, 0) || 1; let acc = 0;
  for (let k = 0; k < n; k++) { acc += lens[k]; if (acc / tot >= fr) return Math.min(n - 1, Math.max(n > 2 ? 1 : 0, k)); }
  return n - 1;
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
// Vloží HTML do odstavce za `off` znaků textu, posunuté na nejbližší začátek slova.
function insertAtChar(p, off, html) {
  if (off <= 0) { p.insertAdjacentHTML('afterbegin', html); return; }
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.parentElement && t.parentElement.closest('.kz-stop') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let n, left = off;
  while ((n = w.nextNode())) {
    if (left <= n.length) {
      let at = n.data.indexOf(' ', left); if (at < 0) at = n.length; else at += 1;
      const tail = at < n.length ? n.splitText(at) : null;
      const tmp = document.createElement('span'); tmp.innerHTML = html; const el = tmp.firstChild;
      if (tail) tail.parentNode.insertBefore(el, tail); else n.parentNode.insertBefore(el, n.nextSibling);
      return;
    }
    left -= n.length;
  }
  p.insertAdjacentHTML('beforeend', html);
}
// Do HTML zápisu: zastávky jako „ostrůvky“ (text je obtéká) + zelená čára pod textem.
export function sketchStory(box, ev) {
  const sk = ev.route && sketch(ev); if (!box || !sk) return;
  const ps = [...box.querySelectorAll(':scope > p')]; if (!ps.length) return;
  box.querySelectorAll('.kz-stop').forEach((x) => x.remove());
  // Zastávky rovnoměrně podle délky textu: kroužek se vloží doprostřed odstavce na hranici slova,
  // takže obtékání začne přesně tam (ne jen na začátcích odstavců).
  const lens = ps.map((p) => p.textContent.length), tot = lens.reduce((a, b) => a + b, 0) || 1;
  sk.marks.forEach((m, i) => {
    const html = `<span class="kz-stop ${m.p[0] < 0.5 ? 'l' : 'r'}" data-st="${i}"><span class="dot">${tIcon(m.ic, 22)}</span><span class="lb">${esc(m.name)}${m.time ? `<small>${m.time}</small>` : ''}</span></span>`;
    let want = i === 0 ? 0 : i === sk.marks.length - 1 ? Math.max(0, tot - Math.min(60, lens[lens.length - 1])) : m.p[1] * tot;
    let k = 0; while (k < ps.length - 1 && want >= lens[k]) { want -= lens[k]; k++; }
    insertAtChar(ps[k], Math.round(want), html);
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

// ---------- Přehrávání trasy: čára se postupně kreslí, tečka ukazuje čas a kilometry ----------
function addPlayer(L, map, box, ev, pts, cover) {
  const r = ev.route;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1] || 1;
  const t0 = r.t0 ? Date.parse(r.t0) : null, t1 = r.t1 ? Date.parse(r.t1) : null;
  // Zastávky: index nejbližšího bodu trasy, ať se na nich přehrávání chvíli zastaví.
  const stops = (r.stops || []).map((s) => { let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = dist(p, s); if (d < bd) { bd = d; bi = i; } }); return { i: bi, name: s.name || 'zastávka', at: s.at ? Date.parse(s.at) : null }; }).sort((a, b) => a.i - b.i);
  // Čas v bodě: lineárně mezi zastávkami (u zastávky známe přesný čas), jinak podle vzdálenosti.
  const marks = [{ d: 0, t: t0 }, ...stops.filter((s) => s.at).map((s) => ({ d: cum[s.i], t: s.at })), { d: total, t: t1 }].filter((m) => m.t);
  const timeAt = (d) => {
    if (marks.length < 2) return null;
    for (let k = 1; k < marks.length; k++) if (d <= marks[k].d || k === marks.length - 1) { const a = marks[k - 1], b = marks[k]; return a.t + (b.t - a.t) * Math.min(1, Math.max(0, (d - a.d) / ((b.d - a.d) || 1))); }
    return null;
  };
  // Při přehrávání se nepřejetá část ztlumí bílým závojem, přejetá se kreslí sytě.
  const veil = L.polyline(pts.map((q) => [q.lat, q.lng]), { color: '#ffffff', weight: 5, opacity: 0.7 });
  const done = L.polyline([], { color: '#e2572b', weight: 5, opacity: 1 });
  const dot = L.marker([pts[0].lat, pts[0].lng], { icon: L.divIcon({ className: 'rp-dot', html: '<i></i>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 500, interactive: false });
  const km = (d) => (Math.round(d / 100) / 10).toFixed(1).replace('.', ',');
  const fmt = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const dur = r.t0 && r.t1 ? (() => { const m = Math.round((Date.parse(r.t1) - Date.parse(r.t0)) / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`; })() : '';
  box.insertAdjacentHTML('beforeend', `<div class="rp-bar">
    <button type="button" class="rp-btn" data-rpbtn aria-label="Přehrát trasu">${PLAY_IC}</button>
    <span class="rp-chip" data-rpkm>${km(total)} km</span>${r.up ? `<span class="rp-chip">↑ ${r.up} m</span>` : ''}${dur ? `<span class="rp-chip" data-rpt>${dur}</span>` : ''}
  </div><div class="rp-tip" data-rptip hidden></div>`);
  const btn = box.querySelector('[data-rpbtn]'), tip = box.querySelector('[data-rptip]');
  const kmChip = box.querySelector('[data-rpkm]'), tChip = box.querySelector('[data-rpt]');
  const SPEED = Math.max(8000, Math.min(16000, total * 1.1));   // délka přehrávání v ms
  let raf = 0, pos = 0, playing = false, last = 0, hold = 0, stopIx = 0, finTip = false;
  const show = (d) => {
    let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    const a = pts[i - 1], b = pts[i], f = Math.min(1, Math.max(0, (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
    const p = [a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f];
    done.setLatLngs([...pts.slice(0, i).map((q) => [q.lat, q.lng]), p]);
    dot.setLatLng(p);
    const t = timeAt(d);
    kmChip.textContent = `${km(d)} km`;
    if (tChip && t) tChip.textContent = fmt(t);
    // bublina nad tečkou
    const xy = map.latLngToContainerPoint(p);
    // Bublina nesmí utéct mimo mapu: vodorovně ji přitlačí k okraji, nahoře se překlopí pod tečku.
    const W = box.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
    const cx = tw ? Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, xy.x)) : xy.x;
    const below = th && xy.y - th - 14 < 6;
    tip.style.left = cx + 'px'; tip.style.top = xy.y + 'px';
    tip.style.transform = below ? 'translate(-50%, 14px)' : '';
  };
  const reset = () => {
    playing = false; cancelAnimationFrame(raf); btn.innerHTML = PLAY_IC; btn.setAttribute('aria-label', 'Přehrát trasu');
    kmChip.textContent = `${km(total)} km`; if (tChip) tChip.textContent = dur; tip.hidden = true;
  };
  const step = (now) => {
    if (!playing) return;
    const dt = Math.min(64, now - (last || now)); last = now;
    if (hold > 0) { hold -= dt; if (hold <= 0) tip.hidden = true; }
    else {
      pos = Math.min(total, pos + total * dt / SPEED);
      const s = stops[stopIx];
      if (s && pos >= cum[s.i]) { pos = cum[s.i]; stopIx++; hold = 1100; tip.textContent = s.name + (s.at ? ' · ' + fmt(s.at) : ''); tip.hidden = false; }
    }
    show(pos);
    if (pos >= total && hold <= 0 && !finTip) { finTip = true; hold = 1800; tip.textContent = '🏁 ' + (r.endName || 'cíl') + (t1 ? ' · ' + fmt(t1) : ''); tip.hidden = false; }
    if (pos >= total && hold <= 0) { playing = false; btn.innerHTML = AGAIN_IC; btn.setAttribute('aria-label', 'Přehrát znovu'); setTimeout(() => { if (!playing) { done.setLatLngs([]); map.removeLayer(veil); map.removeLayer(done); map.removeLayer(dot); reset(); btn.innerHTML = AGAIN_IC; } }, 2500); return; }
    raf = requestAnimationFrame(step);
  };
  btn.onclick = (e) => {
    if (e) e.stopPropagation();   // jinak by klepnutí doběhlo i do hlavičky a přehrávání hned zastavilo
    if (playing) { playing = false; cancelAnimationFrame(raf); btn.innerHTML = PLAY_IC; btn.setAttribute('aria-label', 'Pokračovat'); return; }
    if (pos >= total || !map.hasLayer(dot)) {
      pos = 0; stopIx = 0; hold = 0; finTip = false; veil.addTo(map); done.addTo(map); dot.addTo(map);
      if (r.startName) { show(0); hold = 1100; tip.textContent = r.startName + (t0 ? ' · ' + fmt(t0) : ''); tip.hidden = false; }
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { pos = total; show(pos); btn.innerHTML = AGAIN_IC; return; }
    playing = true; last = 0; btn.innerHTML = PAUSE_IC; btn.setAttribute('aria-label', 'Pozastavit');
    raf = requestAnimationFrame(step);
  };
  map.on('move zoom', () => { if (map.hasLayer(dot)) show(pos); });
  if (cover) box.addEventListener('click', (e) => { if (e.target.closest('.rp-bar, .ibtn')) return; btn.click(); });
}
const PLAY_IC = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const PAUSE_IC = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.5" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1.5" fill="currentColor"/></svg>';
const AGAIN_IC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>';

// ---------- Úprava zastávek v editoru akce (jen správce) ----------
// Mapa se zastávkami + časová osa pod ní. Klepnutí na zastávku (v mapě i v ose) ji rozbalí:
// název, posuvník po trase (značka jede po mapě), smazat. „+ zastávka sem“ vloží novou mezi dvě.
// Mění přímo předaný objekt trasy (stops, startName, endName); onChange dá vědět, že se má uložit.
export async function editStops(box, route, onChange) {
  const pts = points(route); if (!box || pts.length < 2) return;
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const tot = cum[cum.length - 1] || 1;
  const t0 = route.t0 ? Date.parse(route.t0) : NaN, t1 = route.t1 ? Date.parse(route.t1) : NaN;
  const nearIdx = (s, from = 0) => { let bi = from, bd = Infinity; for (let i = from; i < pts.length; i++) { const d = dist(pts[i], s); if (d < bd) { bd = d; bi = i; } } return bi; };
  // Pracovní seznam: { s: zastávka z route.stops, i: index bodu trasy }
  let list = []; let from = 0;
  (route.stops || []).forEach((s) => { const i = nearIdx(s, from); from = i; list.push({ s, i }); });
  let sel = -2;   // -1 = start, list.length = cíl, -2 = nic
  const km = (i) => `km ${(cum[i] / 1000).toFixed(1).replace('.', ',')}`;
  const writeBack = () => { route.stops = list.map((x) => x.s); onChange && onChange(); };
  // Čas zastávky po posunu / přidání: podle vzdálenosti mezi sousedy se známým časem.
  const timeAt = (k) => {
    const i = list[k].i;
    const pa = k > 0 ? list[k - 1] : null, nb = k < list.length - 1 ? list[k + 1] : null;
    const ta = pa ? Date.parse(pa.s.at) + (pa.s.min || 0) * 60000 : t0, ia = pa ? pa.i : 0;
    const tb = nb ? Date.parse(nb.s.at) : t1, ib = nb ? nb.i : pts.length - 1;
    if (!isFinite(ta) || !isFinite(tb)) return '';
    const f = (cum[ib] - cum[ia]) ? (cum[i] - cum[ia]) / (cum[ib] - cum[ia]) : 0;
    return new Date(ta + Math.max(0, Math.min(1, f)) * (tb - ta)).toISOString();
  };

  box.innerHTML = `<div class="se-map"></div><div class="se-hint">Klepni na zastávku v mapě nebo v seznamu</div><div class="se-list"></div>`;
  const listEl = box.querySelector('.se-list');
  let L = null, map = null, marks = [];
  try { L = await loadLeaflet(); } catch (e) { /* bez mapy jen seznam */ }
  if (!box.isConnected) return;
  if (L) {
    map = L.map(box.querySelector('.se-map'), { zoomControl: false, attributionControl: false, scrollWheelZoom: false, tap: false });
    if (MAPY_API_KEY) L.tileLayer(`https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY_API_KEY)}`, { maxZoom: 19 }).addTo(map);
    else L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map);
    const ll = pts.map((p) => [p.lat, p.lng]);
    L.polyline(ll, { color: '#ffffff', weight: 7, opacity: 0.9 }).addTo(map);
    L.polyline(ll, { color: '#e2572b', weight: 4 }).addTo(map);
    map.fitBounds(ll, { padding: [22, 22] });
    // Mapa vzniká ve formuláři, který se ještě skládá: po změně velikosti ji znovu usadit na celou trasu.
    let moved = false;
    map.on('dragstart', () => { moved = true; });
    const mEl = box.querySelector('.se-map');
    if (window.ResizeObserver) new ResizeObserver(() => { if (!mEl.isConnected) return; map.invalidateSize(); if (!moved) map.fitBounds(ll, { padding: [22, 22] }); }).observe(mEl);
    mEl.insertAdjacentHTML('beforeend', '<span class="mpexp">⤢ Celá mapa</span>');
    map.on('click', () => openFull(ll));
  } else box.querySelector('.se-map').hidden = true;

  // Mapa přes celý displej: zastávky jdou vybrat, klepnutí zavře mapu a otevře úpravu zastávky.
  function openFull(ll) {
    if (document.querySelector('.cimapfs')) return;
    const fs = document.createElement('div');
    fs.className = 'cimapfs';
    fs.innerHTML = `<div class="fsmap"></div><div class="fstop"><button type="button" class="ibtn" data-x aria-label="Zavřít mapu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="fst">Zastávky trasy</div></div><div class="se-fshint" data-fsh>Ťukni na zastávku a uprav ji · zastávku posuneš prstem</div>`;
    document.body.appendChild(fs);
    const big = L.map(fs.querySelector('.fsmap'), { zoomControl: false, attributionControl: false, tap: false });
    if (MAPY_API_KEY) L.tileLayer(`https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY_API_KEY)}`, { maxZoom: 19 }).addTo(big);
    else L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(big);
    L.polyline(ll, { color: '#ffffff', weight: 8, opacity: 0.9 }).addTo(big);
    L.polyline(ll, { color: '#e2572b', weight: 5 }).addTo(big);
    big.fitBounds(ll, { padding: [70, 40] });
    setTimeout(() => { if (!closed) { big.invalidateSize(); big.fitBounds(ll, { padding: [70, 40] }); } }, 260);   // po animaci otevření znovu usadit na celou trasu
    const hint = fs.querySelector('[data-fsh]');
    let closed = false;
    const close = (fromPop, then) => {
      if (closed) return; closed = true;
      removeEventListener('popstate', onPop);
      fs.classList.add('out');
      setTimeout(() => { big.remove(); fs.remove(); if (then) then(); }, 200);
      if (!fromPop) history.back();
    };
    const onPop = () => close(true);
    history.pushState({ seMap: 1 }, '');
    addEventListener('popstate', onPop);
    fs.querySelector('[data-x]').onclick = () => close(false);
    rows().forEach((r) => {
      const p = pts[r.i], nm = nameOf(r), movable = !r.start && !r.end;
      const mk = L.marker([p.lat, p.lng], { draggable: movable, autoPan: true, icon: L.divIcon({ className: `kz-dot se-fsdot ${r.start ? 'a' : r.end ? 'b' : 'st'}${r.k === sel ? ' se-on' : ''}`, html: `${badge(r)}${nm ? `<span>${esc(nm)}</span>` : ''}`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: r.start || r.end ? 100 : 200 })
        .on('click', () => close(false, () => { sel = -2; pick(r.k); }))
        .addTo(big);
      if (!movable) return;
      // Tažení prstem: značka se přichytává k trase (mezi sousední zastávky, ať se nepřehodí pořadí).
      mk.on('drag', () => {
        const k = r.k, x = list[k], ll2 = mk.getLatLng(), q = { lat: ll2.lat, lng: ll2.lng };
        const lo = k > 0 ? list[k - 1].i + 1 : 1, hi = k < list.length - 1 ? list[k + 1].i - 1 : pts.length - 2;
        let bi = x.i, bd = Infinity;
        for (let i = Math.max(1, lo); i <= Math.min(pts.length - 2, hi); i++) { const d = dist(pts[i], q); if (d < bd) { bd = d; bi = i; } }
        x.i = bi; x.s.lat = +pts[bi].lat.toFixed(5); x.s.lng = +pts[bi].lng.toFixed(5);
        const at = timeAt(k); if (at) x.s.at = at;
        mk.setLatLng([pts[bi].lat, pts[bi].lng]);
        hint.textContent = [badge(r), x.s.name, km(bi), x.s.at ? hm(new Date(x.s.at)) : ''].filter(Boolean).join(' · ');
      });
      mk.on('dragend', () => { writeBack(); redraw(); hint.textContent = 'Posunuto ✓ · ulož akci tlačítkem Uložit'; });
    });
  }

  const rows = () => [{ k: -1, start: true, i: 0 }, ...list.map((x, k) => ({ k, i: x.i, s: x.s })), { k: list.length, end: true, i: pts.length - 1 }];
  const badge = (r) => (r.start ? 'S' : r.end ? '🏁' : String(r.k + 1));
  const nameOf = (r) => (r.start ? route.startName : r.end ? route.endName : r.s.name) || '';
  const noteOf = (r) => (r.start ? route.startNote : r.end ? route.endNote : r.s.note) || '';
  const timeOf = (r) => { const t = r.start ? route.t0 : r.end ? route.t1 : r.s.at; return t ? hm(new Date(t)) : ''; };
  const meta = (r) => [r.start ? 'start' : r.end ? 'cíl' : '', timeOf(r), !r.start && !r.end && r.s.min ? `${r.s.min} min` : ''].filter(Boolean).join(' · ');

  function drawMarks() {
    if (!map) return;
    marks.forEach((m) => m.remove()); marks = [];
    rows().forEach((r) => {
      const p = pts[r.i];
      const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: `kz-dot ${r.start ? 'a' : r.end ? 'b' : 'st'}${r.k === sel ? ' se-on' : ''}`, html: badge(r), iconSize: [26, 26], iconAnchor: [13, 13] }), zIndexOffset: r.k === sel ? 500 : r.start || r.end ? 100 : 0 }).addTo(map);
      m.on('click', () => pick(r.k));
      marks.push(m);
    });
  }
  function drawList() {
    const R = rows();
    listEl.innerHTML = R.map((r, n) => {
      const nm = nameOf(r), open = r.k === sel;
      return `<div class="se-row${open ? ' on' : ''}" data-k="${r.k}">
        <div class="se-rail"><button type="button" class="se-b ${r.start ? 'a' : r.end ? 'b' : ''}" data-pick="${r.k}" aria-label="Upravit ${badge(r)}">${badge(r)}</button>${n < R.length - 1 ? '<i></i>' : ''}</div>
        <div class="se-body">
          <button type="button" class="se-head" data-pick="${r.k}"><b class="${nm ? '' : 'none'}">${esc(nm || 'bez názvu – klepni')}</b><span>${km(r.i)}</span></button>
          <div class="se-meta">${esc(meta(r))}</div>
          ${!open && noteOf(r) ? `<div class="se-npv">${esc(noteOf(r))}</div>` : ''}
          ${open ? `<div class="se-ed">
            <input class="input" data-name maxlength="40" value="${esc(nm)}" placeholder="${r.start ? 'Název startu' : r.end ? 'Název cíle' : 'Název zastávky'}" aria-label="Název" autocomplete="off">
            <div class="se-sug" data-sug aria-live="polite"></div>
            <textarea class="input se-note" data-note rows="2" maxlength="400" placeholder="Co se tam dělo? (propíše se do kroniky)" aria-label="Co se tam dělo">${esc(noteOf(r))}</textarea>
            ${r.start || r.end ? '' : `<label class="se-lb" for="se-r">Posunout po trase – na mapě se hýbe s tebou</label><input id="se-r" type="range" min="0" max="1000" value="${Math.round(cum[r.i] / tot * 1000)}" data-move>`}
            <div class="se-btns"><button type="button" class="btn primary" data-pick="${r.k}">Hotovo</button>${r.start || r.end ? '' : '<button type="button" class="btn se-del" data-del aria-label="Smazat zastávku">✕</button>'}</div>
          </div>` : ''}
          ${n < R.length - 1 ? `<button type="button" class="se-add" data-add="${r.k}">＋ zastávka sem</button>` : ''}
        </div></div>`;
    }).join('');
    const nmEl = listEl.querySelector('[data-name]');
    if (nmEl) {
      const r = R.find((x) => x.k === sel);
      const setName = (v) => {
        if (r.start) route.startName = v; else if (r.end) route.endName = v; else r.s.name = v;
        const b = nmEl.closest('.se-row').querySelector('.se-head b'); b.textContent = v || 'bez názvu – klepni'; b.classList.toggle('none', !v);
        onChange && onChange();
      };
      nmEl.oninput = () => { setName(nmEl.value.trim()); showSug(); };
      const noEl = listEl.querySelector('[data-note]');
      noEl.oninput = () => {
        const v = noEl.value.trim();
        if (r.start) route.startNote = v; else if (r.end) route.endNote = v; else if (v) r.s.note = v; else delete r.s.note;
        onChange && onChange();
      };
      // Našeptávač: místa do ~500 m od zastávky (hospody, kavárny, památky…), filtruje se podle psaní.
      const sugEl = listEl.querySelector('[data-sug]');
      const p = r.start || r.end ? pts[r.i] : r.s;
      let found = null;
      const showSug = () => {
        if (!found) { sugEl.innerHTML = '<span class="se-sl">Hledám místa v okolí…</span>'; return; }
        const q = looseName(nmEl.value);
        const l = found.filter((x) => !q || looseName(x.name).includes(q) || looseName(x.vicinity).includes(q)).filter((x) => x.name !== nmEl.value.trim()).slice(0, 6);
        sugEl.innerHTML = l.length ? `<span class="se-sl">V okolí:</span>${l.map((x) => `<button type="button" class="se-chip" data-sn="${esc(x.name)}">${esc(x.name)}</button>`).join('')}` : (found.length ? '' : '<span class="se-sl">V okolí nic nenašlo – napiš vlastní název.</span>');
      };
      sugEl.onclick = (e) => { const c = e.target.closest('[data-sn]'); if (!c) return; nmEl.value = c.dataset.sn; setName(c.dataset.sn); showSug(); };
      showSug();
      nearbyFor(p).then((l) => { if (!sugEl.isConnected) return; found = l; showSug(); });
    }
    const mv = listEl.querySelector('[data-move]');
    if (mv) {
      const k = sel;
      mv.oninput = () => {
        const d = (+mv.value / 1000) * tot; let i = 0; while (i < cum.length - 1 && cum[i + 1] <= d) i++;
        i = Math.max(1, Math.min(pts.length - 2, i));
        const x = list[k]; x.i = i; x.s.lat = +pts[i].lat.toFixed(5); x.s.lng = +pts[i].lng.toFixed(5);
        const at = timeAt(k); if (at) x.s.at = at;
        const row = mv.closest('.se-row'); row.querySelector('.se-head span').textContent = km(i); row.querySelector('.se-meta').textContent = meta({ k, i, s: x.s });
        if (marks[k + 1]) marks[k + 1].setLatLng([pts[i].lat, pts[i].lng]);
      };
      mv.onchange = () => {   // po puštění: seřadit podle polohy na trase
        const cur = list[k]; list.sort((a, b) => a.i - b.i); sel = list.indexOf(cur); writeBack(); redraw();
      };
    }
  }
  function redraw() { drawList(); drawMarks(); }
  const nearCache = new Map();
  function nearbyFor(p) {
    const key = `${(+p.lat).toFixed(4)},${(+p.lng).toFixed(4)}`;
    if (!nearCache.has(key)) nearCache.set(key, callFunction('nearbyPlaces', { lat: +p.lat, lng: +p.lng }).then((r) => (r && r.results) || []).catch(() => []));
    return nearCache.get(key);
  }
  function pick(k) { sel = sel === k ? -2 : k; redraw(); if (sel > -2) { const el = listEl.querySelector(`.se-row[data-k="${sel}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
  listEl.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]'), a = e.target.closest('[data-add]'), d = e.target.closest('[data-del]');
    if (p) { pick(+p.dataset.pick); return; }
    if (d) { list.splice(sel, 1); sel = -2; writeBack(); redraw(); return; }
    if (a) {
      const k = +a.dataset.add, R = rows(), here = R.find((x) => x.k === k), next = R[R.indexOf(here) + 1];
      const i = Math.max(1, Math.min(pts.length - 2, Math.round((here.i + next.i) / 2)));
      const s = { lat: +pts[i].lat.toFixed(5), lng: +pts[i].lng.toFixed(5), at: '', min: 0, name: '' };
      list.splice(k + 1, 0, { s, i }); const at = timeAt(k + 1); if (at) s.at = at; else delete s.at;
      sel = k + 1; writeBack(); redraw();
      const inp = listEl.querySelector('[data-name]'); if (inp) inp.focus();
    }
  });
  redraw();
}
