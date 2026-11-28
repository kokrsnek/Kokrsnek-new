// Narozeniny party v aplikaci: karta nahoře v Akcích (dnes / do týdne), 🎂 v kalendáři
// a „Popřát“ → soukromý chat s předvyplněným přáním. Data: people.js (PARTY_PEOPLE).
// (Ranní notifikaci a dialog s konfetami řeší server a celebrate.js.)
import { PARTY_PEOPLE } from './people.js';
import { myName } from './auth.js';
import { esc } from './util.js';
import { avatar } from './ui.js';
import { dmThreadId } from './chat.js';
import { db, collection, doc, query, where, getDocs, setDoc, deleteDoc } from './firebase.js';
import { toast } from './ui.js';

const loose = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const shown = (p) => p.app || p.name;
const isMe = (p) => !!(p.app && loose(p.app) === loose(myName()));

export function bdaysOn(d) {
  return PARTY_PEOPLE.filter((p) => p.day === d.getDate() && p.month === d.getMonth() + 1);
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
    <h3>🎂 Popřej ${esc(p.nick || shown(p))}</h3>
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

export function bdayCardHtml() {
  const list = upcomingBdays(7);
  if (!list.length) return '';
  const today = list.filter((x) => x.inDays === 0), soon = list.filter((x) => x.inDays > 0);
  const za = (n) => (n === 1 ? 'zítra' : `za ${n} ${n < 5 ? 'dny' : 'dní'}`);
  return `<div class="bdcard${today.length ? ' today' : ''}">
    ${today.map((x) => `<div class="bdrow">${avatar(shown(x.p), 40)}<span class="bdt"><b>🎂 Dnes má narozeniny ${esc(shown(x.p))}</b><small>popřej ${esc(x.p.nick || shown(x.p))}</small></span>
      ${x.p.app ? `<button class="btn small primary" data-bdwish="${esc(x.p.app)}">Popřát ›</button>` : ''}</div>`).join('')}
    ${soon.length ? `<div class="bdsoon">${soon.map((x) => x.p.app
      ? `<button class="bdplan" data-bdplan="${esc(x.p.app)}" data-bddate="${x.date.getTime()}">${esc(shown(x.p))} 🎂 ${za(x.inDays)}<span class="bdw" data-bdw="${esc(wishId(myName(), x.p.app, x.date))}">· napsat přání ›</span></button>`
      : `<span>${esc(shown(x.p))} 🎂 ${za(x.inDays)}</span>`).join('')}</div>` : ''}
  </div>`;
}

// Klepnutí na „Popřát“: soukromý chat s předvyplněným přáním.
// Klepnutí na nadcházející narozeniny: napsat přání dopředu (přijde v den oslavy v 8:00).
export function bindBdayCard(box) {
  const marks = () => box.querySelectorAll('[data-bdw]').forEach((el) => { const has = myWishes && myWishes.has(el.dataset.bdw); el.textContent = has ? '· ✓ přání naplánováno' : '· napsat přání ›'; el.classList.toggle('on', !!has); });
  if (box.querySelector('[data-bdw]')) loadWishes().then(marks);
  box.querySelectorAll('[data-bdplan]').forEach((b) => {
    b.onclick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      await loadWishes();
      const p = PARTY_PEOPLE.find((x) => x.app === b.dataset.bdplan);
      if (p) wishSheet(p, new Date(+b.dataset.bddate), marks);
    };
  });
  box.querySelectorAll('[data-bdwish]').forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = dmThreadId(myName(), b.dataset.bdwish);
      try { sessionStorage.setItem('chatPrefill', JSON.stringify({ id, text: 'Všechno nejlepší k narozeninám! 🎂🥳' })); } catch (x) { /* nic */ }
      location.hash = '#/chat/' + encodeURIComponent(id);
    };
  });
}
