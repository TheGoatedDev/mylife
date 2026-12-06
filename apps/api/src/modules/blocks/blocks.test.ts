import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
let typeId: string;
const at = (day: number, hm: string) => `2026-12-${String(day).padStart(2, "0")}T${hm}:00.000Z`;

beforeAll(async () => {
	ctx = await setupApp();
	const res = await ctx.owner.post("/v1/block-types", {
		name: "Workout",
		kind: "body",
		defaultDurationMin: 60,
		notify: true,
		notifyLeadMin: 5,
	});
	typeId = (await res.json()).id;
});

const range = (from: string, to: string) => `/v1/blocks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

describe("blocks", () => {
	it("requires a session", async () => {
		expect((await ctx.app.request(range(at(7, "00:00"), at(14, "00:00")))).status).toBe(401);
	});

	it("creates a pinned manual block", async () => {
		const res = await ctx.owner.post("/v1/blocks", {
			blockTypeId: typeId,
			startsAt: at(7, "17:30"),
			endsAt: at(7, "18:30"),
		});
		expect(res.status).toBe(201);
		const created = await res.json();
		expect(created).toMatchObject({ pinned: true, source: "manual", startsAt: at(7, "17:30") });
		expect(await (await ctx.owner.get(`/v1/blocks/${created.id}`)).json()).toEqual(created);
		expect((await ctx.other.get(`/v1/blocks/${created.id}`)).status).toBe(404);
	});

	it("rejects off-grid times, reversed spans and unknown types with 422", async () => {
		const offGrid = await ctx.owner.post("/v1/blocks", {
			blockTypeId: typeId,
			startsAt: at(7, "09:05"),
			endsAt: at(7, "10:00"),
		});
		expect(offGrid.status).toBe(422);
		const reversed = await ctx.owner.post("/v1/blocks", {
			blockTypeId: typeId,
			startsAt: at(7, "10:00"),
			endsAt: at(7, "09:00"),
		});
		expect((await reversed.json()).errors).toContainEqual(expect.objectContaining({ path: "endsAt" }));
		const unknown = await ctx.owner.post("/v1/blocks", {
			blockTypeId: "nope",
			startsAt: at(7, "09:00"),
			endsAt: at(7, "10:00"),
		});
		expect((await unknown.json()).errors).toContainEqual(expect.objectContaining({ path: "blockTypeId" }));
	});

	it("lists blocks overlapping the range only", async () => {
		await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt: at(13, "23:00"), endsAt: at(14, "01:00") }); // crosses the edge
		await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt: at(14, "09:00"), endsAt: at(14, "10:00") }); // outside
		const { data } = await (await ctx.owner.get(range(at(7, "00:00"), at(14, "00:00")))).json();
		expect(data.map((b: { startsAt: string }) => b.startsAt)).toEqual([at(7, "17:30"), at(13, "23:00")]);
	});

	it("rejects ranges over 42 days", async () => {
		expect((await ctx.owner.get(range(at(1, "00:00"), "2027-02-01T00:00:00.000Z"))).status).toBe(422);
	});

	it("moves and resizes with merge-patch, validating the merged span", async () => {
		const { id } = await (
			await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt: at(8, "07:00"), endsAt: at(8, "08:00") })
		).json();
		const moved = await ctx.owner.patch(`/v1/blocks/${id}`, { startsAt: at(8, "09:00"), endsAt: at(8, "10:30") });
		expect(await moved.json()).toMatchObject({ startsAt: at(8, "09:00"), endsAt: at(8, "10:30") });
		const bad = await ctx.owner.patch(`/v1/blocks/${id}`, { startsAt: at(8, "11:00") }); // now after endsAt
		expect(bad.status).toBe(422);
	});

	it("isolates users and deletes", async () => {
		const { id } = await (
			await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt: at(9, "07:00"), endsAt: at(9, "08:00") })
		).json();
		expect((await ctx.other.del(`/v1/blocks/${id}`)).status).toBe(404);
		expect(
			(await ctx.other.post("/v1/blocks", { blockTypeId: typeId, startsAt: at(9, "07:00"), endsAt: at(9, "08:00") }))
				.status,
		).toBe(422);
		expect((await ctx.owner.del(`/v1/blocks/${id}`)).status).toBe(204);
		expect((await ctx.owner.del(`/v1/blocks/${id}`)).status).toBe(404);
	});
});
