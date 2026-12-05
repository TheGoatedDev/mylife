import type { Block, BlockInput, BlockPatch } from "@mylife/contracts";
import { blocks, type Db } from "@mylife/db";
import { and, asc, eq, gt, lt } from "drizzle-orm";

type Row = typeof blocks.$inferSelect;
const toApi = (r: Row): Block => ({
	id: r.id,
	blockTypeId: r.blockTypeId,
	startsAt: r.startsAt.toISOString(),
	endsAt: r.endsAt.toISOString(),
	pinned: r.pinned,
	source: r.source,
});
const owned = (userId: string, id: string) => and(eq(blocks.userId, userId), eq(blocks.id, id));

/** Blocks overlapping [from, to). */
export async function listBlocks(db: Db, userId: string, from: Date, to: Date) {
	const rows = await db
		.select()
		.from(blocks)
		.where(and(eq(blocks.userId, userId), lt(blocks.startsAt, to), gt(blocks.endsAt, from)))
		.orderBy(asc(blocks.startsAt));
	return rows.map(toApi);
}

export async function findBlock(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(blocks).where(owned(userId, id));
	return row && toApi(row);
}

// Manual blocks are always pinned: the solver never moves them.
export async function createBlock(db: Db, userId: string, input: BlockInput) {
	const [row] = await db
		.insert(blocks)
		.values({
			userId,
			blockTypeId: input.blockTypeId,
			startsAt: new Date(input.startsAt),
			endsAt: new Date(input.endsAt),
			pinned: true,
			source: "manual",
		})
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row);
}

export async function updateBlock(db: Db, userId: string, id: string, patch: BlockPatch) {
	const [row] = await db
		.update(blocks)
		.set({
			...(patch.blockTypeId && { blockTypeId: patch.blockTypeId }),
			...(patch.startsAt && { startsAt: new Date(patch.startsAt) }),
			...(patch.endsAt && { endsAt: new Date(patch.endsAt) }),
		})
		.where(owned(userId, id))
		.returning();
	return row && toApi(row);
}

export async function deleteBlock(db: Db, userId: string, id: string) {
	const rows = await db.delete(blocks).where(owned(userId, id)).returning({ id: blocks.id });
	return rows.length > 0;
}
