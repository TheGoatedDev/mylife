import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import {
	kcalBalanceSchema,
	menuLookupInputSchema,
	menuLookupSchema,
	redemptionSchema,
	rewardInputSchema,
	rewardPatchSchema,
	rewardSchema,
	rewardSettingsSchema,
} from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { lookupMenuKcal, MenuError } from "./menu-kcal";
import { redeemEmail } from "./redeem-email";
import * as repo from "./rewards.repo";

const tags = ["rewards"];
const middleware = requireUser;

const balanceRoute = createRoute({
	method: "get",
	path: "/rewards/balance",
	operationId: "getKcalBalance",
	summary: "kcal earned by done blocks, spent on rewards, and what's left",
	tags,
	middleware,
	responses: { 200: { description: "Balance", ...json(kcalBalanceSchema) }, 401: errors[401] },
});

const getSettingsRoute = createRoute({
	method: "get",
	path: "/reward-settings",
	operationId: "getRewardSettings",
	summary: "The price multiplier",
	tags,
	middleware,
	responses: { 200: { description: "Settings", ...json(rewardSettingsSchema) }, 401: errors[401] },
});

const putSettingsRoute = createRoute({
	method: "put",
	path: "/reward-settings",
	operationId: "putRewardSettings",
	summary: "Set the price multiplier (reprices the whole menu)",
	tags,
	middleware,
	request: { body: { required: true, ...json(rewardSettingsSchema) } },
	responses: {
		200: { description: "Saved", ...json(rewardSettingsSchema) },
		401: errors[401],
		422: errors[422],
	},
});

const listRoute = createRoute({
	method: "get",
	path: "/rewards",
	operationId: "listRewards",
	summary: "The reward menu, cheapest first",
	tags,
	middleware,
	responses: { 200: { description: "Rewards", ...json(listOf(rewardSchema, "RewardList")) }, 401: errors[401] },
});

const createRewardRoute = createRoute({
	method: "post",
	path: "/rewards",
	operationId: "createReward",
	summary: "Add a takeaway to the menu",
	tags,
	middleware,
	request: { body: { required: true, ...json(rewardInputSchema) } },
	responses: { 201: { description: "Created", ...json(rewardSchema) }, 401: errors[401], 422: errors[422] },
});

