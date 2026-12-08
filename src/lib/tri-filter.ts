// Story 10.19 – háromállású szűrő-chip: üres → csak ez („in”) → kizárva („out”) → üres.
export type TriState = "in" | "out";
export type TriFilter = ReadonlyMap<string, TriState>;

/** A chip következő állapota (új Map-et ad vissza). */
export function cycleTri(f: TriFilter, id: string): Map<string, TriState> {
  const next = new Map(f);
  const cur = f.get(id);
  if (!cur) next.set(id, "in");
  else if (cur === "in") next.set(id, "out");
  else next.delete(id);
  return next;
}

/**
 * Átengedi-e a tételt: ha van „csak ez” chip, a tétel értékének azok közt kell lennie;
 * a kizárt értékű tétel kiesik. Az érték nélküli tételt a kizárás nem érinti.
 */
export function passesTri(f: TriFilter, id: string | null | undefined): boolean {
  if (f.size === 0) return true;
  let hasIn = false;
  for (const s of f.values()) if (s === "in") { hasIn = true; break; }
  if (hasIn && !(id && f.get(id) === "in")) return false;
  if (id && f.get(id) === "out") return false;
  return true;
}

/** Igen/nem jellemzőre (pl. adó): „in” = csak ilyen, „out” = ilyen nélkül. */
export function passesFlag(state: TriState | undefined, value: boolean | undefined): boolean {
  if (state === "in") return !!value;
  if (state === "out") return !value;
  return true;
}
