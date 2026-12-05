import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { blockInputSchema, blockPatchSchema, blockRangeSchema, blockSchema, blockSpanIssue } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { findBlockType } from "@/modules/block-types";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv, Deps } from "@/shared/types";
import * as repo from "./blocks.repo";

const tags = ["blocks"];
const middleware = requireUser;

const listRoute = createRoute({
	method: "get",
	path: "/blocks",
	operationId: "listBlocks",
	summary: "List blocks overlapping a time range (42 days at most)",
	tags,
	middleware,
	request: { query: blockRangeSchema },
	responses: {
		200: { description: "Blocks", ...json(listOf(blockSchema, "BlockList")) },
		401: errors[401],
		422: errors[422],
	},
});

const createBlockRoute = createRoute({
	method: "post",
	path: "/blocks",
	operationId: "createBlock",
	summary: "Place a block by hand (pinned)",
	tags,
	middleware,
	request: { body: { required: true, ...json(blockInputSchema) } },
	responses: { 201: { description: "Created", ...json(blockSchema) }, 401: errors[401], 422: errors[422] },
});

const updateRoute = createRoute({
	method: "patch",
	path: "/blocks/{id}",
	operationId: "updateBlock",
	summary: "Move, resize or retype a block",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(blockPatchSchema) },
	responses: {
		200: { description: "Updated", ...json(blockSchema) },
		401: errors[401],
		404: errors[404],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/blocks/{id}",
	operationId: "deleteBlock",
	summary: "Delete a block",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404] },
});

const invalid = (path: string, message: string) =>
	new ProblemError(422, "Validation failed", { code: "validation_failed", errors: [{ path, message }] });

async function requireBlockType(db: Deps["db"], userId: string, id: string) {
	const type = await findBlockType(db, userId, id);
	if (!type) throw invalid("blockTypeId", "Unknown block type");
	return type;
}

const minutes = (b: { startsAt: string; endsAt: string }) => (Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 60_000;
const notFound = () => new ProblemError(404, "Block not found", { code: "block_not_found" });

export const blockRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listBlocks" });
		const { from, to } = c.req.valid("query");
		event.set({ "app.blocks.range_days": Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) });
		const data = await repo.listBlocks(c.var.db, c.var.user.id, new Date(from), new Date(to));
		event.set({ "app.block.count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(createBlockRoute, async (c) => {
		event.set({ "app.api.operation_id": "createBlock" });
		const input = c.req.valid("json");
		const type = await requireBlockType(c.var.db, c.var.user.id, input.blockTypeId);
		const created = await repo.createBlock(c.var.db, c.var.user.id, input);
		event.set({
			"app.block.id": created.id,
			"app.block.source": created.source,
			"app.block.duration_min": minutes(created),
			"app.block_type.id": type.id,
			"app.block_type.kind": type.kind,
		});
		c.header("Location", `/v1/blocks/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateBlock" });
		const { id } = c.req.valid("param");
		const patch = c.req.valid("json");
		event.set({ "app.block.id": id });
		const current = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		const next = { ...current, ...patch };
		const issue = blockSpanIssue(next.startsAt, next.endsAt);
		if (issue) throw invalid("endsAt", issue);
		if (patch.blockTypeId) await requireBlockType(c.var.db, c.var.user.id, patch.blockTypeId);
		const updated = await repo.updateBlock(c.var.db, c.var.user.id, id, patch);
		if (!updated) throw notFound();
		event.set({ "app.block.source": updated.source, "app.block.duration_min": minutes(updated) });
		return c.json(updated, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteBlock" });
		const { id } = c.req.valid("param");
		event.set({ "app.block.id": id });
		if (!(await repo.deleteBlock(c.var.db, c.var.user.id, id))) throw notFound();
		return c.body(null, 204);
	});
