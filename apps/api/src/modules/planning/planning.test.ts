import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
const ids: Record<string, string> = {};
const week = "2027-01-04"; // Monday; London winter = UTC
const range = "/v1/blocks?from=2027-01-04T00:00:00.000Z&to=2027-01-11T00:00:00.000Z";
type B = { id: string; blockTypeId: string; startsAt: string; pinned: boolean; source: string };
const show = (bs: { blockTypeId: string; startsAt: string }[]) =>
	bs.map((b) => `${b.blockTypeId === ids.Workout ? "W" : "S"} ${b.startsAt.slice(5, 16)}`);

beforeAll(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2027-01-03T12:00:00Z"));
	ctx = await setupApp();
	for (const [name, kind, defaultDurationMin] of [
		["Workout", "body", 60],
		["Shower", "care", 15],
	] as const)
		ids[name] = (
			await (
				await ctx.owner.post("/v1/block-types", { name, kind, defaultDurationMin, notify: true, notifyLeadMin: 5 })
			).json()
		).id;
	await ctx.owner.post("/v1/rules", {
		type: "quota",
		blockTypeId: ids.Workout,
		amount: 2,
		unit: "blocks",
		period: "week",
		priority: 1,
	});
	await ctx.owner.post("/v1/rules", {
		type: "follows",
		blockTypeId: ids.Workout,
		followerTypeId: ids.Shower,
		gapMin: 0,
	});
});
afterAll(() => vi.useRealTimers());

