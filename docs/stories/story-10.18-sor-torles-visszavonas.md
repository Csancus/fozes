# Story 10.18: Törölt sor visszavonása a rögzítő táblákban

**Epic:** 10 (Költségek – rögzítés) · **Méret:** S · **Kockázat:** LOW (csak kliens-állapot, mentés nem változik)
**Állapot:** kész (2026-12-08, 5976b00)
**Forrás:** tulajdonos, 2026-12-08: „https://fozes.vercel.app/koltsegek/kep ide is kellene vissza gomb ha valamit törlök”

## Felhasználói történet

**Mint** a képes import (és a Gyors rögzítés) használója **szeretném** a véletlenül törölt sort visszahozni **azért, hogy** egy rossz kattintás miatt ne kelljen újra beolvasni 18 képet.

## Háttér

A Tétel-táblában (`/koltsegek/tabla`) van visszavonás, a `BatchEntry`-ben (Gyors rögzítés + `/koltsegek/kep`) a sor X-e véglegesen eltüntette a sort.

## Elfogadási kritériumok

1. **AC1** — Sor törlésekor a sor és az eredeti helye megmarad egy visszavonás-veremben.
2. **AC2** — A rögzített alsó sávban megjelenik a „Visszavonás: <megnevezés>” gomb; megnyomásra a sor az eredeti helyére, változatlan adatokkal kerül vissza.
3. **AC3** — Több törlés egymás után, fordított sorrendben visszavonható (a gombon a darabszám látszik, ha >1). Ctrl+Z is működik, ha a fókusz nem beviteli mezőben van (mezőben a böngésző szöveg-visszavonása marad).
4. **AC4** — Ismeretlen kulcs nem változtat semmit; a már bent lévő sort nem duplázza; ha a hely már nem létezik, a sor a lista végére kerül.

## Megvalósítás

- `src/lib/row-undo.ts`: `removeRowWithUndo`, `restoreRow` tiszta függvények.
- `src/app/koltsegek/gyors/BatchEntry.tsx`: `undoStack` állapot, Visszavonás gomb a mentés-sávban, Ctrl+Z.

## Tesztek

| AC | Teszt |
|---|---|
| AC1–AC4 | `tests/lib/row-undo.test.ts › Story 10.18 – törölt sor visszavonása › AC1…AC4` |
| AC2–AC3 | kézi: Gyors rögzítés / képes import – törlés, gomb, Ctrl+Z |
