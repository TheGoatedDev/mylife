import { describe, expect, it } from "vitest";
import { daysText, ruleText } from "./rule-text";

const name = (id: string) => ({ w: "Workout", s: "Shower", p: "Project work" })[id] ?? id;

describe("ruleText", () => {
	it("reads each rule type as a sentence", () => {
		expect(ruleText({ type: "follows", blockTypeId: "w", followerTypeId: "s", gapMin: 0 }, name)).toBe(
			"Shower follows Workout",
		);
		expect(ruleText({ type: "precedes", blockTypeId: "w", precederTypeId: "s", gapMin: 15 }, name)).toBe(
			"Shower comes before Workout, 15 min before",
		);
		expect(ruleText({ type: "gap", a: "w", b: "p", minGapMin: 120 }, name)).toBe(
			"Keep Workout and Project work at least 2 h apart",
		);
		expect(
			ruleText(
				{
					type: "window",
					blockTypeId: "w",
					days: ["mon", "tue", "wed", "thu", "fri"],
					start: "07:00",
					end: "20:00",
					hard: true,
				},
				name,
			),
		).toBe("Workout only 07:00–20:00, Mon–Fri");
		expect(ruleText({ type: "overlap-allow", a: "p", b: "busy" }, name)).toBe("Project work can overlap busy time");
	});

	it("names days", () => {
		expect(daysText(["sat", "sun"])).toBe("Sat, Sun");
		expect(daysText(["mon", "wed", "fri"])).toBe("Mon, Wed, Fri");
		expect(daysText(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).toBe("every day");
	});
});
