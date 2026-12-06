import { FAST_HISTORY_LIMIT, type Fast, type FastPatch } from "@mylife/contracts";
import { type Db, fasts } from "@mylife/db";
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, or } from "drizzle-orm";

type Row = typeof fasts.$inferSelect;
const iso = (d: Date | null) => d?.toISOString() ?? null;
export const toApi = (r: Row): Fast => ({
	id: r.id,
	startsAt: r.startsAt.toISOString(),
	endsAt: iso(r.endsAt),
	plannedStartsAt: iso(r.plannedStartsAt),
	plannedEndsAt: iso(r.plannedEndsAt),
	goalMin: r.goalMin,
	source: r.source,
	pinned: r.pinned,
});
const owned = (userId: string, id: string) => and(eq(fasts.userId, userId), eq(fasts.id, id));

/** Fasts whose actual or planned span overlaps [from, to). */
export async function listFasts(db: Db, userId: string, from: Date, to: Date) {
	const rows = await db
		.select()
		.from(fasts)
		.where(
			and(
				eq(fasts.userId, userId),
				or(lt(fasts.startsAt, to), lt(fasts.plannedStartsAt, to)),
				or(isNull(fasts.endsAt), gt(fasts.endsAt, from), gt(fasts.plannedEndsAt, from)),
			),
		)
		.orderBy(asc(fasts.startsAt));
	return rows.map(toApi);
}

/** The latest fasts that have started, newest first. */
export async function recentFasts(db: Db, userId: string, now = new Date()) {
	const rows = await db
		.select()
		.from(fasts)
		.where(and(eq(fasts.userId, userId), lte(fasts.startsAt, now)))
		.orderBy(desc(fasts.startsAt))
		.limit(FAST_HISTORY_LIMIT);
	return rows.map(toApi);
}

/** A fast running now: started, and not ended yet (manual) or ending later (planned). */
export async function runningFast(db: Db, userId: string, now = new Date()) {
	const [row] = await db
		.select()
		.from(fasts)
		.where(and(eq(fasts.userId, userId), lte(fasts.startsAt, now), or(isNull(fasts.endsAt), gt(fasts.endsAt, now))))
		.limit(1);
	return row && toApi(row);
}

export async function findFast(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(fasts).where(owned(userId, id));
	return row && toApi(row);
}

export async function startFast(db: Db, userId: string, goalMin: number, now = new Date()) {
	const [row] = await db
		.insert(fasts)
		.values({ userId, startsAt: now, goalMin, source: "manual", pinned: true })
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row);
}

/** Any edit pins the fast, so "Plan week" keeps it. */
export async function updateFast(db: Db, userId: string, id: string, patch: FastPatch) {
	const [row] = await db
		.update(fasts)
		.set({
			pinned: true,
			...(patch.startsAt && { startsAt: new Date(patch.startsAt) }),
			...(patch.endsAt && { endsAt: new Date(patch.endsAt) }),
			...(patch.goalMin !== undefined && { goalMin: patch.goalMin }),
		})
		.where(owned(userId, id))
		.returning();
	return row && toApi(row);
}

export async function deleteFast(db: Db, userId: string, id: string) {
	const rows = await db.delete(fasts).where(owned(userId, id)).returning({ id: fasts.id });
	return rows.length > 0;
}

/** Accepting a plan: drop the planned fasts it replaces and save the new ones (actual = planned until edited). */
export async function replaceSolverFasts(
	db: Db,
	userId: string,
	removeIds: string[],
	items: { start: Date; end: Date; goalMin: number }[],
) {
	await db.transaction(async (tx) => {
		if (removeIds.length)
			await tx
				.delete(fasts)
				.where(
					and(
						eq(fasts.userId, userId),
						eq(fasts.source, "solver"),
						eq(fasts.pinned, false),
						inArray(fasts.id, removeIds),
					),
				);
		if (items.length)
			await tx.insert(fasts).values(
				items.map((i) => ({
					userId,
					startsAt: i.start,
					endsAt: i.end,
					plannedStartsAt: i.start,
					plannedEndsAt: i.end,
					goalMin: i.goalMin,
					source: "solver" as const,
					pinned: false,
				})),
			);
	});
}
