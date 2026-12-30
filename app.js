// Vstupní bod: přihlášení → členství → obrazovky podle adresy za #.
import { startOffline } from './offline.js';
import { initAuth, onSession, session, isApproved } from './auth.js';
import { stopEvents } from './store.js';
import { spinner, installSheetGestures, tabbar } from './ui.js';
import * as login from './login.js';
let avatarsOn = false;
import { showIntro } from './intro.js';
import { startUpdateCheck } from './update.js';
import { applyTheme, currentTheme } from './theme.js';
// Uložený vzhled hned po startu (pojistka k úvodnímu skriptu v index.html).
applyTheme(currentTheme().id, false);
import * as akce from './akce.js';
import * as kronika from './kronika.js';
import * as prirucka from './prirucka.js';
import * as kalendar from './kalendar.js';
import * as detail from './detail.js';
import * as editor from './editor.js';
import * as parta from './parta.js';
import * as navrhy from './navrhy.js';
import * as chat from './chat.js';
import * as kde from './kde.js';
import { startBadges } from './badges.js';
import { renderPoll } from './polls.js';
import { renderHub, renderGame } from './games.js';
import { renderSudoku } from './sudoku.js';
import * as profil from './profil.js';
import * as fotky from './fotky.js';
import { askPushOnInstall, watchPushAsk } from './pushui.js';
import { installPlus } from './plus.js';
import { startPresence } from './presence.js';
import { startWeatherEffect } from './weather.js';
import { watchAvatars } from './store.js';
import { setAvatarImages, runFocus, goFocus } from './ui.js';
import { refreshPush, consumePendingNav } from './push.js';
import { checkCelebrations } from './celebrate.js';
import { startPeople } from './lide.js';
import { startMayors } from './starosta.js';
import { checkWhatsNew } from './novinky.js';
import { myName, isAdmin } from './auth.js';
import { db, collection, query, where, onSnapshot } from './firebase.js';
import { dmThreadId, PARTY_THREAD } from './chat.js';
import { NAME_LABELS, PARTY_NAMES, MEMBER_LABELS } from './config.js';
import { navOut, navIn, fixIosViewport } from './nav.js';
let pushChecked = false;

const root = document.getElementById('app');

// Jména v zobrazení (např. Pecak → Pecák). Uložená jména se nemění — kvůli
// návaznosti na starou aplikaci; přepisuje se jen zobrazený text, ne políčka pro psaní.
const LABEL_RULES = Object.entries(NAME_LABELS).map(([k, v]) => [k, new RegExp(`(^|[^\\p{L}])${k}(?![\\p{L}])`, 'gu'), `$1${v}`]);
const LABEL_SKIP = /^(TEXTAREA|INPUT|SCRIPT|STYLE)$/;
function relabelText(t) {
  const p = t.parentNode;
  if (!p || LABEL_SKIP.test(p.nodeName) || p.isContentEditable) return;
  let v = t.nodeValue;
  for (const [k, re, rep] of LABEL_RULES) if (v.includes(k)) v = v.replace(re, rep);
  if (v !== t.nodeValue) t.nodeValue = v;
}
function relabelTree(n) {
  if (n.nodeType === 3) return relabelText(n);
  if (n.nodeType !== 1 && n.nodeType !== 11) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) relabelText(t);
}
// Klepnutí na jméno (data-profile) otevře profil s historií.
document.addEventListener('click', (e) => {
  const p = e.target.closest('[data-profile]');
  const n = p && p.dataset.profile;
  if (!n || n === '?') return;
  e.preventDefault(); e.stopPropagation();
  location.hash = '#/profil/' + encodeURIComponent(n);
}, true);

