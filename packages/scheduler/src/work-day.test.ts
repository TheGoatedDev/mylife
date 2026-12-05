import type { Rule } from "@mylife/contracts";
import { describe, expect, it } from "vitest";
import { type SolveInput, solve } from "./solve";
import { weekDates } from "./time";

// Mon 4 Jan 2027, London winter = UTC. Only Monday is awake, so each test is one work day.
const at = (hm: string) => new Date(`2027-01-04T${hm}:00.000Z`);
const off = { start: "00:00", end: "00:00" };
const awake = { mon: { start: "07:00", end: "23:00" }, tue: off, wed: off, thu: off, fri: off, sat: off, sun: off };
const rule = (id: string, params: Rule["params"]): Rule => ({ id, params });
const types = [
	{ id: "work", defaultDurationMin: 60 },
	{ id: "lunch", defaultDurationMin: 60 },
	{ id: "pad", defaultDurationMin: 60 },
	{ id: "proj", defaultDurationMin: 120 },
];
const weekdays = ["mon"] as "mon"[]; // one work day keeps each test to Monday
const workDay = (extra: Rule[] = []) => [
	rule("c", { type: "container", blockTypeId: "work", days: weekdays, start: "08:00", end: "17:00", cutBy: ["lunch"] }),
	rule("l", {
		type: "quota",
		blockTypeId: "lunch",
		amount: 1,
		unit: "blocks",
		period: "day",
		priority: 1,
		days: weekdays,
	}),
	rule("lw", { type: "window", blockTypeId: "lunch", days: weekdays, start: "12:00", end: "15:00", hard: true }),
	rule("r", {
		type: "repeat-inside",
		blockTypeId: "pad",
		containerTypeId: "work",
		lengthMin: 60,
		gapMin: 30,
		gapMaxMin: 60,
	}),
	rule("o", { type: "overlap-allow", a: "pad", b: "work", full: true }),
	...extra,
];
const plan = (rules: Rule[], busy: { start: Date; end: Date }[] = []) =>
	solve({
		weekDates: weekDates("2027-01-04"),
		now: at("00:00"),
		timezone: "Europe/London",
		awake,
		rules,
		types,
		fixed: [],
		busy,
	} as SolveInput);
const show = (r: ReturnType<typeof plan>, type: string) =>
	r.proposed
		.filter((p) => p.blockTypeId === type)
		.map((p) => `${p.start.toISOString().slice(11, 16)}-${p.end.toISOString().slice(11, 16)}`);

describe("work day", () => {
	it("splits Work around lunch and fills it with walking pad, stopping for busy time", () => {
		const r = plan(workDay(), [{ start: at("15:00"), end: at("16:00") }]);
		expect(show(r, "lunch")).toEqual(["12:00-13:00"]);
		expect(show(r, "work")).toEqual(["08:00-12:00", "13:00-17:00"]);
		expect(show(r, "pad")).toEqual(["08:00-09:00", "09:30-10:30", "11:00-12:00", "13:00-14:00", "16:00-17:00"]);
		expect(r.unfit).toEqual([]);
	});

	it("moves lunch to the next free hour when busy, and reports it when there is none by 14:00", () => {
		expect(show(plan(workDay(), [{ start: at("12:00"), end: at("13:30") }]), "lunch")).toEqual(["13:30-14:30"]);
		const r = plan(workDay(), [{ start: at("12:00"), end: at("15:00") }]);
		expect(show(r, "lunch")).toEqual([]);
		expect(r.unfit.map((u) => u.blockTypeId)).toEqual(["lunch"]);
		expect(show(r, "work")).toEqual(["08:00-17:00"]);
	});

	it("caps walking pad per day", () => {
		const capped = workDay().map((x) =>
			x.params.type === "repeat-inside" ? rule("r", { ...x.params, capMinPerDay: 120 }) : x,
		);
		expect(show(plan(capped), "pad")).toEqual(["08:00-09:00", "09:30-10:30"]);
	});

	it("keeps other blocks out of the container unless they may overlap it", () => {
		const r = plan(
			workDay([
				rule("p", { type: "quota", blockTypeId: "proj", amount: 1, unit: "blocks", period: "week", priority: 2 }),
			]),
		);
		expect(show(r, "proj")).toEqual(["17:00-19:00"]); // 07:00-09:00 would run into Work
	});
});
