import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setupApp } from "@/test-utils";
import { FeedError, fetchIcs } from "./ics-fetch";
import { pollFeeds } from "./poller";

const fixture = readFileSync(new URL("./fixtures/busy.ics", import.meta.url), "utf8");
let server: Server;
let base: string;
let feedUp = true;
let ctx: Awaited<ReturnType<typeof setupApp>>;

beforeAll(async () => {
	// Only Date is faked: the horizon is now-7d..now+60d, and the fixture lives in January 2027.
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
	server = createServer((req, res) => {
		const path = new URL(req.url ?? "/", "http://x").pathname;
		if (path === "/busy.ics" && feedUp) return res.writeHead(200, { "Content-Type": "text/calendar" }).end(fixture);
		if (path === "/page.html") return res.writeHead(200, { "Content-Type": "text/html" }).end("<html></html>");
		res.writeHead(404).end();
	});
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	ctx = await setupApp();
});
afterAll(() => {
	vi.useRealTimers();
	server.close();
});

const range = (from: string, to: string) => `/v1/busy-events?from=${from}T00:00:00.000Z&to=${to}T00:00:00.000Z`;

describe("calendar feed", () => {
	it("starts unconfigured", async () => {
		expect(await (await ctx.owner.get("/v1/calendar-feed")).json()).toEqual({ configured: false });
	});

	it("rejects links that are not calendars, saving nothing", async () => {
		for (const path of ["/missing.ics", "/page.html"]) {
			const res = await ctx.owner.put("/v1/calendar-feed", { url: `${base}${path}` });
			expect(res.status).toBe(422);
			expect(await res.json()).toMatchObject({ code: "ics_fetch_failed" });
		}
		expect(await (await ctx.owner.get("/v1/calendar-feed")).json()).toEqual({ configured: false });
	});

	it("saves a working link, never returning it in full", async () => {
		const url = `${base}/busy.ics?token=secret-token-1234`;
		const res = await ctx.owner.put("/v1/calendar-feed", { url });
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body).toMatchObject({
			configured: true,
			lastStatus: "ok",
			eventCount: 6,
			urlHint: expect.stringMatching(/…1234$/),
		});
		expect(JSON.stringify(body)).not.toContain("secret-token");
	});

	it("lists busy events in a range, all-day flagged", async () => {
		const { data } = await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json();
		expect(
			data.map((b: { startsAt: string; allDay: boolean }) => `${b.startsAt}${b.allDay ? " all-day" : ""}`),
		).toEqual([
			"2027-01-04T15:00:00.000Z",
			"2027-01-05T09:30:00.000Z",
			"2027-01-06T12:00:00.000Z",
			"2027-01-08T00:00:00.000Z all-day",
		]);
		expect((await (await ctx.other.get(range("2027-01-04", "2027-01-11"))).json()).data).toEqual([]);
	});

	it("keeps the last good busy events when a refresh fails", async () => {
		feedUp = false;
		const res = await ctx.owner.post("/v1/calendar-feed/refresh", {});
		expect(res.status).toBe(502);
		expect(await res.json()).toMatchObject({ code: "ics_fetch_failed" });
		const feed = await (await ctx.owner.get("/v1/calendar-feed")).json();
		expect(feed).toMatchObject({ lastStatus: "error", lastError: expect.stringContaining("404"), eventCount: 6 });
		expect((await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json()).data).toHaveLength(4);
		feedUp = true;
		expect((await ctx.owner.post("/v1/calendar-feed/refresh", {})).status).toBe(200);
	});

	it("removes the feed and its busy events", async () => {
		expect((await ctx.owner.del("/v1/calendar-feed")).status).toBe(204);
		expect(await (await ctx.owner.get("/v1/calendar-feed")).json()).toEqual({ configured: false });
		expect((await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json()).data).toEqual([]);
		expect((await ctx.owner.post("/v1/calendar-feed/refresh", {})).status).toBe(404);
	});
});

describe("poller", () => {
	it("refetches saved feeds and records failures without throwing", async () => {
		await ctx.owner.put("/v1/calendar-feed", { url: `${base}/busy.ics` });
		feedUp = false;
		await expect(pollFeeds(ctx.db, { allowHttp: true })).resolves.toBeUndefined();
		expect(await (await ctx.owner.get("/v1/calendar-feed")).json()).toMatchObject({
			lastStatus: "error",
			eventCount: 6,
		});
		feedUp = true;
		await pollFeeds(ctx.db, { allowHttp: true });
		expect(await (await ctx.owner.get("/v1/calendar-feed")).json()).toMatchObject({ lastStatus: "ok" });
	});
});

describe("fetchIcs", () => {
	it("refuses http:// unless allowed", async () => {
		await expect(fetchIcs(`${base}/busy.ics`)).rejects.toThrow(FeedError);
		await expect(fetchIcs(`${base}/busy.ics`, { allowHttp: true })).resolves.toContain("BEGIN:VCALENDAR");
	});
});
