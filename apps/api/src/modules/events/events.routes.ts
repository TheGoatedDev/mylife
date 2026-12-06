import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { blockRangeSchema, blockSpanIssue, eventInputSchema, eventPatchSchema, eventSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./events.repo";

const tags = ["events"];
const middleware = requireUser;

const listRoute = createRoute({
	method: "get",
	path: "/events",
	operationId: "listEvents",
	summary: "List one-off events overlapping a time range (42 days at most)",
	tags,
	middleware,
	request: { query: blockRangeSchema },
	responses: {
		200: { description: "Events", ...json(listOf(eventSchema, "EventList")) },
		401: errors[401],
		422: errors[422],
	},
});

const createEventRoute = createRoute({
	method: "post",
	path: "/events",
	operationId: "createEvent",
	summary: "Add a one-off event (busy time for the planner)",
	tags,
	middleware,
	request: { body: { required: true, ...json(eventInputSchema) } },
	responses: { 201: { description: "Created", ...json(eventSchema) }, 401: errors[401], 422: errors[422] },
});

const getRoute = createRoute({
	method: "get",
	path: "/events/{id}",
	operationId: "getEvent",
	summary: "Get one event",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 200: { description: "Event", ...json(eventSchema) }, 401: errors[401], 404: errors[404] },
});

const updateRoute = createRoute({
	method: "patch",
	path: "/events/{id}",
	operationId: "updateEvent",
	summary: "Rename, move or resize an event, or turn its reminder on or off",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(eventPatchSchema) },
	responses: {
		200: { description: "Updated", ...json(eventSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/events/{id}",
	operationId: "deleteEvent",
	summary: "Delete an event",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

const notFound = () => new ProblemError(404, "Event not found", { code: "event_not_found" });

export const eventRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listEvents" });
		const { from, to } = c.req.valid("query");
		const data = await repo.listEvents(c.var.db, c.var.user.id, new Date(from), new Date(to));
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(createEventRoute, async (c) => {
		event.set({ "app.api.operation_id": "createEvent" });
		const created = await repo.createEvent(c.var.db, c.var.user.id, c.req.valid("json"));
		event.set({ "app.event.id": created.id });
		c.header("Location", `/v1/events/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(getRoute, async (c) => {
		event.set({ "app.api.operation_id": "getEvent" });
		const { id } = c.req.valid("param");
		event.set({ "app.event.id": id });
		const found = await repo.findEvent(c.var.db, c.var.user.id, id);
		if (!found) throw notFound();
		return c.json(found, 200);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateEvent" });
		const { id } = c.req.valid("param");
		const patch = c.req.valid("json");
		event.set({ "app.event.id": id });
		const current = await repo.findEvent(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		const next = { ...current, ...patch };
		const issue = blockSpanIssue(next.startsAt, next.endsAt)?.replace("A block", "An event");
		if (issue)
			throw new ProblemError(422, "Validation failed", {
				code: "validation_failed",
				errors: [{ path: "endsAt", message: issue }],
			});
		const updated = await repo.updateEvent(c.var.db, c.var.user.id, id, patch);
		if (!updated) throw notFound();
		return c.json(updated, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteEvent" });
		const { id } = c.req.valid("param");
		event.set({ "app.event.id": id });
		if (!(await repo.deleteEvent(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	});
