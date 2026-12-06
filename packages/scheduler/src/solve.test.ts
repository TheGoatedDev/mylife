import type { Rule } from "@mylife/contracts";
import { describe, expect, it } from "vitest";
import { type SolveInput, solve } from "./solve";
import { weekDates } from "./time";

// Week of Mon 4 Jan 2027; London in winter = UTC, so times read as UTC.
const week = weekDates("2027-01-04");
const at = (day: number, hm: string) => new Date(`2027-01-${String(day).padStart(2, "0")}T${hm}:00.000Z`);
const span = (day: number, from: string, to: string) => ({ start: at(day, from), end: at(day, to) });
const all = (start: string, end: string) =>
	Object.fromEntries(
		["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, { start, end }]),
	) as SolveInput["awake"];
const rule = (id: string, params: Rule["params"]): Rule => ({ id, params });
const quota = (
	id: string,
	blockTypeId: string,
	amount: number,
	priority = 1,
	extra: Partial<Extract<Rule["params"], { type: "quota" }>> = {},
) => rule(id, { type: "quota", blockTypeId, amount, unit: "blocks", period: "week", priority, ...extra });

const types = [
	{ id: "w", defaultDurationMin: 60 },
	{ id: "s", defaultDurationMin: 15 },
	{ id: "p", defaultDurationMin: 120 },
	{ id: "b", defaultDurationMin: 60 },
];
const base = (over: Partial<SolveInput>): SolveInput => ({
	weekDates: week,
	now: at(1, "00:00"),
	timezone: "Europe/London",
	awake: all("07:00", "23:00"),
	rules: [],
	types,
	fixed: [],
	busy: [],
	...over,
});
const fmt = (r: ReturnType<typeof solve>) =>
	r.proposed.map((p) => `${p.blockTypeId} ${p.start.toISOString().slice(5, 16)}${p.stacked ? " stacked" : ""}`);

describe("solve", () => {
	it("spreads week goals across days, earliest time first", () => {
		expect(fmt(solve(base({ rules: [quota("q", "w", 3)] })))).toEqual([
			"w 01-04T07:00",
			"w 01-05T07:00",
			"w 01-06T07:00",
		]);
	});

	it("respects awake hours and never plans in the past", () => {
		const r = solve(base({ now: at(6, "10:05"), awake: all("09:00", "11:00"), rules: [quota("q", "w", 2)] }));
		expect(fmt(r)).toEqual(["w 01-07T09:00", "w 01-08T09:00"]); // Wed after 10:05 has no 1 h slot left before 11:00
	});

	it("fills higher priority goals first and reports what didn't fit", () => {
		const one = { mon: { start: "09:00", end: "11:00" } } as SolveInput["awake"];
		const awake = { ...all("00:00", "00:00"), ...one };
		const r = solve(base({ awake, rules: [quota("low", "w", 1, 2), quota("high", "p", 1, 1)] }));
		expect(fmt(r)).toEqual(["p 01-04T09:00"]);
		expect(r.unfit).toEqual([{ ruleId: "low", blockTypeId: "w", missing: 1, unit: "blocks", period: "week" }]);
	});

	it("never breaks a hard window, and prefers a soft one", () => {
		const hard = rule("h", {
			type: "window",
			blockTypeId: "w",
			days: ["sat"],
			start: "18:00",
			end: "19:00",
			hard: true,
		});
		expect(fmt(solve(base({ rules: [quota("q", "w", 2), hard] })))).toEqual(["w 01-09T18:00"]);
		const soft = rule("s", {
			type: "window",
			blockTypeId: "w",
			days: ["fri"],
			start: "18:00",
			end: "20:00",
			hard: false,
		});
		expect(fmt(solve(base({ rules: [quota("q", "w", 2), soft] })))).toEqual(["w 01-08T18:00", "w 01-08T19:00"]);
	});

	it("keeps a follows companion together with its block", () => {
		const follows = rule("f", { type: "follows", blockTypeId: "w", followerTypeId: "s", gapMin: 0 });
		const awake = { ...all("00:00", "00:00"), mon: { start: "07:00", end: "08:10" } } as SolveInput["awake"];
		// 07:00-08:00 fits but the Shower (08:00-08:15) would end after 08:10: no room on Monday at all.
		const r = solve(base({ awake, rules: [quota("q", "w", 1), follows] }));
		expect(r.proposed).toEqual([]);
		const roomy = solve(base({ rules: [quota("q", "w", 1), follows] }));
		expect(fmt(roomy)).toEqual(["w 01-04T07:00", "s 01-04T08:00"]);
	});

	it("respects gap rules", () => {
		const gap = rule("g", { type: "gap", a: "w", b: "p", minGapMin: 120 });
		const fixed = [{ id: "pin", blockTypeId: "p", ...span(4, "07:00", "09:00") }];
		const awake = { ...all("00:00", "00:00"), mon: { start: "07:00", end: "13:00" } } as SolveInput["awake"];
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "w", 1), gap] })))).toEqual(["w 01-04T11:00"]);
	});

	it("stacks only pairs on the allow-list", () => {
		const fixed = [{ id: "pin", blockTypeId: "p", ...span(4, "07:00", "09:00") }];
		const awake = { ...all("00:00", "00:00"), mon: { start: "07:00", end: "10:00" } } as SolveInput["awake"];
		const allow = rule("o", { type: "overlap-allow", a: "p", b: "b" });
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "b", 1), allow] })))).toEqual(["b 01-04T07:00 stacked"]);
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "b", 1)] })))).toEqual(["b 01-04T09:00"]);
	});

	it("stacks fully inside an allowed partner rather than partly overlapping it", () => {
		const fixed = [{ id: "pin", blockTypeId: "p", ...span(4, "09:00", "11:00") }];
		const awake = { ...all("00:00", "00:00"), mon: { start: "07:00", end: "12:00" } } as SolveInput["awake"];
		const allow = rule("o", { type: "overlap-allow", a: "p", b: "b" });
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "b", 1), allow] })))).toEqual(["b 01-04T09:00 stacked"]);
	});

	it("never places a partial overlap when the allowance requires fully inside", () => {
		const fixed = [{ id: "pin", blockTypeId: "p", ...span(4, "09:00", "09:30") }];
		const awake = { ...all("00:00", "00:00"), mon: { start: "08:30", end: "10:30" } } as SolveInput["awake"];
		const partial = rule("o", { type: "overlap-allow", a: "p", b: "b" });
		const inside = rule("o", { type: "overlap-allow", a: "b", b: "p", full: true });
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "b", 1), partial] })))).toEqual(["b 01-04T08:30"]);
		// A 1 h Bike can't fit inside 30 min of Project work, so it must not touch it at all.
		expect(fmt(solve(base({ awake, fixed, rules: [quota("q", "b", 1), inside] })))).toEqual(["b 01-04T09:30"]);
	});

	it("plans around busy time and counts pinned blocks toward goals", () => {
		const busy = [span(4, "07:00", "08:00")];
		const fixed = [{ id: "pin", blockTypeId: "w", ...span(5, "12:00", "13:00") }];
		expect(fmt(solve(base({ busy, fixed, rules: [quota("q", "w", 2)] })))).toEqual(["w 01-04T08:00"]);
	});

	it("fills minute goals and per-day goals", () => {
		const minutes = quota("q", "p", 300, 1, { unit: "minutes" }); // 2 h + 2 h + 1 h
		expect(
			solve(base({ rules: [minutes] })).proposed.map((p) => (p.end.getTime() - p.start.getTime()) / 60_000),
		).toEqual([120, 120, 60]);
		const daily = quota("d", "s", 1, 1, { period: "day" });
		expect(solve(base({ rules: [daily] })).proposed).toHaveLength(7);
	});

	it("is deterministic", () => {
		const input = base({ rules: [quota("a", "w", 3), quota("b", "p", 2, 2)] });
		expect(fmt(solve(input))).toEqual(fmt(solve(input)));
	});
});

