// Lidé party: narozeniny, svátek (podle křestního jména) a oslovení pro přání.
// Data žijí v databázi (kolekce people) – čtou je všichni členové, upravuje správce
// v kartě úpravy člena. Záznam člena aplikace má v poli `app` jeho přezdívku;
// lidé bez aplikace mají app = null (narozeniny jen v kalendáři a připomínkách).
//
// people.js slouží už jen jako počáteční seznam: když je kolekce prázdná,
// správce ji při otevření aplikace jednorázově naplní.
import { db, collection, doc, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc } from './firebase.js';
import { PARTY_PEOPLE as SEED } from './people.js';
import { isAdmin } from './auth.js';

const KEY = 'kk2People';
const loose = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = (p) => ({ ...p, nick: p.nick || p.app || p.list || p.name });

let list = (() => {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(c)) return c.map(norm); } catch (e) { /* nic */ }
  return SEED.map(norm);
})();

export const people = () => list;
export const personOf = (name) => list.find((p) => p.app && loose(p.app) === loose(name)) || null;

let started = false, seeding = false;
export function startPeople() {
  if (started) return;
  started = true;
  onSnapshot(collection(db, 'people'), (snap) => {
    const docs = snap.docs || [];
    if (!docs.length) { if (isAdmin() && SEED.length && !seeding) seed(); return; }
    list = docs.map((d) => norm({ id: d.id, ...d.data() }));
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* nic */ }
    window.dispatchEvent(new Event('peoplechange'));
  }, () => { /* offline / bez práv: zůstane poslední známý seznam */ });
}

// Jednorázový převod seznamu z kódu do databáze (pevná id → opakování nic nezdvojí).
function seed() {
  seeding = true;
  Promise.all(SEED.map((p, i) => setDoc(doc(db, 'people', 'seed-' + String(i).padStart(2, '0')), {
    name: p.name || '', day: p.day ?? null, month: p.month ?? null, nick: p.nick || '', app: p.app ?? null, list: p.list ?? null
  }))).catch(() => { seeding = false; });
}

// Uložení údajů člena aplikace (z karty úpravy člena). fields: { name, day, month, nick }
export async function savePersonFor(app, fields) {
  const p = personOf(app);
  const data = { name: fields.name || '', day: fields.day || null, month: fields.month || null, nick: fields.nick || '' };
  if (p && p.id) return updateDoc(doc(db, 'people', p.id), data);
  return addDoc(collection(db, 'people'), { ...data, app, list: null });
}
// Člen dostal jinou přezdívku → přepojit jeho záznam.
export async function renamePerson(oldApp, newApp) {
  const p = personOf(oldApp);
  if (personOf(newApp)) return;   // nové jméno už svůj záznam má (např. ze starého seznamu) → platí ten
  if (p && p.id) await updateDoc(doc(db, 'people', p.id), { app: newApp });
}

// Lidé bez aplikace (seznam ve správě Party): úprava, přidání, smazání.
// data: { list (jak mu říkáme), name (křestní jméno), day, month, nick }
export const others = () => list.filter((p) => !p.app);
export function saveOther(id, data) {
  const d = { list: data.list || null, name: data.name || '', day: data.day || null, month: data.month || null, nick: data.nick || '' };
  return id ? updateDoc(doc(db, 'people', id), d) : addDoc(collection(db, 'people'), { ...d, app: null });
}
export const deleteOther = (id) => deleteDoc(doc(db, 'people', id));
