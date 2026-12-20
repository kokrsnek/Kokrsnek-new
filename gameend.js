// Vzdát / Ukončit u her (piškvorky, lodě, pexeso, sudoku závod).
// Vzdát: kdykoli během hry, soupeř vyhrává (end: 'resign').
// Ukončit: jen když nejsi na tahu a soupeř 3 dny nehrál → vyhrává ten, kdo táhl naposledy (end: 'timeout');
// u sudoku: máš dořešeno a soupeř 3 dny ne → vyhráváš ty. (end: 'cancel' = starší ukončení bez výsledku.)
import { esc, icon } from './util.js';
import { choose } from './ui.js';
import { gx, nameLabel } from './config.js';

export const STALE_MS = 3 * 864e5;
const norm = (s) => String(s || '').normalize('NFC').trim();
const other = (g, me) => g.players.find((p) => norm(p) !== norm(me)) || '';

// Čí je tah: true = čeká se na soupeře (já už jsem odehrál / rozmístil / dořešil).
export function waitingForOpp(g, me) {
  if (!g || g.finished) return false;
  if (g.type === 'sd') { const st = g.st || {}; return !!(st[me] || {}).done && !(st[other(g, me)] || {}).done; }
  if (g.type === 'ld' && g.phase === 'place') { const f = g.fleets || {}; return !!f[me] && !f[other(g, me)]; }
  return norm(g.turn) !== norm(me);
}
// Od kdy soupeř nic neudělal (u sudoku od chvíle, kdy jsem dořešil).
const since = (g, me) => {
  const P = (t) => { const ms = Date.parse(t || ''); return isNaN(ms) ? 0 : ms; };
  if (g.type === 'sd') { const st = g.st || {}; return Math.max(P((st[me] || {}).at), P((st[other(g, me)] || {}).at)) || P(g.updatedAt); }
  return P(g.updatedAt);
};
export const idleMs = (g, me) => (waitingForOpp(g, me) ? Math.max(0, Date.now() - since(g, me)) : 0);
export const canEnd = (g, me) => idleMs(g, me) >= STALE_MS;

export function daysText(ms) {
  const d = Math.floor(ms / 864e5);
  if (d < 1) return 'méně než den';
  return d === 1 ? '1 den' : d < 5 ? `${d} dny` : `${d} dní`;
}
// Štítek do seznamu her: „⏳ 4 dny bez tahu“.
export const staleBadge = (g, me) => (canEnd(g, me) ? ` · ⏳ ${daysText(idleMs(g, me))} bez tahu` : '');

// Lišta pod hrou.
export function quitBar(g, me, { ai = false } = {}) {
  if (!g || g.finished) return '';
  const wait = !ai && waitingForOpp(g, me);
  let end = '';
  if (wait) {
    const idle = idleMs(g, me), ok = idle >= STALE_MS;
    const left = Math.max(0, STALE_MS - idle);
    end = `<button class="btn" data-gend ${ok ? '' : 'disabled'}>${icon('stopwatch', 20)} Ukončit</button>`;
    const note = ok ? `${esc(nameLabel(other(g, me)))} nehraje ${daysText(idle)}. Ukončením vyhráváš ty.`
      : `Ukončit půjde za ${daysText(left).replace('méně než den', 'necelý den')}, když ${esc(nameLabel(other(g, me)))} do té doby nezahraje.`;
    return `<div class="gquit"><div class="gquit-b"><button class="btn" data-gresign>${icon('flag', 20)} Vzdát</button>${end}</div><div class="gquit-n">${note}</div></div>`;
  }
  return `<div class="gquit"><div class="gquit-b"><button class="btn" data-gresign>${icon('flag', 20)} Vzdát</button></div></div>`;
}

// Text konce hry podle toho, jak skončila. null = běžný konec (výhra / remíza).
export function endText(g, me) {
  if (!g || !g.finished || !g.end) return null;
  const by = g.endBy || '', mine = norm(by) === norm(me);
  if (g.end === 'cancel') return mine ? `${gx(me, 'Ukončil', 'Ukončila')} jsi hru bez výsledku` : `${esc(nameLabel(by))} ${gx(by, 'ukončil', 'ukončila')} hru bez výsledku`;
  if (g.end === 'resign') return mine ? `${gx(me, 'Vzdal', 'Vzdala')} ses 🏳️` : `${esc(nameLabel(by))} se ${gx(by, 'vzdal', 'vzdala')} — ${gx(me, 'vyhrál', 'vyhrála')} jsi 🏆`;
  if (g.end === 'timeout') {
    const o = other(g, by), sd = g.type === 'sd';
    return mine ? `${gx(me, 'Vyhrál', 'Vyhrála')} jsi — ${esc(nameLabel(o))} ${sd ? gx(o, 'nedořešil', 'nedořešila') : gx(o, 'nehrál', 'nehrála')} 3 dny 🏆`
      : `${sd ? gx(me, 'Nedořešil', 'Nedořešila') : gx(me, 'Nehrál', 'Nehrála')} jsi 3 dny — ${gx(by, 'vyhrál', 'vyhrála')} ${esc(nameLabel(by))}`;
  }
  return null;
}
// Ukončené hry se do statistik nepočítají.
export const counts = (g) => g.end !== 'cancel';

// Potvrzení a změny dokumentu. Vrátí patch nebo null (zrušeno).
export async function askResign(g, me, ai = false) {
  const o = ai ? 'počítač' : nameLabel(other(g, me));
  const v = await choose({ title: 'Vzdát hru?', text: `Vyhraje ${o} a ve statistikách se ti započítá prohra.`, buttons: [{ label: 'Vzdát', value: true, kind: 'no' }, { label: 'Hrát dál', value: false }] });
  if (v !== true) return null;
  return { finished: true, winner: other(g, me), end: 'resign', endBy: me, winLine: null };
}
export async function askEnd(g, me) {
  if (!canEnd(g, me)) return null;
  const o = nameLabel(other(g, me));
  const sd = g.type === 'sd';
  const v = await choose({
    title: sd ? 'Ukončit závod?' : 'Ukončit hru?',
    text: sd ? `${o} nedořešil(a) ${daysText(idleMs(g, me))}. Vyhraješ ty, protože máš jediný čas.` : `${o} nehraje ${daysText(idleMs(g, me))}. Táhl(a) jsi naposledy, takže vyhráváš ty a započítá se ti výhra.`,
    buttons: [{ label: 'Ukončit', value: true, kind: 'no' }, { label: 'Ještě počkat', value: false }]
  });
  if (v !== true) return null;
  return { finished: true, winner: me, end: 'timeout', endBy: me, winLine: null };
}
