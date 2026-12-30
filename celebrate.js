// Narozeniny a svátky členů party: jednou denně po otevření aplikace dialog
// s konfetami (oslavenci osobní přání, ostatním připomínka „Nezapomeň popřát“).
import { people } from './lide.js';
import { namedayFor } from './namedays.js';
import { myName } from './auth.js';
import { esc, cake } from './util.js';
import { avatarImage, avatarsReady } from './ui.js';

const KEY = 'kokrsnek2CelebrateDate';
const loose = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function checkCelebrations(force = false) {
  const today = new Date();
  const ds = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  try { if (!force && localStorage.getItem(KEY) === ds) return; } catch (e) { /* nic */ }
  const d = today.getDate(), m = today.getMonth() + 1;
  const bdays = people().filter((p) => p.day === d && p.month === m);
  const nd = namedayFor(today);
  const ndNames = nd ? nd.split(/\s+a\s+|,\s*/).map((s) => s.trim()).filter(Boolean) : [];
  const ndPeople = people().filter((p) => ndNames.includes(p.name));
  if (!bdays.length && !ndPeople.length) return;
  try { localStorage.setItem(KEY, ds); } catch (e) { /* nic */ }
  const me = loose(myName());
  const isMe = (p) => !!(me && p.app && loose(p.app) === me);
  const queue = [];
  const myB = bdays.some(isMe), myN = ndPeople.some(isMe);
  const mine = bdays.find(isMe) || ndPeople.find(isMe);
  if (myB || myN) queue.push({ icon: myB ? 'cake' : '🎉', who: mine.app, title: myB && myN ? 'Vše nejlepší k dnešním narozeninám i svátku!' : myB ? 'Vše nejlepší k dnešním narozeninám!' : 'Vše nejlepší k dnešnímu svátku!', text: 'Přeje ti celá parta KoKrŠNeK 🥳' });
  bdays.filter((p) => !isMe(p)).forEach((p) => queue.push({ icon: 'cake', who: p.app, title: 'Narozeniny!', pre: 'Nezapomeň dnes popřát', name: p.nick }));
  ndPeople.filter((p) => !isMe(p)).forEach((p) => queue.push({ icon: '🎉', who: p.app, title: `Svátek má ${p.name}!`, pre: 'Nezapomeň dnes popřát', name: p.nick }));
  // Až po úvodní animaci a po načtení profilových fotek (nejdéle 3 s navíc).
  setTimeout(() => Promise.race([avatarsReady, new Promise((r) => setTimeout(r, 3000))]).then(() => showQueue(queue)), document.querySelector('.intro') ? 6200 : 600);
}

// Test pro správce: ukázka dialogu s konfetami (vlastní narozeniny / cizí narozeniny / svátek).
export function demoCelebrate(kind = 'other') {
  // Do ukázky vezme členy party s profilovou fotkou (když nějací jsou), ať je vidět i fotka.
  const ppl = people().filter((p) => p.app);
  const withPh = ppl.filter((p) => avatarImage(p.app));
  const pick = (k) => withPh[k] || ppl[k] || { app: null, nick: 'Dáše', name: 'Dáša' };
  const bd = (p) => ({ icon: 'cake', who: p.app, title: 'Narozeniny!', pre: 'Nezapomeň dnes popřát', name: p.nick });
  const nd = (p) => ({ icon: '🎉', who: p.app, title: `Svátek má ${p.name}!`, pre: 'Nezapomeň dnes popřát', name: p.nick });
  const q = kind === 'me' ? [{ icon: 'cake', who: myName(), title: 'Vše nejlepší k dnešním narozeninám!', text: 'Přeje ti celá parta KoKrŠNeK 🥳' }]
    : kind === 'nameday' ? [nd(pick(0))]
    : kind === 'multi' ? [bd(pick(0)), bd(pick(1)), nd({ app: null, nick: 'Renému', name: 'René' })]
    : [bd(pick(0))];
  showQueue(q);
}

// Jedno nebo víc oznámení za sebou: po OK karta odletí a další spadne shora.
// Kdo má profilovou fotku, má ji přes celou hlavičku karty a přes ni pulzující jméno.
export function showQueue(list) {
  const q = list.slice();
  if (!q.length) return;
  const total = q.length;
  let i = 0, busy = false;
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.style.alignItems = 'center';
  const draw = () => {
    let it = q[i];
    // Starší formát (odznaky): emoji na začátku nadpisu = ikona.
    if (!it.icon && /^\S+\s/.test(it.title || '')) { const [e, ...r] = it.title.split(' '); it = { ...it, icon: e, title: r.join(' ') }; }
    confetti();
    const img = it.who ? avatarImage(it.who) : null;
    const pill = it.name ? `<span class="cel-pill">${esc(it.name)}</span>` : '';
    const dots = total > 1 ? `<div class="cel-dots" aria-label="Oznámení ${i + 1} z ${total}">${q.map((_, k) => `<i class="${k <= i ? 'on' : ''}${k === i ? ' cur' : ''}"></i>`).join('')}</div>` : '';
    bd.innerHTML = `<div class="sheet celebrate cel-card${img ? ' has-ph' : ''}${i % 2 ? ' dB' : ''}" role="dialog" aria-modal="true">
      ${dots}
      ${img ? `<div class="cel-ph" style="background-image:url('${img}')">${pill ? `<div class="cel-pw">${pill}</div>` : ''}</div>`
        : `<div class="cel-ic">${it.icon === 'cake' ? cake(64) : esc(it.icon)}</div>`}
      <h3>${esc(it.title)}</h3><p>${esc(it.pre || it.text || '')}</p>
      ${!img && pill ? `<div class="cel-pw">${pill}</div>` : ''}
      <button class="btn primary big block">${i < total - 1 ? `OK · další (${total - 1 - i})` : 'OK'}</button></div>`;
    busy = false;
  };
  const next = () => {
    if (busy) return;
    busy = true;
    const card = bd.querySelector('.cel-card');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (card && !reduce) card.classList.add('out');
    setTimeout(() => { i++; if (i >= total) bd.remove(); else draw(); }, reduce ? 0 : 380);
  };
  bd.addEventListener('click', (e) => { if (e.target === bd || e.target.closest('button')) next(); });
  document.body.appendChild(bd);
  draw();
}


export function confetti() {
  const colors = ['#3E8F68', '#e5c07b', '#e06c75', '#61afef', '#c678dd', '#ffffff'];
  const box = document.createElement('div');
  box.className = 'confetti';
  for (let i = 0; i < 80; i++) {
    const p = document.createElement('i');
    const s = 6 + Math.random() * 6;
    p.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s * 0.4}px;background:${colors[i % colors.length]};transform:rotate(${Math.random() * 360}deg);animation-duration:${5 + Math.random() * 3}s;animation-delay:${Math.random()}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 9500);
}
