import type { Busy } from "@/lib/booking/availability";
import type { DayAvailability } from "@/lib/booking/types";

/**
 * "Slots" on the dashboard (owner, Dec 12: how many shoots still fit this month, to decide about the ads). Pure:
 * lib/admin/slots-server.ts reads the calendar and the database.
 */
export interface SlotCount {
  /** Shoots on the calendar in the period, the ones already done too. */
  booked: number;
  /** Times taken but not sure yet: families waiting for the owner's answer, and for their deposit. */
  waiting: number;
  deposit: number;
  /** Shoots that still fit in what the website offers, day by day (days with none are left out). */
  left: number;
  openDays: { date: string; left: number }[];
  /** Families who reserved with a due date in the period and have no day yet. */
  due: number;
  /** What one slot is: a shoot this long, with this gap around it. */
  shootMinutes: number;
  gapMinutes: number;
}

/** A request the owner hasn't answered. */
export interface WaitingRequest extends Busy {
  mobile: string;
}

/** The usual shoot: the middle length of the bundles on sale (the shorter one when there are two). */
export function usualShootMinutes(minutes: number[]): number {
  const sorted = [...minutes].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
}

const phoneKey = (phone: string) => phone.replace(/\D/g, "").slice(-10);
const clash = (a: Busy, b: Busy, gapMs = 0) => a.start.getTime() - gapMs < b.end.getTime() && a.end.getTime() + gapMs > b.start.getTime();

/**
 * The requests that take a slot: one per family (its newest first in `requests`), not of a family who has a shoot
 * coming, nor for a time another family got since.
 */
export function pendingRequests<R extends WaitingRequest>(requests: R[], sessions: (Busy & { phone: string })[]): R[] {
  const seen = new Set(sessions.map((s) => phoneKey(s.phone)));
  return requests.filter((r) => {
    const key = phoneKey(r.mobile);
    if (seen.has(key) || sessions.some((s) => clash(r, s))) return false;
    seen.add(key);
    return true;
  });
}

/** How many shoots fit each day, back to back with the gap between them, in the start times still open. */
export function openDaysOf(days: DayAvailability[], taken: Busy[], gapMinutes: number, startOf: (date: string, time: string) => Date): SlotCount["openDays"] {
  const gap = gapMinutes * 60_000;
  return days.flatMap(({ date, slots }) => {
    const kept: Busy[] = [];
    for (const s of slots) {
      const shoot = { start: startOf(date, s.start), end: startOf(date, s.end) };
      if (![...taken, ...kept].some((b) => clash(shoot, b, gap))) kept.push(shoot);
    }
    return kept.length ? [{ date, left: kept.length }] : [];
  });
}