describe("plans", () => {
	it("previews a week without saving anything", async () => {
		const res = await ctx.owner.post("/v1/plans/preview", { week });
		expect(res.status).toBe(200);
		const plan = await res.json();
		expect(show(plan.proposed)).toEqual(["W 01-04T07:00", "S 01-04T08:00", "W 01-05T07:00", "S 01-05T08:00"]);
		expect(plan).toMatchObject({ removed: [], unfit: [] });
		expect((await (await ctx.owner.get(range)).json()).data).toEqual([]);
	});

	it("accepts the previewed plan as unpinned solver blocks, refusing a stale preview", async () => {
		const { planHash } = await (await ctx.owner.post("/v1/plans/preview", { week })).json();
		const stale = await ctx.owner.post("/v1/plans/accept", { week, planHash: "not-the-hash" });
		expect(stale.status).toBe(409);
		expect(await stale.json()).toMatchObject({ code: "plan_changed" });

		const res = await ctx.owner.post("/v1/plans/accept", { week, planHash });
		expect(await res.json()).toEqual({ placed: 4, removed: 0, fasts: 0 });
		const { data } = await (await ctx.owner.get(range)).json();
		expect(data.map((b: B) => [b.source, b.pinned])).toEqual(Array(4).fill(["solver", false]));
	});

	it("keeps blocks moved by hand (they become pinned) and replans the rest", async () => {
		const { data } = await (await ctx.owner.get(range)).json();
		const tuesday = data.find((b: B) => b.blockTypeId === ids.Workout && b.startsAt.startsWith("2027-01-05"));
		await ctx.owner.patch(`/v1/blocks/${tuesday.id}`, {
			startsAt: "2027-01-05T18:00:00.000Z",
			endsAt: "2027-01-05T19:00:00.000Z",
		});

		const plan = await (await ctx.owner.post("/v1/plans/preview", { week })).json();
		expect(plan.removed).toHaveLength(3); // the other solver blocks are replaced
		expect(plan.removed).not.toContain(tuesday.id);
		// The pinned Tuesday workout counts, so one more workout (with its shower) is planned.
		expect(show(plan.proposed)).toEqual(["W 01-04T07:00", "S 01-04T08:00"]);
	});

	it("never places a block over an event", async () => {
		await ctx.owner.post("/v1/events", {
			title: "Dentist",
			startsAt: "2027-01-11T07:00:00.000Z",
			endsAt: "2027-01-11T09:00:00.000Z",
		});
		const plan = await (await ctx.owner.post("/v1/plans/preview", { week: "2027-01-11" })).json();
		expect(show(plan.proposed)).toEqual(["W 01-11T09:00", "S 01-11T10:00", "W 01-12T07:00", "S 01-12T08:00"]);
	});

	it("lists clashes and moves only the clashing block (with its companion) in clashes mode", async () => {
		const wk = "2027-01-18";
		const wkRange = "from=2027-01-18T00:00:00.000Z&to=2027-01-25T00:00:00.000Z";
		const rest = await (await ctx.owner.post("/v1/plans/preview", { week: wk })).json();
		await ctx.owner.post("/v1/plans/accept", { week: wk, planHash: rest.planHash });
		const { data: placed } = await (await ctx.owner.get(`/v1/blocks?${wkRange}`)).json();
		const tue = placed.find((b: B) => b.startsAt === "2027-01-19T07:00:00.000Z");
		const shower = placed.find((b: B) => b.startsAt === "2027-01-19T08:00:00.000Z");
		await ctx.owner.post("/v1/events", {
			title: "Call",
			startsAt: "2027-01-19T07:30:00.000Z",
			endsAt: "2027-01-19T08:00:00.000Z",
		});
		const manual = await (
			await ctx.owner.post("/v1/blocks", {
				blockTypeId: ids.Shower,
				startsAt: "2027-01-20T12:00:00.000Z",
				endsAt: "2027-01-20T12:15:00.000Z",
			})
		).json();
		await ctx.owner.post("/v1/events", {
			title: "Lunch out",
			startsAt: "2027-01-20T12:00:00.000Z",
			endsAt: "2027-01-20T13:00:00.000Z",
		});

		const clashes = (await (await ctx.owner.get(`/v1/clashes?${wkRange}`)).json()).data;
		expect(clashes).toEqual([
			{ blockId: tue.id, fixable: true, with: { kind: "event", title: "Call" } },
			{ blockId: manual.id, fixable: false, with: { kind: "event", title: "Lunch out" } },
		]);
		const warnings = (await (await ctx.owner.get(`/v1/rule-violations?${wkRange}`)).json()).data;
		expect(warnings.map((v: { message: string }) => v.message)).toContain("Workout overlaps Call");

		const fix = await (await ctx.owner.post("/v1/plans/preview", { week: wk, mode: "clashes" })).json();
		expect(fix.mode).toBe("clashes");
		expect(fix.removed.sort()).toEqual([tue.id, shower.id].sort());
		expect(show(fix.proposed)).toEqual(["W 01-19T08:00", "S 01-19T09:00"]);
		const rest2 = await (await ctx.owner.post("/v1/plans/preview", { week: wk })).json();
		expect(rest2.planHash).not.toBe(fix.planHash);
		const stale = await ctx.owner.post("/v1/plans/accept", { week: wk, planHash: fix.planHash });
		expect(stale.status).toBe(409); // a clashes preview can't be accepted as a rest plan

		expect(
			(await ctx.owner.post("/v1/plans/accept", { week: wk, mode: "clashes", planHash: fix.planHash })).status,
		).toBe(200);
		const after = (await (await ctx.owner.get(`/v1/clashes?${wkRange}`)).json()).data;
		expect(after.map((c: { blockId: string }) => c.blockId)).toEqual([manual.id]);
	});

	it("explains goals that didn't fit", async () => {
		await ctx.owner.post("/v1/rules", {
			type: "window",
			blockTypeId: ids.Workout,
			days: ["sat"],
			start: "09:00",
			end: "09:30",
			hard: true,
		});
		const plan = await (await ctx.owner.post("/v1/plans/preview", { week })).json();
		expect(plan.unfit.map((u: { message: string }) => u.message)).toEqual(["Workout: 1 of 2 this week didn't fit"]);
	});
});
