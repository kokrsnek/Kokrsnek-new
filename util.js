// Drobné pomocné funkce: escapování, data, české tvary, ikony.

export const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const DAYS_SHORT = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
export const DAYS_FULL = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
export const MONTHS_GEN = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
export const MONTHS_NOM = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
export const MONTHS_SHORT = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];

export function plural(n, one, few, many) {
  return n === 1 ? one : (n >= 2 && n <= 4 ? few : many);
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const fmtTime = (d) => `${d.getHours()}:${pad2(d.getMinutes())}`;
export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();

export function dayDiff(from, to) {
  return Math.round((startOfDay(to) - startOfDay(from)) / 86400000);
}

// "dnes", "zítra", "za 14 dní", "včera", "před 3 dny"
export function relDays(date, now = new Date()) {
  const d = dayDiff(now, date);
  if (d === 0) return 'dnes';
  if (d === 1) return 'zítra';
  if (d === -1) return 'včera';
  const a = Math.abs(d);
  if (a > 60) {
    const months = Math.round(a / 30.44);
    if (months < 12) return d > 0 ? `za ${months} ${plural(months, 'měsíc', 'měsíce', 'měsíců')}` : `před ${months} ${months === 1 ? 'měsícem' : 'měsíci'}`;
    const years = Math.round(a / 365.25);
    return d > 0 ? `za ${years} ${plural(years, 'rok', 'roky', 'let')}` : `před ${years} ${years === 1 ? 'rokem' : 'lety'}`;
  }
  if (d > 1) return `za ${d} ${plural(d, 'den', 'dny', 'dní')}`;
  return `před ${a} ${a === 1 ? 'dnem' : 'dny'}`;
}

// Délka úseku času: "28 dní", "2 dny 4 h", "5 h 12 min", "8 min"
export function fmtSpan(ms) {
  const min = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d >= 3) return `${d} ${plural(d, 'den', 'dny', 'dní')}`;
  if (d >= 1) return `${d} ${plural(d, 'den', 'dny', 'dní')} ${h} h`;
  if (h >= 1) return `${h} h ${m} min`;
  return `${m} min`;
}

// "so 5. 12. · 16:00–23:00" / "čt 24. 12. · celý den"
export function fmtWhen(ev) {
  const s = ev.start, e = ev.end;
  const day = `${DAYS_SHORT[s.getDay()]} ${s.getDate()}. ${s.getMonth() + 1}.`;
  if (ev.allDay) {
    const lastDay = new Date(e.getTime() - 1);
    if (!sameDay(s, lastDay) && lastDay > s) {
      return `${day} – ${DAYS_SHORT[lastDay.getDay()]} ${lastDay.getDate()}. ${lastDay.getMonth() + 1}.`;
    }
    return `${day} · celý den`;
  }
  if (!sameDay(s, e)) return `${day} ${fmtTime(s)} – ${DAYS_SHORT[e.getDay()]} ${e.getDate()}. ${e.getMonth() + 1}. ${fmtTime(e)}`;
  return `${day} · ${fmtTime(s)}${e > s ? '–' + fmtTime(e) : ''}`;
}

export function fmtLongDate(d) {
  return `${DAYS_FULL[d.getDay()]} ${d.getDate()}. ${MONTHS_GEN[d.getMonth()]}`;
}

