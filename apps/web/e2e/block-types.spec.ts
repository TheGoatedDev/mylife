import { expect, test } from "@playwright/test";
import { ensureType } from "./helpers";

test("create a block type, with field errors and a duplicate name", async ({ page, request }) => {
	await ensureType(request, "Workout", "body", 60);
	await page.goto("/block-types");
	await page.getByRole("button", { name: "New block type" }).click();
	const form = page.getByRole("region", { name: "New block type" });

	await form.getByLabel("Default length (minutes)").fill("20");
	await form.getByRole("button", { name: "Create block type" }).click();
	await expect(form.getByText("Give it a name")).toBeVisible();
	await expect(form.getByText("Use steps of 15 minutes")).toBeVisible();

	await form.getByLabel("Name").fill("Workout");
	await form.getByLabel("Default length (minutes)").fill("60");
	await form.getByRole("button", { name: "Create block type" }).click();
	await expect(form.getByRole("alert")).toHaveText("A block type with this name already exists");

	await form.getByLabel("Name").fill("Lunch");
	await form.getByText("Care").click();
	await form.getByLabel("Default length (minutes)").fill("60");
	await form.getByRole("button", { name: "Create block type" }).click();
	const row = page.getByRole("listitem").filter({ hasText: "Lunch" });
	await expect(row).toContainText("Care · 1 h");
});

test("edit a block type's reminder", async ({ page, request }) => {
	await ensureType(request, "Stretch", "body", 30);
	await page.goto("/block-types");
	await page.getByRole("button", { name: "Edit Stretch" }).click();
	await page.getByLabel("Minutes before").fill("10");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByRole("listitem").filter({ hasText: "Stretch" })).toContainText("10 min before");

	await page.getByRole("button", { name: "Edit Stretch" }).click();
	await page.getByLabel("Remind me before it starts").click();
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByRole("listitem").filter({ hasText: "Stretch" })).toContainText("No reminder");
});

test("a block type in use can't be deleted", async ({ page, request }) => {
	const id = await ensureType(request, "Reading", "mind", 60);
	await request.post("/v1/blocks", {
		data: { blockTypeId: id, startsAt: "2027-03-01T09:00:00.000Z", endsAt: "2027-03-01T10:00:00.000Z" },
	});
	await page.goto("/block-types");
	await page.getByRole("button", { name: "Delete Reading" }).click();
	await expect(page.getByText("Delete or change the blocks and rules that use it first.")).toBeVisible();
	await expect(page.getByRole("listitem").filter({ hasText: "Reading" })).toBeVisible();
});
