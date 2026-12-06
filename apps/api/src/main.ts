import { serve } from "@hono/node-server";
import { createAuth } from "@mylife/auth/server";
import { createDb } from "@mylife/db";
import { migrateDatabase } from "@mylife/db/migrate";
import { createApp } from "./app";
import { env } from "./env";
import { startFeedPoller } from "./modules/calendar-in";
import { createPusher, startReminderSender } from "./modules/push";
import { createMailer } from "./modules/rewards";
import { serveWeb } from "./web";

await migrateDatabase(env.DATABASE_URL);
const db = createDb(env.DATABASE_URL);
const auth = createAuth(db, { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL });
const config = { icsAllowHttp: env.ICS_ALLOW_HTTP, publicUrl: env.BETTER_AUTH_URL };
const pusher = createPusher({
	publicKey: env.VAPID_PUBLIC_KEY,
	privateKey: env.VAPID_PRIVATE_KEY,
	subject: env.VAPID_SUBJECT,
});
const mailer = createMailer({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
const app = createApp({ db, auth, config, pusher, mailer }, { exposeSpec: env.NODE_ENV !== "production" });
if (env.WEB_DIR) serveWeb(app, env.WEB_DIR);
startFeedPoller(db, { allowHttp: config.icsAllowHttp });
if (pusher) startReminderSender(db, pusher);

serve({ fetch: app.fetch, port: env.PORT }, (info) => console.log(`api listening on :${info.port}`));
