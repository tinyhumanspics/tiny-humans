"use client";

import { RELEASE_WORD } from "@/lib/waiver/text";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { bucketKey, bucketLabel, daysBetween, isWholeMonth, isWholeYear, MAX_PERIOD_DAYS, monthOf, periodLabel, shiftMonth, yearOf, type DashboardPeriod } from "@/lib/admin/dashboard-period";
import type { Dashboard, DashboardBucket, DashboardEmailProblem, DashboardLeadMonth, DashboardSession, DashboardShare } from "@/lib/admin/dashboard-types";
import { addDaysKey } from "@/lib/booking/timezone";
import { formatLongDate, formatTimeLabel } from "@/lib/booking/dates";
import { roughRectPath } from "@/lib/chalk/rough";
import admin from "./Admin.module.css";
import styles from "./Dashboard.module.css";
import { cn } from "@/lib/cn";
import { mapsHref } from "@/lib/shoots/links";
import { bookingKeyOf, daySheetHref } from "@/lib/shoots/keys";
import { smsHref, telHref } from "./contact-links";
import type { TodoList } from "@/lib/todo/types";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/** "$1,317.20" ("$249" when there are no cents). */
const dollars = (cents: number) => usd.format(cents / 100).replace(/\.00$/, "");
/** Short label above a bar, so neighbors never overlap: "$423", "$1.3k". */
const shortDollars = (cents: number) => (cents >= 100_000 ? `$${(cents / 100_000).toFixed(1).replace(/\.0$/, "")}k` : `$${Math.round(cents / 100)}`);

/* ---------------- sessions coming up (today + 6 days) ---------------- */

/** The family's folder in Leads: Confirmed lists the coming sessions first, rescheduled ones too. */
const leadHref = (reference: string) => `/admin/leads?lead=${encodeURIComponent(reference)}&tab=confirmed`;

