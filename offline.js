// Fronta bez signálu. Databáze v aplikaci (persistentLocalCache) si změny bez signálu
// podrží a odešle sama po připojení — tady je jen to, aby o tom člověk věděl:
// pruh „Bez signálu“ nahoře, počet čekajících věcí a po připojení „Odesláno“.
import { db, waitForPendingWrites } from './firebase.js';
import { toast } from './ui.js';

const KEY = 'kokrsnekPending';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
const write = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { /* nic */ } };
let bar = null;

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Zapsat čekající věc (check-in, zpráva…) — jen kvůli zobrazení v pruhu.
export function addPending(kind, label) {
  write([...read(), { kind, label: String(label || '').slice(0, 40), at: Date.now() }].slice(-30));
  paint();
}

function paint() {
  const off = isOffline();
  const list = read();
  if (!off) { bar?.remove(); bar = null; return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'offq';
    bar.setAttribute('role', 'status');
    document.body.appendChild(bar);
  }
  const ci = list.filter((x) => x.kind === 'checkin');
  bar.innerHTML = `<span class="offi" aria-hidden="true">📵</span><span>${list.length
    ? `Bez signálu – ${list.length === 1 ? (ci.length ? `check-in „${ci[0].label}“` : '1 věc') : list.length + ' věci'} čeká, odešle se samo`
    : 'Bez signálu – ukazuju uložená data, co uděláš, odešle se samo'}</span>`;
}

async function onOnline() {
  paint();
  const n = read().length;
  try { await waitForPendingWrites(db); } catch (e) { /* nic */ }
  if (n) { write([]); toast(`Signál je zpět – odesláno ${n === 1 ? '1 čekající věc' : n + ' čekajících věcí'} ✓`); }
}

export function startOffline() {
  addEventListener('offline', paint);
  addEventListener('online', onOnline);
  if (isOffline()) paint();
  else if (read().length) onOnline();
}
