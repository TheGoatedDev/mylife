import { createAuth, createOwner } from "@mylife/auth/server";
import { createTestDb } from "@mylife/db/testing";
import { event } from "@mylife/telemetry";
import { setupTestTelemetry } from "@mylife/telemetry/testing";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";

const exporter = setupTestTelemetry();
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
	const db = await createTestDb();
	const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret-123", baseURL: "http://localhost:5173" });
	await createOwner(auth, { email: "owner@example.com", password: "correct-horse-battery", name: "Owner" });
	app = createApp({ db, auth, config: { icsAllowHttp: false, publicUrl: "http://localhost:5173" } });
	app.get("/boom", () => {
		throw new TypeError("kaboom");
	});
	app.get("/nested", (c) =>
		trace.getTracer("t").startActiveSpan("child", (span) => {
			event.set({ "app.block.id": "b1" });
			span.end();
			return c.json({ ok: true });
		}),
	);
});
beforeEach(() => exporter.reset());

const roots = () => exporter.getFinishedSpans().filter((s) => s.kind === SpanKind.SERVER);

describe("wide events", () => {
	it("emits exactly one root event per request with baseline fields", async () => {
		const res = await app.request("/health", { headers: { "X-Client-Platform": "web" } });
		expect(roots()).toHaveLength(1);
		const [root] = roots();
		expect(root?.attributes["app.request.id"]).toBe(res.headers.get("x-request-id"));
		expect(root?.attributes["app.request.id"]).toBe(root?.spanContext().traceId);
		expect(root?.attributes["app.client.platform"]).toBe("web");
	});

	it("records a 4xx with app.error.code and no ERROR status", async () => {
		await app.request("/v1/settings");
		const [root] = roots();
		expect(root?.attributes["app.error.code"]).toBe("unauthenticated");
		expect(root?.status.code).not.toBe(SpanStatusCode.ERROR);
	});

	it("records a thrown error with ERROR status, exception and error.type", async () => {
		expect((await app.request("/boom")).status).toBe(500);
		const [root] = roots();
		expect(root?.status.code).toBe(SpanStatusCode.ERROR);
		expect(root?.events.some((e) => e.name === "exception")).toBe(true);
		expect(root?.attributes["error.type"]).toBe("TypeError");
	});

	it("event.set inside a child span writes to the root", async () => {
		await app.request("/nested");
		const [root] = roots();
		expect(root?.attributes["app.block.id"]).toBe("b1");
		const child = exporter.getFinishedSpans().find((s) => s.name === "child");
		expect(child?.attributes["app.block.id"]).toBeUndefined();
	});
});
