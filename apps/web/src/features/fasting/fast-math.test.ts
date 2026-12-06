import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { elapsedMin, goalHit, hoursText, isRunning, plannedMin, useNow } from "./fast-math";

const now = new Date("2026-12-06T12:00:00Z");
const fast = (startsAt: string, endsAt: string | null, goalMin = 960) => ({ startsAt, endsAt, goalMin });

describe("fast math", () => {
	it("formats hours and minutes", () => {
		expect([hoursText(960), hoursText(942.5), hoursText(40)]).toEqual(["16 h", "15 h 42 m", "40 m"]);
	});

	it("counts a running fast to now and a finished one to its end", () => {
		expect(elapsedMin(fast("2026-12-05T20:00:00Z", null), now)).toBe(960);
		expect(elapsedMin(fast("2026-12-05T20:00:00Z", "2026-12-06T10:00:00Z"), now)).toBe(840);
		// A planned fast ending later is still running, counted to now.
		expect(elapsedMin(fast("2026-12-05T20:00:00Z", "2026-12-06T14:00:00Z"), now)).toBe(960);
		expect(elapsedMin(fast("2026-12-06T20:00:00Z", "2026-12-07T12:00:00Z"), now)).toBe(0);
	});

	it("knows running, planned length and goal hit", () => {
		expect(isRunning(fast("2026-12-05T20:00:00Z", null), now)).toBe(true);
		expect(isRunning(fast("2026-12-05T20:00:00Z", "2026-12-06T11:00:00Z"), now)).toBe(false);
		expect(isRunning(fast("2026-12-06T20:00:00Z", "2026-12-07T12:00:00Z"), now)).toBe(false);
		expect(plannedMin({ plannedStartsAt: "2026-12-05T20:00:00Z", plannedEndsAt: "2026-12-06T12:00:00Z" })).toBe(960);
		expect(plannedMin({ plannedStartsAt: null, plannedEndsAt: null })).toBeNull();
		expect(goalHit(fast("2026-12-05T20:00:00Z", "2026-12-06T12:00:00Z"), now)).toBe(true);
		expect(goalHit(fast("2026-12-05T20:00:00Z", "2026-12-06T10:00:00Z"), now)).toBe(false);
	});
});

describe("useNow", () => {
	it("is current on every render, not only on its ticks (a fast started a second ago must show)", () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
		const { result, rerender } = renderHook(() => useNow());
		vi.setSystemTime(new Date("2026-12-06T12:00:10Z"));
		rerender();
		expect(result.current.toISOString()).toBe("2026-12-06T12:00:10.000Z");
		vi.useRealTimers();
	});
});
