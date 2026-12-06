import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { event } from "@mylife/telemetry";
import { Hono } from "hono";
import { listBlockTypes } from "@/modules/block-types";
import { listBlocks } from "@/modules/blocks";
import { listEvents } from "@/modules/events";
import { validationHook } from "@/shared/http";
import { errors, json } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { buildIcs } from "./build-ics";
import * as repo from "./calendar-out.repo";

const DAY = 86_400_000;
const tags = ["calendar-out"];
const middleware = requireUser;

const statusSchema = z
	.object({ enabled: z.boolean(), createdAt: z.iso.datetime().optional() })
	.openapi("CalendarOutStatus");
const linkSchema = z
	.object({
		url: z.url().openapi({ description: "Shown once: only a hash of the token is stored" }),
		createdAt: z.iso.datetime(),
	})
	.openapi("CalendarOutLink");

const getRoute = createRoute({
	method: "get",
	path: "/calendar-out",
	operationId: "getCalendarOut",
	summary: "Whether the subscribable feed link is on",
	tags,
	middleware,
	responses: { 200: { description: "Status", ...json(statusSchema) }, 401: errors[401] },
});

const rotateRoute = createRoute({
	method: "post",
	path: "/calendar-out/token",
	operationId: "createCalendarOutLink",
	summary: "Make a new feed link (the old one stops working)",
	tags,
	middleware,
	responses: { 201: { description: "New link, shown once", ...json(linkSchema) }, 401: errors[401] },
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/calendar-out",
	operationId: "deleteCalendarOut",
	summary: "Turn the feed link off",
	tags,
	middleware,
	responses: { 204: { description: "Turned off" }, 401: errors[401] },
});

export const calendarOutRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(getRoute, async (c) => {
		event.set({ "app.api.operation_id": "getCalendarOut" });
		const row = await repo.findOut(c.var.db, c.var.user.id);
		return c.json(row ? { enabled: true, createdAt: row.createdAt.toISOString() } : { enabled: false }, 200);
	})
	.openapi(rotateRoute, async (c) => {
		event.set({ "app.api.operation_id": "createCalendarOutLink" });
		const { token, createdAt } = await repo.rotateToken(c.var.db, c.var.user.id);
		const url = `${c.var.config.publicUrl}/ics/${token}.ics`;
		return c.json({ url, createdAt: createdAt.toISOString() }, 201);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteCalendarOut" });
		await repo.revoke(c.var.db, c.var.user.id);
		return c.body(null, 204);
	});

/** Public feed for calendar apps: the secret token in the path is the only credential. */
export const icsFeed = new Hono<AppEnv>().get("/ics/:file", async (c) => {
	const token = c.req.param("file").replace(/\.ics$/, "");
	const userId = await repo.ownerOfToken(c.var.db, token);
	if (!userId) return c.text("Not found", 404);
	const now = new Date();
	const window = [new Date(now.getTime() - 7 * DAY), new Date(now.getTime() + 60 * DAY)] as const;
	const [blocks, events, types] = await Promise.all([
		listBlocks(c.var.db, userId, ...window),
		listEvents(c.var.db, userId, ...window),
		listBlockTypes(c.var.db, userId),
	]);
	const names = new Map(types.map((t) => [t.id, t.name]));
	event.set({ "user.id": userId, "app.ics_out.block_count": blocks.length });
	const body = buildIcs(
		[
			...blocks.map((b) => ({
				id: b.id,
				name: names.get(b.blockTypeId) ?? "Block",
				startsAt: b.startsAt,
				endsAt: b.endsAt,
			})),
			...events.map((e) => ({ id: e.id, name: e.title, startsAt: e.startsAt, endsAt: e.endsAt })),
		].map((x) => ({ id: x.id, name: x.name, start: new Date(x.startsAt), end: new Date(x.endsAt) })),
		now,
	);
	return c.body(body, 200, { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" });
});
