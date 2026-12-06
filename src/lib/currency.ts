// Story 11.1 – pénznemek és tiszta (kliensen is futtatható) deviza-segédek.
// A szerveres rész (MNB-letöltés, Redis, alap-lista) a src/lib/fx.ts-ben van.

export const CURRENCIES = ["HUF", "EUR", "CZK", "USD", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];
export type ForeignCurrency = Exclude<Currency, "HUF">;
export const FOREIGN_CURRENCIES: ForeignCurrency[] = ["EUR", "CZK", "USD", "GBP"];

export const CURRENCY_LABEL: Record<Currency, string> = {
  HUF: "Ft",
  EUR: "EUR",
  CZK: "CZK",
  USD: "USD",
  GBP: "GBP",
};

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

export function toCurrency(v: unknown): Currency {
  return isCurrency(v) ? v : "HUF";
}

/** pénznem → (yyyy-mm-dd → 1 egység ára forintban) */
export type RateTable = Partial<Record<ForeignCurrency, Record<string, number>>>;


/** Helyi (Budapest) naptári nap yyyy-mm-dd alakban egy ms időbélyegből. */
export function ymdOf(ms: number): string {
  // A tételek dátuma déli 12-re van téve (parseDate), így a helyi dátum stabil.
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(ymd: string, n: number): string {
  const d = new Date(ymd + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Az MNB GetExchangeRates válaszának feldolgozása (a belső XML escape-elve érkezik). */
export function parseMnbXml(xml: string): RateTable {
  const inner = xml
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
  const out: RateTable = {};
  const dayRe = /<Day date="(\d{4}-\d{2}-\d{2})">([\s\S]*?)<\/Day>/g;
  const rateRe = /<Rate unit="(\d+)" curr="([A-Z]{3})">([\d.,]+)<\/Rate>/g;
  for (const dm of inner.matchAll(dayRe)) {
    const date = dm[1];
    for (const rm of dm[2].matchAll(rateRe)) {
      const cur = rm[2] as ForeignCurrency;
      if (!FOREIGN_CURRENCIES.includes(cur)) continue;
      const unit = Number(rm[1]) || 1;
      const v = Number(rm[3].replace(",", "."));
      if (!Number.isFinite(v) || v <= 0) continue;
      (out[cur] ??= {})[date] = Math.round((v / unit) * 10000) / 10000;
    }
  }
  return out;
}

export function mnbRequestBody(start: string, end: string, currs: string[]): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
    '<GetExchangeRates xmlns="http://www.mnb.hu/webservices/">' +
    `<startDate>${start}</startDate><endDate>${end}</endDate>` +
    `<currencyNames>${currs.join(",")}</currencyNames>` +
    "</GetExchangeRates></soap:Body></soap:Envelope>"
  );
}

export function mergeRates(...tables: (RateTable | null | undefined)[]): RateTable {
  const out: RateTable = {};
  for (const t of tables) {
    if (!t) continue;
    for (const cur of FOREIGN_CURRENCIES) {
      const src = t[cur];
      if (src) out[cur] = { ...(out[cur] ?? {}), ...src };
    }
  }
  return out;
}

/**
 * Árfolyam egy napra: ha aznap nincs jegyzés (hétvége, ünnep), a legutóbbi korábbi
 * jegyzés (max. 10 nap vissza). Ha a nap a táblázat utolsó jegyzése UTÁN van (pl. ma
 * még nincs jegyzés, vagy jövőbeli tervezett tétel), a legutolsó ismert árfolyam.
 */
export function lookupRate(table: RateTable, cur: ForeignCurrency, ymd: string): number | null {
  const t = table[cur];
  if (!t) return null;
  for (let i = 0; i <= 10; i++) {
    const v = t[addDays(ymd, -i)];
    if (v) return v;
  }
  const dates = Object.keys(t).sort();
  const last = dates[dates.length - 1];
  if (last && last < ymd) return t[last];
  return null;
}

// ---------- Megjelenítés ----------

const huf = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 0 });

export function formatForeign(amount: number, cur: Currency): string {
  const f = new Intl.NumberFormat("hu-HU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${f} ${CURRENCY_LABEL[cur]}`;
}

/** „300 CZK” – csak deviza-tételnél, különben null. */
export function originalLabel(e: {
  currency?: Currency | null;
  originalAmount?: number | null;
}): string | null {
  if (!e.currency || e.currency === "HUF" || e.originalAmount == null) return null;
  return formatForeign(e.originalAmount, e.currency);
}

export function formatHuf(n: number): string {
  return `${huf.format(Math.round(n))} Ft`;
}

/** Deviza-összeg beolvasása szövegből ("12,50", "1 234.5", "1.234,56"). */
export function parseMoney(v: string): number {
  let s = String(v).replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  const lastSep = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  if (lastSep >= 0) {
    const dec = s.slice(lastSep + 1);
    const int = s.slice(0, lastSep).replace(/[.,]/g, "");
    // 3 jegy a szeparátor után és nincs másik → ezres tagolás ("1.234")
    if (dec.length === 3 && !/[.,]/.test(s.slice(0, lastSep))) s = int + dec;
    else s = `${int}.${dec}`;
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
