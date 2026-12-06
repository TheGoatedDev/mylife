import { expect, test } from "@playwright/test";
import { nextMonday } from "./fixtures/busy-ics";
import { ensureType } from "./helpers";

test.describe.configure({ mode: "serial" });

// Its own future week: plan.spec uses +21 days.
const monday = new Date(nextMonday().getTime() + 35 * 86_400_000);
const day = (n: number) => new Date(monday.getTime() + n * 86_400_000).toISOString().slice(0, 10);
const weekUrl = `/?week=${day(0)}`;
const range = `from=${day(0)}T00:00:00.000Z&to=${day(7)}T00:00:00.000Z`;
let ruleId: string;
let readingId: string;

test.beforeAll(async ({ request }) => {
	readingId = await ensureType(request, "Reading", "mind", 60);
	const rule = await request.post("/v1/rules", {
		data: { type: "quota", blockTypeId: readingId, amount: 1, unit: "blocks", period: "week", priority: 1 },
	});
	ruleId = (await rule.json()).id;
});

test.afterAll(async ({ request }) => {
	await request.delete(`/v1/rules/${ruleId}`);
});

test("an event over a planned block offers Fix clashes, which moves only that block", async ({ page, request }) => {
	await page.goto(weekUrl);
	await page.getByRole("button", { name: "Plan week" }).click();
	await page.getByRole("button", { name: "Accept plan" }).click();
	await expect(page.getByText(/Plan saved/)).toBeVisible();

	const { data } = await (await request.get(`/v1/blocks?${range}`)).json();
	const reading = data.find((b: { blockTypeId: string }) => b.blockTypeId === readingId);
	await request.post("/v1/events", { data: { title: "Call", startsAt: reading.startsAt, endsAt: reading.endsAt } });

	await page.reload();
	const banner = page.getByRole("status").filter({ hasText: "1 planned block clashes with an event or busy time." });
	await expect(banner).toBeVisible();
	await expect(page.getByText("Reading overlaps Call")).toBeVisible();
	await banner.getByRole("button", { name: "Fix clashes" }).click();
	await expect(page.getByRole("status").filter({ hasText: "Preview." })).toContainText("1 blocks added, 1 replaced");
	await expect(banner).toHaveCount(0); // hidden while previewing
	await page.getByRole("button", { name: "Accept plan" }).click();
	await expect(page.getByText(/Plan saved/)).toBeVisible();
	await expect(page.getByText(/planned blocks? clash/)).toHaveCount(0);

	const after = (await (await request.get(`/v1/blocks?${range}`)).json()).data;
	const moved = after.find((b: { blockTypeId: string }) => b.blockTypeId === readingId);
	expect(moved.startsAt).not.toBe(reading.startsAt);
});

test("a hand-placed block under an event gets a warning but no Fix clashes", async ({ page, request }) => {
	const workout = await ensureType(request, "Workout", "body", 60);
	const at = `${day(3)}T12:00:00.000Z`;
	const end = `${day(3)}T13:00:00.000Z`;
	await request.post("/v1/blocks", { data: { blockTypeId: workout, startsAt: at, endsAt: end } });
	await request.post("/v1/events", { data: { title: "Lunch out", startsAt: at, endsAt: end } });
	await page.goto(weekUrl);
	await expect(page.getByText("Workout overlaps Lunch out")).toBeVisible();
	await expect(page.getByRole("button", { name: "Fix clashes" })).toHaveCount(0);
});
