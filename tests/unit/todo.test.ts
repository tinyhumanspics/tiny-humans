import { describe, expect, test } from "vitest";
import { calendarFile } from "@/lib/todo/ics";
import { byDate, deliveryDue, dueNow, relativeDay } from "@/lib/todo/rules";
import type { TodoItem } from "@/lib/todo/types";

/** To do (owner, Dec 16): picks in → deliver by the 5th day (one date), with Add to calendar. */
describe("the delivery window", () => {
  test("the 5th day after the picks came in, and its tag", () => {
    expect(deliveryDue("2026-12-09", "2026-12-10")).toEqual({ due: "2026-12-14", tag: "Due in 4 days", urgent: false });
    expect(deliveryDue("2026-12-09", "2026-12-13")).toEqual({ due: "2026-12-14", tag: "Due tomorrow", urgent: false });
    expect(deliveryDue("2026-12-09", "2026-12-14")).toEqual({ due: "2026-12-14", tag: "Due today", urgent: true });
    expect(deliveryDue("2026-12-09", "2026-12-15")).toEqual({ due: "2026-12-14", tag: "1 day late", urgent: true });
    expect(deliveryDue("2026-12-09", "2026-12-18")).toMatchObject({ tag: "4 days late" });
    // across the month and the year
    expect(deliveryDue("2026-12-29", "2026-12-29")).toMatchObject({ due: "2027-01-03", tag: "Due in 5 days" });
  });

  test("the day words", () => {
    expect(["2026-12-15", "2026-12-16", "2026-12-14", "2026-12-19", "2026-12-13"].map((d) => relativeDay(d, "2026-12-15"))).toEqual(["Today", "Tomorrow", "Yesterday", "In 4 days", "2 days ago"]);
  });

  const item = (key: string, due: string | null): TodoItem => ({ key, kind: "own", due, title: key, sub: "", tag: "", urgent: false, href: null, go: null, calendarHref: null });

  test("the dashboard's line counts Late and Today", () => {
    expect(dueNow([item("a", "2026-12-14"), item("b", "2026-12-15"), item("c", "2026-12-15"), item("d", "2026-12-19"), item("e", null)], "2026-12-15")).toEqual({ late: 1, today: 2 });
  });

  test("the list goes by date (owner, Dec 16): Late (oldest first), each day from today, then No date; no This week", () => {
    const list = [item("sat", "2026-12-19"), item("today1", "2026-12-15"), item("mine", null), item("late2", "2026-12-14"), item("late1", "2026-12-12"), item("today2", "2026-12-15"), item("mon", "2026-12-21")];
    expect(byDate(list, "2026-12-15").map((g) => [g.id, g.day, g.items.map((i) => i.key)])).toEqual([
      ["late", null, ["late1", "late2"]],
      ["2026-12-15", "2026-12-15", ["today1", "today2"]],
      ["2026-12-19", "2026-12-19", ["sat"]],
      ["2026-12-21", "2026-12-21", ["mon"]],
      ["none", null, ["mine"]],
    ]);
    expect(byDate([], "2026-12-15")).toEqual([]);
  });
});

describe("Add to calendar", () => {
  test("one event with a reminder the day before, escaped and folded as calendars expect", () => {
    const file = calendarFile(
      {
        uid: "deliver-TH-1-1@tinyhumans.photography",
        start: new Date("2026-12-14T15:00:00Z"),
        minutes: 30,
        title: "Tiny Humans · Deliver Camila Torres’s 25 photos",
        description: "Picks came in Wed, Dec 9: deliver by Mon, Dec 14.\nCamila Torres · Our Little Story · 25 photos · TH-1; thanks",
        url: "https://www.tinyhumans.photography/admin/leads?lead=TH-1&tab=all&open=gallery",
        alarmMinutesBefore: 1440,
      },
      new Date("2026-12-09T15:00:00Z"),
    );
    const lines = file.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(lines).toContain("DTSTART:20261214T150000Z");
    expect(lines).toContain("DTEND:20261214T153000Z");
    expect(lines).toContain("TRIGGER:-PT1440M");
    expect(lines).toContain("UID:deliver-TH-1-1@tinyhumans.photography");
    // every line fits 75 bytes; unfolded, the description keeps its line break and escapes , and ;
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    const unfolded = file.replace(/\r\n /g, "");
    expect(unfolded).toContain("DESCRIPTION:Picks came in Wed\\, Dec 9: deliver by Mon\\, Dec 14.\\nCamila Torres · Our Little Story · 25 photos · TH-1\; thanks");
    expect(unfolded).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos");
  });
});
