// KoKrŠNeK roku: od 20. 12. do konce ledna karta nahoře v Akcích, po klepnutí karty
// přes celou obrazovku k listování (jako „Wrapped“) — statistiky roku z akcí, účasti,
// check-inů, lajků a chatu. Nic se neukládá, počítá se při otevření.
import { nameLabel } from './config.js';
import { db, collection, query, where, getDocs, getCountFromServer } from './firebase.js';
import { esc, looseName, MONTHS_NOM } from './util.js';
import { avatar } from './ui.js';
import { events } from './store.js';
import { myName } from './auth.js';
import { loadShared } from './profil.js';
import { swipeAway } from './birthdays.js';

const same = (a, b) => looseName(a) === looseName(b);

// Který rok se právě „slaví“ (20. 12. – 31. 1.), jinak null.
export function wrapYear(now = new Date()) {
  if (now.getMonth() === 11 && now.getDate() >= 20) return now.getFullYear();
  if (now.getMonth() === 0) return now.getFullYear() - 1;
  return null;
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hideKey = () => 'wrapHide:' + ymd(new Date());   // odswipnuto → zase až zítra
const DISMISS = 'kokrsnekWrapSeen';
export function wrapCardHtml() {
  const y = wrapYear();
  if (!y) return '';
  let seen = '';
  try { if (localStorage.getItem(hideKey())) return ''; seen = localStorage.getItem(DISMISS) || ''; } catch (e) { /* nic */ }
  // Vzhled karty narozenin (bdcard today) → ve všech 13 stylech zobrazení stejně jako ona.
  return `<div class="bdcard today wrapcard${seen === String(y) ? ' seen' : ''}" data-wrapcard><button class="wr-in" data-wrap="${y}"><span class="wr-e" aria-hidden="true">🎁</span>
    <span class="bdt"><b>KoKrŠNeK ${y}</b><small>${seen === String(y) ? 'Projdi si znovu, jaký byl rok' : 'Podívej se, jaký byl rok s partou'}</small></span><span class="wr-go" aria-hidden="true">›</span></button></div>`;
}
export function bindWrapCard(box) {
  const b = box.querySelector('[data-wrap]');
  if (b) b.onclick = () => openWrapped(+b.dataset.wrap);
  const c = box.querySelector('[data-wrapcard]');
  if (c) swipeAway(c, hideKey());
}

async function stats(year) {
  const me = myName();
  const from = new Date(year, 0, 1), to = new Date(year + 1, 0, 1);
  const iso0 = from.toISOString(), iso1 = to.toISOString();
  const evs = events.list.filter((e) => !e.isTest && e.start >= from && e.start < to && e.end < new Date());
  const ids = new Set(evs.map((e) => e.id));
  const [sh, cis, chatN] = await Promise.all([
    loadShared(),
    getDocs(query(collection(db, 'placeCheckins'), where('at', '>=', iso0), where('at', '<', iso1))).then((s) => s.docs.map((d) => d.data())).catch(() => []),
    getCountFromServer(query(collection(db, 'chats', 'parta-vsichni', 'messages'), where('at', '>=', iso0), where('at', '<', iso1))).then((r) => r.data().count).catch(() => 0)
  ]);
  const inYear = (d) => d.path[0] === 'events' && ids.has(d.path[1]);
  const count = (list, key) => list.reduce((m, x) => { const k = key(x); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
  const top = (m, n = 3) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
  const byMonth = count(evs, (e) => e.start.getMonth() + 1);
  const bm = top(byMonth, 1)[0];
  const att = count(sh.attendees.filter(inYear), (d) => d.user || d.name || d.id);
  const myAtt = Object.entries(att).filter(([n]) => same(n, me)).reduce((s, [, v]) => s + v, 0);
  const likes = count(sh.likes.filter(inYear), (d) => d.path[1]);
  const bestEv = top(likes, 1)[0];
  const places = count(cis, (c) => String(c.place || '').split(',')[0].trim());
  const ciWho = count(cis, (c) => c.user);
  const myCi = cis.filter((c) => same(c.user, me)).length;
  const coms = sh.comments.filter(inYear).length;
  return {
    year, evN: evs.length, month: bm ? [MONTHS_NOM[bm[0] - 1], bm[1]] : null,
    attTop: top(att), myAtt, ciN: cis.length, placeTop: top(places, 1)[0] || null, ciTop: top(ciWho, 1)[0] || null, myCi,
    bestEv: bestEv ? [(events.list.find((e) => e.id === bestEv[0]) || {}).title || 'akce', bestEv[1]] : null,
    chatN, coms
  };
}

const n = (x, one, few, many) => `${x} ${x === 1 ? one : x >= 2 && x <= 4 ? few : many}`;
function slides(s) {
  const medal = ['🥇', '🥈', '🥉'];
  return [
    ['#0B5C73', 'KoKrŠNeK ' + s.year, `<div class="big">${s.evN}</div><p>${s.evN === 1 ? 'akce' : s.evN <= 4 ? 'akce' : 'akcí'} za rok${s.month ? `<br>nejvíc v měsíci ${esc(s.month[0].toLowerCase())} (${s.month[1]})` : ''}</p>`, 'listuj ›'],
    ['#B4532A', 'Nejvěrnější', `<div class="big">🏆</div>${s.attTop.length ? s.attTop.map(([who, c], i) => `<p class="ldr">${medal[i]} ${avatar(who, 26)} <b>${esc(nameLabel(who))}</b> – ${n(c, 'akce', 'akce', 'akcí')}</p>`).join('') : '<p>letos bez zapsané účasti</p>'}`, `Ty: ${n(s.myAtt, 'akce', 'akce', 'akcí')}`],
    ['#2F7A56', 'Kde jsme byli', `<div class="big">${s.ciN}</div><p>${s.ciN === 1 ? 'check-in' : s.ciN <= 4 ? 'check-iny' : 'check-inů'}${s.placeTop ? `<br>nejčastěji ${esc(s.placeTop[0])} (${s.placeTop[1]}×)` : ''}${s.ciTop ? `<br>nejvíc jich má ${esc(s.ciTop[0])} (${s.ciTop[1]})` : ''}</p>`, `Ty: ${n(s.myCi, 'check-in', 'check-iny', 'check-inů')}`],
    ['#5B6CB8', 'Nejoblíbenější akce', s.bestEv ? `<div class="big">❤️</div><p><b>${esc(s.bestEv[0])}</b><br>${n(s.bestEv[1], 'lajk', 'lajky', 'lajků')}</p>` : '<div class="big">❤️</div><p>letos bez lajků</p>', ''],
    ['#7A5BB8', 'Povídání', `<div class="big">${s.chatN}</div><p>${s.chatN === 1 ? 'zpráva' : s.chatN <= 4 ? 'zprávy' : 'zpráv'} v Celé partě<br>${n(s.coms, 'komentář', 'komentáře', 'komentářů')} u akcí</p>`, ''],
    ['#2A2620', 'Díky za rok 🥂', `<div class="big">🐌</div><p>tak život chode<br>uvidíme se v roce ${s.year + 1}</p>`, '']
  ];
}

export async function openWrapped(year = wrapYear() || new Date().getFullYear()) {
  if (document.querySelector('.wrapfs')) return;
  try { localStorage.setItem(DISMISS, String(year)); } catch (e) { /* nic */ }
  const fs = document.createElement('div');
  fs.className = 'wrapfs';
  fs.innerHTML = `<button class="ibtn wr-x" data-x aria-label="Zavřít">✕</button><div class="wr-track"><div class="wr-sl" style="background:#0B5C73"><div class="spin"></div></div></div><div class="wr-dots"></div>`;
  document.body.appendChild(fs);
  let closed = false;
  const close = (fromPop) => { if (closed) return; closed = true; removeEventListener('popstate', onPop); fs.classList.add('out'); setTimeout(() => fs.remove(), 220); if (!fromPop) history.back(); };
  const onPop = () => close(true);
  history.pushState({ wrap: 1 }, '');
  addEventListener('popstate', onPop);
  fs.querySelector('[data-x]').onclick = () => close(false);
  const s = await stats(year).catch((e) => { console.error(e); return null; });
  if (closed) return;
  if (!s) { fs.querySelector('.wr-track').innerHTML = '<div class="wr-sl" style="background:#0B5C73"><p>Statistiku se nepodařilo načíst.</p></div>'; return; }
  const sl = slides(s);
  const track = fs.querySelector('.wr-track'), dots = fs.querySelector('.wr-dots');
  track.innerHTML = sl.map(([bg, h, body, foot]) => `<section class="wr-sl" style="background:${bg}"><small class="wr-h">${esc(h)}</small><div class="wr-b">${body}</div><small class="wr-f">${esc(foot)}</small></section>`).join('');
  dots.innerHTML = sl.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('');
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
  }, { passive: true });
  // klepnutí na pravou / levou polovinu = další / předchozí
  track.addEventListener('click', (e) => {
    const r = track.getBoundingClientRect();
    track.scrollBy({ left: (e.clientX - r.left > r.width / 3 ? 1 : -1) * track.clientWidth, behavior: 'smooth' });
  });
}
