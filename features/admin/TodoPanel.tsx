"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { cn } from "@/lib/cn";
import { DONE_DAYS } from "@/config/todo";
import { formatShortDate } from "@/lib/booking/dates";
import { addDaysKey } from "@/lib/booking/timezone";
import { byDate, dueNow } from "@/lib/todo/rules";
import type { TodoCalendar, TodoDone, TodoEmailIssue, TodoItem, TodoList } from "@/lib/todo/types";
import AdminDialog from "./AdminDialog";
import { ComingUp } from "./DashboardInsights";
import admin from "./Admin.module.css";
import styles from "./Todo.module.css";

/** "Today", "Tomorrow", "Yesterday", else "Sat, Dec 19". */
const dayName = (day: string, today: string) =>
  day === today ? "Today" : day === addDaysKey(today, 1) ? "Tomorrow" : day === addDaysKey(today, -1) ? "Yesterday" : formatShortDate(day);

/** How the list fills itself (owner, Dec 16): shown under the list. */
const RULES = [
  "Picks in → deliver the photos by the 5th day (Add to calendar puts that day in your calendar)",
  "Shoot done, no sneak peek yet → send the sneak peek",
  "New request → answer before their hold ends",
  "Booked, not paid → send the pay link",
  "Shoot today or tomorrow, no waiver → get it signed",
  "Photo extras or RAW files paid → deliver them",
];

/** What the owner sees after adding a to-do. */
const ADDED: Record<TodoCalendar | "none", string> = {
  added: "Added, and it's in your calendar.",
  failed: "Added to your list, but Outlook didn't answer, so it isn't in your calendar.",
  off: "Added. (The calendar isn't connected here.)",
  none: "Added.",
};

/**
 * To do (owner, Dec 16): the coming shoots on top, then everything to do, made from the bookings (Late, Today, This
 * week), plus the owner's own. A to-do leaves by itself once it's done in its place (the gallery delivered, the request
 * answered); the tick moves it to the Done tab, which can put it back. "+" (a floating button on phones, at the top on
 * a computer) adds your own; one with a day also goes in the Outlook calendar, like a confirmed session. Emails that
 * didn't arrive are one message per family, not to-dos.
 */