if (LABEL_RULES.length) {
  relabelTree(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') relabelText(m.target);
      else m.addedNodes.forEach(relabelTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
let cleanup = null;
let lastKey = '';

const ROUTES = [
  [/^\/akce\/?$/, () => akce.render(root, { tab: 'nadchazejici' })],
  [/^\/akce\/probehle$/, () => { location.replace('#/akce'); }],
  [/^\/kalendar(?:\/(\d{4})-(\d{1,2}))?$/, (m) => kalendar.render(root, { year: m[1] ? +m[1] : null, month: m[2] ? +m[2] - 1 : null })],
  [/^\/kronika\/(\d{4})$/, (m) => (isAdmin() ? kronika.renderYear(root, { year: m[1] }) : location.replace('#/akce'))],   // kronika zatím jen pro správce
  [/^\/kronika\/akce\/([^/]+)$/, (m) => (isAdmin() ? kronika.renderEvent(root, { id: decodeURIComponent(m[1]) }) : location.replace('#/akce/' + m[1]))],
  [/^\/akce\/([^/]+)$/, (m) => detail.render(root, { id: decodeURIComponent(m[1]) })],
  [/^\/nova$/, () => editor.render(root, { id: null })],
  [/^\/nova\/navrh\/([^/]+)$/, (m) => editor.render(root, { id: null, pid: decodeURIComponent(m[1]) })],
  [/^\/navrh$/, () => editor.render(root, { id: null, mode: 'navrh' })],
  [/^\/navrhy$/, () => navrhy.render(root)],
  [/^\/upravit\/([^/]+)$/, (m) => editor.render(root, { id: decodeURIComponent(m[1]) })],
  [/^\/parta$/, () => parta.render(root, {})],
  [/^\/prirucka$/, () => prirucka.render(root)],
  [/^\/kde$/, () => kde.render(root, { tab: 'feed' })],
  [/^\/kde\/mapa$/, () => kde.render(root, { tab: 'mapa' })],
  [/^\/kde\/mista$/, () => kde.render(root, { tab: 'mista' })],
  [/^\/kde\/mista\/([a-z]+)$/, (m) => kde.render(root, { tab: 'mista', place: m[1] })],
  [/^\/kde\/novy$/, () => kde.render(root, { tab: 'feed', openNew: true })],
  // z notifikace: otevřít Feed a sjet na konkrétní check-in
  [/^\/kde\/c\/([^/]+)$/, (m) => kde.renderDetail(root, { id: decodeURIComponent(m[1]) })],
  [/^\/kde\/jsi\/([^/]+)$/, (m) => { kde.render(root, { tab: 'feed' }); setTimeout(() => kde.askStillHere(decodeURIComponent(m[1])), 600); }],
  [/^\/chat$/, () => chat.renderList(root)],
  [/^\/chat-fotky$/, () => chat.renderPhotos(root)],
  [/^\/chat\/([^/]+)$/, (m) => chat.renderThread(root, { id: decodeURIComponent(m[1]) })],
  // Cíle z notifikací (chatWith = jméno nebo celá parta)
  [/^\/s\/chat\/([^/]+)$/, (m) => { const n = decodeURIComponent(m[1]); location.replace('#/chat/' + encodeURIComponent(n === PARTY_THREAD ? PARTY_THREAD : dmThreadId(myName(), n))); }],
  [/^\/s\/anketa\/([^/]+)$/, (m) => { location.replace('#/anketa/' + m[1]); }],
  [/^\/anketa\/([^/]+)$/, (m) => renderPoll(root, { id: decodeURIComponent(m[1]) })],
  [/^\/fotky$/, () => fotky.render(root, {})],
  [/^\/fotky\/akce\/([^/]+)$/, (m) => fotky.render(root, { group: decodeURIComponent(m[1]) })],
  [/^\/hry$/, () => renderHub(root, { dmThreadId, threadPath: chat.threadPath })],
  [/^\/hry\/(pk|ld|px|sd)$/, (m) => renderHub(root, { tab: m[1], dmThreadId, threadPath: chat.threadPath })],
  [/^\/hry\/s\/([^/]+)$/, (m) => renderHub(root, { with: decodeURIComponent(m[1]), dmThreadId, threadPath: chat.threadPath })],
  [/^\/profil\/([^/]+)$/, (m) => profil.render(root, { name: decodeURIComponent(m[1]) })],
  [/^\/profil\/([^/]+)\/odznaky$/, (m) => profil.render(root, { name: decodeURIComponent(m[1]) })],   // profil s rozbalenými odznaky
  [/^\/sudoku\/sam$/, () => renderSudoku(root, { mode: 'solo' })],
  [/^\/sudoku\/den$/, () => renderSudoku(root, { mode: 'daily' })],
  [/^\/sudoku\/([^/]+)$/, (m) => renderSudoku(root, { mode: 'race', id: decodeURIComponent(m[1]) })],
  [/^\/hra\/ai\/(pk|ld|px)$/, (m) => renderGame(root, { aiType: m[1], dmThreadId })],
  [/^\/hra\/([^/]+)$/, (m) => renderGame(root, { id: decodeURIComponent(m[1]), dmThreadId })]
];

function mount(key, fn, path = null) {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  lastKey = key;
  const nav = navOut(root, path);
  root.innerHTML = '';
  if (path) window.scrollTo(0, 0);
  cleanup = fn() || null;
  navIn(root, nav);
  if (path) { setTimeout(fixIosViewport, 60); setTimeout(fixIosViewport, 450); }
  runFocus();
  syncGlobalTabbar(path);
}

// Dolní lišta i na obrazovkách, které ji nemají (detail akce, chat, profil, hry…).
// Leží mimo #app, takže ji obrazovka nepřepíše; html[data-gtab] posune pevné prvky dole nad ni.
const tabOf = (p) => /^\/(akce|kalendar|kronika|nova|upravit|navrh)/.test(p) ? 'akce'
  : /^\/kde/.test(p) ? 'kde' : /^\/(chat|s\/chat|anketa|hry|hra|sudoku)/.test(p) ? 'chat' : /^\/fotky/.test(p) ? 'fotky' : '';
function syncGlobalTabbar(path) {
  let el = document.getElementById('gtab');
  const want = !!path && !root.querySelector('.tabbar');
  if (!want) { if (el) el.remove(); delete document.documentElement.dataset.gtab; return; }
  if (!el) { el = document.createElement('div'); el.id = 'gtab'; document.body.appendChild(el); }
  el.innerHTML = tabbar(tabOf(path));
  document.documentElement.dataset.gtab = '1';
  const bar = el.querySelector('.tabbar');
  // Výška = jak vysoko sahá to, co z lišty leží dole (u vzhledů s bočními záložkami jen plovoucí +).
  // Kolik místa lišta zabere dole (a nahoře u vzhledu Neon, kde je lišta nahoře; u bočních záložek jen plovoucí +).
  const setH = () => {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    // Jen to, co jde přes šířku obrazovky (lišta), a plovoucí +; boční záložky (Zápisník) se nepočítají.
    const wide = [bar, bar.querySelector('nav')].filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.width > vw * 0.5);
    const plus = [...bar.querySelectorAll('.plus')].map((e) => e.getBoundingClientRect()).filter((r) => r.height);
    const lo = [...wide, ...plus].filter((r) => r.top > vh * 0.55).map((r) => r.top);
    const hi = wide.filter((r) => r.bottom < vh * 0.45).map((r) => r.bottom);
    document.documentElement.style.setProperty('--gtab-h', (lo.length ? Math.ceil(vh - Math.min(...lo)) : 0) + 'px');
    document.documentElement.style.setProperty('--gtab-top', (hi.length ? Math.ceil(Math.max(...hi)) + 4 : 0) + 'px');
  };
  setH(); requestAnimationFrame(setH);
}



function route(force = false) {
  // Stav přihlášení má přednost před adresou.
  if (!session.ready) return mount('wait', () => { root.innerHTML = spinner(); });
  if (!session.user) { stopEvents(); return force || lastKey !== 'login' ? mount('login', () => login.render(root)) : null; }
  if (!session.memberLoaded) return mount('wait', () => { root.innerHTML = spinner(); });
  if (!session.member) return lastKey !== 'who' ? mount('who', () => login.renderWho(root)) : null;
  if (!isApproved()) return lastKey !== 'pending' ? mount('pending', () => login.renderPending(root)) : null;
  startPresence();
  startPeople();
  startMayors();
  startWeatherEffect();
  if (!avatarsOn) { avatarsOn = true; watchAvatars(setAvatarImages); }
  if (!pushChecked) {
    pushChecked = true;
    checkWhatsNew();
    checkCelebrations();
    refreshPush();
    watchPendingMembers();
    watchPendingProposals();
    watchMemberNames();
    fotky.watchNewAlbums();
    startBadges();
    askPushOnInstall();
    watchPushAsk();   // správce požádal o zapnutí oznámení
    // Aktuálnost vlastního check-inu: kdo je dál než 1 km od místa, už tam není.
    kde.checkMyCheckin();
    // Nabídka vlastního check-inu na známém místě, pak čerstvé check-iny ostatních (≤ 2 h).
    const onOpen = async () => { await kde.maybeOfferCheckin(); kde.maybeShowFresh(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { kde.checkMyCheckin(); setTimeout(onOpen, 1200); } });
    setTimeout(onOpen, 2500);
    setTimeout(() => import('./odznaky.js').then((m) => m.checkNewBadges()).catch(() => {}), 9000);   // nové odznaky (1× denně)
    consumePendingNav((h) => { if (location.hash !== h) location.hash = h; });
  }

  const path = (location.hash || '').replace(/^#/, '') || '/akce';
  for (const [re, fn] of ROUTES) {
    const m = path.match(re);
    if (m) {
      if (!force && lastKey === 'r:' + path) return;
      return mount('r:' + path, () => fn(m), path);
    }
  }
  location.replace('#/akce');
}

window.addEventListener('hashchange', () => route(true));

// Ukazatel offline (aplikace jede z uložených dat) a fronta věcí, co čekají na signál: offline.js.
startOffline();

// Otevření aplikace (i návrat do ní) smaže všechny její notifikace z lišty — co je nového,
// uvidíš uvnitř. Jiných aplikací se to netýká.
function clearTrayNotifications() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready
    .then((reg) => (reg.getNotifications ? reg.getNotifications() : []))
    .then((list) => list.forEach((n) => n.close()))
    .catch(() => {});
}
clearTrayNotifications();
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearTrayNotifications(); });
onSession(() => route(false));
installPlus();
installSheetGestures();
showIntro();
initAuth();
route(true);

