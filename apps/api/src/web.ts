import { serveStatic } from "@hono/node-server/serve-static";
import type { Env, Hono } from "hono";

const API = /^\/(v1|api|ics)(\/|$)|^\/(health|ready)$/;

/** Serves the built SPA: files as they are, any other page path gets index.html. API paths keep their 404s. */
export function serveWeb<E extends Env>(app: Hono<E>, root: string) {
	app.use("/assets/*", async (c, next) => {
		await next();
		c.header("Cache-Control", "public, max-age=31536000, immutable"); // hashed file names
	});
	app.use("*", async (c, next) => (API.test(c.req.path) ? next() : serveStatic({ root })(c, next)));
	app.get("*", async (c, next) => (API.test(c.req.path) ? next() : serveStatic({ root, path: "index.html" })(c, next)));
}
