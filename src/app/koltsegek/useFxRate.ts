"use client";

import { useEffect, useState } from "react";
import { fxRateAction } from "./fx-actions";

// Story 11.1 – árfolyam (Ft / 1 egység) egy pénznemre és napra, kliens-gyorsítótárral.
const cache = new Map<string, number | null>();

export function useFxRate(currency: string, ymd: string): number | null {
  const k = `${currency}|${ymd}`;
  const [rate, setRate] = useState<number | null>(currency === "HUF" ? 1 : cache.get(k) ?? null);
  useEffect(() => {
    if (currency === "HUF") {
      setRate(1);
      return;
    }
    if (cache.has(k)) {
      setRate(cache.get(k) ?? null);
      return;
    }
    let alive = true;
    setRate(null);
    fxRateAction(currency, ymd)
      .then((r) => {
        cache.set(k, r);
        if (alive) setRate(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currency, ymd, k]);
  return rate;
}

/** Több (pénznem, nap) pár árfolyama egyszerre — táblás rögzítéshez. Kulcs: "EUR|2026-12-01". */
export function useFxRateMap(pairs: { currency: string; ymd: string }[]): Record<string, number | null> {
  const keys = Array.from(
    new Set(pairs.filter((p) => p.currency && p.currency !== "HUF").map((p) => `${p.currency}|${p.ymd}`))
  ).sort();
  const sig = keys.join(",");
  const [, bump] = useState(0);
  useEffect(() => {
    let alive = true;
    const missing = keys.filter((k) => !cache.has(k));
    if (!missing.length) return;
    Promise.all(
      missing.map((k) => {
        const [c, d] = k.split("|");
        return fxRateAction(c, d)
          .then((r) => cache.set(k, r))
          .catch(() => {});
      })
    ).then(() => alive && bump((n) => n + 1));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const out: Record<string, number | null> = {};
  for (const k of keys) out[k] = cache.get(k) ?? null;
  return out;
}
