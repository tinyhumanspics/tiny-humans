import { NextResponse } from "next/server";
import { signedIn } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { getLead, isLeadFilter, listLeads } from "@/lib/leads/server";
import type { Lead } from "@/lib/leads/types";
import { log } from "@/lib/log";
import { sweepDeposits } from "@/lib/deposit/flow";
import { sweepDueDeposits } from "@/lib/due-date/server";
import { scheduleWaiverFiles } from "@/lib/waiver/files";

export const dynamic = "force-dynamic";

/**
 * Owner area. GET ?status=all|confirmed|cancelled|…&offset=0  or  ?reference=TH-… Someone the owner added gets
 * "Editing" as their own list ("To edit"), and their families marked mine (owner, Dec 18).
 */
export async function GET(req: Request) {
  const who = await signedIn();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = who.person?.id ?? null;
  const mark = (l: Lead): Lead => (l.editor && me ? { ...l, editor: { ...l.editor, mine: l.editor.id === me } } : l);
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet, so there are no leads to show." }, { status: 503 });
  const url = new URL(req.url);
  try {
    const reference = url.searchParams.get("reference");
    if (reference) {
      const lead = await getLead(reference);
      return lead ? NextResponse.json({ lead: mark(lead) }) : NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }
    // holds whose 30 minutes ran out are settled first (time freed, family + studio emailed), so the list is current
    await sweepDeposits(new Date(), 20);
    await sweepDueDeposits(new Date(), 20);
    // signed waivers that aren't in OneDrive yet (owner, Dec 29), after the page has its list
    scheduleWaiverFiles();
    const status = url.searchParams.get("status") ?? "all";
    if (!isLeadFilter(status)) return NextResponse.json({ error: "Unknown filter." }, { status: 400 });
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
    const list = await listLeads(status, 50, offset, me);
    return NextResponse.json({ ...list, leads: list.leads.map(mark) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    log.error("admin.leads", "Could not load leads", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load leads. Please try again." }, { status: 500 });
  }
}
