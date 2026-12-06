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
		if (path === "/titled.ics") return res.writeHead(200, { "Content-Type": "text/calendar" }).end(titled);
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
const feeds = async () => (await (await ctx.owner.get("/v1/calendar-feeds")).json()).data;
const titled = [
	"BEGIN:VCALENDAR",
	"VERSION:2.0",
	"BEGIN:VEVENT",
	"UID:standup@work",
	"DTSTART:20270104T100000Z",
	"DTEND:20270104T103000Z",
	"SUMMARY:Team standup",
	"END:VEVENT",
	"END:VCALENDAR",
].join("\r\n");

describe("calendar feeds", () => {
	let proton: string;
	let work: string;

	it("starts with none", async () => {
		expect(await feeds()).toEqual([]);
	});

	it("rejects links that are not calendars, saving nothing", async () => {
		for (const path of ["/missing.ics", "/page.html"]) {
			const res = await ctx.owner.post("/v1/calendar-feeds", { name: "Bad", url: `${base}${path}` });
			expect(res.status).toBe(422);
			expect(await res.json()).toMatchObject({ code: "ics_fetch_failed" });
		}
		expect(await feeds()).toEqual([]);
	});

	it("adds calendars from any provider, never returning a link in full", async () => {
		const res = await ctx.owner.post("/v1/calendar-feeds", {
			name: "Proton",
			url: `${base}/busy.ics?token=secret-token-1234`,
		});
		expect(res.status).toBe(201);
		const body = await res.json();
		expect(body).toMatchObject({
			name: "Proton",
			lastStatus: "ok",
			eventCount: 6,
			urlHint: expect.stringMatching(/…1234$/),
		});
		expect(JSON.stringify(body)).not.toContain("secret-token");
		proton = body.id;
		work = (await (await ctx.owner.post("/v1/calendar-feeds", { name: "Work", url: `${base}/titled.ics` })).json()).id;
		expect((await feeds()).map((f: { name: string }) => f.name)).toEqual(["Proton", "Work"]);
		expect(await (await ctx.other.get("/v1/calendar-feeds")).json()).toMatchObject({ data: [] });
	});

	it("lists busy time from every calendar, with titles when shared", async () => {
		const { data } = await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json();
		expect(
			data.map((b: { startsAt: string; allDay: boolean; title?: string }) =>
				[b.startsAt, b.allDay ? "all-day" : "", b.title ?? ""].join(" ").trim(),
			),
		).toEqual([
			"2027-01-04T10:00:00.000Z  Team standup",
			"2027-01-04T15:00:00.000Z",
			"2027-01-05T09:30:00.000Z",
			"2027-01-06T12:00:00.000Z",
			"2027-01-08T00:00:00.000Z all-day",
		]);
		expect((await (await ctx.other.get(range("2027-01-04", "2027-01-11"))).json()).data).toEqual([]);
	});

	it("names the meeting in rule warnings", async () => {
		const type = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Bike",
					kind: "body",
					defaultDurationMin: 60,
					notify: false,
					notifyLeadMin: 0,
				})
			).json()
		).id;
		await ctx.owner.post("/v1/blocks", {
			blockTypeId: type,
			startsAt: "2027-01-04T10:00:00.000Z",
			endsAt: "2027-01-04T11:00:00.000Z",
		});
		const { data } = await (
			await ctx.owner.get("/v1/rule-violations?from=2027-01-04T00:00:00.000Z&to=2027-01-05T00:00:00.000Z")
		).json();
		expect(data.map((v: { message: string }) => v.message)).toContain("Bike overlaps Team standup");
		const clashes = await (
			await ctx.owner.get("/v1/clashes?from=2027-01-04T00:00:00.000Z&to=2027-01-05T00:00:00.000Z")
		).json();
		expect(clashes.data).toEqual([
			{ blockId: expect.any(String), fixable: false, with: { kind: "busy", title: "Team standup" } },
		]);
	});

	it("keeps the last good busy events when a refresh fails", async () => {
		feedUp = false;
		const res = await ctx.owner.post(`/v1/calendar-feeds/${proton}/refresh`, {});
		expect(res.status).toBe(502);
		expect(await res.json()).toMatchObject({ code: "ics_fetch_failed" });
		const feed = (await feeds()).find((f: { id: string }) => f.id === proton);
		expect(feed).toMatchObject({ lastStatus: "error", lastError: expect.stringContaining("404"), eventCount: 6 });
		expect((await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json()).data).toHaveLength(5);
		feedUp = true;
		expect((await ctx.owner.post(`/v1/calendar-feeds/${proton}/refresh`, {})).status).toBe(200);
	});

	it("renames a calendar and checks a new link before saving it", async () => {
		const renamed = await ctx.owner.patch(`/v1/calendar-feeds/${work}`, { name: "Office" });
		expect(await renamed.json()).toMatchObject({ name: "Office" });
		const bad = await ctx.owner.patch(`/v1/calendar-feeds/${work}`, { url: `${base}/page.html` });
		expect(bad.status).toBe(422);
		expect((await feeds()).find((f: { id: string }) => f.id === work).urlHint).toMatch(/titled\.ics$|…\.ics$/);
		expect((await ctx.other.patch(`/v1/calendar-feeds/${work}`, { name: "Mine" })).status).toBe(404);
	});

	it("removes one calendar and only its busy time", async () => {
		expect((await ctx.other.del(`/v1/calendar-feeds/${work}`)).status).toBe(404);
		expect((await ctx.owner.del(`/v1/calendar-feeds/${work}`)).status).toBe(204);
		const { data } = await (await ctx.owner.get(range("2027-01-04", "2027-01-11"))).json();
		expect(data.map((b: { title?: string }) => b.title)).not.toContain("Team standup");
		expect(data).toHaveLength(4);
		expect((await ctx.owner.post(`/v1/calendar-feeds/${work}/refresh`, {})).status).toBe(404);
	});

	it("caps the number of calendars", async () => {
		for (let i = (await feeds()).length; i < 10; i++)
			expect((await ctx.owner.post("/v1/calendar-feeds", { name: `C${i}`, url: `${base}/titled.ics` })).status).toBe(
				201,
			);
		const res = await ctx.owner.post("/v1/calendar-feeds", { name: "One more", url: `${base}/titled.ics` });
		expect(res.status).toBe(409);
		expect(await res.json()).toMatchObject({ code: "calendar_feed_limit" });
		for (const f of await feeds()) if (f.id !== proton) await ctx.owner.del(`/v1/calendar-feeds/${f.id}`);
	});
});

describe("poller", () => {
	it("refetches every saved feed and records failures without throwing", async () => {
		await ctx.owner.post("/v1/calendar-feeds", { name: "Work", url: `${base}/titled.ics` });
		feedUp = false;
		await expect(pollFeeds(ctx.db, { allowHttp: true })).resolves.toBeUndefined();
		const status = async () =>
			Object.fromEntries((await feeds()).map((f: { name: string; lastStatus: string }) => [f.name, f.lastStatus]));
		expect(await status()).toEqual({ Proton: "error", Work: "ok" });
		feedUp = true;
		await pollFeeds(ctx.db, { allowHttp: true });
		expect(await status()).toEqual({ Proton: "ok", Work: "ok" });
	});
});

describe("fetchIcs", () => {
	it("refuses http:// unless allowed", async () => {
		await expect(fetchIcs(`${base}/busy.ics`)).rejects.toThrow(FeedError);
		await expect(fetchIcs(`${base}/busy.ics`, { allowHttp: true })).resolves.toContain("BEGIN:VCALENDAR");
	});
});
