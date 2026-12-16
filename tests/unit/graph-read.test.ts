import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Reading the Outlook calendar for /book (Dec 12, 2026: Microsoft hung for 30 s, so December didn't load): a try that
// hangs or fails on Microsoft's side is made again; the owner hears about it only when every try failed.
const h = vi.hoisted(() => ({ reports: [] as { area: string; message: string; severity?: string }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/microsoft/auth", () => ({ getGraphToken: async () => "token", GraphAuthError: class extends Error {} }));
vi.mock("@/lib/microsoft/config", () => ({ microsoftConfig: () => ({ calendarUser: "studio@example.com" }) }));
vi.mock("@/lib/monitoring/report", () => ({
  reportFailure: vi.fn(async (area: string, message: string, opts: { severity?: string } = {}) => {
    h.reports.push({ area, message, severity: opts.severity });
  }),
}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const event = { id: "e1", start: { dateTime: "2026-12-20T15:00:00.0000000", timeZone: "UTC" }, end: { dateTime: "2026-12-20T16:30:00.0000000", timeZone: "UTC" }, showAs: "busy" };
const timeout = () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
const read = async () => {
  const { getBusyIntervals } = await import("@/lib/microsoft/calendar");
  return getBusyIntervals(new Date("2026-12-01T05:00:00Z"), new Date("2027-01-01T05:00:00Z"));
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  h.reports.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reading the Outlook calendar", () => {
  it("every try has a time limit", async () => {
    fetchMock.mockResolvedValueOnce(json({ value: [event] }));
    await expect(read()).resolves.toEqual([{ start: new Date("2026-12-20T15:00:00Z"), end: new Date("2026-12-20T16:30:00Z"), eventId: "e1" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("your own to-dos (marked free) never take a booking time; a session (busy) does", async () => {
    const todo = { ...event, id: "todo-1", showAs: "free" };
    fetchMock.mockResolvedValueOnce(json({ value: [todo, event] }));
    await expect(read()).resolves.toEqual([{ start: new Date("2026-12-20T15:00:00Z"), end: new Date("2026-12-20T16:30:00Z"), eventId: "e1" }]);
  });

  it.each([
    ["hangs", timeout],
    ["can't connect", () => Promise.reject(new TypeError("fetch failed"))],
    ["answers 504", async () => json({ error: { code: "UnknownError" } }, 504)],
  ])("the first try %s: the second one answers and nobody is alerted", async (_, first) => {
    fetchMock.mockImplementationOnce(first).mockResolvedValueOnce(json({ value: [event] }));
    await expect(read()).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(h.reports).toEqual([]);
  });

  it("both tries fail: a calendar error, and a critical alert to the owner", async () => {
    fetchMock.mockImplementation(timeout);
    await expect(read()).rejects.toMatchObject({ name: "GraphError", code: "Timeout" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(h.reports).toEqual([{ area: "graph", message: "Outlook calendar: checking a time failed (HTTP 0 Timeout)", severity: "critical" }]);
  });

  it("a refused read (403) isn't tried again", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "ErrorAccessDenied" } }, 403));
    await expect(read()).rejects.toMatchObject({ status: 403 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a calendar too long for one read is an error, never a half-read calendar", async () => {
    fetchMock.mockImplementation(async () => json({ value: [event], "@odata.nextLink": "https://graph.microsoft.com/v1.0/next" }));
    await expect(read()).rejects.toMatchObject({ code: "TooManyEvents" });
  });

  it("adding a session is never sent twice", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const { createCalendarEvent } = await import("@/lib/microsoft/calendar");
    await expect(createCalendarEvent({ subject: "s", bodyHtml: "", start: "2026-12-20T10:00:00", end: "2026-12-20T11:30:00", timeZone: "Eastern Standard Time", location: "", transactionId: "t" })).rejects.toMatchObject({ name: "GraphError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
