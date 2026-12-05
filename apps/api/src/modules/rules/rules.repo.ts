import { BUSY, type Rule, type RuleParams } from "@mylife/contracts";
import { type Db, rules } from "@mylife/db";
import { and, arrayContains, asc, eq } from "drizzle-orm";

/** Every block type id a rule mentions (busy time is not a type). */
export function typeIdsOf(p: RuleParams): string[] {
	const ids =
		p.type === "follows"
			? [p.blockTypeId, p.followerTypeId]
			: p.type === "precedes"
				? [p.blockTypeId, p.precederTypeId]
				: p.type === "window" || p.type === "quota"
					? [p.blockTypeId]
					: [p.a, p.b];
	return [...new Set(ids.filter((id) => id !== BUSY))];
}

const toApi = (r: typeof rules.$inferSelect): Rule => ({ id: r.id, params: r.params });
const owned = (userId: string, id: string) => and(eq(rules.userId, userId), eq(rules.id, id));

export async function listRules(db: Db, userId: string) {
	const rows = await db.select().from(rules).where(eq(rules.userId, userId)).orderBy(asc(rules.createdAt));
	return rows.map(toApi);
}

export async function createRule(db: Db, userId: string, params: RuleParams) {
	const [row] = await db
		.insert(rules)
		.values({ userId, params, blockTypeIds: typeIdsOf(params) })
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row);
}

export async function replaceRule(db: Db, userId: string, id: string, params: RuleParams) {
	const [row] = await db
		.update(rules)
		.set({ params, blockTypeIds: typeIdsOf(params) })
		.where(owned(userId, id))
		.returning();
	return row && toApi(row);
}

export async function deleteRule(db: Db, userId: string, id: string) {
	return (await db.delete(rules).where(owned(userId, id)).returning({ id: rules.id })).length > 0;
}

export async function ruleUsesType(db: Db, userId: string, blockTypeId: string) {
	const [row] = await db
		.select({ id: rules.id })
		.from(rules)
		.where(and(eq(rules.userId, userId), arrayContains(rules.blockTypeIds, [blockTypeId])))
		.limit(1);
	return Boolean(row);
}
