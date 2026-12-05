import { describe, expect, it } from "vitest";
import { instantAt, localDay, weekDates } from "./time";

const tz = "Europe/London";

describe("instantAt", () => {
	it("turns a London wall-clock time into the right instant in winter and summer", () => {
		expect(instantAt("2027-01-04", 9 * 60, tz).toISOString()).toBe("2027-01-04T09:00:00.000Z");
		expect(instantAt("2027-06-07", 9 * 60, tz).toISOString()).toBe("2027-06-07T08:00:00.000Z");
	});

	it("handles the day the clocks go forward", () => {
		// 28 Mar 2027: 01:00 GMT becomes 02:00 BST. 09:00 is BST.
		expect(instantAt("2027-03-28", 9 * 60, tz).toISOString()).toBe("2027-03-28T08:00:00.000Z");
		expect(instantAt("2027-03-28", 0, tz).toISOString()).toBe("2027-03-28T00:00:00.000Z");
	});
});

describe("localDay / weekDates", () => {
	it("reads the owner's weekday and minute", () => {
		expect(localDay(new Date("2027-06-07T22:30:00Z"), tz)).toEqual({
			date: "2027-06-07",
			day: "mon",
			min: 23 * 60 + 30,
		});
		expect(localDay(new Date("2027-06-07T23:30:00Z"), tz)).toEqual({ date: "2027-06-08", day: "tue", min: 30 });
	});

	it("lists the seven dates of a week from its Monday", () => {
		expect(weekDates("2027-03-29")).toEqual([
			"2027-03-29",
			"2027-03-30",
			"2027-03-31",
			"2027-04-01",
			"2027-04-02",
			"2027-04-03",
			"2027-04-04",
		]);
	});
});
