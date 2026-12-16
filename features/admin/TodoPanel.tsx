"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { cn } from "@/lib/cn";
import { DONE_DAYS, EMAIL_PROBLEM_DAYS } from "@/config/todo";
import { formatShortDate } from "@/lib/booking/dates";
import { addDaysKey } from "@/lib/booking/timezone";
import type { TodoCalendar, TodoDone, TodoEmailIssue, TodoItem, TodoList, TodoWhen } from "@/lib/todo/types";
import AdminDialog from "./AdminDialog";
import { ComingUp } from "./DashboardInsights";
import admin from "./Admin.module.css";
import styles from "./Todo.module.css";

const GROUPS: { id: TodoWhen; title: string; chip: string }[] = [
  { id: "late", title: "Late", chip: "Late" },
  { id: "today", title: "Today", chip: "Today" },
  { id: "week", title: "This week", chip: "This week" },
  { id: "later", title: "Later", chip: "Later" },
  { id: "mine", title: "Your own", chip: "Yours" },
];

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
  const [filter, setFilter] = useState<"all" | TodoWhen>("all");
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

  const count = (id: TodoWhen) => list.items.filter((t) => t.when === id).length;
  const late = count("late");
  const chips = [{ id: "all" as const, chip: "All", n: list.items.length }, ...GROUPS.map((g) => ({ id: g.id, chip: g.chip, n: count(g.id) })).filter((g) => g.n > 0)];
  const shown = GROUPS.filter((g) => filter === "all" || filter === g.id)
    .map((g) => ({ ...g, items: list.items.filter((t) => t.when === g.id) }))
    .filter((g) => g.items.length > 0);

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
          <EmailIssues issues={list.emailIssues} />
          <ComingUp data={list} />

          <div className={styles.listTop}>
            <h2 className={cn(admin.h3, "chalk")}>To do</h2>
            {chips.length > 2 && (
              <div className={styles.chips} role="group" aria-label="Show">
                {chips.map((c) => (
                  <button key={c.id} type="button" className={cn(styles.chip, "chalk-soft")} aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
                    {c.chip} <span className={styles.chipN}>{c.n}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {saveError && !adding && <p className={cn(admin.error, "chalk-soft")} role="alert">{saveError}</p>}
          {shown.length === 0 && <p className={cn(admin.hintSmall, "chalk-soft")}>All done. New ones show up here by themselves.</p>}
          {shown.map((g) => (
            <div key={g.id} className={styles.group}>
              <h3 className={cn(styles.groupTitle, g.id === "late" && styles.groupLate, "chalk")}>
                {g.title} <span className={styles.groupN}>{g.items.length}</span>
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
function EmailIssues({ issues }: { issues: TodoEmailIssue[] }) {
  if (!issues.length) return null;
  const total = issues.reduce((n, i) => n + i.count, 0);
  return (
    <section className={styles.mail} aria-label="Emails that didn't arrive">
      <p className={cn(styles.mailTitle, "chalk")}>✉ {total === 1 ? "An email didn't arrive" : `${total} emails didn't arrive`}</p>
      <ul className={styles.mailList}>
        {issues.map((i) => (
          <li key={i.who} className="chalk-soft">
            {i.href ? <Link href={i.href}>{i.who}</Link> : i.who} · {i.count === 1 ? "1 email" : `${i.count} emails`}
          </li>
        ))}
      </ul>
      <p className={cn(admin.hintSmall, "chalk-soft")}>Not a to-do: check them when you can, under Delivery problems on each family. This goes away after {EMAIL_PROBLEM_DAYS} days.</p>
    </section>
  );
}

/** The Done tab: what was finished in the last few days, by day, each with Put back. */
function DoneTab({ list, busy, onPutBack }: { list: TodoList; busy: string | null; onPutBack: (d: TodoDone) => void }) {
  if (!list.done.length) return <p className={cn(admin.hintSmall, "chalk-soft")}>Nothing done in the last {DONE_DAYS} days yet. Ticked to-dos show up here.</p>;
  const label = (day: string) => (day === list.today ? "Today" : day === addDaysKey(list.today, -1) ? "Yesterday" : formatShortDate(day));
  const days = [...new Set(list.done.map((d) => d.day))];
  return (
    <>
      <p className={cn(admin.hintSmall, "chalk-soft")}>The last {DONE_DAYS} days. Put back brings one back to To do.</p>
      {days.map((day) => {
        const done = list.done.filter((d) => d.day === day);
        return (
          <div key={day} className={styles.group}>
            <h3 className={cn(styles.groupTitle, "chalk")}>
              {label(day)} <span className={styles.groupN}>{done.length}</span>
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
  const late = list.items.filter((t) => t.when === "late").length;
  const today = list.items.filter((t) => t.when === "today").length;
  return (
    <Link href="/admin/todo" className={cn(styles.banner, late > 0 && styles.bannerLate)}>
      <span className="chalk">
        To do: {today + late} for today{late ? ` · ${late} late` : ""}
      </span>
      <span className={cn(styles.bannerGo, "chalk-soft")}>Open To do →</span>
    </Link>
  );
}
