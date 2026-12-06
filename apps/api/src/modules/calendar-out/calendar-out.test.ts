import { setupTestTelemetry } from "@mylife/telemetry/testing";
import { beforeAll, describe, expect, it } from "vitest";
import { BASE, setupApp } from "@/test-utils";

const exporter = setupTestTelemetry();
let ctx: Awaited<ReturnType<typeof setupApp>>;
const pathOf = (url: string) => new URL(url).pathname;

beforeAll(async () => {
	ctx = await setupApp();
	const { id } = await (
		await ctx.owner.post("/v1/block-types", {
			name: "Workout",
			kind: "body",
			defaultDurationMin: 60,
			notify: true,
			notifyLeadMin: 5,
		})
	).json();
	const start = new Date(Date.now() + 86_400_000);
	start.setUTCHours(17, 0, 0, 0);
	await ctx.owner.post("/v1/blocks", {
		blockTypeId: id,
		startsAt: start.toISOString(),
		endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
	});
	await ctx.owner.post("/v1/events", {
		title: "Dentist",
		startsAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(),
		endsAt: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
	});
});

describe("calendar feed out", () => {
	let first: string;

	it("starts off, then makes a link shown once", async () => {
		expect(await (await ctx.owner.get("/v1/calendar-out")).json()).toEqual({ enabled: false });
		const res = await ctx.owner.post("/v1/calendar-out/token", {});
		expect(res.status).toBe(201);
		first = (await res.json()).url;
		expect(first).toMatch(new RegExp(`^${BASE}/ics/[A-Za-z0-9_-]{43}\\.ics$`));
		expect(await (await ctx.owner.get("/v1/calendar-out")).json()).toMatchObject({ enabled: true });
	});

	it("serves the owner's blocks and events to anyone with the link, and nothing without it", async () => {
		const res = await ctx.app.request(pathOf(first));
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toContain("text/calendar");
		const body = await res.text();
		expect(body).toContain("SUMMARY:Workout");
		expect(body).toContain("SUMMARY:Dentist");
		expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
		expect((await ctx.app.request("/ics/not-a-real-token.ics")).status).toBe(404);
	});

	it("never records the token in telemetry", async () => {
		exporter.reset();
		await ctx.app.request(pathOf(first));
		const token = pathOf(first).slice(5, -4);
		const attrs = JSON.stringify(exporter.getFinishedSpans().map((s) => [s.name, s.attributes]));
		expect(attrs).not.toContain(token);
		expect(attrs).toContain("/ics/{token}");
	});

	it("a new link kills the old one; turning off kills both", async () => {
		const second = (await (await ctx.owner.post("/v1/calendar-out/token", {})).json()).url;
		expect((await ctx.app.request(pathOf(first))).status).toBe(404);
		expect((await ctx.app.request(pathOf(second))).status).toBe(200);
		expect((await ctx.owner.del("/v1/calendar-out")).status).toBe(204);
		expect((await ctx.app.request(pathOf(second))).status).toBe(404);
		expect((await ctx.other.post("/v1/calendar-out/token", {})).status).toBe(201); // each user has their own
	});
});