describe("solve fasts", () => {
	const eatTypes = [...types, { id: "lunch", defaultDurationMin: 60, eating: true }];
	const fastRule = (over: Partial<Extract<Rule["params"], { type: "fast" }>> = {}) =>
		rule("f", { type: "fast", hours: 16, days: ["mon", "tue"], startBy: "20:00", ...over });
	const fastsOf = (r: ReturnType<typeof solve>) =>
		r.fasts.map(
			(f) => `${f.start.toISOString().slice(5, 16)}-${f.end.toISOString().slice(5, 16)}${f.shifted ? " shifted" : ""}`,
		);

	it("plans a fast from its start-by time on each of its days", () => {
		const r = solve(base({ rules: [fastRule()] }));
		expect(fastsOf(r)).toEqual(["01-04T20:00-01-05T12:00", "01-05T20:00-01-06T12:00"]);
		expect(r.fasts[0]).toMatchObject({ ruleId: "f", goalMin: 960 });
	});

	it("keeps eating blocks out of fasts and lets other blocks overlap them", () => {
		const r = solve(
			base({
				types: eatTypes,
				awake: all("07:00", "23:00"),
				rules: [
					fastRule({ days: ["mon"] }),
					quota("l", "lunch", 1, 1, { period: "day", days: ["tue"] }),
					quota("w", "w", 1, 2, { period: "day", days: ["tue"] }),
				],
			}),
		);
		expect(fmt(r)).toEqual(["lunch 01-05T12:00", "w 01-05T07:00"]);
	});

	it("pushes a fast past a kept eating block and skips one already kept or in the past", () => {
		const dinner = { id: "d", blockTypeId: "lunch", ...span(4, "20:30", "21:30") };
		const r = solve(
			base({
				types: eatTypes,
				now: at(4, "12:00"),
				fixed: [dinner],
				fixedFasts: [span(5, "20:00", "23:59")],
				rules: [fastRule({ days: ["sun", "mon", "tue"] })],
			}),
		);
		// Mon pushed to 21:30; Tue overlaps a kept fast; Sun 10 Jan is in the week too.
		expect(fastsOf(r)).toEqual(["01-04T21:30-01-05T13:30 shifted", "01-10T20:00-01-11T12:00"]);
	});
});