if ('serviceWorker' in navigator) {
  // Klepnutí na notifikaci, když je aplikace otevřená.
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.nav) location.hash = e.data.nav; });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  startUpdateCheck();   // výzva k aktualizaci, když je na serveru novější verze
}

// Noví schválení členové (kteří nebyli ve staré aplikaci) se přidají do seznamu party:
// chat, výzvy ve hrách, Kde jsi… Seznam se drží i v mezipaměti pro rychlý start.
const lname = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function addPartyNames(names) {
  let added = false;
  for (const n of names) {
    if (!n || PARTY_NAMES.some((p) => lname(p) === lname(n))) continue;
    PARTY_NAMES.push(n); added = true;
  }
  return added;
}
function watchMemberNames() {
  onSnapshot(query(collection(db, 'v2_members'), where('status', '==', 'approved')), (s) => {
    const names = s.docs.map((d) => String(d.data().name || '').trim()).filter(Boolean);
    try { localStorage.setItem('kk2MemberNames', JSON.stringify(names)); } catch (e) { /* nic */ }
    // Zobrazovaná jména (label) – mění se jen to, co je vidět; párování zůstává přes name.
    const labels = {};
    s.docs.forEach((d) => { const x = d.data(); const n = String(x.name || '').trim(), l = String(x.label || '').trim(); if (n && l && l !== n) labels[n] = l; });
    const changed = JSON.stringify(labels) !== JSON.stringify(MEMBER_LABELS);
    if (changed) {
      Object.keys(MEMBER_LABELS).forEach((k) => delete MEMBER_LABELS[k]);
      Object.assign(MEMBER_LABELS, labels);
      try { localStorage.setItem('kk2Labels', JSON.stringify(labels)); } catch (e) { /* nic */ }
    }
    const added = addPartyNames(names);
    // Překreslit, jen když to nikoho nevyruší (ne v otevřeném vlákně ani ve formuláři).
    const busy = /^#\/chat\/./.test(location.hash) || document.querySelector('.backdrop') || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName));
    if ((changed || added) && !busy) route(true);
  }, () => {});
}

// Správce: odznak s počtem čekajících žádostí na tlačítku + a u položky Můj profil a nastavení.
// Správce: počet čekajících návrhů akcí – odznak u položky „Návrhy akcí“ v menu + a na tlačítku +.
function watchPendingProposals() {
  if (!isAdmin()) return;
  onSnapshot(query(collection(db, 'v2_navrhy'), where('status', '==', 'new')), (s) => {
    const el = document.documentElement;
    if (s.size) { el.dataset.navrhy = String(s.size); el.style.setProperty('--navrhy-n', `"${s.size}"`); }
    else { delete el.dataset.navrhy; el.style.removeProperty('--navrhy-n'); }
  }, () => {});
}

function watchPendingMembers() {
  if (!isAdmin()) return;
  onSnapshot(query(collection(db, 'v2_members'), where('status', '==', 'pending')), (s) => {
    const n = s.size;
    const el = document.documentElement;
    if (n) { el.dataset.pending = '1'; el.style.setProperty('--pending-n', `"${n}"`); }
    else { delete el.dataset.pending; el.style.removeProperty('--pending-n'); }
  }, () => {});
}
