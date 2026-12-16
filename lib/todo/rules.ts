import { DELIVERY_DAY } from "@/config/todo";
import { daysBetween } from "@/lib/admin/dashboard-period";
import { addDaysKey } from "@/lib/booking/timezone";
import { formatShortDate } from "@/lib/booking/dates";
import type { TodoItem } from "./types";

/** "Dec 12" */
export function monthDay(key: string): string {
  return formatShortDate(key).replace(/^[A-Za-z]+, /, "");
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** The delivery day, the 5th after the picks came in (studio dates; owner, Dec 16: one date), and its tag today. */
export function deliveryDue(picksDay: string, today: string): { due: string; tag: string; urgent: boolean } {
  const due = addDaysKey(picksDay, DELIVERY_DAY);
  if (today > due) return { due, tag: `${days(daysBetween(due, today))} late`, urgent: true };
  if (today === due) return { due, tag: "Due today", urgent: true };
  const n = daysBetween(today, due);
  return { due, tag: n === 1 ? "Due tomorrow" : `Due in ${days(n)}`, urgent: false };
}

/** "Today", "Tomorrow", "In 4 days", "2 days ago" */
export function relativeDay(day: string, today: string): string {
  const n = daysBetween(today, day);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${days(n)}` : `${days(-n)} ago`;
}

/** Late and Today: the dashboard's line and To do's count. */
export function dueNow(items: TodoItem[], today: string): { late: number; today: number } {
  return { late: items.filter((i) => i.due !== null && i.due < today).length, today: items.filter((i) => i.due === today).length };
}

export interface TodoDay {
  /** "late", a studio date, or "none" (your own without a day). */
  id: string;
  /** The date of a day's group; none for Late and No date. */
  day: string | null;
  items: TodoItem[];
}

/** The list by date (owner, Dec 16, no "This week"): Late first (oldest first), then each day from today, then your own without a day. */
export function byDate(items: TodoItem[], today: string): TodoDay[] {
  const late = items.filter((i) => i.due !== null && i.due < today).sort((a, b) => a.due!.localeCompare(b.due!));
  const days = [...new Set(items.flatMap((i) => (i.due !== null && i.due >= today ? [i.due] : [])))].sort();
  const none = items.filter((i) => i.due === null);
  return [
    ...(late.length ? [{ id: "late", day: null, items: late }] : []),
    ...days.map((day) => ({ id: day, day, items: items.filter((i) => i.due === day) })),
    ...(none.length ? [{ id: "none", day: null, items: none }] : []),
  ];
}
