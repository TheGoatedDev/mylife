import { beforeAll, describe, expect, it } from "vitest";
import { setupApp } from "@/test-utils";

let ctx: Awaited<ReturnType<typeof setupApp>>;
let typeId: string;
const hoursAgo = (h: number) => {
	const d = new Date(Date.now() - h * 3_600_000);
	d.setUTCMinutes(0, 0, 0);
	return d.toISOString();
};
/** Places a past block and marks it done for `kcal`. */
const earn = async (kcal: number, h: number) => {
	const b = await (
		await ctx.owner.post("/v1/blocks", { blockTypeId: typeId, startsAt: hoursAgo(h + 1), endsAt: hoursAgo(h) })
	).json();
	await ctx.owner.post(`/v1/blocks/${b.id}/done`, { kcal });
	return b.id as string;
};
const balance = async () => (await (await ctx.owner.get("/v1/rewards/balance")).json()).balance;

beforeAll(async () => {
	ctx = await setupApp();
	typeId = (
		await (
			await ctx.owner.post("/v1/block-types", {
				name: "Run",
				kind: "body",
				defaultDurationMin: 60,
				notify: false,
				notifyLeadMin: 5,
			})
		).json()
	).id;
});

describe("rewards", () => {
	it("requires a session", async () => {
		expect((await ctx.app.request("/v1/rewards")).status).toBe(401);
	});

	it("prices the menu with the multiplier and keeps it per user", async () => {
		const pizza = await (await ctx.owner.post("/v1/rewards", { name: " Pizza ", kcal: 1501 })).json();
		expect(pizza).toMatchObject({ name: "Pizza", kcal: 1501, price: 1501, url: null });
		expect((await ctx.owner.put("/v1/reward-settings", { multiplier: 0.5, cc: [] })).status).toBe(200);
		const menu = (await (await ctx.owner.get("/v1/rewards")).json()).data;
		expect(menu).toEqual([expect.objectContaining({ id: pizza.id, price: 751 })]);
		expect((await (await ctx.other.get("/v1/rewards")).json()).data).toEqual([]);
		expect((await ctx.other.post(`/v1/rewards/${pizza.id}/redeem`, {})).status).toBe(404);
		await ctx.owner.put("/v1/reward-settings", { multiplier: 1, cc: [] });
		await ctx.owner.del(`/v1/rewards/${pizza.id}`);
	});

	it("rejects bad input", async () => {
		const res = await ctx.owner.post("/v1/rewards", { name: "", kcal: 0, url: "ftp://x" });
		const paths = (await res.json()).errors.map((e: { path: string }) => e.path);
		expect(paths).toEqual(expect.arrayContaining(["name", "kcal", "url"]));
		expect((await ctx.owner.put("/v1/reward-settings", { multiplier: 0, cc: [] })).status).toBe(422);
		expect((await ctx.owner.post("/v1/rewards/lookup", { url: "ftp://x.test/menu" })).status).toBe(422);
		const unreachable = await ctx.owner.post("/v1/rewards/lookup", { url: "http://127.0.0.1:1/menu" });
		expect((await unreachable.json()).errors).toEqual([{ path: "url", message: "Couldn't reach that link" }]);
	});

	it("redeems only with enough kcal, keeps history after menu edits, and refunds on delete", async () => {
		const kebab = await (await ctx.owner.post("/v1/rewards", { name: "Kebab", kcal: 1000 })).json();
		const short = await ctx.owner.post(`/v1/rewards/${kebab.id}/redeem`, {});
		expect(short.status).toBe(409);
		expect((await short.json()).code).toBe("balance_too_low");

		await earn(700, 2);
		const doneId = await earn(400, 4);
		expect(await balance()).toBe(1100);
		const r = await ctx.owner.post(`/v1/rewards/${kebab.id}/redeem`, {});
		expect(r.status).toBe(201);
		const redemption = await r.json();
		expect(redemption).toMatchObject({ name: "Kebab", price: 1000 });
		expect(await balance()).toBe(100);

		await ctx.owner.patch(`/v1/rewards/${kebab.id}`, { name: "Big kebab", kcal: 1200 });
		const history = (await (await ctx.owner.get("/v1/redemptions")).json()).data;
		expect(history[0]).toMatchObject({ name: "Kebab", price: 1000 });

		// Undoing the 400 kcal workout would leave -300: refused.
		const undo = await ctx.owner.del(`/v1/blocks/${doneId}/done`);
		expect(undo.status).toBe(409);
		expect((await undo.json()).code).toBe("balance_too_low");

		expect((await ctx.other.del(`/v1/redemptions/${redemption.id}`)).status).toBe(404);
		expect((await ctx.owner.del(`/v1/redemptions/${redemption.id}`)).status).toBe(204);
		expect(await balance()).toBe(1100);
		expect((await ctx.owner.del(`/v1/blocks/${doneId}/done`)).status).toBe(200);
		expect(await balance()).toBe(700);
	});
});

describe("redeem email", () => {
	it("emails the owner with the cc list, and keeps the redeem when sending fails", async () => {
		const sent: { to: string; cc: string[]; subject: string }[] = [];
		let fail = false;
		const app = await setupApp({
			mailer: {
				async send(mail) {
					if (fail) throw new Error("resend: validation_error");
					sent.push(mail);
				},
			},
		});
		const type = await (
			await app.owner.post("/v1/block-types", {
				name: "Swim",
				kind: "body",
				defaultDurationMin: 60,
				notify: false,
				notifyLeadMin: 5,
			})
		).json();
		const b = await (
			await app.owner.post("/v1/blocks", { blockTypeId: type.id, startsAt: hoursAgo(3), endsAt: hoursAgo(2) })
		).json();
		await app.owner.post(`/v1/blocks/${b.id}/done`, { kcal: 2000 });

		const bad = await app.owner.put("/v1/reward-settings", { multiplier: 1, cc: ["nope"] });
		expect((await bad.json()).errors[0]).toMatchObject({ path: "cc.0", message: "Check the email address" });
		await app.owner.put("/v1/reward-settings", { multiplier: 1, cc: ["Sam@Example.com", "alex@example.com"] });
		expect(await (await app.owner.get("/v1/reward-settings")).json()).toEqual({
			multiplier: 1,
			cc: ["sam@example.com", "alex@example.com"],
		});

		const fries = await (await app.owner.post("/v1/rewards", { name: "Fries", kcal: 500 })).json();
		const ok = await (await app.owner.post(`/v1/rewards/${fries.id}/redeem`, {})).json();
		expect(ok.emailStatus).toBe("sent");
		expect(sent).toEqual([
			expect.objectContaining({
				to: "owner@example.com",
				cc: ["sam@example.com", "alex@example.com"],
				subject: "owner@example.com redeemed Fries",
			}),
		]);

		fail = true;
		const failed = await app.owner.post(`/v1/rewards/${fries.id}/redeem`, {});
		expect(failed.status).toBe(201);
		expect((await failed.json()).emailStatus).toBe("failed");
		const history = (await (await app.owner.get("/v1/redemptions")).json()).data;
		expect(history.map((h: { emailStatus: string }) => h.emailStatus)).toEqual(["failed", "sent"]);
		expect((await (await app.owner.get("/v1/rewards/balance")).json()).balance).toBe(1000);
	});

	it("is off without a mailer", async () => {
		const kebab = await (await ctx.owner.post("/v1/rewards", { name: "Wrap", kcal: 1 })).json();
		await earn(10, 8);
		expect((await (await ctx.owner.post(`/v1/rewards/${kebab.id}/redeem`, {})).json()).emailStatus).toBe("off");
	});
});
