import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { serveWeb } from "./web";

describe("serveWeb", () => {
	const root = mkdtempSync(join(tmpdir(), "web-"));
	mkdirSync(join(root, "assets"));
	writeFileSync(join(root, "index.html"), "<html>app</html>");
	writeFileSync(join(root, "assets", "app-abc.js"), "js");
	writeFileSync(join(root, "sw.js"), "sw");
	const app = new Hono();
	app.get("/v1/known", (c) => c.json({ ok: true }));
	serveWeb(app, root);

	it("serves files, caching only hashed assets", async () => {
		const asset = await app.request("/assets/app-abc.js");
		expect(await asset.text()).toBe("js");
		expect(asset.headers.get("cache-control")).toContain("immutable");
		const sw = await app.request("/sw.js");
		expect(await sw.text()).toBe("sw");
		expect(sw.headers.get("cache-control")).toBeNull();
	});

	it("answers page paths with index.html", async () => {
		for (const path of ["/", "/settings", "/rules/new"])
			expect(await (await app.request(path)).text()).toContain("app");
	});

	it("leaves API paths alone", async () => {
		expect(await (await app.request("/v1/known")).json()).toEqual({ ok: true });
		expect((await app.request("/v1/missing")).status).toBe(404);
		expect((await app.request("/ics/abc.ics")).status).toBe(404);
	});
});
