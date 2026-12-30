// Narozeniny party v aplikaci: karta nahoře v Akcích (dnes / do týdne), 🎂 v kalendáři
// a „Popřát“ → soukromý chat s předvyplněným přáním. Data: lide.js (kolekce people).
// (Ranní notifikaci a dialog s konfetami řeší server a celebrate.js.)
import { nameLabel } from './config.js';
import { people } from './lide.js';
import { myName } from './auth.js';
import { esc, cake, flower } from './util.js';
import { namedayFor } from './namedays.js';
import { avatar } from './ui.js';
import { dmThreadId } from './chat.js';
import { db, collection, doc, query, where, getDocs, setDoc, deleteDoc } from './firebase.js';
import { toast } from './ui.js';

const loose = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const shown = (p) => (p.app ? nameLabel(p.app) : '') || p.list || p.name;
const isMe = (p) => !!(p.app && loose(p.app) === loose(myName()));

export function bdaysOn(d) {
  return people().filter((p) => p.day === d.getDate() && p.month === d.getMonth() + 1);
}
// Svátek dnes: křestní jméno člověka odpovídá jménu v kalendáři (jen v den svátku, bez mě).
export function namedaysToday(d = new Date()) {
  const nd = namedayFor(d).split(/,|\/| a /).map(loose).filter(Boolean);
  if (!nd.length) return [];
  return people().filter((p) => p.name && nd.includes(loose(p.name)) && !isMe(p));
}
// Dnes (0) a v příštích `days` dnech, bez mě.
export function upcomingBdays(days = 7, from = new Date()) {
  const out = [];
  for (let i = 0; i <= days; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    bdaysOn(d).filter((p) => !isMe(p)).forEach((p) => out.push({ p, inDays: i, date: d }));
  }
  return out;
}

