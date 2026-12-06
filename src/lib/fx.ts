// Story 11.1 – Deviza-tételek: pénznemek, MNB hivatalos középárfolyam, átszámítás forintra.
//
// Forrás: az MNB árfolyam-webszolgáltatása (SOAP, ingyenes, kulcs nélkül). Az MNB csak
// munkanapokon jegyez: hétvégére/ünnepnapra a legutóbbi jegyzett árfolyam érvényes.
//
// Tárolás két rétegben:
//  - src/data/fx-rates.json: a repóba tett alap-lista (scripts/fx-seed.mjs generálja, ~1 év);
//  - Redis "fx:rates" kulcs: a heti cron (/api/cron/fx) és az igény szerinti letöltés frissíti.
// Lekérdezéskor a kettő össze van fésülve (a Redis nyer).

import seed from "@/data/fx-rates.json";

export * from "./currency";
import {
  FOREIGN_CURRENCIES,
  addDays,
  lookupRate,
  mergeRates,
  mnbRequestBody,
  parseMnbXml,
  ymdOf,
  type ForeignCurrency,
  type RateTable,
} from "./currency";

const REDIS_KEY = "fx:rates";
const MNB_URL = "http://www.mnb.hu/arfolyamok.asmx";

/** Árfolyamok letöltése az MNB-től egy dátum-tartományra (mindkét vég benne van). */
export async function fetchMnbRates(
  start: string,
  end: string,
  currs: ForeignCurrency[] = FOREIGN_CURRENCIES
): Promise<RateTable> {
  const res = await fetch(MNB_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: '"http://www.mnb.hu/webservices/MNBArfolyamServiceSoap/GetExchangeRates"',
    },
    body: mnbRequestBody(start, end, currs),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`MNB HTTP ${res.status}`);
  return parseMnbXml(await res.text());
}

// ---------- Redis + alap-lista ----------

async function redisClient() {
  const { redis } = await import("@/lib/redis");
  return redis;
}

export async function loadRateTable(): Promise<RateTable> {
  const redis = await redisClient();
  const stored = await redis.get<RateTable>(REDIS_KEY);
  return mergeRates(seed as RateTable, stored);
}

export async function storeRates(fresh: RateTable): Promise<number> {
  const redis = await redisClient();
  const stored = (await redis.get<RateTable>(REDIS_KEY)) ?? {};
  const merged = mergeRates(stored, fresh);
  await redis.set(REDIS_KEY, merged);
  let n = 0;
  for (const cur of FOREIGN_CURRENCIES) n += Object.keys(fresh[cur] ?? {}).length;
  return n;
}

/** Frissítés az MNB-től: az utolsó `days` nap árfolyamai a Redisbe. A cron hívja. */
export async function refreshRates(days = 30, today = ymdOf(Date.now())) {
  const fresh = await fetchMnbRates(addDays(today, -days), today);
  const count = await storeRates(fresh);
  return { count, from: addDays(today, -days), to: today };
}

/**
 * Egy tételre használt árfolyam. Előbb a tárolt adatokból; ha a napra nincs pontos
 * jegyzés a környéken (pl. a cron még nem futott), megpróbálja letölteni az MNB-től.
 */
export async function getRateFor(cur: ForeignCurrency, spentAt: number): Promise<number | null> {
  const ymd = ymdOf(spentAt);
  let table = await loadRateTable();
  const exact = table[cur] ? findRecent(table[cur]!, ymd) : false;
  if (!exact && ymd <= ymdOf(Date.now())) {
    try {
      const fresh = await fetchMnbRates(addDays(ymd, -10), ymd);
      if (Object.keys(fresh).length) {
        await storeRates(fresh);
        table = mergeRates(table, fresh);
      }
    } catch {
      // MNB nem elérhető → marad a legutolsó ismert árfolyam
    }
  }
  return lookupRate(table, cur, ymd);
}

function findRecent(t: Record<string, number>, ymd: string): boolean {
  // Van-e jegyzés a napon vagy az előtte lévő 4 napban (hosszú hétvége is belefér).
  for (let i = 0; i <= 4; i++) if (t[addDays(ymd, -i)]) return true;
  return false;
}

