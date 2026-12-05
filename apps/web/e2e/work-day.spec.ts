import { execSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { nextMonday } from "./fixtures/busy-ics";

test.describe.configure({ mode: "serial" });

const monday = new Date(nextMonday().getTime() + 35 * 86_400_000);
const day = (n: number) => new Date(monday.getTime() + n * 86_400_000).toISOString().slice(0, 10);
const mondayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" })
	.format(monday)
	.replace(",", "");

test.beforeAll(() => {
	execSync("pnpm --filter @mylife/api seed-week", {
		stdio: "inherit",
		env: {
			...process.env,
			DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://mylife:mylife@localhost:5433/mylife_e2e",
			OWNER_EMAIL: "owner@example.com",
			BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-1234",
			BETTER_AUTH_URL: "http://localhost:5180",
		},
	});
});

test.afterAll(async ({ request }) => {
	const { data } = await (await request.get("/v1/rules")).json();
	for (const r of data) await request.delete(`/v1/rules/${r.id}`);
});

test("the seeded week plans Work split by lunch, with walking pad intervals inside it", async ({ page }) => {
	await page.goto(`/?week=${day(0)}`);
	await page.getByRole("button", { name: "Plan week" }).click();
	await page.getByRole("button", { name: "Accept plan" }).click();
	await expect(page.getByText(/^Plan saved: \d+ blocks$/)).toBeVisible();

	const mon = page.getByRole("region", { name: /^Monday/ });
	const named = (label: string) => mon.getByRole("button", { name: new RegExp(`^${label}, ${mondayLabel}\\.`) });
	await expect(named("Work 08:00–12:00")).toBeVisible();
	await expect(named("Lunch 12:00–13:00")).toBeVisible();
	await expect(named("Work 13:00–17:00")).toBeVisible();
	for (const pad of ["08:00–09:00", "09:30–10:30", "11:00–12:00", "13:00–14:00", "14:30–15:30", "16:00–17:00"])
		await expect(named(`Walking pad ${pad}`)).toBeVisible();
});
