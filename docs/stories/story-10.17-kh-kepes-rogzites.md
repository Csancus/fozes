# Story 10.17: K&H számlatörténet képernyőképének beolvasása

**Epic:** 10 (Költségek – képes rögzítés) · **Méret:** S · **Kockázat:** LOW (csak a bank-OCR heurisztika bővül, a többi bank mérése változatlan)
**Állapot:** kész (2026-12-07)
**Forrás:** a user, 2026-12-07: „a k&h számlámról így tudok képeket csinálni … dolgozd fel ezeket hogy innen is tudjak képfeltöltéssel adatokat beolvasni”

## Felhasználói történet

**Mint** K&H-ügyfél **szeretném** a K&H mobilapp számlatörténetéről készült képernyőképet feltölteni **azért, hogy** a tételeket ne kézzel kelljen rögzíteni.

## Háttér

A K&H-lista: név + összeg egy sorban, alatta „2026. 12. 04.” dátum, alatta „Ref.: …” vagy közlemény-sor. A terhelés „-” jeles,
a jóváírás előjel nélkül, zöld pirulában jön – eddig ezt kiadásnak vettük. Az ikonból olvasott zaj a dátum elé ragad
(„ivy 2026.12. 02.”), ezért a dátumsor nem volt felismerve, és a tétel rossz napot kapott; a „KH BIZTOSITAS” KH-ját ikon-zajnak vettük.

## Elfogadási kritériumok

1. **AC1** — A K&H-lista tételei (név, összeg, nap) helyesen jönnek; a Ref./közlemény-sor, a fejléc, az IBAN és az állapotsor nem tétel. A „FACEBK <azonosító>” terhelések neve „Facebook”, az OCR „llletékek” → „Illetékek”.
2. **AC2** — K&H-listában az előjel nélküli összeg jóváírás – akkor is, ha a fejléc kiesik az OCR-ből (szerkezet: „Ref.:” alsorok, több „-” jeles összeg, egy „+” sem). A zajos dátumsor (rövid zaj-token + dátum) dátumsor; a „KH” név eleje megmarad.
3. **AC3** — A hónap-fejléc („2026 november”) után is jó napot kapnak a tételek.
4. **AC4** — Az egymást átfedő képek közös tételei csak egyszer maradnak (meglévő `dedupeAcrossImages`).
5. **AC6** — A fejléc számlaegyenlege („313 739 Ft”) nem tétel; a számlaszám-sor OCR-hibával („HUO3”, csonka „| 3 1041 …”) sem lesz név.
6. **AC7** — A zöld pirula széléből olvasott különálló mínusz („EGY... - 50 000 Ft”) nem terhelés; a két nagybetűs / írásjeles ikon-zaj („CA hitel…”, „o, hitel…”) lejön, a házszám („utca 1”) marad.
7. **AC5** — Más bankok listájában az előjel nélküli összeg továbbra is kiadás. A Claude-os képfelismerés promptja is ismeri a K&H-szabályt.

## Megvalósítás

- `src/lib/bank-ocr.ts`: `isDateOnly` (zaj-token + dátum), `unsignedIsIncome` (K&H-fejléc vagy szerkezet), Facebook-lánc, `lll` → `Ill`, `KH` nem zaj.
- `src/lib/ocr/vision.ts`: a `kind` szabály kiegészítve az előjel nélküli K&H-jóváírással.

## Tesztek

| AC | Teszt |
|---|---|
| AC1 | `tests/lib/bank-ocr-kh.test.ts › Story 10.17 – K&H … › AC1` |
| AC2 | `tests/lib/bank-ocr-kh.test.ts › … › AC2` (2 teszt) |
| AC3 | `tests/lib/bank-ocr-kh.test.ts › … › AC3` |
| AC4 | `tests/lib/bank-ocr-kh.test.ts › … › AC4` |
| AC5 | `tests/lib/bank-ocr-kh.test.ts › … › AC5` |
| AC6 | `tests/lib/bank-ocr-kh.test.ts › … › AC6` |
| AC7 | `tests/lib/bank-ocr-kh.test.ts › … › AC7` |

Második kör (18 valódi kép, júl.–dec.): 123 tétel, mind egyezik a képpel; 1 kamat-sor (3 Ft) olvashatatlan.

Mérés (`scripts/ocr`, `OCR_DIR` a repón kívüli 3 valódi képpel, 5 képméret): 109/110 tétel teljesen jó; a repó saját képkészletén a mérés változatlan.

## Nyitott kérdések / kockázatok

- A zöld „1 Ft” kamat-pirulát a tesseract egyes méreteknél olvashatatlanul adja („kamat HER”) – ilyenkor az a tétel kimarad.
- A valódi képek (IBAN, név) a publikus repó miatt nincsenek a fixture-ök között; a tesztben kitakart OCR-szöveg van.
