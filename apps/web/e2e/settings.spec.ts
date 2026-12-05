import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { nextMonday } from "./fixtures/busy-ics";

const FEED = "http://127.0.0.1:5199";
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

test.describe.configure({ mode: "serial" });

test("a bad link shows an error and saves nothing", async ({ page }) => {
	await page.goto("/settings");
	await page.getByLabel("Share link").fill(`${FEED}/not-a-calendar.html`);
	await page.getByRole("button", { name: "Connect calendar" }).click();
	await expect(page.getByRole("alert")).toContainText("didn't return a calendar");
	await expectNoAxeViolations(page, "settings with error");
	await page.reload();
	await expect(page.getByRole("button", { name: "Connect calendar" })).toBeVisible();
});

test("connecting Proton shows busy time on the week, including recurring and all-day", async ({ page }) => {
	await page.goto("/settings");
	await page.getByLabel("Share link").fill(`${FEED}/busy.ics?token=secret-token-9876`);
	await page.getByRole("button", { name: "Connect calendar" }).click();
	await expect(page.getByText("Connected", { exact: true })).toBeVisible();
	await expect(page.getByText("…9876")).toBeVisible();
	await expect(page.getByText("secret-token")).toHaveCount(0);
	await expectNoAxeViolations(page, "settings connected");

	const monday = nextMonday();
	await page.goto(`/?week=${isoDay(monday)}`);
	const mon = page.getByRole("region", { name: /^Monday/ });
	await expect(mon.getByText("15:00–16:00")).toBeVisible();
	await expect(page.getByRole("region", { name: /^Tuesday/ }).getByText("09:30", { exact: true })).toBeVisible();
	await expect(page.getByText("Busy all day")).toBeVisible();
	await expect(page.getByRole("region", { name: /^Wednesday/ }).getByText("Busy")).toHaveCount(0); // free time skipped
	await expectNoAxeViolations(page, "week with busy time");

	// The standup repeats the following week.
	await page.goto(`/?week=${isoDay(new Date(monday.getTime() + 7 * 86_400_000))}`);
	await expect(page.getByRole("region", { name: /^Tuesday/ }).getByText("09:30", { exact: true })).toBeVisible();
});

test("the rail shows the feed status", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("link", { name: /Proton busy/ })).toContainText("Fetched");
});

test("removing the link clears busy time", async ({ page }) => {
	await page.goto("/settings");
	await page.getByRole("button", { name: "Remove" }).click();
	await expect(page.getByRole("button", { name: "Connect calendar" })).toBeVisible();
	await page.goto(`/?week=${isoDay(nextMonday())}`);
	await expect(page.getByRole("region", { name: /^Monday/ }).getByText("15:00–16:00")).toHaveCount(0);
});
