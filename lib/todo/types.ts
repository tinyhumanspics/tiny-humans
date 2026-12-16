import type { DashboardSession } from "@/lib/admin/dashboard-types";

/** What made a to-do: one of the seven rules, or the owner's own. */
export type TodoKind = "deliver" | "peek" | "request" | "unpaid" | "waiver" | "extras" | "email" | "own";
/** Its group on the list: Late, Today, This week, Later, or Your own. */
export type TodoWhen = "late" | "today" | "week" | "later" | "mine";

export interface TodoItem {
  /** Stable: a hand tick is saved under it. Own to-dos: `own:<id>`. */
  key: string;
  kind: TodoKind;
  when: TodoWhen;
  title: string;
  /** "Picks in Dec 9 · deliver Dec 12 to Dec 14" */
  sub: string;
  /** "1 day late", "Held 22 h more", "Tomorrow" */
  tag: string;
  /** The tag in the warning color. */
  urgent: boolean;
  /** Where its button goes, and what the button says (none for the owner's own). */
  href: string | null;
  go: string | null;
  /** Delivery to-dos: the event for the owner's calendar (.ics). */
  calendarHref: string | null;
  /** The owner's own: it's in the Outlook calendar. */
  inCalendar?: boolean;
}

export interface TodoDone {
  key: string;
  title: string;
}

export interface TodoList {
  /** Studio date (Miami). */
  today: string;
  /** Shoots today and the next 6 days, soonest first ("Coming up"). */
  upcoming: DashboardSession[];
  items: TodoItem[];
  /** Ticked today, newest first: they can be put back. */
  doneToday: TodoDone[];
  /** New requests waiting for an answer (the Families badge). */
  newRequests: number;
}

/** After adding your own to-do with a day: it went in the Outlook calendar, Outlook didn't answer, or the calendar isn't connected here. */
export type TodoCalendar = "added" | "failed" | "off";

/** What saving answers: the fresh list (and, after an add, where its calendar event stands). */
export type TodoSaved = TodoList & { calendar?: TodoCalendar };
