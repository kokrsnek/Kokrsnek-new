// Náčelníci známých míst (v kódu „mayor“/starosta) (Bouda, Hastrman, Funibrouk, Sjíždění).
// Počítá je server (functions → recomputeMayors) do kolekce mayors/{key};
// tady se jen čtou a ukazují (mapa, Místa, profil, odznaky).
import { nameLabel } from './config.js';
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
  return `<div class="mybox"><div class="my-h">🪶 ${esc(title)}: <b>${esc(nameLabel(m.mayor))}</b></div>
    <div class="my-s">vládne ${dw(reignDays(m.since))} · ${dw((m.counts || {})[m.mayor] || 0)} za posledních 60</div>
    ${rank.length > 1 ? `<div class="my-r">${rank.map((r, i) => `<span>${i + 1}. ${esc(nameLabel(r.name))} <small>${r.n}</small></span>`).join('')}</div>` : ''}
    ${hist.length ? `<div class="my-hist">${hist.map((h) => `<div>${esc(nameLabel(h.name))} · ${dw(reignDays(h.from, h.to))}${h.by ? ` <small>(převrat: ${esc(nameLabel(h.by))})</small>` : ''}</div>`).join('')}</div>` : ''}</div>`;
}

// Vzhled trofeje každého našeho místa (tělo SVG 140×140, barvy textů a štítku, poloměry oblouků, motto dole).
const TROPHY = {
 "bouda": {
  "body": "<circle cx=\"70\" cy=\"70\" r=\"64\" fill=\"#6b4320\"/><circle cx=\"70\" cy=\"70\" r=\"57\" fill=\"#e2b77c\"/><circle cx=\"70\" cy=\"70\" r=\"20\" fill=\"none\" stroke=\"#b07a42\" stroke-width=\"1\" opacity=\".55\"/><circle cx=\"70\" cy=\"70\" r=\"30\" fill=\"none\" stroke=\"#b07a42\" stroke-width=\"1\" opacity=\".55\"/><circle cx=\"70\" cy=\"70\" r=\"40\" fill=\"none\" stroke=\"#b07a42\" stroke-width=\"1\" opacity=\".55\"/><circle cx=\"70\" cy=\"70\" r=\"50\" fill=\"none\" stroke=\"#b07a42\" stroke-width=\"1\" opacity=\".55\"/>",
  "t": "#4a2c12",
  "b": "#4a2c12",
  "plate": "#4a2c12",
  "ptxt": "#ffe9c7",
  "rt": 46,
  "rb": 47,
  "motto": "tak život chode"
 },
 "hastrman": {
  "body": "<circle cx=\"70\" cy=\"70\" r=\"64\" fill=\"#1d3d5c\"/><circle cx=\"70\" cy=\"70\" r=\"57\" fill=\"#5fa8d3\"/><path d=\"M38 96 h64 l-6 24 h-52z\" fill=\"#3b2a1a\"/><ellipse cx=\"70\" cy=\"96\" rx=\"32\" ry=\"6\" fill=\"#5a4026\"/><path d=\"M60 92 q-4-10 2-16 M80 92 q4-10-2-16\" stroke=\"#fff\" stroke-width=\"2\" fill=\"none\" opacity=\".7\"/><path d=\"M14 40 q7-5 14 0 t14 0 t14 0 t14 0 t14 0 t14 0 t14 0 t14 0\" stroke=\"#fff\" stroke-width=\"3\" fill=\"none\" opacity=\"0.35\" stroke-linecap=\"round\"/>",
  "t": "#fff",
  "b": "#fff",
  "plate": "#123047",
  "ptxt": "#dff3ff",
  "rt": 46,
  "rb": 47,
  "motto": "dušičky pod pokličkou"
 },
 "funibrouk": {
  "body": "<circle cx=\"70\" cy=\"70\" r=\"64\" fill=\"#1f1a14\"/><path d=\"M70 10 C108 14 124 54 116 92 C108 118 88 128 70 128 Z\" fill=\"#c0392b\"/><path d=\"M70 10 C32 14 16 54 24 92 C32 118 52 128 70 128 Z\" fill=\"#d84a3b\"/><path d=\"M70 10V128\" stroke=\"#1f1a14\" stroke-width=\"3\"/><circle cx=\"46\" cy=\"40\" r=\"6\" fill=\"#1f1a14\"/><circle cx=\"94\" cy=\"40\" r=\"6\" fill=\"#1f1a14\"/><circle cx=\"38\" cy=\"96\" r=\"6\" fill=\"#1f1a14\"/><circle cx=\"102\" cy=\"96\" r=\"6\" fill=\"#1f1a14\"/>",
  "t": "#fff",
  "b": "#fff",
  "plate": "#1f1a14",
  "ptxt": "#ffe9c7",
  "rt": 46,
  "rb": 47,
  "motto": "1978 · aljaška"
 },
 "sjizdeni": {
  "body": "<circle cx=\"70\" cy=\"70\" r=\"64\" fill=\"#fff\"/><path d=\"M70 70 L134.0 70.0 A64 64 0 0 1 115.3 115.3Z\" fill=\"#e8574a\"/><path d=\"M70 70 L70.0 134.0 A64 64 0 0 1 24.7 115.3Z\" fill=\"#e8574a\"/><path d=\"M70 70 L6.0 70.0 A64 64 0 0 1 24.7 24.7Z\" fill=\"#e8574a\"/><path d=\"M70 70 L70.0 6.0 A64 64 0 0 1 115.3 24.7Z\" fill=\"#e8574a\"/><circle cx=\"70\" cy=\"70\" r=\"44\" fill=\"#0b5c73\"/>",
  "t": "#0b3a48",
  "b": "#0b3a48",
  "plate": "#fff",
  "ptxt": "#0b3a48",
  "rt": 51,
  "rb": 52,
  "motto": "hlavně se necvaknout"
 }
};

