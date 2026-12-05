import { expect, test as setup } from "@playwright/test";
import { OWNER } from "./owner";

setup("sign in as the owner", async ({ page }) => {
	await page.goto("/login");
	await page.getByLabel("Email").fill(OWNER.email);
	await page.getByLabel("Password").fill(OWNER.password);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("link", { name: "Week", exact: true })).toBeVisible();
	await page.context().storageState({ path: "e2e/.auth/owner.json" });
});
