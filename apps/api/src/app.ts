import { OpenAPIHono } from "@hono/zod-openapi";
import { sql } from "drizzle-orm";
import { requestId } from "hono/request-id";
import { settingsRoutes } from "@/modules/settings";
import { onError, validationHook } from "@/shared/http";
import type { AppEnv, Deps } from "@/shared/types";

export function createApp(deps: Deps, { exposeSpec = false } = {}) {
	const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook });
	app.use(requestId());
	app.use(async (c, next) => {
		c.set("db", deps.db);
		c.set("auth", deps.auth);
		await next();
	});
	app.onError(onError);

	app.get("/health", (c) => c.json({ status: "ok" }));
	app.get("/ready", async (c) => {
		await deps.db.execute(sql`select 1`);
		return c.json({ status: "ok" });
	});
	app.on(["GET", "POST"], "/api/auth/*", (c) => deps.auth.handler(c.req.raw));
	app.route("/v1", settingsRoutes);

	if (exposeSpec) app.doc31("/openapi.json", openApiInfo);
	return app;
}

export const openApiInfo = { openapi: "3.1.0", info: { title: "MyLife API", version: "1" } };