// Trofej náčelníka pro otevřenou kartu v Místech (přes spodní okraj fotky).
export function mayorTrophy(key, esc) {
  const m = data[key];
  const title = (m && m.title) || MAYOR_TITLES[key] || '';
  const name = m && m.mayor ? m.mayor : 'volno';
  const id = 'tr' + key;
  const T = TROPHY[key] || TROPHY.bouda;
  const arc = (i, r, sweep) => `<path id="${i}" d="M${70 - r} 70 a${r} ${r} 0 1 ${sweep} ${2 * r} 0" fill="none"/>`;
  const tp = (i, t, size, ls, col) => `<text font-weight="800" font-size="${size}" fill="${col}" letter-spacing="${ls}"><textPath href="#${i}" startOffset="50%" text-anchor="middle">${esc(t)}</textPath></text>`;
  const fs = name.length > 9 ? 12 : 15;
  const svg = `<svg class="trsvg" viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="${esc(title)}: ${esc(nameLabel(name))}">${T.body}
    <defs>${arc(id + 'a', T.rt, 1)}${arc(id + 'b', T.rb, 0)}</defs>${tp(id + 'a', title.toUpperCase(), title.length > 14 ? 9 : 11, title.length > 14 ? 1.5 : 2, T.t)}${tp(id + 'b', T.motto, 8, 1, T.b)}
    <rect x="32" y="58" width="76" height="26" rx="6" fill="${T.plate}" opacity=".92"/><text x="70" y="76.5" font-weight="900" font-size="${fs}" text-anchor="middle" fill="${T.ptxt}">🪶 ${esc(nameLabel(name))}</text></svg>`;
  if (!m || !m.mayor) return `<div class="trophy">${svg}<div class="trdesc"><b>${esc(title)}</b><span>Titul je volný – stačí sem pár dní zajít.</span></div></div>`;
  const rank = (m.ranking || []).slice(0, 5);
  const hist = (m.history || []).slice().reverse().slice(0, 4);
  return `<div class="trophy">${svg}<div class="trdesc"><b>${esc(title)}: ${esc(nameLabel(m.mayor))}</b>
    <span>vládne ${dw(reignDays(m.since))} · ${dw((m.counts || {})[m.mayor] || 0)} za posledních 60</span>
    ${rank.length > 1 ? `<em>${rank.map((r, i) => `${i + 1}. ${esc(nameLabel(r.name))} <small>${r.n}</small>`).join(' · ')}</em>` : ''}
    ${hist.length ? `<i>${hist.map((h) => `${esc(nameLabel(h.name))} ${dw(reignDays(h.from, h.to))}${h.by ? ` (převrat: ${esc(nameLabel(h.by))})` : ''}`).join(' · ')}</i>` : ''}</div></div>`;
}
