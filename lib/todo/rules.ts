import { DELIVERY_DAYS } from "@/config/todo";
import { daysBetween } from "@/lib/admin/dashboard-period";
import { addDaysKey } from "@/lib/booking/timezone";
import { formatShortDate } from "@/lib/booking/dates";
import type { TodoItem, TodoWhen } from "./types";

/** "Dec 12" */
export function monthDay(key: string): string {
  return formatShortDate(key).replace(/^[A-Za-z]+, /, "");
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** The 3-to-5-day window after the picks came in (studio dates), and where that puts the to-do today. */
export function deliveryWindow(picksDay: string, today: string): { from: string; to: string; when: TodoWhen; tag: string; urgent: boolean } {
  const from = addDaysKey(picksDay, DELIVERY_DAYS.from);
  const to = addDaysKey(picksDay, DELIVERY_DAYS.to);
  if (today > to) return { from, to, when: "late", tag: `${days(daysBetween(to, today))} late`, urgent: true };
  if (today === to) return { from, to, when: "today", tag: "Last day today", urgent: true };
  if (today >= from) return { from, to, when: "today", tag: `Due by ${monthDay(to)}`, urgent: false };
  const a = daysBetween(today, from);
  const b = daysBetween(today, to);
  return { from, to, when: a <= 6 ? "week" : "later", tag: `In ${a} to ${b} days`, urgent: false };
}

/** A to-do with a date to do it by: Late, Today, This week or Later. */
export function whenFor(due: string, today: string): TodoWhen {
  if (due < today) return "late";
  if (due === today) return "today";
  return daysBetween(today, due) <= 6 ? "week" : "later";
}

/** "Today", "Tomorrow", "In 4 days", "2 days ago" */
export function relativeDay(day: string, today: string): string {
  const n = daysBetween(today, day);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${days(n)}` : `${days(-n)} ago`;
}

/** Late and Today: the badge on To do and the dashboard's line. */
export function dueNow(items: TodoItem[]): { late: number; today: number } {
  return { late: items.filter((i) => i.when === "late").length, today: items.filter((i) => i.when === "today").length };
}
