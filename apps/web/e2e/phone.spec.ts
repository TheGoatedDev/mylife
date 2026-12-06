import { expect, test } from "@playwright/test";
import { ensureType } from "./helpers";

test("the phone shows today's blocks", async ({ page, request }) => {
	const id = await ensureType(request, "Walking pad", "body", 60);
	const start = new Date();
	start.setHours(20, 0, 0, 0);
	const end = new Date(start.getTime() + 60 * 60_000);
	await request.post("/v1/blocks", {
		data: { blockTypeId: id, startsAt: start.toISOString(), endsAt: end.toISOString() },
	});

	await page.goto("/");
	const today = page.getByRole("region", { name: "Today" });
	await expect(today).toBeVisible();
	await expect(today.getByRole("listitem").filter({ hasText: "Walking pad" })).toContainText("20:00");
	await expect(today).toContainText("1 h planned of 16 h");
	await expect(page.getByRole("region", { name: /January|February|December/ })).toHaveCount(0);
});

test("the phone today view has no axe violations", async ({ page }) => {
	const { expectNoAxeViolations } = await import("./axe");
	await page.goto("/");
	await expect(page.getByRole("region", { name: "Today" })).toBeVisible();
	await expectNoAxeViolations(page, "phone today");
});

test("the phone lists today's events", async ({ page, request }) => {
	const start = new Date();
	start.setHours(21, 0, 0, 0);
	await request.post("/v1/events", {
		data: {
			title: "Call Mum",
			startsAt: start.toISOString(),
			endsAt: new Date(start.getTime() + 30 * 60_000).toISOString(),
		},
	});
	await page.goto("/");
	const today = page.getByRole("region", { name: "Today" });
	await expect(today.getByRole("listitem").filter({ hasText: "Call Mum" })).toContainText("21:00");
});
