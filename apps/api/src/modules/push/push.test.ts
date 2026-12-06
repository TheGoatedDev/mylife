import { setupTestTelemetry } from "@mylife/telemetry/testing";
import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";
import type { Pusher } from "./pusher";
import { sendDueReminders } from "./sender";

const exporter = setupTestTelemetry();
const sent: { endpoint: string; title: string; body: string }[] = [];
const goneEndpoints = new Set<string>();
const pusher: Pusher = {
	publicKey: "test-public-key",
	async send(sub, payload) {
		if (goneEndpoints.has(sub.endpoint)) return 410;
		sent.push({ endpoint: sub.endpoint, title: payload.title, body: payload.body });
		return 201;
	},
};
const device = (n: number) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "BPk3y", auth: "a1b2" } });

let ctx: Awaited<ReturnType<typeof setupApp>>;
let workoutId: string;
beforeAll(async () => {
	ctx = await setupApp({ pusher });
	workoutId = (
		await (
			await ctx.owner.post("/v1/block-types", {
				name: "Workout",
				kind: "body",
				defaultDurationMin: 60,
				notify: true,
				notifyLeadMin: 5,
			})
		).json()
	).id;
});

describe("push", () => {
	it("hands out the public key and saves subscriptions (https only)", async () => {
		expect(await (await ctx.owner.get("/v1/push/config")).json()).toEqual({ publicKey: "test-public-key" });
		expect((await ctx.owner.post("/v1/push/subscriptions", device(1))).status).toBe(204);
		expect((await ctx.owner.post("/v1/push/subscriptions", device(1))).status).toBe(204); // same device again: no duplicate
		const http = await ctx.owner.post("/v1/push/subscriptions", { ...device(2), endpoint: "http://push.example/2" });
		expect(http.status).toBe(422);
	});

	it("sends a test push, and forgets devices the push service says are gone", async () => {
		await ctx.owner.post("/v1/push/subscriptions", device(2));
		goneEndpoints.add(device(2).endpoint);
		const r = await (await ctx.owner.post("/v1/push/test", {})).json();
		expect(r).toEqual({ sent: 1, failed: 0, removed: 1 });
		expect((await (await ctx.owner.post("/v1/push/test", {})).json()).removed).toBe(0);
	});

	it("reminds once per start time, before blocks of types with reminders on", async () => {
		const start = new Date(Math.ceil((Date.now() + 4 * 60_000) / 900_000) * 900_000); // next quarter hour ≥ 4 min away
		const now = new Date(start.getTime() - 4 * 60_000);
		const res = await ctx.owner.post("/v1/blocks", {
			blockTypeId: workoutId,
			startsAt: start.toISOString(),
			endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
		});
		const { id } = await res.json();
		sent.length = 0;
		await sendDueReminders(ctx.db, pusher, now);
		expect(sent).toEqual([
			{ endpoint: device(1).endpoint, title: expect.stringMatching(/^Workout at \d\d:\d\d$/), body: "Starts in 4 min" },
		]);
		await sendDueReminders(ctx.db, pusher, now);
		expect(sent).toHaveLength(1); // not twice

		const later = new Date(start.getTime() + 900_000);
		await ctx.owner.patch(`/v1/blocks/${id}`, {
			startsAt: later.toISOString(),
			endsAt: new Date(later.getTime() + 3_600_000).toISOString(),
		});
		await sendDueReminders(ctx.db, pusher, new Date(later.getTime() - 2 * 60_000));
		expect(sent).toHaveLength(2); // moved: reminded again
	});

	it("reminds before an event with Remind me on", async () => {
		const start = new Date(Math.ceil((Date.now() + 8 * 60_000) / 900_000) * 900_000);
		const now = new Date(start.getTime() - 8 * 60_000);
		await ctx.owner.post("/v1/events", {
			title: "Dentist",
			startsAt: start.toISOString(),
			endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
		});
		await ctx.owner.post("/v1/events", {
			title: "Quiet",
			remind: false,
			startsAt: start.toISOString(),
			endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
		});
		sent.length = 0;
		exporter.reset();
		await sendDueReminders(ctx.db, pusher, now);
		const run = exporter.getFinishedSpans().find((s) => s.name === "cron push.reminders");
		expect(run?.attributes).toMatchObject({ "app.push.due_count": 1, "app.push.event_due_count": 1 });
		expect(sent).toEqual([
			{ endpoint: device(1).endpoint, title: expect.stringMatching(/^Dentist at \d\d:\d\d$/), body: "Starts in 8 min" },
		]);
	});

	it("reads as off without VAPID keys", async () => {
		const off = await setupApp();
		expect(await (await off.owner.get("/v1/push/config")).json()).toEqual({ publicKey: null });
		expect((await off.owner.post("/v1/push/test", {})).status).toBe(503);
	});

	it("pushes once when a fast reaches its goal", async () => {
		const fast = await (await ctx.owner.post("/v1/fasts", { goalMin: 960 })).json();
		const start = new Date(Date.now() - 16 * 3_600_000 - 2 * 60_000);
		await ctx.owner.patch(`/v1/fasts/${fast.id}`, { startsAt: start.toISOString() });
		sent.length = 0;
		await sendDueReminders(ctx.db, pusher);
		expect(sent).toEqual([
			{ endpoint: device(1).endpoint, title: "16 h fast done", body: "Goal reached. End the fast when you eat." },
		]);
		await sendDueReminders(ctx.db, pusher);
		expect(sent).toHaveLength(1);
		await ctx.owner.del(`/v1/fasts/${fast.id}`);
	});
});
