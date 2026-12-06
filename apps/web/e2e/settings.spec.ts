import { expect, type Page, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { nextMonday } from "./fixtures/busy-ics";

const FEED = "http://127.0.0.1:5199";
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const calendars = (page: Page) => page.getByRole("list", { name: "Connected calendars" });

test.describe.configure({ mode: "serial" });

async function addCalendar(page: Page, url: string, name?: string) {
	await page.getByRole("button", { name: /^Add (another )?calendar$/ }).click();
	await page.getByLabel("iCal link").fill(url);
	if (name) await page.getByLabel("Name").fill(name);
	await page.getByRole("button", { name: "Connect calendar" }).click();
}

test("a bad link shows an error and saves nothing", async ({ page }) => {
	await page.goto("/settings");
	await addCalendar(page, `${FEED}/not-a-calendar.html`, "Bad");
	await expect(page.getByRole("alert")).toContainText("didn't return a calendar");
	await expect(page.getByText("Where do I find the link?")).toBeVisible();
	await expectNoAxeViolations(page, "settings with error");
	await page.reload();
	await expect(calendars(page)).toHaveCount(0);
});

test("two calendars: busy time from both, titles when shared", async ({ page }) => {
	await page.goto("/settings");
	await addCalendar(page, `${FEED}/busy.ics?token=secret-token-9876`, "Proton");
	await expect(calendars(page).getByText("Proton", { exact: true })).toBeVisible();
	await addCalendar(page, `${FEED}/work.ics`, "Work");
	await expect(calendars(page).getByRole("listitem")).toHaveCount(2);
	await expect(calendars(page)).toContainText("Work· 1 busy time ·");
	await expect(page.getByText("…9876")).toBeVisible();
	await expect(page.getByText("secret-token")).toHaveCount(0);
	await expectNoAxeViolations(page, "settings with two calendars");

	const monday = nextMonday();
	await page.goto(`/?week=${isoDay(monday)}`);
	const mon = page.getByRole("region", { name: /^Monday/ });
	await expect(mon.getByText("15:00–16:00")).toBeVisible();
	await expect(page.getByRole("region", { name: /^Tuesday/ }).getByText("09:30", { exact: true })).toBeVisible();
	await expect(page.getByText("Busy all day")).toBeVisible();
	await expect(page.getByRole("region", { name: /^Wednesday/ }).getByText("Busy")).toHaveCount(0); // free time skipped
	await expect(page.getByRole("region", { name: /^Thursday/ }).getByText("Team standup")).toBeVisible();
	await expectNoAxeViolations(page, "week with busy time");

	// The standup repeats the following week.
	await page.goto(`/?week=${isoDay(new Date(monday.getTime() + 7 * 86_400_000))}`);
	await expect(page.getByRole("region", { name: /^Tuesday/ }).getByText("09:30", { exact: true })).toBeVisible();
});

test("the rail sums up calendar status", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("link", { name: /Calendars/ })).toContainText("2 calendars, all fetched");
});

test("rename one calendar, then remove it and only its busy time", async ({ page }) => {
	await page.goto("/settings");
	await page.getByRole("button", { name: "Edit Work" }).click();
	await page.getByLabel("Name").fill("Office");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(calendars(page).getByText("Office", { exact: true })).toBeVisible();

	await page.getByRole("button", { name: "Remove Office" }).click();
	await expect(calendars(page).getByRole("listitem")).toHaveCount(1);
	await page.goto(`/?week=${isoDay(nextMonday())}`);
	await expect(page.getByText("Team standup")).toHaveCount(0);
	await expect(page.getByRole("region", { name: /^Monday/ }).getByText("15:00–16:00")).toBeVisible();

	await page.goto("/settings");
	await page.getByRole("button", { name: "Remove Proton" }).click();
	await expect(calendars(page)).toHaveCount(0);
});
