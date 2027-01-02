// Chat: seznam vláken (Celá parta, soukromé, testovací) a konverzace.
// Skutečná vlákna party (chats/{id}/messages) se čtou. Ve zkušebním provozu
// se píše jen do testovacího vlákna v2_chats/test; s CHAT_LIVE se píše naostro.
import { isOffline, addPending } from './offline.js';
import { gameIcon } from './games.js';
import { esc, icon, mono, fmtTime, sameDay, dayDiff, toDate, DAYS_FULL, looseName } from './util.js';
import { tabbar, avatar, toast, spinner, confirmDanger, goFocus, popMessage, topButton, choose } from './ui.js';
import { myName, isAdmin } from './auth.js';
import { TEST_MODE, PARTY_NAMES, CHAT_LIVE, gx, nameLabel } from './config.js';
import { db, collection, doc, query, orderBy, limit, getDocs, onSnapshot, addDoc, updateDoc, deleteDoc } from './firebase.js';
import { shrinkPhoto, toStoredImage } from './store.js';
import { isOnline, lastSeenText, watchPresence, watchOne, watchVisits, visitBell } from './presence.js';
import { emo, sortedReactions, emojiSheet, CUSTOM } from './emoji.js';
import { setDoc } from './firebase.js';
import { uploadFile } from './firebase.js';
import { startRecording } from './voice.js';
import { watchPolls, pollRows, newPollSheet } from './polls.js';
import { gameCardHtml } from './games.js';
import { where } from './firebase.js';
import { pullSearch, nq } from './pullsearch.js';
import { askPushFor } from './pushui.js';
import { pickLocation, locCardHtml, openLoc, openBigMap, lastPos, refreshPosQuietly } from './chatloc.js';
import { unreadIn } from './badges.js';

export const PARTY_THREAD = 'parta-vsichni';
const TEST_THREAD = 'test';

const norm = (s) => String(s || '').normalize('NFC').trim();
export const dmThreadId = (a, b) => [norm(a), norm(b)].sort().join('__');

