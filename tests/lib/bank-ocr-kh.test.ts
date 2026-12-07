import { describe, it, expect } from "vitest";
import { parseBankText } from "@/lib/bank-ocr";
import { dedupeAcrossImages } from "@/lib/merchant-match";

// Story 10.17 – a user valódi K&H-képernyőképeinek tesseract-kimenete (scripts/ocr mérés),
// betűre úgy, ahogy a felismerő adta. A repó publikus: a számlaszám, a saját név és a
// közlemény-azonosítók kitakarva (a képek nincsenek a repóban).
const NOW = new Date("2026-12-07T12:00:00");

const KH_1 = `: E Hon] E ill 7258
K&H prémium szamlacsomag
JO3 0000 0000 0000 0000 0000 0000 D
salt? 1
ebben a hónapban
tranzakciós költség -521 Ft
2026. 12. 07.
Ref.: AAACT263419PXYWQS8K T...
FACEBK *\\W6NKGK6XD4 DUBLI... -1394 Ft
2026. 12. 07.
= FACEBK VVGFEHJWD4 -1983 Ft
-%/ 2026.12.04.
Ref.: MSV4050694513705 54...
NAV llletékek bev. számlája -165 800 Ft
2026.12. 04.
1234567890
FACEBK *JYFYJHJWD4 DUBLI... -1309 Ft
2026.12. 04
= FACEBK 2GNENHAWD4 -1908 Ft
-%/ 2026.12.03.
Ref.: MSV4907734461209 54...
= Revolut 3356 -101 000 Ft
-%/ 2026.12.03.
Ref.: MSV4907734461206 ...
= FACEBK B2495HJWD4 -2 267 Ft
-</ 2026.12.02.`;

const KH_2 = `948 9 REOS43Ő0 Adal 7258
= K&H prémium szamlacsomag D
-- J) HU00 0000 0000 0000 0000 0000 0000
= Revolut 3356 -101 000 Ft
=%/ 2026.12.03.
Ref.: MSV4907734461206 ...
= FACEBK B2495HJWD4 -2 267 Ft
=< 2026.12.02.
Ref.: MSV4883684456105 54...
= KH BIZTOSITAS -32 542 Ft
ivy 2026.12. 02.
Ref.: MSV1883684456102 5...
MINTA JANOS PETER EG... 550 000 Ft
2026.12.01.
= FACEBK EVTEAGSWD4 -2 558 Ft
=%/ 2026.12.01.
Ref.: MSV4092394463102 54...
2026 november
kamat 1Ft
“ 2026.11. 30.
Ref.: AAACT263343DGZ3XRL
= FACEBK AKCT8LAXD4 -1303 Ft
=%/ 2026.11.30.
Ref.: MSV4944814864502 54...`;

const KH_3 = `9480 REGOZSZŐ " Gen ll 7228
= @) K&H prémium szamlacsomag D
HU00 0000 0000 0000 0000 0000 0000
2026 november
kamat 1Ft
7 2026.11. 30.
Ref.: AAACT263343DGZ3XRL
= FACEBK AKCT8LAXD4 -1303 Ft
-/ 2026.11. 30.
Ref.: MSV4944814864502 54...
= FACEBK TQ2E2GSWD4 -1111 Ft
-%/ 2026.11. 30.
Ref.: MSV4944814864412 544...
= FACEBK TM2EPFEWD4 -1523 Ft
-%/ 2026.11. 30.
Ref.: MSV4944814864406 54...
One Magyaronszhg Zt -7 990 Ft
2026.11. 30.
000000000000000000000001
BKM Nonprofit Zrt. -7 678 Ft
2026.11. 30.
000000000000000000000002
BKM Nonprofit Zrt. -10 653 Ft
2026. 11. 30.
0000000000000000000003...`;

const rows = (text: string) => parseBankText(text, NOW).map((t) => [t.kind, t.merchant, t.amount, t.day]);

