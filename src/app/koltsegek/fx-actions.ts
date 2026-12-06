"use server";

import { requireUser } from "@/lib/auth";
import { getRateFor, isCurrency } from "@/lib/fx";

// Story 11.1 – élő Ft-előnézet a rögzítő űrlapokhoz: árfolyam egy pénznemre és napra.
export async function fxRateAction(currency: string, ymd: string): Promise<number | null> {
  await requireUser();
  if (!isCurrency(currency) || currency === "HUF") return 1;
  const t = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd + "T12:00:00" : Date.now()).getTime();
  return getRateFor(currency, isNaN(t) ? Date.now() : t);
}
