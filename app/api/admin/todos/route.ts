import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { log } from "@/lib/log";
import { addOwnTodo, getTodos, removeOwnTodo, setTodoDone } from "@/lib/todo/server";
import type { TodoCalendar, TodoSaved } from "@/lib/todo/types";

export const dynamic = "force-dynamic";

const ownTitle = z.string().trim().min(1, "Write what to do.").max(140, "Keep it under 140 characters.");
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    title: ownTitle,
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.").nullable().default(null),
  }),
  z.object({ action: z.literal("done"), key: z.string().min(3).max(200), title: z.string().max(300), done: z.boolean() }),
  z.object({ action: z.literal("remove"), id: z.string().uuid() }),
]);

const notReady = () => NextResponse.json({ error: "The database isn't connected yet, so there's no To do list." }, { status: 503 });

/** Owner only: the To do list (worked out fresh each time). */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return notReady();
  try {
    return NextResponse.json(await getTodos(), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    log.error("admin.todos", "Could not load the To do list", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load your To do list. Please try again." }, { status: 500 });
  }
}

/**
 * Owner only: tick a to-do or put it back, add your own, or delete your own. Returns the fresh list; after an add with a
 * day, also whether it went in the Outlook calendar.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return notReady();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the details." }, { status: 400 });
  const input = parsed.data;
  try {
    let calendar: TodoCalendar | null = null;
    if (input.action === "add") calendar = await addOwnTodo(input.title, input.dueOn, input.dueTime);
    else if (input.action === "done") await setTodoDone(input.key, input.title, input.done);
    else await removeOwnTodo(input.id);
    const saved: TodoSaved = { ...(await getTodos()), ...(calendar ? { calendar } : {}) };
    return NextResponse.json(saved);
  } catch (err) {
    log.error("admin.todos", "Could not save the To do list", { error: err as Error });
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 });
  }
}
