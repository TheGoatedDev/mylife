import type { CalendarFeed } from "@mylife/api-client";
import { describe, expect, it } from "vitest";
import { feedStatus, feedsSummary, providerName } from "./feed-status";

const now = new Date("2027-01-04T12:00:00Z");
const at = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const feed = (f: Partial<CalendarFeed>): CalendarFeed => ({
	id: "f",
	name: "Proton",
	urlHint: "x",
	eventCount: 0,
	...f,
});

describe("feedStatus", () => {
	it("says just now within a minute", () =>
		expect(
			feedStatus(feed({ lastStatus: "ok", lastSuccessAt: new Date(now.getTime() - 5_000).toISOString() }), now).text,
		).toBe("Fetched just now"));
	it("is ok after a recent success", () =>
		expect(feedStatus(feed({ lastStatus: "ok", lastSuccessAt: at(10) }), now).tone).toBe("ok"));
	it("warns after an hour without success", () =>
		expect(feedStatus(feed({ lastStatus: "ok", lastSuccessAt: at(61) }), now).tone).toBe("warn"));
	it("warns when the last fetch failed", () =>
		expect(feedStatus(feed({ lastStatus: "error", lastSuccessAt: at(5) }), now)).toMatchObject({
			tone: "warn",
			text: expect.stringContaining("failed"),
		}));
});

describe("feedsSummary", () => {
	const ok = feed({ lastStatus: "ok", lastSuccessAt: at(5) });
	const bad = feed({ lastStatus: "error", lastSuccessAt: at(5) });
	it("is off with none", () => expect(feedsSummary([], now).tone).toBe("off"));
	it("speaks for one calendar like feedStatus", () =>
		expect(feedsSummary([ok], now).text).toBe("Fetched 5 minutes ago"));
	it("counts calendars that need attention", () =>
		expect(feedsSummary([ok, bad], now)).toEqual({ tone: "warn", text: "1 of 2 calendars need attention" }));
	it("is ok when all are fine", () => expect(feedsSummary([ok, ok], now).text).toBe("2 calendars, all fetched"));
});

describe("providerName", () => {
	it.each([
		["https://calendar.proton.me/api/calendar/v1/url/x", "Proton"],
		["https://calendar.google.com/calendar/ical/x/private-y/basic.ics", "Google"],
		["https://outlook.office365.com/owa/calendar/x/calendar.ics", "Outlook"],
		["https://p42-caldav.icloud.com/published/2/x", "iCloud"],
		["https://www.example.org/team.ics", "example.org"],
		["not a url", ""],
	])("%s → %s", (url, name) => expect(providerName(url)).toBe(name));
});
