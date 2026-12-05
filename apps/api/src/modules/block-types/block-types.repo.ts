import type { BlockType, BlockTypeInput, BlockTypePatch } from "@mylife/contracts";
import { blocks, blockTypes, type Db, rules } from "@mylife/db";
import { and, arrayContains, asc, eq, ne } from "drizzle-orm";

type Row = typeof blockTypes.$inferSelect;
const toApi = ({ userId: _, createdAt, updatedAt, ...rest }: Row): BlockType => ({
	...rest,
	createdAt: createdAt.toISOString(),
	updatedAt: updatedAt.toISOString(),
});
const owned = (userId: string, id: string) => and(eq(blockTypes.userId, userId), eq(blockTypes.id, id));

export async function listBlockTypes(db: Db, userId: string) {
	const rows = await db.select().from(blockTypes).where(eq(blockTypes.userId, userId)).orderBy(asc(blockTypes.name));
	return rows.map(toApi);
}

export async function findBlockType(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(blockTypes).where(owned(userId, id));
	return row && toApi(row);
}

export async function nameTaken(db: Db, userId: string, name: string, exceptId?: string) {
	const [row] = await db
		.select({ id: blockTypes.id })
		.from(blockTypes)
		.where(
			and(eq(blockTypes.userId, userId), eq(blockTypes.name, name), exceptId ? ne(blockTypes.id, exceptId) : undefined),
		);
	return Boolean(row);
}

export async function createBlockType(db: Db, userId: string, input: BlockTypeInput) {
	const [row] = await db
		.insert(blockTypes)
		.values({ ...input, userId })
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row);
}

export async function updateBlockType(db: Db, userId: string, id: string, patch: BlockTypePatch) {
	const [row] = await db.update(blockTypes).set(patch).where(owned(userId, id)).returning();
	return row && toApi(row);
}

export async function blockTypeInUse(db: Db, userId: string, id: string) {
	const [row] = await db
		.select({ id: blocks.id })
		.from(blocks)
		.where(and(eq(blocks.userId, userId), eq(blocks.blockTypeId, id)))
		.limit(1);
	// Reads the rules table directly: importing the rules module here would make a module cycle.
	const [rule] = await db
		.select({ id: rules.id })
		.from(rules)
		.where(and(eq(rules.userId, userId), arrayContains(rules.blockTypeIds, [id])))
		.limit(1);
	return Boolean(row || rule);
}

export async function deleteBlockType(db: Db, userId: string, id: string) {
	const rows = await db.delete(blockTypes).where(owned(userId, id)).returning({ id: blockTypes.id });
	return rows.length > 0;
}
