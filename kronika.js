// Kronika akce: u proběhlé akce v detailu shrnutí — ročník, kdo tam byl, check-iny (kdo kdy dorazil, fotky),
// co kdo přinesl, komentáře, kolik se během akce napsalo v chatu party a nejlepší hlášky, odkaz na fotky.
// Roční kronika (#/kronika/ROK) dá všechny proběhlé akce roku za sebou. Obojí jde uložit jako PDF
// (tisková stránka + window.print → „Uložit jako PDF“). Všechno se spočítá z dat, která už máme, nic se neukládá.
import { db, collection, query, where, getDocs } from './firebase.js';
import { esc, mono, icon, placeCoords } from './util.js';
import { routeSentence, routeHtml, programHtml, programLines, drawRouteMap, drawRouteCanvas } from './route.js';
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
  const co = ev.gps || placeCoords(ev.place || '');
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
    const missing = items.filter((i) => !i.takenBy);
    const coms = comments.filter((c) => c.text);
    const topComs = [...coms].sort((a, b) => reactN(b) - reactN(a) || b.when - a.when).slice(0, 2);
    return {
      going, msgs, best, album: album || '', pics: msgs.filter((m) => m.image).length,
      arrivals, ciCount: cis.length, ciPhotos, brought, missing, coms, topComs,
      ord: ordinalOf(ev, pastEditions(ev)), ev
    };
  });
  cache.set(ev.id, p);
  return p;
}

const isEmpty = (k) => !k.ev?.program && !k.ev?.route && !k.going.length && !k.msgs.length && !k.album && !k.ciCount && !k.brought.length && !k.coms.length;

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
  const d = ev.start;
  box.innerHTML = cardHtml(ev, k);
}
// Malá karta kroniky (detail akce, roční kronika). withTitle = název akce místo „Kronika“.
function cardHtml(ev, k, withTitle = false) {
  const d = ev.start;
  const bits = [k.going.length && lidi(k.going.length), ev.route && `${String(ev.route.km).replace('.', ',')} km`, k.ciCount && pl(k.ciCount, 'check-in', 'check-iny', 'check-inů'), k.coms.length && pl(k.coms.length, 'komentář', 'komentáře', 'komentářů')].filter(Boolean).join(' · ');
  const q = k.best[0] || null;
  return `<a class="kron kcard" href="#/kronika/akce/${encodeURIComponent(ev.id)}">
    <div class="kron-h"><span>${mono('book', 26)} ${withTitle ? esc(ev.title) : 'Kronika'}</span><small>${dmy(d)}${k.ord && !withTitle ? ` · ${k.ord}. ročník` : ''}</small></div>
    ${k.going.length || bits ? `<div class="kron-r">${k.going.length ? faces(k.going, 6) : ''}<span>${bits}</span></div>` : ''}
    ${q ? `<div class="kron-q">„${esc(q.text)}“<cite>– ${esc(q.from || '')}</cite></div>` : ''}
    <div class="kgo">Otevřít kroniku ›</div></a>`;
}

