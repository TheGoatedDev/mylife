import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { FIXTURE_PORT } from "./global-setup";
import { block } from "./helpers";

test("mark a past workout done, earning kcal from the type's rate, then undo", async ({ page, request }) => {
	const type = await (
		await request.post("/v1/block-types", {
			data: { name: "Spin", kind: "body", defaultDurationMin: 60, notify: false, notifyLeadMin: 5, kcalPerHour: 600 },
		})
	).json();
	await request.post("/v1/blocks", {
		data: { blockTypeId: type.id, startsAt: "2026-11-02T18:00:00.000Z", endsAt: "2026-11-02T19:00:00.000Z" },
	});
	await request.post("/v1/blocks", {
		data: { blockTypeId: type.id, startsAt: "2027-03-01T18:00:00.000Z", endsAt: "2027-03-01T19:00:00.000Z" },
	});

	await page.goto("/?week=2027-03-01");
	await block(page, "Spin 18:00–19:00, Mon 1").click();
	const editor = page.getByRole("dialog");
	await expect(editor.getByRole("heading", { name: "Edit block" })).toBeVisible();
	await expect(editor.getByRole("button", { name: "Mark done" })).toHaveCount(0);
	await page.keyboard.press("Escape");

	await page.goto("/?week=2026-11-02");
	await block(page, "Spin 18:00–19:00, Mon 2").click();
	await expect(editor.getByLabel("kcal burned")).toHaveValue("600");
	await expectNoAxeViolations(page, "block editor with mark done");
	await editor.getByLabel("kcal burned").fill("550");
	const saved = page.waitForResponse((r) => r.url().endsWith("/done") && r.request().method() === "POST");
	await editor.getByRole("button", { name: "Mark done" }).click();
	await saved;

	await page.reload();
	const done = block(page, "Spin 18:00–19:00, Mon 2, done, 550 kcal");
	await done.click();
	await expect(editor.getByText("Done · 550 kcal earned")).toBeVisible();
	await expect(editor.getByLabel("Start")).toBeDisabled();
	await expect(editor.getByRole("button", { name: "Delete block" })).toHaveCount(0);
	const undone = page.waitForResponse((r) => r.url().endsWith("/done") && r.request().method() === "DELETE");
	await editor.getByRole("button", { name: "Undo done" }).click();
	await undone;
	await expect(block(page, "Spin 18:00–19:00, Mon 2")).toBeVisible();
});

test("add rewards, reprice the menu, redeem when there's enough and refund from history", async ({ page, request }) => {
	const type = await (
		await request.post("/v1/block-types", {
			data: { name: "Row", kind: "body", defaultDurationMin: 60, notify: false, notifyLeadMin: 5 },
		})
	).json();
	const b = await (
		await request.post("/v1/blocks", {
			data: { blockTypeId: type.id, startsAt: "2026-11-03T07:00:00.000Z", endsAt: "2026-11-03T08:00:00.000Z" },
		})
	).json();
	await request.post(`/v1/blocks/${b.id}/done`, { data: { kcal: 1200 } });

	await page.goto("/rewards");
	await expect(page.getByRole("heading", { name: "Rewards" })).toBeVisible();
	await expect(page.getByTestId("kcal-balance")).toHaveText("1,200 kcal");

	await page.getByRole("button", { name: "Add reward" }).click();
	await page.getByRole("button", { name: "Add reward" }).click();
	await expect(page.getByText("Give it a name")).toBeVisible();
	await page.getByLabel("Takeaway").fill("Pizza");
	await page.getByLabel("Meal kcal").fill("1500");
	await page.getByRole("button", { name: "Add reward" }).click();
	const pizza = page.getByRole("button", { name: "Redeem Pizza" });
	await expect(pizza).toBeDisabled();
	await expect(page.getByText("1,500 kcal · 300 kcal to go")).toBeVisible();

	await page.getByLabel("Price multiplier").fill("0.5");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByText("750 kcal (meal 1,500 kcal)")).toBeVisible();
	await expect(pizza).toBeEnabled();
	await expectNoAxeViolations(page, "rewards page");

	await pizza.click();
	await expect(page.getByTestId("kcal-balance")).toHaveText("450 kcal");
	const history = page.getByRole("region", { name: "History" });
	await expect(history.getByText("Pizza")).toBeVisible();
	await expect(history.getByText("−750 kcal")).toBeVisible();

	const cc = page.getByLabel("Email to cc");
	await cc.fill("not-an-email");
	await page.getByRole("button", { name: "Add cc" }).click();
	await expect(page.getByText("Check the email address")).toBeVisible();
	await cc.fill("Sam@Example.com");
	await page.getByRole("button", { name: "Add cc" }).click();
	await expect(page.getByText("sam@example.com")).toBeVisible();

	await page.reload();
	await page.getByRole("button", { name: "Stop cc'ing sam@example.com" }).click();
	await expect(page.getByText("sam@example.com")).toHaveCount(0);
	await history.getByRole("button", { name: /^Delete Pizza on .* and refund it$/ }).click();
	await expect(page.getByTestId("kcal-balance")).toHaveText("1,200 kcal");
	await expect(page.getByText("Nothing redeemed yet.")).toBeVisible();
});

test("fill a reward's kcal from its menu link", async ({ page }) => {
	await page.goto("/rewards");
	await page.getByRole("button", { name: "Add reward" }).click();
	await page.getByLabel("Takeaway").fill("Pepperoni");
	const link = page.getByLabel("Menu link (optional)");
	await link.fill("http://127.0.0.1:1/menu.html");
	await page.getByRole("button", { name: "Fetch kcal" }).click();
	await expect(page.getByText("Couldn't reach that link")).toBeVisible();

	await link.fill(`http://127.0.0.1:${FIXTURE_PORT}/menu.html`);
	await page.getByRole("button", { name: "Fetch kcal" }).click();
	await expect(page.getByRole("status").filter({ hasText: "Found 1,480 kcal" })).toBeVisible();
	await expect(page.getByLabel("Meal kcal")).toHaveValue("1480");
	await page.getByRole("button", { name: "Add reward" }).click();
	await expect(page.getByRole("button", { name: "Redeem Pepperoni" })).toBeVisible();
});

test("the rewards page keeps its sections compact on a tall screen", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 1400 });
	await page.goto("/rewards");
	const balance = await page.getByRole("region", { name: "kcal balance" }).boundingBox();
	expect(balance?.height).toBeLessThan(160);
});

test("the rewards page fits a phone without scrolling sideways", async ({ page, request }) => {
	await request.post("/v1/rewards", { data: { name: "Chicken shawarma wrap", kcal: 850 } });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/rewards");
	// first(): a CI retry adds the same reward again.
	await expect(page.getByRole("button", { name: "Redeem Chicken shawarma wrap" }).first()).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
