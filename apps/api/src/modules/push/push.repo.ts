import { blocks, type Db, events, fasts, pushSubscriptions } from "@mylife/db";
import { and, eq, gt, lte } from "drizzle-orm";

export async function saveSubscription(db: Db, userId: string, s: { endpoint: string; p256dh: string; auth: string }) {
	// Re-subscribing the same device (same endpoint) just refreshes its keys and owner.
	await db
		.insert(pushSubscriptions)
		.values({ userId, ...s })
		.onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, p256dh: s.p256dh, auth: s.auth } });
}

export async function removeSubscription(db: Db, userId: string, endpoint: string) {
	await db
		.delete(pushSubscriptions)
		.where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

export const removeEndpoint = (db: Db, endpoint: string) =>
	db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));

export const subscriptionsOf = (db: Db, userId: string) =>
	db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));

/** Blocks starting in (now, now + 2 h]: the longest reminder lead is 2 h. */
export const upcomingBlocks = (db: Db, now: Date) =>
	db
		.select()
		.from(blocks)
		.where(and(gt(blocks.startsAt, now), lte(blocks.startsAt, new Date(now.getTime() + 2 * 3_600_000))));

export const markReminded = (db: Db, id: string, startsAt: Date) =>
	db.update(blocks).set({ notifiedStartsAt: startsAt }).where(eq(blocks.id, id));

/** Events starting in (now, now + 2 h]. */
export const upcomingEvents = (db: Db, now: Date) =>
	db
		.select()
		.from(events)
		.where(and(gt(events.startsAt, now), lte(events.startsAt, new Date(now.getTime() + 2 * 3_600_000))));

export const markEventReminded = (db: Db, id: string, startsAt: Date) =>
	db.update(events).set({ notifiedStartsAt: startsAt }).where(eq(events.id, id));

/** Fasts that started within the longest goal (72 h) plus the 1 h notify window: their goal may be due now. */
export const recentFastsForGoal = (db: Db, now: Date) =>
	db
		.select()
		.from(fasts)
		.where(and(lte(fasts.startsAt, now), gt(fasts.startsAt, new Date(now.getTime() - 73 * 3_600_000))));

export const markFastGoalNotified = (db: Db, id: string, goalAt: Date) =>
	db.update(fasts).set({ goalNotifiedAt: goalAt }).where(eq(fasts.id, id));
