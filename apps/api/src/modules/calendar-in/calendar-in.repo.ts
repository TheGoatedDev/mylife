import type { BusyEvent, CalendarFeed } from "@mylife/contracts";
import { busyEvents, calendarFeeds, type Db } from "@mylife/db";
import { and, asc, eq, gt, lt } from "drizzle-orm";
import type { BusyInterval } from "./ics";

type FeedRow = typeof calendarFeeds.$inferSelect;

const hint = (url: string) => {
	const u = new URL(url);
	return `${u.host}/…${url.slice(-4)}`;
};

export const toApi = (row: FeedRow | undefined): CalendarFeed =>
	row
		? {
				configured: true,
				urlHint: hint(row.url),
				lastFetchedAt: row.lastFetchedAt?.toISOString(),
				lastSuccessAt: row.lastSuccessAt?.toISOString(),
				lastStatus: row.lastStatus ?? undefined,
				lastError: row.lastError ?? undefined,
				eventCount: row.eventCount,
			}
		: { configured: false };

export async function findFeed(db: Db, userId: string) {
	const [row] = await db.select().from(calendarFeeds).where(eq(calendarFeeds.userId, userId));
	return row;
}

export const listFeeds = (db: Db) => db.select().from(calendarFeeds);

/** Saves the URL and replaces all busy events in one transaction. */
export async function storeSuccess(db: Db, userId: string, url: string, intervals: BusyInterval[], at: Date) {
	return db.transaction(async (tx) => {
		await tx.delete(busyEvents).where(eq(busyEvents.userId, userId));
		if (intervals.length)
			await tx
				.insert(busyEvents)
				.values(intervals.map((i) => ({ userId, uid: i.uid, startsAt: i.start, endsAt: i.end, allDay: i.allDay })));
		const values = {
			url,
			lastFetchedAt: at,
			lastSuccessAt: at,
			lastStatus: "ok" as const,
			lastError: null,
			eventCount: intervals.length,
		};
		const [row] = await tx
			.insert(calendarFeeds)
			.values({ userId, ...values })
			.onConflictDoUpdate({ target: calendarFeeds.userId, set: values })
			.returning();
		return row;
	});
}

/** Records a failed fetch; the URL and the last good busy events stay. */
export async function storeFailure(db: Db, userId: string, message: string, at: Date) {
	const [row] = await db
		.update(calendarFeeds)
		.set({ lastFetchedAt: at, lastStatus: "error", lastError: message })
		.where(eq(calendarFeeds.userId, userId))
		.returning();
	return row;
}

export async function deleteFeed(db: Db, userId: string) {
	await db.transaction(async (tx) => {
		await tx.delete(busyEvents).where(eq(busyEvents.userId, userId));
		await tx.delete(calendarFeeds).where(eq(calendarFeeds.userId, userId));
	});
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
	}));
}
