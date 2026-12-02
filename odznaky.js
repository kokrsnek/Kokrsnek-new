// Odznaky: počítají se samy z účasti na akcích a z check-inů. V profilu mřížka
// (získané nahoře, nezískané šedě s postupem), nový odznak jednou denně po otevření
// aplikace vyskočí s konfetami (první spuštění se jen potichu uloží — žádná lavina).
import { nameLabel } from './config.js';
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

// [id, emoji, název, popis, cíl, (data) => seznam započítaných akcí / check-inů]
// Hodnota odznaku = délka seznamu; po klepnutí na odznak se seznam ukáže (kde, kdy, co).
const ciAt = (re) => (d) => d.cis.filter(re);
const bestYear = (d) => { const m = {}; d.att.forEach((e) => { (m[e.start.getFullYear()] = m[e.start.getFullYear()] || []).push(e); }); return Object.values(m).sort((a, b) => b.length - a.length)[0] || []; };
const firstPerPlace = (d) => { const seen = new Set(); return [...d.cis].sort((a, b) => ((a.at || '') > (b.at || '') ? 1 : -1)).filter((c) => { const k = looseName(String(c.place || '').split(',')[0]); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
export const BADGES = [
  ['parťák', '🎉', 'Parťák', '10 akcí', 10, (d) => d.att],
  ['stalice', '🏅', 'Stálice', '50 akcí', 50, (d) => d.att],
  ['rok', '📆', 'Celý rok s partou', '12 akcí v jednom roce', 12, bestYear],
  ['verny', '🔗', 'Věrný', '6 akcí v řadě', 6, (d) => d.streak],
  ['mikulas', '🎅', 'Mikulášský veterán', '5× Mikuláš', 5, (d) => d.att.filter((e) => seriesKey(e).includes('mikulas'))],
  ['ohen', '🔥', 'Strážce ohně', '5× Výroční oheň', 5, (d) => d.att.filter((e) => seriesKey(e).includes('vyrocni'))],
  ['vodnik', '🛶', 'Vodník', '3 vodácké akce', 3, (d) => d.att.filter((e) => /splut|sjizd|vod|kano|lod/.test(looseName(e.title)))],
  ['checkin', '📍', 'Check-in mistr', '50 check-inů', 50, (d) => d.cis],
  ['pruzkumnik', '🧭', 'Průzkumník', '15 různých míst', 15, firstPerPlace],
  ['boudar', '🏠', 'Boudař', '20× na Boudě', 20, ciAt((c) => (c.lat != null && BOUDA ? dist({ lat: +c.lat, lng: +c.lng }, BOUDA) <= 500 : /boud/.test(looseName(c.place))))],
  ['nocni', '🦉', 'Noční pták', 'check-in po půlnoci', 1, ciAt((c) => { const h = hourOf(c); return h >= 0 && h < 4; })],
  ['ranni', '🌅', 'Ranní ptáče', 'check-in před šestou', 1, ciAt((c) => { const h = hourOf(c); return h >= 4 && h < 6; })],
  ['snek', '🐌', 'Šnečí tempo', '5× šnečím tempem', 5, ciAt((c) => c.transport === 'snek')],
  ['kolo', '🚲', 'Cyklista', '10× na kole', 10, ciAt((c) => c.transport === 'kolo')],
  ['starosta', '🪶', 'Náčelník', 'získej titul na našem místě', 1, (d) => d.reigns],
  ['diktator', '🗿', 'Diktátor', 'drž titul 90 dní', 1, (d) => d.reigns.filter((r) => reignLen(r) >= 90)],
  ['prevrat', '⚔️', 'Převrat', 'sesaď náčelníka', 1, (d) => d.coups]
];
const reignLen = (r) => Math.round(((r.to ? new Date(r.to) : new Date()) - new Date(r.from)) / 86400000);

const evReady = () => new Promise((res) => { if (events.loaded) return res(); const u = watchEvents((e) => { if (e.loaded) { setTimeout(() => u(), 0); res(); } }); });

// Data jednoho člověka: proběhlé akce, kde byl (Jdu / Zúčastnil se), a jeho check-iny.
async function dataFor(name) {
  const [sh, cis, , may] = await Promise.all([
    loadShared(),
    getDocs(query(collection(db, 'placeCheckins'), where('user', '==', name))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []),
    evReady(),
    getDocs(collection(db, 'mayors')).then((s) => s.docs.map((d) => ({ key: d.id, ...d.data() }))).catch(() => [])
  ]);
  // Vlády na známých místech (minulé z historie + současná) a převraty (kdy tenhle člověk někoho sesadil).
  const reigns = [], coups = [];
  (may || []).forEach((m) => {
    (m.history || []).forEach((h) => {
      if (same(h.name, name)) reigns.push({ mayor: true, key: m.key, title: m.title, from: h.from, to: h.to });
      if (h.by && same(h.by, name)) coups.push({ mayor: true, key: m.key, title: m.title, from: h.to, to: null, coupOf: h.name });
    });
    if (m.mayor && same(m.mayor, name) && m.since) reigns.push({ mayor: true, key: m.key, title: m.title, from: m.since, to: null });
  });
  const now = new Date();
  const byId = new Map(events.list.map((e) => [e.id, e]));
  const ids = new Set(sh.attendees.filter((d) => d.path[0] === 'events' && same(d.user || d.name || d.id, name)).map((d) => d.path[1]));
  const past = events.list.filter((e) => !e.isTest && e.end < now).sort((a, b) => a.start - b.start);
  const att = past.filter((e) => ids.has(e.id));
  let streak = [], run = [];   // nejdelší řada akcí za sebou
  past.forEach((e) => { if (ids.has(e.id)) { run.push(e); if (run.length > streak.length) streak = [...run]; } else run = []; });
  void byId;
  return { att, cis, streak, reigns, coups };
}

export async function badgesFor(name) {
  const d = await dataFor(name);
  return BADGES.map(([id, e, t, desc, goal, fn]) => { const items = fn(d) || []; const v = items.length; return { id, e, t, desc, goal, v: Math.min(v, goal), done: v >= goal, items }; });
}

export function badgesHtml(list, open = false) {
  const got = list.filter((b) => b.done), rest = list.filter((b) => !b.done);
  return `<button class="odzsum" data-odzt aria-expanded="${open}">
      <span class="odzs-e">${got.length ? got.map((b) => b.e).join('') : '🏅'}</span>
      <span class="odzs-t">${got.length ? `${got.length} z ${list.length} odznaků` : 'Zatím žádný odznak'}</span><span class="odzs-go">${open ? '▴' : '▾'}</span></button>
    <div class="odzgrid" ${open ? '' : 'hidden'}>${[...got, ...rest].map((b) => `<button class="odz${b.done ? '' : ' off'}" data-odzi="${esc(b.id)}" title="${esc(b.desc)}">
      <span class="e">${b.e}</span><span class="t"><b>${esc(b.t)}</b><small>${b.done ? esc(b.desc) : `${b.v}/${b.goal} · ${esc(b.desc)}`}</small></span>
      ${b.done ? '' : `<i class="bar"><i style="width:${Math.round((b.v / b.goal) * 100)}%"></i></i>`}</button>`).join('')}</div>`;
}

// Profil: vyplní [data-odz].
export function fillBadges(box, name) {
  if (!box) return;
  const open = /\/odznaky$/.test(location.hash);   // z Nastavení rovnou rozbalené
  badgesFor(name).then((l) => {
    if (!box.isConnected) return;
    box.innerHTML = badgesHtml(l, open);
    box.querySelector('.odzgrid').onclick = (e) => { const b = e.target.closest('[data-odzi]'); if (b) badgeSheet(l.find((x) => x.id === b.dataset.odzi)); };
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

// Detail odznaku: co se mu započítalo (akce / check-iny), od nejnovějších, s odkazem.
const fmtD = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
function badgeSheet(b) {
  if (!b) return;
  const rows = [...b.items].map((x) => x.mayor
    ? { when: new Date(x.from), html: `<span class="bi">🪶</span><span class="bt"><b>${esc(x.title || '')}</b><small>${x.coupOf ? `převrat – sesazen ${esc(nameLabel(x.coupOf))} · ${fmtD(new Date(x.from))}` : `${fmtD(new Date(x.from))} – ${x.to ? fmtD(new Date(x.to)) : 'dosud'} · ${reignLen(x)} dní`}</small></span>`, href: '#/kde/mista/' + encodeURIComponent(x.key) }
    : (x.start
    ? { when: x.start, html: `<span class="bi">📅</span><span class="bt"><b>${esc(x.title)}</b><small>${fmtD(x.start)}${x.place ? ' · ' + esc(x.place) : ''}</small></span>`, href: '#/akce/' + encodeURIComponent(x.id) }
    : { when: new Date(x.at), html: `<span class="bi">📍</span><span class="bt"><b>${esc(String(x.place || '?').split(',')[0])}</b><small>${fmtD(new Date(x.at))} ${new Date(x.at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}${x.eventTitle ? ' · ' + esc(x.eventTitle) : ''}</small></span>`, href: '#/kde/c/' + encodeURIComponent(x.id) }))
    .sort((a, c) => c.when - a.when);
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet odzsheet" role="dialog" aria-modal="true" aria-label="${esc(b.t)}"><div class="grab"></div>
    <div class="odzsh"><span class="e">${b.e}</span><div><h3>${esc(b.t)}</h3><p class="sub">${esc(b.desc)} · ${b.done ? 'získáno ✓' : `zatím ${b.v} z ${b.goal}`}</p></div></div>
    ${rows.length ? `<div class="odzlist">${rows.map((r) => `<a class="odzrow" href="${r.href}">${r.html}<span class="go">›</span></a>`).join('')}</div>` : '<p class="sub" style="text-align:center;padding:16px 0">Zatím se nic nezapočítalo.</p>'}
  </div>`;
  bd.addEventListener('click', (e) => { if (e.target === bd || e.target.closest('.odzrow')) bd.remove(); });
  document.body.appendChild(bd);
}

