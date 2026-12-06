const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

/** A menu link we couldn't read; `message` is shown to the owner. */
export class MenuError extends Error {
	override name = "MenuError";
}

const num = (s: string) => Math.round(Number(s.replace(/,/g, "")));

/**
 * The first plausible meal kcal on a page: schema.org `"calories"` (JSON-LD) first, then text like "563 kcal" or "kcal: 563".
 * shortcut: first match wins, so a whole-menu page gives its first item; the owner can edit the number.
 */
export function kcalIn(html: string): number | null {
	const ld = html.match(/"calories"\s*:\s*"?\s*(\d[\d,]*(?:\.\d+)?)/i);
	if (ld?.[1]) return num(ld[1]);
	const text = html
		.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
		.replace(/<[^>]+>/g, " ")
		.replace(/&nbsp;|&#160;/g, " ");
	const m = text.match(/(\d[\d,]*(?:\.\d+)?)\s*kcal\b/i) ?? text.match(/\bkcal\b\s*[:-]?\s*(\d[\d,]*(?:\.\d+)?)/i);
	if (!m?.[1]) return null;
	const kcal = num(m[1]);
	return kcal > 0 && kcal <= 10_000 ? kcal : null;
}

/** Downloads a menu page (https only unless allowed for dev/tests, 10 s, 2 MB) and finds its kcal. */
export async function lookupMenuKcal(url: string, { allowHttp = false } = {}) {
	const u = new URL(url);
	if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:"))
		throw new MenuError("The link must start with https://");
	let res: Response;
	try {
		res = await fetch(u, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
			headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; MyLife)" },
		});
	} catch (err) {
		throw new MenuError(
			err instanceof Error && err.name === "TimeoutError"
				? "The menu page took too long to answer"
				: "Couldn't reach that link",
		);
	}
	if (!res.ok) throw new MenuError(`That page answered ${res.status}. Type the kcal in instead.`);
	const reader = res.body?.getReader();
	if (!reader) return null;
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		chunks.push(value);
		// Big pages: read what fits and look there; kcal is usually near the top.
		if (size > MAX_BYTES) {
			await reader.cancel();
			break;
		}
	}
	return kcalIn(Buffer.concat(chunks).toString("utf8"));
}
