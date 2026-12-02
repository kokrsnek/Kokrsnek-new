// Příručka k aplikaci přímo v aplikaci: stránky PDF jako obrázky (PDF otevřené v aplikaci
// na ploše iOS nejde zavřít). Šipka zpět / gesto od okraje vrací do Party.
import { icon, mono } from './util.js';
import { toast } from './ui.js';

export const PAGES = 17;   // počet stránek v prirucka/ (s-01.jpg …)
const PDF = '/prirucka.pdf';

export function render(root) {
  let first = false;
  try { first = sessionStorage.getItem('kk2ManualFirst') === '1'; sessionStorage.removeItem('kk2ManualFirst'); } catch (e) { /* nic */ }
  const welcome = first ? `<div class="card prwelcome"><b>Vítej v partě!</b> Než se do toho pustíš, mrkni do příručky – je v ní všechno, co aplikace umí.
    <div class="prwhere">Kdykoli ji znovu najdeš: <b>＋</b> → <b>Můj profil a nastavení</b> → ikona <span class="prbook">${mono('book', 18)}</span> <b>knížky</b> vpravo nahoře.</div></div>` : '';
  const pages = Array.from({ length: PAGES }, (_, i) => `<img class="prpage" src="/prirucka/s-${String(i + 1).padStart(2, '0')}.jpg" alt="Strana ${i + 1}" loading="${i < 2 ? 'eager' : 'lazy'}" width="909" height="1286">`).join('');
  root.innerHTML = `<div class="screen prscreen">
    <div class="top"><a class="ibtn" href="#/parta" aria-label="Zpět">${icon('back')}</a><div style="flex:1;min-width:0"><div class="h1">Příručka</div><div class="sub">${PAGES} stran · k aplikaci party</div></div><button class="ibtn" data-prshare aria-label="Sdílet nebo uložit PDF">${icon('share')}</button></div>
    <div class="scroll prpages">${welcome}${pages}<a class="btn block" href="#/parta" style="margin:8px 0 24px">Zavřít příručku</a></div>
  </div>`;
  root.querySelector('[data-prshare]').onclick = async () => {
    const url = location.origin + PDF;
    try {
      // Nejlíp jako soubor (Uložit do Souborů, poslat), jinak jako odkaz.
      const r = await fetch(PDF); const f = new File([await r.blob()], 'KoKrSNeK-prirucka.pdf', { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], title: 'Příručka KoKrŠNeK' });
      if (navigator.share) return await navigator.share({ title: 'Příručka KoKrŠNeK', url });
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Odkaz na PDF zkopírován'); } catch (e) { toast(url); }
  };
}
