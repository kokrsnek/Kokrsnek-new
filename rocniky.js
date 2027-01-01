// Přehrát roky: ročníky jedné akce jako polaroidy, které jeden po druhém
// „dopadnou“ na stůl (od nejstaršího). Na konci se rozloží do mřížky
// a klepnutím na polaroid se otevře album toho roku.
import { esc, icon } from './util.js';
import { coverArt } from './coverart.js';

const STEP = 2400;   // jak dlouho je každý ročník navrchu (ms)

// items: [{ ev, url }] v libovolném pořadí; getImg(item) → Promise<url|''>; onOpen(item) otevře album.
export function playYears(title, items, getImg, onOpen) {
  const list = [...items].sort((a, b) => a.ev.start - b.ev.start);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ov = document.createElement('div');
  ov.className = 'yrs';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', 'Přehrát roky – ' + title);
  ov.innerHTML = `<div class="yrs-top"><div class="yrs-t"><b>${esc(title)}</b><small data-sub>Připravuji fotky…</small></div>
      <button class="ibtn yrs-x" data-x aria-label="Zavřít">${icon('close', 22)}</button></div>
    <div class="yrs-table" data-table><div class="spin"></div></div>
    <div class="yrs-bot"><div class="yrs-dots" data-dots>${list.map(() => '<i></i>').join('')}</div>
      <button class="btn yrs-again" data-again hidden>${icon('play', 18)} Přehrát znovu</button></div>`;
  document.body.appendChild(ov);
  const table = ov.querySelector('[data-table]'), sub = ov.querySelector('[data-sub]');
  const dots = [...ov.querySelectorAll('[data-dots] i')];
  let imgs = [], idx = -1, timer = 0, done = false, mode = 'pile';

  const close = (fromPop) => {
    if (done) return; done = true;
    clearTimeout(timer);
    removeEventListener('popstate', onPop);
    document.removeEventListener('keydown', onKey);
    ov.classList.add('out');
    setTimeout(() => ov.remove(), 220);
    if (!fromPop) history.back();
  };
  const onPop = () => close(true);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  history.pushState({ yrs: 1 }, '');
  addEventListener('popstate', onPop);
  document.addEventListener('keydown', onKey);
  ov.querySelector('[data-x]').onclick = () => close();

  const pol = (it, i, big) => {
    const y = it.ev.start.getFullYear(), d = it.ev.start;
    const ph = imgs[i] ? `<img src="${esc(imgs[i])}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    return `<button class="yrs-pol${big ? ' big' : ''}" data-i="${i}" aria-label="Album ${y}"><span class="yrs-ph">${coverArt(it.ev)}${ph}</span>
      <span class="yrs-cap">${y}</span><span class="yrs-date">${d.getDate()}. ${d.getMonth() + 1}. ${y}</span></button>`;
  };
  const seed = (i) => { const x = Math.sin(i * 12.9898 + list.length * 78.233) * 43758.5453; return x - Math.floor(x); };

  const next = () => {
    if (done || mode !== 'pile') return;
    idx++;
    if (idx >= list.length) { timer = setTimeout(showGrid, 900); return; }
    table.querySelectorAll('.yrs-pol').forEach((p) => p.classList.add('under'));
    table.insertAdjacentHTML('beforeend', pol(list[idx], idx, true));
    const el = table.lastElementChild;
    el.style.setProperty('--r', ((seed(idx) - 0.5) * 20).toFixed(1) + 'deg');
    el.style.setProperty('--x', Math.round((seed(idx + 7) - 0.5) * 70) + 'px');
    el.style.setProperty('--y', Math.round((seed(idx + 3) - 0.5) * 50) + 'px');
    el.style.zIndex = String(idx + 1);
    dots.forEach((d, k) => d.className = k < idx ? 'was' : k === idx ? 'on' : '');
    sub.textContent = `${idx + 1}. z ${list.length} ročníků`;
    timer = setTimeout(next, STEP);
  };
  const showGrid = () => {
    if (done) return;
    mode = 'grid';
    clearTimeout(timer);
    dots.forEach((d) => d.className = 'was');
    const y0 = list[0].ev.start.getFullYear(), y1 = list[list.length - 1].ev.start.getFullYear();
    sub.textContent = `${list.length} ${list.length >= 5 ? 'ročníků' : 'ročníky'} · ${y0}–${y1} · klepni pro album`;
    table.classList.add('grid');
    table.innerHTML = list.map((it, i) => pol(it, i, false)).join('');
    table.querySelectorAll('.yrs-pol').forEach((p, i) => {
      p.style.setProperty('--r', ((seed(i) - 0.5) * 8).toFixed(1) + 'deg');
      p.style.animationDelay = (reduce ? 0 : i * 70) + 'ms';
    });
    ov.querySelector('[data-again]').hidden = false;
  };
  const start = () => {
    mode = 'pile'; idx = -1;
    table.classList.remove('grid');
    table.innerHTML = '';
    ov.querySelector('[data-again]').hidden = true;
    if (reduce) { showGrid(); return; }
    next();
  };
  table.addEventListener('click', (e) => {
    if (mode === 'grid') { const p = e.target.closest('[data-i]'); if (p) onOpen(list[+p.dataset.i]); return; }
    clearTimeout(timer); next();   // klepnutí = hned další ročník
  });
  ov.querySelector('[data-again]').onclick = start;

  // Fotky: titulní fotky alb, nejvýš ~8 s; které nepřijdou, mají kreslený obrázek.
  const load = (it) => Promise.race([getImg(it).catch(() => ''), new Promise((r) => setTimeout(() => r(''), 8000))])
    .then((u) => !u ? '' : new Promise((r) => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => r(u); im.onerror = () => r(''); im.src = u; setTimeout(() => r(u), 6000); }));
  Promise.all(list.map(load)).then((r) => { if (done) return; imgs = r; start(); });
}
