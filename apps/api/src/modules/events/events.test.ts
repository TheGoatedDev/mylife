import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
const at = (day: number, hm: string) => `2026-12-${String(day).padStart(2, "0")}T${hm}:00.000Z`;
const range = `/v1/events?from=${encodeURIComponent(at(7, "00:00"))}&to=${encodeURIComponent(at(14, "00:00"))}`;

beforeAll(async () => {
	ctx = await setupApp();
});

describe("events", () => {
	it("requires a session", async () => {
		expect((await ctx.app.request(range)).status).toBe(401);
	});

	it("creates, lists, edits and deletes an event for its owner only", async () => {
		const res = await ctx.owner.post("/v1/events", {
			title: " Dentist ",
			startsAt: at(8, "14:00"),
			endsAt: at(8, "15:00"),
		});
		expect(res.status).toBe(201);
		const created = await res.json();
		expect(created).toMatchObject({ title: "Dentist", remind: true, startsAt: at(8, "14:00") });

		expect((await (await ctx.owner.get(range)).json()).data).toEqual([created]);
		expect((await (await ctx.other.get(range)).json()).data).toEqual([]);
		expect((await ctx.other.patch(`/v1/events/${created.id}`, { title: "Mine" })).status).toBe(404);
		expect(await (await ctx.owner.get(`/v1/events/${created.id}`)).json()).toEqual(created);
		expect((await ctx.other.get(`/v1/events/${created.id}`)).status).toBe(404);

		const moved = await ctx.owner.patch(`/v1/events/${created.id}`, {
			startsAt: at(8, "15:00"),
			endsAt: at(8, "16:00"),
			remind: false,
		});
		expect(await moved.json()).toMatchObject({ title: "Dentist", startsAt: at(8, "15:00"), remind: false });

		expect((await ctx.other.del(`/v1/events/${created.id}`)).status).toBe(404);
		expect((await ctx.owner.del(`/v1/events/${created.id}`)).status).toBe(204);
		expect((await (await ctx.owner.get(range)).json()).data).toEqual([]);
	});

	it("rejects an empty title, off-grid times and a reversed span with 422", async () => {
		const empty = await ctx.owner.post("/v1/events", { title: "  ", startsAt: at(8, "14:00"), endsAt: at(8, "15:00") });
		expect((await empty.json()).errors).toContainEqual(expect.objectContaining({ path: "title" }));
		const offGrid = await ctx.owner.post("/v1/events", {
			title: "X",
			startsAt: at(8, "14:05"),
			endsAt: at(8, "15:00"),
		});
		expect(offGrid.status).toBe(422);
		const created = await (
			await ctx.owner.post("/v1/events", { title: "X", startsAt: at(9, "14:00"), endsAt: at(9, "15:00") })
		).json();
		const reversed = await ctx.owner.patch(`/v1/events/${created.id}`, { endsAt: at(9, "13:00") });
		expect((await reversed.json()).errors).toContainEqual(
			expect.objectContaining({ path: "endsAt", message: "End must be after start" }),
		);
	});
});
