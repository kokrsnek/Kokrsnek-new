// Náčelníci známých míst (v kódu „mayor“/starosta) (Bouda, Hastrman, Funibrouk, Sjíždění).
// Počítá je server (functions → recomputeMayors) do kolekce mayors/{key};
// tady se jen čtou a ukazují (mapa, Místa, profil, odznaky).
import { db, collection, onSnapshot } from './firebase.js';
import { looseName } from './util.js';

export const MAYOR_TITLES = { bouda: 'Pán Boudy', hastrman: 'Hastrmanův kmotr', funibrouk: 'Strážce Funibrouka', sjizdeni: 'Vládce Sjíždění' };
const KEY = 'kk2Mayors';
let data = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } })();
let started = false;

export function startMayors() {
  if (started) return;
  started = true;
  onSnapshot(collection(db, 'mayors'), (snap) => {
    const next = {};
    (snap.docs || []).forEach((d) => { next[d.id] = { key: d.id, ...d.data() }; });
    data = next;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* nic */ }
    window.dispatchEvent(new Event('mayorschange'));
  }, () => { /* offline: poslední známý stav */ });
}

export const mayorOf = (key) => data[key] || null;
export const allMayors = () => data;
// Aktuální tituly člověka, např. ['Pán Boudy']
export const titlesOf = (name) => Object.values(data).filter((m) => m.mayor && looseName(m.mayor) === looseName(name)).map((m) => m.title || MAYOR_TITLES[m.key]);
export const reignDays = (from, to) => Math.max(1, Math.round(((to ? new Date(to) : new Date()) - new Date(from)) / 86400000));
const dw = (n) => `${n} ${n === 1 ? 'den' : n < 5 ? 'dny' : 'dní'}`;
export const daysWord = dw;

// Blok do bubliny na mapě / do Míst.
export function mayorBlock(key, esc, full = false) {
  const m = data[key];
  const title = (m && m.title) || MAYOR_TITLES[key];
  if (!m || !m.mayor) return `<div class="mybox"><div class="my-h">🪶 ${esc(title)}</div><div class="my-s">Titul je volný – stačí sem pár dní zajít.</div></div>`;
  const rank = (m.ranking || []).slice(0, full ? 5 : 3);
  const hist = (m.history || []).slice().reverse().slice(0, full ? 4 : 0);
  return `<div class="mybox"><div class="my-h">🪶 ${esc(title)}: <b>${esc(m.mayor)}</b></div>
    <div class="my-s">vládne ${dw(reignDays(m.since))} · ${dw((m.counts || {})[m.mayor] || 0)} za posledních 60</div>
    ${rank.length > 1 ? `<div class="my-r">${rank.map((r, i) => `<span>${i + 1}. ${esc(r.name)} <small>${r.n}</small></span>`).join('')}</div>` : ''}
    ${hist.length ? `<div class="my-hist">${hist.map((h) => `<div>${esc(h.name)} · ${dw(reignDays(h.from, h.to))}${h.by ? ` <small>(převrat: ${esc(h.by)})</small>` : ''}</div>`).join('')}</div>` : ''}</div>`;
}

// Trofej náčelníka pro otevřenou kartu v Místech: dřevěný plátek s letokruhy přes spodní okraj fotky.
export function mayorTrophy(key, esc) {
  const m = data[key];
  const title = (m && m.title) || MAYOR_TITLES[key] || '';
  const name = m && m.mayor ? m.mayor : 'volno';
  const id = 'tr' + key;
  const arc = (i, r, sweep) => `<path id="${i}" d="M${70 - r} 70 a${r} ${r} 0 1 ${sweep} ${2 * r} 0" fill="none"/>`;
  const tp = (i, t, size, ls) => `<text font-weight="800" font-size="${size}" fill="#4a2c12" letter-spacing="${ls}"><textPath href="#${i}" startOffset="50%" text-anchor="middle">${esc(t)}</textPath></text>`;
  const rings = [20, 30, 40, 50].map((r) => `<circle cx="70" cy="70" r="${r}" fill="none" stroke="#b07a42" stroke-width="1" opacity=".55"/>`).join('');
  const fs = name.length > 9 ? 12 : 15;
  const svg = `<svg class="trsvg" viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="${esc(title)}: ${esc(name)}"><circle cx="70" cy="70" r="64" fill="#6b4320"/><circle cx="70" cy="70" r="57" fill="#e2b77c"/>${rings}
    <defs>${arc(id + 'a', 46, 1)}${arc(id + 'b', 47, 0)}</defs>${tp(id + 'a', title.toUpperCase(), title.length > 14 ? 9 : 11, title.length > 14 ? 1 : 2)}${tp(id + 'b', 'tak život chode', 8, 1)}
    <rect x="32" y="58" width="76" height="26" rx="6" fill="#4a2c12" opacity=".9"/><text x="70" y="76.5" font-weight="900" font-size="${fs}" text-anchor="middle" fill="#ffe9c7">🪶 ${esc(name)}</text></svg>`;
  if (!m || !m.mayor) return `<div class="trophy">${svg}<div class="trdesc"><b>${esc(title)}</b><span>Titul je volný – stačí sem pár dní zajít.</span></div></div>`;
  const rank = (m.ranking || []).slice(0, 5);
  const hist = (m.history || []).slice().reverse().slice(0, 4);
  return `<div class="trophy">${svg}<div class="trdesc"><b>${esc(title)}: ${esc(m.mayor)}</b>
    <span>vládne ${dw(reignDays(m.since))} · ${dw((m.counts || {})[m.mayor] || 0)} za posledních 60</span>
    ${rank.length > 1 ? `<em>${rank.map((r, i) => `${i + 1}. ${esc(r.name)} <small>${r.n}</small>`).join(' · ')}</em>` : ''}
    ${hist.length ? `<i>${hist.map((h) => `${esc(h.name)} ${dw(reignDays(h.from, h.to))}${h.by ? ` (převrat: ${esc(h.by)})` : ''}`).join(' · ')}</i>` : ''}</div></div>`;
}
