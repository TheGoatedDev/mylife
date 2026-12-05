import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { settingsSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { validationHook } from "@/shared/http";
import { errors } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { getOrCreateSettings } from "./settings.repo";

const getSettings = createRoute({
	method: "get",
	path: "/settings",
	operationId: "getSettings",
	summary: "Get the owner's settings (timezone, awake hours)",
	tags: ["settings"],
	middleware: [requireUser] as const,
	responses: {
		200: { description: "Settings", content: { "application/json": { schema: settingsSchema } } },
		401: errors[401],
	},
});

export const settingsRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook }).openapi(
	getSettings,
	async (c) => {
		event.set({ "app.api.operation_id": "getSettings" });
		return c.json(await getOrCreateSettings(c.var.db, c.var.user.id), 200);
	},
);
