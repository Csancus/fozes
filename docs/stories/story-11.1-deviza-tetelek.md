# Story 11.1: Deviza-tételek (EUR, CZK…) MNB-árfolyamon forintra számolva

**Epic:** 11 (Deviza) · **Méret:** M · **Kockázat:** MEDIUM (minden költség-nézet a Ft-összeget használja; külső MNB-szolgáltatás)
**Állapot:** kész (2026-12-06, 22a370a)
**Forrás:** user, 2026-12-06: „vannak eurban és czkban kiadásaim … pénznem választó amikor felviszem és utána legyen átszámolva forintba a felvitel napján lévő középárfolyamon … a nézetekben forintban, ()-ben mellette a pontos kiadás (300 CZK) … lista az elmúlt 365 nap napi középárfolyamáról … job, ami hetente frissíti”

## Felhasználói történet

**Mint** külföldön is költő felhasználó **szeretném** EUR/CZK-ban rögzíteni a tételt **azért, hogy** a statisztikák forintban, a tétel napi árfolyamán számolva helyesek legyenek.

## Elfogadási kritériumok

1. **AC1** — Rögzítéskor (új tétel, gyors rögzítés, tétel-tábla, ismétlődő) választható pénznem: Ft, EUR, CZK, USD, GBP; devizánál tizedes is beírható.
2. **AC2** — Mentéskor az `amount` a tétel napi MNB hivatalos középárfolyamán számolt Ft; az eredeti összeg (`originalAmount`), pénznem (`currency`) és árfolyam (`fxRate`) a tételen marad. Szerkesztéskor új dátum/pénznem → új árfolyam.
3. **AC3** — A listákban a Ft-összeg mellett zárójelben az eredeti: „111 000 Ft (300 CZK)”. Minden összesítő Ft-ban marad.
4. **AC4** — Az elmúlt ~1 év napi MNB-árfolyama a repóban (`src/data/fx-rates.json`, `node scripts/fx-seed.mjs` újragenerálja).
5. **AC5** — Hétvégére/ünnepre a legutóbbi jegyzés érvényes; ha a napra nincs tárolt adat, a szerver letölti az MNB-től.
6. **AC6** — Heti cron (`/api/cron/fx`, hétfő 16:00 UTC) az utolsó 30 napot a Redis `fx:rates` kulcsába tölti; `?napok=400` kézi feltöltéshez.
7. **AC7** — Deviza-ismétlődő tétel minden hónapban az aznapi árfolyamon generálódik.
8. **AC8** — Rögzítéskor élő Ft-előnézet (≈ összeg + árfolyam).

## Megvalósítás

- `src/lib/currency.ts` (kliens is): pénznemek, MNB-XML feldolgozás, `lookupRate`, `parseMoney`, `originalLabel`, `formatHuf`.
- `src/lib/fx.ts` (szerver): alap-lista + Redis összefésülés, `fetchMnbRates`, `getRateFor`, `refreshRates`.
- `src/lib/data.ts` `saveExpense` → `resolveFx`; `createRecurring` + `runDueRecurring` viszi a devizát.
- `src/app/koltsegek/actions.ts` `readMoney`; `fx-actions.ts` + `useFxRate.ts` (előnézet); `CurrencySelect.tsx`, `OrigAmount.tsx`.
- `src/app/api/cron/fx/route.ts`, `vercel.json` cron.

## Tesztek

| AC | Teszt |
|---|---|
| AC1 | `tests/lib/fx.test.ts › deviza-összeg bevitel és kiírás › AC1` |
| AC2 | `tests/lib/fx.test.ts › deviza-tétel mentése › AC2 (3 db)` |
| AC3 | `tests/lib/fx.test.ts › deviza-összeg bevitel és kiírás › AC3` + kézi |
| AC4 | `tests/lib/fx.test.ts › MNB árfolyam › AC4 (2 db)` |
| AC5 | `tests/lib/fx.test.ts › MNB árfolyam › AC5 (2 db)` |
| AC6 | `tests/lib/fx.test.ts › MNB árfolyam › AC6` |
| AC7 | `tests/lib/fx.test.ts › deviza-tétel mentése › AC7` |
| AC8 | kézi |

## Nyitott kérdések / kockázatok

- A képes (OCR) rögzítés továbbra is kihagyja a deviza-sorokat (Story 10.4); később átvehetné pénznemmel.
- Jövőbeli (tervezett) deviza-tétel a legutolsó ismert árfolyamot kapja, és nem számolódik újra magától.
