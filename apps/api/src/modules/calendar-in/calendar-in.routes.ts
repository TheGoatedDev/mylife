import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { blockRangeSchema, busyEventSchema, calendarFeedInputSchema, calendarFeedSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, json, listOf, problemSchema } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./calendar-in.repo";
import { FeedError } from "./ics-fetch";
import { readFeed, syncFeed } from "./sync";

const tags = ["calendar-feed"];
const middleware = requireUser;
const feedFailed = (err: FeedError, status: 422 | 502) =>
	new ProblemError(status, "Couldn't read the calendar", { code: "ics_fetch_failed", detail: err.message });

const getRoute = createRoute({
	method: "get",
	path: "/calendar-feed",
	operationId: "getCalendarFeed",
	summary: "Status of the Proton busy feed",
	tags,
	middleware,
	responses: { 200: { description: "Feed status", ...json(calendarFeedSchema) }, 401: errors[401] },
});

const putRoute = createRoute({
	method: "put",
	path: "/calendar-feed",
	operationId: "replaceCalendarFeed",
	summary: "Set the Proton busy-only share link (fetched before it is saved)",
	tags,
	middleware,
	request: { body: { required: true, ...json(calendarFeedInputSchema) } },
	responses: {
		200: { description: "Saved and fetched", ...json(calendarFeedSchema) },
		401: errors[401],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/calendar-feed",
	operationId: "deleteCalendarFeed",
	summary: "Remove the feed and its busy events",
	tags,
	middleware,
	responses: { 204: { description: "Removed" }, 401: errors[401] },
});

const refreshRoute = createRoute({
	method: "post",
	path: "/calendar-feed/refresh",
	operationId: "refreshCalendarFeed",
	summary: "Fetch the feed now",
	tags,
	middleware,
	responses: {
		200: { description: "Fetched", ...json(calendarFeedSchema) },
		401: errors[401],
		404: errors[404],
		502: {
			description: "The feed could not be fetched; old busy events kept",
			content: { "application/problem+json": { schema: problemSchema } },
		},
	},
});

const busyRoute = createRoute({
	method: "get",
	path: "/busy-events",
	operationId: "listBusyEvents",
	summary: "Busy time from the feed overlapping a range (42 days at most)",
	tags: ["busy-events"],
	middleware,
	request: { query: blockRangeSchema },
	responses: {
		200: { description: "Busy events", ...json(listOf(busyEventSchema, "BusyEventList")) },
		401: errors[401],
		422: errors[422],
	},
});

export const calendarInRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(getRoute, async (c) => {
		event.set({ "app.api.operation_id": "getCalendarFeed" });
		return c.json(repo.toApi(await repo.findFeed(c.var.db, c.var.user.id)), 200);
	})
	.openapi(putRoute, async (c) => {
		event.set({ "app.api.operation_id": "replaceCalendarFeed" });
		const { url } = c.req.valid("json");
		const opts = { allowHttp: c.var.config.icsAllowHttp };
		// Fetch first: a bad link changes nothing.
		const intervals = await readFeed(url, opts).catch((err) => {
			throw err instanceof FeedError ? feedFailed(err, 422) : err;
		});
		const row = await repo.storeSuccess(c.var.db, c.var.user.id, url, intervals, new Date());
		return c.json(repo.toApi(row), 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteCalendarFeed" });
		await repo.deleteFeed(c.var.db, c.var.user.id);
		return c.body(null, 204);
	})
	.openapi(refreshRoute, async (c) => {
		event.set({ "app.api.operation_id": "refreshCalendarFeed" });
		const feed = await repo.findFeed(c.var.db, c.var.user.id);
		if (!feed) throw new ProblemError(404, "No calendar link saved", { code: "calendar_feed_not_found" });
		const row = await syncFeed(c.var.db, c.var.user.id, feed.url, { allowHttp: c.var.config.icsAllowHttp }).catch(
			(err) => {
				throw err instanceof FeedError ? feedFailed(err, 502) : err;
			},
		);
		return c.json(repo.toApi(row), 200);
	})
	.openapi(busyRoute, async (c) => {
		event.set({ "app.api.operation_id": "listBusyEvents" });
		const { from, to } = c.req.valid("query");
		const data = await repo.listBusy(c.var.db, c.var.user.id, new Date(from), new Date(to));
		event.set({ "app.busy_event.count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	});
