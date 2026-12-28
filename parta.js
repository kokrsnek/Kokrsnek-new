// Parta: můj účet, schvalování členů, import akcí, odhlášení.
import { esc, icon, fmtStamp, cake, mono } from './util.js';
import { tabbar, avatar, toast, choose, confirmDanger, spinner, avatarImage } from './ui.js';
import { session, isAdmin, isRealAdmin, viewAsMember, setViewAsMember, logout, watchMembers, approveMember, setRole, removeMember, changeMyLabel, setMemberLabel } from './auth.js';
import { importCalendar, events, watchEvents, setMyAvatar } from './store.js';
import { TEST_MODE, PARTY_NAMES, LIVE, nameLabel, gx, MEMBER_LABELS } from './config.js';
import { db, doc, updateDoc, callFunction } from './firebase.js';
import { demoBadges } from './badges.js';
import { weatherDiag, recheckWeather, demoWeather } from './weather.js';
import { CHANGELOG, VERSION } from './version.js';
import { showIntro } from './intro.js';
import { shareSheet, qrIcon } from './qrshare.js';
import { requestPushFor } from './pushui.js';
import { personOf, savePersonFor, renamePerson, others, saveOther, deleteOther } from './lide.js';
import { maybeOfferCheckin } from './kde.js';
import { watchVisits, visitLog, visitText, visitBell, lastSeenText } from './presence.js';
import { testLabHtml, bindTestLab } from './testlab.js';
import { isPushOn, pushToggle } from './pushui.js';
import { THEMES, currentTheme, applyTheme, preloadAllFonts, currentMode, setMode, MODES } from './theme.js';

// Kontrola zobrazovaného jména: nesmí se plést s jiným členem party.
const loose = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function labelProblem(v, own) {
  if (!v) return '';
  if (v.length > 30) return 'Jméno je moc dlouhé (nejvíc 30 znaků).';
  if (v.includes('/')) return 'Jméno nesmí obsahovat lomítko.';
  const clash = PARTY_NAMES.find((p) => p !== own && (loose(p) === loose(v) || loose(nameLabel(p)) === loose(v)));
  return clash ? `Jméno ${v} už v partě má ${nameLabel(clash)}.` : '';
}

