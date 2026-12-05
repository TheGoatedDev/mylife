import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { settingsSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { validationHook } from "@/shared/http";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { getOrCreateSettings } from "./settings.repo";

const problemSchema = z
	.object({
		type: z.string(),
		title: z.string(),
		status: z.number(),
		code: z.string(),
		detail: z.string().optional(),
		instance: z.string().optional(),
	})
	.openapi("Problem");

const getSettings = createRoute({
	method: "get",
	path: "/settings",
	operationId: "getSettings",
	summary: "Get the owner's settings (timezone, awake hours)",
	tags: ["settings"],
	middleware: [requireUser] as const,
	responses: {
		200: { description: "Settings", content: { "application/json": { schema: settingsSchema } } },
		401: { description: "Not signed in", content: { "application/problem+json": { schema: problemSchema } } },
	},
});

export const settingsRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook }).openapi(
	getSettings,
	async (c) => {
		event.set({ "app.api.operation_id": "getSettings" });
		return c.json(await getOrCreateSettings(c.var.db, c.var.user.id), 200);
	},
);
