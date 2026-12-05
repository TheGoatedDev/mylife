import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
beforeAll(async () => {
	ctx = await setupApp();
});

const workout = { name: "Workout", kind: "body", defaultDurationMin: 60, notify: true, notifyLeadMin: 5 };

describe("block types", () => {
	it("creates, lists and returns Location", async () => {
		const res = await ctx.owner.post("/v1/block-types", workout);
		expect(res.status).toBe(201);
		const created = await res.json();
		expect(res.headers.get("location")).toBe(`/v1/block-types/${created.id}`);
		expect(created).toMatchObject(workout);
		const list = await (await ctx.owner.get("/v1/block-types")).json();
		expect(list).toEqual({ data: [created], nextCursor: null });
	});

	it("rejects a duplicate name with 409", async () => {
		const res = await ctx.owner.post("/v1/block-types", workout);
		expect(res.status).toBe(409);
		expect(await res.json()).toMatchObject({ code: "block_type_name_taken" });
	});

	it("validates input with 422 and field errors", async () => {
		const res = await ctx.owner.post("/v1/block-types", { ...workout, name: "Shower", defaultDurationMin: 20 });
		expect(res.status).toBe(422);
		expect((await res.json()).errors).toContainEqual(expect.objectContaining({ path: "defaultDurationMin" }));
	});

	it("patches with merge-patch and hides other users' types", async () => {
		const { id } = await (await ctx.owner.post("/v1/block-types", { ...workout, name: "Lunch", kind: "care" })).json();
		const res = await ctx.owner.patch(`/v1/block-types/${id}`, { notifyLeadMin: 10 });
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ name: "Lunch", notifyLeadMin: 10 });
		expect((await ctx.other.patch(`/v1/block-types/${id}`, { notify: false })).status).toBe(404);
		expect((await (await ctx.other.get("/v1/block-types")).json()).data).toEqual([]);
	});

	it("refuses to delete a type in use, deletes an unused one", async () => {
		const { id } = await (await ctx.owner.post("/v1/block-types", { ...workout, name: "Bike" })).json();
		await ctx.owner.post("/v1/blocks", {
			blockTypeId: id,
			startsAt: "2026-12-07T19:30:00.000Z",
			endsAt: "2026-12-07T20:30:00.000Z",
		});
		const inUse = await ctx.owner.del(`/v1/block-types/${id}`);
		expect(inUse.status).toBe(409);
		expect(await inUse.json()).toMatchObject({ code: "block_type_in_use" });

		const unused = await (await ctx.owner.post("/v1/block-types", { ...workout, name: "Stretch" })).json();
		expect((await ctx.owner.del(`/v1/block-types/${unused.id}`)).status).toBe(204);
		expect((await ctx.owner.del(`/v1/block-types/${unused.id}`)).status).toBe(404);
	});
});
