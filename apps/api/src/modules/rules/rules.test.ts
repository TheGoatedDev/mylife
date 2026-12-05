import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
const ids: Record<string, string> = {};
const at = (day: number, hm: string) => `2027-01-${String(day).padStart(2, "0")}T${hm}:00.000Z`; // London winter = UTC

beforeAll(async () => {
	ctx = await setupApp();
	for (const [name, kind, defaultDurationMin] of [
		["Workout", "body", 60],
		["Shower", "care", 15],
		["Lunch", "care", 60],
	] as const) {
		const res = await ctx.owner.post("/v1/block-types", {
			name,
			kind,
			defaultDurationMin,
			notify: true,
			notifyLeadMin: 5,
		});
		ids[name] = (await res.json()).id;
	}
});

const range = "/v1/rule-violations?from=2027-01-04T00:00:00.000Z&to=2027-01-11T00:00:00.000Z";

describe("rules", () => {
	it("creates, lists and validates rules", async () => {
		const follows = { type: "follows", blockTypeId: ids.Workout, followerTypeId: ids.Shower, gapMin: 0 };
		const res = await ctx.owner.post("/v1/rules", follows);
		expect(res.status).toBe(201);
		expect(await res.json()).toMatchObject({ params: follows });
		expect((await (await ctx.owner.get("/v1/rules")).json()).data).toHaveLength(1);
		expect((await ctx.owner.post("/v1/rules", { ...follows, followerTypeId: "nope" })).status).toBe(422);
		const badWindow = {
			type: "window",
			blockTypeId: ids.Workout,
			days: ["mon"],
			start: "20:00",
			end: "07:00",
			hard: true,
		};
		expect((await ctx.owner.post("/v1/rules", badWindow)).status).toBe(422);
		expect((await (await ctx.other.get("/v1/rules")).json()).data).toEqual([]);
	});

	it("dropping a Workout adds a Shower 15 min block right after it", async () => {
		await ctx.owner.post("/v1/blocks", { blockTypeId: ids.Workout, startsAt: at(4, "17:30"), endsAt: at(4, "18:30") });
		const { data } = await (
			await ctx.owner.get("/v1/blocks?from=2027-01-04T00:00:00.000Z&to=2027-01-05T00:00:00.000Z")
		).json();
		expect(
			data.map((b: { blockTypeId: string; startsAt: string; endsAt: string }) => [b.blockTypeId, b.startsAt, b.endsAt]),
		).toEqual([
			[ids.Workout, at(4, "17:30"), at(4, "18:30")],
			[ids.Shower, at(4, "18:30"), at(4, "18:45")],
		]);
	});

	it("reports hard-window and overlap warnings for the range", async () => {
		await ctx.owner.post("/v1/rules", {
			type: "window",
			blockTypeId: ids.Workout,
			days: ["mon", "tue", "wed", "thu", "fri"],
			start: "07:00",
			end: "20:00",
			hard: true,
		});
		await ctx.owner.post("/v1/blocks", { blockTypeId: ids.Workout, startsAt: at(5, "06:00"), endsAt: at(5, "07:00") });
		await ctx.owner.post("/v1/blocks", { blockTypeId: ids.Lunch, startsAt: at(5, "06:30"), endsAt: at(5, "07:30") });
		const { data } = await (await ctx.owner.get(range)).json();
		expect(data.map((v: { ruleType: string; message: string }) => `${v.ruleType}: ${v.message}`)).toEqual([
			"window: Workout 06:00–07:00 is outside its window (07:00–20:00, Mon–Fri)",
			"overlap: Workout overlaps Lunch",
			"overlap: Lunch overlaps Shower",
		]);
	});

	it("replaces and deletes rules; a type used by a rule can't be deleted", async () => {
		const { id } = await (
			await ctx.owner.post("/v1/rules", { type: "gap", a: ids.Workout, b: ids.Lunch, minGapMin: 120 })
		).json();
		const replaced = await ctx.owner.put(`/v1/rules/${id}`, {
			type: "gap",
			a: ids.Workout,
			b: ids.Lunch,
			minGapMin: 60,
		});
		expect(await replaced.json()).toMatchObject({ params: { minGapMin: 60 } });
		expect((await ctx.other.del(`/v1/rules/${id}`)).status).toBe(404);

		const stretch = await (
			await ctx.owner.post("/v1/block-types", {
				name: "Stretch",
				kind: "body",
				defaultDurationMin: 15,
				notify: false,
				notifyLeadMin: 0,
			})
		).json();
		const r = await (
			await ctx.owner.post("/v1/rules", {
				type: "follows",
				blockTypeId: ids.Lunch,
				followerTypeId: stretch.id,
				gapMin: 0,
			})
		).json();
		expect((await ctx.owner.del(`/v1/block-types/${stretch.id}`)).status).toBe(409);
		expect((await ctx.owner.del(`/v1/rules/${r.id}`)).status).toBe(204);
		expect((await ctx.owner.del(`/v1/block-types/${stretch.id}`)).status).toBe(204);
	});
});