export function render(root) {
  const admin = isAdmin();
  const realAdmin = isRealAdmin();
  const me = session.member;
  let members = null;

  root.innerHTML = `<div class="screen">
    <div class="top"><a class="ibtn" href="#/akce" aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Parta</div><div class="sub">${admin ? 'Jsi správce' : realAdmin ? 'Jsi správce · zobrazení jako člen' : 'Člen party'}</div></div><a class="ibtn" style="color:inherit" href="#/prirucka" aria-label="Příručka k aplikaci" title="Příručka">${mono('book', 24)}</a><button class="ibtn" data-qr aria-label="QR kód aplikace">${qrIcon}</button></div>
    <div class="scroll">
      <div class="card" style="display:flex;align-items:center;gap:14px">
        <button class="avbtn" data-avatar aria-label="Profilová fotka">${avatar(me.name, 52)}<span class="avcam">${icon('photo', 13, 2.4)}</span></button><input type="file" accept="image/*" data-avfile hidden>
        <div style="flex:1;min-width:0"><div style="font-weight:700;font-size:17px">${esc(nameLabel(me.name))}</div><div class="sub" style="overflow:hidden;text-overflow:ellipsis">${esc(session.user.email || '')}</div></div>
        <button class="ibtn" data-rename aria-label="Změnit jméno">${icon('edit')}</button>
      </div>

      <a class="btn block pfodz" href="#/profil/${encodeURIComponent(me.name)}/odznaky" style="margin-top:10px;justify-content:space-between"><span style="display:inline-flex;gap:8px;align-items:center">🏅 Můj profil a odznaky</span><span class="sub" data-myodz>›</span></a>

      <div class="section-h">Notifikace</div>
      <button class="btn block" data-push style="justify-content:space-between"><span style="display:inline-flex;gap:8px;align-items:center">${icon('bell', 18)}Notifikace v tomhle telefonu</span><b data-pushstate>${isPushOn() ? 'zapnuté' : 'vypnuté'}</b></button>
      <div class="note" style="margin-top:8px">Lajky, Jdu, komentáře, zprávy v chatu, hry, nová alba… Když máš zapnuté obě aplikace, chodí upozornění jen do nové.</div>
      ${realAdmin ? `<div class="section-h">Pro správce</div>
      <button class="btn block" data-asmember style="justify-content:space-between"><span style="display:inline-flex;gap:8px;align-items:center">${icon('users', 18)}Zobrazit KoKrŠNeK jako člen</span><b>${viewAsMember() ? 'zapnuto' : 'vypnuto'}</b></button>
      <div class="note" style="margin-top:8px">Uvidíš všechno tak, jak to vidí běžný člen, bez správcovských tlačítek. Platí jen v tomhle zařízení, vypnout to jde tady.</div>` : ''}
      ${admin ? `<div style="height:12px"></div>${testLabHtml()}
      <button class="btn block" data-ciofr style="margin-top:10px;justify-content:flex-start;gap:8px">📍 Nabídka check-inu podle skutečné polohy</button>
      <a class="btn block" href="#/kronika/akce/ukazka" style="margin-top:10px;justify-content:flex-start;gap:8px">📖 Ukázková kronika (Mikuláš s trasou)</a>` : ''}

      <div class="section-h">Vzhled</div>
      <button class="themerow" data-themerow aria-label="Změnit vzhled"></button>
      <div class="modeseg" role="radiogroup" aria-label="Tmavý nebo světlý režim" data-modes style="margin-top:10px"></div>
      <div class="note" style="margin-top:8px">Volba platí v tomhle zařízení.</div>

      <div class="section-h" data-memh>Členové</div>
      <div data-members>${spinner()}</div>
      ${admin ? `<div class="section-h" data-othh>Lidé bez aplikace</div>
      <div class="sub" style="margin:-4px 0 8px">Jen pro narozeniny a svátky v kalendáři. Vidí jen správce.</div>
      <button class="btn block dashed" data-othadd style="margin-bottom:10px">＋ Přidat člověka</button>
      <div data-others></div>` : ''}

      <div class="section-h">Účet</div>
      <button class="btn block" data-out>${icon('logout', 18)}Odhlásit se</button>
      <button class="btn block" data-intro style="margin-top:10px">🐌 Přehrát úvodní animaci</button>

      <div class="card changelog" style="margin-top:22px">
        <div class="cl-h">KoKrŠNeK · verze ${esc(VERSION)}</div>
        ${TEST_MODE ? '<div class="sub" style="margin-top:2px">Zkušební provoz</div>' : ''}
        <div class="cl-sub">Novinky v této verzi:</div>
        <ul>${CHANGELOG[0].items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        ${CHANGELOG.length > 1 ? `<button class="cl-more" data-older aria-expanded="false">Starší verze</button>
        <div data-olderlist hidden>${CHANGELOG.slice(1).map((v) => `<div class="cl-v">${esc(v.version)}${v.date ? ` <span>${esc(v.date)}</span>` : ''}</div><ul>${v.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}</div>` : ''}
      </div>
      ${admin && !LIVE ? `<details class="card impold" style="margin-top:14px">
        <summary>Import z Google Kalendáře <span class="sub">· už se nepoužívá</span></summary>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
        <div class="sub" style="line-height:1.45">Převezme všechny akce z kalendáře party (i proběhlé) se stejným id, takže se k nim připojí docházka, komentáře, věci a alba. Jde pouštět opakovaně — jen aktualizuje. Akce se teď zakládají přímo v aplikaci.</div>
        <div class="sub" data-evcount></div>
        <button class="btn primary" data-import>${icon('download', 18)}Importovat akce</button>
        <div class="sub" data-impstatus role="status"></div>
        </div>
      </details>` : ''}
    </div>
    ${tabbar('parta')}
  </div>`;

  // Vzhled: v nastavení jen jeden řádek s náhledem, výběr všech vzhledů vyjede zespodu.
  // Každý náhled je ve vlastních barvách a písmu; vybraný se použije hned.
  preloadAllFonts();
  const swatch = (t, cls = '') => `<span class="sw ${cls}" style="background:${t.bg};color:${t.ink};font-family:'${t.font}',sans-serif;font-weight:800">
      <span>${esc(t.name)}</span>
      <span style="display:flex;gap:5px"><i style="flex:2;background:${t.a}"></i><i style="flex:1;background:${t.b}"></i></span></span>`;
  const rowEl = root.querySelector('[data-themerow]');
  const drawThemes = () => {
    const t = currentTheme();
    rowEl.innerHTML = `${swatch(t, 'mini')}<span class="tx"><b>${esc(t.name)}</b><small>${esc(t.note)}</small></span><span class="chg">Změnit ›</span>`;
    // Tmavý / Světlý / Podle telefonu — jen u Původního vzhledu.
    const modesEl = root.querySelector('[data-modes]');
    const m = currentMode();
    modesEl.hidden = t.id !== 'puvodni';
    modesEl.innerHTML = MODES.map(([k, l]) => `<button role="radio" aria-checked="${k === m}" class="${k === m ? 'on' : ''}" data-mode-id="${k}">${l}</button>`).join('');
    modesEl.querySelectorAll('[data-mode-id]').forEach((b) => { b.onclick = () => { setMode(b.dataset.modeId); drawThemes(); }; });
  };
  rowEl.onclick = () => {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Vzhled"><div class="grab"></div>
      <h3>Vzhled</h3>
      <div class="themes3" role="radiogroup" aria-label="Styl vzhledu" data-list></div>
      <button class="btn primary block" data-done style="margin-top:14px">Hotovo</button></div>`;
    const list = bd.querySelector('[data-list]');
    const draw = () => {
      const cur = currentTheme().id;
      list.innerHTML = THEMES.map((t) => `<button class="theme-opt ${t.id === cur ? 'on' : ''}" role="radio" aria-checked="${t.id === cur}" data-theme-id="${t.id}">
          ${swatch(t)}<span>${t.id === cur ? '✓ ' : ''}${esc(t.name)}</span></button>`).join('');
    };
    list.onclick = (e) => { const b = e.target.closest('[data-theme-id]'); if (!b) return; applyTheme(b.dataset.themeId); draw(); drawThemes(); };
    const close = () => bd.remove();
    bd.addEventListener('click', (e) => { if (e.target === bd) close(); });
    bd.querySelector('[data-done]').onclick = close;
    draw();
    document.body.appendChild(bd);
  };
  drawThemes();

  const olderBtn = root.querySelector('[data-older]');
  if (olderBtn) olderBtn.onclick = () => {
    const list = root.querySelector('[data-olderlist]');
    list.hidden = !list.hidden;
    olderBtn.setAttribute('aria-expanded', String(!list.hidden));
  };

  const asm = root.querySelector('[data-asmember]');
  if (asm) asm.onclick = () => {
    const on = !viewAsMember();
    setViewAsMember(on);
    toast(on ? 'Teď vidíš KoKrŠNeK jako člen' : 'Zpět v zobrazení správce');
    setTimeout(() => location.reload(), 600);   // ať se přepnou i ostatní obrazovky
  };
  root.querySelector('[data-out]').onclick = async () => {
    const v = await choose({ title: 'Odhlásit se?', buttons: [{ label: 'Odhlásit', value: true, kind: 'no' }, { label: 'Zrušit', value: false }] });
    if (v) logout();
  };
  // Profilová fotka: klepnutí na avatar → vybrat novou / odebrat.
  const avFile = root.querySelector('[data-avfile]');
  root.querySelector('[data-avatar]').onclick = async () => {
    if (!avatarImage(me.name)) { avFile.click(); return; }
    const v = await choose({ title: 'Profilová fotka', buttons: [
      { label: 'Vybrat jinou fotku', value: 'pick', kind: 'primary' },
      { label: 'Odebrat fotku', value: 'del', kind: 'no' },
      { label: 'Zrušit', value: null }
    ] });
    if (v === 'pick') avFile.click();
    if (v === 'del') { try { await setMyAvatar(null); toast('Fotka odebrána'); } catch (x) { toast('Nepovedlo se.'); } }
  };
  avFile.onchange = async () => {
    const f = avFile.files && avFile.files[0];
    avFile.value = '';
    if (!f) return;
    try {
      toast('Nahrávám fotku…');
      const img = await squarePhoto(f, 256);
      await setMyAvatar(img);
      toast('Profilová fotka uložena');
    } catch (x) { console.error(x); toast('Fotku se nepodařilo uložit.'); }
  };

  root.querySelector('[data-intro]').onclick = () => showIntro(true);
  root.querySelector('[data-qr]').onclick = shareSheet;
  const wd = root.querySelector('[data-wxdiag]');
  if (wd) {
    const showDiag = () => {
      const d = weatherDiag();
      const t = d && d.at ? new Date(d.at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : '';
      const rm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Pozor: na zařízení je zapnuté „Omezit pohyb“, proto se sníh/déšť nezobrazuje. ' : '';
      wd.textContent = rm + (!d ? 'Počasí pro sníh/déšť se zatím nezjišťovalo.'
        : d.err ? `Počasí pro sníh/déšť (${t}): ${d.err}.`
        : `Počasí pro sníh/déšť (${t}): kód ${d.code}, sníh ${d.snow} cm, déšť ${d.rain} mm → ${d.kind === 'nic' ? 'bez efektu' : d.kind}.`);
    };
    showDiag(); recheckWeather(); setTimeout(showDiag, 4000);
    bindTestLab(root);
    // Nabídka check-inu na známém místě — bez omezení jednou denně a bez kontroly aktuálního check-inu.
    root.querySelector('[data-ciofr]').onclick = () => { toast('Zjišťuju polohu…'); maybeOfferCheckin(true); };
  }
  // počet mých odznaků u odkazu na profil
  import('./odznaky.js').then((m) => m.badgesFor(me.name)).then((l) => { const el = root.querySelector('[data-myodz]'); if (el) el.textContent = `${l.filter((b) => b.done).length} z ${l.length} ›`; }).catch(() => {});
  root.querySelector('[data-push]').onclick = async () => { await pushToggle(null); root.querySelector('[data-pushstate]').textContent = isPushOn() ? 'zapnuté' : 'vypnuté'; };

  root.querySelector('[data-rename]').onclick = async () => {
    const cur = nameLabel(me.name);
    const n = prompt('Jak tě mají ostatní vidět? Docházka, chaty i odznaky ti zůstanou. (Prázdné = původní jméno ' + me.name + ')', cur);
    if (n == null) return;
    const v = n.trim();
    if (v === cur) return;
    const err = labelProblem(v, me.name);
    if (err) { toast(err); return; }
    try { await changeMyLabel(v === me.name ? '' : v); toast(v && v !== me.name ? 'Ostatní tě teď uvidí jako ' + v : 'Zpět na jméno ' + me.name); } catch (e) { toast('Nepovedlo se.'); }
  };

  const unsubs = [];
  if (admin && !LIVE) {
    const cnt = root.querySelector('[data-evcount]');
    unsubs.push(watchEvents(() => {
      const g = events.list.filter((e) => e.source === 'gcal').length;
      const t = events.list.filter((e) => e.isTest).length;
      cnt.textContent = `Teď v nové aplikaci: ${g} akcí z kalendáře, ${t} testovacích.`;
    }));
    const btn = root.querySelector('[data-import]');
    const st = root.querySelector('[data-impstatus]');
    btn.onclick = async () => {
      btn.disabled = true;
      st.textContent = 'Stahuju z Google Kalendáře…';
      try {
        const r = await importCalendar((m) => { st.textContent = m; });
        st.textContent = `Hotovo: ${r.total} akcí (${r.added} nových, ${r.updated} aktualizovaných).`;
      } catch (e) {
        console.error(e);
        st.textContent = 'Import selhal: ' + (e.code || e.message);
      }
      btn.disabled = false;
    };
  }

  const memEl = root.querySelector('[data-members]');
  function drawMembers() {
    if (members === null) { memEl.innerHTML = '<div class="sub">Seznam členů se nepodařilo načíst.</div>'; return; }
    const pending = members.filter((m) => m.status !== 'approved');
    const approved = members.filter((m) => m.status === 'approved').sort((a, b) => a.name.localeCompare(b.name, 'cs'));
    const line = (m, btns, edit) => `<div class="row${edit ? ' memedit' : ''}"${edit ? ` data-edit="${esc(m.id)}" role="button" tabindex="0"` : ' style="cursor:default"'}>
        <span${edit ? '' : ` data-profile="${esc(m.name)}"`}>${avatar(m.name)}</span>
        <div style="min-width:0;flex:1"><div class="t"><span${edit ? '' : ` data-profile="${esc(m.name)}"`}>${esc(nameLabel(m.name))}</span>${MEMBER_LABELS[m.name] ? ` <small class="mlabelof">(${esc(m.name)})</small>` : ''}${m.role === 'admin' ? ' <span class="pill go" style="height:20px;font-size:11px">správce</span>' : ''}</div>
          <div class="s" style="${m.status === 'approved' ? 'overflow:hidden;text-overflow:ellipsis' : 'overflow-wrap:anywhere'}">${m.status === 'approved' ? esc(m.email || '') : `<span class="pendmail">${esc(m.email || '').replace('@', '@<wbr>')}</span>`}${m.createdAt ? ' · ' + esc(fmtStamp(m.createdAt)) : ''}</div>
          ${admin && !m.email && !m.provider ? `<div class="s memanon">⚠ Přihlášený identitou ze staré aplikace – nic se mu nenačte. Odeber ho a ať se přihlásí znovu přes Google nebo e-mail.</div>` : ''}
          ${admin && m.status === 'approved' ? `<div class="s memver">${visits[m.id] ? `<b class="${visits[m.id].ver === VERSION ? 'ok' : 'old'}">v${esc(visits[m.id].ver)}</b> · ${esc(visitText(visits[m.id]))}${visitBell(visits[m.id]) ? ` · <span class="vbell" title="notifikace zapnuté">${mono('bell', 15)}</span>` : ''}` : `<b class="old">verze ?</b> · zatím ${gx(m.name, 'neotevřel', 'neotevřela')} aktuální verzi`}</div>` : ''}</div>
        ${btns}
      </div>`;
    let html = '';
    if (admin && pending.length) {
      html += `<div class="sub" style="margin-bottom:8px;color:var(--coral-text);font-weight:700">Čekají na schválení (${pending.length})</div>`;
      // U žádosti: je to jméno ze staré aplikace? Nemá ho už někdo schválený?
      const lc = (n) => String(n || '').trim().toLocaleLowerCase('cs');
      const oldIdx = new Map(PARTY_NAMES.map((n) => [lc(n), n]));
      html += pending.map((m) => {
        const taken = approved.find((a) => lc(a.name) === lc(m.name));
        const old = oldIdx.get(lc(m.name));
        const tag = taken
          ? `<div class="mtag bad">⚠ Jméno ${esc(m.name)} už má schválený člen${taken.email ? ' (' + esc(taken.email) + ')' : ''}</div>`
          : old
            ? `<div class="mtag ok">✓ Ze staré aplikace: <b>${esc(old)}</b> — převezme jeho docházku, chaty a upozornění</div>`
            : `<div class="mtag warn">⚠ Nové jméno — ve staré aplikaci není. Pokud ji používal, změň mu jméno.</div>`;
        return `<div class="pendwrap">${line(m, `<div style="display:flex;gap:6px">
        <button class="btn yes" style="height:38px;padding:0 12px" data-ok="${esc(m.id)}"${taken ? ' disabled' : ''}>Přijmout</button>
        <button class="ibtn" style="width:38px;height:38px" data-rm="${esc(m.id)}" aria-label="Zamítnout">${icon('close', 18)}</button></div>`)}
        ${tag}<button class="link mrename" data-rename="${esc(m.id)}">Změnit jméno před přijetím</button></div>`;
      }).join('');
      html += '<div style="height:8px"></div>';
    }
    const dupes = new Set(approved.map((m) => m.name).filter((n, i, a) => a.indexOf(n) !== i));
    html += approved.map((m) => line(m, (dupes.has(m.name) ? '<span class="pill no">stejné jméno</span>' : '') + (admin ? '<span class="memchev" aria-hidden="true">›</span>' : ''), admin)).join('');
    memEl.innerHTML = html || '<div class="sub">Zatím nikdo.</div>';
    root.querySelector('[data-memh]').textContent = `Členové (${approved.length})`;

    memEl.querySelectorAll('[data-ok]').forEach((b) => { b.onclick = () => approveMember(b.dataset.ok).then(() => toast('Přijato')).catch(() => toast('Nepovedlo se.')); });
    memEl.querySelectorAll('[data-rename]').forEach((b) => {
      b.onclick = async () => {
        const m = members.find((x) => x.id === b.dataset.rename);
        const lc = (n) => String(n || '').trim().toLocaleLowerCase('cs');
        const used = new Set(approved.map((a) => lc(a.name)));
        const free = PARTY_NAMES.filter((n) => !used.has(lc(n)));
        const v = await new Promise((res) => {
          const bd = document.createElement('div');
          bd.className = 'backdrop';
          bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>
            <h3 style="text-align:center;overflow-wrap:anywhere">Jméno pro ${esc(m.email || m.name)}</h3>
            <p class="sub" style="text-align:center;margin-top:-4px">Vyber jméno, pod kterým byl ve staré aplikaci. Zabraná jména tu nejsou.</p>
            <div class="namegrid">${free.map((n) => `<button class="chip${n === m.name ? ' on' : ''}" data-n="${esc(n)}">${avatar(n, 24)}${esc(nameLabel(n))}</button>`).join('')}</div>
            <button class="btn block" data-x style="margin-top:14px">Zrušit</button></div>`;
          bd.addEventListener('click', (e) => {
            const c = e.target.closest('[data-n]');
            if (c) { bd.remove(); res(c.dataset.n); } else if (e.target === bd || e.target.closest('[data-x]')) { bd.remove(); res(null); }
          });
          document.body.appendChild(bd);
        });
        if (!v || v === m.name) return;
        try { await updateDoc(doc(db, 'v2_members', m.id), { name: v }); toast('Jméno změněno na ' + v); } catch (e) { toast('Nepovedlo se.'); }
      };
    });
    memEl.querySelectorAll('[data-rm]').forEach((b) => {
      b.onclick = async () => { if (await confirmDanger('Zamítnout žádost?', 'Člověk se může přihlásit znovu a požádat znovu.', 'Zamítnout')) removeMember(b.dataset.rm).catch(() => toast('Nepovedlo se.')); };
    });
    memEl.querySelectorAll('[data-edit]').forEach((r) => {
      r.onclick = () => memberSheet(members.find((x) => x.id === r.dataset.edit), approved, visits[r.dataset.edit]);
      r.onkeydown = (e) => { if (e.key === 'Enter') r.click(); };
    });
  }
  unsubs.push(watchMembers((list) => { members = list; drawMembers(); }));
  let visits = {};
  if (admin) unsubs.push(watchVisits((v) => { visits = v; if (members) drawMembers(); }));

  // Lidé bez aplikace (jen správce)
  const othEl = root.querySelector('[data-others]');
  const MON = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  function drawOthers() {
    if (!othEl || !othEl.isConnected) return;
    const label = (p) => p.list || p.name || '?';
    const list = others().slice().sort((a, b) => label(a).localeCompare(label(b), 'cs'));
    root.querySelector('[data-othh]').textContent = `Lidé bez aplikace (${list.length})`;
    othEl.innerHTML = list.map((p) => `<div class="row memedit" data-oth="${esc(p.id || '')}" role="button" tabindex="0">
        ${avatar(label(p))}
        <div style="min-width:0;flex:1"><div class="t">${esc(label(p))}</div>
          <div class="s">${p.day && p.month ? `${cake(13)} ${p.day}. ${MON[p.month - 1]}` : 'narozeniny nevyplněné'}${p.name && p.name !== label(p) ? ' · ' + esc(p.name) : ''}</div></div>
        <span class="memchev" aria-hidden="true">›</span></div>`).join('') || '<div class="sub">Zatím nikdo.</div>';
    othEl.querySelectorAll('[data-oth]').forEach((r) => { r.onclick = () => { if (r.dataset.oth) otherSheet(others().find((p) => p.id === r.dataset.oth)); }; });
  }
  if (othEl) {
    drawOthers();
    window.addEventListener('peoplechange', drawOthers);
    unsubs.push(() => window.removeEventListener('peoplechange', drawOthers));
    root.querySelector('[data-othadd]').onclick = () => otherSheet(null);
  }

  return () => unsubs.forEach((u) => u());
}

// Úprava člena (jen správce): jméno, role, profil, odebrání.
function memberSheet(m, approved, visit) {
  if (!m) return;
  const self = m.id === session.user.uid;
  const lc = (n) => String(n || '').trim().toLocaleLowerCase('cs');
  const used = new Set(approved.filter((a) => a.id !== m.id).map((a) => lc(a.name)));
  const names = [...new Set([m.name, ...PARTY_NAMES])].filter((n) => !used.has(lc(n)));
  let name = m.name, role = m.role === 'admin' ? 'admin' : 'member';
  const per = personOf(m.name) || {};
  const pv = { day: per.day || '', month: per.month || '', name: per.name || '', nick: per.nick && per.nick !== m.name ? per.nick : '' };
  const MON = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet memsheet" role="dialog" aria-modal="true" aria-label="Upravit člena"><div class="grab"></div>
    <div class="memhead">${avatar(m.name, 56)}<div style="min-width:0"><h3 data-nm>${esc(nameLabel(m.name))}</h3>
      <div class="sub" style="overflow-wrap:anywhere">${esc(m.email || '')}${m.createdAt ? ' · v partě od ' + esc(fmtStamp(m.createdAt)) : ''}</div></div></div>
    ${visit ? `<div class="memvis"><b class="${visit.ver === VERSION ? 'ok' : 'old'}">v${esc(visit.ver)}</b> · ${esc(visitText(visit))}${visitBell(visit) ? ` · <span class="vbell" title="notifikace zapnuté">${mono('bell', 15)}</span>` : ''} · ${esc(lastSeenText(visit.at).replace('naposledy aktivní', gx(m.name, 'naposledy otevřel', 'naposledy otevřela')))}</div>` : ''}
    ${m.status === 'approved' && !self && !visitBell(visit) ? `<div class="mempush"><button class="btn block" data-pushask>${mono('bell', 16)} Požádat o zapnutí oznámení</button>${m.pushAsk && m.pushAsk.at ? `<div class="sub">Naposledy požádáno ${esc(fmtStamp(m.pushAsk.at))}</div>` : ''}</div>` : ''}
    <details class="memhist" data-hist><summary>Historie přístupů</summary><div data-histlist><div class="sub">Načítám…</div></div></details>
    <div class="memlbl">Uložené jméno <small>(pod ním se vede docházka, chaty a odznaky)</small></div>
    ${m.status === 'approved' ? `<div class="memname"><span class="chip on">${avatar(name, 24)}<span data-curname>${esc(nameLabel(name))}</span></span><button class="link" data-showg>Změnit jméno</button></div>` : ''}
    <div class="namegrid" data-ngrid${m.status === 'approved' ? ' hidden' : ''}>${names.map((n) => `<button class="chip${n === name ? ' on' : ''}" data-n="${esc(n)}">${avatar(n, 24)}${esc(nameLabel(n))}</button>`).join('')}</div>
    <div class="memnote" data-warn hidden>⚠ Docházka, chaty a odznaky se vedou pod jménem. Po změně uvidí historii jména <b data-to></b>.</div>
    ${m.status === 'approved' ? `<div class="field" style="margin-top:10px"><label for="mb-label">Zobrazované jméno (jak ho vidí ostatní; prázdné = uložené)</label><input class="input" id="mb-label" data-blabel maxlength="30" value="${esc(m.label || '')}" placeholder="${esc(m.name)}"></div>` : ''}
    <div class="memlbl">Narozeniny a svátek</div>
    <div class="membd">
      <select class="input" data-bday aria-label="Den narození"><option value="">den</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${+pv.day === i + 1 ? ' selected' : ''}>${i + 1}.</option>`).join('')}</select>
      <select class="input" data-bmon aria-label="Měsíc narození"><option value="">měsíc</option>${MON.map((x, i) => `<option value="${i + 1}"${+pv.month === i + 1 ? ' selected' : ''}>${x}</option>`).join('')}</select>
    </div>
    <div class="field" style="margin-top:8px"><label for="mb-name">Křestní jméno (podle něj se pozná svátek)</label><input class="input" id="mb-name" data-bname maxlength="30" value="${esc(pv.name)}" placeholder="např. Jaromír"></div>
    <div class="field" style="margin-top:8px"><label for="mb-nick">Oslovení v přání – komu? (3. pád)</label><input class="input" id="mb-nick" data-bnick maxlength="40" value="${esc(pv.nick)}" placeholder="např. Pifovi (prázdné = ${esc(m.name)})"></div>
    <div class="memlbl">Role</div>
    <div class="seg" style="margin:6px 0 4px">${['member', 'admin'].map((r) => `<button data-r="${r}" class="${r === role ? 'on' : ''}"${self ? ' disabled' : ''}>${r === 'admin' ? 'Správce' : 'Člen'}</button>`).join('')}</div>
    ${self ? '<div class="sub" style="font-size:12px">Sám sobě roli měnit nemůžeš.</div>' : ''}
    <button class="btn block primary" data-save style="margin-top:16px" disabled>Uložit změny</button>
    <button class="btn block" data-prof style="margin-top:8px">Zobrazit profil a odznaky</button>
    ${self ? '' : '<button class="link memrm" data-rm>Odebrat z party</button>'}
    <button class="btn block" data-x style="margin-top:8px">Zavřít</button></div>`;
  const close = () => bd.remove();
  const bdv = () => ({ day: +bd.querySelector('[data-bday]').value || null, month: +bd.querySelector('[data-bmon]').value || null, name: bd.querySelector('[data-bname]').value.trim(), nick: bd.querySelector('[data-bnick]').value.trim() });
  const lbv = () => (bd.querySelector('[data-blabel]')?.value || '').trim();
  const lbChanged = () => !!bd.querySelector('[data-blabel]') && lbv() !== (m.label || '');
  const bdChanged = () => { const v = bdv(); return (v.day || '') != (pv.day || '') || (v.month || '') != (pv.month || '') || v.name !== pv.name || v.nick !== pv.nick; };
  const sync = () => {
    const changed = name !== m.name || role !== (m.role === 'admin' ? 'admin' : 'member') || bdChanged() || lbChanged();
    bd.querySelector('[data-save]').disabled = !changed;
    bd.querySelector('[data-warn]').hidden = name === m.name;
    bd.querySelector('[data-to]').textContent = name;
  };
  bd.addEventListener('input', sync);
  bd.addEventListener('change', sync);
  bd.addEventListener('click', async (e) => {
    const n = e.target.closest('[data-n]'), r = e.target.closest('[data-r]');
    if (e.target.closest('[data-showg]')) { const gr = bd.querySelector('[data-ngrid]'); gr.hidden = !gr.hidden; e.target.closest('[data-showg]').textContent = gr.hidden ? 'Změnit jméno' : 'Skrýt jména'; return; }
    if (n) { name = n.dataset.n; bd.querySelectorAll('[data-n]').forEach((c) => c.classList.toggle('on', c === n)); const cn = bd.querySelector('[data-curname]'); if (cn) cn.textContent = nameLabel(name); sync(); return; }
    if (r && !self) { role = r.dataset.r; bd.querySelectorAll('[data-r]').forEach((c) => c.classList.toggle('on', c === r)); sync(); return; }
    if (e.target.closest('[data-save]')) {
      const upd = {};
      if (name !== m.name) upd.name = name;
      if (!self && role !== m.role) upd.role = role;
      const v = bdv();
      if ((v.day && !v.month) || (!v.day && v.month)) { toast('Vyplň den i měsíc narozenin.'); return; }
      if (v.day && v.month && v.day > new Date(2024, v.month, 0).getDate()) { toast('Takové datum neexistuje.'); return; }
      const lb = lbv();
      if (lbChanged()) { const er = labelProblem(lb, m.name); if (er) { toast(er); return; } }
      try {
        if (lbChanged()) await setMemberLabel(m.id, lb === m.name ? '' : lb);
        if (bdChanged()) await savePersonFor(m.name, v);
        if (upd.name) await renamePerson(m.name, upd.name);
        if (Object.keys(upd).length) await updateDoc(doc(db, 'v2_members', m.id), upd);
        toast('Uloženo'); close();
      } catch (err) { toast('Nepovedlo se uložit.'); }
      return;
    }
    if (e.target.closest('[data-pushask]')) { if (await requestPushFor(m.name, m.id)) close(); return; }
    if (e.target.closest('[data-prof]')) { close(); location.hash = '#/profil/' + encodeURIComponent(m.name); return; }
    if (e.target.closest('[data-rm]')) {
      close();
      if (await confirmDanger(`Odebrat ${m.name}?`, 'Ztratí přístup do nové aplikace.', 'Odebrat')) removeMember(m.id).catch(() => toast('Nepovedlo se.'));
      return;
    }
    if (e.target === bd || e.target.closest('[data-x]')) close();
  });
  // Historie přístupů: načte se až po rozbalení.
  const hist = bd.querySelector('[data-hist]');
  let histLoaded = false;
  hist.addEventListener('toggle', async () => {
    if (!hist.open || histLoaded) return;
    histLoaded = true;
    const box = bd.querySelector('[data-histlist]');
    try {
      const list = await visitLog(m.id);
      const D = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
      const f = (iso) => { const d = new Date(iso); return `${D[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}. ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
      box.innerHTML = list.length ? list.map((v) => `<div class="hrow"><span>${f(v.at)}</span><b class="${v.ver === VERSION ? 'ok' : 'old'}">v${esc(v.ver)}</b><small>${esc(visitText(v))}${visitBell(v) ? ` · <span class="vbell" title="notifikace zapnuté">${mono('bell', 15)}</span>` : ''}</small></div>`).join('')
        : '<div class="sub">Zatím žádný záznam. Zapisuje se při každém otevření aplikace (od 30. 11. večer).</div>';
    } catch (err) { box.innerHTML = '<div class="sub">Historii se nepodařilo načíst.</div>'; }
  });
  document.body.appendChild(bd);
}

// Člověk bez aplikace: jméno, narozeniny, svátek, oslovení (přidání / úprava / smazání).
function otherSheet(p) {
  const MON = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  const v0 = p || {};
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet memsheet" role="dialog" aria-modal="true" aria-label="${p ? 'Upravit člověka' : 'Přidat člověka'}"><div class="grab"></div>
    <h3 style="text-align:center">${p ? esc(v0.list || v0.name) : 'Přidat člověka bez aplikace'}</h3>
    <div class="field"><label for="ot-list">Jak mu v partě říkáme</label><input class="input" id="ot-list" maxlength="40" value="${esc(v0.list || '')}" placeholder="např. Ája"></div>
    <div class="memlbl">Narozeniny a svátek</div>
    <div class="membd">
      <select class="input" data-bday aria-label="Den narození"><option value="">den</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${+v0.day === i + 1 ? ' selected' : ''}>${i + 1}.</option>`).join('')}</select>
      <select class="input" data-bmon aria-label="Měsíc narození"><option value="">měsíc</option>${MON.map((x, i) => `<option value="${i + 1}"${+v0.month === i + 1 ? ' selected' : ''}>${x}</option>`).join('')}</select>
    </div>
    <div class="field" style="margin-top:8px"><label for="ot-name">Křestní jméno (podle něj se pozná svátek)</label><input class="input" id="ot-name" maxlength="30" value="${esc(v0.name || '')}" placeholder="např. Aleš"></div>
    <div class="field" style="margin-top:8px"><label for="ot-nick">Oslovení v připomínce – komu? (3. pád)</label><input class="input" id="ot-nick" maxlength="40" value="${esc(v0.nick && v0.nick !== (v0.list || v0.name) ? v0.nick : '')}" placeholder="např. Áje (prázdné = jak mu říkáme)"></div>
    <button class="btn block primary" data-save style="margin-top:16px">${p ? 'Uložit změny' : 'Přidat'}</button>
    ${p ? '<button class="link memrm" data-del>Smazat ze seznamu</button>' : ''}
    <button class="btn block" data-x style="margin-top:8px">Zavřít</button></div>`;
  const close = () => bd.remove();
  bd.addEventListener('click', async (e) => {
    if (e.target.closest('[data-save]')) {
      const d = { list: bd.querySelector('#ot-list').value.trim(), name: bd.querySelector('#ot-name').value.trim(), day: +bd.querySelector('[data-bday]').value || null, month: +bd.querySelector('[data-bmon]').value || null, nick: bd.querySelector('#ot-nick').value.trim() };
      if (!d.list && !d.name) { toast('Vyplň aspoň jméno.'); return; }
      if (!!d.day !== !!d.month) { toast('Vyplň den i měsíc narozenin.'); return; }
      if (d.day && d.day > new Date(2024, d.month, 0).getDate()) { toast('Takové datum neexistuje.'); return; }
      try { await saveOther(p && p.id, d); toast(p ? 'Uloženo' : 'Přidáno'); close(); } catch (err) { toast('Nepovedlo se uložit.'); }
      return;
    }
    if (e.target.closest('[data-del]')) {
      close();
      if (await confirmDanger(`Smazat ${v0.list || v0.name}?`, 'Zmizí jeho narozeniny a svátek z kalendáře i připomínek.', 'Smazat')) deleteOther(p.id).then(() => toast('Smazáno')).catch(() => toast('Nepovedlo se.'));
      return;
    }
    if (e.target === bd || e.target.closest('[data-x]')) close();
  });
  document.body.appendChild(bd);
}

// Čtvercový výřez ze středu fotky, zmenšený JPEG (do ~60 kB).
function squarePhoto(file, side) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const s = Math.min(im.naturalWidth, im.naturalHeight);
      const c = document.createElement('canvas');
      c.width = c.height = side;
      c.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, side, side);
      URL.revokeObjectURL(url);
      let q = 0.85, out = c.toDataURL('image/jpeg', q);
      while (out.length > 80000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Fotku se nepodařilo načíst')); };
    im.src = url;
  });
}
