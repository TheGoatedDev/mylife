import { createAuth, createOwner } from "@mylife/auth/server";
import { createTestDb } from "@mylife/db/testing";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";

const BASE = "http://localhost:5173";
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
	const db = await createTestDb();
	const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret-123", baseURL: BASE });
	await createOwner(auth, { email: "owner@example.com", password: "correct-horse-battery", name: "Owner" });
	app = createApp({ db, auth, config: { icsAllowHttp: false, publicUrl: "http://localhost:5173" } });
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
	app.request(path, {
		method: "POST",
		headers: { "Content-Type": "application/json", Origin: BASE, ...headers },
		body: JSON.stringify(body),
	});

async function signIn(password = "correct-horse-battery") {
	return post("/api/auth/sign-in/email", { email: "owner@example.com", password });
}

describe("health", () => {
	it("GET /health is ok without dependencies", async () => {
		expect((await app.request("/health")).status).toBe(200);
	});
	it("GET /ready pings the db", async () => {
		expect((await app.request("/ready")).status).toBe(200);
	});
});

describe("auth", () => {
	it("rejects public sign-up", async () => {
		const res = await post("/api/auth/sign-up/email", {
			email: "intruder@example.com",
			password: "password1234",
			name: "X",
		});
		expect(res.status).toBeGreaterThanOrEqual(400);
		expect((await signIn()).status).toBe(200); // owner unaffected
	});

	it("signs the owner in and rejects a wrong password", async () => {
		const ok = await signIn();
		expect(ok.status).toBe(200);
		expect(ok.headers.get("set-cookie")).toContain("session_token");
		expect((await signIn("wrong-password-123")).status).toBe(401);
	});
});

describe("GET /v1/settings", () => {
	it("returns 401 problem+json without a session", async () => {
		const res = await app.request("/v1/settings");
		expect(res.status).toBe(401);
		expect(res.headers.get("content-type")).toContain("application/problem+json");
		expect(await res.json()).toMatchObject({ status: 401, code: "unauthenticated" });
	});

	it("returns default settings for the signed-in owner", async () => {
		const cookie = (await signIn()).headers.get("set-cookie") ?? "";
		const res = await app.request("/v1/settings", { headers: { Cookie: cookie.split(";")[0] ?? "" } });
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			timezone: "Europe/London",
			awakeHours: { mon: { start: "07:00", end: "23:00" } },
		});
	});
});
