import type { Db } from "@mylife/db";
import { createId } from "@paralleldrive/cuid2";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export type AuthOptions = { secret: string; baseURL: string };

// Single-user app: sign-up is off; the owner account is created with createOwner().
export function createAuth(db: Db, { secret, baseURL }: AuthOptions) {
	return betterAuth({
		secret,
		baseURL,
		trustedOrigins: [baseURL],
		database: drizzleAdapter(db, { provider: "pg" }),
		emailAndPassword: { enabled: true, disableSignUp: true },
		advanced: { database: { generateId: () => createId() } },
	});
}
export type Auth = ReturnType<typeof createAuth>;

export { createOwner } from "./create-owner";
