import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { fastListQuerySchema, fastPatchSchema, fastSchema, fastSpanIssue, fastStartSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./fasts.repo";

const tags = ["fasts"];
const middleware = requireUser;

const listRoute = createRoute({
	method: "get",
	path: "/fasts",
	operationId: "listFasts",
	summary: "Fasts overlapping a time range (42 days at most), or without a range the 30 latest that have started",
	tags,
	middleware,
	request: { query: fastListQuerySchema },
	responses: {
		200: { description: "Fasts", ...json(listOf(fastSchema, "FastList")) },
		401: errors[401],
		422: errors[422],
	},
});

const startRoute = createRoute({
	method: "post",
	path: "/fasts",
	operationId: "startFast",
	summary: "Start an unplanned fast now",
	tags,
	middleware,
	request: { body: { required: true, ...json(fastStartSchema) } },
	responses: {
		201: { description: "Started", ...json(fastSchema) },
		401: errors[401],
		409: errors[409],
		422: errors[422],
	},
});

const updateRoute = createRoute({
	method: "patch",
	path: "/fasts/{id}",
	operationId: "updateFast",
	summary: "Change a fast's start, end or goal; ends a running fast when given an end",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(fastPatchSchema) },
	responses: {
		200: { description: "Updated", ...json(fastSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/fasts/{id}",
	operationId: "deleteFast",
	summary: "Delete a fast",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

const notFound = () => new ProblemError(404, "Fast not found", { code: "fast_not_found" });

export const fastRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listFasts" });
		const { from, to } = c.req.valid("query");
		const data =
			from && to
				? await repo.listFasts(c.var.db, c.var.user.id, new Date(from), new Date(to))
				: await repo.recentFasts(c.var.db, c.var.user.id);
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(startRoute, async (c) => {
		event.set({ "app.api.operation_id": "startFast" });
		const { goalMin } = c.req.valid("json");
		if (await repo.runningFast(c.var.db, c.var.user.id))
			throw new ProblemError(409, "A fast is already running", { code: "fast_running" });
		const created = await repo.startFast(c.var.db, c.var.user.id, goalMin);
		event.set({ "app.fast.id": created.id, "app.fast.source": "manual", "app.fast.goal_min": goalMin });
		c.header("Location", `/v1/fasts/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateFast" });
		const { id } = c.req.valid("param");
		const patch = c.req.valid("json");
		event.set({ "app.fast.id": id });
		const current = await repo.findFast(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		const next = { ...current, ...patch };
		const issue = fastSpanIssue(next.startsAt, next.endsAt);
		if (issue)
			throw new ProblemError(422, "Validation failed", {
				code: "validation_failed",
				errors: [{ path: "endsAt", message: issue }],
			});
		const updated = await repo.updateFast(c.var.db, c.var.user.id, id, patch);
		if (!updated) throw notFound();
		event.set({ "app.fast.source": updated.source, "app.fast.goal_min": updated.goalMin });
		return c.json(updated, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteFast" });
		const { id } = c.req.valid("param");
		event.set({ "app.fast.id": id });
		if (!(await repo.deleteFast(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	});
