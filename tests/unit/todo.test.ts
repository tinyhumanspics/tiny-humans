import { describe, expect, test } from "vitest";
import { calendarFile } from "@/lib/todo/ics";
import { deliveryWindow, dueNow, relativeDay, whenFor } from "@/lib/todo/rules";
import type { TodoItem } from "@/lib/todo/types";

/** To do (owner, Dec 16): picks in → deliver in 3 to 5 days, with Add to calendar. */
describe("the delivery window", () => {
  test("3 to 5 days after the picks came in, and where that puts the to-do", () => {
    expect(deliveryWindow("2026-12-09", "2026-12-10")).toEqual({ from: "2026-12-12", to: "2026-12-14", when: "week", tag: "In 2 to 4 days", urgent: false });
    expect(deliveryWindow("2026-12-09", "2026-12-12")).toEqual({ from: "2026-12-12", to: "2026-12-14", when: "today", tag: "Due by Dec 14", urgent: false });
    expect(deliveryWindow("2026-12-09", "2026-12-14")).toMatchObject({ when: "today", tag: "Last day today", urgent: true });
    expect(deliveryWindow("2026-12-09", "2026-12-15")).toMatchObject({ when: "late", tag: "1 day late", urgent: true });
    expect(deliveryWindow("2026-12-09", "2026-12-18")).toMatchObject({ when: "late", tag: "4 days late" });
    // across the month and the year
    expect(deliveryWindow("2026-12-29", "2026-12-29")).toMatchObject({ from: "2027-01-01", to: "2027-01-03", tag: "In 3 to 5 days" });
  });

  test("dates: Late, Today, This week, Later; and the day words", () => {
    expect(whenFor("2026-12-14", "2026-12-15")).toBe("late");
    expect(whenFor("2026-12-15", "2026-12-15")).toBe("today");
    expect(whenFor("2026-12-21", "2026-12-15")).toBe("week");
    expect(whenFor("2026-12-22", "2026-12-15")).toBe("later");
    expect(["2026-12-15", "2026-12-16", "2026-12-14", "2026-12-19", "2026-12-13"].map((d) => relativeDay(d, "2026-12-15"))).toEqual(["Today", "Tomorrow", "Yesterday", "In 4 days", "2 days ago"]);
  });

  test("the dashboard's line counts Late and Today", () => {
    const item = (when: TodoItem["when"]): TodoItem => ({ key: when, kind: "own", when, title: "", sub: "", tag: "", urgent: false, href: null, go: null, calendarHref: null });
    expect(dueNow([item("late"), item("today"), item("today"), item("week"), item("mine")])).toEqual({ late: 1, today: 2 });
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
        description: "Picks came in Wed, Dec 9: deliver between Sat, Dec 12 and Mon, Dec 14.\nCamila Torres · Our Little Story · 25 photos · TH-1; thanks",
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
    expect(unfolded).toContain("DESCRIPTION:Picks came in Wed\\, Dec 9: deliver between Sat\\, Dec 12 and Mon\\, Dec 14.\\nCamila Torres · Our Little Story · 25 photos · TH-1\; thanks");
    expect(unfolded).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos");
  });
});