export function threadPath(id) {
  return id === TEST_THREAD ? ['v2_chats', TEST_THREAD, 'messages'] : ['chats', id, 'messages'];
}
// ---------- plánované zprávy (v2_scheduled; odesílá je server, viz sendScheduledMessages) ----------
const CLOCK = (n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`;
const DOW = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
function whenLabel(d) {
  const t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const dd = dayDiff(new Date(), d);
  if (dd === 0) return `dnes ${t}`;
  if (dd === 1) return `zítra ${t}`;
  return `${DOW[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}. ${t}`;
}
const at = (h, m = 0, addDays = 0) => { const d = new Date(); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };
function planChips(group) {
  const now = new Date();
  const inH = new Date(Math.ceil((now.getTime() + 3600000) / 300000) * 300000);
  const eve = now.getHours() * 60 + now.getMinutes() < 19 * 60 + 55 ? at(20) : at(20, 0, 1);
  const morn = now.getHours() < 6 ? at(7) : at(7, 0, 1);
  return [
    { key: 'h', label: 'za 1 h', plan: { mode: 'time', at: inH } },
    { key: 'e', label: eve.getDate() === now.getDate() ? 'večer 20:00' : 'zítra 20:00', plan: { mode: 'time', at: eve } },
    { key: 'm', label: morn.getDate() === now.getDate() ? 'ráno 7:00' : 'zítra 7:00', plan: { mode: 'time', at: morn } },
    ...(group ? [] : [{ key: 'o', label: 'až bude online', plan: { mode: 'online' } }]),
  ];
}
const planText = (p, other) => (p.mode === 'online' ? `až bude ${nameLabel(other)} online` : whenLabel(p.at));

const canWriteThread = (id) => id === TEST_THREAD || !TEST_MODE || CHAT_LIVE;

// Uložené jméno druhé strany vlákna (pro párování: přítomnost, hipnutí, hry, avatar)
function threadOther(id) {
  const me = norm(myName());
  return id.split('__').find((n) => n !== me) || id;
}
// Název vlákna, jak ho vidí uživatel (zobrazované jméno)
function threadTitle(id) {
  if (id === PARTY_THREAD) return 'Celá parta';
  if (id === TEST_THREAD) return 'Testovací vlákno';
  return nameLabel(threadOther(id));
}

function stamp(at) {
  const d = toDate(at);
  if (!d) return '';
  const diff = dayDiff(d, new Date());
  if (diff === 0) return fmtTime(d);
  if (diff === 1) return 'včera';
  if (diff < 7) return DAYS_FULL[d.getDay()].slice(0, 2);
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
}
const snippet = (m) => m ? (m.game ? 'Hra' : m.loc ? (m.text || 'Poloha') + (m.loc.place ? ' · ' + m.loc.place : '') : m.text ? m.text : m.image ? 'Fotka' : m.audio ? 'Hlasovka' : '') : '';
// Ikona před textem v seznamu chatů (fotka, hlasovka, hra).
const snipIcon = (m) => { const n = !m ? '' : m.loc ? 'pin' : m.text ? '' : m.game ? 'gamepad' : m.image ? 'camera' : m.audio ? 'mic' : ''; return n ? `<span class="snipic">${icon(n, 15)}</span>` : ''; };

// ---------- poslední zpráva každého vlákna (seznam chatů) ----------
// Sleduje se živě po celou dobu běhu aplikace (ne jen na obrazovce Chat) a ukládá se do telefonu,
// takže seznam je po otevření hned celý a jen se potichu doplní – i na pomalém signálu.
const LAST_KEY = 'kk2ChatLast';
const lastMsgs = new Map();
try { Object.entries(JSON.parse(localStorage.getItem(LAST_KEY) || '{}')).forEach(([k, v]) => { if (v) lastMsgs.set(k, v); }); } catch (e) { /* nic */ }
const lastSubs = new Map(), lastFns = new Set();
let lastSaveT = null;
const saveLast = () => { try { localStorage.setItem(LAST_KEY, JSON.stringify(Object.fromEntries(lastMsgs))); } catch (e) { /* nic */ } };
const slimMsg = (m) => (m ? { from: m.from || '', text: String(m.text || '').slice(0, 200), image: m.image ? 1 : 0, audio: m.audio ? 1 : 0, game: m.game ? 1 : 0, ...(m.loc ? { loc: { place: String(m.loc.place || '').slice(0, 80) } } : {}), at: toDate(m.at)?.toISOString() || '' } : null);
function watchLast(ids, fn) {
  lastFns.add(fn);
  ids.forEach((id) => {
    if (lastSubs.has(id)) return;
    const q = query(collection(db, ...threadPath(id)), orderBy('at', 'desc'), limit(1));
    lastSubs.set(id, onSnapshot(q, (s) => {
      const v = slimMsg(s.docs[0] && s.docs[0].data());
      if (!v && s.metadata && s.metadata.fromCache) return;   // prázdná mezipaměť neznamená prázdný chat
      if (v) lastMsgs.set(id, v); else lastMsgs.delete(id);
      clearTimeout(lastSaveT); lastSaveT = setTimeout(saveLast, 800);
      lastFns.forEach((f) => f());
    }, () => {}));
  });
  return () => lastFns.delete(fn);
}

// ---------- všechny zprávy všech chatů (hledání, fotky) ----------
// Načte se jednou při prvním hledání; dvě minuty se drží v paměti.
let allMsgs = null, allAt = 0;
export function loadAllMessages(me) {
  if (allMsgs && Date.now() - allAt < 120000) return allMsgs;
  allAt = Date.now();
  allMsgs = (async () => {
    const others = PARTY_NAMES.filter((n) => norm(n) !== norm(me));
    const threads = [PARTY_THREAD, ...others.map((n) => dmThreadId(me, n))];
    let metas = {};
    try { (await getDocs(collection(db, 'chats'))).docs.forEach((d) => { metas[d.id] = d.data(); }); } catch (x) { /* nic */ }
    const lists = await Promise.all(threads.map((id) => getDocs(query(collection(db, ...threadPath(id)), orderBy('at', 'desc'), limit(3000)))
      .then((s) => {
        const cut = ((metas[id] || {}).hiddenBy || {})[me];
        const cutT = cut ? new Date(cut).getTime() : 0;
        return s.docs.map((d) => ({ id: d.id, thread: id, ...d.data() })).filter((m) => (toDate(m.at)?.getTime() || 0) > cutT);
      }).catch(() => [])));
    return lists.flat().sort((a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0));
  })();
  allMsgs.catch(() => { allMsgs = null; });
  return allMsgs;
}

// ---------- fotky ze všech chatů (#/chat-fotky) ----------
export function renderPhotos(root) {
  const me = myName();
  let alive = true, list = [], cur = -1;
  const cleanups = [];
  root.innerHTML = `<div class="screen">
    <div class="top"><button class="ibtn" data-back aria-label="Zpět">${icon('back')}</button><div style="flex:1;min-width:0"><div class="h1">Fotky z chatů</div><div class="sub" data-sub>Načítám…</div></div></div>
    <div class="scroll" data-body>${spinner()}</div>
  </div>`;
  const body = root.querySelector('[data-body]'), sub = root.querySelector('[data-sub]');
  root.querySelector('[data-back]').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/chat'; };
  const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  loadAllMessages(me).then((all) => {
    if (!alive) return;
    list = all.filter((m) => m.image);
    sub.textContent = list.length ? `${list.length} ${list.length === 1 ? 'fotka' : list.length < 5 ? 'fotky' : 'fotek'} · od nejnovější` : '';
    if (!list.length) { body.innerHTML = '<div class="empty">V chatech zatím nejsou žádné fotky.</div>'; return; }
    const keyOf = (m) => { const d = toDate(m.at) || new Date(0); return d.getFullYear() + '-' + d.getMonth(); };
    const counts = {}; list.forEach((m) => { const k = keyOf(m); counts[k] = (counts[k] || 0) + 1; });
    let html = '', lastKey = '';
    list.forEach((m, i) => {
      const d = toDate(m.at) || new Date(0), key = keyOf(m);
      if (key !== lastKey) { html += (lastKey ? '</div>' : '') + `<button class="section-h chmh" data-sec="${key}" data-y="${d.getFullYear()}" data-m="${d.getMonth()}" data-n="${counts[key]}">${MONTHS[d.getMonth()]} ${d.getFullYear()} <i>▾</i></button><div class="chph">`; lastKey = key; }
      html += `<button data-i="${i}"><img src="${esc(m.image)}" alt="" loading="lazy" decoding="async"></button>`;
    });
    body.innerHTML = html + '</div>';
    // Mřížky mimo obrazovku se nevykreslují (plynulé posouvání), jejich výšku známe dopředu:
    // dlaždice jsou čtvercové, 3 v řadě.
    const w = body.clientWidth || (innerWidth - 40), tile = (w - 8) / 3;
    body.querySelectorAll('.chph').forEach((g) => { const rows = Math.ceil(g.children.length / 3); g.style.containIntrinsicSize = `auto ${Math.round(rows * tile + (rows - 1) * 4)}px`; });
    buildRail();
  }).catch(() => { body.innerHTML = '<div class="empty">Fotky se nepodařilo načíst.</div>'; });

  // Posuvník na pravém okraji (jako Fotky v iPhonu): roky a měsíce, tažením prstu se jede
  // seznamem a v bublině je měsíc s počtem fotek. Klepnutí na nadpis měsíce posuvník ukáže.
  const SHORT = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  const plural = (n) => `${n} ${n === 1 ? 'fotka' : n < 5 ? 'fotky' : 'fotek'}`;
  let rail = null, layoutT = 0;
  function buildRail() {
    rail = document.createElement('div');
    rail.className = 'chrail';
    rail.innerHTML = '<div class="chrlbl" data-lbls></div><div class="chrknob">⇅</div><div class="chrbub" hidden><b></b><small></small></div>';
    root.querySelector('.screen').appendChild(rail);
    const lbls = rail.querySelector('[data-lbls]'), knob = rail.querySelector('.chrknob'), bub = rail.querySelector('.chrbub');
    const secs = () => [...body.querySelectorAll('[data-sec]')];
    const maxY = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
    let tops = [];   // [sekce, absolutní pozice] — počítá se v layout(), ne při každém pohybu
    const absTop = (el) => el.getBoundingClientRect().top + scrollY;
    const head = () => 110;   // nadpis měsíce „nahoře“ = asi pod horním okrajem displeje
    let mY = 1;
    function layout() {
      const H = rail.clientHeight - 30;
      tops = secs().map((s) => [s, absTop(s)]);
      mY = maxY();
      let last = -99, lastY = null, out = '';
      tops.forEach(([s, top]) => {
        const y = Math.min(1, Math.max(0, (top - head()) / mY)) * H;
        if (s.dataset.y !== lastY) { out += `<span class="yr" style="top:${y}px">${s.dataset.y}</span>`; lastY = s.dataset.y; last = y + 4; return; }
        if (y - last < 24) return;
        out += `<span style="top:${y}px">${SHORT[+s.dataset.m]}</span>`; last = y;
      });
      lbls.innerHTML = out;
      spans = [...lbls.children].map((el) => [el, parseFloat(el.style.top)]);
      place();
    }
    const cur = () => { let c = null; const lim = scrollY + head() + 4; for (const [s, top] of tops) { if (top <= lim) c = s; else break; } return c || (tops[0] && tops[0][0]); };
    let railH = 0, lastC = null, spans = [];
    function place() {
      if (!railH) railH = rail.clientHeight - 30;
      const y = Math.min(1, scrollY / mY) * railH;
      knob.style.transform = `translateY(${y}px)`; bub.style.transform = `translateY(${y}px)`;
      // Popisek (rok / měsíc), přes který jezdec zrovna jede, schovat – jinak ho jezdec zakryje.
      spans.forEach(([el, t]) => el.classList.toggle('off', Math.abs(t - y) < 28));
      const c = cur();
      if (c && c !== lastC) { lastC = c; bub.querySelector('b').textContent = `${MONTHS[+c.dataset.m]} ${c.dataset.y}`; bub.querySelector('small').textContent = plural(+c.dataset.n); }
    }
    let hideT = 0;
    const showBub = (ms) => { bub.hidden = false; rail.classList.add('act'); clearTimeout(hideT); if (ms) hideT = setTimeout(() => { bub.hidden = true; rail.classList.remove('act'); }, ms); };
    let raf = 0;
    const onScroll = () => { if (!alive || !rail.isConnected || raf) return; raf = requestAnimationFrame(() => { raf = 0; place(); }); };
    window.addEventListener('scroll', onScroll, { passive: true });
    cleanups.push(() => window.removeEventListener('scroll', onScroll));
    let drag = false, want = null, dRaf = 0, rTop = 0;
    // Tažení: cíl si jen zapamatovat, posunout jednou za snímek (jinak se stránka trhá).
    const go = (cy) => {
      want = cy;
      if (dRaf) return;
      dRaf = requestAnimationFrame(() => {
        dRaf = 0;
        const f = Math.min(1, Math.max(0, (want - rTop - 15) / railH));
        window.scrollTo(0, Math.round(f * mY)); place();
      });
    };
    rail.addEventListener('pointerdown', (e) => { rTop = rail.getBoundingClientRect().top; railH = rail.clientHeight - 30; drag = true; rail.setPointerCapture(e.pointerId); showBub(0); go(e.clientY); e.preventDefault(); });
    rail.addEventListener('pointermove', (e) => { if (drag) go(e.clientY); });
    const up = () => { if (!drag) return; drag = false; showBub(900); };
    rail.addEventListener('pointerup', up); rail.addEventListener('pointercancel', up);
    body.addEventListener('click', (e) => { if (e.target.closest('[data-sec]')) { place(); showBub(1800); rail.classList.remove('hint'); void rail.offsetWidth; rail.classList.add('hint'); } });
    // Obrázky se načítají postupně → výška stránky se mění; rozložení párkrát přepočítat.
    layout();
    [300, 1000, 2500].forEach((ms) => setTimeout(() => { if (alive) layout(); }, ms));
    const onRes = () => { railH = 0; clearTimeout(layoutT); layoutT = setTimeout(layout, 150); };
    window.addEventListener('resize', onRes);
    cleanups.push(() => window.removeEventListener('resize', onRes));
  }

  // Prohlížeč: velká fotka, kdo a kde ji poslal, tah do strany = další/předchozí.
  const viewer = document.createElement('div');
  viewer.className = 'chpv'; viewer.hidden = true;
  viewer.innerHTML = `<div class="chpvtop"><button class="ibtn" data-x aria-label="Zavřít">${icon('close', 20)}</button><div class="chpvinfo" data-info></div><button class="btn" data-go>Otevřít v chatu</button></div><img data-img alt="">`;
  root.querySelector('.screen').appendChild(viewer);
  cleanups.push(topButton(root.querySelector('.screen'), { left: true }));
  const show = (i) => {
    cur = Math.max(0, Math.min(list.length - 1, i));
    const m = list[cur], d = toDate(m.at);
    viewer.querySelector('[data-img]').src = m.image;
    viewer.querySelector('[data-info]').innerHTML = `<b>${esc(nameLabel(m.from || '?'))}</b><small>${esc(threadTitle(m.thread))} · ${d ? esc(`${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} ${fmtTime(d)}`) : ''}</small>`;
    viewer.hidden = false;
  };
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); });
  viewer.querySelector('[data-x]').onclick = () => { viewer.hidden = true; };
  viewer.querySelector('[data-go]').onclick = () => {
    const m = list[cur]; if (!m) return;
    const sq = m.id.replace(/["\\]/g, '');
    goFocus('#/chat/' + encodeURIComponent(m.thread), `[data-photo-id="${sq}"], [data-id="${sq}"]`);
  };
  let vx = null;
  viewer.addEventListener('touchstart', (e) => { vx = e.touches[0].clientX; }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (vx == null) return;
    const dx = e.changedTouches[0].clientX - vx; vx = null;
    if (Math.abs(dx) > 60) show(cur + (dx < 0 ? 1 : -1));
  });
  return () => { alive = false; cleanups.forEach((f) => f()); };
}

// ---------- seznam vláken ----------
const SWB = 64;   // šířka místa pro jeden kroužek při odsunutí chatu

export function renderList(root) {
  const me = myName();
  root.innerHTML = `<div class="screen">
    <div class="top"><div><div class="h1">Chat</div><div class="sub">KoKrŠNeK chat</div></div>
      <div class="chgames">${[['pk', 'Piškvorky'], ['ld', 'Lodě'], ['px', 'Pexeso'], ['sd', 'Sudoku']].map(([k, n], i) => `<a href="#/hry/${k}" aria-label="${n}" style="--d:${i * 0.15}s"><i>${gameIcon(k, 24)}</i></a>`).join('')}</div></div>
    <div class="scroll" data-list>${spinner()}</div>
    ${tabbar('chat')}
  </div>`;
  const box = root.querySelector('[data-list]');
  topButton(root.querySelector('.screen'), { aboveTabbar: true });   // po odscrollování šipka nahoru
  // Hledání ve všech zprávách všech chatů: potažením seznamu dolů. Vpravo v poli fotky ze všech chatů.
  let found = null, loadingAll = false;
  pullSearch({ scroll: box, placeholder: 'Hledat ve všech chatech', skip: '.swrow.open',
    extra: `<button class="ibtn" type="button" aria-label="Fotky ze všech chatů">${icon('photo', 20)}</button>`,
    onExtra: () => { location.hash = '#/chat-fotky'; },
    onQuery: (v) => {
      q = v; draw();
      if (q && !found && !loadingAll) { loadingAll = true; loadAllMessages(me).then((l) => { found = l; loadingAll = false; if (alive) draw(); }); }
    } });
  const others = PARTY_NAMES.filter((n) => norm(n) !== norm(me));
  const threads = [PARTY_THREAD, ...others.map((n) => dmThreadId(me, n)), ...(CHAT_LIVE ? [] : [TEST_THREAD])];
  const last = lastMsgs;
  let alive = true, pres = {}, polls = [], metas = {}, openId = null, dragging = false, pending = false, q = '';
  const unsubPolls = watchPolls((l) => { polls = l; if (alive) draw(); });
  const onUnread = () => { if (alive) draw(); };
  window.addEventListener('kk-unread', onUnread);
  const M = (id) => metas[id] || {};
  const isPinned = (id) => !!(M(id).pinnedBy || {})[me];
  const isMuted = (id) => !!(M(id).muted || {})[me];
  // Smazaný chat se skryje, dokud nepřijde novější zpráva.
  const isHidden = (id) => {
    const h = (M(id).hiddenBy || {})[me];
    if (!h) return false;
    const t = toDate(last.get(id)?.at)?.getTime() || 0;
    return t <= new Date(h).getTime();
  };

  // Výsledky hledání ve zprávách: nejnovější nahoře, klepnutí otevře chat přímo na té zprávě.
  // Komu zpráva šla: Celá parta, nebo druhý z dvojice soukromého chatu (od sebe = „tobě“).
  const hitTo = (m) => {
    if (m.thread === PARTY_THREAD) return 'Celá parta';
    if (m.thread === TEST_THREAD) return 'Zkušební chat';
    const parts = String(m.thread || '').split('__');
    const to = parts.find((p) => norm(p) !== norm(m.from)) || parts[1] || '';
    return norm(to) === norm(me) ? 'tobě' : nameLabel(to);
  };
  const msgResults = () => {
    if (!found) return `<div class="section-h">Zprávy</div>${spinner()}`;
    const nqq = nq(q);
    const hits = found.filter((m) => m.text && nq(m.text).includes(nqq)).slice(0, 150);
    if (!hits.length) return '<div class="section-h">Zprávy</div><div class="empty" style="padding:18px">Ve zprávách nic nenalezeno.</div>';
    return `<div class="section-h">Zprávy · ${hits.length >= 150 ? '150+' : hits.length}</div><div class="chsr">${hits.map((m) => {
      const t = m.text, i = nq(t).indexOf(nqq);
      const a = Math.max(0, i - 40), b = Math.min(t.length, i + nqq.length + 60);
      const snip = (a ? '…' : '') + esc(t.slice(a, i)) + '<mark>' + esc(t.slice(i, i + nqq.length)) + '</mark>' + esc(t.slice(i + nqq.length, b)) + (b < t.length ? '…' : '');
      return `<button class="chsrow" data-hit="${esc(m.thread)}|${esc(m.id)}">${avatar(m.from || '?', 34)}<div style="min-width:0;flex:1"><div class="t"><b>${esc(nameLabel(m.from || '?'))}</b><span class="to">→ ${esc(hitTo(m))}</span><small>${esc(stamp(m.at))}</small></div><div class="s">${snip}</div></div></button>`;
    }).join('')}</div>`;
  };
  box.addEventListener('click', (e) => {
    const h = e.target.closest('[data-hit]');
    if (!h) return;
    const [tid, mid] = h.dataset.hit.split('|');
    const sq = mid.replace(/["\\]/g, '');
    goFocus('#/chat/' + encodeURIComponent(tid), `[data-id="${sq}"], [data-photo-id="${sq}"]`);
  });

  const draw = () => {
    if (dragging) { pending = true; return; }
    const rows = threads
      .filter((id) => (id === PARTY_THREAD || id === TEST_THREAD || last.get(id)) && !isHidden(id))
      .filter((id) => !q || nq(threadTitle(id)).includes(nq(q)))
      .sort((a, b) => {
        const pa = isPinned(a), pb = isPinned(b);
        if (pa !== pb) return pa ? -1 : 1;
        if (a === PARTY_THREAD) return -1;
        if (b === PARTY_THREAD) return 1;
        return (toDate(last.get(b)?.at)?.getTime() || 0) - (toDate(last.get(a)?.at)?.getTime() || 0);
      });
    const noDm = others.filter((n) => (!last.get(dmThreadId(me, n)) || isHidden(dmThreadId(me, n))) && (!q || nq(n).includes(nq(q))));
    // Nepřečtená vlákna (kromě ztlumených a právě hledaných) mají nahoře vlastní sekci.
    const unreadOf = (id) => (isMuted(id) ? 0 : unreadIn(id));
    const rowHtml = (id) => {
      const m = last.get(id);
      const title = threadTitle(id);
      const un = unreadOf(id);
      const unMark = un ? `<i class="unring" aria-hidden="true"></i><b class="unbadge" aria-label="${un} nepřečtené">${un > 99 ? '99+' : un}</b>` : '';
      const av = id === PARTY_THREAD
        ? `<span class="avwrap"><span class="av" style="background:var(--accent);color:var(--on-accent)">${icon('people', 18)}</span>${unMark}</span>`
        : id === TEST_THREAD ? `<span class="av" style="background:var(--surface);color:var(--warn-ink)">${icon('chat', 18)}</span>`
        : `<span class="avwrap">${avatar(threadOther(id), 40)}${unMark || (isOnline(pres[threadOther(id)]) ? '<i class="onldot"></i>' : '')}${ntfIcon(threadOther(id))}</span>`;
      const pin = isPinned(id), mute = isMuted(id), canDel = id !== PARTY_THREAD && id !== TEST_THREAD;
      // Tlačítka za řádkem jsou kroužky jako ve Zprávách na iPhonu — rostou s odtažením.
      return `<div class="swrow${openId === id ? ' open' : ''}" data-sw="${esc(id)}" style="--sww:${canDel ? 3 * SWB + 8 : 2 * SWB + 8}px">
        <div class="swact">
          <button data-act="mute" class="mute" aria-label="${mute ? 'Zapnout notifikace' : 'Ztlumit'}"><i>${icon(mute ? 'bell2' : 'bellOff', 24)}</i></button>
          <button data-act="pin" class="pin" aria-label="${pin ? 'Odepnout' : 'Připnout'}"><i>${icon('thumbtack', 24)}</i></button>
          ${canDel ? `<button data-act="del" class="del" aria-label="Smazat"><i>${icon('bin', 24)}</i></button>` : ''}
        </div>
        <a class="row swfront${un ? ' unread' : ''}" href="#/chat/${encodeURIComponent(id)}">
        ${av}
        <div style="min-width:0;flex:1"><div class="t">${esc(title)}${id === TEST_THREAD ? ' <span class="pill test" style="height:20px;font-size:11px">test</span>' : ''}</div>
          <div class="s" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${m ? esc(id === PARTY_THREAD && m.from ? nameLabel(m.from) + ': ' : '') + snipIcon(m) + esc(snippet(m)) : (id === TEST_THREAD ? 'Sem jde psát ve zkušebním provozu' : 'Zatím žádné zprávy')}</div></div>
        <div class="r">${m ? esc(stamp(m.at)) : ''}<span class="swicons">${mute ? icon('bellOff', 14) : ''}${pin ? `<i class="pinic">${icon('thumbtack', 14)}</i>` : ''}</span></div>
      </a></div>`;
    };
    const unRows = q ? [] : rows.filter((id) => unreadOf(id) > 0);
    const restRows = rows.filter((id) => !unRows.includes(id));
    box.innerHTML = (unRows.length
      ? `<div class="section-h unh">Nepřečtené (${unRows.length})</div>${unRows.map(rowHtml).join('')}${restRows.length ? '<div class="section-h">Ostatní</div>' : ''}`
      : '') + restRows.map(rowHtml).join('') + (q ? msgResults() : '') + (q ? '' : pollRows(polls)) + (noDm.length ? `<div class="section-h">Napsat</div><div class="chips">${noDm.map((n) => `<a class="chip" href="#/chat/${encodeURIComponent(dmThreadId(me, n))}" style="display:inline-flex;align-items:center;gap:6px;padding-left:4px;color:inherit;text-decoration:none">${avatar(n, 22)}${esc(nameLabel(n))}</a>`).join('')}</div>` : '');
  };

  // Nastavení vláken (ztlumení, připnutí, smazání) — chats/{id}.
  const unsubMeta = onSnapshot(collection(db, 'chats'), (s) => {
    metas = {}; s.docs.forEach((d) => { metas[d.id] = d.data(); }); if (alive) draw();
  }, () => {});
  const metaRef = (id) => (id === TEST_THREAD ? doc(db, 'v2_chats', TEST_THREAD) : doc(db, 'chats', id));
  const setMeta = (id, field, val) => {
    metas[id] = { ...M(id), [field]: { ...(M(id)[field] || {}), [me]: val } };
    openId = null; draw();
    return setDoc(metaRef(id), { [field]: { [me]: val } }, { merge: true }).catch(() => toast('Nepovedlo se uložit.'));
  };

  // Odsunutí řádku doleva odkryje kulatá tlačítka (jako ve Zprávách na iPhonu).
  const W = (row) => row.querySelector('.swact').offsetWidth;
  // Kroužky se objevují zprava (koš první) a rostou podle toho, kolik je odhaleno.
  const grow = (row, revealed) => {
    const bs = [...row.querySelectorAll('.swact button')].reverse();
    bs.forEach((b, k) => {
      const t = Math.max(0, Math.min(1, (revealed - k * SWB - 6) / (SWB - 10)));
      b.style.transition = 'none';
      b.style.transform = `scale(${(0.25 + 0.75 * t).toFixed(3)})`;
      b.style.opacity = t < 0.02 ? '0' : String(Math.min(1, t * 1.6));
    });
  };
  const ungrow = (row) => row.querySelectorAll('.swact button').forEach((b) => { b.style.transition = ''; b.style.transform = ''; b.style.opacity = ''; });
  let sx = 0, sy = 0, dx = 0, cur = null, axis = null, moved = false;
  box.addEventListener('touchstart', (e) => {
    const f = e.target.closest('.swfront');
    if (!f || e.touches.length !== 1) return;
    cur = f.parentElement; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; axis = null; moved = false;
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!cur) return;
    const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
    if (!axis) { if (Math.abs(x) < 8 && Math.abs(y) < 8) return; axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y'; }
    if (axis !== 'x') { cur = null; return; }
    if (e.cancelable) e.preventDefault();
    dragging = true; moved = true;
    const w = W(cur), base = cur.classList.contains('open') ? -w : 0;
    dx = Math.max(-w - 30, Math.min(0, base + x));
    const f = cur.querySelector('.swfront');
    f.style.transition = 'none'; f.style.transform = `translateX(${dx}px)`;
    grow(cur, -dx);
  }, { passive: false });
  const end = () => {
    if (!cur) return;
    const row = cur, f = row.querySelector('.swfront'), w = W(row);
    cur = null;
    if (!moved) return;
    f.style.transition = ''; f.style.transform = '';
    ungrow(row);
    const open = dx < -w / 2;
    box.querySelectorAll('.swrow.open').forEach((r) => { if (r !== row) r.classList.remove('open'); });
    row.classList.toggle('open', open);
    openId = open ? row.dataset.sw : null;
    setTimeout(() => { dragging = false; if (pending) { pending = false; draw(); } }, 50);
  };
  box.addEventListener('touchend', end);
  box.addEventListener('touchcancel', end);

  box.addEventListener('click', async (e) => {
    const ap = e.target.closest('[data-askpush]');
    if (ap && isAdmin()) { e.preventDefault(); e.stopPropagation(); askPushFor(ap.dataset.askpush); return; }
    if (e.target.closest('[data-newpoll]')) { e.preventDefault(); newPollSheet(); return; }
    const front = e.target.closest('.swfront');
    if (front && (moved || front.parentElement.classList.contains('open'))) {
      // Klepnutí při odsunutí jen zavře řádek, nikam nenaviguje.
      e.preventDefault(); moved = false;
      front.parentElement.classList.remove('open'); openId = null; return;
    }
    if (!front && openId && !e.target.closest('.swact')) { box.querySelectorAll('.swrow.open').forEach((r) => r.classList.remove('open')); openId = null; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.closest('[data-sw]').dataset.sw;
    if (b.dataset.act === 'mute') { const on = !isMuted(id); await setMeta(id, 'muted', on); toast(on ? 'Chat ztlumený' : 'Notifikace zapnuté'); }
    else if (b.dataset.act === 'pin') { const on = !isPinned(id); await setMeta(id, 'pinnedBy', on); toast(on ? 'Chat připnutý' : 'Chat odepnutý'); }
    else if (b.dataset.act === 'del') {
      if (!await confirmDanger('Smazat chat?', 'Zmizí jen u tebe. Když přijde nová zpráva, chat se znovu objeví — se staršími zprávami skrytými.', 'Smazat')) return;
      await setMeta(id, 'hiddenBy', new Date().toISOString()); toast('Chat smazaný');
    }
  });

  // Kdo je online (zelená tečka u avataru).
  const unsubP = watchPresence((m) => { pres = m; if (alive) draw(); });
  // Jen správce: u soukromých vláken zvoneček, jestli má ten člověk zapnutá upozornění
  // (podle posledního otevření aplikace, v2_visits čte jen správce).
  let ntf = {};
  const unsubV = isAdmin() ? watchVisits((v) => { ntf = {}; Object.values(v).forEach((x) => { if (x && x.name) ntf[x.name] = visitBell(x) ? 'on' : 'off'; }); if (alive) draw(); }) : null;
  const ntfIcon = (n) => !ntf[n] ? '' : ntf[n] === 'on'
    ? `<i class="ntfst on" title="Upozornění zapnutá" role="img" aria-label="upozornění zapnutá">${mono('bell', 13)}</i>`
    : `<i class="ntfst off" title="Upozornění vypnutá – klepni a požádej o zapnutí" role="button" aria-label="upozornění vypnutá, požádat o zapnutí" data-askpush="${esc(n)}">${mono('bellx', 13)}</i>`;
  const presTick = setInterval(() => { if (alive) draw(); }, 30000);

  // Poslední zprávy: z paměti hned, živé sledování běží dál i po odchodu z Chatu.
  const unwatchLast = watchLast(threads, () => { if (alive) draw(); });
  draw();
  return () => { alive = false; window.removeEventListener('kk-unread', onUnread); unwatchLast(); unsubP(); if (unsubV) unsubV(); unsubPolls(); unsubMeta(); clearInterval(presTick); };
}

// ---------- konverzace ----------
let tallFixOn = false;

// Bublina nad tlačítkem + (fotka / poloha / hlasovka). Vrací zvolenou položku nebo null.
// Vzhled přebírá hlavní nabídku pod zeleným + (.plusmenu), kterou má každý vzhled vyladěnou.
const PLUS_ITEMS = [
  { v: 'photo', a: 'album', ic: 'photo', c: '#5B6CB8', t: 'Fotka', s: 'jedna nebo víc z galerie' },
  { v: 'loc', a: 'checkin', ic: 'pin', c: '#E2664F', t: 'Poloha', s: 'Jsem tady / Sraz tady' },
  { v: 'voice', a: 'hlas', ic: 'mic', c: '#2F7A56', t: 'Hlasovka', s: 'nahraj až 3 minuty' }
];
function plusMenu(btn) {
  return new Promise((resolve) => {
    const r = btn.getBoundingClientRect();
    const bd = document.createElement('div');
    bd.className = 'plusmenu-bd chatplus-bd';
    const m = document.createElement('div');
    m.className = 'plusmenu chatplus';
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', 'Poslat do chatu');
    m.style.left = Math.max(8, r.left - 4) + 'px';
    m.style.bottom = Math.round(innerHeight - r.top + 10) + 'px';
    m.innerHTML = PLUS_ITEMS.map((x) => `<button role="menuitem" data-a="${x.a}" data-pm="${x.v}"><span class="ic" style="background:${x.c}">${icon(x.ic, 24)}</span><span><b>${x.t}</b><span class="s">${x.s}</span></span></button>`).join('');
    const done = (v) => { bd.remove(); m.remove(); btn.classList.remove('pmopen'); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(null); };
    bd.onclick = () => done(null);
    m.onclick = (e) => { const b = e.target.closest('[data-pm]'); if (b) done(b.dataset.pm); };
    document.addEventListener('keydown', onKey);
    document.body.append(bd, m);
    btn.classList.add('pmopen');
  });
}

export function renderThread(root, { id }) {
  const me = myName();
  const group = id === PARTY_THREAD || id === TEST_THREAD;
  const writable = canWriteThread(id);
  let msgs = [], replyTo = null, first = true;

  root.innerHTML = `<div class="screen chatscreen">
    <div class="top chattop">
      <a class="ibtn" href="#/chat" aria-label="Zpět">${icon('back')}</a>
      <div style="flex:1;min-width:0"><div class="h1" style="font-size:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(threadTitle(id))}</div>
        <div class="sub" data-status>${id === PARTY_THREAD ? 'skupinové vlákno' : id === TEST_THREAD ? 'zkušební provoz' : ''}</div></div>
      ${group ? '' : `<a class="ibtn gamebtn" href="#/hry/s/${encodeURIComponent(threadOther(id))}" aria-label="Hry">${gameIcon('pad', 24)}</a>`}
      ${group ? '' : '<button class="ibtn ghost" data-poke aria-label="Hipnout" style="display:none">👊</button>'}
    </div>
    <div class="findbar" data-findbar hidden><input class="input" data-findq placeholder="Hledat ve zprávách" aria-label="Hledat ve zprávách" autocomplete="off"><button class="ibtn ghost" data-findx aria-label="Zavřít hledání">${icon('close', 18)}</button></div>
    <div class="pinbar" data-pin hidden></div>
    <button class="schedbar" data-schedbar hidden></button>
    <div class="msgwrap"><div class="msgs" data-msgs>${spinner()}</div>
      <button class="jumpdown" data-jump hidden aria-label="Na poslední zprávu">${icon('back', 20)}</button></div>
    <div class="composer">
      <div class="replybar" data-reply hidden></div>
      <div class="schedpop" data-schedpop hidden></div>
      ${writable ? `<div class="inrow">
        <button class="ibtn" data-photo aria-label="Fotka nebo poloha">${icon('plus')}</button>
        <input type="file" accept="image/*" multiple data-file hidden>
        <textarea class="input" rows="1" data-text placeholder="Zpráva" aria-label="Zpráva" maxlength="2000"></textarea>
        <button class="ibtn sendbtn" data-send aria-label="Odeslat (podržením naplánovat)" hidden>${icon('next', 22, 2.4)}</button>
      </div>
      <div class="recrow" data-rec hidden><button class="ibtn" data-reccancel aria-label="Zrušit">${icon('close', 18)}</button><span class="recdot"></span><b data-rectime>0:00</b><span class="sub" style="flex:1;margin:0">Nahrávám…</span><button class="ibtn sendbtn" data-recsend aria-label="Odeslat hlasovku">${icon('next', 22, 2.4)}</button></div>` : `<a class="readonly" href="#/chat/${TEST_THREAD}">${icon('lock', 16)} Ve zkušebním provozu se tu jen čte — psát jde do testovacího vlákna</a>`}
    </div>
  </div>`;
  const box = root.querySelector('[data-msgs]');
  // Obrazovka chatu přesně na výšku viditelné plochy (iPhone na ploše jinak
  // nechává dole pruh; s klávesnicí se zmenší, aby pole zprávy zůstalo vidět).
  const scr = root.querySelector('.chatscreen');
  // Výška chatu na iPhonu — stejný postup jako v aplikaci Služby:
  // 1) iPhone na ploše dá stránce menší výšku než displej (dole zůstane pruh).
  //    Jakmile se to jednou zjistí, stránka se po dobu chatu roztáhne na celý
  //    displej a oprava už zůstane zapnutá (po roztažení iOS hlásí plnou výšku,
  //    takže by se jinak přepínala dokola a obrazovka by se třásla).
  // 2) Při vysunuté klávesnici se chat drží přesně viditelné plochy nad ní.
  let vvBase = 0, wasKb = false;
  const fit = () => {
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    if (h > vvBase) vvBase = h;
    const kb = !!vv && vvBase - h > 80;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const extra = Math.round(screen.height - window.innerHeight);
    if (!tallFixOn && !kb && ios && standalone && screen.height > screen.width && window.innerHeight > window.innerWidth && extra > 20 && extra < 120) tallFixOn = true;
    const de = document.documentElement;
    de.classList.toggle('tall-fix', tallFixOn);
    if (tallFixOn) de.style.setProperty('--app-h', screen.height + 'px');
    scr.classList.toggle('kb', kb);
    scr.style.setProperty('--chat-h', Math.round(h) + 'px');
    scr.style.top = kb && vv.offsetTop ? Math.round(vv.offsetTop) + 'px' : '';
    if (kb && !wasKb && box) box.scrollTop = box.scrollHeight;
    wasKb = kb;
  };
  fit();
  // iOS výšku někdy upraví až chvíli po otevření, bez události.
  const fitT = [300, 1000, 2500].map((t) => setTimeout(fit, t));
  const vvT = window.visualViewport || window;
  vvT.addEventListener('resize', fit); vvT.addEventListener('scroll', fit);
  // Soukromá konverzace: online (zelená tečka) nebo kdy byl naposledy aktivní.
  let presUnsub = null, presTick = null, presShow = null;
  if (!group) {
    const other = threadOther(id);
    const st = root.querySelector('[data-status]');
    let lastIso = null;
    const show = () => { if (st.dataset.typing) return; st.innerHTML = isOnline(lastIso) ? '<i class="onldot inline"></i> online' : esc(lastSeenText(lastIso)); };
    presShow = show;
    presUnsub = watchOne(other, (iso) => { lastIso = iso; show(); });
    presTick = setInterval(show, 30000);
  }
  // Drží se dole, dokud uživatel sám neodroluje nahoru.
  let stick = true;
  // Po odscrolování od poslední zprávy: nahoře hledací pole, dole šipka zpět dolů.
  const jumpBtn = root.querySelector('[data-jump]');
  const onScrollUi = () => {
    const away = box.scrollHeight - box.scrollTop - box.clientHeight;
    stick = away < 120;
    const far = away > 240;
    jumpBtn.hidden = !far;
    const fb = root.querySelector('[data-findbar]');
    if (fb) { if (far && fb.hidden) fb.hidden = false; else if (!far && !findQ && !fb.hidden && document.activeElement !== fb.querySelector('input')) fb.hidden = true; }
  };
  box.addEventListener('scroll', onScrollUi, { passive: true });
  jumpBtn.onclick = () => { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); };

  // Moje naplánované zprávy v tomhle vlákně (vidím jen já).
  let sched = [];
  const schedBar = root.querySelector('[data-schedbar]');
  const unsubSched = me ? onSnapshot(query(collection(db, 'v2_scheduled'), where('from', '==', me), where('thread', '==', id)),
    (sn) => {
      sched = sn.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.mode === 'online') - (b.mode === 'online') || String(a.at || '').localeCompare(String(b.at || '')));
      draw();
    }, () => {}) : () => {};
  const schedHtml = () => !sched.length ? '' : `<div class="daysep">Naplánováno</div>` + sched.map((s) => {
    const p = s.mode === 'online' ? { mode: 'online' } : { mode: 'time', at: new Date(s.at) };
    return `<div class="msg mine schedrow"><div class="mcol">
      <div class="bubble sched">${s.replyTo ? `<div class="quote"><b>${esc(nameLabel(s.replyTo.from || ''))}</b><span>${esc(s.replyTo.snippet || '')}</span></div>` : ''}<div class="mtext">${esc(s.text || '').replace(/\n/g, '<br>')}</div></div>
      <div class="mmeta schedmeta">${CLOCK(13)} odešle se ${esc(planText(p, threadOther(id)))} · vidíš jen ty</div>
      <div class="schedacts"><button class="chip" data-schact="edit" data-sid="${esc(s.id)}">Změnit čas</button><button class="chip" data-schact="now" data-sid="${esc(s.id)}">Poslat hned</button><button class="chip danger" data-schact="del" data-sid="${esc(s.id)}">Zrušit</button></div>
    </div></div>`;
  }).join('');
  const drawSchedBar = () => {
    if (!schedBar) return;
    schedBar.hidden = !sched.length;
    if (!sched.length) return;
    const first = sched[0];
    const nx = first.mode === 'online' ? `až bude ${nameLabel(threadOther(id))} online` : whenLabel(new Date(first.at));
    const n = sched.length;
    schedBar.innerHTML = `${CLOCK(17)}<span>${n === 1 ? 'Naplánovaná zpráva' : `${n} naplánované`} · ${esc(nx)}</span><b>›</b>`;
  };
  if (schedBar) schedBar.onclick = () => box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });

  let posAsked = false;
  function draw() {
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    let html = '', lastDay = null;
    const fq = looseName(findQ || '');
    const cut = (meta.hiddenBy || {})[me];
    const vis = cut ? msgs.filter((m) => (toDate(m.at)?.getTime() || 0) > new Date(cut).getTime()) : msgs;
    const list = fq ? vis.filter((m) => looseName(m.text || '').includes(fq)) : vis;
    // Kdo si co přečetl: u poslední mé zprávy („Přečteno 14:05“ / „Viděli: …“).
    const lastMine = [...msgs].reverse().find((m) => norm(m.from) === norm(me));
    const seenMap = meta.lastSeen || {};
    list.forEach((m, i) => {
      // Fotky poslané najednou (stejné batch od stejného odesílatele) → jedna mřížka.
      const prevB = list[i - 1];
      if (m.batch && m.image && prevB && prevB.batch === m.batch && prevB.image && prevB.from === m.from) return;
      let batchImgs = null;
      if (m.batch && m.image) {
        batchImgs = [m];
        for (let j = i + 1; j < list.length && list[j].batch === m.batch && list[j].image && list[j].from === m.from; j++) batchImgs.push(list[j]);
        if (batchImgs.length < 2) batchImgs = null;
      }
      const d = toDate(m.at) || new Date(0);
      if (!lastDay || !sameDay(d, lastDay)) {
        const dd = dayDiff(d, new Date());
        html += `<div class="daysep">${dd === 0 ? 'Dnes' : dd === 1 ? 'Včera' : `${DAYS_FULL[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`}</div>`;
        lastDay = d;
      }
      const mine = norm(m.from) === norm(me);
      const prev = list[i - 1];
      const showName = group && !mine && (!prev || prev.from !== m.from || !sameDay(toDate(prev.at) || d, d));
      const reacts = sortedReactions(m.reactions).map(([e, l]) =>
        `<button class="react ${l.includes(me) ? 'on' : ''}" data-react="${esc(e)}" data-id="${esc(m.id)}">${emo(e, 16)}<span>${l.length}</span></button>`).join('');
      html += `<div class="msg ${mine ? 'mine' : ''}" data-id="${esc(m.id)}">
        ${!mine && group ? (showName ? `<span data-profile="${esc(m.from || '')}">${avatar(m.from || '?', 28)}</span>` : '<span class="avsp"></span>') : ''}
        <div class="mcol">
          ${showName ? `<div class="mname" data-profile="${esc(m.from || '')}">${esc(nameLabel(m.from || '?'))}</div>` : ''}
          ${m.game ? gameCardHtml(m.game, gamesMap.get(m.game.id), me) : `<div class="bubble ${m.image || m.audio ? 'media' : ''}${m.loc ? ' media locb' : ''}">
            ${m.forwardedFrom ? `<div class="fwd">přeposláno od ${esc(nameLabel(m.forwardedFrom))}</div>` : ''}
            ${m.replyTo ? `<div class="quote"${m.replyTo.id ? ` data-qid="${esc(m.replyTo.id)}"` : ''}><b>${esc(nameLabel(m.replyTo.from || ''))}</b><span>${esc(m.replyTo.snippet || '')}</span></div>` : ''}
            ${batchImgs ? photoGrid(batchImgs) : m.image ? `<img src="${esc(m.image)}" alt="" data-photo-id="${esc(m.id)}">` : ''}
            ${m.loc ? locCardHtml(m, mine) : ''}
            ${m.audio ? `<audio controls preload="metadata" src="${esc(m.audio)}"></audio>` : ''}
            ${m.text && !m.loc ? `<div class="mtext">${esc(m.text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`).replace(/\n/g, '<br>')}</div>` : ''}
          </div>`}
          <div class="mmeta">${meta.pinned && meta.pinned.msgId === m.id ? `<i class="pinic">${icon('thumbtack', 12)}</i> ` : ''}${esc(fmtTime(d))}${m.edited ? ' · upraveno' : ''}${m.audioDuration ? ' · ' + Math.floor(m.audioDuration / 60) + ':' + String(m.audioDuration % 60).padStart(2, '0') : ''}</div>
          ${reacts ? `<div class="reacts">${reacts}</div>` : ''}
          ${!fq && lastMine && m.id === lastMine.id ? seenLine(m, seenMap) : ''}
        </div>
      </div>`;
    });
    drawSchedBar();
    // U cizí polohy „X od tebe“: moji polohu obnovit potichu (jen když je už povolená).
    if (!posAsked && !lastPos() && msgs.some((x) => x.loc && norm(x.from) !== norm(me))) { posAsked = true; refreshPosQuietly().then((p) => { if (p) draw(); }); }
    if (!fq && sched.length) html += schedHtml();
    box.innerHTML = html || `<div class="empty">${fq ? 'Nic nenalezeno.' : 'Zatím žádné zprávy.'}</div>`;
    if (fq) return;
    if (first || nearBottom) {
      // Na konec (nejnovější zprávy); znovu po načtení fotek, které výšku změní.
      const toEnd = () => { box.scrollTop = box.scrollHeight; };
      toEnd(); requestAnimationFrame(toEnd);
      box.querySelectorAll('img').forEach((im) => { if (!im.complete) im.addEventListener('load', () => { if (stick) toEnd(); }, { once: true }); });
      first = false;
    }
  }

  // Mřížka fotek: 2 vedle sebe, 3 = velká + dvě, 4+ = 2×2 a „+N“ na poslední.
  function photoGrid(imgs) {
    const n = imgs.length, show = imgs.slice(0, 4);
    return `<div class="pgrid n${Math.min(n, 4)}">${show.map((x, k) => `<div class="pcell"><img src="${esc(x.image)}" alt="" loading="lazy" data-photo-id="${esc(x.id)}">${k === 3 && n > 4 ? `<span class="pmore" data-photo-id="${esc(x.id)}">+${n - 4}</span>` : ''}</div>`).join('')}</div>`;
  }

  // Fotka přes celou obrazovku, posouvání do stran po všech fotkách konverzace.
  let menuAt = 0;
  function openViewer(startId) {
    const cut = (meta.hiddenBy || {})[me];
    const all = msgs.filter((m) => m.image && (!cut || (toDate(m.at)?.getTime() || 0) > new Date(cut).getTime()));
    let idx = Math.max(0, all.findIndex((m) => m.id === startId));
    const v = document.createElement('div');
    v.className = 'pviewer';
    v.innerHTML = `<div class="pvtop"><div class="pvinfo" data-pvinfo></div><button class="pvx" data-pvx aria-label="Zavřít">${icon('close', 24)}</button></div>
      <div class="pvtrack" data-pvtrack>${all.map((m) => `<div class="pvslide"><img src="${esc(m.image)}" alt="" loading="lazy" draggable="false"></div>`).join('')}</div>
      <button class="pvnav l" data-pvl aria-label="Předchozí">${icon('back', 24)}</button><button class="pvnav r" data-pvr aria-label="Další">${icon('back', 24)}</button>`;
    document.body.appendChild(v);
    const track = v.querySelector('[data-pvtrack]'), info = v.querySelector('[data-pvinfo]');
    const showInfo = () => {
      const m = all[idx]; const d = toDate(m.at);
      info.innerHTML = `<b>${esc(nameLabel(m.from || ''))}</b><span>${d ? `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} · ${esc(fmtTime(d))}` : ''} · ${idx + 1} / ${all.length}</span>`;
    };
    const go = (i, smooth) => { idx = Math.max(0, Math.min(all.length - 1, i)); track.scrollTo({ left: idx * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' }); showInfo(); };
    requestAnimationFrame(() => go(idx, false));
    let st = 0;
    track.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== idx) { idx = i; showInfo(); } }, 60); }, { passive: true });
    const close = () => { v.remove(); document.removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') go(idx - 1, true); if (e.key === 'ArrowRight') go(idx + 1, true); };
    document.addEventListener('keydown', key);
    v.querySelector('[data-pvx]').onclick = close;
    v.querySelector('[data-pvl]').onclick = () => go(idx - 1, true);
    v.querySelector('[data-pvr]').onclick = () => go(idx + 1, true);
    // Svislé tažení fotky dolů zavře prohlížeč.
    let y0 = null, x0 = 0;
    track.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; } else y0 = null; }, { passive: true });
    track.addEventListener('touchend', (e) => {
      if (y0 == null) return;
      const t = e.changedTouches[0], dy = t.clientY - y0, dx = t.clientX - x0;
      if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5) close();
      y0 = null;
    }, { passive: true });
  }

  function seenLine(m, seen) {
    const at = toDate(m.at);
    if (!at) return '';
    const others = Object.keys(seen).filter((n) => norm(n) !== norm(me) && toDate(seen[n]) >= at);
    if (!others.length) return '';
    if (!group) { const t = toDate(seen[others[0]]); return `<div class="seen">Přečteno ${sameDay(t, new Date()) ? fmtTime(t) : t.getDate() + '. ' + (t.getMonth() + 1) + '. ' + fmtTime(t)}</div>`; }
    return `<div class="seen">Viděli: ${esc(others.slice(0, 6).map(nameLabel).join(', '))}${others.length > 6 ? ' +' + (others.length - 6) : ''}</div>`;
  }

  // Dokument vlákna chats/{id}: lastSeen (přečtení), typing (píše…), muted
  // (ztlumené notifikace), pinned (připnutá zpráva) — stejné jako stará aplikace.
  let meta = {}, findQ = '';
  // Hry v tomhle vlákně (stav pro karty ve zprávách).
  const gamesMap = new Map();
  const unsubGames = group ? () => {} : onSnapshot(query(collection(db, 'v2_games'), where('thread', '==', id)), (s) => { gamesMap.clear(); s.docs.forEach((d) => gamesMap.set(d.id, { id: d.id, ...d.data() })); draw(); }, () => {});
  const threadRef = doc(db, ...threadPath(id).slice(0, -1));
  const unsubMeta = onSnapshot(threadRef, (s) => { meta = s.exists() ? s.data() : {}; drawMeta(); draw(); }, () => {});
  const pinEl = root.querySelector('[data-pin]');
  const statusEl = root.querySelector('[data-status]');
  function drawMeta() {
    const p = meta.pinned;
    pinEl.hidden = !p;
    if (p) pinEl.innerHTML = `<button data-pingo><i class="pinic">${icon('thumbtack', 14)}</i> <b>${esc(nameLabel(p.from || ''))}:</b> ${esc(p.text ? p.text.slice(0, 70) : p.image ? 'fotka' : '')}</button><button class="ibtn ghost" data-unpin aria-label="Odepnout">${icon('close', 16)}</button>`;
    // „píše…“
    const typers = Object.entries(meta.typing || {}).filter(([n, t]) => norm(n) !== norm(me) && Date.now() - (toDate(t)?.getTime() || 0) < 6000).map(([n]) => n);
    if (typers.length) { statusEl.dataset.typing = '1'; statusEl.textContent = group ? typers.map(nameLabel).join(', ') + ' píše…' : 'píše…'; }
    else if (statusEl.dataset.typing) { delete statusEl.dataset.typing; statusEl.textContent = group ? (id === PARTY_THREAD ? 'skupinové vlákno' : '') : ''; if (!group && presShow) presShow(); }
  }
  const typingTick = setInterval(() => { if (meta.typing) drawMeta(); }, 3000);
  pinEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-unpin]')) { setDoc(threadRef, { pinned: null }, { merge: true }).catch(() => {}); return; }
    if (e.target.closest('[data-pingo]') && meta.pinned) {
      const el = box.querySelector(`[data-id="${CSS.escape(meta.pinned.msgId)}"]`);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); }
    }
  });
  // Hledání ve zprávách
  const findBar = root.querySelector('[data-findbar]');
  findBar.querySelector('[data-findx]').onclick = () => { findBar.hidden = true; findQ = ''; findBar.querySelector('input').value = ''; first = true; draw(); };
  findBar.querySelector('input').addEventListener('input', (e) => { findQ = e.target.value.trim(); if (!findQ) first = true; draw(); });
  // Hipnutí (šťouchnutí) — cloudová funkce pošle notifikaci „👊 Hipnutí“
  const pokeBtn = root.querySelector('[data-poke]');
  if (pokeBtn) pokeBtn.onclick = async () => {
    try { await addDoc(collection(db, 'pokes'), { from: me, to: norm(threadOther(id)), type: 'poke', at: new Date().toISOString(), via: 'v2' }); toast(`${gx(me, 'Hipnul', 'Hipnula')} jsi ${threadTitle(id)} 👊`); }
    catch (x) { toast('Nepovedlo se.'); }
  };
  // Přečtení: kdy jsem vlákno naposledy viděl
  // Zápis nejvýš 1× za 4 s; co se během té doby přeskočí, dopíše se na konci okna
  // (jinak zpráva, co přišla hned po otevření, zůstala „nepřečtená“).
  let seenT = 0, seenTO = null;
  const markSeen = () => {
    if (document.hidden) return;
    const wait = 4000 - (Date.now() - seenT);
    if (wait > 0) { clearTimeout(seenTO); seenTO = setTimeout(markSeen, wait + 50); return; }
    seenT = Date.now();
    setDoc(threadRef, { lastSeen: { [me]: new Date().toISOString() } }, { merge: true }).catch(() => {});
  };
  const onVis = () => { if (!document.hidden) { seenT = 0; markSeen(); } };
  document.addEventListener('visibilitychange', onVis);

  const q = query(collection(db, ...threadPath(id)), orderBy('at'));
  const unsub = onSnapshot(q, (s) => { msgs = s.docs.map((d) => ({ id: d.id, ...d.data() })); draw(); markSeen(); },
    (err) => { console.error('Chat:', err); box.innerHTML = '<div class="empty">Zprávy se nepodařilo načíst.</div>'; });

  // Gesta na zprávě: tah doprava = odpověď, tah doleva = Přeposlat / Připnout, klepnutí na bublinu = emoji.
  // Podržení zůstává jen u fotek a hlasovek (klepnutí tam otevírá fotku / přehrává).
  let pressT = null, sw = null, acts = null;
  const SWIPE = 64;
  const closeActs = () => {
    if (!acts) return;
    const { el, bar } = acts; acts = null;
    el.classList.remove('acting'); el.style.marginBottom = '';
    bar.remove();
  };
  // Řádek tlačítek pro zprávu (Přeposlat, Připnout; u vlastní Upravit, Smazat).
  const actsBar = (m) => {
    const mine = norm(m.from) === norm(me), pinned = meta.pinned && meta.pinned.msgId === m.id;
    const bar = document.createElement('div');
    bar.className = 'msgacts' + (mine && m.text ? ' n4' : '');
    bar.innerHTML = `<button data-ma="fwd" aria-label="Přeposlat">${icon('share', 22)}<small>Přeposlat</small></button><button data-ma="${pinned ? 'unpin' : 'pin'}" aria-label="${pinned ? 'Odepnout' : 'Připnout'}">${icon('thumbtack', 22)}<small>${pinned ? 'Odepnout' : 'Připnout'}</small></button>`
      + (mine && m.text ? `<button data-ma="edit" aria-label="Upravit">${icon('edit', 22)}<small>Upravit</small></button>` : '')
      + (mine ? `<button data-ma="del" class="del" aria-label="Smazat">${icon('trash', 22)}<small>Smazat</small></button>` : '');
    return bar;
  };
  // Během tahu: tlačítka vykukují zpod odjíždějící zprávy a rostou.
  const peek = (s, p) => {
    if (!s.peek) {
      const m = msgs.find((x) => x.id === s.el.dataset.id); if (!m) return;
      const bar = actsBar(m); bar.classList.add('peek');
      const br = box.getBoundingClientRect(), r = (s.el.querySelector('.bubble, .gamecard') || s.el).getBoundingClientRect();
      bar.style.top = (r.top - br.top + box.scrollTop + r.height / 2 - (bar.classList.contains('n4') ? 23 : 26)) + 'px';
      box.appendChild(bar); s.peek = bar;
    }
    s.peek.style.setProperty('--pk', p.toFixed(3));
  };
  const openActs = (el, bar0) => {
    const m = msgs.find((x) => x.id === el.dataset.id); if (!m) { bar0?.remove(); return; }
    const bar = bar0 || actsBar(m);
    bar.classList.remove('peek'); bar.style.removeProperty('--pk');
    const mine = el.classList.contains('mine');
    // Zpráva zůstane na místě, tlačítka se srovnají do řádku pod ní (k jejímu okraji).
    const mc = el.querySelector('.mcol'); mc.style.transition = 'none'; mc.style.transform = '';   // měřit bez rozjetého tahu
    el.style.marginBottom = '74px';
    el.classList.add('acting');
    if (!bar.isConnected) box.appendChild(bar);
    const br = box.getBoundingClientRect(), r = (el.querySelector('.bubble, .gamecard') || el.querySelector('.mcol')).getBoundingClientRect();
    bar.style.top = (r.bottom - br.top + box.scrollTop + 10) + 'px';
    if (mine) { bar.style.right = Math.max(8, br.right - r.right) + 'px'; bar.style.left = ''; }
    else { bar.style.left = Math.max(8, r.left - br.left) + 'px'; bar.style.right = 'auto'; }
    bar.classList.add('open');
    const bot = r.bottom + 84; if (bot > br.bottom) box.scrollBy({ top: bot - br.bottom, behavior: 'smooth' });
    acts = { el, bar, m, at: Date.now() };
  };
  box.addEventListener('touchstart', (e) => {
    const el = e.target.closest('.msg');
    if (acts && !e.target.closest('.msgacts') && el !== acts.el) closeActs();
    if (!el || !writable || e.touches.length !== 1) { sw = null; return; }
    const t = e.touches[0];
    // Od levého okraje je gesto zpět, ne odpověď.
    sw = t.clientX < 32 || e.target.closest('audio, .gamecard, input, textarea') ? null : { el, x0: t.clientX, y0: t.clientY, dx: 0, dir: null };
    if (el.querySelector('.bubble.media') && !e.target.closest('.react')) pressT = setTimeout(() => { menuAt = Date.now(); sw = null; reactPop(el); }, 450);
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    clearTimeout(pressT);
    if (!sw) return;
    const t = e.touches[0], dx = t.clientX - sw.x0, dy = t.clientY - sw.y0;
    if (!sw.dir) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; sw.dir = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'h' : 'v'; }
    if (sw.dir !== 'h') { sw.peek?.remove(); sw = null; return; }
    e.preventDefault();
    if (acts && acts.el === sw.el) closeActs();
    sw.dx = Math.max(-150, Math.min(90, dx));
    const mc = sw.el.querySelector('.mcol'); mc.style.transition = 'none'; mc.style.transform = `translateX(${sw.dx}px)`;
    sw.el.classList.toggle('swr', sw.dx > SWIPE); sw.el.classList.toggle('swl', sw.dx < -SWIPE);
    sw.el.style.setProperty('--swp', Math.min(1, Math.abs(sw.dx) / SWIPE));
    sw.el.dataset.swd = sw.dx > 0 ? 'r' : 'l';
    if (sw.dx > 0) {   // ikona odpovědi uprostřed volného místa vedle bubliny
      const mr = sw.el.getBoundingClientRect(), r = mc.getBoundingClientRect(), br = box.getBoundingClientRect();
      const cx = sw.el.classList.contains('mine') ? (br.left + r.left) / 2 : r.left - sw.dx / 2;
      sw.el.style.setProperty('--swx', (cx - mr.left - 23) + 'px');
    }
    if (sw.dx < 0) peek(sw, Math.min(1, -sw.dx / 130)); else if (sw.peek) { sw.peek.remove(); sw.peek = null; }
  }, { passive: false });
  const endSwipe = () => {
    clearTimeout(pressT);
    if (!sw || sw.dir !== 'h') { sw = null; return; }
    const { el, dx, peek: pk } = sw; sw = null; menuAt = Date.now();
    el.classList.remove('swr', 'swl'); delete el.dataset.swd;
    const mc = el.querySelector('.mcol'); mc.style.transition = 'transform .2s'; mc.style.transform = '';
    const m = msgs.find((x) => x.id === el.dataset.id);
    if (!m) return;
    if (dx > SWIPE) { pk?.remove(); if (navigator.vibrate) navigator.vibrate(10); replyTo = { id: m.id, from: m.from, snippet: snippet(m).slice(0, 80) }; drawReply(); root.querySelector('[data-text]')?.focus(); }
    else if (dx < -SWIPE) { if (navigator.vibrate) navigator.vibrate(10); openActs(el, pk); return; }
    pk?.remove();
  };
  box.addEventListener('touchend', endSwipe, { passive: true });
  box.addEventListener('touchcancel', endSwipe, { passive: true });
  box.addEventListener('scroll', () => { if (acts && Date.now() - acts.at > 600) closeActs(); }, { passive: true });
  box.addEventListener('contextmenu', (e) => { const el = e.target.closest('.msg'); if (el && writable) { e.preventDefault(); msgMenu(el.dataset.id); } });
  box.addEventListener('click', async (e) => {
    const ma = e.target.closest('[data-ma]');
    if (ma && acts) {
      const m = acts.m, a = ma.dataset.ma; closeActs();
      if (a === 'fwd') forwardMsg(m);
      if (a === 'pin') setDoc(threadRef, { pinned: { msgId: m.id, text: m.text || '', image: !!m.image, from: m.from || '', at: m.at || '' } }, { merge: true }).then(() => toast('Připnuto nahoru')).catch(() => toast('Nepovedlo se.'));
      if (a === 'unpin') setDoc(threadRef, { pinned: null }, { merge: true }).catch(() => {});
      if (a === 'edit') editMsg(m);
      if (a === 'del') {
        const many = m.batch && msgs.filter((x) => x.batch === m.batch).length > 1;
        if (!(await confirmDanger(many ? 'Smazat všechny fotky?' : 'Smazat zprávu?', 'Zpráva zmizí všem v chatu.'))) return;
        const ids = m.batch ? msgs.filter((x) => x.batch === m.batch && x.from === m.from).map((x) => x.id) : [m.id];
        try { await Promise.all(ids.map((x) => deleteDoc(doc(db, ...threadPath(id), x)))); } catch (x) { toast('Nepovedlo se smazat.'); }
      }
      return;
    }
    if (acts) { closeActs(); return; }
    // Klepnutí na citovanou zprávu: přesun na původní zprávu a „nafouknutí“.
    const qt = e.target.closest('.quote[data-qid]');
    if (qt && Date.now() - menuAt > 800) {
      const sq = qt.dataset.qid.replace(/["\\]/g, '');
      const t = box.querySelector(`.msg[data-id="${sq}"]`) || box.querySelector(`[data-photo-id="${sq}"]`)?.closest('.msg');
      if (!t) { toast('Původní zpráva už v chatu není.'); return; }
      t.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(() => popMessage(t), 450);
      return;
    }
    const ph = e.target.closest('[data-photo-id]');
    if (ph && Date.now() - menuAt > 800) { openViewer(ph.dataset.photoId); return; }
    const lc = e.target.closest('[data-loc]');
    if (lc && Date.now() - menuAt > 800) { const lm = msgs.find((x) => x.id === lc.dataset.loc); if (lm) { if (e.target.closest('[data-locnav]')) openLoc(lm, true); else openBigMap(lm); } return; }
    const r = e.target.closest('[data-react]');
    if (r && writable) { toggleReact(r.dataset.id, r.dataset.react); return; }
    // Klepnutí na bublinu (ne na odkaz, fotku, hlasovku): nabídka emoji.
    const bub = e.target.closest('.bubble');
    if (bub && writable && Date.now() - menuAt > 600 && !e.target.closest('a, audio, img, .pmore, .quote')) reactPop(bub.closest('.msg'));
  });

  // Malá bublina s emoji nad zprávou (klepnutí na zprávu). ＋ otevře všechny.
  const QUICK = CUSTOM.slice(0, 7).map((c) => 'k:' + c.id);   // jen naše; ＋ otevře všechny
  function reactPop(el) {
    document.querySelector('.reactpop')?.remove();
    const m = msgs.find((x) => x.id === el.dataset.id); if (!m) return;
    const mineR = new Set(sortedReactions(m.reactions).filter(([, l]) => l.includes(me)).map(([e]) => e));
    const pop = document.createElement('div');
    pop.className = 'reactpop';
    pop.innerHTML = QUICK.map((e) => `<button class="${mineR.has(e) ? 'on' : ''}" data-q="${esc(e)}">${emo(e, 26)}</button>`).join('') + `<button class="more" data-q="+" aria-label="Další emoji">${icon('plus', 20)}</button>`;
    document.body.appendChild(pop);
    const r = (el.querySelector('.bubble') || el).getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const mineSide = el.classList.contains('mine');
    let left = mineSide ? r.right - w : r.left; left = Math.max(8, Math.min(innerWidth - w - 8, left));
    let top = r.top - h - 8; if (top < 70) top = r.bottom + 8;
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    el.classList.add('popping');
    const close = () => { pop.remove(); el.classList.remove('popping'); document.removeEventListener('pointerdown', out, true); box.removeEventListener('scroll', close); };
    const out = (ev) => {
      if (pop.contains(ev.target)) return;
      close();
      // klepnutí mimo jen zavře bublinu, nic pod ním neotevře
      const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
      document.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 450);
    };
    setTimeout(() => document.addEventListener('pointerdown', out, true), 0);
    box.addEventListener('scroll', close, { passive: true });
    pop.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-q]'); if (!b) return;
      close();
      if (b.dataset.q === '+') { const res = await emojiSheet({ selected: [...mineR] }); if (res && res.emoji) toggleReact(m.id, res.emoji); }
      else toggleReact(m.id, b.dataset.q);
    });
  }

  // Přeposlání: výběr chatu (celá parta nebo člověk).
  function forwardMsg(m) {
    const targets = [PARTY_THREAD, ...PARTY_NAMES.filter((n) => norm(n) !== norm(me)).map((n) => dmThreadId(me, n))].filter((t) => t !== id);
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><h3>Přeposlat zprávu</h3>
      <div class="fwdprev">${esc(snippet(m).slice(0, 120))}</div>
      <div class="fwdlist">${targets.map((t) => `<button class="fwdrow" data-to="${esc(t)}">${t === PARTY_THREAD ? `<span class="fwdall">${icon('chat', 18)}</span>` : avatar(threadOther(t), 34)}<b>${esc(threadTitle(t))}</b></button>`).join('')}</div></div>`;
    bd.addEventListener('click', async (e) => {
      if (e.target === bd) return bd.remove();
      const b = e.target.closest('[data-to]'); if (!b) return;
      bd.remove();
      const p = { from: me, text: m.text || '', at: new Date().toISOString(), via: 'v2', forwardedFrom: m.forwardedFrom || m.from || '' };
      if (m.image) p.image = m.image;
      if (m.audio) { p.audio = m.audio; p.audioType = m.audioType || ''; p.audioDuration = m.audioDuration || 0; }
      try { await addDoc(collection(db, ...threadPath(b.dataset.to)), p); toast(`Přeposláno: ${threadTitle(b.dataset.to)}`); } catch (x) { toast('Přeposlání se nepovedlo.'); }
    });
    document.body.appendChild(bd);
  }

  async function toggleReact(mid, em) {
    const m = msgs.find((x) => x.id === mid);
    if (!m) return;
    const cur = { ...(m.reactions || {}) };
    const list = new Set(cur[em] || []);
    list.has(me) ? list.delete(me) : list.add(me);
    cur[em] = [...list];
    try { await updateDoc(doc(db, ...threadPath(id), mid), { reactions: cur }); } catch (x) { toast('Nepovedlo se.'); }
  }

  async function msgMenu(mid) {
    const m = msgs.find((x) => x.id === mid);
    if (!m) return;
    const mine = norm(m.from) === norm(me);
    const selected = sortedReactions(m.reactions).filter(([, l]) => l.includes(me)).map(([e]) => e);
    const r = await emojiSheet({ selected, actions: [
      ...(m.text ? [{ id: 'copy', label: 'Kopírovat text' }] : []),
      ...(mine && m.text ? [{ id: 'edit', label: 'Upravit zprávu' }] : []),
      ...(mine ? [{ id: 'del', label: m.batch && msgs.filter((x) => x.batch === m.batch).length > 1 ? 'Smazat všechny fotky' : 'Smazat zprávu', kind: 'no' }] : [])
    ] });
    if (!r) return;
    if (r.emoji) { toggleReact(mid, r.emoji); return; }
    {
      const a = r.action;
      if (a === 'reply') { replyTo = { id: m.id, from: m.from, snippet: snippet(m).slice(0, 80) }; drawReply(); root.querySelector('[data-text]')?.focus(); }
      if (a === 'copy') { try { await navigator.clipboard.writeText(m.text); toast('Zkopírováno'); } catch (x) { /* nic */ } }
      if (a === 'del') {
        const ids = m.batch ? msgs.filter((x) => x.batch === m.batch && x.from === m.from).map((x) => x.id) : [mid];
        try { await Promise.all(ids.map((x) => deleteDoc(doc(db, ...threadPath(id), x)))); } catch (x) { toast('Nepovedlo se smazat.'); }
      }
      if (a === 'pin') setDoc(threadRef, { pinned: { msgId: m.id, text: m.text || '', image: !!m.image, from: m.from || '', at: m.at || '' } }, { merge: true }).catch(() => toast('Nepovedlo se.'));
      if (a === 'unpin') setDoc(threadRef, { pinned: null }, { merge: true }).catch(() => {});
      if (a === 'edit') editMsg(m);
    }
  }

  function editMsg(m) {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><h3>Upravit zprávu</h3>
      <textarea class="input" rows="4" maxlength="2000" style="height:auto;width:100%">${esc(m.text || '')}</textarea>
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px"><button class="btn primary big block" data-ok>Uložit</button><button class="btn block" data-x>Zrušit</button></div></div>`;
    bd.addEventListener('click', async (e) => {
      if (e.target === bd || e.target.closest('[data-x]')) return bd.remove();
      if (e.target.closest('[data-ok]')) {
        const t = bd.querySelector('textarea').value.trim();
        if (!t) return;
        bd.remove();
        try { await updateDoc(doc(db, ...threadPath(id), m.id), { text: t, edited: true }); } catch (x) { toast('Nepovedlo se uložit.'); }
      }
    });
    document.body.appendChild(bd);
    setTimeout(() => bd.querySelector('textarea').focus(), 50);
  }

  function drawReply() {
    const el = root.querySelector('[data-reply]');
    if (!replyTo) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `<div><b>Odpověď: ${esc(nameLabel(replyTo.from))}</b><span>${esc(replyTo.snippet)}</span></div><button data-x aria-label="Zrušit odpověď">${icon('close', 16)}</button>`;
    el.querySelector('[data-x]').onclick = () => { replyTo = null; drawReply(); };
  }

  if (writable) {
    const ta = root.querySelector('[data-text]');
    const sendBtn = root.querySelector('[data-send]'), pop = root.querySelector('[data-schedpop]');
    const SEND_HTML = sendBtn.innerHTML;
    let plan = null, editId = null;   // plán pro psanou zprávu / úprava času už naplánované
    const drawPlan = () => {
      sendBtn.classList.toggle('planned', !!plan);
      sendBtn.innerHTML = plan ? `${CLOCK(16)}<span>${esc(plan.mode === 'online' ? 'online' : `${plan.at.getHours()}:${String(plan.at.getMinutes()).padStart(2, '0')}`)}</span>` : SEND_HTML;
      sendBtn.setAttribute('aria-label', plan ? `Naplánovat: ${planText(plan, threadOther(id))}` : 'Odeslat (podržením naplánovat)');
    };
    const grow = () => {
      ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
      const has = !!ta.value.trim(); sendBtn.hidden = !has;
      if (!has && plan && !editId) { plan = null; drawPlan(); }
    };
    const closePop = () => { pop.hidden = true; pop.innerHTML = ''; editId = null; };
    const openPop = (forId) => {
      editId = forId || null;
      const ch = planChips(group);
      const cur = forId ? null : plan;
      const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      pop.innerHTML = `<div class="sp-h"><b>${forId ? 'Změnit čas odeslání' : 'Odeslat později'}</b><button class="ibtn ghost" data-spx aria-label="Zavřít">${icon('close', 16)}</button></div>
        <div class="sp-chips">${ch.map((c) => `<button class="chip${cur && cur.mode === c.plan.mode && (c.plan.mode === 'online' || +cur.at === +c.plan.at) ? ' on' : ''}" data-spk="${c.key}">${esc(c.label)}</button>`).join('')}
        <button class="chip dashed" data-spother>jindy…</button></div>
        <div class="sp-other" data-spo hidden><input type="datetime-local" class="input" data-spdt value="${local(new Date(Date.now() + 2 * 3600000))}" min="${local(new Date())}"><button class="btn primary" data-spok>Nastavit</button></div>
        ${!forId && plan ? '<button class="sp-clear" data-spclear>Neplánovat – odeslat hned</button>' : ''}`;
      pop.hidden = false;
      const choose = async (p) => {
        if (p.mode === 'time' && !(p.at > new Date())) { toast('Vyber čas v budoucnu.'); return; }
        if (editId) {
          const sid = editId; closePop();
          try { await updateDoc(doc(db, 'v2_scheduled', sid), { mode: p.mode, at: p.mode === 'time' ? p.at.toISOString() : null }); toast('Čas změněn: ' + planText(p, threadOther(id))); }
          catch (x) { console.error(x); toast('Čas se nepodařilo změnit.'); }
          return;
        }
        plan = p; drawPlan(); closePop(); ta.focus();
      };
      pop.querySelector('[data-spx]').onclick = closePop;
      pop.querySelectorAll('[data-spk]').forEach((b) => { b.onclick = () => choose(ch.find((c) => c.key === b.dataset.spk).plan); });
      pop.querySelector('[data-spother]').onclick = () => { pop.querySelector('[data-spo]').hidden = false; };
      pop.querySelector('[data-spok]').onclick = () => { const v = pop.querySelector('[data-spdt]').value; if (v) choose({ mode: 'time', at: new Date(v) }); };
      const cl = pop.querySelector('[data-spclear]'); if (cl) cl.onclick = () => { plan = null; drawPlan(); closePop(); };
    };
    // Podržení tlačítka Odeslat = nabídka „Odeslat později“ (samostatné hodiny v řádku už nejsou).
    let holdT = 0, held = false;
    const holdEnd = () => clearTimeout(holdT);
    sendBtn.addEventListener('pointerdown', () => {
      held = false; clearTimeout(holdT);
      holdT = setTimeout(() => { held = true; if (navigator.vibrate) navigator.vibrate(15); openPop(); }, 450);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => sendBtn.addEventListener(ev, holdEnd));
    sendBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    // Akce u naplánované zprávy: změnit čas / poslat hned / zrušit.
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-schact]'); if (!b) return;
      const s = sched.find((x) => x.id === b.dataset.sid); if (!s) return;
      if (b.dataset.schact === 'edit') { openPop(s.id); return; }
      if (b.dataset.schact === 'del') {
        if (!(await confirmDanger('Zrušit naplánovanou zprávu?', 'Zpráva se neodešle a smaže se.', 'Neodesílat'))) return;
        deleteDoc(doc(db, 'v2_scheduled', s.id)).catch(() => toast('Zrušení se nepovedlo.'));
        return;
      }
      try {
        await addDoc(collection(db, ...threadPath(id)), { from: me, text: s.text || '', at: new Date().toISOString(), via: 'v2', ...(s.replyTo ? { replyTo: s.replyTo } : {}) });
        await deleteDoc(doc(db, 'v2_scheduled', s.id));
      } catch (x) { console.error(x); toast('Zprávu se nepodařilo odeslat.'); }
    });
    // Předvyplněná zpráva (např. přání k narozeninám z karty v Akcích).
    try {
      const pf = JSON.parse(sessionStorage.getItem('chatPrefill') || 'null');
      if (pf && pf.id === id) { sessionStorage.removeItem('chatPrefill'); ta.value = pf.text; setTimeout(() => { grow(); ta.focus(); }, 50); }
    } catch (x) { /* nic */ }
    let typT = 0;
    ta.addEventListener('input', () => {
      grow();
      if (ta.value.trim() && Date.now() - typT > 3000) { typT = Date.now(); setDoc(threadRef, { typing: { [me]: new Date().toISOString() } }, { merge: true }).catch(() => {}); }
    });
    // Hlasovky: klepnout = nahrávat, ✓ = odeslat, ✕ = zahodit.
    const inrow = root.querySelector('.composer .inrow'), recRow = root.querySelector('[data-rec]'), recTime = root.querySelector('[data-rectime]');
    let rec = null, recTick = null;
    const recEnd = () => { clearInterval(recTick); recRow.hidden = true; inrow.hidden = false; };
    const startRec = async () => {
      try { rec = await startRecording(); } catch (x) { toast('Mikrofon není povolený.'); return; }
      inrow.hidden = true; recRow.hidden = false; recTime.textContent = '0:00';
      recTick = setInterval(() => { const sec = Math.round((Date.now() - rec.started) / 1000); recTime.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); if (sec >= 180) root.querySelector('[data-recsend]').click(); }, 250);
    };
    root.querySelector('[data-reccancel]').onclick = () => { if (rec) rec.cancel(); rec = null; recEnd(); };
    root.querySelector('[data-recsend]').onclick = async () => {
      if (!rec) return;
      const { blob, seconds } = rec.stop(); rec = null; recEnd();
      if (seconds < 1) return;
      toast('Odesílám hlasovku…');
      try {
        const url = await uploadFile(`chatAudio/${id}/${Date.now()}_${me}.wav`, blob, 'audio/wav');
        await addDoc(collection(db, ...threadPath(id)), { from: me, audio: url, audioType: 'audio/wav', audioDuration: seconds, at: new Date().toISOString(), via: 'v2', ...(replyTo ? { replyTo } : {}) });
        replyTo = null; drawReply();
      } catch (x) { console.error(x); toast('Hlasovku se nepodařilo odeslat.'); }
    };
    const send = async (extra = {}) => {
      const text = ta.value.trim();
      if (!text && !extra.image) return;
      const payload = { from: me, text, at: new Date().toISOString(), via: 'v2', ...extra, ...(replyTo ? { replyTo } : {}) };
      // Plán si vzít dřív, než se pole vyprázdní (grow() při prázdném poli plán ruší).
      const p = !extra.image ? plan : null;
      if (p) { plan = null; drawPlan(); closePop(); }
      ta.value = ''; grow(); replyTo = null; drawReply();
      if (p) {
        try {
          await addDoc(collection(db, 'v2_scheduled'), { from: me, thread: id, text, mode: p.mode, at: p.mode === 'time' ? p.at.toISOString() : null,
            target: group ? null : threadOther(id), created: new Date().toISOString(), ...(payload.replyTo ? { replyTo: payload.replyTo } : {}) });
          toast('Naplánováno: ' + planText(p, threadOther(id)));
          box.scrollTop = box.scrollHeight;
        } catch (x) { console.error(x); ta.value = text; grow(); plan = p; drawPlan(); toast('Zprávu se nepodařilo naplánovat.'); }
        return;
      }
      if (isOffline()) addPending('chat', text || 'fotka');   // odešle se samo po připojení
      try { await addDoc(collection(db, ...threadPath(id)), payload); box.scrollTop = box.scrollHeight; }
      catch (x) { console.error(x); ta.value = text; toast('Zprávu se nepodařilo odeslat.'); }
    };
    root.querySelector('[data-send]').onclick = () => { if (held) { held = false; return; } send(); };
    const file = root.querySelector('[data-file]');
    // + : fotka z galerie, nebo poloha (jednorázově, se špendlíkem a poznámkou).
    root.querySelector('[data-photo]').onclick = async () => {
      const v = await plusMenu(root.querySelector('[data-photo]'));
      if (v === 'photo') file.click();
      if (v === 'voice') startRec();
      if (v !== 'loc') return;
      const r = await pickLocation();
      if (!r) return;
      const payload = { from: me, text: r.note || '', loc: { lat: r.lat, lng: r.lng, place: r.place || '', ...(r.acc ? { acc: r.acc } : {}) }, at: new Date().toISOString(), via: 'v2', ...(replyTo ? { replyTo } : {}) };
      replyTo = null; drawReply();
      if (isOffline()) addPending('chat', '📍 ' + (r.note || 'poloha'));
      try { await addDoc(collection(db, ...threadPath(id)), payload); box.scrollTop = box.scrollHeight; }
      catch (x) { console.error(x); toast('Polohu se nepodařilo odeslat.'); }
    };
    file.onchange = async () => {
      const files = [...(file.files || [])];
      file.value = '';
      if (!files.length) return;
      if (files.length === 1) {
        try { const img = await toStoredImage(`chatImages/${id}`, await shrinkPhoto(files[0], 1024, 300000)); await send({ image: img }); } catch (x) { toast('Fotku se nepodařilo odeslat.'); }
        return;
      }
      // Víc fotek: rozepsaný text zvlášť, fotky se společným batch → v chatu jako mřížka.
      if (ta.value.trim()) await send();
      const batch = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      toast(`Odesílám ${files.length} fotek…`);
      for (let k = 0; k < files.length; k++) {
        try {
          const img = await toStoredImage(`chatImages/${id}`, await shrinkPhoto(files[k], 1024, 300000));
          await addDoc(collection(db, ...threadPath(id)), { from: me, text: '', image: img, batch, batchIdx: k, at: new Date(Date.now() + k).toISOString(), via: 'v2' });
        } catch (x) { toast('Některou fotku se nepodařilo odeslat.'); }
      }
      box.scrollTop = box.scrollHeight;
    };
  }
  return () => {
    // Odchod z vlákna = všechno v něm je přečtené.
    clearTimeout(seenTO);
    if (!document.hidden) setDoc(threadRef, { lastSeen: { [me]: new Date().toISOString() } }, { merge: true }).catch(() => {});
    unsub(); unsubMeta(); unsubGames(); unsubSched(); clearInterval(typingTick); document.removeEventListener('visibilitychange', onVis); if (presUnsub) presUnsub(); clearInterval(presTick); vvT.removeEventListener('resize', fit); vvT.removeEventListener('scroll', fit); fitT.forEach(clearTimeout); document.documentElement.classList.remove('tall-fix'); document.documentElement.style.removeProperty('--app-h'); };
}
