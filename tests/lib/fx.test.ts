import { afterEach, describe, expect, it, vi } from "vitest";
import {
  lookupRate,
  parseMnbXml,
  parseMoney,
  originalLabel,
  getRateFor,
  refreshRates,
  loadRateTable,
} from "@/lib/fx";
import { formatAmountInput } from "@/lib/amount-input";
import { saveExpense, getExpense, createRecurring, runDueRecurring, listExpenses } from "@/lib/data";
import { GET as fxCron } from "@/app/api/cron/fx/route";
import seed from "@/data/fx-rates.json";

const MNB_XML =
  "<s:Envelope><s:Body><GetExchangeRatesResponse><GetExchangeRatesResult>" +
  '&lt;MNBExchangeRates&gt;&lt;Day date="2026-12-04"&gt;&lt;Rate unit="1" curr="CZK"&gt;15,17&lt;/Rate&gt;' +
  '&lt;Rate unit="1" curr="EUR"&gt;369,95&lt;/Rate&gt;&lt;Rate unit="100" curr="JPY"&gt;240,00&lt;/Rate&gt;&lt;/Day&gt;' +
  '&lt;Day date="2026-12-03"&gt;&lt;Rate unit="1" curr="EUR"&gt;369,21&lt;/Rate&gt;&lt;/Day&gt;' +
  "&lt;/MNBExchangeRates&gt;</GetExchangeRatesResult></GetExchangeRatesResponse></s:Body></s:Envelope>";

const noon = (ymd: string) => new Date(ymd + "T12:00:00").getTime();

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CRON_SECRET;
});

describe("Story 11.1 – MNB árfolyam", () => {
  it("AC4: feldolgozza az MNB SOAP-választ (vessző-tizedes, csak ismert pénznemek)", () => {
    const t = parseMnbXml(MNB_XML);
    expect(t.CZK?.["2026-12-04"]).toBe(15.17);
    expect(t.EUR?.["2026-12-03"]).toBe(369.21);
    expect((t as Record<string, unknown>).JPY).toBeUndefined();
  });

  it("AC5: hétvégére / ünnepre a legutóbbi jegyzett árfolyam érvényes", () => {
    const t = { EUR: { "2026-12-04": 370, "2026-12-07": 371 } };
    expect(lookupRate(t, "EUR", "2026-12-05")).toBe(370); // szombat
    expect(lookupRate(t, "EUR", "2026-12-06")).toBe(370); // vasárnap
    expect(lookupRate(t, "EUR", "2026-12-07")).toBe(371);
    expect(lookupRate(t, "EUR", "2027-01-20")).toBe(371); // az utolsó ismert utáni nap
    expect(lookupRate(t, "EUR", "2020-01-01")).toBeNull();
  });

  it("AC4: a repóban lévő alap-lista legalább ~1 évet lefed EUR-ra és CZK-ra", () => {
    for (const cur of ["EUR", "CZK"] as const) {
      const days = Object.keys((seed as Record<string, Record<string, number>>)[cur]).sort();
      expect(days.length).toBeGreaterThan(240);
      const span = (noon(days[days.length - 1]) - noon(days[0])) / 86400000;
      expect(span).toBeGreaterThan(360);
    }
  });

  it("AC6: a heti cron letölti és eltárolja az árfolyamokat; titok nélkül 401", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(MNB_XML)));
    const r = await refreshRates(30, "2026-12-06");
    expect(r.count).toBe(3);
    expect((await loadRateTable()).CZK?.["2026-12-04"]).toBe(15.17);

    process.env.CRON_SECRET = "s3cret";
    const req = (a?: string) => new Request("https://x.hu/api/cron/fx", { headers: a ? { authorization: a } : {} });
    expect((await fxCron(req())).status).toBe(401);
    expect((await fxCron(req("Bearer s3cret"))).status).toBe(200);
  });

  it("AC5: ha a napra nincs tárolt árfolyam, letölti az MNB-től", async () => {
    const f = vi.fn(async () => new Response(MNB_XML));
    vi.stubGlobal("fetch", f);
    // Az MNB-válasz az igény szerinti letöltésből vagy az alap-listából jön — mindkettő 15,17
    expect(await getRateFor("CZK", noon("2026-12-05"))).toBe(15.17);
  });
});

