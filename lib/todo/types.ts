import type { DashboardSession } from "@/lib/admin/dashboard-types";

/** What made a to-do: one of the rules, or the owner's own. */
export type TodoKind = "deliver" | "peek" | "request" | "unpaid" | "waiver" | "extras" | "cleanup" | "own";

export interface TodoItem {
  /** Stable: a hand tick is saved under it. Own to-dos: `own:<id>`. */
  key: string;
  kind: TodoKind;
  /** The studio date to do it by (owner, Dec 16: the list goes by date): today for the do-it-now ones; none for your own without a day. */
  due: string | null;
  title: string;
  /** "Picks in Dec 9 · deliver by Dec 14" */
  sub: string;
  /** "1 day late", "Held 22 h more", "Shoot tomorrow" */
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
  /** The studio date it was done. */
  day: string;
}

/** Emails that didn't reach one family lately, as one line (owner, Dec 16: a message, not a to-do each). */
export interface TodoEmailIssue {
  /** "email:<reference or address>": Delete stores it as a tick, which hides the problems up to then (owner, Dec 16). */
  key: string;
  who: string;
  count: number;
  /** Which emails ("Confirmation email"), each once. */
  emails: string[];
  /** Their family in Leads, where Delivery problems lists them; none when no booking has the address. */
  href: string | null;
}

export interface TodoList {
  /** Studio date (Miami). */
  today: string;
  /** Shoots today and the next 6 days, soonest first ("Coming up" on the dashboard). */
  upcoming: DashboardSession[];
  items: TodoItem[];
  /** Done in the last few days (the Done tab), newest first: they can be put back. */
  done: TodoDone[];
  /** Emails that didn't arrive lately, one line per family, newest first. */
  emailIssues: TodoEmailIssue[];
  /** New requests waiting for an answer (the Families badge). */
  newRequests: number;
}

/** After adding your own to-do with a day: it went in the Outlook calendar, Outlook didn't answer, or the calendar isn't connected here. */
export type TodoCalendar = "added" | "failed" | "off";

/** What saving answers: the fresh list (and, after an add, where its calendar event stands). */
export type TodoSaved = TodoList & { calendar?: TodoCalendar };
