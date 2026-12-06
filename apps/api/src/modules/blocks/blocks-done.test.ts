import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
let typeId: string;
const hoursAgo = (h: number) => {
	const d = new Date(Date.now() - h * 3_600_000);
	d.setUTCMinutes(0, 0, 0);
	return d.toISOString();
};
const place = async (startsAt: string, endsAt: string) =>
	(await (await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt, endsAt })).json()).id as string;

beforeAll(async () => {
	ctx = await setupApp();
	const res = await ctx.owner.post("/v1/block-types", {
		name: "Bike",
		kind: "body",
		defaultDurationMin: 60,
		notify: false,
		notifyLeadMin: 5,
		kcalPerHour: 400,
	});
	const type = await res.json();
	expect(type.kcalPerHour).toBe(400);
	typeId = type.id;
});

describe("marking blocks done", () => {
	it("refuses a block that hasn't started", async () => {
		const id = await place(hoursAgo(-48), hoursAgo(-49));
		const res = await ctx.owner.post(`/v1/blocks/${id}/done`, { kcal: 300 });
		expect(res.status).toBe(409);
		expect((await res.json()).code).toBe("block_not_started");
	});

	it("marks a started block done, pins and locks it, and undo unlocks it", async () => {
		const id = await place(hoursAgo(3), hoursAgo(2));
		const done = await ctx.owner.post(`/v1/blocks/${id}/done`, { kcal: 350 });
		expect(done.status).toBe(200);
		expect(await done.json()).toMatchObject({ kcal: 350, pinned: true, doneAt: expect.any(String) });
		expect((await ctx.other.post(`/v1/blocks/${id}/done`, { kcal: 1 })).status).toBe(404);

		const move = await ctx.owner.patch(`/v1/blocks/${id}`, { startsAt: hoursAgo(4) });
		expect(move.status).toBe(409);
		expect((await move.json()).code).toBe("block_done");
		expect((await ctx.owner.del(`/v1/blocks/${id}`)).status).toBe(409);

		const undone = await ctx.owner.del(`/v1/blocks/${id}/done`);
		expect(await undone.json()).toMatchObject({ kcal: null, doneAt: null });
		expect((await ctx.owner.del(`/v1/blocks/${id}`)).status).toBe(204);
	});

	it("rejects negative kcal", async () => {
		const id = await place(hoursAgo(6), hoursAgo(5));
		expect((await ctx.owner.post(`/v1/blocks/${id}/done`, { kcal: -1 })).status).toBe(422);
	});
});
