// Fresh E2E database with the owner account. Run by Playwright's global setup.
import { createAuth, createOwner } from "@mylife/auth/server";
import { createDb } from "@mylife/db";
import { resetDatabase } from "@mylife/db/reset";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (a *_e2e database)");
await resetDatabase(url);
const auth = createAuth(createDb(url), {
	secret: process.env.BETTER_AUTH_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-1234",
	baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:5180",
});
await createOwner(auth, { email: "owner@example.com", password: "e2e-password-2026", name: "Owner" });
console.log(`reset ${new URL(url).pathname.slice(1)} and created owner`);
process.exit(0);
