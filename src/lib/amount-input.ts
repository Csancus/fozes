/**
 * Hármas tagolás Ft-összeg beviteli mezőhöz (mentéskor a szerver eltávolítja a szóközöket).
 * A végén álló 1–2 jegyű tizedes részt (",00", ".5", "4,99 Ft") levágja, különben beillesztéskor
 * a tizedesvessző eltűnne és az összeg 100-szorosa lenne ("12 345,00 Ft" → 1 234 500).
 * Ezres pont ("1.234") nem tizedes: ott 3 jegy jön utána, az megmarad.
 */
export function groupDigits(s: string): string {
  const d = s.replace(/[.,]\d{1,2}\s*(?:Ft|HUF)?\s*$/i, "").replace(/\D/g, "");
  return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";
}

/**
 * Story 11.1 – deviza-összeg beviteli mező: ezres tagolás + legfeljebb 2 tizedes (vesszővel).
 * Forintnál a groupDigits-et használja (ott nincs tizedes).
 */
export function formatAmountInput(s: string, currency: string): string {
  if (!currency || currency === "HUF") return groupDigits(s);
  const clean = s.replace(/[^\d.,]/g, "");
  const m = clean.match(/^(.*?)([.,])(\d{0,2})$/);
  // A végén álló , / . + 0–2 jegy tizedes; ha 3 jegy jön utána, az ezres tagolás.
  if (m && !/[.,]/.test(m[1]) && m[1] !== "") {
    const int = m[1].replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return `${int},${m[3]}`;
  }
  const d = clean.replace(/\D/g, "");
  return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";
}
