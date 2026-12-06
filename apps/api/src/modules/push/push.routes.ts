import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, json, problemSchema } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./push.repo";
import { sendToUser } from "./sender";

const tags = ["push"];
const middleware = requireUser;
const b64url = z
	.string()
	.regex(/^[A-Za-z0-9_-]+$/)
	.max(200);
const subscriptionSchema = z
	.object({ endpoint: z.url().max(2048), keys: z.object({ p256dh: b64url, auth: b64url }) })
	.openapi("PushSubscriptionInput");

const configRoute = createRoute({
	method: "get",
	path: "/push/config",
	operationId: "getPushConfig",
	summary: "The VAPID public key browsers subscribe with (null when push is off on this server)",
	tags,
	middleware,
	responses: {
		200: { description: "Config", ...json(z.object({ publicKey: z.string().nullable() }).openapi("PushConfig")) },
		401: errors[401],
	},
});

const subscribeRoute = createRoute({
	method: "post",
	path: "/push/subscriptions",
	operationId: "createPushSubscription",
	summary: "Save this device's push subscription",
	tags,
	middleware,
	request: { body: { required: true, ...json(subscriptionSchema) } },
	responses: { 204: { description: "Saved" }, 401: errors[401], 422: errors[422] },
});

const unsubscribeRoute = createRoute({
	method: "delete",
	path: "/push/subscriptions",
	operationId: "deletePushSubscription",
	summary: "Forget a device's push subscription",
	tags,
	middleware,
	request: { query: z.object({ endpoint: z.url() }) },
	responses: { 204: { description: "Removed" }, 401: errors[401], 422: errors[422] },
});

const testRoute = createRoute({
	method: "post",
	path: "/push/test",
	operationId: "sendTestPush",
	summary: "Send a test reminder to every device of the owner",
	tags,
	middleware,
	responses: {
		200: {
			description: "Sent",
			...json(z.object({ sent: z.number(), failed: z.number(), removed: z.number() }).openapi("PushTestResult")),
		},
		401: errors[401],
		503: { description: "Push is not configured", content: { "application/problem+json": { schema: problemSchema } } },
	},
});

export const pushRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(configRoute, (c) => {
		event.set({ "app.api.operation_id": "getPushConfig" });
		return c.json({ publicKey: c.var.pusher?.publicKey ?? null }, 200);
	})
	.openapi(subscribeRoute, async (c) => {
		event.set({ "app.api.operation_id": "createPushSubscription" });
		const { endpoint, keys } = c.req.valid("json");
		// The API sends to this URL later: only https push services.
		if (new URL(endpoint).protocol !== "https:")
			throw new ProblemError(422, "Validation failed", {
				code: "validation_failed",
				errors: [{ path: "endpoint", message: "Push endpoints must use https" }],
			});
		await repo.saveSubscription(c.var.db, c.var.user.id, { endpoint, ...keys });
		return c.body(null, 204);
	})
	.openapi(unsubscribeRoute, async (c) => {
		event.set({ "app.api.operation_id": "deletePushSubscription" });
		await repo.removeSubscription(c.var.db, c.var.user.id, c.req.valid("query").endpoint);
		return c.body(null, 204);
	})
	.openapi(testRoute, async (c) => {
		event.set({ "app.api.operation_id": "sendTestPush" });
		if (!c.var.pusher) throw new ProblemError(503, "Push is off on this server", { code: "push_not_configured" });
		const r = await sendToUser(c.var.db, c.var.pusher, c.var.user.id, {
			title: "MyLife² reminders are on",
			body: "You'll get a nudge before each block starts.",
			tag: "test",
		});
		event.set({
			"app.push.sent_count": r.sent,
			"app.push.failed_count": r.failed,
			"app.push.expired_removed_count": r.removed,
		});
		return c.json(r, 200);
	});
