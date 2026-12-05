import { serve } from "@hono/node-server";
import { createAuth } from "@mylife/auth/server";
import { createDb } from "@mylife/db";
import { createApp } from "./app";
import { env } from "./env";
import { startFeedPoller } from "./modules/calendar-in";

const db = createDb(env.DATABASE_URL);
const auth = createAuth(db, { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL });
const config = { icsAllowHttp: env.ICS_ALLOW_HTTP, publicUrl: env.BETTER_AUTH_URL };
const app = createApp({ db, auth, config }, { exposeSpec: env.NODE_ENV !== "production" });
startFeedPoller(db, { allowHttp: config.icsAllowHttp });

serve({ fetch: app.fetch, port: env.PORT }, (info) => console.log(`api listening on :${info.port}`));
