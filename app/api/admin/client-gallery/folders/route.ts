import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { driveProblem } from "@/lib/gallery/drive";
import { clientFolderChoices } from "@/lib/gallery/server";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";

export const dynamic = "force-dynamic";

/** Owner only: the family folders in OneDrive → Tiny Humans/Clients ("Change folder" on a family's card). */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isMicrosoftConfigured()) return NextResponse.json({ error: "The website can't reach OneDrive here (no Microsoft settings)." }, { status: 503 });
  try {
    return NextResponse.json({ folders: await clientFolderChoices() });
  } catch (err) {
    log.error("admin.client-gallery", "Couldn't list client folders", { error: err as Error });
    return NextResponse.json({ error: driveProblem(err) }, { status: 502 });
  }
}
