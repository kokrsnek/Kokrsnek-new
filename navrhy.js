// Návrhy akcí: člen tu vidí svoje návrhy a jejich stav, správce všechny a rozhoduje
// (Schválit = otevře předvyplněný formulář akce, Zamítnout = s krátkým důvodem).
import { esc, icon, fmtWhen } from './util.js';
import { toast, avatar } from './ui.js';
import { isAdmin } from './auth.js';
import { watchProposals, decideProposal } from './store.js';
import { nameLabel } from './config.js';

const STATE = {
  new: ['Čeká na správce', 'test'],
  approved: ['Schváleno', 'go'],
  rejected: ['Neprošlo', 'no'],
  withdrawn: ['Staženo', 'test']
};

export function render(root) {
  const adm = isAdmin();
  root.innerHTML = `<div class="screen">
    <div class="top"><a class="ibtn" href="#/akce" aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Návrhy akcí</div><div class="sub">${adm ? 'Od členů party – schval nebo zamítni' : 'Tvoje nápady pro partu'}</div></div></div>
    <div style="padding:0 20px 120px;display:flex;flex-direction:column;gap:12px">
      ${adm ? '' : `<a class="btn primary big block" href="#/navrh">${icon('bulb', 20)}Navrhnout akci</a>`}
      <div data-list><div class="spin" aria-label="Načítám"></div></div>
    </div>
  </div>`;
  const box = root.querySelector('[data-list]');
  const card = (p) => {
    const [lbl, cls] = STATE[p.status] || STATE.new;
    const open = p.status === 'new';
    return `<div class="card navrh${open ? '' : ' done'}">
      <div class="nvhead">${avatar(p.by, 30)}<span class="nvby">${esc(nameLabel(p.by || ''))}</span><span class="pill ${cls}">${lbl}</span></div>
      <div class="nvt">${esc(p.title)}</div>
      <div class="nvw">${icon('calendar', 16)}${esc(p.start ? fmtWhen(p) : '')}${p.place ? ` · ${esc(p.place)}` : ''}</div>
      ${p.description ? `<div class="nvd">${esc(p.description)}</div>` : ''}
      ${p.status === 'rejected' && p.reason ? `<div class="nvr">Důvod: ${esc(p.reason)}</div>` : ''}
      ${p.status === 'approved' && p.eventId ? `<a class="link" href="#/akce/${encodeURIComponent(p.eventId)}">Otevřít akci ›</a>` : ''}
      ${open && adm ? `<div class="two" style="margin-top:12px"><button class="btn" data-no="${esc(p.id)}">Zamítnout</button><a class="btn yes" href="#/nova/navrh/${encodeURIComponent(p.id)}">Schválit…</a></div>` : ''}
      ${open && !adm ? `<button class="link" data-wd="${esc(p.id)}" style="margin-top:6px">Stáhnout návrh</button>` : ''}
    </div>`;
  };
  const unsub = watchProposals(adm, (l) => {
    if (!root.isConnected) return;
    if (!l.length) { box.innerHTML = `<div class="empty">${adm ? 'Zatím žádné návrhy.' : 'Zatím jsi nic nenavrhl/a. Máš nápad na akci? Klepni nahoře.'}</div>`; return; }
    const open = l.filter((p) => p.status === 'new'), rest = l.filter((p) => p.status !== 'new');
    box.innerHTML = `${open.map(card).join('')}${rest.length ? `<div class="sub" style="margin:8px 0 -4px;font-weight:700">Vyřízené</div>${rest.slice(0, 20).map(card).join('')}` : ''}`;
    box.style.display = 'flex'; box.style.flexDirection = 'column'; box.style.gap = '12px';
  });
  box.addEventListener('click', (e) => {
    const no = e.target.closest('[data-no]'), wd = e.target.closest('[data-wd]');
    if (no) rejectSheet(no.dataset.no);
    if (wd) decideProposal(wd.dataset.wd, { status: 'withdrawn' }).then(() => toast('Návrh stažen')).catch(() => toast('Nepodařilo se.'));
  });
  return unsub;
}

// Zamítnutí s krátkým důvodem (dostane ho autor v upozornění).
function rejectSheet(id) {
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="nv-h"><div class="grab"></div>
    <h3 id="nv-h">Zamítnout návrh?</h3>
    <label class="sub" for="nv-r" style="display:block;margin-bottom:6px">Proč (nepovinné – autor to uvidí)</label>
    <input id="nv-r" class="input" maxlength="140" placeholder="Např. ten víkend je Sjíždění" style="width:100%;box-sizing:border-box">
    <div class="two" style="margin-top:14px"><button class="btn" data-c>Zpět</button><button class="btn danger" data-go>Zamítnout</button></div>
  </div>`;
  bd.addEventListener('click', (e) => { if (e.target === bd) bd.remove(); });
  document.body.appendChild(bd);
  bd.querySelector('[data-c]').onclick = () => bd.remove();
  const go = bd.querySelector('[data-go]');
  go.onclick = async () => {
    go.disabled = true;
    try { await decideProposal(id, { status: 'rejected', reason: bd.querySelector('#nv-r').value.trim() }); bd.remove(); toast('Návrh zamítnut'); }
    catch (x) { go.disabled = false; toast('Nepodařilo se.'); }
  };
}
