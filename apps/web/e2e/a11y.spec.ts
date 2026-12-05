import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { block, ensureType } from "./helpers";

test.beforeEach(async ({ request }) => {
	const id = await ensureType(request, "Workout", "body", 60);
	const project = await ensureType(request, "Project work", "mind", 120);
	const bike = await ensureType(request, "Bike", "body", 60);
	const add = (blockTypeId: string, startsAt: string, endsAt: string) =>
		request.post("/v1/blocks", { data: { blockTypeId, startsAt, endsAt } });
	await add(id, "2027-02-01T17:30:00.000Z", "2027-02-01T18:30:00.000Z");
	await add(project, "2027-02-02T19:00:00.000Z", "2027-02-02T21:00:00.000Z");
	await add(bike, "2027-02-02T19:30:00.000Z", "2027-02-02T20:30:00.000Z");
});

test("week: empty, with blocks, and with the editor open", async ({ page }) => {
	await page.goto("/?week=2030-01-07");
	await expect(page.getByText("Nothing planned this week yet.")).toBeVisible();
	await expectNoAxeViolations(page, "empty week");

	await page.goto("/?week=2027-02-01");
	await expect(block(page, "Workout 17:30–18:30, Mon 1")).toBeVisible();
	await expectNoAxeViolations(page, "week with stacked blocks");

	await block(page, "Workout 17:30–18:30, Mon 1").focus();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog")).toBeVisible();
	await expectNoAxeViolations(page, "block editor");
});

test("block types: list and form with errors", async ({ page }) => {
	await page.goto("/block-types");
	await expect(page.getByRole("heading", { name: "Block types" })).toBeVisible();
	await expectNoAxeViolations(page, "block types list");

	await page.getByRole("button", { name: "New block type" }).click();
	await page.getByRole("button", { name: "Create block type" }).click();
	await expect(page.getByText("Give it a name")).toBeVisible();
	await expectNoAxeViolations(page, "block type form with errors");
});
