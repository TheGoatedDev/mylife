import { expect, test } from "@playwright/test";
import { block, choosePlaceType, drag, ensureType, gridPoint } from "./helpers";

// Each test uses its own week so tests never see each other's blocks.
test.beforeEach(async ({ request }) => {
	await ensureType(request, "Workout", "body", 60);
	await ensureType(request, "Shower", "care", 15);
});

test("drag on the grid to create a block", async ({ page }) => {
	await page.goto("/?week=2027-01-04");
	await choosePlaceType(page, "Workout");
	await drag(
		page,
		await gridPoint(page, "Monday 4 January", "17:30"),
		await gridPoint(page, "Monday 4 January", "18:30"),
	);
	await expect(block(page, "Workout, Mon 4 17:30 to 18:30")).toBeVisible();
	await page.reload();
	await expect(block(page, "Workout, Mon 4 17:30 to 18:30")).toBeVisible();
	await expect(page.getByText("1 / 16 h")).toBeVisible();
});

test("click on the grid creates a block of the default length", async ({ page }) => {
	await page.goto("/?week=2027-01-11");
	await choosePlaceType(page, "Shower");
	const p = await gridPoint(page, "Tuesday 12 January", "08:00");
	await page.mouse.click(p.x, p.y);
	await expect(block(page, "Shower, Tue 12 08:00 to 08:15")).toBeAttached();
});

test("drag a block to another day and resize it", async ({ page }) => {
	await page.goto("/?week=2027-01-18");
	await choosePlaceType(page, "Workout");
	await drag(
		page,
		await gridPoint(page, "Monday 18 January", "09:00"),
		await gridPoint(page, "Monday 18 January", "10:00"),
	);
	const created = block(page, "Workout, Mon 18 09:00 to 10:00");
	await expect(created).toBeVisible();

	await drag(
		page,
		await gridPoint(page, "Monday 18 January", "09:00"),
		await gridPoint(page, "Wednesday 20 January", "14:00"),
	);
	const movedBlock = block(page, "Workout, Wed 20 14:00 to 15:00");
	await expect(movedBlock).toBeVisible();

	const box = await movedBlock.boundingBox();
	if (!box) throw new Error("no block box");
	const to = await gridPoint(page, "Wednesday 20 January", "16:30");
	await drag(page, { x: box.x + box.width / 2, y: box.y + box.height - 2 }, { x: box.x + box.width / 2, y: to.y - 3 });
	await expect(block(page, "Workout, Wed 20 14:00 to 16:30")).toBeVisible();
});

test("edit and delete a block from the keyboard", async ({ page, request }) => {
	const id = await ensureType(request, "Workout", "body", 60);
	await request.post("/v1/blocks", {
		data: { blockTypeId: id, startsAt: "2027-01-25T17:30:00.000Z", endsAt: "2027-01-25T18:30:00.000Z" },
	});
	await page.goto("/?week=2027-01-25");
	const original = block(page, "Workout, Mon 25 17:30 to 18:30");
	await original.focus();
	await page.keyboard.press("Enter");
	const editor = page.getByRole("dialog");
	await expect(editor.getByRole("heading", { name: "Edit block" })).toBeVisible();

	await editor.getByLabel("Start").fill("08:10");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor.getByText("Times snap to 15 minutes")).toBeVisible();

	await editor.getByLabel("Start").fill("08:00");
	await editor.getByLabel("End").fill("09:00");
	await editor.getByRole("button", { name: "Save" }).click();
	const edited = block(page, "Workout, Mon 25 08:00 to 09:00");
	await expect(edited).toBeVisible();
	await expect(edited).toBeFocused();

	await edited.press("Enter");
	await page.getByRole("dialog").getByRole("button", { name: "Delete block" }).click();
	await expect(edited).toHaveCount(0);
	await page.reload();
	await expect(page.getByText("Nothing planned this week yet.")).toBeVisible();
});
