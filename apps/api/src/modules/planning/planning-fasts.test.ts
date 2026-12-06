import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
const week = "2027-01-04"; // Monday; London winter = UTC
const fastRange = "/v1/fasts?from=2027-01-04T00:00:00.000Z&to=2027-01-11T00:00:00.000Z";
const blockRange = "/v1/blocks?from=2027-01-04T00:00:00.000Z&to=2027-01-11T00:00:00.000Z";
const accept = async () => {
	const { planHash } = await (await ctx.owner.post("/v1/plans/preview", { week })).json();
	return await (await ctx.owner.post("/v1/plans/accept", { week, planHash })).json();
};

beforeAll(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2027-01-03T12:00:00Z"));
	ctx = await setupApp();
	const lunch = await (
		await ctx.owner.post("/v1/block-types", {
			name: "Lunch",
			kind: "care",
			defaultDurationMin: 60,
			notify: false,
			notifyLeadMin: 0,
			eating: true,
		})
	).json();
	expect(lunch.eating).toBe(true);
	await ctx.owner.post("/v1/rules", {
		type: "quota",
		blockTypeId: lunch.id,
		amount: 1,
		unit: "blocks",
		period: "day",
		priority: 1,
		days: ["tue"],
	});
	const rule = await ctx.owner.post("/v1/rules", { type: "fast", hours: 16, days: ["mon", "tue"], startBy: "20:00" });
	expect(rule.status).toBe(201);
});
afterAll(() => vi.useRealTimers());

describe("plans with fasts", () => {
	it("previews fasts and keeps meals out of them", async () => {
		const plan = await (await ctx.owner.post("/v1/plans/preview", { week })).json();
		expect(plan.proposedFasts).toEqual([
			{ startsAt: "2027-01-04T20:00:00.000Z", endsAt: "2027-01-05T12:00:00.000Z", goalMin: 960 },
			{ startsAt: "2027-01-05T20:00:00.000Z", endsAt: "2027-01-06T12:00:00.000Z", goalMin: 960 },
		]);
		// Tuesday's lunch waits for Monday night's fast to end at 12:00.
		expect(plan.proposed.map((p: { startsAt: string }) => p.startsAt)).toEqual(["2027-01-05T12:00:00.000Z"]);
	});

	it("saves planned fasts on accept, replans them, and keeps one the owner edited", async () => {
		expect(await accept()).toMatchObject({ placed: 1, fasts: 2 });
		const saved = (await (await ctx.owner.get(fastRange)).json()).data;
		expect(saved).toHaveLength(2);
		expect(saved[0]).toMatchObject({
			source: "solver",
			pinned: false,
			startsAt: "2027-01-04T20:00:00.000Z",
			plannedStartsAt: "2027-01-04T20:00:00.000Z",
			goalMin: 960,
		});

		await ctx.owner.patch(`/v1/fasts/${saved[0].id}`, { startsAt: "2027-01-04T21:00:00.000Z" });
		expect(await accept()).toMatchObject({ fasts: 1 });
		const after = (await (await ctx.owner.get(fastRange)).json()).data;
		expect(after).toHaveLength(2);
		expect(after[0]).toMatchObject({ id: saved[0].id, pinned: true, startsAt: "2027-01-04T21:00:00.000Z" });
		expect(after[1].id).not.toBe(saved[1].id);
		expect((await (await ctx.owner.get(blockRange)).json()).data).toHaveLength(1);
	});
});
