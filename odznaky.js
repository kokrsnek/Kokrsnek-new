// Odznaky: počítají se samy z účasti na akcích a z check-inů. V profilu mřížka
// (získané nahoře, nezískané šedě s postupem), nový odznak jednou denně po otevření
// aplikace vyskočí s konfetami (první spuštění se jen potichu uloží — žádná lavina).
import { db, collection, query, where, getDocs } from './firebase.js';
import { esc, looseName } from './util.js';
import { events, watchEvents } from './store.js';
import { myName } from './auth.js';
import { loadShared } from './profil.js';
import { seriesKey } from './history.js';
import { placeCoords } from './util.js';
import { showQueue } from './celebrate.js';

const same = (a, b) => looseName(a) === looseName(b);
const dist = (a, b) => { const R = 6371000, t = (x) => x * Math.PI / 180; const h = Math.sin(t(b.lat - a.lat) / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(t(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const BOUDA = placeCoords('Bouda');
const hourOf = (c) => { const d = new Date(c.at); return isNaN(d) ? -1 : d.getHours(); };

// [id, emoji, název, popis, cíl, (data) => hodnota]
export const BADGES = [
  ['parťák', '🎉', 'Parťák', '10 akcí', 10, (d) => d.att.length],
  ['stalice', '🏅', 'Stálice', '50 akcí', 50, (d) => d.att.length],
  ['rok', '📆', 'Celý rok s partou', '12 akcí v jednom roce', 12, (d) => Math.max(0, ...Object.values(d.att.reduce((m, e) => { const y = e.start.getFullYear(); m[y] = (m[y] || 0) + 1; return m; }, {})))],
  ['verny', '🔗', 'Věrný', '6 akcí v řadě', 6, (d) => d.streak],
  ['mikulas', '🎅', 'Mikulášský veterán', '5× Mikuláš', 5, (d) => d.att.filter((e) => seriesKey(e).includes('mikulas')).length],
  ['ohen', '🔥', 'Strážce ohně', '5× Výroční oheň', 5, (d) => d.att.filter((e) => seriesKey(e).includes('vyrocni')).length],
  ['vodnik', '🛶', 'Vodník', '3 vodácké akce', 3, (d) => d.att.filter((e) => /splut|sjizd|vod|kano|lod/.test(looseName(e.title))).length],
  ['checkin', '📍', 'Check-in mistr', '50 check-inů', 50, (d) => d.cis.length],
  ['pruzkumnik', '🧭', 'Průzkumník', '15 různých míst', 15, (d) => new Set(d.cis.map((c) => looseName(String(c.place || '').split(',')[0]))).size],
  ['boudar', '🏠', 'Boudař', '20× na Boudě', 20, (d) => d.cis.filter((c) => (c.lat != null && BOUDA ? dist({ lat: +c.lat, lng: +c.lng }, BOUDA) <= 500 : /boud/.test(looseName(c.place)))).length],
  ['nocni', '🦉', 'Noční pták', 'check-in po půlnoci', 1, (d) => d.cis.filter((c) => { const h = hourOf(c); return h >= 0 && h < 4; }).length],
  ['ranni', '🌅', 'Ranní ptáče', 'check-in před šestou', 1, (d) => d.cis.filter((c) => { const h = hourOf(c); return h >= 4 && h < 6; }).length],
  ['snek', '🐌', 'Šnečí tempo', '5× šnečím tempem', 5, (d) => d.cis.filter((c) => c.transport === 'snek').length],
  ['kolo', '🚲', 'Cyklista', '10× na kole', 10, (d) => d.cis.filter((c) => c.transport === 'kolo').length]
];

const evReady = () => new Promise((res) => { if (events.loaded) return res(); const u = watchEvents((e) => { if (e.loaded) { setTimeout(() => u(), 0); res(); } }); });

// Data jednoho člověka: proběhlé akce, kde byl (Jdu / Zúčastnil se), a jeho check-iny.
async function dataFor(name) {
  const [sh, cis] = await Promise.all([
    loadShared(),
    getDocs(query(collection(db, 'placeCheckins'), where('user', '==', name))).then((s) => s.docs.map((d) => d.data())).catch(() => []),
    evReady()
  ]);
  const now = new Date();
  const byId = new Map(events.list.map((e) => [e.id, e]));
  const ids = new Set(sh.attendees.filter((d) => d.path[0] === 'events' && same(d.user || d.name || d.id, name)).map((d) => d.path[1]));
  const past = events.list.filter((e) => !e.isTest && e.end < now).sort((a, b) => a.start - b.start);
  const att = past.filter((e) => ids.has(e.id));
  let streak = 0, run = 0;
  past.forEach((e) => { if (ids.has(e.id)) { run++; streak = Math.max(streak, run); } else run = 0; });
  void byId;
  return { att, cis, streak };
}

export async function badgesFor(name) {
  const d = await dataFor(name);
  return BADGES.map(([id, e, t, desc, goal, fn]) => { const v = fn(d) || 0; return { id, e, t, desc, goal, v: Math.min(v, goal), done: v >= goal }; });
}

export function badgesHtml(list, open = false) {
  const got = list.filter((b) => b.done), rest = list.filter((b) => !b.done);
  return `<button class="odzsum" data-odzt aria-expanded="${open}">
      <span class="odzs-e">${got.length ? got.map((b) => b.e).join('') : '🏅'}</span>
      <span class="odzs-t">${got.length ? `${got.length} z ${list.length} odznaků` : 'Zatím žádný odznak'}</span><span class="odzs-go">${open ? '▴' : '▾'}</span></button>
    <div class="odzgrid" ${open ? '' : 'hidden'}>${[...got, ...rest].map((b) => `<div class="odz${b.done ? '' : ' off'}" title="${esc(b.desc)}">
      <span class="e">${b.e}</span><span class="t"><b>${esc(b.t)}</b><small>${b.done ? esc(b.desc) : `${b.v}/${b.goal} · ${esc(b.desc)}`}</small></span>
      ${b.done ? '' : `<i class="bar"><i style="width:${Math.round((b.v / b.goal) * 100)}%"></i></i>`}</div>`).join('')}</div>`;
}

// Profil: vyplní [data-odz].
export function fillBadges(box, name) {
  if (!box) return;
  const open = /\/odznaky$/.test(location.hash);   // z Nastavení rovnou rozbalené
  badgesFor(name).then((l) => {
    if (!box.isConnected) return;
    box.innerHTML = badgesHtml(l, open);
    box.querySelector('[data-odzt]').onclick = (e) => {
      const g = box.querySelector('.odzgrid'), b = e.currentTarget;
      g.hidden = !g.hidden; b.setAttribute('aria-expanded', String(!g.hidden)); b.querySelector('.odzs-go').textContent = g.hidden ? '▾' : '▴';
    };
  }).catch(() => { box.innerHTML = ''; });
}

// Jednou denně po otevření: nové odznaky → dialog s konfetami.
const KEY = 'kokrsnekBadges', DAYKEY = 'kokrsnekBadgesDay';
export async function checkNewBadges(force = false) {
  const me = myName();
  if (!me) return;
  const day = new Date().toDateString();
  try { if (!force && localStorage.getItem(DAYKEY) === day) return; localStorage.setItem(DAYKEY, day); } catch (e) { /* nic */ }
  const list = await badgesFor(me).catch(() => null);
  if (!list) return;
  const done = list.filter((b) => b.done).map((b) => b.id);
  let known = null;
  try { known = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { known = null; }
  try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* nic */ }
  if (!known) return;   // první spuštění: jen uložit
  const fresh = list.filter((b) => b.done && !known.includes(b.id));
  if (fresh.length) showBadgeDialog(fresh);
}
export function showBadgeDialog(list) {
  showQueue(list.map((b) => ({ title: `${b.e} Nový odznak: ${b.t}`, text: `${b.desc} – gratulujeme! Najdeš ho ve svém profilu.` })));
}
