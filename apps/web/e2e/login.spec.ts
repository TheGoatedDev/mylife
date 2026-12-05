import { expect, test } from "@playwright/test";
import { OWNER } from "./owner";

test("signed-out visitors are sent to sign in", async ({ page }) => {
	await page.goto("/");
	await expect(page).toHaveURL(/\/login\?redirect=/);
	await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("empty and wrong credentials show errors", async ({ page }) => {
	await page.goto("/login");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByText("Enter a valid email")).toBeVisible();
	await page.getByLabel("Email").fill(OWNER.email);
	await page.getByLabel("Password").fill("not-the-password");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toHaveText("Email or password is wrong.");
});

test("the owner signs in and out", async ({ page }) => {
	await page.goto("/login");
	await page.getByLabel("Email").fill(OWNER.email);
	await page.getByLabel("Password").fill(OWNER.password);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page).toHaveURL("/");
	await expect(page.getByRole("heading", { level: 1 })).toContainText("Week");
	await page.getByRole("button", { name: "Sign out" }).click();
	await expect(page).toHaveURL(/\/login/);
});

test("public sign-up is refused", async ({ request }) => {
	const res = await request.post("/api/auth/sign-up/email", {
		data: { email: "intruder@example.com", password: "password1234", name: "X" },
	});
	expect(res.status()).toBeGreaterThanOrEqual(400);
});

test("sign-in page has no axe violations, including the error state", async ({ page }) => {
	const { expectNoAxeViolations } = await import("./axe");
	await page.goto("/login");
	await expectNoAxeViolations(page, "sign in");
	await page.getByLabel("Email").fill(OWNER.email);
	await page.getByLabel("Password").fill("wrong-password");
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("alert")).toBeVisible();
	await expectNoAxeViolations(page, "sign in with error");
});
