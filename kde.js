// Kde jsi?: check-iny party (Feed a Mapa) a nový check-in.
// Skutečné check-iny (placeCheckins) se čtou. Ve zkušebním provozu se nové
// check-iny, reakce a komentáře zapisují jen do v2_checkins (test).
import { emo, emojiSheet } from './emoji.js';
import { esc, icon, fmtTime, toDate, dayDiff, sameDay, DAYS_FULL } from './util.js';
import { tabbar, avatar, toast, spinner, confirmDanger, faces, setFocus, topButton, choose } from './ui.js';
import { myName, session } from './auth.js';
import { isOffline, addPending } from './offline.js';
import { TEST_MODE, MAPY_API_KEY, CHAT_LIVE, nameLabel } from './config.js';
import { db, collection, collectionGroup, doc, query, where, orderBy, limit, onSnapshot, addDoc, updateDoc, deleteDoc, getDocs, getDoc, setDoc, writeBatch, callFunction, arrayUnion } from './firebase.js';
import { shrinkPhoto, toStoredImage, events, watchEvents, toggleEventCheckin, setAttendance, cachedAttendance, loadAttendance, isLive } from './store.js';
import { loadLeaflet, geocode } from './map.js';
import { placeCoords, KNOWN_PLACES } from './util.js';
import { mayorOf, mayorBlock, mayorTrophy, MAYOR_TITLES } from './starosta.js';
import { pullSearch } from './pullsearch.js';
import { PARTY_NAMES, gx } from './config.js';

const isTestDoc = (c) => c._col === 'v2_checkins';
const canWriteCi = (c) => isTestDoc(c) || !TEST_MODE || CHAT_LIVE;
const LIVE = CHAT_LIVE || !TEST_MODE;
const colOf = (c) => c._col;
// Omezené check-iny („Jen já“ / „Vybraní“) jsou ve vlastní kolekci ciLimited s polem
// visibleTo (jména, autor vždy). Pravidla Firestore je pustí jen lidem ze seznamu,
// proto se vždy čtou dotazem visibleTo array-contains já (bez řazení, třídí se tady).
const LIMC = 'ciLimited';
// komentáře omezených check-inů jsou v „lcomments“ (mimo skupinové dotazy na comments)
const comCol = (col) => col === LIMC ? 'lcomments' : 'comments';
const myLimited = (me) => query(collection(db, LIMC), where('visibleTo', 'array-contains', me));
// Kdo si check-in zobrazil: pole seenBy (jména, bez autora). Zapisuje se jednou za člověka
// — ve Feedu, když je karta aspoň 1,2 s z větší části vidět, a při otevření detailu.
const seenSent = new Set();
function markSeen(c, me) {
  if (!c || c._kind === 'ev' || !me || c.user === me || !c._col || c._col === 'v2_checkins') return;
  if ((c.seenBy || []).includes(me) || seenSent.has(c._col + '/' + c.id)) return;
  seenSent.add(c._col + '/' + c.id);
  updateDoc(doc(db, c._col, c.id), { seenBy: arrayUnion(me) }).catch(() => seenSent.delete(c._col + '/' + c.id));
}
const seenNames = (c) => (c.seenBy || []).filter((n) => n && n !== c.user);
const seenRow = (c) => {
  const s = seenNames(c);
  if (!s.length) return '';
  return `<div class="ciseen" title="${esc(s.map(nameLabel).join(', '))}">${icon('eye', 14)}${faces(s, 6)}<span>${s.length === 1 ? gx(s[0], 'Viděl ', 'Viděla ') + esc(nameLabel(s[0])) : 'Viděli ' + s.length}</span></div>`;
};
const visTag = (c, me) => {
  if (c._col !== LIMC) return '';
  const o = (c.visibleTo || []).filter((n) => n !== c.user);
  if (!o.length) return ` · <span class="civis">${icon('lock', 12)} jen ${c.user === me ? 'já' : esc(nameLabel(c.user))}</span>`;
  return ` · <span class="civis" title="${esc(o.map(nameLabel).join(', '))}">${icon('users', 12)} vidí ${o.length + 1}</span>`;
};

function when(at) {
  const d = toDate(at);
  if (!d) return '';
  const dd = dayDiff(d, new Date());
  if (dd === 0) return `dnes ${fmtTime(d)}`;
  if (dd === 1) return `včera ${fmtTime(d)}`;
  if (dd < 7) return `${DAYS_FULL[d.getDay()]} ${fmtTime(d)}`;
  return `${d.getDate()}. ${d.getMonth() + 1}.${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
}
const isToday = (c) => { const d = toDate(c.at); return d && sameDay(d, new Date()); };
// Aktuálnost check-inu: platí, dokud autor neudělá nový check-in nebo neotevře KoKrŠNeK
// dál než 500 m od místa (zapíše se endedAt), jinak 3 h od check-inu. Půl hodiny před koncem
// přijde autorovi „Jsi tu ještě?“; Ano prodlouží o další 3 h (pole until).
const MAX_ACTIVE = 24 * 3600 * 1000;   // jen pro zobrazení „odešel v …“
const LIVE_MS = 3 * 3600 * 1000;
export const liveUntil = (c) => { const u = toDate(c.until); if (u) return u.getTime(); const t = toDate(c.at); return t ? t.getTime() + LIVE_MS : 0; };
const ciLive = (c) => !c.endedAt && Date.now() < liveUntil(c);
// Okruh „jsi na místě“ pro všechno kolem polohy (předvyplnění, nabídka check-inu,
// automatická účast, Jsi na akci?, konec check-inu po odchodu).
const NEAR_M = 500;
const distM = (a, b) => { const R = 6371000, t = (x) => x * Math.PI / 180; const h = Math.sin(t(b.lat - a.lat) / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(t(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const getPos = (maxAge = 60000) => new Promise((res) => {
  if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 8000, maximumAge: maxAge });
});
function isActive(c, list) {
  if (!ciLive(c)) return false;
  const t = toDate(c.at);
  // „Jsem na místě“ u akce platí jen v den check-inu a dokud akce neskončila
  if (c._kind === 'ev') { const ev = c.ev; if (!sameDay(t, new Date()) || (ev && ev.end <= new Date())) return false; }
  return !list.some((x) => x !== c && x.user === c.user && (toDate(x.at)?.getTime() || 0) > t.getTime());
}
// Malý výřez mapy (dlaždice OpenStreetMap) se špendlíkem uprostřed.
// Dlaždice o úroveň podrobnější zobrazené v poloviční velikosti → ostré i na iPhonu.
function miniMap(lat, lng, w = 132, h = 76, z = 15) {
  const Z = z + 1, n = 256 * 2 ** Z;
  const px = (lng + 180) / 360 * n;
  const r = lat * Math.PI / 180;
  const py = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const left = px / 2 - w / 2, top = py / 2 - h / 2; // v CSS px (dlaždice = 128 px)
  const tiles = [];
  for (let tx = Math.floor(left / 128); tx * 128 < left + w; tx++)
    for (let ty = Math.floor(top / 128); ty * 128 < top + h; ty++)
      tiles.push(`<img src="https://tile.openstreetmap.org/${Z}/${tx}/${ty}.png" alt="" loading="lazy" style="left:${Math.round(tx * 128 - left)}px;top:${Math.round(ty * 128 - top)}px">`);
  return `<span class="cimap" style="width:${w}px;height:${h}px">${tiles.join('')}<i class="cimpin"></i><small>© OSM</small></span>`;
}
// Dlaždice Mapy.com (nebo OSM) + povinné logo a copyright.
function addMapTiles(L, m, box) {
  const size = window.devicePixelRatio > 1 ? '256@2x' : '256';
  L.tileLayer(MAPY_API_KEY ? `https://api.mapy.com/v1/maptiles/outdoor/${size}/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY_API_KEY)}` : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, tileSize: 256 }).addTo(m);
  box.insertAdjacentHTML('beforeend', MAPY_API_KEY
    ? '<a class="mapylogo" href="https://mapy.com/" target="_blank" rel="noopener"><img src="https://api.mapy.com/img/api/logo.svg" alt="Mapy.com"></a><a class="mapcopy" href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. a další</a>'
    : '<span class="mapcopy">© OpenStreetMap</span>');
}
// Výběr polohy check-inu: mapa přes celou obrazovku, špendlík pevně uprostřed, posouvá se mapa.
// Vrací { lat, lng } nebo null (zavřeno křížkem / gestem zpět).
function pickOnMap(start, home) {
  return new Promise(async (resolve) => {
    let L;
    try { L = await loadLeaflet(); } catch (e) { toast('Mapu se nepodařilo načíst.'); return resolve(null); }
    const fs = document.createElement('div');
    fs.className = 'cimapfs cipick';
    fs.innerHTML = `<div class="fsmap"></div><i class="pickpin" aria-hidden="true"></i>
      <div class="fstop"><button class="ibtn" data-x aria-label="Zavřít">${icon('close', 22)}</button><div class="fst">Posuň mapu pod špendlík</div></div>
      <div class="pickbar">${home ? `<button class="btn" data-home>${icon('pin', 18)} Moje poloha</button>` : ''}<button class="btn primary" data-ok>Použít tuto polohu</button></div>`;
    document.body.appendChild(fs);
    const box = fs.querySelector('.fsmap');
    const m = L.map(box, { zoomControl: false, attributionControl: false }).setView([start.lat, start.lng], start.z || 17);
    addMapTiles(L, m, box);
    setTimeout(() => m.invalidateSize(), 60);
    let done = false;
    const finish = (v, fromPop) => {
      if (done) return; done = true;
      removeEventListener('popstate', onPop);
      fs.classList.add('out');
      setTimeout(() => { m.remove(); fs.remove(); }, 200);
      if (!fromPop) history.back();
      resolve(v);
    };
    const onPop = () => finish(null, true);
    history.pushState({ kdePick: 1 }, '');
    addEventListener('popstate', onPop);
    fs.querySelector('[data-x]').onclick = () => finish(null);
    fs.querySelector('[data-ok]').onclick = () => { const c = m.getCenter(); finish({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) }); };
    const h = fs.querySelector('[data-home]');
    if (h) h.onclick = () => m.setView([home.lat, home.lng], Math.max(m.getZoom(), 16));
  });
}
const gplace = (c) => `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;
const gmaps = (c) => c.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.place || '')}`;

// Zahřátí: stáhne knihovnu serverových funkcí a probudí nearbyPlaces, ať je check-in hned (nejvýš 1× za 10 min).
let warmedAt = 0;
function warmNearby() {
  if (Date.now() - warmedAt < 600000) return;
  warmedAt = Date.now();
  callFunction('nearbyPlaces', { ping: 1 }).catch(() => {});
}
setTimeout(warmNearby, 4000);   // i po startu – check-in jde otevřít i z plusu na jiné záložce

