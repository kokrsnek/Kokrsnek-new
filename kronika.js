// Kronika akce: u proběhlé akce nahoře v detailu krátké shrnutí — ročník, kdo tam byl,
// kolik se během akce napsalo v chatu party a nejlepší hlášky (nejvíc reakcí),
// odkaz na fotky. Spočítá se z dat, která už máme, nic se neukládá.
import { db, collection, query, where, getDocs } from './firebase.js';
import { esc, mono } from './util.js';
import { faces } from './ui.js';
import { cachedAttendance, loadAttendance, cachedAlbum, loadAlbum } from './store.js';
import { pastEditions, ordinalOf } from './history.js';

const reactN = (m) => Object.values(m.reactions || {}).reduce((s, l) => s + (l || []).length, 0);
const lidi = (n) => `${n} ${n === 1 ? 'člověk' : n >= 2 && n <= 4 ? 'lidé' : 'lidí'}`;
const cache = new Map();

async function chatDuring(ev) {
  if (cache.has(ev.id)) return cache.get(ev.id);
  const from = new Date(ev.start.getTime() - 2 * 3600e3).toISOString();
  const to = new Date(ev.end.getTime() + 6 * 3600e3).toISOString();
  const p = getDocs(query(collection(db, 'chats', 'parta-vsichni', 'messages'), where('at', '>=', from), where('at', '<=', to)))
    .then((s) => s.docs.map((d) => d.data())).catch(() => []);
  cache.set(ev.id, p);
  return p;
}

export async function fillKronika(box, ev) {
  if (!box) return;
  const [att, msgs, album] = await Promise.all([
    cachedAttendance(ev.id) || loadAttendance(ev).catch(() => null),
    chatDuring(ev),
    cachedAlbum(ev) !== undefined ? cachedAlbum(ev) : loadAlbum(ev).catch(() => '')
  ]);
  if (!box.isConnected) return;
  const going = ((att || cachedAttendance(ev.id) || {}).going) || [];
  const ord = ordinalOf(ev, pastEditions(ev));
  const texts = msgs.filter((m) => m.text && m.text.length >= 6 && m.text.length <= 140);
  const best = [...texts].sort((a, b) => reactN(b) - reactN(a) || (b.text.length - a.text.length)).slice(0, 2).filter((m) => reactN(m) > 0 || texts.length <= 6);
  const pics = msgs.filter((m) => m.image).length;
  if (!going.length && !msgs.length && !album) { box.innerHTML = ''; return; }
  const d = ev.start;
  box.innerHTML = `<div class="kron">
    <div class="kron-h"><span>${mono('book', 26)} Kronika</span><small>${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}${ord ? ` · ${ord}. ročník` : ''}</small></div>
    ${going.length ? `<div class="kron-r">${faces(going, 6)}<span>${going.length <= 3 ? esc(going.join(', ')) : `${esc(going.slice(0, 3).join(', '))} a ${going.length - 3} dalších`} · ${lidi(going.length)}</span></div>` : ''}
    ${msgs.length ? `<div class="kron-r"><span>${mono('chat', 20)} ${msgs.length} ${msgs.length === 1 ? 'zpráva' : msgs.length <= 4 ? 'zprávy' : 'zpráv'} v chatu party${pics ? ` · ${mono('photo', 20)} ${pics} ${pics === 1 ? 'fotka' : pics <= 4 ? 'fotky' : 'fotek'}` : ''}</span></div>` : ''}
    ${best.map((m) => `<div class="kron-q">„${esc(m.text)}“<cite>– ${esc(m.from || '')}${reactN(m) ? ` · ${reactN(m)}× reakce` : ''}</cite></div>`).join('')}
    ${album ? `<a class="kron-al" href="${esc(album)}" target="_blank" rel="noopener">${mono('photo', 22)} Fotky z akce ›</a>` : ''}
  </div>`;
}
