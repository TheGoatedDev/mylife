import type { weekdays } from "@mylife/contracts";

export type Weekday = (typeof weekdays)[number];

// Building an Intl.DateTimeFormat is slow and the solver asks thousands of times per plan: one per timezone.
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timezone: string) {
	let f = formatters.get(timezone);
	if (!f) {
		f = new Intl.DateTimeFormat("en-CA", {
			timeZone: timezone,
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			weekday: "short",
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23",
		});
		formatters.set(timezone, f);
	}
	return f;
}

function parts(d: Date, timezone: string) {
	return Object.fromEntries(
		formatter(timezone)
			.formatToParts(d)
			.map((p) => [p.type, p.value]),
	) as Record<string, string>;
}

/** Calendar date, weekday and minutes since midnight of an instant on the owner's wall clock. */
export function localDay(d: Date, timezone: string) {
	const p = parts(d, timezone);
	return {
		date: `${p.year}-${p.month}-${p.day}`,
		day: (p.weekday as string).toLowerCase().slice(0, 3) as Weekday,
		min: Number(p.hour) * 60 + Number(p.minute),
	};
}

/** The instant of a wall-clock time (date "YYYY-MM-DD", minutes since midnight) in `timezone`. */
export function instantAt(date: string, minute: number, timezone: string) {
	const [y, m, d] = date.split("-").map(Number) as [number, number, number];
	const wall = Date.UTC(y, m - 1, d, 0, minute);
	// Correct by the zone offset; a second pass settles instants near a DST change.
	let t = wall;
	for (let i = 0; i < 2; i++) {
		const p = parts(new Date(t), timezone);
		const seen = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
		t += wall - seen;
	}
	return new Date(t);
}

/** The seven calendar dates of the week starting on `monday` ("YYYY-MM-DD"). */
export function weekDates(monday: string) {
	const start = Date.parse(`${monday}T00:00:00Z`);
	return Array.from({ length: 7 }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}
