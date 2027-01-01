// Výzva k aktualizaci (jako ve Směnách DD): při spuštění, při návratu do aplikace a každých 30 minut
// se podívá na server, jestli tam není novější verze. Když je, ukáže nahoře proužek –
// klepnutí aplikaci znovu načte už v nové verzi.
import { VERSION } from './version.js';

const num = (v) => String(v).split('.').map(Number).reduce((a, x) => a * 1000 + (x || 0), 0);
let last = 0;

export async function checkUpdate(force = false) {
  if (location.protocol !== 'https:' || (!force && Date.now() - last < 60000)) return;
  last = Date.now();
  try {
    const t = await (await fetch('version.js', { cache: 'no-store' })).text();
    const v = (t.match(/version:\s*'([0-9.]+)'/) || [])[1];
    if (v && num(v) > num(VERSION)) showUpdate(v);
  } catch (e) { /* bez signálu nic */ }
}

export function showUpdate(v) {
  let b = document.getElementById('updbar');
  if (!b) {
    b = document.createElement('button');
    b.id = 'updbar'; b.type = 'button';
    b.onclick = doUpdate;
    document.body.appendChild(b);
  }
  b.innerHTML = `<b>Nová verze ${v}</b><span>Klepni pro aktualizaci</span>`;
}

async function doUpdate() {
  const b = document.getElementById('updbar');
  if (b) { b.innerHTML = '<b>Stahuji novou verzi…</b>'; b.disabled = true; }
  // Znovu načíst až PO stažení a zapnutí nové verze. Načítání během výměny
  // (nová verze se teprve stahuje a přebírá řízení) iPhone občas zasekne.
  try {
    const r = await navigator.serviceWorker?.getRegistration();
    if (r) {
      await r.update();
      const w = r.installing || r.waiting;
      if (w) await new Promise((res) => {
        const t = setTimeout(res, 10000);   // pojistka: nejpozději za 10 s
        const chk = () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); res(); } };
        w.addEventListener('statechange', chk);
        chk();
      });
    }
  } catch (e) { /* nic */ }
  location.reload();
}

export function startUpdateCheck() {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  window.addEventListener('pageshow', () => checkUpdate());
  setTimeout(() => checkUpdate(true), 3000);
  setInterval(() => checkUpdate(true), 30 * 60000);
}
