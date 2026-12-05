import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { MCP_SCOPES, type McpScope, mcpResource, requireMcpAuth } from "@mylife/auth/server";
import { oauthConsent, user } from "@mylife/db";
import { event } from "@mylife/telemetry";
import { and, eq } from "drizzle-orm";
import type { Hono } from "hono";
import type { AppEnv, Deps, SessionUser } from "@/shared/types";
import { type Api, registerTools } from "./tools";

type Caller = { user: SessionUser; scopes: ReadonlySet<McpScope> };

/**
 * Remote MCP server at /mcp (Streamable HTTP, stateless). Better Auth checks the OAuth access token; each tool
 * calls the REST routes in-process as the token's user, so rules, companions and validation stay in one place.
 */
export function mountMcp(app: Hono<AppEnv>, deps: Deps) {
	const api =
		(caller: Caller): Api =>
		async (method, path, body) => {
			const res = await app.request(
				path,
				{
					method,
					...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
				},
				{ mcpUser: caller.user },
			);
			const json = res.status === 204 ? undefined : await res.json().catch(() => undefined);
			if (!res.ok) {
				const p = json as { title?: string; detail?: string; errors?: { path: string; message: string }[] } | undefined;
				const fields = p?.errors?.map((e) => `${e.path}: ${e.message}`).join("; ");
				throw new Error([p?.title ?? `HTTP ${res.status}`, p?.detail, fields].filter(Boolean).join(" — "));
			}
			return json as never;
		};

	const handler = createMcpHandler(({ authInfo }) => {
		const caller = authInfo?.extra?.caller as Caller;
		const server = new McpServer({ name: "mylife", version: "1.1.0" }, { capabilities: { tools: {} } });
		registerTools(server, api(caller), caller.scopes);
		return server;
	});

	// Built on first request: the OpenAPI export mounts routes without real deps.
	const protect = () =>
		requireMcpAuth(
			deps.auth,
			async (request, claims) => {
				const userId = String(claims.sub);
				const clientId = String(claims.azp ?? claims.client_id ?? "");
				event.set({ "user.id": userId, "app.mcp.client_id": clientId, "app.mcp.scopes": String(claims.scope ?? "") });
				// Tokens are JWTs: a revoked client's token stays valid until it expires, so check its consent still exists.
				const [consent] = await deps.db
					.select({ id: oauthConsent.id })
					.from(oauthConsent)
					.where(and(eq(oauthConsent.clientId, clientId), eq(oauthConsent.userId, userId)));
				const [owner] = await deps.db.select().from(user).where(eq(user.id, userId));
				if (!consent || !owner)
					return Response.json(
						{ jsonrpc: "2.0", error: { code: -32001, message: "Access revoked" }, id: null },
						{ status: 401 },
					);
				const granted = new Set(String(claims.scope ?? "").split(" "));
				const caller: Caller = { user: owner, scopes: new Set(MCP_SCOPES.filter((s) => granted.has(s))) };
				return handler.fetch(request, {
					authInfo: { token: "", clientId, scopes: [...caller.scopes], extra: { caller } },
				});
			},
			{ resource: mcpResource(deps.config.publicUrl) },
		);

	let protectedMcp: ReturnType<typeof protect> | undefined;
	app.on(["GET", "POST", "DELETE"], "/mcp", (c) => {
		protectedMcp ??= protect();
		return protectedMcp(c.req.raw);
	});
	// OAuth discovery (RFC 8414 / RFC 9728) lives at the origin root; Better Auth answers it.
	app.get("/.well-known/*", (c) => deps.auth.handler(c.req.raw));
}
