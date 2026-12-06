import type { Rule } from "@mylife/contracts";
import { describe, expect, it } from "vitest";
import { companionsFor, findClashes, ruleViolations } from "./rules";

// London in winter = UTC, so wall-clock times below read as UTC instants.
const tz = "Europe/London";
const at = (day: number, hm: string) => new Date(`2027-01-${String(day).padStart(2, "0")}T${hm}:00.000Z`); // 4 Jan 2027 = Monday
const names: Record<string, string> = {
	w: "Workout",
	s: "Shower",
	l: "Lunch",
	p: "Project work",
	b: "Bike",
	u: "Warm-up",
};
const block = (id: string, blockTypeId: string, day: number, from: string, to: string) => ({
	id,
	blockTypeId,
	start: at(day, from),
	end: at(day, to),
});
const rule = (id: string, params: Rule["params"]): Rule => ({ id, params });
const check = (blocks: ReturnType<typeof block>[], rules: Rule[], busy: { start: Date; end: Date }[] = []) =>
	ruleViolations({ blocks, busy, rules, typeName: (id) => names[id] ?? id, timezone: tz });

describe("companionsFor", () => {
	const rules = [
		rule("f", { type: "follows", blockTypeId: "w", followerTypeId: "s", gapMin: 0 }),
		rule("p", { type: "precedes", blockTypeId: "w", precederTypeId: "u", gapMin: 15 }),
	];
	const durations: Record<string, number> = { s: 15, u: 10 };

	it("adds a follower right after and a preceder before, using their default lengths", () => {
		const out = companionsFor(
			{ blockTypeId: "w", start: at(4, "17:30"), end: at(4, "18:30") },
			rules,
			(id) => durations[id] ?? 60,
		);
		expect(out).toEqual([
			{ blockTypeId: "s", start: at(4, "18:30"), end: at(4, "18:45") },
			{ blockTypeId: "u", start: at(4, "17:05"), end: at(4, "17:15") },
		]);
	});

	it("adds nothing for types without rules", () => {
		expect(companionsFor({ blockTypeId: "l", start: at(4, "12:00"), end: at(4, "13:00") }, rules, () => 60)).toEqual(
			[],
		);
	});
});

describe("ruleViolations", () => {
	const window = rule("win", {
		type: "window",
		blockTypeId: "w",
		days: ["mon", "tue", "wed", "thu", "fri"],
		start: "07:00",
		end: "20:00",
		hard: true,
	});

	it("flags a block outside its hard window, by time or by day", () => {
		const v = check(
			[
				block("early", "w", 4, "06:00", "07:00"),
				block("sat", "w", 9, "10:00", "11:00"),
				block("ok", "w", 5, "17:30", "18:30"),
			],
			[window],
		);
		expect(v.map((x) => [x.ruleType, x.blockIds])).toEqual([
			["window", ["early"]],
			["window", ["sat"]],
		]);
		expect(v[0]?.message).toBe("Workout 06:00–07:00 is outside its window (07:00–20:00, Mon–Fri)");
	});

	it("ignores soft windows when placing by hand", () => {
		expect(
			check(
				[block("early", "w", 4, "06:00", "07:00")],
				[rule("soft", { ...window.params, hard: false } as Rule["params"])],
			),
		).toEqual([]);
	});

	it("uses the owner's timezone, not UTC", () => {
		// 07:30 BST in June is 06:30 UTC: inside the window locally.
		const june = {
			id: "j",
			blockTypeId: "w",
			start: new Date("2027-06-07T06:30:00Z"),
			end: new Date("2027-06-07T07:30:00Z"),
		};
		expect(
			ruleViolations({ blocks: [june], busy: [], rules: [window], typeName: (id) => names[id] ?? id, timezone: tz }),
		).toEqual([]);
	});

	it("flags blocks closer than a gap rule allows, in either order", () => {
		const gap = rule("g", { type: "gap", a: "w", b: "l", minGapMin: 120 });
		const v = check(
			[
				block("lunch", "l", 4, "12:00", "13:00"),
				block("w1", "w", 4, "14:00", "15:00"),
				block("w2", "w", 4, "16:00", "17:00"),
			],
			[gap],
		);
		expect(v).toEqual([
			{ ruleId: "g", ruleType: "gap", blockIds: ["lunch", "w1"], message: "Lunch and Workout need 2 h between them" },
		]);
	});

	it("flags overlaps unless the pair is allowed, including busy time", () => {
		const allow = rule("o", { type: "overlap-allow", a: "p", b: "b" });
		const blocks = [
			block("proj", "p", 4, "19:00", "21:00"),
			block("bike", "b", 4, "19:30", "20:30"),
			block("w", "w", 4, "20:00", "21:00"),
		];
		const v = check(blocks, [allow], [{ start: at(4, "20:30"), end: at(4, "21:30") }]);
		expect(v.map((x) => x.message)).toEqual([
			"Project work overlaps Workout",
			"Bike overlaps Workout",
			"Project work overlaps busy time",
			"Workout overlaps busy time",
		]);
	});

	it("flags a partial overlap when the allowance requires one block fully inside the other", () => {
		const inside = rule("o", { type: "overlap-allow", a: "b", b: "p", full: true });
		expect(check([block("proj", "p", 4, "19:00", "21:00"), block("bike", "b", 4, "19:30", "20:30")], [inside])).toEqual(
			[],
		);
		expect(
			check([block("proj", "p", 4, "19:00", "21:00"), block("bike", "b", 4, "20:30", "21:30")], [inside]).map(
				(v) => v.message,
			),
		).toEqual(["Bike only partly overlaps Project work (it must sit fully inside)"]);
	});

	it("allows overlap with busy time when the allow-list says so", () => {
		const allow = rule("o", { type: "overlap-allow", a: "busy", b: "p" });
		expect(
			check([block("proj", "p", 4, "15:00", "16:00")], [allow], [{ start: at(4, "15:00"), end: at(4, "16:00") }]),
		).toEqual([]);
	});
});

describe("findClashes", () => {
	const dentist = { start: at(5, "14:00"), end: at(5, "15:00"), title: "Dentist" };
	it("finds blocks over busy time or events, naming the event", () => {
		const blocks = [block("bike", "b", 5, "14:30", "15:30"), block("w", "w", 5, "16:00", "17:00")];
		const found = findClashes(blocks, [dentist], []);
		expect(found.map((c) => [c.block.id, c.with.title, c.partly])).toEqual([["bike", "Dentist", false]]);
		expect(check(blocks, [], [dentist]).map((v) => v.message)).toEqual(["Bike overlaps Dentist"]);
	});

	it("respects an allowance to overlap busy time, and its full-inside condition", () => {
		const anyway = rule("o", { type: "overlap-allow", a: "p", b: "busy" });
		const inside = rule("o", { type: "overlap-allow", a: "busy", b: "p", full: true });
		const work = block("proj", "p", 5, "13:00", "17:00");
		expect(findClashes([work], [dentist], [anyway])).toEqual([]);
		expect(findClashes([work], [dentist], [inside])).toEqual([]);
		const short = block("proj", "p", 5, "14:30", "17:00");
		expect(findClashes([short], [dentist], [inside]).map((c) => c.partly)).toEqual([true]);
	});
});
