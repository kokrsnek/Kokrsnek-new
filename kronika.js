// Kronika akce: u proběhlé akce v detailu shrnutí — ročník, kdo tam byl, check-iny (kdo kdy dorazil, fotky),
// co kdo přinesl, komentáře, kolik se během akce napsalo v chatu party a nejlepší hlášky, odkaz na fotky.
// Roční kronika (#/kronika/ROK) dá všechny proběhlé akce roku za sebou. Obojí jde uložit jako PDF
// (tisková stránka + window.print → „Uložit jako PDF“). Všechno se spočítá z dat, která už máme, nic se neukládá.
import { nameLabel } from './config.js';
import { db, collection, query, where, getDocs, doc, getDoc, callFunction } from './firebase.js';
import { esc, mono, icon, placeCoords } from './util.js';
import { DEMO } from './kronika-demo.js';
import { routeSentence, routeNotes, paraIndex, routeHtml, programHtml, programLines, drawRouteMap, drawRouteCanvas, sketch, sketchMapper, sketchStory } from './route.js';
import { trampify, TRAMP } from './ikony.js';
import { faces, avatar, toast } from './ui.js';
import { events, cachedAttendance, loadAttendance, cachedAlbum, loadAlbum, watchComments, watchItems } from './store.js';
import { pastEditions, ordinalOf } from './history.js';
import { isAdmin } from './auth.js';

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
  if (ev.demo) return Promise.resolve(demoData());
  if (cache.has(ev.id)) return cache.get(ev.id);
  const p = Promise.all([
    cachedAttendance(ev.id) || loadAttendance(ev).catch(() => null),
    chatDuring(ev),
    cachedAlbum(ev) !== undefined ? Promise.resolve(cachedAlbum(ev)) : loadAlbum(ev).catch(() => ''),
    checkinsDuring(ev),
    once(watchComments, ev).catch(() => []),
    once(watchItems, ev).catch(() => []),
    getDoc(doc(db, 'v2_kronika', ev.id)).then((s) => (s.exists() ? s.data() : null)).catch(() => null)
  ]).then(([att, msgs, album, cis, comments, items, custom]) => ({ ...build(ev, att, msgs, album, cis, comments, items), custom }));
  cache.set(ev.id, p);
  return p;
}
function build(ev, att, msgs, album, cis, comments, items) {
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
      ord: ev.demo ? 12 : ordinalOf(ev, pastEditions(ev)), ev
    };
}

// Ukázková akce pro správce: vymyšlená data, nic z databáze.
export const DEMO_EV = {
  id: 'ukazka', demo: true, title: '12. Mikuláš u Hastrmana (ukázka)', place: 'Hastrman', isTest: true,
  start: new Date(2025, 11, 6, 8, 30), end: new Date(2025, 11, 6, 23, 0), allDay: false, photoAlbum: 'https://photos.app.goo.gl/',
  program: DEMO.program, route: DEMO.route, routeTo: 'bouda', gps: null
};
function demoData() {
  const msgs = DEMO.msgs.map((m) => ({ ...m, when: new Date(m.at) }));
  const coms = DEMO.comments.map((c, i) => ({ id: 'c' + i, user: c.user, text: c.text, at: c.at, when: new Date(c.at), reactions: { '👍': DEMO.going.slice(0, c.likes) } }));
  return build(DEMO_EV, { going: DEMO.going }, msgs, DEMO_EV.photoAlbum, DEMO.checkins, coms, DEMO.items);
}

const isEmpty = (k) => !k.ev?.program && !k.ev?.route && !k.going.length && !k.msgs.length && !k.album && !k.ciCount && !k.brought.length && !k.coms.length;

