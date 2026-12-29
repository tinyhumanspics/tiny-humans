import "server-only";
import { and, asc, count, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, notExists, or, sql } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { site } from "@/config/site";
import { DELIVERY_DAY, DONE_DAYS, EMAIL_PROBLEM_DAYS, OWN_TODO_EVENT, SNEAK_PEEK_LOOKBACK_DAYS } from "@/config/todo";
import { comingUp, emailProblemsIn } from "@/lib/admin/dashboard";
import { formatShortDate, formatTimeLabel } from "@/lib/booking/dates";
import { calendarOn } from "@/lib/booking/mode";
import { addDaysKey, graphLocalDateTime, todayInZone, zonedTimeToUtc } from "@/lib/booking/timezone";
import { getDb, isMissingTable } from "@/lib/db/client";
import { bookingCompletions, bookingEmails, bookingRequests, bookings, emailEvents, galleries, galleryPicks, ownerTodos, photoExtraOrders, todoTicks } from "@/lib/db/schema";
import { heldForDeposit, sessionIsOn } from "@/lib/deposit/server";
import { boughtFor } from "@/lib/gallery/family";
import { finishedText } from "@/lib/gallery/limit";
import { log } from "@/lib/log";
import { createCalendarEvent, deleteCalendarEvent } from "@/lib/microsoft/calendar";
import type { ExtraLine } from "@/lib/photo-extras/types";
import { calendarFile } from "./ics";
import { deliveryDue, monthDay, relativeDay } from "./rules";
import type { TodoCalendar, TodoDone, TodoEmailIssue, TodoItem, TodoList } from "./types";

