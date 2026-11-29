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
