// Co je nového: po aktualizaci na vyšší verzi jednou okno se všemi změnami
// od verze, kterou měl uživatel naposledy otevřenou (přeskočil-li víc verzí, ukáže všechny).
import { CHANGELOG, VERSION } from './version.js';
import { esc } from './util.js';

const KEY = 'kk2SeenVersion';
// Úplně nová instalace se pozná hned při načtení (dřív, než si ostatní části uloží svá data);
// značka vydrží i přes čekání na schválení správcem.
const FRESH = 'kk2FreshInstall';
try {
  if (!localStorage.getItem(KEY) && !localStorage.getItem('kokrsnek2Theme') && !localStorage.getItem('kk2People') && !localStorage.getItem('kokrsnek2CelebrateDate')) localStorage.setItem(FRESH, '1');
} catch (e) { /* nic */ }
const num = (v) => { const [a, b] = String(v).split('.').map((x) => parseInt(x, 10) || 0); return a * 1000 + b; };

export function checkWhatsNew() {
  let seen = null;
  try { seen = localStorage.getItem(KEY); } catch (e) { return; }
  if (!seen) {
    // První spuštění s touhle funkcí: kdo už aplikaci používal, uvidí aspoň novinky téhle verze;
    // úplně nová instalace nic neukazuje.
    let used = false;
    try { used = localStorage.getItem(FRESH) !== '1' && !!(localStorage.getItem('kokrsnek2Theme') || localStorage.getItem('kk2People') || localStorage.getItem('kokrsnek2CelebrateDate') || localStorage.getItem('kokrsnek2Seen')); } catch (e) { /* nic */ }
    seen = used && CHANGELOG[1] ? CHANGELOG[1].version : VERSION;
    // Úplně nový člen: místo novinek mu po úvodní animaci otevřeme příručku.
    if (!used) {
      try { localStorage.setItem(KEY, VERSION); localStorage.removeItem(FRESH); sessionStorage.setItem('kk2ManualFirst', '1'); } catch (e) { /* nic */ }
      setTimeout(() => { location.hash = '#/prirucka'; }, document.querySelector('.intro') ? 6400 : 600);
      return;
    }
  }
  try { localStorage.setItem(KEY, VERSION); } catch (e) { /* nic */ }
  const list = CHANGELOG.filter((v) => num(v.version) > num(seen) && num(v.version) <= num(VERSION));
  if (!list.length) return;
  setTimeout(() => showWhatsNew(list), document.querySelector('.intro') ? 6400 : 900);
}

// list = položky CHANGELOGu (nejnovější první)
export function showWhatsNew(list = CHANGELOG.slice(0, 3)) {
  if (!list.length) return;
  const many = list.length > 1;
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet wnsheet" role="dialog" aria-modal="true" aria-label="Co je nového"><div class="grab"></div>
    <div class="wnhead"><span class="wnico" aria-hidden="true">✨</span>
      <div><h3>Nová verze ${esc(VERSION)}</h3>
      <div class="sub">${many ? `Co přibylo od tvé minulé verze (${esc(list[list.length - 1].version)}–${esc(list[0].version)})` : 'Co je nového'}</div></div></div>
    <div class="wnlist">${list.map((v) => `${many ? `<div class="wnv">${esc(v.version)}${v.date ? ` <span>${esc(v.date)}</span>` : ''}</div>` : ''}
      <ul>${v.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}</div>
    <button class="btn block primary" data-ok style="margin-top:14px">Super, díky!</button></div>`;
  const close = () => bd.remove();
  bd.addEventListener('click', (e) => { if (e.target === bd || e.target.closest('[data-ok]')) close(); });
  document.body.appendChild(bd);
}
