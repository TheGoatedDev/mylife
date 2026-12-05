import type { CalendarFeed } from "@mylife/api-client";
import { formatDistanceToNowStrict } from "date-fns";

const STALE_MS = 60 * 60_000; // the poller runs every 15 min; an hour without success means something is wrong

/** One line about the Proton feed, and whether it needs attention. */
export function feedStatus(feed: CalendarFeed, now = new Date()) {
	if (!feed.configured) return { tone: "off" as const, text: "Not connected" };
	const success = feed.lastSuccessAt ? new Date(feed.lastSuccessAt) : undefined;
	const ago = !success
		? "never"
		: now.getTime() - success.getTime() < 60_000
			? "just now"
			: formatDistanceToNowStrict(success, { addSuffix: true });
	if (feed.lastStatus === "error") return { tone: "warn" as const, text: `Last fetch failed. Last good fetch ${ago}.` };
	if (!success || now.getTime() - success.getTime() > STALE_MS)
		return { tone: "warn" as const, text: `Last fetched ${ago}.` };
	return { tone: "ok" as const, text: `Fetched ${ago}` };
}
