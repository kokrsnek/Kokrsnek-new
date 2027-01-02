// Číslo verze a seznam změn. Při každé nové verzi:
//  1) přidej nový záznam NA ZAČÁTEK seznamu CHANGELOG,
//  2) ve sw.js zvyš název mezipaměti (CACHE), ať si telefony stáhnou nové soubory.
export const CHANGELOG = [
  {
    version: '3.82',
    date: '2. 1. 2027',
    items: ['Akce: vpravo nad lištou plavou bubliny s těmi, kdo jsou zrovna online (nejvýš 3, pak „+N“). Klepnutí na bublinu otevře chat s tím člověkem. Po posunutí stránky se bubliny složí do jedné s počtem, klepnutím se zase rozloží.']
  },
  {
    version: '3.81',
    date: '2. 1. 2027',
    items: ['Chat: konverzace se otevře s posledními 10 zprávami, starší se načtou při posunutí nahoru (nebo tlačítkem „Starší zprávy“). Hledání v konverzaci a skok na připnutou zprávu si starší zprávy načtou samy.', 'Chat: zrušeno nahrávání hlasovek (starší hlasovky jdou dál přehrát).', 'Fotky se ukládají ve formátu WebP – o zhruba třetinu menší soubory.']
  },
  {
    version: '3.80',
    date: '2. 1. 2027',
    items: ['Fotky v chatu a u check-inů se ukládají jako soubory: telefon si každou stáhne jen jednou, takže se chat i „Kde jsi?“ otevírají rychleji a šetří se mobilní data. Bez signálu se fotka odešle postaru.']
  },
  {
    version: '3.79',
    date: '2. 1. 2027',
    items: ['Úspora nákladů: profilové fotky a fotky v hlavičce akcí se ukládají jako soubory – telefon si je stáhne jednou a pak je bere ze své paměti. KoKrŠNeK se díky tomu i rychleji spouští.', 'Náklady akce: zrušeno načítání položek z fotky účtenky, položky se zadávají ručně.']
  },
  {
    version: '3.78',
    date: '1. 1. 2027',
    items: ['Přehrát roky: fotky každého ročníku se vybírají náhodně z celého alba (ne jen první záběry), takže se neopakují a každé přehrání je trochu jiné.']
  },
  {
    version: '3.77',
    date: '1. 1. 2027',
    items: ['Přehrát roky: z každého ročníku dopadnou na stůl 3–4 fotky z alba (trochu přes sebe), pak odletí a přijde další rok.']
  },
  {
    version: '3.76',
    date: '1. 1. 2027',
    items: ['Fotky → Podle akce: u akce s víc ročníky je tlačítko „Přehrát roky“. Titulní fotky alb dopadají jako polaroidy od nejstaršího ročníku, na konci se rozloží do mřížky a klepnutím se otevře album daného roku.']
  },
  {
    version: '3.75',
    date: '1. 1. 2027',
    items: ['Fotky: dlaždice ukazují titulní fotku alba (tu, kterou album samo ukazuje jako úvodní), ne první fotku v pořadí.', 'Fotky: fotky se načítají i u alb níž na stránce, ne jen u prvních.']
  },
  {
    version: '3.74',
    date: '1. 1. 2027',
    items: ['Fotky: dlaždice alb ukazují úvodní fotku z alba (když akce nemá vlastní fotku v hlavičce). Načítají se postupně při posouvání a telefon si je pamatuje, takže příště jsou vidět hned.']
  },
  {
    version: '3.73',
    date: '1. 1. 2027',
    items: ['Úprava akce: nová položka „Fotka v hlavičce“ – vybrat, změnit nebo odebrat. U akce s trasou se tahle fotka v hlavičce střídá s trasou spolu s fotkami z alba.']
  },
  {
    version: '3.72',
    date: '1. 1. 2027',
    items: ['Akce s trasou: v hlavičce se trasa každých 6 s plynule střídá s fotkami z alba (a s fotkou v hlavičce, je-li nastavená). Tečky nahoře ukazují, co je vidět; klepnutím na ně nebo přejetím prstem se přepne hned. Během přehrávání trasy se nestřídá.']
  },
  {
    version: '3.71',
    date: '1. 1. 2027',
    items: ['Aktualizace z lišty nahoře: aplikace se znovu načte až po stažení celé nové verze, takže už nezůstane viset na prázdné obrazovce.']
  },
  {
    version: '3.70',
    date: '1. 1. 2027',
    items: ['Poloha v chatu: klepnutí na mapku otevře velkou mapu přímo v KoKrŠNeKu se špendlíkem, tvou polohou, vzdáleností a tlačítkem Navigovat. Z aplikace se neodchází, takže po návratu už není bílá stránka.']
  },
  {
    version: '3.69',
    date: '1. 1. 2027',
    items: ['Poloha v chatu: po návratu z Google Map nebo Mapy.com už nezůstává bílá prázdná stránka. Navigace na iPhonu otevírá aplikaci Google Mapy napřímo.']
  },
  {
    version: '3.68',
    date: '1. 1. 2027',
    items: ['Chat: tlačítko + otevře malou bublinu přímo nad sebou (Fotka, Poloha, Hlasovka) ve stejném stylu jako hlavní nabídka pod zeleným plusem. Plus se přitom otočí na křížek.']
  },
  {
    version: '3.67',
    date: '1. 1. 2027',
    items: ['Chat: pod tlačítkem + je fotka, poloha i hlasovka, s ikonami ve stylu KoKrŠNeKu. Samostatné tlačítko mikrofonu zmizelo.', 'Plánovaná zpráva: místo hodin vedle pole stačí podržet tlačítko Odeslat.', 'Poloha ve zprávě: klepnutí na mapku rovnou otevře Mapy.com, modrá šipka v rohu spustí navigaci v Google Mapách.']
  },
  {
    version: '3.66',
    date: '1. 1. 2027',
    items: ['Chat: přes tlačítko + jde poslat poloha. Na mapě si posuneš špendlík (třeba na místo srazu), přidáš poznámku Jsem tady / Sraz tady / Čekáme tady nebo vlastní a ve zprávě přijde mapka s názvem místa.', 'Klepnutím na polohu ve zprávě se otevře Mapy.com nebo navigace.']
  },
  {
    version: '3.65',
    date: '1. 1. 2027',
    items: ['Plánované zprávy: po odeslání už v chatu nezůstává prázdný žlutý proužek.', 'Když server odešle tvou naplánovanou zprávu, přijde ti oznámení „Naplánovaná zpráva odeslána“.']
  },
  {
    version: '3.64',
    date: '31. 12. 2026',
    items: ['Trasa pochodu z víc GPX: vyber najednou třeba cestu tam i zpět – spojí se podle času do jedné trasy a animace. Pauza mezi nimi (oběd) se sama zapíše jako zastávka.']
  },
  {
    version: '3.63',
    date: '31. 12. 2026',
    items: ['Komentář u check-inu: při psaní už pole neposkakuje, nezůstává pod ním velké prázdné místo a kurzor je tam, kde píšeš.']
  },
  {
    version: '3.62',
    date: '30. 12. 2026',
    items: ['Oprava plánovaných zpráv: zpráva s nastaveným časem se už neodešle hned, ale počká na svůj čas.']
  },
  {
    version: '3.61',
    date: '30. 12. 2026',
    items: ['Plánované zprávy v chatu: když píšeš, ťukni na hodiny v poli a vyber čas (za 1 h, večer, ráno, jindy…). V soukromém chatu jde i „až bude online“ – zpráva odejde, jakmile se druhý objeví v aplikaci.', 'Naplánovaná zpráva čeká v chatu čárkovaná (vidíš ji jen ty) s volbami Změnit čas, Poslat hned a Zrušit; nahoře je proužek s počtem naplánovaných. Odešle ji server, i když máš telefon vypnutý.', 'Vodácký vzhled: v otevřeném chatu už nad polem pro psaní nejsou vlnky.']
  },
  {
    version: '3.60',
    date: '30. 12. 2026',
    items: ['Ve všech vzhledech pole pro psaní v chatu (i komentář u check-inu) plynule navazuje na dolní lištu – žádné mezery ani prosvítající pozadí.', 'Zápisník: hlavička otevřeného chatu je zase nahoře (boční záložky ji posouvaly doprostřed).']
  },
  {
    version: '3.59',
    date: '30. 12. 2026',
    items: ['Vodácký vzhled: pole pro psaní v chatu teď navazuje na dolní lištu, mezi vlnkami už neprosvítá pozadí.']
  },
  {
    version: '3.58',
    date: '30. 12. 2026',
    items: ['Aplikace sama hlídá novou verzi (při spuštění, při návratu do ní a každých 30 minut). Když je k dispozici, ukáže nahoře proužek „Nová verze … Klepni pro aktualizaci“.']
  },
  {
    version: '3.57',
    date: '30. 12. 2026',
    items: ['Animace se šneky se přehraje jen poprvé po nové verzi. Při dalším otevření se na 1 sekundu ukáže logo s nápisem KoKrŠNeK. Celou animaci si pustíš kdykoli v Partě.']
  },
  {
    version: '3.56',
    date: '30. 12. 2026',
    items: ['Hledání ve zprávách: u každého výsledku je vidět, v jaké konverzaci je (např. Šuraj → Android, Šuraj → Celá parta).', 'Výsledky hledání jdou normálně rolovat – tah prstem už hledání nezavře. Zavřeš ho smazáním textu nebo tahem nahoru po řádku hledání.']
  },
  {
    version: '3.55',
    date: '30. 12. 2026',
    items: ['Chat: tlačítko Odeslat a tlačítko Hry nahoře jsou zase vidět ve stylech Značení, Chata, Zápisník, Komiks a Western (ikona splývala s pozadím).']
  },
  {
    version: '3.54',
    date: '30. 12. 2026',
    items: ['Dolní lišta je vidět všude – v detailu akce, v otevřeném chatu, v profilu i ve hrách. Při psaní se schová.', 'Karta „KoKrŠNeK 2026“ má vzhled podle zvoleného stylu zobrazení. Odswipuješ ji do strany a ukáže se zase až další den; nabízí se do konce ledna.']
  },
  {
    version: '3.53',
    date: '30. 12. 2026',
    items: ['Po uložení úpravy akce se aplikace zeptá „Odeslat notifikaci o změně?“ – Ano pošle všem oznámení, co se změnilo (termín, místo, název, popis, program, trasa), Ne nepošle nic.']
  },
  {
    version: '3.52',
    date: '30. 12. 2026',
    items: ['Zkouška pro správce: dolní lišta (Akce, Kde jsi?, +, Chat, Fotky) je vidět všude – v detailu akce, v otevřeném chatu, v profilu, ve hrách. Při psaní se schová, ať nepřekáží klávesnici.']
  },
  {
    version: '3.51',
    date: '30. 12. 2026',
    items: ['Seznam chatů se ukáže hned celý: poslední zprávy si aplikace pamatuje v telefonu a sleduje je i mimo obrazovku Chat, takže při návratu už nečekáš na načtení (hlavně na slabém signálu).']
  },
  {
    version: '3.50',
    date: '30. 12. 2026',
    items: ['Chat: nepřečtené chaty mají nahoře vlastní sekci „Nepřečtené“ – avatar s pulzujícím kroužkem, v rohu počet nových zpráv a tučný text. Po přečtení se chat vrátí mezi ostatní.', 'Oznámení o check-inech se zapínají spolu se všemi notifikacemi. Kdo je nechce, vypne je zvonečkem v „Kde jsi?“.']
  },
  {
    version: '3.49',
    date: '30. 12. 2026',
    items: ['Když se sejde víc oslav najednou, oznámení jdou za sebou jako karty: po OK karta odletí a další spadne shora. Tečky nahoře ukazují, kolik jich ještě zbývá.', 'Jméno oslavence svítí v pulzující pilulce a kdo má profilovou fotku, má ji přes celou hlavičku karty – u narozenin i u svátku.']
  },
  {
    version: '3.48',
    date: '29. 12. 2026',
    items: ['Trasa v kronice se klikatí méně pravidelně – občas jdou dvě zastávky po sobě po stejné straně a nejsou vždy úplně u kraje.']
  },
  {
    version: '3.47',
    date: '29. 12. 2026',
    items: ['Trasa v kronice: start nahoře, zastávky střídavě vpravo a vlevo rovnoměrně po celém zápisu, čára se mezi nimi klikatí dolů k cíli (web i PDF).', 'Každá zastávka s popisem má v kronice vlastní odstavec a popis rozvede Gemini do pár vět (bez vymýšlení nových faktů).']
  },
  {
    version: '3.46',
    date: '29. 12. 2026',
    items: ['Zelená trasa v kronice (sešit i PDF) vede shora dolů podle ujeté vzdálenosti – start nahoře, cíl dole – a zastávky jsou rozložené rovnoměrně přes celý zápis. Okružní trasa se už nekříží.', 'Kronika už nezačíná větou „Sešlo se nás…“.', 'Vícedenní akce mají v hlavičce rozsah dat (např. 25.–27. září 2026) a u trasy den („V sobotu 26. září jsme ujeli…“). Akce s kolem v názvu píšou „vyjížďka“ a „dojeli“.']
  },
  {
    version: '3.45',
    date: '29. 12. 2026',
    items: ['U každé zastávky trasy (i startu a cíle) jde napsat, co se tam dělo. Popisy se v kronice propíšou do odstavce „Z cesty…“ a v PDF k zastávkám v tabulce trasy.']
  },
  {
    version: '3.44',
    date: '29. 12. 2026',
    items: ['V mapě zastávek přes celý displej jde zastávku chytit prstem a posunout po trase – přichytává se k trase a ukazuje kilometr a čas.', 'Mapa přes celý displej se po otevření usadí na celou trasu.']
  },
  {
    version: '3.43',
    date: '29. 12. 2026',
    items: ['Úprava zastávky na trase nabízí místa v okolí (hospody, kavárny, památky…). Při psaní se filtrují, ťuknutím se název doplní – nebo napiš vlastní.']
  },
  {
    version: '3.42',
    date: '29. 12. 2026',
    items: ['Mapa zastávek v úpravě akce se ťuknutím otevře přes celý displej, se jmény zastávek. Ťuknutí na zastávku mapu zavře a rovnou otevře její úpravu.', 'Malá mapa zastávek ukazuje po otevření celou trasu (dřív mohla být přiblížená jen na kousek).']
  },
  {
    version: '3.41',
    date: '29. 12. 2026',
    items: ['Úprava akce: pod nahranou trasou je mapa se zastávkami a časová osa. Šerif přejmenuje start, zastávky i cíl, zastávku posune po trase, smaže nebo přidá novou („+ zastávka sem“).', 'Zastávka bez času se v legendě a kronice ukáže bez času místo chyby.']
  },
  {
    version: '3.40',
    date: '29. 12. 2026',
    items: ['Nový text ve formuláři Navrhni akci: „Návrh akce dostane šerif, který ji přidá do kalendáře.“']
  },
  {
    version: '3.39',
    date: '29. 12. 2026',
    items: ['Členové můžou v menu + navrhnout akci. Správce dostane upozornění a v „Návrhy akcí“ ji schválí (otevře se předvyplněná akce) nebo zamítne s důvodem.', 'Autor návrhu dostane upozornění, jak správce rozhodl, a v Návrzích akcí vidí stav svých nápadů.']
  },
  {
    version: '3.38',
    date: '28. 12. 2026',
    items: ['Úprava kroniky má záložku „Upravit text“: správce v ní ručně opraví drobnosti v celém zápisu a uloží ho bez přepisování.', 'Když se zápis po ruční úpravě znovu přepíše podle poznámek, ruční opravy zůstanou.']
  },
  {
    version: '3.37',
    date: '28. 12. 2026',
    items: ['PDF kroniky je připravené na oboustranný tisk: u hřbetu je širší okraj – liché stránky vlevo, sudé vpravo. V sešitovém zápisu se podle toho přesouvá i děrování a červená linka.', 'Zelená trasa v PDF zápisu končí v cíli nad tabulkou trasy a fotkami; zastávky na pravé straně už neskáčou na konec stránky.']
  },
  {
    version: '3.36',
    date: '28. 12. 2026',
    items: ['Bublina s názvem zastávky při přehrávání trasy už neuteče mimo mapu – u okraje se přitiskne dovnitř, nahoře se ukáže pod tečkou.']
  },
  {
    version: '3.35',
    date: '28. 12. 2026',
    items: ['V poznámkách do kroniky si správce vybere styl přepisu – Normální, Trampský nebo Vtipný – s ukázkou, jak bude zápis znít.']
  },
  {
    version: '3.34',
    date: '28. 12. 2026',
    items: ['Správce má v Kronice tužku: napíše poznámky (co doplnit nebo opravit) a zápis se podle nich přepíše. Upravený zápis vidí všichni i v PDF a jde vrátit původní.']
  },
  {
    version: '3.33',
    date: '28. 12. 2026',
    items: ['V kronice (sešit) už popisky zastávek nepřerušují čáru trasy ani linky papíru a název zastávky se nezalomí.']
  },
  {
    version: '3.32',
    date: '28. 12. 2026',
    items: ['Přehrávání trasy začíná bublinou s názvem startu; start je i v legendě pod mapou.', 'Delší rozsah teplot (např. −4 až −2°) se v dlaždici počasí nezalomí.', 'Nad albem a počasím už nezůstává prázdná čára.']
  },
  {
    version: '3.31',
    date: '28. 12. 2026',
    items: ['U proběhlé akce jsou album a počasí vedle sebe: album ukazuje náhledy prvních fotek z Google Fotek a počet dalších, počasí velkou teplotu.', 'Když album náhledy nevrátí, ukážou se fotky z check-inů u akce.']
  },
  {
    version: '3.30',
    date: '28. 12. 2026',
    items: ['Přehrávání trasy na konci ukáže i název cíle a čas příchodu; cíl je i v legendě pod mapou.', 'Na hlavičce s mapou trasy už nesvítí tlačítko pro fotku.']
  },
  {
    version: '3.29',
    date: '28. 12. 2026',
    items: ['Správce si v Partě může zapnout „Zobrazit KoKrŠNeK jako člen“ a vidět vše bez správcovských tlačítek (jen v tom zařízení).']
  },
  {
    version: '3.28',
    date: '28. 12. 2026',
    items: ['Akce s trasou z GPX mají v hlavičce místo obrázku mapu trasy s kilometry, stoupáním a časem.', 'Tlačítkem ▶ (nebo klepnutím na mapu) se trasa přehraje: čára se postupně kreslí, tečka ukazuje kilometry a čas a na zastávkách se zastaví s názvem. Přehrávat jde i mapu v kronice.']
  },
  {
    version: '3.27',
    date: '28. 12. 2026',
    items: ['Nová a upravovaná akce: u pole Místo je našeptávač míst z Mapy.com (podniky, obce, ulice i adresy).']
  },
  {
    version: '3.26',
    date: '27. 12. 2026',
    items: ['Check-in je „právě tady“ 3 hodiny (dřív 24). Skončí dřív, když uděláš nový nebo otevřeš KoKrŠNeK dál než 500 m od místa.', 'Půl hodiny před koncem přijde „Jsi tu ještě?“ – Ano prodlouží check-in o další 3 hodiny, Ne ho ukončí.']
  },
  {
    version: '3.25',
    date: '26. 12. 2026',
    items: ['Sudoku: nové sjednocené plné ikony nástrojů, nápověda má počet v odznaku a popisky jsou na jeden řádek.']
  },
  {
    version: '3.24',
    date: '26. 12. 2026',
    items: ['Sudoku: nové tlačítko „Vymazat vše“ smaže všechny zapsané číslice i poznámky (s potvrzením, jde vrátit přes Zpět).']
  },
  {
    version: '3.23',
    date: '26. 12. 2026',
    items: ['Detail akce: datum je jako kalendářní lístek a vedle něj lajky se srdíčkem a „Do kalendáře“.', 'Detail akce: komentáře jsou hned pod „Kdo jde“, pak „Co přinést“ a historie akce až na konci.']
  },
  {
    version: '3.22',
    date: '24. 12. 2026',
    items: ['Správce může člena bez oznámení požádat o jejich zapnutí (přeškrtnutý zvoneček v Chatu nebo karta člena v Partě). Člen při příštím otevření uvidí okno s tlačítkem Zapnout.']
  },
  {
    version: '3.21',
    date: '24. 12. 2026',
    items: ['Narozeniny: oslavenec dostane v 8:00 upozornění „Dnes máš narozeniny 🎂 Připrav pro kamarády lahev 🍾“.']
  },
  {
    version: '3.20',
    date: '24. 12. 2026',
    items: ['Check-in se otevře hned po zjištění polohy, místa v okolí se doplní, až dorazí. Hledání míst se předem „zahřeje“, takže je rychlejší.']
  },
  {
    version: '3.19',
    date: '20. 12. 2026',
    items: ['Hry: tlačítka Vzdát a Ukončit mají nové ikony (vlajka a stopky).']
  },
  {
    version: '3.18',
    date: '19. 12. 2026',
    items: ['Hry: pod každou hrou je „🏳️ Vzdát“ (soupeř vyhrává).', 'Hry: když soupeř 3 dny nehraje, jde hru „⏹ Ukončit“ a vyhrává ten, kdo táhl naposledy. V seznamu her je u takové hry „⏳ dny bez tahu“.', 'Sudoku závod: když máš dořešeno a soupeř 3 dny ne, ukončením vyhráváš ty.', 'Den před vypršením lhůty přijde upozornění, že je rozehraná hra a při nečinnosti můžeš prohrát.']
  },
  {
    version: '3.17',
    date: '19. 12. 2026',
    items: ['Hlavičky Akcí, Kde jsi?, Chatu a Fotek zůstávají při posouvání nahoře.']
  },
  {
    version: '3.16',
    date: '11. 12. 2026',
    items: ['Náklady akce: pod účtenkou je pro členy „Přispěju taky“ s QR platbou. QR kódy na příspěvek mají ve zprávě pro příjemce název akce.']
  },
  {
    version: '3.15',
    date: '11. 12. 2026',
    items: ['Náklady akce: nový box „Nahrát fotku dokladu“ – z fotky účtenky se samy načtou položky, množství a ceny. Nové řádky jsou podbarvené, ať je před uložením zkontroluješ.']
  },
  {
    version: '3.14',
    date: '10. 12. 2026',
    items: ['Kde jsi?: swipe po fotkách v check-inu listuje jen fotkami, záložka se nepřepne (ani na poslední fotce). Swipe jinde na kartě přepíná Feed / Mapa / Místa jako dřív.']
  },
  {
    version: '3.13',
    date: '10. 12. 2026',
    items: ['Check-in: „Místa v okolí“ nabízejí přednostně hospody, restaurace, památky a přírodu do 500 m; obchody a firmy jen když nic jiného poblíž není.']
  },
  {
    version: '3.12',
    date: '10. 12. 2026',
    items: ['Check-in: při psaní místa se nabízejí návrhy z Mapy.com, nejbližší nahoře i se vzdáleností.']
  },
  {
    version: '3.11',
    date: '10. 12. 2026',
    items: ['Check-in: když posuneš špendlík na mapě, „Místa v okolí“ se načtou znovu kolem nového místa.']
  },
  {
    version: '3.10',
    date: '10. 12. 2026',
    items: ['Check-in: u „Jak ses sem dostal“ přibyl Autobus a Vlak.']
  },
  {
    version: '3.09',
    date: '9. 12. 2026',
    items: ['Pro správce: u čekající žádosti o přijetí je vidět celý e-mail.']
  },
  {
    version: '3.08',
    date: '8. 12. 2026',
    items: ['Oprava přihlášení: kdo měl v telefonu ještě přihlášení ze staré aplikace (heslo party), uvidí teď normální přihlášení přes Google nebo e-mail. Dřív se mu nenačítal chat.']
  },
  {
    version: '3.07',
    date: '8. 12. 2026',
    items: ['Přihlášení přes Google teď běží přímo přes kokrsnek.cz, takže funguje i v aplikaci přidané na plochu iPhonu.']
  },
  {
    version: '3.06',
    date: '2. 12. 2026',
    items: ['Nový vzhled Regata: závodní plachetnice, signální vlajky a jachtařská mluva – posádka, vysílačka, kotviště, kajuta, „Nalodím se“ a „Zůstanu na břehu“. Přepneš ho v Partě (＋ → Můj profil a nastavení) v části Vzhled.']
  },
  {
    version: '3.05',
    date: '2. 12. 2026',
    items: ['Oprava k zobrazovaným jménům: u člověka s přezdívkou zase funguje zelená tečka „online“, hipnutí i hry z chatu.',
      'Pro správce: v seznamu chatů je u každého zvoneček, jestli má zapnutá upozornění (přeškrtnutý = vypnutá).']
  },
  {
    version: '3.04',
    date: '2. 12. 2026',
    items: ['Zobrazované jméno: tužkou v Partě si nastavíš, jak tě ostatní uvidí. Docházka, chaty, komentáře i odznaky ti zůstanou, mění se jen to, co je vidět (i v upozorněních).']
  },
  {
    version: '3.03',
    date: '2. 12. 2026',
    items: ['Chat: zpráva, která přišla hned po otevření vlákna, už nezůstane viset jako nepřečtená (jednička u Chatu). Odchodem z vlákna je všechno v něm přečtené.']
  },
  {
    version: '3.02',
    date: '2. 12. 2026',
    items: ['Noví členové party (třeba Petra) jsou teď vidět v chatu, v nabídce „Komu napíšeš?“, při přeposílání, ve výzvách ve hrách i v Kde jsi.']
  },
  {
    version: '3.01',
    date: '2. 12. 2026',
    items: [
      'Příručka k aplikaci: Parta (＋ → Můj profil a nastavení) → ikona knížky vpravo nahoře. Jde i uložit nebo poslat jako PDF. Noví členové ji uvidí hned po prvním spuštění.',
      'QR kód vpravo nahoře v Partě: ukaž ho kamarádovi a aplikaci si otevře taky.',
      'Chat: potáhni zprávu doprava = odpověď, doleva = přeposlat, připnout, upravit, smazat. Ťuknutím na bublinu přidáš reakci (naše emoji, ＋ = všechny).',
      'Svátky: v den svátku se nahoře objeví proužek s kytičkou a tlačítkem Popřát. Proužek narozenin i svátků ladí se zvoleným vzhledem.',
      'Fotky: odznak nových alb zmizí po otevření Fotek.',
      'Piškvorky: větší potvrzovací bublina s odpočtem 9 sekund.'
    ]
  },
  {
    version: '3.00',
    date: '1. 12. 2026',
    items: [
      'Nový KoKrŠNeK je tady! Od 1. prosince je to jediná aplikace party na kokrsnek.cz.',
      'Nainstaluj si aplikaci na plochu: v Safari klepni na Sdílet ⬆︎ → Přidat na plochu (v Chrome na Androidu ⋮ → Přidat na plochu).',
      'Zapni si upozornění: Parta → Notifikace v tomhle telefonu – ať ti neuteče nová akce, zpráva ani check-in.',
      'Povol polohu: při prvním check-inu v „Kde jsi?“ potvrď přístup k poloze – aplikace pak pozná, kde jsi, a ukáže počasí na akci.'
    ]
  },
  {
    version: '2.76',
    date: '30. 11. 2026',
    items: ['Konec „(a)“ ve hrách: „Vyhrál jsi“ / „Vyhrála jsi“, „Vyhrál počítač“, „Vyhrála Dáša“ – podle toho, kdo vyhrál. Stejně v upozorněních, v sudoku a u příspěvků (přispěl / přispěla).',
      'Piškvorky: potvrzovací bublina si sedne vedle vybraného políčka tam, kde nezakryje zahrané značky.']
  },
  {
    version: '2.75',
    date: '30. 11. 2026',
    items: ['Piškvorky: tah se potvrzuje. Klepnutím políčko jen vybereš (zvýrazní se i řádek a sloupec) a vedle něj naskočí zelená pulzující bublina s odpočtem. Klepnutím na ni tah potvrdíš hned, jinak se po 9 sekundách zapíše sám. Jiným klepnutím výběr přesuneš.']
  },
  {
    version: '2.74',
    date: '30. 11. 2026',
    items: ['Po gestu zpět od levého okraje už znovu nepřejede zavíraná obrazovka – návrat je jeden plynulý pohyb.']
  },
  {
    version: '2.73',
    date: '30. 11. 2026',
    items: ['Gesto zpět od levého okraje v detailu akce už nepřepíná na vedlejší akci, ale vrací zpátky. Listování mezi akcemi funguje dál tahem uprostřed obrazovky.']
  },
  {
    version: '2.72',
    date: '30. 11. 2026',
    items: ['Kronika je zatím ve zkušebním provozu – vidí ji jen správci.']
  },
  {
    version: '2.71',
    date: '30. 11. 2026',
    items: [
      'Zápis do kroniky: písmo sedí na linkách sešitu – nadpis, program i text.',
      'Místo emoji jsou v Zápisu ručně kreslené trampské ikonky (oheň, plecháček, čertík, perníček, kytara, špekáček, kotlík, stan, batoh, šnek…). Emoji, které nemají trampskou podobu, se vynechají.',
      'Trasa pochodu vede zeleně shora dolů pod celým textem. Zastávky (start, U Hastrmana, Lysice…, cíl) mají kroužek s ikonkou a časem a text je obtéká. Stejně vypadá i PDF.'
    ]
  },
  {
    version: '2.70',
    date: '30. 11. 2026',
    items: [
      'Program akce se skládá po bodech: čas se vybírá v políčku po půlhodinách, text se jen dopíše. „＋ Přidat bod“ nabídne další půlhodinu.',
      'Tlačítko „Odebrat“ u trasy GPX se ukáže, jen když je trasa nahraná.'
    ]
  },
  {
    version: '2.69',
    date: '30. 11. 2026',
    items: [
      'Zápis do kroniky je teď trampský vandrbuch: ručně psané písmo v linkovaném sešitu, fotky jako polaroidy přilepené páskou a razítko osady. Trasa pochodu je nakreslená tužkou pod textem.',
      'Kronika vypráví celými větami: „Gudas dovezl svařák a Pif rum, Iva přinesla chleba…“ – kdo kdy dorazil, co kdo přinesl, co se psalo v komentářích a v chatu.',
      'PDF v záložce Zápis vypadá stejně jako sešit.',
      'Správce má v Partě ukázkovou kroniku Mikuláše s trasou, check-iny a komentáři (jen na ukázku, nic se neukládá).'
    ]
  },
  {
    version: '2.68',
    date: '30. 11. 2026',
    items: [
      'Kronika akce se otevírá na vlastní obrazovce. V detailu akce zůstává jen malá karta s odkazem „Otevřít kroniku ›“.',
      'Kronika je souvislý text složený z dat akce (kdy, kde, kdo byl, kdo kdy dorazil, co kdo přinesl, hlášky a komentáře) a má dvě záložky: Zápis (papírová kronika) a Článek.',
      'PDF se teď vytvoří přímo v telefonu (i s fotkami) a jde uložit do Souborů nebo poslat – v Zápisu jako papírová kronika, v Článku v barvách aplikace. Funguje i pro celou roční kroniku.',
      'Správce může v úpravě akce doplnit program dne, náhradní GPS místa a trasu pochodu z GPX. Kronika pak ukáže program, mapu trasy se zastávkami, kilometry, stoupání a výškový profil – a to vše i v PDF.'
    ]
  },
  {
    version: '2.67',
    date: '30. 11. 2026',
    items: [
      'Kronika akce: nově i check-iny (kdo kdy dorazil, fotky), co kdo přinesl a nejlepší komentáře.',
      'Kronika roku: všechny proběhlé akce roku za sebou (odkaz „Kronika roku ›“ pod kronikou akce), přepínání let.',
      'Kroniku akce i celého roku jde uložit jako PDF – tlačítko „Uložit jako PDF“ otevře tisk, kde zvolíš uložení do souborů.'
    ]
  },
  {
    version: '2.66',
    date: '30. 11. 2026',
    items: [
      'Černobílé ikony ve stylu her i u příspěvku na akci (měšec s Kč) a v kronice akce (kniha, zprávy v chatu, fotky).'
    ]
  },
  {
    version: '2.65',
    date: '30. 11. 2026',
    items: [
      'Místa: vlastní trofej náčelníka i pro ostatní naše místa – Hastrman má vodníkův hrnek („dušičky pod pokličkou“), Funibrouk krovky brouka („1978 · aljaška“) a Sjíždění záchranný kruh („hlavně se necvaknout“).'
    ]
  },
  {
    version: '2.64',
    date: '30. 11. 2026',
    items: [
      'Místa: náčelník našeho místa má na otevřené kartě trofej – dřevěný plátek s letokruhy a jménem přes spodní okraj fotky. Pod ní titul, jak dlouho vládne, pořadí vyzyvatelů a historie převratů.'
    ]
  },
  {
    version: '2.63',
    date: '30. 11. 2026',
    items: [
      'Místa: místo odkazu „Otevřít v Google Mapách“ je v pravém dolním rohu fotky otevřené karty pulzující kolečko se špendlíkem – klepnutím otevřeš místo v mapách.'
    ]
  },
  {
    version: '2.62',
    date: '29. 11. 2026',
    items: [
      'Hry: černobílé ikony i u tlačítek Hrát proti počítači, Hrát sám a Sudoku dne, u počítače jako soupeře a u tlačítka her v soukromém chatu.'
    ]
  },
  {
    version: '2.61',
    date: '29. 11. 2026',
    items: [
      'Hry mají nové jednotné ikony (piškvorky, lodě, pexeso, sudoku) – v dlaždicích her i na tlačítku Vyzvat.',
      'Chat: v hlavičce jsou čtyři pulzující kolečka s hrami – jedním klepnutím otevřeš rovnou danou hru.'
    ]
  },
  {
    version: '2.60',
    date: '29. 11. 2026',
    items: [
      'Narozeniny mají vlastní dort-ulitu v našem stylu místo obyčejného 🎂 – v kalendáři, v proužcích a na kartě narozenin, v okně s přáním i v seznamu lidí. Barva se mění podle vzhledu.'
    ]
  },
  {
    version: '2.59',
    date: '29. 11. 2026',
    items: [
      'Místa: otevřená karta sedí těsně pod horním okrajem – nad ní už nejsou vidět kousky jiných karet.'
    ]
  },
  {
    version: '2.58',
    date: '29. 11. 2026',
    items: [
      'Místa: Bouda, Hastrman a Funibrouk mají na kartě vlastní fotku místa.',
      'Místa: otevřená karta už se nahoře neschovává pod horní okraj telefonu.'
    ]
  },
  {
    version: '2.57',
    date: '29. 11. 2026',
    items: [
      'Místa: otevřená karta vždy začíná nahoře na obrazovce, i když byla níž nebo bylo otevřené jiné místo.',
      'Místa: check-in s názvem našeho místa („Na boudě“) do 2 km od něj se taky spojí s ním (nepřesné GPS). Do náčelníka se to nepočítá.'
    ]
  },
  {
    version: '2.56',
    date: '29. 11. 2026',
    items: [
      'Místa: místo seznamu čtvercové karty dvě vedle sebe – s poslední fotkou z místa, počtem check-inů, náčelníkem a lidmi, kteří tam byli. Klepnutím se karta roztáhne a ukáže detail.'
    ]
  },
  {
    version: '2.54',
    date: '29. 11. 2026',
    items: [
      'Starostové: do titulu se počítá jen ověřený check-in – telefon byl při odeslání opravdu do 500 m od místa. Ručně posunutý špendlík nebo check-in bez polohy se zapíše normálně, jen se nepočítá (platí naplno od 1. 12.).',
      'Ve formuláři check-inu u našich míst je vidět, jestli se check-in do starosty počítá („👑 Ověřeno polohou telefonu“), nebo ne.'
    ]
  },
  {
    version: '2.53',
    date: '29. 11. 2026',
    items: [
      'Místa: check-iny na našich známých místech se spojí do jedné položky bez ohledu na název („Na Boudě“ i „Bouda“ = Bouda). Rozhoduje poloha do 500 m, u check-inu bez polohy název.'
    ]
  },
  {
    version: '2.52',
    date: '29. 11. 2026',
    items: [
      'Oprava: kalendář a karta narozenin u lidí bez aplikace ukazují, jak jim říkáme (Ája, Miška…), ne křestní jméno.',
      'Oprava: odznak 👑 Starosta se teď opravdu přidělí, když získáš titul na některém z našich míst (stejně tak Diktátor a Převrat).'
    ]
  },
  {
    version: '2.51',
    date: '29. 11. 2026',
    items: [
      'Místa: bez pořadových čísel (1., 2., …). Řazení zůstává podle počtu check-inů.'
    ]
  },
  {
    version: '2.50',
    date: '29. 11. 2026',
    items: [
      'Místa: řádky check-inů v rozbaleném místě jsou zarovnané – jména pod sebou vlevo, fotka před datem a data pod sebou vpravo.'
    ]
  },
  {
    version: '2.49',
    date: '29. 11. 2026',
    items: [
      'Starostové našich míst! Kdo má na Boudě, u Hastrmana, na Funibrouku nebo na Sjíždění nejvíc check-inů za posledních 60 dní (max. 1 za den), získá titul: 👑 Pán Boudy, Hastrmanův kmotr, Strážce Funibrouka, Vládce Sjíždění. Při shodě titul drží dosavadní starosta.',
      'Notifikace: nový titul, převrat (když tě někdo sesadí), varování, že tě někdo dotahuje, a 1. den v měsíci shrnutí starostů.',
      'Starosta je vidět na mapě u štítku místa, v Místech (pořadí a historie vlády) i v profilu. Nové odznaky: 👑 Starosta, 🗿 Diktátor (90 dní vlády) a ⚔️ Převrat.'
    ]
  },
  {
    version: '2.48',
    date: '29. 11. 2026',
    items: [
      'Kde jsi? → Mapa: známá místa (Bouda, Funibrouk, Hastrman, Sjíždění) mají na mapě čitelný popisek. Klepnutím na něj se otevřou Místa rovnou rozbalená na tom místě.',
      'Na velké mapě má bublina známého místa tlačítko „Zobrazit v Místech ›“.'
    ]
  },
  {
    version: '2.47',
    date: '29. 11. 2026',
    items: [
      'Check-in může mít až 4 fotky. Ve feedu se dají posouvat do strany, v detailu je první velká a ostatní pod ní (klepnutím se zvětší).',
      'Po aktualizaci na novou verzi vyskočí okno s novinkami. Kdo přeskočil víc verzí, uvidí všechny změny od své minulé verze.',
      'Parta: import z Google Kalendáře je schovaný úplně dole pod verzí (akce se teď zakládají přímo v aplikaci).'
    ]
  },
  {
    version: '2.46',
    date: '29. 11. 2026',
    items: [
      'Parta: tlačítko „＋ Přidat člověka“ je teď nad seznamem lidí bez aplikace jako první položka.'
    ]
  },
  {
    version: '2.45',
    date: '29. 11. 2026',
    items: [
      'Narozeniny a svátky se berou z databáze místo z kódu. Správce je nastaví v kartě úpravy člena: den a měsíc narozenin, křestní jméno (kvůli svátku) a oslovení v přání.',
      'Dosavadní seznam party (i lidé bez aplikace) se do databáze převede sám při prvním otevření správcem – nic se neztratí.',
      'Ranní notifikace o narozeninách a svátcích bere údaje také z databáze.',
      'Parta (správce): nový seznam „Lidé bez aplikace“ – narozeniny, svátek a oslovení lidí z party, kteří aplikaci nepoužívají. Jde je upravit, přidat i smazat.'
    ]
  },
  {
    version: '2.44',
    date: '29. 11. 2026',
    items: [
      'Fotky z chatů: jezdec rychlého posuvníku vpravo už nepřekrývá rok ani měsíc – popisek, přes který zrovna jede, se schová a po odjetí se zase ukáže.'
    ]
  },
  {
    version: '2.43',
    date: '29. 11. 2026',
    items: [
      'Profil člena (jen správci): nová karta 🔒 Osobní údaje – jméno, příjmení, telefon a adresa bydliště. Telefon jde rovnou vytočit, adresa otevře mapu.',
      'Údaje vidí a upravují jen správci (hlídá to i databáze). Ukládat půjde od 1. 12. v 1:00, po vypnutí staré verze.'
    ]
  },
  {
    version: '2.42',
    date: '29. 11. 2026',
    items: [
      'Parta (správce): klepnutím na člena se otevře úprava – změna jména v partě, role člen/správce, odkaz na profil a odebrání z party. Menu „…“ zmizelo.',
      'Při změně jména upozorní, že docházka, chaty a odznaky se vedou pod jménem.'
    ]
  },
  {
    version: '2.41',
    date: '29. 11. 2026',
    items: [
      'Kalendář: narozeniny při otevření měsíce „spadnou“ ze dne dolů do seznamu stejně jako akce, jako tenký proužek s datem, jménem a za kolik dní.',
      'Proužek s narozeninami se ukazuje i u vybraného dne.'
    ]
  },
  {
    version: '2.40',
    date: '29. 11. 2026',
    items: [
      'Kalendář: narozeniny u vybraného dne se ukazují jako jednořádkový proužek pod nadpisem (dřív se zobrazovaly jako rozbitá tmavá dlaždice).'
    ]
  },
  {
    version: '2.39',
    date: '29. 11. 2026',
    items: [
      'Narozeniny: když už jsi oslavenci popřál (naplánovaným přáním nebo zprávou), karta se zúží na proužek „🎂 Dnes má narozeniny … ✓ popřáno“.',
      'Kartu s narozeninami jde kdykoli odsunout prstem do strany (jako notifikaci) – ten den se už neukáže.',
      'Nadcházející narozeniny se v Akcích ukazují 3 dny dopředu (dřív týden).'
    ]
  },
  {
    version: '2.38',
    date: '29. 11. 2026',
    items: ['Otevření aplikace (i návrat do ní) smaže všechny její notifikace z lišty – nemusíš je otevírat jednu po druhé.']
  },
  {
    version: '2.37',
    date: '28. 11. 2026',
    items: ['Nabídka pod +: poslední položka se jmenuje „Můj profil a nastavení“ (odznaky, vzhled, notifikace, parta).']
  },
  {
    version: '2.36',
    date: '28. 11. 2026',
    items: [
      'Odznaky: klepnutím na odznak uvidíš, co se mu započítalo – akce (název, datum, místo) nebo check-iny (místo, datum a čas). Klepnutím na položku ji otevřeš.'
    ]
  },
  {
    version: '2.35',
    date: '28. 11. 2026',
    items: [
      'Odznaky: v Nastavení pod tvým jménem je řádek „🏅 Můj profil a odznaky“ s počtem získaných – otevře profil s rozbalenými odznaky.',
      'V profilu je pod jménem jeden řádek se získanými odznaky (např. 🔗🎅🦉 · 3 z 14), celá mřížka se rozbalí klepnutím.'
    ]
  },
  {
    version: '2.33',
    date: '28. 11. 2026',
    items: [
      'Odznaky: v profilu 14 odznaků (Parťák, Věrný, Mikulášský veterán, Strážce ohně, Vodník, Boudař, Noční pták, Šnečí tempo…), nezískané šedě s postupem. Nový odznak po otevření aplikace vyskočí s konfetami.',
      'Kronika akce: u proběhlé akce nahoře shrnutí – ročník, kdo tam byl, kolik se během akce napsalo v chatu party, nejlepší hlášky (nejvíc reakcí) a odkaz na fotky.',
      'KoKrŠNeK roku: od 20. 12. do konce ledna karta nahoře v Akcích – karty k listování: počet akcí, nejvěrnější, kde jsme byli, nejoblíbenější akce, povídání. 20. 12. v 10:00 přijde upozornění.',
      'Zkušební notifikace: přibylo KoKrŠNeK roku (push i v aplikaci) a Nový odznak.'
    ]
  },
  {
    version: '2.32',
    date: '28. 11. 2026',
    items: [
      'Připomínka den předem: v 18:00 přijde „🔔 Zítra: akce“ s tím, kolik lidí jde a co ještě chybí přinést – kdo se nevyjádřil, dostane i „Dáš vědět, jestli jdeš?“. Kdo dal Nedojdu, nedostane nic.',
      'Narozeniny: nahoře v Akcích karta „🎂 Dnes má narozeniny …“ s tlačítkem Popřát (otevře soukromý chat s předvyplněným přáním) a narozeniny v příštím týdnu; v kalendáři 🎂 u dne.',
      'Bez signálu: pruh nahoře ukáže, co čeká na odeslání (check-in, zprávy), check-in se bez signálu neseká a odešle se sám; po připojení „Signál je zpět – odesláno“.',
      'Mapa přes celou obrazovku: u známých míst (Bouda, Hastrman, Funibrouk, Sjíždění) štítek – po klepnutí kdo je tam teď, kdo byl naposledy a letošní počet check-inů.',
      'Zkušební notifikace: přibyla „Zítra je akce“.'
    ]
  },
  {
    version: '2.31',
    date: '28. 11. 2026',
    items: [
      'Nastavení (správce): nová sekce Zkušební notifikace – po otevření dlaždice na všechny notifikace (chat, check-iny, akce, hry, narozeniny, žádosti…) i upozornění v aplikaci (nabídka check-inu, Právě venku, sníh, déšť, odznaky, narozeniny, svátek, úvodní animace). Zpoždění 5 / 15 / 30 s, ať stihneš odejít z aplikace.'
    ]
  },
  {
    version: '2.30',
    date: '28. 11. 2026',
    items: [
      'Chat: kroužky po odtažení konverzace už nevysílají vlny – místo toho se jeden po druhém zleva doprava zmenší a nafouknou.'
    ]
  },
  {
    version: '2.29',
    date: '28. 11. 2026',
    items: [
      'Pulzování: kroužky po odtažení konverzace v Chatu (ztlumit, připnout, smazat) a tlačítko + ve všech vzhledech teď vysílají vlny jako nabídka check-inu – v barvě vzhledu. V Komiksu výbuch „dýchá“.'
    ]
  },
  {
    version: '2.28',
    date: '28. 11. 2026',
    items: [
      'Nastavení (správce): „Vyzkoušet Právě venku“ teď ukáže za 10 s ukázku s náhodnými smyšlenými check-iny (1–3 lidi). Stihneš odejít z aplikace – karta se ukáže po návratu. Nic se nezapisuje.'
    ]
  },
  {
    version: '2.27',
    date: '28. 11. 2026',
    items: [
      'Při otevření aplikace se ukážou čerstvé check-iny ostatních (platné, nejvýš 2 hodiny staré), i když nemáš zapnutý zvoneček. Jeden jako karta „Pif je na Boudě“, víc jako souhrn „Právě venku“ – s tlačítkem Přijdu, otevřením check-inu a mapou. Každý se ukáže jen jednou a započítá se jako viděný.',
      'Nastavení (správce): tlačítko „Vyzkoušet Právě venku“ – ukázka z posledních 7 dní.'
    ]
  },
  {
    version: '2.26',
    date: '28. 11. 2026',
    items: [
      'Všechno „jsi na místě“ se teď počítá do 500 m (předvyplnění místa, nabídka check-inu, Jsi na akci?, konec check-inu po odchodu).',
      'Automatická účast: když uděláš check-in nebo otevřeš aplikaci, zrovna probíhá akce a jsi do 500 m od jejího místa, zapíše se ti účast. Ostatním kvůli tomu nepřijde upozornění a u každé akce se to stane jen jednou (pak už si to můžeš změnit).'
    ]
  },
  {
    version: '2.25',
    date: '28. 11. 2026',
    items: [
      'Historie akce: ročník se bere z čísla v názvu (32. výroční oheň → 32. ročník, Osada 33. výročí → 33. ročník), i když starší ročníky v aplikaci nejsou. Graf účasti se ukáže jen tam, kde je zapsaná účast.'
    ]
  },
  {
    version: '2.24',
    date: '28. 11. 2026',
    items: [
      'Historie akce: u opakovaných akcí (třeba Mikuláš u Hastrmana) je na kartě v Akcích malý graf účasti po letech a „9. ročník · loni 9 lidí“.',
      'V detailu akce je nová sekce Historie akce – časová osa minulých ročníků: rok, kdo tam byl, počet lidí a odkaz na fotky. Klepnutím otevřeš daný ročník, starší se rozbalí.'
    ]
  },
  {
    version: '2.23',
    date: '28. 11. 2026',
    items: [
      'Oprava: po check-inu z nabídky + se z otevřeného check-inu (šipkou i gestem) vracíš do Feedu, ne zpátky do formuláře nového check-inu.',
      'Nastavení (správce): tlačítko „Vyzkoušet nabídku check-inu“ – ukáže kartu i když už na místě check-in máš nebo jsi ji dnes odmítl; mimo známá místa napíše, jak daleko je nejbližší.'
    ]
  },
  {
    version: '2.22',
    date: '28. 11. 2026',
    items: [
      'U check-inu je vidět, kdo si ho už zobrazil (ikonka oka a obličeje) – ve Feedu i v detailu. Zobrazení se počítá, když je karta chvilku vidět nebo když check-in otevřeš.',
      'Když otevřeš aplikaci do 1 km od známého místa (Bouda, Funibrouk, Hastrman, Sjíždění, Vila Moravia) a nemáš tam aktuální check-in, vyjede dole karta „Jsi na Boudě?“ s pulzujícím špendlíkem. Check-in ji otevře rovnou s místem, „Teď ne“ ji u toho místa schová do zítřka.'
    ]
  },
  {
    version: '2.21',
    date: '28. 11. 2026',
    items: [
      'Check-in předvyplní místo jen u známých míst party (Bouda, Funibrouk, Hastrman, Sjíždění a Vila Moravia v Pasohlávkách), když jsi do 1 km od nich. Jinde zůstane pole prázdné a nabídnou se Tvoje místa a Místa v okolí.'
    ]
  },
  {
    version: '2.20',
    date: '28. 11. 2026',
    items: [
      'Check-in: dole ve formuláři je náhled mapy s polohou. Klepnutím se otevře mapa přes celou obrazovku – posuneš ji pod špendlík a potvrdíš „Použít tuto polohu“ (tlačítkem Moje poloha se vrátíš zpět). Bez zjištěné polohy jde místo umístit ručně.'
    ]
  },
  {
    version: '2.19',
    date: '28. 11. 2026',
    items: [
      'Check-in: po vyplnění místa zmizí Tvoje místa i Místa v okolí, aby byl formulář přehlednější. Křížkem na konci pole místo vymažeš a návrhy se vrátí.'
    ]
  },
  {
    version: '2.18',
    date: '28. 11. 2026',
    items: [
      'Řádek „Kdo uvidí“ je v check-inu hned pod polem s místem a objeví se, až je místo vyplněné (napsané nebo vybrané).'
    ]
  },
  {
    version: '2.17',
    date: '28. 11. 2026',
    items: [
      'Check-in jde omezit: ve formuláři je řádek „Kdo uvidí“ – Celá parta (vždy výchozí), Jen já, nebo Vybraní. Vybrané lidi si můžeš uložit jako skupinu (třeba „Vodáci“).',
      'Omezený check-in opravdu vidí jen vybraní (hlídá to databáze), jen jim chodí upozornění a jen oni můžou reagovat a komentovat. V přehledu ho poznáš podle ikonky zámku nebo „vidí N“.'
    ]
  },
  {
    version: '2.16',
    date: '28. 11. 2026',
    items: [
      'Hlavička Akcí: datum a svátek jsou vedle názvu KoKrŠNeK a pod ním heslo „tak život chode“.'
    ]
  },
  {
    version: '2.15',
    date: '28. 11. 2026',
    items: [
      'Ozubené kolečko zmizelo z hlavičky Akcí – Parta a nastavení je teď poslední položkou v nabídce pod tlačítkem +, ve všech vzhledech.',
      'Správce vidí počet čekajících žádostí o členství přímo na tlačítku + a u položky Parta a nastavení.'
    ]
  },
  {
    version: '2.14',
    date: '28. 11. 2026',
    items: [
      'V úvodní animaci je dole malým písmem číslo verze, která se právě otevírá.',
      'Náhodný obrázek akce (a s ním i náhledy alb) se kreslí ve stylu vybraného vzhledu: vlastní barvy pro den i noc a doplňky podle vzhledu, např. komiksový rastr s obrysy, linkovaný papír, turistická mapa s vrstevnicemi a značkou, neonová záře, měděné spoje na desce nebo sépiový western.'
    ]
  },
  {
    version: '2.13',
    date: '28. 11. 2026',
    items: [
      'Nabídka pod tlačítkem + má vlastní podobu ve všech vzhledech: Chata (dřevěná kolečka), Festival (vstupenky), Hlídka (odznaky), Táborák (žhavé uhlíky), Zápisník (lístek s páskou a obkreslené ikony), Neon (zářící sklo), Komiks (obrysy a výbuch), Vodáci (kapky a záchranný kruh), Western (pergamen a dřevěné odznaky).'
    ]
  },
  {
    version: '2.12',
    date: '28. 11. 2026',
    items: [
      'Nabídka pod tlačítkem + teď sleduje vzhled: ve Značení je to tabule s turistickými značkami (červená, modrá, koncová a zelená), v Hardwaru čipy s pozlacenými nožičkami a barevně svítícími ikonami.'
    ]
  },
  {
    version: '2.11',
    date: '27. 11. 2026',
    items: [
      'Nový vzhled Hardware: zelená deska plošných spojů s měděnými spoji, další akce jako čip (datum na červené sedmisegmentovce, postup jako řada LED), akce v seznamu jako rezistory, tlačítka jako mikrospínače, lišta s pozlacenými konektory, strojové písmo.'
    ]
  },
  {
    version: '2.10',
    date: '27. 11. 2026',
    items: [
      'Vzhled Značení přepracovaný podle turistického značení KČT: hlavička jako tabulka místního názvu (276 m n. m.), další akce jako velká směrovka s pásovou značkou v hrotu a značenou trasou, seznam akcí jako rozcestník (směrovky na sloupku střídavě doprava/doleva v barvách červená–modrá–zelená–žlutá), dolní lišta s pásovými značkami, úzké písmo jako na směrovkách.'
    ]
  },
  {
    version: '2.09',
    date: '26. 11. 2026',
    items: [
      'Oprava: náhled mapy z karty prosvítal přes mapu otevřenou přes celou obrazovku.'
    ]
  },
  {
    version: '2.08',
    date: '26. 11. 2026',
    items: [
      'Kde jsi? → Mapa: mapa v kartě je jen náhled, přes který jde swipovat mezi Feed/Mapa/Místa. Klepnutím se otevře přes celou obrazovku (posouvání, přiblížení, klepnutí na člověka → check-in); zavřeš křížkem nebo gestem zpět.'
    ]
  },
  {
    version: '2.07',
    date: '26. 11. 2026',
    items: [
      'Kde jsi?: swipem doleva/doprava přepínáš Feed ↔ Mapa ↔ Místa (obsah se při tahu posouvá za prstem, přechod jede správným směrem).'
    ]
  },
  {
    version: '2.06',
    date: '26. 11. 2026',
    items: [
      'Oprava sněhu/deště: když jednou nevyšlo zjištění polohy (vypršel čas, nebo zákaz ze staré aplikace), efekt se už nikdy nezapnul. Teď se „zakázáno“ ukládá jen při skutečném zákazu polohy.',
      'Nastavení party (správce): co hlásí počasí pro sníh/déšť a tlačítko „Vyzkoušet sníh“.'
    ]
  },
  {
    version: '2.05',
    date: '26. 11. 2026',
    items: [
      'Texty podle rodu: u Dáši a Ivy „Byla jsem tu“, „odešla“, v profilu „Založila / Přidala / Hlasovala / Zrušila“, v chatu „Hipnula jsi“.'
    ]
  },
  {
    version: '2.04',
    date: '26. 11. 2026',
    items: [
      'Sníh a déšť přes aplikaci: počasí se kontroluje každých 15 minut a při návratu do aplikace (dřív jen při spuštění), z přesnějších 15minutových dat a sněžení se pozná i podle množství sněhu.'
    ]
  },
  {
    version: '2.03',
    date: '26. 11. 2026',
    items: [
      'Tlačítko pro návrat nahoru po odscrollování i na Akcích, Kde jsi? a v seznamu Chatu.'
    ]
  },
  {
    version: '2.02',
    date: '26. 11. 2026',
    items: [
      'Fotky a Fotky z chatů: po odscrollování se objeví kulaté tlačítko pro návrat nahoru.',
      'Chat: klepnutím na citovanou zprávu v odpovědi se přesuneš na původní zprávu a ta se „nafoukne“.'
    ]
  },
  {
    version: '2.01',
    date: '26. 11. 2026',
    items: [
      'Fotky z chatů: roky a měsíce na posuvníku jsou v bublinách, aby byly vidět i přes fotky.'
    ]
  },
  {
    version: '2.00',
    date: '26. 11. 2026',
    items: [
      'Fotky z chatů: plynulejší posouvání posuvníkem – stránka se posouvá jednou za snímek, fotky mimo obrazovku se nevykreslují a načítají se na pozadí.'
    ]
  },
  {
    version: '1.99',
    date: '25. 11. 2026',
    items: [
      'Fotky z chatů: posuvník na pravém okraji jako ve Fotkách v iPhonu – roky a měsíce, tažením prstu přeskočíš a v bublině vidíš měsíc i počet fotek. Klepnutí na nadpis měsíce posuvník ukáže.'
    ]
  },
  {
    version: '1.98',
    date: '25. 11. 2026',
    items: [
      'Chat: po přechodu na konkrétní zprávu (z hledání, fotek nebo profilu) se zpráva místo rámečku „nafoukne“ – zvětší se až na dvojnásobek (nikdy nevyleze z displeje) a během 2 s se pružně vrátí.'
    ]
  },
  {
    version: '1.97',
    date: '25. 11. 2026',
    items: [
      'Chat: hledání prohledává všechny zprávy ve všech chatech; klepnutím na výsledek se otevře chat přímo na té zprávě.',
      'Vpravo v poli hledání je tlačítko fotek – všechny fotky ze všech chatů od nejnovější, po měsících. Klepnutím zvětšíš, tahem do strany listuješ, „Otevřít v chatu“ skočí na zprávu.'
    ]
  },
  {
    version: '1.96',
    date: '25. 11. 2026',
    items: [
      'Kalendář: vícedenní akce jsou spojené do jednoho bloku přes celý týden (na konci týdne pokračují do dalšího řádku).',
      'Hledání potažením dolů i na Kde jsi? (místo nebo akce), v Chatu (jméno nebo zpráva) a ve Fotkách (album, místo, rok) – stejně jako na Akcích.'
    ]
  },
  {
    version: '1.95',
    date: '25. 11. 2026',
    items: [
      'Zkušební notifikace pro správce na minutu rozsvítí i odznaky v dolní liště (jen v jeho telefonu, naoko).'
    ]
  },
  {
    version: '1.94',
    date: '25. 11. 2026',
    items: [
      'Oprava: při swipu mezi otevřenými akcemi přes novou kartu znovu přejela ta samá (přechod obrazovek se spustil navíc).'
    ]
  },
  {
    version: '1.93',
    date: '25. 11. 2026',
    items: [
      'Detail akce: počasí už nevede na meteoblue.'
    ]
  },
  {
    version: '1.92',
    date: '25. 11. 2026',
    items: [
      'Detail akce: počasí je v poloviční kartě ve stejných barvách jako ostatní karty.',
      'Klepnutím na počasí se otevře podrobná předpověď pro místo akce (meteoblue).'
    ]
  },
  {
    version: '1.91',
    date: '25. 11. 2026',
    items: [
      'Nastavení party: správce si může poslat zkušební notifikace (chat, check-in, nová akce) – přijdou jen jemu, hned nebo za 15 s.'
    ]
  },
  {
    version: '1.90',
    date: '25. 11. 2026',
    items: [
      'Odznaky v dolní liště: u Chatu počet nepřečtených zpráv (ztlumené chaty se nepočítají), u Kde jsi? tečka za nový check-in, u Akcí tečka za novou akci nebo změnu akce, kam jdeš.',
      'Číslo na ikoně na ploše: součet nepřečtených. Při notifikaci se zvýší, po otevření se srovná.'
    ]
  },
  {
    version: '1.89',
    date: '25. 11. 2026',
    items: [
      'Úvodní animace: u ohně přibyl šnek, který hraje na basu.'
    ]
  },
  {
    version: '1.88',
    date: '25. 11. 2026',
    items: [
      'Oprava: gesto zpět od okraje obrazovky na iPhonu vracelo o dvě obrazovky (z detailu check-inu až na Akce).',
      'Po návratu z detailu check-inu (šipkou i gestem) najede Feed na ten check-in.'
    ]
  },
  {
    version: '1.87',
    date: '25. 11. 2026',
    items: [
      'Kde jsi?: klepnutím na check-in se otevře jeho detail – velký název místa, poznámka, fotka (klepnutím zvětšíš), mapa, kdo přijde nebo je poblíž, reakce a komentáře s polem dole.',
      'Na mapě v detailu je vpravo dole šipka, která spustí navigaci na místo.',
      'Odkazy z oznámení a z profilu teď otevírají rovnou detail check-inu.'
    ]
  },
  {
    version: '1.86',
    date: '25. 11. 2026',
    items: [
      'Kde jsi?: u check-inu z akce, který už není aktuální, je místo „Jsem na místě“ napsáno „Byl jsem tu“.'
    ]
  },
  {
    version: '1.85',
    date: '25. 11. 2026',
    items: [
      'Akce: hledání už nemá křížek – zavřeš ho posunutím karty nahoru (funguje i s otevřenou klávesnicí a po napsání textu).',
      'Prázdné hledání se zavře i zavřením klávesnice.'
    ]
  },
  {
    version: '1.84',
    date: '25. 11. 2026',
    items: [
      'Akce: nahoře kratší datum se svátkem – „st 25. listopadu – Kateřina“.'
    ]
  },
  {
    version: '1.83',
    date: '25. 11. 2026',
    items: [
      'Úvodní animace: kolem chaty rostou listnaté stromy.'
    ]
  },
  {
    version: '1.82',
    date: '25. 11. 2026',
    items: [
      'Kde jsi?: u check-inu jde vybrat, jak ses na místo dostal – pěšky, kolo, auto, motorka, MHD nebo šnečím tempem. Nic není předvybrané.',
      'Ikona dopravy se ukáže u avataru ve Feedu i v pruhu „Teď“, text u času check-inu. Jde změnit i v úpravě check-inu.',
      'Nový filtr Doprava – vybereš jeden nebo víc způsobů.'
    ]
  },
  {
    version: '1.81',
    date: '25. 11. 2026',
    items: [
      'Kde jsi?: nahoře pruh „Teď“ – kdo má právě aktuální check-in (oranžový kroužek = je na akci). Klepnutím sjedeš na jeho check-in.',
      'Ve Feedu i na mapě jsou i „Jsem na místě“ u akcí, s oranžovým štítkem akce (klepnutím do detailu).',
      'Nový check-in pozná dnešní akci do 1 km a nabídne „Jsi na akci?“ – jedním klepnutím check-in, „Jsem na místě“ i „Jdu“.',
      'Filtry: hledání místa nebo akce, Teď, Dnes, Týden, Na akcích, S fotkou, Já a výběr lidí. Platí pro Feed i Mapu.'
    ]
  },
  {
    version: '1.80',
    date: '25. 11. 2026',
    items: [
      'Kde jsi?: zvoneček nahoře zapíná upozornění na nové check-iny a reakce na ty tvoje (stejné nastavení jako ve staré aplikaci).',
      'Klepnutí na notifikaci o check-inu otevře přímo ten check-in.',
      'Feed ukazuje všechny check-iny (starší se načítají při posunu dolů), mapa jen check-iny za posledních 7 dní.',
      'Aktuální check-in má štítek „právě tady“. Skončí, když autor udělá nový check-in nebo otevře aplikaci dál než 1 km od místa (nejpozději po 24 h). „Přijdu taky“ a „Jsem poblíž“ jdou jen u aktuálního check-inu.',
      'Vlastní check-in jde upravit (místo, poznámka, fotka).'
    ]
  },
  {
    version: '1.79',
    date: '25. 11. 2026',
    items: [
      'Chat: po odtažení řádku doleva se jako ve Zprávách na iPhonu postupně objevují kulatá tlačítka (smazat, připnout, ztlumit), která rostou s tím, jak táhneš.'
    ]
  },
  {
    version: '1.78',
    date: '25. 11. 2026',
    items: [
      'Správce může upravit každou akci (název, místo, datum, čas, popis, album) – i převzatou z Google Kalendáře. Takovou akci pak import z kalendáře už nepřepíše.',
      'Oprava: akce „0:00 – 0:00 dalšího dne“ přepnutá na celý den se už neuloží jako dvoudenní.'
    ]
  },
  {
    version: '1.77',
    date: '25. 11. 2026',
    items: [
      'Akce: když otevřeš detail akce z velké karty posunuté na jinou akci a vrátíš se zpět, karta zůstane na té akci (na nejbližší ji vrátí „nejbližší“ nebo klepnutí na Akce dole).'
    ]
  },
  {
    version: '1.76',
    date: '25. 11. 2026',
    items: [
      'Úvodní animace: chata podle skutečné boudy – podsada se saloonem, zábradlí, cedule, štít s lebkou a nápisem KOKRŠNEK V.T.S., okenice a dřevo.'
    ]
  },
  {
    version: '1.75',
    date: '25. 11. 2026',
    items: [
      'Fotky podle akcí: akce může mít vlastní skupinu – „Osada 33. výročí“ je mezi výročními ohni.',
      'Import z Google Kalendáře nepřepíše akce, které se upravily přímo v aplikaci.'
    ]
  },
  {
    version: '1.74',
    date: '25. 11. 2026',
    items: [
      'iPhone (iOS 26): nový pokus o odstranění bílého pruhu pod spodní lištou – když Safari stránku zkrátí, aplikace ji posune o pixel dolů, stejně jako když ji lehce potáhneš prstem.'
    ]
  },
  {
    version: '1.73',
    date: '25. 11. 2026',
    items: [
      'iPhone (iOS 26): obejití chyby Safari, kdy po zavření klávesnice zůstal pod spodní lištou bílý pruh (v kalendáři, v úvodní animaci i jinde).'
    ]
  },
  {
    version: '1.72',
    date: '25. 11. 2026',
    items: [
      'Parta → Vzhled: místo dlouhé mřížky jen jeden řádek s náhledem. Po klepnutí vyjede zespodu výběr všech 11 vzhledů, vybraný se použije hned.'
    ]
  },
  {
    version: '1.71',
    date: '25. 11. 2026',
    items: [
      'Oprava: po otevření kalendáře tlačítkem už nezůstává dole bílý pruh pod spodní lištou.'
    ]
  },
  {
    version: '1.70',
    date: '25. 11. 2026',
    items: [
      'Plynulé přechody mezi obrazovkami: karty dole se prolnou s malým posunem, kalendář se rozbalí z ikony a zpět se do ní složí, nastavení, detail akce, profil a další obrazovky přijedou zprava.',
      'Swipe od levého okraje obrazovky = zpět.',
      'Když má telefon zapnuté omezení pohybu, přechody se nepouštějí.'
    ]
  },
  {
    version: '1.69',
    date: '25. 11. 2026',
    items: [
      'Úvodní animace: vlevo nahoře je po celou dobu logo party.'
    ]
  },
  {
    version: '1.68',
    date: '25. 11. 2026',
    items: [
      'Kalendář: akce „vypadnou“ do seznamu už po jedné sekundě.'
    ]
  },
  {
    version: '1.67',
    date: '25. 11. 2026',
    items: [
      'Kalendář: dny s akcí jsou vybarvené a větší, u více akcí v jednom dni je místo tečky číslo.',
      'Pod kalendářem jsou všechny akce měsíce – po dvou sekundách „vypadnou“ ze svých dnů dolů do seznamu. Klepnutím na den se seznam zúží jen na ten den, tlačítkem „Celý měsíc“ zpět.'
    ]
  },
  {
    version: '1.66',
    date: '25. 11. 2026',
    items: [
      'Akce: klepnutí na „dřívější“ a „pozdější“ otočí velkou kartu stejně jako swipe – stará karta odjede po oblouku a nová přijede z boku.'
    ]
  },
  {
    version: '1.65',
    date: '25. 11. 2026',
    items: [
      'Profil: klepnutím na položku časové osy se přesuneš přímo na místo – ke komentáři, do docházky, k lajkům, k věcem, ke zprávě v chatu party, ke check-inu, do ankety nebo do hry. Místo se krátce zvýrazní.'
    ]
  },
  {
    version: '1.64',
    date: '25. 11. 2026',
    items: [
      'Profil člena: klepni na jméno nebo avatar (u akce, v komentářích, v Kde jsi?, v chatu party, v Partě) a uvidíš všechno, co v aplikaci dělal – od nejnovějšího po úplně první stopu.',
      'Na časové ose je docházka i „Nejde“, lajky, komentáře, check-iny, věci k přinesení, zprávy a fotky z chatu party, ankety, fotoalba a hry. Filtry Akce, Kde jsi?, Komentáře, Chat party, Fotky a Hry.',
      'Zrušené účasti se od této verze zapisují do historie.'
    ]
  },
  {
    version: '1.63',
    date: '25. 11. 2026',
    items: [
      'Pecák s čárkou všude v aplikaci i v notifikacích.',
      'Hledání v Akcích: potažením dolů se otevře, potažením zpět nahoru se zavře a karta zůstane na akci, kterou jsi měl(a) otevřenou.'
    ]
  },
  {
    version: '1.62',
    date: '25. 11. 2026',
    items: [
      'V nabídkách jmen (Kdo jsi?, schvalování členů, výzvy, zprávy, docházka) je Pecák s čárkou.',
      'Zuzi už se v nabídce jmen nezobrazuje.'
    ]
  },
  {
    version: '1.61',
    date: '24. 11. 2026',
    items: [
      'Nová hra Sudoku (Chat → Hry): závod s kamarádem na stejném zadání, hra o samotě a Sudoku dne pro celou partu se žebříčkem časů.',
      'Tři obtížnosti, poznámky, krok zpět a jedna nápověda na hru. Chyby se ukážou až po vyplnění celé mřížky, každá přidá k času 30 s.'
    ]
  },
  {
    version: '1.60',
    date: '24. 11. 2026',
    items: [
      'Vzhled Vodáci: tečky u akcí posunuté o další pixel, teď už opravdu na středu svislé linie.'
    ]
  },
  {
    version: '1.59',
    date: '24. 11. 2026',
    items: [
      'Vzhled Vodáci: tečky u akcí jsou přesně uprostřed svislé linie.'
    ]
  },
  {
    version: '1.58',
    date: '24. 11. 2026',
    items: [
      'Světlý režim pro Původní vzhled: Parta → Vzhled → Tmavý / Světlý / Podle telefonu. Volba se pamatuje i po zavření aplikace.'
    ]
  },
  {
    version: '1.57',
    date: '24. 11. 2026',
    items: [
      'Opraveno: vybraný vzhled (např. Táborák, Komiks, Vodáci, Western) zůstane i po zavření a aktualizaci aplikace.'
    ]
  },
  {
    version: '1.56',
    date: '24. 11. 2026',
    items: [
      'Připraveno přepnutí naostro: od 1. 12. 2026 se aplikace sama přepne — konec zkušebního provozu, správce upravuje všechny akce, import z Google Kalendáře zmizí.',
      'Formulář na obědy běží i v nové aplikaci (kokrsnek.cz/obed).'
    ]
  },
  {
    version: '1.55',
    date: '23. 11. 2026',
    items: [
      'Detail akce: Příspěvek a Náklady mají nové ikony (peněženka, účtenka), text jen „Náklady“.',
      'Opraveno bílé tlačítko „Upravit“ u účastníků a další odkazová tlačítka (např. „+ Nová anketa“).'
    ]
  },
  {
    version: '1.54',
    date: '23. 11. 2026',
    items: [
      'Nabídka „Zapnout upozornění?“ se ukáže až po úvodní animaci, na obrazovce Akce.'
    ]
  },
  {
    version: '1.53',
    date: '23. 11. 2026',
    items: [
      'Parta (správce): u žádosti o přijetí je vidět, jestli si člověk vybral jméno ze staré aplikace, nebo nové, a jestli jméno už nemá někdo jiný. Jméno jde před přijetím změnit.'
    ]
  },
  {
    version: '1.52',
    date: '23. 11. 2026',
    items: [
      'Chat: klepnutím na fotku se otevře přes celou obrazovku, posunem do stran listuješ všemi fotkami konverzace, stažením dolů zavřeš.',
      'Chat: víc fotek vybraných najednou se ukáže jako mřížka (4 a víc s „+N“).',
      'Fotky: čip „Podle akce“ je hned vedle „Vše“.'
    ]
  },
  {
    version: '1.51',
    date: '23. 11. 2026',
    items: [
      'Akce: lupa zmizela — hledání otevřeš potažením hlavní karty dolů (na počítači kolečkem myši nahoru nebo klávesou /). Zavře se křížkem nebo klepnutím na Akce dole.'
    ]
  },
  {
    version: '1.50',
    date: '23. 11. 2026',
    items: [
      'Nová záložka Fotky: fotoalba z akcí jako galerie, filtr podle roku a „Podle akce“ (stejná akce napříč roky). Nová alba mají značku NOVÉ a počet na záložce.',
      'Parta se otevírá ozubeným kolem vpravo nahoře v Akcích (tam je i odznak čekajících žádostí). Zvoneček z Akcí zmizel — notifikace se zapínají v Partě.',
      'Po instalaci na plochu se aplikace sama nabídne zapnout upozornění (stačí jedno klepnutí).'
    ]
  },
  {
    version: '1.49',
    date: '23. 11. 2026',
    items: [
      'Android: v horní liště u upozornění je místo bílého čtverečku bílý šnek.'
    ]
  },
  {
    version: '1.48',
    date: '23. 11. 2026',
    items: [
      'Hry: když máš hru otevřenou, upozornění „Jsi na tahu“ nechodí.',
      'Upozornění už nechodí dvakrát — kdo má novou aplikaci, dostává je jen do ní.'
    ]
  },
  {
    version: '1.47',
    date: '23. 11. 2026',
    items: [
      'Správce dostane upozornění na telefon, když někdo pošle žádost o přijetí do party.',
      'Na záložce Parta svítí odznak s počtem čekajících žádostí.'
    ]
  },
  {
    version: '1.46',
    date: '23. 11. 2026',
    items: [
      'Nové ikony v chatu (tučné obrysové): ztlumit, připnout, smazat, fotka, hlasovka a hra místo systémových emoji — i v menu zprávy (Připnout nahoru) a u připnuté zprávy.'
    ]
  },
  {
    version: '1.45',
    date: '23. 11. 2026',
    items: [
      'Chat: odsunutím konverzace doleva se odkryjí tlačítka Ztlumit, Připnout a Smazat (jako ve WhatsAppu). Připnuté chaty jsou nahoře.',
      'Ve vlákně zmizela lupa a zvoneček — hledací pole se ukáže samo nahoře, když odscroluješ od poslední zprávy.',
      'Šipka dole vrátí na poslední zprávu. Šťouchnutí je zatím skryté.'
    ]
  },
  {
    version: '1.44',
    date: '23. 11. 2026',
    items: [
      'Hry v chatu: piškvorky (15×15, pět v řadě), lodě (10×10, 5 lodí) a pexeso s emoji party.',
      'V soukromé konverzaci tlačítko 🎮 — výzva přijde jako karta ve zprávách a druhý dostane upozornění, když je na tahu.',
      'Přehled her: rozehrané hry, nová hra s kamarádem nebo proti počítači a statistiky výher.'
    ]
  },
  {
    version: '1.43',
    date: '22. 11. 2026',
    items: [
      'Narozeniny a svátky členů party: jednou denně po otevření dialog s konfetami — oslavenec dostane přání, ostatní připomínku „Nezapomeň popřát…“.',
      'Kde jsi? → nová záložka Místa: kde se parta nejčastěji schází, kdo tam byl kolikrát, kdy naposledy a jak daleko to je.',
      'Ukazatel offline: když není signál, nahoře se ukáže „Jsi offline — ukazuju uložená data“.',
      'Verze pro počítač: na široké obrazovce je lišta vlevo, akce ve dvou až třech sloupcích a detail uprostřed.'
    ]
  },
  {
    version: '1.42',
    date: '22. 11. 2026',
    items: [
      'U proběhlé akce tlačítko „💰 Příspěvek“ s QR platbou a číslem účtu ke zkopírování.',
      '„🧾 Náklady“ — účtenka s položkami, příspěvky a výsledkem (v plusu / v mínusu) a roční přehled. Zadává a upravuje správce, stejná data jako stará aplikace.'
    ]
  },
  {
    version: '1.41',
    date: '22. 11. 2026',
    items: [
      'Chat: hlasovky (🎤 vedle pole pro psaní), úprava vlastní zprávy, připnutí zprávy nahoru, ztlumení vlákna (zvoneček), hledání ve zprávách (lupa).',
      'U poslední vlastní zprávy je vidět „Přečteno 14:05“ (ve skupině „Viděli: …“) a nahoře „píše…“, když druhý zrovna píše.',
      'Ankety: v seznamu chatu sekce Ankety s „+ Nová anketa“, hlasování s výsledky a jmény, autor může anketu uzavřít.',
      'Hipnutí 👊 v soukromé konverzaci — druhý dostane notifikaci.',
      'Vše ve stejném formátu jako stará aplikace, takže to vidí obě.'
    ]
  },
  {
    version: '1.40',
    date: '22. 11. 2026',
    items: [
      'Správce zakládá akce naostro: uvidí je celá parta v nové aplikaci a přijde notifikace „📅 Nová akce“ (testovací akci jde pořád založit zaškrtnutím „Jen testovací“).',
      'Akce založené v aplikaci jde upravovat a mazat (správce). Akce z Google Kalendáře se dál opravují v kalendáři.'
    ]
  },
  {
    version: '1.39',
    date: '22. 11. 2026',
    items: [
      'Push notifikace: zapínají se zvonečkem na Akcích nebo v Parta → Notifikace. Chodí na stejné věci jako ve staré aplikaci (lajky, Jdu, komentáře, chat, check-iny…).',
      'Klepnutí na notifikaci otevře rovnou danou akci nebo konverzaci.',
      'Na iPhonu fungují jen u aplikace přidané na plochu.'
    ]
  },
  {
    version: '1.38',
    date: '22. 11. 2026',
    items: [
      'Docházka Jdu / Nejdu funguje naostro i u akcí z kalendáře — zapisuje se stejně jako ve staré aplikaci (parta dostane notifikaci).',
      'Co přinést: přidávání věcí, „Vezmu“ a mazání vlastních položek u všech akcí.',
      'V den akce je v detailu tlačítko „Jsem na místě“ (s ověřením polohou do 250 m) a seznam, kdo už je na místě.',
      'Správce může u proběhlé akce dodatečně upravit „Zúčastnili se“ (bez notifikace partě).'
    ]
  },
  {
    version: '1.37',
    date: '22. 11. 2026',
    items: [
      'Komentáře jdou psát u všech akcí, i u proběhlých a převzatých z kalendáře. Ukládají se stejně jako ve staré aplikaci (parta dostane notifikaci) a svůj komentář jde smazat.'
    ]
  },
  {
    version: '1.36',
    date: '22. 11. 2026',
    items: [
      'Úvodní animace trvá 6 s: po otištění razítka se kolem něj zvedne prach a celá scéna se pořádně otřese, závěr zůstane o sekundu déle.'
    ]
  },
  {
    version: '1.35',
    date: '22. 11. 2026',
    items: [
      'Úvodní animace trvá 5 s: záběr u ohně zůstane o sekundu déle a ve 3. sekundě se šikmo otiskne razítko KoKrŠNeK.',
      'Animace se teď ukáže při každém otevření aplikace (i se zapnutým „Omezit pohyb“). Klepnutím jde přeskočit.'
    ]
  },
  {
    version: '1.34',
    date: '22. 11. 2026',
    items: [
      'Vodáci: tlačítka „Pádluju“ a „Gauč doma“.',
      'Vodáci: záchranný kruh v liště se už neusekává o vlnu.',
      'Počasí pod nulou se píše „−2 až −1 °C“ místo „-2--1 °C“.'
    ]
  },
  {
    version: '1.33',
    date: '22. 11. 2026',
    items: [
      'Tři další vzhledy (Parta → Vzhled):',
      'Komiks — rastrové tečky, černé obrysy a stíny, datum ve výbuchu, akce jako okna komiksu, „+“ jako žlutý výbuch.',
      'Vodáci — řeka a vlny, kanoe pluje k nejbližší akci, tlačítka „Nasedám“ a „Zůstávám na břehu“, seznam jako zastávky po proudu, „+“ jako záchranný kruh.',
      'Western — pergamen, nejbližší akce jako plakát HLEDÁ SE, seznam jako dřevěné cedule, lišta z prken a „+“ jako šerifská hvězda.'
    ]
  },
  {
    version: '1.32',
    date: '22. 11. 2026',
    items: [
      'Čtyři nové vzhledy (Parta → Vzhled):',
      'Táborák — žhavé uhlíky, nejbližší akce jako oranžový plakát s obřím datem, seznam jako časová osa, plovoucí lišta s „+“ jako uhlík.',
      'Zápisník — linkovaný papír, akce na lepicím papírku, ručně psané nadpisy, záložky diáře na pravém okraji a „+“ jako razítko.',
      'Značení — turistické značky, akce jako žlutá směrovka, barevné pásové značky v seznamu, tmavá hranatá lišta.',
      'Neon — noc se skleněnými kartami a září, přepínač záložek nahoře a plovoucí „+“ vpravo dole.'
    ]
  },
  {
    version: '1.31',
    date: '22. 11. 2026',
    items: [
      'Úvodní animace (4 s) při prvním spuštění: šnek s batohem jde při západu slunce po stezce k chatě, oheň vzplane a šnek v klobouku hraje na kytaru. Klepnutím jde přeskočit.',
      'Animaci jde kdykoli přehrát znovu v Partě (tlačítko pod Odhlásit se).'
    ]
  },
  {
    version: '1.30',
    date: '22. 11. 2026',
    items: [
      'Vlastní emoji party (Pivo, Gril, Táborák, Hastrman, šnek KoKrŠNeK…) v záložce „Naše“, běžné emoji v záložce „Běžné“.',
      'Emoji jdou použít v reakcích v chatu, u check-inů a nově i u komentářů akcí (dlouhé podržení komentáře).',
      'Profilová fotka: v Partě klepni na své kolečko a vyber fotku. Ukáže se všude místo písmena (chat, komentáře, docházka, check-iny).'
    ]
  },
  {
    version: '1.29',
    date: '22. 11. 2026',
    items: [
      'Počasí: na kartě nejbližší akce teplota a šance na srážky, v detailu nadcházející akce karta po hodinách (předpověď asi 2 týdny dopředu).',
      'U proběhlé akce řádek „Počasí bylo…“ se skutečnou teplotou a srážkami.',
      'Lajky jako ve staré aplikaci: srdíčko na kartě akce, počet v seznamu a v detailu kdo dal lajk. Sčítají se se starou aplikací a parta dostane notifikaci.',
      'Déšť nebo sníh přes aplikaci podle počasí tam, kde právě jsi.'
    ]
  },
  {
    version: '1.28',
    date: '22. 11. 2026',
    items: [
      'Menu „+“: nová položka „Zpráva v chatu“ — vybereš celou partu nebo jednoho člověka a rovnou se otevře konverzace.',
      '„Přidat akci“ a „Přidat fotoalbum“ se v menu „+“ ukazují jen správci.'
    ]
  },
  {
    version: '1.27',
    date: '22. 11. 2026',
    items: [
      'Kde jsi?: místo ikonky polohy má každý check-in malý výřez mapy (OpenStreetMap) se špendlíkem. Klepnutím se místo otevře v Google Mapách.'
    ]
  },
  {
    version: '1.26',
    date: '22. 11. 2026',
    items: [
      'Dlouhý dotyk už nikde neoznačuje text a neotevírá systémovou nabídku „Zkopírovat / Vyhledat“ — jen nabídku aplikace (reakce, odpovědět, kopírovat, smazat).',
      'V polích pro psaní jde text označovat a vkládat jako dřív.'
    ]
  },
  {
    version: '1.25',
    date: '22. 11. 2026',
    items: [
      'Chat na iPhonu: oprava třesení při posouvání konverzace (oprava výšky se přepínala dokola). Roztažení na celý displej teď funguje stejně jako ve Službách.'
    ]
  },
  {
    version: '1.24',
    date: '22. 11. 2026',
    items: [
      'Chat na iPhonu: dolní okraj se už neusekne, po dobu chatu se na celý displej roztáhne i samotná stránka.'
    ]
  },
  {
    version: '1.23',
    date: '22. 11. 2026',
    items: [
      'Chat na iPhonu (aplikace na ploše): pole pro psaní je u fyzické dolní hrany displeje. iOS dával stránce menší výšku než displej, chat se teď natáhne až dolů (stejná oprava jako ve Službách).'
    ]
  },
  {
    version: '1.22',
    date: '22. 11. 2026',
    items: [
      'Chat: pole pro psaní sedí úplně u dolní hrany displeje, pod ním už není tmavý pruh.'
    ]
  },
  {
    version: '1.21',
    date: '22. 11. 2026',
    items: [
      'Chat: zmizel prázdný pruh pod polem pro zprávu, obrazovka sedí přesně na displej (i u aplikace na ploše iPhonu).',
      'Při psaní se konverzace přizpůsobí klávesnici, pole zprávy zůstává hned nad ní.'
    ]
  },
  {
    version: '1.20',
    date: '22. 11. 2026',
    items: [
      'Soukromá konverzace: nahoře místo „soukromá zpráva“ je „online“ se zelenou tečkou, nebo kdy byl naposledy aktivní (dnes v 14:05, včera v…, datum).',
      'Seznam vláken: zelená tečka u avataru toho, kdo je právě online.',
      'Nová aplikace hlásí tvůj online stav stejně jako stará (kdo byl aktivní v poslední minutě, je online).'
    ]
  },
  {
    version: '1.19',
    date: '22. 11. 2026',
    items: [
      'Chat a Kde jsi? běží naostro: zprávy, fotky, reakce, check-iny, Přijdu taky / Jsem poblíž, emoji a komentáře jdou do skutečných dat party — stará aplikace je vidí a parta dostává notifikace jako obvykle.',
      'Testovací vlákno a testovací check-iny zmizely. Akce zůstávají ve zkušebním provozu.',
      'Konverzace se otevírá na nejnovějších zprávách a pole pro psaní je vždy dole na obrazovce (zprávy se posouvají nad ním).',
      '„Jsem poblíž“ posílá autorovi check-inu i polohu (jako stará aplikace). Fotky do chatu a ke check-inům se zmenšují na menší velikost.'
    ]
  },
  {
    version: '1.18',
    date: '22. 11. 2026',
    items: [
      'Nový check-in vypadá a funguje jako ve staré aplikaci: pole „Kde jsi“, Tvoje místa (nejčastější z tvých check-inů), Místa v okolí (stejná služba Google Places jako stará aplikace, první tři a „Další místa v okolí“), poznámka, Přidat fotku a dole Zrušit / Odeslat.'
    ]
  },
  {
    version: '1.17',
    date: '22. 11. 2026',
    items: [
      'Chat: seznam vláken (Celá parta, soukromé zprávy, testovací vlákno) s poslední zprávou, a konverzace — fotky, hlasovky, odpovědi a reakce ze staré aplikace jsou vidět.',
      'V chatu jde psát, posílat fotky, odpovídat a reagovat dlouhým podržením zprávy. Ve zkušebním provozu jen v testovacím vláknu, skutečná vlákna party se jen čtou.',
      'Kde jsi?: Feed check-inů party (podle dnů, s fotkami, poznámkou, Přijde/Poblíž, reakcemi a komentáři) a Mapa s posledními check-iny.',
      'Nový check-in (tlačítko nahoře nebo + → Check-in): zjistí polohu, nabídne název místa (známá místa party a Mapy.com), poznámka a fotka. Ve zkušebním provozu se ukládá jako testovací — parta ho neuvidí ani nedostane notifikaci.'
    ]
  },
  {
    version: '1.16',
    date: '22. 11. 2026',
    items: [
      'Mapa v detailu akce je z Mapy.com (turistická mapa) s jejich logem.',
      'Klepnutí na mapu otevře místo na Mapy.com, tlačítko „Navigovat“ spustí navigaci v Google Mapách.',
      'Swipe v otevřené akci: po zastavení karty už neproblikne mapa (čeká se i na načtení mapových dlaždic) ani logo — přijetá stránka zůstane navrchu, dokud není nová úplně hotová.'
    ]
  },
  {
    version: '1.15',
    date: '22. 11. 2026',
    items: [
      'Fotka v hlavičce akce: tlačítkem s obrázkem vlevo dole vybereš fotku z telefonu (zmenší se a uloží k akci). Jde ji změnit nebo odebrat.',
      'V pravém dolním rohu hlavičky je vždy průhledné logo KoKrŠNeK.',
      'Když má akce album, je nad fotkou štítek „Otevřít album“ (klepnutí kamkoli na fotku album otevře).',
      'Akce bez vlastní fotky dostane vygenerovanou ilustraci podle názvu a popisu (oheň, zima, voda, kola, pochod, bowling, grilovačka, hudba, bouda) v barvách ročního období podle data. Každá akce má drobné vlastní obměny.'
    ]
  },
  {
    version: '1.14',
    date: '22. 11. 2026',
    items: [
      'Swipe v otevřené akci: z druhé strany přijíždí celá stránka sousední akce — kdo šel, co přinesli, komentáře i mapa — z předem načtených dat. Po puštění zůstane přesně tak, jak přijela.',
      'Mapa: dlouhé adresy s názvem podniku (např. „Vila MORAVIA, Pasohlávky 50E, …“) se dohledají i bez názvu podniku.'
    ]
  },
  {
    version: '1.13',
    date: '22. 11. 2026',
    items: [
      'Dvě akce zpět a dvě dopředu se načítají předem (docházka, komentáře, věci, album i mapa), takže po swipu v otevřené akci i na velké kartě je všechno hned vidět.',
      'Pryč jsou popisky o zkušebním provozu u docházky a v detailu akce a nápověda „swipem listuj“.'
    ]
  },
  {
    version: '1.12',
    date: '22. 11. 2026',
    items: [
      'Otevřená akce: při swipu z druhé strany rovnou přijíždí náhled sousední akce (název, datum, místo) a po puštění se otevře.',
      'Mapa v detailu umí podklad Mapy.com (turistická mapa) — stačí doplnit API klíč do config.js. Bez klíče zůstává OpenStreetMap.',
      'Návrat na nejbližší akci (tlačítko Akce nebo „nejbližší“) je jeden plynulý pohyb — karty mezi tím projedou po oblouku najednou, bez trhání a skoků. U dlouhého skoku se ukážou jen první a poslední karty.'
    ]
  },
  {
    version: '1.11',
    date: '22. 11. 2026',
    items: [
      'Detail akce: název místa je přímo v mapě (vlevo dole, vedle „Navigovat“), takže řádek s místem se při zobrazené mapě schová. Když se mapa načíst nedá, řádek zůstane.',
      'Album fotek se otevírá klepnutím kamkoli na horní plochu s obrázkem — samostatný řádek „Album fotek“ už v seznamu není.',
      'Otevřenou akci jde swipem přepnout na sousední: doleva pozdější akce, doprava dřívější (stejně jako velká karta). Stránka odjede po oblouku a další přijede z druhé strany.'
    ]
  },
  {
    version: '1.10',
    date: '22. 11. 2026',
    items: [
      'Detail proběhlé akce: místo „Kdo jde“ je „Zúčastnili se“ a místo „Co přinést“ je „Přinesli“ (co a kdo). Prázdné sekce se nezobrazují, „Nejdou“ u proběhlých akcí zmizelo.',
      'Pod místem akce je výřez mapy se špendlíkem (OpenStreetMap). Klepnutím na mapu se otevře navigace. Známá místa party mají přesné souřadnice, ostatní adresy se dohledají a zapamatují v zařízení.'
    ]
  },
  {
    version: '1.09',
    date: '22. 11. 2026',
    items: [
      'Detail proběhlé akce: bez tlačítka „Do kalendáře“.',
      'Řádek „Album fotek“ je klikací celý (bez popisku „Otevřít“), stejně tak přiložené soubory. Odkaz na Google Fotky se už neopakuje v popisu akce.',
      'U starších akcí je u data i rok a místo „před 4012 dny“ se píše „před 11 lety“ (podobně „před 7 měsíci“, „za 2 měsíce“).'
    ]
  },
  {
    version: '1.08',
    date: '22. 11. 2026',
    items: [
      'Kalendář: měsíce jde listovat swipem — doleva další měsíc, doprava předchozí. Mřížka při tom odjede a nový měsíc přijede z druhé strany (stejně u šipek).',
      'Klepnutí na název měsíce s rokem otevře výběr: řada let nahoře a pod ní všech 12 měsíců s počtem akcí. Rovnou tak skočíš třeba do roku 2010.'
    ]
  },
  {
    version: '1.07',
    date: '22. 11. 2026',
    items: [
      'Spodní nabídky (kalendář, potvrzení, fotoalbum…) jdou zavřít klepnutím na čárku nahoře nebo potažením dolů.',
      'Návrat na nejbližší akci jde karta po kartě — všechny akce mezi aktuální a nejbližší se postupně protočí.',
      'Tlačítko „Akce“ ve spodní liště reaguje hned na první klepnutí (dřív na iPhonu po posouvání až na druhé).'
    ]
  },
  {
    version: '1.06',
    date: '22. 11. 2026',
    items: [
      'Klepnutí na „Akce“ ve spodní liště vrátí velkou kartu na nejbližší akci se stejnou animací jako při swipu (a zavře hledání). Stejně funguje tlačítko „nejbližší“ pod kartou.',
      'Odstraněný přepínač Nadcházející / Proběhlé. Proběhlé akce najdeš swipem na kartě doprava, v hledání nebo v kalendáři.'
    ]
  },
  {
    version: '1.05',
    date: '22. 11. 2026',
    items: [
      'Listování velkou kartou: při swipu z druhé strany po stejném oblouku přijíždí akce, na kterou přecházíš, a po puštění zapadne na místo. Stejně to funguje i u tlačítek „dřívější / pozdější“.',
      'Když už další (nebo starší) akce není, karta se jen pruží zpátky a ukáže se upozornění.'
    ]
  },
  {
    version: '1.04',
    date: '22. 11. 2026',
    items: [
      'Kalendář: vedle nadpisu je ikona „Akce v kalendáři“ — stejně jako ve Službách: Odebírat v iPhonu, Přidat do Google kalendáře, Stáhnout jednorázově, Zkopírovat adresu a Zneplatnit adresu.',
      'Odběr se sám aktualizuje, když se akce změní nebo přibude (obsahuje akce od loňska a všechny naplánované). Každý člen má vlastní tajnou adresu.',
      'Stáhnout jednorázově: nadcházející akce nebo celý kalendář jako soubor, otevře nabídku sdílení telefonu.',
      'Tlačítko „Do kalendáře“ v detailu akce teď také otevře nabídku sdílení (dřív jen stáhlo soubor).'
    ]
  },
  {
    version: '1.03',
    date: '22. 11. 2026',
    items: [
      'Hledání prohledává všechny akce najednou — nadcházející, probíhající i proběhlé (rozdělené do skupin, proběhlé podle roku).',
      'Velkou kartu akce jde listovat: swipe doprava ukáže předchozí akci, swipe doleva další. Pod kartou jsou i tlačítka „dřívější / pozdější“ a „nejbližší“ pro návrat.',
      'U proběhlé akce na kartě: kdo tam byl a tlačítko na album fotek.',
      'Navigovat vede u známých míst party (Hastrman, Bouda, Funibrouk, Sjíždění) přímo na GPS, ne na hledání podle názvu. Poznává i GPS nebo odkaz na mapu zapsaný v místě akce.'
    ]
  },
  {
    version: '1.02',
    date: '22. 11. 2026',
    items: [
      'Spodní lišta je níž u okraje displeje, pod ikonami už není prázdné místo.',
      'Obsah obrazovek začíná výš, hned pod horním okrajem.',
      'Místo plovoucího tlačítka „Nová akce“ je uprostřed spodní lišty tlačítko +. Otevře menu: Přidat akci a Přidat fotoalbum.',
      'Přidat fotoalbum: vybereš proběhlou akci a vložíš odkaz na Google Fotky. Jde to i přímo v detailu akce, která album ještě nemá. Ve zkušebním provozu jen pro správce.'
    ]
  },
  {
    version: '1.01',
    date: '22. 11. 2026',
    items: [
      'Import z Google Kalendáře používá klíč „scriptable widget“ z projektu kokrsnek-4bdc7 — původní klíč patřil jinému projektu a novou adresu odmítal (chyba 403).',
      'Když import selže, ukáže se i přesný důvod od Googlu, ne jen číslo chyby.'
    ]
  },
  {
    version: '1.00',
    date: '22. 11. 2026',
    items: [
      'První verze nové aplikace KoKrŠNeK — zkušební provoz vedle staré aplikace.',
      'Přihlášení přes Google nebo e-mail, nový účet schvaluje správce. Volba jména „Kdo jsi?“ připojí docházku, komentáře a věci ze staré aplikace.',
      'Akce: Nadcházející a Proběhlé, hledání, velká karta nejbližší akce s odpočtem a Jdu / Nejdu.',
      'Kalendář: měsíční přehled přes ikonu v hlavičce, zeleně dny, kdy jdeš.',
      'Detail akce: termín, přidání do kalendáře v telefonu, navigace, album, soubory, kdo jde, co přinést a komentáře.',
      'Nová akce: ve zkušebním provozu jako testovací akce, kterou vidí jen nová aplikace.',
      'Parta: schvalování členů, správci, import akcí z Google Kalendáře.',
      'Vzhled: čtyři styly — Původní, Chata, Festival (s dlaždicemi) a Hlídka.'
    ]
  }
];

export const VERSION = CHANGELOG[0].version;