// HTML kroniky jedné akce. print = verze pro PDF (bez odkazů a interakce).
export function kronikaHtml(ev, k, { print = false, title = false } = {}) {
  const d = ev.start;
  const av = (n, s) => print ? `<span class="kp-av">${esc((n || '?').slice(0, 1))}</span>` : avatar(n, s);
  return `<div class="kron${print ? ' kp' : ''}">
    <div class="kron-h"><span>${mono('book', 26)} ${title ? esc(ev.title) : 'Kronika'}</span><small>${dmy(d)}${k.ord ? ` · ${k.ord}. ročník` : ''}</small></div>
    ${title && ev.place ? `<div class="kron-pl">${esc(ev.place)}</div>` : ''}
    ${k.going.length ? `<div class="kron-r">${print ? '' : faces(k.going, 6)}<span>${print ? esc(k.going.map(nameLabel).join(', ')) : k.going.length <= 3 ? esc(k.going.map(nameLabel).join(', ')) : `${esc(k.going.slice(0, 3).map(nameLabel).join(', '))} a ${k.going.length - 3} dalších`} · ${lidi(k.going.length)}</span></div>` : ''}
    ${k.arrivals.length ? `<div class="kron-s">${icon('pin', 18)} Check-iny <small>${pl(k.ciCount, 'check-in', 'check-iny', 'check-inů')}</small></div>
      <div class="kron-ci">${k.arrivals.slice(0, 8).map((c) => `<span>${av(c.user, 22)}<b>${esc(nameLabel(c.user))}</b><small>${hm(new Date(c.at))}${c.note ? ` · „${esc(c.note.slice(0, 40))}“` : ''}</small></span>`).join('')}</div>
      ${k.ciPhotos.length ? `<div class="kron-ph">${k.ciPhotos.slice(0, print ? 6 : 8).map((p) => `<img src="${esc(p)}" alt="" loading="lazy"${print ? '' : ' data-zoom'}>`).join('')}</div>` : ''}` : ''}
    ${k.brought.length ? `<div class="kron-s">${mono('bag', 18)} Přinesli</div><div class="kron-br">${k.brought.map((i) => `<span><b>${esc(i.name)}</b> – ${esc(nameLabel(i.takenBy))}</span>`).join('')}</div>` : ''}
    ${k.msgs.length ? `<div class="kron-r"><span>${mono('chat', 20)} ${pl(k.msgs.length, 'zpráva', 'zprávy', 'zpráv')} v chatu party${k.pics ? ` · ${mono('photo', 20)} ${pl(k.pics, 'fotka', 'fotky', 'fotek')}` : ''}</span></div>` : ''}
    ${k.best.map((m) => `<div class="kron-q">„${esc(m.text)}“<cite>– ${esc(nameLabel(m.from || ''))}${reactN(m) ? ` · ${reactN(m)}× reakce` : ''}</cite></div>`).join('')}
    ${k.coms.length ? `<div class="kron-s">${mono('chat', 18)} Komentáře <small>${k.coms.length}</small></div>${k.topComs.map((c) => `<div class="kron-q">„${esc(c.text.slice(0, 160))}“<cite>– ${esc(nameLabel(c.user || ''))}</cite></div>`).join('')}` : ''}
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
    ${q ? `<div class="kron-q">„${esc(q.text)}“<cite>– ${esc(nameLabel(q.from || ''))}</cite></div>` : ''}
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
// Datum akce do hlavičky kroniky: vícedenní jako rozsah („25.–27. září 2026“), jinak den v týdnu a datum.
export function eventDate(ev) {
  const s = ev.start, e = ev.end ? new Date(ev.end.getTime() - (ev.allDay ? 86400000 : 1)) : s;
  if (!e || e.toDateString() === s.toDateString() || e < s) return longDate(s);
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) return `${s.getDate()}.–${e.getDate()}. ${MON_GEN[s.getMonth()]} ${s.getFullYear()}`;
  if (s.getFullYear() === e.getFullYear()) return `${s.getDate()}. ${MON_GEN[s.getMonth()]} – ${e.getDate()}. ${MON_GEN[e.getMonth()]} ${s.getFullYear()}`;
  return `${s.getDate()}. ${s.getMonth() + 1}. ${s.getFullYear()} – ${e.getDate()}. ${e.getMonth() + 1}. ${e.getFullYear()}`;
}

// ---------- vyprávění ----------
// Rod podle jména: na -a jsou holky, kromě klučičích přezdívek.
const MALE_A = /^(míra|mira|honza|jirka|pepa|franta|standa|láďa|vláďa|ťoťa|kuba|vojta|péťa|mates|béďa|jarda|tonda|zbyňa|míša|šimon)$/i;
const fem = (n) => /a$/i.test((n || '').trim()) && !MALE_A.test((n || '').trim());
const v = (n, m, f) => (fem(n) ? f : m);
// 4. pád u věcí: „bečka piva“ → „bečku piva“, „studená voda“ → „studenou vodu“.
const NOT_FEM = /^(chleba|táta|kafe)$/i;
function acc(name) {
  const w = name.split(' ');
  let k = 0;
  while (k < w.length - 1 && /á$/i.test(w[k])) k++;
  if (/ice$/i.test(w[k])) { w[k] = w[k].replace(/ice$/i, 'ici'); for (let i = 0; i < k; i++) w[i] = w[i].replace(/á$/i, 'ou'); return w.join(' '); }   // hořčice → hořčici
  if (/enci$/i.test(w[k])) { w[k] = w[k].replace(/enci$/i, 'ence'); return w.join(' '); }   // utopenci → utopence
  if (!/[^aeiouyáéíóúůýě]a$/i.test(w[k]) || NOT_FEM.test(w[k])) return name;
  for (let i = 0; i < k; i++) w[i] = w[i].replace(/á$/i, 'ou');
  w[k] = w[k].replace(/a$/i, 'u');
  return w.join(' ');
}
const HEAVY = /bečk|sud|centrál|stan|dřev|gril|kotel|lavic|stůl|plachta|reprák|aparát|bedn/i;
const DRINK = /piv|rum|slivov|vín|svařák|kořal|limo|whisk|fernet|becher|griotk/i;
const GEAR = /chlazen|prodluž|kabel|světl|lamp|nádobí|kelímk|ubrus|uhlí|podpal|sirky|zapalova/i;
const kind = (n) => (HEAVY.test(n) ? 'h' : GEAR.test(n) ? 'g' : DRINK.test(n) ? 'd' : 'f');
const numF = (n) => (n === 1 ? 'jedna' : n === 2 ? 'dvě' : NUM[n] || String(n));   // ženský rod: jedna zpráva, dvě fotky
const numM = (n) => (n === 2 ? 'dva' : NUM[n] || String(n));
const capF = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Zápis upravený správcem podle poznámek (v2_kronika/{id}.paras, tučně jako **…**) má přednost.
const mdPara = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
export function kronikaStory(ev, k) {
  if (k.custom && k.custom.paras && k.custom.paras.length) return k.custom.paras.map(mdPara);
  return autoStory(ev, k);
}
// Původní zápis v prostém textu pro úpravu (tučné → **…**).
const plainPara = (h) => h.replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// Aktuální zápis (upravený nebo automatický) jako prostý text pro ruční úpravu.
const storyPlain = (ev, k) => (k.custom && k.custom.paras && k.custom.paras.length ? k.custom.paras : autoStory(ev, k).map(plainPara)).join('\n\n');
function autoStory(ev, k) {
  const P = [];
  const d = ev.start;
  // Kdo přišel
  // Úvodní „Sešlo se nás…“ se už nepíše (lidi jsou v hlavičce a v příchodech); zůstává jen ročník.
  const g = k.going;
  if (k.ord) P.push(`Byl to už ${k.ord}. ročník.`);
  else if (!g.length) P.push(`${capF(longDate(d))}${ev.place ? ` – ${esc(ev.place)}` : ''}.`);
  // Příchody z check-inů
  if (k.arrivals.length) {
    const a = k.arrivals.slice(0, 5);
    const note = (c) => (c.note ? ` („${esc(c.note.slice(0, 50))}“)` : '');
    let p = `${v(a[0].user, 'První dorazil', 'První dorazila')} <b>${esc(nameLabel(a[0].user))}</b> ${vAt(new Date(a[0].at))}${note(a[0])}`;
    if (a.length > 1) p += `, po ${fem(a[0].user) ? 'ní' : 'něm'} ${andList(a.slice(1).map((c) => `<b>${esc(nameLabel(c.user))}</b> ${vAt(new Date(c.at))}${note(c)}`))}`;
    P.push(p + (k.arrivals.length > 5 ? ' a další.' : '.'));
  }
  const rs = routeSentence(ev);
  if (rs) P.push(rs);
  const rn = routeNotes(ev);
  if (rn) P.push(rn);
  // Co kdo přinesl – po lidech, sloveso podle druhu věci
  if (k.brought.length) {
    const by = new Map();
    k.brought.forEach((i) => { if (!by.has(i.takenBy)) by.set(i.takenBy, []); by.get(i.takenBy).push(i.name); });
    const parts = [...by.entries()].map(([who, list], idx) => {
      const grp = { h: [], d: [], f: [], g: [] };
      list.forEach((n) => grp[kind(n)].push(`${esc(acc(lc(n)))}`));
      const vb = [];
      const heavyDrink = [...grp.h, ...grp.d];
      if (grp.h.length) vb.push(`${v(who, 'přitáhl', 'přitáhla')} ${andList(heavyDrink)}`);
      else if (grp.d.length) vb.push(`${v(who, 'dovezl', 'dovezla')} ${andList(grp.d)}`);
      if (grp.g.length) vb.push(`${v(who, 'postaral se o', 'postarala se o')} ${andList(grp.g)}`);
      if (grp.f.length) vb.push(`${v(who, 'přinesl', 'přinesla')} ${andList(grp.f)}`);
      return { who, one: vb.length === 1, verb: vb[0].split(' ').slice(0, vb[0].startsWith('postara') ? 3 : 1).join(' '), html: `<b>${esc(nameLabel(who))}</b> ${vb.length > 1 ? vb.slice(0, -1).join(', ') + ' a ' + vb[vb.length - 1] : vb[0]}` };
    });
    // Lidi se stejným slovesem jednou větou: „Gudas dovezl svařák, Pif rum a Šuraj slivovici.“
    const sent = [], used = new Set();
    parts.forEach((x, i) => {
      if (used.has(i)) return;
      used.add(i);
      if (!x.one) { sent.push(x.html); return; }
      const same = parts.map((y, j) => [y, j]).filter(([y, j]) => !used.has(j) && y.one && y.verb === x.verb).slice(0, 3);
      if (!same.length) { sent.push(x.html); return; }
      same.forEach(([, j]) => used.add(j));
      const rest = same.map(([y]) => y.html.replace(` ${y.verb} `, ' '));
      sent.push([x.html, ...rest].slice(0, -1).join(', ') + ' a ' + rest[rest.length - 1]);
    });
    let p = sent.map((x) => x + '.').join(' ');
    const all = k.brought.map((i) => i.name).join(' ');
    const extra = [];
    if (/piv|bečk|sud/i.test(all) && /chlazen/i.test(all)) extra.push('pivo teklo studené');
    if (/centrál/i.test(all) && /prodluž|světl|lamp/i.test(all)) extra.push('světlo svítilo');
    if (extra.length) p = p.replace(/\.$/, '') + ` – takže ${andList(extra)}.`;
    else if (!k.missing.length && k.brought.length >= 3) p = p.replace(/\.$/, '') + ' – takže nechybělo vůbec nic.';
    if (k.missing.length) p += ` Na ${k.missing.length === 1 ? acc(lc(k.missing[0].name)) : esc(andList(k.missing.map((i) => acc(lc(i.name)))))} se tentokrát zapomnělo.`;
    P.push(p);
  }
  // Komentáře k akci – chronologicky jako rozhovor
  const coms = [...k.topComs].sort((a, b) => (a.when || 0) - (b.when || 0));
  const late = ev.allDay || ev.end.getHours() >= 22 || ev.end.getHours() <= 4 || /večer|noc/i.test(ev.title);
  let talk = '';
  if (coms.length) {
    const q = (c) => `„${esc(c.text.slice(0, 110))}“`;
    talk = `${esc(nameLabel(coms[0].user || ''))} ${v(coms[0].user, 'hlásil', 'hlásila')} ${q(coms[0])}`;
    if (coms[1]) talk += ` a ${esc(nameLabel(coms[1].user || ''))} to ${v(coms[1].user, 'shrnul', 'shrnula')}: ${q(coms[1])}`;
    talk += '.';
  }
  if (/kapel|country|koncert|muzik|hudb|kytar|zpív|bigbít/i.test(ev.title + ' ' + coms.map((c) => c.text).join(' ')) && late) talk = 'Hrálo se dlouho do noci. ' + talk;
  if (talk.trim()) P.push(talk.trim());
  // Chat
  if (k.msgs.length) {
    let p = `V chatu ${k.msgs.length === 1 ? 'padla jedna zpráva' : `${k.msgs.length <= 4 ? 'padly' : 'padlo'} ${numF(k.msgs.length)} ${k.msgs.length <= 4 ? 'zprávy' : 'zpráv'}`}${k.pics ? ` a ${k.pics === 1 ? 'jedna fotka' : `${numF(k.pics)} ${k.pics <= 4 ? 'fotky' : 'fotek'}`}` : ''}.`;
    if (k.best[0]) p += ` Hláška dne: „${esc(k.best[0].text)}“ – ${esc(k.best[0].from || '')}.`;
    P.push(p);
  }
  P.push(`${k.album ? 'Fotky jsou v albu. ' : ''}Tak život chode.`);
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
  const rot = [-4, 3, -2, 4, -3, 2];
  return `<div class="kzA">${hero ? `<div class="kz-tph"><img src="${esc(hero)}" alt="" data-zoom></div>` : ''}
    <div class="kz-nb"><div class="kz-holes"></div>
    <h1>${esc(ev.title)}</h1><p class="kz-nbdt">${eventDate(ev)}${ev.place ? ` · ${esc(ev.place)}` : ''}</p>
    ${programHtml(ev)}
    <div class="kz-story" data-story>${kronikaStory(ev, k).map((p) => `<p>${trampify(p)}</p>`).join('')}</div>
    ${routeHtml(ev, false)}
    ${pics.length ? `<div class="kz-pols">${pics.map((p, i) => `<div class="kz-pol" style="transform:rotate(${rot[i % 6]}deg)"><img src="${esc(p)}" alt="" data-zoom></div>`).join('')}</div>` : ''}
    ${k.album ? `<p><a class="kz-al" href="${esc(k.album)}" target="_blank" rel="noopener">${mono('photo', 18)} album fotek ›</a></p>` : ''}
    <p class="kz-nbsig">zapsal kronikář ~ ${trampify('🐌')}</p>
    <div class="kz-stamp"><div>🐌<br>T.O.<br>KoKrŠNeK<br>${ev.start.getFullYear()}</div></div></div></div>`;
}
function viewB(ev, k) {
  const hero = heroOf(ev, k), pics = allPics(k), story = kronikaStory(ev, k);
  const q = k.best[0];
  const facts = [[ev.route && String(ev.route.km).replace('.', ','), 'km'], [k.going.length, 'lidí'], [k.ciCount, 'check-inů'], [k.brought.length, 'věcí'], [k.coms.length, 'komentářů']].filter((f) => f[0]).slice(0, 4).filter((f) => f[0]);
  return `<div class="kzB"><div class="kz-hero"${hero ? ` style="background-image:url('${esc(hero)}')"` : ''}><div><b>${esc(ev.title)}</b><small>${eventDate(ev)}${k.ord ? ` · ${k.ord}. ročník` : ''}${k.going.length ? ' · ' + lidi(k.going.length) : ''}</small></div></div>
    <div class="kz-art">${story.slice(0, 3).map((p) => `<p>${p}</p>`).join('')}
    ${q ? `<blockquote>„${esc(q.text)}“<cite>– ${esc(nameLabel(q.from || ''))}${reactN(q) ? ` · ${reactN(q)}× reakce` : ''}</cite></blockquote>` : ''}
    ${story.slice(3).map((p) => `<p>${p}</p>`).join('')}
    ${routeHtml(ev)}${programHtml(ev)}
    ${pics.length ? `<div class="kz-pics">${pics.map((p) => `<img src="${esc(p)}" alt="" data-zoom>`).join('')}</div>` : ''}
    ${facts.length ? `<div class="kz-facts">${facts.map(([n, l]) => `<span><b>${n}</b>${l}</span>`).join('')}</div>` : ''}
    ${k.album ? `<a class="kz-al" href="${esc(k.album)}" target="_blank" rel="noopener">${mono('photo', 18)} Album fotek ›</a>` : ''}</div></div>`;
}

const TAB_KEY = 'kk2KronTab';
export function renderEvent(root, { id }) {
  const ev = id === 'ukazka' && isAdmin() ? DEMO_EV : events.list.find((e) => e.id === id);
  let tab = 'A'; try { tab = localStorage.getItem(TAB_KEY) || 'A'; } catch (e) { /* nic */ }
  root.innerHTML = `<div class="screen kzscr"><div class="top"><a class="ibtn" href="${id === 'ukazka' ? '#/parta' : '#/akce/' + encodeURIComponent(id)}" data-back aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Kronika</div></div>${ev && !ev.demo && isAdmin() ? `<button class="ibtn" data-knotes aria-label="Poznámky do kroniky">${icon('edit')}</button>` : ''}</div>
    <div class="seg kz-tabs"><button data-kt="A">Zápis</button><button data-kt="B">Článek</button></div>
    <div data-kbody><div class="empty">${ev ? 'Píšu kroniku…' : 'Akce nenalezena.'}</div></div>
    ${ev ? `<div class="kz-btns"><button class="btn primary" data-kpdf>${icon('download', 18)} Uložit PDF</button>${ev.demo ? '' : `<a class="btn" href="#/kronika/${ev.start.getFullYear()}">${mono('book', 18)} Rok ${ev.start.getFullYear()} ›</a>`}</div>` : ''}</div>`;
  if (!ev) return;
  let k = null;
  const draw = () => {
    root.querySelectorAll('[data-kt]').forEach((b) => b.classList.toggle('on', b.dataset.kt === tab));
    root.querySelector('.kzscr').classList.toggle('paper', tab === 'A');
    if (k) { root.querySelector('[data-kbody]').innerHTML = isEmpty(k) ? '<div class="empty">K téhle akci zatím nic nemáme.</div>' : tab === 'A' ? viewA(ev, k) : viewB(ev, k); drawRouteMap(root.querySelector('[data-rmap]'), ev); if (tab === 'A') sketchStory(root.querySelector('[data-story]'), ev); }
  };
  root.querySelectorAll('[data-kt]').forEach((b) => { b.onclick = () => { tab = b.dataset.kt; try { localStorage.setItem(TAB_KEY, tab); } catch (e) { /* nic */ } draw(); }; });
  draw();
  kronikaData(ev).then((x) => { k = x; if (root.isConnected) draw(); });
  root.querySelector('[data-kpdf]').onclick = () => savePdf(`Kronika – ${ev.title}`, [ev], tab);
  const nb = root.querySelector('[data-knotes]');
  if (nb) nb.onclick = () => { if (k) notesSheet(ev, k, () => { if (root.isConnected) draw(); }); };
}

const KN_STYLES = [
  { id: 'N', name: 'Normální', ic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 6h14M5 11h14M5 16h9"/></svg>', sample: 'U Hastrmana jsme rozdělali dva ohně a opékali špekáčky. Oběd byl v Lysicích na bufetě.' },
  { id: 'T', name: 'Trampský', ic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c2 3 4 4.5 4 7.5a4 4 0 0 1-8 0C8 8.5 10 7 12 3z"/><path d="M4 20l16-4M4 16l16 4"/></svg>', sample: 'U Hastrmana zaplály hned dva ohně a špekáčky se točily na klacku. V Lysicích jsme dali řízek, jak se na poutníky sluší.' },
  { id: 'V', name: 'Vtipný', ic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/></svg>', sample: 'U Hastrmana hořely dva ohně – jeden na špekáčky, druhý na ty, co přišli pozdě. V Lysicích řízek: se salátem pro svědomí, s hranolkama pro radost.' }
];
// Správce: poznámky, podle kterých Gemini (funkce kronikaRewrite) přepíše vygenerovaný zápis.
function notesSheet(ev, k, redraw) {
  document.querySelectorAll('.backdrop[data-knotes]').forEach((x) => x.remove());
  const bd = document.createElement('div');
  bd.className = 'backdrop'; bd.dataset.knotes = '1';
  const has = !!(k.custom && k.custom.paras && k.custom.paras.length);
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="kn-h"><div class="grab"></div>
    <h3 id="kn-h">Úprava kroniky</h3>
    <div class="seg kn-tabs"><button type="button" data-kn-tab="ai" class="on">Podle poznámek</button><button type="button" data-kn-tab="txt">Upravit text</button></div>
    <div data-kn-pane="txt" hidden>
      <label class="sr" for="kn-x">Text zápisu</label>
      <textarea id="kn-x" class="input" rows="14" maxlength="20000" style="width:100%;box-sizing:border-box;resize:vertical;line-height:1.45">${esc(storyPlain(ev, k))}</textarea>
      <p class="sub" style="margin:6px 0 0">Odstavce odděl prázdným řádkem, tučně napiš jako **jméno**.</p>
      <div class="two" style="margin-top:14px"><button class="btn" data-kn-close>Zavřít</button><button class="btn primary" data-kn-save>Uložit text</button></div>
    </div>
    <div data-kn-pane="ai">
    <div class="kn-styles" role="radiogroup" aria-label="Styl zápisu">${KN_STYLES.map((x) => `<button type="button" role="radio" data-kn-st="${x.id}">${x.ic}${x.name}</button>`).join('')}</div>
    <label class="sr" for="kn-t">Poznámky</label>
    <textarea id="kn-t" class="input" rows="7" maxlength="4000" style="width:100%;box-sizing:border-box;resize:vertical;line-height:1.45" placeholder="Např. U Hastrmana Bazi spadl do potoka, Pif vyhrál soutěž v hodu špekáčkem…">${esc((k.custom && k.custom.notes) || '')}</textarea>
    <div class="kn-sample"><b>Ukázka stylu</b><span data-kn-sample></span></div>
    ${has ? `<p class="sub" style="margin:8px 0 0">Teď se ukazuje upravený zápis${k.custom.by ? ` (${esc(k.custom.by)})` : ''}.</p>` : ''}
    <div class="two" style="margin-top:14px"><button class="btn" data-kn-close>Zavřít</button><button class="btn primary" data-kn-go>Upravit zápis</button></div>
    </div>
    ${has ? '<button class="btn block" data-kn-reset style="margin-top:10px">Vrátit původní zápis</button>' : ''}
  </div>`;
  bd.addEventListener('click', (e) => { if (e.target === bd) bd.remove(); });
  document.body.appendChild(bd);
  const ta = bd.querySelector('#kn-t'), go = bd.querySelector('[data-kn-go]');
  let style = (k.custom && k.custom.style) || (() => { try { return localStorage.getItem('kk2KronStyle') || 'T'; } catch (e) { return 'T'; } })();
  const setStyle = (st) => {
    style = st;
    bd.querySelectorAll('[data-kn-st]').forEach((b) => { const on = b.dataset.knSt === st; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    bd.querySelector('[data-kn-sample]').textContent = KN_STYLES.find((x) => x.id === st).sample;
  };
  bd.querySelectorAll('[data-kn-st]').forEach((b) => { b.onclick = () => { setStyle(b.dataset.knSt); try { localStorage.setItem('kk2KronStyle', style); } catch (e) { /* nic */ } }; });
  setStyle(style);
  bd.querySelectorAll('[data-kn-close]').forEach((b) => { b.onclick = () => bd.remove(); });
  bd.querySelectorAll('[data-kn-tab]').forEach((b) => { b.onclick = () => {
    bd.querySelectorAll('[data-kn-tab]').forEach((x) => x.classList.toggle('on', x === b));
    bd.querySelectorAll('[data-kn-pane]').forEach((p) => { p.hidden = p.dataset.knPane !== b.dataset.knTab; });
  }; });
  const tx = bd.querySelector('#kn-x'), sv = bd.querySelector('[data-kn-save]');
  sv.onclick = async () => {
    const paras = tx.value.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    if (!paras.length) { toast('Zápis je prázdný.'); tx.focus(); return; }
    sv.disabled = true; sv.textContent = 'Ukládám…';
    try {
      const r = await callFunction('kronikaRewrite', { eventId: ev.id, manual: true, paras });
      k.custom = { ...(k.custom || {}), paras: r.paras || paras, manual: true, at: Date.now() };
      bd.remove(); redraw(); toast('Text kroniky je uložený.');
    } catch (e) { sv.disabled = false; sv.textContent = 'Uložit text'; toast('Nepodařilo se uložit, zkus to znovu.'); }
  };
  go.onclick = async () => {
    const notes = ta.value.trim();
    if (!notes) { toast('Napiš nejdřív poznámky.'); ta.focus(); return; }
    go.disabled = true; go.textContent = 'Přepisuju…';
    try {
      const r = await callFunction('kronikaRewrite', { eventId: ev.id, notes, style, base: k.custom && k.custom.manual && k.custom.paras ? k.custom.paras : autoStory(ev, k).map(plainPara) });   // ruční úpravy se při přepisu zachovají
      k.custom = { notes, style, paras: r.paras || [], by: '', at: Date.now() };
      bd.remove(); redraw(); toast('Kronika je upravená.');
    } catch (e) {
      go.disabled = false; go.textContent = 'Upravit zápis';
      toast('Kroniku se nepodařilo upravit, zkus to znovu.');
    }
  };
  const rs = bd.querySelector('[data-kn-reset]');
  if (rs) rs.onclick = async () => {
    rs.disabled = true;
    try { await callFunction('kronikaRewrite', { eventId: ev.id, reset: true }); k.custom = null; bd.remove(); redraw(); toast('Vrácen původní zápis.'); }
    catch (e) { rs.disabled = false; toast('Nepodařilo se, zkus to znovu.'); }
  };
  setTimeout(() => ta.focus(), 50);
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
// A4 při 150 dpi. GUT = navíc u hřbetu pro oboustranný tisk: liché stránky mají širší levý okraj, sudé pravý.
const PAGE_W = 1240, PH = 1754, M = 96, GUT = 56;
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
  if (A) { try { await Promise.all([document.fonts.load("40px 'KK Caveat'"), document.fonts.load("bold 40px 'KK Caveat'"), document.fonts.load("bold 40px 'KK Amatic'")]); } catch (e) { /* záložní písmo */ } }
  const C = A ? { bg: '#fffdf6', ink: '#1e2f4a', mute: '#2f5d8a', acc: '#7a2e12', font: "'KK Caveat', cursive", title: "'KK Amatic', cursive", k: 1.3 }
              : { bg: '#ffffff', ink: '#0b3a48', mute: '#4d7486', acc: '#0b5c73', font: 'Poppins, system-ui, sans-serif', title: 'Poppins, system-ui, sans-serif', k: 1 };
  // Obsah se kreslí na průhledné plátno užší o GUT; papír (linky, děrování, okraj) a posun
  // ke hřbetu se doplní až na konci podle toho, jestli je stránka lichá nebo sudá.
  const PW = PAGE_W - GUT;
  const pages = []; let cv, cx, y;
  const newPage = () => {
    cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; cx = cv.getContext('2d');
    cx.fillStyle = C.mute; cx.font = `22px ${C.font}`; cx.textAlign = 'center';
    cx.fillText(`KoKrŠNeK · ${title} · ${pages.length + 1}`, PW / 2, PH - 56); cx.textAlign = 'left';
    pages.push(cv); y = M;
  };
  const need = (h) => { if (y + h > PH - 120) newPage(); };
  // ---- sešit (záložka Zápis): řádky po 54 px, písmo sedí na lince ----
  const ROW = 54, snap = () => { y = 86 + Math.ceil((y - 86) / ROW) * ROW; };
  const icon = (key, x, top, sz, color) => { cx.save(); cx.translate(x, top); cx.scale(sz / 24, sz / 24); cx.lineWidth = 2; cx.strokeStyle = color; cx.lineCap = cx.lineJoin = 'round'; (TRAMP[key] || []).forEach((d) => cx.stroke(new Path2D(d))); cx.restore(); };
  let floats = [];   // ostrůvky zastávek na stránce: {page, x0, x1, top, bot}
  // Jeden odstavec na linky; obtéká ostrůvky. rec(row) zaznamená každý řádek (pro trasu).
  const paraGrid = (html, size, { x0 = M, rec = null } = {}) => {
    const words = []; plainRuns(html).forEach((r) => r.t.split(/(\s+|⟦\w+⟧)/).forEach((w) => { if (w) words.push({ w, b: r.b }); }));
    const f = (b) => `${b ? 'bold ' : ''}${size}px ${C.font}`;
    const wOf = (t) => { const ic = t.w.match(/^⟦(\w+)⟧$/); if (ic) return size * 1.15; cx.font = f(t.b); return cx.measureText(t.w).width; };
    snap(); if (y + ROW > PH - 110) { newPage(); snap(); }
    const span = () => {   // volné místo na tomhle řádku
      let a = x0, b = PW - M; const pg = pages.length - 1;
      floats.filter((q) => q.page === pg && q.top < y + ROW && q.bot > y).forEach((q) => { if (q.side === 'l') a = Math.max(a, q.x1 + 14); else b = Math.min(b, q.x0 - 14); });
      return [a, b];
    };
    let line = [], wd = 0, [a, b] = span();
    const flush = () => {
      let x = a;
      line.forEach((t) => { const ic = t.w.match(/^⟦(\w+)⟧$/); if (ic) { icon(ic[1], x + size * 0.05, y + ROW - 6 - size * 0.95, size * 1.05, C.acc); x += size * 1.15; return; } cx.font = f(t.b); cx.fillStyle = t.b ? C.acc : C.ink; cx.fillText(t.w, x, y + ROW - 7); x += cx.measureText(t.w).width; });
      if (rec) rec();
      y += ROW; line = []; wd = 0;
      if (y + ROW > PH - 110) { newPage(); snap(); }
      [a, b] = span();
    };
    for (const t of words) {
      const w = wOf(t);
      if (/^\s+$/.test(t.w) && !line.length) continue;
      if (wd + w > b - a && line.length) { flush(); if (/^\s+$/.test(t.w)) continue; }
      line.push(t); wd += w;
    }
    if (line.length) flush();
  };
  const text = (s, size, { bold = false, italic = false, color = C.ink, align = 'left', lh = 1.5 } = {}) => {
    size = Math.round(size * C.k);
    cx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${C.font}`; cx.fillStyle = color; cx.textAlign = align;
    need(size * lh); cx.fillText(s, align === 'center' ? PW / 2 : M, y + size); y += size * lh; cx.textAlign = 'left';
  };
  const para = (html, size = 30) => {   // zalamování s tučnými úseky
    const words = []; plainRuns(html).forEach((r) => r.t.split(/(\s+)/).forEach((w) => { if (w) words.push({ w, b: r.b }); }));
    size = Math.round(size * C.k);
    const lh = size * 1.45; let line = [], wd = 0; const maxW = PW - 2 * M; const ind = 0; let first = true;
    const f = (b) => `${b ? 'bold ' : ''}${size}px ${C.font}`;
    const flush = () => {
      need(lh); let x = M + (first ? ind : 0);
      line.forEach((t) => { cx.font = f(t.b); cx.fillStyle = t.b ? C.acc : C.ink; cx.fillText(t.w, x, y + size); x += cx.measureText(t.w).width; });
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
    if (A) {
      snap(); if (y + 2 * ROW > PH - 110) { newPage(); snap(); }
      cx.font = `bold 76px ${C.title}`; cx.fillStyle = C.acc; cx.fillText(ev.title, M, y + 2 * ROW - 10); y += 2 * ROW;
      cx.font = `38px ${C.font}`; cx.fillStyle = C.mute; cx.fillText(`${eventDate(ev)}${ev.place ? ` · ${ev.place}` : ''}`, M, y + ROW - 7); y += ROW;
    } else {
      text(ev.title, 52, { bold: true, lh: 1.35 });
      text(`${eventDate(ev)}${k.ord ? ` · ${k.ord}. ročník` : ''}${ev.place ? ` · ${ev.place}` : ''}`, 28, { color: C.mute, lh: 2 });
    }
    const prog = programLines(ev);
    if (A && prog.length) {
      y += ROW; snap(); if (y + 3 * ROW > PH - 110) { newPage(); snap(); }
      cx.font = `bold 56px ${C.title}`; cx.fillStyle = C.acc; cx.fillText('Program', M, y + ROW - 6); y += ROW;
      prog.forEach((l) => { const m = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–—]?\s*(.*)$/); snap(); if (y + ROW > PH - 110) { newPage(); snap(); }
        if (m) { cx.font = `bold 36px ${C.font}`; cx.fillStyle = C.mute; cx.fillText(m[1].replace('.', ':'), M, y + ROW - 7); }
        paraGrid(esc(m ? m[2] : l), 36, { x0: M + 100 }); });
    } else if (prog.length) {
      y += 10; need(60 + prog.length * 44); text('Program', 34, { bold: true, color: C.acc, lh: 1.6 });
      prog.forEach((l) => { const m = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–—]?\s*(.*)$/); para(m ? `<b>${esc(m[1].replace('.', ':'))}</b>  ${esc(m[2])}` : esc(l), 26); y -= 8; });
      y += 14;
    }
    if (A) {
      // Text na linkách, zastávky jako ostrůvky (text je obtéká), pod textem zelená trasa.
      y += ROW;
      const paras = kronikaStory(ev, k).map((p) => trampify(p, 'token'));
      const sk = ev.route ? sketch(ev) : null;
      const at = new Map();
      if (sk) { const lens = paras.map((p) => p.replace(/<[^>]+>/g, '').length); sk.marks.forEach((m, i) => { const kk = paraIndex(m.p[1], i, sk.marks.length, lens); if (!at.has(kk)) at.set(kk, []); at.get(kk).push(i); }); }
      const rows = [], cs = [], mk = [], sideBot = { l: { pg: -1, y: -1 }, r: { pg: -1, y: -1 } };   // spodek posledního ostrůvku na každé straně (po stránkách)
      const rec = () => rows.push({ page: pages.length - 1, y });
      const W = PW - 2 * M;
      paras.forEach((p, pi) => {
        snap(); if (y + 2 * ROW > PH - 110) { newPage(); snap(); }
        (at.get(pi) || []).forEach((i) => {
          const m = sk.marks[i], side = m.p[0] < 0.5 ? 'l' : 'r', pg = pages.length - 1;
          const top = Math.max(y, sideBot[side].pg === pg ? sideBot[side].y : y);
          cx.font = `bold 32px ${C.font}`; const lw = Math.max(cx.measureText(m.name).width, 90);
          const x0 = side === 'l' ? M : PW - M - (64 + 10 + lw), x1 = x0 + 64 + 10 + lw;
          floats.push({ page: pg, side, x0, x1, top, bot: top + 2 * ROW });
          sideBot[side] = { pg, y: top + 2 * ROW };
          const dx = side === 'l' ? x0 + 32 : x1 - 32;
          mk.push({ i, page: pg, dx, dy: top + ROW, m, side, lw });
          cs[i] = [(dx - M) / W, rows.length + (top - y) / ROW + 1];
        });
        paraGrid(p, 39, { rec });
      });
      ['l', 'r'].forEach((sd) => { if (sideBot[sd].pg === pages.length - 1) y = Math.max(y, sideBot[sd].y); });   // pod poslední ostrůvek
      if (sk && rows.length) {
        const f = sketchMapper(sk, cs);
        const toXY = ([fx, fs]) => { fs = Math.max(0, Math.min(rows.length, fs)); const r = Math.max(0, Math.min(rows.length - 1, Math.floor(fs))); const row = rows[r]; return { page: row.page, x: M + fx * W, y: row.y + Math.min(1, fs - r) * ROW }; };   // čára nikdy pod poslední řádek textu
        const strokeOn = (ptsXY, dash) => {   // po stránkách, „pod“ text (násobení barev)
          let cur = null;
          const go = () => { if (!cur || cur.l.length < 2) return; const c = pages[cur.page].getContext('2d'); c.save(); c.globalCompositeOperation = 'multiply'; c.strokeStyle = 'rgba(63,138,58,.5)'; c.lineWidth = dash ? 7 : 10; c.lineCap = c.lineJoin = 'round'; if (dash) c.setLineDash([16, 14]); c.beginPath(); cur.l.forEach((q, j) => (j ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); c.restore(); };
          ptsXY.forEach((q) => { if (!cur || cur.page !== q.page) { go(); cur = { page: q.page, l: [] }; } cur.l.push(q); });
          go();
        };
        strokeOn(sk.line.map((q) => toXY(f(q))));
        if (sk.dash) { const e = toXY(f(sk.dash[0])), last = mk.find((q) => q.i === sk.marks.length - 1); if (last) strokeOn([e, { page: last.page, x: last.dx, y: last.dy }], true); }
        mk.forEach(({ page, dx, dy, m, side }) => {   // kroužek s ikonkou a popisek
          const c = pages[page].getContext('2d'); c.save();
          c.fillStyle = '#e6f1e1'; c.strokeStyle = '#3f8a3a'; c.lineWidth = 4; c.beginPath(); c.arc(dx, dy, 27, 0, 7); c.fill(); c.stroke();
          c.translate(dx - 17, dy - 17); c.scale(34 / 24, 34 / 24); c.lineWidth = 2; c.strokeStyle = '#2e6e2a'; c.lineCap = c.lineJoin = 'round'; (TRAMP[m.ic] || []).forEach((d) => c.stroke(new Path2D(d))); c.setTransform(1, 0, 0, 1, 0, 0);
          c.fillStyle = '#2e6e2a'; c.textAlign = side === 'l' ? 'left' : 'right'; const tx = side === 'l' ? dx + 40 : dx - 40;
          c.font = `bold 32px ${C.font}`; c.fillText(m.name, tx, dy - 4); if (m.time) { c.font = `26px ${C.font}`; c.fillText(m.time, tx, dy + 26); }
          c.restore();
        });
      }
      floats = [];
      y += 20;
    } else kronikaStory(ev, k).forEach((p) => para(p));
    if (ev.route) {
      need(A ? 200 : 490); text('Trasa', 34, { bold: true, color: C.acc, lh: 1.6 });
      if (!A) { cx.fillStyle = '#eef5f7'; cx.beginPath(); cx.roundRect(M, y, PW - 2 * M, 330, 22); cx.fill(); drawRouteCanvas(cx, ev, M, y, PW - 2 * M, 330, C.ink, '#e2572b'); y += 350; }
      const r = ev.route, t0 = r.t0 && new Date(r.t0), t1 = r.t1 && new Date(r.t1);
      text([`${String(r.km).replace('.', ',')} km`, r.up && `↑ ${r.up} m`, t0 && t1 && `${hm(t0)}–${hm(t1)}`, r.max && `max ${r.max} m n. m.`].filter(Boolean).join('   ·   '), 28, { bold: true, align: 'center', lh: 1.8 });
      (r.stops || []).forEach((st, j) => para(`<b>${j + 1}</b>  ${esc(st.name || 'zastávka')}${st.at ? ' – ' + hm(new Date(st.at)) : ''}${st.min ? `, ${st.min} min` : ''}${st.note ? ` – ${esc(st.note)}` : ''}`, 24));
      y += 10;
    }
    await grid(allPics(k));
    if (k.album) text(`Album fotek: ${k.album}`, 22, { color: C.mute });
    if (A) {
      snap(); cx.font = `36px ${C.font}`; cx.fillStyle = C.mute; cx.fillText('zapsal kronikář ~', M, y + ROW - 7); icon('snek', M + cx.measureText('zapsal kronikář ~ ').width, y + ROW - 40, 36, C.acc); y += ROW;
      cx.save(); cx.translate(PW - M - 70, y - 50); cx.rotate(-0.25); cx.globalAlpha = 0.8; cx.strokeStyle = '#b23a2a'; cx.lineWidth = 5;
      cx.beginPath(); cx.arc(0, 0, 70, 0, 7); cx.stroke(); cx.lineWidth = 2; cx.beginPath(); cx.arc(0, 0, 60, 0, 7); cx.stroke();
      cx.fillStyle = '#b23a2a'; cx.textAlign = 'center'; cx.font = `bold 26px ${C.font}`; cx.fillText('T.O.', 0, -8); cx.fillText('KoKrŠNeK', 0, 20); cx.font = `bold 20px ${C.font}`; cx.fillText(String(ev.start.getFullYear()), 0, 44); cx.restore();
    }
  }
  return pages.map((src, i) => {
    const odd = i % 2 === 0;   // 1., 3., … stránka = pravá strana dvoustrany, hřbet vlevo
    const out = document.createElement('canvas'); out.width = PAGE_W; out.height = PH; const c = out.getContext('2d');
    c.fillStyle = C.bg; c.fillRect(0, 0, PAGE_W, PH);
    if (A) {   // linkovaný sešit: modré linky, červený okraj a děrování u hřbetu
      c.strokeStyle = '#c9dcea'; c.lineWidth = 2;
      for (let ly = 140; ly < PH - 90; ly += 54) { c.beginPath(); c.moveTo(0, ly); c.lineTo(PAGE_W, ly); c.stroke(); }
      const rx = odd ? GUT + M - 22 : PAGE_W - GUT - M + 22, hx = odd ? 36 : PAGE_W - 36;
      c.strokeStyle = '#e8a0a0'; c.lineWidth = 3; c.beginPath(); c.moveTo(rx, 0); c.lineTo(rx, PH); c.stroke();
      c.fillStyle = '#e3e9ec'; for (let hy = 120; hy < PH - 80; hy += 130) { c.beginPath(); c.arc(hx, hy, 13, 0, 7); c.fill(); }
    }
    c.drawImage(src, odd ? GUT : 0, 0);
    return out;
  });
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
    obj(im); push(`${im} 0 obj<</Type/XObject/Subtype/Image/Width ${PAGE_W}/Height ${PH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpgs[i].length}>>stream\n`); push(jpgs[i]); push('\nendstream endobj\n');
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
