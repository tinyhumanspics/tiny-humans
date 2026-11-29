import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { log } from "@/lib/log";
import { CATALOG_TAG, getAdminCatalog, refreshCatalogSnapshot, saveQuickPrices } from "@/lib/pricing/server";
import { quickPricesSchema } from "@/lib/pricing/validation";

export const dynamic = "force-dynamic";

/** Owner only (owner, Nov 28): save several bundles' price, length and photos at once, from "Quick changes". */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503 });
  const p = quickPricesSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Check the prices." }, { status: 400 });
  try {
    const count = await saveQuickPrices(p.data.bundles);
    try { revalidateTag(CATALOG_TAG, { expire: 0 }); } catch { /* outside a request */ }
    await refreshCatalogSnapshot();
    return NextResponse.json({ bundles: await getAdminCatalog(), count });
  } catch (err) {
    log.error("admin.pricing", "Quick price changes failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't save the changes. Please try again." }, { status: 500 });
  }
}
