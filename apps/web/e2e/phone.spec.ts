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

test("a fast's history row keeps its actions on one line on the phone", async ({ page, request }) => {
	for (const f of (await (await request.get("/v1/fasts")).json()).data) await request.delete(`/v1/fasts/${f.id}`);
	const fast = await (await request.post("/v1/fasts", { data: { goalMin: 960 } })).json();
	await request.patch(`/v1/fasts/${fast.id}`, {
		headers: { "Content-Type": "application/merge-patch+json" },
		data: JSON.stringify({ startsAt: "2026-11-02T03:19:00.000Z", endsAt: "2026-11-02T18:20:00.000Z" }),
	});
	await page.goto("/fasting");
	const edit = await page.getByRole("button", { name: /^Edit fast from Mon 2 Nov/ }).boundingBox();
	const del = await page.getByRole("button", { name: /^Delete fast from Mon 2 Nov/ }).boundingBox();
	expect(del?.y).toBe(edit?.y);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await request.delete(`/v1/fasts/${fast.id}`);
});

test("the phone nav sits behind a … menu that navigates and closes", async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 780 });
	await page.goto("/");
	const nav = page.getByRole("navigation", { name: "Main" });
	await expect(nav.getByRole("link", { name: "Fasting" })).toHaveCount(0);
	await nav.getByRole("button", { name: "Menu" }).click();
	const menu = page.getByRole("dialog");
	await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
	const { expectNoAxeViolations } = await import("./axe");
	await expectNoAxeViolations(page, "phone menu open");
	await menu.getByRole("link", { name: "Fasting" }).click();
	await expect(page.getByRole("heading", { name: "Fasting", level: 1 })).toBeVisible();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
