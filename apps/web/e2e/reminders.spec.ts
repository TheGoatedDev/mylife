import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { FIXTURE_PORT } from "./global-setup";

const PUSH_SERVICE = `https://127.0.0.1:${FIXTURE_PORT - 1}/push`;

// Headless Chromium has no push service, so stand in for one: subscribe hands back an endpoint on the
// fake push service, with a real P-256 key so the API can encrypt to it.
test.beforeEach(async ({ context }) => {
	await context.grantPermissions(["notifications"]);
	await context.addInitScript((service) => {
		const b64url = (b: ArrayBuffer) =>
			btoa(String.fromCharCode(...new Uint8Array(b)))
				.replace(/\+/g, "-")
				.replace(/\//g, "_")
				.replace(/=+$/, "");
		const KEY = "fake-push-sub";
		const make = (json: PushSubscriptionJSON) =>
			({
				endpoint: json.endpoint,
				toJSON: () => json,
				unsubscribe: async () => {
					localStorage.removeItem(KEY);
					return true;
				},
			}) as unknown as PushSubscription;
		PushManager.prototype.getSubscription = async () => {
			const saved = localStorage.getItem(KEY);
			return saved ? make(JSON.parse(saved)) : null;
		};
		PushManager.prototype.subscribe = async () => {
			const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
			const json = {
				endpoint: `${service}/${crypto.randomUUID()}`,
				keys: {
					p256dh: b64url(await crypto.subtle.exportKey("raw", pair.publicKey)),
					auth: b64url(crypto.getRandomValues(new Uint8Array(16)).buffer),
				},
			};
			localStorage.setItem(KEY, JSON.stringify(json));
			return make(json);
		};
	}, PUSH_SERVICE);
});

test("turn reminders on, send a test push, turn them off", async ({ page, request }) => {
	const pushes = async () =>
		(await (await request.get(`http://127.0.0.1:${FIXTURE_PORT}/pushes`)).json()) as {
			device: string;
			vapid: boolean;
			bytes: number;
		}[];
	const before = (await pushes()).length;
	await page.goto("/settings");
	const section = page.getByRole("region", { name: "Reminders" });
	await section.getByRole("button", { name: "Turn on reminders" }).click();
	await expect(page.getByText("Reminders on for this device")).toBeVisible();
	await expectNoAxeViolations(page, "settings with reminders on");

	await section.getByRole("button", { name: "Send a test" }).click();
	await expect(page.getByText("Test sent to 1 device")).toBeVisible();
	const got = (await pushes()).slice(before);
	expect(got).toHaveLength(1);
	expect(got[0]?.vapid).toBe(true);
	expect(got[0]?.bytes).toBeGreaterThan(0); // encrypted payload

	await page.reload();
	await section.getByRole("button", { name: "Turn off on this device" }).click();
	await expect(page.getByText("Reminders off for this device")).toBeVisible();
	await expect(section.getByRole("button", { name: "Turn on reminders" })).toBeVisible();
});
