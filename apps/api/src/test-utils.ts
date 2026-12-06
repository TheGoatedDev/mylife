import { createAuth, createOwner } from "@mylife/auth/server";
import { createTestDb } from "@mylife/db/testing";
import { createApp } from "./app";
import type { Pusher } from "./modules/push/pusher";
import type { Mailer } from "./modules/rewards/mailer";

export const BASE = "http://localhost:5173";

// biome-ignore lint/suspicious/noExplicitAny: test responses are asserted field by field
type TestResponse = Omit<Response, "json"> & { json(): Promise<any> };

/** App on an in-memory DB with signed-in clients for two users (for isolation tests). */
export async function setupApp(opts: { pusher?: Pusher; mailer?: Mailer } = {}) {
	const db = await createTestDb();
	const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret-123", baseURL: BASE });
	const app = createApp({
		db,
		auth,
		config: { icsAllowHttp: true, publicUrl: BASE },
		pusher: opts.pusher,
		mailer: opts.mailer,
	});
	const as = async (email: string) => {
		await createOwner(auth, { email, password: "correct-horse-battery", name: email });
		const res = await app.request("/api/auth/sign-in/email", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: BASE },
			body: JSON.stringify({ email, password: "correct-horse-battery" }),
		});
		const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
		const send = async (
			method: string,
			path: string,
			body?: unknown,
			type = "application/json",
		): Promise<TestResponse> =>
			await app.request(path, {
				method,
				headers: { Cookie: cookie, Origin: BASE, ...(body !== undefined && { "Content-Type": type }) },
				body: body === undefined ? undefined : JSON.stringify(body),
			});
		return {
			get: (path: string) => send("GET", path),
			post: (path: string, body: unknown) => send("POST", path, body),
			patch: (path: string, body: unknown) => send("PATCH", path, body, "application/merge-patch+json"),
			put: (path: string, body: unknown) => send("PUT", path, body),
			del: (path: string) => send("DELETE", path),
		};
	};
	return { app, db, owner: await as("owner@example.com"), other: await as("other@example.com") };
}
