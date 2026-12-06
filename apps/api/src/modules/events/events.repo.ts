import type { Event, EventInput, EventPatch } from "@mylife/contracts";
import { type Db, events } from "@mylife/db";
import { and, asc, eq, gt, lt } from "drizzle-orm";

type Row = typeof events.$inferSelect;
const toApi = (r: Row): Event => ({
	id: r.id,
	title: r.title,
	startsAt: r.startsAt.toISOString(),
	endsAt: r.endsAt.toISOString(),
	remind: r.remind,
});
const owned = (userId: string, id: string) => and(eq(events.userId, userId), eq(events.id, id));

/** Events overlapping [from, to). */
export async function listEvents(db: Db, userId: string, from: Date, to: Date) {
	const rows = await db
		.select()
		.from(events)
		.where(and(eq(events.userId, userId), lt(events.startsAt, to), gt(events.endsAt, from)))
		.orderBy(asc(events.startsAt));
	return rows.map(toApi);
}

export async function findEvent(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(events).where(owned(userId, id));
	return row && toApi(row);
}

export async function createEvent(db: Db, userId: string, input: EventInput) {
	const [row] = await db
		.insert(events)
		.values({
			userId,
			title: input.title,
			startsAt: new Date(input.startsAt),
			endsAt: new Date(input.endsAt),
			remind: input.remind ?? true,
		})
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row);
}

export async function updateEvent(db: Db, userId: string, id: string, patch: EventPatch) {
	const [row] = await db
		.update(events)
		.set({
			...(patch.title !== undefined && { title: patch.title }),
			...(patch.startsAt && { startsAt: new Date(patch.startsAt) }),
			...(patch.endsAt && { endsAt: new Date(patch.endsAt) }),
			...(patch.remind !== undefined && { remind: patch.remind }),
		})
		.where(owned(userId, id))
		.returning();
	return row && toApi(row);
}

export async function deleteEvent(db: Db, userId: string, id: string) {
	const rows = await db.delete(events).where(owned(userId, id)).returning({ id: events.id });
	return rows.length > 0;
}
