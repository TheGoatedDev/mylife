import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

test("start a fast, see it on the week, refuse a reversed edit, end it", async ({ page, request }) => {
	// Clear fasts left by earlier runs so "Not fasting" shows.
	for (const f of (await (await request.get("/v1/fasts")).json()).data) await request.delete(`/v1/fasts/${f.id}`);

	await page.goto("/fasting");
	await expect(page.getByRole("heading", { name: "Not fasting" })).toBeVisible();
	await expectNoAxeViolations(page, "fasting, not fasting");

	await page.getByRole("button", { name: "18 h" }).click();
	await expect(page.getByRole("button", { name: "18 h" })).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "Start fast" }).click();
	const current = page.getByRole("region", { name: "Current fast" });
	await expect(current.getByText("of 18 h")).toBeVisible();
	await expect(current.getByRole("progressbar", { name: "Fast progress" })).toBeVisible();
	await expectNoAxeViolations(page, "fasting, running");

	// Forgot to tap Start: move the running fast's start back.
	await current.getByRole("button", { name: "Edit start" }).click();
	const ago = new Date(Date.now() - 15 * 3_600_000);
	const local = new Date(ago.getTime() - ago.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
	await current.getByLabel("Start").fill(local);
	await current.getByRole("button", { name: "Save" }).click();
	await expect(current.getByTestId("fast-elapsed")).toHaveText(/^15 h/);

	// Week view shows a chip for the running fast.
	await page.goto("/");
	await expect(page.getByRole("status").filter({ hasText: "Fasting" }).first()).toBeVisible();

	await page.goto("/fasting");
	await page.getByRole("button", { name: "End fast" }).click();
	await expect(page.getByRole("heading", { name: "Not fasting" })).toBeVisible();
	await expect(page.getByText("Goal missed")).toBeVisible();

	await page.getByRole("button", { name: /^Edit fast from/ }).click();
	await page.getByLabel("End").fill("2020-01-01T08:00");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page.getByRole("alert")).toHaveText("End must be after start");
	await expectNoAxeViolations(page, "fast edit with error");
	await page.getByRole("button", { name: "Cancel" }).click();

	// A past fast shows as a strip on its week (fixed dates: the grid only shows awake hours).
	const [done] = (await (await request.get("/v1/fasts")).json()).data;
	await request.patch(`/v1/fasts/${done.id}`, {
		headers: { "Content-Type": "application/merge-patch+json" },
		data: JSON.stringify({ startsAt: "2026-11-02T09:00:00.000Z", endsAt: "2026-11-02T15:00:00.000Z" }),
	});
	await page.goto("/?week=2026-11-02");
	await expect(page.getByText("Fast so far Mon 09:00–Mon 15:00")).toBeAttached();

	await page.goto("/fasting");
	await page.getByRole("button", { name: /^Delete fast from/ }).click();
	await expect(page.getByText("No fasts yet.")).toBeVisible();
});
