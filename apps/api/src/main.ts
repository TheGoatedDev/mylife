import { serve } from "@hono/node-server";
import { createDb } from "@mylife/db";
import { createApp } from "./app";
import { env } from "./env";
import { createAuth } from "./shared/auth";

const db = createDb(env.DATABASE_URL);
const auth = createAuth(db, { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL });
const app = createApp({ db, auth }, { exposeSpec: env.NODE_ENV !== "production" });

serve({ fetch: app.fetch, port: env.PORT }, (info) => console.log(`api listening on :${info.port}`));
