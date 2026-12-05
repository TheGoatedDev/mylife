import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { type RuleParams, ruleParamsSchema, ruleSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { findBlockType } from "@/modules/block-types";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv, Deps } from "@/shared/types";
import * as repo from "./rules.repo";

const tags = ["rules"];
const middleware = requireUser;

const listRoute = createRoute({
	method: "get",
	path: "/rules",
	operationId: "listRules",
	summary: "List rules",
	tags,
	middleware,
	responses: { 200: { description: "Rules", ...json(listOf(ruleSchema, "RuleList")) }, 401: errors[401] },
});

const createRuleRoute = createRoute({
	method: "post",
	path: "/rules",
	operationId: "createRule",
	summary: "Create a rule",
	tags,
	middleware,
	request: { body: { required: true, ...json(ruleParamsSchema) } },
	responses: { 201: { description: "Created", ...json(ruleSchema) }, 401: errors[401], 422: errors[422] },
});

const replaceRoute = createRoute({
	method: "put",
	path: "/rules/{id}",
	operationId: "replaceRule",
	summary: "Replace a rule",
	tags,
	middleware,
	request: { params: idParam, body: { required: true, ...json(ruleParamsSchema) } },
	responses: {
		200: { description: "Replaced", ...json(ruleSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/rules/{id}",
	operationId: "deleteRule",
	summary: "Delete a rule",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

/** Every block type a rule names must exist and belong to the owner. */
async function requireTypes(db: Deps["db"], userId: string, params: RuleParams) {
	for (const id of repo.typeIdsOf(params))
		if (!(await findBlockType(db, userId, id)))
			throw new ProblemError(422, "Validation failed", {
				code: "validation_failed",
				errors: [{ path: "blockTypeId", message: "Unknown block type" }],
			});
}

const notFound = () => new ProblemError(404, "Rule not found", { code: "rule_not_found" });

export const ruleRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listRules" });
		return c.json({ data: await repo.listRules(c.var.db, c.var.user.id), nextCursor: null }, 200);
	})
	.openapi(createRuleRoute, async (c) => {
		event.set({ "app.api.operation_id": "createRule" });
		const params = c.req.valid("json");
		event.set({ "app.rule.type": params.type });
		await requireTypes(c.var.db, c.var.user.id, params);
		const created = await repo.createRule(c.var.db, c.var.user.id, params);
		event.set({ "app.rule.id": created.id });
		c.header("Location", `/v1/rules/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(replaceRoute, async (c) => {
		event.set({ "app.api.operation_id": "replaceRule" });
		const { id } = c.req.valid("param");
		const params = c.req.valid("json");
		event.set({ "app.rule.id": id, "app.rule.type": params.type });
		await requireTypes(c.var.db, c.var.user.id, params);
		const replaced = await repo.replaceRule(c.var.db, c.var.user.id, id, params);
		if (!replaced) throw notFound();
		return c.json(replaced, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteRule" });
		const { id } = c.req.valid("param");
		event.set({ "app.rule.id": id });
		if (!(await repo.deleteRule(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	});
