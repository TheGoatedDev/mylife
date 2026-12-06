import { describe, expect, it } from "vitest";
import { parseBusy } from "@/modules/calendar-in/ics";
import { buildIcs } from "./build-ics";

const at = (s: string) => new Date(s);

describe("buildIcs", () => {
	const text = buildIcs(
		[
			{ id: "b1", name: "Workout", start: at("2027-01-04T17:30:00Z"), end: at("2027-01-04T18:30:00Z") },
			{ id: "b2", name: "Lunch, with; commas", start: at("2027-01-05T12:00:00Z"), end: at("2027-01-05T13:00:00Z") },
		],
		at("2027-01-01T00:00:00Z"),
	);

	it("is a calendar our own parser reads back exactly", () => {
		const { intervals } = parseBusy(text, at("2027-01-01T00:00:00Z"), at("2027-02-01T00:00:00Z"));
		expect(intervals.map((i) => [i.uid, i.start.toISOString(), i.end.toISOString()])).toEqual([
			["b1@mylife", "2027-01-04T17:30:00.000Z", "2027-01-04T18:30:00.000Z"],
			["b2@mylife", "2027-01-05T12:00:00.000Z", "2027-01-05T13:00:00.000Z"],
		]);
	});

	it("uses CRLF line endings, a calendar name and escaped text", () => {
		expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
		expect(text).toContain("X-WR-CALNAME:MyLife²");
		expect(text).toContain("SUMMARY:Lunch\\, with\\; commas");
		expect(text).toContain("DTSTART:20270104T173000Z");
	});
});
