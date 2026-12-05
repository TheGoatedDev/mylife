import { describe, expect, it } from "vitest";
import { feedStatus } from "./feed-status";

const now = new Date("2027-01-04T12:00:00Z");
const at = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();

describe("feedStatus", () => {
	it("is off when no link is saved", () => expect(feedStatus({ configured: false }, now).tone).toBe("off"));
	it("says just now within a minute", () =>
		expect(
			feedStatus(
				{ configured: true, lastStatus: "ok", lastSuccessAt: new Date(now.getTime() - 5_000).toISOString() },
				now,
			).text,
		).toBe("Fetched just now"));
	it("is ok after a recent success", () =>
		expect(feedStatus({ configured: true, lastStatus: "ok", lastSuccessAt: at(10) }, now).tone).toBe("ok"));
	it("warns after an hour without success", () =>
		expect(feedStatus({ configured: true, lastStatus: "ok", lastSuccessAt: at(61) }, now).tone).toBe("warn"));
	it("warns when the last fetch failed", () =>
		expect(feedStatus({ configured: true, lastStatus: "error", lastSuccessAt: at(5) }, now)).toMatchObject({
			tone: "warn",
			text: expect.stringContaining("failed"),
		}));
});
