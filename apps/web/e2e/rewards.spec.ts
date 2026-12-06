import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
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
