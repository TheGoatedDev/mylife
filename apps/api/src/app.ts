import { OpenAPIHono } from "@hono/zod-openapi";
import { currentTraceId } from "@mylife/telemetry";
import { telemetry } from "@mylife/telemetry/hono";
import { sql } from "drizzle-orm";
import { requestId } from "hono/request-id";
import { blockTypeRoutes } from "@/modules/block-types";
import { blockRoutes } from "@/modules/blocks";
import { calendarInRoutes } from "@/modules/calendar-in";
import { calendarOutRoutes, icsFeed } from "@/modules/calendar-out";
import { eventRoutes } from "@/modules/events";
import { fastRoutes } from "@/modules/fasts";
import { mountMcp } from "@/modules/mcp";
import { oauthClientRoutes } from "@/modules/oauth-clients";
import { planningRoutes } from "@/modules/planning";
import { pushRoutes } from "@/modules/push";
import { rewardRoutes } from "@/modules/rewards";
import { ruleRoutes } from "@/modules/rules";
import { settingsRoutes } from "@/modules/settings";
import { onError, validationHook } from "@/shared/http";
import type { AppEnv, Deps } from "@/shared/types";

export function createApp(deps: Deps, { exposeSpec = false } = {}) {
	const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook });
	const [serverSpan, rootEvent] = telemetry();
	app.use(serverSpan);
	app.use(requestId({ generator: () => currentTraceId() ?? crypto.randomUUID() }));
	app.use(rootEvent);
	app.use(async (c, next) => {
		c.set("db", deps.db);
		c.set("auth", deps.auth);
		c.set("config", deps.config);
		c.set("pusher", deps.pusher);
		c.set("mailer", deps.mailer);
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
	app.route("/v1", blockTypeRoutes);
	app.route("/v1", blockRoutes);
	app.route("/v1", eventRoutes);
	app.route("/v1", fastRoutes);
	app.route("/v1", calendarInRoutes);
	app.route("/v1", calendarOutRoutes);
	app.route("/", icsFeed);
	app.route("/v1", ruleRoutes);
	app.route("/v1", planningRoutes);
	app.route("/v1", pushRoutes);
	app.route("/v1", oauthClientRoutes);
	app.route("/v1", rewardRoutes);
	mountMcp(app, deps);

	if (exposeSpec) app.doc31("/openapi.json", openApiInfo);
	return app;
}

export const openApiInfo = { openapi: "3.1.0", info: { title: "MyLife² API", version: "1" } };