export function ComingUp({ data }: { data: Pick<TodoList, "today" | "upcoming"> }) {
  const days = new Map<string, DashboardSession[]>();
  for (const s of data.upcoming) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  const dayLabel = (key: string) => (key === data.today ? "Today" : key === addDaysKey(data.today, 1) ? "Tomorrow" : formatLongDate(key));
  return (
    <section className={styles.block} aria-labelledby="dash-upcoming">
      <h2 id="dash-upcoming" className={cn(admin.h3, "chalk")}>Coming up</h2>
      <p className={cn(admin.hintSmall, "chalk-soft")}>Confirmed sessions today and the next 6 days (Miami time). Tap a family for their details in Leads.</p>
      {days.size === 0 ? (
        <p className={cn(styles.empty, "chalk-soft")}>No confirmed sessions in the next 7 days.</p>
      ) : (
        [...days].map(([day, sessions]) => (
          <div key={day} className={styles.day}>
            <h3 className={cn(styles.dayTitle, "chalk-soft")}>{dayLabel(day)}</h3>
            <ul className={styles.sessions}>
              {sessions.map((s) => (
                <li key={s.reference} className={styles.session}>
                  {/* a tap anywhere on the card but its buttons opens the family's lead (owner, Dec 15); the name is the link for keyboards */}
                  <Link href={leadHref(s.reference)} className={styles.sessionCover} aria-hidden="true" tabIndex={-1} />
                  <span className={cn(styles.sessionTime, "chalk")}>
                    {formatTimeLabel(s.start)} – {formatTimeLabel(s.end)}
                  </span>
                  <span className={cn(styles.sessionWho, "chalk-soft")}>
                    <Link href={leadHref(s.reference)} className={styles.sessionLink} aria-label={`${s.parentName}: details in Leads`}>
                      {s.parentName}
                    </Link>{" "}
                    · {s.bundleName}
                    {s.status === "rescheduled" && <span className={styles.tag}>Rescheduled</span>}
                  </span>
                  <span className={cn(styles.sessionWhere, "chalk-soft")}>{s.location}</span>
                  <SessionActions s={s} />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      <Link href="/admin/leads" className={cn(styles.more, "chalk-soft")}>See all bookings</Link>
    </section>
  );
}

/**
 * The buttons a lead card has (owner, Nov 28): call, text, email, directions and the waiver; "Shoot day" opens the day
 * sheet at this family (the inspo folder stays on the lead card).
 */
function SessionActions({ s }: { s: DashboardSession }) {
  const first = s.parentName.split(" ")[0];
  return (
    <p className={cn(admin.contactActions, styles.sessionActions)}>
      <a className={admin.smallButton} href={telHref(s.phone)} aria-label={`Call ${s.parentName}`}>Call</a>
      <a className={admin.smallButton} href={smsHref(s.phone, "")} aria-label={`Text ${s.parentName}`}>Text</a>
      <a className={admin.smallButton} href={`mailto:${s.email}`} aria-label={`Email ${s.parentName}`}>Email</a>
      <a className={admin.smallButton} href={mapsHref(s.location)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${first}'s home (opens Maps)`}>
        Directions
      </a>
      <Link className={admin.smallButton} href={daySheetHref(s.date, bookingKeyOf(s.reference))} aria-label={`Open ${first}'s shoot day sheet`}>Shoot day</Link>
      {s.waiver ? (
        <Link className={cn(admin.smallButton, admin.signedWaiver)} href={`/admin/waiver/signed/${s.waiver.id}`} aria-label={`${first}'s signed waiver`}>
          ✓ Signed {RELEASE_WORD[s.waiver.kind]}waiver
        </Link>
      ) : (
        <Link className={admin.smallButton} href={`/admin/waiver/${encodeURIComponent(s.reference)}`} aria-label={`${first}'s waiver signature`}>Waiver signature</Link>
      )}
    </p>
  );
}

/* ---------------- the period: picker and totals ---------------- */

export const shortDate = (key: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${key}T12:00:00Z`));
/** "October"; "October 2025" when it isn't this year. */
const monthName = (key: string, today: string) => shortDate(key, key.slice(0, 4) === today.slice(0, 4) ? { month: "long" } : { month: "long", year: "numeric" });
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How the tiles name the period: "this month", "this year", "in October", "in 2025", "in these dates". */
export function periodWords(data: Dashboard) {
  const thisMonth = monthOf(data.today);
  const thisYear = yearOf(data.today);
  const isThisMonth = data.period.from === thisMonth.from && data.period.to === thisMonth.to;
  const isThisYear = data.period.from === thisYear.from && data.period.to === thisYear.to;
  const whole = isWholeMonth(data.period);
  const year = isWholeYear(data.period);
  const name = isThisMonth ? "this month" : isThisYear ? "this year" : whole ? monthName(data.period.from, data.today) : year ? data.period.from.slice(0, 4) : "these dates";
  const now = isThisMonth || isThisYear;
  return {
    isThisMonth,
    isThisYear,
    whole,
    /** a whole calendar year (owner, Dec 15) */
    year,
    /** "this month", "this year", "December", "2025", "these dates" */
    name,
    when: now ? name : `in ${name}`,
    during: isThisMonth ? "This month so far" : isThisYear ? "This year so far" : `During ${name}`,
  };
}

/**
 * The dates the numbers cover (owner, Nov 25): this month when the dashboard opens, the month before or after with the
 * arrows, or any dates. `onPick(null)` goes back to this month. `children`: the slots left, above the numbers.
 */
export function PeriodNumbers({ data, busy, error, onPick, children }: { data: Dashboard; busy: boolean; error: string | null; onPick: (period: DashboardPeriod | null) => void; children: ReactNode }) {
  const [picking, setPicking] = useState(false);
  const [from, setFrom] = useState(data.period.from);
  const [to, setTo] = useState(data.period.to);
  const [formError, setFormError] = useState<string | null>(null);
  const { isThisMonth, isThisYear, whole, year, name, when, during } = periodWords(data);
  const prev = shiftMonth(data.period.from, -1);
  const next = shiftMonth(data.period.from, 1);
  const lastYear = yearOf(data.period.from, -1);
  const nextYear = yearOf(data.period.from, 1);
  const t = data.totals;
  const show = (e: FormEvent) => {
    e.preventDefault();
    if (!from || !to) return setFormError("Pick a start and an end date.");
    if (to < from) return setFormError("The end date is before the start date.");
    if (daysBetween(from, to) + 1 > MAX_PERIOD_DAYS) return setFormError("Pick up to 2 years at a time.");
    setFormError(null);
    setPicking(false);
    onPick({ from, to });
  };
  const openPicker = () => {
    setFrom(data.period.from);
    setTo(data.period.to);
    setFormError(null);
    setPicking((p) => !p);
  };
  const tile = (value: string, label: string, sub: string) => (
    <div className={admin.stat}>
      <span className={cn(admin.statNum, "chalk")}>{value}</span>
      <span className="chalk-soft">{label}</span>
      <span className={cn(styles.statSub, "chalk-soft")}>{sub}</span>
    </div>
  );
  const parts = [
    t.paid.depositCents ? `${dollars(t.paid.depositCents)} deposits` : null,
    t.paid.sessionCents ? `${dollars(t.paid.sessionCents)} session payments` : null,
    t.paid.extrasCents ? `${dollars(t.paid.extrasCents)} photo extras (${plural(t.paid.extrasOrders, "order")})` : null,
  ].filter(Boolean);
  return (
    <section className={styles.block} aria-labelledby="dash-period" aria-busy={busy}>
      <h2 id="dash-period" className={cn(admin.h3, "chalk")}>{periodLabel(data.period)}</h2>
      <div className={styles.periodBar}>
        {whole && (
          <>
            <button type="button" className={admin.smallButton} onClick={() => onPick(prev)} aria-label={`Previous month: ${periodLabel(prev)}`}>
              ‹ {shortDate(prev.from, { month: "short" })}
            </button>
            <button type="button" className={admin.smallButton} onClick={() => onPick(next)} aria-label={`Next month: ${periodLabel(next)}`}>
              {shortDate(next.from, { month: "short" })} ›
            </button>
          </>
        )}
        {year && (
          <>
            <button type="button" className={admin.smallButton} onClick={() => onPick(lastYear)} aria-label={`Previous year: ${periodLabel(lastYear)}`}>
              ‹ {periodLabel(lastYear)}
            </button>
            <button type="button" className={admin.smallButton} onClick={() => onPick(nextYear)} aria-label={`Next year: ${periodLabel(nextYear)}`}>
              {periodLabel(nextYear)} ›
            </button>
          </>
        )}
        {!isThisMonth && (
          <button type="button" className={admin.smallButton} onClick={() => onPick(null)}>
            This month
          </button>
        )}
        {!isThisYear && (
          <button type="button" className={admin.smallButton} onClick={() => onPick(yearOf(data.today))}>
            Year {data.today.slice(0, 4)}
          </button>
        )}
        <button type="button" className={cn(admin.smallButton, picking && admin.smallButtonOn)} aria-expanded={picking} aria-controls="dash-dates" onClick={openPicker}>
          Pick dates
        </button>
      </div>
      {picking && (
        <form id="dash-dates" className={styles.dates} onSubmit={show} noValidate>
          <label className={styles.dateField}>
            <span className={admin.label}>From</span>
            <input className={admin.input} type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={Boolean(formError) && !from} />
          </label>
          <label className={styles.dateField}>
            <span className={admin.label}>To</span>
            <input className={admin.input} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-invalid={Boolean(formError) && (!to || to < from)} />
          </label>
          <button type="submit" className={admin.smallButton}>Show</button>
          {formError && <p className={admin.error} role="alert">{formError}</p>}
        </form>
      )}
      <p className={cn(admin.hintSmall, "chalk-soft")} aria-live="polite">
        {busy
          ? "Loading…"
          : isThisMonth || isThisYear
            ? `${isThisMonth ? "Month" : "Year"} so far, through today (${shortDate(data.today, { month: "short", day: "numeric" })}). Miami time.`
            : data.period.from > data.today
              ? "Still to come: the shoots already on your calendar. Paid, booked and leads fill in as the days come."
              : "Miami time."}
      </p>
      {error && <p className={admin.error} role="alert">{error}</p>}
      <div className={cn(busy && styles.loading)}>{children}</div>
      <h3 className={cn(styles.groupTitle, "chalk")}>For {name}</h3>
      <p className={cn(admin.hintSmall, "chalk-soft")}>The shoots on your calendar then, and the families who asked for a day then, whenever they booked or wrote.</p>
      <div className={cn(admin.stats, styles.periodStats, busy && styles.loading)}>
        {tile(String(t.shoots), "Shoots", `${dollars(t.shootsCents)} full price`)}
        {tile(dollars(t.toCollectCents), "Still to collect", "After deposits and payments")}
        {tile(String(t.leadsFor), `Leads for ${name}`, t.leadsFor ? `${t.leadsForBooked} booked · ${t.leadsForWaiting} waiting for you` : "Families who asked for a day then")}
      </div>
      <h3 className={cn(styles.groupTitle, "chalk")}>{during}</h3>
      <p className={cn(admin.hintSmall, "chalk-soft")}>What came in, by the day it happened.</p>
      <div className={cn(admin.stats, styles.periodStats, busy && styles.loading)}>
        {tile(dollars(t.paidCents), "Paid", "Deposits, session payments and photo extras")}
        {tile(String(t.bookings), "Sessions booked", `${dollars(t.bookedCents)} full price, still on`)}
        {tile(String(t.leads), "New leads", t.leads ? `${t.leadsBooked} booked · ${t.leadsWaiting} waiting for you` : "Families who sent a request")}
      </div>
      <p className={cn(admin.hintSmall, "chalk-soft")}>{parts.length ? `Paid: ${parts.join(" · ")}.` : `Nothing paid ${when}.`}</p>
      {data.leadMonths.length > 0 && <LeadMonths months={data.leadMonths} today={data.today} busy={busy} />}
      <p className={cn(admin.hintSmall, "chalk-soft")}>
        New leads: families who sent a request on the website or from your booking link (each family once); booked = they paid the deposit. A
        &quot;Not born yet&quot; family counts in the month of its due date.
      </p>
    </section>
  );
}

/** The period's new leads by the month they asked for (owner, Nov 25: "new leads 5, next month 6"). */
function LeadMonths({ months, today, busy }: { months: DashboardLeadMonth[]; today: string; busy: boolean }) {
  const max = Math.max(1, ...months.map((m) => m.leads));
  return (
    <div className={cn(styles.leadMonths, busy && styles.loading)}>
      <h3 className={cn(styles.groupTitle, "chalk")}>The month they want</h3>
      <p className={cn(admin.hintSmall, "chalk-soft")}>The new leads above, by the month of the day they asked for.</p>
      <ul className={styles.shares} aria-label="New leads by the month they want">
        {months.map((m) => (
          <li key={m.month} className={styles.share}>
            <span className={cn(styles.shareLabel, "chalk-soft")}>{monthName(`${m.month}-01`, today)}</span>
            <span className={styles.shareTrack} aria-hidden="true">
              <span className={cn(styles.shareFill, "chalk-grain")} style={{ width: `${Math.max(6, (m.leads / max) * 100)}%` }} />
            </span>
            <span className={cn(styles.shareValue, "chalk-soft")}>
              {plural(m.leads, "lead")} · {m.booked} booked
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- the period by day, week or month ---------------- */

type ChartMode = "paid" | "booked" | "leads" | "sessions" | "shoots";
const MODES: { id: ChartMode; label: string; hint: (unit: string) => string }[] = [
  { id: "paid", label: "Paid", hint: (u) => `Money that came in each ${u}.` },
  { id: "booked", label: "Booked", hint: (u) => `Full price of the sessions booked each ${u}.` },
  { id: "leads", label: "Leads", hint: (u) => `New leads each ${u} (each family once).` },
  { id: "sessions", label: "Sessions", hint: (u) => `Sessions booked each ${u}, still on.` },
  { id: "shoots", label: "Shoots", hint: (u) => `Shoots on your calendar each ${u}.` },
];
const CHART_H = 120;
/** Rough width of one character of the chalk labels (11 px), to keep labels from overlapping. */
const CHAR_W = 5.6;
/** Room left and right of the bars, so the first and last labels aren't cut. */
const PAD = 14;

export function PeriodChart({ data }: { data: Dashboard }) {
  const [mode, setMode] = useState<ChartMode>("paid");
  const { buckets, period, today } = data;
  const unit = period.unit;
  const money = mode === "paid" || mode === "booked";
  const value = (b: DashboardBucket) =>
    mode === "paid" ? b.paidCents : mode === "booked" ? b.bookedCents : mode === "leads" ? b.leads : mode === "shoots" ? b.shoots : b.bookings;
  const text = (v: number) => (money ? shortDollars(v) : String(v));
  const n = buckets.length;
  const slot = n <= 6 ? 48 : n <= 12 ? 28 : n <= 26 ? 16 : 12;
  const width = n * slot;
  const max = Math.max(1, ...buckets.map(value));
  const now = bucketKey(today, unit);
  // value labels: biggest bars first, skipping any that would overlap one already placed
  const placed: [number, number][] = [];
  const labelled = new Set<number>();
  for (const i of buckets.map((_, i) => i).filter((i) => value(buckets[i]) > 0).sort((a, b) => value(buckets[b]) - value(buckets[a]))) {
    const half = (text(value(buckets[i])).length * CHAR_W) / 2;
    const c = i * slot + slot / 2;
    if (placed.some(([l, r]) => c - half < r + 2 && c + half > l - 2)) continue;
    placed.push([c - half, c + half]);
    labelled.add(i);
  }
  const axis = buckets.map((b, i) => bucketLabel(b.start, unit, i === 0));
  const step = Math.max(1, Math.ceil((Math.max(...axis.map((a) => a.length)) * CHAR_W + 6) / slot));
  const title = unit === "day" ? "By day" : unit === "week" ? "By week" : "By month";
  const current = MODES.find((m) => m.id === mode)!;
  return (
    <section className={styles.block} aria-labelledby="dash-chart">
      <h2 id="dash-chart" className={cn(admin.h3, "chalk")}>{title}</h2>
      <p className={cn(admin.hintSmall, "chalk-soft")}>{current.hint(unit)}</p>
      <div className={styles.toggle} role="group" aria-label="Show">
        {MODES.map((m) => (
          <button key={m.id} type="button" className={cn(styles.toggleButton, "chalk-soft")} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <figure className={styles.chart}>
        <svg viewBox={`${-PAD} 0 ${width + 2 * PAD} ${CHART_H + 34}`} className={styles.chartSvg} style={{ maxWidth: (width + 2 * PAD) * 1.5 }} aria-hidden="true">
          {buckets.map((b, i) => {
            const v = value(b);
            const h = v ? Math.max(10, Math.round((v / max) * (CHART_H - 18))) : 0;
            const x = i * slot;
            return (
              <g key={b.start}>
                <title>{`${bucketLabel(b.start, unit, true)}: ${money ? dollars(v) : v}`}</title>
                {h > 0 && <path className={cn(styles.bar, b.start === now && styles.barNow, "chalk-grain")} transform={`translate(${x} ${CHART_H - h})`} d={roughRectPath(slot, h + 4, 700 + i, slot < 20 ? 1 : 1.6, slot < 20 ? 2 : 4)} />}
                {labelled.has(i) && <text className={styles.barValue} x={x + slot / 2} y={CHART_H - h - 4} textAnchor="middle">{text(v)}</text>}
                {i % step === 0 && <text className={styles.axisLabel} x={x + slot / 2} y={CHART_H + 22} textAnchor="middle">{axis[i]}</text>}
              </g>
            );
          })}
          <path className={styles.baseline} d={`M2 ${CHART_H + 1} Q${width / 2} ${CHART_H + 3} ${width - 2} ${CHART_H}`} />
        </svg>
        <figcaption className="visually-hidden">
          <table>
            <thead><tr><th>{unit === "day" ? "Day" : unit === "week" ? "Week of" : "Month"}</th><th>Paid</th><th>Booked</th><th>Leads</th><th>Sessions</th><th>Shoots</th></tr></thead>
            <tbody>
              {buckets.map((b) => (
                <tr key={b.start}><td>{unit === "month" ? shortDate(b.start, { month: "long", year: "numeric" }) : formatLongDate(b.start)}</td><td>{dollars(b.paidCents)}</td><td>{dollars(b.bookedCents)}</td><td>{b.leads}</td><td>{b.bookings}</td><td>{b.shoots}</td></tr>
              ))}
            </tbody>
          </table>
        </figcaption>
      </figure>
    </section>
  );
}

/* ---------------- shares by bundle / by source ---------------- */

export function ShareBars({ id, title, hint, items }: { id: string; title: string; hint: string; items: DashboardShare[] }) {
  const max = Math.max(1, ...items.map((i) => i.bookings));
  return (
    <section className={styles.block} aria-labelledby={id}>
      <h2 id={id} className={cn(admin.h3, "chalk")}>{title}</h2>
      <p className={cn(admin.hintSmall, "chalk-soft")}>{hint}</p>
      {items.length === 0 ? (
        <p className={cn(styles.empty, "chalk-soft")}>No sessions booked in these dates.</p>
      ) : (
        <ul className={styles.shares}>
          {items.map((item) => (
            <li key={item.label} className={styles.share}>
              <span className={cn(styles.shareLabel, "chalk-soft")}>{item.label}</span>
              <span className={styles.shareTrack} aria-hidden="true">
                <span className={cn(styles.shareFill, "chalk-grain")} style={{ width: `${Math.max(6, (item.bookings / max) * 100)}%` }} />
              </span>
              <span className={cn(styles.shareValue, "chalk-soft")}>
                {item.bookings} · {dollars(item.revenueCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- changes and emails ---------------- */

export function ChangesAndEmails({ data }: { data: Dashboard }) {
  const tile = (n: number, label: string, warn = false) => (
    <div className={cn(admin.stat, warn && n > 0 && styles.statWarn)}>
      <span className={cn(admin.statNum, "chalk")}>{n}</span>
      <span className="chalk-soft">{label}</span>
    </div>
  );
  return (
    <section className={styles.block} aria-labelledby="dash-changes">
      <h2 id="dash-changes" className={cn(admin.h3, "chalk")}>Changes and emails</h2>
      <p className={cn(admin.hintSmall, "chalk-soft")}>{periodWords(data).isThisMonth ? "This month." : `${periodLabel(data.period)}.`}</p>
      <div className={admin.stats}>
        {tile(data.changes.cancelled, "Cancelled")}
        {tile(data.changes.rescheduled, "Rescheduled")}
        {tile(data.changes.depositNotPaid, "Deposit not paid (time released)")}
        {tile(data.emails.sent, "Reminder emails sent")}
        {tile(data.emails.failed, "Emails that failed", true)}
        {tile(data.emails.problems, "Delivery problems (bounced, spam)", true)}
      </div>
      {data.emailProblems.length > 0 && <EmailProblems problems={data.emailProblems} />}
    </section>
  );
}

const PROBLEM_LABEL: Record<DashboardEmailProblem["kind"], string> = { bounced: "Bounced", complained: "Marked as spam", suppressed: "Not sent (blocked address)", failed: "Failed" };
const problemWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Who each delivery problem was about (owner, Nov 26): the tile alone didn't say. */
function EmailProblems({ problems }: { problems: DashboardEmailProblem[] }) {
  return (
    <>
      <h3 className={cn(styles.groupTitle, "chalk")}>Delivery problems</h3>
      <p className={cn(admin.hintSmall, "chalk-soft")}>Emails that didn&apos;t reach the family. Text them to check their email address.</p>
      <ul className={styles.sessions} aria-label="Delivery problems">
        {problems.map((p) => (
          <li key={`${p.at}/${p.email}`} className={styles.session}>
            <span className={cn(styles.sessionTime, "chalk")}>
              {PROBLEM_LABEL[p.kind]} · {problemWhen(p.at)}
            </span>
            <span className={cn(styles.sessionWho, "chalk-soft")}>
              {p.name ?? "No booking or request with this address"} · {p.email}
            </span>
            <span className={cn(styles.sessionWhere, "chalk-soft")}>
              The {p.emailName}
              {p.reference ? ` (${p.reference})` : ""}
              {p.detail ? `: ${p.detail}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------------- the charts together (side by side on wide screens) ---------------- */

export function DashboardCharts({ data }: { data: Dashboard }) {
  const { isThisMonth } = periodWords(data);
  const booked = isThisMonth ? "this month" : `in ${periodLabel(data.period)}`;
  return (
    <div className={styles.insights}>
      <PeriodChart data={data} />
      <ShareBars id="dash-bundles" title="By bundle" hint={`Sessions booked ${booked}, still on.`} items={data.bundles} />
      <ShareBars id="dash-sources" title="Where bookings come from" hint="Same sessions, by how the family first found the website." items={data.sources} />
    </div>
  );
}
