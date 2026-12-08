# Epicek és storyk

**Utolsó frissítés:** 2026-11-08 · Állapotok: ✅ kész · 🟡 kód kész, éles beállítás hiányzik · ⏳ következő · 📋 backlog

Minden story külön fájl a [stories/](stories/) mappában (történet, elfogadási kritériumok, megvalósítás, tesztek).
Új story a [sablonból](stories/_template.md) indul. A tesztek (`tests/`) a story és az AC számára hivatkoznak
(`describe("Story 2.2 – …")`, `it("AC3: …")`). A „visszamenőleges” storyk a 2026-11-08 előtt elkészült funkciókat
írják le utólag, tömörebben.

Kicsi app, kicsi folyamat: nincs sprint, nincs readiness-riport. Szabály: **minden változáshoz story (vagy egy
meglévő story bővítése) és teszt**, ahol a logika tesztelhető. Részletek: [AGENTS.md](../AGENTS.md).

### Epic 1 – Alapok és üzemeltetés
| Story | Cím | Állapot |
|---|---|---|
| [1.1](stories/story-1.1-projektvaz-es-deploy.md) | Projektváz, Upstash Redis, Vercel deploy (visszamenőleges) | ✅ |
| [1.2](stories/story-1.2-adatbazis-keep-alive.md) | Az adatbázis ne törlődjön inaktivitás miatt (keep-alive cron) | ✅ |
| [1.3](stories/story-1.3-heti-mentes-r2.md) | Heti teljes mentés privát R2 bucketbe | ✅ |
| [1.4](stories/story-1.4-tesztek-es-story-folyamat.md) | Tesztinfrastruktúra és story-folyamat | ✅ |
| [1.5](stories/story-1.5-visszatoltes-mentesbol.md) | Visszatöltés mentésből (szkript + próba) | 📋 |

### Epic 2 – Fiók, háztartás, biztonság
| Story | Cím | Állapot |
|---|---|---|
| [2.1](stories/story-2.1-fiok-belepes-haztartas.md) | Regisztráció, belépés, közös háztartás (visszamenőleges) | ✅ |
| [2.2](stories/story-2.2-meghivok-es-tagok.md) | Lejáró, visszavonható meghívók és tag eltávolítása | ✅ |
| [2.3](stories/story-2.3-belepes-vedelem.md) | Belépés-védelem: próbálkozási limit, semleges hibaüzenet | ✅ |
| [2.4](stories/story-2.4-elfelejtett-jelszo.md) | Elfelejtett jelszó: tulajdonosi link + email (Resend) | 🟡 email: Resend kulcs kell |
| [2.5](stories/story-2.5-nyitott-regisztracio-vedelme.md) | Nyitott regisztráció védelme (limitek, csapda-mező, erősebb jelszó) | ✅ |
| [2.6](stories/story-2.6-privat-csatolmanyok.md) | Privát csatolmányok (képek, PDF-ek csak belépve) | 📋 |
| [2.7](stories/story-2.7-biztonsagi-kerdes.md) | Biztonsági kérdés (összeadás) a belépés-űrlapokon | ✅ |

### Epic 3 – Főzés (visszamenőleges)
| Story | Cím | Állapot |
|---|---|---|
| [3.1](stories/story-3.1-receptek.md) | Receptek: alapanyagok, skálázás, kategóriák, főzés-mód | ✅ |
| [3.2](stories/story-3.2-spajz-es-helyek.md) | Spájz, tárolási helyek, mértékegységek, lejárat | ✅ |
| [3.3](stories/story-3.3-bevasarlas-es-vasarlas.md) | Bevásárlólista, számla-beolvasás, vásárlások | ✅ |
| [3.4](stories/story-3.4-katalogus-vonalkod.md) | Termékkatalógus, vonalkód, OpenFoodFacts | ✅ |
| [3.5](stories/story-3.5-fozes-naplo-koltseg.md) | „Elkészítettem” napló és költségbecslés | ✅ |

### Epic 4 – Költségek (visszamenőleges)
| Story | Cím | Állapot |
|---|---|---|
| [4.1](stories/story-4.1-koltsegkezelo.md) | Költségkezelő: kiadás/bevétel, kategóriák, ismétlődők, áttekintés | ✅ |

### Epic 5 – Teendők és napi áttekintő (visszamenőleges)
| Story | Cím | Állapot |
|---|---|---|
| [5.1](stories/story-5.1-teendok.md) | Teendők: kanban, alteendők, ismétlődés, címkék, /ma | ✅ |

### Epic 6 – Bakancslista és utazások (visszamenőleges)
| Story | Cím | Állapot |
|---|---|---|
| [6.1](stories/story-6.1-bakancslista-utazasok.md) | Bakancslista (OCR, Meglepetés), utazások | ✅ |

### Epic 7 – Jegyzetek és napló (visszamenőleges)
| Story | Cím | Állapot |
|---|---|---|
| [7.1](stories/story-7.1-jegyzetek-naplo.md) | Jegyzetek és napló csatolmányokkal | ✅ |

