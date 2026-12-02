// Slovník vzhledu: některé vzhledy (Regata) mluví po svém – „posádka“ místo „parta“,
// „vysílačka“ místo „chat“… Mění se jen popisky aplikace (celé textové uzly nebo jejich
// začátek), nikdy obsah, který napsali lidé (zprávy, komentáře, poznámky, pole formulářů).
// Původní text se pamatuje, takže po přepnutí vzhledu se všechno vrátí.

const WORDS = {
  regata: {
    exact: {
      // spodní lišta a nadpisy
      'Akce': 'Plavby', 'Kde jsi?': 'Kotviště', 'Chat': 'Vysílačka',
      'Parta': 'Posádka', 'Celá parta': 'Celá posádka', 'Jsi správce': 'Jsi kapitán',
      'skupinové vlákno': 'kanál celé posádky', 'KoKrŠNeK chat': 'lodní vysílačka',
      'check-iny party': 'kde kotví posádka', 'Členové': 'Posádka',
      // plusové menu
      'Přidat akci': 'Vyplout', 'nová akce pro partu': 'vytáhni hlavasku – nová plavba pro posádku',
      'Zpráva v chatu': 'Vysílačka', 'napiš partě nebo jen někomu': 'genou celé posádce, kosatkou jen někomu do kajuty',
      'Check-in': 'Zakotvit', 'dej partě vědět, kde jsi': 'spusť kotvu, ať posádka ví, kde jsi',
      'Můj profil a nastavení': 'Moje kajuta',
      // nabídka check-inu a docházka
      'Dej partě vědět, že tu jsi': 'Spusť kotvu, ať posádka ví, že tu jsi',
      'Jdu': 'Nalodím se', 'Nejdu': 'Zůstanu na břehu',
      'Kdo jde': 'Na palubě', 'Nová akce': 'Nová plavba', 'Proběhlé akce': 'Proplutá',
      'Co přinést': 'Co naložit', 'Přinesli': 'Naložili', 'Komentáře': 'Lodní deník',
      // chat
      'Ztlumit': 'Zrefovat', 'Zapnout notifikace': 'Vytáhnout plachty',
      'Připnout': 'Uvázat ke stěžni', 'Odepnout': 'Odvázat', 'Hipnout': 'Zatroubit',
      'Napsat': 'Zavolat do kajuty', 'Zatím žádné zprávy': 'Na vysílačce je ticho',
      'Načítám…': 'Točím vinčnou…',
      'Vyzvat kamaráda': 'Vyzvat na regatu',
      // listování akcí na velké kartě: ré = obrat proti větru (zpátky), halza = obrat po větru (dál)
      '‹ dřívější': '‹ ré – dřívější', 'pozdější ›': 'halza – pozdější ›', 'nejbližší': 'zpět na kurz',
    },
    // začátky textů, které pokračují proměnnou částí („Další akce · za 6 dní“)
    starts: [
      ['Další akce', 'Další plavba'], ['Plánovaná akce', 'Plánovaná plavba'], ['Právě probíhá', 'Právě plujeme'],
      ['zbývá ', 'do startu '], ['jde ', 'na palubě '],
    ],
  },
};

const SKIP = '.mtext,.bubble,.bub,.note,.cinote,.kz-story,.kz-nb,input,textarea,select,[contenteditable],script,style,.mname,.chsrow .s,.swfront .s';
let active = null, obs = null;
const touched = new Set();

function mapText(t) {
  const w = WORDS[active];
  if (!w) return null;
  const trimmed = t.trim();
  if (!trimmed) return null;
  if (Object.prototype.hasOwnProperty.call(w.exact, trimmed)) return t.replace(trimmed, w.exact[trimmed]);
  const lead = t.trimStart();
  for (const [a, b] of w.starts) if (lead.startsWith(a)) return t.replace(a, b);
  return null;
}

function fix(node) {
  if (node.nodeType !== 3) return;
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  const orig = node.__kkOrig ?? node.nodeValue;
  const out = mapText(orig);
  if (out == null || out === node.nodeValue) return;
  node.__kkOrig = orig;
  node.nodeValue = out;
  touched.add(node);
}

function walk(root) {
  if (root.nodeType === 3) { fix(root); return; }
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n; while ((n = tw.nextNode())) fix(n);
  root.querySelectorAll?.('[aria-label]').forEach((el) => {
    const a = el.getAttribute('aria-label'), o = el.__kkAria ?? a, out = mapText(o);
    if (out != null && out !== a) { el.__kkAria = o; el.setAttribute('aria-label', out); touched.add(el); }
  });
}

export function setWords(themeId) {
  const next = WORDS[themeId] ? themeId : null;
  if (next === active) return;
  // vrátit původní texty
  touched.forEach((n) => {
    if (n.nodeType === 3 && n.__kkOrig != null) { n.nodeValue = n.__kkOrig; delete n.__kkOrig; }
    else if (n.nodeType === 1 && n.__kkAria != null) { n.setAttribute('aria-label', n.__kkAria); delete n.__kkAria; }
  });
  touched.clear();
  active = next;
  if (obs) { obs.disconnect(); obs = null; }
  if (!active || !document.body) return;
  walk(document.body);
  obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') { const t = m.target; if (t.__kkOrig != null && t.nodeValue !== mapText(t.__kkOrig)) delete t.__kkOrig; fix(t); }
      else m.addedNodes.forEach(walk);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}
