import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBusy } from "./ics";

const fixture = readFileSync(new URL("./fixtures/busy.ics", import.meta.url), "utf8");
const window = { from: new Date("2027-01-01T00:00:00Z"), to: new Date("2027-04-30T00:00:00Z") };
const spans = (uid: string) =>
	parseBusy(fixture, window.from, window.to)
		.intervals.filter((i) => i.uid === uid)
		.map((i) => `${i.start.toISOString()} ${i.end.toISOString()}${i.allDay ? " all-day" : ""}`);

describe("parseBusy", () => {
	it("converts a London-time event to UTC", () => {
		expect(spans("single-london@fixture")).toEqual(["2027-01-04T15:00:00.000Z 2027-01-04T16:00:00.000Z"]);
	});

	it("keeps UTC events as they are", () => {
		expect(spans("single-utc@fixture")).toEqual(["2027-01-06T12:00:00.000Z 2027-01-06T14:00:00.000Z"]);
	});

	it("expands weekly events, honouring EXDATE and a moved instance", () => {
		expect(spans("weekly-standup@fixture")).toEqual([
			"2027-01-05T09:30:00.000Z 2027-01-05T10:00:00.000Z",
			"2027-01-19T11:00:00.000Z 2027-01-19T11:30:00.000Z", // moved by RECURRENCE-ID
			"2027-01-26T09:30:00.000Z 2027-01-26T10:00:00.000Z",
		]);
	});

	it("follows wall-clock time across the March DST change", () => {
		expect(spans("dst-weekly@fixture")).toEqual([
			"2027-03-22T09:00:00.000Z 2027-03-22T10:00:00.000Z", // GMT
			"2027-03-29T08:00:00.000Z 2027-03-29T09:00:00.000Z", // BST: 09:00 London = 08:00Z
		]);
	});

	it("marks all-day events with their UTC date", () => {
		expect(spans("holiday@fixture")).toEqual(["2027-01-08T00:00:00.000Z 2027-01-09T00:00:00.000Z all-day"]);
	});

	it("skips free (TRANSPARENT) and cancelled events", () => {
		expect(spans("free-time@fixture")).toEqual([]);
		expect(spans("cancelled@fixture")).toEqual([]);
	});

	it("only returns occurrences inside the window and counts expansions", () => {
		const r = parseBusy(fixture, new Date("2027-01-18T00:00:00Z"), new Date("2027-01-25T00:00:00Z"));
		expect(r.intervals.map((i) => i.uid)).toEqual(["weekly-standup@fixture"]);
		expect(r.recurringExpanded).toBe(1);
	});

	it("rejects text that is not a calendar", () => {
		expect(() => parseBusy("<html>not a calendar</html>", window.from, window.to)).toThrow();
	});

	it("keeps titles when the feed shares them; busy-only links give none", () => {
		const titled = [
			"BEGIN:VCALENDAR",
			"VERSION:2.0",
			"BEGIN:VEVENT",
			"UID:standup@t",
			"DTSTART:20270105T093000Z",
			"DTEND:20270105T100000Z",
			"RRULE:FREQ=DAILY;COUNT=2",
			"SUMMARY:Team standup",
			"END:VEVENT",
			"BEGIN:VEVENT",
			"UID:standup@t",
			"RECURRENCE-ID:20270106T093000Z",
			"DTSTART:20270106T093000Z",
			"DTEND:20270106T100000Z",
			"SUMMARY:Standup (demo day)",
			"END:VEVENT",
			"BEGIN:VEVENT",
			"UID:blank@t",
			"DTSTART:20270107T093000Z",
			"DTEND:20270107T100000Z",
			"END:VEVENT",
			"END:VCALENDAR",
		].join("\r\n");
		expect(parseBusy(titled, window.from, window.to).intervals.map((i) => i.title)).toEqual([
			"Team standup",
			"Standup (demo day)",
			undefined,
		]);
		expect(parseBusy(fixture, window.from, window.to).intervals.every((i) => i.title === undefined)).toBe(true);
	});
});
