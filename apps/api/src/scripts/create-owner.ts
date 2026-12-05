// Creates the single owner account (public sign-up is disabled).
// Usage: OWNER_EMAIL=... OWNER_PASSWORD=... OWNER_NAME=... pnpm --filter @mylife/api create-owner
import { createDb } from "@mylife/db";
import { env } from "@/env";
import { createAuth } from "@/shared/auth";
import { createOwner } from "@/shared/create-owner";

const { OWNER_EMAIL: email, OWNER_PASSWORD: password, OWNER_NAME: name = "Owner" } = process.env;
if (!email || !password) throw new Error("Set OWNER_EMAIL and OWNER_PASSWORD");

const auth = createAuth(createDb(env.DATABASE_URL), { secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL });
await createOwner(auth, { email, password, name });
console.log(`owner ${email} created`);
process.exit(0);
