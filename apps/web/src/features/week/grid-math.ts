import { addMinutes, differenceInMinutes, startOfDay } from "date-fns";

export const SLOT = 15;

export const snap = (min: number) => Math.round(min / SLOT) * SLOT;
export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export type Grid = { startHour: number; endHour: number; hourPx: number };

/** Minutes since local midnight for a y offset inside a day column, snapped to 15 min. */
export function minuteAt(y: number, g: Grid) {
	return clamp(snap(g.startHour * 60 + (y / g.hourPx) * 60), g.startHour * 60, g.endHour * 60);
}

/** Top and height (px) of [start, end) inside `day`, clipped to the grid; undefined when not visible. */
export function placeInDay(start: Date, end: Date, day: Date, g: Grid) {
	const dayStart = startOfDay(day);
	const top = Math.max(differenceInMinutes(start, dayStart), g.startHour * 60);
	const bottom = Math.min(differenceInMinutes(end, dayStart), g.endHour * 60);
	if (bottom <= top) return undefined;
	return { top: ((top - g.startHour * 60) / 60) * g.hourPx, height: ((bottom - top) / 60) * g.hourPx };
}

export const atMinute = (day: Date, min: number) => addMinutes(startOfDay(day), min);

/** New span when a block is dragged to `day` with its top at `topMin`; keeps its length. */
export function moved(span: { start: Date; end: Date }, day: Date, topMin: number) {
	const len = differenceInMinutes(span.end, span.start);
	const start = atMinute(day, topMin);
	return { start, end: addMinutes(start, len) };
}

/** New span when the bottom edge is dragged to `endMin` of the start day; at least one slot long. */
export function resized(span: { start: Date; end: Date }, endMin: number) {
	const startMin = differenceInMinutes(span.start, startOfDay(span.start));
	return { start: span.start, end: atMinute(span.start, Math.max(endMin, startMin + SLOT)) };
}

/** Span drawn by dragging from `a` to `b` minutes on `day`; a click (a === b) uses `defaultMin`. */
export function drawn(day: Date, a: number, b: number, defaultMin: number) {
	const from = Math.min(a, b);
	const to = a === b ? a + defaultMin : Math.max(a, b);
	return { start: atMinute(day, from), end: atMinute(day, Math.max(to, from + SLOT)) };
}

/** Planned hours in a day: the union of its blocks, so stacked blocks count once. */
export function plannedHours(spans: { start: Date; end: Date }[], day: Date) {
	const dayStart = startOfDay(day);
	const slots = new Set<number>();
	for (const s of spans) {
		const a = Math.max(differenceInMinutes(s.start, dayStart), 0);
		const b = Math.min(differenceInMinutes(s.end, dayStart), 24 * 60);
		for (let m = snap(a); m < b; m += SLOT) slots.add(m);
	}
	return (slots.size * SLOT) / 60;
}

type FastTimes = {
	startsAt: string;
	endsAt: string | null;
	plannedStartsAt: string | null;
	plannedEndsAt: string | null;
};
/** A fast's strip on the grid: the plan in full, and the actual fast only up to now (it hasn't happened past that). */
export function fastStrip(f: FastTimes, now: Date) {
	const planned =
		f.plannedStartsAt && f.plannedEndsAt
			? { start: new Date(f.plannedStartsAt), end: new Date(f.plannedEndsAt) }
			: null;
	const start = new Date(f.startsAt);
	const end = f.endsAt && new Date(f.endsAt) < now ? new Date(f.endsAt) : now;
	return { planned, actual: start < end ? { start, end } : null };
}
