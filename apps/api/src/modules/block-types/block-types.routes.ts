import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { blockTypeInputSchema, blockTypePatchSchema, blockTypeSchema } from "@mylife/contracts";
import { event } from "@mylife/telemetry";
import { ProblemError, validationHook } from "@/shared/http";
import { errors, idParam, json, listOf, mergePatch } from "@/shared/openapi";
import { requireUser } from "@/shared/require-user";
import type { AppEnv } from "@/shared/types";
import * as repo from "./block-types.repo";

const tags = ["block-types"];
const middleware = requireUser;

const listRoute = createRoute({
	method: "get",
	path: "/block-types",
	operationId: "listBlockTypes",
	summary: "List block types",
	tags,
	middleware,
	responses: {
		200: { description: "Block types", ...json(listOf(blockTypeSchema, "BlockTypeList")) },
		401: errors[401],
	},
});

const createRouteDef = createRoute({
	method: "post",
	path: "/block-types",
	operationId: "createBlockType",
	summary: "Create a block type",
	tags,
	middleware,
	request: { body: { required: true, ...json(blockTypeInputSchema) } },
	responses: {
		201: { description: "Created", ...json(blockTypeSchema) },
		401: errors[401],
		409: errors[409],
		422: errors[422],
	},
});

const updateRoute = createRoute({
	method: "patch",
	path: "/block-types/{id}",
	operationId: "updateBlockType",
	summary: "Update a block type",
	tags,
	middleware,
	request: { params: idParam, body: mergePatch(blockTypePatchSchema) },
	responses: {
		200: { description: "Updated", ...json(blockTypeSchema) },
		401: errors[401],
		404: errors[404],
		409: errors[409],
		422: errors[422],
	},
});

const deleteRoute = createRoute({
	method: "delete",
	path: "/block-types/{id}",
	operationId: "deleteBlockType",
	summary: "Delete a block type that no block uses",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 204: { description: "Deleted" }, 401: errors[401], 404: errors[404], 409: errors[409] },
});

const nameConflict = "A block type with this name already exists";

export const blockTypeRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
	.openapi(listRoute, async (c) => {
		event.set({ "app.api.operation_id": "listBlockTypes" });
		const data = await repo.listBlockTypes(c.var.db, c.var.user.id);
		event.set({ "app.block_type.count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(createRouteDef, async (c) => {
		event.set({ "app.api.operation_id": "createBlockType" });
		const input = c.req.valid("json");
		if (await repo.nameTaken(c.var.db, c.var.user.id, input.name))
			throw new ProblemError(409, nameConflict, { code: "block_type_name_taken" });
		const created = await repo.createBlockType(c.var.db, c.var.user.id, input);
		event.set({ "app.block_type.id": created.id, "app.block_type.kind": created.kind });
		c.header("Location", `/v1/block-types/${created.id}`);
		return c.json(created, 201);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateBlockType" });
		const { id } = c.req.valid("param");
		const patch = c.req.valid("json");
		event.set({ "app.block_type.id": id });
		if (patch.name && (await repo.nameTaken(c.var.db, c.var.user.id, patch.name, id)))
			throw new ProblemError(409, nameConflict, { code: "block_type_name_taken" });
		const updated = await repo.updateBlockType(c.var.db, c.var.user.id, id, patch);
		if (!updated) throw new ProblemError(404, "Block type not found", { code: "block_type_not_found" });
		return c.json(updated, 200);
	})
	.openapi(deleteRoute, async (c) => {
		event.set({ "app.api.operation_id": "deleteBlockType" });
		const { id } = c.req.valid("param");
		event.set({ "app.block_type.id": id });
		if (await repo.blockTypeInUse(c.var.db, c.var.user.id, id))
			throw new ProblemError(409, "Block type is in use", {
				code: "block_type_in_use",
				detail: "Delete or change the blocks and rules that use it first.",
			});
		if (!(await repo.deleteBlockType(c.var.db, c.var.user.id, id)))
			throw new ProblemError(404, "Block type not found", { code: "block_type_not_found" });
		return c.body(null, 204);
	});
