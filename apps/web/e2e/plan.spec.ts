import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { nextMonday } from "./fixtures/busy-ics";
import { ensureType } from "./helpers";

test.describe.configure({ mode: "serial" });

// A week safely in the future, so nothing is "in the past" for the solver.
const monday = new Date(nextMonday().getTime() + 21 * 86_400_000);
const day = (n: number) => new Date(monday.getTime() + n * 86_400_000).toISOString().slice(0, 10);
const weekUrl = `/?week=${day(0)}`;
const blocksIn = (request: import("@playwright/test").APIRequestContext) =>
	request.get(`/v1/blocks?from=${day(0)}T00:00:00.000Z&to=${day(7)}T00:00:00.000Z`).then((r) => r.json());

test.beforeAll(async ({ request }) => {
	const novel = await ensureType(request, "Novel", "mind", 60);
	const workout = await ensureType(request, "Workout", "body", 60);
	// Goal: 3 Novel sessions, but a hard window leaves room for only one (Saturday 10:00-11:00).
	await request.post("/v1/rules", {
		data: { type: "quota", blockTypeId: novel, amount: 3, unit: "blocks", period: "week", priority: 1 },
	});
	await request.post("/v1/rules", {
		data: { type: "window", blockTypeId: novel, days: ["sat"], start: "10:00", end: "11:00", hard: true },
	});
	// A pinned (hand-placed) workout that the plan must keep. London local 18:00.
	await request.post("/v1/blocks", {
		data: { blockTypeId: workout, startsAt: `${day(1)}T18:00:00.000Z`, endsAt: `${day(1)}T19:00:00.000Z` },
	});
});

test.afterAll(async ({ request }) => {
	const { data } = await (await request.get("/v1/rules")).json();
	for (const r of data) await request.delete(`/v1/rules/${r.id}`);
});

test("Plan week previews ghosts and what didn't fit; Discard saves nothing", async ({ page, request }) => {
	await page.goto(weekUrl);
	await page.getByRole("button", { name: "Plan week" }).click();
	const status = page.getByRole("status").filter({ hasText: "Preview." });
	await expect(status).toContainText("1 blocks added, 0 replaced, 1 didn't fit");
	await expect(page.getByText("Planned:")).toHaveCount(1);
	await expect(page.getByRole("list", { name: "Didn't fit" })).toContainText("Novel: 2 of 3 this week didn't fit");
	await expectNoAxeViolations(page, "plan preview");

	await page.getByRole("button", { name: "Discard" }).click();
	await expect(status).toHaveCount(0);
	const { data } = await blocksIn(request);
	expect(data).toHaveLength(1); // only the pinned workout
});

test("Accept saves the plan and keeps pinned blocks", async ({ page, request }) => {
	await page.goto(weekUrl);
	await page.getByRole("button", { name: "Plan week" }).click();
	await page.getByRole("button", { name: "Accept plan" }).click();
	await expect(page.getByText("Plan saved: 1 blocks")).toBeVisible();
	await expect(page.getByRole("status").filter({ hasText: "Preview." })).toHaveCount(0);

	const { data } = await blocksIn(request);
	const summary = data.map((b: { source: string; pinned: boolean }) => `${b.source}:${b.pinned}`).sort();
	expect(summary).toEqual(["manual:true", "solver:false"]);
	await expect(page.getByRole("button", { name: /^Novel 10:00–11:00, Sat/ })).toBeVisible();
	// Posted as 18:00 UTC: 18:00 or 19:00 London depending on the season.
	await expect(page.getByRole("button", { name: /^Workout 1[89]:00–[12][90]:00, Tue/ })).toBeVisible();
});

test("an event takes the only slot: the plan drops the block it covered", async ({ page, request }) => {
	// Sat 10:00-11:00 London, whatever the season: post local wall time via the page's timezone.
	const sat = await page.evaluate((d) => {
		const s = new Date(`${d}T10:00:00`);
		return { startsAt: s.toISOString(), endsAt: new Date(s.getTime() + 3_600_000).toISOString() };
	}, day(5));
	const ev = await (await request.post("/v1/events", { data: { title: "Market", ...sat } })).json();
	await page.goto(weekUrl);
	await page.getByRole("button", { name: "Plan week" }).click();
	const status = page.getByRole("status").filter({ hasText: "Preview." });
	await expect(status).toContainText("0 blocks added, 1 replaced, 1 didn't fit");
	await expect(page.getByRole("list", { name: "Didn't fit" })).toContainText("Novel: 3 of 3 this week didn't fit");
	await page.getByRole("button", { name: "Discard" }).click();
	await request.delete(`/v1/events/${ev.id}`);
});

test("this week plans the rest of the week from now", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Plan rest of week" }).click();
	await expect(page.getByRole("status").filter({ hasText: /^Preview from \w{3} \d\d:\d\d\./ })).toBeVisible();
	await page.getByRole("button", { name: "Discard" }).click();
});
