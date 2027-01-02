// Kdo je zrovna online: plovoucí bubliny vpravo nad lištou na stránce Akce.
// Klepnutí na bublinu otevře chat s tím člověkem, „+N“ otevře seznam konverzací.
// Po posunutí stránky dolů se bubliny složí do jedné (první člověk + počet).
import { watchPresence, isOnline } from './presence.js';
import { PARTY_NAMES, nameLabel } from './config.js';
import { myName } from './auth.js';
import { avatar } from './ui.js';
import { esc } from './util.js';
import { dmThreadId } from './chat.js';

const MAX = 3;
const norm = (s) => String(s || '').normalize('NFC').trim();

export function mountOnline(screen) {
  const box = document.createElement('div');
  box.className = 'onlbub'; box.hidden = true;
  screen.appendChild(box);
  let pres = {}, unsub = null, key = '';

  const draw = () => {
    const me = norm(myName());
    const on = PARTY_NAMES.filter((n) => norm(n) !== me && isOnline(pres[n]));
    const k = on.join('|');
    if (k === key) return;
    key = k;
    box.hidden = !on.length;
    if (!on.length) { box.innerHTML = ''; return; }
    const more = on.length - MAX;
    box.innerHTML = on.slice(0, MAX).map((n, i) =>
      `<a class="onlb" style="--d:${(i * 0.7).toFixed(1)}s;--t:${(3.2 + i * 0.3).toFixed(1)}s" href="#/chat/${encodeURIComponent(dmThreadId(me, n))}" aria-label="${esc(nameLabel(n))} je online – napsat">${avatar(n, 44)}<i class="onldot"></i></a>`).join('')
      + (more > 0 ? `<a class="onlb onlmore" href="#/chat" aria-label="A ${more} další online">+${more}</a>` : '')
      + `<span class="onlcnt" aria-hidden="true">${on.length}</span>`;
  };

  const start = () => { if (!unsub) unsub = watchPresence((m) => { pres = m; draw(); }); };
  const stop = () => { if (unsub) { unsub(); unsub = null; } };
  const onVis = () => (document.hidden ? stop() : start());
  // Kdo přestal posílat srdeční tep, z bublin po minutě zmizí i bez nové zprávy z databáze.
  const tick = setInterval(() => { if (!document.hidden) draw(); }, 20000);
  const onScroll = () => box.classList.toggle('fold', window.scrollY > 140);
  // Složené bubliny se klepnutím zase rozloží.
  box.addEventListener('click', (e) => { if (box.classList.contains('fold')) { e.preventDefault(); box.classList.remove('fold'); } }, true);

  start();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => { stop(); clearInterval(tick); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('scroll', onScroll); box.remove(); };
}
