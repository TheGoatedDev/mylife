import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		DATABASE_URL: z.url(),
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.url(),
		PORT: z.coerce.number().default(3000),
		NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
		/** Allow http:// calendar and menu links (local fixtures in dev and E2E). Never set in production. */
		ICS_ALLOW_HTTP: z.stringbool().default(false),
		/** Built web app (apps/web/dist) to serve from the API, as in the container. Dev uses Vite instead. */
		WEB_DIR: z.string().optional(),
		/** Web Push (VAPID) keys: `pnpm --filter @mylife/api exec web-push generate-vapid-keys`. Push is off without them. */
		VAPID_PUBLIC_KEY: z.string().optional(),
		VAPID_PRIVATE_KEY: z.string().optional(),
		VAPID_SUBJECT: z.string().default("mailto:mylife@localhost"),
		/** Resend API key for the redeem email. Email is off without it. */
		RESEND_API_KEY: z.string().optional(),
		/** Sender; its domain must be verified in Resend. */
		EMAIL_FROM: z.string().default("MyLife² <mylife@resend.thegoated.dev>"),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
