// Nastavení → Zkušební notifikace (jen správce).
// Dlaždice na všechny notifikace, které posílá server (přijdou jen na tvoje zařízení),
// a na upozornění uvnitř aplikace. Vše se zpožděním (5 / 15 / 30 s), ať stihneš odejít
// z aplikace — upozornění v aplikaci se pak ukáže, až se do ní vrátíš.
import { icon, esc } from './util.js';
import { toast } from './ui.js';
import { callFunction } from './firebase.js';
import { events } from './store.js';
import { demoBadges } from './badges.js';
import { demoWeather } from './weather.js';
import { demoCelebrate } from './celebrate.js';
import { showIntro } from './intro.js';
import { offerCheckinCard, demoFresh } from './kde.js';

const PUSH = [
  ['Chat', [
    ['chat', '💬', 'Zpráva v Celé partě'], ['dm', '✉️', 'Soukromá zpráva'], ['chatReact', '😂', 'Reakce na zprávu'], ['chatLoc', '📍', 'Poloha v chatu'],
    ['poke', '👊', 'Hipnutí'], ['poll', '📊', 'Nová anketa'], ['schedSent', '🕒', 'Naplánovaná zpráva odeslána']]],
  ['Kde jsi?', [
    ['kde', '📍', 'Nový check-in'], ['ciComing', '👋', 'Přijdu taky'], ['ciNear', '🧭', 'Jsem poblíž'],
    ['ciEmoji', '🍺', 'Reakce na check-in'], ['ciComment', '💬', 'Komentář check-inu']]],
  ['Akce', [
    ['akce', '📅', 'Nová akce'], ['change', '✏️', 'Změna u akce (po uložení úpravy)'], ['like', '❤️', 'Lajk akce'],
    ['attend', '👍', 'Nová účast'], ['decline', '👎', 'Nedojde'], ['atEvent', '📍', 'Je na místě akce'],
    ['comment', '💬', 'Komentář'], ['reply', '↩️', 'Odpověď na komentář'], ['commentReact', '👍', 'Reakce na komentář'],
    ['bring', '🎒', 'Co přinést'], ['album', '📷', 'Nové album'], ['expense', '🧾', 'Náklady akce'],
    ['dayBefore', '🌙', 'Zítra je akce'], ['reminder', '🔔', 'Dnes máš akci'], ['lowRsvp', '⏳', 'Čeká na odpovědi'], ['thanks', '🙌', 'Díky za účast']]],
  ['Náčelníci', [
    ['mayorNew', '🪶', 'Jsi nový náčelník'], ['mayorLost', '😱', 'Sesazení'], ['mayorThreat', '⚠️', 'Někdo tě dotahuje'], ['mayorMonth', '📜', 'Měsíční zpráva']]],
  ['Ostatní', [
    ['game', '🎮', 'Jsi na tahu'], ['gameResign', '🏳️', 'Soupeř se vzdal'], ['gameEnd', '⏹', 'Hra ukončena'], ['gameWarn', '⏳', 'Hra brzy vyprší'], ['ciStill', '📍', 'Jsi tu ještě? (check-in)'], ['quiz', '🏆', 'Překonán v kvízu'], ['birthday', '🎂', 'Narozeniny'], ['birthdaySelf', '🍾', 'Oslavenec v 8:00'], ['bdWish', '💌', 'Přání v 8:00'],
    ['proposalNew', '💡', 'Návrh akce (správci)'], ['proposalOk', '✅', 'Návrh schválen'], ['proposalNo', '🙅', 'Návrh zamítnut'], ['member', '🐌', 'Žádost o přijetí'], ['wrapped', '🎁', 'KoKrŠNeK roku'], ['all', '🧪', '3 ukázky + odznaky']]]
];

const nextEv = () => events.list.filter((e) => !e.isTest && e.start > new Date()).sort((a, b) => a.start - b.start)[0];
const LOCAL = [
  ['ciofr', '📍', 'Nabídka check-inu', () => {
    const l = ['Bouda', 'Hastrman', 'Funibrouk', 'Sjíždění', 'Vila Moravia, Pasohlávky'][Math.floor(Math.random() * 5)];
    offerCheckinCard(l, () => toast('Jen ukázka – check-in se nezakládá.'), null);
  }],
  ['fresh', '👀', 'Právě venku', () => demoFresh(0)],
  ['auto', '✅', 'Automatická účast', () => { const e = nextEv(); toast(`Jsi na akci ${e ? e.title : 'Mikuláš u Hastrmana'} – účast zapsána ✓`); }],
  ['badges', '🔴', 'Odznaky v liště (1 min)', () => demoBadges(60000)],
  ['snow', '❄️', 'Sníh (20 s)', () => demoWeather('snow')],
  ['rain', '🌧️', 'Déšť (20 s)', () => demoWeather('rain')],
  ['bdme', '🥳', 'Moje narozeniny', () => demoCelebrate('me')],
  ['bdother', '🎂', 'Narozeniny kamaráda', () => demoCelebrate('other')],
  ['nameday', '🎉', 'Svátek', () => demoCelebrate('nameday')],
  ['celmulti', '🎊', 'Víc oslav najednou (3 karty)', () => demoCelebrate('multi')],
  ['intro', '🎬', 'Úvodní animace', () => showIntro(true)],
  ['update', '⬆️', 'Výzva k aktualizaci', () => import('./update.js').then((m) => m.showUpdate('9.99'))],
  ['wrapped', '🎁', 'KoKrŠNeK roku', () => import('./rok.js').then((m) => m.openWrapped(new Date().getFullYear()))],
  ['novinky', '✨', 'Co je nového (po aktualizaci)', () => import('./novinky.js').then((m) => m.showWhatsNew())],
  ['badge', '🏅', 'Nový odznak', () => import('./odznaky.js').then((m) => { const b = m.BADGES[Math.floor(Math.random() * m.BADGES.length)]; m.showBadgeDialog([{ e: b[1], t: b[2], desc: b[3] }]); })]
];

