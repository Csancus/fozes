import { NextResponse } from "next/server";
import { refreshRates } from "@/lib/fx";

// Story 11.1 – heti árfolyam-frissítés: az MNB hivatalos középárfolyamai az utolsó
// 30 napra a Redis "fx:rates" kulcsába. (A repóban lévő alap-lista ~1 évet fed le;
// a mentésnél hiányzó napot a rendszer magától is letölti, ez csak előre feltölt.)
export const maxDuration = 30;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const days = Math.min(400, Math.max(1, Number(new URL(req.url).searchParams.get("napok")) || 30));
  try {
    const r = await refreshRates(days);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 502 });
  }
}
