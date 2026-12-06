import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import {
	blockRangeSchema,
	busyEventSchema,
	calendarFeedInputSchema,
	calendarFeedPatchSchema,
	calendarFeedSchema,
	MAX_CALENDAR_FEEDS,
} from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch, problemSchema } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./calendar-in.repo";
import { FeedError } from "./ics-fetch";
import { readFeed, syncFeed } from "./sync";

const tags = ["calendar-feeds"];
const middleware = requireUser;
const feedFailed = (err: FeedError, status: 422 | 502) =>
	new ProblemError(status, "Couldn't read the calendar", { code: "ics_fetch_failed", detail: err.message });
const notFound = () => new ProblemError(404, "Calendar not found", { code: "calendar_feed_not_found" });
const badGateway = {
	description: "The feed could not be fetched; old busy events kept",
	content: { "application/problem+json": { schema: problemSchema } },
};

const listRoute = createRoute({
	method: "get",
	path: "/calendar-feeds",
	operationId: "listCalendarFeeds",
	summary: "Calendars whose busy time MyLife² reads, with their status",
	tags,
	middleware,
	responses: {
		200: { description: "Calendars", ...json(listOf(calendarFeedSchema, "CalendarFeedList")) },
		401: errors[401],
	},
});

const createFeedRoute = createRoute({
	method: "post",
	path: "/calendar-feeds",
	operationId: "createCalendarFeed",
	summary: `Add a calendar's iCal link (fetched before it is saved; ${MAX_CALENDAR_FEEDS} at most)`,
	tags,
	middleware,
	request: { body: { required: true, ...json(calendarFeedInputSchema) } },
	responses: {
		201: { description: "Saved and fetched", ...json(calendarFeedSchema) },
		401: errors[401],
		409: errors[409],
		422: errors[422],
	},
});

const updateRoute = createRoute({
	method: "patch",
	path: "/calendar-feeds/{id}",
	operationId: "updateCalendarFeed",
	summary: "Rename a calendar, or give it a new link (fetched before it is saved)",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(calendarFeedPatchSchema) },
	responses: {
		200: { description: "Updated", ...json(calendarFeedSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/calendar-feeds/{id}",
	operationId: "deleteCalendarFeed",
	summary: "Remove a calendar and its busy time",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Removed" }, 401: errors[401], 404: errors[404] },
});

const refreshRoute = createRoute({
	method: "post",
	path: "/calendar-feeds/{id}/refresh",
	operationId: "refreshCalendarFeed",
	summary: "Fetch a calendar now",
	tags,
	middleware,
	request: { params: idParam },
	responses: {
		200: { description: "Fetched", ...json(calendarFeedSchema) },
		401: errors[401],
		404: errors[404],
		502: badGateway,
	},
});

const busyRoute = createRoute({
	method: "get",
	path: "/busy-events",
	operationId: "listBusyEvents",
	summary: "Busy time from every calendar overlapping a range (42 days at most)",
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
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listCalendarFeeds" });
		const data = (await repo.listFeedsOf(c.var.db, c.var.user.id)).map(repo.toApi);
		event.set({ "app.ics_in.feed_count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(createFeedRoute, async (c) => {
		event.set({ "app.api.operation_id": "createCalendarFeed" });
		const input = c.req.valid("json");
		if ((await repo.countFeeds(c.var.db, c.var.user.id)) >= MAX_CALENDAR_FEEDS)
			throw new ProblemError(409, "Too many calendars", {
				code: "calendar_feed_limit",
				detail: `You can connect ${MAX_CALENDAR_FEEDS} calendars. Remove one first.`,
			});
		// Fetch first: a bad link saves nothing.
		const intervals = await readFeed(input.url, { allowHttp: c.var.config.icsAllowHttp }).catch((err) => {
			throw err instanceof FeedError ? feedFailed(err, 422) : err;
		});
		const row = await repo.createFeed(c.var.db, c.var.user.id, input, intervals, new Date());
		event.set({ "app.ics_in.feed_id": row.id });
		c.header("Location", `/v1/calendar-feeds/${row.id}`);
		return c.json(repo.toApi(row), 201);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateCalendarFeed" });
		const { id } = c.req.valid("param");
		const { name, url } = c.req.valid("json");
		event.set({ "app.ics_in.feed_id": id });
		let row = await repo.findFeed(c.var.db, c.var.user.id, id);
		if (!row) throw notFound();
		if (url) {
			const intervals = await readFeed(url, { allowHttp: c.var.config.icsAllowHttp }).catch((err) => {
				throw err instanceof FeedError ? feedFailed(err, 422) : err;
			});
			row = await repo.storeSuccess(c.var.db, row, url, intervals, new Date());
		}
		if (name) row = (await repo.renameFeed(c.var.db, c.var.user.id, id, name)) ?? row;
		return c.json(repo.toApi(row), 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteCalendarFeed" });
		const { id } = c.req.valid("param");
		event.set({ "app.ics_in.feed_id": id });
		if (!(await repo.deleteFeed(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	})
	.openapi(refreshRoute, async (c) => {
		event.set({ "app.api.operation_id": "refreshCalendarFeed" });
		const { id } = c.req.valid("param");
		event.set({ "app.ics_in.feed_id": id });
		const feed = await repo.findFeed(c.var.db, c.var.user.id, id);
		if (!feed) throw notFound();
		const row = await syncFeed(c.var.db, feed, { allowHttp: c.var.config.icsAllowHttp }).catch((err) => {
			throw err instanceof FeedError ? feedFailed(err, 502) : err;
		});
		return c.json(repo.toApi(row), 200);
	})
	.openapi(busyRoute, async (c) => {
		event.set({ "app.api.operation_id": "listBusyEvents" });
		const { from, to } = c.req.valid("query");
		const data = await repo.listBusy(c.var.db, c.var.user.id, new Date(from), new Date(to));
		event.set({ "app.busy_event.count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	});