// ---------- vyprávění (souvislý text z dat) ----------
const DAY_ACC = ['neděli', 'pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu'];
const MON_GEN = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const NUM = ['', 'jeden', 'dva', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět', 'deset', 'jedenáct', 'dvanáct', 'třináct', 'čtrnáct', 'patnáct', 'šestnáct', 'sedmnáct', 'osmnáct', 'devatenáct', 'dvacet'];
const vAt = (d) => ([2, 3, 4, 12, 13, 14].includes(d.getHours()) ? 've ' : 'v ') + hm(d);
const lc = (s) => (s && s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);   // „Svařák“ → „svařák“ uprostřed věty
const andList = (l) => l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' a ' + l[l.length - 1];
export const longDate = (d) => `${DAY_ACC[d.getDay()]} ${d.getDate()}. ${MON_GEN[d.getMonth()]} ${d.getFullYear()}`;

export function kronikaStory(ev, k) {
  const P = [];
  const d = ev.start;
  const pre = [2, 3].includes(d.getDay()) ? 'Ve' : 'V';
  let p1 = `${pre} ${longDate(d)} jsme se sešli na akci <b>${esc(ev.title)}</b>${k.ord ? ` (${k.ord}. ročník${ev.place ? ', ' + esc(ev.place) : ''})` : ev.place ? ` – ${esc(ev.place)}` : ''}.`;
  if (k.going.length) p1 += ` ${k.going.length === 1 ? 'Byl to jediný účastník:' : `Sešlo se nás ${NUM[k.going.length] || k.going.length}:`} ${esc(andList(k.going))}.`;
  P.push(p1);
  if (k.arrivals.length) {
    const a = k.arrivals.slice(0, 6).map((c) => `<b>${esc(c.user)}</b> ${vAt(new Date(c.at))}${c.note ? ` („${esc(c.note.slice(0, 50))}“)` : ''}`);
    P.push(`Na místě se postupně hlásili ${andList(a)}${k.arrivals.length > 6 ? ' a další' : ''}.`);
  }
  const rs = routeSentence(ev);
  if (rs) P.push(rs);
  if (k.brought.length) {
    let p = `Na stůl přišlo: ${andList(k.brought.map((i) => `<b>${esc(lc(i.name))}</b> (${esc(i.takenBy)})`))}.`;
    if (k.missing.length) p += ` Nikdo si nezapsal: ${esc(andList(k.missing.map((i) => lc(i.name))))}.`;
    P.push(p);
  }
  if (k.msgs.length) {
    let p = `V chatu party padl${k.msgs.length === 1 ? 'a' : k.msgs.length <= 4 ? 'y' : 'o'} během akce ${pl(k.msgs.length, 'zpráva', 'zprávy', 'zpráv')}${k.pics ? ` a ${pl(k.pics, 'fotka', 'fotky', 'fotek')}` : ''}.`;
    if (k.best[0]) p += ` Nejvíc ${reactN(k.best[0]) ? 'reakcí sklidila' : 'se zapamatovala'} hláška „${esc(k.best[0].text)}“ (${esc(k.best[0].from || '')}).`;
    P.push(p);
  }
  if (k.coms.length) P.push(`K akci ${k.coms.length === 1 ? 'přibyl jeden komentář' : `přibyly ${pl(k.coms.length, 'komentář', 'komentáře', 'komentářů')}`}: ${k.topComs.map((c) => `${esc(c.user || '')} – „${esc(c.text.slice(0, 120))}“`).join('; ')}.`);
  if (k.album || k.ciPhotos.length) P.push(`${k.album ? 'Fotky z akce jsou v albu' : 'Fotky přibyly'}${k.ciPhotos.length ? `${k.album ? ',' : ''} ${pl(k.ciPhotos.length, 'další', 'další', 'dalších')} z check-inů` : ''}.`);
  return P;
}

const PLACE_IMG = { bouda: '/img/mista/bouda.jpg', hastrman: '/img/mista/hastrman.jpg', funibrouk: '/img/mista/funibrouk.jpg' };
function heroOf(ev, k) {
  const co = ev.gps || placeCoords(ev.place || '');
  if (co) for (const [key, img] of Object.entries(PLACE_IMG)) { const kc = placeCoords(key); if (kc && distM(co, kc) <= NEAR_M) return img; }
  return k.ciPhotos[0] || '';
}
const allPics = (k) => [...k.ciPhotos, ...k.msgs.filter((m) => m.image).map((m) => m.image)].slice(0, 6);

function viewA(ev, k) {
  const hero = heroOf(ev, k), pics = allPics(k);
  return `<div class="kzA">${hero ? `<div class="kz-ph" style="background-image:url('${esc(hero)}')"></div>` : ''}
    <div class="kz-paper"><div class="kz-orn">❦ Zápis do kroniky ❦</div><h1>${esc(ev.title)}</h1><div class="kz-dt">${longDate(ev.start)}${k.ord ? ` · ${k.ord}. ročník` : ''}</div>
    ${kronikaStory(ev, k).map((p) => `<p>${p}</p>`).join('')}
    ${programHtml(ev)}${routeHtml(ev)}
    ${pics.length ? `<div class="kz-pics">${pics.map((p) => `<img src="${esc(p)}" alt="" data-zoom>`).join('')}</div>` : ''}
    ${k.album ? `<a class="kz-al" href="${esc(k.album)}" target="_blank" rel="noopener">${mono('photo', 18)} Album fotek ›</a>` : ''}
    <div class="kz-sig">zapsal KoKrŠNeK · tak život chode</div></div></div>`;
}
function viewB(ev, k) {
  const hero = heroOf(ev, k), pics = allPics(k), story = kronikaStory(ev, k);
  const q = k.best[0];
  const facts = [[ev.route && String(ev.route.km).replace('.', ','), 'km'], [k.going.length, 'lidí'], [k.ciCount, 'check-inů'], [k.brought.length, 'věcí'], [k.coms.length, 'komentářů']].filter((f) => f[0]).slice(0, 4).filter((f) => f[0]);
  return `<div class="kzB"><div class="kz-hero"${hero ? ` style="background-image:url('${esc(hero)}')"` : ''}><div><b>${esc(ev.title)}</b><small>${longDate(ev.start)}${k.ord ? ` · ${k.ord}. ročník` : ''}${k.going.length ? ' · ' + lidi(k.going.length) : ''}</small></div></div>
    <div class="kz-art">${story.slice(0, 3).map((p) => `<p>${p}</p>`).join('')}
    ${q ? `<blockquote>„${esc(q.text)}“<cite>– ${esc(q.from || '')}${reactN(q) ? ` · ${reactN(q)}× reakce` : ''}</cite></blockquote>` : ''}
    ${story.slice(3).map((p) => `<p>${p}</p>`).join('')}
    ${routeHtml(ev)}${programHtml(ev)}
    ${pics.length ? `<div class="kz-pics">${pics.map((p) => `<img src="${esc(p)}" alt="" data-zoom>`).join('')}</div>` : ''}
    ${facts.length ? `<div class="kz-facts">${facts.map(([n, l]) => `<span><b>${n}</b>${l}</span>`).join('')}</div>` : ''}
    ${k.album ? `<a class="kz-al" href="${esc(k.album)}" target="_blank" rel="noopener">${mono('photo', 18)} Album fotek ›</a>` : ''}</div></div>`;
}

const TAB_KEY = 'kk2KronTab';
export function renderEvent(root, { id }) {
  const ev = events.list.find((e) => e.id === id);
  let tab = 'A'; try { tab = localStorage.getItem(TAB_KEY) || 'A'; } catch (e) { /* nic */ }
  root.innerHTML = `<div class="screen kzscr"><div class="top"><a class="ibtn" href="#/akce/${encodeURIComponent(id)}" data-back aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Kronika</div></div></div>
    <div class="seg kz-tabs"><button data-kt="A">Zápis</button><button data-kt="B">Článek</button></div>
    <div data-kbody><div class="empty">${ev ? 'Píšu kroniku…' : 'Akce nenalezena.'}</div></div>
    ${ev ? `<div class="kz-btns"><button class="btn primary" data-kpdf>${icon('download', 18)} Uložit PDF</button><a class="btn" href="#/kronika/${ev.start.getFullYear()}">${mono('book', 18)} Rok ${ev.start.getFullYear()} ›</a></div>` : ''}</div>`;
  if (!ev) return;
  let k = null;
  const draw = () => {
    root.querySelectorAll('[data-kt]').forEach((b) => b.classList.toggle('on', b.dataset.kt === tab));
    root.querySelector('.kzscr').classList.toggle('paper', tab === 'A');
    if (k) { root.querySelector('[data-kbody]').innerHTML = isEmpty(k) ? '<div class="empty">K téhle akci zatím nic nemáme.</div>' : tab === 'A' ? viewA(ev, k) : viewB(ev, k); drawRouteMap(root.querySelector('[data-rmap]'), ev); }
  };
  root.querySelectorAll('[data-kt]').forEach((b) => { b.onclick = () => { tab = b.dataset.kt; try { localStorage.setItem(TAB_KEY, tab); } catch (e) { /* nic */ } draw(); }; });
  draw();
  kronikaData(ev).then((x) => { k = x; if (root.isConnected) draw(); });
  root.querySelector('[data-kpdf]').onclick = () => savePdf(`Kronika – ${ev.title}`, [ev], tab);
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
    list.innerHTML = evs.map((e) => `<div class="kyev" data-kev="${esc(e.id)}"><div class="kron"><div class="kron-h"><span>${mono('book', 24)} ${esc(e.title)}</span><small>${dmy(e.start)}</small></div><div class="sub">načítám…</div></div></div>`).join('');
    for (const e of evs) {
      if (!alive) return;
      const k = await kronikaData(e);
      const el = list.querySelector(`[data-kev="${CSS.escape(e.id)}"]`);
      if (el) el.outerHTML = isEmpty(k) ? `<div class="kron"><div class="kron-h"><span>${mono('book', 24)} ${esc(e.title)}</span><small>${dmy(e.start)}</small></div><div class="sub">Bez záznamů.</div></div>` : cardHtml(e, k, true);
    }
  };
  if (events.loaded) draw(); else { const t = setInterval(() => { if (events.loaded) { clearInterval(t); draw(); } }, 300); }
  root.querySelector('[data-kpdf]').onclick = () => { let t = 'A'; try { t = localStorage.getItem(TAB_KEY) || 'A'; } catch (e) { /* nic */ } savePdf(`Kronika KoKrŠNeK ${y}`, pastOfYear(y), t); };
  return () => { alive = false; };
}