const updateRoute = createRoute({
	method: "patch",
	path: "/rewards/{id}",
	operationId: "updateReward",
	summary: "Rename a reward or change its kcal",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(rewardPatchSchema) },
	responses: {
		200: { description: "Updated", ...json(rewardSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/rewards/{id}",
	operationId: "deleteReward",
	summary: "Remove a reward from the menu (history keeps it)",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

const redeemRoute = createRoute({
	method: "post",
	path: "/rewards/{id}/redeem",
	operationId: "redeemReward",
	summary: "Spend kcal on a reward (refused when the balance is short)",
	tags,
	middleware,
	request: { params: idParam },
	responses: {
		201: { description: "Redeemed", ...json(redemptionSchema) },
		401: errors[401],
		404: errors[404],
		409: errors[409],
	},
});

const historyRoute = createRoute({
	method: "get",
	path: "/redemptions",
	operationId: "listRedemptions",
	summary: "The 50 most recent redemptions, newest first",
	tags,
	middleware,
	responses: {
		200: { description: "Redemptions", ...json(listOf(redemptionSchema, "RedemptionList")) },
		401: errors[401],
	},
});

const deleteRedemptionRoute = createRoute({
	method: "delete",
	path: "/redemptions/{id}",
	operationId: "deleteRedemption",
	summary: "Delete a redemption and refund its kcal",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

const lookupRoute = createRoute({
	method: "post",
	path: "/rewards/lookup",
	operationId: "lookupMenuKcal",
	summary: "Read a menu page and find its meal kcal",
	tags,
	middleware,
	request: { body: { required: true, ...json(menuLookupInputSchema) } },
	responses: { 200: { description: "Lookup", ...json(menuLookupSchema) }, 401: errors[401], 422: errors[422] },
});

/** Emails the owner, cc'ing their list. A failure is reported, never undoes the redeem. */
async function sendRedeemEmail(
	v: Pick<AppEnv["Variables"], "db" | "user" | "mailer" | "config">,
	reward: { name: string },
	price: number,
): Promise<"sent" | "failed" | "off"> {
	if (!v.mailer) return "off";
	const [{ cc }, { balance }] = await Promise.all([repo.getSettings(v.db, v.user.id), repo.balanceOf(v.db, v.user.id)]);
	event.set({ "app.email.cc_count": cc.length });
	try {
		const mail = await redeemEmail({
			who: v.user.name || "Someone",
			reward: reward.name,
			price,
			balance,
			link: `${v.config.publicUrl}/rewards`,
		});
		await v.mailer.send({ to: v.user.email, cc, ...mail });
		return "sent";
	} catch (err) {
		// The message carries only the provider's error name, never addresses.
		console.warn("redeem email failed:", err instanceof Error ? err.message : err);
		return "failed";
	}
}

const notFound = () => new ProblemError(404, "Reward not found", { code: "reward_not_found" });

export const rewardRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(balanceRoute, async (c) => {
		event.set({ "app.api.operation_id": "getKcalBalance" });
		const balance = await repo.balanceOf(c.var.db, c.var.user.id);
		event.set({ "app.kcal.balance": balance.balance });
		return c.json(balance, 200);
	})
	.openapi(getSettingsRoute, async (c) => {
		event.set({ "app.api.operation_id": "getRewardSettings" });
		return c.json(await repo.getSettings(c.var.db, c.var.user.id), 200);
	})
	.openapi(putSettingsRoute, async (c) => {
		event.set({ "app.api.operation_id": "putRewardSettings" });
		const body = c.req.valid("json");
		const settings = { multiplier: body.multiplier, cc: body.cc.map((a) => a.toLowerCase()) };
		event.set({ "app.email.cc_count": settings.cc.length });
		await repo.putSettings(c.var.db, c.var.user.id, settings);
		return c.json(settings, 200);
	})
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listRewards" });
		return c.json({ data: await repo.listRewards(c.var.db, c.var.user.id), nextCursor: null }, 200);
	})
	.openapi(createRewardRoute, async (c) => {
		event.set({ "app.api.operation_id": "createReward" });
		const created = await repo.createReward(c.var.db, c.var.user.id, c.req.valid("json"));
		event.set({ "app.reward.id": created.id, "app.kcal.amount": created.kcal });
		c.header("Location", `/v1/rewards/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateReward" });
		const { id } = c.req.valid("param");
		event.set({ "app.reward.id": id });
		const updated = await repo.updateReward(c.var.db, c.var.user.id, id, c.req.valid("json"));
		if (!updated) throw notFound();
		return c.json(updated, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteReward" });
		const { id } = c.req.valid("param");
		event.set({ "app.reward.id": id });
		if (!(await repo.deleteReward(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	})
	.openapi(redeemRoute, async (c) => {
		event.set({ "app.api.operation_id": "redeemReward" });
		const { id } = c.req.valid("param");
		event.set({ "app.reward.id": id });
		const reward = await repo.findReward(c.var.db, c.var.user.id, id);
		if (!reward) throw notFound();
		event.set({ "app.kcal.amount": reward.price });
		const redemption = await repo.redeem(c.var.db, c.var.user.id, reward);
		if (!redemption) {
			const { balance } = await repo.balanceOf(c.var.db, c.var.user.id);
			throw new ProblemError(409, "Not enough kcal yet", {
				code: "balance_too_low",
				detail: `${reward.name} costs ${reward.price} kcal; you have ${balance}.`,
			});
		}
		event.set({ "app.redemption.id": redemption.id });
		const emailStatus = await sendRedeemEmail(c.var, reward, redemption.price);
		event.set({ "app.email.status": emailStatus });
		if (emailStatus !== "off") await repo.setEmailStatus(c.var.db, redemption.id, emailStatus);
		return c.json({ ...redemption, emailStatus }, 201);
	})
	.openapi(lookupRoute, async (c) => {
		event.set({ "app.api.operation_id": "lookupMenuKcal" });
		const { url } = c.req.valid("json");
		const kcal = await lookupMenuKcal(url, { allowHttp: c.var.config.icsAllowHttp }).catch((err) => {
			if (err instanceof MenuError)
				throw new ProblemError(422, "Couldn't read that menu", {
					code: "menu_unreadable",
					errors: [{ path: "url", message: err.message }],
				});
			throw err;
		});
		event.set({ "app.reward.lookup_found": kcal !== null });
		return c.json({ kcal }, 200);
	})
	.openapi(historyRoute, async (c) => {
		event.set({ "app.api.operation_id": "listRedemptions" });
		return c.json({ data: await repo.listRedemptions(c.var.db, c.var.user.id), nextCursor: null }, 200);
	})
	.openapi(deleteRedemptionRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteRedemption" });
		const { id } = c.req.valid("param");
		event.set({ "app.redemption.id": id });
		if (!(await repo.deleteRedemption(c.var.db, c.var.user.id, id)))
			throw new ProblemError(404, "Redemption not found", { code: "redemption_not_found" });
		return c.body(null, 204);
	});