// Upozornění v aplikaci: ukáže se po zpoždění, a když v tu chvíli nejsi v aplikaci, po návratu.
const queue = [];
function runDue() {
  if (document.hidden) return;
  const now = Date.now();
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].due <= now) { const [q] = queue.splice(i, 1); try { q.fn(); } catch (e) { console.error(e); } }
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(runDue, 600); });

export function testLabHtml() {
  const tile = (k, e, t, kind) => `<button class="tltile" data-tl="${kind}:${k}"><span class="e">${e}</span><span class="t">${esc(t)}</span><span class="c" data-cd></span></button>`;
  return `<button class="btn block tlopen" data-tlopen aria-expanded="false" style="justify-content:space-between"><span style="display:inline-flex;gap:8px;align-items:center">🧪 Zkušební notifikace</span>${icon('next', 18)}</button>
  <div class="tlbox" data-tlbox hidden>
    <div class="note">Přijdou jen na tvoje zařízení. Po klepnutí máš čas odejít z aplikace – push přijde jako notifikace, upozornění v aplikaci se ukáže po návratu.</div>
    <div class="tldelay" role="radiogroup" aria-label="Zpoždění">${[5, 15, 30].map((d) => `<button role="radio" data-delay="${d}" aria-checked="${d === 5}">${d} s</button>`).join('')}</div>
    ${PUSH.map(([g, list]) => `<div class="tlgh">Push · ${esc(g)}</div><div class="tlgrid">${list.map(([k, e, t]) => tile(k, e, t, 'push')).join('')}</div>`).join('')}
    <div class="tlgh">V aplikaci</div><div class="tlgrid">${LOCAL.map(([k, e, t]) => tile(k, e, t, 'local')).join('')}</div>
    <div class="note" style="margin-top:10px" data-wxdiag></div>
  </div>`;
}

export function bindTestLab(root) {
  const box = root.querySelector('[data-tlbox]'), op = root.querySelector('[data-tlopen]');
  if (!box || !op) return;
  let delay = 5;
  op.onclick = () => { box.hidden = !box.hidden; op.setAttribute('aria-expanded', String(!box.hidden)); op.classList.toggle('on', !box.hidden); };
  box.querySelectorAll('[data-delay]').forEach((b) => { b.onclick = () => { delay = +b.dataset.delay; box.querySelectorAll('[data-delay]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); }; });
  const countdown = (btn, sec, done) => {
    const c = btn.querySelector('[data-cd]');
    btn.classList.add('wait');
    let left = sec;
    c.textContent = `za ${left} s`;
    const t = setInterval(() => {
      left--;
      if (left > 0) { c.textContent = `za ${left} s`; return; }
      clearInterval(t);
      c.textContent = done || '✓';
      setTimeout(() => { btn.classList.remove('wait'); c.textContent = ''; }, 2500);
    }, 1000);
  };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tl]');
    if (!b || b.classList.contains('wait')) return;
    const [kind, key] = b.dataset.tl.split(':');
    const d = delay;
    if (kind === 'local') {
      const it = LOCAL.find((x) => x[0] === key);
      queue.push({ due: Date.now() + d * 1000, fn: it[3] });
      setTimeout(runDue, d * 1000 + 50);
      countdown(b, d);
      toast(`Za ${d} s: ${it[2]} – klidně odejdi z aplikace a vrať se.`);
      return;
    }
    countdown(b, d, 'odesláno');
    if (key === 'all') setTimeout(() => demoBadges(60000), d * 1000);
    toast(`Za ${d} s přijde notifikace – můžeš zavřít aplikaci.`);
    try { await callFunction('sendTestNotifications', { kind: key, delay: d }); }
    catch (x) {
      console.error(x);
      b.classList.remove('wait'); b.querySelector('[data-cd]').textContent = '';
      toast(x && x.message && !/internal/i.test(x.message) ? x.message : 'Nepodařilo se poslat — je nasazená funkce ve Firebase?');
    }
  });
}
