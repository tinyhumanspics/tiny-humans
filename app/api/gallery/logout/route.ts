import { NextResponse } from "next/server";
import { endSession } from "@/lib/gallery/auth";
import { NO_STORE } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/** "Sign out" on /gallery. */
export async function POST() {
  const out = NextResponse.json({ ok: true }, { headers: NO_STORE });
  endSession(out);
  return out;
}