describe("Story 10.17 – K&H számlatörténet valódi OCR-szöveggel", () => {
  it("AC1: név + összeg egy sorban, alatta dátum; a Ref./közlemény-sor, fejléc, IBAN és állapotsor nem tétel", () => {
    expect(rows(KH_1)).toEqual([
      ["expense", "tranzakciós költség", 521, "2026-12-07"],
      ["expense", "Facebook", 1394, "2026-12-07"],
      ["expense", "Facebook", 1983, "2026-12-04"],
      ["expense", "NAV Illetékek bev. számlája", 165800, "2026-12-04"],
      ["expense", "Facebook", 1309, "2026-12-04"],
      ["expense", "Facebook", 1908, "2026-12-03"],
      ["expense", "Revolut", 101000, "2026-12-03"],
      ["expense", "Facebook", 2267, "2026-12-02"],
    ]);
  });

  it("AC2: az előjel nélküli (zöld) összeg jóváírás; a „KH BIZTOSITAS” neve és a zajos dátumsor („ivy 2026.12. 02.”) is jó", () => {
    expect(rows(KH_2)).toEqual([
      ["expense", "Revolut", 101000, "2026-12-03"],
      ["expense", "Facebook", 2267, "2026-12-02"],
      ["expense", "KH BIZTOSITAS", 32542, "2026-12-02"],
      ["income", "MINTA JANOS PETER EG", 550000, "2026-12-01"],
      ["expense", "Facebook", 2558, "2026-12-01"],
      ["income", "kamat", 1, "2026-11-30"],
      ["expense", "Facebook", 1303, "2026-11-30"],
    ]);
  });

  it("AC3: hónap-fejléc után is jó napot kapnak a tételek; utalások (One, BKM) is felismerve", () => {
    expect(rows(KH_3)).toEqual([
      ["income", "kamat", 1, "2026-11-30"],
      ["expense", "Facebook", 1303, "2026-11-30"],
      ["expense", "Facebook", 1111, "2026-11-30"],
      ["expense", "Facebook", 1523, "2026-11-30"],
      ["expense", "One Magyaronszhg Zt", 7990, "2026-11-30"],
      ["expense", "BKM Nonprofit Zrt", 7678, "2026-11-30"],
      ["expense", "BKM Nonprofit Zrt", 10653, "2026-11-30"],
    ]);
  });

  it("AC4: a három, egymást átfedő kép együtt 18 egyedi tételt ad (az átfedés kiszűrve)", () => {
    const groups = [KH_1, KH_2, KH_3].map((t) =>
      parseBankText(t, NOW).map((x) => ({ kind: x.kind, amount: String(x.amount), merchant: x.merchant, spentAt: x.day }))
    );
    const { rows: unique, removed } = dedupeAcrossImages(groups);
    expect(removed).toBe(4);
    expect(unique).toHaveLength(18);
  });

  it("AC2: ha a K&H-fejléc kiesik az OCR-ből, a „Ref.:” alsoros, csak „-” jeles lista alapján is jóváírás az előjel nélküli összeg", () => {
    // valódi 0,9-es méretű OCR-menet: a fejlécből csak „all 72% @” maradt
    const text = `all 72% @
Revolut 3356 -101 000 Ft
= 2026.12. 03.
Ref.: MSV4907734461206 ...
= KH BIZTOSITAS -32 542 Ft
e A 2026. 12. 02.
Ref.: MSV1883684456102 5...
MINTA JÁNOS PÉTER EG... 550 000 Ft
2026. 12. 01.
= FACEBK EVTEAGSWD4 -2 558 Ft
=f 2026.12. 01.
Ref.: MSV4092394463102 54...`;
    expect(rows(text)).toEqual([
      ["expense", "Revolut", 101000, "2026-12-03"],
      ["expense", "KH BIZTOSITAS", 32542, "2026-12-02"],
      ["income", "MINTA JÁNOS PÉTER EG", 550000, "2026-12-01"],
      ["expense", "Facebook", 2558, "2026-12-01"],
    ]);
  });

  it("AC5: K&H nélküli listában az előjel nélküli összeg továbbra is kiadás", () => {
    const txs = parseBankText("Lidl -4 990 Ft\n2026. 12. 05.\nAldi 3 200 Ft\n2026. 12. 04.", NOW);
    expect(txs.map((t) => t.kind)).toEqual(["expense", "expense"]);
  });
});
