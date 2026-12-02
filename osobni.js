// Osobní údaje člena (jméno, příjmení, telefon, adresa) – vidí a upravují jen správci.
// Data: memberInfo/{přezdívka}; pravidla databáze je pustí jen ke správcům.
import { nameLabel } from './config.js';
import { db, doc, getDoc, setDoc, deleteDoc, serverTimestamp } from './firebase.js';
import { isAdmin, myName } from './auth.js';
import { esc } from './util.js';
import { toast } from './ui.js';

const FIELDS = [
  { k: 'first', label: 'Jméno', type: 'text', ac: 'given-name' },
  { k: 'last', label: 'Příjmení', type: 'text', ac: 'family-name' },
  { k: 'phone', label: 'Telefon', type: 'tel', ac: 'tel' },
  { k: 'address', label: 'Adresa bydliště', type: 'area', ac: 'street-address' }
];
// Do přepnutí (1. 12. 2026 1:00) smí stará verze s heslem party číst celou databázi,
// takže osobní údaje jde ukládat až potom.
const OPEN_AT = new Date(2026, 11, 1, 1, 0);
const locked = () => Date.now() < OPEN_AT.getTime();
const key = (name) => String(name).replace(/\//g, '-');
const telHref = (t) => 'tel:' + String(t).replace(/[^\d+]/g, '');
const mapHref = (a) => 'https://maps.google.com/?q=' + encodeURIComponent(a);

export async function fillOsobni(box, name) {
  if (!box || !isAdmin()) return;
  let data = {};
  try { const s = await getDoc(doc(db, 'memberInfo', key(name))); data = s.exists() ? s.data() : {}; } catch (e) { data = {}; }
  const draw = () => {
    const full = [data.first, data.last].filter(Boolean).join(' ');
    const any = full || data.phone || data.address;
    box.innerHTML = `<div class="osob">
      <div class="osobh"><span>🔒 Osobní údaje</span><small>vidí jen správci</small><button class="chip" data-oedit>${any ? 'Upravit' : 'Doplnit'}</button></div>
      ${any ? `<div class="osobb">
        ${full ? `<div class="osobr"><span>👤</span><b>${esc(full)}</b></div>` : ''}
        ${data.phone ? `<a class="osobr" href="${esc(telHref(data.phone))}"><span>📞</span>${esc(data.phone)}</a>` : ''}
        ${data.address ? `<a class="osobr" href="${esc(mapHref(data.address))}" target="_blank" rel="noopener"><span>🏠</span><span class="osoba">${esc(data.address)}</span></a>` : ''}
      </div>` : '<div class="sub" style="padding:2px 2px 0">Zatím nic nevyplněno.</div>'}
    </div>`;
    box.querySelector('[data-oedit]').onclick = () => editSheet(name, data, (d) => { data = d; draw(); });
  };
  draw();
}

function editSheet(name, data, onDone) {
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Osobní údaje"><div class="grab"></div>
    <h3 style="text-align:center;margin-bottom:2px">Osobní údaje – ${esc(nameLabel(name))}</h3>
    <p class="sub" style="text-align:center;margin-top:0">🔒 Uvidí je jen správci party.</p>
    <div style="display:flex;flex-direction:column;gap:12px;margin-top:8px">
    ${FIELDS.map((f) => `<div class="field"><label for="of-${f.k}">${f.label}</label>${f.type === 'area'
      ? `<textarea class="input" id="of-${f.k}" rows="2" maxlength="200" autocomplete="${f.ac}" style="height:auto;padding:12px 14px">${esc(data[f.k] || '')}</textarea>`
      : `<input class="input" id="of-${f.k}" type="${f.type}" maxlength="${f.type === 'tel' ? 25 : 60}" autocomplete="${f.ac}" value="${esc(data[f.k] || '')}">`}</div>`).join('')}
    </div>
    ${locked() ? '<div class="memnote" style="margin-top:14px">⏳ Ukládat půjde od 1. 12. v 1:00, až se vypne stará verze (ta zatím vidí celou databázi).</div>' : ''}
    <button class="btn block primary" data-save style="margin-top:16px"${locked() ? ' disabled' : ''}>Uložit</button>
    <button class="btn block" data-x style="margin-top:8px">Zrušit</button></div>`;
  const close = () => bd.remove();
  bd.addEventListener('click', async (e) => {
    if (e.target.closest('[data-save]') && !locked()) {
      const d = {};
      FIELDS.forEach((f) => { d[f.k] = bd.querySelector('#of-' + f.k).value.trim(); });
      const empty = FIELDS.every((f) => !d[f.k]);
      try {
        if (empty) await deleteDoc(doc(db, 'memberInfo', key(name)));
        else await setDoc(doc(db, 'memberInfo', key(name)), { ...d, name, by: myName(), at: serverTimestamp() });
        toast('Uloženo'); close(); onDone(empty ? {} : d);
      } catch (err) { toast('Nepovedlo se uložit.'); }
      return;
    }
    if (e.target === bd || e.target.closest('[data-x]')) close();
  });
  document.body.appendChild(bd);
}
