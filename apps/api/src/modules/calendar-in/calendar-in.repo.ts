import type { BusyEvent, CalendarFeed } from "@mylife/contracts";
import { busyEvents, calendarFeeds, type Db } from "@mylife/db";
import { and, asc, count, eq, gt, lt } from "drizzle-orm";
import type { BusyInterval } from "./ics";

export type FeedRow = typeof calendarFeeds.$inferSelect;

const hint = (url: string) => {
	const u = new URL(url);
	return `${u.host}/…${url.slice(-4)}`;
};

export const toApi = (row: FeedRow): CalendarFeed => ({
	id: row.id,
	name: row.name,
	urlHint: hint(row.url),
	lastFetchedAt: row.lastFetchedAt?.toISOString(),
	lastSuccessAt: row.lastSuccessAt?.toISOString(),
	lastStatus: row.lastStatus ?? undefined,
	lastError: row.lastError ?? undefined,
	eventCount: row.eventCount,
});

const owned = (userId: string, id: string) => and(eq(calendarFeeds.userId, userId), eq(calendarFeeds.id, id));

export const listFeedsOf = (db: Db, userId: string) =>
	db.select().from(calendarFeeds).where(eq(calendarFeeds.userId, userId)).orderBy(asc(calendarFeeds.createdAt));

export async function findFeed(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(calendarFeeds).where(owned(userId, id));
	return row;
}

export async function countFeeds(db: Db, userId: string) {
	const [row] = await db.select({ n: count() }).from(calendarFeeds).where(eq(calendarFeeds.userId, userId));
	return row?.n ?? 0;
}

/** Every saved feed, for the poller. */
export const listFeeds = (db: Db) => db.select().from(calendarFeeds);

const busyRows = (feed: { id: string; userId: string }, intervals: BusyInterval[]) =>
	intervals.map((i) => ({
		userId: feed.userId,
		feedId: feed.id,
		uid: i.uid,
		title: i.title,
		startsAt: i.start,
		endsAt: i.end,
		allDay: i.allDay,
	}));

const ok = (intervals: BusyInterval[], at: Date) => ({
	lastFetchedAt: at,
	lastSuccessAt: at,
	lastStatus: "ok" as const,
	lastError: null,
	eventCount: intervals.length,
});

/** Adds a feed that has just been read, with its busy time, in one transaction. */
export async function createFeed(
	db: Db,
	userId: string,
	input: { name: string; url: string },
	intervals: BusyInterval[],
	at: Date,
) {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.insert(calendarFeeds)
			.values({ userId, ...input, ...ok(intervals, at) })
			.returning();
		if (!row) throw new Error("insert returned no row");
		if (intervals.length) await tx.insert(busyEvents).values(busyRows(row, intervals));
		return row;
	});
}

/** Replaces a feed's busy time (and its URL, when changed) after a good read. */
export async function storeSuccess(db: Db, feed: FeedRow, url: string, intervals: BusyInterval[], at: Date) {
	return db.transaction(async (tx) => {
		await tx.delete(busyEvents).where(eq(busyEvents.feedId, feed.id));
		if (intervals.length) await tx.insert(busyEvents).values(busyRows(feed, intervals));
		const [row] = await tx
			.update(calendarFeeds)
			.set({ url, ...ok(intervals, at) })
			.where(eq(calendarFeeds.id, feed.id))
			.returning();
		return row as FeedRow;
	});
}

/** Records a failed fetch; the URL and the last good busy events stay. */
export async function storeFailure(db: Db, feedId: string, message: string, at: Date) {
	const [row] = await db
		.update(calendarFeeds)
		.set({ lastFetchedAt: at, lastStatus: "error", lastError: message })
		.where(eq(calendarFeeds.id, feedId))
		.returning();
	return row;
}

export async function renameFeed(db: Db, userId: string, id: string, name: string) {
	const [row] = await db.update(calendarFeeds).set({ name }).where(owned(userId, id)).returning();
	return row;
}

/** Removes a feed; its busy events go with it (cascade). */
export async function deleteFeed(db: Db, userId: string, id: string) {
	const rows = await db.delete(calendarFeeds).where(owned(userId, id)).returning({ id: calendarFeeds.id });
	return rows.length > 0;
}

export async function listBusy(db: Db, userId: string, from: Date, to: Date): Promise<BusyEvent[]> {
	const rows = await db
		.select()
		.from(busyEvents)
		.where(and(eq(busyEvents.userId, userId), lt(busyEvents.startsAt, to), gt(busyEvents.endsAt, from)))
		.orderBy(asc(busyEvents.startsAt));
	return rows.map((r) => ({
		id: r.id,
		startsAt: r.startsAt.toISOString(),
		endsAt: r.endsAt.toISOString(),
		allDay: r.allDay,
		...(r.title && { title: r.title }),
	}));
}
