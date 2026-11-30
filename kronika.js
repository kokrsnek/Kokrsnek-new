// Kronika akce: u proběhlé akce v detailu shrnutí — ročník, kdo tam byl, check-iny (kdo kdy dorazil, fotky),
// co kdo přinesl, komentáře, kolik se během akce napsalo v chatu party a nejlepší hlášky, odkaz na fotky.
// Roční kronika (#/kronika/ROK) dá všechny proběhlé akce roku za sebou. Obojí jde uložit jako PDF
// (tisková stránka + window.print → „Uložit jako PDF“). Všechno se spočítá z dat, která už máme, nic se neukládá.
import { db, collection, query, where, getDocs } from './firebase.js';
import { esc, mono, icon, placeCoords } from './util.js';
import { faces, avatar } from './ui.js';
import { events, cachedAttendance, loadAttendance, cachedAlbum, loadAlbum, watchComments, watchItems } from './store.js';
import { pastEditions, ordinalOf } from './history.js';

const reactN = (m) => Object.values(m.reactions || {}).reduce((s, l) => s + (l || []).length, 0);
const lidi = (n) => `${n} ${n === 1 ? 'člověk' : n >= 2 && n <= 4 ? 'lidé' : 'lidí'}`;
const pl = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
const NEAR_M = 500;
const distM = (a, b) => { const R = 6371000, t = (x) => x * Math.PI / 180; const h = Math.sin(t(b.lat - a.lat) / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(t(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const hm = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
const dmy = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
const cache = new Map();

// Jednorázové načtení z watch* funkcí (první odpověď, pak odhlásit).
function once(watch, ev) {
  return new Promise((res) => {
    let done = false, un = null;
    const t = setTimeout(() => { if (!done) { done = true; res([]); if (un) un(); } }, 6000);
    un = watch(ev, (list) => { if (done) return; done = true; clearTimeout(t); res(list || []); setTimeout(() => un && un(), 0); });
    if (done && un) un();
  });
}

const window_ = (ev) => [new Date(ev.start.getTime() - 2 * 3600e3).toISOString(), new Date(ev.end.getTime() + 6 * 3600e3).toISOString()];

function chatDuring(ev) {
  const [from, to] = window_(ev);
  return getDocs(query(collection(db, 'chats', 'parta-vsichni', 'messages'), where('at', '>=', from), where('at', '<=', to)))
    .then((s) => s.docs.map((d) => d.data())).catch(() => []);
}
// Check-iny z „Kde jsi?“ během akce: ty, které si někdo k akci přiřadil, nebo do 500 m od místa akce.
function checkinsDuring(ev) {
  const [from, to] = window_(ev);
  const co = placeCoords(ev.place || '');
  return getDocs(query(collection(db, 'placeCheckins'), where('at', '>=', from), where('at', '<=', to)))
    .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
    .then((l) => l.filter((c) => c.user && (c.eventId === ev.id || (co && typeof c.lat === 'number' && distM(co, c) <= NEAR_M))))
    .then((l) => l.sort((a, b) => (a.at || '').localeCompare(b.at || '')))
    .catch(() => []);
}

export function kronikaData(ev) {
  if (cache.has(ev.id)) return cache.get(ev.id);
  const p = Promise.all([
    cachedAttendance(ev.id) || loadAttendance(ev).catch(() => null),
    chatDuring(ev),
    cachedAlbum(ev) !== undefined ? Promise.resolve(cachedAlbum(ev)) : loadAlbum(ev).catch(() => ''),
    checkinsDuring(ev),
    once(watchComments, ev).catch(() => []),
    once(watchItems, ev).catch(() => [])
  ]).then(([att, msgs, album, cis, comments, items]) => {
    const going = ((att || cachedAttendance(ev.id) || {}).going) || [];
    const texts = msgs.filter((m) => m.text && m.text.length >= 6 && m.text.length <= 140);
    const best = [...texts].sort((a, b) => reactN(b) - reactN(a) || (b.text.length - a.text.length)).slice(0, 2).filter((m) => reactN(m) > 0 || texts.length <= 6);
    // Příchody: první check-in každého člověka.
    const seen = new Set(), arrivals = [];
    cis.forEach((c) => { if (!seen.has(c.user)) { seen.add(c.user); arrivals.push(c); } });
    const ciPhotos = cis.flatMap((c) => [c.photo, ...(c.morePhotos || [])]).filter(Boolean);
    const brought = items.filter((i) => i.takenBy);
    const coms = comments.filter((c) => c.text);
    const topComs = [...coms].sort((a, b) => reactN(b) - reactN(a) || b.when - a.when).slice(0, 2);
    return {
      going, msgs, best, album: album || '', pics: msgs.filter((m) => m.image).length,
      arrivals, ciCount: cis.length, ciPhotos, brought, coms, topComs,
      ord: ordinalOf(ev, pastEditions(ev))
    };
  });
  cache.set(ev.id, p);
  return p;
}

const isEmpty = (k) => !k.going.length && !k.msgs.length && !k.album && !k.ciCount && !k.brought.length && !k.coms.length;

// HTML kroniky jedné akce. print = verze pro PDF (bez odkazů a interakce).
export function kronikaHtml(ev, k, { print = false, title = false } = {}) {
  const d = ev.start;
  const av = (n, s) => print ? `<span class="kp-av">${esc((n || '?').slice(0, 1))}</span>` : avatar(n, s);
  return `<div class="kron${print ? ' kp' : ''}">
    <div class="kron-h"><span>${mono('book', 26)} ${title ? esc(ev.title) : 'Kronika'}</span><small>${dmy(d)}${k.ord ? ` · ${k.ord}. ročník` : ''}</small></div>
    ${title && ev.place ? `<div class="kron-pl">${esc(ev.place)}</div>` : ''}
    ${k.going.length ? `<div class="kron-r">${print ? '' : faces(k.going, 6)}<span>${print ? esc(k.going.join(', ')) : k.going.length <= 3 ? esc(k.going.join(', ')) : `${esc(k.going.slice(0, 3).join(', '))} a ${k.going.length - 3} dalších`} · ${lidi(k.going.length)}</span></div>` : ''}
    ${k.arrivals.length ? `<div class="kron-s">${icon('pin', 18)} Check-iny <small>${pl(k.ciCount, 'check-in', 'check-iny', 'check-inů')}</small></div>
      <div class="kron-ci">${k.arrivals.slice(0, 8).map((c) => `<span>${av(c.user, 22)}<b>${esc(c.user)}</b><small>${hm(new Date(c.at))}${c.note ? ` · „${esc(c.note.slice(0, 40))}“` : ''}</small></span>`).join('')}</div>
      ${k.ciPhotos.length ? `<div class="kron-ph">${k.ciPhotos.slice(0, print ? 6 : 8).map((p) => `<img src="${esc(p)}" alt="" loading="lazy"${print ? '' : ' data-zoom'}>`).join('')}</div>` : ''}` : ''}
    ${k.brought.length ? `<div class="kron-s">${mono('bag', 18)} Přinesli</div><div class="kron-br">${k.brought.map((i) => `<span><b>${esc(i.name)}</b> – ${esc(i.takenBy)}</span>`).join('')}</div>` : ''}
    ${k.msgs.length ? `<div class="kron-r"><span>${mono('chat', 20)} ${pl(k.msgs.length, 'zpráva', 'zprávy', 'zpráv')} v chatu party${k.pics ? ` · ${mono('photo', 20)} ${pl(k.pics, 'fotka', 'fotky', 'fotek')}` : ''}</span></div>` : ''}
    ${k.best.map((m) => `<div class="kron-q">„${esc(m.text)}“<cite>– ${esc(m.from || '')}${reactN(m) ? ` · ${reactN(m)}× reakce` : ''}</cite></div>`).join('')}
    ${k.coms.length ? `<div class="kron-s">${mono('chat', 18)} Komentáře <small>${k.coms.length}</small></div>${k.topComs.map((c) => `<div class="kron-q">„${esc(c.text.slice(0, 160))}“<cite>– ${esc(c.user || '')}</cite></div>`).join('')}` : ''}
    ${k.album && !print ? `<a class="kron-al" href="${esc(k.album)}" target="_blank" rel="noopener">${mono('photo', 22)} Fotky z akce ›</a>` : ''}
    ${k.album && print ? `<div class="kron-r"><span>${mono('photo', 18)} Fotky: ${esc(k.album)}</span></div>` : ''}
  </div>`;
}

export async function fillKronika(box, ev) {
  if (!box) return;
  const k = await kronikaData(ev);
  if (!box.isConnected) return;
  if (isEmpty(k)) { box.innerHTML = ''; return; }
  const y = ev.start.getFullYear();
  box.innerHTML = kronikaHtml(ev, k) + `<div class="kron-acts"><button class="pill" data-kpdf>${icon('download', 16)} Uložit jako PDF</button><a class="pill" href="#/kronika/${y}">${mono('book', 16)} Kronika roku ${y} ›</a></div>`;
  box.querySelector('[data-kpdf]').onclick = () => printKronika(`Kronika – ${ev.title}`, [ev]);
}

// ---------- roční kronika ----------
const pastOfYear = (y) => events.list.filter((e) => !e.isTest && e.start && e.start.getFullYear() === y && e.end < new Date()).sort((a, b) => a.start - b.start);

export function renderYear(root, { year }) {
  const y = +year || new Date().getFullYear();
  root.innerHTML = `<div class="screen">
    <div class="top"><a class="ibtn" href="#/akce" data-back aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Kronika ${y}</div><div class="sub" data-ksub>proběhlé akce roku</div></div>
      <button class="ibtn" data-kpdf aria-label="Uložit jako PDF">${icon('download', 20)}</button></div>
    <div class="kyears">${[y - 1, y, y + 1].filter((x) => x <= new Date().getFullYear()).map((x) => `<a class="pill${x === y ? ' on' : ''}" href="#/kronika/${x}">${x}</a>`).join('')}</div>
    <div data-klist></div></div>`;
  const list = root.querySelector('[data-klist]');
  let alive = true;
  const draw = async () => {
    const evs = pastOfYear(y);
    root.querySelector('[data-ksub]').textContent = evs.length ? `${pl(evs.length, 'proběhlá akce', 'proběhlé akce', 'proběhlých akcí')}` : 'zatím žádná proběhlá akce';
    list.innerHTML = evs.map((e) => `<a class="kyev" href="#/akce/${encodeURIComponent(e.id)}" data-kev="${esc(e.id)}"><div class="kron"><div class="kron-h"><span>${mono('book', 24)} ${esc(e.title)}</span><small>${dmy(e.start)}</small></div><div class="sub">načítám…</div></div></a>`).join('');
    for (const e of evs) {
      if (!alive) return;
      const k = await kronikaData(e);
      const el = list.querySelector(`[data-kev="${CSS.escape(e.id)}"]`);
      if (el) el.innerHTML = isEmpty(k) ? `<div class="kron"><div class="kron-h"><span>${mono('book', 24)} ${esc(e.title)}</span><small>${dmy(e.start)}</small></div><div class="sub">Bez záznamů.</div></div>` : kronikaHtml(e, k, { title: true });
    }
  };
  if (events.loaded) draw(); else { const t = setInterval(() => { if (events.loaded) { clearInterval(t); draw(); } }, 300); }
  root.querySelector('[data-kpdf]').onclick = () => printKronika(`Kronika KoKrŠNeK ${y}`, pastOfYear(y));
  return () => { alive = false; };
}

// ---------- PDF (tisková stránka) ----------
export async function printKronika(title, evs) {
  const old = document.querySelector('.kprint'); if (old) old.remove();
  const box = document.createElement('div');
  box.className = 'kprint';
  box.innerHTML = `<div class="kp-wait">Připravuji kroniku…</div>`;
  document.body.appendChild(box);
  const ks = [];
  for (const e of evs) ks.push(await kronikaData(e));
  const parts = evs.map((e, i) => isEmpty(ks[i]) ? '' : kronikaHtml(e, ks[i], { print: true, title: true })).filter(Boolean);
  const all = new Set(); ks.forEach((k) => k.going.forEach((n) => all.add(n)));
  box.innerHTML = `<div class="kp-head"><div class="kp-logo">🐌 KoKrŠNeK</div><h1>${esc(title)}</h1>
      <div class="kp-sub">${evs.length > 1 ? `${pl(parts.length, 'akce', 'akce', 'akcí')} · ${pl(all.size, 'člověk', 'lidé', 'lidí')} · ` : ''}vytištěno ${dmy(new Date())} · tak život chode</div></div>
    ${parts.join('') || '<p>Žádné záznamy.</p>'}`;
  await Promise.all([...box.querySelectorAll('img')].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 4000); })));
  document.body.classList.add('printing');
  // Tisková stránka zůstane (na obrazovce skrytá), dokud tisk neskončí nebo se nepřejde jinam –
  // na iPhonu window.print() nečeká na zavření dialogu.
  const t0 = document.title;
  const done = () => { document.body.classList.remove('printing'); box.remove(); document.title = t0; window.removeEventListener('afterprint', done); window.removeEventListener('hashchange', done); };
  window.addEventListener('afterprint', done);
  window.addEventListener('hashchange', done);
  document.title = title;
  setTimeout(() => window.print(), 150);
}