// Čas komentáře: "dnes 7:40", "včera 21:14", "12. 11."
export function fmtStamp(value) {
  const d = toDate(value);
  if (!d) return '';
  const diff = dayDiff(d, new Date());
  if (diff === 0) return `dnes ${fmtTime(d)}`;
  if (diff === 1) return `včera ${fmtTime(d)}`;
  return `${d.getDate()}. ${d.getMonth() + 1}.${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
}

// Firestore Timestamp | ISO text | Date → Date
export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v.toDate === 'function') return v.toDate();
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

export function initial(name) {
  return (String(name || '?').trim().charAt(0) || '?').toUpperCase();
}

// Stálá barva avataru podle jména.
const AVATAR_COLORS = ['#3E8F68', '#5B6CB8', '#9A6B3F', '#B85B6C', '#5BA6B8', '#8A5BB8', '#B8885B', '#6C8A4A', '#4A6C8A', '#A8584A'];
export function avatarColor(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function looseName(n) {
  return String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Obrysové ikony (stejná sada jako v návrzích).
const P = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  calendarGrid: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5z"/>',
  people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  download: '<path d="M12 3v12M8 11l4 4 4-4"/><path d="M5 21h14"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4"/><path d="M4 7.5V17a2 2 0 0 0 2 2h14V9H6.5A2.5 2.5 0 0 1 4 7.5z"/><circle cx="16" cy="14" r="1.3" fill="currentColor"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 5c3-2 5 1 8 0s4-2 6-1v8c-2-1-3 0-6 1s-5-2-8 0"/>',
  stopwatch: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M12 2v3M19 6l1.5-1.5"/>',
  receipt: '<path d="M6 3h12v18l-2.5-1.5L13 21l-2-1.5L8.5 21 6 19.5z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  // Ikony z návrhu C (kresleno na 64×64, zmenšeno; tloušťka čáry jako ostatní).
  bell2: '<g transform="scale(.375)" stroke-width="5.3"><path d="M32 10c-9 0-14 7-14 16v11l-5 8h38l-5-8V26c0-9-5-16-14-16z"/><path d="M27 51a5 5 0 0 0 10 0"/></g>',
  bellOff: '<g transform="scale(.375)" stroke-width="5.3"><path d="M32 10c-9 0-14 7-14 16v11l-5 8h38l-5-8V26c0-9-5-16-14-16z"/><path d="M27 51a5 5 0 0 0 10 0M12 12l40 40"/></g>',
  thumbtack: '<g transform="scale(.375)" stroke-width="5.3"><path d="M24 40L10 54"/><path d="M36 10l18 18-6 3-9 9 1 8-4 3-23-23 3-4 8 1 9-9z"/></g>',
  bin: '<g transform="scale(.375)" stroke-width="5.3"><path d="M12 18h40M26 18v-6h12v6M17 18l3 36a4 4 0 0 0 4 4h16a4 4 0 0 0 4-4l3-36M28 28v20M36 28v20"/></g>',
  camera: '<g transform="scale(.375)" stroke-width="5.3"><path d="M10 22h10l4-7h16l4 7h10v30H10z"/><circle cx="32" cy="36" r="9"/></g>',
  mic: '<g transform="scale(.375)" stroke-width="5.3"><rect x="24" y="8" width="16" height="28" rx="8"/><path d="M16 30a16 16 0 0 0 32 0M32 46v10M24 56h16"/></g>',
  gamepad: '<g transform="scale(.375)" stroke-width="5.3"><path d="M18 22h28a10 10 0 0 1 10 9l2 12a6 6 0 0 1-11 4l-5-5H22l-5 5a6 6 0 0 1-11-4l2-12a10 10 0 0 1 10-9zM20 29v8M16 33h8"/><circle cx="43" cy="31" r="1.6" fill="currentColor"/><circle cx="48" cy="36" r="1.6" fill="currentColor"/></g>'
};
export function icon(name, size = 20, sw = 2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// Známá místa party se souřadnicemi (převzato ze staré aplikace).
// Klíč je slovo z názvu místa bez diakritiky a velkých písmen.
export const KNOWN_PLACES = {
  bouda: '49.432694,16.622583',
  hastrman: '49.463861,16.496667',
  funibrouk: '49.446694,16.665611',
  sjizdeni: '49.482333,16.608556'
};

// Odkaz do Google Map pro místo akce: odkaz na mapu v textu → GPS v textu →
// známé místo party → hledání podle textu.
export function mapUrl(place) {
  const base = 'https://www.google.com/maps/search/?api=1&query=';
  if (!place) return base;
  const url = place.match(/https?:\/\/(?:maps\.app\.goo\.gl|maps\.google\.com|goo\.gl|www\.google\.com\/maps)[^\s]*/);
  if (url) return url[0];
  const dec = place.match(/(-?\d{1,3}\.\d+)\s*([NSns])?[,\s]+(-?\d{1,3}\.\d+)\s*([EWew])?/);
  if (dec) {
    let lat = parseFloat(dec[1]), lng = parseFloat(dec[3]);
    if (dec[2] && dec[2].toUpperCase() === 'S') lat = -lat;
    if (dec[4] && dec[4].toUpperCase() === 'W') lng = -lng;
    return base + `${lat},${lng}`;
  }
  const dms = place.match(/(\d+)[°\s]+(\d+)['\s]+(\d+\.?\d*)["″\s]*([NS])[,\s]+(\d+)[°\s]+(\d+)['\s]+(\d+\.?\d*)["″\s]*([EW])/i);
  if (dms) {
    let lat = +dms[1] + dms[2] / 60 + parseFloat(dms[3]) / 3600;
    let lng = +dms[5] + dms[6] / 60 + parseFloat(dms[7]) / 3600;
    if (dms[4].toUpperCase() === 'S') lat = -lat;
    if (dms[8].toUpperCase() === 'W') lng = -lng;
    return base + `${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  for (const word of looseName(place).split(/\s+/)) {
    const clean = word.replace(/[^a-z]/g, '');
    if (KNOWN_PLACES[clean]) return base + KNOWN_PLACES[clean];
  }
  return base + encodeURIComponent(place);
}

// Souřadnice z textu místa (GPS v textu nebo známé místo party), jinak null.
export function placeCoords(place) {
  if (!place) return null;
  const dec = place.match(/(-?\d{1,3}\.\d+)\s*([NSns])?[,\s]+(-?\d{1,3}\.\d+)\s*([EWew])?/);
  if (dec) {
    let lat = parseFloat(dec[1]), lng = parseFloat(dec[3]);
    if (dec[2] && dec[2].toUpperCase() === 'S') lat = -lat;
    if (dec[4] && dec[4].toUpperCase() === 'W') lng = -lng;
    return { lat, lng };
  }
  for (const word of looseName(place).split(/\s+/)) {
    const k = KNOWN_PLACES[word.replace(/[^a-z]/g, '')];
    if (k) { const [lat, lng] = k.split(',').map(Number); return { lat, lng }; }
  }
  return null;
}

// Náš dort-ulita (místo emoji 🎂): barvy ze vzhledu (--accent / --coral / --gold), svíčka s plamínkem.
// Kytička ke svátku (ve stejném stylu jako dortík).
export function flower(size = 18) {
  const pet = [0, 72, 144, 216, 288].map((r) => `<ellipse cx="32" cy="17" rx="7" ry="10" fill="var(--cake, #e8574a)" transform="rotate(${r} 32 26)"/>`).join('');
  return `<svg class="cake" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="58" rx="20" ry="4" fill="var(--accent)" opacity=".22"/><path d="M32 34 C32 44 30 50 32 58" stroke="#3f8a3a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M31 48 q-10-2-13-10 q10 0 13 10Z" fill="#3f8a3a"/>${pet}<circle cx="32" cy="26" r="6" fill="#ffc400"/></svg>`;
}
export function cake(size = 18) {
  return `<svg class="cake" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="56" rx="24" ry="5" fill="var(--accent)" opacity=".22"/><circle cx="32" cy="35" r="20" fill="var(--cake, #e8574a)"/><path d="M32 35 m0-14 a14 14 0 1 1-14 14 a10 10 0 0 1 10-10 a7 7 0 0 1 7 7 a4 4 0 0 1-4 4" stroke="#fff4dc" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="30" y="6" width="4" height="10" rx="2" fill="#ffc400"/><path d="M32 0 q4 4 0 7 q-4-3 0-7Z" fill="#ff8a1f"/></svg>`;
}

// Černobílé ikony ve stejném stylu jako ikony her (plné tvary v barvě textu).
const MONO = {
  purse: '<path d="M17 10h14l-3 6H20z" fill="currentColor"/><path d="M18 16h12c8 6 12 13 12 19 0 6-5 9-18 9S6 41 6 35c0-6 4-13 12-19z" fill="currentColor"/><path d="M20 16q4 3 8 0" stroke="var(--mono-bg, #fff)" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="24" y="38" font-size="14" font-weight="900" text-anchor="middle" fill="var(--mono-bg, #fff)" font-family="inherit">Kč</text>',
  book: '<path d="M4 10c7-2 14-1 19 3v28c-5-4-12-5-19-3z" fill="currentColor"/><path d="M44 10c-7-2-14-1-19 3v28c5-4 12-5 19-3z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M30 19c3-1 7-1 10 0M30 25c3-1 7-1 10 0M30 31c3-1 7-1 10 0" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  chat: '<path d="M8 8h32a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H22l-9 8v-8H8a5 5 0 0 1-5-5V13a5 5 0 0 1 5-5z" fill="currentColor"/><circle cx="15" cy="22" r="3" fill="var(--mono-bg, #fff)"/><circle cx="24" cy="22" r="3" fill="var(--mono-bg, #fff)"/><circle cx="33" cy="22" r="3" fill="var(--mono-bg, #fff)"/>',
  bag: '<path d="M17 14v-3a7 7 0 0 1 14 0v3" stroke="currentColor" stroke-width="3.5" fill="none"/><rect x="8" y="14" width="32" height="30" rx="7" fill="currentColor"/><rect x="15" y="28" width="18" height="10" rx="3" fill="var(--mono-bg, #fff)"/><path d="M15 32h18" stroke="currentColor" stroke-width="2"/>',
  bell: '<path d="M24 5a3 3 0 0 1 3 3v1.2c6.4 1.4 11 7 11 13.8v8l4 5v2H6v-2l4-5v-8c0-6.8 4.6-12.4 11-13.8V8a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M18 41h12a6 6 0 0 1-12 0z" fill="currentColor"/><path d="M15 23c0-4 2.5-7 6-8" stroke="var(--mono-bg, #fff)" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
  bellx: '<path d="M24 5a3 3 0 0 1 3 3v1.2c6.4 1.4 11 7 11 13.8v8l4 5v2H6v-2l4-5v-8c0-6.8 4.6-12.4 11-13.8V8a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M18 41h12a6 6 0 0 1-12 0z" fill="currentColor"/><path d="M15 23c0-4 2.5-7 6-8" stroke="var(--mono-bg, #fff)" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M7 7l34 34" stroke="var(--mono-bg, #fff)" stroke-width="7" stroke-linecap="round"/><path d="M7 7l34 34" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
  photo: '<path d="M17 9h14l3 5h7a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4h7z" fill="currentColor"/><circle cx="24" cy="27" r="9" fill="var(--mono-bg, #fff)"/><circle cx="24" cy="27" r="5" fill="currentColor"/><rect x="36" y="17" width="5" height="3" rx="1.5" fill="var(--mono-bg, #fff)"/>'
};
export const mono = (k, size = 20) => `<svg class="mono" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">${MONO[k] || ''}</svg>`;
