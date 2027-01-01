// Poslání polohy do chatu (jednorázově, žádné živé sdílení).
// Spodní list s mapou: špendlík je pevně uprostřed a posouvá se mapou,
// modrá tečka ukazuje, kde právě jsem. K poloze se dohledá název místa
// a přidá se krátká poznámka (Jsem tady / Sraz tady / Čekáme tady / vlastní).
import { esc, icon } from './util.js';
import { toast } from './ui.js';
import { loadLeaflet } from './map.js';
import { MAPY_API_KEY } from './config.js';

export const LOC_NOTES = ['Jsem tady', 'Sraz tady', 'Čekáme tady'];
const FALLBACK = { lat: 49.4356, lng: 16.6275 };   // Doubravice, když telefon polohu nedá

// ---------- moje poloha (pamatuje se chvíli, kvůli „X od tebe“ u zpráv) ----------
const POS_KEY = 'kk2MyPos';
export function lastPos(maxAge = 30 * 60000) {
  try { const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); return p && Date.now() - p.t < maxAge ? p : null; } catch (e) { return null; }
}
export function getPos(maxAge = 60000) {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => {
      const r = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) };
      try { localStorage.setItem(POS_KEY, JSON.stringify({ ...r, t: Date.now() })); } catch (e) { /* nevadí */ }
      res(r);
    }, () => res(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: maxAge });
  });
}
// Polohu obnoví potichu, jen když ji už uživatel dřív povolil (žádný dotaz navíc).
export async function refreshPosQuietly() {
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' });
    if (p && p.state === 'granted') return await getPos(300000);
  } catch (e) { /* nic */ }
  return null;
}

