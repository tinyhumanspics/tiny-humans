import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The booking calendar opens even when Outlook doesn't answer (owner, Dec 12, 2026): families see the saved copy of the
// busy times. Only what they look at: booking and moving a session still need a live answer from Outlook.
interface Row {
  busy: [string, string, string][];
  untilAt: Date;
  readAt: Date;
}
const h = vi.hoisted(() => ({
  row: null as unknown,
  dbDown: false,
  saved: [] as unknown[],
  reports: [] as { message: string; severity?: string }[],
  read: null as unknown as (from: Date, to: Date, timeouts?: readonly number[]) => Promise<unknown>,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: () => true,
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (h.dbDown) throw new Error("no database");
            return h.row ? [h.row] : [];
          },
        }),
      }),
    }),
    insert: () => ({ values: (v: unknown) => ({ onConflictDoUpdate: async () => void h.saved.push(v) }) }),
  }),
}));
vi.mock("@/lib/monitoring/report", () => ({
  reportFailure: async (_area: string, message: string, opts: { severity?: string } = {}) => void h.reports.push({ message, severity: opts.severity }),
}));
vi.mock("@/lib/microsoft/calendar", async (original) => ({
  ...(await original<typeof import("@/lib/microsoft/calendar")>()),
  readBusy: (from: Date, to: Date, timeouts?: readonly number[]) => h.read(from, to, timeouts),
}));

const NOW = new Date("2026-12-12T15:00:00Z");
const FROM = new Date("2026-12-01T05:00:00Z");
const TO = new Date("2027-01-01T05:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const live = [{ start: new Date("2026-12-19T18:00:00Z"), end: new Date("2026-12-19T19:00:00Z"), eventId: "live" }];
const copyRow = (age: number, more: Partial<Row> = {}): Row => ({
  busy: [
    ["2026-12-20T15:00:00.000Z", "2026-12-20T16:30:00.000Z", "saved"],
    ["2027-02-03T15:00:00.000Z", "2027-02-03T16:30:00.000Z", "another month"],
  ],
  untilAt: new Date("2027-12-31T00:00:00Z"),
  readAt: new Date(NOW.getTime() - age),
  ...more,
});
const saved = [{ start: new Date("2026-12-20T15:00:00Z"), end: new Date("2026-12-20T16:30:00Z"), eventId: "saved" }];
const load = () => import("@/lib/microsoft/calendar-copy");
const graphError = async () => new (await import("@/lib/microsoft/graph")).GraphError(0, "Timeout", "too slow");
/** Runs `work` while the fake clock moves `ms` ahead; says how long the answer took. */
async function after<T>(ms: number, work: Promise<T>): Promise<{ took: number; result: PromiseSettledResult<T> }> {
  const start = Date.now();
  let took = -1;
  const settled = Promise.allSettled([work]).then(([r]) => {
    took = Date.now() - start;
    return r;
  });
  await vi.advanceTimersByTimeAsync(ms);
  return { took, result: await settled };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, "error").mockImplementation(() => {});
  Object.assign(h, { row: copyRow(5 * MINUTE), dbDown: false, saved: [], reports: [], read: async () => live });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the calendar families look at", () => {
  it("is live from Outlook when it answers", async () => {
    const { busyForCalendar } = await load();
    await expect(busyForCalendar(FROM, TO)).resolves.toEqual(live);
    expect(h.reports).toEqual([]);
  });

  it("Outlook hangs: the saved copy after 3 seconds, only the days asked for, a line in the daily report", async () => {
    h.read = () => new Promise(() => {});
    const { busyForCalendar, LIVE_WAIT_MS } = await load();
    const { took, result } = await after(30_000, busyForCalendar(FROM, TO));
    expect(result).toEqual({ status: "fulfilled", value: saved });
    expect(took).toBe(LIVE_WAIT_MS);
    expect(h.reports).toEqual([{ message: "Outlook was slow or down, so families saw open days from the saved copy (slow)", severity: "warning" }]);
  });

  it("Outlook refuses or can't be reached: the saved copy at once", async () => {
    const err = await graphError();
    h.read = () => Promise.reject(err);
    const { busyForCalendar } = await load();
    const { took, result } = await after(0, busyForCalendar(FROM, TO));
    expect(result).toEqual({ status: "fulfilled", value: saved });
    expect(took).toBe(0);
  });

  it("the copy is over a day old: still shown, and the owner is alerted", async () => {
    const err = await graphError();
    h.row = copyRow(30 * HOUR);
    h.read = () => Promise.reject(err);
    const { busyForCalendar } = await load();
    await expect(busyForCalendar(FROM, TO)).resolves.toEqual(saved);
    expect(h.reports).toMatchObject([{ severity: "critical" }]);
  });

  it.each([
    ["no copy yet", () => (h.row = null)],
    ["a copy over 3 days old", () => (h.row = copyRow(73 * HOUR))],
    ["a copy that ends before the month asked for", () => (h.row = copyRow(MINUTE, { untilAt: new Date("2026-12-25T00:00:00Z") }))],
    ["the database can't be read", () => (h.dbDown = true)],
  ])("%s: waits for Outlook's second try, else an error (Try again) and an alert", async (_, setup) => {
    setup();
    const { busyForCalendar } = await load();
    h.read = () => new Promise((resolve) => setTimeout(() => resolve(live), 7_000));
    expect(await after(8_000, busyForCalendar(FROM, TO))).toEqual({ took: 7_000, result: { status: "fulfilled", value: live } });
    expect(h.reports).toEqual([]);
    const err = await graphError();
    h.read = () => new Promise((_resolve, reject) => setTimeout(() => reject(err), 16_000));
    expect((await after(17_000, busyForCalendar(FROM, TO))).result).toEqual({ status: "rejected", reason: err });
    expect(h.reports).toEqual([{ message: "Outlook calendar: reading open days failed (HTTP 0 Timeout)", severity: "critical" }]);
  });
});

