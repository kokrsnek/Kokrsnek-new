// Zvoneček a přepínač notifikací (Akce → zvoneček, Parta → Notifikace).
import { enablePush, disablePush, isPushOn } from './push.js';
import { toast, choose } from './ui.js';
import { session, onSession, myName } from './auth.js';
import { db, collection, doc, query, where, getDocs, updateDoc, setDoc } from './firebase.js';
import { nameLabel } from './config.js';
export { isPushOn };

export async function pushToggle(btn) {
  if (isPushOn()) {
    const v = await choose({ title: 'Notifikace', text: 'V tomhle telefonu jsou notifikace zapnuté.', buttons: [
      { label: 'Vypnout v tomhle telefonu', value: 'off', kind: 'no' }, { label: 'Nechat zapnuté', value: null }] });
    if (v !== 'off') return false;
    await disablePush();
    if (btn) btn.classList.remove('on');
    toast('Notifikace vypnuté');
    return false;
  }
  try {
    toast('Zapínám notifikace…');
    await enablePush();
    // Se všemi notifikacemi se zapnou i check-iny (vypnout jdou zvlášť zvonečkem v „Kde jsi?“).
    const me = myName();
    if (me) setDoc(doc(db, 'settings', 'placeCheckins'), { enabled: { [me]: true } }, { merge: true }).catch(() => {});
    if (btn) btn.classList.add('on');
    toast('Notifikace zapnuté 🔔');
    return true;
  } catch (e) {
    const m = e && e.message;
    if (m === 'ios-home') await choose({ title: 'Nejdřív na plochu', text: 'Na iPhonu chodí notifikace jen aplikaci přidané na plochu: v Safari Sdílet → Přidat na plochu, a pak ji otevři z plochy.', buttons: [{ label: 'Rozumím', value: 1 }] });
    else if (m === 'denied') await choose({ title: 'Notifikace jsou zakázané', text: 'Povol je v Nastavení telefonu → Notifikace → KoKrŠNeK a zkus to znovu.', buttons: [{ label: 'Rozumím', value: 1 }] });
    else { console.error(e); toast('Notifikace se nepodařilo zapnout.'); }
    return false;
  }
}

// Po instalaci (první spuštění z plochy): upozornění zapnout samo, nebo
// jedním klepnutím — iPhone i Android chtějí povolení potvrdit prstem.
const ASKED = 'kokrsnek2PushAsked';
export async function askPushOnInstall() {
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!installed || isPushOn() || !('Notification' in window)) return;
  let asked = null;
  try { asked = localStorage.getItem(ASKED); } catch (e) { /* nic */ }
  if (asked || Notification.permission === 'denied') return;
  if (Notification.permission === 'granted') {
    try { localStorage.setItem(ASKED, '1'); } catch (e) { /* nic */ }
    try { await enablePush(); } catch (e) { /* zkusí se v Partě */ }
    return;
  }
  // Až doběhne úvodní animace a je vidět obrazovka Akce (bez otevřeného okna).
  await waitCalm(true);
  try { localStorage.setItem(ASKED, '1'); } catch (e) { /* nic */ }
  const v = await choose({ title: '🔔 Zapnout upozornění?', text: 'Dáme ti vědět o nových akcích, zprávách v chatu, hrách a fotkách. Vypnout to jde kdykoli v Partě (ozubené kolo).', buttons: [
    { label: 'Zapnout upozornění', value: 'on', kind: 'primary' }, { label: 'Teď ne', value: null }] });
  if (v === 'on') await pushToggle();
}

// Počká, až není otevřené žádné okno ani úvodní animace (volitelně jen na obrazovce Akce).
function waitCalm(akceOnly) {
  return new Promise((res) => {
    const ok = () => !document.querySelector('.intro') && !document.querySelector('.backdrop') && !document.hidden
      && (!akceOnly || /^#?\/?(akce)?$/.test(location.hash));
    let calm = 0;
    const t = setInterval(() => { calm = ok() ? calm + 1 : 0; if (calm >= 3) { clearInterval(t); res(); } }, 400);
  });
}

// ---------- Správce požádá člena o zapnutí oznámení ----------
// v2_members/{uid}.pushAsk = { by, at }. Člen při příštím otevření uvidí okno s tlačítkem Zapnout
// (systémový dotaz musí potvrdit sám). Když odmítne, okno se vrátí nejdřív za týden
// (nebo hned, když správce požádá znovu).
const ASK_SEEN = 'kk2PushAskSeen', WEEK = 7 * 864e5;
export async function requestPushFor(name, memberId) {
  try {
    let id = memberId;
    if (!id) {
      const s = await getDocs(query(collection(db, 'v2_members'), where('name', '==', name)));
      id = s.docs[0] && s.docs[0].id;
    }
    if (!id) { toast('Člena se nepodařilo najít.'); return false; }
    await updateDoc(doc(db, 'v2_members', id), { pushAsk: { by: myName(), at: new Date().toISOString() } });
    toast(`${nameLabel(name)} uvidí žádost při příštím otevření KoKrŠNeKu`);
    return true;
  } catch (e) { console.error(e); toast('Nepodařilo se odeslat žádost.'); return false; }
}
export async function askPushFor(name, memberId) {
  const v = await choose({ title: `Požádat ${nameLabel(name)} o zapnutí oznámení?`,
    text: 'Při příštím otevření KoKrŠNeKu se mu ukáže okno s tlačítkem Zapnout. Povolení musí potvrdit sám na svém telefonu.',
    buttons: [{ label: '🔔 Požádat', value: true, kind: 'primary' }, { label: 'Zrušit', value: false }] });
  if (v === true) return requestPushFor(name, memberId);
  return false;
}

let askBusy = false;
async function checkPushAsk() {
  const a = session.member && session.member.pushAsk;
  if (!a || !a.at || askBusy || isPushOn()) return;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(ASK_SEEN) || '{}') || {}; } catch (e) { /* nic */ }
  if (seen.at === a.at && Date.now() < (seen.until || 0)) return;
  askBusy = true;
  try {
    await waitCalm(false);
    if (isPushOn()) return;
    try { localStorage.setItem(ASK_SEEN, JSON.stringify({ at: a.at, until: Date.now() + WEEK })); } catch (e) { /* nic */ }
    const who = nameLabel(a.by || 'Správce');
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !installed) {
      await choose({ title: '🔔 Zapni si oznámení', text: `${who} tě prosí o zapnutí oznámení, ať ti neutečou zprávy, akce a hry. Na iPhonu fungují jen v KoKrŠNeKu přidaném na plochu: v Safari klepni na Sdílet → Přidat na plochu, otevři KoKrŠNeK z plochy a oznámení zapni v Partě.`, buttons: [{ label: 'Rozumím', value: 1 }] });
      return;
    }
    const v = await choose({ title: '🔔 Zapni si oznámení', text: `${who} tě prosí o zapnutí oznámení, ať ti neutečou zprávy, akce a hry. Po klepnutí na Zapnout potvrď v telefonu „Povolit“.`, buttons: [
      { label: 'Zapnout oznámení', value: 'on', kind: 'primary' }, { label: 'Teď ne', value: null }] });
    if (v === 'on') await pushToggle();
  } finally { askBusy = false; }
}
export function watchPushAsk() {
  onSession(() => { checkPushAsk(); });
  checkPushAsk();
}
