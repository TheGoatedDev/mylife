import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import {
	blockRangeSchema,
	clashSchema,
	planAcceptSchema,
	planRequestSchema,
	planResultSchema,
	planSchema,
} from "@mylife/contracts";
import { findClashes } from "@mylife/scheduler";
import { event } from "@mylife/telemetry";
import { listBlocks, replaceSolverBlocks } from "@/modules/blocks";
import { listBusy } from "@/modules/calendar-in";
import { listEvents } from "@/modules/events";
import { replaceSolverFasts } from "@/modules/fasts";
import { listRules } from "@/modules/rules";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, json, listOf } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { computePlan, span } from "./plan";

const tags = ["plans"];
const middleware = requireUser;

const previewRoute = createRoute({
	method: "post",
	path: "/plans/preview",
	operationId: "previewPlan",
	summary: "Plan a week from goals and rules without saving anything",
	tags,
	middleware,
	request: { body: { required: true, ...json(planRequestSchema) } },
	responses: { 200: { description: "Proposed plan", ...json(planSchema) }, 401: errors[401], 422: errors[422] },
});

const acceptRoute = createRoute({
	method: "post",
	path: "/plans/accept",
	operationId: "acceptPlan",
	summary: "Save the previewed plan: replaces the week's future, unpinned solver blocks",
	tags,
	middleware,
	request: { body: { required: true, ...json(planAcceptSchema) } },
	responses: {
		200: { description: "Saved", ...json(planResultSchema) },
		401: errors[401],
		409: errors[409],
		422: errors[422],
	},
});

const clashesRoute = createRoute({
	method: "get",
	path: "/clashes",
	operationId: "listClashes",
	summary: 'Future blocks over busy time or events, and whether "Fix clashes" can move them',
	tags,
	middleware,
	request: { query: blockRangeSchema },
	responses: {
		200: { description: "Clashes", ...json(listOf(clashSchema, "ClashList")) },
		401: errors[401],
		422: errors[422],
	},
});

export const planningRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(previewRoute, async (c) => {
		event.set({ "app.api.operation_id": "previewPlan" });
		const { week, mode } = c.req.valid("json");
		const { plan } = await computePlan(c.var.db, c.var.user.id, week, mode);
		return c.json(plan, 200);
	})
	.openapi(acceptRoute, async (c) => {
		event.set({ "app.api.operation_id": "acceptPlan" });
		const { week, mode, planHash } = c.req.valid("json");
		const { plan, apply } = await computePlan(c.var.db, c.var.user.id, week, mode);
		event.set({ "app.plan.hash_matched": plan.planHash === planHash });
		if (plan.planHash !== planHash)
			throw new ProblemError(409, "The plan changed", {
				code: "plan_changed",
				detail: "Something changed since the preview. Preview the week again.",
			});
		await replaceSolverBlocks(c.var.db, c.var.user.id, apply.removeIds, apply.items);
		// shortcut: blocks and fasts save in two transactions; if fasts fail, previewing again redoes only fasts.
		await replaceSolverFasts(c.var.db, c.var.user.id, apply.removeFastIds, apply.fasts);
		return c.json({ placed: apply.items.length, removed: apply.removeIds.length, fasts: apply.fasts.length }, 200);
	})
	.openapi(clashesRoute, async (c) => {
		event.set({ "app.api.operation_id": "listClashes" });
		const { from, to } = c.req.valid("query");
		const userId = c.var.user.id;
		const range = [new Date(from), new Date(to)] as const;
		const [blocks, busy, events, rules] = await Promise.all([
			listBlocks(c.var.db, userId, ...range),
			listBusy(c.var.db, userId, ...range),
			listEvents(c.var.db, userId, ...range),
			listRules(c.var.db, userId),
		]);
		const now = new Date();
		const future = blocks.filter((b) => new Date(b.startsAt) >= now);
		const byId = new Map(future.map((b) => [b.id, b]));
		const data = findClashes(
			future.map((b) => ({ ...span(b), id: b.id, blockTypeId: b.blockTypeId })),
			[
				...busy.filter((b) => !b.allDay).map((b) => ({ ...span(b), title: b.title, kind: "busy" as const })),
				...events.map((e) => ({ ...span(e), title: e.title, kind: "event" as const })),
			],
			rules,
		).map((x) => {
			const b = byId.get(x.block.id);
			return {
				blockId: x.block.id,
				fixable: b?.source === "solver" && !b.pinned,
				with: { kind: x.with.kind, ...(x.with.title && { title: x.with.title }) },
			};
		});
		event.set({ "app.solver.clash_count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	});
