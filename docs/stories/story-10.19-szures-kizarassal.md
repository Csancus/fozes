# Story 10.19: Szűrés kizárással az áttekintőben (pl. „adók nélkül”)

**Epic:** 10 (Költségek) · **Méret:** S · **Kockázat:** LOW (csak kliens-oldali szűrés)
**Állapot:** kész (2026-12-08, f37b656)
**Forrás:** tulajdonos, 2026-12-08: „szeretnék tudni úgy szűrni hogy pl adók kizárva. tehát bármelyik kategóriát ki is tudjam zárni vagy fizetési módot vagy ilyesmit”

## Felhasználói történet

**Mint** a Költségkezelő használója **szeretném** bármelyik kategóriát, fizetési módot, személyt, projektet, csoportot vagy az adó-tételeket kizárni **azért, hogy** pl. az adók nélküli valós havi költést lássam.

## Háttér

A `/koltsegek` Szűrők paneljén eddig csak „csak ez” szűrés volt (bekapcsolt chipek uniója).

## Elfogadási kritériumok

1. **AC1** — Minden chip háromállású: 1. kattintás „csak ez”, 2. „kizárva” (piros, áthúzott, X ikon), 3. újra semleges.
2. **AC2** — A kizárt értékű tételek kiesnek a listából, az összegekből, a bontásokból és a trendből; több kizárás együtt is megy; az érték nélküli tételt (pl. kategória nélkül) a kizárás nem érinti.
3. **AC3** — A „csak ez” a korábbi módon működik, és kombinálható kizárással.
4. **AC4** — „Egyéb › Adó-tételek” chip: csak adó-tételek / adó-tételek nélkül / mind (kiadásra és bevételre is).
5. **AC5** — A Szűrők gomb számlálója és a „Szűrők törlése” a kizárásokat is kezeli; a panel tetején rövid magyarázat.

## Megvalósítás

- `src/lib/tri-filter.ts`: `cycleTri`, `passesTri`, `passesFlag`.
- `src/app/koltsegek/ExpensesDashboard.tsx`: Set → Map<id, "in"|"out">, `MiniChip` háromállású, „Egyéb” csoport adó-chippel.

## Tesztek

| AC | Teszt |
|---|---|
| AC1–AC4 | `tests/lib/tri-filter.test.ts › Story 10.19 – szűrés kizárással › AC1…AC4` |
| AC1, AC5 | kézi: éles oldalon chip-ciklus, számláló, törlés |