export function distM(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function distText(m) {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
}

// ---------- název místa (Mapy.com, záložně OpenStreetMap) ----------
const nameCache = new Map();
async function placeName(lat, lng) {
  const k = lat.toFixed(4) + ',' + lng.toFixed(4);
  if (nameCache.has(k)) return nameCache.get(k);
  let out = '';
  try {
    if (MAPY_API_KEY) {
      const p = new URLSearchParams({ lat: String(lat), lon: String(lng), lang: 'cs', apikey: MAPY_API_KEY });
      const r = await fetch('https://api.mapy.com/v1/rgeocode?' + p);
      if (r.ok) {
        const it = ((await r.json()).items || [])[0];
        if (it) {
          const town = String(it.location || '').split(',')[0].trim();
          out = town && it.name && town !== it.name ? `${town}, ${it.name}` : (it.name || town);
        }
      }
    }
    if (!out) {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&accept-language=cs&lat=${lat}&lon=${lng}`);
      if (r.ok) {
        const j = await r.json(), a = j.address || {};
        const town = a.village || a.town || a.city || a.municipality || '';
        const spot = j.name || [a.road, a.house_number].filter(Boolean).join(' ');
        out = [town, spot].filter(Boolean).join(', ');
      }
    }
  } catch (e) { /* bez názvu */ }
  nameCache.set(k, out);
  return out;
}

// ---------- náhled mapy ve zprávě (dlaždice OSM, bez knihovny) ----------
function staticMap(lat, lng, w, h, z = 16) {
  const Z = z + 1, n = 256 * 2 ** Z;
  const px = (lng + 180) / 360 * n;
  const r = lat * Math.PI / 180;
  const py = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const left = px / 2 - w / 2, top = py / 2 - h / 2;   // dlaždice zobrazené na 128 px = ostré i na Retině
  const tiles = [];
  for (let tx = Math.floor(left / 128); tx * 128 < left + w; tx++)
    for (let ty = Math.floor(top / 128); ty * 128 < top + h; ty++)
      tiles.push(`<img src="https://tile.openstreetmap.org/${Z}/${tx}/${ty}.png" alt="" loading="lazy" style="left:${Math.round(tx * 128 - left)}px;top:${Math.round(ty * 128 - top)}px">`);
  return `<span class="locmini" style="height:${h}px">${tiles.join('')}<i class="locpin"></i><small>© OSM</small></span>`;
}

// Karta polohy v bublině. mine = moje zpráva (vzdálenost od sebe nemá smysl).
export function locCardHtml(m, mine) {
  const l = m.loc || {};
  const me = mine ? null : lastPos();
  const d = me && l.lat != null ? distText(distM(me, l)) + ' od tebe' : '';
  const sub = [l.place, d].filter(Boolean).join(' · ') || 'ukázat na mapě';
  return `<div class="locc" data-loc="${esc(m.id || '')}" role="button" tabindex="0" aria-label="Poloha: ${esc(m.text || '')} ${esc(l.place || '')}">
    ${staticMap(+l.lat, +l.lng, 244, 118)}
    <span class="locnav" data-locnav role="button" aria-label="Navigovat (Google Mapy)"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 3 3 10.5l7.2 2.3L12.5 20z"/></svg></span>
    <div class="locci"><b>${icon('pin', 15)}<span>${esc(m.text || 'Poloha')}</span></b><small>${esc(sub)}</small></div>
  </div>`;
}

// Klepnutí na mapku = Mapy.com, tlačítko se šipkou = navigace v Google Mapách.
// iPhone (KoKrŠNeK na ploše) otevírá cizí odkazy ve vestavěném prohlížeči; ten je
// předá aplikaci Map a sám zůstane prázdný. Proto: Google Mapy přímo jejich
// adresou pro aplikaci (comgooglemaps://) a vestavěné okno po návratu zavřeme.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let outWin = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !outWin) return;
  try { outWin.close(); } catch (e) { /* nejde – nevadí */ }
  outWin = null;
});
function openOut(url) { outWin = window.open(url, '_blank'); }
export function openLoc(m, nav) {
  const l = m.loc || {};
  const web = `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`;
  if (nav && IOS) {
    let left = false;
    const onHide = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', onHide);
    location.href = `comgooglemaps://?daddr=${l.lat},${l.lng}`;
    // Google Mapy nejsou nainstalované (nic se neotevřelo) → webová navigace.
    setTimeout(() => { document.removeEventListener('visibilitychange', onHide); if (!left && !document.hidden) openOut(web); }, 1500);
    return;
  }
  openOut(nav ? web : `https://mapy.com/fnc/v1/showmap?mapset=outdoor&center=${l.lng},${l.lat}&zoom=17&marker=true`);
}

// Dlaždice Mapy.com (nebo OSM) + povinné logo a copyright.
function addTiles(L, map, box) {
  const size = window.devicePixelRatio > 1 ? '256@2x' : '256';
  L.tileLayer(MAPY_API_KEY ? `https://api.mapy.com/v1/maptiles/outdoor/${size}/{z}/{x}/{y}?apikey=${encodeURIComponent(MAPY_API_KEY)}` : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, tileSize: 256 }).addTo(map);
  box.insertAdjacentHTML('beforeend', MAPY_API_KEY
    ? '<a class="mapylogo" href="https://mapy.com/" target="_blank" rel="noopener"><img src="https://api.mapy.com/img/api/logo.svg" alt="Mapy.com"></a><a class="mapcopy" href="https://api.mapy.com/copyright" target="_blank" rel="noopener">© Seznam.cz a.s. a další</a>'
    : '<span class="mapcopy">© OpenStreetMap</span>');
}

// Velká mapa přímo v KoKrŠNeKu (klepnutí na mapku ve zprávě): špendlík, moje
// poloha a Navigovat. Z aplikace se neodchází, takže po návratu nezůstane bílá stránka.
export async function openBigMap(m) {
  const l = m.loc || {};
  let L;
  try { L = await loadLeaflet(); } catch (e) { toast('Mapu se nepodařilo načíst.'); return; }
  const fs = document.createElement('div');
  fs.className = 'cimapfs locfs';
  fs.innerHTML = `<div class="fsmap"></div>
    <div class="fstop"><button class="ibtn" data-x aria-label="Zavřít">${icon('close', 22)}</button></div>
    <div class="locfsbar"><div class="lfi"><b>${icon('pin', 16)}<span>${esc(m.text || 'Poloha')}</span></b><small data-sub>${esc(l.place || '')}</small></div>
      <button class="btn primary" data-nav><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 3 3 10.5l7.2 2.3L12.5 20z"/></svg>Navigovat</button></div>`;
  document.body.appendChild(fs);
  const box = fs.querySelector('.fsmap');
  const map = L.map(box, { zoomControl: false, attributionControl: false }).setView([+l.lat, +l.lng], 17);
  addTiles(L, map, box);
  L.marker([+l.lat, +l.lng], { icon: L.divIcon({ className: 'locfspin', iconSize: [30, 42], iconAnchor: [15, 42], html: '' }), interactive: false }).addTo(map);
  setTimeout(() => map.invalidateSize(), 60);
  let done = false;
  const close = (fromPop) => {
    if (done) return; done = true;
    removeEventListener('popstate', onPop);
    fs.classList.add('out');
    setTimeout(() => { map.remove(); fs.remove(); }, 200);
    if (!fromPop) history.back();
  };
  const onPop = () => close(true);
  history.pushState({ chatMap: 1 }, '');
  addEventListener('popstate', onPop);
  fs.querySelector('[data-x]').onclick = () => close();
  fs.querySelector('[data-nav]').onclick = () => openLoc(m, true);
  // Moje poloha: modrá tečka + vzdálenost (jen když je poloha povolená).
  const me = lastPos() || await refreshPosQuietly();
  if (done || !me) return;
  L.circleMarker([me.lat, me.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2F7DE1', fillOpacity: 1, interactive: false }).addTo(map);
  const d = distM(me, { lat: +l.lat, lng: +l.lng });
  fs.querySelector('[data-sub]').textContent = [l.place, d < 25 ? 'tady jsi' : distText(d) + ' od tebe'].filter(Boolean).join(' · ');
  if (d > 25 && d < 20000) map.fitBounds([[me.lat, me.lng], [+l.lat, +l.lng]], { padding: [60, 60], maxZoom: 17 });
}

// ---------- výběr polohy před odesláním ----------
// Vrací { lat, lng, place, acc, note } nebo null (zavřeno).
export function pickLocation() {
  return new Promise(async (resolve) => {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet locsheet" role="dialog" aria-modal="true" aria-label="Poslat polohu">
      <div class="grab"></div>
      <div class="loch"><h3>Poslat polohu</h3><small data-acc>Zjišťuji polohu…</small></div>
      <div class="locmap"><div class="lmbox"></div><i class="pickpin" aria-hidden="true"></i>
        <span class="lmhint">Posuň mapu pod špendlík</span>
        <button class="ibtn lmme" data-me aria-label="Zpět na moji polohu" hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button></div>
      <div class="locplace">${icon('pin', 16)}<b data-place>…</b><span data-dist></span></div>
      <div class="sp-chips locnotes">${LOC_NOTES.map((t, i) => `<button class="chip${i === 0 ? ' on' : ''}" data-note="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip dashed" data-own>vlastní…</button></div>
      <div class="sp-other" data-ownrow hidden><input class="input" data-owntext maxlength="80" placeholder="Např. U vchodu do hospody" aria-label="Vlastní poznámka"></div>
      <button class="btn block big primary locsend" data-send disabled>Poslat „Jsem tady“</button>
    </div>`;
    document.body.appendChild(bd);
    const $ = (s) => bd.querySelector(s);
    let note = LOC_NOTES[0], manual = false, own = false, me = null, map = null, dot = null, done = false, nameT = 0, place = '';

    const finish = (v, fromPop) => {
      if (done) return; done = true;
      removeEventListener('popstate', onPop);
      clearTimeout(nameT);
      if (map) map.remove();
      bd.remove();
      if (!fromPop) history.back();
      resolve(v);
    };
    const onPop = () => finish(null, true);
    history.pushState({ chatLoc: 1 }, '');
    addEventListener('popstate', onPop);
    bd.addEventListener('click', (e) => { if (e.target === bd) finish(null); });

    const sendBtn = $('[data-send]');
    const drawNote = () => {
      bd.querySelectorAll('[data-note]').forEach((b) => b.classList.toggle('on', !own && b.dataset.note === note));
      $('[data-own]').classList.toggle('on', own);
      $('[data-ownrow]').hidden = !own;
      const t = own ? $('[data-owntext]').value.trim() : note;
      sendBtn.textContent = t ? `Poslat „${t}“` : 'Poslat polohu';
    };
    bd.querySelectorAll('[data-note]').forEach((b) => { b.onclick = () => { note = b.dataset.note; own = false; manual = true; drawNote(); }; });
    $('[data-own]').onclick = () => { own = true; manual = true; drawNote(); setTimeout(() => $('[data-owntext]').focus(), 30); };
    $('[data-owntext]').addEventListener('input', drawNote);

    let L;
    try { L = await loadLeaflet(); } catch (e) { toast('Mapu se nepodařilo načíst.'); return finish(null); }
    if (done) return;
    const start = lastPos(5 * 60000) || FALLBACK;
    const box = $('.lmbox');
    map = L.map(box, { zoomControl: false, attributionControl: false }).setView([start.lat, start.lng], lastPos(5 * 60000) ? 17 : 13);
    addTiles(L, map, box);
    setTimeout(() => map && map.invalidateSize(), 80);

    const onMove = () => {
      const c = map.getCenter();
      const far = me ? distM(me, { lat: c.lat, lng: c.lng }) : 0;
      $('[data-dist]').textContent = me ? (far < 25 ? '· tady jsi' : `· ${distText(far)} od tebe`) : '';
      // Dokud si poznámku nevybral sám: u sebe „Jsem tady“, jinde „Sraz tady“.
      if (!manual && me) { note = far > 40 ? 'Sraz tady' : 'Jsem tady'; drawNote(); }
      $('[data-place]').textContent = '…';
      clearTimeout(nameT);
      nameT = setTimeout(async () => {
        const n = await placeName(c.lat, c.lng);
        if (done) return;
        const now = map.getCenter();
        if (Math.abs(now.lat - c.lat) > 1e-6 || Math.abs(now.lng - c.lng) > 1e-6) return;   // mezitím se posunulo
        place = n;
        $('[data-place]').textContent = n || 'Místo bez názvu';
      }, 450);
    };
    map.on('moveend', onMove);
    onMove();

    $('[data-me]').onclick = () => { if (me) map.setView([me.lat, me.lng], Math.max(map.getZoom(), 17)); };

    me = await getPos(30000);
    if (done) return;
    sendBtn.disabled = false;
    if (me) {
      $('[data-acc]').textContent = me.acc ? `přesnost ±${me.acc} m` : '';
      $('[data-me]').hidden = false;
      dot = L.circleMarker([me.lat, me.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2F7DE1', fillOpacity: 1 }).addTo(map);
      L.circle([me.lat, me.lng], { radius: Math.min(me.acc || 0, 200), stroke: false, fillColor: '#2F7DE1', fillOpacity: 0.12, interactive: false }).addTo(map);
      map.setView([me.lat, me.lng], 17);
      onMove();
    } else {
      $('[data-acc]').textContent = 'poloha telefonu nedostupná';
      toast('Telefon nedal polohu — posuň mapu na místo ručně.');
    }

    sendBtn.onclick = async () => {
      const c = map.getCenter();
      sendBtn.disabled = true;
      const pl = await placeName(c.lat, c.lng);   // z mezipaměti, pokud se už dohledalo
      const t = own ? $('[data-owntext]').value.trim() : note;
      const near = me && distM(me, { lat: c.lat, lng: c.lng }) < 25;
      finish({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6), place: pl || place, acc: near ? me.acc || 0 : 0, note: t });
    };
  });
}
