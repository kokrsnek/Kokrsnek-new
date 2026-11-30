// Online stav party (presence/{jméno}.lastActive) — stejné jako stará aplikace:
// srdeční tep každých 25 s, kdo byl aktivní v poslední minutě, je online.
import { db, doc, setDoc, addDoc, onSnapshot, collection, getDocs, query, orderBy, limit } from './firebase.js';
import { myName, session } from './auth.js';
import { VERSION } from './version.js';

const BEAT_MS = 25000, ONLINE_MS = 60000;
let timer = null;

export function startPresence() {
  if (timer) return;
  const beat = () => {
    const me = myName();
    if (!me || document.hidden) return;
    setDoc(doc(db, 'presence', me), { lastActive: new Date().toISOString() }, { merge: true }).catch(() => {});
  };
  beat();
  timer = setInterval(beat, BEAT_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); logVisit(); } });
  logVisit();
}

// ---------- Přístupy (vidí jen správce) ----------
// v2_visits/{uid} = poslední stav (verze, zařízení…), v2_visits/{uid}/log = historie.
// Zapisuje se při spuštění a po návratu do aplikace, nejdřív po 30 minutách.
const VISIT_GAP = 30 * 60 * 1000, VISIT_KEY = 'kk2LastVisit';
export function deviceInfo() {
  const ua = navigator.userAgent || '';
  const os = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'jiné';
  const pwa = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  const notif = typeof Notification === 'undefined' ? 'none' : Notification.permission;
  return { os, pwa, notif };
}
function logVisit() {
  const me = myName(), uid = session.user && session.user.uid;
  if (!me || !uid || document.hidden) return;
  try { if (Date.now() - (+localStorage.getItem(VISIT_KEY) || 0) < VISIT_GAP) return; localStorage.setItem(VISIT_KEY, String(Date.now())); } catch (e) { /* bez úložiště jednou za spuštění */ }
  const v = { name: me, ver: VERSION, at: new Date().toISOString(), ...deviceInfo() };
  setDoc(doc(db, 'v2_visits', uid), v).catch(() => {});
  addDoc(collection(db, 'v2_visits', uid, 'log'), v).catch(() => {});
}
export const watchVisits = (cb) => onSnapshot(collection(db, 'v2_visits'), (s) => {
  const m = {}; s.docs.forEach((d) => { m[d.id] = d.data(); }); cb(m);
}, () => cb({}));
export const visitLog = (uid) => getDocs(query(collection(db, 'v2_visits', uid, 'log'), orderBy('at', 'desc'), limit(40))).then((s) => s.docs.map((d) => d.data()));
export const visitText = (v) => (v ? `${v.os || ''}${v.pwa ? ' · plocha' : ' · prohlížeč'}` : '');
export const visitBell = (v) => (v && v.notif === 'granted' ? true : false);

export const isOnline = (iso) => !!iso && Date.now() - new Date(iso).getTime() < ONLINE_MS;

export function lastSeenText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return 'naposledy aktivní právě teď';
  if (min < 60) return `naposledy aktivní před ${min} min`;
  const t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `naposledy aktivní dnes v ${t}`;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `naposledy aktivní včera v ${t}`;
  return `naposledy aktivní ${d.getDate()}. ${d.getMonth() + 1}.${d.getFullYear() !== today.getFullYear() ? ' ' + d.getFullYear() : ''}`;
}

export const watchPresence = (cb) => onSnapshot(collection(db, 'presence'), (s) => {
  const m = {}; s.docs.forEach((d) => { m[d.id] = d.data().lastActive; }); cb(m);
}, () => cb({}));
export const watchOne = (name, cb) => onSnapshot(doc(db, 'presence', name), (s) => cb(s.exists() ? s.data().lastActive : null), () => cb(null));
