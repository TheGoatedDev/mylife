import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import {
	blockDoneSchema,
	blockInputSchema,
	blockPatchSchema,
	blockRangeSchema,
	blockSchema,
	blockSpanIssue,
	ruleViolationSchema,
} from "@mylife/contracts";
import { companionsFor, ruleViolations } from "@mylife/scheduler";
import { event } from "@mylife/telemetry";
import { findBlockType, listBlockTypes } from "@/modules/block-types";
import { listBusy } from "@/modules/calendar-in";
import { listEvents } from "@/modules/events";
import { balanceOf } from "@/modules/rewards";
import { listRules } from "@/modules/rules";
import { getOrCreateSettings } from "@/modules/settings";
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

const getRoute = createRoute({
	method: "get",
	path: "/blocks/{id}",
	operationId: "getBlock",
	summary: "Get one block",
	tags,
	middleware,
	request: { params: idParam },
	responses: { 200: { description: "Block", ...json(blockSchema) }, 401: errors[401], 404: errors[404] },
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

const doneRoute = createRoute({
	method: "post",
	path: "/blocks/{id}/done",
	operationId: "markBlockDone",
	summary: "Mark a started block done and earn its kcal; pins and locks it",
	tags,
	middleware,
	request: { params: idParam, body: { required: true, ...json(blockDoneSchema) } },
	responses: {
		200: { description: "Done", ...json(blockSchema) },
		401: errors[401],
		404: errors[404],
		409: errors[409],
		422: errors[422],
	},
});

const undoneRoute = createRoute({
	method: "delete",
	path: "/blocks/{id}/done",
	operationId: "unmarkBlockDone",
	summary: "Un-mark a done block and take its kcal back (refused if the balance would drop below 0)",
	tags,
	middleware,
	request: { params: idParam },
	responses: {
		200: { description: "Not done", ...json(blockSchema) },
		401: errors[401],
		404: errors[404],
		409: errors[409],
	},
});

const violationsRoute = createRoute({
	method: "get",
	path: "/rule-violations",
	operationId: "listRuleViolations",
	summary: "Rule warnings for blocks in a range: hard windows, gaps, overlaps without an allowance",
	tags: ["rules"],
	middleware,
	request: { query: blockRangeSchema },
	responses: {
		200: { description: "Warnings", ...json(listOf(ruleViolationSchema, "RuleViolationList")) },
		401: errors[401],
		422: errors[422],
	},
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
const locked = () => new ProblemError(409, "This block is done. Undo done to change it.", { code: "block_done" });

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
		// Follows/precedes rules add their companion blocks (Workout adds Shower after it).
		const types = new Map((await listBlockTypes(c.var.db, c.var.user.id)).map((t) => [t.id, t]));
		const companions = companionsFor(
			{ blockTypeId: input.blockTypeId, start: new Date(input.startsAt), end: new Date(input.endsAt) },
			await listRules(c.var.db, c.var.user.id),
			(id) => types.get(id)?.defaultDurationMin ?? 15,
		);
		for (const x of companions)
			await repo.createBlock(c.var.db, c.var.user.id, {
				blockTypeId: x.blockTypeId,
				startsAt: x.start.toISOString(),
				endsAt: x.end.toISOString(),
			});
		event.set({ "app.blocks.companion_count": companions.length });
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
	.openapi(violationsRoute, async (c) => {
		event.set({ "app.api.operation_id": "listRuleViolations" });
		const { from, to } = c.req.valid("query");
		const userId = c.var.user.id;
		// Widen by 12 h so gap rules see neighbours just outside the range.
		const margin = 12 * 3_600_000;
		const wideFrom = new Date(Date.parse(from) - margin);
		const wideTo = new Date(Date.parse(to) + margin);
		const [blocks, busy, events, rules, types, settings] = await Promise.all([
			repo.listBlocks(c.var.db, userId, wideFrom, wideTo),
			listBusy(c.var.db, userId, wideFrom, wideTo),
			listEvents(c.var.db, userId, wideFrom, wideTo),
			listRules(c.var.db, userId),
			listBlockTypes(c.var.db, userId),
			getOrCreateSettings(c.var.db, userId),
		]);
		const names = new Map(types.map((t) => [t.id, t.name]));
		const inRange = new Set(blocks.filter((b) => b.startsAt < to && b.endsAt > from).map((b) => b.id));
		const data = ruleViolations({
			blocks: blocks.map((b) => ({
				id: b.id,
				blockTypeId: b.blockTypeId,
				start: new Date(b.startsAt),
				end: new Date(b.endsAt),
			})),
			busy: [
				...busy
					.filter((b) => !b.allDay)
					.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt), title: b.title })),
				...events.map((e) => ({ start: new Date(e.startsAt), end: new Date(e.endsAt), title: e.title })),
			],
			rules,
			typeName: (id) => names.get(id) ?? "Block",
			timezone: settings.timezone,
		}).filter((v) => v.blockIds.some((id) => inRange.has(id)));
		event.set({ "app.rules.violation_count": data.length });
		return c.json({ data, nextCursor: null }, 200);
	})
	.openapi(getRoute, async (c) => {
		event.set({ "app.api.operation_id": "getBlock" });
		const { id } = c.req.valid("param");
		event.set({ "app.block.id": id });
		const found = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!found) throw notFound();
		return c.json(found, 200);
	})
	.openapi(updateRoute, async (c) => {
		event.set({ "app.api.operation_id": "updateBlock" });
		const { id } = c.req.valid("param");
		const patch = c.req.valid("json");
		event.set({ "app.block.id": id });
		const current = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		if (current.doneAt) throw locked();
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
		const current = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		if (current.doneAt) throw locked();
		await repo.deleteBlock(c.var.db, c.var.user.id, id);
		return c.body(null, 204);
	})
	.openapi(doneRoute, async (c) => {
		event.set({ "app.api.operation_id": "markBlockDone" });
		const { id } = c.req.valid("param");
		const { kcal } = c.req.valid("json");
		event.set({ "app.block.id": id, "app.kcal.amount": kcal });
		const current = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		if (Date.parse(current.startsAt) > Date.now())
			throw new ProblemError(409, "You can mark a block done once it has started.", { code: "block_not_started" });
		const updated = await repo.setDone(c.var.db, c.var.user.id, id, kcal);
		if (!updated) throw notFound();
		return c.json(updated, 200);
	})
	.openapi(undoneRoute, async (c) => {
		event.set({ "app.api.operation_id": "unmarkBlockDone" });
		const { id } = c.req.valid("param");
		event.set({ "app.block.id": id });
		const current = await repo.findBlock(c.var.db, c.var.user.id, id);
		if (!current) throw notFound();
		event.set({ "app.kcal.amount": current.kcal ?? 0 });
		const { balance } = await balanceOf(c.var.db, c.var.user.id);
		if (balance - (current.kcal ?? 0) < 0)
			throw new ProblemError(409, "That kcal is already spent", {
				code: "balance_too_low",
				detail: `Undoing takes back ${current.kcal} kcal but you have ${balance} left. Delete a redemption first.`,
			});
		const updated = await repo.setDone(c.var.db, c.var.user.id, id, null);
		if (!updated) throw notFound();
		return c.json(updated, 200);
	});