export default function TodoPanel({ api, list, error, onChange }: { api: AdminApi; list: TodoList | null; error: string | null; onChange: (list: TodoList) => void }) {
  const [view, setView] = useState<"todo" | "done">("todo");
  // the list goes by date; "Look by date" opens a small calendar, only when asked (owner, Dec 16)
  const [picked, setPicked] = useState<string | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [added, setAdded] = useState<string | null>(null);

  if (!list) {
    return <p className={cn(admin.hintSmall, "chalk-soft")}>{error ? "Your To do list appears once the database is connected." : "Loading your To do list…"}</p>;
  }

  const run = async (id: string, action: Parameters<AdminApi["todoAction"]>[0]) => {
    setBusy(id);
    setSaveError(null);
    setAdded(null);
    try {
      const { calendar, ...fresh } = await api.todoAction(action);
      onChange(fresh);
      return { calendar };
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save that. Please try again.");
      return null;
    } finally {
      setBusy(null);
    }
  };
  const tick = async (t: TodoItem) => {
    if (await run(t.key, { action: "done", key: t.key, title: t.title, done: true })) setAdded("Done. It's in the Done tab now.");
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await run("add", { action: "add", title, dueOn: dueOn || null, dueTime: dueOn && dueTime ? dueTime : null });
    if (!saved) return;
    setAdding(false);
    setTitle("");
    setDueOn("");
    setDueTime("");
    setAdded(ADDED[saved.calendar ?? "none"]);
  };

  const { late } = dueNow(list.items, list.today);
  const onDay = picked ? list.items.filter((t) => t.due === picked) : [];
  const shown = picked ? (onDay.length ? [{ id: picked, day: picked, items: onDay }] : []) : byDate(list.items, list.today);
  const groupTitle = (g: (typeof shown)[number]) => (g.id === "late" ? "Late" : g.day ? `${dayName(g.day, list.today)}${g.day < list.today ? " · late" : ""}` : "No date");

  return (
    <section className={cn(admin.section, styles.page)} aria-label="To do">
      <div className={styles.top}>
        <p className={cn(styles.count, "chalk-soft")}>
          {list.items.length === 0 ? "Nothing to do right now." : `${list.items.length} to do${late ? ` · ${late} late` : ""}`}
        </p>
        <button type="button" className={styles.fab} onClick={() => setAdding(true)} aria-label="Add a to-do">
          <span aria-hidden="true">+</span>
          <span className={styles.fabText}>Add a to-do</span>
        </button>
      </div>
      {/* done ones in their own tab, not under the list (owner, Dec 16) */}
      <div className={styles.views} role="group" aria-label="Show to-dos or done">
        <button type="button" className={cn(styles.view, "chalk")} aria-pressed={view === "todo"} onClick={() => setView("todo")}>
          To do <span className={styles.chipN}>{list.items.length}</span>
        </button>
        <button type="button" className={cn(styles.view, "chalk")} aria-pressed={view === "done"} onClick={() => setView("done")}>
          Done <span className={styles.chipN}>{list.done.length}</span>
        </button>
      </div>
      {added && <p className={cn(admin.hintSmall, styles.added, "chalk-soft")} role="status">{added}</p>}
      {saveError && !adding && view === "done" && <p className={cn(admin.error, "chalk-soft")} role="alert">{saveError}</p>}

      {view === "done" ? (
        <DoneTab list={list} busy={busy} onPutBack={(d) => void run(d.key, { action: "done", key: d.key, title: d.title, done: false })} />
      ) : (
        <>
          {/* at the top, and only when asked: a calendar with a dot on each day that has to-dos (owner, Dec 16) */}
          {list.items.some((t) => t.due) && (
            <div className={styles.dateBar}>
              <button type="button" className={cn(styles.chip, "chalk-soft")} aria-expanded={calendar} aria-controls="todo-calendar" onClick={() => setCalendar(!calendar)}>
                {calendar ? "Close the calendar" : "Look by date"}
              </button>
            </div>
          )}
          {calendar && (
            <TodoDates
              items={list.items}
              today={list.today}
              picked={picked}
              onPick={(day) => {
                setPicked(day);
                setCalendar(false);
              }}
            />
          )}
          {picked ? (
            <p className={cn(styles.showing, "chalk-soft")}>
              Showing {dayName(picked, list.today)}.{" "}
              <button type="button" className={cn(admin.linkButton, "chalk-soft")} onClick={() => setPicked(null)}>
                Show all dates
              </button>
            </p>
          ) : (
            <>
              {/* the coming shoots first, then emails that didn't arrive (one line, tap for who), then the list (owner, Dec 16) */}
              <ComingUp data={list} />
              <EmailIssues issues={list.emailIssues} busy={busy} onDelete={(i) => void run(i.key, { action: "done", key: i.key, title: `${i.who}: emails didn't arrive`, done: true })} />
              <h2 className={cn(admin.h3, styles.listTop, "chalk")}>To do</h2>
            </>
          )}
          {saveError && !adding && <p className={cn(admin.error, "chalk-soft")} role="alert">{saveError}</p>}
          {shown.length === 0 && <p className={cn(admin.hintSmall, "chalk-soft")}>All done. New ones show up here by themselves.</p>}
          {shown.map((g) => (
            <div key={g.id} className={styles.group}>
              <h3 className={cn(styles.groupTitle, (g.id === "late" || (g.day !== null && g.day < list.today)) && styles.groupLate, "chalk")}>
                {groupTitle(g)} <span className={styles.groupN}>{g.items.length}</span>
              </h3>
              <ul className={styles.items}>
                {g.items.map((t) => (
                  <li key={t.key} className={styles.item}>
                    <input type="checkbox" className={styles.tick} checked={busy === t.key} disabled={busy === t.key} onChange={() => void tick(t)} aria-label={`Mark done: ${t.title}`} />
                    <div className={styles.body}>
                      <p className={cn(styles.title, "chalk")}>{t.title}</p>
                      <p className={cn(styles.sub, "chalk-soft")}>{t.sub}</p>
                      <div className={styles.actions}>
                        {t.tag && <span className={cn(styles.tag, t.urgent && styles.tagUrgent)}>{t.tag}</span>}
                        {t.href && t.go && (
                          <Link href={t.href} className={cn(admin.smallButton, styles.go)}>
                            {t.go}
                          </Link>
                        )}
                        {t.inCalendar && <span className={cn(styles.tag, styles.inCalendar)}>✓ In your calendar</span>}
                        {t.calendarHref && (
                          <a href={t.calendarHref} className={cn(admin.smallButton, styles.go)} aria-label={`Add to calendar: ${t.title}`}>
                            Add to calendar
                          </a>
                        )}
                        {t.kind === "own" && (
                          <button type="button" className={cn(admin.linkButton, styles.remove, "chalk-soft")} disabled={busy === t.key} onClick={() => void run(t.key, { action: "remove", id: t.key.slice(4) })} aria-label={`Delete: ${t.title}`}>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <details className={styles.rules}>
            <summary className={cn(styles.rulesSummary, "chalk-soft")}>How the list fills itself</summary>
            <ul className={cn(styles.rulesList, "chalk-soft")}>
              {RULES.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </details>
        </>
      )}

      {adding && (
        <AdminDialog labelledBy="todo-add-title" role="dialog" busy={busy === "add"} onClose={() => setAdding(false)}>
          <form className={styles.addForm} onSubmit={add}>
            <h2 id="todo-add-title" className={cn(admin.h3, "chalk")}>Add a to-do</h2>
            <label className={admin.label} htmlFor="todo-title">What to do</label>
            <input id="todo-title" className={admin.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. Buy more newborn wraps" required />
            <div className={styles.when}>
              <div className={styles.whenField}>
                <label className={admin.label} htmlFor="todo-due">
                  Day <span className={admin.optional}>(optional)</span>
                </label>
                <input id="todo-due" type="date" className={admin.input} value={dueOn} min={list.today} onChange={(e) => setDueOn(e.target.value)} />
              </div>
              <div className={styles.whenField}>
                <label className={admin.label} htmlFor="todo-time">
                  Time <span className={admin.optional}>(optional)</span>
                </label>
                <input id="todo-time" type="time" className={admin.input} value={dueTime} disabled={!dueOn} onChange={(e) => setDueTime(e.target.value)} />
              </div>
            </div>
            <p className={cn(admin.hintSmall, "chalk-soft")}>
              {dueOn
                ? `It also goes in your calendar (the one with your sessions), and your phone reminds you ${dueTime ? "at that time" : "at 9:00 am"}. It never blocks a booking time.`
                : "Pick a day and it also goes in your calendar, like your sessions, so your phone reminds you."}
            </p>
            {saveError && <p className={cn(admin.error, "chalk-soft")} role="alert">{saveError}</p>}
            <div className={styles.addButtons}>
              <button type="button" className={admin.smallButton} disabled={busy === "add"} onClick={() => setAdding(false)}>
                Cancel
              </button>
              <button type="submit" className={cn(admin.smallButton, styles.addButton)} disabled={busy === "add" || !title.trim()}>
                {busy === "add" ? "Adding…" : "Add"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}

    </section>
  );
}

/** Emails that didn't reach a family lately: one message, one line per family with how many (owner, Dec 16). */
function EmailIssues({ issues, busy, onDelete }: { issues: TodoEmailIssue[]; busy: string | null; onDelete: (issue: TodoEmailIssue) => void }) {
  const [open, setOpen] = useState(false);
  if (!issues.length) return null;
  const total = issues.reduce((n, i) => n + i.count, 0);
  return (
    <section className={styles.mail} aria-label="Emails that didn't arrive">
      <button type="button" className={cn(styles.mailToggle, "chalk")} aria-expanded={open} aria-controls="todo-mail" onClick={() => setOpen(!open)}>
        <span>✉ {total === 1 ? "An email didn't arrive" : `${total} emails didn't arrive`}</span>
        <span className={styles.mailArrow} aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {open && (
        <ul id="todo-mail" className={styles.mailList}>
          {issues.map((i) => (
            <li key={i.key} className={styles.mailLine}>
              <div className={styles.mailWho}>
                <p className="chalk">
                  {i.href ? <Link href={i.href}>{i.who}</Link> : i.who} · {i.count === 1 ? "1 email" : `${i.count} emails`}
                </p>
                <p className={cn(styles.sub, "chalk-soft")}>{i.emails.join(", ")}</p>
              </div>
              <button type="button" className={admin.smallButton} disabled={busy === i.key} onClick={() => onDelete(i)} aria-label={`Delete ${i.who}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Look by date" (owner, Dec 16): a month with a dot on each day that has to-dos (red when late); a day shows its to-dos. */
function TodoDates({ items, today, picked, onPick }: { items: TodoItem[]; today: string; picked: string | null; onPick: (day: string) => void }) {
  const [month, setMonth] = useState((picked ?? today).slice(0, 7));
  const counts = new Map<string, number>();
  for (const t of items) if (t.due) counts.set(t.due, (counts.get(t.due) ?? 0) + 1);
  const [y, m] = month.split("-").map(Number);
  const at = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1));
  const name = (n: number) => new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(at(n));
  const blanks = at(0).getUTCDay();
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <div id="todo-calendar" className={styles.calendar} role="group" aria-label="Look by date">
      <div className={styles.calHead}>
        <button type="button" className={admin.smallButton} onClick={() => setMonth(at(-1).toISOString().slice(0, 7))} aria-label={`Previous month: ${name(-1)}`}>
          ‹
        </button>
        <p className={cn(styles.calMonth, "chalk")} aria-live="polite">
          {name(0)}
        </p>
        <button type="button" className={admin.smallButton} onClick={() => setMonth(at(1).toISOString().slice(0, 7))} aria-label={`Next month: ${name(1)}`}>
          ›
        </button>
      </div>
      <div className={styles.calGrid}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <span key={i} className={cn(styles.calWeekday, "chalk-soft")} aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, "0")}`;
          const n = counts.get(day) ?? 0;
          return (
            <button
              key={day}
              type="button"
              className={cn(styles.calDay, day === today && styles.calToday)}
              aria-pressed={picked === day}
              aria-current={day === today ? "date" : undefined}
              disabled={!n}
              onClick={() => onPick(day)}
              aria-label={`${formatShortDate(day)}: ${n === 0 ? "nothing to do" : n === 1 ? "1 to-do" : `${n} to-dos`}${n && day < today ? ", late" : ""}`}
            >
              {i + 1}
              {n > 0 && <span className={cn(styles.calDot, day < today && styles.calDotLate)} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className={cn(admin.hintSmall, "chalk-soft")}>A dot means there&apos;s something to do that day (red: late). Tap it to see what.</p>
    </div>
  );
}

/** The Done tab: what was finished in the last few days, by day, each with Put back. */
function DoneTab({ list, busy, onPutBack }: { list: TodoList; busy: string | null; onPutBack: (d: TodoDone) => void }) {
  if (!list.done.length) return <p className={cn(admin.hintSmall, "chalk-soft")}>Nothing done in the last {DONE_DAYS} days yet. Ticked to-dos show up here.</p>;
  const days = [...new Set(list.done.map((d) => d.day))];
  return (
    <>
      <p className={cn(admin.hintSmall, "chalk-soft")}>The last {DONE_DAYS} days. Put back brings one back to To do.</p>
      {days.map((day) => {
        const done = list.done.filter((d) => d.day === day);
        return (
          <div key={day} className={styles.group}>
            <h3 className={cn(styles.groupTitle, "chalk")}>
              {dayName(day, list.today)} <span className={styles.groupN}>{done.length}</span>
            </h3>
            <ul className={styles.doneList}>
              {done.map((d) => (
                <li key={d.key} className={cn(styles.done, "chalk-soft")}>
                  <span className={styles.doneTitle}>✓ {d.title}</span>
                  <button type="button" className={cn(admin.linkButton, "chalk-soft")} disabled={busy === d.key} onClick={() => onPutBack(d)} aria-label={`Put back: ${d.title}`}>
                    Put back
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

/** The dashboard's line under Coming up: what's for today, and a way in. */
export function TodoLine({ list }: { list: TodoList }) {
  const { late, today } = dueNow(list.items, list.today);
  return (
    <Link href="/admin/todo" className={cn(styles.banner, late > 0 && styles.bannerLate)}>
      <span className="chalk">
        To do: {today + late} for today{late ? ` · ${late} late` : ""}
      </span>
      <span className={cn(styles.bannerGo, "chalk-soft")}>Open To do →</span>
    </Link>
  );
}
