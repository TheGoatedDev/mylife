import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Prod runs the API through tsx (see Dockerfile), which compiles workspace packages differently from vitest.
describe("redeem email under tsx", () => {
	it("renders the template the way the running API does", () => {
		const out = execFileSync(
			"node_modules/.bin/tsx",
			[
				"-e",
				`import { redeemEmail } from "@mylife/email";
				redeemEmail({ who: "Tom", reward: "Pizza", price: 1, balance: 1, link: "https://x.test" })
					.then((m) => console.log(m.subject), (e) => console.log("ERROR " + e.message));`,
			],
			{ encoding: "utf8", timeout: 20_000 },
		);
		expect(out.trim()).toBe("Tom redeemed Pizza");
	}, 30_000);
});
