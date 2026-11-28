// Narozeniny party v aplikaci: karta nahoře v Akcích (dnes / do týdne), 🎂 v kalendáři
// a „Popřát“ → soukromý chat s předvyplněným přáním. Data: people.js (PARTY_PEOPLE).
// (Ranní notifikaci a dialog s konfetami řeší server a celebrate.js.)
import { PARTY_PEOPLE } from './people.js';
import { myName } from './auth.js';
import { esc } from './util.js';
import { avatar } from './ui.js';
import { dmThreadId } from './chat.js';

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
    bdaysOn(d).filter((p) => !isMe(p)).forEach((p) => out.push({ p, inDays: i }));
  }
  return out;
}

export function bdayCardHtml() {
  const list = upcomingBdays(7);
  if (!list.length) return '';
  const today = list.filter((x) => x.inDays === 0), soon = list.filter((x) => x.inDays > 0);
  const za = (n) => (n === 1 ? 'zítra' : `za ${n} ${n < 5 ? 'dny' : 'dní'}`);
  return `<div class="bdcard${today.length ? ' today' : ''}">
    ${today.map((x) => `<div class="bdrow">${avatar(shown(x.p), 40)}<span class="bdt"><b>🎂 Dnes má narozeniny ${esc(shown(x.p))}</b><small>popřej ${esc(x.p.nick || shown(x.p))}</small></span>
      ${x.p.app ? `<button class="btn small primary" data-bdwish="${esc(x.p.app)}">Popřát ›</button>` : ''}</div>`).join('')}
    ${soon.length ? `<div class="bdsoon">${soon.map((x) => `<span>${esc(shown(x.p))} 🎂 ${za(x.inDays)}</span>`).join('')}</div>` : ''}
  </div>`;
}

// Klepnutí na „Popřát“: soukromý chat s předvyplněným přáním.
export function bindBdayCard(box) {
  box.querySelectorAll('[data-bdwish]').forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = dmThreadId(myName(), b.dataset.bdwish);
      try { sessionStorage.setItem('chatPrefill', JSON.stringify({ id, text: 'Všechno nejlepší k narozeninám! 🎂🥳' })); } catch (x) { /* nic */ }
      location.hash = '#/chat/' + encodeURIComponent(id);
    };
  });
}
