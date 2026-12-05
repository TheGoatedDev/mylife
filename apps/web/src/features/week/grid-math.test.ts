import { describe, expect, it } from "vitest";
import { drawn, minuteAt, moved, placeInDay, plannedHours, resized, snap } from "./grid-math";

const g = { startHour: 7, endHour: 23, hourPx: 44 };
const d = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m);

describe("grid math", () => {
	it("snaps to 15 minutes", () => {
		expect(snap(7)).toBe(0);
		expect(snap(8)).toBe(15);
		expect(snap(52)).toBe(45);
	});

	it("maps y to snapped minutes, clamped to the grid", () => {
		expect(minuteAt(0, g)).toBe(7 * 60);
		expect(minuteAt(44 * 2.5, g)).toBe(9 * 60 + 30);
		expect(minuteAt(-50, g)).toBe(7 * 60);
		expect(minuteAt(99_999, g)).toBe(23 * 60);
	});

	it("places blocks inside a day and clips to the grid", () => {
		expect(placeInDay(d(9), d(10, 30), d(0), g)).toEqual({ top: 88, height: 66 });
		expect(placeInDay(d(6), d(8), d(0), g)).toEqual({ top: 0, height: 44 });
		expect(placeInDay(d(23, 30), d(1, 0, 8), d(0, 0, 8), g)).toBeUndefined(); // visible only before 07:00 next day
	});

	it("moves keeping length, across days", () => {
		expect(moved({ start: d(17, 30), end: d(18, 30) }, d(0, 0, 9), 8 * 60)).toEqual({
			start: d(8, 0, 9),
			end: d(9, 0, 9),
		});
	});

	it("resizes the end, never below one slot", () => {
		expect(resized({ start: d(9), end: d(10) }, 11 * 60 + 15).end).toEqual(d(11, 15));
		expect(resized({ start: d(9), end: d(10) }, 8 * 60).end).toEqual(d(9, 15));
	});

	it("draws a span by dragging either way, or uses the default length on click", () => {
		expect(drawn(d(0), 10 * 60, 9 * 60, 60)).toEqual({ start: d(9), end: d(10) });
		expect(drawn(d(0), 9 * 60, 9 * 60, 45)).toEqual({ start: d(9), end: d(9, 45) });
	});

	it("counts stacked time once", () => {
		const spans = [
			{ start: d(19), end: d(21) },
			{ start: d(19, 30), end: d(20, 30) },
			{ start: d(8), end: d(9) },
		];
		expect(plannedHours(spans, d(0))).toBe(3);
	});
});
