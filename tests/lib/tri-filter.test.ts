import { describe, expect, it } from "vitest";
import { cycleTri, passesFlag, passesTri, type TriState } from "@/lib/tri-filter";

describe("Story 10.19 – szűrés kizárással", () => {
  it("AC1: a chip körbejár: üres → csak ez → kizárva → üres", () => {
    let f: Map<string, TriState> = new Map();
    f = cycleTri(f, "ado");
    expect(f.get("ado")).toBe("in");
    f = cycleTri(f, "ado");
    expect(f.get("ado")).toBe("out");
    f = cycleTri(f, "ado");
    expect(f.has("ado")).toBe(false);
  });

  it("AC2: kizárt érték kiesik, a többi és az érték nélküli marad", () => {
    const f = new Map<string, TriState>([["ado", "out"]]);
    expect(passesTri(f, "ado")).toBe(false);
    expect(passesTri(f, "kaja")).toBe(true);
    expect(passesTri(f, null)).toBe(true);
  });

  it("AC2: több kizárás együtt", () => {
    const f = new Map<string, TriState>([["ado", "out"], ["hitel", "out"]]);
    expect(["ado", "hitel", "kaja"].filter((id) => passesTri(f, id))).toEqual(["kaja"]);
  });

  it("AC3: a „csak ez” a régi viselkedés; kizárással együtt is működik", () => {
    const only = new Map<string, TriState>([["kaja", "in"], ["auto", "in"]]);
    expect(["kaja", "auto", "ado"].filter((id) => passesTri(only, id))).toEqual(["kaja", "auto"]);
    expect(passesTri(only, null)).toBe(false);
    const mixed = new Map<string, TriState>([["kaja", "in"], ["ado", "out"]]);
    expect(["kaja", "ado", "auto"].filter((id) => passesTri(mixed, id))).toEqual(["kaja"]);
    expect(passesTri(new Map(), "x")).toBe(true);
  });

  it("AC4: adó-jelző: csak adó / adó nélkül / mind", () => {
    expect(passesFlag("in", true)).toBe(true);
    expect(passesFlag("in", false)).toBe(false);
    expect(passesFlag("out", true)).toBe(false);
    expect(passesFlag("out", undefined)).toBe(true);
    expect(passesFlag(undefined, true)).toBe(true);
  });
});
