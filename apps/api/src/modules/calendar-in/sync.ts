import type { Db } from "@mylife/db";
import { event } from "@mylife/telemetry";
import * as repo from "./calendar-in.repo";
import { parseBusy } from "./ics";
import { FeedError, fetchIcs } from "./ics-fetch";

const DAY = 86_400_000;
/** Busy time is kept from a week ago to 60 days ahead (the planning horizon). */
export const horizon = (now: Date) => ({
	from: new Date(now.getTime() - 7 * DAY),
	to: new Date(now.getTime() + 60 * DAY),
});

/** Fetches and parses a feed URL; throws FeedError with an owner-facing message. */
export async function readFeed(url: string, opts: { allowHttp: boolean }, now = new Date()) {
	const text = await fetchIcs(url, opts);
	try {
		const { from, to } = horizon(now);
		const parsed = parseBusy(text, from, to);
		event.set({
			"app.ics_in.event_count": parsed.intervals.length,
			"app.ics_in.recurring_expanded_count": parsed.recurringExpanded,
		});
		return parsed.intervals;
	} catch {
		throw new FeedError("That link didn't return a calendar. Use the calendar's iCal (.ics) link.");
	}
}

/** Refetches a saved feed. On failure the error is recorded and the old busy events stay. */
export async function syncFeed(db: Db, feed: repo.FeedRow, opts: { allowHttp: boolean }, now = new Date()) {
	try {
		const intervals = await readFeed(feed.url, opts, now);
		event.set({ "app.ics_in.fetch_status": "ok" });
		return await repo.storeSuccess(db, feed, feed.url, intervals, now);
	} catch (err) {
		event.set({ "app.ics_in.fetch_status": "error" });
		if (!(err instanceof FeedError)) throw err;
		await repo.storeFailure(db, feed.id, err.message, now);
		throw err;
	}
}
