import { describe, expect, it } from "vitest";
import { dueBlocks, dueEvents, dueFastGoals } from "./due";

const now = new Date("2027-01-04T17:26:00Z");
const at = (hm: string) => new Date(`2027-01-04T${hm}:00Z`);
const types = [
	{ id: "w", notify: true, notifyLeadMin: 5 },
	{ id: "s", notify: false, notifyLeadMin: 5 },
	{ id: "p", notify: true, notifyLeadMin: 10 },
];
const block = (id: string, blockTypeId: string, start: string, notifiedStartsAt: Date | null = null) => ({
	id,
	blockTypeId,
	startsAt: at(start),
	notifiedStartsAt,
});

describe("dueBlocks", () => {
	it("picks blocks starting within their type's lead time", () => {
		const due = dueBlocks([block("a", "w", "17:30"), block("b", "w", "17:35"), block("c", "p", "17:35")], types, now);
		expect(due.map((b) => b.id)).toEqual(["a", "c"]); // b is 9 min away, lead 5
	});

	it("skips types with reminders off, blocks already started, and ones already reminded", () => {
		const due = dueBlocks(
			[block("off", "s", "17:30"), block("started", "w", "17:25"), block("sent", "w", "17:30", at("17:30"))],
			types,
			now,
		);
		expect(due).toEqual([]);
	});

	it("reminds again when a block moved to a new start", () => {
		expect(dueBlocks([block("moved", "w", "17:30", at("16:00"))], types, now).map((b) => b.id)).toEqual(["moved"]);
	});

	it("reminds stacked blocks like any other", () => {
		const due = dueBlocks([block("proj", "p", "17:30"), block("bike", "w", "17:30")], types, now);
		expect(due.map((b) => b.id)).toEqual(["proj", "bike"]);
	});
});

describe("dueEvents", () => {
	const ev = (id: string, start: string, remind = true, notifiedStartsAt: Date | null = null) => ({
		id,
		remind,
		startsAt: at(start),
		notifiedStartsAt,
	});
	it("reminds 10 minutes ahead, only with Remind me on, once per start time", () => {
		const due = dueEvents(
			[ev("soon", "17:35"), ev("later", "17:40"), ev("off", "17:30", false), ev("done", "17:30", true, at("17:30"))],
			now,
		);
		expect(due.map((e) => e.id)).toEqual(["soon"]);
		expect(dueEvents([ev("moved", "17:30", true, at("17:00"))], now).map((e) => e.id)).toEqual(["moved"]);
	});
});

describe("dueFastGoals", () => {
	const fast = (id: string, start: string, endsAt: Date | null = null, goalNotifiedAt: Date | null = null) => ({
		id,
		startsAt: new Date(`2027-01-${start}:00Z`), // "DDTHH:MM"
		endsAt,
		goalMin: 960,
		goalNotifiedAt,
	});

	it("is due once the goal time has come, and not again for the same goal time", () => {
		const reached = fast("r", "03T17:25"); // goal 2027-01-04 09:25 < 17:26 but over an hour ago
		const just = fast("j", "04T01:20"); // goal 17:20
		const notYet = fast("n", "04T01:30"); // goal 17:30
		expect(dueFastGoals([reached, just, notYet], now).map((f) => f.id)).toEqual(["j"]);
		expect(dueFastGoals([fast("sent", "04T01:20", null, at("17:20"))], now)).toEqual([]);
		// Start edited, so the goal moved: due again.
		expect(dueFastGoals([fast("moved", "04T01:20", null, at("16:00"))], now).map((f) => f.id)).toEqual(["moved"]);
	});

	it("skips a fast that ended before its goal", () => {
		expect(dueFastGoals([fast("broke", "04T01:20", at("15:00"))], now)).toEqual([]);
		expect(dueFastGoals([fast("planned", "04T01:20", at("18:00"))], now).map((f) => f.id)).toEqual(["planned"]);
	});
});
