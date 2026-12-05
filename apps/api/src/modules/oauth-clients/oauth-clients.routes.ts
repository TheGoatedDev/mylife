import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, json, listOf } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./oauth-clients.repo";

const tags = ["oauth-clients"];
const middleware = requireUser;

const clientSchema = z
	.object({
		clientId: z.string(),
		name: z.string(),
		scopes: z.array(z.string()),
		connectedAt: z.iso.datetime().optional(),
		lastTokenAt: z.iso.datetime().optional().openapi({ description: "When it last got an access token" }),
	})
	.openapi("ConnectedClient");

const listRoute = createRoute({
	method: "get",
	path: "/oauth/clients",
	operationId: "listConnectedClients",
	summary: "Apps (MCP clients) connected to my account",
	tags,
	middleware,
	responses: {
		200: { description: "Connected apps", ...json(listOf(clientSchema, "ConnectedClientList")) },
		401: errors[401],
	},
});

const revokeRoute = createRoute({
	method: "delete",
	path: "/oauth/clients/{clientId}",
	operationId: "revokeConnectedClient",
	summary: "Disconnect an app: its tokens stop working at once",
	tags,
	middleware,
	request: { params: z.object({ clientId: z.string() }) },
	responses: { 204: { description: "Disconnected" }, 401: errors[401], 404: errors[404] },
});

export const oauthClientRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listConnectedClients" });
		const rows = await repo.listConnected(c.var.db, c.var.user.id);
		return c.json(
			{
				data: rows.map((r) => ({
					clientId: r.clientId,
					name: r.name ?? "Unnamed app",
					scopes: r.scopes.filter((s) => s.startsWith("mylife:")),
					connectedAt: r.connectedAt?.toISOString(),
					lastTokenAt: r.lastTokenAt ? new Date(r.lastTokenAt).toISOString() : undefined,
				})),
				nextCursor: null,
			},
			200,
		);
	})
	.openapi(revokeRoute, async (c) => {
		event.set({ "app.api.operation_id": "revokeConnectedClient" });
		const { clientId } = c.req.valid("param");
		if (!(await repo.revokeClient(c.var.db, c.var.user.id, clientId)))
			throw new ProblemError(404, "Not found", { code: "not_found" });
		return c.body(null, 204);
	});
