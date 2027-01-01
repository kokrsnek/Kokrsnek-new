// Nová / upravit akci. Ve zkušebním provozu vznikají jen testovací akce.
import { esc, icon, pad2 } from './util.js';
import { toast, confirmDanger, spinner, confirmYesNo } from './ui.js';
import { myName, isAdmin } from './auth.js';
import { watchEvents, findEvent, events, saveEvent, deleteEvent, addProposal, getProposal, decideProposal, sendChangeNotice, cachedCover, loadCover, setCover, removeCover, shrinkPhoto } from './store.js';
import { TEST_MODE, LIVE, MAPY_API_KEY } from './config.js';
import { parseGpx, nameStops, PLACE_NAMES, editStops } from './route.js';

const dStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const tStr = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

// mode 'navrh': člen navrhuje akci (uloží se do v2_navrhy, správce ji schválí);
// pid: správce zakládá akci z návrhu (formulář předvyplněný, po uložení se návrh označí jako schválený).
export function render(root, { id, mode, pid }) {
  const prop = mode === 'navrh';
  let drawn = false;
  root.innerHTML = `<div class="screen">${spinner()}</div>`;

  function draw(ev, pre) {
    drawn = true;
    const base = new Date(); base.setDate(base.getDate() + 7); base.setHours(18, 0, 0, 0);
    const src = ev || pre || null;   // předvyplnění: upravovaná akce, nebo návrh člena
    const s = src ? src.start : base;
    const e = src ? src.end : new Date(base.getTime() + 4 * 3600000);
    const allDay = src ? src.allDay : false;
    const endDay = ev && ev.allDay ? new Date(e.getTime() - 86400000) : e;
    root.innerHTML = `<div class="screen" style="padding-top:var(--safe-top)">
      <div class="sheethead">
        <a class="side" href="${ev ? '#/akce/' + encodeURIComponent(ev.id) : prop || pre ? '#/navrhy' : '#/akce'}">Zrušit</a>
        <div class="t">${ev ? 'Upravit akci' : prop ? 'Navrhni akci' : pre ? 'Akce z návrhu' : 'Nová akce'}</div>
        <button class="side r" data-save>${prop ? 'Odeslat' : 'Uložit'}</button>
      </div>
      <form class="form" novalidate>
        ${ev && ev.source === 'gcal' && !LIVE ? `<div class="banner" style="margin:0">${icon('calendar', 18)}<span>Akce je převzatá z Google Kalendáře. Po uložení ji import z kalendáře už nepřepíše. Stará aplikace změnu do 1. 12. neuvidí.</span></div>` : ''}
        ${prop ? `<div class="banner" style="margin:0">${icon('bulb', 18)}<span>Návrh akce dostane šerif, který ji přidá do kalendáře.</span></div>` : ''}
        ${pre ? `<div class="banner" style="margin:0">${icon('bulb', 18)}<span>Návrh od <b>${esc(pre.by || 'člena')}</b>. Uprav, co je potřeba, a ulož – návrh se tím schválí.</span></div>` : ''}
        ${prop || ev || LIVE ? '' : isAdmin()
          ? `<label class="banner" style="margin:0;display:flex;gap:10px;align-items:center"><input type="checkbox" name="isTest"><span><b>Jen testovací</b> — uvidí ji jen nová aplikace a parta nedostane notifikaci. Bez zaškrtnutí je akce naostro pro celou partu (stará aplikace ji neuvidí, ta bere akce jen z Google Kalendáře).</span></label>`
          : `<div class="banner" style="margin:0">${icon('lock', 18)}<span>Akce se uloží jako testovací — naostro je zakládá jen správce.</span></div>`}
        <div class="field"><label for="f-title">Název</label><input id="f-title" class="input" name="title" maxlength="120" value="${esc(src?.title || '')}" placeholder="Např. Grilovačka u Pifa"></div>
        <div class="group">
          <label>Celý den <input type="checkbox" name="allDay" ${allDay ? 'checked' : ''}></label>
          <label>Začátek <span style="display:flex;gap:6px"><input type="date" name="sd" value="${dStr(s)}"><input type="time" name="st" value="${tStr(s)}" data-time></span></label>
          <label>Konec <span style="display:flex;gap:6px"><input type="date" name="ed" value="${dStr(endDay)}"><input type="time" name="et" value="${tStr(e)}" data-time></span></label>
        </div>
        <div class="field"><label for="f-place">Místo</label><input id="f-place" class="input" name="place" maxlength="200" value="${esc(src?.place || '')}" placeholder="Adresa nebo název místa" autocomplete="off"><div class="cimapy" data-plsug hidden></div></div>
        <div class="field"><label for="f-desc">Popis</label><textarea id="f-desc" class="input" name="description" rows="4" maxlength="4000" placeholder="Co, jak, kdo co bere…">${esc(src?.description || '')}</textarea></div>
        ${prop ? '' : `<div class="field"><label for="f-album">Odkaz na album fotek</label><input id="f-album" class="input" name="photoAlbum" type="url" inputmode="url" value="${esc(ev?.photoAlbum || '')}" placeholder="https://photos.app.goo.gl/…"></div>`}
        ${prop ? '' : `<div class="field"><label>Fotka v hlavičce</label><div class="coverrow"><span class="covprev" data-covprev>${icon('photo', 22)}</span><div class="sub" data-covinfo>Bez fotky</div><input type="file" accept="image/*" data-covfile hidden><button type="button" class="btn" data-covpick>Vybrat fotku</button><button type="button" class="btn" data-covdel hidden>Odebrat</button></div><small class="sub">U akce s trasou se fotka v hlavičce střídá s trasou (spolu s fotkami z alba).</small></div>`}
        ${isAdmin() && !prop ? `<details class="kzadm"${ev && (ev.program || ev.route || ev.gps) ? ' open' : ''}><summary>Kronika a trasa <small>jen správce</small></summary>
          <div class="field"><label for="f-gps">Náhradní GPS místa</label><input id="f-gps" class="input" name="gps" inputmode="decimal" value="${ev?.gps ? `${ev.gps.lat}, ${ev.gps.lng}` : ''}" placeholder="49.43269, 16.62258"><small class="sub">Když se místo nedá najít podle názvu. Použije se pro mapu, počasí, check-iny a kroniku.</small></div>
          <div class="field"><label>Program</label><textarea name="program" hidden>${esc(ev?.program || '')}</textarea><div class="prgl" data-prog></div><button type="button" class="btn prgadd" data-progadd>＋ Přidat bod programu</button><small class="sub">Čas můžeš nechat prázdný (–), bod se pak napíše bez času.</small></div>
          <div class="field"><label>Trasa pochodu (GPX)</label><div class="gpxrow"><div data-gpxinfo class="sub"></div><input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" multiple data-gpxfile hidden><button type="button" class="btn" data-gpx>Nahrát GPX</button><button type="button" class="btn" data-gpxdel hidden>Odebrat</button></div><small class="sub">Cestu tam a zpět nahraješ jako dva soubory – vyber oba najednou, spojí se podle času.</small><div class="se" data-stopsed hidden></div></div>
          <div class="field"><label for="f-rto">Po trase ještě dojít do</label><select id="f-rto" class="input" name="routeTo"><option value="">— nikam —</option>${Object.entries(PLACE_NAMES).map(([k, n]) => `<option value="${k}"${ev?.routeTo === k ? ' selected' : ''}>${n}</option>`).join('')}</select><small class="sub">Na mapě v kronice se dokreslí čárkovaně.</small></div>
        </details>` : ''}
        <div class="err" role="alert"></div>
        <button type="submit" class="btn primary big block">${prop ? 'Odeslat návrh' : 'Uložit'}</button>
        ${ev && !(ev.source === 'gcal' && !LIVE) ? `<button type="button" class="btn danger block" data-del>${icon('trash', 18)}Smazat akci</button>` : ''}
      </form>
    </div>`;
    const form = root.querySelector('form');
    placeSuggest(form.place, root.querySelector('[data-plsug]'), form.gps);
    const err = root.querySelector('.err');
    const syncTimes = () => root.querySelectorAll('[data-time]').forEach((t) => { t.style.display = form.allDay.checked ? 'none' : ''; });
    // Přepnutí akce „0:00 – 0:00 dalšího dne“ na celodenní: konec je ten předchozí den, ne další.
    form.allDay.onchange = () => {
      if (form.allDay.checked && (form.et.value || '00:00') === '00:00' && form.ed.value > form.sd.value) {
        const d = new Date(form.ed.value + 'T12:00'); d.setDate(d.getDate() - 1);
        form.ed.value = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      }
      syncTimes();
    };
    syncTimes();
    form.sd.addEventListener('change', () => { if (form.ed.value < form.sd.value) form.ed.value = form.sd.value; });

    // Program: řádky s výběrem času po půlhodinách. Ukládá se jako text „8:30 sraz…“ po řádcích.
    const progBox = root.querySelector('[data-prog]');
    if (progBox) {
      const SLOTS = []; for (let m = 0; m < 24 * 60; m += 30) SLOTS.push(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
      const toMin = (t) => { const [h, m] = t.split(':'); return +h * 60 + +m; };
      const opts = (cur) => {
        const l = cur && !SLOTS.includes(cur) ? [...SLOTS, cur].sort((a, b) => toMin(a) - toMin(b)) : SLOTS;   // nepůlhodinový čas (8:37) se neztratí
        return `<option value="">–</option>${l.map((t) => `<option${t === cur ? ' selected' : ''}>${t}</option>`).join('')}`;
      };
      const rowHtml = (t, txt) => `<div class="prgr"><select class="input" data-pt>${opts(t)}</select><input class="input" data-px maxlength="160" value="${esc(txt)}" placeholder="Co se děje…"><button type="button" class="prgdel" data-pd aria-label="Smazat bod">✕</button></div>`;
      const sync = () => {
        form.program.value = [...progBox.querySelectorAll('.prgr')].map((r) => { const t = r.querySelector('[data-pt]').value, x = r.querySelector('[data-px]').value.trim(); return x || t ? `${t ? t + ' ' : ''}${x}`.trim() : ''; }).filter(Boolean).join('\n');
      };
      const lines = form.program.value.split('\n').map((l) => l.trim()).filter(Boolean);
      progBox.innerHTML = lines.map((l) => { const m = l.match(/^(\d{1,2})[:.](\d{2})\s*[-–—]?\s*(.*)$/); return m ? rowHtml(`${+m[1]}:${m[2]}`, m[3]) : rowHtml('', l); }).join('');
      const add = () => {
        const rows = [...progBox.querySelectorAll('[data-pt]')].map((x) => x.value).filter(Boolean);
        const last = rows.length ? toMin(rows[rows.length - 1]) : 8 * 60 - 30;
        const next = Math.min(23 * 60 + 30, Math.floor(last / 30) * 30 + 30);
        progBox.insertAdjacentHTML('beforeend', rowHtml(`${Math.floor(next / 60)}:${String(next % 60).padStart(2, '0')}`, ''));
        progBox.lastElementChild.querySelector('[data-px]').focus();
        sync();
      };
      root.querySelector('[data-progadd]').onclick = add;
      progBox.addEventListener('input', sync); progBox.addEventListener('change', sync);
      progBox.addEventListener('click', (e) => { const d = e.target.closest('[data-pd]'); if (d) { d.closest('.prgr').remove(); sync(); } });
    }
    // GPX: undefined = beze změny, null = smazat, objekt = nová trasa.
    let route, naming = null;
    const gInfo = root.querySelector('[data-gpxinfo]');
    const info = (r) => (r ? `<b>${String(r.km).replace('.', ',')} km</b>${r.up ? ` · ↑${r.up} m` : ''}${r.stops?.length ? ` · ${r.stops.length} zastáv.` : ''}${r.name ? `<br>${esc(r.name)}` : ''}` : 'Zatím bez trasy.');
    const showGpx = () => {
      if (!gInfo) return;
      const r = route === undefined ? ev?.route : route;
      gInfo.innerHTML = info(r);
      root.querySelector('[data-gpxdel]').hidden = !r;
      root.querySelector('[data-gpx]').textContent = r ? 'Nahradit GPX' : 'Nahrát GPX';
      // Zastávky: mapa + časová osa. Úpravy jdou do pracovní kopie trasy, uloží se s akcí.
      const se = root.querySelector('[data-stopsed]');
      se.hidden = !r;
      if (!r) { se.innerHTML = ''; seFor = null; return; }
      if (seFor === r) return;
      if (route === undefined) route = JSON.parse(JSON.stringify(ev.route));
      seFor = route;
      editStops(se, route, () => { gInfo.innerHTML = info(route); });
    };
    let seFor = null;
    if (gInfo) {
      showGpx();
      const fi = root.querySelector('[data-gpxfile]');
      root.querySelector('[data-gpx]').onclick = () => fi.click();
      fi.onchange = async () => {
        const fs = [...(fi.files || [])]; fi.value = ''; if (!fs.length) return;
        try { const r = parseGpx(await Promise.all(fs.map((f) => f.text()))); route = r; showGpx(); toast(fs.length > 1 ? `${fs.length} trasy spojeny do jedné – nezapomeň uložit` : 'Trasa načtena – nezapomeň uložit'); naming = nameStops(r).then(() => { if (route === r) { seFor = null; showGpx(); } }); }
        catch (x) { toast(x.message || 'GPX se nepodařilo přečíst.'); }
      };
      root.querySelector('[data-gpxdel]').onclick = () => { route = null; showGpx(); };
    }
    // Fotka v hlavičce: undefined = beze změny, '' = odebrat, dataURL = nová. Uloží se s akcí.
    let cover;
    const covPrev = root.querySelector('[data-covprev]');
    const showCover = (img) => {
      if (!covPrev) return;
      covPrev.innerHTML = img ? `<img src="${esc(img)}" alt="">` : icon('photo', 22);
      root.querySelector('[data-covinfo]').textContent = img ? (cover !== undefined ? 'Nová fotka – nezapomeň uložit' : 'Fotka nastavená') : (cover === '' ? 'Fotka se po uložení odebere' : 'Bez fotky');
      root.querySelector('[data-covpick]').textContent = img ? 'Změnit' : 'Vybrat fotku';
      root.querySelector('[data-covdel]').hidden = !img;
    };
    if (covPrev) {
      if (ev) { const c = cachedCover(ev.id); if (c) showCover(c); loadCover(ev.id).then((img) => { if (cover === undefined) showCover(img); }); }
      const cf = root.querySelector('[data-covfile]');
      root.querySelector('[data-covpick]').onclick = () => cf.click();
      cf.onchange = async () => {
        const f = cf.files && cf.files[0]; cf.value = ''; if (!f) return;
        try { cover = await shrinkPhoto(f); showCover(cover); } catch (x) { toast('Fotku se nepodařilo načíst.'); }
      };
      root.querySelector('[data-covdel]').onclick = () => { cover = ''; showCover(''); };
    }
    const save = async () => {
      err.textContent = '';
      const title = form.title.value.trim();
      if (!title) { err.textContent = 'Akce potřebuje název.'; form.title.focus(); return; }
      const ad = form.allDay.checked;
      const start = new Date(`${form.sd.value}T${ad ? '00:00' : (form.st.value || '00:00')}`);
      let end;
      if (ad) { end = new Date(`${form.ed.value || form.sd.value}T00:00`); end.setDate(end.getDate() + 1); }
      else end = new Date(`${form.ed.value || form.sd.value}T${form.et.value || form.st.value || '00:00'}`);
      if (isNaN(start) || isNaN(end)) { err.textContent = 'Zkontroluj datum a čas.'; return; }
      if (end < start) { err.textContent = 'Konec je dřív než začátek.'; return; }
      if (prop) {
        root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try {
          await addProposal({ title, place: form.place.value, description: form.description.value, start, end, allDay: ad });
          toast('Návrh odeslán správci 💡');
          location.replace('#/navrhy');
        } catch (x) {
          console.error(x);
          err.textContent = 'Návrh se nepodařilo odeslat (' + (x.code || x.message) + ').';
          root.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        }
        return;
      }
      const album = form.photoAlbum.value.trim();
      if (album && !/^https?:\/\//.test(album)) { err.textContent = 'Odkaz na album musí začínat https://'; return; }
      let gps = null;
      if (form.gps && form.gps.value.trim()) {
        const m = form.gps.value.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/);
        if (!m) { err.textContent = 'GPS zadej jako „49.43269, 16.62258“.'; form.gps.focus(); return; }
        gps = { lat: +m[1].replace(',', '.'), lng: +m[2].replace(',', '.') };
      }
      const adm = isAdmin() && form.program ? { admin: true, program: form.program.value, gps, routeTo: form.routeTo.value, route } : {};
      root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      if (naming) await naming.catch(() => {});
      try {
        const newId = await saveEvent({ title, place: form.place.value, description: form.description.value, start, end, allDay: ad, photoAlbum: album, isTest: !isAdmin() || !!(form.isTest && form.isTest.checked),
          // akce z Google Kalendáře upravená v aplikaci: import ji už nepřepíše
          keepLocal: !!(ev && ev.source === 'gcal'), ...adm }, ev?.id || null);
        if (pre) await decideProposal(pre.id, { status: 'approved', eventId: newId }).catch((x) => console.error('Návrh:', x));
        if (cover !== undefined) {
          try { if (cover) await setCover(newId, cover); else await removeCover(newId); }
          catch (x) { console.error(x); toast('Akce uložena, ale fotku v hlavičce se nepodařilo uložit.'); }
        }
        // Úprava ostré akce: co se změnilo, a zeptat se, jestli o tom dát vědět všem.
        if (ev && !ev.isTest) {
          const t = (d) => (d instanceof Date ? d.getTime() : d && d.toDate ? d.toDate().getTime() : +new Date(d || 0));
          const str = (x) => (x || '').trim();
          const changes = [];
          if (t(ev.start) !== start.getTime() || t(ev.end) !== end.getTime() || !!ev.allDay !== ad) changes.push('date');
          if (str(ev.place) !== str(form.place.value)) changes.push('place');
          if (str(ev.title) !== title.trim()) changes.push('title');
          if (str(ev.description) !== str(form.description.value)) changes.push('desc');
          if (adm.admin && str(ev.program) !== str(adm.program)) changes.push('program');
          if (adm.admin && adm.route !== undefined && JSON.stringify(ev.route || null) !== JSON.stringify(adm.route || null)) changes.push('route');
          if (changes.length && (await confirmYesNo('Odeslat notifikaci o změně?')) === 'yes') {
            try { await sendChangeNotice(newId, changes); toast('Uloženo, oznámení odesláno všem'); } catch (x) { console.error(x); toast('Uloženo, ale oznámení se nepovedlo odeslat'); }
            location.replace('#/akce/' + encodeURIComponent(newId));
            return;
          }
        }
        toast(pre ? 'Akce založená, návrh schválen' : 'Uloženo');
        location.replace('#/akce/' + encodeURIComponent(newId));
      } catch (x) {
        console.error(x);
        err.textContent = 'Nepovedlo se uložit (' + (x.code || x.message) + ').';
        root.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      }
    };
    form.onsubmit = (e2) => { e2.preventDefault(); save(); };
    root.querySelector('[data-save]').onclick = save;
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = async () => {
      if (!(await confirmDanger('Smazat akci?', `„${ev.title}“ zmizí i s docházkou a komentáři.`))) return;
      try { await deleteEvent(ev); toast('Smazáno'); location.replace('#/akce'); }
      catch (x) { toast('Nepovedlo se smazat.'); }
    };
  }

  if (pid) {
    if (!isAdmin()) { root.innerHTML = '<div class="screen"><div class="empty">Návrhy schvaluje správce. <a href="#/navrhy">Zpět</a></div></div>'; return () => {}; }
    getProposal(pid).then((p) => {
      if (!p) { root.innerHTML = '<div class="screen"><div class="empty">Návrh nenalezen. <a href="#/navrhy">Zpět</a></div></div>'; return; }
      draw(null, p);
    }).catch(() => { root.innerHTML = '<div class="screen"><div class="empty">Návrh se nepodařilo načíst. <a href="#/navrhy">Zpět</a></div></div>'; });
    return () => {};
  }
  if (!id) { draw(null); return () => {}; }
  const unsub = watchEvents(() => {
    if (drawn) return;
    const ev = findEvent(id);
    if (!ev) { if (events.loaded) root.innerHTML = '<div class="screen"><div class="empty">Akce nenalezena. <a href="#/akce">Zpět</a></div></div>'; return; }
    const editable = (ev.isTest && ev.createdBy === myName()) || isAdmin();
    if (!editable) {
      root.innerHTML = `<div class="screen"><div class="empty">Tuhle akci tady upravit nejde${ev.source === 'gcal' ? ' — patří Google Kalendáři (opravuje se tam a pak znovu importuje)' : ''}.<br><a href="#/akce/${encodeURIComponent(ev.id)}">Zpět</a></div></div>`;
      drawn = true;
      return;
    }
    draw(ev);
  });
  return unsub;
}

// Našeptávač míst z Mapy.com pod polem „Místo“. Výběr doplní „Název, Obec“;
// správci, který nemá vyplněné GPS, doplní i souřadnice (přesná mapa a počasí).
function placeSuggest(input, box, gpsInput) {
  if (!input || !box || !MAPY_API_KEY) return;
  let t = 0, ctl = null, items = [];
  const hide = () => { box.hidden = true; box.innerHTML = ''; };
  const ask = async (q) => {
    if (ctl) ctl.abort();
    ctl = new AbortController();
    const p = new URLSearchParams({ query: q, lang: 'cs', limit: '6', apikey: MAPY_API_KEY });
    ['poi', 'regional.municipality', 'regional.municipality_part', 'regional.street', 'regional.address'].forEach((x) => p.append('type', x));
    try {
      const r = await fetch('https://api.mapy.com/v1/suggest?' + p, { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (input.value.trim() !== q) return;
      items = (j.items || []).filter((x) => x.name).map((x) => ({ name: x.name, loc: x.location || '', type: x.type || '', lat: x.position && x.position.lat, lng: x.position && x.position.lon }));
      if (!items.length) { hide(); return; }
      box.innerHTML = `<div class="cisugs">${items.map((x, i) => `<button type="button" class="cisug" data-pi="${i}"><b>${esc(x.name)}</b>${x.loc ? `<span>${esc(x.loc)}</span>` : ''}</button>`).join('')}</div><div class="cimapysrc">Návrhy z Mapy.com</div>`;
      box.hidden = false;
      box.querySelectorAll('[data-pi]').forEach((b) => { b.onclick = () => {
        const x = items[+b.dataset.pi];
        const town = (x.loc.split(',')[0] || '').trim();
        input.value = x.type.startsWith('regional.municipality') || !town || x.name.includes(town) ? x.name : `${x.name}, ${town}`;
        if (gpsInput && !gpsInput.value.trim() && x.lat != null) gpsInput.value = `${x.lat.toFixed(5)}, ${x.lng.toFixed(5)}`;
        hide();
      }; });
    } catch (e) { if (e.name !== 'AbortError') { console.warn('Mapy.com našeptávač:', e); hide(); } }
  };
  input.addEventListener('input', () => {
    clearTimeout(t);
    const q = input.value.trim();
    if (q.length < 2) { hide(); return; }
    t = setTimeout(() => ask(q), 300);
  });
  input.addEventListener('blur', () => setTimeout(hide, 250));
}
