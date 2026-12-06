import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";

test("make a feed link, copy it, replace it and turn it off", async ({ page, context, request }) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("/settings");
	const section = page.getByRole("region", { name: "Show my plan in your calendar app" });
	await section.getByRole("button", { name: /^Make a (feed|new) link$/ }).click();
	const first = await section.getByLabel("Feed link").inputValue();
	expect(first).toMatch(/\/ics\/[A-Za-z0-9_-]{43}\.ics$/);
	await expectNoAxeViolations(page, "settings with feed link");

	await section.getByRole("button", { name: "Copy" }).click();
	await expect(page.getByText("Link copied")).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);

	const feed = await request.get(first);
	expect(feed.status()).toBe(200);
	expect(await feed.text()).toContain("BEGIN:VCALENDAR");

	await section.getByRole("button", { name: "Make a new link" }).click();
	await expect(section.getByLabel("Feed link")).not.toHaveValue(first);
	const second = await section.getByLabel("Feed link").inputValue();
	expect((await request.get(first)).status()).toBe(404);
	expect((await request.get(second)).status()).toBe(200);

	await section.getByRole("button", { name: "Turn off" }).click();
	await expect(page.getByText("Feed link turned off")).toBeVisible();
	expect((await request.get(second)).status()).toBe(404);
});
