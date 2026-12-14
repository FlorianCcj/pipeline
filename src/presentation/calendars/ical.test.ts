import { describe, expect, it } from "vitest";
import type { FeedEvent } from "@/service";
import { toICalendar } from "./ical";

const NOW = new Date("2026-12-14T09:05:30.123Z");
const event: FeedEvent = {
  uid: "e1@pipeline",
  date: "2026-12-31",
  title: "Contact prospect (Pipeline)",
  url: "https://pipeline.example/prospects/p1",
};

const unfold = (text: string) => text.replace(/\r\n[ \t]/g, "");
const lines = (text: string) => unfold(text).split("\r\n");

describe("flux iCal", () => {
  it("écrit un calendrier valide, même vide", () => {
    const text = toICalendar([], NOW);

    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    expect(lines(text)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Pipeline//Prochains contacts//FR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Pipeline",
      "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
      "X-PUBLISHED-TTL:PT1H",
      "END:VCALENDAR",
      "",
    ]);
  });

  // Lot 6 · critères 1 et 4 : un événement sur la journée, avec le titre générique et le lien seulement.
  it("écrit chaque contact en événement sur la journée, avec le titre et le lien seulement", () => {
    const text = lines(toICalendar([event], NOW));

    const begin = text.indexOf("BEGIN:VEVENT");
    expect(text.slice(begin, text.indexOf("END:VEVENT") + 1)).toEqual([
      "BEGIN:VEVENT",
      "UID:e1@pipeline",
      "DTSTAMP:20261214T090530Z",
      "DTSTART;VALUE=DATE:20261231",
      "DTEND;VALUE=DATE:20270101",
      "SUMMARY:Contact prospect (Pipeline)",
      "DESCRIPTION:https://pipeline.example/prospects/p1",
      "URL:https://pipeline.example/prospects/p1",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]);
  });

  it("échappe le texte", () => {
    const text = lines(toICalendar([{ ...event, title: "a, b; c\\d\ne" }], NOW));

    expect(text).toContain("SUMMARY:a\\, b\; c\\\\d\\ne");
  });

  it("replie les lignes de plus de 75 octets, sans couper un caractère", () => {
    const url = `https://pipeline.example/prospects/${"é".repeat(60)}`;
    const text = toICalendar([{ ...event, url }], NOW);

    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
    expect(lines(text)).toContain(`URL:${url}`);
  });
});