export function render(root, { tab = 'feed', openNew = false, place = '' }) {
  warmNearby();
  if (place && KNOWN_PLACES[place]) { const [lat, lng] = KNOWN_PLACES[place].split(',').map(Number); wantPlace = { lat, lng, key: place }; }
  const me = myName();
  let real = [], test = [], limited = [], week = [], comments = {}, open = new Set(), map = null, markers = null, alive = true;
  let lim = 60, feedUnsub = null, more = true;
  const unsubs = [];

  root.innerHTML = `<div class="screen">
    <div class="top"><div><div class="h1">Kde jsi?</div><div class="sub">check-iny party</div></div>
      <div style="display:flex;gap:8px"><button class="ibtn" data-bell aria-label="Upozornění na check-iny">${icon('bellOff', 22)}</button>
      <button class="ibtn on" data-new aria-label="Nový check-in">${icon('pin')}</button></div></div>
    <div class="seg" role="tablist">
      <button role="tab" class="${tab === 'feed' ? 'on' : ''}" data-tab="#/kde">Feed</button>
      <button role="tab" class="${tab === 'mapa' ? 'on' : ''}" data-tab="#/kde/mapa">Mapa</button>
      <button role="tab" class="${tab === 'mista' ? 'on' : ''}" data-tab="#/kde/mista">Místa</button>
    </div>
    <div class="cifilt" data-filt ${tab === 'mista' ? 'hidden' : ''}></div>
    <div class="scroll" data-body>${spinner()}</div>
    ${tabbar('kde')}
  </div>`;
  const body = root.querySelector('[data-body]');
  topButton(root.querySelector('.screen'), { aboveTabbar: true });   // po odscrollování šipka nahoru
  root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => location.replace(b.dataset.tab); });
  // Swipe doleva/doprava přepíná Feed ↔ Mapa ↔ Místa. Ne z mapy (tam se jí posouvá), ne z řádků,
  // které se posouvají do strany, a ne od úplného okraje (tam je gesto zpět).
  {
    const ORDER = ['#/kde', '#/kde/mapa', '#/kde/mista'], idx = ['feed', 'mapa', 'mista'].indexOf(tab);
    const scr = root.querySelector('.screen');
    let x0 = 0, y0 = 0, axis = null, on = false, dx = 0;
    scr.addEventListener('touchstart', (e) => {
      on = false; axis = null; dx = 0;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX < 28 || t.clientX > innerWidth - 28) return;
      if (e.target.closest('.cistrip, .ciphotos, [data-chips], .trchips, .tabbar, input, textarea, .sheet')) return;
      x0 = t.clientX; y0 = t.clientY; on = true;
    }, { passive: true });
    scr.addEventListener('touchmove', (e) => {
      if (!on) return;
      const t = e.touches[0]; dx = t.clientX - x0; const dy = t.clientY - y0;
      if (!axis) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        axis = Math.abs(dx) > Math.abs(dy) * 1.6 ? 'x' : 'y';
        if (axis === 'y') { on = false; return; }
      }
      const next = idx + (dx < 0 ? 1 : -1);
      if (e.cancelable) e.preventDefault();
      const k = next < 0 || next > 2 ? 0.15 : 0.4;   // na krajích jen lehký odpor
      body.style.transition = 'none';
      body.style.transform = `translateX(${dx * k}px)`;
    }, { passive: false });
    const end = () => {
      if (!on) return; on = false;
      const next = idx + (dx < 0 ? 1 : -1);
      if (axis === 'x' && Math.abs(dx) > 70 && next >= 0 && next <= 2) { location.replace(ORDER[next]); return; }
      body.style.transition = 'transform .2s ease'; body.style.transform = '';
    };
    scr.addEventListener('touchend', end);
    scr.addEventListener('touchcancel', end);
  }
  root.querySelector('[data-new]').onclick = () => newCheckin();

  // Zvoneček: upozornění na nové check-iny a reakce na ty tvoje (settings/placeCheckins,
  // stejné nastavení jako ve staré aplikaci). Zapnuté má každý s notifikacemi; zvonečkem je jde vypnout
  // (enabled[jméno] = false), chybějící záznam = zapnuto.
  let bellOn = true;
  const bellBtn = root.querySelector('[data-bell]');
  const drawBell = () => { bellBtn.innerHTML = icon(bellOn ? 'bell2' : 'bellOff', 22); bellBtn.classList.toggle('on', bellOn); bellBtn.setAttribute('aria-pressed', String(bellOn)); };
  unsubs.push(onSnapshot(doc(db, 'settings', 'placeCheckins'), (d) => { bellOn = ((d.exists() && d.data().enabled) || {})[me] !== false; drawBell(); }, () => {}));
  bellBtn.onclick = async () => {
    const on = !bellOn;
    try {
      await setDoc(doc(db, 'settings', 'placeCheckins'), { enabled: { [me]: on } }, { merge: true });
      toast(on ? 'Upozornění na check-iny zapnutá 🔔' : 'Upozornění na check-iny vypnutá');
    } catch (x) { console.error(x); toast('Nastavení se nepodařilo uložit.'); }
  };

  // Sloučený seznam: volné check-iny + „Jsem na místě“ u akcí (events/{id}/checkins).
  // Volný check-in spojený s akcí (eventId) nahradí odpovídající check-in u akce, ať není dvakrát.
  let evCis = [];
  const byTime = (a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0);
  const all = () => {
    // omezené check-iny se načítají celé — do Feedu jen ty, které spadají do načteného úseku
    const oldest = more && real.length ? Math.min(...real.map((c) => toDate(c.at)?.getTime() || 0)) : 0;
    const free = [...real, ...test, ...limited.filter((c) => (toDate(c.at)?.getTime() || 0) >= oldest)];
    const linked = new Set(free.filter((c) => c.eventId).map((c) => c.eventId + '|' + c.user));
    const ev = evCis.filter((c) => !linked.has(c.eventId + '|' + c.user) && (toDate(c.at)?.getTime() || 0) >= oldest);
    return [...free, ...ev].sort(byTime);
  };

  // ---------- filtry ----------
  let fk = 'all', who = new Set(), q = '', trs = new Set();
  const FCH = [['all', 'Vše'], ['now', '🟢 Teď'], ['today', 'Dnes'], ['week', 'Týden'], ['ev', '🎉 Na akcích'], ['ph', '📷 S fotkou'], ['me', 'Já']];
  const nq = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pass = (c, list) => {
    const t = toDate(c.at), dd = t ? dayDiff(t, new Date()) : 99;
    if (fk === 'now' && !isActive(c, list)) return false;
    if (fk === 'today' && dd !== 0) return false;
    if (fk === 'week' && dd > 6) return false;
    if (fk === 'ev' && !(c._kind === 'ev' || c.eventId)) return false;
    if (fk === 'ph' && !c.photo) return false;
    if (fk === 'me' && c.user !== me) return false;
    if (who.size && !who.has(c.user)) return false;
    if (trs.size && !trs.has(c.transport)) return false;
    if (q && !nq(`${c.place || ''} ${c.eventTitle || ''} ${c.note || ''}`).includes(nq(q))) return false;
    return true;
  };
  const filtered = () => { const l = all(); return l.filter((c) => pass(c, l)); };
  const filtEl = root.querySelector('[data-filt]');
  function drawFilters() {
    const wl = who.size ? (who.size === 1 ? '👤 ' + [...who][0] : `👤 ${who.size} lidi`) : '👤 Kdo ▾';
    const chips = filtEl.querySelector('[data-chips]');
    const tl = trs.size === 1 ? trIcon([...trs][0], 15) + esc((TRANSPORT.find((t) => t[0] === [...trs][0]) || [])[1] || '') : trs.size ? `${trIcon('kolo', 15)}${trs.size}×` : `${trIcon('kolo', 15)}Doprava ▾`;
    const html = FCH.map(([k, t]) => `<button class="${fk === k ? 'on' : ''}" data-fk="${k}">${t}</button>`).join('') + `<button class="${who.size ? 'on' : ''}" data-who>${esc(wl)}</button><button class="${trs.size ? 'on' : ''}" data-trf>${tl}</button>`;
    if (chips) { chips.innerHTML = html; return; }
    filtEl.innerHTML = `<div class="cichips" data-chips>${html}</div>`;
  }
  // Hledání místa nebo akce: potažením Feedu/Mapy dolů (jako na Akcích).
  const ps = tab === 'mista' ? null : pullSearch({ scroll: body, before: filtEl, placeholder: 'Hledat místo nebo akci', skip: '.cimap, .leaflet-container', onQuery: (v) => { q = v; draw(); } });
  filtEl.addEventListener('click', (e) => {
    const k = e.target.closest('[data-fk]');
    if (k) { fk = k.dataset.fk; drawFilters(); draw(); return; }
    if (e.target.closest('[data-who]')) whoSheet();
    if (e.target.closest('[data-trf]')) trSheet();
  });
  function trSheet() {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    const drawS = () => { bd.querySelector('[data-tl]').innerHTML = TRANSPORT.map(([k, l]) => `<button class="${trs.has(k) ? 'on' : ''}" data-t="${k}">${trIcon(k, 22)}<span>${l}</span></button>`).join(''); };
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Doprava"><div class="grab"></div><h3>Jak se tam dostali</h3><p>Vyber jeden nebo víc způsobů.</p>
      <div class="trlist" data-tl></div>
      <div style="display:flex;gap:10px;margin-top:12px"><button class="btn block" data-none>Jakkoli</button><button class="btn primary block" data-ok>Hotovo</button></div></div>`;
    drawS();
    const close = () => { bd.remove(); drawFilters(); draw(); };
    bd.addEventListener('click', (e) => {
      if (e.target === bd || e.target.closest('[data-ok]')) return close();
      if (e.target.closest('[data-none]')) { trs.clear(); return close(); }
      const t = e.target.closest('[data-t]');
      if (t) { trs.has(t.dataset.t) ? trs.delete(t.dataset.t) : trs.add(t.dataset.t); drawS(); }
    });
    document.body.appendChild(bd);
  }
  function whoSheet() {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    const names = [...new Set([...PARTY_NAMES, ...all().map((c) => c.user).filter(Boolean)])];
    const drawS = () => { bd.querySelector('[data-pp]').innerHTML = names.map((n) => `<button class="${who.has(n) ? 'on' : ''}" data-p="${esc(n)}">${avatar(n, 40)}<span>${esc(nameLabel(n))}</span></button>`).join(''); };
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Kdo"><div class="grab"></div><h3>Kdo</h3><p>Vyber jednoho nebo víc lidí.</p>
      <div class="cipp" data-pp></div>
      <div style="display:flex;gap:10px;margin-top:12px"><button class="btn block" data-none>Všichni</button><button class="btn primary block" data-ok>Hotovo</button></div></div>`;
    drawS();
    const close = () => { bd.remove(); drawFilters(); draw(); };
    bd.addEventListener('click', (e) => {
      if (e.target === bd || e.target.closest('[data-ok]')) return close();
      if (e.target.closest('[data-none]')) { who.clear(); return close(); }
      const p = e.target.closest('[data-p]');
      if (p) { who.has(p.dataset.p) ? who.delete(p.dataset.p) : who.add(p.dataset.p); drawS(); }
    });
    document.body.appendChild(bd);
  }

  // ---------- Feed ----------
  function card(c) {
    if (c._kind === 'ev') return evCard(c);
    const mine = c.user === me;
    const w = canWriteCi(c);
    const active = isActive(c, all());
    const ended = toDate(c.endedAt);
    const em = Object.entries(c.emojis || {});
    const emCount = {};
    em.forEach(([, e]) => { emCount[e] = (emCount[e] || 0) + 1; });
    const cs = comments[c.id];
    return `<div class="ci" data-ci="${esc(c.id)}">
      <div class="cihead"><span data-profile="${esc(c.user || '')}">${avTr(c, 36)}</span>
        <div style="min-width:0;flex:1"><div class="t"><span data-profile="${esc(c.user || '')}">${esc(nameLabel(c.user || '?'))}</span>${isTestDoc(c) ? ' <span class="pill test" style="height:18px;font-size:10px">test</span>' : ''}${active ? ' <span class="cinow">právě tady</span>' : ''}</div><div class="s">${esc(when(c.at))}${c.transport && TR_PATH[c.transport] ? ` · <span class="trtxt">${trIcon(c.transport, 14)}${esc(trText(c.transport))}</span>` : ''}${ended && ended - toDate(c.at) < MAX_ACTIVE ? ` · ${gx(c.user, 'odešel', 'odešla')} ${esc(fmtTime(ended))}` : ''}${c.editedAt ? ' · upraveno' : ''}${visTag(c, me)}</div></div>
        ${c.lat != null && c.lng != null
          ? `<a class="cimaplink" href="${esc(gplace(c))}" target="_blank" rel="noopener" aria-label="Otevřít v Google Mapách">${miniMap(+c.lat, +c.lng)}</a>`
          : `<a class="ibtn ghost" href="${esc(gmaps(c))}" target="_blank" rel="noopener" aria-label="Najít v Google Mapách">${icon('pin', 18)}</a>`}
      </div>
      ${c.eventId ? `<a class="cievb" href="#/akce/${encodeURIComponent(c.eventId)}">🎉 ${esc(c.eventTitle || 'akce')} ›</a>` : ''}
      <div class="ciplace">${esc(c.place || '')}</div>
      ${c.note ? `<div class="cinote">${esc(c.note)}</div>` : ''}
      ${photoStrip(c)}
      ${(c.coming || []).length || (c.near || []).length ? `<div class="cippl">
        ${(c.coming || []).length ? `<span>🚶 Přijde: ${esc(c.coming.map(nameLabel).join(', '))}</span>` : ''}
        ${(c.near || []).length ? `<span>📍 Poblíž: ${esc(c.near.map(nameLabel).join(', '))}</span>` : ''}</div>` : ''}
      <div class="ciact">
        ${!mine && active ? `<button class="pill ${(c.coming || []).includes(me) ? 'go' : ''}" data-act="coming" ${w ? '' : 'disabled'}>Přijdu taky</button>
          <button class="pill ${(c.near || []).includes(me) ? 'go' : ''}" data-act="near" ${w ? '' : 'disabled'}>Jsem poblíž</button>` : ''}
        <span class="ciem">${Object.entries(emCount).sort((a, b) => b[1] - a[1]).map(([e, n]) => `<span>${emo(e, 18)}${n > 1 ? `<small>${n}</small>` : ''}</span>`).join('')}</span>
        ${w ? `<button class="pill" data-act="emoji" aria-label="Reakce">${(c.emojis || {})[me] ? emo(c.emojis[me], 16) : '🙂'}</button>` : ''}
        <button class="pill" data-act="com">${icon('chat', 14)} ${c.commentCount || (cs ? cs.length : 0) || ''}</button>
        ${mine && w ? `<button class="pill" data-act="edit" aria-label="Upravit">${icon('edit', 14)}</button><button class="pill" data-act="del" aria-label="Smazat">${icon('trash', 14)}</button>` : ''}
      </div>
      ${seenRow(c)}
      ${open.has(c.id) ? `<div class="cicoms">${cs ? (cs.length ? cs.map((m) => `<div class="com"><span data-profile="${esc(m.user || '')}">${avatar(m.user || '?', 26)}</span><div class="bub"><b style="font-size:12px" data-profile="${esc(m.user || '')}">${esc(nameLabel(m.user || '?'))}</b><div>${esc(m.text || '')}</div><div class="ts">${esc(when(m.at))}</div></div></div>`).join('') : '<div class="sub">Zatím bez komentářů.</div>') : spinner()}
        ${w ? `<form class="inrow" data-cform style="margin-top:8px"><input class="input" name="t" placeholder="Komentář" maxlength="300" autocomplete="off"><button class="ibtn" aria-label="Odeslat">${icon('next', 20, 2.4)}</button></form>` : ''}</div>` : ''}
    </div>`;
  }

  // „Jsem na místě“ u akce bez volného check-inu: jednodušší karta s odkazem na akci.
  function evCard(c) {
    const active = isActive(c, all());
    const co = c.lat != null ? c : placeCoords(c.place);
    return `<div class="ci" data-ci="${esc(c.id)}">
      <div class="cihead"><span data-profile="${esc(c.user || '')}">${avatar(c.user || '?', 36)}</span>
        <div style="min-width:0;flex:1"><div class="t"><span data-profile="${esc(c.user || '')}">${esc(nameLabel(c.user || '?'))}</span>${active ? ' <span class="cinow">právě tady</span>' : ''}</div><div class="s">${esc(when(c.at))}</div></div>
        ${co ? `<a class="cimaplink" href="${esc(gplace(co))}" target="_blank" rel="noopener" aria-label="Otevřít v Google Mapách">${miniMap(+co.lat, +co.lng)}</a>` : ''}
      </div>
      <a class="cievb" href="#/akce/${encodeURIComponent(c.eventId)}">🎉 ${esc(c.eventTitle || 'akce')} ›</a>
      ${c.place ? `<div class="ciplace">${esc(c.place.split(',')[0])}</div>` : ''}
      <div class="cinote" style="color:var(--muted)">${active ? 'Jsem na místě' : gx(c.user, 'Byl jsem tu', 'Byla jsem tu')}${c.verified ? ' · 📍 ověřeno polohou' : ''}</div>
    </div>`;
  }

  // Pruh „Teď“: kdo má právě aktuální check-in (volný i na akci), každý jednou.
  function nowStrip(list) {
    const seen = new Set(), act = [];
    list.forEach((c) => { if (!seen.has(c.user) && isActive(c, list)) { seen.add(c.user); act.push(c); } });
    if (!act.length) return '';
    return `<div class="section-h">Teď</div><div class="cistrip">${act.map((c) => {
      const onEv = c._kind === 'ev' || c.eventId;
      return `<button data-jump="${esc(c.id)}"><span class="cring${onEv ? ' ev' : ''}">${avTr(c, 38)}</span><b>${esc(nameLabel(c.user))}</b><small>${onEv ? '🎉 ' + esc(c.eventTitle || '') : esc((c.place || '').split(',')[0])}</small></button>`;
    }).join('')}</div>`;
  }

  function drawFeed() {
    const everything = all();
    const list = everything.filter((c) => pass(c, everything));
    const strip = fk === 'all' && !who.size && !trs.size && !q ? nowStrip(everything) : '';
    const fcount = fk !== 'all' || who.size || trs.size || q ? `<div class="cicnt"><span>${list.length} ${list.length === 1 ? 'check-in' : list.length >= 2 && list.length <= 4 ? 'check-iny' : 'check-inů'}</span><button data-clear>Zrušit filtry</button></div>` : '';
    if (!list.length) { body.innerHTML = fcount + `<div class="empty">${everything.length ? 'Nic neodpovídá filtrům.' : 'Zatím žádné check-iny.'}</div>`; return; }
    if (!list.length) { body.innerHTML = '<div class="empty">Zatím žádné check-iny.</div>'; return; }
    const tail = more ? '<div class="sub" style="text-align:center;padding:14px">Starší se načtou při posunu dolů…</div>' : '<div class="sub" style="text-align:center;padding:14px">To je všechno 🐌</div>';
    let html = fcount + strip, lastDay = null;
    for (const c of list) {
      const d = toDate(c.at) || new Date(0);
      if (!lastDay || !sameDay(d, lastDay)) {
        const dd = dayDiff(d, new Date());
        html += `<div class="section-h">${dd === 0 ? 'Dnes' : dd === 1 ? 'Včera' : `${DAYS_FULL[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`}</div>`;
        lastDay = d;
      }
      html += card(c);
    }
    body.innerHTML = html + tail;
    watchSeen();
  }
  // Zobrazení ve Feedu: karta aspoň z 60 % vidět 1,2 s (a aplikace v popředí).
  let seenObs = null;
  const seenTimers = new Map();
  function watchSeen() {
    if (!('IntersectionObserver' in window)) return;
    if (!seenObs) {
      seenObs = new IntersectionObserver((ents) => ents.forEach((en) => {
        const id = en.target.dataset.ci;
        if (en.isIntersecting && en.intersectionRatio >= 0.6) {
          if (!seenTimers.has(id)) seenTimers.set(id, setTimeout(() => {
            seenTimers.delete(id);
            if (document.hidden || !alive) return;
            markSeen(all().find((x) => x.id === id), me);
          }, 1200));
        } else if (seenTimers.has(id)) { clearTimeout(seenTimers.get(id)); seenTimers.delete(id); }
      }), { threshold: [0, 0.6] });
      unsubs.push(() => { seenObs.disconnect(); seenTimers.forEach((t) => clearTimeout(t)); });
    }
    seenObs.disconnect();
    body.querySelectorAll('.ci[data-ci]').forEach((el) => seenObs.observe(el));
  }

  body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-clear]')) { fk = 'all'; who.clear(); trs.clear(); q = ''; if (ps) ps.close(); drawFilters(); draw(); return; }
    const j = e.target.closest('[data-jump]');
    if (j) {
      const t = body.querySelector(`[data-ci="${CSS.escape(j.dataset.jump)}"]`);
      if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
      return;
    }
    const el = e.target.closest('[data-ci]');
    if (!el) return;
    const c = all().find((x) => x.id === el.dataset.ci);
    if (!c || c._kind === 'ev') return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'com') {
      open.has(c.id) ? open.delete(c.id) : open.add(c.id);
      if (open.has(c.id) && !comments[c.id]) {
        unsubs.push(onSnapshot(query(collection(db, colOf(c), c.id, comCol(colOf(c))), orderBy('at', 'asc')), (s) => {
          comments[c.id] = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (alive) drawFeed();
        }, () => { comments[c.id] = []; drawFeed(); }));
      }
      drawFeed();
      return;
    }
    if (!act) { if (!e.target.closest('a,button,form,input,.cicoms,[data-profile]')) location.hash = '#/kde/c/' + encodeURIComponent(c.id); return; }
    await ciAction(c, act, me);
  });
  body.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-cform]');
    if (!f) return;
    e.preventDefault();
    const c = all().find((x) => x.id === f.closest('[data-ci]').dataset.ci);
    const text = f.t.value.trim();
    if (!c || !text) return;
    f.t.value = '';
    if (!await sendComment(c, me, text)) f.t.value = text;
  });

  // ---------- Mapa ----------
  async function drawMap() {
    if (!body.querySelector('.cimap')) {
      body.innerHTML = '<div class="cimap mprev" role="button" aria-label="Otevřít mapu přes celou obrazovku"><span class="mpexp">⤢ Celá mapa</span></div><div class="note" style="margin-top:8px">Check-iny za posledních 7 dní · klepnutím otevřeš mapu přes celou obrazovku</div>';
      try {
        const L = await loadLeaflet();
        if (!alive) return;
        // Náhled v kartě je jen obrázek (nejde posouvat), aby přes něj šlo swipovat mezi záložkami.
        // Klepnutím se otevře mapa přes celou obrazovku.
        const box = body.querySelector('.cimap');
        map = L.map(box, { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false }).setView([49.43, 16.62], 11);
        addTiles(L, map, box);
        markers = L.layerGroup().addTo(map);
        box.addEventListener('click', (e) => {
          const kp = e.target.closest('[data-kp]');
          if (kp) { goToPlace(kp.dataset.kp); return; }
          if (!e.target.closest('a')) openBigMap();
        });
      } catch (x) { body.innerHTML = '<div class="empty">Mapu se nepodařilo načíst.</div>'; return; }
    }
    if (!map || !window.L) return;
    const L = window.L;
    markers.clearLayers();
    const wk = Date.now() - 7 * 86400000;
    const evWeek = evCis.filter((c) => (toDate(c.at)?.getTime() || 0) >= wk).map((c) => { const co = c.lat != null ? c : placeCoords(c.place); return co ? { ...c, lat: +co.lat, lng: +co.lng } : null; }).filter(Boolean);
    const both = [...week, ...limited.filter((c) => (toDate(c.at)?.getTime() || 0) >= wk), ...evWeek].sort(byTime);
    const pts = both.filter((c) => c.lat != null && c.lng != null && pass(c, both));
    const seen = new Set();
    pts.forEach((c) => {
      const key = c.user + '|' + c.lat.toFixed(4) + '|' + c.lng.toFixed(4);
      if (seen.has(key)) return;
      seen.add(key);
      L.marker([c.lat, c.lng], { interactive: false, icon: L.divIcon({ className: 'cipin', html: `${avatar(c.user || '?', 30)}`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(markers);
    });
    // Známá místa: čitelný popisek, klepnutím rovnou do Míst.
    Object.entries(KNOWN_PLACES).forEach(([k, v]) => {
      const [lat, lng] = v.split(',').map(Number);
      L.marker([lat, lng], { interactive: false, zIndexOffset: -100, icon: L.divIcon({ className: 'kpin', html: `<span data-kp="${lat},${lng},${k}">🐌 ${esc(KNOWN_LABELS[k] || k)}${mayorOf(k) && mayorOf(k).mayor ? ` · 🪶 ${esc(mayorOf(k).mayor)}` : ''}</span>`, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(markers);
    });
    mapPts = pts;
    if (!pts.length && !map._fitted) { map.setView([49.43, 16.62], 11); }
    if (pts.length && !map._fitted) { map.fitBounds(pts.map((c) => [c.lat, c.lng]), { padding: [30, 30], maxZoom: 14 }); map._fitted = true; }
    setTimeout(() => map.invalidateSize(), 50);
  }

  const addTiles = addMapTiles;
  // Mapa přes celou obrazovku: posouvání, přiblížení, klepnutí na člověka ukáže check-in.
  // Zavře se křížkem nebo gestem zpět.
  let mapPts = [];
  function openBigMap() {
    const L = window.L;
    if (!L || document.querySelector('.cimapfs')) return;
    const fs = document.createElement('div');
    fs.className = 'cimapfs';
    fs.innerHTML = `<div class="fsmap"></div><div class="fstop"><button class="ibtn" data-x aria-label="Zavřít mapu">${icon('close', 22)}</button><div class="fst">Check-iny · 7 dní</div></div>`;
    document.body.appendChild(fs);
    const box = fs.querySelector('.fsmap');
    const big = L.map(box, { zoomControl: false, attributionControl: false });
    addTiles(L, big, box);
    big.fitBounds(map.getBounds());
    const seen = new Set();
    mapPts.forEach((c) => {
      const key = c.user + '|' + c.lat.toFixed(4) + '|' + c.lng.toFixed(4);
      if (seen.has(key)) return;
      seen.add(key);
      const m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'cipin', html: `${avatar(c.user || '?', 36)}`, iconSize: [36, 36], iconAnchor: [18, 18] }) });
      const open = c._kind === 'ev' ? '' : `<br><a href="#/kde/c/${encodeURIComponent(c.id)}" data-fsgo>Otevřít check-in ›</a>`;
      m.bindPopup(`<b>${esc(nameLabel(c.user))}</b><br>${c._kind === 'ev' || c.eventId ? '🎉 ' + esc(c.eventTitle || '') + '<br>' : ''}${esc((c.place || '').split(',')[0])}<br><small>${esc(when(c.at))}</small>${open}`);
      m.addTo(big);
    });
    // Známá místa: kdo je tam teď, kdo naposledy, letošní statistika.
    knownStats().then((st) => {
      if (closed) return;
      st.forEach((k) => {
        const m = L.marker([k.lat, k.lng], { zIndexOffset: -100, icon: L.divIcon({ className: 'kpin', html: `<span>🐌 ${esc(k.label)}${mayorOf(k.key) && mayorOf(k.key).mayor ? ` · 🪶 ${esc(mayorOf(k.key).mayor)}` : ''}</span>`, iconSize: [0, 0], iconAnchor: [0, 0] }) });
        m.bindPopup(`<div class="kpop"><b>${esc(k.label)}</b>
          ${k.now.length ? `<div class="kprow">${faces(k.now, 4)}<span>teď ${esc(joinNames(k.now))}</span></div>` : ''}
          ${k.last ? `<div class="kprow"><span>naposledy ${esc(nameLabel(k.last.user))} · ${esc(when(k.last.at))}</span></div>` : '<div class="kprow"><span>letos tu zatím nikdo nebyl</span></div>'}
          ${k.count ? `<div class="kprow"><span>letos ${k.count}× check-in${k.top ? ` · nejčastěji ${esc(k.top)}` : ''}</span></div>` : ''}
          ${mayorBlock(k.key, esc)}
          <button class="kpgo" data-kpgo="${k.lat},${k.lng},${k.key}">Zobrazit v Místech ›</button></div>`);
        m.addTo(big);
      });
    }).catch(() => {});
    setTimeout(() => big.invalidateSize(), 60);
    let closed = false;
    const close = (fromPop) => {
      if (closed) return; closed = true;
      removeEventListener('popstate', onPop);
      fs.classList.add('out');
      setTimeout(() => { big.remove(); fs.remove(); }, 200);
      if (!fromPop) history.back();
    };
    const onPop = () => close(true);
    history.pushState({ kdeMap: 1 }, '');
    addEventListener('popstate', onPop);
    fs.querySelector('[data-x]').onclick = () => close(false);
    fs.addEventListener('click', (e) => {
      if (e.target.closest('[data-fsgo]')) { closed = true; removeEventListener('popstate', onPop); fs.remove(); }
      const kg = e.target.closest('[data-kpgo]');
      if (kg) { closed = true; removeEventListener('popstate', onPop); big.remove(); fs.remove(); history.back(); setTimeout(() => goToPlace(kg.dataset.kpgo), 260); }
    });
    cleanupBig = () => { if (!closed) { closed = true; removeEventListener('popstate', onPop); big.remove(); fs.remove(); } };
  }
  let cleanupBig = null;
  // Přechod ze známého místa na mapě do záložky Místa – rovnou rozbalené a odscrollované.
  function goToPlace(ll) {
    const [lat, lng, key] = ll.split(',');
    wantPlace = { lat: +lat, lng: +lng, key: key || '' };
    location.replace('#/kde/mista');
  }
  // Statistika známých míst za letošní rok (check-iny do 500 m od místa), načte se jednou.
  let kStats = null;
  function knownStats() {
    if (kStats) return kStats;
    const since = new Date(new Date().getFullYear(), 0, 1).toISOString();
    kStats = Promise.all([
      getDocs(query(collection(db, 'placeCheckins'), where('at', '>=', since))).then((x) => x.docs.map((d) => d.data())).catch(() => []),
      Promise.resolve(limited.filter((c) => (c.at || '') >= since))
    ]).then(([a, b]) => {
      const list = [...a, ...b].map((c) => { const co = c.lat != null ? { lat: +c.lat, lng: +c.lng } : placeCoords(c.place); return co ? { ...c, co } : null; }).filter(Boolean)
        .sort((x, y) => ((y.at || '') > (x.at || '') ? 1 : -1));
      return Object.entries(KNOWN_PLACES).map(([k, v]) => {
        const [lat, lng] = v.split(',').map(Number);
        const here = list.filter((c) => distM(c.co, { lat, lng }) <= NEAR_M);
        const lastBy = new Map();
        list.forEach((c) => { if (!lastBy.has(c.user)) lastBy.set(c.user, c); });   // poslední check-in každého
        const now = [...lastBy.values()].filter((c) => ciLive(c) && distM(c.co, { lat, lng }) <= NEAR_M).map((c) => c.user);
        const cnt = {};
        here.forEach((c) => { cnt[c.user] = (cnt[c.user] || 0) + 1; });
        const top = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0];
        return { key: k, label: KNOWN_LABELS[k] || k, lat, lng, now, last: here[0] || null, count: here.length, top: top ? top[0] : '' };
      });
    });
    return kStats;
  }

  // ---------- Místa: kde se parta nejčastěji schází (z posledních check-inů) ----------
  let allPlaces = null, placesOpen = null, myPos = null;
  async function drawPlaces() {
    if (!allPlaces) {
      body.innerHTML = spinner();
      try {
        const s = await getDocs(query(collection(db, 'placeCheckins'), orderBy('at', 'desc'), limit(1000)));
        allPlaces = [...s.docs.map((d) => ({ id: d.id, ...d.data() })), ...limited].sort((a, b) => ((b.at || '') > (a.at || '') ? 1 : -1));
      } catch (e) { body.innerHTML = '<div class="empty">Místa se nepodařilo načíst.</div>'; return; }
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => { myPos = { lat: p.coords.latitude, lng: p.coords.longitude }; if (alive && tab === 'mista') drawPlaces(); }, () => {}, { timeout: 8000, maximumAge: 300000 });
    }
    const dist = (a, b) => { const R = 6371000, t = (x) => x * Math.PI / 180; const h = Math.sin(t(b.lat - a.lat) / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(t(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
    const nk = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const byName = new Map(), groups = [];
    // Naše známá místa (Bouda, Hastrman, Funibrouk, Sjíždění) = jedna položka bez ohledu na to,
    // jak kdo check-in pojmenoval („Na Boudě“, „Bouda“…): rozhoduje poloha do 500 m,
    // u check-inu bez polohy název, který místo jasně označuje.
    const KN = Object.entries(KNOWN_PLACES).map(([kk, v]) => { const [lat, lng] = v.split(',').map(Number); return { kk, lat, lng }; });
    const knownGroups = new Map();
    allPlaces.filter((d) => d.place).forEach((d) => {
      const hasC0 = typeof d.lat === 'number' && typeof d.lng === 'number';
      const co = hasC0 ? d : placeCoords(d.place);
      const byNm = { boud: 'bouda', hastrman: 'hastrman', funibrouk: 'funibrouk', sjizd: 'sjizdeni' };
      const nmKey = (Object.entries(byNm).find(([re]) => nk(d.place).includes(re)) || [])[1];
      // Bez polohy rozhoduje název; s polohou do 500 m, nebo název + do 2 km (nepřesné GPS).
      const nmPlace = nmKey ? KN.find((x) => x.kk === nmKey) : null;
      const kn = !hasC0 ? nmPlace : (co && KN.find((x) => dist(x, co) <= NEAR_M)) || (nmPlace && dist(nmPlace, co) <= 2000 ? nmPlace : null);
      if (kn) {
        let g = knownGroups.get(kn.kk);
        if (!g) { g = { key: 'known|' + kn.kk, name: KNOWN_LABELS[kn.kk] || d.place, lat: kn.lat, lng: kn.lng, items: [] }; knownGroups.set(kn.kk, g); groups.push(g); }
        g.items.push(d);
        return;
      }
      const k = nk(d.place);
      if (!byName.has(k)) byName.set(k, []);
      const list = byName.get(k);
      const hasC = typeof d.lat === 'number' && typeof d.lng === 'number';
      let g = hasC ? (list.find((x) => x.lat != null && dist(x, d) < 500) || list.find((x) => x.lat == null)) : (list.find((x) => x.lat == null) || list[0]);
      if (!g) { g = { key: k + '|' + (hasC ? d.lat.toFixed(3) + ',' + d.lng.toFixed(3) : ''), name: d.place, lat: hasC ? d.lat : null, lng: hasC ? d.lng : null, items: [] }; list.push(g); groups.push(g); }
      else if (g.lat == null && hasC) { g.lat = d.lat; g.lng = d.lng; }
      g.items.push(d);
    });
    groups.forEach((g) => { const c = {}; g.items.forEach((d) => { c[d.user] = (c[d.user] || 0) + 1; }); g.people = Object.entries(c).sort((a, b) => b[1] - a[1]); });
    groups.sort((a, b) => (b.items.length - a.items.length) || ((b.items[0].at || '') > (a.items[0].at || '') ? 1 : -1));
    if (!groups.length) { body.innerHTML = '<div class="empty">Zatím žádná místa. Po prvním check-inu se tu objeví.</div>'; return; }
    let scrollTo = null;
    if (wantPlace) {
      const w = wantPlace; wantPlace = null;
      const g = groups.filter((x) => x.lat != null && dist(x, w) <= NEAR_M).sort((a, b) => b.items.length - a.items.length)[0];
      if (g) { placesOpen = g.key; scrollTo = g.key; } else toast(w.key ? 'Tady zatím za poslední dobu nikdo check-in neudělal.' : 'Tady zatím nikdo check-in neudělal.');
    }
    const knownKeyOf = (g) => g.lat == null ? '' : (Object.entries(KNOWN_PLACES).find(([, v]) => { const [la, ln] = v.split(',').map(Number); return dist(g, { lat: la, lng: ln }) <= NEAR_M; }) || [''])[0];
    const fmtD = (m) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km';
    // Mřížka čtvercových karet (2 vedle sebe); otevřená karta se roztáhne přes celou šířku s detailem.
    body.innerHTML = `<div class="places plgrid">${groups.map((g) => {
      const op = placesOpen === g.key;
      const kk = knownKeyOf(g), may = kk && mayorOf(kk) && mayorOf(kk).mayor;
      const ph = (kk && PLACE_IMG[kk]) || (g.items.find((d) => d.photo) || {}).photo;   // naše místa mají vlastní fotku
      const ppl = g.people.slice(0, 4).map(([n]) => `<span data-profile="${esc(n)}">${avatar(n, 24)}</span>`).join('') + (g.people.length > 4 ? `<i>+${g.people.length - 4}</i>` : '');
      const meta = `${esc(when(g.items[0].at))}${myPos && g.lat != null ? ' · ' + fmtD(dist(myPos, g)) : ''}`;
      return `<div class="pl plc${op ? ' open' : ''}${ph ? ' hasph' : ''}${kk ? ' known' : ''}">
        <button class="pl-h" data-pg="${esc(g.key)}"${ph ? ` style="background-image:url('${esc(ph)}')"` : ''}>
          ${ph ? '' : `<span class="plc-ico" aria-hidden="true">${kk ? '🐌' : '📍'}</span>`}
          <span class="plc-n">${g.items.length}×</span>
          ${may ? `<span class="plc-m">🪶 ${esc(mayorOf(kk).mayor)}</span>` : ''}
          <span class="plc-b"><b>${esc(g.name)}</b><small>${meta}</small><span class="plc-p">${ppl}</span></span>
        </button>
        ${op && g.lat != null ? `<a class="plc-go" href="${esc(gplace(g))}" target="_blank" rel="noopener" aria-label="Otevřít v mapách">${icon('pin', 26)}</a>` : ''}
        ${op && kk ? mayorTrophy(kk, esc) : ''}
        ${op ? `<div class="pl-d">
          ${(() => { const its = g.items.slice(0, 20), anyPh = its.some((d) => d.photo); return its.map((d) => `<div class="pl-r"><span class="pl-av" data-profile="${esc(d.user || '')}">${avatar(d.user || '?', 26)}</span><span class="pl-nm"><b data-profile="${esc(d.user || '')}">${esc(nameLabel(d.user || '?'))}</b>${d.note ? `<small>„${esc(d.note)}“</small>` : ''}</span>${anyPh ? (d.photo ? `<img class="pl-ph" src="${esc(d.photo)}" alt="" loading="lazy">` : '<span class="pl-ph"></span>') : ''}<small class="pl-dt">${esc(when(d.at))}</small></div>`).join(''); })()}
          ${g.items.length > 20 ? `<div class="sub">…a ${g.items.length - 20} starších</div>` : ''}</div>` : ''}
      </div>`;
    }).join('')}</div>`;
    if (scrollTo) {
      const el = [...body.querySelectorAll('[data-pg]')].find((x) => x.dataset.pg === scrollTo);
      if (el) setTimeout(() => { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.closest('.pl').classList.add('plflash'); }, 120);
    }
  }
  body.addEventListener('click', (e) => {
    const g = e.target.closest('[data-pg]');
    if (g && e.target.closest('[data-profile]')) return;
    if (g && tab === 'mista') {
      const key = g.dataset.pg;
      placesOpen = placesOpen === key ? null : key; drawPlaces();
      // Otevřené místo vždy začíná nahoře na obrazovce (i když bylo předtím níž nebo jiné bylo otevřené).
      if (placesOpen) {
        const el = [...body.querySelectorAll('[data-pg]')].find((x) => x.dataset.pg === key);
        if (el) requestAnimationFrame(() => el.closest('.pl').scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
  });

  let placesStarted = false;
  const draw = () => { if (!alive) return; if (tab === 'mista') { if (!placesStarted) { placesStarted = true; drawPlaces(); } return; } tab === 'mapa' ? drawMap() : drawFeed(); };

  // Feed: všechny check-iny — načítají se po 60, další při posunu dolů.
  const subFeed = () => {
    if (feedUnsub) feedUnsub();
    feedUnsub = onSnapshot(query(collection(db, 'placeCheckins'), orderBy('at', 'desc'), limit(lim)), (s) => {
      real = s.docs.map((d) => ({ id: d.id, _col: 'placeCheckins', ...d.data() }));
      more = s.docs.length >= lim;
      draw();
    }, (err) => { console.error('Check-iny:', err); real = []; draw(); });
  };
  subFeed();
  unsubs.push(() => feedUnsub && feedUnsub());
  const onScroll = () => {
    if (tab !== 'feed' || !more) return;
    if (window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 900) { more = false; lim += 60; subFeed(); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  unsubs.push(() => window.removeEventListener('scroll', onScroll));
  const onMayors = () => { if (!alive) return; if (tab === 'mapa') drawMap(); else if (tab === 'mista' && allPlaces) drawPlaces(); };
  window.addEventListener('mayorschange', onMayors);
  unsubs.push(() => window.removeEventListener('mayorschange', onMayors));
  // „Jsem na místě“ u všech akcí (malá sbírka — jeden záznam na člověka a akci).
  let evList = events.list;
  const mapEv = (d) => {
    const path = d.ref.path.split('/');
    if (path[0] !== 'events') return null;
    const x = d.data(), ev = evList.find((e) => e.id === path[1]);
    return { id: 'ev:' + path[1] + ':' + d.id, _kind: 'ev', eventId: path[1], ev, user: x.user || d.id, at: x.at, verified: !!x.verified,
      eventTitle: x.eventTitle || (ev && ev.title) || 'akce', place: (ev && ev.place) || '', lat: x.lat ?? null, lng: x.lng ?? null };
  };
  let evDocs = [];
  const remapEv = () => { evCis = evDocs.map(mapEv).filter(Boolean); };
  unsubs.push(onSnapshot(collectionGroup(db, 'checkins'), (s) => { evDocs = s.docs; remapEv(); draw(); }, () => {}));
  unsubs.push(watchEvents((e) => { evList = e.list; remapEv(); }));

  // Mapa: check-iny za posledních 7 dní.
  unsubs.push(onSnapshot(query(collection(db, 'placeCheckins'), where('at', '>=', new Date(Date.now() - 7 * 86400000).toISOString()), orderBy('at', 'desc')), (s) => {
    week = s.docs.map((d) => ({ id: d.id, _col: 'placeCheckins', ...d.data() }));
    if (tab === 'mapa') draw();
  }, () => {}));
  if (LIVE && me) unsubs.push(onSnapshot(myLimited(me), (s) => {
    limited = s.docs.map((d) => ({ id: d.id, _col: LIMC, ...d.data() }));
    draw();
  }, (err) => console.error('Omezené check-iny:', err)));
  if (!LIVE) unsubs.push(onSnapshot(query(collection(db, 'v2_checkins'), orderBy('at', 'desc'), limit(30)), (s) => {
    test = s.docs.map((d) => ({ id: d.id, _col: 'v2_checkins', ...d.data() })); draw();
  }, () => {}));

  if (tab !== 'mista') drawFilters();
  // #/kde/novy nesmí zůstat v historii — návrat (šipkou i gestem) by otevřel formulář znovu.
  if (openNew) { history.replaceState(history.state, '', '#/kde'); setTimeout(newCheckin, 50); }
  return () => { alive = false; unsubs.forEach((u) => u()); if (map) map.remove(); if (cleanupBig) cleanupBig(); };
}

// ---------- nový check-in (stejně jako ve staré aplikaci) ----------
// Tvoje místa: nejčastější a nejnovější z vlastních check-inů (do 6).
// Akce na check-inu (Feed i detail): Přijdu taky, Jsem poblíž, reakce, úprava, smazání.
// Vrací true, když byl check-in smazán.
async function sendComment(c, me, text) {
  try {
    const b = writeBatch(db);
    b.set(doc(collection(db, colOf(c), c.id, comCol(colOf(c)))), { user: me, text, at: new Date().toISOString() });
    b.update(doc(db, colOf(c), c.id), { commentCount: (c.commentCount || 0) + 1 });
    await b.commit();
    return true;
  } catch (x) { console.error(x); toast('Komentář se nepodařilo odeslat.'); return false; }
}
async function ciAction(c, act, me) {
  if (!canWriteCi(c)) return false;
  const ref = doc(db, colOf(c), c.id);
  try {
    if (act === 'coming' || act === 'near') {
      const arr = new Set(c[act] || []);
      const adding = !arr.has(me);
      adding ? arr.add(me) : arr.delete(me);
      const upd = { [act]: [...arr] };
      // „Jsem poblíž“ pošle autorovi i polohu (jako stará aplikace); při zrušení se smaže.
      if (act === 'near') {
        const nl = { ...(c.nearLoc || {}) };
        if (adding) {
          const pos = await new Promise((res) => navigator.geolocation
            ? navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 8000, maximumAge: 60000 })
            : res(null));
          if (pos) nl[me] = pos;
        } else delete nl[me];
        upd.nearLoc = nl;
      }
      await updateDoc(ref, upd);
    } else if (act === 'emoji') {
      const cur = (c.emojis || {})[me];
      const r = await emojiSheet({ selected: cur ? [cur] : [], title: 'Reakce na check-in' });
      if (r && r.emoji) {
        const e2 = { ...(c.emojis || {}) };
        if (e2[me] === r.emoji) delete e2[me]; else e2[me] = r.emoji;
        await updateDoc(ref, { emojis: e2 });
      }
    } else if (act === 'edit') {
      editCheckin(c);
    } else if (act === 'del') {
      if (await confirmDanger('Smazat check-in?', c.place || '')) { await deleteDoc(ref); return true; }
    }
  } catch (x) { console.error(x); toast('Nepovedlo se.'); }
  return false;
}

// ---------- Detail jednoho check-inu (#/kde/c/:id) ----------
const NAV_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.6 3.4a1 1 0 0 0-1.1-.2L3.6 10.1a1 1 0 0 0 .1 1.9l6.8 1.5 1.5 6.8a1 1 0 0 0 1.9.1l6.9-15.9a1 1 0 0 0-.2-1.1z"/></svg>';
const joinNames = (a0) => { const a = a0.map(nameLabel); return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' a ' + a[a.length - 1]; };
export function renderDetail(root, { id }) {
  const me = myName();
  let c = null, coms = null, later = false, alive = true, sending = false;
  const unsubs = [];
  root.innerHTML = `<div class="screen cid">
    <div class="top"><button class="ibtn" data-back aria-label="Zpět">${icon('back')}</button><div class="h1" style="flex:1">Check-in</div><div data-own style="display:flex;gap:8px"></div></div>
    <div class="scroll" data-body>${spinner()}</div>
    <form class="cidin" data-cform hidden><input class="input" name="t" placeholder="Napiš komentář…" maxlength="300" autocomplete="off"><button class="ibtn on" aria-label="Odeslat">${icon('next', 20, 2.4)}</button></form>
  </div>`;
  const body = root.querySelector('[data-body]'), own = root.querySelector('[data-own]'), form = root.querySelector('[data-cform]');
  // iPhone: pevně umístěné pole dole po otevření klávesnice někdy kreslí kurzor jinde → překreslit kurzor.
  const cin = form && form.querySelector('input');
  if (cin) cin.addEventListener('focus', () => setTimeout(() => { try { const n = cin.value.length; cin.setSelectionRange(n, n); } catch (e) { /* nic */ } }, 350));
  root.querySelector('[data-back]').onclick = () => {
    if (history.length > 1) history.back(); else location.replace('#/kde');
  };

  function draw() {
    if (!alive) return;
    if (!c) return;
    const mine = c.user === me, w = canWriteCi(c);
    const active = ciLive(c) && !later;
    const ended = toDate(c.endedAt);
    const emCount = {};
    Object.values(c.emojis || {}).forEach((e) => { emCount[e] = (emCount[e] || 0) + 1; });
    const co = c.lat != null && c.lng != null ? { lat: +c.lat, lng: +c.lng } : placeCoords(c.place);
    const mw = Math.max(120, Math.min(innerWidth, 520) - 64);
    const mapW = c.photo ? Math.round((mw - 8) * 0.42) : mw, mapH = c.photo ? 170 : 180;
    const coming = c.coming || [], near = c.near || [];
    own.innerHTML = mine && w ? `<button class="ibtn" data-act="edit" aria-label="Upravit">${icon('edit', 20)}</button><button class="ibtn" data-act="del" aria-label="Smazat">${icon('trash', 20)}</button>` : '';
    body.innerHTML = `<div class="ci cidcard">
      <div class="cihead" style="align-items:center"><span data-profile="${esc(c.user || '')}">${avTr(c, 48)}</span>
        <div style="min-width:0;flex:1"><div class="t" style="font-size:18px"><span data-profile="${esc(c.user || '')}">${esc(nameLabel(c.user || '?'))}</span></div>
          <div class="s" style="font-size:13px">${esc(when(c.at))}${c.transport && TR_PATH[c.transport] ? ` · <span class="trtxt">${trIcon(c.transport, 14)}${esc(trText(c.transport))}</span>` : ''}${ended && ended - toDate(c.at) < MAX_ACTIVE ? ` · ${gx(c.user, 'odešel', 'odešla')} ${esc(fmtTime(ended))}` : ''}${c.editedAt ? ' · upraveno' : ''}${visTag(c, me)}</div></div>
        ${active ? '<span class="cinow">právě tady</span>' : ''}</div>
      ${c._col === LIMC ? `<div class="civisrow">${icon((c.visibleTo || []).length > 1 ? 'users' : 'lock', 14)} ${(c.visibleTo || []).length > 1 ? 'Vidí jen: ' + esc(joinNames(c.visibleTo)) : 'Vidíš jen ty'}</div>` : ''}
      ${c.eventId ? `<a class="cievb" href="#/akce/${encodeURIComponent(c.eventId)}">🎉 ${esc(c.eventTitle || 'akce')} ›</a>` : ''}
      <div class="ciplace cidplace">${esc(c.place || '')}</div>
      ${c.note ? `<div class="cinote" style="font-size:16px">${esc(c.note)}</div>` : ''}
      ${c.photo || co ? `<div class="cidmedia">
        ${c.photo ? `<span class="cidphw"><img class="cidphoto" src="${esc(c.photo)}" alt="" data-zoom>${allPhotos(c).length > 1 ? `<b>+${allPhotos(c).length - 1}</b>` : ''}</span>` : ''}
        ${co ? `<div class="cidmap"><a href="${esc(gplace(co))}" target="_blank" rel="noopener" aria-label="Otevřít v Google Mapách">${miniMap(co.lat, co.lng, mapW, mapH, 16)}</a>
          <a class="cidnav" href="${esc(gmaps(co))}" target="_blank" rel="noopener" aria-label="Navigovat">${NAV_ICON}</a></div>` : ''}
      </div>` : `<a class="pill" style="margin-top:10px" href="${esc(gmaps(c))}" target="_blank" rel="noopener">${NAV_ICON} Navigovat</a>`}
      ${allPhotos(c).length > 1 ? `<div class="cidstrip">${allPhotos(c).slice(1).map((p) => `<img src="${esc(p)}" alt="" loading="lazy" data-zoom>`).join('')}</div>` : ''}
      <div class="ciact" style="margin-top:12px">
        ${!mine && active ? `<button class="pill ${coming.includes(me) ? 'go' : ''}" data-act="coming" ${w ? '' : 'disabled'}>${coming.includes(me) ? '✓ ' : ''}Přijdu taky</button>
          <button class="pill ${near.includes(me) ? 'go' : ''}" data-act="near" ${w ? '' : 'disabled'}>📍 Jsem poblíž</button>` : ''}
        <span class="ciem">${Object.entries(emCount).sort((a, b) => b[1] - a[1]).map(([e, n]) => `<span>${emo(e, 18)}${n > 1 ? `<small>${n}</small>` : ''}</span>`).join('')}</span>
        ${w ? `<button class="pill" data-act="emoji" aria-label="Reakce">${(c.emojis || {})[me] ? emo(c.emojis[me], 16) : '🙂'}</button>` : ''}
      </div>
      ${coming.length ? `<div class="cidppl">${faces(coming)}<span>${esc(joinNames(coming))} ${coming.length === 1 ? 'přijde' : 'přijdou'}</span></div>` : ''}
      ${near.length ? `<div class="cidppl">${faces(near)}<span>${esc(joinNames(near))} ${near.length === 1 ? 'je' : 'jsou'} poblíž</span></div>` : ''}
      ${seenNames(c).length ? `<div class="cidppl cidseen">${icon('eye', 16)}${faces(seenNames(c), 8)}<span>${seenNames(c).length === 1 ? gx(seenNames(c)[0], 'Viděl ', 'Viděla ') : 'Viděli '}${esc(joinNames(seenNames(c)))}</span></div>` : ''}
    </div>
    <div class="section-h">Komentáře${coms && coms.length ? ' · ' + coms.length : ''}</div>
    <div class="cidcoms">${coms ? (coms.length ? coms.map((m) => `<div class="com"><span data-profile="${esc(m.user || '')}">${avatar(m.user || '?', 32)}</span><div class="bub"><b style="font-size:12px" data-profile="${esc(m.user || '')}">${esc(nameLabel(m.user || '?'))}</b><div>${esc(m.text || '')}</div><div class="ts">${esc(when(m.at))}</div></div></div>`).join('') : '<div class="sub" style="padding:4px 2px 14px">Zatím bez komentářů.</div>') : spinner()}</div>`;
    form.hidden = !w;
  }

  // Najít check-in (ostrá kolekce, v testovacím režimu i testovací).
  const cols = LIVE ? ['placeCheckins', LIMC] : ['placeCheckins', 'v2_checkins'];
  let found = false, missing = 0;
  cols.forEach((col) => {
    unsubs.push(onSnapshot(doc(db, col, id), (d) => {
      if (!d.exists()) {
        if (c && c._col === col) { c = null; body.innerHTML = '<div class="empty">Check-in byl smazán.</div>'; own.innerHTML = ''; form.hidden = true; return; }
        if (!found && ++missing === cols.length) body.innerHTML = '<div class="empty">Tenhle check-in už neexistuje.</div>';
        return;
      }
      const first = !found;
      found = true;
      c = { id: d.id, _col: col, ...d.data() };
      markSeen(c, me);
      if (first) {
        // Aktuálnost: novější check-in stejného člověka ho ukončil (stačí zjistit jednou).
        const t = toDate(c.at);
        if (t && ciLive(c)) {
          getDocs(col === LIMC ? myLimited(me) : query(collection(db, col), where('at', '>=', t.toISOString()))).then((s) => {
            later = s.docs.some((x) => x.id !== c.id && x.data().user === c.user && x.data().at > c.at); draw();
          }).catch(() => {});
        }
        unsubs.push(onSnapshot(query(collection(db, col, id, comCol(col)), orderBy('at', 'asc')), (s) => {
          coms = s.docs.map((x) => ({ id: x.id, ...x.data() })); draw();
        }, () => { coms = []; draw(); }));
      }
      draw();
    }, () => { if (++missing === cols.length && !found) body.innerHTML = '<div class="empty">Check-in se nepodařilo načíst.</div>'; }));
  });

  root.querySelector('.screen').addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act && c) { if (await ciAction(c, act, me)) location.replace('#/kde'); return; }
    const z = e.target.closest('[data-zoom]');
    if (z) { const bd = document.createElement('div'); bd.className = 'cidzoom'; bd.innerHTML = `<img src="${esc(z.src)}" alt="">`; bd.onclick = () => bd.remove(); document.body.appendChild(bd); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = form.t.value.trim();
    if (!c || !text || sending) return;
    sending = true; form.t.value = '';
    if (!await sendComment(c, me, text)) form.t.value = text;
    else setTimeout(() => body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' }), 300);
    sending = false;
  });
  return () => {
    alive = false; unsubs.forEach((u) => { try { u(); } catch (x) { /* nic */ } });
    // zpět do Feedu (šipkou i gestem): najet na tenhle check-in
    if (location.hash === '#/kde' || location.hash === '') setFocus(`[data-ci="${String(id).replace(/["\\]/g, '')}"]`, true);
  };
}

async function favoritePlaces(me) {
  const map = new Map();
  for (const col of LIVE ? ['placeCheckins', LIMC] : ['placeCheckins', 'v2_checkins']) {
    try {
      const s = await getDocs(col === LIMC ? myLimited(me) : query(collection(db, col), where('user', '==', me), limit(300)));
      s.forEach((d) => {
        const c = d.data();
        if (c.user !== me) return;
        const name = (c.place || '').trim();
        if (!name) return;
        const key = name.toLowerCase();
        const e = map.get(key) || { name, count: 0, last: '' };
        e.count++;
        if ((c.at || '') > e.last) { e.last = c.at || ''; e.name = name; }
        map.set(key, e);
      });
    } catch (e) { /* bez oblíbených */ }
  }
  return [...map.values()].sort((a, b) => (b.count - a.count) || (b.last > a.last ? 1 : -1)).slice(0, 6).map((e) => e.name);
}

// Místa v okolí: stejná serverová funkce jako stará aplikace (Google Places).
async function nearby(c) {
  try {
    const r = await callFunction('nearbyPlaces', { lat: c.lat, lng: c.lng });
    if (r && r.results && r.results.length) return { list: r.results, guess: '' };
  } catch (e) { console.error('Místa v okolí:', e); }
  return { list: [], guess: '' };
}

export function newCheckin() {
  const me = myName();
  const scr = document.createElement('div');
  scr.className = 'ciform';
  scr.innerHTML = `<div class="ciload">Hledám místa v okolí…<div><button class="btn" data-x style="margin-top:12px">Zrušit</button></div></div>`;
  document.body.appendChild(scr);
  let cancelled = false;
  scr.querySelector('[data-x]').onclick = () => { cancelled = true; scr.remove(); };

  const favP = favoritePlaces(me);
  const getPos = () => new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 8000, maximumAge: 60000 });
  });
  // Nic pomalého neblokuje formulář: místa v okolí se doplní, až dorazí; ostatní má časový limit.
  const upTo = (p, ms, dflt) => Promise.race([Promise.resolve(p).catch(() => dflt), new Promise((r) => setTimeout(() => r(dflt), ms))]);
  (async () => {
    const coords = await getPos();
    if (cancelled) return;
    const nbP = coords ? nearby(coords).then((nb) => nb.list) : Promise.resolve([]);
    const [here, favs, guess] = await Promise.all([
      coords ? upTo(eventHere(coords), 2000, null) : null,
      upTo(favP, 2500, []),
      upTo(knownGuess(coords), 3000, '')
    ]);
    if (cancelled) return;
    renderForm(scr, me, coords, nbP, guess, favs, here);
  })();
}

// Předvyplnění místa: jen známá místa party, když jsi do 500 m od nich (jinak pole zůstane prázdné).
let wantPlace = null;
// Stálé fotky našich míst (karty v Místech); Sjíždění zatím bere poslední fotku z check-inu.
const PLACE_IMG = { bouda: '/img/mista/bouda.jpg', hastrman: '/img/mista/hastrman.jpg', funibrouk: '/img/mista/funibrouk.jpg' };   // známé místo, na které se má Místa po otevření nastavit
const KNOWN_LABELS = { bouda: 'Bouda', funibrouk: 'Funibrouk', hastrman: 'Hastrman', sjizdeni: 'Sjíždění' };
// Další známá místa jen pro check-in (ne pro mapu akcí): souřadnice z adresy přes Mapy.com
// (uloží se do mezipaměti), než se zjistí, platí přibližné (u vstupu do Aqualandu).
const CI_EXTRA = [{ label: 'Vila Moravia, Pasohlávky', addr: 'Pasohlávky 50E, 691 22 Pasohlávky', approx: { lat: 48.9041, lng: 16.5751 } }];
async function knownGuess(coords) {
  if (!coords) return '';
  const cands = Object.entries(KNOWN_PLACES).map(([k, v]) => { const [lat, lng] = v.split(',').map(Number); return { label: KNOWN_LABELS[k], lat, lng }; });
  for (const x of CI_EXTRA) {
    if (distM(coords, x.approx) > 5000) continue;   // daleko — není co dohledávat
    const g = await Promise.race([geocode(x.addr).catch(() => null), new Promise((r) => setTimeout(() => r(null), 2500))]);
    // nesmyslný výsledek (dál než 3 km od přibližné polohy) se nepoužije
    cands.push({ label: x.label, ...(g && distM(g, x.approx) <= 3000 ? g : x.approx) });
  }
  let best = null;
  for (const c of cands) {
    const d = distM(coords, c);
    if (c.label && d <= NEAR_M && (!best || d < best.d)) best = { label: c.label, d };
  }
  return best ? best.label : '';
}
// Dnešní (nebo právě probíhající) akce do 500 m od tebe — nabídne se „Jsi na akci?“.
async function eventHere(coords) {
  const now = new Date();
  const today = events.list.filter((e) => !e.isTest && (e.place || e.gps) && (sameDay(e.start, now) || (e.start <= now && now < e.end)));
  let best = null;
  for (const ev of today) {
    const co = ev.gps || placeCoords(ev.place) || await geocode(ev.place).catch(() => null);
    if (!co) continue;
    const d = distM(coords, co);
    if (d <= NEAR_M && (!best || d < best.d)) best = { ev, co, d };
  }
  return best;
}
// Jak se člověk na místo dostal (pole transport u check-inu).
const TR_PATH = {
  pesky: '<circle cx="13" cy="4.5" r="2"/><path d="M10 21l2.5-6.5L15 17v4M8.5 11.5L10.5 8h4l2 4 3 1M10.5 8l-1 5.5 3 1"/>',
  kolo: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5L9 9h6.5l3 7.5M9 9l3.5 7.5h-7M14 6h2.5l-1 3"/>',
  auto: '<path d="M3 16v-3.5l2-5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5l2 5V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3.5 12.5h17"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>',
  moto: '<circle cx="5" cy="16.5" r="3.3"/><circle cx="19" cy="16.5" r="3.3"/><path d="M5 16.5h6l3-5h3.5L19 16.5M14 11.5l-2-3H9M16 8h2.5M8 12.5h4"/>',
  mhd: '<rect x="4.5" y="3.5" width="15" height="14" rx="3"/><path d="M4.5 11h15M8 3.5v7.5M16 3.5v7.5M7 17.5l-1 3M17 17.5l1 3"/><circle cx="8.5" cy="14.5" r="1"/><circle cx="15.5" cy="14.5" r="1"/>',
  bus: '<rect x="2.5" y="5" width="19" height="11.5" rx="2.2"/><path d="M2.5 11h19M7.5 5v6M12.5 5v6M17.5 5v6"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  vlak: '<path d="M7.5 3h9a2.5 2.5 0 0 1 2.5 2.5V14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 14V5.5A2.5 2.5 0 0 1 7.5 3z"/><path d="M5 9.5h14"/><circle cx="8.5" cy="13" r="1"/><circle cx="15.5" cy="13" r="1"/><path d="M8.5 16.5L6 21.5M15.5 16.5l2.5 5M7.2 19.5h9.6"/>',
  snek: '<path d="M3 18h14.5a3.5 3.5 0 0 0 3.5-3.5V10"/><circle cx="11" cy="12" r="5"/><path d="M11 12a2 2 0 1 1 2-2M19.5 10l-1-4M21.5 10l1.5-3.5"/>'
};
export const TRANSPORT = [['pesky', 'Pěšky', 'pěšky'], ['kolo', 'Kolo', 'na kole'], ['auto', 'Auto', 'autem'], ['moto', 'Motorka', 'na motorce'], ['mhd', 'MHD', 'MHD'], ['bus', 'Autobus', 'autobusem'], ['vlak', 'Vlak', 'vlakem'], ['snek', 'Šnečím tempem', 'šnečím tempem']];
const trIcon = (k, size = 18) => TR_PATH[k] ? `<svg class="tric" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TR_PATH[k]}</svg>` : '';
const trText = (k) => (TRANSPORT.find((t) => t[0] === k) || [])[2] || '';
const trChips = (cur) => `<div class="cilbl">Jak ses sem dostal</div><div class="trchips" data-tr>${TRANSPORT.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-trk="${k}">${trIcon(k)}${l}</button>`).join('')}</div>`;
// Výběr dopravy v kontejneru: druhé klepnutí zruší. Vrací funkci, která vrátí aktuální volbu.
function bindTr(box, cur = '') {
  let v = cur;
  box.querySelector('[data-tr]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-trk]'); if (!b) return;
    v = v === b.dataset.trk ? '' : b.dataset.trk;
    box.querySelectorAll('[data-trk]').forEach((x) => x.classList.toggle('on', x.dataset.trk === v));
  });
  return () => v;
}
const avTr = (c, size) => c.transport && TR_PATH[c.transport] ? `<span class="avtr">${avatar(c.user || '?', size)}<i class="trbadge">${trIcon(c.transport, 12)}</i></span>` : avatar(c.user || '?', size);

const shortPlace = (p) => String(p || '').split(',')[0].trim().slice(0, 80);

function renderForm(scr, me, coords, sugs, guess, favs, here = null) {
  let picked = null;
  // sugs může být i příslib – pak se místa v okolí doplní, až je server vrátí.
  const sugsP = sugs && typeof sugs.then === 'function' ? sugs : null;
  if (sugsP) sugs = [];
  const sugRow = (s, i) => `<button type="button" class="cisug" data-i="${i}"><b>${esc(s.name)}</b>${s.vicinity ? `<span>${esc(s.vicinity)}</span>` : ''}</button>`;
  const fmtD = (m) => m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
  const going = here ? (cachedAttendance(here.ev.id)?.going || []).length : 0;
  // Místa v okolí (Google Places) – po posunutí špendlíku se načtou znovu kolem nového bodu.
  function nearbyHtml(list) {
    const first = list.slice(0, 3), more = list.slice(3);
    return list.length ? `<div class="cilbl">Místa v okolí</div>
      <div class="cisugs">${first.map((s, i) => sugRow(s, i)).join('')}</div>
      ${more.length ? `<div class="cisugs" data-more hidden>${more.map((s, i) => sugRow(s, i + 3)).join('')}</div>
        <button type="button" class="cimore" data-morebtn>Další místa v okolí (${more.length})</button>` : ''}` : '';
  }
  scr.innerHTML = `<div class="ciformin">
    ${here && LIVE ? `<div class="cihere" data-here>
      <div class="r"><span class="cihere-i">🎉</span><div><b>Jsi na akci ${esc(here.ev.title)}?</b><small>${esc(shortPlace(here.ev.place))} · ${fmtD(here.d)} od tebe${going ? ` · jde ${going}` : ''}</small></div></div>
      <div class="cihere-b"><button type="button" class="btn primary" data-yes>Ano, jsem tady</button><button type="button" class="btn" data-no>Ne, jinde</button></div>
      <small>Udělá check-in i „Jsem na místě“ u akce. Když nemáš „Jdu“, přidá ho.</small>
    </div>` : ''}
    <label class="cilbl" for="ci-place">Kde jsi</label>
    <div class="ciplw"><input id="ci-place" class="input" data-place placeholder="Napiš, kde jsi…" maxlength="80" value="${esc(guess)}">
      <button type="button" class="ciclr" data-clr aria-label="Vymazat místo" ${guess ? '' : 'hidden'}>${icon('close', 16)}</button></div>
    <div class="cimapy" data-mapysug hidden></div>
    ${LIVE ? `<button type="button" class="civissel" data-vis ${guess ? '' : 'hidden'}><span class="ic" data-visi>${icon('people', 18)}</span><span class="t">Kdo uvidí</span><b data-visl>Celá parta</b>${icon('next', 16)}</button>` : ''}
    <div data-sugbox ${guess ? 'hidden' : ''}>
    ${favs.length ? `<div class="cilbl">Tvoje místa</div><div class="chips cifav">${favs.map((n) => `<button type="button" class="chip" data-fav="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    <div data-nearby>${sugsP ? '<div class="cilbl">Místa v okolí</div><div class="note" style="text-align:left;margin-bottom:12px">Hledám místa v okolí…</div>' : nearbyHtml(sugs)}</div>
    </div>
    ${!coords ? '<div class="note" style="text-align:left;margin-bottom:12px">Polohu se nepodařilo zjistit — místo napiš ručně.</div>' : ''}
    ${trChips('')}
    <label class="cilbl" for="ci-note">Poznámka (nepovinné)</label>
    <textarea id="ci-note" class="input" data-note rows="2" maxlength="120" placeholder="Třeba doporučení pro ostatní…"></textarea>
    <input type="file" accept="image/*" multiple data-file hidden>
    <div class="ciphrow" data-phrow></div>
    <div class="cimapsel" data-mapsel></div>
    ${!LIVE ? '<div class="note" style="text-align:left;margin-bottom:10px">Zkušební provoz: check-in se uloží jako testovací — parta ho neuvidí.</div>' : ''}
  </div>
  <div class="cibtns"><button class="btn" data-x>Zrušit</button><button class="btn primary" data-go>Odeslat</button></div>`;
  const $ = (q) => scr.querySelector(q);
  const input = $('[data-place]');
  const mark = (el) => { scr.querySelectorAll('.chip[data-fav], .cisug').forEach((x) => x.classList.remove('on')); if (el) el.classList.add('on'); };
  scr.querySelectorAll('[data-fav]').forEach((b) => { b.onclick = () => { input.value = b.dataset.fav; picked = null; mark(b); }; });
  const bindSugs = () => {
    scr.querySelectorAll('.cisug').forEach((b) => { b.onclick = () => { const s = sugs[+b.dataset.i]; input.value = s.name; picked = s; mark(b); }; });
    const mb = $('[data-morebtn]');
    if (mb) mb.onclick = () => { $('[data-more]').hidden = false; mb.remove(); };
  };
  bindSugs();
  if (sugsP) sugsP.then((list) => {
    if (!scr.isConnected || moved) return;   // mezitím posunutý špendlík má vlastní hledání
    sugs = list || [];
    $('[data-nearby]').innerHTML = nearbyHtml(sugs);
    bindSugs();
  });
  const getPhotos = bindPhotos($, []);
  const close = () => scr.remove();
  $('[data-x]').onclick = close;
  const getTr = bindTr(scr);
  // Náhled polohy pod formulářem; klepnutím se otevře mapa a špendlík jde posunout.
  let pos = coords ? { lat: coords.lat, lng: coords.lng } : null, moved = false;
  const drawMapSel = () => {
    const w = Math.max(200, Math.min(innerWidth, 560) - 40);
    $('[data-mapsel]').innerHTML = pos
      ? `<div class="cilbl">Poloha${moved ? ' · upravená' : ''}</div><button type="button" class="cimapbtn" data-mapopen aria-label="Upravit polohu na mapě">${miniMap(pos.lat, pos.lng, w, 150, 16)}<span class="cimaphint">${icon('edit', 14)} Posunout špendlík</span></button>`
      : `<button type="button" class="btn" data-mapopen>${icon('pin', 18)} Umístit na mapě</button>`;
    // U našeho známého místa: počítá se do náčelníka jen check-in, kde byl u místa opravdu telefon.
    const kn = pos ? Object.entries(KNOWN_PLACES).map(([kk, v]) => { const [lat, lng] = v.split(',').map(Number); return { kk, lat, lng }; }).find((x) => distM(pos, x) <= NEAR_M) : null;
    if (kn) {
      const ok = coords && distM(coords, kn) <= NEAR_M;
      $('[data-mapsel]').insertAdjacentHTML('beforeend', `<div class="cimayor ${ok ? 'ok' : 'no'}">${ok ? `🪶 Ověřeno polohou telefonu – počítá se do náčelníka (${esc(MAYOR_TITLES[kn.kk] || '')})` : '📍 Telefon není u místa – check-in se do náčelníka nepočítá'}</div>`);
    }
  };
  drawMapSel();
  $('[data-mapsel]').addEventListener('click', async (e) => {
    if (!e.target.closest('[data-mapopen]')) return;
    const r = await pickOnMap(pos || { lat: 49.43, lng: 16.62, z: 12 }, coords);
    if (r) {
      const prev = pos;
      pos = r; moved = !coords || Math.abs(r.lat - coords.lat) > 1e-5 || Math.abs(r.lng - coords.lng) > 1e-5; drawMapSel();
      // špendlík se posunul o víc než pár metrů → místa v okolí kolem nového bodu
      if (!prev || distM(prev, r) > 30) {
        const box = $('[data-nearby]');
        box.innerHTML = '<div class="cilbl">Místa v okolí</div><div class="note" style="text-align:left">Hledám místa kolem špendlíku…</div>';
        const nb = await nearby(r);
        if (!scr.isConnected) return;
        sugs = nb.list; picked = null;
        box.innerHTML = sugs.length ? nearbyHtml(sugs) : '<div class="cilbl">Místa v okolí</div><div class="note" style="text-align:left">Kolem špendlíku Google nic nenašel – napiš místo ručně.</div>';
        bindSugs();
      }
    }
  });
  // Kdo uvidí: vždy začíná „Celá parta“ (nepamatuje se), změna jen pro tenhle check-in.
  let vis = { k: 'all', names: [], label: 'Celá parta' };
  const vb = $('[data-vis]');
  // řádek se ukáže, až je v poli místo (napsané, vybrané nebo předvyplněné)
  // s vyplněným místem zmizí návrhy (Tvoje místa, Místa v okolí) a objeví se křížek na vymazání
  const showVis = () => {
    const has = !!input.value.trim();
    if (vb) vb.hidden = !has;
    $('[data-sugbox]').hidden = has;
    $('[data-clr]').hidden = !has;
  };
  // Našeptávání z Mapy.com při psaní místa (nejbližší ke špendlíku / poloze telefonu nahoře).
  const mapyBox = $('[data-mapysug]');
  let mapyT = 0, mapyCtl = null, mapyItems = [];
  const hideMapy = () => { mapyBox.hidden = true; mapyBox.innerHTML = ''; mapyItems = []; };
  const askMapy = async (q) => {
    if (mapyCtl) mapyCtl.abort();
    mapyCtl = new AbortController();
    const p = new URLSearchParams({ query: q, lang: 'cs', limit: '5', apikey: MAPY_API_KEY });
    ['poi', 'regional.municipality', 'regional.municipality_part', 'regional.street'].forEach((t) => p.append('type', t));
    const c = pos || coords;
    if (c) { p.set('preferNear', `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`); p.set('preferNearPrecision', '3000'); }
    try {
      const r = await fetch('https://api.mapy.com/v1/suggest?' + p, { signal: mapyCtl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (input.value.trim() !== q) return;
      mapyItems = (j.items || []).filter((x) => x.name).map((x) => ({ name: x.name, vicinity: x.location || '', lat: x.position?.lat, lng: x.position?.lon }));
      if (!mapyItems.length) { hideMapy(); return; }
      mapyBox.innerHTML = `<div class="cisugs">${mapyItems.map((x, i) => `<button type="button" class="cisug" data-mi="${i}"><b>${esc(x.name)}</b>${x.vicinity ? `<span>${esc(x.vicinity)}${c && x.lat != null ? ' · ' + fmtD(distM(c, x)) : ''}</span>` : ''}</button>`).join('')}</div><div class="cimapysrc">Návrhy z Mapy.com</div>`;
      mapyBox.hidden = false;
      mapyBox.querySelectorAll('[data-mi]').forEach((b) => { b.onclick = () => { const x = mapyItems[+b.dataset.mi]; input.value = x.name; picked = null; hideMapy(); showVis(); }; });
    } catch (e) { if (e.name !== 'AbortError') { console.warn('Mapy.com našeptávač:', e); hideMapy(); } }
  };
  input.addEventListener('input', () => {
    clearTimeout(mapyT);
    const q = input.value.trim();
    if (q.length < 2 || !MAPY_API_KEY) { hideMapy(); return; }
    mapyT = setTimeout(() => askMapy(q), 300);
  });
  $('[data-clr]').onclick = () => { input.value = ''; picked = null; mark(null); hideMapy(); showVis(); input.focus(); };
  input.addEventListener('input', showVis);
  scr.addEventListener('click', (e) => { if (e.target.closest('[data-fav], .cisug')) setTimeout(showVis, 0); });
  if (vb) vb.onclick = async () => {
    const r = await visSheet(vis, me);
    if (!r) return;
    vis = r;
    $('[data-visl]').textContent = r.label;
    $('[data-visi]').innerHTML = icon(r.k === 'me' ? 'lock' : r.k === 'sel' ? 'users' : 'people', 18);
    vb.classList.toggle('lim', r.k !== 'all');
  };
  const no = $('[data-no]');
  if (no) no.onclick = () => $('[data-here]').remove();
  const yes = $('[data-yes]');
  if (yes) yes.onclick = async () => {
    yes.disabled = true; yes.textContent = 'Ukládám…';
    const ev = here.ev;
    try {
      const d = { user: me, place: shortPlace(ev.place) || ev.title, note: $('[data-note]').value.trim(),
        lat: pos ? pos.lat : coords.lat, lng: pos ? pos.lng : coords.lng, gPlaceId: '', at: new Date().toISOString(), ...photoFields(await storePhotos(getPhotos())), photoPath: '', via: 'v2', eventId: ev.id, eventTitle: ev.title || '', transport: getTr(), gpsLat: coords ? coords.lat : null, gpsLng: coords ? coords.lng : null };
      const lim = vis.k !== 'all';
      if (lim) { d.vis = vis.k; d.visibleTo = vis.k === 'me' ? [me] : [me, ...vis.names.filter((n) => n !== me)]; if (vis.group) d.visGroup = vis.group; }
      const ref = await addDoc(collection(db, lim ? LIMC : 'placeCheckins'), d);
      endMyOthers(me, ref.id).catch(() => {});
      await toggleEventCheckin(ev, false, here.co);
      let att = cachedAttendance(ev.id);
      if (!att) { await loadAttendance(ev).catch(() => {}); att = cachedAttendance(ev.id); }
      if (!att || !att.going.includes(me)) await setAttendance(ev, 'attend').catch(() => {});
      close();
      toast('Check-in odeslán · jsi na místě 📍');
      if (!location.hash.startsWith('#/kde')) location.hash = '#/kde';
    } catch (x) { console.error(x); yes.disabled = false; yes.textContent = 'Ano, jsem tady'; toast('Check-in se nepodařilo uložit.'); }
  };
  $('[data-go]').onclick = async (e) => {
    const place = input.value.trim();
    if (!place) { input.focus(); return; }
    e.target.disabled = true; e.target.textContent = 'Ukládám…';
    const gp = picked && picked.name === place ? picked : null;
    const data = { user: me, place, note: $('[data-note]').value.trim(),
      lat: pos ? pos.lat : null, lng: pos ? pos.lng : null, gPlaceId: gp && !moved ? gp.id || '' : '',
      at: new Date().toISOString(), ...photoFields(await storePhotos(getPhotos())), photoPath: '', via: 'v2', transport: getTr(),
      gpsLat: coords ? coords.lat : null, gpsLng: coords ? coords.lng : null };   // skutečná poloha telefonu (pro náčelníka)
    const limited = LIVE && vis.k !== 'all';
    if (limited) { data.vis = vis.k; data.visibleTo = vis.k === 'me' ? [me] : [me, ...vis.names.filter((n) => n !== me)]; if (vis.group) data.visGroup = vis.group; }
    try {
      // Bez signálu se nečeká na server: zápis se podrží a odešle sám po připojení.
      const ref = doc(collection(db, limited ? LIMC : LIVE ? 'placeCheckins' : 'v2_checkins'));
      const w = setDoc(ref, data);
      if (isOffline()) { w.catch((x) => console.error('Check-in bez signálu:', x)); addPending('checkin', data.place); }
      else await w;
      endMyOthers(me, ref.id).catch(() => {});
      if (pos) autoAttend(pos).catch(() => {});
      close();
      toast(isOffline() ? 'Jsi bez signálu – check-in se odešle sám, až se připojíš ⏳' : !limited ? 'Check-in odeslán 📍' : vis.k === 'me' ? 'Check-in uložen jen pro tebe 🔒' : 'Check-in odeslán vybraným 📍');
      if (!location.hash.startsWith('#/kde')) location.hash = '#/kde';
    } catch (x) { console.error(x); e.target.disabled = false; e.target.textContent = 'Odeslat'; toast('Check-in se nepodařilo uložit.'); }
  };
  setTimeout(() => input.focus(), 100);
}

// ---------- aktuálnost vlastního check-inu ----------
// Moje check-iny, které ještě nejsou ukončené (kromě keepId), dostanou endedAt.
// Moje check-iny z obou kolekcí (veřejné i omezené).
async function myCheckinDocs(me) {
  const [a, b] = await Promise.all([
    getDocs(query(collection(db, 'placeCheckins'), where('user', '==', me), limit(50))),
    getDocs(myLimited(me)).catch(() => ({ docs: [] }))
  ]);
  return [...a.docs, ...b.docs.filter((d) => d.data().user === me)];
}
async function endMyOthers(me, keepId) {
  const docs = await myCheckinDocs(me);
  const now = new Date().toISOString();
  await Promise.all(docs.filter((d) => d.id !== keepId && !d.data().endedAt).map((d) => updateDoc(d.ref, { endedAt: now, endedWhy: 'novy' })));
}
// Při otevření aplikace: když jsem dál než 500 m od místa posledního check-inu, check-in skončí.
let lastCheck = 0;
export async function checkMyCheckin() {
  if (Date.now() - lastCheck < 3 * 60 * 1000) return;
  lastCheck = Date.now();
  const me = myName();
  if (!me || !LIVE) return;
  try {
    const mine = (await myCheckinDocs(me)).map((d) => ({ ref: d.ref, ...d.data() })).sort((a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0));
    const c = mine[0];
    if (!c || !ciLive(c) || c.lat == null || c.lng == null) return;
    const pos = await getPos(120000);
    if (!pos) return;
    if (distM(pos, { lat: +c.lat, lng: +c.lng }) > NEAR_M) { await updateDoc(c.ref, { endedAt: new Date().toISOString(), endedWhy: 'pryc' }); return; }
    // Na místě a do konce zbývá míň než půl hodiny → zeptat se rovnou (i bez upozornění).
    const left = liveUntil(c) - Date.now();
    const key = 'kk2StillAsked';
    if (left < 30 * 60000 && localStorage.getItem(key) !== c.ref.id + '|' + liveUntil(c)) {
      try { localStorage.setItem(key, c.ref.id + '|' + liveUntil(c)); } catch (x) { /* nic */ }
      askStillHere(null, { ref: c.ref, c });
    }
  } catch (e) { console.error('Aktuálnost check-inu:', e); }
}

// „Jsi tu ještě?“ – z upozornění (#/kde/jsi/<id>) nebo při otevření těsně před koncem.
export async function askStillHere(id, pre = null) {
  const me = myName();
  if (!me) return;
  let ref = pre && pre.ref, c = pre && pre.c;
  try {
    if (!c) {
      for (const col of LIVE ? ['placeCheckins', LIMC] : ['v2_checkins']) {
        const r = doc(db, col, id);
        const sn = await getDoc(r).catch(() => null);
        if (sn && sn.exists()) { ref = r; c = sn.data(); break; }
      }
    }
    if (!c || c.user !== me) return;
    if (!ciLive(c)) { toast('Tenhle check-in už skončil.'); return; }
    const end = new Date(liveUntil(c));
    const v = await choose({ title: `Jsi ještě ${c.place ? 'v místě ' + c.place : 'na místě'}?`,
      text: `Check-in jinak skončí v ${fmtTime(end)}. „Ano“ ho prodlouží o další 3 hodiny.`,
      buttons: [{ label: 'Ano, jsem tu', value: 'yes', kind: 'primary' }, { label: 'Ne, už jsem odešel', value: 'no' }] });
    if (v === 'yes') {
      const until = new Date(Math.max(liveUntil(c), Date.now()) + LIVE_MS).toISOString();
      await updateDoc(ref, { until, remindedFor: null });
      toast(`Check-in platí do ${fmtTime(new Date(until))}`);
    } else if (v === 'no') {
      await updateDoc(ref, { endedAt: new Date().toISOString(), endedWhy: 'odesel' });
      toast('Check-in ukončen');
    }
  } catch (e) { console.error('Jsi tu ještě:', e); toast('Nepodařilo se uložit.'); }
}

// ---------- Kdo uvidí check-in: Celá parta / Jen já / Vybraní (+ uložené skupiny) ----------
// Skupiny jsou soukromé: ciGroups/{uid} → { groups: [{ name, names }] }.
async function loadGroups() {
  const uid = session.user && session.user.uid;
  if (!uid) return [];
  try { const d = await getDoc(doc(db, 'ciGroups', uid)); return (d.exists() && d.data().groups) || []; } catch (e) { return []; }
}
async function saveGroups(groups) {
  const uid = session.user && session.user.uid;
  if (uid) await setDoc(doc(db, 'ciGroups', uid), { groups });
}
function visSheet(cur, me) {
  return new Promise((resolve) => {
    let k = cur.k, sel = new Set(cur.names), group = cur.group || '', groups = [];
    const people = PARTY_NAMES.filter((n) => n !== me);
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    const opt = (key, ic, t, sub) => `<button type="button" class="visopt ${k === key ? 'on' : ''}" data-k="${key}"><span class="r"></span><span class="ic">${icon(ic, 20)}</span><span class="tx"><b>${t}</b><small>${sub}</small></span></button>`;
    const sameSet = (a, b) => a.length === b.size && a.every((n) => b.has(n));
    const drawS = () => {
      const g = groups.find((x) => x.name === group && sameSet(x.names, sel));
      bd.querySelector('[data-body]').innerHTML = `
        ${opt('all', 'people', 'Celá parta', 'jako obvykle, všichni v partě')}
        ${opt('me', 'lock', 'Jen já', 'soukromý záznam, nikomu nic nepřijde')}
        ${opt('sel', 'users', 'Vybraní', sel.size ? `${sel.size} ${sel.size === 1 ? 'člověk' : sel.size <= 4 ? 'lidé' : 'lidí'}` : 'vyber, komu se ukáže')}
        ${k === 'sel' ? `<div class="vissel">
          ${groups.length ? `<div class="cilbl">Skupiny</div><div class="chips visgr">${groups.map((x) => `<button type="button" class="chip ${x.name === group && sameSet(x.names, sel) ? 'on' : ''}" data-g="${esc(x.name)}">${esc(x.name)} <small>${x.names.length}</small></button>`).join('')}</div>` : ''}
          <div class="cilbl">Lidé</div>
          <div class="cipp">${people.map((n) => `<button type="button" class="${sel.has(n) ? 'on' : ''}" data-p="${esc(n)}">${avatar(n, 40)}<span>${esc(nameLabel(n))}</span></button>`).join('')}</div>
          <div class="visgact">${g ? `<button type="button" class="btn small" data-gdel>Smazat skupinu „${esc(g.name)}“</button>` : sel.size >= 2 ? '<button type="button" class="btn small" data-gsave>Uložit jako skupinu</button>' : ''}</div>
          <div class="viserr" data-err></div>
        </div>` : ''}`;
    };
    bd.innerHTML = `<div class="sheet vissheet" role="dialog" aria-modal="true" aria-label="Kdo uvidí"><div class="grab"></div><h3>Kdo uvidí check-in</h3>
      <div data-body></div>
      <button class="btn primary block" data-ok style="margin-top:14px">Hotovo</button></div>`;
    drawS();
    loadGroups().then((g) => { groups = g; drawS(); });
    const done = (v) => { bd.remove(); resolve(v); };
    bd.addEventListener('click', async (e) => {
      if (e.target === bd) return done(null);
      const o = e.target.closest('[data-k]');
      if (o) { k = o.dataset.k; drawS(); return; }
      const p = e.target.closest('[data-p]');
      if (p) { sel.has(p.dataset.p) ? sel.delete(p.dataset.p) : sel.add(p.dataset.p); drawS(); return; }
      const g = e.target.closest('[data-g]');
      if (g) { const x = groups.find((y) => y.name === g.dataset.g); if (x) { sel = new Set(x.names.filter((n) => n !== me)); group = x.name; } drawS(); return; }
      if (e.target.closest('[data-gsave]')) {
        const name = (prompt('Název skupiny (třeba Vodáci):') || '').trim().slice(0, 24);
        if (!name) return;
        groups = [...groups.filter((x) => x.name !== name), { name, names: [...sel] }];
        group = name; drawS();
        saveGroups(groups).then(() => toast('Skupina uložena')).catch(() => toast('Skupinu se nepodařilo uložit.'));
        return;
      }
      if (e.target.closest('[data-gdel]')) {
        groups = groups.filter((x) => x.name !== group); group = ''; drawS();
        saveGroups(groups).catch(() => toast('Skupinu se nepodařilo smazat.'));
        return;
      }
      if (e.target.closest('[data-ok]')) {
        if (k === 'sel' && !sel.size) { const er = bd.querySelector('[data-err]'); if (er) er.textContent = 'Vyber aspoň jednoho člověka.'; return; }
        const names = [...sel];
        const g2 = groups.find((x) => x.name === group && sameSet(x.names, sel));
        const label = k === 'all' ? 'Celá parta' : k === 'me' ? 'Jen já' : g2 ? g2.name : names.length <= 2 ? names.map(nameLabel).join(', ') : `${names.slice(0, 2).map(nameLabel).join(', ')} +${names.length - 2}`;
        done({ k, names: k === 'sel' ? names : [], label, group: k === 'sel' && g2 ? g2.name : '' });
      }
    });
    document.body.appendChild(bd);
  });
}

// ---------- fotky check-inu (až 4; první v poli photo kvůli kompatibilitě, další v morePhotos) ----------
const MAX_PH = 4, PH_BUDGET = 820000;   // dokument ve Firestore má strop 1 MB
export const allPhotos = (c) => [c.photo, ...(c.morePhotos || [])].filter(Boolean);
const photoFields = (list) => ({ photo: list[0] || '', morePhotos: list.slice(1) });
// Fotky check-inu jako soubory (3.80); už nahrané (adresy) zůstanou, jak jsou.
const storePhotos = (list) => Promise.all(list.map((p) => toStoredImage(`placeCheckinPhotos/${myName() || 'x'}_${Date.now()}`, p)));
function photoStrip(c) {
  const ps = allPhotos(c);
  if (!ps.length) return '';
  if (ps.length === 1) return `<img class="ciphoto" src="${esc(ps[0])}" alt="" loading="lazy">`;
  return `<div class="ciphotos" aria-label="${ps.length} fotky">${ps.map((p) => `<img src="${esc(p)}" alt="" loading="lazy">`).join('')}</div>`;
}
function bindPhotos($, init) {
  let photos = init.slice(0, MAX_PH);
  const size = () => photos.reduce((n, p) => n + p.length, 0);
  const draw = () => {
    $('[data-phrow]').innerHTML = `<div class="phgrid">${photos.map((p, i) => `<span class="phth"><img src="${p}" alt=""><button type="button" data-phx="${i}" aria-label="Odebrat fotku">×</button></span>`).join('')}
      ${photos.length < MAX_PH ? `<button type="button" class="phadd" data-ph>${icon('photo', 22)}<small>${photos.length ? 'Další fotka' : 'Přidat fotku'}</small></button>` : ''}</div>
      ${photos.length ? `<div class="sub" style="font-size:12px;margin-top:4px">${photos.length} z ${MAX_PH} fotek</div>` : ''}`;
    const add = $('[data-ph]'); if (add) add.onclick = () => $('[data-file]').click();
    $('[data-phrow]').querySelectorAll('[data-phx]').forEach((x) => { x.onclick = () => { photos.splice(+x.dataset.phx, 1); draw(); }; });
  };
  draw();
  $('[data-file]').onchange = async () => {
    const files = [...$('[data-file]').files];
    $('[data-file]').value = '';
    let skipped = 0;
    for (const f of files) {
      if (photos.length >= MAX_PH) { skipped++; continue; }
      try {
        const p = await shrinkPhoto(f, 1024, 190000);
        if (size() + p.length > PH_BUDGET) { skipped++; continue; }
        photos.push(p); draw();
      } catch (e) { toast('Fotku se nepodařilo načíst.'); }
    }
    if (skipped) toast(`Do check-inu se vejdou nejvýš ${MAX_PH} fotky.`);
  };
  return () => photos;
}

// ---------- úprava vlastního check-inu ----------
function editCheckin(c) {
  const bd = document.createElement('div');
  bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Upravit check-in"><div class="grab"></div>
    <h3>Upravit check-in</h3>
    <label class="cilbl" for="ce-place">Kde jsi</label>
    <input id="ce-place" class="input" data-place maxlength="80" value="${esc(c.place || '')}">
    <label class="cilbl" for="ce-note">Poznámka</label>
    <textarea id="ce-note" class="input" data-note rows="2" maxlength="120">${esc(c.note || '')}</textarea>
    ${trChips(c.transport || '')}
    <input type="file" accept="image/*" multiple data-file hidden>
    <div class="ciphrow" data-phrow></div>
    <div class="cibtns" style="position:static;padding:14px 0 0"><button class="btn" data-x>Zrušit</button><button class="btn primary" data-go>Uložit</button></div>
  </div>`;
  const $ = (q) => bd.querySelector(q);
  const getPhotos = bindPhotos($, allPhotos(c));
  const close = () => bd.remove();
  const getTr = bindTr(bd, c.transport || '');
  bd.addEventListener('click', (e) => { if (e.target === bd) close(); });
  $('[data-x]').onclick = close;
  $('[data-go]').onclick = async (e) => {
    const place = $('[data-place]').value.trim();
    if (!place) { $('[data-place]').focus(); return; }
    e.target.disabled = true;
    try {
      await updateDoc(doc(db, c._col, c.id), { place, note: $('[data-note]').value.trim(), ...photoFields(await storePhotos(getPhotos())), transport: getTr(), editedAt: new Date().toISOString() });
      close(); toast('Check-in upraven');
    } catch (x) { console.error(x); e.target.disabled = false; toast('Úpravu se nepodařilo uložit.'); }
  };
  document.body.appendChild(bd);
}

// ---------- Nabídka check-inu na známém místě (při otevření aplikace) ----------
// Malá karta nad lištou: „Jsi na Boudě?“ → Check-in / Teď ne.
export function offerCheckinCard(label, onYes, onNo) {
  document.querySelector('.ciofr')?.remove();
  const el = document.createElement('div');
  el.className = 'ciofr';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Nabídka check-inu');
  el.innerHTML = `<div class="ciofr-r"><span class="ciofr-i">${icon('pin', 22)}</span>
    <span class="ciofr-t"><b>Jsi ${esc(atPlace(label))}?</b><small>Dej partě vědět, že tu jsi</small></span></div>
    <div class="ciofr-b"><button class="btn" data-no>Teď ne</button><button class="btn primary" data-yes>${icon('pin', 16)} Check-in</button></div>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); };
  el.querySelector('[data-no]').onclick = () => { close(); onNo && onNo(); };
  el.querySelector('[data-yes]').onclick = () => { close(); onYes && onYes(); };
  document.body.appendChild(el);
  return el;
}
// „na Boudě“, „u Hastrmana“… — jen pro známá místa, jinak „v místě X“.
const AT = { 'Bouda': 'na Boudě', 'Funibrouk': 'na Funibrouku', 'Hastrman': 'u Hastrmana', 'Sjíždění': 'na Sjíždění', 'Vila Moravia, Pasohlávky': 've Vile Moravia' };
const atPlace = (l) => AT[l] || 'na místě ' + l;

// Při otevření aplikace (a návratu do ní): když jsi do 500 m od známého místa a nemáš tam
// aktuální check-in, nabídne se. „Teď ne“ i odeslání ji u daného místa schová do dalšího dne.
// Polohu zjišťuje jen s už uděleným povolením (nikdy kvůli tomu neotevře dotaz na polohu).
let offerAt = 0;
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
// force (test v Nastavení): bez omezení jednou denně a bez kontroly aktuálního check-inu;
// mimo známé místo řekne, jak daleko je nejbližší.
export async function maybeOfferCheckin(force = false) {
  if (!LIVE || (!force && Date.now() - offerAt < 2 * 60 * 1000)) return;
  const me = myName();
  if (!me || document.hidden) return;
  offerAt = Date.now();
  try {
    if (!navigator.geolocation) { if (force) toast('Tenhle telefon nedává polohu.'); return; }
    if (!force) {
      if (!navigator.permissions) return;
      const perm = await navigator.permissions.query({ name: 'geolocation' }).catch(() => null);
      if (!perm || perm.state !== 'granted') return;
    }
    const pos = await getPos(force ? 0 : 120000);
    if (!pos) { if (force) toast('Polohu se nepodařilo zjistit.'); return; }
    if (!force) await autoAttend(pos).catch(() => {});
    const label = await knownGuess(pos);
    if (!label) {
      if (force) {
        const near = Object.entries(KNOWN_PLACES).map(([k, v]) => { const [lat, lng] = v.split(',').map(Number); return { l: KNOWN_LABELS[k], d: distM(pos, { lat, lng }) }; }).sort((a, b) => a.d - b.d)[0];
        toast(`Nejsi do 500 m od známého místa — nejblíž je ${near.l} (${near.d < 10000 ? (near.d / 1000).toFixed(1).replace('.', ',') : Math.round(near.d / 1000)} km).`);
      }
      return;
    }
    const key = 'ciOffer:' + label;
    if (!force && localStorage.getItem(key) === dayKey()) return;
    // už tam mám aktuální check-in?
    const mine = (await myCheckinDocs(me)).map((d) => d.data()).sort((a, b) => (toDate(b.at)?.getTime() || 0) - (toDate(a.at)?.getTime() || 0));
    const c = mine[0];
    if (!force && c && ciLive(c)
      && (c.lat == null || distM(pos, { lat: +c.lat, lng: +c.lng }) <= NEAR_M)) return;
    if (document.hidden || document.querySelector('.ciform, .ciofr, .cimapfs, .backdrop')) return;
    const done = () => { try { localStorage.setItem(key, dayKey()); } catch (e) { /* nic */ } };
    offerCheckinCard(label, () => { done(); newCheckin(); }, done);
  } catch (e) { console.error('Nabídka check-inu:', e); }
}

// ---------- Automatická účast na probíhající akci ----------
// Při check-inu a při otevření aplikace: probíhá akce a jsi do 500 m od jejího místa →
// zapíše se ti účast (Jdu / Zúčastnil se). Bez upozornění ostatním (silent) a u každé
// akce jen jednou — když si pak dáš „Nejdu“, už se znovu nepřepíše.
export async function autoAttend(pos) {
  const me = myName();
  if (!LIVE || !me || !pos) return;
  const now = new Date();
  for (const ev of events.list.filter((e) => !e.isTest && (e.place || e.gps) && isLive(e, now))) {
    const key = 'autoAtt:' + ev.id;
    if (localStorage.getItem(key)) continue;
    const co = ev.gps || placeCoords(ev.place) || await geocode(ev.place).catch(() => null);
    if (!co || distM(pos, co) > NEAR_M) continue;
    let att = cachedAttendance(ev.id);
    if (!att) att = await loadAttendance(ev).catch(() => null);
    try { localStorage.setItem(key, '1'); } catch (e) { /* nic */ }
    if (att && att.going.includes(me)) continue;
    await setAttendance(ev, 'attend', { silent: true, auto: true });
    toast(`Jsi na akci ${ev.title} – účast zapsána ✓`);
  }
}

// ---------- Čerstvé check-iny ostatních při otevření aplikace ----------
// Všem (i bez zvonečku): platné check-iny ostatních nejvýš 2 h staré, které jsem ještě neviděl.
// Jeden → karta „Pif je na Boudě“, víc → souhrn „Právě venku“. Každý se ukáže jen jednou
// a zapíše se jako viděný. Nabídka vlastního check-inu má přednost (počká se, až zmizí).
const FRESH_MS = 2 * 3600 * 1000;
let freshAt = 0;
const agoTxt = (at) => { const m = Math.max(1, Math.round((Date.now() - (toDate(at)?.getTime() || Date.now())) / 60000)); return m < 60 ? `před ${m} min` : `před ${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
const whereTxt = (c) => { const p = shortPlace(c.place); return AT[p] ? `je ${AT[p]}` : `· ${p}`; };
// force (test v Nastavení): posledních 7 dní, i už viděné, nic se nezapisuje.
export async function maybeShowFresh(force = false) {
  if (!LIVE || (!force && Date.now() - freshAt < 2 * 60 * 1000)) return;
  const me = myName();
  if (!me || document.hidden) return;
  freshAt = Date.now();
  try {
    const since = new Date(Date.now() - (force ? 7 * 86400000 : FRESH_MS)).toISOString();
    const [pub, lim] = await Promise.all([
      getDocs(query(collection(db, 'placeCheckins'), where('at', '>=', since))).then((x) => x.docs.map((d) => ({ id: d.id, _col: 'placeCheckins', ...d.data() }))).catch(() => []),
      getDocs(myLimited(me)).then((x) => x.docs.map((d) => ({ id: d.id, _col: LIMC, ...d.data() })).filter((c) => (c.at || '') >= since)).catch(() => [])
    ]);
    let shown = [];
    try { shown = JSON.parse(localStorage.getItem('freshShown') || '[]'); } catch (e) { shown = []; }
    const all = [...pub, ...lim].sort((a, b) => ((b.at || '') > (a.at || '') ? 1 : -1));
    const latest = new Map();   // jen poslední check-in každého člověka (starší už neplatí)
    all.forEach((c) => { if (c.user && !latest.has(c.user)) latest.set(c.user, c); });
    const list = [...latest.values()].filter((c) => c.user !== me && c.place
      && (force || (!c.endedAt && !(c.seenBy || []).includes(me) && !shown.includes(c.id)))).slice(0, force ? 3 : 6);
    if (!list.length) { if (force) toast('Za posledních 7 dní nemá nikdo jiný check-in.'); return; }
    if (force) { document.querySelector('.ciofr')?.remove(); return freshCard(list, me, true); }
    // počkat, až zmizí nabídka vlastního check-inu nebo otevřený formulář (nejvýš 2 min)
    for (let i = 0; i < 120 && document.querySelector('.ciofr, .ciform, .cimapfs, .backdrop'); i++) await new Promise((r) => setTimeout(r, 1000));
    if (document.hidden || document.querySelector('.ciofr, .ciform, .cimapfs, .backdrop')) return;
    try { localStorage.setItem('freshShown', JSON.stringify([...shown, ...list.map((c) => c.id)].slice(-200))); } catch (e) { /* nic */ }
    list.forEach((c) => markSeen(c, me));
    freshCard(list, me);
  } catch (e) { console.error('Čerstvé check-iny:', e); }
}
function freshCard(list, me, demo = false) {
  const el = document.createElement('div');
  el.className = 'ciofr cifresh';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Nové check-iny');
  const one = list.length === 1, c0 = list[0];
  const comeBtn = (c, small) => `<button class="btn ${small ? 'small' : 'primary'}" data-come="${esc(c.id)}">${(c.coming || []).includes(me) ? '✓ Přijdu' : small ? 'Přijdu' : 'Přijdu taky'}</button>`;
  el.innerHTML = one
    ? `<div class="ciofr-r"><span class="cifr-av">${avatar(c0.user, 46)}</span>
        <span class="ciofr-t"><b>${esc(c0.user)} ${esc(whereTxt(c0))}</b><small>${esc(agoTxt(c0.at))}${c0.transport && TR_PATH[c0.transport] ? ' · ' + esc(trText(c0.transport)) : ''}${c0.note ? ` · „${esc(c0.note)}“` : ''}</small></span></div>
      <div class="ciofr-b"><button class="btn" data-x>Zavřít</button><button class="btn" data-open="${esc(c0.id)}">Otevřít</button>${comeBtn(c0)}</div>`
    : `<div class="ciofr-r"><span class="ciofr-i cifr-n">${list.length}</span>
        <span class="ciofr-t"><b>Právě venku</b><small>${demo ? 'ukázka – smyšlené check-iny' : 'nové check-iny za poslední 2 hodiny'}</small></span></div>
      <div class="cifr-list">${list.map((c) => `<div class="cifr-li" data-open="${esc(c.id)}">${avatar(c.user, 32)}<span class="x"><b>${esc(nameLabel(c.user))}</b> · ${esc(shortPlace(c.place))}<small>${esc(agoTxt(c.at))}</small></span>${comeBtn(c, true)}</div>`).join('')}</div>
      <div class="ciofr-b"><button class="btn" data-x>Zavřít</button><button class="btn primary" data-map>Ukázat na mapě</button></div>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); };
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-x]')) return close();
    if (e.target.closest('[data-map]')) { close(); location.hash = '#/kde/mapa'; return; }
    if (demo && e.target.closest('[data-come], [data-open]')) {
      const b = e.target.closest('[data-come]');
      if (b) { b.textContent = '✓ Přijdu'; b.disabled = true; }
      toast('Jen ukázka – nic se nezapsalo.');
      return;
    }
    const cb = e.target.closest('[data-come]');
    if (cb) {
      const c = list.find((x) => x.id === cb.dataset.come);
      if (!c || (c.coming || []).includes(me)) return;
      cb.disabled = true;
      try { await updateDoc(doc(db, c._col, c.id), { coming: arrayUnion(me) }); c.coming = [...(c.coming || []), me]; cb.textContent = '✓ Přijdu'; toast(`${c.user} ví, že přijdeš 👋`); }
      catch (x) { cb.disabled = false; toast('Nepovedlo se.'); }
      return;
    }
    const o = e.target.closest('[data-open]');
    if (o) { close(); location.hash = '#/kde/c/' + encodeURIComponent(o.dataset.open); }
  });
  document.body.appendChild(el);
}

// ---------- Test pro správce: smyšlené čerstvé check-iny za 10 s ----------
// Nic se nezapisuje. Když v tu chvíli nejsi v aplikaci, karta se ukáže po návratu.
let demoDue = 0;
export function demoFresh(delay = 10000) {
  demoDue = Date.now() + delay;
  setTimeout(showDemoIfDue, delay + 50);
}
function showDemoIfDue() {
  if (!demoDue || Date.now() < demoDue || document.hidden) return;
  demoDue = 0;
  const me = myName();
  const people = PARTY_NAMES.filter((n) => n !== me).sort(() => Math.random() - 0.5);
  const places = ['Bouda', 'Hastrman', 'Funibrouk', 'Sjíždění', 'Pivovar Bernard', 'U Lípy', 'Koupaliště Blansko'];
  const notes = ['na jedno', 'kdo dorazí?', '', 'grilujem', ''];
  const n = 1 + Math.floor(Math.random() * 3);
  const list = people.slice(0, n).map((u, i) => ({
    id: 'demo' + i, user: u, place: places[Math.floor(Math.random() * places.length)],
    note: notes[Math.floor(Math.random() * notes.length)], transport: TRANSPORT[Math.floor(Math.random() * TRANSPORT.length)][0],
    at: new Date(Date.now() - (5 + Math.random() * 110) * 60000).toISOString()
  })).sort((a, b) => (b.at > a.at ? 1 : -1));
  document.querySelector('.ciofr')?.remove();
  freshCard(list, me, true);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(showDemoIfDue, 700); });

