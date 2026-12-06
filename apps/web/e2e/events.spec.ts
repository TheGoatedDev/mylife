import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { choosePlaceType, drag, ensureType, gridPoint } from "./helpers";

const event = (page: import("@playwright/test").Page, name: string) =>
	page.getByRole("button", { name: new RegExp(`^${name}, event\\.`) });

test.beforeEach(async ({ request }) => {
	await ensureType(request, "Workout", "body", 60);
});

test("draw an event, name it, edit it and delete it", async ({ page }) => {
	await page.goto("/?week=2027-03-01");
	await choosePlaceType(page, "Event (one-off)");
	await drag(
		page,
		await gridPoint(page, "Thursday 4 March", "14:00"),
		await gridPoint(page, "Thursday 4 March", "15:00"),
	);

	const editor = page.getByRole("dialog");
	await expect(editor.getByRole("heading", { name: "New event" })).toBeVisible();
	const title = editor.getByLabel("Title");
	await expect(title).toBeFocused();
	await title.fill("");
	await editor.getByRole("button", { name: "Add event" }).click();
	await expect(editor.getByText("Give the event a title")).toBeVisible();
	await title.fill("Dentist");
	await editor.getByRole("button", { name: "Add event" }).click();
	// Shown at once (optimistic) but disabled until the server has saved it.
	await expect(event(page, "Dentist 14:00–15:00, Thu 4")).toBeEnabled();

	await page.reload();
	await event(page, "Dentist 14:00–15:00, Thu 4").click();
	await expect(editor.getByRole("heading", { name: "Edit event" })).toBeVisible();
	await expect(editor.getByRole("switch", { name: /Remind me/ })).toBeChecked();
	await expectNoAxeViolations(page, "event editor");
	await editor.getByLabel("Start").fill("15:00");
	await editor.getByLabel("End").fill("16:00");
	await editor.getByRole("switch", { name: /Remind me/ }).click();
	const saved = page.waitForResponse((r) => r.url().includes("/v1/events/") && r.request().method() === "PATCH");
	await editor.getByRole("button", { name: "Save" }).click();
	await saved;
	const moved = event(page, "Dentist 15:00–16:00, Thu 4");
	await expect(moved).toBeVisible();
	await expect(moved).toBeFocused();

	await page.reload();
	await moved.click();
	await expect(editor.getByRole("switch", { name: /Remind me/ })).not.toBeChecked();
	await editor.getByRole("button", { name: "Delete event" }).click();
	await expect(moved).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole("button", { name: /^Dentist .*, event\./ })).toHaveCount(0);
});
