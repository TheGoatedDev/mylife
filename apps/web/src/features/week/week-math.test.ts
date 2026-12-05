import { describe, expect, it } from "vitest";
import { awakeLength, gridRange, weekDays, weekTitle } from "./week-math";

const span = (start: string, end: string) => ({ start, end });
const week = (s: { start: string; end: string }) => ({ mon: s, tue: s, wed: s, thu: s, fri: s, sat: s, sun: s });

describe("weekDays", () => {
	it("starts on Monday for a mid-week date", () => {
		const days = weekDays(undefined, new Date(2026, 11, 9)); // Wed 9 Dec 2026
		expect(days).toHaveLength(7);
		expect(days[0]?.getDate()).toBe(7);
		expect(days[6]?.getDate()).toBe(13);
	});
	it("uses the ?week param when given", () => {
		expect(weekDays("2026-12-16", new Date(2026, 11, 9))[0]?.getDate()).toBe(14);
	});
});

describe("awakeLength / gridRange", () => {
	it("measures awake hours, wrapping past midnight", () => {
		expect(awakeLength(span("07:00", "23:00"))).toBe(16);
		expect(awakeLength(span("08:30", "00:30"))).toBe(16);
	});
	it("spans the earliest start to the latest end, capped at midnight", () => {
		expect(gridRange(week(span("07:00", "23:00")))).toEqual({ start: 7, end: 23 });
		expect(gridRange({ ...week(span("07:00", "23:00")), sat: span("06:30", "01:00") })).toEqual({ start: 6, end: 24 });
	});
});

describe("weekTitle", () => {
	it("names one month when the week stays inside it", () => {
		expect(weekTitle(new Date(2026, 11, 7), new Date(2026, 11, 13))).toBe("7–13 December");
	});
	it("names both months when the week crosses a month", () => {
		expect(weekTitle(new Date(2026, 10, 30), new Date(2026, 11, 6))).toBe("30 November – 6 December");
	});
	it("names both years when the week crosses a year", () => {
		expect(weekTitle(new Date(2026, 11, 28), new Date(2027, 0, 3))).toBe("28 December 2026 – 3 January 2027");
	});
});
