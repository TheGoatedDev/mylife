import type { Settings } from "@mylife/contracts";
import { addDays, format, parseISO, startOfWeek } from "date-fns";

export const weekdayKeys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const toHours = (t: string) => {
	const [h = "0", m = "0"] = t.split(":");
	return Number(h) + Number(m) / 60;
};

/** Monday-start week containing `weekParam` (YYYY-MM-DD) or `today`. */
export function weekDays(weekParam: string | undefined, today: Date): Date[] {
	const monday = startOfWeek(weekParam ? parseISO(weekParam) : today, { weekStartsOn: 1 });
	return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Awake hours per day, in hours (an end before start wraps past midnight). */
export function awakeLength({ start, end }: { start: string; end: string }): number {
	const len = toHours(end) - toHours(start);
	return len > 0 ? len : len + 24;
}

/** Grid range in whole hours: earliest awake start to latest awake end across the week. */
export function gridRange(awake: Settings["awakeHours"]): { start: number; end: number } {
	const spans = Object.values(awake);
	const start = Math.floor(Math.min(...spans.map((s) => toHours(s.start))));
	const end = Math.ceil(Math.max(...spans.map((s) => Math.min(toHours(s.start) + awakeLength(s), 24))));
	return { start, end };
}

/** "7–13 December", "30 November – 6 December", "28 December 2026 – 3 January 2027". */
export function weekTitle(first: Date, last: Date): string {
	if (first.getFullYear() !== last.getFullYear())
		return `${format(first, "d MMMM yyyy")} – ${format(last, "d MMMM yyyy")}`;
	if (first.getMonth() !== last.getMonth()) return `${format(first, "d MMMM")} – ${format(last, "d MMMM")}`;
	return `${format(first, "d")}–${format(last, "d MMMM")}`;
}
