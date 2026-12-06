import { describe, expect, it } from "vitest";
import { redeemEmail } from "./redeem-email";

describe("redeemEmail", () => {
	it("renders subject, html and text with the reward, price and balance", async () => {
		const mail = await redeemEmail({
			who: "Tom",
			reward: "Pizza",
			price: 1500,
			balance: 340,
			link: "https://x.test/rewards",
		});
		expect(mail.subject).toBe("Tom redeemed Pizza");
		expect(mail.html).toContain("1,500 kcal");
		expect(mail.html).toContain('href="https://x.test/rewards"');
		expect(mail.text).toContain("Balance left: 340 kcal");
	});
});
