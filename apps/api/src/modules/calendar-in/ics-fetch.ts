const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

/** A feed we could not fetch or read; `message` is shown to the owner. */
export class FeedError extends Error {
	override name = "FeedError";
}

/** Downloads an iCalendar feed: https only (http when allowed for dev/tests), 10 s timeout, 5 MB cap. */
export async function fetchIcs(url: string, { allowHttp = false } = {}) {
	const u = new URL(url);
	if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:"))
		throw new FeedError("The link must start with https://");
	let res: Response;
	try {
		res = await fetch(u, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "text/calendar" } });
	} catch (err) {
		throw new FeedError(
			err instanceof Error && err.name === "TimeoutError"
				? "The calendar took too long to answer"
				: "Couldn't reach the calendar link",
		);
	}
	if (!res.ok) throw new FeedError(`The calendar link answered ${res.status}. Check the link is still shared.`);
	if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES)
		throw new FeedError("The calendar is larger than 5 MB");
	const reader = res.body?.getReader();
	if (!reader) throw new FeedError("The calendar link returned nothing");
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > MAX_BYTES) {
			await reader.cancel();
			throw new FeedError("The calendar is larger than 5 MB");
		}
		chunks.push(value);
	}
	return Buffer.concat(chunks).toString("utf8");
}
