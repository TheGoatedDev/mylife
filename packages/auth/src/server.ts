import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import type { Db } from "@mylife/db";
import { createId } from "@paralleldrive/cuid2";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { jwt } from "better-auth/plugins";

export type AuthOptions = { secret: string; baseURL: string };

/** Scopes an MCP client can ask for. `mylife:write` covers every change; reads need `mylife:read`. */
export const MCP_SCOPES = ["mylife:read", "mylife:write"] as const;
export type McpScope = (typeof MCP_SCOPES)[number];
/** Where the MCP server lives; tokens are bound to it. */
export const mcpResource = (baseURL: string) => `${baseURL}/mcp`;

// Single-user app: sign-up is off; the owner account is created with createOwner().
// OAuth (for MCP clients): clients register themselves (DCR, or a CIMD client id URL); only the owner's
// login and the consent page can grant them access.
export function createAuth(db: Db, { secret, baseURL }: AuthOptions) {
	return betterAuth({
		secret,
		baseURL,
		trustedOrigins: [baseURL],
		database: drizzleAdapter(db, { provider: "pg" }),
		emailAndPassword: { enabled: true, disableSignUp: true },
		advanced: { database: { generateId: () => createId() } },
		plugins: [
			jwt(),
			mcp({
				loginPage: "/login",
				consentPage: "/oauth/consent",
				resource: mcpResource(baseURL),
				scopes: ["openid", "offline_access", ...MCP_SCOPES],
				allowDynamicClientRegistration: true,
				allowUnauthenticatedClientRegistration: true,
			}),
			cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
		],
	});
}
export type Auth = ReturnType<typeof createAuth>;

export { requireMcpAuth } from "@better-auth/mcp";
export { createOwner } from "./create-owner";
