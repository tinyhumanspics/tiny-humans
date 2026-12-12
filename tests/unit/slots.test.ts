import { describe, expect, it } from "vitest";
import { openDaysOf, pendingRequests, usualShootMinutes } from "@/lib/admin/slots";
import { slotsForDay, type Busy } from "@/lib/booking/availability";
import { zonedTimeToUtc } from "@/lib/booking/timezone";
import { defaultAvailabilityRules } from "@/lib/availability/defaults";

const tz = "America/New_York";
const at = (date: string, time: string) => zonedTimeToUtc(date, time, tz);
const busy = (date: string, start: string, end: string): Busy => ({ start: at(date, start), end: at(date, end) });
/** Open 8 am to 8 pm every day, 45 minutes between shoots, like the owner's weekends. */
const rules = (() => {
  const d = defaultAvailabilityRules();
  return { ...d, weekly: d.weekly.map((w) => ({ ...w, isOpen: true, start: "08:00", end: "20:00" })), limits: { ...d.limits, minimumNoticeDays: 1, bookingWindowDays: 90, bufferMinutes: 45 } };
})();
const now = new Date("2026-12-12T15:00:00Z");
const day = (date: string, taken: Busy[] = []) => ({ date, slots: slotsForDay(date, 120, taken, rules, now) });
const left = (date: string, taken: Busy[] = [], pending: Busy[] = []) => openDaysOf([day(date, taken)], pending, 45, at)[0]?.left ?? 0;

describe("slots left (owner, Dec 12)", () => {
  it("counts the shoots that fit in a day, not every start time", () => {
    expect(day("2026-12-26").slots).toHaveLength(11);
    // 8–10, 11–1, 2–4, 5–7
    expect(left("2026-12-26")).toBe(4);
  });

  it("takes booked and pending shoots out of the day", () => {
    // booked 10–12: only 1–3 and 4–6 fit after it
    expect(left("2026-12-26", [busy("2026-12-26", "10:00", "12:00")])).toBe(2);
    // a pending request whose 12-hour hold ran out still takes its place
    expect(left("2026-12-26", [], [busy("2026-12-26", "10:00", "12:00")])).toBe(2);
    expect(left("2026-12-26", [busy("2026-12-26", "08:00", "20:00")])).toBe(0);
  });

  it("leaves out days that are past or inside the minimum notice", () => {
    expect(openDaysOf([day("2026-12-11"), day("2026-12-12"), day("2026-12-13")], [], 45, at)).toEqual([{ date: "2026-12-13", left: 4 }]);
  });

  it("a family is pending once, and not when it has a shoot coming or lost its time", () => {
    const request = (mobile: string, start: string, end: string) => ({ ...busy("2026-12-26", start, end), mobile });
    const ana = request("+13055550101", "08:00", "10:00");
    const requests = [ana, request("+13055550101", "11:00", "13:00"), request("+13055550102", "14:00", "16:00"), request("+13055550103", "17:00", "19:00")];
    const sessions = [
      { ...busy("2026-12-27", "09:00", "11:00"), phone: "(305) 555-0102" },
      { ...busy("2026-12-26", "18:00", "20:00"), phone: "(305) 555-0199" },
    ];
    expect(pendingRequests(requests, sessions)).toEqual([ana]);
  });

  it("uses the middle bundle as the usual shoot", () => {
    expect(usualShootMinutes([90, 120, 210, 120])).toBe(120);
    expect(usualShootMinutes([90, 180])).toBe(90);
    expect(usualShootMinutes([])).toBe(0);
  });
});