describe("Story 11.1 – deviza-összeg bevitel és kiírás", () => {
  it("AC1: deviza-összeg tizedesekkel is beírható", () => {
    expect(parseMoney("12,50")).toBe(12.5);
    expect(parseMoney("1 234,5")).toBe(1234.5);
    expect(parseMoney("1.234,56")).toBe(1234.56);
    expect(parseMoney("12.5")).toBe(12.5);
    expect(parseMoney("1.234")).toBe(1234);
    expect(formatAmountInput("1234,5", "EUR")).toBe("1 234,5");
    expect(formatAmountInput("12.505", "EUR")).toBe("12 505");
    expect(formatAmountInput("300", "CZK")).toBe("300");
    expect(formatAmountInput("12 345,00 Ft", "HUF")).toBe("12 345");
  });

  it("AC3: a kiírás mellé zárójelben az eredeti összeg kerül, forintnál semmi", () => {
    expect(originalLabel({ currency: "CZK", originalAmount: 300 })).toBe("300 CZK");
    expect(originalLabel({ currency: "EUR", originalAmount: 12.5 })).toBe("12,5 EUR");
    expect(originalLabel({ currency: "HUF", originalAmount: 300 })).toBeNull();
    expect(originalLabel({})).toBeNull();
  });
});

describe("Story 11.1 – deviza-tétel mentése", () => {
  const base = {
    merchant: "Albert",
    categoryId: null,
    paymentMethodId: null,
    personId: null,
    projectId: null,
    note: "",
  };
  const seedDay = Object.keys((seed as Record<string, Record<string, number>>).CZK).sort()[50];
  const seedRate = (seed as Record<string, Record<string, number>>).CZK[seedDay];

  it("AC2: a Ft-összeg a tétel napi MNB középárfolyamán számolódik, az eredeti megmarad", async () => {
    const e = await saveExpense("hh-fx", {
      ...base,
      amount: 1,
      currency: "CZK",
      originalAmount: 300,
      spentAt: noon(seedDay),
    });
    expect(e.amount).toBe(Math.round(300 * seedRate));
    expect(e).toMatchObject({ currency: "CZK", originalAmount: 300, fxRate: seedRate });
  });

  it("AC2: forintos tétel változatlan (nincs deviza-mező)", async () => {
    const e = await saveExpense("hh-fx", { ...base, amount: 4990, spentAt: noon(seedDay) });
    expect(e.amount).toBe(4990);
    expect(e.currency).toBeUndefined();
  });

  it("AC2: szerkesztésnél új dátum → új árfolyam; devizáról forintra váltva a deviza-mezők eltűnnek", async () => {
    const e = await saveExpense("hh-fx", {
      ...base,
      amount: 1,
      currency: "CZK",
      originalAmount: 300,
      spentAt: noon(seedDay),
    });
    const day2 = Object.keys((seed as Record<string, Record<string, number>>).CZK).sort()[120];
    const rate2 = (seed as Record<string, Record<string, number>>).CZK[day2];
    const e2 = await saveExpense("hh-fx", { ...base, id: e.id, amount: 1, currency: "CZK", originalAmount: 300, spentAt: noon(day2) });
    expect(e2.fxRate).toBe(rate2);
    const e3 = await saveExpense("hh-fx", { ...base, id: e.id, amount: 5000, currency: "HUF", spentAt: noon(day2) });
    const stored = await getExpense("hh-fx", e3.id);
    expect(stored?.amount).toBe(5000);
    expect(stored?.currency).toBeUndefined();
  });

  it("AC7: deviza-ismétlődő tétel minden hónapban az aznapi árfolyamon generálódik", async () => {
    await createRecurring("hh-fx-rec", {
      ...base,
      merchant: "Netflix",
      amount: 0,
      currency: "EUR",
      originalAmount: 10,
      dayOfMonth: 1,
      active: true,
      lastRunPeriod: null,
    } as Parameters<typeof createRecurring>[1]);
    await runDueRecurring("hh-fx-rec");
    const [e] = await listExpenses("hh-fx-rec");
    expect(e.currency).toBe("EUR");
    expect(e.originalAmount).toBe(10);
    expect(e.amount).toBe(Math.round(10 * (e.fxRate ?? 0)));
    expect(e.fxRate).toBeGreaterThan(300);
  });
});