// ---------- Naplánovaná přání (bdWishes) ----------
// Přání napsané dopředu pošle server v den oslavy v 8:00 jako zprávu od tebe do soukromého chatu.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const wishId = (me, to, d) => `${me}__${to}__${ymd(d)}`.replace(/\//g, '-');
let myWishes = null;   // Map id → přání
function loadWishes() {
  if (myWishes) return Promise.resolve(myWishes);
  return getDocs(query(collection(db, 'bdWishes'), where('from', '==', myName())))
    .then((x) => { myWishes = new Map(x.docs.map((d) => [d.id, d.data()])); return myWishes; })
    .catch(() => { myWishes = new Map(); return myWishes; });
}
function wishSheet(p, date, onDone) {
  const me = myName(), to = p.app, id = wishId(me, to, date);
  const cur = myWishes && myWishes.get(id);
  const when = Math.round((date - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 864e5);
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet wishsheet" role="dialog" aria-modal="true" aria-label="Přání k narozeninám"><div class="grab"></div>
    <h3>${cake(24)} Popřej ${esc(p.nick || shown(p))}</h3>
    <p class="sub">Přijde ${when === 1 ? 'zítra' : `${date.getDate()}. ${date.getMonth() + 1}.`} v 8:00 jako soukromá zpráva od tebe. Do té doby ho vidíš jen ty.</p>
    <textarea class="input" rows="4" maxlength="1000" data-wtext>${esc(cur ? cur.text : 'Všechno nejlepší k narozeninám! 🎂🥳')}</textarea>
    <div class="two" style="margin-top:12px">${cur ? '<button class="btn" data-wdel>Zrušit přání</button>' : '<button class="btn" data-wx>Zavřít</button>'}<button class="btn primary" data-wok>${cur ? 'Uložit změny' : 'Naplánovat'}</button></div></div>`;
  const close = () => bd.remove();
  bd.addEventListener('click', async (e) => {
    if (e.target === bd || e.target.closest('[data-wx]')) return close();
    if (e.target.closest('[data-wdel]')) {
      try { await deleteDoc(doc(db, 'bdWishes', id)); myWishes.delete(id); toast('Přání zrušeno.'); close(); onDone(); } catch (x) { toast('Nepovedlo se.'); }
      return;
    }
    if (e.target.closest('[data-wok]')) {
      const text = bd.querySelector('[data-wtext]').value.trim();
      if (!text) { toast('Napiš přání.'); return; }
      const w = { from: me, to, text, date: ymd(date), thread: dmThreadId(me, to), sent: false, at: new Date().toISOString() };
      try { await setDoc(doc(db, 'bdWishes', id), w); myWishes.set(id, w); toast(`Přání přijde ${when === 1 ? 'zítra' : `${date.getDate()}. ${date.getMonth() + 1}.`} v 8:00 🎂`); close(); onDone(); }
      catch (x) { console.error(x); toast('Přání se nepodařilo uložit.'); }
    }
  });
  document.body.appendChild(bd);
  setTimeout(() => bd.querySelector('[data-wtext]').focus(), 60);
}

// Kdo už je dnes popřán – pamatuje se v telefonu, aby karta po překreslení neproblikla.
const wkey = (to) => `bdWished:${ymd(new Date())}:${to}`;
const wishedCached = (to) => { try { return !!localStorage.getItem(wkey(to)); } catch (e) { return false; } };
const setWished = (to) => { try { localStorage.setItem(wkey(to), '1'); } catch (e) { /* nic */ } };
const slimRow = (p, nd) => `<div class="bdslim">${nd ? flower(16) : cake(16)} Dnes má ${nd ? 'svátek' : 'narozeniny'} <b>${esc(shown(p))}</b><span>✓ popřáno</span></div>`;

export function bdayCardHtml() {
  const list = upcomingBdays(3);   // narozeniny dnes a 3 dny dopředu
  const nds = namedaysToday().filter((p) => !list.some((x) => x.inDays === 0 && x.p === p));   // svátek jen dnes
  if (!list.length && !nds.length) return '';
  const today = list.filter((x) => x.inDays === 0), soon = list.filter((x) => x.inDays > 0);
  const za = (n) => (n === 1 ? 'zítra' : `za ${n} ${n < 5 ? 'dny' : 'dní'}`);
  const dkey = 'bdDismiss:' + ymd(new Date());
  try { if (localStorage.getItem(dkey)) return ''; } catch (e) { /* nic */ }
  const done = (p) => p.app && wishedCached(p.app);
  const todays = [...nds, ...today.map((x) => x.p)];
  const allDone = todays.length > 0 && todays.every(done);
  return `<div class="bdcard${today.length || nds.length ? ' today' : ''}${allDone ? ' slim' : ''}" data-bdcard>
    ${nds.map((p) => done(p) ? slimRow(p, true) : `<div class="bdrow" data-bdtoday="${esc(p.app || '')}" data-kind="nd">${avatar(p.app || shown(p), 40)}<span class="bdt"><b>${flower(18)} Dnes má svátek ${esc(shown(p))}</b><small>${shown(p) !== p.name ? esc(p.name) + ' · ' : ''}popřej ${esc(p.nick || shown(p))}</small></span>
      ${p.app ? `<button class="btn small primary" data-bdwish="${esc(p.app)}" data-kind="nd">Popřát ›</button>` : ''}</div>`).join('')}
    ${today.map((x) => done(x.p) ? slimRow(x.p, false) : `<div class="bdrow" data-bdtoday="${esc(x.p.app || '')}">${avatar(x.p.app || shown(x.p), 40)}<span class="bdt"><b>${cake(18)} Dnes má narozeniny ${esc(shown(x.p))}</b><small>popřej ${esc(x.p.nick || shown(x.p))}</small></span>
      ${x.p.app ? `<button class="btn small primary" data-bdwish="${esc(x.p.app)}">Popřát ›</button>` : ''}</div>`).join('')}
    ${soon.length ? `<div class="bdsoon">${soon.map((x) => x.p.app
      ? `<button class="bdplan" data-bdplan="${esc(x.p.app)}" data-bddate="${x.date.getTime()}">${esc(shown(x.p))} ${cake(15)} ${za(x.inDays)}<span class="bdw" data-bdw="${esc(wishId(myName(), x.p.app, x.date))}">· napsat přání ›</span></button>`
      : `<span>${esc(shown(x.p))} ${cake(15)} ${za(x.inDays)}</span>`).join('')}</div>` : ''}
  </div>`;
}

// Už jsem dnes popřál? Naplánované přání na dnešek nebo moje zpráva v soukromém chatu od půlnoci.
async function wishedToday(to) {
  const me = myName(), d = new Date();
  await loadWishes();
  if (myWishes.has(wishId(me, to, d))) return true;
  const mid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();
  try {
    const x = await getDocs(query(collection(db, 'chats', dmThreadId(me, to), 'messages'), where('at', '>=', mid)));
    return x.docs.some((m) => m.data().from === me);
  } catch (e) { return false; }
}
// Odsunutí karty do strany (jako notifikace) → ten den se už neukáže.
// Odswipování karty do strany; key = klíč v localStorage, který kartu na dnešek schová.
export function swipeAway(card, key = 'bdDismiss:' + ymd(new Date())) {
  let x0 = null, y0 = 0, dx = 0, horiz = null;
  card.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = null; card.style.transition = 'none'; }, { passive: true });
  card.addEventListener('touchmove', (e) => {
    if (x0 == null) return;
    const ddx = e.touches[0].clientX - x0, ddy = e.touches[0].clientY - y0;
    if (horiz == null && (Math.abs(ddx) > 8 || Math.abs(ddy) > 8)) horiz = Math.abs(ddx) > Math.abs(ddy);
    if (!horiz) return;
    e.stopPropagation();
    dx = ddx;
    card.style.transform = `translateX(${dx}px)`;
    card.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 300));
  }, { passive: true });
  card.addEventListener('touchend', () => {
    if (x0 == null) return;
    x0 = null;
    card.style.transition = 'transform .25s ease, opacity .25s ease, height .25s ease, margin .25s ease';
    if (horiz && Math.abs(dx) > 90) {
      card.style.transform = `translateX(${dx > 0 ? 120 : -120}%)`; card.style.opacity = '0';
      try { localStorage.setItem(key, '1'); } catch (e) { /* nic */ }
      setTimeout(() => { card.style.height = card.offsetHeight + 'px'; requestAnimationFrame(() => { card.style.height = '0px'; card.style.marginBottom = '0px'; card.style.padding = '0'; card.style.border = '0'; }); setTimeout(() => card.remove(), 260); }, 200);
    } else { card.style.transform = ''; card.style.opacity = ''; }
  });
}

// Klepnutí na „Popřát“: soukromý chat s předvyplněným přáním.
// Klepnutí na nadcházející narozeniny: napsat přání dopředu (přijde v den oslavy v 8:00).
export function bindBdayCard(box) {
  const card = box.querySelector('[data-bdcard]');
  if (card) {
    swipeAway(card);
    // už popřáno → z velkého řádku úzký proužek
    card.querySelectorAll('[data-bdtoday]').forEach((row) => {
      const to = row.dataset.bdtoday;
      if (!to) return;
      wishedToday(to).then((ok) => {
        if (!ok || !row.isConnected) return;
        setWished(to);
        const p = people().find((x) => x.app === to), nd = row.dataset.kind === 'nd';
        row.outerHTML = slimRow(p || { app: to }, nd);
        if (!card.querySelector('.bdrow')) card.classList.add('slim');
      });
    });
  }
  const marks = () => box.querySelectorAll('[data-bdw]').forEach((el) => { const has = myWishes && myWishes.has(el.dataset.bdw); el.textContent = has ? '· ✓ přání naplánováno' : '· napsat přání ›'; el.classList.toggle('on', !!has); });
  if (box.querySelector('[data-bdw]')) loadWishes().then(marks);
  box.querySelectorAll('[data-bdplan]').forEach((b) => {
    b.onclick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      await loadWishes();
      const p = people().find((x) => x.app === b.dataset.bdplan);
      if (p) wishSheet(p, new Date(+b.dataset.bddate), marks);
    };
  });
  box.querySelectorAll('[data-bdwish]').forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = dmThreadId(myName(), b.dataset.bdwish);
      const text = b.dataset.kind === 'nd' ? 'Všechno nejlepší k svátku! 💐🥳' : 'Všechno nejlepší k narozeninám! 🎂🥳';
      try { sessionStorage.setItem('chatPrefill', JSON.stringify({ id, text })); } catch (x) { /* nic */ }
      location.hash = '#/chat/' + encodeURIComponent(id);
    };
  });
}
