import "server-only";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { log } from "@/lib/log";
import { familyLinkView } from "./family";
import type { FamilyLinkView } from "./types";

/** The family link page's view; without a database (or on a failure) the link reads as off, never an error page. */
export async function linkViewOf(token: string): Promise<FamilyLinkView> {
  if (!isDatabaseConfigured()) return { state: "off" };
  try {
    return await familyLinkView(token);
  } catch (err) {
    if (!isMissingTable(err)) log.error("gallery.link", "Family link failed", { error: err as Error });
    return { state: "off" };
  }
}