// ---------- PDF: vykreslí se v telefonu do obrázků A4 a zabalí do PDF (bez tisku – ten připnutá aplikace na iPhonu neumí) ----------
const PW = 1240, PH = 1754, M = 96;   // A4 při 150 dpi
const loadImg = (src) => new Promise((res) => {
  if (!src) return res(null);
  const im = new Image(); if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
  im.onload = () => res(im); im.onerror = () => res(null); im.src = src; setTimeout(() => res(null), 8000);
});
const plainRuns = (html) => {   // „text <b>tučně</b>“ → [{t, b}]
  const tmp = document.createElement('div'); const out = [];
  html.split(/(<b>|<\/b>)/).reduce((bold, part) => {
    if (part === '<b>') return true; if (part === '</b>') return false;
    tmp.innerHTML = part; if (tmp.textContent) out.push({ t: tmp.textContent, b: bold }); return bold;
  }, false);
  return out;
};

async function renderPages(title, evs, tab) {
  const A = tab === 'A';
  const C = A ? { bg: '#fbf6ea', ink: '#3b2a16', mute: '#7a5f3a', acc: '#a0522d', font: 'Georgia, "Times New Roman", serif' }
              : { bg: '#ffffff', ink: '#0b3a48', mute: '#4d7486', acc: '#0b5c73', font: 'Poppins, system-ui, sans-serif' };
  const pages = []; let cv, cx, y;
  const newPage = () => {
    cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; cx = cv.getContext('2d');
    cx.fillStyle = C.bg; cx.fillRect(0, 0, PW, PH);
    if (A) { cx.strokeStyle = '#d9c7a0'; cx.lineWidth = 3; cx.strokeRect(40, 40, PW - 80, PH - 80); }
    cx.fillStyle = C.mute; cx.font = `22px ${C.font}`; cx.textAlign = 'center';
    cx.fillText(`🐌 KoKrŠNeK · ${title} · ${pages.length + 1}`, PW / 2, PH - 56); cx.textAlign = 'left';
    pages.push(cv); y = M;
  };
  const need = (h) => { if (y + h > PH - 120) newPage(); };
  const text = (s, size, { bold = false, italic = false, color = C.ink, align = 'left', lh = 1.5 } = {}) => {
    cx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${C.font}`; cx.fillStyle = color; cx.textAlign = align;
    need(size * lh); cx.fillText(s, align === 'center' ? PW / 2 : M, y + size); y += size * lh; cx.textAlign = 'left';
  };
  const para = (html, size = 30) => {   // zalamování s tučnými úseky
    const words = []; plainRuns(html).forEach((r) => r.t.split(/(\s+)/).forEach((w) => { if (w) words.push({ w, b: r.b }); }));
    const lh = size * 1.55; let line = [], wd = 0; const maxW = PW - 2 * M; const ind = A ? 40 : 0; let first = true;
    const f = (b) => `${b ? 'bold ' : ''}${size}px ${C.font}`;
    const flush = () => {
      need(lh); let x = M + (first ? ind : 0);
      line.forEach((t) => { cx.font = f(t.b); cx.fillStyle = C.ink; cx.fillText(t.w, x, y + size); x += cx.measureText(t.w).width; });
      y += lh; line = []; wd = 0; first = false;
    };
    for (const t of words) {
      cx.font = f(t.b); const w = cx.measureText(t.w).width;
      if (/^\s+$/.test(t.w) && !line.length) continue;
      if (wd + w > maxW - (first ? ind : 0) && line.length) { flush(); if (/^\s+$/.test(t.w)) continue; }
      line.push(t); wd += w;
    }
    if (line.length) flush();
    y += size * 0.5;
  };
  const cover = async (src, h) => {
    const im = await loadImg(src); if (!im) return;
    need(h); const W = PW - 2 * M, r = Math.max(W / im.width, h / im.height), sw = W / r, sh = h / r;
    cx.save(); cx.beginPath(); cx.roundRect(M, y, W, h, 24); cx.clip();
    if (A) cx.filter = 'sepia(.35)';
    cx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, M, y, W, h); cx.restore(); y += h + 30;
  };
  const grid = async (srcs) => {
    const ims = (await Promise.all(srcs.map(loadImg))).filter(Boolean); if (!ims.length) return;
    const gap = 18, s = (PW - 2 * M - 2 * gap) / 3;
    for (let i = 0; i < ims.length; i += 3) {
      need(s + gap);
      ims.slice(i, i + 3).forEach((im, j) => { const r = Math.max(s / im.width, s / im.height), sw = s / r, sh = s / r, x = M + j * (s + gap);
        cx.save(); cx.beginPath(); cx.roundRect(x, y, s, s, 16); cx.clip(); cx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, s, s); cx.restore(); });
      y += s + gap;
    }
  };
  newPage();
  if (evs.length > 1) { y += 280; text('🐌 KoKrŠNeK', 40, { bold: true, color: C.acc, align: 'center' }); text(title, 64, { bold: true, align: 'center', lh: 1.4 }); text(`${pl(evs.length, 'akce', 'akce', 'akcí')} · tak život chode`, 30, { italic: A, color: C.mute, align: 'center' }); newPage(); }
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i], k = await kronikaData(ev);
    if (isEmpty(k)) continue;
    if (i && y > M) { if (y > PH * 0.55) newPage(); else y += 50; }
    await cover(heroOf(ev, k), 420);
    if (A) text('❦  Zápis do kroniky  ❦', 26, { italic: true, color: C.acc, align: 'center' });
    text(ev.title, 52, { bold: true, align: A ? 'center' : 'left', lh: 1.35 });
    text(`${longDate(ev.start)}${k.ord ? ` · ${k.ord}. ročník` : ''}${ev.place ? ` · ${ev.place}` : ''}`, 28, { italic: A, color: C.mute, align: A ? 'center' : 'left', lh: 2 });
    kronikaStory(ev, k).forEach((p) => para(p));
    const prog = programLines(ev);
    if (prog.length) {
      y += 10; need(60 + prog.length * 44); text('Program', 34, { bold: true, color: C.acc, lh: 1.6 });
      prog.forEach((l) => { const m = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–—]?\s*(.*)$/); para(m ? `<b>${esc(m[1].replace('.', ':'))}</b>  ${esc(m[2])}` : esc(l), 26); y -= 8; });
      y += 14;
    }
    if (ev.route) {
      need(490); text('Trasa', 34, { bold: true, color: C.acc, lh: 1.6 });
      cx.fillStyle = A ? '#f3ead4' : '#eef5f7'; cx.beginPath(); cx.roundRect(M, y, PW - 2 * M, 330, 22); cx.fill();
      drawRouteCanvas(cx, ev, M, y, PW - 2 * M, 330, C.ink, A ? '#b45309' : '#e2572b'); y += 350;
      const r = ev.route, t0 = r.t0 && new Date(r.t0), t1 = r.t1 && new Date(r.t1);
      text([`${String(r.km).replace('.', ',')} km`, r.up && `↑ ${r.up} m`, t0 && t1 && `${hm(t0)}–${hm(t1)}`, r.max && `max ${r.max} m n. m.`].filter(Boolean).join('   ·   '), 28, { bold: true, align: 'center', lh: 1.8 });
      (r.stops || []).forEach((st, j) => para(`<b>${j + 1}</b>  ${esc(st.name || 'zastávka')} – ${hm(new Date(st.at))}, ${st.min} min`, 24));
      y += 10;
    }
    await grid(allPics(k));
    if (k.album) text(`Album fotek: ${k.album}`, 22, { color: C.mute });
    if (A) text('zapsal KoKrŠNeK · tak život chode', 24, { italic: true, color: C.mute, align: 'center' });
  }
  return pages;
}

// Ruční PDF: každá stránka = jeden JPEG (DCTDecode).
async function pagesToPdf(pages) {
  const enc = new TextEncoder(); const parts = []; const offs = []; let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const jpgs = [];
  for (const cv of pages) jpgs.push(new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.86))).arrayBuffer()));
  const n = pages.length, obj = (i) => { offs[i] = len; };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1); push('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n');
  obj(2); push(`2 0 obj<</Type/Pages/Count ${n}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>endobj\n`);
  pages.forEach((_, i) => {
    const p = 3 + i * 3, c = p + 1, im = p + 2, cs = `q 595.28 0 0 841.89 0 0 cm /I Do Q`;
    obj(p); push(`${p} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${im} 0 R>>>>/Contents ${c} 0 R>>endobj\n`);
    obj(c); push(`${c} 0 obj<</Length ${cs.length}>>stream\n${cs}\nendstream endobj\n`);
    obj(im); push(`${im} 0 obj<</Type/XObject/Subtype/Image/Width ${PW}/Height ${PH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpgs[i].length}>>stream\n`); push(jpgs[i]); push('\nendstream endobj\n');
  });
  const total = 3 + n * 3, xref = len;
  push(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${total}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function savePdf(title, evs, tab = 'A') {
  const wait = document.createElement('div'); wait.className = 'backdrop';
  wait.innerHTML = `<div class="sheet" style="text-align:center"><div class="grab"></div><h3>${mono('book', 24)} Píšu PDF…</h3><p class="sub" data-pst>vykresluji stránky</p></div>`;
  document.body.appendChild(wait);
  const off = () => { wait.remove(); window.removeEventListener('hashchange', off); };
  window.addEventListener('hashchange', off);
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const pages = await renderPages(title, evs, tab);
    wait.querySelector('[data-pst]').textContent = `${pl(pages.length, 'stránka', 'stránky', 'stránek')} hotovo`;
    const blob = await pagesToPdf(pages);
    const name = title.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() + '.pdf';
    const file = new File([blob], name, { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    // Sdílení musí spustit klepnutí – proto tlačítko až teď (po vykreslení).
    wait.querySelector('.sheet').innerHTML = `<div class="grab"></div><h3>${mono('book', 24)} PDF je hotové</h3><p class="sub">${esc(name)} · ${pl(pages.length, 'stránka', 'stránky', 'stránek')}</p>
      <button class="btn primary block" data-pshare style="margin-top:12px">${icon('download', 18)} Uložit / sdílet PDF</button>
      <a class="btn block" href="${url}" download="${esc(name)}" target="_blank" style="margin-top:8px">Otevřít PDF</a>
      <button class="btn block" data-px style="margin-top:8px">Zavřít</button>`;
    const share = wait.querySelector('[data-pshare]');
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) share.remove();
    else share.onclick = async () => { try { await navigator.share({ files: [file], title }); } catch (e) { /* zrušeno */ } };
    wait.querySelector('[data-px]').onclick = () => { wait.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  } catch (e) {
    console.error('PDF', e);
    wait.querySelector('.sheet').innerHTML = `<div class="grab"></div><h3>PDF se nepovedlo</h3><p class="sub">${esc(String(e && e.message || e))}</p><button class="btn block" data-px>Zavřít</button>`;
    wait.querySelector('[data-px]').onclick = () => wait.remove();
  }
}