### Epic 8 – Megjelenés és UX
| Story | Cím | Állapot |
|---|---|---|
| [8.1](stories/story-8.1-belepes-ux-es-csempe-stilus.md) | Középre igazított belépés oldal + üveges csempe stílus | ✅ |
| [8.2](stories/story-8.2-vilagos-sotet-mod-es-apple-csempe.md) | Világos / sötét / rendszer mód + Apple-szerű csempe + görgetősávok | ✅ |
| [8.3](stories/story-8.3-csempe-alapbol-sidebar-404.md) | Csempe alapból, becsukható oldalsáv, kijelentkezés, 404 | ✅ |
| [8.4](stories/story-8.4-mobilbarat-atnezes.md) | Mobilbarát átnézés: modálok, alsó sávok, iOS-zoom, érintési felületek | ✅ |

### Epic 9 – Aktuális és naptár
| Story | Cím | Állapot |
|---|---|---|
| [9.1](stories/story-9.1-aktualis-naptar.md) | „Aktuális” oldal naptárral (nap / hét / hónap) | ✅ |

### Epic 10 – Képfelismerés
| Story | Cím | Állapot |
|---|---|---|
| [10.1](stories/story-10.1-jobb-kepfelismeres.md) | Jobb képfelismerés: bank-kép, blokk, bakancslista, jegyzet (+ opcionális Claude) | ✅ |
| [10.2](stories/story-10.2-erste-kepernyokep.md) | Erste-képernyőkép: dátum a tétel alatt, egységes boltnév, bank-kategória | ✅ |
| [10.3](stories/story-10.3-korabbi-tetel-atvetele.md) | Korábbi hasonló tétel átvétele, képek közti duplikáció-szűrés, Ki(nek) alapérték | ✅ |
| [10.4](stories/story-10.4-revolut-kepernyokep.md) | Revolut-képernyőkép: fillér levágva, deviza és pénzváltás kihagyva, kétsoros név | ✅ |
| [10.5](stories/story-10.5-valodi-ocr-revolut.md) | Revolut + Erste a valódi OCR-kimenettel: állapotsor, díj-alsor, ikon-zaj, dátum-pótlás | ✅ |
| [10.6](stories/story-10.6-kepsav-idorend.md) | Képes rögzítés: képsáv felül, tételek időrendben (legalul a legrégebbi) | ✅ |
| [10.7](stories/story-10.7-oszlop-osszecsukas.md) | Tétel-tábla és gyors rögzítés: oszlopok egyenkénti összecsukása / kinyitása | ✅ |
| [10.8](stories/story-10.8-rogzitett-fejlec.md) | Táblázatok: rögzített oszlopfejléc görgetéskor | ✅ |
| [10.9](stories/story-10.9-projekt-helyben.md) | Új projekt helyben a gyors / képes rögzítésből és a tétel-táblából | ✅ |
| [10.10](stories/story-10.10-sajat-legordulo.md) | Saját, sötét módban is szép legördülő a rögzítő táblákban | ✅ |
| [10.11](stories/story-10.11-gyorsabb-oldalvaltas.md) | Gyorsabb oldalváltás: azonnali töltő, kevesebb soros Redis-kör, kliens-gyorsítótár | ✅ |
| [10.12](stories/story-10.12-revolut-havi-nezet.md) | Revolut havi nézet: napfejléc napi összeggel, fejléc, fillér-vessző, névtisztítás | ✅ |
| [10.13](stories/story-10.13-uj-tetel-szurovel.md) | Tétel-tábla: az „Új tétel” szűrés mellett is látszik és a szűrő értékeit kapja | ✅ |
| [10.14](stories/story-10.14-projektek-koltseg-beallitasban.md) | Projektek szerkesztése a költség-beállításokban | ✅ |
| [10.15](stories/story-10.15-uj-elem-legordulobol.md) | Új csoport / fizetési mód / ki(nek) a rögzítő táblák legördülőjéből | ✅ |
| [10.16](stories/story-10.16-audit-javitasok.md) | Teljes UX- és kód-átvizsgálás: XSS, duplikációk, időzóna, összeg-beillesztés, dupla mentés | ✅ |
| [10.17](stories/story-10.17-kh-kepes-rogzites.md) | K&H számlatörténet képernyőképének beolvasása (előjel nélküli jóváírás, zajos dátumsor) | ✅ |
| [10.18](stories/story-10.18-sor-torles-visszavonas.md) | Törölt sor visszavonása a Gyors rögzítésben és a képes importban (gomb + Ctrl+Z) | ✅ |
| [10.19](stories/story-10.19-szures-kizarassal.md) | Szűrés kizárással az áttekintőben: bármely kategória / fizetési mód / személy / projekt / csoport / adó kizárható | ✅ |

### Epic 11 – Deviza
| Story | Cím | Állapot |
|---|---|---|
| [11.1](stories/story-11.1-deviza-tetelek.md) | Deviza-tételek (EUR, CZK…) MNB-árfolyamon forintra számolva, heti árfolyam-frissítés | ✅ |
