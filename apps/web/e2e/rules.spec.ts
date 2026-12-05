import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { block, choosePlaceType, drag, ensureType, gridPoint } from "./helpers";

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ request }) => {
	await ensureType(request, "Workout", "body", 60);
	await ensureType(request, "Shower", "care", 15);
});

// Rules apply to every placement, so remove them for the specs that run after this one.
test.afterAll(async ({ request }) => {
	const { data } = await (await request.get("/v1/rules")).json();
	for (const r of data) await request.delete(`/v1/rules/${r.id}`);
});

async function pick(page: import("@playwright/test").Page, label: string, option: string) {
	await page.getByRole("combobox", { name: label }).click();
	await page.getByRole("option", { name: option, exact: true }).click();
}

test("a follows rule made in the UI adds a Shower after a dropped Workout", async ({ page }) => {
	await page.goto("/rules");
	const form = page.getByRole("region", { name: "New rule" });
	await expect(form).toBeVisible();
	await expectNoAxeViolations(page, "new rule form");
	await form.getByRole("radio", { name: /Follows/ }).check();
	await pick(page, "When I place", "Workout");
	await pick(page, "Add after it", "Shower");
	await form.getByRole("button", { name: "Add rule" }).click();
	await expect(page.getByRole("listitem").filter({ hasText: "Shower follows Workout" })).toBeVisible();

	await page.goto("/?week=2027-04-05");
	await choosePlaceType(page, "Workout");
	await drag(page, await gridPoint(page, "Monday 5 April", "17:30"), await gridPoint(page, "Monday 5 April", "18:30"));
	await expect(block(page, "Workout 17:30–18:30, Mon 5")).toBeVisible();
	await expect(block(page, "Shower 18:30–18:45, Mon 5")).toBeAttached();
});

test("a hard window rule warns when a block is placed outside it", async ({ page }) => {
	await page.goto("/rules");
	await page.getByRole("button", { name: "New rule" }).click();
	const form = page.getByRole("region", { name: "New rule" });
	await form.getByRole("radio", { name: /Time window/ }).check();
	await pick(page, "Block type", "Workout");
	await form.getByLabel("From", { exact: true }).fill("07:00");
	await form.getByLabel("To", { exact: true }).fill("20:00");
	await form.getByRole("button", { name: "Add rule" }).click();
	await expect(page.getByRole("listitem").filter({ hasText: "Workout only 07:00–20:00, Mon–Fri" })).toBeVisible();
	await expectNoAxeViolations(page, "rules list");

	await page.goto("/?week=2027-04-12");
	await choosePlaceType(page, "Workout");
	await drag(
		page,
		await gridPoint(page, "Tuesday 13 April", "07:00"),
		await gridPoint(page, "Tuesday 13 April", "08:00"),
	);
	await expect(block(page, "Workout 07:00–08:00, Tue 13")).toBeVisible();
	await expect(page.getByText(/outside its window/)).toHaveCount(0);

	// The grid starts at 07:00, so place an early workout through the editor (the keyboard path).
	await block(page, "Workout 07:00–08:00, Tue 13").focus();
	await page.keyboard.press("Enter");
	const editor = page.getByRole("dialog");
	await editor.getByLabel("Start").fill("06:00");
	await editor.getByLabel("End").fill("07:00");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(page.getByText("Workout 06:00–07:00 is outside its window (07:00–20:00, Mon–Fri)")).toBeVisible();
	await expectNoAxeViolations(page, "week with a rule warning");
});