describe("keeping the copy fresh", () => {
  // each server remembers when it last looked
  beforeEach(() => void vi.resetModules());

  it("reads past the last day the calendar can show, and saves times and event ids only", async () => {
    h.row = copyRow(6 * MINUTE);
    const asked: Date[] = [];
    h.read = async (from, to) => {
      asked.push(from, to);
      return live;
    };
    const { refreshCalendarCopy } = await load();
    await refreshCalendarCopy();
    expect(asked[0].getTime()).toBeLessThan(NOW.getTime());
    expect((asked[1].getTime() - NOW.getTime()) / (24 * HOUR)).toBeGreaterThanOrEqual(365 + 31);
    expect(h.saved).toEqual([{ id: 1, busy: [["2026-12-19T18:00:00.000Z", "2026-12-19T19:00:00.000Z", "live"]], untilAt: asked[1], readAt: NOW }]);
  });

  it("a copy under 5 minutes old isn't read again; one visit looks, the next ones don't", async () => {
    const read = vi.fn(async () => live);
    h.read = read;
    h.row = copyRow(MINUTE);
    const { refreshCalendarCopy } = await load();
    await refreshCalendarCopy();
    h.row = null;
    await refreshCalendarCopy();
    expect(read).not.toHaveBeenCalled();
    await refreshCalendarCopy(new Date(NOW.getTime() + 5 * MINUTE));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("Outlook fails: the old copy stays, and it's in the daily report", async () => {
    const err = await graphError();
    h.row = copyRow(HOUR);
    h.read = () => Promise.reject(err);
    const { refreshCalendarCopy } = await load();
    await expect(refreshCalendarCopy()).resolves.toBeUndefined();
    expect(h.saved).toEqual([]);
    expect(h.reports).toMatchObject([{ severity: "warning" }]);
  });
});
