import { event } from "@mylife/telemetry";
import { createMiddleware } from "hono/factory";
import { problem } from "./http";
import type { AppEnv } from "./types";

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
	const mcpUser = c.env?.mcpUser;
	if (mcpUser) {
		c.set("user", mcpUser);
		event.set({ "user.id": mcpUser.id, "app.auth.method": "mcp" });
		return next();
	}
	const session = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return problem(c, 401, "Not signed in", { code: "unauthenticated" });
	c.set("user", session.user);
	event.set({ "user.id": session.user.id, "app.auth.method": "session" });
	await next();
});
