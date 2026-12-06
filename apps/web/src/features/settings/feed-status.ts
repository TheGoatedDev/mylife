import type { CalendarFeed } from "@mylife/api-client";
import { formatDistanceStrict } from "date-fns";

const STALE_MS = 60 * 60_000; // the poller runs every 15 min; an hour without success means something is wrong

/** One line about a calendar feed, and whether it needs attention. */
export function feedStatus(feed: CalendarFeed, now = new Date()) {
	const success = feed.lastSuccessAt ? new Date(feed.lastSuccessAt) : undefined;
	const ago = !success
		? "never"
		: now.getTime() - success.getTime() < 60_000
			? "just now"
			: formatDistanceStrict(success, now, { addSuffix: true });
	if (feed.lastStatus === "error") return { tone: "warn" as const, text: `Last fetch failed. Last good fetch ${ago}.` };
	if (!success || now.getTime() - success.getTime() > STALE_MS)
		return { tone: "warn" as const, text: `Last fetched ${ago}.` };
	return { tone: "ok" as const, text: `Fetched ${ago}` };
}

/** One line for all calendars together (the rail card). */
export function feedsSummary(feeds: CalendarFeed[], now = new Date()) {
	if (!feeds.length) return { tone: "off" as const, text: "Connect your calendar" };
	const warn = feeds.filter((f) => feedStatus(f, now).tone === "warn").length;
	if (feeds.length === 1) return feedStatus(feeds[0] as CalendarFeed, now);
	if (warn) return { tone: "warn" as const, text: `${warn} of ${feeds.length} calendars need attention` };
	return { tone: "ok" as const, text: `${feeds.length} calendars, all fetched` };
}

/** A name for a new calendar from its link's host; the owner can change it. */
export function providerName(url: string) {
	let host: string;
	try {
		host = new URL(url).hostname;
	} catch {
		return "";
	}
	const known: [RegExp, string][] = [
		[/proton\./, "Proton"],
		[/google\./, "Google"],
		[/outlook\.|office365\.|live\.com|office\.com/, "Outlook"],
		[/icloud\.com/, "iCloud"],
		[/fastmail\./, "Fastmail"],
	];
	return known.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, "");
}
