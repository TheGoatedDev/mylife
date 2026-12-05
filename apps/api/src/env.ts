import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		DATABASE_URL: z.url(),
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.url(),
		PORT: z.coerce.number().default(3000),
		NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
		/** Allow http:// calendar links (local fixtures in dev and E2E). Never set in production. */
		ICS_ALLOW_HTTP: z.stringbool().default(false),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
