import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

beforeAll(async () => {
	ctx = await setupApp();
});

describe("fasts", () => {
	it("requires a session", async () => {
		expect((await ctx.app.request("/v1/fasts")).status).toBe(401);
	});

	it("starts one fast at a time, edits, ends and deletes it for its owner only", async () => {
		const res = await ctx.owner.post("/v1/fasts", { goalMin: 960 });
		expect(res.status).toBe(201);
		const fast = await res.json();
		expect(fast).toMatchObject({ goalMin: 960, endsAt: null, source: "manual", plannedStartsAt: null });

		const again = await ctx.owner.post("/v1/fasts", { goalMin: 960 });
		expect(again.status).toBe(409);
		expect((await again.json()).code).toBe("fast_running");
		// Another user's fast doesn't block, and isn't visible.
		expect((await ctx.other.post("/v1/fasts", { goalMin: 1080 })).status).toBe(201);
		expect((await ctx.other.patch(`/v1/fasts/${fast.id}`, { goalMin: 600 })).status).toBe(404);
		expect((await ctx.other.del(`/v1/fasts/${fast.id}`)).status).toBe(404);

		const started = hoursAgo(15);
		const moved = await ctx.owner.patch(`/v1/fasts/${fast.id}`, { startsAt: started });
		expect(await moved.json()).toMatchObject({ startsAt: started, endsAt: null });

		const ended = await ctx.owner.patch(`/v1/fasts/${fast.id}`, { endsAt: hoursAgo(1) });
		expect((await ended.json()).endsAt).not.toBeNull();
		const list = (await (await ctx.owner.get("/v1/fasts")).json()).data;
		expect(list.map((f: { id: string }) => f.id)).toEqual([fast.id]);

		expect((await ctx.owner.del(`/v1/fasts/${fast.id}`)).status).toBe(204);
		expect((await (await ctx.owner.get("/v1/fasts")).json()).data).toEqual([]);
	});

	it("refuses an end before the start and a goal off the 15-minute steps", async () => {
		const fast = await (await ctx.owner.post("/v1/fasts", { goalMin: 960 })).json();
		const reversed = await ctx.owner.patch(`/v1/fasts/${fast.id}`, { endsAt: hoursAgo(1) });
		expect(reversed.status).toBe(422);
		expect((await reversed.json()).errors).toContainEqual(
			expect.objectContaining({ path: "endsAt", message: "End must be after start" }),
		);
		expect((await ctx.owner.post("/v1/fasts", { goalMin: 961 })).status).toBe(422);
		await ctx.owner.del(`/v1/fasts/${fast.id}`);
	});

	it("lists fasts overlapping a range, and needs both ends of it", async () => {
		const fast = await (await ctx.owner.post("/v1/fasts", { goalMin: 960 })).json();
		await ctx.owner.patch(`/v1/fasts/${fast.id}`, { startsAt: hoursAgo(30), endsAt: hoursAgo(14) });
		const q = (from: string, to: string) => `/v1/fasts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
		expect((await (await ctx.owner.get(q(hoursAgo(20), hoursAgo(0)))).json()).data).toHaveLength(1);
		expect((await (await ctx.owner.get(q(hoursAgo(10), hoursAgo(0)))).json()).data).toHaveLength(0);
		expect((await ctx.owner.get(`/v1/fasts?from=${encodeURIComponent(hoursAgo(5))}`)).status).toBe(422);
	});
});
