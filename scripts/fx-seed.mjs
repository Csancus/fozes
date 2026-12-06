// Story 11.1 – MNB középárfolyam alap-lista (src/data/fx-rates.json) generálása.
// Futtatás: node scripts/fx-seed.mjs [napok=400]
import { writeFileSync } from "node:fs";

const days = Number(process.argv[2] ?? 400);
const CURRS = ["EUR", "CZK", "USD", "GBP"];
const end = new Date();
const start = new Date(end.getTime() - days * 86400000);
const ymd = (d) => d.toISOString().slice(0, 10);

const body =
  '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  `<GetExchangeRates xmlns="http://www.mnb.hu/webservices/"><startDate>${ymd(start)}</startDate><endDate>${ymd(end)}</endDate>` +
  `<currencyNames>${CURRS.join(",")}</currencyNames></GetExchangeRates></soap:Body></soap:Envelope>`;

const res = await fetch("http://www.mnb.hu/arfolyamok.asmx", {
  method: "POST",
  headers: {
    "Content-Type": "text/xml; charset=utf-8",
    SOAPAction: '"http://www.mnb.hu/webservices/MNBArfolyamServiceSoap/GetExchangeRates"',
  },
  body,
});
const xml = (await res.text()).replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const out = Object.fromEntries(CURRS.map((c) => [c, {}]));
for (const dm of xml.matchAll(/<Day date="(\d{4}-\d{2}-\d{2})">([\s\S]*?)<\/Day>/g)) {
  for (const rm of dm[2].matchAll(/<Rate unit="(\d+)" curr="([A-Z]{3})">([\d.,]+)<\/Rate>/g)) {
    if (!out[rm[2]]) continue;
    out[rm[2]][dm[1]] = Math.round((Number(rm[3].replace(",", ".")) / Number(rm[1])) * 10000) / 10000;
  }
}
for (const c of CURRS) {
  out[c] = Object.fromEntries(Object.entries(out[c]).sort(([a], [b]) => a.localeCompare(b)));
}
writeFileSync(new URL("../src/data/fx-rates.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(CURRS.map((c) => `${c}: ${Object.keys(out[c]).length} nap`).join(", "));