const timeZone = () => bookingRules.timeZone;
const hhmm = (instant: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: timeZone(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
const possessive = (name: string) => `${name.trim()}’s`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A family's folder in Leads (it opens whichever tab they are in). */
const leadHref = (reference: string) => `/admin/leads?lead=${encodeURIComponent(reference)}&tab=all`;
/** The family's gallery screen (owner, Dec 19): where the sneak peek and the delivery are done. */
const galleryHref = (reference: string) => `/admin/galleries/${encodeURIComponent(reference)}`;

/** A table added by a later migration (0069) reads as empty until it exists; anything else is logged and reads as empty. */
const orNone = <T,>(what: string) => (err: unknown): T[] => {
  if (!isMissingTable(err)) log.error("todo", `Could not load ${what}`, { error: err as Error });
  return [];
};

/** Galleries whose picks are in and not delivered yet: what the delivery to-dos and their calendar events come from. */
async function picksIn(reference?: string) {
  return getDb()
    .select({
      bookingId: bookings.id,
      reference: bookings.bookingReference,
      parentName: bookings.parentName,
      bundleName: bookings.packageName,
      picksSentAt: galleries.picksSentAt,
      picks: sql<number>`(select count(*) from ${galleryPicks} where ${galleryPicks.galleryId} = ${galleries.id} and ${galleryPicks.sentAt} is not null)`.mapWith(Number),
      bw: sql<number>`(select count(*) from ${galleryPicks} where ${galleryPicks.galleryId} = ${galleries.id} and ${galleryPicks.sentAt} is not null and ${galleryPicks.bw})`.mapWith(Number),
    })
    .from(galleries)
    .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
    .where(and(eq(galleries.stage, "editing"), isNotNull(galleries.picksSentAt), ne(bookings.status, "cancelled"), reference ? eq(bookings.bookingReference, reference) : undefined))
    .orderBy(asc(galleries.picksSentAt));
}

/** "Deliver Ana’s 8 photos + 1 black and white": what they picked, never the bundle's number (owner, Dec 29). */
const deliverTitle = (p: { parentName: string; picks: number; bw: number }) => `Deliver ${possessive(p.parentName)} ${plural(p.picks, "photo", "photos")}${p.bw ? ` + ${p.bw} black and white` : ""}`;

/**
 * The owner's To do list (owner, Dec 16), worked out from the bookings each time, so a to-do goes away by itself once
 * the work is done (the gallery delivered, the request answered…). A hand tick hides one; the owner's own to-dos sit
 * in "Your own".
 */
export async function getTodos(now = new Date()): Promise<TodoList> {
  const db = getDb();
  const today = todayInZone(timeZone(), now);
  const doneSince = zonedTimeToUtc(addDaysKey(today, 1 - DONE_DAYS), "00:00", timeZone());
  const [upcoming, picks, peeks, requests, unpaid, extras, cleanups, emailProblems, own, ticks, [waiting]] = await Promise.all([
    comingUp(today),
    picksIn().catch(orNone<Awaited<ReturnType<typeof picksIn>>[number]>("picks")),
    // shoot over, no sneak peek yet: no gallery opened on the site and no Pixieset sneak peek email
    db
      .select({ reference: bookings.bookingReference, parentName: bookings.parentName, bundleName: bookings.packageName, date: bookings.sessionDate })
      .from(bookings)
      .leftJoin(galleries, eq(galleries.bookingId, bookings.id))
      .where(
        and(
          sessionIsOn(),
          gte(bookings.sessionDate, addDaysKey(today, -SNEAK_PEEK_LOOKBACK_DAYS)),
          lt(bookings.sessionEnd, now),
          // a full edited gallery skips the sneak peek
          or(isNull(galleries.id), and(eq(galleries.stage, "new"), eq(galleries.fullGallery, false))),
          notExists(db.select({ x: sql`1` }).from(bookingEmails).where(and(eq(bookingEmails.bookingId, bookings.id), inArray(bookingEmails.kind, ["after_session", "gallery_delivered"]), eq(bookingEmails.status, "sent")))),
          notExists(db.select({ x: sql`1` }).from(bookingCompletions).where(eq(bookingCompletions.bookingId, bookings.id))),
        ),
      )
      .orderBy(asc(bookings.sessionStart))
      .catch(orNone<{ reference: string; parentName: string; bundleName: string; date: string }>("shoots without a sneak peek")),
    db
      .select({ id: bookingRequests.id, firstName: bookingRequests.firstName, bundleName: bookingRequests.bundleName, slotDate: bookingRequests.slotDate, slotStart: bookingRequests.slotStart, dueDate: bookingRequests.dueDate, holdUntil: bookingRequests.holdUntil })
      .from(bookingRequests)
      .where(eq(bookingRequests.status, "new"))
      .orderBy(asc(bookingRequests.createdAt))
      .catch(orNone<{ id: string; firstName: string; bundleName: string; slotDate: string | null; slotStart: string | null; dueDate: string | null; holdUntil: Date | null }>("requests")),
    db
      .select({ reference: bookings.bookingReference, parentName: bookings.parentName, bundleName: bookings.packageName, date: bookings.sessionDate, start: bookings.sessionStart })
      .from(bookings)
      .where(heldForDeposit(now))
      .orderBy(asc(bookings.sessionStart)),
    db
      .select({ id: photoExtraOrders.id, reference: bookings.bookingReference, parentName: bookings.parentName, lines: photoExtraOrders.lines, paidAt: photoExtraOrders.paidAt })
      .from(photoExtraOrders)
      .innerJoin(bookings, eq(bookings.id, photoExtraOrders.bookingId))
      .where(and(eq(photoExtraOrders.status, "paid"), isNull(photoExtraOrders.deliveredAt)))
      .orderBy(asc(photoExtraOrders.paidAt))
      .catch(orNone<{ id: string; reference: string; parentName: string; lines: unknown; paidAt: Date | null }>("photo extras")),
    // closed galleries whose folder still has the sneak peek and picks (owner, Dec 19: "remind me to clean up the folder")
    db
      .select({ reference: bookings.bookingReference, parentName: bookings.parentName, closesAt: galleries.closesAt })
      .from(galleries)
      .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
      .where(
        and(
          isNotNull(galleries.deliveredAt),
          isNotNull(galleries.clientFolderId),
          isNull(galleries.cleanedUpAt),
          or(eq(galleries.stage, "closed"), and(eq(galleries.stage, "final"), lte(galleries.closesAt, now))),
          ne(bookings.status, "cancelled"),
        ),
      )
      .orderBy(asc(galleries.closesAt))
      .catch(orNone<{ reference: string; parentName: string; closesAt: Date | null }>("folders to clean up")),
    emailProblemsIn(gte(emailEvents.occurredAt, new Date(now.getTime() - EMAIL_PROBLEM_DAYS * 86_400_000))).catch(orNone<Awaited<ReturnType<typeof emailProblemsIn>>[number]>("email problems")),
    db
      .select()
      .from(ownerTodos)
      .where(or(isNull(ownerTodos.doneAt), gte(ownerTodos.doneAt, doneSince)))
      .orderBy(asc(ownerTodos.dueOn), asc(ownerTodos.createdAt))
      .catch(orNone<typeof ownerTodos.$inferSelect>("your own to-dos")),
    db.select().from(todoTicks).catch(orNone<typeof todoTicks.$inferSelect>("ticks")),
    db.select({ n: count() }).from(bookingRequests).where(eq(bookingRequests.status, "new")).catch(orNone<{ n: number }>("new requests")),
  ]);

  const items: TodoItem[] = [];
  const add = (item: Omit<TodoItem, "calendarHref" | "urgent"> & Partial<Pick<TodoItem, "calendarHref" | "urgent">>) => items.push({ calendarHref: null, urgent: false, ...item });

  for (const p of picks) {
    const picksDay = todayInZone(timeZone(), p.picksSentAt!);
    const w = deliveryDue(picksDay, today);
    add({
      key: `deliver:${p.reference}:${p.picksSentAt!.toISOString()}`,
      kind: "deliver",
      due: w.due,
      title: deliverTitle(p),
      sub: `Picks in ${monthDay(picksDay)} · deliver by ${monthDay(w.due)}`,
      tag: w.tag,
      urgent: w.urgent,
      href: galleryHref(p.reference),
      go: "Open their gallery",
      calendarHref: `/api/admin/todos/calendar?reference=${encodeURIComponent(p.reference)}`,
    });
  }
  for (const s of peeks) {
    add({
      key: `peek:${s.reference}`,
      kind: "peek",
      due: today,
      title: `Send ${possessive(s.parentName)} sneak peek`,
      sub: `Shoot was ${formatShortDate(s.date)} · ${s.bundleName}`,
      tag: `Shoot ${relativeDay(s.date, today).toLowerCase()}`,
      href: galleryHref(s.reference),
      go: "Open their gallery",
    });
  }
  for (const r of requests) {
    const held = r.holdUntil && r.holdUntil > now ? Math.max(1, Math.round((r.holdUntil.getTime() - now.getTime()) / 3_600_000)) : null;
    const when = r.slotDate && r.slotStart ? `${formatShortDate(r.slotDate)} · ${formatTimeLabel(r.slotStart)}` : r.dueDate ? `Due date ${formatShortDate(r.dueDate)}` : null;
    add({
      key: `request:${r.id}`,
      kind: "request",
      due: today,
      title: `Answer ${possessive(r.firstName)} request`,
      sub: [when, r.bundleName].filter(Boolean).join(" · "),
      tag: held ? `Held ${held} h more` : "New",
      urgent: held !== null && held <= 3,
      href: "/admin/requests",
      go: "Open the request",
    });
  }
  for (const b of unpaid) {
    add({
      key: `unpaid:${b.reference}:${b.start.toISOString()}`,
      kind: "unpaid",
      due: b.date <= addDaysKey(today, 1) ? today : b.date,
      title: `${b.parentName} hasn’t paid yet`,
      sub: `Shoot ${formatShortDate(b.date)} · ${formatTimeLabel(hhmm(b.start))} · ${b.bundleName}`,
      tag: `Shoot ${relativeDay(b.date, today).toLowerCase()}`,
      href: `/admin/leads?lead=${encodeURIComponent(b.reference)}&tab=not_paid`,
      go: "Text the pay link",
    });
  }
  for (const s of upcoming) {
    if (s.waiver || s.date > addDaysKey(today, 1)) continue;
    add({
      key: `waiver:${s.reference}:${s.date}`,
      kind: "waiver",
      due: today,
      title: `${possessive(s.parentName)} waiver isn’t signed`,
      sub: `Shoot ${relativeDay(s.date, today).toLowerCase()}, ${formatShortDate(s.date)} · ${formatTimeLabel(s.start)}`,
      tag: relativeDay(s.date, today),
      urgent: s.date === today,
      href: `/admin/shoots/${s.date}`,
      go: "Open the shoot day",
    });
  }
  for (const o of extras) {
    const lines = (Array.isArray(o.lines) ? o.lines : []) as ExtraLine[];
    const photos = lines.filter((l) => l.kind === "extra_photos").reduce((n, l) => n + l.quantity, 0);
    const what = [
      photos ? plural(photos, "extra photo", "extra photos") : null,
      lines.some((l) => l.kind === "full_gallery") ? "full edited gallery" : null,
      lines.some((l) => l.kind === "unedited_files") ? "RAW files" : null,
    ].filter(Boolean);
    // due when the slowest thing they bought was promised
    const paidAt = o.paidAt ?? now;
    const hours = Math.max(0, ...lines.map((l) => (l.delivery?.unit === "days" ? l.delivery.amount * 24 : (l.delivery?.amount ?? 0))));
    const due = todayInZone(timeZone(), new Date(paidAt.getTime() + hours * 3_600_000));
    add({
      key: `extras:${o.id}`,
      kind: "extras",
      due,
      title: `Deliver ${possessive(o.parentName)} ${what.join(" and ") || "photo extras"}`,
      sub: `Photo extras paid ${monthDay(todayInZone(timeZone(), paidAt))}`,
      tag: due < today ? "Late" : `By ${monthDay(due)}`,
      urgent: due < today,
      href: leadHref(o.reference),
      go: "Open Photo extras",
    });
  }
  for (const c of cleanups) {
    const closed = c.closesAt ? todayInZone(timeZone(), c.closesAt) : null;
    add({
      key: `cleanup:${c.reference}`,
      kind: "cleanup",
      // it waits for a free moment, so never "late": today until it's done
      due: closed && closed > today ? closed : today,
      title: `Clean up ${possessive(c.parentName)} folder`,
      sub: `${closed ? `Gallery closed ${monthDay(closed)}` : "Gallery closed"} · keeps Finished pictures`,
      tag: "Gallery closed",
      href: galleryHref(c.reference),
      go: "Open their gallery",
    });
  }
  const ticked = new Map(ticks.map((t) => [t.key, t]));
  // emails that didn't arrive: one line per family with how many and which, not a to-do each; Delete hides what came
  // before it, a new problem shows again (owner, Dec 16)
  const emailIssues = new Map<string, TodoEmailIssue>();
  for (const e of emailProblems) {
    const key = `email:${e.reference ?? e.email}`.slice(0, 200);
    const deleted = ticked.get(key);
    if (deleted && new Date(e.at) <= deleted.tickedAt) continue;
    const emailName = e.emailName.charAt(0).toUpperCase() + e.emailName.slice(1);
    const seen = emailIssues.get(key);
    if (seen) {
      seen.count += 1;
      if (!seen.emails.includes(emailName)) seen.emails.push(emailName);
    } else emailIssues.set(key, { key, who: e.name ?? e.email, count: 1, emails: [emailName], href: e.reference ? leadHref(e.reference) : null });
  }

  const open = items.filter((i) => !ticked.has(i.key));
  for (const t of own.filter((t) => !t.doneAt)) {
    open.push({
      key: `own:${t.id}`,
      kind: "own",
      due: t.dueOn,
      title: t.title,
      sub: t.dueOn && t.dueTime ? `Added by you · ${formatTimeLabel(t.dueTime)}` : "Added by you",
      tag: t.dueOn && t.dueOn < today ? `Was due ${monthDay(t.dueOn)}` : "",
      urgent: Boolean(t.dueOn && t.dueOn <= today),
      href: null,
      go: null,
      calendarHref: null,
      inCalendar: Boolean(t.calendarEventId),
    });
  }
  const done: TodoDone[] = [
    ...ticks.filter((t) => t.tickedAt >= doneSince && !t.key.startsWith("email:")).map((t) => ({ key: t.key, title: t.title, at: t.tickedAt })),
    ...own.filter((t) => t.doneAt).map((t) => ({ key: `own:${t.id}`, title: t.title, at: t.doneAt! })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map(({ key, title, at }) => ({ key, title, day: todayInZone(timeZone(), at) }));

  return { today, upcoming, items: open, done, emailIssues: [...emailIssues.values()], newRequests: Number(waiting?.n ?? 0) };
}

/** "HH:MM" + minutes, carried into the next day when it passes midnight. */
function later(day: string, time: string, minutes: number): { day: string; time: string } {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { day: total >= 1440 ? addDaysKey(day, 1) : day, time: `${pad(Math.floor((total % 1440) / 60))}:${pad(total % 60)}` };
}

/** Its event in the Outlook calendar (see OWN_TODO_EVENT); returns the event id. */
async function putInCalendar(t: { id: string; title: string; dueOn: string; dueTime: string | null }): Promise<string> {
  const start = t.dueTime ?? OWN_TODO_EVENT.defaultTime;
  const end = later(t.dueOn, start, OWN_TODO_EVENT.minutes);
  const { id } = await createCalendarEvent({
    subject: `To do: ${t.title}`,
    bodyHtml: `<p>Your own to-do, from the To do list in the owner area.</p><p><a href="${site.url.replace(/\/$/, "")}/admin/todo">Open To do</a></p>`,
    start: graphLocalDateTime(t.dueOn, start),
    end: graphLocalDateTime(end.day, end.time),
    timeZone: bookingRules.graphTimeZone,
    location: "",
    transactionId: `todo-${t.id}-${Date.now()}`,
    reminder: { showAs: "free", minutesBefore: OWN_TODO_EVENT.alertMinutesBefore, what: "adding a to-do" },
  });
  return id;
}

/** Puts an own to-do in the calendar and keeps its event id. Never throws: the to-do stays either way. */
async function calendarFor(t: { id: string; title: string; dueOn: string; dueTime: string | null }): Promise<TodoCalendar> {
  if (!calendarOn()) return "off";
  let eventId: string;
  try {
    eventId = await putInCalendar(t);
  } catch {
    return "failed";
  }
  try {
    await getDb().update(ownerTodos).set({ calendarEventId: eventId }).where(eq(ownerTodos.id, t.id));
    return "added";
  } catch (err) {
    log.error("todo", "Could not keep a to-do's calendar event", { error: err as Error });
    await deleteCalendarEvent(eventId, "removing a to-do").catch(() => undefined);
    return "failed";
  }
}

/**
 * "+ Add a to-do" (owner, Dec 16): a day and a time are optional. With a day (today or later) it also goes in the
 * Outlook calendar, so the phone reminds the owner; null = no day, nothing for the calendar.
 */
export async function addOwnTodo(title: string, dueOn: string | null, dueTime: string | null, now = new Date()): Promise<TodoCalendar | null> {
  const [row] = await getDb().insert(ownerTodos).values({ title, dueOn, dueTime: dueOn ? dueTime : null }).returning({ id: ownerTodos.id });
  if (!dueOn || dueOn < todayInZone(timeZone(), now)) return null;
  return calendarFor({ id: row.id, title, dueOn, dueTime: dueTime });
}

/** Deleting an own to-do takes its event out of the calendar too. */
export async function removeOwnTodo(id: string): Promise<void> {
  const [row] = await getDb().delete(ownerTodos).where(eq(ownerTodos.id, id)).returning({ eventId: ownerTodos.calendarEventId });
  if (row?.eventId) await deleteCalendarEvent(row.eventId, "removing a to-do").catch(() => undefined);
}

/**
 * Tick a to-do, or put it back. Own to-dos keep when they were done; an automatic one is hidden under its key, with
 * what it said, so "Done today" can list it.
 */
export async function setTodoDone(key: string, title: string, done: boolean, now = new Date()): Promise<void> {
  const db = getDb();
  if (key.startsWith("own:")) {
    // done: out of the calendar (no reminder for something done); put back: in again if its day hasn't passed
    const [row] = await db.select().from(ownerTodos).where(eq(ownerTodos.id, key.slice(4)));
    if (!row) return;
    await db.update(ownerTodos).set({ doneAt: done ? now : null, ...(done ? { calendarEventId: null } : {}) }).where(eq(ownerTodos.id, row.id));
    if (done && row.calendarEventId) await deleteCalendarEvent(row.calendarEventId, "removing a done to-do").catch(() => undefined);
    if (!done && row.dueOn && !row.calendarEventId && row.dueOn >= todayInZone(timeZone(), now)) await calendarFor({ id: row.id, title: row.title, dueOn: row.dueOn, dueTime: row.dueTime });
    return;
  }
  if (done) await db.insert(todoTicks).values({ key, title }).onConflictDoUpdate({ target: todoTicks.key, set: { tickedAt: new Date(), title } });
  else await db.delete(todoTicks).where(eq(todoTicks.key, key));
}

/**
 * "Add to calendar" on a delivery to-do: an event on the delivery day (the 5th after the picks, at the hour they came
 * in), half an hour long, with a reminder the day before. Null when their picks aren't waiting any more.
 */
export async function deliveryEvent(reference: string, now = new Date()): Promise<{ file: string; name: string } | null> {
  const [p] = await picksIn(reference);
  if (!p?.picksSentAt) return null;
  const picksDay = todayInZone(timeZone(), p.picksSentAt);
  const due = addDaysKey(picksDay, DELIVERY_DAY);
  const title = `Tiny Humans · ${deliverTitle(p)}`;
  const { extras } = await boughtFor(p.bookingId);
  const url = `${site.url}${galleryHref(p.reference)}`;
  const file = calendarFile(
    {
      uid: `deliver-${p.reference}-${p.picksSentAt.getTime()}@tinyhumans.photography`,
      start: zonedTimeToUtc(due, hhmm(p.picksSentAt), timeZone()),
      minutes: 30,
      title,
      description: [
        `Picks came in ${formatShortDate(picksDay)}: deliver by ${formatShortDate(due)}.`,
        `${p.parentName} · ${p.bundleName} · ${p.reference}`,
        `Photos to deliver: ${finishedText(p.picks, p.bw)}`,
        `Extra photos bought: ${extras ? `${extras} (already counted)` : "none"}`,
        url,
      ].join("\n"),
      url,
      alarmMinutesBefore: 24 * 60,
    },
    now,
  );
  return { file, name: `deliver-${p.reference}.ics` };
}
