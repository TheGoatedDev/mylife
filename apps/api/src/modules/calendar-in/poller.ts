import type { Db } from "@mylife/db";
import { event, withEvent } from "@mylife/telemetry";
import { listFeeds } from "./calendar-in.repo";
import { FeedError } from "./ics-fetch";
import { syncFeed } from "./sync";

export const POLL_MS = 15 * 60_000;

/** Refetches every saved feed, one wide event per run. Failures are recorded on the feed, not thrown. */
export function pollFeeds(db: Db, opts: { allowHttp: boolean }) {
	return withEvent(
		"cron calendar-in.poll",
		{ "app.cron.name": "calendar-in.poll", "app.cron.scheduled_at": new Date().toISOString() },
		async () => {
			const feeds = await listFeeds(db);
			event.set({ "app.ics_in.feed_count": feeds.length });
			for (const feed of feeds)
				await syncFeed(db, feed.userId, feed.url, opts).catch((err) => {
					if (!(err instanceof FeedError)) throw err;
				});
		},
	);
}

// shortcut: in-process timer, single API instance only; move to a job queue if the API ever runs replicas.
export function startFeedPoller(db: Db, opts: { allowHttp: boolean }) {
	const run = () => pollFeeds(db, opts).catch(() => {}); // the wide event already recorded the failure
	const timer = setInterval(run, POLL_MS);
	timer.unref();
	return () => clearInterval(timer);
}
