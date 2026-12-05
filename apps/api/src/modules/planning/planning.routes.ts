import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { planAcceptSchema, planRequestSchema, planResultSchema, planSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { replaceSolverBlocks } from "@/modules/blocks";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, json } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import { computePlan } from "./plan";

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

export const planningRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(previewRoute, async (c) => {
		event.set({ "app.api.operation_id": "previewPlan" });
		const { plan } = await computePlan(c.var.db, c.var.user.id, c.req.valid("json").week);
		return c.json(plan, 200);
	})
	.openapi(acceptRoute, async (c) => {
		event.set({ "app.api.operation_id": "acceptPlan" });
		const { week, planHash } = c.req.valid("json");
		const { plan, apply } = await computePlan(c.var.db, c.var.user.id, week);
		event.set({ "app.plan.hash_matched": plan.planHash === planHash });
		if (plan.planHash !== planHash)
			throw new ProblemError(409, "The plan changed", {
				code: "plan_changed",
				detail: "Something changed since the preview. Preview the week again.",
			});
		await replaceSolverBlocks(c.var.db, c.var.user.id, apply.removeIds, apply.items);
		return c.json({ placed: apply.items.length, removed: apply.removeIds.length }, 200);
	});
