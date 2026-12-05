import { type Db, oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken } from "@mylife/db";
import { and, eq, max } from "drizzle-orm";

/** MCP clients the user has consented to, with when they last got a token. */
export async function listConnected(db: Db, userId: string) {
	const lastToken = db
		.select({ clientId: oauthRefreshToken.clientId, at: max(oauthRefreshToken.createdAt).as("at") })
		.from(oauthRefreshToken)
		.where(eq(oauthRefreshToken.userId, userId))
		.groupBy(oauthRefreshToken.clientId)
		.as("last_token");
	return db
		.select({
			clientId: oauthConsent.clientId,
			name: oauthClient.name,
			scopes: oauthConsent.scopes,
			connectedAt: oauthConsent.createdAt,
			lastTokenAt: lastToken.at,
		})
		.from(oauthConsent)
		.innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
		.leftJoin(lastToken, eq(lastToken.clientId, oauthConsent.clientId))
		.where(eq(oauthConsent.userId, userId))
		.orderBy(oauthConsent.createdAt);
}

/** Removes the consent and every token: the client's next /mcp call gets 401 and it can't refresh. */
export async function revokeClient(db: Db, userId: string, clientId: string) {
	const mine = (t: typeof oauthConsent | typeof oauthRefreshToken | typeof oauthAccessToken) =>
		and(eq(t.userId, userId), eq(t.clientId, clientId));
	const removed = await db.delete(oauthConsent).where(mine(oauthConsent)).returning({ id: oauthConsent.id });
	await db.delete(oauthAccessToken).where(mine(oauthAccessToken));
	await db.delete(oauthRefreshToken).where(mine(oauthRefreshToken));
	return removed.length > 0;
}
