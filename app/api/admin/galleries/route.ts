import { NextResponse } from "next/server";
import { signedIn } from "@/lib/admin/auth";
import { galleryBoard } from "@/lib/gallery/board";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * /admin → Families → Galleries (owner, Dec 19): every family's gallery, sorted by what's next. Someone the owner added
 * sees only the families they edit.
 */
export async function GET() {
  const who = await signedIn();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    return NextResponse.json(await galleryBoard(who.person?.id ?? null), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    log.error("admin.galleries", "Could not load the galleries", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load the galleries. Please try again." }, { status: 500 });
  }
}
